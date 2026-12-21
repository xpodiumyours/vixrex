import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { fingerprintClient, getClientIp } from "@/lib/rentDemoSecurity";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";
import { okuMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";

// V-21 (attack-vectors.md, 2026-08-18): BookingWizardClient.tsx reCAPTCHA
// fişini alıp yalnız console.log ediyordu, create_appointment_request
// RPC'sine hiç göndermiyordu — RPC anon anahtarla doğrudan çağrılabildiği
// için (Flutter uygulaması da AYNI RPC'yi doğrudan çağırıyor, bkz.
// lib/services/booking_service.dart) bu doğrulamayı RPC seviyesinde
// zorunlu kılmak Flutter'ı kırar.
//
// ÇÖZÜM: yalnız WEB akışı için bu ara katman eklendi. Web istemcisi artık
// RPC'yi doğrudan değil bu rotayı çağırıyor; rota reCAPTCHA'yı sunucu
// tarafında doğrulayıp SONRA aynı RPC'yi (aynı anon istemciyle, davranış
// değişmeden) çağırıyor. Flutter'ın doğrudan RPC çağrısı DOKUNULMADI —
// bugünkü davranışı aynen korunuyor, bu yalnız web'in girdiği ek bir kapı.

interface HoldBatchItemInput {
  productSlug?: unknown;
  variantKey?: unknown;
  quantity?: unknown;
}

interface CreateBookingBody {
  kind?: unknown;
  storeSlug?: unknown;
  productSlug?: unknown;
  variantKey?: unknown;
  quantity?: unknown;
  items?: unknown;
  customerName?: unknown;
  customerPhone?: unknown;
  customerNotes?: unknown;
  serviceTitle?: unknown;
  servicePrice?: unknown;
  serviceDuration?: unknown;
  appointmentTime?: unknown;
  recaptchaToken?: unknown;
}

async function verifyBookingRecaptcha(recaptchaToken: string): Promise<NextResponse | null> {
  if (!recaptchaToken) {
    return NextResponse.json(
      { error: { message: "Güvenlik doğrulaması eksik. Lütfen sayfayı yenileyip tekrar dene." } },
      { status: 403 },
    );
  }

  const recaptchaResult = await verifyRecaptchaToken(recaptchaToken, "booking_create");
  if (!recaptchaResult.success) {
    console.warn("[create-booking] reCAPTCHA reddedildi:", recaptchaResult.error);
    return NextResponse.json(
      { error: { message: "Güvenlik doğrulaması başarısız. Lütfen sayfayı yenileyip tekrar dene." } },
      { status: 403 },
    );
  }

  return null;
}

type AdminClient = ReturnType<typeof getSupabaseAdmin>;

async function checkProductHoldRateLimit(
  request: Request,
): Promise<{ admin: AdminClient } | { response: NextResponse }> {
  try {
    const admin = getSupabaseAdmin();
    const { data } = await admin.rpc("consume_assistant_request", {
      p_client_key: `product_hold:ip:${fingerprintClient(getClientIp(request))}`,
      p_max_requests: 8,
      p_window_seconds: 3600,
    });
    const limit = Array.isArray(data) ? data[0] : data;
    if (limit && limit.allowed === false) {
      return {
        response: NextResponse.json(
          { error: { message: "Çok fazla ürün ayırtma isteği. Lütfen daha sonra tekrar dene." } },
          { status: 429 },
        ),
      };
    }
    return { admin };
  } catch (error) {
    console.error("[create-booking] product_hold oran sınırı doğrulanamadı:", error);
    return {
      response: NextResponse.json(
        { error: { message: "Ürün ayırtma şu an kullanılamıyor. Lütfen daha sonra tekrar dene." } },
        { status: 503 },
      ),
    };
  }
}

type RaftaAyirtDurumu = "acik" | "kapali" | "olculemedi";

async function raftaAyirtPaketiDurumu(
  admin: AdminClient,
  storeSlug: string,
): Promise<RaftaAyirtDurumu> {
  if (typeof (admin as { from?: unknown }).from !== "function" || !storeSlug) return "acik";
  try {
    const durum = await okuMagazaPaketDurumu(admin, { slug: storeSlug });
    return durum.kotalar.raftaAyirt ? "acik" : "kapali";
  } catch {
    return "olculemedi";
  }
}

const RAFTA_AYIRT_KAPALI_YANITI = () =>
  NextResponse.json(
    {
      error: {
        code: "HOLD_STORE_INACTIVE",
        message:
          "Bu mağazada ürün ayırtma şu an kapalı. Mağaza paketinizi seçtikten sonra tekrar deneyebilirsiniz.",
      },
    },
    { status: 403 },
  );

const RAFTA_AYIRT_DOGRULANAMADI_YANITI = () =>
  NextResponse.json(
    {
      error: {
        code: "HOLD_STORE_LOOKUP_FAILED",
        message: "Mağaza durumu şu an doğrulanamıyor. Lütfen biraz sonra tekrar deneyin.",
      },
    },
    { status: 503, headers: { "Retry-After": "60" } },
  );

function normalizeBatchItems(
  raw: unknown,
): Array<{ productSlug: string; variantKey: string | null; quantity: number }> | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 5) {
    return null;
  }
  const normalized: Array<{ productSlug: string; variantKey: string | null; quantity: number }> = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return null;
    const item = entry as HoldBatchItemInput;
    const productSlug = typeof item.productSlug === "string" ? item.productSlug.trim() : "";
    const variantRaw = typeof item.variantKey === "string" ? item.variantKey.trim() : "";
    const variantKey = variantRaw && variantRaw !== "standart" ? variantRaw : null;
    const rawQty = item.quantity === undefined ? 1 : item.quantity;
    const quantity =
      typeof rawQty === "number" && Number.isInteger(rawQty) && rawQty >= 1 && rawQty <= 10
        ? rawQty
        : null;
    if (!productSlug || quantity === null) return null;
    normalized.push({ productSlug, variantKey, quantity });
  }
  return normalized;
}

export async function POST(request: Request) {
  let body: CreateBookingBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { message: "Geçersiz istek." } }, { status: 400 });
  }

  if (
    body.kind !== undefined &&
    body.kind !== "service" &&
    body.kind !== "appointment" &&
    body.kind !== "product_hold" &&
    body.kind !== "product_hold_batch"
  ) {
    return NextResponse.json({ error: { message: "Geçersiz rezervasyon türü." } }, { status: 400 });
  }

  const kind =
    body.kind === "product_hold_batch"
      ? "product_hold_batch"
      : body.kind === "product_hold"
        ? "product_hold"
        : "appointment";

  if (kind === "appointment") {
    return NextResponse.json(
      { error: { code: "APPOINTMENTS_REMOVED", message: "Randevu sistemi kaldırıldı." } },
      { status: 410 },
    );
  }
  const storeSlug = typeof body.storeSlug === "string" ? body.storeSlug.trim() : "";
  const customerName = typeof body.customerName === "string" ? body.customerName.trim() : "";
  const customerPhone = typeof body.customerPhone === "string" ? body.customerPhone.trim() : "";
  const customerNotes = typeof body.customerNotes === "string" ? body.customerNotes.trim() : "";
  const recaptchaToken =
    typeof body.recaptchaToken === "string" ? body.recaptchaToken.trim() : "";

  if (kind === "product_hold_batch") {
    const batchItems = normalizeBatchItems(body.items);
    if (
      !storeSlug ||
      !customerName ||
      !customerPhone ||
      batchItems === null ||
      customerName.length < 2 ||
      customerName.length > 120 ||
      customerPhone.length < 7 ||
      customerPhone.length > 32 ||
      customerNotes.length > 240
    ) {
      return NextResponse.json(
        { error: { message: "Eksik veya geçersiz toplu ürün ayırtma bilgisi (tek seferde en fazla 5 farklı ürün)." } },
        { status: 400 },
      );
    }

    const recaptchaError = await verifyBookingRecaptcha(recaptchaToken);
    if (recaptchaError) return recaptchaError;

    const gate = await checkProductHoldRateLimit(request);
    if ("response" in gate) return gate.response;

    const raftaDurumu = await raftaAyirtPaketiDurumu(gate.admin, storeSlug);
    if (raftaDurumu === "olculemedi") return RAFTA_AYIRT_DOGRULANAMADI_YANITI();
    if (raftaDurumu === "kapali") return RAFTA_AYIRT_KAPALI_YANITI();

    const holds: Array<{
      productSlug: string;
      variantKey: string | null;
      token: string;
      expires_at: string;
    }> = [];

    for (const item of batchItems) {
      const { data, error } = await gate.admin.rpc("create_product_hold", {
        p_store_slug: storeSlug,
        p_product_slug: item.productSlug,
        p_customer_name: customerName,
        p_customer_phone: customerPhone,
        p_customer_notes: customerNotes,
        p_variant_key: item.variantKey,
        p_quantity: item.quantity,
      });

      if (error) {
        console.error("[create-booking] product_hold_batch RPC hatası:", error.message);
        if (holds.length > 0) {
          return NextResponse.json({
            data: {
              holds,
              partialError: error.message,
              failedProductSlug: item.productSlug,
            },
          });
        }
        const status = error.message.includes("STOCK_UNAVAILABLE")
          ? 409
          : error.message.includes("DAILY_LIMIT_EXCEEDED")
            ? 429
            : 400;
        return NextResponse.json({ error: { message: error.message } }, { status });
      }

      const row = (data ?? {}) as { token?: string; expires_at?: string };
      if (row.token) {
        holds.push({
          productSlug: item.productSlug,
          variantKey: item.variantKey,
          token: row.token,
          expires_at: row.expires_at || "",
        });
      }
    }

    return NextResponse.json({ data: { holds } });
  }

  if (kind === "product_hold") {
    const productSlug = typeof body.productSlug === "string" ? body.productSlug.trim() : "";
    const variantKey =
      typeof body.variantKey === "string" && body.variantKey.trim() ? body.variantKey.trim() : null;
    const rawQuantity = body.quantity === undefined ? 1 : body.quantity;
    const quantity =
      typeof rawQuantity === "number" &&
      Number.isInteger(rawQuantity) &&
      rawQuantity >= 1 &&
      rawQuantity <= 10
        ? rawQuantity
        : null;

    if (!storeSlug || !productSlug || !customerName || !customerPhone || quantity === null) {
      return NextResponse.json(
        { error: { message: "Eksik veya geçersiz ürün ayırtma bilgisi." } },
        { status: 400 },
      );
    }

    if (
      customerName.length < 2 ||
      customerName.length > 120 ||
      customerPhone.length < 7 ||
      customerPhone.length > 32 ||
      customerNotes.length > 240
    ) {
      return NextResponse.json(
        { error: { message: "Eksik veya geçersiz ürün ayırtma bilgisi." } },
        { status: 400 },
      );
    }

    const recaptchaError = await verifyBookingRecaptcha(recaptchaToken);
    if (recaptchaError) return recaptchaError;

    const gate = await checkProductHoldRateLimit(request);
    if ("response" in gate) return gate.response;

    const raftaDurumu = await raftaAyirtPaketiDurumu(gate.admin, storeSlug);
    if (raftaDurumu === "olculemedi") return RAFTA_AYIRT_DOGRULANAMADI_YANITI();
    if (raftaDurumu === "kapali") return RAFTA_AYIRT_KAPALI_YANITI();

    const { data, error } = await gate.admin.rpc("create_product_hold", {
      p_store_slug: storeSlug,
      p_product_slug: productSlug,
      p_customer_name: customerName,
      p_customer_phone: customerPhone,
      p_customer_notes: customerNotes,
      p_variant_key: variantKey,
      p_quantity: quantity,
    });

    if (error) {
      console.error("[create-booking] product_hold RPC hatası:", error.message);
      const status = error.message.includes("STOCK_UNAVAILABLE")
        ? 409
        : error.message.includes("DAILY_LIMIT_EXCEEDED")
          ? 429
          : 400;
      return NextResponse.json({ error: { message: error.message } }, { status });
    }

    return NextResponse.json({ data });
  }

  if (body.servicePrice !== undefined && body.servicePrice !== null && body.servicePrice !== "") {
    if (typeof body.servicePrice === "number") {
      if (!Number.isFinite(body.servicePrice) || body.servicePrice < 0) {
        return NextResponse.json({ error: { message: "Geçersiz hizmet ücreti." } }, { status: 400 });
      }
    } else if (typeof body.servicePrice === "string") {
      const cleaned = body.servicePrice.replace(/^\s*(?:TL|₺|TRY)\s*|\s*(?:TL|₺|TRY)\s*$/gi, "").trim();
      if (cleaned && (/^-/.test(cleaned) || Number.isNaN(Number(cleaned.replace(/\./g, "").replace(",", "."))))) {
        const simple = Number(cleaned.replace(",", "."));
        if (!Number.isFinite(simple) || simple < 0) {
          return NextResponse.json({ error: { message: "Geçersiz hizmet ücreti." } }, { status: 400 });
        }
      }
    } else {
      return NextResponse.json({ error: { message: "Geçersiz hizmet ücreti." } }, { status: 400 });
    }
  }

  if (
    body.serviceDuration !== undefined &&
    (typeof body.serviceDuration !== "number" ||
      !Number.isFinite(body.serviceDuration) ||
      body.serviceDuration <= 0 ||
      body.serviceDuration > 480)
  ) {
    return NextResponse.json({ error: { message: "Geçersiz hizmet süresi." } }, { status: 400 });
  }

  const serviceTitle = typeof body.serviceTitle === "string" ? body.serviceTitle.trim() : "";
  const servicePrice =
    typeof body.servicePrice === "number"
      ? String(body.servicePrice)
      : typeof body.servicePrice === "string"
        ? body.servicePrice
        : "";
  const serviceDuration =
    typeof body.serviceDuration === "number" ? body.serviceDuration : 30;
  const appointmentTime =
    typeof body.appointmentTime === "string" ? body.appointmentTime : "";

  if (!storeSlug || !customerName || !customerPhone || !serviceTitle || !appointmentTime) {
    return NextResponse.json(
      { error: { message: "Eksik randevu bilgisi." } },
      { status: 400 },
    );
  }

  const recaptchaError = await verifyBookingRecaptcha(recaptchaToken);
  if (recaptchaError) return recaptchaError;

  const { data, error } = await supabase.rpc("create_appointment_request", {
    p_store_slug: storeSlug,
    p_customer_name: customerName,
    p_customer_phone: customerPhone,
    p_customer_notes: customerNotes,
    p_service_title: serviceTitle,
    p_service_price: servicePrice,
    p_service_duration: serviceDuration,
    p_appointment_time: appointmentTime,
  });

  if (error) {
    console.error("[create-booking] RPC hatası:", error.message);
    return NextResponse.json({ error: { message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ data });
}

import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { formatOrderShortCodeServer } from "@/lib/vitrinSiparisOzet";
import { fingerprintClient, getClientIp } from "@/lib/rentDemoSecurity";

export const dynamic = "force-dynamic";

const ONESIGNAL_URL = "https://api.onesignal.com/notifications";
const ORDER_IP_LIMIT = 20;
const ORDER_STORE_IP_LIMIT = 10;
const ORDER_LIMIT_WINDOW_SECONDS = 3600;

interface IncomingItem {
  product_slug: string;
  name: string;
  quantity: number;
  unit_price: number | null;
  variant: string | null;
}

interface IncomingBody {
  storeSlug?: unknown;
  sessionKey?: unknown;
  orderKey?: unknown;
  items?: unknown;
  totalQuantity?: unknown;
  totalAmount?: unknown;
}

function sanitizeItems(raw: unknown): IncomingItem[] {
  if (!Array.isArray(raw)) return [];
  const out: IncomingItem[] = [];
  for (const entry of raw.slice(0, 200)) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const name = typeof rec.name === "string" ? rec.name.trim().slice(0, 180) : "";
    if (!name) continue;
    const productSlug =
      typeof rec.product_slug === "string" ? rec.product_slug.trim().slice(0, 120) : "";
    const qtyRaw = Number(rec.quantity);
    const quantity = Number.isFinite(qtyRaw) ? Math.max(1, Math.min(999, Math.round(qtyRaw))) : 1;
    const priceRaw = rec.unit_price == null ? null : Number(rec.unit_price);
    const unitPrice =
      priceRaw != null && Number.isFinite(priceRaw) && priceRaw > 0 ? priceRaw : null;
    const variant =
      typeof rec.variant === "string" && rec.variant.trim()
        ? rec.variant.trim().slice(0, 180)
        : null;
    out.push({
      product_slug: productSlug,
      name,
      quantity,
      unit_price: unitPrice,
      variant,
    });
  }
  return out;
}

async function sendOwnerOrderPush(args: {
  userId: string;
  storeSlug: string;
  orderKey: string;
  title: string;
  body: string;
}) {
  const appId = process.env.ONESIGNAL_APP_ID?.trim();
  const restKey = process.env.ONESIGNAL_REST_API_KEY?.trim();
  if (!appId || !restKey) return;

  try {
    const res = await fetch(ONESIGNAL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Authorization: `Key ${restKey}`,
      },
      body: JSON.stringify({
        app_id: appId,
        include_aliases: { external_id: [args.userId] },
        target_channel: "push",
        headings: { en: args.title, tr: args.title },
        contents: { en: args.body, tr: args.body },
        data: {
          type: "order",
          storeSlug: args.storeSlug,
          slug: args.storeSlug,
          orderKey: args.orderKey,
        },
      }),
    });
    if (!res.ok) {
      console.error(
        "[api/vitrin-siparis] OneSignal bildirimi başarısız:",
        args.storeSlug,
        res.status,
      );
    }
  } catch (err) {
    console.error("[api/vitrin-siparis] OneSignal hatası:", args.storeSlug, err);
  }
}

function resolveClientIp(req: NextRequest): string {
  const ip = getClientIp(req);
  if (ip !== "unknown") return ip;
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  return cfIp || "unknown";
}

async function checkOrderRateLimit(
  admin: ReturnType<typeof getSupabaseAdmin>,
  clientKey: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<NextResponse | null> {
  let data: unknown;
  let error: { message: string } | null;
  try {
    const result = await admin.rpc("consume_assistant_request", {
      p_client_key: clientKey,
      p_max_requests: maxRequests,
      p_window_seconds: windowSeconds,
    });
    data = result.data;
    error = result.error;
  } catch (err) {
    console.error("[api/vitrin-siparis] hız sınırı istisnası:", err);
    return NextResponse.json(
      { error: "Sipariş servisi şu an kullanılamıyor. Lütfen biraz sonra tekrar deneyin." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }

  if (error) {
    console.error("[api/vitrin-siparis] hız sınırı doğrulanamadı:", error.message);
    return NextResponse.json(
      { error: "Sipariş servisi şu an kullanılamıyor. Lütfen biraz sonra tekrar deneyin." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }

  const limit = (Array.isArray(data) ? data[0] : data) as
    | { allowed?: unknown; retry_after_seconds?: unknown }
    | null
    | undefined;

  if (typeof limit?.allowed !== "boolean") {
    console.error("[api/vitrin-siparis] hız sınırı geçersiz yanıt döndü");
    return NextResponse.json(
      { error: "Sipariş servisi şu an kullanılamıyor. Lütfen biraz sonra tekrar deneyin." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }

  if (!limit.allowed) {
    const retryRaw = Number(limit.retry_after_seconds);
    const retryAfter =
      Number.isFinite(retryRaw) && retryRaw > 0 ? Math.ceil(retryRaw) : windowSeconds;
    return NextResponse.json(
      { error: "Çok fazla sipariş isteği. Lütfen daha sonra tekrar deneyin." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  return null;
}

export async function POST(req: NextRequest) {
  let payload: IncomingBody;
  try {
    payload = (await req.json()) as IncomingBody;
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }

  const storeSlug = typeof payload.storeSlug === "string" ? payload.storeSlug.trim() : "";
  const sessionKey = typeof payload.sessionKey === "string" ? payload.sessionKey.trim() : "";
  const orderKey = typeof payload.orderKey === "string" ? payload.orderKey.trim() : "";
  const items = sanitizeItems(payload.items);

  if (
    !storeSlug ||
    sessionKey.length < 16 ||
    orderKey.length < 8 ||
    orderKey.length > 64 ||
    items.length === 0
  ) {
    return NextResponse.json({ error: "Eksik veya geçersiz sipariş verisi" }, { status: 400 });
  }

  if (payload.totalAmount != null && payload.totalAmount !== "") {
    const checkAmount = Number(payload.totalAmount);
    if (!Number.isFinite(checkAmount) || checkAmount < 0) {
      return NextResponse.json({ error: "Geçersiz sipariş tutarı" }, { status: 400 });
    }
  }
  if (
    Array.isArray(payload.items) &&
    payload.items.some((entry) => {
      if (!entry || typeof entry !== "object") return false;
      const rec = entry as Record<string, unknown>;
      if (rec.unit_price == null || rec.unit_price === "") return false;
      const num = Number(rec.unit_price);
      return !Number.isFinite(num) || num < 0;
    })
  ) {
    return NextResponse.json({ error: "Geçersiz ürün birim fiyatı" }, { status: 400 });
  }

  const rawQty = Number(payload.totalQuantity);
  const totalQuantity = Number.isFinite(rawQty)
    ? Math.max(1, Math.min(99999, Math.round(rawQty)))
    : items.reduce((acc, item) => acc + item.quantity, 0);

  const rawAmount = payload.totalAmount == null ? null : Number(payload.totalAmount);
  let totalAmount =
    rawAmount != null && Number.isFinite(rawAmount) && rawAmount >= 0 ? rawAmount : null;

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json(
      { error: "Sunucu yapılandırması eksik" },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }

  let clientFingerprint: string;
  try {
    clientFingerprint = fingerprintClient(resolveClientIp(req));
  } catch (err) {
    console.error("[api/vitrin-siparis] istemci parmak izi alınamadı:", err);
    return NextResponse.json(
      { error: "Sipariş servisi şu an kullanılamıyor. Lütfen biraz sonra tekrar deneyin." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }

  const ipLimitResponse = await checkOrderRateLimit(
    admin,
    `vitrin_siparis:${clientFingerprint}`,
    ORDER_IP_LIMIT,
    ORDER_LIMIT_WINDOW_SECONDS,
  );
  if (ipLimitResponse) return ipLimitResponse;

  const storeLimitResponse = await checkOrderRateLimit(
    admin,
    `vitrin_siparis_store:${clientFingerprint}:${storeSlug}`,
    ORDER_STORE_IP_LIMIT,
    ORDER_LIMIT_WINDOW_SECONDS,
  );
  if (storeLimitResponse) return storeLimitResponse;

  const { data: store, error: storeError } = await admin
    .from("stores")
    .select("id,slug,name,user_id")
    .eq("slug", storeSlug)
    .eq("is_published", true)
    .maybeSingle<{ id: string; slug: string; name: string; user_id: string | null }>();

  if (storeError) {
    console.error("[api/vitrin-siparis] mağaza sorgusu başarısız:", storeError.message);
    return NextResponse.json({ error: "Sipariş kaydedilemedi" }, { status: 500 });
  }

  if (!store) {
    return NextResponse.json({ ok: true });
  }

  const { data: existingOrder, error: existingOrderError } = await admin
    .from("vitrin_whatsapp_orders")
    .select("order_key")
    .eq("store_id", store.id)
    .eq("order_key", orderKey)
    .maybeSingle<{ order_key: string }>();

  if (existingOrderError) {
    console.error("[api/vitrin-siparis] tekrarlı sipariş kontrolü başarısız:", existingOrderError.message);
    return NextResponse.json({ error: "Sipariş kaydedilemedi" }, { status: 500 });
  }

  if (existingOrder) {
    return NextResponse.json({ ok: true });
  }

  let verifiedItems = items;
  const productSlugs = Array.from(
    new Set(items.map((item) => item.product_slug).filter(Boolean)),
  );
  if (productSlugs.length > 0 && typeof admin.from === "function") {
    try {
      const productsQuery = admin
        .from("products")
        .select("slug,price_amount")
        .eq("store_id", store.id)
        .eq("is_active", true);
      const { data: dbProducts } =
        typeof productsQuery.in === "function"
          ? await productsQuery.in("slug", productSlugs)
          : { data: null };
      if (Array.isArray(dbProducts) && dbProducts.length > 0) {
        const priceBySlug = new Map<string, number | null>();
        for (const row of dbProducts as Array<{ slug?: unknown; price_amount?: unknown }>) {
          const slugKey = typeof row.slug === "string" ? row.slug.trim() : "";
          if (!slugKey) continue;
          const dbPrice = row.price_amount == null ? null : Number(row.price_amount);
          priceBySlug.set(
            slugKey,
            dbPrice != null && Number.isFinite(dbPrice) && dbPrice >= 0 ? dbPrice : null,
          );
        }
        verifiedItems = items.map((item) => {
          if (!item.product_slug || !priceBySlug.has(item.product_slug)) return item;
          const dbPrice = priceBySlug.get(item.product_slug) ?? null;
          return {
            ...item,
            unit_price: dbPrice !== null ? dbPrice : item.unit_price,
          };
        });
        let computedSum = 0;
        let hasPriced = false;
        for (const item of verifiedItems) {
          if (item.unit_price != null && Number.isFinite(item.unit_price) && item.unit_price >= 0) {
            hasPriced = true;
            computedSum += item.unit_price * item.quantity;
          }
        }
        totalAmount = hasPriced ? Math.round(computedSum * 100) / 100 : null;
      }
    } catch {
      // Ürün tablosu okunamazsa veritabanı RPC fiyat doğrulaması devreye girer.
    }
  }

  const verifiedQuantity = verifiedItems.reduce((acc, item) => acc + item.quantity, 0) || totalQuantity;

  const { error: rpcError } = await admin.rpc("record_vitrin_whatsapp_order", {
    p_store_slug: storeSlug,
    p_session_key: sessionKey,
    p_order_key: orderKey,
    p_items: verifiedItems,
    p_total_quantity: verifiedQuantity,
    p_total_amount: totalAmount,
  });

  if (rpcError) {
    console.error("[api/vitrin-siparis] sipariş kaydı başarısız:", rpcError.message);
    return NextResponse.json({ error: "Sipariş kaydedilemedi" }, { status: 500 });
  }

  // Esnafın bildirim kutusuna ve OneSignal push kanalına sipariş uyarısı düşür.
  if (store.user_id) {
    const shortCode = formatOrderShortCodeServer(orderKey);
    const firstNames = items
      .slice(0, 2)
      .map((item) => `${item.quantity}× ${item.name}`)
      .join(", ");
    const extraCount = items.length > 2 ? ` +${items.length - 2} ürün` : "";
    const amountText =
      totalAmount != null
        ? ` · ${totalAmount.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TL`
        : "";
    const title = `Yeni WhatsApp siparişi (#${shortCode})`;
    const body = `${firstNames}${extraCount} (${totalQuantity} adet${amountText}) — ${store.name}`.slice(
      0,
      950,
    );

    const { data: insertedInbox, error: inboxError } = await admin
      .from("notification_inbox")
      .upsert(
        {
          user_id: store.user_id,
          id: `order-${orderKey}`,
          title,
          body,
          store_slug: store.slug,
          type: "order",
        },
        { onConflict: "user_id,id", ignoreDuplicates: true },
      )
      .select("id");

    if (inboxError) {
      console.error("[api/vitrin-siparis] bildirim kutusu kaydı başarısız:", inboxError.message);
    } else if (Array.isArray(insertedInbox) && insertedInbox.length > 0) {
      await sendOwnerOrderPush({
        userId: store.user_id,
        storeSlug: store.slug,
        orderKey,
        title,
        body,
      });
    }
  }

  return NextResponse.json({ ok: true });
}

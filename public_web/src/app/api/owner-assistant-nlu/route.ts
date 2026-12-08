import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import {
  VIXREX_YASAL_YAYIN_KILIT_MESAJI,
  vixrexYasalVeyaYayinEngeliMi,
} from "@/lib/vixrexAsistanKalkan";
import { cozVixrexAsistanMesaji } from "@/lib/vixrexAsistanPriz";

export const dynamic = "force-dynamic";

type KotaSonucu =
  | { allowed: true }
  | { allowed: false; status: 429 | 503; retryAfter: number };

async function tuketAsistanKotasi(
  admin: ReturnType<typeof getSupabaseAdmin>,
  clientKey: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<KotaSonucu> {
  try {
    const { data, error } = await admin.rpc("consume_assistant_request", {
      p_client_key: clientKey,
      p_max_requests: maxRequests,
      p_window_seconds: windowSeconds,
    });
    if (error) {
      return { allowed: false, status: 503, retryAfter: 60 };
    }
    const satir = (Array.isArray(data) ? data[0] : data) as
      | boolean
      | { allowed?: unknown; retry_after?: unknown }
      | null
      | undefined;
    const izinli =
      typeof satir === "boolean"
        ? satir
        : satir && typeof satir.allowed === "boolean"
          ? satir.allowed
          : null;
    if (izinli === null) {
      return { allowed: false, status: 503, retryAfter: 60 };
    }
    if (!izinli) {
      const hamBekleme =
        typeof satir === "object" && satir !== null
          ? Number(satir.retry_after ?? 60)
          : 60;
      const retryAfter =
        Number.isFinite(hamBekleme) && hamBekleme > 0
          ? Math.min(3600, Math.ceil(hamBekleme))
          : 60;
      return { allowed: false, status: 429, retryAfter };
    }
    return { allowed: true };
  } catch {
    return { allowed: false, status: 503, retryAfter: 60 };
  }
}

export async function POST(request: NextRequest) {
  let govde: { slug?: unknown; metin?: unknown; mevcutIl?: unknown };
  try {
    govde = (await request.json()) as {
      slug?: unknown;
      metin?: unknown;
      mevcutIl?: unknown;
    };
  } catch {
    return NextResponse.json({ tamam: false, hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";
  const metin = typeof govde.metin === "string" ? govde.metin.trim() : "";
  const mevcutIl = typeof govde.mevcutIl === "string" ? govde.mevcutIl.trim() : "";

  if (!slug) {
    return NextResponse.json({ tamam: false, hata: "Vitrin belirtilmedi." }, { status: 400 });
  }
  if (!metin || metin.length > 1000) {
    return NextResponse.json(
      { tamam: false, hata: "Mesaj boş veya çok uzun." },
      { status: 422 },
    );
  }

  const cerezler = await cookies();
  const oturum = verifyOwnerSession(cerezler.get(OWNER_SESSION_COOKIE)?.value, slug);
  if (!oturum) {
    return NextResponse.json(
      { tamam: false, hata: "Sahip oturumu doğrulanamadı." },
      { status: 401 },
    );
  }

  let admin: ReturnType<typeof getSupabaseAdmin>;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json(
      { tamam: false, hata: "Asistan şu an kullanılamıyor." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }

  const aktifMi = await ownerSessionStillActive(admin, oturum);
  if (!aktifMi) {
    return NextResponse.json(
      { tamam: false, hata: "Sahip oturumunun süresi dolmuş." },
      { status: 401 },
    );
  }

  if (vixrexYasalVeyaYayinEngeliMi(metin)) {
    return NextResponse.json({
      tamam: true,
      sonuc: {
        outcome: "blockedLegal",
        message: VIXREX_YASAL_YAYIN_KILIT_MESAJI,
      },
    });
  }

  const kisaKota = await tuketAsistanKotasi(
    admin,
    `owner_nlu:1m:${oturum.storeId}`,
    10,
    60,
  );
  if (!kisaKota.allowed) {
    return NextResponse.json(
      {
        tamam: false,
        hata:
          kisaKota.status === 429
            ? "Çok hızlı mesaj gönderdin. Birkaç saniye bekleyip tekrar yazabilirsin."
            : "Yoğunluk nedeniyle şu an yanıt verilemiyor. Lütfen biraz sonra tekrar dene.",
      },
      {
        status: kisaKota.status,
        headers: { "Retry-After": String(kisaKota.retryAfter) },
      },
    );
  }

  const saatlikKota = await tuketAsistanKotasi(
    admin,
    `owner_nlu:1h:${oturum.storeId}`,
    60,
    3600,
  );
  if (!saatlikKota.allowed) {
    return NextResponse.json(
      {
        tamam: false,
        hata:
          saatlikKota.status === 429
            ? "Saatlik mesaj sınırına ulaştın. Vitrin üzerindeki alanlara tıklayarak doğrudan düzenlemeye devam edebilirsin."
            : "Yoğunluk nedeniyle şu an yanıt verilemiyor. Lütfen biraz sonra tekrar dene.",
      },
      {
        status: saatlikKota.status,
        headers: { "Retry-After": String(saatlikKota.retryAfter) },
      },
    );
  }

  const sonuc = await cozVixrexAsistanMesaji({
    metin,
    mevcutIl,
  });

  return NextResponse.json(
    { tamam: true, sonuc },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import {
  renewOwnerSessionFromGuestDevice,
  setOwnerSessionCookie,
} from "@/lib/guestDeviceSession";
import {
  VIXREX_YASAL_YAYIN_KILIT_MESAJI,
  vixrexYasalVeyaYayinEngeliMi,
} from "@/lib/vixrexAsistanKalkan";
import {
  VITRIN_IZINLI_ANAHTARLAR,
  cozVixrexAsistanMesaji,
} from "@/lib/vixrexAsistanPriz";
import { YAYIN_ZORUNLU_ANAHTARLARI } from "@/lib/vitrinFieldSchema";
import { okuMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";
import { misafirYapayZekaAktifMi } from "@/lib/faturaPrizAyarlari";
import { kaliciHesapYetkisiDogrula } from "@/lib/faturaYetki";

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
      | { allowed?: unknown; retry_after?: unknown; retry_after_seconds?: unknown }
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
          ? Number(satir.retry_after_seconds ?? satir.retry_after ?? 60)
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

type SahipYetkiSonucu =
  | { tamam: true; storeId: string; yenilenenCerez: string | null }
  | { tamam: false; kod?: string; hata: string };

const ASISTAN_KALICI_HESAP_HATASI =
  "Akıllı toplu asistan için vitrinini Google hesabına bağlamalısın.";

async function dogrulaSahipStoreId(
  request: NextRequest,
  admin: ReturnType<typeof getSupabaseAdmin>,
  slug: string,
): Promise<SahipYetkiSonucu> {
  if (!misafirYapayZekaAktifMi()) {
    const kalici = await kaliciHesapYetkisiDogrula({
      admin,
      slug,
      authHeader: request.headers.get("authorization"),
      hataMesaji: ASISTAN_KALICI_HESAP_HATASI,
      bulunamazsaDurum: 401,
    });
    if (!kalici.tamam) {
      return {
        tamam: false,
        kod: kalici.kod ?? "KALICI_HESAP_GEREKLI",
        hata: kalici.hata,
      };
    }
    return { tamam: true, storeId: kalici.storeId, yenilenenCerez: null };
  }

  const cerezler = await cookies();
  const oturum = verifyOwnerSession(cerezler.get(OWNER_SESSION_COOKIE)?.value, slug);
  if (oturum && (await ownerSessionStillActive(admin, oturum))) {
    return { tamam: true, storeId: oturum.storeId, yenilenenCerez: null };
  }

  const yenilenen = await renewOwnerSessionFromGuestDevice(cerezler, slug);
  if (yenilenen) {
    return { tamam: true, storeId: yenilenen.session.storeId, yenilenenCerez: yenilenen.yeniCerez };
  }

  const bearer = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "";
  if (bearer && supabaseUrl && supabaseAnonKey && typeof (admin as { from?: unknown }).from === "function") {
    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const {
      data: { user },
      error: authErr,
    } = await supabaseUser.auth.getUser(bearer);
    if (!authErr && user && !user.is_anonymous) {
      const { data: magaza } = await admin
        .from("stores")
        .select("id, user_id")
        .eq("slug", slug)
        .maybeSingle<{ id: string; user_id: string | null }>();
      if (magaza && magaza.user_id === user.id) {
        return { tamam: true, storeId: magaza.id, yenilenenCerez: null };
      }
    }
  }

  return { tamam: false, hata: "Sahip oturumu doğrulanamadı." };
}

async function yayinDurumunuOku(
  admin: ReturnType<typeof getSupabaseAdmin>,
  storeId: string,
): Promise<boolean> {
  if (typeof (admin as { from?: unknown }).from !== "function") return false;
  try {
    const { data, error } = await admin
      .from("stores")
      .select("is_published")
      .eq("id", storeId)
      .maybeSingle<{ is_published?: boolean | null }>();
    return !error && data?.is_published === true;
  } catch {
    return false;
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

  let admin: ReturnType<typeof getSupabaseAdmin>;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json(
      { tamam: false, hata: "Asistan şu an kullanılamıyor." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }

  const yetki = await dogrulaSahipStoreId(request, admin, slug);
  if (!yetki.tamam) {
    return NextResponse.json(
      yetki.kod ? { tamam: false, kod: yetki.kod, hata: yetki.hata } : { tamam: false, hata: yetki.hata },
      { status: 401 },
    );
  }

  const yanitSarmala = (yanit: NextResponse) => {
    if (yetki.yenilenenCerez) {
      setOwnerSessionCookie(yanit, yetki.yenilenenCerez);
    }
    return yanit;
  };

  if (vixrexYasalVeyaYayinEngeliMi(metin)) {
    return yanitSarmala(
      NextResponse.json({
        tamam: true,
        sonuc: {
          outcome: "blockedLegal",
          message: VIXREX_YASAL_YAYIN_KILIT_MESAJI,
        },
      }),
    );
  }

  const kisaKota = await tuketAsistanKotasi(
    admin,
    `owner_nlu:1m:${yetki.storeId}`,
    10,
    60,
  );
  if (!kisaKota.allowed) {
    return yanitSarmala(
      NextResponse.json(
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
      ),
    );
  }

  const saatlikKota = await tuketAsistanKotasi(
    admin,
    `owner_nlu:1h:${yetki.storeId}`,
    60,
    3600,
  );
  if (!saatlikKota.allowed) {
    return yanitSarmala(
      NextResponse.json(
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
      ),
    );
  }

  let paketDurumu: Awaited<ReturnType<typeof okuMagazaPaketDurumu>> | null = null;
  if (typeof (admin as { from?: unknown }).from === "function") {
    try {
      paketDurumu = await okuMagazaPaketDurumu(admin, { storeId: yetki.storeId });
    } catch {
      return yanitSarmala(
        NextResponse.json(
          {
            tamam: false,
            kod: "ASISTAN_PAKET_DOGRULANAMADI",
            hata: "Mağaza paketi şu an doğrulanamıyor, lütfen biraz sonra tekrar deneyin.",
          },
          { status: 503, headers: { "Retry-After": "60" } },
        ),
      );
    }
  }

  if (paketDurumu) {
    if (paketDurumu.pasifKartvizit || paketDurumu.kotalar.asistanMesaj <= 0) {
      return yanitSarmala(
        NextResponse.json(
          {
            tamam: false,
            kod: "ASISTAN_PAKET_GEREKLI",
            hata: "Mağaza Asistanı ile düzenleme hakkınız doldu. Devam etmek için mağaza paketinizi seçin.",
          },
          { status: 429 },
        ),
      );
    }

    const aylikKota = await tuketAsistanKotasi(
      admin,
      `owner_nlu:30d:${yetki.storeId}`,
      paketDurumu.kotalar.asistanMesaj,
      2_592_000,
    );
    if (!aylikKota.allowed) {
      return yanitSarmala(
        NextResponse.json(
          {
            tamam: false,
            kod: "ASISTAN_AYLIK_KOTA_DOLDU",
            hata:
              aylikKota.status === 429
                ? "30 günlük asistan mesaj hakkınız doldu. Devam etmek için mağaza paketinizi yükseltin."
                : "Yoğunluk nedeniyle şu an yanıt verilemiyor. Lütfen biraz sonra tekrar dene.",
          },
          {
            status: aylikKota.status,
            headers: { "Retry-After": String(aylikKota.retryAfter) },
          },
        ),
      );
    }
  }

  const yayindaMi = await yayinDurumunuOku(admin, yetki.storeId);
  const sonuc = await cozVixrexAsistanMesaji({
    metin,
    mevcutIl,
    izinliAnahtarlar: yayindaMi
      ? VITRIN_IZINLI_ANAHTARLAR
      : YAYIN_ZORUNLU_ANAHTARLARI,
  });

  return yanitSarmala(
    NextResponse.json(
      { tamam: true, sonuc },
      { headers: { "Cache-Control": "private, no-store" } },
    ),
  );
}

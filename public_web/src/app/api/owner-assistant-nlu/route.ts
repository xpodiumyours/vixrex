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
  dijitalIzTalebiMi,
  uretOnayBekleyenDijitalIzOnerisi,
  type AsistanMagazaGirdisi,
} from "@/lib/vixrexAsistanDijitalIz";
import { cozVixrexAsistanMesaji } from "@/lib/vixrexAsistanPriz";
import { gorunurUrunSayisi, okuMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";

export const dynamic = "force-dynamic";

interface AsistanMagazaSatiri {
  name?: string | null;
  address?: string | null;
  district_name?: string | null;
  province_name?: string | null;
  whatsapp?: string | null;
  working_hours?: string | null;
  description?: string | null;
  corporate_bio?: string | null;
  faq_items?: unknown;
}

const ASISTAN_MAGAZA_KOLONLARI =
  "name, address, district_name, province_name, whatsapp, working_hours, description, corporate_bio, faq_items";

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

async function dogrulaSahipStoreId(
  request: NextRequest,
  admin: ReturnType<typeof getSupabaseAdmin>,
  slug: string,
): Promise<{ storeId: string; yenilenenCerez: string | null } | null> {
  const cerezler = await cookies();
  const oturum = verifyOwnerSession(cerezler.get(OWNER_SESSION_COOKIE)?.value, slug);
  if (oturum && (await ownerSessionStillActive(admin, oturum))) {
    return { storeId: oturum.storeId, yenilenenCerez: null };
  }

  const yenilenen = await renewOwnerSessionFromGuestDevice(cerezler, slug);
  if (yenilenen) {
    return { storeId: yenilenen.session.storeId, yenilenenCerez: yenilenen.yeniCerez };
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
        return { storeId: magaza.id, yenilenenCerez: null };
      }
    }
  }

  return null;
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
  if (!yetki) {
    return NextResponse.json(
      { tamam: false, hata: "Sahip oturumu doğrulanamadı." },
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

  const sonuc = await cozVixrexAsistanMesaji({
    metin,
    mevcutIl,
  });

  let dijitalIzEksikleri: Record<string, unknown> | undefined;
  if (dijitalIzTalebiMi(metin) && typeof (admin as { from?: unknown }).from === "function") {
    try {
      const { data: magazaSatiri } = await admin
        .from("stores")
        .select(ASISTAN_MAGAZA_KOLONLARI)
        .eq("id", yetki.storeId)
        .maybeSingle<AsistanMagazaSatiri>();
      if (magazaSatiri) {
        const urunSayisi = await gorunurUrunSayisi(admin, yetki.storeId);
        const girdi: AsistanMagazaGirdisi = { ...magazaSatiri, urunSayisi };
        const paket = uretOnayBekleyenDijitalIzOnerisi({ metin, magaza: girdi });
        dijitalIzEksikleri = {
          eksikler: paket.oneriler,
          esnafMesaji: paket.mesaj,
          onayGerekli: paket.onayGerekli,
        };
      }
    } catch {
      dijitalIzEksikleri = undefined;
    }
  }

  return yanitSarmala(
    NextResponse.json(
      {
        tamam: true,
        sonuc: dijitalIzEksikleri ? { ...sonuc, dijitalIzEksikleri } : sonuc,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    ),
  );
}

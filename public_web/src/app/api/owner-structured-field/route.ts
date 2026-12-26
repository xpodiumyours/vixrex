import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { renewOwnerSessionFromGuestDevice, setOwnerSessionCookie } from "@/lib/guestDeviceSession";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { broadcastTaslakGuncellendi } from "@/lib/workingDraftBroadcast";
/**
 * Yapılandırılmış JSONB alanları için API route.
 * faq_items, about_values gibi VITRIN_FIELDS şemasında olmayan
 * ama stores tablosunda JSONB kolon olarak mevcut alanları kaydeder.
 *
 * Zincir:
 *   istek {slug, kolon, deger}
 *   → HttpOnly sahip çerezi doğrulanır
 *   → kolon izin listesinde mi kontrol edilir
 *   → değer JSONB olarak doğrulanır
 *   → update_working_draft_field RPC'si çağrılır
 */

export const dynamic = "force-dynamic";

// İzin verilen yapılandırılmış JSONB kolonları
// Flutter'daki StoreData.galleryItems / marketplaceLinks / faq_items / about_values
// karşılığı — hepsi stores tablosunda JSONB dizi kolonlar.
const ALLOWED_COLUMNS = new Set([
  "faq_items",
  "about_values",
  "gallery_items",
  "marketplace_links",
  "section_visibility",
  "vitrin_template",
  "product_card_size",
]);

const VITRIN_TEMPLATE_VALUES = new Set(["1", "2", "3", "4", "5"]);
const PRODUCT_CARD_SIZE_VALUES = new Set(["kucuk", "buyuk"]);

function isUnknownFieldError(error: { code?: string; message: string }): boolean {
  return (
    error.code === "42703" ||
    error.message.includes("UNKNOWN_FIELD") ||
    error.message.includes("42703")
  );
}

export async function POST(request: NextRequest) {
  let govde: Record<string, unknown>;
  try {
    govde = await request.json();
  } catch {
    return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";
  const kolon = typeof govde.kolon === "string" ? govde.kolon.trim() : "";
  const deger = govde.deger;
  const clientId = typeof govde.clientId === "string" ? govde.clientId : null;
  if (!slug || !kolon) {
    return NextResponse.json(
      { hata: "Vitrin veya alan belirtilmedi." },
      { status: 400 }
    );
  }

  if (!ALLOWED_COLUMNS.has(kolon)) {
    return NextResponse.json(
      { hata: "Bu alan düzenlenemez." },
      { status: 403 }
    );
  }

  if (kolon === "vitrin_template" && !(typeof deger === "string" && VITRIN_TEMPLATE_VALUES.has(deger))) {
    return NextResponse.json(
      { hata: "Geçersiz vitrin şablonu." },
      { status: 400 }
    );
  }

  if (
    kolon === "product_card_size" &&
    !(typeof deger === "string" && PRODUCT_CARD_SIZE_VALUES.has(deger))
  ) {
    return NextResponse.json(
      { hata: "Geçersiz ürün kartı boyutu." },
      { status: 400 }
    );
  }

  const cookieStore = await cookies();
  const ownerSessionCookie = cookieStore.get(OWNER_SESSION_COOKIE)?.value;
  let ownerSession = verifyOwnerSession(ownerSessionCookie, slug);
  let yeniOturumCerez: string | undefined;

  if (!ownerSession) {
    const yenilenen = await renewOwnerSessionFromGuestDevice(cookieStore, slug);
    if (yenilenen) {
      ownerSession = yenilenen.session;
      yeniOturumCerez = yenilenen.yeniCerez;
    }
  }

  if (!ownerSession) {
    return NextResponse.json(
      { hata: "Oturumunuz geçersiz veya süresi dolmuş." },
      { status: 401 }
    );
  }

  // Değer JSONB olmalı
  if (
    kolon !== "vitrin_template" &&
    kolon !== "product_card_size" &&
    deger !== null &&
    typeof deger !== "object"
  ) {
    return NextResponse.json(
      { hata: "Geçersiz veri formatı." },
      { status: 400 }
    );
  }

  const admin = getSupabaseAdmin();

  let { error } = await admin.rpc("update_working_draft_field", {
    p_session_token: ownerSession.sessionToken,
    p_key: kolon,
    p_value: deger ?? null,
  });

  if (error?.message === "INVALID_SESSION_TOKEN" && !yeniOturumCerez) {
    const yenilenen = await renewOwnerSessionFromGuestDevice(cookieStore, slug);
    if (yenilenen) {
      ownerSession = yenilenen.session;
      yeniOturumCerez = yenilenen.yeniCerez;
      const yeniden = await admin.rpc("update_working_draft_field", {
        p_session_token: ownerSession.sessionToken,
        p_key: kolon,
        p_value: deger ?? null,
      });
      error = yeniden.error;
    }
  }

  if (error?.message === "WORKING_DRAFT_NOT_FOUND") {
    await admin.rpc("get_working_draft_for_session", {
      p_session_token: ownerSession.sessionToken,
    });
    const yeniden = await admin.rpc("update_working_draft_field", {
      p_session_token: ownerSession.sessionToken,
      p_key: kolon,
      p_value: deger ?? null,
    });
    error = yeniden.error;
  }

  let yedekYazildi = false;
  const gorunumKolonuMu = kolon === "vitrin_template" || kolon === "product_card_size";
  if (error && gorunumKolonuMu && isUnknownFieldError(error)) {
    const { data: taslakData, error: taslakHatasi } = await admin.rpc(
      "get_working_draft_for_session",
      { p_session_token: ownerSession.sessionToken }
    );
    if (!taslakHatasi && taslakData) {
      const taslakSatiri = (Array.isArray(taslakData) ? taslakData[0] : taslakData) as {
        draft_data?: Record<string, unknown>;
      };
      const mevcutGorunum =
        taslakSatiri?.draft_data?.section_visibility &&
        typeof taslakSatiri.draft_data.section_visibility === "object" &&
        !Array.isArray(taslakSatiri.draft_data.section_visibility)
          ? { ...(taslakSatiri.draft_data.section_visibility as Record<string, unknown>) }
          : {};
      mevcutGorunum[kolon === "vitrin_template" ? "__vitrin_template" : "__product_card_size"] =
        deger;
      const { error: yedekHata } = await admin.rpc("update_working_draft_field", {
        p_session_token: ownerSession.sessionToken,
        p_key: "section_visibility",
        p_value: mevcutGorunum,
      });
      error = yedekHata;
      if (!yedekHata) yedekYazildi = true;
    }
  }

  if (error) {
    console.error("[owner-structured-field] update failed:", error.message);
    const metin =
      error.message === "INVALID_SESSION_TOKEN"
        ? "Oturumunuz geçersiz."
        : "Kaydedilemedi. Lütfen tekrar dene.";
    const durum = error.message === "INVALID_SESSION_TOKEN" ? 401 : 400;
    return NextResponse.json({ hata: metin }, { status: durum });
  }

  if (gorunumKolonuMu && !error && !yedekYazildi) {
    const { data: taslakData } = await admin.rpc("get_working_draft_for_session", {
      p_session_token: ownerSession.sessionToken,
    });
    if (taslakData) {
      const taslakSatiri = (Array.isArray(taslakData) ? taslakData[0] : taslakData) as {
        draft_data?: Record<string, unknown>;
      };
      const mevcutGorunum =
        taslakSatiri?.draft_data?.section_visibility &&
        typeof taslakSatiri.draft_data.section_visibility === "object" &&
        !Array.isArray(taslakSatiri.draft_data.section_visibility)
          ? { ...(taslakSatiri.draft_data.section_visibility as Record<string, unknown>) }
          : {};
      const yedekAnahtar = kolon === "vitrin_template" ? "__vitrin_template" : "__product_card_size";
      const mevcutYedek = mevcutGorunum[yedekAnahtar];
      if (mevcutYedek !== deger) {
        mevcutGorunum[yedekAnahtar] = deger;
        await admin.rpc("update_working_draft_field", {
          p_session_token: ownerSession.sessionToken,
          p_key: "section_visibility",
          p_value: mevcutGorunum,
        });
      }
    }
  }

  broadcastTaslakGuncellendi(slug, clientId);

  const response = NextResponse.json({ tamam: true, kolon });
  if (yeniOturumCerez) setOwnerSessionCookie(response, yeniOturumCerez);
  return response;
}

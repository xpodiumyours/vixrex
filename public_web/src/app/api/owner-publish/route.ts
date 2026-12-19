import { after, NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import {
  OWNER_SESSION_COOKIE,
  signGuestDeviceBinding,
  signOwnerSession,
  verifyOwnerSession,
} from "@/lib/ownerSession";
import {
  renewOwnerSessionFromBearer,
  renewOwnerSessionFromGuestDevice,
  setGuestDeviceCookie,
  setOwnerSessionCookie,
} from "@/lib/guestDeviceSession";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { taslakSluginiYenileVeGorselEsitle } from "@/lib/taslakSlugYenile";
import { YAYIN_KAPISI_UYARISI } from "@/lib/fiyatlandirma";
import { kesfetOnbelleginiYenile } from "@/lib/explore";
import {
  hasGoogleMerchantCredentialsFromEnv,
  syncStorePublishedCatalogToMerchant,
} from "@/lib/googleMerchantLocalInventory";
import { vitrinYayinSonrasiSeoVeMerchantTetikle } from "@/lib/vitrinSeoPriz";
import { vitrinOnbelleginiYenile } from "@/lib/vitrinYayinDogrula";
import { notifyIndexNowUrls } from "@/lib/indexNow";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const HATA_METNI: Record<string, string> = {
  INVALID_SESSION_TOKEN:
    "Oturumun geçersiz veya süresi dolmuş. Önizlemeyi tekrar aç.",
  DEMO_STORE_IMMUTABLE: "Bu örnek vitrin yayınlanamaz.",
  WORKING_DRAFT_NOT_FOUND: "Yayınlanacak bir değişiklik yok.",
  DRAFT_STALE:
    "Vitrinin başka bir yerden değiştirilmiş. Sayfayı yenileyip değişikliklerini tekrar yap.",
  PRIVACY_NOTICE_REQUIRED:
    "Yayınlamak için önce yasal onay kutusunu işaretlemen gerekiyor.",
  TERMS_ACCEPTANCE_REQUIRED:
    "Yayınlamak için önce yasal onay kutusunu işaretlemen gerekiyor.",
  PUBLICATION_CONSENT_REQUIRED:
    "Yayınlamak için önce yasal onay kutusunu işaretlemen gerekiyor.",
  PRIVACY_NOTICE_VERSION_INVALID:
    "Sözleşme metinleri güncellenmiş. Onay kutusunu tekrar işaretleyip yeniden dene.",
  TERMS_VERSION_INVALID:
    "Sözleşme metinleri güncellenmiş. Onay kutusunu tekrar işaretleyip yeniden dene.",
  PUBLICATION_CONSENT_VERSION_INVALID:
    "Sözleşme metinleri güncellenmiş. Onay kutusunu tekrar işaretleyip yeniden dene.",
  PREMIUM_REQUIRED:
    YAYIN_KAPISI_UYARISI,
  STORE_NAME_REQUIRED: "Yayınlamak için işletme adını doldur.",
  STORE_COVER_IMAGE_REQUIRED: "Yayınlamak için vitrine bir kapak görseli ekle.",
  STORE_CATEGORY_REQUIRED: "Yayınlamak için işletme kategorisini seç.",
  STORE_WHATSAPP_REQUIRED: "Yayınlamak için WhatsApp numaranı doldur.",
  STORE_WHATSAPP_INVALID:
    "Geçerli bir Türkiye cep telefonu numarası gir. Örn: 0555 123 45 67",
  STORE_ADDRESS_REQUIRED: "Yayınlamak için açık adresini doldur.",
  STORE_PROVINCE_REQUIRED: "Yayınlamak için il bilgisini doldur.",
  STORE_DISTRICT_REQUIRED: "Yayınlamak için ilçe bilgisini doldur.",
  PRODUCT_IMAGE_REQUIRED:
    "Yayınlamak için görünür her ürüne en az bir fotoğraf ekle.",
};

const DURUM_MAP: Record<string, number> = {
  INVALID_SESSION_TOKEN: 401,
  PREMIUM_REQUIRED: 402,
  DRAFT_STALE: 409,
  PRIVACY_NOTICE_REQUIRED: 422,
  TERMS_ACCEPTANCE_REQUIRED: 422,
  PUBLICATION_CONSENT_REQUIRED: 422,
  PRIVACY_NOTICE_VERSION_INVALID: 422,
  TERMS_VERSION_INVALID: 422,
  PUBLICATION_CONSENT_VERSION_INVALID: 422,
  STORE_NAME_REQUIRED: 422,
  STORE_COVER_IMAGE_REQUIRED: 422,
  STORE_CATEGORY_REQUIRED: 422,
  STORE_WHATSAPP_REQUIRED: 422,
  STORE_WHATSAPP_INVALID: 422,
  STORE_ADDRESS_REQUIRED: 422,
  STORE_PROVINCE_REQUIRED: 422,
  STORE_DISTRICT_REQUIRED: 422,
  PRODUCT_IMAGE_REQUIRED: 422,
};

function supabaseAnon() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      ""
  );
}

export async function POST(request: NextRequest) {
  let govde: { slug?: unknown };
  try {
    govde = await request.json();
  } catch {
    return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";

  if (!slug) {
    return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 400 });
  }

  const cookieStore = await cookies();
  const ownerSessionCookie = cookieStore.get(OWNER_SESSION_COOKIE)?.value;
  let ownerSession = verifyOwnerSession(ownerSessionCookie, slug);
  let yeniOturumCerez: string | undefined;

  if (!ownerSession) {
    const yenilenen =
      (await renewOwnerSessionFromGuestDevice(cookieStore, slug)) ??
      (await renewOwnerSessionFromBearer(request.headers.get("authorization"), slug));
    if (yenilenen) {
      ownerSession = yenilenen.session;
      yeniOturumCerez = yenilenen.yeniCerez;
    }
  }

  if (!ownerSession) {
    return NextResponse.json(
      { hata: HATA_METNI.INVALID_SESSION_TOKEN },
      { status: 401 }
    );
  }

  let yayinSonucu = await supabaseAnon().rpc("publish_working_draft", {
    p_session_token: ownerSession.sessionToken,
  });
  if (yayinSonucu.error?.message === "INVALID_SESSION_TOKEN" && !yeniOturumCerez) {
    const yenilenen =
      (await renewOwnerSessionFromGuestDevice(cookieStore, slug)) ??
      (await renewOwnerSessionFromBearer(request.headers.get("authorization"), slug));
    if (yenilenen) {
      ownerSession = yenilenen.session;
      yeniOturumCerez = yenilenen.yeniCerez;
      yayinSonucu = await supabaseAnon().rpc("publish_working_draft", {
        p_session_token: ownerSession.sessionToken,
      });
    }
  }
  const { error, data } = yayinSonucu;

  if (error) {
    const metin =
      HATA_METNI[error.message] ?? "Yayınlanamadı. Lütfen tekrar dene.";
    console.error("[owner-publish] publish failed:", error.message);
    const durum = DURUM_MAP[error.message] ?? 400;
    const errRes = NextResponse.json({ hata: metin }, { status: durum });
    if (yeniOturumCerez) setOwnerSessionCookie(errRes, yeniOturumCerez);
    return errRes;
  }

  let finalSlug = slug;
  let yeniMisafirCerez: string | undefined;
  const yenilenenSlug = await taslakSluginiYenileVeGorselEsitle(ownerSession.storeId, slug);
  if (yenilenenSlug) {
    finalSlug = yenilenenSlug.yeniSlug;
    try {
      yeniOturumCerez = signOwnerSession(
        ownerSession.storeId,
        finalSlug,
        ownerSession.sessionToken,
      );
      if (!yenilenenSlug.userId && yenilenenSlug.editToken) {
        yeniMisafirCerez = signGuestDeviceBinding(finalSlug, yenilenenSlug.editToken);
      }
    } catch {}
  }

  if (hasGoogleMerchantCredentialsFromEnv()) {
    try {
      await syncStorePublishedCatalogToMerchant(getSupabaseAdmin(), ownerSession.storeId);
    } catch {}
  }

  vitrinOnbelleginiYenile(slug);
  if (finalSlug !== slug) vitrinOnbelleginiYenile(finalSlug);
  try {
    revalidatePath(`/v/${slug}`);
    if (finalSlug !== slug) revalidatePath(`/v/${finalSlug}`);
    revalidatePath("/sitemap.xml");
    revalidatePath("/sitemap-yerel.xml");
    revalidatePath("/llms-full.txt");
    revalidatePath("/llms.txt");
    revalidatePath("/feeds/merchant.xml");
    revalidatePath("/feeds/products.json");
  } catch {}
  kesfetOnbelleginiYenile();

  const hedefStoreId = ownerSession.storeId;
  const hedefSlug = finalSlug;
  try {
    after(async () => {
      try {
        await vitrinYayinSonrasiSeoVeMerchantTetikle({
          storeId: hedefStoreId,
          slug: hedefSlug,
          syncFullMerchantCatalog: false,
        });
      } catch (err) {
        console.error(
          "[owner-publish] vitrin seo priz hatasi",
          err instanceof Error ? err.message : String(err),
        );
      }
      try {
        await notifyIndexNowUrls([
          `/v/${hedefSlug}`,
          "/kesfet",
          "/sitemap.xml",
          "/sitemap-yerel.xml",
          "/llms-full.txt",
        ]);
      } catch (err) {
        console.error(
          "[owner-publish] indexnow hatasi",
          err instanceof Error ? err.message : String(err),
        );
      }
    });
  } catch {}

  const response = NextResponse.json({
    tamam: true,
    slug: finalSlug,
    canliSurum: (data as { live_version?: number } | null)?.live_version ?? null,
  });
  if (yeniOturumCerez) setOwnerSessionCookie(response, yeniOturumCerez);
  if (yeniMisafirCerez) setGuestDeviceCookie(response, yeniMisafirCerez);
  return response;
}

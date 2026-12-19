import { after, NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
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
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { verifyStoreEditToken } from "@/lib/instagramServer";
import { publishInvoiceProduct } from "@/lib/productCoreServer";
import { tuketicideGorunenler, vitrinOnbelleginiYenile } from "@/lib/vitrinYayinDogrula";
import {
  hasGoogleMerchantCredentialsFromEnv,
  syncPublishedProductsToMerchantFromEnv,
  type MerchantProductRowLike,
} from "@/lib/googleMerchantLocalInventory";
import { taslakSluginiYenileVeGorselEsitle } from "@/lib/taslakSlugYenile";
import { vitrinYayinSonrasiSeoVeMerchantTetikle } from "@/lib/vitrinSeoPriz";
import { notifyIndexNowUrls } from "@/lib/indexNow";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface YayinSonucu {
  id: string;
  durum: "yayinda" | "taslak";
  sebep?: string;
}

export async function POST(request: NextRequest) {
  let govde: { slug?: unknown; productIds?: unknown; editToken?: unknown };
  try {
    govde = await request.json();
  } catch {
    return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";
  const productIds = Array.isArray(govde.productIds)
    ? govde.productIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
    : [];
  const editTokenGovde = typeof govde.editToken === "string" ? govde.editToken.trim() : "";

  if (!slug) {
    return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 422 });
  }
  if (productIds.length === 0) {
    return NextResponse.json({ hata: "Yayınlanacak ürün belirtilmedi." }, { status: 422 });
  }
  if (productIds.length > 100) {
    return NextResponse.json({ hata: "Tek seferde en fazla 100 ürün yayınlanabilir." }, { status: 422 });
  }

  const cookieStore = await cookies();
  let cerezliOturum = verifyOwnerSession(cookieStore.get(OWNER_SESSION_COOKIE)?.value, slug);
  let yeniOturumCerez: string | undefined;

  const admin = getSupabaseAdmin();
  let storeId = "";
  let editToken = "";

  let oturumGecerli = Boolean(cerezliOturum && (await ownerSessionStillActive(admin, cerezliOturum)));
  if (!oturumGecerli && !editTokenGovde) {
    const yenilenen =
      (await renewOwnerSessionFromGuestDevice(cookieStore, slug)) ??
      (await renewOwnerSessionFromBearer(request.headers.get("authorization"), slug));
    if (yenilenen) {
      cerezliOturum = yenilenen.session;
      yeniOturumCerez = yenilenen.yeniCerez;
      oturumGecerli = true;
    }
  }

  if (cerezliOturum && oturumGecerli) {
    storeId = cerezliOturum.storeId;
    const { data: store } = await admin
      .from("stores")
      .select("id, edit_token")
      .eq("id", cerezliOturum.storeId)
      .single();
    if (!store?.edit_token) {
      return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });
    }
    editToken = store.edit_token as string;
  } else if (editTokenGovde) {
    try {
      const store = await verifyStoreEditToken(slug, editTokenGovde);
      storeId = store.id;
      editToken = editTokenGovde;
    } catch {
      return NextResponse.json({ hata: "Oturumun geçersiz veya süresi dolmuş." }, { status: 401 });
    }
    if (!storeId) {
      return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });
    }
  } else {
    return NextResponse.json({ hata: "Oturumun geçersiz veya süresi dolmuş." }, { status: 401 });
  }

  const sonuclar: YayinSonucu[] = [];
  let yayinda = 0;
  let taslak = 0;

  for (const id of productIds) {
    const { data: urun } = await admin
      .from("products")
      .select("id,source_type,is_visible,price_amount,image_urls,stock_quantity,fatura_kanit")
      .eq("id", id)
      .eq("store_id", storeId)
      .maybeSingle();

    if (!urun) {
      taslak += 1;
      sonuclar.push({ id, durum: "taslak", sebep: "Ürün bu vitrine ait değil." });
      continue;
    }

    const satir = urun as {
      source_type?: string;
      is_visible?: boolean;
    };

    if (satir.source_type !== "invoice") {
      taslak += 1;
      sonuclar.push({ id, durum: "taslak", sebep: "Bu ürün fatura akışından gelmedi." });
      continue;
    }

    try {
      const yayin = await publishInvoiceProduct({ admin, productId: id, editToken });
      if (yayin.success) {
        yayinda += 1;
        sonuclar.push({ id, durum: "yayinda" });
      } else {
        taslak += 1;
        sonuclar.push({ id, durum: "taslak", sebep: yayin.hata ?? "Ürün yayınlanamadı." });
      }
    } catch (err) {
      console.error("[fatura-yayinla] publish failed:", err);
      taslak += 1;
      sonuclar.push({ id, durum: "taslak", sebep: "Ürün yayınlanamadı." });
    }
  }

  const yayindakiler = sonuclar.filter((sonuc) => sonuc.durum === "yayinda").map((sonuc) => sonuc.id);
  const gorunum = await tuketicideGorunenler(admin, storeId, yayindakiler);
  let dogrulanamayan = 0;
  if (gorunum) {
    for (const sonuc of sonuclar) {
      if (sonuc.durum !== "yayinda") continue;
      const durum = gorunum.get(sonuc.id);
      if (durum && !durum.gorunur) {
        sonuc.durum = "taslak";
        sonuc.sebep = durum.sebep;
        yayinda -= 1;
        taslak += 1;
      }
    }
  } else {
    dogrulanamayan = yayindakiler.length;
  }

  let finalSlug = slug;
  let yeniMisafirCerez: string | undefined;
  if (yayinda > 0) {
    const yenilenenSlug = await taslakSluginiYenileVeGorselEsitle(storeId, slug);
    if (yenilenenSlug) {
      finalSlug = yenilenenSlug.yeniSlug;
      try {
        if (cerezliOturum) {
          yeniOturumCerez = signOwnerSession(
            storeId,
            finalSlug,
            cerezliOturum.sessionToken,
          );
        }
        if (!yenilenenSlug.userId && yenilenenSlug.editToken) {
          yeniMisafirCerez = signGuestDeviceBinding(finalSlug, yenilenenSlug.editToken);
        }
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

    const hedefStoreId = storeId;
    const hedefSlug = finalSlug;
    const kesinYayindakiler = sonuclar
      .filter((sonuc) => sonuc.durum === "yayinda")
      .map((sonuc) => sonuc.id);

      let indexNowStore: { is_published?: boolean | null; is_demo?: boolean | null } | null = null;
    let indexNowProductSlugs: string[] = [];
    if (kesinYayindakiler.length > 0) {
      try {
        const [{ data: magazaBilgi }, { data: urunSatirlari }] = await Promise.all([
          admin
            .from("stores")
            .select("id, slug, is_published, is_demo, google_store_code")
            .eq("id", storeId)
            .maybeSingle(),
          admin
            .from("products")
            .select(
              "id, slug, name, description, brand, barcode, external_product_id, metadata, fatura_kanit, price_amount, price_text, currency, image_urls, stock_quantity, stock_status",
            )
            .in("id", kesinYayindakiler)
            .eq("store_id", storeId),
        ]);
        indexNowStore = (magazaBilgi as { is_published?: boolean | null; is_demo?: boolean | null } | null) ?? null;
        const urunlar = Array.isArray(urunSatirlari) ? (urunSatirlari as Array<MerchantProductRowLike & { slug?: string | null }>) : [];
        indexNowProductSlugs = urunlar
          .map((urun) => (typeof urun.slug === "string" ? urun.slug.trim() : ""))
          .filter((s): s is string => s.length > 0);
        if (magazaBilgi && urunlar.length > 0 && hasGoogleMerchantCredentialsFromEnv()) {
          await syncPublishedProductsToMerchantFromEnv({
            store: magazaBilgi as {
              id: string;
              slug: string;
              is_published?: boolean | null;
              is_demo?: boolean | null;
              google_store_code?: string | null;
            },
            products: urunlar as MerchantProductRowLike[],
          });
        }
      } catch {}
    }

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
            "[fatura-yayinla] vitrin seo priz hatasi",
            err instanceof Error ? err.message : String(err),
          );
        }
        try {
          if (indexNowStore?.is_published === true && indexNowStore?.is_demo !== true) {
            await notifyIndexNowUrls([
              `/v/${hedefSlug}`,
              ...indexNowProductSlugs.map((urunSlug) => `/v/${hedefSlug}/urun/${urunSlug}`),
              "/sitemap.xml",
              "/sitemap-yerel.xml",
              "/llms-full.txt",
            ]);
          }
        } catch (err) {
          console.error(
            "[fatura-yayinla] indexnow hatasi",
            err instanceof Error ? err.message : String(err),
          );
        }
      });
    } catch {}
  }

  const response = NextResponse.json({
    tamam: true,
    slug: finalSlug,
    yayinda,
    hazir: 0,
    taslak,
    satirlar: sonuclar,
    ...(dogrulanamayan > 0 ? { tuketiciDogrulamasi: "yapilamadi" } : { tuketiciDogrulamasi: "tamam" }),
  });
  if (yeniOturumCerez) setOwnerSessionCookie(response, yeniOturumCerez);
  if (yeniMisafirCerez) setGuestDeviceCookie(response, yeniMisafirCerez);
  return response;
}

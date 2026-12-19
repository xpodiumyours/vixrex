import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { kesfetOnbelleginiYenile } from "@/lib/explore";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  hasGoogleMerchantCredentialsFromEnv,
  syncPublishedProductsToMerchantFromEnv,
  syncStorePublishedCatalogToMerchant,
  type MerchantProductRowLike,
} from "@/lib/googleMerchantLocalInventory";
import { notifyIndexNowUrls } from "@/lib/indexNow";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { vitrinOnbelleginiYenile } from "@/lib/vitrinYayinDogrula";
import { vitrinYayinSonrasiSeoVeMerchantTetikle } from "@/lib/vitrinSeoPriz";

type AdminClient = ReturnType<typeof getSupabaseAdmin>;

export interface EsnafKurumsalYayinOtomasyonInput {
  storeId: string;
  slug: string;
  previousSlug?: string | null;
  publishedProductSlugs?: string[];
  publishedProductIds?: string[];
  triggerAiSeoPriz?: boolean;
  syncFullMerchantCatalog?: boolean;
  admin?: AdminClient;
}

interface StoreRow {
  id: string;
  slug: string;
  is_published?: boolean | null;
  is_demo?: boolean | null;
  district_name?: string | null;
  google_store_code?: string | null;
}

interface ProductRow extends MerchantProductRowLike {
  slug?: string | null;
  source_type?: string | null;
  fatura_kanit?: unknown;
}

export interface EsnafYayinOtomasyonSonucu {
  storeSlug: string;
  previousSlug: string | null;
  productSlugs: string[];
  localPaths: string[];
  indexNowPaths: string[];
  demoMu: boolean;
  yayindaMi: boolean;
}

function temizMetin(deger: unknown): string {
  return typeof deger === "string" ? deger.trim() : "";
}

function benzersiz<T>(liste: T[]): T[] {
  return Array.from(new Set(liste));
}

function guvenliRevalidate(yol: string): void {
  try {
    revalidatePath(yol);
  } catch {}
}

function arkaPlanaBirak(is: () => Promise<void>): void {
  try {
    after(is);
  } catch {
    void is().catch(() => {});
  }
}

export function etkilenenYerelSayfaYollariniCikar(
  districtName: unknown,
  urunler: Array<{
    name?: string | null;
    slug?: string | null;
    brand?: string | null;
    source_type?: string | null;
    fatura_kanit?: unknown;
  }>,
): string[] {
  const ilceSlug = turkceSeoSlug(temizMetin(districtName));
  if (!ilceSlug) return [];
  const raflar = vitrinMarkaRafiniCikar(
    urunler
      .map((urun) => ({
        id: temizMetin((urun as { id?: unknown }).id) || temizMetin(urun.slug) || temizMetin(urun.name),
        slug: temizMetin(urun.slug),
        name: temizMetin(urun.name),
        brand: temizMetin(urun.brand) || null,
        source_type: temizMetin(urun.source_type) || null,
        fatura_kanit: urun.fatura_kanit ?? null,
      }))
      .filter((urun) => urun.slug.length > 0 && urun.name.length > 0),
  );
  return raflar.map((raf) => `/kesfet/yerel/${ilceSlug}/${raf.markaSlug}`);
}

async function magazayiOku(
  admin: AdminClient,
  storeId: string,
): Promise<StoreRow | null> {
  const { data } = await admin
    .from("stores")
    .select("id, slug, is_published, is_demo, district_name, google_store_code")
    .eq("id", storeId)
    .maybeSingle();
  if (!data || typeof data !== "object") return null;
  const satir = data as Record<string, unknown>;
  const id = temizMetin(satir.id);
  const slug = temizMetin(satir.slug);
  if (!id || !slug) return null;
  return {
    id,
    slug,
    is_published: satir.is_published === true,
    is_demo: satir.is_demo === true,
    district_name: temizMetin(satir.district_name) || null,
    google_store_code: temizMetin(satir.google_store_code) || null,
  };
}

async function yayinliUrunleriOku(
  admin: AdminClient,
  storeId: string,
): Promise<ProductRow[]> {
  const { data } = await admin
    .from("products")
    .select(
      "id, slug, name, description, brand, barcode, external_product_id, metadata, fatura_kanit, price_amount, price_text, currency, image_urls, stock_quantity, stock_status, source_type",
    )
    .eq("store_id", storeId)
    .eq("is_active", true)
    .eq("is_visible", true);
  if (!Array.isArray(data)) return [];
  return data as ProductRow[];
}

export async function triggerEsnafKurumsalYayinOtomasyonu(
  input: EsnafKurumsalYayinOtomasyonInput,
): Promise<EsnafYayinOtomasyonSonucu> {
  const storeId = temizMetin(input.storeId);
  const slug = temizMetin(input.slug);
  const previousSlug = temizMetin(input.previousSlug) || null;
  const publishedProductSlugs = benzersiz(
    (input.publishedProductSlugs ?? []).map((deger) => temizMetin(deger)).filter(Boolean),
  );
  const publishedProductIds = benzersiz(
    (input.publishedProductIds ?? []).map((deger) => temizMetin(deger)).filter(Boolean),
  );
  const triggerAiSeoPriz = input.triggerAiSeoPriz === true;
  const syncFullMerchantCatalog = input.syncFullMerchantCatalog === true;

  const bosSonuc: EsnafYayinOtomasyonSonucu = {
    storeSlug: slug,
    previousSlug,
    productSlugs: publishedProductSlugs,
    localPaths: [],
    indexNowPaths: [],
    demoMu: false,
    yayindaMi: false,
  };
  if (!storeId || !slug) return bosSonuc;

  vitrinOnbelleginiYenile(slug);
  if (previousSlug && previousSlug !== slug) vitrinOnbelleginiYenile(previousSlug);
  kesfetOnbelleginiYenile();

  const yollar = benzersiz([
    `/v/${slug}`,
    `/v/${slug}/yazilar`,
    ...(previousSlug && previousSlug !== slug ? [`/v/${previousSlug}`, `/v/${previousSlug}/yazilar`] : []),
    "/kesfet",
    "/sitemap.xml",
    "/sitemap-yerel.xml",
    "/llms.txt",
    "/llms-full.txt",
    "/feeds/merchant.xml",
    "/feeds/products.json",
  ]);
  for (const yol of yollar) guvenliRevalidate(yol);

  let admin: AdminClient;
  try {
    admin = input.admin ?? getSupabaseAdmin();
  } catch {
    return bosSonuc;
  }

  const magaza = await magazayiOku(admin, storeId);
  if (!magaza) return bosSonuc;

  const yayindaMi = magaza.is_published === true;
  const demoMu = magaza.is_demo === true;
  const hedefSlug = temizMetin(magaza.slug) || slug;
  const urunler = yayindaMi && !demoMu ? await yayinliUrunleriOku(admin, storeId) : [];
  const localPaths = yayindaMi && !demoMu ? etkilenenYerelSayfaYollariniCikar(magaza.district_name, urunler) : [];
  const yerelMerkezPaths =
    localPaths.length > 0
      ? benzersiz([
          "/kesfet/yerel",
          ...localPaths.map((yol) => yol.split("/").slice(0, 4).join("/")),
        ])
      : [];
  for (const yol of [...localPaths, ...yerelMerkezPaths]) guvenliRevalidate(yol);

  const secilenUrunSluglari = benzersiz(
    urunler
      .filter((urun) => publishedProductIds.length === 0 || publishedProductIds.includes(temizMetin(urun.id)))
      .map((urun) => temizMetin(urun.slug))
      .filter(Boolean),
  );
  const bilinenUrunSluglari = benzersiz([
    ...publishedProductSlugs,
    ...urunler.map((urun) => temizMetin(urun.slug)).filter(Boolean),
  ]);
  const indexNowUrunSluglari =
    publishedProductSlugs.length > 0
      ? publishedProductSlugs
      : publishedProductIds.length > 0
        ? secilenUrunSluglari
        : bilinenUrunSluglari;
  const indexNowPaths = yayindaMi && !demoMu
    ? benzersiz([
        `/v/${hedefSlug}`,
        ...indexNowUrunSluglari.map((urunSlug) => `/v/${hedefSlug}/urun/${urunSlug}`),
        ...localPaths,
        ...yerelMerkezPaths,
        "/kesfet",
        "/sitemap.xml",
        "/sitemap-yerel.xml",
        "/llms-full.txt",
      ])
    : [];

  const sonuc: EsnafYayinOtomasyonSonucu = {
    storeSlug: hedefSlug,
    previousSlug,
    productSlugs: bilinenUrunSluglari,
    localPaths,
    indexNowPaths,
    demoMu,
    yayindaMi,
  };

  if (!yayindaMi || demoMu) return sonuc;

  arkaPlanaBirak(async () => {
    if (hasGoogleMerchantCredentialsFromEnv()) {
      try {
        if (syncFullMerchantCatalog) {
          await syncStorePublishedCatalogToMerchant(admin, storeId);
        } else if (publishedProductIds.length > 0) {
          const secilen = urunler.filter((urun) => publishedProductIds.includes(temizMetin(urun.id)));
          if (secilen.length > 0) {
            await syncPublishedProductsToMerchantFromEnv({
              store: magaza,
              products: secilen as MerchantProductRowLike[],
            });
          }
        }
      } catch {}
    }

    try {
      if (indexNowPaths.length > 0) {
        await notifyIndexNowUrls(indexNowPaths);
      }
    } catch {}

    if (triggerAiSeoPriz) {
      try {
        await vitrinYayinSonrasiSeoVeMerchantTetikle({
          admin,
          storeId,
          slug: hedefSlug,
          syncFullMerchantCatalog: false,
        });
      } catch (err) {
        console.error(
          "[esnafYayinOtomasyonu] seo priz hatasi",
          err instanceof Error ? err.message : String(err),
        );
      }
    }
  });

  return sonuc;
}

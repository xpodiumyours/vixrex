import { after } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { kesfetOnbelleginiYenile } from "@/lib/explore";
import { isSupabaseConfigured } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  hasGoogleMerchantCredentialsFromEnv,
  syncPublishedProductsToMerchantFromEnv,
  syncStorePublishedCatalogToMerchant,
  type MerchantProductRowLike,
} from "@/lib/googleMerchantLocalInventory";
import { notifyIndexNowUrls } from "@/lib/indexNow";
import { cozMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { turkceSeoSlug, vitrinMarkaRafiniCikar, type MarkaRafiOgesi } from "@/lib/otomatikYerelSeo";
import {
  ureticiKurumsalItibarArkaPlandaSenkronla,
  type UreticiItibarGirdisi,
} from "@/lib/ureticiKurumsalItibarPriz";
import { vitrinOnbelleginiYenile } from "@/lib/vitrinYayinDogrula";
import { vitrinYayinSonrasiSeoVeMerchantTetikle } from "@/lib/vitrinSeoPriz";
import { otomatikMagazaRehberiSenkronizeEt } from "@/lib/blogAsistan";
import {
  aiOzetListesiniBirlestir,
  type AiKullanimOzeti,
} from "@/lib/aiKullanimTelemetri";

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
  name?: string | null;
  is_published?: boolean | null;
  is_demo?: boolean | null;
  district_name?: string | null;
  province_name?: string | null;
  address?: string | null;
  google_store_code?: string | null;
  created_at?: string | null;
  trial_started_at?: string | null;
  premium_expires_at?: string | null;
  plan_tier?: string | null;
}

interface PaketAlanlari {
  created_at?: string | null;
  trial_started_at?: string | null;
  premium_expires_at?: string | null;
  plan_tier?: string | null;
}

function paketAlanlariTanimliMi(magaza: PaketAlanlari): boolean {
  return (
    magaza.created_at !== undefined ||
    magaza.trial_started_at !== undefined ||
    magaza.premium_expires_at !== undefined ||
    magaza.plan_tier !== undefined
  );
}

function paketAlani(deger: unknown): string | null | undefined {
  if (deger === undefined) return undefined;
  return typeof deger === "string" ? deger : null;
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
  kullanimOzeti?: AiKullanimOzeti | null;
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
  } catch (hata) {
    console.error("yayin_revalidate_hatasi", hata instanceof Error ? hata.message : "bilinmeyen");
  }
}

function guvenliRevalidateTag(etiket: string): void {
  try {
    revalidateTag(etiket, { expire: 0 });
  } catch (hata) {
    console.error("yayin_revalidate_tag_hatasi", hata instanceof Error ? hata.message : "bilinmeyen");
  }
}

function yerelUreticiItibarGirdisiOlustur(
  magaza: StoreRow,
  raf: MarkaRafiOgesi,
  faturaUrunleri: ProductRow[],
): UreticiItibarGirdisi {
  const markaUrunleri = faturaUrunleri.filter(
    (u) => turkceSeoSlug(temizMetin(u.brand)) === raf.markaSlug,
  );
  const ilceAdi = temizMetin(magaza.district_name) || null;
  const ilAdi = temizMetin(magaza.province_name) || null;
  const acikAdres = temizMetin(magaza.address) || null;
  const urunSayisi = markaUrunleri.length || raf.urunSayisi;
  return {
    markaAdi: raf.marka,
    markaSlug: raf.markaSlug,
    resmiSiteUrl: null,
    magazaSayisi: 1,
    ilceSayisi: ilceAdi ? 1 : 0,
    urunSayisi,
    ilceDagilimi: ilceAdi
      ? [{ ilceAdi, ilAdi, magazaSayisi: 1, urunSayisi }]
      : [],
    satisNoktalari: [
      {
        magazaAdi: temizMetin(magaza.name) || magaza.slug,
        ilceAdi,
        ilAdi,
        acikAdres,
        urunSayisi,
      },
    ],
    urunAdlari: markaUrunleri
      .map((u) => temizMetin(u.name))
      .filter(Boolean),
  };
}

function arkaPlanaBirak(is: () => Promise<void>): void {
  try {
    after(is);
  } catch (hata) {
    console.error("yayin_arkaplan_hatasi", hata instanceof Error ? hata.message : "bilinmeyen");
    void is().catch((icHata) => {
      console.error("yayin_arkaplan_is_hatasi", icHata instanceof Error ? icHata.message : "bilinmeyen");
    });
  }
}

function yayinMarkaRaflari(
  urunler: Array<{
    name?: string | null;
    slug?: string | null;
    brand?: string | null;
    source_type?: string | null;
    fatura_kanit?: unknown;
  }>,
) {
  return vitrinMarkaRafiniCikar(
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
  const raflar = yayinMarkaRaflari(urunler);
  return raflar.map((raf) => `/kesfet/yerel/${ilceSlug}/${raf.markaSlug}`);
}

export function etkilenenUreticiMarkaSayfaYollariniCikar(
  urunler: Array<{
    name?: string | null;
    slug?: string | null;
    brand?: string | null;
    source_type?: string | null;
    fatura_kanit?: unknown;
  }>,
): string[] {
  return benzersiz(yayinMarkaRaflari(urunler).map((raf) => `/marka/${raf.markaSlug}`));
}

const MAGAZA_TAM_KOLONLAR =
  "id, slug, name, is_published, is_demo, district_name, province_name, address, google_store_code, created_at, trial_started_at, premium_expires_at, plan_tier";
const MAGAZA_TEMEL_KOLONLAR =
  "id, slug, is_published, is_demo, district_name, google_store_code";

async function magazayiOku(
  admin: AdminClient,
  storeId: string,
): Promise<StoreRow | null> {
  const sorgula = async (
    kolonlar: string,
  ): Promise<{ data: unknown; error: { message?: string } | null }> => {
    const { data, error } = await admin
      .from("stores")
      .select(kolonlar)
      .eq("id", storeId)
      .maybeSingle();
    return { data, error };
  };
  let sonuc = await sorgula(MAGAZA_TAM_KOLONLAR);
  if (sonuc.error) {
    sonuc = await sorgula(MAGAZA_TEMEL_KOLONLAR);
  }
  if (sonuc.error || !sonuc.data || typeof sonuc.data !== "object") return null;
  const satir = sonuc.data as Record<string, unknown>;
  const id = temizMetin(satir.id);
  const slug = temizMetin(satir.slug);
  if (!id || !slug) return null;
  return {
    id,
    slug,
    name: temizMetin(satir.name) || null,
    is_published: satir.is_published === true,
    is_demo: satir.is_demo === true,
    district_name: temizMetin(satir.district_name) || null,
    province_name: temizMetin(satir.province_name) || null,
    address: temizMetin(satir.address) || null,
    google_store_code: temizMetin(satir.google_store_code) || null,
    created_at: paketAlani(satir.created_at),
    trial_started_at: paketAlani(satir.trial_started_at),
    premium_expires_at: paketAlani(satir.premium_expires_at),
    plan_tier: paketAlani(satir.plan_tier),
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
  } catch (hata) {
    console.error("yayin_admin_hatasi", hata instanceof Error ? hata.message : "bilinmeyen");
    return bosSonuc;
  }

  const magaza = await magazayiOku(admin, storeId);
  if (!magaza) return bosSonuc;

  const yayindaMi = magaza.is_published === true;
  const demoMu = magaza.is_demo === true;
  const hedefSlug = temizMetin(magaza.slug) || slug;
  const urunler = yayindaMi && !demoMu ? await yayinliUrunleriOku(admin, storeId) : [];
  const localPaths = yayindaMi && !demoMu ? etkilenenYerelSayfaYollariniCikar(magaza.district_name, urunler) : [];
  const markaPaths = yayindaMi && !demoMu ? etkilenenUreticiMarkaSayfaYollariniCikar(urunler) : [];
  const yerelMerkezPaths =
    localPaths.length > 0
      ? benzersiz([
          "/kesfet/yerel",
          ...localPaths.map((yol) => yol.split("/").slice(0, 4).join("/")),
        ])
      : [];
  const yerlesikMarkaYollari = markaPaths.length > 0 ? ["/marka", ...markaPaths] : [];
  for (const yol of [...localPaths, ...yerelMerkezPaths, ...yerlesikMarkaYollari]) guvenliRevalidate(yol);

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
        ...yerlesikMarkaYollari,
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

  const paketTanimliMi = paketAlanlariTanimliMi(magaza);
  const merchantSenkronuAcik =
    !paketTanimliMi || cozMagazaPaketDurumu(magaza).kotalar.googleMerchant;

  arkaPlanaBirak(async () => {
    if (merchantSenkronuAcik && hasGoogleMerchantCredentialsFromEnv()) {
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
      } catch (hata) {
        console.error("merchant_senkron_hatasi", hata instanceof Error ? hata.message : "bilinmeyen");
      }
    }

    try {
      if (indexNowPaths.length > 0) {
        await notifyIndexNowUrls(indexNowPaths);
      }
    } catch (hata) {
      console.error("indexnow_hatasi", hata instanceof Error ? hata.message : "bilinmeyen");
    }

    if (triggerAiSeoPriz) {
      let seoKullanim: AiKullanimOzeti | undefined;
      let rehberKullanim: AiKullanimOzeti | undefined;
      try {
        const seoSonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({
          admin,
          storeId,
          slug: hedefSlug,
          syncFullMerchantCatalog: false,
        });
        seoKullanim = seoSonuc?.kullanimOzeti;
      } catch (err) {
        console.error(
          "[esnafYayinOtomasyonu] seo priz hatasi",
          err instanceof Error ? err.message : String(err),
        );
      }

      try {
        const rehberSonuc = await otomatikMagazaRehberiSenkronizeEt({
          admin,
          storeId,
          slug: hedefSlug,
        });
        rehberKullanim = rehberSonuc?.kullanimOzeti;
      } catch (err) {
        console.error(
          "[esnafYayinOtomasyonu] otomatik rehber hatasi",
          err instanceof Error ? err.message : String(err),
        );
      }

      const birlesikKullanim = aiOzetListesiniBirlestir([seoKullanim, rehberKullanim]);
      if (birlesikKullanim) {
        sonuc.kullanimOzeti = birlesikKullanim;
      }
    }

    const faturaUrunleri = urunler.filter(
      (urun) => urun.source_type === "invoice" || Boolean(urun.fatura_kanit),
    );
    const itibarMarkaRaflari = isTestOrDenemeStore({
      name: magaza.name,
      slug: hedefSlug,
      is_demo: demoMu,
    })
      ? []
      : yayinMarkaRaflari(faturaUrunleri).slice(0, 3);
    let markaItibarGuncellendi = false;
    for (const raf of itibarMarkaRaflari) {
      try {
        let girdi: UreticiItibarGirdisi | null = null;
        if (isSupabaseConfigured()) {
          try {
            const { ureticiMarkaItibarGirdisiGetir } = await import("@/lib/ureticiDijitalIzDizini");
            girdi = await ureticiMarkaItibarGirdisiGetir(raf.markaSlug);
          } catch (hata) {
            console.error('[esnafYayinOtomasyonu] marka itibar girdisi okunamadi:', hata);
            girdi = null;
          }
        }
        girdi ??= yerelUreticiItibarGirdisiOlustur(magaza, raf, faturaUrunleri);
        const itibarSonuc = await ureticiKurumsalItibarArkaPlandaSenkronla(girdi, {
          admin,
          storeId,
        });
        if (itibarSonuc.guncellendi) {
          guvenliRevalidate(`/marka/${raf.markaSlug}`);
          guvenliRevalidateTag(`marka-itibar-${raf.markaSlug}`);
          markaItibarGuncellendi = true;
        }
      } catch (err) {
        console.error(
          "[esnafYayinOtomasyonu] marka itibar senkron hatasi",
          err instanceof Error ? err.message : String(err),
        );
      }
    }
    if (markaItibarGuncellendi) {
      guvenliRevalidateTag("marka-dizini");
    }
  });

  return sonuc;
}

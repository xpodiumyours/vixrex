import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  deriveCollections,
  getProductUrlSlug,
  isPublicCatalogProduct,
  normalizeExternalUrl,
  normalizeWhatsappDigits,
  safeParseJson,
  type ProductItem,
} from "@/lib/products";
import { buildSiteUrl, getSiteUrl } from "@/lib/siteUrl";
import { qrSvgDataUriUret } from "@/lib/qrCode";
import { buildOfficialGoogleMapsSearchUrl } from "@/lib/googleMapsUrls";
import { normalizeAddressDisplay } from "@/lib/vitrinCopy";
import {
  formatTodayLine,
  formatWeekLines,
  resolveOpenState,
  resolveWeekMap,
  toOpeningHoursSpecification,
} from "@/lib/workingHours";
import { resolveVitrinProfile } from "@/lib/vitrinProfile";
import { normalizeProductMetadata } from "@/lib/productRichData";
import { vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { literalKacislariMetneDonustur } from "@/lib/sanitize";
import { magazaJsonLdMarkaRafiniZenginlestir } from "@/lib/kurumsalDeterministicSeoGeo";
import { resolveBusinessCategory } from "@/lib/businessCategories";
import { cozMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";
import {
  PUBLIC_STORE_SELECT,
  PUBLIC_STORE_SELECT_WITH_APPEARANCE,
  PUBLIC_STORE_SELECT_WITH_VERIFICATION,
} from "@/lib/publicStoreSelect";
import { readStoreAppearance } from "@/lib/vitrinGorunumSablonu";

export interface StorefrontProductItem extends ProductItem {
  id: string;
  slug: string;
  priceAmount?: number | null;
  currency?: string;
  stockQuantity?: number | null;
  brand?: string | null;
  barcode?: string | null;
  variants?: unknown;
  taslakSebebi?: string | null;
}

export interface GalleryItem {
  id?: string;
  imageUrl: string;
  title?: string;
}

export interface MarketplaceLinkItem {
  id?: string;
  platform: string;
  url: string;
  subtitle?: string;
}

export interface PublicStoreRow {
  id: string;
  slug: string;
  name: string;
  business_type: string | null;
  description: string | null;
  corporate_bio: string | null;
  whatsapp: string | null;
  phone: string | null;
  email: string | null;
  hero_badge: string | null;
  instagram: string | null;
  address: string | null;
  status: string | null;
  marketplace_links: unknown;
  gallery_items: unknown;
  faq_items: unknown;
  about_kicker: string | null;
  about_title: string | null;
  about_image_url: string | null;
  about_values: unknown;
  shelf_image_url: string | null;
  logo_url: string | null;
  working_hours: unknown;
  is_published: boolean;
  is_demo?: boolean | null;
  kategori: string | null;
  latitude: number | null;
  longitude: number | null;
  google_business_link: string | null;
  business_verified_at?: string | null;
  vitrin_template?: string | null;
  product_card_size?: string | null;
  product_storage_version: number | null;
  theme_preset?: string | null;
  rating_score?: number | null;
  review_count?: number | null;
  province_name: string | null;
  district_name: string | null;
  neighborhood_name: string | null;
  section_visibility: Record<string, boolean> | null;
  created_at?: string | null;
  trial_started_at?: string | null;
  premium_expires_at?: string | null;
  plan_tier?: string | null;
}

export interface CategoryRow {
  id: string;
  name: string;
}

export interface OwnerCatalogData {
  categories: CategoryRow[];
  products: Array<Record<string, unknown>>;
}

export const LEGACY_STORE_SLUGS: Record<string, string> = {
  "demo-aymira-giyim": "kiralik-aymira-giyim",
  "demo-lezzet-duragi": "kiralik-lezzet-duragi",
  "demo-nova-kuafor": "kiralik-nova-kuafor",
  "demo-teknofix": "kiralik-teknofix",
};

export async function fetchStoreMetaAndContent(slug: string, storeId: string) {
  void storeId;
  const { data: articles } = await supabase
    .from("store_articles")
    .select("id, slug, title, summary, content")
    .eq("store_slug", slug)
    .eq("status", "published")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(3);
  return { articles: articles || [] };
}

export async function fetchPublicCatalogRows(storeId: string) {
  const [categoryResult, productResult] = await Promise.all([
    supabase
      .from("product_categories")
      .select("id,name")
      .eq("store_id", storeId)
      .eq("is_active", true)
      .order("sort_order"),
    supabase
      .from("products")
      .select(
        "id,name,slug,description,price_text,price_amount,old_price_amount,badge_tag,fulfillment_region,currency,stock_status,stock_quantity,brand,barcode,variants,image_urls,category_id,is_visible,is_active,source_type,sort_order,metadata"
      )
      .eq("store_id", storeId)
      .eq("is_active", true)
      .eq("is_visible", true)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
  ]);
  return {
    categories: (categoryResult.data || []) as CategoryRow[],
    productRows: (productResult.data || []) as Array<Record<string, unknown>>,
  };
}

export async function fetchPublicStoreRow(slug: string): Promise<PublicStoreRow | null> {
  let result = await supabase
    .from("stores")
    .select(PUBLIC_STORE_SELECT_WITH_APPEARANCE)
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (
    result.error &&
    (result.error.code === "42703" ||
      result.error.message.includes("vitrin_template") ||
      result.error.message.includes("product_card_size"))
  ) {
    result = await supabase
      .from("stores")
      .select(PUBLIC_STORE_SELECT_WITH_VERIFICATION)
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle();
  }

  if (
    result.error &&
    (result.error.code === "42703" ||
      result.error.message.includes("business_verified_at"))
  ) {
    result = await supabase
      .from("stores")
      .select(PUBLIC_STORE_SELECT)
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle();
  }

  const { data, error: storeError } = result;
  if (storeError) {
    console.error(`Public store query failed for slug=${slug}:`, storeError);
    throw storeError;
  }
  if (!data) return null;
  return data as unknown as PublicStoreRow;
}

const GIYIM_DEMO_SABLON_KOK =
  "https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/giyim/";
const R2_SABLON_KOK = "https://cdn.vixrex.com/category-templates/";

export function normalizeDemoTemplateProductImages(
  imageUrls: string[],
  productName: string,
  options: { isDemo?: boolean | null; storeSlug?: string | null; sourceType?: string | null },
): string[] {
  if (!Array.isArray(imageUrls) || imageUrls.length === 0) return [];
  const slug = String(options.storeSlug || "").trim().toLowerCase();
  const isTemplateStore = Boolean(options.isDemo) || slug.startsWith("kiralik-") || slug.startsWith("demo-");
  if (!isTemplateStore) return imageUrls;
  if (String(options.sourceType || "").trim().toLowerCase() === "invoice") return imageUrls;
  const usesTemplateBucket = imageUrls.every((u) => typeof u === "string" && u.includes("/category-templates/"));
  if (!usesTemplateBucket) return imageUrls;

  const tekille = Array.from(
    new Set(imageUrls.filter((u) => typeof u === "string" && u.trim().length > 0)),
  );
  const usesGiyimBucket = tekille.some((u) => u.startsWith(GIYIM_DEMO_SABLON_KOK));
  if (usesGiyimBucket) {
    const ad = String(productName || "").toLocaleLowerCase("tr-TR");
    if (ad.includes("elbise") || ad.includes("abiye")) {
      return [`${GIYIM_DEMO_SABLON_KOK}product-3-40b9e3.jpg`];
    }
    if (ad.includes("pantolon") || ad.includes("etek")) {
      return [`${GIYIM_DEMO_SABLON_KOK}product-2-030a80.jpg`];
    }
    if (ad.includes("gömlek") || ad.includes("gomlek")) {
      return [`${GIYIM_DEMO_SABLON_KOK}product-1-68eaa9.jpg`];
    }
  }
  if (tekille.every((u) => u.startsWith(R2_SABLON_KOK))) {
    return tekille.slice(0, 3);
  }
  return tekille.slice(0, 1);
}

export function mapStoreProducts(
  productRows: Array<Record<string, unknown>>,
  categories: CategoryRow[],
  ownerMode: boolean,
  demoContext?: { isDemo?: boolean | null; storeSlug?: string | null },
): StorefrontProductItem[] {
  const categoryMap = new Map<string, string>();
  categories.forEach((cat) => {
    categoryMap.set(cat.id, cat.name);
  });

  return productRows
    .filter((p: Record<string, unknown>) => (p.name as string)?.trim())
    .map((p: Record<string, unknown>) => {
      const rawImages = Array.isArray(p.image_urls) ? (p.image_urls as string[]) : [];
      const normalizedImages = demoContext
        ? normalizeDemoTemplateProductImages(rawImages, String(p.name || ""), {
            isDemo: demoContext.isDemo,
            storeSlug: demoContext.storeSlug,
            sourceType: p.source_type as string | null,
          })
        : rawImages;
      return {
        id: p.id as string,
        slug: p.slug as string,
        name: p.name as string,
        description: (p.description as string) || undefined,
        price:
          (p.price_text as string) ||
          (p.price_amount != null
            ? `${p.price_amount} ${p.currency}`
            : undefined),
        priceAmount: (p.price_amount as number | null) ?? null,
        currency: (p.currency as string) || undefined,
        stockQuantity: (p.stock_quantity as number | null) ?? null,
        brand: (p.brand as string | null) ?? null,
        barcode: (p.barcode as string | null) ?? null,
        variants: p.variants,
        oldPriceAmount: (p.old_price_amount as number | null) ?? null,
        badgeTag: (p.badge_tag as string | null) ?? null,
        fulfillmentRegion: (p.fulfillment_region as string | null) ?? null,
        imageUrls: normalizedImages,
        categoryId: (p.category_id as string) || undefined,
        category:
          (p.category_id ? categoryMap.get(p.category_id as string) : undefined) ||
          undefined,
        stockStatus: (p.stock_status as string) || undefined,
        isVisible: p.is_visible as boolean,
        source: p.source_type as string,
        metadata: p.metadata,
      };
    })
    .filter((p: StorefrontProductItem) =>
      ownerMode ? Boolean(p.name?.trim()) : isPublicCatalogProduct(p),
    );
}

export async function pasifKartvizitSiniriUygula(
  store: PublicStoreRow,
  urunler: StorefrontProductItem[],
): Promise<{ urunler: StorefrontProductItem[]; pasifKartvizit: boolean; markaRafiAcik: boolean }> {
  if (store.created_at === undefined) return { urunler, pasifKartvizit: false, markaRafiAcik: true };
  let trialStartedAt = store.trial_started_at;
  let premiumExpiresAt = store.premium_expires_at;
  let planTier: string | null | undefined = store.plan_tier;
  try {
    const { data: paketSatiri } = await getSupabaseAdmin()
      .from("stores")
      .select("trial_started_at, premium_expires_at, plan_tier")
      .eq("id", store.id)
      .maybeSingle();
    if (paketSatiri) {
      trialStartedAt = paketSatiri.trial_started_at;
      premiumExpiresAt = paketSatiri.premium_expires_at;
      planTier = paketSatiri.plan_tier;
    }
  } catch {
    console.error("[vitrinStorefrontBundle] paket alanlari okunamadi");
  }
  const paketDurumu = cozMagazaPaketDurumu({
    created_at: store.created_at,
    trial_started_at: trialStartedAt,
    premium_expires_at: premiumExpiresAt,
    plan_tier: planTier,
  });
  if (!paketDurumu.pasifKartvizit) {
    return {
      urunler,
      pasifKartvizit: false,
      markaRafiAcik: paketDurumu.kotalar.markaRafi,
    };
  }
  return {
    urunler: urunler.slice(0, paketDurumu.kotalar.aktifUrun),
    pasifKartvizit: true,
    markaRafiAcik: paketDurumu.kotalar.markaRafi,
  };
}

export async function buildStoreDataBundleFromRow(
  store: PublicStoreRow,
  ownerCatalog: OwnerCatalogData | null = null,
) {
  const slug = store.slug;
  try {
    const { articles } = await fetchStoreMetaAndContent(slug, store.id);
    let categories: CategoryRow[];
    let productRows: Array<Record<string, unknown>>;

    if (ownerCatalog) {
      categories = ownerCatalog.categories;
      productRows = ownerCatalog.products;
    } else {
      const publicCatalog = await fetchPublicCatalogRows(store.id);
      categories = publicCatalog.categories;
      productRows = publicCatalog.productRows;
    }

    let visibleProducts = mapStoreProducts(productRows, categories, Boolean(ownerCatalog), {
      isDemo: store.is_demo,
      storeSlug: store.slug,
    });

    let pasifKartvizit = false;
    let markaRafiAcik = true;
    if (!ownerCatalog) {
      const sinir = await pasifKartvizitSiniriUygula(store, visibleProducts);
      visibleProducts = sinir.urunler;
      pasifKartvizit = sinir.pasifKartvizit;
      markaRafiAcik = sinir.markaRafiAcik;
    }

    return {
      store,
      articles,
      visibleProducts,
      categories,
      pasifKartvizit,
      markaRafiAcik,
    };
  } catch (err) {
    console.error(`Store data fetch error for slug=${slug}:`, err);
    throw err;
  }
}

export const getCachedPublicStoreData = (slug: string) =>
  unstable_cache(
    async () => {
      const row = await fetchPublicStoreRow(slug);
      if (!row) return null;
      return buildStoreDataBundleFromRow(row);
    },
    [`store-${slug}-v2`],
    { tags: [`store-${slug}`, `products-${slug}`], revalidate: 300 },
  )();

export function buildPublicStoreMetadata(store: PublicStoreRow): Metadata {
  const ilceAdi = (store.district_name || "").trim();
  const uzmanlik = (store.business_type || store.kategori || "").trim();
  const magazaAdi = store.name.trim();
  const uzmanlikBasliktaKullanilabilir =
    Boolean(uzmanlik) && uzmanlik.toLocaleLowerCase("tr-TR") !== "diğer";
  const title = !ilceAdi
    ? magazaAdi
      ? `${magazaAdi} - Vixrex`
      : "Vixrex"
    : uzmanlikBasliktaKullanilabilir &&
        !magazaAdi
          .toLocaleLowerCase("tr-TR")
          .includes(uzmanlik.toLocaleLowerCase("tr-TR"))
      ? `${magazaAdi} | ${ilceAdi} ${uzmanlik} - Vixrex`
      : `${magazaAdi} | ${ilceAdi} Mağazası - Vixrex`;
  const description = literalKacislariMetneDonustur(
    store.description || store.corporate_bio || "",
  )
    .replace(/\s+/g, " ")
    .trim();
  const image = store.shelf_image_url || store.logo_url || "";
  const canonicalPath = `/v/${store.slug}`;
  const canonicalUrl = buildSiteUrl(canonicalPath);
  const ogImages = image
    ? [{ url: image.startsWith("http") ? image : buildSiteUrl(image) }]
    : [{ url: buildSiteUrl("/opengraph-image"), width: 1200, height: 630, alt: title }];

  return {
    title,
    description,
    ...(store.is_demo ? { robots: { index: false, follow: true } } : { robots: { index: true, follow: true } }),
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "Vixrex",
      locale: "tr_TR",
      images: ogImages,
      type: "profile",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImages.map((item) => item.url),
    },
  };
}

export async function buildVitrinRenderModel(args: {
  store: PublicStoreRow;
  articles: Array<{ id: string; slug: string; title: string; summary?: string | null; content: string }>;
  visibleProducts: StorefrontProductItem[];
  categories: CategoryRow[];
  ownerTemplatePreview: boolean;
  pasifKartvizit?: boolean;
  markaRafiAcik?: boolean;
}) {
  const { store, articles, visibleProducts, categories, ownerTemplatePreview, pasifKartvizit, markaRafiAcik } = args;
  const galleryItems = safeParseJson<GalleryItem>(store.gallery_items);
  const marketplaceLinks = safeParseJson<MarketplaceLinkItem>(store.marketplace_links);
  const faqItems = safeParseJson<{ id?: string; question?: string; answer?: string }>(
    store.faq_items
  )
    .map((item) => ({
      id: String(item.id || ""),
      question: literalKacislariMetneDonustur(String(item.question || ""))
        .replace(/\s+/g, " ")
        .trim(),
      answer: literalKacislariMetneDonustur(String(item.answer || ""))
        .replace(/\s+/g, " ")
        .trim(),
    }))
    .filter((item) => item.question && item.answer);
  const aboutValues = safeParseJson<{ id?: string; title?: string; description?: string }>(
    store.about_values
  )
    .map((item) => ({
      id: String(item.id || ""),
      title: literalKacislariMetneDonustur(String(item.title || ""))
        .replace(/\s+/g, " ")
        .trim(),
      description: literalKacislariMetneDonustur(String(item.description || ""))
        .replace(/\s+/g, " ")
        .trim(),
    }))
    .filter((item) => item.title && item.description);
  const aboutSection = {
    kicker: literalKacislariMetneDonustur(String(store.about_kicker || ""))
      .replace(/\s+/g, " ")
      .trim(),
    title: literalKacislariMetneDonustur(String(store.about_title || ""))
      .replace(/\s+/g, " ")
      .trim(),
    body: literalKacislariMetneDonustur(String(store.corporate_bio || "")).trim(),
    imageUrl: String(store.about_image_url || "").trim(),
    values: aboutValues,
  };
  const gallerySection = {
    items: galleryItems
      .map((item) => ({
        id: item.id,
        imageUrl: String(item.imageUrl || "").trim(),
        title: literalKacislariMetneDonustur(String(item.title || ""))
          .replace(/\s+/g, " ")
          .trim(),
      }))
      .filter((item) => item.imageUrl),
  };
  const siteUrl = getSiteUrl();
  const publicUrl = buildSiteUrl(`/v/${store.slug}`);
  const qrCodeSrc = await qrSvgDataUriUret(publicUrl);
  const heroImage = String(store.shelf_image_url ?? "").trim();
  const storeAppearance = readStoreAppearance(store);
  const hasPhysicalLocation =
    store.address && store.latitude != null && store.longitude != null;
  const whatsappDigits = normalizeWhatsappDigits(store.whatsapp);
  const waBaseUrl = whatsappDigits ? `https://wa.me/${whatsappDigits}` : null;
  const whatsappActionUrl = waBaseUrl
    ? `${waBaseUrl}?text=${encodeURIComponent(`Merhaba, ${store.name} vitrininiz hakkında bilgi almak istiyorum.`)}`
    : null;
  const displayPhone = String(store.phone || "").trim();
  const phoneDigits = normalizeWhatsappDigits(displayPhone);
  const phoneUrl = phoneDigits ? `tel:+${phoneDigits}` : null;
  const displayEmail = String(store.email || "").trim();
  const displayHeroBadge = ownerTemplatePreview
    ? "ÖRNEK GÖRÜNÜM · DOKUNUP DEĞİŞTİR"
    : literalKacislariMetneDonustur(String(store.hero_badge || ""))
        .replace(/\s+/g, " ")
        .trim();
  const phoneDigitsForSchema = phoneDigits || whatsappDigits;
  const instagramValue = String(store.instagram || "").trim();
  const instagramUrl = (() => {
    if (!instagramValue) return null;
    if (/instagram\.com/i.test(instagramValue)) {
      return normalizeExternalUrl(instagramValue);
    }
    const username = instagramValue.replace(/^@/, "").replace(/\//g, "").trim();
    return username ? `https://instagram.com/${username}` : null;
  })();
  const googleBusinessUrl = normalizeExternalUrl(store.google_business_link);
  const canonicalBranchCode = `VIXREX-${store.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const adresTemelliHaritaSorgusu =
    [store.address, store.neighborhood_name, store.district_name, store.province_name]
      .map((parca) => String(parca || "").trim())
      .filter(Boolean)
      .join(", ");
  const canonicalStoreMapUrl =
    googleBusinessUrl ||
    buildOfficialGoogleMapsSearchUrl({ query: adresTemelliHaritaSorgusu }) ||
    (store.address
      ? buildOfficialGoogleMapsSearchUrl({ query: store.address })
      : hasPhysicalLocation
        ? buildOfficialGoogleMapsSearchUrl({
            query: `${store.name} ${store.latitude},${store.longitude}`,
          })
        : null);
  const mapsUrl = canonicalStoreMapUrl;
  const mapsEmbedUrl =
    store.latitude != null && store.longitude != null
      ? `https://maps.google.com/maps?q=${store.latitude},${store.longitude}&output=embed`
      : store.address
        ? `https://maps.google.com/maps?q=${encodeURIComponent(store.address)}&output=embed`
        : null;
  const isServiceStore =
    visibleProducts.length > 0 &&
    visibleProducts.every(
      (p) => normalizeProductMetadata(p.metadata).itemKind === "service"
    );
  const rawCollections = deriveCollections(visibleProducts);
  const collections = rawCollections.map((col) => {
    const firstProduct = visibleProducts.find(
      (p) => p.category === col.name && Array.isArray(p.imageUrls) && (p.imageUrls as string[]).length > 0
    );
    const imageUrl = (firstProduct?.imageUrls as string[] | undefined)?.[0] ?? undefined;
    return { ...col, imageUrl };
  });
  const vitrinProfile = resolveVitrinProfile(store.kategori, store.business_type);
  const markaRafiIzinli =
    markaRafiAcik !== undefined
      ? markaRafiAcik
      : pasifKartvizit === true
        ? false
        : store.created_at !== undefined
          ? cozMagazaPaketDurumu(store).kotalar.markaRafi
          : true;
  const markaRafi = markaRafiIzinli
    ? vitrinMarkaRafiniCikar(
        visibleProducts.map((p) => ({
          id: String(p.id ?? ""),
          slug: String(p.slug ?? ""),
          name: p.name,
          brand: p.brand ?? null,
          source_type: p.source ?? null,
          isVisible: p.isVisible,
          imageUrls: p.imageUrls,
        })),
      )
    : [];
  const displayDescription = literalKacislariMetneDonustur(
    store.description || store.corporate_bio || "",
  )
    .replace(/\s+/g, " ")
    .trim();
  const displayAddress = normalizeAddressDisplay(store.address);

  const categoryLower = (store.kategori || "").toLowerCase();
  const kategoriId = resolveBusinessCategory(store.kategori || "")?.id ?? "";
  let businessType = "LocalBusiness";
  if (kategoriId === "giyim" || kategoriId === "butik") {
    businessType = "ClothingStore";
  } else if (kategoriId === "gida") {
    businessType = "GroceryStore";
  } else if (kategoriId === "dekorasyon") {
    businessType = "HomeGoodsStore";
  } else if (kategoriId === "elektronik") {
    businessType = "ElectronicsStore";
  } else if (kategoriId === "kozmetik" || kategoriId === "kirtasiye") {
    businessType = "Store";
  } else if (categoryLower.includes("kuaför") || categoryLower.includes("hair")) {
    businessType = "HairSalon";
  } else if (
    categoryLower.includes("güzellik") ||
    categoryLower.includes("beauty") ||
    categoryLower.includes("bakım")
  ) {
    businessType = "BeautySalon";
  }

  const weekMap = resolveWeekMap(store.working_hours);
  const workingHoursToday = weekMap ? formatTodayLine(weekMap) : null;
  const workingHoursWeek = weekMap ? formatWeekLines(weekMap) : [];
  const openState = resolveOpenState(weekMap, store.status);
  const displayStatus = openState.detail
    ? `${openState.label} · ${openState.detail}`
    : openState.label;

  const breadcrumbSchema = {
    "@type": "BreadcrumbList",
    "@id": `${publicUrl}#breadcrumb`,
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Ana Sayfa",
        item: siteUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: store.name,
        item: publicUrl,
      },
    ],
  };

  const openingHoursSpecification = weekMap
    ? toOpeningHoursSpecification(weekMap)
    : undefined;

  const schemaDescription = literalKacislariMetneDonustur(
    store.description?.trim() || store.corporate_bio?.trim() || "",
  )
    .replace(/\s+/g, " ")
    .trim();
  const schemaImage =
    store.shelf_image_url?.trim() || store.logo_url?.trim() || "";
  const schemaLogo = store.logo_url?.trim() || "";
  const schemaEmail = displayEmail.includes("@") ? displayEmail : "";
  const schemaSameAs = [instagramUrl, googleBusinessUrl].filter(
    (value): value is string => typeof value === "string" && /^https?:\/\//i.test(value),
  );
  const schemaAreaServed = [store.district_name, store.province_name]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .join(", ");
  const markaZenginlestirme = magazaJsonLdMarkaRafiniZenginlestir(
    markaRafi.map((m) => ({ marka: m.marka, urunSayisi: m.urunSayisi })),
    publicUrl,
  );
  const jsonLdMarkalar = markaRafi
    .slice(0, 12)
    .map((m) => m.marka)
    .filter(Boolean)
    .map((name) => ({ "@type": "Brand" as const, name }));

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": businessType,
        "@id": `${publicUrl}#store`,
        name: store.name,
        branchCode: canonicalBranchCode,
        ...(schemaDescription ? { description: schemaDescription } : {}),
        ...(schemaImage ? { image: schemaImage } : {}),
        ...(schemaLogo ? { logo: schemaLogo } : {}),
        telephone: phoneDigitsForSchema ? `+${phoneDigitsForSchema}` : undefined,
        ...(schemaEmail ? { email: schemaEmail } : {}),
        ...(schemaSameAs.length > 0 ? { sameAs: schemaSameAs } : {}),
        url: publicUrl,
        address:
          hasPhysicalLocation || store.address || store.district_name || store.province_name
            ? {
                "@type": "PostalAddress",
                ...(displayAddress || store.address
                  ? { streetAddress: displayAddress || store.address }
                  : {}),
                ...(store.district_name ? { addressLocality: store.district_name } : {}),
                ...(store.province_name ? { addressRegion: store.province_name } : {}),
                addressCountry: "TR",
              }
            : undefined,
        geo: hasPhysicalLocation
          ? {
              "@type": "GeoCoordinates",
              latitude: store.latitude,
              longitude: store.longitude,
            }
          : undefined,
        hasMap: canonicalStoreMapUrl || undefined,
        openingHoursSpecification: openingHoursSpecification,
        ...(schemaAreaServed ? { areaServed: schemaAreaServed } : {}),
        ...(phoneDigitsForSchema || schemaEmail
          ? {
              contactPoint: {
                "@type": "ContactPoint",
                contactType: "customer support",
                ...(phoneDigitsForSchema ? { telephone: `+${phoneDigitsForSchema}` } : {}),
                ...(schemaEmail ? { email: schemaEmail } : {}),
                availableLanguage: ["tr"],
              },
            }
          : {}),
        ...(markaZenginlestirme?.knowsAbout && markaZenginlestirme.knowsAbout.length > 0
          ? { knowsAbout: markaZenginlestirme.knowsAbout }
          : {}),
        ...(jsonLdMarkalar.length > 0 ? { brand: jsonLdMarkalar } : {}),
        ...(markaZenginlestirme?.makesOffer ? { hasOfferCatalog: markaZenginlestirme.makesOffer } : {}),
      },
      {
        "@type": "WebPage",
        "@id": `${publicUrl}#webpage`,
        url: publicUrl,
        name: `${store.name} | Vixrex`,
        ...(schemaDescription ? { description: schemaDescription } : {}),
      },
      ...(visibleProducts.length > 0
        ? [
            {
              "@type": "ItemList",
              "@id": `${publicUrl}#products`,
              name: `${store.name} ürünleri`,
              itemListElement: visibleProducts.slice(0, 12).map((product, index) => {
                return {
                  "@type": "ListItem",
                  position: index + 1,
                  url: buildSiteUrl(
                    `/v/${store.slug}/urun/${getProductUrlSlug(product, index)}`
                  ),
                  name: product.name,
                };
              }),
            },
          ]
        : []),
      breadcrumbSchema,
      ...(faqItems.length > 0
        ? [
            {
              "@type": "FAQPage",
              "@id": `${publicUrl}#faq`,
              mainEntity: faqItems.map((item) => ({
                "@type": "Question",
                name: item.question,
                acceptedAnswer: { "@type": "Answer", text: item.answer },
              })),
            },
          ]
        : []),
    ],
  };

  const sharedStoreProps = {
    storeName: store.name,
    storeSlug: store.slug,
    kategori: store.kategori,
    businessType: store.business_type,
    status: displayStatus,
    isClosed: !openState.isOpen,
    openStateSource: openState.source,
    logoUrl: store.logo_url,
    heroImage,
    vitrinTemplate: storeAppearance.vitrinTemplate,
    productCardSize: storeAppearance.productCardSize,
    heroBadge: displayHeroBadge || null,
    description: displayDescription,
    corporateBio: store.corporate_bio,
    address: displayAddress,
    phone: displayPhone || null,
    phoneUrl,
    email: displayEmail || null,
    aboutSection,
    gallerySection,
    faqItems,
    workingHoursToday,
    workingHoursWeek,
    googleBusinessLink: store.google_business_link,
    publicUrl,
    whatsappUrl: whatsappActionUrl,
    instagramUrl,
    mapsUrl,
    mapsEmbedUrl,
    profile: vitrinProfile,
    collections,
    productCount: visibleProducts.length,
    isServiceStore,
    galleryItems: gallerySection.items,
    marketplaceLinks,
    articles,
  };

  const profileViewProps = {
    ...sharedStoreProps,
    markaRafi,
    isBusinessVerified: Boolean(store.business_verified_at),
    qrCodeSrc,
    sectionVisibility: store.section_visibility,
    provinceName: store.province_name,
    districtName: store.district_name,
    neighborhoodName: store.neighborhood_name,
  };

  const catalogProps = {
    storeSlug: store.slug,
    storeName: store.name,
    whatsappBaseUrl: waBaseUrl,
    storeLocationText: displayAddress,
    storeMapsUrl: mapsUrl,
    storeDistrictName: store.district_name,
    storeNeighborhoodName: store.neighborhood_name,
    storeProvinceName: store.province_name,
    products: visibleProducts,
    categoryMap: (categories || []).map((c) => ({ id: c.id, name: c.name })),
    fallbackImage: store.logo_url || "/images/vixrex_v_crystal_mascot.webp",
    storeInitial: store.name?.trim()?.[0]?.toUpperCase() || "V",
    cartEnabled: pasifKartvizit !== true,
    productCardSize: storeAppearance.productCardSize,
  };

  return {
    jsonLd,
    sharedStoreProps,
    profileViewProps,
    catalogProps,
    vitrinTemplate: storeAppearance.vitrinTemplate,
    productCardSize: storeAppearance.productCardSize,
  };
}

export type VitrinRenderModel = Awaited<ReturnType<typeof buildVitrinRenderModel>>;

import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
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
import { getVitrinCopy, normalizeAddressDisplay } from "@/lib/vitrinCopy";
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
import {
  PUBLIC_STORE_SELECT,
  PUBLIC_STORE_SELECT_WITH_VERIFICATION,
} from "@/lib/publicStoreSelect";

export interface StorefrontProductItem extends ProductItem {
  id: string;
  slug: string;
  priceAmount?: number | null;
  currency?: string;
  stockQuantity?: number | null;
  brand?: string | null;
  barcode?: string | null;
  variants?: unknown;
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
  website: string | null;
  address: string | null;
  status: string | null;
  marketplace_links: unknown;
  gallery_items: unknown;
  faq_items: unknown;
  about_kicker: string | null;
  about_title: string | null;
  about_image_url: string | null;
  about_image_caption: string | null;
  about_values: unknown;
  gallery_section_kicker: string | null;
  gallery_section_title: string | null;
  show_storefront_rating: boolean | null;
  show_directions_link: boolean | null;
  references_link: string | null;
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
  product_storage_version: number | null;
  theme_preset?: string | null;
  rating_score?: number | null;
  review_count?: number | null;
  featured_banner_label: string | null;
  featured_banner_title: string | null;
  featured_banner_description: string | null;
  featured_banner_image_url: string | null;
  featured_banner_price_text: string | null;
  hero_location_text: string | null;
  map_label: string | null;
  province_name: string | null;
  district_name: string | null;
  neighborhood_name: string | null;
  category_section_title: string | null;
  product_section_title: string | null;
  gallery_action_label: string | null;
  gallery_action_href: string | null;
  blog_section_kicker: string | null;
  blog_section_title: string | null;
  faq_section_kicker: string | null;
  faq_section_title: string | null;
  faq_section_description: string | null;
  section_visibility: Record<string, boolean> | null;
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
  const [bookingResult, articlesResult] = await Promise.all([
    supabase
      .from("booking_settings")
      .select("is_enabled, capacity, working_hours, lunch_break")
      .eq("store_slug", slug)
      .maybeSingle(),
    supabase
      .from("store_articles")
      .select("id, slug, title, summary, content")
      .eq("store_slug", slug)
      .eq("status", "published")
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(3),
  ]);
  return {
    bookingSettings: bookingResult.data,
    articles: articlesResult.data || [],
  };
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
    .select(PUBLIC_STORE_SELECT_WITH_VERIFICATION)
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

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

export function mapStoreProducts(
  productRows: Array<Record<string, unknown>>,
  categories: CategoryRow[],
  ownerMode: boolean,
): StorefrontProductItem[] {
  const categoryMap = new Map<string, string>();
  categories.forEach((cat) => {
    categoryMap.set(cat.id, cat.name);
  });

  return productRows
    .filter((p: Record<string, unknown>) => (p.name as string)?.trim())
    .map((p: Record<string, unknown>) => ({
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
      imageUrls: Array.isArray(p.image_urls) ? (p.image_urls as string[]) : [],
      categoryId: (p.category_id as string) || undefined,
      category:
        (p.category_id ? categoryMap.get(p.category_id as string) : undefined) ||
        undefined,
      stockStatus: (p.stock_status as string) || undefined,
      isVisible: p.is_visible as boolean,
      source: p.source_type as string,
      metadata: p.metadata,
    }))
    .filter((p: StorefrontProductItem) =>
      ownerMode ? Boolean(p.name?.trim()) : isPublicCatalogProduct(p),
    );
}

export async function buildStoreDataBundleFromRow(
  store: PublicStoreRow,
  ownerCatalog: OwnerCatalogData | null = null,
) {
  const slug = store.slug;
  try {
    const { bookingSettings, articles } = await fetchStoreMetaAndContent(slug, store.id);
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

    const visibleProducts = mapStoreProducts(productRows, categories, Boolean(ownerCatalog));

    return {
      store,
      bookingSettings,
      articles,
      visibleProducts,
      categories,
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
  const description =
    store.description || store.corporate_bio || `${store.name} Dijital Vitrini`;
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
  bookingSettings: Record<string, unknown> | null;
  articles: Array<{ id: string; slug: string; title: string; summary?: string | null; content: string }>;
  visibleProducts: StorefrontProductItem[];
  categories: CategoryRow[];
  ownerTemplatePreview: boolean;
}) {
  const { store, bookingSettings, articles, visibleProducts, categories, ownerTemplatePreview } = args;
  const galleryItems = safeParseJson<GalleryItem>(store.gallery_items);
  const marketplaceLinks = safeParseJson<MarketplaceLinkItem>(store.marketplace_links);
  const faqItems = safeParseJson<{ id?: string; question?: string; answer?: string }>(
    store.faq_items
  )
    .map((item) => ({
      id: String(item.id || ""),
      question: String(item.question || "").trim(),
      answer: String(item.answer || "").trim(),
    }))
    .filter((item) => item.question && item.answer);
  const aboutValues = safeParseJson<{ id?: string; title?: string; description?: string }>(
    store.about_values
  )
    .map((item) => ({
      id: String(item.id || ""),
      title: String(item.title || "").trim(),
      description: String(item.description || "").trim(),
    }))
    .filter((item) => item.title && item.description);
  const aboutSection = {
    kicker: String(store.about_kicker || "").trim(),
    title: String(store.about_title || "").trim(),
    body: String(store.corporate_bio || "").trim(),
    imageUrl: String(store.about_image_url || "").trim(),
    imageCaption: String(store.about_image_caption || "").trim(),
    values: aboutValues,
  };
  const gallerySection = {
    kicker: String(store.gallery_section_kicker || "").trim(),
    title: String(store.gallery_section_title || "").trim(),
    items: galleryItems
      .map((item) => ({
        id: item.id,
        imageUrl: String(item.imageUrl || "").trim(),
        title: String(item.title || "").trim(),
      }))
      .filter((item) => item.imageUrl),
  };
  const showDirectionsLink = store.show_directions_link !== false;
  const showStorefrontRating = store.show_storefront_rating === true;
  const ratingScore =
    typeof store.rating_score === "number" ? store.rating_score : null;
  const reviewCount =
    typeof store.review_count === "number" ? store.review_count : null;

  const siteUrl = getSiteUrl();
  const publicUrl = buildSiteUrl(`/v/${store.slug}`);
  const qrCodeSrc = await qrSvgDataUriUret(publicUrl);
  const heroImage = store.shelf_image_url || "";
  const hasPhysicalLocation =
    store.address && store.latitude != null && store.longitude != null;
  const isBookingEnabled = Boolean((bookingSettings as { is_enabled?: boolean } | null)?.is_enabled);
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
    : String(store.hero_badge || "").trim();
  const phoneDigitsForSchema = phoneDigits || whatsappDigits;
  const featuredBanner = (() => {
    const label = String(store.featured_banner_label || "").trim();
    const title = String(store.featured_banner_title || "").trim();
    const description = String(store.featured_banner_description || "").trim();
    const priceText = String(store.featured_banner_price_text || "").trim();
    const imageUrl = String(store.featured_banner_image_url || "").trim();
    if (!label && !title && !description && !priceText && !imageUrl) {
      return null;
    }
    return { label, title, description, priceText, imageUrl };
  })();
  const instagramValue = String(store.instagram || "").trim();
  const instagramUrl = (() => {
    if (!instagramValue) return null;
    if (/instagram\.com/i.test(instagramValue)) {
      return normalizeExternalUrl(instagramValue);
    }
    const username = instagramValue.replace(/^@/, "").replace(/\//g, "").trim();
    return username ? `https://instagram.com/${username}` : null;
  })();
  const websiteUrl = normalizeExternalUrl(store.website);
  const referencesUrl = normalizeExternalUrl(store.references_link);
  const googleBusinessUrl = normalizeExternalUrl(store.google_business_link);
  const canonicalBranchCode = `VIXREX-${store.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const canonicalStoreMapUrl =
    googleBusinessUrl ||
    (store.address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(store.address)}`
      : hasPhysicalLocation
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${store.name} ${store.latitude},${store.longitude}`)}`
        : null);
  const mapsUrl = showDirectionsLink ? canonicalStoreMapUrl : null;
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
  const vitrinCopy = getVitrinCopy(vitrinProfile.id);
  const displayDescription =
    store.description ||
    store.corporate_bio ||
    vitrinCopy.defaultBio(store.name);
  const displayAddress = normalizeAddressDisplay(store.address);

  const categoryLower = (store.kategori || "").toLowerCase();
  let businessType = "LocalBusiness";
  if (categoryLower.includes("kuaför") || categoryLower.includes("hair")) {
    businessType = "HairSalon";
  } else if (
    categoryLower.includes("güzellik") ||
    categoryLower.includes("beauty") ||
    categoryLower.includes("bakım")
  ) {
    businessType = "BeautySalon";
  }

  const weekMap = resolveWeekMap(
    (bookingSettings as { working_hours?: unknown } | null)?.working_hours,
    store.working_hours,
  );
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

  const schemaDescription =
    store.description?.trim() || store.corporate_bio?.trim() || "";
  const schemaImage =
    store.shelf_image_url?.trim() || store.logo_url?.trim() || "";
  const schemaLogo = store.logo_url?.trim() || "";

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

  const markaRafi = vitrinMarkaRafiniCikar(
    visibleProducts.map((p) => ({
      id: String(p.id ?? ""),
      slug: String(p.slug ?? ""),
      name: p.name,
      brand: p.brand ?? null,
      source_type: p.source ?? null,
    })),
  );

  const sharedStoreProps = {
    storeName: store.name,
    storeSlug: store.slug,
    kategori: store.kategori,
    businessType: store.business_type,
    status: displayStatus,
    isClosed: !openState.isOpen,
    logoUrl: store.logo_url,
    heroImage,
    heroBadge: displayHeroBadge || null,
    description: displayDescription,
    corporateBio: store.corporate_bio,
    address: displayAddress,
    phone: displayPhone || null,
    phoneUrl,
    email: displayEmail || null,
    featuredBanner,
    aboutSection,
    gallerySection,
    faqItems,
    showStorefrontRating,
    ratingScore,
    reviewCount,
    workingHoursToday,
    workingHoursWeek,
    googleBusinessLink: store.google_business_link,
    publicUrl,
    whatsappUrl: whatsappActionUrl,
    instagramUrl,
    websiteUrl,
    mapsUrl,
    mapsEmbedUrl,
    referencesUrl,
    isBookingEnabled,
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
    heroLocationText: store.hero_location_text,
    mapLabel: store.map_label,
    provinceName: store.province_name,
    districtName: store.district_name,
    neighborhoodName: store.neighborhood_name,
    categorySectionTitle: store.category_section_title,
    productSectionTitle: store.product_section_title,
    galleryActionLabel: store.gallery_action_label,
    galleryActionHref: store.gallery_action_href,
    blogSectionKicker: store.blog_section_kicker,
    blogSectionTitle: store.blog_section_title,
    faqSectionKicker: store.faq_section_kicker,
    faqSectionTitle: store.faq_section_title,
    faqSectionDescription: store.faq_section_description,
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
  };

  return {
    jsonLd,
    sharedStoreProps,
    profileViewProps,
    catalogProps,
    featuredBanner,
  };
}

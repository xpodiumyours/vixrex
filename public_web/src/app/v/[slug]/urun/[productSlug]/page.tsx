import { Metadata } from "next";
import { notFound } from "next/navigation";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import {
  getProductImages,
  normalizeExternalUrl,
  normalizeWhatsappDigits,
} from "@/lib/products";
import { buildConsumerDetailFacts } from "@/lib/productCardPresentation";
import { normalizeProductMetadata } from "@/lib/productRichData";
import {
  buildLocalBusinessSeller,
  buildPhysicalProductStructuredData,
  buildProductVideoStructuredData,
  parseProductPriceAmount,
  resolveProductYouTubeUrl,
  type SellerLocation,
} from "@/lib/productStructuredData";
import type { RichProductItem } from "@/lib/richProductItem";
import { buildSiteUrl, getSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { tutarYazisi, buildVariantOptionGroups, productVariantsForTemplate } from "@/lib/productCardPresentation";
import { buildFaqPageJsonLd, buildWebPageSpeakableJsonLd, buildProductAeoFaqItems } from "@/lib/seoAeoFaq";
import ProductDetailExperience from "@/components/ProductDetailExperience";
import VitrinCartDock from "@/components/VitrinCartDock";

export const revalidate = 900;

interface PageProps {
  params: Promise<{ slug: string; productSlug: string }>;
}

interface StoreRow {
  id: string;
  slug: string;
  name: string;
  description?: string;
  corporate_bio?: string;
  whatsapp?: string;
  instagram?: string;
  address?: string;
  district_name?: string | null;
  neighborhood_name?: string | null;
  province_name?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  google_business_link?: string | null;
  logo_url?: string;
  shelf_image_url?: string;
  is_published?: boolean;
  is_demo?: boolean | null;
  product_storage_version?: number;
}

interface ProductRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price_text: string | null;
  price_amount: number | null;
  old_price_amount?: number | null;
  badge_tag?: string | null;
  fulfillment_region?: string | null;
  currency: string;
  stock_status: string | null;
  stock_quantity: number | null;
  brand: string | null;
  barcode: string | null;
  metadata: unknown;
  variants: unknown;
  seo_title: string | null;
  seo_description: string | null;
  image_urls: string[];
  category_id: string | null;
  is_visible: boolean;
  is_active: boolean;
  source_type: string;
}

interface CategoryRow {
  id: string;
  name: string;
}

async function _getProductData(slug: string, productSlug: string) {
  const { data: store, error } = await supabase
    .from("stores")
    .select(
      "id,slug,name,description,corporate_bio,whatsapp,instagram,address,district_name,neighborhood_name,province_name,latitude,longitude,google_business_link,logo_url,shelf_image_url,is_published,is_demo,product_storage_version",
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .single<StoreRow>();

  if (error || !store) return null;

  if (store.id) {
    const { data: productRow } = await supabase
      .from("products")
      .select(
        "id,name,slug,description,price_text,price_amount,old_price_amount,badge_tag,fulfillment_region,currency,stock_status,stock_quantity,brand,barcode,metadata,variants,seo_title,seo_description,image_urls,category_id,is_visible,is_active,source_type,created_at,updated_at",
      )
      .eq("store_id", store.id)
      .eq("slug", productSlug)
      .eq("is_active", true)
      .maybeSingle<ProductRow>();

    if (!productRow?.id || !productRow.name?.trim() || !productRow.is_visible) {
      return null;
    }

    const { data: cat } = productRow.category_id
      ? await supabase
          .from("product_categories")
          .select("name")
          .eq("id", productRow.category_id)
          .maybeSingle<CategoryRow>()
      : { data: null as CategoryRow | null };
    const categoryName = cat?.name || "";

    const product: RichProductItem = {
      id: productRow.id,
      slug: productRow.slug,
      name: productRow.name,
      description: productRow.description || undefined,
      price:
        productRow.price_text ||
        (productRow.price_amount != null
          ? `${productRow.price_amount} ${productRow.currency}`
          : undefined),
      priceAmount: productRow.price_amount,
      currency: productRow.currency,
      oldPriceAmount: productRow.old_price_amount ?? null,
      badgeTag: productRow.badge_tag ?? null,
      fulfillmentRegion: productRow.fulfillment_region ?? null,
      imageUrls: Array.isArray(productRow.image_urls) ? productRow.image_urls : [],
      category: categoryName || undefined,
      stockStatus: productRow.stock_status || undefined,
      stockQuantity: productRow.stock_quantity,
      brand: productRow.brand,
      barcode: productRow.barcode,
      metadata: productRow.metadata,
      variants: productRow.variants,
      seoTitle: productRow.seo_title,
      seoDescription: productRow.seo_description,
      isVisible: productRow.is_visible,
      source: productRow.source_type,
    };

    const rawDates = productRow as { updated_at?: string | null; created_at?: string | null };
    return {
      store,
      product,
      productSlug: productRow.slug,
      videoUploadDate: rawDates.updated_at || rawDates.created_at || null,
    };
  }

  return null;
}

const getProductData = (slug: string, productSlug: string) =>
  unstable_cache(
    () => _getProductData(slug, productSlug),
    [`product-${slug}-${productSlug}`],
    {
      tags: [`store-${slug}`, `products-${slug}`, `product-${slug}-${productSlug}`],
      revalidate: 900,
    },
  )();

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const data = await getProductData(params.slug, params.productSlug);
  if (!data) return { robots: { index: false, follow: false } };

  const { store, product, productSlug } = data;
  const metadata = normalizeProductMetadata(product.metadata);
  const isService = metadata.itemKind === "service";

  const title = product.seoTitle || `${product.name} - ${store.name} | Vixrex`;
  const description =
    product.seoDescription ||
    product.description ||
    `${store.name} vitrindeki ${product.name} ${isService ? "hizmeti" : "ürünü"} için detay ve iletişim bilgileri.`;
  const canonicalPath = `/v/${store.slug}/urun/${productSlug}`;
  const canonicalUrl = buildSiteUrl(canonicalPath);
  const ogCardUrl = buildSiteUrl(`${canonicalPath}/opengraph-image`);
  const ogImages = [{ url: ogCardUrl, width: 1200, height: 630, alt: title }];

  const sharedMeta: Metadata = {
    title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "Vixrex",
      locale: "tr_TR",
      images: ogImages,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImages.map((item) => item.url),
    },
  };

  if (store.is_demo) {
    return { ...sharedMeta, robots: { index: false, follow: true } };
  }

  return {
    ...sharedMeta,
    robots: { index: true, follow: true },
  };
}

export default async function ProductDetailPage(props: PageProps) {
  const params = await props.params;
  const data = await getProductData(params.slug, params.productSlug);
  if (!data) notFound();

  const { store, product, productSlug, videoUploadDate } = data;
  const metadata = normalizeProductMetadata(product.metadata);
  const isService = metadata.itemKind === "service";
  const siteUrl = getSiteUrl();
  const publicUrl = buildSiteUrl(`/v/${store.slug}/urun/${productSlug}`);
  const storeUrl = `/v/${store.slug}`;
  const resolvedStoreMapsUrl =
    normalizeExternalUrl(store.google_business_link) ||
    (store.address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(store.address)}`
      : typeof store.latitude === "number" && typeof store.longitude === "number"
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${store.name} ${store.latitude},${store.longitude}`)}`
        : null);
  const storeLocation: SellerLocation = {
    url: buildSiteUrl(storeUrl),
    address: store.address || null,
    locality: store.district_name || null,
    region: store.province_name || null,
    latitude: store.latitude ?? null,
    longitude: store.longitude ?? null,
    branchCode: `VIXREX-${store.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`,
    mapsUrl: resolvedStoreMapsUrl,
  };
  const phoneDigits = normalizeWhatsappDigits(store.whatsapp);
  const itemAccusative = isService ? "hizmeti" : "ürünü";
  const productDetailUrl = buildSiteUrl(`/v/${store.slug}/urun/${productSlug}`);
  const whatsappUrl = phoneDigits
    ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(
        `Merhaba, ${store.name} vitrininizdeki '${product.name}' ${itemAccusative} hakkında bilgi almak istiyorum.\nÜrün: ${productDetailUrl}`,
      )}`
    : null;
  const instagramValue = String(store.instagram || "").trim();
  const instagramUrl = (() => {
    if (!instagramValue) return null;
    if (/instagram\.com/i.test(instagramValue)) return normalizeExternalUrl(instagramValue);
    const username = instagramValue.replace(/^@/, "").replace(/\//g, "").trim();
    return username ? `https://instagram.com/${username}` : null;
  })();
  const sourceUrl = normalizeExternalUrl(product.sourcePermalink);
  const productImages = getProductImages(product);
  const fallbackImage = store.shelf_image_url || store.logo_url || "";
  const images =
    productImages.length > 0
      ? productImages
      : fallbackImage
        ? [fallbackImage]
        : [];
  const productDescription =
    product.seoDescription ||
    product.description ||
    store.description ||
    store.corporate_bio ||
    `${store.name} vitrindeki ${product.name} ${itemAccusative} için detay ve iletişim bilgileri.`;
  const structuredPrice =
    product.priceAmount != null
      ? String(product.priceAmount)
      : parseProductPriceAmount(product.price);
  const detailFacts = buildConsumerDetailFacts({
    brand: product.brand,
    barcode: product.barcode,
    metadata: product.metadata,
  }).filter((fact) => fact.key !== "brand");
  const structuredData = isService
    ? {
        "@context": "https://schema.org",
        "@type": "Service",
        "@id": `${publicUrl}#service`,
        name: product.name,
        description: productDescription,
        image: images.length > 0 ? images : undefined,
        serviceType: metadata.service?.serviceType || product.category || undefined,
        areaServed: product.fulfillmentRegion || undefined,
        url: publicUrl,
        provider: buildLocalBusinessSeller(store.name, storeLocation),
        offers: structuredPrice
          ? {
              "@type": "Offer",
              priceCurrency: product.currency || "TRY",
              price: structuredPrice,
              url: publicUrl,
              seller: buildLocalBusinessSeller(store.name, storeLocation),
            }
          : undefined,
      }
    : buildPhysicalProductStructuredData({
        product,
        productUrl: publicUrl,
        storeName: store.name,
        description: productDescription,
        images: productImages,
        storeLocation,
      });
  const youtubeVideoUrl = resolveProductYouTubeUrl(product.metadata);
  const videoJsonLd = youtubeVideoUrl
    ? buildProductVideoStructuredData({
        productName: product.name,
        description: productDescription,
        productUrl: publicUrl,
        videoUrl: youtubeVideoUrl,
        uploadDate: videoUploadDate,
      })
    : null;

  const storeJsonLd =
    store.address || store.district_name || store.province_name
      ? {
          "@context": "https://schema.org",
          "@type": "LocalBusiness",
          "@id": `${buildSiteUrl(storeUrl)}#store`,
          name: store.name,
          branchCode: storeLocation.branchCode || undefined,
          url: buildSiteUrl(storeUrl),
          hasMap: resolvedStoreMapsUrl || undefined,
          image: store.logo_url || store.shelf_image_url || undefined,
          address: {
            "@type": "PostalAddress",
            ...(store.address ? { streetAddress: store.address } : {}),
            ...(store.district_name ? { addressLocality: store.district_name } : {}),
            ...(store.province_name ? { addressRegion: store.province_name } : {}),
            addressCountry: "TR",
          },
          ...(typeof store.latitude === "number" && typeof store.longitude === "number"
            ? {
                geo: {
                  "@type": "GeoCoordinates",
                  latitude: store.latitude,
                  longitude: store.longitude,
                },
              }
            : {}),
        }
      : null;

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: siteUrl },
      {
        "@type": "ListItem",
        position: 2,
        name: store.name,
        item: buildSiteUrl(`/v/${store.slug}`),
      },
      { "@type": "ListItem", position: 3, name: product.name, item: publicUrl },
    ],
  };

  const productPriceText =
    product.priceAmount != null && Number.isFinite(product.priceAmount) && product.priceAmount > 0
      ? tutarYazisi(product.priceAmount)
      : "";
  const normalizedVariants = productVariantsForTemplate(
    product.variants,
    metadata.templateKey,
    metadata.lunaInvoice,
  );
  const variantGroups = buildVariantOptionGroups(
    product.variants,
    metadata.templateKey,
    metadata.lunaInvoice,
  );
  const variantLabels = variantGroups
    .map((group) => {
      const values = group.values.map((value) => String(value || "").trim()).filter(Boolean);
      if (values.length === 0) return "";
      return `${group.label}: ${values.join(", ")}`;
    })
    .filter(Boolean);
  const allVariantsOutOfStock =
    normalizedVariants.length > 0 &&
    !normalizedVariants.some((variant) => {
      if (variant.stockQuantity != null) return variant.stockQuantity > 0;
      const status = String(variant.stockStatus || "").trim().toLocaleLowerCase("tr-TR");
      if (!status) return true;
      return !["tükendi", "tukendi", "stokta yok", "mevcut değil", "mevcut degil", "out of stock", "unavailable"].some((token) => status.includes(token));
    });
  const productOutOfStock =
    !isService &&
    (normalizedVariants.length > 0
      ? allVariantsOutOfStock
      : product.stockQuantity === 0 ||
        ["tükendi", "tukendi", "stokta yok", "mevcut değil", "mevcut degil", "out of stock", "unavailable"].some((token) =>
          String(product.stockStatus || "").trim().toLocaleLowerCase("tr-TR").includes(token),
        ));
  const cartEnabled = !isService && !productOutOfStock;
  const storeLocationLabel = [store.neighborhood_name, store.district_name, store.province_name]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .join(", ");
  const addressText = String(store.address || "").trim() || storeLocationLabel;
  const faqItems = buildProductAeoFaqItems({
    productName: product.name,
    storeName: store.name,
    priceText: productPriceText || null,
    isService,
    isOutOfStock: productOutOfStock,
    cartEnabled,
    variantLabels,
    addressText: addressText || null,
    mapsUrl: resolvedStoreMapsUrl,
  });
  const faqJsonLd =
    faqItems.length > 0
      ? {
          "@context": "https://schema.org",
          "@graph": [
            buildWebPageSpeakableJsonLd({
              pageUrl: publicUrl,
              name: `${product.name} - ${store.name}`,
              description: productDescription,
              speakableCssSelectors: ["h1", "#urun-hizli-cevaplar"],
            }),
            buildFaqPageJsonLd({
              pageUrl: publicUrl,
              pageName: `${product.name} - ${store.name}`,
              items: faqItems,
            }),
          ],
        }
      : null;

  return (
    <>
      {structuredData ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(structuredData) }}
        />
      ) : null}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(breadcrumbJsonLd) }}
      />
      {storeJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(storeJsonLd) }}
        />
      ) : null}
      {videoJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(videoJsonLd) }}
        />
      ) : null}
      {faqJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(faqJsonLd) }}
        />
      ) : null}
      <ProductDetailExperience
        product={product}
        images={images}
        storeName={store.name}
        storeSlug={store.slug}
        storeUrl={storeUrl}
        productSlug={productSlug}
        detailFacts={detailFacts}
        whatsappUrl={whatsappUrl}
        instagramUrl={instagramUrl}
        sourceUrl={sourceUrl}
        storeAddress={store.address || null}
        storeDistrictName={store.district_name || null}
        storeNeighborhoodName={store.neighborhood_name || null}
        storeProvinceName={store.province_name || null}
        storeMapsUrl={resolvedStoreMapsUrl}
      />

      {videoJsonLd ? (
        <section className="mx-auto max-w-5xl px-4 pb-8">
          <div className="aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-black">
            <iframe
              src={videoJsonLd.embedUrl}
              title={`${product.name} ürün videosu`}
              loading="lazy"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
        </section>
      ) : null}

      {faqItems.length > 0 ? (
        <section id="urun-hizli-cevaplar" className="mx-auto max-w-5xl px-4 pb-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
              Ürün ve Mağaza Hızlı Cevaplar
            </p>
            <div className="mt-4 space-y-3">
              {faqItems.map((item) => (
                <details key={item.question} className="group rounded-xl border border-slate-200 bg-slate-50 px-4 py-1">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 text-sm font-black text-slate-900 marker:content-none">
                    {item.question}
                    <span className="text-lg text-slate-500 transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                  </summary>
                  <div className="border-t border-slate-200 pb-4 pt-3 text-sm font-medium leading-7 text-slate-600">
                    <p>{item.answer}</p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <VitrinCartDock
        storeSlug={store.slug}
        storeName={store.name}
        whatsappBaseUrl={whatsappUrl}
      />
    </>
  );
}

import { Metadata } from "next";
import { notFound } from "next/navigation";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import {
  getProductImages,
  normalizeExternalUrl,
  normalizeWhatsappDigits,
} from "@/lib/products";
import {
  buildConsumerDetailFacts,
  kural32GuvenliMetin,
  kural32TemizKonumMetni,
  tutarYazisi,
} from "@/lib/productCardPresentation";
import { normalizeProductMetadata } from "@/lib/productRichData";
import {
  buildLocalBusinessSeller,
  buildPhysicalProductStructuredData,
  buildProductVideoStructuredData,
  parseProductPriceAmount,
  productStoktaMi,
  resolveProductYouTubeUrl,
  type SellerLocation,
} from "@/lib/productStructuredData";
import { resolveWeekMap, toOpeningHoursLines, formatWeekLines } from "@/lib/workingHours";
import {
  deterministikUrunSeoAciklamasi,
  deterministikUrunSeoBasligi,
  urunSeoJenerikMi,
  urunVaryantOzeti,
} from "@/lib/kurumsalDeterministicSeoGeo";
import type { RichProductItem } from "@/lib/richProductItem";
import { buildSiteUrl, getSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { normalizeDemoTemplateProductImages, googleBotRobots } from "@/lib/vitrinStorefrontBundle";
import { urunSayfasiIndekslenebilirMi } from "@/lib/yerelKanit";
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
  phone?: string | null;
  email?: string | null;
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
  working_hours?: string | null;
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
      "id,slug,name,description,corporate_bio,whatsapp,phone,email,instagram,address,district_name,neighborhood_name,province_name,latitude,longitude,google_business_link,logo_url,shelf_image_url,working_hours,is_published,is_demo,product_storage_version",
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
      imageUrls: normalizeDemoTemplateProductImages(
        Array.isArray(productRow.image_urls) ? productRow.image_urls : [],
        productRow.name,
        {
          isDemo: store.is_demo,
          storeSlug: store.slug,
          sourceType: productRow.source_type,
        },
      ),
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

  const varyantOzeti = urunVaryantOzeti(product.variants);
  const seoTitleJenerik = urunSeoJenerikMi({
    seoTitle: product.seoTitle,
    seoDescription: product.seoDescription || "__dolu__",
    urunAdi: product.name,
    magazaAdi: store.name,
    ilceAdi: store.district_name || "",
  });
  const seoDescriptionJenerik = urunSeoJenerikMi({
    seoTitle: product.seoTitle || "__dolu__",
    seoDescription: product.seoDescription,
    urunAdi: product.name,
    magazaAdi: store.name,
    ilceAdi: store.district_name || "",
  });
  const title = !seoTitleJenerik && product.seoTitle
    ? product.seoTitle
    : deterministikUrunSeoBasligi({
        urunAdi: product.name,
        marka: product.brand,
        magazaAdi: store.name,
        ilceAdi: store.district_name,
        varyantOzeti,
      });
  const description = !seoDescriptionJenerik && product.seoDescription
    ? product.seoDescription
    : product.description && !urunSeoJenerikMi({
        seoTitle: "__dolu__",
        seoDescription: product.description,
        urunAdi: product.name,
        magazaAdi: store.name,
        ilceAdi: store.district_name || "",
      })
      ? product.description
      : deterministikUrunSeoAciklamasi({
          urunAdi: product.name,
          marka: product.brand,
          magazaAdi: store.name,
          ilceAdi: store.district_name,
          mahalleAdi: store.neighborhood_name,
          varyantOzeti,
          stokDurumu: product.stockStatus,
          stokAdedi: product.stockQuantity,
        });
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
    return { ...sharedMeta, robots: googleBotRobots(false) };
  }

  return {
    ...sharedMeta,
    robots: googleBotRobots(urunSayfasiIndekslenebilirMi({ store, urun: product })),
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
  const storeEmail = String(store.email || "").trim();
  const storeSameAs = [instagramUrl, normalizeExternalUrl(store.google_business_link)].filter(
    (value): value is string => typeof value === "string" && /^https?:\/\//i.test(value),
  );
  const storeTelephone = phoneDigits ? `+${phoneDigits}` : null;
  const storeOpeningHours = (() => {
    const hafta = resolveWeekMap(null, store.working_hours);
    return hafta ? toOpeningHoursLines(hafta) : [];
  })();
  const storeLocation: SellerLocation = {
    url: buildSiteUrl(storeUrl),
    address: store.address || null,
    locality: store.district_name || null,
    region: store.province_name || null,
    latitude: store.latitude ?? null,
    longitude: store.longitude ?? null,
    branchCode: `VIXREX-${store.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`,
    mapsUrl: resolvedStoreMapsUrl,
    email: storeEmail || null,
    telephone: storeTelephone,
    sameAs: storeSameAs.length > 0 ? storeSameAs : null,
    workingHours: store.working_hours ?? null,
  };
  const sourceUrl = normalizeExternalUrl(product.sourcePermalink);
  const productImages = getProductImages(product);
  const fallbackImage = store.shelf_image_url || store.logo_url || "";
  const images =
    productImages.length > 0
      ? productImages
      : fallbackImage
        ? [fallbackImage]
        : [];
  const bodyVaryantOzeti = urunVaryantOzeti(product.variants);
  const bodyDescriptionJenerik = urunSeoJenerikMi({
    seoTitle: product.seoTitle || "__dolu__",
    seoDescription: product.seoDescription,
    urunAdi: product.name,
    magazaAdi: store.name,
    ilceAdi: store.district_name || "",
  });
  const productDescription =
    !bodyDescriptionJenerik && product.seoDescription
      ? product.seoDescription
      : product.description && !urunSeoJenerikMi({
          seoTitle: "__dolu__",
          seoDescription: product.description,
          urunAdi: product.name,
          magazaAdi: store.name,
          ilceAdi: store.district_name || "",
        })
        ? product.description
        : deterministikUrunSeoAciklamasi({
            urunAdi: product.name,
            marka: product.brand,
            magazaAdi: store.name,
            ilceAdi: store.district_name,
            mahalleAdi: store.neighborhood_name,
            varyantOzeti: bodyVaryantOzeti,
            stokDurumu: product.stockStatus,
            stokAdedi: product.stockQuantity,
          });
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
          ...(storeTelephone ? { telephone: storeTelephone } : {}),
          ...(storeEmail.includes("@") ? { email: storeEmail } : {}),
          ...(storeSameAs.length > 0 ? { sameAs: storeSameAs } : {}),
          ...(storeOpeningHours.length > 0 ? { openingHours: storeOpeningHours } : {}),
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

  const stoktaMi = productStoktaMi(product.stockStatus, product.stockQuantity);
  const urunAdi = kural32GuvenliMetin(product.name) || "Ürün";
  const marka = kural32GuvenliMetin(product.brand);
  const rafFiyati =
    structuredPrice && Number.isFinite(Number(structuredPrice))
      ? tutarYazisi(Number(structuredPrice))
      : "";
  const stokEtiketi = stoktaMi ? "Rafta mevcut" : "Stokta yok";
  const magazaAdi = kural32GuvenliMetin(store.name) || "Mağaza";
  const acikAdres = kural32TemizKonumMetni(store.address) || "";
  const konumParcalari = [
    kural32TemizKonumMetni(store.neighborhood_name),
    kural32TemizKonumMetni(store.district_name),
    kural32TemizKonumMetni(store.province_name),
  ].filter((parca): parca is string => Boolean(parca));
  const konum = konumParcalari
    .filter((parca, index) => index === 0 || parca !== konumParcalari[index - 1])
    .join(", ");
  const haftaHaritasi = resolveWeekMap(null, store.working_hours);
  const turkceCalismaSaatleri = haftaHaritasi
    ? formatWeekLines(haftaHaritasi)
        .map((gun) => `${gun.day} ${gun.hours}`)
        .join(" · ")
    : "";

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

      <section
        aria-label="Mağaza raf ve teslim özeti"
        className="mx-auto mt-3 w-full max-w-[1120px] px-3 sm:mt-4 sm:px-6"
      >
        <div className="rounded-2xl border border-[#294D88]/55 bg-[#0B1730] p-4 text-[#F7FBFF] shadow-[0_10px_24px_-18px_rgba(5,11,26,0.9)] sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#57B7FF]">
                Mağaza Raf ve Teslim Özeti
              </p>
              <h2 className="mt-1 break-words text-base font-extrabold leading-snug text-white sm:text-lg">
                {urunAdi}
              </h2>
              {marka ? (
                <p className="mt-0.5 text-xs font-semibold text-[#A9BBDA]">
                  Marka: {marka}
                </p>
              ) : null}
            </div>
            <div className="min-w-0">
              {rafFiyati ? (
                <p className="text-lg font-black text-white sm:text-xl">{rafFiyati}</p>
              ) : null}
              <p
                className={`mt-0.5 inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                  stoktaMi
                    ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                    : "border-red-400/35 bg-red-500/10 text-red-300"
                }`}
              >
                {stokEtiketi}
              </p>
            </div>
          </div>

          <dl className="mt-4 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="font-extrabold uppercase tracking-wide text-[#A9BBDA]">
                Mağaza
              </dt>
              <dd className="mt-0.5 break-words font-bold text-[#F7FBFF]">{magazaAdi}</dd>
            </div>
            {acikAdres ? (
              <div className="min-w-0">
                <dt className="font-extrabold uppercase tracking-wide text-[#A9BBDA]">
                  Açık adres
                </dt>
                <dd className="mt-0.5 break-words font-semibold text-[#D9E7FF]">
                  {acikAdres}
                </dd>
              </div>
            ) : null}
            {konum ? (
              <div className="min-w-0">
                <dt className="font-extrabold uppercase tracking-wide text-[#A9BBDA]">
                  Mahalle / İlçe / İl
                </dt>
                <dd className="mt-0.5 break-words font-semibold text-[#D9E7FF]">{konum}</dd>
              </div>
            ) : null}
            {resolvedStoreMapsUrl ? (
              <div className="min-w-0">
                <dt className="font-extrabold uppercase tracking-wide text-[#A9BBDA]">
                  Yol tarifi
                </dt>
                <dd className="mt-0.5">
                  <a
                    href={resolvedStoreMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-8 items-center break-words font-extrabold text-[#57B7FF] hover:text-[#147DFF]"
                  >
                    Google Haritalar&apos;da aç →
                  </a>
                </dd>
              </div>
            ) : null}
            {turkceCalismaSaatleri ? (
              <div className="min-w-0 sm:col-span-2">
                <dt className="font-extrabold uppercase tracking-wide text-[#A9BBDA]">
                  Çalışma saatleri
                </dt>
                <dd className="mt-0.5 break-words font-semibold text-[#D9E7FF]">
                  {turkceCalismaSaatleri}
                </dd>
              </div>
            ) : null}
          </dl>

          <p className="mt-4 rounded-xl border border-[#147DFF]/30 bg-[#112448]/80 px-3 py-2 text-[11px] font-semibold leading-5 text-[#D9E7FF] sm:text-xs">
            {isService
              ? "Teslim: Kargo ve online ödeme yoktur; hizmet mağazada yerinde alınır."
              : stoktaMi
                ? "Teslim ve ayırtma: Kargo ve online ödeme yoktur; ürün mağazada yerinde incelenip teslim alınır. Ürün stokta olduğu için 2 saat boyunca rafta ayırtılabilir."
                : "Teslim ve ayırtma: Kargo ve online ödeme yoktur; ürün mağazada yerinde incelenip teslim alınır. Ürün stokta olmadığı için rafta ayırtma yapılamaz."}
          </p>
        </div>
      </section>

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

      <VitrinCartDock
        storeSlug={store.slug}
        storeName={store.name}
        whatsappBaseUrl={whatsappUrl}
      />
    </>
  );
}

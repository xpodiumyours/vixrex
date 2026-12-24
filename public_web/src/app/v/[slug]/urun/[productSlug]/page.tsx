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
} from "@/lib/productCardPresentation";
import { normalizeProductMetadata } from "@/lib/productRichData";
import {
  buildLocalBusinessSeller,
  buildPhysicalProductStructuredData,
  buildProductVideoStructuredData,
  parseProductPriceAmount,
  productStoktaMi,
  resolveProductYouTubeUrl,
  resolveStoreSchemaType,
  type SellerLocation,
} from "@/lib/productStructuredData";
import Link from "next/link";
import { buildWebPageSpeakableJsonLd } from "@/lib/seoAeoFaq";
import { combineUniqueAddressParts } from "@/lib/vitrinCopy";
import { kurumsalRobotsMeta, urunAeoYanitModeliOlustur, urunSayfasiIndekslenebilirMi } from "@/lib/yerelKanit";
import { resolveWeekMap, toOpeningHoursLines } from "@/lib/workingHours";
import {
  deterministikUrunSeoAciklamasi,
  deterministikUrunSeoBasligi,
  urunSeoJenerikMi,
  urunVaryantOzeti,
} from "@/lib/kurumsalDeterministicSeoGeo";
import type { RichProductItem } from "@/lib/richProductItem";
import { buildSiteUrl, getSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { normalizeDemoTemplateProductImages } from "@/lib/vitrinStorefrontBundle";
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
  kategori?: string | null;
  business_type?: string | null;
  about_values?: unknown;
  faq_items?: unknown;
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
      "id,slug,name,description,corporate_bio,whatsapp,phone,email,instagram,address,district_name,neighborhood_name,province_name,latitude,longitude,google_business_link,logo_url,shelf_image_url,working_hours,is_published,is_demo,product_storage_version,kategori,business_type,about_values,faq_items",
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

    const [catRes, articlesRes] = await Promise.all([
      productRow.category_id
        ? supabase
            .from("product_categories")
            .select("name")
            .eq("id", productRow.category_id)
            .maybeSingle<CategoryRow>()
        : Promise.resolve({ data: null as CategoryRow | null }),
      (() => {
        const yaziSorgu = supabase
          .from("store_articles")
          .select("id")
          .eq("store_slug", store.slug)
          .eq("status", "published");
        return typeof (yaziSorgu as { limit?: unknown }).limit === "function"
          ? yaziSorgu.limit(1)
          : yaziSorgu;
      })(),
    ]);
    const categoryName = catRes.data?.name || "";
    const publishedArticleCount = Array.isArray(articlesRes.data) ? articlesRes.data.length : 0;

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
      publishedArticleCount,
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
    return { ...sharedMeta, robots: { index: false, follow: true } };
  }

  return {
    ...sharedMeta,
    robots: kurumsalRobotsMeta(urunSayfasiIndekslenebilirMi(store, product)),
  };
}

export default async function ProductDetailPage(props: PageProps) {
  const params = await props.params;
  const data = await getProductData(params.slug, params.productSlug);
  if (!data) notFound();

  const { store, product, productSlug, videoUploadDate, publishedArticleCount } = data;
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
    kategori: store.kategori || store.business_type || null,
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
          "@type": resolveStoreSchemaType(store.kategori || store.business_type),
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
            ...(combineUniqueAddressParts(store.neighborhood_name, store.address) ? { streetAddress: combineUniqueAddressParts(store.neighborhood_name, store.address)! } : {}),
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

  const aeoYanit = urunAeoYanitModeliOlustur({
    magaza: store,
    urun: product,
    yayindakiYaziSayisi: publishedArticleCount,
  });
  const speakableJsonLd = buildWebPageSpeakableJsonLd({
    pageUrl: publicUrl,
    name: product.name,
    description: productDescription,
    speakableCssSelectors: ["h1", "#urun-aeo-yanit"],
  });
  const stoktaMi = productStoktaMi(product.stockStatus, product.stockQuantity);
  const ssrOzet = {
    urunAdi: kural32GuvenliMetin(product.name) || "Ürün",
    marka: kural32GuvenliMetin(product.brand),
    fiyat: structuredPrice
      ? `${structuredPrice} ${String(product.currency || "TR").trim() || "TRY"}`
      : "",
    stok: stoktaMi ? "Stokta" : "Stokta yok",
    magazaAdi: kural32GuvenliMetin(store.name),
    konum: [store.neighborhood_name, store.district_name, store.province_name]
      .map((deger) => kural32GuvenliMetin(deger))
      .filter(Boolean)
      .join(", "),
    calismaSaatleri: storeOpeningHours,
  };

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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(speakableJsonLd) }}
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
      <section className="sr-only" aria-label="Ürün bilgi özeti">
        <h2>{ssrOzet.urunAdi}</h2>
        {ssrOzet.marka ? <p>Marka: {ssrOzet.marka}</p> : null}
        {ssrOzet.fiyat ? <p>Fiyat: {ssrOzet.fiyat}</p> : null}
        <p>Stok durumu: {ssrOzet.stok}</p>
        {ssrOzet.magazaAdi ? <p>Mağaza: {ssrOzet.magazaAdi}</p> : null}
        {ssrOzet.konum ? <p>Konum: {ssrOzet.konum}</p> : null}
        {ssrOzet.calismaSaatleri.length > 0 ? (
          <p>Çalışma saatleri: {ssrOzet.calismaSaatleri.join(", ")}</p>
        ) : null}
        <p>
          {isService
            ? "Mağazada yerinde inceleme: hizmet mağazadan alınabilir."
            : stoktaMi
              ? "Mağazada yerinde inceleme mümkün; rafta ayırtma yapılabilir."
              : "Mağazada yerinde inceleme mümkün; ürün stokta olmadığı için rafta ayırtma yapılamaz."}
        </p>
      </section>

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
        storeAddress={combineUniqueAddressParts(store.neighborhood_name, store.address) || store.address || null}
        storeDistrictName={store.district_name || null}
        storeNeighborhoodName={store.neighborhood_name || null}
        storeProvinceName={store.province_name || null}
        storeMapsUrl={resolvedStoreMapsUrl}
      />

      <section
        id="urun-aeo-yanit"
        aria-label="Mağaza konum ve ürün yanıt özeti"
        className="bg-lp-bg-editor px-4 pb-10 pt-2 text-lp-text sm:px-6"
      >
        <div className="mx-auto max-w-5xl rounded-3xl border border-lp-border/55 bg-lp-surface p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-lp-secondary">
            <span>Doğrudan Mağaza Satışı</span>
            <span>·</span>
            <span>{aeoYanit.stokDurumuEtiketi}</span>
            {aeoYanit.magazaRafFotografiMi ? (
              <>
                <span>·</span>
                <span>Mağaza Raf Görseli</span>
              </>
            ) : null}
            {aeoYanit.ureticiKaynakAlanAdi ? (
              <>
                <span>·</span>
                <span>Resmî Katalog: {aeoYanit.ureticiKaynakAlanAdi}</span>
              </>
            ) : null}
          </div>

          <h2 className="mt-2 text-lg font-extrabold leading-snug text-lp-text sm:text-xl">
            {aeoYanit.soruBasligi}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-lp-text-alt">{aeoYanit.ilkSatirYanit}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-lp-muted">{aeoYanit.ikinciSatirYanit}</p>

          {aeoYanit.esnafUrunNotu ? (
            <div className="mt-4 rounded-2xl border border-lp-border/45 bg-lp-bg-editor/65 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-lp-secondary">
                Mağaza Ürün Notu
              </p>
              <p className="mt-1 text-sm leading-relaxed text-lp-text-alt">{aeoYanit.esnafUrunNotu}</p>
            </div>
          ) : null}

          <dl className="mt-4 grid gap-3 border-t border-lp-border/45 pt-4 text-xs sm:grid-cols-3">
            {aeoYanit.acikAdres ? (
              <div>
                <dt className="font-bold text-lp-muted">Açık Mağaza Adresi</dt>
                <dd className="mt-0.5 font-semibold text-lp-text">{aeoYanit.acikAdres}</dd>
              </div>
            ) : null}
            {aeoYanit.calismaSaatleriOzeti ? (
              <div>
                <dt className="font-bold text-lp-muted">Ziyaret Saatleri</dt>
                <dd className="mt-0.5 font-semibold text-lp-text">{aeoYanit.calismaSaatleriOzeti}</dd>
              </div>
            ) : null}
            {aeoYanit.varyantEtiketleri.length > 0 ? (
              <div>
                <dt className="font-bold text-lp-muted">Seçenekler</dt>
                <dd className="mt-0.5 font-semibold text-lp-text">
                  {aeoYanit.varyantEtiketleri.join(", ")}
                </dd>
              </div>
            ) : null}
          </dl>

          {aeoYanit.kurumsalBaglantilar.length > 0 ? (
            <nav
              aria-label="Mağaza kurumsal bağlantıları"
              className="mt-4 flex flex-wrap gap-2 border-t border-lp-border/45 pt-4"
            >
              {aeoYanit.kurumsalBaglantilar.map((baglanti) => (
                <Link
                  key={baglanti.href}
                  href={baglanti.href}
                  className="rounded-xl border border-lp-border/70 bg-lp-surface-soft/65 px-3.5 py-1.5 text-xs font-bold text-lp-text-alt transition hover:border-lp-primary hover:text-white"
                >
                  {baglanti.etiket}
                </Link>
              ))}
            </nav>
          ) : null}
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

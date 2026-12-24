import type { RichProductItem } from "./richProductItem";
import { productAttributesForTemplate } from "./productAttributeSchema";
import {
  guvenliMapsUrl,
  kural32HassasAlanMi,
  kural32TemizKonumMetni,
} from "./productCardPresentation";
import { normalizeProductMetadata, normalizeProductVariants } from "./productRichData";
import { parseProductPriceString } from "./productPrice";
import { resolveWeekMap, toOpeningHoursLines } from "./workingHours";

const VARIANT_SCHEMA_PROPERTIES: Record<string, { property: string; field: string }> = {
  color: { property: "https://schema.org/color", field: "color" },
  shade: { property: "https://schema.org/color", field: "color" },
  size: { property: "https://schema.org/size", field: "size" },
  material: { property: "https://schema.org/material", field: "material" },
  fabric: { property: "https://schema.org/material", field: "material" },
  pattern: { property: "https://schema.org/pattern", field: "pattern" },
};

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function extractYouTubeVideoId(rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
      return YOUTUBE_ID_RE.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      const vParam = parsed.searchParams.get("v");
      if (vParam && YOUTUBE_ID_RE.test(vParam)) return vParam;
      const segments = parsed.pathname.split("/").filter(Boolean);
      if (
        segments.length >= 2 &&
        (segments[0] === "embed" || segments[0] === "shorts" || segments[0] === "v") &&
        YOUTUBE_ID_RE.test(segments[1]!)
      ) {
        return segments[1]!;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveProductYouTubeUrl(metadataInput: unknown): string | null {
  if (metadataInput && typeof metadataInput === "object" && !Array.isArray(metadataInput)) {
    const rawObj = metadataInput as Record<string, unknown>;
    for (const key of ["videoUrl", "youtubeUrl", "youtube_video_url", "video_url"]) {
      const val = rawObj[key];
      if (typeof val === "string" && extractYouTubeVideoId(val)) {
        return val.trim();
      }
    }
  }
  const metadata = normalizeProductMetadata(metadataInput);
  for (const attr of metadata.attributes ?? []) {
    const key = String(attr.key ?? "").toLowerCase();
    if (
      (key === "videourl" || key === "youtubeurl" || key === "video" || key === "youtube") &&
      typeof attr.value === "string" &&
      extractYouTubeVideoId(attr.value)
    ) {
      return attr.value.trim();
    }
  }
  return null;
}

export function buildProductVideoStructuredData(args: {
  productName: string;
  description: string;
  productUrl: string;
  videoUrl: unknown;
  uploadDate?: string | null;
}) {
  const videoId = extractYouTubeVideoId(args.videoUrl);
  if (!videoId) return null;
  const cleanDate =
    typeof args.uploadDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(args.uploadDate.trim())
      ? args.uploadDate.trim()
      : null;
  if (!cleanDate) return null;
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    "@id": `${args.productUrl}#video`,
    name: args.productName,
    description: args.description || args.productName,
    thumbnailUrl: [`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`],
    contentUrl: `https://www.youtube.com/watch?v=${videoId}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
    uploadDate: cleanDate,
  };
}

export function productAttributeSchemaFields(metadataInput: unknown) {
  const metadata = normalizeProductMetadata(metadataInput);
  const definitionKeys = new Set(
    productAttributesForTemplate(metadata.templateKey).map((definition) => definition.key),
  );
  const recognized: Record<string, string> = {};
  const additionalProperty: Array<Record<string, string>> = [];

  for (const attribute of metadata.attributes || []) {
    if (
      attribute.key.endsWith("_reported") ||
      String(attribute.label || "").includes("(aktarılan)")
    ) {
      continue;
    }
    if (kural32HassasAlanMi(attribute.key, attribute.label, definitionKeys.has(attribute.key))) {
      continue;
    }
    const value = Array.isArray(attribute.value)
      ? attribute.value.join(", ")
      : String(attribute.value ?? "").trim();
    if (!value) continue;

    const mapped = VARIANT_SCHEMA_PROPERTIES[attribute.key];
    if (mapped) recognized[mapped.field] = value;
    else {
      additionalProperty.push({
        "@type": "PropertyValue",
        name: attribute.label || attribute.key,
        value,
      });
    }
  }

  return {
    recognized,
    additionalProperty: additionalProperty.length ? additionalProperty : undefined,
  };
}

const CONDITION_URLS: Record<string, string> = {
  new: "https://schema.org/NewCondition",
  used: "https://schema.org/UsedCondition",
  refurbished: "https://schema.org/RefurbishedCondition",
};

function productCondition(metadata: ReturnType<typeof normalizeProductMetadata>) {
  const raw = metadata.attributes?.find((item) => item.key === "condition")?.value;
  return typeof raw === "string" ? CONDITION_URLS[raw] : undefined;
}

function productIsInStock(stockStatus?: string | null, stockQuantity?: number | null) {
  if (stockQuantity != null) return stockQuantity > 0;
  const status = String(stockStatus || "")
    .trim()
    .toLocaleLowerCase("tr-TR");
  if (!status) return true;
  return ![
    "tükendi",
    "stokta yok",
    "mevcut değil",
    "mevcut degil",
    "out of stock",
    "unavailable",
  ].some((token) => status.includes(token));
}

export { productIsInStock as productStoktaMi };

function openingHoursSatirlari(value: unknown): string[] {
  const weekMap = resolveWeekMap(null, value);
  if (!weekMap) return [];
  return toOpeningHoursLines(weekMap);
}

export function normalizeGoogleGtin(value: string | null | undefined): string | undefined {
  const digits = String(value || "").replace(/[\s-]+/g, "");
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(digits)) return undefined;
  if (
    digits.startsWith("02") ||
    digits.startsWith("04") ||
    digits.startsWith("2") ||
    digits.startsWith("98") ||
    digits.startsWith("99")
  ) {
    return undefined;
  }

  const checkDigit = Number(digits[digits.length - 1]);
  let sum = 0;
  let weight = 3;
  for (let index = digits.length - 2; index >= 0; index -= 1) {
    sum += Number(digits[index]) * weight;
    weight = weight === 3 ? 1 : 3;
  }
  const expected = (10 - (sum % 10)) % 10;
  return expected === checkDigit ? digits : undefined;
}

function structuredGtin(value: string | null | undefined): Record<string, string> {
  const gtin = normalizeGoogleGtin(value);
  if (!gtin) return {};
  return { [`gtin${gtin.length}`]: gtin };
}

const PAZARYERI_VEYA_SOSYAL_ALAN_ADLARI = new Set([
  "instagram.com",
  "facebook.com",
  "twitter.com",
  "x.com",
  "tiktok.com",
  "youtube.com",
  "linkedin.com",
  "pinterest.com",
  "trendyol.com",
  "hepsiburada.com",
  "n11.com",
  "amazon.com",
  "amazon.com.tr",
  "gittigidiyor.com",
  "ciceksepeti.com",
  "morhipo.com",
  "boyner.com.tr",
  "teknosa.com",
  "mediamarkt.com.tr",
  "vatanbilgisayar.com",
  "aliexpress.com",
  "etsy.com",
  "sahibinden.com",
]);

const IKI_PARCALI_ALAN_UZANTILARI = new Set([
  "com.tr",
  "gen.tr",
  "net.tr",
  "org.tr",
  "biz.tr",
  "web.tr",
  "av.tr",
  "dr.tr",
  "bel.tr",
  "gov.tr",
  "edu.tr",
  "k12.tr",
  "co.uk",
  "org.uk",
  "com.au",
  "com.br",
  "co.jp",
  "co.kr",
]);

const COK_KIRACILI_VITRIN_ALANLARI = new Set([
  "myshopify.com",
  "myikas.com",
  "ikas.shop",
  "myideasoft.com",
  "ticimax.cloud",
  "ticimax.net",
  "tsoft.biz",
]);

function kayitliAlanAdi(hostname: string): string {
  const parcalar = hostname.split(".").filter(Boolean);
  if (parcalar.length <= 2) return parcalar.join(".");
  const sonIki = `${parcalar[parcalar.length - 2]}.${parcalar[parcalar.length - 1]}`;
  if (IKI_PARCALI_ALAN_UZANTILARI.has(sonIki)) {
    return parcalar.slice(-3).join(".");
  }
  return sonIki;
}

function urunUreticiDugumu(product: RichProductItem) {
  const metadata = normalizeProductMetadata(product.metadata);
  const sourceUrl = metadata.manufacturerSource?.url;
  if (!sourceUrl) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(sourceUrl);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    return undefined;
  }
  const hostname = parsed.hostname.toLocaleLowerCase("tr-TR").replace(/^www\./, "");
  const alanAdi = kayitliAlanAdi(hostname);
  if (!alanAdi) return undefined;
  const marka = String(product.brand || "").trim();
  const sonIkiParca = hostname.split(".").filter(Boolean).slice(-2).join(".");
  if (
    PAZARYERI_VEYA_SOSYAL_ALAN_ADLARI.has(alanAdi) ||
    COK_KIRACILI_VITRIN_ALANLARI.has(sonIkiParca)
  ) {
    return marka ? { "@type": "Organization", name: marka } : undefined;
  }
  const ureticiAdi = marka || alanAdi;
  const kaynakKokUrl = `https://${hostname}`;
  return {
    "@type": "Organization",
    name: ureticiAdi,
    url: kaynakKokUrl,
    sameAs: [kaynakKokUrl],
  };
}

export function parseProductPriceAmount(value: string | undefined): string | undefined {
  return parseProductPriceString(value);
}

function structuredPrice(product: RichProductItem): string | undefined {
  if (product.priceAmount != null && Number.isFinite(product.priceAmount)) {
    return String(product.priceAmount);
  }
  return parseProductPriceAmount(product.price);
}

export interface SellerLocation {
  url?: string | null;
  address?: string | null;
  locality?: string | null;
  region?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  branchCode?: string | null;
  mapsUrl?: string | null;
  email?: string | null;
  telephone?: string | null;
  sameAs?: string[] | null;
  workingHours?: string | null;
}

export function buildLocalBusinessSeller(storeName: string, storeLocation?: SellerLocation) {
  const url = typeof storeLocation?.url === "string" ? storeLocation.url.trim() : "";
  const address = kural32TemizKonumMetni(storeLocation?.address) ?? "";
  const locality = kural32TemizKonumMetni(storeLocation?.locality) ?? "";
  const region = kural32TemizKonumMetni(storeLocation?.region) ?? "";
  const branchCode = kural32TemizKonumMetni(storeLocation?.branchCode) ?? "";
  const email = typeof storeLocation?.email === "string" ? storeLocation.email.trim() : "";
  const telephone = typeof storeLocation?.telephone === "string" ? storeLocation.telephone.trim() : "";
  const openingHours = openingHoursSatirlari(storeLocation?.workingHours);
  const sameAs = Array.isArray(storeLocation?.sameAs)
    ? storeLocation.sameAs.filter((value): value is string => typeof value === "string" && /^https?:\/\//i.test(value))
    : [];
  const latitude = storeLocation?.latitude;
  const longitude = storeLocation?.longitude;
  return {
    "@type": "LocalBusiness",
    ...(url ? { "@id": `${url}#store`, url } : {}),
    name: storeName,
    ...(branchCode ? { branchCode } : {}),
    ...(telephone ? { telephone } : {}),
    ...(email && email.includes("@") ? { email } : {}),
    ...(openingHours.length > 0 ? { openingHours } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(address || locality || region
      ? {
          address: {
            "@type": "PostalAddress",
            ...(address ? { streetAddress: address } : {}),
            ...(locality ? { addressLocality: locality } : {}),
            ...(region ? { addressRegion: region } : {}),
            addressCountry: "TR",
          },
        }
      : {}),
    ...(typeof latitude === "number" && typeof longitude === "number"
      ? { geo: { "@type": "GeoCoordinates", latitude, longitude } }
      : {}),
  };
}

export function buildAvailableAtOrFrom(storeName: string, storeLocation?: SellerLocation) {
  if (!storeLocation) return undefined;
  const address = kural32TemizKonumMetni(storeLocation.address) ?? "";
  const locality = kural32TemizKonumMetni(storeLocation.locality) ?? "";
  const region = kural32TemizKonumMetni(storeLocation.region) ?? "";
  const latitude = storeLocation.latitude;
  const longitude = storeLocation.longitude;
  const hasCoords = typeof latitude === "number" && typeof longitude === "number";
  if (!address && !locality && !region && !hasCoords) {
    return undefined;
  }
  const url = typeof storeLocation.url === "string" ? storeLocation.url.trim() : "";
  const branchCode = kural32TemizKonumMetni(storeLocation.branchCode) ?? "";
  const hasMap = guvenliMapsUrl(storeLocation.mapsUrl) ?? "";
  const email = typeof storeLocation.email === "string" ? storeLocation.email.trim() : "";
  const telephone = typeof storeLocation.telephone === "string" ? storeLocation.telephone.trim() : "";
  const openingHours = openingHoursSatirlari(storeLocation.workingHours);
  const sameAs = Array.isArray(storeLocation.sameAs)
    ? storeLocation.sameAs.filter((value): value is string => typeof value === "string" && /^https?:\/\//i.test(value))
    : [];
  return {
    "@type": "Store",
    ...(url ? { "@id": `${url}#pickup-location`, url } : {}),
    name: storeName,
    ...(branchCode ? { branchCode } : {}),
    ...(telephone ? { telephone } : {}),
    ...(email && email.includes("@") ? { email } : {}),
    ...(openingHours.length > 0 ? { openingHours } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(hasMap ? { hasMap } : {}),
    ...(address || locality || region
      ? {
          address: {
            "@type": "PostalAddress",
            ...(address ? { streetAddress: address } : {}),
            ...(locality ? { addressLocality: locality } : {}),
            ...(region ? { addressRegion: region } : {}),
            addressCountry: "TR",
          },
        }
      : {}),
    ...(hasCoords
      ? { geo: { "@type": "GeoCoordinates", latitude, longitude } }
      : {}),
  };
}

function offer(args: {
  url: string;
  price?: number | string | null;
  currency: string;
  stockStatus?: string | null;
  stockQuantity?: number | null;
  storeName: string;
  storeLocation?: SellerLocation;
  itemCondition?: string;
}) {
  if (args.price == null || String(args.price).trim() === "") return undefined;
  const availableAtOrFrom = buildAvailableAtOrFrom(args.storeName, args.storeLocation);
  const inStock = productIsInStock(args.stockStatus, args.stockQuantity);
  return {
    "@type": "Offer",
    url: args.url,
    priceCurrency: args.currency,
    price: String(args.price),
    availability: inStock
      ? "https://schema.org/InStoreOnly"
      : "https://schema.org/OutOfStock",
    itemCondition: args.itemCondition,
    seller: buildLocalBusinessSeller(args.storeName, args.storeLocation),
    ...(availableAtOrFrom ? { availableAtOrFrom } : {}),
    ...(inStock
      ? {
          availableDeliveryMethod: "http://purl.org/goodrelations/v1#OnSitePickup",
          deliveryLeadTime: {
            "@type": "QuantitativeValue",
            value: 0,
            unitCode: "DAY",
          },
          potentialAction: {
            "@type": "ReserveAction",
            target: {
              "@type": "EntryPoint",
              urlTemplate: args.url,
              actionPlatform: [
                "http://schema.org/DesktopWebPlatform",
                "http://schema.org/MobileWebPlatform",
              ],
            },
          },
        }
      : {}),
  };
}

export function buildPhysicalProductStructuredData(args: {
  product: RichProductItem;
  productUrl: string;
  storeName: string;
  description: string;
  images: string[];
  storeLocation?: SellerLocation;
}) {
  const { product, productUrl, storeName, description, images, storeLocation } = args;
  const cleanImages = images.map((img) => String(img || "").trim()).filter(Boolean);
  const metadata = normalizeProductMetadata(product.metadata);
  const variants = normalizeProductVariants(product.variants, metadata.lunaInvoice);
  const currency = product.currency || "TRY";
  const parentPrice = structuredPrice(product);
  const itemCondition = productCondition(metadata);

  if (variants.length <= 1) {
    if (cleanImages.length === 0) return null;
    const attributeFields = productAttributeSchemaFields(product.metadata);
    const singleOffer = offer({
      url: productUrl,
      price: parentPrice,
      currency,
      stockStatus: product.stockStatus,
      stockQuantity: product.stockQuantity,
      storeName,
      storeLocation,
      itemCondition,
    });
    if (!singleOffer) return null;
    return {
      "@context": "https://schema.org",
      name: product.name,
      description,
      image: cleanImages,
      brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
      manufacturer: urunUreticiDugumu(product),
      category: product.category || undefined,
      url: productUrl,
      "@type": "Product",
      "@id": `${productUrl}#product`,
      ...structuredGtin(product.barcode),
      sku: metadata.identifiers?.sku || undefined,
      mpn: metadata.identifiers?.mpn || undefined,
      ...attributeFields.recognized,
      ...(attributeFields.additionalProperty
        ? { additionalProperty: attributeFields.additionalProperty }
        : {}),
      offers: singleOffer,
    };
  }

  const variesBy = Array.from(
    new Set(
      variants.flatMap((variant) =>
        Object.keys(variant.options)
          .map((key) => VARIANT_SCHEMA_PROPERTIES[key]?.property)
          .filter((value): value is string => Boolean(value)),
      ),
    ),
  );
  const groupId = product.id || product.slug || productUrl;
  const groupNodeId = `${productUrl}#product-group`;

  const variantNodes = variants
    .map((variant) => {
      const variantImages = (variant.imageUrls?.length ? variant.imageUrls : cleanImages)
        .map((img) => String(img || "").trim())
        .filter(Boolean);
      if (variantImages.length === 0) return null;

      const safeVariantOptions = Object.entries(variant.options).filter(
        ([key]) => !kural32HassasAlanMi(key, key, false),
      );
      const optionValues = safeVariantOptions.map(([, value]) => value).filter(Boolean);
      const recognized: Record<string, string> = {};
      const additionalProperty: Array<Record<string, string>> = [];
      for (const [key, value] of safeVariantOptions) {
        const mapped = VARIANT_SCHEMA_PROPERTIES[key];
        if (mapped) recognized[mapped.field] = value;
        else {
          additionalProperty.push({
            "@type": "PropertyValue",
            name: key,
            value,
          });
        }
      }
      const variantUrl = `${productUrl}?variant=${encodeURIComponent(variant.id)}`;
      const variantOffer = offer({
        url: variantUrl,
        price: variant.priceAmount ?? parentPrice,
        currency,
        stockStatus: variant.stockStatus ?? product.stockStatus,
        stockQuantity: variant.stockQuantity ?? product.stockQuantity,
        storeName,
        storeLocation,
        itemCondition,
      });
      if (!variantOffer) return null;
      return {
        "@type": "Product",
        "@id": `${productUrl}#variant-${encodeURIComponent(variant.id)}`,
        isVariantOf: { "@id": groupNodeId },
        name: optionValues.length ? `${product.name} - ${optionValues.join(", ")}` : product.name,
        description,
        image: variantImages,
        manufacturer: urunUreticiDugumu(product),
        url: variantUrl,
        sku: variant.sku || undefined,
        ...structuredGtin(variant.barcode),
        ...recognized,
        additionalProperty: additionalProperty.length ? additionalProperty : undefined,
        offers: variantOffer,
      };
    })
    .filter((node): node is NonNullable<typeof node> => node !== null);

  if (!variantNodes.length) return null;

  const groupImages =
    cleanImages.length > 0 ? cleanImages : variantNodes[0]!.image;

  return {
    "@context": "https://schema.org",
    name: product.name,
    description,
    image: groupImages,
    brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
    manufacturer: urunUreticiDugumu(product),
    category: product.category || undefined,
    url: productUrl,
    "@type": "ProductGroup",
    "@id": groupNodeId,
    productGroupID: groupId,
    variesBy: variesBy.length ? variesBy : undefined,
    hasVariant: variantNodes,
  };
}

import type { RichProductItem } from "./richProductItem";
import { productAttributesForTemplate } from "./productAttributeSchema";
import {
  guvenliMapsUrl,
  kural32HassasAlanMi,
  kural32TemizKonumMetni,
} from "./productCardPresentation";
import { normalizeProductMetadata, normalizeProductVariants } from "./productRichData";
import { parseProductPriceString } from "./productPrice";

const VARIANT_SCHEMA_PROPERTIES: Record<string, { property: string; field: string }> = {
  color: { property: "https://schema.org/color", field: "color" },
  shade: { property: "https://schema.org/color", field: "color" },
  size: { property: "https://schema.org/size", field: "size" },
  material: { property: "https://schema.org/material", field: "material" },
  fabric: { property: "https://schema.org/material", field: "material" },
  pattern: { property: "https://schema.org/pattern", field: "pattern" },
};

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
}

export function buildLocalBusinessSeller(storeName: string, storeLocation?: SellerLocation) {
  const url = typeof storeLocation?.url === "string" ? storeLocation.url.trim() : "";
  const address = kural32TemizKonumMetni(storeLocation?.address) ?? "";
  const locality = kural32TemizKonumMetni(storeLocation?.locality) ?? "";
  const region = kural32TemizKonumMetni(storeLocation?.region) ?? "";
  const latitude = storeLocation?.latitude;
  const longitude = storeLocation?.longitude;
  return {
    "@type": "LocalBusiness",
    name: storeName,
    ...(url ? { url } : {}),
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
  return {
    "@type": "Store",
    name: storeName,
    ...(branchCode ? { branchCode } : {}),
    ...(url ? { url } : {}),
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
  return {
    "@type": "Offer",
    url: args.url,
    priceCurrency: args.currency,
    price: String(args.price),
    availability: productIsInStock(args.stockStatus, args.stockQuantity)
      ? "https://schema.org/InStock"
      : "https://schema.org/OutOfStock",
    itemCondition: args.itemCondition,
    priceValidUntil: `${new Date().getUTCFullYear()}-12-31`,
    seller: buildLocalBusinessSeller(args.storeName, args.storeLocation),
    ...(availableAtOrFrom ? { availableAtOrFrom } : {}),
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
  const metadata = normalizeProductMetadata(product.metadata);
  const variants = normalizeProductVariants(product.variants, metadata.lunaInvoice);
  const currency = product.currency || "TRY";
  const parentPrice = structuredPrice(product);
  const itemCondition = productCondition(metadata);
  const common = {
    "@context": "https://schema.org",
    name: product.name,
    description,
    image: images.length > 0 ? images : undefined,
    brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
    category: product.category || undefined,
    url: productUrl,
  };

  if (variants.length <= 1) {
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
      ...common,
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

  const variantNodes = variants.map((variant) => {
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
    const variantImages = variant.imageUrls?.length ? variant.imageUrls : images;
    return {
      "@type": "Product",
      "@id": `${productUrl}#variant-${encodeURIComponent(variant.id)}`,
      isVariantOf: { "@id": groupNodeId },
      name: optionValues.length ? `${product.name} - ${optionValues.join(", ")}` : product.name,
      description,
      image: variantImages.length > 0 ? variantImages : undefined,
      url: variantUrl,
      sku: variant.sku || undefined,
      ...structuredGtin(variant.barcode),
      ...recognized,
      additionalProperty: additionalProperty.length ? additionalProperty : undefined,
      offers: offer({
        url: variantUrl,
        price: variant.priceAmount ?? parentPrice,
        currency,
        stockStatus: variant.stockStatus ?? product.stockStatus,
        stockQuantity: variant.stockQuantity ?? product.stockQuantity,
        storeName,
        storeLocation,
        itemCondition,
      }),
    };
  });

  const hasVariant = variantNodes.filter((node) => Boolean(node.offers));
  if (!hasVariant.length) return null;

  return {
    ...common,
    "@type": "ProductGroup",
    "@id": groupNodeId,
    productGroupID: groupId,
    variesBy: variesBy.length ? variesBy : undefined,
    hasVariant,
  };
}

import { createHash } from "node:crypto";
import { gorselIzinBekliyorMu } from "@/lib/faturaGorselHakDenetimi";
import { kural32HassasAlanMi } from "@/lib/productCardPresentation";
import { MAX_PRODUCT_IMAGES } from "@/lib/productImagePolicy";
import {
  normalizeProductMetadata,
  normalizeProductVariants,
} from "@/lib/productRichData";
import {
  getProductImages,
  isLikelyUiScreenshotUrl,
  isPublicCatalogProduct,
} from "@/lib/products";
import {
  normalizeGoogleGtin,
  parseProductPriceAmount,
  productAttributeSchemaFields,
} from "@/lib/productStructuredData";
import { getSiteUrl } from "@/lib/siteUrl";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";

export type GoogleMerchantFeedType = "ana-urunler" | "yerel-envanter";

export interface MerchantStoreRow {
  id: string;
  slug: string;
  name: string;
  is_published?: boolean | null;
  is_demo?: boolean | null;
  business_verified_at?: string | null;
  google_store_code?: string | null;
}

export interface MerchantProductRow {
  id: string;
  store_id: string;
  slug: string;
  name: string;
  description?: string | null;
  price_amount?: number | string | null;
  price_text?: string | null;
  old_price_amount?: number | string | null;
  currency?: string | null;
  stock_quantity?: number | null;
  stock_status?: string | null;
  brand?: string | null;
  barcode?: string | null;
  image_urls?: unknown;
  metadata?: unknown;
  variants?: unknown;
  source_type?: string | null;
  fatura_kanit?: unknown;
  is_active?: boolean | null;
  is_visible?: boolean | null;
}

export interface GoogleMerchantPrimaryItem {
  id: string;
  externalSellerId: string;
  storeCode: string;
  title: string;
  description: string;
  link: string;
  imageLink: string;
  additionalImageLinks: string[];
  availability: "in_stock" | "out_of_stock";
  price: string;
  salePrice?: string;
  condition: "new" | "used" | "refurbished";
  brand?: string;
  gtin?: string;
  mpn?: string;
  identifierExists: boolean;
  itemGroupId?: string;
  color?: string;
  size?: string;
  material?: string;
  pattern?: string;
  quantity?: number;
}

const ACCEPTED_CONDITIONS = new Set(["new", "used", "refurbished"] as const);

const VARIANT_FIELD_MAP: Record<
  string,
  "color" | "size" | "material" | "pattern"
> = {
  color: "color",
  shade: "color",
  size: "size",
  material: "material",
  fabric: "material",
  pattern: "pattern",
};

export function buildMerchantOfferId(
  productId: string,
  variantId?: string,
): string {
  const cleanProductId = String(productId || "").trim();
  const cleanVariantId = String(variantId || "").trim();
  if (!cleanVariantId) {
    return cleanProductId.length <= 50
      ? cleanProductId
      : createHash("sha256").update(cleanProductId).digest("hex").slice(0, 40);
  }

  const candidate = `${cleanProductId}_${cleanVariantId}`;
  if (candidate.length <= 50 && /^[A-Za-z0-9_-]+$/.test(candidate)) {
    return candidate;
  }

  const prefix = cleanProductId.replace(/[^A-Za-z0-9]/g, "").slice(0, 24);
  const digest = createHash("sha256")
    .update(`${cleanProductId}:${cleanVariantId}`)
    .digest("hex")
    .slice(0, 16);
  return `${prefix}_${digest}`;
}

function normalizePositiveAmount(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(parseProductPriceAmount(value));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function formatMerchantPrice(amount: number, currency: string): string {
  const code = /^[A-Z]{3}$/.test(currency) ? currency : "TRY";
  return `${amount.toFixed(2)} ${code}`;
}

function resolveMerchantAvailability(
  stockStatus?: string | null,
  stockQuantity?: number | null,
): "in_stock" | "out_of_stock" {
  if (stockQuantity != null && Number.isFinite(stockQuantity)) {
    return stockQuantity > 0 ? "in_stock" : "out_of_stock";
  }
  const status = String(stockStatus || "")
    .trim()
    .toLocaleLowerCase("tr-TR");
  if (!status) return "in_stock";
  const outTokens = [
    "tükendi",
    "stokta yok",
    "mevcut değil",
    "mevcut degil",
    "out of stock",
    "unavailable",
  ];
  return outTokens.some((token) => status.includes(token))
    ? "out_of_stock"
    : "in_stock";
}

function resolveMerchantCondition(
  metadata: ReturnType<typeof normalizeProductMetadata>,
): "new" | "used" | "refurbished" {
  const raw = metadata.attributes?.find((attr) => attr.key === "condition")
    ?.value;
  if (
    typeof raw === "string" &&
    ACCEPTED_CONDITIONS.has(raw as "new" | "used" | "refurbished")
  ) {
    return raw as "new" | "used" | "refurbished";
  }
  return "new";
}

function filterValidHttpsImages(
  urls: readonly string[],
  sourceType?: string | null,
): string[] {
  return getProductImages({
    name: "urun",
    imageUrls: [...urls],
    source: sourceType || undefined,
  })
    .filter((url) => {
      if (!url.startsWith("https://")) return false;
      if (isLikelyUiScreenshotUrl(url)) return false;
      if (url.includes("vixrex_v_crystal_mascot")) return false;
      try {
        const parsed = new URL(url);
        return parsed.protocol === "https:" && !parsed.username && !parsed.password;
      } catch {
        return false;
      }
    })
    .slice(0, MAX_PRODUCT_IMAGES);
}

function isEligibleMerchantStore(
  store: MerchantStoreRow,
): store is MerchantStoreRow & { google_store_code: string } {
  if (store.is_published !== true) return false;
  if (store.is_demo === true) return false;
  const slug = String(store.slug || "").trim();
  if (!slug || slug.toLowerCase().startsWith("taslak-")) return false;
  if (isTestOrDenemeStore(store)) return false;

  const storeCode = String(store.google_store_code || "").trim();
  if (storeCode.length < 1 || storeCode.length > 64) return false;
  return true;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function clampText(value: string, maxLength: number): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned.length <= maxLength ? cleaned : cleaned.slice(0, maxLength).trim();
}

export function buildGoogleMerchantItems(args: {
  stores: readonly MerchantStoreRow[];
  products: readonly MerchantProductRow[];
  baseUrl?: string;
}): GoogleMerchantPrimaryItem[] {
  const baseUrl = (args.baseUrl || getSiteUrl()).replace(/\/+$/, "");
  const storeById = new Map<
    string,
    MerchantStoreRow & { google_store_code: string }
  >();

  for (const store of args.stores) {
    if (!store?.id || !isEligibleMerchantStore(store)) continue;
    storeById.set(store.id, {
      ...store,
      google_store_code: store.google_store_code.trim(),
    });
  }

  const items: GoogleMerchantPrimaryItem[] = [];

  for (const product of args.products) {
    if (!product?.id || !product.store_id) continue;
    if (product.is_active === false || product.is_visible === false) continue;

    const store = storeById.get(product.store_id);
    if (!store) continue;

    const productSlug = String(product.slug || "").trim();
    const productName = String(product.name || "").trim();
    if (!productSlug || !productName) continue;

    if (
      !isPublicCatalogProduct({
        name: productName,
        isVisible: product.is_visible ?? true,
        source: product.source_type || undefined,
        metadata: product.metadata,
      })
    ) {
      continue;
    }

    const metadata = normalizeProductMetadata(product.metadata);
    if (metadata.itemKind === "service") continue;

    const izinDurumu = gorselIzinBekliyorMu(product.fatura_kanit);
    const telifEngelli =
      izinDurumu === true ||
      (product.source_type === "invoice" && izinDurumu !== false);
    if (telifEngelli) continue;

    const rawImages = Array.isArray(product.image_urls)
      ? product.image_urls.filter((u): u is string => typeof u === "string")
      : [];
    const baseImages = filterValidHttpsImages(rawImages, product.source_type);

    const currency = String(product.currency || "TRY")
      .trim()
      .toUpperCase();
    const basePrice =
      normalizePositiveAmount(product.price_amount) ??
      normalizePositiveAmount(product.price_text);
    const oldPrice = normalizePositiveAmount(product.old_price_amount);
    const condition = resolveMerchantCondition(metadata);
    const brand = product.brand ? clampText(product.brand, 70) : undefined;
    const baseProductUrl = `${baseUrl}/v/${encodeURIComponent(store.slug)}/urun/${encodeURIComponent(productSlug)}`;
    const baseDescription = clampText(
      String(product.description || "").trim() ||
        `${productName} - ${store.name.trim() || store.slug}`,
      5000,
    );
    const baseAttributes = productAttributeSchemaFields(product.metadata).recognized;
    const variants = normalizeProductVariants(
      product.variants,
      metadata.lunaInvoice,
    );

    if (variants.length <= 1) {
      if (basePrice == null || baseImages.length === 0) continue;

      const hasDiscount = oldPrice != null && oldPrice > basePrice;
      const regularPrice = formatMerchantPrice(
        hasDiscount ? oldPrice : basePrice,
        currency,
      );
      const salePrice = hasDiscount
        ? formatMerchantPrice(basePrice, currency)
        : undefined;
      const gtin = normalizeGoogleGtin(product.barcode);
      const mpn =
        metadata.identifiers?.mpn || metadata.identifiers?.sku || undefined;
      const identifierExists = Boolean(gtin || (brand && mpn));
      const availability = resolveMerchantAvailability(
        product.stock_status,
        product.stock_quantity,
      );
      const quantity =
        product.stock_quantity != null && Number.isFinite(product.stock_quantity)
          ? Math.max(0, Math.trunc(product.stock_quantity))
          : undefined;

      items.push({
        id: buildMerchantOfferId(product.id),
        externalSellerId: store.id,
        storeCode: store.google_store_code,
        title: clampText(productName, 150),
        description: baseDescription,
        link: baseProductUrl,
        imageLink: baseImages[0],
        additionalImageLinks: baseImages.slice(1, 10),
        availability,
        price: regularPrice,
        salePrice,
        condition,
        brand: brand || undefined,
        gtin,
        mpn: mpn ? clampText(mpn, 70) : undefined,
        identifierExists,
        color: baseAttributes.color,
        size: baseAttributes.size,
        material: baseAttributes.material,
        pattern: baseAttributes.pattern,
        quantity,
      });
      continue;
    }

    for (const variant of variants) {
      const variantPrice =
        normalizePositiveAmount(variant.priceAmount) ?? basePrice;
      const variantImages = variant.imageUrls?.length
        ? filterValidHttpsImages(variant.imageUrls, product.source_type)
        : baseImages;
      if (variantPrice == null || variantImages.length === 0) continue;

      const safeOptions = Object.entries(variant.options).filter(
        ([key]) => !kural32HassasAlanMi(key, key, false),
      );
      const optionValues = safeOptions
        .map(([, val]) => String(val || "").trim())
        .filter(Boolean);
      const mappedFields: Partial<
        Record<"color" | "size" | "material" | "pattern", string>
      > = {};
      for (const [key, val] of safeOptions) {
        const target = VARIANT_FIELD_MAP[key];
        if (target && val.trim()) mappedFields[target] = val.trim();
      }

      const title = clampText(
        optionValues.length > 0
          ? `${productName} - ${optionValues.join(", ")}`
          : productName,
        150,
      );
      const hasDiscount = oldPrice != null && oldPrice > variantPrice;
      const regularPrice = formatMerchantPrice(
        hasDiscount ? oldPrice : variantPrice,
        currency,
      );
      const salePrice = hasDiscount
        ? formatMerchantPrice(variantPrice, currency)
        : undefined;
      const gtin = normalizeGoogleGtin(variant.barcode ?? product.barcode);
      const mpn =
        variant.sku ||
        metadata.identifiers?.mpn ||
        metadata.identifiers?.sku ||
        undefined;
      const identifierExists = Boolean(gtin || (brand && mpn));
      const effectiveQty = variant.stockQuantity ?? product.stock_quantity;
      const availability = resolveMerchantAvailability(
        variant.stockStatus ?? product.stock_status,
        effectiveQty,
      );
      const quantity =
        effectiveQty != null && Number.isFinite(effectiveQty)
          ? Math.max(0, Math.trunc(effectiveQty))
          : undefined;

      items.push({
        id: buildMerchantOfferId(product.id, variant.id),
        externalSellerId: store.id,
        storeCode: store.google_store_code,
        title,
        description: baseDescription,
        link: `${baseProductUrl}?variant=${encodeURIComponent(variant.id)}`,
        imageLink: variantImages[0],
        additionalImageLinks: variantImages.slice(1, 10),
        availability,
        price: regularPrice,
        salePrice,
        condition,
        brand: brand || undefined,
        gtin,
        mpn: mpn ? clampText(mpn, 70) : undefined,
        identifierExists,
        itemGroupId: buildMerchantOfferId(product.id),
        color: mappedFields.color ?? baseAttributes.color,
        size: mappedFields.size ?? baseAttributes.size,
        material: mappedFields.material ?? baseAttributes.material,
        pattern: mappedFields.pattern ?? baseAttributes.pattern,
        quantity,
      });
    }
  }

  return items;
}

export function renderGoogleMerchantXml(
  items: readonly GoogleMerchantPrimaryItem[],
  feedType: GoogleMerchantFeedType,
  baseUrl = getSiteUrl(),
): string {
  const channelTitle =
    feedType === "ana-urunler"
      ? "Vixrex Google Satıcı Merkezi Ana Ürün Akışı"
      : "Vixrex Google Satıcı Merkezi Yerel Mağaza Envanteri";

  const itemBlocks = items.map((item) => {
    if (feedType === "yerel-envanter") {
      const lines = [
        `      <g:store_code>${escapeXml(item.storeCode)}</g:store_code>`,
        `      <g:id>${escapeXml(item.id)}</g:id>`,
        `      <g:price>${escapeXml(item.price)}</g:price>`,
      ];
      if (item.salePrice) {
        lines.push(`      <g:sale_price>${escapeXml(item.salePrice)}</g:sale_price>`);
      }
      lines.push(
        `      <g:availability>${escapeXml(item.availability)}</g:availability>`,
      );
      if (item.quantity != null) {
        lines.push(`      <g:quantity>${item.quantity}</g:quantity>`);
      }
      return `    <item>\n${lines.join("\n")}\n    </item>`;
    }

    const lines = [
      `      <g:id>${escapeXml(item.id)}</g:id>`,
      `      <g:external_seller_id>${escapeXml(item.externalSellerId)}</g:external_seller_id>`,
      `      <g:title>${escapeXml(item.title)}</g:title>`,
      `      <g:description>${escapeXml(item.description)}</g:description>`,
      `      <g:link>${escapeXml(item.link)}</g:link>`,
      `      <g:image_link>${escapeXml(item.imageLink)}</g:image_link>`,
    ];
    for (const extraImage of item.additionalImageLinks) {
      lines.push(
        `      <g:additional_image_link>${escapeXml(extraImage)}</g:additional_image_link>`,
      );
    }
    lines.push(
      `      <g:availability>${escapeXml(item.availability)}</g:availability>`,
      `      <g:price>${escapeXml(item.price)}</g:price>`,
    );
    if (item.salePrice) {
      lines.push(`      <g:sale_price>${escapeXml(item.salePrice)}</g:sale_price>`);
    }
    lines.push(`      <g:condition>${escapeXml(item.condition)}</g:condition>`);
    if (item.brand) {
      lines.push(`      <g:brand>${escapeXml(item.brand)}</g:brand>`);
    }
    if (item.gtin) {
      lines.push(`      <g:gtin>${escapeXml(item.gtin)}</g:gtin>`);
    }
    if (item.mpn) {
      lines.push(`      <g:mpn>${escapeXml(item.mpn)}</g:mpn>`);
    }
    if (!item.identifierExists) {
      lines.push("      <g:identifier_exists>no</g:identifier_exists>");
    }
    if (item.itemGroupId) {
      lines.push(
        `      <g:item_group_id>${escapeXml(item.itemGroupId)}</g:item_group_id>`,
      );
    }
    if (item.color) {
      lines.push(`      <g:color>${escapeXml(item.color)}</g:color>`);
    }
    if (item.size) {
      lines.push(`      <g:size>${escapeXml(item.size)}</g:size>`);
    }
    if (item.material) {
      lines.push(`      <g:material>${escapeXml(item.material)}</g:material>`);
    }
    if (item.pattern) {
      lines.push(`      <g:pattern>${escapeXml(item.pattern)}</g:pattern>`);
    }
    return `    <item>\n${lines.join("\n")}\n    </item>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${escapeXml(channelTitle)}</title>
    <link>${escapeXml(baseUrl)}</link>
    <description>${escapeXml(channelTitle)}</description>
${itemBlocks.join("\n")}
  </channel>
</rss>`;
}

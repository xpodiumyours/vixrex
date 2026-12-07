import { MAX_PRODUCT_IMAGES } from "@/lib/productImagePolicy";
import { kategoriBirlestir } from "@/lib/kategoriBirlesim";

export interface ProductItem {
  id?: string;
  slug?: string;
  name: string;
  description?: string;
  price?: string;
  oldPriceAmount?: number | null;
  badgeTag?: string | null;
  fulfillmentRegion?: string | null;
  imagePath?: string;
  imageUrls?: string[];
  categoryId?: string;
  category?: string;
  stockStatus?: string;
  isVisible?: boolean;
  source?: string;
  metadata?: unknown;
  sourceMediaId?: string;
  sourcePermalink?: string;
  importedAt?: string;
}

export function isLunaInvoiceProduct(product: ProductItem): boolean {
  return product.source === "invoice" || Boolean(
    product.metadata && typeof product.metadata === "object" &&
    "lunaInvoice" in product.metadata && product.metadata.lunaInvoice === true
  );
}

export function getProductImages(product: ProductItem): string[] {
  const images = Array.from(
    new Set(
      [...(Array.isArray(product.imageUrls) ? product.imageUrls : []), product.imagePath || ""]
        .map((value) => String(value || "").trim())
        .filter(Boolean)
    )
  );
  return isLunaInvoiceProduct(product) ? images : images.slice(0, MAX_PRODUCT_IMAGES);
}

/** Taslak / test ürün adları — müşteri vitrininde gizlenmeli */
export function isJunkProductName(name: string): boolean {
  const n = name.trim().toLowerCase();
  if (n.length < 2) return true;
  if (/^(s+|x+|test+|asdf|qwer|deneme|xxx+)(\s*\1)*$/i.test(n)) return true;
  if (/^[\W_0-9]+$/.test(n) && n.length < 4) return true;
  return false;
}

/** Panel / OCR / tarayıcı UI screenshot URL’leri müşteriye çıkmasın */
export function isLikelyUiScreenshotUrl(url: string): boolean {
  const u = url.toLowerCase();
  if (!u.startsWith("http")) return true;
  if (u.includes("chrome-extension")) return true;
  if (u.includes("screenshot")) return true;
  if (u.includes("data:image") && u.includes("base64")) return true;
  return false;
}

/**
 * Katalog görseli: temiz ürün foto → logo/kapak fallback.
 * OCR kaynaklı şüpheli görseller atlanır (Keşfet kalite barı).
 */
export function resolveCatalogImage(
  product: ProductItem,
  fallbackImage?: string | null,
): string | null {
  const source = String(product.source || "").toLowerCase();
  const preferFallbackForSource = !isLunaInvoiceProduct(product) && (
    source.includes("ocr") ||
    source.includes("receipt") ||
    source.includes("fatura") ||
    source.includes("invoice") ||
    source.includes("scan"));

  const cleaned = getProductImages(product).filter((url) => isLunaInvoiceProduct(product) || !isLikelyUiScreenshotUrl(url));

  if (!preferFallbackForSource && cleaned[0]) return cleaned[0];

  const fallback = String(fallbackImage || "").trim();
  if (fallback && !isLikelyUiScreenshotUrl(fallback)) return fallback;

  // OCR veya görselsiz ürünlerde temiz http görsel yoksa Vixrex Asistan maskotunu kullan
  if (cleaned[0]) return cleaned[0];
  return "/images/vixrex_v_crystal_mascot.webp";
}

export function isPublicCatalogProduct(product: ProductItem): boolean {
  if (!String(product.name || "").trim()) return false;
  if (product.isVisible === false) return false;
  if (!isLunaInvoiceProduct(product) && isJunkProductName(product.name)) return false;
  return true;
}

export interface ProductCollection {
  name: string;
  count: number;
}

export function safeParseJson<T>(value: unknown): T[] {
  if (!value) return [];
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

const TURKISH_SLUG_CHAR_MAP: Record<string, string> = {
  İ: "i",
  I: "i",
  ı: "i",
  Ç: "c",
  ç: "c",
  Ğ: "g",
  ğ: "g",
  Ö: "o",
  ö: "o",
  Ş: "s",
  ş: "s",
  Ü: "u",
  ü: "u",
  Â: "a",
  â: "a",
  Î: "i",
  î: "i",
  Û: "u",
  û: "u",
};

export function slugifyTR(value: string): string {
  const normalized = value
    .trim()
    .replace(/[İIıÇçĞğÖöŞşÜüÂâÎîÛû]/g, (c) => TURKISH_SLUG_CHAR_MAP[c] ?? c)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  return normalized
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function getProductUrlSlug(product: ProductItem, index = 0): string {
  const explicitSlug = slugifyTR(product.slug || "");
  if (explicitSlug) return explicitSlug;

  const nameSlug = slugifyTR(product.name || "urun") || "urun";
  const idSlug = slugifyTR(product.id || "");
  return idSlug ? `${nameSlug}-${idSlug}` : `${nameSlug}-${index + 1}`;
}

export function findProductBySlug(products: ProductItem[], productSlug: string) {
  const requestedSlug = slugifyTR(productSlug);

  return products.find((product, index) => {
    return getProductUrlSlug(product, index) === requestedSlug;
  });
}

export function deriveCollections(products: ProductItem[], limit = 8): ProductCollection[] {
  const groups = new Map<string, { name: string; count: number }>();

  for (const product of products) {
    const category = String(product.category || "").trim();
    if (!category || category.toLowerCase() === "tümü") continue;
    const birlesik = kategoriBirlestir(category);
    const mevcut = groups.get(birlesik.anahtar);
    if (mevcut) mevcut.count += 1;
    else groups.set(birlesik.anahtar, { name: birlesik.ad, count: 1 });
  }

  return Array.from(groups.values())
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "tr"))
    .slice(0, limit);
}

export function normalizeWhatsappDigits(value: unknown): string {
  const digits = String(value || "").replace(/[^0-9]/g, "");
  if (digits.startsWith("0") && digits.length === 11) return `90${digits.slice(1)}`;
  if (digits.startsWith("5") && digits.length === 10) return `90${digits}`;
  return digits;
}

export function normalizeExternalUrl(value: unknown): string | null {
  const url = String(value || "").trim();
  if (!url) return null;
  return url.startsWith("http") ? url : `https://${url}`;
}

export function cleanInstagramCaption(caption: string): string {
  return caption
    .replace(/#[\p{L}\p{N}_-]+/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildInstagramProductName(caption: string, fallback = "Instagram ürünü") {
  const firstLine = caption
    .split(/\r?\n/)
    .map((line) => cleanInstagramCaption(line))
    .find(Boolean);

  if (!firstLine) return fallback;
  return firstLine.length > 72 ? `${firstLine.slice(0, 69).trim()}...` : firstLine;
}

export function buildInstagramProductDescription(args: {
  caption: string;
  storeName: string;
  productName: string;
}) {
  const cleaned = cleanInstagramCaption(args.caption);
  if (cleaned.length >= 40) return cleaned;

  return `${args.storeName} vitrini için Instagram'dan aktarılan ${args.productName}. Ürün detayı, beden, renk ve stok bilgisi için WhatsApp üzerinden bilgi alabilirsiniz.`;
}

import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { buildSiteUrl } from "@/lib/siteUrl";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { kural32MetinTemizle } from "@/lib/kural32Metin";
import { kural32GizliMetinMi, kural32HassasAlanMi, kural32TemizKonumMetni } from "@/lib/productCardPresentation";
import { asistanGirdisiniKural32Temizle } from "@/lib/vixrexAsistanPriz";
import { getProductImages, isLikelyUiScreenshotUrl } from "@/lib/products";
import { normalizeProductMetadata, normalizeProductVariants } from "@/lib/productRichData";
import { normalizeGoogleGtin } from "@/lib/productStructuredData";
import { sayfaliOku } from "@/lib/sayfaliSupabaseOkuma";
import { combineUniqueAddressParts } from "@/lib/vitrinCopy";
import { resolveBusinessCategory } from "@/lib/businessCategories";

export const PUBLIC_PRODUCT_FEED_REVALIDATE = 3600;
export const PUBLIC_PRODUCT_FEED_PAGE_SIZE = 2500;
export const PUBLIC_PRODUCT_FEED_MAX_ITEMS = 50000;
const PUBLIC_PRODUCT_FEED_DB_PAGE_SIZE = 1000;

interface FeedStoreRow {
  id: string;
  slug: string | null;
  name: string | null;
  province_name: string | null;
  district_name: string | null;
  neighborhood_name: string | null;
  address: string | null;
  kategori?: string | null;
  is_demo: boolean | null;
}

interface FeedProductRow {
  id: string;
  store_id: string;
  slug: string | null;
  name: string | null;
  brand: string | null;
  barcode: string | null;
  price_amount: number | null;
  currency: string | null;
  stock_status: string | null;
  stock_quantity: number | null;
  image_urls: unknown;
  variants: unknown;
  metadata: unknown;
  category_id?: string | null;
  description: string | null;
  is_active: boolean | null;
  is_visible: boolean | null;
}

interface FeedCategoryRow {
  id: string;
  name: string | null;
}

export interface PublicFeedItem {
  id: string;
  itemGroupId: string | null;
  title: string;
  description: string;
  url: string;
  imageUrl: string;
  additionalImageUrls: string[];
  brand: string | null;
  category: string | null;
  priceAmount: number;
  currency: "TRY";
  formattedPrice: string;
  availability: "in_stock" | "out_of_stock";
  condition: "new";
  gtin: string | null;
  mpn: string | null;
  identifierExists: boolean;
  color: string | null;
  size: string | null;
  pickupMethod: "reserve";
  pickupSla: "same day";
  sellerName: string;
  storeSlug: string;
  storeUrl: string;
  storeCode: string;
  storeCity: string | null;
  storeDistrict: string | null;
  storeAddress: string | null;
}

function temizMetin(deger: string | null | undefined): string {
  const ham = String(deger || "").replace(/\s+/g, " ").trim();
  if (!ham) return "";
  const maskeli = asistanGirdisiniKural32Temizle(ham).replace(
    /\[(?:IBAN|VERGI_NO|ETTN|FATURA_NO|TICARI_SIR)\]/g,
    "",
  );
  const piiTemiz = kural32MetinTemizle(maskeli)
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "")
    .replace(/(?:\+?90[\s.-]*)?(?:\(\s*0?\d{3}\s*\)|0?\d{3})[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const ticariSizintiTemiz = piiTemiz
    .replace(/\b(?:birim\s+)?al[\u0131i\u015F][\u015F]?\s*fiyat[\u0131i]\s*[:\-]?\s*\d+(?:[.,]\d+)?\s*(?:tl|try|eur|usd|\u20BA|\$|\u20AC)?/gi, "")
    .replace(/\b(?:birim\s+)?al[\u0131i\u015F][\u015F]?\s*fiyat[\u0131i]\b/gi, "")
    .replace(/\bali[\u015F]?[_\s]?fiyat[\u0131i]\b/gi, "")
    .replace(/\bunit[_\s-]?price\b/gi, "")
    .replace(/\b(?:toptanc[\u0131i]|tedarik[c\u00E7][\u0131i])\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!ticariSizintiTemiz || kural32GizliMetinMi(ticariSizintiTemiz)) return "";
  return ticariSizintiTemiz;
}

function temizKonum(deger: string | null | undefined): string | null {
  const temiz = kural32TemizKonumMetni(deger);
  if (!temiz) return null;
  const sonuc = temizMetin(temiz);
  return sonuc || null;
}

function guvenliGorseller(imageUrls: unknown): string[] {
  const adaylar = getProductImages({
    name: "",
    imageUrls: Array.isArray(imageUrls) ? (imageUrls as string[]) : undefined,
    imagePath: typeof imageUrls === "string" ? imageUrls : undefined,
  });
  const sonuc: string[] = [];
  for (const aday of adaylar) {
    const url = String(aday || "").trim();
    if (!url) continue;
    if (isLikelyUiScreenshotUrl(url)) continue;
    if (!/^https?:\/\//i.test(url)) continue;
    if (kural32GizliMetinMi(url)) continue;
    sonuc.push(url);
  }
  return sonuc;
}

function gecerliFiyat(priceAmount: number | null | undefined, currency: string | null | undefined): number | null {
  const paraBirimi = String(currency || "TRY").trim().toUpperCase();
  if (paraBirimi && paraBirimi !== "TRY" && paraBirimi !== "TL") return null;
  if (typeof priceAmount !== "number" || !Number.isFinite(priceAmount) || priceAmount <= 0) return null;
  return priceAmount;
}

function formatTry(priceAmount: number): string {
  const sayi = Number.isInteger(priceAmount)
    ? String(priceAmount)
    : priceAmount.toFixed(2).replace(/\.?0+$/, "");
  return `${sayi} TRY`;
}

function stokDurumu(stockStatus: string | null | undefined, stockQuantity: number | null | undefined): "in_stock" | "out_of_stock" {
  if (typeof stockQuantity === "number" && Number.isFinite(stockQuantity) && stockQuantity <= 0) {
    return "out_of_stock";
  }
  const durum = String(stockStatus || "").trim().toLocaleLowerCase("tr-TR");
  if (!durum) return "in_stock";
  const yok = ["tükendi", "tukendi", "stokta yok", "mevcut değil", "mevcut degil", "out of stock", "unavailable", "siparişle", "siparisle", "ön sipariş", "on siparis"];
  if (yok.some((token) => durum.includes(token))) return "out_of_stock";
  return "in_stock";
}

function storeCodeFor(id: string): string {
  return `VIXREX-${String(id || "").replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

function temizSecenekDegeri(key: string, value: unknown): string | null {
  const temiz = temizMetin(typeof value === "string" || typeof value === "number" ? String(value) : "");
  if (!temiz) return null;
  if (kural32HassasAlanMi(key, key, false)) return null;
  if (kural32GizliMetinMi(temiz)) return null;
  return temiz;
}

function varyantSecenekleri(options: Record<string, string> | undefined): { color: string | null; size: string | null } {
  if (!options) return { color: null, size: null };
  let color: string | null = null;
  let size: string | null = null;
  for (const [key, raw] of Object.entries(options)) {
    const normalizedKey = String(key || "").trim().toLocaleLowerCase("tr-TR");
    const value = temizSecenekDegeri(key, raw);
    if (!value) continue;
    if (!color && (normalizedKey === "color" || normalizedKey === "renk")) {
      color = value;
    }
    if (!size && (normalizedKey === "size" || normalizedKey === "beden" || normalizedKey === "numara")) {
      size = value;
    }
  }
  return { color, size };
}

function acikAdresSatiri(store: FeedStoreRow): string | null {
  const joined = combineUniqueAddressParts(
    temizKonum(store.neighborhood_name),
    temizKonum(store.address),
    temizKonum(store.district_name),
    temizKonum(store.province_name),
  );
  if (!joined) return null;
  return kural32GizliMetinMi(joined) ? null : joined;
}

function urunKategoriAdiCoz(
  product: FeedProductRow,
  store: FeedStoreRow,
  metadata: ReturnType<typeof normalizeProductMetadata>,
  categoryById?: ReadonlyMap<string, string>,
): string | null {
  const catId = String(product.category_id || "").trim();
  if (catId && categoryById?.has(catId)) {
    const ad = temizMetin(categoryById.get(catId));
    if (ad) return ad;
  }
  for (const attr of metadata.attributes ?? []) {
    const key = String(attr.key || "").trim().toLowerCase();
    if ((key === "category" || key === "kategori") && typeof attr.value === "string") {
      const ad = temizMetin(attr.value);
      if (ad) return ad;
    }
  }
  const cozulmusMagazaKategorisi = resolveBusinessCategory(String(store.kategori || ""));
  if (cozulmusMagazaKategorisi && cozulmusMagazaKategorisi.id !== "diger") {
    return cozulmusMagazaKategorisi.label;
  }
  return null;
}

export function buildPublicFeedItems(stores: FeedStoreRow[], products: FeedProductRow[], categoryById?: ReadonlyMap<string, string>): PublicFeedItem[] {
  const storeById = new Map<string, FeedStoreRow>();
  for (const store of stores) {
    const slug = String(store.slug || "").trim();
    if (!slug) continue;
    if (store.is_demo === true || isTestOrDenemeStore(store)) continue;
    storeById.set(store.id, store);
  }

  const items: PublicFeedItem[] = [];
  for (const product of products) {
    if (product.is_active === false || product.is_visible === false) continue;
    const store = storeById.get(String(product.store_id || "").trim());
    if (!store) continue;
    const storeSlug = String(store.slug || "").trim();
    const productSlug = String(product.slug || "").trim();
    const title = temizMetin(product.name);
    if (!storeSlug || !productSlug || !title) continue;

    const metadata = normalizeProductMetadata(product.metadata);
    if (metadata.itemKind === "service") continue;

    const description = temizMetin(product.description) || title;
    const brand = temizMetin(product.brand) || null;
    const resolvedCategory = urunKategoriAdiCoz(product, store, metadata, categoryById);
    const baseImages = guvenliGorseller(product.image_urls);
    const basePrice = gecerliFiyat(product.price_amount, product.currency);
    const mpn = temizMetin(metadata.identifiers?.mpn) || temizMetin(metadata.identifiers?.sku) || null;
    const sellerName = temizMetin(store.name) || "Mağaza";
    const storeCity = temizKonum(store.province_name);
    const storeDistrict = temizKonum(store.district_name);
    const storeAddress = acikAdresSatiri(store);
    const storeUrl = buildSiteUrl(`/v/${encodeURIComponent(storeSlug)}`);
    const baseUrl = buildSiteUrl(`/v/${encodeURIComponent(storeSlug)}/urun/${encodeURIComponent(productSlug)}`);
    const productCode = storeCodeFor(store.id);

    const variants = normalizeProductVariants(product.variants, metadata.lunaInvoice);
    if (variants.length > 1) {
      for (const variant of variants) {
        const variantImages = Array.from(new Set([...guvenliGorseller(variant.imageUrls), ...baseImages]));
        if (variantImages.length === 0) continue;
        const variantPrice = gecerliFiyat(variant.priceAmount ?? product.price_amount, product.currency);
        if (variantPrice === null) continue;
        const variantId = String(variant.id || "").trim();
        if (!variantId) continue;
        const gtin = normalizeGoogleGtin(variant.barcode || product.barcode) ?? null;
        const variantMpn = temizMetin(variant.sku) || mpn;
        const secenek = varyantSecenekleri(variant.options);
        const availability = stokDurumu(variant.stockStatus ?? product.stock_status, variant.stockQuantity ?? product.stock_quantity);
        items.push({
          id: `${product.id}:${variantId}`,
          itemGroupId: product.id,
          title,
          description,
          url: `${baseUrl}?variant=${encodeURIComponent(variantId)}`,
          imageUrl: variantImages[0],
          additionalImageUrls: variantImages.slice(1, 10),
          brand,
          category: resolvedCategory,
          priceAmount: variantPrice,
          currency: "TRY",
          formattedPrice: formatTry(variantPrice),
          availability,
          condition: "new",
          gtin,
          mpn: variantMpn,
          identifierExists: Boolean(gtin || (brand && variantMpn)),
          color: secenek.color,
          size: secenek.size,
          pickupMethod: "reserve",
          pickupSla: "same day",
          sellerName,
          storeSlug,
          storeUrl,
          storeCode: productCode,
          storeCity,
          storeDistrict,
          storeAddress,
        });
      }
      continue;
    }

    if (baseImages.length === 0 || basePrice === null) continue;
    const gtin = normalizeGoogleGtin(product.barcode) ?? null;
    items.push({
      id: product.id,
      itemGroupId: null,
      title,
      description,
      url: baseUrl,
      imageUrl: baseImages[0],
      additionalImageUrls: baseImages.slice(1, 10),
      brand,
      category: resolvedCategory,
      priceAmount: basePrice,
      currency: "TRY",
      formattedPrice: formatTry(basePrice),
      availability: stokDurumu(product.stock_status, product.stock_quantity),
      condition: "new",
      gtin,
      mpn,
      identifierExists: Boolean(gtin || (brand && mpn)),
      color: null,
      size: null,
      pickupMethod: "reserve",
      pickupSla: "same day",
      sellerName,
      storeSlug,
      storeUrl,
      storeCode: productCode,
      storeCity,
      storeDistrict,
      storeAddress,
    });
  }

  items.sort((a, b) => {
    const storeCmp = a.storeSlug.localeCompare(b.storeSlug, "tr");
    if (storeCmp !== 0) return storeCmp;
    const titleCmp = a.title.localeCompare(b.title, "tr");
    if (titleCmp !== 0) return titleCmp;
    return a.id.localeCompare(b.id, "en");
  });

  return items.slice(0, PUBLIC_PRODUCT_FEED_MAX_ITEMS);
}

async function _loadPublicProductFeedData(): Promise<{ stores: FeedStoreRow[]; products: FeedProductRow[]; categoryById: Map<string, string> }> {
  const stores = await sayfaliOku<FeedStoreRow>(
    (from, to) =>
      supabase
        .from("stores")
        .select("id, slug, name, province_name, district_name, neighborhood_name, address, kategori, is_demo")
        .eq("is_published", true)
        .eq("is_demo", false)
        .range(from, to),
    { hataEtiketi: "public-product-feed stores" },
  );

  const gecerliMagazalar = stores.filter(
    (store) => store.is_demo !== true && !isTestOrDenemeStore(store) && Boolean(String(store.slug || "").trim()),
  );
  if (gecerliMagazalar.length === 0) {
    return { stores: [], products: [], categoryById: new Map() };
  }

  const storeIds = gecerliMagazalar.map((store) => store.id);
  const allProducts: FeedProductRow[] = [];
  const chunkSize = 200;

  for (let i = 0; i < storeIds.length; i += chunkSize) {
    const storeIdChunk = storeIds.slice(i, i + chunkSize);
    const productRows = await sayfaliOku<FeedProductRow>(
      (from, to) =>
        supabase
          .from("products")
          .select("id, store_id, slug, name, brand, barcode, price_amount, currency, stock_status, stock_quantity, image_urls, variants, metadata, category_id, description, is_active, is_visible")
          .in("store_id", storeIdChunk)
          .eq("is_active", true)
          .eq("is_visible", true)
          .range(from, to),
      {
        sayfaBoyutu: PUBLIC_PRODUCT_FEED_DB_PAGE_SIZE,
        ustSinir: PUBLIC_PRODUCT_FEED_MAX_ITEMS,
        hataEtiketi: "public-product-feed products",
      },
    );
    allProducts.push(...productRows);
    if (allProducts.length >= PUBLIC_PRODUCT_FEED_MAX_ITEMS) break;
  }

  const categoryById = new Map<string, string>();
  for (let i = 0; i < storeIds.length; i += chunkSize) {
    const storeIdChunk = storeIds.slice(i, i + chunkSize);
    const categoryRows = await sayfaliOku<FeedCategoryRow>(
      (from, to) =>
        supabase
          .from("product_categories")
          .select("id, name")
          .in("store_id", storeIdChunk)
          .eq("is_active", true)
          .range(from, to),
      { hataEtiketi: "public-product-feed categories" },
    );
    for (const row of categoryRows) {
      const ad = temizMetin(row.name);
      if (row.id && ad) {
        categoryById.set(row.id, ad);
      }
    }
  }

  return { stores: gecerliMagazalar, products: allProducts, categoryById };
}

export const getPublicProductFeedItems = () =>
  unstable_cache(
    async () => {
      const { stores, products, categoryById } = await _loadPublicProductFeedData();
      return buildPublicFeedItems(stores, products, categoryById);
    },
    ["public-product-feed"],
    {
      tags: ["public-product-feed", "sitemap"],
      revalidate: PUBLIC_PRODUCT_FEED_REVALIDATE,
    },
  )();

function xmlEscape(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function xmlTag(tag: string, value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  const cleaned = String(value).trim();
  if (!cleaned) return "";
  return `<${tag}>${xmlEscape(cleaned)}</${tag}>`;
}

export function renderMerchantRssXml(items: PublicFeedItem[]): string {
  const channelTitle = "Vixrex Ürün Kataloğu";
  const channelLink = buildSiteUrl("/");
  const channelDescription = "Vixrex mağazalarından yayınlanan güncel ürün kataloğu.";

  const itemXml = items
    .map((item) => {
      const lines: string[] = [];
      lines.push("<item>");
      lines.push(xmlTag("g:id", item.id));
      if (item.itemGroupId) lines.push(xmlTag("g:item_group_id", item.itemGroupId));
      lines.push(xmlTag("g:title", item.title));
      lines.push(xmlTag("g:description", item.description));
      lines.push(xmlTag("g:link", item.url));
      lines.push(xmlTag("g:image_link", item.imageUrl));
      for (const image of item.additionalImageUrls) {
        lines.push(xmlTag("g:additional_image_link", image));
      }
      lines.push(xmlTag("g:price", item.formattedPrice));
      lines.push(xmlTag("g:availability", item.availability));
      lines.push(xmlTag("g:condition", item.condition));
      if (item.brand) lines.push(xmlTag("g:brand", item.brand));
      if (item.gtin) lines.push(xmlTag("g:gtin", item.gtin));
      if (item.mpn) lines.push(xmlTag("g:mpn", item.mpn));
      lines.push(xmlTag("g:identifier_exists", item.identifierExists ? "yes" : "no"));
      if (item.color) lines.push(xmlTag("g:color", item.color));
      if (item.size) lines.push(xmlTag("g:size", item.size));
      lines.push(xmlTag("g:pickup_method", item.pickupMethod));
      lines.push(xmlTag("g:pickup_sla", item.pickupSla));
      lines.push(xmlTag("g:store_code", item.storeCode));
      lines.push("</item>");
      return lines.filter(Boolean).join("");
    })
    .join("");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    "<channel>",
    xmlTag("title", channelTitle),
    xmlTag("link", channelLink),
    xmlTag("description", channelDescription),
    itemXml,
    "</channel>",
    "</rss>",
  ].join("");
}

function formatTryIkiHane(priceAmount: number): string {
  return `${priceAmount.toFixed(2)} TRY`;
}

export interface PublicFeedSayfaBilgisi {
  page: number;
  pageSize: number;
  hasMore: boolean;
  total: number;
}

export function sayfaliFeedDilimi(
  items: PublicFeedItem[],
  page: number,
  pageSize = PUBLIC_PRODUCT_FEED_PAGE_SIZE,
): PublicFeedSayfaBilgisi & { items: PublicFeedItem[] } {
  const istenenSayfa = Number.isInteger(page) && page > 0 ? page : 1;
  const boyut =
    Number.isInteger(pageSize) && pageSize > 0
      ? pageSize
      : PUBLIC_PRODUCT_FEED_PAGE_SIZE;
  const baslangic = (istenenSayfa - 1) * boyut;
  return {
    items: items.slice(baslangic, baslangic + boyut),
    page: istenenSayfa,
    pageSize: boyut,
    hasMore: baslangic + boyut < items.length,
    total: items.length,
  };
}

export function feedSayfaParametresi(request?: Request): number {
  if (!request) return 1;
  try {
    const ham = new URL(request.url).searchParams.get("page");
    const sayfa = Number(ham);
    return Number.isInteger(sayfa) && sayfa > 0 ? sayfa : 1;
  } catch {
    return 1;
  }
}

export function renderAiProductCatalogJson(
  items: PublicFeedItem[],
  sayfa?: PublicFeedSayfaBilgisi,
) {
  const sayfalama: PublicFeedSayfaBilgisi = sayfa ?? {
    page: 1,
    pageSize: Math.max(items.length, 1),
    hasMore: false,
    total: items.length,
  };
  return {
    version: "1.0",
    platform: "Vixrex",
    homepage: buildSiteUrl("/"),
    enable_search: true,
    enable_checkout: false,
    pickup_reserve_hours: 2,
    page: sayfalama.page,
    pageSize: sayfalama.pageSize,
    hasMore: sayfalama.hasMore,
    nextPageUrl: sayfalama.hasMore
      ? buildSiteUrl(`/feeds/products.json?page=${sayfalama.page + 1}`)
      : null,
    itemCount: items.length,
    items: items.map((item) => ({
      id: item.id,
      item_id: item.id,
      item_group_id: item.itemGroupId,
      group_id: item.itemGroupId,
      listing_has_variations: Boolean(item.itemGroupId),
      title: item.title,
      description: item.description,
      url: item.url,
      image_url: item.imageUrl,
      additional_image_urls: item.additionalImageUrls,
      brand: item.brand,
      category: item.category,
      price_amount: item.priceAmount,
      price: formatTryIkiHane(item.priceAmount),
      currency: item.currency,
      formatted_price: item.formattedPrice,
      availability: item.availability,
      condition: item.condition,
      gtin: item.gtin,
      mpn: item.mpn,
      identifier_exists: item.identifierExists,
      color: item.color,
      size: item.size,
      pickup_method: item.pickupMethod,
      pickup_sla: item.pickupSla,
      seller_name: item.sellerName,
      store_name: item.sellerName,
      store_slug: item.storeSlug,
      store_url: item.storeUrl,
      store_code: item.storeCode,
      store_city: item.storeCity,
      store_district: item.storeDistrict,
      store_address: item.storeAddress,
    })),
  };
}

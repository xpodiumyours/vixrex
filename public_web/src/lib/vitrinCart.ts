export interface VitrinCartItem {
  productSlug: string;
  productName: string;
  variantKey: string;
  variantText: string;
  priceText: string;
  priceAmount?: number | null;
  imageUrl: string | null;
  maxQuantity: number | null;
  quantity: number;
}

export interface VitrinCartState {
  version: 1;
  items: VitrinCartItem[];
  updatedAt: string;
}

export const VITRIN_CART_EVENT = "vixrex-cart-changed";
const CART_PREFIX = "vixrex_cart:";
const CART_TTL_MS = 24 * 60 * 60 * 1000;

function cleanText(value: unknown, max = 180): string {
  return Array.from(String(value ?? "").trim().replace(/[\r\n\t]+/g, " "))
    .slice(0, max)
    .join("")
    .toWellFormed();
}

function normalizeMaxQuantity(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.min(999, Math.round(parsed)));
}

function normalizePriceAmount(value: unknown): number | null {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

function clampQuantity(value: unknown, maxQuantity: number | null = null): number {
  const parsed = Number(value);
  const normalized = Number.isFinite(parsed)
    ? Math.max(1, Math.min(999, Math.round(parsed)))
    : 1;
  return maxQuantity == null
    ? normalized
    : Math.min(normalized, Math.max(1, maxQuantity));
}

export function cartItemKey(item: Pick<VitrinCartItem, "productSlug" | "variantKey">) {
  return `${cleanText(item.productSlug, 120)}::${cleanText(item.variantKey, 180)}`;
}

export function normalizeCartItem(item: VitrinCartItem): VitrinCartItem {
  const maxQuantity = normalizeMaxQuantity(item.maxQuantity);
  return {
    productSlug: cleanText(item.productSlug, 120),
    productName: cleanText(item.productName, 180),
    variantKey: cleanText(item.variantKey, 180),
    variantText: cleanText(item.variantText, 180),
    priceText: cleanText(item.priceText, 80),
    priceAmount: normalizePriceAmount(item.priceAmount),
    imageUrl: item.imageUrl ? cleanText(item.imageUrl, 500) : null,
    maxQuantity,
    quantity: clampQuantity(item.quantity, maxQuantity),
  };
}

export function mergeCartItem(
  items: VitrinCartItem[],
  incoming: VitrinCartItem,
): VitrinCartItem[] {
  const normalized = normalizeCartItem(incoming);
  const key = cartItemKey(normalized);
  const index = items.findIndex((item) => cartItemKey(item) === key);
  if (index < 0) return [...items, normalized];

  return items.map((item, itemIndex) =>
    itemIndex === index
      ? {
          ...item,
          ...normalized,
          quantity: clampQuantity(
            item.quantity + normalized.quantity,
            normalized.maxQuantity,
          ),
        }
      : item,
  );
}

function storageKey(storeSlug: string) {
  return `${CART_PREFIX}${cleanText(storeSlug, 120)}`;
}

function emptyState(): VitrinCartState {
  return { version: 1, items: [], updatedAt: new Date(0).toISOString() };
}

export function cartStateIsFresh(
  updatedAt: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!updatedAt) return false;
  const updatedAtMs = Date.parse(updatedAt);
  if (!Number.isFinite(updatedAtMs)) return false;
  return nowMs - updatedAtMs <= CART_TTL_MS;
}

export function readVitrinCart(storeSlug: string): VitrinCartState {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = window.localStorage.getItem(storageKey(storeSlug));
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<VitrinCartState>;
    if (!cartStateIsFresh(parsed.updatedAt)) {
      window.localStorage.removeItem(storageKey(storeSlug));
      return emptyState();
    }

    const items = Array.isArray(parsed.items)
      ? parsed.items
          .map((item) => normalizeCartItem(item as VitrinCartItem))
          .filter((item) => item.productSlug && item.productName && item.maxQuantity !== 0)
      : [];
    return {
      version: 1,
      items,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return emptyState();
  }
}

function writeVitrinCart(storeSlug: string, items: VitrinCartItem[]) {
  if (typeof window === "undefined") return;
  const state: VitrinCartState = {
    version: 1,
    items,
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(storageKey(storeSlug), JSON.stringify(state));
  } catch {
    // Depolama engelliyse alışveriş akışını çökertme.
  }
  window.dispatchEvent(
    new CustomEvent(VITRIN_CART_EVENT, { detail: { storeSlug: cleanText(storeSlug, 120) } }),
  );
}

export function addToVitrinCart(storeSlug: string, item: VitrinCartItem) {
  const current = readVitrinCart(storeSlug);
  const items = mergeCartItem(current.items, item);
  writeVitrinCart(storeSlug, items);
  return items;
}

export function setVitrinCartQuantity(
  storeSlug: string,
  productSlug: string,
  variantKey: string,
  quantity: number,
) {
  const key = cartItemKey({ productSlug, variantKey });
  const current = readVitrinCart(storeSlug);
  const items = current.items.map((item) =>
    cartItemKey(item) === key
      ? { ...item, quantity: clampQuantity(quantity, item.maxQuantity) }
      : item,
  );
  writeVitrinCart(storeSlug, items);
  return items;
}

export function removeFromVitrinCart(
  storeSlug: string,
  productSlug: string,
  variantKey: string,
) {
  const key = cartItemKey({ productSlug, variantKey });
  const current = readVitrinCart(storeSlug);
  const items = current.items.filter((item) => cartItemKey(item) !== key);
  writeVitrinCart(storeSlug, items);
  return items;
}

export function clearVitrinCart(storeSlug: string) {
  writeVitrinCart(storeSlug, []);
}

export function cartTotalQuantity(items: VitrinCartItem[]) {
  return items.reduce(
    (sum, item) => sum + clampQuantity(item.quantity, item.maxQuantity),
    0,
  );
}

export function cartTotalAmount(items: VitrinCartItem[]): number | null {
  if (items.length === 0) return null;
  let toplam = 0;
  let fiyatliBulundu = false;
  for (const item of items) {
    const tutar = normalizePriceAmount(item.priceAmount);
    if (tutar == null) continue;
    fiyatliBulundu = true;
    toplam += tutar * clampQuantity(item.quantity, item.maxQuantity);
  }
  return fiyatliBulundu ? toplam : null;
}

function formatOrderShortCode(orderKey?: string | null): string {
  const cleaned = String(orderKey ?? "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
  if (cleaned.length >= 4) {
    return `#VX-${cleaned.slice(0, 4)}`;
  }
  const fallback = Date.now().toString(36).toUpperCase().slice(-4).padStart(4, "0");
  return `#VX-${fallback}`;
}

export interface WhatsappOrderUrlOptions {
  orderSummaryUrl?: string | null;
}

export function normalizeWhatsappBaseUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = String(rawUrl ?? "").trim();
  if (!trimmed) return null;
  if (/^whatsapp:\/\/send/i.test(trimmed)) {
    const match = trimmed.match(/[?&]phone=([0-9+]+)/i);
    const digits = match ? match[1].replace(/\D/g, "") : "";
    return digits ? `https://wa.me/${digits}` : null;
  }
  const waMatch = trimmed.match(/^https?:\/\/(?:api\.whatsapp\.com\/send\/?\?phone=|wa\.me\/)([0-9+]+)/i);
  if (waMatch) {
    const digits = waMatch[1].replace(/\D/g, "");
    return digits ? `https://wa.me/${digits}` : trimmed;
  }
  return trimmed;
}

export function buildWhatsappOrderUrl(
  baseUrl: string | null | undefined,
  storeName: string,
  items: VitrinCartItem[],
  orderKey?: string | null,
  options?: WhatsappOrderUrlOptions,
): string | null {
  const normalizedBase = normalizeWhatsappBaseUrl(baseUrl);
  if (!normalizedBase || items.length === 0) return null;
  const rawSummaryUrl = String(options?.orderSummaryUrl ?? "").trim();
  const safeSummaryUrl =
    rawSummaryUrl.startsWith("https://") || rawSummaryUrl.startsWith("http://")
      ? cleanText(rawSummaryUrl, 500)
      : "";

  const shortCode = formatOrderShortCode(orderKey);
  const tarihSaat = new Date().toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const lines = items.map((item) => {
    const variant = item.variantText ? ` — ${cleanText(item.variantText, 180)}` : "";
    const price = item.priceText ? ` — ${cleanText(item.priceText, 80)}` : "";
    return `• ${clampQuantity(item.quantity, item.maxQuantity)} × ${cleanText(item.productName, 180)}${variant}${price}`;
  });

  const toplamTutar = cartTotalAmount(items);
  const fiyatsizSayisi = items.filter(
    (item) => normalizePriceAmount(item.priceAmount) == null,
  ).length;
  const fiyatsizEk =
    fiyatsizSayisi > 0 ? ` (+ ${fiyatsizSayisi} ürün için fiyat sorulacak)` : "";

  const message = [
    safeSummaryUrl ? `Rafta ayırtma özeti (görselli): ${safeSummaryUrl}` : null,
    `Ayırtma kodu: ${shortCode} · ${tarihSaat}`,
    `Merhaba, ${cleanText(storeName, 120)} vitrininizden mağazada yerinde incelemek üzere 2 saatliğine rafta ayırttığım ürünler:`,
    "",
    ...lines,
    "",
    `Toplam ürün adedi: ${cartTotalQuantity(items)}`,
    toplamTutar != null
      ? `Toplam mağaza etiket tutarı: ${toplamTutar.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TL${fiyatsizEk}`
      : fiyatsizSayisi > 0
        ? `Toplam mağaza etiket tutarı: (${fiyatsizSayisi} ürün için fiyat sorulacak)`
        : null,
    "Mağazanıza uğrayıp yerinde inceleyeceğim, rafta hazır tutabilir misiniz?",
    "",
    "⚠️ Bu liste çevrim içi sipariş veya mesafeli satış değildir; satın alma yalnızca fiziksel mağazada yüz yüze gerçekleşir.",
  ]
    .filter((satir): satir is string => satir !== null)
    .join("\n");

  try {
    const parsed = new URL(normalizedBase);
    parsed.searchParams.set("text", message);
    return parsed.toString();
  } catch {
    const separator = normalizedBase.includes("?") ? "&" : "?";
    return `${normalizedBase}${separator}text=${encodeURIComponent(message)}`;
  }
}

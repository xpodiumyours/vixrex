import { supabase } from "@/lib/supabase";

export const SUPPLIER_PERMISSION_TOKEN_RE = /^[0-9a-f]{64}$/i;
export const SUPPLIER_PERMISSION_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PERMISSION_VIEW_CACHE_TTL_MS = 30_000;
const PERMISSION_VIEW_CACHE_MAX = 256;

export interface SupplierPermissionProductPreview {
  id: string;
  name: string;
  slug: string;
  brand: string;
  model: string;
  image_urls: string[];
  permission_status: "bekliyor" | "onaylandi";
}

export interface SupplierPermissionRequestView {
  store_name: string;
  store_slug: string;
  brand: string;
  status: "bekliyor" | "onaylandi" | "reddedildi";
  created_at: string;
  expires_at: string;
  product_count: number;
  line_count: number;
  products: SupplierPermissionProductPreview[];
}

interface CachedPermissionView {
  view: SupplierPermissionRequestView;
  expiresAt: number;
}

const permissionViewCache = new Map<string, CachedPermissionView>();
const inflightPermissionRequests = new Map<
  string,
  Promise<SupplierPermissionRequestView | null>
>();

const KURAL32_TERIM_ACIK =
  "(?:" +
  "al[ıiIİ][şsŞS](?:\\s*f[ıiIİ]yat[ıiIİ]?)?|" +
  "toptan(?:\\s*(?:f[ıiIİ]yat[ıiIİ]?|m[aA]l[ıiIİ]yet[ıiIİ]?))?|" +
  "m[aA]l[ıiIİ]yet[ıiIİ]?|" +
  "b[ıiIİ]r[ıiIİ]m\\s*f[ıiIİ]yat[ıiIİ]?|" +
  "sat[ıiIİ]r\\s*toplam[ıiIİ]?|" +
  "fatura\\s*(?:tutar[ıiIİ]?|toplam[ıiIİ]?|al[ıiIİ][şsŞS]|no|numaras[ıiIİ]|ser[ıiIİ](?:\\s*no)?)|" +
  "toplam\\s*tutar|" +
  "mal\\s*bedel[ıiIİ]|" +
  "[öoÖO]denecek(?:\\s*tutar)?|" +
  "unit\\s*price|purchase\\s*price|line\\s*total|" +
  "[iİıI]skonto|[iİıI]nd[ıiIİ]r[ıiIİ]m|vade|tevk[ıiIİ]fat|" +
  "car[ıiIİ](?:\\s*kod[uU]?)?|" +
  "[iİıI]rsal[ıiIİ]ye|" +
  "[iİıI]ban|ettn|vkn|tckn|" +
  "tc\\s*k[ıiIİ]ml[ıiIİ]k(?:\\s*no)?|" +
  "verg[iıIİ]\\s*(?:no|numaras[ıiIİ]|da[ıiIİ]res[ıiIİ])" +
  ")";

const KURAL32_ACIK_RE = new RegExp(
  `(?<![a-zA-Z0-9çğıöşüÇĞİÖŞÜ])${KURAL32_TERIM_ACIK}(?![a-zA-Z0-9çğıöşüÇĞİÖŞÜ])[^,\\n;]*`,
  "giu",
);

export function sanitizePermissionText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\bTR\d{2}(?:\s?[0-9A-Z]{4}){5}\s?[0-9A-Z]{2}\b/gi, "")
    .replace(/\bTR\d{2}[0-9A-Z]{22,24}\b/gi, "")
    .replace(/\b[A-Z]{3}20\d{2}\d{9}\b/gi, "")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "")
    .replace(/\b\d{10,11}\b/g, "")
    .replace(KURAL32_ACIK_RE, "")
    .replace(/(?:\s*[,;]\s*)+/g, ", ")
    .replace(/^[,\s;]+|[,\s;]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function safeImageUrls(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => /^https?:\/\//i.test(item));
}

function normalizeStatus(raw: unknown): "bekliyor" | "onaylandi" | "reddedildi" {
  if (raw === "onaylandi" || raw === "reddedildi") return raw;
  return "bekliyor";
}

function normalizeProductPreview(
  raw: unknown,
  fallbackBrand: string,
): SupplierPermissionProductPreview | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id.trim() : "";
  const name = sanitizePermissionText(row.name);
  if (!id || !name) return null;
  return {
    id,
    name,
    slug: typeof row.slug === "string" ? row.slug.trim() : "",
    brand: sanitizePermissionText(row.brand) || fallbackBrand,
    model: sanitizePermissionText(row.model),
    image_urls: safeImageUrls(row.image_urls),
    permission_status: row.permission_status === "onaylandi" ? "onaylandi" : "bekliyor",
  };
}

export function normalizeSupplierPermissionPayload(
  raw: unknown,
): SupplierPermissionRequestView | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const storeName = sanitizePermissionText(obj.store_name);
  const storeSlug = typeof obj.store_slug === "string" ? obj.store_slug.trim() : "";
  const brand = sanitizePermissionText(obj.brand);
  if (!storeName || !storeSlug || !brand) return null;

  const products = Array.isArray(obj.products)
    ? obj.products
        .map((item) => normalizeProductPreview(item, brand))
        .filter((item): item is SupplierPermissionProductPreview => item !== null)
    : [];

  return {
    store_name: storeName,
    store_slug: storeSlug,
    brand,
    status: normalizeStatus(obj.status),
    created_at: typeof obj.created_at === "string" ? obj.created_at : "",
    expires_at: typeof obj.expires_at === "string" ? obj.expires_at : "",
    product_count:
      typeof obj.product_count === "number" && Number.isFinite(obj.product_count)
        ? obj.product_count
        : products.length,
    line_count:
      typeof obj.line_count === "number" && Number.isFinite(obj.line_count)
        ? obj.line_count
        : 0,
    products,
  };
}

function clonePermissionView(
  view: SupplierPermissionRequestView,
): SupplierPermissionRequestView {
  return {
    ...view,
    products: view.products.map((product) => ({
      ...product,
      image_urls: [...product.image_urls],
    })),
  };
}

export function invalidateSupplierPermissionRequestCache(token?: string): void {
  if (!token) {
    permissionViewCache.clear();
    inflightPermissionRequests.clear();
    return;
  }
  const cleanToken = token.trim().toLowerCase();
  permissionViewCache.delete(cleanToken);
  inflightPermissionRequests.delete(cleanToken);
}

export async function fetchSupplierPermissionRequest(
  token: string,
): Promise<SupplierPermissionRequestView | null> {
  const cleanToken = token.trim().toLowerCase();
  if (!SUPPLIER_PERMISSION_TOKEN_RE.test(cleanToken)) return null;

  const now = Date.now();
  const cached = permissionViewCache.get(cleanToken);
  if (cached) {
    if (cached.expiresAt > now) {
      return clonePermissionView(cached.view);
    }
    permissionViewCache.delete(cleanToken);
  }

  const existingInflight = inflightPermissionRequests.get(cleanToken);
  if (existingInflight) {
    const shared = await existingInflight;
    return shared ? clonePermissionView(shared) : null;
  }

  const loadPromise = (async (): Promise<SupplierPermissionRequestView | null> => {
    try {
      const { data, error } = await supabase.rpc("get_supplier_permission_request", {
        p_token: cleanToken,
      });
      if (error || !data) return null;
      const normalized = normalizeSupplierPermissionPayload(data);
      if (!normalized) return null;
      if (permissionViewCache.size >= PERMISSION_VIEW_CACHE_MAX) {
        const oldestKey = permissionViewCache.keys().next().value;
        if (typeof oldestKey === "string") {
          permissionViewCache.delete(oldestKey);
        }
      }
      permissionViewCache.set(cleanToken, {
        view: normalized,
        expiresAt: Date.now() + PERMISSION_VIEW_CACHE_TTL_MS,
      });
      return normalized;
    } finally {
      inflightPermissionRequests.delete(cleanToken);
    }
  })();

  inflightPermissionRequests.set(cleanToken, loadPromise);
  const resolved = await loadPromise;
  return resolved ? clonePermissionView(resolved) : null;
}

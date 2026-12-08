import { buildSiteUrl } from "./siteUrl";
import { normalizeGoogleGtin, parseProductPriceAmount } from "./productStructuredData";

const CANONICAL_STORE_CODE_RE = /^VIXREX-[0-9A-F]{8}$/;
const MERCHANT_API_TIMEOUT_MS = 10_000;

export type MerchantRestAvailability = "IN_STOCK" | "OUT_OF_STOCK";

export interface MerchantLocalProductInput {
  storeId: string;
  googleStoreCode?: string | null;
  storeSlug: string;
  isStorePublished: boolean;
  isDemoStore: boolean;
  productId: string;
  productSlug: string;
  title: string;
  description?: string | null;
  brand?: string | null;
  barcode?: string | null;
  sku?: string | null;
  priceAmount?: number | null;
  priceText?: string;
  currency?: string | null;
  imageUrls: readonly string[];
  copyrightPending?: boolean;
  stockQuantity?: number | null;
  stockStatus?: string | null;
}

export interface MerchantMcaCredentials {
  merchantAccountId?: string;
  dataSourceName: string;
  accessToken: string;
}

export interface MerchantAccountSummary {
  accountId: string;
  name: string;
  accountName: string;
}

export type MerchantLocalSyncOutcome =
  | {
      ok: true;
      storeCode: string;
      offerId: string;
      availability: MerchantRestAvailability;
      productResourceName: string;
      encodedProductId: string;
    }
  | {
      ok: false;
      reason:
        | "STORE_NOT_ELIGIBLE"
        | "PRODUCT_IMAGE_OR_RIGHTS_MISSING"
        | "PRODUCT_PRICE_MISSING"
        | "KURAL32_SECRET_DETECTED"
        | "INVALID_CREDENTIALS"
        | "MERCHANT_ACCOUNT_LOOKUP_FAILED"
        | "MERCHANT_PRODUCT_INSERT_FAILED"
        | "MERCHANT_INVENTORY_INSERT_FAILED";
      status?: number;
    };

function foldMerchantTextToAscii(value: string): string {
  return value
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .replace(/ı/g, "i")
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c");
}

const MERCHANT_KURAL32_TERM_RE =
  /\b(?:vkn|iban|tckn|ettn|tc\s*kimlik(?:\s*no)?|vergi\s*(?:no|numara(?:si)?|dairesi)|alis\s*fiyat(?:i)?|toptan(?:\s*(?:alis|fiyat(?:i)?|maliyet(?:i)?))?|maliyet(?:i)?|birim\s*fiyat(?:i)?|satir\s*toplam(?:i)?|fatura\s*(?:alis|tutar(?:i)?|toplam(?:i)?|no|numara(?:si)?|seri(?:\s*no)?)|mal\s*bedeli|iskonto|tevkifat|cari\s*kod|irsaliye|purchase\s*price|wholesale\s*price|unit\s*price|line\s*total|tax\s*id)\b/;

const MERCHANT_KURAL32_RAW_RE =
  /\bTR\d{2}(?:\s?[0-9A-Z]{4}){5}\s?[0-9A-Z]{2}\b|\bTR\d{2}[0-9A-Z]{20,26}\b|\b[A-Z]{3}20\d{2}\d{9}\b|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

export function hasMerchantKural32Secret(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (!cleaned) return false;
  if (MERCHANT_KURAL32_RAW_RE.test(cleaned)) return true;
  return MERCHANT_KURAL32_TERM_RE.test(foldMerchantTextToAscii(cleaned));
}

export function encodeMerchantProductIdBase64Url(rawProductKey: string): string {
  return Buffer.from(rawProductKey, "utf8").toString("base64url");
}

export function resolveCanonicalMerchantStoreCode(
  storeId: string,
  googleStoreCode?: string | null,
): string {
  const existing =
    typeof googleStoreCode === "string" ? googleStoreCode.trim().toUpperCase() : "";
  if (CANONICAL_STORE_CODE_RE.test(existing)) {
    return existing;
  }
  const hex = String(storeId || "")
    .replace(/[^0-9a-fA-F]/g, "")
    .slice(0, 8)
    .toUpperCase();
  return `VIXREX-${hex.padEnd(8, "0")}`;
}

function resolvePriceMicros(
  priceAmount?: number | null,
  priceText?: string,
): string | null {
  const numeric =
    typeof priceAmount === "number" && Number.isFinite(priceAmount) && priceAmount > 0
      ? priceAmount
      : Number(parseProductPriceAmount(priceText) ?? NaN);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return String(Math.round(numeric * 1_000_000));
}

function resolveLocalAvailability(
  stockQuantity?: number | null,
  stockStatus?: string | null,
): MerchantRestAvailability {
  if (typeof stockQuantity === "number" && Number.isFinite(stockQuantity)) {
    return stockQuantity > 0 ? "IN_STOCK" : "OUT_OF_STOCK";
  }
  const normalized = String(stockStatus ?? "")
    .trim()
    .toLocaleLowerCase("tr-TR");
  if (
    normalized &&
    ["tükendi", "stokta yok", "mevcut değil", "mevcut degil", "out of stock"].some((tok) =>
      normalized.includes(tok),
    )
  ) {
    return "OUT_OF_STOCK";
  }
  return "IN_STOCK";
}

export function buildMerchantApiV1Payloads(input: MerchantLocalProductInput):
  | {
      ok: true;
      storeCode: string;
      offerId: string;
      contentLanguage: "tr";
      feedLabel: "TR";
      availability: MerchantRestAvailability;
      productInputBody: Record<string, unknown>;
      localInventoryBody: Record<string, unknown>;
    }
  | {
      ok: false;
      reason:
        | "STORE_NOT_ELIGIBLE"
        | "PRODUCT_IMAGE_OR_RIGHTS_MISSING"
        | "PRODUCT_PRICE_MISSING"
        | "KURAL32_SECRET_DETECTED";
    } {
  if (!input.isStorePublished || input.isDemoStore || !input.storeSlug.trim()) {
    return { ok: false, reason: "STORE_NOT_ELIGIBLE" };
  }
  if (input.copyrightPending === true) {
    return { ok: false, reason: "PRODUCT_IMAGE_OR_RIGHTS_MISSING" };
  }
  const cleanImages = input.imageUrls
    .map((u) => String(u || "").trim())
    .filter((u) => /^https:\/\//i.test(u));
  if (cleanImages.length === 0) {
    return { ok: false, reason: "PRODUCT_IMAGE_OR_RIGHTS_MISSING" };
  }

  const rawTitle = String(input.title || "").replace(/\s+/g, " ").trim();
  const rawDesc = String(input.description ?? "").replace(/\s+/g, " ").trim();
  const rawBrand = String(input.brand ?? "").replace(/\s+/g, " ").trim();
  const rawSku = String(input.sku ?? "").replace(/\s+/g, " ").trim();

  if (
    !rawTitle ||
    hasMerchantKural32Secret(rawTitle) ||
    hasMerchantKural32Secret(rawDesc) ||
    hasMerchantKural32Secret(rawBrand) ||
    hasMerchantKural32Secret(rawSku)
  ) {
    return { ok: false, reason: "KURAL32_SECRET_DETECTED" };
  }

  const amountMicros = resolvePriceMicros(input.priceAmount, input.priceText);
  if (!amountMicros) {
    return { ok: false, reason: "PRODUCT_PRICE_MISSING" };
  }

  const storeCode = resolveCanonicalMerchantStoreCode(
    input.storeId,
    input.googleStoreCode,
  );
  const cleanTitle = rawTitle;
  const cleanDesc = rawDesc || cleanTitle;
  const cleanBrand = rawBrand || undefined;
  const gtin = normalizeGoogleGtin(input.barcode);
  const mpn = rawSku || undefined;
  const currencyCode = (input.currency || "TRY").trim().toUpperCase();
  const offerId = `${storeCode}-${input.productId.trim()}`.slice(0, 50);
  const productUrl = buildSiteUrl(
    `/v/${encodeURIComponent(input.storeSlug.trim())}/urun/${encodeURIComponent(input.productSlug.trim())}`,
  );
  const availability = resolveLocalAvailability(
    input.stockQuantity,
    input.stockStatus,
  );

  const productAttributes: Record<string, unknown> = {
    title: cleanTitle,
    description: cleanDesc,
    link: productUrl,
    imageLink: cleanImages[0],
    ...(cleanImages.length > 1
      ? { additionalImageLinks: cleanImages.slice(1, 10) }
      : {}),
    availability,
    condition: "NEW",
    price: {
      amountMicros,
      currencyCode,
    },
    ...(cleanBrand ? { brand: cleanBrand } : {}),
    ...(gtin ? { gtins: [gtin] } : {}),
    ...(mpn ? { mpn } : {}),
    ...(!gtin && !cleanBrand ? { identifierExists: false } : {}),
  };

  const productInputBody: Record<string, unknown> = {
    offerId,
    contentLanguage: "tr",
    feedLabel: "TR",
    productAttributes,
  };

  const localInventoryBody: Record<string, unknown> = {
    storeCode,
    localInventoryAttributes: {
      availability,
      price: {
        amountMicros,
        currencyCode,
      },
      ...(typeof input.stockQuantity === "number" &&
      Number.isInteger(input.stockQuantity) &&
      input.stockQuantity >= 0
        ? { quantity: String(input.stockQuantity) }
        : {}),
    },
  };

  return {
    ok: true,
    storeCode,
    offerId,
    contentLanguage: "tr",
    feedLabel: "TR",
    availability,
    productInputBody,
    localInventoryBody,
  };
}

export async function listGoogleMerchantAccountsV1(
  accessToken: string,
): Promise<{ ok: true; accounts: MerchantAccountSummary[] } | { ok: false; status: number }> {
  const token = accessToken.trim();
  if (!token) return { ok: false, status: 401 };
  try {
    const res = await fetch(
      "https://merchantapi.googleapis.com/accounts/v1/accounts?pageSize=20",
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      },
    );
    if (!res.ok) {
      return { ok: false, status: res.status };
    }
    const body = (await res.json()) as {
      accounts?: Array<{ name?: unknown; accountId?: unknown; accountName?: unknown }>;
    };
    const accounts: MerchantAccountSummary[] = [];
    for (const row of body.accounts ?? []) {
      const name = typeof row.name === "string" ? row.name.trim() : "";
      const accountId =
        typeof row.accountId === "string" && /^\d+$/.test(row.accountId.trim())
          ? row.accountId.trim()
          : name.replace(/^accounts\//, "");
      if (!/^\d+$/.test(accountId)) continue;
      accounts.push({
        accountId,
        name: name || `accounts/${accountId}`,
        accountName: typeof row.accountName === "string" ? row.accountName.trim() : "",
      });
    }
    return { ok: true, accounts };
  } catch {
    return { ok: false, status: 0 };
  }
}

export async function syncLocalProductToGoogleMerchantV1(
  credentials: MerchantMcaCredentials,
  input: MerchantLocalProductInput,
): Promise<MerchantLocalSyncOutcome> {
  const dataSource = credentials.dataSourceName.trim();
  const token = credentials.accessToken.trim();
  if (!dataSource || !token) {
    return { ok: false, reason: "INVALID_CREDENTIALS" };
  }

  let accountId = (credentials.merchantAccountId ?? "").trim().replace(/^accounts\//, "");
  if (!accountId) {
    const discovered = await listGoogleMerchantAccountsV1(token);
    if (!discovered.ok || discovered.accounts.length === 0) {
      return {
        ok: false,
        reason: "MERCHANT_ACCOUNT_LOOKUP_FAILED",
        status: discovered.ok ? 404 : discovered.status,
      };
    }
    accountId = discovered.accounts[0]!.accountId;
  }
  if (!/^\d+$/.test(accountId)) {
    return { ok: false, reason: "INVALID_CREDENTIALS" };
  }

  const built = buildMerchantApiV1Payloads(input);
  if (!built.ok) {
    return built;
  }

  let productRes: Response;
  try {
    productRes = await fetch(
      `https://merchantapi.googleapis.com/products/v1/accounts/${accountId}/productInputs:insert?dataSource=${encodeURIComponent(dataSource)}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(built.productInputBody),
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      },
    );
  } catch {
    return { ok: false, reason: "MERCHANT_PRODUCT_INSERT_FAILED", status: 0 };
  }

  if (!productRes.ok) {
    return {
      ok: false,
      reason: "MERCHANT_PRODUCT_INSERT_FAILED",
      status: productRes.status,
    };
  }

  const productKey = `${built.contentLanguage}~${built.feedLabel}~${built.offerId}`;
  const encodedProductId = encodeMerchantProductIdBase64Url(productKey);
  let invRes: Response;
  try {
    invRes = await fetch(
      `https://merchantapi.googleapis.com/inventories/v1/accounts/${accountId}/products/${encodedProductId}/localInventories:insert`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(built.localInventoryBody),
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      },
    );
  } catch {
    return { ok: false, reason: "MERCHANT_INVENTORY_INSERT_FAILED", status: 0 };
  }

  if (!invRes.ok) {
    return {
      ok: false,
      reason: "MERCHANT_INVENTORY_INSERT_FAILED",
      status: invRes.status,
    };
  }

  return {
    ok: true,
    storeCode: built.storeCode,
    offerId: built.offerId,
    availability: built.availability,
    productResourceName: `accounts/${accountId}/products/${productKey}`,
    encodedProductId,
  };
}

export async function syncPublishedProductsToMerchantFromEnv(args: {
  store: {
    id: string;
    slug: string;
    is_published?: boolean | null;
    is_demo?: boolean | null;
    google_store_code?: string | null;
  };
  products: ReadonlyArray<{
    id: string;
    slug?: string | null;
    name?: string | null;
    description?: string | null;
    brand?: string | null;
    barcode?: string | null;
    sku?: string | null;
    price_amount?: number | null;
    price_text?: string | null;
    currency?: string | null;
    image_urls?: unknown;
    stock_quantity?: number | null;
    stock_status?: string | null;
  }>;
}): Promise<{ attempted: number; synced: number }> {
  const accessToken = (process.env.GOOGLE_MERCHANT_ACCESS_TOKEN ?? "").trim();
  const dataSourceName = (process.env.GOOGLE_MERCHANT_DATA_SOURCE ?? "").trim();
  const merchantAccountId = (process.env.GOOGLE_MERCHANT_ACCOUNT_ID ?? "").trim();
  if (!accessToken || !dataSourceName) {
    return { attempted: 0, synced: 0 };
  }
  if (args.store.is_published !== true || args.store.is_demo === true) {
    return { attempted: 0, synced: 0 };
  }

  let attempted = 0;
  let synced = 0;
  for (const row of args.products) {
    const productSlug = String(row.slug ?? "").trim();
    const title = String(row.name ?? "").trim();
    if (!row.id || !productSlug || !title) continue;
    const imageUrls = Array.isArray(row.image_urls)
      ? row.image_urls.filter((u): u is string => typeof u === "string")
      : [];
    attempted += 1;
    const outcome = await syncLocalProductToGoogleMerchantV1(
      {
        merchantAccountId: merchantAccountId || undefined,
        dataSourceName,
        accessToken,
      },
      {
        storeId: args.store.id,
        googleStoreCode: args.store.google_store_code ?? null,
        storeSlug: args.store.slug,
        isStorePublished: true,
        isDemoStore: false,
        productId: row.id,
        productSlug,
        title,
        description: row.description ?? null,
        brand: row.brand ?? null,
        barcode: row.barcode ?? null,
        sku: row.sku ?? null,
        priceAmount: row.price_amount ?? null,
        priceText: row.price_text ?? undefined,
        currency: row.currency ?? "TRY",
        imageUrls,
        stockQuantity: row.stock_quantity ?? null,
        stockStatus: row.stock_status ?? null,
      },
    );
    if (outcome.ok) synced += 1;
  }
  return { attempted, synced };
}

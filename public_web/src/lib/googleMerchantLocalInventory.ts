import { createSign } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildSiteUrl } from "./siteUrl";
import { normalizeGoogleGtin, parseProductPriceAmount } from "./productStructuredData";

const CANONICAL_STORE_CODE_RE = /^VIXREX-[0-9A-F]{8}$/;
const MERCHANT_API_TIMEOUT_MS = 10_000;
const MERCHANT_OAUTH_SCOPE = "https://www.googleapis.com/auth/content";
const DEFAULT_GOOGLE_TOKEN_URI = "https://oauth2.googleapis.com/token";
const TOKEN_REFRESH_SAFETY_MS = 5 * 60 * 1_000;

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

export interface MerchantServiceAccountKey {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface MerchantProductRowLike {
  id: string;
  slug?: string | null;
  name?: string | null;
  description?: string | null;
  brand?: string | null;
  barcode?: string | null;
  sku?: string | null;
  external_product_id?: string | null;
  metadata?: unknown;
  fatura_kanit?: unknown;
  price_amount?: number | null;
  price_text?: string | null;
  currency?: string | null;
  image_urls?: unknown;
  stock_quantity?: number | null;
  stock_status?: string | null;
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
        | "PRODUCT_IMAGE_MISSING"
        | "PRODUCT_PRICE_MISSING"
        | "KURAL32_SECRET_DETECTED"
        | "INVALID_CREDENTIALS"
        | "MERCHANT_ACCOUNT_LOOKUP_FAILED"
        | "MERCHANT_PRODUCT_INSERT_FAILED"
        | "MERCHANT_INVENTORY_INSERT_FAILED";
      status?: number;
    };

let cachedOAuthToken: { cacheKey: string; accessToken: string; expiresAtMs: number } | null = null;
const cachedPrimaryDataSources = new Map<string, string>();
const registeredGcpAccounts = new Set<string>();

export function resetMerchantAuthCacheForTests(): void {
  cachedOAuthToken = null;
  cachedPrimaryDataSources.clear();
  registeredGcpAccounts.clear();
}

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

export function extractMerchantProductModelCode(row: {
  sku?: string | null;
  barcode?: string | null;
  external_product_id?: string | null;
  metadata?: unknown;
  fatura_kanit?: unknown;
}): string | null {
  const candidates: unknown[] = [row.sku, row.external_product_id];

  if (row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)) {
    const meta = row.metadata as Record<string, unknown>;
    candidates.push(meta.model, meta.mpn, meta.sku, meta.urunKodu);
    if (Array.isArray(meta.attributes)) {
      for (const attr of meta.attributes) {
        if (!attr || typeof attr !== "object") continue;
        const entry = attr as { key?: unknown; value?: unknown };
        const key = typeof entry.key === "string" ? entry.key.trim().toLowerCase() : "";
        if (key === "model" || key === "mpn" || key === "sku" || key === "product_code") {
          candidates.push(entry.value);
        }
      }
    }
  }

  if (row.fatura_kanit && typeof row.fatura_kanit === "object" && !Array.isArray(row.fatura_kanit)) {
    const kanit = row.fatura_kanit as Record<string, unknown>;
    candidates.push(kanit.model, kanit.urunKodu);
  }

  const normalizedGtin = normalizeGoogleGtin(row.barcode);
  for (const raw of candidates) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.replace(/\s+/g, " ").trim();
    if (!trimmed || trimmed.length > 70) continue;
    if (hasMerchantKural32Secret(trimmed)) continue;
    if (normalizedGtin && trimmed === normalizedGtin) continue;
    return trimmed;
  }
  return null;
}

export function parseMerchantServiceAccountJson(raw: string): MerchantServiceAccountKey | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const decoded = trimmed.startsWith("{")
      ? trimmed
      : Buffer.from(trimmed, "base64").toString("utf8");
    const parsed = JSON.parse(decoded) as Record<string, unknown>;
    const clientEmail = typeof parsed.client_email === "string" ? parsed.client_email.trim() : "";
    const privateKey =
      typeof parsed.private_key === "string"
        ? parsed.private_key.replace(/\\n/g, "\n").trim()
        : "";
    const tokenUri =
      typeof parsed.token_uri === "string" && /^https:\/\//i.test(parsed.token_uri.trim())
        ? parsed.token_uri.trim()
        : DEFAULT_GOOGLE_TOKEN_URI;
    if (!clientEmail || !privateKey.includes("PRIVATE KEY")) {
      return null;
    }
    return {
      client_email: clientEmail,
      private_key: privateKey,
      token_uri: tokenUri,
    };
  } catch {
    return null;
  }
}

export function hasGoogleMerchantCredentialsFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const saRaw = (
    env.GOOGLE_MERCHANT_SERVICE_ACCOUNT_JSON ??
    env.GOOGLE_SERVICE_ACCOUNT_JSON ??
    ""
  ).trim();
  if (saRaw && parseMerchantServiceAccountJson(saRaw)) {
    return true;
  }
  const refreshToken = (env.GOOGLE_MERCHANT_REFRESH_TOKEN ?? "").trim();
  const clientId = (env.GOOGLE_MERCHANT_CLIENT_ID ?? "").trim();
  const clientSecret = (env.GOOGLE_MERCHANT_CLIENT_SECRET ?? "").trim();
  if (refreshToken && clientId && clientSecret) {
    return true;
  }
  return Boolean((env.GOOGLE_MERCHANT_ACCESS_TOKEN ?? "").trim());
}

function buildServiceAccountJwtAssertion(
  sa: MerchantServiceAccountKey,
  nowSec = Math.floor(Date.now() / 1000),
): string {
  const tokenUri = sa.token_uri || DEFAULT_GOOGLE_TOKEN_URI;
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" }), "utf8").toString(
    "base64url",
  );
  const claimSet = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope: MERCHANT_OAUTH_SCOPE,
      aud: tokenUri,
      iat: nowSec,
      exp: nowSec + 3600,
    }),
    "utf8",
  ).toString("base64url");
  const unsigned = `${header}.${claimSet}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const signature = signer.sign(sa.private_key).toString("base64url");
  return `${unsigned}.${signature}`;
}

export async function resolveGoogleMerchantAccessTokenFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ accessToken: string; developerEmail?: string } | null> {
  const saRaw = (
    env.GOOGLE_MERCHANT_SERVICE_ACCOUNT_JSON ??
    env.GOOGLE_SERVICE_ACCOUNT_JSON ??
    ""
  ).trim();
  const sa = saRaw ? parseMerchantServiceAccountJson(saRaw) : null;
  if (sa) {
    const cacheKey = `sa:${sa.client_email}`;
    if (
      cachedOAuthToken &&
      cachedOAuthToken.cacheKey === cacheKey &&
      Date.now() + TOKEN_REFRESH_SAFETY_MS < cachedOAuthToken.expiresAtMs
    ) {
      return {
        accessToken: cachedOAuthToken.accessToken,
        developerEmail: (env.GOOGLE_MERCHANT_DEVELOPER_EMAIL ?? "").trim() || sa.client_email,
      };
    }
    try {
      const assertion = buildServiceAccountJwtAssertion(sa);
      const tokenUri = sa.token_uri || DEFAULT_GOOGLE_TOKEN_URI;
      const body = new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      });
      const res = await fetch(tokenUri, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
      const token = typeof data.access_token === "string" ? data.access_token.trim() : "";
      if (!token) return null;
      const ttlSec =
        typeof data.expires_in === "number" && Number.isFinite(data.expires_in) && data.expires_in > 60
          ? data.expires_in
          : 3600;
      cachedOAuthToken = {
        cacheKey,
        accessToken: token,
        expiresAtMs: Date.now() + ttlSec * 1000,
      };
      return {
        accessToken: token,
        developerEmail: (env.GOOGLE_MERCHANT_DEVELOPER_EMAIL ?? "").trim() || sa.client_email,
      };
    } catch {
      return null;
    }
  }

  const refreshToken = (env.GOOGLE_MERCHANT_REFRESH_TOKEN ?? "").trim();
  const clientId = (env.GOOGLE_MERCHANT_CLIENT_ID ?? "").trim();
  const clientSecret = (env.GOOGLE_MERCHANT_CLIENT_SECRET ?? "").trim();
  if (refreshToken && clientId && clientSecret) {
    const cacheKey = `rt:${clientId}:${refreshToken.slice(0, 12)}`;
    if (
      cachedOAuthToken &&
      cachedOAuthToken.cacheKey === cacheKey &&
      Date.now() + TOKEN_REFRESH_SAFETY_MS < cachedOAuthToken.expiresAtMs
    ) {
      return {
        accessToken: cachedOAuthToken.accessToken,
        developerEmail: (env.GOOGLE_MERCHANT_DEVELOPER_EMAIL ?? "").trim() || undefined,
      };
    }
    try {
      const body = new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
      });
      const res = await fetch(DEFAULT_GOOGLE_TOKEN_URI, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
      const token = typeof data.access_token === "string" ? data.access_token.trim() : "";
      if (!token) return null;
      const ttlSec =
        typeof data.expires_in === "number" && Number.isFinite(data.expires_in) && data.expires_in > 60
          ? data.expires_in
          : 3600;
      cachedOAuthToken = {
        cacheKey,
        accessToken: token,
        expiresAtMs: Date.now() + ttlSec * 1000,
      };
      return {
        accessToken: token,
        developerEmail: (env.GOOGLE_MERCHANT_DEVELOPER_EMAIL ?? "").trim() || undefined,
      };
    } catch {
      return null;
    }
  }

  const directToken = (env.GOOGLE_MERCHANT_ACCESS_TOKEN ?? "").trim();
  if (directToken) {
    return {
      accessToken: directToken,
      developerEmail: (env.GOOGLE_MERCHANT_DEVELOPER_EMAIL ?? "").trim() || undefined,
    };
  }
  return null;
}

export async function registerMerchantGcpDeveloperV1(args: {
  accessToken: string;
  merchantAccountId: string;
  developerEmail: string;
}): Promise<{ ok: boolean; status: number }> {
  const token = args.accessToken.trim();
  const accountId = args.merchantAccountId.trim().replace(/^accounts\//, "");
  const email = args.developerEmail.trim();
  if (!token || !/^\d+$/.test(accountId) || !email.includes("@")) {
    return { ok: false, status: 400 };
  }
  if (registeredGcpAccounts.has(accountId)) {
    return { ok: true, status: 200 };
  }
  try {
    const res = await fetch(
      `https://merchantapi.googleapis.com/accounts/v1/accounts/${accountId}/developerRegistration:registerGcp`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ developerEmail: email }),
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      },
    );
    if (res.ok || res.status === 409) {
      registeredGcpAccounts.add(accountId);
      return { ok: true, status: res.status };
    }
    return { ok: false, status: res.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

export async function ensureMerchantPrimaryDataSourceV1(args: {
  accessToken: string;
  merchantAccountId: string;
}): Promise<string | null> {
  const token = args.accessToken.trim();
  const accountId = args.merchantAccountId.trim().replace(/^accounts\//, "");
  if (!token || !/^\d+$/.test(accountId)) return null;

  const cached = cachedPrimaryDataSources.get(accountId);
  if (cached) return cached;

  try {
    const listRes = await fetch(
      `https://merchantapi.googleapis.com/datasources/v1/accounts/${accountId}/dataSources?pageSize=50`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      },
    );
    if (listRes.ok) {
      const body = (await listRes.json()) as {
        dataSources?: Array<{
          name?: unknown;
          primaryProductDataSource?: {
            contentLanguage?: unknown;
            feedLabel?: unknown;
          };
        }>;
      };
      for (const ds of body.dataSources ?? []) {
        const name = typeof ds.name === "string" ? ds.name.trim() : "";
        const primary = ds.primaryProductDataSource;
        if (
          name &&
          primary &&
          (primary.contentLanguage === "tr" || !primary.contentLanguage) &&
          (primary.feedLabel === "TR" || !primary.feedLabel)
        ) {
          cachedPrimaryDataSources.set(accountId, name);
          return name;
        }
      }
    }

    const createRes = await fetch(
      `https://merchantapi.googleapis.com/datasources/v1/accounts/${accountId}/dataSources`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          displayName: "Vixrex Yerel Magaza Rafi (TR)",
          primaryProductDataSource: {
            contentLanguage: "tr",
            feedLabel: "TR",
            countries: ["TR"],
          },
        }),
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      },
    );
    if (!createRes.ok) return null;
    const created = (await createRes.json()) as { name?: unknown };
    const createdName = typeof created.name === "string" ? created.name.trim() : "";
    if (!createdName) return null;
    cachedPrimaryDataSources.set(accountId, createdName);
    return createdName;
  } catch {
    return null;
  }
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
        | "PRODUCT_IMAGE_MISSING"
        | "PRODUCT_PRICE_MISSING"
        | "KURAL32_SECRET_DETECTED";
    } {
  if (!input.isStorePublished || input.isDemoStore || !input.storeSlug.trim()) {
    return { ok: false, reason: "STORE_NOT_ELIGIBLE" };
  }
  const cleanImages = input.imageUrls
    .map((u) => String(u || "").trim())
    .filter((u) => /^https:\/\//i.test(u));
  if (cleanImages.length === 0) {
    return { ok: false, reason: "PRODUCT_IMAGE_MISSING" };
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
  products: ReadonlyArray<MerchantProductRowLike>;
  env?: NodeJS.ProcessEnv;
}): Promise<{ attempted: number; synced: number }> {
  const env = args.env ?? process.env;
  if (args.store.is_published !== true || args.store.is_demo === true) {
    return { attempted: 0, synced: 0 };
  }
  if (!hasGoogleMerchantCredentialsFromEnv(env)) {
    return { attempted: 0, synced: 0 };
  }

  const resolvedAuth = await resolveGoogleMerchantAccessTokenFromEnv(env);
  if (!resolvedAuth?.accessToken) {
    return { attempted: 0, synced: 0 };
  }
  const accessToken = resolvedAuth.accessToken;

  let merchantAccountId = (env.GOOGLE_MERCHANT_ACCOUNT_ID ?? "").trim().replace(/^accounts\//, "");
  if (!merchantAccountId) {
    const discovered = await listGoogleMerchantAccountsV1(accessToken);
    if (!discovered.ok || discovered.accounts.length === 0) {
      return { attempted: 0, synced: 0 };
    }
    merchantAccountId = discovered.accounts[0]!.accountId;
  }
  if (!/^\d+$/.test(merchantAccountId)) {
    return { attempted: 0, synced: 0 };
  }

  if (resolvedAuth.developerEmail) {
    await registerMerchantGcpDeveloperV1({
      accessToken,
      merchantAccountId,
      developerEmail: resolvedAuth.developerEmail,
    });
  }

  const dataSourceName =
    (env.GOOGLE_MERCHANT_DATA_SOURCE ?? "").trim() ||
    (await ensureMerchantPrimaryDataSourceV1({ accessToken, merchantAccountId })) ||
    "";
  if (!dataSourceName) {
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
    const modelOrSku = extractMerchantProductModelCode(row);
    attempted += 1;
    const outcome = await syncLocalProductToGoogleMerchantV1(
      {
        merchantAccountId,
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
        sku: modelOrSku,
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

export async function syncStorePublishedCatalogToMerchant(
  admin: SupabaseClient,
  storeId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ attempted: number; synced: number }> {
  if (!storeId || !hasGoogleMerchantCredentialsFromEnv(env)) {
    return { attempted: 0, synced: 0 };
  }
  const [{ data: store }, { data: products }] = await Promise.all([
    admin
      .from("stores")
      .select("id, slug, is_published, is_demo, google_store_code")
      .eq("id", storeId)
      .maybeSingle(),
    admin
      .from("products")
      .select(
        "id, slug, name, description, brand, barcode, external_product_id, metadata, fatura_kanit, price_amount, price_text, currency, image_urls, stock_quantity, stock_status",
      )
      .eq("store_id", storeId)
      .eq("is_visible", true)
      .eq("is_active", true),
  ]);

  if (!store || !Array.isArray(products) || products.length === 0) {
    return { attempted: 0, synced: 0 };
  }

  return syncPublishedProductsToMerchantFromEnv({
    store: store as {
      id: string;
      slug: string;
      is_published?: boolean | null;
      is_demo?: boolean | null;
      google_store_code?: string | null;
    },
    products: products as MerchantProductRowLike[],
    env,
  });
}

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { JWT, UserRefreshClient, gaxios } from "google-auth-library";
import { buildSiteUrl } from "./siteUrl";
import { cozMagazaPaketDurumu, type MagazaPaketGirdisi } from "./magazaPaketDurumu";
import { normalizeProductMetadata, normalizeProductVariants } from "./productRichData";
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
  itemGroupId?: string | null;
  offerIdSuffix?: string | null;
  size?: string | null;
  color?: string | null;
  variantQueryId?: string | null;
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
  variants?: unknown;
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
const merchantAuthClients = new Map<string, JWT | UserRefreshClient>();
const MERCHANT_RETRY_MAKS = 2;
const MERCHANT_RETRY_TABAN_MS = 250;
const MERCHANT_RETRY_TAVAN_MS = 2_000;
let merchantRetryTabanMs = MERCHANT_RETRY_TABAN_MS;
let merchantRetryTavanMs = MERCHANT_RETRY_TAVAN_MS;

export function resetMerchantAuthCacheForTests(): void {
  cachedOAuthToken = null;
  cachedPrimaryDataSources.clear();
  registeredGcpAccounts.clear();
  merchantAuthClients.clear();
  merchantRetryTabanMs = MERCHANT_RETRY_TABAN_MS;
  merchantRetryTavanMs = MERCHANT_RETRY_TAVAN_MS;
}

export function setMerchantRetryDelaysForTests(tabanMs: number, tavanMs = tabanMs): void {
  merchantRetryTabanMs = Math.max(0, Math.trunc(tabanMs));
  merchantRetryTavanMs = Math.max(merchantRetryTabanMs, Math.trunc(tavanMs));
}

function hataMetni(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function merchantTransporter(): gaxios.Gaxios {
  return new gaxios.Gaxios({
    fetchImplementation: (...args: Parameters<typeof fetch>) => fetch(...args),
  });
}

function retryAfterBeklemeMs(res: Response): number | null {
  const ham = res.headers.get("retry-after")?.trim();
  if (!ham) return null;
  if (/^\d+$/.test(ham)) return Number(ham) * 1000;
  const zaman = Date.parse(ham);
  return Number.isFinite(zaman) ? Math.max(0, zaman - Date.now()) : null;
}

async function merchantFetch(
  url: string,
  init: RequestInit = {},
  timeoutMs = MERCHANT_API_TIMEOUT_MS,
): Promise<Response> {
  let deneme = 0;
  for (;;) {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    if ((res.status !== 429 && res.status !== 503) || deneme >= MERCHANT_RETRY_MAKS) {
      return res;
    }
    const bekleme = Math.min(
      merchantRetryTavanMs,
      retryAfterBeklemeMs(res) ?? merchantRetryTabanMs * 2 ** deneme,
    );
    deneme += 1;
    if (bekleme > 0) await new Promise((coz) => setTimeout(coz, bekleme));
  }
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

function tokenSonucunuCoz(credentials: {
  access_token?: string | null;
  expiry_date?: number | null;
}): { accessToken: string; expiresAtMs: number } | null {
  const accessToken =
    typeof credentials.access_token === "string" ? credentials.access_token.trim() : "";
  if (!accessToken) return null;
  const expiresAtMs =
    typeof credentials.expiry_date === "number" && Number.isFinite(credentials.expiry_date)
      ? credentials.expiry_date
      : Date.now() + 3600_000;
  return { accessToken, expiresAtMs };
}

async function servisHesabiJetonuAl(
  sa: MerchantServiceAccountKey,
): Promise<{ accessToken: string; expiresAtMs: number } | null> {
  const istemciAnahtari = `sa:${sa.client_email}`;
  try {
    let istemci = merchantAuthClients.get(istemciAnahtari);
    if (!(istemci instanceof JWT)) {
      istemci = new JWT({
        email: sa.client_email,
        key: sa.private_key,
        scopes: [MERCHANT_OAUTH_SCOPE],
        transporter: merchantTransporter(),
      });
      merchantAuthClients.set(istemciAnahtari, istemci);
    }
    return tokenSonucunuCoz(await istemci.authorize());
  } catch (err) {
    console.error(
      "[googleMerchantLocalInventory] servis hesabi jetonu alinamadi",
      hataMetni(err),
    );
    return null;
  }
}

async function yenilemeJetonuAl(
  clientId: string,
  clientSecret: string,
  refreshToken: string,
): Promise<{ accessToken: string; expiresAtMs: number } | null> {
  const istemciAnahtari = `rt:${clientId}:${refreshToken.slice(0, 12)}`;
  try {
    let istemci = merchantAuthClients.get(istemciAnahtari);
    if (!(istemci instanceof UserRefreshClient)) {
      istemci = new UserRefreshClient({
        clientId,
        clientSecret,
        refreshToken,
        transporter: merchantTransporter(),
      });
      merchantAuthClients.set(istemciAnahtari, istemci);
    }
    const { credentials } = await istemci.refreshAccessToken();
    return tokenSonucunuCoz(credentials);
  } catch (err) {
    console.error(
      "[googleMerchantLocalInventory] yenileme jetonu alinamadi",
      hataMetni(err),
    );
    return null;
  }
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
    const cozulen = await servisHesabiJetonuAl(sa);
    if (!cozulen) return null;
    cachedOAuthToken = {
      cacheKey,
      accessToken: cozulen.accessToken,
      expiresAtMs: cozulen.expiresAtMs,
    };
    return {
      accessToken: cozulen.accessToken,
      developerEmail: (env.GOOGLE_MERCHANT_DEVELOPER_EMAIL ?? "").trim() || sa.client_email,
    };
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
    const cozulen = await yenilemeJetonuAl(clientId, clientSecret, refreshToken);
    if (!cozulen) return null;
    cachedOAuthToken = {
      cacheKey,
      accessToken: cozulen.accessToken,
      expiresAtMs: cozulen.expiresAtMs,
    };
    return {
      accessToken: cozulen.accessToken,
      developerEmail: (env.GOOGLE_MERCHANT_DEVELOPER_EMAIL ?? "").trim() || undefined,
    };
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
    const res = await merchantFetch(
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
  } catch (err) {
    console.error(
      "[googleMerchantLocalInventory] Google Merchant istegi basarisiz",
      hataMetni(err),
    );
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
    const listRes = await merchantFetch(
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

    const createRes = await merchantFetch(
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
            destinations: [
              { destination: "FREE_LISTINGS", state: "ENABLED" },
              { destination: "FREE_LOCAL_LISTINGS", state: "ENABLED" },
            ],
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
  } catch (err) {
    console.error(
      "[googleMerchantLocalInventory] veri kaynagi hazirlanamadi",
      hataMetni(err),
    );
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

export function buildMerchantOfferId(
  storeCode: string,
  productId: string,
  offerIdSuffix?: string,
  variantQueryId?: string,
): string {
  if (!offerIdSuffix && !variantQueryId) {
    return `${storeCode}-${productId.trim()}`.slice(0, 50);
  }
  const cleanProduct = productId.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  const cleanSuffix = (offerIdSuffix || variantQueryId || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "");
  const direct = cleanSuffix
    ? `${storeCode}-${cleanProduct}-${cleanSuffix}`
    : `${storeCode}-${cleanProduct}`;
  if (direct.length <= 50) return direct;
  const compactProduct = cleanProduct.replace(/-/g, "").slice(0, 14) || "p";
  const hash8 = createHash("sha256")
    .update(`${productId}:${cleanSuffix}`)
    .digest("base64url")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 8);
  const prefix = `${storeCode}-${compactProduct}-`;
  const suffixMax = Math.max(0, 50 - prefix.length - hash8.length - 1);
  const shortSuffix = cleanSuffix.slice(0, suffixMax);
  return (shortSuffix ? `${prefix}${shortSuffix}-${hash8}` : `${prefix}${hash8}`).slice(0, 50);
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
  const rawSize = String(input.size ?? "").replace(/\s+/g, " ").trim();
  const rawColor = String(input.color ?? "").replace(/\s+/g, " ").trim();
  const rawItemGroupId = String(input.itemGroupId ?? "").replace(/\s+/g, " ").trim();
  const rawOfferIdSuffix = String(input.offerIdSuffix ?? "").replace(/\s+/g, " ").trim();
  const rawVariantQueryId = String(input.variantQueryId ?? "").replace(/\s+/g, " ").trim();

  if (
    !rawTitle ||
    hasMerchantKural32Secret(rawTitle) ||
    hasMerchantKural32Secret(rawDesc) ||
    hasMerchantKural32Secret(rawBrand) ||
    hasMerchantKural32Secret(rawSku) ||
    hasMerchantKural32Secret(rawSize) ||
    hasMerchantKural32Secret(rawColor)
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
  const offerId = buildMerchantOfferId(
    storeCode,
    input.productId,
    rawOfferIdSuffix || undefined,
    rawVariantQueryId || undefined,
  );
  const baseProductUrl = buildSiteUrl(
    `/v/${encodeURIComponent(input.storeSlug.trim())}/urun/${encodeURIComponent(input.productSlug.trim())}`,
  );
  const productUrl = rawVariantQueryId
    ? `${baseProductUrl}?variant=${encodeURIComponent(rawVariantQueryId)}`
    : baseProductUrl;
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
    ...(rawItemGroupId ? { itemGroupId: rawItemGroupId } : {}),
    ...(rawSize ? { sizes: [rawSize] } : {}),
    ...(rawColor ? { color: rawColor } : {}),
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
    const res = await merchantFetch(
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
  } catch (err) {
    console.error(
      "[googleMerchantLocalInventory] Google Merchant istegi basarisiz",
      hataMetni(err),
    );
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
    productRes = await merchantFetch(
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
  } catch (err) {
    console.error("[googleMerchantLocalInventory] urun gonderilemedi", hataMetni(err));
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
    invRes = await merchantFetch(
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
  } catch (err) {
    console.error("[googleMerchantLocalInventory] envanter gonderilemedi", hataMetni(err));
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

async function syncMerchantCatalogRows(args: {
  credentials: MerchantMcaCredentials;
  store: {
    id: string;
    slug: string;
    google_store_code?: string | null;
  };
  products: ReadonlyArray<MerchantProductRowLike>;
}): Promise<{ attempted: number; synced: number }> {
  let attempted = 0;
  let synced = 0;

  for (const row of args.products) {
    const productSlug = String(row.slug ?? "").trim();
    const title = String(row.name ?? "").trim();
    if (!row.id || !productSlug || !title) continue;
    const rowImages = Array.isArray(row.image_urls)
      ? row.image_urls.filter((u): u is string => typeof u === "string")
      : [];
    const modelOrSku = extractMerchantProductModelCode(row);
    const metadata = normalizeProductMetadata(row.metadata);
    const variants = normalizeProductVariants(row.variants, metadata.lunaInvoice);

    if (variants.length > 1) {
      for (const variant of variants) {
        const size = variant.options.size || variant.options.beden || null;
        const color = variant.options.color || variant.options.renk || null;
        const variantImages = Array.from(new Set([...(variant.imageUrls ?? []), ...rowImages]));
        attempted += 1;
        const outcome = await syncLocalProductToGoogleMerchantV1(args.credentials, {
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
          barcode: variant.barcode ?? row.barcode ?? null,
          sku: variant.sku ?? modelOrSku,
          priceAmount: variant.priceAmount ?? row.price_amount ?? null,
          priceText:
            variant.priceAmount != null ? undefined : (row.price_text ?? undefined),
          currency: row.currency ?? "TRY",
          imageUrls: variantImages,
          stockQuantity: variant.stockQuantity ?? null,
          stockStatus: variant.stockStatus ?? row.stock_status ?? null,
          itemGroupId: row.id,
          offerIdSuffix: variant.id,
          variantQueryId: variant.id,
          size,
          color,
        });
        if (outcome.ok) synced += 1;
      }
      continue;
    }

    attempted += 1;
    const outcome = await syncLocalProductToGoogleMerchantV1(args.credentials, {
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
      imageUrls: rowImages,
      stockQuantity: row.stock_quantity ?? null,
      stockStatus: row.stock_status ?? null,
    });
    if (outcome.ok) synced += 1;
  }

  return { attempted, synced };
}

async function resolveMerchantCredentialsFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): Promise<MerchantMcaCredentials | null> {
  if (!hasGoogleMerchantCredentialsFromEnv(env)) {
    return null;
  }

  const resolvedAuth = await resolveGoogleMerchantAccessTokenFromEnv(env);
  if (!resolvedAuth?.accessToken) {
    return null;
  }
  const accessToken = resolvedAuth.accessToken;

  let merchantAccountId = (env.GOOGLE_MERCHANT_ACCOUNT_ID ?? "").trim().replace(/^accounts\//, "");
  if (!merchantAccountId) {
    const discovered = await listGoogleMerchantAccountsV1(accessToken);
    if (!discovered.ok || discovered.accounts.length === 0) {
      return null;
    }
    merchantAccountId = discovered.accounts[0]!.accountId;
  }
  if (!/^\d+$/.test(merchantAccountId)) {
    return null;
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
    return null;
  }

  return {
    merchantAccountId,
    dataSourceName,
    accessToken,
  };
}

export async function deleteProductsFromGoogleMerchantFromEnv(args: {
  store: {
    id: string;
    google_store_code?: string | null;
  };
  products: ReadonlyArray<{
    id: string;
    variants?: unknown;
    metadata?: unknown;
  }>;
  env?: NodeJS.ProcessEnv;
}): Promise<{ skipped: boolean; attempted: number; deleted: number }> {
  const env = args.env ?? process.env;
  if (!args.store.id || args.products.length === 0) {
    return { skipped: true, attempted: 0, deleted: 0 };
  }
  const credentials = await resolveMerchantCredentialsFromEnv(env);
  if (!credentials?.merchantAccountId) {
    return { skipped: true, attempted: 0, deleted: 0 };
  }
  const storeCode = resolveCanonicalMerchantStoreCode(
    args.store.id,
    args.store.google_store_code,
  );
  const offerIds = new Set<string>();
  for (const row of args.products) {
    if (!row.id) continue;
    const metadata = normalizeProductMetadata(row.metadata);
    const variants = normalizeProductVariants(row.variants, metadata.lunaInvoice);
    if (variants.length > 1) {
      for (const variant of variants) {
        offerIds.add(buildMerchantOfferId(storeCode, row.id, variant.id, variant.id));
      }
    } else {
      offerIds.add(buildMerchantOfferId(storeCode, row.id));
    }
  }
  let attempted = 0;
  let deleted = 0;
  const accountId = credentials.merchantAccountId;
  const dataSourceParam = encodeURIComponent(credentials.dataSourceName);
  for (const offerId of offerIds) {
    attempted += 1;
    const encoded = encodeMerchantProductIdBase64Url(`tr~TR~${offerId}`);
    try {
      const res = await merchantFetch(
        `https://merchantapi.googleapis.com/products/v1/accounts/${accountId}/productInputs/${encoded}?dataSource=${dataSourceParam}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${credentials.accessToken}`,
          },
          signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
        },
      );
      if (res.ok || res.status === 404) {
        deleted += 1;
      }
    } catch (err) {
      console.error("[googleMerchantLocalInventory] urun silinemedi", hataMetni(err));
    }
  }
  return { skipped: false, attempted, deleted };
}

export type MerchantCatalogSyncStatus =
  | "yapilandirilmamis"
  | "gonderilecek_urun_yok"
  | "incelemede_bekliyor"
  | "kismi_hata"
  | "hata";

export interface MerchantCatalogSyncOutcome {
  attempted: number;
  synced: number;
  failed: number;
  status: MerchantCatalogSyncStatus;
}

function hesapKimligiTemizle(raw?: string | null): string | null {
  const temiz = String(raw ?? "").trim().replace(/^accounts\//, "");
  return /^\d{4,24}$/.test(temiz) ? temiz : null;
}

export function summarizeMerchantCatalogSync(outcome: {
  attempted: number;
  synced: number;
}): MerchantCatalogSyncOutcome {
  const attempted = Math.max(0, Math.trunc(outcome.attempted));
  const synced = Math.max(0, Math.min(attempted, Math.trunc(outcome.synced)));
  const failed = Math.max(0, attempted - synced);
  if (attempted <= 0) {
    return { attempted: 0, synced: 0, failed: 0, status: "gonderilecek_urun_yok" };
  }
  if (synced <= 0) {
    return { attempted, synced: 0, failed, status: "hata" };
  }
  if (failed > 0) {
    return { attempted, synced, failed, status: "kismi_hata" };
  }
  return { attempted, synced, failed: 0, status: "incelemede_bekliyor" };
}

export async function syncPublishedProductsToMerchantFromEnv(args: {
  store: {
    id: string;
    slug: string;
    is_published?: boolean | null;
    is_demo?: boolean | null;
    google_store_code?: string | null;
    google_merchant_account_id?: string | null;
    created_at?: string | null;
    trial_started_at?: string | null;
    premium_expires_at?: string | null;
    plan_tier?: string | null;
  };
  products: ReadonlyArray<MerchantProductRowLike>;
  env?: NodeJS.ProcessEnv;
}): Promise<{ attempted: number; synced: number }> {
  const env = args.env ?? process.env;
  if (args.store.is_published !== true || args.store.is_demo === true) {
    return { attempted: 0, synced: 0 };
  }
  const paketTanimliMi =
    args.store.plan_tier !== undefined ||
    args.store.premium_expires_at !== undefined ||
    args.store.trial_started_at !== undefined ||
    args.store.created_at !== undefined;
  if (paketTanimliMi && !cozMagazaPaketDurumu(args.store).kotalar.googleMerchant) {
    return { attempted: 0, synced: 0 };
  }
  let credentials = await resolveMerchantCredentialsFromEnv(env);
  if (!credentials) {
    return { attempted: 0, synced: 0 };
  }

  const magazaHesapId = hesapKimligiTemizle(args.store.google_merchant_account_id);
  if (magazaHesapId && magazaHesapId !== credentials.merchantAccountId) {
    const magazaVeriKaynagi = await ensureMerchantPrimaryDataSourceV1({
      accessToken: credentials.accessToken,
      merchantAccountId: magazaHesapId,
    });
    if (magazaVeriKaynagi) {
      credentials = {
        merchantAccountId: magazaHesapId,
        dataSourceName: magazaVeriKaynagi,
        accessToken: credentials.accessToken,
      };
    }
  }

  return syncMerchantCatalogRows({
    credentials,
    store: args.store,
    products: args.products,
  });
}

export async function syncStorePublishedCatalogToMerchant(
  admin: SupabaseClient,
  storeId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ attempted: number; synced: number }> {
  if (!storeId || !hasGoogleMerchantCredentialsFromEnv(env)) {
    return { attempted: 0, synced: 0 };
  }
  const magazaOku = async () => {
    const genis = await admin
      .from("stores")
      .select(
        "id, slug, is_published, is_demo, google_store_code, google_merchant_account_id, created_at, trial_started_at, premium_expires_at, plan_tier",
      )
      .eq("id", storeId)
      .maybeSingle();
    if (!genis.error) return genis;
    return admin
      .from("stores")
      .select(
        "id, slug, is_published, is_demo, google_store_code, created_at, trial_started_at, premium_expires_at, plan_tier",
      )
      .eq("id", storeId)
      .maybeSingle();
  };
  const [{ data: store }, { data: products }] = await Promise.all([
    magazaOku(),
    admin
      .from("products")
      .select(
        "id, slug, name, description, brand, barcode, external_product_id, metadata, fatura_kanit, price_amount, price_text, currency, image_urls, stock_quantity, stock_status, variants",
      )
      .eq("store_id", storeId)
      .eq("is_visible", true)
      .eq("is_active", true),
  ]);

  if (!store || !Array.isArray(products) || products.length === 0) {
    return { attempted: 0, synced: 0 };
  }

  const storeKaydi = store as {
    id: string;
    slug: string;
    is_published?: boolean | null;
    is_demo?: boolean | null;
    google_store_code?: string | null;
    google_merchant_account_id?: string | null;
    created_at?: string | null;
    trial_started_at?: string | null;
    premium_expires_at?: string | null;
    plan_tier?: string | null;
  };
  const paketBelirliMi =
    storeKaydi.premium_expires_at !== undefined ||
    storeKaydi.trial_started_at !== undefined ||
    storeKaydi.plan_tier !== undefined;
  if (paketBelirliMi && !cozMagazaPaketDurumu(storeKaydi).kotalar.googleMerchant) {
    return { attempted: 0, synced: 0 };
  }

  return syncPublishedProductsToMerchantFromEnv({
    store: storeKaydi,
    products: products as MerchantProductRowLike[],
    env,
  });
}


export interface MerchantOneClickOnboardingResult {
  ok: boolean;
  mode: "user_oauth" | "mca_subaccount" | "mca_direct" | "skipped";
  merchantAccountId: string | null;
  dataSourceName: string | null;
  enabledPrograms: string[];
  gbpLinked: boolean;
  omnichannelConfigured: boolean;
  attempted: number;
  synced: number;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function sanitizeMerchantAccountName(
  rawName?: string | null,
  fallbackSlug?: string | null,
): string {
  const cleaned = String(rawName ?? "")
    .replace(/[\u0000-\u001F\u007F<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const slugFallback = String(fallbackSlug ?? "")
    .replace(/[\u0000-\u001F\u007F<>]/g, " ")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const candidate =
    cleaned && !hasMerchantKural32Secret(cleaned)
      ? cleaned
      : slugFallback && !hasMerchantKural32Secret(slugFallback)
        ? slugFallback
        : "Vixrex Magaza";
  return candidate.slice(0, 80).trim() || "Vixrex Magaza";
}

export async function listGoogleMerchantSubaccountsV1(
  accessToken: string,
  providerAccountId: string,
): Promise<{ ok: true; accounts: MerchantAccountSummary[] } | { ok: false; status: number }> {
  const token = accessToken.trim();
  const cleanProvider = providerAccountId.trim().replace(/^accounts\//, "");
  if (!token || !/^\d+$/.test(cleanProvider)) {
    return { ok: false, status: 400 };
  }
  try {
    const res = await merchantFetch(
      `https://merchantapi.googleapis.com/accounts/v1/accounts/${cleanProvider}:listSubaccounts?pageSize=250`,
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
  } catch (err) {
    console.error(
      "[googleMerchantLocalInventory] Google Merchant istegi basarisiz",
      hataMetni(err),
    );
    return { ok: false, status: 0 };
  }
}

export async function createAndConfigureMerchantSubaccountV1(args: {
  accessToken: string;
  providerAccountId: string;
  accountName: string;
  storeCode: string;
  ownerEmail?: string | null;
}): Promise<{ ok: true; account: MerchantAccountSummary } | { ok: false; status: number }> {
  const token = args.accessToken.trim();
  const cleanProvider = args.providerAccountId.trim().replace(/^(?:accounts|providers)\//, "");
  if (!token || !/^\d+$/.test(cleanProvider)) {
    return { ok: false, status: 400 };
  }
  const safeName = sanitizeMerchantAccountName(args.accountName);
  const cleanEmail = String(args.ownerEmail ?? "").trim().toLowerCase();
  const validEmail = SIMPLE_EMAIL_RE.test(cleanEmail) ? cleanEmail : "";

  const requestBody: Record<string, unknown> = {
    account: {
      accountName: safeName,
      adultContent: false,
      timeZone: { id: "Europe/Istanbul" },
      languageCode: "tr",
    },
    service: [
      {
        provider: `providers/${cleanProvider}`,
        accountAggregation: {},
        externalAccountId: args.storeCode,
      },
    ],
    ...(validEmail
      ? {
          user: [
            {
              userId: validEmail,
              user: { accessRights: ["ADMIN"] },
              verificationMailSettings: {
                verificationMailMode: "SUPPRESS_VERIFICATION_MAIL",
              },
            },
          ],
        }
      : {}),
  };

  try {
    const res = await merchantFetch(
      "https://merchantapi.googleapis.com/accounts/v1/accounts:createAndConfigure",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      },
    );
    if (!res.ok) {
      return { ok: false, status: res.status };
    }
    const created = (await res.json()) as {
      name?: unknown;
      accountId?: unknown;
      accountName?: unknown;
    };
    const name = typeof created.name === "string" ? created.name.trim() : "";
    const accountId =
      typeof created.accountId === "string" && /^\d+$/.test(created.accountId.trim())
        ? created.accountId.trim()
        : name.replace(/^accounts\//, "");
    if (!/^\d+$/.test(accountId)) {
      return { ok: false, status: 502 };
    }
    return {
      ok: true,
      account: {
        accountId,
        name: name || `accounts/${accountId}`,
        accountName:
          typeof created.accountName === "string" && created.accountName.trim()
            ? created.accountName.trim()
            : safeName,
      },
    };
  } catch (err) {
    console.error(
      "[googleMerchantLocalInventory] Google Merchant istegi basarisiz",
      hataMetni(err),
    );
    return { ok: false, status: 0 };
  }
}

export async function enableMerchantFreeProgramsV1(args: {
  accessToken: string;
  merchantAccountId: string;
}): Promise<{ enabledPrograms: string[] }> {
  const token = args.accessToken.trim();
  const cleanId = args.merchantAccountId.trim().replace(/^accounts\//, "");
  if (!token || !/^\d+$/.test(cleanId)) {
    return { enabledPrograms: [] };
  }
  const enabled = new Set<string>();
  const toEnable = new Set<string>();
  let sawFreeListings = false;

  try {
    const listRes = await merchantFetch(
      `https://merchantapi.googleapis.com/accounts/v1/accounts/${cleanId}/programs`,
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
        programs?: Array<{ name?: unknown; state?: unknown }>;
      };
      for (const prog of body.programs ?? []) {
        const rawName = typeof prog.name === "string" ? prog.name.trim() : "";
        const slug = rawName.split("/programs/")[1]?.trim() ?? "";
        if (!slug || !/^[a-z0-9-]+$/i.test(slug)) continue;
        const state = typeof prog.state === "string" ? prog.state.trim().toUpperCase() : "";
        const isFreeProgram = slug === "free-listings" || slug.startsWith("free-");
        if (!isFreeProgram) continue;
        if (slug === "free-listings") sawFreeListings = true;
        if (state === "ENABLED") {
          enabled.add(slug);
        } else if (state === "ELIGIBLE" || !state || state === "STATE_UNSPECIFIED") {
          toEnable.add(slug);
        }
      }
    }
  } catch (err) {
    console.error("[googleMerchantLocalInventory] program listesi alinamadi", hataMetni(err));
  }

  if (!sawFreeListings && !enabled.has("free-listings")) {
    toEnable.add("free-listings");
  }

  for (const slug of toEnable) {
    try {
      const enableRes = await merchantFetch(
        `https://merchantapi.googleapis.com/accounts/v1/accounts/${cleanId}/programs/${slug}:enable`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: "{}",
          signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
        },
      );
      if (enableRes.ok) {
        enabled.add(slug);
      }
    } catch (err) {
      console.error("[googleMerchantLocalInventory] program etkinlestirilemedi", hataMetni(err));
    }
  }

  return { enabledPrograms: Array.from(enabled) };
}

export async function ensureMerchantGbpAndOmnichannelV1(args: {
  accessToken: string;
  merchantAccountId: string;
  gbpEmail?: string | null;
}): Promise<{ gbpLinked: boolean; omnichannelConfigured: boolean }> {
  const token = args.accessToken.trim();
  const cleanId = args.merchantAccountId.trim().replace(/^accounts\//, "");
  if (!token || !/^\d+$/.test(cleanId)) {
    return { gbpLinked: false, omnichannelConfigured: false };
  }

  let gbpLinked = false;
  const cleanEmail = String(args.gbpEmail ?? "").trim().toLowerCase();
  if (SIMPLE_EMAIL_RE.test(cleanEmail)) {
    try {
      const gbpListRes = await merchantFetch(
        `https://merchantapi.googleapis.com/accounts/v1/accounts/${cleanId}/gbpAccounts`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
        },
      );
      if (gbpListRes.ok) {
        const gbpBody = (await gbpListRes.json()) as {
          gbpAccounts?: Array<{ gbpEmail?: unknown; gbpAccountId?: unknown; name?: unknown }>;
        };
        gbpLinked = (gbpBody.gbpAccounts ?? []).some((item) => {
          const email = typeof item.gbpEmail === "string" ? item.gbpEmail.trim().toLowerCase() : "";
          return email === cleanEmail || Boolean(item.name);
        });
      }
    } catch (err) {
      console.error("[googleMerchantLocalInventory] GBP hesaplari okunamadi", hataMetni(err));
    }

    if (!gbpLinked) {
      try {
        const linkRes = await merchantFetch(
          `https://merchantapi.googleapis.com/accounts/v1/accounts/${cleanId}/gbpAccounts:linkGbpAccount`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ gbpEmail: cleanEmail }),
            signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
          },
        );
        if (linkRes.ok || linkRes.status === 409) {
          gbpLinked = true;
        }
      } catch (err) {
        console.error("[googleMerchantLocalInventory] GBP hesabi baglanamadi", hataMetni(err));
      }
    }
  }

  let omnichannelConfigured = false;
  try {
    const omniListRes = await merchantFetch(
      `https://merchantapi.googleapis.com/accounts/v1/accounts/${cleanId}/omnichannelSettings?pageSize=50`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      },
    );
    if (omniListRes.ok) {
      const omniBody = (await omniListRes.json()) as {
        omnichannelSettings?: Array<{ regionCode?: unknown }>;
      };
      omnichannelConfigured = (omniBody.omnichannelSettings ?? []).some(
        (row) => typeof row.regionCode === "string" && row.regionCode.trim().toUpperCase() === "TR",
      );
    }
  } catch (err) {
    console.error("[googleMerchantLocalInventory] omnichannel ayarlari okunamadi", hataMetni(err));
  }

  if (!omnichannelConfigured) {
    try {
      const omniCreateRes = await merchantFetch(
        `https://merchantapi.googleapis.com/accounts/v1/accounts/${cleanId}/omnichannelSettings`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            regionCode: "TR",
            lsfType: "GHLSF",
            inStock: {},
          }),
          signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
        },
      );
      if (omniCreateRes.ok || omniCreateRes.status === 409) {
        omnichannelConfigured = true;
      }
    } catch (err) {
      console.error("[googleMerchantLocalInventory] omnichannel ayari yazilamadi", hataMetni(err));
    }
  }

  return { gbpLinked, omnichannelConfigured };
}

function paketAlanlariTanimliMi(magaza: MagazaPaketGirdisi): boolean {
  return (
    magaza.created_at !== undefined ||
    magaza.trial_started_at !== undefined ||
    magaza.premium_expires_at !== undefined ||
    magaza.plan_tier !== undefined
  );
}

function paketAlanlariniEsle(satir: Record<string, unknown>): MagazaPaketGirdisi {
  const paket: MagazaPaketGirdisi = {};
  if (satir.created_at !== undefined) {
    paket.created_at = typeof satir.created_at === "string" ? satir.created_at : null;
  }
  if (satir.trial_started_at !== undefined) {
    paket.trial_started_at =
      typeof satir.trial_started_at === "string" ? satir.trial_started_at : null;
  }
  if (satir.premium_expires_at !== undefined) {
    paket.premium_expires_at =
      typeof satir.premium_expires_at === "string" ? satir.premium_expires_at : null;
  }
  if (satir.plan_tier !== undefined) {
    paket.plan_tier = typeof satir.plan_tier === "string" ? satir.plan_tier : null;
  }
  return paket;
}

async function magazaPaketAlanlariniOku(
  admin: SupabaseClient | null | undefined,
  storeId: string,
): Promise<MagazaPaketGirdisi | null> {
  if (!admin || !storeId) return null;
  const sorgula = async (kolonlar: string): Promise<MagazaPaketGirdisi | null> => {
    try {
      const { data, error } = await admin
        .from("stores")
        .select(kolonlar)
        .eq("id", storeId)
        .maybeSingle();
      if (error || !data || typeof data !== "object") return null;
      return paketAlanlariniEsle(data as Record<string, unknown>);
    } catch {
      return null;
    }
  };
  const tamPaket = await sorgula("created_at, trial_started_at, premium_expires_at, plan_tier");
  if (tamPaket && paketAlanlariTanimliMi(tamPaket)) return tamPaket;
  return sorgula("created_at, premium_expires_at");
}

export async function onboardAndSyncMerchantOnGoogleConnect(args: {
  admin?: SupabaseClient | null;
  store: {
    id: string;
    slug: string;
    name?: string | null;
    is_published?: boolean | null;
    is_demo?: boolean | null;
    google_store_code?: string | null;
    created_at?: string | null;
    trial_started_at?: string | null;
    premium_expires_at?: string | null;
    plan_tier?: string | null;
  };
  providerToken?: string | null;
  userEmail?: string | null;
  products?: ReadonlyArray<MerchantProductRowLike>;
  env?: NodeJS.ProcessEnv;
}): Promise<MerchantOneClickOnboardingResult> {
  const env = args.env ?? process.env;
  const skipped: MerchantOneClickOnboardingResult = {
    ok: false,
    mode: "skipped",
    merchantAccountId: null,
    dataSourceName: null,
    enabledPrograms: [],
    gbpLinked: false,
    omnichannelConfigured: false,
    attempted: 0,
    synced: 0,
  };

  if (!args.store.id || !args.store.slug || args.store.is_demo === true) {
    return skipped;
  }

  const storeCode = resolveCanonicalMerchantStoreCode(
    args.store.id,
    args.store.google_store_code,
  );
  let activeToken = "";
  let merchantAccountId = "";
  let developerEmail: string | undefined;
  let mode: MerchantOneClickOnboardingResult["mode"] = "skipped";

  const userToken = String(args.providerToken ?? "").trim();
  if (userToken) {
    const userAccounts = await listGoogleMerchantAccountsV1(userToken);
    if (userAccounts.ok && userAccounts.accounts.length > 0) {
      const matchedUserAcc =
        userAccounts.accounts.find((a) => a.accountName.includes(storeCode)) ??
        userAccounts.accounts[0]!;
      activeToken = userToken;
      merchantAccountId = matchedUserAcc.accountId;
      mode = "user_oauth";
    }
  }

  if (!merchantAccountId && hasGoogleMerchantCredentialsFromEnv(env)) {
    const mcaAuth = await resolveGoogleMerchantAccessTokenFromEnv(env);
    if (mcaAuth?.accessToken) {
      activeToken = mcaAuth.accessToken;
      developerEmail = mcaAuth.developerEmail;
      const configuredMcaId = (
        env.GOOGLE_MERCHANT_MCA_ID ??
        env.GOOGLE_MERCHANT_ACCOUNT_ID ??
        ""
      )
        .trim()
        .replace(/^accounts\//, "");

      let rootAccountId = configuredMcaId;
      if (!rootAccountId) {
        const discovered = await listGoogleMerchantAccountsV1(activeToken);
        if (discovered.ok && discovered.accounts.length > 0) {
          rootAccountId = discovered.accounts[0]!.accountId;
        }
      }

      if (/^\d+$/.test(rootAccountId)) {
        const subRes = await listGoogleMerchantSubaccountsV1(activeToken, rootAccountId);
        if (subRes.ok) {
          const existingSub = subRes.accounts.find((acc) =>
            acc.accountName.toUpperCase().includes(storeCode.toUpperCase()),
          );
          if (existingSub) {
            merchantAccountId = existingSub.accountId;
            mode = "mca_subaccount";
          } else {
            const subLabel = `${sanitizeMerchantAccountName(args.store.name, args.store.slug)} [${storeCode}]`.slice(
              0,
              100,
            );
            const createdSub = await createAndConfigureMerchantSubaccountV1({
              accessToken: activeToken,
              providerAccountId: rootAccountId,
              accountName: subLabel,
              storeCode,
              ownerEmail: args.userEmail ?? null,
            });
            if (createdSub.ok) {
              merchantAccountId = createdSub.account.accountId;
              mode = "mca_subaccount";
            }
          }
        }
        if (!merchantAccountId) {
          merchantAccountId = rootAccountId;
          mode = "mca_direct";
        }
      }
    }
  }

  if (!activeToken || !/^\d+$/.test(merchantAccountId)) {
    return skipped;
  }

  if (developerEmail) {
    await registerMerchantGcpDeveloperV1({
      accessToken: activeToken,
      merchantAccountId,
      developerEmail,
    });
  }

  const [{ enabledPrograms }, { gbpLinked, omnichannelConfigured }, resolvedDataSource] =
    await Promise.all([
      enableMerchantFreeProgramsV1({
        accessToken: activeToken,
        merchantAccountId,
      }),
      ensureMerchantGbpAndOmnichannelV1({
        accessToken: activeToken,
        merchantAccountId,
        gbpEmail: args.userEmail ?? null,
      }),
      ensureMerchantPrimaryDataSourceV1({
        accessToken: activeToken,
        merchantAccountId,
      }),
    ]);

  const configuredEnvDs =
    mode === "mca_direct" ? (env.GOOGLE_MERCHANT_DATA_SOURCE ?? "").trim() : "";
  const dataSourceName = configuredEnvDs || resolvedDataSource || null;

  let attempted = 0;
  let synced = 0;
  const paketGirdisi = paketAlanlariTanimliMi(args.store)
    ? args.store
    : await magazaPaketAlanlariniOku(args.admin, args.store.id);
  const merchantSenkronuAcik =
    paketGirdisi === null ||
    !paketAlanlariTanimliMi(paketGirdisi) ||
    cozMagazaPaketDurumu(paketGirdisi).kotalar.googleMerchant;
  if (merchantSenkronuAcik && args.store.is_published === true && dataSourceName) {
    let catalogRows: ReadonlyArray<MerchantProductRowLike> = args.products ?? [];
    if (!args.products && args.admin) {
      const { data: rows } = await args.admin
        .from("products")
        .select(
          "id, slug, name, description, brand, barcode, external_product_id, metadata, fatura_kanit, price_amount, price_text, currency, image_urls, stock_quantity, stock_status, variants",
        )
        .eq("store_id", args.store.id)
        .eq("is_visible", true)
        .eq("is_active", true);
      if (Array.isArray(rows)) {
        catalogRows = rows as MerchantProductRowLike[];
      }
    }

    const syncedResult = await syncMerchantCatalogRows({
      credentials: {
        merchantAccountId,
        dataSourceName,
        accessToken: activeToken,
      },
      store: {
        id: args.store.id,
        slug: args.store.slug,
        google_store_code: storeCode,
      },
      products: catalogRows,
    });
    attempted = syncedResult.attempted;
    synced = syncedResult.synced;
  }

  if (
    args.admin &&
    (mode === "user_oauth" || mode === "mca_subaccount") &&
    /^\d{4,24}$/.test(merchantAccountId)
  ) {
    try {
      const { error: kayitHatasi } = await args.admin
        .from("stores")
        .update({ google_merchant_account_id: merchantAccountId })
        .eq("id", args.store.id);
      if (kayitHatasi) {
        console.warn(
          "[googleMerchantLocalInventory] magaza merchant hesap kimligi kaydedilemedi:",
          hataMetni(kayitHatasi.message),
        );
      }
    } catch (err) {
      console.warn(
        "[googleMerchantLocalInventory] magaza merchant hesap kimligi yazma istisnasi:",
        hataMetni(err),
      );
    }
  }

  return {
    ok: Boolean(dataSourceName) || enabledPrograms.length > 0,
    mode,
    merchantAccountId,
    dataSourceName,
    enabledPrograms,
    gbpLinked,
    omnichannelConfigured,
    attempted,
    synced,
  };
}

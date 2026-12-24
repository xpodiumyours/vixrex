import type { SupabaseClient } from "@supabase/supabase-js";
import { buildSiteUrl } from "./siteUrl";
import {
  hasMerchantKural32Secret,
  resolveCanonicalMerchantStoreCode,
  resolveGoogleMerchantAccessTokenFromEnv,
} from "./googleMerchantLocalInventory";
import { normalizeProductMetadata, normalizeProductVariants } from "./productRichData";
import { normalizeGoogleGtin, parseProductPriceAmount } from "./productStructuredData";

export const MERCHANT_LFP_BASE_URL = "https://merchantapi.googleapis.com/lfp/v1";
export const MERCHANT_LFP_TIMEOUT_MS = 10_000;

const LFP_ACCOUNT_ID_RE = /^[0-9]{4,24}$/;
const LFP_RETRY_MAKS = 2;
const LFP_RETRY_TABAN_MS = 250;
const LFP_RETRY_TAVAN_MS = 2_000;

let lfpRetryTabanMs = LFP_RETRY_TABAN_MS;
let lfpRetryTavanMs = LFP_RETRY_TAVAN_MS;

export function setLfpRetryDelaysForTests(tabanMs: number, tavanMs = tabanMs): void {
  lfpRetryTabanMs = Math.max(0, Math.trunc(tabanMs));
  lfpRetryTavanMs = Math.max(lfpRetryTabanMs, Math.trunc(tavanMs));
}

export interface LfpStoreSyncInput {
  partnerAccountId: string;
  targetAccountId: string;
  storeId: string;
  googleStoreCode?: string | null;
  storeSlug: string;
  storeName: string;
  storeAddress: string;
  phoneNumber?: string | null;
  googlePlaceId?: string | null;
}

export interface LfpInventorySyncInput {
  partnerAccountId: string;
  targetAccountId: string;
  storeCode: string;
  offerId: string;
  priceAmount: number;
  currencyCode?: string;
  availability: "in stock" | "out of stock";
  quantity?: number | null;
  collectionTime?: string;
  gtin?: string | null;
  pickupMethod?: "buy" | "reserve" | "ship to store" | "not supported";
  pickupSla?: "same day" | "next day";
  feedLabel?: string;
}

export interface LfpMerchantStateSummary {
  name: string;
  linkedGbps: number;
  storeStates: Array<{
    storeCode: string;
    matchingState: string;
  }>;
}

export type LfpOperationResult<T = Record<string, unknown>> =
  | { ok: true; status: number; data: T }
  | {
      ok: false;
      reason:
        | "INVALID_ACCOUNT_ID"
        | "INVALID_INPUT"
        | "KURAL32_SECRET_DETECTED"
        | "MISSING_CREDENTIALS"
        | "HTTP_ERROR"
        | "NETWORK_ERROR";
      status?: number;
    };

function hataMetni(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function temizHesapId(deger: string | null | undefined): string | null {
  const temiz = String(deger ?? "").trim().replace(/^accounts\//i, "");
  return LFP_ACCOUNT_ID_RE.test(temiz) ? temiz : null;
}

function retryAfterMs(res: Response): number | null {
  const ham = res.headers.get("retry-after")?.trim();
  if (!ham) return null;
  if (/^\d+$/.test(ham)) return Number(ham) * 1000;
  const zaman = Date.parse(ham);
  return Number.isFinite(zaman) ? Math.max(0, zaman - Date.now()) : null;
}

async function lfpFetch(url: string, init: RequestInit): Promise<Response> {
  let deneme = 0;
  for (;;) {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(MERCHANT_LFP_TIMEOUT_MS),
    });
    if ((res.status !== 429 && res.status !== 503) || deneme >= LFP_RETRY_MAKS) {
      return res;
    }
    const bekleme = Math.min(
      lfpRetryTavanMs,
      retryAfterMs(res) ?? lfpRetryTabanMs * 2 ** deneme,
    );
    deneme += 1;
    if (bekleme > 0) await new Promise((coz) => setTimeout(coz, bekleme));
  }
}

function normalizeE164TrPhone(raw: string | null | undefined): string | undefined {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return undefined;
  if (digits.length === 12 && digits.startsWith("90")) return `+${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+9${digits}`;
  if (digits.length === 10 && digits.startsWith("5")) return `+90${digits}`;
  return undefined;
}

export function buildLfpStorePayload(input: LfpStoreSyncInput): LfpOperationResult<{
  storeCode: string;
  body: Record<string, unknown>;
}> {
  const partnerId = temizHesapId(input.partnerAccountId);
  const targetId = temizHesapId(input.targetAccountId);
  if (!partnerId || !targetId) {
    return { ok: false, reason: "INVALID_ACCOUNT_ID" };
  }
  const storeName = String(input.storeName || "").trim();
  const storeAddress = String(input.storeAddress || "").trim();
  const storeSlug = String(input.storeSlug || "").trim();
  if (!storeName || !storeAddress || !storeSlug) {
    return { ok: false, reason: "INVALID_INPUT" };
  }
  if (hasMerchantKural32Secret(storeName) || hasMerchantKural32Secret(storeAddress)) {
    return { ok: false, reason: "KURAL32_SECRET_DETECTED" };
  }
  const storeCode = resolveCanonicalMerchantStoreCode(input.storeId, input.googleStoreCode);
  const phoneNumber = normalizeE164TrPhone(input.phoneNumber);
  const placeId = String(input.googlePlaceId ?? "").trim();

  const body: Record<string, unknown> = {
    targetAccount: targetId,
    storeCode,
    storeName,
    storeAddress,
    websiteUri: buildSiteUrl(`/v/${encodeURIComponent(storeSlug)}`),
    ...(phoneNumber ? { phoneNumber } : {}),
    ...(placeId ? { placeId, matchingState: "STORE_MATCHING_STATE_MATCHED" } : {}),
  };

  return {
    ok: true,
    status: 200,
    data: { storeCode, body },
  };
}

export function buildLfpInventoryPayload(input: LfpInventorySyncInput): LfpOperationResult<{
  body: Record<string, unknown>;
}> {
  const partnerId = temizHesapId(input.partnerAccountId);
  const targetId = temizHesapId(input.targetAccountId);
  if (!partnerId || !targetId) {
    return { ok: false, reason: "INVALID_ACCOUNT_ID" };
  }
  const offerId = String(input.offerId || "").trim();
  const storeCode = String(input.storeCode || "").trim();
  if (
    !offerId ||
    !storeCode ||
    !Number.isFinite(input.priceAmount) ||
    input.priceAmount <= 0
  ) {
    return { ok: false, reason: "INVALID_INPUT" };
  }
  if (hasMerchantKural32Secret(offerId) || hasMerchantKural32Secret(storeCode)) {
    return { ok: false, reason: "KURAL32_SECRET_DETECTED" };
  }
  const amountMicros = String(Math.round(input.priceAmount * 1_000_000));
  const gtin = normalizeGoogleGtin(input.gtin) ?? undefined;
  const quantity =
    typeof input.quantity === "number" && Number.isFinite(input.quantity) && input.quantity >= 0
      ? String(Math.trunc(input.quantity))
      : undefined;

  const body: Record<string, unknown> = {
    targetAccount: targetId,
    storeCode,
    offerId,
    regionCode: "TR",
    contentLanguage: "tr",
    feedLabel: (input.feedLabel || "TR").trim().toUpperCase(),
    price: {
      amountMicros,
      currencyCode: (input.currencyCode || "TRY").trim().toUpperCase(),
    },
    availability: input.availability,
    collectionTime: input.collectionTime || new Date().toISOString(),
    pickupMethod: input.pickupMethod || "reserve",
    pickupSla: input.pickupSla || "same day",
    ...(gtin ? { gtin } : {}),
    ...(quantity !== undefined ? { quantity } : {}),
  };

  return { ok: true, status: 200, data: { body } };
}

export async function upsertLfpStoreV1(
  input: LfpStoreSyncInput,
  options?: { accessToken?: string; env?: NodeJS.ProcessEnv },
): Promise<LfpOperationResult> {
  const partnerId = temizHesapId(input.partnerAccountId);
  const built = buildLfpStorePayload(input);
  if (!built.ok || !partnerId) {
    return built.ok ? { ok: false, reason: "INVALID_ACCOUNT_ID" } : built;
  }
  const auth = options?.accessToken
    ? { accessToken: options.accessToken }
    : await resolveGoogleMerchantAccessTokenFromEnv(options?.env);
  if (!auth?.accessToken) {
    return { ok: false, reason: "MISSING_CREDENTIALS" };
  }

  try {
    const res = await lfpFetch(
      `${MERCHANT_LFP_BASE_URL}/accounts/${partnerId}/lfpStores:insert`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(built.data.body),
      },
    );
    if (!res.ok) {
      return { ok: false, reason: "HTTP_ERROR", status: res.status };
    }
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
    return { ok: true, status: res.status, data };
  } catch (err) {
    console.error("[googleMerchantLfp] lfpStores:insert basarisiz", hataMetni(err));
    return { ok: false, reason: "NETWORK_ERROR" };
  }
}

export async function upsertLfpInventoryV1(
  input: LfpInventorySyncInput,
  options?: { accessToken?: string; env?: NodeJS.ProcessEnv },
): Promise<LfpOperationResult> {
  const partnerId = temizHesapId(input.partnerAccountId);
  const built = buildLfpInventoryPayload(input);
  if (!built.ok || !partnerId) {
    return built.ok ? { ok: false, reason: "INVALID_ACCOUNT_ID" } : built;
  }
  const auth = options?.accessToken
    ? { accessToken: options.accessToken }
    : await resolveGoogleMerchantAccessTokenFromEnv(options?.env);
  if (!auth?.accessToken) {
    return { ok: false, reason: "MISSING_CREDENTIALS" };
  }

  try {
    const res = await lfpFetch(
      `${MERCHANT_LFP_BASE_URL}/accounts/${partnerId}/lfpInventories:insert`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(built.data.body),
      },
    );
    if (!res.ok) {
      return { ok: false, reason: "HTTP_ERROR", status: res.status };
    }
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
    return { ok: true, status: res.status, data };
  } catch (err) {
    console.error("[googleMerchantLfp] lfpInventories:insert basarisiz", hataMetni(err));
    return { ok: false, reason: "NETWORK_ERROR" };
  }
}

export async function getLfpMerchantStateV1(args: {
  partnerAccountId: string;
  targetAccountId: string;
  accessToken?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<LfpOperationResult<LfpMerchantStateSummary>> {
  const partnerId = temizHesapId(args.partnerAccountId);
  const targetId = temizHesapId(args.targetAccountId);
  if (!partnerId || !targetId) {
    return { ok: false, reason: "INVALID_ACCOUNT_ID" };
  }
  const auth = args.accessToken
    ? { accessToken: args.accessToken }
    : await resolveGoogleMerchantAccessTokenFromEnv(args.env);
  if (!auth?.accessToken) {
    return { ok: false, reason: "MISSING_CREDENTIALS" };
  }

  try {
    const res = await lfpFetch(
      `${MERCHANT_LFP_BASE_URL}/accounts/${partnerId}/lfpMerchantStates/${targetId}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
        },
      },
    );
    if (!res.ok) {
      return { ok: false, reason: "HTTP_ERROR", status: res.status };
    }
    const raw = ((await res.json().catch(() => ({}))) ?? {}) as {
      name?: unknown;
      linkedGbps?: unknown;
      storeStates?: Array<{ storeCode?: unknown; matchingState?: unknown }>;
    };
    const storeStates = Array.isArray(raw.storeStates)
      ? raw.storeStates
          .map((s) => ({
            storeCode: typeof s?.storeCode === "string" ? s.storeCode.trim() : "",
            matchingState: typeof s?.matchingState === "string" ? s.matchingState.trim() : "",
          }))
          .filter((s) => Boolean(s.storeCode))
      : [];
    return {
      ok: true,
      status: res.status,
      data: {
        name: typeof raw.name === "string" ? raw.name : `accounts/${partnerId}/lfpMerchantStates/${targetId}`,
        linkedGbps: Number(raw.linkedGbps ?? 0) || 0,
        storeStates,
      },
    };
  } catch (err) {
    console.error("[googleMerchantLfp] lfpMerchantStates.get basarisiz", hataMetni(err));
    return { ok: false, reason: "NETWORK_ERROR" };
  }
}

export async function syncStoreCatalogToLfpIfConfigured(args: {
  admin: SupabaseClient;
  storeId: string;
  env?: NodeJS.ProcessEnv;
}): Promise<{ active: boolean; storeSynced: boolean; inventoryCount: number }> {
  const env = args.env ?? process.env;
  const partnerId = temizHesapId(env.GOOGLE_MERCHANT_LFP_PARTNER_ACCOUNT_ID);
  const defaultTargetId = temizHesapId(env.GOOGLE_MERCHANT_LFP_TARGET_ACCOUNT_ID);
  if (!partnerId || !defaultTargetId) {
    return { active: false, storeSynced: false, inventoryCount: 0 };
  }

  const auth = await resolveGoogleMerchantAccessTokenFromEnv(env);
  if (!auth?.accessToken) {
    return { active: false, storeSynced: false, inventoryCount: 0 };
  }

  const { data: magaza } = await args.admin
    .from("stores")
    .select(
      "id, slug, name, address, district_name, province_name, whatsapp, google_store_code, google_place_id, is_published, is_demo",
    )
    .eq("id", args.storeId)
    .maybeSingle();

  if (!magaza || magaza.is_published !== true || magaza.is_demo === true) {
    return { active: true, storeSynced: false, inventoryCount: 0 };
  }

  const tamAdres = [magaza.address, magaza.district_name, magaza.province_name]
    .map((p) => String(p ?? "").trim())
    .filter(Boolean)
    .join(", ");
  if (!tamAdres || !magaza.slug || !magaza.name) {
    return { active: true, storeSynced: false, inventoryCount: 0 };
  }

  const storeCode = resolveCanonicalMerchantStoreCode(magaza.id, magaza.google_store_code);
  const storeRes = await upsertLfpStoreV1(
    {
      partnerAccountId: partnerId,
      targetAccountId: defaultTargetId,
      storeId: magaza.id,
      googleStoreCode: storeCode,
      storeSlug: magaza.slug,
      storeName: magaza.name,
      storeAddress: tamAdres,
      phoneNumber: magaza.whatsapp,
      googlePlaceId: magaza.google_place_id,
    },
    { accessToken: auth.accessToken, env },
  );
  if (!storeRes.ok) {
    return { active: true, storeSynced: false, inventoryCount: 0 };
  }

  const { data: urunler } = await args.admin
    .from("products")
    .select(
      "id, slug, name, barcode, price_amount, price_text, currency, stock_quantity, stock_status, variants, metadata",
    )
    .eq("store_id", args.storeId)
    .eq("is_active", true)
    .eq("is_visible", true)
    .limit(500);

  let inventoryCount = 0;
  const collectionTime = new Date().toISOString();
  for (const urun of urunler ?? []) {
    const meta = normalizeProductMetadata(urun.metadata);
    if (meta.itemKind === "service") continue;
    const tabanFiyat =
      typeof urun.price_amount === "number" && urun.price_amount > 0
        ? urun.price_amount
        : Number(parseProductPriceAmount(urun.price_text ?? undefined) ?? 0);
    const varyantlar = normalizeProductVariants(urun.variants, meta.lunaInvoice);
    if (varyantlar.length > 1) {
      for (const v of varyantlar) {
        const fiyat = typeof v.priceAmount === "number" && v.priceAmount > 0 ? v.priceAmount : tabanFiyat;
        if (!fiyat || fiyat <= 0 || !v.id) continue;
        const adet = typeof v.stockQuantity === "number" ? v.stockQuantity : urun.stock_quantity;
        const stokta = !(typeof adet === "number" && adet <= 0);
        const invRes = await upsertLfpInventoryV1(
          {
            partnerAccountId: partnerId,
            targetAccountId: defaultTargetId,
            storeCode,
            offerId: `${urun.id}-${v.id}`,
            priceAmount: fiyat,
            currencyCode: urun.currency || "TRY",
            availability: stokta ? "in stock" : "out of stock",
            quantity: adet,
            collectionTime,
            gtin: v.barcode || urun.barcode,
          },
          { accessToken: auth.accessToken, env },
        );
        if (invRes.ok) inventoryCount += 1;
      }
      continue;
    }
    if (!tabanFiyat || tabanFiyat <= 0) continue;
    const stokta = !(typeof urun.stock_quantity === "number" && urun.stock_quantity <= 0);
    const invRes = await upsertLfpInventoryV1(
      {
        partnerAccountId: partnerId,
        targetAccountId: defaultTargetId,
        storeCode,
        offerId: urun.id,
        priceAmount: tabanFiyat,
        currencyCode: urun.currency || "TRY",
        availability: stokta ? "in stock" : "out of stock",
        quantity: urun.stock_quantity,
        collectionTime,
        gtin: urun.barcode,
      },
      { accessToken: auth.accessToken, env },
    );
    if (invRes.ok) inventoryCount += 1;
  }

  return { active: true, storeSynced: true, inventoryCount };
}

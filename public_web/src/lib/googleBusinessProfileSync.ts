import { buildSiteUrl } from "@/lib/siteUrl";
import { resolveWeekMap, type WeekMap } from "@/lib/workingHours";

const GBP_ACCOUNT_NAME_RE = /^accounts\/([A-Za-z0-9_-]+)$/;
const GBP_LOCATION_NAME_RE = /^(?:accounts\/[A-Za-z0-9_-]+\/)?locations\/([A-Za-z0-9_-]+)$/;
const GBP_TIME_RE = /^(\d{1,2})[:.,](\d{2})$/;
const IBAN_CANDIDATE_RE = /\bTR\d{2}[0-9A-Z\s]{16,30}\b/gi;
const MAX_GBP_DESCRIPTION_LENGTH = 750;
const CANONICAL_STORE_CODE_RE = /^VIXREX-[0-9A-F]{8}$/;

export const GBP_ACCOUNT_MAX_PAGES = 5;
export const GBP_LOCATION_MAX_PAGES_PER_ACCOUNT = 10;
export const GBP_FETCH_TIMEOUT_MS = 5000;
export const GBP_TOTAL_SYNC_BUDGET_MS = 12000;
export const GOOGLE_ONE_CLICK_MERCHANT_SCOPES = "https://www.googleapis.com/auth/business.manage https://www.googleapis.com/auth/content";

const GBP_DAY_NAMES: Record<string, string> = {
  "1": "MONDAY",
  "2": "TUESDAY",
  "3": "WEDNESDAY",
  "4": "THURSDAY",
  "5": "FRIDAY",
  "6": "SATURDAY",
  "7": "SUNDAY",
};

const KURAL32_SECRET_PATTERNS = [
  /\b(?:vkn|tckn|iban|ettn|iskonto|maliyet)\b/,
  /\bvergi\s*(?:no|numara(?:si)?|kimlik(?:\s*(?:no|numara(?:si)?))?|dairesi)\b/,
  /\btc\s*(?:kimlik\s*)?(?:no|numara(?:si)?)\b/,
  /\b(?:alis|toptan(?:\s*alis)?|fatura\s*alis)\s*fiyat(?:i|lari)?\b/,
  /\b(?:tax\s*id|purchase\s*price|wholesale\s*price|fatura\s*no)\b/,
  /\b(?:vergi|kimlik|vkn|tckn|tc|sicil|mersis|tax)[^0-9]{0,20}\d{10,11}\b/,
];

export interface GbpAccount {
  name?: string;
}

export interface GbpLocation {
  name?: string;
  title?: string;
  storeCode?: string;
  storefrontAddress?: {
    addressLines?: string[];
    locality?: string;
    sublocality?: string;
    administrativeArea?: string;
    postalCode?: string;
  };
  latlng?: {
    latitude?: number;
    longitude?: number;
  };
  phoneNumbers?: {
    primaryPhone?: string;
    additionalPhones?: string[];
  };
  metadata?: {
    mapsUri?: string;
    placeId?: string;
  };
}

export interface GbpLocationCandidate {
  locationName: string;
  title: string;
  storeCode: string | null;
  provinceName: string | null;
  districtName: string | null;
  mapsUri: string | null;
  placeId?: string | null;
}

export type GbpPaginatedAccountsResult =
  | { ok: true; accounts: string[]; partialErrorStatus: number | null }
  | { ok: false; status: number };

export type GbpPaginatedLocationsResult =
  | { ok: true; locations: GbpLocation[]; partialErrorStatus: number | null }
  | { ok: false; sebep: "GBP_UNAVAILABLE"; status: number }
  | { ok: false; sebep: "NO_LOCATION" };

export interface GbpTimeOfDay {
  hours: number;
  minutes: number;
}

export interface GbpTimePeriod {
  openDay: string;
  openTime: GbpTimeOfDay;
  closeDay: string;
  closeTime: GbpTimeOfDay;
}

export interface GbpRegularHours {
  periods: GbpTimePeriod[];
}

export interface BuildGbpLocationPatchInput {
  storeId: string;
  googleStoreCode?: string | null;
  slug: string;
  isPublished: boolean;
  isDemo: boolean;
  description?: string | null;
  corporateBio?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  storeWorkingHours?: unknown;
  bookingWorkingHours?: unknown;
}

export interface BuildGbpLocationPatchResult {
  patchBody: Record<string, unknown>;
  updateMask: string[];
  updatedLabels: string[];
  websiteSkippedDraft: boolean;
}

export interface GbpWriteErrorMapping {
  httpStatus: number;
  sebep: string;
  hata: string;
}

export interface GbpPerformanceMetricsSummary {
  kaynak: "Google İşletme Profili";
  gun: number;
  aramaGoruntuleme: number;
  haritaGoruntuleme: number;
  vitrinGoruntuleme: number;
  urunGoruntuleme: number;
  webSitesiTiklama: number;
  telefon: number;
  yolTarifi: number;
  whatsapp: number;
}

export function formatCanonicalGbpStoreCode(
  storeId?: string | null,
  existingGoogleStoreCode?: string | null,
): string {
  const existing =
    typeof existingGoogleStoreCode === "string"
      ? existingGoogleStoreCode.trim().toUpperCase()
      : "";
  if (CANONICAL_STORE_CODE_RE.test(existing)) {
    return existing;
  }
  const raw = typeof storeId === "string" ? storeId.trim() : "";
  if (!raw) return "";
  const hex = raw.replace(/[^0-9a-fA-F]/g, "").slice(0, 8).toUpperCase();
  if (hex.length === 8) {
    return `VIXREX-${hex}`;
  }
  const fallback = raw.replace(/[^0-9a-zA-Z]/g, "").slice(0, 8).toUpperCase().padEnd(8, "0");
  return `VIXREX-${fallback}`;
}

function normalizeForSecretCheck(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

function containsCommercialSecret(segment: string): boolean {
  const ibanMatches = segment.match(IBAN_CANDIDATE_RE) ?? [];
  for (const candidate of ibanMatches) {
    const compact = candidate.replace(/\s+/g, "");
    const digitCount = compact.replace(/[^0-9]/g, "").length;
    if (compact.length >= 20 && digitCount >= 12) {
      return true;
    }
  }
  const normalized = normalizeForSecretCheck(segment);
  return KURAL32_SECRET_PATTERNS.some((pattern) => pattern.test(normalized));
}

function cleanSingleDescriptionBlock(raw: string | null | undefined): string {
  if (typeof raw !== "string") return "";
  const lines = raw.split(/\r?\n+/);
  const kept: string[] = [];
  for (const line of lines) {
    const trimmedLine = line.trim();
    if (!trimmedLine) continue;
    const sentences = trimmedLine.split(/(?<=[.!?])\s+/);
    for (const sentence of sentences) {
      const cleanSentence = sentence.replace(/\s+/g, " ").trim();
      if (!cleanSentence || containsCommercialSecret(cleanSentence)) continue;
      kept.push(cleanSentence);
    }
  }
  return kept.join(" ").replace(/\s+/g, " ").trim();
}

function parseGbpTime(raw: unknown, allowEndOfDay: boolean): GbpTimeOfDay | null {
  const match = String(raw ?? "")
    .trim()
    .match(GBP_TIME_RE);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours === 24 && minutes === 0) {
    return allowEndOfDay ? { hours: 24, minutes: 0 } : null;
  }
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return { hours, minutes };
}

function formatE164Phone(raw: unknown): string | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("+")) {
    const e164 = `+${trimmed.replace(/\D/g, "")}`;
    return /^\+[1-9]\d{9,14}$/.test(e164) ? e164 : null;
  }
  const digits = trimmed.replace(/\D/g, "");
  const trMatch = digits.match(/^(?:0|90)?([2345]\d{9}|850\d{7})$/);
  return trMatch ? `+90${trMatch[1]}` : null;
}

export function resolveHesapBaglaGbpAction(
  gbpParam: string | null | undefined,
  hasProviderToken: boolean,
): { shouldSyncOnCallback: boolean; redirectQuery: string } {
  const mode = typeof gbpParam === "string" ? gbpParam.trim() : "";
  if (mode === "push") {
    return {
      shouldSyncOnCallback: false,
      redirectQuery: "editor=1&gbp=push",
    };
  }
  return {
    shouldSyncOnCallback: hasProviderToken,
    redirectQuery: "editor=1",
  };
}

export function shouldStartGbpOAuthRedirect(args: {
  status?: number | null;
  sebep?: string | null;
  gbpParam?: string | null;
  hasProviderToken?: boolean;
}): boolean {
  const mode = typeof args.gbpParam === "string" ? args.gbpParam.trim() : "";
  if (mode === "push" || mode === "one_click") {
    return false;
  }
  if (!args.hasProviderToken) {
    return true;
  }
  return (
    args.status === 401 ||
    args.sebep === "GBP_SCOPE_REQUIRED" ||
    args.sebep === "NO_PROVIDER_TOKEN"
  );
}

export function normalizeGbpAccountResourceName(rawName: string): string | null {
  if (typeof rawName !== "string") return null;
  const trimmed = rawName.trim();
  if (!trimmed) return null;
  const match = trimmed.match(GBP_ACCOUNT_NAME_RE);
  if (!match || !match[1]) return null;
  return `accounts/${match[1]}`;
}

export function normalizeGbpLocationResourceName(rawName: string): string | null {
  if (typeof rawName !== "string") return null;
  const trimmed = rawName.trim();
  if (!trimmed) return null;
  const match = trimmed.match(GBP_LOCATION_NAME_RE);
  if (!match || !match[1]) return null;
  return `locations/${match[1]}`;
}

export function buildExpectedGbpStoreCodes(
  storeId?: string | null,
  existingGoogleStoreCode?: string | null,
): Set<string> {
  const codes = new Set<string>();
  const canonical = formatCanonicalGbpStoreCode(storeId, existingGoogleStoreCode);
  if (canonical) {
    codes.add(canonical);
  }
  return codes;
}

export function mergeGbpLocationRecords(
  primary: GbpLocation,
  secondary: GbpLocation,
): GbpLocation {
  return {
    name: primary.name ?? secondary.name,
    title:
      typeof primary.title === "string" && primary.title.trim()
        ? primary.title
        : secondary.title,
    storeCode:
      typeof primary.storeCode === "string" && primary.storeCode.trim()
        ? primary.storeCode
        : secondary.storeCode,
    storefrontAddress: primary.storefrontAddress ?? secondary.storefrontAddress,
    latlng: primary.latlng ?? secondary.latlng,
    phoneNumbers: primary.phoneNumbers ?? secondary.phoneNumbers,
    metadata: {
      mapsUri: primary.metadata?.mapsUri ?? secondary.metadata?.mapsUri,
      placeId: primary.metadata?.placeId ?? secondary.metadata?.placeId,
    },
  };
}

function remainingTimeoutMs(deadlineMs: number): number | null {
  const remaining = deadlineMs - Date.now();
  if (remaining <= 250) return null;
  return Math.min(GBP_FETCH_TIMEOUT_MS, remaining);
}

const GBP_RETRY_MAKS = 2;
const GBP_RETRY_TABAN_MS = 250;
const GBP_RETRY_TAVAN_MS = 2_000;

function retryAfterBeklemeMs(res: Response): number | null {
  const ham = res.headers.get("retry-after")?.trim();
  if (!ham) return null;
  if (/^\d+$/.test(ham)) return Number(ham) * 1000;
  const zaman = Date.parse(ham);
  return Number.isFinite(zaman) ? Math.max(0, zaman - Date.now()) : null;
}

async function gbpFetch(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  let deneme = 0;
  for (;;) {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    if ((res.status !== 429 && res.status !== 503) || deneme >= GBP_RETRY_MAKS) {
      return res;
    }
    const bekleme = Math.min(
      GBP_RETRY_TAVAN_MS,
      retryAfterBeklemeMs(res) ?? GBP_RETRY_TABAN_MS * 2 ** deneme,
    );
    deneme += 1;
    if (bekleme > 0) await new Promise((coz) => setTimeout(coz, bekleme));
  }
}

export async function fetchPaginatedGbpAccounts(
  providerToken: string,
  deadlineMs = Date.now() + GBP_TOTAL_SYNC_BUDGET_MS,
): Promise<GbpPaginatedAccountsResult> {
  const accounts: string[] = [];
  const seenAccounts = new Set<string>();
  const seenTokens = new Set<string>();
  let pageToken = "";
  let partialErrorStatus: number | null = null;

  for (let page = 0; page < GBP_ACCOUNT_MAX_PAGES; page += 1) {
    const timeoutMs = remainingTimeoutMs(deadlineMs);
    if (timeoutMs === null) {
      if (accounts.length === 0) return { ok: false, status: 0 };
      partialErrorStatus = partialErrorStatus ?? 0;
      break;
    }

    const params = new URLSearchParams({ pageSize: "20" });
    if (pageToken) {
      params.set("pageToken", pageToken);
    }

    let res: Response;
    try {
      res = await gbpFetch(
        `https://mybusinessaccountmanagement.googleapis.com/v1/accounts?${params.toString()}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${providerToken}` },
        },
        timeoutMs,
      );
    } catch {
      if (accounts.length === 0) {
        return { ok: false, status: 0 };
      }
      partialErrorStatus = partialErrorStatus ?? 0;
      break;
    }

    if (!res.ok) {
      if (accounts.length === 0 || res.status === 401) {
        return { ok: false, status: res.status };
      }
      partialErrorStatus = partialErrorStatus ?? res.status;
      break;
    }

    const payload = (await res.json().catch(() => ({}))) as {
      accounts?: GbpAccount[];
      nextPageToken?: unknown;
    };

    if (Array.isArray(payload.accounts)) {
      for (const acc of payload.accounts) {
        const normalized = normalizeGbpAccountResourceName(String(acc?.name ?? ""));
        if (normalized && !seenAccounts.has(normalized)) {
          seenAccounts.add(normalized);
          accounts.push(normalized);
        }
      }
    }

    const nextToken =
      typeof payload.nextPageToken === "string" ? payload.nextPageToken.trim() : "";
    if (!nextToken || seenTokens.has(nextToken)) {
      break;
    }
    seenTokens.add(nextToken);
    pageToken = nextToken;
  }

  return { ok: true, accounts, partialErrorStatus };
}

export async function fetchPaginatedGbpLocations(
  providerToken: string,
  budgetMs = GBP_TOTAL_SYNC_BUDGET_MS,
): Promise<GbpPaginatedLocationsResult> {
  const deadlineMs = Date.now() + Math.max(1000, budgetMs);
  const accountsResult = await fetchPaginatedGbpAccounts(providerToken, deadlineMs);
  if (!accountsResult.ok) {
    return { ok: false, sebep: "GBP_UNAVAILABLE", status: accountsResult.status };
  }
  if (accountsResult.accounts.length === 0) {
    if (accountsResult.partialErrorStatus !== null) {
      return {
        ok: false,
        sebep: "GBP_UNAVAILABLE",
        status: accountsResult.partialErrorStatus,
      };
    }
    return { ok: false, sebep: "NO_LOCATION" };
  }

  const locationsByCanonical = new Map<string, GbpLocation>();
  let failedStatus: number | null = accountsResult.partialErrorStatus;
  const baseQuery =
    "readMask=name,title,storeCode,storefrontAddress,latlng,phoneNumbers,metadata&pageSize=100";

  for (const accountName of accountsResult.accounts) {
    const seenTokens = new Set<string>();
    let pageToken = "";

    for (let page = 0; page < GBP_LOCATION_MAX_PAGES_PER_ACCOUNT; page += 1) {
      const timeoutMs = remainingTimeoutMs(deadlineMs);
      if (timeoutMs === null) {
        failedStatus = failedStatus ?? 0;
        break;
      }

      const url = pageToken
        ? `https://mybusinessbusinessinformation.googleapis.com/v1/${accountName}/locations?${baseQuery}&pageToken=${encodeURIComponent(pageToken)}`
        : `https://mybusinessbusinessinformation.googleapis.com/v1/${accountName}/locations?${baseQuery}`;

      let locRes: Response;
      try {
        locRes = await gbpFetch(
          url,
          {
            method: "GET",
            headers: { Authorization: `Bearer ${providerToken}` },
          },
          timeoutMs,
        );
      } catch {
        failedStatus = failedStatus ?? 0;
        break;
      }

      if (!locRes.ok) {
        if (locRes.status === 401) {
          return { ok: false, sebep: "GBP_UNAVAILABLE", status: 401 };
        }
        failedStatus = failedStatus ?? locRes.status;
        break;
      }

      const locPayload = (await locRes.json().catch(() => ({}))) as {
        locations?: GbpLocation[];
        nextPageToken?: unknown;
      };

      if (Array.isArray(locPayload.locations)) {
        for (const rawLoc of locPayload.locations) {
          const canonicalName = normalizeGbpLocationResourceName(String(rawLoc?.name ?? ""));
          if (!canonicalName) continue;
          const normalizedLoc: GbpLocation = { ...rawLoc, name: canonicalName };
          const existing = locationsByCanonical.get(canonicalName);
          locationsByCanonical.set(
            canonicalName,
            existing ? mergeGbpLocationRecords(existing, normalizedLoc) : normalizedLoc,
          );
        }
      }

      const nextToken =
        typeof locPayload.nextPageToken === "string"
          ? locPayload.nextPageToken.trim()
          : "";
      if (!nextToken || seenTokens.has(nextToken)) {
        break;
      }
      seenTokens.add(nextToken);
      pageToken = nextToken;
    }
  }

  const locations = Array.from(locationsByCanonical.values());
  if (locations.length === 0 && failedStatus !== null) {
    return { ok: false, sebep: "GBP_UNAVAILABLE", status: failedStatus };
  }

  return { ok: true, locations, partialErrorStatus: failedStatus };
}

export async function syncGbpPlaceActionLink(args: {
  providerToken: string;
  locationName: string;
  slug: string;
  isPublished: boolean;
  isDemo: boolean;
  bookingEnabled?: boolean;
}): Promise<boolean> {
  if (!args.providerToken || !args.isPublished || args.isDemo) return false;
  const normalizedLocation = normalizeGbpLocationResourceName(args.locationName);
  const cleanSlug = args.slug.trim();
  if (!normalizedLocation || !cleanSlug) return false;

  const targetUri = buildSiteUrl(`/v/${encodeURIComponent(cleanSlug)}`);
  const placeActionType = args.bookingEnabled ? "APPOINTMENT" : "SHOP_ONLINE";

  try {
    const listRes = await gbpFetch(
      `https://mybusinessplaceactions.googleapis.com/v1/${normalizedLocation}/placeActionLinks?pageSize=20`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${args.providerToken}` },
      },
      4000,
    );
    if (listRes.ok) {
      const listPayload = (await listRes.json().catch(() => ({}))) as {
        placeActionLinks?: Array<{
          name?: string;
          uri?: string;
          placeActionType?: string;
          isEditable?: boolean;
        }>;
      };
      const existing = (listPayload.placeActionLinks ?? []).find(
        (item) =>
          item.uri === targetUri ||
          (item.isEditable !== false && item.placeActionType === placeActionType),
      );
      if (existing?.uri === targetUri) {
        return true;
      }
      if (existing?.name && existing.isEditable !== false) {
        const patchRes = await gbpFetch(
          `https://mybusinessplaceactions.googleapis.com/v1/${existing.name}?updateMask=uri`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${args.providerToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ uri: targetUri, placeActionType }),
          },
          4000,
        );
        return patchRes.ok;
      }
    }

    const createRes = await gbpFetch(
      `https://mybusinessplaceactions.googleapis.com/v1/${normalizedLocation}/placeActionLinks`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${args.providerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          placeActionType,
          uri: targetUri,
          isPreferred: true,
        }),
      },
      4000,
    );
    return createRes.ok;
  } catch {
    return false;
  }
}

export async function fetchGbpPerformanceMetrics(args: {
  providerToken: string;
  locationName: string;
  days: number;
  now?: Date;
}): Promise<
  | { ok: true; metrics: GbpPerformanceMetricsSummary }
  | { ok: false; status: number }
> {
  const normalizedLocation = normalizeGbpLocationResourceName(args.locationName);
  if (!normalizedLocation || !args.providerToken) {
    return { ok: false, status: 400 };
  }

  const gun = Math.min(90, Math.max(1, Math.trunc(args.days) || 7));
  const endDate = args.now ?? new Date();
  const startDate = new Date(endDate.getTime() - (gun - 1) * 86_400_000);

  const params = new URLSearchParams();
  for (const metric of [
    "BUSINESS_DIRECTION_REQUESTS",
    "CALL_CLICKS",
    "WEBSITE_CLICKS",
    "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
    "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
    "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
    "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
  ]) {
    params.append("dailyMetrics", metric);
  }
  params.set("dailyRange.startDate.year", String(startDate.getUTCFullYear()));
  params.set("dailyRange.startDate.month", String(startDate.getUTCMonth() + 1));
  params.set("dailyRange.startDate.day", String(startDate.getUTCDate()));
  params.set("dailyRange.endDate.year", String(endDate.getUTCFullYear()));
  params.set("dailyRange.endDate.month", String(endDate.getUTCMonth() + 1));
  params.set("dailyRange.endDate.day", String(endDate.getUTCDate()));

  let res: Response;
  try {
    res = await gbpFetch(
      `https://businessprofileperformance.googleapis.com/v1/${normalizedLocation}:fetchMultiDailyMetricsTimeSeries?${params.toString()}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${args.providerToken}` },
        cache: "no-store",
      },
      5000,
    );
  } catch {
    return { ok: false, status: 0 };
  }

  if (!res.ok) {
    return { ok: false, status: res.status };
  }

  const payload = (await res.json().catch(() => ({}))) as {
    multiDailyMetricTimeSeries?: Array<{
      dailyMetricTimeSeries?: Array<{
        dailyMetric?: string;
        timeSeries?: {
          datedValues?: Array<{ value?: string | number }>;
        };
      }>;
    }>;
  };

  const totals: Record<string, number> = {};
  for (const group of payload.multiDailyMetricTimeSeries ?? []) {
    for (const series of group.dailyMetricTimeSeries ?? []) {
      const key = typeof series.dailyMetric === "string" ? series.dailyMetric : "";
      if (!key) continue;
      let sum = 0;
      for (const point of series.timeSeries?.datedValues ?? []) {
        const val = Number(point?.value ?? 0);
        if (Number.isFinite(val) && val > 0) sum += val;
      }
      totals[key] = (totals[key] ?? 0) + sum;
    }
  }

  const haritaGoruntuleme =
    (totals.BUSINESS_IMPRESSIONS_DESKTOP_MAPS ?? 0) +
    (totals.BUSINESS_IMPRESSIONS_MOBILE_MAPS ?? 0);
  const aramaGoruntuleme =
    (totals.BUSINESS_IMPRESSIONS_DESKTOP_SEARCH ?? 0) +
    (totals.BUSINESS_IMPRESSIONS_MOBILE_SEARCH ?? 0);
  const webSitesiTiklama = totals.WEBSITE_CLICKS ?? 0;

  return {
    ok: true,
    metrics: {
      kaynak: "Google İşletme Profili",
      gun,
      aramaGoruntuleme,
      haritaGoruntuleme,
      vitrinGoruntuleme: aramaGoruntuleme + haritaGoruntuleme,
      urunGoruntuleme: webSitesiTiklama,
      webSitesiTiklama,
      telefon: totals.CALL_CLICKS ?? 0,
      yolTarifi: totals.BUSINESS_DIRECTION_REQUESTS ?? 0,
      whatsapp: 0,
    },
  };
}

export function sanitizeGbpProfileDescription(
  description?: string | null,
  corporateBio?: string | null,
): string | null {
  const cleanDesc = cleanSingleDescriptionBlock(description);
  const cleanBio = cleanSingleDescriptionBlock(corporateBio);
  const parts: string[] = [];
  if (cleanDesc) parts.push(cleanDesc);
  if (cleanBio && normalizeForSecretCheck(cleanBio) !== normalizeForSecretCheck(cleanDesc)) {
    parts.push(cleanBio);
  }
  const combined = parts.join(" ").replace(/\s+/g, " ").trim();
  if (!combined) return null;
  if (combined.length <= MAX_GBP_DESCRIPTION_LENGTH) return combined;
  return combined.slice(0, MAX_GBP_DESCRIPTION_LENGTH).trim();
}

export function weekMapToGbpRegularHours(
  weekMap: WeekMap | null | undefined,
): GbpRegularHours | null {
  if (!weekMap || typeof weekMap !== "object" || Array.isArray(weekMap)) return null;
  const periods: GbpTimePeriod[] = [];
  for (let d = 1; d <= 7; d += 1) {
    const key = String(d);
    const dayName = GBP_DAY_NAMES[key];
    const day = weekMap[key];
    if (!dayName || !day || day.active !== true) continue;
    const openTime = parseGbpTime(day.start, false);
    const closeTime = parseGbpTime(day.end, true);
    if (!openTime || !closeTime) continue;
    const openTotal = openTime.hours * 60 + openTime.minutes;
    const closeTotal = closeTime.hours * 60 + closeTime.minutes;
    if (openTotal >= closeTotal) continue;
    periods.push({
      openDay: dayName,
      openTime,
      closeDay: dayName,
      closeTime,
    });
  }
  return periods.length > 0 ? { periods } : null;
}

export function buildGbpLocationPatchPayload(
  input: BuildGbpLocationPatchInput,
): BuildGbpLocationPatchResult {
  const patchBody: Record<string, unknown> = {};
  const updateMask: string[] = [];
  const updatedLabels: string[] = [];
  const websiteSkippedDraft = input.isPublished !== true;

  const cleanDescription = sanitizeGbpProfileDescription(
    input.description,
    input.corporateBio,
  );
  if (cleanDescription) {
    patchBody.profile = { description: cleanDescription };
    updateMask.push("profile.description");
    updatedLabels.push("işletme açıklaması");
  }

  const primaryPhone = formatE164Phone(input.phone) ?? formatE164Phone(input.whatsapp);
  if (primaryPhone) {
    patchBody.phoneNumbers = { primaryPhone };
    updateMask.push("phoneNumbers");
    updatedLabels.push("telefon numarası");
  }

  const weekMap = resolveWeekMap(input.bookingWorkingHours, input.storeWorkingHours);
  const regularHours = weekMapToGbpRegularHours(weekMap);
  if (regularHours) {
    patchBody.regularHours = regularHours;
    updateMask.push("regularHours");
    updatedLabels.push("çalışma saatleri");
  }

  const cleanSlug = typeof input.slug === "string" ? input.slug.trim() : "";
  if (input.isPublished === true && input.isDemo !== true && cleanSlug) {
    patchBody.websiteUri = buildSiteUrl(`/v/${encodeURIComponent(cleanSlug)}`);
    updateMask.push("websiteUri");
    updatedLabels.push("web sitesi adresi");
  }

  if (updateMask.length === 0) {
    return {
      patchBody: {},
      updateMask: [],
      updatedLabels: [],
      websiteSkippedDraft,
    };
  }

  const canonicalCode = formatCanonicalGbpStoreCode(
    input.storeId,
    input.googleStoreCode,
  );
  if (canonicalCode) {
    patchBody.storeCode = canonicalCode;
    updateMask.push("storeCode");
  }

  return {
    patchBody,
    updateMask,
    updatedLabels,
    websiteSkippedDraft,
  };
}

export function mapGbpWriteErrorToShopkeeperMessage(
  status: number,
  rawBody?: string,
): GbpWriteErrorMapping {
  void rawBody;
  if (status === 401) {
    return {
      httpStatus: 401,
      sebep: "GBP_SCOPE_REQUIRED",
      hata: "Google İşletme Profili yazma izni yenilenmeli. Lütfen Google hesabını tekrar bağla.",
    };
  }
  if (status === 403) {
    return {
      httpStatus: 403,
      sebep: "GBP_PERMISSION_DENIED",
      hata: "Google İşletme Profili yazma yetkisi şu an kapalı görünüyor; işletme doğrulaması veya Google API onay kotası bekleniyor olabilir.",
    };
  }
  if (status === 400) {
    return {
      httpStatus: 400,
      sebep: "GBP_INVALID_ARGUMENT",
      hata: "Google Haritalar gönderilen işletme bilgisini kabul etmedi; telefon veya çalışma saatlerini kontrol edip tekrar dene.",
    };
  }
  if (status === 429) {
    return {
      httpStatus: 429,
      sebep: "GBP_RATE_LIMITED",
      hata: "Google Haritalar şu an çok fazla güncelleme isteği aldı. Birkaç dakika sonra tekrar dene.",
    };
  }
  return {
    httpStatus: 503,
    sebep: "GBP_UNAVAILABLE",
    hata: "Google İşletme Profili servisine şu an ulaşılamıyor. Lütfen biraz sonra tekrar dene.",
  };
}

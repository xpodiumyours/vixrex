import { buildSiteUrl } from "@/lib/siteUrl";
import { resolveWeekMap, type WeekMap } from "@/lib/workingHours";

const GBP_ACCOUNT_NAME_RE = /^accounts\/([A-Za-z0-9_-]+)$/;
const GBP_LOCATION_NAME_RE = /^(?:accounts\/[A-Za-z0-9_-]+\/)?locations\/([A-Za-z0-9_-]+)$/;
const GBP_TIME_RE = /^(\d{1,2})[:.,](\d{2})$/;
const IBAN_CANDIDATE_RE = /\bTR\d{2}[0-9A-Z\s]{16,30}\b/gi;
const MAX_GBP_DESCRIPTION_LENGTH = 750;

export const GBP_ACCOUNT_MAX_PAGES = 5;
export const GBP_LOCATION_MAX_PAGES_PER_ACCOUNT = 10;
export const GBP_FETCH_TIMEOUT_MS = 5000;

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
  if (typeof gbpParam === "string" && gbpParam.trim() === "push") {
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
  if (typeof args.gbpParam === "string" && args.gbpParam.trim() === "push") {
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

export function buildExpectedGbpStoreCodes(storeId?: string | null): Set<string> {
  const codes = new Set<string>();
  const trimmed = typeof storeId === "string" ? storeId.trim() : "";
  if (!trimmed) return codes;
  const compact = trimmed.replace(/-/g, "").slice(0, 8).toUpperCase();
  if (compact) {
    codes.add(`VIXREX-${compact}`);
  }
  const prefix12 = trimmed.slice(0, 12).toUpperCase();
  if (prefix12) {
    codes.add(`VIXREX-${prefix12}`);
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

export async function fetchPaginatedGbpAccounts(
  providerToken: string,
): Promise<GbpPaginatedAccountsResult> {
  const accounts: string[] = [];
  const seenAccounts = new Set<string>();
  const seenTokens = new Set<string>();
  let pageToken = "";
  let partialErrorStatus: number | null = null;

  for (let page = 0; page < GBP_ACCOUNT_MAX_PAGES; page += 1) {
    const params = new URLSearchParams({ pageSize: "20" });
    if (pageToken) {
      params.set("pageToken", pageToken);
    }

    let res: Response;
    try {
      res = await fetch(
        `https://mybusinessaccountmanagement.googleapis.com/v1/accounts?${params.toString()}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${providerToken}` },
          signal: AbortSignal.timeout(GBP_FETCH_TIMEOUT_MS),
        },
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
): Promise<GbpPaginatedLocationsResult> {
  const accountsResult = await fetchPaginatedGbpAccounts(providerToken);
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
      const url = pageToken
        ? `https://mybusinessbusinessinformation.googleapis.com/v1/${accountName}/locations?${baseQuery}&pageToken=${encodeURIComponent(pageToken)}`
        : `https://mybusinessbusinessinformation.googleapis.com/v1/${accountName}/locations?${baseQuery}`;

      let locRes: Response;
      try {
        locRes = await fetch(url, {
          method: "GET",
          headers: { Authorization: `Bearer ${providerToken}` },
          signal: AbortSignal.timeout(GBP_FETCH_TIMEOUT_MS),
        });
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

  const cleanStoreId = typeof input.storeId === "string" ? input.storeId.trim() : "";
  if (cleanStoreId) {
    patchBody.storeCode = `VIXREX-${cleanStoreId.slice(0, 12)}`;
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

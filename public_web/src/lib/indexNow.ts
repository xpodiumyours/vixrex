import { createHash } from "node:crypto";
import { buildSiteUrl, getSiteUrl } from "@/lib/siteUrl";

const INDEXNOW_ENDPOINT = "https:" + "//api.indexnow.org/indexnow";
const DEFAULT_TIMEOUT_MS = 5000;
const MAX_URLS = 100;
const DISALLOWED_PATH_PREFIXES = [
  "/app",
  "/api",
  "/giris",
  "/kayit",
  "/sifre-sifirla",
  "/hesap-bagla",
  "/rent-demo",
  "/sahip-vitrin",
  "/blog-yonetim",
  "/randevu-yonetim",
  "/randevu",
] as const;

type IndexNowSkipReason = "SKIPPED_ENV" | "NO_ELIGIBLE_URLS" | "NETWORK_ERROR";

export type IndexNowResult =
  | { sent: false; reason: IndexNowSkipReason; urlCount: number }
  | { sent: true; status: number; urlCount: number };

function isDisallowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host.endsWith(".local");
}

function hasDisallowedPath(pathname: string): boolean {
  return DISALLOWED_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function normalizeCandidate(input: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (trimmed.includes("?") || trimmed.includes("#")) return null;
  try {
    if (trimmed.startsWith("/")) {
      return new URL(buildSiteUrl(trimmed));
    }
    return new URL(trimmed);
  } catch {
    return null;
  }
}

export function getIndexNowKey(): string {
  const configured = process.env.INDEXNOW_KEY?.trim();
  if (configured && /^[a-zA-Z0-9-]{16,64}$/.test(configured)) return configured;
  return createHash("sha256").update(`vixrex-indexnow:${buildSiteUrl("/")}`).digest("hex").slice(0, 32);
}

export function getIndexNowKeyLocation(): string {
  return buildSiteUrl("/indexnow-key.txt");
}

export function filterEligibleIndexNowUrls(pathsOrUrls: readonly string[]): string[] {
  let siteOrigin: string;
  try {
    siteOrigin = new URL(getSiteUrl()).origin;
  } catch {
    return [];
  }
  const seen = new Set<string>();
  const accepted: string[] = [];
  for (const value of pathsOrUrls) {
    const url = normalizeCandidate(value);
    if (!url) continue;
    if (url.protocol !== "https:") continue;
    if (url.origin !== siteOrigin) continue;
    if (isDisallowedHost(url.hostname)) continue;
    url.hash = "";
    url.search = "";
    if (hasDisallowedPath(url.pathname)) continue;
    const canonical = url.toString();
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    accepted.push(canonical);
    if (accepted.length >= MAX_URLS) break;
  }
  return accepted;
}

export async function notifyIndexNowUrls(
  pathsOrUrls: readonly string[],
  options?: { fetchImpl?: typeof fetch; allowNonProdForTest?: boolean },
): Promise<IndexNowResult> {
  const siteUrl = getSiteUrl();
  const siteHost = (() => {
    try {
      return new URL(siteUrl).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  const isLocalSite = siteHost === "localhost" || siteHost === "127.0.0.1" || siteHost.endsWith(".local");
  const envAllows =
    options?.allowNonProdForTest === true ||
    process.env.NODE_ENV === "production" ||
    process.env.INDEXNOW_ENABLED === "1" ||
    process.env.INDEXNOW_ENABLED === "true";
  if (isLocalSite || !envAllows) {
    return { sent: false, reason: "SKIPPED_ENV", urlCount: 0 };
  }

  const urlList = filterEligibleIndexNowUrls(pathsOrUrls);
  if (urlList.length === 0) {
    return { sent: false, reason: "NO_ELIGIBLE_URLS", urlCount: 0 };
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const payload = {
    host: new URL(buildSiteUrl("/")).host,
    key: getIndexNowKey(),
    keyLocation: getIndexNowKeyLocation(),
    urlList,
  };

  try {
    const response = await fetchImpl(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
    if (response.status === 200 || response.status === 202) {
      return { sent: true, status: response.status, urlCount: urlList.length };
    }
    return { sent: false, reason: "NETWORK_ERROR", urlCount: urlList.length };
  } catch {
    return { sent: false, reason: "NETWORK_ERROR", urlCount: urlList.length };
  }
}
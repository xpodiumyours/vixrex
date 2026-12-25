import { resolveGoogleAccessTokenFromEnv } from "./googleAuthPriz";

const SEARCH_CONSOLE_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const TIMEOUT_MS = 10_000;

type YapilandirmaDurumu = { durum: "yapilandirilmadi" } | { durum: "hata"; kod: string };
type BasariliDurum<T extends Record<string, unknown>> = { durum: "ok" } & T;

type EskiBasari<T> = { ok: true; durum: "hazir"; veri: T };
type EskiHata =
  | { ok: false; durum: "yapilandirilmadi" }
  | { ok: false; durum: "gecersiz_girdi"; hata: string }
  | { ok: false; durum: "hata"; status: number; hata: string };

function temizMetin(deger: unknown): string {
  return typeof deger === "string" ? deger.trim() : "";
}

function tarihGecerliMi(deger: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(deger) && !Number.isNaN(Date.parse(`${deger}T00:00:00Z`));
}

function tarihAraligiGecerliMi(startDate: string, endDate: string): boolean {
  if (!tarihGecerliMi(startDate) || !tarihGecerliMi(endDate)) return false;
  return Date.parse(`${startDate}T00:00:00Z`) <= Date.parse(`${endDate}T00:00:00Z`);
}

function httpUrlGecerliMi(deger: string): boolean {
  try {
    const url = new URL(deger);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

async function tokenAl(env: NodeJS.ProcessEnv | Record<string, string | undefined>): Promise<string | null> {
  const sonuc = await resolveGoogleAccessTokenFromEnv(env, {
    scope: SEARCH_CONSOLE_SCOPE,
    serviceAccountJsonEnvNames: [
      "GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON",
      "GOOGLE_SERVICE_ACCOUNT_JSON",
    ],
    directTokenEnvName: "GOOGLE_SEARCH_CONSOLE_ACCESS_TOKEN",
    developerEmailEnvName: "GOOGLE_SEARCH_CONSOLE_DEVELOPER_EMAIL",
    timeoutMs: TIMEOUT_MS,
  });
  return sonuc?.accessToken ?? null;
}

function siteUrlCoz(args: { siteUrl?: string; env?: NodeJS.ProcessEnv | Record<string, string | undefined> }): string {
  return temizMetin(args.siteUrl) || temizMetin(args.env?.GOOGLE_SEARCH_CONSOLE_SITE_URL);
}

export function searchConsoleYapilandirmasiVarMi(env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): boolean {
  const dogrudan = temizMetin(env.GOOGLE_SEARCH_CONSOLE_ACCESS_TOKEN);
  if (dogrudan) return true;
  const sa = temizMetin(env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON) || temizMetin(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  return sa.length > 0;
}

export async function fetchSearchConsoleSearchAnalytics(args: {
  siteUrl: string;
  startDate: string;
  endDate: string;
  dimensions?: string[];
  rowLimit?: number;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): Promise<YapilandirmaDurumu | BasariliDurum<{ satirlar: unknown[]; yanit: unknown }>> {
  const env = args.env ?? process.env;
  const siteUrl = temizMetin(args.siteUrl);
  if (!siteUrl) return { durum: "hata", kod: "gecersiz_site_url" };
  const token = await tokenAl(env);
  if (!token) return { durum: "yapilandirilmadi" };
  try {
    const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`;
    const yanit = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        startDate: args.startDate,
        endDate: args.endDate,
        dimensions: Array.isArray(args.dimensions) ? args.dimensions : ["query"],
        rowLimit: typeof args.rowLimit === "number" ? args.rowLimit : 25,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!yanit.ok) {
      return { durum: "hata", kod: `http_${yanit.status}` };
    }
    const veri = (await yanit.json().catch(() => ({}))) as { rows?: unknown[] };
    return { durum: "ok", satirlar: Array.isArray(veri.rows) ? veri.rows : [], yanit: veri };
  } catch {
    return { durum: "hata", kod: "istek_basarisiz" };
  }
}

export async function querySearchConsoleAnalytics(args: {
  siteUrl?: string;
  startDate: string;
  endDate: string;
  dimensions?: string[];
  rowLimit?: number;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): Promise<EskiBasari<Record<string, unknown>> | EskiHata> {
  const env = args.env ?? ({} as NodeJS.ProcessEnv);
  const explicitSiteUrl = temizMetin(args.siteUrl);
  const siteUrl = siteUrlCoz({ siteUrl: args.siteUrl, env });
  const token = await tokenAl(env);
  if (!siteUrl || !token) {
    if (explicitSiteUrl.length === 0) return { ok: false, durum: "yapilandirilmadi" };
    return { ok: false, durum: "yapilandirilmadi" };
  }
  const startDate = temizMetin(args.startDate);
  const endDate = temizMetin(args.endDate);
  if (!tarihAraligiGecerliMi(startDate, endDate)) {
    return { ok: false, durum: "gecersiz_girdi", hata: "gecersiz_tarih_araligi" };
  }
  try {
    const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`;
    const yanit = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        startDate,
        endDate,
        dimensions: Array.isArray(args.dimensions) ? args.dimensions : ["query"],
        rowLimit: typeof args.rowLimit === "number" ? args.rowLimit : 25,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!yanit.ok) {
      return { ok: false, durum: "hata", status: yanit.status, hata: `search_console_http_${yanit.status}` };
    }
    const veri = (await yanit.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: true, durum: "hazir", veri };
  } catch {
    return { ok: false, durum: "hata", status: 0, hata: "search_console_baglantisi_basarisiz" };
  }
}

export async function inspectSearchConsoleUrl(args: {
  siteUrl?: string;
  inspectionUrl: string;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): Promise<EskiBasari<Record<string, unknown>> | EskiHata | YapilandirmaDurumu | BasariliDurum<{ sonuc: unknown }>> {
  const env = args.env ?? process.env;
  const explicitSiteUrl = temizMetin(args.siteUrl);
  const siteUrl = siteUrlCoz({ siteUrl: args.siteUrl, env });
  const inspectionUrl = temizMetin(args.inspectionUrl);
  const token = await tokenAl(env);
  const compat = explicitSiteUrl.length === 0;
  if (!siteUrl || !token) {
    if (explicitSiteUrl.length === 0) return { ok: false, durum: "yapilandirilmadi" };
    return { durum: "yapilandirilmadi" };
  }
  if (!inspectionUrl || !httpUrlGecerliMi(inspectionUrl)) {
    if (compat) return { ok: false, durum: "gecersiz_girdi", hata: "gecersiz_inspection_url" };
    return { durum: "hata", kod: "gecersiz_parametre" };
  }
  try {
    const yanit = await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inspectionUrl,
        siteUrl,
        languageCode: "tur",
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!yanit.ok) {
      if (compat) return { ok: false, durum: "hata", status: yanit.status, hata: `search_console_http_${yanit.status}` };
      return { durum: "hata", kod: `http_${yanit.status}` };
    }
    const veri = (await yanit.json().catch(() => ({}))) as {
      inspectionResult?: { indexStatusResult?: Record<string, unknown> };
    };
    const indexStatus = veri.inspectionResult?.indexStatusResult ?? {};
    if (compat) return { ok: true, durum: "hazir", veri: indexStatus };
    return { durum: "ok", sonuc: veri };
  } catch {
    if (compat) return { ok: false, durum: "hata", status: 0, hata: "search_console_baglantisi_basarisiz" };
    return { durum: "hata", kod: "istek_basarisiz" };
  }
}

export async function listSearchConsoleSitemaps(args: {
  siteUrl?: string;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): Promise<EskiBasari<unknown[]> | EskiHata | YapilandirmaDurumu | BasariliDurum<{ sitemap: unknown[]; yanit: unknown }>> {
  const env = args.env ?? process.env;
  const explicitSiteUrl = temizMetin(args.siteUrl);
  const siteUrl = siteUrlCoz({ siteUrl: args.siteUrl, env });
  const token = await tokenAl(env);
  const compat = explicitSiteUrl.length === 0;
  if (!siteUrl || !token) return { ok: false, durum: "yapilandirilmadi" };
  try {
    const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/sitemaps`;
    const yanit = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!yanit.ok) {
      if (compat) return { ok: false, durum: "hata", status: yanit.status, hata: `search_console_http_${yanit.status}` };
      return { durum: "hata", kod: `http_${yanit.status}` };
    }
    const veri = (await yanit.json().catch(() => ({}))) as { sitemap?: unknown[] };
    const sitemap = Array.isArray(veri.sitemap) ? veri.sitemap : [];
    if (compat) return { ok: true, durum: "hazir", veri: sitemap };
    return { durum: "ok", sitemap, yanit: veri };
  } catch {
    if (compat) return { ok: false, durum: "hata", status: 0, hata: "search_console_baglantisi_basarisiz" };
    return { durum: "hata", kod: "istek_basarisiz" };
  }
}

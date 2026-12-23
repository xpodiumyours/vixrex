import { JWT, gaxios } from "google-auth-library";

export const SEARCH_CONSOLE_READONLY_SCOPE =
  "https://www.googleapis.com/auth/webmasters.readonly";
export const SEARCH_CONSOLE_WRITE_SCOPE = "https://www.googleapis.com/auth/webmasters";
export const SEARCH_CONSOLE_API_TIMEOUT_MS = 10_000;

const SEARCH_CONSOLE_RETRY_MAKS = 2;
const SEARCH_CONSOLE_RETRY_TABAN_MS = 250;
const SEARCH_CONSOLE_RETRY_TAVAN_MS = 2_000;
const SITE_URL_RE = /^(?:https:\/\/|sc-domain:)[^\s<>"'`\\]{1,250}$/;
const TARIH_RE = /^\d{4}-\d{2}-\d{2}$/;
const YOL_ONEK_RE = /^\/[A-Za-z0-9._~\-/]*$/;
const GECERLI_BOYUTLAR = ["query", "page", "country", "device", "date"] as const;

export type SearchConsoleBoyut = (typeof GECERLI_BOYUTLAR)[number];

export interface SearchConsoleSorguGirdisi {
  baslangicTarihi: string;
  bitisTarihi: string;
  boyutlar?: SearchConsoleBoyut[];
  yolOneki?: string;
  satirLimiti?: number;
  siteUrl?: string;
  env?: NodeJS.ProcessEnv;
}

export interface SearchConsoleSorguSatiri {
  anahtarlar: string[];
  tiklama: number;
  gosterim: number;
  ctr: number;
  ortalamaPozisyon: number;
}

export type SearchConsoleSorguSonucu =
  | { ok: true; satirlar: SearchConsoleSorguSatiri[] }
  | {
      ok: false;
      sebep: "HTTP_ERROR" | "AG_HATASI" | "GECERSIZ_GIRDI";
      status: number | null;
    };

export type SearchConsoleIslemSonucu =
  | { ok: true; status: number }
  | {
      ok: false;
      sebep: "HTTP_ERROR" | "AG_HATASI" | "GECERSIZ_GIRDI";
      status: number | null;
    };

export type SearchConsoleDenetimSonucu =
  | {
      ok: true;
      verdict: string;
      coverageState: string;
      lastCrawlTime: string | null;
    }
  | {
      ok: false;
      sebep: "HTTP_ERROR" | "AG_HATASI" | "GECERSIZ_GIRDI";
      status: number | null;
    };

interface SearchConsoleServisHesabi {
  client_email: string;
  private_key: string;
}

const searchConsoleJetonOnbellegi = new Map<
  string,
  { accessToken: string; expiresAtMs: number }
>();

export function resetSearchConsoleAuthCacheForTests(): void {
  searchConsoleJetonOnbellegi.clear();
}

export function normalizeSearchConsoleSiteUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const temiz = raw.trim();
  if (!temiz || !SITE_URL_RE.test(temiz)) return null;
  if (temiz.includes("..") || temiz.includes("@")) return null;
  return temiz;
}

function normalizeHttpsUrl(raw: unknown, maksUzunluk = 2000): string | null {
  if (typeof raw !== "string") return null;
  const temiz = raw.trim();
  if (!temiz || temiz.length > maksUzunluk) return null;
  try {
    const url = new URL(temiz);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function normalizeYolOneki(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const temiz = raw.trim();
  if (!temiz || temiz.length > 200 || !YOL_ONEK_RE.test(temiz)) return null;
  if (temiz.includes("..")) return null;
  return temiz;
}

export function parseSearchConsoleServiceAccountJson(
  raw: string,
): SearchConsoleServisHesabi | null {
  const temiz = raw.trim();
  if (!temiz) return null;
  try {
    const cozulmus = temiz.startsWith("{")
      ? temiz
      : Buffer.from(temiz, "base64").toString("utf8");
    const veri = JSON.parse(cozulmus) as Record<string, unknown>;
    const clientEmail =
      typeof veri.client_email === "string" ? veri.client_email.trim() : "";
    const privateKey =
      typeof veri.private_key === "string"
        ? veri.private_key.replace(/\\n/g, "\n").trim()
        : "";
    if (!clientEmail || !privateKey.includes("PRIVATE KEY")) return null;
    return { client_email: clientEmail, private_key: privateKey };
  } catch {
    return null;
  }
}

function servisHesabiniCoz(env: NodeJS.ProcessEnv): SearchConsoleServisHesabi | null {
  const raw = (
    env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON ??
    env.GOOGLE_SERVICE_ACCOUNT_JSON ??
    ""
  ).trim();
  if (raw) return parseSearchConsoleServiceAccountJson(raw);
  const clientEmail = (
    env.GOOGLE_SEARCH_CONSOLE_CLIENT_EMAIL ??
    env.GOOGLE_SERVICE_ACCOUNT_EMAIL ??
    ""
  ).trim();
  const privateKey = (
    env.GOOGLE_SEARCH_CONSOLE_PRIVATE_KEY ??
    env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ??
    ""
  )
    .replace(/\\n/g, "\n")
    .trim();
  if (!clientEmail || !privateKey.includes("PRIVATE KEY")) return null;
  return { client_email: clientEmail, private_key: privateKey };
}

export function hasSearchConsoleCredentialsFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if ((env.GOOGLE_SEARCH_CONSOLE_ACCESS_TOKEN ?? "").trim()) return true;
  return servisHesabiniCoz(env) !== null;
}

function searchConsoleTransporter(): gaxios.Gaxios {
  return new gaxios.Gaxios({
    fetchImplementation: (...args: Parameters<typeof fetch>) => fetch(...args),
  });
}

async function searchConsoleJetonuAl(
  env: NodeJS.ProcessEnv,
  scope: string,
): Promise<string | null> {
  const dogrudan = (env.GOOGLE_SEARCH_CONSOLE_ACCESS_TOKEN ?? "").trim();
  if (dogrudan) return dogrudan;
  const servisHesabi = servisHesabiniCoz(env);
  if (!servisHesabi) return null;
  const onbellekAnahtari = `${servisHesabi.client_email}:${scope}`;
  const onbellek = searchConsoleJetonOnbellegi.get(onbellekAnahtari);
  if (onbellek && Date.now() + 60_000 < onbellek.expiresAtMs) {
    return onbellek.accessToken;
  }
  try {
    const istemci = new JWT({
      email: servisHesabi.client_email,
      key: servisHesabi.private_key,
      scopes: [scope],
      transporter: searchConsoleTransporter(),
    });
    const kimlik = await istemci.authorize();
    const accessToken =
      typeof kimlik.access_token === "string" ? kimlik.access_token.trim() : "";
    if (!accessToken) return null;
    const expiresAtMs =
      typeof kimlik.expiry_date === "number" && Number.isFinite(kimlik.expiry_date)
        ? kimlik.expiry_date
        : Date.now() + 3600_000;
    searchConsoleJetonOnbellegi.set(onbellekAnahtari, { accessToken, expiresAtMs });
    return accessToken;
  } catch (err) {
    console.error(
      "[searchConsolePriz] servis hesabi jetonu alinamadi",
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}

function retryAfterBeklemeMs(res: Response): number | null {
  const ham = res.headers.get("retry-after")?.trim();
  if (!ham) return null;
  if (/^\d+$/.test(ham)) return Number(ham) * 1000;
  const zaman = Date.parse(ham);
  return Number.isFinite(zaman) ? Math.max(0, zaman - Date.now()) : null;
}

async function searchConsoleFetch(
  url: string,
  init: RequestInit,
): Promise<Response> {
  let deneme = 0;
  for (;;) {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(SEARCH_CONSOLE_API_TIMEOUT_MS),
    });
    if ((res.status !== 429 && res.status !== 503) || deneme >= SEARCH_CONSOLE_RETRY_MAKS) {
      return res;
    }
    const bekleme = Math.min(
      SEARCH_CONSOLE_RETRY_TAVAN_MS,
      retryAfterBeklemeMs(res) ?? SEARCH_CONSOLE_RETRY_TABAN_MS * 2 ** deneme,
    );
    deneme += 1;
    if (bekleme > 0) await new Promise((coz) => setTimeout(coz, bekleme));
  }
}

function hataSonucu(
  err: unknown,
): { ok: false; sebep: "AG_HATASI"; status: null } {
  console.error(
    "[searchConsolePriz] Google Search Console istegi basarisiz",
    err instanceof Error ? err.message : String(err),
  );
  return { ok: false, sebep: "AG_HATASI", status: null };
}

export async function searchConsoleSorgula(
  girdi: SearchConsoleSorguGirdisi,
): Promise<SearchConsoleSorguSonucu | null> {
  const env = girdi.env ?? process.env;
  const siteUrl = normalizeSearchConsoleSiteUrl(
    girdi.siteUrl ?? env.GOOGLE_SEARCH_CONSOLE_SITE_URL,
  );
  if (!siteUrl) return null;
  const baslangicTarihi = String(girdi.baslangicTarihi ?? "").trim();
  const bitisTarihi = String(girdi.bitisTarihi ?? "").trim();
  if (
    !TARIH_RE.test(baslangicTarihi) ||
    !TARIH_RE.test(bitisTarihi) ||
    baslangicTarihi > bitisTarihi
  ) {
    return { ok: false, sebep: "GECERSIZ_GIRDI", status: null };
  }
  const boyutlar = Array.from(
    new Set(
      (girdi.boyutlar ?? ["query", "page"]).filter((boyut) =>
        (GECERLI_BOYUTLAR as readonly string[]).includes(boyut),
      ),
    ),
  );
  if (boyutlar.length === 0) {
    return { ok: false, sebep: "GECERSIZ_GIRDI", status: null };
  }
  const yolOneki =
    girdi.yolOneki === undefined ? null : normalizeYolOneki(girdi.yolOneki);
  if (girdi.yolOneki !== undefined && !yolOneki) {
    return { ok: false, sebep: "GECERSIZ_GIRDI", status: null };
  }
  const satirLimiti = Math.min(
    25_000,
    Math.max(1, Math.trunc(girdi.satirLimiti ?? 100) || 100),
  );
  const jeton = await searchConsoleJetonuAl(env, SEARCH_CONSOLE_READONLY_SCOPE);
  if (!jeton) return null;

  const govde: Record<string, unknown> = {
    startDate: baslangicTarihi,
    endDate: bitisTarihi,
    dimensions: boyutlar,
    rowLimit: satirLimiti,
    ...(yolOneki
      ? {
          dimensionFilterGroups: [
            {
              filters: [
                { dimension: "page", operator: "contains", expression: yolOneki },
              ],
            },
          ],
        }
      : {}),
  };

  try {
    const res = await searchConsoleFetch(
      `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jeton}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(govde),
      },
    );
    if (!res.ok) {
      return { ok: false, sebep: "HTTP_ERROR", status: res.status };
    }
    const veri = (await res.json()) as { rows?: unknown };
    const satirlar: SearchConsoleSorguSatiri[] = [];
    if (Array.isArray(veri.rows)) {
      for (const ham of veri.rows) {
        if (!ham || typeof ham !== "object") continue;
        const satir = ham as Record<string, unknown>;
        const anahtarlar = Array.isArray(satir.keys)
          ? satir.keys.filter((k): k is string => typeof k === "string")
          : [];
        const sayiya = (deger: unknown) => {
          const sayi = Number(deger);
          return Number.isFinite(sayi) ? sayi : 0;
        };
        satirlar.push({
          anahtarlar,
          tiklama: sayiya(satir.clicks),
          gosterim: sayiya(satir.impressions),
          ctr: sayiya(satir.ctr),
          ortalamaPozisyon: sayiya(satir.position),
        });
      }
    }
    return { ok: true, satirlar };
  } catch (err) {
    return hataSonucu(err);
  }
}

export async function searchConsoleSiteHaritasiBildir(girdi: {
  siteHaritasiUrl: string;
  siteUrl?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<SearchConsoleIslemSonucu | null> {
  const env = girdi.env ?? process.env;
  const siteUrl = normalizeSearchConsoleSiteUrl(
    girdi.siteUrl ?? env.GOOGLE_SEARCH_CONSOLE_SITE_URL,
  );
  if (!siteUrl) return null;
  const siteHaritasiUrl = normalizeHttpsUrl(girdi.siteHaritasiUrl);
  if (!siteHaritasiUrl) {
    return { ok: false, sebep: "GECERSIZ_GIRDI", status: null };
  }
  const jeton = await searchConsoleJetonuAl(env, SEARCH_CONSOLE_WRITE_SCOPE);
  if (!jeton) return null;

  try {
    const res = await searchConsoleFetch(
      `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/sitemaps/${encodeURIComponent(siteHaritasiUrl)}`,
      {
        method: "PUT",
        headers: { Authorization: `Bearer ${jeton}` },
      },
    );
    if (!res.ok) {
      return { ok: false, sebep: "HTTP_ERROR", status: res.status };
    }
    return { ok: true, status: res.status };
  } catch (err) {
    return hataSonucu(err);
  }
}

export async function searchConsoleUrlDenetle(girdi: {
  denetlenecekUrl: string;
  siteUrl?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<SearchConsoleDenetimSonucu | null> {
  const env = girdi.env ?? process.env;
  const siteUrl = normalizeSearchConsoleSiteUrl(
    girdi.siteUrl ?? env.GOOGLE_SEARCH_CONSOLE_SITE_URL,
  );
  if (!siteUrl) return null;
  const denetlenecekUrl = normalizeHttpsUrl(girdi.denetlenecekUrl);
  if (!denetlenecekUrl) {
    return { ok: false, sebep: "GECERSIZ_GIRDI", status: null };
  }
  const jeton = await searchConsoleJetonuAl(env, SEARCH_CONSOLE_READONLY_SCOPE);
  if (!jeton) return null;

  try {
    const res = await searchConsoleFetch(
      "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jeton}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inspectionUrl: denetlenecekUrl,
          siteUrl,
          languageCode: "tr",
        }),
      },
    );
    if (!res.ok) {
      return { ok: false, sebep: "HTTP_ERROR", status: res.status };
    }
    const veri = (await res.json()) as {
      inspectionResult?: {
        indexStatusResult?: {
          verdict?: unknown;
          coverageState?: unknown;
          lastCrawlTime?: unknown;
        };
      };
    };
    const durum = veri.inspectionResult?.indexStatusResult;
    return {
      ok: true,
      verdict: typeof durum?.verdict === "string" ? durum.verdict : "",
      coverageState:
        typeof durum?.coverageState === "string" ? durum.coverageState : "",
      lastCrawlTime:
        typeof durum?.lastCrawlTime === "string" ? durum.lastCrawlTime : null,
    };
  } catch (err) {
    return hataSonucu(err);
  }
}

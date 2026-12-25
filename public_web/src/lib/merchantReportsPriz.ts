import { resolveGoogleAccessTokenFromEnv } from "./googleAuthPriz";

const MERCHANT_SCOPE = "https://www.googleapis.com/auth/content";
const TIMEOUT_MS = 10_000;

type YapilandirmaDurumu =
  | { durum: "kapali" }
  | { durum: "yapilandirilmadi" }
  | { durum: "hata"; kod: string };
type BasariliDurum<T extends Record<string, unknown>> = { durum: "ok" } & T;

type EskiSonuc =
  | { ok: true; durum: "hazir"; results?: unknown[]; nextPageToken?: string; veri?: unknown }
  | { ok: false; durum: "kapali" | "yapilandirilmadi" }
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

function hesapIdGecerliMi(deger: string): boolean {
  return /^\d{5,20}$/.test(deger);
}

function hesapIdCoz(accountId: unknown, env: NodeJS.ProcessEnv | Record<string, string | undefined>): string {
  const ham = temizMetin(accountId) || temizMetin(env.GOOGLE_MERCHANT_ACCOUNT_ID);
  return ham.replace(/^accounts\//, "");
}

export function isMerchantReportsFeatureEnabled(env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): boolean {
  const deger = temizMetin(env.GOOGLE_MERCHANT_REPORTS_ENABLED).toLowerCase();
  return deger === "true" || deger === "1";
}

export function merchantReportsYapilandirmasiDurumu(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): "kapali" | "yapilandirilmadi" | "hazir" {
  if (!isMerchantReportsFeatureEnabled(env)) return "kapali";
  const hesap = temizMetin(env.GOOGLE_MERCHANT_ACCOUNT_ID).replace(/^accounts\//, "");
  if (!hesap || !hesapIdGecerliMi(hesap)) return "yapilandirilmadi";
  return "hazir";
}

async function tokenAl(env: NodeJS.ProcessEnv | Record<string, string | undefined>): Promise<string | null> {
  const sonuc = await resolveGoogleAccessTokenFromEnv(env as NodeJS.ProcessEnv, {
    scope: MERCHANT_SCOPE,
    serviceAccountJsonEnvNames: ["GOOGLE_MERCHANT_SERVICE_ACCOUNT_JSON", "GOOGLE_SERVICE_ACCOUNT_JSON"],
    refreshTokenEnvName: "GOOGLE_MERCHANT_REFRESH_TOKEN",
    clientIdEnvName: "GOOGLE_MERCHANT_CLIENT_ID",
    clientSecretEnvName: "GOOGLE_MERCHANT_CLIENT_SECRET",
    directTokenEnvName: "GOOGLE_MERCHANT_ACCESS_TOKEN",
    developerEmailEnvName: "GOOGLE_MERCHANT_DEVELOPER_EMAIL",
    timeoutMs: TIMEOUT_MS,
  });
  return temizMetin(sonuc?.accessToken) || null;
}

async function raporAra(args: {
  accountId?: string;
  query: string;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): Promise<EskiSonuc> {
  const env = args.env ?? process.env;
  if (!isMerchantReportsFeatureEnabled(env)) return { ok: false, durum: "kapali" };
  const accountId = hesapIdCoz(args.accountId, env);
  if (!hesapIdGecerliMi(accountId)) return { ok: false, durum: "yapilandirilmadi" };
  const token = await tokenAl(env);
  if (!token) return { ok: false, durum: "yapilandirilmadi" };
  try {
    const yanit = await fetch(
      `https://merchantapi.googleapis.com/reports/v1/accounts/${encodeURIComponent(accountId)}/reports:search`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: args.query }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!yanit.ok) {
      return { ok: false, durum: "hata", status: yanit.status, hata: `merchant_reports_http_${yanit.status}` };
    }
    const veri = (await yanit.json().catch(() => ({}))) as { results?: unknown[]; nextPageToken?: string };
    return {
      ok: true,
      durum: "hazir",
      results: Array.isArray(veri.results) ? veri.results : [],
      nextPageToken: typeof veri.nextPageToken === "string" ? veri.nextPageToken : undefined,
      veri,
    };
  } catch {
    return { ok: false, durum: "hata", status: 0, hata: "merchant_reports_baglantisi_basarisiz" };
  }
}

export async function searchMerchantReportsV1(args: {
  accountId?: string;
  query: string;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): Promise<EskiSonuc> {
  return raporAra(args);
}

export async function fetchMerchantProductIssuesReport(args: {
  accountId?: string;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): Promise<EskiSonuc> {
  return raporAra({
    accountId: args.accountId,
    env: args.env,
    query: "SELECT product_view.offer_id, product_view.id, product_view.aggregated_reporting_context_status FROM product_view",
  });
}

export async function fetchMerchantProductPerformanceReport(args: {
  accountId?: string;
  startDate: string;
  endDate: string;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): Promise<EskiSonuc> {
  const startDate = temizMetin(args.startDate);
  const endDate = temizMetin(args.endDate);
  if (!tarihAraligiGecerliMi(startDate, endDate)) {
    return { ok: false, durum: "gecersiz_girdi", hata: "gecersiz_tarih_araligi" };
  }
  const query = `SELECT segments.offer_id, metrics.clicks, metrics.impressions FROM product_performance_view WHERE segments.date BETWEEN '${startDate}' AND '${endDate}'`;
  return raporAra({
    accountId: args.accountId,
    env: args.env,
    query,
  });
}

export async function fetchMerchantPerformanceReport(args: {
  query: string;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): Promise<YapilandirmaDurumu | BasariliDurum<{ sonuc: unknown }>> {
  const env = args.env ?? process.env;
  const durum = merchantReportsYapilandirmasiDurumu(env);
  if (durum === "kapali") return { durum: "kapali" };
  if (durum === "yapilandirilmadi") return { durum: "yapilandirilmadi" };

  const accountId = temizMetin(env.GOOGLE_MERCHANT_ACCOUNT_ID).replace(/^accounts\//, "");
  if (!hesapIdGecerliMi(accountId)) return { durum: "yapilandirilmadi" };
  const token = await tokenAl(env);
  if (!token) return { durum: "yapilandirilmadi" };

  try {
    const yanit = await fetch(
      `https://merchantapi.googleapis.com/reports/v1/accounts/${encodeURIComponent(accountId)}/reports:search`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: args.query }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!yanit.ok) {
      return { durum: "hata", kod: `http_${yanit.status}` };
    }
    const veri = (await yanit.json().catch(() => ({}))) as unknown;
    return { durum: "ok", sonuc: veri };
  } catch {
    return { durum: "hata", kod: "istek_basarisiz" };
  }
}

import { resolveGoogleMerchantAccessTokenFromEnv } from "./googleMerchantLocalInventory";

export const MERCHANT_REPORTS_API_TIMEOUT_MS = 10_000;

const MERCHANT_REPORTS_RETRY_MAKS = 2;
const MERCHANT_REPORTS_RETRY_TABAN_MS = 250;
const MERCHANT_REPORTS_RETRY_TAVAN_MS = 2_000;
const TARIH_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAGAZA_KODU_RE = /^[A-Za-z0-9_-]{1,40}$/;
const MARKA_RE = /^[\p{L}\p{N} ._-]{1,80}$/u;

export interface MerchantRaporSorguGirdisi {
  baslangicTarihi: string;
  bitisTarihi: string;
  storeCode?: string;
  marka?: string;
  limit?: number;
  accountId?: string;
  env?: NodeJS.ProcessEnv;
}

export interface MerchantRaporSatiri {
  offerId: string;
  baslik: string;
  gosterim: number;
  tiklama: number;
}

export type MerchantRaporSonucu =
  | { ok: true; satirlar: MerchantRaporSatiri[] }
  | {
      ok: false;
      sebep: "HTTP_ERROR" | "AG_HATASI" | "GECERSIZ_GIRDI";
      status: number | null;
    };

function retryAfterBeklemeMs(res: Response): number | null {
  const ham = res.headers.get("retry-after")?.trim();
  if (!ham) return null;
  if (/^\d+$/.test(ham)) return Number(ham) * 1000;
  const zaman = Date.parse(ham);
  return Number.isFinite(zaman) ? Math.max(0, zaman - Date.now()) : null;
}

async function merchantReportsFetch(
  url: string,
  init: RequestInit,
): Promise<Response> {
  let deneme = 0;
  for (;;) {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(MERCHANT_REPORTS_API_TIMEOUT_MS),
    });
    if ((res.status !== 429 && res.status !== 503) || deneme >= MERCHANT_REPORTS_RETRY_MAKS) {
      return res;
    }
    const bekleme = Math.min(
      MERCHANT_REPORTS_RETRY_TAVAN_MS,
      retryAfterBeklemeMs(res) ?? MERCHANT_REPORTS_RETRY_TABAN_MS * 2 ** deneme,
    );
    deneme += 1;
    if (bekleme > 0) await new Promise((coz) => setTimeout(coz, bekleme));
  }
}

function sayiDegeri(deger: unknown): number {
  const sayi = Number(deger);
  return Number.isFinite(sayi) ? sayi : 0;
}

function metinDegeri(deger: unknown): string {
  return typeof deger === "string" ? deger.trim() : "";
}

export function merchantRaporSorgusuKur(girdi: {
  baslangicTarihi: string;
  bitisTarihi: string;
  storeCode?: string;
  marka?: string;
  limit?: number;
}): string | null {
  const baslangicTarihi = String(girdi.baslangicTarihi ?? "").trim();
  const bitisTarihi = String(girdi.bitisTarihi ?? "").trim();
  if (
    !TARIH_RE.test(baslangicTarihi) ||
    !TARIH_RE.test(bitisTarihi) ||
    baslangicTarihi > bitisTarihi
  ) {
    return null;
  }
  const kosullar = [`date BETWEEN '${baslangicTarihi}' AND '${bitisTarihi}'`];
  if (girdi.storeCode !== undefined) {
    const storeCode = String(girdi.storeCode).trim();
    if (!MAGAZA_KODU_RE.test(storeCode)) return null;
    kosullar.push(`offer_id LIKE '${storeCode}%'`);
  }
  if (girdi.marka !== undefined) {
    const marka = String(girdi.marka).trim();
    if (!MARKA_RE.test(marka)) return null;
    kosullar.push(`brand = '${marka}'`);
  }
  const limit = Math.min(1000, Math.max(1, Math.trunc(girdi.limit ?? 100) || 100));
  return `SELECT offer_id, title, clicks, impressions FROM product_performance_view WHERE ${kosullar.join(
    " AND ",
  )} ORDER BY impressions DESC LIMIT ${limit}`;
}

export async function merchantPerformansRaporuOku(
  girdi: MerchantRaporSorguGirdisi,
): Promise<MerchantRaporSonucu | null> {
  const env = girdi.env ?? process.env;
  const accountId = (girdi.accountId ?? env.GOOGLE_MERCHANT_ACCOUNT_ID ?? "")
    .trim()
    .replace(/^accounts\//, "");
  if (!/^\d+$/.test(accountId)) return null;
  const sorgu = merchantRaporSorgusuKur(girdi);
  if (!sorgu) {
    return { ok: false, sebep: "GECERSIZ_GIRDI", status: null };
  }
  const kimlik = await resolveGoogleMerchantAccessTokenFromEnv(env);
  if (!kimlik?.accessToken) return null;

  try {
    const res = await merchantReportsFetch(
      `https://merchantapi.googleapis.com/reports/v1/accounts/${accountId}/reports:search`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${kimlik.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: sorgu }),
      },
    );
    if (!res.ok) {
      return { ok: false, sebep: "HTTP_ERROR", status: res.status };
    }
    const veri = (await res.json()) as { results?: unknown };
    const satirlar: MerchantRaporSatiri[] = [];
    if (Array.isArray(veri.results)) {
      for (const ham of veri.results) {
        if (!ham || typeof ham !== "object") continue;
        const kayit = ham as Record<string, unknown>;
        const ic =
          kayit.productPerformanceView && typeof kayit.productPerformanceView === "object"
            ? (kayit.productPerformanceView as Record<string, unknown>)
            : kayit;
        const offerId = metinDegeri(ic.offerId ?? ic.offer_id);
        if (!offerId) continue;
        satirlar.push({
          offerId,
          baslik: metinDegeri(ic.title),
          gosterim: sayiDegeri(ic.impressions),
          tiklama: sayiDegeri(ic.clicks),
        });
      }
    }
    return { ok: true, satirlar };
  } catch (err) {
    console.error(
      "[merchantReportsPriz] Merchant rapor istegi basarisiz",
      err instanceof Error ? err.message : String(err),
    );
    return { ok: false, sebep: "AG_HATASI", status: null };
  }
}

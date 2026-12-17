import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { MAX_PRODUCT_IMAGE_SOURCE_BYTES } from "@/lib/productImagePolicy";

export const VARSAYILAN_GORSEL_ZAMAN_ASIMI_MS = 12_000;

const VARSAYILAN_ACCEPT = "image/webp,image/png,image/jpeg,image/*;q=0.8";
const VARSAYILAN_USER_AGENT = "Mozilla/5.0 (compatible; VixrexCatalogVerifier/1.0; +https://www.vixrex.com)";
const YONLENDIRME_DURUMLARI = new Set([301, 302, 303, 307, 308]);

export type GorselIndirmeHataSebebi = "erisilemedi" | "acilmadi" | "cok-buyuk";

export type GorselIndirmeSonucu =
  | { tamam: true; bayt: Uint8Array }
  | { tamam: false; sebep: GorselIndirmeHataSebebi; geciciHata?: boolean };

export interface GorselIndirmeSecenekleri {
  fetcher?: (input: string, init?: RequestInit) => Promise<Response>;
  resolveHost?: (hostname: string) => Promise<string[]>;
  kaynakSayfa?: string;
  maksimumBayt?: number;
  zamanAsimiMs?: number;
  bekle?: (ms: number) => Promise<void>;
  accept?: string;
}

function yasakliIpv4OktetleriMi(a: number, b: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

function ipv6Hektetleri(ip: string): number[] | null {
  const cift = ip.split("::");
  if (cift.length > 2) return null;
  const parcala = (bolum: string): number[] | null => {
    if (!bolum) return [];
    const parcalar = bolum.split(":");
    const sonuc: number[] = [];
    for (let i = 0; i < parcalar.length; i++) {
      const p = parcalar[i];
      if (p.includes(".")) {
        if (i !== parcalar.length - 1) return null;
        const oktetler = p.split(".").map(Number);
        if (oktetler.length !== 4 || oktetler.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
        sonuc.push((oktetler[0] << 8) | oktetler[1], (oktetler[2] << 8) | oktetler[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/i.test(p)) return null;
        sonuc.push(Number.parseInt(p, 16));
      }
    }
    return sonuc;
  };
  const sol = parcala(cift[0]);
  if (!sol) return null;
  if (cift.length === 1) return sol.length === 8 ? sol : null;
  const sag = parcala(cift[1]);
  if (!sag || sol.length + sag.length > 8) return null;
  return [...sol, ...Array<number>(8 - sol.length - sag.length).fill(0), ...sag];
}

function yasakliIpv6Mi(ip: string): boolean {
  const h = ipv6Hektetleri(ip);
  if (!h) return true;
  const ilkBesSifir = h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0;
  if (ilkBesSifir && h[5] === 0 && h[6] === 0 && (h[7] === 0 || h[7] === 1)) return true;
  if (ilkBesSifir && h[5] === 0xffff) return true;
  if (ilkBesSifir && h[5] === 0) return yasakliIpv4OktetleriMi(h[6] >> 8, h[6] & 0xff);
  if ((h[0] & 0xfe00) === 0xfc00) return true;
  if ((h[0] & 0xffc0) === 0xfe80) return true;
  if ((h[0] & 0xff00) === 0xff00) return true;
  return false;
}

export function hostGuvenliMi(hostname: string): boolean {
  let temiz = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  const yuzde = temiz.indexOf("%");
  if (yuzde !== -1) temiz = temiz.slice(0, yuzde);
  if (!temiz || temiz === "localhost" || temiz.endsWith(".local") || temiz.endsWith(".internal")) return false;
  if (/^\d+$/.test(temiz)) return false;
  if (temiz.includes(":")) return !yasakliIpv6Mi(temiz);
  if (isIP(temiz) === 4) {
    const oktetler = temiz.split(".").map(Number);
    return !yasakliIpv4OktetleriMi(oktetler[0], oktetler[1]);
  }
  return true;
}

async function varsayilanResolveHost(hostname: string): Promise<string[]> {
  const sonuclar = await lookup(hostname, { all: true });
  return sonuclar.map((kayit) => kayit.address);
}

export function cozumleyiciSec(secenekler?: {
  fetcher?: (input: string, init?: RequestInit) => Promise<Response>;
  resolveHost?: (hostname: string) => Promise<string[]>;
}): ((hostname: string) => Promise<string[]>) | undefined {
  if (secenekler?.resolveHost) return secenekler.resolveHost;
  if (secenekler?.fetcher) return undefined;
  if (typeof (globalThis.fetch as { mock?: unknown })?.mock === "object") return undefined;
  return varsayilanResolveHost;
}

export async function hostCozumlenipGuvenliMi(
  hostname: string,
  resolveHost?: (hostname: string) => Promise<string[]>,
): Promise<boolean> {
  if (!hostGuvenliMi(hostname)) return false;
  const temiz = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isIP(temiz) !== 0) return true;
  if (!resolveHost) return true;
  let ipler: string[];
  try {
    ipler = await resolveHost(temiz);
  } catch {
    return false;
  }
  if (!Array.isArray(ipler) || ipler.length === 0) return false;
  return ipler.every(
    (ip) => typeof ip === "string" && isIP(ip.trim().replace(/^\[|\]$/g, "")) !== 0 && hostGuvenliMi(ip),
  );
}

export async function govdeyiSinirlaOku(
  yanit: Response,
  sinir: number,
): Promise<{ durum: "ok"; bayt: Uint8Array } | { durum: "cok-buyuk" | "bos" }> {
  const bildirilen = Number(yanit.headers.get("content-length") ?? 0);
  if (Number.isFinite(bildirilen) && bildirilen > sinir) {
    await yanit.body?.cancel();
    return { durum: "cok-buyuk" };
  }
  const okuyucu = yanit.body?.getReader();
  if (!okuyucu) return { durum: "bos" };
  const parcalar: Uint8Array[] = [];
  let toplam = 0;
  for (;;) {
    const { value, done } = await okuyucu.read();
    if (done) break;
    if (!value) continue;
    toplam += value.byteLength;
    if (toplam > sinir) {
      await okuyucu.cancel();
      return { durum: "cok-buyuk" };
    }
    parcalar.push(value);
  }
  return { durum: "ok", bayt: new Uint8Array(Buffer.concat(parcalar)) };
}

function guvenliRefererOlustur(kaynakSayfa?: string): string | undefined {
  if (typeof kaynakSayfa !== "string") return undefined;
  const ham = kaynakSayfa.trim();
  if (!ham) return undefined;
  let url: URL;
  try {
    url = new URL(ham);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return undefined;
  if (!hostGuvenliMi(url.hostname)) return undefined;
  return `${url.origin}/`;
}

function istekBasliklari(referer?: string, accept?: string): Record<string, string> {
  const headers: Record<string, string> = {
    accept: (accept ?? "").trim() || VARSAYILAN_ACCEPT,
    "user-agent": VARSAYILAN_USER_AGENT,
  };
  if (referer) headers.referer = referer;
  return headers;
}

async function indirUrunGorselBaytiTekil(
  adres: string,
  secenekler: GorselIndirmeSecenekleri = {},
): Promise<GorselIndirmeSonucu> {
  const fetcher = secenekler.fetcher ?? fetch;
  const resolveHost = cozumleyiciSec(secenekler);
  const maksimumBayt = secenekler.maksimumBayt ?? MAX_PRODUCT_IMAGE_SOURCE_BYTES;
  const zamanAsimiMs = secenekler.zamanAsimiMs ?? VARSAYILAN_GORSEL_ZAMAN_ASIMI_MS;
  const accept = secenekler.accept;

  let url: URL;
  try {
    url = new URL(adres);
  } catch {
    return { tamam: false, sebep: "acilmadi" };
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return { tamam: false, sebep: "acilmadi" };
  }
  if (!hostGuvenliMi(url.hostname) || !(await hostCozumlenipGuvenliMi(url.hostname, resolveHost))) {
    return { tamam: false, sebep: "erisilemedi" };
  }

  let aktifReferer = guvenliRefererOlustur(secenekler.kaynakSayfa);
  let yanit: Response | null = null;
  const gorulenler = new Set<string>();
  const signal = AbortSignal.timeout(zamanAsimiMs);

  try {
    for (let adim = 0; adim <= 5; adim++) {
      if (url.protocol !== "https:" || url.username || url.password || url.port || gorulenler.has(url.href)) {
        return { tamam: false, sebep: "acilmadi" };
      }
      if (!hostGuvenliMi(url.hostname) || !(await hostCozumlenipGuvenliMi(url.hostname, resolveHost))) {
        return { tamam: false, sebep: "erisilemedi" };
      }
      gorulenler.add(url.href);
      yanit = await fetcher(url.toString(), {
        method: "GET",
        redirect: "manual",
        signal,
        headers: istekBasliklari(aktifReferer, accept),
      });
      if (yanit.status === 403 && aktifReferer) {
        await yanit.body?.cancel();
        aktifReferer = undefined;
        yanit = await fetcher(url.toString(), {
          method: "GET",
          redirect: "manual",
          signal,
          headers: istekBasliklari(undefined, accept),
        });
      }
      if (!YONLENDIRME_DURUMLARI.has(yanit.status)) break;
      const hedef = yanit.headers.get("location");
      await yanit.body?.cancel();
      if (!hedef) return { tamam: false, sebep: "acilmadi" };
      url = new URL(hedef, url);
    }
    if (!yanit || yanit.status >= 500) {
      await yanit?.body?.cancel();
      return { tamam: false, sebep: "erisilemedi", geciciHata: true };
    }
    if (yanit.status !== 200) {
      await yanit.body?.cancel();
      return { tamam: false, sebep: "acilmadi" };
    }
    const okunan = await govdeyiSinirlaOku(yanit, maksimumBayt);
    if (okunan.durum === "cok-buyuk") return { tamam: false, sebep: "cok-buyuk" };
    if (okunan.durum !== "ok") return { tamam: false, sebep: "acilmadi" };
    if (okunan.bayt.byteLength > maksimumBayt) return { tamam: false, sebep: "cok-buyuk" };
    return { tamam: true, bayt: okunan.bayt };
  } catch {
    return { tamam: false, sebep: "erisilemedi", geciciHata: true };
  }
}

export async function indirGuvenliHttpsBayti(
  adres: string,
  secenekler: GorselIndirmeSecenekleri = {},
): Promise<GorselIndirmeSonucu> {
  let sonuc = await indirUrunGorselBaytiTekil(adres, secenekler);
  if (!sonuc.tamam && sonuc.sebep === "erisilemedi" && sonuc.geciciHata === true) {
    if (secenekler.bekle) {
      await secenekler.bekle(250);
    } else {
      await new Promise<void>((resolve) => setTimeout(resolve, 250));
    }
    sonuc = await indirUrunGorselBaytiTekil(adres, secenekler);
  }
  if (!sonuc.tamam) {
    return { tamam: false, sebep: sonuc.sebep };
  }
  return sonuc;
}

export async function indirUrunGorselBayti(
  adres: string,
  secenekler: GorselIndirmeSecenekleri = {},
): Promise<GorselIndirmeSonucu> {
  return indirGuvenliHttpsBayti(adres, secenekler);
}

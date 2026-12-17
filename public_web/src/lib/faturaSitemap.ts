import { gunzipSync } from "node:zlib";
import { alanAdiCikar, gorselAdaylariniSuz, kanonikUrunSayfasiUrl } from "@/lib/faturaUrunHazirlama";
import { indirGuvenliHttpsBayti, type GorselIndirmeSecenekleri } from "@/lib/urunGorselIndir";

const ROBOTS_MAKS_BAYT = 64 * 1024;
const SITEMAP_MAKS_BAYT = 5 * 1024 * 1024;
const DOSYA_ZAMAN_ASIMI_MS = 6_000;
const MARKA_ZAMAN_ASIMI_MS = 10_000;
const TOPLAM_ZAMAN_ASIMI_MS = 12_000;
const MAKS_ALT_SITEMAP = 5;
const MAKS_GORSELLI_KAYIT = 400;
const MARKA_MAKS_ADAY = 350;
const SATIR_BASI_TOP_ADAY = 8;

export interface SitemapUrunAdayi {
  katalog_no: number;
  loc: string;
  image_urls: string[];
}

export interface SitemapSatirAdayi {
  row_id: string;
  title: string;
  brand: string | null;
  model: string | null;
  barcode: string | null;
  variant: string | null;
  size: string | null;
}

type IndirSecenek = Pick<GorselIndirmeSecenekleri, "fetcher" | "resolveHost">;

function zamanAsimiIle<T>(soz: Promise<T>, ms: number, bos: T): Promise<T> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(bos), ms);
    soz.then((v) => {
      clearTimeout(t);
      resolve(v);
    }, () => {
      clearTimeout(t);
      resolve(bos);
    });
  });
}

function xmlMetniCoz(metin: string): string {
  return metin
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function etiketDegerleri(blok: string, etiket: string): string[] {
  const re = new RegExp(`<${etiket}[^>]*>([\\s\\S]*?)<\\/${etiket}>`, "gi");
  const sonuc: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(blok)) !== null) {
    const v = xmlMetniCoz(m[1] ?? "");
    if (v) sonuc.push(v);
  }
  return sonuc;
}

function ayniAlanMi(host: string, officialDomain: string): boolean {
  const h = alanAdiCikar(host);
  const d = alanAdiCikar(officialDomain);
  if (!h || !d) return false;
  return h === d || h.endsWith(`.${d}`);
}

function gecerliSitemapLocMi(aday: unknown, officialDomain: string): string | null {
  if (typeof aday !== "string") return null;
  const ham = aday.trim();
  if (!ham) return null;
  let url: URL;
  try {
    url = new URL(ham);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (!ayniAlanMi(url.hostname, officialDomain)) return null;
  return url.toString();
}

function xmlGuvenliMi(metin: string): boolean {
  const bas = metin.slice(0, 4000).toLowerCase();
  if (bas.includes("<!entity") || bas.includes("<!doctype")) return false;
  return true;
}

function htmlMi(metin: string, contentType: string): boolean {
  const ct = contentType.toLowerCase();
  if (ct.includes("text/html")) return true;
  const bas = metin.slice(0, 500).trim().toLowerCase();
  return bas.startsWith("<!doctype html") || bas.startsWith("<html") || bas.includes("<html");
}

function gzipMi(url: string, bayt: Uint8Array): boolean {
  if (/\.gz(?:$|[?#])/i.test(url)) return true;
  return bayt.length >= 2 && bayt[0] === 0x1f && bayt[1] === 0x8b;
}

async function metinIndir(url: string, secenek: IndirSecenek, maksBayt: number): Promise<{ metin: string; contentType: string } | null> {
  const sonuc = await indirGuvenliHttpsBayti(url, {
    ...secenek,
    maksimumBayt: maksBayt,
    zamanAsimiMs: DOSYA_ZAMAN_ASIMI_MS,
    accept: "application/xml,text/xml,application/rss+xml,text/plain,*/*;q=0.5",
  });
  if (!sonuc.tamam) return null;
  let bayt = Buffer.from(sonuc.bayt);
  if (gzipMi(url, bayt)) {
    try {
      const acilmis = gunzipSync(bayt, { maxOutputLength: SITEMAP_MAKS_BAYT });
      bayt = Buffer.from(acilmis);
    } catch {
      return null;
    }
  }
  if (bayt.byteLength > SITEMAP_MAKS_BAYT) return null;
  const metin = bayt.toString("utf8");
  return { metin, contentType: "" };
}

function sitemapIndexMi(metin: string): boolean {
  return /<sitemapindex[\s>]/i.test(metin) || (/<sitemap[\s>]/i.test(metin) && !/<url[\s>]/i.test(metin));
}

function urlBloklariniCikar(metin: string): string[] {
  const re = /<url[\s>]([\s\S]*?)<\/url>/gi;
  const bloklar: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(metin)) !== null) bloklar.push(m[1] ?? "");
  return bloklar;
}

function sitemapLoclariniCikar(metin: string): string[] {
  const re = /<sitemap[\s>]([\s\S]*?)<\/sitemap>/gi;
  const sonuc: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(metin)) !== null) {
    const loc = etiketDegerleri(m[1] ?? "", "loc")[0];
    if (loc) sonuc.push(loc);
  }
  return sonuc;
}

function adaylariCikar(metin: string, officialDomain: string): SitemapUrunAdayi[] {
  const bloklar = urlBloklariniCikar(metin);
  const adaylar: SitemapUrunAdayi[] = [];
  let katalogNo = 0;
  for (const blok of bloklar) {
    const locHam = etiketDegerleri(blok, "loc")[0] ?? "";
    const loc = gecerliSitemapLocMi(locHam, officialDomain);
    if (!loc) continue;
    const imageAdaylari = etiketDegerleri(blok, "image:loc");
    const imageUrls = gorselAdaylariniSuz({ adaylar: imageAdaylari, ustSinir: 3 });
    if (imageUrls.length === 0) continue;
    const ayniHost = imageUrls.filter((u) => {
      const d = alanAdiCikar(u);
      const hedef = alanAdiCikar(officialDomain);
      return Boolean(d && hedef && (d === hedef || d.endsWith(`.${hedef}`)));
    });
    if (ayniHost.length === 0) continue;
    katalogNo += 1;
    adaylar.push({ katalog_no: katalogNo, loc, image_urls: ayniHost.slice(0, 3) });
  }
  return adaylar;
}

function turkceNormalize(metin: string): string {
  return metin
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .toLocaleLowerCase("tr-TR")
    .replace(/ç/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ş/g, "s")
    .replace(/ü/g, "u")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function kelimeler(metin: string): string[] {
  return turkceNormalize(metin).split(/\s+/).filter((k) => k.length >= 2);
}

function skuTokenlari(metin: string): string[] {
  const norm = turkceNormalize(metin);
  return norm.split(/\s+/).filter((k) => /\d/.test(k) && k.length >= 2);
}

function adayMetni(aday: SitemapUrunAdayi): string {
  return `${aday.loc} ${aday.image_urls.join(" ")}`;
}

function satirPuanla(satir: SitemapSatirAdayi, aday: SitemapUrunAdayi): number {
  const satirKelime = new Set(kelimeler([satir.title, satir.brand ?? "", satir.model ?? "", satir.variant ?? "", satir.size ?? ""].join(" ")));
  const adayKelime = new Set(kelimeler(adayMetni(aday)));
  let puan = 0;
  for (const k of satirKelime) {
    if (adayKelime.has(k)) puan += 2;
  }
  const satirSku = skuTokenlari([satir.model ?? "", satir.barcode ?? "", satir.title ?? ""].join(" "));
  const adayNorm = turkceNormalize(adayMetni(aday));
  for (const sku of satirSku) {
    if (sku.length >= 3 && adayNorm.includes(sku)) puan += 8;
  }
  const marka = turkceNormalize(satir.brand ?? "");
  if (marka && adayNorm.includes(marka)) puan += 3;
  return puan;
}

function adaylariFiltrele(adaylar: SitemapUrunAdayi[], satirlar: SitemapSatirAdayi[]): SitemapUrunAdayi[] {
  if (adaylar.length <= MAKS_GORSELLI_KAYIT) return adaylar;
  const secilen = new Map<number, SitemapUrunAdayi>();
  for (const satir of satirlar) {
    const puanli = adaylar
      .map((aday) => ({ aday, puan: satirPuanla(satir, aday) }))
      .filter((x) => x.puan > 0)
      .sort((a, b) => b.puan - a.puan || a.aday.katalog_no - b.aday.katalog_no)
      .slice(0, SATIR_BASI_TOP_ADAY);
    for (const x of puanli) secilen.set(x.aday.katalog_no, x.aday);
    if (secilen.size >= MARKA_MAKS_ADAY) break;
  }
  if (secilen.size === 0) return adaylar.slice(0, MARKA_MAKS_ADAY);
  return [...secilen.values()].sort((a, b) => a.katalog_no - b.katalog_no).slice(0, MARKA_MAKS_ADAY);
}

function robotsSitemapleri(metin: string, officialDomain: string): string[] {
  const sonuc: string[] = [];
  for (const satir of metin.split(/\r?\n/)) {
    const m = /^\s*sitemap\s*:\s*(\S+)\s*$/i.exec(satir);
    if (!m) continue;
    const loc = gecerliSitemapLocMi(m[1], officialDomain);
    if (loc) sonuc.push(loc);
  }
  return sonuc;
}

function oncelikliSitemapSirala(urls: string[]): string[] {
  const tekil = [...new Set(urls)];
  return tekil.sort((a, b) => {
    const ap = /product|urun/i.test(a) ? 0 : 1;
    const bp = /product|urun/i.test(b) ? 0 : 1;
    if (ap !== bp) return ap - bp;
    return a.length - b.length;
  });
}

async function tekSitemapOku(url: string, secenek: IndirSecenek, officialDomain: string): Promise<{ tur: "urlset" | "index" | "bos"; adaylar: SitemapUrunAdayi[]; altSitemapler: string[] }> {
  const indirilen = await zamanAsimiIle(metinIndir(url, secenek, SITEMAP_MAKS_BAYT), DOSYA_ZAMAN_ASIMI_MS, null);
  if (!indirilen) return { tur: "bos", adaylar: [], altSitemapler: [] };
  const metin = indirilen.metin;
  if (!metin.trim()) return { tur: "bos", adaylar: [], altSitemapler: [] };
  if (htmlMi(metin, indirilen.contentType)) return { tur: "bos", adaylar: [], altSitemapler: [] };
  if (!xmlGuvenliMi(metin)) return { tur: "bos", adaylar: [], altSitemapler: [] };
  if (sitemapIndexMi(metin)) {
    const alt = sitemapLoclariniCikar(metin)
      .map((u) => gecerliSitemapLocMi(u, officialDomain))
      .filter((u): u is string => Boolean(u));
    return { tur: "index", adaylar: [], altSitemapler: oncelikliSitemapSirala(alt).slice(0, MAKS_ALT_SITEMAP) };
  }
  if (!/<url[\s>]/i.test(metin) && !/<urlset[\s>]/i.test(metin)) return { tur: "bos", adaylar: [], altSitemapler: [] };
  return { tur: "urlset", adaylar: adaylariCikar(metin, officialDomain), altSitemapler: [] };
}

async function markaSitemapOku(
  marka: { brand: string; official_domain: string },
  satirlar: SitemapSatirAdayi[],
  secenek: IndirSecenek,
  kalanButceMs: () => number,
): Promise<SitemapUrunAdayi[]> {
  const domain = alanAdiCikar(marka.official_domain);
  if (!domain) return [];
  const baslangic = Date.now();
  const butce = () => Math.min(MARKA_ZAMAN_ASIMI_MS - (Date.now() - baslangic), kalanButceMs());
  if (butce() <= 0) return [];

  const robotsUrl = `https://${domain}/robots.txt`;
  const robotsIndir = await zamanAsimiIle(metinIndir(robotsUrl, secenek, ROBOTS_MAKS_BAYT), Math.min(DOSYA_ZAMAN_ASIMI_MS, butce()), null);
  let sitemapAdaylari: string[] = [];
  if (robotsIndir && robotsIndir.metin && !htmlMi(robotsIndir.metin, robotsIndir.contentType) && xmlGuvenliMi(robotsIndir.metin)) {
    sitemapAdaylari = robotsSitemapleri(robotsIndir.metin, domain);
  }
  if (sitemapAdaylari.length === 0) sitemapAdaylari = [`https://${domain}/sitemap.xml`];
  sitemapAdaylari = oncelikliSitemapSirala(sitemapAdaylari);

  const tumAdaylar: SitemapUrunAdayi[] = [];
  const gorulenSitemap = new Set<string>();
  const kuyruk = sitemapAdaylari.slice(0, 1 + MAKS_ALT_SITEMAP);
  let okunanAlt = 0;

  while (kuyruk.length > 0 && butce() > 0) {
    const siradaki = kuyruk.shift();
    if (!siradaki || gorulenSitemap.has(siradaki)) continue;
    gorulenSitemap.add(siradaki);
    const sonuc = await tekSitemapOku(siradaki, secenek, domain);
    if (sonuc.tur === "urlset") {
      tumAdaylar.push(...sonuc.adaylar);
    }
    if (sonuc.tur === "index") {
      for (const alt of sonuc.altSitemapler) {
        if (okunanAlt >= MAKS_ALT_SITEMAP) break;
        if (gorulenSitemap.has(alt) || kuyruk.includes(alt)) continue;
        kuyruk.push(alt);
        okunanAlt += 1;
      }
    } else if (sonuc.tur === "urlset" && tumAdaylar.length > 0) {
      const kalanSirali = oncelikliSitemapSirala(kuyruk);
      kuyruk.splice(0, kuyruk.length, ...kalanSirali);
    }
  }

  const tekil = new Map<string, SitemapUrunAdayi>();
  for (const aday of tumAdaylar) {
    const anahtar = kanonikUrunSayfasiUrl(aday.loc)?.anahtar ?? aday.loc;
    if (!tekil.has(anahtar)) tekil.set(anahtar, aday);
  }
  const liste = [...tekil.values()].map((aday, idx) => ({ ...aday, katalog_no: idx + 1 }));
  return adaylariFiltrele(liste, satirlar);
}

export async function markaSitemapAdaylariniTopla(args: {
  markalar: Array<{ brand: string; official_domain: string }>;
  satirlar: SitemapSatirAdayi[];
  fetcher?: (input: string, init?: RequestInit) => Promise<Response>;
  resolveHost?: (hostname: string) => Promise<string[]>;
}): Promise<Map<string, SitemapUrunAdayi[]>> {
  const baslangic = Date.now();
  const kalanButceMs = () => TOPLAM_ZAMAN_ASIMI_MS - (Date.now() - baslangic);
  const secenek: IndirSecenek = { fetcher: args.fetcher, resolveHost: args.resolveHost };
  const temizMarkalar = [...new Map(
    (args.markalar ?? [])
      .map((m) => ({ brand: (m.brand ?? "").trim(), official_domain: alanAdiCikar(m.official_domain ?? "") }))
      .filter((m) => m.brand && m.official_domain)
      .map((m) => [`${m.brand.toLocaleLowerCase("tr-TR")}||${m.official_domain}`, m] as const),
  ).values()];

  const sonuc = new Map<string, SitemapUrunAdayi[]>();
  if (temizMarkalar.length === 0) return sonuc;
  const isler = temizMarkalar.map(async (marka) => {
    if (kalanButceMs() <= 0) return { anahtar: `${marka.brand}||${marka.official_domain}`, adaylar: [] as SitemapUrunAdayi[] };
    const markaSatirlari = (args.satirlar ?? []).filter((s) => (s.brand ?? "").trim().toLocaleLowerCase("tr-TR") === marka.brand.toLocaleLowerCase("tr-TR"));
    const adaylar = await markaSitemapOku(marka, markaSatirlari, secenek, kalanButceMs);
    return { anahtar: `${marka.brand}||${marka.official_domain}`, adaylar };
  });
  const settled = await Promise.allSettled(isler);
  for (const kayit of settled) {
    if (kayit.status !== "fulfilled") continue;
    sonuc.set(kayit.value.anahtar, kayit.value.adaylar);
  }
  return sonuc;
}

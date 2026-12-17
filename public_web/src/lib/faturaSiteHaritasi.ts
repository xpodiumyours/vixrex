import { gunzipSync } from "node:zlib";
import { FATURA_MAKS_RESMI_GORSEL } from "@/lib/productImagePolicy";
import { alanAdiCikar, gorselAdaylariniSuz, kanonikUrunSayfasiUrl } from "@/lib/faturaUrunHazirlama";
import { indirGuvenliHttpsBayti, type GorselIndirmeSecenekleri } from "@/lib/urunGorselIndir";

const ROBOTS_MAKS_BAYT = 64 * 1024;
const SITEMAP_MAKS_BAYT = 5 * 1024 * 1024;
const DOSYA_ZAMAN_ASIMI_MS = 6_000;
const TOPLAM_ZAMAN_ASIMI_MS = 12_000;
const MAKS_ALT_HARITA = 5;
const MARKA_HAM_OKUMA_TAVANI = 10_000;
export const TOPLAM_MAKS_HARITA_KAYDI = 2_000;

export interface SiteHaritasiKaydi {
  n: number;
  d: string;
  u: string;
  i: string[];
}

type IndirSecenek = Pick<GorselIndirmeSecenekleri, "fetcher" | "resolveHost">;

const IKI_PARCALI_UZANTILAR = new Set([
  "com.tr", "gen.tr", "net.tr", "org.tr", "biz.tr", "web.tr", "av.tr", "dr.tr", "bel.tr", "gov.tr", "edu.tr", "k12.tr",
  "co.uk", "org.uk", "com.au", "com.br", "co.jp", "co.kr", "myshopify.com", "ikas.shop", "ticimax.cloud", "tsoft.biz",
]);

export function kokAlanAdi(deger: unknown): string {
  const host = alanAdiCikar(deger);
  if (!host) return "";
  const parcalar = host.split(".");
  if (parcalar.length <= 2) return host;
  const sonIki = `${parcalar[parcalar.length - 2]}.${parcalar[parcalar.length - 1]}`;
  return IKI_PARCALI_UZANTILAR.has(sonIki) && parcalar.length >= 3
    ? parcalar.slice(-3).join(".")
    : sonIki;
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
  const re = new RegExp(`<${etiket}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${etiket}>`, "gi");
  const sonuc: string[] = [];
  let eslesme: RegExpExecArray | null;
  while ((eslesme = re.exec(blok)) !== null) {
    const deger = xmlMetniCoz(eslesme[1] ?? "");
    if (deger) sonuc.push(deger);
  }
  return sonuc;
}

function ayniUreticiAlaniMi(adayUrl: string, hedefKokAlan: string): string | null {
  let url: URL;
  try {
    url = new URL(adayUrl.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const adayKok = kokAlanAdi(url.hostname);
  if (!adayKok || !hedefKokAlan || adayKok !== hedefKokAlan) return null;
  return url.toString();
}

function metinGuvenliXmlMi(metin: string): boolean {
  const bas = metin.slice(0, 4_000).trim().toLowerCase();
  if (!bas) return false;
  if (bas.includes("<!entity") || bas.includes("<!doctype")) return false;
  if (bas.startsWith("<html") || bas.includes("<html")) return false;
  return true;
}

async function guvenliMetinIndir(url: string, secenek: IndirSecenek, maksBayt: number): Promise<string | null> {
  const indirilen = await indirGuvenliHttpsBayti(url, {
    ...secenek,
    maksimumBayt: maksBayt,
    zamanAsimiMs: DOSYA_ZAMAN_ASIMI_MS,
    accept: "application/xml,text/xml,text/plain,*/*;q=0.5",
  });
  if (!indirilen.tamam) return null;
  let bayt = Buffer.from(indirilen.bayt);
  const gzip = /\.gz(?:$|[?#])/i.test(url) || (bayt.length >= 2 && bayt[0] === 0x1f && bayt[1] === 0x8b);
  if (gzip) {
    try {
      bayt = Buffer.from(gunzipSync(bayt, { maxOutputLength: SITEMAP_MAKS_BAYT }));
    } catch {
      return null;
    }
  }
  if (bayt.byteLength > maksBayt) return null;
  return bayt.toString("utf8");
}

function urunHaritalariniOneAl(adresler: string[]): string[] {
  return [...new Set(adresler)].sort((a, b) => {
    const aUrun = /product|urun/i.test(a) ? 0 : 1;
    const bUrun = /product|urun/i.test(b) ? 0 : 1;
    return aUrun !== bUrun ? aUrun - bUrun : a.length - b.length;
  });
}

function urlBloklarindanUrunleriCikar(xml: string, hedefKokAlan: string): Array<{ u: string; i: string[] }> {
  const kayitlar: Array<{ u: string; i: string[] }> = [];
  const blokRe = /<url[\s>]([\s\S]*?)<\/url>/gi;
  let eslesme: RegExpExecArray | null;
  while ((eslesme = blokRe.exec(xml)) !== null) {
    const blok = eslesme[1] ?? "";
    const locHam = etiketDegerleri(blok, "loc")[0] ?? "";
    const gecerliLoc = ayniUreticiAlaniMi(locHam, hedefKokAlan);
    const kanonik = gecerliLoc ? kanonikUrunSayfasiUrl(gecerliLoc) : null;
    if (!kanonik) continue;
    const fotograflar = gorselAdaylariniSuz({
      adaylar: etiketDegerleri(blok, "image:loc"),
      ustSinir: FATURA_MAKS_RESMI_GORSEL,
    });
    if (fotograflar.length === 0) continue;
    kayitlar.push({ u: kanonik.tamUrl, i: fotograflar });
  }
  return kayitlar;
}

function ipucuKelimeleriCikar(ipuclari: readonly string[]): string[] {
  const norm = ipuclari
    .join(" ")
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşü]/g, (h) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" })[h] ?? h)
    .replace(/[^a-z0-9]+/g, " ");
  return [...new Set(norm.split(/\s+/).filter((k) => k.length >= 3))];
}

function tasanKataloguOnceliklendir(
  urunler: Array<{ u: string; i: string[] }>,
  limit: number,
  ipucuKelimeleri: readonly string[],
): Array<{ u: string; i: string[] }> {
  if (urunler.length <= limit || ipucuKelimeleri.length === 0) return urunler.slice(0, limit);
  return urunler
    .map((kayit, sira) => {
      const alt = kayit.u.toLowerCase();
      let puan = 0;
      for (const k of ipucuKelimeleri) {
        if (alt.includes(k)) puan += /\d/.test(k) ? 4 : 1;
      }
      return { kayit, puan, sira };
    })
    .sort((a, b) => b.puan - a.puan || a.sira - b.sira)
    .slice(0, limit)
    .sort((a, b) => a.sira - b.sira)
    .map((x) => x.kayit);
}

async function tekAlanAdiHaritasiniOku(
  girilenAlan: string,
  hedefKokAlan: string,
  secenek: IndirSecenek,
  bitisZamani: number,
  markaPayi: number,
  ipucuKelimeleri: readonly string[],
): Promise<Array<{ u: string; i: string[] }>> {
  const baslangicHost = alanAdiCikar(girilenAlan) || hedefKokAlan;
  if (!baslangicHost || !hedefKokAlan || Date.now() >= bitisZamani) return [];

  let robotsMetni = await guvenliMetinIndir(`https://${baslangicHost}/robots.txt`, secenek, ROBOTS_MAKS_BAYT);
  if (!robotsMetni && baslangicHost !== hedefKokAlan) {
    robotsMetni = await guvenliMetinIndir(`https://${hedefKokAlan}/robots.txt`, secenek, ROBOTS_MAKS_BAYT);
  }
  const robotsAdresleri: string[] = [];
  if (robotsMetni && !robotsMetni.slice(0, 500).toLowerCase().includes("<html")) {
    for (const satir of robotsMetni.split(/\r?\n/)) {
      const m = /^\s*sitemap\s*:\s*(\S+)\s*$/i.exec(satir);
      const gecerli = m ? ayniUreticiAlaniMi(m[1], hedefKokAlan) : null;
      if (gecerli) robotsAdresleri.push(gecerli);
    }
  }

  const varsayilan =
    baslangicHost !== hedefKokAlan
      ? [`https://${baslangicHost}/sitemap.xml`, `https://${hedefKokAlan}/sitemap.xml`]
      : [`https://${hedefKokAlan}/sitemap.xml`];
  const baslangicAdresleri = robotsAdresleri.length > 0 ? urunHaritalariniOneAl(robotsAdresleri) : varsayilan;
  const kuyruk = baslangicAdresleri.slice(0, 1 + MAKS_ALT_HARITA);
  const gorulen = new Set<string>();
  const tekilUrunler = new Map<string, { u: string; i: string[] }>();
  let okunanAltHarita = 0;

  while (kuyruk.length > 0 && Date.now() < bitisZamani && tekilUrunler.size < MARKA_HAM_OKUMA_TAVANI) {
    const adres = kuyruk.shift();
    if (!adres || gorulen.has(adres)) continue;
    gorulen.add(adres);

    const xml = await guvenliMetinIndir(adres, secenek, SITEMAP_MAKS_BAYT);
    if (!xml || !metinGuvenliXmlMi(xml)) continue;

    if (/<sitemapindex[\s>]/i.test(xml) || (/<sitemap[\s>]/i.test(xml) && !/<url[\s>]/i.test(xml))) {
      const altAdresler: string[] = [];
      const altRe = /<sitemap[\s>]([\s\S]*?)<\/sitemap>/gi;
      let m: RegExpExecArray | null;
      while ((m = altRe.exec(xml)) !== null) {
        const loc = etiketDegerleri(m[1] ?? "", "loc")[0] ?? "";
        const gecerli = ayniUreticiAlaniMi(loc, hedefKokAlan);
        if (gecerli) altAdresler.push(gecerli);
      }
      for (const alt of urunHaritalariniOneAl(altAdresler)) {
        if (okunanAltHarita >= MAKS_ALT_HARITA) break;
        if (!gorulen.has(alt) && !kuyruk.includes(alt)) {
          kuyruk.push(alt);
          okunanAltHarita += 1;
        }
      }
      continue;
    }

    for (const kayit of urlBloklarindanUrunleriCikar(xml, hedefKokAlan)) {
      const anahtar = kanonikUrunSayfasiUrl(kayit.u)?.anahtar ?? kayit.u;
      if (!tekilUrunler.has(anahtar)) {
        tekilUrunler.set(anahtar, kayit);
        if (tekilUrunler.size >= MARKA_HAM_OKUMA_TAVANI) break;
      }
    }
  }

  return tasanKataloguOnceliklendir([...tekilUrunler.values()], markaPayi, ipucuKelimeleri);
}

export async function ureticiSiteHaritalariniTopla(args: {
  alanAdlari: readonly string[];
  ipuclari?: readonly string[];
  fetcher?: (input: string, init?: RequestInit) => Promise<Response>;
  resolveHost?: (hostname: string) => Promise<string[]>;
}): Promise<SiteHaritasiKaydi[]> {
  const kokHaritasi = new Map<string, string>();
  for (const ham of args.alanAdlari) {
    const temiz = alanAdiCikar(ham);
    const kok = kokAlanAdi(temiz);
    if (temiz && kok && !kokHaritasi.has(kok)) kokHaritasi.set(kok, temiz);
  }
  if (kokHaritasi.size === 0) return [];

  const markaPayi = Math.max(200, Math.floor(TOPLAM_MAKS_HARITA_KAYDI / kokHaritasi.size));
  const ipucuKelimeleri = ipucuKelimeleriCikar(args.ipuclari ?? []);
  const bitisZamani = Date.now() + TOPLAM_ZAMAN_ASIMI_MS;
  const secenek: IndirSecenek = { fetcher: args.fetcher, resolveHost: args.resolveHost };

  const sonuclar = await Promise.allSettled(
    [...kokHaritasi.entries()].map(async ([kok, girilen]) => ({
      kok,
      urunler: await tekAlanAdiHaritasiniOku(girilen, kok, secenek, bitisZamani, markaPayi, ipucuKelimeleri),
    })),
  );

  const birlesik: SiteHaritasiKaydi[] = [];
  for (const sonuc of sonuclar) {
    if (sonuc.status !== "fulfilled") continue;
    for (const urun of sonuc.value.urunler) {
      if (birlesik.length >= TOPLAM_MAKS_HARITA_KAYDI) break;
      birlesik.push({
        n: birlesik.length + 1,
        d: sonuc.value.kok,
        u: urun.u,
        i: urun.i,
      });
    }
  }
  return birlesik;
}

export function siteHaritasiEslestirmeMetni(kayitlar: readonly SiteHaritasiKaydi[]): string {
  return kayitlar.map((k) => `${k.n} | ${k.u} | ${k.i[0] ?? ""}`).join("\n");
}

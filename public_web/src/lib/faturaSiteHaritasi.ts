import { gunzipSync } from "node:zlib";
import { FATURA_MAKS_RESMI_GORSEL } from "@/lib/productImagePolicy";
import { alanAdiCikar, gorselAdaylariniSuz, kanonikUrunSayfasiUrl } from "@/lib/faturaUrunHazirlama";
import { indirGuvenliHttpsBayti, type GorselIndirmeSecenekleri } from "@/lib/urunGorselIndir";

const ROBOTS_MAKS_BAYT = 64 * 1024;
const SITEMAP_MAKS_BAYT = 5 * 1024 * 1024;
const DOSYA_ZAMAN_ASIMI_MS = 6_000;
const TOPLAM_ZAMAN_ASIMI_MS = 12_000;
const MAKS_ALT_HARITA = 5;
const MARKA_MAKS_KAYIT = 2_500;

export interface SiteHaritasiKaydi {
  sira_no: number;
  alan_adi: string;
  urun_adresi: string;
  fotograf_adresleri: string[];
}

type IndirSecenek = Pick<GorselIndirmeSecenekleri, "fetcher" | "resolveHost">;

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

function ayniUreticiAlaniMi(adayUrl: string, hedefAlanAdi: string): string | null {
  let url: URL;
  try {
    url = new URL(adayUrl.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = alanAdiCikar(url.hostname);
  const hedef = alanAdiCikar(hedefAlanAdi);
  if (!host || !hedef) return null;
  if (host !== hedef && !host.endsWith(`.${hedef}`)) return null;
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

function urlBloklarindanUrunleriCikar(xml: string, hedefAlanAdi: string): Array<{ urun_adresi: string; fotograf_adresleri: string[] }> {
  const kayitlar: Array<{ urun_adresi: string; fotograf_adresleri: string[] }> = [];
  const blokRe = /<url[\s>]([\s\S]*?)<\/url>/gi;
  let eslesme: RegExpExecArray | null;
  while ((eslesme = blokRe.exec(xml)) !== null) {
    const blok = eslesme[1] ?? "";
    const locHam = etiketDegerleri(blok, "loc")[0] ?? "";
    const gecerliLoc = ayniUreticiAlaniMi(locHam, hedefAlanAdi);
    const kanonik = gecerliLoc ? kanonikUrunSayfasiUrl(gecerliLoc) : null;
    if (!kanonik) continue;
    // CDN adreslerine (hisar.tsoftcdn.com, cdn.myikas.com, static.ticimax.cloud, cdn.shopify.com vb.) dokunulmaz.
    const fotograflar = gorselAdaylariniSuz({
      adaylar: etiketDegerleri(blok, "image:loc"),
      ustSinir: FATURA_MAKS_RESMI_GORSEL,
    });
    if (fotograflar.length === 0) continue;
    kayitlar.push({ urun_adresi: kanonik.tamUrl, fotograf_adresleri: fotograflar });
  }
  return kayitlar;
}

async function tekAlanAdiHaritasiniOku(
  alanAdi: string,
  secenek: IndirSecenek,
  bitisZamani: number,
): Promise<Array<{ urun_adresi: string; fotograf_adresleri: string[] }>> {
  const temizAlan = alanAdiCikar(alanAdi);
  if (!temizAlan || Date.now() >= bitisZamani) return [];

  const robotsMetni = await guvenliMetinIndir(`https://${temizAlan}/robots.txt`, secenek, ROBOTS_MAKS_BAYT);
  const robotsAdresleri: string[] = [];
  if (robotsMetni && !robotsMetni.slice(0, 500).toLowerCase().includes("<html")) {
    for (const satir of robotsMetni.split(/\r?\n/)) {
      const m = /^\s*sitemap\s*:\s*(\S+)\s*$/i.exec(satir);
      const gecerli = m ? ayniUreticiAlaniMi(m[1], temizAlan) : null;
      if (gecerli) robotsAdresleri.push(gecerli);
    }
  }

  const baslangicAdresleri = robotsAdresleri.length > 0 ? urunHaritalariniOneAl(robotsAdresleri) : [`https://${temizAlan}/sitemap.xml`];
  const kuyruk = baslangicAdresleri.slice(0, 1 + MAKS_ALT_HARITA);
  const gorulen = new Set<string>();
  const tekilUrunler = new Map<string, { urun_adresi: string; fotograf_adresleri: string[] }>();
  let okunanAltHarita = 0;

  while (kuyruk.length > 0 && Date.now() < bitisZamani && tekilUrunler.size < MARKA_MAKS_KAYIT) {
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
        const gecerli = ayniUreticiAlaniMi(loc, temizAlan);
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

    for (const kayit of urlBloklarindanUrunleriCikar(xml, temizAlan)) {
      const anahtar = kanonikUrunSayfasiUrl(kayit.urun_adresi)?.anahtar ?? kayit.urun_adresi;
      if (!tekilUrunler.has(anahtar)) {
        tekilUrunler.set(anahtar, kayit);
        if (tekilUrunler.size >= MARKA_MAKS_KAYIT) break;
      }
    }
  }

  return [...tekilUrunler.values()];
}

export async function ureticiSiteHaritalariniTopla(args: {
  alanAdlari: readonly string[];
  fetcher?: (input: string, init?: RequestInit) => Promise<Response>;
  resolveHost?: (hostname: string) => Promise<string[]>;
}): Promise<SiteHaritasiKaydi[]> {
  const tekilAlanlar = [...new Set(args.alanAdlari.map((a) => alanAdiCikar(a)).filter(Boolean))];
  if (tekilAlanlar.length === 0) return [];
  const bitisZamani = Date.now() + TOPLAM_ZAMAN_ASIMI_MS;
  const secenek: IndirSecenek = { fetcher: args.fetcher, resolveHost: args.resolveHost };

  const sonuclar = await Promise.allSettled(
    tekilAlanlar.map(async (alan) => ({
      alan,
      urunler: await tekAlanAdiHaritasiniOku(alan, secenek, bitisZamani),
    })),
  );

  const birlesik: SiteHaritasiKaydi[] = [];
  for (const sonuc of sonuclar) {
    if (sonuc.status !== "fulfilled") continue;
    for (const urun of sonuc.value.urunler) {
      birlesik.push({
        sira_no: birlesik.length + 1,
        alan_adi: sonuc.value.alan,
        urun_adresi: urun.urun_adresi,
        fotograf_adresleri: urun.fotograf_adresleri,
      });
    }
  }
  return birlesik;
}

export function siteHaritasiEslestirmeMetni(kayitlar: readonly SiteHaritasiKaydi[]): string {
  return kayitlar
    .map((k) => `${k.sira_no} | ${k.urun_adresi} | ${k.fotograf_adresleri[0] ?? ""}`)
    .join("\n");
}

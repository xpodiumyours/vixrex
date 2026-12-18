import { gunzipSync, gzipSync } from "node:zlib";
import { FATURA_MAKS_RESMI_GORSEL } from "@/lib/productImagePolicy";
import { alanAdiCikar, gorselAdaylariniSuz, kanonikUrunSayfasiUrl } from "@/lib/faturaUrunHazirlama";
import { indirGuvenliHttpsBayti, type GorselIndirmeSecenekleri } from "@/lib/urunGorselIndir";
import { telifEngelliKaynaklariOku } from "@/lib/telifKalkani";

const ROBOTS_MAKS_BAYT = 64 * 1024;
const SITEMAP_MAKS_BAYT = 5 * 1024 * 1024;
const DOSYA_ZAMAN_ASIMI_MS = 6_000;
const TOPLAM_ZAMAN_ASIMI_MS = 12_000;
const MAKS_ALT_HARITA = 5;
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
  "co.uk", "org.uk", "com.au", "com.br", "co.jp", "co.kr",
  "myshopify.com", "myikas.com", "ikas.shop", "myideasoft.com", "ticimax.cloud", "ticimax.net", "tsoft.biz",
]);

const URUN_DISI_HARITA_RE = /(?:^|[_/.-])(blog|blogs|news|haber|haberler|page|pages|sayfa|sayfalar|post|posts|article|articles|makale|tag|tags|etiket|author|authors|yazar|collection|collections|category|categories|kategori|kategoriler|brand|brands|marka|markalar|forum|faq|sss|help|yardim|campaign|kampanya|video|media|medya|gallery|galeri|store|stores|magaza|magazalar)(?:[_/.-]|$)/i;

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
  return Boolean(bas) && !bas.includes("<!entity") && !bas.includes("<!doctype") && !bas.includes("<html");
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
  return bayt.byteLength > maksBayt ? null : bayt.toString("utf8");
}

function urunHaritalariniSuzVeSirala(adresler: string[]): string[] {
  const tekil = [...new Set(adresler)];
  const urunAdaylari = tekil.filter((u) => {
    try {
      const yol = new URL(u).pathname;
      return !URUN_DISI_HARITA_RE.test(yol) || /product|urun/i.test(yol);
    } catch {
      return false;
    }
  });
  return urunAdaylari.sort((a, b) => {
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
    const gecerliLoc = ayniUreticiAlaniMi(etiketDegerleri(blok, "loc")[0] ?? "", hedefKokAlan);
    const kanonik = gecerliLoc ? kanonikUrunSayfasiUrl(gecerliLoc) : null;
    if (!kanonik) continue;
    const fotograflar = gorselAdaylariniSuz({
      adaylar: etiketDegerleri(blok, "image:loc"),
      ustSinir: FATURA_MAKS_RESMI_GORSEL,
    });
    if (fotograflar.length > 0) kayitlar.push({ u: kanonik.tamUrl, i: fotograflar });
  }
  return kayitlar;
}

export async function engelliUreticiAlanlariniOku(admin: unknown, alanAdlari: readonly string[]): Promise<Set<string>> {
  try {
    const kokAlanAdlari = [...new Set(alanAdlari.map((alan) => kokAlanAdi(alan)).filter(Boolean))];
    if (kokAlanAdlari.length === 0) return new Set<string>();
    const sonuc = await telifEngelliKaynaklariOku(admin, { alanAdlari: kokAlanAdlari });
    return new Set([...sonuc.engelliAlanlar].map((alan) => kokAlanAdi(alan)).filter(Boolean));
  } catch {
    return new Set<string>();
  }
}

export function robotsKokYasakliMi(robotsMetni: string): boolean {
  const satirlar = robotsMetni.replace(/^\uFEFF/, "").split(/\r?\n/);
  const gruplar: Array<{ ajanlar: string[]; kurallar: Array<{ izin: boolean; yol: string }> }> = [];
  let aktif: { ajanlar: string[]; kurallar: Array<{ izin: boolean; yol: string }> } | null = null;
  let sonTur: "agent" | "rule" | null = null;
  for (const ham of satirlar) {
    const temiz = ham.replace(/#.*$/, "").trim();
    if (!temiz) continue;
    const eslesme = /^([a-zA-Z-]+)\s*:\s*(.*?)\s*$/.exec(temiz);
    if (!eslesme) continue;
    const anahtar = eslesme[1].toLowerCase();
    const deger = eslesme[2];
    if (anahtar === "user-agent") {
      const ajan = deger.toLowerCase();
      if (!ajan) continue;
      if (!aktif || sonTur === "rule") {
        aktif = { ajanlar: [], kurallar: [] };
        gruplar.push(aktif);
      }
      aktif.ajanlar.push(ajan);
      sonTur = "agent";
      continue;
    }
    if (anahtar === "allow" || anahtar === "disallow") {
      if (!aktif) continue;
      aktif.kurallar.push({ izin: anahtar === "allow", yol: deger });
      sonTur = "rule";
    }
  }
  const hedef =
    gruplar.find((grup) => grup.ajanlar.includes("vixrexcatalogverifier")) ||
    gruplar.find((grup) => grup.ajanlar.includes("*"));
  if (!hedef) return false;
  let kokYasak = false;
  let kokIzin = false;
  for (const kural of hedef.kurallar) {
    const yol = kural.yol.trim();
    if (yol === "/") {
      if (kural.izin) kokIzin = true;
      else kokYasak = true;
    }
  }
  return kokYasak && !kokIzin;
}

async function tekAlanAdiHaritasiniOku(
  girilenAlan: string,
  hedefKokAlan: string,
  secenek: IndirSecenek,
  bitisZamani: number,
  markaPayi: number,
): Promise<Array<{ u: string; i: string[] }>> {
  const baslangicHost = alanAdiCikar(girilenAlan) || hedefKokAlan;
  if (!baslangicHost || !hedefKokAlan || Date.now() >= bitisZamani) return [];

  let robotsMetni = await guvenliMetinIndir(`https://${baslangicHost}/robots.txt`, secenek, ROBOTS_MAKS_BAYT);
  if (!robotsMetni && baslangicHost !== hedefKokAlan) {
    robotsMetni = await guvenliMetinIndir(`https://${hedefKokAlan}/robots.txt`, secenek, ROBOTS_MAKS_BAYT);
  }
  const robotsAdresleri: string[] = [];
  if (robotsMetni && !robotsMetni.slice(0, 500).toLowerCase().includes("<html")) {
    if (robotsKokYasakliMi(robotsMetni)) return [];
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
  const baslangicAdresleri = robotsAdresleri.length > 0 ? urunHaritalariniSuzVeSirala(robotsAdresleri) : varsayilan;
  const kuyruk = baslangicAdresleri.slice(0, 1 + MAKS_ALT_HARITA);
  const gorulen = new Set<string>();
  const tekilUrunler = new Map<string, { u: string; i: string[] }>();
  let okunanAltHarita = 0;

  while (kuyruk.length > 0 && Date.now() < bitisZamani && tekilUrunler.size < markaPayi) {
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
        const gecerli = ayniUreticiAlaniMi(etiketDegerleri(m[1] ?? "", "loc")[0] ?? "", hedefKokAlan);
        if (gecerli) altAdresler.push(gecerli);
      }
      for (const alt of urunHaritalariniSuzVeSirala(altAdresler)) {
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
        if (tekilUrunler.size >= markaPayi) break;
      }
    }
  }

  return [...tekilUrunler.values()].slice(0, markaPayi);
}

export async function ureticiSiteHaritalariniTopla(args: {
  alanAdlari: readonly string[];
  fetcher?: (input: string, init?: RequestInit) => Promise<Response>;
  resolveHost?: (hostname: string) => Promise<string[]>;
  admin?: unknown;
  engelliAlanlar?: ReadonlySet<string>;
}): Promise<SiteHaritasiKaydi[]> {
  const kokHaritasi = new Map<string, string>();
  for (const ham of args.alanAdlari) {
    const temiz = alanAdiCikar(ham);
    const kok = kokAlanAdi(temiz);
    if (temiz && kok && !kokHaritasi.has(kok)) kokHaritasi.set(kok, temiz);
  }
  let engelliAlanlar = args.engelliAlanlar;
  if (!engelliAlanlar && args.admin && kokHaritasi.size > 0) {
    engelliAlanlar = await engelliUreticiAlanlariniOku(args.admin, [...kokHaritasi.keys()]);
  }
  if (engelliAlanlar && engelliAlanlar.size > 0) {
    for (const kok of [...kokHaritasi.keys()]) {
      if (engelliAlanlar.has(kok)) kokHaritasi.delete(kok);
    }
  }
  if (kokHaritasi.size === 0) return [];

  const markaPayi = Math.max(200, Math.floor(TOPLAM_MAKS_HARITA_KAYDI / kokHaritasi.size));
  const bitisZamani = Date.now() + TOPLAM_ZAMAN_ASIMI_MS;
  const secenek: IndirSecenek = { fetcher: args.fetcher, resolveHost: args.resolveHost };

  const sonuclar = await Promise.allSettled(
    [...kokHaritasi.entries()].map(async ([kok, girilen]) => ({
      kok,
      urunler: await tekAlanAdiHaritasiniOku(girilen, kok, secenek, bitisZamani, markaPayi),
    })),
  );

  const birlesik: SiteHaritasiKaydi[] = [];
  for (const sonuc of sonuclar) {
    if (sonuc.status !== "fulfilled") continue;
    for (const urun of sonuc.value.urunler) {
      if (birlesik.length >= TOPLAM_MAKS_HARITA_KAYDI) break;
      birlesik.push({ n: birlesik.length + 1, d: sonuc.value.kok, u: urun.u, i: urun.i });
    }
  }
  return birlesik;
}

export function haritaKayitlariniPaketle(kayitlar: readonly SiteHaritasiKaydi[]): string {
  return gzipSync(Buffer.from(JSON.stringify(kayitlar), "utf8")).toString("base64");
}

export function haritaKayitlariniCoz(deger: unknown): SiteHaritasiKaydi[] {
  if (typeof deger !== "string" || !deger.trim()) return [];
  try {
    const cozulmus = JSON.parse(
      gunzipSync(Buffer.from(deger, "base64"), { maxOutputLength: SITEMAP_MAKS_BAYT }).toString("utf8"),
    );
    return Array.isArray(cozulmus) ? (cozulmus as SiteHaritasiKaydi[]) : [];
  } catch {
    return [];
  }
}

export function siteHaritasiEslestirmeMetni(kayitlar: readonly SiteHaritasiKaydi[]): string {
  return kayitlar.map((k) => `${k.n} | ${k.u} | ${k.i[0] ?? ""}`).join("\n");
}

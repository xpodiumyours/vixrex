import { createHash } from "node:crypto";
import sharp from "sharp";
import { gorseliSikistir, ONBELLEK_SANIYE, UZUN_KENAR } from "@/lib/gorselSikistir";
import {
  gorselDepodaVarMi,
  gorselDepoyaYukle,
  PAYLASIMLI_R2_ONEK,
  r2DepoAktifMi,
  type DepoIstemcisi,
} from "@/lib/gorselDepo";
import { MAX_PRODUCT_IMAGE_SOURCE_BYTES } from "@/lib/productImagePolicy";
import {
  cozumleyiciSec,
  hostCozumlenipGuvenliMi,
  hostGuvenliMi,
  indirUrunGorselBayti,
} from "@/lib/urunGorselIndir";

export { hostGuvenliMi };

export type GorselRedSebebi =
  | "erisilemedi"
  | "acilmadi"
  | "gorsel-degil"
  | "cok-buyuk"
  | "cok-kucuk"
  | "logo-veya-yer-tutucu"
  | "bos"
  | "urun-fotografi-degil"
  | "kaynak-uyumsuz";

export interface KaynakGorselDogrulamasi {
  tamam: boolean;
  sebep?: GorselRedSebebi;
  genislik?: number;
  yukseklik?: number;
  tur?: string;
  bayt?: Uint8Array;
}

export interface GorselBagimliliklari {
  fetcher?: (input: string, init?: RequestInit) => Promise<Response>;
  resolveHost?: (hostname: string) => Promise<string[]>;
  kaynakSayfa?: string;
}

export interface HazirlananGorsel {
  url: string;
  kaynakGorsel: string;
  kaynakSayfa: string;
  genislik: number;
  yukseklik: number;
}

export interface ReddedilenGorsel {
  kaynakGorsel: string;
  sebep: GorselRedSebebi | "depoya-yazilamadi";
}

export interface GorselHazirlamaSonucu {
  gorseller: HazirlananGorsel[];
  reddedilenler: ReddedilenGorsel[];
  altyapiSorunu: boolean;
}

const ZAMAN_ASIMI_MS = 6000;

const LOGO_VEYA_TEMA_SEGMENTLERI = new Set([
  "theme-images",
  "theme_images",
  "site-images",
  "favicons",
  "favicon",
  "icons",
  "sprites",
  "branding",
  "brand-logos",
  "site-logos",
  "header-logos",
  "footer-logos",
  "logos",
  "logo",
  "banners",
  "placeholders",
  "no-image",
  "default-image",
]);

const TAM_LOGO_DOSYA_ADI =
  /^(?:site|header|footer|brand|company|store|main|dark|light|white|black)?[-_]?logo(?:[-_](?:dark|light|white|black|mobile|desktop|header|footer|main|tr|en|new|v\d+|\d+x\d+))?$/;

const SON_EK_LOGO_DOSYA_ADI = /[-_]logo(?:[-_](?:dark|light|white|black|tr|en|\d+x\d+))?$/;

const YER_TUTUCU_DOSYA_ADI = /favicon|apple-touch-icon|placeholder|no[-_]?image|watermark/;

export function logoVeyaTemaGorseliMi(adayUrl: unknown): boolean {
  if (typeof adayUrl !== "string") return false;
  const ham = adayUrl.trim();
  if (!ham) return false;
  let url: URL;
  try {
    url = new URL(ham);
  } catch {
    return false;
  }
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname).toLowerCase();
  } catch {
    pathname = url.pathname.toLowerCase();
  }
  if (/\.(?:svg|ico)$/.test(pathname)) return true;
  const segmentler = pathname.split("/").filter(Boolean);
  if (segmentler.some((segment) => LOGO_VEYA_TEMA_SEGMENTLERI.has(segment))) return true;
  const sonSegment = segmentler.at(-1) ?? "";
  const dosyaAdi = sonSegment.replace(/\.[^.]+$/, "");
  if (!dosyaAdi) return false;
  return (
    TAM_LOGO_DOSYA_ADI.test(dosyaAdi) ||
    SON_EK_LOGO_DOSYA_ADI.test(dosyaAdi) ||
    YER_TUTUCU_DOSYA_ADI.test(dosyaAdi)
  );
}

export async function kaynakGorseliniDogrula(
  adres: string,
  bagimliliklar: GorselBagimliliklari = {},
): Promise<KaynakGorselDogrulamasi> {
  let url: URL;
  try {
    url = new URL(adres);
  } catch {
    return { tamam: false, sebep: "acilmadi" };
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return { tamam: false, sebep: "acilmadi" };
  }
  if (logoVeyaTemaGorseliMi(adres)) {
    return { tamam: false, sebep: "logo-veya-yer-tutucu" };
  }

  const indirme = await indirUrunGorselBayti(adres, {
    fetcher: bagimliliklar.fetcher,
    resolveHost: bagimliliklar.resolveHost,
    kaynakSayfa: bagimliliklar.kaynakSayfa,
    maksimumBayt: MAX_PRODUCT_IMAGE_SOURCE_BYTES,
  });
  if (!indirme.tamam) {
    return { tamam: false, sebep: indirme.sebep };
  }
  let bayt = indirme.bayt;
  if (bayt.byteLength > MAX_PRODUCT_IMAGE_SOURCE_BYTES) {
    return { tamam: false, sebep: "cok-buyuk" };
  }

  let tur: string;

  let genislik: number;
  let yukseklik: number;
  try {
    const goruntu = sharp(Buffer.from(bayt));
    const bilgi = await goruntu.metadata();
    if (bilgi.format === "svg") {
      return { tamam: false, sebep: "logo-veya-yer-tutucu" };
    }
    const turler: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
    tur = turler[bilgi.format ?? ""];
    genislik = bilgi.width ?? 0;
    yukseklik = bilgi.height ?? 0;
    if (!tur) {
      const donusum = await goruntu.rotate().resize({
        width: UZUN_KENAR, height: UZUN_KENAR, fit: "inside", withoutEnlargement: true,
      }).webp().toBuffer({ resolveWithObject: true });
      bayt = new Uint8Array(donusum.data);
      genislik = donusum.info.width;
      yukseklik = donusum.info.height;
      tur = "image/webp";
    }
  } catch {
    return { tamam: false, sebep: "gorsel-degil" };
  }

  if (genislik <= 0 || yukseklik <= 0) return { tamam: false, sebep: "gorsel-degil" };
  if (genislik > 0 && yukseklik > 0 && Math.max(genislik / yukseklik, yukseklik / genislik) > 3.2) {
    return { tamam: false, sebep: "logo-veya-yer-tutucu" };
  }

  return { tamam: true, genislik, yukseklik, tur, bayt };
}

function alanAdiUyuyorMu(hostname: string, izinli: string[]): boolean {
  const host = hostname.toLowerCase();
  return izinli.some((alan) => host === alan || host.endsWith(`.${alan}`));
}

const GORSEL_ESZAMANLILIK = 3;
const TEK_MB = 1024 * 1024;

function adayUrlNormalizeEt(aday: string): { normalized: string; hostname: string } | null {
  let url: URL;
  try {
    url = new URL(aday.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  return { normalized: url.toString(), hostname: url.hostname };
}

async function kanonikWebpHazirla(bayt: Uint8Array, tur: string): Promise<Uint8Array> {
  if (tur === "image/webp" && bayt.byteLength <= TEK_MB) {
    return bayt;
  }
  const ilk = await sharp(Buffer.from(bayt))
    .rotate()
    .resize({ width: UZUN_KENAR, height: UZUN_KENAR, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  if (ilk.byteLength <= TEK_MB) {
    return new Uint8Array(ilk);
  }
  const kucuk = await sharp(Buffer.from(bayt))
    .rotate()
    .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 65 })
    .toBuffer();
  return new Uint8Array(kucuk);
}

type AdayIslemSonucu =
  | { durum: "tamam"; gorsel: HazirlananGorsel }
  | { durum: "red"; red: ReddedilenGorsel; altyapi: boolean };

export async function kaynakGorselleriniHazirla(args: {
  admin: DepoIstemcisi;
  slug: string;
  kaynakSayfa: string;
  adaylar: string[];
  sonTarih?: number;
  izinliAlanAdlari?: string[];
  bagimliliklar?: GorselBagimliliklari;
}): Promise<GorselHazirlamaSonucu> {
  const benzersizAdaylar = [...new Set(args.adaylar)];
  const guvenliSlug = args.slug.replace(/[^a-zA-Z0-9-]/g, "");
  const izinli = (args.izinliAlanAdlari ?? [])
    .map((alan) => alan.trim().toLowerCase().replace(/^www\./, ""))
    .filter(Boolean);
  const r2Aktif = r2DepoAktifMi();
  const resolveHost = cozumleyiciSec(args.bagimliliklar);
  const depoFetcher = args.bagimliliklar?.fetcher as typeof fetch | undefined;

  const tekAdayIsle = async (aday: string): Promise<AdayIslemSonucu> => {
    if (args.sonTarih !== undefined && Date.now() + ZAMAN_ASIMI_MS >= args.sonTarih) {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "erisilemedi" }, altyapi: true };
    }
    if (izinli.length > 0) {
      let adayHost = "";
      try { adayHost = new URL(aday).hostname.toLowerCase().replace(/^www\./, ""); } catch { adayHost = ""; }
      if (!adayHost || !alanAdiUyuyorMu(adayHost, izinli)) {
        return { durum: "red", red: { kaynakGorsel: aday, sebep: "kaynak-uyumsuz" }, altyapi: false };
      }
    }
    const normal = adayUrlNormalizeEt(aday);
    if (!normal) {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "acilmadi" }, altyapi: false };
    }
    if (logoVeyaTemaGorseliMi(aday)) {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "logo-veya-yer-tutucu" }, altyapi: false };
    }
    if (!hostGuvenliMi(normal.hostname) || !(await hostCozumlenipGuvenliMi(normal.hostname, resolveHost))) {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "erisilemedi" }, altyapi: true };
    }

    if (r2Aktif) {
      const hash = createHash("sha256").update(normal.normalized).digest("hex").slice(0, 24);
      const paylasimliYol = `${PAYLASIMLI_R2_ONEK}products/fatura/u-${hash}.webp`;
      const mevcut = await gorselDepodaVarMi({ yol: paylasimliYol, fetcher: depoFetcher });
      if (mevcut.var) {
        return {
          durum: "tamam",
          gorsel: {
            url: mevcut.url,
            kaynakGorsel: aday,
            kaynakSayfa: args.kaynakSayfa,
            genislik: mevcut.genislik ?? 0,
            yukseklik: mevcut.yukseklik ?? 0,
          },
        };
      }
      const kontrol = await kaynakGorseliniDogrula(aday, {
        ...args.bagimliliklar,
        kaynakSayfa: args.kaynakSayfa,
      });
      if (!kontrol.tamam || !kontrol.bayt || !kontrol.tur) {
        const sebep = kontrol.sebep ?? "acilmadi";
        return { durum: "red", red: { kaynakGorsel: aday, sebep }, altyapi: sebep === "erisilemedi" };
      }
      try {
        const webpBayt = await kanonikWebpHazirla(kontrol.bayt, kontrol.tur);
        const genislik = kontrol.genislik ?? 0;
        const yukseklik = kontrol.yukseklik ?? 0;
        const url = await gorselDepoyaYukle({
          admin: args.admin,
          yol: paylasimliYol,
          bayt: webpBayt,
          contentType: "image/webp",
          cacheControl: ONBELLEK_SANIYE,
          upsert: true,
          metadata: { width: String(genislik), height: String(yukseklik) },
          fetcher: depoFetcher,
        });
        return {
          durum: "tamam",
          gorsel: {
            url,
            kaynakGorsel: aday,
            kaynakSayfa: args.kaynakSayfa,
            genislik,
            yukseklik,
          },
        };
      } catch {
        return { durum: "red", red: { kaynakGorsel: aday, sebep: "depoya-yazilamadi" }, altyapi: true };
      }
    }

    const kontrol = await kaynakGorseliniDogrula(aday, {
      ...args.bagimliliklar,
      kaynakSayfa: args.kaynakSayfa,
    });
    if (!kontrol.tamam || !kontrol.bayt || !kontrol.tur) {
      const sebep = kontrol.sebep ?? "acilmadi";
      return { durum: "red", red: { kaynakGorsel: aday, sebep }, altyapi: sebep === "erisilemedi" };
    }

    try {
      const sikistirilmis = await gorseliSikistir(kontrol.bayt, kontrol.tur);
      const ozet = createHash("sha256").update(kontrol.bayt).digest("hex").slice(0, 24);
      const yol = `${guvenliSlug}/products/fatura/${ozet}.${sikistirilmis.uzanti}`;
      const url = await gorselDepoyaYukle({
        admin: args.admin,
        yol,
        bayt: sikistirilmis.bayt,
        contentType: sikistirilmis.tur,
        cacheControl: ONBELLEK_SANIYE,
        upsert: true,
      });
      return {
        durum: "tamam",
        gorsel: {
          url,
          kaynakGorsel: aday,
          kaynakSayfa: args.kaynakSayfa,
          genislik: kontrol.genislik ?? 0,
          yukseklik: kontrol.yukseklik ?? 0,
        },
      };
    } catch {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "depoya-yazilamadi" }, altyapi: true };
    }
  };

  const sonuclar = new Array<AdayIslemSonucu>(benzersizAdaylar.length);
  let sonraki = 0;
  const isciSayisi = Math.min(GORSEL_ESZAMANLILIK, benzersizAdaylar.length);
  await Promise.all(
    Array.from({ length: isciSayisi }, async () => {
      while (sonraki < benzersizAdaylar.length) {
        const i = sonraki;
        sonraki += 1;
        sonuclar[i] = await tekAdayIsle(benzersizAdaylar[i]);
      }
    }),
  );

  const gorseller: HazirlananGorsel[] = [];
  const reddedilenler: ReddedilenGorsel[] = [];
  let altyapiSorunu = false;
  for (const sonuc of sonuclar) {
    if (sonuc.durum === "tamam") {
      gorseller.push(sonuc.gorsel);
    } else {
      if (sonuc.altyapi) altyapiSorunu = true;
      reddedilenler.push(sonuc.red);
    }
  }

  return { gorseller, reddedilenler, altyapiSorunu };
}

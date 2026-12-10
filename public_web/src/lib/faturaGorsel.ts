import { createHash } from "node:crypto";
import sharp from "sharp";
import { ONBELLEK_SANIYE, UZUN_KENAR } from "@/lib/gorselSikistir";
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
  VARSAYILAN_GORSEL_ZAMAN_ASIMI_MS,
} from "@/lib/urunGorselIndir";
import {
  gecerliHexRenk,
  kosePiksellerindenZeminRengiCoz,
  kucultmeParametresizTamBoyUrl,
  STANDART_RESMI_WEB_ZEMINI,
  urlSeffafFormatOlabilirMi,
  type RgbaPiksel,
} from "@/lib/urunGorselZemini";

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
  zeminRengi?: string;
  seffafKenar?: boolean;
}

export interface GorselBagimliliklari {
  fetcher?: (input: string, init?: RequestInit) => Promise<Response>;
  resolveHost?: (hostname: string) => Promise<string[]>;
  kaynakSayfa?: string;
  sayfaZeminRengi?: string | null;
  zamanAsimiMs?: number;
}

export interface HazirlananGorsel {
  url: string;
  kaynakGorsel: string;
  kaynakSayfa: string;
  genislik: number;
  yukseklik: number;
  zeminRengi?: string;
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
const EK_GORSEL_GUVENLIK_PAYI_MS = 10_000;

function vektorDosyaUzantisiMi(url: URL): boolean {
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname).toLowerCase();
  } catch {
    pathname = url.pathname.toLowerCase();
  }
  return /\.(?:svg|ico)$/.test(pathname);
}

/**
 * Görsel baytlarına HİÇ DOKUNMADAN (salt-okunur) dış köşe piksellerini ve alpha kanalını inceler:
 * - Opak görselde dış köşe piksellerinin rengini (#FFFFFF, #F4F4F4, #121212 vb.) döndürür.
 * - Şeffaf görselde resmi sayfadan gelen zemin rengini, yoksa standart web tuvali (#FFFFFF) rengini döndürür.
 */
export async function gorselZeminRenginiOku(
  bayt: Uint8Array,
  sayfaZeminRengi?: string | null,
): Promise<{ zeminRengi: string; seffaf: boolean } | null> {
  try {
    const boy = 32;
    const { data, info } = await sharp(Buffer.from(bayt))
      .ensureAlpha()
      .resize(boy, boy, { fit: "fill" })
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (info.width !== boy || info.height !== boy || info.channels < 4) return null;

    const pikseller: RgbaPiksel[] = [];
    const dilimler = [
      [0, 3, 0, 3],
      [boy - 3, boy, 0, 3],
      [0, 3, boy - 3, boy],
      [boy - 3, boy, boy - 3, boy],
    ] as const;

    for (const [x0, x1, y0, y1] of dilimler) {
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const idx = (y * boy + x) * info.channels;
          pikseller.push([data[idx], data[idx + 1], data[idx + 2], data[idx + 3]]);
        }
      }
    }
    return kosePiksellerindenZeminRengiCoz(pikseller, sayfaZeminRengi);
  } catch {
    return null;
  }
}

async function baytlarirDogrulaVeOlc(
  hamBayt: Uint8Array,
  sayfaZeminRengi?: string | null,
): Promise<KaynakGorselDogrulamasi> {
  let bayt = hamBayt;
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
      const donusum = await goruntu
        .rotate()
        .resize({
          width: UZUN_KENAR,
          height: UZUN_KENAR,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp()
        .toBuffer({ resolveWithObject: true });
      bayt = new Uint8Array(donusum.data);
      genislik = donusum.info.width;
      yukseklik = donusum.info.height;
      tur = "image/webp";
    }
  } catch {
    return { tamam: false, sebep: "gorsel-degil" };
  }

  if (genislik <= 0 || yukseklik <= 0) return { tamam: false, sebep: "gorsel-degil" };

  const zeminAnalizi = await gorselZeminRenginiOku(bayt, sayfaZeminRengi);
  return {
    tamam: true,
    genislik,
    yukseklik,
    tur,
    bayt,
    ...(zeminAnalizi ? { zeminRengi: zeminAnalizi.zeminRengi, seffafKenar: zeminAnalizi.seffaf } : {}),
  };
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
  if (vektorDosyaUzantisiMi(url)) {
    return { tamam: false, sebep: "logo-veya-yer-tutucu" };
  }

  // URL üzerinde ?kirp=ok, ?width=300&quality=80 gibi bariz küçültme/kırpma parametresi varsa
  // önce aynı sunucudaki tam boy orijinal adresi dener; açılmazsa çalışan orijinal adresi korur.
  const tamBoyAday = kucultmeParametresizTamBoyUrl(adres);
  if (tamBoyAday) {
    const tamBoyIndirme = await indirUrunGorselBayti(tamBoyAday, {
      fetcher: bagimliliklar.fetcher,
      resolveHost: bagimliliklar.resolveHost,
      kaynakSayfa: bagimliliklar.kaynakSayfa,
      maksimumBayt: MAX_PRODUCT_IMAGE_SOURCE_BYTES,
      zamanAsimiMs: Math.min(bagimliliklar.zamanAsimiMs ?? VARSAYILAN_GORSEL_ZAMAN_ASIMI_MS, 5000),
      bekle: async () => undefined,
    });
    if (tamBoyIndirme.tamam) {
      const tamBoyKontrol = await baytlarirDogrulaVeOlc(tamBoyIndirme.bayt, bagimliliklar.sayfaZeminRengi);
      if (tamBoyKontrol.tamam) {
        return tamBoyKontrol;
      }
    }
  }

  const indirme = await indirUrunGorselBayti(adres, {
    fetcher: bagimliliklar.fetcher,
    resolveHost: bagimliliklar.resolveHost,
    kaynakSayfa: bagimliliklar.kaynakSayfa,
    maksimumBayt: MAX_PRODUCT_IMAGE_SOURCE_BYTES,
    ...(bagimliliklar.zamanAsimiMs ? { zamanAsimiMs: bagimliliklar.zamanAsimiMs } : {}),
  });
  if (!indirme.tamam) {
    return { tamam: false, sebep: indirme.sebep };
  }

  return baytlarirDogrulaVeOlc(indirme.bayt, bagimliliklar.sayfaZeminRengi);
}

function alanAdiUyuyorMu(hostname: string, izinli: string[]): boolean {
  const host = hostname.toLowerCase();
  return izinli.some((alan) => host === alan || host.endsWith(`.${alan}`));
}

const GORSEL_ESZAMANLILIK = 3;

type KaynakGorselUzantisi = "jpg" | "png" | "webp";

function gorselUzantisiSec(tur: string): KaynakGorselUzantisi {
  if (tur === "image/jpeg") return "jpg";
  if (tur === "image/png") return "png";
  return "webp";
}

function urlUzantiAdaylari(url: URL): KaynakGorselUzantisi[] {
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname).toLowerCase();
  } catch {
    pathname = url.pathname.toLowerCase();
  }
  if (/\.jpe?g$/.test(pathname)) return ["jpg"];
  if (/\.png$/.test(pathname)) return ["png"];
  if (/\.webp$/.test(pathname)) return ["webp"];
  return ["jpg", "png", "webp"];
}

function adayUrlNormalizeEt(aday: string): { normalized: string; hostname: string; url: URL } | null {
  let url: URL;
  try {
    url = new URL(aday.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  return { normalized: url.toString(), hostname: url.hostname, url };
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
  sayfaZeminRengi?: string | null;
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
  const sayfaZeminRengi = gecerliHexRenk(args.sayfaZeminRengi ?? args.bagimliliklar?.sayfaZeminRengi);

  const tekAdayIsle = async (aday: string, sira: number): Promise<AdayIslemSonucu> => {
    const birincilMi = sira === 0;
    const gerekliPay = birincilMi ? ZAMAN_ASIMI_MS : EK_GORSEL_GUVENLIK_PAYI_MS;
    if (args.sonTarih !== undefined && Date.now() + gerekliPay >= args.sonTarih) {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "erisilemedi" }, altyapi: true };
    }
    if (izinli.length > 0) {
      let adayHost = "";
      try {
        adayHost = new URL(aday).hostname.toLowerCase().replace(/^www\./, "");
      } catch {
        adayHost = "";
      }
      if (!adayHost || !alanAdiUyuyorMu(adayHost, izinli)) {
        return { durum: "red", red: { kaynakGorsel: aday, sebep: "kaynak-uyumsuz" }, altyapi: false };
      }
    }
    const normal = adayUrlNormalizeEt(aday);
    if (!normal) {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "acilmadi" }, altyapi: false };
    }
    if (vektorDosyaUzantisiMi(normal.url)) {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "logo-veya-yer-tutucu" }, altyapi: false };
    }
    if (!hostGuvenliMi(normal.hostname) || !(await hostCozumlenipGuvenliMi(normal.hostname, resolveHost))) {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "erisilemedi" }, altyapi: true };
    }

    const hash = createHash("sha256").update(normal.normalized).digest("hex").slice(0, 24);

    if (r2Aktif) {
      for (const adayUzanti of urlUzantiAdaylari(normal.url)) {
        const paylasimliYol = `${PAYLASIMLI_R2_ONEK}products/fatura/u-${hash}.${adayUzanti}`;
        const mevcut = await gorselDepodaVarMi({ yol: paylasimliYol, fetcher: depoFetcher });
        if (mevcut.var) {
          const hitZemin =
            mevcut.zeminRengi ??
            (sayfaZeminRengi ?? (urlSeffafFormatOlabilirMi(paylasimliYol) && args.sayfaZeminRengi !== undefined ? STANDART_RESMI_WEB_ZEMINI : undefined));
          return {
            durum: "tamam",
            gorsel: {
              url: mevcut.url,
              kaynakGorsel: aday,
              kaynakSayfa: args.kaynakSayfa,
              genislik: mevcut.genislik ?? 0,
              yukseklik: mevcut.yukseklik ?? 0,
              ...(hitZemin ? { zeminRengi: hitZemin } : {}),
            },
          };
        }
      }
    }

    const kalanMs = args.sonTarih !== undefined ? args.sonTarih - Date.now() : undefined;
    const istekZamanAsimiMs =
      kalanMs !== undefined
        ? Math.max(2500, Math.min(birincilMi ? VARSAYILAN_GORSEL_ZAMAN_ASIMI_MS : 8000, kalanMs - 1500))
        : args.bagimliliklar?.zamanAsimiMs;

    const kontrol = await kaynakGorseliniDogrula(aday, {
      ...args.bagimliliklar,
      kaynakSayfa: args.kaynakSayfa,
      sayfaZeminRengi,
      ...(istekZamanAsimiMs ? { zamanAsimiMs: istekZamanAsimiMs } : {}),
    });
    if (!kontrol.tamam || !kontrol.bayt || !kontrol.tur) {
      const sebep = kontrol.sebep ?? "acilmadi";
      return { durum: "red", red: { kaynakGorsel: aday, sebep }, altyapi: sebep === "erisilemedi" };
    }

    const uzanti = gorselUzantisiSec(kontrol.tur);
    const genislik = kontrol.genislik ?? 0;
    const yukseklik = kontrol.yukseklik ?? 0;
    const zeminRengi = kontrol.zeminRengi;

    if (r2Aktif) {
      const paylasimliYol = `${PAYLASIMLI_R2_ONEK}products/fatura/u-${hash}.${uzanti}`;
      try {
        const url = await gorselDepoyaYukle({
          admin: args.admin,
          yol: paylasimliYol,
          bayt: kontrol.bayt,
          contentType: kontrol.tur,
          cacheControl: ONBELLEK_SANIYE,
          upsert: true,
          metadata: {
            width: String(genislik),
            height: String(yukseklik),
            ...(zeminRengi ? { surface: zeminRengi.slice(1) } : {}),
          },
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
            ...(zeminRengi ? { zeminRengi } : {}),
          },
        };
      } catch {
        if (process.env.VERCEL_ENV === "production" || !args.admin?.storage) {
          return { durum: "red", red: { kaynakGorsel: aday, sebep: "depoya-yazilamadi" }, altyapi: true };
        }
      }
    }

    try {
      const yol = `${guvenliSlug}/products/fatura/u-${hash}.${uzanti}`;
      const url = await gorselDepoyaYukle({
        admin: args.admin,
        yol,
        bayt: kontrol.bayt,
        contentType: kontrol.tur,
        cacheControl: ONBELLEK_SANIYE,
        upsert: true,
        r2Atla: true,
      });
      return {
        durum: "tamam",
        gorsel: {
          url,
          kaynakGorsel: aday,
          kaynakSayfa: args.kaynakSayfa,
          genislik,
          yukseklik,
          ...(zeminRengi ? { zeminRengi } : {}),
        },
      };
    } catch {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "depoya-yazilamadi" }, altyapi: true };
    }
  };

  const sonuclar = new Array<AdayIslemSonucu>(benzersizAdaylar.length);
  // Zaman bütçesi daraldıysa (< 18 sn) önce 1. ana görseli tek başına garantile; geniş bütçede 3 işçiyi paralel koş.
  const darButce =
    args.sonTarih !== undefined &&
    benzersizAdaylar.length > 1 &&
    args.sonTarih - Date.now() < EK_GORSEL_GUVENLIK_PAYI_MS * 2;

  let sonraki = 0;
  if (darButce) {
    sonuclar[0] = await tekAdayIsle(benzersizAdaylar[0], 0);
    sonraki = 1;
  }

  const kalanUzunluk = benzersizAdaylar.length - sonraki;
  if (kalanUzunluk > 0) {
    const isciSayisi = Math.min(GORSEL_ESZAMANLILIK, kalanUzunluk);
    await Promise.all(
      Array.from({ length: isciSayisi }, async () => {
        while (sonraki < benzersizAdaylar.length) {
          const i = sonraki;
          sonraki += 1;
          sonuclar[i] = await tekAdayIsle(benzersizAdaylar[i], i);
        }
      }),
    );
  }

  const gorseller: HazirlananGorsel[] = [];
  const reddedilenler: ReddedilenGorsel[] = [];
  let hamAltyapiSorunu = false;
  for (const sonuc of sonuclar) {
    if (sonuc.durum === "tamam") {
      gorseller.push(sonuc.gorsel);
    } else {
      if (sonuc.altyapi) hamAltyapiSorunu = true;
      reddedilenler.push(sonuc.red);
    }
  }

  // 1. ana görsel (veya en az 1 resmi görsel) doğrulandığında 2./3. görsel zaman bütçesine takılsa bile kart eksik sayılmaz.
  const altyapiSorunu = gorseller.length === 0 && hamAltyapiSorunu;

  return { gorseller, reddedilenler, altyapiSorunu };
}

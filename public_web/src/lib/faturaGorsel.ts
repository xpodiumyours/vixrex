import { createHash } from "node:crypto";
import sharp from "sharp";
import { ONBELLEK_SANIYE } from "@/lib/gorselSikistir";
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
import { gercekUrunGorseliMiDogrula, type UrunGorseliKararIstegi } from "@/lib/faturaPriz";
import { kokAlanAdi } from "@/lib/faturaSiteHaritasi";
import { telifEngelliKaynaklariOku } from "@/lib/telifKalkani";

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
  zamanAsimiMs?: number;
  kararIstemcisi?: UrunGorseliKararIstegi;
  geminiApiKey?: string;
  urunAdi?: string;
  renk?: string;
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
  aciklama?: string;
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

async function baytlarirDogrulaVeOlc(hamBayt: Uint8Array): Promise<KaynakGorselDogrulamasi> {
  if (hamBayt.byteLength > MAX_PRODUCT_IMAGE_SOURCE_BYTES) {
    return { tamam: false, sebep: "cok-buyuk" };
  }

  let tur: string;
  let genislik: number;
  let yukseklik: number;
  try {
    const goruntu = sharp(Buffer.from(hamBayt));
    const bilgi = await goruntu.metadata();
    if (bilgi.format === "svg") {
      return { tamam: false, sebep: "logo-veya-yer-tutucu" };
    }
    const turler: Record<string, string> = {
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      avif: "image/avif",
    };
    const hamFormat = bilgi.format === "heif" && bilgi.compression === "av1" ? "avif" : (bilgi.format ?? "");
    tur = turler[hamFormat];
    genislik = bilgi.width ?? 0;
    yukseklik = bilgi.height ?? 0;
    if (!tur) {
      return { tamam: false, sebep: "gorsel-degil" };
    }
  } catch {
    return { tamam: false, sebep: "gorsel-degil" };
  }

  if (genislik <= 0 || yukseklik <= 0) return { tamam: false, sebep: "gorsel-degil" };

  return {
    tamam: true,
    genislik,
    yukseklik,
    tur,
    bayt: hamBayt,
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

  return baytlarirDogrulaVeOlc(indirme.bayt);
}

function alanAdiUyuyorMu(hostname: string, izinli: string[]): boolean {
  const host = hostname.toLowerCase();
  return izinli.some((alan) => host === alan || host.endsWith(`.${alan}`));
}

const GORSEL_ESZAMANLILIK = 3;

type KaynakGorselUzantisi = "jpg" | "png" | "webp" | "avif";

function gorselUzantisiSec(tur: string): KaynakGorselUzantisi {
  if (tur === "image/jpeg") return "jpg";
  if (tur === "image/png") return "png";
  if (tur === "image/avif") return "avif";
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
  if (/\.avif$/.test(pathname)) return ["avif"];
  return ["jpg", "png", "webp"];
}

function kaynakSayfaNormalizeEt(deger: string): string {
  const ham = deger.trim();
  if (!ham) return "";
  try {
    const url = new URL(ham);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    return url.toString();
  } catch {
    return "";
  }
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

  const adayAlanAdlari = benzersizAdaylar
    .map((aday) => {
      const normal = adayUrlNormalizeEt(aday);
      return normal ? kokAlanAdi(normal.hostname) : "";
    })
    .filter(Boolean);
  const kaynakSayfaAlani = kokAlanAdi(args.kaynakSayfa);
  if (kaynakSayfaAlani) adayAlanAdlari.push(kaynakSayfaAlani);
  const adayUrlSeti = new Set(
    benzersizAdaylar
      .map((aday) => adayUrlNormalizeEt(aday)?.normalized)
      .filter((v): v is string => Boolean(v)),
  );
  const adayHashleri = [...adayUrlSeti].map((url) =>
    createHash("sha256").update(url).digest("hex").slice(0, 24),
  );
  const kaynakSayfaNormalize = kaynakSayfaNormalizeEt(args.kaynakSayfa);
  let engelliKaynaklar: { engelliAlanlar: Set<string>; engelliUrller: Set<string>; engelliHashler: Set<string> };
  try {
    engelliKaynaklar = await telifEngelliKaynaklariOku(args.admin, {
      alanAdlari: [...new Set(adayAlanAdlari)],
      gorselUrlleri: [...new Set([...adayUrlSeti, ...(kaynakSayfaNormalize ? [kaynakSayfaNormalize] : [])])],
      gorselHashleri: adayHashleri,
    });
  } catch {
    engelliKaynaklar = { engelliAlanlar: new Set(), engelliUrller: new Set(), engelliHashler: new Set() };
  }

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

    const hash = createHash("sha256").update(normal.normalized).digest("hex").slice(0, 24);
    const adayKokAlani = kokAlanAdi(normal.hostname);
    const kaynakSayfaKokAlani = kokAlanAdi(args.kaynakSayfa);
    if (
      (adayKokAlani && engelliKaynaklar.engelliAlanlar.has(adayKokAlani)) ||
      (kaynakSayfaKokAlani && engelliKaynaklar.engelliAlanlar.has(kaynakSayfaKokAlani)) ||
      (kaynakSayfaNormalize !== "" && engelliKaynaklar.engelliUrller.has(kaynakSayfaNormalize)) ||
      engelliKaynaklar.engelliUrller.has(normal.normalized) ||
      engelliKaynaklar.engelliHashler.has(hash)
    ) {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "kaynak-uyumsuz" }, altyapi: false };
    }

    if (!hostGuvenliMi(normal.hostname) || !(await hostCozumlenipGuvenliMi(normal.hostname, resolveHost))) {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "erisilemedi" }, altyapi: true };
    }

    if (r2Aktif) {
      for (const adayUzanti of urlUzantiAdaylari(normal.url)) {
        const paylasimliYol = `${PAYLASIMLI_R2_ONEK}products/fatura/u-${hash}.${adayUzanti}`;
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
      ...(istekZamanAsimiMs ? { zamanAsimiMs: istekZamanAsimiMs } : {}),
    });
    if (!kontrol.tamam || !kontrol.bayt || !kontrol.tur) {
      const sebep = kontrol.sebep ?? "acilmadi";
      return { durum: "red", red: { kaynakGorsel: aday, sebep }, altyapi: sebep === "erisilemedi" };
    }

    const karar = await gercekUrunGorseliMiDogrula({
      buffer: Buffer.from(kontrol.bayt),
      mimeType: kontrol.tur,
      ...(args.bagimliliklar?.urunAdi ? { urunAdi: args.bagimliliklar.urunAdi } : {}),
      ...(args.bagimliliklar?.renk ? { renk: args.bagimliliklar.renk } : {}),
      ...(args.bagimliliklar?.geminiApiKey ? { apiKey: args.bagimliliklar.geminiApiKey } : {}),
      ...(args.bagimliliklar?.kararIstemcisi ? { client: args.bagimliliklar.kararIstemcisi } : {}),
    });
    if (!karar.gecerli) {
      return {
        durum: "red",
        red: { kaynakGorsel: aday, sebep: "logo-veya-yer-tutucu", ...(karar.aciklama ? { aciklama: karar.aciklama } : {}) },
        altyapi: false,
      };
    }
    if (karar.atlandi) {
      console.warn("[faturaGorsel] GÃ¶rsel logo kararÄ± atlandÄ±, gÃ¶rsel doÄŸrulanmadan geÃ§ti:", aday);
    }

    const uzanti = gorselUzantisiSec(kontrol.tur);
    const genislik = kontrol.genislik ?? 0;
    const yukseklik = kontrol.yukseklik ?? 0;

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
        },
      };
    } catch {
      return { durum: "red", red: { kaynakGorsel: aday, sebep: "depoya-yazilamadi" }, altyapi: true };
    }
  };

  const sonuclar = new Array<AdayIslemSonucu>(benzersizAdaylar.length);
  // Zaman bÃ¼tÃ§esi daraldÄ±ysa (< 18 sn) Ã¶nce 1. ana gÃ¶rseli tek baÅŸÄ±na garantile; geniÅŸ bÃ¼tÃ§ede 3 iÅŸÃ§iyi paralel koÅŸ.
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
  // 1. ana gÃ¶rsel (veya en az 1 resmi gÃ¶rsel) doÄŸrulandÄ±ÄŸÄ±nda 2./3. gÃ¶rsel zaman bÃ¼tÃ§esine takÄ±lsa bile kart eksik sayÄ±lmaz.
  const altyapiSorunu = gorseller.length === 0 && hamAltyapiSorunu;

  return { gorseller, reddedilenler, altyapiSorunu };
}

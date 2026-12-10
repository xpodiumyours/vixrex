export const STANDART_RESMI_WEB_ZEMINI = "#FFFFFF";
export const FATURA_MAKS_RESMI_GORSEL = 3;

export function gecerliHexRenk(deger: unknown): string | null {
  if (typeof deger !== "string") return null;
  const temiz = deger.trim();
  const kisa = /^#([0-9a-fA-F]{3})$/.exec(temiz);
  if (kisa) {
    const [r, g, b] = kisa[1].toUpperCase().split("");
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const tam = /^#([0-9a-fA-F]{6})$/.exec(temiz);
  if (tam) {
    return `#${tam[1].toUpperCase()}`;
  }
  return null;
}

export function rgbHex(r: number, g: number, b: number): string {
  const sinirla = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const hex = (n: number) => sinirla(n).toString(16).padStart(2, "0").toUpperCase();
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function medyan(sayilar: number[]): number {
  if (!sayilar.length) return 255;
  const sirali = [...sayilar].sort((a, b) => a - b);
  const orta = Math.floor(sirali.length / 2);
  return sirali.length % 2 === 1
    ? sirali[orta]
    : Math.round((sirali[orta - 1] + sirali[orta]) / 2);
}

export type RgbaPiksel = readonly [number, number, number, number];

/**
 * Görselin dış köşe piksellerini salt-okunur inceleyerek resmi ürün sahnesi zeminini belirler:
 * - Köşeler şeffafsa (alpha < 250): resmi sayfadan gelen zemin rengini, yoksa standart web tuvali (#FFFFFF) rengini döndürür.
 * - Köşeler opaksa: fotoğrafın kendi dış köşe piksellerinin medyan rengini (#FFFFFF, #F4F4F4, #121212 vb.) döndürür.
 */
export function kosePiksellerindenZeminRengiCoz(
  pikseller: ReadonlyArray<RgbaPiksel>,
  sayfaZeminRengi?: string | null,
): { zeminRengi: string; seffaf: boolean } {
  const resmiSayfaRengi = gecerliHexRenk(sayfaZeminRengi) ?? STANDART_RESMI_WEB_ZEMINI;
  if (!pikseller.length) {
    return { zeminRengi: resmiSayfaRengi, seffaf: true };
  }

  let saydamSayisi = 0;
  const opakR: number[] = [];
  const opakG: number[] = [];
  const opakB: number[] = [];

  for (const [r, g, b, a] of pikseller) {
    if (a < 250) {
      saydamSayisi += 1;
    } else {
      opakR.push(r);
      opakG.push(g);
      opakB.push(b);
    }
  }

  if (opakR.length === 0 || saydamSayisi * 4 >= pikseller.length) {
    return { zeminRengi: resmiSayfaRengi, seffaf: true };
  }

  const r = medyan(opakR);
  const g = medyan(opakG);
  const b = medyan(opakB);
  if (r >= 252 && g >= 252 && b >= 252) {
    return { zeminRengi: STANDART_RESMI_WEB_ZEMINI, seffaf: false };
  }
  return { zeminRengi: rgbHex(r, g, b), seffaf: false };
}

export function urlSeffafFormatOlabilirMi(src: string | null | undefined): boolean {
  if (typeof src !== "string") return false;
  const temiz = src.trim();
  if (!temiz) return false;
  let yol = temiz;
  try {
    yol = new URL(temiz, "https://vixrex.com").pathname;
  } catch {
    yol = temiz.split("?")[0]?.split("#")[0] ?? temiz;
  }
  return /\.(?:png|webp)$/i.test(yol);
}

/**
 * Mevcut kayıtlı ürünlerde metadata.imageSurfaceColor henüz yazılmamışsa ve
 * CDN CORS başlığı dönmediği için tarayıcıda piksel okunamıyorsa güvenli zemin kararı:
 * Şeffaf kanal taşıyabilen (.png / .webp) veya fatura resmi katalog ürünlerinde
 * resmi web sayfası tuvali standardı (#FFFFFF) uygulanır; şeffaf ürünler #0B1730 karanlığına gömülmez.
 */
export function mevcutUrunCorsFallbackZemini(args: {
  src: string | null | undefined;
  faturaUrunuMu?: boolean;
  sayfaZeminRengi?: string | null;
}): string | null {
  const acikRenk = gecerliHexRenk(args.sayfaZeminRengi);
  if (acikRenk) return acikRenk;
  if (urlSeffafFormatOlabilirMi(args.src) || args.faturaUrunuMu === true) {
    return STANDART_RESMI_WEB_ZEMINI;
  }
  return null;
}

const KUCULTME_SORGU_ANAHTARLARI = new Set([
  "kirp",
  "crop",
  "thumb",
  "thumbnail",
  "width",
  "w",
  "height",
  "h",
  "maxwidth",
  "maxheight",
  "resize",
  "fit",
  "quality",
  "q",
  "scale",
  "sz",
  "size",
]);

const IMZALI_URL_ANAHTARLARI = [
  "sig",
  "signature",
  "token",
  "expires",
  "x-amz-",
  "x-goog-",
  " policy",
  "hash",
  "auth",
];

/**
 * Aynı sunucudaki görsel adresinde bariz CMS küçültme/kırpma sorgu parametreleri
 * (?kirp=ok, ?width=300&quality=80 vb.) varsa tam boy orijinal aday URL'yi üretir.
 * İmzalı CDN adreslerine dokunmaz; küçültme parametresi yoksa null döndürür.
 */
export function kucultmeParametresizTamBoyUrl(adres: string): string | null {
  if (typeof adres !== "string") return null;
  let url: URL;
  try {
    url = new URL(adres.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !url.search) return null;

  const anahtarlar = [...url.searchParams.keys()].map((k) => k.toLowerCase());
  if (anahtarlar.some((k) => IMZALI_URL_ANAHTARLARI.some((imza) => k === imza.trim() || k.startsWith(imza.trim())))) {
    return null;
  }

  let silindi = false;
  for (const key of [...url.searchParams.keys()]) {
    if (KUCULTME_SORGU_ANAHTARLARI.has(key.toLowerCase())) {
      url.searchParams.delete(key);
      silindi = true;
    }
  }
  if (!silindi) return null;
  url.hash = "";
  const yeni = url.toString();
  return yeni !== adres.trim() ? yeni : null;
}

export function urunKayitliZeminRengi(metadata: unknown, katalogZemin?: unknown): string | null {
  const katalogRenk = gecerliHexRenk(katalogZemin);
  if (katalogRenk) return katalogRenk;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  return gecerliHexRenk((metadata as { imageSurfaceColor?: unknown }).imageSurfaceColor);
}

// Fatura satırını üretici kataloğuyla buluşturan TEK yer.
//
// Bilerek fotoğrafı KİM okursa okusun (telefon uygulaması, Başak, ileride
// tarayıcı) bu fonksiyona aynı şekilde girer. Katalog eşleştirme mantığı
// burada tek kopya durur; farklı okuyucular kendi eşleştirme kuralını
// yazmaz — ikinci bir "hangi ürün bu" kararı hiçbir yerde tekrarlanmaz.

import type { ProductAttributeValue } from "@/lib/productRichData";
import { FATURA_MAKS_RESMI_GORSEL, gecerliHexRenk } from "@/lib/urunGorselZemini";

export interface HamFaturaSatiri {
  hamSatir?: string;
  model: string;
  ad: string;
  barkod: string;
  varyant: string;
  beden: string;
  marka?: string;
  adet: number | null;
  birim?: string;
  alisBirimFiyat: number | null;
  satirToplam: number | null;
  guven: number;
  siteAciklama?: string;
  siteGorsel?: string;
  siteGorseller?: string[];
  siteGorselZeminRengi?: string;
  siteKategori?: string;
  siteOzellikler?: ProductAttributeValue[];
  uretici?: string;
  gramaj?: string;
  satirNo?: number | null;
  dogrulamaDurumu?: string;
  eslesenBilgiler?: unknown;
  eksikler?: string[];
  gorselDogrulamaDurumu?: string;
  duplicateGroup?: string | null;
  canonicalRowId?: string | null;
  kaynaklar?: Array<string | Record<string, unknown>>;
  siteUrunVaryantlari?: Array<{ id: string; secenekler: Array<{ key: string; value: string }>; barkod: string; gorseller: string[] }>;
  siteSayfa?: string;
  siteMarka?: string;
  siteEslesti?: boolean;
  siteAd?: string;
  siteDayanak?: "kod" | "barkod" | "ad";
  sayfaDogrulandi?: boolean;
}

/**
 * Her satırın dört sonuçtan biri vardır:
 * kanitli · eksik · celiski · iz-yok.
 */
export type SatirSonucu = "kanitli" | "eksik" | "celiski" | "iz-yok";

export interface KatalogBilgisi {
  firma: string;
  kaynakFirma: string;
  dayanak: "kod" | "barkod" | "ad";
  resmiAd: string;
  marka: string;
  aciklama: string;
  gorseller: string[];
  gorselAdaylari: string[];
  gorselZeminRengi?: string;
  kategori?: string;
  beden?: string;
  varyant?: string;
  faturaRengi?: string;
  ozellikler?: ProductAttributeValue[];
  uretici?: string;
  gramaj?: string;
  satirNo?: number | null;
  dogrulamaDurumu?: string;
  eslesenBilgiler?: unknown;
  eksikler?: string[];
  gorselDogrulamaDurumu?: string;
  duplicateGroup?: string | null;
  canonicalRowId?: string | null;
  kaynaklar?: Array<string | Record<string, unknown>>;
  urunVaryantlari?: Array<{ id: string; secenekler: Array<{ key: string; value: string }>; barkod: string; gorseller: string[] }>;
  varyantlar?: Array<{ ad: string; barkod: string; gorseller: string[] }>;
  kaynak: string;
}

export interface CeliskiBilgisi {
  dayanak: "kod" | "barkod" | "ad";
  adaylar: Array<{
    ad: string;
    kaynak: string;
    aciklama?: string;
    gorseller?: string[];
    kod?: string;
    barkod?: string;
    marka?: string;
  }>;
}

export interface EslesmisFaturaSatiri extends HamFaturaSatiri {
  katalog: KatalogBilgisi | null;
  sonuc: SatirSonucu;
  celiski?: CeliskiBilgisi;
  /**
   * Esnafa gösterilecek şüphe notu. Eşleşme kuruldu ama kanıt zayıfsa
   * doldurulur; dolu olan satır toplu onaydan çıkar, tek tek bakılır.
   */
  uyari?: string;
}

export function eslesmeyenSatir(satir: HamFaturaSatiri): EslesmisFaturaSatiri {
  return { ...satir, katalog: null, sonuc: "eksik" };
}

function gecerliHttpsUrl(hamDeger: unknown): URL | null {
  if (typeof hamDeger !== "string") return null;
  const ham = hamDeger.trim();
  if (!ham || /\s/.test(ham)) return null;
  let url: URL;
  try {
    url = new URL(ham);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = url.hostname.toLocaleLowerCase("tr-TR").replace(/^www\./, "").replace(/\.$/, "");
  if (
    !host ||
    !host.includes(".") ||
    host === "localhost" ||
    host.endsWith(".local") ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) ||
    host.includes(":") ||
    host === "vertexaisearch.cloud.google.com" ||
    host.endsWith(".vertexaisearch.cloud.google.com")
  ) {
    return null;
  }
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname).toLowerCase();
  } catch {
    pathname = url.pathname.toLowerCase();
  }
  if (/\.(?:svg|ico)$/.test(pathname)) return null;
  return url;
}

function kanonikSiteSayfasi(hamDeger: unknown): string {
  const url = gecerliHttpsUrl(hamDeger);
  if (!url) return "";
  url.hash = "";
  if (url.pathname.replace(/\/+$/, "") === "" && url.search === "") return "";
  return url.toString();
}

function safGorselListesi(seciliGorsel: unknown, adaylar: readonly unknown[]): string[] {
  const sonuc: string[] = [];
  for (const ham of [seciliGorsel, ...adaylar]) {
    const metin = typeof ham === "string" ? ham.trim() : "";
    if (!metin) continue;
    const adayUrl = metin.startsWith("//") && !metin.startsWith("///") ? `https:${metin}` : metin;
    if (!gecerliHttpsUrl(adayUrl)) continue;
    if (!sonuc.includes(adayUrl)) sonuc.push(adayUrl);
  }
  return sonuc.slice(0, FATURA_MAKS_RESMI_GORSEL);
}

export function siteKartiniUygula(satir: EslesmisFaturaSatiri): EslesmisFaturaSatiri {
  const sayfa = kanonikSiteSayfasi(satir.siteSayfa);
  const resmiAd = (satir.siteAd ?? "").trim();
  const gorseller = safGorselListesi(satir.siteGorsel, satir.siteGorseller ?? []);
  if (satir.siteEslesti !== true || !resmiAd || !sayfa)
    return satir.sonuc === "kanitli" ? { ...satir, sonuc: "eksik" } : satir;
  // Luna has decided the official product identity; technical transport never grades the match.
  return {
    ...satir, sonuc: "kanitli",
    katalog: {
      firma: satir.katalog?.firma ?? "",
      kaynakFirma: satir.siteMarka || satir.katalog?.kaynakFirma || "",
      dayanak: satir.siteDayanak ?? "ad",
      resmiAd, marka: satir.siteMarka || satir.marka || satir.katalog?.marka || "",
      aciklama: (satir.siteAciklama ?? "").trim(),
      gorseller, gorselAdaylari: gorseller,
      ...(gecerliHexRenk(satir.siteGorselZeminRengi ?? satir.katalog?.gorselZeminRengi)
        ? { gorselZeminRengi: gecerliHexRenk(satir.siteGorselZeminRengi ?? satir.katalog?.gorselZeminRengi)! }
        : {}),
      kategori: satir.siteKategori ?? "",
      ozellikler: satir.siteOzellikler ?? [],
      urunVaryantlari: satir.siteUrunVaryantlari ?? [],
      kaynak: sayfa,
    },
  };
}

export function sonucOzeti(
  satirlar: EslesmisFaturaSatiri[],
): Record<"kanitli" | "eksik" | "celiski" | "izYok", number> {
  const ozet = { kanitli: 0, eksik: 0, celiski: 0, izYok: 0 };
  for (const satir of satirlar) {
    if (satir.sonuc === "iz-yok") ozet.izYok += 1;
    else ozet[satir.sonuc] += 1;
  }
  return ozet;
}

import type { ProductAttributeValue } from "@/lib/productRichData";
import { SUPPLIER_PERMISSION_UUID_RE, sanitizePermissionText } from "@/lib/supplierPermissionRequest";
import { kartDegerlendir, type KartDurumu } from "@/lib/faturaKartDurumu";
import { faturaKatalogMetadatasi } from "@/lib/faturaUrunIcerigi";

export interface CeliskiBilgisi {
  dayanak: "kod" | "barkod" | "ad";
  adaylar: Array<{ ad: string; kaynak: string; gorseller?: string[] }>;
}

export interface FaturaSatiri {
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
  sonuc: KartDurumu;
  uyari?: string;
  celiski?: CeliskiBilgisi;
  katalog: KatalogBilgisi | null;
  gorsel?: string | null;
}

export interface KatalogBilgisi {
  firma: string;
  kaynakFirma: string;
  dayanak: "kod" | "barkod" | "ad";
  izinDurumu: "yok" | "bekliyor" | "var";
  resmiAd: string;
  marka: string;
  aciklama: string;
  gorseller: string[];
  gorselAdaylari: string[];
  kategori?: string;
  beden?: string;
  varyant?: string;
  uretici?: string;
  gramaj?: string;
  dogrulamaDurumu?: string;
  ozellikler?: ProductAttributeValue[];
  urunVaryantlari?: Array<{ id: string; secenekler: Array<{ key: string; value: string }>; barkod: string; gorseller: string[] }>;
  varyantlar?: Array<{ ad: string; barkod: string; gorseller: string[] }>;
  kaynak: string;
}

export interface AyniAlisverisAdayi {
  islemKimligi: string;
  iliski: "ayni" | "olasi";
  sebep: string;
  belgeTuru: string;
  belgeNo: string;
  belgeTarihi: string | null;
  satirSayisi: number;
  satirlar: Array<{ kod: string; adet: number | null }>;
}

export interface KayitliSahipDurumu {
  satisFiyati?: string;
  stok?: string;
  stokOnaylandi?: boolean;
  kategoriId?: string;
  onayli?: boolean;
  esnafGorselleri?: string[];
}

export interface FaturaOkumaSatiri extends FaturaSatiri {
  satirId?: string;
  sahipDurumu?: KayitliSahipDurumu | null;
  urunId?: string | null;
  birlestirmeAdayi?: { id: string; ad: string } | null;
}

export interface OncekiIslem {
  islemKimligi: string;
  durum: string;
  tedarikci: string;
  olusturma: string;
  satirSayisi: number;
}

export interface FaturaOkumaSonucu {
  otomatikTaslakRaporu?: { kaydedildi: number; atlandi: number; bekleyen: number; birlestirmeBekleyen?: number; hatalar: string[] };
  taslakKayitUyarisi?: string;
  ozetSatiri?: string;
  hazirlaniyor?: boolean;
  asama?: string;
  maliyetOzeti?: {
    kayitSayisi: number;
    gercekUsd: number;
    tahminiUsd: number;
    tahminiKayitSayisi: number;
    ayrilanButceUsd: number;
  };
  satirlar: FaturaOkumaSatiri[];
  belgeToplami: number | null;
  belgeAdedi: number | null;
  belge?: { malBedeli?: number | null; kdvTutari?: number | null; indirimTutari?: number | null; odenecekToplam?: number | null };
  belgeUyarisi?: string;
  tedarikci: string;
  tedarikciVergiNo?: string;
  tedarikciAdres?: string;
  tedarikciSite?: string;
  katalogEslesmesi?: number;
  sonucOzeti?: Record<string, number>;
  islemKimligi?: string | null;
  ayniAlisveris?: AyniAlisverisAdayi[];
  aramaSuruyor?: boolean;
}

export interface SatirDurumu extends FaturaSatiri {
  satirId?: string;
  satisFiyati: string;
  onayli: boolean;
  kategoriId: string;
  stok: string;
  stokOnaylandi: boolean;
  esnafGorselleri: string[];
  ayniAlisverisTekrari?: boolean;
  urunId?: string | null;
  birlestirmeAdayi?: { id: string; ad: string } | null;
}

export interface IzinTalebiGonderi {
  slug: string;
  supplierName: string;
  brand: string;
  lineIds: string[];
  productIds: string[];
}

export const GUVEN_ESIGI = 0.7;
export const MAKS_BAYT = 4 * 1024 * 1024;
export const MAKS_SAYFA = 3;
export const TOPLU_UST_SINIR = 100;
export const BEKLEYEN_FATURA_ANAHTAR = "vixrex:fatura-bekleyen-islem:";

export function bekleyenFaturaAnahtari(storeSlug: string): string {
  return `${BEKLEYEN_FATURA_ANAHTAR}${encodeURIComponent(storeSlug)}`;
}

export function bekleyenIslemKimliginiOku(storeSlug: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const kimlik = window.localStorage.getItem(bekleyenFaturaAnahtari(storeSlug));
    return kimlik?.trim() || null;
  } catch {
    return null;
  }
}

export function bekleyenIslemKimliginiKaydet(storeSlug: string, islemKimligi: string): void {
  if (typeof window === "undefined" || !islemKimligi.trim()) return;
  try {
    window.localStorage.setItem(bekleyenFaturaAnahtari(storeSlug), islemKimligi);
  } catch {
    return;
  }
}

export function bekleyenIslemKimliginiSil(storeSlug: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(bekleyenFaturaAnahtari(storeSlug));
  } catch {
    return;
  }
}

export function paraYaz(n: number | null): string {
  if (n === null) return "—";
  return `${n.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} TL`;
}

export function fiyatSayisi(ham: string): number | null {
  const giris = ham.trim().replace(/\s/g, "");
  const temiz = giris.includes(",") ? giris.replace(/\./g, "").replace(",", ".") : giris;
  if (!temiz) return null;
  const n = Number(temiz);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function stokSayisi(ham: string): number | null {
  const temiz = ham.trim();
  if (!temiz) return null;
  const n = Number(temiz);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function faturaSatiriDurumunuHazirla(
  satir: FaturaOkumaSatiri,
  kategoriId: string,
): SatirDurumu {
  const kayitli = satir.sahipDurumu;
  return {
    ...satir,
    satisFiyati: kayitli?.satisFiyati ?? "",
    onayli: kayitli?.onayli === true,
    kategoriId: kayitli?.kategoriId || kategoriId,
    stok: kayitli?.stok ?? (satir.adet === null ? "" : String(satir.adet)),
    stokOnaylandi: kayitli?.stokOnaylandi === true,
    esnafGorselleri: kayitli?.esnafGorselleri ?? [],
    urunId: satir.urunId ?? null,
  };
}

export function izinAliciAdiCoz(
  tedarikci: string | null | undefined,
  satirlar: Array<{
    marka?: string;
    katalog?: { marka?: string } | null;
  }>,
): { temizTedarikci: string; ilkMarka: string; aliciAdi: string } {
  const temizTedarikci = sanitizePermissionText(tedarikci);
  const ilkMarka =
    satirlar
      .map((satir) => sanitizePermissionText(satir.katalog?.marka || satir.marka))
      .find(Boolean) ?? "";
  return {
    temizTedarikci,
    ilkMarka,
    aliciAdi: temizTedarikci || ilkMarka,
  };
}

export function izinTalebiIstekGovdesi(
  storeSlug: string,
  tedarikci: string | null | undefined,
  satirlar: Array<{
    satirId?: string;
    urunId?: string | null;
    marka?: string;
    katalog?: { marka?: string } | null;
  }>,
): IzinTalebiGonderi | null {
  const slug = storeSlug.trim();
  const { temizTedarikci, ilkMarka, aliciAdi } = izinAliciAdiCoz(tedarikci, satirlar);
  if (!slug || !aliciAdi) return null;

  const lineIds = [
    ...new Set(
      satirlar
        .map((satir) => (typeof satir.satirId === "string" ? satir.satirId.trim() : ""))
        .filter((id) => SUPPLIER_PERMISSION_UUID_RE.test(id)),
    ),
  ];
  const productIds = [
    ...new Set(
      satirlar
        .map((satir) => (typeof satir.urunId === "string" ? satir.urunId.trim() : ""))
        .filter((id) => SUPPLIER_PERMISSION_UUID_RE.test(id)),
    ),
  ];
  if (lineIds.length === 0 && productIds.length === 0) return null;

  return {
    slug,
    supplierName: aliciAdi,
    brand: ilkMarka || temizTedarikci,
    lineIds,
    productIds,
  };
}

export function tamIzinBaglantisi(urlYolu: string, origin: string): string {
  const temiz = urlYolu.trim();
  if (/^https?:\/\//i.test(temiz)) return temiz;
  const taban = origin.replace(/\/+$/, "");
  const yol = temiz.startsWith("/") ? temiz : `/${temiz}`;
  return `${taban}${yol}`;
}

export function izinWhatsappPaylasimLinki(tedarikci: string, tamUrl: string): string {
  const temizTedarikci = sanitizePermissionText(tedarikci) || "Yetkili";
  const mesaj = `Merhaba, ${temizTedarikci} ürünlerinizi Vixrex vitrinimizde resmi görselleriyle sergileyebilmek için tek tıkla görsel kullanım izni onay bağlantımız: ${tamUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(mesaj)}`;
}

export function faturaUrunIstekGirdisi(
  satir: SatirDurumu,
  sira: number,
  degerlendirme: ReturnType<typeof kartDegerlendir>,
  kaynakBelge: FaturaOkumaSonucu | null,
  categories: Array<{ id: string; name: string; product_template_key?: string | null }>,
  yayinIstegi = false,
) {
  const satisFiyati = fiyatSayisi(satir.satisFiyati);
  const katalog = satir.katalog;
  return {
    name: katalog?.resmiAd || satir.ad || satir.model || satir.barkod || satir.hamSatir,
    description: katalog?.aciklama ?? "",
    priceText: satisFiyati === null ? "" : `${satisFiyati} TL`,
    categoryId: satir.kategoriId,
    imageUrls: degerlendirme.gorseller,
    gorselKaynagi: katalog?.kaynak || undefined,
    brand: katalog?.marka || undefined,
    barcode: satir.barkod || undefined,
    stockQuantity: stokSayisi(satir.stok),
    sourceType: "invoice",
    kartDurumu: satir.sonuc,
    stokOnaylandi: satir.stokOnaylandi,
    externalProductId:
      satir.barkod || satir.model
        ? satir.barkod || satir.model
        : undefined,
    islemKimligi: kaynakBelge?.islemKimligi || undefined,
    satirSirasi: sira,
    ownerApproved: satir.onayli,
    yayinIstegi,
    purchasePriceAmount: satir.alisBirimFiyat ?? undefined,
    metadata: (() => {
      return {
        ...(satir.model ? { identifiers: { sku: satir.model } } : {}),
        ...(katalog ? faturaKatalogMetadatasi(katalog) : {}),
      };
    })(),
    variants: (katalog?.urunVaryantlari ?? []).map((varyant) => ({
      id: varyant.id,
      options: Object.fromEntries(varyant.secenekler.map((secenek) => [secenek.key, secenek.value])),
      barcode: varyant.barkod || undefined,
      imageUrls: varyant.gorseller,
    })),
    sortOrder: sira,
  };
}

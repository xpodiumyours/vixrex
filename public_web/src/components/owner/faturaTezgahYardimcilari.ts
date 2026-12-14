import type { ProductAttributeValue } from "@/lib/productRichData";
import { durumBilgisi, kartDegerlendir, type KartDurumu } from "@/lib/faturaKartDurumu";
import { faturaKatalogMetadatasi, faturaUrunBasliginiZenginlestir } from "@/lib/faturaUrunIcerigi";
import {
  bedensizTemizUrunAdi,
  faturaBedenGrupAnahtari,
  faturaVaryantiOlustur,
  faturaVaryantlariniBirlestir,
  gecerliBedenMi,
  kokModelKoduCoz,
} from "@/lib/faturaKokModel";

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

export function trFiyatSayiYaz(n: number): string {
  return n.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function paraYaz(n: number | null): string {
  if (n === null) return "—";
  return `${trFiyatSayiYaz(n)} ₺`;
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

export interface BedenGrupSatirOzeti {
  index: number;
  beden: string;
  adet: number | null;
  birim: string;
  alisBirimFiyat: number | null;
  stok: string;
}

export interface FaturaKartGrubu {
  anahtar: string;
  kanonikIndex: number;
  indeksler: number[];
  cokluBeden: boolean;
  temizBaslik: string;
  renk: string;
  toplamAdet: number | null;
  enYuksekAlisFiyati: number | null;
  hepsiOnayli: boolean;
  sonuc: KartDurumu;
  bedenSatirlari: BedenGrupSatirOzeti[];
}

export function faturaSatirlariniGrupla(satirlar: readonly SatirDurumu[]): FaturaKartGrubu[] {
  const grupIndeksleri = new Map<string, number[]>();
  const siraliAnahtarlar: string[] = [];

  satirlar.forEach((satir, index) => {
    const grupAnahtari = faturaBedenGrupAnahtari(satir);
    const anahtar = grupAnahtari ? `g:${grupAnahtari}` : `s:${index}`;
    const mevcut = grupIndeksleri.get(anahtar);
    if (mevcut) {
      mevcut.push(index);
    } else {
      grupIndeksleri.set(anahtar, [index]);
      siraliAnahtarlar.push(anahtar);
    }
  });

  return siraliAnahtarlar.map((anahtar) => {
    const indeksler = grupIndeksleri.get(anahtar) ?? [0];
    const kanonikIndex = indeksler[0];
    const kanonik = satirlar[kanonikIndex];
    const cokluBeden = indeksler.length > 1;
    const katalog = kanonik.katalog;
    const renk = (katalog?.varyant || kanonik.varyant || "").trim();

    const temizBaslik = cokluBeden
      ? faturaUrunBasliginiZenginlestir(
          bedensizTemizUrunAdi(katalog?.resmiAd || kanonik.ad, kanonik.beden),
          { varyant: renk, gramaj: katalog?.gramaj },
        ) ||
        bedensizTemizUrunAdi(katalog?.resmiAd || kanonik.ad, kanonik.beden) ||
        kanonik.ad ||
        "Ürün Kartı"
      : faturaUrunBasliginiZenginlestir(katalog?.resmiAd || kanonik.ad, {
          varyant: renk,
          beden: katalog?.beden || kanonik.beden,
          gramaj: katalog?.gramaj,
        }) ||
        katalog?.resmiAd ||
        kanonik.ad ||
        "Ürün Kartı";

    const adetler = indeksler.map((idx) => satirlar[idx].adet).filter((v): v is number => v !== null);
    const toplamAdet = adetler.length > 0 ? adetler.reduce((toplam, d) => toplam + d, 0) : null;

    const alislar = indeksler
      .map((idx) => satirlar[idx].alisBirimFiyat)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const enYuksekAlisFiyati = alislar.length > 0 ? Math.max(...alislar) : null;

    const hepsiOnayli = indeksler.every((idx) => satirlar[idx].onayli);
    const sonuclar = indeksler.map((idx) => satirlar[idx].sonuc);
    const sonuc: KartDurumu = sonuclar.every((s) => s === "kanitli")
      ? "kanitli"
      : sonuclar.find((s) => s === "celiski") ?? sonuclar.find((s) => s !== "kanitli") ?? kanonik.sonuc;

    const bedenSatirlari: BedenGrupSatirOzeti[] = indeksler.map((idx) => {
      const s = satirlar[idx];
      return {
        index: idx,
        beden: (s.beden || s.katalog?.beden || "").trim(),
        adet: s.adet,
        birim: (s.birim ?? "").trim(),
        alisBirimFiyat: s.alisBirimFiyat,
        stok: s.stok,
      };
    });

    return {
      anahtar,
      kanonikIndex,
      indeksler,
      cokluBeden,
      temizBaslik,
      renk,
      toplamAdet,
      enYuksekAlisFiyati,
      hepsiOnayli,
      sonuc,
      bedenSatirlari,
    };
  });
}

export function grupEksikleriVeAdayi(
  grup: FaturaKartGrubu,
  satirlar: readonly SatirDurumu[],
  degerlendirmeler: ReadonlyArray<ReturnType<typeof kartDegerlendir>>,
): {
  bekleyenAdayIndeksler: number[];
  ilkBirlestirmeAdayi: { id: string; ad: string } | null;
  bilgiEksikleri: string[];
  uyariDetay: string;
} {
  const bekleyenAdayIndeksler = grup.indeksler.filter((idx) =>
    Boolean(satirlar[idx]?.birlestirmeAdayi && !satirlar[idx]?.urunId),
  );
  const ilkBirlestirmeAdayi =
    bekleyenAdayIndeksler.length > 0
      ? (satirlar[bekleyenAdayIndeksler[0]]?.birlestirmeAdayi ?? null)
      : null;
  const bilgiEksikleri = [
    ...new Set(grup.indeksler.flatMap((idx) => degerlendirmeler[idx]?.bilgiEksikleri ?? [])),
  ];
  const uyariDetay =
    grup.indeksler.map((idx) => durumBilgisi(satirlar[idx]).detay).find(Boolean) ?? "";
  return {
    bekleyenAdayIndeksler,
    ilkBirlestirmeAdayi,
    bilgiEksikleri,
    uyariDetay,
  };
}

export function faturaSatirlarinaKarUygula(
  satirlar: readonly SatirDurumu[],
  karYuzdesi: string | number,
): SatirDurumu[] {
  const oran = Math.max(0, Number(karYuzdesi) || 0);
  const gruplar = faturaSatirlariniGrupla(satirlar);
  const grupFiyati = new Map<number, string>();

  for (const grup of gruplar) {
    if (grup.enYuksekAlisFiyati === null) continue;
    const hesap = Math.round(grup.enYuksekAlisFiyati * (1 + oran / 100) * 100) / 100;
    const bicimli = trFiyatSayiYaz(hesap);
    for (const idx of grup.indeksler) {
      grupFiyati.set(idx, bicimli);
    }
  }

  return satirlar.map((satir, idx) => {
    const yeniFiyat = grupFiyati.get(idx);
    if (yeniFiyat === undefined) return satir;
    return { ...satir, satisFiyati: yeniFiyat, onayli: false };
  });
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
  const aktifBeden = (satir.beden || katalog?.beden || "").trim();
  const aktifRenk = (satir.varyant || katalog?.varyant || "").trim();
  const kokModel = kokModelKoduCoz(satir.model, aktifBeden);
  const hamAd = katalog?.resmiAd || satir.ad || satir.model || satir.barkod || satir.hamSatir || "";
  const cokluVaryant = (katalog?.urunVaryantlari?.length ?? 0) > 1;
  const urunAdi = cokluVaryant ? bedensizTemizUrunAdi(hamAd, aktifBeden) : hamAd;
  const tabanVaryantlar = (katalog?.urunVaryantlari ?? []).map((varyant) => ({
    id: varyant.id,
    options: Object.fromEntries(varyant.secenekler.map((secenek) => [secenek.key, secenek.value])),
    barcode: varyant.barkod || undefined,
    imageUrls: varyant.gorseller,
  }));
  const varyantlar = gecerliBedenMi(aktifBeden)
    ? faturaVaryantlariniBirlestir(tabanVaryantlar, [
        faturaVaryantiOlustur({
          renk: aktifRenk,
          beden: aktifBeden,
          model: satir.model,
          barkod: satir.barkod,
          stok: stokSayisi(satir.stok),
          satisFiyati,
        }),
      ])
    : tabanVaryantlar;
  return {
    name: urunAdi,
    description: katalog?.aciklama ?? "",
    priceText: satisFiyati === null ? "" : `${trFiyatSayiYaz(satisFiyati)} TL`,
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
    ...(kokModel ? { kokModelKodu: kokModel } : {}),
    metadata: (() => {
      return {
        ...(satir.model ? { identifiers: { sku: cokluVaryant && kokModel ? kokModel : satir.model } } : {}),
        ...(katalog ? faturaKatalogMetadatasi(katalog) : {}),
      };
    })(),
    variants: varyantlar,
    sortOrder: sira,
  };
}

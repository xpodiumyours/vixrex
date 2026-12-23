import { isLikelyUiScreenshotUrl } from "@/lib/products";
import { normalizeGoogleGtin } from "@/lib/productStructuredData";
import {
  calismaSaatleriMetni,
  konumMetni,
  metin,
  urunStokDurumu,
  varyantEtiketleri,
} from "@/lib/farklilastirmaMotoru";
import { asistanGirdisiniKural32Temizle } from "@/lib/vixrexAsistanPriz";

export interface MagazaYerelKanitGirdisi {
  name?: string | null;
  slug?: string | null;
  is_demo?: boolean | null;
  address?: string | null;
  neighborhood_name?: string | null;
  district_name?: string | null;
  province_name?: string | null;
  working_hours?: unknown;
  whatsapp?: string | null;
  description?: string | null;
  corporate_bio?: string | null;
  kategori?: string | null;
  business_type?: string | null;
}

export interface UrunYerelKanitGirdisi {
  name?: string | null;
  imageUrls?: unknown;
  price?: string | null;
  priceAmount?: number | null;
  currency?: string | null;
  brand?: string | null;
  description?: string | null;
  stockStatus?: string | null;
  stockQuantity?: number | null;
  variants?: unknown;
  barcode?: string | null;
  gtin?: string | null;
  mpn?: string | null;
  manufacturerDomain?: string | null;
}

export interface YerelFizikselKanit {
  konum: {
    acikAdres: string;
    mahalle: string;
    ilce: string;
    il: string;
    konumMetni: string;
  };
  raf: {
    perakendeFiyat: string;
    stokDurumu: string;
    stokAdedi: number | null;
    stokta: boolean;
  };
  varyantlar: string[];
  calismaSaatleri: string;
  teslim: {
    yerindeInceleme: true;
    ikiSaatRaftaAyirt: boolean;
    whatsappTeyidi: boolean;
  };
  kimlik: {
    marka: string;
    gtin: string;
    mpn: string;
    resmiUreticiAlanAdi: string;
  };
}

function kanitMetni(deger: unknown): string {
  if (typeof deger !== "string") return "";
  return asistanGirdisiniKural32Temizle(deger).trim().replace(/\s+/g, " ");
}

function gecerliGorselUrl(deger: unknown): string | null {
  if (typeof deger !== "string") return null;
  const temiz = deger.trim();
  if (!/^https?:\/\//i.test(temiz)) return null;
  if (isLikelyUiScreenshotUrl(temiz)) return null;
  try {
    const url = new URL(temiz);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return temiz;
  } catch {
    return null;
  }
}

export function gecerliUrunGorselleri(imageUrls: unknown): string[] {
  if (!Array.isArray(imageUrls)) return [];
  const gorulen = new Set<string>();
  const sonuc: string[] = [];
  for (const ham of imageUrls) {
    const url = gecerliGorselUrl(ham);
    if (!url || gorulen.has(url)) continue;
    gorulen.add(url);
    sonuc.push(url);
  }
  return sonuc;
}

function stokAdedi(deger: unknown): number | null {
  return typeof deger === "number" && Number.isFinite(deger) ? deger : null;
}

function ureticiAlanAdi(deger: unknown): string {
  const temiz = kanitMetni(deger);
  if (!temiz) return "";
  try {
    const url = new URL(temiz.includes("://") ? temiz : `https://${temiz}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return url.hostname.toLocaleLowerCase("tr-TR").replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function cikarYerelFizikselKanit(girdi: {
  magaza: MagazaYerelKanitGirdisi;
  urun?: UrunYerelKanitGirdisi;
}): YerelFizikselKanit {
  const magaza = girdi.magaza ?? {};
  const urun = girdi.urun ?? {};
  const adet = stokAdedi(urun.stockQuantity);
  const stokDurumu = kanitMetni(urun.stockStatus);
  const stokYorumu = urunStokDurumu(stokDurumu, adet);
  const fiyatParcasi =
    typeof urun.priceAmount === "number" && Number.isFinite(urun.priceAmount)
      ? `${urun.priceAmount} ${kanitMetni(urun.currency) || "TL"}`
      : "";
  const hamFiyat = fiyatParcasi || kanitMetni(urun.price);
  const perakendeFiyat = /al[iı]s\s*fiyat|toptan|maliyet/i.test(hamFiyat)
    ? ""
    : hamFiyat;
  const whatsappRakamlari = String(magaza.whatsapp ?? "").replace(/[^0-9]/g, "");
  const barcode = kanitMetni(urun.barcode);
  const gtin =
    normalizeGoogleGtin(kanitMetni(urun.gtin) || barcode) || "";
  const konum = konumMetni({
    address: magaza.address,
    neighborhoodName: magaza.neighborhood_name,
    districtName: magaza.district_name,
    provinceName: magaza.province_name,
  });

  return {
    konum: {
      acikAdres: kanitMetni(magaza.address),
      mahalle: kanitMetni(magaza.neighborhood_name),
      ilce: kanitMetni(magaza.district_name),
      il: kanitMetni(magaza.province_name),
      konumMetni: konum,
    },
    raf: {
      perakendeFiyat: perakendeFiyat,
      stokDurumu: stokDurumu,
      stokAdedi: adet,
      stokta: stokYorumu === "rafta" || stokYorumu === "sinirli",
    },
    varyantlar: varyantEtiketleri(urun.variants),
    calismaSaatleri: calismaSaatleriMetni({ workingHours: magaza.working_hours }),
    teslim: {
      yerindeInceleme: true,
      ikiSaatRaftaAyirt: stokYorumu === "rafta" || stokYorumu === "sinirli",
      whatsappTeyidi: whatsappRakamlari.length >= 10,
    },
    kimlik: {
      marka: kanitMetni(urun.brand),
      gtin,
      mpn: kanitMetni(urun.mpn),
      resmiUreticiAlanAdi: ureticiAlanAdi(urun.manufacturerDomain),
    },
  };
}

export function urunSayfasiIndekslenebilirMi(girdi: {
  store: MagazaYerelKanitGirdisi;
  urun: UrunYerelKanitGirdisi;
}): boolean {
  const store = girdi.store ?? {};
  const urun = girdi.urun ?? {};
  if (store.is_demo === true) return false;
  if (!kanitMetni(store.name)) return false;
  if (!kanitMetni(urun.name)) return false;
  if (gecerliUrunGorselleri(urun.imageUrls).length === 0) return false;
  const konumKaniti = Boolean(
    kanitMetni(store.district_name) ||
      kanitMetni(store.address) ||
      kanitMetni(store.province_name),
  );
  const urunKaniti = Boolean(
    kanitMetni(urun.price) ||
      (typeof urun.priceAmount === "number" && Number.isFinite(urun.priceAmount)) ||
      kanitMetni(urun.brand) ||
      kanitMetni(urun.description),
  );
  return konumKaniti || urunKaniti;
}

export function vitrinSayfasiIndekslenebilirMi(
  store: MagazaYerelKanitGirdisi,
  urunler?: ReadonlyArray<{ imageUrls?: unknown }>,
): boolean {
  if (!store || store.is_demo === true) return false;
  if (!kanitMetni(store.name)) return false;
  const konumKaniti = Boolean(
    kanitMetni(store.district_name) ||
      kanitMetni(store.province_name) ||
      kanitMetni(store.address),
  );
  if (konumKaniti) return true;
  const gorselliUrun = (urunler ?? []).some(
    (urun) => gecerliUrunGorselleri(urun?.imageUrls).length > 0,
  );
  if (gorselliUrun) return true;
  const ozgunAciklama =
    metin(store.description).length >= 12 ||
    metin(store.corporate_bio).length >= 12;
  return ozgunAciklama;
}

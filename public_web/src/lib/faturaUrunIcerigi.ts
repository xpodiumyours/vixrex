import { normalizeProductMetadata, type ProductMetadata } from "@/lib/productRichData";
import { gecerliHexRenk } from "@/lib/urunGorselZemini";

export interface FaturaKatalogIcerigi {
  uretici?: unknown;
  gramaj?: unknown;
  beden?: unknown;
  varyant?: unknown;
  kategori?: unknown;
  ozellikler?: unknown;
  kaynak?: unknown;
  dogrulamaDurumu?: unknown;
  gorselZeminRengi?: unknown;
  imageSurfaceColor?: unknown;
}

/** Yalnız alan taşıma ve sunum: araştırma, ürün doğrulama veya özellik üretme yoktur. */
export function faturaKatalogMetadatasi(katalog: FaturaKatalogIcerigi): ProductMetadata {
  const attributes = normalizeProductMetadata({
    lunaInvoice: true,
    attributes: katalog.ozellikler,
  }).attributes ?? [];

  function ekle(key: string, label: string, raw: unknown): void {
    if (typeof raw !== "string" || !raw.trim()) return;
    const value = raw.trim();
    const existing = attributes.find((attribute) => attribute.key === key);
    if (existing && String(existing.value).trim() === value) return;
    // İki aktarılan alan farklıysa birini silme veya doğru olanı seçme.
    let outputKey = key;
    while (attributes.some((attribute) => attribute.key === outputKey)) {
      outputKey += "_reported";
    }
    attributes.push({ key: outputKey, label: existing ? `${label} (aktarılan)` : label, value });
  }

  ekle("manufacturer", "Üretici", katalog.uretici);
  ekle("netQuantity", "Gramaj / hacim", katalog.gramaj);
  ekle("size", "Beden", katalog.beden);
  ekle("variant", "Varyant", katalog.varyant);
  ekle("category", "Kategori", katalog.kategori);

  const imageSurfaceColor = gecerliHexRenk(katalog.gorselZeminRengi ?? katalog.imageSurfaceColor);

  return normalizeProductMetadata({
    lunaInvoice: true,
    attributes,
    ...(imageSurfaceColor ? { imageSurfaceColor } : {}),
    manufacturerSource: {
      url: katalog.kaynak,
      verificationStatus: katalog.dogrulamaDurumu,
    },
  });
}

const GENEL_YER_TUTUCULAR = new Set(["standart", "tek beden", "tek renk"]);
const KELIME_KARAKTERI = /[\p{L}\p{N}]/u;
const MAKS_BASLIK_UZUNLUGU = 140;

function temizBaslikParcasi(raw: unknown): string {
  if (typeof raw !== "string" && typeof raw !== "number") return "";
  const temiz = String(raw).trim().replace(/\s+/g, " ");
  if (!temiz) return "";
  if (GENEL_YER_TUTUCULAR.has(temiz.toLocaleLowerCase("tr-TR"))) return "";
  return temiz;
}

function sinirliEslesmeVarMi(kaynak: string, aranan: string): boolean {
  let konum = kaynak.indexOf(aranan);
  while (konum !== -1) {
    const onceki = konum > 0 ? kaynak[konum - 1] : "";
    const sonraki =
      konum + aranan.length < kaynak.length ? kaynak[konum + aranan.length] : "";
    if (
      (!onceki || !KELIME_KARAKTERI.test(onceki)) &&
      (!sonraki || !KELIME_KARAKTERI.test(sonraki))
    ) {
      return true;
    }
    konum = kaynak.indexOf(aranan, konum + 1);
  }
  return false;
}

function basliktaParcaVarMi(kaynak: string, parca: string): boolean {
  const normKaynak = kaynak.toLocaleLowerCase("tr-TR").replace(/\s+/g, " ");
  const normParca = parca.toLocaleLowerCase("tr-TR").replace(/\s+/g, " ");
  if (!normParca) return true;
  if (sinirliEslesmeVarMi(normKaynak, normParca)) return true;
  if (/^\d+\s*[a-zçğıöşü]+$/iu.test(normParca)) {
    const bitisikParca = normParca.replace(/\s+/g, "");
    const bitisikKaynak = normKaynak.replace(/(\d)\s+([a-zçğıöşü])/giu, "$1$2");
    return sinirliEslesmeVarMi(bitisikKaynak, bitisikParca);
  }
  return false;
}

export function faturaUrunBasliginiZenginlestir(
  ad: string,
  ek: { varyant?: unknown; beden?: unknown; gramaj?: unknown },
): string {
  const temelAd = typeof ad === "string" ? ad.trim().replace(/\s+/g, " ") : "";
  if (!temelAd) return "";
  if (temelAd.length >= MAKS_BASLIK_UZUNLUGU) {
    return temelAd.slice(0, MAKS_BASLIK_UZUNLUGU).trim();
  }

  const varyant = temizBaslikParcasi(ek.varyant);
  const olcu = temizBaslikParcasi(ek.gramaj) || temizBaslikParcasi(ek.beden);
  const ekVaryant = varyant && !basliktaParcaVarMi(temelAd, varyant) ? varyant : "";
  const ekOlcu =
    olcu &&
    !basliktaParcaVarMi(temelAd, olcu) &&
    (!ekVaryant || !basliktaParcaVarMi(ekVaryant, olcu))
      ? olcu
      : "";

  if (ekVaryant && ekOlcu) {
    const tam = `${temelAd} — ${ekVaryant} (${ekOlcu})`;
    if (tam.length <= MAKS_BASLIK_UZUNLUGU) return tam;
    const sadeceVaryant = `${temelAd} — ${ekVaryant}`;
    if (sadeceVaryant.length <= MAKS_BASLIK_UZUNLUGU) return sadeceVaryant;
    const sadeceOlcu = `${temelAd} (${ekOlcu})`;
    if (sadeceOlcu.length <= MAKS_BASLIK_UZUNLUGU) return sadeceOlcu;
    return temelAd;
  }

  if (ekVaryant) {
    const sonuc = `${temelAd} — ${ekVaryant}`;
    return sonuc.length <= MAKS_BASLIK_UZUNLUGU ? sonuc : temelAd;
  }

  if (ekOlcu) {
    const sonuc = `${temelAd} (${ekOlcu})`;
    return sonuc.length <= MAKS_BASLIK_UZUNLUGU ? sonuc : temelAd;
  }

  return temelAd;
}

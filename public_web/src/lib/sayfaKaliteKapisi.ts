import { kural32TemizKonumMetni } from "@/lib/productCardPresentation";
import { getProductImages } from "@/lib/products";

export interface UrunSayfaKaliteGirdisi {
  imageUrls?: readonly string[] | null;
  storeAddress?: string | null;
  storeDistrictName?: string | null;
  storeNeighborhoodName?: string | null;
  storeProvinceName?: string | null;
  isDemo?: boolean | null;
}

export function urunSayfasiYerelAdresKanitiVarMi(girdi: UrunSayfaKaliteGirdisi): boolean {
  return Boolean(
    kural32TemizKonumMetni(girdi.storeAddress) ||
      kural32TemizKonumMetni(girdi.storeDistrictName) ||
      kural32TemizKonumMetni(girdi.storeNeighborhoodName),
  );
}

export function urunSayfasiGorselKanitiVarMi(girdi: UrunSayfaKaliteGirdisi): boolean {
  const gorseller = getProductImages({
    name: "",
    imageUrls: Array.isArray(girdi.imageUrls) ? [...girdi.imageUrls] : [],
  });
  return gorseller.length > 0;
}

export function urunSayfasiInceMi(girdi: UrunSayfaKaliteGirdisi): boolean {
  if (girdi.isDemo === true) return true;
  if (!urunSayfasiGorselKanitiVarMi(girdi)) return true;
  if (!urunSayfasiYerelAdresKanitiVarMi(girdi)) return true;
  return false;
}

export function urunSayfasiRobots(girdi: UrunSayfaKaliteGirdisi): {
  index: boolean;
  follow: boolean;
} {
  return {
    index: !urunSayfasiInceMi(girdi),
    follow: true,
  };
}

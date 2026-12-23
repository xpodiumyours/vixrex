import { kural32MetinTemizle } from "@/lib/kural32Metin";
import { yonetilenUrunGorseliMi } from "@/lib/productImagePolicy";

export interface FaturaSahipGirdisi {
  priceAmount: number | null | undefined;
  stockQuantity: number | null | undefined;
  mevcutOwnerState: Record<string, unknown> | null;
  mevcutFaturaKanit: Record<string, unknown> | null;
  esnafGorselleri?: string[];
}

export interface FaturaSahipSonucu {
  ownerState: Record<string, unknown>;
  faturaKanitGuncellemesi: Record<string, unknown>;
}

function gecerliGorselListesi(deger: unknown): string[] {
  if (!Array.isArray(deger)) return [];
  return deger
    .filter((url): url is string => typeof url === "string" && url.trim() !== "")
    .map((url) => url.trim());
}

export function faturaGrupOwnerSenkronu(
  mevcutOwnerState: Record<string, unknown> | null,
  esnafGorselleri: string[] | undefined,
): Record<string, unknown> {
  const oncekiGorseller = gecerliGorselListesi(mevcutOwnerState?.esnafGorselleri);
  const yeniGorseller = gecerliGorselListesi(esnafGorselleri);
  const birlesikGorseller = Array.from(new Set([...oncekiGorseller, ...yeniGorseller]));
  return {
    ...mevcutOwnerState,
    onayli: true,
    ...(birlesikGorseller.length > 0 || esnafGorselleri !== undefined
      ? { esnafGorselleri: birlesikGorseller }
      : {}),
  };
}

export function faturaSahipGuncellemesi(
  girdi: FaturaSahipGirdisi,
): FaturaSahipSonucu | null {
  const { priceAmount, stockQuantity, mevcutOwnerState, mevcutFaturaKanit, esnafGorselleri } = girdi;
  if (priceAmount == null || priceAmount <= 0) return null;
  if (stockQuantity == null) return null;
  if (stockQuantity < 0) return null;

  return {
    ownerState: {
      ...faturaGrupOwnerSenkronu(mevcutOwnerState, esnafGorselleri),
      satisFiyati: String(priceAmount),
      stok: stockQuantity,
    },
    faturaKanitGuncellemesi: {
      ...mevcutFaturaKanit,
      esnafOnayladi: true,
    },
  };
}

export function magazaUrunYuklemeGorseliMi(url: string, storeSlug: string): boolean {
  const adres = typeof url === "string" ? url.trim() : "";
  const slug = typeof storeSlug === "string" ? storeSlug.trim() : "";
  if (!adres || !slug) return false;
  if (!yonetilenUrunGorseliMi(adres)) return false;
  let parsed: URL;
  try {
    parsed = new URL(adres);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password || parsed.port) return false;
  if (parsed.search || parsed.hash) return false;
  if (parsed.pathname.includes("..") || parsed.pathname.includes("\\")) return false;
  return (
    parsed.pathname.startsWith(`/${slug}/products/`) ||
    parsed.pathname.startsWith(`/storage/v1/object/public/shelf-images/${slug}/products/`)
  );
}

export function magazaEsnafGorselleriniSuz(deger: unknown, storeSlug: string): string[] {
  if (!Array.isArray(deger)) return [];
  return Array.from(
    new Set(
      deger
        .filter((url): url is string => typeof url === "string")
        .filter((url) => magazaUrunYuklemeGorseliMi(url, storeSlug)),
    ),
  );
}

export function gecerliHttpsKaynakUrlMi(deger: unknown): boolean {
  return typeof deger === "string" && /^https:\/\/\S+/i.test(deger.trim());
}

export function faturaKanitYazisiHazirla(args: {
  mevcutKanit: Record<string, unknown> | null;
  kartDurumu: unknown;
  stokOnaylandi: boolean;
  ureticiGorsel: boolean;
  gorselDurumu: string;
  gorselKaynaklari: Array<Record<string, unknown>>;
  taslakSebebi?: string | null;
  uyari?: string | null;
}): Record<string, unknown> {
  const temizTaslakSebebi = kural32MetinTemizle(
    String(args.taslakSebebi || args.uyari || ""),
  ).slice(0, 280);
  return {
    ...(args.mevcutKanit ?? {}),
    kartDurumu: args.kartDurumu,
    stokOnaylandi: args.stokOnaylandi,
    ureticiGorsel: args.ureticiGorsel,
    gorselDurumu: args.gorselDurumu,
    gorselKaynaklari: args.gorselKaynaklari,
    ...(temizTaslakSebebi ? { taslakSebebi: temizTaslakSebebi } : {}),
  };
}

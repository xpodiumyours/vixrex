import type { BusinessTemplateGroup } from "./businessCategories";

export type KesfetFiltreleri = {
  sorgu: string;
  grup: BusinessTemplateGroup | undefined;
  kategoriKimligi: string | null;
  sadeceFavoriler: boolean;
  favoriAdlari: readonly string[];
  sadeceKiralik: boolean;
};

export type FiltrelenebilirVitrin = {
  ad: string;
  aciklama: string;
  kategoriEtiketi: string;
  kategoriKimligi: string | null;
  konum: string;
  urunAdlari: string[];
  kiralikMi: boolean;
};

function aramaMetni(deger: string): string {
  return deger
    .trim()
    .replace(/İ/g, "i")
    .replace(/I/g, "ı")
    .toLocaleLowerCase("tr-TR");
}

function aramaAsciiMetni(deger: string): string {
  return aramaMetni(deger)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c");
}

export function kesfetVitrinleriniFiltrele<T extends FiltrelenebilirVitrin>(
  vitrinler: readonly T[],
  filtreler: KesfetFiltreleri,
  kategoriGruplari: ReadonlyMap<string, BusinessTemplateGroup>
): T[] {
  const aranan = aramaMetni(filtreler.sorgu);

  return vitrinler.filter((vitrin) => {
    if (filtreler.sadeceKiralik && !vitrin.kiralikMi) return false;
    if (
      filtreler.grup !== undefined &&
      (!vitrin.kategoriKimligi ||
        kategoriGruplari.get(vitrin.kategoriKimligi) !== filtreler.grup)
    ) {
      return false;
    }
    if (
      filtreler.kategoriKimligi &&
      vitrin.kategoriKimligi !== filtreler.kategoriKimligi
    ) {
      return false;
    }
    if (
      filtreler.sadeceFavoriler &&
      !filtreler.favoriAdlari.includes(vitrin.ad)
    ) {
      return false;
    }
    if (!aranan) return true;

    const arananAscii = aramaAsciiMetni(filtreler.sorgu);
    return [
      vitrin.ad,
      vitrin.aciklama,
      vitrin.kategoriEtiketi,
      vitrin.konum,
      ...vitrin.urunAdlari,
    ].some(
      (deger) =>
        aramaMetni(deger).includes(aranan) ||
        (arananAscii.length > 0 && aramaAsciiMetni(deger).includes(arananAscii)),
    );
  });
}

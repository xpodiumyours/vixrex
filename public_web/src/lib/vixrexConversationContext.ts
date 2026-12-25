import { validateField } from "./vitrinFieldValidation";

export interface VixrexBekleyenBaglam {
  anahtar: string;
  etiket: string;
  tip: string;
  eylem?: "kaldir";
}

export type VixrexBaglamKarari =
  | "genel_sor"
  | "ozel_sor"
  | "ayni_kalsin"
  | "kaldirma_onayi"
  | "kaldir"
  | "iptal"
  | "bool_true"
  | "bool_false"
  | "saat_eksik"
  | "adres_eksik"
  | "deger";

export interface VixrexBaglamSonucu {
  karar: VixrexBaglamKarari;
  yazma: boolean;
  mesaj: string;
  deger?: string | boolean | null;
}

export const VIXREX_DOGAL_GENEL_SORU = "Vitrininde neyi farklı görmek istersin?";

export function vixrexDegisiklikIptaliMi(_input: string): boolean {
  return false;
}

function alanSorusu(bekleyen: VixrexBekleyenBaglam): string {
  return `${bekleyen.etiket} için ne yazayım?`;
}

export function vixrexBaglamsalCevapKarari(
  input: string,
  bekleyen: VixrexBekleyenBaglam | null,
): VixrexBaglamSonucu {
  const trimmed = input.trim();

  if (!bekleyen) {
    return { karar: "genel_sor", yazma: false, mesaj: VIXREX_DOGAL_GENEL_SORU };
  }

  if (!trimmed || bekleyen.eylem === "kaldir" || bekleyen.tip === "acikKapali") {
    return {
      karar: bekleyen.eylem === "kaldir" ? "kaldirma_onayi" : "ozel_sor",
      yazma: false,
      mesaj: alanSorusu(bekleyen),
    };
  }

  const dogrulama = validateField(bekleyen.anahtar, trimmed);
  if (!dogrulama.ok) {
    return {
      karar: bekleyen.anahtar === "adres" ? "adres_eksik" : "ozel_sor",
      yazma: false,
      mesaj: dogrulama.hata,
    };
  }

  const deger =
    typeof dogrulama.deger === "number" ? String(dogrulama.deger) : dogrulama.deger;
  return { karar: "deger", yazma: true, mesaj: "", deger };
}

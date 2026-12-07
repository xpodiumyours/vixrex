/** Fatura → ürün kartı hattının modelden bağımsız denetimleri. Ağ erişimi yok, saf hesap. */

import { normalizeGoogleGtin } from "@/lib/productStructuredData";

export type DenetimSonucu = { gecti: boolean; kod: string; mesaj: string };

export function gtinBicimindeMi(barkod: string | null | undefined): boolean {
  const temiz = String(barkod ?? "").replace(/[\s-]+/g, "");
  return /^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(temiz);
}

/** null: barkod GTIN biçiminde değil (yerel/model kodu) — denetim uygulanmaz. */
export function barkodDenetimi(barkod: string | null | undefined): DenetimSonucu | null {
  if (!gtinBicimindeMi(barkod)) return null;
  const temiz = String(barkod ?? "").replace(/[\s-]+/g, "");
  if (normalizeGoogleGtin(temiz)) return null;
  return {
    gecti: false,
    kod: "BARKOD_KONTROL_HANESI",
    mesaj: `Barkod kontrol hanesi tutmadı (${temiz}); okunan değer kimlik olarak kullanılmadı.`,
  };
}

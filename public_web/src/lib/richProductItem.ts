import type { ProductItem } from "@/lib/products";
import { kural32MetinTemizle } from "@/lib/kural32Metin";

export interface RichProductItem extends ProductItem {
  priceAmount?: number | null;
  currency?: string;
  stockQuantity?: number | null;
  brand?: string | null;
  barcode?: string | null;
  metadata?: unknown;
  variants?: unknown;
  seoTitle?: string | null;
  seoDescription?: string | null;
  taslakSebebi?: string | null;
}

export function faturaKanitTaslakSebebi(deger: unknown): string | null {
  if (!deger || typeof deger !== "object" || Array.isArray(deger)) return null;
  const sebep = (deger as { taslakSebebi?: unknown }).taslakSebebi;
  if (typeof sebep !== "string") return null;
  const temiz = kural32MetinTemizle(sebep);
  return temiz ? temiz.slice(0, 280) : null;
}

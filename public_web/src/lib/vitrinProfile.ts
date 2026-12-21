/**
 * Public vitrin kategori profili. Kimlik ve etiket ortak core'dan, sunum
 * kararları bu Next.js adapter'ından gelir.
 */

import {
  BUSINESS_CATEGORIES,
  resolveBusinessCategory,
} from "./businessCategories";

export type VitrinFamily = "product" | "service" | "venue";
export type PrimaryActionId = "whatsapp" | "maps" | "booking" | "website";

export interface VitrinCategoryProfile {
  id: string;
  label: string;
  family: VitrinFamily;
  sectionTitle: string;
  ctaLabel: string;
  primaryActions: PrimaryActionId[];
  waMesaji?: string;
}

type CategoryPresentation = Omit<VitrinCategoryProfile, "id" | "label">;

const productActions: PrimaryActionId[] = ["whatsapp", "maps", "website"];

const PRESENTATION: Record<string, CategoryPresentation> = {
  giyim: { family: "product", sectionTitle: "Yeni Sezon", ctaLabel: "Ürün Sor", primaryActions: productActions },
  butik: { family: "product", sectionTitle: "Özel Tasarımlar", ctaLabel: "Ürün Sor", primaryActions: productActions },
  gida: { family: "product", sectionTitle: "Taze Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  firin: { family: "product", sectionTitle: "Bugün Neler Var?", ctaLabel: "Ürün Sor", primaryActions: productActions },
  kozmetik: { family: "product", sectionTitle: "Ürünler ve Bakım", ctaLabel: "Ürün Sor", primaryActions: productActions, waMesaji: "Merhaba, ürünleriniz hakkında bilgi almak istiyorum." },
  dekorasyon: { family: "product", sectionTitle: "Koleksiyon", ctaLabel: "Ürün Sor", primaryActions: productActions },
  elektronik: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  kirtasiye: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  kafe_lokanta: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  kuafor: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  teknik_servis: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  hizmet_danismanlik: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  egitim_ders: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  ev_temizlik: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  spor_fitness: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  pet_shop_veteriner: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  saglik_yasam: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  oto_arac: { family: "product", sectionTitle: "Ürünler", ctaLabel: "Ürün Sor", primaryActions: productActions },
  diger: { family: "product", sectionTitle: "Öne Çıkanlar", ctaLabel: "Ürün Sor", primaryActions: productActions },
};

export const PROFILES: VitrinCategoryProfile[] = BUSINESS_CATEGORIES.map(
  (category) => ({
    id: category.id,
    label: category.label,
    ...PRESENTATION[category.id],
  }),
);

const BY_ID = new Map(PROFILES.map((profile) => [profile.id, profile]));

function resolveFromLabel(raw: string): VitrinCategoryProfile | null {
  const category = resolveBusinessCategory(raw);
  return category ? (BY_ID.get(category.id) ?? null) : null;
}

/**
 * Kategori öncelikli. `Diğer` / boş ise business_type ile yeniden dene.
 */
export function resolveVitrinProfile(
  kategori: string | null | undefined,
  businessType?: string | null,
): VitrinCategoryProfile {
  const fromKategori = resolveFromLabel(kategori || "");
  if (fromKategori && fromKategori.id !== "diger") return fromKategori;

  const fromType = resolveFromLabel(businessType || "");
  if (fromType && fromType.id !== "diger") return fromType;

  return fromKategori ?? BY_ID.get("diger")!;
}

import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";

export type YerelMarkaBaglantisi = {
  ilceAdi: string;
  ilceSlug: string;
  markaAdi: string;
  markaSlug: string;
  href: string;
  urunSayisi: number;
};

type StoreRow = {
  id: string;
  slug: string | null;
  name: string | null;
  district_name: string | null;
  is_demo: boolean | null;
};

type ProductRow = {
  id: string;
  store_id: string;
  slug: string;
  name: string;
  brand: string | null;
  source_type: string | null;
  fatura_kanit: unknown;
};

async function aktifYerelMarkaBaglantilariniGetir(): Promise<YerelMarkaBaglantisi[]> {
  const { data: storeRows, error: storeError } = await supabase
    .from("stores")
    .select("id, slug, name, district_name, is_demo")
    .eq("is_published", true)
    .eq("is_demo", false);

  if (storeError) {
    return [];
  }

  const gecerliVitrinler = ((storeRows || []) as StoreRow[]).filter(
    (s) =>
      s.is_demo !== true &&
      !isTestOrDenemeStore(s) &&
      Boolean(s.district_name && turkceSeoSlug(s.district_name)),
  );

  if (gecerliVitrinler.length === 0) {
    return [];
  }

  const storeIds = gecerliVitrinler.map((s) => s.id);
  const { data: productRows, error: productError } = await supabase
    .from("products")
    .select("id, store_id, slug, name, brand, source_type, fatura_kanit")
    .in("store_id", storeIds)
    .eq("is_active", true)
    .eq("is_visible", true);

  if (productError) {
    return [];
  }

  const urunlerByStore = new Map<string, ProductRow[]>();
  for (const urun of (productRows || []) as ProductRow[]) {
    const liste = urunlerByStore.get(urun.store_id) || [];
    liste.push(urun);
    urunlerByStore.set(urun.store_id, liste);
  }

  const birlesik = new Map<string, YerelMarkaBaglantisi>();

  for (const vitrin of gecerliVitrinler) {
    const ilceAdi = String(vitrin.district_name || "").trim();
    const ilceSlug = turkceSeoSlug(ilceAdi);
    if (!ilceAdi || !ilceSlug) continue;

    const storeProducts = urunlerByStore.get(vitrin.id) || [];
    if (storeProducts.length === 0) continue;

    const izinliMarkalar = vitrinMarkaRafiniCikar(storeProducts);
    if (izinliMarkalar.length === 0) continue;

    for (const marka of izinliMarkalar) {
      const markaAdi = String(marka.marka || "").trim();
      const markaSlug = String(marka.markaSlug || "").trim();
      if (!markaAdi || !markaSlug) continue;
      const anahtar = ilceSlug + "::" + markaSlug;
      const href = "/kesfet/yerel/" + ilceSlug + "/" + markaSlug;
      const onceki = birlesik.get(anahtar);
      if (onceki) {
        onceki.urunSayisi += marka.urunSayisi;
      } else {
        birlesik.set(anahtar, {
          ilceAdi,
          ilceSlug,
          markaAdi,
          markaSlug,
          href,
          urunSayisi: marka.urunSayisi,
        });
      }
    }
  }

  return Array.from(birlesik.values())
    .sort((a, b) => {
      if (b.urunSayisi !== a.urunSayisi) return b.urunSayisi - a.urunSayisi;
      const ilceKarsilastirma = a.ilceAdi.localeCompare(b.ilceAdi, "tr");
      if (ilceKarsilastirma !== 0) return ilceKarsilastirma;
      return a.markaAdi.localeCompare(b.markaAdi, "tr");
    })
    .slice(0, 48);
}

export const getAktifYerelMarkaBaglantilari = unstable_cache(
  aktifYerelMarkaBaglantilariniGetir,
  ["yerel-marka-dizini"],
  {
    revalidate: 3600,
    tags: ["kesfet", "sitemap-yerel"],
  },
);
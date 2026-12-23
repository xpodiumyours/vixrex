import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { sayfaliOku } from "@/lib/sayfaliSupabaseOkuma";

export type YerelMarkaBaglantisi = {
  ilceAdi: string;
  ilceSlug: string;
  markaAdi: string;
  markaSlug: string;
  href: string;
  urunSayisi: number;
};

export type YerelMagazaOzeti = {
  slug: string;
  name: string;
};

export type YerelIlceOzeti = {
  ilceAdi: string;
  ilceSlug: string;
  ilAdi: string | null;
  magazaSayisi: number;
  markaSayisi: number;
  urunSayisi: number;
  magazalar: YerelMagazaOzeti[];
  oneCikanMarkalar: YerelMarkaBaglantisi[];
};

type StoreRow = {
  id: string;
  slug: string | null;
  name: string | null;
  district_name: string | null;
  province_name?: string | null;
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

type YerelDizinVerisi = {
  baglantilar: YerelMarkaBaglantisi[];
  ilceler: YerelIlceOzeti[];
};

const MAGAZA_ID_DILIMI = 200;

async function okunanSatirlar<T>(
  hataEtiketi: string,
  sorgu: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
): Promise<T[] | null> {
  try {
    return await sayfaliOku(sorgu, { hataEtiketi });
  } catch {
    return null;
  }
}

async function yerelDizinVerisiniOlustur(): Promise<YerelDizinVerisi> {
  const storeRows = await okunanSatirlar<StoreRow>(
    "yerel-marka-dizini stores",
    (from, to) =>
      supabase
        .from("stores")
        .select("id, slug, name, district_name, province_name, is_demo")
        .eq("is_published", true)
        .eq("is_demo", false)
        .range(from, to),
  );
  if (storeRows === null) {
    return { baglantilar: [], ilceler: [] };
  }

  const gecerliVitrinler = storeRows.filter(
    (s) =>
      s.is_demo !== true &&
      !isTestOrDenemeStore(s) &&
      Boolean(s.district_name && turkceSeoSlug(s.district_name)),
  );

  if (gecerliVitrinler.length === 0) {
    return { baglantilar: [], ilceler: [] };
  }

  const storeIds = gecerliVitrinler.map((s) => s.id);
  const productRows: ProductRow[] = [];
  for (let i = 0; i < storeIds.length; i += MAGAZA_ID_DILIMI) {
    const dilim = storeIds.slice(i, i + MAGAZA_ID_DILIMI);
    const satirlar = await okunanSatirlar<ProductRow>(
      "yerel-marka-dizini products",
      (from, to) =>
        supabase
          .from("products")
          .select("id, store_id, slug, name, brand, source_type, fatura_kanit")
          .in("store_id", dilim)
          .eq("is_active", true)
          .eq("is_visible", true)
          .range(from, to),
    );
    if (satirlar === null) {
      return { baglantilar: [], ilceler: [] };
    }
    productRows.push(...satirlar);
  }

  const urunlerByStore = new Map<string, ProductRow[]>();
  for (const urun of productRows) {
    const liste = urunlerByStore.get(urun.store_id) || [];
    liste.push(urun);
    urunlerByStore.set(urun.store_id, liste);
  }

  const birlesik = new Map<string, YerelMarkaBaglantisi>();
  const ilceHaritasi = new Map<
    string,
    {
      ilceAdi: string;
      ilceSlug: string;
      ilAdi: string | null;
      magazalar: Map<string, YerelMagazaOzeti>;
      markaSluglari: Set<string>;
      urunSayisi: number;
    }
  >();

  for (const vitrin of gecerliVitrinler) {
    const ilceAdi = String(vitrin.district_name || "").trim();
    const ilceSlug = turkceSeoSlug(ilceAdi);
    if (!ilceAdi || !ilceSlug) continue;

    const storeProducts = urunlerByStore.get(vitrin.id) || [];
    if (storeProducts.length === 0) continue;

    const izinliMarkalar = vitrinMarkaRafiniCikar(storeProducts);
    if (izinliMarkalar.length === 0) continue;

    const ilceKaydi =
      ilceHaritasi.get(ilceSlug) ??
      {
        ilceAdi,
        ilceSlug,
        ilAdi: String(vitrin.province_name || "").trim() || null,
        magazalar: new Map<string, YerelMagazaOzeti>(),
        markaSluglari: new Set<string>(),
        urunSayisi: 0,
      };
    const magazaSlug = String(vitrin.slug || "").trim();
    if (magazaSlug) {
      ilceKaydi.magazalar.set(magazaSlug, {
        slug: magazaSlug,
        name: String(vitrin.name || "").trim() || magazaSlug,
      });
    }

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
      ilceKaydi.markaSluglari.add(markaSlug);
      ilceKaydi.urunSayisi += marka.urunSayisi;
    }
    ilceHaritasi.set(ilceSlug, ilceKaydi);
  }

  const baglantilar = Array.from(birlesik.values()).sort((a, b) => {
    if (b.urunSayisi !== a.urunSayisi) return b.urunSayisi - a.urunSayisi;
    const ilceKarsilastirma = a.ilceAdi.localeCompare(b.ilceAdi, "tr");
    if (ilceKarsilastirma !== 0) return ilceKarsilastirma;
    return a.markaAdi.localeCompare(b.markaAdi, "tr");
  });

  const ilceler: YerelIlceOzeti[] = Array.from(ilceHaritasi.values())
    .map((ilce) => ({
      ilceAdi: ilce.ilceAdi,
      ilceSlug: ilce.ilceSlug,
      ilAdi: ilce.ilAdi,
      magazaSayisi: ilce.magazalar.size,
      markaSayisi: ilce.markaSluglari.size,
      urunSayisi: ilce.urunSayisi,
      magazalar: Array.from(ilce.magazalar.values()).sort((a, b) =>
        a.name.localeCompare(b.name, "tr"),
      ),
      oneCikanMarkalar: baglantilar
        .filter((baglanti) => baglanti.ilceSlug === ilce.ilceSlug)
        .slice(0, 12),
    }))
    .sort((a, b) => {
      if (b.urunSayisi !== a.urunSayisi) return b.urunSayisi - a.urunSayisi;
      return a.ilceAdi.localeCompare(b.ilceAdi, "tr");
    });

  return { baglantilar, ilceler };
}

const yerelDizinOnbellegi = unstable_cache(
  yerelDizinVerisiniOlustur,
  ["yerel-marka-dizini"],
  {
    revalidate: 3600,
    tags: ["kesfet", "sitemap-yerel"],
  },
);

export async function getAktifYerelMarkaBaglantilari(): Promise<YerelMarkaBaglantisi[]> {
  const veri = await yerelDizinOnbellegi();
  return veri.baglantilar.slice(0, 48);
}

export async function getAktifYerelIlceOzetleri(): Promise<YerelIlceOzeti[]> {
  const veri = await yerelDizinOnbellegi();
  return veri.ilceler;
}

export async function getYerelIlceOzeti(
  ilceSlug: string,
): Promise<YerelIlceOzeti | null> {
  const ilceler = await getAktifYerelIlceOzetleri();
  return ilceler.find((ilce) => ilce.ilceSlug === ilceSlug) ?? null;
}

export async function getYerelIlceDetayi(ilceSlug: string): Promise<{
  ilce: YerelIlceOzeti;
  markalar: YerelMarkaBaglantisi[];
} | null> {
  const veri = await yerelDizinOnbellegi();
  const ilce = veri.ilceler.find((kayit) => kayit.ilceSlug === ilceSlug);
  if (!ilce) return null;
  return {
    ilce,
    markalar: veri.baglantilar.filter(
      (baglanti) => baglanti.ilceSlug === ilceSlug,
    ),
  };
}

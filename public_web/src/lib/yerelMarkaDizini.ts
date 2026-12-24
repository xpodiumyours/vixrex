import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { normalizeGoogleGtin } from "@/lib/productStructuredData";
import { normalizeProductMetadata } from "@/lib/productRichData";
import { resmiKaynakBilgisi } from "@/lib/productCardPresentation";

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

export type YerelMarkaIlceDagilimi = {
  ilceAdi: string;
  ilceSlug: string;
  ilAdi: string | null;
  magazaSayisi: number;
  urunSayisi: number;
  href: string;
  magazalar: YerelMagazaOzeti[];
};

export type YerelMarkaDijitalItibarOzeti = {
  markaAdi: string;
  markaSlug: string;
  href: string;
  ilSayisi: number;
  ilceSayisi: number;
  magazaSayisi: number;
  urunSayisi: number;
  gtinDogrulanmisUrunSayisi: number;
  resmiKaynakAlanAdlari: string[];
  resmiKaynakUrl: string | null;
  iller: string[];
  ilceDagilimi: YerelMarkaIlceDagilimi[];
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
  barcode?: string | null;
  metadata?: unknown;
  source_type: string | null;
  fatura_kanit: unknown;
};

type YerelDizinVerisi = {
  baglantilar: YerelMarkaBaglantisi[];
  ilceler: YerelIlceOzeti[];
  markalar: YerelMarkaDijitalItibarOzeti[];
};

const YEREL_DIZIN_SAYFA_BOYUTU = 1000;
const YEREL_DIZIN_MAGAZA_DILIMI = 200;

async function guvenliSayfaliSorgu<T>(
  olustur: () => {
    range?: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>;
  } & PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<{ data: T[]; error: unknown }> {
  const ilkSorgu = olustur();
  if (typeof ilkSorgu.range !== "function") {
    const tekSonuc = await ilkSorgu;
    return { data: (tekSonuc.data || []) as T[], error: tekSonuc.error };
  }
  const toplam: T[] = [];
  let baslangic = 0;
  while (baslangic < 50000) {
    const sorgu = baslangic === 0 ? ilkSorgu : olustur();
    const bitis = baslangic + YEREL_DIZIN_SAYFA_BOYUTU - 1;
    const { data, error } = await sorgu.range!(baslangic, bitis);
    if (error) {
      return { data: [], error };
    }
    const satirlar = (data || []) as T[];
    toplam.push(...satirlar);
    if (satirlar.length < YEREL_DIZIN_SAYFA_BOYUTU) {
      break;
    }
    baslangic += YEREL_DIZIN_SAYFA_BOYUTU;
  }
  return { data: toplam, error: null };
}

async function yerelDizinVerisiniOlustur(): Promise<YerelDizinVerisi> {
  const { data: storeRows, error: storeError } = await guvenliSayfaliSorgu<StoreRow>(() =>
    supabase
      .from("stores")
      .select("id, slug, name, district_name, province_name, is_demo")
      .eq("is_published", true)
      .eq("is_demo", false),
  );

  if (storeError) {
    return { baglantilar: [], ilceler: [], markalar: [] };
  }

  const gecerliVitrinler = storeRows.filter(
    (s) =>
      s.is_demo !== true &&
      !isTestOrDenemeStore(s) &&
      Boolean(s.district_name && turkceSeoSlug(s.district_name)),
  );

  if (gecerliVitrinler.length === 0) {
    return { baglantilar: [], ilceler: [], markalar: [] };
  }

  const storeIds = gecerliVitrinler.map((s) => s.id);
  const productRows: ProductRow[] = [];
  for (let i = 0; i < storeIds.length; i += YEREL_DIZIN_MAGAZA_DILIMI) {
    const dilim = storeIds.slice(i, i + YEREL_DIZIN_MAGAZA_DILIMI);
    const { data: parcaSatirlari, error: productError } = await guvenliSayfaliSorgu<ProductRow>(() =>
      supabase
        .from("products")
        .select("id, store_id, slug, name, brand, barcode, metadata, source_type, fatura_kanit")
        .in("store_id", dilim)
        .eq("is_active", true)
        .eq("is_visible", true),
    );
    if (productError) {
      return { baglantilar: [], ilceler: [], markalar: [] };
    }
    productRows.push(...parcaSatirlari);
  }

  const urunlerByStore = new Map<string, ProductRow[]>();
  for (const urun of (productRows || []) as ProductRow[]) {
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

  const markaHaritasi = new Map<
    string,
    {
      markaAdi: string;
      markaSlug: string;
      iller: Set<string>;
      ilceSluglari: Set<string>;
      magazalar: Map<string, YerelMagazaOzeti>;
      urunSayisi: number;
      gtinDogrulanmisUrunSayisi: number;
      resmiKaynakAlanAdlari: Set<string>;
      resmiKaynakUrl: string | null;
      ilceler: Map<
        string,
        {
          ilceAdi: string;
          ilceSlug: string;
          ilAdi: string | null;
          magazalar: Map<string, YerelMagazaOzeti>;
          urunSayisi: number;
        }
      >;
    }
  >();

  for (const vitrin of gecerliVitrinler) {
    const ilceAdi = String(vitrin.district_name || "").trim();
    const ilceSlug = turkceSeoSlug(ilceAdi);
    if (!ilceAdi || !ilceSlug) continue;
    const ilAdi = String(vitrin.province_name || "").trim() || null;

    const storeProducts = urunlerByStore.get(vitrin.id) || [];
    if (storeProducts.length === 0) continue;

    const izinliMarkalar = vitrinMarkaRafiniCikar(storeProducts);
    if (izinliMarkalar.length === 0) continue;
    const izinliSlugKumesi = new Set(izinliMarkalar.map((m) => m.markaSlug));

    const ilceKaydi =
      ilceHaritasi.get(ilceSlug) ?? {
        ilceAdi,
        ilceSlug,
        ilAdi,
        magazalar: new Map<string, YerelMagazaOzeti>(),
        markaSluglari: new Set<string>(),
        urunSayisi: 0,
      };
    const magazaSlug = String(vitrin.slug || "").trim();
    const magazaOzeti: YerelMagazaOzeti | null = magazaSlug
      ? {
          slug: magazaSlug,
          name: String(vitrin.name || "").trim() || magazaSlug,
        }
      : null;

    if (magazaOzeti) {
      ilceKaydi.magazalar.set(magazaSlug, magazaOzeti);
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

      const markaKaydi =
        markaHaritasi.get(markaSlug) ?? {
          markaAdi,
          markaSlug,
          iller: new Set<string>(),
          ilceSluglari: new Set<string>(),
          magazalar: new Map<string, YerelMagazaOzeti>(),
          urunSayisi: 0,
          gtinDogrulanmisUrunSayisi: 0,
          resmiKaynakAlanAdlari: new Set<string>(),
          resmiKaynakUrl: null,
          ilceler: new Map(),
        };

      if (ilAdi) markaKaydi.iller.add(ilAdi);
      markaKaydi.ilceSluglari.add(ilceSlug);
      if (magazaOzeti) markaKaydi.magazalar.set(magazaOzeti.slug, magazaOzeti);
      markaKaydi.urunSayisi += marka.urunSayisi;

      const markaIlce =
        markaKaydi.ilceler.get(ilceSlug) ?? {
          ilceAdi,
          ilceSlug,
          ilAdi,
          magazalar: new Map<string, YerelMagazaOzeti>(),
          urunSayisi: 0,
        };
      if (magazaOzeti) markaIlce.magazalar.set(magazaOzeti.slug, magazaOzeti);
      markaIlce.urunSayisi += marka.urunSayisi;
      markaKaydi.ilceler.set(ilceSlug, markaIlce);
      markaHaritasi.set(markaSlug, markaKaydi);
    }

    for (const urun of storeProducts) {
      const mSlug = turkceSeoSlug(String(urun.brand || ""));
      if (!mSlug || !izinliSlugKumesi.has(mSlug)) continue;
      const faturaKanitli = urun.source_type === "invoice" || Boolean(urun.fatura_kanit);
      if (!faturaKanitli) continue;
      const markaKaydi = markaHaritasi.get(mSlug);
      if (!markaKaydi) continue;
      if (normalizeGoogleGtin(urun.barcode ?? null)) {
        markaKaydi.gtinDogrulanmisUrunSayisi += 1;
      }
      const resmiKaynak = resmiKaynakBilgisi(normalizeProductMetadata(urun.metadata));
      if (resmiKaynak) {
        markaKaydi.resmiKaynakAlanAdlari.add(resmiKaynak.alanAdi);
        if (!markaKaydi.resmiKaynakUrl) {
          try {
            markaKaydi.resmiKaynakUrl = new URL(resmiKaynak.url).origin;
          } catch {
            markaKaydi.resmiKaynakUrl = resmiKaynak.url;
          }
        }
      }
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

  const markalar: YerelMarkaDijitalItibarOzeti[] = Array.from(markaHaritasi.values())
    .map((marka) => ({
      markaAdi: marka.markaAdi,
      markaSlug: marka.markaSlug,
      href: `/kesfet/yerel/marka/${marka.markaSlug}`,
      ilSayisi: marka.iller.size,
      ilceSayisi: marka.ilceSluglari.size,
      magazaSayisi: marka.magazalar.size,
      urunSayisi: marka.urunSayisi,
      gtinDogrulanmisUrunSayisi: marka.gtinDogrulanmisUrunSayisi,
      resmiKaynakAlanAdlari: Array.from(marka.resmiKaynakAlanAdlari).sort((a, b) =>
        a.localeCompare(b, "tr"),
      ),
      resmiKaynakUrl: marka.resmiKaynakUrl,
      iller: Array.from(marka.iller).sort((a, b) => a.localeCompare(b, "tr")),
      ilceDagilimi: Array.from(marka.ilceler.values())
        .map((ilce) => ({
          ilceAdi: ilce.ilceAdi,
          ilceSlug: ilce.ilceSlug,
          ilAdi: ilce.ilAdi,
          magazaSayisi: ilce.magazalar.size,
          urunSayisi: ilce.urunSayisi,
          href: `/kesfet/yerel/${ilce.ilceSlug}/${marka.markaSlug}`,
          magazalar: Array.from(ilce.magazalar.values()).sort((a, b) =>
            a.name.localeCompare(b.name, "tr"),
          ),
        }))
        .sort((a, b) => {
          if (b.urunSayisi !== a.urunSayisi) return b.urunSayisi - a.urunSayisi;
          return a.ilceAdi.localeCompare(b.ilceAdi, "tr");
        }),
    }))
    .sort((a, b) => {
      if (b.magazaSayisi !== a.magazaSayisi) return b.magazaSayisi - a.magazaSayisi;
      if (b.urunSayisi !== a.urunSayisi) return b.urunSayisi - a.urunSayisi;
      return a.markaAdi.localeCompare(b.markaAdi, "tr");
    });

  return { baglantilar, ilceler, markalar };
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

export async function getAktifMarkaDijitalItibarOzetleri(): Promise<YerelMarkaDijitalItibarOzeti[]> {
  const veri = await yerelDizinOnbellegi();
  return veri.markalar;
}

export async function getMarkaDijitalItibarOzeti(
  markaSlug: string,
): Promise<YerelMarkaDijitalItibarOzeti | null> {
  const temiz = String(markaSlug || "").trim();
  if (!temiz) return null;
  const veri = await yerelDizinOnbellegi();
  return veri.markalar.find((kayit) => kayit.markaSlug === temiz) ?? null;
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

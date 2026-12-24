import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { sayfaliOku } from "@/lib/sayfaliSupabaseOkuma";
import { normalizeGoogleGtin } from "@/lib/productStructuredData";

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
  ilceAdi?: string;
  ilAdi?: string | null;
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

export type YerelMarkaItibarOzeti = {
  markaAdi: string;
  markaSlug: string;
  href: string;
  ilSayisi: number;
  ilceSayisi: number;
  magazaSayisi: number;
  urunSayisi: number;
  barkodDogrulanmisUrunSayisi: number;
  iller: string[];
  ilceBaglantilari: YerelMarkaBaglantisi[];
  magazalar: YerelMagazaOzeti[];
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
  source_type: string | null;
  fatura_kanit: unknown;
};

type YerelDizinVerisi = {
  baglantilar: YerelMarkaBaglantisi[];
  ilceler: YerelIlceOzeti[];
  markalar: YerelMarkaItibarOzeti[];
};

async function yerelDizinVerisiniOlustur(): Promise<YerelDizinVerisi> {
  let storeRows: StoreRow[] = [];
  try {
    storeRows = await sayfaliOku<StoreRow>(
      (from, to) => {
        const sorgu = supabase
          .from("stores")
          .select("id, slug, name, district_name, province_name, is_demo")
          .eq("is_published", true)
          .eq("is_demo", false);
        return typeof (sorgu as { range?: unknown }).range === "function"
          ? sorgu.range(from, to)
          : sorgu;
      },
      { hataEtiketi: "yerel-marka-dizini stores" },
    );
  } catch (err) {
    console.warn("[yerelMarkaDizini] okuma uyarisi:", err instanceof Error ? err.message : String(err));
    return { baglantilar: [], ilceler: [], markalar: [] };
  }

  const gecerliVitrinler = (storeRows || []).filter(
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
  const dilimBoyutu = 200;

  try {
    for (let i = 0; i < storeIds.length; i += dilimBoyutu) {
      const dilim = storeIds.slice(i, i + dilimBoyutu);
      const satirlar = await sayfaliOku<ProductRow>(
        (from, to) => {
          const sorgu = supabase
            .from("products")
            .select("id, store_id, slug, name, brand, barcode, source_type, fatura_kanit")
            .in("store_id", dilim)
            .eq("is_active", true)
            .eq("is_visible", true);
          return typeof (sorgu as { range?: unknown }).range === "function"
            ? sorgu.range(from, to)
            : sorgu;
        },
        { hataEtiketi: "yerel-marka-dizini products" },
      );
      productRows.push(...satirlar);
    }
  } catch (err) {
    console.warn("[yerelMarkaDizini] okuma uyarisi:", err instanceof Error ? err.message : String(err));
    return { baglantilar: [], ilceler: [], markalar: [] };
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
  const markaHaritasi = new Map<
    string,
    {
      markaAdi: string;
      markaSlug: string;
      iller: Set<string>;
      ilceSluglari: Set<string>;
      magazalar: Map<string, YerelMagazaOzeti>;
      urunSayisi: number;
      barkodDogrulanmisUrunSayisi: number;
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

    const ilceKaydi =
      ilceHaritasi.get(ilceSlug) ??
      {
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
          ilceAdi,
          ilAdi,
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
        markaHaritasi.get(markaSlug) ??
        {
          markaAdi,
          markaSlug,
          iller: new Set<string>(),
          ilceSluglari: new Set<string>(),
          magazalar: new Map<string, YerelMagazaOzeti>(),
          urunSayisi: 0,
          barkodDogrulanmisUrunSayisi: 0,
        };
      if (ilAdi) markaKaydi.iller.add(ilAdi);
      markaKaydi.ilceSluglari.add(ilceSlug);
      if (magazaOzeti) markaKaydi.magazalar.set(magazaSlug, magazaOzeti);
      markaKaydi.urunSayisi += marka.urunSayisi;
      const barkodSayisi = storeProducts.filter(
        (u) =>
          turkceSeoSlug(String(u.brand || "")) === markaSlug &&
          Boolean(normalizeGoogleGtin(u.barcode)),
      ).length;
      markaKaydi.barkodDogrulanmisUrunSayisi += barkodSayisi;
      markaHaritasi.set(markaSlug, markaKaydi);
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

  const markalar: YerelMarkaItibarOzeti[] = Array.from(markaHaritasi.values())
    .map((m) => ({
      markaAdi: m.markaAdi,
      markaSlug: m.markaSlug,
      href: `/kesfet/yerel/marka/${m.markaSlug}`,
      ilSayisi: m.iller.size,
      ilceSayisi: m.ilceSluglari.size,
      magazaSayisi: m.magazalar.size,
      urunSayisi: m.urunSayisi,
      barkodDogrulanmisUrunSayisi: m.barkodDogrulanmisUrunSayisi,
      iller: Array.from(m.iller).sort((a, b) => a.localeCompare(b, "tr")),
      ilceBaglantilari: baglantilar.filter((b) => b.markaSlug === m.markaSlug),
      magazalar: Array.from(m.magazalar.values()).sort((a, b) =>
        a.name.localeCompare(b.name, "tr"),
      ),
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
    tags: ["kesfet", "sitemap-yerel", "yerel-marka"],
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

export async function getAktifYerelMarkaOzetleri(): Promise<YerelMarkaItibarOzeti[]> {
  const veri = await yerelDizinOnbellegi();
  return veri.markalar;
}

export async function getYerelMarkaDetayi(
  markaSlug: string,
): Promise<YerelMarkaItibarOzeti | null> {
  const veri = await yerelDizinOnbellegi();
  return veri.markalar.find((m) => m.markaSlug === markaSlug) ?? null;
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

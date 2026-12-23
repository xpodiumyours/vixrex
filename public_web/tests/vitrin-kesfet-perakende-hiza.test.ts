import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: mocks.from,
  },
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => unknown) => loader,
  revalidateTag: vi.fn(),
}));

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.test",
  buildSiteUrl: (path = "/") => new URL(path, "https://vixrex.test/").toString(),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import KategoriPage, {
  generateStaticParams,
} from "@/app/(site)/kesfet/[kategori]/page";
import { GET as sitemapGet } from "@/app/sitemap.xml/route";
import {
  AKTIF_BUSINESS_CATEGORIES,
  kategoriUrlParcasi,
} from "@/lib/businessCategories";
import { sektorelPaketUret } from "@/lib/sektorelSablonlar";
import { FIELD_BY_KEY } from "@/lib/vitrinFieldSchema";
import {
  buildVitrinRenderModel,
  normalizeDemoTemplateProductImages,
  type PublicStoreRow,
} from "@/lib/vitrinStorefrontBundle";
import { getVitrinCopy } from "@/lib/vitrinCopy";

type Builder = {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  range: ReturnType<typeof vi.fn>;
  then: PromiseLike<{ data: unknown[]; error: null }>["then"];
};

function tabloKurucusu(satirlar: unknown[]): () => Builder {
  return () => {
    const builder = {} as Builder;
    builder.select = vi.fn(() => builder);
    builder.eq = vi.fn(() => builder);
    builder.range = vi.fn(() => builder);
    builder.then = (onFulfilled, onRejected) =>
      Promise.resolve({ data: satirlar, error: null }).then(
        onFulfilled,
        onRejected,
      );
    return builder;
  };
}

function magazaSatiri(ek?: Partial<PublicStoreRow>): PublicStoreRow {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    slug: "aymira-giyim",
    name: "Aymira Giyim",
    kategori: "Giyim",
    business_type: null,
    description: null,
    corporate_bio: null,
    whatsapp: null,
    phone: null,
    email: null,
    hero_badge: null,
    instagram: null,
    address: null,
    status: "açık",
    marketplace_links: null,
    gallery_items: null,
    faq_items: null,
    about_kicker: null,
    about_title: null,
    about_image_url: null,
    about_values: null,
    shelf_image_url: null,
    logo_url: null,
    working_hours: null,
    is_published: true,
    is_demo: false,
    latitude: null,
    longitude: null,
    google_business_link: null,
    business_verified_at: null,
    product_storage_version: 2,
    theme_preset: null,
    rating_score: null,
    review_count: null,
    province_name: null,
    district_name: null,
    neighborhood_name: null,
    section_visibility: null,
    ...ek,
  };
}

async function magazaJsonLdTuru(kategori: string): Promise<unknown> {
  const model = await buildVitrinRenderModel({
    store: magazaSatiri({ kategori }),
    bookingSettings: null,
    articles: [],
    visibleProducts: [],
    categories: [],
    ownerTemplatePreview: false,
  });
  const graph = (model.jsonLd as { "@graph": Array<Record<string, unknown>> })["@graph"];
  const storeSchema = graph.find((dugum) =>
    String(dugum["@id"]).endsWith("#store"),
  );
  return storeSchema?.["@type"];
}

describe("Keşfet kategori yüzeyi yalnız aktif perakende kategorilerini açar", () => {
  it("generateStaticParams tam 7 aktif kategoriyi üretir, pasif kategorileri üretmez", () => {
    const params = generateStaticParams();

    expect(params).toEqual(
      AKTIF_BUSINESS_CATEGORIES.map((kategori) => ({
        kategori: kategoriUrlParcasi(kategori.id),
      })),
    );
    expect(params).toHaveLength(7);
    const parcalar = params.map((param) => param.kategori);
    expect(parcalar).toEqual([
      "giyim",
      "butik",
      "gida",
      "kozmetik",
      "dekorasyon",
      "elektronik",
      "kirtasiye",
    ]);
    expect(parcalar).not.toContain("kafe-lokanta");
    expect(parcalar).not.toContain("kuafor");
    expect(parcalar).not.toContain("firin");
  });

  it("pasif kategori adresi ve bilinmeyen adres notFound fırlatır, veri sorgusuna hiç gitmez", async () => {
    mocks.from.mockImplementation(() => {
      throw new Error("pasif kategori için veri sorgusu yapılmamalı");
    });

    await expect(
      KategoriPage({ params: Promise.resolve({ kategori: "kafe-lokanta" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(
      KategoriPage({ params: Promise.resolve({ kategori: "kuafor" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(
      KategoriPage({ params: Promise.resolve({ kategori: "olmayan-kategori" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("Vitrin ürün görselleri tek normalize kuralı", () => {
  const giyimKok =
    "https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/giyim/";

  it("demo şablon mağazasında ürün adına göre resmî şablon görselini seçer", () => {
    const kaynak = [`${giyimKok}product-2-030a80.jpg`];

    expect(
      normalizeDemoTemplateProductImages(kaynak, "Keten Gömlek", {
        isDemo: true,
        storeSlug: "kiralik-aymira",
        sourceType: "template",
      }),
    ).toEqual([`${giyimKok}product-1-68eaa9.jpg`]);
    expect(
      normalizeDemoTemplateProductImages(kaynak, "Yazlık Elbise", {
        isDemo: true,
        storeSlug: "kiralik-aymira",
        sourceType: "template",
      }),
    ).toEqual([`${giyimKok}product-3-40b9e3.jpg`]);
  });

  it("gerçek mağaza ve faturalı ürün görsellerine dokunmaz, şablon dışı görseli tekilleştirir", () => {
    const gercek = [
      "https://cdn.vixrex.com/urun/aymira-1.webp",
      "https://cdn.vixrex.com/urun/aymira-2.webp",
    ];
    expect(
      normalizeDemoTemplateProductImages(gercek, "Gömlek", {
        isDemo: false,
        storeSlug: "aymira-giyim",
        sourceType: "manual",
      }),
    ).toEqual(gercek);
    expect(
      normalizeDemoTemplateProductImages(gercek, "Gömlek", {
        isDemo: true,
        storeSlug: "kiralik-aymira",
        sourceType: "invoice",
      }),
    ).toEqual(gercek);
    expect(
      normalizeDemoTemplateProductImages(
        [
          "https://cdn.vixrex.com/category-templates/butik/product-1.webp",
          "https://cdn.vixrex.com/category-templates/butik/product-2.webp",
          "https://cdn.vixrex.com/category-templates/butik/product-1.webp",
          "https://cdn.vixrex.com/category-templates/butik/product-3.webp",
        ],
        "Gömlek",
        { isDemo: true, storeSlug: "demo-aymira", sourceType: "template" },
      ),
    ).toEqual([
      "https://cdn.vixrex.com/category-templates/butik/product-1.webp",
      "https://cdn.vixrex.com/category-templates/butik/product-2.webp",
      "https://cdn.vixrex.com/category-templates/butik/product-3.webp",
    ]);
  });
});

describe("Mağaza Schema.org türü aktif perakende kategorisiyle eşleşir", () => {
  it.each([
    ["Giyim", "ClothingStore"],
    ["Butik", "ClothingStore"],
    ["Gıda", "GroceryStore"],
    ["Dekorasyon", "HomeGoodsStore"],
    ["Elektronik", "ElectronicsStore"],
    ["Kozmetik", "Store"],
    ["Kırtasiye", "Store"],
  ])("%s kategorisi %s türünü üretir", async (kategori, beklenen) => {
    await expect(magazaJsonLdTuru(kategori)).resolves.toBe(beklenen);
  });

  it("eşleşmeyen kategori genel LocalBusiness türünde kalır", async () => {
    await expect(magazaJsonLdTuru("Yapı Market")).resolves.toBe("LocalBusiness");
    await expect(magazaJsonLdTuru("Kafe / Lokanta")).resolves.toBe("LocalBusiness");
  });
});

describe("Site haritası perakende platform yollarını yayınlar", () => {
  it("fiyatlandırma, işlem rehberi ve telif bildirimi adresleri XML'e girer", async () => {
    const tablolar: Record<string, () => Builder> = {
      stores: tabloKurucusu([]),
      products: tabloKurucusu([]),
      store_articles: tabloKurucusu([]),
    };
    mocks.from.mockImplementation((tablo: string) => tablolar[tablo]());

    const response = await sitemapGet(
      new Request("https://vixrex.test/sitemap.xml"),
    );
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(xml).toContain("<loc>https://vixrex.test/fiyatlandirma</loc>");
    expect(xml).toContain("<loc>https://vixrex.test/islem-rehberi</loc>");
    expect(xml).toContain("<loc>https://vixrex.test/telif-bildirimi</loc>");
  });
});

describe("Perakende mağaza kopyası randevu ve teklif dilini taşımaz", () => {
  it("kozmetik ve dekorasyon müşteri yüzü metinleri mağaza diline çevrilir", () => {
    expect(getVitrinCopy("kozmetik").connectTitle).toBe("Ürün & mağaza bilgisi");
    expect(getVitrinCopy("dekorasyon").connectTitle).toBe("Mağaza & konum");
    expect(getVitrinCopy("dekorasyon").whatsappButton).toBe("Stok ve fiyat sor");

    const dekorasyon = getVitrinCopy("dekorasyon");
    const dekorasyonMetinleri = [
      dekorasyon.feedIntro,
      dekorasyon.defaultBio("Mira Dekor"),
    ].map((metin) => metin.toLocaleLowerCase("tr-TR"));
    for (const metin of dekorasyonMetinleri) {
      expect(metin).not.toContain("teklif");
      expect(metin).not.toContain("randevu");
    }
  });

  it("7 aktif perakende kategorisinin bağlantı başlığında randevu veya teklif geçmez", () => {
    for (const kategori of AKTIF_BUSINESS_CATEGORIES) {
      const kopya = getVitrinCopy(kategori.id);
      const birlesik = `${kopya.connectTitle} ${kopya.whatsappButton}`.toLocaleLowerCase(
        "tr-TR",
      );
      expect(birlesik).not.toContain("randevu");
      expect(birlesik).not.toContain("teklif");
    }
  });
});

describe("Sektörel şablonlar fiziksel perakende mağazasını anlatır", () => {
  it("gıda paketi paket servis yerine mağazada ayırtmayı sorar", () => {
    const paket = sektorelPaketUret("Gıda");
    expect(paket.faq_items[0]?.question).toBe(
      "Ürünleri mağazada 2 saat ayırtabilir miyim?",
    );
    expect(paket.faq_items[0]?.answer.toLocaleLowerCase("tr-TR")).toContain(
      "2 saat rafta ayırt",
    );
  });

  it("varsayılan paket ürün reyonu ve mağaza güvencesi dilini kullanır", () => {
    const paket = sektorelPaketUret(null);
    expect(paket.category_section_title).toBe("Ürün Reyonlarımız");
    expect(paket.about_values[1]?.title).toBe(
      "Orijinal Ürün ve Mağaza Güvencesi",
    );
  });
});

describe("Vitrin alan ipuçları hizmet örneği yerine perakende mağaza örneği verir", () => {
  it("hero rozeti, işletme türü, ilçe ve hakkında başlığı perakende örneğidir", () => {
    expect(FIELD_BY_KEY.get("heroRozet")?.ipucu).toContain("Aymira Giyim");
    expect(FIELD_BY_KEY.get("isletmeTuru")?.neden).toContain("Kadın giyim butiği");
    expect(FIELD_BY_KEY.get("ilce")?.neden).toContain("Kadıköy kırtasiye");
    expect(FIELD_BY_KEY.get("hakkindaBaslik")?.neden).toContain("kırtasiyesi");

    for (const anahtar of ["heroRozet", "isletmeTuru", "ilce", "hakkindaBaslik"]) {
      const alan = FIELD_BY_KEY.get(anahtar);
      const metin = `${alan?.ipucu ?? ""} ${alan?.neden ?? ""}`.toLocaleLowerCase(
        "tr-TR",
      );
      expect(metin).not.toContain("kuaför");
      expect(metin).not.toContain("teknik servis");
    }
  });
});

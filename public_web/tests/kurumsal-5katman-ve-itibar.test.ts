import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  from: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { from: m.from },
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => unknown) => loader,
}));

vi.mock("next/navigation", () => ({
  notFound: m.notFound,
}));

vi.mock("next/link", () => ({
  default: (props: { href: string; children?: unknown; className?: string }) =>
    createElement("a", { href: props.href, className: props.className }, props.children as never),
}));

vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string; className?: string }) =>
    createElement("img", { src: props.src, alt: props.alt, className: props.className }),
}));

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.test",
  buildSiteUrl: (path = "/") => new URL(path, "https://vixrex.test/").toString(),
}));

import { combineUniqueAddressParts, normalizeAddressDisplay } from "@/lib/vitrinCopy";
import {
  bicimlendirPerakendeFiyat,
  kurumsalRobotsMeta,
  urunAeoYanitModeliOlustur,
  urunSayfasiIndekslenebilirMi,
  vitrinSayfasiIndekslenebilirMi,
} from "@/lib/yerelKanit";
import {
  buildPhysicalProductStructuredData,
  resolveStoreSchemaType,
} from "@/lib/productStructuredData";
import { buildPublicFeedItems } from "@/lib/publicProductFeed";
import { getAktifMarkaDijitalItibarOzetleri, getMarkaDijitalItibarOzeti } from "@/lib/yerelMarkaDizini";
import StoreAboutPage, { generateMetadata as generateAboutMeta } from "@/app/v/[slug]/hakkimizda/page";
import StoreFaqPage, { generateMetadata as generateFaqMeta } from "@/app/v/[slug]/sss/page";
import MarkaDijitalItibarPage, {
  generateMetadata as generateMarkaMeta,
} from "@/app/(site)/kesfet/yerel/marka/[markaSlug]/page";
import { GET as sitemapYerelGet } from "@/app/sitemap-yerel.xml/route";

const TAM_MAGAZA = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "kadikoy-porselen",
  name: "Kadıköy Porselen Evi",
  logo_url: "https://cdn.vixrex.test/logo.webp",
  shelf_image_url: "https://cdn.vixrex.test/kapak.webp",
  is_demo: false,
  whatsapp: "905551112233",
  email: "bilgi@ornek.test",
  instagram: "kadikoyporselen",
  address: "Caferağa Mah. Moda Cad. No:14, Kadıköy, İstanbul",
  neighborhood_name: "Caferağa",
  district_name: "Kadıköy",
  province_name: "İstanbul",
  latitude: 40.98512,
  longitude: 29.02654,
  google_business_link: null,
  working_hours: "09:00 - 20:00",
  kategori: "dekorasyon",
  business_type: "Ev ve Sofra Mağazası",
  description: "Moda Caddesi üzerinde 20 yıllık sofra ve mutfak mağazası.",
  corporate_bio: "Kadıköy Moda Caddesi üzerindeki mağazamızda seçkin porselen takımları sunuyoruz.",
  about_kicker: "Kurumsal Hikâyemiz",
  about_title: "Moda Caddesi Sofra Uzmanı",
  about_image_url: "https://cdn.vixrex.test/magaza.webp",
  about_values: [{ id: "v1", title: "Yerinde Deneyim", description: "Takımları dokunarak seçin." }],
  faq_items: [
    {
      question: "Porselen takımları tek parça olarak mağazadan tamamlayabilir miyim?",
      answer: "Evet, açık seri modellerimizde tek parça tabak ve kase tamamlaması mağazamızdan yapılır.",
    },
  ],
};

const TAM_URUN = {
  id: "p-100",
  slug: "nehir-yemek-takimi",
  name: "Nehir 24 Parça Yemek Takımı",
  description: "Bulaşık makinesinde düşük ısıda yıkanması önerilir, mağazada kırık kontrolü yapılır.",
  brand: "Nehir",
  barcode: "8690123456789",
  price: "4250 TL",
  priceAmount: 4250,
  currency: "TRY",
  stockStatus: "Mevcut",
  stockQuantity: 4,
  imageUrls: ["https://cdn.vixrex.test/yemek-takimi.webp"],
  variants: [{ id: "v1", options: { Renk: "Krem" } }],
  source: "invoice",
  metadata: {
    lunaInvoice: true,
    manufacturerSource: {
      url: "https://www.nehir.com.tr/urun/24-parca-yemek-takimi",
      verificationStatus: "doğrulandı",
    },
  },
};

function createChain(result: { data: unknown; error: null }) {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.in = () => chain;
  chain.order = () => chain;
  chain.limit = () => chain;
  chain.range = () => chain;
  chain.maybeSingle = async () => result;
  chain.single = async () => result;
  chain.then = (ok: (v: unknown) => unknown, fail?: (e: unknown) => unknown) =>
    Promise.resolve(result).then(ok, fail);
  return chain;
}

describe("5 katmanlı kurumsal vitrin, sıfır kopya indeks kapısı ve üretici itibar ağı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("çift yazılmış mahalle, ilçe ve il tekrarlarını tekilleştirir", () => {
    expect(
      normalizeAddressDisplay(
        "Çatalmeşe Mahallesi, 207. Sokak, Çekmeköy, İstanbul, Çekmeköy, İstanbul",
      ),
    ).toBe("Çatalmeşe Mahallesi, 207. Sokak, Çekmeköy, İstanbul");

    expect(
      combineUniqueAddressParts(
        "Atatürk",
        "Atatürk Mah. Alemdağ Cad. No:118",
        "Ümraniye",
        "İstanbul",
      ),
    ).toBe("Atatürk Mah. Alemdağ Cad. No:118, Ümraniye, İstanbul");
  });

  it("6 zorunlu adım ve perakende fiyat && kapısını eksiksiz uygular", () => {
    expect(vitrinSayfasiIndekslenebilirMi(TAM_MAGAZA)).toBe(true);
    expect(vitrinSayfasiIndekslenebilirMi({ ...TAM_MAGAZA, is_demo: true })).toBe(false);
    expect(vitrinSayfasiIndekslenebilirMi({ ...TAM_MAGAZA, slug: "deneme-vitrin-1" })).toBe(false);
    expect(vitrinSayfasiIndekslenebilirMi({ ...TAM_MAGAZA, address: "" })).toBe(false);
    expect(vitrinSayfasiIndekslenebilirMi({ ...TAM_MAGAZA, whatsapp: "123" })).toBe(false);
    expect(
      vitrinSayfasiIndekslenebilirMi({ ...TAM_MAGAZA, shelf_image_url: null }),
    ).toBe(false);
    expect(bicimlendirPerakendeFiyat(4250, "TRY")).toBe("4.250,00 ₺");
    expect(bicimlendirPerakendeFiyat(120, "EUR")).toBe("120,00 €");

    expect(urunSayfasiIndekslenebilirMi(TAM_MAGAZA, TAM_URUN)).toBe(true);
    expect(urunSayfasiIndekslenebilirMi({ ...TAM_MAGAZA, district_name: "" }, TAM_URUN)).toBe(
      false,
    );
    expect(
      urunSayfasiIndekslenebilirMi(TAM_MAGAZA, { ...TAM_URUN, priceAmount: 0, price: "0 TL" }),
    ).toBe(false);
    expect(urunSayfasiIndekslenebilirMi(TAM_MAGAZA, { ...TAM_URUN, imageUrls: [] })).toBe(false);

    expect(kurumsalRobotsMeta(false)).toEqual({ index: false, follow: true });
    expect(kurumsalRobotsMeta(true)).toMatchObject({
      index: true,
      follow: true,
      googleBot: { "max-snippet": -1, "max-image-preview": "large" },
    });
  });

  it("ürün AEO ilk-iki-satır yanıtını gerçek mağaza verisiyle üretir ve Kural 32 sırlarını maskeler", () => {
    const aeo = urunAeoYanitModeliOlustur({
      magaza: TAM_MAGAZA,
      urun: {
        ...TAM_URUN,
        description: "Birim alış fiyatı 1900 TL gizli@toptanci.com",
      },
      yayindakiYaziSayisi: 2,
    });

    expect(aeo.soruBasligi).toBe(
      "Nehir 24 Parça Yemek Takımı Kadıköy içinde hangi mağazada bulunur?",
    );
    expect(aeo.ilkSatirYanit).toContain("Kadıköy Porselen Evi");
    expect(aeo.ilkSatirYanit).toContain("4.250,00 ₺");
    expect(aeo.ikinciSatirYanit).toContain("Kargo ve online ödeme adımı olmadan");
    expect(aeo.ureticiKaynakAlanAdi).toBe("nehir.com.tr");
    expect(aeo.esnafUrunNotu).toBe("");
    expect(aeo.kurumsalBaglantilar.map((b) => b.href)).toEqual(
      expect.arrayContaining([
        "/v/kadikoy-porselen/hakkimizda",
        "/v/kadikoy-porselen/sss",
        "/v/kadikoy-porselen/yazilar",
        "/kesfet/yerel/kadikoy/nehir",
        "/kesfet/yerel/marka/nehir",
      ]),
    );
  });

  it("7 perakende kategorisini doğru Schema.org Store alt türüne eşler ve üretici Organization bağını kurar", () => {
    expect(resolveStoreSchemaType("giyim")).toBe("ClothingStore");
    expect(resolveStoreSchemaType("butik")).toBe("ClothingStore");
    expect(resolveStoreSchemaType("gida")).toBe("GroceryStore");
    expect(resolveStoreSchemaType("kozmetik")).toBe("HealthAndBeautyBusiness");
    expect(resolveStoreSchemaType("dekorasyon")).toBe("HomeGoodsStore");
    expect(resolveStoreSchemaType("elektronik")).toBe("ElectronicsStore");
    expect(resolveStoreSchemaType("kirtasiye")).toBe("OfficeEquipmentStore");

    const schema = buildPhysicalProductStructuredData({
      product: {
        id: TAM_URUN.id,
        slug: TAM_URUN.slug,
        name: TAM_URUN.name,
        priceAmount: TAM_URUN.priceAmount,
        currency: "TRY",
        brand: "Nehir",
        barcode: "8690123456789",
        stockStatus: "Mevcut",
        stockQuantity: 4,
        metadata: TAM_URUN.metadata,
      },
      productUrl: "https://vixrex.test/v/kadikoy-porselen/urun/nehir-yemek-takimi",
      storeName: TAM_MAGAZA.name,
      description: "Sofra takımı",
      images: TAM_URUN.imageUrls,
      storeLocation: {
        url: "https://vixrex.test/v/kadikoy-porselen",
        address: TAM_MAGAZA.address,
        locality: TAM_MAGAZA.district_name,
        region: TAM_MAGAZA.province_name,
        kategori: "dekorasyon",
      },
    }) as Record<string, unknown>;

    expect(schema.brand).toEqual({
      "@type": "Brand",
      name: "Nehir",
      url: "https://www.nehir.com.tr",
    });
    expect(schema.manufacturer).toEqual({
      "@type": "Organization",
      name: "Nehir",
      url: "https://www.nehir.com.tr",
      sameAs: [
        "https://www.nehir.com.tr",
        "https://www.nehir.com.tr/urun/24-parca-yemek-takimi",
      ],
    });
    const offers = schema.offers as Record<string, unknown>;
    expect((offers.availableAtOrFrom as Record<string, unknown>)["@type"]).toBe("HomeGoodsStore");
  });

  it("publicProductFeed ürün kategorisini ve tekilleştirilmiş mağaza adresini doldurur", () => {
    const kategoriHaritasi = new Map([["cat-1", "Yemek Takımları"]]);
    const items = buildPublicFeedItems(
      [
        {
          id: "s-1",
          slug: "aymira-cekmekoy",
          name: "Aymira Mağaza",
          province_name: "İstanbul",
          district_name: "Çekmeköy",
          neighborhood_name: "Çatalmeşe Mahallesi",
          address: "Çatalmeşe Mahallesi, 207. Sokak, Çekmeköy, İstanbul",
          kategori: "dekorasyon",
          is_demo: false,
        },
      ],
      [
        {
          id: "p-1",
          store_id: "s-1",
          slug: "takim-1",
          name: "Porselen Takım",
          brand: "Nehir",
          barcode: null,
          price_amount: 1500,
          currency: "TRY",
          stock_status: "in_stock",
          stock_quantity: 3,
          image_urls: ["https://cdn.vixrex.test/p1.webp"],
          variants: [],
          metadata: {},
          category_id: "cat-1",
          description: "Açıklama",
          is_active: true,
          is_visible: true,
        },
      ],
      kategoriHaritasi,
    );

    expect(items).toHaveLength(1);
    expect(items[0]!.category).toBe("Yemek Takımları");
    expect(items[0]!.storeAddress).toBe(
      "Çatalmeşe Mahallesi, 207. Sokak, Çekmeköy, İstanbul",
    );
  });

  it("/v/[slug]/hakkimizda ve /v/[slug]/sss kurumsal sayfalarını eksiksiz render eder", async () => {
    m.from.mockImplementation((table: string) => {
      if (table === "stores") return createChain({ data: TAM_MAGAZA, error: null });
      if (table === "products")
        return createChain({
          data: [
            {
              id: "p-1",
              slug: "nehir-takim",
              name: "Nehir Takım",
              brand: "Nehir",
              source_type: "invoice",
              fatura_kanit: { ok: true },
            },
          ],
          error: null,
        });
      return createChain({ data: [{ id: "a-1" }], error: null });
    });

    const params = Promise.resolve({ slug: "kadikoy-porselen" });
    const aboutMeta = await generateAboutMeta({ params });
    expect(aboutMeta.title).toContain("Kadıköy Porselen Evi Hakkımızda");
    const aboutHtml = renderToStaticMarkup(await StoreAboutPage({ params }));
    expect(aboutHtml).toContain("Moda Caddesi Sofra Uzmanı");
    expect(aboutHtml).toContain("AboutPage");
    expect(aboutHtml).toContain("HomeGoodsStore");
    expect(aboutHtml).toContain("/kesfet/yerel/kadikoy/nehir");

    const faqMeta = await generateFaqMeta({ params });
    expect(faqMeta.title).toContain("Sıkça Sorulan Sorular");
    const faqHtml = renderToStaticMarkup(await StoreFaqPage({ params }));
    expect(faqHtml).toContain("FAQPage");
    expect(faqHtml).toContain("Porselen takımları tek parça olarak mağazadan tamamlayabilir miyim?");

    m.from.mockImplementation((table: string) => {
      if (table === "stores")
        return createChain({
          data: { ...TAM_MAGAZA, corporate_bio: "", about_values: [], faq_items: [] },
          error: null,
        });
      return createChain({ data: [], error: null });
    });
    const bosAboutMeta = await generateAboutMeta({ params });
    expect(bosAboutMeta.robots).toEqual({ index: false, follow: true });
    const bosFaqMeta = await generateFaqMeta({ params });
    expect(bosFaqMeta.robots).toEqual({ index: false, follow: true });
  });

  it("üretici ve esnaf ortak dijital itibar sayfasını (/kesfet/yerel/marka/[markaSlug]) gerçek mağaza sayılarıyla üretir", async () => {
    m.from.mockImplementation((table: string) => {
      if (table === "stores") {
        return createChain({
          data: [
            {
              id: "s-1",
              slug: "kadikoy-porselen",
              name: "Kadıköy Porselen Evi",
              district_name: "Kadıköy",
              province_name: "İstanbul",
              is_demo: false,
            },
            {
              id: "s-2",
              slug: "umraniye-sofra",
              name: "Ümraniye Sofra",
              district_name: "Ümraniye",
              province_name: "İstanbul",
              is_demo: false,
            },
          ],
          error: null,
        });
      }
      return createChain({
        data: [
          {
            id: "p-1",
            store_id: "s-1",
            slug: "nehir-takim",
            name: "Nehir Yemek Takımı",
            brand: "Nehir",
            barcode: "8690123456789",
            metadata: TAM_URUN.metadata,
            source_type: "invoice",
            fatura_kanit: { ok: true },
          },
          {
            id: "p-2",
            store_id: "s-2",
            slug: "nehir-catal-kasik",
            name: "Nehir Çatal Kaşık Seti",
            brand: "Nehir",
            barcode: null,
            metadata: TAM_URUN.metadata,
            source_type: "invoice",
            fatura_kanit: { ok: true },
          },
        ],
        error: null,
      });
    });

    const markalar = await getAktifMarkaDijitalItibarOzetleri();
    expect(markalar).toHaveLength(1);
    expect(markalar[0]).toMatchObject({
      markaAdi: "Nehir",
      markaSlug: "nehir",
      ilSayisi: 1,
      ilceSayisi: 2,
      magazaSayisi: 2,
      urunSayisi: 2,
      gtinDogrulanmisUrunSayisi: 1,
      resmiKaynakAlanAdlari: ["nehir.com.tr"],
    });

    const tekMarka = await getMarkaDijitalItibarOzeti("nehir");
    expect(tekMarka?.magazaSayisi).toBe(2);

    const meta = await generateMarkaMeta({ params: Promise.resolve({ markaSlug: "nehir" }) });
    expect(meta.title).toContain("Nehir Satış Noktaları");

    const html = renderToStaticMarkup(
      await MarkaDijitalItibarPage({ params: Promise.resolve({ markaSlug: "nehir" }) }),
    );
    expect(html).toContain("2 doğrulanmış fiziksel esnaf mağazasında");
    expect(html).toContain("nehir.com.tr");
    expect(html).toContain("SEO · Arama Sıralaması");
    expect(html).toContain("AEO · Doğrudan Yanıt Kutuları");
    expect(html).toContain("GEO · Yapay Zekâ Kaynak Gösterimi");
    expect(html).toContain("AIO · Marka ve Üretici Hafızası");
    expect(html).toContain("SXO · Mağazada Sıcak Satış Deneyimi");

    await expect(
      MarkaDijitalItibarPage({ params: Promise.resolve({ markaSlug: "olmayan-marka" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("sitemap-yerel.xml tek mağaza ve tek ürünlü ince markaları dışlar, çoklu kapsamı ekler", async () => {
    m.from.mockImplementation((table: string) => {
      if (table === "stores") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                range: async (from: number) => ({
                  data:
                    from === 0
                      ? [
                          {
                            id: "s-1",
                            slug: "kadikoy-porselen",
                            name: "Kadıköy Porselen",
                            district_name: "Kadıköy",
                            is_demo: false,
                            updated_at: "2026-12-20T10:00:00.000Z",
                          },
                          {
                            id: "s-2",
                            slug: "umraniye-porselen",
                            name: "Ümraniye Porselen",
                            district_name: "Ümraniye",
                            is_demo: false,
                            updated_at: "2026-12-21T10:00:00.000Z",
                          },
                        ]
                      : [],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          in: () => ({
            eq: () => ({
              eq: () => ({
                range: async (from: number) => ({
                  data:
                    from === 0
                      ? [
                          {
                            id: "p-1",
                            store_id: "s-1",
                            slug: "nehir-1",
                            name: "Nehir 1",
                            brand: "Nehir",
                            source_type: "invoice",
                            fatura_kanit: { ok: true },
                            updated_at: "2026-12-22T10:00:00.000Z",
                          },
                          {
                            id: "p-2",
                            store_id: "s-2",
                            slug: "nehir-2",
                            name: "Nehir 2",
                            brand: "Nehir",
                            source_type: "invoice",
                            fatura_kanit: { ok: true },
                            updated_at: "2026-12-23T10:00:00.000Z",
                          },
                          {
                            id: "p-3",
                            store_id: "s-1",
                            slug: "tekil-1",
                            name: "Tekil 1",
                            brand: "TekilMarka",
                            source_type: "invoice",
                            fatura_kanit: { ok: true },
                            updated_at: "2026-12-23T10:00:00.000Z",
                          },
                        ]
                      : [],
                  error: null,
                }),
              }),
            }),
          }),
        }),
      };
    });

    const xml = await (await sitemapYerelGet()).text();
    expect(xml).toContain("/kesfet/yerel/marka/nehir");
    expect(xml).not.toContain("/kesfet/yerel/marka/tekilmarka");
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  adminFrom: vi.fn(),
  isSupabaseConfigured: vi.fn(() => true),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  executeRecaptcha: vi.fn(),
  hazirla: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: mocks.from,
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
  },
  isSupabaseConfigured: mocks.isSupabaseConfigured,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: mocks.adminFrom,
  }),
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => unknown) => loader,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}));

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.test",
  buildSiteUrl: (path = "/") => new URL(path, "https://vixrex.test/").toString(),
}));

vi.mock("@/components/recaptcha/RecaptchaProvider", () => ({
  useRecaptcha: () => ({
    executeRecaptcha: mocks.executeRecaptcha,
    hazirla: mocks.hazirla,
  }),
}));

import { buildPhysicalProductStructuredData } from "@/lib/productStructuredData";
import ProductDetailExperienceBase from "@/components/ProductDetailExperienceBase";
import {
  buildPublicFeedItems,
  renderAiProductCatalogJson,
  renderMerchantRssXml,
} from "@/lib/publicProductFeed";
import { urunSayfasiInceMi, urunSayfasiRobots } from "@/lib/sayfaKaliteKapisi";
import { generateMetadata as generateProductMetadata } from "@/app/v/[slug]/urun/[productSlug]/page";
import { GET as sitemapGet } from "@/app/sitemap.xml/route";
import { GET as sitemapYerelGet } from "@/app/sitemap-yerel.xml/route";
import { GET as llmsFullGet } from "@/app/llms-full.txt/route";
import {
  VITRIN_SEO_PRIZ_SEMASI,
  vitrinGoogleSeoPriziniCalistir,
} from "@/lib/vitrinSeoPriz";

type QueryResult = {
  data: unknown;
  error: null | { message: string };
};

function createSupabaseBuilder(result: QueryResult) {
  let sliceRange: [number, number] | null = null;
  const builder: Record<string, unknown> = {};
  builder.select = vi.fn(() => builder);
  builder.eq = vi.fn(() => builder);
  builder.neq = vi.fn(() => builder);
  builder.in = vi.fn(() => builder);
  builder.is = vi.fn(() => builder);
  builder.order = vi.fn(() => builder);
  builder.limit = vi.fn(() => builder);
  builder.range = vi.fn((from: number, to: number) => {
    sliceRange = [from, to];
    return builder;
  });
  builder.single = vi.fn(async () => result);
  builder.maybeSingle = vi.fn(async () => result);
  builder.then = (
    onFulfilled: (v: QueryResult) => unknown,
    onRejected?: (e: unknown) => unknown,
  ) => {
    const pagedData =
      sliceRange && Array.isArray(result.data)
        ? result.data.slice(sliceRange[0], sliceRange[1] + 1)
        : result.data;
    return Promise.resolve({ ...result, data: pagedData }).then(
      onFulfilled,
      onRejected,
    );
  };
  return builder;
}

describe("Paket 3 — 2026 Resmî Şema, Yerel Kanıt Farklılaştırma ve Kalite Kapısı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isSupabaseConfigured.mockReturnValue(true);
  });

  it("productStructuredData: manufacturer Organization + root URL, tekil Store @id, FiniteReturnWindow 14 gün ve EntryPoint ReserveAction üretir", () => {
    const data = buildPhysicalProductStructuredData({
      product: {
        id: "p-1",
        slug: "bosch-matkap",
        name: "Darbeli Matkap",
        brand: "Bosch",
        priceAmount: 2450,
        currency: "TRY",
        stockStatus: "in_stock",
        stockQuantity: 4,
        imageUrls: ["https://cdn.vixrex.test/bosch.jpg"],
        metadata: {
          schemaVersion: 2,
          itemKind: "physical",
          manufacturerSource: {
            url: "https://www.bosch-professional.com/tr/tr/products/gsb-13-re",
            verificationStatus: "Doğrulandı",
          },
        },
      },
      productUrl: "https://vixrex.test/v/kadikoy-nalbur/urun/bosch-matkap",
      storeName: "Kadıköy Nalbur",
      description: "Mühürdar Cad. No: 42 Kadıköy mağaza stoğu",
      images: ["https://cdn.vixrex.test/bosch.jpg"],
      storeLocation: {
        url: "https://vixrex.test/v/kadikoy-nalbur",
        address: "Mühürdar Cad. No: 42",
        locality: "Kadıköy",
        region: "İstanbul",
      },
    }) as Record<string, unknown>;

    expect(data.brand).toEqual({ "@type": "Brand", name: "Bosch" });
    expect(data.manufacturer).toEqual({
      "@type": "Organization",
      name: "Bosch",
      url: "https://www.bosch-professional.com",
      sameAs: ["https://www.bosch-professional.com"],
    });

    const offer = data.offers as Record<string, unknown>;
    expect(offer.seller).toEqual({
      "@id": "https://vixrex.test/v/kadikoy-nalbur#store",
    });
    expect(offer.availableAtOrFrom).toMatchObject({
      "@type": "Store",
      "@id": "https://vixrex.test/v/kadikoy-nalbur#store",
      name: "Kadıköy Nalbur",
    });
    expect(offer.hasMerchantReturnPolicy).toEqual({
      "@type": "MerchantReturnPolicy",
      applicableCountry: "TR",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 14,
      returnMethod: "https://schema.org/ReturnInStore",
    });
    expect(offer.potentialAction).toEqual({
      "@type": "ReserveAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: "https://vixrex.test/v/kadikoy-nalbur/urun/bosch-matkap",
        actionPlatform: [
          "http://schema.org/DesktopWebPlatform",
          "http://schema.org/MobileWebPlatform",
        ],
      },
    });
  });

  it("negatif (Kural 32): toptancı unvanı veya VKN/IBAN içeren brand/kaynak JSON-LD manufacturer alanına sızmaz", () => {
    const data = buildPhysicalProductStructuredData({
      product: {
        id: "p-secret",
        slug: "ornek",
        name: "Çelik Termos",
        brand: "Toptancı A.Ş. VKN 1234567890",
        priceAmount: 450,
        currency: "TRY",
        stockQuantity: 2,
        imageUrls: ["https://cdn.vixrex.test/termos.jpg"],
        metadata: {
          itemKind: "physical",
          manufacturerSource: {
            url: "https://example.com/urun?vkn=1234567890",
          },
        },
      },
      productUrl: "https://vixrex.test/v/magaza/urun/ornek",
      storeName: "Mağaza",
      description: "Termos",
      images: ["https://cdn.vixrex.test/termos.jpg"],
    }) as Record<string, unknown>;

    expect(data.brand).toBeUndefined();
    expect(data.manufacturer).toBeUndefined();
  });

  it("ProductDetailExperienceBase içine bağlı ManufacturerProductSource Kural 32 temizlikli üretici kaynağını gösterir ve kirli/hizmet URL'lerini gizler", () => {
    const html = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: {
          id: "p-1",
          slug: "keten-elbise",
          name: "Keten Elbise",
          brand: "Mavi",
          priceAmount: 990,
          stockQuantity: 3,
          imageUrls: ["https://cdn.vixrex.test/elbise.jpg"],
          metadata: {
            schemaVersion: 2,
            itemKind: "physical",
            manufacturerSource: {
              url: "https://www.mavi.com/keten-elbise/p/123",
              verificationStatus: "Doğrulandı",
            },
          },
        },
        images: ["https://cdn.vixrex.test/elbise.jpg"],
        storeName: "Moda Butik",
        storeSlug: "moda-butik",
        storeUrl: "/v/moda-butik",
        productSlug: "keten-elbise",
        detailFacts: [],
      }),
    );

    expect(html).toContain("Resmî üretici sayfası (mavi.com)");
    expect(html).toContain("Üretici ürün kaynağı →");
    expect(html).toContain('href="https://www.mavi.com/keten-elbise/p/123"');
    expect(html).not.toContain("Doğrulandı");

    const kirliHtml = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: {
          id: "p-2",
          slug: "kirli",
          name: "Kirli Kaynak",
          priceAmount: 500,
          stockQuantity: 1,
          imageUrls: ["https://cdn.vixrex.test/k.jpg"],
          metadata: {
            itemKind: "physical",
            manufacturerSource: {
              url: "https://example.com/urun?iban=TR330006100519786457841326",
            },
          },
        },
        images: ["https://cdn.vixrex.test/k.jpg"],
        storeName: "Moda Butik",
        storeSlug: "moda-butik",
        storeUrl: "/v/moda-butik",
        productSlug: "kirli",
        detailFacts: [],
      }),
    );

    expect(kirliHtml).not.toContain("Üretici ürün kaynağı");
    expect(kirliHtml).not.toContain("TR330006100519786457841326");
  });

  it("publicProductFeed: placeId ve google_store_code alanlarını taşır, stoksuz üründe reserve/same day uydurmaz", () => {
    const items = buildPublicFeedItems(
      [
        {
          id: "aabbccdd-1111-4222-8333-444455556666",
          slug: "kadikoy-nalbur",
          name: "Kadıköy Nalbur",
          province_name: "İstanbul",
          district_name: "Kadıköy",
          neighborhood_name: "Caferağa",
          address: "Mühürdar Cad. No: 42",
          google_business_link:
            "https://www.google.com/maps/search/?api=1&query=Kadikoy&query_place_id=ChIJ_abc12345",
          google_store_code: "VIXREX-AABBCCDD",
          is_demo: false,
        },
      ],
      [
        {
          id: "p-in",
          store_id: "aabbccdd-1111-4222-8333-444455556666",
          slug: "matkap",
          name: "Bosch Matkap",
          brand: "Bosch",
          barcode: null,
          price_amount: 1500,
          currency: "TRY",
          stock_status: "in_stock",
          stock_quantity: 2,
          image_urls: ["https://cdn.vixrex.test/m.jpg"],
          variants: [],
          metadata: {},
          description: "Matkap",
          is_active: true,
          is_visible: true,
        },
        {
          id: "p-out",
          store_id: "aabbccdd-1111-4222-8333-444455556666",
          slug: "testere",
          name: "Makita Testere",
          brand: "Makita",
          barcode: null,
          price_amount: 2500,
          currency: "TRY",
          stock_status: "out_of_stock",
          stock_quantity: 0,
          image_urls: ["https://cdn.vixrex.test/t.jpg"],
          variants: [],
          metadata: {},
          description: "Testere",
          is_active: true,
          is_visible: true,
        },
      ],
    );

    const inStock = items.find((i) => i.id === "p-in")!;
    const outStock = items.find((i) => i.id === "p-out")!;
    expect(inStock.placeId).toBe("ChIJ_abc12345");
    expect(inStock.storeCode).toBe("VIXREX-AABBCCDD");
    expect(inStock.pickupMethod).toBe("reserve");
    expect(inStock.pickupSla).toBe("same day");

    expect(outStock.placeId).toBe("ChIJ_abc12345");
    expect(outStock.pickupMethod).toBe("not supported");
    expect(outStock.pickupSla).toBeNull();

    const json = renderAiProductCatalogJson(items);
    expect(json.items[0].store_place_id).toBe("ChIJ_abc12345");

    const xmlOutOnly = renderMerchantRssXml([outStock]);
    expect(xmlOutOnly).toContain("<g:pickup_method>not supported</g:pickup_method>");
    expect(xmlOutOnly).not.toContain("<g:pickup_sla>");
  });

  it("sayfaKaliteKapisi ve generateMetadata: 0 görselli veya yerel adresi boş üründe noindex, follow döner", async () => {
    expect(
      urunSayfasiInceMi({
        imageUrls: [],
        storeAddress: "Moda Cad. No: 1",
        storeDistrictName: "Kadıköy",
        isDemo: false,
      }),
    ).toBe(true);
    expect(
      urunSayfasiInceMi({
        imageUrls: ["https://cdn.vixrex.test/p.jpg"],
        storeAddress: "",
        storeDistrictName: "",
        storeNeighborhoodName: "",
        storeProvinceName: "İstanbul",
        isDemo: false,
      }),
    ).toBe(true);
    expect(
      urunSayfasiRobots({
        imageUrls: ["https://cdn.vixrex.test/p.jpg"],
        storeAddress: "Moda Cad. No: 1",
        storeDistrictName: "Kadıköy",
        isDemo: false,
      }),
    ).toEqual({ index: true, follow: true });

    mocks.from.mockImplementation((table: string) => {
      if (table === "stores") {
        return createSupabaseBuilder({
          data: {
            id: "s-1",
            slug: "ornek-magaza",
            name: "Örnek Mağaza",
            address: null,
            district_name: null,
            neighborhood_name: null,
            province_name: null,
            is_published: true,
            is_demo: false,
          },
          error: null,
        });
      }
      if (table === "products") {
        return createSupabaseBuilder({
          data: {
            id: "p-1",
            name: "Gömlek",
            slug: "gomlek",
            description: "Keten gömlek",
            price_text: "500 TL",
            price_amount: 500,
            currency: "TRY",
            stock_status: "in_stock",
            stock_quantity: 2,
            brand: "Mavi",
            barcode: null,
            metadata: {},
            variants: [],
            seo_title: null,
            seo_description: null,
            image_urls: [],
            category_id: null,
            is_visible: true,
            is_active: true,
            source_type: "manual",
          },
          error: null,
        });
      }
      return createSupabaseBuilder({ data: null, error: null });
    });

    const meta = await generateProductMetadata({
      params: Promise.resolve({ slug: "ornek-magaza", productSlug: "gomlek" }),
    });
    expect(meta.robots).toEqual({ index: false, follow: true });
  });

  it("vitrinSeoPriz: komşu mağazaların aynı marka/ürün SEO başlık-açıklamalarını TEKRAR YASAĞI bağlamına ekler ve FAQPage zengin sonuç garantisi yasaklanır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    expect(
      VITRIN_SEO_PRIZ_SEMASI.properties.faq_items.items.properties.answer.description,
    ).toContain("FAQPage zengin sonuç garantisi");

    const store = {
      id: "store-1",
      slug: "kadikoy-nalbur",
      name: "Kadıköy Nalbur",
      shelf_image_url: "https://cdn.vixrex.test/raf.jpg",
      whatsapp: "905551112233",
      province_name: "İstanbul",
      district_name: "Kadıköy",
      neighborhood_name: "Caferağa",
      address: "Mühürdar Cad. No: 42",
      kategori: "Yapı Market",
      business_type: "Hırdavat",
      working_hours: "09:00 - 20:00",
      description: null,
      corporate_bio: null,
      about_kicker: null,
      about_title: null,
      hero_badge: null,
      faq_items: [],
      is_published: true,
      is_demo: false,
      version: 1,
      premium_expires_at: null,
    };

    const neighborStore = {
      id: "store-2",
      slug: "moda-hirdavat",
    };

    const ownProducts = [
      {
        id: "prod-1",
        store_id: "store-1",
        slug: "bosch-gsb-13",
        name: "Bosch GSB 13 RE Matkap",
        brand: "Bosch",
        description: "Darbeli matkap",
        price_text: "2450 TL",
        currency: "TRY",
        image_urls: ["https://cdn.vixrex.test/m.jpg"],
        seo_title: null,
        seo_description: null,
        source_type: "invoice",
        fatura_kanit: null,
        variants: [],
        stock_quantity: 4,
        stock_status: "in_stock",
      },
    ];

    const neighborProducts = [
      {
        name: "Bosch GSB 16 RE Matkap",
        brand: "Bosch",
        seo_title: "Bosch GSB 16 RE Matkap | Moda Hırdavat Kadıköy",
        seo_description:
          "Bosch GSB 16 RE Matkap Moda Cad. No: 7 mağazamızda yerinde incelenebilir ve WhatsApp ile teyit edilebilir.",
      },
      {
        name: "Bosch Jenerik",
        brand: "Bosch",
        seo_title: "SEO Basligi",
        seo_description: "SEO Aciklamasi",
      },
    ];

    let storeCallCount = 0;
    let productCallCount = 0;
    mocks.adminFrom.mockImplementation((table: string) => {
      if (table === "stores") {
        storeCallCount += 1;
        if (storeCallCount === 1) {
          return createSupabaseBuilder({ data: store, error: null });
        }
        return createSupabaseBuilder({ data: [neighborStore], error: null });
      }
      if (table === "products") {
        productCallCount += 1;
        if (productCallCount <= 3) {
          return createSupabaseBuilder({ data: ownProducts, error: null });
        }
        return createSupabaseBuilder({ data: neighborProducts, error: null });
      }
      if (table === "store_articles") {
        return createSupabaseBuilder({ data: [], error: null });
      }
      return createSupabaseBuilder({ data: null, error: null });
    });

    const payloads: Array<Record<string, unknown>> = [];
    const fetcher: typeof fetch = vi.fn(async (input, init) => {
      const method = (
        input instanceof Request ? input.method : (init?.method ?? "GET")
      ).toUpperCase();
      if (method === "POST") {
        const raw =
          input instanceof Request
            ? await input.clone().text()
            : String(init?.body ?? "{}");
        payloads.push(JSON.parse(raw) as Record<string, unknown>);
        return new Response(
          JSON.stringify({
            id: "int-komsu-1",
            status: "completed",
            outputs: [{ type: "text", text: "{}" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;

    await vitrinGoogleSeoPriziniCalistir(
      { from: mocks.adminFrom } as never,
      "store-1",
      { fetcher, beklemeMs: 0 },
    );

    const requestBody = JSON.stringify(payloads[0] ?? {});
    expect(requestBody).toContain(
      "İLÇEDEKİ KOMŞU ÜRÜN SEO BAŞLIK VE AÇIKLAMALARI — TEKRAR YASAĞI",
    );
    expect(requestBody).toContain(
      "Bosch GSB 16 RE Matkap | Moda Hırdavat Kadıköy",
    );
    expect(requestBody).not.toContain("SEO Basligi");
    expect(requestBody).toContain("FAQPage zengin sonucu garantisi");
  });

  it("sitemap.xml: gerçek updated_at kullanır, null tarihte sahte 2026-09-15 basmaz ve testStoreFilter ile test mağazasını dışlar", async () => {
    mocks.from.mockImplementation((table: string) => {
      if (table === "stores") {
        return createSupabaseBuilder({
          data: [
            {
              id: "s-1",
              slug: "gercek-magaza",
              name: "Gerçek Mağaza",
              updated_at: "2026-12-21T15:00:00.000Z",
              is_demo: false,
            },
            {
              id: "s-2",
              slug: "tarihsiz-magaza",
              name: "Tarihsiz Mağaza",
              updated_at: null,
              is_demo: false,
            },
            {
              id: "s-test",
              slug: "test-magaza",
              name: "Test Mağaza",
              updated_at: "2026-12-22T15:00:00.000Z",
              is_demo: false,
            },
          ],
          error: null,
        });
      }
      if (table === "products") {
        return createSupabaseBuilder({
          data: [
            {
              store_id: "s-1",
              slug: "guncel-urun",
              name: "Güncel Ürün",
              image_urls: ["https://cdn.vixrex.test/g.jpg"],
              source_type: "manual",
              updated_at: "2026-12-23T12:00:00.000Z",
            },
            {
              store_id: "s-2",
              slug: "tarihsiz-urun",
              name: "Tarihsiz Ürün",
              image_urls: ["https://cdn.vixrex.test/t.jpg"],
              source_type: "manual",
              updated_at: null,
            },
          ],
          error: null,
        });
      }
      return createSupabaseBuilder({ data: [], error: null });
    });

    const xml = await (
      await sitemapGet(new Request("https://vixrex.test/sitemap.xml"))
    ).text();

    const homeBlock = xml.split("<loc>https://vixrex.test/</loc>")[1].split("</url>")[0];
    expect(homeBlock).toContain("<lastmod>2026-12-23T12:00:00.000Z</lastmod>");
    expect(homeBlock).not.toContain("2026-09-15");

    const tarihsizStoreBlock = xml
      .split("<loc>https://vixrex.test/v/tarihsiz-magaza</loc>")[1]
      .split("</url>")[0];
    expect(tarihsizStoreBlock).not.toContain("<lastmod>");

    expect(xml).not.toContain("test-magaza");
  });

  it("sitemap-yerel.xml: temiz namespace ve doğrulanmış https ürün görselleri üretir, güvensiz/kanitsiz görseli dışlar", async () => {
    mocks.from.mockImplementation((table: string) => {
      if (table === "stores") {
        return createSupabaseBuilder({
          data: [
            {
              id: "s-1",
              slug: "kadikoy-nalbur",
              name: "Kadıköy Nalbur",
              district_name: "Kadıköy",
              is_demo: false,
              updated_at: "2026-12-20T10:00:00.000Z",
            },
          ],
          error: null,
        });
      }
      if (table === "products") {
        return createSupabaseBuilder({
          data: [
            {
              id: "p-1",
              store_id: "s-1",
              slug: "bosch-matkap",
              name: "Bosch Matkap",
              brand: "Bosch",
              image_urls: [
                "https://cdn.vixrex.test/bosch-1.jpg",
                "http://insecure.test/bad.jpg",
                "javascript:alert(1)",
              ],
              source_type: "invoice",
              fatura_kanit: { ok: true },
              updated_at: "2026-12-21T10:00:00.000Z",
            },
            {
              id: "p-2",
              store_id: "s-1",
              slug: "kanitsiz-marka",
              name: "Sahte Marka Ürün",
              brand: "SahteMarka",
              image_urls: ["https://cdn.vixrex.test/sahte.jpg"],
              source_type: "manual",
              fatura_kanit: null,
              updated_at: "2026-12-21T10:00:00.000Z",
            },
          ],
          error: null,
        });
      }
      return createSupabaseBuilder({ data: [], error: null });
    });

    const xml = await (await sitemapYerelGet()).text();

    expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    expect(xml).toContain("<image:loc>https://cdn.vixrex.test/bosch-1.jpg</image:loc>");
    expect(xml).not.toContain("insecure.test");
    expect(xml).not.toContain("javascript:");
    expect(xml).not.toContain("sahtemarka");
    expect(xml).not.toContain("sahte.jpg");
  });

  it("llms-full.txt: fatura-kanıtlı marka kapısını uygular ve stoksuz/belirsiz stokta uydurma Stokta yazmaz", async () => {
    mocks.adminFrom.mockImplementation((table: string) => {
      if (table === "stores") {
        return createSupabaseBuilder({
          data: [
            {
              id: "s-1",
              slug: "kadikoy-nalbur",
              name: "Kadıköy Nalbur",
              description: "Hırdavat mağazası",
              kategori: "Yapı Market",
              business_type: "Hırdavat",
              province_name: "İstanbul",
              district_name: "Kadıköy",
              neighborhood_name: "Caferağa",
              address: "Mühürdar Cad. No: 42",
              is_demo: false,
              updated_at: "2026-12-20T10:00:00.000Z",
            },
          ],
          error: null,
        });
      }
      if (table === "products") {
        return createSupabaseBuilder({
          data: [
            {
              id: "p-1",
              store_id: "s-1",
              slug: "bosch-matkap",
              name: "Bosch Matkap",
              brand: "Bosch",
              price_amount: 2450,
              currency: "TRY",
              stock_status: null,
              stock_quantity: null,
              image_urls: ["https://cdn.vixrex.test/bosch.jpg"],
              variants: [],
              category_id: null,
              source_type: "invoice",
              fatura_kanit: { ok: true },
              updated_at: "2026-12-21T10:00:00.000Z",
              is_active: true,
              is_visible: true,
            },
            {
              id: "p-2",
              store_id: "s-1",
              slug: "kanitsiz-urun",
              name: "Kanıtsız Ürün",
              brand: "KanitsizMarka",
              price_amount: 100,
              currency: "TRY",
              stock_status: "in_stock",
              stock_quantity: 5,
              image_urls: ["https://cdn.vixrex.test/kanitsiz.jpg"],
              variants: [],
              category_id: null,
              source_type: "manual",
              fatura_kanit: null,
              updated_at: "2026-12-20T10:00:00.000Z",
              is_active: true,
              is_visible: true,
            },
          ],
          error: null,
        });
      }
      return createSupabaseBuilder({ data: [], error: null });
    });

    const body = await (await llmsFullGet()).text();

    expect(body).toContain("https://vixrex.test/kesfet/yerel/kadikoy/bosch");
    expect(body).not.toContain("/kesfet/yerel/kadikoy/kanitsizmarka");
    expect(body).not.toContain("Başlıca markalar: Bosch, KanitsizMarka");

    const boschLine = body
      .split("\n")
      .find((line) => line.includes("Bosch Matkap")) ?? "";
    expect(boschLine).toContain("Mağazadan stok teyidi alın");
    expect(boschLine).not.toContain("Stokta / rafta ayırtılabilir");
  });
});

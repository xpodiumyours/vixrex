import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  adminFrom: vi.fn(),
  isSupabaseConfigured: vi.fn(() => true),
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  unstableCache: vi.fn((fn: () => unknown, _keys?: unknown, _opts?: unknown) => fn),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  sahipDogrula: vi.fn<() => Promise<{ ok: boolean; error?: string }>>(
    async () => ({ ok: true }),
  ),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: mocks.from,
  },
  isSupabaseConfigured: mocks.isSupabaseConfigured,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: mocks.adminFrom,
  }),
}));

vi.mock("@/lib/ownerGuard", () => ({
  sahipDogrula: mocks.sahipDogrula,
}));

vi.mock("next/cache", () => ({
  revalidateTag: mocks.revalidateTag,
  revalidatePath: mocks.revalidatePath,
  unstable_cache: (
    loader: () => unknown,
    keys?: unknown,
    opts?: unknown,
  ) => {
    mocks.unstableCache(loader, keys, opts);
    return loader;
  },
}));

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => undefined })),
}));

vi.mock("@/lib/assistantConversationServer", () => ({
  loadAssistantMessagesForStore: vi.fn(async () => ({
    conversationId: null,
    messages: [],
  })),
  loadOwnerFlowStateForStore: vi.fn(async () => null),
}));

vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: vi.fn(async () => false),
}));

vi.mock("@/app/v/[slug]/ProductCatalog", () => ({
  default: () => null,
}));

vi.mock("@/app/v/[slug]/VitrinProfileView", () => ({
  default: () => null,
}));

vi.mock("@/app/v/[slug]/components/VixrexAvatar", () => ({
  VixrexAvatar: () => null,
}));

vi.mock("@/components/ProductDetailExperience", () => ({
  default: () => null,
}));

vi.mock("@/components/VitrinCartDock", () => ({
  default: () => null,
}));

vi.mock("next/link", () => ({
  default: (props: { href: string; children?: unknown; className?: string }) =>
    createElement(
      "a",
      { href: props.href, className: props.className },
      props.children as never,
    ),
}));

vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string; className?: string }) =>
    createElement("img", {
      src: props.src,
      alt: props.alt,
      className: props.className,
    }),
}));

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.test",
  buildSiteUrl: (path = "/") => new URL(path, "https://vixrex.test/").toString(),
}));

import { GET as llmsFullGet } from "@/app/llms-full.txt/route";
import { GET as llmsGet } from "@/app/llms.txt/route";
import { GET as robotsGet } from "@/app/robots.txt/route";
import { GET as sitemapGet } from "@/app/sitemap.xml/route";
import { GET as sitemapYerelGet } from "@/app/sitemap-yerel.xml/route";
import {
  PATCH as articlesPatch,
  DELETE as articlesDelete,
} from "@/app/api/articles/route";
import { vitrinOnbelleginiYenile } from "@/lib/vitrinYayinDogrula";
import YerelMarkaPage, {
  generateMetadata as yerelMarkaMetadata,
  revalidate as yerelMarkaRevalidate,
} from "@/app/(site)/kesfet/yerel/[ilceSlug]/[markaSlug]/page";
import BlogIndexPage from "@/app/v/[slug]/yazilar/page";
import ArticleDetailPage from "@/app/v/[slug]/yazilar/[articleSlug]/page";
import { generateMetadata as vitrinMetadata } from "@/app/v/[slug]/page";

type QueryResult = {
  data: unknown;
  error: { message: string } | null;
};

function createSelectTracker() {
  const selects: Array<{ table: string; columns: string }> = [];

  function register(
    handlers: Record<
      string,
      (cols: string, range?: { from: number; to: number }) => QueryResult
    >,
  ) {
    const makeBuilder = (table: string) => ({
      select: (columns: string) => {
        selects.push({ table, columns });
        let rangeArg: { from: number; to: number } | undefined;
        const resolveResult = () =>
          handlers[table]
            ? handlers[table](columns, rangeArg)
            : { data: [], error: null };
        const builder: Record<string, unknown> = {
          eq: () => builder,
          in: () => builder,
          order: () => builder,
          limit: () => builder,
          range: (from: number, to: number) => {
            rangeArg = { from, to };
            return builder;
          },
          maybeSingle: async () => resolveResult(),
          single: async () => resolveResult(),
          then: (
            onFulfilled: (val: QueryResult) => unknown,
            onRejected?: (err: unknown) => unknown,
          ) => Promise.resolve(resolveResult()).then(onFulfilled, onRejected),
        };
        return builder;
      },
    });

    mocks.from.mockImplementation((table: string) => makeBuilder(table));
    mocks.adminFrom.mockImplementation((table: string) => makeBuilder(table));
  }

  return { selects, register };
}

describe("GEO ve SEO Paket 3 & 4 sözleşmesi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isSupabaseConfigured.mockReturnValue(true);
    mocks.sahipDogrula.mockResolvedValue({ ok: true });
  });

  describe("GET /llms-full.txt", () => {
    it("demo ve test vitrinleri dışlar, Kural 32 hassas verilerini temizler ve dar sütun seçer", async () => {
      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({
          data: [
            {
              id: "store-real",
              slug: "kadikoy-yapi-market",
              name: "Kadıköy Yapı Market 1234567890 gizli@ornek.com",
              description: "El aletleri ve hırdavat TR120006200000000012345678 alış fiyatı: 450 TL destek@magaza.com",
              kategori: "Yapı Market",
              business_type: "hardware",
              province_name: "İstanbul",
              district_name: "Kadıköy",
              neighborhood_name: "Moda",
              address: "Bahariye Cad. No: 12",
              is_demo: false,
              updated_at: "2026-12-10T10:00:00.000Z",
            },
            {
              id: "store-demo",
              slug: "ornek-vitrin-demo",
              name: "Örnek Demo Mağaza",
              description: "Demo vitrin açıklaması",
              kategori: "Elektronik",
              business_type: "electronics",
              province_name: "İstanbul",
              district_name: "Beşiktaş",
              neighborhood_name: "Sinanpaşa",
              address: "Demo Cad. No: 1",
              is_demo: true,
              updated_at: "2026-12-10T10:00:00.000Z",
            },
            {
              id: "store-test",
              slug: "test-magaza-1",
              name: "Test Mağazası",
              description: "Test vitrin",
              kategori: "Genel",
              business_type: "retail",
              province_name: "Ankara",
              district_name: "Çankaya",
              neighborhood_name: null,
              address: "Test Sokak",
              is_demo: false,
              updated_at: "2026-12-10T10:00:00.000Z",
            },
          ],
          error: null,
        }),
        products: () => ({
          data: [
            {
              id: "p1",
              store_id: "store-real",
              slug: "bosch-matkap",
              name: "Bosch Darbeli Matkap 1234567890 info@ornek.com",
              brand: "Bosch",
              source_type: "invoice",
              fatura_kanit: { var: true },
            },
          ],
          error: null,
        }),
      });

      const response = await llmsFullGet();
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
      expect(response.headers.get("cache-control")).toContain("s-maxage=3600");
      expect(tracker.selects.every((s) => !s.columns.includes("*"))).toBe(true);
      const productSelectCols =
        tracker.selects.find((s) => s.table === "products")?.columns ?? "";
      expect(productSelectCols).not.toContain("unit_price");
      expect(productSelectCols).not.toContain("alis_fiyati");
      expect(productSelectCols).not.toContain("fatura_no");
      expect(productSelectCols).not.toContain("ettn");
      expect(body).toContain("https://vixrex.test/v/kadikoy-yapi-market");
      expect(body).toContain("https://vixrex.test/kesfet/yerel/kadikoy/bosch");
      expect(body).not.toContain("ornek-vitrin-demo");
      expect(body).not.toContain("test-magaza-1");
      expect(body).not.toContain("1234567890");
      expect(body).not.toContain("TR120006200000000012345678");
      expect(body).not.toContain("450 TL");
      expect(body).not.toContain("gizli@ornek.com");
      expect(body).not.toContain("destek@magaza.com");
      expect(body).not.toContain("info@ornek.com");
      expect(body).not.toContain("/uretici-pilot");
    });

    it("1000 üründen fazla kayıt geldiğinde .range ile tüm sayfaları okuyup toplar", async () => {
      const tracker = createSelectTracker();
      const tumUrunler = Array.from({ length: 1005 }, (_, i) => ({
        id: `p-${i}`,
        store_id: "store-many",
        slug: `urun-${i}`,
        name: `Bosch Model ${i}`,
        brand: "Bosch",
        source_type: "invoice",
        fatura_kanit: { ok: true },
      }));
      tracker.register({
        stores: () => ({
          data: [
            {
              id: "store-many",
              slug: "kadikoy-depo",
              name: "Kadıköy Depo",
              description: "Geniş stok",
              kategori: "Yapı Market",
              business_type: "hardware",
              province_name: "İstanbul",
              district_name: "Kadıköy",
              neighborhood_name: "Moda",
              address: "Moda Cad. No: 3",
              is_demo: false,
              updated_at: "2026-12-10T10:00:00.000Z",
            },
          ],
          error: null,
        }),
        products: (_cols, range) => {
          const from = range?.from ?? 0;
          const to = range?.to ?? 999;
          return {
            data: tumUrunler.slice(from, to + 1),
            error: null,
          };
        },
      });

      const response = await llmsFullGet();
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain("Aktif ürün: 1005");
      expect(body).toContain("1005 aktif ürün");
    });

    it("stok durumu ve adedi bilinmeyen üründe abartılı vaat yerine dürüst WhatsApp teyidi yazar", async () => {
      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({
          data: [
            {
              id: "store-x",
              slug: "kadikoy-yapi-market",
              name: "Kadıköy Yapı Market",
              description: "Hırdavat",
              kategori: "Yapı Market",
              business_type: "hardware",
              province_name: "İstanbul",
              district_name: "Kadıköy",
              neighborhood_name: "Moda",
              address: "Bahariye Cad. No: 12",
              is_demo: false,
              updated_at: "2026-12-10T10:00:00.000Z",
            },
          ],
          error: null,
        }),
        products: () => ({
          data: [
            {
              id: "p-bilinmez",
              store_id: "store-x",
              slug: "bilinmez-stok",
              name: "Bilinmez Stok",
              brand: "Bosch",
              price_amount: 100,
              currency: "TRY",
              stock_status: null,
              stock_quantity: null,
              image_urls: ["https://cdn.vixrex.test/urunler/bilinmez.jpg"],
              variants: [],
              category_id: null,
              updated_at: "2026-12-10T10:00:00.000Z",
            },
          ],
          error: null,
        }),
      });

      const body = await (await llmsFullGet()).text();

      expect(body).toContain("Mağaza stoğu için WhatsApp teyidi");
      expect(body).not.toContain("Stokta / rafta ayırtılabilir");
    });

    it("veritabanı hatasında önbelleği zehirlemeden 503 ve Retry-After: 300 döner", async () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({
          data: null,
          error: { message: "db connection failed" },
        }),
      });

      const response = await llmsFullGet();
      expect(response.status).toBe(503);
      expect(response.headers.get("retry-after")).toBe("300");
      expect(response.headers.get("cache-control")).toBe("no-store");
      errorSpy.mockRestore();
    });

    it("Supabase yapılandırılmamışsa sorgu atmadan statik özet ve no-store döner", async () => {
      mocks.isSupabaseConfigured.mockReturnValue(false);

      const response = await llmsFullGet();
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(body).toContain("Vixrex");
      expect(body).not.toContain("/uretici-pilot");
      expect(mocks.from).not.toHaveBeenCalled();
    });

    it("bireysel ürün satırını fiyat, stok, konum, ürün linki ve görselle üretir; 0 görselli, gizli ve alış fiyatı verisini dışlar", async () => {
      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({
          data: [
            {
              id: "store-katalog",
              slug: "kadikoy-yapi-market",
              name: "Kadıköy Yapı Market",
              description: "Hırdavat",
              kategori: "Yapı Market",
              business_type: "hardware",
              province_name: "İstanbul",
              district_name: "Kadıköy",
              neighborhood_name: "Moda",
              address: "Bahariye Cad. No: 12",
              is_demo: false,
              updated_at: "2026-12-10T10:00:00.000Z",
            },
          ],
          error: null,
        }),
        product_categories: () => ({
          data: [{ id: "cat-1", name: "Elektrikli Aletler" }],
          error: null,
        }),
        products: () => ({
          data: [
            {
              id: "p-gorselli",
              store_id: "store-katalog",
              slug: "bosch-matkap",
              name: "Bosch Darbeli Matkap",
              brand: "Bosch",
              price_amount: 3499,
              currency: "TRY",
              stock_status: "in_stock",
              stock_quantity: 4,
              image_urls: ["https://cdn.vixrex.test/urunler/bosch-matkap.jpg"],
              variants: [{ options: { size: "18V" } }],
              category_id: "cat-1",
              updated_at: "2026-12-10T10:00:00.000Z",
              source_type: "invoice",
              fatura_kanit: { var: true },
            },
            {
              id: "p-gorselsiz",
              store_id: "store-katalog",
              slug: "gorselsiz-urun",
              name: "Görselsiz Ürün",
              brand: "Bosch",
              price_amount: 199,
              currency: "TRY",
              stock_status: "in_stock",
              stock_quantity: 2,
              image_urls: [],
              variants: [],
              category_id: "cat-1",
              updated_at: "2026-12-10T09:00:00.000Z",
            },
            {
              id: "p-gizli-fiyat",
              store_id: "store-katalog",
              slug: "fiyatsiz-urun",
              name: "Fiyatsız Ürün",
              brand: "Bosch",
              price_amount: 0,
              currency: "TRY",
              stock_status: "in_stock",
              stock_quantity: 2,
              image_urls: ["https://cdn.vixrex.test/urunler/fiyatsiz.jpg"],
              variants: [],
              category_id: "cat-1",
              updated_at: "2026-12-10T08:00:00.000Z",
            },
            {
              id: "p-alis-sizinti",
              store_id: "store-katalog",
              slug: "alis-sizinti-kontrol",
              name: "Sızdırmaz Ürün",
              brand: "Bosch",
              price_amount: 299,
              currency: "TRY",
              stock_status: "in_stock",
              stock_quantity: 1,
              image_urls: ["https://cdn.vixrex.test/urunler/sizdirmaz.jpg"],
              variants: [],
              category_id: "cat-1",
              updated_at: "2026-12-10T07:00:00.000Z",
              unit_price: 120,
              alis_fiyati: 120,
            },
            {
              id: "p-gizli",
              store_id: "store-katalog",
              slug: "gizli-urun",
              name: "Gizli Ürün",
              brand: "Bosch",
              price_amount: 499,
              currency: "TRY",
              stock_status: "in_stock",
              stock_quantity: 3,
              image_urls: ["https://cdn.vixrex.test/urunler/gizli.jpg"],
              variants: [],
              category_id: "cat-1",
              updated_at: "2026-12-10T06:00:00.000Z",
              is_visible: false,
              is_active: true,
            },
            {
              id: "p-kanitsiz",
              store_id: "store-katalog",
              slug: "kanitsiz-urun",
              name: "Kanıtsız Ürün",
              brand: "KanitsizMarka",
              price_amount: 99,
              currency: "TRY",
              stock_status: "in_stock",
              stock_quantity: 1,
              image_urls: ["https://cdn.vixrex.test/urunler/kanitsiz.jpg"],
              variants: [],
              category_id: "cat-1",
              updated_at: "2026-12-10T05:00:00.000Z",
              source_type: "manual",
              fatura_kanit: null,
            },
          ],
          error: null,
        }),
      });

      const response = await llmsFullGet();
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain("Bosch Darbeli Matkap");
      expect(body).toContain("3499 TL");
      expect(body).toContain("Stokta / rafta ayırtılabilir");
      expect(body).toContain("https://vixrex.test/kesfet/yerel/kadikoy/bosch");
      expect(body).not.toContain("https://vixrex.test/kesfet/yerel/kadikoy/kanitsizmarka");
      expect(body).toContain("Kadıköy / İstanbul");
      expect(body).toContain("Bahariye Cad. No: 12");
      expect(body).toContain("https://vixrex.test/v/kadikoy-yapi-market/urun/bosch-matkap");
      expect(body).toContain("https://cdn.vixrex.test/urunler/bosch-matkap.jpg");
      expect(body).toContain("18V");
      expect(body).toContain("Elektrikli Aletler");

      expect(body).not.toContain("Görselsiz Ürün");
      expect(body).not.toContain("gorselsiz-urun");
      expect(body).not.toContain("Fiyatsız Ürün");
      expect(body).not.toContain("fiyatsiz-urun");
      expect(body).not.toContain("Gizli Ürün");
      expect(body).not.toContain("gizli-urun");
      expect(body).not.toContain("unit_price");
      expect(body).not.toContain("alis_fiyati");
      expect(body).not.toContain("120 TL");

      const productSelectCols =
        tracker.selects.find((s) => s.table === "products")?.columns ?? "";
      expect(productSelectCols).toContain("price_amount");
      expect(productSelectCols).not.toContain("unit_price");
      expect(productSelectCols).not.toContain("alis_fiyati");
    });
  });

  describe("GET /llms.txt", () => {
    it("yardım ve kurumsal blog rehber başlıklarını kaynak dizininde sunar", async () => {
      const response = await llmsGet();
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
      expect(response.headers.get("cache-control")).toContain("s-maxage=3600");
      expect(body).toContain("https://vixrex.test/yardim");
      expect(body).toContain("https://vixrex.test/blog");
      expect(body).toContain("https://vixrex.test/llms-full.txt");
      expect(body).toContain("Kurumsal Blog Rehberleri");
      expect(body).not.toContain("unit_price");
      expect(body).not.toContain("alis_fiyati");
    });
  });

  describe("GET /robots.txt", () => {
    it("AI arama botlarına Allow: / ve yönetim yollarına Disallow kuralları tanımlar", async () => {
      const response = await robotsGet();
      const text = await response.text();

      expect(response.status).toBe(200);
      for (const bot of [
        "*",
        "OAI-SearchBot",
        "ChatGPT-User",
        "GPTBot",
        "PerplexityBot",
        "ClaudeBot",
        "Google-Extended",
        "Applebot-Extended",
      ]) {
        expect(text).toContain(`User-agent: ${bot}\nAllow: /`);
      }
      expect(text).toContain("Disallow: /v/*/blog-yonetim");
      expect(text).toContain("Disallow: /sahip-vitrin");
      expect(text).not.toContain("Disallow: /v/*/randevu-yonetim");
      expect(text).toContain("Disallow: /app");
      expect(text).toContain("Sitemap: https://vixrex.test/sitemap.xml");
      expect(text).toContain("Sitemap: https://vixrex.test/sitemap-yerel.xml");
    });
  });

  describe("Sitemap ve önbellek yenileme", () => {
    it("sitemap.xml /uretici-pilot adresini içermez", async () => {
      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({ data: [], error: null }),
        products: () => ({ data: [], error: null }),
        store_articles: () => ({ data: [], error: null }),
      });

      const response = await sitemapGet(new Request("https://vixrex.test/sitemap.xml"));
      const xml = await response.text();

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("s-maxage=3600");
      expect(xml).toContain("<loc>https://vixrex.test/</loc>");
      expect(xml).not.toContain("/uretici-pilot");
    });

    it("sitemap-yerel.xml unstable_cache kullanır ve fatura kanıtlı mağazada kanıtsız markayı dışlar", async () => {
      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({
          data: [
            {
              id: "s1",
              slug: "besiktas-elektronik",
              name: "Beşiktaş Elektronik",
              district_name: "Beşiktaş",
              is_demo: false,
              updated_at: "2026-12-10T10:00:00.000Z",
            },
          ],
          error: null,
        }),
        products: () => ({
          data: [
            {
              id: "p1",
              store_id: "s1",
              slug: "philips-tv",
              name: "Philips TV",
              brand: "Philips",
              source_type: "invoice",
              fatura_kanit: { belge: "ok" },
              updated_at: "2026-12-11T10:00:00.000Z",
            },
            {
              id: "p2",
              store_id: "s1",
              slug: "manuel-kablo",
              name: "Manuel Kablo",
              brand: "KanitsizMarka",
              source_type: "manual",
              fatura_kanit: null,
              updated_at: "2026-12-11T10:00:00.000Z",
            },
          ],
          error: null,
        }),
      });

      const response = await sitemapYerelGet();
      const xml = await response.text();

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("s-maxage=3600");
      expect(mocks.unstableCache).toHaveBeenCalledWith(
        expect.any(Function),
        ["sitemap-yerel"],
        { tags: ["sitemap", "sitemap-yerel"], revalidate: 3600 },
      );
      expect(xml).toContain("https://vixrex.test/kesfet/yerel/besiktas/philips");
      expect(xml).not.toContain("kanitsizmarka");
      expect(xml).not.toContain("/uretici-pilot");
    });

    it("vitrinOnbelleginiYenile sitemap ve llms-full etiketlerini yeniler", () => {
      vitrinOnbelleginiYenile("ornek-vitrin");

      for (const etiket of [
        "store-ornek-vitrin",
        "products-ornek-vitrin",
        "kesfet",
        "sitemap",
        "sitemap-yerel",
        "yerel-marka",
        "llms-full",
      ]) {
        expect(mocks.revalidateTag).toHaveBeenCalledWith(etiket, { expire: 0 });
      }
    });

    it("articles PATCH (status olmadan) ve DELETE başarıda etiketleri yeniler; 401/500 hatasında yenilemez", async () => {
      const builder: Record<string, unknown> = {
        select: () => builder,
        update: () => builder,
        delete: () => builder,
        eq: () => builder,
        maybeSingle: async () => ({
          data: {
            slug: "ornek-yazi-slug",
            title: "Test Başlık",
            summary: "Kısa özet metni",
            content: "Detaylı içerik",
            cover_image_url: "",
            target_topic: "kahve",
            target_city: "İstanbul",
          },
          error: null,
        }),
        then: (onFulfilled: (val: QueryResult) => unknown) =>
          Promise.resolve({ data: null, error: null }).then(onFulfilled),
      };
      mocks.adminFrom.mockReturnValue(builder);

      const patchRes = await articlesPatch(
        new NextRequest("http://localhost/api/articles", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: "ornek-vitrin",
            articleId: "art-1",
            title: "Güncel Başlık",
          }),
        }),
      );
      expect(patchRes.status).toBe(200);
      expect(mocks.revalidateTag).toHaveBeenCalledWith("store-ornek-vitrin", { expire: 0 });
      expect(mocks.revalidateTag).toHaveBeenCalledWith(
        "article-ornek-vitrin-ornek-yazi-slug",
        { expire: 0 },
      );
      expect(mocks.revalidateTag).toHaveBeenCalledWith("sitemap", { expire: 0 });
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/sitemap.xml");

      vi.clearAllMocks();
      mocks.sahipDogrula.mockResolvedValue({ ok: true });
      mocks.adminFrom.mockReturnValue(builder);

      const deleteRes = await articlesDelete(
        new NextRequest("http://localhost/api/articles", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: "ornek-vitrin",
            articleId: "art-1",
            articleSlug: "ornek-yazi-slug",
          }),
        }),
      );
      expect(deleteRes.status).toBe(200);
      expect(mocks.revalidateTag).toHaveBeenCalledWith("store-ornek-vitrin", { expire: 0 });
      expect(mocks.revalidateTag).toHaveBeenCalledWith(
        "article-ornek-vitrin-ornek-yazi-slug",
        { expire: 0 },
      );
      expect(mocks.revalidateTag).toHaveBeenCalledWith("sitemap", { expire: 0 });
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/sitemap.xml");

      vi.clearAllMocks();
      mocks.sahipDogrula.mockResolvedValue({ ok: false, error: "Yetkisiz" });
      const unauthPatch = await articlesPatch(
        new NextRequest("http://localhost/api/articles", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: "ornek-vitrin",
            articleId: "art-1",
            title: "Yetkisiz Güncelleme",
          }),
        }),
      );
      const unauthDelete = await articlesDelete(
        new NextRequest("http://localhost/api/articles", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: "ornek-vitrin",
            articleId: "art-1",
          }),
        }),
      );
      expect(unauthPatch.status).toBe(401);
      expect(unauthDelete.status).toBe(401);
      expect(mocks.revalidateTag).not.toHaveBeenCalled();
      expect(mocks.revalidatePath).not.toHaveBeenCalled();

      vi.clearAllMocks();
      mocks.sahipDogrula.mockResolvedValue({ ok: true });
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const errBuilder: Record<string, unknown> = {
        select: () => errBuilder,
        update: () => errBuilder,
        delete: () => errBuilder,
        eq: () => errBuilder,
        maybeSingle: async () => ({
          data: {
            slug: "ornek-yazi-slug",
            title: "Test",
            summary: "Özet",
            content: "İçerik",
            cover_image_url: "",
            target_topic: "kahve",
            target_city: "İstanbul",
          },
          error: null,
        }),
        then: (onFulfilled: (val: QueryResult) => unknown) =>
          Promise.resolve({ data: null, error: { message: "db err" } }).then(onFulfilled),
      };
      mocks.adminFrom.mockReturnValue(errBuilder);
      const errPatch = await articlesPatch(
        new NextRequest("http://localhost/api/articles", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: "ornek-vitrin",
            articleId: "art-1",
            title: "Hatalı Güncelleme",
          }),
        }),
      );
      const errDelete = await articlesDelete(
        new NextRequest("http://localhost/api/articles", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: "ornek-vitrin",
            articleId: "art-1",
          }),
        }),
      );
      expect(errPatch.status).toBe(500);
      expect(errDelete.status).toBe(500);
      expect(mocks.revalidateTag).not.toHaveBeenCalled();
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });
  });

  describe("/kesfet/yerel/[ilceSlug]/[markaSlug]", () => {
    it("CollectionPage, gerçek stoktan InStock ve OutOfStock üreten Offer JSON-LD ve Yerel stok özeti kutusunu render eder, Kural 32 adresi süzer", async () => {
      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({
          data: [
            {
              id: "s1",
              slug: "kadikoy-nalbur",
              name: "Kadıköy Nalbur",
              district_name: "Kadıköy",
              province_name: "İstanbul",
              neighborhood_name: "Caferağa",
              address: "Mühürdar Cad. No: 42",
              kategori: "Yapı Market",
              is_demo: false,
            },
            {
              id: "s2",
              slug: "moda-hirdavat",
              name: "1234567890 TR120006200000000012345678 gizli@ornek.com",
              district_name: "Kadıköy",
              province_name: "İstanbul",
              neighborhood_name: "Moda",
              address: "Moda Cad. VKN: 1234567890",
              kategori: "Yapı Market",
              is_demo: false,
            },
          ],
          error: null,
        }),
        products: () => ({
          data: [
            {
              id: "u1",
              store_id: "s1",
              slug: "bosch-gsb-13",
              name: "Bosch GSB 13 RE Matkap 1234567890",
              brand: "Bosch",
              price_amount: 2450,
              currency: "TRY",
              stock_status: "stokta",
              stock_quantity: 5,
              source_type: "invoice",
              fatura_kanit: { ok: true },
              description: "Profesyonel darbeli matkap TR120006200000000012345678 iletisim@ornek.com",
              image_urls: ["https://cdn.vixrex.test/bosch-1.webp"],
            },
            {
              id: "u2",
              store_id: "s2",
              slug: "bosch-gws-750",
              name: "Bosch GWS 750 Avuç Taşlama",
              brand: "Bosch",
              price_amount: 3150,
              currency: "TRY",
              stock_status: "out_of_stock",
              stock_quantity: 0,
              source_type: "invoice",
              fatura_kanit: { ok: true },
              description: "750W taşlama makinesi",
              image_urls: ["https://cdn.vixrex.test/bosch-2.webp"],
            },
          ],
          error: null,
        }),
      });

      const params = Promise.resolve({ ilceSlug: "kadikoy", markaSlug: "bosch" });
      const meta = await yerelMarkaMetadata({ params });
      const html = renderToStaticMarkup(await YerelMarkaPage({ params }));

      expect(yerelMarkaRevalidate).toBe(900);
      expect(tracker.selects.every((s) => !s.columns.includes("*"))).toBe(true);
      expect(mocks.unstableCache).toHaveBeenCalledWith(
        expect.any(Function),
        ["yerel-marka", "kadikoy", "bosch"],
        {
          tags: ["kesfet", "yerel-marka", "yerel-marka-kadikoy-bosch"],
          revalidate: 900,
        },
      );
      expect(meta.openGraph?.images).toEqual([
        {
          url: "https://vixrex.test/icon-512.png",
          width: 512,
          height: 512,
          alt: "Kadıköy Bosch Satış Noktaları ve Mağaza Stokları",
        },
      ]);
      expect(meta.twitter).toMatchObject({
        card: "summary",
        images: ["https://vixrex.test/icon-512.png"],
      });

      expect(html).toContain('aria-label="Yerel stok özeti"');
      expect(html).toContain("Yerel Stok Özeti");
      expect(html).toContain("2 fiziksel esnaf mağazasında toplam 2 aktif modelle");
      const ozetEslesme = html.match(/<aside[^>]*id="yerel-stok-ozeti"[^>]*>[\s\S]*?<\/aside>/);
      expect(ozetEslesme).not.toBeNull();
      const ozetHtml = ozetEslesme?.[0] ?? "";
      expect(ozetHtml).not.toContain("Güncel mağaza raf fiyat");
      expect(ozetHtml).not.toContain("aralığındadır");
      expect(ozetHtml).not.toContain("seviyesindedir");
      expect(ozetHtml).not.toContain("₺");
      expect(ozetHtml).not.toContain("2.450");
      expect(ozetHtml).not.toContain("3.150");
      expect(html).toContain("2.450,00 ₺");
      expect(html).toContain("3.150,00 ₺");
      expect(html).not.toContain(" TL");
      expect(html).toContain("mağazada yerinde incelemek üzere rafta ayırtabilirsiniz");
      expect(html).toContain("Mağaza");
      expect(meta.robots).toEqual({
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          "max-snippet": -1,
          "max-image-preview": "large",
          "max-video-preview": -1,
        },
      });
      expect(html).toContain('"@type":"CollectionPage"');
      expect(html).toContain('"availability":"https://schema.org/InStoreOnly"');
      expect(html).toContain(
        '"availability":"https://schema.org/OutOfStock"',
      );
      expect(html).toContain('"seller":{"@type":"LocalBusiness"');
      expect(html).toContain('"name":"Kadıköy Nalbur"');
      expect(html).not.toContain("https://schema.org/InStock");
      expect(html).toContain('"@type":"PostalAddress"');
      expect(html).toContain("Mühürdar Cad. No: 42");
      expect(html).not.toContain("1234567890");
      expect(html).not.toContain("TR120006200000000012345678");
      expect(html).not.toContain("gizli@ornek.com");
      expect(html).not.toContain("iletisim@ornek.com");
    });

    it.each([
      {
        ad: "stock_status Tükendi ve stock_quantity null",
        stock_status: "Tükendi",
        stock_quantity: null,
      },
      {
        ad: "stock_quantity 0 ve stock_status Mevcut",
        stock_status: "Mevcut",
        stock_quantity: 0,
      },
    ])(
      "$ad durumunda Offer.availability OutOfStock olur",
      async ({ stock_status, stock_quantity }) => {
        const tracker = createSelectTracker();
        tracker.register({
          stores: () => ({
            data: [
              {
                id: "s1",
                slug: "kadikoy-nalbur",
                name: "Kadıköy Nalbur",
                district_name: "Kadıköy",
                province_name: "İstanbul",
                neighborhood_name: "Caferağa",
                address: "Mühürdar Cad. No: 42",
                kategori: "Yapı Market",
                is_demo: false,
              },
            ],
            error: null,
          }),
          products: () => ({
            data: [
              {
                id: "u1",
                store_id: "s1",
                slug: "bosch-matkap",
                name: "Bosch Matkap",
                brand: "Bosch",
                price_amount: 2450,
                currency: "TRY",
                stock_status,
                stock_quantity,
                source_type: "invoice",
                fatura_kanit: { ok: true },
                description: "Darbeli matkap",
                image_urls: null,
              },
            ],
            error: null,
          }),
        });

        const html = renderToStaticMarkup(
          await YerelMarkaPage({
            params: Promise.resolve({
              ilceSlug: "kadikoy",
              markaSlug: "bosch",
            }),
          }),
        );

        expect(html).toContain(
          '"availability":"https://schema.org/OutOfStock"',
        );
        expect(html).not.toContain(
          '"availability":"https://schema.org/InStock"',
        );
      },
    );

    it("1 mağaza ve 1 üründe ince sayfa kalkanıyla noindex, follow döner; 1 mağaza ve 2 üründe index, follow döner", async () => {
      const tekMagaza = {
        id: "s1",
        slug: "kadikoy-nalbur",
        name: "Kadıköy Nalbur",
        district_name: "Kadıköy",
        province_name: "İstanbul",
        neighborhood_name: "Caferağa",
        address: "Mühürdar Cad. No: 42",
        kategori: "Yapı Market",
        is_demo: false,
      };
      const tekUrun = {
        id: "u1",
        store_id: "s1",
        slug: "bosch-matkap",
        name: "Bosch Matkap",
        brand: "Bosch",
        price_amount: 2450,
        currency: "TRY",
        stock_status: "stokta",
        stock_quantity: 5,
        source_type: "invoice",
        fatura_kanit: { ok: true },
        description: "Darbeli matkap",
        image_urls: null,
      };
      const ikinciUrun = {
        ...tekUrun,
        id: "u2",
        slug: "bosch-taslama",
        name: "Bosch Taşlama",
      };

      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({ data: [tekMagaza], error: null }),
        products: () => ({ data: [tekUrun], error: null }),
      });
      const inceMeta = await yerelMarkaMetadata({
        params: Promise.resolve({ ilceSlug: "kadikoy", markaSlug: "bosch" }),
      });
      expect(inceMeta.robots).toEqual({ index: false, follow: true });

      tracker.register({
        stores: () => ({ data: [tekMagaza], error: null }),
        products: () => ({ data: [tekUrun, ikinciUrun], error: null }),
      });
      const dolgunMeta = await yerelMarkaMetadata({
        params: Promise.resolve({ ilceSlug: "kadikoy", markaSlug: "bosch" }),
      });
      expect(dolgunMeta.robots).toEqual({
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          "max-snippet": -1,
          "max-image-preview": "large",
          "max-video-preview": -1,
        },
      });
    });

    it("eşleşen ilçe/marka yoksa veya mağazada fatura kanıtlı başka marka varken yalnız kanıtsız ürün varsa notFound fırlatır", async () => {
      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({
          data: [
            {
              id: "s1",
              slug: "kadikoy-nalbur",
              name: "Kadıköy Nalbur",
              district_name: "Kadıköy",
              province_name: "İstanbul",
              neighborhood_name: "Caferağa",
              address: "Mühürdar Cad. No: 42",
              kategori: "Yapı Market",
              is_demo: false,
            },
          ],
          error: null,
        }),
        products: () => ({
          data: [
            {
              id: "u1",
              store_id: "s1",
              slug: "bosch-matkap",
              name: "Bosch Matkap",
              brand: "Bosch",
              price_amount: 2450,
              currency: "TRY",
              stock_status: "stokta",
              stock_quantity: 5,
              source_type: "invoice",
              fatura_kanit: { ok: true },
              description: null,
              image_urls: null,
            },
            {
              id: "u2",
              store_id: "s1",
              slug: "kanitsiz-urun",
              name: "Kanıtsız Ürün",
              brand: "KanitsizMarka",
              price_amount: 100,
              currency: "TRY",
              stock_status: "stokta",
              stock_quantity: 1,
              source_type: "manual",
              fatura_kanit: null,
              description: null,
              image_urls: null,
            },
          ],
          error: null,
        }),
      });

      await expect(
        YerelMarkaPage({
          params: Promise.resolve({
            ilceSlug: "kadikoy",
            markaSlug: "kanitsizmarka",
          }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");
      expect(mocks.notFound).toHaveBeenCalledOnce();
    });
  });

  describe("Vitrin generateMetadata ilçe ve uzmanlık başlığı", () => {
    it("district_name doluysa ilçe ve uzmanlığı başlığa işler, mağaza adı uzmanlığı içeriyorsa Mağazası biçimine döner, ilçe boşsa jenerik başlığı korur", async () => {
      let sahteMagaza: Record<string, unknown> = {
        id: "store-1",
        slug: "moda-orgu-evi",
        name: "Moda Örgü Evi",
        district_name: "Kadıköy",
        business_type: "Tuhafiye",
        kategori: "Butik",
        description: "Kadıköy mağaza açıklaması",
        corporate_bio: null,
        shelf_image_url: "https://vixrex.test/raf.webp",
        logo_url: null,
        is_demo: false,
      };

      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({ data: sahteMagaza, error: null }),
        booking_settings: () => ({ data: null, error: null }),
        store_articles: () => ({ data: [], error: null }),
        product_categories: () => ({ data: [], error: null }),
        products: () => ({ data: [], error: null }),
      });

      const ilkMeta = await vitrinMetadata({
        params: Promise.resolve({ slug: "moda-orgu-evi" }),
        searchParams: Promise.resolve({}),
      });
      expect(ilkMeta.title).toBe("Moda Örgü Evi | Kadıköy Tuhafiye - Vixrex");

      sahteMagaza = { ...sahteMagaza, name: "Kadıköy Tuhafiye" };
      const ikinciMeta = await vitrinMetadata({
        params: Promise.resolve({ slug: "moda-orgu-evi" }),
        searchParams: Promise.resolve({}),
      });
      expect(ikinciMeta.title).toBe(
        "Kadıköy Tuhafiye | Kadıköy Mağazası - Vixrex",
      );

      sahteMagaza = {
        ...sahteMagaza,
        name: "Moda Örgü Evi",
        district_name: "",
      };
      const ucuncuMeta = await vitrinMetadata({
        params: Promise.resolve({ slug: "moda-orgu-evi" }),
        searchParams: Promise.resolve({}),
      });
      expect(ucuncuMeta.title).toBe("Moda Örgü Evi - Vixrex");
    });

    it("kategori Diğer ise başlıkta Diğer geçmez, district_name null ise trimli mağaza adı döner", async () => {
      let sahteMagaza: Record<string, unknown> = {
        id: "store-1",
        slug: "moda-orgu-evi",
        name: "Moda Örgü Evi",
        district_name: "Kadıköy",
        business_type: null,
        kategori: "Diğer",
        description: "Kadıköy mağaza açıklaması",
        corporate_bio: null,
        shelf_image_url: "https://vixrex.test/raf.webp",
        logo_url: null,
        is_demo: false,
      };

      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({ data: sahteMagaza, error: null }),
        booking_settings: () => ({ data: null, error: null }),
        store_articles: () => ({ data: [], error: null }),
        product_categories: () => ({ data: [], error: null }),
        products: () => ({ data: [], error: null }),
      });

      const digerMeta = await vitrinMetadata({
        params: Promise.resolve({ slug: "moda-orgu-evi" }),
        searchParams: Promise.resolve({}),
      });
      expect(digerMeta.title).toBe(
        "Moda Örgü Evi | Kadıköy Mağazası - Vixrex",
      );
      expect(String(digerMeta.title)).not.toContain("Diğer");

      sahteMagaza = {
        ...sahteMagaza,
        name: "  Moda Örgü Evi  ",
        district_name: null,
      };
      const ilcesizMeta = await vitrinMetadata({
        params: Promise.resolve({ slug: "moda-orgu-evi" }),
        searchParams: Promise.resolve({}),
      });
      expect(ilcesizMeta.title).toBe("Moda Örgü Evi - Vixrex");
    });
  });

  describe("Vitrin alt sayfaları Vixrex tek mavi + koyu lacivert kimliği ve Türkçe yazı türleri", () => {
    it.each([
      { raw: "standard", expected: "Rehber" },
      { raw: "news", expected: "Duyuru" },
      { raw: "promotion", expected: "Kampanya" },
    ])(
      "ArticleDetailPage article_type=$raw değerini $expected rozeti ve koyu lacivert Vixrex temasıyla render eder",
      async ({ raw, expected }) => {
        const tracker = createSelectTracker();
        tracker.register({
          store_articles: () => ({
            data: {
              slug: "ceylanoglu-ribana-atlet",
              title: "Ceylanoğlu Ribana Atlet Rehberi",
              summary: "Pamuklu dokuma ve kalıp özellikleri.",
              content: "<p>Detaylı ürün karşılaştırma rehberi.</p>",
              cover_image_url: null,
              article_type: raw,
              target_city: "Ümraniye",
              target_topic: "ribana atlet",
              published_at: "2026-12-01T10:00:00.000Z",
              created_at: "2026-12-01T09:00:00.000Z",
              updated_at: "2026-12-02T10:00:00.000Z",
              store: {
                name: "Aksakal İç Giyim",
                logo_url: null,
                slug: "aksakal-ic-giyim",
                is_demo: false,
              },
            },
            error: null,
          }),
        });

        const html = renderToStaticMarkup(
          await ArticleDetailPage({
            params: Promise.resolve({
              slug: "aksakal-ic-giyim",
              articleSlug: "ceylanoglu-ribana-atlet",
            }),
          }),
        );

        expect(html).toContain(expected);
        expect(html).not.toContain("← Vitrine Dön");
        expect(html).toContain("Mağaza Vitrini");
        expect(html).toContain("#050B1A");
        expect(html).toContain("#0B1730");
        expect(html).toContain("#147DFF");
        for (const yasak of [
          "#E8A87C",
          "#f0d0b4",
          "#0c0d10",
          "#15171c",
          "#f4f1ea",
          ">STANDARD<",
          ">standard<",
        ]) {
          expect(html).not.toContain(yasak);
        }
      },
    );

    it("BlogIndexPage tüm yazı türlerini Türkçe rozetlerle ve Vixrex koyu lacivert kimliğiyle render eder", async () => {
      const tracker = createSelectTracker();
      tracker.register({
        stores: () => ({
          data: {
            slug: "aksakal-ic-giyim",
            name: "Aksakal İç Giyim",
            logo_url: null,
            is_demo: false,
          },
          error: null,
        }),
        store_articles: () => ({
          data: [
            {
              id: "a1",
              slug: "yazi-1",
              title: "Ribana Atlet Rehberi",
              summary: null,
              content: "<p>Doğal pamuk dokuma avantajları.</p>",
              cover_image_url: null,
              article_type: "standard",
              published_at: "2026-12-01T10:00:00.000Z",
              created_at: "2026-12-01T09:00:00.000Z",
              target_city: "Ümraniye",
            },
            {
              id: "a2",
              slug: "yazi-2",
              title: "Yeni Sezon Stokları Geldi",
              summary: "Mağazamızda yeni ürünler rafta.",
              content: "Detaylar.",
              cover_image_url: null,
              article_type: "news",
              published_at: "2026-12-02T10:00:00.000Z",
              created_at: "2026-12-02T09:00:00.000Z",
              target_city: null,
            },
            {
              id: "a3",
              slug: "yazi-3",
              title: "Kış İndirimleri Başladı",
              summary: "Seçili ürünlerde fırsat.",
              content: "Detaylar.",
              cover_image_url: null,
              article_type: "promotion",
              published_at: "2026-12-03T10:00:00.000Z",
              created_at: "2026-12-03T09:00:00.000Z",
              target_city: null,
            },
          ],
          error: null,
        }),
      });

      const html = renderToStaticMarkup(
        await BlogIndexPage({
          params: Promise.resolve({ slug: "aksakal-ic-giyim" }),
        }),
      );

      expect(html).toContain("Rehber");
      expect(html).toContain("Duyuru");
      expect(html).toContain("Kampanya");
      expect(html).not.toContain("← Vitrine Dön");
      expect(html).toContain("Rehber ve Duyurular");
      expect(html).toContain('href="/v/aksakal-ic-giyim"');
      expect(html).toContain("#050B1A");
      expect(html).toContain("#0B1730");
      expect(html).toContain("#147DFF");
      expect(html).toContain("Doğal pamuk dokuma avantajları.");
      expect(html).not.toContain("<p>Doğal pamuk dokuma avantajları.</p>");
      for (const yasak of [
        "#E8A87C",
        "#f0d0b4",
        "#0c0d10",
        "#15171c",
        "#f4f1ea",
        ">STANDARD<",
        ">standard<",
      ]) {
        expect(html).not.toContain(yasak);
      }
    });
  });
});

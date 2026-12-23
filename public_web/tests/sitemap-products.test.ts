import { beforeEach, describe, expect, it, vi } from "vitest";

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
}));

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.test",
}));

import { GET } from "@/app/sitemap.xml/route";
import { MAX_PRODUCT_IMAGES } from "@/lib/productImagePolicy";

type QueryResult = {
  data: unknown[];
  error: null;
};

type QueryBuilder = {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  range: ReturnType<typeof vi.fn>;
  then: PromiseLike<QueryResult>["then"];
};

function createQueryBuilder(data: unknown[]): QueryBuilder {
  const result: QueryResult = { data, error: null };
  const builder = {} as QueryBuilder;
  builder.select = vi.fn(() => builder);
  builder.eq = vi.fn(() => builder);
  builder.range = vi.fn(() => builder);
  builder.then = (onFulfilled, onRejected) =>
    Promise.resolve(result).then(onFulfilled, onRejected);
  return builder;
}

let productQuery: QueryBuilder;

describe("GET /sitemap.xml product URLs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    productQuery = createQueryBuilder([
      {
        store_id: "store-1",
        slug: "gorselli-urun",
        image_urls: ["https://cdn.vixrex.test/gorselli.jpg"],
        updated_at: "2026-08-20T11:30:00.000Z",
      },
      {
        store_id: "store-1",
        slug: "gorselsiz-urun",
        image_urls: [],
        updated_at: "2026-08-20T11:31:00.000Z",
      },
      {
        store_id: "unpublished-store",
        slug: "gizli-urun",
        image_urls: ["https://cdn.vixrex.test/gizli.jpg"],
        updated_at: "2026-08-20T12:00:00.000Z",
      },
    ]);

    const queries: Record<string, QueryBuilder> = {
      stores: createQueryBuilder([
        {
          id: "store-1",
          slug: "ornek-magaza",
          updated_at: "2026-08-19T10:00:00.000Z",
          products: [],
        },
      ]),
      store_articles: createQueryBuilder([]),
      products: productQuery,
    };

    mocks.from.mockImplementation((table: string) => queries[table]);
  });

  it("reads the relational products table and lists only imageful visible products of published stores", async () => {
    const response = await GET(new Request("https://vixrex.test/sitemap.xml"));
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(mocks.from).toHaveBeenCalledWith("products");
    expect(productQuery.eq).toHaveBeenCalledWith("is_active", true);
    expect(productQuery.eq).toHaveBeenCalledWith("is_visible", true);
    expect(xml).toContain(
      "<loc>https://vixrex.test/v/ornek-magaza/urun/gorselli-urun</loc>",
    );
    expect(xml).toContain("<lastmod>2026-08-20T11:30:00.000Z</lastmod>");
    expect(xml).toContain(
      "<loc>https://vixrex.test/</loc>\n    <lastmod>2026-08-20T00:00:00.000Z</lastmod>",
    );
    expect(xml).not.toContain("gorselsiz-urun");
    expect(xml).not.toContain("gizli-urun");
  });

  it("emits image:image tags with XML escaping and MAX_PRODUCT_IMAGES cap for permitted products", async () => {
    const fazlaGorseller = Array.from(
      { length: MAX_PRODUCT_IMAGES + 2 },
      (_, idx) => `https://cdn.vixrex.test/fatura-${idx + 1}.jpg`,
    );

    const queries: Record<string, QueryBuilder> = {
      stores: createQueryBuilder([
        {
          id: "store-1",
          slug: "ornek-magaza",
          name: "Kral & Ticaret <A.Ş.>",
          updated_at: "2026-08-19T10:00:00.000Z",
          is_demo: false,
        },
      ]),
      store_articles: createQueryBuilder([]),
      products: createQueryBuilder([
        {
          store_id: "store-1",
          slug: "manuel-urun",
          name: 'Çay "Özel" & Kahve',
          image_urls: ["https://cdn.vixrex.test/urun.jpg?w=800&h=800"],
          source_type: "manual",
          updated_at: "2026-08-20T11:30:00.000Z",
        },
        {
          store_id: "store-1",
          slug: "izinli-fatura-urun",
          name: "Fatura Ürünü",
          image_urls: fazlaGorseller,
          source_type: "invoice",
          updated_at: "2026-08-20T11:35:00.000Z",
        },
      ]),
    };

    mocks.from.mockImplementation((table: string) => queries[table]);

    const response = await GET(new Request("https://vixrex.test/sitemap.xml"));
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(xml).toContain(
      'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"',
    );
    expect(xml).toContain(
      "<image:loc>https://cdn.vixrex.test/urun.jpg?w=800&amp;h=800</image:loc>",
    );
    expect(xml).not.toContain("<image:title>");
    expect(xml).not.toContain("<image:caption>");
    expect(xml).not.toContain("<image:geo_location>");
    expect(xml).toContain(
      "<image:loc>https://cdn.vixrex.test/fatura-1.jpg</image:loc>",
    );
    expect(xml).toContain(
      `<image:loc>https://cdn.vixrex.test/fatura-${MAX_PRODUCT_IMAGES}.jpg</image:loc>`,
    );
    expect(xml).not.toContain(`fatura-${MAX_PRODUCT_IMAGES + 1}.jpg`);
  });

  it("filters out http, javascript, and invalid image URLs", async () => {
    const queries: Record<string, QueryBuilder> = {
      stores: createQueryBuilder([
        {
          id: "store-1",
          slug: "ornek-magaza",
          name: "Örnek Mağaza",
          updated_at: "2026-08-19T10:00:00.000Z",
          is_demo: false,
        },
      ]),
      store_articles: createQueryBuilder([]),
      products: createQueryBuilder([
        {
          store_id: "store-1",
          slug: "karisik-gorsel",
          name: "Karışık Görselli Ürün",
          image_urls: [
            "http://cdn.vixrex.test/http-only.jpg",
            "javascript:alert(1)",
            "data:image/png;base64,AAAA",
            "/local/path.jpg",
            "https://",
            "https://cdn.vixrex.test/gecerli.jpg",
          ],
          source_type: "manual",
          updated_at: "2026-08-20T11:30:00.000Z",
        },
        {
          store_id: "store-1",
          slug: "tamami-gecersiz",
          name: "Geçersiz Görselli Ürün",
          image_urls: [
            "http://cdn.vixrex.test/yalniz-http.jpg",
            "javascript:void(0)",
          ],
          source_type: "manual",
          updated_at: "2026-08-20T11:31:00.000Z",
        },
      ]),
    };

    mocks.from.mockImplementation((table: string) => queries[table]);

    const response = await GET(new Request("https://vixrex.test/sitemap.xml"));
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(xml).toContain(
      "<loc>https://vixrex.test/v/ornek-magaza/urun/karisik-gorsel</loc>",
    );
    expect(xml).not.toContain("tamami-gecersiz");
    expect(xml).toContain(
      "<image:loc>https://cdn.vixrex.test/gecerli.jpg</image:loc>",
    );
    expect(xml.match(/<image:image>/g)).toHaveLength(1);
    expect(xml).not.toContain("http-only.jpg");
    expect(xml).not.toContain("javascript:");
    expect(xml).not.toContain("data:image");
    expect(xml).not.toContain("/local/path.jpg");
    expect(xml).not.toContain("yalniz-http.jpg");
    expect(xml).not.toContain("<image:loc>https://</image:loc>");
  });

  it("statik sayfalarda deterministik lastmod kullanir ve blog URL'lerini gercek tarihlerle ekler", async () => {
    const queries: Record<string, QueryBuilder> = {
      stores: createQueryBuilder([]),
      store_articles: createQueryBuilder([]),
      products: createQueryBuilder([]),
    };
    mocks.from.mockImplementation((table: string) => queries[table]);

    const response1 = await GET(new Request("https://vixrex.test/sitemap.xml"));
    const xml1 = await response1.text();
    const response2 = await GET(new Request("https://vixrex.test/sitemap.xml"));
    const xml2 = await response2.text();

    expect(xml1).toContain("<loc>https://vixrex.test/</loc>");
    expect(xml1).toContain("<loc>https://vixrex.test/kesfet</loc>");
    expect(xml1).toContain("<loc>https://vixrex.test/yardim</loc>");
    expect(xml1).toContain("<loc>https://vixrex.test/blog</loc>");
    expect(xml1).toContain("<loc>https://vixrex.test/blog/esnaf-dijital-vitrin-rehberi</loc>");
    expect(xml1).toContain("<loc>https://vixrex.test/blog/yerel-magaza-stogu-nasil-bulunur</loc>");
    expect(xml1).toContain("<loc>https://vixrex.test/blog/rafta-2-saat-ayirtma-nasil-calisir</loc>");
    expect(xml1).toContain("<loc>https://vixrex.test/blog/marka-urunlerinde-resmi-gorsel-guvencesi</loc>");
    const bugunIso = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
    expect(xml1).toContain(`<lastmod>${bugunIso}</lastmod>`);
    expect(xml1).not.toContain("<loc>https://vixrex.test/blog/dijital-vitrin-hazirlik-listesi</loc>");

    const homeBlock = xml1.split("<loc>https://vixrex.test/</loc>")[1].split("</url>")[0];
    expect(homeBlock).toContain(`<lastmod>${bugunIso}</lastmod>`);
    const blogBlock = xml1.split("<loc>https://vixrex.test/blog/esnaf-dijital-vitrin-rehberi</loc>")[1].split("</url>")[0];
    expect(blogBlock).toContain("<lastmod>2026-09-15T00:00:00.000Z</lastmod>");

    expect(xml1).toBe(xml2);
  });
});

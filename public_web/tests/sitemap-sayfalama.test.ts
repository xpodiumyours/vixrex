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
  buildSiteUrl: (path = "/") => new URL(path, "https://vixrex.test/").toString(),
}));

import { GET as sitemapGet } from "@/app/sitemap.xml/route";
import { GET as sitemapYerelGet } from "@/app/sitemap-yerel.xml/route";

type Builder = {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  in: ReturnType<typeof vi.fn>;
  range: ReturnType<typeof vi.fn>;
  then: PromiseLike<{ data: unknown[]; error: null }>["then"];
};

function tabloKurucusu(
  satirlar: unknown[],
  aralikKaydi?: Array<[number, number]>,
): () => Builder {
  return () => {
    let baslangic = 0;
    let bitis = satirlar.length;
    const builder = {} as Builder;
    builder.select = vi.fn(() => builder);
    builder.eq = vi.fn(() => builder);
    builder.in = vi.fn(() => builder);
    builder.range = vi.fn((from: number, to: number) => {
      baslangic = from;
      bitis = to + 1;
      aralikKaydi?.push([from, to]);
      return builder;
    });
    builder.then = (onFulfilled, onRejected) =>
      Promise.resolve({
        data: satirlar.slice(baslangic, bitis),
        error: null,
      }).then(onFulfilled, onRejected);
    return builder;
  };
}

function urun(no: number) {
  return {
    store_id: "store-1",
    slug: `urun-${no}`,
    name: `Ürün ${no}`,
    image_urls: [`https://cdn.vixrex.test/urun-${no}.jpg`],
    source_type: "manual",
    updated_at: "2026-12-01T10:00:00.000Z",
  };
}

describe("sitemap.xml sayfalı okuma ve ?page dilimi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("1000 satır varsayılan sınırını aşan tüm ürünleri .range sayfalarıyla toplar", async () => {
    const araliklar: Array<[number, number]> = [];
    const urunler = Array.from({ length: 2505 }, (_, i) => urun(i + 1));
    const tablolar: Record<string, () => Builder> = {
      stores: tabloKurucusu([
        {
          id: "store-1",
          slug: "ornek-magaza",
          name: "Örnek Mağaza",
          updated_at: "2026-11-30T09:00:00.000Z",
          is_demo: false,
        },
      ]),
      products: tabloKurucusu(urunler, araliklar),
      store_articles: tabloKurucusu([]),
    };
    mocks.from.mockImplementation((tablo: string) => tablolar[tablo]());

    const response = await sitemapGet(
      new Request("https://vixrex.test/sitemap.xml"),
    );
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(araliklar[0]).toEqual([0, 999]);
    expect(araliklar).toContainEqual([2000, 2999]);
    const urunAdresleri = xml.match(
      /<loc>https:\/\/vixrex\.test\/v\/ornek-magaza\/urun\/urun-\d+<\/loc>/g,
    );
    expect(urunAdresleri).toHaveLength(2505);
    expect(xml).toContain(
      "<loc>https://vixrex.test/v/ornek-magaza/urun/urun-2505</loc>",
    );
    expect(xml).toContain(
      "<lastmod>2026-12-01T10:00:00.000Z</lastmod>",
    );
  });

  it("?page=1 tam listeyi verir, ?page=2 boş dilim döner, geçersiz page tam listeye düşer", async () => {
    const tablolar: Record<string, () => Builder> = {
      stores: tabloKurucusu([
        {
          id: "store-1",
          slug: "ornek-magaza",
          name: "Örnek Mağaza",
          updated_at: "2026-11-30T09:00:00.000Z",
          is_demo: false,
        },
      ]),
      products: tabloKurucusu([urun(1)]),
      store_articles: tabloKurucusu([]),
    };
    mocks.from.mockImplementation((tablo: string) => tablolar[tablo]());

    const tam = await (
      await sitemapGet(new Request("https://vixrex.test/sitemap.xml"))
    ).text();
    const ilkSayfa = await (
      await sitemapGet(new Request("https://vixrex.test/sitemap.xml?page=1"))
    ).text();
    const ikinciSayfa = await (
      await sitemapGet(new Request("https://vixrex.test/sitemap.xml?page=2"))
    ).text();
    const gecersiz = await (
      await sitemapGet(new Request("https://vixrex.test/sitemap.xml?page=abc"))
    ).text();

    expect(ilkSayfa).toBe(tam);
    expect(gecersiz).toBe(tam);
    expect(ikinciSayfa).not.toContain("<url>");
    expect(ikinciSayfa).toContain("</urlset>");
  });
});

describe("sitemap-yerel.xml yerel rehber merkezleri", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("gerçek stoklu ilçe için /kesfet/yerel ve ilçe merkezini listeler, stoksuz ilçeyi listelemez", async () => {
    const tablolar: Record<string, () => Builder> = {
      stores: tabloKurucusu([
        {
          id: "store-1",
          slug: "kadikoy-nalbur",
          name: "Kadıköy Nalbur",
          district_name: "Kadıköy",
          is_demo: false,
          updated_at: "2026-12-01T10:00:00.000Z",
        },
        {
          id: "store-2",
          slug: "sisli-bos-vitrin",
          name: "Şişli Boş Vitrin",
          district_name: "Şişli",
          is_demo: false,
          updated_at: "2026-12-01T10:00:00.000Z",
        },
      ]),
      products: tabloKurucusu([
        {
          id: "p1",
          store_id: "store-1",
          slug: "bosch-matkap",
          name: "Bosch Matkap",
          brand: "Bosch",
          source_type: "invoice",
          fatura_kanit: { ok: true },
          image_urls: ["https://cdn.vixrex.test/bosch-matkap.jpg"],
          updated_at: "2026-12-02T10:00:00.000Z",
        },
      ]),
    };
    mocks.from.mockImplementation((tablo: string) => tablolar[tablo]());

    const xml = await (await sitemapYerelGet()).text();

    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    expect(xml).toContain("<image:loc>https://cdn.vixrex.test/bosch-matkap.jpg</image:loc>");
    expect(xml).toContain("<loc>https://vixrex.test/kesfet/yerel</loc>");
    expect(xml).toContain("<loc>https://vixrex.test/kesfet/yerel/kadikoy</loc>");
    expect(xml).toContain(
      "<loc>https://vixrex.test/kesfet/yerel/kadikoy/bosch</loc>",
    );
    expect(xml).not.toContain("/kesfet/yerel/sisli");
  });

  it("hiç doğrulanmış stok yoksa yerel rehber merkezlerini üretmez", async () => {
    const tablolar: Record<string, () => Builder> = {
      stores: tabloKurucusu([
        {
          id: "store-1",
          slug: "bos-vitrin",
          name: "Boş Vitrin",
          district_name: "Kadıköy",
          is_demo: false,
          updated_at: "2026-12-01T10:00:00.000Z",
        },
      ]),
      products: tabloKurucusu([]),
    };
    mocks.from.mockImplementation((tablo: string) => tablolar[tablo]());

    const xml = await (await sitemapYerelGet()).text();

    expect(xml).not.toContain("/kesfet/yerel");
  });
});

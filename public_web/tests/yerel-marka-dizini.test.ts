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

import { getAktifYerelMarkaBaglantilari } from "@/lib/yerelMarkaDizini";

type QueryResult = {
  data: unknown[];
  error: null | { message: string };
};

type QueryBuilder = {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  in: ReturnType<typeof vi.fn>;
  range: ReturnType<typeof vi.fn>;
  then: PromiseLike<QueryResult>["then"];
};

function createQueryBuilder(result: QueryResult): QueryBuilder {
  let sliceRange: [number, number] | null = null;
  let inFilter: { column: string; values: unknown[] } | null = null;
  const builder = {} as QueryBuilder;
  builder.select = vi.fn(() => {
    sliceRange = null;
    inFilter = null;
    return builder;
  });
  builder.eq = vi.fn(() => builder);
  builder.in = vi.fn((column: string, values: unknown[]) => {
    inFilter = { column, values };
    return builder;
  });
  builder.range = vi.fn((from: number, to: number) => {
    sliceRange = [from, to];
    return builder;
  });
  builder.then = (onFulfilled, onRejected) => {
    let rows = Array.isArray(result.data) ? result.data : [];
    if (inFilter) {
      const { column, values } = inFilter;
      rows = rows.filter((row) =>
        values.includes((row as Record<string, unknown>)[column]),
      );
    }
    const pagedData = sliceRange
      ? rows.slice(sliceRange[0], sliceRange[1] + 1)
      : rows;
    return Promise.resolve({ ...result, data: pagedData }).then(
      onFulfilled,
      onRejected,
    );
  };
  return builder;
}

describe("yerel marka dizini", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("demo test ve kanitsiz markasiz urunleri dislar dogrulanmis ilce marka ciftini href ve siralamayla dondurur", async () => {
    const stores = [
      {
        id: "store-1",
        slug: "gercek-magaza",
        name: "Gercek Magaza",
        district_name: "Kadıköy",
        is_demo: false,
      },
      {
        id: "store-demo",
        slug: "demo-magaza",
        name: "Demo Magaza",
        district_name: "Kadıköy",
        is_demo: true,
      },
      {
        id: "store-test",
        slug: "test-magaza-abc",
        name: "Test Magaza",
        district_name: "Kadıköy",
        is_demo: false,
      },
      {
        id: "store-2",
        slug: "diger-magaza",
        name: "Diger Magaza",
        district_name: "Besiktas",
        is_demo: false,
      },
    ];

    const products = [
      {
        id: "p-1",
        store_id: "store-1",
        slug: "bosch-matkap",
        name: "Bosch Matkap",
        brand: "Bosch",
        source_type: "invoice",
        fatura_kanit: null,
      },
      {
        id: "p-2",
        store_id: "store-1",
        slug: "bosch-vidalama",
        name: "Bosch Vidalama",
        brand: "Bosch",
        source_type: "invoice",
        fatura_kanit: null,
      },
      {
        id: "p-3",
        store_id: "store-1",
        slug: "makita-testere",
        name: "Makita Testere",
        brand: "Makita",
        source_type: "manual",
        fatura_kanit: { sira: 1 },
      },
      {
        id: "p-4",
        store_id: "store-1",
        slug: "markasiz-urun",
        name: "Markasiz Urun",
        brand: "",
        source_type: "invoice",
        fatura_kanit: null,
      },
      {
        id: "p-5",
        store_id: "store-1",
        slug: "kanitsiz-urun",
        name: "Kanitsiz Urun",
        brand: "HayaliMarka",
        source_type: "manual",
        fatura_kanit: null,
      },
      {
        id: "p-6",
        store_id: "store-demo",
        slug: "demo-urun",
        name: "Demo Urun",
        brand: "Bosch",
        source_type: "invoice",
        fatura_kanit: null,
      },
      {
        id: "p-7",
        store_id: "store-test",
        slug: "test-urun",
        name: "Test Urun",
        brand: "Bosch",
        source_type: "invoice",
        fatura_kanit: null,
      },
      {
        id: "p-8",
        store_id: "store-2",
        slug: "dewalt-sarj",
        name: "Dewalt Sarj",
        brand: "DeWalt",
        source_type: "invoice",
        fatura_kanit: null,
      },
    ];

    const queries: Record<string, QueryBuilder> = {
      stores: createQueryBuilder({ data: stores, error: null }),
      products: createQueryBuilder({ data: products, error: null }),
    };

    mocks.from.mockImplementation((table: string) => queries[table]);

    const sonuc = await getAktifYerelMarkaBaglantilari();

    expect(mocks.from).toHaveBeenCalledWith("stores");
    expect(mocks.from).toHaveBeenCalledWith("products");
    expect(queries.stores.eq).toHaveBeenCalledWith("is_published", true);
    expect(queries.stores.eq).toHaveBeenCalledWith("is_demo", false);
    expect(queries.products.eq).toHaveBeenCalledWith("is_active", true);
    expect(queries.products.eq).toHaveBeenCalledWith("is_visible", true);

    expect(sonuc).toEqual([
      {
        ilceAdi: "Kadıköy",
        ilceSlug: "kadikoy",
        markaAdi: "Bosch",
        markaSlug: "bosch",
        href: "/kesfet/yerel/kadikoy/bosch",
        urunSayisi: 2,
      },
      {
        ilceAdi: "Besiktas",
        ilceSlug: "besiktas",
        markaAdi: "DeWalt",
        markaSlug: "dewalt",
        href: "/kesfet/yerel/besiktas/dewalt",
        urunSayisi: 1,
      },
      {
        ilceAdi: "Kadıköy",
        ilceSlug: "kadikoy",
        markaAdi: "Makita",
        markaSlug: "makita",
        href: "/kesfet/yerel/kadikoy/makita",
        urunSayisi: 1,
      },
    ]);

    expect(sonuc.some((item) => item.markaSlug === "hayalimarka")).toBe(false);
    expect(sonuc.some((item) => item.ilceSlug === "" || item.markaSlug === "")).toBe(false);
  });

  it("sorgu hatasinda bos dizi dondurur", async () => {
    const queries: Record<string, QueryBuilder> = {
      stores: createQueryBuilder({ data: [], error: { message: "db down" } }),
      products: createQueryBuilder({ data: [], error: null }),
    };

    mocks.from.mockImplementation((table: string) => queries[table]);

    const sonuc = await getAktifYerelMarkaBaglantilari();

    expect(sonuc).toEqual([]);
  });

  it("1000+ ürün ve 200+ mağaza olduğunda sayfaliOku ile parçalayarak tüm markaları toplar", async () => {
    const stores = Array.from({ length: 205 }, (_, i) => ({
      id: `store-${i + 1}`,
      slug: `magaza-${i + 1}`,
      name: `Mağaza ${i + 1}`,
      district_name: "Kadıköy",
      is_demo: false,
    }));
    const products = Array.from({ length: 1005 }, (_, i) => ({
      id: `p-${i + 1}`,
      store_id: `store-${(i % 205) + 1}`,
      slug: `bosch-urun-${i + 1}`,
      name: `Bosch Ürün ${i + 1}`,
      brand: "Bosch",
      source_type: "invoice",
      fatura_kanit: { ok: true },
    }));

    const storeBuilder = createQueryBuilder({ data: stores, error: null });
    const productBuilder = createQueryBuilder({ data: products, error: null });

    mocks.from.mockImplementation((table: string) =>
      table === "stores" ? storeBuilder : productBuilder,
    );

    const sonuc = await getAktifYerelMarkaBaglantilari();

    expect(productBuilder.in).toHaveBeenCalledTimes(2);
    expect(productBuilder.range).toHaveBeenCalledWith(0, 999);
    expect(sonuc).toEqual([
      {
        ilceAdi: "Kadıköy",
        ilceSlug: "kadikoy",
        markaAdi: "Bosch",
        markaSlug: "bosch",
        href: "/kesfet/yerel/kadikoy/bosch",
        urunSayisi: 1005,
      },
    ]);
  });
});
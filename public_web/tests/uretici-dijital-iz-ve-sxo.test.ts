import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  webVitalsCallback: null as null | ((metric: { id: string; name: string; value: number; rating?: string }) => void),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: mocks.from,
  },
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => unknown) => loader,
}));

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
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

vi.mock("next/web-vitals", () => ({
  useReportWebVitals: (cb: (metric: { id: string; name: string; value: number; rating?: string }) => void) => {
    mocks.webVitalsCallback = cb;
  },
}));

import {
  getAktifUreticiMarkaOzetleri,
  getUreticiMarkaDetayi,
} from "@/lib/ureticiDijitalIzDizini";
import UreticiMarkaPage, {
  generateMetadata as markaGenerateMetadata,
} from "@/app/(site)/marka/[markaSlug]/page";
import {
  WebVitalsReporter,
  sendWebVitalToGtag,
} from "@/components/analytics/WebVitalsReporter";

type QueryResult = {
  data: unknown[];
  error: null | { message: string };
};

interface QueryBuilder {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  in: ReturnType<typeof vi.fn>;
  range: ReturnType<typeof vi.fn>;
  then: PromiseLike<QueryResult>["then"];
}

function createQueryBuilder(result: QueryResult): QueryBuilder {
  const builder = {} as QueryBuilder;
  builder.select = vi.fn(() => builder);
  builder.eq = vi.fn(() => builder);
  builder.in = vi.fn(() => builder);
  builder.range = vi.fn(() => builder);
  builder.then = (onFulfilled, onRejected) =>
    Promise.resolve(result).then(onFulfilled, onRejected);
  return builder;
}

const STORES = [
  {
    id: "store-1",
    slug: "kadikoy-yapi-market",
    name: "Kadıköy Yapı Market",
    district_name: "Kadıköy",
    province_name: "İstanbul",
    neighborhood_name: "Caferağa",
    address: "Mühürdar Cad. No: 42",
    is_demo: false,
  },
  {
    id: "store-2",
    slug: "besiktas-hirdavat",
    name: "Beşiktaş Hırdavat",
    district_name: "Beşiktaş",
    province_name: "İstanbul",
    neighborhood_name: "Sinanpaşa",
    address: "Çarşı Cad. No: 18",
    is_demo: false,
  },
  {
    id: "store-demo",
    slug: "demo-magaza",
    name: "Demo Yapı",
    district_name: "Kadıköy",
    province_name: "İstanbul",
    neighborhood_name: null,
    address: "Demo Sok. No: 1",
    is_demo: true,
  },
  {
    id: "store-test",
    slug: "test-magaza-1",
    name: "Test Mağaza",
    district_name: "Kadıköy",
    province_name: "İstanbul",
    neighborhood_name: null,
    address: "Test Sok. No: 2",
    is_demo: false,
  },
];

const PRODUCTS = [
  {
    id: "p-1",
    store_id: "store-1",
    slug: "bosch-gbh-2-26-matkap",
    name: "Bosch GBH 2-26 Matkap",
    brand: "Bosch",
    price_amount: 4200,
    currency: "TRY",
    stock_status: "stokta",
    stock_quantity: 5,
    source_type: "invoice",
    fatura_kanit: {
      kaynakSayfa: "https://www.bosch-professional.com/tr/tr/products/gbh-2-26",
      toptanci: "GİZLİ TOPTANCI A.Ş.",
      vkn: "1234567890",
      ettn: "550e8400-e29b-41d4-a716-446655440000",
      unit_price: 2900,
    },
    image_urls: ["https://cdn.vixrex.com/products/bosch-gbh-2-26.webp"],
    metadata: {
      manufacturerSource: {
        url: "https://www.bosch-professional.com/tr/tr/products/gbh-2-26",
        verificationStatus: "verified",
      },
    },
    is_active: true,
    is_visible: true,
  },
  {
    id: "p-2",
    store_id: "store-2",
    slug: "bosch-gbh-2-26-kirici-delici",
    name: "Bosch GBH 2-26 Matkap",
    brand: "Bosch",
    price_amount: 4350,
    currency: "TRY",
    stock_status: "stokta",
    stock_quantity: 3,
    source_type: "invoice",
    fatura_kanit: { ok: true },
    image_urls: ["https://cdn.vixrex.com/products/bosch-gbh-2-26-b.webp"],
    metadata: null,
    is_active: true,
    is_visible: true,
  },
  {
    id: "p-3",
    store_id: "store-1",
    slug: "gorselsiz-makita",
    name: "Makita DDF482",
    brand: "Makita",
    price_amount: 3100,
    currency: "TRY",
    stock_status: "stokta",
    stock_quantity: 2,
    source_type: "invoice",
    fatura_kanit: { ok: true },
    image_urls: [],
    metadata: null,
    is_active: true,
    is_visible: true,
  },
  {
    id: "p-4",
    store_id: "store-1",
    slug: "kanitsiz-dewalt",
    name: "DeWalt DCD771",
    brand: "DeWalt",
    price_amount: 2950,
    currency: "TRY",
    stock_status: "stokta",
    stock_quantity: 4,
    source_type: "manual",
    fatura_kanit: null,
    image_urls: ["https://cdn.vixrex.com/products/dewalt.webp"],
    metadata: null,
    is_active: true,
    is_visible: true,
  },
  {
    id: "p-5",
    store_id: "store-demo",
    slug: "demo-bosch",
    name: "Demo Bosch",
    brand: "Bosch",
    price_amount: 1500,
    currency: "TRY",
    stock_status: "stokta",
    stock_quantity: 1,
    source_type: "invoice",
    fatura_kanit: { ok: true },
    image_urls: ["https://cdn.vixrex.com/products/demo.webp"],
    metadata: null,
    is_active: true,
    is_visible: true,
  },
  {
    id: "p-6",
    store_id: "store-test",
    slug: "test-bosch",
    name: "Test Bosch",
    brand: "Bosch",
    price_amount: 1600,
    currency: "TRY",
    stock_status: "stokta",
    stock_quantity: 1,
    source_type: "invoice",
    fatura_kanit: { ok: true },
    image_urls: ["https://cdn.vixrex.com/products/test.webp"],
    metadata: null,
    is_active: true,
    is_visible: true,
  },
  {
    id: "p-7",
    store_id: "store-1",
    slug: "tekli-izeltas",
    name: "İzeltaş Kombine Pense TR330006100519786457841326 1234567890",
    brand: "İzeltaş",
    price_amount: 450,
    currency: "TRY",
    stock_status: "stokta",
    stock_quantity: 10,
    source_type: "invoice",
    fatura_kanit: { ok: true },
    image_urls: ["https://cdn.vixrex.com/products/izeltas-pense.webp"],
    metadata: null,
    is_active: true,
    is_visible: true,
  },
];

describe("Üretici Dijital İz ve SXO Core Web Vitals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.webVitalsCallback = null;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("Kural 20: yalnızca fatura-kanıtlı ve görselli gerçek mağaza ürünlerini alır; görselsiz, kanıtsız, demo ve test kayıtlarını eler", async () => {
    const storeQuery = createQueryBuilder({ data: STORES, error: null });
    const productQuery = createQueryBuilder({ data: PRODUCTS, error: null });
    mocks.from.mockImplementation((table: string) =>
      table === "stores" ? storeQuery : productQuery,
    );

    const ozetler = await getAktifUreticiMarkaOzetleri();
    const markaSluglari = ozetler.map((m) => m.markaSlug);

    expect(markaSluglari).toEqual(["bosch", "izeltas"]);
    expect(markaSluglari).not.toContain("makita");
    expect(markaSluglari).not.toContain("dewalt");

    const storeSelectArg = String(storeQuery.select.mock.calls[0]?.[0] ?? "");
    const productSelectArg = String(productQuery.select.mock.calls[0]?.[0] ?? "");
    expect(storeSelectArg).not.toContain("*");
    expect(productSelectArg).not.toContain("*");
    expect(productSelectArg).not.toContain("unit_price");
    expect(productSelectArg).not.toContain("toptanci");
  });

  it("aynı ürünü satan birden fazla esnafı tek üretici markası altında ayrı satış noktaları ve açık adresleriyle kümeler", async () => {
    const storeQuery = createQueryBuilder({ data: STORES, error: null });
    const productQuery = createQueryBuilder({ data: PRODUCTS, error: null });
    mocks.from.mockImplementation((table: string) =>
      table === "stores" ? storeQuery : productQuery,
    );

    const detay = await getUreticiMarkaDetayi("bosch");

    expect(detay).not.toBeNull();
    expect(detay?.markaAdi).toBe("Bosch");
    expect(detay?.resmiSiteUrl).toBe("https://www.bosch-professional.com");
    expect(detay?.magazaSayisi).toBe(2);
    expect(detay?.ilceSayisi).toBe(2);
    expect(detay?.urunSayisi).toBe(2);
    expect(detay?.ilceDagilimi.map((i) => i.yerelHref)).toEqual([
      "/kesfet/yerel/besiktas/bosch",
      "/kesfet/yerel/kadikoy/bosch",
    ]);
    expect(detay?.satisNoktalari).toHaveLength(2);
    expect(detay?.satisNoktalari.map((s) => s.acikAdres)).toEqual(
      expect.arrayContaining([
        "Mühürdar Cad. No: 42, Kadıköy, İstanbul",
        "Çarşı Cad. No: 18, Beşiktaş, İstanbul",
      ]),
    );
    expect(detay?.urunGruplari).toHaveLength(1);
    expect(detay?.urunGruplari[0]?.fiyatAraligiYazisi).toBe("4.200,00 ₺ – 4.350,00 ₺");
    expect(detay?.urunGruplari[0]?.teklifler.map((t) => t.urunHref)).toEqual([
      "/v/kadikoy-yapi-market/urun/bosch-gbh-2-26-matkap",
      "/v/besiktas-hirdavat/urun/bosch-gbh-2-26-kirici-delici",
    ]);
    expect(detay?.urunGruplari[0]?.teklifler[0]?.durumEtiketi).toBe("Mağazada Rafta Hazır");
  });

  it("Kural 32: toptancı, VKN, TCKN, IBAN, ETTN ve alış fiyatı bilgileri çıktıya ve sayfaya sızmaz", async () => {
    const storeQuery = createQueryBuilder({ data: STORES, error: null });
    const productQuery = createQueryBuilder({ data: PRODUCTS, error: null });
    mocks.from.mockImplementation((table: string) =>
      table === "stores" ? storeQuery : productQuery,
    );

    const bosch = await getUreticiMarkaDetayi("bosch");
    const izeltas = await getUreticiMarkaDetayi("izeltas");
    const html = renderToStaticMarkup(
      await UreticiMarkaPage({ params: Promise.resolve({ markaSlug: "bosch" }) }),
    );
    const izeltasHtml = renderToStaticMarkup(
      await UreticiMarkaPage({ params: Promise.resolve({ markaSlug: "izeltas" }) }),
    );

    const birlesik = JSON.stringify({ bosch, izeltas }) + html + izeltasHtml;
    expect(birlesik).not.toContain("GİZLİ TOPTANCI");
    expect(birlesik).not.toContain("1234567890");
    expect(birlesik).not.toContain("550e8400-e29b-41d4-a716-446655440000");
    expect(birlesik).not.toContain("TR330006100519786457841326");
    expect(birlesik).not.toContain("2900");
    expect(birlesik.toLocaleLowerCase("tr-TR")).not.toContain("yapay zeka");
    expect(birlesik.toLocaleLowerCase("tr-TR")).not.toContain("gemini");
  });

  it("/marka/[markaSlug] metadata, ince içerik robots ve JSON-LD @graph sözleşmesini sağlar", async () => {
    const storeQuery = createQueryBuilder({ data: STORES, error: null });
    const productQuery = createQueryBuilder({ data: PRODUCTS, error: null });
    mocks.from.mockImplementation((table: string) =>
      table === "stores" ? storeQuery : productQuery,
    );

    const boschMeta = await markaGenerateMetadata({
      params: Promise.resolve({ markaSlug: "bosch" }),
    });
    expect(boschMeta.robots).toEqual({ index: true, follow: true });
    expect(boschMeta.alternates?.canonical).toBe("/marka/bosch");

    const inceMeta = await markaGenerateMetadata({
      params: Promise.resolve({ markaSlug: "izeltas" }),
    });
    expect(inceMeta.robots).toEqual({ index: false, follow: true });
    expect(inceMeta.alternates?.canonical).toBeUndefined();

    const html = renderToStaticMarkup(
      await UreticiMarkaPage({ params: Promise.resolve({ markaSlug: "bosch" }) }),
    );

    expect(html).toContain("Üretici Resmî Web Sitesi");
    expect(html).toContain('href="https://www.bosch-professional.com"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('href="/kesfet/yerel/kadikoy/bosch"');
    expect(html).toContain('href="/kesfet/yerel/besiktas/bosch"');
    expect(html).toContain('href="/v/kadikoy-yapi-market/urun/bosch-gbh-2-26-matkap"');
    expect(html).toContain("Mağazada Rafta Hazır");
    expect(html).toContain('"@type":"Brand"');
    expect(html).toContain('"@type":"Organization"');
    expect(html).toContain('"sameAs":["https://www.bosch-professional.com"]');
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain('"@type":"ItemList"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain("https://schema.org/InStoreOnly");
  });

  it("olmayan veya boş marka için null döner ve sayfa/metadata notFound tetikler", async () => {
    const storeQuery = createQueryBuilder({ data: STORES, error: null });
    const productQuery = createQueryBuilder({ data: PRODUCTS, error: null });
    mocks.from.mockImplementation((table: string) =>
      table === "stores" ? storeQuery : productQuery,
    );

    expect(await getUreticiMarkaDetayi("")).toBeNull();
    expect(await getUreticiMarkaDetayi("olmayan-marka")).toBeNull();

    await expect(
      markaGenerateMetadata({ params: Promise.resolve({ markaSlug: "olmayan-marka" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(
      UreticiMarkaPage({ params: Promise.resolve({ markaSlug: "olmayan-marka" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.notFound).toHaveBeenCalledTimes(2);
  });

  it("WebVitalsReporter: window.gtag yokken sıfır hata ve sıfır dış ağ çağrısı yapar", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubGlobal("window", {});

    const markup = renderToStaticMarkup(createElement(WebVitalsReporter));
    expect(markup).toBe("");
    expect(mocks.webVitalsCallback).not.toBeNull();

    expect(() =>
      mocks.webVitalsCallback?.({
        id: "v4-lcp-1",
        name: "LCP",
        value: 1840.2,
        rating: "good",
      }),
    ).not.toThrow();

    expect(
      sendWebVitalToGtag({
        id: "v4-inp-1",
        name: "INP",
        value: 112,
        rating: "good",
      }),
    ).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("WebVitalsReporter: izinli window.gtag varken Core Web Vitals metriklerini non_interaction ile iletir", () => {
    const gtagSpy = vi.fn();
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-TEST123");
    vi.stubGlobal("window", {
      gtag: gtagSpy,
      "ga-disable-G-TEST123": false,
    });

    renderToStaticMarkup(createElement(WebVitalsReporter));

    mocks.webVitalsCallback?.({ id: "m-lcp", name: "LCP", value: 2100.4, rating: "good" });
    mocks.webVitalsCallback?.({ id: "m-cls", name: "CLS", value: 0.045, rating: "good" });
    mocks.webVitalsCallback?.({ id: "m-inp", name: "INP", value: 98, rating: "good" });
    mocks.webVitalsCallback?.({ id: "m-fcp", name: "FCP", value: 950, rating: "good" });
    mocks.webVitalsCallback?.({ id: "m-ttfb", name: "TTFB", value: 180, rating: "good" });
    mocks.webVitalsCallback?.({ id: "m-other", name: "UNKNOWN", value: 10 });

    expect(gtagSpy).toHaveBeenCalledTimes(5);
    expect(gtagSpy).toHaveBeenNthCalledWith(1, "event", "LCP", {
      value: 2100,
      metric_id: "m-lcp",
      metric_value: 2100.4,
      metric_rating: "good",
      non_interaction: true,
    });
    expect(gtagSpy).toHaveBeenNthCalledWith(2, "event", "CLS", {
      value: 45,
      metric_id: "m-cls",
      metric_value: 0.045,
      metric_rating: "good",
      non_interaction: true,
    });

    (window as unknown as Record<string, unknown>)["ga-disable-G-TEST123"] = true;
    expect(
      sendWebVitalToGtag({ id: "m-disabled", name: "LCP", value: 1200 }),
    ).toBe(false);
    expect(gtagSpy).toHaveBeenCalledTimes(5);
  });

  it("0 TL kuralı: GEMINI_API_KEY varken bile getUreticiMarkaDetayi canlı Gemini isteği atmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const storeQuery = createQueryBuilder({ data: STORES, error: null });
    const productQuery = createQueryBuilder({ data: PRODUCTS, error: null });
    mocks.from.mockImplementation((table: string) =>
      table === "stores" ? storeQuery : productQuery,
    );

    const detay = await getUreticiMarkaDetayi("bosch");

    expect(detay).not.toBeNull();
    expect(detay?.kurumsalItibar?.kaynak).toBe("sayisal_gercek");
    expect(detay?.kurumsalItibar?.sayisalGercekler.magazaSayisi).toBe(2);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

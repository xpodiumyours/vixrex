import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

vi.mock("@/lib/canliVitrinSenkron", () => ({
  useCanliVitrinSenkron: () => {},
}));

import { OwnerKatalogAsistani } from "@/components/owner/OwnerKatalogAsistani";
import { OwnerProductManager, type OwnerProduct } from "@/components/owner/OwnerProductManager";
import { VitrinimEditor } from "@/components/owner/VitrinimEditor";

const YAYINDA_URUN: OwnerProduct = {
  id: "urun-1",
  slug: "cam-bardak",
  name: "Cam Bardak",
  description: "El yapımı cam bardak",
  price_text: "120 TL",
  image_urls: null,
  category_id: null,
  stock_status: "Mevcut",
  stock_quantity: 3,
  is_active: true,
  is_visible: true,
  source_type: "manual",
};

const GIZLI_URUN: OwnerProduct = {
  ...YAYINDA_URUN,
  id: "urun-2",
  slug: "gizli-urun",
  name: "Gizli Ürün",
  is_visible: false,
};

const PASIF_URUN: OwnerProduct = {
  ...YAYINDA_URUN,
  id: "urun-3",
  slug: "pasif-urun",
  name: "Pasif Ürün",
  is_active: false,
};

const BELIRSIZ_URUN: OwnerProduct = {
  ...YAYINDA_URUN,
  id: "urun-4",
  slug: "belirsiz-urun",
  name: "Belirsiz Ürün",
  is_visible: null,
};

const PROJEKSIYON_URUNU: OwnerProduct = {
  id: "urun-projeksiyon",
  slug: "projeksiyon-urun",
  name: "Projeksiyon Ürünü",
  description: "El yapımı cam bardak",
  price_text: "120 TL",
  image_urls: null,
  category_id: null,
  stock_status: "Mevcut",
  stock_quantity: 3,
  is_visible: true,
  source_type: "manual",
};

interface YoneticiProps {
  storeSlug: string;
  products: OwnerProduct[];
  categories: Array<{ id: string; name: string; product_template_key?: string | null }>;
  storePublished?: boolean;
  onRefresh: () => Promise<void>;
}

function yoneticiHtml(props: YoneticiProps): string {
  return renderToStaticMarkup(createElement(OwnerProductManager, props));
}

function seoFetch(seoYaniti: () => Response | Promise<Response>) {
  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/owner-seo-refresh") return seoYaniti();
    if (url.startsWith("/api/product-categories")) {
      return new Response(JSON.stringify({ categories: [] }), { status: 200 });
    }
    return new Response("Not Found", { status: 404 });
  });
}

function temelYoneticiProps(ek: Partial<YoneticiProps> = {}): YoneticiProps {
  return {
    storeSlug: "test-vitrin",
    products: [YAYINDA_URUN],
    categories: [],
    storePublished: true,
    onRefresh: async () => {},
    ...ek,
  };
}

function asistaniHtml(ekProps: { onVitrinYenile?: () => void; vitrinYenileniyor?: boolean } = {}) {
  return renderToStaticMarkup(
    createElement(OwnerKatalogAsistani, {
      onFaturaCikar: () => {},
      onBaslikOnerileri: () => {},
      ...ekProps,
    }),
  );
}

const VITRIN_STORE = {
  slug: "test-vitrin",
  name: "Test Vitrini",
  is_published: true,
  products: [YAYINDA_URUN],
  product_categories: [],
};

function vitrinimHtml(
  store: typeof VITRIN_STORE,
  ek: { isCreationMode?: boolean } = {},
): string {
  return renderToStaticMarkup(
    createElement(VitrinimEditor, {
      store,
      initialDraft: {},
      onRefresh: async () => {},
      ...ek,
    }),
  );
}

interface YakalananAsistanProps {
  onVitrinYenile?: () => Promise<void>;
  vitrinYenileniyor?: boolean;
}

async function yakalananYenilemeIsleyicisi(
  props: YoneticiProps,
): Promise<YakalananAsistanProps> {
  vi.resetModules();
  let yakalanan: YakalananAsistanProps | null = null;
  vi.doMock("@/components/owner/OwnerKatalogAsistani", () => ({
    OwnerKatalogAsistani: (p: YakalananAsistanProps) => {
      yakalanan = p;
      return createElement(
        "button",
        { type: "button" },
        "Vitrinimi Ürünlerime Göre Yenile",
      );
    },
  }));
  const tazeModul = await import("@/components/owner/OwnerProductManager");
  renderToStaticMarkup(createElement(tazeModul.OwnerProductManager, props));
  expect(yakalanan).not.toBeNull();
  return yakalanan as unknown as YakalananAsistanProps;
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("OwnerKatalogAsistani vitrin yenile butonu", () => {
  it("onVitrinYenile verildiğinde açıklayıcı metni ve iki butonu mobilde alt alta, sm ve üstünde yan yana gösterir", () => {
    const html = asistaniHtml({ onVitrinYenile: () => {} });

    expect(html).toContain(
      "Fatura fotoğrafı yükleyerek yeni ürün ekleyebilir veya faturasız eklediğin güncel raflarına göre vitrin tanıtımını, SSS, blog ve Google başlıklarını tek tıkla yenileyebilirsin.",
    );
    expect(html).toContain("mt-3 grid gap-2 sm:grid-cols-2");
    expect(html).toContain("Fatura fotoğrafını yükle");
    expect(html).toContain("Vitrinimi Ürünlerime Göre Yenile");
    expect(html).toContain("border-[#147DFF]/50");
    expect(html).toContain("text-[#F7FBFF]");
    expect(html).not.toMatch(/#E8A87C|#0c0d10|#15171c|#38A0E4/);
  });

  it("onVitrinYenile verilmediğinde mevcut tek butonlu görünümü korur", () => {
    const html = asistaniHtml();

    expect(html).not.toContain("Vitrinimi Ürünlerime Göre Yenile");
    expect(html).not.toContain("sm:grid-cols-2");
    expect(html).toContain("Fotoğrafı yükle. Kartlar hazırlanır. Satış fiyatını yazıp yayınlarsın.");
    expect(html).toContain("Vixrex önerileri");
  });

  it("yenileme sürerken iki butonu kilitler ve yükleniyor metnini gösterir", () => {
    const html = asistaniHtml({ onVitrinYenile: () => {}, vitrinYenileniyor: true });

    expect(html).toContain("Vitrin yenileniyor…");
    expect(html.match(/disabled=""/g) ?? []).toHaveLength(2);
  });
});

describe("OwnerProductManager vitrin yenile görünürlüğü", () => {
  it("yayında ve görünür ürünü olan mağazada yenile butonunu gösterir", () => {
    const html = yoneticiHtml(temelYoneticiProps());

    expect(html).toContain("Vitrinimi Ürünlerime Göre Yenile");
  });

  it("görünür ürünü olmayan mağazada butonu gizler ve tek butonlu görünüme döner", () => {
    const html = yoneticiHtml(temelYoneticiProps({ products: [GIZLI_URUN] }));

    expect(html).not.toContain("Vitrinimi Ürünlerime Göre Yenile");
    expect(html).toContain("Fotoğrafı yükle. Kartlar hazırlanır.");
  });

  it("yalnız pasif ürünü olan mağazada butonu gizler", () => {
    const html = yoneticiHtml(temelYoneticiProps({ products: [PASIF_URUN] }));

    expect(html).not.toContain("Vitrinimi Ürünlerime Göre Yenile");
  });

  it("is_visible belirsiz ürünü olan mağazada butonu gizler", () => {
    const html = yoneticiHtml(temelYoneticiProps({ products: [BELIRSIZ_URUN] }));

    expect(html).not.toContain("Vitrinimi Ürünlerime Göre Yenile");
  });

  it("is_active projeksiyonda yokken is_visible true ise butonu gösterir", () => {
    const html = yoneticiHtml(temelYoneticiProps({ products: [PROJEKSIYON_URUNU] }));

    expect(html).toContain("Vitrinimi Ürünlerime Göre Yenile");
    expect(
      yoneticiHtml(
        temelYoneticiProps({ products: [{ ...PROJEKSIYON_URUNU, is_visible: false }] }),
      ),
    ).not.toContain("Vitrinimi Ürünlerime Göre Yenile");
    expect(
      yoneticiHtml(
        temelYoneticiProps({ products: [{ ...PROJEKSIYON_URUNU, is_visible: undefined }] }),
      ),
    ).not.toContain("Vitrinimi Ürünlerime Göre Yenile");
    expect(
      yoneticiHtml(temelYoneticiProps({ products: [PASIF_URUN] })),
    ).not.toContain("Vitrinimi Ürünlerime Göre Yenile");
  });

  it("vitrin yayında değilse butonu gizler", () => {
    const html = yoneticiHtml(temelYoneticiProps({ storePublished: false }));

    expect(html).not.toContain("Vitrinimi Ürünlerime Göre Yenile");
  });
});

describe("VitrinimEditor hızlı katalog yenile butonu", () => {
  it("yalnız yayında, oluşturma modunda değilken ve görünür ürün varken gösterir", () => {
    expect(vitrinimHtml(VITRIN_STORE)).toContain("Vitrinimi Ürünlerime Göre Yenile");
    expect(vitrinimHtml({ ...VITRIN_STORE, is_published: false })).not.toContain(
      "Vitrinimi Ürünlerime Göre Yenile",
    );
    expect(vitrinimHtml({ ...VITRIN_STORE, products: [GIZLI_URUN] })).not.toContain(
      "Vitrinimi Ürünlerime Göre Yenile",
    );
    expect(vitrinimHtml({ ...VITRIN_STORE, products: [PASIF_URUN] })).not.toContain(
      "Vitrinimi Ürünlerime Göre Yenile",
    );
    expect(vitrinimHtml({ ...VITRIN_STORE, products: [BELIRSIZ_URUN] })).not.toContain(
      "Vitrinimi Ürünlerime Göre Yenile",
    );
    expect(vitrinimHtml(VITRIN_STORE, { isCreationMode: true })).not.toContain(
      "Vitrinimi Ürünlerime Göre Yenile",
    );
  });

  it("is_active projeksiyonda yokken is_visible true ise butonu gösterir, değilse gizler", () => {
    expect(vitrinimHtml({ ...VITRIN_STORE, products: [PROJEKSIYON_URUNU] })).toContain(
      "Vitrinimi Ürünlerime Göre Yenile",
    );
    expect(
      vitrinimHtml({
        ...VITRIN_STORE,
        products: [{ ...PROJEKSIYON_URUNU, is_visible: false }],
      }),
    ).not.toContain("Vitrinimi Ürünlerime Göre Yenile");
    expect(
      vitrinimHtml({
        ...VITRIN_STORE,
        products: [{ ...PROJEKSIYON_URUNU, is_visible: undefined }],
      }),
    ).not.toContain("Vitrinimi Ürünlerime Göre Yenile");
    expect(vitrinimHtml({ ...VITRIN_STORE, products: [PASIF_URUN] })).not.toContain(
      "Vitrinimi Ürünlerime Göre Yenile",
    );
  });

  it("butonu Vixrex mavisi kapsayıcı sınıflarıyla render eder", () => {
    const html = vitrinimHtml(VITRIN_STORE);

    expect(html).toContain("border-[#147DFF]/55");
    expect(html).toContain("bg-[#112448]");
    expect(html).not.toMatch(/#E8A87C|#0c0d10|#15171c|#38A0E4/);
  });
});

describe("OwnerProductManager vitrin yenile etkileşimi", () => {
  it("tıklanınca /api/owner-seo-refresh POST edilir ve ürünler tazelenir", async () => {
    const fetchMock = seoFetch(
      () => new Response(JSON.stringify({ tamam: true, slug: "test-vitrin" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const onRefresh = vi.fn(async () => {});

    const handler = await yakalananYenilemeIsleyicisi(
      temelYoneticiProps({ onRefresh }),
    );
    await handler.onVitrinYenile?.();

    const seoIstekleri = fetchMock.mock.calls.filter(
      ([url]) => String(url) === "/api/owner-seo-refresh",
    );
    expect(seoIstekleri).toHaveLength(1);
    const [, init] = seoIstekleri[0]!;
    expect(init?.method).toBe("POST");
    const headers = new Headers(init?.headers as HeadersInit | undefined);
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(init?.body))).toEqual({ slug: "test-vitrin" });
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("API 429 hatasında ürünleri tazelemez", async () => {
    const hataMesaji = "Günlük yenileme hakkın doldu. Yarın tekrar deneyebilirsin.";
    const fetchMock = seoFetch(
      () => new Response(JSON.stringify({ hata: hataMesaji }), { status: 429 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const onRefresh = vi.fn(async () => {});

    const handler = await yakalananYenilemeIsleyicisi(
      temelYoneticiProps({ onRefresh }),
    );
    await handler.onVitrinYenile?.();

    expect(
      fetchMock.mock.calls.filter(([url]) => String(url) === "/api/owner-seo-refresh"),
    ).toHaveLength(1);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("yenileme sürerken ikinci tıklama ikinci istek açmaz", async () => {
    let seoYanitiCoz: (cevap: Response) => void = () => {};
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/owner-seo-refresh") {
        return new Promise<Response>((resolve) => {
          seoYanitiCoz = resolve;
        });
      }
      return Promise.resolve(
        new Response(JSON.stringify({ categories: [] }), { status: 200 }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const onRefresh = vi.fn(async () => {});

    const handler = await yakalananYenilemeIsleyicisi(
      temelYoneticiProps({ onRefresh }),
    );
    const isleyici = handler.onVitrinYenile ?? (async () => {});
    const ilk = isleyici();
    const ikinci = isleyici();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(
      fetchMock.mock.calls.filter(([url]) => String(url) === "/api/owner-seo-refresh"),
    ).toHaveLength(1);

    seoYanitiCoz(new Response(JSON.stringify({ tamam: true }), { status: 200 }));
    await Promise.all([ilk, ikinci]);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  mode: "passthrough" as "passthrough" | "manual",
  stateIndex: 0,
  stateValues: {} as Record<number, unknown>,
  stateSetters: {} as Record<number, ReturnType<typeof vi.fn>>,
  effects: [] as Array<() => void | (() => void)>,
  rpc: vi.fn(),
  satirlar: new Map<number, Record<string, unknown>>(),
  mevcutUrunler: new Map<string, Record<string, unknown>>(),
  mevcutOku: vi.fn(),
  medya: vi.fn(),
  yayin: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      if (m.mode !== "manual") return actual.useState(initial);
      const index = m.stateIndex++;
      const hasOverride = Object.hasOwn(m.stateValues, index);
      const value = hasOverride
        ? m.stateValues[index]
        : typeof initial === "function"
          ? (initial as () => unknown)()
          : initial;
      const setter = vi.fn((next: unknown) => {
        m.stateValues[index] =
          typeof next === "function"
            ? (next as (prev: unknown) => unknown)(m.stateValues[index] ?? value)
            : next;
      });
      m.stateSetters[index] = setter;
      return [value, setter];
    },
    useEffect(effect: () => void | (() => void)) {
      if (m.mode !== "manual") return actual.useEffect(effect, []);
      m.effects.push(effect);
    },
    useSyncExternalStore<T>(
      _subscribe: (onStoreChange: () => void) => () => void,
      getSnapshot: () => T,
    ) {
      return getSnapshot();
    },
  };
});

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/v/ornek-magaza",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
      className: typeof props.className === "string" ? props.className : undefined,
    }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "owner-cookie" }) }),
}));
vi.mock("next/link", () => ({
  default: (props: { href: string; children?: ReactNode; className?: string }) =>
    createElement("a", { href: props.href, className: props.className }, props.children),
}));
vi.mock("@/lib/cookieConsent", () => ({
  parseConsentSnapshot: () => ({ analytics: true, marketing: false }),
  readConsent: () => ({ analytics: true, marketing: false }),
  readConsentSnapshot: () => JSON.stringify({ analytics: true, marketing: false }),
  subscribeToConsent: () => () => undefined,
  subscribeToCookiePreferencesOpen: () => () => undefined,
  writeConsent: vi.fn(),
}));
vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: () => ({ storeId: "store-1" }),
}));
vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: vi.fn(async () => true),
}));
vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    rpc: m.rpc,
    from: (table: string) => {
      if (table === "stores") {
        const q = {
          select: () => q,
          eq: () => q,
          single: async () => ({
            data: { id: "store-1", edit_token: "token-1", name: "Yün Evi" },
            error: null,
          }),
        };
        return q;
      }
      if (table === "products") {
        let urunId = "";
        const q = {
          select: () => q,
          eq: (col: string, val: string) => {
            if (col === "id") urunId = val;
            return q;
          },
          maybeSingle: async () => ({
            data: m.mevcutUrunler.get(urunId) ?? null,
            error: null,
          }),
        };
        return q;
      }
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => ({
          data: { id: "kat-1", name: "El Örgü İpi", product_template_key: "generic" },
          error: null,
        }),
        then: (ok: (v: unknown) => unknown) =>
          Promise.resolve({
            data: [{ id: "kat-1", name: "El Örgü İpi", product_template_key: "generic" }],
            error: null,
          }).then(ok),
      };
      return q;
    },
  }),
}));
vi.mock("@/lib/faturaUrunBaglantisi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/faturaUrunBaglantisi")>()),
  satiriDogrula: async (_admin: unknown, _storeId: string, kimlik: { satirSirasi: number }) =>
    m.satirlar.get(kimlik.satirSirasi) ?? null,
  mevcutUrunuOku: m.mevcutOku,
}));
vi.mock("@/lib/productCoreServer", () => ({
  createRichCoreProduct: m.create,
  updateRichCoreProduct: m.update,
  publishInvoiceProduct: m.yayin,
}));
vi.mock("@/lib/productIntake", () => ({
  urunGirdisiniHazirla: async ({ govde }: { govde: Record<string, unknown> }) => ({
    durum: "hazir",
    girdi: {
      name: String(govde.name ?? ""),
      description: String(govde.description ?? ""),
      priceText: String(govde.priceText ?? ""),
      priceAmount: 199,
      categoryId: String(govde.categoryId ?? ""),
      imageUrls: Array.isArray(govde.imageUrls) ? [...(govde.imageUrls as string[])] : [],
      brand: (govde.brand as string | null) ?? null,
      barcode: (govde.barcode as string | null) ?? null,
      stockQuantity: typeof govde.stockQuantity === "number" ? govde.stockQuantity : 5,
      stockStatus: "Mevcut",
      metadata: (govde.metadata as Record<string, unknown>) ?? {},
      variants: Array.isArray(govde.variants) ? [...(govde.variants as Array<Record<string, unknown>>)] : [],
    },
  }),
}));
vi.mock("@/lib/productImagePolicy", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/productImagePolicy")>()),
  FATURA_MIN_PRODUCT_IMAGES: 1,
  yonetilenUrunGorseliMi: (url: string) =>
    url.startsWith("https://cdn.vixrex.com/") ||
    url.includes("/storage/v1/object/public/shelf-images/"),
}));
vi.mock("@/lib/faturaGorsel", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/faturaGorsel")>()),
  kaynakGorselleriniHazirla: m.medya,
  sayfaGorselAlanAdlari: async () => [],
}));
vi.mock("@/lib/vitrinYayinDogrula", () => ({
  tuketicideGorunenler: async () => null,
  vitrinOnbelleginiYenile: vi.fn(),
}));
vi.mock("@/components/VitrinCartDock", () => ({
  default: () => null,
}));

import { faturaUrunBasliginiZenginlestir } from "@/lib/faturaUrunIcerigi";
import { POST as batchPost } from "@/app/api/products/batch/route";
import ProductCatalog from "@/app/v/[slug]/ProductCatalog";
import { FaturaKartGorseli, yenidenDenemeGorselUrl } from "@/components/owner/FaturaKartGorseli";

function resetManual(values: Record<number, unknown> = {}) {
  m.mode = "manual";
  m.stateIndex = 0;
  m.stateValues = { ...values };
  m.stateSetters = {};
  m.effects = [];
}

function collectElements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(collectElements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...collectElements(node.props.children as ReactNode)];
}

const originalWindow = globalThis.window;

beforeEach(() => {
  vi.clearAllMocks();
  m.mode = "passthrough";
  m.satirlar.clear();
  m.mevcutUrunler.clear();
  m.rpc.mockImplementation(async (_name: string, args: { p_line_id: string }) => ({
    data: {
      success: true,
      id: `urun-${args.p_line_id}`,
      slug: `urun-${args.p_line_id}`,
      created: false,
      kayit: "guncellendi",
    },
    error: null,
  }));
  m.mevcutOku.mockResolvedValue({ id: "urun-1", gorunur: false });
  m.medya.mockImplementation(async (args: { adaylar: string[]; kaynakSayfa: string }) => ({
    gorseller: args.adaylar.map((u, i) => ({
      url: `https://cdn.vixrex.com/yun-evi/products/fatura/yeni-${i}.webp`,
      kaynakGorsel: u,
      kaynakSayfa: args.kaynakSayfa,
      genislik: 1000,
      yukseklik: 1000,
    })),
    reddedilenler: [],
    altyapiSorunu: false,
  }));
  m.yayin.mockResolvedValue({ success: true, id: "urun-1" });
});

afterEach(() => {
  if (originalWindow === undefined) {
    Reflect.deleteProperty(globalThis, "window");
  } else {
    globalThis.window = originalWindow;
  }
});

describe("Yol 1 — 1) SQL göçü owner catalog zengin alanlar ve güvenlik", () => {
  it("yeni migration 5 zengin sütunu, SECURITY DEFINER ve GRANT/REVOKE kapılarını taşır", () => {
    const sql = readFileSync(
      resolve(__dirname, "../../supabase/migrations/20261202173000_owner_catalog_zengin_alanlar.sql"),
      "utf-8",
    );
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.get_owner_catalog_for_session");
    expect(sql).toContain("SECURITY DEFINER");
    expect(sql).toContain("SET search_path = pg_catalog, public, extensions");
    expect(sql).toContain("'stock_quantity', p.stock_quantity");
    expect(sql).toContain("'brand', p.brand");
    expect(sql).toContain("'barcode', p.barcode");
    expect(sql).toContain("'variants', p.variants");
    expect(sql).toContain("'metadata', p.metadata");
    expect(sql).toContain(
      "REVOKE ALL ON FUNCTION public.get_owner_catalog_for_session(text) FROM PUBLIC;",
    );
    expect(sql).toContain(
      "GRANT EXECUTE ON FUNCTION public.get_owner_catalog_for_session(text) TO anon, authenticated, service_role;",
    );
    expect(sql).toContain("NOTIFY pgrst, 'reload schema';");

    const pageSource = readFileSync(resolve(__dirname, "../src/app/v/[slug]/page.tsx"), "utf-8");
    for (const field of [
      "p.stock_quantity",
      "p.brand",
      "p.barcode",
      "p.variants",
      "p.metadata",
    ]) {
      expect(pageSource).toContain(field);
    }
  });
});

describe("Yol 1 — 2) Deterministik başlık zenginleştirme ve ProductCatalog yansıması", () => {
  it("varyant ve ölçüyü temiz ekler, tekrarı ve genel yer tutucuları atlar, 140 sınırı aşmaz", () => {
    expect(faturaUrunBasliginiZenginlestir("", { varyant: "55 Beyaz" })).toBe("");
    expect(
      faturaUrunBasliginiZenginlestir("Alize Puffy El Örgü İpliği", {
        varyant: "55 Beyaz",
        beden: "100 g",
      }),
    ).toBe("Alize Puffy El Örgü İpliği — 55 Beyaz (100 g)");
    expect(
      faturaUrunBasliginiZenginlestir("Alize Puffy El Örgü İpliği", {
        varyant: "55 Beyaz",
      }),
    ).toBe("Alize Puffy El Örgü İpliği — 55 Beyaz");
    expect(
      faturaUrunBasliginiZenginlestir("Alize Puffy El Örgü İpliği", {
        gramaj: "100 g",
      }),
    ).toBe("Alize Puffy El Örgü İpliği (100 g)");
    expect(
      faturaUrunBasliginiZenginlestir("Alize Puffy 55 Beyaz El Örgü İpi 100 g", {
        varyant: "55 Beyaz",
        beden: "100 g",
      }),
    ).toBe("Alize Puffy 55 Beyaz El Örgü İpi 100 g");
    expect(
      faturaUrunBasliginiZenginlestir("Alize Puffy 100g", { gramaj: "100 g" }),
    ).toBe("Alize Puffy 100g");
    expect(
      faturaUrunBasliginiZenginlestir("Alize Atlet", { beden: "L" }),
    ).toBe("Alize Atlet (L)");
    expect(
      faturaUrunBasliginiZenginlestir("Alize Atlet L", { beden: "L" }),
    ).toBe("Alize Atlet L");
    expect(
      faturaUrunBasliginiZenginlestir("Alize Puffy", {
        varyant: "Standart",
        beden: "Tek Beden",
      }),
    ).toBe("Alize Puffy");
    expect(
      faturaUrunBasliginiZenginlestir("Alize Puffy", { varyant: "tek renk" }),
    ).toBe("Alize Puffy");

    const uzunAd = "A".repeat(128);
    const sonuc = faturaUrunBasliginiZenginlestir(uzunAd, {
      varyant: "Çok Uzun Renk Kodu 999",
      gramaj: "100 g",
    });
    expect(sonuc.length).toBeLessThanOrEqual(140);
    expect(sonuc).toBe(`${uzunAd} (100 g)`);
  });

  it("ProductCatalog lunaInvoice kartlarında zengin başlığı h3, aria-label ve alt içinde gösterir", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "yun-evi",
        storeName: "Yün Evi",
        isOwner: true,
        categoryMap: [],
        products: [
          {
            id: "p-1",
            slug: "p-1",
            name: "Alize Puffy El Örgü İpliği",
            price: "110 TL",
            priceAmount: 110,
            imageUrls: ["https://cdn.vixrex.com/yun-evi/products/fatura/p1.webp"],
            isVisible: false,
            metadata: {
              lunaInvoice: true,
              attributes: [
                { key: "variant", label: "Varyant", value: "55 Beyaz" },
                { key: "netQuantity", label: "Gramaj / hacim", value: "100 g" },
              ],
            },
          },
          {
            id: "p-2",
            slug: "p-2",
            name: "Manuel Ürün",
            price: "90 TL",
            priceAmount: 90,
            imageUrls: ["https://cdn.vixrex.com/yun-evi/products/fatura/p2.webp"],
            isVisible: true,
            metadata: {
              attributes: [{ key: "variant", label: "Varyant", value: "Mavi" }],
            },
          },
        ],
      }),
    );

    expect(html).toContain("Alize Puffy El Örgü İpliği — 55 Beyaz (100 g)");
    expect(html).toContain(
      'aria-label="Alize Puffy El Örgü İpliği — 55 Beyaz (100 g) ürününü hızlı incele"',
    );
    expect(html).toContain("Manuel Ürün");
    expect(html).not.toContain("Manuel Ürün — Mavi");
  });
});

describe("Yol 1 — 3) batch/route.ts hızlandırma, telif kanıtı koruma ve 5'li paralellik", () => {
  const DEPO_URL = "https://cdn.vixrex.com/yun-evi/products/fatura/puffy-55.webp";
  const ESNAF_YENI_URL = "https://cdn.vixrex.com/yun-evi/products/esnaf-ek.webp";
  const URETICI_URL = "https://alize.com.tr/img/puffy-55.jpg";

  it("kayıtlı depo görseli ve telif kanıtı varken dış indirmeyi atlar, gorselKaynaklari ve zengin başlığı korur", async () => {
    const kanitKaynagi = [
      {
        depoUrl: DEPO_URL,
        kaynakGorsel: URETICI_URL,
        kaynakSayfa: "https://alize.com.tr/puffy",
      },
    ];
    m.mevcutUrunler.set("urun-mevcut-1", {
      id: "urun-mevcut-1",
      image_urls: [DEPO_URL],
      fatura_kanit: {
        gorselDurumu: "depoda",
        gorselKaynaklari: kanitKaynagi,
      },
    });
    m.satirlar.set(0, {
      satirId: "satir-0",
      sonuc: "kanitli",
      urunId: "urun-mevcut-1",
      izinliGorseller: new Set([URETICI_URL]),
      alisBirimFiyati: 55,
      varyant: "55 Beyaz",
      beden: "100 g",
      katalog: {
        resmiAd: "Alize Puffy El Örgü İpliği",
        aciklama: "Yumuşak örgü ipi",
        marka: "Alize",
        kaynak: "https://alize.com.tr/puffy",
        gorseller: [URETICI_URL],
      },
    });

    const req = new NextRequest("http://localhost/api/products/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        slug: "yun-evi",
        products: [
          {
            name: "Alize Puffy El Örgü İpliği",
            priceText: "110 TL",
            stockQuantity: 10,
            sourceType: "invoice",
            kartDurumu: "kanitli",
            ownerApproved: true,
            yayinIstegi: false,
            imageUrls: [DEPO_URL],
            islemKimligi: "11111111-1111-4111-8111-111111111111",
            satirSirasi: 0,
          },
        ],
      }),
    });

    const res = await batchPost(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.taslak).toBe(1);
    expect(m.medya).not.toHaveBeenCalled();
    expect(m.rpc).toHaveBeenCalledWith(
      "save_invoice_product",
      expect.objectContaining({
        p_product: expect.objectContaining({
          name: "Alize Puffy El Örgü İpliği — 55 Beyaz (100 g)",
          imageUrls: [DEPO_URL],
        }),
        p_evidence: expect.objectContaining({
          gorselDurumu: "depoda",
          gorselKaynaklari: kanitKaynagi,
        }),
      }),
    );
  });

  it("yeni esnaf görseli eklendiğinde veya mevcut telif kanıtı boşken faturaUrunGorselleriniAktar çağrılır", async () => {
    m.mevcutUrunler.set("urun-mevcut-2", {
      id: "urun-mevcut-2",
      image_urls: [DEPO_URL],
      fatura_kanit: {
        gorselDurumu: "depoda",
        gorselKaynaklari: [{ depoUrl: DEPO_URL, kaynakGorsel: URETICI_URL, }],
      },
    });
    m.satirlar.set(0, {
      satirId: "satir-esnaf",
      sonuc: "kanitli",
      urunId: "urun-mevcut-2",
      izinliGorseller: new Set([URETICI_URL]),
      alisBirimFiyati: 55,
      varyant: "",
      beden: "",
      katalog: {
        resmiAd: "Alize Puffy",
        aciklama: "Açıklama",
        marka: "Alize",
        kaynak: "https://alize.com.tr/puffy",
        gorseller: [URETICI_URL],
      },
    });

    const esnafReq = new NextRequest("http://localhost/api/products/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        slug: "yun-evi",
        products: [
          {
            name: "Alize Puffy",
            priceText: "110 TL",
            stockQuantity: 10,
            sourceType: "invoice",
            kartDurumu: "kanitli",
            ownerApproved: true,
            yayinIstegi: false,
            imageUrls: [ESNAF_YENI_URL],
            islemKimligi: "11111111-1111-4111-8111-111111111111",
            satirSirasi: 0,
          },
        ],
      }),
    });
    await batchPost(esnafReq);
    expect(m.medya).toHaveBeenCalledTimes(1);

    m.medya.mockClear();
    m.mevcutUrunler.set("urun-kanitsiz", {
      id: "urun-kanitsiz",
      image_urls: [DEPO_URL],
      fatura_kanit: { gorselDurumu: "depoda", gorselKaynaklari: [] },
    });
    m.satirlar.set(0, {
      satirId: "satir-kanitsiz",
      sonuc: "kanitli",
      urunId: "urun-kanitsiz",
      izinliGorseller: new Set([URETICI_URL]),
      alisBirimFiyati: 55,
      varyant: "",
      beden: "",
      katalog: {
        resmiAd: "Alize Puffy",
        aciklama: "Açıklama",
        marka: "Alize",
        kaynak: "https://alize.com.tr/puffy",
        gorseller: [URETICI_URL],
      },
    });

    const kanitsizReq = new NextRequest("http://localhost/api/products/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        slug: "yun-evi",
        products: [
          {
            name: "Alize Puffy",
            priceText: "110 TL",
            stockQuantity: 10,
            sourceType: "invoice",
            kartDurumu: "kanitli",
            ownerApproved: true,
            yayinIstegi: false,
            imageUrls: [DEPO_URL],
            islemKimligi: "11111111-1111-4111-8111-111111111111",
            satirSirasi: 0,
          },
        ],
      }),
    });
    await batchPost(kanitsizReq);
    expect(m.medya).toHaveBeenCalledTimes(1);
  });

  it("8 ürünlük batch en fazla 5 eşzamanlı işçiyle çalışır ve satirlar kesinlikle sira sırasıyla döner", async () => {
    let aktif = 0;
    let maksAktif = 0;

    m.rpc.mockImplementation(async (_name: string, args: { p_line_id: string }) => {
      aktif += 1;
      maksAktif = Math.max(maksAktif, aktif);
      const sira = Number(args.p_line_id.replace("satir-", ""));
      await new Promise((r) => setTimeout(r, (8 - sira) * 5));
      aktif -= 1;
      return {
        data: {
          success: true,
          id: `urun-${sira}`,
          slug: `urun-${sira}`,
          created: false,
          kayit: "guncellendi",
        },
        error: null,
      };
    });

    const products = Array.from({ length: 8 }, (_, i) => {
      const depoUrl = `https://cdn.vixrex.com/yun-evi/products/fatura/p-${i}.webp`;
      m.mevcutUrunler.set(`urun-${i}`, {
        id: `urun-${i}`,
        image_urls: [depoUrl],
        fatura_kanit: {
          gorselDurumu: "depoda",
          gorselKaynaklari: [{ depoUrl, kaynakGorsel: URETICI_URL, }],
        },
      });
      m.satirlar.set(i, {
        satirId: `satir-${i}`,
        sonuc: "kanitli",
        urunId: `urun-${i}`,
        izinliGorseller: new Set([URETICI_URL]),
        alisBirimFiyati: 50 + i,
        varyant: `${10 + i} Renk`,
        beden: "100 g",
        katalog: {
          resmiAd: `Ürün ${i}`,
          aciklama: "Açıklama",
          marka: "Alize",
          kaynak: `https://alize.com.tr/u-${i}`,
          gorseller: [URETICI_URL],
        },
      });
      return {
        name: `Ürün ${i}`,
        priceText: "100 TL",
        stockQuantity: 5,
        sourceType: "invoice",
        kartDurumu: "kanitli",
        ownerApproved: true,
        yayinIstegi: false,
        imageUrls: [depoUrl],
        islemKimligi: "11111111-1111-4111-8111-111111111111",
        satirSirasi: i,
      };
    });

    const req = new NextRequest("http://localhost/api/products/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug: "yun-evi", products }),
    });
    const body = await (await batchPost(req)).json();

    expect(maksAktif).toBeGreaterThan(1);
    expect(maksAktif).toBeLessThanOrEqual(5);
    expect(body.toplam).toBe(8);
    expect(body.taslak).toBe(8);
    expect(body.satirlar.map((s: { sira: number }) => s.sira)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});

describe("Yol 1 — 4) FaturaKartGorseli SSR, 2x retry, unmount cleanup ve Tekrar dene", () => {
  const SRC = "https://cdn.vixrex.com/yun-evi/products/fatura/test.webp";

  it("yenidenDenemeGorselUrl query parametresini güvenle ekler", () => {
    expect(yenidenDenemeGorselUrl(SRC, 0)).toBe(SRC);
    expect(yenidenDenemeGorselUrl(SRC, 1)).toBe(`${SRC}?_r=1`);
    expect(yenidenDenemeGorselUrl(`${SRC}?v=2`, 2)).toBe(`${SRC}?v=2&_r=2`);
  });

  it("ilk render SSR çıktısında mevcut fatura-kart-gorsel sınıflarını korur", () => {
    m.mode = "passthrough";
    const html = renderToStaticMarkup(
      createElement(FaturaKartGorseli, { src: SRC, alt: "Alize Puffy" }),
    );
    expect(html).toContain('class="fatura-kart-gorsel w-full h-full object-contain"');
    expect(html).toContain(SRC);
  });

  it("onError 600ms ve 1500ms gecikmeyle 2 kez dener, temizler, sonra fallback + Tekrar dene gösterir", () => {
    const timers: Array<{ fn: () => void; ms: number; id: number }> = [];
    const cleared: number[] = [];
    let nextId = 1;
    globalThis.window = {
      setTimeout: (fn: () => void, ms: number) => {
        const id = nextId++;
        timers.push({ fn, ms, id });
        return id;
      },
      clearTimeout: (id: number) => {
        cleared.push(id);
      },
    } as unknown as Window & typeof globalThis;

    resetManual({ 0: SRC, 1: 0, 2: 0, 3: null, 4: false });
    const ilkTree = FaturaKartGorseli({ src: SRC, alt: "Alize Puffy" });
    const ilkImg = collectElements(ilkTree)[0];
    expect(ilkImg.props.src).toBe(SRC);
    (ilkImg.props.onError as () => void)();
    expect(m.stateSetters[3]).toHaveBeenCalledWith(1);

    resetManual({ 0: SRC, 1: 0, 2: 0, 3: 1, 4: false });
    FaturaKartGorseli({ src: SRC, alt: "Alize Puffy" });
    const cleanup1 = m.effects[0]();
    expect(timers[0]?.ms).toBe(600);
    timers[0].fn();
    expect(m.stateSetters[1]).toHaveBeenCalledWith(1);
    expect(m.stateSetters[3]).toHaveBeenCalledWith(null);
    if (typeof cleanup1 === "function") cleanup1();
    expect(cleared).toContain(timers[0].id);

    resetManual({ 0: SRC, 1: 1, 2: 0, 3: null, 4: false });
    const ikinciTree = FaturaKartGorseli({ src: SRC, alt: "Alize Puffy" });
    const ikinciImg = collectElements(ikinciTree)[0];
    expect(ikinciImg.props.src).toBe(`${SRC}?_r=1`);
    (ikinciImg.props.onError as () => void)();
    expect(m.stateSetters[3]).toHaveBeenCalledWith(2);

    resetManual({ 0: SRC, 1: 1, 2: 0, 3: 2, 4: false });
    FaturaKartGorseli({ src: SRC, alt: "Alize Puffy" });
    m.effects[0]();
    expect(timers[1]?.ms).toBe(1500);

    resetManual({ 0: SRC, 1: 2, 2: 0, 3: null, 4: false });
    const ucuncuTree = FaturaKartGorseli({ src: SRC, alt: "Alize Puffy" });
    const ucuncuImg = collectElements(ucuncuTree)[0];
    expect(ucuncuImg.props.src).toBe(`${SRC}?_r=2`);
    (ucuncuImg.props.onError as () => void)();
    expect(m.stateSetters[4]).toHaveBeenCalledWith(true);

    resetManual({ 0: SRC, 1: 2, 2: 0, 3: null, 4: true });
    const fallbackTree = FaturaKartGorseli({ src: SRC, alt: "Alize Puffy" });
    const fallbackElements = collectElements(fallbackTree);
    const retryBtn = fallbackElements.find((el) => el.type === "button");
    expect(retryBtn).toBeDefined();
    expect(retryBtn?.props.children).toBe("Tekrar dene");
    (retryBtn!.props.onClick as () => void)();
    expect(m.stateSetters[4]).toHaveBeenCalledWith(false);
    expect(m.stateSetters[1]).toHaveBeenCalledWith(0);
    expect(m.stateSetters[2]).toHaveBeenCalled();
  });
});

describe("Yol 1 - 5) VitrinProfileView sahte bas harf dairesi basmaz ve CookieBanner left-3 konumu", () => {
  it("VitrinProfileView bos storeName icin bas harf dairesi uretmez", async () => {
    const { default: VitrinProfileView } = await import("@/app/v/[slug]/VitrinProfileView");
    const html = renderToStaticMarkup(
      createElement(VitrinProfileView, {
        storeName: "",
        storeSlug: "ornek-magaza",
        kategori: "Giyim",
        businessType: "Butik",
        status: "Açık",
        logoUrl: null,
        heroImage: "",
        description: "",
        corporateBio: null,
        address: null,
        workingHoursToday: null,
        workingHoursWeek: [],
        googleBusinessLink: null,
        publicUrl: "https://example.com/v/ornek-magaza",
        whatsappUrl: null,
        instagramUrl: null,
        mapsUrl: null,
        mapsEmbedUrl: null,
        profile: {
          id: "giyim",
          label: "Giyim",
          family: "product",
          sectionTitle: "Ürünler",
          ctaLabel: "Ürün Sor",
          primaryActions: [],
        },
        collections: [],
        productCount: 0,
        sectionVisibility: null,
        provinceName: null,
        districtName: null,
        neighborhoodName: null,
        galleryItems: [],
        marketplaceLinks: [],
        articles: [],
        catalog: createElement("div", null, "Katalog"),
      }),
    );
    expect(html).not.toMatch(/>\s*V\s*<\/span>/);
  });

  it("CookieBanner yeniden duzenleme dugmesi sol altta durur", async () => {
    const { CookieBanner } = await import("@/components/cookie-consent/CookieBanner");
    const html = renderToStaticMarkup(createElement(CookieBanner));
    expect(html).toContain("fixed bottom-2 left-3");
    expect(html).not.toContain("left-1/2 -translate-x-1/2");
  });
});
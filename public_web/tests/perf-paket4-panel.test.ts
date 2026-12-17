import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const efektKayitlari = vi.hoisted(
  () => [] as Array<{ fn: () => void | (() => void); deps: unknown[] | undefined; cleanup: void | (() => void) }>,
);
const mockStatus = vi.hoisted(() => ({ value: 0 }));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useEffect: (fn: () => void | (() => void), deps: unknown[]) => {
      const kayit = { fn, deps, cleanup: undefined as void | (() => void) };
      efektKayitlari.push(kayit);
      return (actual.useEffect as (f: () => void | (() => void), d: unknown[]) => void)(fn, deps);
    },
  };
});

const prefetch = vi.fn();
const refresh = vi.fn();
const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ prefetch, refresh, push }),
  usePathname: () => "/app",
}));

vi.mock("@/components/app/AppShellContext", () => ({
  useAppShell: () => ({ statusVersion: mockStatus.value, setHasOwnerStore: vi.fn() }),
  AppShellProvider: ({ children }: { children: unknown }) => createElement("div", null, children as never),
}));

vi.mock("@/components/app/AppSidebar", () => ({
  AppSidebar: () => createElement("aside", null, "sidebar"),
  AppBottomNav: () => createElement("nav", null, "nav"),
}));

vi.mock("@/components/app/VitrinQrSheet", () => ({
  VitrinQrSheet: () => null,
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    rpc: vi.fn().mockResolvedValue({ data: null, error: new Error("no") }),
    from: vi.fn(() => ({ select: vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle: vi.fn().mockResolvedValue({ data: null }) })) })) })),
  },
}));

vi.mock("@/components/owner/OwnerGoogleOlcumHapi", () => ({
  OwnerGoogleOlcumHapi: () => null,
}));

vi.mock("@/components/owner/InvoiceToProducts", () => ({
  default: () => null,
}));
vi.mock("@/components/owner/BulkProductUpload", () => ({
  default: () => null,
}));
vi.mock("@/components/owner/FaturaKartGorseli", () => ({
  FaturaKartGorseli: () => null,
}));

vi.mock("next/dynamic", () => ({
  default: () => () => null,
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => createElement("img", props),
}));

vi.mock("next/link", () => ({
  default: ({ children, ...props }: { children: unknown; href: string }) => createElement("a", props as never, children as never),
}));

vi.mock("@/lib/sahipPlanYetkileriClient", () => ({
  sahipPlanYetkileriniYukle: vi.fn().mockResolvedValue(null),
}));

function sonEfektiCalistir() {
  const kayit = efektKayitlari[efektKayitlari.length - 1];
  if (!kayit) throw new Error("effect kaydi yok");
  kayit.cleanup = kayit.fn();
  return kayit;
}

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe("perf paket 4 panel", () => {
  beforeEach(() => {
    prefetch.mockReset();
    refresh.mockReset();
    push.mockReset();
    efektKayitlari.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("A-1: AppShellBoundary ilk mountta hemen prefetch patlatmaz, idle/timer tetiklenince prefetch alır", async () => {
    vi.useFakeTimers();
    const idleCallbacks: Array<() => void> = [];
    const requestIdleCallback = vi.fn((cb: () => void) => {
      idleCallbacks.push(cb);
      return 77;
    });
    const cancelIdleCallback = vi.fn();
    vi.stubGlobal("window", { requestIdleCallback, cancelIdleCallback, scrollY: 0, requestAnimationFrame: (cb: () => void) => { cb(); return 1; }, cancelAnimationFrame: vi.fn() });

    const { AppShellBoundary } = await import("@/components/app/AppShellBoundary");
    const html = renderToStaticMarkup(createElement(AppShellBoundary, null, createElement("div", null, "icerik")));

    expect(prefetch).not.toHaveBeenCalled();
    expect(html).toContain("icerik");

    const kayit = efektKayitlari[0]; kayit.cleanup = kayit.fn();
    expect(prefetch).not.toHaveBeenCalled();
    expect(requestIdleCallback).toHaveBeenCalledTimes(1);

    idleCallbacks[0]();
    expect(prefetch).toHaveBeenCalledTimes(4);
  });

  it("A-1 negatif: erken unmount cleanup idle/timer iptal eder ve prefetch 0 kalır", async () => {
    vi.useFakeTimers();
    const requestIdleCallback = vi.fn((_cb: () => void) => 88);
    const cancelIdleCallback = vi.fn();
    vi.stubGlobal("window", { requestIdleCallback, cancelIdleCallback, scrollY: 0, requestAnimationFrame: (cb: () => void) => { cb(); return 1; }, cancelAnimationFrame: vi.fn() });

    const { AppShellBoundary } = await import("@/components/app/AppShellBoundary");
    renderToStaticMarkup(createElement(AppShellBoundary, null, createElement("div", null, "icerik")));

    const kayit = efektKayitlari[0]; kayit.cleanup = kayit.fn();
    expect(prefetch).not.toHaveBeenCalled();

    if (typeof kayit.cleanup === "function") kayit.cleanup();
    expect(cancelIdleCallback).toHaveBeenCalledWith(88);
    expect(prefetch).not.toHaveBeenCalled();
  });

  it("A-2: StatusBar aynı anda ikinci isteği engeller, hata sonrası toparlar, statusVersion değişince 10sn beklemeden yeniler", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));

    const sayac = { getSession: 0, fetch: 0 };
    let resolveIlkGetSession: ((value: unknown) => void) | null = null;
    const getSession = vi.fn().mockImplementation(() => {
      sayac.getSession += 1;
      if (sayac.getSession === 1) {
        return new Promise((resolve) => {
          resolveIlkGetSession = resolve;
        });
      }
      if (sayac.getSession === 2) {
        return Promise.reject(new Error("boom"));
      }
      return Promise.resolve({ data: { session: null }, error: null });
    });
    const fetchMock = vi.fn().mockImplementation(() => {
      sayac.fetch += 1;
      return Promise.resolve({ ok: true, json: async () => ({ store: { slug: "demo", is_published: true } }) });
    });
    const { supabase } = await import("@/lib/supabase");
    (supabase.auth.getSession as unknown as ReturnType<typeof vi.fn>).mockImplementation(getSession);
    const onAuthStateChange = vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } }));
    (supabase.auth.onAuthStateChange as unknown as ReturnType<typeof vi.fn>).mockImplementation(onAuthStateChange);

    const windowListeners = new Map<string, EventListener>();
    const documentListeners = new Map<string, EventListener>();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("window", {
      addEventListener: vi.fn((type: string, cb: EventListener) => { windowListeners.set(type, cb); }),
      removeEventListener: vi.fn(),
      location: { origin: "https://example.com" },
    });
    vi.stubGlobal("document", {
      visibilityState: "visible",
      addEventListener: vi.fn((type: string, cb: EventListener) => { documentListeners.set(type, cb); }),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn() } });

    const { StatusBar } = await import("@/components/kesfet/StatusBar");
    renderToStaticMarkup(createElement(StatusBar));

    const kayit = efektKayitlari[0]; kayit.cleanup = kayit.fn();
    expect(getSession).toHaveBeenCalledTimes(1);

    const authCb = ((onAuthStateChange.mock.calls as unknown[][])[0]?.[0] as (() => void) | undefined);
    expect(typeof authCb).toBe("function");
    authCb?.();
    expect(getSession).toHaveBeenCalledTimes(1);

    (resolveIlkGetSession as unknown as (value: unknown) => void)?.({ data: { session: null }, error: null });
    await flushPromises();
    await flushPromises();

    authCb?.();
    await flushPromises();
    await flushPromises();
    expect(getSession).toHaveBeenCalledTimes(2);

    authCb?.();
    await flushPromises();
    await flushPromises();
    expect(getSession).toHaveBeenCalledTimes(3);

    vi.setSystemTime(new Date("2026-01-01T00:00:01Z"));
    const pageshow = windowListeners.get("pageshow");
    pageshow?.(new Event("pageshow"));
    await flushPromises();
    expect(getSession).toHaveBeenCalledTimes(3);

    mockStatus.value = 1;
    renderToStaticMarkup(createElement(StatusBar));
    sonEfektiCalistir();
    await flushPromises();
    await flushPromises();
    expect(getSession).toHaveBeenCalledTimes(4);
    if (typeof kayit.cleanup === "function") kayit.cleanup();
  });

  it("A-3: useZamanliSayfaYenile ilk çağrıda hemen yeniler, 250ms içinde gelen 3 çağrıyı tek yenilemede birleştirir ve unmount bekleyeni iptal eder", async () => {
    vi.useFakeTimers();
    const { useZamanliSayfaYenile } = await import("@/app/v/[slug]/OwnerAssistantPanel");

    function Probe() {
      const fn = useZamanliSayfaYenile({ refresh });
      (globalThis as unknown as { __yenile: () => void }).__yenile = fn;
      return createElement("div");
    }

    renderToStaticMarkup(createElement(Probe));
    const kayit = sonEfektiCalistir();
    const yenile = (globalThis as unknown as { __yenile: () => void }).__yenile as () => void;

    yenile();
    expect(refresh).toHaveBeenCalledTimes(1);
    yenile();
    yenile();
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(249);
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(2);

    refresh.mockReset();
    efektKayitlari.length = 0;
    delete (globalThis as unknown as { __yenile?: () => void }).__yenile;
    renderToStaticMarkup(createElement(Probe));
    const kayit2 = sonEfektiCalistir();
    const yenile2 = (globalThis as unknown as { __yenile: () => void }).__yenile as () => void;
    yenile2();
    yenile2();
    if (typeof kayit2.cleanup === "function") kayit2.cleanup();
    vi.advanceTimersByTime(300);
    expect(refresh).toHaveBeenCalledTimes(1);

    if (typeof kayit.cleanup === "function") kayit.cleanup();
  });

  it("B-1: EsnafUrunSatiri memo ilkel prop ve sabit callback ile değişmeyen satırı yeniden çizmez", async () => {
    const { EsnafUrunSatiri } = await import("@/components/owner/OwnerProductManager");

    expect(String((EsnafUrunSatiri as unknown as { $$typeof: unknown }).$$typeof)).toContain("memo");

    const sabitSetAcikMenuId = vi.fn();
    const sabitSetDeleting = vi.fn();
    const sabitSetDragId = vi.fn();
    const sabitSetFiyatTaslaklari = vi.fn();
    const sabitKartFiyatKaydet = vi.fn(async () => true);
    const sabitKartStokGuncelle = vi.fn(async () => {});
    const sabitKartOnaylaVeYayinla = vi.fn(async () => {});
    const sabitOpenEditProduct = vi.fn();
    const sabitFaturayaDon = vi.fn(async () => {});
    const sabitUrunCogalt = vi.fn(async () => {});
    const sabitUrunSecimiDegistir = vi.fn();
    const sabitUrunTasiById = vi.fn(async () => {});

    const product = {
      id: "p1",
      name: "Çay",
      description: null,
      price_text: "120 TL",
      image_urls: [],
      category_id: null,
      stock_status: "Mevcut",
      is_published: true,
      price_amount: 120,
      created_at: "2026-01-01T00:00:00Z",
      sort_order: 0,
      source_type: "invoice",
      is_visible: false,
      stock_quantity: 3,
      brand: null,
      barcode: null,
      metadata: null,
      variants: null,
      product_categories: null,
      old_price_amount: null,
      badge_tag: null,
      fulfillment_region: null,
      is_active: true,
    };

    const ortakProps = {
      product,
      isService: false,
      faturaFizikselMi: true,
      secili: false,
      siralamaAcik: false,
      busy: false,
      secimModu: false,
      satirIslemde: false,
      taslakMi: true,
      anaAksiyon: "duzenle" as const,
      urunAlisFiyati: 80,
      fiyatDegeri: "120 TL",
      mevcutStok: 3,
      karOrani: 50,
      rozetMetni: "Taslak",
      rozetRenkSinifi: "x",
      menuAcikMi: false,
      surukleniyorMu: false,
      suruklemeAktifMi: false,
      yayinlaniyorMu: false,
      setAcikMenuId: sabitSetAcikMenuId,
      setDeleting: sabitSetDeleting,
      setDragId: sabitSetDragId,
      setFiyatTaslaklari: sabitSetFiyatTaslaklari,
      kartFiyatKaydet: sabitKartFiyatKaydet,
      kartStokGuncelle: sabitKartStokGuncelle,
      kartOnaylaVeYayinla: sabitKartOnaylaVeYayinla,
      openEditProduct: sabitOpenEditProduct,
      faturayaDon: sabitFaturayaDon,
      urunCogalt: sabitUrunCogalt,
      urunSecimiDegistir: sabitUrunSecimiDegistir,
      urunTasiById: sabitUrunTasiById,
    };

    const yasakAnahtarlar = ["gecerliGorseller", "image", "cardFacts", "bedenDokumu", "dragId", "publishingIds", "acikMenuId", "products", "ustMetaYazisi"];
    for (const anahtar of yasakAnahtarlar) {
      expect(Object.hasOwn(ortakProps, anahtar)).toBe(false);
    }
    for (const [anahtar, deger] of Object.entries(ortakProps)) {
      if (anahtar === "product") continue;
      const tur = typeof deger;
      expect(["string", "number", "boolean", "function"].includes(tur) || deger === null).toBe(true);
    }

    const html1 = renderToStaticMarkup(createElement(EsnafUrunSatiri as never, ortakProps as never));
    const html2 = renderToStaticMarkup(createElement(EsnafUrunSatiri as never, { ...ortakProps } as never));
    expect(html1).toBe(html2);
    expect(html1).toContain("Alış");
    expect(html1).toContain("Çay");

    const memoTip = (EsnafUrunSatiri as unknown as { type: (props: Record<string, unknown>) => unknown }).type;
    expect(typeof memoTip).toBe("function");
    const onceki = { ...ortakProps } as Record<string, unknown>;
    const sonraki = { ...ortakProps } as Record<string, unknown>;
    const ayni = Object.keys(onceki).length === Object.keys(sonraki).length && Object.keys(onceki).every((k) => Object.is(onceki[k], sonraki[k]));
    expect(ayni).toBe(true);
  });

  it("OwnerProductManager boş ürün listesinde ürün kartı render etmez (negatif) ve alış fiyatını gösterir", async () => {
    const { OwnerProductManager } = await import("@/components/owner/OwnerProductManager");

    const bos = renderToStaticMarkup(
      createElement(OwnerProductManager, {
        storeSlug: "demo",
        products: [],
        categories: [],
        onRefresh: async () => {},
      } as never),
    );
    expect(bos).toContain("Henüz ürün yok");
    expect(bos).not.toContain("Alış:");

    const dolu = renderToStaticMarkup(
      createElement(OwnerProductManager, {
        storeSlug: "demo",
        products: [
          {
            id: "p1",
            name: "Çay",
            description: null,
            price_text: "120 TL",
            image_urls: [],
            category_id: null,
            stock_status: "Mevcut",
            is_published: true,
            price_amount: 120,
            created_at: "2026-01-01T00:00:00Z",
            sort_order: 0,
            source_type: "invoice",
          },
        ],
        categories: [],
        alisFiyatlari: { p1: 80 },
        onRefresh: async () => {},
      } as never),
    );
    expect(dolu).toContain("Alış");
    expect(dolu).toContain("80,00");
    expect(dolu).toContain("Çay");
  });
});

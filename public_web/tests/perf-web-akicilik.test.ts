import * as ReactNamespace from "react";
import {
  Fragment,
  createElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const testMocks = vi.hoisted(() => ({
  searchParams: new URLSearchParams(),
  dynamicCalls: 0,
  dynamicRenderedProps: [] as Array<Record<string, unknown>>,
}));

vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<unknown>) => {
    void loader;
    return function DynamicMock(props: Record<string, unknown>) {
      testMocks.dynamicCalls += 1;
      testMocks.dynamicRenderedProps.push(props);
      return createElement("div", {
        "data-dynamic-mock": "true",
        "data-product-slug": typeof props.productSlug === "string" ? props.productSlug : "",
      });
    };
  },
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => testMocks.searchParams,
  usePathname: () => "/v/test-magaza",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
      className: String(props.className ?? ""),
    }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
  }) => createElement("a", { href, className }, children),
}));

vi.mock("@/components/VitrinCartDock", () => ({
  default: () => createElement("div", { "data-testid": "cart-dock" }),
}));

vi.mock("@/components/TrackedContactLink", () => ({
  TrackedDirectionsLink: ({ children, ...rest }: Record<string, unknown>) =>
    createElement("a", rest, children as ReactNode),
}));

vi.mock("@/components/TrackedWhatsAppLink", () => ({
  TrackedWhatsAppLink: ({ children, ...rest }: Record<string, unknown>) =>
    createElement("a", rest, children as ReactNode),
}));

vi.mock("@/components/owner/FaturaKartGorseli", () => ({
  FaturaKartGorseli: ({ alt }: { alt: string }) =>
    createElement("img", { alt, src: "https://cdn.example/img.webp" }),
}));

vi.mock("@/components/owner/OwnerKatalogAsistani", () => ({
  OwnerKatalogAsistani: () => createElement("div", { "data-testid": "katalog-asistani" }),
}));

vi.mock("@/components/owner/Fatura3DKristalSahne", () => ({
  Fatura3DKristalSahne: () => createElement("div", { "data-testid": "kristal-sahne" }),
}));

vi.mock("@/components/owner/FaturaCanliAkisPaneli", () => ({
  FaturaCanliAkisPaneli: () => createElement("div", { "data-testid": "canli-akis" }),
  VixrexVektorAsistanSahnesi: () => createElement("div", { "data-testid": "vektor-sahne" }),
}));

vi.mock("@/components/owner/FaturaDetayCekmecesi", () => ({
  FaturaDetayCekmecesi: () => createElement("div", { "data-testid": "detay-cekmecesi" }),
}));

vi.mock("@/components/owner/FaturaAkisBasligi", () => ({
  FaturaAkisBasligi: () => createElement("div", { "data-testid": "akis-basligi" }),
}));

vi.mock("@/components/owner/FaturaIslemSonucu", () => ({
  FaturaIslemSonucu: () => createElement("div", { "data-testid": "islem-sonucu" }),
}));

import { SpotlightGuide } from "@/app/v/[slug]/components/SpotlightGuide";
import ProductCatalog from "@/app/v/[slug]/ProductCatalog";
import {
  OwnerProductManager,
  kartSatisFiyatiHazirla,
  type OwnerProduct,
} from "@/components/owner/OwnerProductManager";
import InvoiceToProducts, {
  faturaSatiriDurumunuHazirla,
  fiyatiGirilenKartlariYayinlaAkisi,
} from "@/components/owner/InvoiceToProducts";
import type { VitrinField } from "@/lib/vitrinFieldSchema";
import type { RichProductItem } from "@/lib/richProductItem";
import { PRODUCT_QUEUE_STORAGE_KEY, productQueueEnqueue } from "@/lib/productQueue";

type RenderedElement = {
  type: unknown;
  props: Record<string, unknown>;
};

type RenderedNode = RenderedElement | string | number | boolean | null | undefined | RenderedNode[];

const MEMO_TYPE = Symbol.for("react.memo");

function shallowPropsEqual(
  prev: Record<string, unknown>,
  next: Record<string, unknown>,
): boolean {
  const prevKeys = Object.keys(prev);
  const nextKeys = Object.keys(next);
  if (prevKeys.length !== nextKeys.length) return false;
  for (const key of prevKeys) {
    if (!Object.is(prev[key], next[key])) return false;
  }
  return true;
}

function createInteractiveDriver<P extends Record<string, unknown>>(
  Component: (props: P) => ReactNode,
  initialProps: P,
) {
  let currentProps = initialProps;
  const slotsByPath = new Map<string, unknown[]>();
  const memoCache = new Map<
    string,
    { props: Record<string, unknown>; result: RenderedNode }
  >();
  const componentRenderCounts = new Map<string, number>();
  const pendingEffects: Array<{ key: string; effect: () => void | (() => void); deps?: unknown[] }> = [];
  const activeCleanups = new Map<string, () => void>();
  const prevEffectDeps = new Map<string, unknown[] | undefined>();

  const clientInternals = (
    ReactNamespace as unknown as {
      __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { H: unknown };
    }
  ).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

  let dirty = false;

  function renderFn(
    fn: (props: Record<string, unknown>) => ReactNode,
    props: Record<string, unknown>,
    path: string,
  ): RenderedNode {
    const label = fn.name || "anon";
    componentRenderCounts.set(label, (componentRenderCounts.get(label) ?? 0) + 1);
    const slots = slotsByPath.get(path) ?? [];
    slotsByPath.set(path, slots);
    let hookIndex = 0;

    const dispatcher = {
      useState<T>(init: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
        const idx = hookIndex++;
        if (idx >= slots.length) {
          slots[idx] = typeof init === "function" ? (init as () => T)() : init;
        }
        const setState = (next: T | ((prev: T) => T)) => {
          const prev = slots[idx] as T;
          const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
          if (!Object.is(prev, resolved)) {
            slots[idx] = resolved;
            dirty = true;
          }
        };
        return [slots[idx] as T, setState];
      },
      useMemo<T>(factory: () => T, deps?: unknown[]): T {
        const idx = hookIndex++;
        const prev = slots[idx] as { value: T; deps?: unknown[] } | undefined;
        const same =
          prev &&
          deps &&
          prev.deps &&
          deps.length === prev.deps.length &&
          deps.every((d, i) => Object.is(d, prev.deps![i]));
        if (same) return prev.value;
        const value = factory();
        slots[idx] = { value, deps };
        return value;
      },
      useCallback<T extends (...args: never[]) => unknown>(fnArg: T, deps?: unknown[]): T {
        const idx = hookIndex++;
        const prev = slots[idx] as { fn: T; deps?: unknown[] } | undefined;
        const same =
          prev &&
          deps &&
          prev.deps &&
          deps.length === prev.deps.length &&
          deps.every((d, i) => Object.is(d, prev.deps![i]));
        if (same) return prev.fn;
        slots[idx] = { fn: fnArg, deps };
        return fnArg;
      },
      useRef<T>(initial: T): { current: T } {
        const idx = hookIndex++;
        if (idx >= slots.length) {
          slots[idx] = { current: initial };
        }
        return slots[idx] as { current: T };
      },
      useDeferredValue<T>(value: T): T {
        hookIndex++;
        return value;
      },
      useEffect(effect: () => void | (() => void), deps?: unknown[]) {
        const idx = hookIndex++;
        pendingEffects.push({ key: `${path}:eff:${idx}`, effect, deps });
      },
      useLayoutEffect(effect: () => void | (() => void), deps?: unknown[]) {
        const idx = hookIndex++;
        pendingEffects.push({ key: `${path}:leff:${idx}`, effect, deps });
      },
    };

    const prevH = clientInternals.H;
    clientInternals.H = dispatcher;
    let output: ReactNode;
    try {
      output = fn(props);
    } finally {
      clientInternals.H = prevH;
    }
    return renderNode(output, `${path}>${label}`);
  }

  function renderNode(node: ReactNode, path: string): RenderedNode {
    if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
      return node;
    }
    if (Array.isArray(node)) {
      return node.map((child, idx) => {
        const keyPart =
          child != null && typeof child === "object" && "key" in child && child.key != null
            ? String(child.key)
            : String(idx);
        return renderNode(child, `${path}[${keyPart}]`);
      });
    }
    const element = node as ReactElement & {
      type: unknown;
      props: Record<string, unknown>;
    };
    if (element.type === Fragment) {
      return renderNode(element.props.children as ReactNode, `${path}:frag`);
    }
    if (
      typeof element.type === "object" &&
      element.type !== null &&
      "$$typeof" in element.type &&
      (element.type as { $$typeof: symbol }).$$typeof === MEMO_TYPE
    ) {
      const memoObj = element.type as {
        type: (props: Record<string, unknown>) => ReactNode;
        compare?: (prev: Record<string, unknown>, next: Record<string, unknown>) => boolean;
      };
      const compare = memoObj.compare ?? shallowPropsEqual;
      const cached = memoCache.get(path);
      if (cached && compare(cached.props, element.props)) {
        return cached.result;
      }
      const result = renderFn(memoObj.type, element.props, path);
      memoCache.set(path, { props: element.props, result });
      return result;
    }
    if (typeof element.type === "function") {
      return renderFn(
        element.type as (props: Record<string, unknown>) => ReactNode,
        element.props,
        path,
      );
    }
    const renderedChildren =
      element.props && "children" in element.props
        ? renderNode(element.props.children as ReactNode, `${path}.${String(element.type)}`)
        : undefined;
    return {
      type: element.type,
      props: { ...element.props, children: renderedChildren },
    };
  }

  let latestTree: RenderedNode = null;

  function flushEffects() {
    const queue = pendingEffects.splice(0, pendingEffects.length);
    for (const item of queue) {
      const hasPrev = prevEffectDeps.has(item.key);
      const prevDeps = prevEffectDeps.get(item.key);
      const sameDeps =
        hasPrev &&
        item.deps &&
        prevDeps &&
        item.deps.length === prevDeps.length &&
        item.deps.every((d, i) => Object.is(d, prevDeps[i]));
      if (sameDeps) continue;
      const oldCleanup = activeCleanups.get(item.key);
      if (oldCleanup) {
        oldCleanup();
        activeCleanups.delete(item.key);
      }
      prevEffectDeps.set(item.key, item.deps);
      const cleanup = item.effect();
      if (typeof cleanup === "function") {
        activeCleanups.set(item.key, cleanup);
      }
    }
  }

  function render(): RenderedNode {
    for (let pass = 0; pass < 10; pass += 1) {
      dirty = false;
      pendingEffects.length = 0;
      latestTree = renderNode(createElement(Component, currentProps), "root");
      flushEffects();
      if (!dirty) break;
    }
    return latestTree;
  }

  function updateProps(nextProps: P): RenderedNode {
    currentProps = nextProps;
    return render();
  }

  function unmount() {
    for (const cleanup of activeCleanups.values()) {
      cleanup();
    }
    activeCleanups.clear();
  }

  function findAll(
    predicate: (el: RenderedElement) => boolean,
  ): RenderedElement[] {
    function walk(node: RenderedNode): RenderedElement[] {
      if (node == null || typeof node !== "object") return [];
      if (Array.isArray(node)) {
        return node.flatMap((child) => walk(child));
      }
      const el = node as RenderedElement;
      const matches = predicate(el) ? [el] : [];
      const childMatches = el.props?.children ? walk(el.props.children as RenderedNode) : [];
      return [...matches, ...childMatches];
    }
    return walk(latestTree);
  }

  function getRenderCount(name: string): number {
    return componentRenderCounts.get(name) ?? 0;
  }

  function resetRenderCounts() {
    componentRenderCounts.clear();
  }

  return {
    render,
    updateProps,
    unmount,
    findAll,
    getRenderCount,
    resetRenderCounts,
    getTree: () => latestTree,
  };
}

function collectText(node: RenderedNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join("");
  if (typeof node === "object" && "props" in node) {
    return collectText((node as RenderedElement).props.children as RenderedNode);
  }
  return "";
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const SAMPLE_FIELD: VitrinField = {
  anahtar: "isletmeAdi",
  kolon: "store_name",
  etiket: "İşletme Adı",
  tip: "metin",
  bolum: "hero",
  zorunlu: true,
  kalite: false,
  neden: "Müşteriler mağazanızı adınızla tanır.",
};

function makeCatalogProduct(id: string, name: string, priceAmount: number): RichProductItem {
  return {
    id,
    slug: id,
    name,
    priceAmount,
    price: `${priceAmount} TL`,
    imageUrls: [`https://cdn.example/${id}.webp`],
    stockStatus: "Mevcut",
    stockQuantity: 10,
    isVisible: true,
    metadata: { itemKind: "physical", templateKey: "generic" },
  };
}

function makeOwnerProduct(id: string, name: string, priceText: string, visible = false): OwnerProduct {
  return {
    id,
    slug: id,
    name,
    description: `${name} açıklaması`,
    price_text: priceText,
    image_urls: ["https://cdn.example/urun.webp"],
    category_id: "cat-1",
    stock_status: "Mevcut",
    stock_quantity: 5,
    is_visible: visible,
    source_type: "invoice",
    product_categories: { name: "Giyim", product_template_key: "generic" },
  };
}

describe("perf-web-akicilik davranis ve negatif uc durum testleri", () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const originalLocalStorage = globalThis.localStorage;
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancelRaf = globalThis.cancelAnimationFrame;
  const originalSetInterval = globalThis.setInterval;
  const originalResizeObserver = globalThis.ResizeObserver;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    testMocks.searchParams = new URLSearchParams();
    testMocks.dynamicCalls = 0;
    testMocks.dynamicRenderedProps = [];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      globalThis.window = originalWindow;
    }
    if (originalDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      globalThis.document = originalDocument;
    }
    if (originalLocalStorage === undefined) {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    } else {
      globalThis.localStorage = originalLocalStorage;
    }
    if (originalRaf === undefined) {
      delete (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame;
    } else {
      globalThis.requestAnimationFrame = originalRaf;
    }
    if (originalCancelRaf === undefined) {
      delete (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame;
    } else {
      globalThis.cancelAnimationFrame = originalCancelRaf;
    }
    globalThis.setInterval = originalSetInterval;
    if (originalResizeObserver === undefined) {
      delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
    } else {
      globalThis.ResizeObserver = originalResizeObserver;
    }
    globalThis.fetch = originalFetch;
  });

  it("SpotlightGuide seciliAlan null iken null cizer ve hicbir dinleyici, rAF veya ResizeObserver acmaz", () => {
    const windowListeners: Array<{ type: string; options: unknown }> = [];
    const removedListeners: Array<{ type: string; options: unknown }> = [];
    const rafCallbacks: Array<{ id: number; cb: FrameRequestCallback }> = [];
    const cancelledRafIds: number[] = [];
    let resizeObserverCount = 0;

    globalThis.window = {
      innerWidth: 1280,
      innerHeight: 800,
      addEventListener: vi.fn((type: string, _fn: unknown, options?: unknown) => {
        windowListeners.push({ type, options });
      }),
      removeEventListener: vi.fn((type: string, _fn: unknown, options?: unknown) => {
        removedListeners.push({ type, options });
      }),
      visualViewport: {
        width: 1280,
        height: 800,
        offsetTop: 0,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    } as unknown as Window & typeof globalThis;

    globalThis.document = {
      body: {},
      querySelector: vi.fn(() => null),
    } as unknown as Document;

    globalThis.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      const id = rafCallbacks.length + 1;
      rafCallbacks.push({ id, cb });
      return id;
    });
    globalThis.cancelAnimationFrame = vi.fn((id: number) => {
      cancelledRafIds.push(id);
    });
    globalThis.ResizeObserver = vi.fn(() => {
      resizeObserverCount += 1;
      return { observe: vi.fn(), disconnect: vi.fn(), unobserve: vi.fn() };
    }) as unknown as typeof ResizeObserver;

    const driver = createInteractiveDriver(SpotlightGuide, {
      seciliAlan: null,
      geriAliniyor: false,
      canliyaDondur: async () => {},
      onKapat: () => {},
    });

    const tree = driver.render();
    expect(tree).toBeNull();
    expect(windowListeners).toHaveLength(0);
    expect(rafCallbacks).toHaveLength(0);
    expect(resizeObserverCount).toBe(0);

    driver.unmount();
    expect(removedListeners).toHaveLength(0);
    expect(cancelledRafIds).toHaveLength(0);
  });

  it("SpotlightGuide scroll capture+passive dinler, rAF birlestirir, hedef kalkinca hata firlatmaz ve unmountta sizintisiz temizler", () => {
    const windowListeners = new Map<string, Array<{ fn: EventListener; options: unknown }>>();
    const removedListeners: Array<{ type: string; options: unknown }> = [];
    const vvListeners = new Map<string, EventListener[]>();
    const rafQueue = new Map<number, FrameRequestCallback>();
    const cancelledRafIds: number[] = [];
    const observerInstances: Array<{
      cb: ResizeObserverCallback;
      observe: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }> = [];
    let nextRafId = 1;
    let targetInDom: { getBoundingClientRect: () => DOMRect } | null = {
      getBoundingClientRect: () =>
        ({ top: 120, left: 40, width: 220, height: 48 } as DOMRect),
    };

    globalThis.window = {
      innerWidth: 1280,
      innerHeight: 800,
      addEventListener: vi.fn((type: string, fn: EventListener, options?: unknown) => {
        const list = windowListeners.get(type) ?? [];
        list.push({ fn, options });
        windowListeners.set(type, list);
      }),
      removeEventListener: vi.fn((type: string, fn: EventListener, options?: unknown) => {
        removedListeners.push({ type, options });
        const list = windowListeners.get(type) ?? [];
        windowListeners.set(
          type,
          list.filter((entry) => entry.fn !== fn),
        );
      }),
      visualViewport: {
        width: 1280,
        height: 800,
        offsetTop: 0,
        addEventListener: vi.fn((type: string, fn: EventListener) => {
          const list = vvListeners.get(type) ?? [];
          list.push(fn);
          vvListeners.set(type, list);
        }),
        removeEventListener: vi.fn((type: string, fn: EventListener) => {
          const list = vvListeners.get(type) ?? [];
          vvListeners.set(
            type,
            list.filter((entry) => entry !== fn),
          );
        }),
      },
    } as unknown as Window & typeof globalThis;

    globalThis.document = {
      body: { tagName: "BODY" },
      querySelector: vi.fn(() => targetInDom),
    } as unknown as Document;

    globalThis.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    globalThis.cancelAnimationFrame = vi.fn((id: number) => {
      cancelledRafIds.push(id);
      rafQueue.delete(id);
    });
    globalThis.ResizeObserver = vi.fn(function MockResizeObserver(cb: ResizeObserverCallback) {
      const inst = {
        cb,
        observe: vi.fn(),
        disconnect: vi.fn(),
        unobserve: vi.fn(),
      };
      observerInstances.push(inst);
      return inst;
    }) as unknown as typeof ResizeObserver;

    const driver = createInteractiveDriver(SpotlightGuide, {
      seciliAlan: SAMPLE_FIELD,
      geriAliniyor: false,
      canliyaDondur: async () => {},
      onKapat: () => {},
    });

    const tree = driver.render();
    expect(tree).not.toBeNull();
    expect(collectText(tree)).toContain("İşletme Adı");

    const scrollEntries = windowListeners.get("scroll") ?? [];
    expect(scrollEntries).toHaveLength(1);
    expect(scrollEntries[0].options).toEqual({ capture: true, passive: true });

    const scrollHandler = scrollEntries[0].fn;
    const resizeHandler = (windowListeners.get("resize") ?? [])[0].fn;
    const rafCountAfterMount = rafQueue.size;
    expect(rafCountAfterMount).toBe(1);

    scrollHandler(new Event("scroll"));
    scrollHandler(new Event("scroll"));
    resizeHandler(new Event("resize"));
    observerInstances[0].cb([], observerInstances[0] as unknown as ResizeObserver);
    expect(rafQueue.size).toBe(1);

    targetInDom = null;
    const [pendingId, pendingCb] = Array.from(rafQueue.entries())[0];
    rafQueue.delete(pendingId);
    expect(() => pendingCb(2000)).not.toThrow();
    const afterMissingTree = driver.render();
    expect(afterMissingTree).toBeNull();

    scrollHandler(new Event("scroll"));
    expect(rafQueue.size).toBe(1);
    const pendingBeforeUnmount = Array.from(rafQueue.keys())[0];

    driver.unmount();
    expect(cancelledRafIds).toContain(pendingBeforeUnmount);
    expect(removedListeners.some((r) => r.type === "scroll" && (r.options as { capture?: boolean })?.capture === true)).toBe(true);
    for (const obs of observerInstances) {
      expect(obs.disconnect).toHaveBeenCalledTimes(1);
    }
  });

  it("ProductCatalog sepette 1 urunu artirir, diger kartlari yeniden cizmez ve production modunda ?variant=A prototipini acmaz", () => {
    vi.stubEnv("NODE_ENV", "production");
    testMocks.searchParams = new URLSearchParams("variant=A");
    const storage = createMemoryStorage();
    const listeners = new Map<string, EventListener[]>();

    globalThis.localStorage = storage;
    globalThis.window = {
      localStorage: storage,
      location: { origin: "https://vixrex.com" },
      addEventListener: vi.fn((type: string, fn: EventListener) => {
        const list = listeners.get(type) ?? [];
        list.push(fn);
        listeners.set(type, list);
      }),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    } as unknown as Window & typeof globalThis;

    const products = [
      makeCatalogProduct("p1", "Birinci Ürün", 120),
      makeCatalogProduct("p2", "İkinci Ürün", 250),
      makeCatalogProduct("p3", "Üçüncü Ürün", 390),
    ];

    const driver = createInteractiveDriver(ProductCatalog, {
      storeSlug: "ornek-vitrin",
      storeName: "Örnek Vitrin",
      products,
      categoryMap: [],
      trackingEnabled: true,
    });

    const tree = driver.render();
    expect(testMocks.dynamicCalls).toBe(0);
    expect(collectText(tree)).toContain("Birinci Ürün");
    expect(collectText(tree)).toContain("İkinci Ürün");
    expect(driver.getRenderCount("CatalogProductCard")).toBe(3);

    driver.resetRenderCounts();
    const addButtons = driver.findAll(
      (el) => el.type === "button" && el.props["aria-label"] === "Sepete ekle",
    );
    expect(addButtons).toHaveLength(3);
    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();
    (addButtons[0].props.onClick as (e: unknown) => void)({ preventDefault, stopPropagation });
    driver.render();

    expect(driver.getRenderCount("CatalogProductCard")).toBe(1);
    const incButtons = driver.findAll(
      (el) => el.type === "button" && el.props["aria-label"] === "Adedi artır",
    );
    expect(incButtons).toHaveLength(1);
    expect(collectText(driver.getTree())).toContain("250,00 ₺");

    driver.resetRenderCounts();
    (incButtons[0].props.onClick as (e: unknown) => void)({ preventDefault, stopPropagation });
    driver.render();
    expect(driver.getRenderCount("CatalogProductCard")).toBe(1);
    const liveQty = driver.findAll(
      (el) => el.type === "span" && el.props["aria-live"] === "polite",
    );
    expect(collectText(liveQty[0])).toBe("2");

    const cardLinks = driver.findAll(
      (el) => el.type === "a" && typeof el.props.href === "string" && String(el.props.href).includes("/urun/"),
    );
    const ctrlPrevent = vi.fn();
    (cardLinks[1].props.onClick as (e: unknown) => void)({
      metaKey: false,
      ctrlKey: true,
      shiftKey: false,
      altKey: false,
      preventDefault: ctrlPrevent,
    });
    driver.render();
    expect(ctrlPrevent).not.toHaveBeenCalled();
    expect(testMocks.dynamicCalls).toBe(0);

    const normalPrevent = vi.fn();
    (cardLinks[1].props.onClick as (e: unknown) => void)({
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      preventDefault: normalPrevent,
    });
    driver.render();
    expect(normalPrevent).toHaveBeenCalledTimes(1);
    expect(testMocks.dynamicCalls).toBe(1);
    expect(testMocks.dynamicRenderedProps[0]?.productSlug).toBe("p2");

    driver.unmount();
  });

  it("OwnerProductManager filtreleme, kart memo izolasyonu ve polling olmadan storage/focus kuyruk senkronunu isletir", () => {
    const storage = createMemoryStorage();
    const windowListeners = new Map<string, EventListener[]>();
    const intervalSpy = vi.fn(() => 999);

    globalThis.localStorage = storage;
    globalThis.setInterval = intervalSpy as unknown as typeof setInterval;
    globalThis.window = {
      location: { search: "", origin: "https://vixrex.com" },
      addEventListener: vi.fn((type: string, fn: EventListener) => {
        const list = windowListeners.get(type) ?? [];
        list.push(fn);
        windowListeners.set(type, list);
      }),
      removeEventListener: vi.fn(),
    } as unknown as Window & typeof globalThis;
    globalThis.document = {
      visibilityState: "visible",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as Document;
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ categories: [], hazir: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ) as unknown as typeof fetch;

    expect(kartSatisFiyatiHazirla("", "100 TL").gecerli).toBe(false);
    expect(kartSatisFiyatiHazirla("-50", "100 TL").gecerli).toBe(false);
    expect(kartSatisFiyatiHazirla("0", "100 TL").gecerli).toBe(false);
    expect(kartSatisFiyatiHazirla("abc", "100 TL").gecerli).toBe(false);

    const products = [
      makeOwnerProduct("u1", "Mavi Kazak", "350 TL"),
      makeOwnerProduct("u2", "Kırmızı Pantolon", "500 TL"),
      makeOwnerProduct("u3", "Siyah Çanta", "750 TL"),
    ];

    const driver = createInteractiveDriver(OwnerProductManager, {
      storeSlug: "test-magaza",
      products,
      categories: [{ id: "cat-1", name: "Giyim", product_template_key: "generic" }],
      onRefresh: async () => {},
    });

    driver.render();
    expect(intervalSpy).not.toHaveBeenCalled();
    expect(testMocks.dynamicCalls).toBe(0);
    expect(driver.getRenderCount("OwnerProductCard")).toBe(3);

    driver.resetRenderCounts();
    const priceInput = driver.findAll(
      (el) => el.type === "input" && el.props.id === "kart-fiyat-u1",
    )[0];
    (priceInput.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "420 TL" },
    });
    driver.render();
    expect(driver.getRenderCount("OwnerProductCard")).toBe(1);

    const searchInput = driver.findAll(
      (el) => el.type === "input" && el.props.placeholder === "Ürün ara...",
    )[0];
    (searchInput.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "kazak" },
    });
    const filteredTree = driver.render();
    const filteredText = collectText(filteredTree);
    expect(filteredText).toContain("Mavi Kazak");
    expect(filteredText).not.toContain("Kırmızı Pantolon");
    expect(filteredText).toContain("1/3");

    (searchInput.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "" },
    });
    driver.render();
    expect(collectText(driver.getTree())).toContain("Siyah Çanta");

    productQueueEnqueue({
      slug: "test-magaza",
      type: "create",
      payload: { name: "Yeni Ürün" },
    });
    expect(storage.getItem(PRODUCT_QUEUE_STORAGE_KEY)).toContain("Yeni Ürün");

    const focusListeners = windowListeners.get("focus") ?? [];
    expect(focusListeners.length).toBeGreaterThan(0);
    for (const fn of focusListeners) {
      fn(new Event("focus"));
    }
    driver.render();
    expect(collectText(driver.getTree())).toContain("1 ürün işlemi kuyrukta");

    const storageListeners = windowListeners.get("storage") ?? [];
    expect(storageListeners.length).toBeGreaterThan(0);

    driver.unmount();
  });

  it("InvoiceToProducts tek kartta fiyat yazarken diger kartlari yeniden cizmez ve fiyatsiz/negatif fiyatta fail-closed calisir", async () => {
    const satir1 = {
      ...faturaSatiriDurumunuHazirla(
        {
          hamSatir: "Ürün A",
          model: "MOD-A",
          ad: "Ürün A",
          barkod: "8690000000011",
          varyant: "",
          beden: "",
          marka: "Marka A",
          adet: 3,
          birim: "adet",
          alisBirimFiyat: 100,
          satirToplam: 300,
          guven: 1,
          sonuc: "kanitli" as const,
          katalog: {
            firma: "Marka A",
            kaynakFirma: "Marka A",
            uretici: "Marka A",
            dogrulamaDurumu: "✓ Doğrulandı",
            dayanak: "barkod" as const,
            resmiAd: "Resmi Ürün A",
            marka: "Marka A",
            aciklama: "Açıklama A",
            gorseller: ["https://cdn.example/a.webp"],
            gorselAdaylari: [],
            kaynak: "https://example.com/a",
            ozellikler: [],
          },
        },
        "cat-1",
      ),
      gorsel: "https://cdn.example/r2/a.webp",
      onayli: true,
    };

    const satir2 = {
      ...faturaSatiriDurumunuHazirla(
        {
          hamSatir: "Ürün B",
          model: "MOD-B",
          ad: "Ürün B",
          barkod: "8690000000028",
          varyant: "",
          beden: "",
          marka: "Marka B",
          adet: 2,
          birim: "adet",
          alisBirimFiyat: 200,
          satirToplam: 400,
          guven: 1,
          sonuc: "kanitli" as const,
          katalog: {
            firma: "Marka B",
            kaynakFirma: "Marka B",
            uretici: "Marka B",
            dogrulamaDurumu: "✓ Doğrulandı",
            dayanak: "barkod" as const,
            resmiAd: "Resmi Ürün B",
            marka: "Marka B",
            aciklama: "Açıklama B",
            gorseller: ["https://cdn.example/b.webp"],
            gorselAdaylari: [],
            kaynak: "https://example.com/b",
            ozellikler: [],
          },
        },
        "cat-1",
      ),
      gorsel: "https://cdn.example/r2/b.webp",
      satisFiyati: "320,00",
      onayli: true,
    };

    await expect(
      fiyatiGirilenKartlariYayinlaAkisi({
        storeSlug: "test-magaza",
        satirlar: [{ ...satir1, satisFiyati: "-10" }],
        degerlendirmeler: [
          {
            durum: "kanitli",
            yayinaHazir: false,
            onaylanabilir: true,
            eksikler: [],
            bilgiEksikleri: [],
            gorseller: ["https://cdn.example/r2/a.webp"],
          },
        ],
        belge: null,
        categories: [{ id: "cat-1", name: "Giyim" }],
        sahipSecimleriniKaydet: async () => {},
        onUploaded: async () => {},
      }),
    ).rejects.toThrow("Yayınlamak için en az bir ürüne satış fiyatı girin.");

    globalThis.localStorage = createMemoryStorage();
    globalThis.window = {
      location: { origin: "https://vixrex.com", assign: vi.fn() },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as Window & typeof globalThis;
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes("islemKimligi=job-1")) {
        return new Response(
          JSON.stringify({
            islemKimligi: "job-1",
            hazirlaniyor: false,
            satirlar: [
              {
                hamSatir: "Ürün A",
                model: "MOD-A",
                ad: "Ürün A",
                barkod: "8690000000011",
                varyant: "",
                beden: "",
                marka: "Marka A",
                adet: 3,
                birim: "adet",
                alisBirimFiyat: 100,
                satirToplam: 300,
                guven: 1,
                sonuc: "kanitli",
                katalog: satir1.katalog,
                sahipDurumu: {
                  satisFiyati: "150,00",
                  stok: "3",
                  stokOnaylandi: true,
                  kategoriId: "cat-1",
                  onayli: true,
                  esnafGorselleri: [],
                },
              },
              {
                hamSatir: "Ürün B",
                model: "MOD-B",
                ad: "Ürün B",
                barkod: "8690000000028",
                varyant: "",
                beden: "",
                marka: "Marka B",
                adet: 2,
                birim: "adet",
                alisBirimFiyat: 200,
                satirToplam: 400,
                guven: 1,
                sonuc: "kanitli",
                katalog: satir2.katalog,
                sahipDurumu: {
                  satisFiyati: "320,00",
                  stok: "2",
                  stokOnaylandi: true,
                  kategoriId: "cat-1",
                  onayli: true,
                  esnafGorselleri: [],
                },
              },
            ],
            belgeAdedi: 5,
            belgeToplami: 700,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ islemler: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const staticCategories = [{ id: "cat-1", name: "Giyim" }];
    const staticOnUploaded = async () => {};
    const driver = createInteractiveDriver(InvoiceToProducts, {
      storeSlug: "test-magaza",
      categories: staticCategories,
      onUploaded: staticOnUploaded,
    });

    driver.render();
    const fileLabel = driver.findAll((el) => el.type === "input" && el.props.type === "file")[0];
    expect(fileLabel).toBeDefined();
    driver.unmount();

    const driverUrunler = createInteractiveDriver(InvoiceToProducts, {
      storeSlug: "test-magaza",
      categories: staticCategories,
      onUploaded: staticOnUploaded,
      baslangicIslemKimligi: "job-1",
    });

    driverUrunler.render();
    await new Promise((r) => setTimeout(r, 25));
    driverUrunler.render();

    const priceInputs = driverUrunler.findAll(
      (el) => el.type === "input" && el.props.inputMode === "decimal",
    );
    expect(priceInputs).toHaveLength(2);
    expect(driverUrunler.getRenderCount("FaturaKarti")).toBe(2);

    driverUrunler.resetRenderCounts();
    (priceInputs[0].props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "199,00" },
    });
    driverUrunler.render();

    expect(driverUrunler.getRenderCount("FaturaKarti")).toBe(1);
    const updatedInputs = driverUrunler.findAll(
      (el) => el.type === "input" && el.props.inputMode === "decimal",
    );
    expect(updatedInputs[0].props.value).toBe("199,00");
    expect(updatedInputs[1].props.value).toBe("320,00");

    const approveButtons = driverUrunler.findAll(
      (el) => el.type === "button" && typeof el.props["aria-pressed"] === "boolean",
    );
    expect(approveButtons[0].props["aria-pressed"]).toBe(false);
    expect(approveButtons[1].props["aria-pressed"]).toBe(true);

    driverUrunler.unmount();
  });

  it("ProductCatalog stok sinirina ulasinca + dugmesini kilitler, sepeti 0a dusurunce Sepete ekleye doner ve product guncellemesinde sadece ilgili karti cizer", () => {
    const storage = createMemoryStorage();
    globalThis.localStorage = storage;
    globalThis.window = {
      localStorage: storage,
      location: { origin: "https://vixrex.com" },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    } as unknown as Window & typeof globalThis;

    const p1 = { ...makeCatalogProduct("p1", "Stoklu Ürün", 120), stockQuantity: 2 };
    const p2 = makeCatalogProduct("p2", "İkinci Ürün", 250);
    const p3 = makeCatalogProduct("p3", "Üçüncü Ürün", 390);
    const initialProducts = [p1, p2, p3];
    const emptyCategoryMap: Array<{ id: string; name: string }> = [];

    const driver = createInteractiveDriver(ProductCatalog, {
      storeSlug: "ornek-vitrin",
      storeName: "Örnek Vitrin",
      products: initialProducts,
      categoryMap: emptyCategoryMap,
      trackingEnabled: true,
    });

    driver.render();
    const stopPropagation = vi.fn();
    const preventDefault = vi.fn();

    const addButtons = driver.findAll(
      (el) => el.type === "button" && el.props["aria-label"] === "Sepete ekle",
    );
    (addButtons[0].props.onClick as (e: unknown) => void)({ preventDefault, stopPropagation });
    driver.render();

    const incButton = driver.findAll(
      (el) => el.type === "button" && el.props["aria-label"] === "Adedi artır",
    )[0];
    (incButton.props.onClick as (e: unknown) => void)({ preventDefault, stopPropagation });
    driver.render();

    const maxButtons = driver.findAll(
      (el) => el.type === "button" && el.props["aria-label"] === "Stok sınırına ulaşıldı",
    );
    expect(maxButtons).toHaveLength(1);
    expect(maxButtons[0].props.disabled).toBe(true);
    expect(
      collectText(driver.findAll((el) => el.type === "span" && el.props["aria-live"] === "polite")[0]),
    ).toBe("2");

    const decFirst = driver.findAll(
      (el) => el.type === "button" && el.props["aria-label"] === "Adedi azalt",
    )[0];
    (decFirst.props.onClick as (e: unknown) => void)({ preventDefault, stopPropagation });
    driver.render();

    const decSecond = driver.findAll(
      (el) => el.type === "button" && el.props["aria-label"] === "Adedi azalt",
    )[0];
    (decSecond.props.onClick as (e: unknown) => void)({ preventDefault, stopPropagation });
    driver.render();

    expect(
      driver.findAll((el) => el.type === "button" && el.props["aria-label"] === "Sepete ekle"),
    ).toHaveLength(3);

    driver.resetRenderCounts();
    const updatedP2 = makeCatalogProduct("p2", "Yenilenmiş İkinci Ürün", 295);
    driver.updateProps({
      storeSlug: "ornek-vitrin",
      storeName: "Örnek Vitrin",
      products: [p1, updatedP2, p3],
      categoryMap: emptyCategoryMap,
      trackingEnabled: true,
    });
    expect(driver.getRenderCount("CatalogProductCard")).toBe(1);
    expect(collectText(driver.getTree())).toContain("Yenilenmiş İkinci Ürün");

    driver.unmount();
  });

  it("OwnerProductManager fiyat blur gecersizde fail-closed kalir, gecerli fiyat/stok PATCH atar ve cevrimdisi silmede focus/storage olmadan kuyrugu aninda gosterip online ile bosaltir", async () => {
    const storage = createMemoryStorage();
    const windowListeners = new Map<string, EventListener[]>();
    let networkShouldFail = false;
    const navState = { onLine: true };
    const fetchCalls: Array<{ url: string; method: string; body: string | null }> = [];
    const onRefresh = vi.fn(async () => {});

    vi.stubGlobal("navigator", navState);
    globalThis.localStorage = storage;
    globalThis.window = {
      localStorage: storage,
      location: { search: "", origin: "https://vixrex.com" },
      addEventListener: vi.fn((type: string, fn: EventListener) => {
        const list = windowListeners.get(type) ?? [];
        list.push(fn);
        windowListeners.set(type, list);
      }),
      removeEventListener: vi.fn(),
    } as unknown as Window & typeof globalThis;
    globalThis.document = {
      visibilityState: "visible",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as Document;
    globalThis.fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = String(url);
      const method = String(init?.method ?? "GET");
      const body = typeof init?.body === "string" ? init.body : null;
      fetchCalls.push({ url: urlStr, method, body });
      if (urlStr === "/api/products" && networkShouldFail) {
        throw new TypeError("Failed to fetch");
      }
      if (urlStr === "/api/products") {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ categories: [], hazir: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const products = [
      makeOwnerProduct("u1", "Mavi Kazak", "350 TL"),
      makeOwnerProduct("u2", "Kırmızı Pantolon", "500 TL"),
    ];
    const categories = [{ id: "cat-1", name: "Giyim", product_template_key: "generic" }];

    const driver = createInteractiveDriver(OwnerProductManager, {
      storeSlug: "test-magaza",
      products,
      categories,
      onRefresh,
    });

    driver.render();
    fetchCalls.length = 0;

    const priceInput = driver.findAll(
      (el) => el.type === "input" && el.props.id === "kart-fiyat-u1",
    )[0];
    (priceInput.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "abc" },
    });
    driver.render();
    const invalidPriceInput = driver.findAll(
      (el) => el.type === "input" && el.props.id === "kart-fiyat-u1",
    )[0];
    await (invalidPriceInput.props.onBlur as () => Promise<void>)();
    driver.render();
    expect(fetchCalls.filter((c) => c.url === "/api/products")).toHaveLength(0);
    expect(collectText(driver.getTree())).toContain("Geçerli bir satış fiyatı girin");

    const priceInputForValid = driver.findAll(
      (el) => el.type === "input" && el.props.id === "kart-fiyat-u1",
    )[0];
    (priceInputForValid.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "420 TL" },
    });
    driver.render();
    const validPriceInput = driver.findAll(
      (el) => el.type === "input" && el.props.id === "kart-fiyat-u1",
    )[0];
    await (validPriceInput.props.onBlur as () => Promise<void>)();
    driver.render();

    const pricePatch = fetchCalls.find((c) => c.url === "/api/products" && c.method === "PATCH");
    expect(pricePatch).toBeDefined();
    expect(JSON.parse(pricePatch!.body ?? "{}")).toMatchObject({
      slug: "test-magaza",
      productId: "u1",
      priceText: "420 TL",
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(collectText(driver.getTree())).toContain("Satış fiyatı güncellendi.");

    fetchCalls.length = 0;
    const stockIncBtn = driver.findAll(
      (el) => el.type === "button" && el.props["aria-label"] === "Mavi Kazak stoğu artır",
    )[0];
    await (stockIncBtn.props.onClick as (e: { stopPropagation: () => void }) => Promise<void>)({
      stopPropagation: vi.fn(),
    });
    driver.render();
    const stockPatch = fetchCalls.find((c) => c.url === "/api/products" && c.method === "PATCH");
    expect(stockPatch).toBeDefined();
    expect(JSON.parse(stockPatch!.body ?? "{}")).toMatchObject({
      productId: "u1",
      stockQuantity: 6,
    });

    const menuToggle = driver.findAll(
      (el) => el.type === "button" && el.props["aria-label"] === "Mavi Kazak seçenekleri",
    )[0];
    (menuToggle.props.onClick as (e: { stopPropagation: () => void }) => void)({
      stopPropagation: vi.fn(),
    });
    driver.render();

    const deleteMenuItem = driver.findAll(
      (el) => el.type === "button" && el.props.role === "menuitem" && collectText(el).includes("Ürünü Sil"),
    )[0];
    (deleteMenuItem.props.onClick as (e: { stopPropagation: () => void }) => void)({
      stopPropagation: vi.fn(),
    });
    driver.render();

    networkShouldFail = true;
    navState.onLine = false;
    const confirmDeleteBtn = driver.findAll(
      (el) => el.type === "button" && collectText(el).includes("Kalıcı Sil"),
    )[0];
    await (confirmDeleteBtn.props.onClick as () => Promise<void>)();
    driver.render();

    expect(collectText(driver.getTree())).toContain("1 ürün işlemi kuyrukta");

    fetchCalls.length = 0;
    networkShouldFail = false;
    navState.onLine = true;
    for (const fn of windowListeners.get("online") ?? []) {
      fn(new Event("online"));
    }
    await new Promise((r) => setTimeout(r, 25));
    driver.render();

    const flushedDelete = fetchCalls.find((c) => c.url === "/api/products" && c.method === "DELETE");
    expect(flushedDelete).toBeDefined();
    expect(collectText(driver.getTree())).not.toContain("ürün işlemi kuyrukta");
    expect(collectText(driver.getTree())).toContain("1 kuyruktaki ürün işlemi gönderildi.");

    driver.unmount();
  });

  it("InvoiceToProducts tekli kart onayi, coklu beden grubu guncellemesi ve yaziliyor kilit gecisini dogru izler", async () => {
    globalThis.localStorage = createMemoryStorage();
    globalThis.window = {
      location: { origin: "https://vixrex.com", assign: vi.fn() },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as Window & typeof globalThis;

    let triggerReject: (reason: Error) => void = () => {};
    let hasPendingBatch = false;
    const makeKatalog = (ad: string, url: string) => ({
      firma: "Marka X",
      kaynakFirma: "Marka X",
      uretici: "Marka X",
      dogrulamaDurumu: "✓ Doğrulandı",
      dayanak: "barkod" as const,
      resmiAd: ad,
      marka: "Marka X",
      aciklama: "Resmî açıklama",
      gorseller: [url],
      gorselAdaylari: [],
      kaynak: "https://example.com/x",
      ozellikler: [],
    });

    globalThis.fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = String(url);
      const method = String(init?.method ?? "GET");
      if (urlStr.includes("islemKimligi=job-size") && method === "GET") {
        return new Response(
          JSON.stringify({
            islemKimligi: "job-size",
            hazirlaniyor: false,
            satirlar: [
              {
                hamSatir: "Tekli Çanta",
                model: "MOD-1",
                ad: "Tekli Çanta",
                barkod: "8690000000035",
                varyant: "",
                beden: "",
                marka: "Marka X",
                adet: 2,
                birim: "adet",
                alisBirimFiyat: 100,
                satirToplam: 200,
                guven: 1,
                sonuc: "kanitli",
                katalog: makeKatalog("Tekli Çanta", "https://cdn.example/canta.webp"),
                sahipDurumu: {
                  satisFiyati: "180,00",
                  stok: "2",
                  stokOnaylandi: true,
                  kategoriId: "cat-1",
                  onayli: false,
                  esnafGorselleri: [],
                },
              },
              {
                hamSatir: "Gömlek Mavi S",
                model: "GOM-10",
                ad: "Gömlek Mavi",
                barkod: "8690000000042",
                varyant: "Mavi",
                beden: "S",
                marka: "Marka X",
                adet: 3,
                birim: "adet",
                alisBirimFiyat: 120,
                satirToplam: 360,
                guven: 1,
                sonuc: "kanitli",
                katalog: makeKatalog("Gömlek Mavi", "https://cdn.example/gomlek.webp"),
                sahipDurumu: {
                  satisFiyati: "240,00",
                  stok: "3",
                  stokOnaylandi: true,
                  kategoriId: "cat-1",
                  onayli: false,
                  esnafGorselleri: [],
                },
              },
              {
                hamSatir: "Gömlek Mavi M",
                model: "GOM-10",
                ad: "Gömlek Mavi",
                barkod: "8690000000059",
                varyant: "Mavi",
                beden: "M",
                marka: "Marka X",
                adet: 4,
                birim: "adet",
                alisBirimFiyat: 120,
                satirToplam: 480,
                guven: 1,
                sonuc: "kanitli",
                katalog: makeKatalog("Gömlek Mavi", "https://cdn.example/gomlek.webp"),
                sahipDurumu: {
                  satisFiyati: "240,00",
                  stok: "4",
                  stokOnaylandi: true,
                  kategoriId: "cat-1",
                  onayli: false,
                  esnafGorselleri: [],
                },
              },
            ],
            belgeAdedi: 9,
            belgeToplami: 1040,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (urlStr.includes("/api/products/batch") && method === "POST") {
        return new Promise<Response>((_resolve, reject) => {
          triggerReject = (reason: Error) => reject(reason);
          hasPendingBatch = true;
        });
      }
      return new Response(JSON.stringify({ islemler: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const staticCategories = [{ id: "cat-1", name: "Giyim" }];
    const staticOnUploaded = async () => {};
    const driver = createInteractiveDriver(InvoiceToProducts, {
      storeSlug: "test-magaza",
      categories: staticCategories,
      onUploaded: staticOnUploaded,
      baslangicIslemKimligi: "job-size",
    });

    driver.render();
    await new Promise((r) => setTimeout(r, 25));
    driver.render();

    const fullText = collectText(driver.getTree());
    expect(fullText).toContain("S:");
    expect(fullText).toContain("M:");

    const approveButtons = driver.findAll(
      (el) => el.type === "button" && typeof el.props["aria-pressed"] === "boolean",
    );
    expect(approveButtons).toHaveLength(2);
    expect(approveButtons[0].props["aria-pressed"]).toBe(false);

    driver.resetRenderCounts();
    (approveButtons[0].props.onClick as () => void)();
    driver.render();
    expect(driver.getRenderCount("FaturaKarti")).toBe(1);

    const updatedApproveButtons = driver.findAll(
      (el) => el.type === "button" && typeof el.props["aria-pressed"] === "boolean",
    );
    expect(updatedApproveButtons[0].props["aria-pressed"]).toBe(true);
    expect(collectText(updatedApproveButtons[0])).toContain("Onaylandı");

    driver.resetRenderCounts();
    const priceInputs = driver.findAll(
      (el) => el.type === "input" && el.props.inputMode === "decimal",
    );
    (priceInputs[1].props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "299,00" },
    });
    driver.render();
    expect(driver.getRenderCount("FaturaKarti")).toBe(1);

    const publishBtn = driver.findAll(
      (el) => el.type === "button" && collectText(el).includes("Yayınla ("),
    )[0];
    expect(publishBtn).toBeDefined();

    driver.resetRenderCounts();
    (publishBtn.props.onClick as () => void)();
    driver.render();

    expect(driver.getRenderCount("FaturaKarti")).toBe(2);
    const lockedInputs = driver.findAll(
      (el) => el.type === "input" && el.props.inputMode === "decimal",
    );
    expect(lockedInputs.every((inp) => inp.props.disabled === true)).toBe(true);

    await new Promise((r) => setTimeout(r, 15));
    expect(hasPendingBatch).toBe(true);
    triggerReject(new Error("Yayınlama iptal edildi"));
    await new Promise((r) => setTimeout(r, 25));
    driver.render();
    const unlockedInputs = driver.findAll(
      (el) => el.type === "input" && el.props.inputMode === "decimal",
    );
    expect(unlockedInputs.every((inp) => inp.props.disabled === false)).toBe(true);
    expect(collectText(driver.getTree())).toContain("Yayınlama iptal edildi");

    driver.unmount();
  });
});

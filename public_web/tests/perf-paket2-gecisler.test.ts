import React, { createElement, Fragment, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  search: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => mocks.search,
  usePathname: () => "/v/ornek-magaza",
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
  default: (props: Record<string, unknown>) =>
    createElement(
      "a",
      {
        href: String(props.href ?? ""),
        className: props.className ? String(props.className) : undefined,
        "data-scroll": String(props.scroll ?? ""),
      },
      props.children as never,
    ),
}));

import ProductCatalog from "../src/app/v/[slug]/ProductCatalog";
import ProductQuickView from "../src/components/ProductQuickView";
import VitrinLoading from "../src/app/v/[slug]/loading";
import UrunDetayLoading from "../src/app/v/[slug]/urun/[productSlug]/loading";
import SahipVitrinLoading from "../src/app/sahip-vitrin/[slug]/loading";
import PanelLoading from "../src/app/app/loading";

function ornekUrunler(adet: number) {
  return Array.from({ length: adet }, (_, index) => ({
    id: `u-${index + 1}`,
    slug: `urun-${index + 1}`,
    name: `Ürün ${index + 1}`,
    priceAmount: 100 + index,
    stockQuantity: 5,
    imageUrls: ["https://cdn.example/ornek.jpg"],
    metadata: { itemKind: "physical", templateKey: "generic" },
  }));
}

function katalogHtml(arama: string, urunler: ReadonlyArray<Record<string, unknown>>, ekProps: Record<string, unknown> = {}) {
  mocks.search = new URLSearchParams(arama);
  const html = renderToStaticMarkup(
    createElement(ProductCatalog, {
      storeSlug: "ornek-magaza",
      storeName: "Örnek Mağaza",
      trackingEnabled: false,
      categoryMap: [],
      products: urunler as never,
      ...ekProps,
    }),
  );
  return html.replace(/<!-- -->/g, "");
}

interface RenderedElement {
  type: unknown;
  props: Record<string, unknown>;
}

type RenderedNode = ReactNode;

function elementText(node: unknown): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(elementText).join("");
  const el = node as RenderedElement;
  return elementText(el.props?.children);
}

function shallowEqualProps(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  return aKeys.every((key) => Object.is(a[key], b[key]));
}

function memoInnerFunction(type: unknown): ((props: Record<string, unknown>) => ReactNode) | null {
  if (!type || typeof type !== "object") return null;
  const candidate = type as { $$typeof?: unknown; type?: unknown };
  if (!String(candidate.$$typeof ?? "").includes("memo")) return null;
  return typeof candidate.type === "function"
    ? (candidate.type as (props: Record<string, unknown>) => ReactNode)
    : null;
}

function fakeClickEvent() {
  return {
    preventDefault() {},
    stopPropagation() {},
  };
}

function createCatalogDriver(initialProps: Record<string, unknown>) {
  const slotsByPath = new Map<string, unknown[]>();
  const memoCache = new Map<string, { props: Record<string, unknown>; marker: RenderedElement }>();
  const cardRenderCounts = new Map<string, number>();
  const internals = (
    React as unknown as {
      __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { H: unknown };
    }
  ).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  let currentProps = initialProps;
  let dirty = false;
  let latestTree: RenderedNode = null;

  function runWithHooks(
    path: string,
    fn: (props: Record<string, unknown>) => ReactNode,
    props: Record<string, unknown>,
  ): ReactNode {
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
          const resolved = typeof next === "function" ? (next as (prevValue: T) => T)(prev) : next;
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
          deps.every((dep, depIndex) => Object.is(dep, prev.deps![depIndex]));
        if (same) return prev.value;
        const value = factory();
        slots[idx] = { value, deps };
        return value;
      },
      useCallback<T extends (...args: never[]) => unknown>(fnArg: T, deps?: unknown[]): T {
        const idx = hookIndex++;
        const prev = slots[idx] as { value: T; deps?: unknown[] } | undefined;
        const same =
          prev &&
          deps &&
          prev.deps &&
          deps.length === prev.deps.length &&
          deps.every((dep, depIndex) => Object.is(dep, prev.deps![depIndex]));
        if (same) return prev.value;
        slots[idx] = { value: fnArg, deps };
        return fnArg;
      },
      useRef<T>(initial: T): { current: T } {
        const idx = hookIndex++;
        if (idx >= slots.length) {
          slots[idx] = { current: initial };
        }
        return slots[idx] as { current: T };
      },
      useEffect() {
        hookIndex++;
      },
      useLayoutEffect() {
        hookIndex++;
      },
      useInsertionEffect() {
        hookIndex++;
      },
      useId() {
        const idx = hookIndex++;
        if (idx >= slots.length) {
          slots[idx] = `:r${idx}:`;
        }
        return slots[idx] as string;
      },
      useReducer<State, Action>(
        reducer: (state: State, action: Action) => State,
        initial: State,
      ): [State, (action: Action) => void] {
        const idx = hookIndex++;
        if (idx >= slots.length) {
          slots[idx] = initial;
        }
        const dispatch = (action: Action) => {
          const prev = slots[idx] as State;
          const next = reducer(prev, action);
          if (!Object.is(prev, next)) {
            slots[idx] = next;
            dirty = true;
          }
        };
        return [slots[idx] as State, dispatch];
      },
      useTransition(): [boolean, (scope: () => void) => void] {
        hookIndex++;
        return [false, (scope) => scope()];
      },
      useDeferredValue<T>(value: T): T {
        hookIndex++;
        return value;
      },
      useSyncExternalStore<T>(subscribe: unknown, getSnapshot: () => T): T {
        hookIndex++;
        void subscribe;
        return getSnapshot();
      },
      useImperativeHandle() {
        hookIndex++;
      },
      useDebugValue() {
        hookIndex++;
      },
      useContext<T>(contextValue: { _currentValue?: T; _currentValue2?: T }): T {
        hookIndex++;
        return (contextValue._currentValue ?? contextValue._currentValue2) as T;
      },
    };
    const prevH = internals.H;
    internals.H = dispatcher;
    try {
      return fn(props);
    } finally {
      internals.H = prevH;
    }
  }

  function renderNode(node: unknown, path: string): RenderedNode {
    if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
      return node as RenderedNode;
    }
    if (Array.isArray(node)) {
      return node.map((child, idx) => renderNode(child, `${path}[${idx}]`));
    }
    const element = node as { type: unknown; props: Record<string, unknown> };
    if (element.type === Fragment) {
      return renderNode(element.props.children, `${path}:frag`);
    }
    const memoFn = memoInnerFunction(element.type);
    if (memoFn) {
      const cached = memoCache.get(path);
      if (cached && shallowEqualProps(cached.props, element.props)) {
        return cached.marker as unknown as RenderedNode;
      }
      const productId = (element.props.product as { id?: string } | undefined)?.id;
      if (productId) {
        cardRenderCounts.set(productId, (cardRenderCounts.get(productId) ?? 0) + 1);
      }
      const output = renderNode(runWithHooks(path, memoFn, element.props), `${path}>memo`);
      const marker: RenderedElement = {
        type: element.type,
        props: { ...element.props, children: output },
      };
      memoCache.set(path, { props: { ...element.props }, marker });
      return marker as unknown as RenderedNode;
    }
    if (typeof element.type === "function") {
      return { type: element.type, props: element.props } as unknown as RenderedNode;
    }
    const renderedChildren =
      element.props && "children" in element.props
        ? renderNode(element.props.children, `${path}.${String(element.type)}`)
        : undefined;
    return {
      type: element.type,
      props: { ...element.props, children: renderedChildren },
    } as unknown as RenderedNode;
  }

  function render(): RenderedNode {
    for (let pass = 0; pass < 10; pass += 1) {
      dirty = false;
      const output = runWithHooks(
        "root",
        ProductCatalog as unknown as (props: Record<string, unknown>) => ReactNode,
        currentProps,
      );
      latestTree = renderNode(output, "root");
      if (!dirty) break;
    }
    return latestTree;
  }

  function findAll(predicate: (el: RenderedElement) => boolean, node: RenderedNode = latestTree): RenderedElement[] {
    if (node == null || typeof node !== "object") return [];
    if (Array.isArray(node)) {
      return node.flatMap((child) => findAll(predicate, child));
    }
    const el = node as RenderedElement;
    const matches = predicate(el) ? [el] : [];
    const childMatches = el.props?.children ? findAll(predicate, el.props.children as RenderedNode) : [];
    return [...matches, ...childMatches];
  }

  return {
    render,
    findAll,
    cardRenderCount: (id: string) => cardRenderCounts.get(id) ?? 0,
    setProps: (next: Record<string, unknown>) => {
      currentProps = next;
    },
  };
}

describe("Paket 2 geçiş iskeletleri ve vitrin sayfalama", () => {
  beforeEach(() => {
    mocks.search = new URLSearchParams();
  });

  it("4 loading bileşeni role=status ve erişilebilir etiketle, sahte sayı/metrik olmadan render olur", () => {
    const durumlar = [
      { bilesen: VitrinLoading, etiket: "Vitrin yükleniyor" },
      { bilesen: UrunDetayLoading, etiket: "Ürün yükleniyor" },
      { bilesen: SahipVitrinLoading, etiket: "Vitrin düzenleyici yükleniyor" },
      { bilesen: PanelLoading, etiket: "Panel yükleniyor" },
    ];
    for (const durum of durumlar) {
      const html = renderToStaticMarkup(createElement(durum.bilesen));
      expect(html).toContain('role="status"');
      expect(html).toContain(`aria-label="${durum.etiket}"`);
      expect(html).toContain("sr-only");
      expect(html).toContain(`${durum.etiket}.`);
      expect(html).toContain("animate-pulse");
      expect(html).toContain("bg-[#050B1A]");
      expect(html).toContain("bg-[#0B1730]");
      const metin = html.replace(/<[^>]*>/g, " ");
      expect(metin).not.toMatch(/\d/);
      expect(metin).not.toMatch(/%|₺/);
      expect(metin).not.toContain("CANLI");
      expect(metin).not.toContain("HAZIR");
    }
  });

  it("25 ürünle 1. sayfada Sonraki doğru sayfa=2 adresini Link ile üretir ve Önceki çıkmaz", () => {
    const html = katalogHtml("", ornekUrunler(25));
    expect(html).toMatch(/href="\/v\/ornek-magaza\?page=2"[^>]*data-scroll="false"[^>]*>Sonraki<\/a>/);
    expect(html).not.toContain(">Önceki<");
  });

  it("25 ürünle 2. sayfada Önceki ilk sayfa adresini üretir ve Sonraki çıkmaz", () => {
    const html = katalogHtml("page=2", ornekUrunler(25));
    expect(html).toMatch(/href="\/v\/ornek-magaza"[^>]*data-scroll="false"[^>]*>Önceki<\/a>/);
    expect(html).not.toContain(">Sonraki<");
  });

  it("tek sayfada sayfalama çubuğu hiç çıkmaz", () => {
    const html = katalogHtml("", ornekUrunler(1));
    expect(html).not.toContain(">Sonraki<");
    expect(html).not.toContain(">Önceki<");
  });

  it("negatif: ürün yoksa kart aksiyonu ve sayfalama çıkmaz", () => {
    const html = katalogHtml("", []);
    expect(html).not.toContain("Rafta Ayırt");
    expect(html).not.toContain(">Sonraki<");
    expect(html).not.toContain(">Önceki<");
  });

  it("negatif: sayfa sınırı aşılırsa son sayfada Sonraki engellenir", () => {
    const html = katalogHtml("page=99", ornekUrunler(25));
    expect(html).toContain(">Önceki<");
    expect(html).not.toContain(">Sonraki<");
  });

  it("ürün kartı Rafta Ayırt, sepet ve WhatsApp aksiyonlarını ve ürün bağlantısını korur", () => {
    const html = katalogHtml(
      "",
      [
        {
          id: "tekil-1",
          slug: "tekil-urun",
          name: "Tekil Ürün",
          priceAmount: 250,
          stockQuantity: 3,
          imageUrls: ["https://cdn.example/tekil.jpg"],
          metadata: { itemKind: "physical", templateKey: "generic" },
        },
      ],
      { whatsappBaseUrl: "https://wa.me/905551112233" },
    );
    expect(html).toContain("urun-karti");
    expect(html).toContain('<span class="truncate">Rafta Ayırt</span>');
    expect(html).toContain('aria-label="Sepete ekle"');
    expect(html).toContain('aria-label="WhatsApp&#x27;tan Sor"');
    expect(html).toContain('href="/v/ornek-magaza/urun/tekil-urun"');
    expect(html).toContain("250,00 ₺");
    expect(html).toContain("object-contain");
  });

  it("varyantlı üründe seçenekler aksiyonu korunur", () => {
    const html = katalogHtml("", [
      {
        id: "v-1",
        slug: "varyantli-tisort",
        name: "Pamuk Tişört",
        priceAmount: 350,
        stockQuantity: 5,
        imageUrls: ["https://cdn.example/tisort.jpg"],
        variants: [
          { id: "v1", options: { size: "S" }, stockQuantity: 2 },
          { id: "v2", options: { size: "M" }, stockQuantity: 3 },
        ],
        metadata: { itemKind: "physical", templateKey: "fashion" },
      },
    ]);
    expect(html).toContain('aria-label="Seçenekleri gör"');
    expect(html).toContain("Pamuk Tişört");
  });

  it("filtreli 2. sayfada Önceki page parametresini kaldırıp category, q ve marka korur; Sonraki page=3 ile filtreleri korur", () => {
    const urunler = Array.from({ length: 50 }, (_, index) => ({
      id: `filtre-${index + 1}`,
      slug: `atlet-${index + 1}`,
      name: `Atlet ${index + 1}`,
      brand: "Tutku",
      categoryId: "giyim",
      priceAmount: 100 + index,
      stockQuantity: 5,
      imageUrls: ["https://cdn.example/atlet.jpg"],
      metadata: { itemKind: "physical", templateKey: "generic" },
    }));
    const html = katalogHtml("category=giyim&marka=tutku&q=atlet&page=2", urunler);
    expect(html).toMatch(
      /href="\/v\/ornek-magaza\?category=giyim&amp;q=atlet&amp;marka=tutku"[^>]*data-scroll="false"[^>]*>Önceki<\/a>/,
    );
    expect(html).toMatch(
      /href="\/v\/ornek-magaza\?page=3&amp;category=giyim&amp;q=atlet&amp;marka=tutku"[^>]*data-scroll="false"[^>]*>Sonraki<\/a>/,
    );
    expect(html).toContain("2 / 3");
  });

  it("negatif: geçersiz sayfa girdileri 1. sayfaya güvenli düşer, Önceki çıkmaz ve Sonraki page=2 üretir", () => {
    for (const arama of ["page=0", "page=-3", "page=abc"]) {
      const html = katalogHtml(arama, ornekUrunler(25));
      expect(html).not.toContain(">Önceki<");
      expect(html).toMatch(/href="\/v\/ornek-magaza\?page=2"[^>]*data-scroll="false"[^>]*>Sonraki<\/a>/);
      expect(html).toContain("1 / 2");
    }
  });

  it("stok 0 üründe Tükendi devre dışı butonu render olur, Rafta Ayırt ve Sepete ekle çıkmaz", () => {
    const html = katalogHtml("", [
      {
        id: "tukendi-1",
        slug: "tukenen-urun",
        name: "Tükenen Ürün",
        priceAmount: 180,
        stockQuantity: 0,
        imageUrls: ["https://cdn.example/tukendi.jpg"],
        metadata: { itemKind: "physical", templateKey: "generic" },
      },
    ]);
    expect(html).toMatch(/<button[^>]*disabled[^>]*><span class="truncate">Tükendi<\/span><\/button>/);
    expect(html).not.toContain("Rafta Ayırt");
    expect(html).not.toContain('aria-label="Sepete ekle"');
  });

  it("itemKind service üründe Hizmeti incele aksiyonu render olur, Tükendi ve Rafta Ayırt çıkmaz", () => {
    const html = katalogHtml("", [
      {
        id: "hizmet-1",
        slug: "sauna-seansi",
        name: "Sauna Seansı",
        priceAmount: 600,
        stockQuantity: 5,
        imageUrls: ["https://cdn.example/sauna.jpg"],
        metadata: { itemKind: "service", templateKey: "generic" },
      },
    ]);
    expect(html).toContain('<span class="truncate">Hizmeti incele →</span>');
    expect(html).toContain("hizmetini hızlı incele");
    expect(html).not.toContain('<span class="truncate">Tükendi</span>');
    expect(html).not.toContain("Rafta Ayırt");
  });

  it("bir kartta Rafta Ayırt quick view açar ve diğer kart yeniden render olmaz; sepet adedi yalnız ilgili kartı günceller", () => {
    mocks.search = new URLSearchParams("");
    const urunler = [
      {
        id: "izolasyon-1",
        slug: "izolasyon-bir",
        name: "İzolasyon Bir",
        priceAmount: 110,
        stockQuantity: 5,
        imageUrls: ["https://cdn.example/izolasyon-1.jpg"],
        metadata: { itemKind: "physical", templateKey: "generic" },
      },
      {
        id: "izolasyon-2",
        slug: "izolasyon-iki",
        name: "İzolasyon İki",
        priceAmount: 220,
        stockQuantity: 5,
        imageUrls: ["https://cdn.example/izolasyon-2.jpg"],
        metadata: { itemKind: "physical", templateKey: "generic" },
      },
    ];
    const surucu = createCatalogDriver({
      storeSlug: "ornek-magaza",
      storeName: "Örnek Mağaza",
      trackingEnabled: true,
      categoryMap: [],
      products: urunler,
    });
    const kartBul = (id: string) =>
      surucu.findAll(
        (el) =>
          (el.props.product as { id?: string } | undefined)?.id === id &&
          typeof el.props.onQuickViewOpen === "function",
      )[0] as RenderedElement;
    const dugmeBul = (kart: RenderedElement, metin: string) =>
      surucu.findAll(
        (el) => el.type === "button" && elementText(el).includes(metin),
        kart as unknown as RenderedNode,
      )[0] as RenderedElement;

    const ilkAgac = surucu.render();
    expect(surucu.findAll((el) => el.type === ProductQuickView, ilkAgac)).toHaveLength(0);
    expect(surucu.cardRenderCount("izolasyon-1")).toBe(1);
    expect(surucu.cardRenderCount("izolasyon-2")).toBe(1);

    const ayirtDugmesi = dugmeBul(kartBul("izolasyon-1"), "Rafta Ayırt");
    (ayirtDugmesi.props.onClick as (event: unknown) => void)(fakeClickEvent());

    const acikAgac = surucu.render();
    const quickViewElementleri = surucu.findAll((el) => el.type === ProductQuickView, acikAgac);
    expect(quickViewElementleri).toHaveLength(1);
    expect((quickViewElementleri[0].props.product as { id?: string }).id).toBe("izolasyon-1");
    expect(surucu.cardRenderCount("izolasyon-1")).toBe(1);
    expect(surucu.cardRenderCount("izolasyon-2")).toBe(1);

    (quickViewElementleri[0].props.onClose as () => void)();
    const kapaliAgac = surucu.render();
    expect(surucu.findAll((el) => el.type === ProductQuickView, kapaliAgac)).toHaveLength(0);

    const ikinciKart = kartBul("izolasyon-2");
    (ikinciKart.props.onCartItemsChange as (items: unknown) => void)([
      { productSlug: "izolasyon-iki", quantity: 1, variantKey: "standart" },
    ]);
    surucu.render();
    expect(surucu.cardRenderCount("izolasyon-1")).toBe(1);
    expect(surucu.cardRenderCount("izolasyon-2")).toBe(2);

    const azaltDugmeleri = surucu.findAll(
      (el) => el.props["aria-label"] === "Adedi azalt",
      kartBul("izolasyon-2") as unknown as RenderedNode,
    );
    expect(azaltDugmeleri).toHaveLength(1);
    const birinciKartAzaltma = surucu.findAll(
      (el) => el.props["aria-label"] === "Adedi azalt",
      kartBul("izolasyon-1") as unknown as RenderedNode,
    );
    expect(birinciKartAzaltma).toHaveLength(0);
    expect(elementText(kartBul("izolasyon-1"))).toContain("Rafta Ayırt");
  });
});

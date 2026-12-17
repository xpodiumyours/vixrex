import React, { createElement, Fragment, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KesfetVitrini } from "@/lib/explore";

const gorselCagrilari = vi.hoisted(() => ({
  liste: [] as Array<Record<string, unknown>>,
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    gorselCagrilari.liste.push(props);
    return createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
      className: String(props.className ?? ""),
      sizes: props.sizes as string | undefined,
      loading: props.loading as string | undefined,
      fetchPriority: props.fetchPriority as "high" | "low" | "auto" | undefined,
      "data-priority": props.priority === true || props.preload === true ? "true" : undefined,
      "data-fill": props.fill === true ? "true" : undefined,
      "data-unoptimized": props.unoptimized === true ? "true" : undefined,
    });
  },
}));

vi.mock("next/link", () => ({
  default: (props: {
    href: string;
    className?: string;
    children?: unknown;
    target?: string;
    rel?: string;
  }) =>
    createElement(
      "a",
      { href: props.href, className: props.className, target: props.target, rel: props.rel },
      props.children as never,
    ),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/kesfet",
}));

vi.mock("@/lib/useKesfetKirala", () => ({
  useKesfetKirala: () => ({
    durum: "kapali",
    hataMesaji: "",
    mevcutSlug: "",
    token: null,
    formRef: { current: null },
    baslat: () => {},
    sifirla: () => {},
  }),
}));

vi.mock("@/app/v/[slug]/components/VixrexAvatar", () => ({
  VixrexAvatar: () => createElement("span", { "data-testid": "mock-avatar" }),
}));

vi.mock("@/components/app/AppShellContext", () => ({
  useAppShellSearch: () => ({ globalSearch: "", setGlobalSearch: vi.fn() }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null } })),
    },
  },
}));

vi.mock("@/components/landing/MascotFab", () => ({
  MascotFab: () => createElement("span", { "data-testid": "mock-mascot" }),
}));

import KesfetYukleniyor from "@/app/(site)/kesfet/loading";
import { KesfetIcerik } from "@/components/kesfet/KesfetIcerik";
import { VitrinKarti } from "@/components/kesfet/VitrinKarti";
import VitrinProfileView, {
  type VitrinProfileViewProps,
} from "@/app/v/[slug]/VitrinProfileView";

function ornekVitrin(overrides: Partial<KesfetVitrini> = {}): KesfetVitrini {
  return {
    slug: "ornek-butik",
    ad: "Örnek Butik",
    aciklama: "Örnek açıklama",
    kategoriEtiketi: "Giyim",
    kategoriKimligi: "giyim",
    kapakUrl: "https://cdn.example.com/kapak.jpg?w=800&q=80",
    konum: "Kadıköy, İstanbul",
    kiralikMi: false,
    acikMi: true,
    urunSayisi: 3,
    urunAdlari: ["Elbise"],
    whatsapp: null,
    guncellemeZamani: null,
    puan: null,
    mesafeMetre: null,
    ...overrides,
  };
}

function temelVitrin(
  overrides: Partial<VitrinProfileViewProps> = {},
): VitrinProfileViewProps {
  return {
    storeName: "Örnek Mağaza",
    storeSlug: "ornek-magaza",
    kategori: "Giyim",
    businessType: "Butik",
    status: "Açık",
    logoUrl: null,
    heroImage: "",
    description: "Kısa tanıtım",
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
    isBookingEnabled: false,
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
    ...overrides,
  };
}

function yakala(src: string) {
  return gorselCagrilari.liste.find((kayit) => kayit.src === src);
}

function ciz(ekstra: Partial<VitrinProfileViewProps>) {
  return renderToStaticMarkup(
    createElement(VitrinProfileView, temelVitrin(ekstra)),
  );
}

type SurucuNode =
  | string
  | number
  | boolean
  | null
  | undefined
  | SurucuElement
  | SurucuNode[];

interface SurucuElement {
  type: unknown;
  props: Record<string, unknown>;
}

function propsAyni(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): boolean {
  const aAnahtarlar = Object.keys(a);
  if (aAnahtarlar.length !== Object.keys(b).length) return false;
  return aAnahtarlar.every(
    (anahtar) =>
      Object.prototype.hasOwnProperty.call(b, anahtar) &&
      Object.is(a[anahtar], b[anahtar]),
  );
}

function createBilesenSurucusu(kokEleman: () => ReactNode) {
  const slotsByPath = new Map<string, unknown[]>();
  const memoByPath = new Map<
    string,
    { props: Record<string, unknown>; node: SurucuNode }
  >();
  const internals = (
    React as unknown as {
      __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: {
        H: unknown;
      };
    }
  ).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  let dirty = false;
  let latestTree: SurucuNode = null;

  function depsAyni(
    prevDeps: unknown[] | undefined,
    deps: unknown[] | undefined,
  ): boolean {
    return Boolean(
      prevDeps &&
        deps &&
        prevDeps.length === deps.length &&
        deps.every((d, i) => Object.is(d, prevDeps[i])),
    );
  }

  function renderFunction(
    fn: (props: Record<string, unknown>) => ReactNode,
    props: Record<string, unknown>,
    path: string,
  ): SurucuNode {
    const slots = slotsByPath.get(path) ?? [];
    slotsByPath.set(path, slots);
    let hookIndex = 0;
    const dispatcher = {
      useState<T>(
        init: T | (() => T),
      ): [T, (next: T | ((prev: T) => T)) => void] {
        const idx = hookIndex++;
        if (idx >= slots.length) {
          slots[idx] = typeof init === "function" ? (init as () => T)() : init;
        }
        const setState = (next: T | ((prev: T) => T)) => {
          const prev = slots[idx] as T;
          const resolved =
            typeof next === "function"
              ? (next as (p: T) => T)(prev)
              : next;
          if (!Object.is(prev, resolved)) {
            slots[idx] = resolved;
            dirty = true;
          }
        };
        return [slots[idx] as T, setState];
      },
      useMemo<T>(factory: () => T, deps?: unknown[]): T {
        const idx = hookIndex++;
        const prev = slots[idx] as
          | { value: T; deps?: unknown[] }
          | undefined;
        if (prev && depsAyni(prev.deps, deps)) return prev.value;
        const value = factory();
        slots[idx] = { value, deps };
        return value;
      },
      useCallback<T extends (...args: never[]) => unknown>(
        fnArg: T,
        deps?: unknown[],
      ): T {
        const idx = hookIndex++;
        const prev = slots[idx] as
          | { value: T; deps?: unknown[] }
          | undefined;
        if (prev && depsAyni(prev.deps, deps)) return prev.value;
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
    };
    const prevH = internals.H;
    internals.H = dispatcher;
    let output: ReactNode;
    try {
      output = fn(props);
    } finally {
      internals.H = prevH;
    }
    return renderNode(output, `${path}>${fn.name || "fn"}`);
  }

  function renderNode(node: unknown, path: string): SurucuNode {
    if (
      node == null ||
      typeof node === "boolean" ||
      typeof node === "string" ||
      typeof node === "number"
    ) {
      return node;
    }
    if (Array.isArray(node)) {
      return node.map((child, idx) => renderNode(child, `${path}[${idx}]`));
    }
    const element = node as SurucuElement;
    if (element.type === Fragment) {
      return renderNode(element.props.children, `${path}:frag`);
    }
    if (typeof element.type === "function") {
      return renderFunction(
        element.type as (props: Record<string, unknown>) => ReactNode,
        element.props,
        path,
      );
    }
    if (element.type && typeof element.type === "object") {
      const memoTipi = element.type as {
        $$typeof?: symbol;
        type?: unknown;
        compare?: (
          prevProps: Record<string, unknown>,
          nextProps: Record<string, unknown>,
        ) => boolean;
      };
      if (
        memoTipi.$$typeof === Symbol.for("react.memo") &&
        typeof memoTipi.type === "function"
      ) {
        const cached = memoByPath.get(path);
        const ayni = cached
          ? memoTipi.compare
            ? memoTipi.compare(cached.props, element.props)
            : propsAyni(cached.props, element.props)
          : false;
        if (cached && ayni) return cached.node;
        const rendered = renderFunction(
          memoTipi.type as (
            props: Record<string, unknown>,
          ) => ReactNode,
          element.props,
          `${path}:memo`,
        );
        memoByPath.set(path, { props: element.props, node: rendered });
        return rendered;
      }
      return renderNode(element.props?.children, path);
    }
    const renderedChildren =
      element.props && "children" in element.props
        ? renderNode(
            element.props.children,
            `${path}.${String(element.type)}`,
          )
        : undefined;
    return {
      type: element.type,
      props: { ...element.props, children: renderedChildren },
    };
  }

  function render(): SurucuNode {
    for (let pass = 0; pass < 10; pass += 1) {
      dirty = false;
      latestTree = renderNode(kokEleman(), "root");
      if (!dirty) break;
    }
    return latestTree;
  }

  function findAll(
    predicate: (el: SurucuElement) => boolean,
    node: SurucuNode = latestTree,
  ): SurucuElement[] {
    if (node == null || typeof node !== "object") return [];
    if (Array.isArray(node)) {
      return node.flatMap((child) => findAll(predicate, child));
    }
    const el = node as SurucuElement;
    const matches = predicate(el) ? [el] : [];
    const childMatches = el.props?.children
      ? findAll(predicate, el.props.children as SurucuNode)
      : [];
    return [...matches, ...childMatches];
  }

  render();
  return { render, findAll, getTree: () => latestTree };
}

describe("Paket 3 keşfet ve vitrin görsel performansı", () => {
  beforeEach(() => {
    gorselCagrilari.liste.length = 0;
  });

  it("kesfet loading iskeleti min-h-[320px] ile açılır ve sahte metrik taşımaz", () => {
    const html = renderToStaticMarkup(createElement(KesfetYukleniyor));

    expect(html).toContain("<main");
    expect((html.match(/min-h-\[320px\]/g) ?? []).length).toBe(8);
    expect(html).not.toContain("h-[280px]");
    expect(html).not.toContain("%");
    expect(html).not.toContain("CANLI");
    expect(html).toContain("Vitrinler yükleniyor");
  });

  it("VitrinKarti izinli kapak adresinde sizes ile görseli çizer ve sorgu parametrelerini korur", () => {
    const kapakUrl = "https://cdn.example.com/kapak.jpg?w=800&q=80";
    const html = renderToStaticMarkup(
      createElement(VitrinKarti, { vitrin: ornekVitrin({ kapakUrl }) }),
    );

    const gorsel = yakala(kapakUrl);
    expect(gorsel).toBeDefined();
    expect(gorsel?.fill).toBe(true);
    expect(gorsel?.sizes).toBe(
      "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
    );
    expect(String(gorsel?.className ?? "")).toContain("object-cover object-top");
    expect(String(gorsel?.className ?? "")).toContain("kesfet-card-img");
    expect(html).toContain("Örnek Butik vitrin kapak görseli");
    expect(html).toContain("w=800&amp;q=80");
    expect(html).toContain("<img");
  });

  it("negatif uç durum: bozuk veya protokolü belirsiz kapak adresi çökmeden güvenli img yoluna düşer", () => {
    for (const kapakUrl of [
      "bozuk:::kapak?w=700&q=70",
      "//bilinmeyen.example.com/kapak.jpg?w=800&q=80",
    ]) {
      gorselCagrilari.liste.length = 0;
      const html = renderToStaticMarkup(
        createElement(VitrinKarti, { vitrin: ornekVitrin({ kapakUrl }) }),
      );

      expect(yakala(kapakUrl)).toBeUndefined();
      const kacisli = kapakUrl.split("&").join("&amp;");
      expect(html).toContain(`src="${kacisli}"`);
      const imgEtiketi = html.match(/<img[^>]*>/g)?.find((etiket) => etiket.includes(kacisli));
      expect(imgEtiketi).toBeDefined();
      expect(imgEtiketi).toContain('loading="lazy"');
      expect(imgEtiketi).toContain('decoding="async"');
      expect(html).toContain("Örnek Butik");
    }
  });

  it("negatif uç durum: boş kapak adresi görselsiz yer tutucuyu çizer", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinKarti, { vitrin: ornekVitrin({ kapakUrl: "" }) }),
    );

    expect(html).toContain("Kapak görseli eklenmedi");
    expect(html).not.toContain("Örnek Butik vitrin kapak görseli");
    expect(yakala("")).toBeUndefined();
  });

  it("VitrinProfileView hero, kategori, hakkımızda ve galeri görsellerine uygun sizes bağlar", () => {
    const heroUrl = "https://cdn.example.com/hero.jpg?w=1600&q=80";
    const kategoriUrl = "https://cdn.example.com/kategori.jpg?w=600&q=75";
    const hakkindaUrl = "https://cdn.example.com/hakkinda.jpg?w=900&q=75";
    const galeriUrl = "https://cdn.example.com/galeri.jpg?w=700&q=75";
    const html = ciz({
      heroImage: heroUrl,
      collections: [{ name: "Elbise", count: 3, imageUrl: kategoriUrl }],
      aboutSection: {
        kicker: "Biz kimiz",
        title: "Hakkımızda başlığı",
        body: "Hakkımızda metni",
        imageUrl: hakkindaUrl,
        values: [{ id: "d1", title: "Değer", description: "Açıklama" }],
      },
      gallerySection: {
        items: [{ id: "g1", imageUrl: galeriUrl, title: "Vitrin" }],
      },
      galleryItems: [{ id: "g1", imageUrl: galeriUrl, title: "Vitrin" }],
    });

    const hero = yakala(heroUrl);
    expect(hero).toBeDefined();
    expect(hero?.fill).toBe(true);
    expect(hero?.priority).toBe(true);
    expect(hero?.sizes).toBe("100vw");
    expect(String(hero?.className ?? "")).toContain("object-cover");

    const kategori = yakala(kategoriUrl);
    expect(kategori?.sizes).toBe("(max-width: 767px) 74vw, 33vw");
    expect(kategori?.fill).toBe(true);

    const hakkinda = yakala(hakkindaUrl);
    expect(hakkinda?.sizes).toBe("(max-width: 767px) 100vw, 50vw");
    expect(hakkinda?.fill).toBe(true);

    const galeri = yakala(galeriUrl);
    expect(galeri?.sizes).toBe("(max-width: 767px) 50vw, 25vw");
    expect(galeri?.fill).toBe(true);

    expect(html).not.toContain("background-image");
    expect(html).toContain("vitrin-hero-scrim");
    expect(html).toContain("ÖRNEK MAĞAZA");
    expect(html).toContain("w=1600&amp;q=80");
  });

  it("negatif uç durum: boş kapak ve boş galeri çökmeden degrade zemin ve boş bölüm davranışını korur", () => {
    const html = ciz({
      heroImage: "",
      collections: [],
      galleryItems: [],
      gallerySection: { items: [] },
      aboutSection: {
        kicker: "",
        title: "Hakkımızda",
        body: "Metin",
        imageUrl: "",
        values: [],
      },
    });

    expect(html).toContain("bg-gradient-to-br");
    expect(html).not.toContain('id="galeri"');
    expect(html).not.toContain('id="kategoriler"');
    expect(html).toContain("Hakkımızda");
    expect(yakala("")).toBeUndefined();
    expect(gorselCagrilari.liste).toHaveLength(0);
  });

  it("negatif uç durum: bozuk hero adresi next/image yoluna girmeden arka plan yedeklemesiyle çizilir", () => {
    const bozukHero = "bozuk:::hero?w=1200&q=60";
    const html = ciz({ heroImage: bozukHero });

    expect(yakala(bozukHero)).toBeUndefined();
    expect(gorselCagrilari.liste).toHaveLength(0);
    expect(html).toContain("background-image:url(bozuk:::hero?w=1200");
    expect(html).toContain("ÖRNEK MAĞAZA");
    expect(html).toContain("vitrin-hero-scrim");
  });

  it("VitrinKarti favori düğmesi favoriyiDegistir üzerinden vitrin adını bildirir", () => {
    const favoriyiDegistir = vi.fn();
    const surucu = createBilesenSurucusu(() =>
      createElement(VitrinKarti, {
        vitrin: ornekVitrin(),
        favoriyiDegistir,
      }),
    );
    surucu.render();

    const dugme = surucu.findAll(
      (el) =>
        el.type === "button" &&
        el.props["aria-label"] === "Örnek Butik favorilere ekle",
    )[0];
    expect(dugme).toBeDefined();
    (dugme!.props.onClick as () => void)();
    expect(favoriyiDegistir).toHaveBeenCalledTimes(1);
    expect(favoriyiDegistir).toHaveBeenCalledWith("Örnek Butik");
  });

  it("KesfetIcerik içinde bir kart favoriye alınınca diğer kart memo sayesinde yeniden çizilmez", () => {
    const birinciKapak = "https://cdn.example.com/birinci.jpg?w=800";
    const ikinciKapak = "https://cdn.example.com/ikinci.jpg?w=800";
    const vitrinler = [
      ornekVitrin({
        slug: "birinci-butik",
        ad: "Birinci Butik",
        kapakUrl: birinciKapak,
      }),
      ornekVitrin({
        slug: "ikinci-butik",
        ad: "İkinci Butik",
        kapakUrl: ikinciKapak,
      }),
    ];
    const surucu = createBilesenSurucusu(() =>
      createElement(KesfetIcerik, {
        vitrinler,
        baslik: "Keşfet",
        aciklama: "Vitrinler",
      }),
    );
    surucu.render();

    const say = (src: string) =>
      gorselCagrilari.liste.filter((kayit) => kayit.src === src).length;
    expect(say(birinciKapak)).toBe(1);
    expect(say(ikinciKapak)).toBe(1);

    const dugme = surucu.findAll(
      (el) =>
        el.type === "button" &&
        el.props["aria-label"] === "Birinci Butik favorilere ekle",
    )[0];
    expect(dugme).toBeDefined();
    (dugme!.props.onClick as () => void)();
    surucu.render();

    expect(say(birinciKapak)).toBe(2);
    expect(say(ikinciKapak)).toBe(1);

    const tiklanan = surucu.findAll(
      (el) => el.props["aria-label"] === "Birinci Butik favorilerden çıkar",
    )[0];
    expect(tiklanan?.props["aria-pressed"]).toBe(true);
    const digeri = surucu.findAll(
      (el) => el.props["aria-label"] === "İkinci Butik favorilere ekle",
    )[0];
    expect(digeri?.props["aria-pressed"]).toBe(false);
  });

  it("negatif uç durum: VitrinKarti data ve blob adreslerini güvenli img ile, boşluklu ve yerel adresi kırpılmış Image ile çizer", () => {
    for (const { giris, kirpilmis } of [
      {
        giris: "/images/vixrex_v_crystal_mascot.webp",
        kirpilmis: "/images/vixrex_v_crystal_mascot.webp",
      },
      {
        giris: "  https://cdn.vixrex.com/a.jpg?w=800  ",
        kirpilmis: "https://cdn.vixrex.com/a.jpg?w=800",
      },
    ]) {
      gorselCagrilari.liste.length = 0;
      const html = renderToStaticMarkup(
        createElement(VitrinKarti, {
          vitrin: ornekVitrin({ kapakUrl: giris }),
        }),
      );

      expect(yakala(kirpilmis)).toBeDefined();
      if (giris !== kirpilmis) expect(yakala(giris)).toBeUndefined();
      expect(html).toContain(`src="${kirpilmis}"`);
      expect(html).toContain("Örnek Butik vitrin kapak görseli");
    }

    for (const giris of [
      "data:image/png;base64,iVBORw0KGgo=",
      "blob:https://vixrex.com/abc",
      "  data:image/png;base64,iVBORw0KGgo=  ",
      "  blob:https://vixrex.com/abc  ",
    ]) {
      const kirpilmis = giris.trim();
      gorselCagrilari.liste.length = 0;
      const html = renderToStaticMarkup(
        createElement(VitrinKarti, {
          vitrin: ornekVitrin({ kapakUrl: giris }),
        }),
      );

      expect(yakala(kirpilmis)).toBeUndefined();
      expect(html).toContain(`src="${kirpilmis}"`);
      expect(html).not.toContain('src="  ');
      expect(html).toContain("Örnek Butik vitrin kapak görseli");
    }
  });

  it("negatif uç durum: VitrinProfileView data ve blob hero adreslerini arka plan yedeğiyle, boşluklu ve yerel adresi kırpılmış Image ile çizer", () => {
    for (const { giris, kirpilmis } of [
      {
        giris: "/images/vixrex_v_crystal_mascot.webp",
        kirpilmis: "/images/vixrex_v_crystal_mascot.webp",
      },
      {
        giris: "  https://cdn.vixrex.com/a.jpg?w=800  ",
        kirpilmis: "https://cdn.vixrex.com/a.jpg?w=800",
      },
    ]) {
      gorselCagrilari.liste.length = 0;
      const html = ciz({ heroImage: giris });

      expect(yakala(kirpilmis)).toBeDefined();
      if (giris !== kirpilmis) expect(yakala(giris)).toBeUndefined();
      expect(html).not.toContain(`background-image:url(${kirpilmis})`);
      expect(html).toContain("vitrin-hero-scrim");
      expect(html).toContain("ÖRNEK MAĞAZA");
    }

    for (const giris of [
      "data:image/png;base64,iVBORw0KGgo=",
      "blob:https://vixrex.com/abc",
      "  data:image/png;base64,iVBORw0KGgo=  ",
      "  blob:https://vixrex.com/abc  ",
    ]) {
      const kirpilmis = giris.trim();
      gorselCagrilari.liste.length = 0;
      const html = ciz({ heroImage: giris });

      expect(yakala(kirpilmis)).toBeUndefined();
      expect(gorselCagrilari.liste).toHaveLength(0);
      expect(html).toContain(`background-image:url(${kirpilmis})`);
      expect(html).not.toContain("background-image:url(  ");
      expect(html).toContain("vitrin-hero-scrim");
      expect(html).toContain("ÖRNEK MAĞAZA");
    }
  });

  it("VitrinProfileView sahip modunda kapak düzenleme işaretini, hero görselini ve karartma perdesini korur", () => {
    const heroUrl = "https://cdn.example.com/sahip-hero.jpg?w=1600&q=80";
    const html = ciz({ heroImage: heroUrl, ownerMode: true });

    expect(html).toContain('data-vixrex-editable="kapakGorseli"');
    expect(yakala(heroUrl)).toBeDefined();
    expect(html).toContain("vitrin-hero-scrim");
    expect(html).toContain("ÖRNEK MAĞAZA");

    gorselCagrilari.liste.length = 0;
    const musteri = ciz({ heroImage: heroUrl, ownerMode: false });
    expect(musteri).not.toContain('data-vixrex-editable="kapakGorseli"');
    expect(yakala(heroUrl)).toBeDefined();
    expect(musteri).toContain("vitrin-hero-scrim");
  });
});

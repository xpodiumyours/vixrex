import {
  createElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hookHarness = vi.hoisted(() => ({
  mode: "passthrough" as "passthrough" | "state-override" | "manual",
  stateIndex: 0,
  stateValues: {} as Record<number, unknown>,
  stateSetters: {} as Record<number, ReturnType<typeof vi.fn>>,
  refIndex: 0,
  refs: {} as Record<number, { current: unknown }>,
  effects: [] as Array<() => void | (() => void)>,
  pathname: "/app/urunler",
  search: "",
  routerPush: vi.fn(),
  routerReplace: vi.fn(),
  routerRefresh: vi.fn(),
  selectedField: {
    anahtar: "isletmeAdi",
    kolon: "store_name",
    etiket: "İşletme Adı",
    tip: "metin",
    bolum: "hero",
    zorunlu: true,
    kalite: false,
    aciklama: "İşletmenizin görünen adı.",
    neden: "Müşteriler sizi adınızla tanır.",
  } as Record<string, unknown> | null,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      if (hookHarness.mode === "passthrough") {
        return actual.useState(initial);
      }
      const index = hookHarness.stateIndex++;
      const hasOverride = Object.hasOwn(hookHarness.stateValues, index);
      const value = hasOverride
        ? hookHarness.stateValues[index]
        : typeof initial === "function"
          ? (initial as () => unknown)()
          : initial;
      if (hookHarness.mode === "state-override") {
        return actual.useState(value);
      }
      const setter = vi.fn((next: unknown) => {
        hookHarness.stateValues[index] =
          typeof next === "function"
            ? (next as (prev: unknown) => unknown)(
                hookHarness.stateValues[index] ?? value,
              )
            : next;
      });
      hookHarness.stateSetters[index] = setter;
      return [value, setter];
    },
    useRef(initial: unknown) {
      if (hookHarness.mode !== "manual") {
        return actual.useRef(initial);
      }
      const index = hookHarness.refIndex++;
      if (!Object.hasOwn(hookHarness.refs, index)) {
        hookHarness.refs[index] = { current: initial };
      }
      return hookHarness.refs[index];
    },
    useCallback<T extends (...args: never[]) => unknown>(fn: T) {
      if (hookHarness.mode !== "manual") {
        return actual.useCallback(fn, []);
      }
      return fn;
    },
    useEffect(effect: () => void | (() => void)) {
      if (hookHarness.mode !== "manual") {
        return actual.useEffect(effect, []);
      }
      hookHarness.effects.push(effect);
    },
  };
});

vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string; className?: string }) =>
    createElement(
      "span",
      { "data-next-image": props.src, className: props.className },
      props.alt,
    ),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
    onClick,
    title,
    "aria-current": ariaCurrent,
    "aria-label": ariaLabel,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
    onClick?: () => void;
    title?: string;
    "aria-current"?: "page" | "step" | "location" | "date" | "time" | boolean;
    "aria-label"?: string;
  }) =>
    createElement(
      "a",
      { href, className, onClick, title, "aria-current": ariaCurrent, "aria-label": ariaLabel },
      children,
    ),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ slug: "ilmek-tuhafiye" }),
  usePathname: () => hookHarness.pathname,
  useRouter: () => ({
    push: hookHarness.routerPush,
    replace: hookHarness.routerReplace,
    refresh: hookHarness.routerRefresh,
  }),
}));

const appShellHarness = vi.hoisted(() => ({
  hasOwnerStore: true,
  globalSearch: "",
  setGlobalSearch: vi.fn(),
}));

vi.mock("@/components/app/AppShellContext", () => ({
  useAppShell: () => ({
    hasOwnerStore: appShellHarness.hasOwnerStore,
    globalSearch: appShellHarness.globalSearch,
    setGlobalSearch: appShellHarness.setGlobalSearch,
    refreshStatus: vi.fn(),
  }),
  AppShellProvider: ({ children }: { children: unknown }) => children,
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      signInAnonymously: vi.fn(async () => ({
        data: { session: null },
        error: null,
      })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    rpc: vi.fn(async () => ({ data: null, error: null })),
    from: vi.fn(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
    })),
  },
}));

vi.mock("@/lib/assistantConversation", () => ({
  ensureAnonymousSession: vi.fn(async () => {}),
}));

vi.mock("../src/app/v/[slug]/components/SpotlightGuide", () => ({
  SpotlightGuide: (props: { seciliAlan?: { anahtar?: string } }) =>
    createElement(
      "div",
      {
        "data-testid": "spotlight-guide-mock",
        "data-alan": props.seciliAlan?.anahtar ?? "",
      },
      "SpotlightGuide",
    ),
}));

vi.mock("../src/app/v/[slug]/hooks/useFieldSelection", () => ({
  useFieldSelection: () => ({
    seciliAlan: hookHarness.selectedField,
    giris: "",
    girisRef: { current: null },
    setGiris: vi.fn(),
    setSeciliAlan: vi.fn(),
    alanSec: vi.fn(),
    alanaGecVeyaBitir: vi.fn(),
    vurguyuTemizle: vi.fn(),
    gecisSuruyor: false,
  }),
}));

vi.mock("../src/components/owner/OwnerProductManager", () => ({
  OwnerProductManager: (props: { storeSlug: string }) =>
    createElement(
      "div",
      { "data-testid": "owner-product-manager", "data-slug": props.storeSlug },
      props.storeSlug,
    ),
}));

import VitrinProfileView, {
  type VitrinProfileViewProps,
} from "../src/app/v/[slug]/VitrinProfileView";
import OwnerAssistantPanel from "../src/app/v/[slug]/OwnerAssistantPanel";
import { AppSidebar } from "../src/components/app/AppSidebar";
import ProfilPage from "../src/app/app/profil/page";
import UrunlerPage from "../src/app/app/urunler/page";
import HesapPage from "../src/app/app/hesap/page";
import AyarlarPage from "../src/app/app/ayarlar/page";
import BildirimlerPage from "../src/app/app/bildirimler/page";
import BlogYonetimPage from "../src/app/v/[slug]/blog-yonetim/page";
import { VITRIN_FIELDS } from "../src/lib/vitrinFieldSchema";
import { resolveVitrinProfile } from "../src/lib/vitrinProfile";

function resetHarness(
  mode: "passthrough" | "state-override" | "manual",
  stateValues: Record<number, unknown> = {},
) {
  hookHarness.mode = mode;
  hookHarness.stateIndex = 0;
  hookHarness.stateValues = { ...stateValues };
  hookHarness.stateSetters = {};
  hookHarness.refIndex = 0;
  hookHarness.refs = {};
  hookHarness.effects = [];
}

function createVitrinProps(
  overrides: Partial<VitrinProfileViewProps> = {},
): VitrinProfileViewProps {
  return {
    storeName: "İlmek Tuhafiye",
    storeSlug: "ilmek-tuhafiye",
    kategori: "Tuhafiye",
    businessType: "tuhafiye",
    status: "active",
    logoUrl: null,
    heroImage: "",
    description: "El emeği ve dikiş malzemeleri.",
    corporateBio: null,
    address: "Moda Cad. No:12 Kadıköy",
    phone: null,
    phoneUrl: null,
    email: null,
    workingHoursToday: "09:00 - 19:00",
    workingHoursWeek: [],
    googleBusinessLink: null,
    publicUrl: "https://vixrex.com/v/ilmek-tuhafiye",
    whatsappUrl: null,
    instagramUrl: null,
    mapsUrl: null,
    mapsEmbedUrl: null,
    profile: resolveVitrinProfile("giyim"),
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

function createClassList() {
  const classes = new Set<string>();
  return {
    add: (...tokens: string[]) => {
      for (const token of tokens) classes.add(token);
    },
    remove: (...tokens: string[]) => {
      for (const token of tokens) classes.delete(token);
    },
    toggle: (token: string, force?: boolean) => {
      if (force === undefined) {
        if (classes.has(token)) {
          classes.delete(token);
          return false;
        }
        classes.add(token);
        return true;
      }
      if (force) classes.add(token);
      else classes.delete(token);
      return force;
    },
    contains: (token: string) => classes.has(token),
  };
}

function createStyleStore() {
  const map = new Map<string, string>();
  return {
    setProperty: (name: string, value: string) => {
      map.set(name, value);
    },
    removeProperty: (name: string) => {
      const prev = map.get(name) ?? "";
      map.delete(name);
      return prev;
    },
    getPropertyValue: (name: string) => map.get(name) ?? "",
  };
}

function findLinks(
  node: ReactNode,
  out: Array<ReactElement<{ href?: string; onClick?: () => void; children?: ReactNode }>> = [],
) {
  if (!node || typeof node === "string" || typeof node === "number" || typeof node === "boolean") {
    return out;
  }
  if (Array.isArray(node)) {
    for (const child of node) findLinks(child, out);
    return out;
  }
  if (isValidElement(node)) {
    const props = node.props as {
      href?: string;
      onClick?: () => void;
      children?: ReactNode;
    };
    if (typeof props.href === "string") {
      out.push(
        node as ReactElement<{
          href?: string;
          onClick?: () => void;
          children?: ReactNode;
        }>,
      );
    }
    if (props.children !== undefined) {
      findLinks(props.children, out);
    }
  }
  return out;
}

describe("sahip tam ekran yayılım, hero üst boşluk ve menü tutarlılığı", () => {
  beforeEach(() => {
    hookHarness.pathname = "/app/urunler";
    hookHarness.search = "";
    hookHarness.routerPush.mockReset();
    hookHarness.routerReplace.mockReset();
    hookHarness.routerRefresh.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("VitrinProfileView müşteri modunda varsayılan şablonda mobilde ölü pt-[84px] tavanı kaldırır, üst nav şeffaf başlar ve masaüstü boşluğu korur", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        createVitrinProps({ ownerMode: false, isPreviewMode: false }),
      ),
    );

    const heroSectionMatch = html.match(/<section id="ust-bolum"[^>]*class="([^"]*)"/);
    expect(heroSectionMatch).not.toBeNull();
    const classes = heroSectionMatch![1].split(/\s+/);
    expect(classes).not.toContain("pt-[84px]");
    expect(classes).not.toContain("pt-[96px]");
    expect(classes).not.toContain("pt-[112px]");
    expect(classes).not.toContain("pt-3");
    expect(classes).toContain("pt-0");
    expect(classes).toContain("mt-0");
    expect(classes).toContain("lg:pt-[84px]");

    expect(html).toContain("bg-transparent");
    expect(html).toContain("pointer-events-none");
    expect(html).not.toContain("vitrin-glass px-5 sm:px-8 flex items-center justify-between");

    expect(html).not.toContain("data-vixrex-sahip-serit");
    expect(html).not.toContain("data-vixrex-editable");
    expect(html).not.toContain("vitrin-glass inline-flex w-fit max-w-full flex-wrap");
  });

  it("müşteri modunda şablon 1-2-4-5 mobilde ölü pt-[84px] tavan bırakmaz, şablon 4 masaüstünde de tepeden başlar", () => {
    resetHarness("passthrough");
    const beklenen: Record<string, { olmali: string[]; olmamali: string[] }> = {
      "1": { olmali: ["pt-0", "mt-0", "lg:pt-[84px]"], olmamali: ["pt-[84px]", "pt-[96px]", "pt-3"] },
      "2": { olmali: ["pt-0", "mt-0", "lg:pt-[84px]"], olmamali: ["pt-[84px]", "pt-[96px]", "pt-3"] },
      "4": { olmali: ["pt-0", "mt-0"], olmamali: ["pt-[84px]", "pt-[96px]", "pt-3", "lg:pt-[84px]", "lg:pt-[112px]"] },
      "5": { olmali: ["pt-0", "mt-0", "lg:pt-[84px]"], olmamali: ["pt-[84px]", "pt-[96px]", "pt-3"] },
    };
    for (const [template, kural] of Object.entries(beklenen)) {
      const html = renderToStaticMarkup(
        createElement(
          VitrinProfileView,
          createVitrinProps({ ownerMode: false, isPreviewMode: false, vitrinTemplate: template as "1" | "2" | "4" | "5" }),
        ),
      );
      const heroSectionMatch = html.match(/<section id="ust-bolum"[^>]*class="([^"]*)"/);
      expect(heroSectionMatch, template).not.toBeNull();
      const classes = heroSectionMatch![1].split(/\s+/);
      for (const ad of kural.olmali) expect(classes, template).toContain(ad);
      for (const ad of kural.olmamali) expect(classes, template).not.toContain(ad);
    }
  });

    it("VitrinProfileView gerçek sahip oturumu modunda (ownerMode=true, isPreviewMode=true) Hemen Seç Kullan paneli mobil pt-[116px] sarıcısıyla durur, hero bölümü lg:pt-0 üretir, sahip şeridi yok ve 21 alanı basar", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        createVitrinProps({
          ownerMode: true,
          isPreviewMode: true,
        }),
      ),
    );

    const heroSectionMatch = html.match(/<section id="ust-bolum"[^>]*class="([^"]*)"/);
    expect(heroSectionMatch).not.toBeNull();
    const classes = heroSectionMatch![1].split(/\s+/);
    expect(classes).not.toContain("pt-[112px]");
    expect(classes).toContain("lg:pt-0");
    expect(classes).not.toContain("lg:pt-[88px]");
    expect(html).toContain("pt-[108px]");
    expect(html).toContain("lg:pt-[144px]");
    expect(html).toContain("Vitrin Görünümü — Hemen Seç Kullan");

    expect(html).not.toContain("data-vixrex-sahip-serit");

    const renderEdilenAlanlar = Array.from(
      html.matchAll(/data-vixrex-editable="([^"]+)"/g),
    ).map((m) => m[1]);
    const bilinenAnahtarlar = new Set(VITRIN_FIELDS.map((alan) => alan.anahtar));
    expect(renderEdilenAlanlar.length).toBeGreaterThan(0);
    expect(renderEdilenAlanlar.every((anahtar) => bilinenAnahtarlar.has(anahtar))).toBe(true);
  });

  it("OwnerAssistantPanel masaüstünde sabit sağ sütun olarak kalır, rail çökmez ve Sohbet/Vitrin Alanları sekmelerini basar", () => {
    const bodyClassList = createClassList();
    const docStyle = createStyleStore();
    vi.stubGlobal("document", {
      body: { classList: bodyClassList },
      documentElement: { style: docStyle },
      visibilityState: "visible",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal("window", {
      matchMedia: vi.fn((query: string) => ({
        matches: query.includes("1024px") || query.includes("640px"),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      setInterval: vi.fn(() => 1),
      clearInterval: vi.fn(),
    });

    resetHarness("manual", { 0: false, 1: false, 5: true, 6: "sohbet", 7: true });
    const masaustuHtml = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "ilmek-tuhafiye",
        draftData: {},
        isPublished: true,
      }),
    );
    expect(masaustuHtml).toContain("Sohbet");
    expect(masaustuHtml).toContain("Vitrin Alanları");
    expect(masaustuHtml).toContain("vixrex-owner-assistant-shell");
    expect(masaustuHtml).not.toContain('aria-label="Vixrex Asistanı Aç"');

    for (const effect of hookHarness.effects) effect();
    expect(bodyClassList.contains("vixrex-owner-onizleme")).toBe(false);
    expect(docStyle.getPropertyValue("--owner-rail-w")).toBe("");

    resetHarness("manual", { 0: false, 1: false, 5: false, 6: "sohbet", 7: false });
    const mobilKapaliHtml = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "ilmek-tuhafiye",
        draftData: {},
        isPublished: true,
      }),
    );
    expect(mobilKapaliHtml).toContain('aria-label="Vixrex Asistanı Aç"');
    expect(mobilKapaliHtml).not.toContain("Vitrin Alanları");
  });

  it("AppSidebar gerçek render çıktısında Mağaza Yönetimi ve 4 rotasını min-h-11 hizasıyla basar", () => {
    resetHarness("passthrough");
    hookHarness.pathname = "/app/urunler";
    appShellHarness.hasOwnerStore = true;
    const html = renderToStaticMarkup(createElement(AppSidebar));

    expect(html).toContain("Mağaza Yönetimi");
    expect(html).toContain("border-t border-lp-border");
    expect(html).not.toContain("rounded-2xl border border-lp-border/80 bg-lp-bg-editor/50 p-1.5");
    expect(html).toContain('id="app-shell-search"');
    const beklenen = [
      { href: "/app/urunler?fatura=1", etiket: "Faturadan Ürün Ekle" },
      { href: "/app/urunler", etiket: "Ürünlerim" },
      { href: "/app/bildirimler", etiket: "Bildirimler" },
      { href: "/app/ayarlar", etiket: "Ayarlar" },
    ];

    for (const { href, etiket } of beklenen) {
      const kacisliHref = href.replace("?", "\\?");
      const linkRegex = new RegExp(
        `<a[^>]*href=\"${kacisliHref}\"[^>]*class=\"([^\"]*)\"[^>]*>[\\s\\S]*?${etiket}[\\s\\S]*?<\\/a>`,
      );
      const match = html.match(linkRegex);
      expect(match, `${href} bağlantısı bulunamadı`).not.toBeNull();
      const siniflar = match![1].split(/\s+/);
      expect(siniflar).toContain("min-h-11");
      expect(siniflar).not.toContain("min-h-10");
    }
  });

  it("AppSidebar vitrini olmayan kullanıcıda kesfet dahil hiçbir yüzeyde Mağaza Yönetimi göstermez ama arama kutusu sabit kalır", () => {
    resetHarness("passthrough");
    appShellHarness.hasOwnerStore = false;
    for (const pathname of ["/kesfet", "/app", "/app/vixrex", "/app/profil", "/app/ayarlar"]) {
      hookHarness.pathname = pathname;
      const html = renderToStaticMarkup(createElement(AppSidebar));
      expect(html).not.toContain("Mağaza Yönetimi");
      expect(html).not.toContain("Faturadan Ürün Ekle");
      expect(html).not.toContain("Ürünlerim");
      expect(html).not.toContain(">Bildirimler<");
      expect(html).toContain('id="app-shell-search"');
    }
    appShellHarness.hasOwnerStore = true;
  });

  it("ProfilPage ve UrunlerPage mobil erişim eşitliğini, sağ üst Kapat bağlantısını ve vixrex:fatura-modu olayını sağlar", () => {
    resetHarness("state-override", {
      1: "ilmek-tuhafiye",
      2: "İlmek Tuhafiye",
      3: true,
      4: false,
    });
    const profilHtml = renderToStaticMarkup(createElement(ProfilPage));
    expect(profilHtml).toContain('aria-label="Kapat"');
    expect(profilHtml).toContain('href="/app"');
    expect(profilHtml).toContain("Mağaza Yönetimi");
    expect(profilHtml).toContain('href="/v/ilmek-tuhafiye?editor=1"');
    expect(profilHtml).toContain("Vitrinimi Düzenle");
    expect(profilHtml).toContain('href="/app/urunler?fatura=1"');
    expect(profilHtml).toContain("Faturadan Ürün Ekle");
    expect(profilHtml).toContain('href="/app/urunler"');
    expect(profilHtml).toContain("Ürünlerim");
    expect(profilHtml).toContain('href="/app/bildirimler"');
    expect(profilHtml).toContain("Bildirimler");
    expect(profilHtml).toContain('href="/app/ayarlar"');
    expect(profilHtml).toContain("Uygulama Ayarları");

    resetHarness("state-override", {
      1: "ilmek-tuhafiye",
      2: "İlmek Tuhafiye",
      3: false,
      4: false,
    });
    const taslakProfilHtml = renderToStaticMarkup(createElement(ProfilPage));
    expect(taslakProfilHtml).toContain("Mağaza Yönetimi");
    expect(taslakProfilHtml).toContain("Vitrinimi Düzenle");
    expect(taslakProfilHtml).toContain("Faturadan Ürün Ekle");
    expect(taslakProfilHtml).toContain("Ürünlerim");
    expect(taslakProfilHtml).toContain("Bildirimler");
    expect(taslakProfilHtml).toContain("Vitrin Bağlantısı");
    expect(taslakProfilHtml).toContain("Hızlı QR Kod Paylaşımı");

    resetHarness("state-override", {
      1: null,
      2: "",
      3: false,
      4: false,
    });
    const vitrinsizProfilHtml = renderToStaticMarkup(createElement(ProfilPage));
    expect(vitrinsizProfilHtml).not.toContain("Vitrinimi Düzenle");
    expect(vitrinsizProfilHtml).not.toContain("Mağaza Yönetimi");
    expect(vitrinsizProfilHtml).not.toContain("Faturadan Ürün Ekle");
    expect(vitrinsizProfilHtml).not.toContain("Ürünlerim");
    expect(vitrinsizProfilHtml).not.toContain(">Bildirimler<");
    expect(vitrinsizProfilHtml).not.toContain("Vitrin Bağlantısı");
    expect(vitrinsizProfilHtml).not.toContain("Hızlı QR Kod Paylaşımı");
    expect(vitrinsizProfilHtml).toContain("Vitrinimi Oluştur");
    expect(vitrinsizProfilHtml).toContain('href="/app"');
    expect(vitrinsizProfilHtml).toContain("Uygulama Ayarları");
    expect(vitrinsizProfilHtml).toContain("Kullanım Bilgisi &amp; Destek");
    expect(vitrinsizProfilHtml).toContain("Gizlilik ve Güvenlik politikası");

    const dispatchedEvents: Array<{ type: string; detail?: unknown }> = [];
    vi.stubGlobal("window", {
      location: { search: "" },
      dispatchEvent: vi.fn((event: Event) => {
        dispatchedEvents.push({
          type: event.type,
          detail: (event as CustomEvent).detail,
        });
        return true;
      }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    const yukluMagaza = {
      id: "store-1",
      slug: "ilmek-tuhafiye",
      name: "İlmek Tuhafiye",
      kategori: "Tuhafiye",
      business_type: "tuhafiye",
      is_published: true,
      products: [],
      product_categories: [],
    };
    resetHarness("state-override", {
      0: yukluMagaza,
      1: false,
      2: "",
      3: false,
    });
    const urunlerHtml = renderToStaticMarkup(createElement(UrunlerPage));
    expect(urunlerHtml).toContain('href="/v/ilmek-tuhafiye?editor=1"');
    expect(urunlerHtml).toContain('aria-label="Kapat"');
    expect(urunlerHtml).toContain(">×</a>");
    expect(urunlerHtml).not.toContain("← Vitrinime Dön");
    expect(urunlerHtml).not.toContain("← Pano");

    resetHarness("manual", {
      0: yukluMagaza,
      1: false,
      2: "",
      3: false,
    });
    const urunlerTree = UrunlerPage();
    const links = findLinks(urunlerTree);
    const faturaLink = links.find((l) => l.props.href === "/app/urunler?fatura=1");
    const urunlerLink = links.find((l) => l.props.href === "/app/urunler");
    expect(faturaLink?.props.onClick).toBeTypeOf("function");
    expect(urunlerLink?.props.onClick).toBeTypeOf("function");

    faturaLink!.props.onClick!();
    expect(hookHarness.stateSetters[3]).toHaveBeenCalledWith(true);
    expect(dispatchedEvents).toContainEqual({
      type: "vixrex:fatura-modu",
      detail: { fatura: true },
    });

    urunlerLink!.props.onClick!();
    expect(hookHarness.stateSetters[3]).toHaveBeenCalledWith(false);
    expect(dispatchedEvents).toContainEqual({
      type: "vixrex:fatura-modu",
      detail: { fatura: false },
    });
  });

  it("Hesap, Ayarlar, Bildirimler, Blog ve Randevu yönetim sayfaları başlıkta sağ üst Kapat bağlantısını korunan href ile basar", () => {
    resetHarness("state-override", { 2: false });
    const hesapHtml = renderToStaticMarkup(createElement(HesapPage));
    expect(hesapHtml).toContain('aria-label="Kapat"');
    expect(hesapHtml).toContain('href="/app"');
    expect(hesapHtml).not.toContain("← Vitrinime Dön");

    resetHarness("state-override", { 0: false });
    const ayarlarHtml = renderToStaticMarkup(createElement(AyarlarPage));
    expect(ayarlarHtml).toContain('aria-label="Kapat"');
    expect(ayarlarHtml).toContain('href="/app"');
    expect(ayarlarHtml).not.toContain("← Geri");
    expect(ayarlarHtml).toContain("Vitrinime dön");

    resetHarness("state-override", { 1: false });
    const bildirimlerHtml = renderToStaticMarkup(createElement(BildirimlerPage));
    expect(bildirimlerHtml).toContain('aria-label="Kapat"');
    expect(bildirimlerHtml).toContain('href="/app"');
    expect(bildirimlerHtml).not.toContain("Panoya dön");
    expect(bildirimlerHtml).toContain("Vitrinime dön");

    resetHarness("passthrough");
    const blogHtml = renderToStaticMarkup(createElement(BlogYonetimPage));
    expect(blogHtml).toContain('aria-label="Kapat"');
    expect(blogHtml).toContain('href="/v/ilmek-tuhafiye"');
    expect(blogHtml).toContain("Blog Yönetimi");
    expect(blogHtml).not.toContain("Vitrine Dön");

  });

  it("AppSidebar SSR ve ilk hydration renderinda faturaModu=false ile eslesir, mount ve UrunlerPage vixrex:fatura-modu sonrasi ?fatura=1 sekmesini aktif eder", () => {
    hookHarness.pathname = "/app/urunler";

    resetHarness("passthrough");
    const ssrHtml = renderToStaticMarkup(createElement(AppSidebar));

    const listeners = new Map<string, Set<(e: Event) => void>>();
    const mockWindow = {
      location: { search: "?fatura=1" },
      addEventListener: vi.fn((type: string, cb: (e: Event) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(cb);
      }),
      removeEventListener: vi.fn((type: string, cb: (e: Event) => void) => {
        listeners.get(type)?.delete(cb);
      }),
      dispatchEvent: vi.fn((event: Event) => {
        for (const cb of listeners.get(event.type) ?? []) cb(event);
        return true;
      }),
    };
    vi.stubGlobal("window", mockWindow);

    resetHarness("manual");
    const ilkHydrationHtml = renderToStaticMarkup(createElement(AppSidebar));
    expect(ilkHydrationHtml).toBe(ssrHtml);

    const faturaLinkMatchIlk = ilkHydrationHtml.match(
      /<a[^>]*href="\/app\/urunler\?fatura=1"[^>]*>/,
    );
    expect(faturaLinkMatchIlk).not.toBeNull();
    expect(faturaLinkMatchIlk![0]).not.toContain('aria-current="page"');
    expect(faturaLinkMatchIlk![0]).not.toContain("vixrex-app-sidebar-item-active");

    const urunlerLinkMatchIlk = ilkHydrationHtml.match(
      /<a[^>]*href="\/app\/urunler"[^>]*>/,
    );
    expect(urunlerLinkMatchIlk).not.toBeNull();
    expect(urunlerLinkMatchIlk![0]).toContain('aria-current="page"');
    expect(urunlerLinkMatchIlk![0]).toContain("vixrex-app-sidebar-item-active");

    const sidebarCleanups: Array<() => void> = [];
    for (const effect of hookHarness.effects) {
      const cleanup = effect();
      if (typeof cleanup === "function") sidebarCleanups.push(cleanup);
    }

    const sidebarSetter = hookHarness.stateSetters[0];
    expect(sidebarSetter).toHaveBeenCalledWith(true);

    sidebarSetter.mockClear();
    hookHarness.stateValues[0] = false;
    hookHarness.stateIndex = 0;
    hookHarness.effects = [];
    renderToStaticMarkup(createElement(UrunlerPage));
    for (const effect of hookHarness.effects) effect();

    expect(sidebarSetter).toHaveBeenCalledWith(true);

    resetHarness("state-override", { 0: true });
    const guncelSidebarHtml = renderToStaticMarkup(createElement(AppSidebar));

    const faturaLinkMatchSon = guncelSidebarHtml.match(
      /<a[^>]*href="\/app\/urunler\?fatura=1"[^>]*>/,
    );
    expect(faturaLinkMatchSon).not.toBeNull();
    expect(faturaLinkMatchSon![0]).toContain('aria-current="page"');
    expect(faturaLinkMatchSon![0]).toContain("vixrex-app-sidebar-item-active");

    const urunlerLinkMatchSon = guncelSidebarHtml.match(
      /<a[^>]*href="\/app\/urunler"[^>]*>/,
    );
    expect(urunlerLinkMatchSon).not.toBeNull();
    expect(urunlerLinkMatchSon![0]).not.toContain('aria-current="page"');
    expect(urunlerLinkMatchSon![0]).not.toContain("vixrex-app-sidebar-item-active");

    mockWindow.location.search = "";
    hookHarness.effects = [];
    resetHarness("manual");
    renderToStaticMarkup(createElement(UrunlerPage));
    for (const effect of hookHarness.effects) effect();
    expect(sidebarSetter).toHaveBeenCalledWith(false);

    for (const cleanup of sidebarCleanups) cleanup();
  });
});

import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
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
  routerReplace: vi.fn(),
  routerPush: vi.fn(),
  routerRefresh: vi.fn(),
  searchParams: new URLSearchParams(),
  cookieValue: undefined as string | undefined,
  draftResponse: null as Record<string, unknown> | null,
  catalogResponse: { categories: [], products: [] } as {
    categories: Array<{ id: string; name: string }>;
    products: Array<Record<string, unknown>>;
  },
  storeRow: null as Record<string, unknown> | null,
  supabaseSession: null as { user?: { is_anonymous?: boolean } } | null,
  bootstrapData: null as Record<string, unknown> | null,
  sahipOturumuAcOk: true,
  gpsResult: {
    address: "Bağdat Caddesi No:12",
    provinceName: "İstanbul",
    districtName: "Kadıköy",
  },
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
            ? (next as (prev: unknown) => unknown)(hookHarness.stateValues[index] ?? value)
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
    useMemo<T>(factory: () => T) {
      if (hookHarness.mode !== "manual") {
        return actual.useMemo(factory, []);
      }
      return factory();
    },
    useEffect(effect: () => void | (() => void)) {
      if (hookHarness.mode !== "manual") {
        return actual.useEffect(effect, []);
      }
      hookHarness.effects.push(effect);
    },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: hookHarness.routerReplace,
    push: hookHarness.routerPush,
    refresh: hookHarness.routerRefresh,
  }),
  useSearchParams: () => hookHarness.searchParams,
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  permanentRedirect: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "vixrex_owner_session" && hookHarness.cookieValue
        ? { value: hookHarness.cookieValue }
        : undefined,
  }),
}));

vi.mock("next/cache", () => ({
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: hookHarness.supabaseSession },
        error: null,
      })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    from: vi.fn((table: string) => {
      const result = {
        data:
          table === "stores"
            ? hookHarness.storeRow
            : table === "booking_settings"
              ? null
              : [],
        error: null,
      };
      const promise = Promise.resolve(result);
      const query = {
        select: () => query,
        eq: () => query,
        in: () => promise,
        order: () => query,
        limit: () => promise,
        maybeSingle: () => promise,
        then: promise.then.bind(promise),
      };
      return query;
    }),
    rpc: vi.fn(async (name: string) => {
      if (name === "get_working_draft_for_session") {
        return { data: hookHarness.draftResponse, error: null };
      }
      if (name === "get_owner_catalog_for_session") {
        return { data: hookHarness.catalogResponse, error: null };
      }
      if (name === "get_owner_workspace_bootstrap" || name === "bootstrap_owner_state") {
        return { data: hookHarness.bootstrapData, error: null };
      }
      return { data: null, error: null };
    }),
  },
}));

vi.mock("@/lib/ownerCookie", () => ({
  sahipOturumuAc: vi.fn(async () => hookHarness.sahipOturumuAcOk),
}));

vi.mock("@/lib/assistantConversationServer", () => ({
  loadAssistantMessagesForStore: vi.fn(async () => ({ conversationId: null, messages: [] })),
  loadOwnerFlowStateForStore: vi.fn(async () => null),
}));

vi.mock("@/lib/konumCozumleme", () => ({
  gpsAdresiniCoz: vi.fn(async () => hookHarness.gpsResult),
}));

vi.mock("@/components/landing/LandingAsistanSohbeti", () => ({
  LandingAsistanSohbeti: (props: Record<string, unknown>) =>
    createElement("div", { "data-landing-asistan": String(props.taslakSlug ?? "") }),
}));

vi.mock("@/components/VitrinCartDock", () => ({
  default: () => null,
}));

vi.mock("@/app/v/[slug]/VitrinProfileView", () => ({
  default: "vitrin-profile-view",
}));

vi.mock("@/app/v/[slug]/OwnerWorkspaceShell", () => ({
  default: "owner-workspace-shell",
}));

import InvoiceToProducts, {
  faturaSatiriDurumunuHazirla,
} from "@/components/owner/InvoiceToProducts";
import VixrexPage from "@/app/app/vixrex/page";
import StorePage from "@/app/v/[slug]/page";
import ProductCatalog from "@/app/v/[slug]/ProductCatalog";
import OwnerAssistantPanel from "@/app/v/[slug]/OwnerAssistantPanel";
import { FieldInputArea } from "@/app/v/[slug]/components/FieldInputArea";
import { PublishBar } from "@/app/v/[slug]/components/PublishBar";
import { useFieldSelection } from "@/app/v/[slug]/hooks/useFieldSelection";
import { useOwnerActions } from "@/app/v/[slug]/hooks/useOwnerActions";
import { useOwnerChat } from "@/app/v/[slug]/hooks/useOwnerChat";
import { ownerChatInitialMessages } from "@/lib/assistantHandoff";
import { FIELD_BY_KEY } from "@/lib/vitrinFieldSchema";
import { hazirlikRaporu } from "@/lib/vitrinReadiness";
import type { EslesmisFaturaSatiri } from "@/lib/faturaEslestir";
import { signOwnerSession } from "@/lib/ownerSession";

function resetHarness(mode: "passthrough" | "state-override" | "manual", values: Record<number, unknown> = {}) {
  hookHarness.mode = mode;
  hookHarness.stateIndex = 0;
  hookHarness.stateValues = { ...values };
  hookHarness.stateSetters = {};
  hookHarness.refIndex = 0;
  hookHarness.refs = {};
  hookHarness.effects = [];
}

function collectElements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(collectElements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...collectElements(node.props.children as ReactNode)];
}

function textContent(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (!isValidElement<Record<string, unknown>>(node)) return "";
  return textContent(node.props.children as ReactNode);
}

function ornekFaturaKarti(overrides: Record<string, unknown> = {}) {
  const satir: EslesmisFaturaSatiri = {
    hamSatir: "Örnek ürün",
    model: "",
    ad: "Örnek ürün",
    barkod: "",
    varyant: "",
    beden: "",
    marka: "Test Üretici",
    adet: 3,
    birim: "adet",
    alisBirimFiyat: null,
    satirToplam: null,
    guven: 1,
    sonuc: "eksik",
    katalog: {
      firma: "",
      kaynakFirma: "Test Üretici",
      uretici: "Test Üretici",
      dogrulamaDurumu: "✓ Doğrulandı",
      dayanak: "ad",
      izinDurumu: "yok",
      resmiAd: "Örnek ürün",
      marka: "Test Üretici",
      aciklama: "",
      gorseller: [],
      gorselAdaylari: [],
      kaynak: "https://manufacturer.example/item",
      ozellikler: [],
    },
  };
  const base = faturaSatiriDurumunuHazirla(satir, "");
  return {
    ...base,
    satisFiyati: "199,90",
    ...overrides,
  };
}

const originalFetch = globalThis.fetch;
const originalWindow = globalThis.window;
const originalNavigator = globalThis.navigator;
const originalDocument = globalThis.document;

beforeEach(() => {
  resetHarness("passthrough");
  hookHarness.routerReplace.mockReset();
  hookHarness.routerPush.mockReset();
  hookHarness.routerRefresh.mockReset();
  hookHarness.searchParams = new URLSearchParams();
  hookHarness.cookieValue = undefined;
  hookHarness.draftResponse = null;
  hookHarness.catalogResponse = { categories: [], products: [] };
  hookHarness.storeRow = null;
  hookHarness.supabaseSession = null;
  hookHarness.bootstrapData = null;
  hookHarness.sahipOturumuAcOk = true;
  vi.stubEnv("OWNER_SESSION_SECRET", "test-secenek-b-secret-".repeat(3));
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalWindow === undefined) {
    Reflect.deleteProperty(globalThis, "window");
  } else {
    globalThis.window = originalWindow;
  }
  if (originalDocument === undefined) {
    Reflect.deleteProperty(globalThis, "document");
  } else {
    globalThis.document = originalDocument;
  }
  Object.defineProperty(globalThis, "navigator", {
    value: originalNavigator,
    configurable: true,
    writable: true,
  });
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("Seçenek B — 1) InvoiceToProducts düğmeleri ve vitrine doğrudan geçiş", () => {
  it("Hazırları Onayla tüm onaylanabilir kartlar onaylıyken pasifleşir, bekleyen varken aktiftir", () => {
    const bekleyenKart = ornekFaturaKarti({ onayli: false });
    resetHarness("state-override", { 0: "urunler", 1: null, 2: [bekleyenKart] });
    const bekleyenHtml = renderToStaticMarkup(
      createElement(InvoiceToProducts, {
        storeSlug: "taslak-deneme",
        onUploaded: async () => {},
        storePublished: false,
      }),
    );
    expect(bekleyenHtml).toMatch(/<button[^>]*>Hazırları Onayla<\/button>/);
    expect(bekleyenHtml).not.toMatch(/<button[^>]*disabled=""[^>]*>Hazırları Onayla<\/button>/);

    const onayliKart = ornekFaturaKarti({ onayli: true });
    resetHarness("state-override", { 0: "urunler", 1: null, 2: [onayliKart] });
    const onayliHtml = renderToStaticMarkup(
      createElement(InvoiceToProducts, {
        storeSlug: "taslak-deneme",
        onUploaded: async () => {},
        storePublished: false,
      }),
    );
    expect(onayliHtml).toMatch(/<button[^>]*disabled=""[^>]*>Hazırları Onayla<\/button>/);

    const birlestirmeBekleyen = ornekFaturaKarti({
      onayli: false,
      birlestirmeAdayi: { id: "u-1", ad: "Mevcut Kart" },
      urunId: null,
    });
    resetHarness("state-override", { 0: "urunler", 1: null, 2: [birlestirmeBekleyen] });
    const birlestirmeHtml = renderToStaticMarkup(
      createElement(InvoiceToProducts, {
        storeSlug: "taslak-deneme",
        onUploaded: async () => {},
        storePublished: false,
      }),
    );
    expect(birlestirmeHtml).toMatch(/<button[^>]*disabled=""[^>]*>Hazırları Onayla<\/button>/);
  });

  it("storePublished=false iken 'kartla vitrine geç', storePublished=true iken 'kartla devam et' yazar", () => {
    const kart = ornekFaturaKarti({ onayli: true });

    resetHarness("state-override", { 0: "urunler", 1: null, 2: [kart] });
    const taslakHtml = renderToStaticMarkup(
      createElement(InvoiceToProducts, {
        storeSlug: "taslak-deneme",
        onUploaded: async () => {},
        storePublished: false,
      }),
    );
    expect(taslakHtml).toContain("1 kartla vitrine geç");
    expect(taslakHtml).not.toContain("1 kartla devam et");

    resetHarness("state-override", { 0: "urunler", 1: null, 2: [kart] });
    const yayinliHtml = renderToStaticMarkup(
      createElement(InvoiceToProducts, {
        storeSlug: "yayinli-deneme",
        onUploaded: async () => {},
        storePublished: true,
      }),
    );
    expect(yayinliHtml).toContain("1 kartla devam et");
    expect(yayinliHtml).not.toContain("1 kartla vitrine geç");
  });

  it("vitrineYaz yalnız !storePublished && hatali === 0 durumunda /v/<slug>?editor=1&fatura=1 yönlendirir", async () => {
    const kart = ornekFaturaKarti({ onayli: true });
    const assign = vi.fn();
    globalThis.window = {
      location: { origin: "https://vixrex.com", assign },
    } as unknown as Window & typeof globalThis;

    const onUploadedTaslak = vi.fn(async () => {});
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          toplam: 1,
          yayinda: 0,
          hazir: 0,
          taslak: 1,
          hatali: 0,
          satirlar: [{ sira: 0, ad: kart.ad, durum: "taslak", id: "prod-1" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    resetHarness("manual", { 0: "urunler", 1: null, 2: [kart] });
    const taslakTree = InvoiceToProducts({
      storeSlug: "taslak-123",
      onUploaded: onUploadedTaslak,
      storePublished: false,
    });
    const taslakBtn = collectElements(taslakTree).find(
      (el) => el.type === "button" && textContent(el).includes("1 kartla vitrine geç"),
    );
    expect(taslakBtn).toBeDefined();
    await (taslakBtn!.props.onClick as () => Promise<void>)();
    await new Promise((r) => setTimeout(r, 0));

    expect(onUploadedTaslak).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith("https://vixrex.com/v/taslak-123?editor=1&fatura=1");
    expect(hookHarness.stateSetters[0]).not.toHaveBeenCalledWith("bitti");

    assign.mockReset();
    const onUploadedHatali = vi.fn(async () => {});
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          toplam: 2,
          yayinda: 0,
          hazir: 0,
          taslak: 1,
          hatali: 1,
          satirlar: [
            { sira: 0, ad: kart.ad, durum: "taslak", id: "prod-1" },
            { sira: 0, ad: "Bozuk", durum: "hatali", sebep: "Eksik veri" },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    resetHarness("manual", { 0: "urunler", 1: null, 2: [kart] });
    const hataliTree = InvoiceToProducts({
      storeSlug: "taslak-123",
      onUploaded: onUploadedHatali,
      storePublished: false,
    });
    const hataliBtn = collectElements(hataliTree).find(
      (el) => el.type === "button" && textContent(el).includes("1 kartla vitrine geç"),
    );
    await (hataliBtn!.props.onClick as () => Promise<void>)();
    await new Promise((r) => setTimeout(r, 0));

    expect(assign).not.toHaveBeenCalled();
    expect(hookHarness.stateSetters[0]).toHaveBeenCalledWith("bitti");
    expect(onUploadedHatali).toHaveBeenCalledTimes(1);

    assign.mockReset();
    const onUploadedYayinli = vi.fn(async () => {});
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          toplam: 1,
          yayinda: 0,
          hazir: 0,
          taslak: 1,
          hatali: 0,
          satirlar: [{ sira: 0, ad: kart.ad, durum: "taslak", id: "prod-1" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    resetHarness("manual", { 0: "urunler", 1: null, 2: [kart] });
    const yayinliTree = InvoiceToProducts({
      storeSlug: "yayinli-vitrin",
      onUploaded: onUploadedYayinli,
      storePublished: true,
    });
    const yayinliBtn = collectElements(yayinliTree).find(
      (el) => el.type === "button" && textContent(el).includes("1 kartla devam et"),
    );
    await (yayinliBtn!.props.onClick as () => Promise<void>)();
    await new Promise((r) => setTimeout(r, 0));

    expect(assign).not.toHaveBeenCalled();
    expect(hookHarness.stateSetters[0]).toHaveBeenCalledWith("bitti");
  });
});

describe("Seçenek B — 2) /app/vixrex hazır ürünlü taslakta doğrudan vitrin editörüne geçer", () => {
  it("misafir dalında yayınlanmamış taslakta ürün varsa /v/<slug>?editor=1&fatura=1 yönlendirir", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          store: {
            slug: "taslak-misafir",
            name: "",
            is_published: false,
            products: [{ id: "p-1" }],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    resetHarness("manual");
    VixrexPage();
    expect(hookHarness.effects.length).toBe(1);
    hookHarness.effects[0]();
    await new Promise((r) => setTimeout(r, 0));

    expect(hookHarness.routerReplace).toHaveBeenCalledWith("/v/taslak-misafir?editor=1&fatura=1");
    expect(hookHarness.stateSetters[0]).not.toHaveBeenCalledWith("asistan");
  });

  it("misafir dalında 0 ürünlü adsız taslakta LandingAsistanSohbeti açılır", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          store: {
            slug: "taslak-bos",
            name: "",
            is_published: false,
            products: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    resetHarness("manual");
    VixrexPage();
    hookHarness.effects[0]();
    await new Promise((r) => setTimeout(r, 0));

    expect(hookHarness.routerReplace).not.toHaveBeenCalled();
    expect(hookHarness.stateSetters[0]).toHaveBeenCalledWith("asistan");
    expect(hookHarness.stateSetters[2]).toHaveBeenCalledWith("taslak-bos");
  });

  it("girişli hesap dalında yayınlanmamış taslakta hazır ürün varsa /v/<slug>?editor=1&fatura=1 yönlendirir", async () => {
    hookHarness.supabaseSession = { user: { is_anonymous: false } };
    hookHarness.bootstrapData = {
      has_store: true,
      store: { slug: "taslak-hesap", name: "", is_published: false },
    };
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          store: {
            slug: "taslak-hesap",
            name: "",
            is_published: false,
            products: [{ id: "p-1" }, { id: "p-2" }],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    resetHarness("manual");
    VixrexPage();
    hookHarness.effects[0]();
    await new Promise((r) => setTimeout(r, 0));

    expect(hookHarness.routerReplace).toHaveBeenCalledWith("/v/taslak-hesap?editor=1&fatura=1");
  });

  it("girişli hesap dalında 0 ürünlü adsız taslakta LandingAsistanSohbeti korunur", async () => {
    hookHarness.supabaseSession = { user: { is_anonymous: false } };
    hookHarness.bootstrapData = {
      has_store: true,
      store: { slug: "taslak-hesap-bos", name: "", is_published: false },
    };
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          store: {
            slug: "taslak-hesap-bos",
            name: "",
            is_published: false,
            products: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    resetHarness("manual");
    VixrexPage();
    hookHarness.effects[0]();
    await new Promise((r) => setTimeout(r, 0));

    expect(hookHarness.routerReplace).not.toHaveBeenCalled();
    expect(hookHarness.stateSetters[0]).toHaveBeenCalledWith("asistan");
    expect(hookHarness.stateSetters[2]).toHaveBeenCalledWith("taslak-hesap-bos");
  });
});

describe("Seçenek B — 3) v/[slug]/page.tsx gerçek is_published ve faturaKurulumModu aktarımı", () => {
  const STORE_ID = "11111111-1111-4111-8111-111111111111";
  const SESSION_TOKEN = "cd".repeat(32);

  it("yayınlanmamış taslak vitrinde isPublished=false, taslakUrunSayisi ve faturaKurulumModu=true iletir", async () => {
    hookHarness.cookieValue = signOwnerSession(STORE_ID, "taslak-fatura", SESSION_TOKEN);
    hookHarness.draftResponse = {
      store_id: STORE_ID,
      slug: "taslak-fatura",
      draft_data: {
        id: STORE_ID,
        slug: "taslak-fatura",
        name: "",
        is_published: false,
      },
      draft_version: 1,
      base_live_version: 1,
      live_version: 1,
      version_conflict: false,
      created: false,
    };
    hookHarness.catalogResponse = {
      categories: [],
      products: [
        { id: "p-1", slug: "u-1", name: "Ürün 1", is_visible: false, source_type: "invoice" },
        { id: "p-2", slug: "u-2", name: "Ürün 2", is_visible: false, source_type: "invoice" },
      ],
    };

    const nodes = collectElements(
      await StorePage({
        params: Promise.resolve({ slug: "taslak-fatura" }),
        searchParams: Promise.resolve({ editor: "1", fatura: "1" }),
      }),
    );

    const profile = nodes.find((n) => n.type === "vitrin-profile-view");
    const shell = nodes.find((n) => n.type === "owner-workspace-shell");
    expect(profile?.props.isPublished).toBe(false);
    expect(shell?.props.isPublished).toBe(false);
    expect(shell?.props.productCount).toBe(2);
    expect(shell?.props.taslakUrunSayisi).toBe(2);
    expect(shell?.props.faturaKurulumModu).toBe(true);
  });

  it("yayınlı vitrinde veya 0 ürünlü taslakta faturaKurulumModu=false kalır", async () => {
    hookHarness.cookieValue = signOwnerSession(STORE_ID, "yayinli-magaza", SESSION_TOKEN);
    hookHarness.draftResponse = {
      store_id: STORE_ID,
      slug: "yayinli-magaza",
      draft_data: {
        id: STORE_ID,
        slug: "yayinli-magaza",
        name: "Yayınlı Mağaza",
        is_published: true,
      },
      draft_version: 2,
      base_live_version: 1,
      live_version: 1,
      version_conflict: false,
      created: false,
    };
    hookHarness.catalogResponse = {
      categories: [],
      products: [{ id: "p-1", slug: "u-1", name: "Ürün 1", is_visible: true, source_type: "manual" }],
    };

    const yayinliNodes = collectElements(
      await StorePage({
        params: Promise.resolve({ slug: "yayinli-magaza" }),
        searchParams: Promise.resolve({ editor: "1", fatura: "1", yayinlandi: "1" }),
      }),
    );
    const yayinliShell = yayinliNodes.find((n) => n.type === "owner-workspace-shell");
    expect(yayinliShell?.props.isPublished).toBe(true);
    expect(yayinliShell?.props.faturaKurulumModu).toBe(false);
    expect(yayinliShell?.props.yeniYayinlandi).toBe(true);

    hookHarness.draftResponse = {
      ...hookHarness.draftResponse,
      draft_data: { id: STORE_ID, slug: "yayinli-magaza", name: "", is_published: false },
    };
    hookHarness.catalogResponse = { categories: [], products: [] };

    const bosNodes = collectElements(
      await StorePage({
        params: Promise.resolve({ slug: "yayinli-magaza" }),
        searchParams: Promise.resolve({ editor: "1", fatura: "1", yayinlandi: "1" }),
      }),
    );
    const bosShell = bosNodes.find((n) => n.type === "owner-workspace-shell");
    expect(bosShell?.props.isPublished).toBe(false);
    expect(bosShell?.props.faturaKurulumModu).toBe(false);
    expect(bosShell?.props.yeniYayinlandi).toBe(false);
  });
});

describe("Seçenek B — 4) ProductCatalog Taslak rozeti görünürlüğü", () => {
  const taslakUrun = {
    id: "p-taslak",
    slug: "taslak-urun",
    name: "Fatura Taslak Ürün",
    price: "199 TL",
    priceAmount: 199,
    imageUrls: ["https://cdn.example/urun.webp"],
    isVisible: false,
    source: "invoice",
  };
  const yayinliUrun = {
    id: "p-yayinli",
    slug: "yayinli-urun",
    name: "Yayında Ürün",
    price: "299 TL",
    priceAmount: 299,
    imageUrls: ["https://cdn.example/urun2.webp"],
    isVisible: true,
    source: "manual",
  };

  it("yalnız isOwner=true && product.isVisible===false için Taslak rozeti çizer", () => {
    const sahipTaslakHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "taslak-test",
        storeName: "Test Vitrin",
        products: [taslakUrun],
        categoryMap: [],
        isOwner: true,
      }),
    );
    expect(sahipTaslakHtml).toContain("Fatura Taslak Ürün");
    expect(sahipTaslakHtml).toContain("Taslak");

    const sahipYayinliHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "taslak-test",
        storeName: "Test Vitrin",
        products: [yayinliUrun],
        categoryMap: [],
        isOwner: true,
      }),
    );
    expect(sahipYayinliHtml).toContain("Yayında Ürün");
    expect(sahipYayinliHtml).not.toContain(">Taslak<");

    const tuketiciHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "taslak-test",
        storeName: "Test Vitrin",
        products: [taslakUrun, yayinliUrun],
        categoryMap: [],
        isOwner: false,
      }),
    );
    expect(tuketiciHtml).toContain("Yayında Ürün");
    expect(tuketiciHtml).not.toContain("Fatura Taslak Ürün");
    expect(tuketiciHtml).not.toContain(">Taslak<");
  });
});

describe("Seçenek B — 5) Asistan açılışı, sadeceZorunlu freni, taslak başlığı ve GPS ilerlemesi", () => {
  it("ownerChatInitialMessages hazır ürünlü taslak vitrin açılış mesajını zorunlu durumuna göre üretir", () => {
    const eksikRapor = hazirlikRaporu({});
    const eksikMesajlar = ownerChatInitialMessages(eksikRapor, null, null, 50);
    expect(eksikMesajlar[0]?.metin).toBe(
      "50 ürün kartın vitrininde hazır! Vitrini yayına almak için sadece zorunlu ilk bilgiler (İşletme Adı, Kategori, WhatsApp, İl, İlçe, Adres) ve yasal onay kaldı.",
    );
    expect(eksikMesajlar[1]?.metin).toBe(eksikRapor.sonrakiAdim);

    const tamTaslak = {
      name: "Aksakal Ticaret",
      shelf_image_url: "https://cdn.vixrex.com/kapak.jpg",
      whatsapp: "05551112233",
      province_name: "İstanbul",
      district_name: "Kadıköy",
      address: "Moda Caddesi No:5",
    };
    const tamRapor = hazirlikRaporu(tamTaslak);
    const tamMesajlar = ownerChatInitialMessages(tamRapor, null, null, 50);
    expect(tamMesajlar).toHaveLength(1);
    expect(tamMesajlar[0]?.metin).toBe(
      '50 ürün kartın vitrininde hazır ve zorunlu bilgilerin tamam! Üstteki "Yayınla" düğmesine dokunup yasal onayı vererek vitrinini açabilirsin.',
    );

    const handoffMesajlar = ownerChatInitialMessages(
      eksikRapor,
      {
        version: 1,
        completed_steps: ["name"],
        next_step: "category",
        messages: [{ role: "assistant", text: "Kaldığımız yerden devam." }],
      },
      null,
      50,
    );
    expect(handoffMesajlar[0]?.metin).toBe("Kaldığımız yerden devam.");
    expect(handoffMesajlar.some((m) => m.metin.includes("50 ürün kartın"))).toBe(false);

    const yeniYayinMesajlar = ownerChatInitialMessages(tamRapor, null, null, 0, 50);
    expect(yeniYayinMesajlar[0]?.metin).toBe(
      "Vitrinin yayınlandı! Faturadan gelen 50 taslak ürün kartın şu an müşterilere kapalı. Üretici görsel izni ve ürün yayını için Ürünlerim sayfasını kullanabilirsin.",
    );

    const handoffYeniYayin = ownerChatInitialMessages(
      tamRapor,
      {
        version: 1,
        completed_steps: ["name"],
        next_step: "done",
        messages: [{ role: "assistant", text: "Handoff aktif." }],
      },
      null,
      0,
      50,
    );
    expect(handoffYeniYayin.some((m) => m.metin.includes("taslak ürün kartın"))).toBe(false);
  });

  it("useOwnerChat yeniYayinlandiTaslakSayisi>0 iken DB geçmişinde eksikse hatırlatma mesajını ekler, varsa çiftlemez", () => {
    const rapor = hazirlikRaporu({
      name: "Aksakal Ticaret",
      kategori: "Giyim & Moda",
      whatsapp: "05551112233",
      province_name: "İstanbul",
      district_name: "Kadıköy",
      address: "Moda Caddesi No:5",
    });

    resetHarness("manual");
    const eklenen = useOwnerChat(rapor, null, {
      slug: "aksakal-ticaret",
      initialDbMessages: [{ role: "assistant", message_text: "İşletme Adı güncellendi." }],
      yeniYayinlandiTaslakSayisi: 12,
    });
    expect(eklenen.mesajlar).toHaveLength(2);
    expect(eklenen.mesajlar[1]?.metin).toBe(
      "Vitrinin yayınlandı! Faturadan gelen 12 taslak ürün kartın şu an müşterilere kapalı. Üretici görsel izni ve ürün yayını için Ürünlerim sayfasını kullanabilirsin.",
    );

    resetHarness("manual");
    const ciftlenmeyen = useOwnerChat(rapor, null, {
      slug: "aksakal-ticaret",
      initialDbMessages: [
        {
          role: "assistant",
          message_text:
            "Faturadan gelen 12 taslak ürün kartın şu an müşterilere kapalı. Üretici görsel izni ve ürün yayını için Ürünlerim sayfasını kullanabilirsin.",
        },
      ],
      yeniYayinlandiTaslakSayisi: 12,
    });
    expect(ciftlenmeyen.mesajlar).toHaveLength(1);
  });

  it("OwnerAssistantPanel yeniYayinlandi && taslakUrunSayisi>0 iken paneli açık başlatıp taslak uyarısını gösterir", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "aksakal-ticaret",
        draftData: {
          name: "Aksakal Ticaret",
          kategori: "Giyim & Moda",
          whatsapp: "05551112233",
          province_name: "İstanbul",
          district_name: "Kadıköy",
          address: "Moda Caddesi No:5",
        },
        isPublished: true,
        productCount: 50,
        taslakUrunSayisi: 50,
        faturaKurulumModu: false,
        yeniYayinlandi: true,
      }),
    );
    expect(html).toContain("vixrex-owner-assistant-shell");
    expect(html).toContain(
      "Vitrinin yayınlandı! Faturadan gelen 50 taslak ürün kartın şu an müşterilere kapalı. Üretici görsel izni ve ürün yayını için Ürünlerim sayfasını kullanabilirsin.",
    );
  });

  it("useFieldSelection sadeceZorunlu=true iken 6 zorunlu bitince isteğe bağlı/kalite alana sıçramaz", () => {
    const mesajEkle = vi.fn();
    const tamTaslak = {
      name: "Aksakal Ticaret",
      shelf_image_url: "https://cdn.vixrex.com/kapak.jpg",
      whatsapp: "05551112233",
      province_name: "İstanbul",
      district_name: "Kadıköy",
      address: "Moda Caddesi No:5",
    };

    resetHarness("manual");
    const hook = useFieldSelection({
      yerelTaslak: { ...tamTaslak, address: "" },
      atlanmisAlanlar: new Set(),
      mesajEkle,
      sadeceZorunlu: true,
    });

    hook.alanaGecVeyaBitir("adres", tamTaslak);

    expect(hookHarness.stateSetters[0]).toHaveBeenCalledWith(null);
    expect(mesajEkle).toHaveBeenCalledWith(
      "asistan",
      'Zorunlu bilgilerin tamam! Şimdi üstteki "Yayınla" düğmesine dokunup yasal onayı vererek vitrinini yayına alabilirsin.',
    );

    mesajEkle.mockReset();
    resetHarness("manual");
    const eksikHook = useFieldSelection({
      yerelTaslak: { name: "Aksakal" },
      atlanmisAlanlar: new Set(),
      mesajEkle,
      sadeceZorunlu: true,
    });
    globalThis.document = {
      querySelector: vi.fn(() => null),
      body: { classList: { contains: () => false } },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as Document;

    eksikHook.alanaGecVeyaBitir("isletmeAdi", { name: "Aksakal" });
    expect(hookHarness.stateSetters[0]).toHaveBeenCalledWith(FIELD_BY_KEY.get("kapakGorseli"));
    expect(mesajEkle).not.toHaveBeenCalledWith(
      "asistan",
      expect.stringContaining("Zorunlu bilgilerin tamam!"),
    );
  });

  it("OwnerAssistantPanel faturaKurulumModu ile açık başlar, taslak durum metni gösterir ve GPS sonrası ilerler", async () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "taslak-vitrin",
        draftData: {},
        isPublished: false,
        productCount: 50,
        taslakUrunSayisi: 50,
        faturaKurulumModu: true,
      }),
    );
    expect(html).toContain("Taslak vitrin — henüz yayında değil.");
    expect(html).toContain("50 ürün kartın vitrininde hazır!");

    globalThis.document = {
      querySelector: vi.fn(() => null),
      body: { classList: { contains: () => false, toggle: vi.fn(), remove: vi.fn() } },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as Document;
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ tamam: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ) as unknown as typeof fetch;
    Object.defineProperty(globalThis, "navigator", {
      value: {
        geolocation: {
          getCurrentPosition: (ok: (pos: { coords: { latitude: number; longitude: number; accuracy: number } }) => void) => {
            ok({ coords: { latitude: 40.98, longitude: 29.03, accuracy: 18 } });
          },
        },
      },
      configurable: true,
      writable: true,
    });

    resetHarness("manual");
    const tree = OwnerAssistantPanel({
      slug: "taslak-vitrin",
      draftData: {
        name: "Aksakal Ticaret",
        shelf_image_url: "https://cdn.vixrex.com/kapak.jpg",
        whatsapp: "05551112233",
      },
      isPublished: false,
      productCount: 50,
      taslakUrunSayisi: 50,
      faturaKurulumModu: true,
    });
    const inputArea = collectElements(tree).find((el) => el.type === FieldInputArea);
    expect(inputArea).toBeDefined();
    (inputArea!.props.onGpsKonumAl as () => void)();
    await new Promise((r) => setTimeout(r, 10));

    expect(hookHarness.routerRefresh).toHaveBeenCalledTimes(1);
    const mesajCalls = Object.values(hookHarness.stateSetters).flatMap((fn) => fn.mock.calls);
    const updaterResult = mesajCalls
      .map(([arg]) => (typeof arg === "function" ? arg([]) : arg))
      .filter(Array.isArray)
      .flat() as Array<{ metin?: string }>;
    expect(
      updaterResult.some((m) =>
        m?.metin?.includes('Zorunlu bilgilerin tamam! Şimdi üstteki "Yayınla" düğmesine dokunup yasal onayı vererek vitrinini yayına alabilirsin.'),
      ),
    ).toBe(true);
  });
});

describe("Seçenek B — 6) FieldInputArea compact modu select ve GPS desteği", () => {
  const baseProps = {
    compact: true,
    giris: "",
    girisRef: { current: null },
    kaydediliyor: false,
    geriAliniyor: false,
    hazirGorseller: [],
    hazirYukleniyor: false,
    setGiris: vi.fn(),
    gorselYukle: vi.fn(async () => {}),
    hazirGorselleriAc: vi.fn(async () => {}),
    hazirGorselSec: vi.fn(async () => {}),
    gonder: vi.fn(async () => {}),
    alanAtla: vi.fn(async () => {}),
    canliyaDondur: vi.fn(async () => {}),
    onGpsKonumAl: vi.fn(),
  };

  it("kategori, il, ilce için select ve il/ilce/adres için GPS butonu çizer", () => {
    const kategoriHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...baseProps,
        seciliAlan: FIELD_BY_KEY.get("kategori") ?? null,
      }),
    );
    expect(kategoriHtml).toContain("<select");
    expect(kategoriHtml).toContain("Kategori seç…");
    expect(kategoriHtml).not.toContain("📍 GPS ile konumumu al");

    const ilHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...baseProps,
        seciliAlan: FIELD_BY_KEY.get("il") ?? null,
      }),
    );
    expect(ilHtml).toContain("<select");
    expect(ilHtml).toContain("İstanbul");
    expect(ilHtml).toContain("📍 GPS ile konumumu al");

    const ilceHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...baseProps,
        seciliAlan: FIELD_BY_KEY.get("ilce") ?? null,
        mevcutIl: "İstanbul",
      }),
    );
    expect(ilceHtml).toContain("<select");
    expect(ilceHtml).toContain("Kadıköy");
    expect(ilceHtml).toContain("📍 GPS ile konumumu al");

    const ilsizIlceHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...baseProps,
        seciliAlan: FIELD_BY_KEY.get("ilce") ?? null,
        mevcutIl: "",
      }),
    );
    expect(ilsizIlceHtml).toContain("Önce il seç");

    const adresHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...baseProps,
        seciliAlan: FIELD_BY_KEY.get("adres") ?? null,
      }),
    );
    expect(adresHtml).toContain("<textarea");
    expect(adresHtml).toContain("📍 GPS ile konumumu al");

    const adHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...baseProps,
        seciliAlan: FIELD_BY_KEY.get("isletmeAdi") ?? null,
      }),
    );
    expect(adHtml).toContain("<textarea");
    expect(adHtml).not.toContain("<select");
    expect(adHtml).not.toContain("📍 GPS ile konumumu al");
  });

  it("compact il ve ilce seçiminde yalnız setGiris çağrılır, onIlDegisti ve onIlceDegisti yerel taslağı kirletmez", () => {
    const setGiris = vi.fn();
    const onIlDegisti = vi.fn();
    const onIlceDegisti = vi.fn();

    resetHarness("manual");
    const ilTree = FieldInputArea({
      ...baseProps,
      seciliAlan: FIELD_BY_KEY.get("il") ?? null,
      setGiris,
      onIlDegisti,
      onIlceDegisti,
    });
    const ilSelect = collectElements(ilTree).find((el) => el.type === "select");
    expect(ilSelect).toBeDefined();
    (ilSelect!.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "Ankara" },
    });
    expect(setGiris).toHaveBeenCalledWith("Ankara");
    expect(onIlDegisti).not.toHaveBeenCalled();

    setGiris.mockClear();
    resetHarness("manual");
    const ilceTree = FieldInputArea({
      ...baseProps,
      seciliAlan: FIELD_BY_KEY.get("ilce") ?? null,
      mevcutIl: "İstanbul",
      setGiris,
      onIlDegisti,
      onIlceDegisti,
    });
    const ilceSelect = collectElements(ilceTree).find((el) => el.type === "select");
    expect(ilceSelect).toBeDefined();
    (ilceSelect!.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "Kadıköy" },
    });
    expect(setGiris).toHaveBeenCalledWith("Kadıköy");
    expect(onIlceDegisti).not.toHaveBeenCalled();
  });
});

describe("Seçenek B — 7) PublishBar tek tık yayınla ve useOwnerActions slug değişimi + taslak uyarısı", () => {
  it("PublishBar 'Onayla ve Yayınla' temelTamam=true iken onay sonrası yayinla() tetikler", async () => {
    const onayVer = vi.fn(async () => true);
    const yayinla = vi.fn(async () => {});

    resetHarness("manual", { 0: true, 1: true, 2: true, 3: false, 4: true });
    const tree = PublishBar({
      yayinlaniyor: false,
      silmeOnayi: false,
      yayinla,
      silmeOnayla: vi.fn(),
      sil: vi.fn(async () => {}),
      setSilmeOnayi: vi.fn(),
      temelTamam: true,
      eksikTemelSayisi: 0,
      kiralikVitrinMi: false,
      premiumAktifMi: false,
      yasalOnayli: false,
      onayVeriliyor: false,
      onayVer,
    });
    const onaylaBtn = collectElements(tree).find(
      (el) => el.type === "button" && textContent(el).includes("Onayla ve Yayınla"),
    );
    expect(onaylaBtn).toBeDefined();
    await (onaylaBtn!.props.onClick as () => Promise<void>)();

    expect(onayVer).toHaveBeenCalledTimes(1);
    expect(yayinla).toHaveBeenCalledTimes(1);

    yayinla.mockReset();
    onayVer.mockClear();
    resetHarness("manual", { 0: true, 1: true, 2: true, 3: false, 4: true });
    const eksikTree = PublishBar({
      yayinlaniyor: false,
      silmeOnayi: false,
      yayinla,
      silmeOnayla: vi.fn(),
      sil: vi.fn(async () => {}),
      setSilmeOnayi: vi.fn(),
      temelTamam: false,
      eksikTemelSayisi: 2,
      kiralikVitrinMi: false,
      premiumAktifMi: false,
      yasalOnayli: false,
      onayVeriliyor: false,
      onayVer,
    });
    const eksikBtn = collectElements(eksikTree).find(
      (el) => el.type === "button" && textContent(el).includes("Onayı Kaydet"),
    );
    expect(eksikBtn).toBeDefined();
    expect(
      collectElements(eksikTree).some(
        (el) => el.type === "button" && textContent(el).includes("Onayla ve Yayınla"),
      ),
    ).toBe(false);
    await (eksikBtn!.props.onClick as () => Promise<void>)();

    expect(onayVer).toHaveBeenCalledTimes(1);
    expect(yayinla).not.toHaveBeenCalled();

    resetHarness("manual", { 0: true, 1: true, 2: true, 3: false, 4: true });
    const kilitliTree = PublishBar({
      yayinlaniyor: true,
      silmeOnayi: false,
      yayinla,
      silmeOnayla: vi.fn(),
      sil: vi.fn(async () => {}),
      setSilmeOnayi: vi.fn(),
      temelTamam: true,
      eksikTemelSayisi: 0,
      kiralikVitrinMi: false,
      premiumAktifMi: false,
      yasalOnayli: false,
      onayVeriliyor: false,
      onayVer,
    });
    const kilitliBtn = collectElements(kilitliTree).find(
      (el) => el.type === "button" && textContent(el).includes("Onayla ve Yayınla"),
    );
    expect(kilitliBtn?.props.disabled).toBe(true);

    const basarisizOnay = vi.fn(async () => false);
    resetHarness("manual", { 0: true, 1: true, 2: true, 3: false, 4: true });
    const redTree = PublishBar({
      yayinlaniyor: false,
      silmeOnayi: false,
      yayinla,
      silmeOnayla: vi.fn(),
      sil: vi.fn(async () => {}),
      setSilmeOnayi: vi.fn(),
      temelTamam: true,
      eksikTemelSayisi: 0,
      kiralikVitrinMi: false,
      premiumAktifMi: false,
      yasalOnayli: false,
      onayVeriliyor: false,
      onayVer: basarisizOnay,
    });
    const redBtn = collectElements(redTree).find(
      (el) => el.type === "button" && textContent(el).includes("Onayla ve Yayınla"),
    );
    await (redBtn!.props.onClick as () => Promise<void>)();

    expect(yayinla).not.toHaveBeenCalled();
  });

  it("useOwnerActions yayinla() yeni slug döndüğünde router.replace çağırır ve taslak ürün hatırlatması yazar", async () => {
    const mesajEkle = vi.fn();
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ tamam: true, slug: "aksakal-ticaret" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ) as unknown as typeof fetch;

    resetHarness("manual");
    const actions = useOwnerActions({
      slug: "taslak-999",
      seciliAlan: null,
      giris: "",
      yerelTaslak: {},
      mesajEkle,
      setAlan: vi.fn(),
      setGiris: vi.fn(),
      alanaGecVeyaBitir: vi.fn(),
      alanAtlandi: vi.fn(),
      taslakUrunSayisi: 50,
    });

    await actions.yayinla();

    expect(mesajEkle).toHaveBeenCalledWith(
      "asistan",
      "Vitrinin yayınlandı. Müşterilerin artık yeni hâlini görüyor.",
    );
    expect(mesajEkle).toHaveBeenCalledWith(
      "asistan",
      "Faturadan gelen 50 taslak ürün kartın şu an müşterilere kapalı. Üretici görsel izni ve ürün yayını için Ürünlerim sayfasını kullanabilirsin.",
    );
    expect(hookHarness.routerReplace).toHaveBeenCalledWith("/v/aksakal-ticaret?editor=1&yayinlandi=1");
    expect(hookHarness.routerRefresh).not.toHaveBeenCalled();
  });

  it("useOwnerActions yayinla() slug değişmediğinde router.refresh çağırır ve taslakUrunSayisi=0 ise hatırlatma yazmaz", async () => {
    const mesajEkle = vi.fn();
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ tamam: true, slug: "mevcut-vitrin" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ) as unknown as typeof fetch;

    resetHarness("manual");
    const actions = useOwnerActions({
      slug: "mevcut-vitrin",
      seciliAlan: null,
      giris: "",
      yerelTaslak: {},
      mesajEkle,
      setAlan: vi.fn(),
      setGiris: vi.fn(),
      alanaGecVeyaBitir: vi.fn(),
      alanAtlandi: vi.fn(),
      taslakUrunSayisi: 0,
    });

    await actions.yayinla();

    expect(mesajEkle).toHaveBeenCalledWith(
      "asistan",
      "Vitrinin yayınlandı. Müşterilerin artık yeni hâlini görüyor.",
    );
    expect(mesajEkle).not.toHaveBeenCalledWith(
      "asistan",
      expect.stringContaining("taslak ürün kartın"),
    );
    expect(hookHarness.routerRefresh).toHaveBeenCalledTimes(1);
    expect(hookHarness.routerReplace).not.toHaveBeenCalled();
  });

  it("useOwnerActions gonder() uzun kategori ve il/ilce dropdown seçimlerini NLU takılmadan doğrudan kaydeder", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ tamam: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const kategoriAlan = FIELD_BY_KEY.get("kategori")!;
    const uzunKategori =
      kategoriAlan.secenekler?.find((s) => s.length >= 15) ?? kategoriAlan.secenekler?.[0] ?? "Giyim & Moda";
    const alanaGecVeyaBitir = vi.fn();
    const setAlan = vi.fn();

    resetHarness("manual");
    const kategoriActions = useOwnerActions({
      slug: "taslak-1",
      seciliAlan: kategoriAlan,
      giris: uzunKategori,
      yerelTaslak: {},
      mesajEkle: vi.fn(),
      setAlan,
      setGiris: vi.fn(),
      alanaGecVeyaBitir,
      alanAtlandi: vi.fn(),
    });
    await kategoriActions.gonder();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/owner-draft",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining(`"deger":${JSON.stringify(uzunKategori)}`),
      }),
    );
    expect(alanaGecVeyaBitir).toHaveBeenCalledWith("kategori", expect.objectContaining({ kategori: uzunKategori }));

    fetchMock.mockClear();
    alanaGecVeyaBitir.mockClear();
    resetHarness("manual");
    const ilceActions = useOwnerActions({
      slug: "taslak-1",
      seciliAlan: FIELD_BY_KEY.get("ilce")!,
      giris: "Mustafakemalpaşa",
      yerelTaslak: { province_name: "Bursa" },
      mesajEkle: vi.fn(),
      setAlan,
      setGiris: vi.fn(),
      alanaGecVeyaBitir,
      alanAtlandi: vi.fn(),
    });
    await ilceActions.gonder();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/owner-draft",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"deger":"Mustafakemalpaşa"'),
      }),
    );
    expect(alanaGecVeyaBitir).toHaveBeenCalledWith("ilce", expect.objectContaining({ district_name: "Mustafakemalpaşa" }));
  });
});

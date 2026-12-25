import {
  createElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reactHarness = vi.hoisted(() => ({
  mode: "passthrough" as "passthrough" | "interactive",
  stateIndex: 0,
  refIndex: 0,
  values: {} as Record<number, unknown>,
  refs: {} as Record<number, { current: unknown }>,
}));

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  kesfetYenile: vi.fn(),
  routerPush: vi.fn(),
  routerReplace: vi.fn(),
  routerRefresh: vi.fn(),
  authGetSession: vi.fn(),
  authSignInAnonymously: vi.fn(),
  mevcutMagazaSatiri: null as null | Record<string, unknown>,
  adminTaslakSatiri: null as null | Record<string, unknown>,
  adminGuncelleme: null as null | Record<string, unknown>,
  adminGuncellemeSayisi: 0,
  categoryTabloSorgulari: [] as Array<{
    filters: Array<[string, unknown]>;
    limit?: number;
  }>,
  categoryYanitlari: [] as Array<{ data: unknown; error: unknown }>,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      if (reactHarness.mode === "passthrough") {
        return actual.useState(initial);
      }
      const idx = reactHarness.stateIndex++;
      if (!Object.hasOwn(reactHarness.values, idx)) {
        reactHarness.values[idx] =
          typeof initial === "function"
            ? (initial as () => unknown)()
            : initial;
      }
      const current = reactHarness.values[idx];
      const setter = (next: unknown) => {
        reactHarness.values[idx] =
          typeof next === "function"
            ? (next as (prev: unknown) => unknown)(reactHarness.values[idx])
            : next;
      };
      return [current, setter];
    },
    useRef(initial: unknown) {
      if (reactHarness.mode === "passthrough") {
        return actual.useRef(initial);
      }
      const idx = reactHarness.refIndex++;
      if (!Object.hasOwn(reactHarness.refs, idx)) {
        reactHarness.refs[idx] = { current: initial };
      }
      return reactHarness.refs[idx];
    },
    useCallback<T extends (...args: never[]) => unknown>(fn: T, deps: readonly unknown[]) {
      if (reactHarness.mode === "passthrough") {
        return actual.useCallback(fn, deps);
      }
      return fn;
    },
    useEffect(effect: () => void | (() => void), deps?: readonly unknown[]) {
      if (reactHarness.mode === "passthrough") {
        return actual.useEffect(effect, deps);
      }
    },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mocks.routerPush,
    replace: mocks.routerReplace,
    refresh: mocks.routerRefresh,
  }),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/explore", () => ({
  kesfetOnbelleginiYenile: mocks.kesfetYenile,
}));
vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: (tablo: string) => {
      if (tablo === "stores") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: "11111111-1111-4111-8111-111111111111", version: 3 },
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: mocks.adminTaslakSatiri,
              error: null,
            }),
          }),
        }),
        update: (yama: Record<string, unknown>) => ({
          eq: async () => {
            mocks.adminGuncelleme = yama;
            mocks.adminGuncellemeSayisi += 1;
            return { error: null };
          },
        }),
      };
    },
  }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: mocks.authGetSession,
      signInAnonymously: mocks.authSignInAnonymously,
      linkIdentity: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn(() => {
      const kayit: { filters: Array<[string, unknown]>; limit?: number; columns?: string } = {
        filters: [],
      };
      mocks.categoryTabloSorgulari.push(kayit);
      const yanit = mocks.categoryYanitlari.shift() ?? { data: [], error: null };
      const sorgu: Record<string, unknown> = {};
      sorgu.select = vi.fn((sutunlar?: string) => {
        kayit.columns = sutunlar;
        return sorgu;
      });
      sorgu.eq = vi.fn((alan: string, deger: unknown) => {
        kayit.filters.push([alan, deger]);
        return sorgu;
      });
      sorgu.order = vi.fn(() => sorgu);
      sorgu.limit = vi.fn((adet: number) => {
        kayit.limit = adet;
        return sorgu;
      });
      sorgu.then = (coz: (deger: unknown) => unknown) =>
        Promise.resolve(yanit).then(coz);
      return sorgu;
    }),
  },
}));

vi.mock("@/lib/konumCozumleme", () => ({
  gpsAdresiniCoz: vi.fn(async () => ({
    provinceName: "İstanbul",
    districtName: "Çekmeköy",
    address: "Çatalmeşe Mah. 207. Sokak No: 12",
  })),
}));

import { POST as createStorePost } from "@/app/api/create-store/route";
import { GET as categoryImagesGet } from "@/app/api/category-images/route";
import { LandingAsistanSohbeti } from "@/components/landing/LandingAsistanSohbeti";
import {
  ASISTAN_ADIMLARI,
  yayinCevaplariHazirla,
} from "@/lib/landingAsistanAkisi";
import { GUEST_DEVICE_COOKIE, OWNER_SESSION_COOKIE } from "@/lib/ownerSession";

const STORE_ID = "11111111-1111-4111-8111-111111111111";
const SESSION_TOKEN = "ab".repeat(32);
const originalFetch = globalThis.fetch;

const AKTIF_BELGELER = [
  { document_type: "privacy", version: "2026-01", content_hash: "h-privacy" },
  { document_type: "terms", version: "2026-02", content_hash: "h-terms" },
  { document_type: "consent", version: "2026-03", content_hash: "h-consent" },
];

function supabaseZincir(sonuc: { data?: unknown; error?: unknown }) {
  const z: Record<string, unknown> = {};
  z.select = vi.fn(() => z);
  z.eq = vi.fn(() => z);
  z.in = vi.fn(() => z);
  z.limit = vi.fn(() => z);
  z.maybeSingle = vi.fn(async () => sonuc);
  z.then = (coz: (s: unknown) => unknown) => Promise.resolve(sonuc).then(coz);
  return z;
}

function createStoreIstegi(govde: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/create-store", {
    method: "POST",
    headers: {
      authorization: "Bearer test-access-token",
      "content-type": "application/json",
    },
    body: JSON.stringify(govde),
  });
}

function rpcCagrisi(ad: string) {
  return mocks.rpc.mock.calls.find((c) => c[0] === ad);
}

function resetInteractiveHarness() {
  reactHarness.mode = "interactive";
  reactHarness.stateIndex = 0;
  reactHarness.refIndex = 0;
  reactHarness.values = {};
  reactHarness.refs = {};
}

function renderInteractiveTree(props: {
  initialName?: string;
  taslakSlug?: string;
}) {
  reactHarness.stateIndex = 0;
  reactHarness.refIndex = 0;
  return LandingAsistanSohbeti(props);
}

function renderInteractiveHtml(props: {
  initialName?: string;
  taslakSlug?: string;
}) {
  reactHarness.stateIndex = 0;
  reactHarness.refIndex = 0;
  return renderToStaticMarkup(createElement(LandingAsistanSohbeti, props));
}

function collectElements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(collectElements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...collectElements(node.props.children as ReactNode)];
}

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (!isValidElement<Record<string, unknown>>(node)) return "";
  return textOf(node.props.children as ReactNode);
}

async function adimlariDoldurVeHazirla(props: {
  initialName?: string;
  taslakSlug?: string;
}) {
  Object.defineProperty(globalThis, "navigator", {
    value: {
      geolocation: {
        getCurrentPosition: (
          basari: (konum: { coords: { latitude: number; longitude: number; accuracy: number } }) => unknown,
        ) => {
          void basari({
            coords: { latitude: 41.0412, longitude: 29.1785, accuracy: 15 },
          });
        },
      },
    },
    configurable: true,
  });
  let tree = renderInteractiveTree(props);

  if (!props.initialName) {
    const adInput = collectElements(tree).find(
      (el) => el.type === "input" && el.props.id === "asistan-name",
    );
    expect(adInput).toBeDefined();
    (adInput!.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "Aksakal Giyim" },
    });
    tree = renderInteractiveTree(props);
    const adForm = collectElements(tree).find((el) => el.type === "form");
    expect(adForm).toBeDefined();
    (adForm!.props.onSubmit as (e: { preventDefault: () => void }) => void)({
      preventDefault: () => {},
    });
    tree = renderInteractiveTree(props);
  }

  const whatsappInput = collectElements(tree).find(
    (el) => el.type === "input" && el.props.id === "asistan-whatsapp",
  );
  expect(whatsappInput).toBeDefined();
  expect(
    collectElements(tree).find(
      (el) => el.type === "input" && el.props.id === "asistan-category",
    ),
  ).toBeUndefined();

  (whatsappInput!.props.onChange as (e: { target: { value: string } }) => void)({
    target: { value: "05551234567" },
  });
  tree = renderInteractiveTree(props);
  const whatsappForm = collectElements(tree).find((el) => el.type === "form");
  expect(whatsappForm).toBeDefined();
  (whatsappForm!.props.onSubmit as (e: { preventDefault: () => void }) => void)({
    preventDefault: () => {},
  });
  tree = renderInteractiveTree(props);

  expect(
    collectElements(tree).find(
      (el) => el.type === "select" && el.props.id === "asistan-il",
    ),
  ).toBeUndefined();
  expect(
    collectElements(tree).find(
      (el) => el.type === "select" && el.props.id === "asistan-ilce",
    ),
  ).toBeUndefined();

  const gpsBtn = collectElements(tree).find(
    (el) => el.type === "button" && el.props.id === "asistan-gps-konum",
  );
  expect(gpsBtn).toBeDefined();
  (gpsBtn!.props.onClick as () => void)();
  await Promise.resolve();
  await Promise.resolve();
  tree = renderInteractiveTree(props);

  const adresInput = collectElements(tree).find(
    (el) => el.type === "input" && el.props.id === "asistan-adres",
  );
  expect(adresInput).toBeDefined();
  expect(adresInput!.props.value).toBe("Çatalmeşe Mah. 207. Sokak No: 12");

  const konumOnayBtn = collectElements(tree).find(
    (el) => el.type === "button" && textOf(el).includes("Konumu onayla, devam"),
  );
  expect(konumOnayBtn).toBeDefined();
  expect(konumOnayBtn!.props.disabled).toBe(false);
  (konumOnayBtn!.props.onClick as () => void)();
  tree = renderInteractiveTree(props);

  const kutular = collectElements(tree).filter(
    (el) => el.type === "input" && el.props.type === "checkbox",
  );
  expect(kutular).toHaveLength(3);
  for (let i = 0; i < 3; i += 1) {
    const guncelKutular = collectElements(tree).filter(
      (el) => el.type === "input" && el.props.type === "checkbox",
    );
    (guncelKutular[i]!.props.onChange as (e: { target: { checked: boolean } }) => void)({
      target: { checked: true },
    });
    tree = renderInteractiveTree(props);
  }

  const yasalDevamBtn = collectElements(tree).find(
    (el) => el.type === "button" && el.props.disabled === false,
  );
  expect(yasalDevamBtn).toBeDefined();
  (yasalDevamBtn!.props.onClick as () => void)();
  tree = renderInteractiveTree(props);

  const vitrineGecBtn = collectElements(tree).find(
    (el) => el.type === "button" && textOf(el).includes("Vitrinime Geç →"),
  );
  expect(vitrineGecBtn).toBeDefined();
  return vitrineGecBtn!;
}

describe("PR 1 — karşılama taslak geçişi ve evrensel hazır kapak havuzu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reactHarness.mode = "passthrough";
    reactHarness.stateIndex = 0;
    reactHarness.refIndex = 0;
    reactHarness.values = {};
    reactHarness.refs = {};

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-test-key");
    vi.stubEnv("OWNER_SESSION_SECRET", "s".repeat(32));
    mocks.mevcutMagazaSatiri = null;
    mocks.adminTaslakSatiri = { draft_data: { name: "Aksakal Giyim" } };
    mocks.adminGuncelleme = null;
    mocks.adminGuncellemeSayisi = 0;
    mocks.categoryTabloSorgulari = [];
    mocks.categoryYanitlari = [];

    mocks.authGetSession.mockResolvedValue({
      data: { session: { access_token: "anon-jwt-1" } },
      error: null,
    });
    mocks.authSignInAnonymously.mockResolvedValue({
      data: { session: { access_token: "anon-jwt-fresh" } },
      error: null,
    });

    mocks.getUser.mockResolvedValue({
      data: { user: { id: "anon-user-1", is_anonymous: true } },
      error: null,
    });

    mocks.createClient.mockReturnValue({
      auth: { getUser: mocks.getUser },
      from: vi.fn((tablo: string) => {
        if (tablo === "legal_documents") {
          return supabaseZincir({ data: AKTIF_BELGELER, error: null });
        }
        if (tablo === "stores") {
          return supabaseZincir({ data: mocks.mevcutMagazaSatiri, error: null });
        }
        return supabaseZincir({ data: null, error: null });
      }),
      rpc: mocks.rpc,
    });

    mocks.rpc.mockImplementation(async (ad: string, params?: Record<string, unknown>) => {
      if (ad === "claim_store_for_user") {
        return { data: { ok: true }, error: null };
      }
      if (ad === "create_owner_session" || ad === "create_owner_session_with_handoff") {
        return { data: { code: "ocode-taslak-1" }, error: null };
      }
      if (ad === "consume_owner_session") {
        return {
          data: {
            store_id: STORE_ID,
            slug: String(params?.p_slug ?? ""),
            session_token: SESSION_TOKEN,
          },
          error: null,
        };
      }
      if (ad === "accept_store_legal_consent") {
        return { data: { ok: true }, error: null };
      }
      return { data: null, error: null };
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.unstubAllEnvs();
  });

  it("1) POST /api/create-store is_published: false ve kategorisiz çağrıda 200 ve taslak: true döner, update_store_with_token çağırmaz, accept_store_legal_consent çağırır ve sahip çerezlerini kurar", async () => {
    const res = await createStorePost(
      createStoreIstegi({
        name: "Aksakal Giyim",
        whatsapp: "05551234567",
        address: "Çatalmeşe Mah. 207. Sokak No: 12",
        province_name: "İstanbul",
        district_name: "Çekmeköy",
        privacy_notice_acknowledged: true,
        terms_accepted: true,
        publication_consent_accepted: true,
        is_published: false,
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      tamam: true,
      taslak: true,
      oturumKuruldu: true,
      hesapKorumasiz: true,
      message: "Vitrin oluşturuldu.",
    });

    const olusturCagrisi = rpcCagrisi("create_store_with_token");
    expect(olusturCagrisi).toBeDefined();
    expect(olusturCagrisi?.[1].p_store).toMatchObject({
      name: "Aksakal Giyim",
      kategori: "",
      is_published: false,
      status: "draft",
    });

    expect(rpcCagrisi("update_store_with_token")).toBeUndefined();
    const onayCagrisi = rpcCagrisi("accept_store_legal_consent");
    expect(onayCagrisi).toBeDefined();
    expect(onayCagrisi?.[1]).toEqual({ p_session_token: SESSION_TOKEN });
    expect(mocks.kesfetYenile).not.toHaveBeenCalled();

    expect(mocks.adminGuncellemeSayisi).toBe(1);
    const draftData = (mocks.adminGuncelleme as { draft_data: Record<string, unknown> }).draft_data;
    expect(draftData).toMatchObject({
      privacy_notice_acknowledged: true,
      terms_accepted: true,
      publication_consent_accepted: true,
    });

    const setCookies = res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie") ?? ""];
    const birlesikCerez = setCookies.join("\n");
    expect(birlesikCerez).toContain(`${OWNER_SESSION_COOKIE}=`);
    expect(birlesikCerez).toContain(`${GUEST_DEVICE_COOKIE}=`);
  });

  it("1b) POST /api/create-store is_published: false iken accept_store_legal_consent hata verirse fail-closed 500 döner, taslakYasalOnayiEsitle çağırmaz ve ölü yonlendir dönmez", async () => {
    mocks.rpc.mockImplementation(async (ad: string, params?: Record<string, unknown>) => {
      if (ad === "create_owner_session") {
        return { data: { code: "ocode-taslak-hata" }, error: null };
      }
      if (ad === "consume_owner_session") {
        return {
          data: {
            store_id: STORE_ID,
            slug: String(params?.p_slug ?? ""),
            session_token: SESSION_TOKEN,
          },
          error: null,
        };
      }
      if (ad === "accept_store_legal_consent") {
        return { data: null, error: { message: "PRIVACY_NOTICE_VERSION_INVALID" } };
      }
      return { data: null, error: null };
    });

    const res = await createStorePost(
      createStoreIstegi({
        name: "Aksakal Giyim",
        whatsapp: "05551234567",
        address: "Çatalmeşe Mah. 207. Sokak No: 12",
        province_name: "İstanbul",
        district_name: "Çekmeköy",
        privacy_notice_acknowledged: true,
        terms_accepted: true,
        publication_consent_accepted: true,
        is_published: false,
      }),
    );

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.hata).toContain("Aydınlatma Metni sürümü güncellenmiş");
    expect(body.yonlendir).toBeUndefined();
    expect(mocks.adminGuncelleme).toBeNull();
    expect(mocks.adminGuncellemeSayisi).toBe(0);
    expect(rpcCagrisi("update_store_with_token")).toBeUndefined();
  });

  it("A2-1) POST /api/create-store is_published: false iken consume_owner_session hata, boş session_token veya uyuşmayan slug döndürdüğünde fail-closed 500 döner ve split-brain üretmez", async () => {
    const bozukSenaryolar: Array<
      (slug: string) => { data: unknown; error: unknown }
    > = [
      () => ({ data: null, error: { message: "INVALID_SESSION_CODE" } }),
      (slug) => ({
        data: { store_id: STORE_ID, slug, session_token: "   " },
        error: null,
      }),
      () => ({
        data: {
          store_id: STORE_ID,
          slug: "baska-magaza-slug",
          session_token: SESSION_TOKEN,
        },
        error: null,
      }),
    ];

    for (const senaryo of bozukSenaryolar) {
      mocks.rpc.mockClear();
      mocks.adminGuncelleme = null;
      mocks.adminGuncellemeSayisi = 0;

      mocks.rpc.mockImplementation(async (ad: string, params?: Record<string, unknown>) => {
        if (ad === "create_owner_session") {
          return { data: { code: "ocode-bozuk" }, error: null };
        }
        if (ad === "consume_owner_session") {
          return senaryo(String(params?.p_slug ?? ""));
        }
        return { data: null, error: null };
      });

      const res = await createStorePost(
        createStoreIstegi({
          name: "Aksakal Giyim",
          whatsapp: "05551234567",
          address: "Çatalmeşe Mah. 207. Sokak No: 12",
          province_name: "İstanbul",
          district_name: "Çekmeköy",
          privacy_notice_acknowledged: true,
          terms_accepted: true,
          publication_consent_accepted: true,
          is_published: false,
        }),
      );

      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.hata).toContain("sahip oturumu doğrulanamadı");
      expect(body.yonlendir).toBeUndefined();
      expect(rpcCagrisi("accept_store_legal_consent")).toBeUndefined();
      expect(mocks.adminGuncelleme).toBeNull();
      expect(mocks.adminGuncellemeSayisi).toBe(0);
    }
  });

  it("2) POST /api/create-store is_published: false iken eksik iletişim/konum veya eksik yasal onayda 422 ile reddeder ve create_store_with_token çağırmaz", async () => {
    const eksikAlanRes = await createStorePost(
      createStoreIstegi({
        name: "Aksakal Giyim",
        whatsapp: "",
        address: "",
        province_name: "",
        district_name: "",
        privacy_notice_acknowledged: true,
        terms_accepted: true,
        publication_consent_accepted: true,
        is_published: false,
      }),
    );

    expect(eksikAlanRes.status).toBe(422);
    const eksikAlanBody = await eksikAlanRes.json();
    expect(eksikAlanBody.eksik).toEqual([
      "WhatsApp numarası (05XX XXX XX XX)",
      "açık adres",
      "il",
      "ilçe",
    ]);
    expect(rpcCagrisi("create_store_with_token")).toBeUndefined();

    const eksikOnayRes = await createStorePost(
      createStoreIstegi({
        name: "Aksakal Giyim",
        whatsapp: "05551234567",
        address: "Çatalmeşe Mah. 207. Sokak No: 12",
        province_name: "İstanbul",
        district_name: "Çekmeköy",
        privacy_notice_acknowledged: true,
        terms_accepted: false,
        publication_consent_accepted: true,
        is_published: false,
      }),
    );

    expect(eksikOnayRes.status).toBe(422);
    const eksikOnayBody = await eksikOnayRes.json();
    expect(eksikOnayBody.eksik).toEqual(["yasal onay"]);
    expect(rpcCagrisi("create_store_with_token")).toBeUndefined();
  });

  it("A2-3) POST /api/create-store is_published: false ile zaten vitrini olan kalıcı kullanıcıda 409 döner ve create_store_with_token çağırmaz", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "kalici-user-1", is_anonymous: false } },
      error: null,
    });
    mocks.mevcutMagazaSatiri = { slug: "mevcut-aksakal-butik" };

    const res = await createStorePost(
      createStoreIstegi({
        name: "Yeni Dükkân",
        whatsapp: "05551234567",
        address: "Çatalmeşe Mah. 207. Sokak No: 12",
        province_name: "İstanbul",
        district_name: "Çekmeköy",
        privacy_notice_acknowledged: true,
        terms_accepted: true,
        publication_consent_accepted: true,
        is_published: false,
      }),
    );

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.slug).toBe("mevcut-aksakal-butik");
    expect(rpcCagrisi("create_store_with_token")).toBeUndefined();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("3) POST /api/create-store varsayılan (is_published: true) çağrıldığında kategori boş olsa bile 200 ile update_store_with_token çağırır ve kapak hatasını esnaf diline çevirir", async () => {
    const res = await createStorePost(
      createStoreIstegi({
        name: "Merkez Tuhafiye",
        whatsapp: "05551234567",
        address: "Moda Caddesi No: 15",
        province_name: "İstanbul",
        district_name: "Kadıköy",
        shelf_image_url: "https://cdn.example.com/kapak.jpg",
        privacy_notice_acknowledged: true,
        terms_accepted: true,
        publication_consent_accepted: true,
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.tamam).toBe(true);
    expect(body.taslak).toBeUndefined();
    const yayinCagrisi = rpcCagrisi("update_store_with_token");
    expect(yayinCagrisi).toBeDefined();
    expect(yayinCagrisi?.[1].p_store.is_published).toBe(true);
    expect(yayinCagrisi?.[1].p_store.status).toBe("Açık");
    expect(rpcCagrisi("accept_store_legal_consent")).toBeUndefined();
    expect(mocks.kesfetYenile).toHaveBeenCalledTimes(1);

    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "anon-user-1", is_anonymous: true } },
      error: null,
    });
    mocks.createClient.mockReturnValue({
      auth: { getUser: mocks.getUser },
      from: vi.fn((tablo: string) =>
        tablo === "legal_documents"
          ? supabaseZincir({ data: AKTIF_BELGELER, error: null })
          : supabaseZincir({ data: null, error: null }),
      ),
      rpc: mocks.rpc,
    });
    mocks.rpc.mockImplementation(async (ad: string) => {
      if (ad === "create_owner_session") {
        return { data: { code: "ocode-kapak" }, error: null };
      }
      if (ad === "update_store_with_token") {
        return { data: null, error: { message: "STORE_COVER_IMAGE_REQUIRED" } };
      }
      return { data: null, error: null };
    });

    const kapakHataRes = await createStorePost(
      createStoreIstegi({
        name: "Kapaksız Vitrin",
        whatsapp: "05551234567",
        address: "Moda Caddesi No: 15",
        province_name: "İstanbul",
        district_name: "Kadıköy",
        shelf_image_url: "https://cdn.example.com/kapak.jpg",
        privacy_notice_acknowledged: true,
        terms_accepted: true,
        publication_consent_accepted: true,
      }),
    );
    expect(kapakHataRes.status).toBe(500);
    const kapakHataBody = await kapakHataRes.json();
    expect(kapakHataBody.hata).toBe("Yayınlamak için vitrine bir kapak görseli ekle.");
  });

  it("4) GET /api/category-images?category=diger tekilleştirilmiş en fazla 18 evrensel kapak ve Hazır Vitrin Görselleri etiketini döndürür", async () => {
    const digerSatirlar = [
      {
        id: "d-1",
        category_key: "diger",
        category_label: "Diğer",
        image_type: "cover",
        image_url: "https://cdn.example/diger-1.webp",
        display_order: 1,
      },
      {
        id: "d-2",
        category_key: "diger",
        category_label: "Diğer",
        image_type: "cover",
        image_url: "https://cdn.example/ortak-kopya.webp",
        display_order: 2,
      },
      {
        id: "d-logo",
        category_key: "diger",
        category_label: "Diğer",
        image_type: "logo_placeholder",
        image_url: "https://cdn.example/diger-logo.webp",
        display_order: 3,
      },
    ];

    const seckinKapaklar = [
      {
        id: "s-kopya",
        category_key: "butik",
        category_label: "Butik",
        image_type: "cover",
        image_url: "https://cdn.example/ortak-kopya.webp",
        display_order: 1,
      },
      ...Array.from({ length: 20 }, (_, idx) => ({
        id: `s-${idx + 1}`,
        category_key: "butik",
        category_label: "Butik",
        image_type: "cover",
        image_url: `https://cdn.example/seckin-${idx + 1}.webp`,
        display_order: idx + 2,
      })),
    ];

    mocks.categoryYanitlari.push(
      { data: digerSatirlar, error: null },
      { data: seckinKapaklar, error: null },
    );

    const res = await categoryImagesGet(
      new NextRequest("http://localhost/api/category-images?category=diger"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    const body = await res.json();

    expect(body.category_key).toBe("diger");
    expect(body.category_label).toBe("Hazır Vitrin Görselleri");
    expect(body.images.cover).toHaveLength(18);
    expect(body.images.cover[0].image_url).toBe("https://cdn.example/diger-1.webp");
    expect(body.images.cover[1].image_url).toBe("https://cdn.example/ortak-kopya.webp");
    expect(body.images.cover[2].image_url).toBe("https://cdn.example/seckin-1.webp");
    const urller = body.images.cover.map((k: { image_url: string }) => k.image_url);
    expect(new Set(urller).size).toBe(18);
    expect(body.images.logo_placeholder).toHaveLength(1);
    expect(body.total_count).toBe(19);
    expect(mocks.categoryTabloSorgulari).toHaveLength(2);
    expect((mocks.categoryTabloSorgulari[0] as { columns?: string })?.columns).not.toBe("*");
    expect((mocks.categoryTabloSorgulari[1] as { columns?: string })?.columns).not.toBe("*");
    expect(mocks.categoryTabloSorgulari[1]?.limit).toBe(24);

    mocks.categoryTabloSorgulari = [];
    mocks.categoryYanitlari.push({
      data: [
        {
          id: "b-1",
          category_key: "butik",
          category_label: "Butik & Giyim",
          image_type: "cover",
          image_url: "https://cdn.example/butik-1.webp",
          display_order: 1,
        },
      ],
      error: null,
    });
    const butikRes = await categoryImagesGet(
      new NextRequest("http://localhost/api/category-images?category=butik"),
    );
    expect(butikRes.status).toBe(200);
    const butikBody = await butikRes.json();
    expect(butikBody.category_label).toBe("Butik & Giyim");
    expect(butikBody.images.cover).toHaveLength(1);
    expect(mocks.categoryTabloSorgulari).toHaveLength(1);

    mocks.categoryYanitlari.push(
      { data: digerSatirlar, error: null },
      { data: null, error: { message: "db-error" } },
    );
    const hataRes = await categoryImagesGet(
      new NextRequest("http://localhost/api/category-images?category=diger"),
    );
    expect(hataRes.status).toBe(500);
  });

  it("5) ASISTAN_ADIMLARI içinde category yoktur ve yayinCevaplariHazirla yayinlandi: false ile next_step: publishing üretir", () => {
    expect(ASISTAN_ADIMLARI.map((a) => a.alan)).toEqual([
      "name",
      "whatsapp",
      "location",
      "legal",
      "publish",
    ]);
    expect(ASISTAN_ADIMLARI.some((a) => a.alan === "category")).toBe(false);

    const hazirlanan = yayinCevaplariHazirla(
      {
        name: "Aksakal Giyim",
        whatsapp: "905551234567",
        province_name: "İstanbul",
        district_name: "Çekmeköy",
        address: "Çatalmeşe Mah. 207. Sokak No: 12",
      },
      { aydinlatma: true, sartlar: true, acikRiza: true },
      { yayinlandi: false },
    );

    expect(hazirlanan.assistant_handoff?.completed_steps).toEqual([
      "name",
      "whatsapp",
      "location",
      "legal",
    ]);
    expect(hazirlanan.assistant_handoff?.next_step).toBe("publishing");
  });

  it("A2-2a) LandingAsistanSohbeti initialName ile kategori sormadan whatsapp adımından açılır ve Vitrinime Geç → ile is_published: false gönderip /v/<slug>?editor=1 adresine yönlendirir", async () => {
    resetInteractiveHarness();
    const baslangicHtml = renderInteractiveHtml({ initialName: "Aksakal Giyim" });
    expect(baslangicHtml).toContain('id="asistan-whatsapp"');
    expect(baslangicHtml).not.toContain('id="asistan-category"');
    expect(baslangicHtml).not.toContain("İşini seç");

    resetInteractiveHarness();
    const istekler: Array<{ url: string; body: Record<string, unknown> }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      istekler.push({ url, body });
      return new Response(
        JSON.stringify({
          tamam: true,
          taslak: true,
          slug: "aksakal-giyim-taslak",
          oturumKuruldu: true,
          hesapKorumasiz: true,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const vitrineGecBtn = await adimlariDoldurVeHazirla({ initialName: "Aksakal Giyim" });
    await (vitrineGecBtn.props.onClick as () => Promise<void>)();

    const createIstegi = istekler.find((i) => i.url === "/api/create-store");
    expect(createIstegi).toBeDefined();
    expect(createIstegi?.body).toMatchObject({
      name: "Aksakal Giyim",
      whatsapp: "905551234567",
      province_name: "İstanbul",
      district_name: "Çekmeköy",
      address: "Çatalmeşe Mah. 207. Sokak No: 12",
      is_published: false,
      privacy_notice_acknowledged: true,
      terms_accepted: true,
      publication_consent_accepted: true,
    });
    expect((createIstegi?.body.assistant_handoff as { next_step?: string })?.next_step).toBe(
      "publishing",
    );
    expect(mocks.routerPush).toHaveBeenCalledWith("/v/aksakal-giyim-taslak?editor=1");
  });

  it("A2-2b) LandingAsistanSohbeti taslakSlug modunda owner-accept-legal sonrası owner-publish çağırmadan /v/<taslakSlug>?editor=1 adresine yönlendirir", async () => {
    resetInteractiveHarness();
    const cagrilar: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      cagrilar.push(url);
      return new Response(JSON.stringify({ tamam: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const vitrineGecBtn = await adimlariDoldurVeHazirla({ taslakSlug: "taslak-fatura-99" });
    await (vitrineGecBtn.props.onClick as () => Promise<void>)();

    expect(cagrilar.filter((u) => u === "/api/owner-draft").length).toBeGreaterThanOrEqual(4);
    expect(cagrilar).toContain("/api/owner-accept-legal");
    expect(cagrilar).not.toContain("/api/owner-publish");
    expect(cagrilar).not.toContain("/api/create-store");
    expect(mocks.routerPush).toHaveBeenCalledWith("/v/taslak-fatura-99?editor=1");
  });

  it("A2-2c) LandingAsistanSohbeti create-store veya owner-accept-legal 422/500 döndüğünde yönlendirme yapmaz ve hata mesajını ekranda gösterir", async () => {
    resetInteractiveHarness();
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          hata: "Vitrin oluşturuldu ancak sahip oturumu doğrulanamadı. Lütfen tekrar dene.",
        }),
        { status: 500, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const createBtn = await adimlariDoldurVeHazirla({ initialName: "Aksakal Giyim" });
    await (createBtn.props.onClick as () => Promise<void>)();

    expect(mocks.routerPush).not.toHaveBeenCalled();
    const createHataHtml = renderInteractiveHtml({ initialName: "Aksakal Giyim" });
    expect(createHataHtml).toContain('role="alert"');
    expect(createHataHtml).toContain("sahip oturumu doğrulanamadı");

    mocks.routerPush.mockClear();
    resetInteractiveHarness();
    const taslakCagrilari: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      taslakCagrilari.push(url);
      if (url === "/api/owner-accept-legal") {
        return new Response(
          JSON.stringify({ hata: "Yasal belgeler şu an yüklenemiyor." }),
          { status: 422, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ tamam: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const taslakBtn = await adimlariDoldurVeHazirla({ taslakSlug: "taslak-fatura-hata" });
    await (taslakBtn.props.onClick as () => Promise<void>)();

    expect(mocks.routerPush).not.toHaveBeenCalled();
    expect(taslakCagrilari).not.toContain("/api/owner-publish");
    const taslakHataHtml = renderInteractiveHtml({ taslakSlug: "taslak-fatura-hata" });
    expect(taslakHataHtml).toContain('role="alert"');
    expect(taslakHataHtml).toContain("Yasal belgeler şu an yüklenemiyor.");
  });
});

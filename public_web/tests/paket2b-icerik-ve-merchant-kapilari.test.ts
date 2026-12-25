import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
  sahipDogrula: vi.fn(),
  blogSeoAnalizi: vi.fn(),
  blogYayinEngelleri: vi.fn(),
  blogSlugUret: vi.fn(),
  blogKonulariUret: vi.fn(),
  blogTaslagiUret: vi.fn(),
  tazelemeGerektirenler: vi.fn(),
  otomatikMagazaRehberiSenkronizeEt: vi.fn(async () => null),
  cookiesGet: vi.fn(),
  verifyOwnerSession: vi.fn(),
  vitrinPrizCalistir: vi.fn(),
  validateField: vi.fn(),
  broadcastTaslakGuncellendi: vi.fn(),
  revalidatePath: vi.fn(),
  kesfetOnbelleginiYenile: vi.fn(),
  vitrinOnbelleginiYenile: vi.fn(),
  anonRpc: vi.fn(),
  geminiPrizAnahtari: vi.fn(() => ""),
  supabaseFrom: vi.fn(),
  isSupabaseConfigured: vi.fn(() => true),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

vi.mock("@/lib/ownerGuard", () => ({
  sahipDogrula: mocks.sahipDogrula,
}));

vi.mock("@/lib/blogSeo", () => ({
  blogSeoAnalizi: mocks.blogSeoAnalizi,
  blogYayinEngelleri: mocks.blogYayinEngelleri,
}));

vi.mock("@/lib/blogSlug", () => ({
  blogSlugUret: mocks.blogSlugUret,
}));

vi.mock("@/lib/blogAsistan", () => ({
  blogKonulariUret: mocks.blogKonulariUret,
  blogTaslagiUret: mocks.blogTaslagiUret,
  tazelemeGerektirenler: mocks.tazelemeGerektirenler,
  otomatikMagazaRehberiSenkronizeEt: mocks.otomatikMagazaRehberiSenkronizeEt,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.cookiesGet }),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
  revalidateTag: vi.fn(),
  unstable_cache: (yukleyici: () => unknown) => yukleyici,
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ rpc: mocks.anonRpc }),
}));

vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "owner_session",
  verifyOwnerSession: mocks.verifyOwnerSession,
}));

vi.mock("@/lib/vitrinFieldValidation", () => ({
  validateField: mocks.validateField,
}));

vi.mock("@/lib/workingDraftBroadcast", () => ({
  broadcastTaslakGuncellendi: mocks.broadcastTaslakGuncellendi,
}));

vi.mock("@/lib/explore", () => ({
  kesfetOnbelleginiYenile: mocks.kesfetOnbelleginiYenile,
}));

vi.mock("@/lib/vitrinYayinDogrula", () => ({
  vitrinOnbelleginiYenile: mocks.vitrinOnbelleginiYenile,
}));

vi.mock("@/lib/faturaPrizAyarlari", () => ({
  geminiPrizAnahtari: mocks.geminiPrizAnahtari,
}));

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.test",
  buildSiteUrl: (yol = "/") => new URL(yol, "https://vixrex.test/").toString(),
}));

vi.mock("@/lib/vitrinSeoPriz", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/vitrinSeoPriz")>();
  return { ...gercek, vitrinGoogleSeoPriziniCalistir: mocks.vitrinPrizCalistir };
});

vi.mock("@/lib/indexNow", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/indexNow")>();
  return {
    ...gercek,
    notifyIndexNowUrls: vi.fn(async () => ({ sent: true, status: 200, urlCount: 0 })),
  };
});

vi.mock("@/lib/supabase", () => ({
  supabase: { from: mocks.supabaseFrom },
  isSupabaseConfigured: mocks.isSupabaseConfigured,
}));

import { GET as articlesGet, POST as articlesPost } from "@/app/api/articles/assistant/route";
import { POST as seoRefreshPost } from "@/app/api/owner-seo-refresh/route";
import { GET as llmsFullGet } from "@/app/llms-full.txt/route";
import {
  onboardAndSyncMerchantOnGoogleConnect,
  resetMerchantAuthCacheForTests,
  syncPublishedProductsToMerchantFromEnv,
  syncStorePublishedCatalogToMerchant,
} from "@/lib/googleMerchantLocalInventory";
import { triggerEsnafKurumsalYayinOtomasyonu } from "@/lib/esnafYayinOtomasyonu";
import { vitrinYayinSonrasiSeoVeMerchantTetikle } from "@/lib/vitrinSeoPriz";

interface PaketSatiri {
  created_at?: string | null;
  premium_expires_at?: string | null;
  plan_tier?: string | null;
}

const GELECEK = "2099-01-01T00:00:00.000Z";

function makaleIstegi() {
  return new NextRequest("http://localhost/api/articles/assistant", {
    method: "POST",
    body: JSON.stringify({ slug: "dukkan", konu: "test" }),
    headers: { "content-type": "application/json" },
  });
}

function makaleAdminKur(opts: {
  paket?: PaketSatiri;
  rpcHata?: boolean;
  storesHata?: boolean;
}) {
  const rpcCagrilari: Array<Record<string, unknown>> = [];
  const rpc = vi.fn(async (_fonksiyon: string, argumanlar: Record<string, unknown>) => {
    rpcCagrilari.push(argumanlar);
    if (opts.rpcHata) return { data: null, error: { message: "rpc_fail" } };
    return { data: [{ allowed: true }], error: null };
  });
  const admin = {
    rpc,
    from: (tablo: string) => {
      const z: Record<string, unknown> = {};
      z.select = () => z;
      z.eq = () => z;
      z.in = () => z;
      z.limit = () => z;
      z.maybeSingle = async () => {
        if (tablo !== "stores") return { data: null, error: null };
        if (opts.storesHata) return { data: null, error: { message: "db down" } };
        return {
          data: {
            id: "store-1",
            slug: "dukkan",
            name: "Dukkan",
            kategori: "Giyim",
            business_type: "Giyim",
            province_name: "Istanbul",
            district_name: "Kadikoy",
            address: "Moda",
            working_hours: "09-18",
            whatsapp: "905551112233",
            ...opts.paket,
          },
          error: null,
        };
      };
      z.then = (basari: never, hata: never) =>
        Promise.resolve({ data: [], error: null }).then(basari, hata);
      z.insert = async () => ({ error: null });
      return z;
    },
  };
  mocks.getSupabaseAdmin.mockReturnValue(admin);
  return { rpc, rpcCagrilari };
}

function seoAdminKur(opts: {
  paket?: PaketSatiri;
  rpcIzinleri?: boolean[];
  storesHata?: boolean;
}) {
  let rpcSayac = 0;
  const rpcCagrilari: Array<Record<string, unknown>> = [];
  const rpc = vi.fn(async (_fonksiyon: string, argumanlar: Record<string, unknown>) => {
    rpcCagrilari.push(argumanlar);
    const izin = (opts.rpcIzinleri ?? [true, true])[rpcSayac] ?? true;
    rpcSayac += 1;
    return { data: [{ allowed: izin }], error: null };
  });
  const admin = {
    rpc,
    from: (tablo: string) => {
      const z: Record<string, unknown> = {};
      z.select = () => z;
      z.eq = () => z;
      z.limit = () => z;
      z.maybeSingle = async () => {
        if (tablo !== "stores") return { data: null, error: null };
        if (opts.storesHata) return { data: null, error: { message: "db down" } };
        return {
          data: {
            id: "store-1",
            slug: "dukkan",
            name: "Dukkan",
            shelf_image_url: "https://example.com/a.jpg",
            whatsapp: "905551112233",
            province_name: "Istanbul",
            district_name: "Kadikoy",
            address: "Moda",
            is_demo: false,
            ...opts.paket,
          },
          error: null,
        };
      };
      z.then = (basari: never, hata: never) =>
        tablo === "products"
          ? Promise.resolve({ data: [{ id: "p1" }], error: null }).then(basari, hata)
          : Promise.resolve({ data: [], error: null }).then(basari, hata);
      return z;
    },
  };
  mocks.getSupabaseAdmin.mockReturnValue(admin);
  return { rpc, rpcCagrilari };
}

function seoIstegi() {
  return new NextRequest("http://localhost/api/owner-seo-refresh", {
    method: "POST",
    body: JSON.stringify({ slug: "dukkan" }),
    headers: { "content-type": "application/json" },
  });
}

describe("articles/assistant paket kapisi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sahipDogrula.mockResolvedValue({ ok: true, storeId: "store-1" });
    mocks.blogKonulariUret.mockResolvedValue([{ baslik: "Konu" }]);
    mocks.tazelemeGerektirenler.mockReturnValue([]);
    mocks.blogTaslagiUret.mockResolvedValue({
      baslik: "Baslik",
      ozet: "Ozet",
      icerik: "Icerik",
      tur: "rehber",
      hedefKonu: "konu",
      hedefSehir: "Kadikoy",
      notlar: [],
    });
    mocks.blogSeoAnalizi.mockReturnValue({ score: 90, recommendations: [] });
    mocks.blogYayinEngelleri.mockReturnValue([]);
    mocks.blogSlugUret.mockReturnValue("baslik");
  });

  it("tanisma katmaninda konu onerisi ve taslak uretimi 200 ile aciktir, 2/gun ve 2/30 gun kotasi uygular", async () => {
    const { rpcCagrilari } = makaleAdminKur({
      paket: { created_at: new Date().toISOString(), premium_expires_at: null, plan_tier: null },
    });
    const konu = await articlesGet(
      new NextRequest("http://localhost/api/articles/assistant?slug=dukkan"),
    );
    expect(konu.status).toBe(200);
    expect(rpcCagrilari[0]).toMatchObject({ p_max_requests: 2 });

    rpcCagrilari.length = 0;
    const taslak = await articlesPost(makaleIstegi());
    expect(taslak.status).toBe(200);
    expect(rpcCagrilari[1]).toMatchObject({ p_max_requests: 2 });
  });

  it("pasif kartvizit katmaninda 403 ile engellenir", async () => {
    const { rpc } = makaleAdminKur({
      paket: {
        created_at: "2025-01-01T00:00:00.000Z",
        premium_expires_at: null,
        plan_tier: "pasif_kartvizit",
      },
    });
    const cevap = await articlesGet(
      new NextRequest("http://localhost/api/articles/assistant?slug=dukkan"),
    );
    expect(cevap.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("esnaf_vitrin paketinde GET 2/gun, POST 2/30 gun kotasi uygular", async () => {
    const { rpcCagrilari } = makaleAdminKur({
      paket: { premium_expires_at: GELECEK, plan_tier: "esnaf_vitrin" },
    });
    const konu = await articlesGet(
      new NextRequest("http://localhost/api/articles/assistant?slug=dukkan"),
    );
    expect(konu.status).toBe(200);
    expect(rpcCagrilari[0]).toMatchObject({
      p_client_key: "articles_assistant_get:1d:dukkan",
      p_max_requests: 2,
    });

    rpcCagrilari.length = 0;
    const taslak = await articlesPost(makaleIstegi());
    expect(taslak.status).toBe(200);
    expect(rpcCagrilari[0]).toMatchObject({
      p_client_key: "articles_assistant_post:1d:dukkan",
      p_max_requests: 2,
    });
    expect(rpcCagrilari[1]).toMatchObject({
      p_client_key: "articles_assistant_post:30d:dukkan",
      p_max_requests: 2,
    });
  });

  it("buyuyen_magaza paketinde GET 3/gun, POST 6/30 gun kotasi uygular", async () => {
    const { rpcCagrilari } = makaleAdminKur({
      paket: { premium_expires_at: GELECEK, plan_tier: "buyuyen_magaza" },
    });
    const konu = await articlesGet(
      new NextRequest("http://localhost/api/articles/assistant?slug=dukkan"),
    );
    expect(konu.status).toBe(200);
    expect(rpcCagrilari[0]).toMatchObject({ p_max_requests: 3 });

    rpcCagrilari.length = 0;
    await articlesPost(makaleIstegi());
    expect(rpcCagrilari[1]).toMatchObject({ p_max_requests: 6 });
  });

  it("pro_magaza paketinde GET 5/gun, POST 12/30 gun kotasi uygular", async () => {
    const { rpcCagrilari } = makaleAdminKur({
      paket: { premium_expires_at: GELECEK, plan_tier: "pro_magaza" },
    });
    const konu = await articlesGet(
      new NextRequest("http://localhost/api/articles/assistant?slug=dukkan"),
    );
    expect(konu.status).toBe(200);
    expect(rpcCagrilari[0]).toMatchObject({ p_max_requests: 5 });

    rpcCagrilari.length = 0;
    await articlesPost(makaleIstegi());
    expect(rpcCagrilari[1]).toMatchObject({ p_max_requests: 12 });
  });

  it("magaza okunamazsa fail-closed 503 doner", async () => {
    makaleAdminKur({ storesHata: true });
    const cevap = await articlesGet(
      new NextRequest("http://localhost/api/articles/assistant?slug=dukkan"),
    );
    expect(cevap.status).toBe(503);
  });
});

describe("owner-seo-refresh paket kapisi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookiesGet.mockReturnValue({ value: "token" });
    mocks.verifyOwnerSession.mockReturnValue({
      storeId: "store-1",
      slug: "dukkan",
      sessionToken: "st",
    });
    mocks.vitrinPrizCalistir.mockResolvedValue({
      taslakDegisiklikleri: {},
      urunSayisi: 0,
      makaleSlug: null,
    });
    mocks.anonRpc.mockResolvedValue({ error: null });
  });

  it("pasif kartvizit katmaninda 403 doner ve kota tuketmez", async () => {
    const { rpc } = seoAdminKur({
      paket: { premium_expires_at: null, plan_tier: "pasif_kartvizit" },
    });
    const cevap = await seoRefreshPost(seoIstegi());
    expect(cevap.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("esnaf_vitrin paketinde 30 gunluk tavan 2 olur", async () => {
    const { rpcCagrilari } = seoAdminKur({
      paket: { premium_expires_at: GELECEK, plan_tier: "esnaf_vitrin" },
    });
    const cevap = await seoRefreshPost(seoIstegi());
    expect(cevap.status).toBe(200);
    expect(rpcCagrilari[0]).toMatchObject({
      p_client_key: "vitrin_seo_manuel_gunluk:store-1",
      p_max_requests: 1,
    });
    expect(rpcCagrilari[1]).toMatchObject({
      p_client_key: "vitrin_seo_manuel_30gun:store-1",
      p_max_requests: 2,
    });
  });

  it("buyuyen_magaza paketinde 30 gunluk tavan 6 olur", async () => {
    const { rpcCagrilari } = seoAdminKur({
      paket: { premium_expires_at: GELECEK, plan_tier: "buyuyen_magaza" },
    });
    const cevap = await seoRefreshPost(seoIstegi());
    expect(cevap.status).toBe(200);
    expect(rpcCagrilari[1]).toMatchObject({ p_max_requests: 6 });
  });

  it("pro_magaza paketinde 30 gunluk tavan 12 olur", async () => {
    const { rpcCagrilari } = seoAdminKur({
      paket: { premium_expires_at: GELECEK, plan_tier: "pro_magaza" },
    });
    const cevap = await seoRefreshPost(seoIstegi());
    expect(cevap.status).toBe(200);
    expect(rpcCagrilari[1]).toMatchObject({ p_max_requests: 12 });
  });

  it("magaza okunamazsa fail-closed 503 doner", async () => {
    seoAdminKur({ storesHata: true });
    const cevap = await seoRefreshPost(seoIstegi());
    expect(cevap.status).toBe(503);
    expect(mocks.vitrinPrizCalistir).not.toHaveBeenCalled();
  });
});

describe("vitrinSeoPriz otomatik SEO paket kapisi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function orkestrasyonAdminKur(opts: { paket?: PaketSatiri }) {
    const rpcCagrilari: Array<Record<string, unknown>> = [];
    const rpc = vi.fn(async (_fonksiyon: string, argumanlar: Record<string, unknown>) => {
      rpcCagrilari.push(argumanlar);
      return { data: [{ allowed: true }], error: null };
    });
    const admin = {
      rpc,
      from: (tablo: string) => {
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = () => z;
        z.is = () => z;
        z.order = () => z;
        z.limit = () => z;
        z.maybeSingle = async () =>
          tablo === "stores"
            ? {
                data: {
                  id: "store-1",
                  slug: "dukkan",
                  name: "Dukkan",
                  shelf_image_url: "https://example.com/a.jpg",
                  whatsapp: "905551112233",
                  province_name: "Istanbul",
                  district_name: "Kadikoy",
                  address: "Moda",
                  is_published: true,
                  is_demo: false,
                  faq_items: [],
                  ...opts.paket,
                },
                error: null,
              }
            : { data: null, error: null };
        z.then = (basari: never, hata: never) =>
          tablo === "products"
            ? Promise.resolve({
                data: [{ id: "urun-1", slug: "urun-1", name: "Urun", seo_title: null }],
                error: null,
              }).then(basari, hata)
            : Promise.resolve({ data: [], error: null }).then(basari, hata);
        return z;
      },
    };
    return { admin, rpcCagrilari };
  }

  it("pasif kartvizit katmaninda otomatik SEO calismaz ve kota tuketilmez", async () => {
    const { admin, rpcCagrilari } = orkestrasyonAdminKur({
      paket: { premium_expires_at: null, plan_tier: "pasif_kartvizit" },
    });
    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({
      storeId: "store-1",
      slug: "dukkan",
      admin: admin as never,
    });
    expect(sonuc).toBeNull();
    expect(rpcCagrilari).toHaveLength(0);
  });

  it.each([
    ["esnaf_vitrin", 2],
    ["buyuyen_magaza", 6],
    ["pro_magaza", 12],
  ])("%s paketinde gunluk 1 ve 30 gunluk %i siniri uygulanir", async (katman, tavan) => {
    const { admin, rpcCagrilari } = orkestrasyonAdminKur({
      paket: { premium_expires_at: GELECEK, plan_tier: katman },
    });
    await vitrinYayinSonrasiSeoVeMerchantTetikle({
      storeId: "store-1",
      slug: "dukkan",
      admin: admin as never,
    });
    expect(rpcCagrilari[0]).toMatchObject({
      p_client_key: "vitrin_seo_oto_gunluk:store-1",
      p_max_requests: 1,
    });
    expect(rpcCagrilari[1]).toMatchObject({
      p_client_key: "vitrin_seo_oto_30gun:store-1",
      p_max_requests: tavan,
    });
  });
});

describe("Google Merchant yerel envanter paket kapisi", () => {
  const gercekFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = gercekFetch;
    resetMerchantAuthCacheForTests();
  });

  function merchantAdminKur(opts: { paket?: PaketSatiri }) {
    const secilenKolonlar: string[] = [];
    const admin = {
      from: (tablo: string) => ({
        select: (kolonlar: string) => {
          secilenKolonlar.push(`${tablo}:${kolonlar}`);
          const z: Record<string, unknown> = {};
          z.eq = () => z;
          z.maybeSingle = async () =>
            tablo === "stores"
              ? {
                  data: {
                    id: "store-1",
                    slug: "mercan-butik",
                    is_published: true,
                    is_demo: false,
                    google_store_code: "VIXREX-AABBCCDD",
                    ...opts.paket,
                  },
                  error: null,
                }
              : { data: null, error: null };
          z.then = (basari: never, hata: never) =>
            tablo === "products"
              ? Promise.resolve({
                  data: [
                    {
                      id: "prod-1",
                      slug: "keten-gomlek",
                      name: "Keten Gomlek",
                      brand: "Mercan",
                      price_amount: 500,
                      currency: "TRY",
                      image_urls: ["https://cdn.vixrex.com/p1.webp"],
                      stock_quantity: 3,
                      stock_status: "Stokta",
                      variants: [],
                    },
                  ],
                  error: null,
                }).then(basari, hata)
              : Promise.resolve({ data: [], error: null }).then(basari, hata);
          return z;
        },
      }),
    };
    return { admin, secilenKolonlar };
  }

  const env = {
    GOOGLE_MERCHANT_ACCESS_TOKEN: "test-token",
    GOOGLE_MERCHANT_ACCOUNT_ID: "554433",
    GOOGLE_MERCHANT_DATA_SOURCE: "accounts/554433/dataSources/999",
  } as unknown as NodeJS.ProcessEnv;

  it("paket alanlarini dar sutun listesiyle secer", async () => {
    const { admin, secilenKolonlar } = merchantAdminKur({ paket: {} });
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ name: "ok" }), { status: 200 }),
    ) as unknown as typeof fetch;
    await syncStorePublishedCatalogToMerchant(admin as never, "store-1", env);
    const storeKolonlari = secilenKolonlar.find((k) => k.startsWith("stores:")) ?? "";
    expect(storeKolonlari).toContain("created_at");
    expect(storeKolonlari).toContain("premium_expires_at");
    expect(storeKolonlari).toContain("plan_tier");
    expect(secilenKolonlar.every((k) => !/\*/.test(k))).toBe(true);
  });

  it.each([
    ["esnaf_vitrin", { premium_expires_at: GELECEK, plan_tier: "esnaf_vitrin" }],
    ["pasif_kartvizit", { premium_expires_at: null, plan_tier: "pasif_kartvizit" }],
  ])("%s magazasi senkron disinda birakilir", async (_ad, paket) => {
    const { admin } = merchantAdminKur({ paket });
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ name: "ok" }), { status: 200 }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const sonuc = await syncStorePublishedCatalogToMerchant(admin as never, "store-1", env);
    expect(sonuc).toEqual({ attempted: 0, synced: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["tanisma", { created_at: new Date().toISOString(), premium_expires_at: null, plan_tier: null }],
    ["buyuyen_magaza", { premium_expires_at: GELECEK, plan_tier: "buyuyen_magaza" }],
    ["pro_magaza", { premium_expires_at: GELECEK, plan_tier: "pro_magaza" }],
  ])("%s magazasi tam olarak senkron edilir", async (_ad, paket) => {
    const { admin } = merchantAdminKur({ paket });
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ name: "ok" }), { status: 200 }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const sonuc = await syncStorePublishedCatalogToMerchant(admin as never, "store-1", env);
    expect(sonuc).toEqual({ attempted: 1, synced: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("paket alanlari olmayan eski magaza satirinda geriye uyumlu senkron surer", async () => {
    const { admin } = merchantAdminKur({ paket: {} });
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ name: "ok" }), { status: 200 }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const sonuc = await syncStorePublishedCatalogToMerchant(admin as never, "store-1", env);
    expect(sonuc).toEqual({ attempted: 1, synced: 1 });
  });
});

describe("llms-full.txt paket kapisi", () => {
  const magazaTemel = {
    description: "Mahalle magazasi",
    kategori: "Yapi Market",
    business_type: "hardware",
    province_name: "Istanbul",
    district_name: "Kadikoy",
    neighborhood_name: "Moda",
    address: "Moda Cad. No: 3",
    is_demo: false,
    updated_at: "2026-12-10T10:00:00.000Z",
  };

  function llmsKur(stores: Array<Record<string, unknown>>) {
    const secilenler: Array<{ tablo: string; kolonlar: string }> = [];
    const products = stores
      .filter((s) => typeof s.id === "string")
      .map((s) => ({
        id: `urun-${String(s.id)}`,
        store_id: s.id,
        slug: `urun-${String(s.slug)}`,
        name: `Urun ${String(s.name)}`,
        brand: "Mercan",
        price_amount: 250,
        currency: "TRY",
        stock_status: "Stokta",
        stock_quantity: 4,
        image_urls: [`https://cdn.vixrex.test/${String(s.id)}.webp`],
        variants: [],
        category_id: null,
        updated_at: "2026-12-10T10:00:00.000Z",
        is_active: true,
        is_visible: true,
      }));
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (tablo: string) => ({
        select: (kolonlar: string) => {
          secilenler.push({ tablo, kolonlar });
          const z: Record<string, unknown> = {};
          z.eq = () => z;
          z.in = () => z;
          z.order = () => z;
          z.limit = () => z;
          z.range = () => z;
          z.maybeSingle = async () => ({ data: null, error: null });
          z.then = (basari: never, hata: never) =>
            Promise.resolve({
              data:
                tablo === "stores"
                  ? stores
                  : tablo === "products"
                    ? products
                    : [],
              error: null,
            }).then(basari, hata);
          return z;
        },
      }),
    });
    return { secilenler, products };
  }

  it("pasif kartviziti gizler, tamGeoDizin olmayan magazada yalniz basligi tutar, tamGeoDizin olanlarda urun katalog satirini yazar", async () => {
    const stores = [
      {
        ...magazaTemel,
        id: "store-pasif",
        slug: "pasif-kartvizit",
        name: "Pasif Kartvizit",
        created_at: "2025-01-01T00:00:00.000Z",
        premium_expires_at: null,
        plan_tier: "pasif_kartvizit",
      },
      {
        ...magazaTemel,
        id: "store-esnaf",
        slug: "esnaf-vitrin",
        name: "Esnaf Vitrin",
        created_at: "2025-01-01T00:00:00.000Z",
        premium_expires_at: GELECEK,
        plan_tier: "esnaf_vitrin",
      },
      {
        ...magazaTemel,
        id: "store-tanisma",
        slug: "tanisma-vitrin",
        name: "Tanisma Vitrin",
        created_at: new Date().toISOString(),
        premium_expires_at: null,
        plan_tier: null,
      },
      {
        ...magazaTemel,
        id: "store-buyuyen",
        slug: "buyuyen-vitrin",
        name: "Buyuyen Vitrin",
        created_at: "2025-01-01T00:00:00.000Z",
        premium_expires_at: GELECEK,
        plan_tier: "buyuyen_magaza",
      },
      {
        ...magazaTemel,
        id: "store-pro",
        slug: "pro-vitrin",
        name: "Pro Vitrin",
        created_at: "2025-01-01T00:00:00.000Z",
        premium_expires_at: GELECEK,
        plan_tier: "pro_magaza",
      },
    ];
    const { secilenler } = llmsKur(stores);

    const cevap = await llmsFullGet();
    const govde = await cevap.text();

    expect(cevap.status).toBe(200);
    const storeKolonlari = secilenler.find((s) => s.tablo === "stores")?.kolonlar ?? "";
    expect(storeKolonlari).toContain("created_at");
    expect(storeKolonlari).toContain("premium_expires_at");
    expect(storeKolonlari).toContain("plan_tier");
    expect(secilenler.every((s) => !s.kolonlar.includes("*"))).toBe(true);

    expect(govde).not.toContain("pasif-kartvizit");
    expect(govde).not.toContain("Pasif Kartvizit");

    expect(govde).toContain("Esnaf Vitrin");
    expect(govde).not.toContain("Urun Esnaf Vitrin");
    expect(govde).not.toContain("urun-esnaf-vitrin");

    expect(govde).toContain("Tanisma Vitrin");
    expect(govde).toContain("Urun Tanisma Vitrin");

    expect(govde).toContain("Buyuyen Vitrin");
    expect(govde).toContain("Urun Buyuyen Vitrin");
    expect(govde).toContain("Pro Vitrin");
    expect(govde).toContain("Urun Pro Vitrin");
  });
});

const MERCHANT_ENV = {
  GOOGLE_MERCHANT_ACCESS_TOKEN: "test-token",
  GOOGLE_MERCHANT_ACCOUNT_ID: "554433",
  GOOGLE_MERCHANT_DATA_SOURCE: "accounts/554433/dataSources/999",
} as unknown as NodeJS.ProcessEnv;

const MERCHANT_URUNU = {
  id: "prod-1",
  slug: "keten-gomlek",
  name: "Keten Gomlek",
  brand: "Mercan",
  price_amount: 500,
  currency: "TRY",
  image_urls: ["https://cdn.vixrex.com/p1.webp"],
  stock_quantity: 3,
  stock_status: "Stokta",
  variants: [],
};

function basariliFetchMock() {
  const fetchMock = vi.fn(
    async () => new Response(JSON.stringify({ name: "ok" }), { status: 200 }),
  );
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

async function bekle() {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((coz) => setTimeout(coz, 0));
}

const PAKET_ORNEKLERI: Array<[string, PaketSatiri]> = [
  ["esnaf_vitrin", { premium_expires_at: GELECEK, plan_tier: "esnaf_vitrin" }],
  ["pasif_kartvizit", { premium_expires_at: null, plan_tier: "pasif_kartvizit" }],
];

const ACIK_PAKET_ORNEKLERI: Array<[string, PaketSatiri]> = [
  [
    "tanisma",
    { created_at: new Date().toISOString(), premium_expires_at: null, plan_tier: null },
  ],
  ["buyuyen_magaza", { premium_expires_at: GELECEK, plan_tier: "buyuyen_magaza" }],
  ["pro_magaza", { premium_expires_at: GELECEK, plan_tier: "pro_magaza" }],
];

describe("syncPublishedProductsToMerchantFromEnv paket kapisi", () => {
  const gercekFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = gercekFetch;
    resetMerchantAuthCacheForTests();
  });

  function magaza(paket: PaketSatiri) {
    return {
      id: "store-1",
      slug: "mercan-butik",
      is_published: true,
      is_demo: false,
      google_store_code: "VIXREX-AABBCCDD",
      ...paket,
    };
  }

  it.each(PAKET_ORNEKLERI)(
    "%s paketinde dis Merchant cagrisi yapilmadan atlanir",
    async (_ad, paket) => {
      const fetchMock = basariliFetchMock();
      const sonuc = await syncPublishedProductsToMerchantFromEnv({
        store: magaza(paket),
        products: [MERCHANT_URUNU],
        env: MERCHANT_ENV,
      });
      expect(sonuc).toEqual({ attempted: 0, synced: 0 });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each(ACIK_PAKET_ORNEKLERI)(
    "%s paketinde Merchant senkronu calisir",
    async (_ad, paket) => {
      const fetchMock = basariliFetchMock();
      const sonuc = await syncPublishedProductsToMerchantFromEnv({
        store: magaza(paket),
        products: [MERCHANT_URUNU],
        env: MERCHANT_ENV,
      });
      expect(sonuc).toEqual({ attempted: 1, synced: 1 });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    },
  );

  it("paket alanlari tanimsiz magaza satirinda geriye uyumlu sekilde senkron surer", async () => {
    const fetchMock = basariliFetchMock();
    const sonuc = await syncPublishedProductsToMerchantFromEnv({
      store: {
        id: "store-1",
        slug: "mercan-butik",
        is_published: true,
        is_demo: false,
        google_store_code: "VIXREX-AABBCCDD",
      },
      products: [MERCHANT_URUNU],
      env: MERCHANT_ENV,
    });
    expect(sonuc).toEqual({ attempted: 1, synced: 1 });
    expect(fetchMock).toHaveBeenCalled();
  });
});

describe("triggerEsnafKurumsalYayinOtomasyonu Merchant paket kapisi", () => {
  const gercekFetch = globalThis.fetch;
  const ANAHTARLAR = [
    "GOOGLE_MERCHANT_ACCESS_TOKEN",
    "GOOGLE_MERCHANT_ACCOUNT_ID",
    "GOOGLE_MERCHANT_DATA_SOURCE",
  ] as const;
  const oncekiDegerler = ANAHTARLAR.map((anahtar) => process.env[anahtar]);

  beforeEach(() => {
    process.env.GOOGLE_MERCHANT_ACCESS_TOKEN = "test-token";
    process.env.GOOGLE_MERCHANT_ACCOUNT_ID = "554433";
    process.env.GOOGLE_MERCHANT_DATA_SOURCE = "accounts/554433/dataSources/999";
  });

  afterEach(() => {
    globalThis.fetch = gercekFetch;
    resetMerchantAuthCacheForTests();
    ANAHTARLAR.forEach((anahtar, sira) => {
      const deger = oncekiDegerler[sira];
      if (deger === undefined) delete process.env[anahtar];
      else process.env[anahtar] = deger;
    });
  });

  function yayinAdminKur(paket: PaketSatiri) {
    const urunler = [
      {
        ...MERCHANT_URUNU,
        source_type: "manual",
        fatura_kanit: null,
      },
    ];
    return {
      from: (tablo: string) => {
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = () => z;
        z.maybeSingle = async () =>
          tablo === "stores"
            ? {
                data: {
                  id: "store-1",
                  slug: "dukkan",
                  is_published: true,
                  is_demo: false,
                  district_name: "Kadikoy",
                  google_store_code: "VIXREX-AABBCCDD",
                  ...paket,
                },
                error: null,
              }
            : { data: null, error: null };
        z.then = (basari: never, hata: never) =>
          Promise.resolve(
            tablo === "products" ? { data: urunler, error: null } : { data: [], error: null },
          ).then(basari, hata);
        return z;
      },
    };
  }

  it.each(PAKET_ORNEKLERI)(
    "%s paketinde syncFullMerchantCatalog false dalinda Merchant cagrisi atlanir",
    async (_ad, paket) => {
      const fetchMock = basariliFetchMock();
      await triggerEsnafKurumsalYayinOtomasyonu({
        storeId: "store-1",
        slug: "dukkan",
        publishedProductIds: ["prod-1"],
        syncFullMerchantCatalog: false,
        admin: yayinAdminKur(paket) as never,
      });
      await bekle();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each(ACIK_PAKET_ORNEKLERI)(
    "%s paketinde syncFullMerchantCatalog false dalinda Merchant cagrisi calisir",
    async (_ad, paket) => {
      const fetchMock = basariliFetchMock();
      await triggerEsnafKurumsalYayinOtomasyonu({
        storeId: "store-1",
        slug: "dukkan",
        publishedProductIds: ["prod-1"],
        syncFullMerchantCatalog: false,
        admin: yayinAdminKur(paket) as never,
      });
      await bekle();
      expect(fetchMock).toHaveBeenCalled();
    },
  );
});

describe("onboardAndSyncMerchantOnGoogleConnect paket kapisi", () => {
  const gercekFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = gercekFetch;
    resetMerchantAuthCacheForTests();
  });

  function onboardFetchKur() {
    const cagrilar: Array<{ url: string; method: string }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      cagrilar.push({ url, method });
      if (url.includes("/accounts/v1/accounts?pageSize=20")) {
        return new Response(
          JSON.stringify({
            accounts: [{ name: "accounts/778899", accountId: "778899", accountName: "Mercan Magaza" }],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/accounts/v1/accounts/778899/programs") && method === "GET") {
        return new Response(JSON.stringify({ programs: [] }), { status: 200 });
      }
      if (url.endsWith("/accounts/v1/accounts/778899/gbpAccounts") && method === "GET") {
        return new Response(JSON.stringify({ gbpAccounts: [] }), { status: 200 });
      }
      if (url.endsWith("/gbpAccounts:linkGbpAccount") && method === "POST") {
        return new Response(
          JSON.stringify({ gbpAccount: "accounts/778899/gbpAccounts/1" }),
          { status: 200 },
        );
      }
      if (url.includes("/omnichannelSettings") && method === "GET") {
        return new Response(JSON.stringify({ omnichannelSettings: [] }), { status: 200 });
      }
      if (url.endsWith("/omnichannelSettings") && method === "POST") {
        return new Response(
          JSON.stringify({ name: "accounts/778899/omnichannelSettings/TR", regionCode: "TR" }),
          { status: 200 },
        );
      }
      if (url.includes("/datasources/v1/accounts/778899/dataSources") && method === "GET") {
        return new Response(JSON.stringify({ dataSources: [] }), { status: 200 });
      }
      if (url.endsWith("/datasources/v1/accounts/778899/dataSources") && method === "POST") {
        return new Response(JSON.stringify({ name: "accounts/778899/dataSources/321" }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ name: "ok" }), { status: 200 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    return { fetchMock, cagrilar };
  }

  function onboardMagaza(paket: PaketSatiri) {
    return {
      id: "aabbccdd-1111-4222-8333-444455556666",
      slug: "mercan-ticaret",
      name: "Mercan Ticaret",
      is_published: true,
      is_demo: false,
      ...paket,
    };
  }

  it.each(PAKET_ORNEKLERI)(
    "%s paketinde Merchant katalog senkronu atlanir ama GBP akisi korunur",
    async (_ad, paket) => {
      const { cagrilar } = onboardFetchKur();
      const sonuc = await onboardAndSyncMerchantOnGoogleConnect({
        store: onboardMagaza(paket),
        providerToken: "test-oauth-provider-token-stub",
        userEmail: "esnaf@example.com",
        products: [MERCHANT_URUNU],
        env: {} as NodeJS.ProcessEnv,
      });
      expect(sonuc.attempted).toBe(0);
      expect(sonuc.synced).toBe(0);
      expect(cagrilar.some((c) => c.url.includes("productInputs:insert"))).toBe(false);
      expect(cagrilar.some((c) => c.url.includes("gbpAccounts"))).toBe(true);
    },
  );

  it.each(ACIK_PAKET_ORNEKLERI)(
    "%s paketinde Merchant katalog senkronu calisir",
    async (_ad, paket) => {
      const { cagrilar } = onboardFetchKur();
      const sonuc = await onboardAndSyncMerchantOnGoogleConnect({
        store: onboardMagaza(paket),
        providerToken: "test-oauth-provider-token-stub",
        userEmail: "esnaf@example.com",
        products: [MERCHANT_URUNU],
        env: {} as NodeJS.ProcessEnv,
      });
      expect(sonuc.attempted).toBe(1);
      expect(sonuc.synced).toBe(1);
      expect(cagrilar.some((c) => c.url.includes("productInputs:insert"))).toBe(true);
    },
  );

  it("paket alanlari tanimsiz magaza satirinda geriye uyumlu sekilde senkron surer", async () => {
    onboardFetchKur();
    const sonuc = await onboardAndSyncMerchantOnGoogleConnect({
      store: {
        id: "aabbccdd-1111-4222-8333-444455556666",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        is_published: true,
        is_demo: false,
      },
      providerToken: "test-oauth-provider-token-stub",
      userEmail: "esnaf@example.com",
      products: [MERCHANT_URUNU],
      env: {} as NodeJS.ProcessEnv,
    });
    expect(sonuc.attempted).toBe(1);
    expect(sonuc.synced).toBe(1);
  });
});

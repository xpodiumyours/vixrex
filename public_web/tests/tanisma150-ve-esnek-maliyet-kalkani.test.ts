import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  cookieGet: vi.fn(),
  cookieGetAll: vi.fn(),
  owner: vi.fn(),
  sessionActive: vi.fn(async () => true),
  renewGuest: vi.fn(async () => null),
  renewBearer: vi.fn(async () => null),
  verifyEditToken: vi.fn(async () => ({ id: "store-1", slug: "deneme-vitrin" })),
  admin: vi.fn(),
  anonRpc: vi.fn(async () => ({ data: null, error: null })),
  faturayiArkaPlanaGonder: vi.fn(async () => "job-1"),
  asistanCoz: vi.fn(async () => ({ outcome: "handled", message: "Güncellendi", tumu: [] })),
  getSession: vi.fn(),
  sahipOturumuAc: vi.fn(async () => true),
  hookStub: false,
  routerRefresh: vi.fn(),
  routerReplace: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: m.cookieGet,
    getAll: m.cookieGetAll,
  })),
}));
vi.mock("next/cache", () => ({
  unstable_cache: (yukleyici: () => unknown) => yukleyici,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: m.routerRefresh,
    replace: m.routerReplace,
  }),
}));
vi.mock("react", async (importOriginal) => {
  const actual = await (importOriginal as () => Promise<typeof import("react")>)();
  return {
    ...actual,
    useState(initial: unknown) {
      if (!m.hookStub) return actual.useState(initial);
      const val = typeof initial === "function" ? (initial as () => unknown)() : initial;
      return [val, vi.fn()];
    },
    useCallback<T extends (...args: never[]) => unknown>(fn: T) {
      if (!m.hookStub) return actual.useCallback(fn, []);
      return fn;
    },
    useRef<T>(initial: T) {
      if (!m.hookStub) return actual.useRef(initial);
      return { current: initial };
    },
  };
});
vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: m.owner,
}));
vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: m.sessionActive,
}));
vi.mock("@/lib/guestDeviceSession", () => ({
  renewOwnerSessionFromGuestDevice: m.renewGuest,
  renewOwnerSessionFromBearer: m.renewBearer,
  setOwnerSessionCookie: vi.fn(),
  setGuestDeviceCookie: vi.fn(),
}));
vi.mock("@/lib/instagramServer", () => ({
  verifyStoreEditToken: m.verifyEditToken,
}));
vi.mock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: m.admin }));
vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: m.anonRpc,
    auth: {
      getSession: m.getSession,
    },
  },
}));
vi.mock("@/lib/ownerCookie", () => ({
  sahipOturumuAc: m.sahipOturumuAc,
}));
vi.mock("@/lib/rentDemoSecurity", () => ({
  getClientIp: () => "203.0.113.10",
  fingerprintClient: () => "fp-tanisma150",
}));
vi.mock("@/lib/faturaPriz", () => ({
  faturaPrizAnahtari: () => "unit-test-gemini-key",
}));
vi.mock("@/lib/faturaOtomatikTaslakKaydi", () => ({
  faturaTaslakYanitiniHazirla: vi.fn(async () => ({
    tamam: true,
    hazirlaniyor: false,
    satirlar: [],
    taslaklar: [],
  })),
}));
vi.mock("@/lib/faturaArkaPlanIslemi", () => ({
  faturayiArkaPlanaGonder: m.faturayiArkaPlanaGonder,
  arkaPlanFaturaHatasi: (kod: string) => `Fatura hazırlanamadı: ${kod}`,
  bekleyenFaturaYaniti: (id: string) => ({ hazirlaniyor: true, islemKimligi: id }),
}));
vi.mock("@/lib/faturaIslemOku", () => ({
  basarisizYarimIslemBul: vi.fn(async () => null),
  hataliOncekiIslemiSifirla: vi.fn(async () => undefined),
  islemiYukle: vi.fn(async () => null),
  oncekiIslemSaglikliMi: vi.fn(() => true),
  oncekiSahipMudahalesiVarMi: vi.fn(async () => false),
  parmakIzindenIslemBul: vi.fn(async () => null),
}));
vi.mock("@/lib/vixrexAsistanPriz", async (importOriginal) => {
  const actual = await (importOriginal as () => Promise<Record<string, unknown>>)();
  return {
    ...actual,
    cozVixrexAsistanMesaji: m.asistanCoz,
  };
});

import { POST as faturaOkuPost } from "@/app/api/fatura-oku/route";
import { POST as ownerAsistanPost } from "@/app/api/owner-assistant-nlu/route";
import { misafirYapayZekaAktifMi } from "@/lib/faturaPrizAyarlari";
import { faturaSatirlariniTavanaKirp } from "@/lib/faturaOzeti";
import { oncekiIslemSaglikliMi, type KayitliIslem } from "@/lib/faturaIslemOku";
import { sahipFetch } from "@/lib/sahipIstegi";
import { useOwnerActions } from "@/app/v/[slug]/hooks/useOwnerActions";
import { guvenliDonusYolu } from "@/lib/guvenliDonus";
import { buildVitrinRenderModel } from "@/lib/vitrinStorefrontBundle";
import fiyatlandirma from "../../shared/fiyatlandirma.json";

function pngDosyasi(): File {
  return new File(
    [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13])],
    "fatura.png",
    { type: "image/png" },
  );
}

function faturaIstegiKur(opts: { authHeader?: string; editToken?: string } = {}): NextRequest {
  const form = new FormData();
  form.set("slug", "deneme-vitrin");
  form.append("dosya", pngDosyasi());
  if (opts.editToken) {
    form.set("editToken", opts.editToken);
  }
  const headers: Record<string, string> = {};
  if (opts.authHeader) {
    headers.Authorization = opts.authHeader;
  }
  return new NextRequest("http://localhost/api/fatura-oku", {
    method: "POST",
    headers,
    body: form,
  });
}

function asistanIstegiKur(authHeader?: string): NextRequest {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (authHeader) {
    headers.Authorization = authHeader;
  }
  return new NextRequest("http://localhost/api/owner-assistant-nlu", {
    method: "POST",
    headers,
    body: JSON.stringify({
      slug: "deneme-vitrin",
      metin: "Sabah 9 akşam 7 açığız",
    }),
  });
}

function adminKur(opts: {
  storeUserId: string | null;
  authUsersByToken?: Record<string, { id: string; is_anonymous: boolean } | null>;
}) {
  const rpc = vi.fn(async () => ({
    data: [{ allowed: true, retry_after_seconds: 0 }],
    error: null,
  }));
  const getUser = vi.fn(async (token: string) => {
    const kayit = opts.authUsersByToken?.[token] ?? null;
    if (!kayit) {
      return { data: { user: null }, error: { message: "INVALID_TOKEN" } };
    }
    return { data: { user: kayit }, error: null };
  });
  const from = vi.fn((tablo: string) => {
    if (tablo === "stores") {
      const z: Record<string, unknown> = {};
      z.select = vi.fn(() => z);
      z.eq = vi.fn(() => z);
      z.maybeSingle = vi.fn(async () => ({
        data: {
          id: "store-1",
          slug: "deneme-vitrin",
          user_id: opts.storeUserId,
          is_published: false,
          created_at: new Date().toISOString(),
          trial_started_at: new Date().toISOString(),
          premium_expires_at: null,
          plan_tier: null,
          extra_invoice_credits: 0,
          extra_invoice_line_credits: 0,
        },
        error: null,
      }));
      return z;
    }
    if (tablo === "invoice_jobs") {
      const z: Record<string, unknown> = {};
      z.select = vi.fn(() => z);
      z.eq = vi.fn(() => z);
      z.neq = vi.fn(() => z);
      z.gte = vi.fn(() => z);
      z.order = vi.fn(() => z);
      z.then = (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: [], count: 0, error: null }).then(ok);
      return z;
    }
    if (tablo === "invoice_job_lines") {
      const z: Record<string, unknown> = {};
      z.select = vi.fn(() => z);
      z.in = vi.fn(() => z);
      z.then = (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: null, count: 0, error: null }).then(ok);
      return z;
    }
    throw new Error(`beklenmeyen tablo: ${tablo}`);
  });
  const client = { from, rpc, auth: { getUser } };
  m.admin.mockReturnValue(client);
  return { client, rpc, getUser };
}

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.VIXREX_MISAFIR_AI_AKTIF;
  delete process.env.GEMINI_FATURA_SATIR_TAVANI_AKTIF;
  vi.stubEnv("GEMINI_API_KEY", "unit-test-gemini-key");
  m.hookStub = false;
  m.cookieGet.mockReturnValue(undefined);
  m.cookieGetAll.mockReturnValue([]);
  m.owner.mockReturnValue(null);
  m.sessionActive.mockResolvedValue(true);
  m.renewGuest.mockResolvedValue(null);
  m.renewBearer.mockResolvedValue(null);
  m.getSession.mockResolvedValue({ data: { session: null } });
  m.sahipOturumuAc.mockResolvedValue(true);
});

afterEach(() => {
  m.hookStub = false;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Paket 2B: varsayılan misafir AI kilidi (VIXREX_MISAFIR_AI_AKTIF kapalı)", () => {
  it("user_id = null misafir mağazada POST /api/fatura-oku ve POST /api/owner-assistant-nlu 401 KALICI_HESAP_GEREKLI döner, kota ve Gemini 0 kez çağrılır", async () => {
    m.cookieGet.mockReturnValue({ value: "owner-cookie" });
    m.owner.mockReturnValue({ storeId: "store-1", slug: "deneme-vitrin", sessionToken: "tok" });
    const { rpc } = adminKur({
      storeUserId: null,
      authUsersByToken: {
        "tok-user-a": { id: "user-a", is_anonymous: false },
      },
    });

    const faturaRes = await faturaOkuPost(faturaIstegiKur({ authHeader: "Bearer tok-user-a" }));
    const faturaBody = await faturaRes.json();
    expect(faturaRes.status).toBe(401);
    expect(faturaBody.kod).toBe("KALICI_HESAP_GEREKLI");

    const asistanRes = await ownerAsistanPost(asistanIstegiKur("Bearer tok-user-a"));
    const asistanBody = await asistanRes.json();
    expect(asistanRes.status).toBe(401);
    expect(asistanBody.kod).toBe("KALICI_HESAP_GEREKLI");

    expect(rpc).not.toHaveBeenCalled();
    expect(m.faturayiArkaPlanaGonder).not.toHaveBeenCalled();
    expect(m.asistanCoz).not.toHaveBeenCalled();
  });

  it("is_anonymous = true kullanıcı jetonuyla 401 KALICI_HESAP_GEREKLI döner, kota ve Gemini 0 kez çağrılır", async () => {
    const { rpc } = adminKur({
      storeUserId: "user-a",
      authUsersByToken: {
        "tok-anon": { id: "user-a", is_anonymous: true },
      },
    });

    const faturaRes = await faturaOkuPost(faturaIstegiKur({ authHeader: "Bearer tok-anon" }));
    expect(faturaRes.status).toBe(401);
    expect((await faturaRes.json()).kod).toBe("KALICI_HESAP_GEREKLI");

    const asistanRes = await ownerAsistanPost(asistanIstegiKur("Bearer tok-anon"));
    expect(asistanRes.status).toBe(401);
    expect((await asistanRes.json()).kod).toBe("KALICI_HESAP_GEREKLI");

    expect(rpc).not.toHaveBeenCalled();
    expect(m.faturayiArkaPlanaGonder).not.toHaveBeenCalled();
    expect(m.asistanCoz).not.toHaveBeenCalled();
  });

  it("Flutter mobil senaryosu: kalıcı mağazada (user_id dolu) geçerli editToken geçer; misafir mağazada (user_id = null) geçerli editToken 401 KALICI_HESAP_GEREKLI döner", async () => {
    const misafirKur = adminKur({ storeUserId: null });
    const faturaMisafirRes = await faturaOkuPost(faturaIstegiKur({ editToken: "gecerli-edit-token" }));
    expect(faturaMisafirRes.status).toBe(401);
    expect((await faturaMisafirRes.json()).kod).toBe("KALICI_HESAP_GEREKLI");
    expect(m.verifyEditToken).toHaveBeenCalledWith("deneme-vitrin", "gecerli-edit-token");
    expect(misafirKur.rpc).not.toHaveBeenCalled();
    expect(m.faturayiArkaPlanaGonder).not.toHaveBeenCalled();

    const kaliciKur = adminKur({ storeUserId: "user-1" });
    m.verifyEditToken.mockResolvedValue({ id: "store-1", slug: "deneme-vitrin" });
    const faturaKaliciRes = await faturaOkuPost(faturaIstegiKur({ editToken: "gecerli-edit-token" }));
    expect(faturaKaliciRes.status).toBe(202);
    expect(m.verifyEditToken).toHaveBeenCalledWith("deneme-vitrin", "gecerli-edit-token");
    expect(m.faturayiArkaPlanaGonder).toHaveBeenCalledTimes(1);
    expect(kaliciKur.rpc).toHaveBeenCalled();

    const asistanGuestRes = await ownerAsistanPost(asistanIstegiKur());
    expect(asistanGuestRes.status).toBe(401);
    expect((await asistanGuestRes.json()).kod).toBe("KALICI_HESAP_GEREKLI");
    expect(m.renewGuest).not.toHaveBeenCalled();
    expect(m.asistanCoz).not.toHaveBeenCalled();
  });

  it("kalıcı mağazada Bearer gönderilip geçersizse çerez veya editToken olsa bile 401 KALICI_HESAP_GEREKLI döner; Bearer yoksa aktif owner çerezi geçer", async () => {
    const { rpc } = adminKur({
      storeUserId: "user-a",
      authUsersByToken: {
        "tok-user-b": { id: "user-b", is_anonymous: false },
      },
    });
    m.cookieGet.mockReturnValue({ value: "owner-cookie" });
    m.owner.mockReturnValue({ storeId: "store-1", slug: "deneme-vitrin", sessionToken: "tok" });
    m.sessionActive.mockResolvedValue(true);

    const yanlisBearerRes = await faturaOkuPost(
      faturaIstegiKur({ authHeader: "Bearer tok-user-b", editToken: "gecerli-edit-token" }),
    );
    expect(yanlisBearerRes.status).toBe(401);
    expect((await yanlisBearerRes.json()).kod).toBe("KALICI_HESAP_GEREKLI");
    expect(m.verifyEditToken).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
    expect(m.faturayiArkaPlanaGonder).not.toHaveBeenCalled();

    const cerezliFaturaRes = await faturaOkuPost(faturaIstegiKur());
    expect(cerezliFaturaRes.status).toBe(202);
    expect(m.faturayiArkaPlanaGonder).toHaveBeenCalledTimes(1);
    expect(m.renewGuest).not.toHaveBeenCalled();

    const cerezliAsistanRes = await ownerAsistanPost(asistanIstegiKur());
    expect(cerezliAsistanRes.status).toBe(200);
    expect(m.asistanCoz).toHaveBeenCalledTimes(1);
  });

  it("NEXT_PUBLIC_MISAFIR_AI_AKTIF=1 birleşik anahtarı sunucu tarafı misafir kilidini de açıp kapatır", async () => {
    expect(misafirYapayZekaAktifMi()).toBe(false);
    adminKur({ storeUserId: null });
    m.cookieGet.mockReturnValue({ value: "owner-cookie" });
    m.owner.mockReturnValue({ storeId: "store-1", slug: "deneme-vitrin", sessionToken: "tok" });

    vi.stubEnv("NEXT_PUBLIC_MISAFIR_AI_AKTIF", "1");
    expect(misafirYapayZekaAktifMi()).toBe(true);
    expect((await faturaOkuPost(faturaIstegiKur())).status).toBe(202);

    vi.stubEnv("NEXT_PUBLIC_MISAFIR_AI_AKTIF", "0");
    expect(misafirYapayZekaAktifMi()).toBe(false);
    expect((await faturaOkuPost(faturaIstegiKur())).status).toBe(401);
  });

  it("kotalar.markaRafi pasif_kartvizit için false, tanisma ve esnaf_vitrin için true olur ve buildVitrinRenderModel buna uyar", async () => {
    expect(fiyatlandirma.katmanlar.pasif_kartvizit.kotalar.markaRafi).toBe(false);
    expect(fiyatlandirma.katmanlar.tanisma.kotalar.markaRafi).toBe(true);
    expect(fiyatlandirma.katmanlar.esnaf_vitrin.kotalar.markaRafi).toBe(true);

    const temelStore = {
      id: "store-1",
      slug: "aymira-tuhafiye",
      name: "Aymira Tuhafiye",
      kategori: "Tuhafiye",
      business_type: "LocalBusiness",
      address: "Merkez",
      latitude: null,
      longitude: null,
      description: null,
      corporate_bio: null,
      phone: null,
      email: null,
      instagram: null,
      whatsapp: null,
      google_business_link: null,
      hero_badge: null,
      shelf_image_url: null,
      logo_url: null,
      working_hours: null,
      neighborhood_name: null,
      district_name: null,
      province_name: null,
      is_published: true,
      is_demo: false,
      status: null,
      product_storage_version: 2,
      section_visibility: null,
      gallery_items: [],
      marketplace_links: [],
      faq_items: [],
      about_kicker: null,
      about_title: null,
      about_image_url: null,
      about_values: [],
    };
    const visibleProducts = [
      {
        id: "p-alize",
        slug: "alize-baby-yun",
        name: "Alize Baby Yün",
        brand: "Alize",
        source: "invoice",
        isVisible: true,
        imageUrls: ["https://cdn.vixrex.com/alize-baby-yun.webp"],
        category: "Tuhafiye",
        metadata: { itemKind: "physical", templateKey: "generic" },
      },
    ];
    const eskiTarih = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const yeniTarih = new Date(Date.now() - 2 * 86_400_000).toISOString();

    const pasifModel = await buildVitrinRenderModel({
      store: { ...temelStore, created_at: eskiTarih, trial_started_at: eskiTarih, premium_expires_at: null, plan_tier: null } as never,
      articles: [],
      visibleProducts: visibleProducts as never,
      categories: [],
      ownerTemplatePreview: false,
      pasifKartvizit: true,
    });
    expect(pasifModel.profileViewProps.markaRafi).toEqual([]);

    const tanismaModel = await buildVitrinRenderModel({
      store: { ...temelStore, created_at: yeniTarih, trial_started_at: yeniTarih, premium_expires_at: null, plan_tier: null } as never,
      articles: [],
      visibleProducts: visibleProducts as never,
      categories: [],
      ownerTemplatePreview: false,
      pasifKartvizit: false,
    });
    expect(tanismaModel.profileViewProps.markaRafi.map((x: { marka: string }) => x.marka)).toEqual(["Alize"]);

    const esnafModel = await buildVitrinRenderModel({
      store: {
        ...temelStore,
        created_at: eskiTarih,
        trial_started_at: eskiTarih,
        premium_expires_at: new Date(Date.now() + 10 * 86_400_000).toISOString(),
        plan_tier: "esnaf_vitrin",
      } as never,
      articles: [],
      visibleProducts: visibleProducts as never,
      categories: [],
      ownerTemplatePreview: false,
      pasifKartvizit: false,
    });
    expect(esnafModel.profileViewProps.markaRafi.map((x: { marka: string }) => x.marka)).toEqual(["Alize"]);
  });
});

describe("Paket 2B: misafir AI tek anahtarı (NEXT_PUBLIC_MISAFIR_AI_AKTIF)", () => {
  it("yalnız NEXT_PUBLIC_MISAFIR_AI_AKTIF=1 misafir kapısını açar; VIXREX_MISAFIR_AI_AKTIF tek başına açmaz", async () => {
    expect(misafirYapayZekaAktifMi()).toBe(false);

    adminKur({ storeUserId: null });
    m.cookieGet.mockReturnValue({ value: "owner-cookie" });
    m.owner.mockReturnValue({ storeId: "store-1", slug: "deneme-vitrin", sessionToken: "tok" });

    vi.stubEnv("VIXREX_MISAFIR_AI_AKTIF", "1");
    expect(misafirYapayZekaAktifMi()).toBe(false);
    expect((await faturaOkuPost(faturaIstegiKur())).status).toBe(401);
    expect((await ownerAsistanPost(asistanIstegiKur())).status).toBe(401);

    vi.stubEnv("NEXT_PUBLIC_MISAFIR_AI_AKTIF", "1");
    expect(misafirYapayZekaAktifMi()).toBe(true);
    expect((await faturaOkuPost(faturaIstegiKur())).status).toBe(202);
    expect((await ownerAsistanPost(asistanIstegiKur())).status).toBe(200);

    vi.stubEnv("NEXT_PUBLIC_MISAFIR_AI_AKTIF", "0");
    expect(misafirYapayZekaAktifMi()).toBe(false);
    const kapaliFatura = await faturaOkuPost(faturaIstegiKur());
    expect(kapaliFatura.status).toBe(401);
    expect((await kapaliFatura.json()).kod).toBe("KALICI_HESAP_GEREKLI");
  });
});

describe("Paket 2B: ilk fatura satır tavanı ve SQL-JSON kapasite senkronu", () => {
  it("tanışma (150 satır) mağazada 240 satırı tam 150 satıra keser ve 90 satır uyarısı verir; GEMINI_FATURA_SATIR_TAVANI_AKTIF=0 ile kapanır", () => {
    const satirlar = Array.from({ length: 240 }, (_, i) => ({ ad: `Ürün ${i + 1}` }));

    const kirpilmis = faturaSatirlariniTavanaKirp(satirlar, 150);
    expect(kirpilmis.satirlar).toHaveLength(150);
    expect(kirpilmis.okunanSatirSayisi).toBe(240);
    expect(kirpilmis.kirpilanSatirSayisi).toBe(90);
    expect(kirpilmis.uyariMetni).toContain("150");
    expect(kirpilmis.uyariMetni).toContain("90");

    vi.stubEnv("GEMINI_FATURA_SATIR_TAVANI_AKTIF", "0");
    const tam = faturaSatirlariniTavanaKirp(satirlar, 150);
    expect(tam.satirlar).toHaveLength(240);
    expect(tam.kirpilanSatirSayisi).toBe(0);
    expect(tam.uyariMetni).toBeNull();
  });

  it("SQL migration tanışma tavanı shared/fiyatlandirma.json katmanlar.tanisma.kotalar.aktifUrun ile birebir eşleşir", async () => {
    const sqlModul = (await import(
      "../../supabase/migrations/20261225200000_tanisma_150_gorunur_urun_kapasitesi.sql?raw" as string
    )) as { default: string };
    const eslesme = /when\s+'tanisma'\s+then\s+(\d+)/i.exec(sqlModul.default);
    expect(eslesme).not.toBeNull();
    const sqlTanismaTavan = Number(eslesme![1]);
    expect(sqlTanismaTavan).toBe(150);
    expect(sqlTanismaTavan).toBe(fiyatlandirma.katmanlar.tanisma.kotalar.aktifUrun);
  });

  it("satır tavanı nedeniyle kirpılmış faturada belgeUyarisi olsa bile önceki işlem sağlıklı sayılır", () => {
    const taban: KayitliIslem = {
      islemKimligi: "job-kirpildi",
      durum: "completed",
      tedarikci: "",
      tedarikciVergiNo: "",
      tedarikciAdres: "",
      tedarikciSite: "https://ornek.com",
      belgeAdedi: 2,
      belgeToplami: 200,
      belgeUyarisi: "Faturanızda 240 ürün satırı okundu; paketinizin kalan 150 satır hakkı kapsamında ilk 150 ürün işlendi. Kalan 90 satır için paket yükseltebilir veya ek fatura paketi alabilirsiniz.",
      belge: {
        belgeTuru: "fatura",
        belgeNo: "",
        belgeTarihi: null,
        malBedeli: 200,
        kdvTutari: 0,
        indirimTutari: null,
        odenecekToplam: 200,
      },
      satirlar: [
        {
          satirId: "s1",
          gorsel: "https://ornek.com/a.webp",
          hamSatir: "Urun 1",
          model: "M1",
          ad: "Urun 1",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "Marka",
          adet: 1,
          birim: "adet",
          alisBirimFiyat: 100,
          satirToplam: 100,
          guven: 1,
          katalog: { kaynak: "https://ornek.com/1", gorseller: ["https://ornek.com/a.webp"] } as never,
          sonuc: "kanitli",
          sahipDurumu: null,
          urunId: null,
          birlestirmeAdayi: null,
        },
        {
          satirId: "s2",
          gorsel: "https://ornek.com/b.webp",
          hamSatir: "Urun 2",
          model: "M2",
          ad: "Urun 2",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "Marka",
          adet: 1,
          birim: "adet",
          alisBirimFiyat: 100,
          satirToplam: 100,
          guven: 1,
          katalog: { kaynak: "https://ornek.com/2", gorseller: ["https://ornek.com/b.webp"] } as never,
          sonuc: "kanitli",
          sahipDurumu: null,
          urunId: null,
          birlestirmeAdayi: null,
        },
      ],
      aramaDurumu: { kirpilanSatirSayisi: 90, sinirDoldu: false } as never,
    };

    expect(oncekiIslemSaglikliMi(taban)).toBe(true);
  });
});

describe("Paket 2B: istemci Bearer gönderimi ve 401 KALICI_HESAP_GEREKLI yönlendirmeleri", () => {
  it("sahipFetch kalıcı oturumda Bearer ekler ve 401 KALICI_HESAP_GEREKLI cevabında yenileme denemez", async () => {
    m.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: "kalici-jwt-1",
          user: { id: "user-a", is_anonymous: false },
        },
      },
    });
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({ kod: "KALICI_HESAP_GEREKLI", hata: "Giriş gerekli" }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const yanit = await sahipFetch("/api/fatura-oku", { method: "POST" });
    expect(yanit.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const ilkHeaders = new Headers(
      (fetchMock.mock.calls[0] as unknown as [RequestInfo | URL, RequestInit | undefined])[1]?.headers,
    );
    expect(ilkHeaders.get("Authorization")).toBe("Bearer kalici-jwt-1");
    expect(m.sahipOturumuAc).not.toHaveBeenCalled();
  });

  it("useOwnerActions /api/owner-assistant-nlu 401 KALICI_HESAP_GEREKLI cevabında Türkçe yönlendirme mesajı yazar", async () => {
    m.hookStub = true;
    m.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: "kalici-jwt-2",
          user: { id: "user-a", is_anonymous: false },
        },
      },
    });
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          tamam: false,
          kod: "KALICI_HESAP_GEREKLI",
          hata: "Akıllı toplu asistan için vitrinini Google hesabına bağlamalısın.",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const mesajlar: string[] = [];
    const actions = useOwnerActions({
      slug: "deneme-vitrin",
      isPublished: true,
      seciliAlan: null,
      giris: "Sabah 9 akşam 7 açığız",
      yerelTaslak: { province_name: "İstanbul" },
      mesajEkle: (_kimden, metin) => {
        mesajlar.push(metin);
      },
      setAlan: vi.fn(),
      setGiris: vi.fn(),
      alanaGecVeyaBitir: vi.fn(),
      alanAtlandi: vi.fn(),
    });

    await actions.gonder();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const callInit = (fetchMock.mock.calls[0] as unknown as [RequestInfo | URL, RequestInit | undefined])[1];
    expect(new Headers(callInit?.headers).get("Authorization")).toBe("Bearer kalici-jwt-2");
    expect(mesajlar).toContain(
      "Akıllı toplu asistan için vitrinini Google hesabına bağlamalısın. Üstteki Hesaba Kaydet düğmesini kullanabilir veya vitrin alanlarını tek tek ücretsiz düzenleyebilirsin.",
    );
  });

  it("guvenliDonusYolu /app/urunler?fatura=1 hedefine izin verir, harici yönlendirmeyi /app olarak engeller", () => {
    expect(guvenliDonusYolu("/app/urunler?fatura=1")).toBe("/app/urunler?fatura=1");
    expect(guvenliDonusYolu("https://evil.example/phish")).toBe("/app");
    expect(guvenliDonusYolu("//evil.example/phish")).toBe("/app");
  });
});

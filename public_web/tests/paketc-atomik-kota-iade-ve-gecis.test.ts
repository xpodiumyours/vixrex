import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  cookieGet: vi.fn(),
  admin: vi.fn(),
  adminRpc: vi.fn(),
  adminAuthGetUser: vi.fn(),
  verifyOwner: vi.fn(),
  renewBearer: vi.fn(),
  renewGuest: vi.fn(),
  sessionActive: vi.fn(async () => true),
  sahipYetkisi: vi.fn(),
  sahipDogrula: vi.fn(),
  faturayiArkaPlanaGonder: vi.fn(),
  blogKonulariUret: vi.fn(),
  blogTaslagiUret: vi.fn(),
  tazelemeGerektirenler: vi.fn(),
  blogSeoAnalizi: vi.fn(),
  blogYayinEngelleri: vi.fn(),
  blogSlugUret: vi.fn(),
  intake: vi.fn(),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  publishInvoiceProduct: vi.fn(),
  vitrinPrizCalistir: vi.fn(),
  verifyStoreEditToken: vi.fn(),
  clientIp: vi.fn(() => "203.0.113.7"),
  fingerprint: vi.fn(() => "fp-test"),
  faturaPrizAnahtari: vi.fn(() => "test-anahtar"),
  revalidatePath: vi.fn(),
  kesfetOnbelleginiYenile: vi.fn(),
  vitrinOnbelleginiYenile: vi.fn(),
  tuketicideGorunenler: vi.fn(async () => null),
  broadcast: vi.fn(),
  validateField: vi.fn(() => ({ ok: false })),
  triggerYayinOtomasyonu: vi.fn(async () => ({})),
  faturaTaslakHazirla: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: m.cookieGet })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: m.revalidatePath,
  revalidateTag: vi.fn(),
  unstable_cache: (yukleyici: () => unknown) => yukleyici,
}));

vi.mock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: m.admin }));

vi.mock("@/lib/ownerSession", async (original) => ({
  ...(await original<typeof import("@/lib/ownerSession")>()),
  verifyOwnerSession: m.verifyOwner,
}));

vi.mock("@/lib/guestDeviceSession", () => ({
  renewOwnerSessionFromGuestDevice: m.renewGuest,
  renewOwnerSessionFromBearer: m.renewBearer,
  setOwnerSessionCookie: vi.fn(),
  setGuestDeviceCookie: vi.fn(),
}));

vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: m.sessionActive,
}));

vi.mock("@/lib/faturaYetki", () => ({
  sahipYetkisi: m.sahipYetkisi,
  oturumCereziniEkle: (yanit: unknown) => yanit,
}));

vi.mock("@/lib/rentDemoSecurity", () => ({
  getClientIp: m.clientIp,
  fingerprintClient: m.fingerprint,
}));

vi.mock("@/lib/faturaPriz", () => ({
  faturaPrizAnahtari: m.faturaPrizAnahtari,
}));

vi.mock("@/lib/faturaOtomatikTaslakKaydi", () => ({
  faturaTaslakYanitiniHazirla: m.faturaTaslakHazirla,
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

vi.mock("@/lib/ownerGuard", () => ({ sahipDogrula: m.sahipDogrula }));

vi.mock("@/lib/blogAsistan", () => ({
  blogKonulariUret: m.blogKonulariUret,
  blogTaslagiUret: m.blogTaslagiUret,
  tazelemeGerektirenler: m.tazelemeGerektirenler,
}));

vi.mock("@/lib/blogSeo", () => ({
  blogSeoAnalizi: m.blogSeoAnalizi,
  blogYayinEngelleri: m.blogYayinEngelleri,
}));

vi.mock("@/lib/blogSlug", () => ({ blogSlugUret: m.blogSlugUret }));

vi.mock("@/lib/productIntake", async (original) => ({
  ...(await original<typeof import("@/lib/productIntake")>()),
  urunGirdisiniHazirla: m.intake,
}));

vi.mock("@/lib/productCoreServer", () => ({
  createRichCoreProduct: m.createProduct,
  updateRichCoreProduct: m.updateProduct,
  publishInvoiceProduct: m.publishInvoiceProduct,
}));

vi.mock("@/lib/esnafYayinOtomasyonu", () => ({
  triggerEsnafKurumsalYayinOtomasyonu: m.triggerYayinOtomasyonu,
}));

vi.mock("@/lib/instagramServer", () => ({
  verifyStoreEditToken: m.verifyStoreEditToken,
}));

vi.mock("@/lib/vitrinSeoPriz", () => ({
  vitrinGoogleSeoPriziniCalistir: m.vitrinPrizCalistir,
  vitrinYayinSonrasiSeoVeMerchantTetikle: vi.fn(async () => null),
}));

vi.mock("@/lib/explore", () => ({ kesfetOnbelleginiYenile: m.kesfetOnbelleginiYenile }));

vi.mock("@/lib/vitrinYayinDogrula", () => ({
  vitrinOnbelleginiYenile: m.vitrinOnbelleginiYenile,
  tuketicideGorunenler: m.tuketicideGorunenler,
}));

vi.mock("@/lib/workingDraftBroadcast", () => ({
  broadcastTaslakGuncellendi: m.broadcast,
}));

vi.mock("@/lib/vitrinFieldValidation", () => ({
  validateField: m.validateField,
}));

vi.mock("@/lib/googleMerchantLocalInventory", () => ({
  hasGoogleMerchantCredentialsFromEnv: () => false,
  syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
}));

import { POST as faturaOkuPost } from "@/app/api/fatura-oku/route";
import { GET as makaleGet, POST as makalePost } from "@/app/api/articles/assistant/route";
import { POST as seoYenilePost } from "@/app/api/owner-seo-refresh/route";
import { PATCH as urunGuncellePatch, POST as urunEklePost } from "@/app/api/products/route";
import { POST as urunTopluPost } from "@/app/api/products/batch/route";
import { POST as faturaYayinlaPost } from "@/app/api/fatura-yayinla/route";
import { POST as odemeLinkiPost } from "@/app/api/paytr/create-link/route";
import { GET as planKullanimiGet } from "@/app/api/owner-plan-usage/route";

const GUN_MS = 24 * 60 * 60 * 1000;
const MAGAZA_ID = "11111111-1111-4111-8111-111111111111";
const KULLANICI_ID = "22222222-2222-4222-8222-222222222222";
const BASKA_KULLANICI_ID = "33333333-3333-4333-8333-333333333333";

interface ZincirSonucu {
  data?: unknown;
  error?: unknown;
  count?: number | null;
}

function zincir(sonuc: ZincirSonucu | (() => ZincirSonucu)) {
  const al = () => (typeof sonuc === "function" ? sonuc() : sonuc);
  const z: Record<string, unknown> = {};
  z.select = vi.fn(() => z);
  z.eq = vi.fn(() => z);
  z.neq = vi.fn(() => z);
  z.gte = vi.fn(() => z);
  z.in = vi.fn(() => z);
  z.order = vi.fn(() => z);
  z.limit = vi.fn(() => z);
  z.not = vi.fn(() => z);
  z.maybeSingle = vi.fn(async () => al());
  z.single = vi.fn(async () => al());
  z.then = (ok: (v: unknown) => unknown) => Promise.resolve(al()).then(ok);
  return z;
}

function png(): File {
  return new File(
    [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13])],
    "fatura.png",
    { type: "image/png" },
  );
}

function faturaIstegi(): NextRequest {
  const form = new FormData();
  form.set("slug", "deneme-vitrin");
  form.append("dosya", png());
  return new NextRequest("http://localhost/api/fatura-oku", { method: "POST", body: form });
}

function magazaSatiri(ek: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "store-1",
    slug: "deneme-vitrin",
    edit_token: "tok-1",
    name: "Deneme Butik",
    is_published: false,
    is_demo: false,
    created_at: new Date(Date.now() - 3 * GUN_MS).toISOString(),
    trial_started_at: new Date(Date.now() - 3 * GUN_MS).toISOString(),
    premium_expires_at: null,
    plan_tier: null,
    billing_cycle: "aylik",
    extra_invoice_credits: 0,
    extra_invoice_line_credits: 0,
    ...ek,
  };
}

function faturaAdmin(opts: {
  magaza: Record<string, unknown>;
  isler?: Array<Record<string, unknown>>;
  satirSayisi?: number;
  rpc?: (ad: string, args: Record<string, unknown>) => unknown;
}) {
  const guncellemeler: Array<{ id: string; deger: Record<string, unknown> }> = [];
  const rpc = vi.fn(async (ad: string, args: Record<string, unknown>) => {
    if (opts.rpc) return opts.rpc(ad, args);
    return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
  });
  const from = vi.fn((tablo: string) => {
    if (tablo === "stores") return zincir({ data: opts.magaza, error: null });
    if (tablo === "invoice_jobs") {
      const z: Record<string, unknown> = {};
      z.select = vi.fn(() => z);
      z.eq = vi.fn(() => z);
      z.gte = vi.fn(() => z);
      z.order = vi.fn(() => z);
      z.update = vi.fn((deger: Record<string, unknown>) => ({
        eq: vi.fn(async (_kolon: string, id: string) => {
          guncellemeler.push({ id, deger });
          return { error: null };
        }),
      }));
      z.then = (ok: (v: unknown) => unknown) =>
        Promise.resolve({
          data: opts.isler ?? null,
          count: (opts.isler ?? []).length,
          error: null,
        }).then(ok);
      return z;
    }
    if (tablo === "invoice_job_lines") {
      const z: Record<string, unknown> = {};
      z.select = vi.fn(() => z);
      z.in = vi.fn(() => z);
      z.then = (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: null, count: opts.satirSayisi ?? 0, error: null }).then(ok);
      return z;
    }
    throw new Error(`beklenmeyen tablo: ${tablo}`);
  });
  m.admin.mockReturnValue({ from, rpc });
  return { from, rpc, guncellemeler };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.cookieGet.mockReturnValue(undefined);
  m.verifyOwner.mockReturnValue(null);
  m.renewGuest.mockResolvedValue(null);
  m.renewBearer.mockResolvedValue(null);
  m.sessionActive.mockResolvedValue(true);
  m.sahipYetkisi.mockResolvedValue({
    tamam: true,
    slug: "deneme-vitrin",
    yeniOturumCerez: undefined,
  });
  m.sahipDogrula.mockResolvedValue({ ok: true, storeId: "store-1" });
  m.tazelemeGerektirenler.mockReturnValue([]);
  m.faturaPrizAnahtari.mockReturnValue("test-anahtar");
  m.blogSeoAnalizi.mockReturnValue({ score: 90, recommendations: [] });
  m.blogYayinEngelleri.mockReturnValue([]);
  m.blogSlugUret.mockReturnValue("baslik");
  m.adminRpc.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("fatura-oku: AI hatasında hak ve ek kontör iadesi", () => {
  it("arka plan gönderimi patlarsa tüketilen günlük ve 30 günlük sayaçlar refund_assistant_request ile iade edilir", async () => {
    m.faturayiArkaPlanaGonder.mockRejectedValue(new Error("OKUYUCU_CEVAP_VERMEDI"));
    const { rpc } = faturaAdmin({
      magaza: magazaSatiri({
        premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
      }),
      isler: [{ id: "islem-1", extra_lines_charged: 0 }],
      satirSayisi: 0,
    });

    const cevap = await faturaOkuPost(faturaIstegi());

    expect(cevap.status).toBe(503);
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "fatura_oku_premium_gunluk:store-1",
      p_key: "",
      p_window_seconds: 86_400,
    });
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "fatura_oku_premium_30gun:store-1",
      p_key: "",
      p_window_seconds: 2_592_000,
    });
  });

  it("ek fatura adedi düşüldükten sonra AI hatası olursa ek kontör refund_store_extra_invoice_credit ile geri verilir", async () => {
    m.faturayiArkaPlanaGonder.mockRejectedValue(new Error("OKUYUCU_CEVAP_VERMEDI"));
    const { rpc } = faturaAdmin({
      magaza: magazaSatiri({
        premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
        extra_invoice_credits: 1,
      }),
      isler: [{ id: "islem-1", extra_lines_charged: 0 }],
      satirSayisi: 0,
      rpc: (ad, args) => {
        if (ad === "consume_assistant_request" && args.p_window_seconds === 2_592_000) {
          return { data: [{ allowed: false, retry_after_seconds: 60 }], error: null };
        }
        if (ad === "consume_store_extra_invoice_credit") {
          return { data: [{ extra_invoice_credits: 0, extra_invoice_line_credits: 0 }], error: null };
        }
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      },
    });

    const cevap = await faturaOkuPost(faturaIstegi());

    expect(cevap.status).toBe(503);
    expect(rpc).toHaveBeenCalledWith("refund_store_extra_invoice_credit", {
      p_store_id: "store-1",
      p_adet: 1,
      p_satir: 0,
    });
  });

  it("ek satır kredisi düşülüp işe yazıldıktan sonra AI hatası olursa satır kredisi ve iş mahsubu birlikte geri alınır", async () => {
    m.faturayiArkaPlanaGonder.mockRejectedValue(new Error("OKUYUCU_CEVAP_VERMEDI"));
    const { rpc, guncellemeler } = faturaAdmin({
      magaza: magazaSatiri({
        premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
        extra_invoice_line_credits: 175,
      }),
      isler: [{ id: "islem-1", extra_lines_charged: 0 }],
      satirSayisi: 130,
      rpc: (ad) => {
        if (ad === "consume_store_extra_invoice_credit") {
          return { data: [{ extra_invoice_credits: 0, extra_invoice_line_credits: 165 }], error: null };
        }
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      },
    });

    const cevap = await faturaOkuPost(faturaIstegi());

    expect(cevap.status).toBe(503);
    expect(rpc).toHaveBeenCalledWith("refund_store_extra_invoice_credit", {
      p_store_id: "store-1",
      p_adet: 0,
      p_satir: 10,
    });
    expect(guncellemeler.map((kayit) => kayit.deger.extra_lines_charged)).toEqual([10, 0]);
  });

  it("consume_store_extra_invoice_credit INSUFFICIENT_EXTRA_CREDITS fırlatırsa temiz 429 döner", async () => {
    const { rpc } = faturaAdmin({
      magaza: magazaSatiri({
        premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
        extra_invoice_credits: 1,
      }),
      isler: [{ id: "islem-1", extra_lines_charged: 0 }],
      satirSayisi: 0,
      rpc: (ad, args) => {
        if (ad === "consume_assistant_request" && args.p_window_seconds === 2_592_000) {
          return { data: [{ allowed: false, retry_after_seconds: 60 }], error: null };
        }
        if (ad === "consume_store_extra_invoice_credit") {
          return {
            data: null,
            error: { message: "INSUFFICIENT_EXTRA_CREDITS", code: "P0001" },
          };
        }
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      },
    });

    const cevap = await faturaOkuPost(faturaIstegi());
    const govde = (await cevap.json()) as { kod?: string };

    expect(cevap.status).toBe(429);
    expect(govde.kod).toBe("INSUFFICIENT_EXTRA_CREDITS");
    expect(rpc).not.toHaveBeenCalledWith("refund_store_extra_invoice_credit", expect.anything());
  });

  it("ek satır kredisi düşüldükten sonra günlük kota 429 dönerse satır kredisi ve iş mahsubu iade edilir", async () => {
    const { rpc, guncellemeler } = faturaAdmin({
      magaza: magazaSatiri({
        premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
        extra_invoice_line_credits: 175,
      }),
      isler: [{ id: "islem-1", extra_lines_charged: 0 }],
      satirSayisi: 130,
      rpc: (ad, args) => {
        if (ad === "consume_store_extra_invoice_credit") {
          return { data: [{ extra_invoice_credits: 0, extra_invoice_line_credits: 165 }], error: null };
        }
        if (ad === "consume_assistant_request" && args.p_window_seconds === 86_400) {
          return { data: [{ allowed: false, retry_after_seconds: 60 }], error: null };
        }
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      },
    });

    const cevap = await faturaOkuPost(faturaIstegi());

    expect(cevap.status).toBe(429);
    expect(rpc).toHaveBeenCalledWith("refund_store_extra_invoice_credit", {
      p_store_id: "store-1",
      p_adet: 0,
      p_satir: 10,
    });
    expect(guncellemeler.map((kayit) => kayit.deger.extra_lines_charged)).toEqual([10, 0]);
  });

  it("ek satır kredisi düşüldükten sonra fatura prizi anahtarı yoksa 503 döner ve tüm tüketimler iade edilir", async () => {
    m.faturaPrizAnahtari.mockReturnValue("");
    const { rpc, guncellemeler } = faturaAdmin({
      magaza: magazaSatiri({
        premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
        extra_invoice_line_credits: 175,
      }),
      isler: [{ id: "islem-1", extra_lines_charged: 0 }],
      satirSayisi: 130,
      rpc: (ad) => {
        if (ad === "consume_store_extra_invoice_credit") {
          return { data: [{ extra_invoice_credits: 0, extra_invoice_line_credits: 165 }], error: null };
        }
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      },
    });

    const cevap = await faturaOkuPost(faturaIstegi());

    expect(cevap.status).toBe(503);
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "fatura_oku_premium_gunluk:store-1",
      p_key: "",
      p_window_seconds: 86_400,
    });
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "fatura_oku_premium_30gun:store-1",
      p_key: "",
      p_window_seconds: 2_592_000,
    });
    expect(rpc).toHaveBeenCalledWith("refund_store_extra_invoice_credit", {
      p_store_id: "store-1",
      p_adet: 0,
      p_satir: 10,
    });
    expect(guncellemeler.map((kayit) => kayit.deger.extra_lines_charged)).toEqual([10, 0]);
  });
});

describe("products ve fatura-yayinla: PRODUCT_CAPACITY_EXCEEDED yarışı", () => {
  function urunAdmin(productsSonucu: ZincirSonucu = { data: null, count: 0, error: null }) {
    const admin = {
      from: vi.fn((tablo: string) => {
        if (tablo === "stores") return zincir({ data: magazaSatiri(), error: null });
        if (tablo === "products") return zincir(productsSonucu);
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      }),
    };
    m.admin.mockReturnValue(admin);
    return admin;
  }

  it("POST /api/products DB trigger kapasite hatasını 500 yerine 429 PRODUCT_CAPACITY_EXCEEDED döndürür", async () => {
    m.renewBearer.mockResolvedValue({
      session: { storeId: "store-1", slug: "deneme-vitrin", sessionToken: "tok" },
      yeniCerez: undefined,
    });
    m.intake.mockResolvedValue({
      durum: "hazir",
      girdi: {
        name: "Yeni Ürün",
        description: "",
        priceText: "199 TL",
        priceAmount: 199,
        imageUrls: [],
        categoryId: "",
        brand: null,
        barcode: null,
        stockQuantity: 1,
        stockStatus: "Mevcut",
        metadata: {},
        variants: [],
      },
    });
    m.createProduct.mockRejectedValue(new Error("PRODUCT_CAPACITY_EXCEEDED"));
    urunAdmin();

    const cevap = await urunEklePost(
      new NextRequest("http://localhost/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "deneme-vitrin", name: "Yeni Ürün" }),
      }),
    );
    const govde = (await cevap.json()) as { kod?: string };

    expect(cevap.status).toBe(429);
    expect(govde.kod).toBe("PRODUCT_CAPACITY_EXCEEDED");
  });

  it("POST /api/fatura-yayinla publish kapasite hatasını 429 PRODUCT_CAPACITY_EXCEEDED döndürür", async () => {
    m.verifyStoreEditToken.mockResolvedValue({ id: "store-1" });
    m.publishInvoiceProduct.mockRejectedValue(new Error("PRODUCT_CAPACITY_EXCEEDED"));
    m.admin.mockReturnValue({
      from: vi.fn((tablo: string) => {
        if (tablo === "stores") {
          return zincir({
            data: magazaSatiri({
              premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
              plan_tier: "esnaf_vitrin",
            }),
            error: null,
          });
        }
        if (tablo === "products") {
          return zincir({
            data: { id: "urun-1", source_type: "invoice", is_visible: false },
            count: 0,
            error: null,
          });
        }
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      }),
    });

    const cevap = await faturaYayinlaPost(
      new NextRequest("http://localhost/api/fatura-yayinla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "deneme-vitrin",
          productIds: ["urun-1"],
          editToken: "tok-1",
        }),
      }),
    );
    const govde = (await cevap.json()) as { kod?: string };

    expect(cevap.status).toBe(429);
    expect(govde.kod).toBe("PRODUCT_CAPACITY_EXCEEDED");
  });

  it("PATCH /api/products DB trigger kapasite hatasını 500 yerine 429 PRODUCT_CAPACITY_EXCEEDED döndürür", async () => {
    m.renewBearer.mockResolvedValue({
      session: { storeId: "store-1", slug: "deneme-vitrin", sessionToken: "tok" },
      yeniCerez: undefined,
    });
    m.updateProduct.mockRejectedValue(new Error("PRODUCT_CAPACITY_EXCEEDED"));
    urunAdmin({
      data: {
        id: "urun-1",
        slug: "urun-1",
        name: "Ürün",
        description: "",
        price_text: "100 TL",
        price_amount: 100,
        category_id: "",
        metadata: {},
        variants: [],
        brand: "Marka",
        barcode: null,
        external_product_id: null,
        stock_quantity: 1,
        stock_status: "Mevcut",
        image_urls: [],
        old_price_amount: null,
        badge_tag: null,
        fulfillment_region: null,
        source_type: "manual",
        is_visible: true,
        fatura_kanit: null,
      },
      count: 0,
      error: null,
    });

    const cevap = await urunGuncellePatch(
      new NextRequest("http://localhost/api/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", authorization: "Bearer user-jwt" },
        body: JSON.stringify({ slug: "deneme-vitrin", productId: "urun-1" }),
      }),
    );
    const govde = (await cevap.json()) as { kod?: string };

    expect(cevap.status).toBe(429);
    expect(govde.kod).toBe("PRODUCT_CAPACITY_EXCEEDED");
  });

  it("POST /api/products/batch DB trigger kapasite hatasında 429 PRODUCT_CAPACITY_EXCEEDED döndürür", async () => {
    m.verifyStoreEditToken.mockResolvedValue({ id: "store-1" });
    m.intake.mockResolvedValue({
      durum: "hazir",
      girdi: {
        name: "Yeni Ürün",
        description: "",
        priceText: "199 TL",
        priceAmount: 199,
        imageUrls: [],
        categoryId: "",
        brand: null,
        barcode: null,
        stockQuantity: 1,
        stockStatus: "Mevcut",
        metadata: {},
        variants: [],
      },
    });
    m.createProduct.mockRejectedValue(new Error("PRODUCT_CAPACITY_EXCEEDED"));
    urunAdmin();

    const cevap = await urunTopluPost(
      new NextRequest("http://localhost/api/products/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "deneme-vitrin",
          editToken: "tok-1",
          products: [{ name: "Yeni Ürün" }],
        }),
      }),
    );
    const govde = (await cevap.json()) as { kod?: string };

    expect(cevap.status).toBe(429);
    expect(govde.kod).toBe("PRODUCT_CAPACITY_EXCEEDED");
  });
});

describe("articles/assistant: aylık tavan ve AI hatasında iade", () => {
  function makaleAdmin(opts: {
    paket: Record<string, unknown>;
    rpc?: (ad: string, args: Record<string, unknown>) => unknown;
  }) {
    const rpc = vi.fn(async (ad: string, args: Record<string, unknown>) => {
      if (opts.rpc) return opts.rpc(ad, args);
      return { data: [{ allowed: true }], error: null };
    });
    m.admin.mockReturnValue({
      rpc,
      from: (tablo: string) => {
        if (tablo === "stores") {
          return zincir({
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
          });
        }
        if (tablo === "store_articles") return zincir({ data: [], error: null });
        if (tablo === "products") return zincir({ data: [], error: null });
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      },
    });
    return rpc;
  }

  function konuIstegi() {
    return new NextRequest("http://localhost/api/articles/assistant?slug=dukkan");
  }

  function taslakIstegi() {
    return new NextRequest("http://localhost/api/articles/assistant", {
      method: "POST",
      body: JSON.stringify({ slug: "dukkan", konu: "test" }),
      headers: { "content-type": "application/json" },
    });
  }

  it("GET konu önerisi 30 günlük tavanı blogYazisi * 5 ile uygular", async () => {
    const rpc = makaleAdmin({
      paket: { premium_expires_at: "2099-01-01T00:00:00.000Z", plan_tier: "esnaf_vitrin" },
      rpc: (ad, args) => {
        if (args.p_client_key === "articles_assistant_get:30d:dukkan") {
          return { data: [{ allowed: false }], error: null };
        }
        return { data: [{ allowed: true }], error: null };
      },
    });

    const cevap = await makaleGet(konuIstegi());

    expect(cevap.status).toBe(429);
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", {
      p_client_key: "articles_assistant_get:30d:dukkan",
      p_max_requests: 10,
      p_window_seconds: 2_592_000,
    });
  });

  it("GET konu üretimi boş dönerse tüketilen günlük ve 30 günlük sayaçlar iade edilir", async () => {
    m.blogKonulariUret.mockRejectedValue(new Error("AI_DOWN"));
    const rpc = makaleAdmin({
      paket: { premium_expires_at: "2099-01-01T00:00:00.000Z", plan_tier: "esnaf_vitrin" },
    });

    const cevap = await makaleGet(konuIstegi());

    expect(cevap.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "articles_assistant_get:1d:dukkan",
      p_key: "",
      p_window_seconds: 86_400,
    });
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "articles_assistant_get:30d:dukkan",
      p_key: "",
      p_window_seconds: 2_592_000,
    });
  });

  it("POST taslak üretimi başarısız olursa 503 döner ve iki sayaç da iade edilir", async () => {
    m.blogTaslagiUret.mockResolvedValue(null);
    const rpc = makaleAdmin({
      paket: { premium_expires_at: "2099-01-01T00:00:00.000Z", plan_tier: "esnaf_vitrin" },
    });

    const cevap = await makalePost(taslakIstegi());

    expect(cevap.status).toBe(503);
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "articles_assistant_post:1d:dukkan",
      p_key: "",
      p_window_seconds: 86_400,
    });
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "articles_assistant_post:30d:dukkan",
      p_key: "",
      p_window_seconds: 2_592_000,
    });
  });

  it("GET 30 günlük tavan 429 dönerse düşülen 1d sayacı refund_assistant_request ile iade edilir", async () => {
    const rpc = makaleAdmin({
      paket: { premium_expires_at: "2099-01-01T00:00:00.000Z", plan_tier: "esnaf_vitrin" },
      rpc: (ad, args) => {
        if (args.p_client_key === "articles_assistant_get:30d:dukkan") {
          return { data: [{ allowed: false }], error: null };
        }
        return { data: [{ allowed: true }], error: null };
      },
    });

    const cevap = await makaleGet(konuIstegi());

    expect(cevap.status).toBe(429);
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "articles_assistant_get:1d:dukkan",
      p_key: "",
      p_window_seconds: 86_400,
    });
  });

  it("POST 30 günlük tavan 429 dönerse düşülen 1d sayacı refund_assistant_request ile iade edilir", async () => {
    const rpc = makaleAdmin({
      paket: { premium_expires_at: "2099-01-01T00:00:00.000Z", plan_tier: "esnaf_vitrin" },
      rpc: (ad, args) => {
        if (args.p_client_key === "articles_assistant_post:30d:dukkan") {
          return { data: [{ allowed: false }], error: null };
        }
        return { data: [{ allowed: true }], error: null };
      },
    });

    const cevap = await makalePost(taslakIstegi());

    expect(cevap.status).toBe(429);
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "articles_assistant_post:1d:dukkan",
      p_key: "",
      p_window_seconds: 86_400,
    });
  });
});

describe("owner-seo-refresh: AI hatasında kota iadesi", () => {
  it("vitrin SEO prizi hata verdiğinde 502 döner ve günlük/30 günlük sayaçlar iade edilir", async () => {
    m.cookieGet.mockReturnValue({ value: "token" });
    m.verifyOwner.mockReturnValue({
      storeId: "store-1",
      slug: "dukkan",
      sessionToken: "st",
    });
    m.vitrinPrizCalistir.mockRejectedValue(new Error("GEMINI_DOWN"));
    const rpc = vi.fn(async () => ({ data: [{ allowed: true }], error: null }));
    m.admin.mockReturnValue({
      rpc,
      from: (tablo: string) => {
        if (tablo === "stores") {
          return zincir({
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
              created_at: new Date(Date.now() - 40 * GUN_MS).toISOString(),
              trial_started_at: new Date(Date.now() - 40 * GUN_MS).toISOString(),
              premium_expires_at: "2099-01-01T00:00:00.000Z",
              plan_tier: "esnaf_vitrin",
            },
            error: null,
          });
        }
        if (tablo === "products") return zincir({ data: [{ id: "urun-1" }], error: null });
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      },
    });

    const cevap = await seoYenilePost(
      new NextRequest("http://localhost/api/owner-seo-refresh", {
        method: "POST",
        body: JSON.stringify({ slug: "dukkan" }),
        headers: { "content-type": "application/json" },
      }),
    );

    expect(cevap.status).toBe(502);
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "vitrin_seo_manuel_gunluk:store-1",
      p_key: "",
      p_window_seconds: 86_400,
    });
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "vitrin_seo_manuel_30gun:store-1",
      p_key: "",
      p_window_seconds: 2_592_000,
    });
  });

  it("30 günlük tavan 429 dönerse düşülen günlük sayaç refund_assistant_request ile iade edilir", async () => {
    m.cookieGet.mockReturnValue({ value: "token" });
    m.verifyOwner.mockReturnValue({
      storeId: "store-1",
      slug: "dukkan",
      sessionToken: "st",
    });
    const rpc = vi.fn(async (ad: string, args: Record<string, unknown>) => {
      if (args.p_client_key === "vitrin_seo_manuel_30gun:store-1") {
        return { data: [{ allowed: false }], error: null };
      }
      return { data: [{ allowed: true }], error: null };
    });
    m.admin.mockReturnValue({
      rpc,
      from: (tablo: string) => {
        if (tablo === "stores") {
          return zincir({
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
              created_at: new Date(Date.now() - 40 * GUN_MS).toISOString(),
              trial_started_at: new Date(Date.now() - 40 * GUN_MS).toISOString(),
              premium_expires_at: "2099-01-01T00:00:00.000Z",
              plan_tier: "esnaf_vitrin",
            },
            error: null,
          });
        }
        if (tablo === "products") return zincir({ data: [{ id: "urun-1" }], error: null });
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      },
    });

    const cevap = await seoYenilePost(
      new NextRequest("http://localhost/api/owner-seo-refresh", {
        method: "POST",
        body: JSON.stringify({ slug: "dukkan" }),
        headers: { "content-type": "application/json" },
      }),
    );

    expect(cevap.status).toBe(429);
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "vitrin_seo_manuel_gunluk:store-1",
      p_key: "",
      p_window_seconds: 86_400,
    });
  });
});

describe("paytr/create-link: bekleme süresinde ek fatura ve üst paket koruması", () => {
  const AKTIF_BELGELER = [
    { document_type: "privacy", version: "privacy-2026-12-11", content_hash: "h-privacy-2026" },
    { document_type: "terms", version: "terms-2026-12-11", content_hash: "h-terms-2026" },
  ];

  function odemeAdmin(magaza: Record<string, unknown>) {
    const admin = {
      auth: {
        getUser: m.adminAuthGetUser,
      },
      rpc: m.adminRpc,
      from: (tablo: string) => {
        if (tablo === "stores") return zincir({ data: magaza, error: null });
        if (tablo === "legal_documents") return zincir({ data: AKTIF_BELGELER, error: null });
        if (tablo === "audit_logs") return { insert: vi.fn(async () => ({ error: null })) };
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      },
    };
    m.admin.mockReturnValue(admin);
    return admin;
  }

  function odemeIstegi(planCode: string) {
    return new NextRequest("http://localhost:3000/api/paytr/create-link", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer user-jwt" },
      body: JSON.stringify({ slug: "aksakal-ticaret", planCode }),
    });
  }

  function yasalOnayliMagaza(ek: Record<string, unknown>): Record<string, unknown> {
    return {
      id: MAGAZA_ID,
      slug: "aksakal-ticaret",
      privacy_notice_acknowledged: true,
      privacy_notice_version: "privacy-2026-12-11",
      privacy_notice_hash: "h-privacy-2026",
      terms_accepted: true,
      terms_version: "terms-2026-12-11",
      terms_hash: "h-terms-2026",
      premium_expires_at: null,
      created_at: new Date(Date.now() - 60 * GUN_MS).toISOString(),
      trial_started_at: new Date(Date.now() - 60 * GUN_MS).toISOString(),
      plan_tier: null,
      ...ek,
    };
  }

  beforeEach(() => {
    m.adminAuthGetUser.mockResolvedValue({
      data: { user: { id: KULLANICI_ID, is_anonymous: false } },
      error: null,
    });
    vi.stubEnv("PAYTR_MERCHANT_ID", "123456");
    vi.stubEnv("PAYTR_MERCHANT_KEY", "a".repeat(32));
    vi.stubEnv("PAYTR_MERCHANT_SALT", "b".repeat(32));
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "s".repeat(32));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({ status: "success", link: "https://www.paytr.com/link/TEST123" }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );
  });

  it("3 günlük ek bekleme süresindeki mağaza ek fatura paketini alabilir", async () => {
    odemeAdmin(
      yasalOnayliMagaza({
        premium_expires_at: new Date(Date.now() - 2 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
        billing_cycle: "aylik",
      }),
    );

    const cevap = await odemeLinkiPost(odemeIstegi("ek_fatura_5"));

    expect(cevap.status).toBe(200);
    expect(m.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({
        p_store_id: MAGAZA_ID,
        p_amount_kurus: 59000,
        p_plan_code: "ek_fatura_5",
      }),
    );
  });

  it("200 günü kalan pro_magaza mağazası esnaf_vitrin paketine 422 HIGHER_PLAN_ACTIVE ile korunur", async () => {
    odemeAdmin(
      yasalOnayliMagaza({
        premium_expires_at: new Date(Date.now() + 200 * GUN_MS).toISOString(),
        plan_tier: "pro_magaza",
        billing_cycle: "yillik",
      }),
    );

    const cevap = await odemeLinkiPost(odemeIstegi("esnaf_vitrin_aylik"));
    const govde = (await cevap.json()) as { kod?: string };

    expect(cevap.status).toBe(422);
    expect(govde.kod).toBe("HIGHER_PLAN_ACTIVE");
    expect(m.adminRpc).not.toHaveBeenCalledWith("create_premium_order", expect.anything());
  });
});

describe("owner-plan-usage: Bearer + ?slug= çoklu mağaza seçimi", () => {
  function cokMagazaliAdmin(magazalar: Array<Record<string, unknown>>) {
    const storesZinciri = () => {
      const filtreler: Array<[string, unknown]> = [];
      const z: Record<string, unknown> = {};
      z.select = vi.fn(() => z);
      z.eq = vi.fn((kolon: string, deger: unknown) => {
        filtreler.push([kolon, deger]);
        return z;
      });
      z.order = vi.fn(() => z);
      z.limit = vi.fn(() => z);
      z.maybeSingle = vi.fn(async () => {
        const bulunan = magazalar.find((magaza) =>
          filtreler.every(([kolon, deger]) => magaza[kolon] === deger),
        );
        return { data: bulunan ?? null, error: null };
      });
      return z;
    };
    const admin = {
      auth: { getUser: m.adminAuthGetUser },
      from: (tablo: string) => {
        if (tablo === "stores") return storesZinciri();
        if (tablo === "invoice_jobs") return zincir({ data: [], error: null });
        if (tablo === "invoice_job_lines") return zincir({ data: null, count: 0, error: null });
        if (tablo === "products") return zincir({ data: null, count: 4, error: null });
        if (tablo === "store_articles") return zincir({ data: null, count: 0, error: null });
        if (tablo === "legal_documents") return zincir({ data: [], error: null });
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      },
    };
    m.admin.mockReturnValue(admin);
    return admin;
  }

  function planIstegi(slug?: string) {
    return new NextRequest(
      `http://localhost:3000/api/owner-plan-usage${slug ? `?slug=${encodeURIComponent(slug)}` : ""}`,
      { headers: { authorization: "Bearer user-jwt" } },
    );
  }

  function magaza(kullaniciId: string, slug: string, ek: Record<string, unknown> = {}) {
    return {
      id: `${slug}-id`,
      slug,
      user_id: kullaniciId,
      created_at: new Date(Date.now() - 10 * GUN_MS).toISOString(),
      trial_started_at: new Date(Date.now() - 10 * GUN_MS).toISOString(),
      premium_expires_at: "2099-01-01T00:00:00.000Z",
      billing_cycle: "aylik",
      plan_tier: "esnaf_vitrin",
      extra_invoice_credits: 0,
      extra_invoice_line_credits: 0,
      privacy_notice_acknowledged: false,
      privacy_notice_version: null,
      privacy_notice_hash: null,
      terms_accepted: false,
      terms_version: null,
      terms_hash: null,
      publication_consent_accepted: false,
      ...ek,
    };
  }

  beforeEach(() => {
    m.adminAuthGetUser.mockResolvedValue({
      data: { user: { id: KULLANICI_ID, is_anonymous: false } },
      error: null,
    });
  });

  it("?slug=ikinci-magaza verildiğinde ilk mağaza yerine o mağaza döner", async () => {
    cokMagazaliAdmin([
      magaza(KULLANICI_ID, "birinci-magaza"),
      magaza(KULLANICI_ID, "ikinci-magaza", { plan_tier: "buyuyen_magaza" }),
    ]);

    const cevap = await planKullanimiGet(planIstegi("ikinci-magaza"));
    const govde = (await cevap.json()) as { slug?: string; katman?: string };

    expect(cevap.status).toBe(200);
    expect(govde.slug).toBe("ikinci-magaza");
    expect(govde.katman).toBe("buyuyen_magaza");
  });

  it("?slug= verilmezse mevcut davranış korunur ve ilk mağaza döner", async () => {
    cokMagazaliAdmin([
      magaza(KULLANICI_ID, "birinci-magaza"),
      magaza(KULLANICI_ID, "ikinci-magaza"),
    ]);

    const cevap = await planKullanimiGet(planIstegi());
    const govde = (await cevap.json()) as { slug?: string };

    expect(cevap.status).toBe(200);
    expect(govde.slug).toBe("birinci-magaza");
  });

  it("başka kullanıcının slug'ı istenirse 404 döner", async () => {
    cokMagazaliAdmin([
      magaza(KULLANICI_ID, "birinci-magaza"),
      magaza(BASKA_KULLANICI_ID, "baska-magaza"),
    ]);

    const cevap = await planKullanimiGet(planIstegi("baska-magaza"));

    expect(cevap.status).toBe(404);
  });
});

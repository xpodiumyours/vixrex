import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  cookieGet: vi.fn(),
  owner: vi.fn(),
  sessionActive: vi.fn(async () => true),
  admin: vi.fn(),
  anonRpc: vi.fn(),
  recaptcha: vi.fn(),
  clientIp: vi.fn(() => "203.0.113.7"),
  fingerprint: vi.fn(() => "fp-test"),
  faturayiArkaPlanaGonder: vi.fn(),
  asistanCoz: vi.fn(),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  intake: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: m.cookieGet })),
}));
vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: m.owner,
}));
vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: m.sessionActive,
}));
vi.mock("@/lib/instagramServer", () => ({
  verifyStoreEditToken: vi.fn(),
}));
vi.mock("@/lib/guestDeviceSession", () => ({
  renewOwnerSessionFromGuestDevice: vi.fn(async () => null),
  renewOwnerSessionFromBearer: vi.fn(async () => null),
  setOwnerSessionCookie: vi.fn(),
  setGuestDeviceCookie: vi.fn(),
}));
vi.mock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: m.admin }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: m.anonRpc } }));
vi.mock("@/lib/rentDemoSecurity", () => ({
  getClientIp: m.clientIp,
  fingerprintClient: m.fingerprint,
}));
vi.mock("@/lib/recaptchaServer", () => ({
  verifyBotToken: m.recaptcha,
  verifyRecaptchaToken: m.recaptcha,
}));
vi.mock("@/lib/faturaArkaPlanIslemi", async (original) => ({
  ...(await original<typeof import("@/lib/faturaArkaPlanIslemi")>()),
  faturayiArkaPlanaGonder: m.faturayiArkaPlanaGonder,
}));
vi.mock("@/lib/faturaIslemOku", async (original) => ({
  ...(await original<typeof import("@/lib/faturaIslemOku")>()),
  parmakIzindenIslemBul: vi.fn(async () => null),
  islemiYukle: vi.fn(async () => null),
  basarisizYarimIslemBul: vi.fn(async () => null),
}));
vi.mock("@/lib/productIntake", async (original) => ({
  ...(await original<typeof import("@/lib/productIntake")>()),
  urunGirdisiniHazirla: m.intake,
}));
vi.mock("@/lib/productCoreServer", () => ({
  createRichCoreProduct: m.createProduct,
  updateRichCoreProduct: m.updateProduct,
}));
vi.mock("@/lib/vixrexAsistanPriz", () => ({
  cozVixrexAsistanMesaji: m.asistanCoz,
}));

import { POST as faturaOkuPost } from "@/app/api/fatura-oku/route";
import { POST as ownerAsistanPost } from "@/app/api/owner-assistant-nlu/route";
import { POST as createBookingPost } from "@/app/api/create-booking/route";
import { PATCH as urunGuncellePost, POST as urunEklePost } from "@/app/api/products/route";
import { POST as urunTopluEklePost } from "@/app/api/products/batch/route";
import { POST as faturaYayinlaPost } from "@/app/api/fatura-yayinla/route";
import { cozMagazaPaketDurumu, okuMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";

const GUN_MS = 24 * 60 * 60 * 1000;

function magazaSatiri(ek: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "store-1",
    slug: "deneme-vitrin",
    user_id: "user-1",
    edit_token: "tok-1",
    name: "Deneme Butik",
    is_published: false,
    is_demo: false,
    created_at: new Date(Date.now() - 3 * GUN_MS).toISOString(),
    premium_expires_at: null,
    plan_tier: null,
    extra_invoice_credits: 0,
    extra_invoice_line_credits: 0,
    ...ek,
  };
}

function storesZinciri(magaza: Record<string, unknown> | null): Record<string, unknown> {
  const z: Record<string, unknown> = {};
  z.select = vi.fn(() => z);
  z.eq = vi.fn(() => z);
  z.single = vi.fn(async () => ({ data: magaza, error: null }));
  z.maybeSingle = vi.fn(async () => ({ data: magaza, error: null }));
  return z;
}

type IsKaydiGirdisi = Record<string, unknown> | string;

function faturaAdmin(opts: {
  magaza: Record<string, unknown> | null | (() => Record<string, unknown> | null);
  isler?: IsKaydiGirdisi[] | null | (() => IsKaydiGirdisi[] | null);
  satirSayisi?: number | (() => number);
  isHatasi?: unknown;
  satirHatasi?: unknown;
  rpc?: (name: string, args: Record<string, unknown>) => unknown;
  isGuncelle?: (id: string, deger: Record<string, unknown>) => { error: unknown };
}) {
  const magazaAl = () => (typeof opts.magaza === "function" ? opts.magaza() : opts.magaza);
  const islerAl = () => (typeof opts.isler === "function" ? opts.isler() : (opts.isler ?? null));
  const satirAl = () =>
    typeof opts.satirSayisi === "function" ? opts.satirSayisi() : (opts.satirSayisi ?? 0);
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (opts.rpc) return opts.rpc(name, args);
    return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
  });
  const from = vi.fn((tablo: string) => {
    if (tablo === "stores") return storesZinciri(magazaAl());
    if (tablo === "invoice_jobs") {
      const z: Record<string, unknown> = {};
      z.select = vi.fn(() => z);
      z.eq = vi.fn(() => z);
      z.neq = vi.fn(() => z);
      z.gte = vi.fn(() => z);
      z.order = vi.fn(() => z);
      z.update = vi.fn((deger: Record<string, unknown>) => ({
        eq: vi.fn(async (_kolon: string, id: string) =>
          opts.isGuncelle ? opts.isGuncelle(id, deger) : { error: null },
        ),
      }));
      z.then = (ok: (v: unknown) => unknown) => {
        const isler = islerAl();
        return Promise.resolve({
          data: isler,
          count: Array.isArray(isler) ? isler.length : 0,
          error: opts.isHatasi ?? null,
        }).then(ok);
      };
      return z;
    }
    if (tablo === "invoice_job_lines") {
      const z: Record<string, unknown> = {};
      z.select = vi.fn(() => z);
      z.in = vi.fn(() => z);
      z.then = (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: null, count: satirAl(), error: opts.satirHatasi ?? null }).then(ok);
      return z;
    }
    throw new Error(`beklenmeyen tablo: ${tablo}`);
  });
  return {
    from,
    rpc,
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: { id: "user-1", is_anonymous: false } },
        error: null,
      })),
    },
  };
}

const UCRETLI_VITRIN = () =>
  magazaSatiri({
    premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
    plan_tier: "esnaf_vitrin",
  });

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
  return new NextRequest("http://localhost/api/fatura-oku", {
    method: "POST",
    headers: { Authorization: "Bearer test-token" },
    body: form,
  });
}

function jsonIstek(yol: string, govde: Record<string, unknown>): NextRequest {
  return new NextRequest(`http://localhost${yol}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer test-token",
    },
    body: JSON.stringify(govde),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("GEMINI_API_KEY", "unit-test-key");
  m.cookieGet.mockReturnValue({ value: "owner-cookie" });
  m.owner.mockReturnValue({ storeId: "store-1", slug: "deneme-vitrin", sessionToken: "tok" });
  m.sessionActive.mockResolvedValue(true);
  m.recaptcha.mockResolvedValue({ success: true, score: 0.9 });
  m.asistanCoz.mockResolvedValue({ outcome: "handled" });
  m.faturayiArkaPlanaGonder.mockResolvedValue("islem-1");
  m.intake.mockResolvedValue({
    durum: "hazir",
    girdi: {
      name: "Deneme Ürün",
      description: "",
      priceText: "199 TL",
      priceAmount: 199,
      imageUrls: [],
      categoryId: "",
      brand: "Test Marka",
      barcode: null,
      stockQuantity: 1,
      stockStatus: "Mevcut",
      metadata: {},
      variants: [],
    },
  });
  m.createProduct.mockResolvedValue({ id: "urun-1", slug: "urun-1" });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("cozMagazaPaketDurumu katman geçişleri", () => {
  const simdi = Date.parse("2026-12-21T12:00:00.000Z");

  it("14 gün içindeki deneme tanışma katmanıdır ve rafta ayırt açıktır", () => {
    const durum = cozMagazaPaketDurumu(
      { created_at: new Date(simdi - 5 * GUN_MS).toISOString(), premium_expires_at: null },
      simdi,
    );
    expect(durum.katman).toBe("tanisma");
    expect(durum.denemeAktif).toBe(true);
    expect(durum.pasifKartvizit).toBe(false);
    expect(durum.kotalar.raftaAyirt).toBe(true);
    expect(durum.kotalar.aktifUrun).toBe(150);
    expect(durum.toplamFaturaAdetTavani).toBe(2);
    expect(durum.toplamFaturaSatirTavani).toBe(150);
  });

  it("15. günde pasif kartvizite düşer: rafta ayırt kapalı, 10 ürün, 0 fatura", () => {
    const durum = cozMagazaPaketDurumu(
      { created_at: new Date(simdi - 15 * GUN_MS).toISOString(), premium_expires_at: null },
      simdi,
    );
    expect(durum.katman).toBe("pasif_kartvizit");
    expect(durum.pasifKartvizit).toBe(true);
    expect(durum.denemeAktif).toBe(false);
    expect(durum.kotalar.raftaAyirt).toBe(false);
    expect(durum.kotalar.aktifUrun).toBe(10);
    expect(durum.kotalar.faturaAdet).toBe(0);
    expect(durum.toplamFaturaAdetTavani).toBe(0);
    expect(durum.toplamFaturaSatirTavani).toBe(0);
  });

  it("tarih alanı olmayan kayıt süresiz tanışma değil güvenli pasif kartvizittir, null ise de pasiftir", () => {
    expect(cozMagazaPaketDurumu({ premium_expires_at: null }, simdi).katman).toBe("pasif_kartvizit");
    expect(
      cozMagazaPaketDurumu({ created_at: null, premium_expires_at: null }, simdi).katman,
    ).toBe("pasif_kartvizit");
  });

  it("esnaf vitrin 4 fatura / 120 satır, büyüyen 10 / 350, pro 25 / 900 kotası verir", () => {
    const bitis = new Date(simdi + 10 * GUN_MS).toISOString();
    const esnaf = cozMagazaPaketDurumu({ premium_expires_at: bitis, plan_tier: "esnaf_vitrin" }, simdi);
    const buyuyen = cozMagazaPaketDurumu({ premium_expires_at: bitis, plan_tier: "buyuyen_magaza" }, simdi);
    const pro = cozMagazaPaketDurumu({ premium_expires_at: bitis, plan_tier: "pro_magaza" }, simdi);
    expect([esnaf.toplamFaturaAdetTavani, esnaf.toplamFaturaSatirTavani]).toEqual([4, 120]);
    expect([buyuyen.toplamFaturaAdetTavani, buyuyen.toplamFaturaSatirTavani]).toEqual([10, 350]);
    expect([pro.toplamFaturaAdetTavani, pro.toplamFaturaSatirTavani]).toEqual([25, 900]);
    for (const durum of [esnaf, buyuyen, pro]) {
      expect(durum.ucretliAktif).toBe(true);
      expect(durum.kotalar.raftaAyirt).toBe(true);
    }
  });

  it("plan_tier belirtilmemiş eski premium büyüyen mağaza sayılır", () => {
    const durum = cozMagazaPaketDurumu(
      { premium_expires_at: new Date(simdi + GUN_MS).toISOString(), plan_tier: null },
      simdi,
    );
    expect(durum.katman).toBe("buyuyen_magaza");
    expect(durum.kotalar.faturaGunlukTavan).toBe(5);
  });

  it("ek fatura kontörleri adet ve satır tavanına eklenir", () => {
    const durum = cozMagazaPaketDurumu(
      {
        premium_expires_at: new Date(simdi + GUN_MS).toISOString(),
        plan_tier: "buyuyen_magaza",
        extra_invoice_credits: 5,
        extra_invoice_line_credits: 175,
      },
      simdi,
    );
    expect(durum.ekFaturaAdet).toBe(5);
    expect(durum.ekFaturaSatir).toBe(175);
    expect(durum.toplamFaturaAdetTavani).toBe(15);
    expect(durum.toplamFaturaSatirTavani).toBe(525);
  });

  it("premium bitişinden sonraki 3 gün katmanı korur, 4. gün pasif olur", () => {
    const yakinda = cozMagazaPaketDurumu(
      {
        premium_expires_at: new Date(simdi - 2 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
      },
      simdi,
    );
    const gecmis = cozMagazaPaketDurumu(
      {
        premium_expires_at: new Date(simdi - 4 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
      },
      simdi,
    );
    expect(yakinda.katman).toBe("esnaf_vitrin");
    expect(yakinda.pasifKartvizit).toBe(false);
    expect(yakinda.ucretliAktif).toBe(false);
    expect(gecmis.katman).toBe("pasif_kartvizit");
    expect(gecmis.pasifKartvizit).toBe(true);
  });

  it("plan_tier pasif_kartvizit ise taze kayıt bile olsa pasiftir", () => {
    const durum = cozMagazaPaketDurumu(
      {
        created_at: new Date(simdi - GUN_MS).toISOString(),
        premium_expires_at: null,
        plan_tier: "pasif_kartvizit",
      },
      simdi,
    );
    expect(durum.katman).toBe("pasif_kartvizit");
  });
});

describe("okuMagazaPaketDurumu kolon yokluğunda yedek sorguya düşer", () => {
  it("ilk sorgu şema hatası verirse id, slug, created_at, premium_expires_at ile okur", async () => {
    const magaza = magazaSatiri({ created_at: new Date(Date.now() - 2 * GUN_MS).toISOString() });
    const z: Record<string, unknown> = {};
    let cagri = 0;
    z.select = vi.fn(() => z);
    z.eq = vi.fn(() => z);
    z.maybeSingle = vi.fn(async () => {
      cagri += 1;
      return cagri === 1
        ? { data: null, error: { code: "42703", message: "column does not exist" } }
        : { data: magaza, error: null };
    });
    const admin = { from: vi.fn(() => z) };
    const durum = await okuMagazaPaketDurumu(admin as never, { storeId: "store-1" });
    expect(durum.katman).toBe("tanisma");
    expect(z.select).toHaveBeenCalledTimes(2);
  });

  it("yedek sorgu da hata verirse STORE_PLAN_LOOKUP_FAILED fırlatır", async () => {
    const z: Record<string, unknown> = {};
    z.select = vi.fn(() => z);
    z.eq = vi.fn(() => z);
    z.maybeSingle = vi.fn(async () => ({ data: null, error: { message: "db down" } }));
    const admin = { from: vi.fn(() => z) };
    await expect(okuMagazaPaketDurumu(admin as never, { storeId: "store-1" })).rejects.toThrow(
      "STORE_PLAN_LOOKUP_FAILED",
    );
  });
});

describe("POST /api/fatura-oku paket kalkanı", () => {
  it("esnaf vitrin 130 satır tükettiyse ikinci faturayı 429 FATURA_SATIR_KOTASI_DOLDU ile durdurur", async () => {
    const admin = faturaAdmin({
      magaza: magazaSatiri({
        premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
      }),
      isler: ["islem-1"],
      satirSayisi: 130,
    });
    m.admin.mockReturnValue(admin);
    const cevap = await faturaOkuPost(faturaIstegi());
    const govde = await cevap.json();
    expect(cevap.status).toBe(429);
    expect(govde.kod).toBe("FATURA_SATIR_KOTASI_DOLDU");
    expect(m.faturayiArkaPlanaGonder).not.toHaveBeenCalled();
  });

  it("+5 fatura / +175 satır ek kontörü olan mağaza aynı 130 satırla devam eder", async () => {
    const admin = faturaAdmin({
      magaza: magazaSatiri({
        premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
        extra_invoice_credits: 5,
        extra_invoice_line_credits: 175,
      }),
      isler: ["islem-1"],
      satirSayisi: 130,
    });
    m.admin.mockReturnValue(admin);
    const cevap = await faturaOkuPost(faturaIstegi());
    expect(cevap.status).toBe(202);
    expect(m.faturayiArkaPlanaGonder).toHaveBeenCalledTimes(1);
    expect(admin.rpc).toHaveBeenCalledWith(
      "consume_assistant_request",
      expect.objectContaining({ p_max_requests: 4, p_window_seconds: 2_592_000 }),
    );
    expect(admin.rpc).toHaveBeenCalledWith("consume_store_extra_invoice_credit", {
      p_store_id: "store-1",
      p_adet: 0,
      p_satir: 10,
    });
  });

  it("14 günü dolmuş pasif kartvizit mağaza 429 FATURA_PAKET_GEREKLI alır", async () => {
    const admin = faturaAdmin({
      magaza: magazaSatiri({ created_at: new Date(Date.now() - 20 * GUN_MS).toISOString() }),
    });
    m.admin.mockReturnValue(admin);
    const cevap = await faturaOkuPost(faturaIstegi());
    const govde = await cevap.json();
    expect(cevap.status).toBe(429);
    expect(govde.kod).toBe("FATURA_PAKET_GEREKLI");
    expect(admin.rpc).not.toHaveBeenCalled();
    expect(m.faturayiArkaPlanaGonder).not.toHaveBeenCalled();
  });
});

describe("POST /api/owner-assistant-nlu asistan tavanı", () => {
  function asistanAdmin(opts: {
    magaza: Record<string, unknown>;
    aylikIzin?: boolean;
  }) {
    const rpc = vi.fn(async (_name: string, args: Record<string, unknown>) => {
      if (args.p_window_seconds === 2_592_000) {
        return {
          data: [{ allowed: opts.aylikIzin !== false, retry_after_seconds: 60 }],
          error: null,
        };
      }
      return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
    });
    return {
      from: vi.fn(() => storesZinciri(opts.magaza)),
      rpc,
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: { id: "user-1", is_anonymous: false } },
          error: null,
        })),
      },
    };
  }

  it("pasif kartvizit mağaza ASISTAN_PAKET_GEREKLI ile durur", async () => {
    const admin = asistanAdmin({
      magaza: magazaSatiri({ created_at: new Date(Date.now() - 20 * GUN_MS).toISOString() }),
    });
    m.admin.mockReturnValue(admin);
    const cevap = await ownerAsistanPost(
      jsonIstek("/api/owner-assistant-nlu", { slug: "deneme-vitrin", metin: "Sabah 9 akşam 7 açığız" }),
    );
    const govde = await cevap.json();
    expect(cevap.status).toBe(429);
    expect(govde.kod).toBe("ASISTAN_PAKET_GEREKLI");
    expect(admin.rpc).not.toHaveBeenCalledWith(
      "consume_assistant_request",
      expect.objectContaining({ p_window_seconds: 2_592_000 }),
    );
  });

  it("mağaza paketi okunamazsa 503 ASISTAN_PAKET_DOGRULANAMADI ile fail-closed durur", async () => {
    const z: Record<string, unknown> = {};
    let sorguSayisi = 0;
    z.select = vi.fn(() => z);
    z.eq = vi.fn(() => z);
    z.maybeSingle = vi.fn(async () => {
      sorguSayisi += 1;
      if (sorguSayisi === 1) {
        return {
          data: { id: "store-1", slug: "deneme-vitrin", user_id: "user-1" },
          error: null,
        };
      }
      return { data: null, error: { message: "db down" } };
    });
    const admin = {
      from: vi.fn(() => z),
      rpc: vi.fn(async () => ({ data: [{ allowed: true, retry_after_seconds: 0 }], error: null })),
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: { id: "user-1", is_anonymous: false } },
          error: null,
        })),
      },
    };
    m.admin.mockReturnValue(admin);
    const cevap = await ownerAsistanPost(
      jsonIstek("/api/owner-assistant-nlu", { slug: "deneme-vitrin", metin: "Sabah 9 akşam 7 açığız" }),
    );
    const govde = await cevap.json();
    expect(cevap.status).toBe(503);
    expect(govde.kod).toBe("ASISTAN_PAKET_DOGRULANAMADI");
    expect(m.asistanCoz).not.toHaveBeenCalled();
  });

  it("esnaf vitrin 30 günlük 150 mesaj tavanını consume_assistant_request ile denetler", async () => {
    const admin = asistanAdmin({
      magaza: magazaSatiri({
        premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
      }),
      aylikIzin: false,
    });
    m.admin.mockReturnValue(admin);
    const cevap = await ownerAsistanPost(
      jsonIstek("/api/owner-assistant-nlu", { slug: "deneme-vitrin", metin: "Sabah 9 akşam 7 açığız" }),
    );
    const govde = await cevap.json();
    expect(cevap.status).toBe(429);
    expect(govde.kod).toBe("ASISTAN_AYLIK_KOTA_DOLDU");
    expect(admin.rpc).toHaveBeenCalledWith("consume_assistant_request", {
      p_client_key: "owner_nlu:30d:store-1",
      p_max_requests: 150,
      p_window_seconds: 2_592_000,
    });
  });
});

describe("POST /api/create-booking 2 Saat Rafta Ayırt", () => {
  const holdGovdesi = {
    kind: "product_hold",
    storeSlug: "deneme-vitrin",
    productSlug: "keten-gomlek",
    customerName: "Ahmet Demir",
    customerPhone: "05551112233",
    quantity: 1,
    recaptchaToken: "valid-token",
  };

  function bookingAdmin(magaza: Record<string, unknown>) {
    const rpc = vi.fn(async (name: string) => {
      if (name === "consume_assistant_request") {
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      }
      return {
        data: { appointment_id: "hold-1", token: "tok-1", expires_at: "2026-12-22T14:00:00.000Z" },
        error: null,
      };
    });
    return { from: vi.fn(() => storesZinciri(magaza)), rpc };
  }

  it("tanışma denemesindeki mağazada ayırtma açıktır", async () => {
    const admin = bookingAdmin(magazaSatiri());
    m.admin.mockReturnValue(admin);
    const cevap = await createBookingPost(
      new Request("http://localhost/api/create-booking", {
        method: "POST",
        body: JSON.stringify(holdGovdesi),
      }),
    );
    expect(cevap.status).toBe(200);
    expect(admin.rpc).toHaveBeenCalledWith("create_product_hold", expect.anything());
  });

  it("esnaf vitrin paketinde ayırtma açıktır", async () => {
    const admin = bookingAdmin(
      magazaSatiri({
        premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
        plan_tier: "esnaf_vitrin",
      }),
    );
    m.admin.mockReturnValue(admin);
    const cevap = await createBookingPost(
      new Request("http://localhost/api/create-booking", {
        method: "POST",
        body: JSON.stringify(holdGovdesi),
      }),
    );
    expect(cevap.status).toBe(200);
  });

  it("14 günü dolmuş pasif kartvizit mağaza 403 HOLD_STORE_INACTIVE alır", async () => {
    const admin = bookingAdmin(
      magazaSatiri({ created_at: new Date(Date.now() - 20 * GUN_MS).toISOString() }),
    );
    m.admin.mockReturnValue(admin);
    const cevap = await createBookingPost(
      new Request("http://localhost/api/create-booking", {
        method: "POST",
        body: JSON.stringify(holdGovdesi),
      }),
    );
    const govde = await cevap.json();
    expect(cevap.status).toBe(403);
    expect(govde.error.code).toBe("HOLD_STORE_INACTIVE");
    expect(admin.rpc).not.toHaveBeenCalledWith("create_product_hold", expect.anything());
  });
});

describe("POST /api/products ürün kapasitesi", () => {
  function urunAdmin(gorunurSayisi: number) {
    return {
      from: vi.fn((tablo: string) => {
        if (tablo === "stores") {
          return storesZinciri(
            magazaSatiri({
              premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
              plan_tier: "esnaf_vitrin",
            }),
          );
        }
        if (tablo === "products") {
          const z: Record<string, unknown> = {};
          z.select = vi.fn(() => z);
          z.eq = vi.fn(() => z);
          z.then = (ok: (v: unknown) => unknown) =>
            Promise.resolve({ data: null, count: gorunurSayisi, error: null }).then(ok);
          return z;
        }
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      }),
    };
  }

  function urunIstegi() {
    return jsonIstek("/api/products", { slug: "deneme-vitrin", name: "Yeni Ürün" });
  }

  it("150 görünür üründeki esnaf vitrinde 151. ürün 422 URUN_KAPASITESI_DOLDU alır", async () => {
    m.admin.mockReturnValue(urunAdmin(150));
    const cevap = await urunEklePost(urunIstegi());
    const govde = await cevap.json();
    expect(cevap.status).toBe(422);
    expect(govde.kod).toBe("URUN_KAPASITESI_DOLDU");
    expect(m.createProduct).not.toHaveBeenCalled();
  });

  it("149 görünür üründeyken 150. ürün oluşturulur", async () => {
    m.admin.mockReturnValue(urunAdmin(149));
    const cevap = await urunEklePost(urunIstegi());
    expect(cevap.status).toBe(200);
    expect(m.createProduct).toHaveBeenCalledTimes(1);
  });
});

describe("PAKET 2A onarım: fail-closed sayaçlar", () => {
  it("fatura-oku satır sayacı DB hatasında 503 fail-closed döner", async () => {
    m.admin.mockReturnValue(
      faturaAdmin({
        magaza: UCRETLI_VITRIN(),
        isler: ["islem-1"],
        satirHatasi: { message: "db down" },
      }),
    );
    const cevap = await faturaOkuPost(faturaIstegi());
    const govde = await cevap.json();
    expect(cevap.status).toBe(503);
    expect(String(govde.hata)).toContain("doğrulanamıyor");
    expect(m.faturayiArkaPlanaGonder).not.toHaveBeenCalled();

    m.admin.mockReturnValue(
      faturaAdmin({ magaza: UCRETLI_VITRIN(), isHatasi: { message: "db down" } }),
    );
    expect((await faturaOkuPost(faturaIstegi())).status).toBe(503);
  });

  it("satır kotası doluyken günlük/30 günlük adet sayacı tüketilmez", async () => {
    const admin = faturaAdmin({
      magaza: UCRETLI_VITRIN(),
      isler: ["islem-1"],
      satirSayisi: 120,
    });
    m.admin.mockReturnValue(admin);
    const cevap = await faturaOkuPost(faturaIstegi());
    expect(cevap.status).toBe(429);
    expect((await cevap.json()).kod).toBe("FATURA_SATIR_KOTASI_DOLDU");
    expect(admin.rpc).not.toHaveBeenCalled();
    expect(m.faturayiArkaPlanaGonder).not.toHaveBeenCalled();
  });

  it("esnaf vitrin 4 baz + 5 ek fatura kredisiyle tam 9 faturayı geçirir, 10. faturayı 429 ile reddeder", async () => {
    let bazSayac = 0;
    let ekAdet = 5;
    const isler: Array<{ id: string }> = [];
    const admin = faturaAdmin({
      magaza: () =>
        magazaSatiri({
          premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
          plan_tier: "esnaf_vitrin",
          extra_invoice_credits: ekAdet,
          extra_invoice_line_credits: 175,
        }),
      isler: () => isler,
      satirSayisi: 0,
      rpc: (name, args) => {
        if (name === "consume_store_extra_invoice_credit") {
          ekAdet = Math.max(0, ekAdet - Number(args.p_adet ?? 0));
          return {
            data: [{ extra_invoice_credits: ekAdet, extra_invoice_line_credits: 175 }],
            error: null,
          };
        }
        if (args.p_window_seconds === 2_592_000) {
          bazSayac += 1;
          return { data: [{ allowed: bazSayac <= 4, retry_after_seconds: 60 }], error: null };
        }
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      },
    });
    m.admin.mockReturnValue(admin);
    m.faturayiArkaPlanaGonder.mockImplementation(async () => {
      isler.push({ id: `islem-${isler.length + 1}` });
      return `islem-${isler.length}`;
    });

    for (let sira = 1; sira <= 9; sira += 1) {
      const cevap = await faturaOkuPost(faturaIstegi());
      expect(cevap.status, `${sira}. fatura geçmeliydi`).toBe(202);
    }
    expect((await faturaOkuPost(faturaIstegi())).status).toBe(429);

    expect(ekAdet).toBe(0);
    expect(m.faturayiArkaPlanaGonder).toHaveBeenCalledTimes(9);
    const adetDusumleri = admin.rpc.mock.calls.filter(
      ([ad, args]) =>
        ad === "consume_store_extra_invoice_credit" &&
        Number((args as { p_adet?: number }).p_adet ?? 0) === 1,
    );
    expect(adetDusumleri).toHaveLength(5);
  });

  it("tanışma 2 baz + 5 ek fatura kredisiyle tam 7 faturayı geçirir, 8. faturayı 429 ile reddeder", async () => {
    let ekAdet = 5;
    const isler: Array<{ id: string }> = [];
    const admin = faturaAdmin({
      magaza: () => magazaSatiri({ extra_invoice_credits: ekAdet }),
      isler: () => isler,
      satirSayisi: 0,
      rpc: (name, args) => {
        if (name === "consume_store_extra_invoice_credit") {
          ekAdet = Math.max(0, ekAdet - Number(args.p_adet ?? 0));
          return {
            data: [{ extra_invoice_credits: ekAdet, extra_invoice_line_credits: 0 }],
            error: null,
          };
        }
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      },
    });
    m.admin.mockReturnValue(admin);
    m.faturayiArkaPlanaGonder.mockImplementation(async () => {
      isler.push({ id: `islem-${isler.length + 1}` });
      return `islem-${isler.length}`;
    });

    for (let sira = 1; sira <= 7; sira += 1) {
      const cevap = await faturaOkuPost(faturaIstegi());
      expect(cevap.status, `${sira}. fatura geçmeliydi`).toBe(202);
    }
    expect((await faturaOkuPost(faturaIstegi())).status).toBe(429);

    expect(ekAdet).toBe(0);
    expect(m.faturayiArkaPlanaGonder).toHaveBeenCalledTimes(7);
  });

  it("160 satır tüketildiğinde sabit 1 değil gerçek 40 satır ek kredi düşer, bakiye bitince 429 FATURA_SATIR_KOTASI_DOLDU döner", async () => {
    let satirBakiye = 175;
    let satirSayisi = 160;
    const isler: Array<{ id: string; extra_lines_charged: number }> = [
      { id: "islem-1", extra_lines_charged: 0 },
    ];
    const admin = faturaAdmin({
      magaza: () =>
        magazaSatiri({
          premium_expires_at: new Date(Date.now() + 5 * GUN_MS).toISOString(),
          plan_tier: "esnaf_vitrin",
          extra_invoice_line_credits: satirBakiye,
        }),
      isler: () => isler,
      satirSayisi: () => satirSayisi,
      rpc: (name, args) => {
        if (name === "consume_store_extra_invoice_credit") {
          satirBakiye = Math.max(0, satirBakiye - Number(args.p_satir ?? 0));
          return {
            data: [{ extra_invoice_credits: 5, extra_invoice_line_credits: satirBakiye }],
            error: null,
          };
        }
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      },
      isGuncelle: (id, deger) => {
        const is = isler.find((kayit) => kayit.id === id);
        if (is) is.extra_lines_charged = Number(deger.extra_lines_charged ?? 0);
        return { error: null };
      },
    });
    m.admin.mockReturnValue(admin);
    const satirDusumleri = () =>
      admin.rpc.mock.calls.filter(([ad]) => ad === "consume_store_extra_invoice_credit");

    expect((await faturaOkuPost(faturaIstegi())).status).toBe(202);
    expect(satirDusumleri()).toHaveLength(1);
    expect(satirDusumleri()[0][1]).toEqual({ p_store_id: "store-1", p_adet: 0, p_satir: 40 });
    expect(satirBakiye).toBe(135);
    expect(isler[0].extra_lines_charged).toBe(40);

    expect((await faturaOkuPost(faturaIstegi())).status).toBe(202);
    expect(satirDusumleri()).toHaveLength(1);
    expect(satirBakiye).toBe(135);

    satirSayisi = 295;
    const tukendi = await faturaOkuPost(faturaIstegi());
    expect(tukendi.status).toBe(429);
    expect((await tukendi.json()).kod).toBe("FATURA_SATIR_KOTASI_DOLDU");
    expect(satirDusumleri()).toHaveLength(2);
    expect(satirDusumleri()[1][1]).toEqual({ p_store_id: "store-1", p_adet: 0, p_satir: 135 });
    expect(satirBakiye).toBe(0);
    expect(isler[0].extra_lines_charged).toBe(175);
  });

  it("aktif çalışan yarım işin rezerve ettiği satırı kalan hak hesabından düşer ve tavan dolunca 429 döner", async () => {
    let aktifIsler: Array<Record<string, unknown>> = [
      {
        id: "aktif-1",
        discovery_state: {
          googleInteractionStatus: "in_progress",
          googleInteractionBaslangic: new Date().toISOString(),
          maksSatirHakki: 90,
        },
      },
      {
        id: "olu-1",
        discovery_state: {
          googleInteractionStatus: "failed",
          googleInteractionBaslangic: new Date().toISOString(),
          maksSatirHakki: 500,
        },
      },
    ];
    const from = vi.fn((tablo: string) => {
      if (tablo === "stores") {
        return storesZinciri(
          magazaSatiri({
            extra_invoice_line_credits: 20,
          }),
        );
      }
      if (tablo === "invoice_jobs") {
        const filtreler: Record<string, unknown> = {};
        const z: Record<string, unknown> = {};
        z.select = vi.fn(() => z);
        z.eq = vi.fn((kolon: string, deger: unknown) => {
          filtreler[kolon] = deger;
          return z;
        });
        z.neq = vi.fn(() => z);
        z.gte = vi.fn(() => z);
        z.order = vi.fn(() => z);
        z.then = (ok: (v: unknown) => unknown) => {
          const sonuc =
            filtreler.ingest_complete === false
              ? { data: aktifIsler, count: aktifIsler.length, error: null }
              : { data: [{ id: "tamam-1", extra_lines_charged: 0 }], count: 1, error: null };
          return Promise.resolve(sonuc).then(ok);
        };
        return z;
      }
      if (tablo === "invoice_job_lines") {
        const z: Record<string, unknown> = {};
        z.select = vi.fn(() => z);
        z.in = vi.fn(() => z);
        z.then = (ok: (v: unknown) => unknown) =>
          Promise.resolve({ data: null, count: 10, error: null }).then(ok);
        return z;
      }
      throw new Error(`beklenmeyen tablo: ${tablo}`);
    });
    m.admin.mockReturnValue({
      from,
      rpc: vi.fn(async () => ({ data: [{ allowed: true, retry_after_seconds: 0 }], error: null })),
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: { id: "user-1", is_anonymous: false } },
          error: null,
        })),
      },
    });

    const uygunYanit = await faturaOkuPost(faturaIstegi());
    expect(uygunYanit.status).toBe(202);
    expect(m.faturayiArkaPlanaGonder).toHaveBeenLastCalledWith(
      expect.anything(),
      "store-1",
      expect.any(String),
      expect.any(Array),
      { maksSatirHakki: 70, bazKalanSatir: 50, kalanEkSatir: 20 },
    );

    aktifIsler = [
      {
        id: "aktif-2",
        discovery_state: {
          googleInteractionStatus: "in_progress",
          googleInteractionBaslangic: new Date().toISOString(),
          maksSatirHakki: 160,
        },
      },
    ];
    const doluYanit = await faturaOkuPost(faturaIstegi());
    expect(doluYanit.status).toBe(429);
    expect((await doluYanit.json()).kod).toBe("FATURA_SATIR_KOTASI_DOLDU");
  });
});

describe("PATCH /api/products görünürlük kapasitesi", () => {
  const YONETILEN = (ad: string) =>
    `https://ornekproje.supabase.co/storage/v1/object/public/shelf-images/magaza-1/products/${ad}`;

  const MEVCUT_URUN = {
    slug: "eski-urun",
    name: "Eski Ürün",
    description: "",
    price_text: "199 TL",
    price_amount: 199,
    category_id: null,
    metadata: {},
    variants: [],
    brand: "Test Marka",
    barcode: null,
    stock_quantity: 4,
    stock_status: "Mevcut",
    old_price_amount: null,
    badge_tag: null,
    fulfillment_region: null,
    source_type: "manual",
    is_visible: false,
    image_urls: [YONETILEN("a.jpg")],
  };

  function duzenleAdmin(opts: { mevcut: Record<string, unknown>; gorunurSayisi: number }) {
    return {
      from: vi.fn((tablo: string) => {
        if (tablo === "stores") return storesZinciri(UCRETLI_VITRIN());
        if (tablo === "products") {
          const z: Record<string, unknown> = {};
          z.select = vi.fn(() => z);
          z.eq = vi.fn(() => z);
          z.maybeSingle = vi.fn(async () => ({ data: opts.mevcut, error: null }));
          z.then = (ok: (v: unknown) => unknown) =>
            Promise.resolve({ data: null, count: opts.gorunurSayisi, error: null }).then(ok);
          return z;
        }
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      }),
    };
  }

  function duzenleIstegi(govde: Record<string, unknown>) {
    return new NextRequest("http://localhost/api/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "deneme-vitrin", productId: "urun-1", ...govde }),
    });
  }

  it("görünmez ürünü kapasite doluyken görünür yapmak 422 URUN_KAPASITESI_DOLDU verir", async () => {
    m.admin.mockReturnValue(duzenleAdmin({ mevcut: MEVCUT_URUN, gorunurSayisi: 150 }));
    const cevap = await urunGuncellePost(
      duzenleIstegi({ imageUrls: [YONETILEN("a.jpg"), YONETILEN("b.jpg"), YONETILEN("c.jpg")] }),
    );
    expect(cevap.status).toBe(422);
    expect((await cevap.json()).kod).toBe("URUN_KAPASITESI_DOLDU");
    expect(m.updateProduct).not.toHaveBeenCalled();
  });

  it("zaten görünür ürün güncellenirken kapasite dolu olsa da 200 döner", async () => {
    m.admin.mockReturnValue(
      duzenleAdmin({ mevcut: { ...MEVCUT_URUN, is_visible: true }, gorunurSayisi: 150 }),
    );
    const cevap = await urunGuncellePost(duzenleIstegi({ priceText: "249 TL" }));
    expect(cevap.status).toBe(200);
    expect(m.updateProduct).toHaveBeenCalledTimes(1);
  });
});

describe("Toplu yükleme ve fatura yayınla kapasite tavanı", () => {
  function kapasiteAdmin(gorunurSayisi: number) {
    return {
      from: vi.fn((tablo: string) => {
        if (tablo === "stores") return storesZinciri(UCRETLI_VITRIN());
        if (tablo === "products") {
          const z: Record<string, unknown> = {};
          z.select = vi.fn(() => z);
          z.eq = vi.fn(() => z);
          z.in = vi.fn(() => z);
          z.then = (ok: (v: unknown) => unknown) =>
            Promise.resolve({ data: null, count: gorunurSayisi, error: null }).then(ok);
          return z;
        }
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      }),
    };
  }

  it("products/batch paralel işçilerde tavanı aşmaz, aşan satırlar taslağa iner", async () => {
    m.admin.mockReturnValue(kapasiteAdmin(149));
    const cevap = await urunTopluEklePost(
      new NextRequest("http://localhost/api/products/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "deneme-vitrin",
          products: Array.from({ length: 6 }, (_, i) => ({ name: `Ürün ${i + 1}` })),
        }),
      }),
    );
    const govde = await cevap.json();
    expect(cevap.status).toBe(200);
    expect(govde.yayinda).toBe(1);
    expect(govde.taslak).toBe(5);
    expect(m.createProduct).toHaveBeenCalledTimes(6);
    const gorunurYazilan = m.createProduct.mock.calls.filter(
      (cagri) => (cagri[0] as { isVisible?: boolean }).isVisible === true,
    );
    expect(gorunurYazilan).toHaveLength(1);
  });

  it("fatura-yayinla kapasite aşımında 422 URUN_KAPASITESI_DOLDU döner", async () => {
    m.admin.mockReturnValue(kapasiteAdmin(150));
    const cevap = await faturaYayinlaPost(
      new NextRequest("http://localhost/api/fatura-yayinla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "deneme-vitrin", productIds: ["urun-1"] }),
      }),
    );
    expect(cevap.status).toBe(422);
    expect((await cevap.json()).kod).toBe("URUN_KAPASITESI_DOLDU");
  });

  it("fatura-yayinla mağaza paketi okunamazsa 500 yerine 503 PAKET_DOGRULANAMADI döner", async () => {
    const z: Record<string, unknown> = {};
    z.select = vi.fn(() => z);
    z.eq = vi.fn(() => z);
    z.single = vi.fn(async () => ({ data: { id: "store-1", edit_token: "tok-1" }, error: null }));
    z.maybeSingle = vi.fn(async () => ({ data: null, error: { message: "db down" } }));
    m.admin.mockReturnValue({ from: vi.fn(() => z) });

    const cevap = await faturaYayinlaPost(
      new NextRequest("http://localhost/api/fatura-yayinla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "deneme-vitrin", productIds: ["urun-1"] }),
      }),
    );
    expect(cevap.status).toBe(503);
    expect((await cevap.json()).kod).toBe("PAKET_DOGRULANAMADI");
  });
});

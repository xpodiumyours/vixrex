import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// /api/fatura-yayinla — Bilgileri onayla ile Yayınla iki ayrı eylemdir.
// Bu uç taslağı sunucuda tekrar okuyup görünür yapar; kapı kapalıysa ürün
// taslak kalır ve somut sebep döner.

const mocks = vi.hoisted(() => ({
  get: vi.fn(() => "owner-cookie"),
  admin: vi.fn(),
  verifyOwner: vi.fn((): { storeId: string; slug: string; sessionToken?: string } | null => ({
    storeId: "store-1",
    slug: "deneme-vitrin",
    sessionToken: "a".repeat(64),
  })),
  active: vi.fn(async () => true),
  verifyToken: vi.fn(),
  publish: vi.fn(
    async (_args: Record<string, unknown>): Promise<{ success: boolean; id?: string; gorunur?: boolean; izin_bekliyor?: boolean; hata?: string }> => ({
      success: true,
      id: "urun-1",
    }),
  ),
  signOwner: vi.fn((_storeId: string, slug: string, token: string) => `owner:${slug}:${token}`),
  signGuest: vi.fn((slug: string, token: string) => `guest:${slug}:${token}`),
  slugYenile: vi.fn(async (): Promise<{ yeniSlug: string; editToken: string | null; userId: string | null } | null> => null),
}));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: mocks.get })) }));
vi.mock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: mocks.admin }));
vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  OWNER_SESSION_MAX_AGE_SECONDS: 1800,
  GUEST_DEVICE_COOKIE: "vixrex_guest_device",
  GUEST_DEVICE_MAX_AGE_SECONDS: 1209600,
  verifyOwnerSession: mocks.verifyOwner,
  signOwnerSession: mocks.signOwner,
  signGuestDeviceBinding: mocks.signGuest,
}));
vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: mocks.active,
}));
vi.mock("@/lib/instagramServer", () => ({ verifyStoreEditToken: mocks.verifyToken }));
vi.mock("@/lib/productCoreServer", () => ({ publishInvoiceProduct: mocks.publish }));
vi.mock("@/lib/esnafYayinOtomasyonu", () => ({
  triggerEsnafKurumsalYayinOtomasyonu: vi.fn(async () => ({ storeSlug: "deneme-vitrin", previousSlug: null, productSlugs: [], localPaths: [], indexNowPaths: [], demoMu: false, yayindaMi: true })),
}));
vi.mock("@/lib/vitrinYayinDogrula", () => ({
  tuketicideGorunenler: vi.fn(async (_admin, _storeId, ids) => {
    const sonuc = new Map();
    for (const id of ids) sonuc.set(id, { gorunur: true });
    return sonuc;
  }),
}));
vi.mock("@/lib/taslakSlugYenile", () => ({
  taslakSluginiYenileVeGorselEsitle: mocks.slugYenile,
}));

import { POST as faturaYayinla } from "@/app/api/fatura-yayinla/route";

const STORE = {
  id: "store-1",
  edit_token: "token-1",
  slug: "deneme-vitrin",
  is_published: true,
  is_demo: false,
  district_name: "Cekmekoy",
  google_store_code: null,
};

const FOTOGRAFLAR = [
  "https://tedarikci.example.com/1.jpg",
  "https://tedarikci.example.com/2.jpg",
  "https://tedarikci.example.com/3.jpg",
];

const TASLAK_FATURA_URUNU = {
  id: "urun-1",
  name: "Test Urun",
  slug: "test-urun",
  source_type: "invoice",
  is_visible: false,
  price_amount: 199,
  image_urls: FOTOGRAFLAR,
  stock_quantity: 2,
  fatura_kanit: { kartDurumu: "kanitli", stokOnaylandi: true },
};

let urunSatiri: Record<string, unknown> | null = TASLAK_FATURA_URUNU;

function adminMock() {
  return {
    from: vi.fn((tablo: string) => {
      if (tablo === "stores") {
        const single = vi.fn(async () => ({ data: STORE, error: null }));
        const maybeSingle = vi.fn(async () => ({ data: STORE, error: null }));
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single,
              maybeSingle,
            })),
          })),
        };
      }
      if (tablo === "products") {
        const listResult = { data: urunSatiri ? [urunSatiri] : [], error: null };
        const singleResult = { data: urunSatiri, error: null };
        const makeChain = (): Record<string, unknown> => {
          const chain: Record<string, unknown> = {};
          chain.eq = vi.fn(() => makeChain());
          chain.in = vi.fn(() => makeChain());
          chain.maybeSingle = vi.fn(async () => singleResult);
          chain.single = vi.fn(async () => singleResult);
          chain.then = (onFulfilled: (value: unknown) => unknown, onRejected: (reason: unknown) => unknown) =>
            Promise.resolve(listResult).then(onFulfilled, onRejected);
          return chain;
        };
        return {
          select: vi.fn(() => makeChain()),
        };
      }
      throw new Error(`beklenmeyen tablo: ${tablo}`);
    }),
  };
}

function istek(govde: unknown) {
  return new NextRequest("http://localhost/api/fatura-yayinla", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(govde),
  });
}

describe("/api/fatura-yayinla — ayrı Yayınla kapısı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockReturnValue("owner-cookie");
    mocks.verifyOwner.mockReturnValue({ storeId: "store-1", slug: "deneme-vitrin", sessionToken: "a".repeat(64) });
    mocks.active.mockResolvedValue(true);
    mocks.admin.mockImplementation(adminMock);
    mocks.publish.mockResolvedValue({ success: true, id: "urun-1" });
    urunSatiri = { ...TASLAK_FATURA_URUNU };
  });

  it("hazır taslak çerez oturumuyla yayınlanır", async () => {
    const cevap = await faturaYayinla(istek({ slug: "deneme-vitrin", productIds: ["urun-1"] }));
    const govde = await cevap.json();

    expect(cevap.status).toBe(200);
    expect(govde.yayinda).toBe(1);
    expect(govde.taslak).toBe(0);
    expect(mocks.publish).toHaveBeenCalledTimes(1);
    expect(mocks.publish.mock.calls[0][0]).toMatchObject({
      productId: "urun-1",
      editToken: "token-1",
    });
  });

  it("Flutter edit_token yoluyla da aynı kapıdan yayınlanır", async () => {
    mocks.verifyOwner.mockReturnValue(null);
    mocks.verifyToken.mockResolvedValue({ id: "store-1", slug: "deneme-vitrin" });

    const cevap = await faturaYayinla(
      istek({ slug: "deneme-vitrin", productIds: ["urun-1"], editToken: "token-1" }),
    );
    const govde = await cevap.json();

    expect(cevap.status).toBe(200);
    expect(govde.yayinda).toBe(1);
    expect(mocks.publish.mock.calls[0][0]).toMatchObject({ editToken: "token-1" });
  });

  it("ne çerez ne jeton varsa 401 döner", async () => {
    mocks.verifyOwner.mockReturnValue(null);

    const cevap = await faturaYayinla(istek({ slug: "deneme-vitrin", productIds: ["urun-1"] }));

    expect(cevap.status).toBe(401);
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("iptal edilmiş oturum çereziyle 401 döner ve yayınlamaz", async () => {
    mocks.active.mockResolvedValueOnce(false);

    const cevap = await faturaYayinla(istek({ slug: "deneme-vitrin", productIds: ["urun-1"] }));

    expect(cevap.status).toBe(401);
    expect(mocks.active).toHaveBeenCalledOnce();
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("fatura dışı ürün bu uçtan yayınlanmaz", async () => {
    urunSatiri = { ...TASLAK_FATURA_URUNU, source_type: "manual" };

    const cevap = await faturaYayinla(istek({ slug: "deneme-vitrin", productIds: ["urun-1"] }));
    const govde = await cevap.json();

    expect(govde.yayinda).toBe(0);
    expect(govde.taslak).toBe(1);
    expect(govde.satirlar[0].sebep).toContain("fatura akışı");
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("zaten yayındaki ürün için güncel kaynak ve izin yeniden doğrulanır", async () => {
    urunSatiri = { ...TASLAK_FATURA_URUNU, is_visible: true };

    const cevap = await faturaYayinla(istek({ slug: "deneme-vitrin", productIds: ["urun-1"] }));
    const govde = await cevap.json();

    expect(govde.yayinda).toBe(1);
    expect(mocks.publish).toHaveBeenCalledOnce();
  });

  it("başka vitrinin ürünü yayınlanmaz", async () => {
    urunSatiri = null;

    const cevap = await faturaYayinla(istek({ slug: "deneme-vitrin", productIds: ["urun-1"] }));
    const govde = await cevap.json();

    expect(govde.yayinda).toBe(0);
    expect(govde.satirlar[0].sebep).toContain("vitrine ait");
    expect(mocks.publish).not.toHaveBeenCalled();
  });



  it("publish RPC kapıyı kapatırsa taslak kalır ve sebep yazar", async () => {
    mocks.publish.mockResolvedValue({ success: false, hata: "Satış fiyatı girilmedi." });

    const cevap = await faturaYayinla(istek({ slug: "deneme-vitrin", productIds: ["urun-1"] }));
    const govde = await cevap.json();

    expect(govde.yayinda).toBe(0);
    expect(govde.taslak).toBe(1);
    expect(govde.satirlar[0].sebep).toContain("Satış fiyatı");
  });

  it("ürün listesi boşsa 422 döner", async () => {
    const cevap = await faturaYayinla(istek({ slug: "deneme-vitrin", productIds: [] }));

    expect(cevap.status).toBe(422);
    expect(mocks.publish).not.toHaveBeenCalled();
  });
  it("yayındaki üründe güncel firma reddi başarılı yayın diye dönmez", async () => {
    urunSatiri = { ...TASLAK_FATURA_URUNU, is_visible: true };
    mocks.publish.mockResolvedValueOnce({ success: false, hata: "Firma içerik kullanımını reddetti." });
    const body = await (await faturaYayinla(istek({ slug: "deneme-vitrin", productIds: ["urun-1"] }))).json();
    expect(mocks.publish).toHaveBeenCalledOnce();
    expect(body.yayinda).toBe(0);
    expect(body.satirlar[0].sebep).toContain("reddetti");
  });

  it("ilk yayında taslak slug gerçek ada dönüşünce sahip ve cihaz çerezleri yeni slug ile güncellenir", async () => {
    mocks.slugYenile.mockResolvedValueOnce({
      yeniSlug: "casper-porselen-butik",
      editToken: "b".repeat(64),
      userId: null,
    });

    const cevap = await faturaYayinla(istek({ slug: "deneme-vitrin", productIds: ["urun-1"] }));
    const govde = await cevap.json();

    expect(cevap.status).toBe(200);
    expect(govde).toMatchObject({ slug: "casper-porselen-butik", yayinda: 1, taslak: 0 });
    expect(cevap.cookies.get("vixrex_owner_session")?.value).toBe(
      `owner:casper-porselen-butik:${"a".repeat(64)}`,
    );
    expect(cevap.cookies.get("vixrex_guest_device")?.value).toBe(
      `guest:casper-porselen-butik:${"b".repeat(64)}`,
    );
  });

    it("tanışma mağazasında 100 taslak üründen kapasiteye göre ilk 70 ürün görünür yapılır, kalan 30 taslakta kalır", async () => {
    const tanismaStore = {
      ...STORE,
      created_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      premium_expires_at: null,
      plan_tier: null,
    };
    const urunler = Array.from({ length: 100 }, (_, i) => ({
      ...TASLAK_FATURA_URUNU,
      id: `urun-${i + 1}`,
      is_visible: false,
    }));
    const urunMap = new Map(urunler.map((u) => [u.id, u]));
    mocks.admin.mockImplementation(() => ({
      from: vi.fn((tablo: string) => {
        if (tablo === "stores") {
          const single = vi.fn(async () => ({ data: tanismaStore, error: null }));
          const maybeSingle = vi.fn(async () => ({ data: tanismaStore, error: null }));
          return { select: vi.fn(() => ({ eq: vi.fn(() => ({ single, maybeSingle })) })) };
        }
        if (tablo === "products") {
          let secilenId = "";
          let gorunurFiltre = false;
          let countIstendi = false;
          const chain: Record<string, unknown> = {};
          chain.select = vi.fn((_cols?: string, opts?: { count?: string }) => {
            if (opts?.count === "exact") countIstendi = true;
            return chain;
          });
          chain.eq = vi.fn((kolon: string, deger: unknown) => {
            if (kolon === "id") secilenId = String(deger);
            if (kolon === "is_visible" && deger === true) gorunurFiltre = true;
            return chain;
          });
          chain.in = vi.fn(() => chain);
          chain.maybeSingle = vi.fn(async () => ({ data: urunMap.get(secilenId) ?? null, error: null }));
          chain.then = (onFulfilled: (v: unknown) => unknown, onRejected: (r: unknown) => unknown) => {
            if (countIstendi) return Promise.resolve({ data: null, count: 80, error: null }).then(onFulfilled, onRejected);
            if (gorunurFiltre) return Promise.resolve({ data: [], error: null }).then(onFulfilled, onRejected);
            return Promise.resolve({ data: urunler, error: null }).then(onFulfilled, onRejected);
          };
          return chain;
        }
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      }),
    }));
    mocks.publish.mockImplementation(async (args) => ({ success: true, id: String(args.productId) }));

    const cevap = await faturaYayinla(
      istek({ slug: "deneme-vitrin", productIds: urunler.map((u) => u.id) }),
    );
    const govde = await cevap.json();

    expect(cevap.status).toBe(200);
    expect(govde.yayinda).toBe(70);
    expect(govde.taslak).toBe(30);
    expect(mocks.publish).toHaveBeenCalledTimes(70);
  });

    it("tanışma mağazasında 150 görünür ürün zaten dolduğunda 422 URUN_KAPASITESI_DOLDU döner", async () => {
    const tanismaStore = {
      ...STORE,
      created_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      premium_expires_at: null,
      plan_tier: null,
    };
    mocks.admin.mockImplementation(() => ({
      from: vi.fn((tablo: string) => {
        if (tablo === "stores") {
          const single = vi.fn(async () => ({ data: tanismaStore, error: null }));
          const maybeSingle = vi.fn(async () => ({ data: tanismaStore, error: null }));
          return { select: vi.fn(() => ({ eq: vi.fn(() => ({ single, maybeSingle })) })) };
        }
        if (tablo === "products") {
          let countIstendi = false;
          const chain: Record<string, unknown> = {};
          chain.select = vi.fn((_cols?: string, opts?: { count?: string }) => {
            if (opts?.count === "exact") countIstendi = true;
            return chain;
          });
          chain.eq = vi.fn(() => chain);
          chain.in = vi.fn(() => chain);
          chain.then = (onFulfilled: (v: unknown) => unknown, onRejected: (r: unknown) => unknown) => {
            if (countIstendi) return Promise.resolve({ data: null, count: 150, error: null }).then(onFulfilled, onRejected);
            return Promise.resolve({ data: [], error: null }).then(onFulfilled, onRejected);
          };
          return chain;
        }
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      }),
    }));

    const cevap = await faturaYayinla(istek({ slug: "deneme-vitrin", productIds: ["urun-151"] }));
    const govde = await cevap.json();

    expect(cevap.status).toBe(422);
    expect(govde.kod).toBe("URUN_KAPASITESI_DOLDU");
    expect(mocks.publish).not.toHaveBeenCalled();
  });

});

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  kesfetOnbelleginiYenile: vi.fn(),
  vitrinOnbelleginiYenile: vi.fn(),
  notifyIndexNowUrls: vi.fn(async () => ({ sent: true, status: 200, urlCount: 1 })),
  hasGoogleMerchantCredentialsFromEnv: vi.fn(),
  syncStorePublishedCatalogToMerchant: vi.fn(async () => undefined),
  syncPublishedProductsToMerchantFromEnv: vi.fn(async () => undefined),
  vitrinYayinSonrasiSeoVeMerchantTetikle: vi.fn(async () => null),
  otomatikMagazaRehberiSenkronizeEt: vi.fn(async () => null),
  getSupabaseAdmin: vi.fn(),
  revalidateTag: vi.fn(),
  ureticiKurumsalItibarArkaPlandaSenkronla: vi.fn(async () => ({ guncellendi: false })),
}));

vi.mock("next/server", () => ({
  after: (is: () => Promise<void>) => {
    void is();
  },
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
  revalidateTag: mocks.revalidateTag,
  unstable_cache: (yukleyici: () => unknown) => yukleyici,
}));

vi.mock("@/lib/explore", () => ({
  kesfetOnbelleginiYenile: mocks.kesfetOnbelleginiYenile,
}));

vi.mock("@/lib/vitrinYayinDogrula", () => ({
  vitrinOnbelleginiYenile: mocks.vitrinOnbelleginiYenile,
}));

vi.mock("@/lib/indexNow", () => ({
  notifyIndexNowUrls: mocks.notifyIndexNowUrls,
}));

vi.mock("@/lib/googleMerchantLocalInventory", () => ({
  hasGoogleMerchantCredentialsFromEnv: mocks.hasGoogleMerchantCredentialsFromEnv,
  syncStorePublishedCatalogToMerchant: mocks.syncStorePublishedCatalogToMerchant,
  syncPublishedProductsToMerchantFromEnv: mocks.syncPublishedProductsToMerchantFromEnv,
}));

vi.mock("@/lib/vitrinSeoPriz", () => ({
  vitrinYayinSonrasiSeoVeMerchantTetikle: mocks.vitrinYayinSonrasiSeoVeMerchantTetikle,
}));

vi.mock("@/lib/blogAsistan", () => ({
  otomatikMagazaRehberiSenkronizeEt: mocks.otomatikMagazaRehberiSenkronizeEt,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

vi.mock("@/lib/ureticiKurumsalItibarPriz", () => ({
  ureticiKurumsalItibarArkaPlandaSenkronla: mocks.ureticiKurumsalItibarArkaPlandaSenkronla,
}));

import {
  etkilenenYerelSayfaYollariniCikar,
  triggerEsnafKurumsalYayinOtomasyonu,
} from "@/lib/esnafYayinOtomasyonu";

type Satir = Record<string, unknown>;

function adminKur(opts: { store?: Satir | null; products?: Satir[] }) {
  const store = Object.prototype.hasOwnProperty.call(opts, "store")
    ? opts.store
    : {
        id: "store-1",
        slug: "magaza-1",
        is_published: true,
        is_demo: false,
        district_name: "Ümraniye",
        google_store_code: "VIXREX-1",
      };
  const products = opts.products ?? [];
  const admin = {
    from: (tablo: string) => {
      const z: Record<string, unknown> = {};
      const durum: { eq: Array<[string, unknown]> } = { eq: [] };
      z.select = () => z;
      z.eq = (alan: string, deger: unknown) => {
        durum.eq.push([alan, deger]);
        return z;
      };
      z.in = () => z;
      z.maybeSingle = async () => {
        if (tablo === "stores") return { data: store, error: null };
        return { data: null, error: null };
      };
      z.then = (basari: never, hata: never) => {
        if (tablo === "products") {
          return Promise.resolve({ data: products, error: null }).then(basari, hata);
        }
        return Promise.resolve({ data: [], error: null }).then(basari, hata);
      };
      return z;
    },
  };
  return admin;
}

async function bekle() {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((coz) => setTimeout(coz, 0));
}

describe("etkilenenYerelSayfaYollariniCikar", () => {
  it("ilce ve marka sluglarini deterministik cikarir ve dogrulanmis marka varken dogrulanmamis markayi dislar", () => {
    const yollar = etkilenenYerelSayfaYollariniCikar("Ümraniye", [
      { name: "Çorap", slug: "corap", brand: "Penti", source_type: "invoice", fatura_kanit: { satirId: "1" } },
      { name: "Külotlu", slug: "kulotlu", brand: "Penti", source_type: "invoice", fatura_kanit: { satirId: "2" } },
      { name: "Tayt", slug: "tayt", brand: "Dore", source_type: "manual", fatura_kanit: null },
      { name: "Adsiz", slug: "", brand: "Bos", source_type: "invoice", fatura_kanit: { satirId: "3" } },
    ]);
    expect(yollar).toEqual([
      "/kesfet/yerel/umraniye/penti",
    ]);
  });

  it("ilce yoksa bos doner", () => {
    expect(etkilenenYerelSayfaYollariniCikar("", [{ name: "A", slug: "a", brand: "Penti", source_type: "invoice" }])).toEqual([]);
  });
});

describe("triggerEsnafKurumsalYayinOtomasyonu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hasGoogleMerchantCredentialsFromEnv.mockReturnValue(true);
  });

  it("yeni vitrin kurulumu sonrasi cache, yerel yol, indexnow, merchant ve seo prizini tetikler", async () => {
    const admin = adminKur({
      store: {
        id: "store-1",
        slug: "aksakal-giyim",
        is_published: true,
        is_demo: false,
        district_name: "Ümraniye",
        google_store_code: "VIXREX-1",
      },
      products: [
        { id: "p1", slug: "corap", name: "Çorap", brand: "Penti", source_type: "invoice", fatura_kanit: { ok: true }, price_amount: 100, price_text: "100", currency: "TRY", image_urls: ["x"], stock_quantity: 1, stock_status: "in_stock" },
      ],
    });

    const sonuc = await triggerEsnafKurumsalYayinOtomasyonu({
      storeId: "store-1",
      slug: "aksakal-giyim",
      triggerAiSeoPriz: true,
      syncFullMerchantCatalog: true,
      admin: admin as never,
    });
    await bekle();

    expect(sonuc.demoMu).toBe(false);
    expect(sonuc.yayindaMi).toBe(true);
    expect(sonuc.localPaths).toEqual(["/kesfet/yerel/umraniye/penti"]);
    expect(sonuc.indexNowPaths).toContain("/v/aksakal-giyim");
    expect(sonuc.indexNowPaths).toContain("/v/aksakal-giyim/urun/corap");
    expect(sonuc.indexNowPaths).toContain("/kesfet/yerel/umraniye/penti");
    expect(mocks.vitrinOnbelleginiYenile).toHaveBeenCalledWith("aksakal-giyim");
    expect(mocks.kesfetOnbelleginiYenile).toHaveBeenCalled();
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/v/aksakal-giyim");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/sitemap.xml");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/llms.txt");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/feeds/merchant.xml");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/kesfet/yerel/umraniye/penti");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/marka");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/marka/penti");
    expect(sonuc.indexNowPaths).toContain("/marka");
    expect(sonuc.indexNowPaths).toContain("/marka/penti");
    expect(mocks.syncStorePublishedCatalogToMerchant).toHaveBeenCalledTimes(1);
    expect(mocks.notifyIndexNowUrls).toHaveBeenCalledTimes(1);
    expect(mocks.vitrinYayinSonrasiSeoVeMerchantTetikle).toHaveBeenCalledWith({
      admin,
      storeId: "store-1",
      slug: "aksakal-giyim",
      syncFullMerchantCatalog: false,
    });
    expect(mocks.otomatikMagazaRehberiSenkronizeEt).toHaveBeenCalledWith({
      admin,
      storeId: "store-1",
      slug: "aksakal-giyim",
    });
  });

  it("fatura urun yayini secilen urunleri merchant ve indexnowa tasir", async () => {
    const admin = adminKur({
      store: {
        id: "store-2",
        slug: "butik",
        is_published: true,
        is_demo: false,
        district_name: "Kadıköy",
        google_store_code: "VIXREX-2",
      },
      products: [
        { id: "p1", slug: "elbise", name: "Elbise", brand: "Tutku", source_type: "invoice", fatura_kanit: { ok: true }, price_amount: 100, price_text: "100", currency: "TRY", image_urls: ["x"], stock_quantity: 1, stock_status: "in_stock" },
        { id: "p2", slug: "etek", name: "Etek", brand: "Tutku", source_type: "invoice", fatura_kanit: { ok: true }, price_amount: 100, price_text: "100", currency: "TRY", image_urls: ["x"], stock_quantity: 1, stock_status: "in_stock" },
      ],
    });

    const sonuc = await triggerEsnafKurumsalYayinOtomasyonu({
      storeId: "store-2",
      slug: "butik",
      previousSlug: "eski-butik",
      publishedProductIds: ["p2"],
      triggerAiSeoPriz: true,
      syncFullMerchantCatalog: false,
      admin: admin as never,
    });
    await bekle();

    expect(sonuc.indexNowPaths).toContain("/v/butik/urun/etek");
    expect(sonuc.indexNowPaths).not.toContain("/v/butik/urun/elbise");
    expect(mocks.vitrinOnbelleginiYenile).toHaveBeenCalledWith("butik");
    expect(mocks.vitrinOnbelleginiYenile).toHaveBeenCalledWith("eski-butik");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/v/eski-butik");
    expect(mocks.syncStorePublishedCatalogToMerchant).not.toHaveBeenCalled();
    expect(mocks.syncPublishedProductsToMerchantFromEnv).toHaveBeenCalledTimes(1);
    const merchantArg = (mocks.syncPublishedProductsToMerchantFromEnv.mock.calls as unknown[][])[0]?.[0] as { products: Array<{ id: string }> };
    expect(merchantArg.products.map((p) => p.id)).toEqual(["p2"]);
    expect(mocks.vitrinYayinSonrasiSeoVeMerchantTetikle).toHaveBeenCalledTimes(1);
  });

  it("demo magazada indexnow merchant ve ai prizini tetiklemez", async () => {
    const admin = adminKur({
      store: {
        id: "store-demo",
        slug: "demo-magaza",
        is_published: true,
        is_demo: true,
        district_name: "Ümraniye",
        google_store_code: null,
      },
      products: [
        { id: "p1", slug: "urun", name: "Ürün", brand: "Marka", source_type: "invoice", fatura_kanit: { ok: true } },
      ],
    });

    const sonuc = await triggerEsnafKurumsalYayinOtomasyonu({
      storeId: "store-demo",
      slug: "demo-magaza",
      triggerAiSeoPriz: true,
      syncFullMerchantCatalog: true,
      admin: admin as never,
    });
    await bekle();

    expect(sonuc.demoMu).toBe(true);
    expect(sonuc.indexNowPaths).toEqual([]);
    expect(sonuc.localPaths).toEqual([]);
    expect(mocks.notifyIndexNowUrls).not.toHaveBeenCalled();
    expect(mocks.syncStorePublishedCatalogToMerchant).not.toHaveBeenCalled();
    expect(mocks.syncPublishedProductsToMerchantFromEnv).not.toHaveBeenCalled();
    expect(mocks.vitrinYayinSonrasiSeoVeMerchantTetikle).not.toHaveBeenCalled();
    expect(mocks.vitrinOnbelleginiYenile).toHaveBeenCalledWith("demo-magaza");
    expect(mocks.kesfetOnbelleginiYenile).toHaveBeenCalled();
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/v/demo-magaza");
  });

  it("yayinli olmayan magazada dis tetiklemeleri yapmaz", async () => {
    const admin = adminKur({
      store: {
        id: "store-3",
        slug: "taslak",
        is_published: false,
        is_demo: false,
        district_name: "Ümraniye",
      },
      products: [],
    });

    const sonuc = await triggerEsnafKurumsalYayinOtomasyonu({
      storeId: "store-3",
      slug: "taslak",
      triggerAiSeoPriz: true,
      syncFullMerchantCatalog: true,
      admin: admin as never,
    });
    await bekle();

    expect(sonuc.yayindaMi).toBe(false);
    expect(mocks.notifyIndexNowUrls).not.toHaveBeenCalled();
    expect(mocks.syncStorePublishedCatalogToMerchant).not.toHaveBeenCalled();
    expect(mocks.vitrinYayinSonrasiSeoVeMerchantTetikle).not.toHaveBeenCalled();
  });

  it("ai seo priz kapaliysa kota koruyan tetikleyiciyi cagirmadan cache ve pingleri tamamlar", async () => {
    const admin = adminKur({
      store: {
        id: "store-4",
        slug: "magaza-4",
        is_published: true,
        is_demo: false,
        district_name: "Şişli",
        google_store_code: "VIXREX-4",
      },
      products: [
        { id: "p1", slug: "mont", name: "Mont", brand: "Koton", source_type: "invoice", fatura_kanit: { ok: true }, price_amount: 100, price_text: "100", currency: "TRY", image_urls: ["x"], stock_quantity: 1, stock_status: "in_stock" },
      ],
    });

    await triggerEsnafKurumsalYayinOtomasyonu({
      storeId: "store-4",
      slug: "magaza-4",
      triggerAiSeoPriz: false,
      syncFullMerchantCatalog: false,
      admin: admin as never,
    });
    await bekle();

    expect(mocks.vitrinYayinSonrasiSeoVeMerchantTetikle).not.toHaveBeenCalled();
    expect(mocks.otomatikMagazaRehberiSenkronizeEt).not.toHaveBeenCalled();
    expect(mocks.notifyIndexNowUrls).toHaveBeenCalledTimes(1);
  });

  it("triggerAiSeoPriz aktifken SEO prizi ve otomatik rehber kullanimOzeti degerlerini bellekte birlestirir ancak cift sayim onlemek icin audit_logs icine ikinci ozet satiri yazmaz", async () => {
    const auditLogs: Array<Record<string, unknown>> = [];
    const baseAdmin = adminKur({
      store: {
        id: "store-5",
        slug: "magaza-5",
        is_published: true,
        is_demo: false,
        district_name: "Kadıköy",
        google_store_code: "VIXREX-5",
      },
      products: [
        { id: "p1", slug: "mont", name: "Mont", brand: "Koton", source_type: "invoice", fatura_kanit: { ok: true }, price_amount: 100, price_text: "100", currency: "TRY", image_urls: ["x"], stock_quantity: 1, stock_status: "in_stock" },
      ],
    });
    const admin = {
      from: (tablo: string) => {
        if (tablo === "audit_logs") {
          return {
            insert: async (satir: Record<string, unknown>) => {
              auditLogs.push(satir);
              return { error: null };
            },
          };
        }
        return baseAdmin.from(tablo);
      },
    };
    mocks.vitrinYayinSonrasiSeoVeMerchantTetikle.mockResolvedValueOnce({
      magazaAlanlari: ["hero_badge"],
      makaleSayisi: 1,
      urunSayisi: 1,
      taslakDegisiklikleri: {},
      makaleSlug: "rehber-1",
      kullanimOzeti: {
        model: "gemini-4-hydrogen",
        girdiToken: 2000,
        onbellekGirdiToken: 0,
        ciktiToken: 500,
        akilToken: 100,
        toplamToken: 2600,
        aramaSorguSayisi: 1,
        tokenMaliyetiUsd: 0.0075,
        aramaMaliyetiUsd: 0.014,
        toplamMaliyetUsd: 0.0215,
        maliyetUsd: 0.0215,
        sureMs: 420,
        kaydedildiAt: "2026-12-25T10:00:00.000Z",
      },
    } as never);
    mocks.otomatikMagazaRehberiSenkronizeEt.mockResolvedValueOnce({
      slug: "rehber-2",
      islem: "eklendi",
      seoScore: 95,
      kullanimOzeti: {
        model: "gemini-4-hydrogen",
        girdiToken: 1000,
        onbellekGirdiToken: 0,
        ciktiToken: 500,
        akilToken: 0,
        toplamToken: 1500,
        aramaSorguSayisi: 0,
        tokenMaliyetiUsd: 0.00525,
        aramaMaliyetiUsd: 0,
        toplamMaliyetUsd: 0.00525,
        maliyetUsd: 0.00525,
        sureMs: 310,
        kaydedildiAt: "2026-12-25T10:00:01.000Z",
      },
    } as never);

    const sonuc = await triggerEsnafKurumsalYayinOtomasyonu({
      storeId: "store-5",
      slug: "magaza-5",
      triggerAiSeoPriz: true,
      syncFullMerchantCatalog: false,
      admin: admin as never,
    });
    await bekle();

    expect(sonuc.kullanimOzeti).toMatchObject({
      model: "gemini-4-hydrogen",
      girdiToken: 3000,
      ciktiToken: 1000,
      akilToken: 100,
      toplamToken: 4100,
      aramaSorguSayisi: 1,
      tokenMaliyetiUsd: 0.01275,
      aramaMaliyetiUsd: 0.014,
      toplamMaliyetUsd: 0.02675,
      maliyetUsd: 0.02675,
      sureMs: 730,
    });
    expect(auditLogs).toHaveLength(0);
  });

  it("gerçek yayındaki mağazada en fazla 3 tekil fatura markası için arka plan itibar senkronu çalıştırır ve güncellenince revalidatePath + revalidateTag çağırır", async () => {
    mocks.ureticiKurumsalItibarArkaPlandaSenkronla.mockResolvedValue({ guncellendi: true });
    const admin = adminKur({
      store: {
        id: "store-6",
        slug: "magaza-6",
        name: "Mağaza 6",
        is_published: true,
        is_demo: false,
        district_name: "Kadıköy",
        province_name: "İstanbul",
      },
      products: [
        { id: "p1", slug: "u1", name: "Ürün 1", brand: "Bosch", source_type: "invoice", fatura_kanit: { ok: true }, image_urls: ["x"] },
        { id: "p2", slug: "u2", name: "Ürün 2", brand: "Makita", source_type: "invoice", fatura_kanit: { ok: true }, image_urls: ["x"] },
        { id: "p3", slug: "u3", name: "Ürün 3", brand: "DeWalt", source_type: "invoice", fatura_kanit: { ok: true }, image_urls: ["x"] },
        { id: "p4", slug: "u4", name: "Ürün 4", brand: "İzeltaş", source_type: "invoice", fatura_kanit: { ok: true }, image_urls: ["x"] },
        { id: "p5", slug: "u5", name: "Ürün 5", brand: "ManuelMarka", source_type: "manual", fatura_kanit: null, image_urls: ["x"] },
      ],
    });

    await triggerEsnafKurumsalYayinOtomasyonu({
      storeId: "store-6",
      slug: "magaza-6",
      triggerAiSeoPriz: false,
      syncFullMerchantCatalog: false,
      admin: admin as never,
    });
    await bekle();

    expect(mocks.ureticiKurumsalItibarArkaPlandaSenkronla).toHaveBeenCalledTimes(3);
    const islenenMarkalar = (mocks.ureticiKurumsalItibarArkaPlandaSenkronla.mock.calls as unknown[][]).map(
      (c) => (c[0] as { markaSlug: string }).markaSlug,
    );
    expect(islenenMarkalar).not.toContain("manuelmarka");
    for (const markaSlug of islenenMarkalar) {
      expect(mocks.revalidatePath).toHaveBeenCalledWith(`/marka/${markaSlug}`);
    }
    expect(mocks.revalidateTag).toHaveBeenCalledWith("marka-dizini", { expire: 0 });
  });

  it("negatif: test/deneme mağazasında arka plan üretici marka itibar senkronu çalıştırılmaz", async () => {
    const admin = adminKur({
      store: {
        id: "store-test-1",
        slug: "test-magaza-1",
        name: "Test Mağaza",
        is_published: true,
        is_demo: false,
        district_name: "Kadıköy",
        province_name: "İstanbul",
      },
      products: [
        { id: "p1", slug: "u1", name: "Ürün 1", brand: "Bosch", source_type: "invoice", fatura_kanit: { ok: true }, image_urls: ["x"] },
      ],
    });

    await triggerEsnafKurumsalYayinOtomasyonu({
      storeId: "store-test-1",
      slug: "test-magaza-1",
      triggerAiSeoPriz: false,
      syncFullMerchantCatalog: false,
      admin: admin as never,
    });
    await bekle();

    expect(mocks.ureticiKurumsalItibarArkaPlandaSenkronla).not.toHaveBeenCalled();
  });
});

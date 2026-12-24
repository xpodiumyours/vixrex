import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  kesfetOnbelleginiYenile: vi.fn(),
  vitrinOnbelleginiYenile: vi.fn(),
  notifyIndexNowUrls: vi.fn(async () => ({ sent: true, status: 200, urlCount: 1 })),
  hasGoogleMerchantCredentialsFromEnv: vi.fn(),
  syncStorePublishedCatalogToMerchant: vi.fn(async () => ({
    attempted: 1,
    synced: 1,
  })),
  syncPublishedProductsToMerchantFromEnv: vi.fn(async () => ({
    attempted: 1,
    synced: 1,
  })),
  hasSearchConsoleCredentialsFromEnv: vi.fn(),
  searchConsoleSiteHaritasiBildir: vi.fn<
    () => Promise<{ ok: true; status: number } | { ok: false; sebep: string; status: number } | null>
  >(async () => ({ ok: true, status: 204 })),
  vitrinYayinSonrasiSeoVeMerchantTetikle: vi.fn(async () => null),
  getSupabaseAdmin: vi.fn(),
}));

vi.mock("next/server", () => ({
  after: (is: () => Promise<void>) => {
    void is();
  },
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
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

vi.mock("@/lib/searchConsolePriz", () => ({
  hasSearchConsoleCredentialsFromEnv: mocks.hasSearchConsoleCredentialsFromEnv,
  searchConsoleSiteHaritasiBildir: mocks.searchConsoleSiteHaritasiBildir,
}));

vi.mock("@/lib/vitrinSeoPriz", () => ({
  vitrinYayinSonrasiSeoVeMerchantTetikle: mocks.vitrinYayinSonrasiSeoVeMerchantTetikle,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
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
    mocks.hasSearchConsoleCredentialsFromEnv.mockReturnValue(true);
  });

  it("yeni vitrin kurulumu sonrasi cache, yerel yol, indexnow, merchant, search console ve seo prizini tetikler", async () => {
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
    expect(sonuc.indexNowPaths).toContain("/v/aksakal-giyim/hakkimizda");
    expect(sonuc.indexNowPaths).toContain("/v/aksakal-giyim/sss");
    expect(sonuc.indexNowPaths).toContain("/v/aksakal-giyim/urun/corap");
    expect(sonuc.indexNowPaths).toContain("/kesfet/yerel/umraniye/penti");
    expect(sonuc.indexNowPaths).toContain("/kesfet/yerel/marka/penti");
    expect(mocks.vitrinOnbelleginiYenile).toHaveBeenCalledWith("aksakal-giyim");
    expect(mocks.kesfetOnbelleginiYenile).toHaveBeenCalled();
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/v/aksakal-giyim");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/sitemap.xml");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/llms.txt");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/feeds/merchant.xml");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/kesfet/yerel/umraniye/penti");
    expect(mocks.syncStorePublishedCatalogToMerchant).toHaveBeenCalledTimes(1);
    expect(mocks.searchConsoleSiteHaritasiBildir).toHaveBeenCalledTimes(2);
    expect(mocks.notifyIndexNowUrls).toHaveBeenCalledTimes(1);
    expect(mocks.vitrinYayinSonrasiSeoVeMerchantTetikle).toHaveBeenCalledWith({
      admin,
      storeId: "store-1",
      slug: "aksakal-giyim",
      syncFullMerchantCatalog: false,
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
    expect(mocks.searchConsoleSiteHaritasiBildir).not.toHaveBeenCalled();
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
    expect(mocks.searchConsoleSiteHaritasiBildir).not.toHaveBeenCalled();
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
    expect(mocks.notifyIndexNowUrls).toHaveBeenCalledTimes(1);
  });

  it("merchant kismi hatasini ve search console sitemap basarisizligini sessizce yutmaz", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.syncStorePublishedCatalogToMerchant.mockResolvedValueOnce({
      attempted: 3,
      synced: 1,
    });
    mocks.searchConsoleSiteHaritasiBildir.mockResolvedValueOnce({
      ok: false as never,
      sebep: "http_hatasi" as never,
      status: 503,
    });

    const admin = adminKur({
      store: {
        id: "store-uyari",
        slug: "uyari-magaza",
        is_published: true,
        is_demo: false,
        district_name: "Ümraniye",
        google_store_code: "VIXREX-UYARI",
      },
      products: [
        { id: "p1", slug: "corap", name: "Çorap", brand: "Penti", source_type: "invoice", fatura_kanit: { ok: true } },
      ],
    });

    await triggerEsnafKurumsalYayinOtomasyonu({
      storeId: "store-uyari",
      slug: "uyari-magaza",
      triggerAiSeoPriz: false,
      syncFullMerchantCatalog: true,
      admin: admin as never,
    });
    await bekle();

    expect(warnSpy).toHaveBeenCalledWith(
      "[esnafYayinOtomasyonu] merchant senkron kismi/hata durumu:",
      expect.objectContaining({
        storeId: "store-uyari",
        attempted: 3,
        synced: 1,
        failed: 2,
      }),
    );
    expect(warnSpy).toHaveBeenCalledWith(
      "[esnafYayinOtomasyonu] search console sitemap bildirimi basarisiz:",
      expect.objectContaining({
        sebep: "http_hatasi",
        status: 503,
      }),
    );
    warnSpy.mockRestore();
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  bedensizTemizUrunAdi,
  deterministikVaryantId,
  faturaBedenGrupAnahtari,
  faturaVaryantiOlustur,
  faturaVaryantlariniBirlestir,
  kokModelKoduCoz,
} from "@/lib/faturaKokModel";
import { googleKartlariniSatirlaraCevir } from "@/lib/faturaArkaPlanIslemi";
import {
  faturaSatirlarinaKarUygula,
  faturaSatirlariniGrupla,
  grupEksikleriVeAdayi,
  paraYaz,
  type SatirDurumu,
} from "@/components/owner/faturaTezgahYardimcilari";
import type { GoogleFaturaUrunKarti } from "@/lib/faturaPriz";

const mocks = vi.hoisted(() => ({
  updateRichCoreProduct: vi.fn(),
  stateIndex: 0,
  stateValues: {} as Record<number, unknown>,
  cookiesGet: vi.fn(() => "owner-cookie"),
  verifyOwner: vi.fn(() => ({ storeId: "store-1" })),
  adminFrom: vi.fn(),
  adminRpc: vi.fn(),
  save: vi.fn(),
  dogrula: vi.fn(),
  publishProduct: vi.fn(async () => ({ success: true, id: "urun-beyaz" })),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      const idx = mocks.stateIndex++;
      return actual.useState(Object.hasOwn(mocks.stateValues, idx) ? mocks.stateValues[idx] : initial);
    },
  };
});

vi.mock("@/lib/productCoreServer", () => ({
  createRichCoreProduct: vi.fn(),
  updateRichCoreProduct: mocks.updateRichCoreProduct,
  publishInvoiceProduct: mocks.publishProduct,
}));

vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: vi.fn(async () => true),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: mocks.cookiesGet })),
}));

vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: mocks.verifyOwner,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({ from: mocks.adminFrom, rpc: mocks.adminRpc }),
}));

vi.mock("@/lib/faturaGorsel", () => ({
  sayfaGorselAlanAdlari: async () => [],
  kaynakGorselleriniHazirla: async (args: { adaylar: string[]; kaynakSayfa: string }) => ({
    gorseller: args.adaylar.map((adres) => ({
      url: adres,
      kaynakGorsel: adres,
      kaynakSayfa: args.kaynakSayfa,
      genislik: 1200,
      yukseklik: 1200,
    })),
    reddedilenler: [],
    altyapiSorunu: false,
  }),
}));

import { ayniUrunMu, faturaUrununuKaydet } from "@/lib/faturaUrunBaglantisi";
import InvoiceToProducts, {
  faturaSatiriDurumunuHazirla,
  fiyatiGirilenKartlariYayinlaAkisi,
} from "@/components/owner/InvoiceToProducts";
import { kartDegerlendir } from "@/lib/faturaKartDurumu";

function googleKart(fazla: Partial<GoogleFaturaUrunKarti>): GoogleFaturaUrunKarti {
  return {
    row_id: "1",
    title: "Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet XXL",
    brand: "Ceylanoğlu",
    model: "167-1-XXL",
    barcode: null,
    variant: "Beyaz",
    size: "XXL",
    quantity: 3,
    unit: "adet",
    unit_price: 81,
    category: "Kadın İç Giyim",
    short_description: "Ribana saten askılı atlet",
    official_domain: "ceylanoglu.com.tr",
    official_product_url: "https://www.ceylanoglu.com.tr/urun/167-1",
    selected_image_url: "https://www.ceylanoglu.com.tr/img/167-1-beyaz.jpg",
    image_urls: ["https://www.ceylanoglu.com.tr/img/167-1-beyaz.jpg"],
    grounding_sources: ["https://www.ceylanoglu.com.tr/urun/167-1"],
    ...fazla,
  };
}

function altiSatirliFatura(): SatirDurumu[] {
  const hamlar = googleKartlariniSatirlaraCevir([
    googleKart({ row_id: "1", model: "167-1-XXL", size: "XXL", unit_price: 81, title: "Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet XXL" }),
    googleKart({ row_id: "2", model: "167-1-XL", size: "XL", unit_price: 77, title: "Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet XL" }),
    googleKart({ row_id: "3", model: "167-1-L", size: "L", unit_price: 73, title: "Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet L" }),
    googleKart({
      row_id: "4",
      model: "167-1-XXL",
      variant: "Siyah",
      size: "XXL",
      quantity: 1,
      unit_price: 81,
      title: "Ceylanoğlu Siyah Ribana Kadın Saten Geniş Askılı Atlet XXL",
      selected_image_url: "https://www.ceylanoglu.com.tr/img/167-1-siyah.jpg",
      image_urls: ["https://www.ceylanoglu.com.tr/img/167-1-siyah.jpg"],
    }),
    googleKart({
      row_id: "5",
      model: "328-1-6",
      variant: "Pembe",
      size: "6 Yaş",
      quantity: 2,
      unit_price: 120,
      title: "Ceylanoğlu Kız Çocuk Takım 6 Yaş",
      official_product_url: "https://www.ceylanoglu.com.tr/urun/328-1",
      selected_image_url: "https://www.ceylanoglu.com.tr/img/328-1.jpg",
      image_urls: ["https://www.ceylanoglu.com.tr/img/328-1.jpg"],
    }),
    googleKart({
      row_id: "6",
      model: "329-1-9",
      variant: "Pembe",
      size: "9 Yaş",
      quantity: 2,
      unit_price: 130,
      title: "Ceylanoğlu Erkek Çocuk Takım 9 Yaş",
      official_product_url: "https://www.ceylanoglu.com.tr/urun/329-1",
      selected_image_url: "https://www.ceylanoglu.com.tr/img/329-1.jpg",
      image_urls: ["https://www.ceylanoglu.com.tr/img/329-1.jpg"],
    }),
  ]);
  return hamlar.map((s) => faturaSatiriDurumunuHazirla(s, ""));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.stateIndex = 0;
  mocks.stateValues = {};
  mocks.updateRichCoreProduct.mockResolvedValue(undefined);
});

describe("5-şartlı kök model ve beden birleştirme motoru", () => {
  it("kokModelKoduCoz yalnızca kendi beden ekini soyar, farklı kodları asla bozmaz", () => {
    expect(kokModelKoduCoz("167-1-XXL", "XXL")).toBe("167-1");
    expect(kokModelKoduCoz("167-1-XL", "XL")).toBe("167-1");
    expect(kokModelKoduCoz("167-1-L", "L")).toBe("167-1");
    expect(kokModelKoduCoz("328-1-6", "6")).toBe("328-1");
    expect(kokModelKoduCoz("328-1-6", "6 Yaş")).toBe("328-1");
    expect(kokModelKoduCoz("329-1-9", "9 Yaş")).toBe("329-1");

    expect(kokModelKoduCoz("167-1-XL", "L")).toBe("167-1-XL");
    expect(kokModelKoduCoz("328", "8")).toBe("328");
    expect(kokModelKoduCoz("328-1", "XXL")).toBe("328-1");
    expect(kokModelKoduCoz("XXL", "XXL")).toBe("XXL");
    expect(kokModelKoduCoz("", "XXL")).toBe("");
  });

  it("bedensizTemizUrunAdi yalnızca satırın kendi son beden ekini temizler, rengi ve litre ölçüsünü korur", () => {
    expect(bedensizTemizUrunAdi("Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet XXL", "XXL"))
      .toBe("Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet");
    expect(bedensizTemizUrunAdi("Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet (XXL)", "XXL"))
      .toBe("Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet");
    expect(bedensizTemizUrunAdi("Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet - XL", "XL"))
      .toBe("Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet");

    expect(bedensizTemizUrunAdi("Ceylanoğlu Beyaz Atlet XXL", "XL")).toBe("Ceylanoğlu Beyaz Atlet XXL");
    expect(bedensizTemizUrunAdi("Pınar Yağlı Süt 1 L", "L")).toBe("Pınar Yağlı Süt 1 L");
  });

  it("faturaBedenGrupAnahtari 5 şarttan biri bile eksik/farklıysa birleştirmez", () => {
    const temel = {
      model: "167-1-XXL",
      ad: "Ceylanoğlu Beyaz Atlet XXL",
      varyant: "Beyaz",
      beden: "XXL",
      marka: "Ceylanoğlu",
      katalog: {
        kaynakFirma: "Ceylanoğlu",
        marka: "Ceylanoğlu",
        resmiAd: "Ceylanoğlu Beyaz Atlet XXL",
        kaynak: "https://www.ceylanoglu.com.tr/urun/167-1?utm_source=test",
      },
    };
    const kardesXL = {
      ...temel,
      model: "167-1-XL",
      beden: "XL",
      ad: "Ceylanoğlu Beyaz Atlet XL",
      katalog: {
        ...temel.katalog,
        resmiAd: "Ceylanoğlu Beyaz Atlet XL",
        kaynak: "https://ceylanoglu.com.tr/urun/167-1/",
      },
    };
    expect(faturaBedenGrupAnahtari(temel)).not.toBeNull();
    expect(faturaBedenGrupAnahtari(temel)).toBe(faturaBedenGrupAnahtari(kardesXL));

    expect(faturaBedenGrupAnahtari({ ...temel, beden: "" })).toBeNull();
    expect(faturaBedenGrupAnahtari({ ...temel, beden: "Standart" })).toBeNull();
    expect(faturaBedenGrupAnahtari({ ...temel, beden: "Tek Beden" })).toBeNull();

    expect(faturaBedenGrupAnahtari({ ...temel, marka: "", katalog: { ...temel.katalog, marka: "", kaynakFirma: "" } })).toBeNull();

    expect(faturaBedenGrupAnahtari(temel)).not.toBe(
      faturaBedenGrupAnahtari({ ...temel, varyant: "Siyah" }),
    );
    expect(faturaBedenGrupAnahtari(temel)).not.toBe(
      faturaBedenGrupAnahtari({ ...temel, varyant: "" }),
    );

    expect(
      faturaBedenGrupAnahtari({
        ...temel,
        model: "328-1-6",
        beden: "6 Yaş",
        katalog: { ...temel.katalog, kaynak: "https://ceylanoglu.com.tr/urun/328" },
      }),
    ).not.toBe(
      faturaBedenGrupAnahtari({
        ...temel,
        model: "329-1-9",
        beden: "9 Yaş",
        katalog: { ...temel.katalog, kaynak: "https://ceylanoglu.com.tr/urun/328" },
      }),
    );

    expect(faturaBedenGrupAnahtari(temel)).not.toBe(
      faturaBedenGrupAnahtari({ ...temel, model: "" }),
    );

    expect(faturaBedenGrupAnahtari(temel)).not.toBe(
      faturaBedenGrupAnahtari({
        ...temel,
        katalog: { ...temel.katalog, kaynak: "https://ceylanoglu.com.tr/urun/baska" },
      }),
    );
    expect(faturaBedenGrupAnahtari(temel)).not.toBe(
      faturaBedenGrupAnahtari({
        ...temel,
        katalog: null,
      }),
    );

    const modelsizA = {
      model: "",
      ad: "Keten Gömlek L",
      varyant: "Beyaz",
      beden: "L",
      marka: "Mavi",
      katalog: { kaynakFirma: "Mavi", marka: "Mavi", resmiAd: "Keten Gömlek L", kaynak: "https://mavi.com/keten" },
    };
    const modelsizB = {
      ...modelsizA,
      ad: "Keten Gömlek XL",
      beden: "XL",
      katalog: { ...modelsizA.katalog, resmiAd: "Keten Gömlek XL" },
    };
    expect(faturaBedenGrupAnahtari(modelsizA)).toBe(faturaBedenGrupAnahtari(modelsizB));
    expect(faturaBedenGrupAnahtari(modelsizA)).not.toBe(
      faturaBedenGrupAnahtari({ ...modelsizB, ad: "Pamuk Gömlek XL", katalog: { ...modelsizB.katalog, resmiAd: "Pamuk Gömlek XL" } }),
    );
  });

  it("deterministikVaryantId ve faturaVaryantlariniBirlestir aynı (renk, beden) stoklarını toplar", () => {
    expect(deterministikVaryantId("Beyaz", "XXL")).toBe("iv-beyaz-xxl");
    expect(deterministikVaryantId("Ekru", "6 Yaş")).toBe("iv-ekru-6-yas");

    const birlesen = faturaVaryantlariniBirlestir(
      [faturaVaryantiOlustur({ renk: "Beyaz", beden: "L", model: "167-1-L", stok: 3 })],
      [
        faturaVaryantiOlustur({ renk: "Beyaz", beden: "L", model: "167-1-L", stok: 2 }),
        faturaVaryantiOlustur({ renk: "Beyaz", beden: "XL", model: "167-1-XL", stok: 4 }),
      ],
    );
    expect(birlesen).toHaveLength(2);
    expect(birlesen.find((v) => v.options.size === "L")?.stockQuantity).toBe(5);
    expect(birlesen.find((v) => v.options.size === "XL")?.stockQuantity).toBe(4);
  });
});

describe("googleKartlariniSatirlaraCevir ve faturaUrunBaglantisi çoklu ay senaryosu", () => {
  it("6 fatura satırını ham satır sayısını koruyarak gruplar, canonicalRowId ve 3 beden varyantını yazar", () => {
    const satirlar = googleKartlariniSatirlaraCevir([
      googleKart({ row_id: "1", model: "167-1-XXL", size: "XXL", unit_price: 81 }),
      googleKart({ row_id: "2", model: "167-1-XL", size: "XL", unit_price: 77, title: "Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet XL" }),
      googleKart({ row_id: "3", model: "167-1-L", size: "L", unit_price: 73, title: "Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet L" }),
      googleKart({ row_id: "4", model: "167-1-XXL", variant: "Siyah", size: "XXL", quantity: 1, title: "Ceylanoğlu Siyah Ribana Kadın Saten Geniş Askılı Atlet XXL" }),
      googleKart({ row_id: "5", model: "328-1-6", variant: "Pembe", size: "6 Yaş", quantity: 2, title: "Ceylanoğlu Kız Çocuk Takım 6 Yaş", official_product_url: "https://www.ceylanoglu.com.tr/urun/328-1" }),
      googleKart({ row_id: "6", model: "329-1-9", variant: "Pembe", size: "9 Yaş", quantity: 2, title: "Ceylanoğlu Erkek Çocuk Takım 9 Yaş", official_product_url: "https://www.ceylanoglu.com.tr/urun/329-1" }),
    ]);

    expect(satirlar).toHaveLength(6);
    expect(satirlar[0].duplicateGroup).toBeTruthy();
    expect(satirlar[0].canonicalRowId).toBeNull();
    expect(satirlar[1].duplicateGroup).toBe(satirlar[0].duplicateGroup);
    expect(satirlar[1].canonicalRowId).toBe("1");
    expect(satirlar[2].canonicalRowId).toBe("1");
    expect(satirlar[0].katalog?.resmiAd).toBe("Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet");
    expect(satirlar[0].katalog?.urunVaryantlari?.map((v) => v.id)).toEqual([
      "iv-beyaz-xxl",
      "iv-beyaz-xl",
      "iv-beyaz-l",
    ]);

    expect(satirlar[3].duplicateGroup).toBeNull();
    expect(satirlar[3].canonicalRowId).toBeNull();
    expect(satirlar[4].duplicateGroup).toBeNull();
    expect(satirlar[5].duplicateGroup).toBeNull();
  });

  it("ayniUrunMu ve mevcudaBagla sonraki ay faturasında XL ekleyip L stoğunu toplar, Siyah ile birleştirmez ve max alış fiyatını düşürmez", async () => {
    const mevcutBeyaz = {
      id: "urun-beyaz",
      slug: "ceylanoglu-beyaz-atlet",
      name: "Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet",
      description: "",
      price_text: "105,30 TL",
      price_amount: 105.3,
      image_urls: ["https://cdn.vixrex.com/beyaz.webp"],
      category_id: "kat-1",
      stock_status: "Mevcut",
      stock_quantity: 6,
      old_price_amount: null,
      badge_tag: null,
      fulfillment_region: null,
      brand: "Ceylanoğlu",
      barcode: "",
      metadata: { identifiers: { sku: "167-1" } },
      variants: [
        { id: "iv-beyaz-l", options: { color: "Beyaz", size: "L" }, sku: "167-1-L", stockQuantity: 3 },
        { id: "iv-beyaz-xxl", options: { color: "Beyaz", size: "XXL" }, sku: "167-1-XXL", stockQuantity: 3 },
      ],
      fatura_kanit: { islemVaryantStoklari: { "job-ay-1": { toplam: 6 } } },
      is_visible: true,
      is_active: true,
    };

    const girdiXL = {
      name: "Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet XL",
      brand: "Ceylanoğlu",
      metadata: { identifiers: { sku: "167-1-XL" } },
      variants: [{ id: "iv-beyaz-xl", options: { color: "Beyaz", size: "XL" }, sku: "167-1-XL", stockQuantity: 4 }],
      stockQuantity: 4,
      imageUrls: [],
      priceAmount: 105.3,
      priceText: "105,30 TL",
      islemKimligi: "job-ay-2",
    };

    const girdiSiyah = {
      ...girdiXL,
      name: "Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet XL",
      variants: [{ id: "iv-siyah-xl", options: { color: "Siyah", size: "XL" }, sku: "167-1-XL", stockQuantity: 2 }],
    };

    const girdiFarkliModel = {
      ...girdiXL,
      name: "Ceylanoğlu Çocuk Takım 6 Yaş",
      metadata: { identifiers: { sku: "329-1-9" } },
      variants: [{ id: "iv-pembe-9-yas", options: { color: "Pembe", size: "9 Yaş" } }],
    };

    expect(ayniUrunMu(mevcutBeyaz, girdiXL)).toBe(true);
    expect(ayniUrunMu(mevcutBeyaz, girdiSiyah)).toBe(false);
    expect(
      ayniUrunMu(
        { ...mevcutBeyaz, name: "Ceylanoğlu Çocuk Takım 6 Yaş", metadata: { identifiers: { sku: "328-1-6" } }, variants: [{ id: "iv-pembe-6-yas", options: { color: "Pembe", size: "6 Yaş" } }] },
        girdiFarkliModel,
      ),
    ).toBe(false);

    let guncelUrun: Record<string, unknown> = structuredClone(mevcutBeyaz);
    let kayitliAlis = 81;
    let sonYazilanKanit: Record<string, unknown> | null = null;
    const upsertSpy = vi.fn(async (deger: { amount: number }) => {
      kayitliAlis = deger.amount;
      return { error: null };
    });

    mocks.updateRichCoreProduct.mockImplementation(async (args) => {
      guncelUrun = {
        ...guncelUrun,
        name: args.name,
        stock_quantity: args.stockQuantity,
        variants: args.variants,
      };
    });

    const ay2Satirlari: Array<{ id: string; owner_state: { stok: string } }> = [];

    const admin = {
      from: vi.fn((tablo: string) => {
        const filtre = new Map<string, unknown>();
        let guncelleme: Record<string, unknown> | null = null;
        const q: Record<string, unknown> = {};
        q.select = vi.fn(() => q);
        q.eq = vi.fn((kolon: string, deger: unknown) => {
          filtre.set(kolon, deger);
          if (tablo === "products" && guncelleme?.fatura_kanit) {
            sonYazilanKanit = guncelleme.fatura_kanit as Record<string, unknown>;
            guncelUrun = { ...guncelUrun, fatura_kanit: sonYazilanKanit };
            guncelleme = null;
          }
          if (tablo === "invoice_job_lines" && guncelleme?.product_id && typeof deger === "string") {
            const mevcutKayit = ay2Satirlari.find((s) => s.id === deger);
            if (!mevcutKayit) {
              ay2Satirlari.push({
                id: deger,
                owner_state: { stok: deger.endsWith("-xl") ? "4" : "2" },
              });
            }
            guncelleme = null;
          }
          return q;
        });
        q.update = vi.fn((veri: Record<string, unknown>) => {
          guncelleme = veri;
          return q;
        });
        q.upsert = upsertSpy;
        q.maybeSingle = vi.fn(async () => {
          if (tablo === "invoice_job_lines") {
            return {
              data: {
                job_id: "job-ay-2",
                product_id: null,
                merge_candidate_product_id: null,
                merge_decision: null,
                catalog_snapshot: { kaynak: "https://www.ceylanoglu.com.tr/urun/167-1" },
              },
              error: null,
            };
          }
          if (tablo === "product_purchase_prices") {
            return { data: { amount: kayitliAlis }, error: null };
          }
          return { data: null, error: null };
        });
        q.then = (resolve: (val: unknown) => unknown) =>
          Promise.resolve({
            data:
              tablo === "products"
                ? [guncelUrun]
                : tablo === "invoice_job_lines" && filtre.get("job_id") === "job-ay-2"
                  ? ay2Satirlari
                  : [],
            error: null,
            error_msg: null,
          }).then(resolve);
        return q;
      }),
      rpc: mocks.adminRpc,
    } as never;

    await faturaUrununuKaydet(admin, {
      storeId: "store-1",
      editToken: "tok-1",
      satirId: "satir-ay2-xl",
      girdi: girdiXL,
      kanit: { esnafOnayladi: true, stokOnaylandi: true },
      alisFiyati: 75,
    });

    expect(guncelUrun.stock_quantity).toBe(10);
    expect(kayitliAlis).toBe(81);

    await faturaUrununuKaydet(admin, {
      storeId: "store-1",
      editToken: "tok-1",
      satirId: "satir-ay2-l",
      girdi: {
        ...girdiXL,
        name: "Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet L",
        metadata: { identifiers: { sku: "167-1-L" } },
        variants: [{ id: "iv-beyaz-l", options: { color: "Beyaz", size: "L" }, sku: "167-1-L", stockQuantity: 2 }],
        stockQuantity: 2,
      },
      kanit: { esnafOnayladi: true, stokOnaylandi: true },
      alisFiyati: 70,
    });

    expect(guncelUrun.stock_quantity).toBe(12);
    expect(guncelUrun.variants).toEqual([
      expect.objectContaining({ id: "iv-beyaz-l", stockQuantity: 5 }),
      expect.objectContaining({ id: "iv-beyaz-xxl", stockQuantity: 3 }),
      expect.objectContaining({ id: "iv-beyaz-xl", stockQuantity: 4 }),
    ]);
    expect(sonYazilanKanit).toMatchObject({
      satirId: "satir-ay2-l",
      satirIdler: ["satir-ay2-xl", "satir-ay2-l"],
      oncekiStokToplami: 6,
      esnafOnayladi: true,
      stokOnaylandi: true,
      islemVaryantStoklari: {
        "job-ay-1": { toplam: 6 },
        "job-ay-2": expect.objectContaining({ toplam: 6, baglandiYolu: "mevcut" }),
      },
    });
    expect(kayitliAlis).toBe(81);
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });
});

describe("Esnaf Fatura Onay Masası grup kartı, en yüksek alış kârı ve batch/yayın akışı", () => {
  it("karUygula 5-şartlı grubun ortak satış fiyatını en yüksek alış fiyatı (81 TL) üzerinden yazar", () => {
    const satirlar = altiSatirliFatura();
    const karli = faturaSatirlarinaKarUygula(satirlar, "30");
    expect(karli[0].satisFiyati).toBe("105,30");
    expect(karli[1].satisFiyati).toBe("105,30");
    expect(karli[2].satisFiyati).toBe("105,30");
    expect(karli[3].satisFiyati).toBe("105,30");
    expect(karli[4].satisFiyati).toBe("156,00");
    expect(karli[5].satisFiyati).toBe("169,00");
  });

  it("InvoiceToProducts 6 satırı 4 ürün kartında toplar, 9 adet ve iki kuruşlu beden dökümünü gösterir", () => {
    const satirlar = faturaSatirlarinaKarUygula(altiSatirliFatura(), "30");
    const gruplar = faturaSatirlariniGrupla(satirlar);
    expect(gruplar).toHaveLength(4);
    expect(gruplar[0]).toMatchObject({
      cokluBeden: true,
      toplamAdet: 9,
      enYuksekAlisFiyati: 81,
      indeksler: [0, 1, 2],
    });

    mocks.stateIndex = 0;
    mocks.stateValues = {
      0: "urunler",
      1: {
        satirlar,
        belgeAdedi: 14,
        belgeToplami: 1274,
        tedarikci: "Ceylanoğlu",
      },
      2: satirlar,
    };

    const html = renderToStaticMarkup(
      createElement(InvoiceToProducts, {
        storeSlug: "aymira-giyim",
        onUploaded: async () => {},
      }),
    );

    expect(html).toContain("4 Ürün Kartı Hazır");
    expect(html).toContain("9 adet");
    expect(html).toContain("XXL:");
    expect(html).toContain("3 ad");
    expect(html).toContain("81,00 ₺");
    expect(html).toContain("77,00 ₺");
    expect(html).toContain("73,00 ₺");
    expect(html).not.toContain("81,00 TL");
    expect(paraYaz(81)).toBe("81,00 ₺");
    expect(html).toContain("<strong>6</strong> ürün satırı bulundu");
    expect(html).not.toContain("Ceylanoğlu Beyaz Ribana Kadın Saten Geniş Askılı Atlet (XXL)");
  });

  it("kardeş satırda birleştirme adayı veya bilgi eksiği varsa grup kartında karar kutusu ve eksikler gizlenmez", () => {
    const satirlar = altiSatirliFatura().slice(0, 3);
    satirlar[0] = { ...satirlar[0], satisFiyati: "105,30", birlestirmeAdayi: null, urunId: null };
    satirlar[1] = {
      ...satirlar[1],
      satisFiyati: "",
      birlestirmeAdayi: { id: "mevcut-beyaz", ad: "Mevcut Beyaz Atlet" },
      urunId: null,
      uyari: "Kardeş satırda kontrol uyarısı",
    };
    satirlar[2] = { ...satirlar[2], satisFiyati: "105,30", birlestirmeAdayi: null, urunId: null };

    const gruplar = faturaSatirlariniGrupla(satirlar);
    expect(gruplar).toHaveLength(1);
    const degerlendirmeler = satirlar.map((satir) =>
      kartDegerlendir({
        satir,
        satisFiyati: satir.satisFiyati ? 105.3 : null,
        stok: 3,
        onaylandi: satir.onayli,
      }),
    );

    const ozet = grupEksikleriVeAdayi(gruplar[0], satirlar, degerlendirmeler);
    expect(ozet.bekleyenAdayIndeksler).toEqual([1]);
    expect(ozet.ilkBirlestirmeAdayi).toEqual({ id: "mevcut-beyaz", ad: "Mevcut Beyaz Atlet" });
    expect(ozet.bilgiEksikleri).toContain("Satış fiyatı girilmedi.");
    expect(ozet.uyariDetay).toBe("Kardeş satırda kontrol uyarısı");

    mocks.stateIndex = 0;
    mocks.stateValues = {
      0: "urunler",
      1: { satirlar, belgeAdedi: 9, belgeToplami: 693, tedarikci: "Ceylanoğlu" },
      2: satirlar,
    };

    const html = renderToStaticMarkup(
      createElement(InvoiceToProducts, {
        storeSlug: "aymira-giyim",
        onUploaded: async () => {},
      }),
    );

    expect(html).toContain("Önce birleştirme seç");
    expect(html).toContain("Mevcut Beyaz Atlet");
    expect(html).toContain("Aynı ürün — kartları birleştir");
    expect(html).toContain("Satış fiyatı girilmedi.");
  });

  it("fiyatiGirilenKartlariYayinlaAkisi aynı ürün ID'sini /api/fatura-yayinla isteğinde tekilleştirir", async () => {
    const satirlar = faturaSatirlarinaKarUygula(altiSatirliFatura().slice(0, 3), "30");
    const degerlendirmeler = satirlar.map((satir) =>
      kartDegerlendir({
        satir,
        satisFiyati: 105.3,
        stok: 3,
        onaylandi: false,
      }),
    );
    const yayinIstekleri: unknown[] = [];

    const sonuc = await fiyatiGirilenKartlariYayinlaAkisi({
      storeSlug: "aymira-giyim",
      satirlar,
      degerlendirmeler,
      belge: null,
      categories: [],
      sahipSecimleriniKaydet: async () => {},
      onUploaded: async () => {},
      fetcher: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "/api/products/batch") {
          return new Response(
            JSON.stringify({
              yayinda: 0,
              hazir: 0,
              taslak: 3,
              hatali: 0,
              satirlar: [
                { sira: 0, id: "urun-beyaz", ad: "Atlet", durum: "taslak" },
                { sira: 1, id: "urun-beyaz", ad: "Atlet", durum: "taslak" },
                { sira: 2, id: "urun-beyaz", ad: "Atlet", durum: "taslak" },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/fatura-yayinla") {
          yayinIstekleri.push(JSON.parse(String(init?.body ?? "{}")));
          return new Response(
            JSON.stringify({
              tuketiciDogrulamasi: "tamam",
              satirlar: [{ id: "urun-beyaz", durum: "yayinda" }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        throw new Error(`Beklenmeyen URL: ${url}`);
      }) as typeof fetch,
      yonlendir: () => {},
    });

    expect(sonuc.onaylananSatirlar.every((s) => s.onayli)).toBe(true);
    expect(yayinIstekleri).toEqual([{ slug: "aymira-giyim", productIds: ["urun-beyaz"] }]);
  });

  it("api/products/batch çoklu beden varyantlı üründe başlığa tek beden (XXL) eklemez", async () => {
    vi.resetModules();
    vi.doMock("@/lib/faturaUrunBaglantisi", () => ({
      faturaUrununuKaydet: mocks.save,
      satiriDogrula: mocks.dogrula,
      satiriUrunleBagla: vi.fn(async () => true),
      urunuGeriAl: vi.fn(async () => {}),
      mevcutUrunuOku: vi.fn(async () => null),
    }));

    mocks.adminFrom.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        const q = { select: vi.fn(), eq: vi.fn(), single: vi.fn() };
        q.select.mockReturnValue(q);
        q.eq.mockReturnValue(q);
        q.single.mockResolvedValue({ data: { id: "store-1", edit_token: "tok-1", name: "Butik" }, error: null });
        return q;
      }
      const q = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(), upsert: vi.fn(async () => ({ error: null })) };
      q.select.mockReturnValue(q);
      q.eq.mockReturnValue(q);
      q.maybeSingle.mockResolvedValue({ data: { id: "kat-1", product_template_key: "fashion" }, error: null });
      return q;
    });

    mocks.dogrula.mockResolvedValue({
      satirId: "satir-1",
      sonuc: "kanitli",
      urunId: null,
      izinliGorseller: new Set(["https://firma.example/beyaz.jpg"]),
      alisBirimFiyati: 81,
      varyant: "Beyaz",
      beden: "XXL",
      model: "167-1-XXL",
      katalog: {
        resmiAd: "Ceylanoğlu Ribana Kadın Saten Geniş Askılı Atlet",
        aciklama: "Ribana atlet",
        marka: "Ceylanoğlu",
        kaynak: "https://firma.example/167-1",
        varyant: "Beyaz",
        beden: "XXL",
        urunVaryantlari: [
          { id: "iv-beyaz-l", secenekler: [{ key: "color", value: "Beyaz" }, { key: "size", value: "L" }], barkod: "", gorseller: [] },
          { id: "iv-beyaz-xl", secenekler: [{ key: "color", value: "Beyaz" }, { key: "size", value: "XL" }], barkod: "", gorseller: [] },
          { id: "iv-beyaz-xxl", secenekler: [{ key: "color", value: "Beyaz" }, { key: "size", value: "XXL" }], barkod: "", gorseller: [] },
        ],
      },
    });
    mocks.save.mockResolvedValue({ durum: "kaydedildi", id: "urun-beyaz", slug: "beyaz-atlet", created: true, kayit: "yeni" });

    const { POST } = await import("@/app/api/products/batch/route");
    const req = new NextRequest("http://localhost/api/products/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        slug: "deneme-butik",
        products: [
          {
            name: "Ceylanoğlu Ribana Kadın Saten Geniş Askılı Atlet XXL",
            priceText: "105,30 TL",
            stockQuantity: 3,
            sourceType: "invoice",
            kartDurumu: "kanitli",
            ownerApproved: true,
            stokOnaylandi: true,
            yayinIstegi: false,
            islemKimligi: "11111111-1111-4111-8111-111111111111",
            satirSirasi: 0,
            imageUrls: ["https://firma.example/beyaz.jpg"],
            variants: [
              { id: "iv-beyaz-l", options: { color: "Beyaz", size: "L" } },
              { id: "iv-beyaz-xl", options: { color: "Beyaz", size: "XL" } },
              { id: "iv-beyaz-xxl", options: { color: "Beyaz", size: "XXL" } },
            ],
          },
        ],
      }),
    });

    const resp = await POST(req);
    expect(resp.status).toBe(200);
    expect(mocks.save).toHaveBeenCalledOnce();
    const gonderilen = mocks.save.mock.calls[0][1].girdi;
    expect(gonderilen.name).toBe("Ceylanoğlu Ribana Kadın Saten Geniş Askılı Atlet — Beyaz");
    expect(gonderilen.name).not.toContain("(XXL)");
    expect(gonderilen.kokModelKodu).toBe("167-1");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DogrulanmisSatir } from "@/lib/faturaUrunBaglantisi";
import type { HazirUrunGirdisi } from "@/lib/productIntake";
import {
  gecerliHttpsKaynakUrlMi,
  googleKanitindanUrunSayfasiSec,
  kayitliFaturaKatalogunuUygula,
  kural32UrunKoduTemizle,
} from "@/lib/faturaUrunHazirlama";
import {
  googleFaturaInteractionDurumOku,
  googleFaturaUrunKartiIstemi,
  googleFaturaUrunKartlariUret,
} from "@/lib/faturaPriz";
import { kartYanitiniCoz, tekKartSozlesmesi } from "@/lib/faturaKartSozlesmesi";
import { faturaSatiriniAktar } from "@/lib/faturaPresetAktarimi";
import { kartPresetYanitiniOku } from "@/lib/faturaKartPreset";
import type { GoruSonucu } from "@/lib/faturaGoru";

describe("VixRex Saf Google Kanıtı & 3 Kural Üretici Sözleşmesi", () => {
  const originalGeminiKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
  });

  afterEach(() => {
    process.env.GEMINI_API_KEY = originalGeminiKey;
    vi.unstubAllEnvs();
  });

  it("statik CDN/site kara listesi olmadan tum meşru kurumsal medya sunucularini korur, vertex ve gecersiz semalari eler", () => {
    for (const url of [
      "https://img-mavi.akinoncdn.com/products/jean.jpg",
      "https://08d6fb-pasabahce.akinoncloudcdn.com/products/2025/01/10/138355/ornek.jpg",
      "https://static.ticimaxcdn.com/uploads/urunler/korkmaz-a331.jpg",
      "https://magaza.myikas.com/urun/elbise-101",
      "https://marsellonline.com/images/product/Makita/HR2470_im.pdf.png",
    ]) {
      expect(gecerliHttpsKaynakUrlMi(url)).toBe(true);
    }

    expect(gecerliHttpsKaynakUrlMi("javascript:alert(1)")).toBe(false);
    expect(gecerliHttpsKaynakUrlMi("https://user:pass@akinoncdn.com/a.jpg")).toBe(false);
    expect(gecerliHttpsKaynakUrlMi("https://127.0.0.1/a.jpg")).toBe(false);
    expect(gecerliHttpsKaynakUrlMi("https://vertexaisearch.cloud.google.com/grounding-api-redirect/1")).toBe(false);
  });

  it("faturaSatiriniAktar model kodlu urun basligini ve Turk Kahvesi gibi adlari regex veya sahte renk yamasiyla bozmaz", async () => {
    vi.stubEnv("PRESET_AKIS", "yeni");

    const sozlesme = tekKartSozlesmesi({
      row_id: "1",
      title: "RTX4070 Ekran Kartı",
      brand: "Asus",
      validation: {
        status: "verified",
        official_domain: "asus.com",
        official_product_url: "https://www.asus.com/tr/rtx4070",
      },
      media: {
        selected_image_url: "https://dlcdnwebimgs.asus.com/rtx4070-ana.jpg",
        image_url: "https://dlcdnwebimgs.asus.com/rtx4070-detay.jpg",
        image_urls: [
          "https://dlcdnwebimgs.asus.com/rtx4070-detay.jpg",
          "https://dlcdnwebimgs.asus.com/rtx4070-arka.jpg",
        ],
        source_url: "https://www.asus.com/tr/rtx4070",
      },
      sources: [{ url: "https://www.asus.com/tr/rtx4070" }],
    });

    expect(sozlesme.seciliGorsel).toBe("https://dlcdnwebimgs.asus.com/rtx4070-ana.jpg");
    expect(sozlesme.gorselAdaylari).toHaveLength(3);

    const kahveOkuma = {
      tedarikci: "Gıda Toptan",
      satirlar: [
        {
          hamSatir: "MEHMET EFENDİ TÜRK KAHVE 250G %10 IND",
          model: "RTX4070",
          ad: "RTX4070 Ekran Kartı",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "Asus",
          adet: 2,
          birim: "adet",
          birimFiyat: 500,
          tutar: 1000,
          okumaGuveni: 0.95,
        },
      ],
    } as unknown as GoruSonucu;

    const response = new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content: JSON.stringify({
                items: [
                  {
                    row_id: "1",
                    vixrex_product_json: {
                      title: "RTX4070 Ekran Kartı",
                      brand: "Asus",
                      category_suggestion: "Ekran Kartı",
                      variant: null,
                      short_description: "Çift fanlı grafik kartı",
                    },
                    validation: {
                      status: "verified",
                      official_domain: "asus.com",
                      official_product_url: "https://www.asus.com/tr/rtx4070",
                      matched_attributes: ["model"],
                      unmatched_attributes: [],
                    },
                    media: {
                      selected_image_url: "https://dlcdnwebimgs.asus.com/rtx4070-ana.jpg",
                      image_url: "https://dlcdnwebimgs.asus.com/rtx4070-ana.jpg",
                      image_urls: ["https://dlcdnwebimgs.asus.com/rtx4070-ana.jpg"],
                      source_url: "https://www.asus.com/tr/rtx4070",
                      verification_status: "verified",
                    },
                    sources: [
                      {
                        url: "https://www.asus.com/tr/rtx4070",
                        fetched_at: "2026-12-05T12:00:00Z",
                        snippet: "RTX4070",
                      },
                    ],
                  },
                ],
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );

    const okunan = await kartPresetYanitiniOku(response, kahveOkuma, "yeni");
    const aktarilan = faturaSatiriniAktar(okunan.sonuc.satirlar[0], "Gıda Toptan");

    expect(aktarilan.ad).toBe("RTX4070 Ekran Kartı");
    expect(aktarilan.katalog?.aciklama).toBe("Çift fanlı grafik kartı");
    expect(aktarilan.katalog?.aciklama).not.toContain("Kahverengi");
    expect(aktarilan.katalog?.aciklama).not.toContain("İndigo");

    const cozulen = await kartYanitiniCoz(
      JSON.stringify({
        items: [
          {
            row_id: "1",
            vixrex_product_json: { title: "RTX4070 Ekran Kartı" },
            media: {
              selected_image_url: "https://dlcdnwebimgs.asus.com/rtx4070-ana.jpg",
              image_urls: ["https://dlcdnwebimgs.asus.com/rtx4070-ana.jpg"],
            },
          },
        ],
      }),
    );
    expect(cozulen.kartlar[0].seciliGorsel).toBe("https://dlcdnwebimgs.asus.com/rtx4070-ana.jpg");
  });

  it("Saf platform prizi: Google kanitli urun sayfasinda grounding gorseli ek HTML kazima yapmadan karta tasinir", async () => {
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toContain("generativelanguage.googleapis.com");
      const body = String(init?.body ?? "");
      expect(body).toContain("Kural 1");
      return {
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      items: [
                        {
                          row_id: "1",
                          title: "Mavi Jake Slim Fit Siyah Jean Pantolon",
                          brand: "Mavi",
                          model: "0042228479",
                          barcode: "8684245011223",
                          variant: "Siyah",
                          size: "32/32",
                          quantity: 4,
                          unit: "adet",
                          unit_price: 450,
                          category: "Pantolon",
                          short_description: "Dar kesim siyah denim pantolon",
                          official_domain: "mavi.com",
                          official_product_url: "https://www.mavi.com/jake-siyah-jean-p-004222",
                          selected_image_url: "https://img-mavi.akinoncdn.com/products/2025/02/jake-siyah-manken.jpg",
                          image_urls: ["https://img-mavi.akinoncdn.com/products/2025/02/jake-siyah-manken.jpg"],
                        },
                      ],
                    }),
                  },
                ],
              },
              groundingMetadata: {
                groundingChunks: [
                  {
                    image: {
                      imageUri: "https://img-mavi.akinoncdn.com/products/2025/02/jake-siyah-manken.jpg",
                      sourceUri: "https://www.mavi.com/jake-siyah-jean-p-004222",
                    },
                  },
                ],
              },
            },
          ],
        }),
      };
    }) as unknown as typeof fetch;

    const kartlar = await googleFaturaUrunKartlariUret("data:image/png;base64,iVBORw0KGgo=", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(kartlar).toHaveLength(1);
    expect(kartlar[0].official_product_url).toBe("https://www.mavi.com/jake-siyah-jean-p-004222");
    expect(kartlar[0].selected_image_url).toBe("https://img-mavi.akinoncdn.com/products/2025/02/jake-siyah-manken.jpg");
    expect(kartlar[0].image_urls).toEqual(["https://img-mavi.akinoncdn.com/products/2025/02/jake-siyah-manken.jpg"]);
  });

  it("resmi Gemini API GroundingChunk.image.imageUri ve urlContextMetadata.urlMetadata alanlarini dogrudan cozer", async () => {
    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_url_meta_1",
          status: "completed",
          urlContextMetadata: {
            urlMetadata: [
              {
                retrievedUrl: "https://www.mavi.com/basarisiz-sayfa",
                urlRetrievalStatus: "URL_RETRIEVAL_STATUS_ERROR",
              },
              {
                retrievedUrl: "https://www.mavi.com/denim-ceket",
                urlRetrievalStatus: "URL_RETRIEVAL_STATUS_SUCCESS",
              },
            ],
          },
          groundingMetadata: {
            groundingChunks: [
              {
                image: {
                  imageUri: "https://img-mavi.akinoncdn.com/products/ceket-ana.jpg",
                },
              },
            ],
          },
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    items: [
                      {
                        row_id: "1",
                        title: "Mavi Denim Ceket",
                        brand: "Mavi",
                        model: "DC-1",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 1,
                        unit: "adet",
                        unit_price: 800,
                        category: "Ceket",
                        short_description: "Denim ceket",
                        official_domain: "mavi.com",
                        official_product_url: "https://www.mavi.com/denim-ceket",
                        selected_image_url: "https://img-mavi.akinoncdn.com/products/ceket-ana.jpg",
                        image_urls: ["https://img-mavi.akinoncdn.com/products/ceket-ana.jpg"],
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionDurumOku("int_url_meta_1", fetcher);
    expect(sonuc.durum).toBe("completed");
    if (sonuc.durum === "completed") {
      expect(sonuc.kartlar[0].official_product_url).toBe("https://www.mavi.com/denim-ceket");
      expect(sonuc.kartlar[0].selected_image_url).toBe("https://img-mavi.akinoncdn.com/products/ceket-ana.jpg");
    }
  });

  it("10-11 haneli model kodunu korur, VKN/TCKN on ekli sayilari temizler ve GEMINI_FATURA_EK_TALIMAT destegini tasir", () => {
    expect(kural32UrunKoduTemizle("1000560123")).toBe("1000560123");
    expect(kural32UrunKoduTemizle("86912345678")).toBe("86912345678");
    expect(kural32UrunKoduTemizle("VKN: 1234567890")).toBe("");
    expect(kural32UrunKoduTemizle("TCKN 12345678901")).toBe("");
    expect(kural32UrunKoduTemizle("VERGİ NO 1234567890")).toBe("");
    expect(kural32UrunKoduTemizle("TC KİMLİK NO: 12345678901")).toBe("");

    vi.stubEnv("GEMINI_FATURA_EK_TALIMAT", "  Sadece üreticinin güncel sezon görsellerini tercih et.  ");
    expect(googleFaturaUrunKartiIstemi()).toContain("Sadece üreticinin güncel sezon görsellerini tercih et.");

    expect(
      googleKanitindanUrunSayfasiSec({
        adaySayfa: "https://www.makita.com.tr/urun/hr2470",
        tumKanitUrlleri: ["https://www.makita.com.tr/urun/hr2470"],
      }),
    ).toBe("https://www.makita.com.tr/urun/hr2470");
  });

  it("kayitliFaturaKatalogunuUygula gorselHakDurumlari denied olan gorseli izinli listeye eklemez ve gorselsiz satirda gizli Gemini cagrisi acmadan bos birakir", async () => {
    const ana = "https://img-mavi.akinoncdn.com/products/ana.jpg";
    const reddedilen = "https://img-mavi.akinoncdn.com/products/yasak.jpg";

    const girdi: HazirUrunGirdisi = {
      name: "Mavi Slim Fit Gömlek",
      description: "",
      priceText: "",
      priceAmount: null,
      categoryId: "",
      stockStatus: "Stokta",
      stockQuantity: 1,
      brand: "Mavi",
      barcode: null,
      variants: [],
      imageUrls: [],
      metadata: { attributes: [] },
    };

    const satir: DogrulanmisSatir = {
      satirId: "satir-cdn-1",
      sonuc: "kanitli",
      urunId: null,
      izinliGorseller: new Set<string>(),
      gorselHakDurumlari: new Map([[reddedilen, "denied"]]),
      katalog: {
        resmiAd: "Mavi Slim Fit Gömlek",
        marka: "Mavi",
        aciklama: "Klasik kesim",
        kaynak: "https://www.mavi.com/slim-gomlek",
        selected_image_url: ana,
        gorseller: [ana, reddedilen],
        gorselAdaylari: [ana, reddedilen],
      },
      alisBirimFiyati: null,
      varyant: "Siyah",
      beden: "M",
      urunAdi: "Mavi Slim Fit Gömlek",
      marka: "Mavi",
      resmiAlanAdi: "mavi.com",
    };

    const hata = await kayitliFaturaKatalogunuUygula({
      admin: {} as SupabaseClient,
      storeId: "store-1",
      editToken: "token-1",
      girdi,
      satir,
      kategoriOnbellegi: new Map(),
    });

    expect(hata).toBeNull();
    expect(girdi.description).toBe("Klasik kesim");
    expect(satir.izinliGorseller.has(ana)).toBe(true);
    expect(satir.izinliGorseller.has(reddedilen)).toBe(false);
    expect(girdi.imageUrls[0]).toBe(ana);

    const gorselsizGirdi: HazirUrunGirdisi = { ...girdi, imageUrls: [] };
    const gorselsizSatir: DogrulanmisSatir = {
      ...satir,
      izinliGorseller: new Set<string>(),
      katalog: {
        resmiAd: "Korkmaz Çaytema",
        marka: "Korkmaz",
        aciklama: "Paslanmaz çelik",
        kaynak: "https://www.korkmazstore.com.tr/korkmaz-caytema-a331",
        selected_image_url: null,
        gorseller: [],
        gorselAdaylari: [],
      },
    };
    const gorselsizHata = await kayitliFaturaKatalogunuUygula({
      admin: {} as SupabaseClient,
      storeId: "store-1",
      editToken: "token-1",
      girdi: gorselsizGirdi,
      satir: gorselsizSatir,
      kategoriOnbellegi: new Map(),
    });
    expect(gorselsizHata).toBeNull();
    expect(gorselsizGirdi.imageUrls).toEqual([]);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  faturaOrtakSozlesmeAktifMi,
  googleOrtakFaturaUret,
  openRouterOrtakFaturaUret,
  ortakSozlesmeYanitiniCoz,
  VARSAYILAN_KURUMSAL_GEMINI_MODELI,
  VARSAYILAN_KURUMSAL_OPENROUTER_MODEL,
  VIXREX_FATURA_KURUMSAL_ISTEMI,
  VIXREX_FATURA_ORTAK_SEMASI,
} from "@/lib/faturaOrtakSozlesme";

describe("faturaOrtakSozlesme — geri dönüşlü kurumsal tek sözleşme", () => {
  const eskiBayrak = process.env.FATURA_ORTAK_SOZLESME_V1;
  const eskiGemini = process.env.GEMINI_API_KEY;
  const eskiOpenRouter = process.env.OPENROUTER_API_KEY;

  afterEach(() => {
    if (eskiBayrak === undefined) delete process.env.FATURA_ORTAK_SOZLESME_V1;
    else process.env.FATURA_ORTAK_SOZLESME_V1 = eskiBayrak;
    if (eskiGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = eskiGemini;
    if (eskiOpenRouter === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = eskiOpenRouter;
  });

  it("bayrak varsayılan olarak kapalıdır (1 tıkla geri dönüş garantisi)", () => {
    delete process.env.FATURA_ORTAK_SOZLESME_V1;
    expect(faturaOrtakSozlesmeAktifMi()).toBe(false);
    process.env.FATURA_ORTAK_SOZLESME_V1 = "1";
    expect(faturaOrtakSozlesmeAktifMi()).toBe(true);
    process.env.FATURA_ORTAK_SOZLESME_V1 = "0";
    expect(faturaOrtakSozlesmeAktifMi()).toBe(false);
  });

  it("ortak JSON şeması strict kuralları ve SQL yayın kapısı alanlarını kilitler", () => {
    expect(VIXREX_FATURA_ORTAK_SEMASI.additionalProperties).toBe(false);
    const prodProps = VIXREX_FATURA_ORTAK_SEMASI.properties.items.items.properties.vixrex_product_json.properties;
    expect(prodProps.consumer_sale_price.type).toBe("null");
    expect(prodProps.stock_quantity.type).toBe("null");
    const mediaRights = VIXREX_FATURA_ORTAK_SEMASI.properties.items.items.properties.media.properties.rights_status.enum;
    expect(mediaRights).toEqual(["unknown", "verified_supplier_permission", "verified_feed_terms", "denied"]);
    expect(VIXREX_FATURA_KURUMSAL_ISTEMI).toContain("SIFIR UYDURMA");
    expect(VIXREX_FATURA_KURUMSAL_ISTEMI).toContain("GS1 GTIN");
  });

  it("doğrulanmış ve markasız satırları kod içi tahmin yapmadan eşler", () => {
    const ornekYanit = {
      document: {
        document_type: "fatura",
        declared_total_quantity: 5,
        goods_total: 425,
        vat_total: 42.5,
        discount_total: null,
        payable_total: 467.5,
        currency: "TRY",
        document_discrepancies: [],
      },
      summary: { total_rows: 2, verified_count: 1, draft_count: 2, not_found_count: 1 },
      items: [
        {
          row_id: "1",
          raw_invoice_line: "167-1-3XL BYZ.RB.BYL.G.ASK.ATL",
          brand: "Ceylanoğlu",
          barcode: null,
          code: "167-1-3XL",
          size: "3XL",
          confidence: 0.95,
          invoice_data: { quantity: 3, unit: "adet", unit_price: 85, total_amount: 255 },
          vixrex_product_json: {
            title: "CEYLANOĞLU 167 Beyaz Ribana Geniş Askılı Atlet",
            brand: "Ceylanoğlu",
            category_suggestion: "İç Giyim / Atlet",
            variant: "Beyaz",
            size: "3XL",
            short_description: "Pamuk ribana geniş askılı atlet.",
            consumer_sale_price: null,
            stock_quantity: null,
          },
          validation: {
            status: "verified",
            match_basis: "model",
            official_manufacturer: "Ceylanoğlu",
            official_domain: "ceylanoglu.com.tr",
            official_product_url: "https://ceylanoglu.com.tr/urun/167",
            matched_attributes: ["code", "brand"],
            unmatched_attributes: [],
          },
          media: {
            selected_image_url: "https://ceylanoglu.com.tr/img/167.jpg",
            image_url: "https://ceylanoglu.com.tr/img/167.jpg",
            image_urls: ["https://ceylanoglu.com.tr/img/167.jpg"],
            source_url: "https://ceylanoglu.com.tr/urun/167",
            verification_status: "verified",
            rights_status: "unknown",
          },
          sources: [
            {
              url: "https://ceylanoglu.com.tr/urun/167",
              title: "Ceylanoğlu 167",
              source_type: "official_manufacturer",
            },
          ],
          discrepancies: [
            { code: "IMAGE_RIGHTS_UNVERIFIED", severity: "info", message: "Üretici görsel izni doğrulanmadı." },
          ],
          card_status: "draft",
        },
        {
          row_id: "2",
          raw_invoice_line: "KODSUZ TOPTAN URUN",
          brand: null,
          barcode: null,
          code: null,
          size: null,
          confidence: 0.6,
          invoice_data: { quantity: 2, unit: "adet", unit_price: 85, total_amount: 170 },
          vixrex_product_json: {
            title: "KODSUZ TOPTAN URUN",
            brand: null,
            category_suggestion: null,
            variant: null,
            size: null,
            short_description: null,
            consumer_sale_price: null,
            stock_quantity: null,
          },
          validation: {
            status: "not_found",
            match_basis: "none",
            official_manufacturer: null,
            official_domain: null,
            official_product_url: null,
            matched_attributes: [],
            unmatched_attributes: [],
          },
          media: {
            selected_image_url: null,
            image_url: null,
            image_urls: [],
            source_url: null,
            verification_status: "not_found",
            rights_status: "unknown",
          },
          sources: [],
          discrepancies: [
            { code: "OFFICIAL_PAGE_NOT_FOUND", severity: "warning", message: "Resmî üretici sayfası bulunamadı." },
          ],
          card_status: "draft",
        },
      ],
    };

    const sonuc = ortakSozlesmeYanitiniCoz(JSON.stringify(ornekYanit), "google_gemini_4");
    expect(sonuc).not.toBeNull();
    expect(sonuc?.belgeAdedi).toBe(5);
    expect(sonuc?.satirlar).toHaveLength(2);
    expect(sonuc?.satirlar[0].sonuc).toBe("kanitli");
    expect(sonuc?.satirlar[0].katalog?.izinDurumu).toBe("bekliyor");
    expect(sonuc?.satirlar[0].ad).toBe("CEYLANOĞLU 167 Beyaz Ribana Geniş Askılı Atlet");
    expect(sonuc?.satirlar[1].sonuc).toBe("iz-yok");
    expect(sonuc?.satirlar[1].marka).toBe("");
    expect(sonuc?.satirlar[1].siteGorseller).toEqual([]);
  });

  it("Google Gemini 4 Hydrogen çağrısında temperature göndermez ve Google Search + URL Context açar", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    let yakalananUrl = "";
    let yakalananGovde: Record<string, unknown> = {};
    const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      yakalananUrl = String(url);
      yakalananGovde = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      document: {
                        document_type: "fatura",
                        declared_total_quantity: 1,
                        goods_total: 100,
                        vat_total: 10,
                        discount_total: null,
                        payable_total: 110,
                        currency: "TRY",
                        document_discrepancies: [],
                      },
                      summary: { total_rows: 1, verified_count: 0, draft_count: 1, not_found_count: 1 },
                      items: [
                        {
                          row_id: "1",
                          raw_invoice_line: "TEST",
                          brand: null,
                          barcode: null,
                          code: "T1",
                          size: null,
                          confidence: 0.9,
                          invoice_data: { quantity: 1, unit: "adet", unit_price: 100, total_amount: 100 },
                          vixrex_product_json: {
                            title: "TEST",
                            brand: null,
                            category_suggestion: null,
                            variant: null,
                            size: null,
                            short_description: null,
                            consumer_sale_price: null,
                            stock_quantity: null,
                          },
                          validation: {
                            status: "not_found",
                            match_basis: "none",
                            official_manufacturer: null,
                            official_domain: null,
                            official_product_url: null,
                            matched_attributes: [],
                            unmatched_attributes: [],
                          },
                          media: {
                            selected_image_url: null,
                            image_url: null,
                            image_urls: [],
                            source_url: null,
                            verification_status: "not_found",
                            rights_status: "unknown",
                          },
                          sources: [],
                          discrepancies: [],
                          card_status: "draft",
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const sonuc = await googleOrtakFaturaUret("data:image/jpeg;base64,AA==", mockFetch as unknown as typeof fetch);
    expect(sonuc.saglayici).toBe("google_gemini_4");
    expect(yakalananUrl).toContain(VARSAYILAN_KURUMSAL_GEMINI_MODELI);
    expect(yakalananGovde.tools).toEqual([{ googleSearch: {} }, { urlContext: {} }]);
    expect((yakalananGovde.generationConfig as Record<string, unknown>).temperature).toBeUndefined();
  });

  it("OpenRouter yedek çağrısında kurumsal preset, strict json_schema, response-healing ve require_parameters kullanır", async () => {
    process.env.OPENROUTER_API_KEY = "test-or-key";
    let yakalananGovde: Record<string, unknown> = {};
    const mockFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      yakalananGovde = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  document: {
                    document_type: "fatura",
                    declared_total_quantity: 1,
                    goods_total: 100,
                    vat_total: 10,
                    discount_total: null,
                    payable_total: 110,
                    currency: "TRY",
                    document_discrepancies: [],
                  },
                  summary: { total_rows: 1, verified_count: 0, draft_count: 1, not_found_count: 1 },
                  items: [
                    {
                      row_id: "1",
                      raw_invoice_line: "TEST",
                      brand: null,
                      barcode: null,
                      code: "T1",
                      size: null,
                      confidence: 0.9,
                      invoice_data: { quantity: 1, unit: "adet", unit_price: 100, total_amount: 100 },
                      vixrex_product_json: {
                        title: "TEST",
                        brand: null,
                        category_suggestion: null,
                        variant: null,
                        size: null,
                        short_description: null,
                        consumer_sale_price: null,
                        stock_quantity: null,
                      },
                      validation: {
                        status: "not_found",
                        match_basis: "none",
                        official_manufacturer: null,
                        official_domain: null,
                        official_product_url: null,
                        matched_attributes: [],
                        unmatched_attributes: [],
                      },
                      media: {
                        selected_image_url: null,
                        image_url: null,
                        image_urls: [],
                        source_url: null,
                        verification_status: "not_found",
                        rights_status: "unknown",
                      },
                      sources: [],
                      discrepancies: [],
                      card_status: "draft",
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const sonuc = await openRouterOrtakFaturaUret("data:image/jpeg;base64,AA==", mockFetch as unknown as typeof fetch);
    expect(sonuc.saglayici).toBe("openrouter_preset");
    expect(yakalananGovde.model).toBe(VARSAYILAN_KURUMSAL_OPENROUTER_MODEL);
    expect(yakalananGovde.stream).toBe(false);
    expect(yakalananGovde.plugins).toEqual([{ id: "response-healing" }]);
    expect(yakalananGovde.provider).toMatchObject({ require_parameters: true, data_collection: "deny" });
    expect(Array.isArray(yakalananGovde.tools)).toBe(true);
  });
});

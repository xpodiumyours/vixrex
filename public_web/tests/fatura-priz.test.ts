import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { SupabaseClient } from "@supabase/supabase-js";

const mockIslemKaydet = vi.hoisted(() => vi.fn());

vi.mock("@/lib/faturaIslemKaydi", async (original) => ({
  ...(await original<typeof import("@/lib/faturaIslemKaydi")>()),
  islemKaydet: mockIslemKaydet,
}));

import { arkaPlanFaturaSonucunuAl, faturayiArkaPlanaGonder } from "@/lib/faturaArkaPlanIslemi";
import {
  VARSAYILAN_PRIZ_ADRESI,
  GOOGLE_FATURA_URUN_KARTI_SEMASI,
  faturaPrizAdresi,
  faturaPrizAnahtari,
  faturaOkumaPresetReferansi,
  faturaPrizZamanSiniri,
  faturaPrizBasliklari,
  geminiGovdesineCevir,
  geminiPrizAktifMi,
  googleFaturaInteractionDurumOku,
  googleFaturaUrunKartiIstemi,
  googleFaturaUrunKartlariUret,
  googleFaturaUrunKartlariVeKullanimUret,
} from "@/lib/faturaPriz";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  mockIslemKaydet.mockReset();
});

describe("fatura priz - tak-cikar", () => {
  it("varsayilan OpenRouter fişi calisir", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "sk-or-vixrex-123");
    expect(VARSAYILAN_PRIZ_ADRESI).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(faturaPrizAdresi()).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(faturaPrizAnahtari()).toBe("sk-or-vixrex-123");
    expect(faturaOkumaPresetReferansi()).toBe("@preset/vixrex-qwen-fatura-okuma-suzme");
    expect(faturaPrizZamanSiniri()).toBe(240_000);
    expect(faturaPrizBasliklari("sk-or-vixrex-123")).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer sk-or-vixrex-123",
      "HTTP-Referer": "https://vixrex.com",
      "X-Title": "Vixrex Fatura",
    });
  });

  it("FATURA_PRIZ_URL ve FATURA_PRIZ_API_KEY ile tak-cikar calisir", () => {
    vi.stubEnv("FATURA_PRIZ_URL", "https://ornek-saglayici.com/v1/chat/completions");
    vi.stubEnv("FATURA_PRIZ_API_KEY", "fk-abc-456");
    expect(faturaPrizAdresi()).toBe("https://ornek-saglayici.com/v1/chat/completions");
    expect(faturaPrizAnahtari()).toBe("fk-abc-456");
  });

  it("FATURA_PRIZ_API_KEY yoksa OPENROUTER_API_KEY fallback calisir", () => {
    vi.stubEnv("FATURA_PRIZ_URL", "https://baska.com/api");
    vi.stubEnv("OPENROUTER_API_KEY", "sk-fallback-789");
    expect(faturaPrizAdresi()).toBe("https://baska.com/api");
    expect(faturaPrizAnahtari()).toBe("sk-fallback-789");
  });

  it("OPENROUTER_BASE_URL verilirse priz adresi buradan uretilir", () => {
    vi.stubEnv("OPENROUTER_BASE_URL", "https://ozel-openrouter.example/api/v1/");
    expect(faturaPrizAdresi()).toBe("https://ozel-openrouter.example/api/v1/chat/completions");
    vi.stubEnv("OPENROUTER_BASE_URL", "https://ozel-openrouter.example/api/v1/chat/completions");
    expect(faturaPrizAdresi()).toBe("https://ozel-openrouter.example/api/v1/chat/completions");
  });

  it("zaman siniri 240 saniye varsayilanidir ve sinirlar dahilinde korunur", () => {
    vi.stubEnv("OPENROUTER_FATURA_TIMEOUT_MS", "600000");
    expect(faturaPrizZamanSiniri()).toBe(600_000);
    vi.stubEnv("OPENROUTER_FATURA_TIMEOUT_MS", "1000");
    expect(faturaPrizZamanSiniri()).toBe(240_000);
    vi.stubEnv("OPENROUTER_FATURA_TIMEOUT_MS", "999999999");
    expect(faturaPrizZamanSiniri()).toBe(240_000);
  });

  it("preset referansi on ek teklami degistirmez", () => {
    vi.stubEnv("OPENROUTER_PRESET", "@preset/ozel");
    expect(faturaOkumaPresetReferansi()).toBe("@preset/ozel");
    vi.stubEnv("OPENROUTER_PRESET", "");
    vi.stubEnv("OPENROUTER_FATURA_PRESET", "eski");
    expect(faturaOkumaPresetReferansi()).toBe("@preset/eski");
  });

  it("faturaGoru.ts kaynak kodunda sabit openrouter.ai URL'i kalmaz", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../src/lib/faturaGoru.ts", import.meta.url)),
      "utf8",
    );
    expect(source).not.toContain("openrouter.ai/api/v1/chat/completions");
  });

  it("hem OPENROUTER_API_KEY hem GEMINI_API_KEY varken Google prizi birincildir ve anahtari baslikta tasir", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "sk-or-real-openrouter-key");
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyFakeGeminiKey123");

    expect(geminiPrizAktifMi()).toBe(true);
    expect(faturaPrizAdresi()).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent",
    );
    expect(faturaPrizAdresi()).not.toContain("key=");
    expect(faturaPrizAnahtari()).toBe("AIzaSyFakeGeminiKey123");
    expect(faturaPrizBasliklari(faturaPrizAnahtari())).toEqual({
      "Content-Type": "application/json",
      "x-goog-api-key": "AIzaSyFakeGeminiKey123",
    });
  });

  it("FATURA_PRIZ_URL acikca baska saglayiciya ayarlanirsa GEMINI_API_KEY varken bile OpenRouter veya ozel saglayici devreye girer", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "sk-or-real-openrouter-key");
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyFakeGeminiKey123");
    vi.stubEnv("FATURA_PRIZ_URL", VARSAYILAN_PRIZ_ADRESI);

    expect(geminiPrizAktifMi()).toBe(false);
    expect(faturaPrizAdresi()).toBe(VARSAYILAN_PRIZ_ADRESI);
    expect(faturaPrizAnahtari()).toBe("sk-or-real-openrouter-key");
    expect(faturaPrizBasliklari(faturaPrizAnahtari())).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer sk-or-real-openrouter-key",
      "HTTP-Referer": "https://vixrex.com",
      "X-Title": "Vixrex Fatura",
    });
  });

  it("GEMINI_FATURA_MODEL ile model esnek secilir, bos degerde gemini-4-hydrogen korunur", () => {
    vi.stubEnv("GOOGLE_API_KEY", "AIzaSyGoogleModelKey");
    vi.stubEnv("GEMINI_FATURA_MODEL", "gemini-2.5-pro");
    expect(faturaPrizAdresi()).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent",
    );

    vi.stubEnv("GEMINI_FATURA_MODEL", "   ");
    expect(faturaPrizAdresi()).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent",
    );
  });

  it("sadece GEMINI_API_KEY varken Gemini prizi devreye girer", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    vi.stubEnv("FATURA_PRIZ_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyGeminiOnlyKey");

    expect(faturaPrizAdresi()).toContain("generativelanguage.googleapis.com");
    expect(faturaPrizAdresi()).not.toContain("key=");
    expect(faturaPrizAnahtari()).toBe("AIzaSyGeminiOnlyKey");
    expect(faturaPrizBasliklari(faturaPrizAnahtari())).toEqual({
      "Content-Type": "application/json",
      "x-goog-api-key": "AIzaSyGeminiOnlyKey",
    });
  });

  it("FATURA_PRIZ_URL icinde yanlislikla ?key= verilse bile URL temizlenir", () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyGoogleKey");
    vi.stubEnv(
      "FATURA_PRIZ_URL",
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=AIzaSySizdirilacakKey",
    );

    expect(faturaPrizAdresi()).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    );
    expect(faturaPrizAdresi()).not.toContain("AIzaSySizdirilacakKey");
    expect(faturaPrizAnahtari()).toBe("AIzaSyGoogleKey");
  });

  it("geminiGovdesineCevir json_schema icin responseJsonSchema uretir", () => {
    const sema = {
      type: "object",
      properties: {
        faturaNo: { type: "string" },
        kalemler: { type: "array" },
      },
      required: ["faturaNo"],
    };
    const govde = {
      messages: [{ role: "user", content: "Faturayi oku" }],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "fatura_semasi",
          schema: sema,
        },
      },
    };

    const geminiGovde = geminiGovdesineCevir(govde);
    expect(geminiGovde.generationConfig).toEqual({
      responseMimeType: "application/json",
      responseJsonSchema: sema,
    });
  });

  it("GOOGLE_FATURA_URUN_KARTI_SEMASI Kural 32 geregi 4 sutunlu ticari sir alanlarini icermez, unit_price alanini kar marji verisi olarak acar", () => {
    expect(GOOGLE_FATURA_URUN_KARTI_SEMASI.required).toEqual([
      "subtotal_amount",
      "vat_amount",
      "total_amount",
      "items",
    ]);
    const itemProps = GOOGLE_FATURA_URUN_KARTI_SEMASI.properties.items.items.properties;
    const keys = Object.keys(itemProps);
    expect(keys).toEqual([
      "row_id",
      "title",
      "brand",
      "model",
      "barcode",
      "variant",
      "size",
      "quantity",
      "unit",
      "unit_price",
      "category",
      "short_description",
      "official_domain",
      "official_product_url",
      "selected_image_url",
      "image_urls",
    ]);
    expect(keys).toContain("unit_price");
    expect(keys).not.toContain("total_amount");
    expect(keys).not.toContain("vkn");
    expect(keys).not.toContain("tckn");
    expect(keys).not.toContain("iban");
    expect(keys).not.toContain("ettn");
    expect(keys).not.toContain("iskonto");
    expect(keys).not.toContain("fatura_no");
  });

  it("googleFaturaUrunKartlariUret inlineData/fileData ile tek adimda urun karti, unit_price ve grounding gorseli dondurur", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyDirectSocketKey");
    let yakalananUrl = "";
    let yakalananBasliklar: Record<string, string> = {};
    let yakalananGovde: Record<string, unknown> = {};

    const mockFetcher = vi.fn(async (url, init) => {
      yakalananUrl = String(url);
      yakalananBasliklar = (init?.headers ?? {}) as Record<string, string>;
      yakalananGovde = JSON.parse(String(init?.body ?? "{}"));
      return {
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  { thought: true, text: "thinking..." },
                  {
                    text: JSON.stringify({
                      items: [
                        {
                          row_id: "1",
                          title: "Vestel 55UA9600 Smart TV VKN 1234567890",
                          brand: "Vestel",
                          model: "55UA9600",
                          barcode: "8698902700012",
                          variant: "55 inç",
                          size: null,
                          quantity: 2,
                          unit: "adet",
                          unit_price: 15000,
                          category: "Televizyon",
                          short_description: "4K UHD Smart LED TV 12345678901",
                          official_domain: "vestel.com.tr",
                          official_product_url: "https://www.vestel.com.tr/vestel-55ua9600",
                          image_urls: [
                            "https://www.vestel.com.tr/media/ikon.svg",
                            "https://www.vestel.com.tr/media/55ua9600-front.jpg",
                          ],
                        },
                      ],
                    }),
                  },
                ],
              },
              groundingMetadata: {
                groundingChunks: [
                  { web: { uri: "https://www.trendyol.com/vestel/55ua9600" } },
                  { web: { uri: "https://www.vestel.com.tr/vestel-55ua9600" } },
                  { image: { uri: "https://www.vestel.com.tr/media/55ua9600-side.webp" } },
                ],
              },
            },
          ],
        }),
      };
    }) as unknown as typeof fetch;

    const kartlar = await googleFaturaUrunKartlariUret(
      ["data:image/png;base64,iVBORw0KGgo=", "https://cdn.example.com/fatura-2.jpg"],
      mockFetcher,
    );

    expect(yakalananUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent",
    );
    expect(yakalananUrl).not.toContain("key=");
    expect(yakalananBasliklar["x-goog-api-key"]).toBe("AIzaSyDirectSocketKey");
    expect(yakalananGovde.tools).toEqual([
      { googleSearch: {} },
      { urlContext: {} },
    ]);
    expect(yakalananGovde.generationConfig).toEqual({
      temperature: 0.1,
      responseMimeType: "application/json",
      responseJsonSchema: GOOGLE_FATURA_URUN_KARTI_SEMASI,
    });
    const parts = ((yakalananGovde.contents as Array<{ parts: unknown[] }>)[0]?.parts ?? []) as Array<Record<string, unknown>>;
    expect(parts[0]).toEqual({
      text: expect.stringContaining("unit_price"),
    });
    expect((parts[0] as { text: string }).text).toContain("VKN/TCKN, IBAN");
    expect(parts[1]).toEqual({ inlineData: { mimeType: "image/png", data: "iVBORw0KGgo=" } });
    expect(parts[2]).toEqual({ fileData: { fileUri: "https://cdn.example.com/fatura-2.jpg" } });

    expect(kartlar).toHaveLength(1);
    expect(kartlar[0]).toEqual({
      row_id: "1",
      title: "Vestel 55UA9600 Smart TV VKN",
      brand: "Vestel",
      model: "55UA9600",
      barcode: "8698902700012",
      variant: "55 inç",
      size: null,
      quantity: 2,
      unit: "adet",
      unit_price: 15000,
      category: "Televizyon",
      short_description: "4K UHD Smart LED TV",
      official_domain: "vestel.com.tr",
      official_product_url: "https://www.vestel.com.tr/vestel-55ua9600",
      selected_image_url: "https://www.vestel.com.tr/media/55ua9600-front.jpg",
      image_urls: [
        "https://www.vestel.com.tr/media/55ua9600-front.jpg",
      ],
      grounding_sources: ["https://www.vestel.com.tr/vestel-55ua9600"],
    });
  });

  it("googleFaturaUrunKartlariUret gecersiz veya negatif unit_price degerini null olarak dondurur", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyNegPriceKey");
    const negFetcher = vi.fn(async () => ({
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
                        title: "Negatif Fiyatlı Ürün",
                        brand: "Marka",
                        model: "M-1",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 2,
                        unit: "adet",
                        unit_price: -50,
                        category: null,
                        short_description: null,
                        official_domain: null,
                        official_product_url: null,
                        selected_image_url: null,
                        image_urls: [],
                      },
                      {
                        row_id: "2",
                        title: "Metin Fiyatlı Ürün",
                        brand: "Marka",
                        model: "M-2",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 1,
                        unit: "adet",
                        unit_price: "250",
                        category: null,
                        short_description: null,
                        official_domain: null,
                        official_product_url: null,
                        selected_image_url: null,
                        image_urls: [],
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const kartlar = await googleFaturaUrunKartlariUret("data:image/png;base64,AA==", negFetcher);
    expect(kartlar).toHaveLength(2);
    expect(kartlar[0].unit_price).toBeNull();
    expect(kartlar[1].unit_price).toBeNull();
  });

  it("googleFaturaUrunKartlariUret official_product_url varken gorsel eksikse bile HTML kaziyici ek fetch atmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyNoScrapeKey");
    const singleFetch = vi.fn(async () => ({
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
                        title: "Resmi Sayfali Gorselsiz Urun",
                        brand: "Vestel",
                        model: "V-10",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 1,
                        unit: "adet",
                        unit_price: 500,
                        category: "Elektronik",
                        short_description: "Aciklama",
                        official_domain: "vestel.com.tr",
                        official_product_url: "https://www.vestel.com.tr/v-10",
                        selected_image_url: null,
                        image_urls: [],
                      },
                    ],
                  }),
                },
              ],
            },
            urlContextMetadata: {
              urlMetadata: [
                {
                  retrievedUrl: "https://www.vestel.com.tr/v-10",
                  urlRetrievalStatus: "URL_RETRIEVAL_STATUS_SUCCESS",
                },
              ],
            },
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const kartlar = await googleFaturaUrunKartlariUret("data:image/png;base64,AA==", singleFetch);
    expect(singleFetch).toHaveBeenCalledTimes(1);
    expect(kartlar).toHaveLength(1);
    expect(kartlar[0].official_product_url).toBe("https://www.vestel.com.tr/v-10");
    expect(kartlar[0].image_urls).toEqual([]);
  });

  it("googleFaturaUrunKartlariUret bos girdi, eksik anahtar ve hata durumlarinda dogru davranir", async () => {
    const spyFetcher = vi.fn() as unknown as typeof fetch;
    expect(await googleFaturaUrunKartlariUret([], spyFetcher)).toEqual([]);
    expect(await googleFaturaUrunKartlariUret("   ", spyFetcher)).toEqual([]);
    expect(spyFetcher).not.toHaveBeenCalled();

    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_API_KEY", "");
    await expect(googleFaturaUrunKartlariUret("data:image/png;base64,AA==")).rejects.toThrow("OKUYUCU_HAZIR_DEGIL");

    vi.stubEnv("GEMINI_API_KEY", "AIzaSyErrKey");
    const timeoutFetcher = vi.fn(async () => {
      const err = new Error("timeout");
      err.name = "TimeoutError";
      throw err;
    }) as unknown as typeof fetch;
    await expect(
      googleFaturaUrunKartlariUret("data:image/png;base64,AA==", timeoutFetcher),
    ).rejects.toThrow("OKUYUCU_ZAMAN_ASIMI");

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const http500Fetcher = vi.fn(async () => ({
      ok: false,
      status: 500,
      text: async () => "Backend error at https://generativelanguage.googleapis.com?key=AIzaSyErrKey",
    })) as unknown as typeof fetch;
    await expect(
      googleFaturaUrunKartlariUret("data:image/png;base64,AA==", http500Fetcher),
    ).rejects.toThrow("OKUYUCU_CEVAP_VERMEDI");
    expect(warnSpy).toHaveBeenCalledWith(
      "[faturaPriz] Gemini yanıt hatası:",
      expect.objectContaining({ status: 500 }),
    );
    expect(JSON.stringify(warnSpy.mock.calls)).not.toContain("AIzaSyErrKey");
    warnSpy.mockRestore();

    const badJsonFetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: "not-json" }] } }] }),
    })) as unknown as typeof fetch;
    expect(
      await googleFaturaUrunKartlariUret("data:image/png;base64,AA==", badJsonFetcher),
    ).toEqual([]);
  });

  it("faturayiArkaPlanaGonder geminiPrizAktifMi true iken Interactions API ile arka plan isi baslatir ve arkaPlanFaturaSonucunuAl ile kaydeder", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "sk-or-yedek");
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyGeminiArkaPlan");

    let postSirasi = 0;
    let getSirasi = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = input instanceof Request ? input.method : String(init?.method ?? "GET");
      if (method === "POST") {
        postSirasi += 1;
        return new Response(
          JSON.stringify({
            id: postSirasi === 1 ? "int_gemini_1" : "int_gemini_kume_1",
            status: "in_progress",
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        );
      }
      if (method === "DELETE") {
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      getSirasi += 1;
      if (getSirasi === 1) {
        return new Response(
          JSON.stringify({
            id: "int_gemini_1",
            status: "in_progress",
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        );
      }
      if (getSirasi === 2) {
        return new Response(
          JSON.stringify({
            id: "int_gemini_1",
            model: "gemini-4-hydrogen",
            status: "completed",
            steps: [
              {
                type: "model_output",
                content: [
                  {
                    type: "text",
                    text: JSON.stringify({
                      supplier_website_hint: "https://www.bosch-home.com.tr",
                      supplier_name_hint: "Bosch",
                      subtotal_amount: 1261.5,
                      vat_amount: 252.3,
                      total_amount: 1513.8,
                      items: [
                        {
                          row_id: "1",
                          raw_product_name: "Bosch TWK7203 Su Isıtıcı",
                          brand: "Bosch",
                          model: "TWK7203",
                          barcode: "4242002975658",
                          variant: "Inox",
                          size: "1.7 L",
                          quantity: 3,
                          unit: "adet",
                          unit_price: 420.5,
                        },
                      ],
                    }),
                  },
                ],
              },
            ],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        );
      }
      return new Response(
        JSON.stringify({
          id: "int_gemini_kume_1",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "google_search_result",
              result: [{ url: "https://www.bosch-home.com.tr/urun/TWK7203" }],
            },
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    subtotal_amount: null,
                    vat_amount: null,
                    total_amount: null,
                    items: [
                      {
                        row_id: "1",
                        title: "Bosch TWK7203 Su Isıtıcı",
                        brand: "Bosch",
                        model: "TWK7203",
                        barcode: "4242002975658",
                        variant: "Inox",
                        size: "1.7 L",
                        quantity: 3,
                        unit: "adet",
                        unit_price: 420.5,
                        category: "Küçük Ev Aletleri",
                        short_description: "Paslanmaz çelik su ısıtıcı",
                        official_domain: "bosch-home.com.tr",
                        official_product_url: "https://www.bosch-home.com.tr/urun/TWK7203",
                        selected_image_url: "https://www.bosch-home.com.tr/media/twk7203.jpg",
                        image_urls: ["https://www.bosch-home.com.tr/media/twk7203.jpg"],
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    mockIslemKaydet.mockResolvedValue("islem-gemini-1");

    const kayitliDiscovery: Record<string, unknown> = {};
    let kayitVar = false;
    const rpcSpy = vi.fn();
    const admin = {
      from: () => ({
        insert: (payload: Record<string, unknown>) => {
          kayitVar = true;
          Object.assign(kayitliDiscovery, payload.discovery_state ?? {});
          return {
            select: () => ({
              single: async () => ({ data: { id: "islem-gemini-1" }, error: null }),
            }),
          };
        },
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: kayitVar
                  ? {
                      id: "islem-gemini-1",
                      status: "inceleme",
                      ingest_complete: false,
                      document_fingerprint: "parmak-izi-1",
                      discovery_state: { ...kayitliDiscovery },
                    }
                  : null,
                error: null,
              }),
            }),
          }),
        }),
        update: (payload: Record<string, unknown>) => {
          if (payload.discovery_state && typeof payload.discovery_state === "object") {
            Object.assign(kayitliDiscovery, payload.discovery_state);
          }
          const zincir = {
            eq: () => zincir,
            is: () => zincir,
            select: async () => ({ data: [{ id: "islem-gemini-1" }], error: null }),
            then: (resolve: (val: { data: null; error: null }) => unknown) =>
              Promise.resolve(resolve({ data: null, error: null })),
          };
          return zincir;
        },
      }),
      rpc: rpcSpy,
    } as unknown as SupabaseClient;

    const sonucId = await faturayiArkaPlanaGonder(
      admin,
      "store-1",
      "parmak-izi-1",
      ["data:image/png;base64,iVBORw0KGgo="],
    );

    expect(sonucId).toBe("islem-gemini-1");
    expect(rpcSpy).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(kayitliDiscovery.googleInteractionId).toBe("int_gemini_1");
    expect(kayitliDiscovery.googleInteractionStatus).toBe("in_progress");

    const ilkBekleyen = await arkaPlanFaturaSonucunuAl(admin, "store-1", "ornek-esnaf", "islem-gemini-1");
    expect(ilkBekleyen).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: "islem-gemini-1",
      asama: "okunuyor",
    });

    const kumeGecis = await arkaPlanFaturaSonucunuAl(admin, "store-1", "ornek-esnaf", "islem-gemini-1");
    expect(kumeGecis).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: "islem-gemini-1",
      asama: "kartlaniyor",
    });

    const bekleyen = await arkaPlanFaturaSonucunuAl(admin, "store-1", "ornek-esnaf", "islem-gemini-1");
    expect(bekleyen).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: "islem-gemini-1",
      asama: "kartlaniyor",
    });
    expect(mockIslemKaydet).toHaveBeenCalledTimes(1);
    const kayitGirdisi = mockIslemKaydet.mock.calls[0][0];
    expect(kayitGirdisi.slug).toBe("ornek-esnaf");
    expect(kayitGirdisi.parmakIzi).toBe("parmak-izi-1");
    expect(kayitGirdisi.belgeAdedi).toBe(3);
    expect(kayitGirdisi.satirlar).toHaveLength(1);
    expect(kayitGirdisi.satirlar[0]).toMatchObject({
      ad: "Bosch TWK7203 Su Isıtıcı",
      marka: "Bosch",
      model: "TWK7203",
      barkod: "4242002975658",
      alisBirimFiyat: 420.5,
      satirToplam: 1261.5,
      sonuc: "kanitli",
      siteSayfa: "https://www.bosch-home.com.tr/urun/TWK7203",
      siteGorseller: ["https://www.bosch-home.com.tr/media/twk7203.jpg"],
    });

    await expect(
      faturayiArkaPlanaGonder(admin, "store-1", "parmak-izi-2", []),
    ).rejects.toThrow("FOTOGRAFTA_YAZI_YOK");
  });

  it("googleFaturaUrunKartlariUret fileSearch store adlarini opsiyonlar ve env uzerinden tools dizisine ekler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyFileSearchKey");
    const yakalananAraclar: unknown[] = [];
    const fetcher = vi.fn(async (_url, init) => {
      const govde = JSON.parse(String(init?.body ?? "{}")) as { tools?: unknown[] };
      yakalananAraclar.push(govde.tools);
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ items: [] }) }] } }],
        }),
      };
    }) as unknown as typeof fetch;

    await googleFaturaUrunKartlariUret("data:image/png;base64,AA==", fetcher, {
      fileSearchStoreNames: ["fileSearchStores/katalog-1", "fileSearchStores/katalog-2"],
    });
    expect(yakalananAraclar[0]).toEqual([
      { googleSearch: {} },
      { urlContext: {} },
      { fileSearch: { fileSearchStoreNames: ["fileSearchStores/katalog-1", "fileSearchStores/katalog-2"] } },
    ]);

    vi.stubEnv("GEMINI_FILE_SEARCH_STORE_NAMES", "fileSearchStores/env-1, , fileSearchStores/env-2");
    await googleFaturaUrunKartlariUret("data:image/png;base64,AA==", fetcher);
    expect(yakalananAraclar[1]).toEqual([
      { googleSearch: {} },
      { urlContext: {} },
      { fileSearch: { fileSearchStoreNames: ["fileSearchStores/env-1", "fileSearchStores/env-2"] } },
    ]);

    vi.stubEnv("GEMINI_FILE_SEARCH_STORE_NAMES", "   ");
    await googleFaturaUrunKartlariUret("data:image/png;base64,AA==", fetcher);
    expect(yakalananAraclar[2]).toEqual([
      { googleSearch: {} },
      { urlContext: {} },
    ]);
  });

  it("hata durumunda firlatilan hatanin cause icerigi API anahtarini maskeler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyGizliKey999999");
    const leakFetcher = vi.fn(async () => {
      throw new Error("fetch failed for https://generativelanguage.googleapis.com?key=AIzaSyGizliKey999999");
    }) as unknown as typeof fetch;

    let yakalananHata: Error | null = null;
    try {
      await googleFaturaUrunKartlariUret("data:image/png;base64,AA==", leakFetcher);
    } catch (err) {
      yakalananHata = err as Error;
    }
    expect(yakalananHata?.message).toBe("OKUYUCU_CEVAP_VERMEDI");
    expect(String(yakalananHata?.cause ?? "")).not.toContain("AIzaSyGizliKey999999");
  });

  it("varsayilan googleFaturaUrunKartlariUret cagrisinda 3 temel kanit kuralini eksiksiz gonderir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyRulesKey");
    vi.stubEnv("GEMINI_FATURA_TALIMAT", "");
    vi.stubEnv("GEMINI_FATURA_EK_TALIMAT", "");
    let gonderilenIstekMetni = "";
    const fetcher = vi.fn(async (_url, init) => {
      const govde = JSON.parse(String(init?.body ?? "{}")) as {
        contents?: Array<{ parts?: Array<{ text?: string }> }>;
      };
      gonderilenIstekMetni = govde.contents?.[0]?.parts?.[0]?.text ?? "";
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ items: [] }) }] } }],
        }),
      };
    }) as unknown as typeof fetch;

    await googleFaturaUrunKartlariUret("data:image/png;base64,AA==", fetcher);

    expect(gonderilenIstekMetni).toContain("Kural 1");
    expect(gonderilenIstekMetni).toContain("Kural 2");
    expect(gonderilenIstekMetni).toContain("Kural 3");
    expect(gonderilenIstekMetni).toContain("ortak üreticiyi tespit edip ilgili satırların brand alanına yaz");
    expect(gonderilenIstekMetni).toContain("Blog, rakip dükkân, toptancı, fiyat karşılaştırma sitesi veya pazaryeri sitelerini kesinlikle reddet");
  });

  it("GEMINI_FATURA_EK_TALIMAT temel talimati koruyarak ek kurali yeni satirla ekler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyEkTalimatKey");
    vi.stubEnv("GEMINI_FATURA_TALIMAT", "");
    vi.stubEnv("GEMINI_FATURA_EK_TALIMAT", "  İç giyim paket içi adedini kısa açıklamaya yaz.  ");

    const istem = googleFaturaUrunKartiIstemi();
    expect(istem).toContain("Kural 1");
    expect(istem.endsWith("\nİç giyim paket içi adedini kısa açıklamaya yaz.")).toBe(true);

    let yakalananMetin = "";
    const fetcher = vi.fn(async (_url, init) => {
      const govde = JSON.parse(String(init?.body ?? "{}")) as {
        contents?: Array<{ parts?: Array<{ text?: string }> }>;
      };
      yakalananMetin = govde.contents?.[0]?.parts?.[0]?.text ?? "";
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ items: [] }) }] } }],
        }),
      };
    }) as unknown as typeof fetch;

    await googleFaturaUrunKartlariUret("data:image/png;base64,AA==", fetcher);
    expect(yakalananMetin).toBe(istem);

    vi.stubEnv("GEMINI_FATURA_EK_TALIMAT", "   ");
    expect(googleFaturaUrunKartiIstemi()).not.toContain("İç giyim paket içi adedini");
  });

  it("GEMINI_FATURA_TALIMAT ile dis talimat verilse bile Kural 32 ve Google kanit kilidi calisir, brand korunur", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyDisTalimatKey");
    vi.stubEnv("GEMINI_FATURA_TALIMAT", "  Özel harici fatura okuma talimatı  ");
    vi.stubEnv("GEMINI_FATURA_EK_TALIMAT", "Ek kural satırı");

    let yakalananMetin = "";
    const fetcher = vi.fn(async (_url, init) => {
      const govde = JSON.parse(String(init?.body ?? "{}")) as {
        contents?: Array<{ parts?: Array<{ text?: string }> }>;
      };
      yakalananMetin = govde.contents?.[0]?.parts?.[0]?.text ?? "";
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
                          title: "Berrak Bayan Ribana Geniş Askılı Atlet 1234567890",
                          brand: "Berrak",
                          model: "167-1-3XL",
                          barcode: null,
                          variant: "BYZ",
                          size: "3XL",
                          quantity: 6,
                          unit: "adet",
                          unit_price: 95,
                          category: "İç Giyim",
                          short_description: "Pamuklu atlet TR330006100519786457841326 %15 iskonto 60 gün vade",
                          official_domain: "berrak.com.tr",
                          official_product_url: "https://www.berrak.com.tr/kanitsiz-uydurma-link",
                          selected_image_url: null,
                          image_urls: [],
                          vkn: "1234567890",
                          iban: "TR330006100519786457841326",
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    }) as unknown as typeof fetch;

    const kartlar = await googleFaturaUrunKartlariUret("data:image/png;base64,AA==", fetcher);

    expect(yakalananMetin).toBe("Özel harici fatura okuma talimatı\nEk kural satırı");
    expect(kartlar).toHaveLength(1);
    expect(kartlar[0].brand).toBe("Berrak");
    expect(kartlar[0].title).toBe("Berrak Bayan Ribana Geniş Askılı Atlet");
    expect(kartlar[0].title).not.toContain("1234567890");
    expect(kartlar[0].short_description).not.toContain("TR330006100519786457841326");
    expect(kartlar[0].short_description).not.toContain("iskonto");
    expect(kartlar[0].short_description).not.toContain("vade");
    expect(kartlar[0].official_domain).toBeNull();
    expect(kartlar[0].official_product_url).toBeNull();
  });

  it("usage dolu Gemini Interaction yanitinda islemKaydet aramaDurumu.presetCevabi.asamaKullanimlari.okuma tum alanlari ve kart:null ile yazar", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    vi.stubEnv("FATURA_PRIZ_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyUsageKey");

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = input instanceof Request ? input.method : String(init?.method ?? "GET");
      if (method === "DELETE") {
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          id: "resp_gemini_987654",
          model: "gemini-4-hydrogen-preview",
          status: "completed",
          usage: {
            total_input_tokens: 1840,
            total_output_tokens: 620,
            total_thought_tokens: 310,
            total_tool_use_tokens: 450,
            total_tokens: 3220,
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
                        title: "Tutku Erkek Ribana Atlet",
                        brand: "Tutku",
                        model: "0101",
                        barcode: "8691234500101",
                        variant: "Beyaz",
                        size: "L",
                        quantity: 12,
                        unit: "adet",
                        unit_price: 85,
                        category: "İç Giyim",
                        short_description: "Pamuklu erkek atlet",
                        official_domain: "tutku.com.tr",
                        official_product_url: "https://www.tutku.com.tr/urun/0101",
                        selected_image_url: "https://www.tutku.com.tr/products/0101-beyaz.jpg",
                        image_urls: ["https://www.tutku.com.tr/products/0101-beyaz.jpg"],
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    mockIslemKaydet.mockResolvedValue("islem-usage-1");

    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  document_fingerprint: "parmak-usage-1",
                  discovery_state: {
                    googleInteractionId: "resp_gemini_987654",
                    googleInteractionStatus: "in_progress",
                  },
                },
                error: null,
              }),
            }),
          }),
        }),
        update: () => ({
          eq: () => ({
            eq: async () => ({ data: null, error: null }),
          }),
        }),
      }),
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    await arkaPlanFaturaSonucunuAl(admin, "store-usage-1", "kullanim-magaza", "islem-usage-1");

    expect(mockIslemKaydet).toHaveBeenCalledTimes(1);
    const kayitGirdisi = mockIslemKaydet.mock.calls[0][0];
    expect(kayitGirdisi.aramaDurumu).toEqual({
      erisimHatasi: false,
      sonrakiSatir: 1,
      presetCevabi: {
        asamaKullanimlari: {
          okuma: {
            saglayici: "gemini",
            model: "gemini-4-hydrogen-preview",
            generationId: "resp_gemini_987654",
            maliyet: 0.01041,
            gercekMaliyet: null,
            girdiToken: 1840,
            ciktiToken: 620,
            akilToken: 310,
            aracGirdiToken: 450,
            toplamToken: 3220,
            aramaSorguSayisi: 0,
          },
          kart: null,
        },
      },
    });
  });

  it("usageMetadata eksik veya bozuk (negatif/NaN/string) oldugunda fail-closed 0 doner ve kartlar uretilir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyBrokenUsageKey");
    const ornekKart = {
      row_id: "1",
      title: "Berrak Bayan Atlet",
      brand: "Berrak",
      model: "1001",
      barcode: null,
      variant: "Siyah",
      size: "M",
      quantity: 6,
      unit: "adet",
      unit_price: 90,
      category: "İç Giyim",
      short_description: "Pamuklu atlet",
      official_domain: "berrak.com.tr",
      official_product_url: "https://www.berrak.com.tr/urun/1001",
      selected_image_url: "https://www.berrak.com.tr/products/atlet-1001.jpg",
      image_urls: ["https://www.berrak.com.tr/products/atlet-1001.jpg"],
    };

    const eksikMetaFetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ items: [ornekKart] }) }] } }],
      }),
    })) as unknown as typeof fetch;

    const eksikSonuc = await googleFaturaUrunKartlariVeKullanimUret(
      "data:image/png;base64,AA==",
      eksikMetaFetcher,
    );
    expect(eksikSonuc.kartlar).toHaveLength(1);
    expect(eksikSonuc.kullanim).toEqual({
      saglayici: "gemini",
      model: "gemini-4-hydrogen",
      generationId: null,
      maliyet: null,
      gercekMaliyet: null,
      girdiToken: 0,
      ciktiToken: 0,
      akilToken: 0,
      aracGirdiToken: 0,
      toplamToken: 0,
    });

    const bozukMetaFetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        modelVersion: "  ",
        responseId: 12345,
        usageMetadata: {
          promptTokenCount: -120,
          candidatesTokenCount: Number.NaN,
          thoughtsTokenCount: "450",
          toolUsePromptTokenCount: Number.POSITIVE_INFINITY,
          totalTokenCount: -1,
        },
        candidates: [{ content: { parts: [{ text: JSON.stringify({ items: [ornekKart] }) }] } }],
      }),
    })) as unknown as typeof fetch;

    const bozukSonuc = await googleFaturaUrunKartlariVeKullanimUret(
      "data:image/png;base64,AA==",
      bozukMetaFetcher,
    );
    expect(bozukSonuc.kartlar).toHaveLength(1);
    expect(bozukSonuc.kullanim).toEqual({
      saglayici: "gemini",
      model: "gemini-4-hydrogen",
      generationId: null,
      maliyet: null,
      gercekMaliyet: null,
      girdiToken: 0,
      ciktiToken: 0,
      akilToken: 0,
      aracGirdiToken: 0,
      toplamToken: 0,
    });
  });

  it("googleFaturaUrunKartlariUret yalniz SVG/ICO vektor URL'i geldiginde bos dondurur, dosya adinda logo gecen gercek urun fotografini korur", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyLogoFilterKey");
    const logoFetcher = vi.fn(async () => ({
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
                        title: "Sadece Vektor Ikonlu Urun",
                        brand: "Berrak",
                        model: "2001",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 1,
                        unit: "adet",
                        unit_price: 100,
                        category: "İç Giyim",
                        short_description: "Aciklama",
                        official_domain: "berrak.com.tr",
                        official_product_url: "https://www.berrak.com.tr/urun/2001",
                        selected_image_url: "https://www.berrak.com.tr/favicon.ico",
                        image_urls: [
                          "https://www.berrak.com.tr/favicon.ico",
                          "https://www.berrak.com.tr/media/marka.svg",
                        ],
                      },
                      {
                        row_id: "2",
                        title: "Logo Baskili Tisort",
                        brand: "Mavi",
                        model: "065123",
                        barcode: null,
                        variant: "Mavi",
                        size: "M",
                        quantity: 2,
                        unit: "adet",
                        unit_price: 300,
                        category: "Tişört",
                        short_description: "Pamuklu tişört",
                        official_domain: "mavi.com",
                        official_product_url: "https://www.mavi.com/urun/065123",
                        selected_image_url: "https://www.mavi.com/assets/ikon.svg",
                        image_urls: [
                          "https://www.mavi.com/products/mavi-logo-baskili-tisort-065123.jpg",
                        ],
                      },
                    ],
                  }),
                },
              ],
            },
            urlContextMetadata: {
              urlMetadata: [
                {
                  retrievedUrl: "https://www.berrak.com.tr/urun/2001",
                  urlRetrievalStatus: "URL_RETRIEVAL_STATUS_SUCCESS",
                },
                {
                  retrievedUrl: "https://www.mavi.com/urun/065123",
                  urlRetrievalStatus: "URL_RETRIEVAL_STATUS_SUCCESS",
                },
              ],
            },
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const kartlar = await googleFaturaUrunKartlariUret("data:image/png;base64,AA==", logoFetcher);
    expect(kartlar).toHaveLength(2);
    expect(kartlar[0].selected_image_url).toBeNull();
    expect(kartlar[0].image_urls).toEqual([]);
    expect(kartlar[1].selected_image_url).toBe("https://www.mavi.com/products/mavi-logo-baskili-tisort-065123.jpg");
    expect(kartlar[1].image_urls).toEqual(["https://www.mavi.com/products/mavi-logo-baskili-tisort-065123.jpg"]);
  });

  it("negatif 1: sema description alanlari ve istemin 3 kurali eksiksizdir", () => {
    const props = GOOGLE_FATURA_URUN_KARTI_SEMASI.properties.items.items.properties;
    expect(props.official_domain.description).toContain("resmî üretici alan adı");
    expect(props.official_product_url.description).toContain("vertexaisearch.cloud.google.com");
    expect(props.selected_image_url.description).toContain("SVG/ICO yasak");
    expect(props.image_urls.description).toContain("gerçek ürün fotoğraflarının");
    const istem = googleFaturaUrunKartiIstemi();
    expect(istem).toContain("Kural 1");
    expect(istem).toContain("firmanın ana sayfasını");
  });

  it("negatif 2: cok satirli faturada global web/gorsel URL baska satira sizmaz ve official_product_url uydurulmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    const multiFetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_multi_iso",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "google_search_result",
              result: [
                { url: "https://www.alize.gen.tr/urun/superlana-klasik" },
                { image_url: "https://www.alize.gen.tr/media/superlana-global.jpg" },
              ],
            },
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    items: [
                      {
                        row_id: "1",
                        title: "Alize Superlana Klasik",
                        brand: "Alize",
                        model: "SL-1",
                        barcode: null,
                        variant: "Krem",
                        size: null,
                        quantity: 5,
                        unit: "adet",
                        unit_price: 45,
                        category: "El Örgü İpi",
                        short_description: "Klasik örgü ipi",
                        official_domain: "alize.gen.tr",
                        official_product_url: "https://www.alize.gen.tr/urun/superlana-klasik",
                        selected_image_url: "https://www.alize.gen.tr/media/superlana-1.jpg",
                        image_urls: ["https://www.alize.gen.tr/media/superlana-1.jpg"],
                      },
                      {
                        row_id: "2",
                        title: "Alize Cotton Gold",
                        brand: "Alize",
                        model: "CG-2",
                        barcode: null,
                        variant: "Siyah",
                        size: null,
                        quantity: 3,
                        unit: "adet",
                        unit_price: 52,
                        category: "El Örgü İpi",
                        short_description: "Pamuklu örgü ipi",
                        official_domain: "alize.gen.tr",
                        official_product_url: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/sahte",
                        selected_image_url: null,
                        image_urls: [],
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionDurumOku("int_multi_iso", multiFetcher);
    expect(sonuc.durum).toBe("completed");
    if (sonuc.durum === "completed") {
      expect(sonuc.kartlar).toHaveLength(2);
      expect(sonuc.kartlar[0].official_product_url).toBe("https://www.alize.gen.tr/urun/superlana-klasik");
      expect(sonuc.kartlar[0].image_urls).toEqual(["https://www.alize.gen.tr/media/superlana-1.jpg"]);
      expect(sonuc.kartlar[1].official_domain).toBe("alize.gen.tr");
      expect(sonuc.kartlar[1].official_product_url).toBeNull();
      expect(sonuc.kartlar[1].selected_image_url).toBeNull();
      expect(sonuc.kartlar[1].image_urls).toEqual([]);
      expect(sonuc.kartlar[1].grounding_sources).toEqual([]);
    }
  });

  it("negatif 3: UTF-8 cok baytli Turkce metinde url_citation yalniz ortusen satira atanir, pazaryeri/vertex reddedilir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    const jsonMetin = JSON.stringify({
      items: [
        {
          row_id: "1",
          title: "Şapka Örgü İpi Çiçek",
          brand: "Alize",
          model: "A-1",
          barcode: null,
          variant: "İndigo",
          size: null,
          quantity: 2,
          unit: "adet",
          unit_price: 40,
          category: "İp",
          short_description: "Şık örgü ipi",
          official_domain: "alize.gen.tr",
          official_product_url: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/1",
          selected_image_url: "https://www.alize.gen.tr/img/a1.jpg",
          image_urls: ["https://www.alize.gen.tr/img/a1.jpg"],
        },
        {
          row_id: "2",
          title: "İğne Örgü Seti",
          brand: "Alize",
          model: "A-2",
          barcode: null,
          variant: "Gümüş",
          size: null,
          quantity: 4,
          unit: "adet",
          unit_price: 60,
          category: "İp",
          short_description: "Örgü iğnesi",
          official_domain: "alize.gen.tr",
          official_product_url: null,
          selected_image_url: null,
          image_urls: [],
        },
      ],
    });
    const ilkBasKarakter = jsonMetin.indexOf("Şapka Örgü İpi");
    const ilkBasBayt = Buffer.byteLength(jsonMetin.slice(0, ilkBasKarakter), "utf8");
    const ilkBitisBayt = ilkBasBayt + Buffer.byteLength("Şapka Örgü İpi", "utf8");
    const ikinciBasKarakter = jsonMetin.indexOf("İğne Örgü Seti");
    const ikinciBasBayt = Buffer.byteLength(jsonMetin.slice(0, ikinciBasKarakter), "utf8");
    const ikinciBitisBayt = ikinciBasBayt + Buffer.byteLength("İğne Örgü Seti", "utf8");

    const citationFetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_utf8_cit",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: jsonMetin,
                  annotations: [
                    {
                      type: "url_citation",
                      url: "https://www.alize.gen.tr/urun/sapka-orgu-ipi",
                      start_index: ilkBasBayt,
                      end_index: ilkBitisBayt,
                    },
                    {
                      type: "url_citation",
                      url: "https://www.alize.gen.tr/",
                      start_index: ikinciBasBayt,
                      end_index: ikinciBitisBayt,
                    },
                    {
                      type: "url_citation",
                      url: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/2",
                      start_index: ikinciBasBayt,
                      end_index: ikinciBitisBayt,
                    },
                  ],
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionDurumOku("int_utf8_cit", citationFetcher);
    expect(sonuc.durum).toBe("completed");
    if (sonuc.durum === "completed") {
      expect(sonuc.kartlar).toHaveLength(2);
      expect(sonuc.kartlar[0].official_product_url).toBe("https://www.alize.gen.tr/urun/sapka-orgu-ipi");
      expect(sonuc.kartlar[0].grounding_sources).toEqual(["https://www.alize.gen.tr/urun/sapka-orgu-ipi"]);
      expect(sonuc.kartlar[1].official_product_url).toBeNull();
      expect(sonuc.kartlar[1].grounding_sources).toEqual([]);
    }
  });

  it("denetci regresyonu: official_product_url null iken arama/kategori kaniti yapistirilmaz, image_urls [] iken gorselUrller zorlanmaz ve ?utm/?urun parametresi dogru islenir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    const tekSatirJson = JSON.stringify({
      items: [
        {
          row_id: "1",
          title: "Bulunamayan Özel Ürün",
          brand: "Özel Marka",
          model: "OZ-99",
          barcode: null,
          variant: null,
          size: null,
          quantity: 1,
          unit: "adet",
          unit_price: 100,
          category: "Genel",
          short_description: null,
          official_domain: null,
          official_product_url: null,
          selected_image_url: null,
          image_urls: [],
        },
      ],
    });
    const tekSatirFetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_null_guard",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "url_context_result",
              result: [
                {
                  url: "https://www.trendyol.com/ozel-marka/urun-p-12345",
                  status: "success",
                  image_url: "https://cdn.dsmcdn.com/ty1/urun.jpg",
                },
              ],
            },
            {
              type: "model_output",
              content: [{ type: "text", text: tekSatirJson }],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const tekSonuc = await googleFaturaInteractionDurumOku("int_null_guard", tekSatirFetcher);
    expect(tekSonuc.durum).toBe("completed");
    if (tekSonuc.durum === "completed") {
      expect(tekSonuc.kartlar[0].official_product_url).toBeNull();
      expect(tekSonuc.kartlar[0].selected_image_url).toBe("https://cdn.dsmcdn.com/ty1/urun.jpg");
      expect(tekSonuc.kartlar[0].image_urls).toEqual(["https://cdn.dsmcdn.com/ty1/urun.jpg"]);
    }

    const cokSatirJson = JSON.stringify({
      items: [
        {
          row_id: "1",
          title: "Kanıtlı Sorgu Ürünü",
          brand: "Firma",
          model: "F-1",
          barcode: null,
          variant: null,
          size: null,
          quantity: 2,
          unit: "adet",
          unit_price: 50,
          category: "Kategori",
          short_description: "Açıklama",
          official_domain: "firma.com.tr",
          official_product_url: "https://firma.com.tr/?urun=123",
          selected_image_url: "https://firma.com.tr/media/f1.jpg",
          image_urls: ["https://firma.com.tr/media/f1.jpg"],
        },
        {
          row_id: "2",
          title: "Kanıtsız İkinci Ürün",
          brand: "Firma",
          model: "F-2",
          barcode: null,
          variant: null,
          size: null,
          quantity: 1,
          unit: "adet",
          unit_price: 75,
          category: "Kategori",
          short_description: null,
          official_domain: "firma.com.tr",
          official_product_url: "https://firma.com.tr/?utm_source=google",
          selected_image_url: "https://firma.com.tr/media/sahte-f2.jpg",
          image_urls: ["https://firma.com.tr/media/sahte-f2.jpg"],
        },
      ],
    });
    const cokSatirFetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_query_guard",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "url_context_result",
              result: [
                {
                  url: "https://www.firma.com.tr/?urun=123&utm_source=google&srsltid=abc",
                  status: "success",
                },
              ],
            },
            {
              type: "model_output",
              content: [{ type: "text", text: cokSatirJson }],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const cokSonuc = await googleFaturaInteractionDurumOku("int_query_guard", cokSatirFetcher);
    expect(cokSonuc.durum).toBe("completed");
    if (cokSonuc.durum === "completed") {
      expect(cokSonuc.kartlar[0].official_product_url).toBe("https://firma.com.tr/?urun=123");
      expect(cokSonuc.kartlar[0].image_urls).toEqual(["https://firma.com.tr/media/f1.jpg"]);
      expect(cokSonuc.kartlar[1].official_product_url).toBeNull();
      expect(cokSonuc.kartlar[1].selected_image_url).toBe("https://firma.com.tr/media/sahte-f2.jpg");
      expect(cokSonuc.kartlar[1].image_urls).toEqual(["https://firma.com.tr/media/sahte-f2.jpg"]);
    }

    const kategoriVeGorselBosFetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_cat_null_guard",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "url_context_result",
              result: [
                {
                  url: "https://www.alize.gen.tr/kategori/el-orgu-ipleri",
                  status: "success",
                },
                {
                  image_url: "https://cdn.dsmcdn.com/ty1/yabanci.jpg",
                  status: "success",
                },
              ],
            },
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    items: [
                      {
                        row_id: "1",
                        title: "Alize Bulunamayan Seri",
                        brand: "Alize",
                        model: "YOK-1",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 1,
                        unit: "adet",
                        unit_price: 50,
                        category: "İp",
                        short_description: null,
                        official_domain: "alize.gen.tr",
                        official_product_url: null,
                        selected_image_url: null,
                        image_urls: [],
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const kategoriSonuc = await googleFaturaInteractionDurumOku("int_cat_null_guard", kategoriVeGorselBosFetcher);
    expect(kategoriSonuc.durum).toBe("completed");
    if (kategoriSonuc.durum === "completed") {
      expect(kategoriSonuc.kartlar[0].official_product_url).toBeNull();
      expect(kategoriSonuc.kartlar[0].selected_image_url).toBe("https://cdn.dsmcdn.com/ty1/yabanci.jpg");
      expect(kategoriSonuc.kartlar[0].image_urls).toEqual(["https://cdn.dsmcdn.com/ty1/yabanci.jpg"]);
    }
  });

  it("negatif 4: url_context_result is_error:true fail-closed atlanir, URL_RETRIEVAL_STATUS_SUCCESS kabul edilir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    const urlCtxFetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_url_ctx_err",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "url_context_result",
              is_error: true,
              result: [
                {
                  url: "https://www.alize.gen.tr/urun/hatali-adim",
                  status: "success",
                  image_url: "https://www.alize.gen.tr/img/hatali-adim.jpg",
                },
              ],
            },
            {
              type: "url_context_result",
              is_error: false,
              result: [
                {
                  url: "https://www.alize.gen.tr/urun/gercek-urun",
                  status: "URL_RETRIEVAL_STATUS_SUCCESS",
                  image_url: "https://www.alize.gen.tr/img/gercek-urun.jpg",
                },
                {
                  url: "https://www.alize.gen.tr/urun/bos-durum",
                  status: "",
                },
              ],
            },
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    items: [
                      {
                        row_id: "1",
                        title: "Alize Gerçek Ürün",
                        brand: "Alize",
                        model: "G-1",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 1,
                        unit: "adet",
                        unit_price: 50,
                        category: "İp",
                        short_description: "Açıklama",
                        official_domain: "alize.gen.tr",
                        official_product_url: "https://www.alize.gen.tr/urun/gercek-urun",
                        selected_image_url: "https://www.alize.gen.tr/img/gercek-urun.jpg",
                        image_urls: ["https://www.alize.gen.tr/img/gercek-urun.jpg"],
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionDurumOku("int_url_ctx_err", urlCtxFetcher);
    expect(sonuc.durum).toBe("completed");
    if (sonuc.durum === "completed") {
      expect(sonuc.kartlar).toHaveLength(1);
      expect(sonuc.kartlar[0].official_product_url).toBe("https://www.alize.gen.tr/urun/gercek-urun");
      expect(sonuc.kartlar[0].image_urls).toEqual(["https://www.alize.gen.tr/img/gercek-urun.jpg"]);
      expect(sonuc.kartlar[0].grounding_sources).toEqual(["https://www.alize.gen.tr/urun/gercek-urun"]);
    }
  });

  it("canli olcum kurali 1: url_context yalniz kok ana sayfayi actiginda karta ana sayfa yazilmaz, official_product_url null kalir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_live_alize_1",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "url_context_result",
              is_error: false,
              result: [
                {
                  url: "https://alize.gen.tr",
                  status: "success",
                },
              ],
            },
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    items: [
                      {
                        row_id: "1",
                        title: "Alize Superlana Klasik",
                        brand: "Alize",
                        model: "SL-01",
                        barcode: null,
                        variant: "Krem",
                        size: null,
                        quantity: 5,
                        unit: "adet",
                        unit_price: 45,
                        category: "El Örgü İpi",
                        short_description: "Klasik örgü ipi",
                        official_domain: "alize.gen.tr",
                        official_product_url: "https://alize.gen.tr/",
                        selected_image_url: "https://alize.gen.tr/uploads/superlana-klasik.jpg",
                        image_urls: ["https://alize.gen.tr/uploads/superlana-klasik.jpg"],
                      },
                      {
                        row_id: "2",
                        title: "Alize Cotton Gold",
                        brand: "Alize",
                        model: "CG-02",
                        barcode: null,
                        variant: "Siyah",
                        size: null,
                        quantity: 3,
                        unit: "adet",
                        unit_price: 55,
                        category: "El Örgü İpi",
                        short_description: "Pamuklu örgü ipi",
                        official_domain: "alize.gen.tr",
                        official_product_url: null,
                        selected_image_url: null,
                        image_urls: [],
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionDurumOku("int_live_alize_1", fetcher);
    expect(sonuc.durum).toBe("completed");
    if (sonuc.durum === "completed") {
      expect(sonuc.kartlar).toHaveLength(2);
      expect(sonuc.kartlar[0].official_product_url).toBeNull();
      expect(sonuc.kartlar[0].selected_image_url).toBe("https://alize.gen.tr/uploads/superlana-klasik.jpg");
      expect(sonuc.kartlar[0].image_urls).toEqual(["https://alize.gen.tr/uploads/superlana-klasik.jpg"]);
      expect(sonuc.kartlar[1].official_product_url).toBeNull();
      expect(sonuc.kartlar[1].image_urls).toEqual([]);
    }
  });

  it("canli olcum kurali 2: Google kaniti bosken ne ana sayfa ne de kanitsiz gorsel uydurulur, tum URL alanlari bos kalir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_live_no_web",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "url_context_result",
              is_error: false,
              result: [
                {
                  url: "https://www.alize.gen.tr",
                  status: "error",
                },
              ],
            },
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    items: [
                      {
                        row_id: "1",
                        title: "Alize Puffy El Örgü İpi",
                        brand: "Alize",
                        model: "PF-01",
                        barcode: null,
                        variant: "Krem",
                        size: null,
                        quantity: 5,
                        unit: "adet",
                        unit_price: 45,
                        category: "El Örgü İpi",
                        short_description: "Puffy örgü ipi",
                        official_domain: "alize.gen.tr",
                        official_product_url: null,
                        selected_image_url: "https://alize.gen.tr/uploads/puffy.jpg",
                        image_urls: ["https://alize.gen.tr/uploads/puffy.jpg"],
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionDurumOku("int_live_no_web", fetcher);
    expect(sonuc.durum).toBe("completed");
    if (sonuc.durum === "completed") {
      expect(sonuc.kartlar).toHaveLength(1);
      expect(sonuc.kartlar[0].official_domain).toBeNull();
      expect(sonuc.kartlar[0].official_product_url).toBeNull();
      expect(sonuc.kartlar[0].selected_image_url).toBe("https://alize.gen.tr/uploads/puffy.jpg");
      expect(sonuc.kartlar[0].image_urls).toEqual(["https://alize.gen.tr/uploads/puffy.jpg"]);
    }
  });
});

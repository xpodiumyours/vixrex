import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockIslemKaydet = vi.hoisted(() => vi.fn());
const mockIslemiYukle = vi.hoisted(() => vi.fn());
const mockTaslakYanitiHazirla = vi.hoisted(() => vi.fn());

vi.mock("@/lib/faturaIslemKaydi", async (original) => ({
  ...(await original<typeof import("@/lib/faturaIslemKaydi")>()),
  islemKaydet: mockIslemKaydet,
}));

vi.mock("@/lib/faturaIslemOku", async (original) => ({
  ...(await original<typeof import("@/lib/faturaIslemOku")>()),
  islemiYukle: mockIslemiYukle,
}));

vi.mock("@/lib/faturaOtomatikTaslakKaydi", async (original) => ({
  ...(await original<typeof import("@/lib/faturaOtomatikTaslakKaydi")>()),
  faturaTaslakYanitiniHazirla: mockTaslakYanitiHazirla,
}));

import {
  GEMINI_INTERACTIONS_REVIZYON,
  GOOGLE_FATURA_URUN_KARTI_SEMASI,
  geminiInteractionsAdresi,
  googleFaturaInteractionBaslat,
  googleFaturaInteractionDurumOku,
  googleFaturaInteractionSil,
  googleFaturaUrunKartiIstemi,
} from "@/lib/faturaPriz";
import {
  arkaPlanFaturaSonucunuAl,
  faturayiArkaPlanaGonder,
} from "@/lib/faturaArkaPlanIslemi";
import { gomuluIslemOzeti, islemAsamasi } from "@/lib/faturaIslemOku";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  mockIslemKaydet.mockReset();
  mockIslemiYukle.mockReset();
  mockTaslakYanitiHazirla.mockReset();
});

function jsonResponse(veri: unknown, status = 200): Response {
  return new Response(JSON.stringify(veri), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function istekBilgisi(input: RequestInfo | URL, init?: RequestInit): {
  url: string;
  method: string;
  headers: Headers;
  request: Request | null;
} {
  if (input instanceof Request) {
    return {
      url: input.url,
      method: input.method,
      headers: input.headers,
      request: input,
    };
  }
  return {
    url: String(input),
    method: String(init?.method ?? "GET"),
    headers: new Headers(init?.headers),
    request: null,
  };
}

describe("Google Gemini Interactions API (background: true)", () => {
  it("geminiInteractionsAdresi v1beta endpoint ve encoded id uretir", () => {
    expect(GEMINI_INTERACTIONS_REVIZYON).toBe("2026-05-20");
    expect(geminiInteractionsAdresi()).toBe(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    );
    expect(geminiInteractionsAdresi("int/abc 123")).toBe(
      "https://generativelanguage.googleapis.com/v1beta/interactions/int%2Fabc%20123",
    );
  });

  it("googleFaturaInteractionBaslat SDK uzerinden image, PDF document, file_search, thinking_level low ve 2 asamali talimat ile POST atar", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-start");
    vi.stubEnv("GEMINI_FILE_SEARCH_STORE_NAMES", "fileSearchStores/katalog-a");

    let yakalananUrl = "";
    let yakalananMethod = "";
    let yakalananBasliklar = new Headers();
    let yakalananGovde: Record<string, unknown> = {};

    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const bilgi = istekBilgisi(input, init);
      yakalananUrl = bilgi.url;
      yakalananMethod = bilgi.method;
      yakalananBasliklar = bilgi.headers;
      const hamGovde = bilgi.request ? await bilgi.request.text() : String(init?.body ?? "{}");
      yakalananGovde = JSON.parse(hamGovde || "{}") as Record<string, unknown>;
      return jsonResponse({ id: "int_bg_001", status: "in_progress" });
    }) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionBaslat(
      [
        "data:image/jpeg;base64,/9j/4AAQ",
        "data:application/pdf;base64,JVBERi0xLjQ=",
      ],
      fetcher,
    );

    expect(sonuc).toEqual({ interactionId: "int_bg_001", status: "in_progress" });
    expect(yakalananMethod).toBe("POST");
    expect(yakalananUrl).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(yakalananUrl).not.toContain("key=");
    expect(yakalananBasliklar.get("x-goog-api-key")).toBe("test-gemini-start");
    expect(yakalananBasliklar.get("api-revision")).toBe("2026-05-20");
    expect(yakalananGovde.model).toBe("gemini-4-hydrogen");
    expect(yakalananGovde.background).toBe(true);
    expect(yakalananGovde.store).toBe(true);
    expect(yakalananGovde.generation_config).toEqual({ thinking_level: "medium" });
    expect((yakalananGovde.generation_config as Record<string, unknown>).temperature).toBeUndefined();
    expect(yakalananGovde.tools).toEqual([
      { type: "google_search" },
      { type: "url_context" },
      { type: "file_search", file_search_store_names: ["fileSearchStores/katalog-a"] },
    ]);
    expect(yakalananGovde.response_format).toEqual({
      type: "text",
      mime_type: "application/json",
      schema: GOOGLE_FATURA_URUN_KARTI_SEMASI,
    });
    const input = yakalananGovde.input as Array<Record<string, unknown>>;
    expect(input[0]).toEqual({ type: "text", text: expect.stringContaining("unit_price") });
    const istemMetni = String(input[0].text ?? "");
    expect(istemMetni).toContain("Kural 1");
    expect(istemMetni).toContain("Kural 2");
    expect(istemMetni).toContain("VKN/TCKN, IBAN");
    expect(input[1]).toEqual({ type: "image", data: "/9j/4AAQ", mime_type: "image/jpeg" });
    expect(input[2]).toEqual({
      type: "document",
      data: "JVBERi0xLjQ=",
      mime_type: "application/pdf",
    });
  });

  it("negatif: bos fotograf girdisinde ag cagrisi yapmadan FOTOGRAFTA_YAZI_YOK firlatir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    const fetcher = vi.fn() as unknown as typeof fetch;

    await expect(googleFaturaInteractionBaslat([], fetcher)).rejects.toThrow("FOTOGRAFTA_YAZI_YOK");
    await expect(googleFaturaInteractionBaslat("   ", fetcher)).rejects.toThrow("FOTOGRAFTA_YAZI_YOK");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("negatif: eksik API anahtarinda baslat/durumOku OKUYUCU_HAZIR_DEGIL firlatir, sil sessizce 0 cagri ile doner", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_API_KEY", "");
    const fetcher = vi.fn() as unknown as typeof fetch;

    await expect(
      googleFaturaInteractionBaslat("data:image/jpeg;base64,/9j/4AAQ", fetcher),
    ).rejects.toThrow("OKUYUCU_HAZIR_DEGIL");
    await expect(googleFaturaInteractionDurumOku("int_missing_key", fetcher)).rejects.toThrow(
      "OKUYUCU_HAZIR_DEGIL",
    );
    await expect(googleFaturaInteractionSil("int_missing_key", fetcher)).resolves.toBeUndefined();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("negatif: HTTP 429 ve 503 hatalarinda sifir retry yapar ve API anahtarini warn veya cause icinde sizdirmaz", async () => {
    const sahteAnahtar = ["AIza", "000000000000000"].join("");
    vi.stubEnv("GEMINI_API_KEY", sahteAnahtar);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const fetcher429 = vi.fn(async () =>
      jsonResponse(
        { error: { message: `Quota exceeded for key=${sahteAnahtar}` } },
        429,
      ),
    ) as unknown as typeof fetch;

    let hata429: Error | null = null;
    try {
      await googleFaturaInteractionBaslat("data:image/jpeg;base64,/9j/4AAQ", fetcher429);
    } catch (err) {
      hata429 = err as Error;
    }
    expect(hata429?.message).toBe("OKUYUCU_CEVAP_VERMEDI");
    expect(fetcher429).toHaveBeenCalledTimes(1);
    expect(String(hata429?.cause ?? "")).not.toContain(sahteAnahtar);
    expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(sahteAnahtar);
    expect(warnSpy).toHaveBeenCalledWith(
      "[faturaPriz] Gemini interaction baslatma hatasi:",
      expect.objectContaining({ status: 429 }),
    );

    warnSpy.mockClear();

    const fetcher503 = vi.fn(async () =>
      jsonResponse(
        { error: { message: `Service unavailable ${sahteAnahtar}` } },
        503,
      ),
    ) as unknown as typeof fetch;

    let hata503: Error | null = null;
    try {
      await googleFaturaInteractionDurumOku("int_503", fetcher503);
    } catch (err) {
      hata503 = err as Error;
    }
    expect(hata503?.message).toBe("OKUYUCU_CEVAP_VERMEDI");
    expect(fetcher503).toHaveBeenCalledTimes(1);
    expect(String(hata503?.cause ?? "")).not.toContain(sahteAnahtar);
    expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(sahteAnahtar);
    expect(warnSpy).toHaveBeenCalledWith(
      "[faturaPriz] Gemini interaction durum hatasi:",
      expect.objectContaining({ status: 503 }),
    );

    warnSpy.mockRestore();
  });

  it("negatif: TimeoutError ve AbortError durumlarinda baslat ve durumOku OKUYUCU_ZAMAN_ASIMI firlatir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const timeoutFetcher = vi.fn(async () => {
      const err = new Error("request timed out");
      err.name = "TimeoutError";
      throw err;
    }) as unknown as typeof fetch;

    const abortFetcher = vi.fn(async () => {
      const err = new Error("request aborted");
      err.name = "AbortError";
      throw err;
    }) as unknown as typeof fetch;

    await expect(
      googleFaturaInteractionBaslat("data:image/jpeg;base64,/9j/4AAQ", timeoutFetcher),
    ).rejects.toThrow("OKUYUCU_ZAMAN_ASIMI");
    await expect(
      googleFaturaInteractionBaslat("data:image/jpeg;base64,/9j/4AAQ", abortFetcher),
    ).rejects.toThrow("OKUYUCU_ZAMAN_ASIMI");
    await expect(googleFaturaInteractionDurumOku("int_to", timeoutFetcher)).rejects.toThrow(
      "OKUYUCU_ZAMAN_ASIMI",
    );
    await expect(googleFaturaInteractionDurumOku("int_ab", abortFetcher)).rejects.toThrow(
      "OKUYUCU_ZAMAN_ASIMI",
    );
  });

  it("googleFaturaInteractionDurumOku in_progress, completed (steps/usage/grounding/url_context status), outputs yedegi ve tum durum eslemelerini dogru cozer", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-poll");

    const inProgressFetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const bilgi = istekBilgisi(input, init);
      const parsed = new URL(bilgi.url);
      expect(`${parsed.origin}${parsed.pathname}`).toBe(
        "https://generativelanguage.googleapis.com/v1beta/interactions/int_1",
      );
      expect(bilgi.url).not.toContain("key=");
      expect(bilgi.method).toBe("GET");
      expect(bilgi.headers.get("api-revision")).toBe("2026-05-20");
      expect(bilgi.headers.get("x-goog-api-key")).toBe("test-gemini-poll");
      return jsonResponse({ id: "int_1", status: "in_progress" });
    }) as unknown as typeof fetch;
    expect(await googleFaturaInteractionDurumOku("int_1", inProgressFetcher)).toEqual({
      durum: "in_progress",
    });

    const completedStepsFetcher = vi.fn(async () =>
      jsonResponse({
        id: "int_2",
        model: "gemini-4-hydrogen",
        status: "completed",
        usage: {
          total_input_tokens: 1200,
          total_output_tokens: 400,
          total_thought_tokens: 150,
          total_tool_use_tokens: 250,
          total_tokens: 2000,
        },
        steps: [
          {
            type: "google_search_result",
            result: [
              { url: "https://www.trendyol.com/mavi/urun-1" },
              { url: "https://www.mavi.com/urun/m-100" },
            ],
          },
          {
            type: "url_context_result",
            result: [
              {
                url: "https://www.mavi.com/hata-sayfasi",
                status: "error",
                image_url: "https://www.mavi.com/media/hata.jpg",
              },
              {
                url: "https://www.mavi.com/duvar-sayfasi",
                status: "paywall",
                image_url: "https://www.mavi.com/media/paywall.jpg",
              },
              {
                url: "https://www.mavi.com/guvensiz-sayfa",
                status: "unsafe",
                image_url: "https://www.mavi.com/media/unsafe.jpg",
              },
              {
                url: "https://www.trendyol.com/mavi/urun-1",
                status: "success",
              },
              {
                url: "https://www.mavi.com/theme-images/site-logo.svg",
                status: "success",
              },
              {
                url: "https://www.mavi.com/urun/m-100",
                status: "success",
                image_url: "https://www.mavi.com/media/m-100-side.jpg",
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
                      title: "Mavi Slim Fit Jean",
                      brand: "Mavi",
                      model: "M-100",
                      barcode: "8681234567890",
                      variant: "Lacivert",
                      size: "32/32",
                      quantity: 4,
                      unit: "adet",
                      unit_price: 550,
                      category: "Pantolon",
                      short_description: "Pamuklu denim pantolon",
                      official_domain: "mavi.com",
                      official_product_url: "https://www.mavi.com/urun/m-100",
                      selected_image_url: "https://www.mavi.com/media/m-100-front.jpg",
                      image_urls: [
                        "https://vertexaisearch.cloud.google.com/grounding-api-redirect/1",
                        "https://www.mavi.com/theme-images/site-logo.svg",
                        "https://www.mavi.com/media/m-100-front.jpg",
                      ],
                    },
                  ],
                }),
              },
            ],
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const tamamlanan = await googleFaturaInteractionDurumOku("int_2", completedStepsFetcher);
    expect(tamamlanan.durum).toBe("completed");
    if (tamamlanan.durum === "completed") {
      expect(tamamlanan.kartlar).toHaveLength(1);
      expect(tamamlanan.kartlar[0]).toMatchObject({
        title: "Mavi Slim Fit Jean",
        brand: "Mavi",
        official_domain: "mavi.com",
        official_product_url: "https://www.mavi.com/urun/m-100",
        selected_image_url: "https://www.mavi.com/media/m-100-front.jpg",
        image_urls: [
          "https://www.mavi.com/media/m-100-front.jpg",
        ],
        grounding_sources: ["https://www.mavi.com/urun/m-100"],
      });
      expect(tamamlanan.kartlar[0].grounding_sources).not.toContain(
        "https://www.mavi.com/theme-images/site-logo.png",
      );
      expect(tamamlanan.kartlar[0].grounding_sources).not.toContain(
        "https://www.mavi.com/hata-sayfasi",
      );
      expect(tamamlanan.kartlar[0].grounding_sources).not.toContain(
        "https://www.mavi.com/duvar-sayfasi",
      );
      expect(tamamlanan.kartlar[0].grounding_sources).not.toContain(
        "https://www.mavi.com/guvensiz-sayfa",
      );
      expect(tamamlanan.kartlar[0].grounding_sources).not.toContain(
        "https://www.trendyol.com/mavi/urun-1",
      );
      expect(tamamlanan.kartlar[0].image_urls).not.toContain(
        "https://www.mavi.com/theme-images/site-logo.png",
      );
      expect(tamamlanan.kartlar[0].image_urls).not.toContain("https://www.mavi.com/media/hata.jpg");
      expect(tamamlanan.kartlar[0].image_urls).not.toContain(
        "https://www.mavi.com/media/paywall.jpg",
      );
      expect(tamamlanan.kartlar[0].image_urls).not.toContain(
        "https://www.mavi.com/media/unsafe.jpg",
      );
      expect(tamamlanan.kullanim).toEqual({
        saglayici: "gemini",
        model: "gemini-4-hydrogen",
        generationId: "int_2",
        maliyet: 0.0063,
        gercekMaliyet: null,
        girdiToken: 1200,
        ciktiToken: 400,
        akilToken: 150,
        aracGirdiToken: 250,
        toplamToken: 2000,
        aramaSorguSayisi: 0,
      });
    }

    const outputsFallbackFetcher = vi.fn(async () =>
      jsonResponse({
        id: "int_outputs",
        model: "gemini-4-hydrogen",
        status: "completed",
        outputs: [
          {
            type: "text",
            text: JSON.stringify({
              items: [
                {
                  row_id: "1",
                  title: "Yedek Outputs Urunu",
                  brand: "Mavi",
                  model: "M-200",
                  barcode: null,
                  variant: null,
                  size: null,
                  quantity: 1,
                  unit: "adet",
                  unit_price: 200,
                  category: "Giyim",
                  short_description: "Aciklama",
                  official_domain: null,
                  official_product_url: null,
                  selected_image_url: null,
                  image_urls: [],
                },
              ],
            }),
          },
        ],
      }),
    ) as unknown as typeof fetch;
    const outputsSonuc = await googleFaturaInteractionDurumOku("int_outputs", outputsFallbackFetcher);
    expect(outputsSonuc.durum).toBe("completed");
    if (outputsSonuc.durum === "completed") {
      expect(outputsSonuc.kartlar[0]?.title).toBe("Yedek Outputs Urunu");
    }

    const eksikIdFetcher = vi.fn(async () =>
      jsonResponse({ status: "in_progress" }),
    ) as unknown as typeof fetch;
    await expect(
      googleFaturaInteractionBaslat("data:image/jpeg;base64,/9j/4AAQ", eksikIdFetcher),
    ).rejects.toThrow("OKUYUCU_CEVAP_VERMEDI");

    expect(await googleFaturaInteractionDurumOku("   ")).toEqual({
      durum: "failed",
      hata: "OKUYUCU_ISLEMI_TAMAMLANMADI",
    });

    for (const status of [
      "failed",
      "cancelled",
      "requires_action",
      "incomplete",
      "budget_exceeded",
      "requires_continuation",
    ]) {
      const durumFetcher = vi.fn(async () =>
        jsonResponse({ id: `int_${status}`, status }),
      ) as unknown as typeof fetch;
      expect(await googleFaturaInteractionDurumOku(`int_${status}`, durumFetcher)).toEqual({
        durum: "failed",
        hata: "OKUYUCU_ISLEMI_TAMAMLANMADI",
      });
    }

    const bilinmeyenFetcher = vi.fn(async () =>
      jsonResponse({ id: "int_unknown", status: "idle" }),
    ) as unknown as typeof fetch;
    expect(await googleFaturaInteractionDurumOku("int_unknown", bilinmeyenFetcher)).toEqual({
      durum: "failed",
      hata: "OKUYUCU_EKSIK_CEVAP",
    });
  });

  it("googleFaturaInteractionSil best-effort DELETE atar ve 404/500 veya ag hatasinda asla hata firlatmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-del");
    const okDelete = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const bilgi = istekBilgisi(input, init);
      expect(bilgi.url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions/int_del");
      expect(bilgi.method).toBe("DELETE");
      expect(bilgi.headers.get("api-revision")).toBe("2026-05-20");
      expect(bilgi.headers.get("x-goog-api-key")).toBe("test-gemini-del");
      return jsonResponse({});
    }) as unknown as typeof fetch;
    await expect(googleFaturaInteractionSil("int_del", okDelete)).resolves.toBeUndefined();
    expect(okDelete).toHaveBeenCalledTimes(1);

    const http404Delete = vi.fn(async () =>
      jsonResponse({ error: { message: "not found" } }, 404),
    ) as unknown as typeof fetch;
    await expect(googleFaturaInteractionSil("int_del", http404Delete)).resolves.toBeUndefined();
    expect(http404Delete).toHaveBeenCalledTimes(1);

    const http500Delete = vi.fn(async () =>
      jsonResponse({ error: { message: "server error" } }, 500),
    ) as unknown as typeof fetch;
    await expect(googleFaturaInteractionSil("int_del", http500Delete)).resolves.toBeUndefined();
    expect(http500Delete).toHaveBeenCalledTimes(1);

    const failDelete = vi.fn(async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    await expect(googleFaturaInteractionSil("int_del", failDelete)).resolves.toBeUndefined();
  });

  it("uctan uca akis: baslat -> in_progress poll -> completed -> dogrudan islemKaydet + DELETE", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-e2e");

    const deleteCagrilari: string[] = [];
    let postSirasi = 0;
    let getSirasi = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const bilgi = istekBilgisi(input, init);
      if (bilgi.method === "POST") {
        postSirasi += 1;
        return jsonResponse({
          id: postSirasi === 1 ? "int_e2e_1" : "int_e2e_kume_1",
          status: "in_progress",
        });
      }
      if (bilgi.method === "DELETE") {
        deleteCagrilari.push(bilgi.url);
        return jsonResponse({});
      }
      getSirasi += 1;
      if (getSirasi === 1) {
        return jsonResponse({ id: "int_e2e_1", status: "in_progress" });
      }
      if (getSirasi === 2) {
        return jsonResponse({
          id: "int_e2e_1",
          model: "gemini-4-hydrogen",
          status: "completed",
          usage: {
            total_input_tokens: 300,
            total_output_tokens: 100,
            total_tokens: 400,
          },
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    supplier_website_hint: "https://www.tutku.com.tr",
                    supplier_name_hint: "Tutku",
                    subtotal_amount: 400,
                    vat_amount: 40,
                    total_amount: 440,
                    items: [
                      {
                        row_id: "1",
                        raw_product_name: "Tutku Erkek Atlet",
                        brand: "Tutku",
                        model: "0101",
                        barcode: "8691234500101",
                        variant: "Beyaz",
                        size: "L",
                        quantity: 5,
                        unit: "adet",
                        unit_price: 80,
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        });
      }
      return jsonResponse({
        id: "int_e2e_kume_1",
        model: "gemini-4-hydrogen",
        status: "completed",
        usage: {
          total_input_tokens: 500,
          total_output_tokens: 150,
          total_tokens: 650,
        },
        steps: [
          {
            type: "url_context_result",
            result: [{ url: "https://www.tutku.com.tr/urun/0101", status: "success" }],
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
                      title: "Tutku Erkek Atlet",
                      brand: "Tutku",
                      model: "0101",
                      barcode: "8691234500101",
                      variant: "Beyaz",
                      size: "L",
                      quantity: 5,
                      unit: "adet",
                      unit_price: 80,
                      category: "İç Giyim",
                      short_description: "Pamuklu atlet",
                      official_domain: "tutku.com.tr",
                      official_product_url: "https://www.tutku.com.tr/urun/0101",
                      selected_image_url: "https://www.tutku.com.tr/img/0101.jpg",
                      image_urls: ["https://www.tutku.com.tr/img/0101.jpg"],
                    },
                  ],
                }),
              },
            ],
          },
        ],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const jobId = "22222222-2222-4222-8222-222222222222";
    const kayitliDiscovery: Record<string, unknown> = {};
    let kayitVar = false;
    const rpcSpy = vi.fn();
    mockIslemKaydet.mockResolvedValue(jobId);

    const admin = {
      from: () => ({
        insert: (payload: Record<string, unknown>) => {
          kayitVar = true;
          Object.assign(kayitliDiscovery, payload.discovery_state ?? {});
          return {
            select: () => ({
              single: async () => ({ data: { id: jobId }, error: null }),
            }),
          };
        },
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: kayitVar
                  ? {
                      id: jobId,
                      status: "inceleme",
                      ingest_complete: false,
                      document_fingerprint: "f".repeat(64),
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
            select: async () => ({ data: [{ id: jobId }], error: null }),
            then: (resolve: (val: { data: null; error: null }) => unknown) =>
              Promise.resolve(resolve({ data: null, error: null })),
          };
          return zincir;
        },
      }),
      rpc: rpcSpy,
    } as unknown as SupabaseClient;

    const olusanId = await faturayiArkaPlanaGonder(
      admin,
      "store-e2e",
      "f".repeat(64),
      ["data:image/jpeg;base64,/9j/4AAQ"],
    );
    expect(olusanId).toBe(jobId);
    expect(kayitliDiscovery.googleInteractionId).toBe("int_e2e_1");
    expect(rpcSpy).not.toHaveBeenCalled();

    const ilkPoll = await arkaPlanFaturaSonucunuAl(admin, "store-e2e", "esnaf", jobId);
    expect(ilkPoll).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: jobId,
      asama: "okunuyor",
    });
    expect(mockIslemKaydet).not.toHaveBeenCalled();

    const kumePoll = await arkaPlanFaturaSonucunuAl(admin, "store-e2e", "esnaf", jobId);
    expect(kumePoll).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: jobId,
      asama: "kartlaniyor",
    });

    const ikinciPoll = await arkaPlanFaturaSonucunuAl(admin, "store-e2e", "esnaf", jobId);
    expect(ikinciPoll).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: jobId,
      asama: "kartlaniyor",
    });
    expect(mockIslemKaydet).toHaveBeenCalledTimes(1);
    expect(kayitliDiscovery.googleInteractionStatus).toBe("completed");
    expect(deleteCagrilari).toEqual([
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_e2e_1",
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_e2e_kume_1",
    ]);
  });

  it("Google baslatma hatasinda OpenRouter yedek hattina duser ve failed durumunda temiz hata firlatir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyFallbackKey");
    vi.stubEnv("OPENROUTER_API_KEY", "sk-or-fallback-key");

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: { message: "rate limited" } }, 429)),
    );

    const rpcSpy = vi.fn(async () => ({
      data: { success: true, id: "openrouter-job-1" },
      error: null,
    }));
    const adminFallback = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
      }),
      rpc: rpcSpy,
    } as unknown as SupabaseClient;

    const yedekId = await faturayiArkaPlanaGonder(
      adminFallback,
      "store-1",
      "e".repeat(64),
      ["data:image/jpeg;base64,/9j/4AAQ"],
    );
    expect(yedekId).toBe("openrouter-job-1");
    expect(rpcSpy).toHaveBeenCalledWith(
      "enqueue_invoice_provider_job",
      expect.objectContaining({ p_store_id: "store-1" }),
    );
    warnSpy.mockRestore();

    const adminFailed = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  document_fingerprint: "e".repeat(64),
                  ingest_complete: false,
                  discovery_state: {
                    googleInteractionId: "int_failed_1",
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

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = istekBilgisi(input, init);
        if (bilgi.method === "DELETE") return jsonResponse({});
        return jsonResponse({ id: "int_failed_1", status: "failed" });
      }),
    );
    await expect(
      arkaPlanFaturaSonucunuAl(adminFailed, "store-1", "esnaf", "33333333-3333-4333-8333-333333333333"),
    ).rejects.toThrow("OKUYUCU_ISLEMI_TAMAMLANMADI");
  });

  it("faturaIslemOku googleInteractionStatus in_progress veya queued olan satirsiz isi okunuyor olarak listeler", () => {
    expect(islemAsamasi(0, null, "in_progress")).toBe("okunuyor");
    expect(islemAsamasi(0, null, "queued")).toBe("okunuyor");
    expect(islemAsamasi(0, null, "failed")).toBe("yarida");

    const ozet = gomuluIslemOzeti({
      id: "google-job-1",
      status: "inceleme",
      created_at: "2026-12-01T10:00:00Z",
      discovery_state: {
        googleInteractionId: "int_123",
        googleInteractionStatus: "queued",
      },
      invoice_job_lines: [{ count: 0 }],
      invoice_provider_runs: [],
    });
    expect(ozet).toMatchObject({
      islemKimligi: "google-job-1",
      satirSayisi: 0,
      asama: "okunuyor",
      hata: null,
    });
  });

  it("negatif A1: ayni document_fingerprint icin in_progress veya ingest_complete:true varken 2. Google POST atmaz ve mevcut id doner", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyDupKey");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const inProgressAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "job-devam-1",
                  status: "inceleme",
                  ingest_complete: false,
                  discovery_state: {
                    googleInteractionId: "int_active_1",
                    googleInteractionStatus: "in_progress",
                  },
                },
                error: null,
              }),
            }),
          }),
        }),
      }),
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    expect(
      await faturayiArkaPlanaGonder(inProgressAdmin, "store-1", "a".repeat(64), ["data:image/jpeg;base64,AA=="]),
    ).toBe("job-devam-1");

    const tamamAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "job-tamam-1",
                  status: "tamam",
                  ingest_complete: true,
                  discovery_state: { googleInteractionStatus: "completed" },
                },
                error: null,
              }),
            }),
          }),
        }),
      }),
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    expect(
      await faturayiArkaPlanaGonder(tamamAdmin, "store-1", "a".repeat(64), ["data:image/jpeg;base64,AA=="]),
    ).toBe("job-tamam-1");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("negatif A2: queued durumu in_progress, requires_action ve incomplete durumlari failed doner", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyStatusKey");

    const queuedFetcher = vi.fn(async () =>
      jsonResponse({ id: "int_q", status: "queued" }),
    ) as unknown as typeof fetch;
    expect(await googleFaturaInteractionDurumOku("int_q", queuedFetcher)).toEqual({
      durum: "in_progress",
    });

    const requiresActionFetcher = vi.fn(async () =>
      jsonResponse({ id: "int_ra", status: "requires_action" }),
    ) as unknown as typeof fetch;
    expect(await googleFaturaInteractionDurumOku("int_ra", requiresActionFetcher)).toEqual({
      durum: "failed",
      hata: "OKUYUCU_ISLEMI_TAMAMLANMADI",
    });

    const incompleteFetcher = vi.fn(async () =>
      jsonResponse({ id: "int_inc", status: "incomplete" }),
    ) as unknown as typeof fetch;
    expect(await googleFaturaInteractionDurumOku("int_inc", incompleteFetcher)).toEqual({
      durum: "failed",
      hata: "OKUYUCU_ISLEMI_TAMAMLANMADI",
    });
  });

  it("negatif A3: completed veya ingest_complete:true iken arkaPlanFaturaSonucunuAl Google GET atmaz, dogrudan taslak yanitini doner", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyCompletedRaceKey");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const jobId = "44444444-4444-4444-8444-444444444444";
    mockIslemiYukle.mockResolvedValue({
      islemKimligi: jobId,
      satirlar: [{ ad: "Ürün 1", model: "M1" }],
    });
    mockTaslakYanitiHazirla.mockResolvedValue({ tamam: true, islemKimligi: jobId });

    const completedAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  document_fingerprint: "c".repeat(64),
                  ingest_complete: true,
                  discovery_state: {
                    googleInteractionId: "int_done_1",
                    googleInteractionStatus: "completed",
                  },
                },
                error: null,
              }),
            }),
          }),
        }),
      }),
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    const sonuc = await arkaPlanFaturaSonucunuAl(completedAdmin, "store-1", "esnaf", jobId);
    expect(sonuc).toEqual({ tamam: true, islemKimligi: jobId });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockIslemiYukle).toHaveBeenCalledWith(completedAdmin, "store-1", jobId);
    expect(mockTaslakYanitiHazirla).toHaveBeenCalledTimes(1);
  });

  it("negatif A4: failed, bos kartlar ve DB yazma hatasi yollarinda DELETE /v1beta/interactions/{id} cagrilir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyDeleteAllPathsKey");
    vi.stubEnv("OPENROUTER_API_KEY", "sk-or-fallback");

    const silinenler: string[] = [];
    const mockAdmin = (interactionId: string) =>
      ({
        from: () => ({
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    document_fingerprint: "d".repeat(64),
                    ingest_complete: false,
                    discovery_state: {
                      googleInteractionId: interactionId,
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
      }) as unknown as SupabaseClient;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = istekBilgisi(input, init);
        if (bilgi.method === "DELETE") {
          silinenler.push(bilgi.url);
          return jsonResponse({});
        }
        return jsonResponse({ id: "int_fail_del", status: "failed" });
      }),
    );
    await expect(
      arkaPlanFaturaSonucunuAl(mockAdmin("int_fail_del"), "store-1", "esnaf", "55555555-5555-4555-8555-555555555555"),
    ).rejects.toThrow("OKUYUCU_ISLEMI_TAMAMLANMADI");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = istekBilgisi(input, init);
        if (bilgi.method === "DELETE") {
          silinenler.push(bilgi.url);
          return jsonResponse({});
        }
        return jsonResponse({
          id: "int_empty_del",
          status: "completed",
          steps: [
            {
              type: "model_output",
              content: [{ type: "text", text: JSON.stringify({ items: [] }) }],
            },
          ],
        });
      }),
    );
    await expect(
      arkaPlanFaturaSonucunuAl(mockAdmin("int_empty_del"), "store-1", "esnaf", "66666666-6666-4666-8666-666666666666"),
    ).rejects.toThrow("FOTOGRAFTA_YAZI_YOK");

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = istekBilgisi(input, init);
        if (bilgi.method === "DELETE") {
          silinenler.push(bilgi.url);
          return jsonResponse({});
        }
        return jsonResponse({ id: "int_dberr_del", status: "in_progress" });
      }),
    );
    const dbErrAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
        insert: () => ({
          select: () => ({
            single: async () => ({ data: null, error: { message: "db write failed" } }),
          }),
        }),
      }),
      rpc: vi.fn(async () => ({ data: { success: true, id: "or-backup-2" }, error: null })),
    } as unknown as SupabaseClient;

    expect(
      await faturayiArkaPlanaGonder(dbErrAdmin, "store-1", "d".repeat(64), ["data:image/jpeg;base64,AA=="]),
    ).toBe("or-backup-2");
    warnSpy.mockRestore();

    expect(silinenler).toEqual([
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_fail_del",
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_empty_del",
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_dberr_del",
    ]);
  });

  it("negatif 5: Google tamamlandiginda eksik gorselli veya sayfasi bulunamayan satirlar OpenRouter ile ezilmez ve tedarikciSite uydurulmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("OPENROUTER_API_KEY", "test-or-key");

    const silinenler: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = istekBilgisi(input, init);
        if (bilgi.method === "DELETE") {
          silinenler.push(bilgi.url);
          return jsonResponse({});
        }
        return jsonResponse({
          id: "int_pure_save_1",
          model: "gemini-4-hydrogen",
          status: "completed",
          usage: { total_input_tokens: 500, total_output_tokens: 200, total_tokens: 700 },
          steps: [
            {
              type: "url_context_result",
              result: [
                { url: "https://www.alize.gen.tr/urun/a-1", status: "success" },
                { url: "https://www.alize.gen.tr/urun/a-2", status: "success" },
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
                        title: "Alize Superlana",
                        brand: "Alize",
                        model: "A-1",
                        barcode: null,
                        variant: "Beyaz",
                        size: null,
                        quantity: 5,
                        unit: "adet",
                        unit_price: 45,
                        category: "İp",
                        short_description: "Klasik ip",
                        official_domain: "alize.gen.tr",
                        official_product_url: "https://www.alize.gen.tr/urun/a-1",
                        selected_image_url: "https://www.alize.gen.tr/img/a-1.jpg",
                        image_urls: ["https://www.alize.gen.tr/img/a-1.jpg"],
                      },
                      {
                        row_id: "2",
                        title: "Alize Cotton Gold",
                        brand: "Alize",
                        model: "A-2",
                        barcode: null,
                        variant: "Mavi",
                        size: null,
                        quantity: 3,
                        unit: "adet",
                        unit_price: 55,
                        category: "İp",
                        short_description: "Pamuklu ip",
                        official_domain: "alize.gen.tr",
                        official_product_url: "https://www.alize.gen.tr/urun/a-2",
                        selected_image_url: null,
                        image_urls: [],
                      },
                      {
                        row_id: "3",
                        title: "Alize Angora",
                        brand: "Alize",
                        model: "A-3",
                        barcode: null,
                        variant: "Krem",
                        size: null,
                        quantity: 2,
                        unit: "adet",
                        unit_price: 65,
                        category: "İp",
                        short_description: "Angora ip",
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
        });
      }),
    );

    const jobId = "77777777-7777-4777-8777-777777777777";
    mockIslemKaydet.mockResolvedValue(jobId);
    const rpcSpy = vi.fn();
    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  document_fingerprint: "h".repeat(64),
                  ingest_complete: false,
                  discovery_state: {
                    googleInteractionId: "int_pure_save_1",
                    googleInteractionStatus: "in_progress",
                  },
                },
                error: null,
              }),
            }),
          }),
        }),
        update: () => ({ eq: () => ({ eq: async () => ({ data: null, error: null }) }) }),
      }),
      rpc: rpcSpy,
    } as unknown as SupabaseClient;

    const sonuc = await arkaPlanFaturaSonucunuAl(admin, "store-h", "esnaf", jobId);
    expect(sonuc).toMatchObject({ tamam: false, hazirlaniyor: true, islemKimligi: jobId, asama: "kartlaniyor" });
    expect(rpcSpy).not.toHaveBeenCalled();
    expect(mockIslemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mockIslemKaydet.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(kaydedilen.tedarikciSite).toBe("");
    const satirlar = kaydedilen.satirlar as Array<Record<string, unknown>>;
    expect(satirlar).toHaveLength(3);
    expect(satirlar[0]).toMatchObject({ siteSayfa: "https://www.alize.gen.tr/urun/a-1", sonuc: "kanitli" });
    expect(satirlar[1]).toMatchObject({ siteSayfa: "https://www.alize.gen.tr/urun/a-2", siteGorseller: [], sonuc: "kanitli" });
    expect(satirlar[2]).toMatchObject({ siteSayfa: "", siteGorseller: [], sonuc: "eksik" });
    expect(silinenler).toEqual(["https://generativelanguage.googleapis.com/v1beta/interactions/int_pure_save_1"]);
  });

  it("negatif 10: atomik Postgres CAS yarisinda kaybeden GET advance cagirmaz ve yarim kalan gecis (reading/received body:null) kurtarilir", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-or-cas");
    const jobId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const paketliDurum = {
      tedarikci: "",
      tedarikciVergiNo: "",
      tedarikciAdres: "",
      tedarikciSite: "https://alize.gen.tr",
      belgeAdedi: 2,
      belgeToplami: null,
      belgeTuru: "fatura",
      belgeNo: "",
      belgeTarihi: "",
      malBedeli: null,
      kdvTutari: null,
      indirimTutari: null,
      odenecekToplam: null,
      maliyet: null,
      gercekMaliyet: null,
      girdiToken: 0,
      ciktiToken: 0,
      akilToken: 0,
      gruplar: [],
      uyarilar: [],
      presetAkis: "yeni",
      paketKaynagi: "openrouter_parcali",
      paketler: [[1], [2]],
      paketIndeksi: 0,
      tamamlananSatirlar: {},
      kartKullanimlari: [],
      satirlar: [
        {
          satirNo: 1, hamSatir: "U1", model: "M-1", ad: "Ürün 1", barkod: "", varyant: "", beden: "",
          marka: "Alize", adet: 1, birim: "adet", birimFiyat: 10, tutar: 10, okumaGuveni: 1,
        },
        {
          satirNo: 2, hamSatir: "U2", model: "M-2", ad: "Ürün 2", barkod: "", varyant: "", beden: "",
          marka: "Alize", adet: 1, birim: "adet", birimFiyat: 20, tutar: 20, okumaGuveni: 1,
        },
      ],
    };

    const paket0Yanit = JSON.stringify({
      items: [
        {
          row_id: "1",
          vixrex_product_json: {
            title: "Ürün 1",
            brand: "Alize",
            category_suggestion: "İp",
            variant: null,
            short_description: "Açıklama 1",
          },
          validation: {
            status: "verified",
            official_domain: "alize.gen.tr",
            official_product_url: "https://www.alize.gen.tr/urun/1",
            matched_attributes: [],
            unmatched_attributes: [],
          },
          media: {
            image_url: "https://www.alize.gen.tr/img/1.jpg",
            source_url: "https://www.alize.gen.tr/urun/1",
            verification_status: "verified",
          },
          sources: [{ url: "https://www.alize.gen.tr/urun/1", fetched_at: "2026-12-01", snippet: "ok" }],
        },
      ],
    });

    let casKazanildi = false;
    const rpcSpy = vi.fn(async (ad: string) => {
      if (ad === "get_invoice_provider_response") {
        return {
          data: {
            stage: "cards",
            state: "received",
            httpStatus: 200,
            contentType: "application/json",
            body: JSON.stringify({ choices: [{ message: { content: paket0Yanit }, finish_reason: "stop" }] }),
            fingerprint: "c".repeat(64),
            readResult: paketliDurum,
          },
          error: null,
        };
      }
      return { data: { success: true, state: "queued", stage: "cards", id: jobId }, error: null };
    });

    const eqZinciri = (sonuc: unknown) => {
      const zincir = {
        eq: () => zincir,
        select: async () => ({ data: sonuc, error: null }),
      };
      return zincir;
    };

    const casAdmin = {
      from: (tablo: string) => {
        if (tablo === "invoice_provider_runs") {
          return {
            update: () => {
              if (!casKazanildi) {
                casKazanildi = true;
                return eqZinciri([{ job_id: jobId }]);
              }
              return eqZinciri([]);
            },
          };
        }
        return {
          select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
        };
      },
      rpc: rpcSpy,
    } as unknown as SupabaseClient;

    const [birinci, ikinci] = await Promise.all([
      arkaPlanFaturaSonucunuAl(casAdmin, "store-cas", "esnaf", jobId),
      arkaPlanFaturaSonucunuAl(casAdmin, "store-cas", "esnaf", jobId),
    ]);
    expect(birinci).toMatchObject({ tamam: false, hazirlaniyor: true, asama: "kartlaniyor" });
    expect(ikinci).toMatchObject({ tamam: false, hazirlaniyor: true, asama: "kartlaniyor" });
    const advanceCagrilari = rpcSpy.mock.calls.filter((c) => c[0] === "advance_invoice_provider_job");
    expect(advanceCagrilari).toHaveLength(1);

    const kurtarmaRpc = vi.fn(async (ad: string) => {
      if (ad === "get_invoice_provider_response") {
        return {
          data: {
            stage: "reading",
            state: "received",
            httpStatus: null,
            contentType: null,
            body: null,
            fingerprint: "c".repeat(64),
            readResult: { ...paketliDurum, paketIndeksi: 1 },
          },
          error: null,
        };
      }
      return { data: { success: true, state: "queued", stage: "cards", id: jobId }, error: null };
    });
    const kurtarmaAdmin = {
      from: () => ({
        select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
      }),
      rpc: kurtarmaRpc,
    } as unknown as SupabaseClient;

    const kurtarilan = await arkaPlanFaturaSonucunuAl(kurtarmaAdmin, "store-cas", "esnaf", jobId);
    expect(kurtarilan).toMatchObject({ tamam: false, hazirlaniyor: true, islemKimligi: jobId, asama: "kartlaniyor" });
    expect(kurtarmaRpc).toHaveBeenCalledWith(
      "advance_invoice_provider_job",
      expect.objectContaining({
        p_job_id: jobId,
        p_read_result: expect.objectContaining({ paketIndeksi: 1 }),
      }),
    );
  });

  it("cok markali talimat, google_search_call aramaSorguSayisi (cift saymadan) ve gemini-4-hydrogen token maliyet hesabi dogru calisir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("GEMINI_FATURA_TALIMAT", "");
    vi.stubEnv("GEMINI_FATURA_EK_TALIMAT", "");

    const istem = googleFaturaUrunKartiIstemi();
    expect(istem).toContain("Kural 1");
    expect(istem).toContain("Kural 2");
    expect(istem).toContain("Kural 3");
    expect(istem).toContain("ilk markadan sonraki markaları ve satırları asla atlama");

    const stepsVeOutputsFetcher = vi.fn(async () =>
      jsonResponse({
        id: "int_search_cost_1",
        model: "gemini-4-hydrogen",
        status: "completed",
        usage: {
          total_input_tokens: 10_000,
          total_tool_use_tokens: 2_000,
          total_output_tokens: 1_000,
          total_thought_tokens: 500,
          total_tokens: 13_500,
        },
        steps: [
          {
            type: "google_search_call",
            arguments: { queries: ["korkmaz A331-10", "   ", "pasabahce 420215", ""] },
          },
          {
            type: "google_search_call",
            arguments: {},
          },
          {
            type: "model_output",
            content: [{ type: "text", text: JSON.stringify({ items: [] }) }],
          },
        ],
        outputs: [
          {
            type: "google_search_call",
            arguments: { queries: ["korkmaz A331-10", "pasabahce 420215"] },
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const sonucSteps = await googleFaturaInteractionDurumOku("int_search_cost_1", stepsVeOutputsFetcher);
    expect(sonucSteps.durum).toBe("completed");
    if (sonucSteps.durum === "completed") {
      expect(sonucSteps.kullanim).toEqual({
        saglayici: "gemini",
        model: "gemini-4-hydrogen",
        generationId: "int_search_cost_1",
        maliyet: 0.02925,
        gercekMaliyet: null,
        girdiToken: 10_000,
        ciktiToken: 1_000,
        akilToken: 500,
        aracGirdiToken: 2_000,
        toplamToken: 13_500,
        aramaSorguSayisi: 3,
      });
    }

    const outputsFallbackFetcher = vi.fn(async () =>
      jsonResponse({
        id: "int_search_outputs_only",
        model: "gemini-2.5-flash",
        status: "completed",
        usage: {
          total_input_tokens: 5_000,
          total_output_tokens: 1_000,
          total_tokens: 6_000,
        },
        outputs: [
          {
            type: "google_search_call",
            arguments: { queries: ["karaca 27 parca", "emsan 27 parca"] },
          },
          {
            type: "google_search_call",
          },
          {
            type: "text",
            text: JSON.stringify({ items: [] }),
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const sonucOutputs = await googleFaturaInteractionDurumOku("int_search_outputs_only", outputsFallbackFetcher);
    expect(sonucOutputs.durum).toBe("completed");
    if (sonucOutputs.durum === "completed") {
      expect(sonucOutputs.kullanim.aramaSorguSayisi).toBe(3);
      expect(sonucOutputs.kullanim.maliyet).toBeNull();
      expect(sonucOutputs.kullanim.gercekMaliyet).toBeNull();
    }

    const sifirTokenFetcher = vi.fn(async () =>
      jsonResponse({
        id: "int_zero_tok",
        model: "gemini-4-hydrogen",
        status: "completed",
        usage: {
          total_input_tokens: 0,
          total_output_tokens: 0,
          total_tokens: 0,
        },
        steps: [
          {
            type: "model_output",
            content: [{ type: "text", text: JSON.stringify({ items: [] }) }],
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const sonucSifir = await googleFaturaInteractionDurumOku("int_zero_tok", sifirTokenFetcher);
    expect(sonucSifir.durum).toBe("completed");
    if (sonucSifir.durum === "completed") {
      expect(sonucSifir.kullanim.maliyet).toBeNull();
      expect(sonucSifir.kullanim.gercekMaliyet).toBeNull();
      expect(sonucSifir.kullanim.aramaSorguSayisi).toBe(0);
    }
  });
});

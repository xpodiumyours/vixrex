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

  it("googleFaturaInteractionBaslat image, PDF document, file_search ve response_format ile POST atar", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyInteractionsStartKey");
    vi.stubEnv("GEMINI_FILE_SEARCH_STORE_NAMES", "fileSearchStores/katalog-a");

    let yakalananUrl = "";
    let yakalananMethod = "";
    let yakalananBasliklar: Record<string, string> = {};
    let yakalananGovde: Record<string, unknown> = {};

    const fetcher = vi.fn(async (url, init) => {
      yakalananUrl = String(url);
      yakalananMethod = String(init?.method ?? "");
      yakalananBasliklar = (init?.headers ?? {}) as Record<string, string>;
      yakalananGovde = JSON.parse(String(init?.body ?? "{}"));
      return {
        ok: true,
        json: async () => ({ id: "int_bg_001", status: "in_progress" }),
      };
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
    expect(yakalananBasliklar).toEqual({
      "Content-Type": "application/json",
      "x-goog-api-key": "AIzaSyInteractionsStartKey",
      "Api-Revision": "2026-05-20",
    });
    expect(yakalananGovde.model).toBe("gemini-3.8-flash");
    expect(yakalananGovde.background).toBe(true);
    expect(yakalananGovde.store).toBe(true);
    expect(yakalananGovde.generation_config).toEqual({ temperature: 0.1 });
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
    expect(input[1]).toEqual({ type: "image", data: "/9j/4AAQ", mime_type: "image/jpeg" });
    expect(input[2]).toEqual({
      type: "document",
      data: "JVBERi0xLjQ=",
      mime_type: "application/pdf",
    });
  });

  it("googleFaturaInteractionDurumOku in_progress, completed (steps/outputs/usage/grounding), failed/cancelled ve 5xx durumlarini dogru cozer", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyInteractionsPollKey");

    const inProgressFetcher = vi.fn(async (url, init) => {
      expect(String(url)).toBe("https://generativelanguage.googleapis.com/v1beta/interactions/int_1");
      expect(init?.method).toBe("GET");
      expect((init?.headers as Record<string, string>)["Api-Revision"]).toBe("2026-05-20");
      return {
        ok: true,
        json: async () => ({ id: "int_1", status: "in_progress" }),
      };
    }) as unknown as typeof fetch;
    expect(await googleFaturaInteractionDurumOku("int_1", inProgressFetcher)).toEqual({
      durum: "in_progress",
    });

    const completedStepsFetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        id: "int_2",
        model: "gemini-3.8-flash",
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
            result: {
              retrieved_url: "https://www.mavi.com/urun/m-100",
              image_url: "https://www.mavi.com/media/m-100-side.jpg",
            },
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
                        "https://cdn.dsmcdn.com/korsan.jpg",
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
    })) as unknown as typeof fetch;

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
          "https://www.mavi.com/media/m-100-side.jpg",
        ],
        grounding_sources: ["https://www.mavi.com/urun/m-100"],
      });
      expect(tamamlanan.kullanim).toEqual({
        saglayici: "gemini",
        model: "gemini-3.8-flash",
        generationId: "int_2",
        maliyet: null,
        gercekMaliyet: null,
        girdiToken: 1200,
        ciktiToken: 400,
        akilToken: 150,
        aracGirdiToken: 250,
        toplamToken: 2000,
      });
    }

    const failedFetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({ id: "int_3", status: "failed" }),
    })) as unknown as typeof fetch;
    expect(await googleFaturaInteractionDurumOku("int_3", failedFetcher)).toEqual({
      durum: "failed",
      hata: "OKUYUCU_ISLEMI_TAMAMLANMADI",
    });

    const cancelledFetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({ id: "int_4", status: "cancelled" }),
    })) as unknown as typeof fetch;
    expect(await googleFaturaInteractionDurumOku("int_4", cancelledFetcher)).toEqual({
      durum: "failed",
      hata: "OKUYUCU_ISLEMI_TAMAMLANMADI",
    });

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const http503Fetcher = vi.fn(async () => ({
      ok: false,
      status: 503,
      text: async () => "Service unavailable",
    })) as unknown as typeof fetch;
    await expect(googleFaturaInteractionDurumOku("int_5", http503Fetcher)).rejects.toThrow(
      "OKUYUCU_CEVAP_VERMEDI",
    );
    warnSpy.mockRestore();
  });

  it("googleFaturaInteractionSil best-effort DELETE atar ve ag hatasinda asla hata firlatmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyDeleteKey");
    const okDelete = vi.fn(async (url, init) => {
      expect(String(url)).toBe("https://generativelanguage.googleapis.com/v1beta/interactions/int_del");
      expect(init?.method).toBe("DELETE");
      return { ok: true };
    }) as unknown as typeof fetch;
    await expect(googleFaturaInteractionSil("int_del", okDelete)).resolves.toBeUndefined();
    expect(okDelete).toHaveBeenCalledTimes(1);

    const failDelete = vi.fn(async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    await expect(googleFaturaInteractionSil("int_del", failDelete)).resolves.toBeUndefined();
  });

  it("uctan uca akis: baslat -> in_progress poll -> completed poll -> islemKaydet + DELETE + kartlaniyor", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyEndToEndKey");
    vi.stubEnv("OPENROUTER_API_KEY", "sk-or-backup");

    let pollSirasi = 0;
    const deleteCagrilari: string[] = [];
    const fetchMock = vi.fn(async (url, init) => {
      const method = String(init?.method ?? "GET");
      if (method === "POST") {
        return {
          ok: true,
          json: async () => ({ id: "int_e2e_1", status: "in_progress" }),
        };
      }
      if (method === "DELETE") {
        deleteCagrilari.push(String(url));
        return { ok: true };
      }
      pollSirasi += 1;
      if (pollSirasi === 1) {
        return {
          ok: true,
          json: async () => ({ id: "int_e2e_1", status: "in_progress" }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          id: "int_e2e_1",
          model: "gemini-3.8-flash",
          status: "completed",
          usage: {
            total_input_tokens: 900,
            total_output_tokens: 300,
            total_tokens: 1200,
          },
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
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
        }),
      };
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
          return {
            eq: () => ({
              eq: async () => ({ data: null, error: null }),
            }),
          };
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
    expect(rpcSpy).not.toHaveBeenCalled();

    const ilkPoll = await arkaPlanFaturaSonucunuAl(admin, "store-e2e", "esnaf", jobId);
    expect(ilkPoll).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: jobId,
      asama: "okunuyor",
    });
    expect(mockIslemKaydet).not.toHaveBeenCalled();

    const ikinciPoll = await arkaPlanFaturaSonucunuAl(admin, "store-e2e", "esnaf", jobId);
    expect(ikinciPoll).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: jobId,
      asama: "kartlaniyor",
    });
    expect(Array.isArray(ikinciPoll.okunanSatirlar)).toBe(true);
    expect(mockIslemKaydet).toHaveBeenCalledTimes(1);
    expect(kayitliDiscovery.googleInteractionStatus).toBe("completed");

    await vi.waitFor(() => {
      expect(deleteCagrilari).toEqual([
        "https://generativelanguage.googleapis.com/v1beta/interactions/int_e2e_1",
      ]);
    });
  });

  it("Google baslatma hatasinda OpenRouter yedek hattina duser ve failed durumunda temiz hata firlatir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIzaSyFallbackKey");
    vi.stubEnv("OPENROUTER_API_KEY", "sk-or-fallback-key");

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 429,
        text: async () => "rate limited",
      })),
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
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ id: "int_failed_1", status: "failed" }),
      })),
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

    const queuedFetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({ id: "int_q", status: "queued" }),
    })) as unknown as typeof fetch;
    expect(await googleFaturaInteractionDurumOku("int_q", queuedFetcher)).toEqual({
      durum: "in_progress",
    });

    const requiresActionFetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({ id: "int_ra", status: "requires_action" }),
    })) as unknown as typeof fetch;
    expect(await googleFaturaInteractionDurumOku("int_ra", requiresActionFetcher)).toEqual({
      durum: "failed",
      hata: "OKUYUCU_ISLEMI_TAMAMLANMADI",
    });

    const incompleteFetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({ id: "int_inc", status: "incomplete" }),
    })) as unknown as typeof fetch;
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
      vi.fn(async (url, init) => {
        if (init?.method === "DELETE") {
          silinenler.push(String(url));
          return { ok: true };
        }
        return { ok: true, json: async () => ({ id: "int_fail_del", status: "failed" }) };
      }),
    );
    await expect(
      arkaPlanFaturaSonucunuAl(mockAdmin("int_fail_del"), "store-1", "esnaf", "55555555-5555-4555-8555-555555555555"),
    ).rejects.toThrow("OKUYUCU_ISLEMI_TAMAMLANMADI");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, init) => {
        if (init?.method === "DELETE") {
          silinenler.push(String(url));
          return { ok: true };
        }
        return {
          ok: true,
          json: async () => ({
            id: "int_empty_del",
            status: "completed",
            outputs: [{ type: "text", text: JSON.stringify({ items: [] }) }],
          }),
        };
      }),
    );
    await expect(
      arkaPlanFaturaSonucunuAl(mockAdmin("int_empty_del"), "store-1", "esnaf", "66666666-6666-4666-8666-666666666666"),
    ).rejects.toThrow("FOTOGRAFTA_YAZI_YOK");

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, init) => {
        if (init?.method === "DELETE") {
          silinenler.push(String(url));
          return { ok: true };
        }
        return { ok: true, json: async () => ({ id: "int_dberr_del", status: "in_progress" }) };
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
});

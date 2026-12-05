import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockIslemKaydet = vi.hoisted(() => vi.fn());
const mockIslemiYukle = vi.hoisted(() => vi.fn());
const mockTaslakYanitiHazirla = vi.hoisted(() => vi.fn());
const mockKaynakGorselleriniHazirla = vi.hoisted(() => vi.fn());
const mockR2DepoAktifMi = vi.hoisted(() => vi.fn(() => false));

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

vi.mock("@/lib/faturaGorsel", async (original) => ({
  ...(await original<typeof import("@/lib/faturaGorsel")>()),
  kaynakGorselleriniHazirla: mockKaynakGorselleriniHazirla,
}));

vi.mock("@/lib/gorselDepo", async (original) => ({
  ...(await original<typeof import("@/lib/gorselDepo")>()),
  r2DepoAktifMi: mockR2DepoAktifMi,
}));

import {
  GOOGLE_FATURA_BELGE_OKUMA_SEMASI,
  MAKS_GOOGLE_KUME_SATIRI,
  googleBelgeVeKumeKartlariniBirlestir,
  googleFaturaBelgeOkumaDurumOku,
  googleFaturaInteractionDurumOku,
  googleFaturaUrunKartiIstemi,
  googleUreticiKumesiInteractionBaslat,
  googleUreticiKumelerineAyir,
  type GoogleBelgeOkumaSatiri,
} from "@/lib/faturaPriz";
import {
  arkaPlanFaturaSonucunuAl,
  faturayiArkaPlanaGonder,
} from "@/lib/faturaArkaPlanIslemi";
import { gorselAdaylariniSuz } from "@/lib/faturaUrunHazirlama";
import { indirUrunGorselBayti } from "@/lib/urunGorselIndir";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  mockIslemKaydet.mockReset();
  mockIslemiYukle.mockReset();
  mockTaslakYanitiHazirla.mockReset();
  mockKaynakGorselleriniHazirla.mockReset();
  mockR2DepoAktifMi.mockReset();
  mockR2DepoAktifMi.mockReturnValue(false);
});

function jsonResponse(veri: unknown, status = 200): Response {
  return new Response(JSON.stringify(veri), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function istekOku(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<{ url: string; method: string; bodyText: string }> {
  if (input instanceof Request) {
    return {
      url: input.url,
      method: input.method,
      bodyText: await input.text(),
    };
  }
  return {
    url: String(input),
    method: String(init?.method ?? "GET"),
    bodyText: typeof init?.body === "string" ? init.body : "",
  };
}

describe("2 Aşamalı Resmi @google/genai Fatura Köprüsü", () => {
  it("Test 1: çok markalı faturada belge_okuma (tools: []) -> DELETE -> paralel üretici kümeleri (Kural 32 çift kalkan) -> birleştirme + DELETE", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-2stage");
    vi.stubEnv("OPENROUTER_API_KEY", "test-or-backup");

    const postIstekleri: Array<Record<string, unknown>> = [];
    const deleteUrlleri: string[] = [];
    let postSayaci = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const bilgi = await istekOku(input, init);
      if (bilgi.method === "POST") {
        postSayaci += 1;
        const govde = JSON.parse(bilgi.bodyText || "{}") as Record<string, unknown>;
        postIstekleri.push(govde);
        if (postSayaci === 1) {
          return jsonResponse({ id: "int_stage1_doc", status: "in_progress" });
        }
        return jsonResponse({
          id: postSayaci === 2 ? "int_kume_1" : "int_kume_2",
          status: "in_progress",
        });
      }
      if (bilgi.method === "DELETE") {
        deleteUrlleri.push(bilgi.url);
        return jsonResponse({});
      }
      const pathname = new URL(bilgi.url).pathname;
      if (pathname.endsWith("/int_stage1_doc")) {
        return jsonResponse({
          id: "int_stage1_doc",
          model: "gemini-4-hydrogen",
          status: "completed",
          usage: {
            total_input_tokens: 1000,
            total_output_tokens: 300,
            total_tokens: 1300,
          },
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    supplier_website_hint: "https://www.gulerbebe.com",
                    items: [
                      {
                        row_id: "1",
                        raw_product_name: "Güler Bebe GB-1042 Hastane Çıkışı VKN 9876543210",
                        brand: "Güler Bebe",
                        model: "GB-1042",
                        barcode: "8691234567890",
                        variant: "Ekru",
                        size: "0-3 Ay",
                        quantity: 5,
                        unit: "adet",
                        unit_price: 240,
                      },
                      {
                        row_id: "2",
                        raw_product_name: "Seher Mensucat SM-500 Erkek Boxer",
                        brand: "Seher Mensucat",
                        model: "SM-500",
                        barcode: "9876543210",
                        variant: "SYH",
                        size: "L",
                        quantity: 12,
                        unit: "paket",
                        unit_price: 95,
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        });
      }
      if (pathname.endsWith("/int_kume_1")) {
        return jsonResponse({
          id: "int_kume_1",
          model: "gemini-4-hydrogen",
          status: "completed",
          usage: {
            total_input_tokens: 800,
            total_output_tokens: 200,
            total_tokens: 1000,
          },
          steps: [
            {
              type: "google_search_call",
              arguments: { queries: ["guler bebe gb-1042"] },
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
                        title: "Güler Bebe Yenidoğan Hastane Çıkışı Seti",
                        brand: "Güler Bebe",
                        model: "GB-1042",
                        barcode: "8691234567890",
                        variant: "Ekru",
                        size: "0-3 Ay",
                        quantity: null,
                        unit: null,
                        unit_price: null,
                        category: "Bebek Giyim",
                        short_description: "Pamuklu bebek seti",
                        official_domain: "gulerbebe.com",
                        official_product_url: "https://www.gulerbebe.com/urun/gb-1042",
                        selected_image_url: "https://cdn.ozel-uretici-medya.com/gb-1042.webp",
                        image_urls: [
                          "https://cdn.ozel-uretici-medya.com/gb-1042.webp",
                          "https://cdn.dsmcdn.com/korsan.jpg",
                        ],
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
        id: "int_kume_2",
        model: "gemini-4-hydrogen",
        status: "completed",
        usage: {
          total_input_tokens: 700,
          total_output_tokens: 200,
          total_tokens: 900,
        },
        steps: [
          {
            type: "google_search_call",
            arguments: { queries: ["seher mensucat sm-500"] },
          },
          {
            type: "model_output",
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  items: [
                    {
                      row_id: "2",
                      title: "Seher Yıldızı Erkek Penye Boxer",
                      brand: "Seher Mensucat",
                      model: "SM-500",
                      barcode: null,
                      variant: "Siyah",
                      size: "L",
                      quantity: null,
                      unit: null,
                      unit_price: null,
                      category: "İç Giyim",
                      short_description: "Penye erkek boxer",
                      official_domain: "sehermensucat.com",
                      official_product_url: "https://www.sehermensucat.com/urun/sm-500",
                      selected_image_url: "https://www.sehermensucat.com/img/sm-500.jpg",
                      image_urls: ["https://www.sehermensucat.com/img/sm-500.jpg"],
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

    const jobId = "12121212-1212-4121-8121-121212121212";
    const kayitliDiscovery: Record<string, unknown> = {};
    let kayitVar = false;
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
                      document_fingerprint: "a".repeat(64),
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
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    const olusanId = await faturayiArkaPlanaGonder(
      admin,
      "store-1",
      "a".repeat(64),
      ["data:image/jpeg;base64,/9j/4AAQ"],
    );
    expect(olusanId).toBe(jobId);
    expect(postIstekleri).toHaveLength(1);
    expect(postIstekleri[0].tools).toEqual([]);
    expect(postIstekleri[0].generation_config).toEqual({ thinking_level: "low" });
    expect(postIstekleri[0].response_format).toEqual({
      type: "text",
      mime_type: "application/json",
      schema: GOOGLE_FATURA_BELGE_OKUMA_SEMASI,
    });

    const birinciPoll = await arkaPlanFaturaSonucunuAl(admin, "store-1", "esnaf", jobId);
    expect(birinciPoll).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: jobId,
      asama: "kartlaniyor",
    });
    expect(deleteUrlleri).toContain(
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_stage1_doc",
    );
    expect(postIstekleri).toHaveLength(3);

    for (const kumeGovde of postIstekleri.slice(1)) {
      expect(kumeGovde.tools).toEqual([{ type: "google_search" }, { type: "url_context" }]);
      expect(kumeGovde.generation_config).toEqual({ thinking_level: "medium" });
      const inputList = kumeGovde.input as Array<Record<string, unknown>>;
      expect(inputList).toHaveLength(1);
      expect(inputList[0].type).toBe("text");
      const metin = String(inputList[0].text ?? "");
      const payloadJson = metin.slice(metin.lastIndexOf("\n") + 1);
      const parsed = JSON.parse(payloadJson) as {
        official_domain_hint: string | null;
        items: Array<Record<string, unknown>>;
      };
      expect(parsed.official_domain_hint).toBeNull();
      for (const item of parsed.items) {
        expect(item).not.toHaveProperty("unit_price");
        expect(item).not.toHaveProperty("quantity");
      }
      expect(payloadJson).not.toContain("9876543210");
      expect(payloadJson).not.toContain("240");
      expect(payloadJson).not.toContain("95");
      expect(metin).not.toContain("data:image");
    }

    const ikinciPoll = await arkaPlanFaturaSonucunuAl(admin, "store-1", "esnaf", jobId);
    expect(ikinciPoll).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: jobId,
      asama: "kartlaniyor",
    });
    expect(mockIslemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mockIslemKaydet.mock.calls[0]?.[0];
    expect(kaydedilen.satirlar).toHaveLength(2);
    expect(kaydedilen.satirlar[0]).toMatchObject({
      ad: "Güler Bebe Yenidoğan Hastane Çıkışı Seti",
      model: "GB-1042",
      barkod: "8691234567890",
      adet: 5,
      alisBirimFiyat: 240,
      siteSayfa: "https://www.gulerbebe.com/urun/gb-1042",
      siteGorseller: ["https://cdn.ozel-uretici-medya.com/gb-1042.webp"],
      sonuc: "kanitli",
    });
    expect(kaydedilen.satirlar[1]).toMatchObject({
      ad: "Seher Yıldızı Erkek Penye Boxer",
      model: "SM-500",
      barkod: "",
      adet: 12,
      alisBirimFiyat: 95,
      siteSayfa: "https://www.sehermensucat.com/urun/sm-500",
      siteGorseller: ["https://www.sehermensucat.com/img/sm-500.jpg"],
      sonuc: "kanitli",
    });
    expect(kaydedilen.aramaDurumu.presetCevabi.asamaKullanimlari.okuma).toMatchObject({
      girdiToken: 2500,
      ciktiToken: 700,
      toplamToken: 3200,
      aramaSorguSayisi: 2,
    });
    expect(kayitliDiscovery.googleAsama).toBe("tamamlandi");
    expect(kayitliDiscovery.googleInteractionStatus).toBe("completed");
    expect(deleteUrlleri).toEqual([
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_stage1_doc",
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_kume_1",
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_kume_2",
    ]);
  });

  it("Test 2: 35 satırlık fatura 15'li kümelere (15+15+5) bölünür ve birleştirmede 35 satırın tamamı korunur", () => {
    expect(MAKS_GOOGLE_KUME_SATIRI).toBe(15);
    const satirlar: GoogleBelgeOkumaSatiri[] = Array.from({ length: 35 }, (_, i) => ({
      row_id: String(i + 1),
      raw_product_name: `Alize Ürün ${i + 1}`,
      brand: "Alize",
      model: `AL-${100 + i}`,
      barcode: `8690001000${String(i + 1).padStart(3, "0")}`,
      variant: "Krem",
      size: null,
      quantity: i + 1,
      unit: "adet",
      unit_price: 50 + i,
    }));

    const kumeler = googleUreticiKumelerineAyir(satirlar, "https://www.alize.gen.tr");
    expect(kumeler).toHaveLength(3);
    expect(kumeler.map((k) => k.satirlar.length)).toEqual([15, 15, 5]);
    expect(kumeler.map((k) => k.kumeId)).toEqual(["kume-1", "kume-2", "kume-3"]);
    expect(kumeler.every((k) => k.resmiAlanIpucu === "alize.gen.tr")).toBe(true);

    const kumeKartlari = satirlar.slice(0, 20).map((s) => ({
      row_id: s.row_id,
      title: `Resmi ${s.raw_product_name}`,
      brand: "Alize",
      model: s.model,
      barcode: s.barcode,
      variant: s.variant,
      size: s.size,
      quantity: null,
      unit: null,
      unit_price: null,
      category: "El Örgü İpi",
      short_description: "Yumuşak örgü ipi",
      official_domain: "alize.gen.tr",
      official_product_url: `https://www.alize.gen.tr/urun/${s.model?.toLowerCase()}`,
      selected_image_url: `https://www.alize.gen.tr/img/${s.model?.toLowerCase()}.jpg`,
      image_urls: [`https://www.alize.gen.tr/img/${s.model?.toLowerCase()}.jpg`],
      grounding_sources: [],
    }));

    const birlesik = googleBelgeVeKumeKartlariniBirlestir(satirlar, kumeKartlari);
    expect(birlesik).toHaveLength(35);
    expect(birlesik.map((b) => b.row_id)).toEqual(satirlar.map((s) => s.row_id));
    expect(birlesik[0]).toMatchObject({
      title: "Resmi Alize Ürün 1",
      quantity: 1,
      unit_price: 50,
    });
    expect(birlesik[34]).toMatchObject({
      row_id: "35",
      title: "Alize Ürün 35",
      quantity: 35,
      unit_price: 84,
      official_product_url: null,
      image_urls: [],
    });
  });

  it("Test 3: eşzamanlı poll CAS yarışında kaybeden istek yeni açtığı küme Interaction'larını DELETE ile temizler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-cas");

    const silinenler: string[] = [];
    let postSayaci = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = await istekOku(input, init);
        if (bilgi.method === "POST") {
          postSayaci += 1;
          return jsonResponse({ id: `int_yetim_${postSayaci}`, status: "in_progress" });
        }
        if (bilgi.method === "DELETE") {
          silinenler.push(bilgi.url);
          return jsonResponse({});
        }
        return jsonResponse({
          id: "int_doc_cas",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    supplier_website_hint: null,
                    items: [
                      {
                        row_id: "1",
                        raw_product_name: "Ürün A",
                        brand: "Marka A",
                        model: "A-1",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 1,
                        unit: "adet",
                        unit_price: 10,
                      },
                      {
                        row_id: "2",
                        raw_product_name: "Ürün B",
                        brand: "Marka B",
                        model: "B-1",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 2,
                        unit: "adet",
                        unit_price: 20,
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

    const jobId = "34343434-3434-4343-8343-343434343434";
    const casKaybedenAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  document_fingerprint: "c".repeat(64),
                  ingest_complete: false,
                  discovery_state: {
                    googleAsama: "belge_okuma",
                    googleInteractionId: "int_doc_cas",
                    googleInteractionStatus: "in_progress",
                  },
                },
                error: null,
              }),
            }),
          }),
        }),
        update: () => {
          const zincir = {
            eq: () => zincir,
            select: async () => ({ data: [], error: null }),
          };
          return zincir;
        },
      }),
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    const sonuc = await arkaPlanFaturaSonucunuAl(casKaybedenAdmin, "store-cas", "esnaf", jobId);
    expect(sonuc).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: jobId,
      asama: "kartlaniyor",
    });
    expect(silinenler).not.toContain(
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_doc_cas",
    );
    expect(silinenler).toContain(
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_yetim_1",
    );
    expect(silinenler).toContain(
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_yetim_2",
    );
  });

  it("Test 4: Aşama 1 çöküşünde enqueue_invoice_provider_job, tüm Aşama 2 kümeleri failed olduğunda advance_invoice_provider_job devreye girer", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-fallback");
    vi.stubEnv("OPENROUTER_API_KEY", "sk-or-sigorta");
    vi.stubEnv("PRESET_AKIS", "yeni");

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: { message: "quota exceeded" } }, 429)),
    );

    const enqueueRpc = vi.fn(async () => ({
      data: { success: true, id: "or-job-stage1" },
      error: null,
    }));
    const adminStage1 = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
      }),
      rpc: enqueueRpc,
    } as unknown as SupabaseClient;

    const yedekId = await faturayiArkaPlanaGonder(
      adminStage1,
      "store-fb",
      "b".repeat(64),
      ["data:image/jpeg;base64,/9j/4AAQ"],
    );
    expect(yedekId).toBe("or-job-stage1");
    expect(enqueueRpc).toHaveBeenCalledWith(
      "enqueue_invoice_provider_job",
      expect.objectContaining({ p_store_id: "store-fb" }),
    );
    warnSpy.mockRestore();

    const silinenKumeler: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = await istekOku(input, init);
        if (bilgi.method === "DELETE") {
          silinenKumeler.push(bilgi.url);
          return jsonResponse({});
        }
        return jsonResponse({ id: "int_kume_fail", status: "failed" });
      }),
    );

    const jobId2 = "56565656-5656-4565-8565-565656565656";
    const upsertSpy = vi.fn(async () => ({ data: null, error: null }));
    const advanceRpc = vi.fn(async () => ({
      data: { success: true, state: "queued", stage: "cards", id: jobId2 },
      error: null,
    }));
    const adminStage2 = {
      from: (tablo: string) => {
        if (tablo === "invoice_provider_runs") {
          return { upsert: upsertSpy };
        }
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    document_fingerprint: "f".repeat(64),
                    ingest_complete: false,
                    discovery_state: {
                      googleAsama: "uretici_eslestirme",
                      googleInteractionId: "int_doc_done",
                      googleInteractionStatus: "in_progress",
                      belgeSatirlari: [
                        {
                          row_id: "1",
                          raw_product_name: "Alize İp",
                          brand: "Alize",
                          model: "AL-1",
                          barcode: null,
                          variant: null,
                          size: null,
                          quantity: 3,
                          unit: "adet",
                          unit_price: 45,
                        },
                      ],
                      belgeKullanim: {
                        saglayici: "gemini",
                        model: "gemini-4-hydrogen",
                        generationId: "int_doc_done",
                        maliyet: null,
                        gercekMaliyet: null,
                        girdiToken: 200,
                        ciktiToken: 50,
                        akilToken: 0,
                        aracGirdiToken: 0,
                        toplamToken: 250,
                      },
                      kumeIsleri: [
                        {
                          kumeId: "kume-1",
                          interactionId: "int_kume_fail",
                          status: "in_progress",
                          kartlar: [],
                          kullanim: null,
                        },
                      ],
                    },
                  },
                  error: null,
                }),
              }),
            }),
          }),
          update: () => {
            const zincir = {
              eq: () => zincir,
              is: () => zincir,
              select: async () => ({ data: [{ id: jobId2 }], error: null }),
              then: (resolve: (val: { data: null; error: null }) => unknown) =>
                Promise.resolve(resolve({ data: null, error: null })),
            };
            return zincir;
          },
        };
      },
      rpc: advanceRpc,
    } as unknown as SupabaseClient;

    const devirYaniti = await arkaPlanFaturaSonucunuAl(adminStage2, "store-fb", "esnaf", jobId2);
    expect(devirYaniti).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: jobId2,
      asama: "kartlaniyor",
    });
    expect(upsertSpy).toHaveBeenCalledTimes(1);
    expect(advanceRpc).toHaveBeenCalledWith(
      "advance_invoice_provider_job",
      expect.objectContaining({
        p_store_id: "store-fb",
        p_job_id: jobId2,
        p_api_key: "sk-or-sigorta",
      }),
    );
    expect(silinenKumeler).toEqual([
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_kume_fail",
    ]);
  });

  it("Test 5: doğrulanmış resmi sayfada özel üretici CDN kabul edilirken pazaryeri ve logo elenir; doğrulanmamış satıra görsel sızmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-cdn");

    const suzulen = gorselAdaylariniSuz({
      adaylar: [
        "https://cdn.ozel-uretici-medya.com/urun.webp",
        "https://cdn.dsmcdn.com/mnresize/1200/urun.jpg",
        "https://productimages.hepsiburada.net/s/1/500/1.jpg",
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:123",
        "https://www.ozel-uretici.com.tr/logo.svg",
      ],
      tespitEdilenAlan: "ozel-uretici.com.tr",
      resmiSayfaDogrulandi: true,
    });
    expect(suzulen).toEqual(["https://cdn.ozel-uretici-medya.com/urun.webp"]);

    const fetcher = vi.fn(async () =>
      jsonResponse({
        id: "int_cdn_vs_sizma",
        model: "gemini-4-hydrogen",
        status: "completed",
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
                      title: "Doğrulanmış Ürün",
                      brand: "Özel Üretici",
                      model: "OU-1",
                      barcode: null,
                      variant: null,
                      size: null,
                      quantity: 1,
                      unit: "adet",
                      unit_price: 100,
                      category: "Tekstil",
                      short_description: "Doğrulanmış ürün",
                      official_domain: "ozel-uretici.com.tr",
                      official_product_url: "https://www.ozel-uretici.com.tr/urun/ou-1",
                      selected_image_url: "https://cdn.ozel-uretici-medya.com/ou-1.webp",
                      image_urls: [
                        "https://cdn.ozel-uretici-medya.com/ou-1.webp",
                        "https://cdn.dsmcdn.com/p-1.jpg",
                        "https://productimages.hepsiburada.net/p-1.jpg",
                        "https://encrypted-tbn0.gstatic.com/p-1.jpg",
                        "https://www.ozel-uretici.com.tr/logo.svg",
                      ],
                    },
                    {
                      row_id: "2",
                      title: "Doğrulanmamış Ürün",
                      brand: "Özel Üretici",
                      model: "OU-2",
                      barcode: null,
                      variant: null,
                      size: null,
                      quantity: 1,
                      unit: "adet",
                      unit_price: 120,
                      category: "Tekstil",
                      short_description: "Doğrulanmamış ürün",
                      official_domain: "ozel-uretici.com.tr",
                      official_product_url: null,
                      selected_image_url: "https://cdn.ozel-uretici-medya.com/ou-2-tahmin.webp",
                      image_urls: ["https://cdn.ozel-uretici-medya.com/ou-2-tahmin.webp"],
                    },
                  ],
                }),
              },
            ],
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const durum = await googleFaturaInteractionDurumOku("int_cdn_vs_sizma", fetcher);
    expect(durum.durum).toBe("completed");
    if (durum.durum === "completed") {
      expect(durum.kartlar).toHaveLength(2);
      expect(durum.kartlar[0]).toMatchObject({
        official_product_url: "https://www.ozel-uretici.com.tr/urun/ou-1",
        selected_image_url: "https://cdn.ozel-uretici-medya.com/ou-1.webp",
        image_urls: ["https://cdn.ozel-uretici-medya.com/ou-1.webp"],
      });
      expect(durum.kartlar[1]).toMatchObject({
        official_product_url: "https://ozel-uretici.com.tr",
        selected_image_url: "https://cdn.ozel-uretici-medya.com/ou-2-tahmin.webp",
        image_urls: ["https://cdn.ozel-uretici-medya.com/ou-2-tahmin.webp"],
      });
    }
  });

  it("Red-Team (a): Aşama 2 paralel poll kira kilidi ikinci eşzamanlı çağrıyı Google GET/DELETE ve stale overwrite yapmadan döndürür", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-lease");

    let getSayaci = 0;
    let deleteSayaci = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = await istekOku(input, init);
        if (bilgi.method === "DELETE") {
          deleteSayaci += 1;
          return jsonResponse({});
        }
        getSayaci += 1;
        await new Promise((r) => setTimeout(r, 15));
        return jsonResponse({
          id: "int_kume_lease",
          model: "gemini-4-hydrogen",
          status: "completed",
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
                        title: "Kira Test Ürün",
                        brand: "Marka",
                        model: "M-1",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: null,
                        unit: null,
                        unit_price: null,
                        category: "Genel",
                        short_description: "Açıklama",
                        official_domain: "marka.com.tr",
                        official_product_url: "https://www.marka.com.tr/urun/m-1",
                        selected_image_url: "https://www.marka.com.tr/img/m-1.jpg",
                        image_urls: ["https://www.marka.com.tr/img/m-1.jpg"],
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

    const jobId = "67676767-6767-4676-8676-676767676767";
    let kiraToken: string | null = null;
    const discoveryState: Record<string, unknown> = {
      googleAsama: "uretici_eslestirme",
      googleInteractionId: "int_doc_lease",
      googleInteractionStatus: "in_progress",
      belgeSatirlari: [
        {
          row_id: "1",
          raw_product_name: "Kira Test Ürün",
          brand: "Marka",
          model: "M-1",
          barcode: null,
          variant: null,
          size: null,
          quantity: 2,
          unit: "adet",
          unit_price: 100,
        },
      ],
      kumeIsleri: [
        {
          kumeId: "kume-1",
          interactionId: "int_kume_lease",
          status: "in_progress",
          beklenenRowIdler: ["1"],
          kartlar: [],
          kullanim: null,
        },
      ],
    };
    mockIslemKaydet.mockResolvedValue(jobId);

    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: jobId,
                  document_fingerprint: "l".repeat(64),
                  ingest_complete: false,
                  discovery_state: { ...discoveryState },
                },
                error: null,
              }),
            }),
          }),
        }),
        update: (payload: Record<string, unknown>) => {
          let eslesti = true;
          const yeniState = payload.discovery_state as Record<string, unknown> | undefined;
          const zincir = {
            eq: (sutun: string, deger: unknown) => {
              if (sutun === "discovery_state->>kumePollKiraToken" && kiraToken !== deger) {
                eslesti = false;
              }
              return zincir;
            },
            is: (sutun: string, deger: unknown) => {
              if (sutun === "discovery_state->>kumePollKiraToken" && deger === null && kiraToken !== null) {
                eslesti = false;
              }
              return zincir;
            },
            select: async () => {
              if (!eslesti) return { data: [], error: null };
              if (yeniState) {
                Object.assign(discoveryState, yeniState);
                kiraToken =
                  typeof yeniState.kumePollKiraToken === "string"
                    ? yeniState.kumePollKiraToken
                    : null;
              }
              return { data: [{ id: jobId }], error: null };
            },
            then: (resolve: (val: { data: null; error: null }) => unknown) => {
              if (eslesti && yeniState) {
                Object.assign(discoveryState, yeniState);
                kiraToken =
                  typeof yeniState.kumePollKiraToken === "string"
                    ? yeniState.kumePollKiraToken
                    : null;
              }
              return Promise.resolve(resolve({ data: null, error: null }));
            },
          };
          return zincir;
        },
      }),
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    const [birinci, ikinci] = await Promise.all([
      arkaPlanFaturaSonucunuAl(admin, "store-lease", "esnaf", jobId),
      arkaPlanFaturaSonucunuAl(admin, "store-lease", "esnaf", jobId),
    ]);

    expect(birinci).toMatchObject({ tamam: false, hazirlaniyor: true, asama: "kartlaniyor" });
    expect(ikinci).toMatchObject({ tamam: false, hazirlaniyor: true, asama: "kartlaniyor" });
    expect(getSayaci).toBe(1);
    expect(deleteSayaci).toBe(1);
    expect(mockIslemKaydet).toHaveBeenCalledTimes(1);

    const aktifKiraSonuc = await arkaPlanFaturaSonucunuAl(
      {
        from: () => ({
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    document_fingerprint: "l".repeat(64),
                    ingest_complete: false,
                    discovery_state: {
                      ...discoveryState,
                      googleAsama: "uretici_eslestirme",
                      googleInteractionStatus: "in_progress",
                      kumePollKiraToken: "aktif-baska-token",
                      kumePollKiraBitis: Date.now() + 20_000,
                    },
                  },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      } as unknown as SupabaseClient,
      "store-lease",
      "esnaf",
      jobId,
    );
    expect(aktifKiraSonuc).toMatchObject({ tamam: false, hazirlaniyor: true, asama: "kartlaniyor" });
    expect(getSayaci).toBe(1);
  });

  it("Red-Team (b): Aşama 2'de geçici TimeoutError küme Interaction'ını silmez, sonraki poll'da tamamlanır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-timeout-retry");

    let deneme = 0;
    const silinenler: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = await istekOku(input, init);
        if (bilgi.method === "DELETE") {
          silinenler.push(bilgi.url);
          return jsonResponse({});
        }
        deneme += 1;
        if (deneme === 1) {
          const err = new Error("timed out");
          err.name = "TimeoutError";
          throw err;
        }
        return jsonResponse({
          id: "int_kume_timeout",
          model: "gemini-4-hydrogen",
          status: "completed",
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
                        title: "Kurtarılan Ürün",
                        brand: "Marka",
                        model: "M-9",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: null,
                        unit: null,
                        unit_price: null,
                        category: "Giyim",
                        short_description: "Açıklama",
                        official_domain: "marka.com.tr",
                        official_product_url: "https://www.marka.com.tr/urun/m-9",
                        selected_image_url: "https://www.marka.com.tr/img/m-9.jpg",
                        image_urls: ["https://www.marka.com.tr/img/m-9.jpg"],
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

    const jobId = "78787878-7878-4787-8787-787878787878";
    const discoveryState: Record<string, unknown> = {
      googleAsama: "uretici_eslestirme",
      googleInteractionId: "int_doc_to",
      googleInteractionStatus: "in_progress",
      googleInteractionBaslangic: new Date().toISOString(),
      belgeSatirlari: [
        {
          row_id: "1",
          raw_product_name: "Kurtarılan Ürün",
          brand: "Marka",
          model: "M-9",
          barcode: null,
          variant: null,
          size: null,
          quantity: 4,
          unit: "adet",
          unit_price: 75,
        },
      ],
      kumeIsleri: [
        {
          kumeId: "kume-1",
          interactionId: "int_kume_timeout",
          status: "in_progress",
          beklenenRowIdler: ["1"],
          kartlar: [],
          kullanim: null,
        },
      ],
    };
    mockIslemKaydet.mockResolvedValue(jobId);

    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  document_fingerprint: "t".repeat(64),
                  ingest_complete: false,
                  discovery_state: { ...discoveryState },
                },
                error: null,
              }),
            }),
          }),
        }),
        update: (payload: Record<string, unknown>) => {
          if (payload.discovery_state && typeof payload.discovery_state === "object") {
            Object.assign(discoveryState, payload.discovery_state);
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
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    const ilkPoll = await arkaPlanFaturaSonucunuAl(admin, "store-to", "esnaf", jobId);
    expect(ilkPoll).toMatchObject({ tamam: false, hazirlaniyor: true, asama: "kartlaniyor" });
    expect(silinenler).toEqual([]);
    expect((discoveryState.kumeIsleri as Array<{ status: string }>)[0].status).toBe("in_progress");
    expect(discoveryState.kumePollKiraToken).toBeNull();
    expect(mockIslemKaydet).not.toHaveBeenCalled();

    const ikinciPoll = await arkaPlanFaturaSonucunuAl(admin, "store-to", "esnaf", jobId);
    expect(ikinciPoll).toMatchObject({ tamam: false, hazirlaniyor: true, asama: "kartlaniyor" });
    expect(mockIslemKaydet).toHaveBeenCalledTimes(1);
    expect(silinenler).toEqual([
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_kume_timeout",
    ]);
  });

  it("Red-Team (c): Aşama 1 DELETE yalnızca CAS kazananı tarafından DB güncellemesi sonrası çağrılır; 404 yarışında DB'deki yeni aşama okunur", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-cas-order");

    const olaySirasi: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = await istekOku(input, init);
        if (bilgi.method === "POST") {
          olaySirasi.push("post_kume");
          return jsonResponse({ id: "int_kume_order", status: "in_progress" });
        }
        if (bilgi.method === "DELETE") {
          olaySirasi.push(`delete:${new URL(bilgi.url).pathname.split("/").pop()}`);
          return jsonResponse({});
        }
        olaySirasi.push("get_belge");
        return jsonResponse({
          id: "int_doc_order",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    supplier_website_hint: null,
                    items: [
                      {
                        row_id: "1",
                        raw_product_name: "Sıra Test",
                        brand: "Marka",
                        model: "S-1",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 1,
                        unit: "adet",
                        unit_price: 50,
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

    const jobId = "89898989-8989-4898-8898-898989898989";
    const kazananAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  document_fingerprint: "o".repeat(64),
                  ingest_complete: false,
                  discovery_state: {
                    googleAsama: "belge_okuma",
                    googleInteractionId: "int_doc_order",
                    googleInteractionStatus: "in_progress",
                  },
                },
                error: null,
              }),
            }),
          }),
        }),
        update: () => {
          const zincir = {
            eq: () => zincir,
            select: async () => {
              olaySirasi.push("db_cas_update");
              return { data: [{ id: jobId }], error: null };
            },
          };
          return zincir;
        },
      }),
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    await arkaPlanFaturaSonucunuAl(kazananAdmin, "store-order", "esnaf", jobId);
    expect(olaySirasi).toEqual([
      "get_belge",
      "post_kume",
      "db_cas_update",
      "delete:int_doc_order",
    ]);

    let okumaSayaci = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: { message: "not found" } }, 404)),
    );
    const yaris404Admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => {
                okumaSayaci += 1;
                if (okumaSayaci === 1) {
                  return {
                    data: {
                      document_fingerprint: "o".repeat(64),
                      ingest_complete: false,
                      discovery_state: {
                        googleAsama: "belge_okuma",
                        googleInteractionId: "int_doc_deleted",
                        googleInteractionStatus: "in_progress",
                      },
                    },
                    error: null,
                  };
                }
                return {
                  data: {
                    ingest_complete: false,
                    discovery_state: {
                      googleAsama: "uretici_eslestirme",
                      belgeSatirlari: [
                        {
                          row_id: "1",
                          raw_product_name: "Sıra Test",
                          brand: "Marka",
                          model: "S-1",
                          barcode: null,
                          variant: null,
                          size: null,
                          quantity: 1,
                          unit: "adet",
                          unit_price: 50,
                        },
                      ],
                    },
                  },
                  error: null,
                };
              },
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const yarisYaniti = await arkaPlanFaturaSonucunuAl(yaris404Admin, "store-order", "esnaf", jobId);
    expect(yarisYaniti).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: jobId,
      asama: "kartlaniyor",
    });
  });

  it("Red-Team (d): Aşama 1 mükerrer row_id benzersizleştirilir ve 2. kümedeki bozuk row_id: '1' 1. kümenin satırını ezmez", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-rowid-iso");

    const belgeFetcher = vi.fn(async () =>
      jsonResponse({
        id: "int_dup_rowid",
        model: "gemini-4-hydrogen",
        status: "completed",
        steps: [
          {
            type: "model_output",
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  supplier_website_hint: null,
                  items: [
                    {
                      row_id: "1",
                      raw_product_name: "İlk Ürün",
                      brand: "Marka A",
                      model: "A-1",
                      barcode: null,
                      variant: null,
                      size: null,
                      quantity: 2,
                      unit: "adet",
                      unit_price: 30,
                    },
                    {
                      row_id: "1",
                      raw_product_name: "İkinci Ürün",
                      brand: "Marka B",
                      model: "B-1",
                      barcode: null,
                      variant: null,
                      size: null,
                      quantity: 3,
                      unit: "adet",
                      unit_price: 40,
                    },
                  ],
                }),
              },
            ],
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const belgeDurumu = await googleFaturaBelgeOkumaDurumOku("int_dup_rowid", belgeFetcher);
    expect(belgeDurumu.durum).toBe("completed");
    if (belgeDurumu.durum === "completed") {
      expect(belgeDurumu.satirlar.map((s) => s.row_id)).toEqual(["1", "2"]);
    }

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = await istekOku(input, init);
        if (bilgi.method === "DELETE") return jsonResponse({});
        const pathname = new URL(bilgi.url).pathname;
        if (pathname.endsWith("/int_k1")) {
          return jsonResponse({
            id: "int_k1",
            model: "gemini-4-hydrogen",
            status: "completed",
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
                          title: "Doğru 1. Küme Ürünü",
                          brand: "Marka A",
                          model: "A-1",
                          barcode: null,
                          variant: null,
                          size: null,
                          quantity: null,
                          unit: null,
                          unit_price: null,
                          category: "Kat A",
                          short_description: "Doğru açıklama A",
                          official_domain: "markaa.com.tr",
                          official_product_url: "https://www.markaa.com.tr/urun/a-1",
                          selected_image_url: "https://www.markaa.com.tr/img/a-1.jpg",
                          image_urls: ["https://www.markaa.com.tr/img/a-1.jpg"],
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
          id: "int_k2",
          model: "gemini-4-hydrogen",
          status: "completed",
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
                        title: "Korsan Çarpışan Satır 2",
                        brand: "Marka B",
                        model: "B-1",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: null,
                        unit: null,
                        unit_price: null,
                        category: "Kat B",
                        short_description: "Açıklama B1",
                        official_domain: "markab.com.tr",
                        official_product_url: "https://www.markab.com.tr/urun/b-1",
                        selected_image_url: "https://www.markab.com.tr/img/b-1.jpg",
                        image_urls: ["https://www.markab.com.tr/img/b-1.jpg"],
                      },
                      {
                        row_id: "3",
                        title: "Doğru Satır 3",
                        brand: "Marka B",
                        model: "B-2",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: null,
                        unit: null,
                        unit_price: null,
                        category: "Kat B",
                        short_description: "Açıklama B2",
                        official_domain: "markab.com.tr",
                        official_product_url: "https://www.markab.com.tr/urun/b-2",
                        selected_image_url: "https://www.markab.com.tr/img/b-2.jpg",
                        image_urls: ["https://www.markab.com.tr/img/b-2.jpg"],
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

    const jobId = "90909090-9090-4909-8909-909090909090";
    mockIslemKaydet.mockResolvedValue(jobId);
    const discoveryState: Record<string, unknown> = {
      googleAsama: "uretici_eslestirme",
      googleInteractionId: "int_doc_iso",
      googleInteractionStatus: "in_progress",
      belgeSatirlari: [
        {
          row_id: "1",
          raw_product_name: "Ürün 1",
          brand: "Marka A",
          model: "A-1",
          barcode: null,
          variant: null,
          size: null,
          quantity: 1,
          unit: "adet",
          unit_price: 10,
        },
        {
          row_id: "2",
          raw_product_name: "Ürün 2",
          brand: "Marka B",
          model: "B-1",
          barcode: null,
          variant: null,
          size: null,
          quantity: 2,
          unit: "adet",
          unit_price: 20,
        },
        {
          row_id: "3",
          raw_product_name: "Ürün 3",
          brand: "Marka B",
          model: "B-2",
          barcode: null,
          variant: null,
          size: null,
          quantity: 3,
          unit: "adet",
          unit_price: 30,
        },
      ],
      kumeIsleri: [
        {
          kumeId: "kume-1",
          interactionId: "int_k1",
          status: "in_progress",
          beklenenRowIdler: ["1"],
          kartlar: [],
          kullanim: null,
        },
        {
          kumeId: "kume-2",
          interactionId: "int_k2",
          status: "in_progress",
          beklenenRowIdler: ["2", "3"],
          kartlar: [],
          kullanim: null,
        },
      ],
    };

    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  document_fingerprint: "i".repeat(64),
                  ingest_complete: false,
                  discovery_state: { ...discoveryState },
                },
                error: null,
              }),
            }),
          }),
        }),
        update: (payload: Record<string, unknown>) => {
          if (payload.discovery_state && typeof payload.discovery_state === "object") {
            Object.assign(discoveryState, payload.discovery_state);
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
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    await arkaPlanFaturaSonucunuAl(admin, "store-iso", "esnaf", jobId);
    expect(mockIslemKaydet).toHaveBeenCalledTimes(1);
    const satirlar = mockIslemKaydet.mock.calls[0]?.[0]?.satirlar as Array<Record<string, unknown>>;
    expect(satirlar).toHaveLength(3);
    expect(satirlar[0]).toMatchObject({
      ad: "Doğru 1. Küme Ürünü",
      siteSayfa: "https://www.markaa.com.tr/urun/a-1",
    });
    expect(satirlar[1]).toMatchObject({
      ad: "Ürün 2",
      siteSayfa: "",
    });
    expect(satirlar[2]).toMatchObject({
      ad: "Doğru Satır 3",
      siteSayfa: "https://www.markab.com.tr/urun/b-2",
    });
  });

  it("Red-Team (e): urunGorselIndir 500 yanıtta stream cancel eder ve ham s3/r2 bucket yalnızca resmiSayfaDogrulandi: true iken kabul edilir", async () => {
    const cancelSpy = vi.fn(async () => {});
    const yanit500 = {
      status: 500,
      headers: new Headers(),
      body: { cancel: cancelSpy },
    } as unknown as Response;

    const sonuc = await indirUrunGorselBayti("https://uretici.example/urun.webp", {
      fetcher: vi.fn(async () => yanit500),
      resolveHost: async () => ["93.184.216.34"],
    });
    expect(sonuc).toEqual({ tamam: false, sebep: "erisilemedi" });
    expect(cancelSpy).toHaveBeenCalledTimes(2);

    const hamBucketAdaylari = [
      "https://rastgele-kova.s3.amazonaws.com/urun.jpg",
      "https://pub-123456.r2.dev/urun.webp",
      "https://storage.googleapis.com/bucket/urun.jpg",
    ];
    expect(
      gorselAdaylariniSuz({
        adaylar: hamBucketAdaylari,
        tespitEdilenAlan: "ozel-uretici.com.tr",
      }),
    ).toHaveLength(3);

    expect(
      gorselAdaylariniSuz({
        adaylar: hamBucketAdaylari,
        tespitEdilenAlan: "ozel-uretici.com.tr",
        resmiSayfaDogrulandi: true,
      }),
    ).toEqual(hamBucketAdaylari);
  });

  it("10-11 haneli model kodunu ve supplier_name_hint -> supplier_hint akisini korur, istemlerde Kural 32 / mankenli gecmez", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key-hint");
    expect(googleFaturaUrunKartiIstemi()).not.toContain("Kural 32");
    expect(googleFaturaUrunKartiIstemi()).not.toContain("mankenli");

    const okumaYaniti = {
      id: "int_doc_hint",
      status: "completed",
      outputs: [
        {
          type: "text",
          text: JSON.stringify({
            supplier_website_hint: null,
            supplier_name_hint: "Örnek Üretici A.Ş. VKN 1234567890",
            items: [
              {
                row_id: "1",
                raw_product_name: "Kupa Takımı",
                brand: null,
                model: "1000560123",
                barcode: null,
                variant: null,
                size: null,
                quantity: 2,
                unit: "adet",
                unit_price: 150,
              },
            ],
          }),
        },
      ],
    };

    const gonderilenKumeIstekleri: Array<Record<string, unknown>> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const bilgi = await istekOku(input, init);
      if (bilgi.method === "GET") return jsonResponse(okumaYaniti);
      gonderilenKumeIstekleri.push(JSON.parse(bilgi.bodyText) as Record<string, unknown>);
      return jsonResponse({ id: "int_kume_hint", status: "in_progress" });
    }) as unknown as typeof fetch;

    const durum = await googleFaturaBelgeOkumaDurumOku("int_doc_hint", mockFetch);
    expect(durum.durum).toBe("completed");
    if (durum.durum !== "completed") return;
    expect(durum.tedarikciAdiIpucu).toBe("Örnek Üretici A.Ş. VKN");
    expect(durum.satirlar[0]?.model).toBe("1000560123");

    const kumeler = googleUreticiKumelerineAyir(
      durum.satirlar,
      durum.tedarikciSiteIpucu,
      durum.tedarikciAdiIpucu,
    );
    expect(kumeler[0]?.tedarikciIpucu).toBe("Örnek Üretici A.Ş. VKN");

    await googleUreticiKumesiInteractionBaslat(kumeler[0], { fetcher: mockFetch });
    const kumeIstekMetni = String(
      ((gonderilenKumeIstekleri[0]?.input as Array<{ text?: string }>) ?? [])[0]?.text ?? "",
    );
    expect(kumeIstekMetni).toContain('"model":"1000560123"');
    expect(kumeIstekMetni).toContain('"supplier_hint":"Örnek Üretici A.Ş. VKN"');
    expect(kumeIstekMetni).not.toContain("Kural 32");
    expect(kumeIstekMetni).not.toContain("mankenli");

    const kartFetch = vi.fn(async () =>
      jsonResponse({
        id: "int_kart_11h",
        status: "completed",
        outputs: [
          {
            type: "text",
            text: JSON.stringify({
              items: [
                {
                  row_id: "1",
                  title: "Kupa Takımı",
                  brand: "Örnek",
                  model: "86912345678",
                  barcode: null,
                  variant: null,
                  size: null,
                  quantity: 2,
                  unit: "adet",
                  unit_price: 150,
                  category: "Mutfak",
                  short_description: "6 parçalı kupa",
                  official_domain: "ornek.com.tr",
                  official_product_url: "https://www.ornek.com.tr/kupa",
                  selected_image_url: "https://www.ornek.com.tr/kupa.jpg",
                  image_urls: ["https://www.ornek.com.tr/kupa.jpg"],
                },
              ],
            }),
          },
        ],
      }),
    ) as unknown as typeof fetch;
    const kartDurumu = await googleFaturaInteractionDurumOku("int_kart_11h", kartFetch);
    expect(kartDurumu.durum).toBe("completed");
    if (kartDurumu.durum === "completed") {
      expect(kartDurumu.kartlar[0]?.model).toBe("86912345678");
    }
  });

  it("arkaPlanFaturaSonucunuAl OpenRouter failed durumundaki gecici hata kodunu OKUYUCU_ISLEMI_TAMAMLANMADI olarak esler, kalici kodu korur", async () => {
    const jobId = "56565656-5656-4565-8565-565656565656";
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: { state: "failed", error: "GECICI_ZAMAN_ASIMI", readResult: null },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { state: "failed", error: "OKUMA_COZULEMEDI", readResult: null },
        error: null,
      });
    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { document_fingerprint: "f".repeat(64), ingest_complete: false, discovery_state: null },
                error: null,
              }),
            }),
          }),
        }),
      }),
      rpc,
    } as unknown as SupabaseClient;

    await expect(arkaPlanFaturaSonucunuAl(admin, "store-fail", "esnaf", jobId)).rejects.toThrow(
      "OKUYUCU_ISLEMI_TAMAMLANMADI",
    );
    await expect(arkaPlanFaturaSonucunuAl(admin, "store-fail", "esnaf", jobId)).rejects.toThrow(
      "OKUMA_COZULEMEDI",
    );
  });

  it("Aşama 1 ara/KDV/genel toplamı invoice_jobs kolonlarına yazar, toptancı unvanını Kural 32 ile gizler, kira kilidiyle aynı turda taslak döndürür ve DELETE işlemini taslaktan önce yapar", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-fast-finish");
    vi.stubEnv("GEMINI_FATURA_EK_TALIMAT", "  Seri numarasını başlığa ekleme.  ");

    const postGovdeleri: Array<Record<string, unknown>> = [];
    const olaylar: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = await istekOku(input, init);
        if (bilgi.method === "POST") {
          postGovdeleri.push(JSON.parse(bilgi.bodyText || "{}") as Record<string, unknown>);
          return jsonResponse({ id: "int_kume_fast", status: "in_progress" });
        }
        if (bilgi.method === "DELETE") {
          olaylar.push(`delete:${new URL(bilgi.url).pathname.split("/").pop()}`);
          return jsonResponse({});
        }
        const pathname = new URL(bilgi.url).pathname;
        if (pathname.endsWith("/int_doc_fast")) {
          return jsonResponse({
            id: "int_doc_fast",
            model: "gemini-4-hydrogen",
            status: "completed",
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  supplier_website_hint: "https://www.anadolutoptan.com.tr",
                  supplier_name_hint: "Anadolu Teknik Dağıtım A.Ş. VKN 1234567890",
                  subtotal_amount: 40290,
                  vat_amount: 8058,
                  total_amount: 48348,
                  items: [
                    {
                      row_id: "1",
                      raw_product_name: "Ocak Üstü Tombik Çaydanlık Takımı",
                      brand: "Örnek Marka",
                      model: "A331",
                      barcode: "8691607331001",
                      variant: "Inox",
                      size: null,
                      quantity: 6,
                      unit: "Adet",
                      unit_price: 1450,
                    },
                  ],
                }),
              },
            ],
          });
        }
        return jsonResponse({
          id: "int_kume_fast",
          model: "gemini-4-hydrogen",
          status: "completed",
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                items: [
                  {
                    row_id: "1",
                    title: "Örnek Marka Tombik Paslanmaz Çelik Çaydanlık Takımı A331",
                    brand: "Örnek Marka",
                    model: "A331",
                    barcode: "8691607331001",
                    variant: "Inox",
                    size: null,
                    quantity: null,
                    unit: null,
                    unit_price: null,
                    category: "Mutfak > Çaydanlık",
                    short_description: "Ocak üstü çelik çaydanlık takımı",
                    official_domain: "ornekmarka.com.tr",
                    official_product_url: "https://www.ornekmarka.com.tr/urun/tombik-a331",
                    selected_image_url: "https://www.ornekmarka.com.tr/img/tombik-a331-inox.jpg",
                    image_urls: ["https://www.ornekmarka.com.tr/img/tombik-a331-inox.jpg"],
                  },
                ],
              }),
            },
          ],
        });
      }),
    );

    const jobId = "abababab-abab-4bab-8bab-abababababab";
    const discoveryState: Record<string, unknown> = {
      googleAsama: "belge_okuma",
      googleInteractionId: "int_doc_fast",
      googleInteractionStatus: "in_progress",
    };
    const updatePayloads: Array<Record<string, unknown>> = [];

    mockIslemKaydet.mockResolvedValue(jobId);
    mockIslemiYukle.mockResolvedValue({
      islemKimligi: jobId,
      satirlar: [{ satirId: "line-1", ad: "Örnek Marka Tombik Paslanmaz Çelik Çaydanlık Takımı A331" }],
    });
    mockTaslakYanitiHazirla.mockImplementation(async () => {
      olaylar.push("taslak_hazirla");
      return {
        tamam: true,
        hazirlaniyor: false,
        islemKimligi: jobId,
        satirlar: [{ satirId: "line-1" }],
      };
    });

    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: jobId,
                  document_fingerprint: "d".repeat(64),
                  ingest_complete: false,
                  discovery_state: { ...discoveryState },
                },
                error: null,
              }),
            }),
          }),
        }),
        update: (payload: Record<string, unknown>) => {
          updatePayloads.push(payload);
          if (payload.status === "eslestirme") {
            olaylar.push("db_eslestirme_yazildi");
          }
          if (payload.discovery_state && typeof payload.discovery_state === "object") {
            for (const anahtar of Object.keys(discoveryState)) {
              delete discoveryState[anahtar];
            }
            Object.assign(discoveryState, payload.discovery_state);
          }
          const selectSonucu = {
            maybeSingle: async () => ({ data: { id: jobId }, error: null }),
            then: (resolve: (val: { data: Array<{ id: string }>; error: null }) => unknown) =>
              Promise.resolve(resolve({ data: [{ id: jobId }], error: null })),
          };
          const zincir = {
            eq: () => zincir,
            is: () => zincir,
            select: () => selectSonucu,
            then: (resolve: (val: { data: null; error: null }) => unknown) =>
              Promise.resolve(resolve({ data: null, error: null })),
          };
          return zincir;
        },
      }),
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    const asama1Sonuc = await arkaPlanFaturaSonucunuAl(admin, "store-fast", "esnaf", jobId);
    expect(asama1Sonuc).toMatchObject({ tamam: false, hazirlaniyor: true, asama: "kartlaniyor" });
    expect(discoveryState).not.toHaveProperty("tedarikciAdiIpucu");
    expect(discoveryState.belgeMalBedeli).toBe(40290);
    expect(discoveryState.belgeKdvTutari).toBe(8058);
    expect(discoveryState.belgeToplami).toBe(48348);

    const kumeMetin = String(
      ((postGovdeleri[0]?.input as Array<{ text?: string }>) ?? [])[0]?.text ?? "",
    );
    expect(kumeMetin).toContain("ocak üstü ile elektrikli ürün");
    expect(kumeMetin).toContain("kategori/koleksiyon sayfası yerine tekil ürün detay sayfasını");
    expect(kumeMetin).toContain("farklı model/stok koduna ait başka ürünler");
    expect(kumeMetin).toContain("selected_image_url alanında o varyantı gösteren fotoğrafı seç");
    expect(kumeMetin).toContain("\nSeri numarasını başlığa ekleme.\n");
    expect(kumeMetin).toContain('"supplier_hint":"Anadolu Teknik Dağıtım A.Ş. VKN"');
    expect(kumeMetin).not.toContain("Kural 32");
    expect(kumeMetin).not.toContain("mankenli");
    const sonSatirJson = JSON.parse(kumeMetin.slice(kumeMetin.lastIndexOf("\n") + 1)) as Record<string, unknown>;
    expect(sonSatirJson).toHaveProperty("items");

    const asama2Sonuc = await arkaPlanFaturaSonucunuAl(admin, "store-fast", "esnaf", jobId);
    expect(asama2Sonuc).toEqual({
      tamam: true,
      hazirlaniyor: false,
      islemKimligi: jobId,
      satirlar: [{ satirId: "line-1" }],
    });
    expect(olaylar).toEqual([
      "delete:int_doc_fast",
      "db_eslestirme_yazildi",
      "delete:int_kume_fast",
      "taslak_hazirla",
    ]);
    expect(discoveryState.taslakKiraToken).toBeUndefined();
    const kaydedilen = mockIslemKaydet.mock.calls[0]?.[0];
    expect(kaydedilen).toMatchObject({
      tedarikci: "",
      tedarikciSite: "https://ornekmarka.com.tr",
      malBedeli: 40290,
      kdvTutari: 8058,
      belgeToplami: 48348,
      odenecekToplam: 48348,
    });
    const dbTamamGuncellemesi = updatePayloads.find((p) => p.status === "eslestirme");
    expect(dbTamamGuncellemesi).toMatchObject({
      goods_total: 40290,
      vat_total: 8058,
      document_total: 48348,
      payable_total: 48348,
      supplier_site: "https://ornekmarka.com.tr",
    });
  });

  it("subtotal_amount null ve vat_amount null iken KDV dahil total_amount ara toplama (document_total) kopyalanmaz ve çok markalı faturada toptancı sitesi sızmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-kdv-koruma");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = await istekOku(input, init);
        if (bilgi.method === "DELETE") return jsonResponse({});
        const pathname = new URL(bilgi.url).pathname;
        if (pathname.endsWith("/int_k1_m")) {
          return jsonResponse({
            id: "int_k1_m",
            status: "completed",
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  items: [
                    {
                      row_id: "1",
                      title: "Marka Bir Ürün",
                      brand: "Marka Bir",
                      model: "MB-1",
                      barcode: null,
                      variant: null,
                      size: null,
                      quantity: null,
                      unit: null,
                      unit_price: null,
                      category: "Kat",
                      short_description: "Açıklama",
                      official_domain: "markabir.com.tr",
                      official_product_url: "https://www.markabir.com.tr/urun/mb-1",
                      selected_image_url: "https://www.markabir.com.tr/mb-1.jpg",
                      image_urls: ["https://www.markabir.com.tr/mb-1.jpg"],
                    },
                  ],
                }),
              },
            ],
          });
        }
        return jsonResponse({
          id: "int_k2_m",
          status: "completed",
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                items: [
                  {
                    row_id: "2",
                    title: "Marka İki Ürün",
                    brand: "Marka İki",
                    model: "MI-2",
                    barcode: null,
                    variant: null,
                    size: null,
                    quantity: null,
                    unit: null,
                    unit_price: null,
                    category: "Kat",
                    short_description: "Açıklama",
                    official_domain: "markaiki.com.tr",
                    official_product_url: "https://www.markaiki.com.tr/urun/mi-2",
                    selected_image_url: "https://www.markaiki.com.tr/mi-2.jpg",
                    image_urls: ["https://www.markaiki.com.tr/mi-2.jpg"],
                  },
                ],
              }),
            },
          ],
        });
      }),
    );

    const jobId = "efefefef-efef-4fef-8fef-efefefefefef";
    const updatePayloads: Array<Record<string, unknown>> = [];
    const discoveryState: Record<string, unknown> = {
      googleAsama: "uretici_eslestirme",
      googleInteractionStatus: "in_progress",
      tedarikciSiteIpucu: "toptancigizli.com.tr",
      belgeMalBedeli: null,
      belgeKdvTutari: null,
      belgeToplami: 48348,
      belgeSatirlari: [
        {
          row_id: "1",
          raw_product_name: "Marka Bir Ürün",
          brand: "Marka Bir",
          model: "MB-1",
          barcode: null,
          variant: null,
          size: null,
          quantity: 1,
          unit: "adet",
          unit_price: 20000,
        },
        {
          row_id: "2",
          raw_product_name: "Marka İki Ürün",
          brand: "Marka İki",
          model: "MI-2",
          barcode: null,
          variant: null,
          size: null,
          quantity: 1,
          unit: "adet",
          unit_price: 20290,
        },
      ],
      kumeIsleri: [
        { kumeId: "kume-1", interactionId: "int_k1_m", status: "in_progress", beklenenRowIdler: ["1"], kartlar: [], kullanim: null },
        { kumeId: "kume-2", interactionId: "int_k2_m", status: "in_progress", beklenenRowIdler: ["2"], kartlar: [], kullanim: null },
      ],
    };
    mockIslemKaydet.mockResolvedValue(jobId);

    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: jobId,
                  document_fingerprint: "k".repeat(64),
                  ingest_complete: false,
                  discovery_state: { ...discoveryState },
                },
                error: null,
              }),
            }),
          }),
        }),
        update: (payload: Record<string, unknown>) => {
          updatePayloads.push(payload);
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
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    await arkaPlanFaturaSonucunuAl(admin, "store-kdv", "esnaf", jobId);
    const dbGuncelleme = updatePayloads.find((p) => p.status === "eslestirme");
    expect(dbGuncelleme).toMatchObject({
      goods_total: null,
      vat_total: null,
      document_total: null,
      payable_total: 48348,
      supplier_site: "",
    });
  });

  it("erken tamamlanan küme, diğer kümeler in_progress iken R2 görsellerini 4'lü eşzamanlılık sınırı ve sonTarih ile ısıtır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-r2-prewarm");
    mockR2DepoAktifMi.mockReturnValue(true);
    let aktifCalisan = 0;
    let enYuksekEszamanli = 0;
    mockKaynakGorselleriniHazirla.mockImplementation(async () => {
      aktifCalisan += 1;
      enYuksekEszamanli = Math.max(enYuksekEszamanli, aktifCalisan);
      await new Promise((r) => setTimeout(r, 10));
      aktifCalisan -= 1;
      return { gorseller: [], reddedilenler: [], altyapiSorunu: false };
    });

    const erkenItems = Array.from({ length: 6 }, (_, idx) => ({
      row_id: String(idx + 1),
      title: `Erken Marka Ürün ${idx + 1}`,
      brand: "Erken",
      model: `E-${idx + 1}`,
      barcode: null,
      variant: null,
      size: null,
      quantity: null,
      unit: null,
      unit_price: null,
      category: "Genel",
      short_description: "Açıklama",
      official_domain: "erken.com.tr",
      official_product_url: `https://www.erken.com.tr/urun/e-${idx + 1}`,
      selected_image_url: `https://cdn.erken.com.tr/e-${idx + 1}.webp`,
      image_urls: [
        `https://cdn.erken.com.tr/e-${idx + 1}.webp`,
        "https://www.erken.com.tr/logo.svg",
      ],
    }));

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = await istekOku(input, init);
        if (bilgi.method === "DELETE") return jsonResponse({});
        const pathname = new URL(bilgi.url).pathname;
        if (pathname.endsWith("/int_erken")) {
          return jsonResponse({
            id: "int_erken",
            model: "gemini-4-hydrogen",
            status: "completed",
            outputs: [{ type: "text", text: JSON.stringify({ items: erkenItems }) }],
          });
        }
        return jsonResponse({ id: "int_yavas", status: "in_progress" });
      }),
    );

    const jobId = "cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd";
    const belgeSatirlari: GoogleBelgeOkumaSatiri[] = [
      ...Array.from({ length: 6 }, (_, idx) => ({
        row_id: String(idx + 1),
        raw_product_name: `Erken Ürün ${idx + 1}`,
        brand: "Erken",
        model: `E-${idx + 1}`,
        barcode: null,
        variant: null,
        size: null,
        quantity: 2,
        unit: "adet",
        unit_price: 100,
      })),
      {
        row_id: "7",
        raw_product_name: "Yavaş Ürün",
        brand: "Yavaş",
        model: "Y-1",
        barcode: null,
        variant: null,
        size: null,
        quantity: 3,
        unit: "adet",
        unit_price: 200,
      },
    ];
    const discoveryState: Record<string, unknown> = {
      googleAsama: "uretici_eslestirme",
      googleInteractionId: "int_doc_prewarm",
      googleInteractionStatus: "in_progress",
      belgeSatirlari,
      kumeIsleri: [
        {
          kumeId: "kume-1",
          interactionId: "int_erken",
          status: "in_progress",
          beklenenRowIdler: ["1", "2", "3", "4", "5", "6"],
          kartlar: [],
          kullanim: null,
        },
        {
          kumeId: "kume-2",
          interactionId: "int_yavas",
          status: "in_progress",
          beklenenRowIdler: ["7"],
          kartlar: [],
          kullanim: null,
        },
      ],
    };

    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: jobId,
                  document_fingerprint: "e".repeat(64),
                  ingest_complete: false,
                  discovery_state: { ...discoveryState },
                },
                error: null,
              }),
            }),
          }),
        }),
        update: (payload: Record<string, unknown>) => {
          if (payload.discovery_state && typeof payload.discovery_state === "object") {
            Object.assign(discoveryState, payload.discovery_state);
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
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    const araYanit = await arkaPlanFaturaSonucunuAl(admin, "store-prewarm", "esnaf-slug", jobId);
    await new Promise((r) => setTimeout(r, 50));

    expect(araYanit).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      asama: "kartlaniyor",
      hazirKartSayisi: 6,
      toplamKartSayisi: 7,
    });
    expect(mockKaynakGorselleriniHazirla).toHaveBeenCalledTimes(6);
    expect(enYuksekEszamanli).toBeLessThanOrEqual(4);
    expect(mockKaynakGorselleriniHazirla).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "esnaf-slug",
        kaynakSayfa: "https://www.erken.com.tr/urun/e-1",
        adaylar: ["https://cdn.erken.com.tr/e-1.webp"],
        sonTarih: expect.any(Number),
      }),
    );
  });
});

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
  googleFaturaInteractionDurumOku,
  googleFaturaUrunKartiIstemi,
} from "@/lib/faturaPriz";
import {
  arkaPlanFaturaSonucunuAl,
  faturayiArkaPlanaGonder,
} from "@/lib/faturaArkaPlanIslemi";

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

describe("Saf 2 Aşamalı @google/genai Kümeleme, Sayfadan Görsel Tamamlama ve Arka Plan OpenRouter Yedek Köprüsü", () => {
  it("belge okuma -> marka kümesi -> url_context görsel tamamlama adımlarını çalıştırır, CDN görsellerini tüm bedenlere yayar ve ana sayfayı reddeder", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-pure");
    vi.stubEnv("OPENROUTER_API_KEY", "test-or-backup");
    mockR2DepoAktifMi.mockReturnValue(true);
    mockKaynakGorselleriniHazirla.mockResolvedValue({
      gorseller: [],
      reddedilenler: [],
      altyapiSorunu: false,
    });

    const postGovdeleri: Array<Record<string, unknown>> = [];
    const deleteUrlleri: string[] = [];
    let postSirasi = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const bilgi = await istekOku(input, init);
      if (bilgi.method === "POST") {
        postSirasi += 1;
        postGovdeleri.push(JSON.parse(bilgi.bodyText || "{}") as Record<string, unknown>);
        const ids = ["int_belge_1", "int_kume_tutku", "int_kume_yerel", "int_gorsel_tamam_1"];
        return jsonResponse({ id: ids[postSirasi - 1] ?? `int_${postSirasi}`, status: "in_progress" });
      }
      if (bilgi.method === "DELETE") {
        deleteUrlleri.push(bilgi.url);
        return jsonResponse({});
      }
      if (new URL(bilgi.url).pathname.endsWith("/int_belge_1")) {
        return jsonResponse({
          id: "int_belge_1",
          model: "gemini-4-hydrogen",
          status: "completed",
          usage: { total_input_tokens: 900, total_output_tokens: 200, total_tokens: 1100 },
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    supplier_website_hint: null,
                    supplier_name_hint: "Seher Mensucat",
                    subtotal_amount: 2340,
                    vat_amount: 234,
                    total_amount: 2574,
                    items: [
                      {
                        row_id: "1",
                        raw_product_name: "Tutku Erkek Termal Tayt",
                        brand: "Tutku",
                        model: "TER0125",
                        barcode: null,
                        variant: "750 Siyah",
                        size: "M",
                        quantity: 10,
                        unit: "adet",
                        unit_price: 110,
                      },
                      {
                        row_id: "2",
                        raw_product_name: "Tutku Erkek Termal Tayt",
                        brand: "Tutku",
                        model: "TER0125",
                        barcode: null,
                        variant: "750 Siyah",
                        size: "L",
                        quantity: 10,
                        unit: "adet",
                        unit_price: 110,
                      },
                      {
                        row_id: "3",
                        raw_product_name: "Yerel Atölye Bebek Patiği",
                        brand: "Yerel Marka",
                        model: "YM-01",
                        barcode: null,
                        variant: "Krem",
                        size: "Standart",
                        quantity: 2,
                        unit: "adet",
                        unit_price: 70,
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        });
      }
      if (new URL(bilgi.url).pathname.endsWith("/int_kume_tutku")) {
        return jsonResponse({
          id: "int_kume_tutku",
          model: "gemini-4-hydrogen",
          status: "completed",
          usage: { total_input_tokens: 600, total_output_tokens: 200, total_tokens: 800 },
          steps: [
            {
              type: "google_search_call",
              arguments: { queries: ["sehermensucat TER0125"] },
            },
            {
              type: "google_search_result",
              result: { search_suggestions: "sehermensucat ter0125" },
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
                        title: "Tutku Erkek Termal Tayt Siyah M",
                        brand: "Tutku",
                        model: "TER0125",
                        barcode: null,
                        variant: "750 Siyah",
                        size: "M",
                        quantity: 10,
                        unit: "adet",
                        unit_price: 110,
                        category: "Termal İç Giyim",
                        short_description: "Esnek termal tayt",
                        official_domain: "sehermensucat.com",
                        official_product_url: "https://sehermensucat.com/ter0125-tutku-erkek-thermal-tayt-1",
                        selected_image_url: null,
                        image_urls: [],
                      },
                      {
                        row_id: "2",
                        title: "Tutku Erkek Termal Tayt Siyah L",
                        brand: "Tutku",
                        model: "TER0125",
                        barcode: null,
                        variant: "750 Siyah",
                        size: "L",
                        quantity: 10,
                        unit: "adet",
                        unit_price: 110,
                        category: "Termal İç Giyim",
                        short_description: "Esnek termal tayt",
                        official_domain: "sehermensucat.com",
                        official_product_url: "https://sehermensucat.com/ter0125-tutku-erkek-thermal-tayt-1",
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
      }
      if (new URL(bilgi.url).pathname.endsWith("/int_kume_yerel")) {
        return jsonResponse({
          id: "int_kume_yerel",
          model: "gemini-4-hydrogen",
          status: "completed",
          usage: { total_input_tokens: 300, total_output_tokens: 100, total_tokens: 400 },
          steps: [
            {
              type: "url_context_result",
              result: [{ url: "https://www.yerelmarka.com.tr/", status: "success" }],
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
                        row_id: "3",
                        title: "Yerel Atölye Bebek Patiği",
                        brand: "Yerel Marka",
                        model: "YM-01",
                        barcode: null,
                        variant: "Krem",
                        size: "Standart",
                        quantity: 2,
                        unit: "adet",
                        unit_price: 70,
                        category: "Patik",
                        short_description: "Örgü patik",
                        official_domain: null,
                        official_product_url: "https://www.yerelmarka.com.tr/",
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
      }
      return jsonResponse({
        id: "int_gorsel_tamam_1",
        model: "gemini-4-hydrogen",
        status: "completed",
        usage: { total_input_tokens: 400, total_output_tokens: 150, total_tokens: 550 },
        steps: [
          {
            type: "url_context_result",
            result: [
              {
                url: "https://sehermensucat.com/ter0125-tutku-erkek-thermal-tayt-1",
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
                  subtotal_amount: null,
                  vat_amount: null,
                  total_amount: null,
                  items: [
                    {
                      row_id: "1",
                      title: "Tutku Erkek Termal Tayt Siyah M",
                      brand: "Tutku",
                      model: "TER0125",
                      barcode: null,
                      variant: "750 Siyah",
                      size: "M",
                      quantity: null,
                      unit: null,
                      unit_price: null,
                      category: "Termal İç Giyim",
                      short_description: "Esnek termal tayt",
                      official_domain: "sehermensucat.com",
                      official_product_url: "https://sehermensucat.com/ter0125-tutku-erkek-thermal-tayt-1",
                      selected_image_url: "https://cdn.myikas.com/images/tutku/ter0125-1080.webp",
                      image_urls: ["https://cdn.myikas.com/images/tutku/ter0125-1080.webp"],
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
    const guncellenenIsKolonlari: Array<Record<string, unknown>> = [];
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
          guncellenenIsKolonlari.push(payload);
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

    const baslatilanId = await faturayiArkaPlanaGonder(
      admin,
      "store-pure",
      "a".repeat(64),
      ["data:image/jpeg;base64,/9j/4AAQ"],
    );
    expect(baslatilanId).toBe(jobId);
    expect(postGovdeleri).toHaveLength(1);
    expect(postGovdeleri[0]?.tools).toEqual([]);

    const kumeAdimi = await arkaPlanFaturaSonucunuAl(admin, "store-pure", "esnaf", jobId);
    expect(kumeAdimi).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      asama: "kartlaniyor",
    });
    expect(postGovdeleri).toHaveLength(3);
    expect(postGovdeleri[1]?.tools).toEqual([{ type: "google_search" }, { type: "url_context" }]);

    const tamamlamaAdimi = await arkaPlanFaturaSonucunuAl(admin, "store-pure", "esnaf", jobId);
    expect(tamamlamaAdimi).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      asama: "kartlaniyor",
    });
    expect(postGovdeleri).toHaveLength(4);

    await arkaPlanFaturaSonucunuAl(admin, "store-pure", "esnaf", jobId);

    expect(rpcSpy).not.toHaveBeenCalled();
    expect(mockIslemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mockIslemKaydet.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(kaydedilen.malBedeli).toBe(2340);
    expect(kaydedilen.kdvTutari).toBe(234);
    expect(kaydedilen.odenecekToplam).toBe(2574);
    expect(kaydedilen.belgeToplami).toBe(2574);

    const satirlar = kaydedilen.satirlar as Array<Record<string, unknown>>;
    expect(satirlar).toHaveLength(3);
    expect(satirlar[0]).toMatchObject({
      model: "TER0125",
      beden: "M",
      siteSayfa: "https://sehermensucat.com/ter0125-tutku-erkek-thermal-tayt-1",
      siteGorseller: ["https://cdn.myikas.com/images/tutku/ter0125-1080.webp"],
      sonuc: "kanitli",
    });
    expect(satirlar[1]).toMatchObject({
      model: "TER0125",
      beden: "L",
      siteSayfa: "https://sehermensucat.com/ter0125-tutku-erkek-thermal-tayt-1",
      siteGorseller: ["https://cdn.myikas.com/images/tutku/ter0125-1080.webp"],
      sonuc: "kanitli",
    });
    expect(satirlar[2]).toMatchObject({
      model: "YM-01",
      siteSayfa: "",
      siteGorseller: [],
      sonuc: "eksik",
    });

    await vi.waitFor(() => {
      expect(mockKaynakGorselleriniHazirla).toHaveBeenCalledTimes(2);
    });
  });

  it("Google hem baslatmada hem arka planda kume coktugunde otomatik olarak OpenRouter yedek hattina devreder", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-fail");
    vi.stubEnv("OPENROUTER_API_KEY", "test-or-backup");

    const istem = googleFaturaUrunKartiIstemi();
    expect(istem).toContain("Kural 1");
    expect(istem).toContain("Kural 2");
    expect(istem).toContain("Kural 3");

    const totYanit = await googleFaturaInteractionDurumOku(
      "int_tot_null",
      vi.fn(async () =>
        jsonResponse({
          id: "int_tot_null",
          status: "completed",
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    subtotal_amount: null,
                    vat_amount: null,
                    total_amount: 1200,
                    items: [
                      {
                        row_id: "1",
                        title: "Örnek Ürün",
                        brand: "Örnek",
                        model: "M-1",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 1,
                        unit: "adet",
                        unit_price: 1000,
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
          ],
        }),
      ) as unknown as typeof fetch,
    );
    expect(totYanit.durum).toBe("completed");
    if (totYanit.durum === "completed") {
      expect(totYanit.malBedeli).toBeNull();
      expect(totYanit.kdvTutari).toBeNull();
      expect(totYanit.belgeToplami).toBe(1200);
    }

    const jobId = "99999999-9999-4999-8999-999999999999";
    const bgDiscovery: Record<string, unknown> = {
      googleAsama: "uretici_eslestirme",
      googleInteractionId: "",
      googleInteractionStatus: "in_progress",
      belgeMalBedeli: 870,
      belgeKdvTutari: 87,
      belgeToplami: 957,
      belgeSatirlari: [
        {
          row_id: "1",
          raw_product_name: "Tutku Çocuk Termal Tayt",
          brand: "Tutku",
          model: "TEC0135",
          barcode: null,
          variant: "Siyah",
          size: "5-7 Yaş",
          quantity: 10,
          unit: "adet",
          unit_price: 87,
        },
      ],
      kumeIsleri: [
        {
          kumeId: "kume-1",
          interactionId: "int_kume_coktu",
          status: "in_progress",
          beklenenRowIdler: ["1"],
          kartlar: [],
          kullanim: null,
        },
      ],
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const bilgi = await istekOku(input, init);
        if (bilgi.method === "DELETE") return jsonResponse({});
        if (new URL(bilgi.url).pathname.endsWith("/int_kume_coktu")) {
          return jsonResponse({ id: "int_kume_coktu", status: "failed" });
        }
        return jsonResponse({ error: { message: "Gemini paused" } }, 429);
      }),
    );

    const advanceRpcSpy = vi.fn(async (fnName: string) => {
      if (fnName === "advance_invoice_provider_job") {
        return { data: { success: true }, error: null };
      }
      return { data: { success: true, id: "or-auto-backup-99" }, error: null };
    });

    const bgAdmin = {
      from: (tablo: string) => {
        if (tablo === "invoice_provider_runs") {
          return {
            upsert: async () => ({ data: null, error: null }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: jobId,
                    status: "inceleme",
                    ingest_complete: false,
                    document_fingerprint: "c".repeat(64),
                    discovery_state: { ...bgDiscovery },
                  },
                  error: null,
                }),
              }),
            }),
          }),
          update: (payload: Record<string, unknown>) => {
            if (payload.discovery_state && typeof payload.discovery_state === "object") {
              Object.assign(bgDiscovery, payload.discovery_state);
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
        };
      },
      rpc: advanceRpcSpy,
    } as unknown as SupabaseClient;

    const devirSonuc = await arkaPlanFaturaSonucunuAl(bgAdmin, "store-bg", "esnaf", jobId);
    expect(devirSonuc).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      asama: "kartlaniyor",
    });
    expect(advanceRpcSpy).toHaveBeenCalledWith(
      "advance_invoice_provider_job",
      expect.objectContaining({
        p_store_id: "store-bg",
        p_job_id: jobId,
        p_api_key: "test-or-backup",
      }),
    );
    expect(bgDiscovery.googleAsama).toBe("openrouter_yedek");

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const startAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
          }),
        }),
      }),
      rpc: advanceRpcSpy,
    } as unknown as SupabaseClient;

    const yedekId = await faturayiArkaPlanaGonder(
      startAdmin,
      "store-backup",
      "d".repeat(64),
      ["data:image/png;base64,iVBORw0KGgo="],
    );
    warnSpy.mockRestore();
    expect(yedekId).toBe("or-auto-backup-99");
  });
});

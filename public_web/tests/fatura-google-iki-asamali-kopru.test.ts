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

describe("Saf Tek Adımlı @google/genai Fatura Köprüsü ve 3 Kural Kilidi", () => {
  it("fatura görselini bölmeksizin tek Interaction çağrısıyla okur, Google kanıtlı ürün sayfalarını yazar, kanıtsız veya ana sayfa URL'lerini boş bırakır ve tutarları kaydeder", async () => {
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

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const bilgi = await istekOku(input, init);
      if (bilgi.method === "POST") {
        postGovdeleri.push(JSON.parse(bilgi.bodyText || "{}") as Record<string, unknown>);
        return jsonResponse({ id: "int_pure_1", status: "in_progress" });
      }
      if (bilgi.method === "DELETE") {
        deleteUrlleri.push(bilgi.url);
        return jsonResponse({});
      }
      return jsonResponse({
        id: "int_pure_1",
        model: "gemini-4-hydrogen",
        status: "completed",
        usage: {
          total_input_tokens: 1500,
          total_output_tokens: 450,
          total_tokens: 1950,
        },
        steps: [
          {
            type: "url_context_result",
            result: [
              { url: "https://www.gulerbebe.com/urun/gb-1042", status: "success" },
              { url: "https://sehermensucat.myikas.com/urun/sm-500", status: "success" },
              { url: "https://www.yerelmarka.com.tr/", status: "success" },
            ],
          },
          {
            type: "model_output",
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  subtotal_amount: 2340,
                  vat_amount: 234,
                  total_amount: 2574,
                  items: [
                    {
                      row_id: "1",
                      title: "Güler Bebe Yenidoğan Hastane Çıkışı Seti",
                      brand: "Güler Bebe",
                      model: "GB-1042",
                      barcode: "8691234567890",
                      variant: "Ekru",
                      size: "0-3 Ay",
                      quantity: 5,
                      unit: "adet",
                      unit_price: 240,
                      category: "Bebek Giyim",
                      short_description: "Pamuklu bebek seti",
                      official_domain: "gulerbebe.com",
                      official_product_url: "https://www.gulerbebe.com/urun/gb-1042",
                      selected_image_url: "https://cdn.ozel-uretici-medya.com/gb-1042.webp",
                      image_urls: ["https://cdn.ozel-uretici-medya.com/gb-1042.webp"],
                    },
                    {
                      row_id: "2",
                      title: "Seher Yıldızı Erkek Penye Boxer",
                      brand: "Seher Mensucat",
                      model: "1000560123",
                      barcode: null,
                      variant: "Siyah",
                      size: "L",
                      quantity: 12,
                      unit: "paket",
                      unit_price: 95,
                      category: "İç Giyim",
                      short_description: "Penye erkek boxer",
                      official_domain: "sehermensucat.myikas.com",
                      official_product_url: "https://sehermensucat.myikas.com/urun/sm-500",
                      selected_image_url: null,
                      image_urls: [],
                    },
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
                      unit_price: 50,
                      category: "Patik",
                      short_description: "Örgü patik",
                      official_domain: "yerelmarka.com.tr",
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
          return { eq: () => ({ eq: async () => ({ data: null, error: null }) }) };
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
    expect(postGovdeleri[0]?.tools).toEqual([{ type: "google_search" }, { type: "url_context" }]);
    expect((postGovdeleri[0]?.input as Array<Record<string, unknown>>)[1]).toMatchObject({
      type: "image",
      mime_type: "image/jpeg",
    });

    await arkaPlanFaturaSonucunuAl(admin, "store-pure", "esnaf", jobId);

    expect(rpcSpy).not.toHaveBeenCalled();
    expect(mockIslemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mockIslemKaydet.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(kaydedilen.tedarikciSite).toBe("");
    expect(kaydedilen.malBedeli).toBe(2340);
    expect(kaydedilen.kdvTutari).toBe(234);
    expect(kaydedilen.odenecekToplam).toBe(2574);
    expect(kaydedilen.belgeToplami).toBe(2574);

    const satirlar = kaydedilen.satirlar as Array<Record<string, unknown>>;
    expect(satirlar).toHaveLength(3);
    expect(satirlar[0]).toMatchObject({
      siteSayfa: "https://www.gulerbebe.com/urun/gb-1042",
      siteGorseller: ["https://cdn.ozel-uretici-medya.com/gb-1042.webp"],
      sonuc: "kanitli",
    });
    expect(satirlar[1]).toMatchObject({
      model: "1000560123",
      siteSayfa: "https://sehermensucat.myikas.com/urun/sm-500",
      siteGorseller: [],
      sonuc: "kanitli",
    });
    expect(satirlar[2]).toMatchObject({
      model: "YM-01",
      siteSayfa: "",
      siteGorseller: [],
      sonuc: "eksik",
    });

    expect(guncellenenIsKolonlari[0]).toMatchObject({
      goods_total: 2340,
      vat_total: 234,
      document_total: 2574,
      payable_total: 2574,
      supplier_site: "",
    });
    expect(deleteUrlleri).toEqual([
      "https://generativelanguage.googleapis.com/v1beta/interactions/int_pure_1",
    ]);
    await vi.waitFor(() => {
      expect(mockKaynakGorselleriniHazirla).toHaveBeenCalledTimes(1);
    });
  });

  it("subtotal_amount null ve vat_amount null iken KDV dahil total_amount ara toplama kopyalanmaz ve Google baslatma coktugunde OpenRouter otomatik yedek devreye girer", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-fail");
    vi.stubEnv("OPENROUTER_API_KEY", "test-or-backup");

    const istem = googleFaturaUrunKartiIstemi();
    expect(istem).toContain("Kural 1");
    expect(istem).toContain("Kural 2");
    expect(istem).toContain("Kural 3");
    expect(istem).not.toContain("https://<official_domain>");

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

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: { message: "Gemini paused" } }, 429)),
    );
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const rpcSpy = vi.fn(async () => ({
      data: { success: true, id: "or-auto-backup-99" },
      error: null,
    }));
    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
          }),
        }),
      }),
      rpc: rpcSpy,
    } as unknown as SupabaseClient;

    const yedekId = await faturayiArkaPlanaGonder(
      admin,
      "store-backup",
      "d".repeat(64),
      ["data:image/png;base64,iVBORw0KGgo="],
    );
    warnSpy.mockRestore();
    expect(yedekId).toBe("or-auto-backup-99");
    expect(rpcSpy).toHaveBeenCalledWith(
      "enqueue_invoice_provider_job",
      expect.objectContaining({
        p_store_id: "store-backup",
        p_api_key: "test-or-backup",
      }),
    );
  });
});

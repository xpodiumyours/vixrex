import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ISLEM_ID = "88888888-4444-4888-8888-111111111111";

const mocks = vi.hoisted(() => ({
  afterGorevleri: [] as Array<() => Promise<void> | void>,
  islemKaydet: vi.fn(),
  taslakHazirla: vi.fn(),
  kiraAl: vi.fn(),
  kiraBirak: vi.fn(),
  arkaPlanGerekliMi: vi.fn(),
  sahipYetkisi: vi.fn(),
  admin: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("next/server")>();
  return {
    ...gercek,
    after: vi.fn((cb: () => Promise<void> | void) => {
      mocks.afterGorevleri.push(cb);
    }),
  };
});

vi.mock("@/lib/faturaIslemKaydi", () => ({
  islemKaydet: mocks.islemKaydet,
}));

vi.mock("@/lib/faturaYetki", () => ({
  sahipYetkisi: mocks.sahipYetkisi,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mocks.admin,
}));

vi.mock("@/lib/faturaOtomatikTaslakKaydi", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/faturaOtomatikTaslakKaydi")>();
  return {
    ...gercek,
    faturaArkaPlanTaslakGerekliMi: mocks.arkaPlanGerekliMi,
    faturaArkaPlanTaslakKirasiAl: mocks.kiraAl,
    faturaArkaPlanTaslakKirasiniBirak: mocks.kiraBirak,
    faturaTaslakYanitiniHazirla: mocks.taslakHazirla,
  };
});

import { arkaPlanFaturaSonucunuAl } from "@/lib/faturaArkaPlanIslemi";
import { GET } from "@/app/api/fatura-islem/route";
import { FaturaCanliAkisPaneli } from "@/components/owner/FaturaCanliAkisPaneli";

function elliSatirliTabloAdmin(hazirAdet: number) {
  let islemTamamlandi = hazirAdet > 0;
  const satirlar = Array.from({ length: 50 }, (_, idx) => ({
    id: `satir-${idx + 1}`,
    line_index: idx,
    raw_line: `Test Urun ${idx + 1}`,
    model: `MDL-${String(idx + 1).padStart(2, "0")}`,
    product_name: `Test Urun ${idx + 1}`,
    barcode: "",
    variant_name: "",
    size_text: "",
    brand: "TestMarka",
    qty: 5,
    qty_unit: "adet",
    unit_price: 100,
    line_total: 500,
    confidence: 1,
    outcome: "kanitli",
    catalog_snapshot: {},
    owner_state: null,
    product_id: idx < hazirAdet ? `urun-${idx + 1}` : null,
  }));

  return {
    rpc: vi.fn(async (ad: string) => {
      if (ad === "consume_assistant_request") {
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      }
      return { data: null, error: null };
    }),
    from: (tablo: string) => {
      const z: Record<string, unknown> = {};
      z.select = () => z;
      z.eq = () => z;
      z.in = () => z;
      z.order = () => z;
      z.is = () => z;
      z.update = () => {
        islemTamamlandi = true;
        return z;
      };
      z.maybeSingle = async () => {
        if (tablo === "invoice_jobs") {
          if (!islemTamamlandi) {
            return {
              data: {
                id: ISLEM_ID,
                document_fingerprint: "fp-50",
                ingest_complete: false,
                discovery_state: {
                  googleInteractionId: "int_50_satir",
                  googleInteractionStatus: "in_progress",
                },
              },
              error: null,
            };
          }
          return {
            data: {
              id: ISLEM_ID,
              status: "eslestirme",
              supplier_name: "",
              supplier_tax_id: "",
              supplier_address: "",
              supplier_site: "",
              supplier_trace: null,
              document_adet: 250,
              document_total: 25000,
              document_warning: "",
              document_type: "fatura",
              document_no: "",
              document_date: null,
              goods_total: 25000,
              vat_total: 2500,
              discount_total: null,
              payable_total: 27500,
              same_purchase_of: null,
            },
            error: null,
          };
        }
        return { data: null, error: null };
      };
      z.then = (basari: never, alici: never) => {
        if (tablo === "invoice_job_lines") {
          return Promise.resolve({
            data: islemTamamlandi ? satirlar : [],
            error: null,
          }).then(basari, alici);
        }
        if (tablo === "products") {
          const urunler = satirlar
            .filter((s) => Boolean(s.product_id))
            .map((s) => ({
              id: s.product_id,
              is_visible: false,
              fatura_kanit: {},
              image_urls: ["https://cdn.vixrex.com/_shared/products/fatura/test.webp"],
            }));
          return Promise.resolve({ data: urunler, error: null }).then(basari, alici);
        }
        return Promise.resolve({ data: null, error: null }).then(basari, alici);
      };
      return z;
    },
  } as unknown as SupabaseClient;
}

describe("Tek geçişli @google/genai faturada sıfır donma canlı akış ve 50/50 kart sayacı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.afterGorevleri.length = 0;
    mocks.sahipYetkisi.mockResolvedValue({ tamam: true, storeId: "store-1" });
    mocks.islemKaydet.mockResolvedValue(ISLEM_ID);
    mocks.arkaPlanGerekliMi.mockResolvedValue(true);
    mocks.kiraAl.mockResolvedValue({ alindi: true, token: "kira-1" });
    mocks.kiraBirak.mockResolvedValue(undefined);
    mocks.taslakHazirla.mockResolvedValue({ tamam: true });
  });

  it("Aşama 1 in_progress sırasında Google steps ilerlemesini sızıntısız canlı adımlara dönüştürür", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: "int_50_satir",
            status: "in_progress",
            model: "gemini-4-hydrogen",
            steps: [
              { type: "thought", id: "th_1" },
              {
                type: "google_search_call",
                id: "gs_1",
                arguments: { queries: ["Schafer SCH-LONA55", "Emsan EMS-WED16", "Arzum OK0047"] },
              },
              {
                type: "url_context_call",
                id: "uc_1",
                arguments: {
                  urls: [
                    "https://www.schafer.com.tr/lona-55",
                    "https://www.emsan.com.tr/wedding-16",
                    "https://www.arzum.com.tr/okka-barista",
                  ],
                },
              },
              {
                type: "url_context_result",
                call_id: "uc_1",
                result: [
                  { url: "https://www.schafer.com.tr/lona-55", status: "success" },
                  { url: "https://www.emsan.com.tr/wedding-16", status: "success" },
                ],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const yanit = (await arkaPlanFaturaSonucunuAl(
      elliSatirliTabloAdmin(0),
      "store-1",
      "aymira-giyim",
      ISLEM_ID,
    )) as {
      hazirlaniyor?: boolean;
      asama?: string;
      canliIzleme?: {
        dusunmeAdimiSayisi: number;
        aramaSorguSayisi: number;
        incelenenSayfaSayisi: number;
      };
    };

    expect(yanit.hazirlaniyor).toBe(true);
    expect(yanit.asama).toBe("okunuyor");
    expect(yanit.canliIzleme).toEqual({
      dusunmeAdimiSayisi: 1,
      aramaSorguSayisi: 3,
      incelenenSayfaSayisi: 3,
    });

    const okumaPanelHtml = renderToStaticMarkup(
      createElement(FaturaCanliAkisPaneli, {
        asama: "okunuyor",
        okunanSatirlar: [],
        canliIzleme: yanit.canliIzleme,
      }),
    );
    expect(okumaPanelHtml).toContain("Katalog görselleri taranıyor");
    expect(okumaPanelHtml).toContain("3 katalog sayfası incelendi");
    expect(okumaPanelHtml).toContain("3 sayfa incelendi");
    expect(okumaPanelHtml).not.toContain("fatura-faz-serit");
    expect(okumaPanelHtml).not.toContain("gemini");
    expect(okumaPanelHtml).not.toContain("schafer.com.tr");
  });

  it("Google okuma biter bitmez senkron bekletmeden 50/50 satırı alış fiyatlarıyla döner ve arka plan ilerledikçe %40 (20/50) canlı sayacı üretir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const elliKalem = Array.from({ length: 50 }, (_, idx) => ({
      row_id: String(idx + 1),
      title: `Test Urun ${idx + 1}`,
      brand: "TestMarka",
      model: `MDL-${String(idx + 1).padStart(2, "0")}`,
      barcode: null,
      variant: null,
      size: null,
      quantity: 5,
      unit: "adet",
      unit_price: 100,
      category: "Ev",
      short_description: "Resmî katalog açıklaması",
      official_domain: "testmarka.com.tr",
      official_product_url: `https://www.testmarka.com.tr/urun-${idx + 1}`,
      selected_image_url: `https://www.testmarka.com.tr/img-${idx + 1}.jpg`,
      image_urls: [`https://www.testmarka.com.tr/img-${idx + 1}.jpg`],
    }));

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (input instanceof Request ? input.method : init?.method) ?? "GET";
        if (method === "DELETE") return new Response("", { status: 200 });
        return new Response(
          JSON.stringify({
            id: "int_50_satir",
            status: "completed",
            model: "gemini-4-hydrogen",
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  subtotal_amount: 25000,
                  vat_amount: 2500,
                  total_amount: 27500,
                  items: elliKalem,
                }),
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    const ilkAdmin = elliSatirliTabloAdmin(0);
    const ilkYanit = (await arkaPlanFaturaSonucunuAl(
      ilkAdmin,
      "store-1",
      "aymira-giyim",
      ISLEM_ID,
    )) as {
      hazirlaniyor?: boolean;
      asama?: string;
      hazirKartSayisi?: number;
      toplamKartSayisi?: number;
      okunanSatirlar?: Array<{ ad: string; birimFiyat: number | null; gorselHazir?: boolean }>;
    };

    // 1) İstek bloklanmadı; taslak/R2 hazırlığı after() arka planına devredildi ve alış fiyatı korundu
    expect(ilkYanit.hazirlaniyor).toBe(true);
    expect(ilkYanit.asama).toBe("kartlaniyor");
    expect(ilkYanit.hazirKartSayisi).toBe(0);
    expect(ilkYanit.toplamKartSayisi).toBe(50);
    expect(ilkYanit.okunanSatirlar).toHaveLength(50);
    expect(ilkYanit.okunanSatirlar?.[0]?.birimFiyat).toBe(100);
    expect(ilkYanit.okunanSatirlar?.every((s) => s.gorselHazir !== true)).toBe(true);
    expect(mocks.taslakHazirla).not.toHaveBeenCalled();
    expect(mocks.afterGorevleri).toHaveLength(1);

    // 2) Arka plan işçisi 20/50 kartı tamamladığında yoklama gerçek %40 ilerlemeyi ve 20 hazır rozetini döner
    mocks.kiraAl.mockResolvedValueOnce({ alindi: false, token: "" });
    mocks.admin.mockReturnValueOnce(elliSatirliTabloAdmin(20));

    const araCevap = await GET(
      new NextRequest(
        `http://localhost/api/fatura-islem?slug=aymira-giyim&islemKimligi=${ISLEM_ID}`,
      ),
    );
    expect(araCevap.status).toBe(202);
    const araGovde = (await araCevap.json()) as {
      asama: string;
      hazirKartSayisi: number;
      toplamKartSayisi: number;
      okunanSatirlar: Array<{
        ad: string;
        model: string;
        adet: number | null;
        birim: string;
        birimFiyat: number | null;
        barkod: string;
        gorselHazir?: boolean;
      }>;
    };
    expect(araGovde.asama).toBe("kartlaniyor");
    expect(araGovde.hazirKartSayisi).toBe(20);
    expect(araGovde.toplamKartSayisi).toBe(50);
    expect(araGovde.okunanSatirlar).toHaveLength(50);
    expect(araGovde.okunanSatirlar[0].birimFiyat).toBe(100);
    expect(araGovde.okunanSatirlar.filter((s) => s.gorselHazir === true)).toHaveLength(20);

    const panelHtml = renderToStaticMarkup(
      createElement(FaturaCanliAkisPaneli, {
        asama: "kartlaniyor",
        okunanSatirlar: araGovde.okunanSatirlar,
        hazirKartSayisi: araGovde.hazirKartSayisi,
        toplamKartSayisi: araGovde.toplamKartSayisi,
      }),
    );
    expect(panelHtml).toContain("%40 · 20 / 50 kart hazır");
  });

  it("Aşama 1 in_progress sırasında iç içe steps[].content bloklarını ve kısmi akış satırlarını tek birleşik sahne kartında döner", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: "int_ic_ice_akis",
            status: "in_progress",
            model: "gemini-4-hydrogen",
            steps: [
              {
                type: "model_output",
                content: [
                  { type: "thought", text: "Satirlar okunuyor" },
                  {
                    type: "google_search_call",
                    arguments: { queries: ["LAV LV-BDG386", "LAV LV-MIS597"] },
                  },
                ],
              },
              {
                type: "tool_execution",
                content: [
                  {
                    type: "url_context_result",
                    result: [{ url: "https://www.lav.com.tr/products/bodega-cam-saklama-kabi" }],
                  },
                ],
              },
              {
                type: "model_output",
                content: [
                  {
                    type: "text",
                    text: '{"subtotal_amount":null,"items":[{"row_id":"1","title":"LAV Bodega Cam Saklama Kabı 340 cc","brand":"LAV","model":"LV-BDG386","barcode":"8692952063861","variant":"Şeffaf","size":"340 cc","quantity":12,"unit":"Adet","unit_price":42.5,"category":"Mutfak","short_description":"Cam saklama kabı","official_domain":"lav.com.tr","official_product_url":"https://www.lav.com.tr/products/bodega-cam-saklama-kabi","selected_image_url":"https://cdn.vixrex.com/test/lav-bdg386.webp","image_urls":["https://cdn.vixrex.com/test/lav-bdg386.webp"]},{"row_id":"2","title":"yarim_satir',
                  },
                ],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const yanit = (await arkaPlanFaturaSonucunuAl(
      elliSatirliTabloAdmin(0),
      "store-1",
      "aymira-giyim",
      ISLEM_ID,
    )) as {
      hazirlaniyor?: boolean;
      asama?: string;
      okunanSatirlar?: import('@/lib/faturaOtomatikBekleme').FaturaBeklemeSatir[];
      canliIzleme?: {
        dusunmeAdimiSayisi: number;
        aramaSorguSayisi: number;
        incelenenSayfaSayisi: number;
      };
    };

    expect(yanit.hazirlaniyor).toBe(true);
    expect(yanit.canliIzleme).toEqual({
      dusunmeAdimiSayisi: 1,
      aramaSorguSayisi: 2,
      incelenenSayfaSayisi: 1,
    });
    expect(yanit.okunanSatirlar).toHaveLength(1);
    expect(yanit.okunanSatirlar?.[0]?.ad).toBe("LAV Bodega Cam Saklama Kabı 340 cc");
    expect(yanit.okunanSatirlar?.[0]?.birimFiyat).toBe(42.5);

    const panelHtml = renderToStaticMarkup(
      createElement(FaturaCanliAkisPaneli, {
        asama: "okunuyor",
        okunanSatirlar: yanit.okunanSatirlar ?? [],
        canliIzleme: yanit.canliIzleme,
      }),
    );
    expect(panelHtml).toContain("fatura-vitrin-tezgah");
    expect(panelHtml).not.toContain("fatura-akan-liste");
    expect(panelHtml).toContain("4. adım");
  });
});

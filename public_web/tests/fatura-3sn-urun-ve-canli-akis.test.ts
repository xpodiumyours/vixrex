import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ISLEM_ID = "99999999-5555-4999-8999-222222222222";

const mocks = vi.hoisted(() => ({
  afterGorevleri: [] as Array<() => Promise<void> | void>,
  islemKaydet: vi.fn(),
  taslakHazirla: vi.fn(),
  kiraAl: vi.fn(),
  kiraBirak: vi.fn(),
  arkaPlanGerekliMi: vi.fn(),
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

import {
  MAKS_FATURA_DEVAM_TUR_SAYISI,
  arkaPlanFaturaSonucunuAl,
  faturayiArkaPlanaGonder,
} from "@/lib/faturaArkaPlanIslemi";
import { googleFaturaCanliAkisBaslat, type GoogleFaturaCanliIzleme } from "@/lib/faturaPriz";
import { FaturaCanliAkisPaneli } from "@/components/owner/FaturaCanliAkisPaneli";
import type { FaturaBeklemeSatir, FaturaCanliIzleme } from "@/lib/faturaOtomatikBekleme";

function sseYaniti(olaylar: readonly Record<string, unknown>[]): Response {
  const metin = [
    ...olaylar.map((o) => `data: ${JSON.stringify(o)}\n`),
    "data: [DONE]\n\n",
  ].join("\n");
  return new Response(metin, {
    status: 200,
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  });
}

function bellekliInvoiceJobsAdmin() {
  let kayit: {
    id: string;
    store_id: string;
    document_fingerprint: string;
    status: string;
    ingest_complete: boolean;
    discovery_state: Record<string, unknown>;
  } | null = null;

  const admin = {
    rpc: vi.fn(async () => ({ data: null, error: null })),
    kaydiOku: () => kayit,
    from: (tablo: string) => {
      if (tablo === "invoice_jobs") {
        let bekleyenGuncelleme: Record<string, unknown> | null = null;
        const zincir: Record<string, unknown> = {};
        zincir.select = () => zincir;
        zincir.eq = () => zincir;
        zincir.in = () => zincir;
        zincir.is = () => zincir;
        zincir.order = () => zincir;
        zincir.insert = (veri: Record<string, unknown>) => {
          kayit = {
            id: ISLEM_ID,
            store_id: String(veri.store_id ?? "store-1"),
            document_fingerprint: String(veri.document_fingerprint ?? "fp-1"),
            status: String(veri.status ?? "inceleme"),
            ingest_complete: false,
            discovery_state:
              veri.discovery_state && typeof veri.discovery_state === "object"
                ? { ...(veri.discovery_state as Record<string, unknown>) }
                : {},
          };
          return {
            select: () => ({
              single: async () => ({ data: { id: ISLEM_ID }, error: null }),
            }),
          };
        };
        zincir.update = (veri: Record<string, unknown>) => {
          bekleyenGuncelleme = veri;
          if (kayit && veri.discovery_state && typeof veri.discovery_state === "object") {
            kayit = {
              ...kayit,
              status: typeof veri.status === "string" ? veri.status : kayit.status,
              discovery_state: { ...(veri.discovery_state as Record<string, unknown>) },
            };
          }
          return zincir;
        };
        zincir.maybeSingle = async () => {
          if (bekleyenGuncelleme) {
            bekleyenGuncelleme = null;
            return { data: kayit ? { id: kayit.id } : null, error: null };
          }
          return { data: kayit, error: null };
        };
        zincir.then = (basari: never, hata: never) =>
          Promise.resolve({ data: kayit, error: null }).then(basari, hata);
        return zincir;
      }

      const bos: Record<string, unknown> = {};
      bos.select = () => bos;
      bos.eq = () => bos;
      bos.in = () => bos;
      bos.is = () => bos;
      bos.order = () => Promise.resolve({ data: [], error: null });
      bos.maybeSingle = async () => ({ data: null, error: null });
      bos.then = (basari: never, hata: never) =>
        Promise.resolve({ data: [], error: null }).then(basari, hata);
      return bos;
    },
  };

  return admin as unknown as SupabaseClient & {
    kaydiOku: () => typeof kayit;
  };
}

describe("Fatura 3. saniye gerçek ürün listesi ve resmi SSE canlı adım akışı kalıcı sözleşmesi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.afterGorevleri.length = 0;
    mocks.islemKaydet.mockResolvedValue(ISLEM_ID);
    mocks.arkaPlanGerekliMi.mockResolvedValue(false);
    mocks.kiraAl.mockResolvedValue({ alindi: false });
    mocks.kiraBirak.mockResolvedValue(undefined);
    mocks.taslakHazirla.mockResolvedValue({ tamam: true });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("düz GET in_progress yanıtında steps boş gelse bile 3. saniye gerçek ürün listesini ve SSE canlı adımlarını eksiksiz birleştirir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-canli-akis-key");
    const admin = bellekliInvoiceJobsAdmin();
    const gonderilenModeller: Array<{ model: unknown; stream: unknown; tools: unknown }> = [];

    const ilkUrunJson = JSON.stringify({
      row_id: "1",
      title: "Tutku 0101 Erkek Ribana Atlet",
      brand: "Tutku",
      model: "0101",
      barcode: null,
      variant: "Beyaz",
      size: "M",
      quantity: 12,
      unit: "Adet",
      unit_price: 48.5,
      category: "İç Giyim",
      short_description: "Pamuklu ribana atlet",
      official_domain: "tutku.com.tr",
      official_product_url: "https://www.tutku.com.tr/0101-erkek-ribana-atlet",
      selected_image_url: "https://www.tutku.com.tr/images/0101-1.jpg",
      image_urls: ["https://www.tutku.com.tr/images/0101-1.jpg"],
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = (input instanceof Request ? input.method : init?.method) ?? "GET";

        if (method === "POST" && url.endsWith("/interactions")) {
          const govde =
            input instanceof Request
              ? ((await input.clone().json()) as Record<string, unknown>)
              : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          gonderilenModeller.push({
            model: govde.model,
            stream: govde.stream,
            tools: govde.tools,
          });

          if (govde.stream === true) {
            return sseYaniti([
              {
                event_id: "evt_1",
                event_type: "interaction.created",
                interaction: {
                  id: "int_canli_sse_1",
                  status: "in_progress",
                  model: "gemini-4-hydrogen",
                },
              },
              {
                event_id: "evt_2",
                event_type: "step.start",
                index: 0,
                step: { type: "thought" },
              },
              {
                event_id: "evt_3",
                event_type: "step.delta",
                index: 1,
                delta: {
                  type: "google_search_call",
                  arguments: {
                    queries: [
                      'site:tutku.com.tr ("0101")',
                      'site:alize.gen.tr ("PUFFY")',
                      'site:seher.com.tr ("0052")',
                    ],
                  },
                },
              },
              {
                event_id: "evt_4",
                event_type: "step.delta",
                index: 2,
                delta: {
                  type: "url_context_call",
                  arguments: {
                    urls: [
                      "https://www.tutku.com.tr/0101-erkek-ribana-atlet",
                      "https://alize.gen.tr/urun/alize-puffy",
                    ],
                  },
                },
              },
              {
                event_id: "evt_5",
                event_type: "step.delta",
                index: 3,
                delta: {
                  type: "text",
                  text: `{"subtotal_amount":null,"items":[${ilkUrunJson},{"row_id":"2","title":"yarim`,
                },
              },
            ]);
          }

          return new Response(
            JSON.stringify({
              id: "int_hizli_onizleme_1",
              status: "completed",
              model: "gemini-3.5-flash-lite",
              outputs: [
                {
                  type: "text",
                  text: JSON.stringify({
                    items: [
                      {
                        row_id: "1",
                        title: "Tutku Erkek Atlet VKN: 1234567890 %15 iskonto",
                        brand: "Tutku",
                        model: "0101",
                        variant: "Beyaz",
                        size: "M",
                        quantity: 12,
                        unit: "Adet",
                        unit_price: 48.5,
                      },
                      {
                        row_id: "2",
                        title: "Alize Puffy El Örgü İpliği TR330006100519786457841326",
                        brand: "Alize",
                        model: "PUFFY-310",
                        variant: "Krem",
                        size: "100 gr",
                        quantity: 20,
                        unit: "Yumak",
                        unit_price: 62,
                      },
                      {
                        row_id: "3",
                        title: "Seher Yıldızı Bayan İp Askılı Atlet 60 gün vade",
                        brand: "Seher Yıldızı",
                        model: "0052",
                        variant: "Siyah",
                        size: "L",
                        quantity: 18,
                        unit: "Adet",
                        unit_price: 39.9,
                      },
                    ],
                  }),
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        return new Response(
          JSON.stringify({
            id: "int_canli_sse_1",
            status: "in_progress",
            model: "gemini-4-hydrogen",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    const olusanIslemId = await faturayiArkaPlanaGonder(
      admin,
      "store-1",
      "fp-canli-1",
      "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    );
    expect(olusanIslemId).toBe(ISLEM_ID);
    expect(mocks.afterGorevleri).toHaveLength(1);

    for (const gorev of [...mocks.afterGorevleri]) {
      await gorev();
    }

    expect(gonderilenModeller).toHaveLength(2);
    expect(gonderilenModeller[0]).toMatchObject({
      model: "gemini-4-hydrogen",
      stream: true,
    });
    expect(Array.isArray(gonderilenModeller[0]?.tools)).toBe(true);
    expect(gonderilenModeller[1]).toEqual({
      model: "gemini-3.5-flash-lite",
      stream: undefined,
      tools: undefined,
    });

    const yanit = (await arkaPlanFaturaSonucunuAl(
      admin,
      "store-1",
      "ornek-magaza",
      ISLEM_ID,
    )) as {
      hazirlaniyor?: boolean;
      asama?: string;
      toplamKartSayisi?: number;
      okunanSatirlar?: FaturaBeklemeSatir[];
      canliIzleme?: FaturaCanliIzleme;
    };

    expect(yanit.hazirlaniyor).toBe(true);
    expect(yanit.asama).toBe("okunuyor");
    expect(yanit.toplamKartSayisi).toBe(3);
    expect(yanit.canliIzleme).toEqual({
      dusunmeAdimiSayisi: 1,
      aramaSorguSayisi: 3,
      incelenenSayfaSayisi: 2,
    });
    expect(yanit.okunanSatirlar).toHaveLength(3);
    expect(yanit.okunanSatirlar?.[0]).toMatchObject({
      ad: "Tutku 0101 Erkek Ribana Atlet",
      marka: "Tutku",
      adet: 12,
      birimFiyat: 48.5,
      gorselHazir: true,
    });
    expect(yanit.okunanSatirlar?.[1]).toMatchObject({
      ad: "Alize Puffy El Örgü İpliği",
      marka: "Alize",
      varyant: "100 gr · Krem",
      adet: 20,
      birimFiyat: 62,
    });
    expect(yanit.okunanSatirlar?.[1]?.ad).not.toContain("TR33");
    expect(yanit.okunanSatirlar?.[2]?.ad).not.toContain("vade");
    expect(yanit.okunanSatirlar?.[2]?.birimFiyat).toBe(39.9);

    const panelHtml = renderToStaticMarkup(
      createElement(FaturaCanliAkisPaneli, {
        asama: "okunuyor",
        okunanSatirlar: yanit.okunanSatirlar ?? [],
        toplamKartSayisi: yanit.toplamKartSayisi,
        canliIzleme: yanit.canliIzleme,
      }),
    );
    expect(panelHtml).toContain("Aşama 1 / 2 · 3 ürün okundu");
    expect(panelHtml).toContain("Katalog görselleri taranıyor");
    expect(panelHtml).toContain("6. adım");
  });

  it("SSE bağlantısı koptuğunda last_event_id ile resmi GET stream kanalından kaldığı yerden devam eder", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-resume-key");
    const cagrilar: string[] = [];

    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      const method = (input instanceof Request ? input.method : init?.method) ?? "GET";
      cagrilar.push(`${method} ${url}`);

      if (method === "POST") {
        return sseYaniti([
          {
            event_id: "evt_kopma_1",
            event_type: "interaction.created",
            interaction: { id: "int_resume_1", status: "in_progress" },
          },
          {
            event_id: "evt_kopma_2",
            event_type: "step.start",
            index: 0,
            step: { type: "thought" },
          },
        ]);
      }

      return sseYaniti([
        {
          event_id: "evt_kopma_3",
          event_type: "step.delta",
          index: 1,
          delta: {
            type: "url_context_call",
            arguments: { urls: ["https://alize.gen.tr/urun/puffy"] },
          },
        },
        {
          event_id: "evt_kopma_4",
          event_type: "interaction.completed",
          interaction: { id: "int_resume_1", status: "completed" },
        },
      ]);
    }) as unknown as typeof fetch;

    const baslangic = await googleFaturaCanliAkisBaslat(
      "data:image/png;base64,iVBORw0KGgo=",
      { fetcher },
    );
    expect(baslangic.interactionId).toBe("int_resume_1");

    const anliklar: GoogleFaturaCanliIzleme[] = [];
    await baslangic.izle((anlik) => {
      anliklar.push(anlik.izleme);
    });

    expect(cagrilar.some((c) => c.includes("stream=true") && c.includes("last_event_id=evt_kopma_2"))).toBe(
      true,
    );
    expect(anliklar.at(-1)).toEqual({
      dusunmeAdimiSayisi: 1,
      aramaSorguSayisi: 0,
      incelenenSayfaSayisi: 1,
    });
  });

  it("hızlı önizleme hata verse bile ana fatura okuması hiç etkilenmeden tamamlanır ve geçici izleme alanlarını temizler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-izolasyon-key");
    const admin = bellekliInvoiceJobsAdmin();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = (input instanceof Request ? input.method : init?.method) ?? "GET";
        if (method === "DELETE") {
          return new Response("", { status: 200 });
        }
        if (method === "POST" && url.endsWith("/interactions")) {
          const govde =
            input instanceof Request
              ? ((await input.clone().json()) as Record<string, unknown>)
              : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          if (govde.stream === true) {
            return sseYaniti([
              {
                event_id: "evt_ana_1",
                event_type: "interaction.created",
                interaction: { id: "int_ana_izole_1", status: "in_progress" },
              },
              {
                event_id: "evt_ana_2",
                event_type: "interaction.completed",
                interaction: { id: "int_ana_izole_1", status: "completed" },
              },
            ]);
          }
          return new Response(JSON.stringify({ error: { message: "Preview invalid request" } }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        return new Response(
          JSON.stringify({
            id: "int_ana_izole_1",
            status: "completed",
            model: "gemini-4-hydrogen",
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  subtotal_amount: 485,
                  vat_amount: 48.5,
                  total_amount: 533.5,
                  items: [
                    {
                      row_id: "1",
                      title: "Tutku 0101 Erkek Ribana Atlet",
                      brand: "Tutku",
                      model: "0101",
                      barcode: null,
                      variant: "Beyaz",
                      size: "M",
                      quantity: 10,
                      unit: "Adet",
                      unit_price: 48.5,
                      category: "İç Giyim",
                      short_description: "Pamuklu atlet",
                      official_domain: "tutku.com.tr",
                      official_product_url: "https://www.tutku.com.tr/0101",
                      selected_image_url: "https://www.tutku.com.tr/0101.jpg",
                      image_urls: ["https://www.tutku.com.tr/0101.jpg"],
                    },
                  ],
                }),
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    await faturayiArkaPlanaGonder(
      admin,
      "store-1",
      "fp-izole-1",
      "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    );
    for (const gorev of [...mocks.afterGorevleri]) {
      await gorev();
    }

    await arkaPlanFaturaSonucunuAl(admin, "store-1", "ornek-magaza", ISLEM_ID);

    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilenSatirlar = mocks.islemKaydet.mock.calls[0]?.[0]?.satirlar as Array<{
      ad: string;
      alisBirimFiyat: number;
    }>;
    expect(kaydedilenSatirlar).toHaveLength(1);
    expect(kaydedilenSatirlar[0]?.ad).toBe("Tutku 0101 Erkek Ribana Atlet");
    expect(kaydedilenSatirlar[0]?.alisBirimFiyat).toBe(48.5);
    const sonDiscovery = admin.kaydiOku()?.discovery_state ?? {};
    expect(sonDiscovery.googleInteractionStatus).toBe("completed");
    expect(sonDiscovery.googleOnizlemeSatirlar).toBeUndefined();
    expect(sonDiscovery.googleCanliIzleme).toBeUndefined();
    expect(sonDiscovery.googleCanliAraKartlar).toBeUndefined();
  });

  it("50 farklı ürünlü faturada SSE devam turlarını after() içinde tarayıcı yoklaması beklemeden zincirler, çözülemeyen 3. satırı tekrar denemeyip 30 ve 49. Renk 111 serilerini kurtarır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-50-urun-zincir-key");
    const admin = bellekliInvoiceJobsAdmin();
    const sseIstekleri: Array<{
      previousInteractionId: unknown;
      stream: unknown;
      thinkingLevel: unknown;
      text: string;
    }> = [];
    const silinenInteractionlar: string[] = [];

    const kartUret = (sira: number, gorselli: boolean) => {
      const seriler = [
        "Cotton Gold",
        "Superlana Klasik",
        "Angora Gold",
        "Lanagold",
        "Baby Best",
      ];
      const ozelBaslik =
        sira === 30
          ? "Alize Puffy El Örgü İpliği"
          : sira === 49
            ? "Alize Velluto El Örgü İpliği"
            : `Alize ${seriler[sira % seriler.length]} Seri ${sira}`;
      const ozelModel = sira === 30 || sira === 49 ? null : `ALZ-${100 + sira}`;
      const ozelVaryant = sira === 30 || sira === 49 ? "Renk 111" : `Renk ${200 + sira}`;
      const url = `https://alize.gen.tr/yumak/urun-${sira}`;
      const img = `https://alize.gen.tr/upload/images/urun-${sira}.jpg`;
      return {
        row_id: String(sira),
        title: ozelBaslik,
        brand: "Alize",
        model: ozelModel,
        barcode: null,
        variant: ozelVaryant,
        size: "100 gr",
        quantity: 5,
        unit: "Yumak",
        unit_price: 45 + sira,
        category: "Tuhafiye",
        short_description: "El örgü ipliği",
        official_domain: gorselli ? "alize.gen.tr" : null,
        official_product_url: gorselli ? url : null,
        selected_image_url: gorselli ? img : null,
        image_urls: gorselli ? [img] : [],
      };
    };

    let turSayaci = 0;
    const tamamlananYanitlar = new Map<
      string,
      { items: Array<ReturnType<typeof kartUret>>; urlSayisi: number; aramaSayisi: number }
    >();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = (input instanceof Request ? input.method : init?.method) ?? "GET";

        if (method === "DELETE") {
          const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
          if (id) silinenInteractionlar.push(id);
          return new Response("", { status: 200 });
        }

        if (method === "POST" && url.endsWith("/interactions")) {
          const govde =
            input instanceof Request
              ? ((await input.clone().json()) as Record<string, unknown>)
              : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);

          if (govde.model === "gemini-3.5-flash-lite") {
            return new Response(
              JSON.stringify({
                id: "int_50_onizleme",
                status: "completed",
                model: "gemini-3.5-flash-lite",
                outputs: [
                  {
                    type: "text",
                    text: JSON.stringify({
                      items: Array.from({ length: 50 }, (_, idx) => ({
                        row_id: String(idx + 1),
                        title: `Alize Ürün ${idx + 1}`,
                        brand: "Alize",
                        model: `ALZ-${101 + idx}`,
                        variant: `Renk ${201 + idx}`,
                        size: "100 gr",
                        quantity: 5,
                        unit: "Yumak",
                        unit_price: 46 + idx,
                      })),
                    }),
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }

          const inputDizisi = Array.isArray(govde.input)
            ? (govde.input as Array<{ text?: string }>)
            : [];
          const girisMetni = String(inputDizisi[0]?.text ?? "");
          const genConfig = (govde.generation_config ?? {}) as Record<string, unknown>;
          sseIstekleri.push({
            previousInteractionId: govde.previous_interaction_id,
            stream: govde.stream,
            thinkingLevel: genConfig.thinking_level,
            text: girisMetni,
          });

          const yeniId = `int_50_tur_${turSayaci}`;
          if (turSayaci === 0) {
            const ilkKartlar = Array.from({ length: 50 }, (_, idx) => {
              const sira = idx + 1;
              const gorselli = sira !== 3 && sira <= 15;
              return kartUret(sira, gorselli);
            });
            tamamlananYanitlar.set(yeniId, {
              items: ilkKartlar,
              urlSayisi: 18,
              aramaSayisi: 4,
            });
          } else {
            const jsonBaslangic = girisMetni.indexOf("[{");
            const gonderilenSatirlar =
              jsonBaslangic >= 0
                ? (JSON.parse(girisMetni.slice(jsonBaslangic)) as Array<{ row_id: string }>)
                : [];
            const donenKartlar = gonderilenSatirlar.map((satir) => {
              const sira = Number(satir.row_id);
              return kartUret(sira, sira !== 3);
            });
            tamamlananYanitlar.set(yeniId, {
              items: donenKartlar,
              urlSayisi: donenKartlar.filter((k) => k.image_urls.length > 0).length,
              aramaSayisi: 2,
            });
          }
          turSayaci += 1;

          return sseYaniti([
            {
              event_id: `${yeniId}_evt_1`,
              event_type: "interaction.created",
              interaction: { id: yeniId, status: "in_progress", model: "gemini-4-hydrogen" },
            },
            {
              event_id: `${yeniId}_evt_2`,
              event_type: "step.start",
              index: 0,
              step: { type: "thought" },
            },
            {
              event_id: `${yeniId}_evt_3`,
              event_type: "step.delta",
              index: 1,
              delta: {
                type: "google_search_call",
                arguments: { queries: ['site:alize.gen.tr ("ALZ")'] },
              },
            },
            {
              event_id: `${yeniId}_evt_4`,
              event_type: "interaction.completed",
              interaction: { id: yeniId, status: "completed", model: "gemini-4-hydrogen" },
            },
          ]);
        }

        const okunanId = url.split("/interactions/")[1]?.split("?")[0] ?? "";
        const kayitliTur = tamamlananYanitlar.get(okunanId);
        const urlAdimlari = Array.from({ length: kayitliTur?.urlSayisi ?? 1 }, (_, i) => ({
          type: "url_context_call",
          arguments: { urls: [`https://alize.gen.tr/yumak/sayfa-${okunanId}-${i}`] },
        }));
        return new Response(
          JSON.stringify({
            id: okunanId,
            status: "completed",
            model: "gemini-4-hydrogen",
            steps: urlAdimlari,
            usage: {
              total_input_tokens: 20_000,
              total_cached_tokens: 12_000,
              total_output_tokens: 4_000,
              total_thought_tokens: 1_500,
              total_tokens: 25_500,
              grounding_tool_count: [
                { type: "google_search", count: kayitliTur?.aramaSayisi ?? 2 },
              ],
            },
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  subtotal_amount: 17_500,
                  vat_amount: 1_750,
                  total_amount: 19_250,
                  items: kayitliTur?.items ?? [],
                }),
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    expect(MAKS_FATURA_DEVAM_TUR_SAYISI).toBe(4);

    await faturayiArkaPlanaGonder(
      admin,
      "store-1",
      "fp-50-urun-zincir",
      "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    );

    for (const gorev of [...mocks.afterGorevleri]) {
      await gorev();
    }

    expect(sseIstekleri).toHaveLength(3);
    expect(sseIstekleri.every((istek) => istek.stream === true)).toBe(true);
    expect(sseIstekleri.every((istek) => istek.thinkingLevel === "low")).toBe(true);
    expect(sseIstekleri[0]?.previousInteractionId).toBeUndefined();
    expect(sseIstekleri[1]?.previousInteractionId).toBe("int_50_tur_0");
    expect(sseIstekleri[2]?.previousInteractionId).toBe("int_50_tur_1");
    expect(sseIstekleri[1]?.text).toContain('"row_id":"3"');
    expect(sseIstekleri[1]?.text).toContain('"row_id":"30"');
    expect(sseIstekleri[2]?.text).not.toContain('"row_id":"3"');
    expect(sseIstekleri[2]?.text).toContain('"row_id":"49"');

    const araDiscovery = admin.kaydiOku()?.discovery_state ?? {};
    const araCanliIzleme = araDiscovery.googleCanliIzleme as FaturaCanliIzleme | undefined;
    expect((araCanliIzleme?.incelenenSayfaSayisi ?? 0) >= 35).toBe(true);
    expect(araDiscovery.googleCanliZincirBitis).toBeUndefined();

    await arkaPlanFaturaSonucunuAl(admin, "store-1", "aymira-tuhafiye", ISLEM_ID);

    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilenSatirlar = mocks.islemKaydet.mock.calls[0]?.[0]?.satirlar as Array<{
      ad: string;
      sonuc: string;
      siteGorsel: string;
    }>;
    expect(kaydedilenSatirlar).toHaveLength(50);
    const kanitliSatirlar = kaydedilenSatirlar.filter((s) => s.sonuc === "kanitli");
    expect(kanitliSatirlar).toHaveLength(49);
    expect(kaydedilenSatirlar[2]?.sonuc).toBe("eksik");
    expect(kaydedilenSatirlar[29]?.sonuc).toBe("kanitli");
    expect(kaydedilenSatirlar[29]?.siteGorsel).toBe("https://alize.gen.tr/upload/images/urun-30.jpg");
    expect(kaydedilenSatirlar[48]?.sonuc).toBe("kanitli");
    expect(kaydedilenSatirlar[48]?.siteGorsel).toBe("https://alize.gen.tr/upload/images/urun-49.jpg");

    expect(silinenInteractionlar).toEqual(
      expect.arrayContaining(["int_50_tur_0", "int_50_tur_1", "int_50_tur_2"]),
    );
    const sonDiscovery = admin.kaydiOku()?.discovery_state ?? {};
    expect(sonDiscovery.googleInteractionStatus).toBe("completed");
    expect(sonDiscovery.googleDenenenDevamAnahtarlari).toBeUndefined();
    expect(sonDiscovery.googleTabanCanliIzleme).toBeUndefined();
    expect(sonDiscovery.googleCanliZincirBitis).toBeUndefined();
  });

  it("85 farklı ürünlü çok büyük faturada devam turu tavanı 2'de kesilmeyip 4 devam turuna (toplam 5 SSE turu) kadar ilerler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-4-devam-turu-key");
    const admin = bellekliInvoiceJobsAdmin();
    const devamZinciri: Array<string | null> = [];
    let turNo = 0;
    const turCevaplari = new Map<string, Array<Record<string, unknown>>>();

    const basitKart = (sira: number, gorselli: boolean) => ({
      row_id: String(sira),
      title: `Üretici Seri Ürün ${sira}`,
      brand: "ÖrnekÜretici",
      model: `ORN-${1000 + sira}`,
      barcode: null,
      variant: `Renk ${sira}`,
      size: null,
      quantity: 2,
      unit: "Adet",
      unit_price: 100 + sira,
      category: "Ev",
      short_description: null,
      official_domain: gorselli ? "ornekuretici.com.tr" : null,
      official_product_url: gorselli ? `https://ornekuretici.com.tr/urun/${sira}` : null,
      selected_image_url: gorselli ? `https://ornekuretici.com.tr/img/${sira}.jpg` : null,
      image_urls: gorselli ? [`https://ornekuretici.com.tr/img/${sira}.jpg`] : [],
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = (input instanceof Request ? input.method : init?.method) ?? "GET";
        if (method === "DELETE") {
          return new Response("", { status: 200 });
        }
        if (method === "POST" && url.endsWith("/interactions")) {
          const govde =
            input instanceof Request
              ? ((await input.clone().json()) as Record<string, unknown>)
              : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          if (govde.model === "gemini-3.5-flash-lite") {
            return new Response(
              JSON.stringify({
                id: "int_85_onizleme",
                status: "completed",
                model: "gemini-3.5-flash-lite",
                outputs: [{ type: "text", text: JSON.stringify({ items: [] }) }],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }

          devamZinciri.push(
            typeof govde.previous_interaction_id === "string"
              ? govde.previous_interaction_id
              : null,
          );
          const id = `int_85_tur_${turNo}`;
          if (turNo === 0) {
            turCevaplari.set(
              id,
              Array.from({ length: 85 }, (_, idx) => basitKart(idx + 1, idx < 13)),
            );
          } else {
            const metin = String(
              ((govde.input as Array<{ text?: string }> | undefined)?.[0]?.text) ?? "",
            );
            const idx = metin.indexOf("[{");
            const hedefler =
              idx >= 0 ? (JSON.parse(metin.slice(idx)) as Array<{ row_id: string }>) : [];
            turCevaplari.set(
              id,
              hedefler.map((h) => basitKart(Number(h.row_id), true)),
            );
          }
          turNo += 1;

          return sseYaniti([
            {
              event_id: `${id}_e1`,
              event_type: "interaction.created",
              interaction: { id, status: "in_progress", model: "gemini-4-hydrogen" },
            },
            {
              event_id: `${id}_e2`,
              event_type: "interaction.completed",
              interaction: { id, status: "completed", model: "gemini-4-hydrogen" },
            },
          ]);
        }

        const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
        return new Response(
          JSON.stringify({
            id,
            status: "completed",
            model: "gemini-4-hydrogen",
            steps: Array.from({ length: 18 }, (_, i) => ({
              type: "url_context_call",
              arguments: { urls: [`https://ornekuretici.com.tr/urun/${id}-${i}`] },
            })),
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  subtotal_amount: 10_000,
                  vat_amount: 1_000,
                  total_amount: 11_000,
                  items: turCevaplari.get(id) ?? [],
                }),
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    await faturayiArkaPlanaGonder(
      admin,
      "store-1",
      "fp-85-urun-4-devam",
      "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    );
    for (const gorev of [...mocks.afterGorevleri]) {
      await gorev();
    }

    expect(devamZinciri).toEqual([
      null,
      "int_85_tur_0",
      "int_85_tur_1",
      "int_85_tur_2",
      "int_85_tur_3",
    ]);

    await arkaPlanFaturaSonucunuAl(admin, "store-1", "ornek-magaza", ISLEM_ID);
    const kaydedilenSatirlar = mocks.islemKaydet.mock.calls[0]?.[0]?.satirlar as Array<{
      sonuc: string;
    }>;
    expect(kaydedilenSatirlar).toHaveLength(85);
    expect(kaydedilenSatirlar.filter((s) => s.sonuc === "kanitli")).toHaveLength(85);
  });
});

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
  arkaPlanFaturaSonucunuAl,
  faturayiArkaPlanaGonder,
} from "@/lib/faturaArkaPlanIslemi";
import {
  GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI,
  googleFaturaContinuationDevamBaslat,
  googleFaturaInteractionBaslat,
  googleFaturaInteractionDurumOku,
} from "@/lib/faturaPriz";

function bellekliInvoiceJobsAdmin(baslangicCasCakismasi = false) {
  let casCakismasiTetiklenecek = baslangicCasCakismasi;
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
        const eqFiltreler: Array<[string, unknown]> = [];
        const zincir: Record<string, unknown> = {};
        zincir.select = () => zincir;
        zincir.eq = (alan: string, deger: unknown) => {
          eqFiltreler.push([alan, deger]);
          return zincir;
        };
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
          return zincir;
        };
        const guncellemeyiUygula = () => {
          if (!bekleyenGuncelleme || !kayit) return false;
          const veri = bekleyenGuncelleme;
          bekleyenGuncelleme = null;
          if (casCakismasiTetiklenecek) {
            casCakismasiTetiklenecek = false;
            kayit = {
              ...kayit,
              discovery_state: {
                ...kayit.discovery_state,
                googleInteractionId: "int_rakip_kazandi",
              },
            };
          }
          for (const [alan, deger] of eqFiltreler) {
            if (alan === "id" && kayit.id !== deger) return false;
            if (alan === "store_id" && kayit.store_id !== deger) return false;
            if (alan === "ingest_complete" && kayit.ingest_complete !== deger) return false;
            if (
              alan === "discovery_state->>googleInteractionId" &&
              kayit.discovery_state.googleInteractionId !== deger
            ) {
              return false;
            }
          }
          kayit = {
            ...kayit,
            status: typeof veri.status === "string" ? veri.status : kayit.status,
            discovery_state:
              veri.discovery_state && typeof veri.discovery_state === "object"
                ? { ...(veri.discovery_state as Record<string, unknown>) }
                : kayit.discovery_state,
          };
          return true;
        };
        zincir.maybeSingle = async () => {
          if (bekleyenGuncelleme) {
            const basarili = guncellemeyiUygula();
            return { data: basarili && kayit ? { id: kayit.id } : null, error: null };
          }
          return { data: kayit, error: null };
        };
        zincir.then = (basari: never, hata: never) => {
          if (bekleyenGuncelleme) {
            const basarili = guncellemeyiUygula();
            return Promise.resolve({
              data: basarili && kayit ? [{ id: kayit.id }] : null,
              error: null,
            }).then(basari, hata);
          }
          return Promise.resolve({ data: kayit, error: null }).then(basari, hata);
        };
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

describe("Resmi @google/genai 3.6.1 Long Decode fatura akışı", () => {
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

  it("googleFaturaInteractionBaslat background true, max_output_tokens 262144, response_format mime_type application/json gonderir ve thinking_level ile response_mime_type gondermez", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-long-decode-key");
    let yakalananGovde: Record<string, unknown> = {};

    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      yakalananGovde =
        input instanceof Request
          ? ((await input.clone().json()) as Record<string, unknown>)
          : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
      return new Response(
        JSON.stringify({ id: "int_long_decode_1", status: "in_progress" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionBaslat(
      "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
      fetcher,
    );

    expect(sonuc).toEqual({ interactionId: "int_long_decode_1", status: "in_progress" });
    expect(yakalananGovde.model).toBe("gemini-4-hydrogen");
    expect(yakalananGovde.background).toBe(true);
    expect(yakalananGovde.store).toBe(true);
    expect(yakalananGovde.stream).toBeUndefined();
    expect(yakalananGovde.tools).toEqual([{ type: "google_search" }, { type: "url_context" }]);
    expect(yakalananGovde.generation_config).toEqual({ max_output_tokens: 262144 });
    expect(
      (yakalananGovde.generation_config as Record<string, unknown>)?.thinking_level,
    ).toBeUndefined();
    expect(yakalananGovde.response_mime_type).toBeUndefined();
    expect(yakalananGovde.response_format).toEqual({
      type: "text",
      mime_type: "application/json",
      schema: GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI,
    });
  });

  it("coklu steps model_output bloklarini bos ayiriciyla birlestirir ve queued/idle durumlarini bekleyen sayar", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-steps-join-key");

    for (const bekleyenDurum of ["in_progress", "queued", "idle"] as const) {
      const bekleyenFetcher = vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: "int_bekleyen",
            status: bekleyenDurum,
            steps: [
              { type: "thought" },
              { type: "google_search_call", arguments: { queries: ["Alize Puffy"] } },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ) as unknown as typeof fetch;

      const bekleyen = await googleFaturaInteractionDurumOku("int_bekleyen", bekleyenFetcher);
      expect(bekleyen).toEqual({
        durum: "in_progress",
        izleme: { dusunmeAdimiSayisi: 1, aramaSorguSayisi: 1, incelenenSayfaSayisi: 0 },
      });
    }

    const tamJson = JSON.stringify({
      subtotal_amount: 970,
      vat_amount: 97,
      total_amount: 1067,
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
          unit_price: 97,
          category: "İç Giyim",
          short_description: "Pamuklu atlet",
          official_domain: "tutku.com.tr",
          official_product_url: "https://www.tutku.com.tr/0101",
          selected_image_url: "https://www.tutku.com.tr/0101.jpg",
          image_urls: ["https://www.tutku.com.tr/0101.jpg"],
        },
      ],
    });
    const bolmeNoktasi = tamJson.indexOf("Ribana") + 3;
    const hop1Metin = tamJson.slice(0, bolmeNoktasi);
    const hop2Metin = tamJson.slice(bolmeNoktasi);

    const completedFetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_coklu_hop",
          status: "completed",
          model: "gemini-4-hydrogen",
          output_text: hop2Metin,
          steps: [
            { type: "thought" },
            { type: "model_output", content: [{ type: "text", text: hop1Metin }] },
            { type: "model_output", content: [{ type: "text", text: hop2Metin }] },
          ],
          usage: {
            total_input_tokens: 10_000,
            total_output_tokens: 3_000,
            total_tokens: 13_000,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionDurumOku("int_coklu_hop", completedFetcher);
    expect(sonuc.durum).toBe("completed");
    if (sonuc.durum !== "completed") return;
    expect(sonuc.metin).toBe(tamJson);
    expect(sonuc.kartlar).toHaveLength(1);
    expect(sonuc.kartlar[0]?.title).toBe("Tutku 0101 Erkek Ribana Atlet");
    expect(sonuc.belgeToplami).toBe(1067);
  });

  it("requires_continuation geldiginde continuation_token ile resmi yeni hop baslatir, atomik CAS ile birlestirip tum interactionlari temizler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-continuation-key");
    const admin = bellekliInvoiceJobsAdmin();
    const postGovdeleri: Array<Record<string, unknown>> = [];
    const silinenler: string[] = [];

    const tamJson = JSON.stringify({
      subtotal_amount: 1200,
      vat_amount: 120,
      total_amount: 1320,
      items: [
        {
          row_id: "1",
          title: "Alize Puffy El Örgü İpliği",
          brand: "Alize",
          model: "PUFFY-310",
          barcode: null,
          variant: "Krem",
          size: "100 gr",
          quantity: 10,
          unit: "Yumak",
          unit_price: 60,
          category: "Tuhafiye",
          short_description: "El örgü ipliği",
          official_domain: "alize.gen.tr",
          official_product_url: "https://alize.gen.tr/urun/puffy",
          selected_image_url: "https://alize.gen.tr/img/puffy.jpg",
          image_urls: ["https://alize.gen.tr/img/puffy.jpg"],
        },
        {
          row_id: "2",
          title: "Alize Cotton Gold El Örgü İpliği",
          brand: "Alize",
          model: "CG-110",
          barcode: null,
          variant: "Siyah",
          size: "100 gr",
          quantity: 10,
          unit: "Yumak",
          unit_price: 60,
          category: "Tuhafiye",
          short_description: "Pamuklu örgü ipliği",
          official_domain: "alize.gen.tr",
          official_product_url: "https://alize.gen.tr/urun/cotton-gold",
          selected_image_url: "https://alize.gen.tr/img/cg.jpg",
          image_urls: ["https://alize.gen.tr/img/cg.jpg"],
        },
      ],
    });
    const orta = Math.floor(tamJson.length / 2);
    const ilkParca = tamJson.slice(0, orta);
    const ikinciParca = tamJson.slice(orta);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();

        if (method === "DELETE") {
          const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
          if (id) silinenler.push(id);
          return new Response("", { status: 200 });
        }

        if (method === "POST" && url.endsWith("/interactions")) {
          const govde =
            input instanceof Request
              ? ((await input.clone().json()) as Record<string, unknown>)
              : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          postGovdeleri.push(govde);
          const id = postGovdeleri.length === 1 ? "int_hop_0" : "int_hop_1";
          return new Response(
            JSON.stringify({ id, status: "in_progress", model: "gemini-4-hydrogen" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        const okunanId = url.split("/interactions/")[1]?.split("?")[0] ?? "";
        if (okunanId === "int_hop_0") {
          return new Response(
            JSON.stringify({
              id: "int_hop_0",
              status: "requires_continuation",
              continuation_token: "tok_devam_1",
              model: "gemini-4-hydrogen",
              steps: [
                { type: "thought" },
                { type: "model_output", content: [{ type: "text", text: ilkParca }] },
              ],
              usage: {
                total_input_tokens: 10_000,
                total_output_tokens: 64_000,
                total_tokens: 74_000,
                grounding_tool_count: [{ type: "google_search", count: 3 }],
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        return new Response(
          JSON.stringify({
            id: "int_hop_1",
            status: "completed",
            model: "gemini-4-hydrogen",
            steps: [{ type: "model_output", content: [{ type: "text", text: ikinciParca }] }],
            usage: {
              total_input_tokens: 5_000,
              total_output_tokens: 8_000,
              total_tokens: 13_000,
              grounding_tool_count: [{ type: "google_search", count: 1 }],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    const jobId = await faturayiArkaPlanaGonder(
      admin,
      "store-1",
      "fp-continuation-1",
      "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    );
    expect(jobId).toBe(ISLEM_ID);
    expect(mocks.afterGorevleri).toHaveLength(0);

    const araYanit = (await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID)) as {
      hazirlaniyor?: boolean;
      asama?: string;
    };
    expect(araYanit.hazirlaniyor).toBe(true);
    expect(araYanit.asama).toBe("okunuyor");

    expect(postGovdeleri).toHaveLength(2);
    expect(postGovdeleri[1]).toEqual({
      model: "gemini-4-hydrogen",
      background: true,
      store: true,
      previous_interaction_id: "int_hop_0",
      continuation_token: "tok_devam_1",
      generation_config: { max_output_tokens: 262144 },
    });

    const araDiscovery = admin.kaydiOku()?.discovery_state ?? {};
    expect(araDiscovery.googleInteractionId).toBe("int_hop_1");
    expect(araDiscovery.googleOncekiMetin).toBe(ilkParca);
    expect(araDiscovery.googleOncekiInteractionIdler).toEqual(["int_hop_0"]);
    expect(araDiscovery.googleContinuationSayisi).toBe(1);

    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0]?.[0];
    expect(kaydedilen?.satirlar).toHaveLength(2);
    expect(kaydedilen?.aramaDurumu?.presetCevabi?.asamaKullanimlari?.okuma?.aramaSorguSayisi).toBe(4);
    expect(silinenler).toEqual(expect.arrayContaining(["int_hop_0", "int_hop_1"]));
    const sonDiscovery = admin.kaydiOku()?.discovery_state ?? {};
    expect(sonDiscovery.googleInteractionStatus).toBe("completed");
    expect(sonDiscovery.googleOncekiMetin).toBeUndefined();
    expect(sonDiscovery.googleContinuationSayisi).toBeUndefined();
  });

  it("negatif uc durumlar: bos continuation_token hatasi, CAS yarisinda yetim silme ve 8 hop tavaninda durma", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-negatif-key");

    await expect(googleFaturaContinuationDevamBaslat("", "tok_1")).rejects.toThrow("OKUYUCU_EKSIK_CEVAP");
    await expect(googleFaturaContinuationDevamBaslat("int_1", "   ")).rejects.toThrow("OKUYUCU_EKSIK_CEVAP");

    const bosTokenFetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({ id: "int_bos_tok", status: "requires_continuation", continuation_token: "   " }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const bosTokenSonuc = await googleFaturaInteractionDurumOku("int_bos_tok", bosTokenFetcher);
    expect(bosTokenSonuc).toEqual({
      durum: "failed",
      hata: "OKUYUCU_EKSIK_CEVAP",
      izleme: { dusunmeAdimiSayisi: 0, aramaSorguSayisi: 0, incelenenSayfaSayisi: 0 },
    });

    const casAdmin = bellekliInvoiceJobsAdmin(true);
    const casSilinenler: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (method === "DELETE") {
          const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
          if (id) casSilinenler.push(id);
          return new Response("", { status: 200 });
        }
        if (method === "POST") {
          const istekSayisi = casSilinenler.length === 0 ? "int_baslangic" : "int_yetim";
          const govde =
            input instanceof Request
              ? ((await input.clone().json()) as Record<string, unknown>)
              : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          const id = govde.continuation_token ? "int_yetim" : istekSayisi;
          return new Response(
            JSON.stringify({ id, status: "in_progress" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            id: "int_baslangic",
            status: "requires_continuation",
            continuation_token: "tok_cas_1",
            steps: [{ type: "model_output", content: [{ type: "text", text: '{"items":[' }] }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    await faturayiArkaPlanaGonder(casAdmin, "store-1", "fp-cas-1", "data:image/png;base64,iVBORw0KGgo=");
    const casYanit = (await arkaPlanFaturaSonucunuAl(casAdmin, "store-1", "magaza", ISLEM_ID)) as {
      hazirlaniyor?: boolean;
    };
    expect(casYanit.hazirlaniyor).toBe(true);
    expect(casSilinenler).toContain("int_yetim");

    const tavanSilinenler: string[] = [];
    const tavanAdmin = {
      rpc: vi.fn(async () => ({ data: null, error: null })),
      from: (tablo: string) => {
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = () => z;
        z.update = () => z;
        z.maybeSingle = async () =>
          tablo === "invoice_jobs"
            ? {
                data: {
                  document_fingerprint: "fp-tavan",
                  ingest_complete: false,
                  discovery_state: {
                    googleInteractionId: "int_hop_8",
                    googleInteractionStatus: "in_progress",
                    googleContinuationSayisi: 8,
                    googleOncekiInteractionIdler: ["int_hop_0"],
                  },
                },
                error: null,
              }
            : { data: null, error: null };
        z.then = (basari: never, hata: never) =>
          Promise.resolve({ data: null, error: null }).then(basari, hata);
        return z;
      },
    } as unknown as SupabaseClient;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (method === "DELETE") {
          const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
          if (id) tavanSilinenler.push(id);
          return new Response("", { status: 200 });
        }
        return new Response(
          JSON.stringify({
            id: "int_hop_8",
            status: "requires_continuation",
            continuation_token: "tok_9_fazla",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    await expect(
      arkaPlanFaturaSonucunuAl(tavanAdmin, "store-1", "magaza", ISLEM_ID),
    ).rejects.toThrow("OKUYUCU_ISLEMI_TAMAMLANMADI");
    expect(tavanSilinenler).toEqual(expect.arrayContaining(["int_hop_0", "int_hop_8"]));
  });

  it("arkaPlanFaturaSonucunuAl requires_continuation ve bos continuation_token geldiginde DB durumunu failed yapar, tum acik interactionlari siler ve tekrar yuklemeyi kilitlemez", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-bos-tok-db-key");
    const admin = bellekliInvoiceJobsAdmin();
    const silinenIdler: string[] = [];

    let tur = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (method === "DELETE") {
          const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
          if (id) silinenIdler.push(id);
          return new Response("", { status: 200 });
        }
        if (method === "POST") {
          tur += 1;
          const id = tur === 1 ? "int_ilk_202" : tur === 2 ? "int_ikinci_bos" : "int_yeni_temiz";
          return new Response(
            JSON.stringify({ id, status: "in_progress" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        const okunanId = url.split("/interactions/")[1]?.split("?")[0] ?? "";
        if (okunanId === "int_ilk_202") {
          return new Response(
            JSON.stringify({
              id: "int_ilk_202",
              status: "requires_continuation",
              continuation_token: "tok_gecerli_1",
              steps: [{ type: "model_output", content: [{ type: "text", text: '{"items":' }] }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            id: "int_ikinci_bos",
            status: "requires_continuation",
            continuation_token: "   ",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    await faturayiArkaPlanaGonder(admin, "store-1", "fp-bos-token-kilit", "data:image/png;base64,iVBORw0KGgo=");
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);

    await expect(
      arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID),
    ).rejects.toThrow("OKUYUCU_EKSIK_CEVAP");

    const hataDiscovery = admin.kaydiOku()?.discovery_state ?? {};
    expect(hataDiscovery.googleInteractionStatus).toBe("failed");
    expect(hataDiscovery.googleInteractionError).toBe("OKUYUCU_EKSIK_CEVAP");
    expect(silinenIdler).toEqual(expect.arrayContaining(["int_ilk_202", "int_ikinci_bos"]));

    const yenidenId = await faturayiArkaPlanaGonder(
      admin,
      "store-1",
      "fp-bos-token-kilit",
      "data:image/png;base64,iVBORw0KGgo=",
    );
    expect(yenidenId).toBe(ISLEM_ID);
    expect(admin.kaydiOku()?.discovery_state.googleInteractionId).toBe("int_yeni_temiz");
    expect(admin.kaydiOku()?.discovery_state.googleInteractionStatus).toBe("in_progress");
  });

  it("coklu hop sirasinda sonraki hop failed veya bos kart donerse tum onceki ve aktif interaction IDleri siler, Hop 0 araMetin bosken Hop 1 tam JSONu basariyla cozer", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-coklu-hop-temizlik-key");

    const silinenlerHata: string[] = [];
    const adminHata = bellekliInvoiceJobsAdmin();
    let hataPostSayaci = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (method === "DELETE") {
          const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
          if (id) silinenlerHata.push(id);
          return new Response("", { status: 200 });
        }
        if (method === "POST") {
          hataPostSayaci += 1;
          return new Response(
            JSON.stringify({ id: hataPostSayaci === 1 ? "int_h0" : "int_h1", status: "in_progress" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        const okunanId = url.split("/interactions/")[1]?.split("?")[0] ?? "";
        if (okunanId === "int_h0") {
          return new Response(
            JSON.stringify({
              id: "int_h0",
              status: "requires_continuation",
              continuation_token: "tok_h1",
              steps: [{ type: "model_output", content: [{ type: "text", text: '{"items":[' }] }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            id: "int_h1",
            status: "completed",
            outputs: [{ type: "text", text: '{"items":[]}' }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    await faturayiArkaPlanaGonder(adminHata, "store-1", "fp-hop-bos-kart", "data:image/png;base64,iVBORw0KGgo=");
    await arkaPlanFaturaSonucunuAl(adminHata, "store-1", "magaza", ISLEM_ID);
    await expect(
      arkaPlanFaturaSonucunuAl(adminHata, "store-1", "magaza", ISLEM_ID),
    ).rejects.toThrow("FOTOGRAFTA_YAZI_YOK");
    expect(silinenlerHata).toEqual(expect.arrayContaining(["int_h0", "int_h1"]));
    expect(adminHata.kaydiOku()?.discovery_state.googleInteractionStatus).toBe("failed");

    const adminBosAra = bellekliInvoiceJobsAdmin();
    const silinenlerBosAra: string[] = [];
    let bosAraPostSayaci = 0;
    const tamYanitJson = JSON.stringify({
      subtotal_amount: 250,
      vat_amount: 25,
      total_amount: 275,
      items: [
        {
          row_id: "1",
          title: "Alize Puffy El Örgü İpliği",
          brand: "Alize",
          model: "PUFFY-310",
          barcode: null,
          variant: "Krem",
          size: "100 gr",
          quantity: 5,
          unit: "Yumak",
          unit_price: 50,
          category: "Tuhafiye",
          short_description: "El örgü ipliği",
          official_domain: "alize.gen.tr",
          official_product_url: "https://alize.gen.tr/urun/puffy",
          selected_image_url: "https://alize.gen.tr/img/puffy.jpg",
          image_urls: ["https://alize.gen.tr/img/puffy.jpg"],
        },
      ],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (method === "DELETE") {
          const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
          if (id) silinenlerBosAra.push(id);
          return new Response("", { status: 200 });
        }
        if (method === "POST") {
          bosAraPostSayaci += 1;
          return new Response(
            JSON.stringify({ id: bosAraPostSayaci === 1 ? "int_ba0" : "int_ba1", status: "in_progress" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        const okunanId = url.split("/interactions/")[1]?.split("?")[0] ?? "";
        if (okunanId === "int_ba0") {
          return new Response(
            JSON.stringify({
              id: "int_ba0",
              status: "requires_continuation",
              continuation_token: "tok_ba1",
              steps: [{ type: "thought" }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            id: "int_ba1",
            status: "completed",
            steps: [{ type: "model_output", content: [{ type: "text", text: tamYanitJson }] }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    mocks.islemKaydet.mockClear();
    await faturayiArkaPlanaGonder(adminBosAra, "store-1", "fp-hop-bos-ara", "data:image/png;base64,iVBORw0KGgo=");
    await arkaPlanFaturaSonucunuAl(adminBosAra, "store-1", "magaza", ISLEM_ID);
    await arkaPlanFaturaSonucunuAl(adminBosAra, "store-1", "magaza", ISLEM_ID);
    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    expect(mocks.islemKaydet.mock.calls[0]?.[0]?.satirlar).toHaveLength(1);
    expect(silinenlerBosAra).toEqual(expect.arrayContaining(["int_ba0", "int_ba1"]));
  });

  it("12 dakikadan eski bekleyen faturayi zaman asimi ile kapatir ve interactionlari siler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-timeout-key");
    const silinenler: string[] = [];
    let kaydedilenDurum: Record<string, unknown> = {
      googleInteractionId: "int_stuck_timeout",
      googleInteractionStatus: "in_progress",
      googleInteractionBaslangic: new Date(Date.now() - 721_000).toISOString(),
    };
    const admin = {
      rpc: vi.fn(async () => ({ data: null, error: null })),
      from: (tablo: string) => {
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = () => z;
        z.update = (veri: Record<string, unknown>) => {
          if (tablo === "invoice_jobs" && veri.discovery_state && typeof veri.discovery_state === "object") {
            kaydedilenDurum = veri.discovery_state as Record<string, unknown>;
          }
          return z;
        };
        z.maybeSingle = async () =>
          tablo === "invoice_jobs"
            ? {
                data: {
                  document_fingerprint: "fp-timeout",
                  ingest_complete: false,
                  discovery_state: kaydedilenDurum,
                },
                error: null,
              }
            : { data: null, error: null };
        z.then = (basari: never, hata: never) =>
          Promise.resolve({ data: null, error: null }).then(basari, hata);
        return z;
      },
    } as unknown as SupabaseClient;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (method === "DELETE") {
          const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
          if (id) silinenler.push(id);
          return new Response("", { status: 200 });
        }
        return new Response(JSON.stringify({ id: "int_stuck_timeout", status: "in_progress" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    await expect(
      arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID),
    ).rejects.toThrow("OKUYUCU_ZAMAN_ASIMI");

    expect(silinenler).toContain("int_stuck_timeout");
    expect(kaydedilenDurum?.googleInteractionStatus).toBe("failed");
    expect(kaydedilenDurum?.googleInteractionError).toBe("OKUYUCU_ZAMAN_ASIMI");
  });

  it("12 dakikanin altindaki (9 dk) bekleyen faturayi zaman asimi ile kapatmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-timeout-key");
    const silinenler: string[] = [];
    const admin = {
      rpc: vi.fn(async () => ({ data: null, error: null })),
      from: (tablo: string) => {
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = () => z;
        z.update = () => z;
        z.maybeSingle = async () =>
          tablo === "invoice_jobs"
            ? {
                data: {
                  document_fingerprint: "fp-timeout-fresh",
                  ingest_complete: false,
                  discovery_state: {
                    googleInteractionId: "int_fresh",
                    googleInteractionStatus: "in_progress",
                    googleInteractionBaslangic: new Date(Date.now() - 540_000).toISOString(),
                  },
                },
                error: null,
              }
            : { data: null, error: null };
        z.then = (basari: never, hata: never) =>
          Promise.resolve({ data: null, error: null }).then(basari, hata);
        return z;
      },
    } as unknown as SupabaseClient;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (method === "DELETE") {
          const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
          if (id) silinenler.push(id);
          return new Response("", { status: 200 });
        }
        return new Response(JSON.stringify({ id: "int_fresh", status: "in_progress" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const sonuc = (await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID)) as { hazirlaniyor?: boolean };
    expect(sonuc.hazirlaniyor).toBe(true);
    expect(silinenler).not.toContain("int_fresh");
  });
});

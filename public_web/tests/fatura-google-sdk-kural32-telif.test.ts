import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GEMINI_INTERACTIONS_REVIZYON,
  GOOGLE_ARAMA_AYLIK_UCRETSIZ_KOTA,
  GOOGLE_ARAMA_SORGU_BIRIM_USD,
  gercekUrunGorseliMiDogrula,
  googleFaturaCanliDevamAkisBaslat,
  googleFaturaDevamSatirAnahtari,
  googleFaturaEksikDevamHedefleriSec,
  googleFaturaInteractionBaslat,
  type GoogleFaturaUrunKarti,
  googleFaturaInteractionDurumOku,
  googleFaturaInteractionSil,
  ureticiKatalogBelgesiniFileSearchYukle,
  urunGorseliLogoMuKarariVer,
  type UreticiKatalogFileSearchIstemcisi,
  type UrunGorseliKararIstegi,
} from "@/lib/faturaPriz";
import {
  belgeTutarlariniCoz,
  googleKartlariniSatirlaraCevir,
} from "@/lib/faturaArkaPlanIslemi";
import { kanonikUrunSayfasiUrl } from "@/lib/faturaUrunHazirlama";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Resmi @google/genai SDK fatura motoru", () => {
  it("tek interactions.create çağrısında system_instruction, google_search, url_context ve file_search gönderir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-sdk-key");
    let yakalananUrl = "";
    let yakalananHeaders = new Headers();
    let yakalananGovde: Record<string, unknown> = {};

    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      yakalananUrl = input instanceof Request ? input.url : String(input);
      yakalananHeaders = new Headers(input instanceof Request ? input.headers : init?.headers);
      yakalananGovde =
        input instanceof Request
          ? ((await input.clone().json()) as Record<string, unknown>)
          : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
      return new Response(
        JSON.stringify({ id: "int_resmi_sdk_1", status: "in_progress" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionBaslat(
      "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
      fetcher,
      { fileSearchStoreNames: ["fileSearchStores/ornek-depo"] },
    );

    expect(sonuc).toEqual({ interactionId: "int_resmi_sdk_1", status: "in_progress" });
    expect(yakalananUrl).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(yakalananHeaders.get("x-goog-api-key")).toBe("unit-test-sdk-key");
    expect(yakalananHeaders.get("Api-Revision")).toBe(GEMINI_INTERACTIONS_REVIZYON);
    expect(yakalananGovde.background).toBe(true);
    expect(yakalananGovde.store).toBe(true);
    expect(typeof yakalananGovde.system_instruction).toBe("string");
    expect(yakalananGovde.generation_config).toEqual({ thinking_level: "low" });
    expect(yakalananGovde.tools).toEqual([
      { type: "file_search", file_search_store_names: ["fileSearchStores/ornek-depo"] },
      { type: "google_search" },
      { type: "url_context" },
    ]);
  });

  it("GEMINI_FILE_SEARCH_STORE_NAMES ve metadata filtresi varken file_search ilk araç olur ve istem birleşik site aramasını söyler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-file-search-key");
    vi.stubEnv("GEMINI_FILE_SEARCH_STORE_NAMES", "fileSearchStores/env-depo, fileSearchStores/ikinci-depo");
    vi.stubEnv("GEMINI_FILE_SEARCH_METADATA_FILTER", 'author="Alize"');
    let yakalananGovde: Record<string, unknown> = {};
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      yakalananGovde =
        input instanceof Request
          ? ((await input.clone().json()) as Record<string, unknown>)
          : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
      return new Response(
        JSON.stringify({ id: "int_file_search_oncelikli_1", status: "in_progress" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionBaslat("data:image/jpeg;base64,/9j/4AAQSkZJRg==", fetcher);
    expect(sonuc).toEqual({ interactionId: "int_file_search_oncelikli_1", status: "in_progress" });
    const araclar = yakalananGovde.tools as Array<Record<string, unknown>>;
    expect(araclar[0]).toEqual({
      type: "file_search",
      file_search_store_names: ["fileSearchStores/env-depo", "fileSearchStores/ikinci-depo"],
      metadata_filter: 'author="Alize"',
    });
    expect(araclar[1]).toEqual({ type: "google_search" });
    expect(araclar[2]).toEqual({ type: "url_context" });
    const istem = String(yakalananGovde.system_instruction ?? "");
    expect(istem).toContain("site:<official_domain>");
    expect(istem).toContain('"KOD1" OR "KOD2" OR "KOD3" OR "KOD4"');
    expect(istem).toContain("url_context");
    expect(istem).toContain("file_search ile sorgula");
    expect(istem).toContain("gereksiz google_search çalıştırma");
    expect(istem).toContain(
      "aynı doğrulanmış resmî ürün/seri sayfasındaki ana gerçek ürün fotoğrafını seç",
    );
  });

  it("googleFaturaEksikDevamHedefleriSec model null ve aynı renk adına sahip farklı serileri çakıştırmaz, denenen satırları tekrar başa koymaz", async () => {
    const bosKart = (
      rowId: string,
      title: string,
      model: string | null,
      variant: string | null,
    ): GoogleFaturaUrunKarti => ({
      row_id: rowId,
      title,
      brand: "Alize",
      model,
      barcode: null,
      variant,
      size: "100 gr",
      quantity: 5,
      unit: "Yumak",
      unit_price: 55,
      category: "Tuhafiye",
      short_description: null,
      official_domain: null,
      official_product_url: null,
      selected_image_url: null,
      image_urls: [],
      grounding_sources: [],
    });

    const kartlar: GoogleFaturaUrunKarti[] = [
      bosKart("3", "Alize Angora Gold Simli El Örgü İpliği", null, "Renk 404"),
      bosKart("30", "Alize Puffy El Örgü İpliği", null, "Renk 111"),
      bosKart("49", "Alize Velluto El Örgü İpliği", null, "Renk 111"),
      bosKart("50", "Alize Velluto El Örgü İpliği", null, "Renk 111"),
    ];

    const ilkTurHedefler = googleFaturaEksikDevamHedefleriSec(kartlar, 2);
    expect(ilkTurHedefler.map((h) => h.row_id)).toEqual(["3", "30"]);

    const denenen = new Set(ilkTurHedefler.map((h) => googleFaturaDevamSatirAnahtari(h)));
    const ikinciTurHedefler = googleFaturaEksikDevamHedefleriSec(kartlar, 18, denenen);
    expect(ikinciTurHedefler.map((h) => h.row_id)).toEqual(["49"]);

    vi.stubEnv("GEMINI_API_KEY", "unit-test-canli-devam-key");
    let yakalananDevamGovdesi: Record<string, unknown> = {};
    const devamBaslangic = await googleFaturaCanliDevamAkisBaslat(
      "int_onceki_1",
      ikinciTurHedefler,
      {
        fetcher: (async (input: RequestInfo | URL, init?: RequestInit) => {
          yakalananDevamGovdesi =
            input instanceof Request
              ? ((await input.clone().json()) as Record<string, unknown>)
              : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          const sse = [
            `data: ${JSON.stringify({
              event_id: "evt_devam_1",
              event_type: "interaction.created",
              interaction: { id: "int_canli_devam_2", status: "in_progress" },
            })}\n`,
            "data: [DONE]\n\n",
          ].join("\n");
          return new Response(sse, {
            status: 200,
            headers: { "Content-Type": "text/event-stream; charset=utf-8" },
          });
        }) as unknown as typeof fetch,
      },
    );
    await devamBaslangic.kapat();
    expect(devamBaslangic.interactionId).toBe("int_canli_devam_2");
    expect(yakalananDevamGovdesi.stream).toBe(true);
    expect(yakalananDevamGovdesi.background).toBe(true);
    expect(yakalananDevamGovdesi.store).toBe(true);
    expect(yakalananDevamGovdesi.previous_interaction_id).toBe("int_onceki_1");
    expect(yakalananDevamGovdesi.generation_config).toEqual({ thinking_level: "low" });
  });

  it("ureticiKatalogBelgesiniFileSearchYukle yeni depo oluşturur, mevcut depoya yükler ve tamamlanana kadar bekler", async () => {
    const olustur = vi.fn(async (_params: { config?: { displayName?: string } }) => ({
      name: "fileSearchStores/yeni-depo",
    }));
    const yukle = vi.fn(
      async (_params: {
        fileSearchStoreName: string;
        file: string | Blob;
        config?: { displayName?: string };
      }) => ({ name: "operations/op-yeni", done: false }),
    );
    const getir = vi
      .fn()
      .mockResolvedValueOnce({ name: "operations/op-yeni", done: false })
      .mockResolvedValueOnce({
        name: "operations/op-yeni",
        done: true,
        response: {
          documentName: "fileSearchStores/yeni-depo/documents/doc-yeni",
          parent: "fileSearchStores/yeni-depo",
        },
      });
    const istemci = {
      fileSearchStores: { create: olustur, uploadToFileSearchStore: yukle },
      operations: { get: getir },
    } as unknown as UreticiKatalogFileSearchIstemcisi;

    const sonuc = await ureticiKatalogBelgesiniFileSearchYukle({
      file: "alize-katalog-2026.pdf",
      displayName: "Alize 2026 katalog",
      storeDisplayName: "Alize katalog deposu",
      pollIntervalMs: 1,
      timeoutMs: 5_000,
      client: istemci,
    });
    expect(sonuc).toEqual({
      fileSearchStoreName: "fileSearchStores/yeni-depo",
      documentName: "fileSearchStores/yeni-depo/documents/doc-yeni",
    });
    expect(olustur).toHaveBeenCalledWith({ config: { displayName: "Alize katalog deposu" } });
    expect(yukle).toHaveBeenCalledWith({
      fileSearchStoreName: "fileSearchStores/yeni-depo",
      file: "alize-katalog-2026.pdf",
      config: { displayName: "Alize 2026 katalog" },
    });
    expect(getir).toHaveBeenCalledTimes(2);

    const olusturMevcut = vi.fn(async () => ({ name: "fileSearchStores/olmamali" }));
    const yukleMevcut = vi.fn(
      async (_params: {
        fileSearchStoreName: string;
        file: string | Blob;
        config?: { displayName?: string };
      }) => ({
        name: "operations/op-mevcut",
        done: true,
        response: { documentName: "fileSearchStores/mevcut-depo/documents/doc-mevcut" },
      }),
    );
    const getirMevcut = vi.fn(async () => ({ name: "operations/op-mevcut", done: true }));
    const istemciMevcut = {
      fileSearchStores: { create: olusturMevcut, uploadToFileSearchStore: yukleMevcut },
      operations: { get: getirMevcut },
    } as unknown as UreticiKatalogFileSearchIstemcisi;
    const sonucMevcut = await ureticiKatalogBelgesiniFileSearchYukle({
      file: new Blob(["katalog"], { type: "application/pdf" }),
      displayName: "Mevcut katalog",
      fileSearchStoreName: "  fileSearchStores/mevcut-depo  ",
      pollIntervalMs: 1,
      timeoutMs: 5_000,
      client: istemciMevcut,
    });
    expect(sonucMevcut).toEqual({
      fileSearchStoreName: "fileSearchStores/mevcut-depo",
      documentName: "fileSearchStores/mevcut-depo/documents/doc-mevcut",
    });
    expect(olusturMevcut).not.toHaveBeenCalled();
    expect(getirMevcut).not.toHaveBeenCalled();
    expect(yukleMevcut.mock.calls[0]?.[0]?.fileSearchStoreName).toBe("fileSearchStores/mevcut-depo");
  });

  it("ureticiKatalogBelgesiniFileSearchYukle boş belge adı, eksik anahtar ve zaman aşımında reddeder", async () => {
    const olustur = vi.fn(async () => ({ name: "fileSearchStores/x" }));
    const yukle = vi.fn(async () => ({ name: "operations/op-x", done: false }));
    const getir = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
      return { name: "operations/op-x", done: false };
    });
    const istemci = {
      fileSearchStores: { create: olustur, uploadToFileSearchStore: yukle },
      operations: { get: getir },
    } as unknown as UreticiKatalogFileSearchIstemcisi;

    await expect(
      ureticiKatalogBelgesiniFileSearchYukle({ file: "x.pdf", displayName: "   ", client: istemci }),
    ).rejects.toThrow("URETICI_KATALOG_BELGE_ADI_GEREKLI");
    expect(olustur).not.toHaveBeenCalled();
    expect(yukle).not.toHaveBeenCalled();

    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_API_KEY", "");
    await expect(
      ureticiKatalogBelgesiniFileSearchYukle({ file: "x.pdf", displayName: "Katalog" }),
    ).rejects.toThrow("OKUYUCU_HAZIR_DEGIL");

    await expect(
      ureticiKatalogBelgesiniFileSearchYukle({
        file: "x.pdf",
        displayName: "Katalog",
        fileSearchStoreName: "fileSearchStores/x",
        pollIntervalMs: 5,
        timeoutMs: 80,
        client: istemci,
      }),
    ).rejects.toThrow("FILE_SEARCH_YUKLEME_ZAMAN_ASIMI");
    expect(getir.mock.calls.length).toBeGreaterThan(0);
  });

  it("ureticiKatalogBelgesiniFileSearchYukle tamamlanan operasyonda error doluysa FILE_SEARCH_YUKLEME_HATASI ile reddeder", async () => {
    const yukle = vi.fn(async () => ({
      name: "operations/op-hata",
      done: true,
      error: { message: "yukleme patladi" },
    }));
    const istemci = {
      fileSearchStores: {
        create: vi.fn(async () => ({ name: "fileSearchStores/olmamali" })),
        uploadToFileSearchStore: yukle,
      },
      operations: {
        get: vi.fn(async () => ({ name: "operations/op-hata", done: true })),
      },
    } as unknown as UreticiKatalogFileSearchIstemcisi;

    await expect(
      ureticiKatalogBelgesiniFileSearchYukle({
        file: "x.pdf",
        displayName: "Katalog",
        fileSearchStoreName: "fileSearchStores/x",
        pollIntervalMs: 1,
        timeoutMs: 5_000,
        client: istemci,
      }),
    ).rejects.toThrow("FILE_SEARCH_YUKLEME_HATASI");
    expect(yukle).toHaveBeenCalledTimes(1);
  });

  it("ureticiKatalogBelgesiniFileSearchYukle boş operasyon adında ve tamamlanmamışken FILE_SEARCH_OPERASYONU_EKSIK ile reddeder", async () => {
    const yukle = vi.fn(async () => ({ name: "   ", done: false }));
    const getir = vi.fn(async () => ({ name: "   ", done: false }));
    const istemci = {
      fileSearchStores: {
        create: vi.fn(async () => ({ name: "fileSearchStores/olmamali" })),
        uploadToFileSearchStore: yukle,
      },
      operations: { get: getir },
    } as unknown as UreticiKatalogFileSearchIstemcisi;

    await expect(
      ureticiKatalogBelgesiniFileSearchYukle({
        file: "x.pdf",
        displayName: "Katalog",
        fileSearchStoreName: "fileSearchStores/x",
        pollIntervalMs: 1,
        timeoutMs: 5_000,
        client: istemci,
      }),
    ).rejects.toThrow("FILE_SEARCH_OPERASYONU_EKSIK");
    expect(yukle).toHaveBeenCalledTimes(1);
    expect(getir).not.toHaveBeenCalled();
  });

  it("ureticiKatalogBelgesiniFileSearchYukle boş dosyayı URETICI_KATALOG_BELGESI_GEREKLI ile reddeder ve hiç yüklemez", async () => {
    const olustur = vi.fn(async () => ({ name: "fileSearchStores/x" }));
    const yukle = vi.fn(async () => ({ name: "operations/op-x", done: true }));
    const istemci = {
      fileSearchStores: {
        create: olustur,
        uploadToFileSearchStore: yukle,
      },
      operations: {
        get: vi.fn(async () => ({ name: "operations/op-x", done: true })),
      },
    } as unknown as UreticiKatalogFileSearchIstemcisi;

    await expect(
      ureticiKatalogBelgesiniFileSearchYukle({
        file: "",
        displayName: "Katalog",
        fileSearchStoreName: "fileSearchStores/x",
        client: istemci,
      }),
    ).rejects.toThrow("URETICI_KATALOG_BELGESI_GEREKLI");
    expect(olustur).not.toHaveBeenCalled();
    expect(yukle).not.toHaveBeenCalled();
  });

  it("ureticiKatalogBelgesiniFileSearchYukle depo oluşturma boş ad dönerse FILE_SEARCH_STORE_OLUSTURULAMADI ile reddeder", async () => {
    const olustur = vi.fn(async () => ({ name: "   " }));
    const yukle = vi.fn(async () => ({
      name: "operations/op-x",
      done: true,
    }));
    const istemci = {
      fileSearchStores: {
        create: olustur,
        uploadToFileSearchStore: yukle,
      },
      operations: {
        get: vi.fn(async () => ({ name: "operations/op-x", done: true })),
      },
    } as unknown as UreticiKatalogFileSearchIstemcisi;

    await expect(
      ureticiKatalogBelgesiniFileSearchYukle({
        file: "x.pdf",
        displayName: "Katalog",
        pollIntervalMs: 1,
        timeoutMs: 5_000,
        client: istemci,
      }),
    ).rejects.toThrow("FILE_SEARCH_STORE_OLUSTURULAMADI");
    expect(olustur).toHaveBeenCalledTimes(1);
    expect(yukle).not.toHaveBeenCalled();
  });

  it("steps içindeki file_search_call ve url_context_call adımları kullanım sayaçlarına yazılır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-sayac-key");
    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_sayaclar_1",
          status: "completed",
          model: "gemini-3-flash-preview",
          usage: {
            total_input_tokens: 1000,
            total_output_tokens: 500,
            total_thought_tokens: 0,
            total_tool_use_tokens: 0,
            total_tokens: 1500,
          },
          steps: [
            { type: "file_search_call" },
            { type: "file_search_call" },
            { type: "url_context_call", arguments: { urls: ["https://alize.gen.tr/urun/a"] } },
            { type: "url_context_call", arguments: { urls: ["https://alize.gen.tr/urun/b"] } },
            {
              type: "url_context_result",
              result: [{ url: "https://alize.gen.tr/urun/a" }],
            },
            { type: "google_search_call", arguments: { queries: ["site:alize.gen.tr urun"] } },
          ],
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                subtotal_amount: null,
                vat_amount: null,
                total_amount: null,
                items: [
                  {
                    row_id: "1",
                    title: "Alize Puffy İplik",
                    brand: "Alize",
                    model: "PUFFY-310",
                    barcode: null,
                    variant: null,
                    size: null,
                    quantity: 1,
                    unit: "adet",
                    unit_price: 10,
                    category: "Tuhafiye",
                    short_description: null,
                    official_domain: "alize.gen.tr",
                    official_product_url: "https://alize.gen.tr/urun/puffy",
                    selected_image_url: null,
                    image_urls: [],
                  },
                ],
              }),
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const durum = await googleFaturaInteractionDurumOku("int_sayaclar_1", fetcher);
    expect(durum.durum).toBe("completed");
    if (durum.durum !== "completed") return;
    expect(durum.kullanim.fileSearchSayisi).toBe(2);
    expect(durum.kullanim.urlContextSayisi).toBe(2);
    expect(durum.kullanim.aramaSorguSayisi).toBe(1);
  });

  it("yerleşik @google/genai SDK retry motoru geçici 429 ve 503 hatalarını kurtarır, kalıcı 400 hatasında tekrar denemez", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-sdk-retry-key");

    let geciciDeneme = 0;
    const geciciFetcher = vi.fn(async () => {
      geciciDeneme += 1;
      if (geciciDeneme === 1) {
        return new Response(JSON.stringify({ error: { message: "Resource exhausted" } }), {
          status: 429,
          headers: { "Content-Type": "application/json", "Retry-After": "0" },
        });
      }
      if (geciciDeneme === 2) {
        return new Response(JSON.stringify({ error: { message: "Service unavailable" } }), {
          status: 503,
          headers: { "Content-Type": "application/json", "Retry-After": "0" },
        });
      }
      return new Response(
        JSON.stringify({ id: "int_kurtarildi_1", status: "in_progress" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const kurtarilan = await googleFaturaInteractionBaslat(
      "data:image/png;base64,iVBORw0KGgo=",
      geciciFetcher,
    );
    expect(kurtarilan.interactionId).toBe("int_kurtarildi_1");
    expect(geciciDeneme).toBe(3);

    let kaliciDeneme = 0;
    const kaliciFetcher = vi.fn(async () => {
      kaliciDeneme += 1;
      return new Response(JSON.stringify({ error: { message: "Invalid argument" } }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    await expect(
      googleFaturaInteractionBaslat("data:image/png;base64,iVBORw0KGgo=", kaliciFetcher),
    ).rejects.toThrow("OKUYUCU_CEVAP_VERMEDI");
    expect(kaliciDeneme).toBe(1);
  });

  it("interactions.get resmi usage.grounding_tool_count üzerinden arama sayısını ve aşım maliyetini hesaplar, interactions.delete uzak kaydı siler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-usage-key");

    let silmeMetodu = "";
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
      if (method === "DELETE") {
        silmeMetodu = method;
        return new Response("", { status: 200 });
      }
      return new Response(
        JSON.stringify({
          id: "int_altin_23",
          status: "completed",
          model: "gemini-3-flash-preview",
          usage: {
            total_input_tokens: 4500,
            total_output_tokens: 1800,
            total_thought_tokens: 600,
            total_tool_use_tokens: 900,
            total_tokens: 7800,
            grounding_tool_count: [{ type: "google_search", count: 23 }],
          },
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                subtotal_amount: 2400,
                vat_amount: 240,
                total_amount: 2640,
                items: [
                  {
                    row_id: "1",
                    title: "Alize Puffy El Örgü İpliği TR330006100519786457841326 1234567890 %10 iskonto 45 gün vade",
                    brand: "Alize",
                    model: "PUFFY-310",
                    barcode: "8697678065312",
                    variant: "Bal Köpüğü",
                    size: "100 g",
                    quantity: 20,
                    unit: "adet",
                    unit_price: 55.5,
                    category: "Tuhafiye",
                    short_description: "İlmekli yumuşak el örgü ipliği",
                    official_domain: "alize.gen.tr",
                    official_product_url: "https://alize.gen.tr/urunler/puffy-el-orgu-ipligi",
                    selected_image_url: "//alize.gen.tr/images/puffy-310.jpg",
                    image_urls: ["//alize.gen.tr/images/puffy-310.jpg"],
                  },
                  {
                    row_id: "2",
                    title: "Titiz Plastik Deterjan Hazneli Bulaşık Fırçası",
                    brand: "Titiz",
                    model: "TP-142",
                    barcode: null,
                    variant: "Mavi",
                    size: null,
                    quantity: 12,
                    unit: "adet",
                    unit_price: 42.25,
                    category: "Ev Gereçleri",
                    short_description: "Deterjan hazneli pratik fırça",
                    official_domain: "titizplastik.com",
                    official_product_url: null,
                    selected_image_url: "https://titizplastik.com/uploads/tp-142.jpg",
                    image_urls: ["https://titizplastik.com/uploads/tp-142.jpg"],
                  },
                  {
                    row_id: "3",
                    title: "Yerel Atölye Dökme Çamaşır Mandalı",
                    brand: null,
                    model: "YRL-01",
                    barcode: null,
                    variant: null,
                    size: null,
                    quantity: 5,
                    unit: "paket",
                    unit_price: 18,
                    category: "Ev Gereçleri",
                    short_description: null,
                    official_domain: null,
                    official_product_url: "https://firma.com/",
                    selected_image_url: null,
                    image_urls: [],
                  },
                ],
              }),
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const durum = await googleFaturaInteractionDurumOku("int_altin_23", fetcher);
    expect(durum.durum).toBe("completed");
    if (durum.durum !== "completed") return;

    expect(durum.kullanim.aramaSorguSayisi).toBe(23);
    expect(durum.kullanim.aramaUcretsizKota).toBe(GOOGLE_ARAMA_AYLIK_UCRETSIZ_KOTA);
    expect(durum.kullanim.aramaAsimMaliyetiUsd).toBe(Number((23 * GOOGLE_ARAMA_SORGU_BIRIM_USD).toFixed(6)));
    expect(durum.kullanim.tokenMaliyetiUsd).toBe(0.00945);
    expect(durum.kullanim.maliyet).toBe(0.00945);
    expect(durum.malBedeli).toBe(2400);
    expect(durum.kdvTutari).toBe(240);
    expect(durum.belgeToplami).toBe(2640);

    const satirlar = googleKartlariniSatirlaraCevir(durum.kartlar);
    expect(satirlar).toHaveLength(3);

    expect(satirlar[0].ad).toBe("Alize Puffy El Örgü İpliği");
    expect(satirlar[0].alisBirimFiyat).toBe(55.5);
    expect(satirlar[0].sonuc).toBe("kanitli");
    expect(satirlar[0].siteGorsel).toBe("https://alize.gen.tr/images/puffy-310.jpg");

    expect(satirlar[1].sonuc).toBe("kanitli");
    expect(satirlar[1].siteSayfa).toBe("https://titizplastik.com/uploads/tp-142.jpg");
    expect(satirlar[1].katalog?.kaynak).toBe("https://titizplastik.com/uploads/tp-142.jpg");

    expect(satirlar[2].sonuc).toBe("eksik");
    expect(satirlar[2].siteSayfa).toBe("");
    expect(satirlar[2].siteGorseller).toEqual([]);

    await googleFaturaInteractionSil("int_altin_23", fetcher);
    expect(silmeMetodu).toBe("DELETE");
  });

  it("gemini-4-hydrogen total_cached_tokens %95 indirimini uygular, araç tokenlarını çift saymaz ve arama aşımını net token maliyetine eklemez", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-cached-cost-key");

    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_hydrogen_cache_50",
          status: "completed",
          model: "gemini-4-hydrogen",
          usage: {
            total_input_tokens: 100_000,
            total_cached_tokens: 80_000,
            total_tool_use_tokens: 30_000,
            total_output_tokens: 12_000,
            total_thought_tokens: 8_000,
            total_tokens: 120_000,
            grounding_tool_count: [{ type: "google_search", count: 37 }],
          },
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                subtotal_amount: 10_000,
                vat_amount: null,
                total_amount: 12_000,
                items: [
                  {
                    row_id: "1",
                    title: "Korkmaz A1960 Tencere Seti",
                    brand: "Korkmaz",
                    model: "A1960",
                    barcode: null,
                    variant: null,
                    size: null,
                    quantity: 9,
                    unit: "adet",
                    unit_price: 1250,
                    category: "Mutfak",
                    short_description: "Paslanmaz çelik tencere seti",
                    official_domain: "korkmazstore.com.tr",
                    official_product_url: "https://www.korkmazstore.com.tr/a1960-tencere",
                    selected_image_url: "https://www.korkmazstore.com.tr/img/a1960.webp",
                    image_urls: ["https://www.korkmazstore.com.tr/img/a1960.webp"],
                  },
                ],
              }),
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const durum = await googleFaturaInteractionDurumOku("int_hydrogen_cache_50", fetcher);
    expect(durum.durum).toBe("completed");
    if (durum.durum !== "completed") return;

    const beklenenNetTokenMaliyeti = Number(
      ((20_000 * 1.5 + 80_000 * 0.075 + 20_000 * 7.5) / 1_000_000).toFixed(6),
    );
    expect(durum.kullanim.onbellekGirdiToken).toBe(80_000);
    expect(durum.kullanim.tokenMaliyetiUsd).toBe(beklenenNetTokenMaliyeti);
    expect(durum.kullanim.maliyet).toBe(beklenenNetTokenMaliyeti);
    expect(durum.kullanim.aramaUcretsizKota).toBe(5_000);
    expect(durum.kullanim.aramaAsimMaliyetiUsd).toBe(Number((37 * 0.014).toFixed(6)));

    const tutarlar = belgeTutarlariniCoz({
      belgeMalBedeli: durum.malBedeli,
      belgeKdvTutari: durum.kdvTutari,
      belgeToplami: durum.belgeToplami,
    });
    expect(tutarlar.kdvTutari).toBeNull();
    expect(tutarlar.odenecekToplam).toBe(12_000);
    expect(tutarlar.belgeToplami).toBe(12_000);
  });
});

describe("Kanıt adresi ve fail-closed telif kalkanı", () => {
  it("kök ana sayfayı, http adresini ve Google iç yönlendirmesini reddeder; seri alt sayfasını korur", () => {
    expect(kanonikUrunSayfasiUrl("https://firma.com/")).toBeNull();
    expect(kanonikUrunSayfasiUrl("http://alize.gen.tr/urun/puffy")).toBeNull();
    expect(kanonikUrunSayfasiUrl("https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc")).toBeNull();
    expect(kanonikUrunSayfasiUrl("https://www.alize.gen.tr/koleksiyon/puffy?utm_source=google")?.tamUrl).toBe(
      "https://www.alize.gen.tr/koleksiyon/puffy",
    );
  });
});

describe("Decisions API ile ürün görseli logo kararı", () => {
  type KararGovdesi = Parameters<UrunGorseliKararIstegi["decisions"]["create"]>[0];
  type KararSecenekleri = Parameters<UrunGorseliKararIstegi["decisions"]["create"]>[1];

  it("Seher Mensucat logosu döndüğünde (noul 0.08) görseli reddeder ve doğru isteği gönderir", async () => {
    const yakalananlar: Array<{ govde: KararGovdesi; secenekler?: KararSecenekleri }> = [];
    const create = vi.fn(async (govde: KararGovdesi, secenekler?: KararSecenekleri) => {
      yakalananlar.push({ govde, secenekler });
      return { answers: { gercek_urun_gorseli: { type: "noul", noul: 0.08 } } };
    });
    const istemci: UrunGorseliKararIstegi = { decisions: { create } };
    const bayt = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

    const sonuc = await gercekUrunGorseliMiDogrula({
      buffer: bayt,
      mimeType: "image/png",
      urunAdi: "Erkek Fanila",
      renk: "750 SİYAH",
      client: istemci,
    });

    expect(sonuc).toEqual({ gecerli: false, olasilik: 0.08, neden: "logo_veya_ikon" });
    expect(create).toHaveBeenCalledTimes(1);
    expect(yakalananlar[0]?.govde.api_version).toBe("v1beta");
    expect(yakalananlar[0]?.govde.model).toBe("gemini-decision-1");
    expect(yakalananlar[0]?.govde.questions.gercek_urun_gorseli.type).toBe("noul");
    expect(yakalananlar[0]?.govde.questions.gercek_urun_gorseli.instructions).toContain("HAYIR");
    expect(yakalananlar[0]?.govde.questions.gercek_urun_gorseli.instructions).toContain(
      "herhangi bir renk veya açıda",
    );
    expect(yakalananlar[0]?.govde.input[0]).toEqual({
      type: "image",
      data: bayt.toString("base64"),
      mime_type: "image/png",
    });
    expect(yakalananlar[0]?.govde.input[1]?.type).toBe("text");
    expect(yakalananlar[0]?.secenekler?.timeout_ms).toBe(12_000);
    expect(yakalananlar[0]?.secenekler?.fetch_options?.signal).toBeInstanceOf(AbortSignal);
  });

  it("gerçek ürün fotoğrafı döndüğünde (noul 0.94) görseli kabul eder ve takma ad aynı fonksiyondur", async () => {
    expect(urunGorseliLogoMuKarariVer).toBe(gercekUrunGorseliMiDogrula);
    const create = vi.fn(async () => ({
      answers: { gercek_urun_gorseli: { type: "noul", noul: 0.94 } },
    }));
    const istemci: UrunGorseliKararIstegi = { decisions: { create } };

    const sonuc = await urunGorseliLogoMuKarariVer({
      buffer: Buffer.from("gercek-urun-baytlari"),
      mimeType: "image/jpeg",
      client: istemci,
    });

    expect(sonuc).toEqual({ gecerli: true, olasilik: 0.94 });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("API hatasında console.warn basıp akışı kilitlemeden görseli geçer sayar", async () => {
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const create = vi.fn(async () => {
      throw new Error("503 gecici agu hatasi");
    });
    const istemci: UrunGorseliKararIstegi = { decisions: { create } };

    const sonuc = await gercekUrunGorseliMiDogrula({
      buffer: Buffer.from("urun-baytlari"),
      mimeType: "image/jpeg",
      apiKey: "unit-test-key",
      client: istemci,
    });

    expect(sonuc).toEqual({ gecerli: true, atlandi: true });
    expect(uyari).toHaveBeenCalled();
  });

  it("anahtar hiç yoksa ağa çıkmadan console.warn basıp atlandığını bildirir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_API_KEY", "");
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const sonuc = await gercekUrunGorseliMiDogrula({
      buffer: Buffer.from("urun-baytlari"),
      mimeType: "image/jpeg",
    });

    expect(sonuc).toEqual({ gecerli: true, atlandi: true });
    expect(uyari).toHaveBeenCalled();
  });

  it("beklenmedik cevap tipinde fail-open davranır ve logo kararını uydurmaz", async () => {
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const create = vi.fn(async () => ({
      answers: { gercek_urun_gorseli: { type: "noul", noul: "0.9" } },
    }));
    const istemci: UrunGorseliKararIstegi = { decisions: { create } };

    const sonuc = await gercekUrunGorseliMiDogrula({
      buffer: Buffer.from("urun-baytlari"),
      mimeType: "image/jpeg",
      client: istemci,
    });

    expect(sonuc).toEqual({ gecerli: true, atlandi: true });
    expect(uyari).toHaveBeenCalled();
  });
});

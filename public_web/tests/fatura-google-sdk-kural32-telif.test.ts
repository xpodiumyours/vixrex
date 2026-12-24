import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GEMINI_INTERACTIONS_REVIZYON,
  GOOGLE_ARAMA_AYLIK_UCRETSIZ_KOTA,
  GOOGLE_ARAMA_SORGU_BIRIM_USD,
  GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI,
  gercekUrunGorseliMiDogrula,
  googleFaturaInteractionBaslat,
  googleFaturaInteractionDurumOku,
  googleFaturaInteractionSil,
  urunGorseliLogoMuKarariVer,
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
  it("tek interactions.create çağrısında system_instruction, google_search, url_context ve Long Decode parametrelerini gönderir", async () => {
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
    );

    expect(sonuc).toEqual({ interactionId: "int_resmi_sdk_1", status: "in_progress" });
    expect(yakalananUrl).toBe("https://generativelanguage.googleapis.com/v1/interactions");
    expect(yakalananHeaders.get("x-goog-api-key")).toBe("unit-test-sdk-key");
    expect(yakalananHeaders.get("Api-Revision")).toBe(GEMINI_INTERACTIONS_REVIZYON);
    expect(yakalananGovde.background).toBe(true);
    expect(yakalananGovde.store).toBe(true);
    expect(typeof yakalananGovde.system_instruction).toBe("string");
    expect(yakalananGovde.generation_config).toEqual({ max_output_tokens: 262144 });
    expect(yakalananGovde.response_format).toEqual({
      type: "text",
      mime_type: "application/json",
      schema: GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI,
    });
    expect(yakalananGovde.tools).toEqual([
      { type: "google_search" },
      { type: "url_context" },
    ]);
    const istem = String(yakalananGovde.system_instruction ?? "");
    expect(istem).not.toContain("file_search");
    expect(istem).not.toContain("site:<official_domain>");
    expect(istem).toContain("url_context");
    expect(istem).toContain("google_search");
    expect(istem).toContain("ana gerçek ürün fotoğrafını al");
  });

  it("steps içindeki url_context_call ve google_search_call adımları kullanım sayaçlarına yazılır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-sayac-key");
    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_sayaclar_1",
          status: "completed",
          model: "gemini-4-hydrogen",
          usage: {
            total_input_tokens: 1000,
            total_output_tokens: 500,
            total_thought_tokens: 0,
            total_tool_use_tokens: 0,
            total_tokens: 1500,
          },
          steps: [
            { type: "url_context_call", arguments: { urls: ["https://alize.gen.tr/urun/a"] } },
            { type: "url_context_call", arguments: { urls: ["https://alize.gen.tr/urun/b"] } },
            {
              type: "url_context_result",
              result: [{ url: "https://alize.gen.tr/urun/a" }],
            },
            { type: "google_search_call", arguments: { queries: ["Alize Puffy resmi urun"] } },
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
    expect(yakalananlar[0]?.govde.model).toBe("gemini-decision-2");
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

  it("API hatasında console.warn basıp doğrulanmamış görseli taslakta tutmak için reddeder", async () => {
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

    expect(sonuc).toMatchObject({ gecerli: false, neden: "dogrulama_hatasi" });
    expect(uyari).toHaveBeenCalled();
  });

  it("anahtar hiç yoksa, istemci eksikse veya görsel baytı boşsa fail-closed davranıp görseli taslak kapısına bırakır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_API_KEY", "");
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const anahtarsiz = await gercekUrunGorseliMiDogrula({
      buffer: Buffer.from("urun-baytlari"),
      mimeType: "image/jpeg",
    });
    expect(anahtarsiz).toMatchObject({ gecerli: false, neden: "dogrulama_hatasi" });

    const bosBayt = await gercekUrunGorseliMiDogrula({
      buffer: Buffer.alloc(0),
      mimeType: "image/jpeg",
      apiKey: "unit-test-key",
    });
    expect(bosBayt).toMatchObject({ gecerli: false, neden: "dogrulama_hatasi" });

    const istemcisiz = await gercekUrunGorseliMiDogrula({
      buffer: Buffer.from("urun-baytlari"),
      mimeType: "image/jpeg",
      client: {} as UrunGorseliKararIstegi,
    });
    expect(istemcisiz).toMatchObject({ gecerli: false, neden: "dogrulama_hatasi" });
    expect(uyari).toHaveBeenCalledTimes(3);
  });

  it("GEMINI_API_TIER=free ayarlandığında Paid Tier kalkanı fatura anahtarını kapatır ve veri gönderimini reddeder", async () => {
    const { faturaPaidTierUygunMu, faturaPrizAnahtari } = await import("@/lib/faturaPrizAyarlari");
    vi.stubEnv("GEMINI_API_KEY", "paid-kontrol-anahtari");
    vi.stubEnv("GEMINI_API_TIER", "free");

    expect(faturaPaidTierUygunMu()).toBe(false);
    expect(faturaPrizAnahtari()).toBe("");
    await expect(
      googleFaturaInteractionBaslat("data:image/png;base64,iVBORw0KGgo="),
    ).rejects.toThrow("OKUYUCU_HAZIR_DEGIL");

    vi.stubEnv("GEMINI_API_TIER", "paid");
    expect(faturaPaidTierUygunMu()).toBe(true);
    expect(faturaPrizAnahtari()).toBe("paid-kontrol-anahtari");
  });

  it("beklenmedik cevap tipinde fail-closed davranır ve doğrulanamayan görseli taslakta bırakır", async () => {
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

    expect(sonuc).toMatchObject({ gecerli: false, neden: "dogrulama_hatasi" });
    expect(uyari).toHaveBeenCalled();
  });
});

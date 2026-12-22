import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KayitliIslem, SahipDurumu } from "@/lib/faturaIslemOku";

const ISLEM_ID = "88888888-4444-4888-8888-111111111111";

const mocks = vi.hoisted(() => ({
  islemKaydet: vi.fn(),
  islemiYukle: vi.fn(),
  taslakHazirla: vi.fn(),
  arkaPlanGerekliMi: vi.fn(),
  kiraAl: vi.fn(),
  kiraBirak: vi.fn(),
  urunKaydet: vi.fn(),
  satirDogrula: vi.fn(),
  katalogUygula: vi.fn(),
  gorselAktar: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("next/server")>();
  return { ...gercek, after: vi.fn() };
});

vi.mock("@/lib/faturaIslemKaydi", () => ({ islemKaydet: mocks.islemKaydet }));

vi.mock("@/lib/faturaIslemOku", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/faturaIslemOku")>();
  return { ...gercek, islemiYukle: mocks.islemiYukle };
});

vi.mock("@/lib/faturaUrunBaglantisi", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/faturaUrunBaglantisi")>();
  return { ...gercek, faturaUrununuKaydet: mocks.urunKaydet, satiriDogrula: mocks.satirDogrula };
});

vi.mock("@/lib/faturaUrunHazirlama", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/faturaUrunHazirlama")>();
  return {
    ...gercek,
    kayitliFaturaKatalogunuUygula: mocks.katalogUygula,
    faturaUrunGorselleriniAktar: mocks.gorselAktar,
  };
});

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

import { faturaSiteHaritasiAktifMi, faturaYedekAramaAktifMi } from "@/lib/faturaPrizAyarlari";
import { arkaPlanFaturaSonucunuAl, faturayiArkaPlanaGonder } from "@/lib/faturaArkaPlanIslemi";

describe("Paket B harita kilidi varsayilanlari", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("site haritasi varsayilan acik, yedek arama varsayilan kilitlidir", () => {
    delete process.env.GEMINI_FATURA_SITEMAP_AKTIF;
    delete process.env.GEMINI_FATURA_YEDEK_ARAMA_AKTIF;
    expect(faturaSiteHaritasiAktifMi()).toBe(true);
    expect(faturaYedekAramaAktifMi()).toBe(false);
  });

  it("site haritasi yalniz acikca 0 verilince kapanir, yedek arama yalniz 1 verilince acilir", () => {
    vi.stubEnv("GEMINI_FATURA_SITEMAP_AKTIF", "0");
    vi.stubEnv("GEMINI_FATURA_YEDEK_ARAMA_AKTIF", "1");
    expect(faturaSiteHaritasiAktifMi()).toBe(false);
    expect(faturaYedekAramaAktifMi()).toBe(true);
  });
});

function jsonYanit(govde: Record<string, unknown>): Response {
  return new Response(JSON.stringify(govde), { status: 200, headers: { "Content-Type": "application/json" } });
}

const SITEMAP_XML = `<urlset>
  <url>
    <loc>https://www.hisar.com.tr/milano-catal-kasik</loc>
    <image:loc>https://hisar.tsoftcdn.com/img/milano-1000x1000.jpg</image:loc>
  </url>
</urlset>`;

const ADIM1_METNI = JSON.stringify({
  subtotal_amount: 3000,
  vat_amount: 600,
  total_amount: 3600,
  manufacturers: [{ brand: "Hisar", official_domain: "shop.hisar.com.tr" }],
  items: [
    {
      row_id: "1", title: "Hisar Milano Catal Kasik Seti", brand: "Hisar", model: "MLN-84", barcode: null,
      variant: null, size: null, quantity: 2, unit: "Set", unit_price: 987.65, category: "Sofra",
      short_description: "Paslanmaz celik", official_domain: "shop.hisar.com.tr",
    },
    {
      row_id: "2", title: "Hisar Optima Cay Takimi", brand: "Hisar", model: "OPT-01", barcode: null,
      variant: null, size: null, quantity: 10, unit: "Adet", unit_price: 143.21, category: "Mutfak",
      short_description: "Porselen", official_domain: "shop.hisar.com.tr",
    },
  ],
});

const YEDEK_ARAMA_METNI = JSON.stringify({
  subtotal_amount: null,
  vat_amount: null,
  total_amount: null,
  items: [{
    row_id: "2", title: "Hisar Optima Cay Takimi", brand: "Hisar", model: "OPT-01", barcode: null,
    variant: null, size: null, quantity: 10, unit: "Adet", unit_price: 143.21, category: "Mutfak",
    short_description: "Porselen",
    official_domain: "hisar.com.tr",
    official_product_url: "https://www.hisar.com.tr/optima-cay-takimi",
    selected_image_url: "https://hisar.tsoftcdn.com/img/optima-1000x1000.jpg",
    image_urls: ["https://hisar.tsoftcdn.com/img/optima-1000x1000.jpg"],
  }],
});

function fetchKur(interactionIstekleri: Array<Record<string, unknown>>) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();

    if (url.endsWith("/robots.txt")) {
      return new Response("Sitemap: https://www.hisar.com.tr/products.xml\n", { status: 200 });
    }
    if (url === "https://www.hisar.com.tr/products.xml") {
      return new Response(SITEMAP_XML, { status: 200, headers: { "content-type": "application/xml" } });
    }
    if (method === "DELETE") return new Response("", { status: 200 });
    if (method === "POST" && url.endsWith("/interactions")) {
      const govde =
        input instanceof Request
          ? ((await input.clone().json()) as Record<string, unknown>)
          : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
      interactionIstekleri.push(govde);
      return jsonYanit({ id: `int_step_${interactionIstekleri.length}`, status: "in_progress" });
    }

    const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
    if (id === "int_step_1") {
      return jsonYanit({
        id,
        status: "completed",
        model: "gemini-4-hydrogen",
        usage: { total_input_tokens: 2000, total_output_tokens: 500, total_tokens: 2500, grounding_tool_count: [{ type: "google_search", count: 2 }] },
        outputs: [{ type: "text", text: ADIM1_METNI }],
      });
    }
    if (id === "int_step_2") {
      return jsonYanit({
        id,
        status: "completed",
        model: "gemini-4-hydrogen",
        usage: { total_input_tokens: 1500, total_output_tokens: 100, total_tokens: 1600 },
        outputs: [{ type: "text", text: JSON.stringify({ matches: [{ row_id: "1", sira_no: 1 }] }) }],
      });
    }
    return jsonYanit({
      id,
      status: "completed",
      model: "gemini-4-hydrogen",
      usage: { total_input_tokens: 1000, total_output_tokens: 300, total_tokens: 1300, grounding_tool_count: [{ type: "google_search", count: 1 }] },
      outputs: [{ type: "text", text: YEDEK_ARAMA_METNI }],
    });
  });
}

function bellekliAdmin() {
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
      if (tablo !== "invoice_jobs") {
        const bos: Record<string, unknown> = {};
        bos.select = () => bos;
        bos.eq = () => bos;
        bos.maybeSingle = async () => ({ data: null, error: null });
        return bos;
      }
      let bekleyen: Record<string, unknown> | null = null;
      const eqFiltreler: Array<[string, unknown]> = [];
      const isFiltreler: Array<[string, unknown]> = [];
      const z: Record<string, unknown> = {};
      z.select = () => z;
      z.eq = (k: string, v: unknown) => {
        eqFiltreler.push([k, v]);
        return z;
      };
      z.is = (k: string, v: unknown) => {
        isFiltreler.push([k, v]);
        return z;
      };
      z.insert = (veri: Record<string, unknown>) => {
        kayit = {
          id: ISLEM_ID,
          store_id: String(veri.store_id ?? "store-1"),
          document_fingerprint: String(veri.document_fingerprint ?? "fp-1"),
          status: String(veri.status ?? "inceleme"),
          ingest_complete: false,
          discovery_state: { ...((veri.discovery_state as Record<string, unknown>) ?? {}) },
        };
        return { select: () => ({ single: async () => ({ data: { id: ISLEM_ID }, error: null }) }) };
      };
      z.update = (veri: Record<string, unknown>) => {
        bekleyen = veri;
        return z;
      };
      const uygula = () => {
        if (!bekleyen || !kayit) return false;
        const veri = bekleyen;
        bekleyen = null;
        for (const [alan, deger] of eqFiltreler) {
          if (alan === "id" && kayit.id !== deger) return false;
          if (alan === "store_id" && kayit.store_id !== deger) return false;
          if (alan === "ingest_complete" && kayit.ingest_complete !== deger) return false;
          if (alan.startsWith("discovery_state->>")) {
            const k = alan.slice("discovery_state->>".length);
            if (String(kayit.discovery_state[k] ?? "") !== String(deger ?? "")) return false;
          }
        }
        for (const [alan, deger] of isFiltreler) {
          if (alan.startsWith("discovery_state->>") && deger === null) {
            const k = alan.slice("discovery_state->>".length);
            if (kayit.discovery_state[k] !== undefined && kayit.discovery_state[k] !== null) return false;
          }
        }
        kayit = {
          ...kayit,
          status: typeof veri.status === "string" ? veri.status : kayit.status,
          discovery_state: veri.discovery_state ? { ...(veri.discovery_state as Record<string, unknown>) } : kayit.discovery_state,
        };
        return true;
      };
      z.maybeSingle = async () => {
        if (bekleyen) return { data: uygula() && kayit ? { id: kayit.id } : null, error: null };
        return { data: kayit ? { ...kayit, discovery_state: { ...kayit.discovery_state } } : null, error: null };
      };
      z.then = (ok: never, err: never) => {
        if (bekleyen) return Promise.resolve({ data: uygula() && kayit ? [{ id: kayit.id }] : null, error: null }).then(ok, err);
        return Promise.resolve({ data: kayit, error: null }).then(ok, err);
      };
      return z;
    },
  };

  return admin as unknown as SupabaseClient & { kaydiOku: () => typeof kayit };
}

describe("Paket B yedek arama kilidi uctan uca", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.islemKaydet.mockResolvedValue(ISLEM_ID);
    mocks.islemiYukle.mockResolvedValue({
      islemKimligi: ISLEM_ID,
      durum: "inceleme",
      tedarikci: "Hisar",
      tedarikciVergiNo: "",
      tedarikciAdres: "",
      tedarikciSite: "hisar.com.tr",
      belgeAdedi: 1,
      belgeToplami: 3600,
      belgeUyarisi: null,
      belge: { belgeTuru: "fatura", belgeNo: "1", belgeTarihi: null, malBedeli: 3000, kdvTutari: 600, indirimTutari: null, odenecekToplam: 3600 },
      satirlar: [
        {
          satirId: "line-1",
          hamSatir: "Hisar Milano",
          model: "MLN-84",
          ad: "Milano",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "Hisar",
          adet: 2,
          birim: "Set",
          alisBirimFiyat: 987.65,
          satirToplam: 1975.3,
          guven: 1,
          sonuc: "tamam",
          katalog: null,
          sahipDurumu: null,
          urunId: null,
          birlestirmeAdayi: null,
          siteSayfa: "https://www.hisar.com.tr/milano",
        },
      ],
    });
    mocks.arkaPlanGerekliMi.mockResolvedValue(false);
    mocks.kiraAl.mockResolvedValue({ alindi: false, token: "t" });
    mocks.kiraBirak.mockResolvedValue(undefined);
    mocks.taslakHazirla.mockResolvedValue({ tamam: true, islemKimligi: ISLEM_ID });
    mocks.katalogUygula.mockResolvedValue(null);
    mocks.gorselAktar.mockResolvedValue({ urunGorselleri: [], gorselDurumu: "", gorselKaynaklari: [] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("yedek arama varsayilan kilitliyken google_search yedek etkilesimi acilmaz, satirlar kayipsiz taslaga kaydedilir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-harita-kilidi");
    delete process.env.GEMINI_FATURA_YEDEK_ARAMA_AKTIF;
    const admin = bellekliAdmin();
    const interactionIstekleri: Array<Record<string, unknown>> = [];
    vi.stubGlobal("fetch", fetchKur(interactionIstekleri));

    await faturayiArkaPlanaGonder(admin, "store-1", "fp-kilit", "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);

    expect(interactionIstekleri).toHaveLength(2);
    expect(interactionIstekleri.some((istek) => JSON.stringify(istek.tools ?? "").includes("url_context"))).toBe(false);
    expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBeUndefined();
    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0]?.[0];
    expect(kaydedilen.satirlar).toHaveLength(2);
    expect(kaydedilen.satirlar[0].siteSayfa).toBe("https://www.hisar.com.tr/milano-catal-kasik");
    expect(kaydedilen.satirlar[1].model).toBe("OPT-01");
    expect(kaydedilen.satirlar[1].adet).toBe(10);
    expect(kaydedilen.satirlar[1].alisBirimFiyat).toBe(143.21);
    expect(kaydedilen.satirlar[1].siteSayfa).toBe("");
  });

  it("uretici sitesinde site haritasi olmadiginda varsayilan kilitli modda interactions.create cagi sayisi 1 kalir ve satirlar taslaga kaydedilir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-harita-yok");
    delete process.env.GEMINI_FATURA_YEDEK_ARAMA_AKTIF;
    const admin = bellekliAdmin();
    const interactionIstekleri: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (url.endsWith("/robots.txt") || url.includes("products.xml")) {
          return new Response("Not Found", { status: 404 });
        }
        if (method === "DELETE") return new Response("", { status: 200 });
        if (method === "POST" && url.endsWith("/interactions")) {
          const govde =
            input instanceof Request
              ? ((await input.clone().json()) as Record<string, unknown>)
              : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          interactionIstekleri.push(govde);
          return jsonYanit({ id: `int_step_${interactionIstekleri.length}`, status: "in_progress" });
        }
    const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
    if (interactionIstekleri.length === 1) {
      return jsonYanit({
        id,
        status: "completed",
        model: "gemini-4-hydrogen",
        usage: { total_input_tokens: 2000, total_output_tokens: 500, total_tokens: 2500, grounding_tool_count: [] },
        outputs: [{ type: "text", text: ADIM1_METNI }],
      });
    }
    return jsonYanit({
      id,
      status: "completed",
      model: "gemini-4-hydrogen",
      usage: { total_input_tokens: 1000, total_output_tokens: 300, total_tokens: 1300, grounding_tool_count: [{ type: "google_search", count: 1 }] },
      outputs: [{ type: "text", text: YEDEK_ARAMA_METNI }],
    });
      }),
    );

    await faturayiArkaPlanaGonder(admin, "store-1", "fp-harita-yok", "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);

    expect(interactionIstekleri).toHaveLength(1);
    expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBeUndefined();
    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0]?.[0];
    expect(kaydedilen.satirlar).toHaveLength(2);
  });

  it("site haritasi 404 oldugunda GEMINI_FATURA_YEDEK_ARAMA_AKTIF=1 iken yedek arama baslatilir ve interactions.create sayisi 2 olur", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-harita-yok-acik");
    vi.stubEnv("GEMINI_FATURA_YEDEK_ARAMA_AKTIF", "1");
    const admin = bellekliAdmin();
    const interactionIstekleri: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (url.endsWith("/robots.txt") || url.includes("products.xml")) {
          return new Response("Not Found", { status: 404 });
        }
        if (method === "DELETE") return new Response("", { status: 200 });
        if (method === "POST" && url.endsWith("/interactions")) {
          const govde =
            input instanceof Request
              ? ((await input.clone().json()) as Record<string, unknown>)
              : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          interactionIstekleri.push(govde);
          return jsonYanit({ id: `int_step_${interactionIstekleri.length}`, status: "in_progress" });
        }
    const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
    if (interactionIstekleri.length === 1) {
      return jsonYanit({
        id,
        status: "completed",
        model: "gemini-4-hydrogen",
        usage: { total_input_tokens: 2000, total_output_tokens: 500, total_tokens: 2500, grounding_tool_count: [] },
        outputs: [{ type: "text", text: ADIM1_METNI }],
      });
    }
    return jsonYanit({
      id,
      status: "completed",
      model: "gemini-4-hydrogen",
      usage: { total_input_tokens: 1000, total_output_tokens: 300, total_tokens: 1300, grounding_tool_count: [{ type: "google_search", count: 1 }] },
      outputs: [{ type: "text", text: YEDEK_ARAMA_METNI }],
    });
      }),
    );

    await faturayiArkaPlanaGonder(admin, "store-1", "fp-harita-yok-acik", "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBe("yedek_arama");
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);

    expect(interactionIstekleri).toHaveLength(2);
    const yedekIstek = interactionIstekleri[1];
    expect(JSON.stringify(yedekIstek.tools ?? "")).toContain("google_search");
    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0]?.[0];
    expect(kaydedilen.satirlar).toHaveLength(2);
  });

  it("GEMINI_FATURA_YEDEK_ARAMA_AKTIF=1 iken yedek arama etkilesimi kirilmadan devreye girer ve satir kaydedilir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-harita-kilidi");
    vi.stubEnv("GEMINI_FATURA_YEDEK_ARAMA_AKTIF", "1");
    const admin = bellekliAdmin();
    const interactionIstekleri: Array<Record<string, unknown>> = [];
    vi.stubGlobal("fetch", fetchKur(interactionIstekleri));

    await faturayiArkaPlanaGonder(admin, "store-1", "fp-acik", "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);

    expect(interactionIstekleri).toHaveLength(3);
    expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBe("yedek_arama");
    const yedekIstek = interactionIstekleri[2];
    expect(JSON.stringify(yedekIstek.tools ?? "")).toContain("google_search");
    expect(JSON.stringify(yedekIstek.tools ?? "")).toContain("url_context");
    expect(JSON.stringify(yedekIstek.input ?? "")).toContain("OPT-01");
    expect(JSON.stringify(yedekIstek.input ?? "")).not.toContain("MLN-84");

    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);

    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0]?.[0];
    expect(kaydedilen.satirlar).toHaveLength(2);
    expect(kaydedilen.satirlar[1].siteSayfa).toBe("https://www.hisar.com.tr/optima-cay-takimi");
  });
});

const jobId = "11111111-1111-4111-8111-111111111111";

function faturaOrnegi(count = 1): KayitliIslem {
  return {
    islemKimligi: jobId, durum: "inceleme", tedarikci: "Firma", tedarikciVergiNo: "", tedarikciAdres: "", tedarikciSite: "",
    belgeAdedi: 2, belgeToplami: 200, belgeUyarisi: null,
    belge: { belgeTuru: "fatura", belgeNo: "1", belgeTarihi: null, malBedeli: 200, kdvTutari: null, indirimTutari: null, odenecekToplam: 200 },
    satirlar: Array.from({ length: count }, (_, i) => ({
      satirId: `line-${i}`, hamSatir: "Urun 2 100", model: `M${i}`, ad: "Urun", barkod: "", varyant: "", beden: "", marka: "",
      adet: 2, birim: "adet", alisBirimFiyat: 100, satirToplam: 200, guven: 1, sonuc: "eksik", katalog: null,
      sahipDurumu: null, urunId: null, birlestirmeAdayi: null,
    })),
  };
}

function taslakIstemcisi(kayit = faturaOrnegi()) {
  const urunler: Array<{ id: string; is_visible: boolean; fatura_kanit: Record<string, unknown>; image_urls: string[] }> = [];
  let discoveryState: Record<string, unknown> = structuredClone(kayit.aramaDurumu ?? {}) as Record<string, unknown>;
  const from = vi.fn((tablo: string) => {
    const filtreler = new Map<string, unknown>();
    let guncelleme: Record<string, unknown> | null = null;
    const q = {
      select: () => q,
      eq: (anahtar: string, deger: unknown) => {
        filtreler.set(anahtar, deger);
        return q;
      },
      is: (anahtar: string, deger: unknown) => {
        filtreler.set(anahtar, deger);
        return q;
      },
      in: (anahtar: string, deger: unknown) => {
        filtreler.set(anahtar, deger);
        return q;
      },
      update: (deger: Record<string, unknown>) => {
        guncelleme = deger;
        return q;
      },
      maybeSingle: async () => {
        if (tablo === "invoice_jobs") {
          return {
            data: filtreler.get("store_id") === "store"
              ? { id: "job-1", same_purchase_of: null, discovery_state: discoveryState }
              : null,
            error: null,
          };
        }
        if (tablo === "stores") {
          return { data: filtreler.get("id") === "store" ? { id: "store", edit_token: "edit", name: "Magaza" } : null, error: null };
        }
        const satir = kayit.satirlar.find((row) => row.satirId === filtreler.get("id"));
        if (guncelleme && satir && !satir.sahipDurumu && !satir.urunId) {
          satir.sahipDurumu = guncelleme.owner_state as SahipDurumu;
        }
        return { data: satir ? { owner_state: satir.sahipDurumu, product_id: satir.urunId } : null, error: null };
      },
      then: (coz: (deger: unknown) => unknown) => {
        if (tablo === "invoice_jobs" && guncelleme?.discovery_state && typeof guncelleme.discovery_state === "object") {
          discoveryState = structuredClone(guncelleme.discovery_state) as Record<string, unknown>;
        }
        return Promise.resolve(coz({ data: tablo === "products" ? urunler : null, error: null }));
      },
    };
    return q;
  });
  mocks.satirDogrula.mockImplementation(async (_admin, _store, kimlik) => {
    const satir = kayit.satirlar[kimlik.satirSirasi];
    return {
      satirId: satir.satirId, sonuc: satir.sonuc, urunId: satir.urunId, katalog: satir.katalog,
      izinliGorseller: new Set(), alisBirimFiyati: satir.alisBirimFiyat,
    };
  });
  mocks.urunKaydet.mockImplementation(async (_admin, args) => {
    const satir = kayit.satirlar.find((row) => row.satirId === args.satirId)!;
    satir.urunId = `product-${satir.satirId}`;
    urunler.push({ id: satir.urunId, is_visible: false, fatura_kanit: args.kanit, image_urls: [] });
    return { durum: "kaydedildi", id: satir.urunId, created: true, kayit: "yeni" };
  });
  mocks.islemiYukle.mockImplementation(async () => ({
    ...structuredClone(kayit),
    aramaDurumu: structuredClone(discoveryState) as KayitliIslem["aramaDurumu"],
  }));
  return { admin: { from } as unknown as SupabaseClient, kayit };
}

describe("Paket B uretici site haritasi uyumluluk mesaji", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.katalogUygula.mockResolvedValue(null);
    mocks.gorselAktar.mockResolvedValue({ urunGorselleri: [], gorselDurumu: "", gorselKaynaklari: [] });
  });

  it("gorselsiz taslakta hatayi VixRex'e degil ureticinin eski web altyapisina baglar ve esnafa foto ekleme yolunu gosterir", async () => {
    const c = taslakIstemcisi();
    mocks.gorselAktar.mockResolvedValue({ urunGorselleri: [], gorselDurumu: "gorsel-yok", gorselKaynaklari: [] });
    const gercek = await vi.importActual<typeof import("@/lib/faturaOtomatikTaslakKaydi")>(
      "@/lib/faturaOtomatikTaslakKaydi",
    );
    const yanit = await gercek.faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));
    expect(yanit.otomatikTaslakRaporu).toMatchObject({ kaydedildi: 1, gorselsiz: 1 });
    expect(yanit.taslakKayitUyarisi).toContain(
      "1 fatura satırı taslağa aktarıldı; ürün aldığınız üretici firmanın web sitesi güncel dijital katalog (Site Haritası) teknolojisiyle uyumlu olmadığı için resmî ürün görseli otomatik çekilemedi. Telefonunuzdan fotoğraf ekleyerek yayınlayabilirsiniz.",
    );
  });
});

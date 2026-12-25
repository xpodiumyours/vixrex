import { gzipSync } from "node:zlib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ISLEM_ID = "88888888-4444-4888-8888-111111111111";

const mocks = vi.hoisted(() => ({
  islemKaydet: vi.fn(),
  islemiYukle: vi.fn(),
  taslakHazirla: vi.fn(),
  arkaPlanGerekliMi: vi.fn(),
  kiraAl: vi.fn(),
  kiraBirak: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("next/server")>();
  return { ...gercek, after: vi.fn() };
});

vi.mock("@/lib/faturaIslemKaydi", () => ({
  islemKaydet: mocks.islemKaydet,
}));

vi.mock("@/lib/faturaIslemOku", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/faturaIslemOku")>();
  return { ...gercek, islemiYukle: mocks.islemiYukle };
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

import {
  TOPLAM_MAKS_HARITA_KAYDI,
  eslesenHaritaKayitlariniJsonLdIleZenginlestir,
  kokAlanAdi,
  siteHaritasiEslestirmeMetni,
  ureticiSiteHaritalariniTopla,
} from "@/lib/faturaSiteHaritasi";
import {
  faturaSiteHaritasiAktifMi,
  googleFaturaAdim1YanitiniAyristir,
} from "@/lib/faturaPriz";
import {
  arkaPlanFaturaSonucunuAl,
  faturayiArkaPlanaGonder,
} from "@/lib/faturaArkaPlanIslemi";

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

describe("Fatura 2 adımlı site haritası hattı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.islemKaydet.mockResolvedValue(ISLEM_ID);
    mocks.islemiYukle.mockResolvedValue(null);
    mocks.arkaPlanGerekliMi.mockResolvedValue(false);
    mocks.kiraAl.mockResolvedValue({ alindi: false, token: "t" });
    mocks.kiraBirak.mockResolvedValue(undefined);
    mocks.taslakHazirla.mockResolvedValue({ tamam: true, islemKimligi: ISLEM_ID });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("dış CDN fotoğraflarını korur, alt alan adı simetrisini (shop.hisar.com.tr <-> www.hisar.com.tr) çözer ve product alt haritalarını önceliklendirir", async () => {
    expect(kokAlanAdi("shop.hisar.com.tr")).toBe("hisar.com.tr");
    expect(kokAlanAdi("www.alize.gen.tr")).toBe("alize.gen.tr");
    expect(kokAlanAdi("marka1.myshopify.com")).toBe("marka1.myshopify.com");
    expect(kokAlanAdi("marka2.ikas.shop")).toBe("marka2.ikas.shop");

    const gzHarita = gzipSync(
      Buffer.from(
        `<urlset>
          <url>
            <loc>https://www.hisar.com.tr/hisar-16-parca-granit-set</loc>
            <image:loc>https://hisar.tsoftcdn.com/Data/UrunResimleri/buyuk/granit-1.jpg?v=2</image:loc>
            <image:loc>https://hisar.tsoftcdn.com/Data/UrunResimleri/buyuk/logo.svg</image:loc>
            <image:loc>//cdn.myikas.com/images/hisar/granit-2_1080.webp</image:loc>
          </url>
        </urlset>`,
        "utf8",
      ),
    );

    const fetcher = vi.fn(async (input: string) => {
      if (input === "https://shop.hisar.com.tr/robots.txt") return new Response("", { status: 404 });
      if (input === "https://hisar.com.tr/robots.txt") {
        return new Response("User-agent: *\nSitemap: https://www.hisar.com.tr/sitemap.xml\n", { status: 200 });
      }
      if (input === "https://www.hisar.com.tr/sitemap.xml") {
        const diger = Array.from({ length: 6 }, (_, i) => `<sitemap><loc>https://www.hisar.com.tr/xml/blog-${i}.xml</loc></sitemap>`).join("");
        return new Response(
          `<sitemapindex>${diger}<sitemap><loc>https://www.hisar.com.tr/xml/sitemap/product.xml.gz</loc></sitemap></sitemapindex>`,
          { status: 200, headers: { "content-type": "application/xml" } },
        );
      }
      if (input.endsWith("/xml/sitemap/product.xml.gz")) {
        return new Response(gzHarita, { status: 200, headers: { "content-type": "application/gzip" } });
      }
      return new Response("<urlset></urlset>", { status: 200, headers: { "content-type": "application/xml" } });
    });

    const kayitlar = await ureticiSiteHaritalariniTopla({
      alanAdlari: ["shop.hisar.com.tr"],
      fetcher,
      resolveHost: async () => ["93.184.216.34"],
    });

    expect(fetcher.mock.calls.some(([u]) => String(u).includes("blog-"))).toBe(false);
    expect(kayitlar).toHaveLength(1);
    expect(kayitlar[0]).toEqual({
      n: 1,
      d: "hisar.com.tr",
      u: "https://www.hisar.com.tr/hisar-16-parca-granit-set",
      i: [
        "https://hisar.tsoftcdn.com/Data/UrunResimleri/buyuk/granit-1.jpg?v=2",
        "https://cdn.myikas.com/images/hisar/granit-2_1080.webp",
      ],
    });
    expect(siteHaritasiEslestirmeMetni(kayitlar)).toBe(
      "1 | https://www.hisar.com.tr/hisar-16-parca-granit-set | https://hisar.tsoftcdn.com/Data/UrunResimleri/buyuk/granit-1.jpg?v=2",
    );
  });

  it("çok markalı dev kataloglarda küresel 2.000 kayıt tavanını aşmaz ve çok kiracılı alt alanları ayırır", async () => {
    const bloklar = (alan: string, adet: number) =>
      Array.from({ length: adet }, (_, idx) =>
        `<url><loc>https://${alan}/urun-${idx}</loc><image:loc>https://cdn.myikas.com/${alan}/${idx}.webp</image:loc></url>`,
      ).join("");

    const fetcher = vi.fn(async (input: string) => {
      if (input.endsWith("/robots.txt")) return new Response("", { status: 404 });
      if (input.includes("marka1.com.tr")) return new Response(`<urlset>${bloklar("marka1.com.tr", 1400)}</urlset>`, { status: 200 });
      return new Response(`<urlset>${bloklar("marka2.com.tr", 1400)}</urlset>`, { status: 200 });
    });

    const kayitlar = await ureticiSiteHaritalariniTopla({
      alanAdlari: ["marka1.com.tr", "marka2.com.tr"],
      fetcher,
      resolveHost: async () => ["93.184.216.34"],
    });

    expect(kayitlar.length).toBeLessThanOrEqual(TOPLAM_MAKS_HARITA_KAYDI);
    expect(kokAlanAdi("a.myideasoft.com")).toBe("a.myideasoft.com");
    expect(kokAlanAdi("b.myideasoft.com")).toBe("b.myideasoft.com");
    expect(kokAlanAdi("a.myikas.com")).toBe("a.myikas.com");
  });

  it("SSRF özel IP yönlendirmelerini, XXE ve HTML/WAF yanıtlarını reddeder", async () => {
    const fetcher = vi.fn(async (input: string) => {
      if (input.includes("ozel.com/robots.txt")) return new Response("", { status: 404 });
      if (input.includes("ozel.com/sitemap.xml")) {
        return new Response(null, { status: 302, headers: { location: "https://127.0.0.1/secret.xml" } });
      }
      if (input.includes("xxe.com/robots.txt")) return new Response("", { status: 404 });
      if (input.includes("xxe.com/sitemap.xml")) {
        return new Response("<!DOCTYPE x [<!ENTITY a SYSTEM 'file:///etc/passwd'>]><urlset></urlset>", { status: 200 });
      }
      return new Response("<html>WAF</html>", { status: 200, headers: { "content-type": "text/html" } });
    });

    const kayitlar = await ureticiSiteHaritalariniTopla({
      alanAdlari: ["127.0.0.1", "ozel.com", "xxe.com", "waf.com"],
      fetcher,
      resolveHost: async (h) => (h === "127.0.0.1" ? ["127.0.0.1"] : ["93.184.216.34"]),
    });

    expect(kayitlar).toEqual([]);
  });

  it("Adım 1 markasız satırda brand alanını null korur (tek marka ezmez) ve Kural 32 sırlarını kazır", () => {
    const sonuc = googleFaturaAdim1YanitiniAyristir(
      JSON.stringify({
        subtotal_amount: 1000,
        vat_amount: 200,
        total_amount: 1200,
        manufacturers: [{ brand: "Hisar", official_domain: "www.hisar.com.tr" }],
        items: [
          {
            row_id: "1",
            title: "Hisar Optima Çay Takımı VKN: 1234567890 %15 iskonto",
            brand: null,
            model: "OPT-01",
            barcode: "TR330006100519786457841326",
            variant: null,
            size: null,
            quantity: 4,
            unit: "Takım",
            unit_price: 250,
            category: "Mutfak",
            short_description: "ETTN 123e4567-e89b-12d3-a456-426614174000",
            official_domain: null,
          },
        ],
      }),
    );

    expect(sonuc.adim1BicimiMi).toBe(true);
    expect(sonuc.satirlar[0]?.brand).toBeNull();
    expect(sonuc.satirlar[0]?.official_domain).toBeNull();
    expect(sonuc.satirlar[0]?.title).not.toContain("1234567890");
    expect(sonuc.satirlar[0]?.barcode).toBeNull();
    expect(sonuc.satirlar[0]?.short_description).not.toContain("123e4567");
  });

  it("çok markalı faturada official_domain null satırı başka markanın haritasına bağlamaz, çift sekme yarışında tek harita indirir, gzip saklar ve yedek aramada alış fiyatını sızdırmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-sitemap-e2e");
    vi.stubEnv("GEMINI_FATURA_SITEMAP_AKTIF", "1");
    vi.stubEnv("GEMINI_FATURA_YEDEK_ARAMA_AKTIF", "1");
    const admin = bellekliAdmin();
    const interactionIstekleri: Array<Record<string, unknown>> = [];
    let haritaIndirmeSayisi = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();

        if (url === "https://shop.hisar.com.tr/robots.txt" || url === "https://hisar.com.tr/robots.txt") {
          return new Response("Sitemap: https://www.hisar.com.tr/products.xml\n", { status: 200 });
        }
        if (url === "https://www.hisar.com.tr/products.xml") {
          haritaIndirmeSayisi += 1;
          await new Promise((r) => setTimeout(r, 15));
          return new Response(
            `<urlset>
              <url>
                <loc>https://www.hisar.com.tr/milano-catal-kasik</loc>
                <image:loc>https://hisar.tsoftcdn.com/img/milano-1000x1000.jpg</image:loc>
              </url>
            </urlset>`,
            { status: 200, headers: { "content-type": "application/xml" } },
          );
        }

        if (method === "DELETE") return new Response("", { status: 200 });

        if (method === "POST" && url.endsWith("/interactions")) {
          const govde =
            input instanceof Request
              ? ((await input.clone().json()) as Record<string, unknown>)
              : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          interactionIstekleri.push(govde);
          return new Response(
            JSON.stringify({ id: `int_step_${interactionIstekleri.length}`, status: "in_progress" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
        if (id === "int_step_1") {
          return new Response(
            JSON.stringify({
              id,
              status: "completed",
              model: "gemini-4-hydrogen",
              usage: { total_input_tokens: 2000, total_output_tokens: 500, total_tokens: 2500, grounding_tool_count: [{ type: "google_search", count: 2 }] },
              outputs: [{
                type: "text",
                text: JSON.stringify({
                  subtotal_amount: 3000,
                  vat_amount: 600,
                  total_amount: 3600,
                  manufacturers: [
                    { brand: "Hisar", official_domain: "shop.hisar.com.tr" },
                    { brand: "Schafer", official_domain: "schafer.com.tr" },
                  ],
                  items: [
                    {
                      row_id: "1",
                      title: "Hisar Milano Çatal Kaşık Seti",
                      brand: "Hisar",
                      model: "MLN-84",
                      barcode: null,
                      variant: null,
                      size: null,
                      quantity: 2,
                      unit: "Set",
                      unit_price: 987.65,
                      category: "Sofra",
                      short_description: "Paslanmaz çelik",
                      official_domain: "shop.hisar.com.tr",
                    },
                    {
                      row_id: "2",
                      title: "Schafer Çelik Çaydanlık",
                      brand: "Schafer",
                      model: "ERD-10",
                      barcode: null,
                      variant: "Beyaz",
                      size: "L",
                      quantity: 10,
                      unit: "Adet",
                      unit_price: 143.21,
                      category: "Mutfak",
                      short_description: "Çelik çaydanlık",
                      official_domain: "schafer.com.tr",
                    },
                  ],
                }),
              }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (id === "int_step_2") {
          return new Response(
            JSON.stringify({
              id,
              status: "completed",
              model: "gemini-4-hydrogen",
              usage: { total_input_tokens: 1500, total_output_tokens: 100, total_tokens: 1600 },
              // Model yanlışlıkla row_id "2" için de sira_no: 1 döndürse bile alan kilidi reddetmeli!
              outputs: [{ type: "text", text: JSON.stringify({ matches: [{ row_id: "1", sira_no: 1 }, { row_id: "2", sira_no: 1 }] }) }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        return new Response(
          JSON.stringify({
            id,
            status: "completed",
            model: "gemini-4-hydrogen",
            usage: { total_input_tokens: 1000, total_output_tokens: 300, total_tokens: 1300, grounding_tool_count: [{ type: "google_search", count: 1 }] },
            outputs: [{
              type: "text",
              text: JSON.stringify({
                subtotal_amount: null,
                vat_amount: null,
                total_amount: null,
                items: [{
                  row_id: "2",
                  title: "Erdem 10 Pamuklu Erkek Atlet",
                  brand: "Erdem",
                  model: "ERD-10",
                  barcode: null,
                  variant: "Beyaz",
                  size: "L",
                  quantity: null,
                  unit: null,
                  unit_price: null,
                  category: "İç Giyim",
                  short_description: "Pamuklu atlet",
                  official_domain: "erdem.com.tr",
                  official_product_url: "https://www.erdem.com.tr/erdem-10-atlet",
                  selected_image_url: "https://cdn.myikas.com/erdem/atlet.webp",
                  image_urls: ["https://cdn.myikas.com/erdem/atlet.webp"],
                }],
              }),
            }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    await faturayiArkaPlanaGonder(admin, "store-1", "fp-2adim", "data:image/jpeg;base64,/9j/4AAQSkZJRg==");

    // İki sekme aynı anda yoklasa bile kira kilidi sayesinde harita tek kez indirilir ve tek Step 2 başlatılır
    await Promise.all([
      arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID),
      arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID),
    ]);
    expect(haritaIndirmeSayisi).toBe(1);
    expect(interactionIstekleri).toHaveLength(2);
    expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBe("harita_eslestir");
    expect(admin.kaydiOku()?.discovery_state.siteHaritasiKayitlari).toBeUndefined();
    expect(typeof admin.kaydiOku()?.discovery_state.siteHaritasiGz).toBe("string");

    // Erdem satırı (official_domain: null) Step 2 harita eşleştirme istemine hiç gönderilmez
    const haritaGirisi = JSON.stringify(interactionIstekleri[1]?.input ?? "");
    expect(haritaGirisi).toContain("MLN-84");
    expect(haritaGirisi).not.toContain("ERD-10");
    expect(haritaGirisi).not.toContain("987.65");

    // Step 2 tamamlandığında model row_id "2" -> sira_no 1 uydursa bile Hisar haritasına bağlanmaz, yedek aramaya gider ve tüm önizleme satırları korunur
    const araYanit = await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    expect((araYanit.okunanSatirlar as unknown[] | undefined) ?? []).toHaveLength(2);
    expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBe("yedek_arama");
    expect(admin.kaydiOku()?.discovery_state.siteHaritasiGz).toBeUndefined();

    // Yedek arama istemine birim alış fiyatı (143.21) asla gönderilmez
    const yedekGirisi = JSON.stringify(interactionIstekleri[2]?.input ?? "");
    expect(yedekGirisi).toContain("ERD-10");
    expect(yedekGirisi).not.toContain("143.21");
    expect(yedekGirisi).not.toContain("MLN-84");

    // Yedek arama biter -> Adım 1'deki alış fiyatları ve adetler korunarak iki satır kaydedilir
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0]?.[0];
    expect(kaydedilen.satirlar).toHaveLength(2);
    expect(kaydedilen.satirlar[0].alisBirimFiyat).toBe(987.65);
    expect(kaydedilen.satirlar[0].siteSayfa).toBe("https://www.hisar.com.tr/milano-catal-kasik");
    expect(kaydedilen.satirlar[0].siteGorseller).toEqual(["https://hisar.tsoftcdn.com/img/milano-1000x1000.jpg"]);
    expect(kaydedilen.satirlar[1].alisBirimFiyat).toBe(143.21);
    expect(kaydedilen.satirlar[1].adet).toBe(10);
    expect(kaydedilen.satirlar[1].siteSayfa).toBe("https://www.erdem.com.tr/erdem-10-atlet");
    expect(kaydedilen.satirlar[1].siteGorseller).toEqual(["https://cdn.myikas.com/erdem/atlet.webp"]);
  });

  it("GEMINI_FATURA_SITEMAP_AKTIF=0 verildiğinde (açıkça kapatılınca) tek adımlı mevcut akışı başlatır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-single");
    vi.stubEnv("GEMINI_FATURA_SITEMAP_AKTIF", "0");
    expect(faturaSiteHaritasiAktifMi()).toBe(false);

    const admin = bellekliAdmin();
    let yakalananTools: unknown = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const govde =
          input instanceof Request
            ? ((await input.clone().json()) as Record<string, unknown>)
            : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
        yakalananTools = govde.tools;
        return new Response(JSON.stringify({ id: "int_tek", status: "in_progress" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    await faturayiArkaPlanaGonder(admin, "store-1", "fp-tek", "data:image/png;base64,iVBORw0KGgo=");
    expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBeUndefined();
    expect(yakalananTools).toEqual([{ type: "google_search" }, { type: "url_context" }]);
  });

  it("koleksiyon/marka yollu ürün haritalarını ve 6–10. alt site haritalarını kesmeden Gemini harita metnine taşır", async () => {
    const altHaritalar = Array.from({ length: 10 }, (_, i) =>
      i % 2 === 0
        ? `<sitemap><loc>https://magaza.example/collections/koleksiyon-${i + 1}.xml</loc></sitemap>`
        : `<sitemap><loc>https://magaza.example/brands/marka-${i + 1}.xml</loc></sitemap>`,
    ).join("");
    const fetcher = vi.fn(async (input: string) => {
      if (input.endsWith("/robots.txt")) return new Response("", { status: 404 });
      if (input === "https://magaza.example/sitemap.xml") {
        return new Response(`<sitemapindex>${altHaritalar}</sitemapindex>`, {
          status: 200,
          headers: { "content-type": "application/xml" },
        });
      }
      const eslesme = /koleksiyon-(\d+)|marka-(\d+)/.exec(input);
      const sira = eslesme ? Number(eslesme[1] ?? eslesme[2]) : 0;
      if (sira > 0) {
        return new Response(
          `<urlset><url><loc>https://magaza.example/collections/urun-${sira}</loc><image:loc>https://cdn.example/${sira}.webp</image:loc></url></urlset>`,
          { status: 200, headers: { "content-type": "application/xml" } },
        );
      }
      return new Response("<urlset></urlset>", { status: 200 });
    });

    const kayitlar = await ureticiSiteHaritalariniTopla({
      alanAdlari: ["magaza.example"],
      fetcher,
      resolveHost: async () => ["93.184.216.34"],
    });

    expect(kayitlar).toHaveLength(10);
    const metin = siteHaritasiEslestirmeMetni(kayitlar);
    for (let i = 1; i <= 10; i += 1) {
      expect(metin).toContain(`https://magaza.example/collections/urun-${i}`);
    }
  });

  it("image:loc içermeyen standart loc site haritasında yalnız Step 2 ile eşleşen ürün sayfasının Schema.org Product JSON-LD görsellerini çeker ve kartı kanıtlı üretir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-jsonld-sitemap");
    vi.stubEnv("GEMINI_FATURA_SITEMAP_AKTIF", "1");
    vi.stubEnv("GEMINI_FATURA_YEDEK_ARAMA_AKTIF", "1");
    const admin = bellekliAdmin();
    const istekListesi: string[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        istekListesi.push(`${method} ${url}`);

        if (url === "https://eyupsabrituncer.com/robots.txt") {
          return new Response("Sitemap: https://www.eyupsabrituncer.com/sitemap.xml\n", { status: 200 });
        }
        if (url === "https://www.eyupsabrituncer.com/sitemap.xml") {
          return new Response(
            `<urlset>
              <url><loc>https://www.eyupsabrituncer.com/</loc></url>
              <url><loc>https://www.eyupsabrituncer.com/klasik-limon-kolonyasi-400ml</loc></url>
              <url><loc>https://www.eyupsabrituncer.com/eslesmeyen-urun-999</loc></url>
            </urlset>`,
            { status: 200, headers: { "content-type": "application/xml" } },
          );
        }
        if (url === "https://www.eyupsabrituncer.com/klasik-limon-kolonyasi-400ml") {
          const ldGraph = JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Organization",
                name: "Eyüp Sabri Tuncer",
                image: "https://static.ticimax.cloud/123/logo.png",
              },
              {
                "@type": "Product",
                name: "Klasik Limon Kolonyası 400 ml",
                image: [
                  "https://static.ticimax.cloud/123/uploads/urunresimleri/buyuk/limon-1.jpg?v=1",
                  { "@type": "ImageObject", url: "https://static.ticimax.cloud/123/uploads/urunresimleri/buyuk/limon-2.jpg" },
                  "/uploads/limon-3.webp",
                ],
              },
            ],
          });
          return new Response(
            `<!doctype html><html><head><script type="application/ld+json">${ldGraph}</script></head><body></body></html>`,
            { status: 200 },
          );
        }
        if (url === "https://www.eyupsabrituncer.com/eslesmeyen-urun-999") {
          throw new Error("Eşleşmeyen ürüne HTTP isteği atılmamalıydı");
        }
        if (method === "DELETE") return new Response("", { status: 200 });
        if (method === "POST" && url.endsWith("/interactions")) {
          const sayi = istekListesi.filter((s) => s.startsWith("POST ") && s.endsWith("/interactions")).length;
          return new Response(
            JSON.stringify({ id: `int_jsonld_${sayi}`, status: "in_progress" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
        if (id === "int_jsonld_1") {
          return new Response(
            JSON.stringify({
              id,
              status: "completed",
              model: "gemini-4-hydrogen",
              usage: { total_input_tokens: 1200, total_output_tokens: 300, total_tokens: 1500 },
              outputs: [{
                type: "text",
                text: JSON.stringify({
                  subtotal_amount: 500,
                  vat_amount: 100,
                  total_amount: 600,
                  manufacturers: [{ brand: "Eyüp Sabri Tuncer", official_domain: "eyupsabrituncer.com" }],
                  items: [{
                    row_id: "1",
                    title: "Klasik Limon Kolonyası 400 ml",
                    brand: "Eyüp Sabri Tuncer",
                    model: "EST-400",
                    barcode: null,
                    variant: null,
                    size: "400 ml",
                    quantity: 5,
                    unit: "Adet",
                    unit_price: 100,
                    category: "Kozmetik",
                    short_description: "Klasik limon kolonyası",
                    official_domain: "eyupsabrituncer.com",
                  }],
                }),
              }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            id,
            status: "completed",
            model: "gemini-4-hydrogen",
            usage: { total_input_tokens: 800, total_output_tokens: 80, total_tokens: 880 },
            outputs: [{
              type: "text",
              text: JSON.stringify({ matches: [{ row_id: "1", sira_no: 1 }], unmatched: [] }),
            }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    await faturayiArkaPlanaGonder(admin, "store-1", "fp-jsonld", "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBe("harita_eslestir");

    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    expect(istekListesi.some((s) => s.includes("eslesmeyen-urun-999"))).toBe(false);
    expect(istekListesi.some((s) => s === "GET https://www.eyupsabrituncer.com/klasik-limon-kolonyasi-400ml")).toBe(true);
    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0]?.[0];
    expect(kaydedilen.satirlar).toHaveLength(1);
    expect(kaydedilen.satirlar[0].sonuc).toBe("kanitli");
    expect(kaydedilen.satirlar[0].siteSayfa).toBe("https://www.eyupsabrituncer.com/klasik-limon-kolonyasi-400ml");
    expect(kaydedilen.satirlar[0].siteGorseller).toEqual([
      "https://static.ticimax.cloud/123/uploads/urunresimleri/buyuk/limon-1.jpg?v=1",
      "https://static.ticimax.cloud/123/uploads/urunresimleri/buyuk/limon-2.jpg",
      "https://www.eyupsabrituncer.com/uploads/limon-3.webp",
    ]);
  });

  it("eşleşen ürün URL'si farklı bir alan adına yönlendirildiğinde reddedilir ve görsel sızdırmaz", async () => {
    const fetcher = vi.fn(async (input: string) => {
      if (input === "https://www.eyupsabrituncer.com/yonlenen-urun") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://www.trendyol.com/eyup-sabri-tuncer/kolonya-p-123" },
        });
      }
      return new Response(
        `<script type="application/ld+json">${JSON.stringify({ "@type": "Product", image: ["https://cdn.dsmcdn.com/sizinti.jpg"] })}</script>`,
        { status: 200 },
      );
    });

    const sonuc = await eslesenHaritaKayitlariniJsonLdIleZenginlestir({
      kayitlar: [
        { n: 1, d: "eyupsabrituncer.com", u: "https://www.eyupsabrituncer.com/yonlenen-urun", i: [] },
        { n: 2, d: "eyupsabrituncer.com", u: "https://www.eyupsabrituncer.com/baska-urun", i: [] },
      ],
      eslesenNolar: [1],
      secenek: { fetcher, resolveHost: async () => ["93.184.216.34"] },
    });

    expect(fetcher.mock.calls.some(([u]) => String(u).includes("trendyol.com"))).toBe(false);
    expect(fetcher.mock.calls.some(([u]) => String(u).includes("baska-urun"))).toBe(false);
    expect(sonuc).toEqual([
      { n: 1, d: "eyupsabrituncer.com", u: "https://www.eyupsabrituncer.com/yonlenen-urun", i: [] },
      { n: 2, d: "eyupsabrituncer.com", u: "https://www.eyupsabrituncer.com/baska-urun", i: [] },
    ]);
  });

  it("sayfada bozuk JSON-LD veya yalnız Organization şeması bulunduğunda logo görselini ürün görseli diye almaz", async () => {
    const fetcher = vi.fn(async () => {
      const orgJson = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "Eyüp Sabri Tuncer",
        logo: "https://static.ticimax.cloud/logo.png",
        image: "https://static.ticimax.cloud/magaza-kapak.png",
      });
      return new Response(
        `<html><head>
          <script type="application/ld+json">{ bozuk json </script>
          <script type="application/ld+json">${orgJson}</script>
        </head></html>`,
        { status: 200 },
      );
    });

    const sonuc = await eslesenHaritaKayitlariniJsonLdIleZenginlestir({
      kayitlar: [
        { n: 1, d: "eyupsabrituncer.com", u: "https://www.eyupsabrituncer.com/kurumsal-urun", i: [] },
      ],
      eslesenNolar: [1],
      secenek: { fetcher, resolveHost: async () => ["93.184.216.34"] },
    });

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(sonuc).toEqual([
      { n: 1, d: "eyupsabrituncer.com", u: "https://www.eyupsabrituncer.com/kurumsal-urun", i: [] },
    ]);
  });

  it("image:loc olmayan haritada ürün-dışı statik yolları eler ve ürün sayfalarını korur", async () => {
    const statikYollar = [
      "/iletisim",
      "/hakkimizda",
      "/kvkk",
      "/gizlilik",
      "/kullanim-kosullari",
      "/iptal-iade",
      "/iade",
      "/sepet",
      "/giris",
      "/uye",
      "/hesabim",
      "/blog/kolonya-rehberi",
      "/sss",
      "/iletisim-bilgileri",
    ];
    const urunYollari = ["/sepet-organizer-3lu", "/klasik-limon-kolonyasi"];
    const tumBloklar = [...statikYollar, ...urunYollari]
      .map((yol) => `<url><loc>https://www.eyupsabrituncer.com${yol}</loc></url>`)
      .join("");
    const fetcher = vi.fn(async (input: string) => {
      if (input.endsWith("/robots.txt")) return new Response("", { status: 404 });
      return new Response(`<urlset>${tumBloklar}</urlset>`, { status: 200 });
    });

    const kayitlar = await ureticiSiteHaritalariniTopla({
      alanAdlari: ["eyupsabrituncer.com"],
      fetcher,
      resolveHost: async () => ["93.184.216.34"],
    });

    expect(kayitlar.map((k) => k.u)).toEqual([
      "https://www.eyupsabrituncer.com/sepet-organizer-3lu",
      "https://www.eyupsabrituncer.com/klasik-limon-kolonyasi",
    ]);
  });

  it("CDATA sarmalayıcılı application/ld+json bloğunu temizleyip ayrıştırır ve accept başlığında HTML kabul eder", async () => {
    let yakalananAccept = "";
    const fetcher = vi.fn(async (_input: string, init?: RequestInit) => {
      yakalananAccept = new Headers(init?.headers).get("accept") ?? "";
      const urunJson = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Product",
        image: ["https://static.ticimax.cloud/cdata/limon.jpg"],
      });
      return new Response(
        `<script type="application/ld+json">/*<![CDATA[*/${urunJson}/*]]>*/</script>`,
        { status: 200 },
      );
    });

    const sonuc = await eslesenHaritaKayitlariniJsonLdIleZenginlestir({
      kayitlar: [{ n: 1, d: "eyupsabrituncer.com", u: "https://www.eyupsabrituncer.com/limon", i: [] }],
      eslesenNolar: [1],
      secenek: { fetcher, resolveHost: async () => ["93.184.216.34"] },
    });

    expect(yakalananAccept).toContain("text/html");
    expect(sonuc[0]?.i).toEqual(["https://static.ticimax.cloud/cdata/limon.jpg"]);
  });

  it("yedek arama kapalıyken 0 görselli eşleşen harita satırında resmî ürün sayfasını korur ve kartı eksik bırakır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-no-img-url");
    vi.stubEnv("GEMINI_FATURA_SITEMAP_AKTIF", "1");
    vi.stubEnv("GEMINI_FATURA_YEDEK_ARAMA_AKTIF", "0");
    const admin = bellekliAdmin();
    let adimSayaci = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (url === "https://eyupsabrituncer.com/robots.txt") {
          return new Response("Sitemap: https://www.eyupsabrituncer.com/sitemap.xml\n", { status: 200 });
        }
        if (url === "https://www.eyupsabrituncer.com/sitemap.xml") {
          return new Response(
            `<urlset><url><loc>https://www.eyupsabrituncer.com/gorselsiz-kolonya</loc></url></urlset>`,
            { status: 200 },
          );
        }
        if (url === "https://www.eyupsabrituncer.com/gorselsiz-kolonya") {
          return new Response("<html><head><title>Kolonya</title></head></html>", { status: 200 });
        }
        if (method === "DELETE") return new Response("", { status: 200 });
        if (method === "POST" && url.endsWith("/interactions")) {
          adimSayaci += 1;
          return new Response(JSON.stringify({ id: `int_noimg_${adimSayaci}`, status: "in_progress" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
        if (id === "int_noimg_1") {
          return new Response(
            JSON.stringify({
              id,
              status: "completed",
              model: "gemini-4-hydrogen",
              usage: { total_input_tokens: 100, total_output_tokens: 50, total_tokens: 150 },
              outputs: [{
                type: "text",
                text: JSON.stringify({
                  subtotal_amount: 100,
                  vat_amount: 20,
                  total_amount: 120,
                  manufacturers: [{ brand: "Eyüp Sabri Tuncer", official_domain: "eyupsabrituncer.com" }],
                  items: [{
                    row_id: "1",
                    title: "Görselsiz Kolonya",
                    brand: "Eyüp Sabri Tuncer",
                    model: "EST-0",
                    barcode: null,
                    variant: null,
                    size: null,
                    quantity: 1,
                    unit: "Adet",
                    unit_price: 100,
                    category: "Kozmetik",
                    short_description: "Kolonya",
                    official_domain: "eyupsabrituncer.com",
                  }],
                }),
              }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            id,
            status: "completed",
            model: "gemini-4-hydrogen",
            usage: { total_input_tokens: 100, total_output_tokens: 20, total_tokens: 120 },
            outputs: [{
              type: "text",
              text: JSON.stringify({ matches: [{ row_id: "1", sira_no: 1 }], unmatched: [] }),
            }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    await faturayiArkaPlanaGonder(admin, "store-1", "fp-noimg", "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);

    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0]?.[0];
    expect(kaydedilen.satirlar[0].siteSayfa).toBe("https://www.eyupsabrituncer.com/gorselsiz-kolonya");
    expect(kaydedilen.satirlar[0].siteGorseller).toEqual([]);
    expect(kaydedilen.satirlar[0].sonuc).toBe("eksik");
  });

  it("Adım 1 satırları maksSatirHakki sınırını aştığında Adım 2 harita çağrısından önce kırpar, document_warning yazar ve taşan ek satırı düşer", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-gemini-key");
    const admin = bellekliAdmin();
    mocks.islemKaydet.mockResolvedValue(ISLEM_ID);
    mocks.islemiYukle.mockResolvedValue(null);

    const haritaGidenSatirSayisi: number[] = [];
    let adimSayaci = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = (input instanceof Request ? input.method : init?.method) ?? "GET";
        if (url.includes("eyupsabrituncer.com/robots.txt")) {
          return new Response("Sitemap: https://www.eyupsabrituncer.com/sitemap.xml\n", { status: 200 });
        }
        if (url.includes("eyupsabrituncer.com/sitemap.xml")) {
          return new Response(
            `<urlset><url><loc>https://www.eyupsabrituncer.com/urun-1</loc><image:image><image:loc>https://www.eyupsabrituncer.com/img-1.jpg</image:loc></image:image></url></urlset>`,
            { status: 200 },
          );
        }
        if (url.includes("eyupsabrituncer.com/urun-1")) {
          return new Response("<html><head><title>Urun 1</title></head></html>", { status: 200 });
        }
        if (method === "DELETE") return new Response("", { status: 200 });
        if (method === "POST" && url.endsWith("/interactions")) {
          adimSayaci += 1;
          const hamGovde =
            input instanceof Request
              ? await input.clone().text()
              : String(init?.body ?? "");
          if (adimSayaci === 2 && hamGovde) {
            const govde = JSON.parse(hamGovde) as { input?: unknown };
            const metinGirdisi = Array.isArray(govde.input)
              ? govde.input
                  .map((p) =>
                    typeof p === "object" && p && "text" in p
                      ? String((p as { text?: unknown }).text ?? "")
                      : "",
                  )
                  .join("\n")
              : String(govde.input ?? "");
            const eslesen = metinGirdisi.match(/FATURA_SATIRLARI:\s*(\[[\s\S]*?\])\s*(?:\n|$)/);
            if (eslesen) {
              haritaGidenSatirSayisi.push((JSON.parse(eslesen[1]) as unknown[]).length);
            }
          }
          return new Response(JSON.stringify({ id: `int_tavan_${adimSayaci}`, status: "in_progress" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
        if (id === "int_tavan_1") {
          const satirlar = Array.from({ length: 5 }, (_, idx) => ({
            row_id: String(idx + 1),
            title: `Ürün ${idx + 1}`,
            brand: "Eyüp Sabri Tuncer",
            model: `EST-${idx + 1}`,
            barcode: null,
            variant: null,
            size: null,
            quantity: 1,
            unit: "Adet",
            unit_price: 100,
            category: "Kozmetik",
            short_description: "Kolonya",
            official_domain: "eyupsabrituncer.com",
          }));
          return new Response(
            JSON.stringify({
              id,
              status: "completed",
              model: "gemini-4-hydrogen",
              usage: { total_input_tokens: 100, total_output_tokens: 50, total_tokens: 150 },
              outputs: [{
                type: "text",
                text: JSON.stringify({
                  subtotal_amount: 500,
                  vat_amount: 100,
                  total_amount: 600,
                  manufacturers: [{ brand: "Eyüp Sabri Tuncer", official_domain: "eyupsabrituncer.com" }],
                  items: satirlar,
                }),
              }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            id,
            status: "completed",
            model: "gemini-4-hydrogen",
            usage: { total_input_tokens: 100, total_output_tokens: 20, total_tokens: 120 },
            outputs: [{
              type: "text",
              text: JSON.stringify({
                matches: [{ row_id: "1", sira_no: 1 }],
                unmatched: [
                  { row_id: "2", reason: "bulunamadi" },
                  { row_id: "3", reason: "bulunamadi" },
                ],
              }),
            }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    await faturayiArkaPlanaGonder(
      admin,
      "store-1",
      "fp-tavan",
      "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
      { maksSatirHakki: 3, bazKalanSatir: 1, kalanEkSatir: 5 },
    );
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);

    expect(haritaGidenSatirSayisi).toEqual([3]);
    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0]?.[0] as {
      satirlar: unknown[];
      belgeUyarisi?: string | null;
    };
    expect(kaydedilen.satirlar).toHaveLength(3);
    expect(kaydedilen.belgeUyarisi).toBe(
      "Faturanızda 5 ürün satırı okundu; paketinizin kalan 3 satır hakkı kapsamında ilk 3 ürün işlendi. Kalan 2 satır için paket yükseltebilir veya ek fatura paketi alabilirsiniz.",
    );
    expect(admin.rpc).toHaveBeenCalledWith("consume_store_extra_invoice_credit", {
      p_store_id: "store-1",
      p_adet: 0,
      p_satir: 2,
    });
  });
});

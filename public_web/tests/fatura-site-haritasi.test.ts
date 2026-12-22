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
});

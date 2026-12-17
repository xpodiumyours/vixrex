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
      const filtreler: Array<[string, unknown]> = [];
      const z: Record<string, unknown> = {};
      z.select = () => z;
      z.eq = (k: string, v: unknown) => {
        filtreler.push([k, v]);
        return z;
      };
      z.is = () => z;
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
        for (const [alan, deger] of filtreler) {
          if (alan === "id" && kayit.id !== deger) return false;
          if (alan === "store_id" && kayit.store_id !== deger) return false;
          if (alan === "ingest_complete" && kayit.ingest_complete !== deger) return false;
          if (alan === "discovery_state->>googleInteractionId" && kayit.discovery_state.googleInteractionId !== deger) return false;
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
        return { data: kayit, error: null };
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

  it("dış CDN fotoğraflarını (hisar.tsoftcdn.com, cdn.myikas.com, static.ticimax.cloud) harfine dokunmadan korur ve product alt haritalarını önceliklendirir", async () => {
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
      if (input.endsWith("/robots.txt")) {
        return new Response("User-agent: *\nSitemap: https://hisar.com.tr/sitemap.xml\n", { status: 200 });
      }
      if (input.endsWith("/sitemap.xml")) {
        const diger = Array.from({ length: 6 }, (_, i) => `<sitemap><loc>https://hisar.com.tr/xml/blog-${i}.xml</loc></sitemap>`).join("");
        return new Response(
          `<sitemapindex>${diger}<sitemap><loc>https://hisar.com.tr/xml/sitemap/product.xml.gz</loc></sitemap></sitemapindex>`,
          { status: 200, headers: { "content-type": "application/xml" } },
        );
      }
      if (input.endsWith("/xml/sitemap/product.xml.gz")) {
        return new Response(gzHarita, { status: 200, headers: { "content-type": "application/gzip" } });
      }
      return new Response("<urlset></urlset>", { status: 200, headers: { "content-type": "application/xml" } });
    });

    const kayitlar = await ureticiSiteHaritalariniTopla({
      alanAdlari: ["www.hisar.com.tr"],
      fetcher,
      resolveHost: async () => ["93.184.216.34"],
    });

    expect(kayitlar).toHaveLength(1);
    expect(kayitlar[0]).toEqual({
      sira_no: 1,
      alan_adi: "hisar.com.tr",
      urun_adresi: "https://www.hisar.com.tr/hisar-16-parca-granit-set",
      fotograf_adresleri: [
        "https://hisar.tsoftcdn.com/Data/UrunResimleri/buyuk/granit-1.jpg?v=2",
        "https://cdn.myikas.com/images/hisar/granit-2_1080.webp",
      ],
    });
    expect(siteHaritasiEslestirmeMetni(kayitlar)).toBe(
      "1 | https://www.hisar.com.tr/hisar-16-parca-granit-set | https://hisar.tsoftcdn.com/Data/UrunResimleri/buyuk/granit-1.jpg?v=2",
    );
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

  it("Adım 1 satırda official_domain null bıraksa bile manufacturers listesinden tamamlar ve Kural 32 sırlarını kazır", () => {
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

    expect(sonuc.satirlar).toHaveLength(1);
    expect(sonuc.satirlar[0]?.brand).toBe("Hisar");
    expect(sonuc.satirlar[0]?.official_domain).toBe("hisar.com.tr");
    expect(sonuc.satirlar[0]?.title).not.toContain("1234567890");
    expect(sonuc.satirlar[0]?.barcode).toBeNull();
    expect(sonuc.satirlar[0]?.short_description).not.toContain("123e4567");
  });

  it("2 adımda site haritasından sıra numarasıyla eşleştirip yedek aramaya düşmeden CDN fotoğraflarıyla kaydeder, eşleşmeyen satırı yedek aramaya gönderir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-sitemap-e2e");
    const admin = bellekliAdmin();
    const interactionIstekleri: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();

        if (url === "https://hisar.com.tr/robots.txt") {
          return new Response("Sitemap: https://hisar.com.tr/products.xml\n", { status: 200 });
        }
        if (url === "https://hisar.com.tr/products.xml") {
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
        if (url.includes("erdem.com.tr")) {
          return new Response("", { status: 404 });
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
                    { brand: "Hisar", official_domain: "hisar.com.tr" },
                    { brand: "Erdem", official_domain: "erdem.com.tr" },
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
                      unit_price: 1000,
                      category: "Sofra",
                      short_description: "Paslanmaz çelik",
                      official_domain: null,
                    },
                    {
                      row_id: "2",
                      title: "Erdem Pamuklu Atlet",
                      brand: "Erdem",
                      model: "ERD-10",
                      barcode: null,
                      variant: "Beyaz",
                      size: "L",
                      quantity: 10,
                      unit: "Adet",
                      unit_price: 100,
                      category: "İç Giyim",
                      short_description: "Pamuklu atlet",
                      official_domain: "erdem.com.tr",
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
              outputs: [{ type: "text", text: JSON.stringify({ matches: [{ row_id: "1", sira_no: 1 }] }) }],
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
                  quantity: 10,
                  unit: "Adet",
                  unit_price: 100,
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
    expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBe("ocr_marka");

    // 1. adım biter -> site haritası okunur -> 2. adım (harita_eslestir) başlar
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBe("harita_eslestir");
    expect(interactionIstekleri[1]?.tools).toBeUndefined();
    const haritaGirisi = JSON.stringify(interactionIstekleri[1]?.input ?? "");
    expect(haritaGirisi).toContain("1 | https://www.hisar.com.tr/milano-catal-kasik | https://hisar.tsoftcdn.com/img/milano-1000x1000.jpg");

    // 2. adım biter -> Hisar eşleşti, yalnız kalan Erdem satırı yedek aramaya gider
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBe("yedek_arama");
    const yedekGirisi = JSON.stringify(interactionIstekleri[2]?.input ?? "");
    expect(yedekGirisi).toContain("ERD-10");
    expect(yedekGirisi).not.toContain("MLN-84");

    // Yedek arama biter -> iki satır sırasıyla birleşip kaydedilir
    await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0]?.[0];
    expect(kaydedilen.malBedeli).toBe(3000);
    expect(kaydedilen.belgeToplami).toBe(3600);
    expect(kaydedilen.satirlar).toHaveLength(2);
    expect(kaydedilen.satirlar[0].siteSayfa).toBe("https://www.hisar.com.tr/milano-catal-kasik");
    expect(kaydedilen.satirlar[0].siteGorseller).toEqual(["https://hisar.tsoftcdn.com/img/milano-1000x1000.jpg"]);
    expect(kaydedilen.satirlar[1].siteSayfa).toBe("https://www.erdem.com.tr/erdem-10-atlet");
    expect(kaydedilen.satirlar[1].siteGorseller).toEqual(["https://cdn.myikas.com/erdem/atlet.webp"]);
  });

  it("GEMINI_FATURA_SITEMAP_AKTIF=0 iken tek adımlı mevcut akışı başlatır", async () => {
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
});

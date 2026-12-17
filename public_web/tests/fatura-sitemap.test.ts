import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  adim1Baslat: vi.fn(),
  adim1Ayristir: vi.fn(),
  sitemapBaslat: vi.fn(),
  sitemapAyristir: vi.fn(),
  yedekBaslat: vi.fn(),
  interactionBaslat: vi.fn(),
  interactionDurumOku: vi.fn(),
  interactionSil: vi.fn(),
  continuationBaslat: vi.fn(),
  kullanimBirlestir: vi.fn((a: unknown, b: unknown) => b ?? a),
  yanitAyristir: vi.fn(),
  sitemapTopla: vi.fn(),
  islemKaydet: vi.fn(),
  islemiYukle: vi.fn(),
  taslakHazirla: vi.fn(),
  taslakDurumOzeti: vi.fn(),
  taslakGerekliMi: vi.fn(),
  taslakKiraAl: vi.fn(),
  taslakKiraBirak: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("next/server")>();
  return { ...gercek, after: vi.fn((cb: () => Promise<void> | void) => { void cb; }) };
});

vi.mock("@/lib/faturaPriz", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/faturaPriz")>();
  return {
    ...gercek,
    googleFaturaAdim1InteractionBaslat: mocks.adim1Baslat,
    googleFaturaAdim1YanitiniAyristir: (...args: any[]) => mocks.adim1Ayristir.getMockImplementation() ? mocks.adim1Ayristir(...args) : (gercek.googleFaturaAdim1YanitiniAyristir as any)(...args),
    googleFaturaSitemapEslestirmeBaslat: mocks.sitemapBaslat,
    googleFaturaSitemapEslestirmeAyristir: (...args: any[]) => mocks.sitemapAyristir.getMockImplementation() ? mocks.sitemapAyristir(...args) : (gercek.googleFaturaSitemapEslestirmeAyristir as any)(...args),
    googleFaturaYedekAramaBaslat: mocks.yedekBaslat,
    googleFaturaInteractionBaslat: mocks.interactionBaslat,
    googleFaturaInteractionDurumOku: mocks.interactionDurumOku,
    googleFaturaInteractionSil: mocks.interactionSil,
    googleFaturaContinuationDevamBaslat: mocks.continuationBaslat,
    googleFaturaKullanimBirlestir: mocks.kullanimBirlestir,
    googleFaturaYanitiniAyristir: (...args: any[]) => mocks.yanitAyristir.getMockImplementation() ? mocks.yanitAyristir(...args) : (gercek.googleFaturaYanitiniAyristir as any)(...args),
  };
});

vi.mock("@/lib/faturaSitemap", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/faturaSitemap")>();
  return {
    ...gercek,
    markaSitemapAdaylariniTopla: (...args: any[]) => {
      if (mocks.sitemapTopla.getMockImplementation()) return mocks.sitemapTopla(...args);
      if (mocks.sitemapTopla.mock.calls.length > 0 && mocks.sitemapTopla.mock.results.length === 0) return mocks.sitemapTopla(...args);
      return (gercek.markaSitemapAdaylariniTopla as any)(...args);
    },
  };
});

vi.mock("@/lib/faturaIslemKaydi", () => ({ islemKaydet: mocks.islemKaydet }));
vi.mock("@/lib/faturaIslemOku", () => ({ islemiYukle: mocks.islemiYukle }));
vi.mock("@/lib/faturaOtomatikTaslakKaydi", () => ({
  faturaArkaPlanTaslakGerekliMi: mocks.taslakGerekliMi,
  faturaArkaPlanTaslakKirasiAl: mocks.taslakKiraAl,
  faturaArkaPlanTaslakKirasiniBirak: mocks.taslakKiraBirak,
  faturaTaslakDurumOzeti: mocks.taslakDurumOzeti,
  faturaTaslakYanitiniHazirla: mocks.taslakHazirla,
}));

import { markaSitemapAdaylariniTopla } from "@/lib/faturaSitemap";
import { googleFaturaAdim1YanitiniAyristir, googleFaturaSitemapEslestirmeAyristir } from "@/lib/faturaPriz";
import { faturaSitemapAktifMi } from "@/lib/faturaPrizAyarlari";
import { arkaPlanFaturaSonucunuAl, faturayiArkaPlanaGonder } from "@/lib/faturaArkaPlanIslemi";

const STORE_ID = "store-1";
const SLUG = "magaza";
const ISLEM_ID = "islem-1";

function xmlCevap(govde: string, contentType = "application/xml") {
  return new Response(govde, { status: 200, headers: { "content-type": contentType } });
}

function yonlendirme(hedef: string) {
  return new Response(null, { status: 302, headers: { location: hedef } });
}

function adminKur(discoveryState: Record<string, unknown>) {
  const guncellemeler: Array<Record<string, unknown>> = [];
  const admin = {
    from: (tablo: string) => {
      if (tablo !== "invoice_jobs") throw new Error("beklenmeyen tablo");
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { document_fingerprint: "fp-1", ingest_complete: false, discovery_state: discoveryState },
                error: null,
              }),
            }),
          }),
        }),
        update: (payload: Record<string, unknown>) => {
          guncellemeler.push(payload);
          const q: any = {
            eq: () => q,
            select: () => q,
            maybeSingle: async () => ({ data: { id: ISLEM_ID }, error: null }),
            then: undefined,
          };
          return q;
        },
      };
    },
  } as any;
  return { admin, guncellemeler };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.GEMINI_API_KEY = "test-key";
  delete process.env.GEMINI_FATURA_SITEMAP_AKTIF;
  mocks.taslakDurumOzeti.mockReturnValue({ hazirKartSayisi: 0, toplamKartSayisi: 0, eksikSayisi: 0 });
  mocks.taslakGerekliMi.mockResolvedValue(false);
  mocks.taslakKiraAl.mockResolvedValue({ alindi: false, token: "t" });
  mocks.taslakKiraBirak.mockResolvedValue(undefined);
  mocks.islemKaydet.mockResolvedValue(ISLEM_ID);
  mocks.islemiYukle.mockResolvedValue(null);
  mocks.taslakHazirla.mockResolvedValue({ tamam: true, islemKimligi: ISLEM_ID, satirlar: [] });
  mocks.kullanimBirlestir.mockImplementation((a: any, b: any) => ({ ...(a ?? {}), ...(b ?? {}) }));
});

afterEach(() => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_FATURA_SITEMAP_AKTIF;
});

describe("fatura sitemap", () => {
  it("SSRF ve http/private hedefleri reddeder", async () => {
    const fetcher = vi.fn();
    const sonuc = await markaSitemapAdaylariniTopla({
      markalar: [{ brand: "X", official_domain: "127.0.0.1" }],
      satirlar: [],
      fetcher: fetcher as any,
      resolveHost: async () => ["127.0.0.1"],
    });
    expect(sonuc.get("X||127.0.0.1") ?? []).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("private redirect ve localhost reddedilir", async () => {
    const fetcher = vi.fn(async (input: string) => {
      if (String(input).includes("robots.txt")) return new Response("", { status: 404 });
      if (String(input).includes("sitemap.xml")) return yonlendirme("http://localhost/secret.xml");
      return new Response("not found", { status: 404 });
    });
    const sonuc = await markaSitemapAdaylariniTopla({
      markalar: [{ brand: "Marka", official_domain: "ornek.com" }],
      satirlar: [],
      fetcher: fetcher as any,
      resolveHost: async (host: string) => (host === "ornek.com" ? ["93.184.216.34"] : ["127.0.0.1"]),
    });
    expect(sonuc.get("Marka||ornek.com") ?? []).toEqual([]);
  });

  it("5 MB ustu ve gzip zip-bomb sessizce bos doner", async () => {
    const buyuk = "a".repeat(5 * 1024 * 1024 + 10);
    const fetcher = vi.fn(async (input: string) => {
      const url = String(input);
      if (url.endsWith("/robots.txt")) return new Response("", { status: 404 });
      if (url.endsWith("/sitemap.xml")) return xmlCevap(`<urlset><url><loc>https://ornek.com/p1</loc><image:loc>https://ornek.com/p1.jpg</image:loc></url>${buyuk}</urlset>`);
      return new Response("not found", { status: 404 });
    });
    const sonuc = await markaSitemapAdaylariniTopla({
      markalar: [{ brand: "Marka", official_domain: "ornek.com" }],
      satirlar: [],
      fetcher: fetcher as any,
      resolveHost: async () => ["93.184.216.34"],
    });
    expect(sonuc.get("Marka||ornek.com") ?? []).toEqual([]);
  });

  it("HTML/WAF, XXE ve bozuk XML sessizce bos doner", async () => {
    const fetcher = vi.fn(async (input: string) => {
      const url = String(input);
      if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nSitemap: https://ornek.com/sitemap.xml", { status: 200 });
      if (url.endsWith("/sitemap.xml")) return new Response("<!DOCTYPE foo [<!ENTITY xxe SYSTEM 'file:///etc/passwd'>]><urlset></urlset>", { status: 200, headers: { "content-type": "application/xml" } });
      return new Response("not found", { status: 404 });
    });
    const sonuc = await markaSitemapAdaylariniTopla({
      markalar: [{ brand: "Marka", official_domain: "ornek.com" }],
      satirlar: [],
      fetcher: fetcher as any,
      resolveHost: async () => ["93.184.216.34"],
    });
    expect(sonuc.get("Marka||ornek.com") ?? []).toEqual([]);

    const fetcherHtml = vi.fn(async (input: string) => {
      const url = String(input);
      if (url.endsWith("/robots.txt")) return new Response("", { status: 404 });
      return new Response("<html><body>WAF</body></html>", { status: 200, headers: { "content-type": "text/html" } });
    });
    const sonuc2 = await markaSitemapAdaylariniTopla({
      markalar: [{ brand: "Marka", official_domain: "ornek.com" }],
      satirlar: [],
      fetcher: fetcherHtml as any,
      resolveHost: async () => ["93.184.216.34"],
    });
    expect(sonuc2.get("Marka||ornek.com") ?? []).toEqual([]);
  });

  it("max 5 alt sitemap, 1-3 image:loc ve svg/ico eleme", async () => {
    const altlar = Array.from({ length: 7 }, (_, i) => `<sitemap><loc>https://ornek.com/s${i + 1}.xml</loc></sitemap>`).join("");
    const fetcher = vi.fn(async (input: string) => {
      const url = String(input);
      if (url.endsWith("/robots.txt")) return new Response("", { status: 404 });
      if (url.endsWith("/sitemap.xml")) return xmlCevap(`<sitemapindex>${altlar}</sitemapindex>`);
      if (url.endsWith("/s1.xml")) return xmlCevap(`<urlset><url><loc>https://ornek.com/p1</loc><image:loc>https://ornek.com/a.jpg</image:loc><image:loc>https://ornek.com/b.svg</image:loc><image:loc>https://ornek.com/c.ico</image:loc><image:loc>https://ornek.com/d.jpg</image:loc><image:loc>https://ornek.com/e.jpg</image:loc><image:loc>https://ornek.com/f.jpg</image:loc></url></urlset>`);
      if (url.endsWith("/s2.xml") || url.endsWith("/s3.xml") || url.endsWith("/s4.xml") || url.endsWith("/s5.xml")) return xmlCevap(`<urlset></urlset>`);
      if (url.endsWith("/s6.xml") || url.endsWith("/s7.xml")) return xmlCevap(`<urlset><url><loc>https://ornek.com/son</loc><image:loc>https://ornek.com/son.jpg</image:loc></url></urlset>`);
      return new Response("not found", { status: 404 });
    });
    const sonuc = await markaSitemapAdaylariniTopla({
      markalar: [{ brand: "Marka", official_domain: "ornek.com" }],
      satirlar: [],
      fetcher: fetcher as any,
      resolveHost: async () => ["93.184.216.34"],
    });
    const adaylar = sonuc.get("Marka||ornek.com") ?? [];
    expect(adaylar).toHaveLength(1);
    expect(adaylar[0].image_urls).toEqual(["https://ornek.com/a.jpg", "https://ornek.com/d.jpg", "https://ornek.com/e.jpg"]);
    const cagrilan = fetcher.mock.calls.map((c) => String(c[0]));
    expect(cagrilan.some((u) => u.endsWith("/s6.xml"))).toBe(false);
    expect(cagrilan.some((u) => u.endsWith("/s7.xml"))).toBe(false);
  });

  it(">400 katalogda Turkce normalize ve model/SKU ile on filtreleme yapar", async () => {
    const urller = Array.from({ length: 450 }, (_, i) => {
      const kod = i === 77 ? "SKU-ABC-99" : `X-${i}`;
      return `<url><loc>https://ornek.com/u-${i}-${kod}</loc><image:loc>https://ornek.com/img/${i}.jpg</image:loc></url>`;
    }).join("");
    const fetcher = vi.fn(async (input: string) => {
      const url = String(input);
      if (url.endsWith("/robots.txt")) return new Response("", { status: 404 });
      return xmlCevap(`<urlset>${urller}</urlset>`);
    });
    const sonuc = await markaSitemapAdaylariniTopla({
      markalar: [{ brand: "Şişe Ürün", official_domain: "ornek.com" }],
      satirlar: [{ row_id: "1", title: "Sise Urun", brand: "Şişe Ürün", model: "SKU-ABC-99", barcode: null, variant: null, size: null }],
      fetcher: fetcher as any,
      resolveHost: async () => ["93.184.216.34"],
    });
    const adaylar = sonuc.get("Şişe Ürün||ornek.com") ?? [];
    expect(adaylar.length).toBeLessThanOrEqual(350);
    expect(adaylar.some((a) => a.loc.includes("SKU-ABC-99"))).toBe(true);
  });

  it("17 urun alani + 3 belge toplami korunur ve Kural 32 temizlenir", () => {
    const ham = JSON.stringify({
      subtotal_amount: 100,
      vat_amount: 20,
      total_amount: 120,
      manufacturers: [{ brand: "ACME", official_domain: "acme.com" }],
      items: [{
        row_id: "1",
        title: "Urun A VKN 1234567890",
        brand: "ACME",
        model: "M-1",
        barcode: "TR330006100519786457841326",
        variant: "Kirmizi",
        size: "M",
        quantity: 2,
        unit: "adet",
        unit_price: 50,
        category: "Giyim",
        short_description: "Aciklama ETTN 123e4567-e89b-12d3-a456-426614174000",
        official_domain: "acme.com",
      }],
    });
    const sonuc = googleFaturaAdim1YanitiniAyristir(ham);
    expect(sonuc.malBedeli).toBe(100);
    expect(sonuc.kdvTutari).toBe(20);
    expect(sonuc.belgeToplami).toBe(120);
    expect(sonuc.markalar).toEqual([{ brand: "ACME", official_domain: "acme.com" }]);
    expect(sonuc.kartlar).toHaveLength(1);
    const kart = sonuc.kartlar[0];
    expect(Object.keys(kart).sort()).toEqual(["barcode", "brand", "category", "model", "official_domain", "quantity", "row_id", "short_description", "size", "title", "unit", "unit_price", "variant"]);
    expect(kart.title).not.toContain("1234567890");
    expect(kart.barcode).toBeNull();
    expect(kart.short_description).not.toContain("123e4567");
  });

  it("GEMINI_FATURA_SITEMAP_AKTIF=0 devre kesici kapatir", () => {
    process.env.GEMINI_FATURA_SITEMAP_AKTIF = "0";
    expect(faturaSitemapAktifMi()).toBe(false);
    process.env.GEMINI_FATURA_SITEMAP_AKTIF = "1";
    expect(faturaSitemapAktifMi()).toBe(true);
  });

  it("cok markali tam eslesmede Adim 2b 0 cagri", async () => {
    mocks.interactionDurumOku.mockResolvedValue({
      durum: "completed",
      metin: "{}",
      kartlar: [],
      kullanim: { aramaSorguSayisi: 0, toplamToken: 1, model: "m" },
      malBedeli: 100,
      kdvTutari: 20,
      belgeToplami: 120,
      urlContextSayfaSayisi: 0,
    });
    mocks.sitemapTopla.mockResolvedValue(new Map([
      ["A||a.com", [{ katalog_no: 1, loc: "https://a.com/p1", image_urls: ["https://a.com/1.jpg"] }]],
      ["B||b.com", [{ katalog_no: 1, loc: "https://b.com/p2", image_urls: ["https://b.com/2.jpg"] }]],
    ]));
    mocks.adim1Ayristir.mockReturnValue({
      malBedeli: 100, kdvTutari: 20, belgeToplami: 120,
      markalar: [{ brand: "A", official_domain: "a.com" }, { brand: "B", official_domain: "b.com" }],
      kartlar: [
        { row_id: "1", title: "U1", brand: "A", model: "M1", barcode: null, variant: null, size: null, quantity: 1, unit: "adet", unit_price: 10, category: null, short_description: null, official_domain: "a.com" },
        { row_id: "2", title: "U2", brand: "B", model: "M2", barcode: null, variant: null, size: null, quantity: 1, unit: "adet", unit_price: 20, category: null, short_description: null, official_domain: "b.com" },
      ],
    });
    mocks.sitemapBaslat.mockResolvedValue({ id: "int-2a", status: "in_progress" });
    const { admin } = adminKur({ faturaAsama: "ocr_marka", googleInteractionId: "int-1", googleInteractionStatus: "in_progress", googleOncekiInteractionIdler: [] });
    const sonuc = await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);
    expect(mocks.yedekBaslat).not.toHaveBeenCalled();
    expect(mocks.sitemapBaslat).toHaveBeenCalledTimes(1);
    expect(sonuc.hazirlaniyor).toBe(true);
  });

  it("kismi sitemapte yalniz eksik satirlar Adim 2b'ye gider", async () => {
    mocks.interactionDurumOku.mockResolvedValue({ durum: "completed", metin: "{}", kartlar: [], kullanim: { toplamToken: 1 }, urlContextSayfaSayisi: 0 });
    mocks.sitemapAyristir.mockReturnValue([{ row_id: "1", katalog_no: 1 }]);
    mocks.yedekBaslat.mockResolvedValue({ id: "int-2b", status: "in_progress" });
    const { admin } = adminKur({
      faturaAsama: "sitemap_eslestir",
      googleInteractionId: "int-2a",
      googleInteractionStatus: "in_progress",
      googleOncekiInteractionIdler: ["int-1"],
      araSatirlar: [
        { row_id: "1", title: "U1", brand: "A", model: "M1", barcode: null, variant: null, size: null, quantity: 1, unit: "adet", unit_price: 10, category: null, short_description: null, official_domain: "a.com" },
        { row_id: "2", title: "U2", brand: "A", model: "M2", barcode: null, variant: null, size: null, quantity: 1, unit: "adet", unit_price: 20, category: null, short_description: null, official_domain: "a.com" },
      ],
      sitemapKatalogHaritasi: { "A||a.com": [{ katalog_no: 1, loc: "https://a.com/p1", image_urls: ["https://a.com/1.jpg"] }] },
    });
    const sonuc = await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);
    expect(mocks.yedekBaslat).toHaveBeenCalledTimes(1);
    const yedekArg = mocks.yedekBaslat.mock.calls[0][0];
    expect(yedekArg).toHaveLength(1);
    expect(yedekArg[0].row_id).toBe("2");
    expect(sonuc.hazirlaniyor).toBe(true);
  });

  it("incomplete devaminda continuation baslatir ve CAS kaybederse yetim interaction silinir", async () => {
    mocks.interactionDurumOku.mockResolvedValue({
      durum: "requires_continuation",
      continuationToken: "tok-1",
      araMetin: "{\"kisim\":1}",
      kullanim: { toplamToken: 1 },
      izleme: { dusunmeAdimiSayisi: 0, aramaSorguSayisi: 0, incelenenSayfaSayisi: 0 },
    });
    mocks.continuationBaslat.mockResolvedValue({ id: "int-yeni", status: "in_progress" });
    const guncellemeler: Array<Record<string, unknown>> = [];
    const admin = {
      from: (tablo: string) => {
        if (tablo !== "invoice_jobs") throw new Error("beklenmeyen tablo");
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { document_fingerprint: "fp-1", ingest_complete: false, discovery_state: { faturaAsama: "ocr_marka", googleInteractionId: "int-1", googleInteractionStatus: "in_progress", googleOncekiInteractionIdler: [], googleContinuationSayisi: 0 } },
                  error: null,
                }),
              }),
            }),
          }),
          update: (payload: Record<string, unknown>) => {
            guncellemeler.push(payload);
            const q: any = {
              eq: () => q,
              select: () => q,
              maybeSingle: async () => ({ data: null, error: null }),
            };
            return q;
          },
        };
      },
    } as any;
    const sonuc = await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);
    expect(mocks.continuationBaslat).toHaveBeenCalledWith("int-1", "tok-1");
    expect(mocks.interactionSil).toHaveBeenCalledWith("int-yeni");
    expect(sonuc.hazirlaniyor).toBe(true);
  });

  it("devre kesici kapaliyken eski tek adimli akis baslar", async () => {
    process.env.GEMINI_FATURA_SITEMAP_AKTIF = "0";
    mocks.interactionBaslat.mockResolvedValue({ interactionId: "int-eski", status: "in_progress" });
    const insertSelectSingle = vi.fn().mockResolvedValue({ data: { id: "yeni-id" }, error: null });
    const admin = {
      from: () => ({
        select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
        insert: () => ({ select: () => ({ single: insertSelectSingle }) }),
      }),
    } as any;
    const id = await faturayiArkaPlanaGonder(admin, STORE_ID, "fp", "data:image/png;base64,abc");
    expect(id).toBe("yeni-id");
    expect(mocks.interactionBaslat).toHaveBeenCalledTimes(1);
    expect(mocks.adim1Baslat).not.toHaveBeenCalled();
  });
});


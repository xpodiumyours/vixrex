import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  merchantPerformansRaporuOku,
  merchantRaporSorgusuKur,
} from "@/lib/merchantReportsPriz";
import {
  resetSearchConsoleAuthCacheForTests,
  searchConsoleSiteHaritasiBildir,
  searchConsoleSorgula,
  searchConsoleUrlDenetle,
} from "@/lib/searchConsolePriz";
import { resetMerchantAuthCacheForTests } from "@/lib/googleMerchantLocalInventory";

const SITE_URL = "https://vixrex.com/";
const KODLU_SITE_URL = encodeURIComponent(SITE_URL);

function env(ek: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    GOOGLE_SEARCH_CONSOLE_SITE_URL: SITE_URL,
    GOOGLE_SEARCH_CONSOLE_ACCESS_TOKEN: "test-search-token",
    ...ek,
  } as unknown as NodeJS.ProcessEnv;
}

function merchantEnv(ek: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    GOOGLE_MERCHANT_ACCESS_TOKEN: "test-merchant-token",
    GOOGLE_MERCHANT_ACCOUNT_ID: "554433",
    ...ek,
  } as unknown as NodeJS.ProcessEnv;
}

function jsonYanit(govde: unknown, status = 200, basliklar: Record<string, string> = {}) {
  return new Response(JSON.stringify(govde), {
    status,
    headers: { "content-type": "application/json", ...basliklar },
  });
}

const gercekFetch = globalThis.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
  resetSearchConsoleAuthCacheForTests();
  resetMerchantAuthCacheForTests();
});

afterEach(() => {
  globalThis.fetch = gercekFetch;
  resetSearchConsoleAuthCacheForTests();
  resetMerchantAuthCacheForTests();
});

describe("searchConsolePriz", () => {
  it("ortam ya da kimlik bilgisi yoksa uc yetenek de null doner ve dis cagri yapmaz", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    expect(
      await searchConsoleSorgula({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        env: {} as NodeJS.ProcessEnv,
      }),
    ).toBeNull();
    expect(
      await searchConsoleSiteHaritasiBildir({
        siteHaritasiUrl: "https://vixrex.com/sitemap.xml",
        env: {} as NodeJS.ProcessEnv,
      }),
    ).toBeNull();
    expect(
      await searchConsoleUrlDenetle({
        denetlenecekUrl: "https://vixrex.com/v/mercan",
        env: {} as NodeJS.ProcessEnv,
      }),
    ).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gecersiz site adresi yapilandirilmamis sayilir ve cagri yapmaz", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const sonuc = await searchConsoleSorgula({
      baslangicTarihi: "2026-12-01",
      bitisTarihi: "2026-12-07",
      env: env({ GOOGLE_SEARCH_CONSOLE_SITE_URL: "javascript:alert(1)" }),
    });
    expect(sonuc).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("search analytics sorgusunu kodlanmis site adresine ve dogru govdeyle gonderir, satirlari esler", async () => {
    const cagrilar: Array<{ url: string; init: RequestInit }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      cagrilar.push({ url: String(input), init: init ?? {} });
      return jsonYanit({
        rows: [
          {
            keys: ["keten gomlek", "https://vixrex.com/v/mercan/urun/keten-gomlek"],
            clicks: 5,
            impressions: 100,
            ctr: 0.05,
            position: 3.2,
          },
          { keys: ["bozuk"], clicks: "x", impressions: null },
        ],
      });
    }) as unknown as typeof fetch;

    const sonuc = await searchConsoleSorgula({
      baslangicTarihi: "2026-12-01",
      bitisTarihi: "2026-12-07",
      yolOneki: "/v/mercan",
      boyutlar: ["query", "page"],
      satirLimiti: 50,
      env: env(),
    });

    expect(cagrilar).toHaveLength(1);
    expect(cagrilar[0]!.url).toBe(
      `https://searchconsole.googleapis.com/webmasters/v3/sites/${KODLU_SITE_URL}/searchAnalytics/query`,
    );
    expect(cagrilar[0]!.init.method).toBe("POST");
    expect(cagrilar[0]!.init.signal).toBeInstanceOf(AbortSignal);
    const govde = JSON.parse(String(cagrilar[0]!.init.body)) as Record<string, unknown>;
    expect(govde).toMatchObject({
      startDate: "2026-12-01",
      endDate: "2026-12-07",
      dimensions: ["query", "page"],
      rowLimit: 50,
      dimensionFilterGroups: [
        { filters: [{ dimension: "page", operator: "contains", expression: "/v/mercan" }] },
      ],
    });
    expect(sonuc).toEqual({
      ok: true,
      satirlar: [
        {
          anahtarlar: ["keten gomlek", "https://vixrex.com/v/mercan/urun/keten-gomlek"],
          tiklama: 5,
          gosterim: 100,
          ctr: 0.05,
          ortalamaPozisyon: 3.2,
        },
        {
          anahtarlar: ["bozuk"],
          tiklama: 0,
          gosterim: 0,
          ctr: 0,
          ortalamaPozisyon: 0,
        },
      ],
    });
  });

  it("gecersiz tarih, boyut veya yol oneki dis cagri yapmadan GECERSIZ_GIRDI doner", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    expect(
      await searchConsoleSorgula({
        baslangicTarihi: "2026-12-08",
        bitisTarihi: "2026-12-01",
        env: env(),
      }),
    ).toEqual({ ok: false, sebep: "GECERSIZ_GIRDI", status: null });
    expect(
      await searchConsoleSorgula({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        boyutlar: [],
        env: env(),
      }),
    ).toEqual({ ok: false, sebep: "GECERSIZ_GIRDI", status: null });
    expect(
      await searchConsoleSorgula({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        yolOneki: "../gizli",
        env: env(),
      }),
    ).toEqual({ ok: false, sebep: "GECERSIZ_GIRDI", status: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("429 Retry-After sonrasi tekrar dener ve 503 tukenince son durumu doner", async () => {
    let deneme = 0;
    globalThis.fetch = vi.fn(async () => {
      deneme += 1;
      if (deneme === 1) {
        return jsonYanit({}, 429, { "retry-after": "0" });
      }
      return jsonYanit({ rows: [] });
    }) as unknown as typeof fetch;

    expect(
      await searchConsoleSorgula({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        env: env(),
      }),
    ).toEqual({ ok: true, satirlar: [] });
    expect(deneme).toBe(2);

    let tukenen = 0;
    globalThis.fetch = vi.fn(async () => {
      tukenen += 1;
      return jsonYanit({}, 503, { "retry-after": "0" });
    }) as unknown as typeof fetch;

    expect(
      await searchConsoleSorgula({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        env: env(),
      }),
    ).toEqual({ ok: false, sebep: "HTTP_ERROR", status: 503 });
    expect(tukenen).toBe(3);
  });

  it("401 ve 403 yanitlarinda durumu korur, ag hatasinda AG_HATASI doner", async () => {
    for (const status of [401, 403]) {
      globalThis.fetch = vi.fn(async () =>
        jsonYanit({ error: "yetki" }, status),
      ) as unknown as typeof fetch;
      expect(
        await searchConsoleSorgula({
          baslangicTarihi: "2026-12-01",
          bitisTarihi: "2026-12-07",
          env: env(),
        }),
      ).toEqual({ ok: false, sebep: "HTTP_ERROR", status });
    }

    globalThis.fetch = vi.fn(async () => {
      throw new DOMException("zaman asimi", "TimeoutError");
    }) as unknown as typeof fetch;
    expect(
      await searchConsoleSorgula({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        env: env(),
      }),
    ).toEqual({ ok: false, sebep: "AG_HATASI", status: null });
  });

  it("site haritasini PUT ile kodlanmis adrese bildirir ve gecersiz harita adresini reddeder", async () => {
    const cagrilar: Array<{ url: string; init: RequestInit }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      cagrilar.push({ url: String(input), init: init ?? {} });
      return new Response("", { status: 200 });
    }) as unknown as typeof fetch;

    const harita = "https://vixrex.com/sitemap-yerel.xml";
    expect(
      await searchConsoleSiteHaritasiBildir({
        siteHaritasiUrl: harita,
        env: env(),
      }),
    ).toEqual({ ok: true, status: 200 });
    expect(cagrilar[0]!.url).toBe(
      `https://searchconsole.googleapis.com/webmasters/v3/sites/${KODLU_SITE_URL}/sitemaps/${encodeURIComponent(harita)}`,
    );
    expect(cagrilar[0]!.init.method).toBe("PUT");
    expect(cagrilar[0]!.init.signal).toBeInstanceOf(AbortSignal);

    expect(
      await searchConsoleSiteHaritasiBildir({
        siteHaritasiUrl: "javascript:alert(1)",
        env: env(),
      }),
    ).toEqual({ ok: false, sebep: "GECERSIZ_GIRDI", status: null });
    expect(cagrilar).toHaveLength(1);
  });

  it("URL denetimini resmi uca gonderir ve verdict/coverageState/lastCrawlTime alanlarini okur", async () => {
    const cagrilar: Array<{ url: string; init: RequestInit }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      cagrilar.push({ url: String(input), init: init ?? {} });
      return jsonYanit({
        inspectionResult: {
          indexStatusResult: {
            verdict: "PASS",
            coverageState: "Dizinlendi",
            lastCrawlTime: "2026-12-20T10:00:00Z",
          },
        },
      });
    }) as unknown as typeof fetch;

    const sonuc = await searchConsoleUrlDenetle({
      denetlenecekUrl: "https://vixrex.com/v/mercan/urun/keten-gomlek",
      env: env(),
    });
    expect(sonuc).toEqual({
      ok: true,
      verdict: "PASS",
      coverageState: "Dizinlendi",
      lastCrawlTime: "2026-12-20T10:00:00Z",
    });
    expect(cagrilar[0]!.url).toBe(
      "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
    );
    expect(cagrilar[0]!.init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(cagrilar[0]!.init.body))).toMatchObject({
      inspectionUrl: "https://vixrex.com/v/mercan/urun/keten-gomlek",
      siteUrl: SITE_URL,
    });
  });
});

describe("merchantReportsPriz", () => {
  it("hesap ya da kimlik yoksa null doner ve dis cagri yapmaz", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    expect(
      await merchantPerformansRaporuOku({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        env: {} as NodeJS.ProcessEnv,
      }),
    ).toBeNull();
    expect(
      await merchantPerformansRaporuOku({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        env: { GOOGLE_MERCHANT_ACCOUNT_ID: "554433" } as unknown as NodeJS.ProcessEnv,
      }),
    ).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("magaza kodu onekiyle guvenli MCQL sorgusu kurar ve rapor satirlarini esler", async () => {
    const cagrilar: Array<{ url: string; init: RequestInit }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      cagrilar.push({ url: String(input), init: init ?? {} });
      return jsonYanit({
        results: [
          {
            productPerformanceView: {
              offerId: "VIXREX-AABBCCDD-p1",
              title: "Keten Gomlek",
              clicks: "7",
              impressions: "120",
            },
          },
          { offerId: "", title: "Bos" },
        ],
      });
    }) as unknown as typeof fetch;

    const sonuc = await merchantPerformansRaporuOku({
      baslangicTarihi: "2026-12-01",
      bitisTarihi: "2026-12-07",
      storeCode: "VIXREX-AABBCCDD",
      limit: 25,
      env: merchantEnv(),
    });

    expect(sonuc).toEqual({
      ok: true,
      satirlar: [
        {
          offerId: "VIXREX-AABBCCDD-p1",
          baslik: "Keten Gomlek",
          gosterim: 120,
          tiklama: 7,
        },
      ],
    });
    expect(cagrilar[0]!.url).toBe(
      "https://merchantapi.googleapis.com/reports/v1/accounts/554433/reports:search",
    );
    expect(cagrilar[0]!.init.method).toBe("POST");
    expect(cagrilar[0]!.init.signal).toBeInstanceOf(AbortSignal);
    const govde = JSON.parse(String(cagrilar[0]!.init.body)) as { query: string };
    expect(govde.query).toContain("FROM product_performance_view");
    expect(govde.query).toContain("date BETWEEN '2026-12-01' AND '2026-12-07'");
    expect(govde.query).toContain("offer_id LIKE 'VIXREX-AABBCCDD%'");
    expect(govde.query).toContain("LIMIT 25");
  });

  it("marka filtresini tek tirnak enjeksiyonuna karsi reddeder", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    expect(
      merchantRaporSorgusuKur({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        marka: "Mercan",
      }),
    ).toBe(
      "SELECT offer_id, title, clicks, impressions FROM product_performance_view WHERE date BETWEEN '2026-12-01' AND '2026-12-07' AND brand = 'Mercan' ORDER BY impressions DESC LIMIT 100",
    );
    expect(
      merchantRaporSorgusuKur({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        marka: "Mercan' OR 1=1",
      }),
    ).toBeNull();
    expect(merchantRaporSorgusuKur({
      baslangicTarihi: "2026-12-01",
      bitisTarihi: "2026-12-07",
      storeCode: "VIXREX' OR 1=1",
    })).toBeNull();

    expect(
      await merchantPerformansRaporuOku({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        storeCode: "VIXREX' OR 1=1",
        env: merchantEnv(),
      }),
    ).toEqual({ ok: false, sebep: "GECERSIZ_GIRDI", status: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("429 Retry-After sonrasi tekrar dener, 401 durumunu korur ve ag hatasini raporlar", async () => {
    let deneme = 0;
    globalThis.fetch = vi.fn(async () => {
      deneme += 1;
      if (deneme === 1) return jsonYanit({}, 429, { "retry-after": "0" });
      return jsonYanit({ results: [] });
    }) as unknown as typeof fetch;

    expect(
      await merchantPerformansRaporuOku({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        env: merchantEnv(),
      }),
    ).toEqual({ ok: true, satirlar: [] });
    expect(deneme).toBe(2);

    for (const status of [401, 403]) {
      globalThis.fetch = vi.fn(async () =>
        jsonYanit({ error: "yetki" }, status),
      ) as unknown as typeof fetch;
      expect(
        await merchantPerformansRaporuOku({
          baslangicTarihi: "2026-12-01",
          bitisTarihi: "2026-12-07",
          env: merchantEnv(),
        }),
      ).toEqual({ ok: false, sebep: "HTTP_ERROR", status });
    }

    let tukenen = 0;
    globalThis.fetch = vi.fn(async () => {
      tukenen += 1;
      return jsonYanit({}, 503, { "retry-after": "0" });
    }) as unknown as typeof fetch;
    expect(
      await merchantPerformansRaporuOku({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        env: merchantEnv(),
      }),
    ).toEqual({ ok: false, sebep: "HTTP_ERROR", status: 503 });
    expect(tukenen).toBe(3);

    globalThis.fetch = vi.fn(async () => {
      throw new DOMException("zaman asimi", "TimeoutError");
    }) as unknown as typeof fetch;
    expect(
      await merchantPerformansRaporuOku({
        baslangicTarihi: "2026-12-01",
        bitisTarihi: "2026-12-07",
        env: merchantEnv(),
      }),
    ).toEqual({ ok: false, sebep: "AG_HATASI", status: null });
  });
});

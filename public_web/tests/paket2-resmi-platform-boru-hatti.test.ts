import { generateKeyPairSync } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: mockGetSession,
    },
  },
}));

import {
  parseGoogleServiceAccountJson,
  resetGoogleAuthCacheForTests,
} from "@/lib/googleAuthPriz";
import {
  fetchSearchConsoleSearchAnalytics,
  inspectSearchConsoleUrl,
  listSearchConsoleSitemaps,
  searchConsoleYapilandirmasiVarMi,
} from "@/lib/searchConsolePriz";
import {
  fetchMerchantPerformanceReport,
  merchantReportsYapilandirmasiDurumu,
} from "@/lib/merchantReportsPriz";
import { verifyBotToken, verifyTurnstileToken } from "@/lib/recaptchaServer";
import { POST as verifyRecaptchaPost } from "@/app/api/verify-recaptcha/route";
import { GoogleOlcumKarti } from "@/app/v/[slug]/components/GoogleOlcumKarti";

function setFastRetryHeaders(status: number, body: Record<string, unknown> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "retry-after": "0" },
  });
}

function testEnv(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return { NODE_ENV: "test", ...overrides };
}

describe("Paket 2 Resmi Platform Boru Hatti", () => {
  const originalTurnstile = process.env.TURNSTILE_SECRET_KEY;
  const originalRecaptcha = process.env.RECAPTCHA_SECRET_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    resetGoogleAuthCacheForTests();
    delete process.env.TURNSTILE_SECRET_KEY;
    delete process.env.RECAPTCHA_SECRET_KEY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalTurnstile !== undefined) {
      process.env.TURNSTILE_SECRET_KEY = originalTurnstile;
    } else {
      delete process.env.TURNSTILE_SECRET_KEY;
    }
    if (originalRecaptcha !== undefined) {
      process.env.RECAPTCHA_SECRET_KEY = originalRecaptcha;
    } else {
      delete process.env.RECAPTCHA_SECRET_KEY;
    }
  });

  describe("googleAuthPriz", () => {
    it("parseGoogleServiceAccountJson duz JSON ve base64 JSON cozer, gecersiz girdiyi reddeder", () => {
      const testKey = generateKeyPairSync("rsa", {
        modulusLength: 2048,
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
        publicKeyEncoding: { type: "spki", format: "pem" },
      }).privateKey;
      const ham = JSON.stringify({
        client_email: "bot@proje.iam.gserviceaccount.com",
        private_key: testKey.replace(/\n/g, "\\n"),
      });
      const duz = parseGoogleServiceAccountJson(ham);
      expect(duz?.client_email).toBe("bot@proje.iam.gserviceaccount.com");
      expect(duz?.private_key).toBe(testKey);
      expect(duz?.token_uri).toBe("https://oauth2.googleapis.com/token");

      const b64 = Buffer.from(ham, "utf8").toString("base64");
      expect(parseGoogleServiceAccountJson(b64)?.client_email).toBe("bot@proje.iam.gserviceaccount.com");
      expect(parseGoogleServiceAccountJson("")).toBeNull();
      expect(parseGoogleServiceAccountJson('{"client_email":"x"}')).toBeNull();
      expect(
        parseGoogleServiceAccountJson(
          JSON.stringify({
            client_email: "bot@proje.iam.gserviceaccount.com",
            private_key: "gecersiz-anahtar-verisi",
          }),
        ),
      ).toBeNull();
    });
  });

  describe("searchConsolePriz", () => {
    it("yetki yoksa dis istek atmadan yapilandirilmadi doner", async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      expect(searchConsoleYapilandirmasiVarMi(testEnv())).toBe(false);
      const sonuc = await fetchSearchConsoleSearchAnalytics({
        siteUrl: "https://vixrex.com/",
        startDate: "2026-12-01",
        endDate: "2026-12-20",
        env: testEnv(),
      });

      expect(sonuc).toEqual({ durum: "yapilandirilmadi" });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("bos siteUrl veya eksik inspectionUrl icin dis istek atmadan hata doner", async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      const analyticsSonuc = await fetchSearchConsoleSearchAnalytics({
        siteUrl: "   ",
        startDate: "2026-12-01",
        endDate: "2026-12-20",
        env: testEnv({ GOOGLE_SEARCH_CONSOLE_ACCESS_TOKEN: "tok" }),
      });
      const urlSonuc = await inspectSearchConsoleUrl({
        siteUrl: "https://vixrex.com/",
        inspectionUrl: "",
        env: testEnv({ GOOGLE_SEARCH_CONSOLE_ACCESS_TOKEN: "tok" }),
      });

      expect(analyticsSonuc).toEqual({ durum: "hata", kod: "gecersiz_site_url" });
      expect(urlSonuc).toEqual({ durum: "hata", kod: "gecersiz_parametre" });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("searchAnalytics, sitemaps ve urlInspection uclarini resmi adreslerle salt-okunur cagirir", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              rows: [{ keys: ["kadikoy bosch"], clicks: 14, impressions: 180, ctr: 0.077, position: 3.2 }],
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              sitemap: [{ path: "https://vixrex.com/sitemap-yerel.xml", isPending: false }],
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              inspectionResult: {
                indexStatusResult: { verdict: "PASS", coverageState: "Submitted and indexed" },
              },
            }),
            { status: 200 },
          ),
        );
      vi.stubGlobal("fetch", fetchMock);

      const env = testEnv({ GOOGLE_SEARCH_CONSOLE_ACCESS_TOKEN: "gsc-token-1" });
      expect(searchConsoleYapilandirmasiVarMi(env)).toBe(true);

      const analytics = await fetchSearchConsoleSearchAnalytics({
        siteUrl: "https://vixrex.com/",
        startDate: "2026-12-01",
        endDate: "2026-12-20",
        dimensions: ["query"],
        env,
      });
      const sitemaps = await listSearchConsoleSitemaps({
        siteUrl: "https://vixrex.com/",
        env,
      });
      const inspect = await inspectSearchConsoleUrl({
        siteUrl: "https://vixrex.com/",
        inspectionUrl: "https://vixrex.com/marka/bosch",
        env,
      });

      expect(analytics.durum).toBe("ok");
      if (analytics.durum === "ok") {
        expect(analytics.satirlar[0]).toMatchObject({ keys: ["kadikoy bosch"], clicks: 14 });
      }
      expect(sitemaps.durum).toBe("ok");
      if (sitemaps.durum === "ok") {
        expect(sitemaps.sitemap[0]).toMatchObject({ path: "https://vixrex.com/sitemap-yerel.xml" });
      }
      expect(inspect.durum).toBe("ok");
      if (inspect.durum === "ok") {
        expect(inspect.sonuc).toMatchObject({
          inspectionResult: { indexStatusResult: { verdict: "PASS" } },
        });
      }

      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        "https://searchconsole.googleapis.com/webmasters/v3/sites/https%3A%2F%2Fvixrex.com%2F/searchAnalytics/query",
        expect.objectContaining({ method: "POST" }),
      );
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        "https://searchconsole.googleapis.com/webmasters/v3/sites/https%3A%2F%2Fvixrex.com%2F/sitemaps",
        expect.objectContaining({ method: "GET" }),
      );
      expect(fetchMock).toHaveBeenNthCalledWith(
        3,
        "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
        expect.objectContaining({ method: "POST" }),
      );
    });

    it("hatali yanitlari el yapimi retry olmadan http kodu ile doner", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(setFastRetryHeaders(429))
        .mockResolvedValueOnce(setFastRetryHeaders(503));
      vi.stubGlobal("fetch", fetchMock);

      const env = testEnv({ GOOGLE_SEARCH_CONSOLE_ACCESS_TOKEN: "gsc-token-2" });

      const gecici = await listSearchConsoleSitemaps({ siteUrl: "sc-domain:vixrex.com", env });
      expect(gecici).toEqual({ durum: "hata", kod: "http_429" });

      const kalici = await listSearchConsoleSitemaps({ siteUrl: "sc-domain:vixrex.com", env });
      expect(kalici).toEqual({ durum: "hata", kod: "http_503" });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe("merchantReportsPriz", () => {
    it("ozellik bayragi kapaliyken dis istek atmadan kapali doner", async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      expect(merchantReportsYapilandirmasiDurumu(testEnv())).toBe("kapali");
      const sonuc = await fetchMerchantPerformanceReport({
        query: "SELECT offer_id FROM product_view",
        env: testEnv({ GOOGLE_MERCHANT_ACCESS_TOKEN: "tok", GOOGLE_MERCHANT_ACCOUNT_ID: "123456" }),
      });

      expect(sonuc).toEqual({ durum: "kapali" });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("ozellik bayragi acikken gecersiz hesap no veya eksik yetkide yapilandirilmadi doner", async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      const badId = await fetchMerchantPerformanceReport({
        query: "SELECT offer_id FROM product_view",
        env: testEnv({
          GOOGLE_MERCHANT_REPORTS_ENABLED: "true",
          GOOGLE_MERCHANT_ACCOUNT_ID: "../123",
          GOOGLE_MERCHANT_ACCESS_TOKEN: "tok",
        }),
      });
      const noToken = await fetchMerchantPerformanceReport({
        query: "SELECT offer_id FROM product_view",
        env: testEnv({
          GOOGLE_MERCHANT_REPORTS_ENABLED: "1",
          GOOGLE_MERCHANT_ACCOUNT_ID: "123456",
        }),
      });

      expect(badId).toEqual({ durum: "yapilandirilmadi" });
      expect(noToken).toEqual({ durum: "yapilandirilmadi" });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("gecerli istekte reports:search ucuyla sonuc dondurur", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            results: [{ productPerformanceView: { offerId: "SKU-1", clicks: "25", impressions: "400" } }],
            nextPageToken: "next-1",
          }),
          { status: 200 },
        ),
      );
      vi.stubGlobal("fetch", fetchMock);

      const env = testEnv({
        GOOGLE_MERCHANT_REPORTS_ENABLED: "true",
        GOOGLE_MERCHANT_ACCOUNT_ID: "accounts/987654321",
        GOOGLE_MERCHANT_ACCESS_TOKEN: "mc-token-1",
      });

      const okSonuc = await fetchMerchantPerformanceReport({
        query: "SELECT offer_id, clicks, impressions FROM product_performance_view",
        env,
      });

      expect(okSonuc).toEqual({
        durum: "ok",
        sonuc: {
          results: [{ productPerformanceView: { offerId: "SKU-1", clicks: "25", impressions: "400" } }],
          nextPageToken: "next-1",
        },
      });
      expect(fetchMock).toHaveBeenCalledWith(
        "https://merchantapi.googleapis.com/reports/v1/accounts/987654321/reports:search",
        expect.objectContaining({ method: "POST" }),
      );
    });

    it("hatali yanitlari el yapimi retry olmadan http kodu ile doner", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(setFastRetryHeaders(429))
        .mockResolvedValueOnce(setFastRetryHeaders(503));
      vi.stubGlobal("fetch", fetchMock);

      const env = testEnv({
        GOOGLE_MERCHANT_REPORTS_ENABLED: "true",
        GOOGLE_MERCHANT_ACCOUNT_ID: "987654321",
        GOOGLE_MERCHANT_ACCESS_TOKEN: "mc-token-2",
      });

      const ilk = await fetchMerchantPerformanceReport({
        query: "SELECT offer_id FROM product_view",
        env,
      });
      expect(ilk).toEqual({ durum: "hata", kod: "http_429" });

      const ikincisi = await fetchMerchantPerformanceReport({
        query: "SELECT offer_id FROM product_view",
        env,
      });
      expect(ikincisi).toEqual({ durum: "hata", kod: "http_503" });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe("Cloudflare Turnstile siteverify", () => {
    it("TURNSTILE_SECRET_KEY tanimliyken challenges.cloudflare.com uzerinden dogrulama yapar ve uyusmayan aksiyonu reddeder", async () => {
      process.env.TURNSTILE_SECRET_KEY = "turnstile-secret-test";
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ success: true, action: "booking_create" }), { status: 200 }),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ success: true, action: "farkli_aksiyon" }), { status: 200 }),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ success: false, "error-codes": ["invalid-input-response"] }),
            { status: 200 },
          ),
        );
      vi.stubGlobal("fetch", fetchMock);

      const gecerli = await verifyBotToken("cf-tok-1", "booking_create");
      expect(gecerli).toEqual({ success: true, action: "booking_create" });
      expect(fetchMock).toHaveBeenCalledWith(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        expect.objectContaining({ method: "POST" }),
      );

      const uyusmaz = await verifyTurnstileToken("cf-tok-2", { expectedAction: "booking_create" });
      expect(uyusmaz).toEqual({ success: false, error: "Action mismatch", action: "farkli_aksiyon" });

      const yanit = await verifyRecaptchaPost(
        new NextRequest("http://localhost/api/verify-recaptcha", {
          method: "POST",
          body: JSON.stringify({ token: "cf-tok-3", action: "booking_create" }),
        }),
      );
      expect(yanit.status).toBe(403);
      await expect(yanit.json()).resolves.toMatchObject({
        success: false,
        error: "Turnstile verification failed",
      });
    });
  });

  describe("GoogleOlcumKarti lazy ve sifir illuzyon", () => {
    it("ilk renderda otomatik API cagrisi yapmaz ve sahte 0 basmaz", () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      const html = renderToStaticMarkup(createElement(GoogleOlcumKarti));

      expect(html).toContain("Google Ölçümlerini Göster");
      expect(html).not.toContain(">0<");
      expect(html).not.toContain("görüntüleme");
      expect(fetchMock).not.toHaveBeenCalled();
      expect(mockGetSession).not.toHaveBeenCalled();
    });
  });
});

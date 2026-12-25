import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const googleAuthMock = vi.hoisted(() => ({
  getAccessToken: vi.fn(),
}));

vi.mock("google-auth-library", () => ({
  GoogleAuth: class {
    async getClient() {
      return {
        getAccessToken: googleAuthMock.getAccessToken,
        credentials: { expiry_date: Date.now() + 3600_000 },
      };
    }
  },
  OAuth2Client: class {
    credentials = { expiry_date: Date.now() + 3600_000 };
    setCredentials() {}
    async getAccessToken() {
      return googleAuthMock.getAccessToken();
    }
  },
}));

import { resetGoogleAuthCacheForTests } from "../src/lib/googleAuthPriz";
import { fetchMerchantPerformanceReport } from "../src/lib/merchantReportsPriz";

describe("merchantReportsPriz", () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    resetGoogleAuthCacheForTests();
    googleAuthMock.getAccessToken.mockReset();
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.restoreAllMocks();
  });

  it("kapali flag oldugunda fetch yapmadan kapali doner", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const sonuc = await fetchMerchantPerformanceReport({
      query: "SELECT id FROM product_view",
      env: { GOOGLE_MERCHANT_REPORTS_ENABLED: "false", GOOGLE_MERCHANT_ACCOUNT_ID: "123" } as unknown as NodeJS.ProcessEnv,
    });

    expect(sonuc).toEqual({ durum: "kapali" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("acik ama hesap kimligi yoksa yapilandirilmadi doner", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const sonuc = await fetchMerchantPerformanceReport({
      query: "SELECT id FROM product_view",
      env: { GOOGLE_MERCHANT_REPORTS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv,
    });

    expect(sonuc).toEqual({ durum: "yapilandirilmadi" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

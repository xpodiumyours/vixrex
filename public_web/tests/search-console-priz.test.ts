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
import { fetchSearchConsoleSearchAnalytics } from "../src/lib/searchConsolePriz";

describe("searchConsolePriz", () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    resetGoogleAuthCacheForTests();
    googleAuthMock.getAccessToken.mockReset();
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("yapilandirma yoksa durum yapilandirilmadi doner", async () => {
    const sonuc = await fetchSearchConsoleSearchAnalytics({
      siteUrl: "https://example.com/",
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      env: {} as NodeJS.ProcessEnv,
    });
    expect(sonuc).toEqual({ durum: "yapilandirilmadi" });
  });

  it("basarili yaniti doner", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ rows: [{ clicks: 1 }] }), { status: 200 }),
    ) as unknown as typeof fetch;

    const sonuc = await fetchSearchConsoleSearchAnalytics({
      siteUrl: "https://example.com/",
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      env: { GOOGLE_SEARCH_CONSOLE_ACCESS_TOKEN: "token-1" } as unknown as NodeJS.ProcessEnv,
    });

    expect(sonuc.durum).toBe("ok");
    if (sonuc.durum === "ok") {
      expect(sonuc.satirlar).toEqual([{ clicks: 1 }]);
    }
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("429 sonrasında el yapımı retry yapmaz", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("slow", { status: 429, headers: { "Retry-After": "1" } })) as unknown as typeof fetch;

    const sonuc = await fetchSearchConsoleSearchAnalytics({
      siteUrl: "https://example.com/",
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      env: { GOOGLE_SEARCH_CONSOLE_ACCESS_TOKEN: "token-1" } as unknown as NodeJS.ProcessEnv,
    });
    expect(sonuc).toEqual({ durum: "hata", kod: "http_429" });
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });
});

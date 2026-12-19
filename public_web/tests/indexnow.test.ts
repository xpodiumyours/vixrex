import { afterEach, describe, expect, it, vi } from "vitest";
import {
  filterEligibleIndexNowUrls,
  getIndexNowKey,
  getIndexNowKeyLocation,
  notifyIndexNowUrls,
} from "../src/lib/indexNow";
import { GET as getIndexNowKeyRoute } from "../src/app/indexnow-key.txt/route";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  vi.restoreAllMocks();
});

describe("indexNow", () => {
  it("getIndexNowKey ayni ortamda deterministik 32 karakterlik hex anahtar uretir", () => {
    delete process.env.INDEXNOW_KEY;
    process.env.NEXT_PUBLIC_SITE_URL = "https://vixrex.com";

    const first = getIndexNowKey();
    const second = getIndexNowKey();

    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{32}$/);
  });

  it("getIndexNowKey gecerli ortam anahtarini oldugu gibi kullanir", () => {
    process.env.INDEXNOW_KEY = "Abcdefghijklmnop1234";
    process.env.NEXT_PUBLIC_SITE_URL = "https://vixrex.com";

    expect(getIndexNowKey()).toBe("Abcdefghijklmnop1234");
  });

  it("indexnow-key.txt rotasi anahtari text/plain ve 86400 cache ile dondurur", async () => {
    delete process.env.INDEXNOW_KEY;
    process.env.NEXT_PUBLIC_SITE_URL = "https://vixrex.com";

    const response = await getIndexNowKeyRoute();
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=86400, s-maxage=86400");
    expect(body).toBe(getIndexNowKey());
  });

  it("filterEligibleIndexNowUrls yalniz kanonik public URLleri kabul eder", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://vixrex.com";

    const filtered = filterEligibleIndexNowUrls([
      "/v/ornek-magaza",
      "https://vixrex.com/kesfet",
      "https://vixrex.com/v/ornek-magaza?utm=1",
      "https://vixrex.com/app/panel",
      "https://vixrex.com/api/products",
      "http://localhost:3000/v/local",
      "https://127.0.0.1/v/local",
      "https://demo.local/v/local",
      "https://baska.com/v/ornek-magaza",
      "/v/ornek-magaza#fragman",
      "/sitemap.xml",
      "/sitemap.xml",
    ]);

    expect(filtered).toEqual([
      "https://vixrex.com/v/ornek-magaza",
      "https://vixrex.com/kesfet",
      "https://vixrex.com/sitemap.xml",
    ]);
    expect(getIndexNowKeyLocation()).toBe("https://vixrex.com/indexnow-key.txt");
  });

  it("notifyIndexNowUrls basarili yanitta resmi payload gonderir", async () => {
    delete process.env.INDEXNOW_KEY;
    process.env.NEXT_PUBLIC_SITE_URL = "https://vixrex.com";

    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init });
      return new Response(null, { status: 202 });
    };

    const result = await notifyIndexNowUrls(
      ["/v/ornek-magaza", "/kesfet"],
      { fetchImpl, allowNonProdForTest: true },
    );

    expect(result).toEqual({ sent: true, status: 202, urlCount: 2 });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://api.indexnow.org/indexnow");

    const body = JSON.parse(String(calls[0]?.init?.body));
    expect(body).toEqual({
      host: "vixrex.com",
      key: getIndexNowKey(),
      keyLocation: "https://vixrex.com/indexnow-key.txt",
      urlList: [
        "https://vixrex.com/v/ornek-magaza",
        "https://vixrex.com/kesfet",
      ],
    });
    expect(calls[0]?.init?.method).toBe("POST");
    expect((calls[0]?.init?.headers as Record<string, string>)["content-type"]).toBe("application/json; charset=utf-8");
  });

  it("notifyIndexNowUrls ag hatasinda fail-open doner", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://vixrex.com";

    const fetchImpl: typeof fetch = async () => {
      throw new Error("network down");
    };

    const result = await notifyIndexNowUrls(["/v/ornek-magaza"], {
      fetchImpl,
      allowNonProdForTest: true,
    });

    expect(result).toEqual({ sent: false, reason: "NETWORK_ERROR", urlCount: 1 });
  });
});

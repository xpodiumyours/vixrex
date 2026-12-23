import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.test",
  buildSiteUrl: (path = "/") => new URL(path, "https://vixrex.test/").toString(),
}));

import { GET } from "@/app/robots.txt/route";

describe("robots.txt 2026 arama ve alıntı botları", () => {
  it("mevcut botları korurken 2026 botlarını da tam izin listesine ekler", async () => {
    const text = await (await GET()).text();

    for (const bot of [
      "*",
      "OAI-SearchBot",
      "OAI-AdsBot",
      "ChatGPT-User",
      "GPTBot",
      "PerplexityBot",
      "Perplexity-User",
      "ClaudeBot",
      "Claude-SearchBot",
      "Claude-User",
      "Google-Extended",
      "Applebot-Extended",
      "Bingbot",
    ]) {
      expect(text).toContain(`User-agent: ${bot}\nAllow: /`);
    }

    expect(text).toContain("Disallow: /api/*");
    expect(text).toContain("Disallow: /app");
    expect(text).toContain("Disallow: /sahip-vitrin");
    expect(text).not.toContain("Disallow: /v/*/randevu-yonetim");
    expect(text).toContain("Sitemap: https://vixrex.test/sitemap.xml");
    expect(text).toContain("Sitemap: https://vixrex.test/sitemap-yerel.xml");
  });
});

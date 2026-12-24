import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.test",
  buildSiteUrl: (path = "/") => new URL(path, "https://vixrex.test/").toString(),
}));

import { GET } from "@/app/robots.txt/route";

describe("robots.txt 2026 arama ve alıntı botları", () => {
  it("arama ve kullanıcı botlarına izin verirken eğitim botlarını ve feeds yolunu engeller", async () => {
    const text = await (await GET()).text();

    for (const bot of [
      "Googlebot",
      "Bingbot",
      "OAI-SearchBot",
      "ChatGPT-User",
      "PerplexityBot",
      "Perplexity-User",
      "Claude-SearchBot",
      "Claude-User",
    ]) {
      expect(text).toContain(`User-agent: ${bot}\nAllow: /`);
    }

    for (const bot of [
      "GPTBot",
      "ClaudeBot",
      "Google-Extended",
      "Applebot-Extended",
      "CCBot",
      "Bytespider",
    ]) {
      expect(text).toContain(`User-agent: ${bot}\nDisallow: /`);
    }

    expect(text).toContain("Disallow: /feeds/*");
    expect(text).toContain("Disallow: /api/*");
    expect(text).toContain("Disallow: /app");
    expect(text).toContain("Sitemap: https://vixrex.test/sitemap.xml");
    expect(text).toContain("Sitemap: https://vixrex.test/sitemap-yerel.xml");
  });
});

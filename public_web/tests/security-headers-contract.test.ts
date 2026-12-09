import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

async function loadRootSecurityHeaders(): Promise<Map<string, string>> {
  const rules = await nextConfig.headers!();
  const rootRule = rules.find((rule) => rule.source === "/(.*)") ?? rules[0];
  return new Map((rootRule?.headers ?? []).map((h) => [h.key, h.value]));
}

function parseCspDirectives(csp: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const part of csp.split(";")) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length > 0) {
      map.set(tokens[0], tokens.slice(1));
    }
  }
  return map;
}

describe("Content-Security-Policy calisma zamani sozlesmesi", () => {
  it("tum temel guvenlik basliklarini ve CSP yonergelerini uretir", async () => {
    const headers = await loadRootSecurityHeaders();
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");

    const csp = headers.get("Content-Security-Policy") ?? "";
    const directives = parseCspDirectives(csp);

    expect(directives.get("frame-ancestors")).toEqual(["'none'"]);
    expect(directives.get("form-action")).toEqual(["'self'"]);
    expect(directives.get("script-src")).not.toContain("'unsafe-eval'");
    expect(directives.get("script-src")).toEqual(
      expect.arrayContaining([
        "https://challenges.cloudflare.com",
        "https://www.google.com",
        "https://www.gstatic.com",
        "https://www.googletagmanager.com",
      ]),
    );
    expect(directives.get("connect-src")).toEqual(
      expect.arrayContaining([
        "https://*.supabase.co",
        "wss://*.supabase.co",
        "https://www.googleapis.com",
        "https://*.ingest.sentry.io",
        "https://*.ingest.de.sentry.io",
        "https://*.ingest.us.sentry.io",
      ]),
    );
    expect(directives.get("img-src")).not.toContain("*");
    expect(directives.get("img-src")).toEqual(
      expect.arrayContaining([
        "https://*.supabase.co",
        "https://*.r2.dev",
        "https://cdn.vixrex.com",
        "https://*.cdninstagram.com",
        "https://images.unsplash.com",
        "https://api.qrserver.com",
        "https://i.ytimg.com",
        "https://img.youtube.com",
      ]),
    );
    expect(directives.get("frame-src")).toEqual(
      expect.arrayContaining([
        "https://challenges.cloudflare.com",
        "https://www.google.com",
        "https://maps.google.com",
        "https://www.youtube.com",
        "https://www.youtube-nocookie.com",
      ]),
    );
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { COOKIE_CONSENT_KEY, parseConsentSnapshot, writeConsent } from "../src/lib/cookieConsent";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("R02-CEREZ-01: degistirilebilir cerez tercihleri", () => {
  it("bozuk veya string degerleri yanlislikla acik riza saymaz", () => {
    expect(parseConsentSnapshot(JSON.stringify({ analytics: "false", marketing: "false" }))).toBeNull();
    expect(parseConsentSnapshot(JSON.stringify({ analytics: false, marketing: false }))?.analytics).toBe(false);
  });

  it("analitik izni geri alinirken Google Analytics ayni olay icinde devre disi birakilir", () => {
    const values = new Map<string, string>();
    const dispatchEvent = vi.fn();
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-VIXREX-TEST");
    vi.stubGlobal("CustomEvent", class { constructor(public type: string, public init: object) {} });
    vi.stubGlobal("window", {
      localStorage: { setItem: (key: string, value: string) => values.set(key, value) },
      dispatchEvent,
    });

    writeConsent({ analytics: true, marketing: false });
    expect((window as unknown as Record<string, unknown>)["ga-disable-G-VIXREX-TEST"]).toBe(false);

    writeConsent({ analytics: false, marketing: false });
    expect((window as unknown as Record<string, unknown>)["ga-disable-G-VIXREX-TEST"]).toBe(true);
    expect(JSON.parse(values.get(COOKIE_CONSENT_KEY) ?? "{}").analytics).toBe(false);
    expect(dispatchEvent).toHaveBeenCalledTimes(2);
  });

  it("analitik rizasi geri alininca yalniz Google Analytics cerezlerini temizler", () => {
    const deletions: string[] = [];
    const saved = new Map<string, string>();
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-VIXREX-TEST");
    vi.stubGlobal("CustomEvent", class { constructor(public type: string, public init: object) {} });
    vi.stubGlobal("document", {
      get cookie() { return "_ga=client; _ga_TEST=session; _gid=legacy; vixrex_session=retain"; },
      set cookie(value: string) { deletions.push(value); },
    });
    vi.stubGlobal("window", {
      location: { hostname: "www.vixrex.com" },
      localStorage: { setItem: (key: string, value: string) => saved.set(key, value) },
      dispatchEvent: vi.fn(),
    });

    writeConsent({ analytics: false, marketing: false });

    expect(deletions.some((item) => item.startsWith("_ga=;") && item.includes("Domain=vixrex.com"))).toBe(true);
    expect(deletions.some((item) => item.startsWith("_ga_TEST=;"))).toBe(true);
    expect(deletions.some((item) => item.startsWith("_gid=;"))).toBe(true);
    expect(deletions.some((item) => item.startsWith("vixrex_session=;"))).toBe(false);
    expect(saved.has(COOKIE_CONSENT_KEY)).toBe(true);
    expect((window as unknown as Record<string, unknown>)["ga-disable-G-VIXREX-TEST"]).toBe(true);
  });
});

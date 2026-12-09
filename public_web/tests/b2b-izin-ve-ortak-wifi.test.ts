import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fingerprintClient,
  fingerprintSharedNetworkClient,
  normalizeClientIp,
} from "@/lib/rentDemoSecurity";

describe("Ortak Wi-Fi kota izolasyonu ve IPv6 /64 normalizasyonu", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sikistirilmis :: IPv6 adreslerini tam /64 on ekine acar ve ortak Wi-Fi kota carpanini en fazla 2 platform ailesiyle sinirlar", () => {
    vi.stubEnv("RATE_LIMIT_SECRET", "ortak-wifi-test-gizli-anahtar-2026");

    expect(normalizeClientIp("2001:0db8:85a3:0000:1111:2222:3333:4444")).toBe(
      "2001:0db8:85a3:0000",
    );
    expect(normalizeClientIp("2001:db8::1")).toBe("2001:0db8:0000:0000");
    expect(normalizeClientIp("2001:db8::abcd:1234:5678:9999")).toBe("2001:0db8:0000:0000");
    expect(normalizeClientIp("fe80::1%eth0")).toBe("fe80:0000:0000:0000");

    const istekMobil = new Request("https://vixrex.com/api/rent-demo", {
      headers: {
        "x-vercel-forwarded-for": "88.240.10.20",
        "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
        "sec-ch-ua-platform": '"iOS"',
      },
    });
    const istekMasaustu = new Request("https://vixrex.com/api/rent-demo", {
      headers: {
        "x-vercel-forwarded-for": "88.240.10.20",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        "sec-ch-ua-platform": '"Windows"',
      },
    });

    expect(fingerprintSharedNetworkClient(istekMobil, { recaptchaVerified: false })).toBe(
      fingerprintClient("88.240.10.20"),
    );
    expect(fingerprintSharedNetworkClient(istekMobil, { recaptchaVerified: true })).not.toBe(
      fingerprintSharedNetworkClient(istekMasaustu, { recaptchaVerified: true }),
    );

    const olasiKovalar = new Set<string>();
    for (let i = 0; i < 32; i += 1) {
      const r = new Request("https://vixrex.com/api/rent-demo", {
        headers: {
          "x-vercel-forwarded-for": "88.240.10.20",
          "user-agent": i % 2 === 0 ? `Mozilla/5.0 (Linux; Android ${i})` : `Mozilla/5.0 (Windows NT ${i})`,
        },
      });
      olasiKovalar.add(fingerprintSharedNetworkClient(r, { recaptchaVerified: true }));
    }
    expect(olasiKovalar.size).toBe(2);
  });
});

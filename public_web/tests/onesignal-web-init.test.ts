import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { describe, expect, it } from "vitest";
import {
  oneSignalBaslatilabilirMi,
  oneSignalKimlikKarari,
  ONESIGNAL_SDK_URL,
} from "../src/components/notifications/OneSignalWebInit";

const oku = (p: string) => readFileSync(resolve(__dirname, p), "utf8");

describe("OneSignalWebInit — çerez onayı ve oturum senkronu", () => {
  it("çerez tercihi seçilmeden veya appId olmadan SDK başlatılmaz", () => {
    expect(oneSignalBaslatilabilirMi(undefined, null)).toBe(false);
    expect(oneSignalBaslatilabilirMi("", { necessary: true, analytics: true, marketing: true, updatedAt: "2026-12-01" })).toBe(false);
    expect(oneSignalBaslatilabilirMi("app-123", null)).toBe(false);
    expect(
      oneSignalBaslatilabilirMi("app-123", {
        necessary: true,
        analytics: false,
        marketing: false,
        updatedAt: "2026-12-01",
      }),
    ).toBe(false);
    expect(
      oneSignalBaslatilabilirMi("app-123", {
        necessary: true,
        analytics: false,
        marketing: true,
        updatedAt: "2026-12-01",
      }),
    ).toBe(true);
  });

  it("giriş yapan gerçek kullanıcıda login, çıkışta logout ve anonim kullanıcıda işlem yapmama kararı üretir", () => {
    expect(oneSignalKimlikKarari(null, null)).toEqual({ eylem: "yok" });
    expect(oneSignalKimlikKarari({ id: "anon-1", is_anonymous: true }, null)).toEqual({ eylem: "yok" });

    expect(oneSignalKimlikKarari({ id: "user-1", is_anonymous: false }, null)).toEqual({
      eylem: "login",
      userId: "user-1",
    });
    expect(oneSignalKimlikKarari({ id: "user-1", is_anonymous: false }, "user-1")).toEqual({
      eylem: "yok",
    });
    expect(oneSignalKimlikKarari({ id: "user-2", is_anonymous: false }, "user-1")).toEqual({
      eylem: "login",
      userId: "user-2",
    });
    expect(oneSignalKimlikKarari(null, "user-1")).toEqual({ eylem: "logout" });
    expect(oneSignalKimlikKarari({ id: "anon-2", is_anonymous: true }, "user-1")).toEqual({
      eylem: "logout",
    });
  });

  it("SDK adresi, CSP izinleri, service worker ve Edge Function CORS origin'i uyumludur", () => {
    expect(ONESIGNAL_SDK_URL).toBe("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js");
    expect(existsSync(resolve(__dirname, "../public/OneSignalSDKWorker.js"))).toBe(true);
    const worker = oku("../public/OneSignalSDKWorker.js");
    expect(worker).toContain("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");

    const nextConfig = oku("../next.config.ts");
    expect(nextConfig).toContain("https://cdn.onesignal.com");
    expect(nextConfig).toContain("https://onesignal.com");
    expect(nextConfig).toContain("https://*.onesignal.com");

    const layout = oku("../src/app/layout.tsx");
    expect(layout).toContain("<OneSignalWebInit />");

    const edgeFn = oku("../../supabase/functions/send-booking-push/index.ts");
    expect(edgeFn).toContain("const ALLOWED_ORIGIN = 'https://vixrex.com';");
    expect(edgeFn).not.toContain("vixrex-public.vercel.app");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GUEST_DEVICE_COOKIE,
  GUEST_DEVICE_MAX_AGE_SECONDS,
  signGuestDeviceBinding,
  signOwnerSession,
  verifyGuestDeviceBinding,
} from "@/lib/ownerSession";

describe("misafir cihaz sahiplik bağı (14 günlük HttpOnly HMAC çerez)", () => {
  const runtimeTestDegeri = "owner-workspace-runtime-test-value-20261024";
  const editToken = "cd".repeat(32);

  beforeEach(() => {
    vi.stubEnv("OWNER_SESSION_SECRET", runtimeTestDegeri);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("çerez adı sabittir ve 14 günlük deneme ömrüne sahiptir", () => {
    expect(GUEST_DEVICE_COOKIE).toBe("vixrex_guest_device");
    expect(GUEST_DEVICE_MAX_AGE_SECONDS).toBe(14 * 24 * 60 * 60);
  });

  it("imzalanan misafir cihaz bağını doğrular ve bozulmuş/yanlış tür çerezi reddeder", () => {
    const token = signGuestDeviceBinding("sananr-test", editToken);
    expect(verifyGuestDeviceBinding(token)).toEqual({
      slug: "sananr-test",
      editToken,
    });

    // Bozulmuş imza reddedilir
    expect(verifyGuestDeviceBinding(`${token}x`)).toBeNull();

    // Normal sahip oturumu çerezi misafir cihaz bağı olarak kabul edilmez
    const ownerCookie = signOwnerSession(
      "11111111-1111-4111-8111-111111111111",
      "sananr-test",
      "ab".repeat(32),
    );
    expect(verifyGuestDeviceBinding(ownerCookie)).toBeNull();
  });
});

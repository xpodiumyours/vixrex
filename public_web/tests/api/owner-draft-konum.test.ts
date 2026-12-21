import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nominatimAdresiniCoz } from "@/lib/konumCozumleme";
import { signOwnerSession } from "@/lib/ownerSession";

const mocks = vi.hoisted(() => ({
  cookieDegeri: undefined as string | undefined,
  adminRpc: vi.fn(),
  anonRpc: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (ad: string) =>
      ad === "vixrex_owner_session" && mocks.cookieDegeri
        ? { value: mocks.cookieDegeri }
        : undefined,
  })),
}));
vi.mock("@/lib/guestDeviceSession", () => ({
  renewOwnerSessionFromGuestDevice: vi.fn(async () => null),
  setOwnerSessionCookie: vi.fn(),
}));
vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({ rpc: mocks.adminRpc }),
}));
vi.mock("@/lib/workingDraftBroadcast", () => ({
  broadcastTaslakGuncellendi: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ rpc: mocks.anonRpc }),
}));

import { POST as ownerDraftPost } from "@/app/api/owner-draft/route";

const SLUG = "taslak-konum-testi";
const STORE_ID = "11111111-1111-1111-1111-111111111111";
const SESSION_TOKEN = "ab".repeat(32);

const KUTAHYA_NOMINATIM = {
  display_name: "Cumhuriyet Mahallesi, Porselen Caddesi, Merkez, Kütahya, Türkiye",
  address: {
    road: "Porselen Caddesi",
    suburb: "Cumhuriyet Mahallesi",
    town: "Merkez",
    city: "Kütahya",
  },
};

function istek(govde: unknown) {
  return new NextRequest("http://localhost/api/owner-draft", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(govde),
  });
}

describe("/api/owner-draft konum alanları", () => {
  beforeEach(() => {
    vi.stubEnv("OWNER_SESSION_SECRET", "konum-testi-imza-anahtari-".repeat(2));
    mocks.cookieDegeri = signOwnerSession(STORE_ID, SLUG, SESSION_TOKEN);
    mocks.adminRpc.mockResolvedValue({
      data: [{ allowed: true, retry_after_seconds: 0 }],
      error: null,
    });
    mocks.anonRpc.mockResolvedValue({ data: { draft_version: 12 }, error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("GPS ters geokodlamasından çözülen il ve ilçe 200 ile kaydedilir", async () => {
    const konum = nominatimAdresiniCoz(KUTAHYA_NOMINATIM);
    expect(konum).toEqual({
      provinceName: "Kütahya",
      districtName: "Merkez",
      address: "Cumhuriyet Mahallesi, Porselen Caddesi, Merkez, Kütahya",
    });

    for (const [anahtar, deger] of [
      ["il", konum?.provinceName],
      ["ilce", konum?.districtName],
    ] as const) {
      const cevap = await ownerDraftPost(
        istek({ slug: SLUG, anahtar, deger, clientId: null }),
      );
      expect(cevap.status).toBe(200);
      await expect(cevap.json()).resolves.toMatchObject({
        tamam: true,
        anahtar,
        deger,
      });
    }

    expect(mocks.anonRpc).toHaveBeenCalledTimes(2);
    expect(mocks.anonRpc).toHaveBeenNthCalledWith(1, "update_working_draft_field", {
      p_session_token: SESSION_TOKEN,
      p_key: "province_name",
      p_value: "Kütahya",
    });
    expect(mocks.anonRpc).toHaveBeenNthCalledWith(2, "update_working_draft_field", {
      p_session_token: SESSION_TOKEN,
      p_key: "district_name",
      p_value: "Merkez",
    });
  });

  it.each([
    ["boş ilçe", "ilce", ""],
    ["boş il", "il", null],
    ["sınırı aşan il", "il", "K".repeat(61)],
  ])("%s 422 ile reddedilir ve taslağa yazılmaz", async (_ad, anahtar, deger) => {
    const cevap = await ownerDraftPost(
      istek({ slug: SLUG, anahtar, deger, clientId: null }),
    );
    expect(cevap.status).toBe(422);
    expect(mocks.anonRpc).not.toHaveBeenCalled();
  });
});

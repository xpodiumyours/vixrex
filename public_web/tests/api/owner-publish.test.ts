import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GUEST_DEVICE_COOKIE,
  OWNER_SESSION_COOKIE,
  signOwnerSession,
  verifyGuestDeviceBinding,
  verifyOwnerSession,
} from "@/lib/ownerSession";

const mocks = vi.hoisted(() => ({
  cookieDegeri: undefined as string | undefined,
  publishRpc: vi.fn(),
  slugYenile: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (ad: string) =>
      ad === "vixrex_owner_session" && mocks.cookieDegeri
        ? { value: mocks.cookieDegeri }
        : undefined,
  })),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ rpc: mocks.publishRpc }),
}));
vi.mock("@/lib/taslakSlugYenile", () => ({
  taslakSluginiYenileVeGorselEsitle: mocks.slugYenile,
}));
vi.mock("@/lib/esnafYayinOtomasyonu", () => ({
  triggerEsnafKurumsalYayinOtomasyonu: vi.fn(async () => ({})),
}));
vi.mock("@/lib/trafikIzKaydet", () => ({
  trafikIzKaydet: vi.fn(async () => undefined),
}));

import { POST as ownerPublishPost } from "@/app/api/owner-publish/route";

const STORE_ID = "11111111-1111-1111-1111-111111111111";
const ESKI_SLUG = "taslak-mxx8o8i2-5k5l646e";
const YENI_SLUG = "casper-porselen-butik";
const SESSION_TOKEN = "ab".repeat(32);
const EDIT_TOKEN = "cd".repeat(32);

function istek(govde: unknown) {
  return new NextRequest("http://localhost/api/owner-publish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(govde),
  });
}

describe("/api/owner-publish slug yenilemesi", () => {
  beforeEach(() => {
    vi.stubEnv("OWNER_SESSION_SECRET", "owner-publish-testi-anahtari-".repeat(2));
    mocks.cookieDegeri = signOwnerSession(STORE_ID, ESKI_SLUG, SESSION_TOKEN);
    mocks.publishRpc.mockResolvedValue({ data: { live_version: 3 }, error: null });
    mocks.slugYenile.mockResolvedValue({
      yeniSlug: YENI_SLUG,
      editToken: EDIT_TOKEN,
      userId: null,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("taslak slug yayında gerçek ada dönünce sahip oturumu yeni slug ile tazelenir", async () => {
    const cevap = await ownerPublishPost(istek({ slug: ESKI_SLUG }));

    expect(cevap.status).toBe(200);
    await expect(cevap.json()).resolves.toMatchObject({
      tamam: true,
      slug: YENI_SLUG,
      canliSurum: 3,
    });

    const oturumCerezi = cevap.cookies.get(OWNER_SESSION_COOKIE)?.value;
    expect(oturumCerezi).toBeTruthy();
    expect(verifyOwnerSession(oturumCerezi, YENI_SLUG)).toEqual({
      storeId: STORE_ID,
      slug: YENI_SLUG,
      sessionToken: SESSION_TOKEN,
    });
    expect(verifyOwnerSession(oturumCerezi, ESKI_SLUG)).toBeNull();

    const misafirCerezi = cevap.cookies.get(GUEST_DEVICE_COOKIE)?.value;
    expect(verifyGuestDeviceBinding(misafirCerezi)).toEqual({
      slug: YENI_SLUG,
      editToken: EDIT_TOKEN,
    });
  });

  it("slug değişmezse çerez yeniden yazılmaz ve eski slug oturumu korunur", async () => {
    mocks.slugYenile.mockResolvedValueOnce(null);

    const cevap = await ownerPublishPost(istek({ slug: ESKI_SLUG }));

    expect(cevap.status).toBe(200);
    await expect(cevap.json()).resolves.toMatchObject({ slug: ESKI_SLUG });
    expect(cevap.cookies.get(OWNER_SESSION_COOKIE)).toBeUndefined();
    expect(cevap.cookies.get(GUEST_DEVICE_COOKIE)).toBeUndefined();
  });

  it("hesaba bağlı vitrinde yalnız sahip oturumu tazelenir, misafir bağı yazılmaz", async () => {
    mocks.slugYenile.mockResolvedValueOnce({
      yeniSlug: YENI_SLUG,
      editToken: EDIT_TOKEN,
      userId: "22222222-2222-2222-2222-222222222222",
    });

    const cevap = await ownerPublishPost(istek({ slug: ESKI_SLUG }));

    expect(cevap.status).toBe(200);
    expect(verifyOwnerSession(cevap.cookies.get(OWNER_SESSION_COOKIE)?.value, YENI_SLUG)).not.toBeNull();
    expect(cevap.cookies.get(GUEST_DEVICE_COOKIE)).toBeUndefined();
  });

  it("yayın kapısı 409 DRAFT_STALE dönerse hata aynen korunur", async () => {
    mocks.publishRpc.mockResolvedValueOnce({
      data: null,
      error: { message: "DRAFT_STALE" },
    });

    const cevap = await ownerPublishPost(istek({ slug: ESKI_SLUG }));

    expect(cevap.status).toBe(409);
    await expect(cevap.json()).resolves.toMatchObject({
      hata: expect.stringContaining("değiştirilmiş"),
    });
  });
});

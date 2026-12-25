import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
  verifyOwnerSession: vi.fn(),
  cookiesGet: vi.fn(),
  vitrinGoogleSeoPriziniCalistir: vi.fn(),
  revalidatePath: vi.fn(),
  kesfetOnbelleginiYenile: vi.fn(),
  vitrinOnbelleginiYenile: vi.fn(),
  syncStorePublishedCatalogToMerchant: vi.fn(),
  hasGoogleMerchantCredentialsFromEnv: vi.fn(),
  broadcastTaslakGuncellendi: vi.fn(),
  validateField: vi.fn(),
  anonRpc: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.cookiesGet }),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ rpc: mocks.anonRpc }),
}));

vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "owner_session",
  verifyOwnerSession: mocks.verifyOwnerSession,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

vi.mock("@/lib/vitrinFieldValidation", () => ({
  validateField: mocks.validateField,
}));

vi.mock("@/lib/workingDraftBroadcast", () => ({
  broadcastTaslakGuncellendi: mocks.broadcastTaslakGuncellendi,
}));

vi.mock("@/lib/googleMerchantLocalInventory", () => ({
  hasGoogleMerchantCredentialsFromEnv: mocks.hasGoogleMerchantCredentialsFromEnv,
  syncStorePublishedCatalogToMerchant: mocks.syncStorePublishedCatalogToMerchant,
}));

vi.mock("@/lib/vitrinSeoPriz", () => ({
  vitrinGoogleSeoPriziniCalistir: mocks.vitrinGoogleSeoPriziniCalistir,
}));

vi.mock("@/lib/explore", () => ({
  kesfetOnbelleginiYenile: mocks.kesfetOnbelleginiYenile,
}));

vi.mock("@/lib/vitrinYayinDogrula", () => ({
  vitrinOnbelleginiYenile: mocks.vitrinOnbelleginiYenile,
}));

import { POST } from "@/app/api/owner-seo-refresh/route";

function adminKur(opts: {
  created_at?: string | null;
  trial_started_at?: string | null;
  premium_expires_at?: string | null;
  plan_tier?: string | null;
  rpcIzinleri?: boolean[];
}) {
  let rpcSayac = 0;
  const rpc = vi.fn(async () => {
    const izin = (opts.rpcIzinleri ?? [true, true])[rpcSayac] ?? true;
    rpcSayac += 1;
    return { data: [{ allowed: izin }], error: null };
  });
  const admin = {
    rpc,
    from: (tablo: string) => {
      const z: Record<string, unknown> = {};
      z.select = () => z;
      z.eq = () => z;
      z.limit = () => z;
      z.maybeSingle = async () => {
        if (tablo === "stores") {
          return {
            data: {
              id: "store-1",
              slug: "dukkan",
              name: "Dukkan",
              shelf_image_url: "https://example.com/a.jpg",
              whatsapp: "905551112233",
              province_name: "Istanbul",
              district_name: "Kadikoy",
              address: "Moda",
              is_demo: false,
              created_at: opts.created_at ?? null,
              trial_started_at: opts.trial_started_at ?? null,
              plan_tier: opts.plan_tier ?? null,
              premium_expires_at: Object.prototype.hasOwnProperty.call(opts, "premium_expires_at") ? opts.premium_expires_at : "2099-01-01T00:00:00.000Z",
            },
            error: null,
          };
        }
        return { data: null, error: null };
      };
      z.then = (basari: never, hata: never) => {
        if (tablo === "products") return Promise.resolve({ data: [{ id: "p1" }], error: null }).then(basari, hata);
        return Promise.resolve({ data: [], error: null }).then(basari, hata);
      };
      return z;
    },
  };
  mocks.getSupabaseAdmin.mockReturnValue(admin);
  return { rpc };
}

function istek() {
  return new NextRequest("http://localhost/api/owner-seo-refresh", {
    method: "POST",
    body: JSON.stringify({ slug: "dukkan" }),
    headers: { "content-type": "application/json" },
  });
}

describe("owner-seo-refresh kota vanasi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookiesGet.mockReturnValue({ value: "token" });
    mocks.verifyOwnerSession.mockReturnValue({ storeId: "store-1", slug: "dukkan", sessionToken: "st" });
    mocks.vitrinGoogleSeoPriziniCalistir.mockResolvedValue({ taslakDegisiklikleri: {}, urunSayisi: 0, makaleSlug: null });
    mocks.hasGoogleMerchantCredentialsFromEnv.mockReturnValue(false);
    mocks.anonRpc.mockResolvedValue({ error: null });
  });

  it("premium olmayan vitrinde 403 doner", async () => {
    adminKur({ premium_expires_at: null });
    const cevap = await POST(istek());
    expect(cevap.status).toBe(403);
    const govde = await cevap.json();
    expect(String(govde.hata)).toContain("aktif üyelik");
    expect(mocks.vitrinGoogleSeoPriziniCalistir).not.toHaveBeenCalled();
  });

  it("suresi dolmus premium vitrinde 403 doner", async () => {
    adminKur({ premium_expires_at: "2000-01-01T00:00:00.000Z" });
    const cevap = await POST(istek());
    expect(cevap.status).toBe(403);
  });

  it("premium vitrinde gunluk 1 kota dolunca 429 doner", async () => {
    const { rpc } = adminKur({ premium_expires_at: "2099-01-01T00:00:00.000Z", rpcIzinleri: [false] });
    const cevap = await POST(istek());
    expect(cevap.status).toBe(429);
    const govde = await cevap.json();
    expect(String(govde.hata)).toContain("1/gün");
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "vitrin_seo_manuel_gunluk:store-1",
      p_max_requests: 1,
      p_window_seconds: 86400,
    }));
  });

  it("premium vitrinde 30 gunluk 6 kota dolunca 429 doner", async () => {
    const { rpc } = adminKur({ premium_expires_at: "2099-01-01T00:00:00.000Z", rpcIzinleri: [true, false] });
    const cevap = await POST(istek());
    expect(cevap.status).toBe(429);
    const govde = await cevap.json();
    expect(String(govde.hata)).toContain("6/30 gün");
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "vitrin_seo_manuel_30gun:store-1",
      p_max_requests: 6,
      p_window_seconds: 2_592_000,
    }));
  });

  it("aktif tanisma vitrininde 403 donmeden yenileme yapar ve 2/30 gun kotasi uygular", async () => {
    const { rpc } = adminKur({
      created_at: new Date().toISOString(),
      trial_started_at: new Date().toISOString(),
      premium_expires_at: null,
      rpcIzinleri: [true, true],
    });
    const cevap = await POST(istek());
    expect(cevap.status).toBe(200);
    expect(mocks.vitrinGoogleSeoPriziniCalistir).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "vitrin_seo_manuel_30gun:store-1",
      p_max_requests: 2,
      p_window_seconds: 2_592_000,
    }));
  });

  it("premium vitrinde kota uygunsa yenilemeyi calistirir", async () => {
    const { rpc } = adminKur({ premium_expires_at: "2099-01-01T00:00:00.000Z", rpcIzinleri: [true, true] });
    const cevap = await POST(istek());
    expect(cevap.status).toBe(200);
    expect(mocks.vitrinGoogleSeoPriziniCalistir).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_max_requests: 1,
      p_window_seconds: 86_400,
    }));
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_max_requests: 6,
      p_window_seconds: 2_592_000,
    }));
  });
});

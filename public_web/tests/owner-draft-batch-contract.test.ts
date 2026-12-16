import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookieGet: vi.fn(),
  verifyOwnerSession: vi.fn(),
  getSupabaseAdmin: vi.fn(),
  adminRpc: vi.fn(),
  anonRpc: vi.fn(),
  broadcastTaslakGuncellendi: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: mocks.cookieGet })),
}));

vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: mocks.verifyOwnerSession,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { rpc: mocks.anonRpc },
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({ rpc: mocks.anonRpc })),
}));

vi.mock("@/lib/workingDraftBroadcast", () => ({
  broadcastTaslakGuncellendi: mocks.broadcastTaslakGuncellendi,
}));

import { POST } from "@/app/api/owner-draft-batch/route";
import { POST as tekAlanPOST } from "@/app/api/owner-draft/route";

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/owner-draft-batch", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

function makeDraftRequest(body: unknown) {
  return new NextRequest("http://localhost/api/owner-draft", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

describe("Vixrex Assistant atomik command kayıt kapısı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookieGet.mockReturnValue({ value: "signed-owner-cookie" });
    mocks.verifyOwnerSession.mockReturnValue({
      slug: "ilmek-tuhafiye",
      sessionToken: "session-token-1",
    });
    mocks.getSupabaseAdmin.mockReturnValue({ rpc: mocks.adminRpc });
    mocks.adminRpc.mockResolvedValue({ data: [{ allowed: true, retry_after_seconds: 0 }], error: null });
    mocks.anonRpc.mockResolvedValue({
      data: { draft_version: 2, undo_id: "undo-1", command_id: "cmd-1", replayed: false },
      error: null,
    });
  });

  it("owner yetkisini yalnız HttpOnly cookie üzerinden doğrular", async () => {
    mocks.verifyOwnerSession.mockReturnValueOnce(null);
    const res = await POST(
      makeRequest({
        slug: "ilmek-tuhafiye",
        sessionToken: "body-token",
        storeId: "store-1",
        degisiklikler: [{ anahtar: "isletmeAdi", deger: "Yeni Ad" }],
      }),
    );
    expect(res.status).toBe(401);
    expect(mocks.verifyOwnerSession).toHaveBeenCalledWith("signed-owner-cookie", "ilmek-tuhafiye");
    expect(mocks.anonRpc).not.toHaveBeenCalled();
  });

  it("istemciden kolon kabul etmez; anahtarları validateField ile sunucuda çözer", async () => {
    const res = await POST(
      makeRequest({
        slug: "ilmek-tuhafiye",
        commandId: "11111111-1111-4111-8111-111111111111",
        degisiklikler: [{ anahtar: "isletmeAdi", kolon: "stores.hacked", deger: "Aymira Giyim" }],
      }),
    );
    expect(res.status).toBe(200);
    expect(mocks.anonRpc).toHaveBeenCalledTimes(1);
    const [rpcName, rpcArgs] = mocks.anonRpc.mock.calls[0];
    expect(rpcName).toBe("apply_working_draft_command");
    expect(rpcArgs.p_changes).toEqual({ name: "Aymira Giyim" });
    expect(rpcArgs.p_changes).not.toHaveProperty("hacked");
  });

  it("bir alan geçersizse command RPC çağrısından önce 422 döner", async () => {
    const res = await POST(
      makeRequest({
        slug: "ilmek-tuhafiye",
        commandId: "11111111-1111-4111-8111-111111111111",
        degisiklikler: [{ anahtar: "isletmeAdi", deger: "A" }],
      }),
    );
    expect(res.status).toBe(422);
    expect(mocks.anonRpc).not.toHaveBeenCalled();
    expect(mocks.broadcastTaslakGuncellendi).not.toHaveBeenCalled();
  });

  it("tek kullanıcı işlemini tek command RPC ve tek broadcast ile tamamlar", async () => {
    const res = await POST(
      makeRequest({
        slug: "ilmek-tuhafiye",
        commandId: "11111111-1111-4111-8111-111111111111",
        clientId: "client-1",
        degisiklikler: [
          { anahtar: "isletmeAdi", deger: "Aymira Giyim" },
          { anahtar: "telefon", deger: "0212 555 44 33" },
        ],
      }),
    );
    expect(res.status).toBe(200);
    expect(mocks.anonRpc).toHaveBeenCalledTimes(1);
    expect(mocks.broadcastTaslakGuncellendi).toHaveBeenCalledTimes(1);
    expect(mocks.broadcastTaslakGuncellendi).toHaveBeenCalledWith("ilmek-tuhafiye", "client-1");
  });

  it("commandId doğrular, yoksa geriye uyum için sunucuda üretir", async () => {
    const invalid = await POST(
      makeRequest({
        slug: "ilmek-tuhafiye",
        commandId: "not-a-uuid",
        degisiklikler: [{ anahtar: "isletmeAdi", deger: "Aymira Giyim" }],
      }),
    );
    expect(invalid.status).toBe(422);

    const ok = await POST(
      makeRequest({
        slug: "ilmek-tuhafiye",
        degisiklikler: [{ anahtar: "isletmeAdi", deger: "Aymira Giyim" }],
      }),
    );
    expect(ok.status).toBe(200);
    const [, rpcArgs] = mocks.anonRpc.mock.calls[0];
    expect(rpcArgs.p_command_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it("aynı anahtarı iki kez ve aşırı büyük batch'i reddeder", async () => {
    const duplicate = await POST(
      makeRequest({
        slug: "ilmek-tuhafiye",
        commandId: "11111111-1111-4111-8111-111111111111",
        degisiklikler: [
          { anahtar: "isletmeAdi", deger: "Aymira Giyim" },
          { anahtar: "isletmeAdi", deger: "Başka Ad" },
        ],
      }),
    );
    expect(duplicate.status).toBe(422);
    expect(mocks.anonRpc).not.toHaveBeenCalled();

    const tooMany = await POST(
      makeRequest({
        slug: "ilmek-tuhafiye",
        commandId: "11111111-1111-4111-8111-111111111112",
        degisiklikler: Array.from({ length: 21 }, (_, i) => ({
          anahtar: "isletmeAdi",
          deger: `Ad ${i}`,
        })),
      }),
    );
    expect(tooMany.status).toBe(422);
  });

  it("tek alan ucu GPS koordinatlarını kabul eder, çöp alanları 422 reddeder", async () => {
    const enlem = await tekAlanPOST(
      makeDraftRequest({ slug: "ilmek-tuhafiye", anahtar: "enlem", deger: 41.04 }),
    );
    expect(enlem.status).toBe(200);
    expect(mocks.anonRpc).toHaveBeenCalledWith(
      "update_working_draft_field",
      expect.objectContaining({ p_key: "latitude", p_value: 41.04 }),
    );

    mocks.anonRpc.mockClear();
    const boylam = await tekAlanPOST(
      makeDraftRequest({ slug: "ilmek-tuhafiye", anahtar: "boylam", deger: 29.24 }),
    );
    expect(boylam.status).toBe(200);
    expect(mocks.anonRpc).toHaveBeenCalledWith(
      "update_working_draft_field",
      expect.objectContaining({ p_key: "longitude", p_value: 29.24 }),
    );

    for (const anahtar of ["puanGoster", "bantBaslik", "konumMetni", "website", "galeriBaslik"]) {
      mocks.anonRpc.mockClear();
      const res = await tekAlanPOST(
        makeDraftRequest({ slug: "ilmek-tuhafiye", anahtar, deger: "test" }),
      );
      expect(res.status, anahtar).toBe(422);
      expect(mocks.anonRpc, anahtar).not.toHaveBeenCalled();
    }
  });

  it("enlem/boylam sistem alanlarını allowSystemFields ile kabul eder, sınır dışı ve bilinmeyen alanları 422 reddeder", async () => {
    const ok = await POST(
      makeRequest({
        slug: "ilmek-tuhafiye",
        commandId: "11111111-1111-4111-8111-111111111121",
        degisiklikler: [
          { anahtar: "enlem", deger: 41.015 },
          { anahtar: "boylam", deger: 28.979 },
        ],
      }),
    );
    expect(ok.status).toBe(200);
    const [rpcName, rpcArgs] = mocks.anonRpc.mock.calls[0];
    expect(rpcName).toBe("apply_working_draft_command");
    expect(rpcArgs.p_changes).toEqual({ latitude: 41.015, longitude: 28.979 });

    mocks.anonRpc.mockClear();

    const badLat = await POST(
      makeRequest({
        slug: "ilmek-tuhafiye",
        commandId: "11111111-1111-4111-8111-111111111122",
        degisiklikler: [{ anahtar: "enlem", deger: 120 }],
      }),
    );
    expect(badLat.status).toBe(422);
    expect(mocks.anonRpc).not.toHaveBeenCalled();

    for (const anahtar of ["puanGoster", "bantBaslik", "galeriBaslik", "website", "konumMetni"]) {
      mocks.anonRpc.mockClear();
      const res = await POST(
        makeRequest({
          slug: "ilmek-tuhafiye",
          commandId: "11111111-1111-4111-8111-111111111123",
          degisiklikler: [{ anahtar, deger: "test" }],
        }),
      );
      expect(res.status).toBe(422);
      expect(mocks.anonRpc).not.toHaveBeenCalled();
    }
  });
});

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockAnonRpc, mockAdminRpc, mockAdminFrom, mockInsert } = vi.hoisted(() => ({
  mockAnonRpc: vi.fn(),
  mockAdminRpc: vi.fn(),
  mockAdminFrom: vi.fn(),
  mockInsert: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: mockAnonRpc,
    from: () => ({
      insert: mockInsert,
    }),
  },
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    rpc: mockAdminRpc,
    from: mockAdminFrom,
  }),
}));

vi.mock("@/lib/rentDemoSecurity", () => ({
  getClientIp: () => "203.0.113.10",
  fingerprintClient: () => "fp-test-1",
}));

vi.mock("@/lib/magazaPaketDurumu", () => ({
  okuMagazaPaketDurumu: vi.fn(async () => ({ kotalar: { raftaAyirt: true } })),
}));

import { POST as createBookingPost } from "@/app/api/create-booking/route";
import { POST as reportAbusePost } from "@/app/api/report-abuse/route";

describe("Turnstile resmi entegrasyonu: create-booking ve report-abuse", () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    mockAdminRpc.mockResolvedValue({ data: [{ allowed: true, retry_after_seconds: 0 }], error: null });
    mockAdminFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { id: "store-1", name: "Moda Butik" }, error: null }),
        }),
      }),
    });
    mockAnonRpc.mockResolvedValue({
      data: [{ hold_id: "hold-1", tracking_token: "tok-1", expires_at: "2026-12-25T04:00:00Z" }],
      error: null,
    });
    mockInsert.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.unstubAllEnvs();
  });

  it("create-booking: yalniz TURNSTILE_SECRET_KEY tanimliyken gecerli Turnstile token ile 2 saat rafta ayirtma basarili olur", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "turnstile-secret-1");
    vi.stubEnv("RECAPTCHA_SECRET_KEY", "");

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
      return new Response(JSON.stringify({ success: true, action: "booking_create" }), { status: 200 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await createBookingPost(
      new Request("http://localhost/api/create-booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "product_hold",
          storeSlug: "moda-butik",
          productSlug: "keten-gomlek",
          quantity: 1,
          customerName: "Ali Veli",
          customerPhone: "05551234567",
          recaptchaToken: "cf-turnstile-ok",
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mockAdminRpc).toHaveBeenCalledTimes(2);
  });

  it("create-booking negatif: TURNSTILE_SECRET_KEY tanimliyken action uyusmazsa veya gecersiz tokenda 403 fail-closed doner", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "turnstile-secret-1");
    vi.stubEnv("RECAPTCHA_SECRET_KEY", "");

    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ success: true, action: "farkli_aksiyon" }), { status: 200 }),
    ) as unknown as typeof fetch;

    const res = await createBookingPost(
      new Request("http://localhost/api/create-booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "product_hold",
          storeSlug: "moda-butik",
          productSlug: "keten-gomlek",
          quantity: 1,
          customerName: "Ali Veli",
          customerPhone: "05551234567",
          recaptchaToken: "cf-turnstile-wrong-action",
        }),
      }),
    );

    expect(res.status).toBe(403);
    expect(mockAnonRpc).not.toHaveBeenCalled();
  });

  it("report-abuse: resmi verifyTurnstileToken uzerinden dogrular; secret yoksa 503, gecersiz tokenda 403, gecerlide 200 doner", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    const kapaliRes = await reportAbusePost(
      new NextRequest("http://localhost/api/report-abuse", {
        method: "POST",
        body: JSON.stringify({ articleId: "art-1", reason: "Spam", turnstileToken: "tok" }),
      }),
    );
    expect(kapaliRes.status).toBe(503);

    vi.stubEnv("TURNSTILE_SECRET_KEY", "turnstile-secret-1");
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: false }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 })) as unknown as typeof fetch;

    const redRes = await reportAbusePost(
      new NextRequest("http://localhost/api/report-abuse", {
        method: "POST",
        body: JSON.stringify({ articleId: "art-1", reason: "Spam", turnstileToken: "kotu-tok" }),
      }),
    );
    expect(redRes.status).toBe(403);
    expect(mockInsert).not.toHaveBeenCalled();

    const okRes = await reportAbusePost(
      new NextRequest("http://localhost/api/report-abuse", {
        method: "POST",
        body: JSON.stringify({ articleId: "art-1", reason: "Spam", turnstileToken: "iyi-tok" }),
      }),
    );
    expect(okRes.status).toBe(200);
    expect(mockInsert).toHaveBeenCalledTimes(1);
  });
});

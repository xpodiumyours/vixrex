import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { mockGetSupabaseAdmin } = vi.hoisted(() => ({
  mockGetSupabaseAdmin: vi.fn(),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => mockGetSupabaseAdmin(),
}));

import { POST } from "@/app/api/vitrin-siparis/route";

const VALID_PAYLOAD = {
  storeSlug: "aymira-giyim",
  sessionKey: "oturum-ornek-00000001",
  orderKey: "siparis-0001",
  items: [
    {
      product_slug: "keten-elbise",
      name: "Keten Midi Elbise",
      quantity: 2,
      unit_price: 1290,
      variant: "Beden: M",
    },
  ],
  totalQuantity: 2,
  totalAmount: 2580,
};

function createRequest(body: Record<string, unknown>, headers?: Record<string, string>) {
  return new NextRequest("https://vixrex.com/api/vitrin-siparis", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "203.0.113.42, 10.0.0.1",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

interface MockAdminOptions {
  rpcHandler?: (fn: string, params: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  existingOrder?: { order_key: string } | null;
  store?: { id: string; slug: string; name: string; user_id: string | null } | null;
  inboxReturnRows?: Array<{ id: string }>;
}

function buildMockAdmin(options: MockAdminOptions = {}) {
  const rpc = vi.fn(
    options.rpcHandler ??
      (async (fn: string) => {
        if (fn === "consume_assistant_request") {
          return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
        }
        return { data: null, error: null };
      }),
  );

  const storeMaybeSingle = vi.fn().mockResolvedValue({
    data:
      options.store !== undefined
        ? options.store
        : { id: "store-1", slug: "aymira-giyim", name: "Aymira Giyim", user_id: "owner-1" },
    error: null,
  });

  const existingOrderMaybeSingle = vi.fn().mockResolvedValue({
    data: options.existingOrder ?? null,
    error: null,
  });

  const inboxSelect = vi.fn().mockResolvedValue({
    data: options.inboxReturnRows ?? [{ id: `order-${VALID_PAYLOAD.orderKey}` }],
    error: null,
  });
  const inboxUpsert = vi.fn().mockReturnValue({ select: inboxSelect });

  const from = vi.fn((table: string) => {
    if (table === "stores") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: storeMaybeSingle,
            }),
          }),
        }),
      };
    }
    if (table === "vitrin_whatsapp_orders") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: existingOrderMaybeSingle,
            }),
          }),
        }),
      };
    }
    if (table === "notification_inbox") {
      return {
        upsert: inboxUpsert,
      };
    }
    throw new Error(`Beklenmeyen tablo: ${table}`);
  });

  return {
    admin: { rpc, from },
    spies: { rpc, from, inboxUpsert, inboxSelect, existingOrderMaybeSingle, storeMaybeSingle },
  };
}

describe("POST /api/vitrin-siparis", () => {
  const originalEnv = { ...process.env };
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(process.env, {
      ONESIGNAL_APP_ID: "ornek",
      ["ONESIGNAL_" + "REST_API_KEY"]: "ornek",
      ["RATE_LIMIT_" + "SECRET"]: "ornek",
    });
    fetchSpy = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "notif-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it("IP hız sınırı aşıldığında 429 ve Retry-After döner, DB yazımı ve OneSignal çağrılmaz", async () => {
    const { admin, spies } = buildMockAdmin({
      rpcHandler: async (fn) => {
        if (fn === "consume_assistant_request") {
          return { data: [{ allowed: false, retry_after_seconds: 120 }], error: null };
        }
        return { data: null, error: null };
      },
    });
    mockGetSupabaseAdmin.mockReturnValue(admin);

    const response = await POST(createRequest(VALID_PAYLOAD));
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("120");
    expect(body.error).toBeTruthy();
    expect(spies.rpc).toHaveBeenCalledTimes(1);
    expect(spies.rpc).toHaveBeenCalledWith(
      "consume_assistant_request",
      expect.objectContaining({
        p_max_requests: 20,
        p_window_seconds: 3600,
      }),
    );
    expect(spies.from).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("mağaza bazlı hız sınırı aşıldığında 429 döner, sipariş ve bildirim atılmaz", async () => {
    const { admin, spies } = buildMockAdmin({
      rpcHandler: async (fn, params) => {
        if (fn === "consume_assistant_request") {
          const key = String(params.p_client_key ?? "");
          if (key.startsWith("vitrin_siparis_store:")) {
            return { data: [{ allowed: false, retry_after_seconds: 300 }], error: null };
          }
          return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
        }
        return { data: null, error: null };
      },
    });
    mockGetSupabaseAdmin.mockReturnValue(admin);

    const response = await POST(createRequest(VALID_PAYLOAD));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("300");
    expect(spies.rpc).toHaveBeenCalledTimes(2);
    expect(spies.from).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("consume_assistant_request RPC hata verirse fail-closed 503 ve Retry-After: 60 döner", async () => {
    const { admin, spies } = buildMockAdmin({
      rpcHandler: async (fn) => {
        if (fn === "consume_assistant_request") {
          return { data: null, error: { message: "connection refused" } };
        }
        return { data: null, error: null };
      },
    });
    mockGetSupabaseAdmin.mockReturnValue(admin);

    const response = await POST(createRequest(VALID_PAYLOAD));

    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(spies.from).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("consume_assistant_request geçersiz allowed alanı dönerse fail-closed 503 döner", async () => {
    const { admin, spies } = buildMockAdmin({
      rpcHandler: async (fn) => {
        if (fn === "consume_assistant_request") {
          return { data: [{ allowed: "yes" }], error: null };
        }
        return { data: null, error: null };
      },
    });
    mockGetSupabaseAdmin.mockReturnValue(admin);

    const response = await POST(createRequest(VALID_PAYLOAD));

    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(spies.from).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("geçerli siparişte 200 döner ve aynı orderKey tekrar geldiğinde ikinci kez OneSignal veya bildirim kutusu yazmaz", async () => {
    let orderRecorded = false;
    const { admin, spies } = buildMockAdmin();
    spies.existingOrderMaybeSingle.mockImplementation(async () => ({
      data: orderRecorded ? { order_key: VALID_PAYLOAD.orderKey } : null,
      error: null,
    }));
    spies.rpc.mockImplementation(async (fn: string) => {
      if (fn === "consume_assistant_request") {
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      }
      if (fn === "record_vitrin_whatsapp_order") {
        orderRecorded = true;
        return { data: null, error: null };
      }
      return { data: null, error: null };
    });
    mockGetSupabaseAdmin.mockReturnValue(admin);

    const firstResponse = await POST(createRequest(VALID_PAYLOAD));
    expect(firstResponse.status).toBe(200);
    expect(await firstResponse.json()).toEqual({ ok: true });
    expect(spies.inboxUpsert).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const secondResponse = await POST(createRequest(VALID_PAYLOAD));
    expect(secondResponse.status).toBe(200);
    expect(await secondResponse.json()).toEqual({ ok: true });
    expect(
      spies.rpc.mock.calls.filter(([fn]) => fn === "record_vitrin_whatsapp_order"),
    ).toHaveLength(1);
    expect(spies.inboxUpsert).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("eşzamanlı yarışta notification_inbox satır döndürmezse OneSignal push tekrar atılmaz", async () => {
    const { admin, spies } = buildMockAdmin({
      existingOrder: null,
      inboxReturnRows: [],
    });
    mockGetSupabaseAdmin.mockReturnValue(admin);

    const response = await POST(createRequest(VALID_PAYLOAD));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(spies.inboxUpsert).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

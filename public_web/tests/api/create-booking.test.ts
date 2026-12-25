import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRpc, mockVerifyRecaptchaToken } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockVerifyRecaptchaToken: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { rpc: mockRpc },
}));

vi.mock("@/lib/recaptchaServer", () => ({
  verifyBotToken: (...args: unknown[]) => mockVerifyRecaptchaToken(...args),
  verifyRecaptchaToken: (...args: unknown[]) => mockVerifyRecaptchaToken(...args),
}));

import { POST } from "@/app/api/create-booking/route";

function request(body: Record<string, unknown>) {
  return new Request("http://localhost/api/create-booking", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

const validBody = {
  storeSlug: "kadikoy-butik",
  customerName: "Ayse Yilmaz",
  customerPhone: "05551234567",
  customerNotes: "",
  serviceTitle: "Sac kesimi",
  servicePrice: "",
  serviceDuration: 30,
  appointmentTime: "2026-08-20T10:00:00.000Z",
  recaptchaToken: "test-token",
};

describe("POST /api/create-booking", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("service/appointment istegi 410 doner ve RPC cagirilmaz", async () => {
    const response = await POST(request(validBody));
    const body = await response.json();

    expect(response.status).toBe(410);
    expect(body.error.code).toBe("APPOINTMENTS_REMOVED");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("kind=appointment acik gonderilse bile 410 doner ve RPC cagirilmaz", async () => {
    const response = await POST(request({ ...validBody, kind: "appointment" }));
    const body = await response.json();

    expect(response.status).toBe(410);
    expect(body.error.code).toBe("APPOINTMENTS_REMOVED");
    expect(mockVerifyRecaptchaToken).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("gecersiz kind 400 doner", async () => {
    const response = await POST(request({ ...validBody, kind: "unknown_kind" }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.message).toBe("Geçersiz rezervasyon türü.");
    expect(mockRpc).not.toHaveBeenCalled();
  });
});

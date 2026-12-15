import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const {
  mockCookieGet,
  mockVerifyOwnerSession,
  mockOwnerSessionStillActive,
  mockRenewFromGuest,
  mockRenewFromBearer,
  mockGetSupabaseAdmin,
} = vi.hoisted(() => ({
  mockCookieGet: vi.fn(),
  mockVerifyOwnerSession: vi.fn(),
  mockOwnerSessionStillActive: vi.fn(),
  mockRenewFromGuest: vi.fn(),
  mockRenewFromBearer: vi.fn(),
  mockGetSupabaseAdmin: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: mockCookieGet })),
}));

vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: mockVerifyOwnerSession,
}));

vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: mockOwnerSessionStillActive,
}));

vi.mock("@/lib/guestDeviceSession", () => ({
  renewOwnerSessionFromGuestDevice: mockRenewFromGuest,
  renewOwnerSessionFromBearer: mockRenewFromBearer,
  setOwnerSessionCookie: vi.fn(),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mockGetSupabaseAdmin,
}));

import { GET } from "@/app/api/products/route";

describe("GET /api/products?alisFiyatlari=1 Kural 32 sahip izolasyonu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCookieGet.mockReturnValue(undefined);
    mockVerifyOwnerSession.mockReturnValue(null);
    mockOwnerSessionStillActive.mockResolvedValue(false);
    mockRenewFromGuest.mockResolvedValue(null);
    mockRenewFromBearer.mockResolvedValue(null);
  });

  it("slug eksikse 422 ve private no-store doner", async () => {
    const req = new NextRequest("http://localhost/api/products?alisFiyatlari=1");
    const res = await GET(req);

    expect(res.status).toBe(422);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(res.json()).resolves.toEqual({ hata: "Vitrin zorunludur." });
    expect(mockGetSupabaseAdmin).not.toHaveBeenCalled();
  });

  it("sahip oturumu yoksa veya gecersizse 401 doner ve alis fiyatini asla sizdirmaz", async () => {
    const req = new NextRequest("http://localhost/api/products?slug=test-vitrin&alisFiyatlari=1");
    const res = await GET(req);

    expect(res.status).toBe(401);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(res.json()).resolves.toEqual({
      hata: "Oturumun geçersiz veya süresi dolmuş.",
    });
    expect(mockGetSupabaseAdmin).not.toHaveBeenCalled();
  });

  it("dogrulanmis sahip oturumunda kilitli cekmece ve fatura satirlarindan en yuksek gecerli alis fiyatini doner", async () => {
    mockCookieGet.mockReturnValue({ value: "gecerli-cerez" });
    mockVerifyOwnerSession.mockReturnValue({
      storeId: "store-1",
      slug: "test-vitrin",
      sessionToken: "tok-1",
    });
    mockOwnerSessionStillActive.mockResolvedValue(true);

    const adminMock = {
      from: vi.fn((tablo: string) => {
        if (tablo === "stores") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: "store-1",
                    slug: "test-vitrin",
                    edit_token: "edit-1",
                    name: "Test Vitrin",
                    is_published: true,
                    is_demo: false,
                    google_store_code: null,
                  },
                }),
              }),
            }),
          };
        }
        if (tablo === "product_purchase_prices") {
          return {
            select: (cols: string) => {
              expect(cols).not.toContain("*");
              return {
                eq: (col: string, val: string) => {
                  expect(col).toBe("store_id");
                  expect(val).toBe("store-1");
                  return Promise.resolve({
                    data: [
                      { product_id: "urun-cekmece", amount: "92.50" },
                      { product_id: "urun-sifir", amount: 0 },
                      { product_id: "urun-negatif", amount: -15 },
                    ],
                  });
                },
              };
            },
          };
        }
        if (tablo === "invoice_jobs") {
          return {
            select: (cols: string) => {
              expect(cols).not.toContain("*");
              return {
                eq: (col: string, val: string) => {
                  expect(col).toBe("store_id");
                  expect(val).toBe("store-1");
                  return Promise.resolve({
                    data: [{ id: "job-1" }],
                  });
                },
              };
            },
          };
        }
        if (tablo === "invoice_job_lines") {
          return {
            select: (cols: string) => {
              expect(cols).not.toContain("*");
              return {
                in: (col: string, vals: string[]) => {
                  expect(col).toBe("job_id");
                  expect(vals).toEqual(["job-1"]);
                  return {
                    not: () =>
                      Promise.resolve({
                        data: [
                          { product_id: "urun-cekmece", unit_price: 50 },
                          { product_id: "urun-bedenli", unit_price: 75 },
                          { product_id: "urun-bedenli", unit_price: "88.40" },
                          { product_id: "urun-bozuk", unit_price: "gecersiz" },
                        ],
                      }),
                  };
                },
              };
            },
          };
        }
        throw new Error(`Beklenmeyen tablo: ${tablo}`);
      }),
    };

    mockGetSupabaseAdmin.mockReturnValue(adminMock);

    const req = new NextRequest("http://localhost/api/products?slug=test-vitrin&alisFiyatlari=1");
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(res.json()).resolves.toEqual({
      tamam: true,
      alisFiyatlari: {
        "urun-cekmece": 92.5,
        "urun-bedenli": 88.4,
      },
    });
  });
});

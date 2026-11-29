import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  get: vi.fn(() => "owner-cookie"),
  admin: vi.fn(),
  verifyOwner: vi.fn(() => ({
    storeId: "store-1",
    slug: "deneme-vitrin",
    sessionToken: "a".repeat(64),
  })),
  active: vi.fn(async () => true),
  verifyToken: vi.fn(),
  publish: vi.fn(),
  createProduct: vi.fn(),
  hazirla: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: mocks.get })) }));
vi.mock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: mocks.admin }));
vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: mocks.verifyOwner,
}));
vi.mock("@/lib/ownerSessionValidity", () => ({ ownerSessionStillActive: mocks.active }));
vi.mock("@/lib/instagramServer", () => ({ verifyStoreEditToken: mocks.verifyToken }));
vi.mock("@/lib/productCoreServer", () => ({
  publishInvoiceProduct: mocks.publish,
  createRichCoreProduct: mocks.createProduct,
  updateRichCoreProduct: vi.fn(),
}));
vi.mock("@/lib/productIntake", () => ({ urunGirdisiniHazirla: mocks.hazirla }));
vi.mock("@/lib/vitrinYayinDogrula", () => ({ tuketicideGorunenler: vi.fn(async () => null), vitrinOnbelleginiYenile: vi.fn() }));

import { POST as faturaYayinla } from "@/app/api/fatura-yayinla/route";
import { POST as topluUrunEkle } from "@/app/api/products/batch/route";

describe("toplu ürün kartı ve yayınlama hız optimizasyonu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockReturnValue("owner-cookie");
    mocks.verifyOwner.mockReturnValue({
      storeId: "store-1",
      slug: "deneme-vitrin",
      sessionToken: "a".repeat(64),
    });
    mocks.active.mockResolvedValue(true);
  });

  it("fatura-yayinla çoklu üründe tek toplu okuma yapar, paralel yayınlar ve sırayı korur", async () => {
    const urunIdleri = Array.from({ length: 10 }, (_, i) => `urun-${i + 1}`);
    const topluInCagrisi = vi.fn((_kolon: string, idler: string[]) => ({
      eq: vi.fn(async () => ({
        data: idler.map((id) => ({ id, source_type: "invoice", is_visible: false })),
        error: null,
      })),
    }));

    mocks.admin.mockReturnValue({
      from: vi.fn((tablo: string) => {
        if (tablo === "stores") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(async () => ({ data: { id: "store-1", edit_token: "tok-1" }, error: null })),
              })),
            })),
          };
        }
        return {
          select: vi.fn(() => ({
            in: topluInCagrisi,
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                eq: vi.fn(() => ({
                  in: vi.fn(async () => ({ data: urunIdleri.map((id) => ({ id, is_visible: true })), error: null })),
                })),
              })),
            })),
          })),
        };
      }),
    });

    let aktif = 0;
    let enYuksekEszamanlilik = 0;
    mocks.publish.mockImplementation(async ({ productId }: { productId: string }) => {
      aktif += 1;
      enYuksekEszamanlilik = Math.max(enYuksekEszamanlilik, aktif);
      await new Promise((r) => setTimeout(r, 15));
      aktif -= 1;
      return { success: true, id: productId };
    });

    const cevap = await faturaYayinla(
      new NextRequest("http://localhost/api/fatura-yayinla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "deneme-vitrin", productIds: urunIdleri }),
      }),
    );
    const govde = await cevap.json();

    expect(cevap.status).toBe(200);
    expect(topluInCagrisi).toHaveBeenCalledTimes(1);
    expect(enYuksekEszamanlilik).toBeGreaterThan(1);
    expect(enYuksekEszamanlilik).toBeLessThanOrEqual(5);
    expect(govde.yayinda).toBe(10);
    expect(govde.satirlar.map((s: { id: string }) => s.id)).toEqual(urunIdleri);
  });

  it("products/batch çoklu kartı sınırlı paralel işler ve giriş sırasını korur", async () => {
    mocks.admin.mockReturnValue({
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn(async () => ({
              data: { id: "store-1", edit_token: "tok-1", name: "Deneme" },
              error: null,
            })),
          })),
        })),
      })),
    });

    mocks.hazirla.mockImplementation(async ({ govde }: { govde: { name: string } }) => ({
      durum: "hazir",
      girdi: {
        name: govde.name,
        description: "",
        priceText: "100 TL",
        priceAmount: 100,
        imageUrls: ["https://cdn.vixrex.com/a.webp"],
        categoryId: "",
        stockQuantity: 5,
        stockStatus: "in_stock",
        brand: "",
        barcode: "",
        metadata: {},
        variants: [],
      },
    }));

    let aktif = 0;
    let enYuksekEszamanlilik = 0;
    mocks.createProduct.mockImplementation(async ({ name }: { name: string }) => {
      aktif += 1;
      enYuksekEszamanlilik = Math.max(enYuksekEszamanlilik, aktif);
      await new Promise((r) => setTimeout(r, 15));
      aktif -= 1;
      return { id: `id-${name}`, slug: name, created: true };
    });

    const urunler = Array.from({ length: 8 }, (_, i) => ({ name: `Urun ${i + 1}`, priceText: "100 TL" }));
    const cevap = await topluUrunEkle(
      new NextRequest("http://localhost/api/products/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "deneme-vitrin", products: urunler }),
      }),
    );
    const govde = await cevap.json();

    expect(cevap.status).toBe(200);
    expect(enYuksekEszamanlilik).toBeGreaterThan(1);
    expect(enYuksekEszamanlilik).toBeLessThanOrEqual(4);
    expect(govde.yayinda).toBe(8);
    expect(govde.satirlar.map((s: { sira: number }) => s.sira)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const { mockGetVitrinSiparisOzeti, mockImageResponseBehavior, mockSupabaseFrom } = vi.hoisted(
  () => ({
    mockGetVitrinSiparisOzeti: vi.fn(),
    mockImageResponseBehavior: vi.fn(),
    mockSupabaseFrom: vi.fn(),
  }),
);

vi.mock("@/lib/vitrinSiparisOzet", () => ({
  getVitrinSiparisOzeti: (...args: unknown[]) => mockGetVitrinSiparisOzeti(...args),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: (...args: unknown[]) => mockSupabaseFrom(...args),
  },
}));

vi.mock("next/og", () => {
  class MockImageResponse extends Response {
    private readonly renderElement: ReactElement;

    constructor(element: ReactElement, options?: { width?: number; height?: number }) {
      const decision = mockImageResponseBehavior(element, options) as
        | { failOnBuffer?: boolean; bytes?: Uint8Array }
        | undefined;
      if (decision?.failOnBuffer) {
        const brokenStream = new ReadableStream({
          start(controller) {
            controller.error(new Error("Unsupported image type: webp"));
          },
        });
        super(brokenStream, { status: 200, headers: { "Content-Type": "image/png" } });
      } else {
        const payload = decision?.bytes ?? new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
        super(new Blob([payload as BlobPart], { type: "image/png" }), {
          status: 200,
          headers: { "Content-Type": "image/png" },
        });
      }
      this.renderElement = element;
    }

    get element() {
      return this.renderElement;
    }
  }

  return { ImageResponse: MockImageResponse };
});

import SiparisOpengraphImage from "@/app/v/[slug]/siparis/[orderKey]/opengraph-image";
import ProductOpengraphImage from "@/app/v/[slug]/urun/[productSlug]/opengraph-image";

function containsImgElement(node: unknown): boolean {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(containsImgElement);
  const el = node as { type?: unknown; props?: { children?: unknown } };
  if (el.type === "img") return true;
  if (el.props?.children !== undefined) return containsImgElement(el.props.children);
  return false;
}

function collectText(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (!node || typeof node !== "object") return "";
  if (Array.isArray(node)) return node.map(collectText).join(" ");
  const el = node as { props?: { children?: unknown } };
  return el.props?.children !== undefined ? collectText(el.props.children) : "";
}

describe("OpenGraph görsel fallback koruması", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getVitrinSiparisOzeti hata fırlattığında 500 yerine 200 ve image/png fallback döner", async () => {
    mockGetVitrinSiparisOzeti.mockRejectedValue(new Error("Supabase bağlantı hatası"));
    mockImageResponseBehavior.mockReturnValue({
      bytes: new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]),
    });

    const response = await SiparisOpengraphImage({
      params: Promise.resolve({ slug: "aymira-giyim", orderKey: "siparis-0001" }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    const buffer = await response.arrayBuffer();
    expect(buffer.byteLength).toBeGreaterThan(0);
    expect(mockImageResponseBehavior).toHaveBeenCalledTimes(1);
    const renderedElement = mockImageResponseBehavior.mock.calls[0]?.[0];
    expect(containsImgElement(renderedElement)).toBe(false);
    expect(collectText(renderedElement)).toContain("Vixrex Vitrin");
  });

  it("sipariş OG kartında görselli render hata fırlatırsa görselsiz ama sipariş bilgili 200 image/png döner", async () => {
    mockGetVitrinSiparisOzeti.mockResolvedValue({
      orderKey: "siparis-0001",
      shortCode: "SIPARIS1",
      createdAt: "2026-12-01T10:00:00Z",
      totalQuantity: 3,
      totalAmount: 2580,
      store: {
        id: "store-1",
        slug: "aymira-giyim",
        name: "Aymira Giyim",
        logoUrl: null,
        shelfImageUrl: null,
      },
      items: [
        {
          product_slug: "keten-elbise",
          name: "Keten Midi Elbise",
          quantity: 2,
          unit_price: 1290,
          variant: "M",
          image_url: "https://cdn.vixrex.com/bozuk.webp",
        },
      ],
    });

    mockImageResponseBehavior.mockImplementation((element: ReactElement) => {
      if (containsImgElement(element)) {
        return { failOnBuffer: true };
      }
      return { bytes: new Uint8Array([137, 80, 78, 71, 9, 9, 9, 9]) };
    });

    const response = await SiparisOpengraphImage({
      params: Promise.resolve({ slug: "aymira-giyim", orderKey: "siparis-0001" }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    const buffer = await response.arrayBuffer();
    expect(buffer.byteLength).toBe(8);
    expect(mockImageResponseBehavior).toHaveBeenCalledTimes(2);
    expect(containsImgElement(mockImageResponseBehavior.mock.calls[0]?.[0])).toBe(true);
    const fallbackElement = mockImageResponseBehavior.mock.calls[1]?.[0];
    expect(containsImgElement(fallbackElement)).toBe(false);
    const fallbackText = collectText(fallbackElement);
    expect(fallbackText).toContain("Aymira Giyim");
    expect(fallbackText).toContain("SIPARIS1");
    expect(fallbackText).toContain("Keten Midi Elbise");
  });

  it("ürün OG kartında görselli render hata fırlatırsa görselsiz ama ürün bilgili 200 image/png döner", async () => {
    mockSupabaseFrom.mockImplementation((table: string) => {
      if (table === "stores") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    id: "store-1",
                    slug: "aymira-giyim",
                    name: "Aymira Giyim",
                    logo_url: null,
                    shelf_image_url: null,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      id: "prod-1",
                      name: "Keten Midi Elbise",
                      price_text: "1.290 TL",
                      price_amount: 1290,
                      image_urls: ["https://cdn.vixrex.com/bozuk.webp"],
                      source_type: "manual",
                      fatura_kanit: null,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      };
    });

    mockImageResponseBehavior.mockImplementation((element: ReactElement) => {
      if (containsImgElement(element)) {
        return { failOnBuffer: true };
      }
      return { bytes: new Uint8Array([137, 80, 78, 71, 7, 7, 7, 7]) };
    });

    const response = await ProductOpengraphImage({
      params: Promise.resolve({ slug: "aymira-giyim", productSlug: "keten-elbise" }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    const buffer = await response.arrayBuffer();
    expect(buffer.byteLength).toBe(8);
    expect(mockImageResponseBehavior).toHaveBeenCalledTimes(2);
    expect(containsImgElement(mockImageResponseBehavior.mock.calls[0]?.[0])).toBe(true);
    const fallbackElement = mockImageResponseBehavior.mock.calls[1]?.[0];
    expect(containsImgElement(fallbackElement)).toBe(false);
    const fallbackText = collectText(fallbackElement);
    expect(fallbackText).toContain("Aymira Giyim");
    expect(fallbackText).toContain("Keten Midi Elbise");
  });
});

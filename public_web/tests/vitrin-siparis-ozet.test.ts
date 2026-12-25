import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  storeRow: null as Record<string, unknown> | null,
  productRow: null as Record<string, unknown> | null,
  adminRpc: vi.fn(),
  notificationUpsert: vi.fn(),
  existingOrder: null as Record<string, unknown> | null,
  dbProducts: [] as Array<Record<string, unknown>>,
}));

vi.mock("next/cache", () => ({
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));

vi.mock("@/components/ProductDetailExperience", () => ({
  default: () => null,
}));

vi.mock("@/components/VitrinCartDock", () => ({
  default: () => null,
}));

vi.mock("@/lib/rentDemoSecurity", () => ({
  getClientIp: () => "203.0.113.10",
  fingerprintClient: () => "fp-test-1",
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: (table: string) => {
      if (table === "stores") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                single: async () => ({
                  data: mocks.storeRow,
                  error: mocks.storeRow ? null : { message: "not_found" },
                }),
              }),
            }),
          }),
        };
      }
      if (table === "products") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: mocks.productRow, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      };
    },
  },
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    rpc: mocks.adminRpc,
    from: (table: string) => {
      if (table === "stores") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "store-1",
                    slug: "aymira-giyim",
                    name: "Aymira Giyim",
                    user_id: "owner-user-1",
                  },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      if (table === "vitrin_whatsapp_orders") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: mocks.existingOrder,
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      if (table === "products") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                in: async () => ({ data: mocks.dbProducts, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === "notification_inbox") {
        return {
          upsert: (payload: unknown, options: unknown) => {
            mocks.notificationUpsert(payload, options);
            return {
              select: async () => ({
                data: [{ id: "order-order-12345678" }],
                error: null,
              }),
            };
          },
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  }),
}));

import { buildWhatsappOrderUrl, type VitrinCartItem } from "@/lib/vitrinCart";
import { productWhatsappUrl } from "@/components/ProductQuickViewBase";
import { urunSayfasiRobots } from "@/lib/sayfaKaliteKapisi";
import { generateMetadata } from "@/app/v/[slug]/urun/[productSlug]/page";
import { POST as vitrinSiparisPost } from "@/app/api/vitrin-siparis/route";

const sampleItem: VitrinCartItem = {
  productSlug: "keten-elbise",
  productName: "Keten Midi Elbise",
  variantKey: "m-bej",
  variantText: "Beden: M, Renk: Bej",
  priceText: "1.290 TL",
  priceAmount: 1290,
  imageUrl: "https://cdn.vixrex.com/ornek.jpg",
  maxQuantity: 5,
  quantity: 2,
};

describe("WhatsApp sipariş özeti ve görsel önizleme linkleri", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.storeRow = null;
    mocks.productRow = null;
    mocks.existingOrder = null;
    mocks.dbProducts = [{ slug: "keten-elbise", price_amount: 1290 }];
    mocks.adminRpc.mockImplementation(async (fn: string) => {
      if (fn === "consume_assistant_request") {
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      }
      return { data: null, error: null };
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("çoklu siparişte görselli sipariş özeti linkini mesajın en üstüne koyar", () => {
    const summaryUrl = "https://vixrex.com/v/aymira-giyim/siparis/order-12345678";
    const url = buildWhatsappOrderUrl(
      "https://wa.me/905551112233",
      "Aymira Giyim",
      [sampleItem],
      "order-12345678",
      { orderSummaryUrl: summaryUrl },
    );
    expect(url).toBeTruthy();
    const decoded = new URL(url!).searchParams.get("text") ?? "";
    expect(decoded.startsWith(`Rafta ayırtma özeti (görselli): ${summaryUrl}`)).toBe(true);
    expect(decoded).toContain("• 2 × Keten Midi Elbise");
  });

  it("tek ürün WhatsApp mesajına tam ürün linkini ekler", () => {
    const productUrl = "https://vixrex.com/v/aymira-giyim/urun/keten-elbise";
    const url = productWhatsappUrl(
      "https://wa.me/905551112233",
      "Aymira Giyim",
      "Keten Midi Elbise",
      false,
      "Beden: M",
      productUrl,
    );
    expect(url).toBeTruthy();
    const decoded = new URL(url!).searchParams.get("text") ?? "";
    expect(decoded).toContain(`Ürün: ${productUrl}`);
    expect(decoded).toContain("Seçenek: Beden: M");
  });

  it("demo/kiralık vitrin ürün sayfalarında Open Graph kartı üretir ve noindex döner", async () => {
    mocks.storeRow = {
      id: "store-demo-1",
      slug: "demo-butik",
      name: "Demo Butik",
      address: "Moda Cad. No:1",
      district_name: "Kadıköy",
      province_name: "İstanbul",
      is_published: true,
      is_demo: true,
    };
    mocks.productRow = {
      id: "prod-1",
      name: "Keten Midi Elbise",
      slug: "keten-elbise",
      description: "Kadıköy şubemizde hemen teslim keten midi elbise.",
      price_text: "1.290 TL",
      price_amount: 1290,
      currency: "TRY",
      stock_status: "Stokta",
      stock_quantity: 5,
      brand: "Aymira",
      barcode: null,
      metadata: null,
      variants: null,
      seo_title: "Keten Midi Elbise | Demo Butik",
      seo_description: "Kadıköy Demo Butik vitrininde yer alan keten midi elbise modeli.",
      image_urls: ["https://cdn.vixrex.com/ornek.jpg"],
      category_id: null,
      is_visible: true,
      is_active: true,
      source_type: "manual",
    };

    const meta = await generateMetadata({
      params: Promise.resolve({ slug: "demo-butik", productSlug: "keten-elbise" }),
    });
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(JSON.stringify(meta.openGraph?.images)).toContain(
      "/v/demo-butik/urun/keten-elbise/opengraph-image",
    );

    mocks.storeRow = null;
    const missingMeta = await generateMetadata({
      params: Promise.resolve({ slug: "olmayan", productSlug: "urun" }),
    });
    expect(missingMeta.robots).toEqual({ index: false, follow: false });

    expect(
      urunSayfasiRobots({
        imageUrls: ["https://cdn.vixrex.com/ornek.jpg"],
        storeAddress: "Moda Cad. No:1",
        storeDistrictName: "Kadıköy",
        storeProvinceName: "İstanbul",
        isDemo: true,
      }),
    ).toEqual({ index: false, follow: true });
  });

  it("sipariş API rotası kayıt + bildirim kutusu + OneSignal push akışını çalıştırır ve geçersiz veriyi reddeder", async () => {
    vi.stubEnv("ONESIGNAL_APP_ID", "os-app-1");
    vi.stubEnv("ONESIGNAL_REST_API_KEY", "os-rest-1");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "notif-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const ornekSessionKey = "1234567890".concat("abcdef");
    const ornekOrderKey = "order-".concat("12345678");

    const badRes = await vitrinSiparisPost(
      new NextRequest("http://localhost/api/vitrin-siparis", {
        method: "POST",
        body: JSON.stringify({
          storeSlug: "aymira-giyim",
          sessionKey: ornekSessionKey,
          orderKey: ornekOrderKey,
          items: [{ product_slug: "keten-elbise", name: "Elbise", quantity: 1, unit_price: -50 }],
        }),
      }),
    );
    expect(badRes.status).toBe(400);

    const res = await vitrinSiparisPost(
      new NextRequest("http://localhost/api/vitrin-siparis", {
        method: "POST",
        body: JSON.stringify({
          storeSlug: "aymira-giyim",
          sessionKey: ornekSessionKey,
          orderKey: ornekOrderKey,
          items: [
            {
              product_slug: "keten-elbise",
              name: "Keten Midi Elbise",
              quantity: 2,
              unit_price: 9999,
              variant: "Beden: M",
            },
          ],
          totalQuantity: 2,
          totalAmount: 19998,
        }),
      }),
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "record_vitrin_whatsapp_order",
      expect.objectContaining({
        p_store_slug: "aymira-giyim",
        p_order_key: ornekOrderKey,
        p_total_quantity: 2,
        p_total_amount: 2580,
      }),
    );
    expect(mocks.notificationUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "owner-user-1",
        id: "order-order-12345678",
        store_slug: "aymira-giyim",
        type: "order",
      }),
      { onConflict: "user_id,id", ignoreDuplicates: true },
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.onesignal.com/notifications",
      expect.objectContaining({ method: "POST" }),
    );
  });
});

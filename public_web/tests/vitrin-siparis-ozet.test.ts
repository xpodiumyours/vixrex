import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildWhatsappOrderUrl, type VitrinCartItem } from "@/lib/vitrinCart";
import { productWhatsappUrl } from "@/components/ProductQuickViewBase";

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

  it("demo/kiralık vitrin ürün sayfalarında da Open Graph önizleme kartı üretilir", () => {
    const productPage = readFileSync(
      resolve(__dirname, "../src/app/v/[slug]/urun/[productSlug]/page.tsx"),
      "utf8",
    );
    expect(productPage).toContain("store.is_demo");
    expect(productPage).toContain("robots: googleBotRobots(false)");
    expect(productPage).toContain("/opengraph-image");
  });

  it("sipariş API rotası kayıt + bildirim kutusu + OneSignal push akışını içerir", () => {
    const route = readFileSync(
      resolve(__dirname, "../src/app/api/vitrin-siparis/route.ts"),
      "utf8",
    );
    expect(route).toContain('rpc("record_vitrin_whatsapp_order"');
    expect(route).toContain('from("notification_inbox")');
    expect(route).toContain("https://api.onesignal.com/notifications");
    expect(route).not.toContain('select("*")');
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ProductDetailExperienceBase from "../src/components/ProductDetailExperienceBase";
import ProductCommercePanel from "../src/components/ProductCommercePanel";
import { ProductInfoBody } from "../src/components/ProductSurfaceShared";

vi.mock("@/components/recaptcha/RecaptchaProvider", () => ({
  useRecaptcha: () => ({ executeRecaptcha: vi.fn(), hazirla: vi.fn() }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
  },
}));

const baseProduct = {
  id: "p-1",
  slug: "mavi-elbise",
  name: "Mavi Elbise",
  brand: "Vix Marka",
  priceAmount: 750,
  stockQuantity: 5,
  stockStatus: "Stokta",
  imageUrls: ["https://cdn.vixrex.com/p/1.webp", "https://cdn.vixrex.com/p/2.webp"],
  description: "Kisa aciklama",
  metadata: { schemaVersion: 1, itemKind: "physical", templateKey: "generic" },
  variants: [],
};

describe("mobil kompakt ürün detayı", () => {
  it("görsel kapsayıcısı mobil kompakt yükseklik sınıflarını taşır ve object-contain korunur", () => {
    const html = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: baseProduct,
        images: ["https://cdn.vixrex.com/p/1.webp"],
        storeName: "Butik",
        storeSlug: "butik",
        storeUrl: "/v/butik",
        productSlug: "mavi-elbise",
        detailFacts: [],
        whatsappUrl: "https://wa.me/905551112233",
      }),
    );

    expect(html).toContain("h-[250px]");
    expect(html).toContain("sm:h-[360px]");
    expect(html).toContain("lg:aspect-[4/5]");
    expect(html).toContain("object-contain");
    expect(html).not.toContain("mb-36");
  });

  it("stoklu üründe adet seçici ve ana ayırtma aynı satırda, WhatsApp ikinci satırda görünür", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCommercePanel, {
        storeSlug: "butik",
        storeName: "Butik",
        productSlug: "mavi-elbise",
        productName: "Mavi Elbise",
        priceAmount: 750,
        stockQuantity: 5,
        cartEnabled: true,
        whatsappUrl: "https://wa.me/905551112233?text=merhaba",
        whatsappLabel: "WhatsApp’tan ürünü sor",
      }),
    );

    const qtyIndex = html.indexOf('aria-label="Adedi azalt"');
    const holdIndex = html.indexOf("Adıma Ayırt (2 Saat)");
    const cartIndex = html.indexOf("Ayırtma sepetine ekle");
    const waIndex = html.indexOf("WhatsApp’tan ürünü sor");

    expect(qtyIndex).toBeGreaterThan(-1);
    expect(holdIndex).toBeGreaterThan(qtyIndex);
    expect(cartIndex).toBeGreaterThan(holdIndex);
    expect(waIndex).toBeGreaterThan(holdIndex);
    expect(html).toContain("grid-cols-2");
  });

  it("yorumlar varsayılan kapalıdır ve açma düğmesi sayı ile görünür", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCommercePanel, {
        storeSlug: "butik",
        storeName: "Butik",
        productSlug: "mavi-elbise",
        productName: "Mavi Elbise",
        priceAmount: 750,
        stockQuantity: 5,
        cartEnabled: true,
      }),
    );

    expect(html).toContain("Yorumlar (0)");
    expect(html).toContain("Yorum yaz / gör");
    expect(html).not.toContain("Ürün hakkında yorum yaz");
  });

  it("uzun açıklama ve 4 üstü özellik katlanır", () => {
    const longDescription = "A".repeat(220);
    const html = renderToStaticMarkup(
      createElement(ProductInfoBody, {
        isService: false,
        name: "Mavi Elbise",
        heading: "h1",
        displayedPrice: "750 TL",
        variantGroups: [],
        selectedOptions: {},
        onSelectOption: () => undefined,
        isOptionAvailable: () => true,
        facts: [
          { key: "a", label: "A", value: "1" },
          { key: "b", label: "B", value: "2" },
          { key: "c", label: "C", value: "3" },
          { key: "d", label: "D", value: "4" },
          { key: "e", label: "E", value: "5" },
        ],
        description: longDescription,
      }),
    );

    expect(html).toContain("Tüm özellikleri gör (+1)");
    expect(html).not.toContain(">E<");
    expect(html).toContain("Devamını gör");
    expect(html).toContain("line-clamp-3");
  });
});

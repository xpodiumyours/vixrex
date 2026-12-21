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

describe("mobil kompakt urun detayi", () => {
  it("gorsel alani mobil kompakt yukseklikte object-contain kalir", () => {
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

    expect(html).toContain("h-[248px]");
    expect(html).toContain("sm:h-[360px]");
    expect(html).toContain("lg:aspect-[4/5]");
    expect(html).toContain("rounded-[12px] object-contain");
    expect(html).toContain("vixrex-oz-gorsel");
    expect(html).not.toContain("grid-cols-[52px_minmax(0,1fr)]");
    expect(html).not.toContain("background-color:");
    expect(html).toContain("text-[17px]");
    expect(html).toContain("text-[19px]");
    expect(html).not.toContain("mb-36");
    expect(html).not.toContain("Vitrine Dön");

    const cokluHtml = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: baseProduct,
        images: baseProduct.imageUrls,
        storeName: "Butik",
        storeSlug: "butik",
        storeUrl: "/v/butik",
        productSlug: "mavi-elbise",
        detailFacts: [],
        whatsappUrl: "https://wa.me/905551112233",
      }),
    );
    expect(cokluHtml).toContain("grid-cols-[52px_minmax(0,1fr)]");
    expect(cokluHtml).toContain("1 / 2");
  });

  it("stoklu urunde adet secici ve tek Rafta Ayirt vardir, WhatsApp ince metin linkidir", () => {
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
        whatsappLabel: "Mağazaya WhatsApp ile sor",
      }),
    );

    const qtyIndex = html.indexOf('aria-label="Adedi azalt"');
    const holdIndex = html.indexOf(">Rafta Ayırt<");
    const waIndex = html.indexOf("Mağazaya WhatsApp ile sor");

    expect(qtyIndex).toBeGreaterThan(-1);
    expect(holdIndex).toBeGreaterThan(qtyIndex);
    expect(waIndex).toBeGreaterThan(holdIndex);
    expect(html).not.toContain("Sepete Ekle");
    expect(html).not.toContain("Adıma Ayırt (2 Saat)");
  });

  it("yorumlar varsayilan kapali ve acma dugmesi sayi ile gorunur", () => {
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
    expect(html).not.toContain("ürün hakkında yorum yaz");
  });

  it("uzun aciklama ve 4 ustu ozellik katlanir", () => {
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

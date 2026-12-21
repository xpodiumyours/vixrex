import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ProductQuickViewBase from "../src/components/ProductQuickViewBase";

vi.mock("@/components/recaptcha/RecaptchaProvider", () => ({
  useRecaptcha: () => ({ executeRecaptcha: vi.fn(), hazirla: vi.fn() }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
  },
}));

const product = {
  id: "p-1",
  slug: "mavi-elbise",
  name: "Mavi Elbise",
  brand: "Vix Marka",
  category: "Elbise",
  priceAmount: 750,
  stockQuantity: 5,
  stockStatus: "Stokta",
  imageUrls: ["https://cdn.vixrex.com/p/1.webp", "https://cdn.vixrex.com/p/2.webp"],
  description: "Kisa aciklama",
  metadata: { schemaVersion: 1, itemKind: "physical", templateKey: "generic" },
  variants: [],
};

describe("kurumsal urun cekmecesi", () => {
  it("sag slide-over yapisi, ust bar ve sabit alt aksiyonlari render eder", () => {
    const html = renderToStaticMarkup(
      createElement(ProductQuickViewBase, {
        product,
        images: product.imageUrls,
        productUrl: "/v/butik/urun/mavi-elbise",
        storeName: "Butik",
        storeSlug: "butik",
        storeDistrictName: "Kadıköy",
        storeProvinceName: "İstanbul",
        productSlug: "mavi-elbise",
        whatsappBaseUrl: "https://wa.me/905551112233",
        onClose: vi.fn(),
      }),
    );

    expect(html).toContain('sm:justify-end');
    expect(html).toContain('sm:w-[480px]');
    expect(html).toContain('lg:w-[540px]');
    expect(html).toContain('Ürün Sayfası');
    expect(html).toContain('aria-label="Kapat"');
    expect(html).toContain("h-[252px]");
    expect(html).toContain("sm:h-[312px]");
    expect(html).toContain("grid-cols-[52px_minmax(0,1fr)]");
    expect(html).toContain("rounded-[10px]");
    expect(html).toContain("rounded-[12px] object-contain");
    expect(html).toContain("vixrex-oz-gorsel");
    expect(html).toContain("bg-[#0B1730]");
    expect(html).toContain("1 / 2");
    expect(html).toContain('aria-label="Önceki görsel"');
    expect(html).toContain('aria-label="Sonraki görsel"');
    expect(html).toContain("Rafta Ayırt");
    expect(html).toContain("+ Çoklu listeye ekle");
    expect(html).not.toContain("Ayırtma Sepetine Ekle");
    expect(html).not.toContain("background-color:");
    expect(html).toContain("Mağazaya WhatsApp ile sor");
    expect(html).toContain("Kadıköy, İstanbul");
    expect(html).toContain("Yol Tarifi");
    expect(html).not.toContain("Yorumlar (0)");
    expect(html).not.toContain("Vitrine Dön");
    expect(html).not.toContain("2 saat");
  });

  it("tek gorselli urunde sol dikey serit ve sayac cizmez", () => {
    const tekHtml = renderToStaticMarkup(
      createElement(ProductQuickViewBase, {
        product: { ...product, imageUrls: ["https://cdn.vixrex.com/p/1.webp"] },
        images: ["https://cdn.vixrex.com/p/1.webp"],
        productUrl: "/v/butik/urun/mavi-elbise",
        storeName: "Butik",
        storeSlug: "butik",
        productSlug: "mavi-elbise",
        onClose: vi.fn(),
      }),
    );

    expect(tekHtml).not.toContain("grid-cols-[52px_minmax(0,1fr)]");
    expect(tekHtml).not.toContain('aria-label="Önceki görsel"');
    expect(tekHtml).not.toContain("1 / 1");
    expect(tekHtml).toContain("rounded-[12px] object-contain");
  });

  it("magaza adi ile urun markasi ayni oldugunda ust baslikta isim tekrari yapmaz", () => {
    const html = renderToStaticMarkup(
      createElement(ProductQuickViewBase, {
        product: { ...product, brand: "Aymira Giyim", category: "Elbise & Alt Giyim" },
        images: product.imageUrls,
        productUrl: "/v/kiralik-aymira-giyim/urun/keten-midi-elbise",
        storeName: "Aymira Giyim",
        storeSlug: "kiralik-aymira-giyim",
        storeDistrictName: "Şişli",
        storeProvinceName: "İstanbul",
        productSlug: "keten-midi-elbise",
        whatsappBaseUrl: "https://wa.me/905551112233",
        onClose: vi.fn(),
      }),
    );

    expect(html).toContain("Şişli, İstanbul · Elbise &amp; Alt Giyim");
  });
});

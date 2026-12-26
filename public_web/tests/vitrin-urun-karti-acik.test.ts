import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { buildOfficialGoogleMapsSearchUrl } from "../src/lib/googleMapsUrls";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/v/ornek-magaza",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
      className: String(props.className ?? ""),
    }),
}));

import { VitrinUrunKarti } from "../src/app/v/[slug]/ProductCatalog";

const urun = {
  id: "p-1",
  slug: "mavi-mont",
  name: "Mavi Mont",
  description: "Mağaza açıklaması",
  price: "1.200 TL",
  priceAmount: 1200,
  oldPriceAmount: 1500,
  stockQuantity: 7,
  stockStatus: "Mevcut",
  brand: "Vix Marka",
  category: "Giyim",
  categoryId: "cat-1",
  barcode: "8690000000005",
  imageUrls: ["https://cdn.example/mont-1.webp", "https://cdn.example/mont-2.webp"],
  variants: [{ id: "v1", options: { size: "M", color: "Mavi" }, stockQuantity: 3 }],
  metadata: {
    itemKind: "physical",
    templateKey: "fashion",
    description: "Pamuklu ve su itici mont",
    attributes: [
      { key: "alisFiyati", label: "Alış fiyatı", value: "500 TL" },
      { key: "vkn", label: "VKN", value: "1234567890" },
    ],
  },
};

function kart(props: Record<string, unknown> = {}) {
  return renderToStaticMarkup(
    createElement(VitrinUrunKarti, {
      product: urun,
      kartIndex: 0,
      globalIndex: 0,
      storeSlug: "ornek-magaza",
      storeName: "Örnek Mağaza",
      storeDistrictName: "Kadıköy",
      storeProvinceName: "İstanbul",
      storeLocationText: "Bağdat Cad. No:120",
      trackingEnabled: false,
      isOwnerSession: false,
      isOwnerMode: false,
      totalProductCartQty: 0,
      variantKey: "standart",
      onQuickViewOpen: () => {},
      onCartItemsChange: () => {},
      isExpanded: true,
      onCollapse: () => {},
      kapaliBoy: 420,
      ...props,
    }),
  );
}

describe("vitrin ürün kartı yerinde açılma görünümü", () => {
  it("kapalı kart boyuna kilitlenir ve iki sütun genişliğinde açılır", () => {
    const html = kart();

    expect(html).toContain("--kapali-boy:420px");
    expect(html).toContain("@min-[700px]/katalog:h-[var(--kapali-boy)]");
    expect(html).toContain("col-span-2");
    expect(html).toContain("grid-cols-1");
    expect(html).toContain("@min-[700px]/katalog:grid-cols-11");
    expect(html).toContain("@min-[700px]/katalog:col-span-5");
    expect(html).toContain("@min-[700px]/katalog:col-span-6");
  });

  it("üst çubukta marka, kategori, ürün sayfası bağlantısı ve kapatma düğmesi taşır", () => {
    const html = kart();

    expect(html).toContain("Vix Marka");
    expect(html).toContain("Giyim");
    expect(html).toContain('href="/v/ornek-magaza/urun/mavi-mont"');
    expect(html).toContain("Ürün Sayfası ↗");
    expect(html).toContain("Sayfa ↗");
    expect(html).toContain('aria-label="Kapat"');
  });

  it("gövde Türkçe varyant etiketlerini, stok adedini ve temiz özellikleri gösterir", () => {
    const html = kart();

    expect(html).toContain("Mavi Mont");
    expect(html).toContain("1.200,00 ₺");
    expect(html).toContain("1.500,00 ₺");
    expect(html).toContain("7 adet");
    expect(html).toContain("Beden");
    expect(html).toContain("Renk");
    expect(html).toContain("Mağaza açıklaması");
    expect(html).not.toContain("500 TL");
    expect(html).not.toContain("1234567890");
  });

  it("görsel sütunu kırpmadan gösterir, lacivert çerçeve basmaz ve galeri seçicisi çıkar", () => {
    const html = kart();

    expect(html).toContain("object-contain");
    expect(html).toContain("object-cover object-top");
    expect(html).not.toContain("bg-[#0B1730]");
    expect(html).toContain('aria-label="1. görseli göster"');
    expect(html).toContain('aria-label="2. görseli göster"');
  });

  it("konum satırı resmi Google Haritalar bağlantısına tıklanabilir gider", () => {
    const html = kart();
    const beklenen = buildOfficialGoogleMapsSearchUrl({
      query: "Bağdat Cad. No:120, Kadıköy, İstanbul",
    });

    expect(beklenen).toBeTruthy();
    expect(html).toContain(beklenen!.replace(/&/g, "&amp;"));
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("sepet boşken ayırtma çağrısı, sepette ürün varken adet seçici gösterir", () => {
    const bos = kart();
    expect(bos).toContain("2 Saat Rafta Ayırt");
    expect(bos).toContain("+ Çoklu Liste");
    expect(bos).not.toContain('aria-label="Adedi azalt"');

    const dolu = kart({ totalProductCartQty: 2 });
    expect(dolu).toContain('aria-label="Adedi azalt"');
    expect(dolu).toContain('aria-label="Adedi artır"');
    expect(dolu).toContain("2 adet");
    expect(dolu).not.toContain("2 Saat Rafta Ayırt");
  });

  it("stok sınırında artırma kapanır", () => {
    const html = kart({ totalProductCartQty: 7, kapaliBoy: null });
    expect(html).toContain('aria-label="Stok sınırına ulaşıldı"');
    expect(html).toContain("cursor-not-allowed");
  });

  it("tükendi ürünü ayırtma yerine devre dışı düğme basar", () => {
    const html = kart({
      product: { ...urun, stockQuantity: 0, stockStatus: "Tükendi" },
    });
    expect(html).toContain("<span class=\"truncate\">Tükendi</span>");
    expect(html).not.toContain("2 Saat Rafta Ayırt");
  });

  it("tüm varyantları stok dışı olan üründe ayırtma yerine devre dışı düğme basar", () => {
    const html = kart({
      product: {
        ...urun,
        variants: [{ id: "v1", options: { size: "M", color: "Mavi" }, stockQuantity: 0 }],
      },
    });
    expect(html).toContain("<span class=\"truncate\">Tükendi</span>");
    expect(html).not.toContain("2 Saat Rafta Ayırt");
  });

  it("kapalı kartta tek dış bağlantı kabuğu vardır, iç içe <a> üretmez", () => {
    const html = kart({ isExpanded: false, onCollapse: undefined, kapaliBoy: null });

    expect(html).toContain('href="/v/ornek-magaza/urun/mavi-mont"');
    expect(html).not.toMatch(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<a\b/);
    expect(html).toContain('<span class="truncate">Rafta Ayırt</span>');
    expect(html).toContain("urun-karti-gorsel");
    expect(html).toContain("aspect-[4/5]");
  });
});

import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    const { fill, priority, ...rest } = props;
    void fill;
    void priority;
    return createElement("img", rest);
  },
}));

vi.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

import { VitrinUrunKarti } from "@/app/v/[slug]/ProductCatalog";

const product = {
  id: "p1",
  name: "Test Ürün",
  price: "100 TL",
  image: "https://example.com/a.jpg",
  images: ["https://example.com/a.jpg", "https://example.com/b.jpg"],
  stock: 3,
  category: "Genel",
};

describe("VitrinUrunKarti genişletilmiş mobil düzen", () => {
  it("açık kart mobilde tek sütun dikey açılır, görsel tam genişlik ve masaüstü 11 sütun kalır", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinUrunKarti, {
        product,
        kartIndex: 0,
        globalIndex: 0,
        storeSlug: "test-magaza",
        storeName: "Test Mağaza",
        whatsappBaseUrl: null,
        storeDistrictName: "Sarıyer",
        storeNeighborhoodName: null,
        storeProvinceName: "İstanbul",
        storeLocationText: "Merkez Mah. Poyraz Cad. No:12",
        storeMapsUrl: null,
        storePlaceId: null,
        trackingEnabled: false,
        cartEnabled: true,
        isOwnerSession: false,
        isOwnerMode: false,
        totalProductCartQty: 0,
        variantKey: "v1",
        onQuickViewOpen: () => {},
        onCartItemsChange: () => {},
        isExpanded: true,
        onCollapse: () => {},
        kapaliBoy: 320,
        buyukKart: true,
      }),
    );

    expect(html).toContain('data-expanded="true"');
    expect(html).toContain("grid-cols-1");
    expect(html).toContain("@min-[700px]/katalog:grid-cols-11");
    expect(html).toContain("aspect-[4/3]");
    expect(html).toContain("max-h-[290px]");
    expect(html).toContain("Sayfa ↗");
    expect(html).toContain("Ürün Sayfası ↗");
    expect(html).toContain("✕");
    expect(html).toContain("2 Saat Rafta Ayırt");
    expect(html).toContain("+ Çoklu Liste");
    expect(html).toContain("Merkez Mah. Poyraz Cad. No:12");
    expect(html).toContain("Rafta Hazır");
    expect(html).not.toContain("?r?n");
    expect(html).not.toContain("grid-cols-2 gap-1.5 p-1.5 @min-[700px]/katalog:grid-cols-11");
  });

  it("stok tukenmis genisletilmis kartta ayirt butonlari yerine devre disi Tukendi butonu cizer", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinUrunKarti, {
        product: { ...product, stockQuantity: 0, stockStatus: "Tükendi" },
        kartIndex: 0,
        globalIndex: 0,
        storeSlug: "test-magaza",
        storeName: "Test Mağaza",
        whatsappBaseUrl: null,
        storeDistrictName: null,
        storeNeighborhoodName: null,
        storeProvinceName: null,
        storeLocationText: null,
        storeMapsUrl: null,
        storePlaceId: null,
        trackingEnabled: false,
        cartEnabled: true,
        isOwnerSession: false,
        isOwnerMode: false,
        totalProductCartQty: 0,
        variantKey: "v1",
        onQuickViewOpen: () => {},
        onCartItemsChange: () => {},
        isExpanded: true,
        onCollapse: () => {},
        kapaliBoy: 320,
        buyukKart: false,
      }),
    );

    expect(html).toContain("Tükendi");
    expect(html).toContain("disabled");
    expect(html).not.toContain("2 Saat Rafta Ayırt");
    expect(html).not.toContain("+ Çoklu Liste");
  });
});

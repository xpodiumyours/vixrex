import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProductInfoBody, ProductLocationPanel } from "../src/components/ProductSurfaceShared";

describe("ProductLocationPanel çıktısı", () => {
  const ortak = {
    isService: false,
    storeLocationLabel: "Kadıköy, İstanbul",
    storeAddress: "Moda Cd. No: 1, Kadıköy",
    storeMapUrl: "https://maps.example/x",
  };

  it("tam adresi metin olarak ve yalnız tek yol tarifi bağlantısıyla gösterir", () => {
    const html = renderToStaticMarkup(createElement(ProductLocationPanel, ortak));
    expect(html).toContain("Moda Cd. No: 1, Kadıköy");
    expect(html).toContain("Kadıköy, İstanbul");
    expect(html.match(/Yol Tarifi/g) ?? []).toHaveLength(1);
    expect(html).not.toContain("Haritada ara");
    expect(html).not.toContain("teslim bölgesi");
    expect(html.match(/href="https:\/\/maps.example\/x"/g) ?? []).toHaveLength(1);
  });

  it("eski teslim bölgesi verisini harita veya teslim bloğu olarak üretmez", () => {
    const html = renderToStaticMarkup(
      createElement(ProductLocationPanel, {
        ...ortak,
        storeAddress: null,
        storeLocationLabel: null,
        storeMapUrl: null,
      }),
    );
    expect(html).not.toContain("Haritada ara");
    expect(html).not.toContain("teslim bölgesi");
    expect(html).toContain("konum bilgisi eklenmemiş");
  });
});

describe("ProductInfoBody sırası", () => {
  it("çocuk içerik özellikler listesinden önce gelir", () => {
    const html = renderToStaticMarkup(
      createElement(
        ProductInfoBody,
        {
          isService: false,
          name: "Test ürün",
          heading: "h1",
          displayedPrice: "10 TL",
          variantGroups: [],
          selectedOptions: {},
          onSelectOption: () => undefined,
          isOptionAvailable: () => true,
          stockStatus: "Stokta",
          facts: [{ key: "renk", label: "ETIKET-RENK", value: "Mavi" }],
          description: "AciklamaMetni",
        },
        createElement("button", null, "COCUK-SATIN-AL"),
      ),
    );
    const cocuk = html.indexOf("COCUK-SATIN-AL");
    expect(cocuk).toBeGreaterThan(html.indexOf("Stokta"));
    expect(cocuk).toBeLessThan(html.indexOf("ETIKET-RENK"));
    expect(cocuk).toBeLessThan(html.indexOf("AciklamaMetni"));
  });
});

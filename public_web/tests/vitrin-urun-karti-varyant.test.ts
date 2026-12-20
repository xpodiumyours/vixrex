import { describe, expect, it } from "vitest";
import {
  buildProductQuickFacts,
  buildVariantOptionGroups,
} from "../src/lib/productCardPresentation";

const hamIngilizceDesen = /SIZE|COLOR|VARIANT/;

describe("vitrin ürün kartı varyant etiketleri", () => {
  it("size, color ve variant anahtarlarını Türkçe etiketlere çevirir", () => {
    const gruplar = buildVariantOptionGroups(
      [
        {
          id: "v-1",
          options: { size: "M", color: "Kırmızı", variant: "Kısa Kol" },
          stockQuantity: 3,
        },
      ],
      "generic",
      true,
    );

    expect(gruplar.map((grup) => grup.label)).toEqual([
      "Beden",
      "Renk / Yüzey",
      "Seçenek",
    ]);
    expect(gruplar.map((grup) => grup.label).join(" ")).not.toMatch(hamIngilizceDesen);
  });

  it("size değeri hacim veya ölçü ise etiketi Ölçü yapar", () => {
    const hacim = buildVariantOptionGroups(
      [{ id: "v-1", options: { size: "500 ml" }, stockQuantity: 1 }],
      "generic",
      true,
    );
    const beden = buildVariantOptionGroups(
      [{ id: "v-1", options: { size: "XXL" }, stockQuantity: 1 }],
      "generic",
      true,
    );

    expect(hacim[0]?.label).toBe("Ölçü");
    expect(beden[0]?.label).toBe("Beden");
  });

  it("bilinmeyen anahtarlarda tanımlı etiketi korur, ham anahtarı büyük harfle sızdırmaz", () => {
    const gruplar = buildVariantOptionGroups(
      [{ id: "v-1", options: { malzeme: "Pamuk" }, stockQuantity: 1 }],
      "generic",
      true,
    );

    expect(gruplar[0]?.label).not.toBe("MALZEME");
    expect(gruplar[0]?.label).toBe("malzeme");
  });

  it("ham büyük harfli SIZE ve COLOR anahtarlarını da Türkçeleştirir", () => {
    const gruplar = buildVariantOptionGroups(
      [{ id: "v-1", options: { SIZE: "XL", COLOR: "Lacivert" }, stockQuantity: 1 }],
      "generic",
      true,
    );

    expect(gruplar.map((grup) => grup.label)).toEqual(["Beden", "Renk / Yüzey"]);
    expect(gruplar.map((grup) => grup.label).join(" ")).not.toMatch(hamIngilizceDesen);
  });

  it("etiket alanı ham İngilizce gelse de Türkçe etikete çevirir", () => {
    const renk = buildProductQuickFacts({
      metadata: { lunaInvoice: true, attributes: [{ key: "yuzey", label: "COLOR", value: "Mat" }] },
    });
    const olcu = buildProductQuickFacts({
      metadata: { lunaInvoice: true, attributes: [{ key: "gramaj", label: "SIZE", value: "500 ml" }] },
    });

    expect(renk.find((fact) => fact.key === "yuzey")?.label).toBe("Renk / Yüzey");
    expect(olcu.find((fact) => fact.key === "gramaj")?.label).toBe("Ölçü");
  });
});

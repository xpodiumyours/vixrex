import { describe, expect, it } from "vitest";
import { VITRIN_FIELDS, SECTION_ORDER } from "../src/lib/vitrinFieldSchema";
import { PUBLIC_STORE_SELECT } from "../src/lib/publicStoreSelect";

describe("vitrin alan şeması render bütünlüğü", () => {
  it("şemadaki her kolonu public mağaza sorgusunda taşır", () => {
    const eksikKolonlar = VITRIN_FIELDS.map((alan) => alan.kolon).filter(
      (kolon) => !PUBLIC_STORE_SELECT.split(",").includes(kolon),
    );

    expect(eksikKolonlar, `PUBLIC_STORE_SELECT eksikleri: ${eksikKolonlar.join(", ")}`).toEqual([]);
  });

  it("SECTION_ORDER sayfa sırası vitrindeki gerçek sıra ile aynı", () => {
    expect(SECTION_ORDER).toEqual([
      "hero",
      "categories",
      "featured",
      "products",
      "about",
      "gallery",
      "blog",
      "faq",
      "contact",
    ]);
  });
});

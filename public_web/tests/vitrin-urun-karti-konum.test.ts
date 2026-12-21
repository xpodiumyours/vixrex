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

import ProductCatalog from "../src/app/v/[slug]/ProductCatalog";

const urun = {
  id: "konum-1",
  slug: "konum-urunu",
  name: "Konum Ürünü",
  priceAmount: 120,
  stockQuantity: 4,
  imageUrls: ["https://cdn.example/konum.jpg"],
  metadata: { itemKind: "physical", templateKey: "generic" },
};

function html(props: Record<string, unknown>) {
  return renderToStaticMarkup(
    createElement(ProductCatalog, {
      storeSlug: "ornek-magaza",
      storeName: "Örnek Mağaza",
      trackingEnabled: false,
      categoryMap: [],
      products: [urun],
      ...props,
    }),
  );
}

describe("vitrin ürün kartı konum bağlantısı", () => {
  it("mağaza harita adresi yokken resmi Google Haritalar arama bağlantısını üretir", () => {
    const sayfa = html({
      storeLocationText: "Bağdat Cad. No:120, Kadıköy, İstanbul",
      storeDistrictName: "Kadıköy",
      storeProvinceName: "İstanbul",
    });

    const beklenen = buildOfficialGoogleMapsSearchUrl({
      query: "Bağdat Cad. No:120, Kadıköy, İstanbul",
    });
    expect(beklenen).toBeTruthy();
    expect(sayfa).toContain(beklenen!.replace(/&/g, "&amp;"));
  });

  it("adres metni yokken ilçe ve ilden arama bağlantısı üretir", () => {
    const sayfa = html({
      storeDistrictName: "Fatih",
      storeProvinceName: "İstanbul",
      storeNeighborhoodName: "Mercan",
    });

    const beklenen = buildOfficialGoogleMapsSearchUrl({
      query: "Mercan, Fatih, İstanbul",
    });
    expect(beklenen).toBeTruthy();
    expect(sayfa).toContain(beklenen!.replace(/&/g, "&amp;"));
  });

  it("mağaza harita adresi verildiyse onu aynen kullanır", () => {
    const sayfa = html({
      storeLocationText: "Bağdat Cad. No:120, Kadıköy, İstanbul",
      storeDistrictName: "Kadıköy",
      storeProvinceName: "İstanbul",
      storeMapsUrl: "https://maps.google.com/?cid=123456",
    });

    expect(sayfa).toContain('href="https://maps.google.com/?cid=123456"');
  });

  it("konum bilgisi hiç yoksa konum rozeti basmaz", () => {
    const sayfa = html({});
    expect(sayfa).not.toContain("google.com/maps");
    expect(sayfa).not.toContain("Rafta Hazır");
  });
});

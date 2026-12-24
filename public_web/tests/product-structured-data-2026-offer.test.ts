import { describe, expect, it } from "vitest";
import { buildPhysicalProductStructuredData } from "@/lib/productStructuredData";
import type { RichProductItem } from "@/lib/richProductItem";

const baseProduct: RichProductItem = {
  id: "p-1",
  slug: "ornek-urun",
  name: "Ornek Urun",
  priceAmount: 1250,
  currency: "TRY",
  stockStatus: "in_stock",
  stockQuantity: 3,
  brand: "Marka",
  barcode: null,
  metadata: null,
  variants: null,
  imageUrls: ["https://cdn.example.com/ornek.jpg"],
  category: "Genel",
  isVisible: true,
  source: "manual",
};

const storeLocation = {
  url: "https://vixrex.com/v/ornek-magaza",
  address: "Moda Mah. No:1",
  locality: "Kadikoy",
  region: "Istanbul",
  latitude: 40.99,
  longitude: 29.02,
  branchCode: "VIXREX-ABC12345",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Moda",
};

function offerOf(
  overrides: Partial<RichProductItem> = {},
  workingHours: string | null = null,
) {
  const result = buildPhysicalProductStructuredData({
    product: { ...baseProduct, ...overrides },
    productUrl: "https://vixrex.com/v/ornek-magaza/urun/ornek-urun",
    storeName: "Ornek Magaza",
    description: "Aciklama",
    images: ["https://cdn.example.com/ornek.jpg"],
    storeLocation: { ...storeLocation, workingHours },
  }) as {
    offers?: Record<string, unknown>;
  };
  return result.offers ?? {};
}

describe("2026 mağazadan teslim Offer şeması", () => {
  it("stokta olan üründe aynı gün mağazadan teslim ve yerinde iade politikası ekler", () => {
    const offer = offerOf();

    expect(offer.deliveryLeadTime).toEqual({
      "@type": "QuantitativeValue",
      value: 0,
      unitCode: "DAY",
    });
    expect(offer.hasMerchantReturnPolicy).toEqual({
      "@type": "MerchantReturnPolicy",
      applicableCountry: "TR",
      returnPolicyCategory: "https://schema.org/MerchantReturnUnspecified",
      returnMethod: "https://schema.org/ReturnInStore",
    });
    expect(offer.availableDeliveryMethod).toBe(
      "http://purl.org/goodrelations/v1#OnSitePickup",
    );
    expect(offer.potentialAction).toEqual({
      "@type": "ReserveAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: "https://vixrex.com/v/ornek-magaza/urun/ornek-urun",
        actionPlatform: [
          "http://schema.org/DesktopWebPlatform",
          "http://schema.org/MobileWebPlatform",
        ],
      },
    });
  });

  it("satıcı ve teslim alma düğümü aynı @id altında iki farklı @type üretmez", () => {
    const offer = offerOf();
    const seller = offer.seller as Record<string, unknown>;
    const availableAtOrFrom = offer.availableAtOrFrom as Record<string, unknown>;

    expect(seller["@type"]).toBe("LocalBusiness");
    expect(seller["@id"]).toBe("https://vixrex.com/v/ornek-magaza#store");
    expect(availableAtOrFrom["@type"]).toBe("Store");
    expect(availableAtOrFrom["@id"]).toBe(
      "https://vixrex.com/v/ornek-magaza#pickup-location",
    );
    expect(availableAtOrFrom["@id"]).not.toBe(seller["@id"]);
  });

  it("stokta olmayan üründe teslim, iade ve rezervasyon alanlarını eklemez", () => {
    const offer = offerOf({ stockQuantity: 0, stockStatus: "out_of_stock" });

    expect("deliveryLeadTime" in offer).toBe(false);
    expect("hasMerchantReturnPolicy" in offer).toBe(false);
    expect("availableDeliveryMethod" in offer).toBe(false);
    expect("potentialAction" in offer).toBe(false);
  });

  it("dolu çalışma saatini openingHours olarak satıcı ve mağaza düğümüne taşır", () => {
    const offer = offerOf({}, "09:00 - 20:00");
    const seller = offer.seller as Record<string, unknown>;
    const availableAtOrFrom = offer.availableAtOrFrom as Record<string, unknown>;

    expect(seller.openingHours).toEqual([
      "Mo 09:00-20:00",
      "Tu 09:00-20:00",
      "We 09:00-20:00",
      "Th 09:00-20:00",
      "Fr 09:00-20:00",
      "Sa 09:00-20:00",
    ]);
    expect(availableAtOrFrom.openingHours).toEqual(seller.openingHours);
  });

  it("boş veya saatsiz çalışma saatinde openingHours üretmez", () => {
    for (const workingHours of [null, "", "   ", "Pazartesi hariç her gün açık"]) {
      const offer = offerOf({}, workingHours);
      const seller = offer.seller as Record<string, unknown>;
      const availableAtOrFrom = offer.availableAtOrFrom as Record<string, unknown>;
      expect("openingHours" in seller).toBe(false);
      expect("openingHours" in availableAtOrFrom).toBe(false);
    }
  });
});

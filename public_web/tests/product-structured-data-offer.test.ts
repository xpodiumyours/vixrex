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

describe("buildPhysicalProductStructuredData offer", () => {
  it("stokta olan urunde OnSitePickup ve ReserveAction ekler", () => {
    const result = buildPhysicalProductStructuredData({
      product: baseProduct,
      productUrl: "https://vixrex.com/v/ornek-magaza/urun/ornek-urun",
      storeName: "Ornek Magaza",
      description: "Aciklama",
      images: ["https://cdn.example.com/ornek.jpg"],
      storeLocation,
    });

    expect(result).not.toBeNull();
    const offer = (result as { offers: Record<string, unknown> }).offers;
    expect(offer["@type"]).toBe("Offer");
    expect(offer.price).toBe("1250");
    expect(offer.priceCurrency).toBe("TRY");
    expect(offer.availability).toBe("https://schema.org/InStoreOnly");
    expect(offer.availableDeliveryMethod).toBe("http://purl.org/goodrelations/v1#OnSitePickup");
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
    expect(offer.seller).toEqual({
      "@id": "https://vixrex.com/v/ornek-magaza#store",
    });
    expect(offer.availableAtOrFrom).toMatchObject({
      "@type": "Store",
      "@id": "https://vixrex.com/v/ornek-magaza#store",
      name: "Ornek Magaza",
      branchCode: "VIXREX-ABC12345",
      hasMap: "https://www.google.com/maps/search/?api=1&query=Moda",
    });
  });

  it("stokta olmayan urunde ReserveAction eklemez", () => {
    const result = buildPhysicalProductStructuredData({
      product: {
        ...baseProduct,
        stockQuantity: 0,
        stockStatus: "out_of_stock",
      },
      productUrl: "https://vixrex.com/v/ornek-magaza/urun/ornek-urun",
      storeName: "Ornek Magaza",
      description: "Aciklama",
      images: ["https://cdn.example.com/ornek.jpg"],
      storeLocation,
    });

    expect(result).not.toBeNull();
    const offer = (result as { offers: Record<string, unknown> }).offers;
    expect(offer.availability).toBe("https://schema.org/OutOfStock");
    expect("potentialAction" in offer).toBe(false);
    expect("availableDeliveryMethod" in offer).toBe(false);
    expect(offer.price).toBe("1250");
    expect(offer.seller).toEqual({
      "@id": "https://vixrex.com/v/ornek-magaza#store",
    });
    expect(offer.availableAtOrFrom).toMatchObject({
      "@type": "Store",
      name: "Ornek Magaza",
    });
  });

  it("varyantli urunde stokta olan varyanta ReserveAction ekler stokta olmayana eklemez", () => {
    const result = buildPhysicalProductStructuredData({
      product: {
        ...baseProduct,
        stockQuantity: null,
        stockStatus: undefined,
        variants: [
          {
            id: "v1",
            options: { size: "M" },
            priceAmount: 1250,
            stockQuantity: 2,
            stockStatus: "in_stock",
            imageUrls: ["https://cdn.example.com/ornek-m.jpg"],
          },
          {
            id: "v2",
            options: { size: "L" },
            priceAmount: 1250,
            stockQuantity: 0,
            stockStatus: "out_of_stock",
            imageUrls: ["https://cdn.example.com/ornek-l.jpg"],
          },
        ],
      },
      productUrl: "https://vixrex.com/v/ornek-magaza/urun/ornek-urun",
      storeName: "Ornek Magaza",
      description: "Aciklama",
      images: ["https://cdn.example.com/ornek.jpg"],
      storeLocation,
    });

    expect(result).not.toBeNull();
    const variants = (result as { hasVariant: Array<{ offers: Record<string, unknown>; url: string }> }).hasVariant;
    expect(variants).toHaveLength(2);

    const inStockOffer = variants[0].offers;
    expect(inStockOffer.availability).toBe("https://schema.org/InStoreOnly");
    expect(inStockOffer.availableDeliveryMethod).toBe("http://purl.org/goodrelations/v1#OnSitePickup");
    expect(inStockOffer.potentialAction).toEqual({
      "@type": "ReserveAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: "https://vixrex.com/v/ornek-magaza/urun/ornek-urun?variant=v1",
        actionPlatform: [
          "http://schema.org/DesktopWebPlatform",
          "http://schema.org/MobileWebPlatform",
        ],
      },
    });

    const outOfStockOffer = variants[1].offers;
    expect(outOfStockOffer.availability).toBe("https://schema.org/OutOfStock");
    expect("potentialAction" in outOfStockOffer).toBe(false);
    expect("availableDeliveryMethod" in outOfStockOffer).toBe(false);
  });
});

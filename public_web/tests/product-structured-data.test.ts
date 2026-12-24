import { describe, expect, it } from "vitest";
import {
  buildPhysicalProductStructuredData,
  buildProductVideoStructuredData,
  extractYouTubeVideoId,
  normalizeGoogleGtin,
  parseProductPriceAmount,
  productAttributeSchemaFields,
} from "../src/lib/productStructuredData";
import type { RichProductItem } from "../src/lib/richProductItem";

const baseProduct: RichProductItem = {
  id: "product-123",
  slug: "keten-gomlek",
  name: "Keten Gömlek",
  description: "Keten karışımlı gömlek",
  price: "1.299 TL",
  priceAmount: 1299,
  currency: "TRY",
  stockStatus: "Mevcut",
  stockQuantity: 8,
  brand: "Örnek Marka",
  barcode: "8690000000005",
  metadata: {
    schemaVersion: 2,
    itemKind: "physical",
    templateKey: "fashion",
    identifiers: { sku: "KG-001" },
    attributes: [
      { key: "vatRate", label: "KDV oranı (%)", value: "20" },
      { key: "material", label: "Materyal", value: "Keten" },
    ],
  },
  imageUrls: ["https://example.com/product.jpg"],
};

describe("product structured data", () => {
  it("Türkçe fiyat yazımını schema.org fiyatına doğru çevirir", () => {
    expect(parseProductPriceAmount("1.299 TL")).toBe("1299");
    expect(parseProductPriceAmount("1.299,90 TL")).toBe("1299.9");
    expect(parseProductPriceAmount("1299,90 TL")).toBe("1299.9");
    expect(parseProductPriceAmount("Fiyat sorun")).toBeUndefined();
  });

  it("yalnız geçerli GS1 biçimli GTIN değerini Google verisine taşır", () => {
    expect(normalizeGoogleGtin("8690000000005")).toBe("8690000000005");
    expect(normalizeGoogleGtin("8690000000001")).toBeUndefined();
    expect(normalizeGoogleGtin("MAGAZA-123")).toBeUndefined();
    expect(normalizeGoogleGtin("02000000000007")).toBeUndefined();
  });

  it("varyantsız fiziksel ürünü Product olarak üretir", () => {
    const result = buildPhysicalProductStructuredData({
      product: baseProduct,
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    });

    expect(result).toMatchObject({
      "@type": "Product",
      name: "Keten Gömlek",
      gtin13: "8690000000005",
      sku: "KG-001",
      offers: {
        priceCurrency: "TRY",
        price: "1299",
        availability: "https://schema.org/InStoreOnly",
      },
    });
  });

  it("geçersiz barkodu ürün verisinde tutsa da GTIN structured data olarak yayınlamaz", () => {
    const result = buildPhysicalProductStructuredData({
      product: { ...baseProduct, barcode: "MAGAZA-123" },
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    }) as Record<string, unknown>;

    expect(result.gtin).toBeUndefined();
    expect(result.gtin8).toBeUndefined();
    expect(result.gtin12).toBeUndefined();
    expect(result.gtin13).toBeUndefined();
    expect(result.gtin14).toBeUndefined();
  });

  it("varyantlı ürünü ProductGroup ve doğrudan seçilebilir varyant URL'leriyle üretir", () => {
    const result = buildPhysicalProductStructuredData({
      product: {
        ...baseProduct,
        variants: [
          {
            id: "red-s",
            options: { color: "Kırmızı", size: "S" },
            sku: "KG-RED-S",
            barcode: "4006381333931",
            priceAmount: 1299,
            stockQuantity: 3,
            imageUrls: ["https://example.com/red-s.jpg"],
          },
          {
            id: "blue-m",
            options: { color: "Mavi", size: "M" },
            sku: "KG-BLUE-M",
            priceAmount: 1399,
            stockQuantity: 0,
            imageUrls: ["https://example.com/blue-m.jpg"],
          },
        ],
      },
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    });

    expect(result).toMatchObject({
      "@type": "ProductGroup",
      productGroupID: "product-123",
      variesBy: ["https://schema.org/color", "https://schema.org/size"],
      hasVariant: [
        {
          "@type": "Product",
          color: "Kırmızı",
          size: "S",
          sku: "KG-RED-S",
          gtin13: "4006381333931",
          url: "https://vixrex.com/v/magaza/urun/keten-gomlek?variant=red-s",
          offers: {
            url: "https://vixrex.com/v/magaza/urun/keten-gomlek?variant=red-s",
            availability: "https://schema.org/InStoreOnly",
          },
        },
        {
          "@type": "Product",
          color: "Mavi",
          size: "M",
          sku: "KG-BLUE-M",
          url: "https://vixrex.com/v/magaza/urun/keten-gomlek?variant=blue-m",
          offers: {
            availability: "https://schema.org/OutOfStock",
          },
        },
      ],
    });
  });

  it("stok metnindeki tükendi bilgisini OutOfStock üretir", () => {
    const result = buildPhysicalProductStructuredData({
      product: {
        ...baseProduct,
        priceAmount: null,
        price: "1.299 TL",
        stockQuantity: null,
        stockStatus: "Stokta yok",
      },
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    });

    expect(result).toMatchObject({
      offers: {
        price: "1299",
        availability: "https://schema.org/OutOfStock",
      },
    });
  });

  it("mağaza konumunu satıcı LocalBusiness verisine taşır (yerel arama)", () => {
    const result = buildPhysicalProductStructuredData({
      product: baseProduct,
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Elif Market",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
      storeLocation: {
        url: "https://vixrex.com/v/elif-market",
        address: "Caferağa Mah. Moda Cad. No:1, Kadıköy, İstanbul",
        latitude: 40.9876,
        longitude: 29.0123,
      },
    });

    expect(result).toMatchObject({
      offers: {
        seller: {
          "@type": "LocalBusiness",
          name: "Elif Market",
          url: "https://vixrex.com/v/elif-market",
          address: {
            "@type": "PostalAddress",
            streetAddress: "Caferağa Mah. Moda Cad. No:1, Kadıköy, İstanbul",
            addressCountry: "TR",
          },
          geo: {
            "@type": "GeoCoordinates",
            latitude: 40.9876,
            longitude: 29.0123,
          },
        },
      },
    });
  });

  it("doğrulanmış üretici kaynağını manufacturer düğümüne ve sameAs bağına taşır", () => {
    const result = buildPhysicalProductStructuredData({
      product: {
        ...baseProduct,
        metadata: {
          schemaVersion: 2,
          itemKind: "physical",
          manufacturerSource: {
            url: "https://www.bosch-professional.com/tr/urun/matkap",
            verificationStatus: "Doğrulandı",
          },
        },
      },
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    }) as Record<string, unknown>;

    expect(result.manufacturer).toEqual({
      "@type": "Organization",
      name: "Örnek Marka",
      url: "https://bosch-professional.com",
      sameAs: ["https://bosch-professional.com"],
    });
  });

  it("pazaryeri, iki parçalı .com.tr pazaryeri alt alanı veya çok kiracılı vitrin kaynağını üretici adresi gibi basmaz", () => {
    for (const kaynakUrl of [
      "https://www.instagram.com/ornekmarka",
      "https://magaza.boyner.com.tr/urun/keten-gomlek",
      "https://ornekbutik.myshopify.com/products/keten-gomlek",
    ]) {
      const result = buildPhysicalProductStructuredData({
        product: {
          ...baseProduct,
          metadata: {
            schemaVersion: 2,
            itemKind: "physical",
            manufacturerSource: {
              url: kaynakUrl,
              verificationStatus: "Doğrulandı",
            },
          },
        },
        productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
        storeName: "Örnek Mağaza",
        description: "Keten karışımlı gömlek",
        images: ["https://example.com/product.jpg"],
      }) as Record<string, unknown>;

      expect(result.manufacturer).toEqual({
        "@type": "Organization",
        name: "Örnek Marka",
      });
    }
  });

  it("doğrulanmış üretici kaynağı yoksa manufacturer düğümü üretmez", () => {
    const result = buildPhysicalProductStructuredData({
      product: baseProduct,
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    }) as Record<string, unknown>;

    expect(result.manufacturer).toBeUndefined();
  });

  it("konum yoksa satıcı yalnız adıyla kalır, uydurma konum üretilmez", () => {
    const result = buildPhysicalProductStructuredData({
      product: baseProduct,
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
      storeLocation: {
        url: null,
        address: null,
        latitude: null,
        longitude: null,
      },
    });

    const offers = (result as { offers?: { seller?: unknown } }).offers;
    expect(offers?.seller).toEqual({ "@type": "LocalBusiness", name: "Örnek Mağaza" });
  });

  it("Kural 32: alış fiyatı, VKN, IBAN, iskonto ve fatura sırları JSON-LD özelliklerine sızmaz", () => {
    const fields = productAttributeSchemaFields({
      schemaVersion: 2,
      itemKind: "physical",
      templateKey: "fashion",
      attributes: [
        { key: "material", label: "Materyal", value: "Pamuk" },
        { key: "alisFiyati", label: "Alış Fiyatı", value: "420 TL" },
        { key: "vkn", label: "VKN", value: "1234567890" },
        { key: "IBAN", label: "IBAN", value: "TR330006100519786457841326" },
        { key: "iskonto", label: "İskonto", value: "%15" },
        { key: "unit_price", label: "Birim Fiyat", value: "400 TL" },
        { key: "tax_id", label: "Vergi No", value: "9876543210" },
        { key: "custom_note", label: "Toptan Alış Fiyatı", value: "390 TL" },
      ],
    });

    expect(fields.recognized).toEqual({ material: "Pamuk" });
    expect(fields.additionalProperty).toBeUndefined();

    const jsonLd = buildPhysicalProductStructuredData({
      product: {
        ...baseProduct,
        metadata: {
          schemaVersion: 2,
          itemKind: "physical",
          templateKey: "fashion",
          attributes: [
            { key: "material", label: "Materyal", value: "Keten" },
            { key: "alisFiyati", label: "Alış Fiyatı", value: "420 TL" },
            { key: "vkn", label: "VKN", value: "1234567890" },
            { key: "iban", label: "IBAN", value: "TR330006100519786457841326" },
            { key: "iskonto", label: "İskonto", value: "%15" },
          ],
        },
        variants: [
          {
            id: "v1",
            options: { color: "Siyah", vkn: "1234567890", iban: "TR330006100519786457841326", iskonto: "%15" },
            priceAmount: 1299,
          },
          {
            id: "v2",
            options: { color: "Beyaz", alisFiyati: "420 TL" },
            priceAmount: 1299,
          },
        ],
      },
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    });

    const serialized = JSON.stringify(jsonLd);
    expect(serialized).not.toContain("420 TL");
    expect(serialized).not.toContain("1234567890");
    expect(serialized).not.toContain("TR330006100519786457841326");
    expect(serialized).not.toContain("%15");
    expect(serialized).not.toContain("iskonto");
    expect(serialized).not.toContain("iban");
    expect(serialized).not.toContain("alisFiyati");
    expect(serialized).toContain("Siyah");
    expect(serialized).toContain("Beyaz");
  });

  it("yerel vitrin Offer icinde InStoreOnly kullanir, uydurma priceValidUntil ve uydurma iade politikasi basmaz", () => {
    const result = buildPhysicalProductStructuredData({
      product: baseProduct,
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    }) as { offers?: Record<string, unknown> };

    expect(result.offers?.availability).toBe("https://schema.org/InStoreOnly");
    expect(result.offers?.priceValidUntil).toBeUndefined();
    expect(result.offers?.hasMerchantReturnPolicy).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain("MerchantReturnPolicy");
    expect(JSON.stringify(result)).not.toContain("merchantReturnDays");
  });

  it("fiyatlı tekil ürün geçerli Product ve Offer şeması üretmeye devam eder", () => {
    const result = buildPhysicalProductStructuredData({
      product: baseProduct,
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    }) as { "@type"?: string; offers?: Record<string, unknown> };

    expect(result["@type"]).toBe("Product");
    expect(result.offers).toMatchObject({
      "@type": "Offer",
      priceCurrency: "TRY",
      price: "1299",
      availability: "https://schema.org/InStoreOnly",
    });
  });

  it("fiyatı olmayan tekil ürün için geçersiz Product şeması üretmez", () => {
    const result = buildPhysicalProductStructuredData({
      product: { ...baseProduct, price: undefined, priceAmount: null },
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    });

    expect(result).toBeNull();
  });

  it("tüm varyantları fiyatsız ürün için ProductGroup şeması üretmez", () => {
    const result = buildPhysicalProductStructuredData({
      product: {
        ...baseProduct,
        price: undefined,
        priceAmount: null,
        variants: [
          { id: "red-s", options: { color: "Kırmızı", size: "S" } },
          { id: "blue-m", options: { color: "Mavi", size: "M" } },
        ],
      },
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    });

    expect(result).toBeNull();
  });

  it("kısmen fiyatlı üründe yalnız fiyatlı varyantları hasVariant içine alır", () => {
    const result = buildPhysicalProductStructuredData({
      product: {
        ...baseProduct,
        price: undefined,
        priceAmount: null,
        variants: [
          { id: "red-s", options: { color: "Kırmızı", size: "S" }, priceAmount: 1299 },
          { id: "blue-m", options: { color: "Mavi", size: "M" } },
        ],
      },
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      storeName: "Örnek Mağaza",
      description: "Keten karışımlı gömlek",
      images: ["https://example.com/product.jpg"],
    }) as {
      "@type"?: string;
      hasVariant?: Array<Record<string, unknown> & { offers?: Record<string, unknown> }>;
    };

    expect(result["@type"]).toBe("ProductGroup");
    expect(result.hasVariant).toHaveLength(1);
    expect(result.hasVariant?.[0]).toMatchObject({
      "@type": "Product",
      color: "Kırmızı",
      size: "S",
      offers: { price: "1299", priceCurrency: "TRY" },
    });
    expect(result.hasVariant?.map((node) => node.color)).toEqual(["Kırmızı"]);
  });

  it("gorselsiz veya telif bekleyen urun icin hatali Product JSON-LD uretmez (fail-closed)", () => {
    expect(
      buildPhysicalProductStructuredData({
        product: baseProduct,
        productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
        storeName: "Örnek Mağaza",
        description: "Keten karışımlı gömlek",
        images: [],
      }),
    ).toBeNull();


  });

  it("YouTube urun videosu icin resmi VideoObject JSON-LD uretir", () => {
    expect(extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("https://evil.example.com/watch?v=dQw4w9WgXcQ")).toBeNull();

    const video = buildProductVideoStructuredData({
      productName: "Keten Gömlek",
      description: "Ürün tanıtım videosu",
      productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
      videoUrl: "https://youtu.be/dQw4w9WgXcQ",
      uploadDate: "2026-12-08",
    });

    expect(video).toEqual({
      "@context": "https://schema.org",
      "@type": "VideoObject",
      "@id": "https://vixrex.com/v/magaza/urun/keten-gomlek#video",
      name: "Keten Gömlek",
      description: "Ürün tanıtım videosu",
      thumbnailUrl: ["https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"],
      contentUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      embedUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      uploadDate: "2026-12-08",
    });

    expect(
      buildProductVideoStructuredData({
        productName: "Keten Gömlek",
        description: "Ürün tanıtım videosu",
        productUrl: "https://vixrex.com/v/magaza/urun/keten-gomlek",
        videoUrl: "https://youtu.be/dQw4w9WgXcQ",
        uploadDate: null,
      }),
    ).toBeNull();
  });
});

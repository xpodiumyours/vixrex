import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildMerchantApiV1Payloads,
  resolveCanonicalMerchantStoreCode,
  syncLocalProductToGoogleMerchantV1,
} from "../src/lib/googleMerchantLocalInventory";

describe("Resmi Google Merchant API v1 (MCA) yerel raf senkronu", () => {
  const realFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("kanonik VIXREX-8HEX storeCode, micros fiyat ve in_store yerel envanter govdesi uretir", () => {
    expect(resolveCanonicalMerchantStoreCode("aabbccdd-1111-4222-8333-444455556666")).toBe(
      "VIXREX-AABBCCDD",
    );

    const built = buildMerchantApiV1Payloads({
      storeId: "aabbccdd-1111-4222-8333-444455556666",
      storeSlug: "mercan-ticaret",
      isStorePublished: true,
      isDemoStore: false,
      productId: "p1",
      productSlug: "keten-gomlek",
      title: "Keten Gömlek",
      description: "Doğal keten gömlek",
      brand: "Mercan",
      barcode: "8690000000005",
      priceAmount: 1299.5,
      currency: "TRY",
      imageUrls: ["https://cdn.vixrex.com/mercan/products/p1.webp"],
      stockQuantity: 7,
    });

    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.storeCode).toBe("VIXREX-AABBCCDD");
    expect(built.availability).toBe("in_store");
    expect(built.productInputBody).toMatchObject({
      contentLanguage: "tr",
      feedLabel: "TR",
      productAttributes: {
        title: "Keten Gömlek",
        link: "https://vixrex.com/v/mercan-ticaret/urun/keten-gomlek",
        imageLink: "https://cdn.vixrex.com/mercan/products/p1.webp",
        gtins: ["8690000000005"],
        price: { amountMicros: "1299500000", currencyCode: "TRY" },
      },
    });
    expect(built.localInventoryBody).toEqual({
      storeCode: "VIXREX-AABBCCDD",
      localInventoryAttributes: {
        availability: "in_store",
        price: { amountMicros: "1299500000", currencyCode: "TRY" },
        quantity: "7",
      },
    });
  });

  it("demo vitrini, yayinda olmayan vitrini, gorselsiz veya telif bekleyen urunu fail-closed reddeder", () => {
    const base = {
      storeId: "aabbccdd-1111-4222-8333-444455556666",
      storeSlug: "mercan-ticaret",
      isStorePublished: true,
      isDemoStore: false,
      productId: "p1",
      productSlug: "keten-gomlek",
      title: "Keten Gömlek",
      priceAmount: 500,
      imageUrls: ["https://cdn.vixrex.com/mercan/products/p1.webp"],
    };

    expect(buildMerchantApiV1Payloads({ ...base, isDemoStore: true })).toEqual({
      ok: false,
      reason: "STORE_NOT_ELIGIBLE",
    });
    expect(buildMerchantApiV1Payloads({ ...base, copyrightPending: true })).toEqual({
      ok: false,
      reason: "PRODUCT_IMAGE_OR_RIGHTS_MISSING",
    });
    expect(buildMerchantApiV1Payloads({ ...base, imageUrls: [] })).toEqual({
      ok: false,
      reason: "PRODUCT_IMAGE_OR_RIGHTS_MISSING",
    });
    expect(buildMerchantApiV1Payloads({ ...base, priceAmount: null })).toEqual({
      ok: false,
      reason: "PRODUCT_PRICE_MISSING",
    });
  });

  it("merchantapi.googleapis.com products/v1 ve inventories/v1 uclarini sirasiyla cagirir", async () => {
    const urls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ name: "ok" }), { status: 200 });
    }) as unknown as typeof fetch;

    const res = await syncLocalProductToGoogleMerchantV1(
      {
        merchantAccountId: "accounts/987654",
        dataSourceName: "accounts/987654/dataSources/111",
        accessToken: "ya29.mca",
      },
      {
        storeId: "aabbccdd-1111-4222-8333-444455556666",
        storeSlug: "mercan-ticaret",
        isStorePublished: true,
        isDemoStore: false,
        productId: "p1",
        productSlug: "keten-gomlek",
        title: "Keten Gömlek",
        priceAmount: 850,
        imageUrls: ["https://cdn.vixrex.com/mercan/products/p1.webp"],
        stockQuantity: 4,
      },
    );

    expect(res).toEqual({
      ok: true,
      storeCode: "VIXREX-AABBCCDD",
      offerId: "VIXREX-AABBCCDD-p1",
      availability: "in_store",
      productResourceName: "accounts/987654/products/tr~TR~VIXREX-AABBCCDD-p1",
    });
    expect(urls[0]).toContain(
      "https://merchantapi.googleapis.com/products/v1/accounts/987654/productInputs:insert",
    );
    expect(urls[1]).toContain(
      "https://merchantapi.googleapis.com/inventories/v1/accounts/987654/products/tr~TR~VIXREX-AABBCCDD-p1/localInventories:insert",
    );
  });
});

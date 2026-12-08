import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildMerchantApiV1Payloads,
  encodeMerchantProductIdBase64Url,
  listGoogleMerchantAccountsV1,
  resolveCanonicalMerchantStoreCode,
  syncLocalProductToGoogleMerchantV1,
} from "../src/lib/googleMerchantLocalInventory";

describe("Resmi Google Merchant API v1 (MCA) yerel raf senkronu", () => {
  const realFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("kanonik VIXREX-8HEX storeCode, micros fiyat ve resmi IN_STOCK / NEW enum govdesi uretir", () => {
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
    expect(built.availability).toBe("IN_STOCK");
    expect(built.productInputBody).toMatchObject({
      contentLanguage: "tr",
      feedLabel: "TR",
      productAttributes: {
        title: "Keten Gömlek",
        availability: "IN_STOCK",
        condition: "NEW",
        link: "https://vixrex.com/v/mercan-ticaret/urun/keten-gomlek",
        imageLink: "https://cdn.vixrex.com/mercan/products/p1.webp",
        gtins: ["8690000000005"],
        price: { amountMicros: "1299500000", currencyCode: "TRY" },
      },
    });
    expect(built.localInventoryBody).toEqual({
      storeCode: "VIXREX-AABBCCDD",
      localInventoryAttributes: {
        availability: "IN_STOCK",
        price: { amountMicros: "1299500000", currencyCode: "TRY" },
        quantity: "7",
      },
    });
  });

  it("demo vitrini, gorselsiz, telif bekleyen veya Kural 32 sirri tasiyan urunu fail-closed reddeder", () => {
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
    expect(
      buildMerchantApiV1Payloads({ ...base, title: "Keten Gömlek ALIŞ FİYATI 220 TL" }),
    ).toEqual({
      ok: false,
      reason: "KURAL32_SECRET_DETECTED",
    });
    expect(
      buildMerchantApiV1Payloads({ ...base, sku: "VKN 1234567890" }),
    ).toEqual({
      ok: false,
      reason: "KURAL32_SECRET_DETECTED",
    });
  });

  it("accounts/v1 kesfini, products/v1 ve base64url kodlu inventories/v1 uclarini sirasiyla cagirir", async () => {
    const urls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("/accounts/v1/accounts")) {
        return new Response(
          JSON.stringify({
            accounts: [{ name: "accounts/987654", accountId: "987654", accountName: "Vixrex MCA" }],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ name: "ok" }), { status: 200 });
    }) as unknown as typeof fetch;

    const accountsRes = await listGoogleMerchantAccountsV1("ya29.mca");
    expect(accountsRes).toEqual({
      ok: true,
      accounts: [{ accountId: "987654", name: "accounts/987654", accountName: "Vixrex MCA" }],
    });

    urls.length = 0;
    const expectedEncoded = encodeMerchantProductIdBase64Url("tr~TR~VIXREX-AABBCCDD-p1");
    const res = await syncLocalProductToGoogleMerchantV1(
      {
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
      availability: "IN_STOCK",
      productResourceName: "accounts/987654/products/tr~TR~VIXREX-AABBCCDD-p1",
      encodedProductId: expectedEncoded,
    });
    expect(urls[0]).toContain("https://merchantapi.googleapis.com/accounts/v1/accounts");
    expect(urls[1]).toContain(
      "https://merchantapi.googleapis.com/products/v1/accounts/987654/productInputs:insert",
    );
    expect(urls[2]).toContain(
      `https://merchantapi.googleapis.com/inventories/v1/accounts/987654/products/${expectedEncoded}/localInventories:insert`,
    );
  });
});

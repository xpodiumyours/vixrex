import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MERCHANT_LFP_BASE_URL,
  buildLfpInventoryPayload,
  buildLfpStorePayload,
  getLfpMerchantStateV1,
  setLfpRetryDelaysForTests,
  upsertLfpInventoryV1,
  upsertLfpStoreV1,
} from "@/lib/googleMerchantLfp";

afterEach(() => {
  setLfpRetryDelaysForTests(250, 2000);
  vi.restoreAllMocks();
});

describe("Google Merchant API lfp/v1 (Local Feeds Partnership) resmi entegrasyonu", () => {
  it("fiziksel magaza verisini resmi lfpStores.insert yuku ve VIXREX-8HEX koduyla uretir", () => {
    const sonuc = buildLfpStorePayload({
      partnerAccountId: "12345678",
      targetAccountId: "87654321",
      storeId: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      storeSlug: "anadolu-butik",
      storeName: "Anadolu Butik",
      storeAddress: "Atatürk Mah. Alemdağ Cad. No:12, Ümraniye, İstanbul",
      phoneNumber: "0542 180 25 73",
      googlePlaceId: "ChIJ12345Umraniye",
    });

    expect(sonuc.ok).toBe(true);
    if (!sonuc.ok) return;
    expect(sonuc.data.storeCode).toBe("VIXREX-A1B2C3D4");
    expect(sonuc.data.body).toEqual({
      targetAccount: "87654321",
      storeCode: "VIXREX-A1B2C3D4",
      storeName: "Anadolu Butik",
      storeAddress: "Atatürk Mah. Alemdağ Cad. No:12, Ümraniye, İstanbul",
      websiteUri: "https://vixrex.com/v/anadolu-butik",
      phoneNumber: "+905421802573",
      placeId: "ChIJ12345Umraniye",
      matchingState: "STORE_MATCHING_STATE_MATCHED",
    });
  });

  it("magaza veya stok alaninda Kural 32 ticari sir (IBAN / VKN / alis fiyati) varsa reddeder (negatif)", () => {
    const gizliMagaza = buildLfpStorePayload({
      partnerAccountId: "12345678",
      targetAccountId: "87654321",
      storeId: "a1b2c3d4",
      storeSlug: "butik",
      storeName: "Toptancı VKN 0340472476",
      storeAddress: "TR330006100519786457841326",
    });
    expect(gizliMagaza).toEqual({ ok: false, reason: "KURAL32_SECRET_DETECTED" });

    const fiyatsizStok = buildLfpInventoryPayload({
      partnerAccountId: "12345678",
      targetAccountId: "87654321",
      storeCode: "VIXREX-A1B2C3D4",
      offerId: "urun-1",
      priceAmount: 0,
      availability: "in stock",
    });
    expect(fiyatsizStok).toEqual({ ok: false, reason: "INVALID_INPUT" });
  });

  it("lfpStores:insert, lfpInventories:insert ve lfpMerchantStates.get resmi uclari 429/503 retry ile calisir", async () => {
    setLfpRetryDelaysForTests(1, 5);
    const cagrilar: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
    let ilkDeneme = true;

    vi.spyOn(globalThis, "fetch").mockImplementation(
      (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = String(init?.method || "GET").toUpperCase();
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
        cagrilar.push({ url, method, body });

        if (ilkDeneme && url.endsWith("/lfpInventories:insert")) {
          ilkDeneme = false;
          return new Response("busy", { status: 503, headers: { "retry-after": "0" } });
        }
        if (url.includes("/lfpMerchantStates/")) {
          return new Response(
            JSON.stringify({
              name: "accounts/12345678/lfpMerchantStates/87654321",
              linkedGbps: 1,
              storeStates: [{ storeCode: "VIXREX-A1B2C3D4", matchingState: "STORE_MATCHING_STATE_MATCHED" }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ name: "ok" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }) as typeof fetch,
    );

    const storeOut = await upsertLfpStoreV1(
      {
        partnerAccountId: "12345678",
        targetAccountId: "87654321",
        storeId: "a1b2c3d400000000",
        storeSlug: "anadolu-butik",
        storeName: "Anadolu Butik",
        storeAddress: "Ümraniye, İstanbul",
      },
      { accessToken: "lfp-oauth-token" },
    );
    expect(storeOut.ok).toBe(true);

    const invOut = await upsertLfpInventoryV1(
      {
        partnerAccountId: "12345678",
        targetAccountId: "87654321",
        storeCode: "VIXREX-A1B2C3D4",
        offerId: "keten-gomlek-xl",
        priceAmount: 1250,
        availability: "in stock",
        quantity: 4,
        gtin: "8690000000018",
        collectionTime: "2026-12-24T12:00:00.000Z",
      },
      { accessToken: "lfp-oauth-token" },
    );
    expect(invOut.ok).toBe(true);

    const stateOut = await getLfpMerchantStateV1({
      partnerAccountId: "12345678",
      targetAccountId: "87654321",
      accessToken: "lfp-oauth-token",
    });
    expect(stateOut).toEqual({
      ok: true,
      status: 200,
      data: {
        name: "accounts/12345678/lfpMerchantStates/87654321",
        linkedGbps: 1,
        storeStates: [{ storeCode: "VIXREX-A1B2C3D4", matchingState: "STORE_MATCHING_STATE_MATCHED" }],
      },
    });

    expect(cagrilar.map((c) => `${c.method} ${c.url}`)).toEqual([
      `POST ${MERCHANT_LFP_BASE_URL}/accounts/12345678/lfpStores:insert`,
      `POST ${MERCHANT_LFP_BASE_URL}/accounts/12345678/lfpInventories:insert`,
      `POST ${MERCHANT_LFP_BASE_URL}/accounts/12345678/lfpInventories:insert`,
      `GET ${MERCHANT_LFP_BASE_URL}/accounts/12345678/lfpMerchantStates/87654321`,
    ]);
    expect(cagrilar[1]?.body).toMatchObject({
      regionCode: "TR",
      contentLanguage: "tr",
      feedLabel: "TR",
      pickupMethod: "reserve",
      pickupSla: "same day",
      price: { amountMicros: "1250000000", currencyCode: "TRY" },
    });
  });
});

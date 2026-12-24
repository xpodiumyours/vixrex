import { generateKeyPairSync } from "node:crypto";
import { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildMerchantApiV1Payloads,
  encodeMerchantProductIdBase64Url,
  extractMerchantProductModelCode,
  listGoogleMerchantAccountsV1,
  resetMerchantAuthCacheForTests,
  resolveCanonicalMerchantStoreCode,
  setMerchantRetryDelaysForTests,
  onboardAndSyncMerchantOnGoogleConnect,
  sanitizeMerchantAccountName,
  summarizeMerchantCatalogSync,
  syncLocalProductToGoogleMerchantV1,
  syncStorePublishedCatalogToMerchant,
} from "../src/lib/googleMerchantLocalInventory";
import { GOOGLE_ONE_CLICK_MERCHANT_SCOPES } from "../src/lib/googleBusinessProfileSync";
import { trFiyatSayiYaz } from "../src/components/owner/faturaTezgahYardimcilari";
import { PUT as faturaIslemPut } from "../src/app/api/fatura-islem/route";

describe("Resmi Google Merchant API v1 (MCA) yerel raf senkronu", () => {
  const realFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = realFetch;
    resetMerchantAuthCacheForTests();
    vi.restoreAllMocks();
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
    expect(buildMerchantApiV1Payloads({ ...base, imageUrls: [] })).toEqual({
      ok: false,
      reason: "PRODUCT_IMAGE_MISSING",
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

  it("429 ve 503 yanitlarinda sinirli geri cekilme uygular, ikiden fazla tekrar yapmaz", async () => {
    setMerchantRetryDelaysForTests(0);
    const durumlar = [429, 503, 200];
    let sira = 0;
    const fetchMock = vi.fn(async () => {
      const status = durumlar[Math.min(sira, durumlar.length - 1)]!;
      sira += 1;
      return new Response(JSON.stringify({ accounts: [] }), {
        status,
        headers: status === 429 ? { "retry-after": "0" } : {},
      });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    expect(await listGoogleMerchantAccountsV1("test-token")).toEqual({
      ok: true,
      accounts: [],
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    sira = 0;
    const tukenenFetch = vi.fn(async () =>
      new Response("busy", { status: 503, headers: { "retry-after": "0" } }),
    );
    globalThis.fetch = tukenenFetch as unknown as typeof fetch;
    expect(await listGoogleMerchantAccountsV1("test-token")).toEqual({
      ok: false,
      status: 503,
    });
    expect(tukenenFetch).toHaveBeenCalledTimes(3);
  });

  it("zaman asimi ve ag hatasinda sessizce yutmez, yapilandirilmis hata durumu doner", async () => {
    setMerchantRetryDelaysForTests(0);
    const hataMock = vi.spyOn(console, "error").mockImplementation(() => undefined);
    globalThis.fetch = vi.fn(async () => {
      throw new DOMException("zaman asimi", "TimeoutError");
    }) as unknown as typeof fetch;

    expect(await listGoogleMerchantAccountsV1("test-token")).toEqual({
      ok: false,
      status: 0,
    });
    expect(hataMock).toHaveBeenCalled();
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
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

    const accountsRes = await listGoogleMerchantAccountsV1("test-oauth-provider-token-stub");
    expect(accountsRes).toEqual({
      ok: true,
      accounts: [{ accountId: "987654", name: "accounts/987654", accountName: "Vixrex MCA" }],
    });

    urls.length = 0;
    const expectedEncoded = encodeMerchantProductIdBase64Url("tr~TR~VIXREX-AABBCCDD-p1");
    const res = await syncLocalProductToGoogleMerchantV1(
      {
        dataSourceName: "accounts/987654/dataSources/111",
        accessToken: "test-oauth-provider-token-stub",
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

  it("süresi bitmeyen Hizmet Anahtarı ile OAuth jetonu yeniler, tek-tık registerGcp + dataSource kurar ve olmayan sku sütununa dokunmadan gerçek model/barkod ile vitrin ürünlerini gönderir", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const saJson = JSON.stringify({
      client_email: "merchant-sync@gen-lang-client-0363485803.iam.gserviceaccount.com",
      private_key: pem,
      token_uri: "https://oauth2.googleapis.com/token",
    });

    expect(
      extractMerchantProductModelCode({
        barcode: "8690000000012",
        metadata: { model: "AP-9091" },
      }),
    ).toBe("AP-9091");

    const selectedColumns: string[] = [];
    const fakeAdmin = {
      from: (table: string) => ({
        select: (cols: string) => {
          selectedColumns.push(`${table}:${cols}`);
          const chain: Record<string, unknown> = {};
          chain.eq = () => chain;
          chain.maybeSingle = async () => ({
            data: {
              id: "aabbccdd-1111-4222-8333-444455556666",
              slug: "elif-market-test-3",
              is_published: true,
              is_demo: false,
              google_store_code: "VIXREX-AABBCCDD",
            },
            error: null,
          });
          chain.then = (onFulfilled: (v: unknown) => unknown) =>
            Promise.resolve({
              data: [
                {
                  id: "prod-1",
                  slug: "titiz-erzak-kabi",
                  name: "Titiz Papatya Erzak Kabı 1700 ml",
                  description: "Erzak kabı",
                  brand: "Titiz",
                  barcode: "8690000000012",
                  external_product_id: null,
                  metadata: { model: "AP-9091" },
                  fatura_kanit: null,
                  price_amount: 170,
                  price_text: "170 TL",
                  currency: "TRY",
                  image_urls: ["https://cdn.vixrex.com/elif/products/p1.webp"],
                  stock_quantity: 12,
                  stock_status: "Mevcut",
                },
              ],
              error: null,
            }).then(onFulfilled);
          return chain;
        },
      }),
    } as unknown as SupabaseClient;

    const calls: Array<{ url: string; body: string }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? init.body : "";
      calls.push({ url, body });
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({ access_token: "test-oauth-provider-token-stub", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (url.includes("/accounts/v1/accounts?")) {
        return new Response(
          JSON.stringify({ accounts: [{ name: "accounts/554433", accountId: "554433" }] }),
          { status: 200 },
        );
      }
      if (url.includes("developerRegistration:registerGcp")) {
        return new Response(JSON.stringify({ name: "accounts/554433/developerRegistration" }), {
          status: 200,
        });
      }
      if (url.includes("/datasources/v1/accounts/554433/dataSources?")) {
        return new Response(JSON.stringify({ dataSources: [] }), { status: 200 });
      }
      if (url.endsWith("/datasources/v1/accounts/554433/dataSources")) {
        return new Response(
          JSON.stringify({ name: "accounts/554433/dataSources/999" }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ name: "ok" }), { status: 200 });
    }) as unknown as typeof fetch;

    const outcome = await syncStorePublishedCatalogToMerchant(
      fakeAdmin,
      "aabbccdd-1111-4222-8333-444455556666",
      { GOOGLE_MERCHANT_SERVICE_ACCOUNT_JSON: saJson } as unknown as NodeJS.ProcessEnv,
    );

    expect(outcome).toEqual({ attempted: 1, synced: 1 });
    expect(selectedColumns.some((c) => c.startsWith("products:") && /\bsku\b/.test(c))).toBe(false);
    expect(calls.some((c) => c.url === "https://oauth2.googleapis.com/token")).toBe(true);
    expect(calls.some((c) => c.url.includes("developerRegistration:registerGcp"))).toBe(true);
    const productInsert = calls.find((c) => c.url.includes("productInputs:insert"));
    expect(productInsert).toBeDefined();
    expect(JSON.parse(productInsert!.body)).toMatchObject({
      productAttributes: {
        brand: "Titiz",
        gtins: ["8690000000012"],
        mpn: "AP-9091",
      },
    });
  });

  it("PUT /api/fatura-islem yenilenen sahip oturum çerezini tarayıcıya Set-Cookie olarak geri yazar", async () => {
    const faturaYetkiMod = await import("../src/lib/faturaYetki");
    const faturaIslemOkuMod = await import("../src/lib/faturaIslemOku");
    const supabaseAdminMod = await import("../src/lib/supabaseAdmin");

    vi.spyOn(faturaYetkiMod, "sahipYetkisi").mockResolvedValue({
      tamam: true,
      storeId: "store-elif-3",
      slug: "elif-market-test-3",
      yeniOturumCerez: "imzali.taze.cerez",
    });
    vi.spyOn(supabaseAdminMod, "getSupabaseAdmin").mockReturnValue({} as SupabaseClient);
    vi.spyOn(faturaIslemOkuMod, "sahipDurumlariniKaydet").mockResolvedValue({ durum: "tamam", kaydedilen: 1 });

    const res = await faturaIslemPut(
      new NextRequest("http://localhost/api/fatura-islem", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "elif-market-test-3",
          islemKimligi: "88888888-4444-4888-8888-111111111111",
          satirlar: [
            {
              satirSirasi: 0,
              sahipDurumu: {
                satisFiyati: "170",
                stok: "12",
                stokOnaylandi: true,
                kategoriId: "",
                onayli: true,
                esnafGorselleri: [],
              },
            },
          ],
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("vixrex_owner_session=imzali.taze.cerez");
  });
  it("tek tikla Google OAuth kapsamlarinda business.manage ve content birlikte yer alir ve TR fiyat ondaligi tutarlidir", () => {
    expect(GOOGLE_ONE_CLICK_MERCHANT_SCOPES).toContain("https://www.googleapis.com/auth/business.manage");
    expect(GOOGLE_ONE_CLICK_MERCHANT_SCOPES).toContain("https://www.googleapis.com/auth/content");
    expect(sanitizeMerchantAccountName("  Mercan <Ticaret>  ", "mercan-ticaret")).toBe("Mercan Ticaret");
    expect(sanitizeMerchantAccountName("Mercan VKN 1234567890", "mercan-ticaret")).toBe("mercan ticaret");
    expect(trFiyatSayiYaz(149.9)).toBe("149,90");
  });

  it("esnaf Google ile baglandiginda kendi Merchant hesabini veya MCA alt hesabini kurup free-listings, GBP, omnichannel TR ve urun senkronunu tamamlar", async () => {
    const calls: Array<{ url: string; method: string; body: string }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      const body = typeof init?.body === "string" ? init.body : "";
      calls.push({ url, method, body });

      if (url.includes("/accounts/v1/accounts?pageSize=20")) {
        return new Response(
          JSON.stringify({
            accounts: [{ name: "accounts/778899", accountId: "778899", accountName: "Mercan Magaza" }],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/accounts/v1/accounts/778899/programs") && method === "GET") {
        return new Response(
          JSON.stringify({
            programs: [{ name: "accounts/778899/programs/free-listings", state: "ELIGIBLE" }],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/accounts/v1/accounts/778899/programs/free-listings:enable") && method === "POST") {
        return new Response(
          JSON.stringify({ name: "accounts/778899/programs/free-listings", state: "ENABLED" }),
          { status: 200 },
        );
      }
      if (url.endsWith("/accounts/v1/accounts/778899/gbpAccounts") && method === "GET") {
        return new Response(JSON.stringify({ gbpAccounts: [] }), { status: 200 });
      }
      if (url.endsWith("/accounts/v1/accounts/778899/gbpAccounts:linkGbpAccount") && method === "POST") {
        return new Response(JSON.stringify({ gbpAccount: "accounts/778899/gbpAccounts/1" }), { status: 200 });
      }
      if (url.includes("/accounts/v1/accounts/778899/omnichannelSettings") && method === "GET") {
        return new Response(JSON.stringify({ omnichannelSettings: [] }), { status: 200 });
      }
      if (url.endsWith("/accounts/v1/accounts/778899/omnichannelSettings") && method === "POST") {
        return new Response(JSON.stringify({ name: "accounts/778899/omnichannelSettings/TR", regionCode: "TR" }), { status: 200 });
      }
      if (url.includes("/datasources/v1/accounts/778899/dataSources") && method === "GET") {
        return new Response(JSON.stringify({ dataSources: [] }), { status: 200 });
      }
      if (url.endsWith("/datasources/v1/accounts/778899/dataSources") && method === "POST") {
        return new Response(JSON.stringify({ name: "accounts/778899/dataSources/321" }), { status: 200 });
      }
      return new Response(JSON.stringify({ name: "ok" }), { status: 200 });
    }) as unknown as typeof fetch;

    const result = await onboardAndSyncMerchantOnGoogleConnect({
      store: {
        id: "aabbccdd-1111-4222-8333-444455556666",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        is_published: true,
        is_demo: false,
      },
      providerToken: "test-oauth-provider-token-stub",
      userEmail: "esnaf@example.com",
      products: [
        {
          id: "prod-1",
          slug: "keten-gomlek",
          name: "Keten Gömlek",
          brand: "Mercan",
          barcode: "8690000000005",
          price_amount: 750,
          currency: "TRY",
          image_urls: ["https://cdn.vixrex.com/mercan/products/p1.webp"],
          stock_quantity: 5,
        },
      ],
      env: {} as NodeJS.ProcessEnv,
    });

    expect(result).toEqual({
      ok: true,
      mode: "user_oauth",
      merchantAccountId: "778899",
      dataSourceName: "accounts/778899/dataSources/321",
      enabledPrograms: ["free-listings"],
      gbpLinked: true,
      omnichannelConfigured: true,
      attempted: 1,
      synced: 1,
    });

    const omniPost = calls.find((c) => c.url.endsWith("/omnichannelSettings") && c.method === "POST");
    expect(JSON.parse(omniPost!.body)).toEqual({
      regionCode: "TR",
      lsfType: "GHLSF",
      inStock: {},
    });

    const dsPost = calls.find((c) => c.url.endsWith("/dataSources") && c.method === "POST");
    expect(JSON.parse(dsPost!.body)).toMatchObject({
      primaryProductDataSource: {
        contentLanguage: "tr",
        feedLabel: "TR",
        countries: ["TR"],
        destinations: [
          { destination: "FREE_LISTINGS", state: "ENABLED" },
          { destination: "FREE_LOCAL_LISTINGS", state: "ENABLED" },
        ],
      },
    });
  });

  it("esnafin kendi Merchant hesabi yoksa platform MCA altinda createAndConfigure ile alt hesap acar", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const saJson = JSON.stringify({
      client_email: "merchant-sync@vixrex.iam.gserviceaccount.com",
      private_key: pem,
      token_uri: "https://oauth2.googleapis.com/token",
    });

    const calls: Array<{ url: string; method: string; body: string }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      const body = typeof init?.body === "string" ? init.body : "";
      calls.push({ url, method, body });

      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(JSON.stringify({ access_token: "test-oauth-provider-token-stub", expires_in: 3600 }), { status: 200 });
      }
      if (url.includes("/accounts/v1/accounts?pageSize=20")) {
        return new Response(JSON.stringify({ accounts: [] }), { status: 200 });
      }
      if (url.includes("/accounts/v1/accounts/100200:listSubaccounts")) {
        return new Response(JSON.stringify({ accounts: [] }), { status: 200 });
      }
      if (url.endsWith("/accounts/v1/accounts:createAndConfigure") && method === "POST") {
        return new Response(
          JSON.stringify({
            name: "accounts/300400",
            accountId: "300400",
            accountName: "Mercan Ticaret [VIXREX-AABBCCDD]",
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/datasources/v1/accounts/300400/dataSources") && method === "POST") {
        return new Response(JSON.stringify({ name: "accounts/300400/dataSources/888" }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    }) as unknown as typeof fetch;

    const kaydedilenHesaplar: Array<Record<string, unknown>> = [];
    const sahteAdmin = {
      from: (tablo: string) => ({
        update: (veri: Record<string, unknown>) => ({
          eq: async (alan: string, deger: string) => {
            kaydedilenHesaplar.push({ tablo, veri, alan, deger });
            return { error: null };
          },
        }),
      }),
    };

    const result = await onboardAndSyncMerchantOnGoogleConnect({
      admin: sahteAdmin as never,
      store: {
        id: "aabbccdd-1111-4222-8333-444455556666",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        is_published: false,
        is_demo: false,
      },
      providerToken: "test-oauth-provider-token-stub",
      userEmail: "esnaf@example.com",
      env: {
        GOOGLE_MERCHANT_SERVICE_ACCOUNT_JSON: saJson,
        GOOGLE_MERCHANT_MCA_ID: "100200",
      } as unknown as NodeJS.ProcessEnv,
    });

    expect(result.ok).toBe(true);
    expect(result.mode).toBe("mca_subaccount");
    expect(result.merchantAccountId).toBe("300400");
    expect(kaydedilenHesaplar).toEqual([
      {
        tablo: "stores",
        veri: { google_merchant_account_id: "300400" },
        alan: "id",
        deger: "aabbccdd-1111-4222-8333-444455556666",
      },
    ]);
    const createCall = calls.find((c) => c.url.endsWith("/accounts:createAndConfigure"));
    expect(createCall).toBeDefined();
    expect(JSON.parse(createCall!.body)).toMatchObject({
      account: {
        adultContent: false,
        timeZone: { id: "Europe/Istanbul" },
        languageCode: "tr",
      },
      service: [
        {
          provider: "providers/100200",
          accountAggregation: {},
          externalAccountId: "VIXREX-AABBCCDD",
        },
      ],
      user: [
        {
          userId: "esnaf@example.com",
          user: { accessRights: ["ADMIN"] },
          verificationMailSettings: { verificationMailMode: "SUPPRESS_VERIFICATION_MAIL" },
        },
      ],
    });
  });

  it("summarizeMerchantCatalogSync incelemede_bekliyor, kismi_hata, hata ve gonderilecek_urun_yok durumlarini ayirir", () => {
    expect(summarizeMerchantCatalogSync({ attempted: 0, synced: 0 })).toEqual({
      attempted: 0,
      synced: 0,
      failed: 0,
      status: "gonderilecek_urun_yok",
    });
    expect(summarizeMerchantCatalogSync({ attempted: 4, synced: 4 })).toEqual({
      attempted: 4,
      synced: 4,
      failed: 0,
      status: "incelemede_bekliyor",
    });
    expect(summarizeMerchantCatalogSync({ attempted: 4, synced: 2 })).toEqual({
      attempted: 4,
      synced: 2,
      failed: 2,
      status: "kismi_hata",
    });
    expect(summarizeMerchantCatalogSync({ attempted: 4, synced: 0 })).toEqual({
      attempted: 4,
      synced: 0,
      failed: 4,
      status: "hata",
    });
  });
});

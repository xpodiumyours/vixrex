import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: mocks.from,
  }),
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => unknown) => loader,
}));

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.com",
}));

import { GET } from "@/app/api/google-merchant/[tur]/route";
import { buildMerchantOfferId } from "@/lib/googleMerchantFeed";

type QueryResult = {
  data: unknown[];
  error: null;
};

type QueryBuilder = {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  not: ReturnType<typeof vi.fn>;
  in: ReturnType<typeof vi.fn>;
  then: PromiseLike<QueryResult>["then"];
};

function createQueryBuilder(data: unknown[]): QueryBuilder {
  const result: QueryResult = { data, error: null };
  const builder = {} as QueryBuilder;
  builder.select = vi.fn(() => builder);
  builder.eq = vi.fn(() => builder);
  builder.not = vi.fn(() => builder);
  builder.in = vi.fn(() => builder);
  builder.then = (onFulfilled, onRejected) =>
    Promise.resolve(result).then(onFulfilled, onRejected);
  return builder;
}

describe("GET /api/google-merchant/[tur]", () => {
  const originalToken = process.env.GOOGLE_MERCHANT_FEED_TOKEN;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_MERCHANT_FEED_TOKEN = "gizli-merchant-anahtari-2026";
  });

  afterEach(() => {
    if (originalToken === undefined) {
      delete process.env.GOOGLE_MERCHANT_FEED_TOKEN;
    } else {
      process.env.GOOGLE_MERCHANT_FEED_TOKEN = originalToken;
    }
  });

  it("gizli anahtar eksik, hatalı veya tür geçersizse doğru HTTP durum koduyla reddeder", async () => {
    const unauthorizedReq = new NextRequest(
      "https://vixrex.com/api/google-merchant/ana-urunler?token=yanlis",
    );
    const res401 = await GET(unauthorizedReq, {
      params: Promise.resolve({ tur: "ana-urunler" }),
    });
    expect(res401.status).toBe(401);

    const unknownTypeReq = new NextRequest(
      "https://vixrex.com/api/google-merchant/bilinmeyen?token=gizli-merchant-anahtari-2026",
    );
    const res404 = await GET(unknownTypeReq, {
      params: Promise.resolve({ tur: "bilinmeyen" }),
    });
    expect(res404.status).toBe(404);

    delete process.env.GOOGLE_MERCHANT_FEED_TOKEN;
    const unconfiguredReq = new NextRequest(
      "https://vixrex.com/api/google-merchant/ana-urunler",
    );
    const res503 = await GET(unconfiguredReq, {
      params: Promise.resolve({ tur: "ana-urunler" }),
    });
    expect(res503.status).toBe(503);
  });

  it("demo/test vitrinleri, hizmet kayıtlarını ve görsel izni bekleyen fatura ürünlerini süzer; onaylı ürünleri ve varyantları eşleştirir", async () => {
    const stores = [
      {
        id: "11111111-2222-3333-4444-555555555555",
        slug: "kadikoy-kirtasiye",
        name: "Kadıköy Kırtasiye",
        is_published: true,
        is_demo: false,
        business_verified_at: "2026-12-07T04:00:00.000Z",
        google_store_code: "VIXREX-111111112222",
      },
      {
        id: "22222222-2222-3333-4444-555555555555",
        slug: "deneme-magaza",
        name: "Deneme Mağaza",
        is_published: true,
        is_demo: false,
        business_verified_at: "2026-12-07T04:00:00.000Z",
        google_store_code: "VIXREX-DENEME",
      },
      {
        id: "33333333-2222-3333-4444-555555555555",
        slug: "kiralik-butik",
        name: "Kiralık Butik",
        is_published: true,
        is_demo: true,
        business_verified_at: null,
        google_store_code: "VIXREX-DEMO",
      },
    ];

    const products = [
      {
        id: "prod-onayli-1",
        store_id: "11111111-2222-3333-4444-555555555555",
        slug: "faber-castell-kalem",
        name: "Faber-Castell Kurşun Kalem",
        description: "12'li kutu kurşun kalem",
        price_amount: 149.9,
        old_price_amount: 180,
        currency: "TRY",
        stock_quantity: 14,
        stock_status: "stokta",
        brand: "Faber-Castell",
        barcode: "8690826012343",
        image_urls: ["https://cdn.vixrex.com/products/kalem.webp"],
        metadata: {},
        variants: [],
        source_type: "invoice",
        fatura_kanit: {
          gorselKaynaklari: [
            { hakKayitDurumu: "verified_supplier_permission" },
          ],
        },
        is_active: true,
        is_visible: true,
      },
      {
        id: "prod-el-isi-4",
        store_id: "11111111-2222-3333-4444-555555555555",
        slug: "deri-kalemlik",
        name: "El Yapımı Deri Kalemlik",
        description: "Hakiki deri kalemlik",
        price_amount: 320,
        currency: "TRY",
        stock_quantity: 0,
        brand: null,
        barcode: null,
        image_urls: ["https://cdn.vixrex.com/products/kalemlik.webp"],
        metadata: {},
        variants: [
          {
            id: "kahve-m",
            options: { color: "Kahverengi", size: "M" },
            priceAmount: 320,
            stockQuantity: 4,
          },
          {
            id: "siyah-l",
            options: { color: "Siyah", size: "L" },
            priceAmount: 350,
            stockQuantity: 0,
          },
        ],
        source_type: "manual",
        is_active: true,
        is_visible: true,
      },
      {
        id: "prod-hizmet-5",
        store_id: "11111111-2222-3333-4444-555555555555",
        slug: "ciltleme-hizmeti",
        name: "Tez Ciltleme Hizmeti",
        price_amount: 200,
        currency: "TRY",
        image_urls: ["https://cdn.vixrex.com/products/cilt.webp"],
        metadata: { itemKind: "service" },
        source_type: "manual",
        is_active: true,
        is_visible: true,
      },
      {
        id: "prod-izinsiz-2",
        store_id: "11111111-2222-3333-4444-555555555555",
        slug: "izinsiz-defter",
        name: "İzinsiz Tedarikçi Defteri",
        price_amount: 85,
        currency: "TRY",
        stock_quantity: 5,
        image_urls: ["https://cdn.vixrex.com/products/defter.webp"],
        source_type: "invoice",
        fatura_kanit: {
          gorselKaynaklari: [{ hakKayitDurumu: "unknown" }],
        },
        is_active: true,
        is_visible: true,
      },
      {
        id: "prod-deneme-3",
        store_id: "22222222-2222-3333-4444-555555555555",
        slug: "test-urun",
        name: "Normal Ürün Adı",
        price_amount: 100,
        currency: "TRY",
        stock_quantity: 3,
        image_urls: ["https://cdn.vixrex.com/products/ornek.webp"],
        source_type: "manual",
        is_active: true,
        is_visible: true,
      },
    ];

    mocks.from.mockImplementation((table: string) => {
      if (table === "stores") return createQueryBuilder(stores);
      if (table === "products") return createQueryBuilder(products);
      return createQueryBuilder([]);
    });

    const primaryReq = new NextRequest(
      "https://vixrex.com/api/google-merchant/ana-urunler",
      {
        headers: {
          Authorization: "Bearer gizli-merchant-anahtari-2026",
        },
      },
    );
    const primaryRes = await GET(primaryReq, {
      params: Promise.resolve({ tur: "ana-urunler" }),
    });
    expect(primaryRes.status).toBe(200);
    const primaryXml = await primaryRes.text();

    expect(primaryXml).toContain("<g:id>prod-onayli-1</g:id>");
    expect(primaryXml).toContain(
      "<g:external_seller_id>11111111-2222-3333-4444-555555555555</g:external_seller_id>",
    );
    expect(primaryXml).toContain(
      "<g:link>https://vixrex.com/v/kadikoy-kirtasiye/urun/faber-castell-kalem</g:link>",
    );
    expect(primaryXml).toContain("<g:price>180.00 TRY</g:price>");
    expect(primaryXml).toContain("<g:sale_price>149.90 TRY</g:sale_price>");
    expect(primaryXml).toContain("<g:condition>new</g:condition>");
    expect(primaryXml).toContain("<g:gtin>8690826012343</g:gtin>");

    expect(primaryXml).toContain("<g:id>prod-el-isi-4_kahve-m</g:id>");
    expect(primaryXml).toContain("<g:item_group_id>prod-el-isi-4</g:item_group_id>");
    expect(primaryXml).toContain("<g:color>Kahverengi</g:color>");
    expect(primaryXml).toContain("<g:size>M</g:size>");
    expect(primaryXml).toContain("<g:identifier_exists>no</g:identifier_exists>");

    expect(primaryXml).not.toContain("prod-hizmet-5");
    expect(primaryXml).not.toContain("prod-izinsiz-2");
    expect(primaryXml).not.toContain("prod-deneme-3");

    const localReq = new NextRequest(
      "https://vixrex.com/api/google-merchant/yerel-envanter?token=gizli-merchant-anahtari-2026",
    );
    const localRes = await GET(localReq, {
      params: Promise.resolve({ tur: "yerel-envanter" }),
    });
    expect(localRes.status).toBe(200);
    const localXml = await localRes.text();

    expect(localXml).toContain("<g:store_code>VIXREX-111111112222</g:store_code>");
    expect(localXml).toContain("<g:id>prod-onayli-1</g:id>");
    expect(localXml).toContain("<g:id>prod-el-isi-4_siyah-l</g:id>");
    expect(localXml).toContain("<g:availability>out_of_stock</g:availability>");
    expect(localXml).toContain("<g:quantity>0</g:quantity>");
    expect(localXml).not.toContain("prod-izinsiz-2");
    expect(localXml).not.toContain("prod-hizmet-5");
  });

  it("uzun varyant kimliklerini Google 50 karakter sınırının altında ve kararlı üretir", () => {
    const id = buildMerchantOfferId(
      "550e8400-e29b-41d4-a716-446655440000",
      "cok-uzun-varyant-anahtari-lacivert-xxl-2026",
    );
    expect(id.length).toBeLessThanOrEqual(50);
    expect(id).toBe(
      buildMerchantOfferId(
        "550e8400-e29b-41d4-a716-446655440000",
        "cok-uzun-varyant-anahtari-lacivert-xxl-2026",
      ),
    );
  });

  it("google_store_code migrasyonu ve doğrulama servisi yetki kilitlerini korur", () => {
    const migrationSql = readFileSync(
      resolve(
        __dirname,
        "../../../supabase/migrations/20261207073500_add_google_store_code.sql",
      ),
      "utf8",
    );
    expect(migrationSql).toMatch(
      /revoke select \("google_store_code"\), insert \("google_store_code"\), update \("google_store_code"\)\s+on table public\.stores from anon, authenticated;/,
    );
    expect(migrationSql).toContain("protect_store_business_verification");
    expect(migrationSql).toContain("stores_google_store_code_unique");

    const edgeFn = readFileSync(
      resolve(
        __dirname,
        "../../../supabase/functions/verify-business-ownership/index.ts",
      ),
      "utf8",
    );
    expect(edgeFn).toContain("https://vixrex.com");
    expect(edgeFn).toContain("readMask: 'name,storeCode,phoneNumbers'");
    expect(edgeFn).toContain("updateMask: 'storeCode'");
    expect(edgeFn).toContain("google_store_code: storeCode");
  });
});

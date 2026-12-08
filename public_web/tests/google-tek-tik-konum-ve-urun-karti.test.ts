import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  adminFrom: vi.fn(),
  adminRpc: vi.fn(),
  cookieGet: vi.fn(),
  verifyOwnerSession: vi.fn(),
  ownerSessionStillActive: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    auth: {
      getUser: mocks.getUser,
    },
  })),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: vi.fn(() => ({
    from: mocks.adminFrom,
    rpc: mocks.adminRpc,
  })),
}));

vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: mocks.verifyOwnerSession,
}));

vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: mocks.ownerSessionStillActive,
}));

vi.mock("next/cache", () => ({
  revalidateTag: mocks.revalidateTag,
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: mocks.cookieGet })),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/v/mercan-ticaret",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
      className: String(props.className ?? ""),
    }),
}));

import ProductCatalog from "@/app/v/[slug]/ProductCatalog";
import { OwnerProductManager } from "@/components/owner/OwnerProductManager";
import { blogSlugUret } from "@/lib/blogSlug";
import { slugifyTR } from "@/lib/products";
import { slugUret } from "@/lib/taslakSlugYenile";
import { buildProductCardFacts } from "@/lib/productCardPresentation";
import { buildPhysicalProductStructuredData } from "@/lib/productStructuredData";
import type { RichProductItem } from "@/lib/richProductItem";
import { POST as gbpSyncPost } from "@/app/api/account/google-business-sync/route";

const SAMPLE_PRODUCT: RichProductItem = {
  id: "prod-101",
  slug: "pamuklu-havlu",
  name: "Pamuklu El Havlusu",
  description: "Yüksek emici pamuklu havlu",
  price: "189 TL",
  priceAmount: 189,
  currency: "TRY",
  stockStatus: "Mevcut",
  stockQuantity: 15,
  category: "Ev Tekstili",
  categoryId: "cat-ev",
  brand: "Özdilek",
  barcode: "8690000000005",
  imageUrls: ["https://cdn.example/havlu.webp"],
  metadata: {
    schemaVersion: 2,
    itemKind: "physical",
    templateKey: "generic",
    attributes: [{ key: "color", label: "Renk", value: "Ekru" }],
  },
};

function createStoreTablesMock(options: {
  storeRow: Record<string, unknown> | null;
  draftRow?: Record<string, unknown> | null;
  updateError?: { code?: string; message: string } | null;
}) {
  const storeUpdates: Array<Record<string, unknown>> = [];
  const draftUpdates: Array<Record<string, unknown>> = [];

  mocks.adminFrom.mockImplementation((table: string) => {
    if (table === "stores") {
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: options.storeRow,
              error: null,
            })),
          })),
        })),
        update: vi.fn((payload: Record<string, unknown>) => {
          storeUpdates.push(payload);
          return {
            eq: vi.fn(async () => ({
              error: options.updateError ?? null,
            })),
          };
        }),
      };
    }

    if (table === "store_working_drafts") {
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: options.draftRow ?? null,
              error: null,
            })),
          })),
        })),
        update: vi.fn((payload: Record<string, unknown>) => {
          draftUpdates.push(payload);
          return {
            eq: vi.fn(async () => ({ error: null })),
          };
        }),
      };
    }

    return {};
  });

  return { storeUpdates, draftUpdates };
}

describe("Google tek tık konum ve ürün kartı tam adres paketi", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-test";
    mocks.cookieGet.mockReturnValue(undefined);
    mocks.verifyOwnerSession.mockReturnValue(null);
    mocks.ownerSessionStillActive.mockResolvedValue(false);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("ürün kartında il/ilçe yanında tam açık adresi ve Rafta Hazır rozetini render eder", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "mercan-ticaret",
        storeName: "Mercan Ticaret",
        storeLocationText: "Mercan Mah. Kürkçühan Sok. No: 18",
        storeDistrictName: "Fatih",
        storeProvinceName: "İstanbul",
        storeMapsUrl: "https://maps.google.com/?cid=123456",
        trackingEnabled: false,
        categoryMap: [{ id: "cat-ev", name: "Ev Tekstili" }],
        products: [SAMPLE_PRODUCT],
      }),
    );

    expect(html).toContain(
      "Mercan Mah. Kürkçühan Sok. No: 18, Fatih, İstanbul · Rafta Hazır",
    );
    expect(html).toContain('href="https://maps.google.com/?cid=123456"');
  });

  it("negatif: konumsuz mağazada dükkân açık adresi çağrısı yalnız sahip düzenleme modunda görünür, müşteride gizlidir ve JSON-LD sızmaz", () => {
    const ownerHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "mercan-ticaret",
        storeName: "Mercan Ticaret",
        trackingEnabled: false,
        isOwner: true,
        isOwnerMode: true,
        categoryMap: [{ id: "cat-ev", name: "Ev Tekstili" }],
        products: [SAMPLE_PRODUCT],
      }),
    );

    expect(ownerHtml).toContain('data-vixrex-sahip-serit="true"');
    expect(ownerHtml).toContain("Dükkân açık adresini ekle →");
    expect(ownerHtml).not.toContain("availableAtOrFrom");
    expect(ownerHtml).not.toContain("application/ld+json");

    const visitorHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "mercan-ticaret",
        storeName: "Mercan Ticaret",
        trackingEnabled: true,
        isOwner: false,
        isOwnerMode: false,
        categoryMap: [{ id: "cat-ev", name: "Ev Tekstili" }],
        products: [SAMPLE_PRODUCT],
      }),
    );

    expect(visitorHtml).not.toContain("Dükkân açık adresini ekle");
    expect(visitorHtml).not.toContain("data-vixrex-sahip-serit");
    expect(visitorHtml).not.toContain("availableAtOrFrom");
    expect(visitorHtml).not.toContain("application/ld+json");
  });

  it("negatif (Kural 32): VKN, IBAN ve Alış fiyatı konum rozetine ve availableAtOrFrom çıktısına sızmaz", () => {
    const vknLocation = buildProductCardFacts({
      metadata: SAMPLE_PRODUCT.metadata,
      storeLocation: {
        address: "VKN 1234567890 Merkez Sokak",
        district_name: "IBAN TR330006100519786457841326",
        province_name: "Alış fiyatı 99 TL",
        mapsUrl: "https://www.google.com/maps/search/?api=1&query=IBAN%20TR330006",
      },
    });
    expect(vknLocation.location).toBeNull();

    const ibanAddress = buildProductCardFacts({
      metadata: SAMPLE_PRODUCT.metadata,
      storeLocation: {
        address: "IBAN TR330006100519786457841326 No: 5",
        district_name: "Fatih",
        province_name: "İstanbul",
      },
    });
    expect(ibanAddress.location?.acikAdresMetni).toBe("Fatih, İstanbul");
    expect(ibanAddress.location?.rozetMetni).toBe("Fatih, İstanbul · Rafta Hazır");
    expect(ibanAddress.location?.rozetMetni).not.toContain("IBAN");

    const jsonLd = buildPhysicalProductStructuredData({
      product: SAMPLE_PRODUCT,
      productUrl: "https://vixrex.com/v/mercan-ticaret/urun/pamuklu-havlu",
      storeName: "Mercan Ticaret",
      description: "Yüksek emici pamuklu havlu",
      images: ["https://cdn.example/havlu.webp"],
      storeLocation: {
        url: "https://vixrex.com/v/mercan-ticaret",
        address: "VKN 1234567890 Alış fiyatı 42 TL",
        locality: "IBAN TR330006100519786457841326",
        region: "İstanbul",
        branchCode: "VIXREX-12345678",
        mapsUrl: "https://www.google.com/maps/search/?api=1&query=VKN%201234567890",
      },
    });

    const serialized = JSON.stringify(jsonLd);
    expect(serialized).not.toContain("VKN");
    expect(serialized).not.toContain("1234567890");
    expect(serialized).not.toContain("IBAN");
    expect(serialized).not.toContain("TR330006100519786457841326");
    expect(serialized).not.toContain("Alış fiyatı");
    expect(serialized).toContain("İstanbul");
  });

  it("buildPhysicalProductStructuredData tekil Product ve varyantlı ProductGroup için offers.availableAtOrFrom üretir", () => {
    const storeLocation = {
      url: "https://vixrex.com/v/mercan-ticaret",
      address: "Mercan Mah. Kürkçühan Sok. No: 18",
      locality: "Fatih",
      region: "İstanbul",
      latitude: 41.0123,
      longitude: 28.9678,
      branchCode: "VIXREX-AABBCCDD",
      mapsUrl: "https://maps.google.com/?cid=98765",
    };

    const single = buildPhysicalProductStructuredData({
      product: SAMPLE_PRODUCT,
      productUrl: "https://vixrex.com/v/mercan-ticaret/urun/pamuklu-havlu",
      storeName: "Mercan Ticaret",
      description: "Pamuklu havlu",
      images: ["https://cdn.example/havlu.webp"],
      storeLocation,
    }) as { offers?: Record<string, unknown> };

    expect(single.offers?.availableAtOrFrom).toEqual({
      "@type": "Store",
      "@id": "https://vixrex.com/v/mercan-ticaret#store",
      name: "Mercan Ticaret",
      branchCode: "VIXREX-AABBCCDD",
      url: "https://vixrex.com/v/mercan-ticaret",
      hasMap: "https://maps.google.com/?cid=98765",
      address: {
        "@type": "PostalAddress",
        streetAddress: "Mercan Mah. Kürkçühan Sok. No: 18",
        addressLocality: "Fatih",
        addressRegion: "İstanbul",
        addressCountry: "TR",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: 41.0123,
        longitude: 28.9678,
      },
    });

    const grouped = buildPhysicalProductStructuredData({
      product: {
        ...SAMPLE_PRODUCT,
        variants: [
          { id: "v1", options: { color: "Beyaz" }, priceAmount: 189, stockQuantity: 5 },
          { id: "v2", options: { color: "Mavi" }, priceAmount: 199, stockQuantity: 2 },
        ],
      },
      productUrl: "https://vixrex.com/v/mercan-ticaret/urun/pamuklu-havlu",
      storeName: "Mercan Ticaret",
      description: "Pamuklu havlu",
      images: ["https://cdn.example/havlu.webp"],
      storeLocation,
    }) as { hasVariant?: Array<{ offers?: Record<string, unknown> }> };

    expect(grouped.hasVariant).toHaveLength(2);
    for (const variantNode of grouped.hasVariant ?? []) {
      expect(variantNode.offers?.availableAtOrFrom).toMatchObject({
        "@type": "Store",
        name: "Mercan Ticaret",
        branchCode: "VIXREX-AABBCCDD",
        hasMap: "https://maps.google.com/?cid=98765",
        address: {
          "@type": "PostalAddress",
          streetAddress: "Mercan Mah. Kürkçühan Sok. No: 18",
          addressLocality: "Fatih",
          addressRegion: "İstanbul",
          addressCountry: "TR",
        },
      });
    }
  });

  it("POST /api/account/google-business-sync tek lokasyonda stores ve store_working_drafts üzerine açık adres, koordinat, google_business_link ve branchCode yazar", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    mocks.adminRpc.mockResolvedValue({
      data: [{ allowed: true, retry_after_seconds: 0 }],
      error: null,
    });

    const storeId = "aabbccdd-1111-2222-3333-444455556666";
    const { storeUpdates, draftUpdates } = createStoreTablesMock({
      storeRow: {
        id: storeId,
        slug: "mercan-ticaret",
        name: "Yeni Vitrin",
        user_id: "user-1",
        is_demo: false,
        phone: "+905551112233",
        whatsapp: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
      draftRow: {
        draft_data: {
          slug: "mercan-ticaret",
          name: "Yeni Vitrin",
        },
      },
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      if (url.includes("mybusinessaccountmanagement.googleapis.com/v1/accounts")) {
        return new Response(
          JSON.stringify({ accounts: [{ name: "accounts/12345" }] }),
          { status: 200 },
        );
      }
      if (url.includes("/locations?")) {
        return new Response(
          JSON.stringify({
            locations: [
              {
                name: "locations/998877",
                title: "Mercan Toptan Tekstil",
                storeCode: "",
                storefrontAddress: {
                  addressLines: ["Mercan Mah. Kürkçühan Sok. No: 18"],
                  locality: "Fatih",
                  administrativeArea: "İstanbul",
                },
                latlng: { latitude: 41.01234, longitude: 28.96789 },
                phoneNumbers: { primaryPhone: "0555 111 22 33" },
                metadata: { mapsUri: "https://maps.google.com/?cid=555666" },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("updateMask=storeCode")) {
        return new Response(JSON.stringify({ storeCode: "VIXREX-AABBCCDD" }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const req = new NextRequest("http://localhost/api/account/google-business-sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer user-jwt-1",
      },
      body: JSON.stringify({
        slug: "mercan-ticaret",
        providerToken: "ya29.provider-token",
      }),
    });

    const res = await gbpSyncPost(req);
    const body = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(200);
    expect(body).toEqual({
      tamam: true,
      branchCode: "VIXREX-AABBCCDD",
      address: "Mercan Mah. Kürkçühan Sok. No: 18, Fatih, İstanbul",
      provinceName: "İstanbul",
      districtName: "Fatih",
      googleBusinessLink: "https://maps.google.com/?cid=555666",
      storeName: "Mercan Toptan Tekstil",
    });

    expect(storeUpdates).toHaveLength(1);
    expect(storeUpdates[0]).toMatchObject({
      business_verification_method: "google_business_profile",
      google_business_location_name: "locations/998877",
      address: "Mercan Mah. Kürkçühan Sok. No: 18, Fatih, İstanbul",
      province_name: "İstanbul",
      district_name: "Fatih",
      latitude: 41.01234,
      longitude: 28.96789,
      google_business_link: "https://maps.google.com/?cid=555666",
      name: "Mercan Toptan Tekstil",
    });

    expect(draftUpdates).toHaveLength(1);
    expect(draftUpdates[0]).toEqual({
      draft_data: {
        slug: "mercan-ticaret",
        name: "Mercan Toptan Tekstil",
        address: "Mercan Mah. Kürkçühan Sok. No: 18, Fatih, İstanbul",
        province_name: "İstanbul",
        district_name: "Fatih",
        latitude: 41.01234,
        longitude: 28.96789,
        google_business_link: "https://maps.google.com/?cid=555666",
      },
    });
    expect(mocks.revalidateTag).toHaveBeenCalledWith("store-mercan-ticaret", "max");
    expect(mocks.revalidateTag).toHaveBeenCalledWith("products-mercan-ticaret", "max");
  });

  it("negatif: Google API 403/429, TimeoutError, 0 lokasyon veya hız sınırı dolduğunda 500 patlatmadan güvenli yedek: gps döner", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    createStoreTablesMock({
      storeRow: {
        id: "aabbccdd-1111-2222-3333-444455556666",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        user_id: "user-1",
        is_demo: false,
        phone: null,
        whatsapp: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });

    mocks.adminRpc.mockResolvedValueOnce({
      data: [{ allowed: true, retry_after_seconds: 0 }],
      error: null,
    });
    globalThis.fetch = vi.fn(async () => new Response("Forbidden", { status: 403 })) as unknown as typeof fetch;

    const res403 = await gbpSyncPost(
      new NextRequest("http://localhost/api/account/google-business-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer user-jwt-1",
        },
        body: JSON.stringify({ slug: "mercan-ticaret", providerToken: "ya29.tok" }),
      }),
    );
    expect(res403.status).toBe(200);
    expect(await res403.json()).toEqual({
      tamam: false,
      sebep: "GBP_UNAVAILABLE",
      status: 403,
      yedek: "gps",
    });

    mocks.adminRpc.mockResolvedValueOnce({
      data: [{ allowed: true, retry_after_seconds: 0 }],
      error: null,
    });
    globalThis.fetch = vi.fn(async () => new Response("Too Many Requests", { status: 429 })) as unknown as typeof fetch;

    const res429 = await gbpSyncPost(
      new NextRequest("http://localhost/api/account/google-business-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer user-jwt-1",
        },
        body: JSON.stringify({ slug: "mercan-ticaret", providerToken: "ya29.tok" }),
      }),
    );
    expect(res429.status).toBe(200);
    expect(await res429.json()).toEqual({
      tamam: false,
      sebep: "GBP_UNAVAILABLE",
      status: 429,
      yedek: "gps",
    });

    mocks.adminRpc.mockResolvedValueOnce({
      data: [{ allowed: true, retry_after_seconds: 0 }],
      error: null,
    });
    globalThis.fetch = vi.fn(async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    }) as unknown as typeof fetch;

    const resTimeout = await gbpSyncPost(
      new NextRequest("http://localhost/api/account/google-business-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer user-jwt-1",
        },
        body: JSON.stringify({ slug: "mercan-ticaret", providerToken: "ya29.tok" }),
      }),
    );
    expect(resTimeout.status).toBe(200);
    expect(await resTimeout.json()).toEqual({
      tamam: false,
      sebep: "GBP_UNAVAILABLE",
      status: 0,
      yedek: "gps",
    });

    mocks.adminRpc.mockResolvedValueOnce({
      data: [{ allowed: true, retry_after_seconds: 0 }],
      error: null,
    });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("mybusinessaccountmanagement.googleapis.com/v1/accounts")) {
        return new Response(JSON.stringify({ accounts: [{ name: "accounts/1" }] }), { status: 200 });
      }
      return new Response(JSON.stringify({ locations: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    const resZero = await gbpSyncPost(
      new NextRequest("http://localhost/api/account/google-business-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer user-jwt-1",
        },
        body: JSON.stringify({ slug: "mercan-ticaret", providerToken: "ya29.tok" }),
      }),
    );
    expect(resZero.status).toBe(200);
    expect(await resZero.json()).toEqual({
      tamam: false,
      sebep: "NO_LOCATION",
      yedek: "gps",
    });

    mocks.adminRpc.mockResolvedValueOnce({
      data: false,
      error: null,
    });

    const resRateLimit = await gbpSyncPost(
      new NextRequest("http://localhost/api/account/google-business-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer user-jwt-1",
        },
        body: JSON.stringify({ slug: "mercan-ticaret", providerToken: "ya29.tok" }),
      }),
    );
    expect(resRateLimit.status).toBe(429);
    expect(await resRateLimit.json()).toEqual({
      tamam: false,
      sebep: "RATE_LIMITED",
      yedek: "gps",
    });
  });

  it("negatif güvenlik: başka kullanıcının vitrini (geçerli çerez olsa bile), is_demo: true, anonim kullanıcı ve eksik Bearer token reddedilir", async () => {
    const resNoBearer = await gbpSyncPost(
      new NextRequest("http://localhost/api/account/google-business-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "mercan-ticaret", providerToken: "ya29.tok" }),
      }),
    );
    expect(resNoBearer.status).toBe(401);

    mocks.getUser.mockResolvedValueOnce({
      data: { user: { id: "anon-1", is_anonymous: true } },
      error: null,
    });
    const resAnon = await gbpSyncPost(
      new NextRequest("http://localhost/api/account/google-business-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer anon-jwt",
        },
        body: JSON.stringify({ slug: "mercan-ticaret", providerToken: "ya29.tok" }),
      }),
    );
    expect(resAnon.status).toBe(401);

    const storeId = "aabbccdd-1111-2222-3333-444455556666";
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "saldirgan-user", is_anonymous: false } },
      error: null,
    });
    mocks.cookieGet.mockReturnValue({ value: "signed-cookie" });
    mocks.verifyOwnerSession.mockReturnValue({
      slug: "mercan-ticaret",
      storeId,
      sessionToken: "tok-123",
    });
    mocks.ownerSessionStillActive.mockResolvedValue(true);

    createStoreTablesMock({
      storeRow: {
        id: storeId,
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        user_id: "baska-kullanici",
        is_demo: false,
        phone: null,
        whatsapp: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });

    const resOtherOwner = await gbpSyncPost(
      new NextRequest("http://localhost/api/account/google-business-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer attacker-jwt",
        },
        body: JSON.stringify({ slug: "mercan-ticaret", providerToken: "ya29.tok" }),
      }),
    );
    expect(resOtherOwner.status).toBe(403);
    expect(mocks.ownerSessionStillActive).not.toHaveBeenCalled();

    createStoreTablesMock({
      storeRow: {
        id: storeId,
        slug: "mercan-ticaret",
        name: "Demo Vitrin",
        user_id: "saldirgan-user",
        is_demo: true,
        phone: null,
        whatsapp: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });
    const resDemo = await gbpSyncPost(
      new NextRequest("http://localhost/api/account/google-business-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer user-jwt",
        },
        body: JSON.stringify({ slug: "mercan-ticaret", providerToken: "ya29.tok" }),
      }),
    );
    expect(resDemo.status).toBe(403);
  });

  it("Türkçe ve ASCII il-ilçe yazımlarında çift ekleme yapmaz (productCardPresentation ve GBP sync)", async () => {
    const kart = buildProductCardFacts({
      stockStatus: "Mevcut",
      stockQuantity: 4,
      storeLocation: {
        address: "Mercan Mah. No: 18, Fatih/Istanbul",
        district_name: "Fatih",
        province_name: "İstanbul",
      },
    });
    expect(kart.location?.acikAdresMetni).toBe("Mercan Mah. No: 18, Fatih/Istanbul");
    expect(kart.location?.rozetMetni).toBe("Mercan Mah. No: 18, Fatih/Istanbul · Rafta Hazır");

    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    mocks.adminRpc.mockResolvedValue({
      data: [{ allowed: true, retry_after_seconds: 0 }],
      error: null,
    });
    createStoreTablesMock({
      storeRow: {
        id: "aabbccdd-1111-2222-3333-444455556666",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        user_id: "user-1",
        is_demo: false,
        phone: null,
        whatsapp: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("mybusinessaccountmanagement.googleapis.com/v1/accounts")) {
        return new Response(
          JSON.stringify({ accounts: [{ name: "accounts/12345" }] }),
          { status: 200 },
        );
      }
      if (url.includes("/locations?")) {
        return new Response(
          JSON.stringify({
            locations: [
              {
                name: "locations/777",
                title: "Mercan Ticaret",
                storeCode: "M-01",
                storefrontAddress: {
                  addressLines: ["Mercan Mah. No: 18"],
                  locality: "Fatih",
                  administrativeArea: "Istanbul",
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;

    const res = await gbpSyncPost(
      new NextRequest("http://localhost/api/account/google-business-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer user-jwt",
        },
        body: JSON.stringify({ slug: "mercan-ticaret", providerToken: "ya29.tok" }),
      }),
    );
    const body = (await res.json()) as Record<string, unknown>;
    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      tamam: true,
      provinceName: "İstanbul",
      districtName: "Fatih",
      address: "Mercan Mah. No: 18, Fatih, İstanbul",
    });
  });

  it("OwnerProductManager fiziksel ürün kartlarında adres varken açık adres + Rafta Hazır, adres yokken Dükkân açık adresini ekle bağlantısı basar", () => {
    const ownerProduct = {
      id: "op-1",
      slug: "pamuklu-havlu",
      name: "Pamuklu El Havlusu",
      description: "Yüksek emici pamuklu havlu",
      price_text: "189 TL",
      price_amount: 189,
      currency: "TRY",
      image_urls: ["https://cdn.example/havlu.webp"],
      category_id: "cat-1",
      stock_status: "Mevcut",
      stock_quantity: 5,
      is_visible: true,
      source_type: "manual",
      product_categories: { name: "Ev Tekstili", product_template_key: "generic" },
    };

    const withLocationHtml = renderToStaticMarkup(
      createElement(OwnerProductManager, {
        storeSlug: "mercan-ticaret",
        storeName: "Mercan Ticaret",
        storeAddress: "Mercan Mah. Kürkçühan Sok. No: 18",
        storeDistrictName: "Fatih",
        storeProvinceName: "İstanbul",
        products: [ownerProduct],
        categories: [{ id: "cat-1", name: "Ev Tekstili", product_template_key: "generic" }],
        onRefresh: async () => {},
      }),
    );

    expect(withLocationHtml).toContain(
      "Mercan Mah. Kürkçühan Sok. No: 18, Fatih, İstanbul · Rafta Hazır",
    );
    expect(withLocationHtml).not.toContain("Dükkân açık adresini ekle");

    const withoutLocationHtml = renderToStaticMarkup(
      createElement(OwnerProductManager, {
        storeSlug: "mercan-ticaret",
        storeName: "Mercan Ticaret",
        storeAddress: null,
        storeDistrictName: null,
        storeProvinceName: null,
        products: [ownerProduct],
        categories: [{ id: "cat-1", name: "Ev Tekstili", product_template_key: "generic" }],
        onRefresh: async () => {},
      }),
    );

    expect(withoutLocationHtml).toContain("Dükkân açık adresini ekle →");
    expect(withoutLocationHtml).toContain('href="/v/mercan-ticaret?editor=1"');
  });

  it("Türkçe büyük İ/I harfleri ve birleşen nokta slugifyTR, slugUret ve blogSlugUret içinde tireye dönüşmez", () => {
    expect(slugifyTR("İlmek Tuhafiye & El Örgü Yünleri")).toBe(
      "ilmek-tuhafiye-el-orgu-yunleri",
    );
    expect(slugifyTR("Çarşı İç Giyim & Ev Tekstili")).toBe(
      "carsi-ic-giyim-ev-tekstili",
    );
    expect(slugifyTR("Işık Örgü Şal")).toBe("isik-orgu-sal");
    expect(slugifyTR("i\u0307ç giyim")).toBe("ic-giyim");

    expect(blogSlugUret("Çarşı/İstanbul İç Giyim")).toBe(
      "carsi-istanbul-ic-giyim",
    );
    const emptySlug = blogSlugUret("!!!");
    expect(emptySlug.startsWith("vitrin-")).toBe(true);
    expect(blogSlugUret("İlmek Tuhafiye & El Örgü Yünleri")).toBe(
      "ilmek-tuhafiye-el-orgu-yunleri",
    );
    expect(blogSlugUret("i\u0307ç giyim")).toBe("ic-giyim");

    const ilmekSlug = slugUret("İlmek Tuhafiye & El Örgü Yünleri");
    expect(ilmekSlug.startsWith("ilmek-tuhafiye-el-orgu-yunleri-")).toBe(true);
    expect(ilmekSlug).not.toContain("i-lmek");

    const carsiSlug = slugUret("Çarşı İç Giyim & Ev Tekstili");
    expect(carsiSlug.startsWith("carsi-ic-giyim-ev-tekstili-")).toBe(true);
    expect(carsiSlug).not.toContain("i-c");

    expect(slugUret("Işık Örgü Şal").startsWith("isik-orgu-sal-")).toBe(true);
    expect(slugUret("i\u0307ç giyim").startsWith("ic-giyim-")).toBe(true);
  });
});

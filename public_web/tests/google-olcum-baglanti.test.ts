import { NextRequest } from "next/server";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  adminFrom: vi.fn(),
  fetchMerchantProductPerformanceReport: vi.fn(),
  merchantReportsYapilandirmasiDurumu: vi.fn(),
  querySearchConsoleAnalytics: vi.fn(),
  searchConsoleYapilandirmasiVarMi: vi.fn(),
  fetchGbpPerformanceMetrics: vi.fn(),
  supabaseFrom: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { getUser: mocks.getUser },
    rpc: mocks.rpc,
  }),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({ from: mocks.adminFrom }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { getSession: vi.fn(async () => ({ data: { session: null } })) },
    from: mocks.supabaseFrom,
  },
}));

vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
  revalidateTag: vi.fn(),
}));

vi.mock("@/lib/merchantReportsPriz", () => ({
  fetchMerchantProductPerformanceReport: mocks.fetchMerchantProductPerformanceReport,
  merchantReportsYapilandirmasiDurumu: mocks.merchantReportsYapilandirmasiDurumu,
}));

vi.mock("@/lib/searchConsolePriz", () => ({
  querySearchConsoleAnalytics: mocks.querySearchConsoleAnalytics,
  searchConsoleYapilandirmasiVarMi: mocks.searchConsoleYapilandirmasiVarMi,
}));

vi.mock("@/lib/googleBusinessProfileSync", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/googleBusinessProfileSync")>();
  return {
    ...gercek,
    fetchGbpPerformanceMetrics: mocks.fetchGbpPerformanceMetrics,
  };
});

import { GET as googleOlcumGet } from "@/app/api/owner-dashboard/google-olcum/route";
import { GoogleOlcumKarti } from "@/app/v/[slug]/components/GoogleOlcumKarti";
import { buildStoreDataBundleFromRow, type PublicStoreRow } from "@/lib/vitrinStorefrontBundle";

function magazaHazirla() {
  mocks.adminFrom.mockImplementation((tablo: string) => {
    if (tablo === "stores") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: "aabbccdd-1111-4222-8333-444455556666",
                user_id: "user-1",
                google_business_location_name: null,
                google_store_code: "VIXREX-AABBCCDD",
              },
              error: null,
            }),
          }),
        }),
      };
    }
    throw new Error(`beklenmeyen tablo: ${tablo}`);
  });
}

describe("google-olcum rotası Merchant Reports ve Search Console bağlantısı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
    vi.stubEnv("GOOGLE_SEARCH_CONSOLE_SITE_URL", "https://vixrex.com");
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    mocks.rpc.mockResolvedValue({ data: { has_store: true, slug: "mercan-ticaret" }, error: null });
    magazaHazirla();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("hiçbir Google ölçüm kaynağı yapılandırılmamışsa 204 döner", async () => {
    mocks.merchantReportsYapilandirmasiDurumu.mockReturnValue("kapali");
    mocks.searchConsoleYapilandirmasiVarMi.mockReturnValue(false);

    const res = await googleOlcumGet(
      new NextRequest("http://localhost/api/owner-dashboard/google-olcum?gun=7", {
        headers: { authorization: "Bearer user-jwt" },
      }),
    );

    expect(res.status).toBe(204);
    expect(mocks.fetchMerchantProductPerformanceReport).not.toHaveBeenCalled();
    expect(mocks.querySearchConsoleAnalytics).not.toHaveBeenCalled();
  });

  it("Merchant Reports ve Search Console verilerini yalnız ilgili mağazaya göre süzüp salt okunur döndürür", async () => {
    mocks.merchantReportsYapilandirmasiDurumu.mockReturnValue("hazir");
    mocks.searchConsoleYapilandirmasiVarMi.mockReturnValue(true);
    mocks.fetchMerchantProductPerformanceReport.mockResolvedValue({
      ok: true,
      durum: "hazir",
      results: [
        { segments: { offerId: "VIXREX-AABBCCDD-prod-1" }, metrics: { clicks: 12, impressions: 140 } },
        { segments: { offerId: "VIXREX-99999999-baska-magaza" }, metrics: { clicks: 999, impressions: 9999 } },
      ],
    });
    mocks.querySearchConsoleAnalytics.mockResolvedValue({
      ok: true,
      durum: "hazir",
      veri: {
        rows: [
          { keys: ["https://vixrex.com/v/mercan-ticaret"], clicks: 18, impressions: 320 },
          { keys: ["https://vixrex.com/v/mercan-ticaret/urun/keten-gomlek"], clicks: 7, impressions: 80 },
          { keys: ["https://vixrex.com/v/baska-vitrin"], clicks: 500, impressions: 5000 },
        ],
      },
    });

    const res = await googleOlcumGet(
      new NextRequest("http://localhost/api/owner-dashboard/google-olcum?gun=7", {
        headers: { authorization: "Bearer user-jwt" },
      }),
    );

    expect(res.status).toBe(200);
    const govde = (await res.json()) as {
      merchantRaporu?: { tiklama: number; gosterim: number; durum: string };
      aramaKonsolu?: { tiklama: number; gosterim: number; durum: string };
    };
    expect(govde.merchantRaporu).toEqual({ tiklama: 12, gosterim: 140, durum: "hazir" });
    expect(govde.aramaKonsolu).toEqual({ tiklama: 25, gosterim: 400, durum: "hazir" });
  });

  it("GoogleOlcumKarti ilk renderda istek atmaz ve sahte 0 yazmaz", () => {
    const html = renderToStaticMarkup(createElement(GoogleOlcumKarti));
    expect(html).toContain("Google Ölçümlerini Göster");
    expect(html).not.toContain(">0<");
  });
});

describe("süresi dolmuş esnafta 10 ürün vitrin görünürlük koruması", () => {
  it("pasif_kartvizit mağaza kamusal vitrininde en fazla 10 ürün görünür kalır, aktif tanisma mağazasında 150 ürün sözleşmesine kadar görünür", async () => {
    const urunler = Array.from({ length: 18 }, (_, i) => ({
      id: `p-${i + 1}`,
      name: `Ürün ${i + 1}`,
      slug: `urun-${i + 1}`,
      description: "Açıklama",
      price_text: "100 TL",
      price_amount: 100,
      currency: "TRY",
      stock_status: "stokta",
      stock_quantity: 5,
      image_urls: [`https://cdn.vixrex.com/p-${i + 1}.webp`],
      is_visible: true,
      is_active: true,
      source_type: "invoice",
    }));

    mocks.supabaseFrom.mockImplementation((tablo: string) => {
      const z: Record<string, unknown> = {
        select: () => z,
        eq: () => z,
        order: () => z,
        limit: () => Promise.resolve({ data: [], error: null }),
        then: (ok: (v: unknown) => unknown) =>
          Promise.resolve({
            data: tablo === "products" ? urunler : [],
            error: null,
          }).then(ok),
      };
      return z;
    });

    const temelStore: PublicStoreRow = {
      id: "store-1",
      slug: "esnaf-vitrin",
      name: "Esnaf Vitrin",
      business_type: null,
      description: null,
      corporate_bio: null,
      whatsapp: null,
      phone: null,
      email: null,
      hero_badge: null,
      instagram: null,
      address: null,
      status: null,
      marketplace_links: null,
      gallery_items: null,
      faq_items: null,
      about_kicker: null,
      about_title: null,
      about_image_url: null,
      about_values: null,
      shelf_image_url: null,
      logo_url: null,
      working_hours: null,
      is_published: true,
      is_demo: false,
      kategori: "Giyim",
      latitude: null,
      longitude: null,
      google_business_link: null,
      product_storage_version: 2,
      province_name: null,
      district_name: null,
      neighborhood_name: null,
      section_visibility: null,
      created_at: new Date(Date.now() - 30 * 86_400_000).toISOString(),
      trial_started_at: new Date(Date.now() - 30 * 86_400_000).toISOString(),
      premium_expires_at: null,
    };

    const pasifSonuc = await buildStoreDataBundleFromRow(temelStore);
    expect(pasifSonuc.visibleProducts).toHaveLength(10);

    const tanismaSonuc = await buildStoreDataBundleFromRow({
      ...temelStore,
      created_at: new Date().toISOString(),
      trial_started_at: new Date().toISOString(),
    });
    expect(tanismaSonuc.visibleProducts).toHaveLength(18);
  });
});

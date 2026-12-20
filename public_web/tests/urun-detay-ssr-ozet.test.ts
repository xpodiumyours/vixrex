import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  from: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { from: m.from },
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => unknown) => loader,
}));

vi.mock("next/navigation", () => ({
  notFound: m.notFound,
}));

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.test",
  buildSiteUrl: (path = "/") => new URL(path, "https://vixrex.test/").toString(),
}));

vi.mock("@/components/ProductDetailExperience", () => ({
  default: () => null,
}));

vi.mock("@/components/VitrinCartDock", () => ({
  default: () => null,
}));

import ProductDetailPage from "@/app/v/[slug]/urun/[productSlug]/page";

const STORE = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "ornek-magaza",
  name: "Örnek Mağaza",
  description: "Mağaza açıklaması",
  corporate_bio: null,
  whatsapp: "905551112233",
  phone: null,
  email: null,
  instagram: null,
  address: "Moda Mah. No:1",
  district_name: "Kadıköy",
  neighborhood_name: "Caferağa",
  province_name: "İstanbul",
  latitude: null,
  longitude: null,
  google_business_link: null,
  logo_url: null,
  shelf_image_url: null,
  working_hours: "09:00 - 20:00",
  is_published: true,
  is_demo: false,
  product_storage_version: 2,
};

const PRODUCT = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Keten Ceket 05551112233 gizli@ornek.com",
  slug: "keten-ceket",
  description: "Yazlık keten ceket",
  price_text: null,
  price_amount: 950,
  old_price_amount: null,
  badge_tag: null,
  fulfillment_region: null,
  currency: "TRY",
  stock_status: "Mevcut",
  stock_quantity: 5,
  brand: "VixMarka",
  barcode: null,
  metadata: {},
  variants: null,
  seo_title: null,
  seo_description: null,
  image_urls: ["https://cdn.vixrex.test/keten.jpg"],
  category_id: null,
  is_visible: true,
  is_active: true,
  source_type: "manual",
  created_at: "2026-11-01T10:00:00.000Z",
  updated_at: "2026-11-02T10:00:00.000Z",
};

function tabloMocku(tablo: string) {
  const builder: Record<string, unknown> = {};
  builder.select = () => builder;
  builder.eq = () => builder;
  builder.single = async () =>
    tablo === "stores" ? { data: STORE, error: null } : { data: null, error: null };
  builder.maybeSingle = async () =>
    tablo === "products" ? { data: PRODUCT, error: null } : { data: null, error: null };
  builder.then = (ok: (v: unknown) => unknown, hata?: (e: unknown) => unknown) =>
    Promise.resolve({ data: [], error: null }).then(ok, hata);
  return builder;
}

describe("ürün detayı JavaScript çalıştıramayan botlar için SSR metin özeti", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.from.mockImplementation((tablo: string) => tabloMocku(tablo));
  });

  it("ürün adı, marka, fiyat, stok, mağaza, konum, çalışma saatleri ve ayırtma bilgisini düz HTML olarak basar", async () => {
    const html = renderToStaticMarkup(
      await ProductDetailPage({
        params: Promise.resolve({
          slug: "ornek-magaza",
          productSlug: "keten-ceket",
        }),
      }),
    );

    const eslesme = html.match(
      /<section class="sr-only" aria-label="Ürün bilgi özeti">[\s\S]*?<\/section>/,
    );
    expect(eslesme).not.toBeNull();
    const ozet = eslesme?.[0] ?? "";

    expect(ozet).toContain("<h2>Keten Ceket</h2>");
    expect(ozet).toContain("Marka: VixMarka");
    expect(ozet).toContain("Fiyat: 950 TRY");
    expect(ozet).toContain("Stok durumu: Stokta");
    expect(ozet).toContain("Mağaza: Örnek Mağaza");
    expect(ozet).toContain("Konum: Caferağa, Kadıköy, İstanbul");
    expect(ozet).toContain("Çalışma saatleri: Mo 09:00-20:00");
    expect(ozet).toContain("rafta ayırtma yapılabilir");
    expect(ozet).not.toContain("2 saat ayırtma");
  });

  it("özet metninde telefon ve e-posta gibi kişisel verileri sızdırmaz", async () => {
    const html = renderToStaticMarkup(
      await ProductDetailPage({
        params: Promise.resolve({
          slug: "ornek-magaza",
          productSlug: "keten-ceket",
        }),
      }),
    );

    const eslesme = html.match(
      /<section class="sr-only" aria-label="Ürün bilgi özeti">[\s\S]*?<\/section>/,
    );
    const ozet = eslesme?.[0] ?? "";
    expect(ozet).not.toContain("05551112233");
    expect(ozet).not.toContain("gizli@ornek.com");
  });

  it("stokta olmayan üründe ayırtmanın yapılamadığını açıkça yazar", async () => {
    m.from.mockImplementation((tablo: string) => {
      if (tablo !== "products") return tabloMocku(tablo);
      const builder = tabloMocku(tablo);
      builder.maybeSingle = async () => ({
        data: { ...PRODUCT, stock_quantity: 0, stock_status: "Tükendi" },
        error: null,
      });
      return builder;
    });

    const html = renderToStaticMarkup(
      await ProductDetailPage({
        params: Promise.resolve({
          slug: "ornek-magaza",
          productSlug: "keten-ceket",
        }),
      }),
    );

    const ozet = html.match(
      /<section class="sr-only" aria-label="Ürün bilgi özeti">[\s\S]*?<\/section>/,
    )?.[0] ?? "";
    expect(ozet).toContain("Stok durumu: Stokta yok");
    expect(ozet).toContain("rafta ayırtma yapılamaz");
  });
});

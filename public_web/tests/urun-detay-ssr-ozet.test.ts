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

async function ozetHtmlCikar(): Promise<string> {
  const html = renderToStaticMarkup(
    await ProductDetailPage({
      params: Promise.resolve({
        slug: "ornek-magaza",
        productSlug: "keten-ceket",
      }),
    }),
  );
  const eslesme = html.match(
    /<section aria-label="Mağaza raf ve teslim özeti"[\s\S]*?<\/section>/,
  );
  expect(eslesme).not.toBeNull();
  return eslesme?.[0] ?? "";
}

describe("ürün detayı görünür mağaza raf ve teslim özeti", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.from.mockImplementation((tablo: string) => tabloMocku(tablo));
  });

  it("ürün adı, marka, raf fiyatı, stok, açık adres, konum, Türkçe çalışma saatleri ve 2 saat ayırtma bilgisini görünür HTML olarak basar", async () => {
    const ozet = await ozetHtmlCikar();

    expect(ozet).not.toContain("sr-only");
    expect(ozet).toContain("Mağaza Raf ve Teslim Özeti");
    expect(ozet).toContain(">Keten Ceket</h2>");
    expect(ozet).toContain("Marka: VixMarka");
    expect(ozet).toContain("950,00 ₺");
    expect(ozet).toContain("Rafta mevcut");
    expect(ozet).toContain("Örnek Mağaza");
    expect(ozet).toContain("Moda Mah. No:1");
    expect(ozet).toContain("Caferağa, Kadıköy, İstanbul");
    expect(ozet).toContain("Pzt 09:00–20:00");
    expect(ozet).toContain("Google Haritalar");
    expect(ozet).toContain("2 saat boyunca rafta ayırtılabilir");
    expect(ozet).not.toContain("Mo 09:00-20:00");
  });

  it("özet metninde telefon ve e-posta gibi kişisel verileri sızdırmaz", async () => {
    const ozet = await ozetHtmlCikar();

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

    const ozet = await ozetHtmlCikar();
    expect(ozet).toContain("Stokta yok");
    expect(ozet).toContain("rafta ayırtma yapılamaz");
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const aramaParametreleri = vi.hoisted(() => ({ deger: new URLSearchParams() }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => aramaParametreleri.deger,
  usePathname: () => "/v/ornek-magaza",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
      className: String(props.className ?? ""),
    }),
}));

import VitrinProfileView, {
  type VitrinProfileViewProps,
} from "../src/app/v/[slug]/VitrinProfileView";
import ProductCatalog from "../src/app/v/[slug]/ProductCatalog";
import type { MarkaRafiOgesi } from "../src/lib/otomatikYerelSeo";

const adidas: MarkaRafiOgesi = {
  marka: "Adidas",
  markaSlug: "adidas",
  urunSayisi: 2,
  ornekUrunSlug: "adidas-ayakkabi",
  ornekUrunAdi: "Adidas Ayakkabı",
};

const mavi: MarkaRafiOgesi = {
  marka: "Mavi",
  markaSlug: "mavi",
  urunSayisi: 1,
  ornekUrunSlug: "mavi-gomlek",
  ornekUrunAdi: "Mavi Gömlek",
};

const temelVitrin: VitrinProfileViewProps = {
  storeName: "Örnek Mağaza",
  storeSlug: "ornek-magaza",
  kategori: "Giyim",
  businessType: null,
  status: "Açık",
  logoUrl: null,
  heroImage: "",
  description: "Kısa tanıtım",
  corporateBio: null,
  address: null,
  workingHoursToday: null,
  workingHoursWeek: [],
  googleBusinessLink: null,
  publicUrl: "https://example.com/v/ornek-magaza",
  whatsappUrl: null,
  instagramUrl: null,
  mapsUrl: null,
  mapsEmbedUrl: null,
  isBookingEnabled: false,
  profile: {
    id: "giyim",
    label: "Giyim",
    family: "product",
    sectionTitle: "Ürünler",
    ctaLabel: "Ürün Sor",
    primaryActions: [],
  },
  collections: [],
  productCount: 3,
  sectionVisibility: null,
  provinceName: "İstanbul",
  districtName: "Kadıköy",
  neighborhoodName: null,
  galleryItems: [],
  marketplaceLinks: [],
  articles: [],
  catalog: createElement("div", null, "URUN-KATALOG-ISARETI"),
};

function vitrinCiz(ekstra: Partial<VitrinProfileViewProps> = {}) {
  return renderToStaticMarkup(
    createElement(VitrinProfileView, { ...temelVitrin, ...ekstra }),
  );
}

function urun(id: string, ad: string, kategori: string, marka?: string) {
  return {
    id,
    slug: id,
    name: ad,
    brand: marka,
    priceAmount: 100,
    imageUrls: [`https://cdn.example/${id}.jpg`],
    category: kategori,
    metadata: { itemKind: "physical" as const, templateKey: "generic" as const },
  };
}

beforeEach(() => {
  aramaParametreleri.deger = new URLSearchParams();
});

describe("vitrin kategoriler nihai tasarım", () => {
  it("kategoriler bölümü hiç çizilmez", () => {
    const html = vitrinCiz();

    expect(html).not.toContain('id="kategoriler"');
    expect(html).not.toContain("Tümünü gör");
  });

  it("tek markalı mağazada ürünlerin üstünde marka filtresi çizilmez, ürünlerin altında yerel SEO bağlantısı korunur", () => {
    const html = vitrinCiz({ markaRafi: [adidas] });

    expect(html).not.toContain("Marka filtresi");
    expect(html).toContain('href="/kesfet/yerel/kadikoy/adidas"');
    expect(html.indexOf("URUN-KATALOG-ISARETI")).toBeLessThan(
      html.indexOf("/kesfet/yerel/kadikoy/adidas"),
    );
  });

  it("iki markalı mağazada üstte kompakt marka çipleri, ürün kataloğunun altında iki markanın yerel SEO bağlantısı çizilir", () => {
    const html = vitrinCiz({ markaRafi: [adidas, mavi] });

    expect(html).toContain("Marka filtresi");
    expect(html.indexOf("Marka filtresi")).toBeLessThan(
      html.indexOf("URUN-KATALOG-ISARETI"),
    );
    expect(html).toContain('href="/kesfet/yerel/kadikoy/adidas"');
    expect(html).toContain('href="/kesfet/yerel/kadikoy/mavi"');
    const katalogSirasi = html.indexOf("URUN-KATALOG-ISARETI");
    expect(katalogSirasi).toBeLessThan(html.indexOf("/kesfet/yerel/kadikoy/adidas"));
    expect(katalogSirasi).toBeLessThan(html.indexOf("/kesfet/yerel/kadikoy/mavi"));
  });

  it("hizmet mağazasında marka filtresi ve yerel marka rehberi çizilmez", () => {
    const html = vitrinCiz({ isServiceStore: true, markaRafi: [adidas, mavi] });

    expect(html).not.toContain("Marka filtresi");
    expect(html).not.toContain("/kesfet/yerel/");
  });

  it("kategori çiplerinde Tümü ve her kategori için gerçek ürün sayısı görünür", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        trackingEnabled: false,
        categoryMap: [
          { id: "cat-giyim", name: "Giyim" },
          { id: "cat-elektronik", name: "Elektronik" },
        ],
        products: [
          urun("g-1", "Gömlek", "Giyim"),
          urun("g-2", "Pantolon", "Giyim"),
          urun("e-1", "Kulaklık", "Elektronik"),
        ],
      }),
    );

    expect(html).toMatch(/Tümü\s*(?:<!-- -->)?<span[^>]*>3<\/span>/);
    expect(html).toMatch(/Giyim\s*(?:<!-- -->)?<span[^>]*>2<\/span>/);
    expect(html).toMatch(/Elektronik\s*(?:<!-- -->)?<span[^>]*>1<\/span>/);
  });

  it("aktif marka filtresinde Tümü sayısı markaya uyan ürün toplamını gösterir", () => {
    aramaParametreleri.deger = new URLSearchParams("marka=adidas");
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        trackingEnabled: false,
        categoryMap: [
          { id: "cat-giyim", name: "Giyim" },
          { id: "cat-elektronik", name: "Elektronik" },
        ],
        products: [
          urun("g-1", "Gömlek", "Giyim", "Adidas"),
          urun("g-2", "Pantolon", "Giyim", "Adidas"),
          urun("e-1", "Kulaklık", "Elektronik", "Mavi"),
        ],
      }),
    );

    expect(html).toMatch(/Tümü\s*(?:<!-- -->)?<span[^>]*>2<\/span>/);
  });

  it("tek kategori varsa çip şeridi çizilmez", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        trackingEnabled: false,
        categoryMap: [{ id: "cat-giyim", name: "Giyim" }],
        products: [urun("g-1", "Gömlek", "Giyim")],
      }),
    );

    expect(html).not.toContain("Tümü");
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/v/aymira-tuhafiye",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
    }),
}));

import ProductCatalog from "@/app/v/[slug]/ProductCatalog";
import { vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { buildVitrinRenderModel } from "@/lib/vitrinStorefrontBundle";
import type { RichProductItem } from "@/lib/richProductItem";

const ALIZE: RichProductItem = {
  id: "p-alize",
  slug: "alize-baby-yun",
  name: "Alize Baby Yün",
  brand: "Alize",
  imageUrls: ["https://cdn.example/alize-baby-yun.webp"],
  isVisible: true,
  source: "invoice",
  price: "120 TL",
  stockStatus: "Mevcut",
  metadata: { itemKind: "physical", templateKey: "generic" },
};

const OPAL: RichProductItem = {
  id: "p-opal",
  slug: "opal-sal",
  name: "Opal Şal",
  brand: "Opal",
  imageUrls: [],
  isVisible: false,
  source: "invoice",
  price: "90 TL",
  stockStatus: "Mevcut",
  metadata: { itemKind: "physical", templateKey: "generic" },
};

const TUNC: RichProductItem = {
  id: "p-tunc",
  slug: "tunc-bere",
  name: "Tunç Bere",
  brand: "Tunç",
  imageUrls: [],
  isVisible: false,
  source: "invoice",
  price: "80 TL",
  stockStatus: "Mevcut",
  metadata: { itemKind: "physical", templateKey: "generic" },
};

const URUNLER = [ALIZE, OPAL, TUNC];

const URETICI_KATALOG_ACIKLAMASI =
  "Bu ürünlerin üretici firmasına ait güncel dijital ürün kataloğu (resmî site haritası) bulunamadığı ve telif güvenliği gereği pazaryerlerinden izinsiz görsel çekilmediği için otomatik fotoğraf eklenmedi. Telefonunuzdan fotoğraf ekleyerek yayına alabilirsiniz.";

function markaRafiHtml(): string {
  return renderToStaticMarkup(
    createElement(ProductCatalog, {
      storeSlug: "aymira-tuhafiye",
      storeName: "Aymira Tuhafiye",
      trackingEnabled: false,
      isOwner: true,
      categoryMap: [],
      products: URUNLER,
    }),
  );
}

describe("görselsiz taslak ürünler marka rafını kirletmez", () => {
  it("vitrinMarkaRafiniCikar dogrudan cagrilirken gorselli Alize alinir; gorselsiz Opal ve Tunc taslaklari haric tutulur", () => {
    const raf = vitrinMarkaRafiniCikar([
      {
        id: "p-alize",
        slug: "alize-baby-yun",
        name: "Alize Baby Yün",
        brand: "Alize",
        source_type: "invoice",
        isVisible: true,
        imageUrls: ["https://cdn.example/alize-baby-yun.webp"],
      },
      {
        id: "p-opal",
        slug: "opal-sal",
        name: "Opal Şal",
        brand: "Opal",
        source_type: "invoice",
        isVisible: false,
        imageUrls: [],
      },
      {
        id: "p-tunc",
        slug: "tunc-bere",
        name: "Tunç Bere",
        brand: "Tunç",
        source_type: "invoice",
        isVisible: false,
        imageUrls: [],
      },
    ]);

    expect(raf.map((oge) => oge.marka)).toEqual(["Alize"]);
    expect(raf[0]?.urunSayisi).toBe(1);
    expect(raf.some((oge) => oge.marka === "Opal" || oge.marka === "Tunç")).toBe(false);
  });

  it("negatif: görselli olsa bile yayında olmayan ürünün markası rafa girmez", () => {
    const raf = vitrinMarkaRafiniCikar([
      {
        id: "1",
        slug: "gizli-gorselli",
        name: "Gizli Görselli",
        brand: "Gizli",
        isVisible: false,
        imageUrls: ["https://cdn.example/gizli.webp"],
      },
      {
        id: "2",
        slug: "acik-gorselli",
        name: "Açık Görselli",
        brand: "Açık",
        isVisible: true,
        imageUrls: ["https://cdn.example/acik.webp"],
      },
    ]);

    expect(raf.map((oge) => oge.marka)).toEqual(["Açık"]);
  });

  it("negatif: görsel listesi boş olan yayındaki ürünün markası da rafa girmez", () => {
    const raf = vitrinMarkaRafiniCikar([
      {
        id: "1",
        slug: "bos-gorsel",
        name: "Boş Görsel",
        brand: "BoşMarka",
        isVisible: true,
        imageUrls: [],
      },
      {
        id: "2",
        slug: "dolu-gorsel",
        name: "Dolu Görsel",
        brand: "DoluMarka",
        isVisible: true,
        imageUrls: ["https://cdn.example/dolu.webp"],
      },
    ]);

    expect(raf.map((oge) => oge.marka)).toEqual(["DoluMarka"]);
  });

  it("buildVitrinRenderModel uzerinden markaRafi hesaplanirken gorselli Alize alinir; gorselsiz Opal ve Tunc taslaklari haric tutulur", async () => {
    const store = {
      id: "store-1",
      slug: "aymira-tuhafiye",
      name: "Aymira Tuhafiye",
      kategori: "Tuhafiye",
      business_type: "LocalBusiness",
      address: "Merkez",
      latitude: null,
      longitude: null,
      description: null,
      corporate_bio: null,
      plan_tier: "enterprise",
      trial_started_at: null,
      premium_expires_at: null,
      phone: null,
      email: null,
      instagram: null,
      whatsapp: null,
      google_business_link: null,
      hero_badge: null,
      shelf_image_url: null,
      neighborhood_name: null,
      district_name: null,
      province_name: null,
      is_published: true,
      gallery_items: [],
      marketplace_links: [],
      faq_items: [],
      about_values: [],
      is_demo: false,
    };
    const categories = [{ id: "cat-1", name: "Tuhafiye", store_id: "store-1", sort_order: 0, is_active: true }];
    const visibleProducts = [
      {
        id: "p-alize",
        slug: "alize-baby-yun",
        name: "Alize Baby Yün",
        brand: "Alize",
        source: "invoice",
        isVisible: true,
        imageUrls: ["https://cdn.example/alize-baby-yun.webp"],
        category: "Tuhafiye",
        metadata: { itemKind: "physical", templateKey: "generic" },
      },
      {
        id: "p-opal",
        slug: "opal-sal",
        name: "Opal Şal",
        brand: "Opal",
        source: "invoice",
        isVisible: false,
        imageUrls: [],
        category: "Tuhafiye",
        metadata: { itemKind: "physical", templateKey: "generic" },
      },
      {
        id: "p-tunc",
        slug: "tunc-bere",
        name: "Tunç Bere",
        brand: "Tunç",
        source: "invoice",
        isVisible: false,
        imageUrls: [],
        category: "Tuhafiye",
        metadata: { itemKind: "physical", templateKey: "generic" },
      },
    ];
    const model = await buildVitrinRenderModel({
      store: store as never,
      bookingSettings: null,
      articles: [],
      visibleProducts: visibleProducts as never,
      categories: categories as never,
      ownerTemplatePreview: false,
    });
    expect(model.profileViewProps.markaRafi.map((m: { marka: string }) => m.marka)).toEqual(["Alize"]);
  });
});

describe("vitrin 0 urunlu kategori sekmesi sizintisi korumasi", () => {
  it("iki görünür kategori ve bir 0 ürünlü taslak kategorisi verildiğinde, 0 ürünlü kategori sekmesi çizilmez", () => {
    const catalogPropsMusteri = {
      storeSlug: "aymira-tuhafiye",
      storeName: "Aymira Tuhafiye",
      whatsappBaseUrl: null,
      storeLocationText: "Merkez",
      storeMapsUrl: null,
      storeDistrictName: null,
      storeNeighborhoodName: null,
      storeProvinceName: null,
      products: [
        {
          id: "p-alize-1",
          slug: "alize-1",
          name: "Alize 1",
          category: "El Örgü İplikleri",
          isVisible: true,
          imageUrls: ["https://cdn.example/a1.jpg"],
          source: "invoice",
          metadata: { itemKind: "physical" },
        },
        {
          id: "p-alize-2",
          slug: "alize-2",
          name: "Alize 2",
          category: "El Örgü İplikleri",
          isVisible: true,
          imageUrls: ["https://cdn.example/a2.jpg"],
          source: "invoice",
          metadata: { itemKind: "physical" },
        },
        {
          id: "p-tig",
          slug: "tig-1",
          name: "Tığ",
          category: "Tığ ve Aksesuar",
          isVisible: true,
          imageUrls: ["https://cdn.example/t1.jpg"],
          source: "invoice",
          metadata: { itemKind: "physical" },
        },
        {
          id: "p-opal",
          slug: "opal",
          name: "Opal Şal",
          category: "Örgü Şişi ve Aksesuarları",
          isVisible: false,
          imageUrls: [],
          source: "invoice",
          metadata: { itemKind: "physical" },
        },
      ],
      categoryMap: [
        { id: "c1", name: "El Örgü İplikleri" },
        { id: "c2", name: "Tığ ve Aksesuar" },
        { id: "c3", name: "Örgü Şişi ve Aksesuarları" },
      ],
      fallbackImage: "/images/vixrex_v_crystal_mascot.webp",
      storeInitial: "A",
    };

    const htmlMusteri = renderToStaticMarkup(createElement(ProductCatalog, catalogPropsMusteri));
    expect(htmlMusteri).toContain("El Örgü İplikleri");
    expect(htmlMusteri).toContain("Tığ ve Aksesuar");
    expect(htmlMusteri).not.toContain("Örgü Şişi ve Aksesuarları");

    const catalogPropsSahip = {
      ...catalogPropsMusteri,
      isOwner: true,
    };
    const htmlSahip = renderToStaticMarkup(createElement(ProductCatalog, catalogPropsSahip));
    expect(htmlSahip).toContain("El Örgü İplikleri");
    expect(htmlSahip).toContain("Tığ ve Aksesuar");
    expect(htmlSahip).not.toContain("Örgü Şişi ve Aksesuarları");
  });
});

describe("sahip vitrin önizlemesinde görselsiz taslak ürün bilgilendirmesi", () => {
  it("sahip oturumunda taslak ürün ana ızgarada boş kart olarak çizilmez; üretici katalog açıklaması ve fotoğraf ekleme bağlantısı gösterilir", () => {
    const html = markaRafiHtml();

    expect(html).toContain("Fotoğraf Bekleyen 2 Taslak Ürün (Müşterilere Gizli)");
    expect(html).toContain(URETICI_KATALOG_ACIKLAMASI);
    expect(html).toContain("Opal · Opal Şal");
    expect(html).toContain("Tunç · Tunç Bere");
    expect(html).toContain('href="/app/urunler?urunId=p-opal"');
    expect(html).toContain('href="/app/urunler?urunId=p-tunc"');
    expect(html).toContain("Fotoğraf Ekle");
    expect(html).not.toContain("Ürün görseli yok");
  });

  it("negatif: müşteri görünümünde görselsiz taslak ürünler ve sahip bilgi şeridi hiç gösterilmez", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "aymira-tuhafiye",
        storeName: "Aymira Tuhafiye",
        trackingEnabled: true,
        isOwner: false,
        categoryMap: [],
        products: URUNLER,
      }),
    );

    expect(html).toContain("Alize Baby Yün");
    expect(html).not.toContain("Fotoğraf Bekleyen");
    expect(html).not.toContain(URETICI_KATALOG_ACIKLAMASI);
    expect(html).not.toContain("Opal Şal");
    expect(html).not.toContain("Tunç Bere");
    expect(html).not.toContain("Fotoğraf Ekle");
    expect(html).not.toContain("Ürün görseli yok");
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import VitrinProfileView, {
  type VitrinProfileViewProps,
} from "../src/app/v/[slug]/VitrinProfileView";

const bolumKimlikleri = [
  "kategoriler",
  "urunler",
  "hakkimizda",
  "galeri",
  "blog",
  "sss",
  "iletisim",
];

const doluVitrin: VitrinProfileViewProps = {
  storeName: "Test Mağazası",
  storeSlug: "test-magazasi",
  kategori: "Giyim",
  businessType: null,
  status: "Açık",
  logoUrl: null,
  heroImage: "",
  description: "Test açıklaması",
  corporateBio: "Hakkımızda metni",
  address: "Test adresi",
  workingHoursToday: null,
  workingHoursWeek: [],
  googleBusinessLink: null,
  publicUrl: "https://example.com/v/test-magazasi",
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
  collections: [{ name: "Elbise", count: 1 }],
  productCount: 1,
  sectionVisibility: null,
  provinceName: null,
  districtName: null,
  neighborhoodName: null,
  galleryItems: [],
  gallerySection: {
    items: [{ id: "galeri-1", imageUrl: "/galeri.jpg", title: "Vitrin" }],
  },
  marketplaceLinks: [],
  articles: [
    {
      id: "yazi-1",
      slug: "ilk-yazi",
      title: "İlk yazı",
      content: "Yazı içeriği",
    },
  ],
  aboutSection: {
    kicker: "Biz kimiz?",
    title: "Hakkımızda",
    body: "Hakkımızda metni",
    imageUrl: "",
    values: [],
  },
  faqItems: [{ id: "sss-1", question: "Soru?", answer: "Cevap." }],
  catalog: createElement("div", null, "Ürün kataloğu"),
};

function renderVitrin(sectionVisibility: Record<string, boolean> | null) {
  return renderToStaticMarkup(
    createElement(VitrinProfileView, {
      ...doluVitrin,
      sectionVisibility,
    }),
  );
}

describe("vitrin bölüm görünürlüğü", () => {
  it("kesin false olan dolu bölümleri ziyaretçiden gizler", () => {
    const html = renderVitrin({
      categories: false,
      products: false,
      about: false,
      gallery: false,
      blog: false,
      faq: false,
      contact: false,
    });

    for (const bolumKimligi of bolumKimlikleri) {
      expect(html).not.toContain(`id="${bolumKimligi}"`);
    }
  });

  it.each([null, {}])("%j eski veri doluluğu davranışını korur", (sectionVisibility) => {
    const html = renderVitrin(sectionVisibility);

    for (const bolumKimligi of bolumKimlikleri) {
      expect(html).toContain(`id="${bolumKimligi}"`);
    }
  });

  it("bölüm başlıklarını sabit Türkçe başlıklarla gösterir", () => {
    const html = renderVitrin(null);

    for (const metin of [
      "Kategoriler",
      "Tüm Ürünler",
      "Galeri",
      "Yazılar",
      "SSS",
      "Sıkça sorulan sorular",
    ]) {
      expect(html).toContain(metin);
    }
    expect(html).toContain('href="#iletisim"');
  });

  it("boş bölüm metinlerinde mevcut sabit metinleri korur", () => {
    const html = renderVitrin(null);

    for (const metin of [
      "Kategoriler",
      "Ürünler",
      "Tüm Ürünler",
      "Mağazaya gel →",
      "Yazılar",
      "SSS",
      "Sıkça sorulan sorular",
      "Sipariş, stok ve mağaza ziyareti hakkında merak edilenler.",
    ]) {
      expect(html).toContain(metin);
    }
  });
});

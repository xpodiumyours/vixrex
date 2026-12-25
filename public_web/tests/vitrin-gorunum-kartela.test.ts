import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { vitrinGorunum } from "../src/lib/vitrinGorunum";
import {
  birimFiyatBilgisi,
  eskiFiyatYazisi,
  tutarYazisi,
} from "../src/lib/productCardPresentation";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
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

vi.mock("@/components/recaptcha/RecaptchaProvider", () => ({
  useRecaptcha: () => ({ executeRecaptcha: vi.fn(), hazirla: vi.fn() }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
  },
}));

import ProductCatalog, { CatalogProductImage } from "../src/app/v/[slug]/ProductCatalog";
import ProductDetailExperienceBase from "../src/components/ProductDetailExperienceBase";
import ProductQuickViewBase from "../src/components/ProductQuickViewBase";
import ProductCommercePanel, { clampCartQuantity } from "../src/components/ProductCommercePanel";
import { ProductInfoBody } from "../src/components/ProductSurfaceShared";

const ornekUrun = {
  id: "u-1",
  slug: "keten-gomlek",
  name: "Keten Gömlek",
  brand: "Mavi",
  category: "Giyim",
  priceAmount: 1290,
  oldPriceAmount: 1500,
  badgeTag: "Yeni",
  stockStatus: "Stokta",
  stockQuantity: 4,
  imageUrls: ["https://cdn.example/gomlek.jpg"],
  description: "Kumaş ürün açıklaması",
  metadata: {
    schemaVersion: 1,
    itemKind: "physical" as const,
    templateKey: "fashion" as const,
    attributes: [{ key: "netQuantity", value: "500 g" }],
  },
  variants: [],
};

describe("vitrin görünüm kartelası", () => {
  it("fiyat her yüzeyde beyaz ve aynı kaynaktan okunur", () => {
    expect(vitrinGorunum.fiyat.ana).toBe("text-white");

    const infoHtml = renderToStaticMarkup(
      createElement(ProductInfoBody, {
        isService: false,
        name: "Keten Gömlek",
        heading: "h1",
        displayedPrice: "1.290,00 ₺",
        variantGroups: [],
        selectedOptions: {},
        onSelectOption: () => undefined,
        isOptionAvailable: () => true,
        facts: [],
      }),
    );
    expect(infoHtml).toContain("text-white");
    expect(infoHtml).toContain("1.290,00 ₺");

    const katalogHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        trackingEnabled: false,
        categoryMap: [],
        products: [ornekUrun],
      }),
    );
    expect(katalogHtml).toContain("text-white");
    expect(katalogHtml).toContain("1.290,00 ₺");
  });

  it("detay sayfası turuncu fiyat, serif başlık ve camgöbeği geçiş taşımaz", () => {
    const detayHtml = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: ornekUrun,
        images: ornekUrun.imageUrls,
        storeName: "Örnek Mağaza",
        storeSlug: "ornek-magaza",
        storeUrl: "/v/ornek-magaza",
        productSlug: "keten-gomlek",
        detailFacts: [],
        whatsappUrl: "https://wa.me/905551112233",
      }),
    );
    expect(detayHtml).not.toContain("#E8A87C");
    expect(detayHtml).not.toContain("font-vitrin-display");
    expect(detayHtml).not.toContain("to-cyan-500");
    expect(detayHtml).toContain("WhatsApp");
  });

  it("sipariş panelinde tek buton dili kullanılır", () => {
    const panelHtml = renderToStaticMarkup(
      createElement(ProductCommercePanel, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        productSlug: "keten-gomlek",
        productName: "Keten Gömlek",
        priceAmount: 1290,
        stockQuantity: 4,
      }),
    );
    expect(panelHtml).not.toContain("from-blue-600");
    expect(panelHtml).toContain("bg-[#147DFF]");
    expect(panelHtml).toContain("Rafta Ayırt");
  });

  it("ürün penceresi detayla aynı fiyatı ve koyu lacivert zemini gösterir", () => {
    const pencereHtml = renderToStaticMarkup(
      createElement(ProductQuickViewBase, {
        product: ornekUrun,
        images: ornekUrun.imageUrls,
        productUrl: "/v/ornek-magaza/urun/keten-gomlek",
        storeName: "Örnek Mağaza",
        storeSlug: "ornek-magaza",
        productSlug: "keten-gomlek",
        whatsappBaseUrl: "https://wa.me/905551112233",
        onClose: vi.fn(),
      }),
    );
    expect(pencereHtml).toContain("1.290,00 ₺");
    expect(pencereHtml).toContain("bg-[#071122]");
    expect(pencereHtml).toContain("bg-[#0B1730]");
    expect(pencereHtml).not.toContain("from-blue-600");
    expect(pencereHtml).not.toMatch(/(?<![:-])\bbg-white(?!\/)/);
    expect(pencereHtml).not.toMatch(/(?<!backdrop-)\bblur-xl\b/);
  });

  it("detay siparişi seçilen varyantla kurar, engel notu taşımaz", () => {
    const detayHtml = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: {
          ...ornekUrun,
          variants: [
            { id: "v-s", options: { size: "S" }, stockQuantity: 2, priceAmount: 1190 },
            { id: "v-m", options: { size: "M" }, stockQuantity: 3, priceAmount: 1290 },
          ],
        },
        images: ornekUrun.imageUrls,
        storeName: "Örnek Mağaza",
        storeSlug: "ornek-magaza",
        storeUrl: "/v/ornek-magaza",
        productSlug: "keten-gomlek",
        detailFacts: [],
        initialVariantId: "v-m",
      }),
    );
    expect(detayHtml).toContain("Rafta Ayırt");
    expect(detayHtml).toContain('aria-pressed="true"');
    expect(detayHtml).not.toContain("Hızlı İncele ekranından");
    expect(detayHtml).toContain("bg-[#0B1730]");
    expect(detayHtml).toContain("border-[#294D88]");
    expect(detayHtml).not.toMatch(/(?<![:-])\bbg-white(?!\/)/);
    expect(detayHtml).not.toMatch(/(?<!backdrop-)\bblur-xl\b/);
  });

  it("kart fatura ürününde tek fotoğrafı kırpmadan ve birim fiyatla gösterir", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        trackingEnabled: false,
        categoryMap: [{ id: "c1", name: "Giyim" }],
        products: [ornekUrun],
      }),
    );
    expect(html).toContain("object-contain");
    expect(html).toContain("500 g");
    expect(html).toContain("2.580,00 ₺/kg");
  });

  it("kart rozetini vitrinGorunum.rozet.gorsel stiliyle gösterir", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        trackingEnabled: false,
        categoryMap: [],
        products: [ornekUrun],
      }),
    );
    expect(html).toContain(vitrinGorunum.rozet.gorsel);
    expect(html).toContain(">Yeni<");
  });

  it("DESIGN.md tek marka mavisi #147DFF tüm buton ve rozetlerde kullanılır, kaldırma ve silme nötrdür", () => {
    expect(vitrinGorunum.rozet.gorsel).toContain("bg-[#147DFF]");
    expect(vitrinGorunum.buton.ana).toContain("bg-[#147DFF]");
    expect(vitrinGorunum.rozet.gorsel).not.toContain("bg-red-600");
    expect(vitrinGorunum.buton.ana).not.toContain("bg-blue-600");

    const panelHtml = renderToStaticMarkup(
      createElement(ProductCommercePanel, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        productSlug: "keten-gomlek",
        productName: "Keten Gömlek",
        priceAmount: 1290,
        stockQuantity: 4,
      }),
    );
    expect(panelHtml).not.toContain("text-red-");
  });

  it("kart varyantlı üründe seçenekler düğmesini korur, tekil üründe tek Rafta Ayırt ve stok sınırı uygular", () => {
    expect(clampCartQuantity(8, 3)).toBe(3);
    expect(clampCartQuantity(0, 3)).toBe(1);
    expect(clampCartQuantity(5, 0)).toBe(1);

    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        trackingEnabled: false,
        categoryMap: [],
        products: [
          ornekUrun,
          {
            ...ornekUrun,
            id: "u-2",
            slug: "varyantli-gomlek",
            variants: [
              { id: "v-1", options: { size: "S" }, stockQuantity: 2 },
              { id: "v-2", options: { size: "M" }, stockQuantity: 2 },
            ],
          },
        ],
      }),
    );
    expect(html).toContain("Rafta Ayırt");
    expect(html).toContain('aria-label="Seçenekleri gör"');
    expect(html).not.toContain('aria-label="Ayırtma Sepetine Ekle"');
  });

  it("ürün kartı tek çerçeveli akışkan ızgarada kategori başlığında sabit 2 satır yüksekliği kullanır", () => {
    const oranHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        trackingEnabled: false,
        categoryMap: [],
        products: [
          {
            id: "oran-1",
            slug: "oran-urunu",
            name: "Oran Ürünü",
            priceAmount: 100,
            imageUrls: ["https://cdn.example/oran.jpg"],
            metadata: { itemKind: "physical", templateKey: "generic" },
          },
        ],
      }),
    );
    expect(oranHtml).toContain("urun-karti");
    expect(oranHtml).toContain("urun-karti-gorsel");
    expect(oranHtml).toContain("urun-karti-info");
    expect(oranHtml).toContain("@container/katalog");
    expect(oranHtml).toContain("grid-cols-2");
    expect(oranHtml).toContain("@min-[1000px]/katalog:grid-cols-4");
    expect(oranHtml).toContain("object-contain");
    expect(oranHtml).not.toContain("bg-[#08132D] p-2");
    expect(oranHtml).not.toContain("object-contain p-3");
    expect(oranHtml).not.toContain("aspect-[4/3]");
    expect(oranHtml).toContain("aspect-[4/5]");

    expect(oranHtml).not.toContain("blur-xl");
    expect(oranHtml).not.toMatch(/(?<![:-])\bbg-white(?!\/)/);
    expect(oranHtml).not.toContain("from-[#0B1120]/45");
  });

  it("fiyat biçimi iki kuruş basamağı ve ₺ simgesi üretir, geçersiz değerleri reddeder", () => {
    expect(tutarYazisi(1290)).toBe("1.290,00 ₺");
    expect(tutarYazisi(54.6)).toBe("54,60 ₺");
    expect(tutarYazisi(0)).toBe("Fiyat sorun");
    expect(tutarYazisi(-10)).toBe("Fiyat sorun");
    expect(tutarYazisi(Number.NaN)).toBe("Fiyat sorun");
    expect(eskiFiyatYazisi(1500)).toBe("1.500,00 ₺");
    expect(eskiFiyatYazisi(0)).toBeNull();
    expect(eskiFiyatYazisi(-120)).toBeNull();
    expect(eskiFiyatYazisi(Number.NaN)).toBeNull();
    expect(
      birimFiyatBilgisi(
        { attributes: [{ key: "netQuantity", value: "500 g" }] },
        64.5,
      ),
    ).toEqual({
      miktar: "500 g",
      birimFiyat: "129,00 ₺/kg",
    });
    expect(birimFiyatBilgisi({}, 100)).toBeNull();
  });

  it("ürün, hizmet, varyant, stoksuz, telif kalkanlı ve görselsiz kartları Kural 30 girdi-çıktı sınırlarıyla işler", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        whatsappBaseUrl: "https://wa.me/905551112233",
        trackingEnabled: false,
        categoryMap: [{ id: "cat-1", name: "Giyim" }],
        products: [
          {
            id: "u-1",
            slug: "keten-gomlek",
            name: "Keten Gömlek",
            brand: "Mavi",
            price: "1290 TL",
            priceAmount: 1290,
            oldPriceAmount: 1500,
            stockStatus: "Mevcut",
            stockQuantity: 4,
            category: "Giyim",
            categoryId: "cat-1",
            imageUrls: ["https://cdn.example/gomlek.jpg"],
            metadata: { itemKind: "physical", templateKey: "fashion" },
          },
          {
            id: "h-1",
            slug: "sac-kesimi",
            name: "Saç Kesimi ve Bakım",
            price: "54,6 TL",
            priceAmount: 54.6,
            imageUrls: ["https://cdn.example/sac.jpg"],
            metadata: {
              itemKind: "service",
              templateKey: "service",
              service: { serviceType: "Kuaför" },
            },
          },
          {
            id: "v-1",
            slug: "varyantli-tisort",
            name: "Pamuk Tişört",
            price: "350 TL",
            priceAmount: 350,
            stockQuantity: 5,
            imageUrls: ["https://cdn.example/tisort.jpg"],
            variants: [
              { id: "v1", options: { size: "S" }, stockQuantity: 2 },
              { id: "v2", options: { size: "M" }, stockQuantity: 3 },
            ],
            metadata: { itemKind: "physical", templateKey: "fashion" },
          },

          {
            id: "y-1",
            slug: "gorselsiz-tukendi",
            name: "Görselsiz Tükenen",
            price: "100 TL",
            priceAmount: 100,
            stockQuantity: 0,
            imageUrls: [],
            metadata: { itemKind: "physical", templateKey: "generic" },
          },
        ],
      }),
    );

    expect(html).toContain("urun-karti");
    expect(html).toContain("urun-karti-gorsel");
    expect(html).toContain("urun-karti-info");
    expect(html).toContain("@container/katalog");
    expect(html).toContain("grid-cols-2");
    expect(html).toContain("@min-[1000px]/katalog:grid-cols-4");
    expect(html).toContain("object-contain");
    expect(html).not.toContain("bg-[#08132D] p-2");
    expect(html).not.toContain("object-contain p-3");
    expect(html).not.toContain("aspect-[4/3]");
    expect(html).toContain("bg-[#0B1730]");
    expect(html).not.toContain("bg-[#F4F7FC]");
    expect(html).toContain("bg-[#0E1B2E]");
    expect(html).toContain("object-cover object-top");
    expect(html).toContain("1.290,00 ₺");
    expect(html).toContain("1.500,00 ₺");
    expect(html).toContain("54,60 ₺");
    expect(html).toContain("Kuaför");
    expect(html).toContain("Rafta Ayırt");
    expect(html).not.toContain('aria-label="Ayırtma Sepetine Ekle"');
    expect(html).toContain("Hizmeti incele →");
    expect(html).toContain('aria-label="Seçenekleri gör"');
    expect(html).toContain("Tükendi");
    expect(html).not.toContain('aria-label="WhatsApp&#x27;tan Sor"');
    expect(html).not.toContain("https://wa.me/905551112233");
    expect(html).toContain("flex-col gap-1.5");
    expect(html).toContain("Ürün görseli yok");

    const tekOzellikHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        whatsappBaseUrl: null,
        trackingEnabled: false,
        categoryMap: [{ id: "cat-1", name: "Giyim" }],
        products: [
          {
            id: "u-3",
            slug: "tek-ozellik",
            name: "Keten Elbise",
            priceAmount: 890,
            category: "Giyim",
            categoryId: "cat-1",
            imageUrls: ["https://cdn.example/elbise.jpg"],
            metadata: {
              itemKind: "physical",
              templateKey: "fashion",
              attributes: [{ key: "color", value: "Siyah" }],
            },
          },
          {
            id: "h-2",
            slug: "hizmet-wapsiz",
            name: "Ekran Değişimi",
            priceAmount: 1200,
            imageUrls: [],
            metadata: {
              itemKind: "service",
              templateKey: "service",
            },
          },
        ],
      }),
    );

    expect(tekOzellikHtml).toContain("Giyim · Siyah");
    expect(tekOzellikHtml).toContain("Hizmeti incele →");
    expect(tekOzellikHtml).not.toContain('aria-label="WhatsApp&#x27;tan Sor"');

    const yalnizHizmetHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        whatsappBaseUrl: null,
        trackingEnabled: false,
        categoryMap: [],
        products: [
          {
            id: "h-2",
            slug: "hizmet-wapsiz",
            name: "Ekran Değişimi",
            priceAmount: 1200,
            imageUrls: [],
            metadata: {
              itemKind: "service",
              templateKey: "service",
            },
          },
        ],
      }),
    );

    expect(yalnizHizmetHtml).toContain("Hizmeti incele →");
    expect(yalnizHizmetHtml).not.toContain('aria-label="WhatsApp&#x27;tan Sor"');
    expect(yalnizHizmetHtml).not.toContain('aria-label="Ayırtma Sepetine Ekle"');

    const whatsappYokHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        whatsappBaseUrl: null,
        trackingEnabled: false,
        categoryMap: [],
        products: [
          {
            id: "u-2",
            slug: "tek-urun",
            name: "Tek Ürün",
            price: "100 TL",
            priceAmount: 100,
            stockQuantity: 2,
            imageUrls: [],
            metadata: { itemKind: "physical", templateKey: "generic" },
          },
        ],
      }),
    );

    expect(whatsappYokHtml).not.toContain("WhatsApp&#x27;tan Sor");
    expect(whatsappYokHtml).not.toContain("bg-[#F4F7FC]");
    expect(whatsappYokHtml).toContain("h-5 min-h-[20px]");
  });

  it("tekil üründe Rafta Ayırt ve Sepete ekle aynı satırda basılır, hizmette truncate uygulanır, görsel fallback w-full kaplar", () => {
    const tekilHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        whatsappBaseUrl: "https://wa.me/905551112233",
        trackingEnabled: false,
        categoryMap: [],
        products: [
          {
            id: "tekil-1",
            slug: "tekil-urun",
            name: "Tekil Ürün",
            priceAmount: 250,
            stockQuantity: 3,
            imageUrls: [],
            metadata: { itemKind: "physical", templateKey: "generic" },
          },
        ],
      }),
    );

    expect(tekilHtml).toContain('<span class="truncate">Rafta Ayırt</span>');
    expect(tekilHtml).not.toContain('aria-label="Ayırtma Sepetine Ekle"');
    expect(tekilHtml).not.toContain('aria-label="WhatsApp&#x27;tan Sor"');
    expect(tekilHtml).toContain("flex items-center gap-1.5 overflow-hidden");
    expect(tekilHtml).toContain("flex h-full w-full flex-col items-center justify-center");

    const hizmetHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        whatsappBaseUrl: "https://wa.me/905551112233",
        trackingEnabled: false,
        categoryMap: [],
        products: [
          {
            id: "hizmet-1",
            slug: "hizmet-urun",
            name: "Saç Bakımı",
            priceAmount: 400,
            imageUrls: ["https://cdn.example/hizmet.jpg"],
            metadata: { itemKind: "service", templateKey: "service" },
          },
        ],
      }),
    );

    expect(hizmetHtml).toContain('<span class="truncate">Hizmeti incele →</span>');
    expect(hizmetHtml).toContain("overflow-hidden");

    const fallbackHtml = renderToStaticMarkup(
      createElement(CatalogProductImage, {
        src: null,
        alt: "Görselsiz Ürün",
      }),
    );
    expect(fallbackHtml).toContain("flex h-full w-full flex-col");


  });
});

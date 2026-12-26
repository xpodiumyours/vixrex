import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/v/test-magaza",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
    }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(async () => ({ data: null, error: null })),
  },
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: vi.fn(() => ({ from: vi.fn(), rpc: vi.fn() })),
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => unknown) => loader,
  revalidateTag: vi.fn(),
}));

import ProductCatalog, { VitrinUrunKarti } from "@/app/v/[slug]/ProductCatalog";
import {
  buildVitrinRenderModel,
  type PublicStoreRow,
} from "@/lib/vitrinStorefrontBundle";
import {
  normalizeProductCardSize,
  normalizeVitrinTemplate,
  olusturmaGorunumKayitlari,
  PRODUCT_CARD_SIZE_OPTIONS,
  readStoreAppearance,
  secimiKaydetVeyaGeriAl,
  VITRIN_TEMPLATE_OPTIONS,
} from "@/lib/vitrinGorunumSablonu";
import { hesaplaYerindeIzgaraListesi } from "@/lib/productCardPresentation";
import type { RichProductItem } from "@/lib/richProductItem";

const URUN: RichProductItem = {
  id: "p-1",
  slug: "deneme-urun",
  name: "Deneme Ürün",
  brand: "Deneme",
  imageUrls: ["https://cdn.example/deneme.webp"],
  isVisible: true,
  source: "invoice",
  price: "120 TL",
  stockStatus: "Mevcut",
  metadata: { itemKind: "physical", templateKey: "generic" },
};

function magazaSatiri(ek?: Partial<PublicStoreRow>): PublicStoreRow {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    slug: "test-magaza",
    name: "Test Mağaza",
    kategori: "Giyim",
    business_type: null,
    description: null,
    corporate_bio: null,
    whatsapp: null,
    phone: null,
    email: null,
    hero_badge: null,
    instagram: null,
    address: null,
    status: "active",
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
    latitude: null,
    longitude: null,
    google_business_link: null,
    business_verified_at: null,
    product_storage_version: 2,
    theme_preset: null,
    rating_score: null,
    review_count: null,
    province_name: null,
    district_name: null,
    neighborhood_name: null,
    section_visibility: null,
    ...ek,
  };
}

describe("vitrin görünüm şablonu ve ürün kartı boyutu normalizasyonu", () => {
  it("geçerli şablonları aynen, geçersizleri 1 olarak döndürür", () => {
    for (const id of ["1", "2", "3", "4", "5"]) {
      expect(normalizeVitrinTemplate(id)).toBe(id);
    }
    expect(normalizeVitrinTemplate(" 3 ")).toBe("3");
    for (const gecersiz of [null, undefined, "", "   ", "0", "6", "abc", "sol", true, {}]) {
      expect(normalizeVitrinTemplate(gecersiz)).toBe("1");
    }
  });

  it("yalnız buyuk değeri büyük kart yapar, gerisi küçük döner", () => {
    expect(normalizeProductCardSize("buyuk")).toBe("buyuk");
    expect(normalizeProductCardSize("kucuk")).toBe("kucuk");
    for (const gecersiz of [null, undefined, "", "orta", "BUYUK", "Buyuk", 1, true]) {
      expect(normalizeProductCardSize(gecersiz)).toBe("kucuk");
    }
  });

  it("seçenek listeleri beş şablon ve iki kart boyutu içerir", () => {
    expect(VITRIN_TEMPLATE_OPTIONS.map((sablon) => sablon.id)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
    ]);
    expect(VITRIN_TEMPLATE_OPTIONS.map((sablon) => sablon.label)).toEqual([
      "Sol Sahne",
      "Merkezi Vitrin",
      "Sinematik Tam Kapak",
      "Mimari Üst Şerit",
      "Geniş Butik",
    ]);
    expect(PRODUCT_CARD_SIZE_OPTIONS.map((boyut) => boyut.id)).toEqual([
      "kucuk",
      "buyuk",
    ]);
  });

  it("readStoreAppearance kolon değerini bölüm yedeğinden önce okur", () => {
    expect(
      readStoreAppearance({
        vitrin_template: "4",
        product_card_size: "buyuk",
        section_visibility: { __vitrin_template: "2", __product_card_size: "kucuk" },
      }),
    ).toEqual({ vitrinTemplate: "4", productCardSize: "buyuk" });
    expect(
      readStoreAppearance({
        vitrin_template: "1",
        product_card_size: "kucuk",
        section_visibility: { __vitrin_template: "4", __product_card_size: "buyuk" },
      }),
    ).toEqual({ vitrinTemplate: "1", productCardSize: "kucuk" });
  });

  it("readStoreAppearance kolon yokken veya geçersizken bölüm yedeğindeki değerleri okur", () => {
    expect(
      readStoreAppearance({
        section_visibility: { __vitrin_template: "5", __product_card_size: "buyuk" },
      }),
    ).toEqual({ vitrinTemplate: "5", productCardSize: "buyuk" });
    expect(
      readStoreAppearance({
        vitrin_template: null,
        section_visibility: JSON.stringify({ __vitrin_template: "2" }),
      }),
    ).toEqual({ vitrinTemplate: "2", productCardSize: "kucuk" });
    expect(
      readStoreAppearance({
        vitrin_template: "9",
        product_card_size: "orta",
        section_visibility: { __vitrin_template: "3", __product_card_size: "buyuk" },
      }),
    ).toEqual({ vitrinTemplate: "3", productCardSize: "buyuk" });
  });

  it("readStoreAppearance boş ve geçersiz satırda varsayılanlara döner", () => {
    expect(readStoreAppearance(null)).toEqual({
      vitrinTemplate: "1",
      productCardSize: "kucuk",
    });
    expect(readStoreAppearance(undefined)).toEqual({
      vitrinTemplate: "1",
      productCardSize: "kucuk",
    });
    expect(
      readStoreAppearance({
        vitrin_template: "9",
        product_card_size: "orta",
        section_visibility: { __vitrin_template: "8", __product_card_size: "dev" },
      }),
    ).toEqual({ vitrinTemplate: "1", productCardSize: "kucuk" });
  });
});

describe("buildVitrinRenderModel görünüm ve kapak görseli davranışı", () => {
  it("seçili hazir kapak URL'sini heroImage olarak aynen korur ve görünümü modele yazar", async () => {
    const kapakUrl =
      "https://cdn.vixrex.com/category-templates/giyim/cover-1.webp";
    const model = await buildVitrinRenderModel({
      store: magazaSatiri({
        shelf_image_url: kapakUrl,
        vitrin_template: "3",
        product_card_size: "buyuk",
      }),
      articles: [],
      visibleProducts: [],
      categories: [],
      ownerTemplatePreview: false,
    });
    expect(model.vitrinTemplate).toBe("3");
    expect(model.productCardSize).toBe("buyuk");
    expect(model.catalogProps.productCardSize).toBe("buyuk");
    expect(model.sharedStoreProps.heroImage).toBe(kapakUrl);
  });

  it("kolonlar yokken bölüm yedeğini okur, kapak yokken logo heroImage içine sızmaz", async () => {
    const model = await buildVitrinRenderModel({
      store: magazaSatiri({
        shelf_image_url: null,
        logo_url: "https://cdn.example/logo.png",
        section_visibility: {
          __vitrin_template: "5",
          __product_card_size: "buyuk",
        } as unknown as Record<string, boolean>,
      }),
      articles: [],
      visibleProducts: [],
      categories: [],
      ownerTemplatePreview: false,
    });
    expect(model.vitrinTemplate).toBe("5");
    expect(model.productCardSize).toBe("buyuk");
    expect(model.sharedStoreProps.heroImage).toBe("");
  });

  it("hiçbir görünüm değeri yokken varsayılan şablon ve küçük kart döner", async () => {
    const model = await buildVitrinRenderModel({
      store: magazaSatiri(),
      articles: [],
      visibleProducts: [],
      categories: [],
      ownerTemplatePreview: false,
    });
    expect(model.vitrinTemplate).toBe("1");
    expect(model.productCardSize).toBe("kucuk");
    expect(model.catalogProps.productCardSize).toBe("kucuk");
  });

  it("model productCardSize buyuk iken katalog grid-cols-1 cizer", async () => {
    const model = await buildVitrinRenderModel({
      store: magazaSatiri({
        vitrin_template: "2",
        product_card_size: "buyuk",
      }),
      articles: [],
      visibleProducts: [
        {
          id: "p-1",
          slug: "deneme-urun",
          name: "Deneme Urun",
          imageUrls: ["https://cdn.example/deneme.webp"],
          isVisible: true,
          source: "invoice",
          price: "120 TL",
          stockStatus: "Mevcut",
          metadata: { itemKind: "physical", templateKey: "generic" },
        },
      ],
      categories: [],
      ownerTemplatePreview: false,
    });
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        ...model.catalogProps,
        trackingEnabled: false,
        isOwner: false,
        isOwnerMode: false,
      }),
    );
    expect(model.productCardSize).toBe("buyuk");
    expect(html).toContain("grid-cols-1");
    expect(html).not.toContain("grid-cols-2 @min-[700px]/katalog:grid-cols-3 @min-[1000px]/katalog:grid-cols-4");
  });
});

describe("ürün kartı boyutu ızgara ve kart davranışı", () => {
  it("küçük modda mevcut iki sütunlu ızgara ve 4/5 görsel oranı korunur", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "test-magaza",
        storeName: "Test Mağaza",
        trackingEnabled: false,
        categoryMap: [],
        products: [URUN],
      }),
    );
    expect(html).toContain("grid-cols-2");
    expect(html).toContain("@min-[700px]/katalog:grid-cols-3");
    expect(html).toContain("@min-[1000px]/katalog:grid-cols-4");
    expect(html).toContain("aspect-[4/5]");
    expect(html).not.toContain("aspect-[4/3]");
    expect(html).toContain('href="/v/test-magaza/urun/');
  });

  it("büyük modda tek sütunlu ızgara, 4/3 mobil görsel oranı ve ürün bağlantısı korunur", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "test-magaza",
        storeName: "Test Mağaza",
        trackingEnabled: false,
        categoryMap: [],
        products: [URUN],
        productCardSize: "buyuk",
      }),
    );
    expect(html).toContain("grid-cols-1");
    expect(html).toContain("@min-[640px]/katalog:grid-cols-2");
    expect(html).toContain("@min-[1000px]/katalog:grid-cols-3");
    expect(html).toContain("aspect-[4/3]");
    expect(html).toContain("@min-[640px]/katalog:aspect-[4/5]");
    expect(html).toContain('href="/v/test-magaza/urun/');
  });

  it("açık büyük kart mobilde tam genişlik, küçük kart iki sütun kaplar", () => {
    const buyukHtml = renderToStaticMarkup(
      createElement(VitrinUrunKarti, {
        product: URUN,
        kartIndex: 0,
        globalIndex: 0,
        storeSlug: "test-magaza",
        storeName: "Test Mağaza",
        trackingEnabled: false,
        isOwnerSession: false,
        isOwnerMode: false,
        totalProductCartQty: 0,
        variantKey: "standart",
        onQuickViewOpen: vi.fn(),
        onCartItemsChange: vi.fn(),
        isExpanded: true,
        buyukKart: true,
      }),
    );
    expect(buyukHtml).toContain("col-span-full");
    expect(buyukHtml).toContain("@min-[640px]/katalog:col-span-2");

    const kucukHtml = renderToStaticMarkup(
      createElement(VitrinUrunKarti, {
        product: URUN,
        kartIndex: 0,
        globalIndex: 0,
        storeSlug: "test-magaza",
        storeName: "Test Mağaza",
        trackingEnabled: false,
        isOwnerSession: false,
        isOwnerMode: false,
        totalProductCartQty: 0,
        variantKey: "standart",
        onQuickViewOpen: vi.fn(),
        onCartItemsChange: vi.fn(),
        isExpanded: true,
      }),
    );
    expect(kucukHtml).toContain("col-span-2");
    expect(kucukHtml).not.toContain("col-span-full");
    expect(kucukHtml).toContain("grid-cols-1");
    expect(kucukHtml).toContain("@min-[700px]/katalog:grid-cols-11");
    expect(kucukHtml).toContain("aspect-[4/3]");
    expect(kucukHtml).toContain("max-h-[290px]");
    expect(kucukHtml).toContain("Sayfa ↗");
    expect(kucukHtml).toContain("Ürün Sayfası ↗");
    expect(kucukHtml).toContain("✕");
    expect(kucukHtml).toContain("2 Saat Rafta Ayırt");
    expect(kucukHtml).toContain("+ Çoklu Liste");
    expect(kucukHtml).not.toContain("grid-cols-2 gap-1.5 p-1.5 @min-[700px]/katalog:grid-cols-11");

    const tukenmisHtml = renderToStaticMarkup(
      createElement(VitrinUrunKarti, {
        product: { ...URUN, stockQuantity: 0, stockStatus: "Tükendi" },
        kartIndex: 0,
        globalIndex: 0,
        storeSlug: "test-magaza",
        storeName: "Test Mağaza",
        trackingEnabled: false,
        isOwnerSession: false,
        isOwnerMode: false,
        totalProductCartQty: 0,
        variantKey: "standart",
        onQuickViewOpen: vi.fn(),
        onCartItemsChange: vi.fn(),
        isExpanded: true,
      }),
    );
    expect(tukenmisHtml).toContain("Tükendi");
    expect(tukenmisHtml).toContain("disabled");
    expect(tukenmisHtml).not.toContain("2 Saat Rafta Ayırt");
    expect(tukenmisHtml).not.toContain("+ Çoklu Liste");
  });

  it("yerinde ızgara listesi sütun sayısına göre satır hesabını korur, tek sütunda sıralamaz", () => {
    const liste = ["a", "b", "c", "d"];
    expect(
      hesaplaYerindeIzgaraListesi(liste, 0, 1).map((oge) => oge.urun),
    ).toEqual(liste);
    expect(
      hesaplaYerindeIzgaraListesi(liste, 1, 2).map((oge) => oge.urun),
    ).toEqual(["b", "a", "c", "d"]);
    expect(
      hesaplaYerindeIzgaraListesi(liste, 2, 3).map((oge) => oge.urun),
    ).toEqual(["a", "c", "b", "d"]);
  });
});

describe("onCreate olusturma yolunda gorunum kayitlari", () => {
  it("secilen sablon ve kart boyutu taslaktan kaybolmadan sunucu kayitlarina donusur", () => {
    expect(
      olusturmaGorunumKayitlari({
        vitrin_template: "4",
        product_card_size: "buyuk",
        section_visibility: { __vitrin_template: "2", __product_card_size: "kucuk" },
      }),
    ).toEqual([
      { kolon: "vitrin_template", deger: "4" },
      { kolon: "product_card_size", deger: "buyuk" },
    ]);
  });

  it("taslakta secim yokken varsayilanlar sunucuya yazilir", () => {
    expect(olusturmaGorunumKayitlari({})).toEqual([
      { kolon: "vitrin_template", deger: "1" },
      { kolon: "product_card_size", deger: "kucuk" },
    ]);
  });
});

describe("kayit hatasinda secim rollback", () => {
  it("HTTP 500 benzeri hata durumunda kayit basarisiz doner ve geri alma cagrilir", async () => {
    let geriAlindi = 0;
    const sonuc = await secimiKaydetVeyaGeriAl(
      async () => {
        throw new Error("Sunucu hatasi (500)");
      },
      () => {
        geriAlindi += 1;
      },
    );
    expect(sonuc.kaydedildi).toBe(false);
    expect(sonuc.hata).toBe("Sunucu hatasi (500)");
    expect(geriAlindi).toBe(1);
  });

  it("HTTP 400 benzeri hata durumunda da secim onceki degere geri alinir", async () => {
    const adimlar: string[] = [];
    const sonuc = await secimiKaydetVeyaGeriAl(
      async () => {
        adimlar.push("kaydet");
        throw new Error("Gecersiz istek (400)");
      },
      () => {
        adimlar.push("geri-al");
      },
    );
    expect(sonuc).toEqual({ kaydedildi: false, hata: "Gecersiz istek (400)" });
    expect(adimlar).toEqual(["kaydet", "geri-al"]);
  });

  it("basarili kayitta geri alma cagrilmaz", async () => {
    let geriAlindi = 0;
    const sonuc = await secimiKaydetVeyaGeriAl(async () => {}, () => {
      geriAlindi += 1;
    });
    expect(sonuc).toEqual({ kaydedildi: true, hata: "" });
    expect(geriAlindi).toBe(0);
  });
});

describe("vitrin gorunum migration backfill davranisi", () => {
  it("yedek-only satir ile kolonlu satir ayni gorunumu verir", () => {
    const yedekOnly = {
      section_visibility: { __vitrin_template: "4", __product_card_size: "buyuk" },
    };
    const kolonlu = {
      vitrin_template: "4",
      product_card_size: "buyuk",
      section_visibility: { __vitrin_template: "4", __product_card_size: "buyuk" },
    };
    expect(readStoreAppearance(yedekOnly)).toEqual({
      vitrinTemplate: "4",
      productCardSize: "buyuk",
    });
    expect(readStoreAppearance(kolonlu)).toEqual(readStoreAppearance(yedekOnly));
  });

  it("taslak benzeri yedek-only kayit olusturma kayitlarina dogru degerleri tasir", () => {
    const taslakYedekOnly = {
      section_visibility: { __vitrin_template: "5", __product_card_size: "buyuk" },
    };
    const taslakKolonlu = {
      vitrin_template: "5",
      product_card_size: "buyuk",
      section_visibility: { __vitrin_template: "5", __product_card_size: "buyuk" },
    };
    expect(olusturmaGorunumKayitlari(taslakYedekOnly)).toEqual([
      { kolon: "vitrin_template", deger: "5" },
      { kolon: "product_card_size", deger: "buyuk" },
    ]);
    expect(olusturmaGorunumKayitlari(taslakKolonlu)).toEqual(
      olusturmaGorunumKayitlari(taslakYedekOnly),
    );
  });

  it("yedekte gecersiz deger varsa kolonlu backfill varsayilana duser", () => {
    expect(
      readStoreAppearance({
        vitrin_template: "1",
        product_card_size: "kucuk",
        section_visibility: { __vitrin_template: "9", __product_card_size: "orta" },
      }),
    ).toEqual({ vitrinTemplate: "1", productCardSize: "kucuk" });
  });
});

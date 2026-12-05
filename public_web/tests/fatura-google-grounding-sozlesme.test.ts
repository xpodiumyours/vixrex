import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DogrulanmisSatir } from "@/lib/faturaUrunBaglantisi";
import type { HazirUrunGirdisi } from "@/lib/productIntake";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

import {
  googleKanitindanUrunSayfasiSec,
  kayitliFaturaKatalogunuUygula,
} from "@/lib/faturaUrunHazirlama";
import { googleFaturaInteractionDurumOku } from "@/lib/faturaPriz";
import ProductCatalog, { CatalogProductImage } from "@/app/v/[slug]/ProductCatalog";

function jsonResponse(veri: unknown, status = 200): Response {
  return new Response(JSON.stringify(veri), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Google Grounding ve Telif Kalkanı Sözleşmesi", () => {
  const originalApiKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-gemini-grounding-api-key";
  });

  afterEach(() => {
    process.env.GEMINI_API_KEY = originalApiKey;
  });

  it("arac kaniti olmayan veya kok ana sayfa olan official_product_url kesinlikle null yapilir; google_search adimi calistiginda CDN ve // gorseller korunur", async () => {
    const aracsizYanit = {
      id: "int_ungrounded_0",
      status: "completed",
      steps: [
        {
          type: "model_output",
          content: [
            {
              type: "text",
              text: JSON.stringify({
                subtotal_amount: null,
                vat_amount: null,
                total_amount: null,
                items: [
                  {
                    row_id: "1",
                    title: "Vestel Smart TV",
                    brand: "Vestel",
                    model: "55UA9600",
                    barcode: null,
                    variant: null,
                    size: null,
                    quantity: 1,
                    unit: "adet",
                    unit_price: 15000,
                    category: "TV",
                    short_description: "4K TV",
                    official_domain: "vestel.com.tr",
                    official_product_url: "https://www.vestel.com.tr/olmayan-sayfa",
                    selected_image_url: "https://www.vestel.com.tr/tv.jpg",
                    image_urls: ["https://www.vestel.com.tr/tv.jpg"],
                  },
                ],
              }),
            },
          ],
        },
      ],
    };

    const aracsizSonuc = await googleFaturaInteractionDurumOku(
      "int_ungrounded_0",
      vi.fn(async () => jsonResponse(aracsizYanit)) as unknown as typeof fetch,
    );
    expect(aracsizSonuc.durum).toBe("completed");
    if (aracsizSonuc.durum === "completed") {
      expect(aracsizSonuc.kartlar[0].official_product_url).toBeNull();
      expect(aracsizSonuc.kartlar[0].image_urls).toEqual(["https://www.vestel.com.tr/tv.jpg"]);
    }

    const searchVeAnaSayfaYanit = {
      id: "int_search_tutku_1",
      status: "completed",
      steps: [
        {
          type: "google_search_call",
          arguments: { queries: ["Tutku TEC0135", "Tutku 0135 termal tayt"] },
        },
        {
          type: "google_search_result",
          result: { search_suggestions: "tutku 0135 erkek cocuk termal tayt" },
        },
        {
          type: "url_context_result",
          result: [
            { url: "https://sehermensucat.com/ter0125-tahmini-404", status: "error" },
          ],
        },
        {
          type: "model_output",
          content: [
            {
              type: "text",
              text: JSON.stringify({
                subtotal_amount: 3613,
                vat_amount: 361.3,
                total_amount: 3974.3,
                items: [
                  {
                    row_id: "1",
                    title: "Tutku Çocuk Erkek Termal Tayt Siyah 5-7 Yaş",
                    brand: "Tutku",
                    model: "TEC0135",
                    barcode: null,
                    variant: "750 Siyah",
                    size: "5-7 Yaş",
                    quantity: 1,
                    unit: "adet",
                    unit_price: 87,
                    category: "Termal İç Giyim",
                    short_description: "Çocuk erkek termal tayt",
                    official_domain: "tutkuonline.com",
                    official_product_url: "https://www.tutkuonline.com/urun/tutku-0135-erkek-cocuk-termal-tayt",
                    selected_image_url: "//www.tutkuonline.com/idea/qt/58/myassets/products/639/tutku-0135.jpg?revision=1791447577",
                    image_urls: [
                      "//www.tutkuonline.com/idea/qt/58/myassets/products/639/tutku-0135.jpg?revision=1791447577",
                      "https://cdn.ideacdn.net/products/639/tutku-0135-ek.jpg",
                    ],
                  },
                  {
                    row_id: "2",
                    title: "Vestel Ana Sayfa Denemesi",
                    brand: "Vestel",
                    model: "50UA9600",
                    barcode: null,
                    variant: null,
                    size: null,
                    quantity: 1,
                    unit: "adet",
                    unit_price: 13000,
                    category: "TV",
                    short_description: "4K TV",
                    official_domain: "vestel.com.tr",
                    official_product_url: "https://www.vestel.com.tr/",
                    selected_image_url: "https://www.vestel.com.tr/logo.png",
                    image_urls: ["https://www.vestel.com.tr/logo.png"],
                  },
                ],
              }),
            },
          ],
        },
      ],
    };

    const sonuc = await googleFaturaInteractionDurumOku(
      "int_search_tutku_1",
      vi.fn(async () => jsonResponse(searchVeAnaSayfaYanit)) as unknown as typeof fetch,
    );
    expect(sonuc.durum).toBe("completed");
    if (sonuc.durum === "completed") {
      expect(sonuc.malBedeli).toBe(3613);
      expect(sonuc.kdvTutari).toBe(361.3);
      expect(sonuc.belgeToplami).toBe(3974.3);
      expect(sonuc.kartlar[0].official_product_url).toBe(
        "https://www.tutkuonline.com/urun/tutku-0135-erkek-cocuk-termal-tayt",
      );
      expect(sonuc.kartlar[0].selected_image_url).toBe(
        "https://www.tutkuonline.com/idea/qt/58/myassets/products/639/tutku-0135.jpg?revision=1791447577",
      );
      expect(sonuc.kartlar[0].image_urls).toEqual([
        "https://www.tutkuonline.com/idea/qt/58/myassets/products/639/tutku-0135.jpg?revision=1791447577",
        "https://cdn.ideacdn.net/products/639/tutku-0135-ek.jpg",
      ]);
      expect(sonuc.kartlar[1].official_product_url).toBeNull();
      expect(sonuc.kartlar[1].image_urls).toEqual(["https://www.vestel.com.tr/logo.png"]);
    }

    expect(
      googleKanitindanUrunSayfasiSec({
        adaySayfa: "https://www.karaca.com/urun/karaca-hatir-hups-kirmizi-turk-kahve-makinesi",
        aracKanitiVar: true,
        hataliUrller: ["https://www.karaca.com/urun/karaca-hatir-hups-kirmizi-turk-kahve-makinesi"],
      }),
    ).toBe("https://www.karaca.com/urun/karaca-hatir-hups-kirmizi-turk-kahve-makinesi");

    expect(
      googleKanitindanUrunSayfasiSec({
        adaySayfa: "https://www.vestel.com.tr/vestel-smart-tv",
        tumKanitUrlleri: ["https://www.vestel.com.tr/vestel-smart-tv"],
      }),
    ).toBe("https://www.vestel.com.tr/vestel-smart-tv");
  });

  it("telif kalkanı vitrin testi: genel vitrinde telif kalkanı, esnafta tam görsel açılır", () => {
    const consumerMarkup = renderToStaticMarkup(
      createElement(CatalogProductImage, {
        src: "https://cdn.uretici.com/telifli-resim.jpg",
        alt: "Telifli Ürün",
        gorselIzinBekliyor: true,
        isOwner: false,
      }),
    );

    expect(consumerMarkup).toContain("Fotoğraf üreticide");
    expect(consumerMarkup).toContain("Telif onayı bekleniyor");
    expect(consumerMarkup).not.toContain("telifli-resim.jpg");
    expect(consumerMarkup).not.toContain("<img");

    const ownerMarkup = renderToStaticMarkup(
      createElement(CatalogProductImage, {
        src: "https://cdn.uretici.com/telifli-resim.jpg",
        alt: "Telifli Ürün",
        gorselIzinBekliyor: true,
        isOwner: true,
      }),
    );

    expect(ownerMarkup).not.toContain("Fotoğraf üreticide");
    expect(ownerMarkup).toContain("telifli-resim.jpg");

    const regularMarkup = renderToStaticMarkup(
      createElement(CatalogProductImage, {
        src: "https://cdn.uretici.com/izinli-resim.jpg",
        alt: "İzinli Ürün",
        gorselIzinBekliyor: false,
        isOwner: false,
      }),
    );

    expect(regularMarkup).not.toContain("Fotoğraf üreticide");
    expect(regularMarkup).toContain("izinli-resim.jpg");
  });

  it("kayitliFaturaKatalogunuUygula gizli senkron ag cagrisi yapmadan kayitli Google katalog gorsellerini satir.izinliGorseller kumesine ekler ve denied olani reddeder", async () => {
    const girdi: HazirUrunGirdisi = {
      name: "Vestel TV",
      description: "",
      priceText: "",
      priceAmount: null,
      categoryId: "",
      stockStatus: "Stokta",
      stockQuantity: 1,
      brand: "Vestel",
      barcode: null,
      variants: [],
      imageUrls: [],
      metadata: { attributes: [] },
    };

    const satir: DogrulanmisSatir = {
      satirId: "satir-1",
      sonuc: "kanitli",
      urunId: null,
      izinliGorseller: new Set<string>(),
      gorselHakDurumlari: new Map([
        ["https://www.vestel.com.tr/media/tv-yasakli.jpg", "denied"],
      ]),
      katalog: {
        resmiAd: "Vestel 55UA9600 Smart TV",
        marka: "Vestel",
        kaynak: "https://www.vestel.com.tr/tv",
        aciklama: "4K Smart TV",
        selected_image_url: "https://www.vestel.com.tr/media/tv-1.jpg",
        gorseller: [
          "https://www.vestel.com.tr/media/tv-2.webp",
          "https://www.vestel.com.tr/media/tv-yasakli.jpg",
        ],
      },
      alisBirimFiyati: null,
      varyant: "",
      beden: "",
      urunAdi: "Vestel 55UA9600",
      marka: "Vestel",
      resmiAlanAdi: "vestel.com.tr",
    };

    const hata = await kayitliFaturaKatalogunuUygula({
      admin: {} as SupabaseClient,
      storeId: "store-1",
      editToken: "token-1",
      girdi,
      satir,
      kategoriOnbellegi: new Map(),
    });

    expect(hata).toBeNull();
    expect(satir.izinliGorseller.has("https://www.vestel.com.tr/media/tv-1.jpg")).toBe(true);
    expect(satir.izinliGorseller.has("https://www.vestel.com.tr/media/tv-2.webp")).toBe(true);
    expect(satir.izinliGorseller.has("https://www.vestel.com.tr/media/tv-yasakli.jpg")).toBe(false);
    expect(girdi.imageUrls).toContain("https://www.vestel.com.tr/media/tv-1.jpg");
    expect(girdi.imageUrls).toContain("https://www.vestel.com.tr/media/tv-2.webp");
  });

  it("kayitliFaturaKatalogunuUygula kok ana sayfa kaynagi kanitli satirda eksik kaynak olarak reddeder", async () => {
    const girdi: HazirUrunGirdisi = {
      name: "Bosch TWK7203 Su Isıtıcı",
      description: "",
      priceText: "",
      priceAmount: null,
      categoryId: "",
      stockStatus: "Stokta",
      stockQuantity: 1,
      brand: "Bosch",
      barcode: null,
      variants: [],
      imageUrls: [],
      metadata: { attributes: [] },
    };

    const anaSayfaSatir: DogrulanmisSatir = {
      satirId: "satir-kok-1",
      sonuc: "kanitli",
      urunId: null,
      izinliGorseller: new Set<string>(),
      katalog: {
        resmiAd: "Bosch TWK7203",
        kaynak: "https://www.bosch-home.com.tr/",
      },
      alisBirimFiyati: null,
      varyant: "",
      beden: "",
      urunAdi: "Bosch TWK7203",
      marka: "Bosch",
      resmiAlanAdi: null,
    };

    const hata = await kayitliFaturaKatalogunuUygula({
      admin: {} as SupabaseClient,
      storeId: "store-1",
      editToken: "token-1",
      girdi,
      satir: anaSayfaSatir,
      kategoriOnbellegi: new Map(),
    });

    expect(hata).toBe("Kayıtlı resmî ürün kaynağı eksik; yeniden eşleştir.");
  });

  it("ProductCatalog tuketiciye isVisible=false urunu gizler, esnafa tum urunleri ve gorselleri gosterir", () => {
    const products = [
      {
        id: "p-hidden",
        slug: "gizli-urun",
        name: "Gizli Fatura Ürünü",
        imageUrls: ["https://cdn.uretici.com/gizli.jpg"],
        isVisible: false,
        gorselIzinBekliyor: true,
        source: "luna_invoice",
      },
      {
        id: "p-visible-shielded",
        slug: "gorunur-kalkanli",
        name: "Görünür Kalkanlı Ürün",
        imageUrls: ["https://cdn.uretici.com/kalkanli.jpg"],
        isVisible: true,
        gorselIzinBekliyor: true,
        source: "luna_invoice",
      },
    ];

    const consumerHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        products,
        categoryMap: [],
        isOwner: false,
        isOwnerMode: false,
      }),
    );

    expect(consumerHtml).not.toContain("Gizli Fatura Ürünü");
    expect(consumerHtml).not.toContain("gizli.jpg");
    expect(consumerHtml).toContain("Görünür Kalkanlı Ürün");
    expect(consumerHtml).toContain("Fotoğraf üreticide");
    expect(consumerHtml).not.toContain("kalkanli.jpg");

    const ownerHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-magaza",
        storeName: "Örnek Mağaza",
        products,
        categoryMap: [],
        isOwner: true,
        isOwnerMode: false,
      }),
    );

    expect(ownerHtml).toContain("Gizli Fatura Ürünü");
    expect(ownerHtml).toContain("gizli.jpg");
    expect(ownerHtml).toContain("Görünür Kalkanlı Ürün");
    expect(ownerHtml).toContain("kalkanli.jpg");
    expect(ownerHtml).not.toContain("Fotoğraf üreticide");
  });
});

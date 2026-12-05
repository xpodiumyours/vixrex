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

  it("Google kanitinda yer almayan veya kok ana sayfa olan official_product_url kesinlikle null yapilir", async () => {
    const kanitsizYanit = {
      id: "int_ungrounded_1",
      status: "completed",
      steps: [
        {
          type: "url_context_result",
          result: [{ url: "https://www.vestel.com.tr/", status: "success" }],
        },
        {
          type: "model_output",
          content: [
            {
              type: "text",
              text: JSON.stringify({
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
                    selected_image_url: null,
                    image_urls: [],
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
                    selected_image_url: null,
                    image_urls: [],
                  },
                ],
              }),
            },
          ],
        },
      ],
    };

    const sonuc = await googleFaturaInteractionDurumOku(
      "int_ungrounded_1",
      vi.fn(async () => jsonResponse(kanitsizYanit)) as unknown as typeof fetch,
    );
    expect(sonuc.durum).toBe("completed");
    if (sonuc.durum === "completed") {
      expect(sonuc.kartlar[0].official_product_url).toBeNull();
      expect(sonuc.kartlar[1].official_product_url).toBeNull();
    }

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

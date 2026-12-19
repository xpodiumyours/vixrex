import { describe, expect, it } from "vitest";
import {
  buildFaqPageJsonLd,
  buildProductAeoFaqItems,
  buildWebPageSpeakableJsonLd,
  buildYerelMarkaAeoFaqItems,
} from "../seoAeoFaq";

describe("seoAeoFaq JSON-LD builders", () => {
  it("FAQPage ve SpeakableSpecification alanlarini dogru kurar", () => {
    const faq = buildFaqPageJsonLd({
      pageUrl: "https://vixrex.com/yardim",
      pageName: "Vixrex Yardım",
      items: [{ question: "Soru?", answer: "Cevap." }],
    });
    const page = buildWebPageSpeakableJsonLd({
      pageUrl: "https://vixrex.com/yardim",
      name: "Vixrex Yardım",
      description: "Açıklama",
      speakableCssSelectors: ["h1", "#sss-baslik"],
    });

    expect(faq["@type"]).toBe("FAQPage");
    expect(faq.mainEntity).toEqual([
      {
        "@type": "Question",
        name: "Soru?",
        acceptedAnswer: { "@type": "Answer", text: "Cevap." },
      },
    ]);
    expect(page.speakable).toEqual({
      "@type": "SpeakableSpecification",
      cssSelector: ["h1", "#sss-baslik"],
    });
  });

  it("bos speakable secicilerinde speakable alani eklemez", () => {
    const page = buildWebPageSpeakableJsonLd({
      pageUrl: "https://vixrex.com/x",
      name: "X",
      description: "D",
      speakableCssSelectors: ["", "   "],
    });

    expect("speakable" in page).toBe(false);
  });
});

describe("buildProductAeoFaqItems", () => {
  it("gercek veriyle fiyat, stok ve adres sorularini uretir", () => {
    const items = buildProductAeoFaqItems({
      productName: "Deri Ceket",
      storeName: "Moda Butik",
      priceText: "1.250 TL",
      isService: false,
      isOutOfStock: false,
      cartEnabled: true,
      variantLabels: ["Beden: S, M, L"],
      addressText: "Moda Mah. No:1 Kadıköy, İstanbul",
      mapsUrl: "https://maps.example.com",
    });

    expect(items).toHaveLength(3);
    expect(items[0]).toEqual({
      question: "Deri Ceket hangi mağazada satılıyor ve fiyatı nedir?",
      answer: "Deri Ceket, Moda Butik mağazasında 1.250 TL fiyatla listelenmektedir.",
    });
    expect(items[1].question).toContain("stok ve rafta ayırtma durumu");
    expect(items[1].answer).toContain("şu an stokta görünüyor");
    expect(items[1].answer).toContain("2 saatliğine rafta ayırtma talebi oluşturulabilir");
    expect(items[1].answer).toContain("Seçilebilir seçenekler: Beden: S, M, L.");
    expect(items[2].answer).toContain("Moda Mah. No:1 Kadıköy, İstanbul");
    expect(items[2].answer).toContain("Yol tarifi bağlantısı ürün sayfasında yer alır.");
  });

  it("fiyat yoksa fiyat sorusunu uretmez ama magaza sorusu kalir", () => {
    const items = buildProductAeoFaqItems({
      productName: "Deri Ceket",
      storeName: "Moda Butik",
      priceText: "",
      isService: false,
      isOutOfStock: false,
      cartEnabled: true,
      variantLabels: [],
      addressText: "",
      mapsUrl: null,
    });

    expect(items.map((item) => item.question)).toEqual([
      "Deri Ceket hangi mağazada satılıyor?",
      "Deri Ceket için mağaza stok ve rafta ayırtma durumu nedir?",
    ]);
    expect(items[0].answer).not.toContain("fiyatla");
  });

  it("tukendi urunde rafta ayirtma vaadi uretmez", () => {
    const items = buildProductAeoFaqItems({
      productName: "Deri Ceket",
      storeName: "Moda Butik",
      priceText: "1.250 TL",
      isService: false,
      isOutOfStock: true,
      cartEnabled: false,
      variantLabels: ["Beden: M"],
      addressText: "Kadıköy, İstanbul",
      mapsUrl: null,
    });

    const stokSorusu = items.find((item) => item.question.includes("stok ve rafta ayırtma durumu"));
    expect(stokSorusu?.answer).toContain("şu an tükendi görünüyor");
    expect(stokSorusu?.answer).not.toContain("rafta ayırtma talebi oluşturulabilir");
  });

  it("hizmet veya eksik temel veri varsa bos veya kisitli sonuc doner", () => {
    const items = buildProductAeoFaqItems({
      productName: "",
      storeName: "",
      priceText: "100 TL",
      isService: true,
      isOutOfStock: false,
      cartEnabled: false,
      variantLabels: [],
      addressText: "",
      mapsUrl: null,
    });

    expect(items).toEqual([]);
  });

  it("hizmet urununde stok ve rafta ayirtma sorusu uretmez", () => {
    const items = buildProductAeoFaqItems({
      productName: "Cilt Bakımı",
      storeName: "Luna Güzellik",
      priceText: "750 TL",
      isService: true,
      isOutOfStock: false,
      cartEnabled: false,
      variantLabels: [],
      addressText: "Moda, Kadıköy",
      mapsUrl: null,
    });

    expect(items.map((item) => item.question)).toEqual([
      "Cilt Bakımı hangi mağazada satılıyor ve fiyatı nedir?",
      "Luna Güzellik mağazasının adresi ve konumu nedir?",
    ]);
    expect(items.some((item) => item.answer.includes("rafta ayırtma"))).toBe(false);
  });
});

describe("buildYerelMarkaAeoFaqItems", () => {
  it("magaza, urun ve fiyat araligindan cevaplari uretir", () => {
    const items = buildYerelMarkaAeoFaqItems({
      ilceAdi: "Kadıköy",
      markaAdi: "Nike",
      magazaAdlari: ["Spor Market", "Adım Spor"],
      toplamUrun: 12,
      minFiyatText: "900 TL",
      maxFiyatText: "4.500 TL",
    });

    expect(items).toHaveLength(2);
    expect(items[0].question).toBe("Kadıköy bölgesinde Nike ürünleri hangi mağazalarda bulunuyor?");
    expect(items[0].answer).toContain("2 mağazada toplam 12 aktif ürünle");
    expect(items[0].answer).toContain("Spor Market, Adım Spor");
    expect(items[1].answer).toContain("900 TL - 4.500 TL");
  });

  it("tek fiyat varsa aralik yerine tek fiyat yazar", () => {
    const items = buildYerelMarkaAeoFaqItems({
      ilceAdi: "Kadıköy",
      markaAdi: "Nike",
      magazaAdlari: ["Spor Market"],
      toplamUrun: 1,
      minFiyatText: "900 TL",
      maxFiyatText: "900 TL",
    });

    expect(items[1].answer).toContain("Görünen fiyat 900 TL seviyesindedir.");
    expect(items[1].answer).not.toContain(" - ");
  });

  it("magaza veya urun yoksa soru uretmez", () => {
    const items = buildYerelMarkaAeoFaqItems({
      ilceAdi: "Kadıköy",
      markaAdi: "Nike",
      magazaAdlari: [],
      toplamUrun: 0,
      minFiyatText: null,
      maxFiyatText: null,
    });

    expect(items).toEqual([]);
  });
});

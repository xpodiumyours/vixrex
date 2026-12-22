import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const hookState = vi.hoisted(() => ({ index: 0, values: {} as Record<number, unknown> }));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      const idx = hookState.index++;
      return actual.useState(Object.hasOwn(hookState.values, idx) ? hookState.values[idx] : initial);
    },
  };
});

import {
  OwnerProductManager,
  URUN_TASLAK_KALDI_MESAJI,
  URUN_VITRINDE_GORUNUYOR_MESAJI,
  URUN_YAYINLANAMADI_MESAJI,
  YAYIN_KAYDI_ALINDI_MESAJI,
  kartBedenDokumuCikar,
  kartSatisFiyatiHazirla,
  kartStokAdimiHesapla,
  topluYayinSonucMesaji,
  urunlereAlisKariUygula,
  type OwnerProduct,
} from "@/components/owner/OwnerProductManager";
import InvoiceToProducts from "@/components/owner/InvoiceToProducts";

const KATEGORILER = [
  { id: "cat-1", name: "Elektronik", product_template_key: "generic" },
  { id: "cat-2", name: "Danismanlik", product_template_key: "service" },
];

const FATURA_URUNU: OwnerProduct = {
  id: "p-taslak",
  slug: "taslak-urun",
  name: "Taslak Kulaklik",
  description: "Aciklama",
  price_text: "499 TL",
  image_urls: ["https://example.com/a.jpg"],
  category_id: "cat-1",
  stock_status: "Mevcut",
  stock_quantity: 0,
  is_visible: false,
  source_type: "invoice",
  product_categories: { name: "Elektronik", product_template_key: "generic" },
};

const MANUEL_URUN: OwnerProduct = {
  id: "p-yayin",
  slug: "yayin-urun",
  name: "Yayinda Hizmet",
  description: "Hizmet",
  price_text: "900 TL",
  image_urls: null,
  category_id: "cat-2",
  stock_status: "",
  stock_quantity: null,
  is_visible: true,
  source_type: "manual",
  product_categories: { name: "Danismanlik", product_template_key: "service" },
};

function renderKartYonetimi(
  products: OwnerProduct[],
  values: Record<number, unknown> = {},
  categories: Array<{ id: string; name: string; product_template_key?: string | null }> = KATEGORILER,
  alisFiyatlari?: Record<string, number>,
): string {
  hookState.index = 0;
  hookState.values = values;
  return renderToStaticMarkup(
    createElement(OwnerProductManager, {
      storeSlug: "test-vitrin",
      products,
      categories,
      alisFiyatlari,
      onRefresh: async () => {},
    }),
  );
}

describe("kartSatisFiyatiHazirla negatif uc durumlari", () => {
  it.each([
    "",
    "   ",
    "abc",
    "TL",
    "...",
    "0",
    "0,00 TL",
    "-50",
    "-12,50 TL",
    "TL -10",
    "12.34.56",
  ])("gecersiz veya sifir/negatif fiyati filtreler: %s", (giris) => {
    expect(kartSatisFiyatiHazirla(giris, "149,90 TL")).toEqual({
      gecerli: false,
      degisti: false,
      priceText: null,
    });
  });

  it("mevcut fiyatla ayni degerde gereksiz guncelleme tetiklemez", () => {
    expect(kartSatisFiyatiHazirla("  149,90 TL  ", "149,90 TL")).toEqual({
      gecerli: true,
      degisti: false,
      priceText: "149,90 TL",
    });
  });

  it("gecerli yeni fiyati kirpar ve degisikligi isaretler", () => {
    expect(kartSatisFiyatiHazirla("  249,90 TL ", "149,90 TL")).toEqual({
      gecerli: true,
      degisti: true,
      priceText: "249,90 TL",
    });
  });
});

describe("kartStokAdimiHesapla negatif uc durumlari", () => {
  it("stok sayisi 0 altina dusmez", () => {
    expect(kartStokAdimiHesapla(0, -1)).toBe(0);
    expect(kartStokAdimiHesapla(null, -1)).toBe(0);
    expect(kartStokAdimiHesapla(undefined, -5)).toBe(0);
    expect(kartStokAdimiHesapla(-4, -1)).toBe(0);
    expect(kartStokAdimiHesapla(2, -10)).toBe(0);
  });

  it("NaN ve sonsuz degerlerde guvenli taban degeri korur", () => {
    expect(kartStokAdimiHesapla(4, Number.NaN)).toBe(4);
    expect(kartStokAdimiHesapla(Number.NaN, 1)).toBe(1);
    expect(kartStokAdimiHesapla(Number.POSITIVE_INFINITY, -1)).toBe(0);
  });

  it("tam sayi artirma ve azaltma adimlarini dogru hesaplar", () => {
    expect(kartStokAdimiHesapla(0, 1)).toBe(1);
    expect(kartStokAdimiHesapla(5, -1)).toBe(4);
    expect(kartStokAdimiHesapla(5, 1)).toBe(6);
  });
});

describe("urunlereAlisKariUygula davranis ve negatif uc durumlari", () => {
  const fiyatsizTaslak: OwnerProduct = {
    ...FATURA_URUNU,
    id: "inv-fiyatsiz",
    is_visible: false,
    price_text: "",
  };
  const fiyatliTaslak: OwnerProduct = {
    ...FATURA_URUNU,
    id: "inv-fiyatli",
    is_visible: false,
    price_text: "250 TL",
  };
  const yayindaFatura: OwnerProduct = {
    ...FATURA_URUNU,
    id: "inv-yayinda",
    is_visible: true,
    price_text: "300 TL",
  };
  const manuelTaslak: OwnerProduct = {
    ...FATURA_URUNU,
    id: "man-taslak",
    source_type: "manual",
    is_visible: false,
    price_text: "",
  };

  it.each(["", "   ", "abc", "-1", "-30", "NaN"])(
    "gecersiz veya negatif kar yuzdesini reddeder: %s",
    (giris) => {
      const sonuc = urunlereAlisKariUygula({
        products: [fiyatsizTaslak],
        alisFiyatlari: { "inv-fiyatsiz": 100 },
        mevcutTaslaklar: { mevcut: "100" },
        karYuzdesi: giris,
      });
      expect(sonuc.guncellenenSayisi).toBe(0);
      expect(sonuc.hata).toContain("Geçerli bir kâr yüzdesi");
      expect(sonuc.yeniTaslaklar).toEqual({ mevcut: "100" });
    },
  );

  it("normal modda yalniz fiyatsiz fatura taslaklarina kar uygular, yayindaki veya fiyatli urune dokunmaz", () => {
    const sonuc = urunlereAlisKariUygula({
      products: [fiyatsizTaslak, fiyatliTaslak, yayindaFatura, manuelTaslak],
      alisFiyatlari: {
        "inv-fiyatsiz": 100,
        "inv-fiyatli": 100,
        "inv-yayinda": 100,
        "man-taslak": 100,
      },
      mevcutTaslaklar: {},
      karYuzdesi: "30",
    });

    expect(sonuc.hata).toBeNull();
    expect(sonuc.guncellenenSayisi).toBe(1);
    expect(sonuc.yeniTaslaklar).toEqual({
      "inv-fiyatsiz": "130,00",
    });
  });

  it("secili modda secilen fatura urunlerini gunceller, sifir veya negatif alis fiyatlarini atlar", () => {
    const sonuc = urunlereAlisKariUygula({
      products: [fiyatsizTaslak, fiyatliTaslak, yayindaFatura, manuelTaslak],
      alisFiyatlari: {
        "inv-fiyatsiz": 0,
        "inv-fiyatli": 85.5,
        "inv-yayinda": 200,
        "man-taslak": 90,
      },
      mevcutTaslaklar: {},
      karYuzdesi: "25,5",
      seciliIdler: new Set(["inv-fiyatsiz", "inv-fiyatli", "inv-yayinda", "man-taslak"]),
    });

    expect(sonuc.hata).toBeNull();
    expect(sonuc.guncellenenSayisi).toBe(2);
    expect(sonuc.yeniTaslaklar["inv-fiyatli"]).toBe("107,30");
    expect(sonuc.yeniTaslaklar["inv-yayinda"]).toBe("251,00");
    expect(sonuc.yeniTaslaklar["inv-fiyatsiz"]).toBeUndefined();
    expect(sonuc.yeniTaslaklar["man-taslak"]).toBeUndefined();
  });
});

describe("kartBedenDokumuCikar davranisi", () => {
  it("coklu beden ve adet bilgilerini cikarir, stoksuz tekil sablon varyantini gizler", () => {
    expect(
      kartBedenDokumuCikar([
        { id: "iv-m", options: { size: "M" }, stockQuantity: 6 },
        { id: "iv-l", options: { size: "L" }, stockQuantity: 12 },
      ]),
    ).toEqual([
      { id: "iv-m", etiket: "M", adet: 6 },
      { id: "iv-l", etiket: "L", adet: 12 },
    ]);

    expect(kartBedenDokumuCikar([{ id: "tek", options: { size: "Standart" } }])).toEqual([]);
    expect(kartBedenDokumuCikar(null)).toEqual([]);
  });
});

describe("OwnerProductManager kart ve fatura esitleme sozlesmesi", () => {
  it("ust aracta cift kategori filtresi ve yalniz taslaklar kutusu yerine tek seritte Alisa +% Uygula, Yayinla ve 4 durum hapi render eder", () => {
    const html = renderKartYonetimi([FATURA_URUNU, MANUEL_URUN]);

    expect(html).toContain("fatura-arac-karti");
    expect(html).toContain("Alışa");
    expect(html).toContain("+%");
    expect(html).toContain("Uygula");
    expect(html).toContain("Yayınla (1)");
    expect(html).toContain("Tümü (2)");
    expect(html).toContain("Yayında (1)");
    expect(html).toContain("Taslak (1)");
    expect(html).toContain("Kontrol (0)");
    expect(html).not.toContain('aria-label="Kategori filtresi"');
    expect(html).not.toContain("Tüm Kategoriler");
    expect(html).not.toContain("Yalnız taslaklar");
  });

  it("taslak fatura kartinda Alis ve Satis fiyati yan yana, kar orani, 1/3 galeri, katalog rozeti ve beden dokumu gosterir; manuel hizmet kartinda Alis kutusunu gizler", () => {
    const zenginFaturaKarti: OwnerProduct = {
      ...FATURA_URUNU,
      id: "p-tutku",
      name: "Tutku Erkek Likralı Boxer Siyah",
      brand: "Tutku",
      barcode: "8697423100114",
      price_text: "130 TL",
      stock_quantity: 18,
      image_urls: [
        "https://example.com/1.jpg",
        "https://example.com/2.jpg",
        "https://example.com/3.jpg",
      ],
      metadata: {
        lunaInvoice: true,
        manufacturerSource: {
          url: "https://www.sehermensucat.com.tr/urun/tutku-boxer",
          verificationStatus: "verified",
        },
      },
      variants: [
        { id: "iv-siyah-m", options: { color: "Siyah", size: "M" }, stockQuantity: 6 },
        { id: "iv-siyah-l", options: { color: "Siyah", size: "L" }, stockQuantity: 12 },
      ],
    };

    const html = renderKartYonetimi([zenginFaturaKarti, MANUEL_URUN], {}, KATEGORILER, {
      "p-tutku": 85,
    });

    expect(html).toContain("aspect-[16/11]");
    expect(html).toContain("1/3");
    expect(html).toContain('aria-label="Önceki fotoğraf"');
    expect(html).toContain('aria-label="Sonraki fotoğraf"');
    expect(html).toContain("Üretici Katalog Eşleşmesi · GTIN");
    expect(html).toContain('aria-label="Beden dağılımı"');
    expect(html).toContain("M:");
    expect(html).toContain("6 ad");
    expect(html).toContain("L:");
    expect(html).toContain("12 ad");
    expect(html).toContain("18 adet");
    expect(html).toContain("85,00 ₺");
    expect(html).toContain("+%53");
    expect((html.match(/fatura-alis-kutu/g) ?? []).length).toBe(1);
    expect(html).toContain("Fotoğraf bekliyor (Taslak)");
    expect(html).toContain("Satış fiyatı");
    expect(html).toContain("Stok");
    expect(html).toContain("Yayınla");
    expect(html).toContain("✓ Yayında");
    expect(html).toContain("⋮");
    expect(html).not.toContain("Dükkân açık adresini ekle");
  });

  it("fatura urununun acik secenek menusu islem ogelerini render eder", () => {
    const html = renderKartYonetimi([FATURA_URUNU], { 24: FATURA_URUNU.id });

    expect(html).toContain('role="menu"');
    expect(html).toContain("Fatura Detayı");
    expect(html).toContain("Başlık &amp; Açıklama");
    expect(html).toContain("Ürünü Sil");
  });

  it("coklu ve filtresiz kartlar suruklenebilir; etkilesim kontrolleri surukleme yuzeyinin icinde render edilir", () => {
    const html = renderKartYonetimi([FATURA_URUNU, MANUEL_URUN]);

    expect(html).toContain('draggable="true"');
    expect(html).toContain("cursor-grab");
    expect(html).toContain('id="kart-fiyat-p-taslak"');
    expect(html).toContain('aria-label="Taslak Kulaklik stoğu azalt"');
    expect(html).toContain('aria-haspopup="menu"');
  });

  it("secim modunda surukleme kapanir ve kart secim kutusuna donusur", () => {
    const html = renderKartYonetimi([FATURA_URUNU, MANUEL_URUN], { 11: true });

    expect(html).not.toContain('draggable="true"');
    expect(html).toContain("Bu ürünü seç");
  });

  it("yalniz fotografsiz urun kartinda aspect-[16/11] yerine kompakt serit ve Duzenle butonu gosterir", () => {
    const html = renderKartYonetimi([MANUEL_URUN]);

    expect(html).not.toContain("aspect-[16/11]");
    expect(html).toContain("min-h-[72px]");
    expect(html).toContain("Fotoğraf bekliyor (Taslak)");
    expect(html).toContain("Düzenle");
    expect(html).not.toContain("Üretici firmanın dijital kataloğu bulunamadığı için otomatik fotoğraf eklenmedi (müşterilere gizli). Düzenle düğmesinden telefonunuzla fotoğraf ekleyerek yayına alabilirsiniz.");
  });

  it("fotografsiz fiziksel urun kartinda eksik gorsel uyarisi ve Duzenle butonu gosterir", () => {
    const html = renderKartYonetimi([{ ...FATURA_URUNU, image_urls: null }]);

    expect(html).toContain("min-h-[72px]");
    expect(html).toContain("Fotoğraf bekliyor (Taslak)");
    expect(html).toContain("Düzenle");
    expect(html).toContain("Üretici firmanın dijital kataloğu bulunamadığı için otomatik fotoğraf eklenmedi (müşterilere gizli). Düzenle düğmesinden telefonunuzla fotoğraf ekleyerek yayına alabilirsiniz.");
  });

  it("hizmet urununde stok butonlari ve alis kutusu gizlenir, fiyat birimi ve yayinda rozeti gosterilir", () => {
    const html = renderKartYonetimi([MANUEL_URUN]);

    expect(html).not.toContain("stoğu azalt");
    expect(html).not.toContain("stoğu artır");
    expect(html).not.toContain("fatura-alis-kutu");
    expect(html).toContain("900 TL");
    expect(html).toContain("✓ Yayında");
  });

  it("secim modunda fiyat, stok ve yayin aksiyon satiri gizlenir", () => {
    const html = renderKartYonetimi([FATURA_URUNU, MANUEL_URUN], { 11: true });

    expect(html).not.toContain("kart-fiyat-");
    expect(html).not.toContain("stoğu azalt");
    expect(html).not.toContain("Yayınla");
    expect(html).not.toContain("✓ Yayında");
  });

  it("birim iceren fiyatta ekstra TL simgesi render edilmez ve yeni kapsayici siniflari bulunur", () => {
    const htmlBirimli = renderKartYonetimi([{ ...FATURA_URUNU, price_text: "325 TL" }]);
    const htmlBirimsiz = renderKartYonetimi([{ ...FATURA_URUNU, price_text: "325" }]);

    expect(htmlBirimli).not.toContain(">₺<");
    expect(htmlBirimsiz).toContain(">₺<");
    expect(htmlBirimli).toContain("min-h-[36px]");
    expect(htmlBirimli).toContain("minmax(min(100%,280px),1fr)");
  });
});

describe("InvoiceToProducts okunuyor okuma ekrani", () => {
  it("belge gelmeden 3D sahneyi, canli akis panelini, sure sayacini ve asama metnini gosterir", () => {
    hookState.index = 0;
    hookState.values = {
      0: "okunuyor",
      1: null,
    };

    const html = renderToStaticMarkup(
      createElement(InvoiceToProducts, {
        storeSlug: "test-vitrin",
        onUploaded: async () => {},
      }),
    );

    expect(html).toContain("fatura-3d-tuval");
    expect(html).toContain("fatura-canli-akis");
    expect(html).toContain("fatura-sure-sayac");
    expect(html).toContain("00:00");
    expect(html).toContain("Aşama 1 / 2 · Fatura satırları okunuyor");
    expect(html).toContain("Arka Plana Al · İşine Devam Et");
    expect(html).toContain("Okunan Bilgiler");
    expect(html).toContain("Satırlar bekleniyor…");
    expect(html).not.toContain("fatura-faz-serit");
    expect(html).not.toContain("fatura-okuma-ring");
    expect(html).not.toContain("fatura-okuma-halka");
    expect(html).not.toContain("fatura-bekleme");
    expect(html).not.toContain("fatura-sayilar");
    expect(html).not.toContain("fatura-adim-ray");
    expect(html).not.toContain("fatura-hologram-kart");
    expect(html).not.toContain("fatura-sayac");
  });
});

describe("OwnerProductManager toplu yayin ve kart bazli kilit", () => {
  it("fiyatli hazir taslaklar varken ust seritte Yayinla (2) butonunu gosterir", () => {
    const html = renderKartYonetimi([
      { ...FATURA_URUNU, id: "d1", is_visible: false, price_text: "100 TL" },
      { ...FATURA_URUNU, id: "d2", is_visible: false, price_text: "200 TL" },
    ]);
    expect(html).toContain("Yayınla (2)");
  });

  it("taslak gorunumunde tek fiyatli taslakta Yayinla (1) butonunu gosterir", () => {
    const html = renderKartYonetimi(
      [{ ...FATURA_URUNU, id: "d1", is_visible: false, price_text: "100 TL" }],
      { 17: "taslak" },
    );
    expect(html).toContain("Yayınla (1)");
  });

  it("fiyatsiz taslagi toplu yayin sayisina dahil etmez ve Kontrol sayacina ekler", () => {
    const html = renderKartYonetimi([
      { ...FATURA_URUNU, id: "d1", is_visible: false, price_text: "100 TL" },
      { ...FATURA_URUNU, id: "d2", is_visible: false, price_text: "" },
    ]);
    expect(html).toContain("Yayınla (1)");
    expect(html).not.toContain("Yayınla (2)");
    expect(html).toContain("Kontrol (1)");
  });

  it("gorselsiz veya source_type invoice olmayan taslaklar toplu yayin sayacina girmez", () => {
    const html = renderKartYonetimi([
      { ...FATURA_URUNU, id: "d1", is_visible: false, price_text: "100 TL", image_urls: [] },
      { ...FATURA_URUNU, id: "d2", is_visible: false, price_text: "100 TL", source_type: "manual" },
      { ...FATURA_URUNU, id: "d3", is_visible: false, price_text: "100 TL" },
      { ...FATURA_URUNU, id: "d4", is_visible: false, price_text: "100 TL" },
    ]);
    expect(html).toContain("Yayınla (2)");
    expect(html).not.toContain("Yayınla (4)");
  });

  it("fiyatTaslaklari girilmis taslakla toplu yayin sayacina girer", () => {
    const html = renderKartYonetimi(
      [
        { ...FATURA_URUNU, id: "d1", is_visible: false, price_text: "" },
        { ...FATURA_URUNU, id: "d2", is_visible: false, price_text: "100 TL" },
      ],
      { 21: { d1: "250 TL" } },
    );
    expect(html).toContain("Yayınla (2)");
  });

  it("bir kart yayinlanirken diger kartin yayinla butonu tiklanabilir kalir", () => {
    const html = renderKartYonetimi(
      [
        { ...FATURA_URUNU, id: "d1", is_visible: false, price_text: "100 TL" },
        { ...FATURA_URUNU, id: "d2", is_visible: false, price_text: "200 TL" },
        { ...FATURA_URUNU, id: "d3", is_visible: false, price_text: "300 TL" },
      ],
      { 19: new Set(["d1"]) },
    );
    expect(html).toContain("Yayınlanıyor…");
    const yayinlaSayisi = (html.match(/>Yayınla</g) ?? []).length;
    expect(yayinlaSayisi).toBe(2);
  });
});

describe("topluYayinSonucMesaji gercek davranisi", () => {
  it("tam basarisizlikta sunucu hata mesajini ezilmeden korur", () => {
    expect(
      topluYayinSonucMesaji({ basarili: 0, basarisiz: 2, ilkHataMesaji: "Görsel doğrulanamadı" }),
    ).toBe("Görsel doğrulanamadı");
  });

  it("kismi basarida sayilari ve ilk hatayi temiz Turkce UTF-8 ile dondurur", () => {
    const mesaj = topluYayinSonucMesaji({
      basarili: 4,
      basarisiz: 2,
      ilkHataMesaji: "Fiyat eksik",
    });
    expect(mesaj).toBe("4 ürün yayınlandı, 2 ürün yayınlanamadı: Fiyat eksik");
    expect(mesaj).toContain("ü");
    expect(mesaj).not.toContain("?");
  });

  it("varsayilan yayin durum metinleri temiz Turkce UTF-8 tutar", () => {
    expect(URUN_YAYINLANAMADI_MESAJI).toBe("Ürün yayınlanamadı. Tekrar dene.");
    expect(URUN_TASLAK_KALDI_MESAJI).toBe("Ürün taslak kaldı.");
    expect(URUN_VITRINDE_GORUNUYOR_MESAJI).toBe("Ürün vitrinde görünüyor.");
    expect(YAYIN_KAYDI_ALINDI_MESAJI).toBe("Yayın kaydı alındı. Tüketici görünümü doğrulanamadı.");
    for (const mesaj of [
      URUN_YAYINLANAMADI_MESAJI,
      URUN_TASLAK_KALDI_MESAJI,
      URUN_VITRINDE_GORUNUYOR_MESAJI,
      YAYIN_KAYDI_ALINDI_MESAJI,
    ]) {
      expect(mesaj).not.toContain("?");
    }
    const tumMetin = [
      URUN_YAYINLANAMADI_MESAJI,
      URUN_TASLAK_KALDI_MESAJI,
      URUN_VITRINDE_GORUNUYOR_MESAJI,
      YAYIN_KAYDI_ALINDI_MESAJI,
    ].join(" ");
    for (const karakter of ["ü", "ğ", "ı", "ö"]) {
      expect(tumMetin).toContain(karakter);
    }
  });
});

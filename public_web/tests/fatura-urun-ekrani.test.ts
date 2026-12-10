import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ index: 0, values: {} as Record<number, unknown> }));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      const index = state.index++;
      return actual.useState(Object.hasOwn(state.values, index) ? state.values[index] : initial);
    },
  };
});

import InvoiceToProducts, { faturaSatiriDurumunuHazirla, fiyatiGirilenKartlariYayinlaAkisi } from "@/components/owner/InvoiceToProducts";
import { kartDegerlendir } from "@/lib/faturaKartDurumu";
import { FaturaCanliAkisPaneli } from "@/components/owner/FaturaCanliAkisPaneli";
import { FaturaDetayCekmecesi } from "@/components/owner/FaturaDetayCekmecesi";
import type { EslesmisFaturaSatiri } from "@/lib/faturaEslestir";
import type { ProductAttributeValue } from "@/lib/productRichData";
import { faturaKatalogMetadatasi } from "@/lib/faturaUrunIcerigi";
import { buildProductDetailFacts } from "@/lib/productCardPresentation";

const cases: Array<{
  sector: string;
  row: EslesmisFaturaSatiri;
  visible: string[];
}> = [
  {
    sector: "Gıda",
    row: {
      hamSatir: "Örnek gıda ürünü",
      model: "",
      ad: "Örnek gıda ürünü",
      barkod: "",
      varyant: "",
      beden: "",
      marka: "Test Gıda Üreticisi",
      adet: 2,
      birim: "adet",
      alisBirimFiyat: null,
      satirToplam: null,
      guven: 1,
      sonuc: "eksik",
      katalog: {
        firma: "",
        kaynakFirma: "Test Gıda Üreticisi",
        uretici: "Test Gıda Üreticisi",
        gramaj: "175 g",
        dogrulamaDurumu: "? Belirsiz",
        dayanak: "ad",
        resmiAd: "Örnek gıda ürünü",
        marka: "Test Gıda Üreticisi",
        aciklama: "",
        gorseller: [],
        gorselAdaylari: [],
        kaynak: "https://manufacturer.example/food",
        ozellikler: [
          { key: "ingredients", label: "İçindekiler", value: "Örnek içerik" },
          { key: "energy", label: "Enerji", value: 125, unit: "kcal" },
          { key: "allergens", label: "Alerjenler", value: ["Buğday", "Süt"] },
        ] as ProductAttributeValue[],
      },
    },
    visible: ["175 g", "Test Gıda Üreticisi", "Örnek içerik", "125 kcal", "Buğday, Süt"],
  },
  {
    sector: "Tekstil",
    row: {
      hamSatir: "Örnek tekstil ürünü",
      model: "",
      ad: "Örnek tekstil ürünü",
      barkod: "",
      varyant: "Lacivert",
      beden: "L",
      marka: "Test Tekstil Üreticisi",
      adet: 2,
      birim: "adet",
      alisBirimFiyat: null,
      satirToplam: null,
      guven: 1,
      sonuc: "eksik",
      katalog: {
        firma: "",
        kaynakFirma: "Test Tekstil Üreticisi",
        uretici: "Test Tekstil Üreticisi",
        beden: "L",
        varyant: "Lacivert",
        dogrulamaDurumu: "? Belirsiz",
        dayanak: "ad",
        resmiAd: "Örnek tekstil ürünü",
        marka: "Test Tekstil Üreticisi",
        aciklama: "",
        gorseller: [],
        gorselAdaylari: [],
        kaynak: "https://manufacturer.example/textile",
        ozellikler: [
          { key: "fabric", label: "Kumaş içeriği", value: "%100 pamuk (örnek)" },
          { key: "care", label: "Yıkama / bakım", value: "Örnek kaynak bakım bilgisi" },
          { key: "fit", label: "Kesim", value: "Regular (örnek)" },
        ] as ProductAttributeValue[],
      },
    },
    visible: ["Test Tekstil Üreticisi", "%100 pamuk (örnek)", "Örnek kaynak bakım bilgisi", "Lacivert", "Beden"],
  },
];

function akisEkrani(adim: string, satirlar: unknown[], sonuc?: unknown, beklemeAsamasi?: string) {
  state.index = 0;
  state.values = {
    0: adim,
    1: null,
    2: satirlar,
    ...(sonuc ? { 6: sonuc } : {}),
    ...(beklemeAsamasi ? { 13: beklemeAsamasi } : {}),
    14: { sayfa: 1, bayt: 1024, pdf: false },
  };
  return renderToStaticMarkup(createElement(InvoiceToProducts, {
    storeSlug: "offline-test", onUploaded: async () => {},
  }));
}

function ornekKart() {
  return faturaSatiriDurumunuHazirla(cases[0].row, "");
}

it("fiyatı yazılmış kart açık onay verilmeden hazır sayılmaz", () => {
  const kart = { ...ornekKart(), satisFiyati: "149,90" };
  const bekleyen = akisEkrani("urunler", [kart]);
  expect(bekleyen).toContain("0 / 1 hazır");
  expect(bekleyen).toContain('aria-pressed="false"');
  const onayli = akisEkrani("urunler", [{ ...kart, onayli: true }]);
  expect(onayli).toContain("1 / 1 hazır");
  expect(onayli).toContain('aria-pressed="true"');
  expect(onayli).toContain("onaylananlar taslak kaydedilir");
  expect(onayli).toContain("1 kartla devam et");
});

it("hazırlama ekranı 3D sahneyi, canlı akış panelini ve aşama metinlerini gösterir", () => {
  const html = akisEkrani("okunuyor", [{ ...ornekKart(), satirToplam: 100 }]);
  expect(html).toContain("fatura-3d-tuval");
  expect(html).toContain("fatura-canli-akis");
  expect(html).toContain("fatura-sure-sayac");
  expect(html).toContain("00:00");
  expect(html).toContain("Aşama 1 / 2 · Fatura satırları okunuyor");
  expect(html).toContain("Arka Plana Al · İşine Devam Et");
  expect(html).toContain("Satırlar bekleniyor…");
  expect(html).not.toContain("fatura-faz-serit");
  expect(html).toContain("Fatura okunuyor");
  expect(html).not.toContain("%12");
  expect(html).not.toContain("%89");
  expect(html).not.toContain("Test toptancı");
  expect(html).not.toContain("fatura-okuma-ring");
  expect(html).not.toContain("fatura-okuma-halka");
  expect(html).not.toContain("fatura-bekleme");
  expect(html).not.toContain("fatura-sayilar");
  expect(html).not.toContain("fatura-adim-ray");
  expect(html).not.toContain("fatura-tarama-belge");

  const kartlanirken = akisEkrani(
    "okunuyor", [{ ...ornekKart(), satirToplam: 100 }], undefined, "kartlaniyor",
  );
  expect(kartlanirken).toContain("Aşama 2 / 2 · Görseller ve katalog bilgileri eşleştiriliyor");
  expect(kartlanirken).toContain("Ürün görselleri ve katalog bilgileri eşleştiriliyor");
  expect(kartlanirken).toContain("Ürün kartları hazırlanıyor");
  expect(kartlanirken).not.toContain("%55");
  expect(kartlanirken).not.toContain("%89");
});

it("hazırlama ekranı canlı akışta yakalanan satır sayacını gösterir ve belgeyle tutmayan miktarı gizlemez", () => {
  state.index = 0;
  state.values = {
    0: "okunuyor",
    1: null,
    2: [],
    15: [{ model: "M-1", ad: "Örnek ürün", adet: 2, birim: "adet", birimFiyat: 50, barkod: "" }],
  };
  const okumaHtml = renderToStaticMarkup(createElement(InvoiceToProducts, {
    storeSlug: "offline-test", onUploaded: async () => {},
  }));
  expect(okumaHtml).toContain("0 / 1 satır yakalandı");

  state.index = 0;
  const kart = { ...ornekKart(), satirToplam: 100 };
  state.values = {
    0: "urunler",
    1: { satirlar: [kart], belgeAdedi: 5, belgeToplami: null, tedarikci: "Test toptancı" },
    2: [kart],
  };
  const urunlerHtml = renderToStaticMarkup(createElement(InvoiceToProducts, {
    storeSlug: "offline-test", onUploaded: async () => {},
  }));
  expect(urunlerHtml).toContain("belgede toplam 5 yazıyor");
});

it("resmî kaynak gelmeyen kartın taslakta korunduğunu açıklar", () => {
  const html = akisEkrani("urunler", [{ ...ornekKart(), katalog: null }]);
  expect(html).toContain("Kart faturadaki bilgilerle taslak olarak korunur.");
  expect(html).not.toContain("kart üretilmez");
});

it.each([false, true])("yayın sonucunu tüketici doğrulamasına göre gösterir: %s", (dogrulandi) => {
  const kart = { ...ornekKart(), satisFiyati: "149.90", onayli: true };
  const html = akisEkrani("bitti", [kart], {
    tuketiciDogrulandi: dogrulandi, toplam: 1, yayinda: 1, taslak: 0, hatali: 0,
    satirlar: [{ sira: 0, ad: kart.ad, durum: "yayinda", id: "test-product" }],
  });
  expect(html).toContain(dogrulandi ? "Vitrin hazır" : "Yayın kaydı alındı");
  if (!dogrulandi) expect(html).not.toContain("Vitrin hazır");
  expect(html).toContain('href="/v/offline-test"');
  expect(html).toContain("Kartları düzenle");
});

it("taslak kaydından sonra yayınlama ve kartlara dönüş ayrı kalır", () => {
  const kart = { ...ornekKart(), satisFiyati: "149.90", onayli: true };
  const html = akisEkrani("bitti", [kart], {
    toplam: 1, yayinda: 0, taslak: 1, hatali: 0,
    satirlar: [{ sira: 0, ad: kart.ad, durum: "taslak", id: "test-product" }],
  });
  expect(html).toContain("1 ürünü yayınla");
  expect(html).toContain("Kartları düzenle");
  expect(html).not.toContain("Vitrin hazır");
  expect(html).not.toContain('href="/v/offline-test"');
});

it.each(cases)("$sector: gelen alanlar esnaf ve tüketici kartına taşınır", ({ sector, row, visible }) => {
  const ownerRow = faturaSatiriDurumunuHazirla(row, "");
  state.index = 0;
  state.values = {
    0: "urunler",
    1: { satirlar: [row], belgeAdedi: 2, belgeToplami: null, tedarikci: "" },
    2: [ownerRow],
  };
  const html = renderToStaticMarkup(createElement(InvoiceToProducts, {
    storeSlug: "offline-test", onUploaded: async () => {},
  }));
  expect(html).toContain("Ürün bilgileri");
  for (const value of visible) expect(html).toContain(value);
  expect(html).toContain("? Belirsiz");
  expect(ownerRow.satisFiyati).toBe("");
  expect(ownerRow.onayli).toBe(false);
  const metadata = faturaKatalogMetadatasi(row.katalog ?? {});
  const facts = buildProductDetailFacts({ metadata });
  if (sector === "Tekstil") {
    expect(facts).toEqual(expect.arrayContaining([
      { key: "size", label: "Beden", value: "L" },
      { key: "variant", label: "Varyant", value: "Lacivert" },
    ]));
    expect(facts.some((fact) => fact.key === "netQuantity")).toBe(false);
  }
});

it("FaturaCanliAkisPaneli sahte %89 göstermez; gerçek 9 / 10 ilerlemesini %90 ve 9 / 10 kart hazır olarak basar", () => {
  state.index = 0;
  state.values = {};
  const okumaHtml = renderToStaticMarkup(createElement(FaturaCanliAkisPaneli, {
    asama: "okunuyor",
    okunanSatirlar: [],
  }));
  expect(okumaHtml).toContain("Fatura okunuyor");
  expect(okumaHtml).toContain("fatura-ilerleme-dolgu--belirsiz");
  expect(okumaHtml).not.toContain("%89");
  expect(okumaHtml).not.toMatch(/%\d+/);

  state.index = 0;
  state.values = {};
  const sayacsizKartHtml = renderToStaticMarkup(createElement(FaturaCanliAkisPaneli, {
    asama: "kartlaniyor",
    okunanSatirlar: [],
  }));
  expect(sayacsizKartHtml).toContain("Ürün kartları hazırlanıyor");
  expect(sayacsizKartHtml).toContain("fatura-ilerleme-dolgu--belirsiz");
  expect(sayacsizKartHtml).not.toContain("%89");
  expect(sayacsizKartHtml).not.toMatch(/%\d+/);

  state.index = 0;
  state.values = {};
  const kartHtml = renderToStaticMarkup(createElement(FaturaCanliAkisPaneli, {
    asama: "kartlaniyor",
    okunanSatirlar: [],
    hazirKartSayisi: 9,
    toplamKartSayisi: 10,
  }));
  expect(kartHtml).toContain("%90 · 9 / 10 kart hazır");
  expect(kartHtml).toContain("width:90%");
  expect(kartHtml).not.toContain("%89");
});

it("fatura kartı ve detay çekmecesi görselleri beyaz zeminde object-contain gösterir; adet rozeti medya dışındadır", () => {
  const gorselUrl = "https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/shelf-images/demo/products/fatura/test.webp";
  const kart = {
    ...ornekKart(),
    adet: 12,
    birim: "Adet",
    gorsel: gorselUrl,
  };
  const html = akisEkrani("urunler", [kart]);
  expect(html).toContain("fatura-kart-medya relative aspect-[16/11] w-full overflow-hidden bg-white");
  expect(html).toContain("fatura-kart-gorsel w-full h-full object-contain p-2");
  expect(html).toContain("owner-card");
  expect(html).toContain("grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))]");
  expect(html).not.toContain("fatura-kart-adet-hap");
  expect(html).toContain("fatura-kart-adet-rozet");
  expect(html).toContain("12 Adet");

  const medyaBas = html.indexOf("fatura-kart-medya");
  const govdeBas = html.indexOf("fatura-kart-govde");
  const rozetYer = html.indexOf("fatura-kart-adet-rozet");
  expect(medyaBas).toBeGreaterThan(-1);
  expect(govdeBas).toBeGreaterThan(medyaBas);
  expect(rozetYer).toBeGreaterThan(govdeBas);

  state.index = 0;
  state.values = {};
  const cekmeceHtml = renderToStaticMarkup(createElement(FaturaDetayCekmecesi, {
    acik: true,
    mod: "kart",
    onKapat: () => {},
    satir: kart,
  }));
  expect(cekmeceHtml).toContain("fatura-cekmece-gorsel-kutu bg-white");
  expect(cekmeceHtml).toContain("fatura-cekmece-gorsel object-contain");
});

it("gerçek Vixrex ikonu + tek şeffaf dönen halka gösterir, ilk saniyeden Google adım sayacını basar ve okuma bitince bekleme alanını kapatır", () => {
  const okumaHtml = akisEkrani("okunuyor", []);
  expect(okumaHtml).toContain("1. Fatura Girişi");
  expect(okumaHtml).toContain("2. Okuma &amp; Ürün Kartları");
  expect(okumaHtml).not.toContain("2. Canlı Okuma");
  expect(okumaHtml).not.toContain("3. Ürün Kartları");
  expect(okumaHtml).not.toContain("fatura-belge-pul");
  expect(okumaHtml).not.toContain("fatura-akan-pencere");
  expect(okumaHtml).toContain("fatura-vektor-sahne");
  expect(okumaHtml).toContain("fatura-vektor-halka");
  expect(okumaHtml).not.toContain("fatura-vektor-h2-ic");
  expect(okumaHtml).not.toContain("fatura-vektor-h3-orta");
  expect(okumaHtml).not.toContain("fatura-vektor-h4-dis");
  expect(okumaHtml).toContain("/images/vixrex_v_crystal_mascot.webp");

  state.index = 0;
  state.values = {};
  const ilkAdimHtml = renderToStaticMarkup(createElement(FaturaCanliAkisPaneli, {
    asama: "okunuyor",
    okunanSatirlar: [],
    canliIzleme: { dusunmeAdimiSayisi: 1, aramaSorguSayisi: 0, incelenenSayfaSayisi: 0 },
  }));
  expect(ilkAdimHtml).toContain("Belge satırları çözümleniyor");
  expect(ilkAdimHtml).toContain("1. adım");
  expect(ilkAdimHtml).toContain("1 okuma adımı işlendi");

  const urunHtml = akisEkrani("urunler", [ornekKart()]);
  expect(urunHtml).not.toContain("fatura-okuma-devam-serit");
  expect(urunHtml).not.toContain("fatura-vektor-sahne");
  expect(urunHtml).toContain("2. Okuma &amp; Ürün Kartları");
  expect(urunHtml).toContain('aria-label="Alış fiyatının üzerine kâr yüzdesi"');
  expect(urunHtml).toContain('step="any"');
  expect(urunHtml).not.toContain('max="500"');
});

it("ürün kartlarının ön yüzüne fatura stok kodu veya barkod basmaz; tüketici vitrin kalitesinde marka ve başlığı gösterir", () => {
  const hamSatir = {
    ...cases[0].row,
    model: "SCH-LONA55",
    barkod: "8690000000012",
    marka: "Schafer",
    ad: "Schafer Lona 55 Parça Platin Porselen Yemek Takımı",
    katalog: {
      ...cases[0].row.katalog!,
      marka: "Schafer",
      resmiAd: "Schafer Lona 55 Parça Platin Porselen Yemek Takımı",
    },
  };
  const kart = faturaSatiriDurumunuHazirla(hamSatir, "");
  const urunHtml = akisEkrani("urunler", [kart]);
  expect(urunHtml).toContain("Schafer");
  expect(urunHtml).toContain("Schafer Lona 55 Parça Platin Porselen Yemek Takımı");
  expect(urunHtml).toContain("Resmî Katalog");
  expect(urunHtml).not.toContain("SCH-LONA55");
  expect(urunHtml).not.toContain("8690000000012");

  state.index = 0;
  state.values = { 1: 1 };
  const canliHtml = renderToStaticMarkup(createElement(FaturaCanliAkisPaneli, {
    asama: "kartlaniyor",
    okunanSatirlar: [{
      ad: "Schafer Lona 55 Parça Platin Porselen Yemek Takımı",
      model: "SCH-LONA55",
      marka: "Schafer",
      varyant: "55 Parça · Platin",
      adet: 2,
      birim: "Adet",
      birimFiyat: 14500,
      barkod: "8690000000012",
      gorselHazir: true,
    }],
    hazirKartSayisi: 1,
    toplamKartSayisi: 1,
  }));
  expect(canliHtml).toContain("Schafer");
  expect(canliHtml).toContain("55 Parça · Platin");
  expect(canliHtml).not.toContain("SCH-LONA55");
  expect(canliHtml).not.toContain("8690000000012");
});

it("esnafın kendi fatura taslak kartlarını kompakt tutar; mağaza adresini veya yapay Mağaza GPS satırını her kartta tekrar basmaz", () => {
  state.index = 0;
  state.values = {
    0: "urunler",
    1: null,
    2: [ornekKart()],
  };
  const adresliHtml = renderToStaticMarkup(createElement(InvoiceToProducts, {
    storeSlug: "aymira-giyim",
    storeAddress: "Güneşli Mah. Kirazlı Cad. No:14",
    storeDistrictName: "Bağcılar",
    storeProvinceName: "İstanbul",
    onUploaded: async () => {},
  }));
  expect(adresliHtml).not.toContain("fatura-kart-adres");
  expect(adresliHtml).not.toContain("Güneşli Mah. Kirazlı Cad. No:14");
  expect(adresliHtml).not.toContain("Mağaza GPS");
  expect(adresliHtml).not.toContain("Rafta Hazır");
});

it("kâr marjı yanındaki Yayınla akışı yalnızca fiyatı girilmiş kartları güvenlik kapılarından geçirip doğrudan vitrin düzenle sayfasına yönlendirir", async () => {
  const fiyatliKart = { ...ornekKart(), ad: "Schafer Lona Yemek Takımı", satisFiyati: "18850", stok: "2" };
  const fiyatsizKart = { ...ornekKart(), ad: "Fiyatsız Bekleyen Ürün", satisFiyati: "", stok: "4" };
  const satirlar = [fiyatliKart, fiyatsizKart];

  const urunHtml = akisEkrani("urunler", satirlar);
  expect(urunHtml).toContain("Yayınla (1)");
  expect(urunHtml).not.toContain("Hazırları Onayla");

  const cagrilar: Array<{ url: string; method: string; body: unknown }> = [];
  let kaydedilenSahipDurumu: unknown[] = [];
  let onUploadedCagrildi = 0;
  let yonlendirilenUrl = "";

  const degerlendirmeler = satirlar.map((satir) =>
    kartDegerlendir({
      satir,
      satisFiyati: satir.satisFiyati ? Number(satir.satisFiyati) : null,
      stok: Number(satir.stok),
      onaylandi: satir.onayli,
    }),
  );

  const sonuc = await fiyatiGirilenKartlariYayinlaAkisi({
    storeSlug: "aymira-giyim",
    satirlar,
    degerlendirmeler,
    belge: null,
    categories: [],
    sahipSecimleriniKaydet: async (kaydedilecek) => {
      kaydedilenSahipDurumu = kaydedilecek;
    },
    onUploaded: async () => {
      onUploadedCagrildi += 1;
    },
    fetcher: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      cagrilar.push({ url, method, body });
      if (url === "/api/products/batch") {
        return new Response(
          JSON.stringify({
            yayinda: 0,
            hazir: 0,
            taslak: 1,
            hatali: 0,
            satirlar: [{ sira: 0, id: "urun-lona-1", ad: "Schafer Lona Yemek Takımı", durum: "taslak" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url === "/api/fatura-yayinla") {
        return new Response(
          JSON.stringify({
            tuketiciDogrulamasi: "tamam",
            satirlar: [{ id: "urun-lona-1", durum: "yayinda" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      throw new Error(`Beklenmeyen istek: ${url}`);
    }) as typeof fetch,
    yonlendir: (hedef) => {
      yonlendirilenUrl = hedef;
    },
  });

  expect(sonuc.yayinaGonderilenSayi).toBe(1);
  expect((kaydedilenSahipDurumu[0] as { onayli: boolean }).onayli).toBe(true);
  expect((kaydedilenSahipDurumu[1] as { onayli: boolean }).onayli).toBe(false);
  expect(cagrilar).toHaveLength(2);
  expect(cagrilar[0].url).toBe("/api/products/batch");
  expect((cagrilar[0].body as { products: unknown[] }).products).toHaveLength(1);
  expect(cagrilar[1]).toEqual({
    url: "/api/fatura-yayinla",
    method: "POST",
    body: { slug: "aymira-giyim", productIds: ["urun-lona-1"] },
  });
  expect(onUploadedCagrildi).toBe(1);
  expect(yonlendirilenUrl).toContain("/v/aymira-giyim?editor=1&fatura=1");
});

it("Yayınla akışında sunucu HTTP 200 dönse bile tüm kartlar taslakta kalırsa kör yönlendirme yapmaz, sebebi hataya düşürür", async () => {
  const fiyatliKart = { ...ornekKart(), ad: "Schafer Lona Yemek Takımı", satisFiyati: "18850", stok: "2" };
  const satirlar = [fiyatliKart];
  const degerlendirmeler = satirlar.map((satir) =>
    kartDegerlendir({ satir, satisFiyati: 18850, stok: 2, onaylandi: false }),
  );
  let yonlendirildi = false;

  await expect(
    fiyatiGirilenKartlariYayinlaAkisi({
      storeSlug: "aymira-giyim",
      satirlar,
      degerlendirmeler,
      belge: null,
      categories: [],
      sahipSecimleriniKaydet: async () => {},
      onUploaded: async () => {},
      fetcher: (async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/products/batch") {
          return new Response(
            JSON.stringify({
              yayinda: 0,
              hazir: 0,
              taslak: 1,
              hatali: 0,
              satirlar: [{ sira: 0, id: "urun-lona-1", ad: "Schafer Lona Yemek Takımı", durum: "taslak" }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            tamam: true,
            yayinda: 0,
            hazir: 0,
            taslak: 1,
            satirlar: [{ id: "urun-lona-1", durum: "taslak", sebep: "Satış fiyatı doğrulanamadı." }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as typeof fetch,
      yonlendir: () => {
        yonlendirildi = true;
      },
    }),
  ).rejects.toThrow("Satış fiyatı doğrulanamadı.");

  expect(yonlendirildi).toBe(false);
});


it("fatura giriş ekranı Sıfır İhlal Güvencesi altında fiyatsız sevk irsaliyesi desteğini ve ham belgenin arşivlenmeksizin silindiğini görünmez teknoloji diliyle açıklar", () => {
  const girisHtml = akisEkrani("sec", []);
  expect(girisHtml).toContain("Sıfır İhlal Güvencesi:");
  expect(girisHtml).toContain("fiyatsız sevk irsaliyesi");
  expect(girisHtml).toContain("arşivlenmeksizin kalıcı olarak silinir");
  expect(girisHtml).not.toMatch(/yapay\s*zek[aâ]|\bAI\b|\bGemini\b|\bbot\b/i);
});

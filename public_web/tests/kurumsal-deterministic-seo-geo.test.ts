import { describe, expect, it } from "vitest";
import {
  deterministikUrunSeoAciklamasi,
  deterministikUrunSeoBasligi,
  deterministikUrunSeoUret,
  jenerikUrunSeoDegeriMi,
  magazaJsonLdMarkaRafiniZenginlestir,
  storeDescriptionFallback,
  urunSeoJenerikMi,
} from "@/lib/kurumsalDeterministicSeoGeo";

describe("kurumsalDeterministicSeoGeo", () => {
  it("bos veya sablon urun seo alanlarini jenerik sayar", () => {
    expect(jenerikUrunSeoDegeriMi("", "Pamuklu Corap")).toBe(true);
    expect(jenerikUrunSeoDegeriMi("Pamuklu Corap", "Pamuklu Corap")).toBe(true);
    expect(jenerikUrunSeoDegeriMi("SEO Basligi", "Pamuklu Corap")).toBe(true);
    expect(
      urunSeoJenerikMi({
        seoTitle: "",
        seoDescription: "",
        urunAdi: "Matkap Seti",
        magazaAdi: "Usta Nalbur",
        ilceAdi: "Kadikoy",
      }),
    ).toBe(true);
    expect(
      urunSeoJenerikMi({
        seoTitle: "Pamuklu Corap - ABC Magaza | Vixrex",
        seoDescription:
          "ABC Magaza vitrindeki Pamuklu Corap urunu icin detay ve iletisim bilgileri.",
        urunAdi: "Pamuklu Corap",
        magazaAdi: "ABC Magaza",
        ilceAdi: "Kadikoy",
      }),
    ).toBe(true);
  });

  it("gercek urun seo alanini jenerik saymaz", () => {
    expect(
      urunSeoJenerikMi({
        seoTitle: "Penti Pamuklu Corap | Kadikoy Magaza",
        seoDescription:
          "Penti Pamuklu Corap Kadikoy magazamizda yerinde inceleyip teslim alabilirsiniz, WhatsApp ile stok teyidi yapin.",
        urunAdi: "Pamuklu Corap",
        magazaAdi: "ABC Magaza",
        ilceAdi: "Kadikoy",
      }),
    ).toBe(false);
  });

  it("deterministik urun seo basligi konum marka varyant sinyali tasir ve Kural 32 kirli girdiyi sizdirmaz", () => {
    const baslik = deterministikUrunSeoBasligi({
      urunAdi: "Matkap Seti",
      marka: "Bosch",
      magazaAdi: "Usta Nalbur",
      ilceAdi: "Kadikoy",
      varyantOzeti: "18V",
    });
    const kucuk = baslik.toLocaleLowerCase("tr-TR");
    expect(kucuk).toContain("bosch");
    expect(kucuk).toContain("matkap");
    expect(kucuk).toContain("kadikoy");
    expect(baslik.length).toBeGreaterThanOrEqual(20);
    expect(baslik.length).toBeLessThanOrEqual(70);

    const kirli = deterministikUrunSeoBasligi({
      urunAdi: "Matkap Seti VKN 1234567890",
      marka: "Bosch",
      magazaAdi: "Usta Nalbur",
      ilceAdi: "Kadikoy",
    });
    expect(kirli).not.toContain("1234567890");
    expect(kirli.toLocaleLowerCase("tr-TR")).not.toContain("vkn");
    expect(kirli).not.toContain("TR12");
  });

  it("deterministik urun seo aciklamasi yerel inceleme ve WhatsApp teyidi tasir kargo online odeme uydurmaz", () => {
    const aciklama = deterministikUrunSeoAciklamasi({
      urunAdi: "Matkap Seti",
      marka: "Bosch",
      magazaAdi: "Usta Nalbur",
      ilceAdi: "Kadikoy",
      mahalleAdi: "Caferaga",
      varyantOzeti: "18V",
      stokDurumu: "in_stock",
      stokAdedi: 3,
    });
    const kucuk = aciklama.toLocaleLowerCase("tr-TR");
    expect(kucuk).toContain("kadikoy");
    expect(kucuk).toContain("caferaga");
    expect(kucuk).toMatch(/yerinde|incele/);
    expect(kucuk).toMatch(/whatsapp|stok/);
    expect(kucuk).not.toContain("kargo");
    expect(kucuk).not.toContain("online ödeme");
    expect(kucuk).not.toContain("online odeme");
    expect(kucuk).not.toContain("kredi kart");
    expect(aciklama.length).toBeGreaterThanOrEqual(80);
    expect(aciklama.length).toBeLessThanOrEqual(170);

    const kirli = deterministikUrunSeoAciklamasi({
      urunAdi: "Matkap Seti IBAN TR120006200000000123456789",
      marka: "Bosch",
      magazaAdi: "Usta Nalbur",
      ilceAdi: "Kadikoy",
      mahalleAdi: "Caferaga",
    });
    expect(kirli).not.toContain("TR120006200000000123456789");
    expect(kirli).not.toContain("[TICARI_SIR]");
  });

  it("deterministik urun seo uretimi konum marka varyant ve stok sinyali tasir", () => {
    const sonuc = deterministikUrunSeoUret({
      urunAdi: "Elysia Su Bardagi",
      marka: "Pasabahce",
      magazaAdi: "Anadolu Zuccaciye",
      ilce: "Kadikoy",
      il: "Istanbul",
      bedenEtiketleri: ["6'li", "355 cc"],
      stokDurumu: "in_stock",
    });
    expect(sonuc.seoTitle.length).toBeGreaterThanOrEqual(20);
    expect(sonuc.seoTitle.length).toBeLessThanOrEqual(70);
    expect(sonuc.seoTitle.toLocaleLowerCase("tr-TR")).toContain("pasabahce");
    expect(sonuc.seoTitle.toLocaleLowerCase("tr-TR")).toContain("kadikoy");
    expect(sonuc.seoDescription.length).toBeGreaterThanOrEqual(70);
    expect(sonuc.seoDescription.length).toBeLessThanOrEqual(160);
    expect(sonuc.seoDescription.toLocaleLowerCase("tr-TR")).toContain("whatsapp");
    expect(sonuc.seoDescription.toLocaleLowerCase("tr-TR")).toContain("kadikoy");
    expect(sonuc.seoDescription).not.toContain("\n");
  });

  it("deterministik magaza aciklamasi Kural 32 alanlarini sizdirmaz", () => {
    const aciklama = storeDescriptionFallback(
      {
        name: "Anadolu Zuccaciye",
        business_type: "Zuccaciye ve Mutfak",
        kategori: "diger",
        neighborhood_name: "Caferaga",
        district_name: "Kadikoy",
        province_name: "Istanbul",
        address: "Moda Cd. No:1",
        working_hours: "09:00-20:00",
      },
      [
        { marka: "Pasabahce", urunSayisi: 3 },
        { marka: "Karaca", urunSayisi: 2 },
      ],
    );
    const kucuk = aciklama.toLocaleLowerCase("tr-TR");
    expect(kucuk).toContain("kadikoy");
    expect(kucuk).toContain("pasabahce");
    expect(kucuk).toContain("whatsapp");
    expect(kucuk).not.toContain("vkn");
    expect(kucuk).not.toContain("tckn");
    expect(kucuk).not.toContain("iban");
    expect(kucuk).not.toContain("ettn");
    expect(kucuk).not.toContain("iskonto");
    expect(kucuk).not.toContain("vade");
    expect(kucuk).not.toContain("alis");
    expect(kucuk).not.toContain("toptanci");
    expect(kucuk).not.toContain("tedarikci");
    expect(aciklama).not.toMatch(/\d{10,11}/);

    const kirli = storeDescriptionFallback(
      {
        name: "Usta Nalbur VKN 1234567890",
        district_name: "Kadikoy",
        neighborhood_name: "Caferaga",
        province_name: "Istanbul",
        business_type: "Hirdavat IBAN TR120006200000000123456789",
        kategori: "diger",
      },
      [{ marka: "Bosch" }],
    );
    expect(kirli).not.toContain("1234567890");
    expect(kirli).not.toContain("TR120006200000000123456789");
  });

  it("jsonld marka rafini uydurma puan yorum veya fiyat icermeden zenginlestirir", () => {
    const sonuc = magazaJsonLdMarkaRafiniZenginlestir(
      [
        { marka: "Pasabahce", urunSayisi: 2 },
        { marka: "Karaca", urunSayisi: 1 },
        { marka: "Pasabahce", urunSayisi: 1 },
      ],
      "https://vixrex.com/v/ornek-magaza",
    );
    expect(sonuc).not.toBeNull();
    expect(sonuc?.knowsAbout).toEqual(["Pasabahce", "Karaca"]);
    expect(sonuc?.makesOffer?.["@type"]).toBe("OfferCatalog");
    expect(sonuc?.makesOffer?.itemListElement).toHaveLength(2);
    const metin = JSON.stringify(sonuc).toLocaleLowerCase("tr-TR");
    expect(metin).not.toContain("aggregaterating");
    expect(metin).not.toContain("review");
    expect(metin).not.toContain("fiyat");
    expect(metin).not.toContain("alis");
    expect(metin).not.toContain('"price"');
    expect(metin).not.toContain("ratingvalue");
  });

  it("marka rafi bosken jsonld zenginlestirme null doner", () => {
    const sonuc = magazaJsonLdMarkaRafiniZenginlestir([], "https://vixrex.com/v/ornek");
    expect(sonuc).toBeNull();
  });
});

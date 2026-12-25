import { describe, expect, it } from "vitest";
import {
  jenerikUrunSeoDegeriMi,
  magazaJsonLdMarkaRafiniZenginlestir,
  urunSeoJenerikMi,
  urunVaryantOzeti,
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

  it("varyant ozeti gerçek seçeneklerden en fazla üç farklı çift üretir", () => {
    expect(
      urunVaryantOzeti([
        { id: "m-siyah", options: { Beden: "M", Renk: "Siyah" } },
        { id: "m-siyah-kopya", options: { Beden: "M", Renk: "Siyah" } },
        { id: "l-beyaz", options: { Beden: "L", Renk: "Beyaz" } },
        { id: "xl-kirmizi", options: { Beden: "XL", Renk: "Kırmızı" } },
      ]),
    ).toBe("Beden: M, Renk: Siyah, Beden: L");
    expect(urunVaryantOzeti([])).toBeNull();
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
    expect(magazaJsonLdMarkaRafiniZenginlestir([], "https://vixrex.com/v/ornek")).toBeNull();
  });

  it("yer tutucu karakterleri reddeder, Turkce marka tekrari ve Kural 32 maskelemesi yapar", () => {
    expect(jenerikUrunSeoDegeriMi("{{urun_adi}} firsat urunu", "Pamuklu Corap")).toBe(true);
    expect(jenerikUrunSeoDegeriMi("<script>alert(1)</script>", "Pamuklu Corap")).toBe(true);
    expect(jenerikUrunSeoDegeriMi("Pamuklu Çorap - Vixrex", "pamuklu corap")).toBe(true);

    const sonuc = magazaJsonLdMarkaRafiniZenginlestir(
      [
        { marka: "İnci", urunSayisi: 3 },
        { marka: "inci", urunSayisi: 1 },
        { marka: "   ", urunSayisi: 2 },
      ],
      "https://vixrex.com/v/ornek-magaza",
    );
    expect(sonuc?.knowsAbout).toEqual(["İnci"]);

    const ozet = urunVaryantOzeti([
      {
        id: "v1",
        options: { Renk: "Siyah", IBAN: "TR33 0006 1005 1978 6457 8413 26" },
      },
    ]);
    expect(ozet).toContain("Renk: Siyah");
    expect(ozet).not.toContain("1978 6457");
  });
});

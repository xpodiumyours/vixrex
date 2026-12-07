import { describe, expect, it } from "vitest";
import {
  barkodDenetimi,
  belgeAritmetigiDenetimi,
  gtinBicimindeMi,
  kaynakDenetimi,
  satirAritmetigiDenetimi,
} from "@/lib/faturaKapiDenetimi";

describe("barkod kontrol hanesi", () => {
  it("son hanesi yanlış GTIN yakalanır", () => {
    expect(gtinBicimindeMi("8691234567891")).toBe(true);
    expect(barkodDenetimi("8691234567891")?.kod).toBe("BARKOD_KONTROL_HANESI");
  });
  it("doğru GTIN ve yerel kod serbest geçer", () => {
    expect(barkodDenetimi("8691234567890")).toBeNull();
    expect(barkodDenetimi("TER0105")).toBeNull();
    expect(barkodDenetimi("")).toBeNull();
  });
});

describe("fatura aritmetiği", () => {
  it("satır: adet × birim fiyat tutmazsa yakalanır", () => {
    expect(satirAritmetigiDenetimi({ adet: 2, birimFiyat: 50, tutar: 100 })).toBeNull();
    expect(satirAritmetigiDenetimi({ adet: 2, birimFiyat: 50, tutar: 90 })?.kod).toBe("SATIR_ARITMETIGI");
    expect(satirAritmetigiDenetimi({ adet: null, birimFiyat: 50, tutar: 90 })).toBeNull();
  });
  it("belge: satır toplamı basılı toplamı tutmazsa yakalanır", () => {
    expect(belgeAritmetigiDenetimi([100, 200], 300)).toBeNull();
    expect(belgeAritmetigiDenetimi([100, 200], 350)?.kod).toBe("BELGE_ARITMETIGI");
    expect(belgeAritmetigiDenetimi([100, null], 350)).toBeNull();
  });
});

describe("kartın kaynak kaydı denetimi", () => {
  it("kaynak kaydı yoksa uyarı verir", () => {
    expect(kaynakDenetimi({ resmiSayfa: "https://sehermensucat.com/urun", kaynaklar: [] })?.kod).toBe("KAYNAK_KAYDI_YOK");
  });

  it("başka sayfayı gösteren kaynak kanıt sayılmaz", () => {
    const yanlis = [{ url: "https://sehermensucat.com/baska-urun" }];
    expect(kaynakDenetimi({ resmiSayfa: "https://sehermensucat.com/urun", kaynaklar: yanlis })?.kod).toBe("KAYNAK_UYUSMUYOR");
  });

  it("resmî ürün sayfasının alan adı official_domain ile uyuşmazsa reddedilir", () => {
    const dogru = [{ url: "https://baskaalan.com/urun" }];
    expect(kaynakDenetimi({
      resmiSayfa: "https://baskaalan.com/urun", kaynaklar: dogru, officialDomain: "sehermensucat.com",
    })?.kod).toBe("ALAN_ADI_UYUSMUYOR");
  });

  it("alt alan adı ve www farkı alan adı uyuşmazlığı sayılmaz", () => {
    expect(kaynakDenetimi({
      resmiSayfa: "https://www.sehermensucat.com/urun",
      kaynaklar: [{ url: "https://www.sehermensucat.com/urun" }],
      officialDomain: "sehermensucat.com",
    })).toBeNull();
    expect(kaynakDenetimi({
      resmiSayfa: "https://shop.sehermensucat.com/urun",
      kaynaklar: [{ url: "https://shop.sehermensucat.com/urun" }],
      officialDomain: "sehermensucat.com",
    })).toBeNull();
  });

  it("www, sondaki slash, takip parametresi ve düz metin kaynak listesi sahte uyumsuzluk üretmez", () => {
    expect(kaynakDenetimi({
      resmiSayfa: "https://www.sehermensucat.com/urun/",
      kaynaklar: [{ url: "https://sehermensucat.com/urun?utm_source=google#ozellikler" }],
      officialDomain: "sehermensucat.com",
    })).toBeNull();
    expect(kaynakDenetimi({
      resmiSayfa: "https://sehermensucat.com/ürün",
      kaynaklar: ["https://sehermensucat.com/%C3%BCr%C3%BCn"],
      officialDomain: "sehermensucat.com",
    })).toBeNull();
  });
});

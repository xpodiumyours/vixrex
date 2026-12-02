import { describe, expect, it } from "vitest";
import { ayniUrunMu } from "../src/lib/faturaUrunBaglantisi";

function urun(ek: Record<string, unknown> = {}) {
  return {
    name: "Pınar Süzme Peynir",
    brand: "PINAR",
    variants: [],
    ...ek,
  };
}

describe("fatura satırı var olan ürüne bağlanırken", () => {
  it("marka yazımı farklı olsa da aynı ürünü bulur (SÜTAŞ = SUTAŞ)", () => {
    expect(
      ayniUrunMu(
        urun({ name: "Sütaş Ayran 300 ml", brand: "SÜTAŞ" }),
        urun({ name: "Sutaş Ayran 300 ml", brand: "SUTAŞ" }),
      ),
    ).toBe(true);
  });

  it("parantezli ek adı farklı yazsa da aynı ürünü bulur", () => {
    expect(
      ayniUrunMu(
        urun({ name: "Pınar Yağlı Süt 1 L", brand: "PINAR" }),
        urun({ name: "Pınar Yağlı Süt (Tam Yağlı) 1 L", brand: "PINAR" }),
      ),
    ).toBe(true);
  });

  it("aynı ad ve markada miktar farklıysa ayrı kart açar", () => {
    expect(
      ayniUrunMu(
        urun({ name: "Coca-Cola Orijinal Tat 330 ml", brand: "COCA-COLA" }),
        urun({ name: "Coca-Cola Orijinal Tat 250 ml", brand: "COCA-COLA" }),
      ),
    ).toBe(false);
  });

  it("ölçü birimini aynı tabana çevirerek karşılaştırır (1 kg = 1000 g)", () => {
    expect(
      ayniUrunMu(
        urun({ name: "Torku Toz Şeker 1 kg", brand: "TORKU" }),
        urun({ name: "Torku Toz Şeker 1000 g", brand: "TORKU" }),
      ),
    ).toBe(true);
  });

  it("marka farklıysa aynı ada rağmen birleştirmez", () => {
    expect(
      ayniUrunMu(
        urun({ name: "Süzme Peynir 500 g", brand: "PINAR" }),
        urun({ name: "Süzme Peynir 500 g", brand: "SÜTAŞ" }),
      ),
    ).toBe(false);
  });

  it("ad çekirdeği farklıysa birleştirmez", () => {
    expect(
      ayniUrunMu(
        urun({ name: "Popkek 60 g", brand: "ETİ" }),
        urun({ name: "Popkek Kakaolu 60 g", brand: "ETİ" }),
      ),
    ).toBe(false);
  });

  it("varyantlar çakışmıyorsa birleştirmez", () => {
    expect(
      ayniUrunMu(
        urun({
          name: "Pınar Süzme Peynir 500 g",
          variants: [{ id: "v1", options: { variant: "Süzme Beyaz" } }],
        }),
        urun({
          name: "Pınar Süzme Peynir 500 g",
          variants: [{ id: "v2", options: { variant: "Beyaz" } }],
        }),
      ),
    ).toBe(false);
  });

  it("aynı ürünü ikinci kez kart açmadan mevcut karta bağlar", () => {
    expect(
      ayniUrunMu(
        urun({ name: "Popkek Kakaolu 60 g", brand: "ETİ" }),
        urun({ name: "ETİ Popkek Kakaolu 60 g", brand: "ETİ" }),
      ),
    ).toBe(true);
  });

  it("cm, mm, cc ve parça ölçüleri farklıysa ayrı kart açar, denk ölçüleri eşler", () => {
    expect(
      ayniUrunMu(
        urun({ name: "Korkmaz Galaksi 18 cm Omlet Sahan", brand: "Korkmaz" }),
        urun({ name: "Korkmaz Galaksi 20 cm Omlet Sahan", brand: "Korkmaz" }),
      ),
    ).toBe(false);
    expect(
      ayniUrunMu(
        urun({ name: "Korkmaz Galaksi 18 cm Omlet Sahan", brand: "Korkmaz" }),
        urun({ name: "Korkmaz Galaksi 180 mm Omlet Sahan", brand: "Korkmaz" }),
      ),
    ).toBe(true);
    expect(
      ayniUrunMu(
        urun({ name: "Paşabahçe Su Bardağı 270 cc", brand: "Paşabahçe" }),
        urun({ name: "Paşabahçe Su Bardağı 410 cc", brand: "Paşabahçe" }),
      ),
    ).toBe(false);
    expect(
      ayniUrunMu(
        urun({ name: "Paşabahçe Su Bardağı 270 cc", brand: "Paşabahçe" }),
        urun({ name: "Paşabahçe Su Bardağı 270 ml", brand: "Paşabahçe" }),
      ),
    ).toBe(true);
    expect(
      ayniUrunMu(
        urun({ name: "Korkmaz Yemek Takımı 24 Parça", brand: "Korkmaz" }),
        urun({ name: "Korkmaz Yemek Takımı 51 Parça", brand: "Korkmaz" }),
      ),
    ).toBe(false);
  });

  it("her iki tarafta farklı model kodu (sku) varsa birleştirmez, aynı veya eksik sku davranışını korur", () => {
    expect(
      ayniUrunMu(
        urun({
          name: "Korkmaz Çaytema Elektrikli Çaydanlık Inox Gri 1.7 lt",
          brand: "Korkmaz",
          metadata: { identifiers: { sku: "A331-10" } },
        }),
        urun({
          name: "Korkmaz Demiks Elektrikli Çaydanlık Vanilya/Krom 1.7 lt",
          brand: "Korkmaz",
          metadata: { identifiers: { sku: "A332-05" } },
        }),
      ),
    ).toBe(false);
    expect(
      ayniUrunMu(
        urun({
          name: "Korkmaz Elektrikli Çaydanlık 1.7 lt",
          brand: "Korkmaz",
          metadata: { identifiers: { sku: "A331-10" } },
        }),
        urun({
          name: "Korkmaz Elektrikli Çaydanlık 1.7 lt",
          brand: "Korkmaz",
          metadata: { identifiers: { sku: "A332-05" } },
        }),
      ),
    ).toBe(false);
    expect(
      ayniUrunMu(
        urun({
          name: "Korkmaz Elektrikli Çaydanlık 1.7 lt",
          brand: "Korkmaz",
          metadata: { identifiers: { sku: "A331-10" } },
        }),
        urun({
          name: "Korkmaz Elektrikli Çaydanlık 1.7 lt",
          brand: "Korkmaz",
          metadata: { identifiers: { sku: "a331 10" } },
        }),
      ),
    ).toBe(true);
    expect(
      ayniUrunMu(
        urun({
          name: "Korkmaz Elektrikli Çaydanlık 1.7 lt",
          brand: "Korkmaz",
          metadata: { identifiers: { sku: "i-100" } },
        }),
        urun({
          name: "Korkmaz Elektrikli Çaydanlık 1.7 lt",
          brand: "Korkmaz",
          metadata: { identifiers: { sku: "100" } },
        }),
      ),
    ).toBe(false);
    expect(
      ayniUrunMu(
        urun({
          name: "Korkmaz Elektrikli Çaydanlık 1.7 lt",
          brand: "Korkmaz",
          metadata: { identifiers: { sku: "A331-10" } },
        }),
        urun({
          name: "Korkmaz Elektrikli Çaydanlık 1.7 lt",
          brand: "Korkmaz",
          metadata: {},
        }),
      ),
    ).toBe(true);
  });
});

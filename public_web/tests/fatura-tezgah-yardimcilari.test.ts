import { describe, expect, it } from "vitest";
import {
  faturaSatiriDurumunuHazirla,
  fiyatSayisi,
  stokSayisi,
  paraYaz,
  bekleyenFaturaAnahtari,
  type FaturaOkumaSatiri,
} from "@/components/owner/faturaTezgahYardimcilari";

describe("Fatura Tezgâh Yardımcıları Modülü", () => {
  it("faturaSatiriDurumunuHazirla varsayılan ve kayıtlı sahip durumunu doğru haritalar", () => {
    const hamSatir: FaturaOkumaSatiri = {
      model: "M-100",
      ad: "Tutku Erkek Atlet",
      barkod: "8690000000001",
      varyant: "Beyaz",
      beden: "L",
      adet: 10,
      alisBirimFiyat: 85,
      satirToplam: 850,
      guven: 0.9,
      sonuc: "kanitli",
      katalog: null,
      sahipDurumu: {
        satisFiyati: "150",
        stok: "10",
        onayli: true,
        kategoriId: "butik",
      },
    };

    const hazir = faturaSatiriDurumunuHazirla(hamSatir, "varsayilan_kategori");

    expect(hazir.satisFiyati).toBe("150");
    expect(hazir.onayli).toBe(true);
    expect(hazir.kategoriId).toBe("butik");
    expect(hazir.stok).toBe("10");
  });

  it("fiyatSayisi, stokSayisi ve paraYaz girdi-çıktı hesapları doğrudur", () => {
    expect(fiyatSayisi(" 129,50 ")).toBe(129.5);
    expect(fiyatSayisi("0")).toBeNull();
    expect(stokSayisi("15")).toBe(15);
    expect(stokSayisi("-5")).toBeNull();
    expect(paraYaz(1250.5)).toBe("1.250,50 TL");
    expect(paraYaz(null)).toBe("—");
  });

  it("bekleyenFaturaAnahtari mağaza slug bilgisini güvenli anahtara dönüştürür", () => {
    expect(bekleyenFaturaAnahtari("kuzey-butik")).toBe("vixrex:fatura-bekleyen-islem:kuzey-butik");
  });
});

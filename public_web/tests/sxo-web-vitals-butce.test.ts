import { describe, expect, it } from "vitest";

import {
  bicimlendirWebVitalGtagOlayi,
  degerlendirWebVitalMetrigi,
  rotaSablonunuCoz,
  webVitalDegeriniYuvarla,
} from "@/lib/sxoPerformansButcesi";

describe("SXO Core Web Vitals bütçesi", () => {
  it("LCP, INP ve CLS resmî eşiklerine göre iyi/orta/kötü sınıflandırır", () => {
    expect(degerlendirWebVitalMetrigi({ name: "LCP", value: 2500 }).seviye).toBe("iyi");
    expect(degerlendirWebVitalMetrigi({ name: "LCP", value: 2501 }).seviye).toBe("orta");
    expect(degerlendirWebVitalMetrigi({ name: "LCP", value: 4000 }).seviye).toBe("orta");
    expect(degerlendirWebVitalMetrigi({ name: "LCP", value: 4001 }).seviye).toBe("kotu");

    expect(degerlendirWebVitalMetrigi({ name: "INP", value: 200 }).seviye).toBe("iyi");
    expect(degerlendirWebVitalMetrigi({ name: "INP", value: 201 }).seviye).toBe("orta");
    expect(degerlendirWebVitalMetrigi({ name: "INP", value: 500 }).seviye).toBe("orta");
    expect(degerlendirWebVitalMetrigi({ name: "INP", value: 501 }).seviye).toBe("kotu");

    expect(degerlendirWebVitalMetrigi({ name: "CLS", value: 0.1 }).seviye).toBe("iyi");
    expect(degerlendirWebVitalMetrigi({ name: "CLS", value: 0.11 }).seviye).toBe("orta");
    expect(degerlendirWebVitalMetrigi({ name: "CLS", value: 0.25 }).seviye).toBe("orta");
    expect(degerlendirWebVitalMetrigi({ name: "CLS", value: 0.26 }).seviye).toBe("kotu");
  });

  it("FCP ve TTFB yalnız iyi eşiğini taşır; aşınca kötüdür", () => {
    expect(degerlendirWebVitalMetrigi({ name: "FCP", value: 1800 }).seviye).toBe("iyi");
    expect(degerlendirWebVitalMetrigi({ name: "FCP", value: 1801 }).seviye).toBe("kotu");
    expect(degerlendirWebVitalMetrigi({ name: "TTFB", value: 800 }).seviye).toBe("iyi");
    expect(degerlendirWebVitalMetrigi({ name: "TTFB", value: 801 }).seviye).toBe("kotu");
  });

  it("bilinmeyen veya geçersiz metriği ölçülemedi sayar, sayı uydurmaz", () => {
    const bilinmeyen = degerlendirWebVitalMetrigi({ name: "XYZ", value: 10 });
    expect(bilinmeyen.seviye).toBe("olculemedi");
    expect(bilinmeyen.esik).toBeNull();
    expect(bilinmeyen.deger).toBe(10);

    const sayisiz = degerlendirWebVitalMetrigi({ name: "LCP", value: Number.NaN });
    expect(sayisiz.seviye).toBe("olculemedi");
    expect(sayisiz.deger).toBeNull();

    const eksi = degerlendirWebVitalMetrigi({ name: "LCP", value: -1 });
    expect(eksi.seviye).toBe("olculemedi");
    expect(eksi.deger).toBeNull();
  });

  it("değeri birime göre yuvarlar: milisaniye tam sayı, CLS skoru binde bir", () => {
    expect(webVitalDegeriniYuvarla("LCP", 1234.6)).toEqual({ deger: 1235, birim: "ms" });
    expect(webVitalDegeriniYuvarla("CLS", 0.1234)).toEqual({ deger: 0.123, birim: "skor" });
    expect(webVitalDegeriniYuvarla("XYZ", 12)).toBeNull();
    expect(webVitalDegeriniYuvarla("LCP", Number.NaN)).toBeNull();
  });

  it("rota şablonunda sorgu parametrelerini, e-postayı, telefonu ve kimlikleri maskeler", () => {
    const urun = rotaSablonunuCoz(
      "https://vixrex.com/v/ada-butik/urun/kirmizi-elbise?q=ali@example.com&telefon=05321234567",
    );
    expect(urun.rotaSablonu).toBe("/v/[slug]/urun/[productSlug]");
    expect(urun.sayfaTipi).toBe("urun");

    const karisik = rotaSablonunuCoz(
      "https://vixrex.com/app/musteri/ali@example.com/05321234567/123e4567-e89b-12d3-a456-426614174000",
    );
    expect(karisik.rotaSablonu).toBe(
      "/app/musteri/[eposta]/[kimlik]/[kimlik]",
    );
    expect(karisik.sayfaTipi).toBe("panel");

    const vitrin = rotaSablonunuCoz("https://vixrex.com/v/ada-butik");
    expect(vitrin.rotaSablonu).toBe("/v/[slug]");
    expect(vitrin.sayfaTipi).toBe("vitrin");

    const kok = rotaSablonunuCoz("");
    expect(kok.rotaSablonu).toBe("/");
    expect(kok.sayfaTipi).toBe("ana_sayfa");
  });

  it("gtag olayını PII'siz hazırlar: yalnız şablon, sayfa tipi ve yuvarlanmış değer", () => {
    const olay = bicimlendirWebVitalGtagOlayi(
      { name: "LCP", value: 1234.56 },
      "https://vixrex.com/v/ada-butik?q=ali@example.com",
    );
    expect(olay).not.toBeNull();
    expect(olay?.olayAdi).toBe("LCP");
    expect(olay?.parametreler).toEqual({
      value: "1235",
      unit: "ms",
      metric_rating: "iyi",
      non_interaction: "true",
      page_type: "vitrin",
      route_template: "/v/[slug]",
    });
    const metin = JSON.stringify(olay);
    expect(metin).not.toContain("ali@example.com");
    expect(metin).not.toContain("?q=");
    expect(metin).not.toContain("ada-butik");
  });

  it("ölçülemeyen metrik için gtag olayı üretmez", () => {
    expect(bicimlendirWebVitalGtagOlayi({ name: "XYZ", value: 5 })).toBeNull();
    expect(bicimlendirWebVitalGtagOlayi({ name: "LCP", value: Number.NaN })).toBeNull();
  });
});

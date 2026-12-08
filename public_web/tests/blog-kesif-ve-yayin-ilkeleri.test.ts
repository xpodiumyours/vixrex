import { describe, expect, it } from "vitest";
import {
  BLOG_YAZILARI,
  type BlogListeYazisi,
} from "@/data/blogYazilari";
import { blogYazilariniFiltrele } from "@/lib/blogKesif";
import { metadata as blogMetadata } from "@/app/(site)/blog/page";

const YAZILAR: BlogListeYazisi[] = [
  {
    slug: "kuafor-rehberi",
    baslik: "Kuaför için dijital vitrin rehberi",
    ozet: "Müşteri iletişimi ve işletme bilgileri",
    kategori: "Dijital Vitrin",
    icerikTuru: "rehber",
    sektorler: ["kuaför", "berber"],
    kapak: null,
    kapakAlt: null,
    yayinTarihi: "2026-09-01",
    guncellemeTarihi: null,
    okumaDakika: 4,
  },
  {
    slug: "google-rehberi",
    baslik: "Google İşletme Profili rehberi",
    ozet: "Google'da keşfedilme ve profil doğrulama",
    kategori: "Google ve Keşfedilme",
    icerikTuru: "rehber",
    sektorler: [],
    kapak: null,
    kapakAlt: null,
    yayinTarihi: "2026-09-02",
    guncellemeTarihi: null,
    okumaDakika: 5,
  },
];

describe("blog kesif ve yayin ilkeleri sozlesmesi", () => {
  it("Turkce karakter farklarinda aramayi bozmaz", () => {
    const sonuc = blogYazilariniFiltrele(YAZILAR, "kuafor", "Tümü");
    expect(sonuc.map((yazi) => yazi.slug)).toEqual(["kuafor-rehberi"]);
  });

  it("cok kelimeli aramada tum kelimeleri aranabilir metinde arar", () => {
    const sonuc = blogYazilariniFiltrele(YAZILAR, "google profil", "Tümü");
    expect(sonuc.map((yazi) => yazi.slug)).toEqual(["google-rehberi"]);
  });

  it("kategori filtresi yalniz secilen kategoriyi dondurur", () => {
    const sonuc = blogYazilariniFiltrele(
      YAZILAR,
      "",
      "Google ve Keşfedilme",
    );
    expect(sonuc.map((yazi) => yazi.slug)).toEqual(["google-rehberi"]);
  });

  it("ilgili yazi baglantilari yalniz mevcut ve farkli sluglara gider", () => {
    const sluglar = new Set(BLOG_YAZILARI.map((yazi) => yazi.slug));

    for (const yazi of BLOG_YAZILARI) {
      expect(new Set(yazi.ilgiliYazilar).size).toBe(yazi.ilgiliYazilar.length);
      expect(yazi.ilgiliYazilar).not.toContain(yazi.slug);
      for (const ilgiliSlug of yazi.ilgiliYazilar) {
        expect(sluglar.has(ilgiliSlug)).toBe(true);
      }
    }
  });

  it("harici platform rehberleri kaynak baglantisi tasir", () => {
    const hariciYazilar = BLOG_YAZILARI.filter(
      (yazi) => yazi.kontrolSinifi === "harici_platform",
    );

    for (const yazi of hariciYazilar) {
      expect(yazi.kaynaklar.length).toBeGreaterThan(0);
      for (const kaynak of yazi.kaynaklar) {
        expect(kaynak.baslik.trim().length).toBeGreaterThan(0);
        expect(kaynak.url).toMatch(/^https:\/\//i);
      }
    }
  });

  it("blog metadata butun yazilari kaynakliymis gibi tanimlamaz", () => {
    const aciklama = String(blogMetadata.description ?? "").toLocaleLowerCase("tr-TR");
    expect(aciklama).not.toContain("kaynaklı işletme rehberleri");
    expect(aciklama).toContain("kontrol edilmiş işletme rehberleri");
  });
});

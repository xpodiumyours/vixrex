import { describe, expect, it } from "vitest";
import {
  AKTIF_BUSINESS_CATEGORIES,
  BUSINESS_CATEGORIES,
  isletmeUrunSablonu,
  resolveBusinessCategory,
  validateBusinessCategoryContract,
} from "../src/lib/businessCategories";
import { productTemplateByKey } from "../src/lib/productAttributeSchema";
import { VITRIN_FIELDS } from "../src/lib/vitrinFieldSchema";
import { PROFILES } from "../src/lib/vitrinProfile";

describe("ortak kategori core", () => {
  it("22 benzersiz ID ve 1-22 sabit sıra taşır", () => {
    expect(BUSINESS_CATEGORIES).toHaveLength(22);
    expect(new Set(BUSINESS_CATEGORIES.map((category) => category.id)).size).toBe(22);
    expect(BUSINESS_CATEGORIES.map((category) => category.order)).toEqual(
      Array.from({ length: 22 }, (_, index) => index + 1),
    );
  });

  it.each([
    ["Hizmet & Danışmanlık", "hizmet_danismanlik"],
    ["Eğitim & Ders", "egitim_ders"],
    ["Ev & Temizlik", "ev_temizlik"],
    ["Spor & Fitness", "spor_fitness"],
    ["Pet Shop & Veteriner", "pet_shop_veteriner"],
    ["Sağlık & Yaşam", "saglik_yasam"],
    ["Oto & Araç Hizmetleri", "oto_arac"],
  ])("eski etiketi çözer: %s", (legacyLabel, expectedId) => {
    expect(resolveBusinessCategory(legacyLabel)?.id).toBe(expectedId);
  });

  it("eski arama aliaslarını ve en özgül kısmi eşleşmeyi korur", () => {
    expect(resolveBusinessCategory("telefon servis")?.id).toBe("teknik_servis");
    expect(resolveBusinessCategory("pet hizmetleri")?.id).toBe("pet_shop_veteriner");
  });

  it("normalize edilmiş alias çakışmasını reddeder", () => {
    expect(() =>
      validateBusinessCategoryContract([
        { id: "bir", order: 1, label: "Bir", templateGroup: "diger", productTemplateKey: "generic", aliases: ["Çakışma"] },
        { id: "iki", order: 2, label: "İki", templateGroup: "diger", productTemplateKey: "generic", aliases: ["cakisma"] },
      ]),
    ).toThrow(/alias.*çakış/i);
  });

  it("her kategori geçerli bir ürün şablonuna bağlıdır", () => {
    for (const category of BUSINESS_CATEGORIES) {
      expect(productTemplateByKey(category.productTemplateKey)).not.toBeNull();
    }
    expect(isletmeUrunSablonu("giyim")).toBe("fashion");
    expect(isletmeUrunSablonu("Kuaför")).toBe("service");
    expect(isletmeUrunSablonu("kafe_lokanta")).toBe("cafe_restaurant");
  });

  it("çözülemeyen işletme kategorisi genel şablona düşer", () => {
    expect(isletmeUrunSablonu("", "")).toBe("generic");
    expect(isletmeUrunSablonu("bilinmeyen-zirva-9000")).toBe("generic");
  });

  it("geçersiz ürün şablonu taşıyan kategoriyi reddeder", () => {
    expect(() =>
      validateBusinessCategoryContract([
        { id: "bir", order: 1, label: "Bir", templateGroup: "diger", productTemplateKey: "olmayan_sablon", aliases: [] },
      ]),
    ).toThrow(/sözleşmesi geçersiz/i);
  });

  it("Next adapter ve alan şeması bütün canonical kategorileri kapsar", () => {
    expect(PROFILES.map((profile) => profile.id)).toEqual(
      BUSINESS_CATEGORIES.map((category) => category.id),
    );
    expect(PROFILES.map((profile) => profile.label)).toEqual(
      BUSINESS_CATEGORIES.map((category) => category.label),
    );
    const categoryField = VITRIN_FIELDS.find((field) => field.anahtar === "kategori");
    expect(categoryField?.secenekler).toEqual(
      AKTIF_BUSINESS_CATEGORIES.map((category) => category.label),
    );
  });
});

describe("aktif kategori süzgeci", () => {
  it("22 kaydın hepsi yerinde durur, üretici esnaf kollarıyla birlikte 10'u aktiftir", () => {
    expect(BUSINESS_CATEGORIES).toHaveLength(22);
    expect(BUSINESS_CATEGORIES.every((k) => typeof k.aktif === "boolean")).toBe(true);
    expect(AKTIF_BUSINESS_CATEGORIES.map((k) => k.id)).toEqual([
      "giyim",
      "butik",
      "gida",
      "kirtasiye",
      "kafe_lokanta",
      "kuafor",
      "teknik_servis",
      "tuhafiye_hobi",
      "hirdavat_nalbur",
      "zuccaciye",
    ]);
  });

  it("üretici esnaf kategorileri ve pasif kategoriler kayıpsız çözülür", () => {
    expect(resolveBusinessCategory("Oto & Araç Hizmetleri")?.id).toBe("oto_arac");
    expect(resolveBusinessCategory("Sağlık & Yaşam")?.id).toBe("saglik_yasam");
    expect(resolveBusinessCategory("kırtasiye")?.id).toBe("kirtasiye");
    expect(resolveBusinessCategory("Tuhafiye & Hobi")?.id).toBe("tuhafiye_hobi");
    expect(resolveBusinessCategory("Hırdavat & Nalbur")?.id).toBe("hirdavat_nalbur");
    expect(resolveBusinessCategory("Züccaciye")?.id).toBe("zuccaciye");
    expect(BUSINESS_CATEGORIES.map((k) => k.order)).toEqual(
      Array.from({ length: 22 }, (_, i) => i + 1),
    );
  });
});

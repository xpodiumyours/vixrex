import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import VitrinProfileView, {
  type VitrinProfileViewProps,
} from "../src/app/v/[slug]/VitrinProfileView";
import { VITRIN_FIELDS } from "../src/lib/vitrinFieldSchema";
import { sonrakiRehberAlan } from "../src/lib/vitrinReadiness";

// 2026-08-22, Faz 1 — "her alanın sayfada bir yeri olsun".
//
// Rehber balonu hedefini `[data-vixrex-editable="<anahtar>"]` ile arar;
// bulamazsa hiç açılmaz. Dolu vitrinde görünen alanların sahip modunda
// tıklanabilir işareti taşıması bu dosyanın sözleşmesidir.

const BOS_VITRIN: VitrinProfileViewProps = {
  storeName: "Test Mağazası",
  storeSlug: "test-magazasi",
  kategori: null,
  businessType: null,
  status: null,
  logoUrl: null,
  heroImage: "",
  description: "",
  corporateBio: null,
  address: null,
  workingHoursToday: null,
  workingHoursWeek: [],
  googleBusinessLink: null,
  publicUrl: "https://example.com/v/test-magazasi",
  whatsappUrl: null,
  instagramUrl: null,
  mapsUrl: null,
  mapsEmbedUrl: null,
  profile: {
    id: "giyim",
    label: "Giyim",
    family: "product",
    sectionTitle: "Ürünler",
    ctaLabel: "Ürün Sor",
    primaryActions: [],
  },
  collections: [],
  productCount: 0,
  sectionVisibility: null,
  provinceName: null,
  districtName: null,
  neighborhoodName: null,
  galleryItems: [],
  marketplaceLinks: [],
  articles: [],
  catalog: createElement("div", null, "Ürün kataloğu"),
};

function ciz(ekstra: Partial<VitrinProfileViewProps>) {
  return renderToStaticMarkup(
    createElement(VitrinProfileView, { ...BOS_VITRIN, ...ekstra }),
  );
}

describe("iskelet vitrin — sahip modunda hero alanları erişilebilir", () => {
  it("boş vitrinde her zaman çizilen hero alanlarının işareti var", () => {
    const html = ciz({ ownerMode: true });

    for (const anahtar of ["isletmeAdi", "kapakGorseli", "logo"]) {
      expect(html).toContain(`data-vixrex-editable="${anahtar}"`);
    }
  });
});

describe("müşteri görünümü — sahip araçları sızmaz", () => {
  it("ownerMode kapalıyken çıktıda hiç sahip işareti yok", () => {
    const html = ciz({});
    expect(html).not.toContain("data-vixrex-");
    expect(html).not.toContain("Bu bölüme eklenebilir");
  });

  // Boş bölümler ziyaretçide eskisi gibi tamamen gizli kalır.
  it("boş bölümler ziyaretçiye hiç çizilmez", () => {
    const html = ciz({});
    for (const bolumKimligi of ["kategoriler", "urunler", "hakkimizda", "galeri", "blog", "sss"]) {
      expect(html).not.toContain(`id="${bolumKimligi}"`);
    }
    expect(html).not.toContain("müşteriye görünmüyor");
  });
});

// Dolu bir vitrin: her bölüm gerçekten çizilir, alanların çoğu kendi
// görünen öğesini alır. Buradaki asıl soru "boş alan doldurulabiliyor mu"
// değil, "DOLDURDUKTAN SONRA düzeltilebiliyor mu" — 2026-08-22'de ölçüldü,
// 9 alan (il/ilçe dahil) dolduktan sonra erişilemez hâle geliyordu.
const DOLU_EKSTRA: Partial<VitrinProfileViewProps> = {
  kategori: "Giyim",
  businessType: "Butik",
  status: "Açık",
  isClosed: false,
  logoUrl: "/logo.png",
  heroImage: "/kapak.jpg",
  heroBadge: "Kadıköy'ün butiği",
  description: "Kısa tanıtım metni",
  corporateBio: "Hakkımızda yazısı",
  address: "Test Mah. Test Sok. No:1",
  phone: "02161234567",
  phoneUrl: "tel:+902161234567",
  email: "test@example.com",
  workingHoursToday: "09:00 - 19:00",
  workingHoursWeek: [{ day: "Pazartesi", hours: "09:00 - 19:00", isToday: true }],
  googleBusinessLink: "https://maps.google.com/isletme",
  whatsappUrl: "https://wa.me/905551112233",
  instagramUrl: "https://instagram.com/testmagaza",
  mapsUrl: "https://maps.google.com/yol",
  mapsEmbedUrl: "https://maps.google.com/embed",
  collections: [{ name: "Elbise", count: 3 }],
  productCount: 3,
  provinceName: "İstanbul",
  districtName: "Kadıköy",
  neighborhoodName: "Caddebostan",
  aboutSection: {
    kicker: "Biz kimiz",
    title: "Hakkımızda başlığı",
    body: "Hakkımızda yazısı",
    imageUrl: "/hakkinda.jpg",
    values: [{ id: "d1", title: "Değer", description: "Açıklama" }],
  },
  gallerySection: {
    items: [{ id: "g1", imageUrl: "/galeri.jpg", title: "Vitrin" }],
  },
  galleryItems: [{ id: "g1", imageUrl: "/galeri.jpg", title: "Vitrin" }],
  articles: [{ id: "y1", slug: "ilk-yazi", title: "İlk yazı", content: "İçerik" }],
  faqItems: [{ id: "s1", question: "Soru?", answer: "Cevap." }],
};

describe("dolu vitrin — alanlar dolduktan sonra da düzeltilebilir", () => {
  it("sayfada yeri olan alanların hepsi hâlâ tıklanabilir", () => {
    const html = ciz({ ...DOLU_EKSTRA, ownerMode: true });

    const ulasilamayan = VITRIN_FIELDS.filter(
      (alan) =>
        !["il", "ilce", "mahalle", "kategori", "isletmeTuru"].includes(alan.anahtar),
    )
      .filter((alan) => !html.includes(`data-vixrex-editable="${alan.anahtar}"`))
      .map((alan) => alan.anahtar);

    expect(ulasilamayan, "dolduktan sonra erişilemez hâle gelen alanlar").toEqual([]);
    expect(html).not.toContain('data-vixrex-editable="kategori"');
    expect(html).not.toContain('data-vixrex-editable="isletmeTuru"');
  });

  it("dolu vitrinde de müşteri görünümüne sahip işareti sızmaz", () => {
    const html = ciz({ ...DOLU_EKSTRA });
    expect(html).not.toContain("data-vixrex-");
    expect(html).not.toContain("Bu bölüme eklenebilir");
  });

  it("instagram doluysa iletişim kartında @kullaniciadi görünür (müşteri)", () => {
    const html = ciz({ ...DOLU_EKSTRA });
    expect(html).toContain("@testmagaza");
  });

  it("instagram alanı sahip modunda düzenlenebilir kalır", () => {
    const html = ciz({ ...DOLU_EKSTRA, ownerMode: true });
    expect(html).toContain('data-vixrex-editable="instagram"');
  });
});

describe("Aymira Tuhafiye — işletme türü varken kategori dayatılmaz", () => {
  const TASLAK = {
    name: "Aymira Tuhafiye",
    shelf_image_url: "https://cdn.vixrex.com/kapak.jpg",
    whatsapp: "905551112233",
    address: "Atatürk Caddesi No:12",
    province_name: "İstanbul",
    district_name: "Kadıköy",
    hero_badge: "El emeği",
    description: "El örgüsü ve tuhafiye ürünleri",
    business_type: "Tuhafiye ve Örgü Malzemeleri",
    kategori: "",
  };

  it("zorunlu 6 alan ve işletme türü doluyken sıradaki alan kategori veya işletme türü olmaz", () => {
    const sonraki = sonrakiRehberAlan(TASLAK, null, new Set());
    expect(sonraki?.anahtar).not.toBe("kategori");
    expect(sonraki?.anahtar).not.toBe("isletmeTuru");
  });

  it("işletme türü vitrinde görünür ama sahip modunda düzenlenemez", () => {
    const html = ciz({
      businessType: "Tuhafiye ve Örgü Malzemeleri",
      ownerMode: true,
    });
    expect(html).toContain("Tuhafiye ve Örgü Malzemeleri");
    expect(html).not.toContain('data-vixrex-editable="isletmeTuru"');
    expect(html).not.toContain('data-vixrex-editable="kategori"');
  });
});

describe("hero rozeti — ilce tekrari gizlenir, ozel rozet gosterilir", () => {
  it("ilce iceren heroBadge musteri gorunumunde gizlenir", () => {
    const html = ciz({ heroBadge: "Kadıköy'ün butiği", districtName: "Kadıköy" });
    expect(html).not.toContain("Kadıköy'ün butiği");
  });

  it("ozel heroBadge musteri gorunumunde gosterilir", () => {
    const html = ciz({ heroBadge: "25 Yillik Usta", districtName: "Kadıköy" });
    expect(html).toContain("25 Yillik Usta");
  });
});

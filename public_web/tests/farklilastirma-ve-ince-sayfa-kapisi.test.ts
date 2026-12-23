import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  hesaplaMetinKopyaSkoru,
  ilkIkiCumleKelimeSayisi,
  uretAeoUrunSoruCevaplari,
  uretMagazaBaslangicProfili,
  yerelAciSec,
  YEREL_ANLATIM_ACILARI,
} from "@/lib/farklilastirmaMotoru";
import {
  cikarYerelFizikselKanit,
  urunSayfasiIndekslenebilirMi,
  vitrinSayfasiIndekslenebilirMi,
} from "@/lib/yerelKanit";

const m = vi.hoisted(() => ({
  from: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { from: m.from },
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => unknown) => loader,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: m.notFound,
}));

vi.mock("@/components/ProductDetailExperience", () => ({
  default: () => null,
}));

vi.mock("@/components/VitrinCartDock", () => ({
  default: () => null,
}));

import { generateMetadata as urunMetadata } from "@/app/v/[slug]/urun/[productSlug]/page";
import { buildPublicStoreMetadata } from "@/lib/vitrinStorefrontBundle";

type ZincirSonucu = { data?: unknown; error?: unknown };

function zincir(sonuc: ZincirSonucu): Record<string, unknown> {
  const z: Record<string, unknown> = {};
  z.select = () => z;
  z.eq = () => z;
  z.order = () => z;
  z.limit = () => z;
  z.single = async () => sonuc;
  z.maybeSingle = async () => sonuc;
  z.then = (coz: (deger: unknown) => unknown) => Promise.resolve(sonuc).then(coz);
  return z;
}

function magazaSatiri(ek: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "ornek-magaza",
    name: "Örnek Mağaza",
    business_type: "Butik",
    description: "Kadıköy'de yerinde inceleme sunan butik.",
    corporate_bio: "Yerel esnaf.",
    whatsapp: "905551112233",
    phone: "05551112233",
    email: "iletisim@ornek.test",
    hero_badge: null,
    instagram: null,
    address: "Mühürdar Cad. No: 42",
    status: "Açık",
    marketplace_links: [],
    gallery_items: [],
    faq_items: [],
    about_kicker: null,
    about_title: null,
    about_image_url: null,
    about_values: [],
    shelf_image_url: "https://cdn.vixrex.com/raf.jpg",
    logo_url: "https://cdn.vixrex.com/logo.png",
    working_hours: "09:00 - 20:00",
    is_published: true,
    is_demo: false,
    kategori: "Butik",
    latitude: 40.99,
    longitude: 29.02,
    google_business_link: null,
    business_verified_at: null,
    product_storage_version: 2,
    province_name: "İstanbul",
    district_name: "Kadıköy",
    neighborhood_name: "Caferağa",
    section_visibility: null,
    ...ek,
  };
}

const GECERLI_URUN = {
  name: "Keten Gömlek",
  imageUrls: ["https://cdn.vixrex.com/urun-1.jpg"],
  priceAmount: 1290,
  currency: "TRY",
  brand: "VixMarka",
  description: "Keten dokuma gömlek.",
  stockStatus: "Mevcut",
  stockQuantity: 5,
  variants: [{ id: "v1", options: { Beden: "M", Renk: "Bej" } }],
};

describe("yerel fiziksel kanıt modeli (6 kanıt grubu)", () => {
  it("altı kanıt grubunu üretir, Kural 32 hassas değerleri ve alış fiyatını sızdırmaz", () => {
    const kanit = cikarYerelFizikselKanit({
      magaza: {
        name: "Aksakal İç Giyim",
        slug: "aksakal-ic-giyim",
        address: "Mühürdar Cad. No: 42 VKN 1234567890",
        neighborhood_name: "Caferağa",
        district_name: "Kadıköy",
        province_name: "İstanbul",
        working_hours: "09:00 - 20:00",
        whatsapp: "905551112233",
      },
      urun: {
        name: "Keten Gömlek",
        imageUrls: ["https://cdn.vixrex.com/urun-1.jpg"],
        price: "alış fiyatı: 145,50 TL",
        priceAmount: 1290,
        currency: "TRY",
        brand: "VixMarka",
        barcode: "4006381333931",
        stockQuantity: 4,
        variants: [{ id: "v1", options: { Beden: "M", Renk: "Bej" } }],
      },
    });

    expect(Object.keys(kanit).sort()).toEqual(
      ["calismaSaatleri", "kimlik", "konum", "raf", "teslim", "varyantlar"].sort(),
    );
    expect(kanit.konum.ilce).toBe("Kadıköy");
    expect(kanit.konum.mahalle).toBe("Caferağa");
    expect(kanit.konum.il).toBe("İstanbul");
    expect(kanit.raf.perakendeFiyat).toContain("1290");
    expect(kanit.raf.stokAdedi).toBe(4);
    expect(kanit.raf.stokta).toBe(true);
    expect(kanit.varyantlar).toEqual(["Beden: M", "Renk: Bej"]);
    expect(kanit.calismaSaatleri).toContain("09:00");
    expect(kanit.teslim.yerindeInceleme).toBe(true);
    expect(kanit.teslim.ikiSaatRaftaAyirt).toBe(true);
    expect(kanit.teslim.whatsappTeyidi).toBe(true);
    expect(kanit.kimlik.marka).toBe("VixMarka");
    expect(kanit.kimlik.gtin).toBe("4006381333931");

    const tumMetin = JSON.stringify(kanit);
    expect(tumMetin).not.toContain("1234567890");
    expect(tumMetin).not.toContain("145,50");
    expect(tumMetin.toLocaleLowerCase("tr-TR")).not.toContain("alış fiyat");
  });

  it("açık sokak adresi, mahalle, ilçe ve il kanıtlarını birlikte taşır", () => {
    const kanit = cikarYerelFizikselKanit({
      magaza: {
        address: "Moda Caddesi No 10",
        neighborhood_name: "Moda",
        district_name: "Kadıköy",
        province_name: "İstanbul",
      },
    });
    expect(kanit.konum.konumMetni).toBe("Moda Caddesi No 10, Moda, Kadıköy, İstanbul");
    expect(kanit.raf.perakendeFiyat).toBe("");
    expect(kanit.teslim.ikiSaatRaftaAyirt).toBe(false);
    expect(kanit.teslim.whatsappTeyidi).toBe(false);
  });
});

describe("ince sayfa noindex kalite kapısı", () => {
  it("demo mağaza her zaman indekslenemez", () => {
    expect(
      urunSayfasiIndekslenebilirMi({
        store: { name: "Demo Mağaza", is_demo: true, district_name: "Kadıköy" },
        urun: GECERLI_URUN,
      }),
    ).toBe(false);
    expect(
      vitrinSayfasiIndekslenebilirMi({
        name: "Demo Mağaza",
        is_demo: true,
        district_name: "Kadıköy",
      }),
    ).toBe(false);
  });

  it("geçerli ürün adı veya güvenli ürün görseli yoksa ürün sayfası indekslenemez", () => {
    expect(
      urunSayfasiIndekslenebilirMi({
        store: { name: "Örnek Mağaza", district_name: "Kadıköy" },
        urun: { ...GECERLI_URUN, name: "   " },
      }),
    ).toBe(false);
    expect(
      urunSayfasiIndekslenebilirMi({
        store: { name: "Örnek Mağaza", district_name: "Kadıköy" },
        urun: { ...GECERLI_URUN, imageUrls: [] },
      }),
    ).toBe(false);
    expect(
      urunSayfasiIndekslenebilirMi({
        store: { name: "Örnek Mağaza", district_name: "Kadıköy" },
        urun: {
          ...GECERLI_URUN,
          imageUrls: ["data:image/png;base64,AAAA", "chrome-extension://x/screenshot.png"],
        },
      }),
    ).toBe(false);
  });

  it("konum ve ürün kanıtı aynı anda boşsa tek satırlık boş kabuk indekslenemez", () => {
    expect(
      urunSayfasiIndekslenebilirMi({
        store: { name: "Boş Mağaza" },
        urun: {
          name: "Ürün",
          imageUrls: ["https://cdn.vixrex.com/urun-1.jpg"],
        },
      }),
    ).toBe(false);
    expect(
      vitrinSayfasiIndekslenebilirMi({ name: "Boş Mağaza" }),
    ).toBe(false);
  });

  it("gerçek yayınlı esnaf ürünü ve vitrini indekslenir", () => {
    expect(
      urunSayfasiIndekslenebilirMi({
        store: {
          name: "Aksakal İç Giyim",
          address: "Atatürk Cad. No 8",
          district_name: "Ümraniye",
          province_name: "İstanbul",
        },
        urun: GECERLI_URUN,
      }),
    ).toBe(true);
    expect(
      vitrinSayfasiIndekslenebilirMi(
        { name: "Aksakal İç Giyim", district_name: "Ümraniye" },
        [],
      ),
    ).toBe(true);
    expect(
      vitrinSayfasiIndekslenebilirMi(
        { name: "Görselli Ürün Butiği" },
        [{ imageUrls: ["https://cdn.vixrex.com/urun-1.jpg"] }],
      ),
    ).toBe(true);
    expect(
      vitrinSayfasiIndekslenebilirMi({
        name: "Özgün Açıklama Butiği",
        description: "Kendi seçtiğimiz ürünleri yerinde gösteriyoruz.",
      }),
    ).toBe(true);
  });

  it("vitrin metadata robots kararı kalite kapısından gelir", () => {
    const gercek = buildPublicStoreMetadata(
      magazaSatiri() as never,
    );
    expect((gercek.robots as { index?: boolean }).index).toBe(true);

    const demo = buildPublicStoreMetadata(
      magazaSatiri({ is_demo: true }) as never,
    );
    expect((demo.robots as { index?: boolean }).index).toBe(false);

    const bosKabuk = buildPublicStoreMetadata(
      magazaSatiri({
        address: null,
        district_name: null,
        province_name: null,
        description: null,
        corporate_bio: null,
      }) as never,
    );
    expect((bosKabuk.robots as { index?: boolean }).index).toBe(false);
  });

  describe("ürün sayfası generateMetadata", () => {
    const store = {
      id: "11111111-1111-4111-8111-111111111111",
      slug: "ornek-magaza",
      name: "Örnek Mağaza",
      address: "Mühürdar Cad. No: 42",
      district_name: "Kadıköy",
      province_name: "İstanbul",
      is_demo: false,
    };
    const product = {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Keten Gömlek",
      slug: "keten-gomlek",
      description: "Keten dokuma gömlek.",
      price_text: "1290 TL",
      price_amount: 1290,
      currency: "TRY",
      stock_status: "Mevcut",
      stock_quantity: 5,
      brand: "VixMarka",
      image_urls: ["https://cdn.vixrex.com/urun-1.jpg"],
      is_visible: true,
      is_active: true,
    };

    beforeEach(() => {
      vi.clearAllMocks();
      m.notFound.mockImplementation(() => {
        throw new Error("NEXT_NOT_FOUND");
      });
    });

    function kur(ekStore: Record<string, unknown>, ekUrun: Record<string, unknown>) {
      m.from.mockImplementation((tablo: string) => {
        if (tablo === "stores") return zincir({ data: { ...store, ...ekStore }, error: null });
        if (tablo === "products") return zincir({ data: { ...product, ...ekUrun }, error: null });
        if (tablo === "product_categories") return zincir({ data: { name: "Giyim" }, error: null });
        return zincir({ data: null, error: null });
      });
    }

    it("görselli ve kanıtlı üründe index true döner", async () => {
      kur({}, {});
      const metadata = await urunMetadata({
        params: Promise.resolve({ slug: "ornek-magaza", productSlug: "keten-gomlek" }),
      });
      expect((metadata.robots as { index?: boolean }).index).toBe(true);
    });

    it("görseli olmayan ve kanıtsız ince üründe index false döner", async () => {
      kur(
        { address: null, district_name: null, province_name: null },
        {
          image_urls: [],
          price_text: null,
          price_amount: null,
          brand: null,
          description: null,
          stock_status: null,
          stock_quantity: null,
        },
      );
      const metadata = await urunMetadata({
        params: Promise.resolve({ slug: "ornek-magaza", productSlug: "keten-gomlek" }),
      });
      expect((metadata.robots as { index?: boolean }).index).toBe(false);
    });

    it("demo mağaza ürününde index false döner", async () => {
      kur({ is_demo: true }, {});
      const metadata = await urunMetadata({
        params: Promise.resolve({ slug: "ornek-magaza", productSlug: "keten-gomlek" }),
      });
      expect((metadata.robots as { index?: boolean }).index).toBe(false);
    });
  });
});

describe("100 esnaf farklılaştırma motoru", () => {
  const SEMTLER = [
    "Mühürdar",
    "Bahariye",
    "Moda",
    "Fikirtepe",
    "Göztepe",
    "Acıbadem",
    "Bostancı",
    "Suadiye",
    "Kozyatağı",
    "Erenköy",
  ];
  const SOKAKLAR = [
    "Mühürdar Caddesi",
    "Bahariye Caddesi",
    "Moda Caddesi",
    "Fikirtepe Sokak",
    "Göztepe Mahallesi Yolu",
    "Acıbadem Caddesi",
    "Bostancı Sahil Yolu",
    "Suadiye Caddesi",
    "Kozyatağı Sokak",
    "Erenköy Caddesi",
  ];
  const MAHALLELER = [
    "Caferağa",
    "Osmanağa",
    "Moda",
    "Fikirtepe",
    "Göztepe",
    "Acıbadem",
    "Bostancı",
    "Suadiye",
    "Kozyatağı",
    "Erenköy",
  ];
  const SAATLER = [
    "09:00 - 20:00",
    "10:00 - 19:00",
    "09:30 - 18:30",
    "11:00 - 21:00",
    "08:30 - 17:30",
    "10:30 - 20:30",
    "09:15 - 19:45",
    "12:00 - 22:00",
    "08:00 - 18:00",
    "11:30 - 20:00",
  ];

  function esnaflar() {
    return SEMTLER.map((semt, index) => ({
      name: `${semt} Butik`,
      slug: `butik-${index + 1}`,
      kategori: "Butik",
      address: `${SOKAKLAR[index]} No ${10 + index}`,
      neighborhoodName: MAHALLELER[index],
      districtName: "Kadıköy",
      provinceName: "İstanbul",
      workingHours: SAATLER[index],
    }));
  }

  function urun(index: number) {
    return {
      name: "Keten Gömlek",
      brand: "VixMarka",
      priceAmount: 1000 + index * 137,
      currency: "TRY",
      stockQuantity: index % 5,
      variants: [
        { id: `v${index}-1`, options: { Beden: ["S", "M", "L", "XL"][index % 4], Renk: ["Bej", "Mavi", "Yeşil"][index % 3] } },
      ],
    };
  }

  it("aynı ürün ve ilçedeki 10 esnafın AEO metinleri ikili Jaccard skorunda 0.45 altında kalır", () => {
    const metinler = esnaflar().map((magaza, index) => {
      const cevaplar = uretAeoUrunSoruCevaplari({ magaza, urun: urun(index) });
      return cevaplar.map((cevap) => `${cevap.soru} ${cevap.cevap}`).join(" ");
    });
    expect(metinler).toHaveLength(10);
    for (let i = 0; i < metinler.length; i += 1) {
      for (let j = i + 1; j < metinler.length; j += 1) {
        const skor = hesaplaMetinKopyaSkoru(metinler[i], metinler[j]);
        expect(skor, `esnaf ${i + 1} ile ${j + 1}`).toBeLessThan(0.45);
      }
    }
  });

  it("AEO başlıkları doğal soru cümlesidir ve ilk 2 cümle 35-55 kelime arasındadır", () => {
    const cevaplar = uretAeoUrunSoruCevaplari({
      magaza: esnaflar()[0],
      urun: { ...urun(0), stockQuantity: 5 },
    });
    expect(cevaplar.length).toBeGreaterThanOrEqual(3);
    for (const cevap of cevaplar) {
      expect(cevap.soru.trim().endsWith("?")).toBe(true);
      expect(cevap.cevap).toContain("Kadıköy");
      const kelime = ilkIkiCumleKelimeSayisi(cevap.cevap);
      expect(kelime, cevap.soru).toBeGreaterThanOrEqual(35);
      expect(kelime, cevap.soru).toBeLessThanOrEqual(55);
    }
    const tumu = cevaplar.map((cevap) => `${cevap.soru} ${cevap.cevap}`).join(" ");
    expect(tumu.toLocaleLowerCase("tr-TR")).toContain("kargo ve online ödeme yoktur");
    expect(tumu.toLocaleLowerCase("tr-TR")).toContain("2 saat rafta ayırt");
  });

  it("yerel açı seçimi deterministiktir, rastgelelik taşımaz", () => {
    const ilk = yerelAciSec("muhurdar-butik|Keten Gömlek");
    const ikinci = yerelAciSec("muhurdar-butik|Keten Gömlek");
    expect(ilk).toBe(ikinci);
    expect(YEREL_ANLATIM_ACILARI).toContain(ilk);
    const onEsnaf = esnaflar().map((magaza) => yerelAciSec(`${magaza.slug}|Keten Gömlek`));
    expect(onEsnaf.every((aci) => YEREL_ANLATIM_ACILARI.includes(aci))).toBe(true);
  });

  it("mağaza başlangıç profili gerçek adres, ilçe ve kategoriye dayanır; klişe hikâye uydurmaz", () => {
    const profil = uretMagazaBaslangicProfili({
      name: "Mühürdar Butik",
      kategori: "Butik",
      businessType: "",
      address: "Mühürdar Caddesi No 10",
      districtName: "Kadıköy",
      provinceName: "İstanbul",
    });
    const tumu = `${profil.description} ${profil.corporate_bio} ${JSON.stringify(profil.faq_items)}`;
    expect(profil.description).toContain("Mühürdar Butik");
    expect(profil.description).toContain("Kadıköy");
    expect(profil.description).toContain("Mühürdar Caddesi No 10");
    expect(profil.corporate_bio).toContain("Mühürdar Butik");
    expect(profil.corporate_bio).toContain("Kadıköy");
    expect(profil.about_values).toHaveLength(3);
    expect(profil.faq_items).toHaveLength(4);
    for (const sss of profil.faq_items) {
      expect(sss.question.trim().endsWith("?")).toBe(true);
      expect(sss.answer).toContain("Kadıköy");
    }
    expect(tumu).not.toContain("30 yıllık");
    expect(tumu).not.toContain("kahveye bekleriz");
    expect(tumu).not.toContain("Sezonun en trend");
  });

  it("aynı ilçedeki iki farklı butiğin başlangıç profilleri birbirinin kopyası değildir", () => {
    const birinci = uretMagazaBaslangicProfili({
      name: "Mühürdar Butik",
      kategori: "Butik",
      address: "Mühürdar Caddesi No 10",
      districtName: "Kadıköy",
      provinceName: "İstanbul",
    });
    const ikinci = uretMagazaBaslangicProfili({
      name: "Bahariye Moda",
      kategori: "Butik",
      address: "Bahariye Caddesi No 52",
      districtName: "Kadıköy",
      provinceName: "İstanbul",
    });
    const metin = (profil: typeof birinci) =>
      `${profil.description} ${profil.corporate_bio} ${JSON.stringify(profil.faq_items)}`;
    expect(hesaplaMetinKopyaSkoru(metin(birinci), metin(ikinci))).toBeLessThan(0.45);
    expect(birinci.description).not.toBe(ikinci.description);
  });

  it("esnafın kendi açıklaması varsa başlangıç profili onu ezmez", () => {
    const ozel = "Biz pamuklu kumaş satan küçük bir aile butiğiyiz.";
    const profil = uretMagazaBaslangicProfili({
      name: "Özel Butik",
      kategori: "Butik",
      address: "Moda Caddesi No 3",
      districtName: "Kadıköy",
      provinceName: "İstanbul",
      customDescription: ozel,
    });
    expect(profil.description).toBe(ozel);
    expect(profil.corporate_bio.length).toBeGreaterThan(0);
    expect(profil.faq_items.length).toBe(4);
  });

  it("kopya ölçeri aynı metinde 1, ilgisiz metinlerde 0 verir", () => {
    expect(hesaplaMetinKopyaSkoru("keten gömlek mavi", "keten gömlek mavi")).toBe(1);
    expect(
      hesaplaMetinKopyaSkoru(
        "keten gömlek mavi raflarda",
        "pamuklu pantolon bej",
      ),
    ).toBe(0);
    expect(hesaplaMetinKopyaSkoru("", "")).toBe(1);
  });
});

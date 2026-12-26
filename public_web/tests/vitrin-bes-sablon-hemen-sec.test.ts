import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const gorselCagrilari = vi.hoisted(() => ({
  liste: [] as Array<Record<string, unknown>>,
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    gorselCagrilari.liste.push(props);
    return createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
      className: String(props.className ?? ""),
      sizes: props.sizes as string | undefined,
      loading: props.loading as string | undefined,
      "data-priority": props.priority === true ? "true" : undefined,
      "data-fill": props.fill === true ? "true" : undefined,
    });
  },
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/v/test-magaza",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/canliVitrinSenkron", () => ({
  taslakClientId: () => "test-istemci-kimligi",
  useCanliVitrinSenkron: () => {},
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(async () => ({ data: null, error: null })),
  },
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: vi.fn(() => ({ from: vi.fn(), rpc: vi.fn() })),
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => unknown) => loader,
  revalidateTag: vi.fn(),
}));

import VitrinProfileView, {
  type VitrinProfileViewProps,
} from "@/app/v/[slug]/VitrinProfileView";
import VitrinGorunumSecici from "@/components/owner/VitrinGorunumSecici";
import { VitrinimEditor } from "@/components/owner/VitrinimEditor";
import {
  buildVitrinRenderModel,
  type PublicStoreRow,
} from "@/lib/vitrinStorefrontBundle";
import {
  acikKapaliRozetiHesapla,
  kategoriKapaklariniCikar,
  vitrinGorunumGuncellemeYayinla,
  vitrinGorunumGuncellemesiniDinle,
} from "@/lib/vitrinGorunumSablonu";

const HAZIR_KAPAK_URL =
  "https://cdn.vixrex.com/category-templates/giyim/cover-1.webp";
const UZUN_ACIKLAMA =
  "El emeği ürünlerimizle her mevsim yenilenen raflarda seçkin parçalar sunuyoruz. Kapıdan içeri adım attığınız anda kendinizi özel hissedeceğiniz sıcak bir alışveriş deneyimi için buradayız.";

function temelProps(
  ekstra: Partial<VitrinProfileViewProps> = {},
): VitrinProfileViewProps {
  return {
    storeName: "Aymira Tuhafiye",
    storeSlug: "test-magaza",
    kategori: "Giyim",
    businessType: "Butik",
    status: "active",
    logoUrl: null,
    heroImage: HAZIR_KAPAK_URL,
    description: UZUN_ACIKLAMA,
    corporateBio: null,
    address: null,
    workingHoursToday: null,
    workingHoursWeek: [],
    googleBusinessLink: null,
    publicUrl: "https://example.com/v/test-magaza",
    whatsappUrl: "https://wa.me/905551112233",
    instagramUrl: null,
    mapsUrl: "https://maps.google.com/yol",
    mapsEmbedUrl: null,
    profile: {
      id: "giyim",
      label: "Giyim",
      family: "product",
      sectionTitle: "Ürünler",
      ctaLabel: "Ürün Sor",
      primaryActions: ["whatsapp", "maps"],
    },
    collections: [],
    productCount: 0,
    sectionVisibility: null,
    provinceName: "İstanbul",
    districtName: "Çekmeköy",
    neighborhoodName: "Cumhuriyet",
    galleryItems: [],
    marketplaceLinks: [],
    articles: [],
    catalog: createElement("div", null, "Katalog"),
    ...ekstra,
  };
}

function heroHtml(html: string): string {
  const baslangic = html.indexOf('id="ust-bolum"');
  const bitis = html.indexOf("</section>", baslangic);
  return bitis > baslangic ? html.slice(baslangic, bitis) : html.slice(baslangic);
}

function kacKez(metin: string, parca: string): number {
  return metin.split(parca).length - 1;
}

function magazaSatiri(ek?: Partial<PublicStoreRow>): PublicStoreRow {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    slug: "test-magaza",
    name: "Aymira Tuhafiye",
    kategori: "Giyim",
    business_type: "Butik",
    description: UZUN_ACIKLAMA,
    corporate_bio: null,
    whatsapp: "905551112233",
    phone: null,
    email: null,
    hero_badge: null,
    instagram: null,
    address: null,
    status: "active",
    marketplace_links: null,
    gallery_items: null,
    faq_items: null,
    about_kicker: null,
    about_title: null,
    about_image_url: null,
    about_values: null,
    shelf_image_url: HAZIR_KAPAK_URL,
    logo_url: null,
    working_hours: null,
    is_published: true,
    is_demo: false,
    latitude: null,
    longitude: null,
    google_business_link: null,
    business_verified_at: null,
    product_storage_version: 2,
    theme_preset: null,
    rating_score: null,
    review_count: null,
    province_name: "İstanbul",
    district_name: "Çekmeköy",
    neighborhood_name: "Cumhuriyet",
    section_visibility: null,
    ...ek,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  gorselCagrilari.liste.length = 0;
});

describe("beş vitrin şablonu hazır kapak ile çizilir", () => {
  it.each(["1", "2", "3", "4", "5"] as const)(
    "şablon %s hazır kapak adresini fill ve priority ile basar",
    (sablon) => {
      gorselCagrilari.liste.length = 0;
      const html = renderToStaticMarkup(
        createElement(VitrinProfileView, temelProps({ vitrinTemplate: sablon })),
      );
      expect(html).toContain(`data-vitrin-template="${sablon}"`);
      expect(html).toContain(HAZIR_KAPAK_URL);
      const kapak = gorselCagrilari.liste.find((kayit) => kayit.src === HAZIR_KAPAK_URL);
      expect(kapak).toBeDefined();
      expect(kapak?.fill).toBe(true);
      expect(kapak?.priority).toBe(true);
      expect(kapak?.sizes).toBe("100vw");
      expect(String(kapak?.className ?? "")).toContain("object-cover");
    },
  );

  it("her şablonun yerleşim sınıfı birbirinden ayrı durur", () => {
    const beklenen: Record<string, string[]> = {
      "1": ["h-[200px]", "lg:grid-cols-2", "bg-[#147DFF]"],
      "2": ["h-[185px]", "rounded-2xl", "items-center", "text-center"],
      "3": ["min-h-[420px]", "lg:min-h-[480px]"],
      "4": ["h-[156px]", "lg:h-[230px]"],
      "5": ["h-[195px]", "lg:min-h-[380px]", "rounded-2xl"],
    };
    for (const [sablon, siniflar] of Object.entries(beklenen)) {
      const html = renderToStaticMarkup(
        createElement(VitrinProfileView, temelProps({ vitrinTemplate: sablon })),
      );
      for (const sinif of siniflar) {
        expect(html, `şablon ${sablon} sınıfı ${sinif}`).toContain(sinif);
      }
    }
  });

  it("kapak yokken kırık görsel basmadan koyu lacivert degrade zemin durur", () => {
    gorselCagrilari.liste.length = 0;
    const html = renderToStaticMarkup(
      createElement(VitrinProfileView, temelProps({ heroImage: "" })),
    );
    expect(html).toContain("bg-gradient-to-br");
    expect(html).toContain("from-[#050B1A]");
    expect(html).toContain("to-[#050B1A]");
    expect(gorselCagrilari.liste.filter((kayit) => kayit.src === "")).toHaveLength(0);
    expect(html).not.toContain("/category-templates/");
  });

  it("hero içinde WhatsApp ve Yol Tarifi aksiyonları çalışır durur", () => {
    const html = heroHtml(
      renderToStaticMarkup(createElement(VitrinProfileView, temelProps())),
    );
    expect(html).toContain("WhatsApp");
    expect(html).toContain("Yol Tarifi");
    expect(html).toContain('href="https://wa.me/905551112233"');
    expect(html).toContain('href="https://maps.google.com/yol"');
  });
});

describe("hero tekilleri: tek ilçe, tek logo, kesintisiz açıklama", () => {
  it("adres boşken mahalle ilçe il tek satırda görünür, ilçe tekrarlanmaz", () => {
    const html = heroHtml(
      renderToStaticMarkup(createElement(VitrinProfileView, temelProps())),
    );
    expect(kacKez(html, "Çekmeköy")).toBe(1);
    expect(html).toContain("Cumhuriyet, Çekmeköy, İstanbul");
    expect(html).toContain("Giyim · Butik");
  });

  it("açık adres varken konum satırı yalnız açık adresi yazar", () => {
    const html = heroHtml(
      renderToStaticMarkup(
        createElement(
          VitrinProfileView,
          temelProps({ address: "Mimar Sinan Cad. No:12" }),
        ),
      ),
    );
    expect(html).toContain("Mimar Sinan Cad. No:12");
    expect(kacKez(html, "Çekmeköy")).toBe(0);
  });

  it("logo yokken sahte baş harf dairesi basılmaz, gerçek logo tek yerde durur", () => {
    const logosuz = heroHtml(
      renderToStaticMarkup(createElement(VitrinProfileView, temelProps())),
    );
    expect(logosuz).not.toContain("text-blue-400 font-extrabold text-xl");
    expect(logosuz).not.toContain(">A</span>");

    const logoUrl = "https://cdn.example.com/gercek-logo.png";
    const logolu = heroHtml(
      renderToStaticMarkup(
        createElement(VitrinProfileView, temelProps({ logoUrl })),
      ),
    );
    expect(kacKez(logolu, logoUrl)).toBe(1);
    expect(logolu).not.toContain(">A</span>");
  });

  it("tanıtım metni kesilmeden tam basılır ve hero satır kırpma sınıfı taşımaz", () => {
    const html = heroHtml(
      renderToStaticMarkup(createElement(VitrinProfileView, temelProps())),
    );
    expect(html).toContain(UZUN_ACIKLAMA);
    expect(html).not.toContain("line-clamp-2");
  });

  it("hero görünürken üst barda mağaza adı ve ikinci WhatsApp tekrarlanmaz", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinProfileView, temelProps()),
    );
    expect(html).not.toContain("data-ust-bar-kompakt");
    expect(kacKez(html, "storefront_floating")).toBe(0);
  });
});

describe("açık kapalı rozeti sahte kırmızı üretmez", () => {
  it("çalışma saati yok ve durum draft iken kapalı rozeti hiç basılmaz", () => {
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        temelProps({ status: "draft", isClosed: true, workingHoursToday: null }),
      ),
    );
    expect(html).not.toContain("Şu an kapalı");
    expect(html).not.toContain("Şu an açık");
  });

  it("çalışma saati yok ve durum fallback iken kapalı rozeti hiç basılmaz", () => {
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        temelProps({
          status: "Açık",
          openStateSource: "fallback",
          isClosed: true,
          workingHoursToday: null,
        }),
      ),
    );
    expect(html).not.toContain("Şu an kapalı");
    expect(html).not.toContain("Şu an açık");
  });

  it("yalnız açıkça kapalı durumunda kırmızı rozet basılır", () => {
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        temelProps({ status: "Kapalı", isClosed: true, workingHoursToday: null }),
      ),
    );
    expect(html).toContain("Şu an kapalı");
  });

  it("gerçek mesai dışı saatte kırmızı, mesai içinde yeşil rozet basılır", () => {
    const kapaliHtml = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        temelProps({
          status: "Kapalı · Bugün kapandı",
          openStateSource: "hours",
          workingHoursToday: "Bugün 09:00–19:00",
          isClosed: true,
        }),
      ),
    );
    expect(kapaliHtml).toContain("Şu an kapalı");

    const acikHtml = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        temelProps({
          status: "Açık · 19:00 kadar",
          openStateSource: "hours",
          workingHoursToday: "Bugün 09:00–19:00",
          isClosed: false,
        }),
      ),
    );
    expect(acikHtml).toContain("Şu an açık");
    expect(acikHtml).not.toContain("Şu an kapalı");
  });

  it("rozet hesabı çalışma saati olmayan draft ve active durumunda kapalı döndürmez", () => {
    expect(
      acikKapaliRozetiHesapla({ status: "draft", workingHoursToday: null, isClosed: true }),
    ).toEqual({ goster: false, kapali: false });
    expect(
      acikKapaliRozetiHesapla({ status: "active", workingHoursToday: null, isClosed: true }),
    ).toEqual({ goster: false, kapali: false });
    expect(
      acikKapaliRozetiHesapla({
        status: "Açık",
        openStateSource: "fallback",
        workingHoursToday: null,
        isClosed: true,
      }),
    ).toEqual({ goster: false, kapali: false });
    expect(
      acikKapaliRozetiHesapla({ status: "kapalı", workingHoursToday: null, isClosed: true }),
    ).toEqual({ goster: true, kapali: true });
  });

  it("model çalışma saati boş mağazada fallback kaynağını taşır ve vitrin rozet basmaz", async () => {
    const model = await buildVitrinRenderModel({
      store: magazaSatiri(),
      articles: [],
      visibleProducts: [],
      categories: [],
      ownerTemplatePreview: false,
    });
    expect(model.sharedStoreProps.openStateSource).toBe("fallback");
    expect(model.profileViewProps.openStateSource).toBe("fallback");
    const html = renderToStaticMarkup(
      createElement(VitrinProfileView, {
        ...model.profileViewProps,
        catalog: createElement("div", null, "Katalog"),
      }),
    );
    expect(html).not.toContain("Şu an kapalı");
    expect(html).not.toContain("Şu an açık");
    expect(html).toContain(HAZIR_KAPAK_URL);
  });
});

describe("hazır kapak ayrıştırma ve canlı görünüm olayı", () => {
  it("kategori yanıtındaki kapakları kırpılmış ve tekilleştirilmiş döndürür", () => {
    const sonuc = kategoriKapaklariniCikar({
      images: {
        cover: [
          { image_url: "  https://cdn.example.com/a.webp  ", title: "  Kapak A  " },
          { image_url: "https://cdn.example.com/a.webp", title: "Tekrar" },
          { image_url: "   ", title: "Boş" },
          { title: "Adres yok" },
          null,
          "metin",
        ],
      },
    });
    expect(sonuc).toEqual([{ url: "https://cdn.example.com/a.webp", baslik: "Kapak A" }]);
  });

  it("geçersiz yanıtlarda boş liste döndürür", () => {
    for (const yanit of [null, undefined, {}, [], { images: {} }, { images: { cover: "x" } }]) {
      expect(kategoriKapaklariniCikar(yanit)).toEqual([]);
    }
  });

  it("yayınlanan görünüm olayı dinleyiciye ulaşır, abonelik kalkınca ulaşmaz", () => {
    vi.stubGlobal("window", new EventTarget());
    const alinan: unknown[] = [];
    const aboneliktenCik = vitrinGorunumGuncellemesiniDinle((detail) => {
      alinan.push(detail);
    });
    vitrinGorunumGuncellemeYayinla({ productCardSize: "buyuk" });
    expect(alinan).toEqual([{ productCardSize: "buyuk" }]);
    aboneliktenCik();
    vitrinGorunumGuncellemeYayinla({ vitrinTemplate: "3" });
    expect(alinan).toEqual([{ productCardSize: "buyuk" }]);
  });
});

describe("Hemen Seç Kullan paneli iki sahip noktasında da durur", () => {
  it("panel beş şablon, hazır kapak, tüm sektörler ve iki kart boyutunu sunar", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinGorunumSecici, {
        slug: "test-magaza",
        kategori: "Giyim",
        businessType: "Butik",
        vitrinTemplate: "2",
        productCardSize: "buyuk",
        heroImage: "",
      }),
    );
    expect(html).toContain("Vitrin Görünümü — Hemen Seç Kullan");
    for (const etiket of [
      "1. Sol Sahne",
      "2. Merkezi Vitrin",
      "3. Sinematik Tam Kapak",
      "4. Mimari Üst Şerit",
      "5. Geniş Butik",
    ]) {
      expect(html).toContain(etiket);
    }
    for (const kisaEtiket of ["Sol", "Merkez", "Tam", "Şerit", "Butik"]) {
      expect(html).toContain(kisaEtiket);
    }
    expect(html).toContain('viewBox="0 0 52 54"');
    expect(html).toContain('viewBox="0 0 120 76"');
    expect(html).toContain("Kapak Görseli");
    expect(html).toContain("Tüm Sektörler");
    expect(html).toContain("Kendi Fotoğrafımı Yükle");
    expect(html).toContain("Yükle");
    expect(html).toContain("li Küçük Raf");
    expect(html).toContain("Yan yana kompakt");
    expect(html).toContain("Büyük Vitrin Kartı");
    expect(html).toContain("Tam genişlik odak");
    expect(kacKez(html, 'aria-pressed="true"')).toBe(2);
  });

  it("kompakt modda bes sablon tasi grid-cols-5 ile ayni anda gorunur", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinGorunumSecici, {
        slug: "test-magaza",
        kategori: "Giyim",
        businessType: "Butik",
        vitrinTemplate: "1",
        productCardSize: "kucuk",
        heroImage: "",
        compact: true,
      }),
    );
    expect(html).toContain('aria-label="Vitrin Görünümü — Hemen Seç Kullan"');
    expect(html).toContain("1. Sol Sahne");
    expect(html).toContain("2. Merkezi Vitrin");
    expect(html).toContain("3. Sinematik Tam Kapak");
    expect(html).toContain("4. Mimari");
    expect(html).toContain("5. Geni");
    expect(html).toContain('viewBox="0 0 48 34"');
    expect(html).toContain("grid-cols-5");
    expect(html).toContain("Kapak Seç");
    expect(html).toContain("2&#x27;li");
    expect(html).toContain("Büyük");
    expect(html).not.toContain("overflow-x-auto");
  });

  it("secili kapak varken panel tik rozeti basar, gecersiz degerlerde varsayilanlara doner", () => {
    const seciliKapakHtml = renderToStaticMarkup(
      createElement(VitrinGorunumSecici, {
        slug: "test-magaza",
        kategori: "Giyim",
        vitrinTemplate: "99",
        productCardSize: "devasa",
        heroImage: HAZIR_KAPAK_URL,
      }),
    );
    expect(seciliKapakHtml).toContain(HAZIR_KAPAK_URL);
    expect(seciliKapakHtml).toContain("✓");
    expect(seciliKapakHtml).toContain('aria-pressed="true" aria-label="1. Sol Sahne"');
    expect(kacKez(seciliKapakHtml, 'aria-pressed="true"')).toBe(3);

    const bosKapakKompaktHtml = renderToStaticMarkup(
      createElement(VitrinGorunumSecici, {
        slug: "test-magaza",
        kategori: "Giyim",
        vitrinTemplate: "",
        productCardSize: null,
        heroImage: "",
        compact: true,
      }),
    );
    expect(bosKapakKompaktHtml).toContain("Kapak Seç");
    expect(bosKapakKompaktHtml).toContain('aria-pressed="true" aria-label="1. Sol Sahne"');
    expect(kacKez(bosKapakKompaktHtml, 'aria-pressed="true"')).toBe(2);
  });

  it("sahip vitrin modunda panel en üstte durur", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinProfileView, temelProps({ ownerMode: true })),
    );
    expect(html).toContain('data-vitrin-gorunum-secici="true"');
    expect(html).toContain("Vitrin Görünümü — Hemen Seç Kullan");
    const musteriHtml = renderToStaticMarkup(
      createElement(VitrinProfileView, temelProps()),
    );
    expect(musteriHtml).not.toContain("data-vitrin-gorunum-secici");
  });

  it("VitrinimEditor kurulum modunda panel görünür durur", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinimEditor, {
        store: {
          slug: "taslak-vitrin",
          name: "Taslak Vitrin",
          is_published: false,
          products: [],
          product_categories: [],
        },
        initialDraft: {},
        onRefresh: async () => {},
        isCreationMode: true,
      }),
    );
    expect(html).toContain("Vitrin Görünümü — Hemen Seç Kullan");
    expect(html).toContain("Kapak Görseli");
    expect(html).toContain("Büyük Vitrin Kartı");
    expect(html).toMatch(/%\d+ bilgi doluluğu/);
  });

  it("VitrinimEditor yayında modunda panel gizlenmeden durur", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinimEditor, {
        store: {
          slug: "test-vitrin",
          name: "Test Vitrini",
          is_published: true,
          products: [],
          product_categories: [],
        },
        initialDraft: { shelf_image_url: HAZIR_KAPAK_URL },
        onRefresh: async () => {},
      }),
    );
    expect(html).toContain("Vitrin Görünümü — Hemen Seç Kullan");
    expect(html).toContain("1. Sol Sahne");
    expect(html).toContain("5. Geniş Butik");
  });
});

describe("sahip gorunum secici yerlesimi ve konum satiri", () => {
  it("masaustu sahip modunda secici sarmalayicisi sabit nav altinda kalmayan ust bosluga sahiptir", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinProfileView, temelProps({ ownerMode: true, isPreviewMode: false })),
    );
    expect(html).toContain('data-vitrin-gorunum-secici="true"');
    expect(html).toContain("pt-[80px]");
    expect(html).toContain("lg:pt-[144px]");
  });

  it("onizleme modunda mobil ust bosluk nav ve onizleme seridine gore artar", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinProfileView, temelProps({ ownerMode: true, isPreviewMode: true })),
    );
    expect(html).toContain("pt-[108px]");
    expect(html).toContain("lg:pt-[144px]");
  });

  it("adres bosken mahalle ilce ve il tek satirda korunur ve ilce tekrarlanmaz", () => {
    const html = heroHtml(
      renderToStaticMarkup(
        createElement(
          VitrinProfileView,
          temelProps({
            address: null,
            neighborhoodName: "Cumhuriyet",
            districtName: "Çekmeköy",
            provinceName: "İstanbul",
          }),
        ),
      ),
    );
    expect(html).toContain("Cumhuriyet, Çekmeköy, İstanbul");
    expect(kacKez(html, "Çekmeköy")).toBe(1);
  });

  it("adres varken mahalle satiri adrese ezilir", () => {
    const html = heroHtml(
      renderToStaticMarkup(
        createElement(
          VitrinProfileView,
          temelProps({
            address: "Mimar Sinan Cad. No:12",
            neighborhoodName: "Cumhuriyet",
            districtName: "Çekmeköy",
            provinceName: "İstanbul",
          }),
        ),
      ),
    );
    expect(html).toContain("Mimar Sinan Cad. No:12");
    expect(html).not.toContain("Cumhuriyet, Çekmeköy, İstanbul");
  });
});


describe("kategori satiri tekillestirme ve hero rozeti", () => {
  it("kategori businessType icinde geciyorsa tek satir gosterir", () => {
    const html = heroHtml(
      renderToStaticMarkup(
        createElement(
          VitrinProfileView,
          temelProps({ kategori: "Kozmetik", businessType: "Kozmetik ve Ki?isel Bak?m" }),
        ),
      ),
    );
    expect(html).toContain("Kozmetik ve Ki?isel Bak?m");
    expect(html).not.toContain("Kozmetik ? Kozmetik ve Ki?isel Bak?m");
  });

  it("businessType kategori icinde geciyorsa kategori gosterilir", () => {
    const html = heroHtml(
      renderToStaticMarkup(
        createElement(
          VitrinProfileView,
          temelProps({ kategori: "Kozmetik ve Ki?isel Bak?m", businessType: "Kozmetik" }),
        ),
      ),
    );
    expect(html).toContain("Kozmetik ve Ki?isel Bak?m");
    expect(html).not.toContain("Kozmetik ve Ki?isel Bak?m ? Kozmetik");
  });

  it("ilce iceren heroBadge musteri gorunumunde gizlenir, sahip gorunumunde erisilebilir kalir", () => {
    const musteriHtml = heroHtml(
      renderToStaticMarkup(
        createElement(
          VitrinProfileView,
          temelProps({ heroBadge: "ÇEKMEKÖY YEREL TUHAFİYE VİTRİNİ" }),
        ),
      ),
    );
    expect(musteriHtml).not.toContain("ÇEKMEKÖY YEREL TUHAFİYE VİTRİNİ");

    const sahipHtml = heroHtml(
      renderToStaticMarkup(
        createElement(
          VitrinProfileView,
          temelProps({
            heroBadge: "ÇEKMEKÖY YEREL TUHAFİYE VİTRİNİ",
            ownerMode: true,
          }),
        ),
      ),
    );
    expect(sahipHtml).toContain("ÇEKMEKÖY YEREL TUHAFİYE VİTRİNİ");
    expect(sahipHtml).toContain('data-vixrex-editable="heroRozet"');
  });

  it("ozel heroBadge hem musteri hem sahip gorunumunde gosterilir", () => {
    const musteriHtml = heroHtml(
      renderToStaticMarkup(
        createElement(
          VitrinProfileView,
          temelProps({ heroBadge: "25 Yıllık Usta" }),
        ),
      ),
    );
    expect(musteriHtml).toContain("25 Yıllık Usta");

    const sahipHtml = heroHtml(
      renderToStaticMarkup(
        createElement(
          VitrinProfileView,
          temelProps({ heroBadge: "25 Yıllık Usta", ownerMode: true }),
        ),
      ),
    );
    expect(sahipHtml).toContain("25 Yıllık Usta");
    expect(sahipHtml).toContain('data-vixrex-editable="heroRozet"');
  });
});

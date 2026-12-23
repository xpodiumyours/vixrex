import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(async () => ({ data: null, error: null })),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: m.from,
    rpc: m.rpc,
  },
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => unknown) => loader,
  revalidateTag: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => undefined })),
}));

vi.mock("next/navigation", () => ({
  notFound: m.notFound,
  permanentRedirect: vi.fn(),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: (props: { href: string; children?: unknown; className?: string }) =>
    createElement(
      "a",
      { href: props.href, className: props.className },
      props.children as never
    ),
}));

vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string; className?: string }) =>
    createElement("img", {
      src: props.src,
      alt: props.alt,
      className: props.className,
    }),
}));

vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: vi.fn(() => null),
}));

vi.mock("@/lib/guestDeviceSession", () => ({
  renewOwnerSessionFromGuestDevice: vi.fn(async () => null),
}));

vi.mock("@/lib/assistantConversationServer", () => ({
  loadAssistantMessagesForStore: vi.fn(async () => ({
    conversationId: null,
    messages: [],
  })),
  loadOwnerFlowStateForStore: vi.fn(async () => null),
}));

vi.mock("@/app/v/[slug]/ProductCatalog", () => ({
  default: () => createElement("div", null, "Katalog"),
}));

vi.mock("@/app/v/[slug]/OwnerWorkspaceShell", () => ({
  default: () => null,
}));

import { qrSvgDataUriUret } from "@/lib/qrCode";
import VitrinProfileView, {
  type VitrinProfileViewProps,
} from "@/app/v/[slug]/VitrinProfileView";
import StorePage from "@/app/v/[slug]/page";
import ArticleDetailPage, {
  generateMetadata as generateArticleMetadata,
} from "@/app/v/[slug]/yazilar/[articleSlug]/page";
import BlogYaziPage from "@/app/(site)/blog/[slug]/page";
import * as blogYazilari from "@/data/blogYazilari";
import { buildVitrinRenderModel } from "@/lib/vitrinStorefrontBundle";

function jsonLdScriptleriniCoz(html: string): Array<Record<string, unknown>> {
  const matches = html.matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g
  );
  const sonuc: Array<Record<string, unknown>> = [];
  for (const match of matches) {
    sonuc.push(JSON.parse(match[1]) as Record<string, unknown>);
  }
  return sonuc;
}

function createVitrinProps(
  overrides: Partial<VitrinProfileViewProps> = {}
): VitrinProfileViewProps {
  return {
    storeName: "Test Mağazası",
    storeSlug: "test-magazasi",
    kategori: "Giyim",
    businessType: null,
    status: "Açık",
    logoUrl: null,
    heroImage: "",
    description: "Test açıklaması",
    corporateBio: null,
    address: null,
    workingHoursToday: null,
    workingHoursWeek: [],
    googleBusinessLink: null,
    publicUrl: "https://vixrex.com/v/test-magazasi",
    whatsappUrl: null,
    instagramUrl: null,
    mapsUrl: null,
    mapsEmbedUrl: null,
    isBookingEnabled: false,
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
    catalog: createElement("div", null, "Katalog"),
    ...overrides,
  };
}

function createSupabaseQuery(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    limit: () => Promise.resolve(result),
    maybeSingle: () => Promise.resolve(result),
    single: () => Promise.resolve(result),
    then: (
      onFulfilled?: (value: unknown) => unknown,
      onRejected?: (reason: unknown) => unknown
    ) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return chain;
}

describe("qrSvgDataUriUret", () => {
  it("geçerli https adresi için SVG data URI üretir", async () => {
    const uri = await qrSvgDataUriUret("https://vixrex.com/v/ornek");
    expect(uri).not.toBeNull();
    expect(uri!.startsWith("data:image/svg+xml;utf8,")).toBe(true);
    const decoded = decodeURIComponent(
      uri!.slice("data:image/svg+xml;utf8,".length)
    );
    expect(decoded).toContain("<svg");
    expect(decoded).toContain("</svg>");
  });

  it("tehlikeli veya geçersiz adreslerde null döndürür", async () => {
    expect(await qrSvgDataUriUret("javascript:alert(1)")).toBeNull();
    expect(await qrSvgDataUriUret("data:text/html,test")).toBeNull();
    expect(await qrSvgDataUriUret("ftp://vixrex.com/dosya")).toBeNull();
    expect(await qrSvgDataUriUret("file:///etc/passwd")).toBeNull();
    expect(await qrSvgDataUriUret("")).toBeNull();
    expect(await qrSvgDataUriUret("   ")).toBeNull();
    expect(await qrSvgDataUriUret("not-a-valid-url")).toBeNull();
  });
});

describe("VitrinProfileView yerel QR gösterimi", () => {
  it("qrCodeSrc verildiğinde yerel SVG data URI çizer ve qrserver kullanmaz", async () => {
    const qrCodeSrc = await qrSvgDataUriUret("https://vixrex.com/v/test-magazasi");
    const html = renderToStaticMarkup(
      createElement(VitrinProfileView, createVitrinProps({ qrCodeSrc }))
    );

    expect(html).toContain('alt="Test Mağazası vitrin QR kodu"');
    expect(html).toContain("data:image/svg+xml;utf8,");
    expect(html).not.toContain("api.qrserver.com");
  });

  it("qrCodeSrc null veya boşsa kırık QR görseli çizmez", () => {
    for (const bosQr of [null, "", "   "]) {
      const html = renderToStaticMarkup(
        createElement(VitrinProfileView, createVitrinProps({ qrCodeSrc: bosQr }))
      );
      expect(html).not.toContain("vitrin QR kodu");
      expect(html).not.toContain("api.qrserver.com");
    }
  });
});

describe("Vitrin JSON-LD ve yerel QR sunucu akışı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("boş logo, image ve description alanlarını JSON-LD içine basmaz", async () => {
    const storeRow = {
      id: "11111111-1111-1111-1111-111111111111",
      slug: "bos-alanli-vitrin",
      name: "Boş Alanlı Vitrin",
      business_type: null,
      description: "   ",
      corporate_bio: null,
      whatsapp: null,
      phone: null,
      email: null,
      hero_badge: null,
      instagram: null,
      website: null,
      address: null,
      status: "open",
      marketplace_links: null,
      gallery_items: null,
      faq_items: null,
      about_kicker: null,
      about_title: null,
      about_image_url: null,
      about_image_caption: null,
      about_values: null,
      gallery_section_kicker: null,
      gallery_section_title: null,
      show_storefront_rating: false,
      show_directions_link: false,
      references_link: null,
      shelf_image_url: null,
      logo_url: "",
      working_hours: null,
      is_published: true,
      is_demo: false,
      kategori: "Giyim",
      latitude: null,
      longitude: null,
      google_business_link: null,
      business_verified_at: null,
      product_storage_version: 2,
      theme_preset: null,
      rating_score: null,
      review_count: null,
      featured_banner_label: null,
      featured_banner_title: null,
      featured_banner_description: null,
      featured_banner_image_url: null,
      featured_banner_price_text: null,
      hero_location_text: null,
      map_label: null,
      province_name: null,
      district_name: null,
      neighborhood_name: null,
      category_section_title: null,
      product_section_title: null,
      gallery_action_label: null,
      gallery_action_href: null,
      blog_section_kicker: null,
      blog_section_title: null,
      faq_section_kicker: null,
      faq_section_title: null,
      faq_section_description: null,
      section_visibility: null,
    };

    m.from.mockImplementation((table: string) => {
      if (table === "stores") {
        return createSupabaseQuery({ data: storeRow, error: null });
      }
      if (table === "booking_settings") {
        return createSupabaseQuery({ data: null, error: null });
      }
      return createSupabaseQuery({ data: [], error: null });
    });

    const element = await StorePage({
      params: Promise.resolve({ slug: "bos-alanli-vitrin" }),
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("data:image/svg+xml;utf8,");
    expect(html).not.toContain("api.qrserver.com");

    const schemas = jsonLdScriptleriniCoz(html);
    const graph = (schemas[0].valueOf() as { "@graph": Array<Record<string, unknown>> })["@graph"];
    const storeSchema = graph.find((item) => String(item["@id"]).endsWith("#store"));
    const webPageSchema = graph.find((item) => item["@type"] === "WebPage");

    expect(storeSchema).toBeDefined();
    expect(storeSchema).not.toHaveProperty("logo");
    expect(storeSchema).not.toHaveProperty("image");
    expect(storeSchema).not.toHaveProperty("description");

    expect(webPageSchema).toBeDefined();
    expect(webPageSchema).not.toHaveProperty("description");
  });

  it("dolu logo_url ve description alanlarını kırparak JSON-LD içinde korur", async () => {
    const storeRow = {
      id: "22222222-2222-2222-2222-222222222222",
      slug: "dolu-alanli-vitrin",
      name: "Dolu Alanlı Vitrin",
      business_type: null,
      description: "  Kaliteli ürün vitrini  ",
      corporate_bio: null,
      whatsapp: null,
      phone: null,
      email: null,
      hero_badge: null,
      instagram: null,
      website: null,
      address: null,
      status: "open",
      marketplace_links: null,
      gallery_items: null,
      faq_items: null,
      about_kicker: null,
      about_title: null,
      about_image_url: null,
      about_image_caption: null,
      about_values: null,
      gallery_section_kicker: null,
      gallery_section_title: null,
      show_storefront_rating: false,
      show_directions_link: false,
      references_link: null,
      shelf_image_url: "  https://cdn.vixrex.com/raf.webp  ",
      logo_url: "  https://cdn.vixrex.com/logo.png  ",
      working_hours: null,
      is_published: true,
      is_demo: false,
      kategori: "Giyim",
      latitude: null,
      longitude: null,
      google_business_link: null,
      business_verified_at: null,
      product_storage_version: 2,
      theme_preset: null,
      rating_score: null,
      review_count: null,
      featured_banner_label: null,
      featured_banner_title: null,
      featured_banner_description: null,
      featured_banner_image_url: null,
      featured_banner_price_text: null,
      hero_location_text: null,
      map_label: null,
      province_name: null,
      district_name: null,
      neighborhood_name: null,
      category_section_title: null,
      product_section_title: null,
      gallery_action_label: null,
      gallery_action_href: null,
      blog_section_kicker: null,
      blog_section_title: null,
      faq_section_kicker: null,
      faq_section_title: null,
      faq_section_description: null,
      section_visibility: null,
    };

    m.from.mockImplementation((table: string) => {
      if (table === "stores") {
        return createSupabaseQuery({ data: storeRow, error: null });
      }
      if (table === "booking_settings") {
        return createSupabaseQuery({ data: null, error: null });
      }
      return createSupabaseQuery({ data: [], error: null });
    });

    const element = await StorePage({
      params: Promise.resolve({ slug: "dolu-alanli-vitrin" }),
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(element);

    const schemas = jsonLdScriptleriniCoz(html);
    const graph = (schemas[0].valueOf() as { "@graph": Array<Record<string, unknown>> })["@graph"];
    const storeSchema = graph.find((item) => String(item["@id"]).endsWith("#store"));
    const webPageSchema = graph.find((item) => item["@type"] === "WebPage");

    expect(storeSchema?.logo).toBe("https://cdn.vixrex.com/logo.png");
    expect(storeSchema?.image).toBe("https://cdn.vixrex.com/raf.webp");
    expect(storeSchema?.description).toBe("Kaliteli ürün vitrini");
    expect(webPageSchema?.description).toBe("Kaliteli ürün vitrini");
  });
});

describe("Esnaf yazısı JSON-LD, iç link ve tipografi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("boş kapak/logo değerlerini atlar, tipografiyi uygular ve iç linkteki nofollow'u temizler", async () => {
    const articleRow = {
      slug: "kaliteli-ic-giyim-secimi",
      title: "Kaliteli İç Giyim Seçimi",
      summary: null,
      content:
        '<h2>Doğru Kumaş</h2><p>Vitrinimizdeki <a href="/v/aksakal-ic-giyim/urun/pamuklu" rel="nofollow">pamuklu ürün</a> veya <a href="https://example.com">dış kaynak</a> bağlantısına bakın.</p>',
      cover_image_url: null,
      article_type: "Rehber",
      target_city: "İstanbul",
      target_topic: "İç Giyim",
      published_at: "2026-10-01T10:00:00.000Z",
      created_at: "2026-10-01T09:00:00.000Z",
      updated_at: null,
      store: {
        name: "Aksakal İç Giyim",
        logo_url: "",
        slug: "aksakal-ic-giyim",
        is_demo: false,
      },
    };

    m.from.mockImplementation(() =>
      createSupabaseQuery({ data: articleRow, error: null })
    );

    const metadata = await generateArticleMetadata({
      params: Promise.resolve({
        slug: "aksakal-ic-giyim",
        articleSlug: "kaliteli-ic-giyim-secimi",
      }),
    });
    expect(metadata.description).not.toContain("<h2>");
    expect(metadata.description).not.toContain("<a ");
    expect(metadata.description).toContain("Doğru Kumaş");

    const element = await ArticleDetailPage({
      params: Promise.resolve({
        slug: "aksakal-ic-giyim",
        articleSlug: "kaliteli-ic-giyim-secimi",
      }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).not.toContain("whitespace-pre-wrap");
    expect(html).toContain("[&amp;_h2]:mt-8");
    expect(html).not.toContain('<p class="mb-4 leading-relaxed"><h2>');
    expect(html).toContain('href="/v/aksakal-ic-giyim/urun/pamuklu"');
    expect(html).not.toContain(
      '<a href="/v/aksakal-ic-giyim/urun/pamuklu" rel="nofollow"'
    );
    expect(html).toContain(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow ugc"'
    );

    const schemas = jsonLdScriptleriniCoz(html);
    const blogPosting = schemas.find((s) => s["@type"] === "BlogPosting");
    expect(blogPosting).toBeDefined();
    expect(blogPosting).not.toHaveProperty("image");
    expect(blogPosting?.dateModified).toBe("2026-10-01T10:00:00.000Z");
    expect(blogPosting?.inLanguage).toBe("tr-TR");
    expect(blogPosting?.spatialCoverage).toEqual({
      "@type": "Place",
      name: "İstanbul",
    });
    expect(blogPosting?.about).toEqual({
      "@type": "Thing",
      name: "İç Giyim",
    });

    const author = blogPosting?.author as Record<string, unknown>;
    expect(author).toBeDefined();
    expect(author.url).toBe("https://vixrex.com/v/aksakal-ic-giyim");
    expect(author).not.toHaveProperty("logo");
  });
});

describe("Site blog publisher logo", () => {
  it("BlogPosting JSON-LD içinde /icon-512.png kullanır", async () => {
    const ornekYazi: blogYazilari.YayindakiBlogYazisi = {
      slug: "ornek-rehber",
      baslik: "Örnek Rehber Başlığı",
      ozet: "Örnek özet metni burada yer alır.",
      govde: "Birinci paragraf.\n\n## Alt Başlık\n\nİkinci paragraf.",
      cozduguSoru: "Örnek soru nedir?",
      kategori: "Dijital Vitrin",
      icerikTuru: "rehber",
      sektorler: ["genel"],
      yazar: { ad: "Vixrex Editör", tur: "kurum" },
      inceleyen: null,
      kaynaklar: [],
      sikSorulanSorular: [],
      urunDogrulamaOrtami: null,
      kapak: null,
      kapakAlt: null,
      gorselKaynagi: null,
      gorselKullanimHakki: null,
      yayinTarihi: "2026-10-01",
      guncellemeTarihi: null,
      sonKontrolTarihi: "2026-10-01",
      guncellemeNotlari: [],
      durum: "yayinda",
      kontrolSinifi: "vixrex_urun",
      ilgiliYazilar: [],
      asistanKullaniminaUygun: true,
      yayinda: true,
    };

    const bulSpy = vi
      .spyOn(blogYazilari, "yaziyiBul")
      .mockReturnValue(ornekYazi);
    const ilgiliSpy = vi
      .spyOn(blogYazilari, "ilgiliYazilariBul")
      .mockReturnValue([]);

    try {
      const element = await BlogYaziPage({
        params: Promise.resolve({ slug: ornekYazi.slug }),
      });
      const html = renderToStaticMarkup(element);
      const schemas = jsonLdScriptleriniCoz(html);
      const blogPosting = schemas.find((s) => s["@type"] === "BlogPosting") as
        | { publisher?: { logo?: { url?: string } } }
        | undefined;

      expect(blogPosting?.publisher?.logo?.url).toBe(
        "https://vixrex.com/icon-512.png"
      );
      expect(blogPosting?.publisher?.logo?.url).not.toContain("favicon.png");
    } finally {
      bulSpy.mockRestore();
      ilgiliSpy.mockRestore();
    }
  });
});

describe("Yön tarif linki ve kök Instagram URL'i", () => {
  it("show_directions_link false olsa bile adres/koordinat varsa mapsUrl dolu kalır", async () => {
    const model = await buildVitrinRenderModel({
      store: {
        id: "store-1",
        slug: "eski-magaza",
        name: "Eski Mağaza",
        business_type: null,
        description: null,
        corporate_bio: null,
        whatsapp: null,
        phone: null,
        email: null,
        hero_badge: null,
        instagram: null,
        website: null,
        address: "Atatürk Cad. No:1 Kadıköy",
        status: "open",
        marketplace_links: null,
        gallery_items: null,
        faq_items: null,
        about_kicker: null,
        about_title: null,
        about_image_url: null,
        about_image_caption: null,
        about_values: null,
        gallery_section_kicker: null,
        gallery_section_title: null,
        show_storefront_rating: false,
        show_directions_link: false,
        references_link: null,
        shelf_image_url: null,
        logo_url: null,
        working_hours: null,
        is_published: true,
        is_demo: false,
        kategori: "Giyim",
        latitude: 41.0,
        longitude: 29.0,
        google_business_link: null,
        business_verified_at: null,
        product_storage_version: 2,
        theme_preset: null,
        rating_score: null,
        review_count: null,
        featured_banner_label: null,
        featured_banner_title: null,
        featured_banner_description: null,
        featured_banner_image_url: null,
        featured_banner_price_text: null,
        hero_location_text: null,
        map_label: null,
        province_name: null,
        district_name: null,
        neighborhood_name: null,
        category_section_title: null,
        product_section_title: null,
        gallery_action_label: null,
        gallery_action_href: null,
        blog_section_kicker: null,
        blog_section_title: null,
        faq_section_kicker: null,
        faq_section_title: null,
        faq_section_description: null,
        section_visibility: null,
      } as never,
      bookingSettings: null,
      articles: [],
      visibleProducts: [],
      categories: [],
      ownerTemplatePreview: false,
    });
    expect(model.sharedStoreProps.mapsUrl).toBeTruthy();
    expect(String(model.sharedStoreProps.mapsUrl)).toContain("google.com/maps");
  });

  it("kök Instagram URL'si @ üretmez", () => {
    for (const instagramUrl of ["https://instagram.com/", "https://instagram.com", "https://www.instagram.com/"]) {
      const html = renderToStaticMarkup(
        createElement(VitrinProfileView, createVitrinProps({ instagramUrl }))
      );
      expect(html).not.toContain(">@<");
      expect(html).not.toContain(">@</");
    }
  });
});

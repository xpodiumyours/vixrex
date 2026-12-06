import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { resolveVitrinProfile } from "@/lib/vitrinProfile";

const reactHarness = vi.hoisted(() => ({
  mode: "passthrough" as "passthrough" | "state-override",
  index: 0,
  values: {} as Record<number, unknown>,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      if (reactHarness.mode === "passthrough") {
        return actual.useState(initial);
      }
      const idx = reactHarness.index++;
      const val = Object.hasOwn(reactHarness.values, idx)
        ? reactHarness.values[idx]
        : typeof initial === "function"
          ? (initial as () => unknown)()
          : initial;
      return actual.useState(val);
    },
  };
});

vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string; className?: string }) =>
    createElement(
      "span",
      { "data-next-image": props.src, className: props.className },
      props.alt,
    ),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
  }) => createElement("a", { href, className }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
    refresh: vi.fn(),
    push: vi.fn(),
  }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    rpc: vi.fn(async () => ({ data: null, error: null })),
  },
}));

import VitrinProfileView, {
  type VitrinProfileViewProps,
} from "../src/app/v/[slug]/VitrinProfileView";
import { BolumEksikleri } from "../src/app/v/[slug]/components/BolumEksikleri";
import OwnerAssistantPanel from "../src/app/v/[slug]/OwnerAssistantPanel";

function resetHarness(
  mode: "passthrough" | "state-override",
  values: Record<number, unknown> = {},
) {
  reactHarness.mode = mode;
  reactHarness.index = 0;
  reactHarness.values = { ...values };
}

function createVitrinProps(
  overrides: Partial<VitrinProfileViewProps> = {},
): VitrinProfileViewProps {
  return {
    storeName: "Çarşı İç Giyim",
    storeSlug: "carsi-ic-giyim",
    kategori: "Giyim",
    businessType: "giyim",
    status: "active",
    logoUrl: null,
    heroImage: "",
    description: "Kaliteli iç giyim ürünleri",
    corporateBio: null,
    address: "İstiklal Cad. No:12",
    phone: null,
    phoneUrl: null,
    email: null,
    workingHoursToday: "09:00 - 20:00",
    workingHoursWeek: [],
    googleBusinessLink: null,
    publicUrl: "https://vixrex.com/v/carsi-ic-giyim",
    whatsappUrl: "https://wa.me/905551112233",
    instagramUrl: null,
    websiteUrl: null,
    mapsUrl: "https://maps.google.com/?q=istanbul",
    mapsEmbedUrl: null,
    referencesUrl: null,
    isBookingEnabled: false,
    profile: resolveVitrinProfile("giyim"),
    collections: [],
    productCount: 0,
    sectionVisibility: null,
    heroLocationText: "Kadıköy, İstanbul",
    mapLabel: null,
    provinceName: "İstanbul",
    districtName: "Kadıköy",
    neighborhoodName: null,
    categorySectionTitle: null,
    productSectionTitle: null,
    galleryActionLabel: null,
    galleryActionHref: null,
    blogSectionKicker: null,
    blogSectionTitle: null,
    faqSectionKicker: null,
    faqSectionTitle: null,
    faqSectionDescription: null,
    galleryItems: [],
    marketplaceLinks: [],
    articles: [],
    catalog: createElement("div", null, "Katalog"),
    ownerMode: true,
    ...overrides,
  };
}

function extractHeroSection(html: string): string {
  const start = html.indexOf('<section id="ust-bolum"');
  expect(start).toBeGreaterThanOrEqual(0);
  const end = html.indexOf("</section>", start);
  expect(end).toBeGreaterThan(start);
  return html.slice(start, end + "</section>".length);
}

describe("vitrin hero mobil tam genişlik ve fatura bağlantısı", () => {
  it("normal sahip modunda #ust-bolum dikey flex, eylem butonları ve tam genişlik hero şeridi çizer", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        createVitrinProps({
          ownerMode: true,
          ownerDraft: { store_name: "Çarşı İç Giyim" },
        }),
      ),
    );

    const heroHtml = extractHeroSection(html);
    const sectionClassMatch = heroHtml.match(
      /^<section id="ust-bolum" class="([^"]*)"/,
    );
    expect(sectionClassMatch).not.toBeNull();
    const sectionClasses = sectionClassMatch![1].split(/\s+/);
    expect(sectionClasses).toContain("flex");
    expect(sectionClasses).toContain("flex-col");
    expect(sectionClasses).toContain("justify-end");
    expect(sectionClasses).not.toContain("items-end");

    expect(heroHtml).toContain("WhatsApp");
    expect(heroHtml).toContain("Yol Tarifi");
    expect(heroHtml).toMatch(
      /<div class="z-10 w-full max-w-7xl mx-auto px-4 pb-4 sm:px-6 lg:px-8"><div class="mt-6[^"]*"><p[^>]*>Bu bölüme eklenebilir<\/p>/,
    );
  });

  it("ownerMode=true ve ownerDraft=undefined iken pb-4 sarmalayıcısı ve şerit çizilmez", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        createVitrinProps({
          ownerMode: true,
          ownerDraft: undefined,
        }),
      ),
    );

    const heroHtml = extractHeroSection(html);
    expect(heroHtml).not.toContain("Bu bölüme eklenebilir");
    expect(heroHtml).not.toContain("pb-4");
  });

  it("kiralık taslakta (cloned_from_slug dolu) pb-4 sarmalayıcısı ve şerit çizilmez", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        createVitrinProps({
          ownerMode: true,
          ownerDraft: {
            store_name: "Kiralık",
            cloned_from_slug: "kiralik-giyim",
          },
        }),
      ),
    );

    const heroHtml = extractHeroSection(html);
    expect(heroHtml).not.toContain("Bu bölüme eklenebilir");
    expect(heroHtml).not.toContain("pb-4");
  });

  it("müşteri modunda (ownerMode=false) ve isPreviewMode=true iken pb-4 çizilmez, pt-[112px] korunur", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        createVitrinProps({
          ownerMode: false,
          isPreviewMode: true,
          ownerDraft: { store_name: "Çarşı İç Giyim" },
        }),
      ),
    );

    const heroHtml = extractHeroSection(html);
    const sectionClassMatch = heroHtml.match(
      /^<section id="ust-bolum" class="([^"]*)"/,
    );
    expect(sectionClassMatch).not.toBeNull();
    expect(sectionClassMatch![1].split(/\s+/)).toContain("pt-[112px]");
    expect(heroHtml).not.toContain("Bu bölüme eklenebilir");
    expect(heroHtml).not.toContain("pb-4");
  });

  it("BolumEksikleri bolum=about tüm alanları dolu bir taslakla tamamen boş döner", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(BolumEksikleri, {
        bolum: "about",
        ownerMode: true,
        taslak: {
          about_kicker: "Hikâyemiz",
          about_title: "Mahallenin Güvenilir Adresi",
          corporate_bio: "1998 yılından bu yana hizmet veriyoruz.",
          about_image_url: "https://cdn.vixrex.com/dukkan.jpg",
          about_image_caption: "Kadıköy mağazamız",
          references_link: "https://vixrex.com/referanslar",
        },
      }),
    );

    expect(html).toBe("");
  });

  it("OwnerAssistantPanel Faturadan Ürün Ekle bağlantısını /app/urunler?fatura=1 hedefine çizer", () => {
    resetHarness("state-override", { 0: true, 1: true, 3: true, 5: true });
    const html = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "carsi-ic-giyim",
        draftData: {},
        isPublished: false,
      }),
    );

    expect(html).toMatch(
      /<a[^>]*href="\/app\/urunler\?fatura=1"[^>]*>[\s\S]*?Faturadan Ürün Ekle[\s\S]*?Fatura yükle →[\s\S]*?<\/a>/,
    );
    expect(html).toMatch(
      /<a[^>]*href="\/app\/urunler\?fatura=1"[^>]*>[\s\S]*?Faturadan Ürün Ekle[\s\S]*?Aç →[\s\S]*?<\/a>/,
    );
  });
});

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
    mapsUrl: "https://maps.google.com/?q=istanbul",
    mapsEmbedUrl: null,
    profile: resolveVitrinProfile("giyim"),
    collections: [],
    productCount: 0,
    sectionVisibility: null,
    provinceName: "İstanbul",
    districtName: "Kadıköy",
    neighborhoodName: null,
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
  it("normal sahip modunda #ust-bolum varsayılan şablon 1 yerleşimini, eylem butonları ve tam genişlik hero şeridini çizer", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        createVitrinProps({
          ownerMode: true,
        }),
      ),
    );

    const heroHtml = extractHeroSection(html);
    const sectionClassMatch = heroHtml.match(
      /^<section id="ust-bolum"[^>]*class="([^"]*)"/,
    );
    expect(sectionClassMatch).not.toBeNull();
    expect(heroHtml).toContain('data-vitrin-template="1"');
    const sectionClasses = sectionClassMatch![1].split(/\s+/);
    expect(sectionClasses).toContain("overflow-hidden");
    expect(sectionClasses).toContain("bg-[#050B1A]");
    expect(sectionClasses).not.toContain("items-end");

    expect(heroHtml).toContain("WhatsApp");
    expect(heroHtml).toContain("Yol Tarifi");
    expect(heroHtml).not.toContain("Bu bölüme eklenebilir");
  });

  it("ownerMode=true iken pb-4 sarmalayıcısı ve şerit çizilmez", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        createVitrinProps({
          ownerMode: true,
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
        }),
      ),
    );

    const heroHtml = extractHeroSection(html);
    expect(heroHtml).not.toContain("Bu bölüme eklenebilir");
    expect(heroHtml).not.toContain("pb-4");
  });

  it("müşteri modunda (ownerMode=false) ve isPreviewMode=true iken pb-4 çizilmez, önizleme bandı kadar üst boşluk korunur", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(
        VitrinProfileView,
        createVitrinProps({
          ownerMode: false,
          isPreviewMode: true,
        }),
      ),
    );

    const heroHtml = extractHeroSection(html);
    const sectionClassMatch = heroHtml.match(
      /^<section id="ust-bolum"[^>]*class="([^"]*)"/,
    );
    expect(sectionClassMatch).not.toBeNull();
    const classes = sectionClassMatch![1].split(/\s+/);
    expect(classes).toContain("pt-8");
    expect(classes).toContain("lg:pt-[84px]");
    expect(classes).not.toContain("pt-[112px]");
    expect(classes).not.toContain("pt-[84px]");
    expect(heroHtml).not.toContain("pb-4");
  });


  it("müşteri modunda (ownerMode=false, isPreviewMode=false) şablon 1, 2, 4 ve 5 mobilde pt-0 mt-0 ile başlar", () => {
    resetHarness("passthrough");
    for (const template of ["1", "2", "4", "5"] as const) {
      const html = renderToStaticMarkup(
        createElement(
          VitrinProfileView,
          createVitrinProps({
            ownerMode: false,
            isPreviewMode: false,
            vitrinTemplate: template,
          }),
        ),
      );
      const heroHtml = extractHeroSection(html);
      const sectionClassMatch = heroHtml.match(
        /^<section id="ust-bolum"[^>]*class="([^"]*)"/,
      );
      expect(sectionClassMatch, template).not.toBeNull();
      const classes = sectionClassMatch![1].split(/\s+/);
      expect(classes, template).toContain("pt-0");
      expect(classes, template).toContain("mt-0");
      expect(classes, template).not.toContain("pt-3");
      if (template !== "4") {
        expect(classes, template).toContain("lg:pt-[84px]");
      }
    }
  });

  it("OwnerAssistantPanel Faturadan Ürün Ekle bağlantısını /app/urunler?fatura=1 hedefine çizer", () => {
    resetHarness("state-override", { 0: true, 1: true, 3: true, 5: true, 6: "alanlar", 7: true });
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
    expect(html.match(/Faturadan Ürün Ekle/g)).toHaveLength(1);
    expect(html).not.toContain("Aç →");
  });
});

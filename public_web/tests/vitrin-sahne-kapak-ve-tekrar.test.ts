import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string; className?: string }) =>
    createElement("span", { "data-next-image": props.src, className: props.className }, props.alt),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: unknown; className?: string }) =>
    createElement("a", { href, className }, children as never),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    rpc: vi.fn(async () => ({ data: null, error: null })),
  },
}));

import VitrinProfileView, { type VitrinProfileViewProps } from "../src/app/v/[slug]/VitrinProfileView";
import { resolveOpenState } from "@/lib/workingHours";

function baseProps(overrides: Partial<VitrinProfileViewProps> = {}): VitrinProfileViewProps {
  return {
    storeName: "Aymira tuhafiye",
    storeSlug: "aymira-tuhafiye",
    kategori: "Tuhafiye",
    businessType: "Tuhafiye ve Orgu Malzemeleri",
    status: "Açık",
    isClosed: false,
    openStateSource: "fallback",
    logoUrl: null,
    heroImage: "",
    heroBadge: "Çekmeköy Tuhafiyesi",
    description: "Çekmeköy Çatalmeşe Mahallesindeki Aymira tuhafiye mağazasında Alize iplikleri ve örgü malzemelerini bulabilirsiniz.",
    corporateBio: null,
    address: "Çatalmeşe Mah. 1. Cadde No:2",
    phone: null,
    phoneUrl: null,
    email: null,
    workingHoursToday: null,
    workingHoursWeek: [],
    googleBusinessLink: null,
    publicUrl: "https://vixrex.com/v/aymira-tuhafiye",
    whatsappUrl: "https://wa.me/905551112233",
    instagramUrl: null,
    mapsUrl: "https://maps.google.com/?q=cekmekoy",
    mapsEmbedUrl: null,
    profile: {
      id: "giyim",
      label: "Giyim",
      family: "product",
      sectionTitle: "Urunler",
      ctaLabel: "Urun Sor",
      primaryActions: [],
    },
    collections: [],
    productCount: 2,
    sectionVisibility: null,
    provinceName: "İstanbul",
    districtName: "Çekmeköy",
    neighborhoodName: "Çatalmeşe",
    galleryItems: [],
    marketplaceLinks: [],
    articles: [],
    catalog: createElement("div", null, "Katalog"),
    ownerMode: false,
    ...overrides,
  };
}

function hero(html: string) {
  const start = html.indexOf('<section id="ust-bolum"');
  const end = html.indexOf("</section>", start);
  return html.slice(start, end + "</section>".length);
}

describe("vitrin sahne ve tekrar temizligi", () => {
  it("draft ve saatsiz magazada su an kapali rozeti cikmaz", () => {
    const state = resolveOpenState(null, "draft");
    expect(state.isOpen).toBe(true);
    expect(state.source).toBe("fallback");

    const html = renderToStaticMarkup(createElement(VitrinProfileView, baseProps({
      status: "Açık",
      isClosed: false,
      openStateSource: "fallback",
      workingHoursToday: null,
      workingHoursWeek: [],
    })));
    const h = hero(html);
    expect(h).not.toContain("Şu an kapalı");
  });

  it("manuel kapali seciminde rozet gorunur", () => {
    const html = renderToStaticMarkup(createElement(VitrinProfileView, baseProps({
      status: "Kapalı",
      isClosed: true,
      openStateSource: "manual",
      workingHoursToday: null,
      workingHoursWeek: [],
    })));
    expect(hero(html)).toContain("Şu an kapalı");
  });

  it("gercek calisma saati varken rozet gorunur", () => {
    const html = renderToStaticMarkup(createElement(VitrinProfileView, baseProps({
      status: "Açık · 20:00 kadar",
      isClosed: false,
      openStateSource: "hours",
      workingHoursToday: "Bugün 09:00-20:00",
      workingHoursWeek: [{ day: "Pazartesi", hours: "09:00 - 20:00", isToday: true }],
    })));
    expect(hero(html)).toContain("Şu an açık");
  });

  it("cekmekoy ilk bakista yalnizca bir kez yazar ve kisa tanitim temizlenir", () => {
    const html = renderToStaticMarkup(createElement(VitrinProfileView, baseProps()));
    const h = hero(html);
    const count = (h.match(/Çekmeköy/g) || []).length;
    expect(count).toBe(1);
    expect(h).toContain("Aymira Tuhafiye");
    expect(h).not.toContain("AYMIRA TUHAFIYE");
    expect(h).toContain("Alize iplikleri");
    expect(h).not.toContain("Çatalmeşe Mahallesindeki Aymira tuhafiye mağazasında");
  });

  it("gercek kapak sahnesi cizer ve kapak yokken owner duzenlemesi kalir", () => {
    const html = renderToStaticMarkup(createElement(VitrinProfileView, baseProps({
      heroImage: "https://cdn.vixrex.com/stores/aymira/kapak.jpg",
      ownerMode: true,
      workingHoursToday: "Bugün 09:00-20:00",
      workingHoursWeek: [{ day: "Pazartesi", hours: "09:00 - 20:00", isToday: true }],
    })));
    const h = hero(html);
    expect(h).toContain("vitrin-kapak-gir");
    expect(h).toContain("aspect-[16/10]");
    expect(h).toContain("aspect-[4/3]");
    expect(h).toContain("data-vixrex-editable=\"kapakGorseli\"");

    const noCover = renderToStaticMarkup(createElement(VitrinProfileView, baseProps({
      heroImage: "",
      ownerMode: true,
    })));
    expect(hero(noCover)).toContain("data-vixrex-editable=\"kapakGorseli\"");
  });

  it("category-templates stok gorseli hero alanina girmez", () => {
    const html = renderToStaticMarkup(createElement(VitrinProfileView, baseProps({
      heroImage: "",
      status: "Açık",
      isClosed: false,
      openStateSource: "fallback",
    })));
    const h = hero(html);
    expect(h).not.toContain("vitrin-kapak-gir");
    expect(h).not.toContain("category-templates");
  });
});

import { createElement } from "react";
import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GUEST_DEVICE_COOKIE,
  OWNER_SESSION_COOKIE,
  signGuestDeviceBinding,
  signOwnerSession,
} from "@/lib/ownerSession";
import proxy, { config as proxyConfig } from "@/proxy";

const mocks = vi.hoisted(() => ({
  cookiesFn: vi.fn(),
  notFoundFn: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  ownerShellSpy: vi.fn(),
  storeExists: true,
  storeRow: {
    id: "22222222-2222-4222-8222-222222222222",
    slug: "aksakal-ic-giyim",
    name: "Aksakal İç Giyim",
    business_type: "İç Giyim",
    description: "Kaliteli iç giyim ürünleri",
    corporate_bio: null,
    whatsapp: "905551112233",
    phone: null,
    email: null,
    hero_badge: null,
    instagram: null,
    website: null,
    address: "İstanbul",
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
    show_directions_link: true,
    references_link: null,
    shelf_image_url: null,
    logo_url: null,
    working_hours: null,
    is_published: true,
    is_demo: false,
    kategori: "Giyim",
    latitude: null,
    longitude: null,
    google_business_link: null,
    business_verified_at: null,
    product_storage_version: 1,
    featured_banner_label: null,
    featured_banner_title: null,
    featured_banner_description: null,
    featured_banner_image_url: null,
    featured_banner_price_text: null,
    hero_location_text: null,
    map_label: null,
    province_name: "İstanbul",
    district_name: "Fatih",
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
  },
}));

vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
}));
vi.mock("next/headers", () => ({
  cookies: mocks.cookiesFn,
}));
vi.mock("next/navigation", () => ({
  notFound: mocks.notFoundFn,
  permanentRedirect: vi.fn(),
}));
vi.mock("@/app/v/[slug]/ProductCatalog", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("div", { "data-testid": "catalog", "data-owner": String(props.isOwnerMode) }),
}));
vi.mock("@/app/v/[slug]/VitrinProfileView", () => ({
  default: (props: { storeName: string; ownerMode?: boolean; catalog?: unknown }) =>
    createElement(
      "section",
      { "data-testid": "vitrin", "data-owner-mode": String(Boolean(props.ownerMode)) },
      props.storeName,
    ),
}));
vi.mock("@/app/v/[slug]/OwnerWorkspaceShell", () => ({
  default: (props: Record<string, unknown>) => {
    mocks.ownerShellSpy(props);
    return createElement("aside", { "data-testid": "owner-shell" });
  },
}));
vi.mock("@/app/v/[slug]/components/VixrexAvatar", () => ({
  VixrexAvatar: () => null,
}));
vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: vi.fn(async () => ({ data: null, error: null })),
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        limit: () => q,
        maybeSingle: async () => ({
          data: table === "stores" && mocks.storeExists ? mocks.storeRow : null,
          error: null,
        }),
        then: (resolve: (v: { data: unknown[]; error: null }) => unknown) =>
          Promise.resolve({ data: [], error: null }).then(resolve),
      };
      return q;
    },
  },
}));

import * as PublicVitrinPage from "@/app/v/[slug]/page";
import * as SahipVitrinPage from "@/app/sahip-vitrin/[slug]/page";

const ornekImzaDegeri = "z".repeat(40);
const STORE_ID = "22222222-2222-4222-8222-222222222222";
const SLUG = "aksakal-ic-giyim";
const ornekOturumDegeri = "a".repeat(64);
const ornekDuzenlemeDegeri = "b".repeat(64);

type MatcherKurali = {
  source: string;
  has?: Array<{ type: "cookie" | "query" | "header"; key: string; value?: string }>;
};

function matcherEslesirMi(kurallar: readonly MatcherKurali[], request: NextRequest): boolean {
  const pathname = request.nextUrl.pathname;
  return kurallar.some((kural) => {
    const kaynakRegex =
      kural.source === "/v/:slug"
        ? /^\/v\/[^/]+$/
        : kural.source === "/v/:path*"
          ? /^\/v\/.+$/
          : null;
    if (!kaynakRegex || !kaynakRegex.test(pathname)) return false;
    for (const kosul of kural.has ?? []) {
      if (kosul.type === "cookie") {
        const val = request.cookies.get(kosul.key)?.value;
        if (!val || (kosul.value !== undefined && val !== kosul.value)) return false;
      } else if (kosul.type === "query") {
        const val = request.nextUrl.searchParams.get(kosul.key);
        if (val === null || (kosul.value !== undefined && val !== kosul.value)) return false;
      } else if (kosul.type === "header") {
        const val = request.headers.get(kosul.key);
        if (val === null || (kosul.value !== undefined && val !== kosul.value)) return false;
      }
    }
    return true;
  });
}

describe("Vercel Fluid Active CPU Kalkanı — /v/[slug] Saf ISR + Koşullu Proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("OWNER_SESSION_SECRET", ornekImzaDegeri);
    mocks.storeExists = true;
    mocks.cookiesFn.mockResolvedValue({ get: () => undefined });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("1) config.matcher çerezsiz ve parametresiz müşteri/bot isteklerinde hiç eşleşmez", () => {
    const kurallar = proxyConfig.matcher as MatcherKurali[];
    expect(
      matcherEslesirMi(kurallar, new NextRequest(`https://vixrex.com/v/${SLUG}`)),
    ).toBe(false);
    expect(
      matcherEslesirMi(kurallar, new NextRequest(`https://vixrex.com/v/${SLUG}/urun/u1`)),
    ).toBe(false);

    expect(
      matcherEslesirMi(
        kurallar,
        new NextRequest(`https://vixrex.com/v/${SLUG}`, {
          headers: { cookie: `${OWNER_SESSION_COOKIE}=deger` },
        }),
      ),
    ).toBe(true);
    expect(
      matcherEslesirMi(
        kurallar,
        new NextRequest(`https://vixrex.com/v/${SLUG}`, {
          headers: { cookie: `${GUEST_DEVICE_COOKIE}=deger` },
        }),
      ),
    ).toBe(true);
    expect(
      matcherEslesirMi(kurallar, new NextRequest(`https://vixrex.com/v/${SLUG}?editor=1`)),
    ).toBe(true);
    expect(
      matcherEslesirMi(
        kurallar,
        new NextRequest(`https://vixrex.com/v/${SLUG}/urun/u1`, {
          headers: { "x-owner-mode": "1" },
        }),
      ),
    ).toBe(true);
  });

  it("2) proxy() çerezsiz sahte x-owner-mode veya başka slug çereziyle rewrite yapmaz ve x-owner-mode başlığını siler", () => {
    const sahteBaslikIstek = new NextRequest(`https://vixrex.com/v/${SLUG}`, {
      headers: { "x-owner-mode": "1" },
    });
    const sahteYanit = proxy(sahteBaslikIstek);
    expect(sahteYanit.headers.get("x-middleware-rewrite")).toBeNull();
    expect(sahteYanit.headers.get("cache-control")).toBeNull();
    expect(sahteYanit.headers.get("x-middleware-request-x-owner-mode")).toBeNull();

    const baskaSlugCerez = signOwnerSession(STORE_ID, "baska-vitrin", ornekOturumDegeri);
    const baskaSlugIstek = new NextRequest(`https://vixrex.com/v/${SLUG}`, {
      headers: {
        cookie: `${OWNER_SESSION_COOKIE}=${baskaSlugCerez}`,
        "x-owner-mode": "1",
      },
    });
    const baskaYanit = proxy(baskaSlugIstek);
    expect(baskaYanit.headers.get("x-middleware-rewrite")).toBeNull();
    expect(baskaYanit.headers.get("cache-control")).toBeNull();
    expect(baskaYanit.headers.get("x-middleware-request-x-owner-mode")).toBeNull();

    const altYolCerez = signOwnerSession(STORE_ID, SLUG, ornekOturumDegeri);
    const altYolIstek = new NextRequest(`https://vixrex.com/v/${SLUG}/urun/u1`, {
      headers: { cookie: `${OWNER_SESSION_COOKIE}=${altYolCerez}` },
    });
    const altYolYanit = proxy(altYolIstek);
    expect(altYolYanit.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("3) proxy() geçerli sahip oturumu veya eşleşen misafir cihaz çereziyle /sahip-vitrin/<slug> adresine rewrite yapar", () => {
    const ownerCookie = signOwnerSession(STORE_ID, SLUG, ornekOturumDegeri);
    const ownerReq = new NextRequest(`https://vixrex.com/v/${SLUG}?editor=1`, {
      headers: { cookie: `${OWNER_SESSION_COOKIE}=${ownerCookie}` },
    });
    const ownerRes = proxy(ownerReq);
    const ownerRewrite = ownerRes.headers.get("x-middleware-rewrite");
    expect(ownerRewrite).not.toBeNull();
    expect(new URL(ownerRewrite!).pathname).toBe(`/sahip-vitrin/${SLUG}`);
    expect(new URL(ownerRewrite!).searchParams.get("editor")).toBe("1");
    expect(ownerRes.headers.get("cache-control")).toBe("private, no-store");
    expect(ownerRes.headers.get("x-middleware-request-x-owner-mode")).toBe("1");

    const guestCookie = signGuestDeviceBinding(SLUG, ornekDuzenlemeDegeri);
    const guestReq = new NextRequest(`https://vixrex.com/v/${SLUG}`, {
      headers: { cookie: `${GUEST_DEVICE_COOKIE}=${guestCookie}` },
    });
    const guestRes = proxy(guestReq);
    const guestRewrite = guestRes.headers.get("x-middleware-rewrite");
    expect(guestRewrite).not.toBeNull();
    expect(new URL(guestRewrite!).pathname).toBe(`/sahip-vitrin/${SLUG}`);
    expect(guestRes.headers.get("cache-control")).toBe("private, no-store");
    expect(guestRes.headers.get("x-middleware-request-x-owner-mode")).toBeNull();
  });

  it("4) v/[slug]/page.tsx saf ISR olarak revalidate === 300 ve dynamic === undefined döner, cookies çağırmaz", async () => {
    expect(PublicVitrinPage.revalidate).toBe(300);
    expect((PublicVitrinPage as { dynamic?: unknown }).dynamic).toBeUndefined();

    const jsx = await PublicVitrinPage.default({
      params: Promise.resolve({ slug: SLUG }),
    });
    const html = renderToStaticMarkup(jsx);
    expect(html).toContain("Aksakal İç Giyim");
    expect(mocks.cookiesFn).not.toHaveBeenCalled();
    expect(mocks.ownerShellSpy).not.toHaveBeenCalled();
  });

  it("5) sahip-vitrin/[slug]/page.tsx noindex metadata döner ve çerezsiz erişimde fail-closed kapanır", async () => {
    expect(SahipVitrinPage.dynamic).toBe("force-dynamic");
    const meta = await SahipVitrinPage.generateMetadata();
    expect(meta).toEqual({ robots: { index: false, follow: false } });

    const jsx = await SahipVitrinPage.default({
      params: Promise.resolve({ slug: SLUG }),
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(jsx);
    expect(html).toContain("Aksakal İç Giyim");
    expect(mocks.ownerShellSpy).not.toHaveBeenCalled();
    expect(html).not.toContain('data-testid="owner-shell"');

    mocks.storeExists = false;
    await expect(
      SahipVitrinPage.default({
        params: Promise.resolve({ slug: "yayinsiz-vitrin" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

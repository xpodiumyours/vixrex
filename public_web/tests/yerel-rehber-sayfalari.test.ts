import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
}));

vi.mock("next/navigation", () => ({
  notFound: m.notFound,
}));

vi.mock("next/link", () => ({
  default: (props: { href: string; children?: unknown; className?: string }) =>
    createElement(
      "a",
      { href: props.href, className: props.className },
      props.children as never,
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

import YerelRehberPage from "@/app/(site)/kesfet/yerel/page";
import YerelIlcePage, {
  generateMetadata as yerelIlceMetadata,
} from "@/app/(site)/kesfet/yerel/[ilceSlug]/page";
import YerelMarkaPage from "@/app/(site)/kesfet/yerel/[ilceSlug]/[markaSlug]/page";

const STORES = [
  {
    id: "s1",
    slug: "kadikoy-nalbur",
    name: "Kadıköy Nalbur",
    district_name: "Kadıköy",
    province_name: "İstanbul",
    neighborhood_name: "Caferağa",
    address: "Mühürdar Cad. No: 42",
    kategori: "Yapı Market",
    is_demo: false,
  },
  {
    id: "s2",
    slug: "kadikoy-hirdavat",
    name: "Kadıköy Hırdavat",
    district_name: "Kadıköy",
    province_name: "İstanbul",
    neighborhood_name: "Moda",
    address: "Moda Cad. No: 7",
    kategori: "Yapı Market",
    is_demo: false,
  },
  {
    id: "s3",
    slug: "besiktas-elektronik",
    name: "Beşiktaş Elektronik",
    district_name: "Beşiktaş",
    province_name: "İstanbul",
    neighborhood_name: "Sinanpaşa",
    address: "Çarşı Cad. No: 3",
    kategori: "Elektronik",
    is_demo: false,
  },
  {
    id: "s4",
    slug: "test-magaza",
    name: "Test Mağaza",
    district_name: "Kadıköy",
    province_name: "İstanbul",
    neighborhood_name: null,
    address: null,
    kategori: null,
    is_demo: false,
  },
];

function urun(
  id: string,
  storeId: string,
  brand: string,
  slug: string,
  name: string,
) {
  return {
    id,
    store_id: storeId,
    slug,
    name,
    brand,
    price_amount: 100,
    currency: "TRY",
    stock_status: "stokta",
    stock_quantity: 2,
    source_type: "invoice",
    fatura_kanit: { ok: true },
    description: null,
    image_urls: null,
  };
}

const PRODUCTS = [
  urun("p1", "s1", "Bosch", "bosch-matkap", "Bosch Matkap"),
  urun("p2", "s1", "Bosch", "bosch-vidalama", "Bosch Vidalama"),
  urun("p3", "s2", "Makita", "makita-testere", "Makita Testere"),
  urun("p4", "s3", "Bosch", "bosch-sarj", "Bosch Şarj"),
  urun("p5", "s4", "Bosch", "test-urun", "Test Ürün"),
];

function builder(result: { data: unknown; error: null }) {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.in = () => chain;
  chain.order = () => chain;
  chain.limit = () => chain;
  chain.range = () => chain;
  chain.maybeSingle = async () => result;
  chain.single = async () => result;
  chain.then = (ok: (v: unknown) => unknown, hata?: (e: unknown) => unknown) =>
    Promise.resolve(result).then(ok, hata);
  return chain;
}

describe("Yerel Rehber üst dizin sayfaları", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.from.mockImplementation((tablo: string) => {
      if (tablo === "stores") return builder({ data: STORES, error: null });
      if (tablo === "products") return builder({ data: PRODUCTS, error: null });
      return builder({ data: [], error: null });
    });
  });

  it("/kesfet/yerel doğrulanmış ilçeleri mağaza ve ürün sayılarıyla listeler", async () => {
    const html = renderToStaticMarkup(await YerelRehberPage());

    expect(html).toContain("Yerel Rehber");
    expect(html).toContain("Kadıköy, İstanbul");
    expect(html).toContain("Beşiktaş, İstanbul");
    expect(html).toContain("2 mağaza · 2 marka · 3 doğrulanmış ürün");
    expect(html).toContain("1 mağaza · 1 marka · 1 doğrulanmış ürün");
    expect(html).toContain('href="/kesfet/yerel/kadikoy"');
    expect(html).toContain('href="/kesfet/yerel/besiktas"');
    expect(html).toContain('href="/kesfet/yerel/kadikoy/bosch"');
    expect(html).not.toContain("Test Mağaza");
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain('"@type":"BreadcrumbList"');
  });

  it("/kesfet/yerel/[ilceSlug] ilçedeki markaları ve mağazaları gerçek stokla listeler", async () => {
    const params = Promise.resolve({ ilceSlug: "kadikoy" });
    const metadata = await yerelIlceMetadata({ params });
    const html = renderToStaticMarkup(await YerelIlcePage({ params }));

    expect(metadata.title).toBe("Kadıköy Yerel Mağazalar ve Marka Stokları");
    expect(metadata.alternates?.canonical).toBe("/kesfet/yerel/kadikoy");
    expect(html).toContain("Kadıköy Yerel Mağazalar ve Marka Stokları");
    expect(html).toContain(
      "2 fiziksel esnaf mağazasında 2 markaya ait 3 doğrulanmış ürün",
    );
    expect(html).toContain('href="/kesfet/yerel/kadikoy/bosch"');
    expect(html).toContain('href="/kesfet/yerel/kadikoy/makita"');
    expect(html).toContain('href="/v/kadikoy-nalbur"');
    expect(html).toContain('href="/v/kadikoy-hirdavat"');
    expect(html).not.toContain('href="/v/besiktas-elektronik"');
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('"name":"Yerel Rehber"');
    expect(html).toContain('"name":"Kadıköy"');
  });

  it("/kesfet/yerel/[ilceSlug] geçerli stok yoksa notFound fırlatır", async () => {
    m.from.mockImplementation(() => builder({ data: [], error: null }));

    await expect(
      YerelIlcePage({ params: Promise.resolve({ ilceSlug: "bos-ilce" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(m.notFound).toHaveBeenCalled();
  });

  it("/kesfet/yerel/[ilceSlug]/[markaSlug] üst gezintiyi Yerel Rehber ve ilçeye bağlar", async () => {
    const html = renderToStaticMarkup(
      await YerelMarkaPage({
        params: Promise.resolve({ ilceSlug: "kadikoy", markaSlug: "bosch" }),
      }),
    );

    expect(html).toContain('href="/kesfet/yerel"');
    expect(html).toContain('href="/kesfet/yerel/kadikoy"');
    expect(html).toContain('"position":3,"name":"Yerel Rehber"');
    expect(html).toContain('"position":4,"name":"Kadıköy"');
    expect(html).toContain('"position":5,"name":"Kadıköy Bosch"');
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const paketSatiriRef = vi.hoisted(() => ({
  satir: null as Record<string, unknown> | null,
  anonStoresSelectleri: [] as string[],
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => unknown) => loader,
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: paketSatiriRef.satir, error: null }),
        }),
      }),
    }),
    rpc: vi.fn(async () => ({ data: null, error: null })),
  }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn((table: string) => ({
      select: (cols: string) => {
        if (table === "stores") {
          paketSatiriRef.anonStoresSelectleri.push(cols);
          const yasakliKolonVar = /\b(plan_tier|premium_expires_at|trial_started_at)\b/.test(cols);
          const yanit = yasakliKolonVar
            ? {
                data: null,
                error: { code: "42501", message: "permission denied for table stores" },
              }
            : {
                data: {
                  id: "store-1",
                  slug: "moda-butik",
                  name: "Moda Butik",
                  address: "Moda Cad. No: 1",
                  district_name: "Kadıköy",
                  province_name: "İstanbul",
                  whatsapp: "905321112233",
                  is_published: true,
                  is_demo: false,
                  created_at: "2026-01-01T00:00:00.000Z",
                },
                error: null,
              };
          const chain: Record<string, unknown> = {
            eq: () => chain,
            single: async () => yanit,
            maybeSingle: async () => yanit,
          };
          return chain;
        }
        if (table === "products") {
          const prodYanit = {
            data: {
              id: "urun-1",
              name: "Keten Gömlek",
              slug: "keten-gomlek",
              description: "Doğal keten gömlek",
              price_text: "750 TL",
              price_amount: 750,
              currency: "TRY",
              stock_status: "Mevcut",
              stock_quantity: 5,
              brand: "Moda Butik",
              barcode: null,
              metadata: null,
              variants: [],
              seo_title: null,
              seo_description: null,
              image_urls: ["https://cdn.vixrex.com/urun/keten.webp"],
              category_id: "cat-1",
              is_visible: true,
              is_active: true,
              source_type: "manual",
            },
            error: null,
          };
          const chain: Record<string, unknown> = {
            eq: () => chain,
            maybeSingle: async () => prodYanit,
          };
          return chain;
        }
        if (table === "product_categories") {
          const catYanit = { data: { id: "cat-1", name: "Giyim" }, error: null };
          const chain: Record<string, unknown> = {
            eq: () => chain,
            maybeSingle: async () => catYanit,
          };
          return chain;
        }
        return {
          eq: () => ({
            order: () => ({
              limit: async () => ({ data: [], error: null }),
            }),
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        };
      },
    })),
    rpc: vi.fn(async () => ({ data: null, error: null })),
  },
}));

vi.mock("@/lib/explore", () => ({
  kesfetOnbelleginiYenile: vi.fn(),
}));

vi.mock("@/lib/vitrinSiparisOzet", () => ({
  getVitrinSiparisOzeti: vi.fn(async () => ({
    shortCode: "ABC123",
    orderKey: "order-key-1",
    createdAt: "2026-12-20T10:00:00.000Z",
    totalQuantity: 2,
    totalAmount: 250,
    store: { name: "Moda Butik", slug: "moda-butik" },
    items: [
      {
        name: "Keten Gömlek",
        quantity: 2,
        unit_price: 125,
        variant: "M",
        product_slug: "keten-gomlek",
        image_url: "https://cdn.vixrex.com/urun/keten.webp",
      },
    ],
  })),
}));

import { maxDuration as createStoreMaxDuration } from "@/app/api/create-store/route";
import { maxDuration as productsMaxDuration } from "@/app/api/products/route";
import { maxDuration as instagramImportMaxDuration } from "@/app/api/instagram/import/route";
import { pasifKartvizitSiniriUygula, type PublicStoreRow, type StorefrontProductItem } from "@/lib/vitrinStorefrontBundle";
import { RecaptchaProvider } from "@/components/recaptcha/RecaptchaProvider";
import ProductDetailExperienceBase from "@/components/ProductDetailExperienceBase";
import ProductQuickViewBase from "@/components/ProductQuickViewBase";
import SiparisOzetPage from "@/app/v/[slug]/siparis/[orderKey]/page";
import ProductDetailPage from "@/app/v/[slug]/urun/[productSlug]/page";

const urunler15 = Array.from({ length: 15 }, (_, i) => ({
  id: `urun-${i + 1}`,
  slug: `urun-${i + 1}`,
  name: `Ürün ${i + 1}`,
  imageUrls: [],
})) as unknown as StorefrontProductItem[];

const temelStore = {
  id: "store-1",
  slug: "moda-butik",
  name: "Moda Butik",
  created_at: "2026-01-01T00:00:00.000Z",
} as unknown as PublicStoreRow;

const detayUrunu = {
  id: "urun-1",
  slug: "keten-gomlek",
  name: "Keten Gömlek",
  price: "750 TL",
  priceAmount: 750,
  currency: "TRY",
  stockQuantity: 5,
  stockStatus: "Mevcut",
  variants: [],
  metadata: null,
  imageUrls: ["https://cdn.vixrex.com/urun/keten.webp"],
  category: "Giyim",
  brand: "Moda Butik",
  barcode: null,
  description: "Keten gömlek",
} as never;

describe("arka plan AI zaman asimi: maxDuration 300", () => {
  it("create-store, products ve instagram import route'lari 300 saniye calisir", () => {
    expect(createStoreMaxDuration).toBe(300);
    expect(productsMaxDuration).toBe(300);
    expect(instagramImportMaxDuration).toBe(300);
  });
});

describe("pasif kartvizit 10 urun siniri", () => {
  beforeEach(() => {
    paketSatiriRef.satir = null;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("suresi dolmus vitrinde 15 urunden ilk 10'u kalir ve pasif isaretlenir", async () => {
    paketSatiriRef.satir = {
      trial_started_at: "2026-01-01T00:00:00.000Z",
      premium_expires_at: "2026-02-01T00:00:00.000Z",
      plan_tier: "buyuyen_magaza",
    };
    const sonuc = await pasifKartvizitSiniriUygula(temelStore, urunler15);
    expect(sonuc.pasifKartvizit).toBe(true);
    expect(sonuc.urunler).toHaveLength(10);
    expect(sonuc.urunler[9]?.id).toBe("urun-10");
    expect(sonuc.urunler.map((u) => u.id)).not.toContain("urun-11");
  });

  it("plan_tier pasif_kartvizit olan vitrinde de 10 urun siniri uygulanir", async () => {
    paketSatiriRef.satir = {
      trial_started_at: new Date().toISOString(),
      premium_expires_at: null,
      plan_tier: "pasif_kartvizit",
    };
    const sonuc = await pasifKartvizitSiniriUygula(temelStore, urunler15);
    expect(sonuc.pasifKartvizit).toBe(true);
    expect(sonuc.urunler).toHaveLength(10);
  });

  it("negatif: aktif premium vitrinde hicbir urun kesilmez", async () => {
    paketSatiriRef.satir = {
      trial_started_at: "2026-01-01T00:00:00.000Z",
      premium_expires_at: "2099-01-01T00:00:00.000Z",
      plan_tier: "buyuyen_magaza",
    };
    const sonuc = await pasifKartvizitSiniriUygula(temelStore, urunler15);
    expect(sonuc.pasifKartvizit).toBe(false);
    expect(sonuc.urunler).toHaveLength(15);
  });
});

describe("pasif kartvizitte Rafta Ayirt kapisi", () => {
  it("urun detayinda cartEnabled=false Rafta Ayirt'i kapatir ama WhatsApp'i acik birakir", () => {
    const kapaliHtml = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: detayUrunu,
        images: ["https://cdn.vixrex.com/urun/keten.webp"],
        storeName: "Moda Butik",
        storeSlug: "moda-butik",
        storeUrl: "/v/moda-butik",
        productSlug: "keten-gomlek",
        detailFacts: [],
        whatsappUrl: "https://wa.me/905321112233",
        cartEnabled: false,
      }),
    );
    expect(kapaliHtml).toContain("şu anda rafta ayırtmaya kapalı");
    expect(kapaliHtml).not.toContain("Çoklu listeye ekle");
    expect(kapaliHtml).toContain("WhatsApp");

    const acikHtml = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: detayUrunu,
        images: ["https://cdn.vixrex.com/urun/keten.webp"],
        storeName: "Moda Butik",
        storeSlug: "moda-butik",
        storeUrl: "/v/moda-butik",
        productSlug: "keten-gomlek",
        detailFacts: [],
        whatsappUrl: "https://wa.me/905321112233",
        cartEnabled: true,
      }),
    );
    expect(acikHtml).toContain("Çoklu listeye ekle");
    expect(acikHtml).not.toContain("şu anda rafta ayırtmaya kapalı");
  });

  it("hizli bakista cartEnabled=false Rafta Ayirt'i kapatir ama WhatsApp'i acik birakir", () => {
    const kapaliHtml = renderToStaticMarkup(
      createElement(ProductQuickViewBase, {
        product: detayUrunu,
        images: ["https://cdn.vixrex.com/urun/keten.webp"],
        productUrl: "/v/moda-butik/urun/keten-gomlek",
        storeName: "Moda Butik",
        storeSlug: "moda-butik",
        productSlug: "keten-gomlek",
        whatsappBaseUrl: "https://wa.me/905321112233",
        cartEnabled: false,
        onClose: () => {},
      }),
    );
    expect(kapaliHtml).toContain("şu anda rafta ayırtmaya kapalı");
    expect(kapaliHtml).not.toContain("Çoklu listeye ekle");
    expect(kapaliHtml).toContain("WhatsApp ile sor");

    const acikHtml = renderToStaticMarkup(
      createElement(ProductQuickViewBase, {
        product: detayUrunu,
        images: ["https://cdn.vixrex.com/urun/keten.webp"],
        productUrl: "/v/moda-butik/urun/keten-gomlek",
        storeName: "Moda Butik",
        storeSlug: "moda-butik",
        productSlug: "keten-gomlek",
        whatsappBaseUrl: "https://wa.me/905321112233",
        cartEnabled: true,
        onClose: () => {},
      }),
    );
    expect(acikHtml).toContain("Çoklu listeye ekle");
  });
});

describe("Turnstile interaction-only konteyneri", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("0x0 yerine sabit alt kosede tiklanabilir konteyner basilir", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "turnstile-test-key");
    vi.stubEnv("NEXT_PUBLIC_RECAPTCHA_SITE_KEY", "");
    const html = renderToStaticMarkup(
      createElement(RecaptchaProvider, null, createElement("span", null, "icerik")),
    );
    expect(html).toContain("bottom-4");
    expect(html).toContain("right-4");
    expect(html).toContain("z-50");
    expect(html).toContain("pointer-events:auto");
    expect(html).not.toContain("width:0px");
    expect(html).not.toContain("height:0px");
    expect(html).not.toContain("pointer-events:none");
  });
});

describe("siparis ozeti koyu vitrin paleti", () => {
  it("acik zemin siniflari yerine koyu lacivert palet basilir", async () => {
    const element = await SiparisOzetPage({
      params: Promise.resolve({ slug: "moda-butik", orderKey: "order-key-1" }),
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("#050B1A");
    expect(html).toContain("#0B1730");
    expect(html).not.toContain("#F4F5F8");
    expect(html).not.toContain("bg-white");
  });
});

describe("urun detay anon stores 42501 yetki korumasi", () => {
  beforeEach(() => {
    paketSatiriRef.anonStoresSelectleri = [];
    paketSatiriRef.satir = {
      trial_started_at: "2026-01-01T00:00:00.000Z",
      premium_expires_at: "2099-01-01T00:00:00.000Z",
      plan_tier: "buyuyen_magaza",
    };
  });

  it("negatif sozlesme: anon supabase stores sorgusu yasakli kolonlari istemez ve 404 yerine 200 render eder", async () => {
    const element = await ProductDetailPage({
      params: Promise.resolve({ slug: "moda-butik", productSlug: "keten-gomlek" }),
    });
    const html = renderToStaticMarkup(element);

    expect(paketSatiriRef.anonStoresSelectleri.length).toBeGreaterThan(0);
    for (const selectStr of paketSatiriRef.anonStoresSelectleri) {
      expect(selectStr).not.toContain("plan_tier");
      expect(selectStr).not.toContain("premium_expires_at");
      expect(selectStr).not.toContain("trial_started_at");
    }
    expect(html).toContain("Keten Gömlek");
    expect(html).toContain("Moda Butik");
    expect(html).toContain("Çoklu listeye ekle");
  });
});

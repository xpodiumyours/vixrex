import { generateKeyPairSync } from "node:crypto";
import React, { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/v/ornek-magaza",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
      className: String(props.className ?? ""),
    }),
}));

vi.mock("next/link", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("a", { ...props }, props.children as React.ReactNode),
}));

vi.mock("@/components/recaptcha/RecaptchaProvider", () => ({
  useRecaptcha: () => ({
    executeRecaptcha: vi.fn(async () => "stub-token"),
    hazirla: vi.fn(),
  }),
}));

import {
  findMatchingVariant,
  nextSelectedVariantOptions,
  productCardSizePills,
  productVariantCount,
  productVariantLabel,
  resolveInitialVariantOptions,
  resolveVariantSelectionPrompt,
  variantOptionCanBeSelected,
  variantOptionIsAvailable,
} from "../src/lib/productCardPresentation";
import { ProductInfoBody } from "../src/components/ProductSurfaceShared";
import ProductCommercePanel, { clampCartQuantity } from "../src/components/ProductCommercePanel";
import ProductDetailExperienceBase, { whatsappWithVariantSelection } from "../src/components/ProductDetailExperienceBase";
import ProductQuickViewBase from "../src/components/ProductQuickViewBase";
import ProductCatalog from "../src/app/v/[slug]/ProductCatalog";
import {
  buildMerchantApiV1Payloads,
  resetMerchantAuthCacheForTests,
  syncStorePublishedCatalogToMerchant,
} from "../src/lib/googleMerchantLocalInventory";
import type { RichProductItem } from "../src/lib/richProductItem";

const COK_BEDENLI_VARYANTLAR = [
  {
    id: "v-xxl",
    options: { size: "XXL" },
    priceAmount: 499.9,
    stockQuantity: 2,
    stockStatus: "Stokta",
  },
  {
    id: "v-l",
    options: { size: "L" },
    priceAmount: 479.9,
    stockQuantity: 0,
    stockStatus: "Tükendi",
  },
  {
    id: "v-xl",
    options: { size: "XL" },
    priceAmount: 489.9,
    stockQuantity: 5,
    stockStatus: "Stokta",
  },
];

const RENK_VE_BEDEN_VARYANTLAR = [
  {
    id: "beyaz-l",
    options: { color: "Beyaz", size: "L" },
    priceAmount: 650,
    stockQuantity: 0,
    stockStatus: "Stokta",
  },
  {
    id: "beyaz-xl",
    options: { color: "Beyaz", size: "XL" },
    priceAmount: 675,
    stockQuantity: 4,
    stockStatus: "Stokta",
  },
  {
    id: "beyaz-m",
    options: { color: "Beyaz", size: "M" },
    priceAmount: 650,
    stockQuantity: 3,
    stockStatus: "Stokta",
  },
];

describe("zorunlu beden seçimi ve tükenen beden kilidi (sunum mantığı)", () => {
  it("çoklu bedende boş seçimle ilk bedeni gizlice seçmez; tek varyantta döndürür", () => {
    expect(findMatchingVariant(COK_BEDENLI_VARYANTLAR, {}, "fashion")).toBeNull();
    expect(
      findMatchingVariant(RENK_VE_BEDEN_VARYANTLAR, { color: "Beyaz" }, "fashion"),
    ).toBeNull();
    expect(
      findMatchingVariant(RENK_VE_BEDEN_VARYANTLAR, { color: "Beyaz", size: "XL" }, "fashion")
        ?.id,
    ).toBe("beyaz-xl");
    expect(
      findMatchingVariant([{ id: "tek", options: { size: "M" } }], {}, "fashion")?.id,
    ).toBe("tek");
  });

  it("stockQuantity <= 0 veya stockStatus Tükendi olan seçeneği kullanılabilir saymaz", () => {
    expect(
      variantOptionIsAvailable(COK_BEDENLI_VARYANTLAR, {}, "size", "L", "fashion"),
    ).toBe(false);
    expect(
      variantOptionIsAvailable(COK_BEDENLI_VARYANTLAR, {}, "size", "XL", "fashion"),
    ).toBe(true);
    expect(
      variantOptionIsAvailable(RENK_VE_BEDEN_VARYANTLAR, { color: "Beyaz" }, "size", "L", "fashion"),
    ).toBe(false);
    expect(
      variantOptionIsAvailable(
        [{ id: "sinirsiz", options: { size: "S" } }],
        {},
        "size",
        "S",
        "fashion",
      ),
    ).toBe(true);
  });

  it("lunaInvoice ürünlerinde şablona takılmadan varyant sayar ve beden haplarını mantıksal sıralar", () => {
    expect(productVariantCount(COK_BEDENLI_VARYANTLAR, "generic", true)).toBe(3);
    expect(productVariantLabel(COK_BEDENLI_VARYANTLAR, "generic", true)).toBe("3 seçenek");

    expect(productCardSizePills(COK_BEDENLI_VARYANTLAR, "generic", true)).toEqual([
      { label: "L", available: false },
      { label: "XL", available: true },
      { label: "XXL", available: true },
    ]);

    const sayisal = [
      { id: "n42", options: { size: "42" }, stockQuantity: 2 },
      { id: "n38", options: { size: "38" }, stockQuantity: 0 },
      { id: "n40", options: { size: "40" }, stockQuantity: 1 },
    ];
    expect(productCardSizePills(sayisal, "fashion")).toEqual([
      { label: "38", available: false },
      { label: "40", available: true },
      { label: "42", available: true },
    ]);
  });

  it("başlangıç seçiminde çoklu bedeni boş bırakır, tek ortak rengi ve stoklu initialVariantId seçimini korur", () => {
    expect(resolveInitialVariantOptions(RENK_VE_BEDEN_VARYANTLAR, null)).toEqual({
      color: "Beyaz",
    });
    expect(resolveInitialVariantOptions(COK_BEDENLI_VARYANTLAR, null)).toEqual({});
    expect(resolveInitialVariantOptions(COK_BEDENLI_VARYANTLAR, "v-l")).toEqual({});
    expect(resolveInitialVariantOptions(COK_BEDENLI_VARYANTLAR, "v-xl")).toEqual({
      size: "XL",
    });
    expect(
      nextSelectedVariantOptions(RENK_VE_BEDEN_VARYANTLAR, { color: "Beyaz" }, "size", "XL"),
    ).toEqual({ color: "Beyaz", size: "XL" });
  });
});

describe("vitrin UI yüzeyleri: zorunlu beden seçimi, tükenen beden görünümü ve beden hapları", () => {
  const ornekUrun: RichProductItem = {
    id: "urun-1",
    slug: "keten-gomlek",
    name: "Keten Gömlek",
    brand: "Vix Marka",
    priceAmount: 479.9,
    stockQuantity: 7,
    stockStatus: "Stokta",
    imageUrls: ["https://cdn.vixrex.com/p/keten.webp"],
    metadata: {
      schemaVersion: 1,
      itemKind: "physical",
      templateKey: "fashion",
      lunaInvoice: true,
    },
    variants: COK_BEDENLI_VARYANTLAR,
  };

  it("ProductDetailExperienceBase çoklu bedende seçimsiz açılır, tükenen L disabled olur; initialVariantId XL stok/fiyat yansır", () => {
    const secimsizHtml = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: ornekUrun,
        images: ["https://cdn.vixrex.com/p/keten.webp"],
        storeName: "Örnek Butik",
        storeSlug: "ornek-butik",
        storeUrl: "/v/ornek-butik",
        productSlug: "keten-gomlek",
        detailFacts: [],
        whatsappUrl: "https://wa.me/905551112233",
      }),
    );

    expect(secimsizHtml).not.toContain('aria-pressed="true"');
    expect(secimsizHtml).toContain("line-through opacity-45");
    expect(secimsizHtml).toContain('aria-disabled="true"');
    expect(secimsizHtml).not.toContain("Ayırtma Sepetine Ekle");
    expect(secimsizHtml).toContain("Rafta Ayırt");

    const seciliHtml = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: ornekUrun,
        images: ["https://cdn.vixrex.com/p/keten.webp"],
        storeName: "Örnek Butik",
        storeSlug: "ornek-butik",
        storeUrl: "/v/ornek-butik",
        productSlug: "keten-gomlek",
        detailFacts: [],
        whatsappUrl: "https://wa.me/905551112233",
        initialVariantId: "v-xl",
      }),
    );

    expect(seciliHtml).toContain('aria-pressed="true"');
    expect(seciliHtml).toContain("489,90 ₺");
    expect(seciliHtml).toContain("5 adet");
    expect(seciliHtml).toContain("Se%C3%A7enek%3A+Beden%3A+XL");
  });

  it("ProductDetailExperienceBase Vixrex Koyu Lacivert #050B1A, Marka Mavisi #147DFF ve kurumsal üst barı üretir; eski kömür tonları taşımaz", () => {
    const html = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: ornekUrun,
        images: ["https://cdn.vixrex.com/p/keten.webp"],
        storeName: "Örnek Butik",
        storeSlug: "ornek-butik",
        storeUrl: "/v/ornek-butik",
        productSlug: "keten-gomlek",
        detailFacts: [],
        storeDistrictName: "Kadıköy",
        storeProvinceName: "İstanbul",
      }),
    );

    expect(html).toContain("#050B1A");
    expect(html).toContain("#147DFF");
    expect(html).not.toContain("← Vitrine Dön");
    expect(html).not.toContain("Vitrine Dön");
    expect(html).toContain("Örnek Butik");
    expect(html).not.toContain("#0c0d10");
    expect(html).not.toContain("#f4f1ea");
  });

  it("ProductQuickViewBase seçimsiz başlar ve initialVariantId ile linke ?variant ekler", () => {
    const html = renderToStaticMarkup(
      createElement(ProductQuickViewBase, {
        product: ornekUrun,
        images: ["https://cdn.vixrex.com/p/keten.webp"],
        productUrl: "/v/ornek-butik/urun/keten-gomlek",
        storeName: "Örnek Butik",
        storeSlug: "ornek-butik",
        productSlug: "keten-gomlek",
        whatsappBaseUrl: "https://wa.me/905551112233",
        initialVariantId: "v-xxl",
        onClose: vi.fn(),
      }),
    );

    expect(html).toContain("/v/ornek-butik/urun/keten-gomlek?variant=v-xxl");
    expect(html).toContain("499,90 ₺");
    expect(html).toContain("2 adet");
  });

  it("ProductInfoBody seçim uyarısı tetiklendiğinde role=alert Türkçe mesaj gösterir", () => {
    const html = renderToStaticMarkup(
      createElement(ProductInfoBody, {
        isService: false,
        name: "Keten Gömlek",
        heading: "h1",
        displayedPrice: "479,90 ₺",
        variantGroups: [
          { key: "color", label: "Renk", values: ["Beyaz"] },
          { key: "size", label: "Beden", values: ["L", "XL"] },
        ],
        selectedOptions: {},
        onSelectOption: vi.fn(),
        isOptionAvailable: (_k, v) => v !== "L",
        variantSelectionError: "Lütfen beden seçin",
        highlightVariantSelector: true,
        facts: [],
      }),
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain("Lütfen beden seçin");
    expect(html).toContain("Lütfen seçenek belirleyin");
    expect(html).toContain("border-amber-400/55");
  });

  it("ProductCommercePanel stoklu varyant seçimini beklerken butonları açık tutar, stok 0 ise Tükendi gösterir", () => {
    const aktifHtml = renderToStaticMarkup(
      createElement(ProductCommercePanel, {
        storeSlug: "ornek-butik",
        storeName: "Örnek Butik",
        productSlug: "keten-gomlek",
        productName: "Keten Gömlek",
        requiresVariantSelection: true,
        cartEnabled: true,
        stockQuantity: null,
      }),
    );

    expect(aktifHtml).not.toContain("Ayırtma Sepetine Ekle");
    expect(aktifHtml).toContain("Rafta Ayırt");

    const tukendiHtml = renderToStaticMarkup(
      createElement(ProductCommercePanel, {
        storeSlug: "ornek-butik",
        storeName: "Örnek Butik",
        productSlug: "keten-gomlek",
        productName: "Keten Gömlek",
        stockQuantity: 0,
        cartEnabled: false,
      }),
    );

    expect(tukendiHtml).toContain("Tükendi");
  });

  it("ProductCatalog çoklu bedenli fatura ürününde beden haplarını ve seçenekler düğmesini basar", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "ornek-butik",
        storeName: "Örnek Butik",
        trackingEnabled: false,
        categoryMap: [],
        products: [ornekUrun],
      }),
    );

    expect(html).toContain('aria-label="Beden seçenekleri"');
    expect(html).toContain(">L<");
    expect(html).toContain(">XL<");
    expect(html).toContain(">XXL<");
    expect(html).toContain("line-through opacity-50");
    expect(html).toContain("3 seçenek");
    expect(html).toContain("Rafta Ayırt");
  });
});

describe("Google Merchant API v1 varyant ve itemGroupId entegrasyonu", () => {
  const realFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = realFetch;
    resetMerchantAuthCacheForTests();
    vi.restoreAllMocks();
  });

  it("varyantlı çağrıda 50 karakteri aşmayan benzersiz offerId, ?variant linki, itemGroupId, sizes ve color üretir", () => {
    const uuid = "11111111-2222-3333-4444-555555556666";
    const xl = buildMerchantApiV1Payloads({
      storeId: "aabbccdd-1111-4222-8333-444455556666",
      storeSlug: "mercan-butik",
      isStorePublished: true,
      isDemoStore: false,
      productId: uuid,
      productSlug: "keten-gomlek",
      title: "Keten Gömlek",
      priceAmount: 675,
      imageUrls: ["https://cdn.vixrex.com/mercan/keten-xl.webp"],
      stockQuantity: 4,
      itemGroupId: uuid,
      offerIdSuffix: "beyaz-xl-uzun-varyant",
      variantQueryId: "beyaz-xl-uzun-varyant",
      size: "XL",
      color: "Beyaz",
    });

    const xxl = buildMerchantApiV1Payloads({
      storeId: "aabbccdd-1111-4222-8333-444455556666",
      storeSlug: "mercan-butik",
      isStorePublished: true,
      isDemoStore: false,
      productId: uuid,
      productSlug: "keten-gomlek",
      title: "Keten Gömlek",
      priceAmount: 695,
      imageUrls: ["https://cdn.vixrex.com/mercan/keten-xxl.webp"],
      stockQuantity: 2,
      itemGroupId: uuid,
      offerIdSuffix: "beyaz-xxl-uzun-varyant",
      variantQueryId: "beyaz-xxl-uzun-varyant",
      size: "XXL",
      color: "Beyaz",
    });

    expect(xl.ok).toBe(true);
    expect(xxl.ok).toBe(true);
    if (!xl.ok || !xxl.ok) return;

    expect(xl.offerId.length).toBeLessThanOrEqual(50);
    expect(xxl.offerId.length).toBeLessThanOrEqual(50);
    expect(xl.offerId).not.toBe(xxl.offerId);
    expect(xl.productInputBody.productAttributes).toMatchObject({
      itemGroupId: uuid,
      sizes: ["XL"],
      color: "Beyaz",
      link: "https://vixrex.com/v/mercan-butik/urun/keten-gomlek?variant=beyaz-xl-uzun-varyant",
    });
  });

  it("size veya color içinde Kural 32 gizli terimi varsa reddeder", () => {
    const red = buildMerchantApiV1Payloads({
      storeId: "aabbccdd-1111-4222-8333-444455556666",
      storeSlug: "mercan-butik",
      isStorePublished: true,
      isDemoStore: false,
      productId: "p1",
      productSlug: "keten-gomlek",
      title: "Keten Gömlek",
      priceAmount: 500,
      imageUrls: ["https://cdn.vixrex.com/mercan/p1.webp"],
      itemGroupId: "p1",
      offerIdSuffix: "v1",
      size: "ALIŞ FİYATI XL",
    });

    expect(red).toEqual({ ok: false, reason: "KURAL32_SECRET_DETECTED" });
  });

  it("syncStorePublishedCatalogToMerchant variants sütununu seçer ve çoklu varyantlı ürünü her varyant için ayrı teklif olarak yollar", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const saJson = JSON.stringify({
      client_email: "merchant-sync@gen-lang-client-0363485803.iam.gserviceaccount.com",
      private_key: pem,
      token_uri: "https://oauth2.googleapis.com/token",
    });

    const selectedColumns: string[] = [];
    const fakeAdmin = {
      from: (table: string) => ({
        select: (cols: string) => {
          selectedColumns.push(`${table}:${cols}`);
          const chain: Record<string, unknown> = {};
          chain.eq = () => chain;
          chain.maybeSingle = async () => ({
            data: {
              id: "aabbccdd-1111-4222-8333-444455556666",
              slug: "mercan-butik",
              is_published: true,
              is_demo: false,
              google_store_code: "VIXREX-AABBCCDD",
            },
            error: null,
          });
          chain.then = (onFulfilled: (v: unknown) => unknown) =>
            Promise.resolve({
              data: [
                {
                  id: "prod-tekil",
                  slug: "tekil-canta",
                  name: "Tekil Çanta",
                  brand: "Mercan",
                  price_amount: 350,
                  currency: "TRY",
                  image_urls: ["https://cdn.vixrex.com/canta.webp"],
                  stock_quantity: 5,
                  stock_status: "Stokta",
                  variants: [],
                },
                {
                  id: "prod-gomlek",
                  slug: "keten-gomlek",
                  name: "Keten Gömlek",
                  brand: "Mercan",
                  price_amount: 600,
                  currency: "TRY",
                  image_urls: ["https://cdn.vixrex.com/gomlek.webp"],
                  stock_quantity: 7,
                  stock_status: "Stokta",
                  variants: RENK_VE_BEDEN_VARYANTLAR,
                },
              ],
              error: null,
            }).then(onFulfilled);
          return chain;
        },
      }),
    } as unknown as SupabaseClient;

    const productBodies: Array<Record<string, unknown>> = [];
    const inventoryUrls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({ access_token: "test-token", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (url.includes("/accounts/v1/accounts?")) {
        return new Response(
          JSON.stringify({ accounts: [{ name: "accounts/554433", accountId: "554433" }] }),
          { status: 200 },
        );
      }
      if (url.includes("developerRegistration:registerGcp")) {
        return new Response(JSON.stringify({ name: "ok" }), { status: 200 });
      }
      if (url.includes("/datasources/v1/accounts/554433/dataSources?")) {
        return new Response(
          JSON.stringify({ dataSources: [{ name: "accounts/554433/dataSources/999", primaryProductDataSource: { contentLanguage: "tr", feedLabel: "TR" } }] }),
          { status: 200 },
        );
      }
      if (url.includes("productInputs:insert") && typeof init?.body === "string") {
        productBodies.push(JSON.parse(init.body) as Record<string, unknown>);
      }
      if (url.includes("localInventories:insert")) {
        inventoryUrls.push(url);
      }
      return new Response(JSON.stringify({ name: "ok" }), { status: 200 });
    }) as unknown as typeof fetch;

    const outcome = await syncStorePublishedCatalogToMerchant(
      fakeAdmin,
      "aabbccdd-1111-4222-8333-444455556666",
      { GOOGLE_MERCHANT_SERVICE_ACCOUNT_JSON: saJson } as unknown as NodeJS.ProcessEnv,
    );

    expect(outcome).toEqual({ attempted: 4, synced: 4 });
    expect(selectedColumns.some((c) => c.startsWith("products:") && c.includes("variants"))).toBe(true);
    expect(productBodies).toHaveLength(4);
    expect(inventoryUrls).toHaveLength(4);

    const tekilAttr = productBodies[0]!.productAttributes as Record<string, unknown>;
    expect(tekilAttr.itemGroupId).toBeUndefined();
    expect(productBodies[0]!.offerId).toBe("VIXREX-AABBCCDD-prod-tekil");

    const lVariant = productBodies[1]!.productAttributes as Record<string, unknown>;
    expect(lVariant.itemGroupId).toBe("prod-gomlek");
    expect(lVariant.sizes).toEqual(["L"]);
    expect(lVariant.color).toBe("Beyaz");
    expect(lVariant.availability).toBe("OUT_OF_STOCK");
    expect(lVariant.link).toBe("https://vixrex.com/v/mercan-butik/urun/keten-gomlek?variant=beyaz-l");
  });
});

type RenderedNode =
  | string
  | number
  | boolean
  | null
  | undefined
  | RenderedElement
  | RenderedNode[];

interface RenderedElement {
  type: unknown;
  props: Record<string, unknown>;
}

function createComponentDriver<P extends Record<string, unknown>>(
  Component: (props: P) => React.ReactNode,
  initialProps: P,
) {
  let currentProps = initialProps;
  const slotsByPath = new Map<string, unknown[]>();
  const internals = (
    React as unknown as {
      __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { H: unknown };
    }
  ).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  let dirty = false;

  function renderNode(node: unknown, path: string): RenderedNode {
    if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
      return node;
    }
    if (Array.isArray(node)) {
      return node.map((child, idx) => renderNode(child, `${path}[${idx}]`));
    }
    const element = node as { type: unknown; props: Record<string, unknown> };
    if (element.type === Fragment) {
      return renderNode(element.props.children, `${path}:frag`);
    }
    if (typeof element.type === "function") {
      const fn = element.type as (props: Record<string, unknown>) => React.ReactNode;
      const slots = slotsByPath.get(path) ?? [];
      slotsByPath.set(path, slots);
      let hookIndex = 0;

      const dispatcher = {
        useState<T>(init: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
          const idx = hookIndex++;
          if (idx >= slots.length) {
            slots[idx] = typeof init === "function" ? (init as () => T)() : init;
          }
          const setState = (next: T | ((prev: T) => T)) => {
            const prev = slots[idx] as T;
            const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
            if (!Object.is(prev, resolved)) {
              slots[idx] = resolved;
              dirty = true;
            }
          };
          return [slots[idx] as T, setState];
        },
        useMemo<T>(factory: () => T, deps?: unknown[]): T {
          const idx = hookIndex++;
          const prev = slots[idx] as { value: T; deps?: unknown[] } | undefined;
          const same =
            prev &&
            deps &&
            prev.deps &&
            deps.length === prev.deps.length &&
            deps.every((d, i) => Object.is(d, prev.deps![i]));
          if (same) return prev.value;
          const value = factory();
          slots[idx] = { value, deps };
          return value;
        },
        useCallback<T extends (...args: never[]) => unknown>(fnArg: T): T {
          hookIndex++;
          return fnArg;
        },
        useRef<T>(initial: T): { current: T } {
          const idx = hookIndex++;
          if (idx >= slots.length) {
            slots[idx] = { current: initial };
          }
          return slots[idx] as { current: T };
        },
        useEffect(effect: () => void) {
          hookIndex++;
          void effect;
        },
        useLayoutEffect() {
          hookIndex++;
        },
      };

      const prevH = internals.H;
      internals.H = dispatcher;
      let output: React.ReactNode;
      try {
        output = fn(element.props);
      } finally {
        internals.H = prevH;
      }
      return renderNode(output, `${path}>${fn.name || "fn"}`);
    }

    const renderedChildren =
      element.props && "children" in element.props
        ? renderNode(element.props.children, `${path}.${String(element.type)}`)
        : undefined;
    return {
      type: element.type,
      props: { ...element.props, children: renderedChildren },
    };
  }

  let latestTree: RenderedNode = null;
  function render(): RenderedNode {
    for (let pass = 0; pass < 10; pass += 1) {
      dirty = false;
      latestTree = renderNode(createElement(Component, currentProps), "root");
      if (!dirty) break;
    }
    return latestTree;
  }

  function updateProps(nextProps: P): RenderedNode {
    currentProps = nextProps;
    return render();
  }

  function findAll(predicate: (el: RenderedElement) => boolean, node: RenderedNode = latestTree, seen: WeakSet<object> = new WeakSet()): RenderedElement[] {
    if (node == null || typeof node !== "object") return [];
    if (seen.has(node as object)) return [];
    seen.add(node as object);
    if (Array.isArray(node)) {
      return node.flatMap((child) => findAll(predicate, child, seen));
    }
    const el = node as RenderedElement;
    const matches = predicate(el) ? [el] : [];
    const childMatches = el.props?.children ? findAll(predicate, el.props.children as RenderedNode, seen) : [];
    return [...matches, ...childMatches];
  }

  render();
  return { render, updateProps, findAll, getTree: () => latestTree };
}

function elementText(node: RenderedNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(elementText).join("");
  return elementText((node as RenderedElement).props?.children as RenderedNode);
}

function makeFakeClickEvent() {
  const state = { defaultPrevented: false };
  return {
    get defaultPrevented() {
      return state.defaultPrevented;
    },
    preventDefault() {
      state.defaultPrevented = true;
    },
    stopPropagation() {},
  };
}

describe("gerçek bileşen etkileşimi: zorunlu beden seçimi, adet clamp ve çapraz grup geçişi", () => {
  const cokBedenUrun: RichProductItem = {
    id: "urun-etkilesim-1",
    slug: "keten-gomlek",
    name: "Keten Gömlek",
    brand: "Vix Marka",
    priceAmount: 479.9,
    stockQuantity: 7,
    stockStatus: "Stokta",
    imageUrls: ["https://cdn.vixrex.com/p/keten.webp"],
    metadata: {
      schemaVersion: 1,
      itemKind: "physical",
      templateKey: "fashion",
      lunaInvoice: true,
    },
    variants: COK_BEDENLI_VARYANTLAR,
  };

  it("beden seçilmeden Sepete ekle, Adıma Ayırt ve WhatsApp engellenir; XL->XXL geçişinde adet clamp edilir; initialVariantId değişiminde seçim yenilenir", () => {
    const driver = createComponentDriver(ProductDetailExperienceBase, {
      product: cokBedenUrun,
      images: ["https://cdn.vixrex.com/p/keten.webp"],
      storeName: "Örnek Butik",
      storeSlug: "ornek-butik",
      storeUrl: "/v/ornek-butik",
      productSlug: "keten-gomlek",
      detailFacts: [],
      whatsappUrl: "https://wa.me/905551112233",
      initialVariantId: null as string | null,
    });

    const btn = (label: string) =>
      driver.findAll((el) => el.type === "button" && elementText(el).includes(label))[0];
    const btnExact = (label: string) =>
      driver.findAll((el) => el.type === "button" && elementText(el) === label)[0];
    const link = (label: string) =>
      driver.findAll((el) => el.type === "a" && elementText(el).includes(label))[0];

    const holdEvent = makeFakeClickEvent();
    (btn("Rafta Ayırt")!.props.onClick as (e: unknown) => void)(holdEvent);
    driver.render();
    let alerts = driver.findAll((el) => el.props.role === "alert").map(elementText);
    expect(alerts).toContain("Lütfen beden seçin");

    const waEvent = makeFakeClickEvent();
    (link("WhatsApp")!.props.onClick as (e: unknown) => void)(waEvent);
    expect(waEvent.defaultPrevented).toBe(true);

    const lBtn = btnExact("L");
    expect(lBtn?.props.disabled).toBe(true);

    (btnExact("XL")!.props.onClick as () => void)();
    driver.render();
    alerts = driver.findAll((el) => el.props.role === "alert").map(elementText);
    expect(alerts).toHaveLength(0);
    expect(elementText(driver.getTree())).toContain("489,90 ₺");
    expect(elementText(driver.getTree())).toContain("5 adet");

    for (let i = 0; i < 4; i += 1) {
      const plusBtn = driver.findAll(
        (el) => el.type === "button" && el.props["aria-label"] === "Adedi artır",
      )[0];
      (plusBtn!.props.onClick as () => void)();
      driver.render();
    }
    (btn("Rafta Ayırt")!.props.onClick as () => void)();
    driver.render();
    expect(elementText(driver.getTree())).toContain("2.449,50 ₺");

    (btnExact("XXL")!.props.onClick as () => void)();
    driver.render();
    expect(elementText(driver.getTree())).toContain("499,90 ₺");
    (btn("Rafta Ayırt")!.props.onClick as () => void)();
    driver.render();
    expect(elementText(driver.getTree())).toContain("999,80 ₺");
    expect(clampCartQuantity(5, 2)).toBe(2);
    expect(clampCartQuantity(5, 0)).toBe(1);

    driver.updateProps({
      product: cokBedenUrun,
      images: ["https://cdn.vixrex.com/p/keten.webp"],
      storeName: "Örnek Butik",
      storeSlug: "ornek-butik",
      storeUrl: "/v/ornek-butik",
      productSlug: "keten-gomlek",
      detailFacts: [],
      whatsappUrl: "https://wa.me/905551112233",
      initialVariantId: "v-xl",
    });
    const pressedTexts = driver
      .findAll((el) => el.type === "button" && el.props["aria-pressed"] === true)
      .map(elementText);
    expect(pressedTexts).toEqual(["XL"]);
  });

  it("ProductQuickViewBase içinde eksik seçim uyarısı ve seçim sonrası ?variant senkronu çalışır", () => {
    const onSelectedVariantChange = vi.fn();
    const driver = createComponentDriver(ProductQuickViewBase, {
      product: cokBedenUrun,
      images: ["https://cdn.vixrex.com/p/keten.webp"],
      productUrl: "/v/ornek-butik/urun/keten-gomlek",
      storeName: "Örnek Butik",
      storeSlug: "ornek-butik",
      productSlug: "keten-gomlek",
      whatsappBaseUrl: "https://wa.me/905551112233",
      onSelectedVariantChange,
      onClose: vi.fn(),
    });

    const waLink = driver.findAll((el) => el.type === "a" && elementText(el).includes("WhatsApp"))[0];
    const waEvent = makeFakeClickEvent();
    (waLink!.props.onClick as (e: unknown) => void)(waEvent);
    driver.render();
    expect(waEvent.defaultPrevented).toBe(true);
    expect(driver.findAll((el) => el.props.role === "alert").map(elementText)).toContain(
      "Lütfen beden seçin",
    );

    const xlBtn = driver.findAll((el) => el.type === "button" && elementText(el) === "XL")[0];
    (xlBtn!.props.onClick as () => void)();
    driver.render();
    const detailLink = driver.findAll(
      (el) => el.type === "a" && elementText(el).includes("Ürün Sayfası"),
    )[0];
    expect(detailLink?.props.href).toBe("/v/ornek-butik/urun/keten-gomlek?variant=v-xl");
    expect(driver.findAll((el) => el.props.role === "alert")).toHaveLength(0);
  });

  it("tüm bedenleri 0 stoklu üründe hiçbir beden seçilemez ve Tükendi görünür", () => {
    const tukenmisUrun: RichProductItem = {
      ...cokBedenUrun,
      id: "urun-tukenmis",
      stockQuantity: 0,
      variants: [
        { id: "t-l", options: { size: "L" }, stockQuantity: 0, stockStatus: "Tükendi" },
        { id: "t-xl", options: { size: "XL" }, stockQuantity: 0, stockStatus: "Tükendi" },
      ],
    };

    const driver = createComponentDriver(ProductDetailExperienceBase, {
      product: tukenmisUrun,
      images: ["https://cdn.vixrex.com/p/keten.webp"],
      storeName: "Örnek Butik",
      storeSlug: "ornek-butik",
      storeUrl: "/v/ornek-butik",
      productSlug: "keten-gomlek",
      detailFacts: [],
    });

    const optionButtons = driver.findAll(
      (el) =>
        el.type === "button" &&
        "aria-pressed" in el.props &&
        (elementText(el) === "L" || elementText(el) === "XL"),
    );
    expect(optionButtons).toHaveLength(2);
    expect(optionButtons.every((b) => b.props.disabled === true)).toBe(true);
    expect(
      driver.findAll((el) => el.type === "button" && elementText(el) === "Tükendi"),
    ).toHaveLength(1);
  });

  it("çapraz renk/beden geçişinde Siyah+L seçiliyken Beyaz tıklanabilir ve uyumsuz L temizlenir; bedensiz üründe Lütfen seçenek belirleyin uyarısı çıkar", () => {
    const caprazVaryantlar = [
      { id: "siyah-l", options: { color: "Siyah", size: "L" }, stockQuantity: 4 },
      { id: "beyaz-m", options: { color: "Beyaz", size: "M" }, stockQuantity: 3 },
      { id: "beyaz-s", options: { color: "Beyaz", size: "S" }, stockQuantity: 2 },
    ];
    expect(
      variantOptionCanBeSelected(caprazVaryantlar, { color: "Siyah", size: "L" }, "color", "Beyaz", 0, "fashion"),
    ).toBe(true);
    expect(
      nextSelectedVariantOptions(caprazVaryantlar, { color: "Siyah", size: "L" }, "color", "Beyaz"),
    ).toEqual({ color: "Beyaz" });
    expect(
      resolveVariantSelectionPrompt(
        [{ key: "color", label: "Renk", values: ["Siyah", "Beyaz"] }],
        {},
      ),
    ).toBe("Lütfen seçenek belirleyin");

    const tekRenkliBedensizUrun: RichProductItem = {
      id: "urun-renkli",
      slug: "deri-canta",
      name: "Deri Çanta",
      priceAmount: 900,
      stockQuantity: 6,
      variants: [
        { id: "r-siyah", options: { color: "Siyah" }, stockQuantity: 3 },
        { id: "r-beyaz", options: { color: "Beyaz" }, stockQuantity: 3 },
      ],
      metadata: { schemaVersion: 1, itemKind: "physical", templateKey: "fashion" },
    };

    const driver = createComponentDriver(ProductDetailExperienceBase, {
      product: tekRenkliBedensizUrun,
      images: ["https://cdn.vixrex.com/p/canta.webp"],
      storeName: "Örnek Butik",
      storeSlug: "ornek-butik",
      storeUrl: "/v/ornek-butik",
      productSlug: "deri-canta",
      detailFacts: [],
    });

    const ayirtBtn = driver.findAll(
      (el) => el.type === "button" && elementText(el).includes("Rafta Ayırt"),
    )[0];
    (ayirtBtn!.props.onClick as (e: unknown) => void)(makeFakeClickEvent());
    driver.render();
    const alerts = driver.findAll((el) => el.props.role === "alert").map(elementText);
    expect(alerts.length).toBeGreaterThanOrEqual(2);
    expect(alerts.every((txt) => txt === "Lütfen seçenek belirleyin")).toBe(true);
  });

  it("tek varyantlı üründe hızlı önizleme ve WhatsApp bağlantısı ?variant= üretmez; çoklu varyantta seçili varyant ID ekler", () => {
    const tekVaryantliUrun: RichProductItem = {
      id: "urun-tek-v",
      slug: "keten-mendil",
      name: "Keten Mendil",
      priceAmount: 350,
      stockQuantity: 4,
      variants: [{ id: "v-standart", options: { size: "Standart" }, stockQuantity: 4 }],
      metadata: { schemaVersion: 1, itemKind: "physical", templateKey: "fashion" },
    };

    const tekDriver = createComponentDriver(ProductQuickViewBase, {
      product: tekVaryantliUrun,
      images: ["https://cdn.vixrex.com/p/mendil.webp"],
      productUrl: "/v/ornek-butik/urun/keten-mendil",
      storeName: "Örnek Butik",
      storeSlug: "ornek-butik",
      productSlug: "keten-mendil",
      onClose: () => {},
    });
    const tekDetayLink = tekDriver.findAll(
      (el) => el.type === "a" && String(el.props.href || "").includes("/urun/keten-mendil"),
    )[0];
    expect(tekDetayLink?.props.href).toBe("/v/ornek-butik/urun/keten-mendil");

    const tekWa = whatsappWithVariantSelection(
      "https://wa.me/905551112233?text=" +
        encodeURIComponent("Merhaba\nÜrün: https://vixrex.com/v/ornek-butik/urun/keten-mendil"),
      "Beden: Standart",
      null,
    );
    expect(new URL(tekWa!).searchParams.get("text")).not.toContain("?variant=");

    const cokluWa = whatsappWithVariantSelection(
      "https://wa.me/905551112233?text=" +
        encodeURIComponent("Merhaba\nÜrün: https://vixrex.com/v/ornek-butik/urun/keten-gomlek"),
      "Beden: XL",
      "v-xl",
    );
    expect(new URL(cokluWa!).searchParams.get("text")).toContain(
      "Ürün: https://vixrex.com/v/ornek-butik/urun/keten-gomlek?variant=v-xl",
    );
  });
});

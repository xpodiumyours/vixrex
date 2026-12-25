import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
  supabaseRpc: vi.fn(),
  getUreticiMarkaDetayi: vi.fn(),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: mocks.supabaseRpc,
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
    },
  },
}));

vi.mock("@/lib/ureticiDijitalIzDizini", () => ({
  getUreticiMarkaDetayi: mocks.getUreticiMarkaDetayi,
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/v/ornek-magaza",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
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
  default: (props: { href: string; className?: string; children?: unknown }) =>
    createElement("a", { href: props.href, className: props.className }, props.children as never),
}));

import { verifyBotToken } from "@/lib/recaptchaServer";
import { taslakSluginiYenileVeGorselEsitle } from "@/lib/taslakSlugYenile";
import { RecaptchaProvider } from "@/components/recaptcha/RecaptchaProvider";
import { VitrinSubpageHeader } from "@/components/VitrinSubpageHeader";
import ProductDetailExperienceBase from "@/components/ProductDetailExperienceBase";
import { ProductLocationPanel } from "@/components/ProductSurfaceShared";
import VitrinProfileView from "@/app/v/[slug]/VitrinProfileView";
import OwnerEditorBar from "@/app/v/[slug]/components/OwnerEditorBar";
import { VitrinKarti } from "@/components/kesfet/VitrinKarti";
import UreticiMarkaPage from "@/app/(site)/marka/[markaSlug]/page";
import { vitrinGorunum } from "@/lib/vitrinGorunum";

describe("Dalga 1 — Bot kalkanı çift mod ve fail-closed sözleşmesi", () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.unstubAllEnvs();
  });

  it("TURNSTILE_SECRET_KEY + RECAPTCHA_SECRET_KEY varken NEXT_PUBLIC_TURNSTILE_SITE_KEY yoksa Google reCAPTCHA v3 doğrular", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "ts-secret");
    vi.stubEnv("RECAPTCHA_SECRET_KEY", "rc-secret");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");

    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ success: true, score: 0.9, action: "booking_create" }), { status: 200 }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await verifyBotToken("rc-token-1", "booking_create");
    expect(result).toEqual({ success: true, score: 0.9, action: "booking_create" });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://www.google.com/recaptcha/api/siteverify",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("NEXT_PUBLIC_TURNSTILE_SITE_KEY ve TURNSTILE_SECRET_KEY aktifken yalnızca Turnstile doğrular ve geçersizde fail-closed reddeder", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "ts-secret");
    vi.stubEnv("RECAPTCHA_SECRET_KEY", "rc-secret");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0x4AAAAAAA_test");

    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ success: false, "error-codes": ["invalid-input-response"] }), { status: 200 }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await verifyBotToken("bad-token", "booking_create");
    expect(result.success).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("boş veya beyaz boşluk token/action için dış istek atmadan fail-closed reddeder", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "ts-secret");
    vi.stubEnv("RECAPTCHA_SECRET_KEY", "rc-secret");
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const emptyToken = await verifyBotToken("   ", "booking_create");
    const emptyAction = await verifyBotToken("some-token", " ");

    expect(emptyToken).toEqual({ success: false, error: "Token and action are required" });
    expect(emptyAction).toEqual({ success: false, error: "Token and action are required" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("RecaptchaProvider Turnstile ve reCAPTCHA modlarında doğru kapsayıcıyı üretir, anahtarsız modda ek DOM eklemez", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0x4AAAAAAA_test");
    vi.stubEnv("NEXT_PUBLIC_RECAPTCHA_SITE_KEY", "6Le_test");
    const turnstileHtml = renderToStaticMarkup(
      createElement(RecaptchaProvider, null, createElement("span", null, "içerik")),
    );
    expect(turnstileHtml).toContain("bottom-4");
    expect(turnstileHtml).toContain("right-4");
    expect(turnstileHtml).toContain("z-50");
    expect(turnstileHtml).toContain("pointer-events:auto");
    expect(turnstileHtml).not.toContain("pointer-events:none");
    expect(turnstileHtml).toContain("içerik");

    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_RECAPTCHA_SITE_KEY", "6Le_test");
    const recaptchaHtml = renderToStaticMarkup(
      createElement(RecaptchaProvider, null, createElement("span", null, "içerik")),
    );
    expect(recaptchaHtml).toBe("<span>içerik</span>");

    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_RECAPTCHA_SITE_KEY", "");
    const bosHtml = renderToStaticMarkup(
      createElement(RecaptchaProvider, null, createElement("span", null, "içerik")),
    );
    expect(bosHtml).toBe("<span>içerik</span>");
  });
});

describe("Dalga 1 — taslakSlugYenile appointments ve store_articles tutarlılığı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("store_articles rehber yazısı slug yenilemeyi bloke etmez; stores güncellenince appointments ve store_articles store_slug taşınır", async () => {
    const updateCalls: Array<{ table: string; payload: unknown; col: string; val: unknown }> = [];
    const checkedTables: string[] = [];

    const adminMock = {
      from: (table: string) => ({
        select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
          if (opts?.head) {
            checkedTables.push(table);
            return {
              eq: async () => ({ count: 0, error: null }),
            };
          }
          if (table === "stores") {
            return {
              eq: (col: string, val: unknown) => {
                if (col === "id" && val === "store-1") {
                  return {
                    maybeSingle: async () => ({
                      data: {
                        id: "store-1",
                        slug: "taslak-123",
                        name: "Yıldız Butik",
                        edit_token: "edit-tok",
                        user_id: null,
                        is_demo: false,
                        shelf_image_url: null,
                      },
                      error: null,
                    }),
                  };
                }
                return {
                  neq: () => ({
                    maybeSingle: async () => ({ data: null, error: null }),
                  }),
                  maybeSingle: async () => ({ data: null, error: null }),
                };
              },
            };
          }
          if (table === "deleted_store_slugs") {
            return {
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            };
          }
          return {
            eq: async () => ({ data: [], error: null }),
          };
        },
        update: (payload: unknown) => ({
          eq: (col: string, val: unknown) => {
            updateCalls.push({ table, payload, col, val });
            if (table === "stores" && col === "id") {
              return {
                eq: async () => ({ error: null }),
              };
            }
            return Promise.resolve({ error: null });
          },
        }),
      }),
    };

    mocks.getSupabaseAdmin.mockReturnValue(adminMock);

    const sonuc = await taslakSluginiYenileVeGorselEsitle("store-1", "taslak-123");

    expect(sonuc).toEqual({ yeniSlug: "yildiz-butik", editToken: "edit-tok", userId: null });
    expect(checkedTables).toEqual(["store_instagram_connections", "store_instagram_imports"]);
    expect(checkedTables).not.toContain("store_articles");
    expect(updateCalls).toEqual(
      expect.arrayContaining([
        { table: "appointments", payload: { store_slug: "yildiz-butik" }, col: "store_slug", val: "taslak-123" },
        { table: "store_articles", payload: { store_slug: "yildiz-butik" }, col: "store_slug", val: "taslak-123" },
      ]),
    );
  });

  it("negatif: ENGELLEYICI_TABLOLAR doluysa veya stores güncellemesi hata verirse null döner", async () => {
    const adminBlocked = {
      from: (table: string) => ({
        select: (_cols: string, opts?: { head?: boolean }) => {
          if (opts?.head) {
            return {
              eq: async () => ({ count: table === "store_instagram_connections" ? 1 : 0, error: null }),
            };
          }
          return {
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "store-2",
                  slug: "taslak-456",
                  name: "Deneme Mağaza",
                  edit_token: "tok",
                  user_id: null,
                  is_demo: false,
                  shelf_image_url: null,
                },
                error: null,
              }),
            }),
          };
        },
      }),
    };
    mocks.getSupabaseAdmin.mockReturnValue(adminBlocked);
    await expect(taslakSluginiYenileVeGorselEsitle("store-2", "taslak-456")).resolves.toBeNull();
  });
});

describe("Dalga 1 — Fiziksel mağaza sıcak satış ve DESIGN.md uyumu", () => {
  it("vitrin, ürün detayı, konum paneli ve keşfet kartında pazaryeri/hizmet/hazır şablon kalıntıları yoktur", () => {
    const vitrinHtml = renderToStaticMarkup(
      createElement(VitrinProfileView, {
        storeName: "Kadıköy Butik",
        storeSlug: "kadikoy-butik",
        kategori: "Giyim",
        businessType: "Butik",
        status: "Açık",
        logoUrl: null,
        heroImage: "",
        description: "Fiziksel mağaza vitrini",
        corporateBio: null,
        address: "Moda Cad. No: 12, Kadıköy",
        workingHoursToday: null,
        workingHoursWeek: [],
        googleBusinessLink: null,
        publicUrl: "https://vixrex.com/v/kadikoy-butik",
        whatsappUrl: "https://wa.me/905551112233",
        instagramUrl: null,
        mapsUrl: "https://www.google.com/maps/search/?api=1&query=Kadikoy",
        mapsEmbedUrl: null,
        profile: {
          id: "giyim",
          label: "Giyim",
          family: "product",
          sectionTitle: "Ürünler",
          ctaLabel: "Ürün Sor",
          primaryActions: [],
        },
        collections: [],
        productCount: 1,
        isServiceStore: true,
        sectionVisibility: null,
        provinceName: "İstanbul",
        districtName: "Kadıköy",
        neighborhoodName: "Moda",
        galleryItems: [],
        marketplaceLinks: [{ id: "ml-1", platform: "Trendyol", url: "https://trendyol.com/x" }],
        articles: [],
        faqItems: [{ id: "faq-1", question: "Nasıl ayırtılır?", answer: "2 saat rafta ayrılır." }],
        catalog: createElement("div", null, "Katalog"),
      }),
    );

    expect(vitrinHtml).toContain("bg-[#050B1A]");
    expect(vitrinHtml).toContain("vixrex_v_crystal_mascot.webp");
    expect(vitrinHtml).toContain("Vixrex");
    expect(vitrinHtml).not.toContain("Pazaryeri");
    expect(vitrinHtml).not.toContain("Trendyol");
    expect(vitrinHtml).not.toContain("Tüm Hizmetler");
    expect(vitrinHtml).not.toContain("Sipariş, stok ve mağaza ziyareti");

    const kartHtml = renderToStaticMarkup(
      createElement(VitrinKarti, {
        vitrin: {
          slug: "kiralik-giyim",
          ad: "Örnek Giyim",
          aciklama: "Mağaza",
          kategoriEtiketi: "Giyim",
          kategoriKimligi: "giyim",
          kapakUrl: null,
          konum: "Kadıköy",
          kiralikMi: true,
          acikMi: true,
          urunSayisi: 5,
          urunAdlari: ["Gömlek"],
          whatsapp: null,
          guncellemeZamani: null,
          puan: null,
        },
      }),
    );
    expect(kartHtml).not.toContain("HAZIR ŞABLON");
    expect(kartHtml).not.toContain("Sektöre özel hazır şablon");

    const detayHtml = renderToStaticMarkup(
      createElement(ProductDetailExperienceBase, {
        product: {
          id: "p-1",
          slug: "keten-gomlek",
          name: "Keten Gömlek",
          priceAmount: 650,
          stockQuantity: 3,
          imageUrls: [],
          metadata: { schemaVersion: 1, itemKind: "service", templateKey: "service" },
          variants: [],
        },
        images: [],
        storeName: "Kadıköy Butik",
        storeSlug: "kadikoy-butik",
        storeUrl: "/v/kadikoy-butik",
        productSlug: "keten-gomlek",
        detailFacts: [],
        whatsappUrl: "https://wa.me/905551112233",
      }),
    );
    expect(detayHtml).toContain("vixrex_v_crystal_mascot.webp");
    expect(detayHtml).toContain("Vixrex");
    expect(detayHtml).not.toContain("Hizmet görseli bekleniyor");
    expect(detayHtml).toContain("Ürün görseli bekleniyor");
    expect(detayHtml).toContain("Rafta Ayırt");

    const konumHtml = renderToStaticMarkup(
      createElement(ProductLocationPanel, {
        isService: true,
        storeLocationLabel: "",
        storeAddress: "",
      }),
    );
    expect(konumHtml).toContain("Bu ürün için konum bilgisi eklenmemiş.");
    expect(konumHtml).not.toContain("hizmet için konum");

    const altSayfaBaslikHtml = renderToStaticMarkup(
      createElement(VitrinSubpageHeader, {
        storeName: "Kadıköy Butik",
        storeSlug: "kadikoy-butik",
        sectionLabel: "Yazılar",
      }),
    );
    expect(altSayfaBaslikHtml).toContain("vixrex_v_crystal_mascot.webp");
    expect(altSayfaBaslikHtml).toContain("Vixrex");
  });

  it("DESIGN.md: marka sayfası çiğ bg-white kutu taşımaz; vitrinGorunum ve OwnerEditorBar #147DFF kullanır", async () => {
    mocks.getUreticiMarkaDetayi.mockResolvedValue({
      markaSlug: "alize",
      markaAdi: "Alize",
      resmiSiteUrl: "https://alize.gen.tr",
      magazaSayisi: 1,
      ilceSayisi: 1,
      urunSayisi: 1,
      ilceDagilimi: [
        {
          ilceSlug: "kadikoy",
          ilceAdi: "Kadıköy",
          ilAdi: "İstanbul",
          yerelHref: "/kesfet/yerel/kadikoy/alize",
          magazaSayisi: 1,
          urunSayisi: 1,
        },
      ],
      satisNoktalari: [
        {
          storeId: "s-1",
          magazaAdi: "Örnek Yün",
          vitrinHref: "/v/ornek-yun",
          acikAdres: "Moda Cad. No: 5",
          ilceAdi: "Kadıköy",
          ilAdi: "İstanbul",
          yerelHref: "/kesfet/yerel/kadikoy/alize",
          urunSayisi: 1,
        },
      ],
      urunGruplari: [
        {
          anahtar: "alize-puffy",
          urunAdi: "Alize Puffy",
          gorselUrl: "https://cdn.example/puffy.jpg",
          fiyatAraligiYazisi: "95,00 ₺",
          teklifler: [
            {
              urunId: "u-1",
              magazaAdi: "Örnek Yün",
              vitrinHref: "/v/ornek-yun",
              urunHref: "/v/ornek-yun/urun/alize-puffy",
              acikAdres: "Moda Cad. No: 5",
              ilceAdi: "Kadıköy",
              ilAdi: "İstanbul",
              fiyat: 95,
              fiyatYazisi: "95,00 ₺",
              raftaHazirMi: true,
              durumEtiketi: "Mağazada Rafta Hazır",
            },
          ],
        },
      ],
    });

    const markaHtml = renderToStaticMarkup(
      await UreticiMarkaPage({ params: Promise.resolve({ markaSlug: "alize" }) }),
    );
    expect(markaHtml).not.toContain("bg-white p-2");
    expect(markaHtml).toContain("bg-lp-surface p-2");

    expect(vitrinGorunum.rozet.gorsel).toContain("#147DFF");
    expect(vitrinGorunum.buton.ana).toContain("#147DFF");
    expect(vitrinGorunum.rozet.gorsel).not.toContain("bg-red-600");
    expect(vitrinGorunum.buton.ana).not.toContain("bg-blue-600");

    const barHtml = renderToStaticMarkup(
      createElement(OwnerEditorBar, {
        kaydediliyor: false,
        panelAcik: false,
        yayinlaniyor: false,
        yasalOnayli: true,
        onOnizleme: () => {},
        onAyarlar: () => {},
        onYayinla: () => {},
        onYasalOnayGerek: () => {},
      }),
    );
    expect(barHtml).toContain("bg-[#050B1A]");
    expect(barHtml).toContain("bg-[#147DFF]");
    expect(barHtml).not.toContain("bg-blue-600");
  });
});

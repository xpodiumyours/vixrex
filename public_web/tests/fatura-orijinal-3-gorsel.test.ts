import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FATURA_MAKS_RESMI_GORSEL } from "@/lib/productImagePolicy";
import {
  GOOGLE_FATURA_URUN_KARTI_SEMASI,
  googleFaturaInteractionDurumOku,
  googleFaturaUrunKartiIstemi,
} from "@/lib/faturaPriz";
import { arkaPlanFaturaSonucunuAl, googleKartlariniSatirlaraCevir } from "@/lib/faturaArkaPlanIslemi";
import { indirUrunGorselBayti } from "@/lib/urunGorselIndir";
import { eslesmeyenSatir, siteKartiniUygula } from "@/lib/faturaEslestir";
import { faturaKatalogMetadatasi } from "@/lib/faturaUrunIcerigi";
import { faturaUrunGorselleriniAktar } from "@/lib/faturaUrunHazirlama";
import { kaynakGorseliniDogrula, kaynakGorselleriniHazirla } from "@/lib/faturaGorsel";
import { islemiYukle } from "@/lib/faturaIslemOku";
import type { DogrulanmisSatir } from "@/lib/faturaUrunBaglantisi";
import type { HazirUrunGirdisi } from "@/lib/productIntake";

const hookState = vi.hoisted(() => ({
  mode: "passthrough" as "passthrough" | "ssr-overrides" | "stateful",
  index: 0,
  values: {} as Record<number, unknown>,
  effects: [] as Array<() => void | (() => void)>,
  cleanups: [] as Array<() => void>,
  yetki: vi.fn(),
  rpc: vi.fn(),
  is: vi.fn(),
  satir: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      if (hookState.mode === "ssr-overrides") {
        const idx = hookState.index++;
        return actual.useState(
          Object.hasOwn(hookState.values, idx) ? hookState.values[idx] : initial,
        );
      }
      if (hookState.mode !== "stateful") return actual.useState(initial);
      const idx = hookState.index++;
      if (!Object.hasOwn(hookState.values, idx)) {
        hookState.values[idx] =
          typeof initial === "function" ? (initial as () => unknown)() : initial;
      }
      const setter = (next: unknown) => {
        hookState.values[idx] =
          typeof next === "function"
            ? (next as (prev: unknown) => unknown)(hookState.values[idx])
            : next;
      };
      return [hookState.values[idx], setter];
    },
    useEffect(effect: () => void | (() => void), deps?: unknown[]) {
      if (hookState.mode !== "stateful") return actual.useEffect(effect, deps);
      hookState.effects.push(effect);
    },
  };
});

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/v/titiz-magaza",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
      className: String(props.className ?? ""),
      ...(props.onError ? { onError: props.onError } : {}),
      ...(props.style ? { style: props.style } : {}),
    }),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    rpc: hookState.rpc,
    from: (tablo: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () =>
            tablo === "stores" ? hookState.is() : hookState.satir(),
          eq: () => ({
            maybeSingle: async () =>
              tablo === "invoice_jobs" ? hookState.is() : hookState.satir(),
          }),
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/faturaYetki", () => ({ sahipYetkisi: hookState.yetki }));

import { POST as faturaSatirDuzeltPost } from "@/app/api/fatura-satir-duzelt/route";
import ProductCatalog from "@/app/v/[slug]/ProductCatalog";
import ProductQuickView from "@/components/ProductQuickViewBase";
import ProductDetailExperience from "@/components/ProductDetailExperienceBase";
import { FaturaKartGorseli } from "@/components/owner/FaturaKartGorseli";
import { FaturaDetayCekmecesi } from "@/components/owner/FaturaDetayCekmecesi";
import InvoiceToProducts from "@/components/owner/InvoiceToProducts";
import type { FaturaSatiri } from "@/components/owner/faturaTezgahYardimcilari";

const resolveHost = async () => ["8.8.8.8"];

type ElementNode = ReactElement<Record<string, unknown>>;

function collectElements(node: ReactNode, out: ElementNode[] = []): ElementNode[] {
  if (!node || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
    return out;
  }
  if (Array.isArray(node)) {
    for (const child of node) collectElements(child, out);
    return out;
  }
  if (isValidElement(node)) {
    const el = node as ElementNode;
    if (typeof el.type === "function") {
      const rendered = (el.type as (props: Record<string, unknown>) => ReactNode)(el.props);
      collectElements(rendered, out);
    } else {
      out.push(el);
      collectElements(el.props.children as ReactNode, out);
    }
  }
  return out;
}

function resetStatefulHooks() {
  for (const cleanup of hookState.cleanups) cleanup();
  hookState.cleanups = [];
  hookState.mode = "stateful";
  hookState.index = 0;
  hookState.values = {};
  hookState.effects = [];
}

function renderStateful<P extends Record<string, unknown>>(
  comp: (props: P) => ReactNode,
  props: P,
): ElementNode[] {
  let tree: ReactNode = null;
  for (let pass = 0; pass < 4; pass += 1) {
    const prevSnapshot = JSON.stringify(hookState.values);
    hookState.index = 0;
    hookState.effects = [];
    tree = comp(props);
    if (JSON.stringify(hookState.values) === prevSnapshot) break;
  }
  for (const cleanup of hookState.cleanups) cleanup();
  hookState.cleanups = [];
  for (const effect of hookState.effects) {
    const c = effect();
    if (typeof c === "function") hookState.cleanups.push(c);
  }
  return collectElements(tree);
}

afterEach(() => {
  for (const cleanup of hookState.cleanups) cleanup();
  hookState.cleanups = [];
  hookState.mode = "passthrough";
  hookState.index = 0;
  hookState.values = {};
  hookState.effects = [];
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function ornekUrunPng(genislik: number, yukseklik: number): Promise<Buffer> {
  const ham = Buffer.alloc(genislik * yukseklik * 4, 0);
  const xBas = Math.floor(genislik * 0.25);
  const xBit = Math.floor(genislik * 0.75);
  const yBas = Math.floor(yukseklik * 0.25);
  const yBit = Math.floor(yukseklik * 0.75);
  for (let y = yBas; y < yBit; y += 1) {
    for (let x = xBas; x < xBit; x += 1) {
      const i = (y * genislik + x) * 4;
      ham[i] = 32;
      ham[i + 1] = 140;
      ham[i + 2] = 220;
      ham[i + 3] = 255;
    }
  }
  return sharp(ham, { raw: { width: genislik, height: yukseklik, channels: 4 } })
    .png()
    .toBuffer();
}

function sahteDepo() {
  const yuklenen: Array<{ yol: string; bayt: Uint8Array }> = [];
  return {
    yuklenen,
    admin: {
      storage: {
        from: () => ({
          upload: async (yol: string, bayt: Uint8Array) => {
            yuklenen.push({ yol, bayt });
            return { error: null };
          },
          getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://cdn.vixrex.com/${yol}` } }),
        }),
      },
    },
  };
}

describe("Resmi ürün sayfası 1-3 orijinal görsel akışı ve zemin yaması yasağı", () => {
  it("faturaPriz şemasında image_surface_color yoktur; 1-3 görseli orijinal korur, 4 görseli 3 ile sınırlar, 0 görselli satırı eksik bırakır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "x");
    expect(FATURA_MAKS_RESMI_GORSEL).toBe(3);
    const itemSchema = GOOGLE_FATURA_URUN_KARTI_SEMASI.properties.items.items;
    expect(itemSchema.required).not.toContain("image_surface_color");
    expect(itemSchema.properties).not.toHaveProperty("image_surface_color");

    const istem = googleFaturaUrunKartiIstemi();
    expect(istem).toContain("1 gerçek ürün fotoğrafı varsa o 1 fotoğrafı");
    expect(istem).toContain("en fazla 3 farklı ürün açısı fotoğrafını");
    expect(istem).not.toContain("image_surface_color");

    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_titiz_1_3",
          status: "completed",
          model: "gemini-4-hydrogen",
          usage: { total_input_tokens: 1000, total_output_tokens: 500, total_tokens: 1500 },
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                subtotal_amount: 1200,
                vat_amount: 240,
                total_amount: 1440,
                items: [
                  {
                    row_id: "1",
                    title: "Titiz Quick Matara 700 ml",
                    brand: "Titiz",
                    model: "TP-697",
                    barcode: "8697425886979",
                    variant: "Şeffaf Mavi",
                    size: "700 ml",
                    quantity: 12,
                    unit: "adet",
                    unit_price: 75,
                    category: "Mutfak Gereçleri",
                    short_description: "Pratik kapaklı su matarası",
                    official_domain: "titizplastik.com",
                    official_product_url: "https://www.titizplastik.com/tr/urun/quick-matara-700-ml",
                    selected_image_url: "https://www.titizplastik.com/uploads/tp-697-1.png?kirp=ok",
                    image_urls: [
                      "https://www.titizplastik.com/uploads/tp-697-1.png?kirp=ok",
                      "https://www.titizplastik.com/uploads/tp-697-2.png",
                      "https://www.titizplastik.com/uploads/tp-697-3.png",
                      "https://www.titizplastik.com/uploads/tp-697-4-fazla.png",
                    ],
                  },
                  {
                    row_id: "2",
                    title: "Titiz Tek Fotoğraflı Süzgeç",
                    brand: "Titiz",
                    model: "TP-102",
                    barcode: null,
                    variant: null,
                    size: null,
                    quantity: 6,
                    unit: "adet",
                    unit_price: 50,
                    category: "Mutfak Gereçleri",
                    short_description: "Tek fotoğraflı resmî ürün",
                    official_domain: "titizplastik.com",
                    official_product_url: "https://www.titizplastik.com/tr/urun/suzgec-102",
                    selected_image_url: "https://www.titizplastik.com/uploads/tp-102.png",
                    image_urls: ["https://www.titizplastik.com/uploads/tp-102.png"],
                  },
                  {
                    row_id: "3",
                    title: "Görseli Bulunamayan Ürün",
                    brand: "Titiz",
                    model: "TP-000",
                    barcode: null,
                    variant: null,
                    size: null,
                    quantity: 1,
                    unit: "adet",
                    unit_price: 100,
                    category: "Mutfak Gereçleri",
                    short_description: null,
                    official_domain: "titizplastik.com",
                    official_product_url: "https://www.titizplastik.com/tr/urun/gorselsiz-000",
                    selected_image_url: null,
                    image_urls: [],
                  },
                ],
              }),
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const durum = await googleFaturaInteractionDurumOku("int_titiz_1_3", fetcher);
    expect(durum.durum).toBe("completed");
    if (durum.durum !== "completed") return;

    expect(durum.kartlar[0].image_urls).toEqual([
      "https://www.titizplastik.com/uploads/tp-697-1.png?kirp=ok",
      "https://www.titizplastik.com/uploads/tp-697-2.png",
      "https://www.titizplastik.com/uploads/tp-697-3.png",
    ]);
    expect("image_surface_color" in durum.kartlar[0]).toBe(false);
    expect(durum.kartlar[1].image_urls).toEqual([
      "https://www.titizplastik.com/uploads/tp-102.png",
    ]);

    const satirlar = googleKartlariniSatirlaraCevir(durum.kartlar);
    expect(satirlar[0].sonuc).toBe("kanitli");
    expect(satirlar[0].katalog?.gorseller).toHaveLength(3);
    expect(satirlar[1].sonuc).toBe("kanitli");
    expect(satirlar[1].katalog?.gorseller).toEqual([
      "https://www.titizplastik.com/uploads/tp-102.png",
    ]);
    expect(satirlar[2].sonuc).toBe("eksik");
    expect(satirlar[2].katalog?.gorseller).toEqual([]);

    const meta = faturaKatalogMetadatasi(satirlar[0].katalog!);
    expect("imageSurfaceColor" in meta).toBe(false);
  });

  it("siteKartiniUygula ve POST /api/fatura-satir-duzelt 0 görselli satırı asla kanitli döndürmez, eksik bırakır", async () => {
    const gorselsiz = siteKartiniUygula(
      eslesmeyenSatir({
        model: "TP-000",
        ad: "Görselsiz Ürün",
        barkod: "",
        varyant: "",
        beden: "",
        adet: 2,
        alisBirimFiyat: 50,
        satirToplam: 100,
        guven: 1,
        siteEslesti: true,
        siteAd: "Görselsiz Ürün",
        siteSayfa: "https://www.titizplastik.com/tr/urun/gorselsiz-000",
        siteGorsel: "",
        siteGorseller: [],
      }),
    );
    expect(gorselsiz.sonuc).toBe("eksik");

    const jobId = "11111111-1111-4111-8111-111111111111";
    hookState.yetki.mockResolvedValue({ tamam: true, slug: "dukkan", storeId: "store-1" });
    hookState.rpc.mockResolvedValue({
      data: { success: true, sahipDurumu: null, onaySifirlandi: false },
      error: null,
    });
    hookState.is.mockResolvedValue({ data: { id: jobId, discovery_state: {} }, error: null });
    hookState.satir.mockResolvedValue({
      data: {
        id: "line-0-img",
        raw_text: "Görselsiz Ürün",
        model: "TP-000",
        product_name: "Görselsiz Ürün",
        barcode: "",
        variant_name: "",
        size_text: "",
        brand: "Titiz",
        qty: 2,
        qty_unit: "adet",
        unit_price: 50,
        line_total: 100,
        outcome: "kanitli",
        catalog_snapshot: {
          resmiAd: "Görselsiz Ürün",
          marka: "Titiz",
          dayanak: "kod",
          aciklama: "Açıklama",
          gorseller: [],
          kaynak: "https://www.titizplastik.com/tr/urun/gorselsiz-000",
        },
      },
      error: null,
    });

    const yanit = await faturaSatirDuzeltPost(
      new NextRequest("http://localhost/api/fatura-satir-duzelt", {
        method: "POST",
        body: JSON.stringify({ slug: "dukkan", islemKimligi: jobId, satirSirasi: 0 }),
      }),
    );
    const govde = await yanit.json();
    expect(yanit.status).toBe(200);
    expect(govde.satir.sonuc).toBe("eksik");
    expect(
      hookState.rpc.mock.calls.find((c) => c[0] === "replace_invoice_line")?.[1].p_line.outcome,
    ).toBe("eksik");
  });

  it("kaynakGorseliniDogrula ve kaynakGorselleriniHazirla parametreli URL'ye ekstra istek atmadan tek GET ile orijinal ham baytları R2'ye yazar; dar bütçede 1. görselle depoda kalır", async () => {
    const parametreliUrl = "https://www.titizplastik.com/Resimler/Urunler/papatya-1700.png?kirp=ok&width=600";
    const g2 = "https://www.titizplastik.com/uploads/matara-2.png";
    const g3 = "https://www.titizplastik.com/uploads/matara-3.png";
    const hamBayt1 = await ornekUrunPng(900, 900);
    const hamBayt2 = await ornekUrunPng(900, 900);
    const hamBayt3 = await ornekUrunPng(900, 900);

    const istekler: string[] = [];
    const dogrulama = await kaynakGorseliniDogrula(parametreliUrl, {
      fetcher: async (input) => {
        istekler.push(input);
        if (input === parametreliUrl) {
          return new Response(new Uint8Array(hamBayt1), { status: 200 });
        }
        return new Response("yok", { status: 404 });
      },
      resolveHost,
    });
    expect(istekler).toEqual([parametreliUrl]);
    expect(dogrulama.tamam).toBe(true);
    expect(dogrulama.genislik).toBe(900);
    expect(Buffer.from(dogrulama.bayt!).equals(hamBayt1)).toBe(true);
    expect("zeminRengi" in dogrulama).toBe(false);

    const depoTam = sahteDepo();
    const girdiTam: HazirUrunGirdisi = {
      name: "Titiz Quick Matara 700 ml",
      description: "",
      priceText: "149 TL",
      priceAmount: 149,
      imageUrls: [parametreliUrl, g2, g3],
      categoryId: "cat-1",
      brand: "Titiz",
      barcode: null,
      stockQuantity: 10,
      stockStatus: "Mevcut",
      metadata: { lunaInvoice: true },
      variants: [],
    };
    const satirTam: DogrulanmisSatir = {
      satirId: "line-1",
      sonuc: "kanitli",
      urunId: null,
      izinliGorseller: new Set([parametreliUrl, g2, g3]),
      katalog: { kaynak: "https://www.titizplastik.com/tr/urun/quick-matara-700-ml" },
      alisBirimFiyati: 75,
      varyant: "",
      beden: "700 ml",
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u === parametreliUrl) return new Response(new Uint8Array(hamBayt1), { status: 200 });
      if (u === g2) return new Response(new Uint8Array(hamBayt2), { status: 200 });
      if (u === g3) return new Response(new Uint8Array(hamBayt3), { status: 200 });
      return new Response("yok", { status: 404 });
    }) as typeof fetch);

    const tamSonuc = await faturaUrunGorselleriniAktar({
      admin: depoTam.admin as unknown as SupabaseClient,
      slug: "titiz-magaza",
      girdi: girdiTam,
      satir: satirTam,
      sonTarih: Date.now() + 120_000,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(tamSonuc.urunGorselleri).toHaveLength(3);
    expect(tamSonuc.gorselDurumu).toBe("depoda");
    expect("imageSurfaceColor" in girdiTam.metadata).toBe(false);
    expect(depoTam.yuklenen).toHaveLength(3);
    expect(Buffer.from(depoTam.yuklenen[0].bayt).equals(hamBayt1)).toBe(true);

    const depoDar = sahteDepo();
    const darHazir = await kaynakGorselleriniHazirla({
      admin: depoDar.admin,
      slug: "titiz-magaza",
      kaynakSayfa: "https://www.titizplastik.com/tr/urun/quick-matara-700-ml",
      adaylar: [parametreliUrl, g2, g3],
      sonTarih: Date.now() + 8500,
      bagimliliklar: {
        fetcher: async (input) => {
          if (input === parametreliUrl) return new Response(new Uint8Array(hamBayt1), { status: 200 });
          return new Response(new Uint8Array(hamBayt2), { status: 200 });
        },
        resolveHost,
      },
    });
    expect(darHazir.gorseller).toHaveLength(1);
    expect(darHazir.altyapiSorunu).toBe(false);
  });

  it("islemiYukle bağlı ürünün R2'deki 1-3 görselini katalog.gorseller içine taşır", async () => {
    const jobId = "22222222-2222-4222-8222-222222222222";
    const r2Gorseller = [
      "https://cdn.vixrex.com/_shared/products/fatura/u-aaa1.png",
      "https://cdn.vixrex.com/_shared/products/fatura/u-aaa2.png",
      "https://cdn.vixrex.com/_shared/products/fatura/u-aaa3.png",
    ];
    vi.stubEnv("R2_PUBLIC_URL", "https://cdn.vixrex.com");
    vi.stubEnv("NEXT_PUBLIC_R2_PUBLIC_URL", "https://cdn.vixrex.com");

    const productsSelect = vi.fn();
    const admin = {
      from: vi.fn((tablo: string) => {
        const q = {
          select: (cols: string) => {
            if (tablo === "products") productsSelect(cols);
            return q;
          },
          eq: () => q,
          in: () =>
            Promise.resolve({
              data:
                tablo === "products"
                  ? [{ id: "prod-1", image_urls: r2Gorseller }]
                  : [],
              error: null,
            }),
          order: () =>
            Promise.resolve({
              data: [
                {
                  id: "line-1",
                  line_index: 0,
                  raw_line: "Titiz Papatya Erzak Kabı 1700 ml",
                  model: "AP-9254",
                  product_name: "Titiz Papatya Erzak Kabı 1700 ml",
                  barcode: "",
                  variant_name: "",
                  size_text: "1700 ml",
                  qty: 6,
                  qty_unit: "adet",
                  unit_price: 45,
                  line_total: 270,
                  confidence: 1,
                  outcome: "kanitli",
                  brand: "Titiz",
                  warning: "",
                  product_id: "prod-1",
                  catalog_snapshot: {
                    firma: "",
                    kaynakFirma: "Titiz",
                    dayanak: "kod",
                    resmiAd: "Titiz Papatya Erzak Kabı 1700 ml",
                    marka: "Titiz",
                    aciklama: "Saklama kabı",
                    gorseller: ["https://www.titizplastik.com/old.png"],
                    gorselAdaylari: ["https://www.titizplastik.com/old.png"],
                    kaynak: "https://www.titizplastik.com/tr/urun/papatya-erzak-kabi",
                  },
                },
              ],
              error: null,
            }),
          maybeSingle: () =>
            Promise.resolve({
              data: {
                id: jobId,
                status: "eslestirme",
                supplier_site: "",
                document_adet: 6,
                document_total: 270,
                document_type: "fatura",
              },
              error: null,
            }),
        };
        return q;
      }),
    } as unknown as SupabaseClient;

    const yuklenen = await islemiYukle(admin, "store-1", jobId);
    expect(productsSelect).toHaveBeenCalledWith("id,image_urls");
    expect(yuklenen?.satirlar[0].gorsel).toBe(r2Gorseller[0]);
    expect(yuklenen?.satirlar[0].katalog?.gorseller).toEqual(r2Gorseller);
  });

  it("FaturaKartGorseli, FaturaDetayCekmecesi, InvoiceToProducts, Vitrin, Hızlı İnceleme ve Ürün Detay 1-3 görseli rozet eşitliğiyle ve zemin boyaması olmadan sergiler", () => {
    const ucGorsel = [
      "https://cdn.vixrex.com/_shared/products/fatura/u-1.png",
      "https://cdn.vixrex.com/_shared/products/fatura/u-2.png",
      "https://cdn.vixrex.com/_shared/products/fatura/u-3.png",
    ];
    const titizUrun = {
      id: "titiz-1",
      slug: "titiz-quick-matara-700-ml",
      name: "Titiz Quick Matara 700 ml",
      brand: "Titiz",
      priceAmount: 149,
      stockQuantity: 12,
      source: "invoice",
      imageUrls: ucGorsel,
      metadata: {
        itemKind: "physical" as const,
        templateKey: "generic",
        lunaInvoice: true,
      },
    };
    const gorselsizUrun = {
      id: "bos-1",
      slug: "gorselsiz-urun",
      name: "Görselsiz Ürün",
      priceAmount: 90,
      stockQuantity: 2,
      imageUrls: [],
      metadata: { itemKind: "physical" as const, templateKey: "generic" },
    };

    const katalogHtml = renderToStaticMarkup(
      createElement(ProductCatalog, {
        storeSlug: "titiz-magaza",
        storeName: "Titiz Mağaza",
        trackingEnabled: false,
        categoryMap: [],
        products: [titizUrun, gorselsizUrun],
      }),
    );
    expect(katalogHtml).toContain("1/3");
    expect(katalogHtml).toContain("bg-[#0B1730]");
    expect(katalogHtml).toContain("Ürün görseli yok");
    expect(katalogHtml).not.toContain("background-color:");

    const hizliInceleHtml = renderToStaticMarkup(
      createElement(ProductQuickView, {
        product: titizUrun,
        images: ucGorsel,
        productUrl: "/v/titiz-magaza/urun/titiz-quick-matara-700-ml",
        productSlug: "titiz-quick-matara-700-ml",
        storeName: "Titiz Mağaza",
        storeSlug: "titiz-magaza",
        onClose: () => {},
      }),
    );
    expect(hizliInceleHtml).toContain("bg-[#0B1730]");
    expect(hizliInceleHtml).not.toContain("background-color:");

    const detayHtml = renderToStaticMarkup(
      createElement(ProductDetailExperience, {
        product: titizUrun,
        images: ucGorsel,
        storeName: "Titiz Mağaza",
        storeSlug: "titiz-magaza",
        storeUrl: "/v/titiz-magaza",
        productSlug: "titiz-quick-matara-700-ml",
        detailFacts: [],
      }),
    );
    expect(detayHtml).toContain("bg-[#0B1730]");
    expect(detayHtml).not.toContain("background-color:");

    const ucGorselKartHtml = renderToStaticMarkup(
      createElement(FaturaKartGorseli, {
        src: ucGorsel[0],
        images: ucGorsel,
        alt: "Titiz Quick Matara 700 ml",
      }),
    );
    expect(ucGorselKartHtml).toContain('aria-label="Önceki fotoğraf"');
    expect(ucGorselKartHtml).toContain('aria-label="Sonraki fotoğraf"');
    expect(ucGorselKartHtml).toContain("1/3");
    expect(ucGorselKartHtml).not.toContain("background-color:");

    const tekGorselKartHtml = renderToStaticMarkup(
      createElement(FaturaKartGorseli, {
        src: ucGorsel[0],
        images: [ucGorsel[0]],
        alt: "Tek Fotoğraflı Ürün",
      }),
    );
    expect(tekGorselKartHtml).not.toContain('aria-label="Önceki fotoğraf"');
    expect(tekGorselKartHtml).not.toContain('aria-label="Sonraki fotoğraf"');
    expect(tekGorselKartHtml).not.toContain("1/1");
    expect(tekGorselKartHtml).not.toContain("background-color:");

    const temelSatir: FaturaSatiri = {
      model: "TP-697",
      ad: "Titiz Quick Matara 700 ml",
      barkod: "8697425886979",
      varyant: "",
      beden: "700 ml",
      marka: "Titiz",
      adet: 12,
      birim: "adet",
      alisBirimFiyat: 75,
      satirToplam: 900,
      guven: 1,
      sonuc: "kanitli",
      gorsel: ucGorsel[0],
      katalog: {
        firma: "",
        kaynakFirma: "Titiz",
        dayanak: "kod",
        resmiAd: "Titiz Quick Matara 700 ml",
        marka: "Titiz",
        aciklama: "Matara",
        gorseller: ucGorsel,
        gorselAdaylari: ucGorsel,
        kaynak: "https://www.titizplastik.com/tr/urun/quick-matara-700-ml",
      },
    };

    const ucGorselCekmeceHtml = renderToStaticMarkup(
      createElement(FaturaDetayCekmecesi, {
        acik: true,
        mod: "kart",
        onKapat: () => {},
        satir: temelSatir,
        gorselSayisi: 3,
      }),
    );
    expect(ucGorselCekmeceHtml).toContain('aria-label="1. fotoğrafı göster"');
    expect(ucGorselCekmeceHtml).toContain('aria-label="2. fotoğrafı göster"');
    expect(ucGorselCekmeceHtml).toContain('aria-label="3. fotoğrafı göster"');
    expect(ucGorselCekmeceHtml).toContain("3 adet");
    expect(ucGorselCekmeceHtml).toContain("bg-[#0B1730]");
    expect(ucGorselCekmeceHtml).not.toContain("background-color:");

    const esnafGorselliCekmeceHtml = renderToStaticMarkup(
      createElement(FaturaDetayCekmecesi, {
        acik: true,
        mod: "kart",
        onKapat: () => {},
        satir: {
          ...temelSatir,
          gorsel: null,
          katalog: {
            ...temelSatir.katalog!,
            gorseller: [ucGorsel[0], "https://harici.uretici.example/foto.png"],
          },
          esnafGorselleri: [ucGorsel[1]],
        },
        gorselSayisi: 9,
      }),
    );
    expect(esnafGorselliCekmeceHtml).toContain("2 adet");
    expect(esnafGorselliCekmeceHtml).toContain('aria-label="1. fotoğrafı göster"');
    expect(esnafGorselliCekmeceHtml).toContain('aria-label="2. fotoğrafı göster"');
    expect(esnafGorselliCekmeceHtml).not.toContain('aria-label="3. fotoğrafı göster"');

    const tekGorselCekmeceHtml = renderToStaticMarkup(
      createElement(FaturaDetayCekmecesi, {
        acik: true,
        mod: "kart",
        onKapat: () => {},
        satir: {
          ...temelSatir,
          katalog: {
            ...temelSatir.katalog!,
            gorseller: [ucGorsel[0]],
            gorselAdaylari: [ucGorsel[0]],
          },
        },
        gorselSayisi: 1,
      }),
    );
    expect(tekGorselCekmeceHtml).not.toContain('aria-label="1. fotoğrafı göster"');
    expect(tekGorselCekmeceHtml).not.toContain("background-color:");

    const karmaSatir = {
      ...temelSatir,
      satisFiyati: "150",
      onayli: false,
      kategoriId: "kat-1",
      stok: "12",
      stokOnaylandi: true,
      esnafGorselleri: [] as string[],
      katalog: {
        ...temelSatir.katalog!,
        gorseller: [ucGorsel[0], "https://harici.uretici.example/ek-2.png"],
      },
    };
    hookState.mode = "ssr-overrides";
    hookState.index = 0;
    hookState.values = {
      0: "urunler",
      1: { satirlar: [karmaSatir], belgeAdedi: 12, belgeToplami: 900, tedarikci: "" },
      2: [karmaSatir],
    };
    const tezgahHtml = renderToStaticMarkup(
      createElement(InvoiceToProducts, { storeSlug: "titiz-magaza", onUploaded: async () => {} }),
    );
    expect(tezgahHtml).toContain(ucGorsel[0]);
    expect(tezgahHtml).not.toContain("1/2");
    expect(tezgahHtml).not.toContain('aria-label="Sonraki fotoğraf"');
  });

  it("FaturaKartGorseli › / ‹ tıklamasıyla 1/3 -> 2/3 -> 3/3 geçer, onError sonrası › hatayı temizler, liste değişince 0'a sıfırlar", () => {
    const timers: Array<{ fn: () => void; ms: number; id: number }> = [];
    let nextId = 1;
    globalThis.window = {
      setTimeout: (fn: () => void, ms: number) => {
        const id = nextId++;
        timers.push({ fn, ms, id });
        return id;
      },
      clearTimeout: () => {},
    } as unknown as Window & typeof globalThis;

    const ucGorsel = [
      "https://cdn.vixrex.com/_shared/products/fatura/u-1.png",
      "https://cdn.vixrex.com/_shared/products/fatura/u-2.png",
      "https://cdn.vixrex.com/_shared/products/fatura/u-3.png",
    ];
    const ikiGorselYeni = [
      "https://cdn.vixrex.com/_shared/products/fatura/yeni-1.png",
      "https://cdn.vixrex.com/_shared/products/fatura/yeni-2.png",
    ];

    resetStatefulHooks();
    let elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    expect(elemanlar.find((e) => e.type === "img")?.props.src).toBe(ucGorsel[0]);
    expect(
      elemanlar.find((e) => e.type === "span")?.props.children,
    ).toEqual([1, "/", 3]);

    const sonrakiStop = vi.fn();
    const sonrakiBtn = () =>
      elemanlar.find((e) => e.type === "button" && e.props["aria-label"] === "Sonraki fotoğraf");
    const oncekiBtn = () =>
      elemanlar.find((e) => e.type === "button" && e.props["aria-label"] === "Önceki fotoğraf");

    (sonrakiBtn()!.props.onClick as (ev: { stopPropagation: () => void }) => void)({
      stopPropagation: sonrakiStop,
    });
    expect(sonrakiStop).toHaveBeenCalledTimes(1);
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    expect(elemanlar.find((e) => e.type === "img")?.props.src).toBe(ucGorsel[1]);
    expect(
      elemanlar.find((e) => e.type === "span")?.props.children,
    ).toEqual([2, "/", 3]);

    (sonrakiBtn()!.props.onClick as (ev: { stopPropagation: () => void }) => void)({
      stopPropagation: sonrakiStop,
    });
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    expect(elemanlar.find((e) => e.type === "img")?.props.src).toBe(ucGorsel[2]);
    expect(
      elemanlar.find((e) => e.type === "span")?.props.children,
    ).toEqual([3, "/", 3]);

    const oncekiStop = vi.fn();
    (oncekiBtn()!.props.onClick as (ev: { stopPropagation: () => void }) => void)({
      stopPropagation: oncekiStop,
    });
    expect(oncekiStop).toHaveBeenCalledTimes(1);
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    expect(elemanlar.find((e) => e.type === "img")?.props.src).toBe(ucGorsel[1]);

    (oncekiBtn()!.props.onClick as (ev: { stopPropagation: () => void }) => void)({
      stopPropagation: oncekiStop,
    });
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    expect(elemanlar.find((e) => e.type === "img")?.props.src).toBe(ucGorsel[0]);

    (elemanlar.find((e) => e.type === "img")!.props.onError as () => void)();
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    expect(timers[0]?.ms).toBe(600);
    timers[0].fn();
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    expect(elemanlar.find((e) => e.type === "img")?.props.src).toBe(`${ucGorsel[0]}?_r=1`);

    (elemanlar.find((e) => e.type === "img")!.props.onError as () => void)();
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    expect(timers[1]?.ms).toBe(1500);
    timers[1].fn();
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    expect(elemanlar.find((e) => e.type === "img")?.props.src).toBe(`${ucGorsel[0]}?_r=2`);

    (elemanlar.find((e) => e.type === "img")!.props.onError as () => void)();
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    const retryBtn = elemanlar.find(
      (e) => e.type === "button" && e.props.children === "Tekrar dene",
    );
    expect(retryBtn).toBeDefined();

    (sonrakiBtn()!.props.onClick as (ev: { stopPropagation: () => void }) => void)({
      stopPropagation: sonrakiStop,
    });
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    expect(elemanlar.find((e) => e.type === "img")?.props.src).toBe(ucGorsel[1]);
    expect(
      elemanlar.find((e) => e.type === "button" && e.props.children === "Tekrar dene"),
    ).toBeUndefined();

    (elemanlar.find((e) => e.type === "img")!.props.onError as () => void)();
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    timers[2].fn();
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    (elemanlar.find((e) => e.type === "img")!.props.onError as () => void)();
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    timers[3].fn();
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    (elemanlar.find((e) => e.type === "img")!.props.onError as () => void)();
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    const retryBtnIkinci = elemanlar.find(
      (e) => e.type === "button" && e.props.children === "Tekrar dene",
    );
    expect(retryBtnIkinci).toBeDefined();
    const retryStop = vi.fn();
    (retryBtnIkinci!.props.onClick as (ev: { stopPropagation: () => void }) => void)({
      stopPropagation: retryStop,
    });
    expect(retryStop).toHaveBeenCalledTimes(1);
    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ucGorsel[0],
      images: ucGorsel,
      alt: "Matara",
    });
    expect(elemanlar.find((e) => e.type === "img")?.props.src).toBe(`${ucGorsel[1]}?_r=3`);

    elemanlar = renderStateful(FaturaKartGorseli, {
      src: ikiGorselYeni[0],
      images: ikiGorselYeni,
      alt: "Yeni Matara",
    });
    expect(elemanlar.find((e) => e.type === "img")?.props.src).toBe(ikiGorselYeni[0]);
    expect(
      elemanlar.find((e) => e.type === "span")?.props.children,
    ).toEqual([1, "/", 2]);
  });

  it("FaturaDetayCekmecesi küçük resim tıklamasında büyük görseli günceller ve satır değişince 0'a sıfırlar", () => {
    const satir1Gorseller = [
      "https://cdn.vixrex.com/_shared/products/fatura/u-1.png",
      "https://cdn.vixrex.com/_shared/products/fatura/u-2.png",
      "https://cdn.vixrex.com/_shared/products/fatura/u-3.png",
    ];
    const satir2Gorseller = [
      "https://cdn.vixrex.com/_shared/products/fatura/b-1.png",
      "https://cdn.vixrex.com/_shared/products/fatura/b-2.png",
    ];
    const satir1: FaturaSatiri = {
      model: "TP-697",
      ad: "Titiz Quick Matara 700 ml",
      barkod: "",
      varyant: "",
      beden: "700 ml",
      marka: "Titiz",
      adet: 12,
      birim: "adet",
      alisBirimFiyat: 75,
      satirToplam: 900,
      guven: 1,
      sonuc: "kanitli",
      gorsel: satir1Gorseller[0],
      katalog: {
        firma: "",
        kaynakFirma: "Titiz",
        dayanak: "kod",
        resmiAd: "Titiz Quick Matara 700 ml",
        marka: "Titiz",
        aciklama: "Matara",
        gorseller: satir1Gorseller,
        gorselAdaylari: satir1Gorseller,
        kaynak: "https://www.titizplastik.com/tr/urun/quick-matara-700-ml",
      },
    };
    const satir2: FaturaSatiri = {
      ...satir1,
      model: "TP-900",
      ad: "Titiz Saklama Kabı",
      gorsel: satir2Gorseller[0],
      katalog: {
        ...satir1.katalog!,
        resmiAd: "Titiz Saklama Kabı",
        gorseller: satir2Gorseller,
        gorselAdaylari: satir2Gorseller,
      },
    };

    resetStatefulHooks();
    let elemanlar = renderStateful(
      FaturaDetayCekmecesi as unknown as (p: Record<string, unknown>) => ReactNode,
      { acik: true, mod: "kart", onKapat: () => {}, satir: satir1 },
    );
    expect(
      elemanlar.find((e) => e.type === "img" && e.props.className === "fatura-cekmece-gorsel object-contain")?.props.src,
    ).toBe(satir1Gorseller[0]);

    const ikinciThumb = elemanlar.find(
      (e) => e.type === "button" && e.props["aria-label"] === "2. fotoğrafı göster",
    );
    expect(ikinciThumb).toBeDefined();
    (ikinciThumb!.props.onClick as () => void)();

    elemanlar = renderStateful(
      FaturaDetayCekmecesi as unknown as (p: Record<string, unknown>) => ReactNode,
      { acik: true, mod: "kart", onKapat: () => {}, satir: satir1 },
    );
    expect(
      elemanlar.find((e) => e.type === "img" && e.props.className === "fatura-cekmece-gorsel object-contain")?.props.src,
    ).toBe(satir1Gorseller[1]);
    expect(
      elemanlar.find((e) => e.type === "button" && e.props["aria-label"] === "2. fotoğrafı göster")?.props["aria-pressed"],
    ).toBe(true);

    elemanlar = renderStateful(
      FaturaDetayCekmecesi as unknown as (p: Record<string, unknown>) => ReactNode,
      { acik: true, mod: "kart", onKapat: () => {}, satir: satir2 },
    );
    expect(
      elemanlar.find((e) => e.type === "img" && e.props.className === "fatura-cekmece-gorsel object-contain")?.props.src,
    ).toBe(satir2Gorseller[0]);
    expect(
      elemanlar.find((e) => e.type === "button" && e.props["aria-label"] === "1. fotoğrafı göster")?.props["aria-pressed"],
    ).toBe(true);
  });

  it("indirUrunGorselBayti Accept başlığında image/avif istemez; kaynakGorseliniDogrula resmi AVIF baytlarını küçültmeden ve WebP'ye çevirmeden orijinal haliyle korur", async () => {
    const hamAvif = await sharp({
      create: { width: 800, height: 800, channels: 3, background: { r: 210, g: 120, b: 60 } },
    })
      .avif({ quality: 70 })
      .toBuffer();

    let gonderilenAccept = "";
    const avifUrl = "https://cdn.uretici.example/urunler/orijinal-1.avif";
    const indirme = await indirUrunGorselBayti(avifUrl, {
      fetcher: async (_input, init) => {
        const basliklar = new Headers(init?.headers);
        gonderilenAccept = basliklar.get("accept") ?? "";
        return new Response(new Uint8Array(hamAvif), {
          status: 200,
          headers: { "Content-Type": "image/avif" },
        });
      },
      resolveHost,
    });

    expect(indirme.tamam).toBe(true);
    expect(gonderilenAccept).not.toContain("image/avif");
    expect(gonderilenAccept).toContain("image/webp,image/png,image/jpeg");

    const dogrulama = await kaynakGorseliniDogrula(avifUrl, {
      fetcher: async () =>
        new Response(new Uint8Array(hamAvif), {
          status: 200,
          headers: { "Content-Type": "image/avif" },
        }),
      resolveHost,
    });
    expect(dogrulama.tamam).toBe(true);
    expect(dogrulama.tur).toBe("image/avif");
    expect(dogrulama.genislik).toBe(800);
    expect(dogrulama.yukseklik).toBe(800);
    expect(Buffer.from(dogrulama.bayt!).equals(hamAvif)).toBe(true);

    const tiffBayt = await sharp({
      create: { width: 400, height: 400, channels: 3, background: { r: 100, g: 100, b: 100 } },
    })
      .tiff()
      .toBuffer();
    const tiffSonuc = await kaynakGorseliniDogrula("https://cdn.uretici.example/eski.tiff", {
      fetcher: async () => new Response(new Uint8Array(tiffBayt), { status: 200 }),
      resolveHost,
    });
    expect(tiffSonuc).toEqual({ tamam: false, sebep: "gorsel-degil" });
  });

  it("20+ satırlı faturada url_context 20 sayfa tavanına takılıp görselsiz kalan satırları resmi previous_interaction_id devam çağrısıyla tamamlar ve tüm interaction kayıtlarını siler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-continuation-key");
    const islemId = "44444444-4444-4444-8444-444444444444";
    const storeId = "store-44";

    const ilkTurItems = Array.from({ length: 25 }, (_, i) => {
      const no = i + 1;
      const gorselliMi = no <= 19;
      return {
        row_id: String(no),
        title: `Alize Puffy El Örgü İpliği Renk ${no}`,
        brand: "Alize",
        model: `PUFFY-${no}`,
        barcode: null,
        variant: `Renk ${no}`,
        size: "100 gr",
        quantity: 5,
        unit: "adet",
        unit_price: 45,
        category: "El Örgü İpliği",
        short_description: "Yumuşak dokulu el örgü ipliği.",
        official_domain: "alize.gen.tr",
        official_product_url: gorselliMi ? `https://alize.gen.tr/urun/puffy-${no}` : null,
        selected_image_url: gorselliMi ? `https://alize.gen.tr/img/puffy-${no}-1.jpg` : null,
        image_urls: gorselliMi
          ? [
              `https://alize.gen.tr/img/puffy-${no}-1.jpg`,
              `https://alize.gen.tr/img/puffy-${no}-2.jpg`,
            ]
          : [],
      };
    });

    const ikinciTurItems = Array.from({ length: 6 }, (_, i) => {
      const no = 20 + i;
      return {
        row_id: String(no),
        title: `Alize Puffy El Örgü İpliği Renk ${no}`,
        brand: "Alize",
        model: `PUFFY-${no}`,
        barcode: null,
        variant: `Renk ${no}`,
        size: "100 gr",
        quantity: 5,
        unit: "adet",
        unit_price: 45,
        category: "El Örgü İpliği",
        short_description: "Yumuşak dokulu el örgü ipliği.",
        official_domain: "alize.gen.tr",
        official_product_url: `https://alize.gen.tr/urun/puffy-${no}`,
        selected_image_url: `https://alize.gen.tr/img/puffy-${no}-1.jpg`,
        image_urls: [
          `https://alize.gen.tr/img/puffy-${no}-1.jpg`,
          `https://alize.gen.tr/img/puffy-${no}-2.jpg`,
          `https://alize.gen.tr/img/puffy-${no}-3.jpg`,
        ],
      };
    });

    let kaydedilenDiscovery: Record<string, unknown> = {
      googleInteractionId: "int_tur_1",
      googleInteractionStatus: "in_progress",
    };
    let kaydedilenSatirlar: Array<Record<string, unknown>> = [];
    const silinenIdler: string[] = [];
    const yakalananDevamGovdeleri: Array<Record<string, unknown>> = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();

      if (method === "DELETE" && url.includes("/interactions/")) {
        silinenIdler.push((url.split("/interactions/")[1] ?? "").split("?")[0] ?? "");
        return new Response("", { status: 200 });
      }
      if (method === "POST" && /\/interactions(?:\?|$)/.test(url)) {
        yakalananDevamGovdeleri.push(
          input instanceof Request
            ? ((await input.clone().json()) as Record<string, unknown>)
            : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>),
        );
        return new Response(
          JSON.stringify({ id: "int_tur_2", status: "in_progress" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (method === "GET" && url.includes("/interactions/int_tur_1")) {
        return new Response(
          JSON.stringify({
            id: "int_tur_1",
            status: "completed",
            model: "gemini-4-hydrogen",
            usage: {
              total_input_tokens: 10_000,
              total_cached_tokens: 0,
              total_output_tokens: 3_000,
              total_tokens: 13_000,
              grounding_tool_count: [{ type: "google_search", count: 8 }],
            },
            steps: [
              {
                type: "url_context_call",
                id: "uc_1",
                arguments: {
                  urls: Array.from({ length: 20 }, (_, idx) => `https://alize.gen.tr/urun/puffy-${idx}`),
                },
              },
            ],
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  subtotal_amount: 5625,
                  vat_amount: 562.5,
                  total_amount: 6187.5,
                  items: ilkTurItems,
                }),
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (method === "GET" && url.includes("/interactions/int_tur_2")) {
        return new Response(
          JSON.stringify({
            id: "int_tur_2",
            status: "completed",
            model: "gemini-4-hydrogen",
            usage: {
              total_input_tokens: 12_000,
              total_cached_tokens: 10_000,
              total_output_tokens: 1_500,
              total_tokens: 13_500,
              grounding_tool_count: [{ type: "google_search", count: 2 }],
            },
            steps: [
              {
                type: "url_context_call",
                id: "uc_2",
                arguments: {
                  urls: Array.from({ length: 6 }, (_, idx) => `https://alize.gen.tr/urun/puffy-${20 + idx}`),
                },
              },
            ],
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  subtotal_amount: null,
                  vat_amount: null,
                  total_amount: null,
                  items: ikinciTurItems,
                }),
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    hookState.is.mockResolvedValue({ data: { id: storeId }, error: null });
    hookState.rpc.mockImplementation(async (fn: string, params: Record<string, unknown>) => {
      if (fn === "save_invoice_job") {
        kaydedilenSatirlar = (params.p_lines as Array<Record<string, unknown>>) ?? [];
        return { data: { success: true, id: islemId }, error: null };
      }
      return { data: null, error: null };
    });

    const sahteSupabase = {
      rpc: vi.fn(async () => ({ data: null, error: null })),
      from: vi.fn((tablo: string) => {
        if (tablo === "stores") {
          const q = {
            select: () => q,
            eq: () => q,
            single: async () => ({ data: { id: storeId, slug: "yun-dukkani" }, error: null }),
            maybeSingle: async () => ({ data: { id: storeId, slug: "yun-dukkani" }, error: null }),
          };
          return q;
        }
        if (tablo === "invoice_jobs") {
          return {
            select: () => {
              const q = {
                eq: () => q,
                maybeSingle: async () => ({
                  data: {
                    id: islemId,
                    store_id: storeId,
                    document_fingerprint: "fp-44",
                    ingest_complete: false,
                    discovery_state: kaydedilenDiscovery,
                  },
                  error: null,
                }),
              };
              return q;
            },
            update: (degerler: Record<string, unknown>) => {
              if (degerler.discovery_state && typeof degerler.discovery_state === "object") {
                kaydedilenDiscovery = degerler.discovery_state as Record<string, unknown>;
              }
              const q = {
                eq: () => q,
              };
              return Object.assign(Promise.resolve({ error: null }), q);
            },
          };
        }
        const bos = {
          select: () => bos,
          eq: () => bos,
          order: () => Promise.resolve({ data: [], error: null }),
          maybeSingle: async () => ({ data: null, error: null }),
        };
        return bos;
      }),
    } as unknown as SupabaseClient;

    const ilkYoklama = await arkaPlanFaturaSonucunuAl(
      sahteSupabase,
      storeId,
      "yun-dukkani",
      islemId,
    );
    expect(ilkYoklama.hazirlaniyor).toBe(true);
    expect(ilkYoklama.hazirKartSayisi).toBe(19);
    expect(ilkYoklama.toplamKartSayisi).toBe(25);
    expect(yakalananDevamGovdeleri[0]?.previous_interaction_id).toBe("int_tur_1");
    expect(kaydedilenDiscovery.googleInteractionId).toBe("int_tur_2");
    expect(silinenIdler).toEqual([]);

    const ikinciYoklama = await arkaPlanFaturaSonucunuAl(
      sahteSupabase,
      storeId,
      "yun-dukkani",
      islemId,
    );
    expect(ikinciYoklama.hazirlaniyor).toBe(true);
    expect(kaydedilenDiscovery.googleInteractionStatus).toBe("completed");
    expect(kaydedilenDiscovery.belgeMalBedeli).toBe(5625);
    expect(kaydedilenDiscovery.belgeToplami).toBe(6187.5);
    expect(kaydedilenSatirlar).toHaveLength(25);
    expect(kaydedilenSatirlar.every((s) => s.outcome === "kanitli")).toBe(true);
    const sonSatirKatalog = kaydedilenSatirlar[24]?.catalog_snapshot as { gorseller?: string[] };
    expect(sonSatirKatalog.gorseller).toEqual([
      "https://alize.gen.tr/img/puffy-25-1.jpg",
      "https://alize.gen.tr/img/puffy-25-2.jpg",
      "https://alize.gen.tr/img/puffy-25-3.jpg",
    ]);
    const preset = (kaydedilenDiscovery.presetCevabi as { asamaKullanimlari?: { okuma?: { aramaSorguSayisi?: number } } })
      ?.asamaKullanimlari?.okuma;
    expect(preset?.aramaSorguSayisi).toBe(10);
    expect(silinenIdler.sort()).toEqual(["int_tur_1", "int_tur_2"]);
  });
});

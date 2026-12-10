import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  FATURA_MAKS_RESMI_GORSEL,
  gecerliHexRenk,
  kosePiksellerindenZeminRengiCoz,
  kucultmeParametresizTamBoyUrl,
  mevcutUrunCorsFallbackZemini,
} from "@/lib/urunGorselZemini";
import {
  GOOGLE_FATURA_URUN_KARTI_SEMASI,
  googleFaturaInteractionDurumOku,
  googleFaturaUrunKartiIstemi,
} from "@/lib/faturaPriz";
import { googleKartlariniSatirlaraCevir } from "@/lib/faturaArkaPlanIslemi";
import { faturaKatalogMetadatasi } from "@/lib/faturaUrunIcerigi";
import { faturaUrunGorselleriniAktar } from "@/lib/faturaUrunHazirlama";
import { gorselZeminRenginiOku, kaynakGorseliniDogrula, kaynakGorselleriniHazirla } from "@/lib/faturaGorsel";
import { islemiYukle } from "@/lib/faturaIslemOku";
import type { DogrulanmisSatir } from "@/lib/faturaUrunBaglantisi";
import type { HazirUrunGirdisi } from "@/lib/productIntake";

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
      ...(props.style ? { style: props.style } : {}),
    }),
}));

import ProductCatalog from "@/app/v/[slug]/ProductCatalog";
import ProductQuickView from "@/components/ProductQuickViewBase";
import ProductDetailExperience from "@/components/ProductDetailExperienceBase";
import { FaturaKartGorseli } from "@/components/owner/FaturaKartGorseli";

const resolveHost = async () => ["8.8.8.8"];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function opakKareGorsel(
  genislik: number,
  yukseklik: number,
  renk: { r: number; g: number; b: number },
): Promise<Buffer> {
  return sharp({
    create: { width: genislik, height: yukseklik, channels: 3, background: renk },
  })
    .png()
    .toBuffer();
}

async function seffafKenarliUrunPng(genislik: number, yukseklik: number): Promise<Buffer> {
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

describe("Resmi ürün sayfası 3 orijinal görsel ve resmi zemin rengi kuralları", () => {
  it("faturaPriz şeması ve istemi en fazla 3 tam boy resmi görseli ve image_surface_color alanını taşır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key-3-gorsel");
    expect(FATURA_MAKS_RESMI_GORSEL).toBe(3);
    expect(GOOGLE_FATURA_URUN_KARTI_SEMASI.properties.items.items.properties).toHaveProperty(
      "image_surface_color",
    );
    expect(googleFaturaUrunKartiIstemi()).toContain("en fazla 3 farklı orijinal tam boy ürün fotoğrafını");
    expect(googleFaturaUrunKartiIstemi()).toContain("image_surface_color");

    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_titiz_3",
          status: "completed",
          model: "gemini-4-hydrogen",
          usage: { total_input_tokens: 1000, total_output_tokens: 500, total_tokens: 1500 },
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                subtotal_amount: 900,
                vat_amount: 180,
                total_amount: 1080,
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
                    selected_image_url: "https://www.titizplastik.com/uploads/tp-697-1.png",
                    image_urls: [
                      "https://www.titizplastik.com/uploads/tp-697-1.png",
                      "https://www.titizplastik.com/uploads/tp-697-2.png",
                      "https://www.titizplastik.com/uploads/tp-697-3.png",
                      "https://www.titizplastik.com/uploads/tp-697-4-fazla.png",
                    ],
                    image_surface_color: "#ffffff",
                  },
                ],
              }),
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const durum = await googleFaturaInteractionDurumOku("int_titiz_3", fetcher);
    expect(durum.durum).toBe("completed");
    if (durum.durum !== "completed") return;

    expect(durum.kartlar[0].image_urls).toEqual([
      "https://www.titizplastik.com/uploads/tp-697-1.png",
      "https://www.titizplastik.com/uploads/tp-697-2.png",
      "https://www.titizplastik.com/uploads/tp-697-3.png",
    ]);
    expect(durum.kartlar[0].image_surface_color).toBe("#FFFFFF");

    const satirlar = googleKartlariniSatirlaraCevir(durum.kartlar);
    expect(satirlar[0].katalog?.gorseller).toHaveLength(3);
    expect(satirlar[0].katalog?.gorselZeminRengi).toBe("#FFFFFF");

    const meta = faturaKatalogMetadatasi(satirlar[0].katalog!);
    expect(meta.imageSurfaceColor).toBe("#FFFFFF");
  });

  it("?kirp=ok gibi küçük resim kırpma parametrelerinde tam boy orijinal açılıyorsa ham baytlarını alır, açılmıyorsa çalışan adresi korur", async () => {
    const kirpilmisUrl = "https://www.titizplastik.com/Resimler/Urunler/papatya-1700.png?kirp=ok";
    const tamBoyUrl = "https://www.titizplastik.com/Resimler/Urunler/papatya-1700.png";
    expect(kucultmeParametresizTamBoyUrl(kirpilmisUrl)).toBe(tamBoyUrl);
    expect(
      kucultmeParametresizTamBoyUrl("https://cdn.firma.com/img.png?width=300&token=imzali123"),
    ).toBeNull();

    const kucukBayt = await seffafKenarliUrunPng(240, 240);
    const tamBoyBayt = await seffafKenarliUrunPng(1400, 1400);

    // 1) Tam boy adres açılıyorsa tam boy ham baytları hiç dokunmadan alır
    const tamBoyAcilan = await kaynakGorseliniDogrula(kirpilmisUrl, {
      fetcher: async (input) => {
        if (input === tamBoyUrl) return new Response(new Uint8Array(tamBoyBayt), { status: 200 });
        if (input === kirpilmisUrl) return new Response(new Uint8Array(kucukBayt), { status: 200 });
        return new Response("yok", { status: 404 });
      },
      resolveHost,
    });
    expect(tamBoyAcilan.tamam).toBe(true);
    expect(tamBoyAcilan.genislik).toBe(1400);
    expect(Buffer.from(tamBoyAcilan.bayt!).equals(tamBoyBayt)).toBe(true);
    expect(tamBoyAcilan.seffafKenar).toBe(true);
    expect(tamBoyAcilan.zeminRengi).toBe("#FFFFFF");

    // 2) Tam boy adres 404 dönerse çalışan ?kirp=ok adresini düşürmez, korur
    const orijinalKorunan = await kaynakGorseliniDogrula(kirpilmisUrl, {
      fetcher: async (input) => {
        if (input === kirpilmisUrl) return new Response(new Uint8Array(kucukBayt), { status: 200 });
        return new Response("yok", { status: 404 });
      },
      resolveHost,
    });
    expect(orijinalKorunan.tamam).toBe(true);
    expect(orijinalKorunan.genislik).toBe(240);
    expect(Buffer.from(orijinalKorunan.bayt!).equals(kucukBayt)).toBe(true);
  });

  it("salt-okunur piksel analizinde opak koyu görselin kendi koyu köşesini, opak beyaz görselin beyazını ve şeffaf görselin resmi site zeminini korur", async () => {
    const koyuBayt = await opakKareGorsel(600, 600, { r: 18, g: 18, b: 18 });
    const acikGriBayt = await opakKareGorsel(600, 600, { r: 244, g: 244, b: 244 });
    const seffafBayt = await seffafKenarliUrunPng(600, 600);

    const koyuSonuc = await gorselZeminRenginiOku(new Uint8Array(koyuBayt), "#FFFFFF");
    expect(koyuSonuc).toEqual({ zeminRengi: "#121212", seffaf: false });

    const acikGriSonuc = await gorselZeminRenginiOku(new Uint8Array(acikGriBayt));
    expect(acikGriSonuc).toEqual({ zeminRengi: "#F4F4F4", seffaf: false });

    const seffafVarsayilan = await gorselZeminRenginiOku(new Uint8Array(seffafBayt));
    expect(seffafVarsayilan).toEqual({ zeminRengi: "#FFFFFF", seffaf: true });

    const seffafKoyuResmiSite = await gorselZeminRenginiOku(new Uint8Array(seffafBayt), "#141A24");
    expect(seffafKoyuResmiSite).toEqual({ zeminRengi: "#141A24", seffaf: true });

    expect(gecerliHexRenk("#fff")).toBe("#FFFFFF");
    expect(gecerliHexRenk("rgb(255,255,255)")).toBeNull();
    expect(
      kosePiksellerindenZeminRengiCoz([
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ]),
    ).toEqual({ zeminRengi: "#FFFFFF", seffaf: true });
  });

  it("1. ana görsel doğrulandığında 2. ve 3. görsel zaman bütçesine takılsa bile kart eksik veya aktarim-bekliyor sayılmaz; bütçe yeterliyse 3 görsel de ham baytlarıyla bağlanır", async () => {
    const g1 = "https://www.titizplastik.com/uploads/matara-1.png";
    const g2 = "https://www.titizplastik.com/uploads/matara-2.png";
    const g3 = "https://www.titizplastik.com/uploads/matara-3.png";
    const b1 = await seffafKenarliUrunPng(900, 900);
    const b2 = await seffafKenarliUrunPng(900, 900);
    const b3 = await seffafKenarliUrunPng(900, 900);

    // Geniş bütçe: 3 görsel de işlemsiz ham baytlarıyla depoya yazılır ve imageUrls'e 3 eleman bağlanır
    const depoTam = sahteDepo();
    const girdiTam: HazirUrunGirdisi = {
      name: "Titiz Quick Matara 700 ml",
      description: "",
      priceText: "149 TL",
      priceAmount: 149,
      imageUrls: [g1, g2, g3],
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
      izinliGorseller: new Set([g1, g2, g3]),
      katalog: { kaynak: "https://www.titizplastik.com/tr/urun/quick-matara-700-ml" },
      alisBirimFiyati: 75,
      varyant: "",
      beden: "700 ml",
    };

    vi.spyOn(globalThis, "fetch").mockImplementation((async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u === g1) return new Response(new Uint8Array(b1), { status: 200 });
      if (u === g2) return new Response(new Uint8Array(b2), { status: 200 });
      if (u === g3) return new Response(new Uint8Array(b3), { status: 200 });
      return new Response("yok", { status: 404 });
    }) as typeof fetch);

    const tamSonuc = await faturaUrunGorselleriniAktar({
      admin: depoTam.admin as unknown as SupabaseClient,
      slug: "titiz-magaza",
      girdi: girdiTam,
      satir: satirTam,
      sonTarih: Date.now() + 120_000,
    });
    expect(tamSonuc.urunGorselleri).toHaveLength(3);
    expect(tamSonuc.gorselDurumu).toBe("depoda");
    expect(girdiTam.metadata.imageSurfaceColor).toBe("#FFFFFF");
    expect(depoTam.yuklenen).toHaveLength(3);
    expect(Buffer.from(depoTam.yuklenen[0].bayt).equals(b1)).toBe(true);

    // Dar zaman bütçesi (8.5 sn kaldı: 1. görsel >6 sn payla geçer, 2. ve 3. görsel 10 sn güvenlik payına takılır)
    const depoDar = sahteDepo();
    const darHazir = await kaynakGorselleriniHazirla({
      admin: depoDar.admin,
      slug: "titiz-magaza",
      kaynakSayfa: "https://www.titizplastik.com/tr/urun/quick-matara-700-ml",
      adaylar: [g1, g2, g3],
      sonTarih: Date.now() + 8500,
      bagimliliklar: {
        fetcher: async (input) => {
          if (input === g1) return new Response(new Uint8Array(b1), { status: 200 });
          return new Response(new Uint8Array(b2), { status: 200 });
        },
        resolveHost,
      },
    });
    expect(darHazir.gorseller).toHaveLength(1);
    expect(darHazir.altyapiSorunu).toBe(false);
  });

  it("islemiYukle bağlı ürünün 3 yönetilen görselini ve imageSurfaceColor alanını katalog_snapshot içine taşır", async () => {
    const jobId = "22222222-2222-4222-8222-222222222222";
    const r2Gorseller = [
      "https://cdn.vixrex.com/_shared/products/fatura/u-aaa1.png",
      "https://cdn.vixrex.com/_shared/products/fatura/u-aaa2.png",
      "https://cdn.vixrex.com/_shared/products/fatura/u-aaa3.png",
    ];
    vi.stubEnv("R2_PUBLIC_URL", "https://cdn.vixrex.com");
    vi.stubEnv("NEXT_PUBLIC_R2_PUBLIC_URL", "https://cdn.vixrex.com");

    const admin = {
      from: vi.fn((tablo: string) => {
        const q = {
          select: () => q,
          eq: () => q,
          in: () =>
            Promise.resolve({
              data:
                tablo === "products"
                  ? [
                      {
                        id: "prod-1",
                        image_urls: r2Gorseller,
                        metadata: { lunaInvoice: true, imageSurfaceColor: "#FFFFFF" },
                      },
                    ]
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
    expect(yuklenen?.satirlar[0].gorsel).toBe(r2Gorseller[0]);
    expect(yuklenen?.satirlar[0].katalog?.gorseller).toEqual(r2Gorseller);
    expect(yuklenen?.satirlar[0].katalog?.gorselZeminRengi).toBe("#FFFFFF");
  });

  it("Vitrin kartı, Hızlı İnceleme, Ürün Detay ve Fatura kartı resmi site zemin rengini ve 1/3 rozetini uygular; görselsiz kart koyu kalır; mevcut şeffaf ürün fallback'i #FFFFFF verir", () => {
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
        imageSurfaceColor: "#F8FAFC",
      },
    };
    const koyuSahneUrun = {
      id: "koyu-1",
      slug: "koyu-sahne-saat",
      name: "Gece Serisi Saat",
      brand: "OrnekSaat",
      priceAmount: 2490,
      stockQuantity: 3,
      source: "invoice",
      imageUrls: ["https://cdn.vixrex.com/_shared/products/fatura/u-koyu.jpg"],
      metadata: {
        itemKind: "physical" as const,
        templateKey: "generic",
        lunaInvoice: true,
        imageSurfaceColor: "#121212",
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
        products: [titizUrun, koyuSahneUrun, gorselsizUrun],
      }),
    );

    expect(katalogHtml).toContain("1/3");
    expect(katalogHtml).toContain("background-color:#F8FAFC");
    expect(katalogHtml).toContain("background-color:#121212");
    expect(katalogHtml).toContain("Ürün görseli yok");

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
    expect(hizliInceleHtml).toContain("background-color:#F8FAFC");

    const detayHtml = renderToStaticMarkup(
      createElement(ProductDetailExperience, {
        product: koyuSahneUrun,
        images: koyuSahneUrun.imageUrls,
        storeName: "Titiz Mağaza",
        storeSlug: "titiz-magaza",
        storeUrl: "/v/titiz-magaza",
        productSlug: "koyu-sahne-saat",
        detailFacts: [],
      }),
    );
    expect(detayHtml).toContain("background-color:#121212");

    const faturaKartHtml = renderToStaticMarkup(
      createElement(FaturaKartGorseli, {
        src: ucGorsel[0],
        alt: "Titiz Quick Matara 700 ml",
        surfaceColor: "#FFFFFF",
      }),
    );
    expect(faturaKartHtml).toContain("background-color:#FFFFFF");

    // Mevcut veritabanında imageSurfaceColor henüz yazılmamış şeffaf PNG/WebP ürünlerin güvenli fallback kontrolü
    expect(
      mevcutUrunCorsFallbackZemini({
        src: "https://cdn.vixrex.com/_shared/products/fatura/u-eski-titiz.png",
        faturaUrunuMu: false,
      }),
    ).toBe("#FFFFFF");
    expect(
      mevcutUrunCorsFallbackZemini({
        src: "https://cdn.vixrex.com/magaza/products/manuel-foto.jpg",
        faturaUrunuMu: false,
      }),
    ).toBeNull();
  });
});

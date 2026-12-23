import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const faturaIslemMocks = vi.hoisted(() => ({
  islemKaydet: vi.fn(),
  islemiYukle: vi.fn(),
  taslakHazirla: vi.fn(),
  arkaPlanGerekliMi: vi.fn(),
  kiraAl: vi.fn(),
  kiraBirak: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("next/server")>();
  return { ...gercek, after: vi.fn() };
});

vi.mock("@/lib/faturaIslemKaydi", () => ({
  islemKaydet: faturaIslemMocks.islemKaydet,
}));

vi.mock("@/lib/faturaIslemOku", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/faturaIslemOku")>();
  return { ...gercek, islemiYukle: faturaIslemMocks.islemiYukle };
});

vi.mock("@/lib/faturaOtomatikTaslakKaydi", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/faturaOtomatikTaslakKaydi")>();
  return {
    ...gercek,
    faturaArkaPlanTaslakGerekliMi: faturaIslemMocks.arkaPlanGerekliMi,
    faturaArkaPlanTaslakKirasiAl: faturaIslemMocks.kiraAl,
    faturaArkaPlanTaslakKirasiniBirak: faturaIslemMocks.kiraBirak,
    faturaTaslakYanitiniHazirla: faturaIslemMocks.taslakHazirla,
  };
});

const gorselKancasi = vi.hoisted(() => ({ kararIstemcisi: null as unknown }));

vi.mock("@/lib/faturaGorsel", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("@/lib/faturaGorsel")>();
  return {
    ...gercek,
    kaynakGorselleriniHazirla: (args: Parameters<typeof gercek.kaynakGorselleriniHazirla>[0]) =>
      gercek.kaynakGorselleriniHazirla(
        gorselKancasi.kararIstemcisi
          ? {
              ...args,
              bagimliliklar: {
                ...args.bagimliliklar,
                kararIstemcisi: gorselKancasi.kararIstemcisi as import("@/lib/faturaPriz").UrunGorseliKararIstegi,
              },
            }
          : args,
      ),
  };
});

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/v/aymira-tuhafiye",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", { src: String(props.src ?? ""), alt: String(props.alt ?? "") }),
}));

import {
  FaturaUrunKartListesi,
  faturaKartBolumleriniHazirla,
  faturaKartDegerlendirmeleri,
  faturaSatiriDurumunuHazirla,
  type FaturaKartFiltresi,
} from "@/components/owner/InvoiceToProducts";
import { FaturaDetayCekmecesi } from "@/components/owner/FaturaDetayCekmecesi";
import { OwnerProductManager, type OwnerProduct } from "@/components/owner/OwnerProductManager";
import ProductCatalog from "@/app/v/[slug]/ProductCatalog";
import {
  gercekUrunGorseliMiDogrula,
  googleFaturaAdim1YanitiniAyristir,
  googleFaturaHaritaEslestirmeDetayliAyristir,
} from "@/lib/faturaPriz";
import { faturaKanitTaslakSebebi } from "@/lib/richProductItem";
import { faturaUrunGorselleriniAktar } from "@/lib/faturaUrunHazirlama";
import { arkaPlanFaturaSonucunuAl, faturayiArkaPlanaGonder } from "@/lib/faturaArkaPlanIslemi";
import {
  faturaSatirlariniGrupla,
  type KatalogBilgisi,
  type SatirDurumu,
} from "@/components/owner/faturaTezgahYardimcilari";
import { faturaUrununuKaydet, type DogrulanmisSatir } from "@/lib/faturaUrunBaglantisi";
import type { HazirUrunGirdisi } from "@/lib/productIntake";

const ISLEM_ID = "88888888-4444-4888-8888-111111111111";

const ORNEK_KATALOG: KatalogBilgisi = {
  firma: "Örnek Firma",
  kaynakFirma: "Örnek Firma",
  dayanak: "ad",
  resmiAd: "Örnek Ürün",
  marka: "Örnek Marka",
  aciklama: "",
  gorseller: [],
  gorselAdaylari: [],
  kaynak: "https://ornek.example/urun",
};

function faturaSatiri(degisiklik: Partial<SatirDurumu> = {}): SatirDurumu {
  const satir = faturaSatiriDurumunuHazirla(
    {
      hamSatir: "Örnek Ürün",
      model: "OR-1",
      ad: "Örnek Ürün",
      barkod: "",
      varyant: "",
      beden: "",
      marka: "Örnek Marka",
      adet: 2,
      birim: "adet",
      alisBirimFiyat: 100,
      satirToplam: 200,
      guven: 1,
      sonuc: "kanitli",
      katalog: ORNEK_KATALOG,
    },
    "",
  );
  return { ...satir, ...degisiklik };
}

function kartListesi(
  satirlar: SatirDurumu[],
  secenekler: { yukleniyor?: boolean; yaziliyor?: boolean; kartFiltre?: FaturaKartFiltresi } = {},
): string {
  return renderToStaticMarkup(
    createElement(FaturaUrunKartListesi, {
      satirlar,
      degerlendirmeler: faturaKartDegerlendirmeleri(satirlar, []),
      kartFiltre: secenekler.kartFiltre ?? "tumu",
      categories: [],
      yukleniyor: secenekler.yukleniyor === true,
      belge: { aramaSuruyor: false },
      yaziliyor: secenekler.yaziliyor === true,
      duzeltilen: null,
      onCekmeceAc: () => {},
      onSatirGuncelle: () => {},
      onSatirFiyatBicimle: () => {},
      onAdaySec: () => {},
      onBirlestirmeKarari: () => {},
    }),
  );
}

const TASLAK_URUN: OwnerProduct = {
  id: "p-taslak",
  slug: "taslak-urun",
  name: "Taslak Ürün",
  description: null,
  price_text: "499 TL",
  image_urls: [],
  category_id: null,
  stock_status: "Mevcut",
  stock_quantity: 0,
  is_visible: false,
  source_type: "invoice",
  product_categories: { name: "Kategori", product_template_key: "generic" },
  fatura_kanit: { taslakSebebi: "Üreticinin resmî sitesinde ürün fotoğrafı yayınlanmamış." },
};

function urunYonetimi(urunler: OwnerProduct[]): string {
  return renderToStaticMarkup(
    createElement(OwnerProductManager, {
      storeSlug: "test-vitrin",
      products: urunler,
      categories: [],
      onRefresh: async () => {},
    }),
  );
}

const VITRIN_TASLAK = {
  id: "p-vitrin-taslak",
  slug: "vitrin-taslak",
  name: "Vitrin Taslak Ürün",
  brand: "Marka",
  imageUrls: [],
  isVisible: false,
  source: "invoice",
  taslakSebebi: "Üreticinin resmî sitesinde ürün fotoğrafı yayınlanmamış.",
};

function vitrinEkrani(isOwner: boolean): string {
  return renderToStaticMarkup(
    createElement(ProductCatalog, {
      storeSlug: "test-vitrin",
      storeName: "Test Vitrin",
      products: [VITRIN_TASLAK],
      categoryMap: [],
      isOwner,
    }),
  );
}

function jsonYanit(govde: unknown): Response {
  return new Response(JSON.stringify(govde), { status: 200, headers: { "Content-Type": "application/json" } });
}

function tamamlananYanit(id: string, metin: string): Response {
  return jsonYanit({
    id,
    status: "completed",
    model: "gemini-4-hydrogen",
    usage: { total_input_tokens: 10, total_output_tokens: 5, total_tokens: 15 },
    outputs: [{ type: "text", text: metin }],
  });
}

function bellekliFaturaAdmin() {
  let kayit: {
    id: string;
    store_id: string;
    document_fingerprint: string;
    status: string;
    ingest_complete: boolean;
    discovery_state: Record<string, unknown>;
  } | null = null;

  const admin = {
    rpc: vi.fn(async () => ({ data: null, error: null })),
    kaydiOku: () => kayit,
    from: (tablo: string) => {
      if (tablo !== "invoice_jobs") {
        const bos: Record<string, unknown> = {};
        bos.select = () => bos;
        bos.eq = () => bos;
        bos.maybeSingle = async () => ({ data: null, error: null });
        return bos;
      }
      let bekleyen: Record<string, unknown> | null = null;
      const eqFiltreler: Array<[string, unknown]> = [];
      const isFiltreler: Array<[string, unknown]> = [];
      const z: Record<string, unknown> = {};
      z.select = () => z;
      z.eq = (k: string, v: unknown) => {
        eqFiltreler.push([k, v]);
        return z;
      };
      z.is = (k: string, v: unknown) => {
        isFiltreler.push([k, v]);
        return z;
      };
      z.insert = (veri: Record<string, unknown>) => {
        kayit = {
          id: ISLEM_ID,
          store_id: String(veri.store_id ?? "store-1"),
          document_fingerprint: String(veri.document_fingerprint ?? "fp-1"),
          status: String(veri.status ?? "inceleme"),
          ingest_complete: false,
          discovery_state: { ...((veri.discovery_state as Record<string, unknown>) ?? {}) },
        };
        return { select: () => ({ single: async () => ({ data: { id: ISLEM_ID }, error: null }) }) };
      };
      z.update = (veri: Record<string, unknown>) => {
        bekleyen = veri;
        return z;
      };
      const uygula = () => {
        if (!bekleyen || !kayit) return false;
        const veri = bekleyen;
        bekleyen = null;
        for (const [alan, deger] of eqFiltreler) {
          if (alan === "id" && kayit.id !== deger) return false;
          if (alan === "store_id" && kayit.store_id !== deger) return false;
          if (alan === "ingest_complete" && kayit.ingest_complete !== deger) return false;
          if (alan.startsWith("discovery_state->>")) {
            const k = alan.slice("discovery_state->>".length);
            if (String(kayit.discovery_state[k] ?? "") !== String(deger ?? "")) return false;
          }
        }
        for (const [alan, deger] of isFiltreler) {
          if (alan.startsWith("discovery_state->>") && deger === null) {
            const k = alan.slice("discovery_state->>".length);
            if (kayit.discovery_state[k] !== undefined && kayit.discovery_state[k] !== null) return false;
          }
        }
        kayit = {
          ...kayit,
          status: typeof veri.status === "string" ? veri.status : kayit.status,
          discovery_state: veri.discovery_state ? { ...(veri.discovery_state as Record<string, unknown>) } : kayit.discovery_state,
        };
        return true;
      };
      z.maybeSingle = async () => {
        if (bekleyen) return { data: uygula() && kayit ? { id: kayit.id } : null, error: null };
        return { data: kayit ? { ...kayit, discovery_state: { ...kayit.discovery_state } } : null, error: null };
      };
      z.then = (ok: never, err: never) => {
        if (bekleyen) return Promise.resolve({ data: uygula() && kayit ? [{ id: kayit.id }] : null, error: null }).then(ok, err);
        return Promise.resolve({ data: kayit, error: null }).then(ok, err);
      };
      return z;
    },
  };

  return admin as unknown as SupabaseClient & { kaydiOku: () => typeof kayit };
}

function telifAdmin(): SupabaseClient {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          in: async () => ({ data: [], error: null }),
        }),
      }),
    }),
  } as unknown as SupabaseClient;
}

async function ornekUrunPng(genislik: number, yukseklik: number): Promise<Buffer> {
  const ham = Buffer.alloc(genislik * yukseklik * 4, 0);
  for (let y = 0; y < yukseklik; y += 1) {
    for (let x = 0; x < genislik; x += 1) {
      const i = (y * genislik + x) * 4;
      ham[i] = 32;
      ham[i + 1] = 140;
      ham[i + 2] = 220;
      ham[i + 3] = 255;
    }
  }
  return sharp(ham, { raw: { width: genislik, height: yukseklik, channels: 4 } }).png().toBuffer();
}

beforeEach(() => {
  vi.clearAllMocks();
  faturaIslemMocks.islemKaydet.mockResolvedValue(ISLEM_ID);
  faturaIslemMocks.islemiYukle.mockResolvedValue(null);
  faturaIslemMocks.arkaPlanGerekliMi.mockResolvedValue(false);
  faturaIslemMocks.kiraAl.mockResolvedValue({ alindi: false, token: "t" });
  faturaIslemMocks.kiraBirak.mockResolvedValue(undefined);
  faturaIslemMocks.taslakHazirla.mockResolvedValue({ tamam: true, islemKimligi: ISLEM_ID });
});

afterEach(() => {
  gorselKancasi.kararIstemcisi = null;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("adım 1 yanıtını Kural 32 temizliğiyle ayrıştırır ve eski JSON biçimini geriye uyumlu okur", () => {
  const yeni = googleFaturaAdim1YanitiniAyristir(
    JSON.stringify({
      manufacturers: [{ brand: "Örnek Marka", official_domain: "https://www.ornek.com/tr" }],
      items: [
        {
          row_id: "1",
          brand: "Örnek Marka",
          title: "Örnek Ürün VKN: 1234567890 IBAN: TR33 0006 1005 1978 6457 8413 26",
          model: "M-1",
          quantity: 2,
          unit_price: 100,
          supplier_name: "Gizli Toptancı Limited",
          vkn: "1234567890",
        },
      ],
      subtotal_amount: 200,
      vat_amount: 20,
      total_amount: 220,
    }),
  );

  expect(yeni.adim1BicimiMi).toBe(true);
  expect(yeni.markalar).toEqual([{ brand: "Örnek Marka", official_domain: "ornek.com" }]);
  expect(yeni.satirlar).toHaveLength(1);
  expect(yeni.satirlar[0]).toMatchObject({
    row_id: "1",
    brand: "Örnek Marka",
    official_domain: "ornek.com",
    model: "M-1",
    quantity: 2,
    unit_price: 100,
  });
  expect(yeni.satirlar[0].title).toContain("Örnek Ürün");
  expect(yeni.satirlar[0].title).not.toContain("1234567890");
  expect(yeni.satirlar[0].title).not.toContain("TR33");
  expect(JSON.stringify(yeni)).not.toContain("Gizli Toptancı");
  expect(yeni.malBedeli).toBe(200);
  expect(yeni.kdvTutari).toBe(20);
  expect(yeni.belgeToplami).toBe(220);

  const eski = googleFaturaAdim1YanitiniAyristir(
    JSON.stringify({
      items: [{ title: "Eski Biçim Ürün", brand: "Eski Marka", quantity: 1, unit_price: 50 }],
      total_amount: 50,
    }),
  );
  expect(eski.adim1BicimiMi).toBe(false);
  expect(eski.markalar).toEqual([]);
  expect(eski.satirlar).toHaveLength(1);
  expect(eski.satirlar[0]).toMatchObject({ title: "Eski Biçim Ürün", brand: "Eski Marka" });
  expect(eski.belgeToplami).toBe(50);
});

it("harita eşleştirmesinde unmatched nedenini temizler ve unmatched alanı olmayan eski JSON'u okur", () => {
  const yeni = googleFaturaHaritaEslestirmeDetayliAyristir(
    JSON.stringify({
      matches: [{ row_id: "1", sira_no: 3 }],
      unmatched: [
        {
          row_id: "2",
          reason:
            "Üreticinin site haritasında bu model kodu yer almıyor. VKN 1234567890 IBAN TR33 0006 1005 1978 6457 8413 26",
        },
      ],
    }),
  );

  expect(yeni.matches).toEqual([{ row_id: "1", sira_no: 3 }]);
  expect(yeni.unmatched).toHaveLength(1);
  expect(yeni.unmatched[0].row_id).toBe("2");
  expect(yeni.unmatched[0].reason).toContain("Üreticinin site haritasında bu model kodu yer almıyor.");
  expect(yeni.unmatched[0].reason).not.toContain("1234567890");
  expect(yeni.unmatched[0].reason).not.toContain("TR33");

  const eski = googleFaturaHaritaEslestirmeDetayliAyristir(
    JSON.stringify({ matches: [{ row_id: "5", sira_no: 1 }] }),
  );
  expect(eski).toEqual({ matches: [{ row_id: "5", sira_no: 1 }], unmatched: [] });
});

it("marka logosu kararını gerçek ürün fotoğrafı saymaz, gerçek fotoğrafı geçerli sayar", async () => {
  const logoKarari = await gercekUrunGorseliMiDogrula({
    buffer: Buffer.from([137, 80, 78, 71]),
    mimeType: "image/png",
    client: {
      decisions: {
        create: async () => ({
          answers: {
            gercek_urun_gorseli: { type: "noul", noul: 0.12 },
            gorsel_turu: { type: "choice", choice: "marka_logosu" },
          },
        }),
      },
    },
  });
  expect(logoKarari.gecerli).toBe(false);
  expect(logoKarari.olasilik).toBe(0.12);
  expect(logoKarari.aciklama).toContain("marka logosu");

  const urunKarari = await gercekUrunGorseliMiDogrula({
    buffer: Buffer.from([137, 80, 78, 71]),
    mimeType: "image/png",
    client: {
      decisions: {
        create: async () => ({
          answers: {
            gercek_urun_gorseli: { type: "noul", noul: 0.92 },
            gorsel_turu: { type: "choice", choice: "urun_fotografi" },
          },
        }),
      },
    },
  });
  expect(urunKarari.gecerli).toBe(true);
  expect(urunKarari.olasilik).toBe(0.92);
});

it("hazır kart üst ızgarada kalır, görselsiz taslak kart gerçek uyarı açıklamasıyla ayrı bölüme ayrılır", () => {
  const hazir = faturaSatiri();
  const taslak = faturaSatiri({
    model: "TS-2",
    ad: "Fotoğrafsız Taslak Ürün",
    katalog: null,
    sonuc: "eksik",
    gorsel: null,
    uyari: "Üreticinin resmî sitesinde bu ürünün fotoğrafı yayınlanmamış.",
  });
  const satirlar = [hazir, taslak];
  const html = kartListesi(satirlar);

  expect(html).toContain("Fotoğraf Bekleyen 1 Taslak Ürün (Müşterilere Gizli)");
  expect(html).toContain("Neden ayrıldı:");
  expect(html).toContain(taslak.uyari);

  const anaIzgara = html.slice(0, html.indexOf("Fotoğraf Bekleyen Taslak Ürünler"));
  expect(anaIzgara).toContain("Örnek Ürün");
  expect(anaIzgara).not.toContain("Fotoğrafsız Taslak Ürün");

  const taslakBolum = html.slice(html.indexOf("Fotoğraf Bekleyen Taslak Ürünler"));
  expect(taslakBolum).toContain("Fotoğrafsız Taslak Ürün");
  expect(taslakBolum).toContain(taslak.uyari);

  const bolumler = faturaKartBolumleriniHazirla(faturaSatirlariniGrupla(satirlar), "tumu");
  expect(bolumler.ayriTaslakBolumu).toBe(true);
  expect(bolumler.kartBolumleri).toHaveLength(2);
});

it("yalnız taslak kartlar varken ana ızgara boş kutu basmaz", () => {
  const satirlar = [
    faturaSatiri({ model: "TS-1", ad: "Taslak A", katalog: null, sonuc: "eksik", uyari: "Kaynak yok." }),
    faturaSatiri({ model: "TS-2", ad: "Taslak B", katalog: null, sonuc: "iz-yok" }),
  ];
  const html = kartListesi(satirlar);

  expect(html).not.toContain("Ürün Kartı Hazır");
  expect(html).not.toContain("Bu filtrede gösterilecek ürün kartı yok.");
  expect(html).toContain("Fotoğraf Bekleyen 2 Taslak Ürün (Müşterilere Gizli)");
});

it("boş katalog kaynak adresinde href boş bağlantı basmaz, gerçek uyarıyı gösterir", () => {
  const html = kartListesi([
    faturaSatiri({
      katalog: { ...ORNEK_KATALOG, kaynak: "   " },
      uyari: "Kaynak adresi boş geldi; ürün taslakta tutuldu.",
    }),
  ]);
  expect(html).not.toContain('href=""');
  expect(html).toContain("Kaynak adresi boş geldi; ürün taslakta tutuldu.");

  const cekmeceHtml = renderToStaticMarkup(
    createElement(FaturaDetayCekmecesi, {
      acik: true,
      mod: "kart",
      onKapat: () => {},
      satir: faturaSatiri({
        katalog: { ...ORNEK_KATALOG, kaynak: "" },
        uyari: "Resmî kaynak adresi doğrulanamadı.",
      }),
    }),
  );
  expect(cekmeceHtml).not.toContain('href=""');
  expect(cekmeceHtml).toContain("Resmî kaynak adresi doğrulanamadı.");
});

it("ürün yönetiminde görselsiz taslak ayrı bölüme ayrılır, fatura kanıtındaki gerçek sebep sabit metnin yerine geçer", () => {
  const html = urunYonetimi([TASLAK_URUN]);
  expect(html).toContain("Fotoğraf Bekleyen 1 Taslak Ürün (Müşterilere Gizli)");
  expect(html).toContain("Üreticinin resmî sitesinde ürün fotoğrafı yayınlanmamış.");
  expect(html).not.toContain("Üretici firmanın dijital kataloğu bulunamadığı için otomatik fotoğraf eklenmedi");
});

it("sahip vitrin önizlemesi taslak sebebini gösterir, müşteri görünümüne hiç sızdırmaz", () => {
  const sahipHtml = vitrinEkrani(true);
  expect(sahipHtml).toContain("Fotoğraf Bekleyen 1 Taslak Ürün (Müşterilere Gizli)");
  expect(sahipHtml).toContain("Marka · Vitrin Taslak Ürün");
  expect(sahipHtml).toContain("Üreticinin resmî sitesinde ürün fotoğrafı yayınlanmamış.");

  const musteriHtml = vitrinEkrani(false);
  expect(musteriHtml).not.toContain("Fotoğraf Bekleyen");
  expect(musteriHtml).not.toContain("Vitrin Taslak Ürün");
  expect(musteriHtml).not.toContain("Üreticinin resmî sitesinde ürün fotoğrafı yayınlanmamış.");
});

it("harita eşleştirmesinden yedek aramaya geçerken eşleşmeme nedenini kaybetmez", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-neden");
  vi.stubEnv("GEMINI_FATURA_SITEMAP_AKTIF", "1");
  vi.stubEnv("GEMINI_FATURA_YEDEK_ARAMA_AKTIF", "1");
  const admin = bellekliFaturaAdmin();
  const interactionIstekleri: Array<Record<string, unknown>> = [];
  const adim1Metni = JSON.stringify({
    subtotal_amount: 100,
    vat_amount: 20,
    total_amount: 120,
    manufacturers: [{ brand: "Örnek Marka", official_domain: "www.ornek.com" }],
    items: [
      {
        row_id: "1",
        title: "Örnek Ürün",
        brand: "Örnek Marka",
        model: "OR-1",
        barcode: null,
        variant: null,
        size: null,
        quantity: 1,
        unit: "Adet",
        unit_price: 100,
        category: null,
        short_description: null,
        official_domain: "www.ornek.com",
      },
    ],
  });
  const yedekMetni = JSON.stringify({
    subtotal_amount: null,
    vat_amount: null,
    total_amount: null,
    items: [{ row_id: "1", title: "Örnek Ürün", official_product_url: null, image_urls: [], reason: null }],
  });

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
      if (method === "DELETE") return new Response("", { status: 200 });
      if (url.endsWith("/robots.txt")) {
        return new Response("Sitemap: https://www.ornek.com/sitemap.xml\n", { status: 200 });
      }
      if (url === "https://www.ornek.com/sitemap.xml") {
        return new Response(
          `<urlset><url><loc>https://www.ornek.com/urun-1</loc><image:loc>https://cdn.ornek.com/urun-1.jpg</image:loc></url></urlset>`,
          { status: 200, headers: { "content-type": "application/xml" } },
        );
      }
      if (method === "POST" && url.endsWith("/interactions")) {
        const govde =
          input instanceof Request
            ? ((await input.clone().json()) as Record<string, unknown>)
            : (JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
        interactionIstekleri.push(govde);
        return jsonYanit({ id: `int_${interactionIstekleri.length}`, status: "in_progress" });
      }
      const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
      if (id === "int_1") return tamamlananYanit(id, adim1Metni);
      if (id === "int_2") {
        return tamamlananYanit(
          id,
          JSON.stringify({
            matches: [],
            unmatched: [{ row_id: "1", reason: "Site haritasında bu model kodu yer almıyor." }],
          }),
        );
      }
      return tamamlananYanit(id, yedekMetni);
    }),
  );

  await faturayiArkaPlanaGonder(admin, "store-1", "fp-neden", "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
  await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
  expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBe("harita_eslestir");
  await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);
  expect(admin.kaydiOku()?.discovery_state.faturaAsama).toBe("yedek_arama");
  await arkaPlanFaturaSonucunuAl(admin, "store-1", "magaza", ISLEM_ID);

  expect(interactionIstekleri).toHaveLength(3);
  const kaydedilen = faturaIslemMocks.islemKaydet.mock.calls[0]?.[0] as {
    satirlar: Array<{ uyari?: string }>;
  };
  expect(kaydedilen.satirlar[0]?.uyari).toBe("Site haritasında bu model kodu yer almıyor.");
});

it("tüm kartlar hazırken alt taslak bölümü ve Taslak Ayrı Bölümde rozeti hiç çizilmez", () => {
  const satirlar = [faturaSatiri(), faturaSatiri({ model: "OR-2", ad: "İkinci Hazır Ürün" })];
  const html = kartListesi(satirlar);
  expect(html).not.toContain("Fotoğraf Bekleyen");

  const bolumler = faturaKartBolumleriniHazirla(faturaSatirlariniGrupla(satirlar), "tumu");
  expect(bolumler.ayriTaslakBolumu).toBe(false);
  expect(bolumler.kartBolumleri).toHaveLength(1);
  expect(bolumler.kartBolumleri[0].taslak).toBe(false);

  const yonetim = urunYonetimi([
    { ...TASLAK_URUN, image_urls: ["https://cdn.vixrex.com/urun.png"], is_visible: true },
  ]);
  expect(yonetim).not.toContain("Fotoğraf Bekleyen");
});

it("hazır kart yokken iki görselsiz taslak ve yükleniyor durumu çökmeden her kartı bir kez çizer", () => {
  const satirlar = [
    faturaSatiri({ model: "TS-A", ad: "Taslak A Ürün", katalog: null, sonuc: "eksik" }),
    faturaSatiri({ model: "TS-B", ad: "Taslak B Ürün", katalog: null, sonuc: "iz-yok", uyari: "Kaynak bulunamadı." }),
  ];
  const html = kartListesi(satirlar, { yukleniyor: true });
  expect(html).toContain("Fotoğraf Bekleyen 2 Taslak Ürün (Müşterilere Gizli)");
  expect(html.split('id="card-0"').length - 1).toBe(1);
  expect(html.split('id="card-1"').length - 1).toBe(1);
  expect(html).not.toContain("Bu filtrede gösterilecek ürün kartı yok.");

  const bolumler = faturaKartBolumleriniHazirla(faturaSatirlariniGrupla(satirlar), "tumu");
  expect(bolumler.ayriTaslakBolumu).toBe(true);
  expect(bolumler.kartBolumleri).toHaveLength(1);
  expect(bolumler.kartBolumleri[0].taslak).toBe(true);
});

it("boşluklu katalog kaynağı Resmî Katalog rozetini ve boş bağlantıyı basmaz, uyarı kartta tek kez görünür", () => {
  const uyari = "Kaynak adresi boş geldi; ürün taslakta tutuldu.";
  const html = kartListesi([
    faturaSatiri({ katalog: { ...ORNEK_KATALOG, kaynak: "   " }, sonuc: "eksik", uyari }),
  ]);
  expect(html).not.toContain("Resmî Katalog");
  expect(html).not.toContain('href=""');
  expect(html.split(uyari).length - 1).toBe(1);
});

it("hizmet şablonlu görselsiz taslak Fotoğraf Bekleyen bölümüne alınmaz", () => {
  const hizmet: OwnerProduct = {
    ...TASLAK_URUN,
    id: "p-hizmet",
    name: "Danışmanlık Hizmeti",
    product_categories: { name: "Hizmet", product_template_key: "service" },
  };
  const html = urunYonetimi([hizmet]);
  expect(html).toContain("Danışmanlık Hizmeti");
  expect(html).not.toContain("Fotoğraf Bekleyen");

  const genel = urunYonetimi([TASLAK_URUN]);
  expect(genel).toContain("Fotoğraf Bekleyen 1 Taslak Ürün (Müşterilere Gizli)");
});

it("logo reddi taslak sebebine dönüşür ve faturaKanitTaslakSebebi Kural 32 sırlarını temizler", async () => {
  const aciklama = "Üretici bağlantısındaki görsel gerçek ürün fotoğrafı yerine yalnızca marka logosu içerdiği için eklenmedi.";
  const markaLogosuKarari = {
    decisions: {
      create: async () => ({
        answers: {
          gercek_urun_gorseli: { type: "noul", noul: 0.08 },
          gorsel_turu: { type: "choice", choice: "marka_logosu" },
        },
      }),
    },
  };

  const dogrudan = await gercekUrunGorseliMiDogrula({
    buffer: Buffer.from([137, 80, 78, 71]),
    mimeType: "image/png",
    client: markaLogosuKarari,
  });
  expect(dogrudan.gecerli).toBe(false);
  expect(dogrudan.aciklama).toBe(aciklama);

  for (const anahtar of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_PUBLIC_URL", "NEXT_PUBLIC_R2_PUBLIC_URL"]) {
    vi.stubEnv(anahtar, "");
  }
  const png = await ornekUrunPng(64, 64);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(new Uint8Array(png), { status: 200, headers: { "content-type": "image/png" } })),
  );
  const girdi: HazirUrunGirdisi = {
    name: "Örnek Ürün",
    description: "",
    priceText: "100 TL",
    priceAmount: 100,
    imageUrls: ["https://www.ornek.com/urun.png"],
    categoryId: "cat-1",
    brand: "Örnek Marka",
    barcode: null,
    stockQuantity: 1,
    stockStatus: "Mevcut",
    metadata: {},
    variants: [],
  };
  const satir: DogrulanmisSatir = {
    satirId: "line-1",
    sonuc: "eksik",
    urunId: null,
    izinliGorseller: new Set(["https://www.ornek.com/urun.png"]),
    katalog: { kaynak: "https://www.ornek.com/urun" },
    alisBirimFiyati: null,
    varyant: "",
    beden: "",
  };
  gorselKancasi.kararIstemcisi = markaLogosuKarari;
  const aktarim = await faturaUrunGorselleriniAktar({
    admin: telifAdmin(),
    slug: "test-vitrin",
    girdi,
    satir,
    sonTarih: Date.now() + 60_000,
  });
  expect(aktarim.urunGorselleri).toEqual([]);
  expect(aktarim.taslakSebebi).toBe(aciklama);

  const kirli = `${aciklama} VKN: 1234567890 IBAN: TR33 0006 1005 1978 6457 8413 26 ETTN: 123e4567-e89b-12d3-a456-426614174000 %15 iskonto`;
  const temiz = faturaKanitTaslakSebebi({ taslakSebebi: kirli });
  expect(temiz).toContain("marka logosu");
  expect(temiz).not.toContain("1234567890");
  expect(temiz).not.toContain("TR33");
  expect(temiz).not.toContain("123e4567");
  expect(temiz).not.toContain("iskonto");
});

it("yeni ürün kaydında kanıt taslak sebebi Kural 32 temizliğinden geçer, boşalan sebep anahtarı kaldırılır", async () => {
  const rpcCagrilari: Array<{ ad: string; parametreler: Record<string, unknown> }> = [];
  const urunZinciri: Record<string, unknown> = {};
  urunZinciri.select = () => urunZinciri;
  urunZinciri.eq = () => urunZinciri;
  urunZinciri.maybeSingle = async () => ({ data: null, error: null });
  urunZinciri.then = (ok: (deger: { data: unknown[]; error: null }) => unknown) =>
    Promise.resolve({ data: [], error: null }).then(ok);
  const admin = {
    from: (tablo: string) =>
      tablo === "invoice_job_lines"
        ? {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    job_id: null,
                    product_id: null,
                    merge_candidate_product_id: null,
                    merge_decision: "ayri",
                    catalog_snapshot: null,
                  },
                  error: null,
                }),
              }),
            }),
          }
        : urunZinciri,
    rpc: async (ad: string, parametreler: Record<string, unknown>) => {
      rpcCagrilari.push({ ad, parametreler });
      return {
        data: { success: true, id: "yeni-urun-1", slug: "yeni-urun", created: true, kayit: "yeni" },
        error: null,
      };
    },
  } as unknown as SupabaseClient;

  const aciklama = "Üreticinin resmî sitesinde ürün fotoğrafı yayınlanmamış.";
  const hamSebep = `${aciklama} Toptancı Gizli Toptan Ltd VKN: 1234567890 IBAN: TR33 0006 1005 1978 6457 8413 26 %15 iskonto 90 gün vadeli ${"Katalog taraması sürdü ve ek sayfalar denetlendi. ".repeat(8)}`;
  const sonuc = await faturaUrununuKaydet(admin, {
    storeId: "store-1",
    editToken: "token-1",
    satirId: "line-1",
    girdi: { name: "Örnek Ürün", barcode: "8690000000001", priceAmount: 100 },
    kanit: { taslakSebebi: hamSebep, supplier_name: "Gizli Toptan Ltd", iskonto: "%15" },
    alisFiyati: 100,
  });

  expect(sonuc).toMatchObject({ durum: "kaydedildi", id: "yeni-urun-1", created: true, kayit: "yeni" });
  expect(rpcCagrilari).toHaveLength(1);
  expect(rpcCagrilari[0].ad).toBe("save_invoice_product");
  const kanit = rpcCagrilari[0].parametreler.p_evidence as Record<string, unknown>;
  const taslakSebebi = String(kanit.taslakSebebi ?? "");
  expect(taslakSebebi).toContain(aciklama);
  expect(taslakSebebi).not.toContain("1234567890");
  expect(taslakSebebi).not.toContain("TR33");
  expect(taslakSebebi).not.toMatch(/iskonto/i);
  expect(taslakSebebi).not.toMatch(/vade/i);
  expect(taslakSebebi).toHaveLength(280);
  expect(kanit.supplier_name).toBeUndefined();
  expect(kanit.iskonto).toBeUndefined();

  rpcCagrilari.length = 0;
  await faturaUrununuKaydet(admin, {
    storeId: "store-1",
    editToken: "token-1",
    satirId: "line-1",
    girdi: { name: "Örnek Ürün", barcode: "8690000000001", priceAmount: 100 },
    kanit: { taslakSebebi: "1234567890 %15 iskonto" },
    alisFiyati: 100,
  });
  const bosKanit = rpcCagrilari[0].parametreler.p_evidence as Record<string, unknown>;
  expect("taslakSebebi" in bosKanit).toBe(false);
});

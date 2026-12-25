import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { deflateSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

const mocks = vi.hoisted(() => ({
  islemKaydet: vi.fn(),
  admin: vi.fn(),
  rpc: vi.fn(),
  cookies: vi.fn(),
  verifyOwnerSession: vi.fn(),
  ownerSessionStillActive: vi.fn(),
  verifyStoreEditToken: vi.fn(),
  faturayiArkaPlanaGonder: vi.fn(),
  stateIndex: 0,
  stateValues: {} as Record<number, unknown>,
}));

vi.mock("@/lib/faturaIslemKaydi", async (original) => ({
  ...(await original<typeof import("@/lib/faturaIslemKaydi")>()),
  islemKaydet: mocks.islemKaydet,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mocks.admin,
}));

vi.mock("next/headers", () => ({
  cookies: mocks.cookies,
}));

vi.mock("@/lib/ownerSession", async (original) => ({
  ...(await original<typeof import("@/lib/ownerSession")>()),
  verifyOwnerSession: mocks.verifyOwnerSession,
}));

vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: mocks.ownerSessionStillActive,
}));

vi.mock("@/lib/instagramServer", () => ({
  verifyStoreEditToken: mocks.verifyStoreEditToken,
}));

vi.mock("@/lib/faturaArkaPlanIslemi", async (original) => {
  const gercek = await original<typeof import("@/lib/faturaArkaPlanIslemi")>();
  return {
    ...gercek,
    faturayiArkaPlanaGonder: mocks.faturayiArkaPlanaGonder,
  };
});

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      const idx = mocks.stateIndex++;
      return actual.useState(Object.hasOwn(mocks.stateValues, idx) ? mocks.stateValues[idx] : initial);
    },
  };
});

import {
  kural32MetinTemizle,
  kural32NesneTemizle,
} from "@/lib/faturaUrunHazirlama";
import { googleFaturaInteractionBaslat } from "@/lib/faturaPriz";
import { arkaPlanFaturaSonucunuAl } from "@/lib/faturaArkaPlanIslemi";
import { islemYaniti, islemiYukle } from "@/lib/faturaIslemOku";
import InvoiceToProducts from "@/components/owner/InvoiceToProducts";
import { POST as faturaOkuPost } from "@/app/api/fatura-oku/route";

const ISLEM_ID = "33333333-3333-4333-8333-333333333333";

function sahtePdf(sayfaSayisi: number, sikistirilmisObjStm = false): Uint8Array {
  const sayfalar = Array.from({ length: sayfaSayisi }, (_, i) => `${i + 10} 0 obj << /Type /Page >> endobj`).join("\n");
  if (!sikistirilmisObjStm) {
    const icerik = `%PDF-1.4\n1 0 obj << /Type /Pages /Count ${sayfaSayisi} >> endobj\n${sayfalar}\n%%EOF`;
    return new Uint8Array(Buffer.from(icerik, "latin1"));
  }
  const akisVerisi = deflateSync(Buffer.from(`<< /Type /Pages /Count ${sayfaSayisi} >>\n${sayfalar}`, "latin1"));
  const bas = Buffer.from("%PDF-1.5\n1 0 obj << /Type /ObjStm /Length 100 >> stream\n", "latin1");
  const son = Buffer.from("\nendstream\nendobj\n%%EOF", "latin1");
  return new Uint8Array(Buffer.concat([bas, akisVerisi, son]));
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("Kural 32 ticari sır zırhı (A2) ve alış fiyatı koruması", () => {
  it("kural32MetinTemizle IBAN, ETTN/UUID, VKN/TCKN ve açık iskonto/vade ibarelerini temizler", () => {
    const temiz = kural32MetinTemizle(
      "Mavi Jean TR33 0006 1005 1978 6457 8413 26 TR330006100519786457841326 550e8400-e29b-41d4-a716-446655440000 1234567890 %15 iskonto İskonto: 120 TL 60 gün vade Vade: 45 gün Alış fiyatı 120 TL",
    );
    expect(temiz).toBe("Mavi Jean Alış fiyatı 120 TL");
    expect(temiz).not.toContain("TR33");
    expect(temiz).not.toContain("550e8400");
    expect(temiz).not.toContain("1234567890");
    expect(temiz.toLocaleLowerCase("tr-TR")).not.toContain("iskonto");
    expect(temiz.toLocaleLowerCase("tr-TR")).not.toContain("vade");
  });

  it("kural32NesneTemizle yeni ticari sır anahtarlarını siler ve unit_price/birimFiyat/alisFiyati alanlarını korur", () => {
    const temiz = kural32NesneTemizle({
      ad: "Bebek Tulum",
      supplier_name: "Gizli Toptancı",
      supplier_address: "Merter Mah. No:12",
      tedarikci: "Gizli Toptancı",
      tedarikci_adres: "İstanbul",
      vade: "60 gün",
      tevkifat: "5/10",
      dipnot: "Özel vade anlaşması",
      cari_kodu: "CR-102",
      musteri_no: "M-88",
      irsaliye: "IRS-901",
      vergi_dairesi: "Güngören VD",
      seri_no: "A01",
      unit_price: 215,
      birimFiyat: 215,
      alisFiyati: 215,
      alisBirimFiyat: 215,
    });

    expect(temiz.ad).toBe("Bebek Tulum");
    expect(temiz.unit_price).toBe(215);
    expect(temiz.birimFiyat).toBe(215);
    expect(temiz.alisFiyati).toBe(215);
    expect(temiz.alisBirimFiyat).toBe(215);
    for (const yasakli of [
      "supplier_name",
      "supplier_address",
      "tedarikci",
      "tedarikci_adres",
      "vade",
      "tevkifat",
      "dipnot",
      "cari_kodu",
      "musteri_no",
      "irsaliye",
      "vergi_dairesi",
      "seri_no",
    ]) {
      expect(temiz).not.toHaveProperty(yasakli);
    }
  });

  it("googleFaturaInteractionBaslat API anahtarını URL yerine x-goog-api-key başlığında gönderir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-gemini-header-key");
    let yakalananUrl = "";
    let yakalananHeaders = new Headers();
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      yakalananUrl = input instanceof Request ? input.url : String(input);
      yakalananHeaders = new Headers(input instanceof Request ? input.headers : init?.headers);
      return new Response(
        JSON.stringify({
          id: "int_grounding_hdr_1",
          status: "in_progress",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionBaslat("data:image/png;base64,iVBORw0KGgo=", fetcher);
    expect(sonuc.interactionId).toBe("int_grounding_hdr_1");
    expect(yakalananUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    );
    expect(yakalananUrl).not.toContain("key=");
    expect(yakalananHeaders.get("x-goog-api-key")).toBe("unit-test-gemini-header-key");
  });

  it("Google Interactions arkaPlanFaturaSonucunuAl islemKaydet çağrısında 4 sütunlu ticari sırları boş/null kaydeder ve alisBirimFiyat korur", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-gemini-key");
    mocks.islemKaydet.mockResolvedValue(ISLEM_ID);

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = (input instanceof Request ? input.method : init?.method) ?? "GET";
      if (method === "DELETE") {
        return new Response("", { status: 200 });
      }
      return new Response(
        JSON.stringify({
          id: "int_kural32_1",
          status: "completed",
          model: "gemini-3-flash-preview",
          usage: {
            total_input_tokens: 1200,
            total_output_tokens: 300,
            total_thought_tokens: 100,
            total_tool_use_tokens: 200,
            total_tokens: 1800,
            grounding_tool_count: [{ type: "google_search", count: 4 }],
          },
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                subtotal_amount: 1000,
                vat_amount: 100,
                total_amount: 1100,
                items: [
                  {
                    row_id: "1",
                    title: "Mavi Jake Jean TR330006100519786457841326 1234567890 %15 iskonto 60 gün vade",
                    brand: "Mavi",
                    model: "004222",
                    barcode: "8691234567890",
                    variant: "SYH",
                    size: "M",
                    quantity: 2,
                    unit: "adet",
                    unit_price: 500,
                    category: "Pantolon",
                    short_description: "Denim pantolon 550e8400-e29b-41d4-a716-446655440000",
                    official_domain: "mavi.com",
                    official_product_url: "https://www.mavi.com/jake",
                    selected_image_url: "https://img-mavi.akinoncdn.com/products/jake.jpg",
                    image_urls: ["https://img-mavi.akinoncdn.com/products/jake.jpg"],
                  },
                ],
              }),
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    let guncellendi = false;
    const admin = {
      rpc: vi.fn(async () => ({ data: null, error: null })),
      from: (tablo: string) => {
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = () => z;
        z.in = () => z;
        z.order = () => z;
        z.is = () => z;
        z.update = () => {
          guncellendi = true;
          return z;
        };
        z.maybeSingle = async () => {
          if (tablo === "invoice_jobs") {
            if (!guncellendi) {
              return {
                data: {
                  id: ISLEM_ID,
                  document_fingerprint: "fp-1",
                  ingest_complete: false,
                  discovery_state: {
                    googleInteractionId: "int_kural32_1",
                    googleInteractionStatus: "in_progress",
                  },
                },
                error: null,
              };
            }
            return {
              data: {
                id: ISLEM_ID,
                status: "eslestirme",
                supplier_name: "",
                supplier_tax_id: "",
                supplier_address: "",
                supplier_site: "",
                supplier_trace: null,
                document_adet: 2,
                document_total: 1100,
                document_warning: "",
                document_type: "fatura",
                document_no: "",
                document_date: null,
                goods_total: 1000,
                vat_total: 100,
                discount_total: null,
                payable_total: 1100,
                same_purchase_of: null,
              },
              error: null,
            };
          }
          if (tablo === "stores") {
            return { data: { id: "store-1", edit_token: "et-1", name: "Test Mağaza" }, error: null };
          }
          return { data: null, error: null };
        };
        z.then = (basari: never, alici: never) => {
          if (tablo === "invoice_jobs") {
            return Promise.resolve({ data: null, error: null }).then(basari, alici);
          }
          if (tablo === "invoice_job_lines") {
            return Promise.resolve({
              data: [
                {
                  id: "satir-1",
                  line_index: 0,
                  raw_line: "Mavi Jake Jean",
                  model: "004222",
                  product_name: "Mavi Jake Jean",
                  barcode: "8691234567890",
                  variant_name: "SYH",
                  size_text: "M",
                  brand: "Mavi",
                  qty: 2,
                  qty_unit: "adet",
                  unit_price: 500,
                  line_total: 1000,
                  confidence: 1,
                  outcome: "kanitli",
                  catalog_snapshot: {},
                  owner_state: {
                    satisFiyati: "900",
                    stok: "2",
                    stokOnaylandi: true,
                    kategoriId: "",
                    onayli: false,
                    esnafGorselleri: [],
                  },
                  product_id: "urun-1",
                },
              ],
              error: null,
            }).then(basari, alici);
          }
          if (tablo === "products") {
            return Promise.resolve({ data: [{ id: "urun-1", is_visible: false, fatura_kanit: {}, image_urls: [] }], error: null }).then(basari, alici);
          }
          return Promise.resolve({ data: [], error: null }).then(basari, alici);
        };
        return z;
      },
    } as unknown as SupabaseClient;

    await arkaPlanFaturaSonucunuAl(admin, "store-1", "test-magaza", ISLEM_ID);

    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0][0];
    expect(kaydedilen.tedarikci).toBe("");
    expect(kaydedilen.tedarikciVergiNo).toBe("");
    expect(kaydedilen.tedarikciAdres).toBe("");
    expect(kaydedilen.belgeNo).toBe("");
    expect(kaydedilen.belgeTarihi).toBe("");
    expect(kaydedilen.indirimTutari).toBeNull();
    expect(kaydedilen.satirlar[0].ad).toBe("Mavi Jake Jean");
    expect(kaydedilen.satirlar[0].siteAciklama).toBe("Denim pantolon");
    expect(kaydedilen.satirlar[0].alisBirimFiyat).toBe(500);
    expect(kaydedilen.satirlar[0].katalog.firma).toBe("");
  });

  it("islemiYukle ve islemYaniti eski DB kaydındaki ticari sırları sıfırlar, alisBirimFiyat değerini korur", async () => {
    const admin = {
      from: (tablo: string) => {
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = () => z;
        z.in = () => z;
        z.order = () => z;
        z.maybeSingle = async () =>
          tablo === "invoice_jobs"
            ? {
                data: {
                  id: ISLEM_ID,
                  status: "inceleme",
                  supplier_name: "Gizli Toptancı A.Ş.",
                  supplier_tax_id: "9988776655",
                  supplier_address: "Merter Sokak No 5",
                  supplier_site: "https://mavi.com",
                  supplier_trace: { ip: "1.2.3.4" },
                  document_adet: 2,
                  document_total: 1000,
                  document_warning: null,
                  document_type: "e-arsiv",
                  document_no: "GIB20269999",
                  document_date: "2026-11-18",
                  goods_total: 1000,
                  vat_total: 100,
                  discount_total: 150,
                  payable_total: 950,
                  discovery_state: {
                    sinirDoldu: false,
                    presetCevabi: {
                      belgeEkleri: { iban: "TR330006100519786457841326", vade: "60 gün" },
                      gruplar: [],
                      uyarilar: [],
                    },
                  },
                },
                error: null,
              }
            : { data: null, error: null };
        z.then = (basari: never, alici: never) =>
          Promise.resolve({
            data:
              tablo === "invoice_job_lines"
                ? [
                    {
                      id: "satir-1",
                      line_index: 0,
                      raw_line: "MAVI JEAN",
                      model: "004222",
                      product_name: "Mavi Jake Jean",
                      barcode: "8691234567890",
                      variant_name: "SYH",
                      size_text: "M",
                      brand: "Mavi",
                      qty: 2,
                      qty_unit: "adet",
                      unit_price: 425.75,
                      line_total: 851.5,
                      confidence: 0.95,
                      outcome: "kanitli",
                      catalog_snapshot: null,
                      conflict_snapshot: null,
                      owner_state: null,
                      product_id: null,
                    },
                  ]
                : [],
            error: null,
          }).then(basari, alici);
        return z;
      },
    } as unknown as SupabaseClient;

    const yuklenen = await islemiYukle(admin, "store-1", ISLEM_ID);
    expect(yuklenen).not.toBeNull();
    expect(yuklenen?.tedarikci).toBe("");
    expect(yuklenen?.tedarikciVergiNo).toBe("");
    expect(yuklenen?.tedarikciAdres).toBe("");
    expect(yuklenen?.tedarikciDijitalIz).toBeNull();
    expect(yuklenen?.belge.belgeNo).toBe("");
    expect(yuklenen?.belge.belgeTarihi).toBeNull();
    expect(yuklenen?.belge.indirimTutari).toBeNull();
    expect(yuklenen?.satirlar[0].alisBirimFiyat).toBe(425.75);

    const yanit = islemYaniti(yuklenen!);
    expect(yanit.tedarikci).toBe("");
    expect(yanit.tedarikciVergiNo).toBe("");
    expect(yanit.tedarikciAdres).toBe("");
    expect(yanit.tedarikciDijitalIz).toBeNull();
    expect(yanit.belgeEkleri).toEqual({});
    expect(yanit.belge).toMatchObject({
      belgeNo: "",
      belgeTarihi: null,
      indirimTutari: null,
    });
    expect((yanit.satirlar as Array<{ alisBirimFiyat: number }>)[0].alisBirimFiyat).toBe(425.75);
  });

  it("InvoiceToProducts urunler ekranında toptancı VKN/adres/unvan bilgisini göstermez", () => {
    mocks.stateIndex = 0;
    const satir = {
      satirId: "satir-1",
      hamSatir: "MAVI JEAN",
      model: "004222",
      ad: "Mavi Jean",
      barkod: "8691234567890",
      varyant: "SYH",
      beden: "M",
      marka: "Mavi",
      adet: 2,
      birim: "adet",
      alisBirimFiyat: 425,
      satirToplam: 850,
      guven: 0.95,
      katalog: null,
      sonuc: "kanitli" as const,
      satisFiyati: "699",
      stok: "2",
      stokOnaylandi: true,
      kategoriId: "",
      onayli: false,
      seciliGorseller: [],
      yeniGorselUrl: "",
      esnafGorselleri: [],
      acik: false,
      urunId: null,
      birlestirmeAdayi: null,
      birlestirmeKarari: null,
    };
    mocks.stateValues = {
      0: "urunler",
      1: {
        satirlar: [satir],
        belgeAdedi: 2,
        belgeToplami: 850,
        tedarikci: "GİZLİ TOPTANCI LİMİTED",
        tedarikciVergiNo: "9876543210",
        tedarikciAdres: "GİZLİ ADRES CADDESİ NO:99",
      },
      2: [satir],
    };

    const html = renderToStaticMarkup(
      createElement(InvoiceToProducts, {
        storeSlug: "test-vitrin",
        onUploaded: async () => {},
      }),
    );

    expect(html).not.toContain("9876543210");
    expect(html).not.toContain("GİZLİ ADRES CADDESİ NO:99");
    expect(html).not.toContain("Vergi no:");
    expect(html).not.toContain("Adres:");
    expect(html).not.toContain("Firma: GİZLİ TOPTANCI LİMİTED");
    expect(html).toContain("Belgede toplam miktar: 2");
  });
});

describe("fatura-oku PDF sayfa sınırı (B1)", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-pdf-gemini-key");
    mocks.cookies.mockResolvedValue({ get: () => ({ value: "session-cookie" }) });
    mocks.verifyOwnerSession.mockReturnValue({ slug: "ornek-vitrin" });
    mocks.ownerSessionStillActive.mockResolvedValue(true);
    mocks.faturayiArkaPlanaGonder.mockResolvedValue(ISLEM_ID);
    mocks.rpc.mockResolvedValue({ data: [{ allowed: true, retry_after_seconds: 0 }], error: null });
    mocks.admin.mockReturnValue({
      rpc: mocks.rpc,
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: { id: "u1", is_anonymous: false } },
          error: null,
        })),
      },
      from: (tablo: string) => {
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = () => z;
        z.neq = () => z;
        z.maybeSingle = async () =>
          tablo === "stores" ? { data: { id: "store-1", is_published: true, user_id: "u1", premium_expires_at: "2099-01-01T00:00:00.000Z" }, error: null } : { data: null, error: null };
        z.then = (basari: never, hata: never) =>
          Promise.resolve({ data: null, error: null, count: 0 }).then(basari, hata);
        return z;
      },
    });
  });

  function pdfIstegi(dosyalar: Uint8Array[]): NextRequest {
    const form = new FormData();
    form.set("slug", "ornek-vitrin");
    dosyalar.forEach((bayt, idx) => {
      form.append("dosya", new File([Buffer.from(bayt)], `fatura-${idx + 1}.pdf`, { type: "application/pdf" }));
    });
    return new NextRequest("http://localhost/api/fatura-oku", {
      method: "POST",
      headers: { Authorization: "Bearer test-token" },
      body: form,
    });
  }

  it("normal 1-3 sayfalık PDF yüklemesini kabul eder", async () => {
    const cevap = await faturaOkuPost(pdfIstegi([sahtePdf(3)]));
    expect(cevap.status).toBe(202);
    expect(mocks.faturayiArkaPlanaGonder).toHaveBeenCalledTimes(1);
  });

  it("aşırı çok sayfalı PDF veya sıkıştırılmış ObjStm PDF saldırısını 400 ile reddeder", async () => {
    const cokSayfali = await faturaOkuPost(pdfIstegi([sahtePdf(15)]));
    expect(cokSayfali.status).toBe(400);

    const sikistirilmisCokSayfali = await faturaOkuPost(pdfIstegi([sahtePdf(12, true)]));
    expect(sikistirilmisCokSayfali.status).toBe(400);

    const ikiCokSayfali = await faturaOkuPost(pdfIstegi([sahtePdf(2), sahtePdf(2)]));
    expect(ikiCokSayfali.status).toBe(400);

    expect(mocks.faturayiArkaPlanaGonder).not.toHaveBeenCalled();
  });
});


describe("fatura-oku kota vanasi", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-pdf-gemini-key");
    mocks.cookies.mockResolvedValue({ get: () => ({ value: "session-cookie" }) });
    mocks.verifyOwnerSession.mockReturnValue({ slug: "ornek-vitrin" });
    mocks.ownerSessionStillActive.mockResolvedValue(true);
    mocks.faturayiArkaPlanaGonder.mockResolvedValue(ISLEM_ID);
    mocks.rpc.mockResolvedValue({ data: [{ allowed: true, retry_after_seconds: 0 }], error: null });
  });

  function istek(): NextRequest {
    const form = new FormData();
    form.set("slug", "ornek-vitrin");
    form.append("dosya", new File([Buffer.from(sahtePdf(1))], "fatura.pdf", { type: "application/pdf" }));
    return new NextRequest("http://localhost/api/fatura-oku", {
      method: "POST",
      headers: { Authorization: "Bearer test-token" },
      body: form,
    });
  }

  function adminKur(opts: { premium_expires_at?: string | null; is_published?: boolean; user_id?: string | null; count?: number; rpcSonuc?: unknown }) {
    const rpc = vi.fn(async () => ({ data: opts.rpcSonuc ?? [{ allowed: true, retry_after_seconds: 0 }], error: null }));
    const admin = {
      rpc,
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: { id: opts.user_id ?? "u1", is_anonymous: false } },
          error: null,
        })),
      },
      from: (tablo: string) => {
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = () => z;
        z.neq = () => z;
        z.maybeSingle = async () => {
          if (tablo === "stores") {
            return {
              data: {
                id: "store-1",
                is_published: opts.is_published ?? true,
                user_id: opts.user_id ?? "u1",
                created_at: new Date().toISOString(),
                trial_started_at: new Date().toISOString(),
                premium_expires_at: Object.prototype.hasOwnProperty.call(opts, "premium_expires_at") ? opts.premium_expires_at : null,
              },
              error: null,
            };
          }
          return { data: null, error: null };
        };
        z.then = (basari: never, hata: never) =>
          Promise.resolve({ data: null, error: null, count: opts.count ?? 0 }).then(basari, hata);
        return z;
      },
    };
    mocks.admin.mockReturnValue(admin);
    return { rpc, admin };
  }

  it("premium olmayan vitrinde 2 farkli fatura varsa yeni faturayi reddeder", async () => {
    adminKur({ premium_expires_at: null, count: 2 });
    const cevap = await faturaOkuPost(istek());
    expect(cevap.status).toBe(429);
    const govde = await cevap.json();
    expect(String(govde.hata)).toContain("en fazla 2");
    expect(mocks.faturayiArkaPlanaGonder).not.toHaveBeenCalled();
  });

  it("suresi dolmus premium vitrinde 2 farkli fatura varsa yeni faturayi reddeder", async () => {
    adminKur({ premium_expires_at: "2000-01-01T00:00:00.000Z", count: 2 });
    const cevap = await faturaOkuPost(istek());
    expect(cevap.status).toBe(429);
    expect(mocks.faturayiArkaPlanaGonder).not.toHaveBeenCalled();
  });

  it("premium olmayan vitrinde 1 farkli fatura varsa yeni farkli faturaya izin verir", async () => {
    adminKur({ premium_expires_at: null, count: 1 });
    const cevap = await faturaOkuPost(istek());
    expect(cevap.status).toBe(202);
    expect(mocks.faturayiArkaPlanaGonder).toHaveBeenCalledTimes(1);
  });

  it("premium vitrinde gunluk 5 kota dolunca 429 doner", async () => {
    const { rpc } = adminKur({
      premium_expires_at: "2099-01-01T00:00:00.000Z",
      rpcSonuc: [{ allowed: false, retry_after_seconds: 120 }],
    });
    const cevap = await faturaOkuPost(istek());
    expect(cevap.status).toBe(429);
    const govde = await cevap.json();
    expect(String(govde.hata)).toContain("Günlük");
    expect(mocks.faturayiArkaPlanaGonder).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "fatura_oku_premium_gunluk:store-1",
      p_max_requests: 5,
      p_window_seconds: 86_400,
    }));
  });

  it("premium vitrinde 30 gunluk 40 kota dolunca 429 doner", async () => {
    const rpc = vi.fn(async (_name: string, args: Record<string, unknown>) => {
      if (args.p_window_seconds === 86_400) return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      return { data: [{ allowed: false, retry_after_seconds: 300 }], error: null };
    });
    mocks.admin.mockReturnValue({
      rpc,
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: { id: "u1", is_anonymous: false } },
          error: null,
        })),
      },
      from: (tablo: string) => {
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = () => z;
        z.neq = () => z;
        z.maybeSingle = async () =>
          tablo === "stores"
            ? { data: { id: "store-1", is_published: true, user_id: "u1", premium_expires_at: "2099-01-01T00:00:00.000Z" }, error: null }
            : { data: null, error: null };
        z.then = (basari: never, hata: never) => Promise.resolve({ data: null, error: null, count: 0 }).then(basari, hata);
        return z;
      },
    });

    const cevap = await faturaOkuPost(istek());
    expect(cevap.status).toBe(429);
    const govde = await cevap.json();
    expect(String(govde.hata)).toContain("30 günlük");
    expect(mocks.faturayiArkaPlanaGonder).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "fatura_oku_premium_30gun:store-1",
      p_max_requests: 10,
      p_window_seconds: 2_592_000,
    }));
  });

  it("premium vitrinde kota uygunsa faturayi kabul eder", async () => {
    const { rpc } = adminKur({ premium_expires_at: "2099-01-01T00:00:00.000Z" });
    const cevap = await faturaOkuPost(istek());
    expect(cevap.status).toBe(202);
    expect(mocks.faturayiArkaPlanaGonder).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_max_requests: 5,
      p_window_seconds: 86_400,
    }));
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_max_requests: 10,
      p_window_seconds: 2_592_000,
    }));
  });
});

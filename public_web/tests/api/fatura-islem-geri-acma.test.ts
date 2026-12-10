import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  admin: vi.fn(),
  rpc: vi.fn(),
  yetki: vi.fn(),
  after: vi.fn(),
  taslakHazirla: vi.fn(),
  arkaPlanSonuc: vi.fn(),
}));
vi.mock("next/server", async (original) => ({
  ...await original<typeof import("next/server")>(),
  after: mocks.after,
}));
vi.mock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: mocks.admin }));
vi.mock("@/lib/faturaYetki", () => ({ sahipYetkisi: mocks.yetki }));
vi.mock("@/lib/faturaOtomatikTaslakKaydi", async (original) => ({
  ...await original<typeof import("@/lib/faturaOtomatikTaslakKaydi")>(),
  faturaTaslakYanitiniHazirla: mocks.taslakHazirla,
}));
vi.mock("@/lib/faturaArkaPlanIslemi", async (original) => ({
  ...await original<typeof import("@/lib/faturaArkaPlanIslemi")>(),
  arkaPlanFaturaSonucunuAl: mocks.arkaPlanSonuc,
}));

import { DELETE, GET, PUT } from "@/app/api/fatura-islem/route";
import { islemiYukle, sahipDurumunuTemizle } from "@/lib/faturaIslemOku";

const ISLEM = "22222222-2222-4222-8222-222222222222";

interface TabloVerisi {
  tekil?: unknown;
  liste?: unknown[];
  sayi?: number;
  hata?: { message: string } | null;
}

function sahteAdmin(tablolar: Record<string, TabloVerisi>, guncellemeler: unknown[] = []) {
  return {
    rpc: mocks.rpc,
    from: (tablo: string) => {
      const veri = tablolar[tablo] ?? {};
      const z: Record<string, unknown> = {};
      z.select = () => z;
      z.eq = () => z;
      z.is = () => z;
      z.in = () => z;
      z.order = () => z;
      z.limit = () => z;
      z.update = (govde: unknown) => {
        guncellemeler.push({ tablo, govde });
        return z;
      };
      z.maybeSingle = async () => ({ data: veri.tekil ?? null, error: null });
      z.then = (basari: never, alici: never) =>
        Promise.resolve({
          data: veri.liste ?? null,
          count: veri.sayi ?? (veri.liste ? veri.liste.length : 0),
          error: veri.hata ?? null,
        }).then(basari, alici);
      return z;
    },
  } as never;
}

const KATALOG = {
  firma: "Işılay",
  kaynakFirma: "Işılay",
  dayanak: "kod",
  resmiAd: "IŞILAY 16747 İnterlok Penye Erkek Takım",
  marka: "Işılay",
  aciklama: "Pamuklu",
  gorseller: ["https://isilay.example/16747.jpg"],
  gorselAdaylari: ["https://isilay.example/16747.jpg"],
  kaynak: "https://isilay.example/urun/16747",
};

describe("işlemi kapatıp yeniden açma", () => {
  it("kayıtlı satır kart, uyarı ve esnaf girdileriyle birlikte aynı haliyle döner", async () => {
    const admin = sahteAdmin({
      products: {
        liste: [{
          id: "urun-7",
          image_urls: [
            "https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/shelf-images/store-1/products/fatura/x.webp",
            "https://cdn.myikas.com/images/x.webp",
          ],
        }],
      },
      invoice_jobs: {
        tekil: {
          id: ISLEM,
          status: "inceleme",
          supplier_name: "Glisa Tekstil",
          supplier_tax_id: "1234567890",
          supplier_address: "",
          supplier_site: "",
          document_adet: 8,
          document_total: 3600,
          document_warning: "",
          document_type: "e-arsiv",
          document_no: "GLS2026000123",
          document_date: "2026-09-29",
          goods_total: 3600,
          vat_total: 360,
          discount_total: null,
          payable_total: 3960,
        },
      },
      invoice_job_lines: {
        liste: [
          {
            id: "satir-1",
            line_index: 0,
            raw_line: "16747 Interlok 8 450,00 3600,00",
            model: "16747",
            product_name: "Interlok Penye Erkek Takım",
            barcode: "",
            variant_name: "",
            size_text: "",
            brand: "Işılay",
            qty: 8,
            unit_price: 450,
            line_total: 3600,
            confidence: 0.9,
            outcome: "kanitli",
            warning: "",
            catalog_snapshot: KATALOG,
            conflict_snapshot: null,
            owner_state: {
              satisFiyati: "599",
              stok: "8",
              stokOnaylandi: true,
              kategoriId: "kategori-1",
              onayli: false,
              esnafGorselleri: [],
            },
            product_id: "urun-7",
          },
        ],
      },
    });

    const islem = await islemiYukle(admin, "store-1", ISLEM);

    expect(islem?.tedarikci).toBe("");
    expect(islem?.tedarikciVergiNo).toBe("");
    expect(islem?.belge.belgeNo).toBe("");
    expect(islem?.satirlar[0].alisBirimFiyat).toBe(450);
    expect(islem?.belge.malBedeli).toBe(3600);
    expect(islem?.belge.odenecekToplam).toBe(3960);
    expect(islem?.satirlar[0].katalog?.resmiAd).toContain("16747");
    expect(islem?.satirlar[0].sonuc).toBe("kanitli");
    expect(islem?.satirlar[0].sahipDurumu?.satisFiyati).toBe("599");
    expect(islem?.satirlar[0].urunId).toBe("urun-7");
    expect(islem?.satirlar[0].gorsel).toBe(
      "https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/shelf-images/store-1/products/fatura/x.webp",
    );
  });

  it("başka vitrinin ya da olmayan işlem açılmaz", async () => {
    const admin = sahteAdmin({ invoice_jobs: {} });
    expect(await islemiYukle(admin, "store-1", ISLEM)).toBeNull();
  });

  it("esnaf girdileri temizlenir: uzun metin kesilir, https olmayan görsel atılır", () => {
    const temiz = sahipDurumunuTemizle({
      satisFiyati: "5".repeat(50),
      stok: "12",
      stokOnaylandi: "evet",
      kategoriId: "k1",
      onayli: true,
      esnafGorselleri: ["https://depo.example/a.jpg", "http://kotu.example/b.jpg", 42],
    });

    expect(temiz?.satisFiyati).toHaveLength(20);
    expect(temiz?.stokOnaylandi).toBe(false);
    expect(temiz?.onayli).toBe(true);
    expect(temiz?.esnafGorselleri).toEqual(["https://depo.example/a.jpg"]);
    expect(sahipDurumunuTemizle("x")).toBeNull();
  });
});

describe("fatura-islem ucu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rpc.mockImplementation(async (ad: string) => {
      if (ad === "consume_assistant_request") {
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      }
      return { data: { success: true, kaydedilen: 1 }, error: null };
    });
    mocks.yetki.mockResolvedValue({ tamam: true, storeId: "store-1", slug: "deneme-vitrin" });
  });

  it("yetkisiz istek reddedilir", async () => {
    mocks.yetki.mockResolvedValue({ tamam: false, durum: 401, hata: "Oturumun geçersiz veya süresi dolmuş." });
    mocks.admin.mockReturnValue(sahteAdmin({}));

    const cevap = await GET(new NextRequest("http://localhost/api/fatura-islem?slug=deneme-vitrin"));

    expect(cevap.status).toBe(401);
  });

  it("işlem kimliği verilmezse son işlemler listelenir", async () => {
    mocks.admin.mockReturnValue(
      sahteAdmin({
        invoice_jobs: {
          liste: [{
            id: ISLEM,
            status: "inceleme",
            supplier_name: "Glisa",
            created_at: "2026-09-30T10:00:00Z",
            invoice_job_lines: [{ count: 3 }],
            invoice_provider_runs: [{ state: "processed", error_code: null }],
          }],
        },
      }),
    );

    const govde = await (
      await GET(new NextRequest("http://localhost/api/fatura-islem?slug=deneme-vitrin"))
    ).json();

    expect(govde.islemler).toHaveLength(1);
    expect(govde.islemler[0]).toMatchObject({ islemKimligi: ISLEM, tedarikci: "", satirSayisi: 3 });
    expect(JSON.stringify(govde)).not.toContain("Glisa");
  });

  it("esnaf girdileri satıra kaydedilir", async () => {
    const guncellemeler: unknown[] = [];
    mocks.admin.mockReturnValue(
      sahteAdmin({ invoice_jobs: { tekil: { id: ISLEM } }, invoice_job_lines: {} }, guncellemeler),
    );

    const cevap = await PUT(
      new NextRequest("http://localhost/api/fatura-islem", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slug: "deneme-vitrin",
          islemKimligi: ISLEM,
          satirlar: [
            {
              satirSirasi: 0,
              sahipDurumu: { satisFiyati: "599", stok: "8", stokOnaylandi: true, onayli: false },
            },
          ],
        }),
      }),
    );

    expect(cevap.status).toBe(200);
    expect(guncellemeler).toHaveLength(0);
    expect(mocks.rpc).toHaveBeenCalledWith("save_invoice_owner_state", expect.objectContaining({
      p_store_id: "store-1", p_job_id: ISLEM,
      p_updates: [expect.objectContaining({ satirSirasi: 0, sahipDurumu: expect.objectContaining({ satisFiyati: "599" }) })],
    }));
  });

  it("RPC sıfır satır kaydettiyse başarılı PUT dönmez", async () => {
    mocks.admin.mockReturnValue(sahteAdmin({}));
    mocks.rpc.mockResolvedValueOnce({ data: { success: true, kaydedilen: 0 }, error: null });
    const cevap = await PUT(new NextRequest("http://localhost/api/fatura-islem", {
      method: "PUT", headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug: "deneme-vitrin", islemKimligi: ISLEM,
        satirlar: [{ satirSirasi: 0, sahipDurumu: { satisFiyati: "599", stok: "8", stokOnaylandi: true, onayli: true } }] }),
    }));
    expect(cevap.status).toBe(404);
    expect(mocks.rpc).toHaveBeenCalledOnce();
  });

  it("geçersiz satır sırası ya da boş liste reddedilir", async () => {
    mocks.admin.mockReturnValue(sahteAdmin({}));
    const istek = (satirlar: unknown) =>
      new NextRequest("http://localhost/api/fatura-islem", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: "deneme-vitrin", islemKimligi: ISLEM, satirlar }),
      });

    expect((await PUT(istek([]))).status).toBe(422);
    expect((await PUT(istek([{ satirSirasi: -1, sahipDurumu: {} }]))).status).toBe(422);
  });
});

describe("ürün yönetiminden faturaya dönme", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rpc.mockImplementation(async (ad: string) => {
      if (ad === "consume_assistant_request") {
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      }
      return { data: { success: true, kaydedilen: 1 }, error: null };
    });
    mocks.yetki.mockResolvedValue({ tamam: true, storeId: "store-1", slug: "deneme-vitrin" });
  });

  it("faturadan gelen taslak ürünün işlemi bulunur", async () => {
    mocks.admin.mockReturnValue(
      sahteAdmin({
        invoice_job_lines: { tekil: { job_id: ISLEM } },
        invoice_jobs: { tekil: { id: ISLEM } },
      }),
    );

    const cevap = await GET(
      new NextRequest(
        "http://localhost/api/fatura-islem?slug=deneme-vitrin&urunId=44444444-4444-4444-8444-444444444444",
      ),
    );

    expect(cevap.status).toBe(200);
    expect((await cevap.json()).islemKimligi).toBe(ISLEM);
  });

  it("faturadan gelmeyen ürün için 404 döner", async () => {
    mocks.admin.mockReturnValue(sahteAdmin({ invoice_job_lines: {}, invoice_jobs: {} }));

    const cevap = await GET(
      new NextRequest(
        "http://localhost/api/fatura-islem?slug=deneme-vitrin&urunId=44444444-4444-4444-8444-444444444444",
      ),
    );

    expect(cevap.status).toBe(404);
  });

  it("geçersiz ürün kimliği reddedilir", async () => {
    mocks.admin.mockReturnValue(sahteAdmin({}));

    const cevap = await GET(
      new NextRequest("http://localhost/api/fatura-islem?slug=deneme-vitrin&urunId=abc"),
    );

    expect(cevap.status).toBe(422);
  });

  it("GET hiz siniri asilinca 429, kota sayaci arizaliysa fail-closed 503 doner", async () => {
    mocks.admin.mockReturnValue(sahteAdmin({}));
    mocks.rpc.mockResolvedValueOnce({
      data: [{ allowed: false, retry_after_seconds: 45 }],
      error: null,
    });
    const asilan = await GET(new NextRequest("http://localhost/api/fatura-islem?slug=deneme-vitrin"));
    expect(asilan.status).toBe(429);

    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "RPC_DOWN" },
    });
    const arizali = await GET(new NextRequest("http://localhost/api/fatura-islem?slug=deneme-vitrin"));
    expect(arizali.status).toBe(503);
  });

  it("durum sorgusu ayrı ve geniş kotadan, işlem listesi 180'lik kotadan düşer", async () => {
    mocks.admin.mockReturnValue(sahteAdmin({ invoice_jobs: { tekil: null, liste: [] } }));

    const durum = await GET(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM}`),
    );
    expect(durum.status).toBe(404);
    expect(mocks.rpc).toHaveBeenLastCalledWith("consume_assistant_request", {
      p_client_key: "fatura_durum:store-1",
      p_max_requests: 1200,
      p_window_seconds: 3600,
    });

    const liste = await GET(new NextRequest("http://localhost/api/fatura-islem?slug=deneme-vitrin"));
    expect(liste.status).toBe(200);
    expect(mocks.rpc).toHaveBeenLastCalledWith("consume_assistant_request", {
      p_client_key: "fatura_islem:store-1",
      p_max_requests: 180,
      p_window_seconds: 3600,
    });
  });
});

describe("GET /api/fatura-islem arka plan after() ve sonsuz 202 kalkanı", () => {
  const ISLEM_A = "33333333-3333-4333-8333-333333333331";
  const ISLEM_B = "33333333-3333-4333-8333-333333333332";
  const ISLEM_C = "33333333-3333-4333-8333-333333333333";
  const ISLEM_D = "33333333-3333-4333-8333-333333333334";
  const ISLEM_E = "33333333-3333-4333-8333-333333333335";
  const ISLEM_F = "33333333-3333-4333-8333-333333333336";
  const ISLEM_G = "33333333-3333-4333-8333-333333333337";
  const ISLEM_H = "33333333-3333-4333-8333-333333333338";
  const ISLEM_I = "33333333-3333-4333-8333-333333333339";

  function satirKaydi(sira: number, productId: string | null) {
    return {
      id: `satir-${sira}`,
      line_index: sira,
      raw_line: `M${sira} Ürün ${sira}`,
      model: `M${sira}`,
      product_name: `Ürün ${sira}`,
      barcode: "",
      variant_name: "",
      size_text: "",
      brand: "Marka",
      qty: 2,
      qty_unit: "adet",
      unit_price: 100,
      line_total: 200,
      confidence: 0.9,
      outcome: "kanitli",
      warning: "",
      catalog_snapshot: KATALOG,
      conflict_snapshot: null,
      owner_state: null,
      product_id: productId,
    };
  }

  function islemTablolari(opts: {
    id: string;
    satirlar: Array<ReturnType<typeof satirKaydi>>;
    samePurchaseOf?: string | null;
    runErrorCode?: string | null;
    discoveryState?: Record<string, unknown> | null;
    durumKutusu?: { discoveryState: Record<string, unknown> | null };
  }) {
    const durum = opts.durumKutusu ?? {
      discoveryState: opts.discoveryState ? { ...opts.discoveryState } : null,
    };
    const islemSatiri = () => ({
      id: opts.id,
      status: "inceleme",
      supplier_name: "Tedarikci",
      supplier_tax_id: "",
      supplier_address: "",
      supplier_site: "",
      document_adet: 4,
      document_total: 400,
      document_warning: "",
      document_type: "fatura",
      document_no: "1",
      document_date: null,
      goods_total: 400,
      vat_total: null,
      discount_total: null,
      payable_total: 400,
      same_purchase_of: opts.samePurchaseOf ?? null,
      discovery_state: durum.discoveryState ? { ...durum.discoveryState } : null,
    });
    const temel = sahteAdmin({
      invoice_job_lines: { liste: opts.satirlar },
      invoice_provider_runs: {
        tekil: { error_code: opts.runErrorCode ?? null },
      },
      products: { liste: [] },
    }) as { rpc: typeof mocks.rpc; from: (tablo: string) => Record<string, unknown> };

    return {
      rpc: temel.rpc,
      from: (tablo: string) => {
        if (tablo !== "invoice_jobs") return temel.from(tablo);
        let guncellemeGovdesi: Record<string, unknown> | null = null;
        const eqFiltreler: Array<[string, unknown]> = [];
        const isFiltreler: Array<[string, unknown]> = [];
        const uygulaGuncelleme = (): boolean => {
          if (!guncellemeGovdesi) return false;
          const mevcutToken =
            typeof durum.discoveryState?.taslakKiraToken === "string"
              ? durum.discoveryState.taslakKiraToken
              : null;
          for (const [alan, deger] of eqFiltreler) {
            if (alan === "id" && deger !== opts.id) return false;
            if (alan === "discovery_state->>taslakKiraToken" && mevcutToken !== deger) return false;
          }
          for (const [alan, deger] of isFiltreler) {
            if (alan === "discovery_state->>taslakKiraToken" && deger === null && mevcutToken !== null) {
              return false;
            }
          }
          if ("discovery_state" in guncellemeGovdesi) {
            const yeni = guncellemeGovdesi.discovery_state;
            durum.discoveryState =
              yeni && typeof yeni === "object" && !Array.isArray(yeni)
                ? { ...(yeni as Record<string, unknown>) }
                : null;
          }
          return true;
        };
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = (alan: string, deger: unknown) => {
          eqFiltreler.push([alan, deger]);
          return z;
        };
        z.is = (alan: string, deger: unknown) => {
          isFiltreler.push([alan, deger]);
          return z;
        };
        z.in = () => z;
        z.order = () => z;
        z.limit = () => z;
        z.update = (govde: Record<string, unknown>) => {
          guncellemeGovdesi = govde;
          return z;
        };
        z.maybeSingle = async () => {
          if (guncellemeGovdesi) {
            const guncellendi = uygulaGuncelleme();
            return { data: guncellendi ? { id: opts.id } : null, error: null };
          }
          return { data: islemSatiri(), error: null };
        };
        z.then = (basari: never, alici: never) => {
          if (guncellemeGovdesi) {
            const guncellendi = uygulaGuncelleme();
            return Promise.resolve({ data: guncellendi ? [{ id: opts.id }] : [], error: null }).then(basari, alici);
          }
          return Promise.resolve({ data: [islemSatiri()], error: null }).then(basari, alici);
        };
        return z;
      },
    } as never;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rpc.mockResolvedValue({ data: [{ allowed: true, retry_after_seconds: 0 }], error: null });
    mocks.yetki.mockResolvedValue({ tamam: true, storeId: "store-1", slug: "deneme-vitrin" });
    mocks.taslakHazirla.mockResolvedValue({ tamam: true, hazirlaniyor: false, satirlar: [] });
  });

  it("eksikSayisi > 0 iken anında 202 döner, after() tetikler ve paralel ikinci GET ikinci after() açmaz", async () => {
    const bekleyenGorevler: Array<() => Promise<void>> = [];
    mocks.after.mockImplementation((fn: () => Promise<void>) => {
      bekleyenGorevler.push(fn);
    });
    const durumKutusu: { discoveryState: Record<string, unknown> | null } = { discoveryState: null };
    mocks.admin.mockReturnValue(
      islemTablolari({ id: ISLEM_A, satirlar: [satirKaydi(0, "urun-1"), satirKaydi(1, null)], durumKutusu }),
    );

    const ilk = await GET(new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_A}`));
    const ilkGovde = await ilk.json();
    expect(ilk.status).toBe(202);
    expect(ilkGovde).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      islemKimligi: ISLEM_A,
      asama: "kartlaniyor",
      hazirKartSayisi: 1,
      toplamKartSayisi: 2,
    });
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(mocks.taslakHazirla).not.toHaveBeenCalled();
    expect(typeof durumKutusu.discoveryState?.taslakKiraToken).toBe("string");

    const paralel = await GET(new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_A}`));
    expect(paralel.status).toBe(202);
    expect(mocks.after).toHaveBeenCalledTimes(1);

    await bekleyenGorevler[0]();
    expect(mocks.taslakHazirla).toHaveBeenCalledTimes(1);
    expect(durumKutusu.discoveryState?.taslakKiraToken).toBeUndefined();
    expect(durumKutusu.discoveryState?.taslakKiraBitis).toBeUndefined();
  });

  it("after() callback hata fırlatsa bile ortak kira temizlenir ve sonraki istek yeniden çalışabilir", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const bekleyenGorevler: Array<() => Promise<void>> = [];
    mocks.after.mockImplementation((fn: () => Promise<void>) => {
      bekleyenGorevler.push(fn);
    });
    mocks.taslakHazirla.mockRejectedValueOnce(new Error("gecici-hata"));
    const durumKutusu: { discoveryState: Record<string, unknown> | null } = {
      discoveryState: { korunanAlan: "evet" },
    };
    mocks.admin.mockReturnValue(
      islemTablolari({ id: ISLEM_B, satirlar: [satirKaydi(0, null)], durumKutusu }),
    );

    const ilk = await GET(new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_B}`));
    expect(ilk.status).toBe(202);
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(typeof durumKutusu.discoveryState?.taslakKiraToken).toBe("string");

    await bekleyenGorevler[0]();
    expect(errSpy).toHaveBeenCalled();
    expect(durumKutusu.discoveryState).toEqual({ korunanAlan: "evet" });

    const ikinci = await GET(new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_B}`));
    expect(ikinci.status).toBe(202);
    expect(mocks.after).toHaveBeenCalledTimes(2);
    await bekleyenGorevler[1]();
    expect(durumKutusu.discoveryState).toEqual({ korunanAlan: "evet" });
    errSpy.mockRestore();
  });

  it("aktif kira (taslakKiraBitis gelecekte) varken gelen GET isteği after() çağırmadan 202 döner", async () => {
    const gelecekBitis = new Date(Date.now() + 90_000).toISOString();
    const durumKutusu: { discoveryState: Record<string, unknown> | null } = {
      discoveryState: {
        taslakKiraToken: "baska-sunucu-token",
        taslakKiraBitis: gelecekBitis,
      },
    };
    mocks.admin.mockReturnValue(
      islemTablolari({
        id: ISLEM_F,
        satirlar: [satirKaydi(0, "urun-1"), satirKaydi(1, null)],
        durumKutusu,
      }),
    );

    const cevap = await GET(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_F}`),
    );
    const govde = await cevap.json();
    expect(cevap.status).toBe(202);
    expect(govde).toMatchObject({
      tamam: false,
      hazirlaniyor: true,
      hazirKartSayisi: 1,
      toplamKartSayisi: 2,
    });
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.taslakHazirla).not.toHaveBeenCalled();
    expect(durumKutusu.discoveryState).toEqual({
      taslakKiraToken: "baska-sunucu-token",
      taslakKiraBitis: gelecekBitis,
    });
  });

  it("süresi dolmuş kira (taslakKiraBitis geçmişte) varken gelen GET isteği yeni kirayı alıp after() tetikler", async () => {
    const bekleyenGorevler: Array<() => Promise<void>> = [];
    mocks.after.mockImplementation((fn: () => Promise<void>) => {
      bekleyenGorevler.push(fn);
    });
    const gecmisBitis = new Date(Date.now() - 60_000).toISOString();
    const durumKutusu: { discoveryState: Record<string, unknown> | null } = {
      discoveryState: {
        taslakKiraToken: "eski-olen-sunucu-token",
        taslakKiraBitis: gecmisBitis,
        ozet: "mevcut",
      },
    };
    mocks.admin.mockReturnValue(
      islemTablolari({
        id: ISLEM_G,
        satirlar: [satirKaydi(0, null)],
        durumKutusu,
      }),
    );

    const cevap = await GET(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_G}`),
    );
    expect(cevap.status).toBe(202);
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(durumKutusu.discoveryState?.taslakKiraToken).not.toBe("eski-olen-sunucu-token");
    expect(typeof durumKutusu.discoveryState?.taslakKiraToken).toBe("string");
    expect(Date.parse(String(durumKutusu.discoveryState?.taslakKiraBitis))).toBeGreaterThan(Date.now());
    expect(durumKutusu.discoveryState?.ozet).toBe("mevcut");

    await bekleyenGorevler[0]();
    expect(durumKutusu.discoveryState).toEqual({ ozet: "mevcut" });
  });

  it("after() tamamlanınca başka sunucunun devraldığı kirayı silmez", async () => {
    const bekleyenGorevler: Array<() => Promise<void>> = [];
    mocks.after.mockImplementation((fn: () => Promise<void>) => {
      bekleyenGorevler.push(fn);
    });
    const durumKutusu: { discoveryState: Record<string, unknown> | null } = { discoveryState: null };
    mocks.admin.mockReturnValue(
      islemTablolari({
        id: ISLEM_H,
        satirlar: [satirKaydi(0, null)],
        durumKutusu,
      }),
    );

    const cevap = await GET(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_H}`),
    );
    expect(cevap.status).toBe(202);
    expect(mocks.after).toHaveBeenCalledTimes(1);

    const yeniBitis = new Date(Date.now() + 120_000).toISOString();
    durumKutusu.discoveryState = {
      taslakKiraToken: "yeni-devralan-sunucu-token",
      taslakKiraBitis: yeniBitis,
    };

    await bekleyenGorevler[0]();
    expect(durumKutusu.discoveryState).toEqual({
      taslakKiraToken: "yeni-devralan-sunucu-token",
      taslakKiraBitis: yeniBitis,
    });
  });

  it("after() senkron hata fırlatırsa kira bırakılır ve senkron fallback çalışır", async () => {
    mocks.after.mockImplementationOnce(() => {
      throw new Error("after-desteklenmiyor");
    });
    const durumKutusu: { discoveryState: Record<string, unknown> | null } = {
      discoveryState: { korunan: 1 },
    };
    mocks.admin.mockReturnValue(
      islemTablolari({
        id: ISLEM_I,
        satirlar: [satirKaydi(0, null)],
        durumKutusu,
      }),
    );

    const cevap = await GET(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_I}`),
    );
    expect(cevap.status).toBe(200);
    expect(mocks.taslakHazirla).toHaveBeenCalledTimes(1);
    expect(durumKutusu.discoveryState).toEqual({ korunan: 1 });
  });

  it("same_purchase_of dolu veya FATURA_TASLAKLARI_EKSIK kayıtlı işlemde after() çağrılmadan 200 döner", async () => {
    mocks.admin.mockReturnValueOnce(
      islemTablolari({ id: ISLEM_C, satirlar: [satirKaydi(0, null)], samePurchaseOf: "onceki-islem" }),
    );
    const ayniAlisveris = await GET(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_C}`),
    );
    expect(ayniAlisveris.status).toBe(200);
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.taslakHazirla).toHaveBeenCalledTimes(1);

    mocks.admin.mockReturnValueOnce(
      islemTablolari({ id: ISLEM_D, satirlar: [satirKaydi(0, null)], runErrorCode: "FATURA_TASLAKLARI_EKSIK" }),
    );
    const kaliciHatali = await GET(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_D}`),
    );
    expect(kaliciHatali.status).toBe(200);
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.taslakHazirla).toHaveBeenCalledTimes(2);
  });

  it("eksikSayisi === 0 iken after() çağrılmadan hızlı 200 döner", async () => {
    mocks.admin.mockReturnValue(
      islemTablolari({ id: ISLEM_E, satirlar: [satirKaydi(0, "urun-1"), satirKaydi(1, "urun-2")] }),
    );
    const cevap = await GET(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_E}`),
    );
    expect(cevap.status).toBe(200);
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.taslakHazirla).toHaveBeenCalledTimes(1);
  });

  it("arkaPlanFaturaSonucunuAl kalıcı hata (KART_KAPSAMI_EKSIK) fırlatınca 422, geçici hata (OKUYUCU_CEVAP_VERMEDI) fırlatınca 503 döner", async () => {
    mocks.admin.mockReturnValue(islemTablolari({ id: ISLEM_E, satirlar: [] }));

    mocks.arkaPlanSonuc.mockRejectedValueOnce(new Error("KART_KAPSAMI_EKSIK"));
    const kalici = await GET(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_E}`),
    );
    const kaliciGovde = await kalici.json();
    expect(kalici.status).toBe(422);
    expect(kalici.headers.get("cache-control")).toBe("private, no-store");
    expect(kaliciGovde.hata).toContain("bazı satırları için ürün kartı oluşmadı");

    mocks.arkaPlanSonuc.mockRejectedValueOnce(new Error("OKUMA_COZULEMEDI"));
    const okumaBozuk = await GET(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_E}`),
    );
    const okumaGovde = await okumaBozuk.json();
    expect(okumaBozuk.status).toBe(422);
    expect(okumaGovde.hata).toContain("net okunamadı");

    mocks.arkaPlanSonuc.mockRejectedValueOnce(new Error("OKUYUCU_CEVAP_VERMEDI"));
    const gecici = await GET(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${ISLEM_E}`),
    );
    const geciciGovde = await gecici.json();
    expect(gecici.status).toBe(503);
    expect(gecici.headers.get("cache-control")).toBe("private, no-store");
    expect(geciciGovde.hata).toContain("tamamlayamadı");
  });
});

describe("DELETE /api/fatura-islem — yarım kalan fatura işlemini iptal etme ve ham belge imhası", () => {
  const SIL_ISLEM = "77777777-7777-4777-8777-777777777777";

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rpc.mockResolvedValue({ data: [{ allowed: true, retry_after_seconds: 0 }], error: null });
    mocks.yetki.mockResolvedValue({ tamam: true, storeId: "store-1", slug: "deneme-vitrin" });
  });

  it("yarım kalan fatura işlemini iptal ettiğinde uzak interaction, ham depo nesnesi, görünmez taslaklar ve iş kaydı silinir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const uzakSilmeler: string[] = [];
    const orijinalFetch = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input instanceof Request ? input.url : input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (method === "DELETE") uzakSilmeler.push(url);
        return new Response("", { status: 200 });
      }),
    );

    const silinenTablolar: string[] = [];
    const silinenDepo: string[] = [];
    let isSilindi = false;

    mocks.admin.mockReturnValue({
      rpc: mocks.rpc,
      storage: {
        from: () => ({
          remove: async (yollar: string[]) => {
            silinenDepo.push(...yollar);
            return { data: [], error: null };
          },
        }),
      },
      from: (tablo: string) => {
        const z: Record<string, unknown> = {};
        z.select = () => z;
        z.eq = () => z;
        z.in = () => z;
        z.maybeSingle = async () => {
          if (tablo === "invoice_jobs") {
            return {
              data: isSilindi
                ? null
                : {
                    id: SIL_ISLEM,
                    discovery_state: {
                      googleInteractionId: "int_yarim_iptal_1",
                      rawStoragePath: "deneme-vitrin/fatura-ham/irsaliye.jpg",
                    },
                  },
              error: null,
            };
          }
          return { data: null, error: null };
        };
        z.delete = () => {
          const dz: Record<string, unknown> = {};
          dz.eq = () => dz;
          dz.in = () => dz;
          dz.then = (basari: (v: { error: null }) => unknown) => {
            silinenTablolar.push(tablo);
            if (tablo === "invoice_jobs") isSilindi = true;
            return Promise.resolve({ error: null }).then(basari);
          };
          return dz;
        };
        z.then = (basari: (v: { data: unknown[]; error: null }) => unknown) => {
          if (tablo === "invoice_jobs") {
            return Promise.resolve({
              data: [
                {
                  id: SIL_ISLEM,
                  discovery_state: {
                    googleInteractionId: "int_yarim_iptal_1",
                    rawStoragePath: "deneme-vitrin/fatura-ham/irsaliye.jpg",
                  },
                },
              ],
              error: null,
            }).then(basari);
          }
          if (tablo === "invoice_job_lines") {
            return Promise.resolve({
              data: isSilindi ? [] : [{ product_id: "taslak-urun-1" }],
              error: null,
            }).then(basari);
          }
          return Promise.resolve({ data: [], error: null }).then(basari);
        };
        return z;
      },
    });

    try {
      const cevap = await DELETE(
        new NextRequest(
          `http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${SIL_ISLEM}`,
          { method: "DELETE" },
        ),
      );
      const govde = await cevap.json();
      expect(cevap.status).toBe(200);
      expect(govde).toEqual({
        tamam: true,
        silindi: true,
        islemKimligi: SIL_ISLEM,
        hamBelgeImhaEdildi: true,
      });
      expect(uzakSilmeler.some((u) => u.includes("/interactions/int_yarim_iptal_1"))).toBe(true);
      expect(silinenDepo).toEqual(["deneme-vitrin/fatura-ham/irsaliye.jpg"]);
      expect(silinenTablolar).toContain("invoice_jobs");
      expect(silinenTablolar).toContain("products");
    } finally {
      vi.stubGlobal("fetch", orijinalFetch);
      vi.unstubAllEnvs();
    }
  });

  it("geçersiz işlem kimliğinde 422, bulunmayan işlemde 404 döner", async () => {
    mocks.admin.mockReturnValue(sahteAdmin({ invoice_jobs: { tekil: null } }));

    const gecersiz = await DELETE(
      new NextRequest("http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=gecersiz", {
        method: "DELETE",
      }),
    );
    expect(gecersiz.status).toBe(422);

    const yok = await DELETE(
      new NextRequest(`http://localhost/api/fatura-islem?slug=deneme-vitrin&islemKimligi=${SIL_ISLEM}`, {
        method: "DELETE",
      }),
    );
    expect(yok.status).toBe(404);
  });
});

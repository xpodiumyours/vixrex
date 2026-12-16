import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  afterGorevleri: [] as Array<() => Promise<void> | void>,
  islemKaydet: vi.fn(),
  kaynakGorselleriniHazirla: vi.fn(),
  updateRichCoreProduct: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("next/server")>();
  return {
    ...gercek,
    after: vi.fn((cb: () => Promise<void> | void) => {
      mocks.afterGorevleri.push(cb);
    }),
  };
});

vi.mock("@/lib/faturaIslemKaydi", () => ({
  islemKaydet: mocks.islemKaydet,
}));

vi.mock("@/lib/faturaGorsel", () => ({
  kaynakGorselleriniHazirla: mocks.kaynakGorselleriniHazirla,
}));

vi.mock("@/lib/productCoreServer", () => ({
  updateRichCoreProduct: mocks.updateRichCoreProduct,
}));

import { arkaPlanFaturaSonucunuAl } from "@/lib/faturaArkaPlanIslemi";
import { islemiYukle } from "@/lib/faturaIslemOku";
import { faturaTaslakYanitiniHazirla } from "@/lib/faturaOtomatikTaslakKaydi";
import { faturaUrununuKaydet, satiriUrunleBagla } from "@/lib/faturaUrunBaglantisi";

const ISLEM_ID = "11111111-1111-4111-8111-111111111111";
const STORE_ID = "store-buyuk-1";
const SLUG = "buyuk-vitrin";

interface SatirKaydi {
  id: string;
  job_id: string;
  line_index: number;
  raw_line: string;
  model: string;
  product_name: string;
  barcode: string;
  variant_name: string;
  size_text: string;
  brand: string;
  qty: number;
  qty_unit: string;
  unit_price: number;
  line_total: number;
  confidence: number;
  outcome: string;
  warning: string;
  catalog_snapshot: Record<string, unknown> | null;
  conflict_snapshot: null;
  owner_state: Record<string, unknown> | null;
  owner_state_updated_at?: string | null;
  product_id: string | null;
  product_linked_at?: string | null;
  merge_candidate_product_id?: string | null;
  merge_decision?: string | null;
}

interface UrunKaydi {
  id: string;
  store_id: string;
  slug: string;
  name: string;
  description: string;
  price_text: string;
  price_amount: number | null;
  image_urls: string[];
  category_id: string;
  stock_status: string;
  stock_quantity: number | null;
  old_price_amount: number | null;
  badge_tag: string | null;
  fulfillment_region: string | null;
  brand: string | null;
  barcode: string | null;
  metadata: Record<string, unknown>;
  variants: unknown[];
  fatura_kanit: Record<string, unknown> | null;
  is_visible: boolean;
  is_active: boolean;
}

function satirOlustur(sira: number, secenek?: { kaynak?: string; urunId?: string | null }): SatirKaydi {
  const kaynak = secenek?.kaynak ?? `https://marka.example/urun/${sira + 1}`;
  return {
    id: `satir-${sira}`,
    job_id: ISLEM_ID,
    line_index: sira,
    raw_line: `MDL-${sira + 1} Ürün ${sira + 1}`,
    model: `MDL-${sira + 1}`,
    product_name: `Ürün ${sira + 1}`,
    barcode: "",
    variant_name: "Siyah",
    size_text: "M",
    brand: "Örnek Marka",
    qty: 2,
    qty_unit: "Adet",
    unit_price: 100,
    line_total: 200,
    confidence: 0.95,
    outcome: "kanitli",
    warning: "",
    catalog_snapshot: {
      firma: "Örnek Marka",
      kaynakFirma: "Örnek Marka",
      dayanak: "kod",
      resmiAd: `Örnek Marka MDL-${sira + 1} Ürün ${sira + 1}`,
      marka: "Örnek Marka",
      aciklama: "Pamuklu ürün",
      gorseller: [`https://marka.example/img/${sira + 1}.jpg`],
      gorselAdaylari: [`https://marka.example/img/${sira + 1}.jpg`],
      kaynak,
      kategori: "İç Giyim",
    },
    conflict_snapshot: null,
    owner_state: null,
    product_id: secenek?.urunId ?? null,
    merge_candidate_product_id: null,
    merge_decision: null,
  };
}

function googleTamYanitJson(adet = 1) {
  return JSON.stringify({
    subtotal_amount: adet * 100,
    vat_amount: adet * 10,
    total_amount: adet * 110,
    items: Array.from({ length: adet }, (_, i) => ({
      row_id: String(i + 1),
      title: `Örnek Marka MDL-${i + 1} Ürün ${i + 1}`,
      brand: "Örnek Marka",
      model: `MDL-${i + 1}`,
      barcode: null,
      variant: "Siyah",
      size: "M",
      quantity: 2,
      unit: "Adet",
      unit_price: 50,
      category: "İç Giyim",
      short_description: "Pamuklu ürün",
      official_domain: "marka.example",
      official_product_url: `https://marka.example/urun/${i + 1}`,
      selected_image_url: `https://marka.example/img/${i + 1}.jpg`,
      image_urls: [`https://marka.example/img/${i + 1}.jpg`],
    })),
  });
}

function tamBellekliAdmin(ayarlar?: {
  discoveryState?: Record<string, unknown>;
  satirlar?: SatirKaydi[];
  urunler?: UrunKaydi[];
  herRpcAdiminda?: (lineId: string) => void;
}) {
  let isKaydi: {
    id: string;
    store_id: string;
    document_fingerprint: string;
    status: string;
    ingest_complete: boolean;
    same_purchase_of: string | null;
    supplier_name: string;
    supplier_tax_id: string;
    supplier_address: string;
    supplier_site: string;
    supplier_trace: null;
    document_adet: number | null;
    document_total: number | null;
    document_warning: string;
    document_type: string;
    document_no: string;
    document_date: string | null;
    goods_total: number | null;
    vat_total: number | null;
    discount_total: number | null;
    payable_total: number | null;
    created_at: string;
    discovery_state: Record<string, unknown>;
  } = {
    id: ISLEM_ID,
    store_id: STORE_ID,
    document_fingerprint: "fp-buyuk-1",
    status: "inceleme",
    ingest_complete: false,
    same_purchase_of: null,
    supplier_name: "Tedarikçi",
    supplier_tax_id: "",
    supplier_address: "",
    supplier_site: "",
    supplier_trace: null,
    document_adet: null,
    document_total: null,
    document_warning: "",
    document_type: "fatura",
    document_no: "",
    document_date: null,
    goods_total: null,
    vat_total: null,
    discount_total: null,
    payable_total: null,
    created_at: new Date(Date.now() - 10_000).toISOString(),
    discovery_state: ayarlar?.discoveryState ? { ...ayarlar.discoveryState } : {},
  };

  const satirlar = (ayarlar?.satirlar ?? []).map((s) => ({ ...s }));
  const urunler = (ayarlar?.urunler ?? []).map((u) => ({ ...u }));
  const providerRun = { job_id: ISLEM_ID, store_id: STORE_ID, state: "processed", error_code: null as string | null };
  let urunSayaci = 0;
  let kategoriOkumaSayisi = 0;
  const denenenSatirIdleri: string[] = [];

  const discoveryAlanDegeri = (alan: string): unknown => {
    if (alan.startsWith("discovery_state->>")) {
      const anahtar = alan.slice("discovery_state->>".length);
      return isKaydi.discovery_state[anahtar] ?? null;
    }
    return (isKaydi as Record<string, unknown>)[alan];
  };

  const filtreEslesir = (
    kayit: Record<string, unknown>,
    eqList: Array<[string, unknown]>,
    isList: Array<[string, unknown]>,
    inList: Array<[string, unknown[]]>,
    discoveryOzel = false,
  ) => {
    for (const [alan, deger] of eqList) {
      const mevcut = discoveryOzel ? discoveryAlanDegeri(alan) : kayit[alan];
      if (discoveryOzel && alan.startsWith("discovery_state->>")) {
        if (mevcut === null || mevcut === undefined || String(mevcut) !== String(deger)) return false;
      } else if (mevcut !== deger) {
        return false;
      }
    }
    for (const [alan, deger] of isList) {
      const mevcut = discoveryOzel ? discoveryAlanDegeri(alan) : kayit[alan];
      if (deger === null && mevcut !== null && mevcut !== undefined) return false;
    }
    for (const [alan, liste] of inList) {
      if (!liste.includes(kayit[alan])) return false;
    }
    return true;
  };

  const admin = {
    isKaydiniOku: () => ({ ...isKaydi, discovery_state: { ...isKaydi.discovery_state } }),
    providerRunOku: () => ({ ...providerRun }),
    satirlariOku: () => satirlar.map((s) => ({ ...s })),
    urunleriOku: () => urunler.map((u) => ({ ...u })),
    kategoriOkumaSayisi: () => kategoriOkumaSayisi,
    denenenSatirIdleri: () => [...denenenSatirIdleri],
    rpc: vi.fn(async (ad: string, params: Record<string, unknown>) => {
      if (ad === "save_invoice_product") {
        const satirId = String(params.p_line_id ?? "");
        denenenSatirIdleri.push(satirId);
        ayarlar?.herRpcAdiminda?.(satirId);
        const satir = satirlar.find((s) => s.id === satirId);
        if (!satir) return { data: null, error: { message: "SATIR_YOK" } };
        if (satir.product_id) {
          return { data: { success: true, id: satir.product_id, slug: `urun-${satir.product_id}`, created: false, kayit: "mevcut" }, error: null };
        }
        urunSayaci += 1;
        const yeniUrunId = `urun-olusan-${urunSayaci}`;
        const girdi = (params.p_product ?? {}) as Record<string, unknown>;
        urunler.push({
          id: yeniUrunId,
          store_id: String(params.p_store_id ?? STORE_ID),
          slug: `urun-${urunSayaci}`,
          name: String(girdi.name ?? ""),
          description: String(girdi.description ?? ""),
          price_text: String(girdi.priceText ?? ""),
          price_amount: typeof girdi.priceAmount === "number" ? girdi.priceAmount : null,
          image_urls: Array.isArray(girdi.imageUrls) ? girdi.imageUrls.map(String) : [],
          category_id: String(girdi.categoryId ?? ""),
          stock_status: String(girdi.stockStatus ?? "Mevcut"),
          stock_quantity: typeof girdi.stockQuantity === "number" ? girdi.stockQuantity : null,
          old_price_amount: null,
          badge_tag: null,
          fulfillment_region: null,
          brand: typeof girdi.brand === "string" ? girdi.brand : null,
          barcode: typeof girdi.barcode === "string" ? girdi.barcode : null,
          metadata: (girdi.metadata as Record<string, unknown>) ?? {},
          variants: Array.isArray(girdi.variants) ? girdi.variants : [],
          fatura_kanit: (params.p_evidence as Record<string, unknown>) ?? null,
          is_visible: false,
          is_active: true,
        });
        satir.product_id = yeniUrunId;
        return { data: { success: true, id: yeniUrunId, slug: `urun-${urunSayaci}`, created: true, kayit: "yeni" }, error: null };
      }
      return { data: { success: true }, error: null };
    }),
    from: (tablo: string) => {
      const eqList: Array<[string, unknown]> = [];
      const isList: Array<[string, unknown]> = [];
      const inList: Array<[string, unknown[]]> = [];
      let bekleyenGuncelleme: Record<string, unknown> | null = null;
      const z: Record<string, unknown> = {};
      z.select = () => {
        if (tablo === "product_categories" && !bekleyenGuncelleme) kategoriOkumaSayisi += 1;
        return z;
      };
      z.eq = (alan: string, deger: unknown) => {
        eqList.push([alan, deger]);
        return z;
      };
      z.is = (alan: string, deger: unknown) => {
        isList.push([alan, deger]);
        return z;
      };
      z.in = (alan: string, liste: unknown[]) => {
        inList.push([alan, liste]);
        return z;
      };
      z.order = () => z;
      z.limit = () => z;
      z.upsert = async () => ({ data: null, error: null });
      z.update = (govde: Record<string, unknown>) => {
        bekleyenGuncelleme = govde;
        return z;
      };

      const calistir = () => {
        if (tablo === "invoice_jobs") {
          if (bekleyenGuncelleme) {
            const govde = bekleyenGuncelleme;
            bekleyenGuncelleme = null;
            if (!filtreEslesir(isKaydi as unknown as Record<string, unknown>, eqList, isList, inList, true)) {
              return [];
            }
            isKaydi = {
              ...isKaydi,
              ...(govde as Partial<typeof isKaydi>),
              discovery_state:
                govde.discovery_state && typeof govde.discovery_state === "object"
                  ? { ...(govde.discovery_state as Record<string, unknown>) }
                  : isKaydi.discovery_state,
            };
            return [{ id: isKaydi.id }];
          }
          return filtreEslesir(isKaydi as unknown as Record<string, unknown>, eqList, isList, inList, true) ? [isKaydi] : [];
        }
        if (tablo === "invoice_job_lines") {
          if (bekleyenGuncelleme) {
            const govde = bekleyenGuncelleme;
            bekleyenGuncelleme = null;
            const eslesen: SatirKaydi[] = [];
            for (const s of satirlar) {
              if (filtreEslesir(s as unknown as Record<string, unknown>, eqList, isList, inList)) {
                Object.assign(s, govde);
                eslesen.push({ ...s });
              }
            }
            return eslesen;
          }
          return satirlar
            .filter((s) => filtreEslesir(s as unknown as Record<string, unknown>, eqList, isList, inList))
            .map((s) => ({ ...s }));
        }
        if (tablo === "stores") {
          const store = { id: STORE_ID, slug: SLUG, edit_token: "edit-tok-1", name: "Büyük Vitrin" };
          return filtreEslesir(store, eqList, isList, inList) ? [store] : [];
        }
        if (tablo === "product_categories") {
          return [{ id: "kat-ic-giyim", name: "İç Giyim", product_template_key: "generic" }];
        }
        if (tablo === "products") {
          if (bekleyenGuncelleme) {
            const govde = bekleyenGuncelleme;
            bekleyenGuncelleme = null;
            const eslesen: UrunKaydi[] = [];
            for (const u of urunler) {
              if (filtreEslesir(u as unknown as Record<string, unknown>, eqList, isList, inList)) {
                Object.assign(u, govde);
                eslesen.push({ ...u });
              }
            }
            return eslesen;
          }
          return urunler
            .filter((u) => filtreEslesir(u as unknown as Record<string, unknown>, eqList, isList, inList))
            .map((u) => ({ ...u }));
        }
        if (tablo === "invoice_provider_runs") {
          if (bekleyenGuncelleme) {
            const govde = bekleyenGuncelleme;
            bekleyenGuncelleme = null;
            if (filtreEslesir(providerRun as unknown as Record<string, unknown>, eqList, isList, inList)) {
              Object.assign(providerRun, govde);
              return [{ ...providerRun }];
            }
            return [];
          }
          return filtreEslesir(providerRun as unknown as Record<string, unknown>, eqList, isList, inList)
            ? [{ ...providerRun }]
            : [];
        }
        return [];
      };

      z.maybeSingle = async () => {
        const rows = calistir();
        return { data: rows[0] ?? null, error: null };
      };
      z.then = (basari: (v: { data: unknown[]; error: null }) => unknown, hata: (r: unknown) => unknown) =>
        Promise.resolve({ data: calistir(), error: null }).then(basari, hata);
      return z;
    },
  };

  return admin as unknown as SupabaseClient & {
    isKaydiniOku: typeof admin.isKaydiniOku;
    providerRunOku: typeof admin.providerRunOku;
    satirlariOku: typeof admin.satirlariOku;
    urunleriOku: typeof admin.urunleriOku;
    kategoriOkumaSayisi: typeof admin.kategoriOkumaSayisi;
    denenenSatirIdleri: typeof admin.denenenSatirIdleri;
  };
}

describe("Büyük fatura taslak kaydı ve atomik CAS koruması", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.afterGorevleri.length = 0;
    mocks.islemKaydet.mockResolvedValue(ISLEM_ID);
    mocks.kaynakGorselleriniHazirla.mockImplementation(async (args: { adaylar: string[]; kaynakSayfa: string }) => ({
      gorseller: args.adaylar.map((aday, idx) => ({
        url: `https://depo.example/shelf-images/${STORE_ID}/products/fatura/${idx}-${encodeURIComponent(aday.slice(-12))}.webp`,
        kaynakGorsel: aday,
        kaynakSayfa: args.kaynakSayfa,
        genislik: 800,
        yukseklik: 800,
      })),
      reddedilenler: [],
    }));
    mocks.updateRichCoreProduct.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("1) eşzamanlı iki arkaPlanFaturaSonucunuAl completed çağrısında yalnız biri islemKaydet çalıştırır, diğeri kartlaniyor döner", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-cas-key");
    const admin = tamBellekliAdmin({
      discoveryState: {
        googleInteractionId: "int_cas_1",
        googleInteractionStatus: "in_progress",
        googleOncekiInteractionIdler: ["int_cas_0"],
      },
    });
    const silinenler: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (method === "DELETE") {
          const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
          if (id) silinenler.push(id);
          return new Response("", { status: 200 });
        }
        return new Response(
          JSON.stringify({
            id: "int_cas_1",
            status: "completed",
            steps: [{ type: "model_output", content: [{ type: "text", text: googleTamYanitJson(1) }] }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    let kayitCoz!: (id: string) => void;
    const kayitBekleme = new Promise<string>((resolve) => {
      kayitCoz = resolve;
    });
    let kayitBasladi!: () => void;
    const kayitBaslamaSinyali = new Promise<void>((resolve) => {
      kayitBasladi = resolve;
    });
    mocks.islemKaydet.mockImplementationOnce(async () => {
      kayitBasladi();
      return kayitBekleme;
    });

    const birinci = arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);
    const ikinci = arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);

    await kayitBaslamaSinyali;
    const ikinciSonuc = await ikinci;
    expect(ikinciSonuc).toMatchObject({ tamam: false, hazirlaniyor: true, asama: "kartlaniyor" });

    const ucuncu = await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);
    expect(ucuncu).toMatchObject({ tamam: false, hazirlaniyor: true, asama: "kartlaniyor" });
    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);

    kayitCoz(ISLEM_ID);
    const birinciSonuc = await birinci;
    expect(birinciSonuc).toMatchObject({ islemKimligi: ISLEM_ID });
    expect(admin.isKaydiniOku().discovery_state.googleInteractionStatus).toBe("completed");
    expect(silinenler).toEqual(expect.arrayContaining(["int_cas_0", "int_cas_1"]));
  });

  it("2) islemKaydet hata fırlattığında oncekiIdler ve son interactionId silinmez, durum in_progress olarak kurtarılır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-rollback-key");
    const admin = tamBellekliAdmin({
      discoveryState: {
        googleInteractionId: "int_err_1",
        googleInteractionStatus: "in_progress",
        googleOncekiInteractionIdler: ["int_err_0"],
        googleContinuationSayisi: 1,
      },
    });
    const silinenler: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
        if (method === "DELETE") {
          const id = url.split("/interactions/")[1]?.split("?")[0] ?? "";
          if (id) silinenler.push(id);
          return new Response("", { status: 200 });
        }
        return new Response(
          JSON.stringify({
            id: "int_err_1",
            status: "completed",
            steps: [{ type: "model_output", content: [{ type: "text", text: googleTamYanitJson(1) }] }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    mocks.islemKaydet.mockRejectedValueOnce(new Error("DB_BAGLANTI_HATASI"));
    await expect(arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID)).rejects.toThrow("DB_BAGLANTI_HATASI");

    expect(silinenler).toHaveLength(0);
    const geriAlinan = admin.isKaydiniOku().discovery_state;
    expect(geriAlinan.googleInteractionStatus).toBe("in_progress");
    expect(geriAlinan.googleKayitKiraBitis).toBe(0);
    expect(geriAlinan.googleOncekiInteractionIdler).toEqual(["int_err_0"]);
    expect(geriAlinan.googleInteractionId).toBe("int_err_1");

    mocks.islemKaydet.mockResolvedValueOnce(ISLEM_ID);
    await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);
    expect(admin.isKaydiniOku().discovery_state.googleInteractionStatus).toBe("completed");
    expect(silinenler).toEqual(expect.arrayContaining(["int_err_0", "int_err_1"]));
  });

  it("3) 1. turda 1 satır kalıcı hata alırken süre dolup bekleyen > 0 kaldığında iptal etmez, 2. turda kalanları tamamlayıp hatayı rapora taşır", async () => {
    let sahteSaat = 1_700_000_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => sahteSaat);

    const satirlar = Array.from({ length: 20 }, (_, i) =>
      satirOlustur(i, i === 1 ? { kaynak: "" } : undefined),
    );
    const admin = tamBellekliAdmin({
      satirlar,
      herRpcAdiminda: () => {
        sahteSaat += 500;
      },
    });

    const kayit1 = await islemiYukle(admin, STORE_ID, ISLEM_ID);
    expect(kayit1).not.toBeNull();

    const tur1 = await faturaTaslakYanitiniHazirla(admin, STORE_ID, SLUG, kayit1!, { sonTarihMs: 16_000 });
    const rapor1 = tur1.otomatikTaslakRaporu as { bekleyen: number; atlandi: number; hatalar: string[] };
    expect(tur1.tamam).toBe(false);
    expect(tur1.hazirlaniyor).toBe(true);
    expect(rapor1.bekleyen).toBeGreaterThan(0);
    expect(admin.providerRunOku().error_code).toBeNull();
    const araDurum = admin.isKaydiniOku().discovery_state.taslakAraDurum as {
      atlananSatirlar?: Record<string, string>;
    };
    expect(araDurum.atlananSatirlar?.["satir-1"]).toContain("resmî ürün kaynağı eksik");

    const tur1DenemeSayisi = admin.denenenSatirIdleri().length;
    const kayit2 = await islemiYukle(admin, STORE_ID, ISLEM_ID);
    expect(kayit2).not.toBeNull();

    const tur2 = await faturaTaslakYanitiniHazirla(admin, STORE_ID, SLUG, kayit2!, { sonTarihMs: 60_000 });
    const rapor2 = tur2.otomatikTaslakRaporu as { bekleyen: number; atlandi: number; hatalar: string[] };
    const tur2Denenenler = admin.denenenSatirIdleri().slice(tur1DenemeSayisi);
    expect(tur2Denenenler).not.toContain("satir-1");
    expect(tur2.tamam).toBe(true);
    expect(tur2.hazirlaniyor).toBe(false);
    expect(rapor2.bekleyen).toBe(0);
    expect(rapor2.atlandi).toBe(1);
    expect(rapor2.hatalar.some((h) => h.includes("resmî ürün kaynağı eksik"))).toBe(true);
    expect(admin.providerRunOku().error_code).toBe("FATURA_TASLAKLARI_EKSIK");
    expect(admin.satirlariOku().filter((s) => Boolean(s.product_id))).toHaveLength(19);
  });

  it("4) aktif taslakKiraBitis varken kirasız çağrı içeri girmez ve satiriUrunleBagla çift stok delta yazımını engeller", async () => {
    const gelecekBitis = new Date(Date.now() + 120_000).toISOString();
    const mevcutUrun: UrunKaydi = {
      id: "mevcut-urun-1",
      store_id: STORE_ID,
      slug: "tutku-atlet",
      name: "Tutku Atlet",
      description: "Pamuklu",
      price_text: "100 TL",
      price_amount: 100,
      image_urls: ["https://depo.example/urun.webp"],
      category_id: "kat-ic-giyim",
      stock_status: "Mevcut",
      stock_quantity: 10,
      old_price_amount: null,
      badge_tag: null,
      fulfillment_region: null,
      brand: "Tutku",
      barcode: "8690000000012",
      metadata: {},
      variants: [],
      fatura_kanit: { otomatik: true },
      is_visible: true,
      is_active: true,
    };
    const satir = satirOlustur(0);
    satir.barcode = "8690000000012";
    satir.brand = "Tutku";
    satir.product_name = "Tutku Atlet";

    const admin = tamBellekliAdmin({
      discoveryState: {
        taslakKiraToken: "aktif-isci-token",
        taslakKiraBitis: gelecekBitis,
      },
      satirlar: [satir],
      urunler: [mevcutUrun],
    });

    const kayit = await islemiYukle(admin, STORE_ID, ISLEM_ID);
    expect(kayit).not.toBeNull();

    const kilitliYanit = await faturaTaslakYanitiniHazirla(admin, STORE_ID, SLUG, kayit!);
    expect(kilitliYanit.tamam).toBe(false);
    expect(kilitliYanit.hazirlaniyor).toBe(true);
    expect(admin.satirlariOku()[0]?.product_id).toBeNull();
    expect(mocks.updateRichCoreProduct).not.toHaveBeenCalled();

    const baglamaGirdisi = {
      storeId: STORE_ID,
      editToken: "edit-tok-1",
      satirId: satir.id,
      girdi: {
        name: "Tutku Atlet",
        brand: "Tutku",
        barcode: "8690000000012",
        stockQuantity: 5,
        imageUrls: ["https://depo.example/urun.webp"],
        variants: [],
        islemKimligi: ISLEM_ID,
      },
      kanit: { automaticDraft: true },
      alisFiyati: 50,
    };

    const [sonucA, sonucB] = await Promise.all([
      faturaUrununuKaydet(admin, baglamaGirdisi),
      faturaUrununuKaydet(admin, baglamaGirdisi),
    ]);
    expect(sonucA.durum).toBe("kaydedildi");
    expect(sonucB.durum).toBe("kaydedildi");
    expect(mocks.updateRichCoreProduct).toHaveBeenCalledTimes(1);
    expect(mocks.updateRichCoreProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: "mevcut-urun-1",
        stockQuantity: 15,
      }),
    );

    const ekSatir = satirOlustur(1);
    const adminBag = tamBellekliAdmin({ satirlar: [ekSatir] });
    const [ilkBag, ikinciBag] = await Promise.all([
      satiriUrunleBagla(adminBag, ekSatir.id, "urun-x"),
      satiriUrunleBagla(adminBag, ekSatir.id, "urun-y"),
    ]);
    expect([ilkBag, ikinciBag].sort()).toEqual([false, true]);
    expect(adminBag.satirlariOku()[0]?.product_id).toBe("urun-x");
  });

  it("5) 150 ürünlü çoklu tur simülasyonunda iki turda 150/150 satır tekrarsız urunId alıp tamamlanır ve kategori önbelleği paylaşılır", async () => {
    let sahteSaat = 1_700_000_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => sahteSaat);

    const satirlar = Array.from({ length: 150 }, (_, i) => satirOlustur(i));
    const admin = tamBellekliAdmin({
      satirlar,
      herRpcAdiminda: () => {
        sahteSaat += 200;
      },
    });

    const kayit1 = await islemiYukle(admin, STORE_ID, ISLEM_ID);
    expect(kayit1?.satirlar).toHaveLength(150);

    const tur1 = await faturaTaslakYanitiniHazirla(admin, STORE_ID, SLUG, kayit1!, { sonTarihMs: 30_000 });
    const rapor1 = tur1.otomatikTaslakRaporu as { bekleyen: number; hatalar: string[] };
    expect(tur1.tamam).toBe(false);
    expect(tur1.hazirlaniyor).toBe(true);
    expect(Number(tur1.hazirKartSayisi)).toBeGreaterThan(0);
    expect(Number(tur1.hazirKartSayisi)).toBeLessThan(150);
    expect(rapor1.bekleyen).toBeGreaterThan(0);
    expect(admin.providerRunOku().error_code).toBeNull();

    const kayit2 = await islemiYukle(admin, STORE_ID, ISLEM_ID);
    expect(kayit2).not.toBeNull();

    const tur2 = await faturaTaslakYanitiniHazirla(admin, STORE_ID, SLUG, kayit2!, { sonTarihMs: 60_000 });
    const rapor2 = tur2.otomatikTaslakRaporu as { bekleyen: number; atlandi: number; hatalar: string[] };
    expect(tur2.tamam).toBe(true);
    expect(tur2.hazirlaniyor).toBe(false);
    expect(tur2.hazirKartSayisi).toBe(150);
    expect(tur2.toplamKartSayisi).toBe(150);
    expect(rapor2.bekleyen).toBe(0);
    expect(rapor2.atlandi).toBe(0);
    expect(rapor2.hatalar).toEqual([]);

    const sonSatirlar = admin.satirlariOku();
    const urunIdler = sonSatirlar.map((s) => s.product_id).filter((id): id is string => Boolean(id));
    expect(urunIdler).toHaveLength(150);
    expect(new Set(urunIdler).size).toBe(150);
    expect(admin.urunleriOku()).toHaveLength(150);
    expect(admin.isKaydiniOku().discovery_state.taslakAraDurum).toBeUndefined();
    expect(admin.providerRunOku().error_code).toBeNull();
    expect(admin.kategoriOkumaSayisi()).toBeLessThanOrEqual(24);
  });
});

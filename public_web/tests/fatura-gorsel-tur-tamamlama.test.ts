import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  kaynakGorselleriniHazirla: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("next/server")>();
  return {
    ...gercek,
    after: vi.fn(),
  };
});

vi.mock("@/lib/faturaGorsel", () => ({
  kaynakGorselleriniHazirla: mocks.kaynakGorselleriniHazirla,
}));

vi.mock("@/lib/productCoreServer", () => ({
  updateRichCoreProduct: vi.fn(),
}));

import { islemiYukle } from "@/lib/faturaIslemOku";
import { faturaTaslakYanitiniHazirla } from "@/lib/faturaOtomatikTaslakKaydi";

const ISLEM_ID = "11111111-1111-4111-8111-111111111111";
const STORE_ID = "store-gorsel-1";
const SLUG = "gorsel-vitrin";
const URUN_ID = "urun-aktarim-1";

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
  catalog_snapshot: Record<string, unknown>;
  conflict_snapshot: null;
  owner_state: Record<string, unknown> | null;
  product_id: string | null;
  merge_candidate_product_id: string | null;
  merge_decision: string | null;
}

interface UrunKaydi {
  id: string;
  store_id: string;
  image_urls: string[];
  fatura_kanit: Record<string, unknown> | null;
  is_visible: boolean;
}

function satirOlustur(): SatirKaydi {
  return {
    id: "satir-gorsel-0",
    job_id: ISLEM_ID,
    line_index: 0,
    raw_line: "MDL-1 Ürün 1",
    model: "MDL-1",
    product_name: "Ürün 1",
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
      resmiAd: "Örnek Marka MDL-1 Ürün 1",
      marka: "Örnek Marka",
      aciklama: "Pamuklu ürün",
      gorseller: ["https://marka.example/img/1.jpg"],
      gorselAdaylari: ["https://marka.example/img/1.jpg"],
      kaynak: "https://marka.example/urun/1",
      kategori: "İç Giyim",
    },
    conflict_snapshot: null,
    owner_state: null,
    product_id: URUN_ID,
    merge_candidate_product_id: null,
    merge_decision: null,
  };
}

function tamBellekliAdmin(ayarlar?: {
  discoveryState?: Record<string, unknown>;
  urun?: Partial<UrunKaydi>;
}) {
  let isKaydi = {
    id: ISLEM_ID,
    store_id: STORE_ID,
    document_fingerprint: "fp-gorsel-1",
    status: "inceleme",
    ingest_complete: false,
    same_purchase_of: null as string | null,
    supplier_name: "Tedarikçi",
    supplier_site: "",
    discovery_state: ayarlar?.discoveryState ? { ...ayarlar.discoveryState } : {},
  };
  const satirlar = [satirOlustur()];
  const urun: UrunKaydi = {
    id: URUN_ID,
    store_id: STORE_ID,
    image_urls: [],
    fatura_kanit: { automaticDraft: true, gorselDurumu: "aktarim-bekliyor" },
    is_visible: false,
    ...ayarlar?.urun,
  };
  const urunler = [urun];
  const providerRun = { job_id: ISLEM_ID, store_id: STORE_ID, state: "processed", error_code: null as string | null };

  const discoveryAlanDegeri = (alan: string): unknown => {
    if (alan.startsWith("discovery_state->>")) {
      return isKaydi.discovery_state[alan.slice("discovery_state->>".length)] ?? null;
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
    urunleriOku: () => urunler.map((u) => ({ ...u })),
    from: (tablo: string) => {
      const eqList: Array<[string, unknown]> = [];
      const isList: Array<[string, unknown]> = [];
      const inList: Array<[string, unknown[]]> = [];
      let bekleyenGuncelleme: Record<string, unknown> | null = null;
      const z: Record<string, unknown> = {};
      z.select = () => z;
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
    urunleriOku: typeof admin.urunleriOku;
  };
}

function basariliGorsel() {
  return {
    gorseller: [
      {
        url: `https://depo.example/shelf-images/${STORE_ID}/products/fatura/0-a.webp`,
        kaynakGorsel: "https://marka.example/img/1.jpg",
        kaynakSayfa: "https://marka.example/urun/1",
        genislik: 800,
        yukseklik: 800,
      },
    ],
    reddedilenler: [],
  };
}

function basarisizGorsel() {
  return {
    gorseller: [],
    reddedilenler: [{ kaynakGorsel: "https://marka.example/img/1.jpg", sebep: "indirme-hatasi" }],
  };
}

describe("R2 görsel aktarımı 2. tur tamamlama", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1) hâlâ aktarim-bekliyor ürün varsa turu tamamlar, uyarır ve ara durumda gorselTurSayisi artar", async () => {
    mocks.kaynakGorselleriniHazirla.mockImplementation(async () => basarisizGorsel());
    const admin = tamBellekliAdmin();
    const kayit = await islemiYukle(admin, STORE_ID, ISLEM_ID);
    expect(kayit).not.toBeNull();

    const yanit = await faturaTaslakYanitiniHazirla(admin, STORE_ID, SLUG, kayit!);

    expect(yanit.hazirlaniyor).toBe(true);
    expect(yanit.tamam).toBe(false);
    expect(yanit.taslakKayitUyarisi).toContain("fotoğraf");
    expect(mocks.kaynakGorselleriniHazirla).toHaveBeenCalledTimes(1);
    const araDurum = admin.isKaydiniOku().discovery_state.taslakAraDurum as { gorselTurSayisi?: number };
    expect(araDurum.gorselTurSayisi).toBe(1);
    const urun = admin.urunleriOku()[0];
    expect(urun.image_urls).toEqual([]);
    expect((urun.fatura_kanit as { gorselDurumu?: string }).gorselDurumu).toBe("aktarim-bekliyor");
  });

  it("2) iki tamamlama turu dolduğunda (gorselTurSayisi=2) tekrar aktarım denemez", async () => {
    mocks.kaynakGorselleriniHazirla.mockImplementation(async () => basarisizGorsel());
    const admin = tamBellekliAdmin({ discoveryState: { taslakAraDurum: { gorselTurSayisi: 2 } } });
    const kayit = await islemiYukle(admin, STORE_ID, ISLEM_ID);

    const yanit = await faturaTaslakYanitiniHazirla(admin, STORE_ID, SLUG, kayit!);

    expect(mocks.kaynakGorselleriniHazirla).not.toHaveBeenCalled();
    expect(yanit.hazirlaniyor).toBe(false);
  });

  it("3) süre bütçesi daralmışken (sonTarih 15 sn'den yakın) aktarım turu başlamaz", async () => {
    mocks.kaynakGorselleriniHazirla.mockImplementation(async () => basariliGorsel());
    const admin = tamBellekliAdmin();
    const kayit = await islemiYukle(admin, STORE_ID, ISLEM_ID);

    const yanit = await faturaTaslakYanitiniHazirla(admin, STORE_ID, SLUG, kayit!, { sonTarihMs: 10_000 });

    expect(mocks.kaynakGorselleriniHazirla).not.toHaveBeenCalled();
    const araDurum = admin.isKaydiniOku().discovery_state.taslakAraDurum as { gorselTurSayisi?: number };
    expect(araDurum.gorselTurSayisi).toBe(0);
    expect(yanit.hazirlaniyor).toBe(true);
  });

  it("4) başarılı tamamlamada products.image_urls ve fatura_kanit gorselDurumu=depoda olarak güncellenir", async () => {
    mocks.kaynakGorselleriniHazirla.mockImplementation(async () => basariliGorsel());
    const admin = tamBellekliAdmin({ discoveryState: { taslakAraDurum: { gorselTurSayisi: 1 } } });
    const kayit = await islemiYukle(admin, STORE_ID, ISLEM_ID);

    const yanit = await faturaTaslakYanitiniHazirla(admin, STORE_ID, SLUG, kayit!);

    expect(mocks.kaynakGorselleriniHazirla).toHaveBeenCalledTimes(1);
    const urun = admin.urunleriOku()[0];
    expect(urun.image_urls).toHaveLength(1);
    const kanit = urun.fatura_kanit as {
      automaticDraft?: boolean;
      gorselDurumu?: string;
      gorselKaynaklari?: unknown[];
      gorselRedleri?: unknown[];
    };
    expect(kanit.gorselDurumu).toBe("depoda");
    expect(kanit.gorselKaynaklari).toHaveLength(1);
    expect(kanit.gorselRedleri).toEqual([]);
    expect(kanit.automaticDraft).toBe(true);
    expect(yanit.hazirlaniyor).toBe(false);
    expect(admin.isKaydiniOku().discovery_state.taslakAraDurum).toBeUndefined();
  });
});

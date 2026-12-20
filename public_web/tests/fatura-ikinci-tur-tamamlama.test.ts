import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  islemKaydet: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const gercek = await importOriginal<typeof import("next/server")>();
  return {
    ...gercek,
    after: vi.fn(),
  };
});

vi.mock("@/lib/faturaIslemKaydi", () => ({
  islemKaydet: mocks.islemKaydet,
}));

vi.mock("@/lib/faturaGorsel", () => ({
  kaynakGorselleriniHazirla: vi.fn(async () => ({ gorseller: [], reddedilenler: [] })),
}));

vi.mock("@/lib/productCoreServer", () => ({
  updateRichCoreProduct: vi.fn(),
}));

import { arkaPlanFaturaSonucunuAl } from "@/lib/faturaArkaPlanIslemi";

const ISLEM_ID = "11111111-1111-4111-8111-111111111111";
const STORE_ID = "store-ikinci-tur-1";
const SLUG = "ikinci-tur-vitrin";

interface Adim1Satir {
  row_id: string;
  title: string;
  brand: string | null;
  model: string | null;
  barcode: string | null;
  variant: string | null;
  size: string | null;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  category: string | null;
  short_description: string | null;
  official_domain: string | null;
}

function araSatir(sira: number): Adim1Satir {
  return {
    row_id: String(sira),
    title: `Ürün ${sira}`,
    brand: "Örnek Marka",
    model: `MDL-${sira}`,
    barcode: null,
    variant: "Siyah",
    size: "M",
    quantity: 1,
    unit: "Adet",
    unit_price: 50,
    category: "İç Giyim",
    short_description: "Pamuklu",
    official_domain: "marka.example",
  };
}

function aramaYanitJson(satirlar: Array<{ rowId: string; tam: boolean }>): string {
  return JSON.stringify({
    subtotal_amount: null,
    vat_amount: null,
    total_amount: null,
    items: satirlar.map(({ rowId, tam }) => ({
      row_id: rowId,
      title: `Ürün ${rowId}`,
      brand: "Örnek Marka",
      model: `MDL-${rowId}`,
      barcode: null,
      variant: "Siyah",
      size: "M",
      quantity: 1,
      unit: "Adet",
      unit_price: 50,
      category: "İç Giyim",
      short_description: "Pamuklu",
      official_domain: "marka.example",
      official_product_url: tam ? `https://marka.example/urun/${rowId}` : null,
      selected_image_url: tam ? `https://marka.example/img/${rowId}.jpg` : null,
      image_urls: tam ? [`https://marka.example/img/${rowId}.jpg`] : [],
    })),
  });
}

function tamBellekliAdmin(discoveryState: Record<string, unknown>) {
  let isKaydi = {
    id: ISLEM_ID,
    store_id: STORE_ID,
    document_fingerprint: "fp-ikinci-tur-1",
    status: "inceleme",
    ingest_complete: false,
    same_purchase_of: null as string | null,
    supplier_name: "Tedarikçi",
    supplier_site: "",
    created_at: new Date(Date.now() - 10_000).toISOString(),
    discovery_state: { ...discoveryState },
  };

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
    return true;
  };

  const admin = {
    isKaydiniOku: () => ({ ...isKaydi, discovery_state: { ...isKaydi.discovery_state } }),
    from: (tablo: string) => {
      const eqList: Array<[string, unknown]> = [];
      const isList: Array<[string, unknown]> = [];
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
            if (!filtreEslesir(isKaydi as unknown as Record<string, unknown>, eqList, isList, true)) return [];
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
          return filtreEslesir(isKaydi as unknown as Record<string, unknown>, eqList, isList, true) ? [isKaydi] : [];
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

  return admin as unknown as SupabaseClient & { isKaydiniOku: typeof admin.isKaydiniOku };
}

function fetchKur(yanitMetni: string, interactionId = "int_ilk_1") {
  const gonderilenCreateGovdeleri: Array<Record<string, unknown>> = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
    if (method === "POST" && /\/v1beta\/interactions(?:\?|$)/.test(url)) {
      const ham = input instanceof Request ? await input.clone().text() : String(init?.body ?? "{}");
      gonderilenCreateGovdeleri.push(JSON.parse(ham) as Record<string, unknown>);
      return new Response(JSON.stringify({ id: "int_ikinci_1", status: "queued" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (method === "GET" && url.includes(`/v1beta/interactions/${interactionId}`)) {
      return new Response(
        JSON.stringify({
          id: interactionId,
          status: "completed",
          steps: [{ type: "model_output", content: [{ type: "text", text: yanitMetni }] }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (method === "DELETE") return new Response("", { status: 200 });
    return new Response("Not Found", { status: 404 });
  });
  return { fetchMock: fetchMock as unknown as typeof fetch, gonderilenCreateGovdeleri };
}

function gonderilenItems(govde: Record<string, unknown> | undefined): Array<{ row_id: string }> {
  const input = Array.isArray(govde?.input) ? (govde.input as Array<{ text?: string }>) : [];
  const metin = String(input[0]?.text ?? "");
  const basla = metin.indexOf('{"items"');
  if (basla < 0) return [];
  const cozulen = JSON.parse(metin.slice(basla)) as { items?: Array<{ row_id: string }> };
  return Array.isArray(cozulen.items) ? cozulen.items : [];
}

function haritaKarti(rowId: string) {
  return {
    row_id: rowId,
    title: `Harita Ürün ${rowId}`,
    brand: "Örnek Marka",
    model: `H-${rowId}`,
    barcode: null,
    variant: "Siyah",
    size: "M",
    quantity: 1,
    unit: "Adet",
    unit_price: 50,
    category: "İç Giyim",
    short_description: "Pamuklu",
    official_domain: "marka.example",
    official_product_url: `https://marka.example/urun/${rowId}`,
    selected_image_url: `https://marka.example/img/${rowId}.jpg`,
    image_urls: [`https://marka.example/img/${rowId}.jpg`],
    grounding_sources: [`https://marka.example/urun/${rowId}`],
  };
}

function baslangicDurumu(ek?: Record<string, unknown>): Record<string, unknown> {
  return {
    googleInteractionId: "int_ilk_1",
    googleInteractionStatus: "in_progress",
    googleInteractionBaslangic: new Date().toISOString(),
    faturaAsama: "yedek_arama",
    araSatirlar: [araSatir(1), araSatir(2)],
    haritaKartlari: [],
    engelliAlanlar: [],
    ...ek,
  };
}

describe("Fatura odaklı 2. tur tamamlama (Kural 38 resmi SDK)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("GEMINI_API_KEY", "test-ikinci-tur-key");
    mocks.islemKaydet.mockResolvedValue(ISLEM_ID);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("1) yedekTur=1 iken 2. tur tetiklenmez", async () => {
    const { fetchMock, gonderilenCreateGovdeleri } = fetchKur(aramaYanitJson([{ rowId: "1", tam: true }, { rowId: "2", tam: false }]));
    vi.stubGlobal("fetch", fetchMock);
    const admin = tamBellekliAdmin(baslangicDurumu({ yedekTur: 1 }));

    await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);

    expect(gonderilenCreateGovdeleri).toHaveLength(0);
    expect(admin.isKaydiniOku().discovery_state.googleInteractionStatus).toBe("completed");
  });

  it("2) kalan süre 120 saniyenin altındayken 2. tur tetiklenmez", async () => {
    const { fetchMock, gonderilenCreateGovdeleri } = fetchKur(aramaYanitJson([{ rowId: "1", tam: true }, { rowId: "2", tam: false }]));
    vi.stubGlobal("fetch", fetchMock);
    const admin = tamBellekliAdmin(
      baslangicDurumu({ googleInteractionBaslangic: new Date(Date.now() - 610_000).toISOString() }),
    );

    await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);

    expect(gonderilenCreateGovdeleri).toHaveLength(0);
    expect(admin.isKaydiniOku().discovery_state.googleInteractionStatus).toBe("completed");
  });

  it("3) eksik satır yokken 2. tur tetiklenmez", async () => {
    const { fetchMock, gonderilenCreateGovdeleri } = fetchKur(aramaYanitJson([{ rowId: "1", tam: true }, { rowId: "2", tam: true }]));
    vi.stubGlobal("fetch", fetchMock);
    const admin = tamBellekliAdmin(baslangicDurumu());

    await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);

    expect(gonderilenCreateGovdeleri).toHaveLength(0);
    expect(admin.isKaydiniOku().discovery_state.googleInteractionStatus).toBe("completed");
  });

  it("4) uygun koşulda arama bir kez başlatılır, hazır kartlar haritaKartlari içinde korunur", async () => {
    const { fetchMock, gonderilenCreateGovdeleri } = fetchKur(aramaYanitJson([{ rowId: "1", tam: true }, { rowId: "2", tam: false }]));
    vi.stubGlobal("fetch", fetchMock);
    const admin = tamBellekliAdmin(baslangicDurumu());

    const yanit = await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);

    expect(gonderilenCreateGovdeleri).toHaveLength(1);
    const istekMetni = JSON.stringify(gonderilenCreateGovdeleri[0]?.input ?? "");
    expect(istekMetni).toContain('row_id\\":\\"2');
    expect(istekMetni).not.toContain('row_id\\":\\"1');
    const discovery = admin.isKaydiniOku().discovery_state;
    expect(discovery.yedekTur).toBe(1);
    expect(discovery.faturaAsama).toBe("yedek_arama");
    const haritaKartlari = discovery.haritaKartlari as Array<{ row_id: string; image_urls: string[] }>;
    expect(haritaKartlari.map((k) => k.row_id)).toEqual(["1"]);
    expect(haritaKartlari[0]?.image_urls).toHaveLength(1);
    expect(yanit).toMatchObject({ tamam: false, hazirlaniyor: true, asama: "okunuyor" });
  });

  it("5) 41+ eksik satırda 2. tura en fazla 40 satır gider", async () => {
    const araSatirlar = Array.from({ length: 45 }, (_, i) => araSatir(i + 1));
    const { fetchMock, gonderilenCreateGovdeleri } = fetchKur(aramaYanitJson([]));
    vi.stubGlobal("fetch", fetchMock);
    const admin = tamBellekliAdmin(baslangicDurumu({ araSatirlar }));

    await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);

    expect(gonderilenCreateGovdeleri).toHaveLength(1);
    const items = gonderilenItems(gonderilenCreateGovdeleri[0]);
    expect(items).toHaveLength(40);
    expect(items.map((item) => item.row_id)).toEqual(
      Array.from({ length: 40 }, (_, i) => String(i + 1)),
    );
  });

  it("6) engelliAlanlar içindeki official_domain 2. tura gitmez, engelsiz alan gider", async () => {
    const araSatirlar = [araSatir(1), { ...araSatir(2), official_domain: "serbest.example" }];
    const { fetchMock, gonderilenCreateGovdeleri } = fetchKur(aramaYanitJson([]));
    vi.stubGlobal("fetch", fetchMock);
    const admin = tamBellekliAdmin(
      baslangicDurumu({ araSatirlar, engelliAlanlar: ["marka.example"] }),
    );

    await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);

    expect(gonderilenCreateGovdeleri).toHaveLength(1);
    expect(gonderilenItems(gonderilenCreateGovdeleri[0]).map((item) => item.row_id)).toEqual(["2"]);
  });

  it("7) doğrulanmış sayfası ve görseli dolu kart 2. tura gitmez, eksik kart gider", async () => {
    const { fetchMock, gonderilenCreateGovdeleri } = fetchKur(
      aramaYanitJson([{ rowId: "1", tam: true }, { rowId: "2", tam: false }]),
    );
    vi.stubGlobal("fetch", fetchMock);
    const admin = tamBellekliAdmin(baslangicDurumu());

    await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);

    expect(gonderilenCreateGovdeleri).toHaveLength(1);
    expect(gonderilenItems(gonderilenCreateGovdeleri[0]).map((item) => item.row_id)).toEqual(["2"]);
  });

  it("8) 2. tur yanıtı işlenince haritaKartlari korunur, yeni kartlarla birleşir ve kayıt yolu doğru kart sayısıyla koşar", async () => {
    const { fetchMock } = fetchKur(
      aramaYanitJson([
        { rowId: "1", tam: true },
        { rowId: "2", tam: true },
        { rowId: "3", tam: true },
      ]),
      "int_ikinci_1",
    );
    vi.stubGlobal("fetch", fetchMock);
    const admin = tamBellekliAdmin(
      baslangicDurumu({
        googleInteractionId: "int_ikinci_1",
        yedekTur: 1,
        araSatirlar: [araSatir(1), araSatir(2), araSatir(3)],
        haritaKartlari: [haritaKarti("1")],
      }),
    );

    await arkaPlanFaturaSonucunuAl(admin, STORE_ID, SLUG, ISLEM_ID);

    expect(mocks.islemKaydet).toHaveBeenCalledTimes(1);
    const kaydedilen = mocks.islemKaydet.mock.calls[0]?.[0] as {
      satirlar: Array<{ ad: string }>;
    };
    expect(kaydedilen.satirlar).toHaveLength(3);
    expect(kaydedilen.satirlar.map((satir) => satir.ad)).toEqual([
      "Harita Ürün 1",
      "Ürün 2",
      "Ürün 3",
    ]);
  });
});

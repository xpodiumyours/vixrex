import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookieGet: vi.fn(),
  adminFrom: vi.fn(),
  adminRpc: vi.fn(),
  adminInsert: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.cookieGet }),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({ from: mocks.adminFrom, rpc: mocks.adminRpc }),
}));

import { signOwnerSession } from "@/lib/ownerSession";
import { POST as paytrCreateLinkPost } from "@/app/api/paytr/create-link/route";
import {
  AYLIK_PREMIUM_KURUS,
  EK_FATURA_PAKET_LISTESI,
  KATMAN_SOZLESMELERI,
  LANSMAN_INDIRIM_YUZDESI,
  UCRETLI_PAKET_LISTESI,
  katmanKotalariniAl,
  kurusTLMetni,
  odemePlaniniCoz,
  type UcretliPaketKodu,
} from "@/lib/fiyatlandirma";
import {
  PAYTR_AYLIK_PREMIUM_KRUS,
  paytrCreateLinkPayload,
  paytrCreateToken,
} from "@/lib/paytr";

const MAGAZA_ID = "11111111-1111-4111-8111-111111111111";
const SLUG = "aksakal-ticaret";
const OTURUM_TOKENI = "a".repeat(64);

const GUNCEL_MAGAZA = {
  privacy_notice_acknowledged: true,
  privacy_notice_version: "privacy-2026-12-11",
  privacy_notice_hash: "h-privacy-2026",
  terms_accepted: true,
  terms_version: "terms-2026-12-11",
  terms_hash: "h-terms-2026",
  premium_expires_at: null as string | null,
  created_at: "2026-12-20T00:00:00.000Z" as string | null,
};

const AKTIF_BELGELER = [
  { document_type: "privacy", version: "privacy-2026-12-11", content_hash: "h-privacy-2026" },
  { document_type: "terms", version: "terms-2026-12-11", content_hash: "h-terms-2026" },
];

function zincir(sonuc: { data?: unknown; error?: unknown }) {
  const z: Record<string, unknown> = {};
  z.select = vi.fn(() => z);
  z.eq = vi.fn(() => z);
  z.in = vi.fn(async () => sonuc);
  z.maybeSingle = vi.fn(async () => sonuc);
  return z;
}

function imzaliCerez(): string {
  return signOwnerSession(MAGAZA_ID, SLUG, OTURUM_TOKENI);
}

function paytrIstegi(ek: Record<string, unknown> = {}): NextRequest {
  return new NextRequest("http://localhost:3000/api/paytr/create-link", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ slug: SLUG, ...ek }),
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

function magazaZinciri(veri: Record<string, unknown> = GUNCEL_MAGAZA) {
  mocks.adminFrom.mockImplementation((tablo: string) => {
    if (tablo === "stores") return zincir({ data: veri, error: null });
    if (tablo === "legal_documents") return zincir({ data: AKTIF_BELGELER, error: null });
    if (tablo === "audit_logs") return { insert: mocks.adminInsert };
    throw new Error(`beklenmeyen tablo: ${tablo}`);
  });
}

describe("katmanlı fiyat şeması", () => {
  it("üç ücretli katmanın liste ve %50 lansman aylık/yıllık kuruş değerleri doğru", () => {
    expect(LANSMAN_INDIRIM_YUZDESI).toBe(50);
    expect(AYLIK_PREMIUM_KURUS).toBe(199000);
    expect(PAYTR_AYLIK_PREMIUM_KRUS).toBe(199000);

    const beklenen: Array<[UcretliPaketKodu, number, number, number, number]> = [
      ["esnaf_vitrin", 398000, 199000, 4776000, 1990000],
      ["buyuyen_magaza", 658000, 329000, 7896000, 3290000],
      ["pro_magaza", 1098000, 549000, 13176000, 5490000],
    ];

    for (const [kod, listeAylik, lansmanAylik, listeYillik, lansmanYillik] of beklenen) {
      const katman = KATMAN_SOZLESMELERI[kod];
      expect(katman.listeAylikKurus).toBe(listeAylik);
      expect(katman.lansmanAylikKurus).toBe(lansmanAylik);
      expect(katman.listeYillikKurus).toBe(listeYillik);
      expect(katman.lansmanYillikKurus).toBe(lansmanYillik);
      expect(katman.lansmanAylikKurus).toBe(
        Math.round((katman.listeAylikKurus * (100 - LANSMAN_INDIRIM_YUZDESI)) / 100)
      );
    }

    expect(UCRETLI_PAKET_LISTESI.map((paket) => paket.ad)).toEqual([
      "Esnaf Vitrin",
      "Büyüyen Mağaza",
      "Pro Mağaza",
    ]);
  });

  it("raftaAyirt tanışma dahil tüm aktif paketlerde açık, pasif kartvizitte kapalı", () => {
    for (const kod of ["tanisma", "esnaf_vitrin", "buyuyen_magaza", "pro_magaza"] as const) {
      expect(katmanKotalariniAl(kod).raftaAyirt).toBe(true);
    }
    expect(katmanKotalariniAl("pasif_kartvizit").raftaAyirt).toBe(false);
    expect(katmanKotalariniAl("tanisma").faturaAdet).toBe(2);
  });

  it("sıfır AI maliyetli dijital iz kanalları aktif paketlerde açık, pasif kartvizitte kapalı", () => {
    for (const kod of ["tanisma", "esnaf_vitrin", "buyuyen_magaza", "pro_magaza"] as const) {
      const kotalar = katmanKotalariniAl(kod);
      expect(kotalar.googleMerchant).toBe(true);
      expect(kotalar.tamGeoDizin).toBe(true);
      expect(kotalar.markaRafi).toBe(true);
    }
    const pasif = katmanKotalariniAl("pasif_kartvizit");
    expect(pasif.googleMerchant).toBe(false);
    expect(pasif.tamGeoDizin).toBe(false);
    expect(pasif.markaRafi).toBe(false);

    for (const kod of ["tanisma", "esnaf_vitrin", "buyuyen_magaza"] as const) {
      expect(katmanKotalariniAl(kod).googleIsletmeSenkron).toBe(false);
    }
    expect(katmanKotalariniAl("pro_magaza").googleIsletmeSenkron).toBe(true);
  });

  it("AI maliyet kalkanı kotaları kurucu dijital iz kararından etkilenmez", () => {
    expect(katmanKotalariniAl("tanisma")).toMatchObject({
      faturaAdet: 2,
      faturaGunlukTavan: 2,
      faturaSatir: 25,
      aktifUrun: 25,
      asistanMesaj: 30,
      blogYazisi: 0,
      blogOneriGunluk: 0,
      seoYenileme: 1,
    });
    expect(katmanKotalariniAl("esnaf_vitrin")).toMatchObject({
      faturaAdet: 4,
      faturaGunlukTavan: 4,
      faturaSatir: 120,
      aktifUrun: 150,
      asistanMesaj: 150,
      blogYazisi: 2,
      blogOneriGunluk: 2,
      seoYenileme: 2,
    });
    expect(katmanKotalariniAl("buyuyen_magaza")).toMatchObject({
      faturaAdet: 10,
      faturaGunlukTavan: 5,
      faturaSatir: 350,
      aktifUrun: 750,
      asistanMesaj: 400,
      blogYazisi: 6,
      blogOneriGunluk: 3,
      seoYenileme: 6,
    });
    expect(katmanKotalariniAl("pro_magaza")).toMatchObject({
      faturaAdet: 25,
      faturaGunlukTavan: 10,
      faturaSatir: 900,
      aktifUrun: 3000,
      asistanMesaj: 1000,
      blogYazisi: 12,
      blogOneriGunluk: 5,
      seoYenileme: 12,
    });
  });

  it("ek fatura paketleri lansman kuruşu ve satır çözümleri", () => {
    const bes = odemePlaniniCoz("ek_fatura_5");
    expect(bes).toEqual(
      expect.objectContaining({
        tur: "ek_fatura",
        donem: "tek_sefer",
        tutarKurus: 59000,
        listeTutarKurus: 118000,
        uzatmaGun: 0,
        ekFaturaAdet: 5,
        ekFaturaSatir: 175,
      })
    );

    const onbes = odemePlaniniCoz("ek_fatura_15");
    expect(onbes).toEqual(
      expect.objectContaining({
        tur: "ek_fatura",
        tutarKurus: 149000,
        listeTutarKurus: 298000,
        ekFaturaAdet: 15,
        ekFaturaSatir: 500,
      })
    );

    expect(EK_FATURA_PAKET_LISTESI.map((paket) => paket.kod)).toEqual([
      "ek_fatura_5",
      "ek_fatura_15",
    ]);
  });

  it("abonelik planı aylık/yıllık tutar ve uzatma günü verir", () => {
    expect(odemePlaniniCoz("pro_magaza_aylik")).toEqual(
      expect.objectContaining({
        tur: "abonelik",
        katmanKodu: "pro_magaza",
        donem: "aylik",
        tutarKurus: 549000,
        uzatmaGun: 30,
      })
    );
    expect(odemePlaniniCoz("esnaf_vitrin_yillik")).toEqual(
      expect.objectContaining({
        donem: "yillik",
        tutarKurus: 1990000,
        uzatmaGun: 365,
      })
    );
  });

  it("geçersiz plan kodu null döner", () => {
    expect(odemePlaniniCoz("sahte_paket")).toBeNull();
    expect(odemePlaniniCoz("")).toBeNull();
    expect(odemePlaniniCoz("esnaf_vitrin_haftalik")).toBeNull();
  });

  it("kurusTLMetni noktalı okunaklı biçim üretir", () => {
    expect(kurusTLMetni(199000)).toBe("1.990 TL");
    expect(kurusTLMetni(59000)).toBe("590 TL");
    expect(kurusTLMetni(149050)).toBe("1.490,50 TL");
    expect(kurusTLMetni(0)).toBe("0 TL");
  });
});

describe("POST /api/paytr/create-link — paket kodu ve sunucu fiyatı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("OWNER_SESSION_SECRET", "k".repeat(32));
    vi.stubEnv("PAYTR_MERCHANT_ID", "123456");
    vi.stubEnv("PAYTR_MERCHANT_KEY", "a".repeat(32));
    vi.stubEnv("PAYTR_MERCHANT_SALT", "b".repeat(32));
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "s".repeat(32));
    mocks.cookieGet.mockReturnValue({ value: imzaliCerez() });
    mocks.adminRpc.mockResolvedValue({ error: null });
    mocks.adminInsert.mockResolvedValue({ error: null });
    magazaZinciri();
    fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ status: "success", link: "https://www.paytr.com/link/TEST123" }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
    );
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("geçersiz planCode 400 INVALID_PLAN_CODE döner ve sipariş açılmaz", async () => {
    const yanit = await paytrCreateLinkPost(paytrIstegi({ planCode: "sahte_paket" }));
    const govde = (await yanit.json()) as { kod?: string };

    expect(yanit.status).toBe(400);
    expect(govde.kod).toBe("INVALID_PLAN_CODE");
    expect(mocks.adminRpc).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["", "   ", 123, null])(
    "boş veya tip-dışı planCode (%j) sessizce varsayılana düşmez, 400 INVALID_PLAN_CODE döner",
    async (planCode) => {
      const yanit = await paytrCreateLinkPost(paytrIstegi({ planCode }));
      const govde = (await yanit.json()) as { kod?: string };

      expect(yanit.status).toBe(400);
      expect(govde.kod).toBe("INVALID_PLAN_CODE");
      expect(mocks.adminRpc).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  it("planCode yoksa geriye uyumlu esnaf_vitrin_aylik kullanılır", async () => {
    const yanit = await paytrCreateLinkPost(paytrIstegi());

    expect(yanit.status).toBe(200);
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({ p_amount_kurus: 199000, p_plan_code: "esnaf_vitrin_aylik" })
    );
    const params = new URLSearchParams(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(params.get("price")).toBe("199000");
  });

  it("istemcinin enjekte ettiği düşük amountKurus yok sayılır; pro_magaza_aylik 549000 kuruş üzerinden açılır", async () => {
    const yanit = await paytrCreateLinkPost(
      paytrIstegi({ planCode: "pro_magaza_aylik", amountKurus: 100 })
    );

    expect(yanit.status).toBe(200);
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({ p_amount_kurus: 549000, p_plan_code: "pro_magaza_aylik" })
    );
    const params = new URLSearchParams(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(params.get("price")).toBe("549000");
    expect(params.get("name")).toBe("Pro Mağaza (Aylık)");
  });

  it("ek fatura paketi süresi dolmuş pasif mağazada 422 ACTIVE_PLAN_REQUIRED döner", async () => {
    magazaZinciri({
      ...GUNCEL_MAGAZA,
      premium_expires_at: "2000-01-01T00:00:00.000Z",
      created_at: "2000-01-01T00:00:00.000Z",
    });

    const yanit = await paytrCreateLinkPost(paytrIstegi({ planCode: "ek_fatura_5" }));
    const govde = (await yanit.json()) as { kod?: string };

    expect(yanit.status).toBe(422);
    expect(govde.kod).toBe("ACTIVE_PLAN_REQUIRED");
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });

  it("ek fatura paketi aktif premiumlu mağazada 59000 kuruşla sipariş açar", async () => {
    magazaZinciri({
      ...GUNCEL_MAGAZA,
      premium_expires_at: "2099-01-01T00:00:00.000Z",
      created_at: "2000-01-01T00:00:00.000Z",
    });

    const yanit = await paytrCreateLinkPost(paytrIstegi({ planCode: "ek_fatura_5" }));

    expect(yanit.status).toBe(200);
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({ p_amount_kurus: 59000, p_plan_code: "ek_fatura_5" })
    );
    const params = new URLSearchParams(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(params.get("price")).toBe("59000");
  });

  it("ek_fatura_15 aktif 14 günlük denemede 149000 kuruşla sipariş açar", async () => {
    magazaZinciri({
      ...GUNCEL_MAGAZA,
      premium_expires_at: null,
      created_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    });

    const yanit = await paytrCreateLinkPost(paytrIstegi({ planCode: "ek_fatura_15" }));

    expect(yanit.status).toBe(200);
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({ p_amount_kurus: 149000, p_plan_code: "ek_fatura_15" })
    );
    const params = new URLSearchParams(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(params.get("price")).toBe("149000");
  });

  it("ek fatura paketi created_at ve premium_expires_at null ise 422 ACTIVE_PLAN_REQUIRED döner", async () => {
    magazaZinciri({
      ...GUNCEL_MAGAZA,
      premium_expires_at: null,
      created_at: null,
    });

    const yanit = await paytrCreateLinkPost(paytrIstegi({ planCode: "ek_fatura_15" }));
    const govde = (await yanit.json()) as { kod?: string };

    expect(yanit.status).toBe(422);
    expect(govde.kod).toBe("ACTIVE_PLAN_REQUIRED");
    expect(mocks.adminRpc).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("ek fatura paketi 14 günlük denemeyi aşmış mağazada 422 ACTIVE_PLAN_REQUIRED döner", async () => {
    magazaZinciri({
      ...GUNCEL_MAGAZA,
      premium_expires_at: null,
      created_at: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
    });

    const yanit = await paytrCreateLinkPost(paytrIstegi({ planCode: "ek_fatura_15" }));
    const govde = (await yanit.json()) as { kod?: string };

    expect(yanit.status).toBe(422);
    expect(govde.kod).toBe("ACTIVE_PLAN_REQUIRED");
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });

  it("create_premium_order RATE_LIMITED döndüğünde 400 döner ve PayTR çağrılmaz", async () => {
    mocks.adminRpc.mockResolvedValue({ error: { message: "RATE_LIMITED" } });

    const yanit = await paytrCreateLinkPost(paytrIstegi());

    expect(yanit.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("PayTR dış servisi hata döndürdüğünde 502 döner", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: "failed", reason: "invalid token" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );

    const yanit = await paytrCreateLinkPost(paytrIstegi());

    expect(yanit.status).toBe(502);
  });

  it("PayTR dış servisi erişilemez olduğunda 502 döner", async () => {
    fetchMock.mockRejectedValue(new Error("ağ hatası"));

    const yanit = await paytrCreateLinkPost(paytrIstegi());

    expect(yanit.status).toBe(502);
  });
});

describe("PayTR tutar koruması — paytrTutarKurus", () => {
  const taban = {
    merchantId: "123456",
    merchantKey: "test-key",
    merchantSalt: "test-salt",
    name: "VixRex Premium — Aylık",
    callbackId: "vx_abc123",
    callbackLink: "https://vixrex.com/api/paytr/callback",
  };

  it.each([0, -500, 19.99, Number.NaN])(
    "geçersiz amountKurus (%j) INVALID_PAYTR_AMOUNT fırlatır",
    (amountKurus) => {
      expect(() => paytrCreateToken({ ...taban, amountKurus })).toThrow(
        "INVALID_PAYTR_AMOUNT"
      );
      expect(() => paytrCreateLinkPayload({ ...taban, amountKurus })).toThrow(
        "INVALID_PAYTR_AMOUNT"
      );
    }
  );

  it("pozitif tam sayı amountKurus imzaya ve istek gövdesine girer", () => {
    const params = paytrCreateLinkPayload({ ...taban, amountKurus: 149000 });
    expect(params.get("price")).toBe("149000");
    expect(params.get("paytr_token")).toBe(
      paytrCreateToken({ ...taban, amountKurus: 149000 })
    );
  });
});

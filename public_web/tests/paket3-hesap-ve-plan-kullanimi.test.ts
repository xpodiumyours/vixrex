import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookieGet: vi.fn(),
  adminFrom: vi.fn(),
  adminRpc: vi.fn(),
  adminInsert: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.cookieGet }),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: mocks.adminFrom,
    rpc: mocks.adminRpc,
    auth: { getUser: mocks.getUser },
  }),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: mocks.createClient,
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { rpc: mocks.rpc },
  isSupabaseConfigured: () => false,
}));

import { OWNER_SESSION_COOKIE } from "@/lib/ownerSession";
import { GET as planKullanimGet } from "@/app/api/owner-plan-usage/route";
import { POST as ownerAcceptLegalPost } from "@/app/api/owner-accept-legal/route";
import { POST as paytrCreateLinkPost } from "@/app/api/paytr/create-link/route";
import { cozMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";
import IslemRehberiPage from "@/app/(site)/islem-rehberi/page";
import FiyatlandirmaPage from "@/app/(site)/fiyatlandirma/page";
import {
  AYLIK_PREMIUM_FIYAT,
  EK_FATURA_PAKET_LISTESI,
  UCRETLI_PAKET_LISTESI,
} from "@/lib/fiyatlandirma";

const GUN_MS = 24 * 60 * 60 * 1000;
const MAGAZA_ID = "11111111-1111-4111-8111-111111111111";
const SLUG = "aksakal-ticaret";
const KULLANICI_ID = "22222222-2222-4222-8222-222222222222";
const DIGER_KULLANICI_ID = "33333333-3333-4333-8333-333333333333";
const GELECEK = "2099-01-01T00:00:00.000Z";

const AKTIF_BELGELER = [
  { document_type: "privacy", version: "privacy-2026-12-11", content_hash: "h-privacy-2026" },
  { document_type: "terms", version: "terms-2026-12-11", content_hash: "h-terms-2026" },
];

interface SorguSonucu {
  data?: unknown;
  error?: unknown;
  count?: number | null;
}

function zincir(sonuc: SorguSonucu) {
  const z: Record<string, unknown> = {};
  z.select = vi.fn(() => z);
  z.eq = vi.fn(() => z);
  z.gte = vi.fn(() => z);
  z.in = vi.fn(async () => sonuc);
  z.order = vi.fn(() => z);
  z.limit = vi.fn(() => z);
  z.maybeSingle = vi.fn(async () => sonuc);
  z.then = (coz: (s: unknown) => unknown) => Promise.resolve(sonuc).then(coz);
  return z;
}

function magazaSatiri(ek: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: MAGAZA_ID,
    slug: SLUG,
    user_id: KULLANICI_ID,
    created_at: new Date(Date.now() - 40 * GUN_MS).toISOString(),
    premium_expires_at: GELECEK,
    billing_cycle: "yillik",
    plan_tier: "buyuyen_magaza",
    extra_invoice_credits: 5,
    extra_invoice_line_credits: 175,
    privacy_notice_acknowledged: true,
    privacy_notice_version: "privacy-2026-12-11",
    privacy_notice_hash: "h-privacy-2026",
    terms_accepted: true,
    terms_version: "terms-2026-12-11",
    terms_hash: "h-terms-2026",
    ...ek,
  };
}

function magazaZinciri(satir: Record<string, unknown> | null) {
  const filtreler: Array<[string, unknown]> = [];
  const uygun = () =>
    satir !== null &&
    filtreler.every(([kolon, deger]) => {
      if (kolon === "id" || kolon === "slug" || kolon === "user_id") {
        return satir[kolon] === deger;
      }
      return true;
    });
  const z: Record<string, unknown> = {};
  z.select = vi.fn(() => z);
  z.eq = vi.fn((kolon: string, deger: unknown) => {
    filtreler.push([kolon, deger]);
    return z;
  });
  z.order = vi.fn(() => z);
  z.limit = vi.fn(() => z);
  z.maybeSingle = vi.fn(async () => ({ data: uygun() ? satir : null, error: null }));
  return z;
}

function isZinciri(
  isler: Array<{ id: string; created_at: string }>,
  hata: unknown = null,
) {
  let baslangic: string | null = null;
  const z: Record<string, unknown> = {};
  z.select = vi.fn(() => z);
  z.eq = vi.fn(() => z);
  z.gte = vi.fn((kolon: string, deger: string) => {
    if (kolon === "created_at") baslangic = deger;
    return z;
  });
  z.then = (coz: (s: unknown) => unknown) => {
    if (hata) return Promise.resolve({ data: null, error: hata }).then(coz);
    const veri = baslangic
      ? isler.filter((is) => is.created_at >= baslangic!)
      : isler;
    return Promise.resolve({ data: veri, error: null }).then(coz);
  };
  return z;
}

interface AdminSecenekleri {
  magaza?: Record<string, unknown> | null;
  belgeler?: unknown;
  isler?: Array<{ id: string; created_at: string }>;
  isHatasi?: unknown;
  satirSayisi?: number;
  urunSayisi?: number;
  blogSayisi?: number;
}

function adminKur(secenekler: AdminSecenekleri = {}) {
  mocks.adminFrom.mockImplementation((tablo: string) => {
    if (tablo === "stores") {
      return magazaZinciri(
        secenekler.magaza === undefined ? magazaSatiri() : secenekler.magaza,
      );
    }
    if (tablo === "legal_documents") {
      return zincir({ data: secenekler.belgeler ?? AKTIF_BELGELER, error: null });
    }
    if (tablo === "invoice_jobs") {
      return isZinciri(
        secenekler.isler ?? [
          { id: "is-1", created_at: new Date(Date.now() - GUN_MS).toISOString() },
          { id: "is-2", created_at: new Date(Date.now() - 2 * GUN_MS).toISOString() },
        ],
        secenekler.isHatasi ?? null,
      );
    }
    if (tablo === "invoice_job_lines") {
      return zincir({ data: null, error: null, count: secenekler.satirSayisi ?? 42 });
    }
    if (tablo === "products") {
      return zincir({ data: null, error: null, count: secenekler.urunSayisi ?? 7 });
    }
    if (tablo === "store_articles") {
      return zincir({ data: null, error: null, count: secenekler.blogSayisi ?? 3 });
    }
    if (tablo === "audit_logs") return { insert: mocks.adminInsert };
    throw new Error(`beklenmeyen tablo: ${tablo}`);
  });
}

function bearerBasligi(jwt = "user-jwt") {
  return { authorization: `Bearer ${jwt}` };
}

function planIstegi(basliklar: Record<string, string> = {}) {
  return new NextRequest("http://localhost:3000/api/owner-plan-usage", {
    headers: basliklar,
  });
}

function paytrIstegi(jwt: string, govde: Record<string, unknown>) {
  return new NextRequest("http://localhost:3000/api/paytr/create-link", {
    method: "POST",
    headers: { "content-type": "application/json", ...bearerBasligi(jwt) },
    body: JSON.stringify(govde),
  });
}

function gecerliKullanici(id = KULLANICI_ID) {
  return { data: { user: { id, is_anonymous: false } }, error: null };
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookieGet.mockReturnValue(undefined);
  mocks.adminRpc.mockResolvedValue({ error: null });
  mocks.adminInsert.mockResolvedValue({ error: null });
  vi.stubEnv("OWNER_SESSION_SECRET", "k".repeat(32));
  vi.stubEnv("PAYTR_MERCHANT_ID", "123456");
  vi.stubEnv("PAYTR_MERCHANT_KEY", "a".repeat(32));
  vi.stubEnv("PAYTR_MERCHANT_SALT", "b".repeat(32));
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "s".repeat(32));
  fetchMock = vi.fn(
    async () =>
      new Response(
        JSON.stringify({ status: "success", link: "https://www.paytr.com/link/TEST123" }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
  );
  vi.stubGlobal("fetch", fetchMock);
  adminKur();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("GET /api/owner-plan-usage", () => {
  it("kimlik yoksa 401 döner ve veritabanına dokunmaz", async () => {
    const yanit = await planKullanimGet(planIstegi());

    expect(yanit.status).toBe(401);
    expect(mocks.adminFrom).not.toHaveBeenCalled();
  });

  it("anonim kullanıcıda 401 döner", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: KULLANICI_ID, is_anonymous: true } },
      error: null,
    });

    const yanit = await planKullanimGet(planIstegi(bearerBasligi()));

    expect(yanit.status).toBe(401);
  });

  it("geçersiz jeton hatasında 401 döner", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: { message: "invalid JWT" },
    });

    const yanit = await planKullanimGet(planIstegi(bearerBasligi("bozuk")));

    expect(yanit.status).toBe(401);
  });

  it("mağazası olmayan kullanıcıya 200 { magazaVar: false } döner", async () => {
    mocks.getUser.mockResolvedValue(gecerliKullanici());
    adminKur({ magaza: null });

    const yanit = await planKullanimGet(planIstegi(bearerBasligi()));
    const govde = (await yanit.json()) as Record<string, unknown>;

    expect(yanit.status).toBe(200);
    expect(govde).toEqual({ tamam: true, magazaVar: false });
  });

  it("veritabanı hatasında fail-closed 503 döner", async () => {
    mocks.getUser.mockResolvedValue(gecerliKullanici());
    adminKur({ isHatasi: { message: "bağlantı kapalı" } });

    const yanit = await planKullanimGet(planIstegi(bearerBasligi()));

    expect(yanit.status).toBe(503);
  });

  it("büyüyen mağaza + ek kredide gerçek sayaçları ve yasal onayı döner", async () => {
    mocks.getUser.mockResolvedValue(gecerliKullanici());

    const yanit = await planKullanimGet(planIstegi(bearerBasligi()));
    const govde = (await yanit.json()) as {
      magazaVar: boolean;
      katman: string;
      katmanAdi: string;
      donem: string;
      ucretliAktif: boolean;
      kotalar: { faturaAdet: number; faturaSatir: number; aktifUrun: number };
      ekFaturaAdet: number;
      ekFaturaSatir: number;
      kalanGun: number;
      kullanim: Record<string, number>;
      yasalOnayTam: boolean;
    };

    expect(yanit.status).toBe(200);
    expect(govde.magazaVar).toBe(true);
    expect(govde.katman).toBe("buyuyen_magaza");
    expect(govde.katmanAdi).toBe("Büyüyen Mağaza");
    expect(govde.donem).toBe("yillik");
    expect(govde.ucretliAktif).toBe(true);
    expect(govde.kotalar.faturaAdet).toBe(10);
    expect(govde.kotalar.faturaSatir).toBe(350);
    expect(govde.kotalar.aktifUrun).toBe(750);
    expect(govde.ekFaturaAdet).toBe(5);
    expect(govde.ekFaturaSatir).toBe(175);
    expect(govde.kalanGun).toBeGreaterThan(0);
    expect(govde.kullanim).toEqual({
      faturaAdet: 2,
      faturaSatir: 42,
      gorunurUrun: 7,
      blogYazisi: 3,
    });
    expect(govde.yasalOnayTam).toBe(true);
    expect(JSON.stringify(govde)).not.toContain("user-jwt");
  });

  it("sürüm-hash eşleşmediğinde yasalOnayTam false döner", async () => {
    mocks.getUser.mockResolvedValue(gecerliKullanici());
    adminKur({ magaza: magazaSatiri({ terms_hash: "eski-hash" }) });

    const yanit = await planKullanimGet(planIstegi(bearerBasligi()));
    const govde = (await yanit.json()) as { yasalOnayTam?: boolean };

    expect(govde.yasalOnayTam).toBe(false);
  });

  it("tanışmada tüm dönemi, ücretli pakette son 30 günü sayar", async () => {
    const yeniMagaza = magazaSatiri({
      created_at: new Date(Date.now() - 3 * GUN_MS).toISOString(),
      premium_expires_at: null,
      plan_tier: "tanisma",
      extra_invoice_credits: 0,
      extra_invoice_line_credits: 0,
    });
    const isler = [
      { id: "eski", created_at: new Date(Date.now() - 40 * GUN_MS).toISOString() },
      { id: "yeni", created_at: new Date(Date.now() - GUN_MS).toISOString() },
    ];
    mocks.getUser.mockResolvedValue(gecerliKullanici());
    adminKur({ magaza: yeniMagaza, isler });

    const tanismaYaniti = await planKullanimGet(planIstegi(bearerBasligi()));
    const tanisma = (await tanismaYaniti.json()) as {
      katman: string;
      denemeAktif: boolean;
      kalanGun: number;
      kullanim: { faturaAdet: number };
    };
    expect(tanisma.katman).toBe("tanisma");
    expect(tanisma.denemeAktif).toBe(true);
    expect(tanisma.kalanGun).toBe(11);
    expect(tanisma.kullanim.faturaAdet).toBe(2);

    adminKur({ magaza: magazaSatiri(), isler });
    const ucretliYaniti = await planKullanimGet(planIstegi(bearerBasligi()));
    const ucretli = (await ucretliYaniti.json()) as { kullanim: { faturaAdet: number } };
    expect(ucretli.kullanim.faturaAdet).toBe(1);
  });
});

describe("POST /api/paytr/create-link — Bearer sahiplik köprüsü", () => {
  it("çerez yokken kendi mağazası için yıllık Büyüyen Mağaza siparişini 3.290.000 kuruşla açar", async () => {
    mocks.getUser.mockResolvedValue(gecerliKullanici());

    const yanit = await paytrCreateLinkPost(
      paytrIstegi("user-jwt", { slug: SLUG, planCode: "buyuyen_magaza_yillik" }),
    );

    expect(yanit.status).toBe(200);
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({
        p_store_id: MAGAZA_ID,
        p_amount_kurus: 3290000,
        p_plan_code: "buyuyen_magaza_yillik",
      }),
    );
    const params = new URLSearchParams(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(params.get("price")).toBe("3290000");
  });

  it("slug verilmeden de kullanıcının kendi mağazasını bulup sipariş açar", async () => {
    mocks.getUser.mockResolvedValue(gecerliKullanici());

    const yanit = await paytrCreateLinkPost(
      paytrIstegi("user-jwt", { planCode: "buyuyen_magaza_yillik" }),
    );

    expect(yanit.status).toBe(200);
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({
        p_store_id: MAGAZA_ID,
        p_amount_kurus: 3290000,
        p_plan_code: "buyuyen_magaza_yillik",
      }),
    );
  });

  it("çerez yokken kendi mağazası için ek fatura paketini 59.000 kuruşla açar", async () => {
    mocks.getUser.mockResolvedValue(gecerliKullanici());

    const yanit = await paytrCreateLinkPost(
      paytrIstegi("user-jwt", { slug: SLUG, planCode: "ek_fatura_5" }),
    );

    expect(yanit.status).toBe(200);
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({
        p_store_id: MAGAZA_ID,
        p_amount_kurus: 59000,
        p_plan_code: "ek_fatura_5",
      }),
    );
  });

  it("başka kullanıcının mağazası için sipariş açmaz", async () => {
    mocks.getUser.mockResolvedValue(gecerliKullanici(DIGER_KULLANICI_ID));

    const yanit = await paytrCreateLinkPost(
      paytrIstegi("diger-jwt", { slug: SLUG, planCode: "buyuyen_magaza_yillik" }),
    );

    expect(yanit.status).toBe(403);
    expect(mocks.adminRpc).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("anonim kullanıcıda 401 döner", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: KULLANICI_ID, is_anonymous: true } },
      error: null,
    });

    const yanit = await paytrCreateLinkPost(
      paytrIstegi("anonim-jwt", { slug: SLUG, planCode: "buyuyen_magaza_yillik" }),
    );

    expect(yanit.status).toBe(401);
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });
});

const KURUCU_ESNAF_FIYATLARI = [
  "1.990 TL",
  "3.290 TL",
  "5.490 TL",
  "19.900 TL",
  "32.900 TL",
  "54.900 TL",
  "590 TL",
  "1.490 TL",
];

const ESKI_USTU_CIZILI_FIYATLAR = [
  "3.980",
  "6.580",
  "10.980",
  "47.760",
  "78.960",
  "131.760",
  "1.180",
  "2.980",
];

function gorunenMetin(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function reklamKuruluUyumunuDogrula(html: string) {
  const metin = gorunenMetin(html);
  const kucuk = metin.toLowerCase();

  expect(metin).toContain("Kurucu Esnaf Tarifesi");
  for (const fiyat of KURUCU_ESNAF_FIYATLARI) {
    expect(metin).toContain(fiyat);
  }
  for (const eskiFiyat of ESKI_USTU_CIZILI_FIYATLAR) {
    expect(metin).not.toContain(eskiFiyat);
  }
  expect(metin).not.toContain("%50");
  expect(kucuk).not.toContain("yapay zeka");
  expect(kucuk).not.toContain("chatbot");
  expect(kucuk).not.toContain("gemini");
  expect(kucuk).not.toMatch(/\bbot\b/);
  expect(metin).not.toMatch(/\bAI\b/);
  expect(metin).not.toMatch(/\bGEO\b/);
  expect(metin).not.toMatch(/\bAEO\b/);
  expect(metin).not.toContain("$");
}

describe("Kurucu Esnaf Tarifesi ve RG 33297 Reklam Kurulu uyumu", () => {
  it("İşlem Rehberi net tarifeyi gösterir; üstü çizili eski liste fiyatı ve %50 iddiası taşımaz", () => {
    const html = renderToStaticMarkup(createElement(IslemRehberiPage));

    reklamKuruluUyumunuDogrula(html);
    expect(html).not.toContain("line-through");
    expect(html).toContain(AYLIK_PREMIUM_FIYAT);
    expect(html).toContain("14 gün");
  });

  it("Fiyatlandırma sayfası üç paketi, 14 gün kartsız başlangıcı ve sezonluk ek fatura paketlerini gösterir", () => {
    const html = renderToStaticMarkup(createElement(FiyatlandirmaPage));

    reklamKuruluUyumunuDogrula(html);
    expect(html).not.toContain("line-through");
    const metin = gorunenMetin(html);
    expect(metin).toContain("Aylık Ödeme");
    expect(metin).toContain("Yıllık Peşin (2 Ay Bizden)");
    expect(metin).toContain(
      "Kredi kartı gerekmeden 14 gün boyunca 2 fatura (150 satır), 150 ürün ve 2 Saat Rafta Ayırt ile mağazanı kur. Abone olmazsan hiçbir verin silinmez; mağazan 10 ürünlük Temel Dijital Kartvizit olarak yayında kalır.",
    );
    for (const katman of UCRETLI_PAKET_LISTESI) {
      expect(html).toContain(katman.ad);
    }
    for (const ekPaket of EK_FATURA_PAKET_LISTESI) {
      expect(html).toContain(ekPaket.ad);
    }
    expect(html).toContain("2 Saat Rafta Ayırt");
    expect(html).toContain("14 Gün Kartsız");
    expect(html).toContain("Aylık sıfırlanmaz, kullanıldıkça düşer.");
    expect(html).toContain('href="/app"');
    expect(html).toContain('href="/app/hesap"');
    expect(html).toContain('href="/islem-rehberi"');
  });
});

describe("POST /api/owner-accept-legal — Bearer-only sözleşme onayı ve PayTR zinciri", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-test");
    mocks.createClient.mockReturnValue({
      auth: { getUser: mocks.getUser },
      rpc: mocks.rpc,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function legalIstegi() {
    return new NextRequest("http://localhost:3000/api/owner-accept-legal", {
      method: "POST",
      headers: { "content-type": "application/json", ...bearerBasligi() },
      body: JSON.stringify({
        slug: SLUG,
        privacyAcknowledged: true,
        termsAccepted: true,
        publicationConsent: true,
      }),
    });
  }

  it("çerez yokken yalnız Bearer oturumuyla sözleşmeyi onaylar ve PayTR linki üretir", async () => {
    const magaza = magazaSatiri({
      edit_token: "b".repeat(64),
      privacy_notice_acknowledged: false,
      privacy_notice_version: null,
      privacy_notice_hash: null,
      terms_accepted: false,
      terms_version: null,
      terms_hash: null,
    });
    mocks.getUser.mockResolvedValue(gecerliKullanici());
    adminKur({ magaza });
    mocks.rpc.mockImplementation(async (ad: string) => {
      if (ad === "create_owner_session") {
        return { data: { code: "tek-kullanimlik-kod" }, error: null };
      }
      if (ad === "consume_owner_session") {
        return {
          data: { store_id: MAGAZA_ID, slug: SLUG, session_token: "c".repeat(64) },
          error: null,
        };
      }
      if (ad === "accept_store_legal_consent") {
        magaza.privacy_notice_acknowledged = true;
        magaza.privacy_notice_version = "privacy-2026-12-11";
        magaza.privacy_notice_hash = "h-privacy-2026";
        magaza.terms_accepted = true;
        magaza.terms_version = "terms-2026-12-11";
        magaza.terms_hash = "h-terms-2026";
        return { data: { accepted: true }, error: null };
      }
      return { data: null, error: null };
    });

    const onayYaniti = await ownerAcceptLegalPost(legalIstegi());

    expect(onayYaniti.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("accept_store_legal_consent", {
      p_session_token: "c".repeat(64),
    });
    const cerezler = (
      onayYaniti.headers.getSetCookie?.() ?? [onayYaniti.headers.get("set-cookie") ?? ""]
    ).join("\n");
    expect(cerezler).toContain(OWNER_SESSION_COOKIE);

    const odemeYaniti = await paytrCreateLinkPost(
      paytrIstegi("user-jwt", { slug: SLUG, planCode: "buyuyen_magaza_aylik" }),
    );

    expect(odemeYaniti.status).toBe(200);
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({
        p_store_id: MAGAZA_ID,
        p_plan_code: "buyuyen_magaza_aylik",
      }),
    );
    const odemeGovdesi = (await odemeYaniti.json()) as { link?: string; kod?: string };
    expect(odemeGovdesi.kod).toBeUndefined();
    expect(odemeGovdesi.link).toBe("https://www.paytr.com/link/TEST123");
  });

  it("başka mağazaya ait Bearer jetonunu 403 ile reddeder ve onay RPC'sini çağırmaz", async () => {
    const magaza = magazaSatiri({ edit_token: "b".repeat(64) });
    mocks.getUser.mockResolvedValue(gecerliKullanici(DIGER_KULLANICI_ID));
    adminKur({ magaza });

    const yanit = await ownerAcceptLegalPost(legalIstegi());

    expect(yanit.status).toBe(403);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("trial_started_at göç koruması ve yaşam döngüsü", () => {
  const simdiMs = Date.now();
  const altmisGunOnce = new Date(simdiMs - 60 * GUN_MS).toISOString();

  it("60 gün önce açılmış mağaza göç günü 14 günlük tanışma hakkı alır, 15. günde pasif kartvizite düşer", async () => {
    const bugun = new Date(simdiMs).toISOString();
    const magaza = magazaSatiri({
      created_at: altmisGunOnce,
      trial_started_at: bugun,
      premium_expires_at: null,
      plan_tier: "tanisma",
      extra_invoice_credits: 0,
      extra_invoice_line_credits: 0,
    });
    mocks.getUser.mockResolvedValue(gecerliKullanici());
    adminKur({ magaza });

    const taze = cozMagazaPaketDurumu({
      created_at: altmisGunOnce,
      trial_started_at: bugun,
      premium_expires_at: null,
    });
    expect(taze.katman).toBe("tanisma");
    expect(taze.denemeAktif).toBe(true);
    expect(taze.kotalar.raftaAyirt).toBe(true);
    expect(taze.kotalar.aktifUrun).toBe(150);

    const tazeYanit = await planKullanimGet(planIstegi(bearerBasligi()));
    const tazeGovde = (await tazeYanit.json()) as {
      katman: string;
      denemeAktif: boolean;
      kotalar: { raftaAyirt: boolean };
      kalanGun: number;
    };
    expect(tazeYanit.status).toBe(200);
    expect(tazeGovde.katman).toBe("tanisma");
    expect(tazeGovde.denemeAktif).toBe(true);
    expect(tazeGovde.kotalar.raftaAyirt).toBe(true);
    expect(tazeGovde.kalanGun).toBe(14);

    const onbesGunOnce = new Date(simdiMs - 15 * GUN_MS).toISOString();
    magaza.trial_started_at = onbesGunOnce;

    const eski = cozMagazaPaketDurumu({
      created_at: altmisGunOnce,
      trial_started_at: onbesGunOnce,
      premium_expires_at: null,
    });
    expect(eski.katman).toBe("pasif_kartvizit");
    expect(eski.denemeAktif).toBe(false);
    expect(eski.kotalar.raftaAyirt).toBe(false);
    expect(eski.kotalar.aktifUrun).toBe(10);

    const pasifYanit = await planKullanimGet(planIstegi(bearerBasligi()));
    const pasifGovde = (await pasifYanit.json()) as {
      magazaVar: boolean;
      pasifKartvizit: boolean;
      kotalar: { aktifUrun: number };
      kullanim: { gorunurUrun: number };
    };
    expect(pasifYanit.status).toBe(200);
    expect(pasifGovde.magazaVar).toBe(true);
    expect(pasifGovde.pasifKartvizit).toBe(true);
    expect(pasifGovde.kotalar.aktifUrun).toBe(10);
    expect(pasifGovde.kullanim.gorunurUrun).toBe(7);
  });

  it("pasif kartvizite düşen mağaza 200 alır ve yıllık Büyüyen Mağaza bağlantısını kilitlenmeden üretir", async () => {
    const magaza = magazaSatiri({
      created_at: altmisGunOnce,
      trial_started_at: new Date(simdiMs - 15 * GUN_MS).toISOString(),
      premium_expires_at: null,
      plan_tier: "tanisma",
    });
    mocks.getUser.mockResolvedValue(gecerliKullanici());
    adminKur({ magaza });

    const yanit = await planKullanimGet(planIstegi(bearerBasligi()));

    expect(yanit.status).toBe(200);
    const govde = (await yanit.json()) as { pasifKartvizit: boolean };
    expect(govde.pasifKartvizit).toBe(true);

    const odemeYaniti = await paytrCreateLinkPost(
      paytrIstegi("user-jwt", { slug: SLUG, planCode: "buyuyen_magaza_yillik" }),
    );

    expect(odemeYaniti.status).toBe(200);
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({
        p_store_id: MAGAZA_ID,
        p_amount_kurus: 3290000,
        p_plan_code: "buyuyen_magaza_yillik",
      }),
    );
    const odemeGovdesi = (await odemeYaniti.json()) as { link?: string };
    expect(odemeGovdesi.link).toBe("https://www.paytr.com/link/TEST123");
  });
});

describe("POST /api/paytr/create-link — ek fatura tanışma penceresi", () => {
  it("göç geçiş penceresindeki organik mağazaya ek fatura linki açar, 15. günde ACTIVE_PLAN_REQUIRED ile reddeder", async () => {
    const magaza = magazaSatiri({
      created_at: new Date(Date.now() - 60 * GUN_MS).toISOString(),
      trial_started_at: new Date().toISOString(),
      premium_expires_at: null,
    });
    mocks.getUser.mockResolvedValue(gecerliKullanici());
    adminKur({ magaza });

    const yanit = await paytrCreateLinkPost(
      paytrIstegi("user-jwt", { slug: SLUG, planCode: "ek_fatura_5" }),
    );

    expect(yanit.status).toBe(200);
    const govde = (await yanit.json()) as { link?: string };
    expect(govde.link).toBe("https://www.paytr.com/link/TEST123");
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({
        p_store_id: MAGAZA_ID,
        p_amount_kurus: 59000,
        p_plan_code: "ek_fatura_5",
      }),
    );

    magaza.trial_started_at = new Date(Date.now() - 15 * GUN_MS).toISOString();
    fetchMock.mockClear();
    mocks.adminRpc.mockClear();

    const red = await paytrCreateLinkPost(
      paytrIstegi("user-jwt", { slug: SLUG, planCode: "ek_fatura_5" }),
    );

    expect(red.status).toBe(422);
    const redGovde = (await red.json()) as { kod?: string };
    expect(redGovde.kod).toBe("ACTIVE_PLAN_REQUIRED");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });
});

describe("Açık rıza durumu", () => {
  it("GET /api/owner-plan-usage acikRizaOnayli alanını mağaza kaydından doğru döndürür", async () => {
    mocks.getUser.mockResolvedValue(gecerliKullanici());

    adminKur({ magaza: magazaSatiri({ publication_consent_accepted: true }) });
    const onayliYanit = await planKullanimGet(planIstegi(bearerBasligi()));
    const onayliGovde = (await onayliYanit.json()) as { acikRizaOnayli?: boolean };
    expect(onayliYanit.status).toBe(200);
    expect(onayliGovde.acikRizaOnayli).toBe(true);

    adminKur({ magaza: magazaSatiri({ publication_consent_accepted: false }) });
    const onaysizYanit = await planKullanimGet(planIstegi(bearerBasligi()));
    const onaysizGovde = (await onaysizYanit.json()) as { acikRizaOnayli?: boolean };
    expect(onaysizYanit.status).toBe(200);
    expect(onaysizGovde.acikRizaOnayli).toBe(false);
  });

  it("POST /api/owner-accept-legal publicationConsent false iken açık rızayı zorla true yazmaz", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-test");
    mocks.createClient.mockReturnValue({
      auth: { getUser: mocks.getUser },
      rpc: mocks.rpc,
    });
    const magaza = magazaSatiri({
      edit_token: "b".repeat(64),
      publication_consent_accepted: true,
    });
    mocks.getUser.mockResolvedValue(gecerliKullanici());
    adminKur({ magaza });
    const kabulArgumanlari: Array<Record<string, unknown> | undefined> = [];
    mocks.rpc.mockImplementation(
      async (ad: string, args?: Record<string, unknown>) => {
        if (ad === "create_owner_session") {
          return { data: { code: "tek-kullanimlik-kod" }, error: null };
        }
        if (ad === "consume_owner_session") {
          return {
            data: { store_id: MAGAZA_ID, slug: SLUG, session_token: "c".repeat(64) },
            error: null,
          };
        }
        if (ad === "accept_store_legal_consent") {
          kabulArgumanlari.push(args);
          magaza.publication_consent_accepted =
            args?.p_publication_consent === true;
          return { data: { accepted: true }, error: null };
        }
        return { data: null, error: null };
      },
    );

    const yanit = await ownerAcceptLegalPost(
      new NextRequest("http://localhost:3000/api/owner-accept-legal", {
        method: "POST",
        headers: { "content-type": "application/json", ...bearerBasligi() },
        body: JSON.stringify({
          slug: SLUG,
          privacyAcknowledged: true,
          termsAccepted: true,
          publicationConsent: false,
        }),
      }),
    );

    expect(yanit.status).toBe(200);
    expect(kabulArgumanlari).toEqual([
      { p_session_token: "c".repeat(64), p_publication_consent: false },
    ]);
    expect(magaza.publication_consent_accepted).toBe(false);
  });
});

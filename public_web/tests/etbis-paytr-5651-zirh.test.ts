import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookieGet: vi.fn(),
  adminFrom: vi.fn(),
  adminRpc: vi.fn(),
  adminInsert: vi.fn(),
  rpc: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: mocks.cookieGet,
  }),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: mocks.adminFrom,
    rpc: mocks.adminRpc,
  }),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: mocks.createClient,
}));

vi.mock("@/lib/taslakSlugYenile", () => ({
  taslakSluginiYenileVeGorselEsitle: vi.fn(async () => null),
}));

vi.mock("@/lib/esnafYayinOtomasyonu", () => ({
  triggerEsnafKurumsalYayinOtomasyonu: vi.fn(async () => {}),
}));

import { OWNER_SESSION_COOKIE, signOwnerSession } from "@/lib/ownerSession";
import { POST as paytrCreateLinkPost } from "@/app/api/paytr/create-link/route";
import { POST as ownerAcceptLegalPost } from "@/app/api/owner-accept-legal/route";
import { POST as ownerPublishPost } from "@/app/api/owner-publish/route";
import { TRAFIK_IZ_SAKLAMA_AYI, trafikIzKaydet } from "@/lib/trafikIzKaydet";
import {
  RESMI_KUNYE,
  altbilgiKunyeOzeti,
  etbisKayitliMi,
  etbisRozeti,
  kepAdresi,
  kunyeSatirlari,
  mersisEsbisNo,
  resmiKayitOzeti,
  ticariSicilSatiri,
  yerSaglayiciBildirimi,
} from "@/lib/resmiKunye";
import HakkimizdaPage from "@/app/(site)/hakkimizda/page";
import IletisimPage from "@/app/(site)/iletisim/page";
import IslemRehberiPage from "@/app/(site)/islem-rehberi/page";
import PrivacyPage from "@/app/privacy/page";
import LegalTypePage from "@/app/legal/[type]/page";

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
};

const AKTIF_BELGELER = [
  { document_type: "privacy", version: "privacy-2026-12-11", content_hash: "h-privacy-2026" },
  { document_type: "terms", version: "terms-2026-12-11", content_hash: "h-terms-2026" },
];

interface Gozlem {
  select: string[];
  eq: Array<[string, unknown]>;
  in: Array<[string, unknown]>;
}

function zincir(sonuc: { data?: unknown; error?: unknown }, gozlem?: Gozlem) {
  const z: Record<string, unknown> = {};
  z.select = vi.fn((kolonlar: string) => {
    gozlem?.select.push(kolonlar);
    return z;
  });
  z.eq = vi.fn((kolon: string, deger: unknown) => {
    gozlem?.eq.push([kolon, deger]);
    return z;
  });
  z.in = vi.fn(async (kolon: string, degerler: unknown) => {
    gozlem?.in.push([kolon, degerler]);
    return sonuc;
  });
  z.maybeSingle = vi.fn(async () => sonuc);
  return z;
}

function imzaliCerez(): string {
  return signOwnerSession(MAGAZA_ID, SLUG, OTURUM_TOKENI);
}

function paytrIstegi(): NextRequest {
  return new NextRequest("http://localhost:3000/api/paytr/create-link", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.7",
      "user-agent": "VixrexTest/1.0",
    },
    body: JSON.stringify({ slug: SLUG }),
  });
}

describe("resmiKunye — resmî kayıtlar yalnız ortam değişkeniyle açılır", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VIXREX_KEP_ADRESI", "");
    vi.stubEnv("NEXT_PUBLIC_VIXREX_ETBIS_KAYITLI", "");
    vi.stubEnv("NEXT_PUBLIC_VIXREX_YER_SAGLAYICI_BILDIRIM", "");
    vi.stubEnv("NEXT_PUBLIC_VIXREX_MERSIS_ESBIS_NO", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("varsayılan durumda ETBİS Kayıtlı üretmez; sabit doğrulanmış esnaf sicili künyesi görünür", () => {
    expect(etbisKayitliMi()).toBe(false);
    expect(etbisRozeti()).toBeNull();
    expect(resmiKayitOzeti()).not.toContain("ETBİS");
    expect(altbilgiKunyeOzeti()).not.toContain("ETBİS");
    expect(resmiKayitOzeti()).toContain("D-U-N-S: 751147069");
    expect(altbilgiKunyeOzeti()).toContain("Ümraniye V.D. 0340472476");
    expect(RESMI_KUNYE.vergiDairesiVeNo).toContain("0340472476");
    expect(RESMI_KUNYE.ticaretUnvani).toBe(
      "Furkan Aksakal — Aksakal Ticaret (Gerçek kişi esnaf işletmesi)"
    );
    expect(kepAdresi()).toBeNull();
    expect(yerSaglayiciBildirimi()).toBeNull();
    expect(mersisEsbisNo()).toBeNull();
    expect(ticariSicilSatiri()).toBe(
      "Tescilli işyeri unvanı: XPODIUM YOURS · ESBİS Sicil No: 920510 · Oda Sicil No: 31590 · İstanbul Esnaf ve Sanatkârlar Odaları Birliği (İSTESOB)"
    );
    expect(kunyeSatirlari().some((satir) => satir.etiket === "KEP adresi")).toBe(false);
    expect(
      kunyeSatirlari().find((satir) => satir.etiket === "Mesleki davranış kuralları")?.deger
    ).toContain("5362 sayılı Esnaf ve Sanatkârlar Meslek Kuruluşları Kanunu");
  });

  it.each(["0", "false", "evet", "ETBIS"])(
    "NEXT_PUBLIC_VIXREX_ETBIS_KAYITLI=%s iken ETBİS Kayıtlı yazmaz",
    (deger) => {
      vi.stubEnv("NEXT_PUBLIC_VIXREX_ETBIS_KAYITLI", deger);
      expect(etbisKayitliMi()).toBe(false);
      expect(etbisRozeti()).toBeNull();
    }
  );

  it.each(["1", "true"])(
    "NEXT_PUBLIC_VIXREX_ETBIS_KAYITLI=%s iken ETBİS Kayıtlı üretir",
    (deger) => {
      vi.stubEnv("NEXT_PUBLIC_VIXREX_ETBIS_KAYITLI", deger);
      expect(etbisKayitliMi()).toBe(true);
      expect(etbisRozeti()).toBe("ETBİS Kayıtlı");
      expect(resmiKayitOzeti()).toContain("ETBİS Kayıtlı");
    }
  );

  it("KEP, yer sağlayıcı ve MERSİS/ESBİS değerlerini kırpılmış olarak birleştirir", () => {
    vi.stubEnv("NEXT_PUBLIC_VIXREX_ETBIS_KAYITLI", "1");
    vi.stubEnv("NEXT_PUBLIC_VIXREX_KEP_ADRESI", "  kep@vixrex.com  ");
    vi.stubEnv("NEXT_PUBLIC_VIXREX_YER_SAGLAYICI_BILDIRIM", " 12345 ");
    vi.stubEnv("NEXT_PUBLIC_VIXREX_MERSIS_ESBIS_NO", " 0340472476-001 ");

    expect(kepAdresi()).toBe("kep@vixrex.com");
    expect(kunyeSatirlari().find((satir) => satir.etiket === "KEP adresi")?.deger).toBe(
      "kep@vixrex.com"
    );
    expect(yerSaglayiciBildirimi()).toBe(
      "5651 sayılı Kanun kapsamında Yer Sağlayıcı Bildirimi: 12345"
    );
    expect(mersisEsbisNo()).toBe("0340472476-001");
    expect(ticariSicilSatiri()).toBe("Tescilli işyeri unvanı: XPODIUM YOURS · ESBİS Sicil No: 920510 · Oda Sicil No: 31590 · İstanbul Esnaf ve Sanatkârlar Odaları Birliği (İSTESOB) · Ek Sicil No: 0340472476-001");
    const ozet = resmiKayitOzeti();
    expect(ozet).toContain("ETBİS Kayıtlı");
    expect(ozet).toContain("KEP: kep@vixrex.com");
    expect(ozet).toContain("Yer Sağlayıcı Bildirimi: 12345");
  });

  it("Hakkımızda, İletişim, İşlem Rehberi ve Gizlilik sayfaları varsayılan durumda ETBİS yazmaz, esnaf sicilini yazar, ortam açılınca ETBİS yazar", () => {
    const sayfalar = [
      () => renderToStaticMarkup(createElement(HakkimizdaPage)),
      () => renderToStaticMarkup(createElement(IletisimPage)),
      () => renderToStaticMarkup(createElement(IslemRehberiPage)),
      () => renderToStaticMarkup(createElement(PrivacyPage)),
    ];
    for (const html of sayfalar.map((uret) => uret())) {
      expect(html).toContain("0340472476");
      expect(html).toContain("XPODIUM YOURS");
      expect(html).toContain("920510");
      expect(html).toContain("31590");
      expect(html).toContain("İSTESOB");
      expect(html.toLowerCase()).not.toContain("gerçek kişi ticari işletmesi");
      expect(html).not.toContain("ETBİS");
    }

    const islemRehberiHtml = renderToStaticMarkup(createElement(IslemRehberiPage));
    expect(islemRehberiHtml).toContain(
      "Elektronik Ticaret Aracı Hizmet Sağlayıcı ve Elektronik Ticaret Hizmet Sağlayıcılar Hakkında Yönetmelik"
    );
    expect(islemRehberiHtml).not.toContain(
      "Elektronik Ticarette Hizmet Sağlayıcı ve Aracı Hizmet Sağlayıcılar Hakkında Yönetmelik"
    );

    vi.stubEnv("NEXT_PUBLIC_VIXREX_ETBIS_KAYITLI", "1");
    for (const html of sayfalar.map((uret) => uret())) {
      expect(html).toContain("ETBİS Kayıtlı");
    }
  });

  it("Gizlilik ve İşlem Rehberi 5651 m. 5/3 uyumlu 24 ay saklamayı yazar, eski 12 ay ve kaldırılan randevu ifadelerini taşımaz", () => {
    const privacyHtml = renderToStaticMarkup(createElement(PrivacyPage));
    const islemRehberiHtml = renderToStaticMarkup(createElement(IslemRehberiPage));

    for (const html of [privacyHtml, islemRehberiHtml]) {
      expect(html).toContain("5651");
      expect(html).toContain("24 ay");
      expect(html).toContain("1 yıldan az ve 2 yıldan fazla olmamak üzere");
    }
    expect(privacyHtml).not.toContain(">12 ay<");
    expect(privacyHtml).not.toContain("Randevu Al");
    expect(privacyHtml).not.toContain("randevu takviminde");
  });

  it("LegalTypePage terms künyesinde esnaf sicili ve vergi numarasını korur, kaldırılan randevu dilini taşımaz ve İşlem Rehberi bağlantısıyla gösterir", async () => {
    const varsayilanHtml = renderToStaticMarkup(
      await LegalTypePage({ params: Promise.resolve({ type: "terms" }) })
    );

    expect(varsayilanHtml).toContain("Resmî Künye ve 6563/5651 Yasal Bilgilendirme");
    expect(varsayilanHtml).toContain("Ümraniye Vergi Dairesi · 0340472476");
    expect(varsayilanHtml).toContain("XPODIUM YOURS");
    expect(varsayilanHtml).toContain("920510");
    expect(varsayilanHtml).toContain('href="/islem-rehberi"');
    expect(varsayilanHtml).toContain("Vitrinlerdeki");
    expect(varsayilanHtml).toContain("Rafta Ayırtma");
    expect(varsayilanHtml).not.toContain("2 Saatlik");
    expect(varsayilanHtml).not.toContain("randevu formu");
    expect(varsayilanHtml).toContain("mesafeli satış");
    expect(varsayilanHtml).not.toContain("ETBİS");

    vi.stubEnv("NEXT_PUBLIC_VIXREX_ETBIS_KAYITLI", "1");
    const acikHtml = renderToStaticMarkup(
      await LegalTypePage({ params: Promise.resolve({ type: "terms" }) })
    );
    expect(acikHtml).toContain("ETBİS Kayıtlı");
    expect(acikHtml).toContain("ETBİS kayıtlı");
    vi.stubEnv("NEXT_PUBLIC_VIXREX_KEP_ADRESI", "furkan.aksakal@hs01.kep.tr");
    const kepliHtml = renderToStaticMarkup(
      await LegalTypePage({ params: Promise.resolve({ type: "terms" }) })
    );
    expect(kepliHtml).toContain("KEP: furkan.aksakal@hs01.kep.tr");
  });
});

describe("POST /api/paytr/create-link — ödeme öncesi zorunlu sözleşme onay kilidi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("OWNER_SESSION_SECRET", "k".repeat(32));
    vi.stubEnv("PAYTR_MERCHANT_ID", "");
    vi.stubEnv("PAYTR_MERCHANT_KEY", "");
    vi.stubEnv("PAYTR_MERCHANT_SALT", "");
    mocks.adminInsert.mockResolvedValue({ error: null });
    mocks.adminRpc.mockResolvedValue({ error: null });
    mocks.adminFrom.mockImplementation((tablo: string) => {
      if (tablo === "stores") return zincir({ data: GUNCEL_MAGAZA, error: null });
      if (tablo === "legal_documents") return zincir({ data: AKTIF_BELGELER, error: null });
      if (tablo === "audit_logs") return { insert: mocks.adminInsert };
      throw new Error(`beklenmeyen tablo: ${tablo}`);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("oturum yoksa 401 döner ve veritabanına hiç dokunmaz", async () => {
    mocks.cookieGet.mockReturnValue(undefined);

    const yanit = await paytrCreateLinkPost(paytrIstegi());

    expect(yanit.status).toBe(401);
    expect(mocks.adminFrom).not.toHaveBeenCalled();
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });

  it("mağaza bulunamazsa 400 STORE_NOT_FOUND döner", async () => {
    mocks.cookieGet.mockReturnValue({ value: imzaliCerez() });
    mocks.adminFrom.mockImplementation((tablo: string) => {
      if (tablo === "stores") return zincir({ data: null, error: null });
      throw new Error(`beklenmeyen tablo: ${tablo}`);
    });

    const yanit = await paytrCreateLinkPost(paytrIstegi());
    const govde = (await yanit.json()) as { hata?: string };

    expect(yanit.status).toBe(400);
    expect(govde.hata).toBe("Vitrin bulunamadı.");
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });

  it.each([
    { privacy_notice_acknowledged: false, terms_accepted: true },
    { privacy_notice_acknowledged: true, terms_accepted: false },
    { privacy_notice_acknowledged: null, terms_accepted: null },
  ])(
    "yasal onay eksikse PayTR anahtarı olmasa bile önce 422 LEGAL_ACCEPTANCE_REQUIRED döner: %o",
    async (onayDurumu) => {
      mocks.cookieGet.mockReturnValue({ value: imzaliCerez() });
      mocks.adminFrom.mockImplementation((tablo: string) => {
        if (tablo === "stores") {
          return zincir({ data: { ...GUNCEL_MAGAZA, ...onayDurumu }, error: null });
        }
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      });

      const yanit = await paytrCreateLinkPost(paytrIstegi());
      const govde = (await yanit.json()) as { hata?: string; kod?: string };

      expect(yanit.status).toBe(422);
      expect(govde.kod).toBe("LEGAL_ACCEPTANCE_REQUIRED");
      expect(govde.hata).toBe(
        "Ödeme başlatılmadan önce Aydınlatma Metni ve Kullanım Şartları onaylanmalıdır."
      );
      expect(mocks.adminRpc).not.toHaveBeenCalled();
    }
  );

  it("onay eski sürüme aitse 422 LEGAL_VERSION_STALE döner ve create_premium_order çağrılmaz", async () => {
    mocks.cookieGet.mockReturnValue({ value: imzaliCerez() });
    mocks.adminFrom.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return zincir({
          data: {
            ...GUNCEL_MAGAZA,
            terms_version: "terms-2025-01-01",
            terms_hash: "h-eski",
          },
          error: null,
        });
      }
      if (tablo === "legal_documents") return zincir({ data: AKTIF_BELGELER, error: null });
      throw new Error(`beklenmeyen tablo: ${tablo}`);
    });

    const yanit = await paytrCreateLinkPost(paytrIstegi());
    const govde = (await yanit.json()) as { hata?: string; kod?: string };

    expect(yanit.status).toBe(422);
    expect(govde.kod).toBe("LEGAL_VERSION_STALE");
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });

  it("privacy sürümü eskiyken PayTR anahtarları tanımlı olsa bile 422 döner, sipariş ve link üretilmez", async () => {
    mocks.cookieGet.mockReturnValue({ value: imzaliCerez() });
    vi.stubEnv("PAYTR_MERCHANT_ID", "123456");
    vi.stubEnv("PAYTR_MERCHANT_KEY", "a".repeat(32));
    vi.stubEnv("PAYTR_MERCHANT_SALT", "b".repeat(32));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    mocks.adminFrom.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return zincir({
          data: { ...GUNCEL_MAGAZA, privacy_notice_version: "privacy-2025-01-01" },
          error: null,
        });
      }
      if (tablo === "legal_documents") return zincir({ data: AKTIF_BELGELER, error: null });
      throw new Error(`beklenmeyen tablo: ${tablo}`);
    });

    const yanit = await paytrCreateLinkPost(paytrIstegi());
    const govde = (await yanit.json()) as { kod?: string };

    expect(yanit.status).toBe(422);
    expect(govde.kod).toBe("LEGAL_VERSION_STALE");
    expect(mocks.adminRpc).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    { durum: "hiç aktif belge yok", belgeler: [] as unknown[] },
    { durum: "terms aktif belgesi yok", belgeler: [AKTIF_BELGELER[0]] },
    { durum: "privacy aktif belgesi yok", belgeler: [AKTIF_BELGELER[1]] },
  ])(
    "aktif yasal belge kümesi eksikse ($durum) 503 ile kapalı kalır ve sipariş açılmaz",
    async ({ belgeler }) => {
      mocks.cookieGet.mockReturnValue({ value: imzaliCerez() });
      mocks.adminFrom.mockImplementation((tablo: string) => {
        if (tablo === "stores") return zincir({ data: GUNCEL_MAGAZA, error: null });
        if (tablo === "legal_documents") return zincir({ data: belgeler, error: null });
        throw new Error(`beklenmeyen tablo: ${tablo}`);
      });

      const yanit = await paytrCreateLinkPost(paytrIstegi());

      expect(yanit.status).toBe(503);
      expect(mocks.adminRpc).not.toHaveBeenCalled();
    }
  );

  it("yasal onay güncelken PayTR anahtarı yoksa 503 döner ve ödeme linki üretilmez", async () => {
    mocks.cookieGet.mockReturnValue({ value: imzaliCerez() });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const yanit = await paytrCreateLinkPost(paytrIstegi());

    expect(yanit.status).toBe(503);
    expect(mocks.adminRpc).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("geçerli onayda ödeme linki üretir ve 5651 trafik izini audit_logs'a yazar", async () => {
    mocks.cookieGet.mockReturnValue({ value: imzaliCerez() });
    const gozlem: Gozlem = { select: [], eq: [], in: [] };
    mocks.adminFrom.mockImplementation((tablo: string) => {
      if (tablo === "stores") return zincir({ data: GUNCEL_MAGAZA, error: null }, gozlem);
      if (tablo === "legal_documents") return zincir({ data: AKTIF_BELGELER, error: null }, gozlem);
      if (tablo === "audit_logs") return { insert: mocks.adminInsert };
      throw new Error(`beklenmeyen tablo: ${tablo}`);
    });
    vi.stubEnv("PAYTR_MERCHANT_ID", "123456");
    vi.stubEnv("PAYTR_MERCHANT_KEY", "a".repeat(32));
    vi.stubEnv("PAYTR_MERCHANT_SALT", "b".repeat(32));
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "s".repeat(32));
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ status: "success", link: "https://www.paytr.com/link/TEST123" }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
    );
    vi.stubGlobal("fetch", fetchMock);

    const yanit = await paytrCreateLinkPost(paytrIstegi());
    const govde = (await yanit.json()) as { tamam?: boolean; link?: string };

    expect(yanit.status).toBe(200);
    expect(govde.tamam).toBe(true);
    expect(govde.link).toBe("https://www.paytr.com/link/TEST123");
    expect(mocks.adminRpc).toHaveBeenCalledTimes(1);
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "create_premium_order",
      expect.objectContaining({ p_store_id: MAGAZA_ID, p_currency: "TRY" })
    );

    expect(mocks.adminInsert).toHaveBeenCalledTimes(1);
    const iz = mocks.adminInsert.mock.calls[0]?.[0] as {
      action: string;
      target_type: string;
      target_id: string;
      metadata: Record<string, unknown>;
    };
    expect(iz.action).toBe("paytr.order.created");
    expect(iz.target_type).toBe("store");
    expect(iz.target_id).toBe(MAGAZA_ID);
    expect(iz.metadata.slug).toBe(SLUG);
    expect(iz.metadata.amountKurus).toBeGreaterThan(0);
    expect(iz.metadata.termsVersion).toBe("terms-2026-12-11");
    expect(iz.metadata.privacyNoticeVersion).toBe("privacy-2026-12-11");
    expect(iz.metadata.retention_months).toBe(24);
    expect(iz.metadata.ip).toBe("203.0.113.7");
    expect(iz.metadata.user_agent).toBe("VixrexTest/1.0");
    expect(JSON.stringify(iz.metadata)).not.toContain(OTURUM_TOKENI);
    expect(Object.keys(iz.metadata).some((anahtar) => /token|secret/i.test(anahtar))).toBe(false);

    expect(gozlem.eq).toContainEqual(["id", MAGAZA_ID]);
    expect(gozlem.in).toContainEqual(["document_type", ["privacy", "terms"]]);
    const magazaKolonlari = gozlem.select.find((kolonlar) =>
      kolonlar.includes("privacy_notice_hash")
    );
    expect(magazaKolonlari).toContain("privacy_notice_acknowledged");
    expect(magazaKolonlari).toContain("terms_accepted");
    expect(magazaKolonlari).toContain("terms_hash");
  });
});

describe("trafikIzKaydet — 5651 m. 5/3 trafik iz kaydı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "s".repeat(32));
    mocks.adminInsert.mockResolvedValue({ error: null });
    mocks.adminFrom.mockImplementation((tablo: string) => {
      if (tablo === "audit_logs") return { insert: mocks.adminInsert };
      throw new Error(`beklenmeyen tablo: ${tablo}`);
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("IP, 512 karaktere kırpılmış User-Agent ve 24 ay saklama bilgisini yazar; gizli alanları ayıklar", async () => {
    const istek = new Request("https://vixrex.com/api/owner-publish", {
      headers: {
        "x-forwarded-for": "203.0.113.7",
        "user-agent": "U".repeat(600),
      },
    });

    await trafikIzKaydet(istek, {
      action: "store.publish.traffic_log",
      storeId: MAGAZA_ID,
      ek: {
        slug: SLUG,
        canliSurum: 3,
        sessionToken: "g".repeat(20),
        authorization: "b".repeat(12),
        kimlik: {
          apiKey: "a".repeat(20),
          jwt: "j".repeat(20),
          session: "s".repeat(20),
          private_key: "p".repeat(20),
          bearer: "e".repeat(20),
          gorunen: "korunur",
        },
        derin: { seviye1: { seviye2: { seviye3: { token: "c".repeat(20) } } } },
      },
    });

    const kayit = mocks.adminInsert.mock.calls[0]?.[0] as {
      action: string;
      target_type: string;
      target_id: string;
      metadata: Record<string, unknown>;
    };
    expect(kayit.action).toBe("store.publish.traffic_log");
    expect(kayit.target_type).toBe("store");
    expect(kayit.target_id).toBe(MAGAZA_ID);
    expect(kayit.metadata.ip).toBe("203.0.113.7");
    expect(kayit.metadata.destination_port).toBe(443);
    expect(kayit.metadata).toHaveProperty("source_port");
    expect(String(kayit.metadata.user_agent)).toHaveLength(512);
    expect(kayit.metadata.retention_months).toBe(TRAFIK_IZ_SAKLAMA_AYI);
    expect(kayit.metadata.retention_months).toBe(24);
    expect(Number.isNaN(Date.parse(String(kayit.metadata.recorded_at)))).toBe(false);
    expect(kayit.metadata.slug).toBe(SLUG);
    expect(kayit.metadata.canliSurum).toBe(3);
    expect(kayit.metadata).not.toHaveProperty("sessionToken");
    expect(kayit.metadata).not.toHaveProperty("authorization");
    expect(JSON.stringify(kayit.metadata)).not.toContain("g".repeat(20));

    const kimlik = kayit.metadata.kimlik as Record<string, unknown>;
    expect(kimlik.gorunen).toBe("korunur");
    for (const anahtar of ["apiKey", "jwt", "session", "private_key", "bearer"]) {
      expect(kimlik).not.toHaveProperty(anahtar);
    }
    const metin = JSON.stringify(kayit.metadata);
    for (const sir of ["a".repeat(20), "j".repeat(20), "s".repeat(20), "p".repeat(20), "e".repeat(20), "c".repeat(20)]) {
      expect(metin).not.toContain(sir);
    }
  });

  it("insert hata döndürse de ana akışı çökertmez ve hatayı sessizce yutmaz", async () => {
    const hataSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.adminInsert.mockRejectedValueOnce(new Error("veritabanı kapalı"));

    await expect(
      trafikIzKaydet(
        new Request("https://vixrex.com/api/test", { headers: { "x-forwarded-for": "198.51.100.4" } }),
        { action: "legal.consent.accepted", storeId: MAGAZA_ID, ek: { slug: SLUG } }
      )
    ).resolves.toBeUndefined();

    expect(hataSpy).toHaveBeenCalled();
    hataSpy.mockRestore();
  });

  it("insert {error} döndürdüğünde de çökmez ve hatayı konsola yazar", async () => {
    const hataSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.adminInsert.mockResolvedValueOnce({ error: { message: "rls reddetti" } });

    await expect(
      trafikIzKaydet(new Request("https://vixrex.com/api/test"), {
        action: "legal.consent.accepted",
        storeId: MAGAZA_ID,
      })
    ).resolves.toBeUndefined();

    expect(hataSpy).toHaveBeenCalledWith(
      "[trafikIzKaydet] audit_logs insert failed:",
      "rls reddetti"
    );
    hataSpy.mockRestore();
  });

  it("Supabase admin ortam değişkenleri yoksa sessizce no-op çıkar", async () => {
    vi.unstubAllEnvs();

    await trafikIzKaydet(
      new Request("https://vixrex.com/api/test"),
      { action: "legal.consent.accepted", storeId: MAGAZA_ID }
    );

    expect(mocks.adminFrom).not.toHaveBeenCalled();
    expect(mocks.adminInsert).not.toHaveBeenCalled();
  });
});

describe("POST /api/owner-accept-legal — yasal onay iz kaydı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("OWNER_SESSION_SECRET", "k".repeat(32));
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "s".repeat(32));
    mocks.rpc.mockResolvedValue({ data: { accepted: true }, error: null });
    mocks.createClient.mockReturnValue({ rpc: mocks.rpc });
    mocks.adminInsert.mockResolvedValue({ error: null });
    mocks.adminFrom.mockImplementation((tablo: string) => {
      if (tablo === "audit_logs") return { insert: mocks.adminInsert };
      throw new Error(`beklenmeyen tablo: ${tablo}`);
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("başarılı onaydan sonra slug ve açık rıza durumunu oturum tokenı olmadan kaydeder", async () => {
    mocks.cookieGet.mockImplementation((ad: string) =>
      ad === OWNER_SESSION_COOKIE ? { value: imzaliCerez() } : undefined
    );

    const yanit = await ownerAcceptLegalPost(
      new NextRequest("http://localhost:3000/api/owner-accept-legal", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.9",
          "user-agent": "VixrexTest/2.0",
        },
        body: JSON.stringify({
          slug: SLUG,
          privacyAcknowledged: true,
          termsAccepted: true,
          publicationConsent: false,
        }),
      })
    );

    expect(yanit.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("accept_store_legal_consent", {
      p_session_token: OTURUM_TOKENI,
      p_publication_consent: false,
    });
    expect(mocks.adminInsert).toHaveBeenCalledTimes(1);
    const iz = mocks.adminInsert.mock.calls[0]?.[0] as {
      action: string;
      target_id: string;
      metadata: Record<string, unknown>;
    };
    expect(iz.action).toBe("legal.consent.accepted");
    expect(iz.target_id).toBe(MAGAZA_ID);
    expect(iz.metadata.slug).toBe(SLUG);
    expect(iz.metadata.acikRiza).toBe(false);
    expect(iz.metadata.ip).toBe("203.0.113.9");
    expect(JSON.stringify(iz.metadata)).not.toContain(OTURUM_TOKENI);
  });
});

describe("POST /api/owner-publish — yayın trafik izi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("OWNER_SESSION_SECRET", "k".repeat(32));
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "s".repeat(32));
    mocks.rpc.mockResolvedValue({ data: { live_version: 7 }, error: null });
    mocks.createClient.mockReturnValue({ rpc: mocks.rpc });
    mocks.adminInsert.mockResolvedValue({ error: null });
    mocks.adminFrom.mockImplementation((tablo: string) => {
      if (tablo === "audit_logs") return { insert: mocks.adminInsert };
      throw new Error(`beklenmeyen tablo: ${tablo}`);
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("başarılı yayından sonra canlı sürümü ve nihai slug'ı audit_logs'a yazar", async () => {
    mocks.cookieGet.mockImplementation((ad: string) =>
      ad === OWNER_SESSION_COOKIE ? { value: imzaliCerez() } : undefined
    );

    const yanit = await ownerPublishPost(
      new NextRequest("http://localhost:3000/api/owner-publish", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.11",
          "user-agent": "VixrexTest/3.0",
        },
        body: JSON.stringify({ slug: SLUG }),
      })
    );

    expect(yanit.status).toBe(200);
    const govde = (await yanit.json()) as {
      tamam?: boolean;
      slug?: string;
      canliSurum?: number | null;
    };
    expect(govde.tamam).toBe(true);
    expect(govde.slug).toBe(SLUG);
    expect(govde.canliSurum).toBe(7);
    expect(mocks.adminInsert).toHaveBeenCalledTimes(1);
    const iz = mocks.adminInsert.mock.calls[0]?.[0] as {
      action: string;
      target_id: string;
      metadata: Record<string, unknown>;
    };
    expect(iz.action).toBe("store.publish.traffic_log");
    expect(iz.target_id).toBe(MAGAZA_ID);
    expect(iz.metadata.slug).toBe(SLUG);
    expect(iz.metadata.canliSurum).toBe(7);
    expect(iz.metadata.retention_months).toBe(24);
    expect(JSON.stringify(iz.metadata)).not.toContain(OTURUM_TOKENI);
  });
});

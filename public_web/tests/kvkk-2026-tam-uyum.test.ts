import { AYLIK_PREMIUM_FIYAT } from "@/lib/fiyatlandirma";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookiesGet: vi.fn(),
  createClient: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: mocks.cookiesGet,
  }),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: mocks.createClient,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
    }),
  }),
}));

import { oneSignalBaslatilabilirMi } from "@/components/notifications/OneSignalWebInit";
import {
  COOKIE_PREFERENCES_OPEN_EVENT,
  openCookiePreferences,
  subscribeToCookiePreferencesOpen,
  type CookieConsent,
} from "@/lib/cookieConsent";
import { OWNER_SESSION_COOKIE, signOwnerSession } from "@/lib/ownerSession";
import CerezPolitikasiPage from "@/app/cerez-politikasi/page";
import KvkkBasvuruFormuPage from "@/app/(site)/kvkk-basvuru-formu/page";
import HakkimizdaPage from "@/app/(site)/hakkimizda/page";
import IletisimPage from "@/app/(site)/iletisim/page";
import IslemRehberiPage from "@/app/(site)/islem-rehberi/page";
import PrivacyPage from "@/app/privacy/page";
import { SiteFooter } from "@/components/site/SiteFooter";
import { POST as ownerAcceptLegalPost } from "@/app/api/owner-accept-legal/route";
import { POST as createStorePost } from "@/app/api/create-store/route";

function zincir(sonuc: { data?: unknown; error?: unknown }) {
  const z: Record<string, unknown> = {};
  z.select = vi.fn(() => z);
  z.eq = vi.fn(() => z);
  z.in = vi.fn(() => z);
  z.limit = vi.fn(() => z);
  z.maybeSingle = vi.fn(async () => sonuc);
  z.then = (coz: (s: unknown) => unknown) => Promise.resolve(sonuc).then(coz);
  return z;
}

const AKTIF_BELGELER = [
  { document_type: "privacy", version: "privacy-2026-12-11", content_hash: "h-privacy-2026" },
  { document_type: "terms", version: "terms-2026-12-11", content_hash: "h-terms-2026" },
  { document_type: "consent", version: "consent-2026-12-11", content_hash: "h-consent-2026" },
];

describe("2026 KVKK ve ETK tam uyum davranis testleri", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-test-key");
    vi.stubEnv("OWNER_SESSION_SECRET", "k".repeat(32));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("OneSignal yalnizca pazarlama izni verildiginde acilir; tek basina analitik izninde acilmaz", () => {
    const yalnizAnalitik: CookieConsent = {
      necessary: true,
      analytics: true,
      marketing: false,
      updatedAt: "2026-12-11T00:00:00.000Z",
    };
    const pazarlamaAcik: CookieConsent = {
      necessary: true,
      analytics: false,
      marketing: true,
      updatedAt: "2026-12-11T00:00:00.000Z",
    };

    expect(oneSignalBaslatilabilirMi("app-123", null)).toBe(false);
    expect(oneSignalBaslatilabilirMi("app-123", yalnizAnalitik)).toBe(false);
    expect(oneSignalBaslatilabilirMi("app-123", pazarlamaAcik)).toBe(true);
    expect(oneSignalBaslatilabilirMi("", pazarlamaAcik)).toBe(false);
  });

  it("openCookiePreferences olayi dinleyicileri tetikler", () => {
    const dinleyiciler = new Map<string, Set<() => void>>();
    vi.stubGlobal("CustomEvent", class {
      constructor(public type: string) {}
    });
    vi.stubGlobal("window", {
      addEventListener: (tip: string, fn: () => void) => {
        if (!dinleyiciler.has(tip)) dinleyiciler.set(tip, new Set());
        dinleyiciler.get(tip)?.add(fn);
      },
      removeEventListener: (tip: string, fn: () => void) => {
        dinleyiciler.get(tip)?.delete(fn);
      },
      dispatchEvent: (olay: { type: string }) => {
        for (const fn of dinleyiciler.get(olay.type) ?? []) fn();
        return true;
      },
    });

    const cagrildi = vi.fn();
    const aboneligiKapat = subscribeToCookiePreferencesOpen(cagrildi);
    openCookiePreferences();
    expect(cagrildi).toHaveBeenCalledTimes(1);
    expect(dinleyiciler.has(COOKIE_PREFERENCES_OPEN_EVENT)).toBe(true);

    aboneligiKapat();
    openCookiePreferences();
    expect(cagrildi).toHaveBeenCalledTimes(1);
  });

  it("CerezPolitikasiPage tum cerezlerin adini, amacini, suresini ve tercih dugmesini render eder", () => {
    const html = renderToStaticMarkup(createElement(CerezPolitikasiPage));

    expect(html).toContain("Çerez ve Yerel Depolama Politikası");
    expect(html).toContain("vixrex_owner_session");
    expect(html).toContain("vixrex_guest_device");
    expect(html).toContain("vixrex_cookie_consent");
    expect(html).toContain("_ga, _ga_*, _gid, _gat");
    expect(html).toContain("OneSignalSDK*");
    expect(html).toContain("14 gün");
    expect(html).toContain("34762");
    expect(html).toContain("Çerez Tercihlerimi Düzenle");
    expect(html.toLowerCase()).not.toContain("randevu");
  });

  it("KvkkBasvuruFormuPage, HakkimizdaPage, IletisimPage, PrivacyPage ve SiteFooter kunye ve basvuru yollarini tutarli gosterir", () => {
    const basvuruHtml = renderToStaticMarkup(createElement(KvkkBasvuruFormuPage));
    const hakkimizdaHtml = renderToStaticMarkup(createElement(HakkimizdaPage));
    const iletisimHtml = renderToStaticMarkup(createElement(IletisimPage));
    const privacyHtml = renderToStaticMarkup(createElement(PrivacyPage));
    const footerHtml = renderToStaticMarkup(createElement(SiteFooter));

    for (const html of [basvuruHtml, hakkimizdaHtml, iletisimHtml, privacyHtml]) {
      expect(html).toContain("34762");
      expect(html).toContain("destek@vixrex.com");
    }

    expect(basvuruHtml).toContain("KVKK İlgili Kişi Başvuru Formu");
    expect(basvuruHtml).toContain("30 (otuz) gün");
    expect(basvuruHtml.toLowerCase()).not.toContain("randevu");
    const islemRehberiHtml = renderToStaticMarkup(createElement(IslemRehberiPage));
    expect(hakkimizdaHtml).toContain("751147069");
    expect(hakkimizdaHtml).not.toContain("479114");
    expect(hakkimizdaHtml).toContain("SaaS");
    expect(iletisimHtml).toContain("751147069");
    expect(iletisimHtml).not.toContain("479114");
    expect(iletisimHtml).toContain("SaaS");
    expect(privacyHtml).toContain("751147069");
    expect(privacyHtml).not.toContain("479114");
    expect(privacyHtml).not.toContain("favori vitrinler");
    expect(privacyHtml.toLowerCase()).not.toContain("randevu");
    expect(privacyHtml).toContain("Vixrex kullanıcı parolası saklamaz");
    expect(privacyHtml).toContain('href="/kvkk-basvuru-formu"');
    expect(privacyHtml).toContain('href="/cerez-politikasi"');
    expect(islemRehberiHtml).toContain("İşlem Rehberi ve Ön Bilgilendirme");
    expect(islemRehberiHtml).toContain(AYLIK_PREMIUM_FIYAT);
    expect(islemRehberiHtml).toContain("KDV dâhil");
    expect(islemRehberiHtml).toContain("Rafta Ayırtma Sepeti");
    expect(islemRehberiHtml).not.toContain("Adıma Ayırtma Sepeti (2 Saat)");
    expect(islemRehberiHtml).toContain(
      "Elektronik Ticaret Aracı Hizmet Sağlayıcı ve Elektronik Ticaret Hizmet Sağlayıcılar Hakkında Yönetmelik"
    );

    expect(footerHtml).toContain('href="/islem-rehberi"');
    expect(footerHtml).toContain('href="/cerez-politikasi"');
    expect(footerHtml).toContain('href="/kvkk-basvuru-formu"');
    expect(footerHtml).toContain("Çerez Tercihleri");
    expect((footerHtml.match(/href="\/privacy"/g) ?? []).length).toBe(1);
    expect((footerHtml.match(/href="\/legal\/terms"/g) ?? []).length).toBe(1);
  });

  it("POST /api/owner-accept-legal istege bagli acik riza (publicationConsent: false) verilmeden de 200 OK doner", async () => {
    const slug = "moda-züccaciye";
    const sessionToken = "a".repeat(64);
    const imzali = signOwnerSession("store-uuid-1", slug, sessionToken);
    mocks.cookiesGet.mockImplementation((ad: string) =>
      ad === OWNER_SESSION_COOKIE ? { value: imzali } : undefined,
    );
    mocks.rpc.mockResolvedValue({ data: { accepted: true }, error: null });
    mocks.createClient.mockReturnValue({ rpc: mocks.rpc });

    const yanit = await ownerAcceptLegalPost(
      new NextRequest("http://localhost/api/owner-accept-legal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slug,
          privacyAcknowledged: true,
          termsAccepted: true,
          publicationConsent: false,
        }),
      }),
    );

    expect(yanit.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("accept_store_legal_consent", {
      p_session_token: sessionToken,
      p_publication_consent: false,
    });
  });

  it("POST /api/create-store istege bagli acik riza olmadan (publication_consent_accepted: false) vitrini yayinlar", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-kvkk-1", is_anonymous: false } },
      error: null,
    });
    mocks.rpc.mockImplementation(async (ad: string) => {
      if (ad === "claim_store_for_user") return { data: { ok: true }, error: null };
      if (ad === "create_owner_session") return { data: { code: "ocode-kvkk" }, error: null };
      return { data: null, error: null };
    });
    mocks.createClient.mockReturnValue({
      auth: { getUser: mocks.getUser },
      from: vi.fn((tablo: string) =>
        tablo === "legal_documents"
          ? zincir({ data: AKTIF_BELGELER, error: null })
          : zincir({ data: null, error: null }),
      ),
      rpc: mocks.rpc,
    });

    const yanit = await createStorePost(
      new NextRequest("http://localhost/api/create-store", {
        method: "POST",
        headers: {
          authorization: "Bearer user-jwt",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          name: "Ümraniye Züccaciye",
          kategori: "Dekorasyon",
          whatsapp: "05421802573",
          address: "Esenevler Mah. Lokman Hekim Cad. No:18",
          province_name: "İstanbul",
          district_name: "Ümraniye",
          privacy_notice_acknowledged: true,
          terms_accepted: true,
          publication_consent_accepted: false,
        }),
      }),
    );

    expect(yanit.status).toBe(200);
    const updateCagrisi = mocks.rpc.mock.calls.find((c) => c[0] === "update_store_with_token");
    expect(updateCagrisi).toBeDefined();
    expect(updateCagrisi?.[1].p_store).toMatchObject({
      privacy_notice_acknowledged: true,
      privacy_notice_version: "privacy-2026-12-11",
      terms_accepted: true,
      terms_version: "terms-2026-12-11",
      publication_consent_accepted: false,
      publication_consent_version: null,
      publication_consent_hash: null,
    });
  });
});

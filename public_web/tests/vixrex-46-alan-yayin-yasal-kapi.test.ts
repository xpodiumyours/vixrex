import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  hookStub: false,
  routerRefresh: vi.fn(),
  routerReplace: vi.fn(),
  cookieGet: vi.fn(),
  verifyOwner: vi.fn(),
  renewGuest: vi.fn(async () => null),
  renewBearer: vi.fn(async () => null),
  anonRpc: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      if (!mocks.hookStub) return actual.useState(initial);
      const val = typeof initial === "function" ? (initial as () => unknown)() : initial;
      return [val, vi.fn()];
    },
    useCallback<T extends (...args: never[]) => unknown>(fn: T) {
      if (!mocks.hookStub) return actual.useCallback(fn, []);
      return fn;
    },
    useRef<T>(initial: T) {
      if (!mocks.hookStub) return actual.useRef(initial);
      return { current: initial };
    },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: mocks.routerRefresh,
    replace: mocks.routerReplace,
  }),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: mocks.cookieGet })),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    rpc: mocks.anonRpc,
  }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: vi.fn(async () => ({ data: null, error: null })),
  },
}));

vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  signGuestDeviceBinding: vi.fn(() => "guest-bind-1"),
  signOwnerSession: vi.fn(() => "owner-cookie-1"),
  verifyOwnerSession: mocks.verifyOwner,
}));

vi.mock("@/lib/guestDeviceSession", () => ({
  renewOwnerSessionFromBearer: mocks.renewBearer,
  renewOwnerSessionFromGuestDevice: mocks.renewGuest,
  setGuestDeviceCookie: vi.fn(),
  setOwnerSessionCookie: vi.fn(),
}));

vi.mock("@/lib/taslakSlugYenile", () => ({
  taslakSluginiYenileVeGorselEsitle: vi.fn(async () => null),
}));

vi.mock("@/lib/esnafYayinOtomasyonu", () => ({
  triggerEsnafKurumsalYayinOtomasyonu: vi.fn(async () => {}),
}));

vi.mock("@/lib/trafikIzKaydet", () => ({
  trafikIzKaydet: vi.fn(async () => {}),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: vi.fn(() => ({})),
}));

import { cozVixrexAsistanMesaji } from "../src/lib/vixrexAsistanPriz";
import { vixrexYasalVeyaYayinEngeliMi } from "../src/lib/vixrexAsistanKalkan";
import { useOwnerActions } from "../src/app/v/[slug]/hooks/useOwnerActions";
import { PublishBar } from "../src/app/v/[slug]/components/PublishBar";
import { POST as ownerPublishPost } from "../src/app/api/owner-publish/route";
import { POST as ownerAcceptLegalPost } from "../src/app/api/owner-accept-legal/route";

describe("Vixrex Assistant yayın/yasal güvenlik kapısı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hookStub = false;
    mocks.cookieGet.mockReturnValue({ value: "signed-owner-cookie" });
    mocks.verifyOwner.mockReturnValue({
      storeId: "store-1",
      slug: "ornek-butik",
      sessionToken: "sess-1",
    });
    mocks.anonRpc.mockResolvedValue({ data: { published: true }, error: null });
  });

  afterEach(() => {
    mocks.hookStub = false;
    vi.unstubAllGlobals();
  });

  it("serbest doğal dil yasal onay veya yayın işlemini doğrudan çalıştırmaz", async () => {
    for (const metin of [
      "Vitrini yayınla",
      "Şartları kabul ediyorum",
      "Onayla ve yayınla",
    ]) {
      expect(vixrexYasalVeyaYayinEngeliMi(metin), metin).toBe(true);
      const sonuc = await cozVixrexAsistanMesaji({ metin, apiKey: "" });
      expect(sonuc.outcome, metin).toBe("blockedLegal");
      expect(sonuc.tumu, metin).toBeUndefined();
    }
  });

  it("serbest-metin gonder yolu yalnız taslak yazma kapısına gider ve yayın/onay uçlarını çağırmaz", async () => {
    mocks.hookStub = true;
    const fetchCalls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      fetchCalls.push(url);
      if (url === "/api/owner-assistant-nlu") {
        return new Response(
          JSON.stringify({
            tamam: true,
            sonuc: {
              outcome: "handled",
              message: "Kaydettim: İşletme Adı → Ada Kafe",
              tumu: [{ anahtar: "isletmeAdi", kolon: "name", deger: "Ada Kafe" }],
            },
          }),
          { status: 200 },
        );
      }
      if (url === "/api/owner-draft-batch") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { commandId?: string };
        return new Response(
          JSON.stringify({
            commandId: body.commandId,
            degisiklikler: [
              {
                anahtar: "isletmeAdi",
                kolon: "name",
                etiket: "İşletme Adı",
                deger: "Ada Kafe",
              },
            ],
          }),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected endpoint: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const mesajlar: string[] = [];
    const actions = useOwnerActions({
      slug: "ornek-butik",
      isPublished: true,
      seciliAlan: null,
      giris: "İşletme adım Ada Kafe",
      yerelTaslak: { province_name: "İstanbul" },
      mesajEkle: (_kimden, metin) => {
        mesajlar.push(metin);
      },
      setAlan: vi.fn(),
      setGiris: vi.fn(),
      alanaGecVeyaBitir: vi.fn(),
      alanAtlandi: vi.fn(),
    });

    await actions.gonder();

    expect(fetchCalls).toEqual(["/api/owner-assistant-nlu", "/api/owner-draft-batch"]);
    expect(fetchCalls).not.toContain("/api/owner-publish");
    expect(fetchCalls).not.toContain("/api/owner-accept-legal");
    expect(mesajlar.some((m) => m.includes("Kaydettim: İşletme Adı → Ada Kafe"))).toBe(true);
  });

  it("aydınlatma, sözleşme ve açık rıza üç ayrı checkbox ile sunulur ve yayın düğmesi yasal onay yokken kapalıdır", () => {
    const kartAcikHtml = renderToStaticMarkup(
      createElement(PublishBar, {
        yayinlaniyor: false,
        silmeOnayi: false,
        yayinla: async () => {},
        silmeOnayla: () => {},
        sil: async () => {},
        setSilmeOnayi: () => {},
        temelTamam: true,
        eksikTemelSayisi: 0,
        kiralikVitrinMi: false,
        premiumAktifMi: true,
        yasalOnayli: false,
        onayVeriliyor: false,
        onayVer: async () => true,
        disOnayAcik: true,
      }),
    );

    expect(kartAcikHtml).toContain("Aydınlatma metnini okudum");
    expect(kartAcikHtml).toContain("Kullanım şartlarını kabul ediyorum");
    expect(kartAcikHtml).toContain("Açık rıza veriyorum");
    expect(kartAcikHtml).toContain("Aydınlatma Metni");
    expect(kartAcikHtml).toContain("Kullanım Şartları");
    expect(kartAcikHtml).toContain("Açık Rıza Beyanı");
    expect(kartAcikHtml).toContain('aria-label="Yayınla — önce yasal onay gerekiyor"');
    expect(kartAcikHtml).toMatch(/<button[^>]*disabled=""[^>]*>Onayla ve Yayınla<\/button>/);

    const eksikOnayliHtml = renderToStaticMarkup(
      createElement(PublishBar, {
        yayinlaniyor: false,
        silmeOnayi: false,
        yayinla: async () => {},
        silmeOnayla: () => {},
        sil: async () => {},
        setSilmeOnayi: () => {},
        temelTamam: false,
        eksikTemelSayisi: 2,
        kiralikVitrinMi: false,
        premiumAktifMi: true,
        yasalOnayli: true,
        onayVeriliyor: false,
        onayVer: async () => true,
      }),
    );
    expect(eksikOnayliHtml).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Yayınla — 2 zorunlu alan eksik"/);
  });

  it("sunucu yalnız publish_working_draft RPC'sine delege eder ve yasal onay eksikliğini 422 ile reddeder", async () => {
    mocks.anonRpc.mockResolvedValueOnce({
      data: null,
      error: { message: "PRIVACY_NOTICE_REQUIRED" },
    });

    const missingLegalRes = await ownerPublishPost(
      new NextRequest("http://localhost/api/owner-publish", {
        method: "POST",
        body: JSON.stringify({ slug: "ornek-butik" }),
      }),
    );
    expect(missingLegalRes.status).toBe(422);
    expect(mocks.anonRpc).toHaveBeenCalledWith("publish_working_draft", {
      p_session_token: "sess-1",
    });

    mocks.verifyOwner.mockReturnValueOnce(null);
    const unauthRes = await ownerPublishPost(
      new NextRequest("http://localhost/api/owner-publish", {
        method: "POST",
        body: JSON.stringify({ slug: "ornek-butik" }),
      }),
    );
    expect(unauthRes.status).toBe(401);
  });

  it("yayın kapısı tüm zorunlu onay ve sürüm uyuşmazlığı hatalarını 422 ile reddeder", async () => {
    for (const kod of [
      "PRIVACY_NOTICE_REQUIRED",
      "TERMS_ACCEPTANCE_REQUIRED",
      "PUBLICATION_CONSENT_REQUIRED",
      "PRIVACY_NOTICE_VERSION_INVALID",
      "TERMS_VERSION_INVALID",
      "PUBLICATION_CONSENT_VERSION_INVALID",
    ]) {
      mocks.anonRpc.mockResolvedValueOnce({
        data: null,
        error: { message: kod },
      });
      const res = await ownerPublishPost(
        new NextRequest("http://localhost/api/owner-publish", {
          method: "POST",
          body: JSON.stringify({ slug: "ornek-butik" }),
        }),
      );
      expect(res.status, kod).toBe(422);
    }
  });

  it("yasal onay ucu aydınlatma ve şartlar işaretlenmeden 422 döner, geçerli onayda accept_store_legal_consent çağırır", async () => {
    const eksikRes = await ownerAcceptLegalPost(
      new NextRequest("http://localhost/api/owner-accept-legal", {
        method: "POST",
        body: JSON.stringify({
          slug: "ornek-butik",
          privacyAcknowledged: true,
          termsAccepted: false,
          publicationConsent: true,
        }),
      }),
    );
    expect(eksikRes.status).toBe(422);
    expect(mocks.anonRpc).not.toHaveBeenCalled();

    mocks.anonRpc.mockResolvedValueOnce({
      data: { accepted: true },
      error: null,
    });
    const okRes = await ownerAcceptLegalPost(
      new NextRequest("http://localhost/api/owner-accept-legal", {
        method: "POST",
        body: JSON.stringify({
          slug: "ornek-butik",
          privacyAcknowledged: true,
          termsAccepted: true,
          publicationConsent: false,
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    await expect(okRes.json()).resolves.toMatchObject({
      tamam: true,
      slug: "ornek-butik",
      kabulEdildi: true,
    });
    expect(mocks.anonRpc).toHaveBeenCalledWith("accept_store_legal_consent", {
      p_session_token: "sess-1",
      p_publication_consent: false,
    });
  });
});

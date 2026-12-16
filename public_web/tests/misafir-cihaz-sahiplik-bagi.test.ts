import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GUEST_DEVICE_COOKIE,
  GUEST_DEVICE_MAX_AGE_SECONDS,
  OWNER_SESSION_COOKIE,
  signGuestDeviceBinding,
  signOwnerSession,
  verifyGuestDeviceBinding,
} from "@/lib/ownerSession";

const rpcMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: rpcMock } }));

import { renewOwnerSessionFromGuestDevice } from "@/lib/guestDeviceSession";
import { DELETE as ownerSessionDelete } from "@/app/api/owner-session/route";

describe("misafir cihaz sahiplik bağı (14 günlük HttpOnly HMAC çerez ve geri tuşu sürekliliği)", () => {
  const runtimeTestDegeri = "owner-workspace-runtime-test-value-20261024";
  const storeId = "11111111-1111-4111-8111-111111111111";
  const editToken = "cd".repeat(32);
  const freshSessionToken = "ef".repeat(32);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("OWNER_SESSION_SECRET", runtimeTestDegeri);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("çerez adı sabittir ve 14 günlük deneme ömrüne sahiptir", () => {
    expect(GUEST_DEVICE_COOKIE).toBe("vixrex_guest_device");
    expect(GUEST_DEVICE_MAX_AGE_SECONDS).toBe(14 * 24 * 60 * 60);
  });

  it("imzalanan misafir cihaz bağını doğrular ve bozulmuş/yanlış tür çerezi reddeder", () => {
    const token = signGuestDeviceBinding("sananr-test", editToken);
    expect(verifyGuestDeviceBinding(token)).toEqual({
      slug: "sananr-test",
      editToken,
    });

    // Bozulmuş imza reddedilir
    expect(verifyGuestDeviceBinding(`${token}x`)).toBeNull();

    // Normal sahip oturumu çerezi misafir cihaz bağı olarak kabul edilmez
    const ownerCookie = signOwnerSession(storeId, "sananr-test", "ab".repeat(32));
    expect(verifyGuestDeviceBinding(ownerCookie)).toBeNull();
  });

  it("süresi dolan kısa oturumu 14 günlük misafir cihaz bağından güvenle yeniler", async () => {
    const guestCookie = signGuestDeviceBinding("sananr-test", editToken);
    rpcMock
      .mockResolvedValueOnce({ data: { code: "tek-kullanimlik-kod" }, error: null })
      .mockResolvedValueOnce({
        data: { store_id: storeId, slug: "sananr-test", session_token: freshSessionToken },
        error: null,
      });

    const cookieStore = {
      get: (name: string) => (name === GUEST_DEVICE_COOKIE ? { value: guestCookie } : undefined),
    } as never;

    const sonuc = await renewOwnerSessionFromGuestDevice(cookieStore, "sananr-test");
    expect(sonuc).not.toBeNull();
    expect(sonuc?.session).toEqual({
      storeId,
      slug: "sananr-test",
      sessionToken: freshSessionToken,
    });
    expect(rpcMock).toHaveBeenNthCalledWith(1, "create_owner_session", {
      p_slug: "sananr-test",
      p_edit_token: editToken,
    });
    expect(rpcMock).toHaveBeenNthCalledWith(2, "consume_owner_session", {
      p_slug: "sananr-test",
      p_code: "tek-kullanimlik-kod",
    });
  });

  it("başka bir vitrin slug'ı için misafir cihaz bağını fail-closed reddeder", async () => {
    const guestCookie = signGuestDeviceBinding("sananr-test", editToken);
    const cookieStore = {
      get: (name: string) => (name === GUEST_DEVICE_COOKIE ? { value: guestCookie } : undefined),
    } as never;

    const sonuc = await renewOwnerSessionFromGuestDevice(cookieStore, "baska-isletme");
    expect(sonuc).toBeNull();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("çıkış yapıldığında hem kısa sahip oturumunu hem 14 günlük cihaz bağını temizler", async () => {
    const response = await ownerSessionDelete();
    const setCookies = response.headers.getSetCookie?.() ?? [response.headers.get("set-cookie") ?? ""];
    const birlesik = setCookies.join("\n");
    expect(birlesik).toContain(`${OWNER_SESSION_COOKIE}=`);
    expect(birlesik).toContain(`${GUEST_DEVICE_COOKIE}=`);
    expect(birlesik).toMatch(/Max-Age=0/i);
  });

  it("karşılama -> yayınla -> sahiplik -> geri tuşu -> manuel panel zincirinin tüm halkaları bağlıdır", () => {
    const oku = (yol: string) => readFileSync(resolve(__dirname, yol), "utf8");

    const createStore = oku("../src/app/api/create-store/route.ts");
    const appPage = oku("../src/app/app/page.tsx");
    const vSlugPage = oku("../src/app/sahip-vitrin/[slug]/page.tsx");
    const ownerShell = oku("../src/app/v/[slug]/OwnerWorkspaceShell.tsx");
    const landingWrapper = oku("../src/components/landing/LandingChatWrapper.tsx");
    const landingChat = oku("../src/components/landing/LandingAsistanSohbeti.tsx");
    const profilPage = oku("../src/app/app/profil/page.tsx");
    const hesapPage = oku("../src/app/app/hesap/page.tsx");
    const vixrexPage = oku("../src/app/app/vixrex/page.tsx");
    const linkStore = oku("../src/app/api/account/link-store/route.ts");

    // 1) create-store: cihaz bağı kısa oturum tüketiminden bağımsız kurulur
    expect(createStore).toContain("let misafirCihazCerez: string | null = null;");
    expect(createStore).toContain("signGuestDeviceBinding(slug, editToken)");

    // 2) /app manuel paneli: anonim kullanıcı hesap bootstrap'ına takılmaz, hata durumunda vitrini sessizce sıfırlamaz
    expect(appPage).toContain("session.user?.is_anonymous !== true");
    expect(appPage).toContain('window.addEventListener("popstate", geriDonusteYenile)');
    expect(appPage).toContain('ownerWorkspace.sebep !== "NO_OWNER_SESSION"');
    expect(appPage).toContain("?editor=1");

    // 3) /v/[slug] sahiplik sayfası ve shell: 15 dk DB oturumu düşse bile 14 günlük cihaz bağından kendini yeniler
    expect(vSlugPage).toContain("renewOwnerSessionFromGuestDevice(cookieStore, params.slug)");
    expect(ownerShell).toContain("guestSessionRenewed");
    expect(ownerShell).toContain('"/api/owner-workspace/current"');

    // 4) Karşılama ekranı ve asistan: geri tuşuyla dönüldüğünde mevcut vitrini gösterip /app'e köprü kurar
    expect(landingWrapper).toContain('"/api/owner-workspace/current"');
    expect(landingWrapper).toContain('href="/app"');
    expect(landingChat).toContain('"/api/owner-workspace/current"');
    expect(landingChat).toContain('href="/app"');

    // 5) Profil, Hesap ve Vixrex sayfaları misafir cihaz bağını tanır
    expect(profilPage).toContain('"/api/owner-workspace/current"');
    expect(hesapPage).toContain('"/api/owner-workspace/current"');
    expect(vixrexPage).toContain("session.user?.is_anonymous !== true");

    // 6) Hesap bağlama: Google yönlendirmesi sırasında kısa oturum düşerse cihaz bağından yeniler, bağlanınca temizler
    expect(linkStore).toContain("renewOwnerSessionFromGuestDevice(cookieStore, slug)");
    expect(linkStore).toContain("clearGuestDeviceCookie(response)");
  });
});

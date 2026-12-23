import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reactHarness = vi.hoisted(() => ({
  mode: "passthrough" as "passthrough" | "state-override",
  index: 0,
  values: {} as Record<number, unknown>,
}));

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  adminFrom: vi.fn(),
  adminRpc: vi.fn(),
  cookieGet: vi.fn(),
  verifyOwnerSession: vi.fn(),
  ownerSessionStillActive: vi.fn(),
  revalidateTag: vi.fn(),
  routerReplace: vi.fn(),
  routerRefresh: vi.fn(),
  getSession: vi.fn(),
  signInWithOAuth: vi.fn(),
  linkIdentity: vi.fn(),
  signInAnonymously: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      if (reactHarness.mode === "passthrough") {
        return actual.useState(initial);
      }
      const idx = reactHarness.index++;
      const val = Object.hasOwn(reactHarness.values, idx)
        ? reactHarness.values[idx]
        : typeof initial === "function"
          ? (initial as () => unknown)()
          : initial;
      return actual.useState(val);
    },
  };
});

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    auth: {
      getUser: mocks.getUser,
    },
  })),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: vi.fn(() => ({
    from: mocks.adminFrom,
    rpc: mocks.adminRpc,
  })),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      signInWithOAuth: mocks.signInWithOAuth,
      linkIdentity: mocks.linkIdentity,
      signInAnonymously: mocks.signInAnonymously,
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    rpc: vi.fn(async () => ({ data: null, error: null })),
  },
}));

vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: mocks.verifyOwnerSession,
}));

vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: mocks.ownerSessionStillActive,
}));

vi.mock("next/cache", () => ({
  revalidateTag: mocks.revalidateTag,
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: mocks.cookieGet })),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/v/mercan-ticaret",
  useRouter: () => ({
    push: vi.fn(),
    replace: mocks.routerReplace,
    refresh: mocks.routerRefresh,
  }),
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
      className: String(props.className ?? ""),
    }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
  }) => createElement("a", { href, className }, children),
}));

import {
  buildGbpLocationPatchPayload,
  fetchGbpPerformanceMetrics,
  mapGbpWriteErrorToShopkeeperMessage,
  normalizeGbpLocationResourceName,
  resolveHesapBaglaGbpAction,
  sanitizeGbpProfileDescription,
  shouldStartGbpOAuthRedirect,
  weekMapToGbpRegularHours,
} from "@/lib/googleBusinessProfileSync";
import { fetchPaginatedGbpAccounts, fetchPaginatedGbpLocations } from "@/lib/googleBusinessProfileSync";
import { POST as gbpSyncPost } from "@/app/api/account/google-business-sync/route";
import { GET as googleOlcumGet } from "@/app/api/owner-dashboard/google-olcum/route";
import {
  buildOfficialGoogleMapsDirectionsUrl,
  buildOfficialGoogleMapsSearchUrl,
} from "@/lib/googleMapsUrls";
import OwnerAssistantPanel from "@/app/v/[slug]/OwnerAssistantPanel";
import HesapBaglaPage from "@/app/hesap-bagla/page";
import { GoogleOlcumKarti } from "@/app/v/[slug]/components/GoogleOlcumKarti";

function resetReactHarness(
  mode: "passthrough" | "state-override",
  values: Record<number, unknown> = {},
) {
  reactHarness.mode = mode;
  reactHarness.index = 0;
  reactHarness.values = { ...values };
}

function createPushTablesMock(options: {
  storeRow: Record<string, unknown> | null;
  draftRow?: Record<string, unknown> | null;
  bookingRow?: Record<string, unknown> | null;
}) {
  const storeUpdates: Array<Record<string, unknown>> = [];

  mocks.adminFrom.mockImplementation((table: string) => {
    if (table === "stores") {
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: options.storeRow,
              error: null,
            })),
          })),
        })),
        update: vi.fn((payload: Record<string, unknown>) => {
          storeUpdates.push(payload);
          return {
            eq: vi.fn(async () => ({ error: null })),
          };
        }),
      };
    }

    if (table === "store_working_drafts") {
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: options.draftRow ?? null,
              error: null,
            })),
          })),
        })),
      };
    }

    if (table === "booking_settings") {
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: options.bookingRow ?? null,
              error: null,
            })),
          })),
        })),
      };
    }

    return {};
  });

  return { storeUpdates };
}

function makePushRequest(body: Record<string, unknown>, bearer = "user-jwt-1") {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (bearer) {
    headers.Authorization = `Bearer ${bearer}`;
  }
  return new NextRequest("http://localhost/api/account/google-business-sync", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

describe("Google İşletme Profili tek tık push senkronu", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    resetReactHarness("passthrough");
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-test";
    mocks.cookieGet.mockReturnValue(undefined);
    mocks.verifyOwnerSession.mockReturnValue(null);
    mocks.ownerSessionStillActive.mockResolvedValue(false);
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("normalizeGbpLocationResourceName accounts/{id}/locations/{loc} biçimini locations/{loc} yapar ve path traversal girişlerini reddeder", () => {
    expect(normalizeGbpLocationResourceName("locations/456")).toBe("locations/456");
    expect(normalizeGbpLocationResourceName("accounts/123/locations/456")).toBe("locations/456");
    expect(normalizeGbpLocationResourceName("  accounts/org_1/locations/loc-99  ")).toBe(
      "locations/loc-99",
    );

    expect(normalizeGbpLocationResourceName("")).toBeNull();
    expect(normalizeGbpLocationResourceName("locations/..")).toBeNull();
    expect(normalizeGbpLocationResourceName("accounts/../locations/456")).toBeNull();
    expect(normalizeGbpLocationResourceName("locations/456?updateMask=phoneNumbers")).toBeNull();
    expect(normalizeGbpLocationResourceName("locations/456/extra")).toBeNull();
    expect(normalizeGbpLocationResourceName("accounts/123")).toBeNull();
  });

  it("negatif (Kural 32): IBAN, VKN, TCKN, ETTN, alış fiyatı, iskonto ve etiketli 10-11 haneli numaraları temizler ve 750 karaktere kırpar", () => {
    const cleaned = sanitizeGbpProfileDescription(
      "Kadıköy'de el yapımı seramik atölyesi. VKN: 1234567890. IBAN TR33 0006 1005 1978 6457 8413 26. Alış fiyatı: 120 TL.",
      "TCKN 12345678901.\nVergi Kimlik No: 9876543210.\nETTN: 550e8400-e29b-41d4-a716-446655440000.\nİskonto %25 uygulanır.\n1998'den beri hizmet veriyoruz.",
    );

    expect(cleaned).toBe("Kadıköy'de el yapımı seramik atölyesi. 1998'den beri hizmet veriyoruz.");
    expect(cleaned).not.toContain("VKN");
    expect(cleaned).not.toContain("IBAN");
    expect(cleaned).not.toContain("TR33");
    expect(cleaned).not.toContain("1234567890");
    expect(cleaned).not.toContain("9876543210");
    expect(cleaned).not.toContain("ETTN");
    expect(cleaned).not.toContain("Alış fiyatı");
    expect(cleaned).not.toContain("İskonto");

    expect(
      sanitizeGbpProfileDescription("TR330006100519786457841326", "Vergi No: 1234567890"),
    ).toBeNull();

    const longText = "Kaliteli ürün ve hızlı teslimat. ".repeat(40);
    const truncated = sanitizeGbpProfileDescription(longText, null);
    expect(truncated).not.toBeNull();
    expect(truncated!.length).toBeLessThanOrEqual(750);
  });

  it("weekMapToGbpRegularHours geçerli günleri Google regularHours.periods biçimine çevirir ve bozuk/kapalı veride boş periods döndürmez", () => {
    const valid = weekMapToGbpRegularHours({
      "1": { start: "09:00", end: "20:00", active: true },
      "2": { start: "09:00", end: "24:00", active: true },
      "6": { start: "10:00", end: "23:59", active: true },
      "7": { start: "00:00", end: "00:00", active: false },
    });

    expect(valid).toEqual({
      periods: [
        {
          openDay: "MONDAY",
          openTime: { hours: 9, minutes: 0 },
          closeDay: "MONDAY",
          closeTime: { hours: 20, minutes: 0 },
        },
        {
          openDay: "TUESDAY",
          openTime: { hours: 9, minutes: 0 },
          closeDay: "TUESDAY",
          closeTime: { hours: 24, minutes: 0 },
        },
        {
          openDay: "SATURDAY",
          openTime: { hours: 10, minutes: 0 },
          closeDay: "SATURDAY",
          closeTime: { hours: 23, minutes: 59 },
        },
      ],
    });

    expect(
      weekMapToGbpRegularHours({
        "1": { start: "09:00", end: "18:00", active: false },
        "2": { start: "25:00", end: "18:00", active: true },
        "3": { start: "18:00", end: "09:00", active: true },
        "4": { start: "bozuk", end: "metin", active: true },
      }),
    ).toBeNull();
    expect(weekMapToGbpRegularHours(null)).toBeNull();
  });

  it("taslak vitrinde (is_published: false) websiteUri sızmaz ve websiteSkippedDraft=true olur; yayında iken websiteUri eklenir", () => {
    const draftPayload = buildGbpLocationPatchPayload({
      storeId: "aabbccdd-1111-2222-3333-444455556666",
      slug: "mercan-ticaret",
      isPublished: false,
      isDemo: false,
      description: "Mercan mahallesinde toptan ve perakende tekstil.",
      phone: "0555 111 22 33",
      storeWorkingHours: "Hafta içi 09:00 - 19:00",
    });

    expect(draftPayload.websiteSkippedDraft).toBe(true);
    expect(draftPayload.patchBody.websiteUri).toBeUndefined();
    expect(draftPayload.updateMask).not.toContain("websiteUri");
    expect(draftPayload.patchBody).toMatchObject({
      profile: { description: "Mercan mahallesinde toptan ve perakende tekstil." },
      phoneNumbers: { primaryPhone: "+905551112233" },
      storeCode: "VIXREX-AABBCCDD",
    });

    const publishedPayload = buildGbpLocationPatchPayload({
      storeId: "aabbccdd-1111-2222-3333-444455556666",
      slug: "mercan-ticaret",
      isPublished: true,
      isDemo: false,
      description: "Mercan mahallesinde toptan ve perakende tekstil.",
    });

    expect(publishedPayload.websiteSkippedDraft).toBe(false);
    expect(publishedPayload.patchBody.websiteUri).toBe("https://vixrex.com/v/mercan-ticaret");
    expect(publishedPayload.updateMask).toContain("websiteUri");

    const demoPublishedPayload = buildGbpLocationPatchPayload({
      storeId: "aabbccdd-1111-2222-3333-444455556666",
      slug: "mercan-ticaret",
      isPublished: true,
      isDemo: true,
      description: "Örnek vitrin açıklaması.",
    });

    expect(demoPublishedPayload.patchBody.websiteUri).toBeUndefined();
    expect(demoPublishedPayload.updateMask).not.toContain("websiteUri");
  });

  it("negatif NOTHING_TO_SYNC: tüm alanlar boş/sır-temizlenen ve taslak vitrinde fetch 0 kez çağrılır, 400 döner", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    mocks.adminRpc.mockResolvedValue({
      data: [{ allowed: true }],
      error: null,
    });
    createPushTablesMock({
      storeRow: {
        id: "store-1",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        user_id: "user-1",
        is_demo: false,
        is_published: false,
        phone: null,
        whatsapp: null,
        description: "IBAN TR330006100519786457841326",
        corporate_bio: "VKN 1234567890",
        working_hours: "kapalı veya bozuk saat metni",
        google_business_location_name: "locations/456",
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });

    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await gbpSyncPost(
      makePushRequest({
        slug: "mercan-ticaret",
        providerToken: "ya29.tok",
        direction: "push",
      }),
    );

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      tamam: false,
      sebep: "NOTHING_TO_SYNC",
      hata: "Google Haritalar'a gönderilecek açıklama, telefon, çalışma saati veya yayınlanmış vitrin adresi bulunamadı.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("POST direction=push accounts/123/locations/456 kaydını locations/456 PATCH adresine gönderir, draft_data önceliğini uygular ve taslakta websiteUri gizler", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    mocks.adminRpc.mockResolvedValue({
      data: [{ allowed: true }],
      error: null,
    });

    const { storeUpdates } = createPushTablesMock({
      storeRow: {
        id: "11223344-5566-7788-9900-aabbccddeeff",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        user_id: "user-1",
        is_demo: false,
        is_published: false,
        phone: "0212 111 22 33",
        whatsapp: null,
        description: "Eski mağaza açıklaması",
        corporate_bio: null,
        working_hours: "08:00 - 17:00",
        google_business_location_name: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
      draftRow: {
        draft_data: {
          is_published: true,
          description: "Güncel taslak açıklaması. IBAN TR33 0006 1005 1978 6457 8413 26.",
          phone: "0555 999 88 77",
        },
      },
      bookingRow: {
        working_hours: {
          "1": { start: "09:30", end: "20:00", active: true },
        },
      },
    });

    const patchCalls: Array<{ url: string; body: Record<string, unknown> }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      if (url.includes("mybusinessaccountmanagement.googleapis.com/v1/accounts")) {
        return new Response(
          JSON.stringify({ accounts: [{ name: "accounts/123" }] }),
          { status: 200 },
        );
      }
      if (url.includes("/accounts/123/locations?")) {
        return new Response(
          JSON.stringify({
            locations: [{ name: "accounts/123/locations/456", title: "Mercan Ticaret" }],
          }),
          { status: 200 },
        );
      }
      if (url.includes("mybusinessbusinessinformation.googleapis.com/v1/locations/456")) {
        patchCalls.push({
          url,
          body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
        });
        return new Response(JSON.stringify({ name: "locations/456" }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;

    const res = await gbpSyncPost(
      makePushRequest({
        slug: "mercan-ticaret",
        providerToken: "ya29.tok",
        direction: "push",
      }),
    );

    const json = (await res.json()) as Record<string, unknown>;
    expect(res.status).toBe(200);
    expect(json).toMatchObject({
      tamam: true,
      direction: "push",
      websiteSkippedDraft: true,
      locationName: "locations/456",
    });
    expect(String(json.mesaj)).toContain(
      "Vitrin yayınlandığında web sitesi adresin de otomatik eklenecek.",
    );

    expect(patchCalls).toHaveLength(1);
    expect(patchCalls[0].url).toContain(
      "https://mybusinessbusinessinformation.googleapis.com/v1/locations/456?updateMask=",
    );
    expect(patchCalls[0].body.websiteUri).toBeUndefined();
    expect(patchCalls[0].body).toMatchObject({
      profile: { description: "Güncel taslak açıklaması." },
      phoneNumbers: { primaryPhone: "+905559998877" },
      regularHours: {
        periods: [
          {
            openDay: "MONDAY",
            openTime: { hours: 9, minutes: 30 },
            closeDay: "MONDAY",
            closeTime: { hours: 20, minutes: 0 },
          },
        ],
      },
    });
    expect(storeUpdates).toEqual([{ google_business_location_name: "locations/456" }]);
  });

  it("yayınlanmış vitrinde (is_published: true) PATCH body websiteUri içerir", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    mocks.adminRpc.mockResolvedValue({
      data: [{ allowed: true }],
      error: null,
    });
    createPushTablesMock({
      storeRow: {
        id: "ceed00ff-1111-4222-8333-444455556666",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        user_id: "user-1",
        is_demo: false,
        is_published: true,
        phone: null,
        whatsapp: null,
        description: null,
        corporate_bio: null,
        working_hours: null,
        google_business_location_name: "accounts/123/locations/456",
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });

    const patchBodies: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      expect(url).toContain("https://mybusinessbusinessinformation.googleapis.com/v1/locations/456");
      patchBodies.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
      return new Response(JSON.stringify({ name: "locations/456" }), { status: 200 });
    }) as unknown as typeof fetch;

    const res = await gbpSyncPost(
      makePushRequest({
        slug: "mercan-ticaret",
        providerToken: "ya29.tok",
        direction: "push",
      }),
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.websiteSkippedDraft).toBe(false);
    expect(json.updatedFields).toEqual(["websiteUri", "storeCode"]);
    expect(patchBodies[0]).toMatchObject({
      websiteUri: "https://vixrex.com/v/mercan-ticaret",
      storeCode: "VIXREX-CEED00FF",
    });
  });

  it("negatif güvenlik & hız sınırı: yetkisiz sahip 403, is_demo 403, providerToken yok 401, rate-limit 429/503 döner", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    createPushTablesMock({
      storeRow: {
        id: "store-1",
        slug: "mercan-ticaret",
        name: "Mercan",
        user_id: "baska-user",
        is_demo: false,
        is_published: true,
        phone: null,
        whatsapp: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });
    const resOther = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(resOther.status).toBe(403);

    createPushTablesMock({
      storeRow: {
        id: "store-1",
        slug: "mercan-ticaret",
        name: "Demo",
        user_id: "user-1",
        is_demo: true,
        is_published: true,
        phone: null,
        whatsapp: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });
    const resDemo = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(resDemo.status).toBe(403);

    createPushTablesMock({
      storeRow: {
        id: "store-1",
        slug: "mercan-ticaret",
        name: "Mercan",
        user_id: "user-1",
        is_demo: false,
        is_published: true,
        phone: null,
        whatsapp: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });
    const resNoProvider = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "", direction: "push" }),
    );
    expect(resNoProvider.status).toBe(401);
    expect(await resNoProvider.json()).toMatchObject({
      tamam: false,
      sebep: "NO_PROVIDER_TOKEN",
    });

    mocks.adminRpc.mockResolvedValueOnce({ data: false, error: null });
    const res429 = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(res429.status).toBe(429);
    expect(await res429.json()).toMatchObject({ tamam: false, sebep: "RATE_LIMITED" });

    mocks.adminRpc.mockResolvedValueOnce({ data: null, error: { message: "db down" } });
    const res503 = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(res503.status).toBe(503);
    expect(await res503.json()).toMatchObject({ tamam: false, sebep: "RATE_LIMIT_UNAVAILABLE" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("negatif Google API hataları (401, 403 0 QPM, 400, 429, timeout) esnaf dili yanıtlarına dönüşür", async () => {
    expect(mapGbpWriteErrorToShopkeeperMessage(401).sebep).toBe("GBP_SCOPE_REQUIRED");
    expect(mapGbpWriteErrorToShopkeeperMessage(403)).toMatchObject({
      httpStatus: 403,
      sebep: "GBP_PERMISSION_DENIED",
    });
    expect(mapGbpWriteErrorToShopkeeperMessage(400).sebep).toBe("GBP_INVALID_ARGUMENT");
    expect(mapGbpWriteErrorToShopkeeperMessage(429).sebep).toBe("GBP_RATE_LIMITED");
    expect(mapGbpWriteErrorToShopkeeperMessage(0).sebep).toBe("GBP_UNAVAILABLE");

    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    mocks.adminRpc.mockResolvedValue({ data: [{ allowed: true }], error: null });
    createPushTablesMock({
      storeRow: {
        id: "store-1",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        user_id: "user-1",
        is_demo: false,
        is_published: true,
        phone: null,
        whatsapp: null,
        description: "Test açıklaması",
        corporate_bio: null,
        working_hours: null,
        google_business_location_name: "locations/456",
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });

    globalThis.fetch = vi.fn(async () => new Response("Unauthorized", { status: 401 })) as unknown as typeof fetch;
    const res401 = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(res401.status).toBe(401);
    expect(await res401.json()).toMatchObject({ tamam: false, sebep: "GBP_SCOPE_REQUIRED" });

    globalThis.fetch = vi.fn(
      async () => new Response("Quota exceeded for quota metric 0 QPM", { status: 403 }),
    ) as unknown as typeof fetch;
    const res403 = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(res403.status).toBe(403);
    const body403 = (await res403.json()) as { tamam: boolean; sebep: string; hata: string };
    expect(body403.tamam).toBe(false);
    expect(body403.sebep).toBe("GBP_PERMISSION_DENIED");
    expect(body403.hata).toContain("doğrulaması");

    globalThis.fetch = vi.fn(async () => {
      throw new DOMException("Timed out", "TimeoutError");
    }) as unknown as typeof fetch;
    const resTimeout = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(resTimeout.status).toBe(503);
    expect(await resTimeout.json()).toMatchObject({
      tamam: false,
      sebep: "GBP_UNAVAILABLE",
      status: 0,
    });
  });

  it("OwnerAssistantPanel Faturadan Ürün Ekle altında Google Haritalar Kaydımı Vixrex ile Doldur butonunu ve HesapBaglaPage yükleme durumunu çizer", () => {
    resetReactHarness("state-override", { 0: true, 5: true, 6: "alanlar", 7: true });
    const panelHtml = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "mercan-ticaret",
        draftData: { name: "Mercan Ticaret" },
        isPublished: false,
      }),
    );

    expect(panelHtml).toContain("Sohbet");
    expect(panelHtml).toContain("Vitrin Alanları");
    expect(panelHtml).toContain("Faturadan Ürün Ekle");
    expect(panelHtml).toContain("Google Haritalar Kaydımı Vixrex ile Doldur");
    expect(panelHtml.indexOf("Faturadan Ürün Ekle")).toBeLessThan(
      panelHtml.indexOf("Google Haritalar Kaydımı Vixrex ile Doldur"),
    );
    expect(panelHtml).toContain("border-[#294D88]");
    expect(panelHtml).toContain("bg-[#112448]");
    expect(panelHtml).toContain("text-[#F7FBFF]");

    resetReactHarness("passthrough");
    const baglaHtml = renderToStaticMarkup(createElement(HesapBaglaPage));
    expect(baglaHtml).toContain("Vitrinin hesabına bağlanıyor");
  });

  it("telefon normalizasyonu 10 haneli Türk sabit/mobil hatlarını +90, açık + uluslararası numaraları E.164 üretir, belirsiz/kısa dizileri reddeder", () => {
    const istanbulAvrupa = buildGbpLocationPatchPayload({
      storeId: "store-tel-1",
      slug: "mercan-ticaret",
      isPublished: false,
      isDemo: false,
      phone: "212 111 22 33",
    });
    expect(istanbulAvrupa.patchBody.phoneNumbers).toEqual({
      primaryPhone: "+902121112233",
    });

    const istanbulAnadolu = buildGbpLocationPatchPayload({
      storeId: "store-tel-2",
      slug: "mercan-ticaret",
      isPublished: false,
      isDemo: false,
      phone: "0216 333 44 55",
    });
    expect(istanbulAnadolu.patchBody.phoneNumbers).toEqual({
      primaryPhone: "+902163334455",
    });

    const kurumsalHat = buildGbpLocationPatchPayload({
      storeId: "store-tel-3",
      slug: "mercan-ticaret",
      isPublished: false,
      isDemo: false,
      whatsapp: "0850 222 33 44",
    });
    expect(kurumsalHat.patchBody.phoneNumbers).toEqual({
      primaryPhone: "+908502223344",
    });

    const uluslararasi = buildGbpLocationPatchPayload({
      storeId: "store-tel-4",
      slug: "mercan-ticaret",
      isPublished: false,
      isDemo: false,
      phone: "+4915123456789",
    });
    expect(uluslararasi.patchBody.phoneNumbers).toEqual({
      primaryPhone: "+4915123456789",
    });

    for (const badPhone of ["12345", "4915123456789", "1112223344", "+0123456789"]) {
      const rejected = buildGbpLocationPatchPayload({
        storeId: "store-tel-bad",
        slug: "mercan-ticaret",
        isPublished: false,
        isDemo: false,
        phone: badPhone,
      });
      expect(rejected.patchBody.phoneNumbers).toBeUndefined();
      expect(rejected.updateMask).toEqual([]);
    }
  });

  it("negatif kimlik doğrulama: eksik Authorization, anonim kullanıcı ve user_id=null + geçersiz sahip oturumu reddedilir", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const resNoAuth = await gbpSyncPost(
      makePushRequest(
        { slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" },
        "",
      ),
    );
    expect(resNoAuth.status).toBe(401);

    mocks.getUser.mockResolvedValueOnce({
      data: { user: { id: "anon-1", is_anonymous: true } },
      error: null,
    });
    const resAnon = await gbpSyncPost(
      makePushRequest(
        { slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" },
        "anon-jwt",
      ),
    );
    expect(resAnon.status).toBe(401);

    mocks.getUser.mockResolvedValueOnce({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    mocks.cookieGet.mockReturnValueOnce({ value: "signed-cookie" });
    mocks.verifyOwnerSession.mockReturnValueOnce({
      slug: "mercan-ticaret",
      storeId: "store-null-owner",
      sessionToken: "expired-tok",
    });
    mocks.ownerSessionStillActive.mockResolvedValueOnce(false);
    createPushTablesMock({
      storeRow: {
        id: "store-null-owner",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        user_id: null,
        is_demo: false,
        is_published: true,
        phone: null,
        whatsapp: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });

    const resStaleOwner = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(resStaleOwner.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("negatif lokasyon çözümleme ve PATCH uçtan uca hataları: NO_LOCATION, MULTIPLE_LOCATIONS, GET 401/403 ve PATCH 400/429", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });

    const unlinkedStore = {
      id: "store-unlinked",
      slug: "mercan-ticaret",
      name: "Mercan Ticaret",
      user_id: "user-1",
      is_demo: false,
      is_published: true,
      phone: null,
      whatsapp: null,
      description: "Kaliteli tekstil.",
      corporate_bio: null,
      working_hours: null,
      google_business_location_name: null,
      address: null,
      province_name: null,
      district_name: null,
      google_business_link: null,
      business_verified_at: null,
    };

    createPushTablesMock({ storeRow: unlinkedStore });
    mocks.adminRpc.mockResolvedValueOnce({ data: [{ allowed: true }], error: null });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/accounts")) {
        return new Response(JSON.stringify({ accounts: [] }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;
    const resNoLoc = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(resNoLoc.status).toBe(404);
    expect(await resNoLoc.json()).toMatchObject({ tamam: false, sebep: "NO_GBP_LOCATION" });

    mocks.adminRpc.mockResolvedValueOnce({ data: [{ allowed: true }], error: null });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/locations?")) {
        return new Response(
          JSON.stringify({
            locations: [
              { name: "locations/1", title: "Şube 1" },
              { name: "locations/2", title: "Şube 2" },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ accounts: [{ name: "accounts/1" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const resMultiLoc = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(resMultiLoc.status).toBe(404);
    expect(await resMultiLoc.json()).toMatchObject({ tamam: false, sebep: "NO_GBP_LOCATION" });

    mocks.adminRpc.mockResolvedValueOnce({ data: [{ allowed: true }], error: null });
    globalThis.fetch = vi.fn(async () => new Response("Unauthorized", { status: 401 })) as unknown as typeof fetch;
    const resGet401 = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(resGet401.status).toBe(401);
    expect(await resGet401.json()).toMatchObject({ tamam: false, sebep: "GBP_SCOPE_REQUIRED" });

    mocks.adminRpc.mockResolvedValueOnce({ data: [{ allowed: true }], error: null });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/locations?")) {
        return new Response("Forbidden", { status: 403 });
      }
      return new Response(JSON.stringify({ accounts: [{ name: "accounts/1" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const resGet403 = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(resGet403.status).toBe(403);
    expect(await resGet403.json()).toMatchObject({ tamam: false, sebep: "GBP_PERMISSION_DENIED" });

    createPushTablesMock({
      storeRow: { ...unlinkedStore, google_business_location_name: "locations/456" },
    });
    mocks.adminRpc.mockResolvedValueOnce({ data: [{ allowed: true }], error: null });
    globalThis.fetch = vi.fn(async () => new Response("Invalid argument", { status: 400 })) as unknown as typeof fetch;
    const resPatch400 = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(resPatch400.status).toBe(400);
    expect(await resPatch400.json()).toMatchObject({ tamam: false, sebep: "GBP_INVALID_ARGUMENT" });

    mocks.adminRpc.mockResolvedValueOnce({ data: [{ allowed: true }], error: null });
    globalThis.fetch = vi.fn(async () => new Response("Rate limit", { status: 429 })) as unknown as typeof fetch;
    const resPatch429 = await gbpSyncPost(
      makePushRequest({ slug: "mercan-ticaret", providerToken: "ya29.tok", direction: "push" }),
    );
    expect(resPatch429.status).toBe(429);
    expect(await resPatch429.json()).toMatchObject({ tamam: false, sebep: "GBP_RATE_LIMITED" });
  });

  it("gbp=push OAuth döngü kesici ve hesap-bagla çift istek engelleme kararları doğru çalışır", () => {
    expect(resolveHesapBaglaGbpAction("push", true)).toEqual({
      shouldSyncOnCallback: false,
      redirectQuery: "editor=1&gbp=push",
    });
    expect(resolveHesapBaglaGbpAction("push", false)).toEqual({
      shouldSyncOnCallback: false,
      redirectQuery: "editor=1&gbp=push",
    });
    expect(resolveHesapBaglaGbpAction("1", true)).toEqual({
      shouldSyncOnCallback: true,
      redirectQuery: "editor=1",
    });
    expect(resolveHesapBaglaGbpAction(null, false)).toEqual({
      shouldSyncOnCallback: false,
      redirectQuery: "editor=1",
    });

    expect(
      shouldStartGbpOAuthRedirect({ gbpParam: "push", hasProviderToken: false }),
    ).toBe(false);
    expect(
      shouldStartGbpOAuthRedirect({
        status: 401,
        sebep: "GBP_SCOPE_REQUIRED",
        gbpParam: "push",
        hasProviderToken: true,
      }),
    ).toBe(false);
    expect(
      shouldStartGbpOAuthRedirect({
        status: 403,
        sebep: "GBP_PERMISSION_DENIED",
        gbpParam: null,
        hasProviderToken: true,
      }),
    ).toBe(false);
    expect(
      shouldStartGbpOAuthRedirect({
        status: 401,
        sebep: "GBP_SCOPE_REQUIRED",
        gbpParam: null,
        hasProviderToken: true,
      }),
    ).toBe(true);
    expect(
      shouldStartGbpOAuthRedirect({ gbpParam: null, hasProviderToken: false }),
    ).toBe(true);
  });
  it("429 Retry-After yanitinda sinirli geri cekilmeyle tekrar dener, 503 tukenince durumu doner", async () => {
    let deneme = 0;
    globalThis.fetch = vi.fn(async () => {
      deneme += 1;
      if (deneme === 1) {
        return new Response("rate", { status: 429, headers: { "retry-after": "0" } });
      }
      return new Response(JSON.stringify({ accounts: [{ name: "accounts/a1" }] }), {
        status: 200,
      });
    }) as unknown as typeof fetch;

    expect(await fetchPaginatedGbpAccounts("ya29.tok")).toEqual({
      ok: true,
      accounts: ["accounts/a1"],
      partialErrorStatus: null,
    });
    expect(deneme).toBe(2);

    let tukenen = 0;
    globalThis.fetch = vi.fn(async () => {
      tukenen += 1;
      return new Response("busy", { status: 503, headers: { "retry-after": "0" } });
    }) as unknown as typeof fetch;
    expect(await fetchPaginatedGbpAccounts("ya29.tok")).toEqual({
      ok: false,
      status: 503,
    });
    expect(tukenen).toBe(3);
  });

  it("Google olcum karti veri yokken uydurma sayi basmaz, durust bos durum gosterir", () => {
    resetReactHarness("state-override", { 1: true });
    const html = renderToStaticMarkup(createElement(GoogleOlcumKarti));
    expect(html).toContain(
      "absolute left-0 top-9 z-40 w-64 max-w-[calc(100vw-2.5rem)]",
    );
    expect(html).toContain("Google ölçümü yok.");
    expect(html).not.toContain("görüntüleme");
  });

  it("nextPageToken ile 3'ten fazla hesabı ve çok sayfalı konumları tarar, ortak konumu tekilleştirir", async () => {
    const calledUrls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calledUrls.push(url);
      expect(init?.signal).toBeInstanceOf(AbortSignal);

      if (url.includes("mybusinessaccountmanagement.googleapis.com/v1/accounts")) {
        if (!url.includes("pageToken=")) {
          return new Response(
            JSON.stringify({
              accounts: [
                { name: "accounts/a1" },
                { name: "accounts/a2" },
                { name: "accounts/a3" },
              ],
              nextPageToken: "acc-page-2",
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            accounts: [{ name: "accounts/a4" }],
          }),
          { status: 200 },
        );
      }

      if (url.includes("/accounts/a1/locations?")) {
        return new Response(
          JSON.stringify({
            locations: [{ name: "accounts/a1/locations/999", title: "Ortak Şube" }],
          }),
          { status: 200 },
        );
      }

      if (url.includes("/accounts/a4/locations?")) {
        if (!url.includes("pageToken=")) {
          return new Response(
            JSON.stringify({
              locations: [{ name: "accounts/a4/locations/999", storeCode: "VIXREX-999" }],
              nextPageToken: "loc-page-2",
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            locations: [{ name: "accounts/a4/locations/777", title: "4. Hesap 2. Sayfa Şube" }],
          }),
          { status: 200 },
        );
      }

      return new Response(JSON.stringify({ locations: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    const accountsRes = await fetchPaginatedGbpAccounts("ya29.page");
    expect(accountsRes).toEqual({
      ok: true,
      accounts: ["accounts/a1", "accounts/a2", "accounts/a3", "accounts/a4"],
      partialErrorStatus: null,
    });

    const locRes = await fetchPaginatedGbpLocations("ya29.page");
    expect(locRes.ok).toBe(true);
    if (locRes.ok) {
      expect(locRes.locations.map((l: { name?: string }) => l.name)).toEqual([
        "locations/999",
        "locations/777",
      ]);
      expect(locRes.locations[0]).toMatchObject({
        name: "locations/999",
        title: "Ortak Şube",
        storeCode: "VIXREX-999",
      });
    }
    expect(calledUrls.some((u) => u.includes("pageToken=acc-page-2"))).toBe(true);
    expect(calledUrls.some((u) => u.includes("pageToken=loc-page-2"))).toBe(true);
  });

  it("tek-tik (direction: one_click) hem konumu ceker hem VIXREX-8HEX storeCode ve resmi Place Actions butonunu yazar", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    mocks.adminRpc.mockResolvedValue({ data: [{ allowed: true }], error: null });
    createPushTablesMock({
      storeRow: {
        id: "aabbccdd-1111-4222-8333-444455556666",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        user_id: "user-1",
        is_demo: false,
        is_published: true,
        phone: "05551112233",
        whatsapp: null,
        description: "Kaliteli esnaf vitrini.",
        corporate_bio: null,
        working_hours: null,
        google_business_location_name: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });

    const calledUrls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calledUrls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("mybusinessaccountmanagement.googleapis.com/v1/accounts")) {
        return new Response(JSON.stringify({ accounts: [{ name: "accounts/1" }] }), { status: 200 });
      }
      if (url.includes("/locations?")) {
        return new Response(
          JSON.stringify({
            locations: [
              {
                name: "locations/777",
                title: "Mercan Ticaret",
                storeCode: "VIXREX-aabbccdd-111",
                storefrontAddress: {
                  addressLines: ["Mercan Cad. No:5"],
                  locality: "Fatih",
                  administrativeArea: "İstanbul",
                },
                metadata: { placeId: "ChIJN1t_tDeuEmsRUsoyG83frY4" },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("mybusinessplaceactions.googleapis.com") && (init?.method ?? "GET") === "GET") {
        return new Response(JSON.stringify({ placeActionLinks: [] }), { status: 200 });
      }
      if (url.includes("mybusinessplaceactions.googleapis.com") && init?.method === "POST") {
        return new Response(JSON.stringify({ name: "locations/777/placeActionLinks/1" }), { status: 200 });
      }
      return new Response(JSON.stringify({ name: "locations/777" }), { status: 200 });
    }) as unknown as typeof fetch;

    const res = await gbpSyncPost(
      makePushRequest({
        slug: "mercan-ticaret",
        providerToken: "ya29.tok",
        direction: "one_click",
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      tamam: true,
      direction: "one_click",
      branchCode: "VIXREX-AABBCCDD",
      placeId: "ChIJN1t_tDeuEmsRUsoyG83frY4",
      placeActionSynced: true,
      googleBusinessLink:
        "https://www.google.com/maps/search/?api=1&query=Mercan%20Cad.%20No%3A5%2C%20Fatih%2C%20%C4%B0stanbul&query_place_id=ChIJN1t_tDeuEmsRUsoyG83frY4",
    });
    expect(
      calledUrls.some((u) => u.startsWith("POST https://mybusinessplaceactions.googleapis.com/v1/locations/777/placeActionLinks")),
    ).toBe(true);
  });

  it("push sirasinda baska hesaba ait requestedLocationName sahiplik kontrolune takilir ve 404 doner", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    mocks.adminRpc.mockResolvedValue({ data: [{ allowed: true }], error: null });
    createPushTablesMock({
      storeRow: {
        id: "aabbccdd-1111-4222-8333-444455556666",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        user_id: "user-1",
        is_demo: false,
        is_published: true,
        phone: "05551112233",
        whatsapp: null,
        description: "Aciklama",
        corporate_bio: null,
        working_hours: null,
        google_business_location_name: "locations/456",
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        business_verified_at: null,
      },
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/accounts")) {
        return new Response(JSON.stringify({ accounts: [{ name: "accounts/1" }] }), { status: 200 });
      }
      if (url.includes("/locations?")) {
        return new Response(
          JSON.stringify({ locations: [{ name: "locations/456", title: "Kendi Subem" }] }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;

    const res = await gbpSyncPost(
      makePushRequest({
        slug: "mercan-ticaret",
        providerToken: "ya29.tok",
        direction: "push",
        locationName: "locations/999999",
      }),
    );
    expect(res.status).toBe(404);
  });

  it("google-olcum rotasi sahte ic tiklama yerine resmi GBP Performance API v1 metriklerini ve googleMapsUrls builder ciktisini doner", async () => {
    expect(
      buildOfficialGoogleMapsSearchUrl({
        query: "Moda Cad. No:12, Kadıköy",
        placeId: "ChIJ123456",
      }),
    ).toBe(
      "https://www.google.com/maps/search/?api=1&query=Moda%20Cad.%20No%3A12%2C%20Kad%C4%B1k%C3%B6y&query_place_id=ChIJ123456",
    );
    expect(
      buildOfficialGoogleMapsDirectionsUrl({
        destination: "Moda Cad. No:12, Kadıköy",
        placeId: "ChIJ123456",
      }),
    ).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=Moda%20Cad.%20No%3A12%2C%20Kad%C4%B1k%C3%B6y&destination_place_id=ChIJ123456",
    );

    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", is_anonymous: false } },
      error: null,
    });
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          multiDailyMetricTimeSeries: [
            {
              dailyMetricTimeSeries: [
                {
                  dailyMetric: "BUSINESS_DIRECTION_REQUESTS",
                  timeSeries: { datedValues: [{ value: "14" }, { value: "6" }] },
                },
                {
                  dailyMetric: "CALL_CLICKS",
                  timeSeries: { datedValues: [{ value: "9" }] },
                },
                {
                  dailyMetric: "WEBSITE_CLICKS",
                  timeSeries: { datedValues: [{ value: "27" }] },
                },
                {
                  dailyMetric: "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
                  timeSeries: { datedValues: [{ value: "120" }] },
                },
                {
                  dailyMetric: "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
                  timeSeries: { datedValues: [{ value: "80" }] },
                },
              ],
            },
          ],
        }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch;

    const perfResult = await fetchGbpPerformanceMetrics({
      providerToken: "ya29.tok",
      locationName: "locations/777",
      days: 7,
    });
    expect(perfResult).toEqual({
      ok: true,
      metrics: {
        kaynak: "Google İşletme Profili",
        gun: 7,
        aramaGoruntuleme: 80,
        haritaGoruntuleme: 120,
        vitrinGoruntuleme: 200,
        urunGoruntuleme: 27,
        webSitesiTiklama: 27,
        telefon: 9,
        yolTarifi: 20,
        whatsapp: 0,
      },
    });
    createPushTablesMock({
      storeRow: {
        id: "aabbccdd-1111-4222-8333-444455556666",
        slug: "mercan-ticaret",
        name: "Mercan Ticaret",
        user_id: "user-1",
        is_demo: false,
        is_published: true,
        phone: null,
        whatsapp: null,
        address: null,
        province_name: null,
        district_name: null,
        google_business_link: null,
        google_business_location_name: "locations/777",
        business_verified_at: "2026-12-08T00:00:00Z",
      },
    });

    const noProviderRes = await googleOlcumGet(
      new NextRequest("http://localhost/api/owner-dashboard/google-olcum?gun=7", {
        headers: { authorization: "Bearer user-jwt-1" },
      }),
    );
    expect(noProviderRes.status).toBe(204);
  });
});

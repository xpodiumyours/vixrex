import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  adminTaslakSatiri: null as null | Record<string, unknown>,
  adminGuncelleme: null as null | Record<string, unknown>,
  sonStoreKaydi: null as null | Record<string, unknown>,
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: (tablo: string) => {
      if (tablo === "stores") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: "magaza-1", version: 2 },
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: mocks.adminTaslakSatiri,
              error: null,
            }),
          }),
        }),
        update: (yama: Record<string, unknown>) => ({
          eq: async () => {
            mocks.adminGuncelleme = yama;
            return { error: null };
          },
        }),
      };
    },
  }),
}));

import { POST } from "@/app/api/create-store/route";

type Zincir = Record<string, unknown>;

function zincir(sonuc: { data?: unknown; error?: unknown }): Zincir {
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
  { document_type: "privacy", version: "2026-01", content_hash: "h-privacy" },
  { document_type: "terms", version: "2026-02", content_hash: "h-terms" },
  { document_type: "consent", version: "2026-03", content_hash: "h-consent" },
];

const KALDIRILAN_SABLON_ALANLARI = [
  "show_storefront_rating",
  "category_section_title",
  "product_section_title",
  "featured_banner_label",
  "featured_banner_title",
  "featured_banner_description",
  "faq_section_kicker",
  "faq_section_title",
  "faq_section_description",
  "gallery_section_kicker",
  "gallery_section_title",
] as const;

function kaldirilanAlanlariDogrula(kayit: Record<string, unknown>) {
  for (const alan of KALDIRILAN_SABLON_ALANLARI) {
    expect(kayit[alan]).toBeUndefined();
  }
}

function istekKur(govde: Record<string, unknown>): NextRequest {
  return new NextRequest("http://localhost/api/create-store", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer test-token-123",
    },
    body: JSON.stringify(govde),
  });
}

describe("create-store gerçek vitrin verisiyle yayın", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.adminTaslakSatiri = { draft_data: {} };
    mocks.adminGuncelleme = null;
    mocks.sonStoreKaydi = null;

    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: "usr-1",
          email: "esnaf@example.com",
          app_metadata: {},
          user_metadata: {},
        },
      },
      error: null,
    });

    mocks.rpc.mockImplementation(async (ad: string, params: Record<string, unknown>) => {
      if (ad === "create_store_with_token") {
        mocks.sonStoreKaydi = params.p_store as Record<string, unknown>;
        return { data: null, error: null };
      }
      if (ad === "claim_store_for_user") {
        return { data: { ok: true }, error: null };
      }
      if (ad === "get_or_create_working_draft") {
        return { data: { id: "taslak-1" }, error: null };
      }
      if (ad === "create_owner_session") {
        return { data: { code: "ocode-123" }, error: null };
      }
      if (ad === "update_store_with_token") {
        mocks.sonStoreKaydi = params.p_store as Record<string, unknown>;
        return { data: null, error: null };
      }
      return { data: null, error: null };
    });

    mocks.createClient.mockReturnValue({
      auth: { getUser: mocks.getUser },
      rpc: mocks.rpc,
      from: (tablo: string) => {
        if (tablo === "stores") return zincir({ data: null, error: null });
        if (tablo === "legal_documents") return zincir({ data: AKTIF_BELGELER, error: null });
        return zincir({ data: null, error: null });
      },
    });
  });

  it("kategori veya sektörel metin olmadan altı temel alanla vitrin oluşturur", async () => {
    const res = await POST(
      istekKur({
        name: "Kuzey Butik",
        whatsapp: "0555 123 45 67",
        address: "Çekmeköy, İstanbul",
        province_name: "İstanbul",
        district_name: "Çekmeköy",
        shelf_image_url: "https://cdn.vixrex.test/kuzey-kapak.jpg",
        privacy_notice_acknowledged: true,
        terms_accepted: true,
        publication_consent_accepted: true,
      })
    );

    expect(res.status).toBe(200);
    expect(mocks.sonStoreKaydi).not.toBeNull();
    const store = mocks.sonStoreKaydi!;
    expect(store.name).toBe("Kuzey Butik");
    expect(store.kategori).toBe("");
    expect(store.description).toBe("");
    expect(store.shelf_image_url).toBe("https://cdn.vixrex.test/kuzey-kapak.jpg");
    expect(store.hero_badge).toBeUndefined();
    expect(store.about_kicker).toBeUndefined();
    expect(store.about_title).toBeUndefined();
    expect(store.corporate_bio).toBeUndefined();
    expect(store.faq_items).toBeUndefined();
    expect(store.about_values).toBeUndefined();
    kaldirilanAlanlariDogrula(store);
  });

  it("esnafin kendi açıklamasını korur ve şablon alanlarını üretmez", async () => {
    const ozelAciklama = "Biz 30 yıllık aile butiğiyiz, sadece pamuklu kumaş satarız.";
    const res = await POST(
      istekKur({
        name: "Özel Butik",
        description: ozelAciklama,
        whatsapp: "0555 123 45 67",
        address: "Kadıköy, İstanbul",
        province_name: "İstanbul",
        district_name: "Kadıköy",
        shelf_image_url: "https://cdn.vixrex.test/ozel-kapak.jpg",
        privacy_notice_acknowledged: true,
        terms_accepted: true,
        publication_consent_accepted: true,
      })
    );

    expect(res.status).toBe(200);
    const store = mocks.sonStoreKaydi!;
    expect(store.description).toBe(ozelAciklama);
    expect(store.hero_badge).toBeUndefined();
    expect(store.about_kicker).toBeUndefined();
    expect(store.about_title).toBeUndefined();
    expect(store.corporate_bio).toBeUndefined();
    expect(store.about_values).toBeUndefined();
    expect(store.faq_items).toBeUndefined();
    kaldirilanAlanlariDogrula(store);
  });
});

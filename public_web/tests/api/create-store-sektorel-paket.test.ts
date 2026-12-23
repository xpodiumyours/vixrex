import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hesaplaMetinKopyaSkoru } from "@/lib/farklilastirmaMotoru";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  adminTaslakSatiri: null as null | Record<string, unknown>,
  adminGuncelleme: null as null | Record<string, unknown>,
  sonStoreKaydi: null as null | Record<string, unknown>,
  olusanStoreKayitlari: [] as Array<Record<string, unknown>>,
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

function butikGovdesi(ek: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: "Kuzey Butik",
    kategori: "Butik",
    whatsapp: "0555 123 45 67",
    address: "Çekmeköy Merkez Caddesi No 12",
    province_name: "İstanbul",
    district_name: "Çekmeköy",
    privacy_notice_acknowledged: true,
    terms_accepted: true,
    publication_consent_accepted: true,
    ...ek,
  };
}

describe("create-store gerçek yerel başlangıç profili", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.adminTaslakSatiri = { draft_data: {} };
    mocks.adminGuncelleme = null;
    mocks.sonStoreKaydi = null;
    mocks.olusanStoreKayitlari = [];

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
        mocks.olusanStoreKayitlari.push(params.p_store as Record<string, unknown>);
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

  it("butik vitrini esnafın gerçek adı, adresi ve ilçesine dayanan profille doğar; eski kopya edebiyatı basılmaz", async () => {
    const res = await POST(istekKur(butikGovdesi()));

    expect(res.status).toBe(200);

    expect(mocks.sonStoreKaydi).not.toBeNull();
    const store = mocks.sonStoreKaydi!;
    expect(store.description).toContain("Kuzey Butik");
    expect(store.description).toContain("Çekmeköy");
    expect(store.description).toContain("Çekmeköy Merkez Caddesi No 12");
    expect(store.description).not.toContain("Sezonun en trend");
    expect(store.description).not.toContain("Modayı kalıplardan");
    expect(store.about_title).not.toBe("Butik Modasında Samimi Dokunuş");
    expect(String(store.corporate_bio)).toContain("Kuzey Butik");
    expect(String(store.corporate_bio)).toContain("Çekmeköy");
    expect(Array.isArray(store.faq_items)).toBe(true);
    const sss = store.faq_items as Array<{ question: string; answer: string }>;
    expect(sss).toHaveLength(4);
    for (const oge of sss) {
      expect(oge.question.trim().endsWith("?")).toBe(true);
      expect(oge.answer).toContain("Çekmeköy");
    }
    expect(Array.isArray(store.about_values)).toBe(true);
    expect((store.about_values as unknown[]).length).toBe(3);
    kaldirilanAlanlariDogrula(store);

    expect(mocks.adminGuncelleme).not.toBeNull();
    const draftData = (mocks.adminGuncelleme as { draft_data: Record<string, unknown> }).draft_data;
    expect(draftData.description).toBe(store.description);
    expect(draftData.about_title).toBe(store.about_title);
    expect(draftData.corporate_bio).toBe(store.corporate_bio);
    expect(draftData.about_values).toEqual(store.about_values);
    expect(draftData.faq_items).toEqual(store.faq_items);
    expect(draftData.privacy_notice_acknowledged).toBe(true);
    kaldirilanAlanlariDogrula(draftData);
  });

  it("esnaf kendi açıklamasını yazdıysa profil onu ezmez", async () => {
    const ozelAciklama = "Biz 30 yıldır pamuklu kumaş satan aile butiğiyiz.";
    const res = await POST(istekKur(butikGovdesi({ description: ozelAciklama })));

    expect(res.status).toBe(200);
    const store = mocks.sonStoreKaydi!;
    expect(store.description).toBe(ozelAciklama);
    expect(String(store.corporate_bio)).toContain("Kuzey Butik");
    expect(Array.isArray(store.faq_items)).toBe(true);
    kaldirilanAlanlariDogrula(store);
  });

  it("kafe vitrini kendi gerçek mağaza adı ve ilçesiyle üretilir, sektör edebiyatı kopyalanmaz", async () => {
    const res = await POST(
      istekKur({
        name: "Moda Kahvecisi",
        kategori: "Kafe & Restoran",
        whatsapp: "0555 123 45 67",
        address: "Moda Caddesi No 7",
        province_name: "İstanbul",
        district_name: "Kadıköy",
        privacy_notice_acknowledged: true,
        terms_accepted: true,
        publication_consent_accepted: true,
      }),
    );

    expect(res.status).toBe(200);
    const store = mocks.sonStoreKaydi!;
    expect(store.description).toContain("Moda Kahvecisi");
    expect(store.description).toContain("Kadıköy");
    expect(store.description).not.toContain("Günün her saatinde taze kahveler");
    expect(store.about_title).not.toBe("Lezzetin ve Sohbetin Buluşma Noktası");
    expect(Array.isArray(store.faq_items)).toBe(true);
    kaldirilanAlanlariDogrula(store);
  });

  it("aynı ilçedeki iki farklı butik birbirinin kopyası olmayan profiller alır", async () => {
    await POST(istekKur(butikGovdesi()));
    await POST(
      istekKur(
        butikGovdesi({
          name: "Bahariye Moda",
          address: "Bahariye Caddesi No 52",
        }),
      ),
    );

    expect(mocks.olusanStoreKayitlari).toHaveLength(2);
    const metin = (kayit: Record<string, unknown>) =>
      `${String(kayit.description)} ${String(kayit.corporate_bio)} ${JSON.stringify(kayit.faq_items)}`;
    const skor = hesaplaMetinKopyaSkoru(
      metin(mocks.olusanStoreKayitlari[0]),
      metin(mocks.olusanStoreKayitlari[1]),
    );
    expect(skor).toBeLessThan(0.45);
    expect(mocks.olusanStoreKayitlari[0].description).not.toBe(
      mocks.olusanStoreKayitlari[1].description,
    );
  });
});

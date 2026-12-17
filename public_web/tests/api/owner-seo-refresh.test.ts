import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { signOwnerSession } from "@/lib/ownerSession";

const h = vi.hoisted(() => {
  const fakeDurum: {
    store: Record<string, unknown> | null;
    products: Array<Record<string, unknown>>;
    draftData: Record<string, unknown>;
    kota: string;
    kotaCagriSayisi: number;
    cerez: string | null;
    applyCalls: Array<{
      fonksiyon: string;
      argumanlar: Record<string, unknown>;
    }>;
  } = {
    store: null,
    products: [],
    draftData: {},
    kota: "izinli",
    kotaCagriSayisi: 0,
    cerez: null,
    applyCalls: [],
  };

  const mockGet = vi.fn(() =>
    fakeDurum.cerez ? { value: fakeDurum.cerez } : undefined,
  );
  const mockBroadcast = vi.fn();
  const mockPriz = vi.fn();
  const mockRevalidatePath = vi.fn();
  const mockVitrinOnbellegi = vi.fn();
  const mockKesfetOnbellegi = vi.fn();
  const mockMerchantSync = vi.fn(async () => ({ attempted: 0, synced: 0 }));

  const urunSorguOlustur = () => {
    const filtreler: Array<{
      alan: string;
      deger: unknown;
    }> = [];
    const builder: Record<string, unknown> = {
      eq: (alan: string, deger: unknown) => {
        filtreler.push({ alan, deger });
        return builder;
      },
      limit: async (sinir: number) => ({
        data: fakeDurum.products
          .filter((urun) =>
            filtreler.every((filtre) => urun[filtre.alan] === filtre.deger),
          )
          .slice(0, sinir)
          .map((urun) => ({ ...urun })),
        error: null,
      }),
    };
    return builder;
  };

  const admin = {
    rpc: async (fonksiyon: string, argumanlar: Record<string, unknown>) => {
      if (fonksiyon === "update_working_draft_field") {
        fakeDurum.applyCalls.push({ fonksiyon, argumanlar });
        fakeDurum.draftData = {
          ...fakeDurum.draftData,
          [String(argumanlar.p_key ?? "")]: argumanlar.p_value,
        };
        return { data: null, error: null };
      }
      if (fonksiyon === "consume_assistant_request") {
        fakeDurum.kotaCagriSayisi += 1;
        if (fakeDurum.kota === "bozuk") {
          return { data: {}, error: null };
        }
        if (fakeDurum.kota === "hata") {
          return { data: null, error: { message: "rpc unavailable" } };
        }
        return {
          data: [
            {
              allowed: fakeDurum.kota === "izinli",
              retry_after_seconds: fakeDurum.kota === "izinli" ? 0 : 3600,
            },
          ],
          error: null,
        };
      }
      void argumanlar;
      return { data: null, error: null };
    },
    from: (tablo: string) => {
      if (tablo === "stores") {
        return {
          select: () => ({
            eq: (_alan: string, deger: unknown) => ({
              maybeSingle: async () => ({
                data:
                  fakeDurum.store && fakeDurum.store.id === deger
                    ? { ...fakeDurum.store }
                    : null,
                error: null,
              }),
            }),
          }),
        };
      }
      if (tablo === "products") {
        return { select: () => urunSorguOlustur() };
      }
      throw new Error(`Beklenmeyen tablo: ${tablo}`);
    },
  };

  const applyRpc = vi.fn(
    async (fonksiyon: string, argumanlar: Record<string, unknown>) => {
      fakeDurum.applyCalls.push({ fonksiyon, argumanlar });
      const degisiklikler = argumanlar.p_changes as
        | Record<string, unknown>
        | undefined;
      if (degisiklikler) {
        fakeDurum.draftData = { ...fakeDurum.draftData, ...degisiklikler };
      }
      return { data: { draft_version: 2 }, error: null };
    },
  );

  return {
    fakeDurum,
    mockGet,
    mockBroadcast,
    mockPriz,
    mockRevalidatePath,
    mockVitrinOnbellegi,
    mockKesfetOnbellegi,
    mockMerchantSync,
    admin,
    applyRpc,
  };
});

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: h.mockGet })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: h.mockRevalidatePath,
  revalidateTag: vi.fn(),
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: vi.fn(() => h.admin),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({ rpc: h.applyRpc })),
}));

vi.mock("@/lib/vitrinSeoPriz", () => ({
  vitrinGoogleSeoPriziniCalistir: h.mockPriz,
  vitrinYayinSonrasiSeoVeMerchantTetikle: vi.fn(async () => null),
}));

vi.mock("@/lib/googleMerchantLocalInventory", () => ({
  hasGoogleMerchantCredentialsFromEnv: vi.fn(() => false),
  syncStorePublishedCatalogToMerchant: h.mockMerchantSync,
}));

vi.mock("@/lib/workingDraftBroadcast", () => ({
  broadcastTaslakGuncellendi: h.mockBroadcast,
}));

vi.mock("@/lib/explore", () => ({
  kesfetOnbelleginiYenile: h.mockKesfetOnbellegi,
}));

vi.mock("@/lib/vitrinYayinDogrula", () => ({
  vitrinOnbelleginiYenile: h.mockVitrinOnbellegi,
}));

import { POST } from "@/app/api/owner-seo-refresh/route";

const STORE_ID = "store-kadikoy-1";
const SLUG = "kadikoy-vitrini";
const SESSION_TOKEN = "a".repeat(64);

function tamMagaza(ek?: Record<string, unknown>): Record<string, unknown> {
  return {
    id: STORE_ID,
    slug: SLUG,
    name: "Kadıköy Vitrini",
    shelf_image_url: "https://cdn.vixrex.com/kapak/vitrin.webp",
    whatsapp: "905321112233",
    province_name: "İstanbul",
    district_name: "Kadıköy",
    address: "Caferağa Mah. Mühürdar Cad. No:42 Kadıköy",
    is_demo: false,
    ...ek,
  };
}

function imzaliCerez(slug: string = SLUG): string {
  vi.stubEnv(
    "OWNER_SESSION_SECRET",
    "a".repeat(32),
  );
  return signOwnerSession(STORE_ID, slug, SESSION_TOKEN);
}

function istekOlustur() {
  return new NextRequest("http://localhost/api/owner-seo-refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug: SLUG, clientId: "istemci-1" }),
  });
}

function sahtePrizSonucu() {
  return {
    magazaAlanlari: ["hero_badge", "corporate_bio", "faq_items"],
    makaleSayisi: 1,
    urunSayisi: 2,
    makaleSlug: "rehber-kadikoy-yeni",
    taslakDegisiklikleri: {
      heroRozet: "Kadıköy Sofra Uzmanı",
      kisaTanitim:
        "Kadıköy Caferağa'da mutfak gereçlerini Anadolu mağazamızda yerinde inceleyip hemen teslim alın.",
      hakkindaUstBaslik: "Kadıköy Mağazamız",
      hakkindaBaslik: "Kadıköy'de Seçkin Mutfak Gereçleri Vitrini",
      hakkindaMetin:
        "İstanbul Kadıköy Caferağa Mahallesi Mühürdar Caddesi üzerinde hizmet veren mağazamız mutfak gereçlerini tek çatı altında buluşturur.\n\nVitrinimizdeki ürünleri mağazamızda yakından inceleyebilir, gelmeden önce WhatsApp hattımızdan güncel stok teyidi alarak ürünlerinizi yerinde kontrol edip teslim alabilirsiniz.",
      faq_items: JSON.stringify([
        {
          id: "oto-sss-1",
          question: "Kadıköy mağazanızda bardak takımı stokta mı?",
          answer:
            "Evet, Kadıköy Caferağa mağazamızda bardak takımlarını yerinde inceleyip teslim alabilirsiniz.",
        },
        {
          id: "oto-sss-2",
          question: "Mağazanıza nasıl ulaşabilirim?",
          answer:
            "Mağazamız Kadıköy Caferağa Mahallesi Mühürdar Caddesi No:42 adresindedir.",
        },
        {
          id: "oto-sss-3",
          question: "Gelmeden önce stok teyidi alabilir miyim?",
          answer:
            "Evet, WhatsApp hattımızdan aradığınız ürünün güncel raf adedini teyit edebilirsiniz.",
        },
      ]),
    },
  };
}

beforeEach(() => {
  h.fakeDurum.store = tamMagaza();
  h.fakeDurum.products = [
    {
      id: "urun-1",
      store_id: STORE_ID,
      is_active: true,
      is_visible: true,
    },
  ];
  h.fakeDurum.draftData = { name: "Kadıköy Vitrini", corporate_bio: "canli-bio" };
  h.fakeDurum.kota = "izinli";
  h.fakeDurum.kotaCagriSayisi = 0;
  h.fakeDurum.cerez = null;
  h.fakeDurum.applyCalls = [];
  h.mockPriz.mockReset();
  h.mockBroadcast.mockClear();
  h.mockMerchantSync.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/owner-seo-refresh", () => {
  it("yetkisiz oturumda 401 döner, kota ve priz hiç çağrılmaz", async () => {
    h.fakeDurum.cerez = null;

    const cevapsiz = await POST(istekOlustur());
    expect(cevapsiz.status).toBe(401);

    h.fakeDurum.cerez = imzaliCerez("baska-vitrin-slugu");
    const slugUyumsuz = await POST(istekOlustur());
    expect(slugUyumsuz.status).toBe(401);

    expect(h.mockPriz).not.toHaveBeenCalled();
    expect(h.fakeDurum.applyCalls).toHaveLength(0);
    expect(h.fakeDurum.kotaCagriSayisi).toBe(0);
  });

  it("günlük 1 yenileme kotası dolunca 429, kota servisi hata verirse 503 fail-closed döner", async () => {
    h.fakeDurum.cerez = imzaliCerez();
    h.fakeDurum.store = tamMagaza({ premium_expires_at: "2099-01-01T00:00:00.000Z" });
    h.fakeDurum.kota = "doldu";

    const doluCevap = await POST(istekOlustur());
    expect(doluCevap.status).toBe(429);
    await expect(doluCevap.json()).resolves.toEqual(
      expect.objectContaining({
        hata: expect.stringContaining("sınırına ulaştın") as string,
      }),
    );
    expect(h.mockPriz).not.toHaveBeenCalled();

    h.fakeDurum.kota = "hata";
    const hataCevap = await POST(istekOlustur());
    expect(hataCevap.status).toBe(503);
    expect(h.mockPriz).not.toHaveBeenCalled();
  });

  it("6 zorunlu alandan biri eksikse veya görünür ürün yoksa 422 açık Türkçe hata döner", async () => {
    h.fakeDurum.cerez = imzaliCerez();
    h.fakeDurum.store = tamMagaza({ whatsapp: "" });

    const eksikCevap = await POST(istekOlustur());
    expect(eksikCevap.status).toBe(422);
    await expect(eksikCevap.json()).resolves.toEqual(
      expect.objectContaining({
        hata: expect.stringContaining("WhatsApp") as string,
      }),
    );
    expect(h.mockPriz).not.toHaveBeenCalled();

    h.fakeDurum.store = tamMagaza();
    h.fakeDurum.products = [];
    const urunsuzCevap = await POST(istekOlustur());
    expect(urunsuzCevap.status).toBe(422);
    await expect(urunsuzCevap.json()).resolves.toEqual(
      expect.objectContaining({
        hata: expect.stringContaining("ürün") as string,
      }),
    );
    expect(h.mockPriz).not.toHaveBeenCalled();
  });

  it("demo vitrinde 403 döner", async () => {
    h.fakeDurum.cerez = imzaliCerez();
    h.fakeDurum.store = tamMagaza({ is_demo: true });

    const cevap = await POST(istekOlustur());
    expect(cevap.status).toBe(403);
    expect(h.mockPriz).not.toHaveBeenCalled();
  });

  it("bozuk kota RPC şekli { data: {}, error: null } gelirse 503 fail-closed döner ve priz çağrılmaz", async () => {
    h.fakeDurum.cerez = imzaliCerez();
    h.fakeDurum.store = tamMagaza({ premium_expires_at: "2099-01-01T00:00:00.000Z" });
    h.fakeDurum.kota = "bozuk";

    const cevap = await POST(istekOlustur());
    expect(cevap.status).toBe(503);
    expect(h.fakeDurum.kotaCagriSayisi).toBe(1);
    expect(h.mockPriz).not.toHaveBeenCalled();
  });

  it("ürün var ama is_visible false ise 422 döner ve kota yanmaz", async () => {
    h.fakeDurum.cerez = imzaliCerez();
    h.fakeDurum.products = [
      { id: "urun-gizli", store_id: STORE_ID, is_active: true, is_visible: false },
    ];

    const cevap = await POST(istekOlustur());
    expect(cevap.status).toBe(422);
    await expect(cevap.json()).resolves.toEqual(
      expect.objectContaining({
        hata: expect.stringContaining("ürün") as string,
      }),
    );
    expect(h.fakeDurum.kotaCagriSayisi).toBe(0);
    expect(h.mockPriz).not.toHaveBeenCalled();
  });

  it("403/422 dönen isteklerde consume_assistant_request çağrılmaz, kota yanmaz", async () => {
    h.fakeDurum.cerez = imzaliCerez();

    h.fakeDurum.store = tamMagaza({ is_demo: true });
    h.fakeDurum.kotaCagriSayisi = 0;
    const demoCevap = await POST(istekOlustur());
    expect(demoCevap.status).toBe(403);
    expect(h.fakeDurum.kotaCagriSayisi).toBe(0);

    h.fakeDurum.store = tamMagaza({ whatsapp: "" });
    h.fakeDurum.kotaCagriSayisi = 0;
    const eksikCevap = await POST(istekOlustur());
    expect(eksikCevap.status).toBe(422);
    expect(h.fakeDurum.kotaCagriSayisi).toBe(0);

    h.fakeDurum.store = tamMagaza();
    h.fakeDurum.products = [];
    h.fakeDurum.kotaCagriSayisi = 0;
    const urunsuzCevap = await POST(istekOlustur());
    expect(urunsuzCevap.status).toBe(422);
    expect(h.fakeDurum.kotaCagriSayisi).toBe(0);

    expect(h.mockPriz).not.toHaveBeenCalled();
  });

  it("canlı corporate_bio ezilmeden taslak alanlarını apply_working_draft_command ile store_working_drafts üzerine yazar", async () => {
    const canliBio =
      "Esnafın canlıda duran kendi özel mağaza tanıtımı kesinlikle korunmalıdır.";
    h.fakeDurum.cerez = imzaliCerez();
    h.fakeDurum.store = tamMagaza({ corporate_bio: canliBio, premium_expires_at: "2099-01-01T00:00:00.000Z" });
    h.fakeDurum.draftData = { name: "Kadıköy Vitrini", corporate_bio: canliBio };
    const prizSonucu = sahtePrizSonucu();
    h.mockPriz.mockResolvedValue(prizSonucu);

    const cevap = await POST(istekOlustur());

    expect(cevap.status).toBe(200);
    const govde = (await cevap.json()) as {
      tamam: boolean;
      slug: string;
      taslakAlanlari: string[];
      urunSeoSayisi: number;
      makaleSlug: string | null;
    };
    expect(govde.tamam).toBe(true);
    expect(govde.slug).toBe(SLUG);
    expect(govde.urunSeoSayisi).toBe(2);
    expect(govde.makaleSlug).toBe("rehber-kadikoy-yeni");
    expect(govde.taslakAlanlari).toEqual(
      expect.arrayContaining([
        "hero_badge",
        "description",
        "about_kicker",
        "about_title",
        "corporate_bio",
        "faq_items",
      ]),
    );

    expect(h.mockPriz).toHaveBeenCalledWith(
      h.admin,
      STORE_ID,
      { uygulamaModu: "taslak_yenile" },
    );

    expect(h.fakeDurum.store?.corporate_bio).toBe(canliBio);
    expect(h.fakeDurum.draftData.corporate_bio).toBe(
      prizSonucu.taslakDegisiklikleri.hakkindaMetin,
    );
    expect(h.fakeDurum.draftData.hero_badge).toBe("Kadıköy Sofra Uzmanı");
    const taslakFaq = h.fakeDurum.draftData.faq_items as Array<{
      id: string;
    }>;
    expect(taslakFaq.map((oge) => oge.id)).toEqual([
      "oto-sss-1",
      "oto-sss-2",
      "oto-sss-3",
    ]);

    expect(h.fakeDurum.applyCalls).toHaveLength(2);
    expect(h.fakeDurum.kotaCagriSayisi).toBe(2);
    const komutIndeksi = h.fakeDurum.applyCalls.findIndex(
      (cagri) => cagri.fonksiyon === "apply_working_draft_command",
    );
    const faqIndeksi = h.fakeDurum.applyCalls.findIndex(
      (cagri) => cagri.fonksiyon === "update_working_draft_field",
    );
    expect(komutIndeksi).toBeGreaterThanOrEqual(0);
    expect(faqIndeksi).toBeGreaterThan(komutIndeksi);
    const faqCagrisi = h.fakeDurum.applyCalls.find(
      (cagri) => cagri.fonksiyon === "update_working_draft_field",
    );
    expect(faqCagrisi?.argumanlar.p_key).toBe("faq_items");
    expect(
      (faqCagrisi?.argumanlar.p_value as Array<{ id: string }>).map(
        (oge) => oge.id,
      ),
    ).toEqual(["oto-sss-1", "oto-sss-2", "oto-sss-3"]);
    const komutCagrisi = h.fakeDurum.applyCalls.find(
      (cagri) => cagri.fonksiyon === "apply_working_draft_command",
    );
    expect(komutCagrisi).toBeDefined();
    const gonderilenArgumanlar = komutCagrisi?.argumanlar as {
      p_session_token: string;
      p_changes: Record<string, unknown>;
    };
    expect(gonderilenArgumanlar.p_session_token).toBe(SESSION_TOKEN);
    expect(Object.keys(gonderilenArgumanlar.p_changes)).not.toContain(
      "heroRozet",
    );
    expect(Object.keys(gonderilenArgumanlar.p_changes)).toContain(
      "hero_badge",
    );
    expect(Object.keys(gonderilenArgumanlar.p_changes)).not.toContain(
      "faq_items",
    );
    expect(h.mockBroadcast).toHaveBeenCalledWith(SLUG, "istemci-1");
  });
});

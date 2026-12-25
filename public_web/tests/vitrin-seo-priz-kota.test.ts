import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
  revalidatePath: vi.fn(),
  kesfetOnbelleginiYenile: vi.fn(),
  vitrinOnbelleginiYenile: vi.fn(),
  syncStorePublishedCatalogToMerchant: vi.fn(),
  hasGoogleMerchantCredentialsFromEnv: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

vi.mock("@/lib/explore", () => ({
  kesfetOnbelleginiYenile: mocks.kesfetOnbelleginiYenile,
}));

vi.mock("@/lib/vitrinYayinDogrula", () => ({
  vitrinOnbelleginiYenile: mocks.vitrinOnbelleginiYenile,
}));

vi.mock("@/lib/googleMerchantLocalInventory", () => ({
  hasGoogleMerchantCredentialsFromEnv: mocks.hasGoogleMerchantCredentialsFromEnv,
  syncStorePublishedCatalogToMerchant: mocks.syncStorePublishedCatalogToMerchant,
}));

vi.mock("@/lib/faturaPrizAyarlari", () => ({
  geminiPrizAnahtari: () => "",
}));

import { vitrinYayinSonrasiSeoVeMerchantTetikle } from "@/lib/vitrinSeoPriz";

function adminKur(opts: { premium_expires_at?: string | null; faq_items?: unknown; rpcAllowed?: boolean; rpcError?: unknown }) {
  const rpc = vi.fn(async (_name?: string, _args?: Record<string, unknown>): Promise<{ data: unknown; error: unknown }> => ({
    data: [{ allowed: opts.rpcAllowed ?? true }],
    error: opts.rpcError ?? null,
  }));
  const admin = {
    rpc,
    from: (tablo: string) => {
      const z: Record<string, unknown> = {};
      z.select = () => z;
      z.eq = () => z;
      z.is = () => z;
      z.order = () => z;
      z.limit = () => z;
      z.maybeSingle = async () => {
        if (tablo === "stores") {
          return {
            data: {
              id: "store-1",
              slug: "dukkan",
              name: "Dükkan",
              shelf_image_url: "https://cdn.vixrex.com/kapak/dukkan.webp",
              whatsapp: "905321112233",
              province_name: "İstanbul",
              district_name: "Kadıköy",
              address: "Caferağa Mah. Mühürdar Cad. No:1",
              is_published: true,
              is_demo: false,
              created_at: new Date().toISOString(),
              trial_started_at: new Date().toISOString(),
              premium_expires_at: Object.prototype.hasOwnProperty.call(opts, "premium_expires_at") ? opts.premium_expires_at : null,
              faq_items: Object.prototype.hasOwnProperty.call(opts, "faq_items") ? opts.faq_items : [],
            },
            error: null,
          };
        }
        return { data: null, error: null };
      };
      z.then = (basari: never, hata: never) => {
        if (tablo === "products") {
          return Promise.resolve({
            data: [
              {
                id: "urun-1",
                slug: "urun-1",
                name: "Kadıköy Cam Bardak",
                brand: "Paşabahçe",
                description: "Kadıköy mağaza rafında yerinde incelenebilir cam bardak.",
                price_text: "100 TL",
                currency: "TRY",
                image_urls: ["https://cdn.vixrex.com/urun/urun-1.webp"],
                seo_title: null,
                seo_description: null,
                source_type: "invoice",
                fatura_kanit: {},
                variants: [],
                stock_quantity: 3,
                stock_status: "in_stock",
                is_active: true,
                is_visible: true,
                sort_order: 1,
              },
            ],
            error: null,
          }).then(basari, hata);
        }
        return Promise.resolve({ data: [], error: null }).then(basari, hata);
      };
      return z;
    },
  };
  return { admin, rpc };
}

describe("vitrinYayinSonrasiSeoVeMerchantTetikle kota vanasi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hasGoogleMerchantCredentialsFromEnv.mockReturnValue(false);
    mocks.syncStorePublishedCatalogToMerchant.mockResolvedValue(undefined);
  });

  it("aktif tanisma vitrininde oto-sss isareti olsa bile kota uygunsa AI yenileme yoluna girer", async () => {
    const { admin, rpc } = adminKur({
      premium_expires_at: null,
      faq_items: [{ id: "oto-sss-1", question: "Soru", answer: "Cevap" }],
    });
    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({ storeId: "store-1", slug: "dukkan", admin: admin as never });
    expect(sonuc).toBeNull();
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "vitrin_seo_oto_gunluk:store-1",
      p_max_requests: 2,
      p_window_seconds: 86_400,
    }));
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "vitrin_seo_oto_30gun:store-1",
      p_max_requests: 2,
      p_window_seconds: 2_592_000,
    }));
  });

  it("suresi dolmus premium vitrinde oto-sss isareti varsa AI yenilemeyi atlar", async () => {
    const { admin, rpc } = adminKur({
      premium_expires_at: "2000-01-01T00:00:00.000Z",
      faq_items: [{ id: "oto-sss-2", question: "Soru", answer: "Cevap" }],
    });
    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({ storeId: "store-1", slug: "dukkan", admin: admin as never });
    expect(sonuc).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("aktif tanisma vitrininde oto-sss yoksa AI yenileme yoluna girer", async () => {
    const { admin, rpc } = adminKur({
      premium_expires_at: null,
      faq_items: [],
    });
    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({ storeId: "store-1", slug: "dukkan", admin: admin as never });
    expect(sonuc).toBeNull();
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "vitrin_seo_oto_gunluk:store-1",
      p_max_requests: 2,
      p_window_seconds: 86_400,
    }));
  });

  it("premium vitrinde gunluk 1 kota dolunca AI yenilemeyi atlar", async () => {
    const { admin, rpc } = adminKur({
      premium_expires_at: "2099-01-01T00:00:00.000Z",
      faq_items: [],
      rpcAllowed: false,
    });
    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({ storeId: "store-1", slug: "dukkan", admin: admin as never });
    expect(sonuc).toBeNull();
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "vitrin_seo_oto_gunluk:store-1",
      p_max_requests: 1,
      p_window_seconds: 86_400,
    }));
  });

  it("ucretsiz tanisma vitrininde gunluk kota doluysa AI cagrisi yapilmaz ve null doner", async () => {
    mocks.hasGoogleMerchantCredentialsFromEnv.mockReturnValue(true);
    const { admin, rpc } = adminKur({
      premium_expires_at: null,
      faq_items: [],
      rpcAllowed: false,
    });
    const fetcher = vi.fn();
    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({
      storeId: "store-1",
      slug: "dukkan",
      syncFullMerchantCatalog: true,
      admin: admin as never,
      fetcher: fetcher as never,
    });
    expect(sonuc).toBeNull();
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "vitrin_seo_oto_gunluk:store-1",
      p_max_requests: 2,
      p_window_seconds: 86_400,
    }));
    expect(fetcher).not.toHaveBeenCalled();
    expect(mocks.syncStorePublishedCatalogToMerchant).toHaveBeenCalledWith(admin, "store-1");
  });

  it("ucretsiz tanisma vitrininde kota RPC hatasinda fail-closed null doner", async () => {
    const { admin, rpc } = adminKur({
      premium_expires_at: null,
      faq_items: [],
      rpcError: { message: "rpc failed" },
    });
    const fetcher = vi.fn();
    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({
      storeId: "store-1",
      slug: "dukkan",
      admin: admin as never,
      fetcher: fetcher as never,
    });
    expect(sonuc).toBeNull();
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "vitrin_seo_oto_gunluk:store-1",
      p_max_requests: 2,
      p_window_seconds: 86_400,
    }));
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("iki kota da tuketildikten sonra sonuc null donerse iki kota da iade edilir", async () => {
    const { admin, rpc } = adminKur({
      premium_expires_at: null,
      faq_items: [],
    });
    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({ storeId: "store-1", slug: "dukkan", admin: admin as never });
    expect(sonuc).toBeNull();
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "vitrin_seo_oto_gunluk:store-1",
    }));
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "vitrin_seo_oto_30gun:store-1",
    }));
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "vitrin_seo_oto_gunluk:store-1",
      p_key: "",
      p_window_seconds: 86_400,
    });
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "vitrin_seo_oto_30gun:store-1",
      p_key: "",
      p_window_seconds: 2_592_000,
    });
  });

  it("negatif: gunluk kota doluysa hicbir kota tuketilmedigi icin iade yapilmaz", async () => {
    const { admin, rpc } = adminKur({
      premium_expires_at: null,
      faq_items: [],
      rpcAllowed: false,
    });
    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({ storeId: "store-1", slug: "dukkan", admin: admin as never });
    expect(sonuc).toBeNull();
    expect(rpc).not.toHaveBeenCalledWith("refund_assistant_request", expect.anything());
  });

  it("30 gunluk kota doluysa tuketilen gunluk kota iade edilir, 30 gunluk kota iade edilmez", async () => {
    const { admin, rpc } = adminKur({
      premium_expires_at: null,
      faq_items: [],
    });
    rpc.mockImplementation(async (name?: string, args?: Record<string, unknown>) => {
      if (name === "consume_assistant_request") {
        const anahtar = typeof args?.p_client_key === "string" ? args.p_client_key : "";
        const doluMu = anahtar.startsWith("vitrin_seo_oto_30gun:");
        return { data: [{ allowed: !doluMu }], error: null };
      }
      return { data: null, error: null };
    });
    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({ storeId: "store-1", slug: "dukkan", admin: admin as never });
    expect(sonuc).toBeNull();
    expect(rpc).toHaveBeenCalledWith("refund_assistant_request", {
      p_scope: "vitrin_seo_oto_gunluk:store-1",
      p_key: "",
      p_window_seconds: 86_400,
    });
    expect(rpc).not.toHaveBeenCalledWith("refund_assistant_request", expect.objectContaining({
      p_scope: "vitrin_seo_oto_30gun:store-1",
    }));
  });
});

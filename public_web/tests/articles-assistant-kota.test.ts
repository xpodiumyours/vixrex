import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
  sahipDogrula: vi.fn(),
  blogSeoAnalizi: vi.fn(),
  blogYayinEngelleri: vi.fn(),
  blogSlugUret: vi.fn(),
  blogKonulariUret: vi.fn(),
  blogTaslagiUret: vi.fn(),
  tazelemeGerektirenler: vi.fn(),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

vi.mock("@/lib/ownerGuard", () => ({
  sahipDogrula: mocks.sahipDogrula,
}));

vi.mock("@/lib/blogSeo", () => ({
  blogSeoAnalizi: mocks.blogSeoAnalizi,
  blogYayinEngelleri: mocks.blogYayinEngelleri,
}));

vi.mock("@/lib/blogSlug", () => ({
  blogSlugUret: mocks.blogSlugUret,
}));

vi.mock("@/lib/blogAsistan", () => ({
  blogKonulariUret: mocks.blogKonulariUret,
  blogTaslagiUret: mocks.blogTaslagiUret,
  tazelemeGerektirenler: mocks.tazelemeGerektirenler,
}));

import { GET, POST } from "@/app/api/articles/assistant/route";

function adminKur(opts: { premium_expires_at?: string | null; rpcIzinleri?: boolean[]; rpcHata?: boolean }) {
  let rpcSayac = 0;
  const rpc = vi.fn(async () => {
    if (opts.rpcHata) return { data: null, error: { message: "rpc_fail" } };
    const izin = (opts.rpcIzinleri ?? [true, true, true])[rpcSayac] ?? true;
    rpcSayac += 1;
    return { data: [{ allowed: izin }], error: null };
  });
  const admin = {
    rpc,
    from: (tablo: string) => {
      const z: Record<string, unknown> = {};
      z.select = () => z;
      z.eq = () => z;
      z.in = () => z;
      z.limit = () => z;
      z.maybeSingle = async () => {
        if (tablo === "stores") {
          return {
            data: {
              id: "store-1",
              slug: "dukkan",
              name: "Dukkan",
              kategori: "Giyim",
              business_type: "Giyim",
              province_name: "Istanbul",
              district_name: "Kadikoy",
              address: "Moda",
              working_hours: "09-18",
              whatsapp: "905551112233",
              premium_expires_at: Object.prototype.hasOwnProperty.call(opts, "premium_expires_at") ? opts.premium_expires_at : "2099-01-01T00:00:00.000Z",
            },
            error: null,
          };
        }
        return { data: null, error: null };
      };
      z.then = (basari: never, hata: never) => {
        if (tablo === "products") return Promise.resolve({ data: [], error: null }).then(basari, hata);
        if (tablo === "store_articles") return Promise.resolve({ data: [], error: null }).then(basari, hata);
        return Promise.resolve({ data: [], error: null }).then(basari, hata);
      };
      z.insert = async () => ({ error: null });
      return z;
    },
  };
  mocks.getSupabaseAdmin.mockReturnValue(admin);
  return { rpc };
}

describe("articles assistant kota vanasi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sahipDogrula.mockResolvedValue({ ok: true, storeId: "store-1" });
    mocks.blogKonulariUret.mockResolvedValue([{ baslik: "Konu" }]);
    mocks.tazelemeGerektirenler.mockReturnValue([]);
    mocks.blogTaslagiUret.mockResolvedValue({
      baslik: "Baslik",
      ozet: "Ozet",
      icerik: "Icerik",
      tur: "rehber",
      hedefKonu: "konu",
      hedefSehir: "Kadikoy",
      notlar: [],
    });
    mocks.blogSeoAnalizi.mockReturnValue({ score: 90, recommendations: [] });
    mocks.blogYayinEngelleri.mockReturnValue([]);
    mocks.blogSlugUret.mockReturnValue("baslik");
  });

  it("premium olmayan vitrinde GET 403 doner", async () => {
    adminKur({ premium_expires_at: null });
    const cevap = await GET(new NextRequest("http://localhost/api/articles/assistant?slug=dukkan"));
    expect(cevap.status).toBe(403);
    const govde = await cevap.json();
    expect(String(govde.hata)).toContain("aktif üyelik");
  });

  it("suresi dolmus premium vitrinde GET 403 doner", async () => {
    adminKur({ premium_expires_at: "2000-01-01T00:00:00.000Z" });
    const cevap = await GET(new NextRequest("http://localhost/api/articles/assistant?slug=dukkan"));
    expect(cevap.status).toBe(403);
  });

  it("premium vitrinde GET gunluk 3 kota dolunca 429 doner", async () => {
    const { rpc } = adminKur({ premium_expires_at: "2099-01-01T00:00:00.000Z", rpcIzinleri: [false] });
    const cevap = await GET(new NextRequest("http://localhost/api/articles/assistant?slug=dukkan"));
    expect(cevap.status).toBe(429);
    const govde = await cevap.json();
    expect(String(govde.hata)).toContain("3/gün");
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "articles_assistant_get:1d:dukkan",
      p_max_requests: 3,
      p_window_seconds: 86_400,
    }));
  });

  it("premium vitrinde GET kota uygunsa 200 doner", async () => {
    adminKur({ premium_expires_at: "2099-01-01T00:00:00.000Z", rpcIzinleri: [true] });
    const cevap = await GET(new NextRequest("http://localhost/api/articles/assistant?slug=dukkan"));
    expect(cevap.status).toBe(200);
    const govde = await cevap.json();
    expect(govde.tamam).toBe(true);
    expect(govde.kullanimOzeti).toBeUndefined();
    expect(mocks.blogKonulariUret).toHaveBeenCalledWith(
      expect.objectContaining({ storeId: "store-1", slug: "dukkan" }),
      expect.objectContaining({ storeId: "store-1" }),
    );
  });

  it("premium olmayan vitrinde POST 403 doner", async () => {
    adminKur({ premium_expires_at: null });
    const cevap = await POST(new NextRequest("http://localhost/api/articles/assistant", {
      method: "POST",
      body: JSON.stringify({ slug: "dukkan", konu: "test" }),
      headers: { "content-type": "application/json" },
    }));
    expect(cevap.status).toBe(403);
  });

  it("premium vitrinde POST gunluk 2 kota dolunca 429 doner", async () => {
    const { rpc } = adminKur({ premium_expires_at: "2099-01-01T00:00:00.000Z", rpcIzinleri: [false] });
    const cevap = await POST(new NextRequest("http://localhost/api/articles/assistant", {
      method: "POST",
      body: JSON.stringify({ slug: "dukkan", konu: "test" }),
      headers: { "content-type": "application/json" },
    }));
    expect(cevap.status).toBe(429);
    const govde = await cevap.json();
    expect(String(govde.hata)).toContain("2/gün");
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "articles_assistant_post:1d:dukkan",
      p_max_requests: 2,
      p_window_seconds: 86_400,
    }));
  });

  it("premium vitrinde POST 30 gunluk 6 kota dolunca 429 doner", async () => {
    const { rpc } = adminKur({ premium_expires_at: "2099-01-01T00:00:00.000Z", rpcIzinleri: [true, false] });
    const cevap = await POST(new NextRequest("http://localhost/api/articles/assistant", {
      method: "POST",
      body: JSON.stringify({ slug: "dukkan", konu: "test" }),
      headers: { "content-type": "application/json" },
    }));
    expect(cevap.status).toBe(429);
    const govde = await cevap.json();
    expect(String(govde.hata)).toContain("6/30 gün");
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_client_key: "articles_assistant_post:30d:dukkan",
      p_max_requests: 6,
      p_window_seconds: 2_592_000,
    }));
  });

  it("premium vitrinde POST kota uygunsa taslak uretir", async () => {
    const { rpc } = adminKur({ premium_expires_at: "2099-01-01T00:00:00.000Z", rpcIzinleri: [true, true] });
    const cevap = await POST(new NextRequest("http://localhost/api/articles/assistant", {
      method: "POST",
      body: JSON.stringify({ slug: "dukkan", konu: "test" }),
      headers: { "content-type": "application/json" },
    }));
    expect(cevap.status).toBe(200);
    const govde = await cevap.json();
    expect(govde.tamam).toBe(true);
    expect(govde.kullanimOzeti).toBeUndefined();
    expect(mocks.blogTaslagiUret).toHaveBeenCalledWith(
      expect.objectContaining({ storeId: "store-1", slug: "dukkan" }),
      "test",
      expect.objectContaining({ storeId: "store-1" }),
    );
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_max_requests: 2,
      p_window_seconds: 86_400,
    }));
    expect(rpc).toHaveBeenCalledWith("consume_assistant_request", expect.objectContaining({
      p_max_requests: 6,
      p_window_seconds: 2_592_000,
    }));
  });
});

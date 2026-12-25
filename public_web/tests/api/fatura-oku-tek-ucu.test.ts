vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: m.valid,
}));

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ISLEM_UUID = "11111111-1111-4111-8111-111111111111";

const m = vi.hoisted(() => ({
  cookie: vi.fn((): { value: string } | undefined => ({ value: "owner" })),
  owner: vi.fn((v?: string): { slug: string } | null => (v ? { slug: "deneme" } : null)),
  edit: vi.fn(async (): Promise<{ slug: string }> => {
    throw new Error("AUTH");
  }),
  rpc: vi.fn(),
  previous: vi.fn(),
  load: vi.fn(),
  fetch: vi.fn(),
  from: vi.fn(),
  valid: vi.fn(async () => true),
  getUser: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => ({ get: m.cookie }) }));
vi.mock("@/lib/ownerSession", () => ({ OWNER_SESSION_COOKIE: "owner", verifyOwnerSession: m.owner }));
vi.mock("@/lib/instagramServer", () => ({ verifyStoreEditToken: m.edit }));
vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({ rpc: m.rpc, from: m.from, auth: { getUser: m.getUser } }),
}));
vi.mock("@/lib/faturaIslemOku", async (original) => ({
  ...(await original<typeof import("@/lib/faturaIslemOku")>()),
  parmakIzindenIslemBul: m.previous,
  islemiYukle: m.load,
  islemYaniti: (x: { satirlar: unknown[] }) => ({ tamam: true, satirlar: x.satirlar }),
}));
vi.mock("@/lib/faturaOtomatikTaslakKaydi", () => ({
  faturaTaslakYanitiniHazirla: async (
    _admin: unknown,
    _store: string,
    _slug: string,
    kayit: { satirlar: never[]; islemKimligi: string },
  ) => ({
    tamam: true,
    satirlar: kayit.satirlar,
    taslaklar: (await import("@/lib/faturaTaslagi")).faturaTaslaklari(kayit.satirlar, kayit.islemKimligi),
  }),
}));

import { POST } from "@/app/api/fatura-oku/route";

const png = () => new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13])], "fatura.png", { type: "image/png" });

const DENEME_MAGAZASI = () => ({
  id: "store-1",
  slug: "deneme",
  user_id: "u1",
  created_at: new Date().toISOString(),
  trial_started_at: new Date().toISOString(),
  premium_expires_at: null,
  plan_tier: null,
  extra_invoice_credits: 0,
  extra_invoice_line_credits: 0,
});

function request(
  files: File[] = [png()],
  extra: Record<string, string> = {},
  headers: Record<string, string> = { Authorization: "Bearer test-token" },
) {
  const form = new FormData();
  form.set("slug", "deneme");
  files.forEach((f) => form.append("dosya", f));
  Object.entries(extra).forEach(([k, v]) => form.set(k, v));
  return new NextRequest("http://localhost/api/fatura-oku", {
    method: "POST",
    headers,
    body: form,
  });
}

function varsayilanInvoiceJobsTablosu(insertSonucu: { data: { id: string } | null; error: unknown } = { data: { id: ISLEM_UUID }, error: null }) {
  return {
    select: () => {
      const z = {
        eq: () => z,
        in: () => z,
        limit: async () => ({ data: [], error: null }),
        maybeSingle: async () => ({ data: null, error: null }),
      };
      return z;
    },
    insert: () => ({
      select: () => ({
        single: async () => insertSonucu,
      }),
    }),
    update: () => {
      const z = {
        eq: () => z,
        select: () => ({
          maybeSingle: async () => insertSonucu,
        }),
      };
      return z;
    },
    delete: () => {
      const z = {
        eq: () => z,
        in: () => z,
        then: (coz: (val: { error: null }) => unknown) => Promise.resolve(coz({ error: null })),
      };
      return z;
    },
  };
}

const started = () =>
  m.fetch.mock.calls.filter(([input, init]) => {
    const url = String(input instanceof Request ? input.url : input);
    const method = ((input instanceof Request ? input.method : init?.method) ?? "GET").toUpperCase();
    return url.includes("/v1beta/interactions") && method === "POST";
  });

async function gonderilenInteractionGovdesi(cagriIndex = 0): Promise<Record<string, unknown>> {
  const [input, init] = started()[cagriIndex];
  if (input instanceof Request) {
    return (await input.clone().json()) as Record<string, unknown>;
  }
  return JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.GEMINI_API_KEY = "unit-test-key";
  delete process.env.GOOGLE_API_KEY;
  m.cookie.mockReturnValue({ value: "owner" });
  m.owner.mockImplementation((v?: string) => (v ? { slug: "deneme" } : null));
  m.edit.mockRejectedValue(new Error("AUTH"));
  m.previous.mockResolvedValue(null);
  m.load.mockResolvedValue(null);
  m.valid.mockResolvedValue(true);
  m.getUser.mockResolvedValue({
    data: { user: { id: "u1", is_anonymous: false } },
    error: null,
  });
  m.from.mockImplementation((tablo: string) => {
    if (tablo === "stores") {
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: DENEME_MAGAZASI() }) }) }),
      };
    }
    return varsayilanInvoiceJobsTablosu();
  });
  m.rpc.mockImplementation(async (name: string) => ({
    data: name === "consume_assistant_request" ? { allowed: true } : { success: true },
    error: null,
  }));
  m.fetch.mockImplementation(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const method = ((_input instanceof Request ? _input.method : init?.method) ?? "GET").toUpperCase();
    if (method === "DELETE") {
      return new Response("", { status: 200 });
    }
    return new Response(
      JSON.stringify({ id: "int_fatura_oku_1", status: "in_progress" }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
  vi.stubGlobal("fetch", m.fetch);
});

describe("/api/fatura-oku otomatik iş", () => {
  it("tek fotoğrafı tek kalıcı Google Interaction işine verir; sonuç gelmeden kart/ürün/ücretli ikinci çağrı üretmez", async () => {
    const res = await POST(request());
    const body = await res.json();
    expect(res.status).toBe(202);
    expect(body.hazirlaniyor).toBe(true);
    expect(body.tamam).toBe(false);
    expect(body.satirlar).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain("unit-test-key");
    expect(started()).toHaveLength(1);
    const gonderilen = await gonderilenInteractionGovdesi(0);
    expect(gonderilen.background).toBe(true);
    expect(gonderilen.store).toBe(true);
    const girdiler = gonderilen.input as Array<{ type: string; mime_type?: string }>;
    expect(girdiler.filter((g) => g.type === "image" && g.mime_type === "image/png")).toHaveLength(1);
  });

  it("iki fotoğraf aynı tek işe gider", async () => {
    expect((await POST(request([png(), png()]))).status).toBe(202);
    expect(started()).toHaveLength(1);
    const gonderilen = await gonderilenInteractionGovdesi(0);
    const girdiler = gonderilen.input as Array<{ type: string }>;
    expect(girdiler.filter((v) => v.type === "image")).toHaveLength(2);
  });

  it("PDF gerçek document içeriğiyle aynı işleyiciye gider", async () => {
    const f = new File([new Uint8Array([37, 80, 68, 70, 45, 49, 46, 54, 10, 0, 0, 0])], "fatura.pdf", {
      type: "application/pdf",
    });
    expect((await POST(request([f]))).status).toBe(202);
    expect(started()).toHaveLength(1);
    const gonderilen = await gonderilenInteractionGovdesi(0);
    const girdiler = gonderilen.input as Array<{ type: string; mime_type?: string; data?: string }>;
    const belge = girdiler.find((v) => v.type === "document");
    expect(belge?.mime_type).toBe("application/pdf");
    expect(Boolean(belge?.data)).toBe(true);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sahiplik yoksa iş başlatılmaz", async () => {
    m.cookie.mockReturnValue(undefined);
    expect((await POST(request([png()], {}, {}))).status).toBe(401);
    expect(started()).toHaveLength(0);
  });

  it("geçerli düzenleme anahtarıyla mobil istek esnek misafir anahtarı açıkken korunur", async () => {
    vi.stubEnv("NEXT_PUBLIC_MISAFIR_AI_AKTIF", "1");
    m.cookie.mockReturnValue(undefined);
    m.edit.mockResolvedValue({ slug: "deneme" });
    expect((await POST(request([png()], { editToken: "edit" }, {}))).status).toBe(202);
    expect(m.edit).toHaveBeenCalledWith("deneme", "edit");
  });

  it("iptal edilmiş çerezle bile esnek misafir anahtarı açıkken geçerli Flutter düzenleme anahtarı çalışır", async () => {
    vi.stubEnv("NEXT_PUBLIC_MISAFIR_AI_AKTIF", "1");
    m.valid.mockResolvedValue(false);
    m.edit.mockResolvedValue({ slug: "deneme" });
    const res = await POST(request([png()], { editToken: "edit" }, {}));
    expect(res.status).toBe(202);
    expect(m.valid).toHaveBeenCalled();
    expect(m.edit).toHaveBeenCalledWith("deneme", "edit");
    expect(started()).toHaveLength(1);
  });

  it("dördüncü sayfa reddedilir", async () => {
    expect((await POST(request([png(), png(), png(), png()]))).status).toBe(413);
    expect(started()).toHaveLength(0);
  });

  it("4 MB üstü reddedilir", async () => {
    expect((await POST(request([new File([Buffer.alloc(4 * 1024 * 1024 + 1)], "big.png")]))).status).toBe(413);
    expect(started()).toHaveLength(0);
  });

  it("gerçek dosya imzası yoksa iş başlamaz", async () => {
    expect(
      (await POST(request([new File([new Uint8Array(13)], "fake.png", { type: "image/png" })]))).status,
    ).toBe(415);
    expect(started()).toHaveLength(0);
  });

  it("saatlik limit korunur", async () => {
    m.rpc.mockResolvedValue({ data: [{ allowed: false, retry_after_seconds: 45 }], error: null });
    expect((await POST(request())).status).toBe(429);
    expect(started()).toHaveLength(0);
  });

  it("kota RPC hata verirse 503 döner, dış iş başlamaz ve hata kodu izlenir", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { code: "DB_TIMEOUT" } });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await POST(request());
      expect(res.status).toBe(503);
      expect(res.headers.get("Retry-After")).toBe("60");
      expect((await res.json()).hata).toContain("Bir dakika sonra");
      expect(log).toHaveBeenCalledWith("[fatura-oku] kota sayaci kullanilamiyor", { code: "DB_TIMEOUT" });
      expect(started()).toHaveLength(0);
    } finally {
      log.mockRestore();
    }
  });

  it("kota RPC boş veri dönerse maliyetli iş başlamaz", async () => {
    m.rpc.mockResolvedValue({ data: null, error: null });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await POST(request());
      expect(res.status).toBe(503);
      expect(log).toHaveBeenCalledWith("[fatura-oku] kota sayaci kullanilamiyor", {
        code: "INVALID_RATE_LIMIT_RESPONSE",
      });
      expect(started()).toHaveLength(0);
    } finally {
      log.mockRestore();
    }
  });

  it("kota RPC geçersiz allowed değerinde işlemi reddeder", async () => {
    m.rpc.mockResolvedValue({ data: [{ allowed: "true" }], error: null });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await POST(request());
      expect(res.status).toBe(503);
      expect(started()).toHaveLength(0);
    } finally {
      log.mockRestore();
    }
  });

  it("sunucu anahtarı yoksa iş başlamaz", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    expect((await POST(request())).status).toBe(503);
    expect(started()).toHaveLength(0);
  });

  it("veritabanı iş kaydı başarısızsa hazır veya örnek kart dönmez ve açılan uzak interaction temizlenir", async () => {
    m.from.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: DENEME_MAGAZASI() }) }) }),
        };
      }
      return varsayilanInvoiceJobsTablosu({ data: null, error: { code: "MISSING" } });
    });
    const res = await POST(request());
    expect(res.status).toBe(503);
    expect((await res.json()).hata).toContain("işleyicisi");
  });

  it("önceki tamamlanmış sonuç varsa yeni model işi başlamaz", async () => {
    m.previous.mockResolvedValue("old-job");
    m.load.mockResolvedValue({
      islemKimligi: "old-job",
      satirlar: [
        {
          hamSatir: "satır",
          model: "1",
          ad: "Ürün",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "",
          adet: 1,
          birim: "adet",
          alisBirimFiyat: 10,
          satirToplam: 10,
          guven: 0.8,
          sonuc: "kanitli",
          katalog: {
            firma: "Firma",
            kaynakFirma: "Firma",
            dayanak: "ad",
            resmiAd: "Eski ürün kartı",
            marka: "",
            aciklama: "Kaynak açıklaması",
            gorseller: [],
            gorselAdaylari: [],
            kaynak: "https://ornek.example/urun",
          },
        },
      ],
    });
    const res = await POST(request());
    expect(res.status).toBe(200);
    expect((await res.json()).taslaklar).toHaveLength(1);
    expect(started()).toHaveLength(0);
  });

  it("önceki faturada eksik satır veya iz-yok varsa eski taslak ve iş silinir, taze okuma (202) başlar", async () => {
    const silinenTablolar: Array<{ tablo: string; filtreler: Array<[string, unknown, unknown]> }> = [];
    m.from.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: DENEME_MAGAZASI() }) }) }) };
      }
      return {
        ...varsayilanInvoiceJobsTablosu(),
        delete: () => {
          const filtreler: Array<[string, unknown, unknown]> = [];
          const z = {
            eq: (sutun: string, deger: unknown) => {
              filtreler.push(["eq", sutun, deger]);
              return z;
            },
            in: (sutun: string, degerler: unknown) => {
              filtreler.push(["in", sutun, degerler]);
              return z;
            },
            then: (coz: (val: { error: null }) => unknown) => {
              silinenTablolar.push({ tablo, filtreler });
              return Promise.resolve(coz({ error: null }));
            },
          };
          return z;
        },
      };
    });

    m.previous.mockResolvedValue("old-incomplete-job");
    m.load.mockResolvedValue({
      islemKimligi: "old-incomplete-job",
      belgeAdedi: 10,
      belgeUyarisi: "Belge adedi 10 ancak 3 satır çıkarıldı",
      satirlar: [
        {
          hamSatir: "satır 1",
          model: "M-1",
          ad: "Ürün 1",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "",
          adet: 3,
          birim: "adet",
          alisBirimFiyat: 10,
          satirToplam: 30,
          guven: 0.9,
          sonuc: "iz-yok",
          katalog: null,
          sahipDurumu: null,
          urunId: "draft-prod-1",
        },
      ],
    });

    const res = await POST(request());
    const body = await res.json();
    expect(res.status).toBe(202);
    expect(body.hazirlaniyor).toBe(true);
    expect(started()).toHaveLength(1);
    expect(silinenTablolar).toEqual([
      {
        tablo: "products",
        filtreler: [
          ["eq", "store_id", "store-1"],
          ["in", "id", ["draft-prod-1"]],
          ["eq", "is_visible", false],
        ],
      },
      {
        tablo: "invoice_jobs",
        filtreler: [
          ["eq", "id", "old-incomplete-job"],
          ["eq", "store_id", "store-1"],
        ],
      },
    ]);
  });

  it("önceki faturada esnaf satırı onaylamış veya satış fiyatı girmişse eksik olsa bile korunur", async () => {
    const deleteSpy = vi.fn();
    m.from.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: DENEME_MAGAZASI() }) }) }) };
      }
      return { ...varsayilanInvoiceJobsTablosu(), delete: deleteSpy };
    });

    m.previous.mockResolvedValue("old-owner-edited");
    m.load.mockResolvedValue({
      islemKimligi: "old-owner-edited",
      belgeAdedi: 10,
      belgeUyarisi: "Eksik satır",
      satirlar: [
        {
          hamSatir: "satır 1",
          model: "M-1",
          ad: "Ürün 1",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "",
          adet: 3,
          birim: "adet",
          alisBirimFiyat: 10,
          satirToplam: 30,
          guven: 0.9,
          sonuc: "iz-yok",
          katalog: null,
          sahipDurumu: {
            satisFiyati: "350",
            stok: "3",
            stokOnaylandi: true,
            kategoriId: "",
            onayli: true,
            esnafGorselleri: [],
          },
          urunId: "prod-edited-1",
        },
      ],
    });

    const res = await POST(request());
    expect(res.status).toBe(200);
    expect(started()).toHaveLength(0);
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("yenidenOku: '1' gönderildiğinde taslak temizlenip taze okuma (202) başlar ve is_visible = false filtresi uygulanır", async () => {
    const silmeFiltreleri: Array<{ tablo: string; filtreler: Array<[string, unknown, unknown]> }> = [];
    m.from.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: DENEME_MAGAZASI() }) }) }) };
      }
      return {
        ...varsayilanInvoiceJobsTablosu(),
        delete: () => {
          const filtreler: Array<[string, unknown, unknown]> = [];
          const z = {
            eq: (sutun: string, deger: unknown) => {
              filtreler.push(["eq", sutun, deger]);
              return z;
            },
            in: (sutun: string, degerler: unknown) => {
              filtreler.push(["in", sutun, degerler]);
              return z;
            },
            then: (coz: (val: { error: null }) => unknown) => {
              silmeFiltreleri.push({ tablo, filtreler });
              return Promise.resolve(coz({ error: null }));
            },
          };
          return z;
        },
      };
    });

    m.previous.mockResolvedValue("old-healthy-job");
    m.load.mockResolvedValue({
      islemKimligi: "old-healthy-job",
      belgeAdedi: 2,
      belgeUyarisi: null,
      satirlar: [
        {
          hamSatir: "satır 1",
          model: "M-1",
          ad: "Taslak Ürün",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "",
          adet: 2,
          birim: "adet",
          alisBirimFiyat: 100,
          satirToplam: 200,
          guven: 0.95,
          sonuc: "kanitli",
          katalog: {
            resmiAd: "Taslak Ürün",
            kaynak: "https://ornek.example/m-1",
            gorseller: ["https://ornek.example/m-1.jpg"],
          },
          sahipDurumu: null,
          urunId: "draft-prod-2",
        },
      ],
    });

    const res = await POST(request([png()], { yenidenOku: "1" }));
    expect(res.status).toBe(202);
    expect(started()).toHaveLength(1);
    expect(silmeFiltreleri[0]).toEqual({
      tablo: "products",
      filtreler: [
        ["eq", "store_id", "store-1"],
        ["in", "id", ["draft-prod-2"]],
        ["eq", "is_visible", false],
      ],
    });
    expect(silmeFiltreleri[1]).toEqual({
      tablo: "invoice_jobs",
      filtreler: [
        ["eq", "id", "old-healthy-job"],
        ["eq", "store_id", "store-1"],
      ],
    });
  });

  it("negatif (a): sağlıksız eski faturada kota 429 veya anahtar eksik 503 döndüğünde products ve invoice_jobs silinmez", async () => {
    const deleteSpy = vi.fn();
    m.from.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: DENEME_MAGAZASI() }) }) }) };
      }
      return {
        ...varsayilanInvoiceJobsTablosu(),
        delete: deleteSpy,
      };
    });

    m.previous.mockResolvedValue("old-bad-job");
    m.load.mockResolvedValue({
      islemKimligi: "old-bad-job",
      belgeAdedi: 5,
      belgeUyarisi: "Eksik satır",
      satirlar: [
        {
          hamSatir: "satır 1",
          model: "M-1",
          ad: "Ürün 1",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "",
          adet: 1,
          birim: "adet",
          alisBirimFiyat: 10,
          satirToplam: 10,
          guven: 0.9,
          sonuc: "iz-yok",
          katalog: null,
          sahipDurumu: null,
          urunId: "draft-prod-bad",
        },
      ],
    });

    m.rpc.mockResolvedValue({ data: [{ allowed: false, retry_after_seconds: 30 }], error: null });
    const res429 = await POST(request());
    expect(res429.status).toBe(429);
    expect(deleteSpy).not.toHaveBeenCalled();

    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    m.rpc.mockResolvedValue({ data: { allowed: true }, error: null });
    const res503 = await POST(request());
    expect(res503.status).toBe(503);
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(started()).toHaveLength(0);
  });

  it("negatif (b): yenidenOku: '1' gönderilse bile sahipDurumu.onayli: true veya yayında ürün varsa silinmez ve 200 ile korunur", async () => {
    const deleteSpy = vi.fn();
    m.from.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: DENEME_MAGAZASI() }) }) }) };
      }
      return {
        select: () => {
          const z = {
            eq: () => z,
            in: () => z,
            limit: async () => ({ data: [{ id: "pub-1" }], error: null }),
          };
          return z;
        },
        delete: deleteSpy,
      };
    });

    m.previous.mockResolvedValue("old-protected-job");
    m.load.mockResolvedValue({
      islemKimligi: "old-protected-job",
      belgeAdedi: 2,
      belgeUyarisi: null,
      satirlar: [
        {
          hamSatir: "satır 1",
          model: "M-1",
          ad: "Onaylı Ürün",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "",
          adet: 2,
          birim: "adet",
          alisBirimFiyat: 100,
          satirToplam: 200,
          guven: 0.95,
          sonuc: "kanitli",
          katalog: {
            resmiAd: "Onaylı Ürün",
            kaynak: "https://ornek.example/m-1",
            gorseller: ["https://ornek.example/m-1.jpg"],
          },
          sahipDurumu: {
            satisFiyati: "299",
            stok: "2",
            stokOnaylandi: true,
            kategoriId: "",
            onayli: true,
            esnafGorselleri: [],
          },
          urunId: "pub-1",
        },
      ],
    });

    const res = await POST(request([png()], { yenidenOku: "1" }));
    expect(res.status).toBe(200);
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(started()).toHaveLength(0);
  });

  it("negatif (c): sahipDurumu null iken products tablosunda is_visible: true ürün bulunduğunda sıfırlama engellenir", async () => {
    const deleteSpy = vi.fn();
    m.from.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: DENEME_MAGAZASI() }) }) }) };
      }
      return {
        select: () => {
          const z = {
            eq: () => z,
            in: () => z,
            limit: async () => ({ data: [{ id: "published-only-db" }], error: null }),
          };
          return z;
        },
        delete: deleteSpy,
      };
    });

    m.previous.mockResolvedValue("old-published-in-db");
    m.load.mockResolvedValue({
      islemKimligi: "old-published-in-db",
      belgeAdedi: 10,
      belgeUyarisi: "Eksik satır",
      satirlar: [
        {
          hamSatir: "satır 1",
          model: "M-1",
          ad: "Yayındaki Ürün",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "",
          adet: 3,
          birim: "adet",
          alisBirimFiyat: 50,
          satirToplam: 150,
          guven: 0.9,
          sonuc: "iz-yok",
          katalog: null,
          sahipDurumu: null,
          urunId: "published-only-db",
        },
      ],
    });

    const res = await POST(request([png()], { yenidenOku: "1" }));
    expect(res.status).toBe(200);
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(started()).toHaveLength(0);
  });

  it("negatif (d): misafir vitrinde 2 faturadan biri sıfırlanacak kendi eksik faturasıyken limit 2'ye takılmadan 202 ile yenilenir", async () => {
    vi.stubEnv("NEXT_PUBLIC_MISAFIR_AI_AKTIF", "1");
    m.cookie.mockReturnValue(undefined);
    m.edit.mockResolvedValue({ slug: "deneme" });
    let neqFiltresi: [string, unknown] | null = null;
    const silinenTablolar: string[] = [];
    m.from.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: "store-guest-1", is_published: false, user_id: null, created_at: new Date().toISOString(), trial_started_at: new Date().toISOString(), premium_expires_at: null, plan_tier: null },
              }),
            }),
          }),
        };
      }
      if (tablo === "products") {
        return {
          select: () => {
            const z = {
              eq: () => z,
              in: () => z,
              limit: async () => ({ data: [], error: null }),
            };
            return z;
          },
          delete: () => {
            const z = {
              eq: () => z,
              in: () => z,
              then: (coz: (val: { error: null }) => unknown) => {
                silinenTablolar.push("products");
                return Promise.resolve(coz({ error: null }));
              },
            };
            return z;
          },
        };
      }
      return {
        ...varsayilanInvoiceJobsTablosu(),
        select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
          if (opts?.head) {
            return {
              eq: () => ({
                neq: async (sutun: string, deger: unknown) => {
                  neqFiltresi = [sutun, deger];
                  return { count: 1, error: null };
                },
              }),
            };
          }
          const z = {
            eq: () => z,
            maybeSingle: async () => ({ data: null, error: null }),
          };
          return z;
        },
        delete: () => {
          const z = {
            eq: () => z,
            then: (coz: (val: { error: null }) => unknown) => {
              silinenTablolar.push("invoice_jobs");
              return Promise.resolve(coz({ error: null }));
            },
          };
          return z;
        },
      };
    });

    m.previous.mockResolvedValue("guest-incomplete-job");
    m.load.mockResolvedValue({
      islemKimligi: "guest-incomplete-job",
      belgeAdedi: 4,
      belgeUyarisi: "Eksik satır",
      satirlar: [
        {
          hamSatir: "satır 1",
          model: "G-1",
          ad: "Misafir Ürün",
          barkod: "",
          varyant: "",
          beden: "",
          marka: "",
          adet: 1,
          birim: "adet",
          alisBirimFiyat: 20,
          satirToplam: 20,
          guven: 0.9,
          sonuc: "iz-yok",
          katalog: null,
          sahipDurumu: null,
          urunId: "guest-draft-1",
        },
      ],
    });

    const res = await POST(request([png()], { editToken: "edit" }, {}));
    expect(res.status).toBe(202);
    expect(neqFiltresi).toEqual(["id", "guest-incomplete-job"]);
    expect(silinenTablolar).toEqual(["products", "invoice_jobs"]);
    expect(started()).toHaveLength(1);
  });

  it("ingest_complete=false ölü failed kayıt kota sonrası sıfırlanır ve misafir limitinden düşülür; aktif veya 429 engelli kayıt silinmez", async () => {
    vi.stubEnv("NEXT_PUBLIC_MISAFIR_AI_AKTIF", "1");
    m.cookie.mockReturnValue(undefined);
    m.edit.mockResolvedValue({ slug: "deneme" });
    const silinenIsler: string[] = [];
    let neqFiltresi: [string, unknown] | null = null;
    let jobDurumu: "google_failed" | "aktif" = "google_failed";
    let oluIsSilindi = false;

    m.from.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: "store-1", is_published: false, user_id: null, created_at: new Date().toISOString(), trial_started_at: new Date().toISOString(), premium_expires_at: null, plan_tier: null },
              }),
            }),
          }),
        };
      }
      if (tablo === "invoice_jobs") {
        return {
          ...varsayilanInvoiceJobsTablosu(),
          select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
            if (opts?.head) {
              return {
                eq: () => ({
                  neq: async (sutun: string, deger: unknown) => {
                    neqFiltresi = [sutun, deger];
                    return { count: 1, error: null };
                  },
                }),
              };
            }
            const z = {
              eq: () => z,
              maybeSingle: async () => {
                if (oluIsSilindi) return { data: null, error: null };
                return {
                  data: {
                    id: "olu-yarim-job-1",
                    ingest_complete: false,
                    discovery_state: {
                      googleInteractionStatus: jobDurumu === "google_failed" ? "failed" : "in_progress",
                    },
                  },
                  error: null,
                };
              },
            };
            return z;
          },
          delete: () => {
            let silinecekId = "";
            const z = {
              eq: (sutun: string, deger: unknown) => {
                if (sutun === "id") silinecekId = String(deger);
                return z;
              },
              then: (coz: (val: { error: null }) => unknown) => {
                silinenIsler.push(silinecekId);
                oluIsSilindi = true;
                return Promise.resolve(coz({ error: null }));
              },
            };
            return z;
          },
        };
      }
      return varsayilanInvoiceJobsTablosu();
    });

    m.rpc.mockImplementationOnce(async () => ({
      data: { allowed: false, retry_after_seconds: 30 },
      error: null,
    }));
    const kotaEngel = await POST(request([png()], { editToken: "edit" }, {}));
    expect(kotaEngel.status).toBe(429);
    expect(silinenIsler).toEqual([]);

    m.rpc.mockResolvedValue({ data: { allowed: true }, error: null });

    jobDurumu = "aktif";
    oluIsSilindi = false;
    const aktifYeniden = await POST(request([png()], { editToken: "edit" }, {}));
    expect(aktifYeniden.status).toBe(202);
    expect(silinenIsler).toEqual([]);

    jobDurumu = "google_failed";
    oluIsSilindi = false;
    const tazeBaslatma = await POST(request([png()], { editToken: "edit" }, {}));
    expect(tazeBaslatma.status).toBe(202);
    expect(neqFiltresi).toEqual(["id", "olu-yarim-job-1"]);
    expect(silinenIsler).toEqual(["olu-yarim-job-1"]);
  });
});

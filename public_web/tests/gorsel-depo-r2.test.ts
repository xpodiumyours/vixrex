import nextConfig from "../next.config";
import { afterEach, describe, expect, it, vi } from "vitest";

const supabaseMocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
}));
const s3SendMock = vi.hoisted(() => vi.fn());
const s3ClientCtorMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: supabaseMocks.getSupabaseAdmin,
}));

vi.mock("@aws-sdk/client-s3", () => {
  class S3Client {
    constructor(config: unknown) {
      s3ClientCtorMock(config);
    }
    send = s3SendMock;
  }
  class HeadObjectCommand {
    input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  class PutObjectCommand {
    input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  class DeleteObjectCommand {
    input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  class ListObjectsV2Command {
    input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  class DeleteObjectsCommand {
    input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  return {
    S3Client,
    HeadObjectCommand,
    PutObjectCommand,
    DeleteObjectCommand,
    ListObjectsV2Command,
    DeleteObjectsCommand,
  };
});

import {
  gorselDepodaVarMi,
  gorselDepoyaYukle,
  PAYLASIMLI_R2_ONEK,
  r2Yapilandirmasi,
  vitrinR2GorselleriniSil,
  vitrinR2OnekSil,
  yonetilenR2Originleri,
} from "@/lib/gorselDepo";
import { vitrinGorsellerinisil } from "@/lib/depoTemizle";
import {
  validateProductImageUrls,
  yonetilenUrunGorseliMi,
} from "@/lib/productImagePolicy";

const ORNEK_R2_ENV = {
  R2_ACCOUNT_ID: "acct123456",
  R2_ACCESS_KEY_ID: "AKIAEXAMPLEKEY",
  R2_SECRET_ACCESS_KEY: "secret-example-key-value",
  R2_BUCKET_NAME: "vixrex-images",
  R2_PUBLIC_URL: "https://cdn.vixrex.com",
  NEXT_PUBLIC_R2_PUBLIC_URL: "https://cdn.vixrex.com",
};

function r2EnvKur(ekstra: Partial<Record<keyof typeof ORNEK_R2_ENV, string>> = {}) {
  const birlesik = { ...ORNEK_R2_ENV, ...ekstra };
  for (const [anahtar, deger] of Object.entries(birlesik)) {
    vi.stubEnv(anahtar, deger);
  }
}

function r2EnvTemizle() {
  for (const anahtar of Object.keys(ORNEK_R2_ENV)) {
    vi.stubEnv(anahtar, "");
  }
}

const gercekFetch = globalThis.fetch;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  supabaseMocks.getSupabaseAdmin.mockReset();
  globalThis.fetch = gercekFetch;
});

describe("r2Yapilandirmasi ve fail-closed davranışı", () => {
  it("tüm R2 env değişkenleri boşsa null döner", () => {
    r2EnvTemizle();
    expect(r2Yapilandirmasi()).toBeNull();
  });

  it("kısmi env tanımlıysa fail-closed Error fırlatır", () => {
    r2EnvTemizle();
    vi.stubEnv("R2_ACCOUNT_ID", "acct123456");
    vi.stubEnv("R2_BUCKET_NAME", "vixrex-images");
    expect(() => r2Yapilandirmasi()).toThrow(/R2 yapılandırması eksik/);
  });

  it("R2_PUBLIC_URL http:// ise fail-closed Error fırlatır", () => {
    r2EnvKur({ R2_PUBLIC_URL: "http://cdn.vixrex.com", NEXT_PUBLIC_R2_PUBLIC_URL: "" });
    expect(() => r2Yapilandirmasi()).toThrow(/https:\/\//);
  });

  it("R2_PUBLIC_URL geçersiz URL ise fail-closed Error fırlatır", () => {
    r2EnvKur({ R2_PUBLIC_URL: "not-a-url", NEXT_PUBLIC_R2_PUBLIC_URL: "" });
    expect(() => r2Yapilandirmasi()).toThrow(/geçerli bir adres değil/);
  });

  it("NEXT_PUBLIC_R2_PUBLIC_URL origin uyuşmuyorsa fail-closed Error fırlatır", () => {
    r2EnvKur({
      R2_PUBLIC_URL: "https://cdn.vixrex.com",
      NEXT_PUBLIC_R2_PUBLIC_URL: "https://baska.vixrex.com",
    });
    expect(() => r2Yapilandirmasi()).toThrow(/origin uyuşmuyor/);
  });

  it("yonetilenR2Originleri yalnız geçerli https:// origin'lerini döndürür", () => {
    r2EnvKur({
      R2_PUBLIC_URL: "https://cdn.vixrex.com/alt-yol",
      NEXT_PUBLIC_R2_PUBLIC_URL: "http://guvensiz.example.com",
    });
    const originler = yonetilenR2Originleri();
    expect(originler.has("https://cdn.vixrex.com")).toBe(true);
    expect(originler.has("http://guvensiz.example.com")).toBe(false);
  });
});

describe("R2 resmi S3 SDK yukleme sozlesmesi", () => {
  it("R2 aktifken PutObjectCommand ile dogru alanlari gonderir, Supabase'i cagirmadan public URL doner", async () => {
    r2EnvKur({ R2_PUBLIC_URL: "https://cdn.vixrex.com/" });
    const adminUpload = vi.fn();
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    s3SendMock.mockResolvedValueOnce({});

    const url = await gorselDepoyaYukle({
      admin: {
        storage: {
          from: () => ({
            upload: adminUpload,
            getPublicUrl: () => ({ data: { publicUrl: "https://supa.example/x" } }),
          }),
        },
      },
      yol: "magaza-1/products/p1/foto.webp",
      bayt: new Uint8Array([10, 20, 30]),
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: false,
      metadata: { width: "1200", height: "900" },
    });

    expect(url).toBe("https://cdn.vixrex.com/magaza-1/products/p1/foto.webp");
    expect(adminUpload).not.toHaveBeenCalled();
    expect(s3ClientCtorMock).toHaveBeenCalledWith({
      region: "auto",
      endpoint: "https://acct123456.r2.cloudflarestorage.com",
      credentials: {
        accessKeyId: "AKIAEXAMPLEKEY",
        secretAccessKey: "secret-example-key-value",
      },
      forcePathStyle: true,
    });
    expect(s3SendMock).toHaveBeenCalledTimes(1);
    const komut = s3SendMock.mock.calls[0][0] as { input: Record<string, unknown> };
    expect(komut.constructor.name).toBe("PutObjectCommand");
    expect(komut.input.Bucket).toBe("vixrex-images");
    expect(komut.input.Key).toBe("magaza-1/products/p1/foto.webp");
    expect(Buffer.isBuffer(komut.input.Body)).toBe(true);
    expect(komut.input.ContentType).toBe("image/webp");
    expect(komut.input.CacheControl).toBe("public, max-age=31536000, immutable");
    expect(komut.input.Metadata).toEqual({ width: "1200", height: "900" });
  });

  it("bosluk ve Turkce karakter iceren yolda SDK'ya ham Key gider ama donen public URL encode edilir", async () => {
    r2EnvKur({ R2_PUBLIC_URL: "https://cdn.vixrex.com" });
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    s3SendMock.mockResolvedValueOnce({});
    const hamYol = "magaza-1/products/urun #1?v=2.webp";

    const donenUrl = await gorselDepoyaYukle({
      yol: hamYol,
      bayt: new Uint8Array([1, 2, 3]),
      contentType: "image/webp",
      cacheControl: "31536000",
    });

    const komut = s3SendMock.mock.calls[0][0] as { input: Record<string, unknown> };
    expect(komut.input.Key).toBe(hamYol);
    const kodlanmisYol = "magaza-1/products/urun%20%231%3Fv%3D2.webp";
    expect(donenUrl).toBe(`https://cdn.vixrex.com/${kodlanmisYol}`);
  });

  it("R2 PutObject hatasinda Error firlatir ve gizli anahtar sizdirmaz", async () => {
    r2EnvKur();
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    const hata = Object.assign(new Error("AccessDenied"), { $metadata: { httpStatusCode: 403 } });
    s3SendMock.mockRejectedValueOnce(hata);

    await expect(
      gorselDepoyaYukle({
        yol: "magaza-1/products/p1/foto.webp",
        bayt: new Uint8Array([1, 2, 3]),
        contentType: "image/webp",
        cacheControl: "31536000",
      }),
    ).rejects.toThrow("R2 yukleme hatasi: HTTP 403");
  });

  it("R2 env bosken Supabase Storage fallback calisir", async () => {
    r2EnvTemizle();
    const upload = vi.fn(async () => ({ error: null }));
    const getPublicUrl = vi.fn((yol: string) => ({
      data: { publicUrl: `https://ornek.supabase.co/storage/v1/object/public/shelf-images/${yol}` },
    }));
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();

    const url = await gorselDepoyaYukle({
      admin: {
        storage: {
          from: () => ({ upload, getPublicUrl }),
        },
      },
      yol: "magaza-1/owner/logo/a.webp",
      bayt: new Uint8Array([1, 2, 3]),
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: false,
    });

    expect(s3SendMock).not.toHaveBeenCalled();
    expect(upload).toHaveBeenCalledWith("magaza-1/owner/logo/a.webp", expect.any(Uint8Array), {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: false,
    });
    expect(url).toBe(
      "https://ornek.supabase.co/storage/v1/object/public/shelf-images/magaza-1/owner/logo/a.webp",
    );
  });

  it("Supabase fallback upload hatasinda Error firlatir", async () => {
    r2EnvTemizle();
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    await expect(
      gorselDepoyaYukle({
        admin: {
          storage: {
            from: () => ({
              upload: async () => ({ error: { message: "bucket full" } }),
              getPublicUrl: () => ({ data: { publicUrl: "" } }),
            }),
          },
        },
        yol: "magaza-1/products/x.webp",
        bayt: new Uint8Array([1]),
        contentType: "image/webp",
        cacheControl: "31536000",
      }),
    ).rejects.toThrow("bucket full");
  });
});

describe("R2 resmi S3 SDK listeleme ve silme sozlesmesi", () => {
  it("sayfalama + 1000'erli batch ile nesneleri siler", async () => {
    r2EnvKur();
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    const ilkSayfaAnahtarlar = Array.from({ length: 1000 }, (_, i) => ({ Key: `magaza-1/products/f${i}.webp` }));
    const ikinciSayfaAnahtarlar = Array.from({ length: 5 }, (_, i) => ({ Key: `magaza-1/owner/g${i}.webp` }));

    s3SendMock.mockImplementation(async (komut: { constructor: { name: string }; input: Record<string, unknown> }) => {
      if (komut.constructor.name === "ListObjectsV2Command") {
        if (!komut.input.ContinuationToken) {
          return {
            IsTruncated: true,
            NextContinuationToken: "sayfa-2",
            Contents: ilkSayfaAnahtarlar,
          };
        }
        return {
          IsTruncated: false,
          Contents: ikinciSayfaAnahtarlar,
        };
      }
      if (komut.constructor.name === "DeleteObjectsCommand") {
        const deleteInput = komut.input.Delete as { Objects: Array<{ Key: string }> };
        return {
          Deleted: deleteInput.Objects.map((o) => ({ Key: o.Key })),
          Errors: [],
        };
      }
      throw new Error("beklenmeyen komut");
    });

    const toplam = await vitrinR2GorselleriniSil("magaza-1");
    expect(toplam).toBe(1005);
    const listCalls = s3SendMock.mock.calls
      .map((c) => c[0] as { constructor: { name: string }; input: Record<string, unknown> })
      .filter((k) => k.constructor.name === "ListObjectsV2Command");
    const deleteCalls = s3SendMock.mock.calls
      .map((c) => c[0] as { constructor: { name: string }; input: Record<string, unknown> })
      .filter((k) => k.constructor.name === "DeleteObjectsCommand");
    expect(listCalls).toHaveLength(2);
    expect(deleteCalls).toHaveLength(2);
    expect(listCalls[0].input).toMatchObject({
      Bucket: "vixrex-images",
      Prefix: "magaza-1/",
      MaxKeys: 1000,
    });
    expect(listCalls[1].input.ContinuationToken).toBe("sayfa-2");
    const ilkBatch = (deleteCalls[0].input.Delete as { Objects: unknown[] }).Objects;
    const ikinciBatch = (deleteCalls[1].input.Delete as { Objects: unknown[] }).Objects;
    expect(ilkBatch).toHaveLength(1000);
    expect(ikinciBatch).toHaveLength(5);
  });

  it("bos veya yalniz gecersiz karakterli slug icin listeleme yapmaz ve 0 doner", async () => {
    r2EnvKur();
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    expect(await vitrinR2GorselleriniSil("")).toBe(0);
    expect(await vitrinR2GorselleriniSil("../..")).toBe(0);
    expect(await vitrinR2GorselleriniSil("///")).toBe(0);
    expect(s3SendMock).not.toHaveBeenCalled();
  });

  it("R2 hata verirse firlatmaz, console.error basip 0 doner", async () => {
    r2EnvKur();
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    s3SendMock.mockRejectedValueOnce(new Error("boom"));
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const sonuc = await vitrinR2GorselleriniSil("magaza-1");
    expect(sonuc).toBe(0);
    expect(errSpy).toHaveBeenCalled();
  });

  it("vitrinR2OnekSil guvenli onek ile Instagram klasorunu siler ve tehlikeli onekleri reddeder", async () => {
    r2EnvKur();
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    for (const kotu of [
      "",
      "   ",
      "/",
      "../gizli",
      "magaza-1/../baska/",
      "magaza-1/%2e%2e/instagram",
      "magaza-1/instagram?x=1",
    ]) {
      expect(await vitrinR2OnekSil(kotu)).toBe(0);
    }
    expect(s3SendMock).not.toHaveBeenCalled();

    s3SendMock.mockImplementation(async (komut: { constructor: { name: string }; input: Record<string, unknown> }) => {
      if (komut.constructor.name === "ListObjectsV2Command") {
        expect(komut.input.Prefix).toBe("magaza-1/instagram/");
        return {
          IsTruncated: false,
          Contents: [{ Key: "magaza-1/instagram/m1.webp" }],
        };
      }
      if (komut.constructor.name === "DeleteObjectsCommand") {
        return { Deleted: [{ Key: "magaza-1/instagram/m1.webp" }], Errors: [] };
      }
      throw new Error("beklenmeyen komut");
    });
    expect(await vitrinR2OnekSil("magaza-1/instagram/")).toBe(1);
    expect(s3SendMock).toHaveBeenCalledTimes(2);
  });

  it("gorselDepodaVarMi HeadObject metadata boyutlarini ve public URL'i doner; yoksa var:false doner", async () => {
    r2EnvKur({ R2_PUBLIC_URL: "https://cdn.vixrex.com" });
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    s3SendMock.mockResolvedValueOnce({
      Metadata: { width: "1200", height: "900" },
    });

    const bulunan = await gorselDepodaVarMi({
      yol: `${PAYLASIMLI_R2_ONEK}products/fatura/u-abc.webp`,
    });
    expect(bulunan).toEqual({
      var: true,
      url: "https://cdn.vixrex.com/_shared/products/fatura/u-abc.webp",
      genislik: 1200,
      yukseklik: 900,
    });
    const headKomut = s3SendMock.mock.calls[0][0] as { constructor: { name: string }; input: Record<string, unknown> };
    expect(headKomut.constructor.name).toBe("HeadObjectCommand");
    expect(headKomut.input).toEqual({
      Bucket: "vixrex-images",
      Key: "_shared/products/fatura/u-abc.webp",
    });

    s3SendMock.mockReset();
    s3SendMock.mockRejectedValueOnce(Object.assign(new Error("not found"), { $metadata: { httpStatusCode: 404 } }));
    expect(
      await gorselDepodaVarMi({
        yol: `${PAYLASIMLI_R2_ONEK}products/fatura/u-yok.webp`,
      }),
    ).toEqual({ var: false });

    s3SendMock.mockReset();
    s3SendMock.mockRejectedValueOnce(new Error("network down"));
    expect(
      await gorselDepodaVarMi({
        yol: `${PAYLASIMLI_R2_ONEK}products/fatura/u-err.webp`,
      }),
    ).toEqual({ var: false });
  });

  it("gorselDepoyaYukle metadata alanlarini SDK Metadata objesi olarak gonderir", async () => {
    r2EnvKur({ R2_PUBLIC_URL: "https://cdn.vixrex.com" });
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    s3SendMock.mockResolvedValueOnce({});
    await gorselDepoyaYukle({
      yol: "_shared/products/fatura/u-meta.webp",
      bayt: new Uint8Array([1, 2, 3]),
      contentType: "image/webp",
      cacheControl: "31536000",
      metadata: { width: "1600", height: "1200", "gecersiz anahtar": "x" },
    });
    const komut = s3SendMock.mock.calls[0][0] as { input: Record<string, unknown> };
    expect(komut.input.Metadata).toEqual({ width: "1600", height: "1200" });
  });

  it("paylasimli _shared/ oneki silme kalkanıyla fail-closed korunur ve 0 S3 istegi atilir", async () => {
    r2EnvKur();
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    expect(await vitrinR2OnekSil("_shared/")).toBe(0);
    expect(await vitrinR2OnekSil("_shared")).toBe(0);
    expect(await vitrinR2OnekSil("/_shared/products/fatura/")).toBe(0);
    expect(await vitrinR2GorselleriniSil("_shared")).toBe(0);
    expect(await vitrinR2GorselleriniSil("_shared/")).toBe(0);
    expect(s3SendMock).not.toHaveBeenCalled();
  });
});

describe("productImagePolicy eski Supabase + yeni R2 + negatif güvenlik testleri", () => {
  it("eski Supabase Storage ürün URL'lerini kabul eder", () => {
    r2EnvTemizle();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ornek.supabase.co");
    const url =
      "https://ornek.supabase.co/storage/v1/object/public/shelf-images/magaza-1/products/urun.webp";
    expect(yonetilenUrunGorseliMi(url)).toBe(true);
    expect(validateProductImageUrls([url, url.replace("urun", "u2"), url.replace("urun", "u3")]).ok).toBe(
      true,
    );
  });

  it("yetkili R2 origin'indeki /products/ URL'lerini kabul eder", () => {
    r2EnvKur({
      R2_PUBLIC_URL: "https://cdn.vixrex.com",
      NEXT_PUBLIC_R2_PUBLIC_URL: "https://cdn.vixrex.com",
    });
    const url = "https://cdn.vixrex.com/magaza-1/products/fatura/abc123.webp";
    expect(yonetilenUrunGorseliMi(url)).toBe(true);
  });

  it("yetkisiz R2 hostunu ve /products/ dışındaki R2 yollarını reddeder", () => {
    r2EnvKur({
      R2_PUBLIC_URL: "https://cdn.vixrex.com",
      NEXT_PUBLIC_R2_PUBLIC_URL: "https://cdn.vixrex.com",
    });
    expect(yonetilenUrunGorseliMi("https://saldirgan.r2.dev/magaza-1/products/a.webp")).toBe(false);
    expect(yonetilenUrunGorseliMi("https://pub-baska.r2.dev/magaza-1/products/a.webp")).toBe(false);
    expect(yonetilenUrunGorseliMi("https://cdn.vixrex.com/magaza-1/owner/logo/a.webp")).toBe(false);
    expect(yonetilenUrunGorseliMi("https://cdn.vixrex.com/magaza-1/products/")).toBe(false);
  });

  it("path traversal (.. ve %2e%2e) içeren URL'leri reddeder", () => {
    r2EnvKur();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ornek.supabase.co");
    const kotuUrller = [
      "https://cdn.vixrex.com/magaza-1/products/../secret.webp",
      "https://cdn.vixrex.com/magaza-1/products/%2e%2e/secret.webp",
      "https://cdn.vixrex.com/magaza-1/products/%2E%2E/secret.webp",
      "https://ornek.supabase.co/storage/v1/object/public/shelf-images/magaza-1/products/%2e%2e/a.webp",
      "https://ornek.supabase.co/storage/v1/object/public/shelf-images/magaza-1/products/../a.webp",
    ];
    for (const url of kotuUrller) {
      expect(yonetilenUrunGorseliMi(url)).toBe(false);
    }
  });
});

describe("depoTemizle cift depo ve hata izolasyonu", () => {
  it("hem Supabase hem R2 silinen toplam dosya sayisini dondurur", async () => {
    r2EnvKur();
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    supabaseMocks.getSupabaseAdmin.mockReturnValue({
      storage: {
        from: () => ({
          list: async () => ({
            data: [
              { id: "1", name: "a.webp" },
              { id: "2", name: "b.webp" },
            ],
            error: null,
          }),
          remove: async () => ({ error: null }),
        }),
      },
    });
    s3SendMock.mockImplementation(async (komut: { constructor: { name: string } }) => {
      if (komut.constructor.name === "ListObjectsV2Command") {
        return {
          IsTruncated: false,
          Contents: [{ Key: "magaza-1/products/c.webp" }],
        };
      }
      if (komut.constructor.name === "DeleteObjectsCommand") {
        return { Deleted: [{ Key: "magaza-1/products/c.webp" }], Errors: [] };
      }
      throw new Error("beklenmeyen komut");
    });

    const toplam = await vitrinGorsellerinisil("magaza-1");
    expect(toplam).toBe(3);
  });

  it("Supabase hata verirse R2 silmeyi engellemez", async () => {
    r2EnvKur();
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
    supabaseMocks.getSupabaseAdmin.mockImplementation(() => {
      throw new Error("supabase down");
    });
    s3SendMock.mockImplementation(async (komut: { constructor: { name: string } }) => {
      if (komut.constructor.name === "ListObjectsV2Command") {
        return {
          IsTruncated: false,
          Contents: [{ Key: "magaza-1/products/c.webp" }],
        };
      }
      if (komut.constructor.name === "DeleteObjectsCommand") {
        return { Deleted: [{ Key: "magaza-1/products/c.webp" }], Errors: [] };
      }
      throw new Error("beklenmeyen komut");
    });

    const toplam = await vitrinGorsellerinisil("magaza-1");
    expect(toplam).toBe(1);
  });

  it("bos veya traversal slug (../..) icin 0 doner ve hicbir depoyu cagirmiyorsa", async () => {
    r2EnvKur();
    s3SendMock.mockReset();
    s3ClientCtorMock.mockReset();
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as never;
    const toplam = await vitrinGorsellerinisil("../..");
    expect(toplam).toBe(0);
    expect(supabaseMocks.getSupabaseAdmin).not.toHaveBeenCalled();
    expect(s3SendMock).not.toHaveBeenCalled();
  });
});

describe("calisma zamani CSP ve goruntu dagitim sozlesmesi", () => {
  it("next.config calisma zamaninda unoptimized goruntu ve r2.dev CSP izni uretir", async () => {
    expect(nextConfig.images?.unoptimized).toBe(true);
    const rules = await nextConfig.headers!();
    const rootRule = rules.find((rule) => rule.source === "/(.*)") ?? rules[0];
    const csp = rootRule?.headers.find((h) => h.key === "Content-Security-Policy")?.value ?? "";
    expect(csp).toContain("https://*.r2.dev");
    expect(csp).toContain("https://cdn.vixrex.com");
  });
});

import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { kaynakGorseliniDogrula, kaynakGorselleriniHazirla } from "@/lib/faturaGorsel";
import { gorselDepoyaYukle, r2Yapilandirmasi } from "@/lib/gorselDepo";
import type { UrunGorseliKararIstegi } from "@/lib/faturaPriz";

const resolveHost = async () => ["8.8.8.8"];

async function fotograf(genislik: number, yukseklik: number): Promise<Buffer> {
  const gurultu = Buffer.alloc(genislik * yukseklik * 3);
  for (let i = 0; i < gurultu.length; i++) gurultu[i] = (i * 37 + (i >> 5) * 11) % 251;
  return sharp(gurultu, { raw: { width: genislik, height: yukseklik, channels: 3 } })
    .jpeg({ quality: 80 })
    .toBuffer();
}

async function duzRenk(genislik: number, yukseklik: number): Promise<Buffer> {
  return sharp({
    create: { width: genislik, height: yukseklik, channels: 3, background: { r: 255, g: 255, b: 255 } },
  })
    .jpeg()
    .toBuffer();
}

function fetcherIle(haritasi: Record<string, { govde: Buffer | string; durum?: number }>) {
  return async (input: string) => {
    const kayit = haritasi[input];
    if (!kayit) return new Response("yok", { status: 404 });
    return new Response(new Uint8Array(Buffer.from(kayit.govde)), { status: kayit.durum ?? 200 });
  };
}

describe("kaynak görseli doğrulama", () => {
  it("açılan, yeterince büyük gerçek fotoğrafı kabul eder", async () => {
    const adres = "https://firma.example/urun.jpg";
    const sonuc = await kaynakGorseliniDogrula(adres, {
      fetcher: fetcherIle({ [adres]: { govde: await fotograf(1200, 1200) } }),
      resolveHost,
    });

    expect(sonuc.tamam).toBe(true);
    expect(sonuc.genislik).toBe(1200);
  });

  it("erişim hatası ve SVG/ICO vektör dosyaları reddedilir; gerçek fotoğraflar dosya adından bağımsız kabul edilir", async () => {
    const kirik = "https://firma.example/yok.jpg";
    const kucuk = "https://firma.example/kucuk.jpg";
    const bos = "https://firma.example/beyaz.jpg";
    const urunLogoAdi = "https://firma.example/products/tisort-logo.jpg";
    const vektor = "https://firma.example/assets/favicon.ico";
    const fetcher = fetcherIle({
      [kucuk]: { govde: await fotograf(200, 200) },
      [bos]: { govde: await duzRenk(1200, 1200) },
      [urunLogoAdi]: { govde: await fotograf(900, 900) },
    });

    expect((await kaynakGorseliniDogrula(kirik, { fetcher, resolveHost })).sebep).toBe("acilmadi");
    expect((await kaynakGorseliniDogrula(kucuk, { fetcher, resolveHost })).tamam).toBe(true);
    expect((await kaynakGorseliniDogrula(bos, { fetcher, resolveHost })).tamam).toBe(true);
    expect((await kaynakGorseliniDogrula(urunLogoAdi, { fetcher, resolveHost })).tamam).toBe(true);
    expect(await kaynakGorseliniDogrula(vektor, { fetcher, resolveHost })).toEqual({
      tamam: false,
      sebep: "logo-veya-yer-tutucu",
    });
  });

  it("görsel olmayan içerik reddedilir, ince-uzun gerçek ürün fotoğrafı silinmez", async () => {
    const html = "https://firma.example/sayfa.jpg";
    const inceUzunUrun = "https://firma.example/kornis.jpg";
    const fetcher = fetcherIle({
      [html]: { govde: "<html>merhaba dunya bu bir gorsel degil</html>" },
      [inceUzunUrun]: { govde: await fotograf(4800, 1200) },
    });

    expect((await kaynakGorseliniDogrula(html, { fetcher, resolveHost })).sebep).toBe("gorsel-degil");
    expect((await kaynakGorseliniDogrula(inceUzunUrun, { fetcher, resolveHost })).tamam).toBe(true);
  });

  it("ağ hatası 'erişilemedi' olur; içerik hatasıyla karıştırılmaz", async () => {
    const sonuc = await kaynakGorseliniDogrula("https://firma.example/a.jpg", {
      fetcher: async () => {
        throw new Error("ag");
      },
      resolveHost,
    });

    expect(sonuc.sebep).toBe("erisilemedi");
  });

});


describe("kaynak görsellerini kendi depomuza alma", () => {
  function depo(hataVer = false) {
    const yuklenen: string[] = [];
    return {
      yuklenen,
      admin: {
        storage: {
          from: () => ({
            upload: async (yol: string) => {
              if (hataVer) return { error: { message: "depo hatasi" } };
              yuklenen.push(yol);
              return { error: null };
            },
            getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://depo.example/${yol}` } }),
          }),
        },
      },
    };
  }

  it("doğrulanan görsel depoya yazılır ve kaynağa geri bağlanır; kötü olan atılır", async () => {
    const iyi = "https://firma.example/iyi.jpg";
    const bos = "https://firma.example/bos.jpg";
    const { admin, yuklenen } = depo();

    const sonuc = await kaynakGorselleriniHazirla({
      admin,
      slug: "deneme-vitrin",
      kaynakSayfa: "https://firma.example/urun/16747",
      adaylar: [iyi, bos],
      bagimliliklar: {
        fetcher: fetcherIle({
          [iyi]: { govde: await fotograf(1200, 1200) },
          [bos]: { govde: await duzRenk(1200, 1200) },
        }),
        resolveHost,
        kararIstemcisi: { decisions: { create: async () => ({ answers: { gercek_urun_gorseli: { type: "noul", noul: 0.95 } } }) } } as UrunGorseliKararIstegi,
      },
    });

    expect(sonuc.gorseller).toHaveLength(2);
    expect(sonuc.gorseller[0].kaynakGorsel).toBe(iyi);
    expect(sonuc.gorseller[0].kaynakSayfa).toBe("https://firma.example/urun/16747");
    expect(sonuc.gorseller[0].url).toContain("https://depo.example/deneme-vitrin/products/fatura/");
    expect(yuklenen).toHaveLength(2);
    expect(sonuc.reddedilenler).toEqual([]);
    expect(sonuc.altyapiSorunu).toBe(false);
  });

  it("depo yazma hatası altyapı sorunu sayılır, görsel sessizce kaybolmaz", async () => {
    const iyi = "https://firma.example/iyi.jpg";
    const { admin } = depo(true);

    const sonuc = await kaynakGorselleriniHazirla({
      admin,
      slug: "deneme-vitrin",
      kaynakSayfa: "",
      adaylar: [iyi],
      bagimliliklar: {
        fetcher: fetcherIle({ [iyi]: { govde: await fotograf(1200, 1200) } }),
        resolveHost,
        kararIstemcisi: { decisions: { create: async () => ({ answers: { gercek_urun_gorseli: { type: "noul", noul: 0.95 } } }) } } as UrunGorseliKararIstegi,
      },
    });

    expect(sonuc.gorseller).toHaveLength(0);
    expect(sonuc.altyapiSorunu).toBe(true);
    expect(sonuc.reddedilenler[0].sebep).toBe("depoya-yazilamadi");
  });
});

describe("Decisions logo kararı depoya yüklemeden önce eler", () => {
  type KararGovdesi = Parameters<UrunGorseliKararIstegi["decisions"]["create"]>[0];

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function r2Kapat() {
    vi.stubEnv("R2_ACCOUNT_ID", "");
    vi.stubEnv("R2_ACCESS_KEY_ID", "");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "");
    vi.stubEnv("R2_BUCKET_NAME", "");
    vi.stubEnv("R2_PUBLIC_URL", "");
    vi.stubEnv("NEXT_PUBLIC_R2_PUBLIC_URL", "");
  }

  function depoSayaci() {
    const yuklenen: string[] = [];
    return {
      yuklenen,
      admin: {
        storage: {
          from: () => ({
            upload: async (yol: string) => {
              yuklenen.push(yol);
              return { error: null };
            },
            getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://depo.example/${yol}` } }),
          }),
        },
      },
    };
  }

  function kararIstemcisiKur(noulVer: (baytBase64: string) => number) {
    const create = vi.fn(async (govde: KararGovdesi) => {
      const blok = govde.input.find((oge) => oge.type === "image");
      const data = blok?.type === "image" ? blok.data : "";
      return { answers: { gercek_urun_gorseli: { type: "noul", noul: noulVer(data) } } };
    });
    const istemci = { decisions: { create } } as UrunGorseliKararIstegi;
    return { create, istemci };
  }

  it("Seher Mensucat logosu (noul 0.08) tek adayken depoya hiç yazılmaz ve satır görselsiz kalır", async () => {
    r2Kapat();
    const logo = "https://firma.example/Seher-Mensucat-logo.jpg";
    const { admin, yuklenen } = depoSayaci();
    const { istemci, create } = kararIstemcisiKur(() => 0.08);

    const sonuc = await kaynakGorselleriniHazirla({
      admin,
      slug: "deneme-vitrin",
      kaynakSayfa: "https://firma.example/",
      adaylar: [logo],
      bagimliliklar: {
        fetcher: fetcherIle({ [logo]: { govde: await fotograf(800, 800) } }),
        resolveHost,
        kararIstemcisi: istemci,
      },
    });

    expect(create).toHaveBeenCalledTimes(1);
    expect(sonuc.gorseller).toHaveLength(0);
    expect(sonuc.reddedilenler).toEqual([{ kaynakGorsel: logo, sebep: "logo-veya-yer-tutucu" }]);
    expect(sonuc.altyapiSorunu).toBe(false);
    expect(yuklenen).toEqual([]);
  });

  it("logo elenirken sonraki gerçek ürün fotoğrafı (noul 0.94) depoya yazılır", async () => {
    r2Kapat();
    const logo = "https://firma.example/Seher-Mensucat-logo.jpg";
    const urun = "https://firma.example/urun/fanila.jpg";
    const logoBayt = await fotograf(600, 600);
    const urunBayt = await fotograf(1000, 1000);
    const { admin, yuklenen } = depoSayaci();
    const { istemci, create } = kararIstemcisiKur((data) =>
      data === logoBayt.toString("base64") ? 0.08 : 0.94,
    );

    const sonuc = await kaynakGorselleriniHazirla({
      admin,
      slug: "deneme-vitrin",
      kaynakSayfa: "https://firma.example/urun/fanila",
      adaylar: [logo, urun],
      bagimliliklar: {
        fetcher: fetcherIle({
          [logo]: { govde: logoBayt },
          [urun]: { govde: urunBayt },
        }),
        resolveHost,
        kararIstemcisi: istemci,
      },
    });

    expect(create).toHaveBeenCalledTimes(2);
    expect(sonuc.gorseller).toHaveLength(1);
    expect(sonuc.gorseller[0].kaynakGorsel).toBe(urun);
    expect(sonuc.reddedilenler).toEqual([{ kaynakGorsel: logo, sebep: "logo-veya-yer-tutucu" }]);
    expect(yuklenen).toHaveLength(1);
  });

  it("karar istemcisi ve Gemini anahtarı yokken fail-closed çalışır ve doğrulanmamış görseli depoya yazmaz", async () => {
    r2Kapat();
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_API_KEY", "");
    const urun = "https://firma.example/urun/ceket.jpg";
    const { admin, yuklenen } = depoSayaci();

    const sonuc = await kaynakGorselleriniHazirla({
      admin,
      slug: "deneme-vitrin",
      kaynakSayfa: "https://firma.example/urun/ceket",
      adaylar: [urun],
      bagimliliklar: {
        fetcher: fetcherIle({ [urun]: { govde: await fotograf(900, 900) } }),
        resolveHost,
      },
    });

    expect(sonuc.gorseller).toHaveLength(0);
    expect(sonuc.reddedilenler).toEqual([
      expect.objectContaining({ kaynakGorsel: urun, sebep: "logo-veya-yer-tutucu" }),
    ]);
    expect(yuklenen).toHaveLength(0);
  });
});

describe("ürün görseli indirme başlıkları, 403 referer düşümü ve SSRF yönlendirme koruması", () => {
  it("kaynakSayfa verildiğinde Referer ve User-Agent başlıklarını gönderir", async () => {
    const imgBayt = await fotograf(800, 800);
    const yakalananBasliklar: Headers[] = [];
    const fetcher = vi.fn(async (_input: string, init?: RequestInit) => {
      yakalananBasliklar.push(new Headers(init?.headers));
      return new Response(new Uint8Array(imgBayt), { status: 200 });
    });

    const sonuc = await kaynakGorseliniDogrula("https://cdn.ozel-marka.example/urun/1.jpg", {
      fetcher,
      resolveHost,
      kaynakSayfa: "https://firma.example/urun/etek-123?renk=siyah",
    });

    expect(sonuc.tamam).toBe(true);
    expect(sonuc.genislik).toBe(800);
    expect(yakalananBasliklar).toHaveLength(1);
    expect(yakalananBasliklar[0].get("referer")).toBe("https://firma.example/");
    expect(yakalananBasliklar[0].get("user-agent")).toBe(
      "Mozilla/5.0 (compatible; VixrexCatalogVerifier/1.0; +https://www.vixrex.com)",
    );
  });

  it("Referer varken 403 dönen üretici CDN'inde Referer'sız ikinci denemeyle görseli indirir", async () => {
    const imgBayt = await fotograf(900, 900);
    const istekRefererleri: Array<string | null> = [];
    const fetcher = vi.fn(async (_input: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      const ref = headers.get("referer");
      istekRefererleri.push(ref);
      if (ref) {
        return new Response("forbidden", { status: 403 });
      }
      return new Response(new Uint8Array(imgBayt), { status: 200 });
    });

    const sonuc = await kaynakGorseliniDogrula("https://cdn.uretici.example/urun/ceket.jpg", {
      fetcher,
      resolveHost,
      kaynakSayfa: "https://uretici.example/ceket",
    });

    expect(sonuc.tamam).toBe(true);
    expect(sonuc.genislik).toBe(900);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(istekRefererleri).toEqual(["https://uretici.example/", null]);
  });

  it("302 yönlendirmesinde 127.0.0.1 SSRF hedefini reddeder ve ikinci isteği atmaz", async () => {
    const fetcher = vi.fn(async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://127.0.0.1/gizli.jpg" },
      }),
    );

    const sonuc = await kaynakGorseliniDogrula("https://firma.example/urun/yonlendir.jpg", {
      fetcher,
      resolveHost,
      kaynakSayfa: "https://firma.example/urun",
    });

    expect(sonuc).toEqual({ tamam: false, sebep: "erisilemedi" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("paylaşımlı R2 üretici görsel önbelleği", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function r2EnvAc() {
    vi.stubEnv("R2_ACCOUNT_ID", "acct999");
    vi.stubEnv("R2_ACCESS_KEY_ID", "KEYID");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "SECRETKEY");
    vi.stubEnv("R2_BUCKET_NAME", "vixrex-images");
    vi.stubEnv("R2_PUBLIC_URL", "https://cdn.vixrex.com");
    vi.stubEnv("NEXT_PUBLIC_R2_PUBLIC_URL", "https://cdn.vixrex.com");
  }

  const bosAdmin = {
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://supa.example/${yol}` } }),
      }),
    },
  };

  it("R2 cache-hit durumunda kaynak GET ve R2 PUT atmadan mevcut paylaşımlı URL'i döndürür", async () => {
    r2EnvAc();
    const kaynakUrl = "https://Firma.Example/urun/101.jpg?size=large#frag";
    const normalized = "https://firma.example/urun/101.jpg?size=large";
    const hash = createHash("sha256").update(normalized).digest("hex").slice(0, 24);
    const beklenenYol = `_shared/products/fatura/u-${hash}.jpg`;
    const cagrilar: Array<{ method: string; url: string }> = [];

    const fetcher = vi.fn(async (input: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      cagrilar.push({ method, url: input });
      if (method === "HEAD") {
        expect(input).toBe(`https://acct999.r2.cloudflarestorage.com/vixrex-images/${beklenenYol}`);
        return new Response(null, {
          status: 200,
          headers: { "x-amz-meta-width": "1200", "x-amz-meta-height": "900" },
        });
      }
      throw new Error(`Beklenmeyen istek: ${method} ${input}`);
    });

    const sonuc = await kaynakGorselleriniHazirla({
      admin: bosAdmin,
      slug: "magaza-a",
      kaynakSayfa: "https://firma.example/urun/101",
      adaylar: [kaynakUrl],
      bagimliliklar: { fetcher, resolveHost },
    });

    expect(sonuc.gorseller).toEqual([
      {
        url: `https://cdn.vixrex.com/${beklenenYol}`,
        kaynakGorsel: kaynakUrl,
        kaynakSayfa: "https://firma.example/urun/101",
        genislik: 1200,
        yukseklik: 900,
      },
    ]);
    expect(cagrilar.filter((c) => c.method === "HEAD")).toHaveLength(1);
    expect(cagrilar.filter((c) => c.method === "GET")).toHaveLength(0);
    expect(cagrilar.filter((c) => c.method === "PUT")).toHaveLength(0);
  });

  it("R2 cache-miss durumunda resmi JPEG ve PNG görselleri yeniden kodlamadan ham baytlarıyla ve orijinal MIME/uzantısıyla PUT atar", async () => {
    r2EnvAc();
    const jpgUrl = "https://firma.example/urun/202.jpg";
    const pngUrl = "https://firma.example/urun/203.png";
    const jpgHash = createHash("sha256").update(jpgUrl).digest("hex").slice(0, 24);
    const pngHash = createHash("sha256").update(pngUrl).digest("hex").slice(0, 24);
    const beklenenJpgYol = `_shared/products/fatura/u-${jpgHash}.jpg`;
    const beklenenPngYol = `_shared/products/fatura/u-${pngHash}.png`;
    const jpgBayt = await fotograf(2200, 1800);
    const pngBayt = await sharp({
      create: { width: 1900, height: 1900, channels: 4, background: { r: 24, g: 82, b: 170, alpha: 0 } },
    })
      .png()
      .toBuffer();

    const putCagrilar: Array<{ url: string; headers: Record<string, string>; body: Uint8Array }> = [];

    const fetcher = vi.fn(async (input: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "HEAD") return new Response(null, { status: 404 });
      if (method === "GET" && input === jpgUrl) {
        return new Response(new Uint8Array(jpgBayt), { status: 200 });
      }
      if (method === "GET" && input === pngUrl) {
        return new Response(new Uint8Array(pngBayt), { status: 200 });
      }
      if (method === "PUT") {
        const rawBody = init?.body instanceof Uint8Array ? init.body : new Uint8Array(init?.body as ArrayBuffer);
        putCagrilar.push({
          url: input,
          headers: (init?.headers ?? {}) as Record<string, string>,
          body: rawBody,
        });
        return new Response(null, { status: 200 });
      }
      return new Response("yok", { status: 404 });
    });

    const sonuc = await kaynakGorselleriniHazirla({
      admin: bosAdmin,
      slug: "magaza-b",
      kaynakSayfa: "https://firma.example/urun/202",
      adaylar: [jpgUrl, pngUrl],
      bagimliliklar: { fetcher, resolveHost, kararIstemcisi: { decisions: { create: async () => ({ answers: { gercek_urun_gorseli: { type: "noul", noul: 0.95 } } }) } } as UrunGorseliKararIstegi },
    });

    expect(sonuc.gorseller).toHaveLength(2);
    expect(sonuc.gorseller[0].url).toBe(`https://cdn.vixrex.com/${beklenenJpgYol}`);
    expect(sonuc.gorseller[1].url).toBe(`https://cdn.vixrex.com/${beklenenPngYol}`);
    expect(putCagrilar).toHaveLength(2);

    const jpgPut = putCagrilar.find((p) => p.url.endsWith(beklenenJpgYol))!;
    expect(jpgPut.url).toBe(`https://acct999.r2.cloudflarestorage.com/vixrex-images/${beklenenJpgYol}`);
    expect(jpgPut.headers["content-type"]).toBe("image/jpeg");
    expect(jpgPut.headers["x-amz-meta-width"]).toBe("2200");
    expect(jpgPut.headers["x-amz-meta-height"]).toBe("1800");
    expect(Buffer.from(jpgPut.body).equals(jpgBayt)).toBe(true);

    const pngPut = putCagrilar.find((p) => p.url.endsWith(beklenenPngYol))!;
    expect(pngPut.url).toBe(`https://acct999.r2.cloudflarestorage.com/vixrex-images/${beklenenPngYol}`);
    expect(pngPut.headers["content-type"]).toBe("image/png");
    expect(pngPut.headers["x-amz-meta-width"]).toBe("1900");
    expect(pngPut.headers["x-amz-meta-height"]).toBe("1900");
    expect(Buffer.from(pngPut.body).equals(pngBayt)).toBe(true);
  });

  it("SSRF veya logo URL'lerinde hiçbir R2 HEAD veya PUT isteği atmaz", async () => {
    r2EnvAc();
    const fetcher = vi.fn();

    const sonuc = await kaynakGorselleriniHazirla({
      admin: bosAdmin,
      slug: "magaza-c",
      kaynakSayfa: "https://firma.example/urun/303",
      adaylar: [
        "https://127.0.0.1/secret.jpg",
        "https://localhost/internal.jpg",
        "https://firma.example/assets/logo.svg",
        "http://firma.example/http-only.jpg",
      ],
      bagimliliklar: { fetcher, resolveHost },
    });

    expect(sonuc.gorseller).toHaveLength(0);
    expect(sonuc.reddedilenler).toHaveLength(4);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("R2 ortam değişkenleri [SENSITIVE] yer tutucusuysa r2Yapilandirmasi null döner ve gorselDepoyaYukle Supabase shelf-images yedeğine yazar", async () => {
    vi.stubEnv("R2_ACCOUNT_ID", "[SENSITIVE]");
    vi.stubEnv("R2_ACCESS_KEY_ID", "[SENSITIVE]");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "[SENSITIVE]");
    vi.stubEnv("R2_BUCKET_NAME", "[SENSITIVE]");
    vi.stubEnv("R2_PUBLIC_URL", "[SENSITIVE]");
    vi.stubEnv("NEXT_PUBLIC_R2_PUBLIC_URL", "[SENSITIVE]");

    expect(r2Yapilandirmasi()).toBeNull();

    const uploadCagrilari: Array<{ kova: string; yol: string }> = [];
    const mockAdmin = {
      storage: {
        from: (kova: string) => ({
          upload: async (yol: string) => {
            uploadCagrilari.push({ kova, yol });
            return { error: null };
          },
          getPublicUrl: (yol: string) => ({
            data: { publicUrl: `https://supa.example/storage/${kova}/${yol}` },
          }),
        }),
      },
    };

    const url = await gorselDepoyaYukle({
      admin: mockAdmin,
      yol: "vitrin-1/products/fatura/test.webp",
      bayt: new Uint8Array([1, 2, 3, 4]),
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: true,
    });

    expect(url).toBe("https://supa.example/storage/shelf-images/vitrin-1/products/fatura/test.webp");
    expect(uploadCagrilari).toEqual([
      { kova: "shelf-images", yol: "vitrin-1/products/fatura/test.webp" },
    ]);
  });

  it("VERCEL_ENV=preview iken R2 PUT 403 dönerse Supabase shelf-images yedeğine düşer; production iken depoya-yazilamadi verir", async () => {
    r2EnvAc();
    const kaynakUrl = "https://firma.example/urun/fallback-403.jpg";
    const jpgBayt = await fotograf(800, 600);

    const olusturFetcher = () =>
      vi.fn(async (input: string, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        if (method === "HEAD") return new Response(null, { status: 404 });
        if (method === "GET" && input === kaynakUrl) {
          return new Response(new Uint8Array(jpgBayt), { status: 200 });
        }
        if (method === "PUT") {
          return new Response("forbidden", { status: 403 });
        }
        return new Response("yok", { status: 404 });
      });

    const yuklenenYollar: string[] = [];
    const yedekAdmin = {
      storage: {
        from: () => ({
          upload: async (yol: string) => {
            yuklenenYollar.push(yol);
            return { error: null };
          },
          getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://supa.example/${yol}` } }),
        }),
      },
    };

    vi.stubEnv("VERCEL_ENV", "preview");
    const previewSonuc = await kaynakGorselleriniHazirla({
      admin: yedekAdmin,
      slug: "deneme-preview",
      kaynakSayfa: "https://firma.example/urun/fallback-403",
      adaylar: [kaynakUrl],
      bagimliliklar: { fetcher: olusturFetcher(), resolveHost, kararIstemcisi: { decisions: { create: async () => ({ answers: { gercek_urun_gorseli: { type: "noul", noul: 0.95 } } }) } } as UrunGorseliKararIstegi },
    });

    expect(previewSonuc.gorseller).toHaveLength(1);
    expect(previewSonuc.gorseller[0].url).toContain("https://supa.example/deneme-preview/products/fatura/");
    expect(previewSonuc.reddedilenler).toEqual([]);
    expect(previewSonuc.altyapiSorunu).toBe(false);
    expect(yuklenenYollar).toHaveLength(1);

    vi.stubEnv("VERCEL_ENV", "production");
    const prodSonuc = await kaynakGorselleriniHazirla({
      admin: yedekAdmin,
      slug: "deneme-prod",
      kaynakSayfa: "https://firma.example/urun/fallback-403",
      adaylar: [kaynakUrl],
      bagimliliklar: { fetcher: olusturFetcher(), resolveHost, kararIstemcisi: { decisions: { create: async () => ({ answers: { gercek_urun_gorseli: { type: "noul", noul: 0.95 } } }) } } as UrunGorseliKararIstegi },
    });

    expect(prodSonuc.gorseller).toHaveLength(0);
    expect(prodSonuc.altyapiSorunu).toBe(true);
    expect(prodSonuc.reddedilenler).toEqual([
      { kaynakGorsel: kaynakUrl, sebep: "depoya-yazilamadi" },
    ]);
  });
});

import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { gorselsizSatirlariTamamla, kaynakGorseliniDogrula, kaynakGorselleriniHazirla, sayfaGorselAyikla } from "@/lib/faturaGorsel";
import type { GoruSatiri } from "@/lib/faturaGoru";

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

  it("erişim hatası ve firma logosu reddedilir; diğer geçerli görseller kabul edilir", async () => {
    const kirik = "https://firma.example/yok.jpg";
    const kucuk = "https://firma.example/kucuk.jpg";
    const bos = "https://firma.example/beyaz.jpg";
    const logo = "https://firma.example/assets/logo.jpg";
    const fetcher = fetcherIle({
      [kucuk]: { govde: await fotograf(200, 200) },
      [bos]: { govde: await duzRenk(1200, 1200) },
      [logo]: { govde: await fotograf(900, 900) },
    });

    expect((await kaynakGorseliniDogrula(kirik, { fetcher, resolveHost })).sebep).toBe("acilmadi");
    expect((await kaynakGorseliniDogrula(kucuk, { fetcher, resolveHost })).tamam).toBe(true);
    expect((await kaynakGorseliniDogrula(bos, { fetcher, resolveHost })).tamam).toBe(true);
    expect(await kaynakGorseliniDogrula(logo, { fetcher, resolveHost })).toEqual({
      tamam: false,
      sebep: "logo-veya-yer-tutucu",
    });
  });

  it("görsel olmayan içerik ve aşırı en-boy oranlı banner reddedilir", async () => {
    const html = "https://firma.example/sayfa.jpg";
    const banner = "https://firma.example/kapak.jpg";
    const fetcher = fetcherIle({
      [html]: { govde: "<html>merhaba dunya bu bir gorsel degil</html>" },
      [banner]: { govde: await fotograf(4800, 1200) },
    });

    expect((await kaynakGorseliniDogrula(html, { fetcher, resolveHost })).sebep).toBe("gorsel-degil");
    expect(await kaynakGorseliniDogrula(banner, { fetcher, resolveHost })).toEqual({
      tamam: false,
      sebep: "logo-veya-yer-tutucu",
    });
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
      },
    });

    expect(sonuc.gorseller).toHaveLength(0);
    expect(sonuc.altyapiSorunu).toBe(true);
    expect(sonuc.reddedilenler[0].sebep).toBe("depoya-yazilamadi");
  });
});

function satir(ek: Partial<GoruSatiri>): GoruSatiri {
  return {
    hamSatir: "ELT1302", model: "ELT1302", ad: "Elit Erkek Fanila", barkod: "",
    varyant: "", beden: "L", marka: "Tutku", adet: 2, birim: "Adet", birimFiyat: 100, tutar: 200,
    okumaGuveni: 0.9, siteSayfa: "https://sehermensucat.com/elt1302", dogrulamaDurumu: "Doğrulandı",
    ...ek,
  };
}

describe("resmî sayfadan ürün fotoğrafı çıkarma", () => {
  const GERCEK_SAYFA = `<html><head>
    <meta property="og:image" content="https://cdn.myikas.com/images/74e89546/image_1080.jpg"/>
    </head><body><img src="https://cdn.myikas.com/images/theme-images/tema.webp"/></body></html>`;

  it("gerçek sayfadaki og:image adresini çıkarır, tema görselini değil", () => {
    expect(sayfaGorselAyikla(GERCEK_SAYFA, "https://sehermensucat.com/elt1302"))
      .toEqual(["https://cdn.myikas.com/images/74e89546/image_1080.jpg"]);
  });

  it("göreli adres sayfaya göre çözülür, güvenli olmayan adres reddedilir", () => {
    const html = `<meta property="og:image" content="/img/urun.jpg"/>
      <meta name="twitter:image" content="data:image/png;base64,AAA"/>`;
    expect(sayfaGorselAyikla(html, "https://firma.example/urun/1"))
      .toEqual(["https://firma.example/img/urun.jpg"]);
  });

  it("görsel içermeyen sayfa boş döner; satır olduğu gibi kalır", async () => {
    const bos = satir({});
    const sonuc = await gorselsizSatirlariTamamla({
      satirlar: [bos],
      bagimliliklar: { fetcher: async () => new Response("<html><body>yazi</body></html>", { status: 200 }) },
    });
    expect(sonuc[0]).toBe(bos);
  });

  it("bir satırın sayfası açılamazsa yalnız o satır etkilenmez, diğerleri tamamlanır", async () => {
    const kirik = satir({ siteSayfa: "https://firma.example/urun/yok" });
    const saglam = satir({ siteSayfa: "https://firma.example/urun/1" });
    const sonuc = await gorselsizSatirlariTamamla({
      satirlar: [kirik, saglam],
      bagimliliklar: {
        fetcher: async (adres: string) => adres.includes("/urun/1")
          ? new Response(GERCEK_SAYFA, { status: 200 })
          : new Response("", { status: 500 }),
      },
    });
    expect(sonuc[0]).toBe(kirik);
    expect(sonuc[1].siteGorsel).toBe("https://cdn.myikas.com/images/74e89546/image_1080.jpg");
  });

  it("görseli olan satıra dokunulmaz, sayfa yeniden açılmaz", async () => {
    let istek = 0;
    const dolu = satir({ siteGorsel: "https://cdn.myikas.com/mevcut.jpg", siteGorseller: ["https://cdn.myikas.com/mevcut.jpg"] });
    const sonuc = await gorselsizSatirlariTamamla({
      satirlar: [dolu],
      bagimliliklar: { fetcher: async () => { istek += 1; return new Response(GERCEK_SAYFA); } },
    });
    expect(sonuc[0]).toBe(dolu);
    expect(istek).toBe(0);
  });

  it("Bulunamadı satırına fotoğraf yapıştırılmaz", async () => {
    let istek = 0;
    const sat = satir({ dogrulamaDurumu: "Bulunamadı" });
    const sonuc = await gorselsizSatirlariTamamla({
      satirlar: [sat],
      bagimliliklar: { fetcher: async () => { istek += 1; return new Response(GERCEK_SAYFA); } },
    });
    expect(sonuc[0]).toBe(sat);
    expect(istek).toBe(0);
  });

  it("özel veya güvenli olmayan adrese istek atılmaz", async () => {
    let istek = 0;
    const fetcher = async () => { istek += 1; return new Response(GERCEK_SAYFA); };
    const [yerel, http] = await gorselsizSatirlariTamamla({
      satirlar: [satir({ siteSayfa: "https://localhost/urun" }), satir({ siteSayfa: "http://firma.example/urun" })],
      bagimliliklar: { fetcher },
    });
    expect(istek).toBe(0);
    expect(yerel.siteGorsel).toBeUndefined();
    expect(http.siteGorsel).toBeUndefined();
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
    const beklenenYol = `_shared/products/fatura/u-${hash}.webp`;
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

  it("R2 cache-miss durumunda kaynağı indirir, kanonik .webp olarak metadata ile PUT atar", async () => {
    r2EnvAc();
    const kaynakUrl = "https://firma.example/urun/202.jpg";
    const hash = createHash("sha256").update(kaynakUrl).digest("hex").slice(0, 24);
    const beklenenYol = `_shared/products/fatura/u-${hash}.webp`;
    const jpgBayt = await fotograf(800, 600);
    const putCagrilar: Array<{ url: string; headers: Record<string, string> }> = [];

    const fetcher = vi.fn(async (input: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "HEAD") return new Response(null, { status: 404 });
      if (method === "GET" && input === kaynakUrl) {
        return new Response(new Uint8Array(jpgBayt), { status: 200 });
      }
      if (method === "PUT") {
        putCagrilar.push({ url: input, headers: (init?.headers ?? {}) as Record<string, string> });
        return new Response(null, { status: 200 });
      }
      return new Response("yok", { status: 404 });
    });

    const sonuc = await kaynakGorselleriniHazirla({
      admin: bosAdmin,
      slug: "magaza-b",
      kaynakSayfa: "https://firma.example/urun/202",
      adaylar: [kaynakUrl],
      bagimliliklar: { fetcher, resolveHost },
    });

    expect(sonuc.gorseller).toHaveLength(1);
    expect(sonuc.gorseller[0].url).toBe(`https://cdn.vixrex.com/${beklenenYol}`);
    expect(putCagrilar).toHaveLength(1);
    expect(putCagrilar[0].url).toBe(`https://acct999.r2.cloudflarestorage.com/vixrex-images/${beklenenYol}`);
    expect(putCagrilar[0].headers["content-type"]).toBe("image/webp");
    expect(putCagrilar[0].headers["x-amz-meta-width"]).toBe("800");
    expect(putCagrilar[0].headers["x-amz-meta-height"]).toBe("600");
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
        "https://firma.example/assets/logo.png",
        "http://firma.example/http-only.jpg",
      ],
      bagimliliklar: { fetcher, resolveHost },
    });

    expect(sonuc.gorseller).toHaveLength(0);
    expect(sonuc.reddedilenler).toHaveLength(4);
    expect(fetcher).not.toHaveBeenCalled();
  });
});

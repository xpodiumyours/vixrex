import { describe, expect, it } from "vitest";
import {
  fiyatiGirilenKartlariYayinlaAkisi,
  sahipSecimleriniKaydetParcali,
} from "@/components/owner/InvoiceToProducts";
import type { SatirDurumu } from "@/components/owner/faturaTezgahYardimcilari";
import { kartDegerlendir } from "@/lib/faturaKartDurumu";

const ISLEM = "22222222-2222-4222-8222-222222222222";
const SLUG = "deneme-vitrin";

function kart(i: number): SatirDurumu {
  return {
    model: `M-${i}`,
    ad: `Ürün ${i}`,
    barkod: "",
    varyant: "",
    beden: "",
    adet: 1,
    birim: "adet",
    alisBirimFiyat: 10,
    satirToplam: 10,
    guven: 1,
    sonuc: "kanitli",
    katalog: null,
    satisFiyati: String(20 + i),
    onayli: true,
    kategoriId: "",
    stok: "1",
    stokOnaylandi: true,
    esnafGorselleri: [],
  };
}

interface Cagri {
  url: string;
  method: string;
  body: {
    satirlar?: Array<{ satirSirasi: number; sahipDurumu: { satisFiyati: string } }>;
    products?: unknown[];
    productIds?: string[];
  };
}

function jsonCevap(govde: unknown, durum = 200) {
  return new Response(JSON.stringify(govde), {
    status: durum,
    headers: { "Content-Type": "application/json" },
  });
}

function sahteFetcher(cagrilar: Cagri[], hataDilimi: number | null = null) {
  const urunSayaci = { deger: 0 };
  let putSayaci = 0;
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    cagrilar.push({ url, method: init?.method ?? "GET", body });
    if (url === "/api/fatura-islem") {
      putSayaci += 1;
      if (hataDilimi !== null && putSayaci === hataDilimi) {
        return jsonCevap({ hata: "İşlem bulunamadı ya da kaydedilemedi." }, 404);
      }
      return jsonCevap({ tamam: true, kaydedilen: body.satirlar.length });
    }
    if (url === "/api/products/batch") {
      const satirlar = body.products.map((_: unknown, i: number) => ({
        sira: i,
        id: `urun-${urunSayaci.deger + i}`,
        ad: `Ürün ${urunSayaci.deger + i}`,
        durum: "taslak",
      }));
      urunSayaci.deger += body.products.length;
      return jsonCevap({ yayinda: 0, hazir: 0, taslak: satirlar.length, hatali: 0, satirlar });
    }
    if (url === "/api/fatura-yayinla") {
      return jsonCevap({
        tuketiciDogrulamasi: "tamam",
        satirlar: body.productIds.map((id: string) => ({ id, durum: "yayinda" })),
      });
    }
    throw new Error(`Beklenmeyen istek: ${url}`);
  }) as typeof fetch;
}

const putlar = (cagrilar: Cagri[]) => cagrilar.filter((c) => c.url === "/api/fatura-islem");

describe("sahipSecimleriniKaydetParcali", () => {
  it("150 satırı 100 + 50 PUT eder ve satır sırası dilim içi değil mutlaktır", async () => {
    const cagrilar: Cagri[] = [];
    const kaydedilecek = Array.from({ length: 150 }, (_, i) => kart(i));
    await sahipSecimleriniKaydetParcali({
      storeSlug: SLUG,
      islemKimligi: ISLEM,
      kaydedilecek,
      fetcher: sahteFetcher(cagrilar),
    });

    const istekler = putlar(cagrilar);
    expect(istekler).toHaveLength(2);
    expect(istekler[0].body.satirlar).toHaveLength(100);
    expect(istekler[0].body.satirlar?.map((s) => s.satirSirasi)).toEqual(
      Array.from({ length: 100 }, (_, i) => i),
    );
    expect(istekler[1].body.satirlar).toHaveLength(50);
    expect(istekler[1].body.satirlar?.map((s) => s.satirSirasi)).toEqual(
      Array.from({ length: 50 }, (_, i) => i + 100),
    );
    expect(istekler[1].body.satirlar?.[0].sahipDurumu.satisFiyati).toBe(kaydedilecek[100].satisFiyati);
    expect(istekler[1].body.satirlar?.[49].sahipDurumu.satisFiyati).toBe(kaydedilecek[149].satisFiyati);
  });

  it("ikinci dilim başarısızsa sunucunun hata mesajını fırlatır ve üçüncü dilimi denemez", async () => {
    const cagrilar: Cagri[] = [];
    await expect(
      sahipSecimleriniKaydetParcali({
        storeSlug: SLUG,
        islemKimligi: ISLEM,
        kaydedilecek: Array.from({ length: 250 }, (_, i) => kart(i)),
        fetcher: sahteFetcher(cagrilar, 2),
      }),
    ).rejects.toThrow("İşlem bulunamadı ya da kaydedilemedi. (100/250 satır kaydedildi)");
    expect(putlar(cagrilar)).toHaveLength(2);
  });

  it("hata gövdesi JSON değilse varsayılan mesajı fırlatır", async () => {
    await expect(
      sahipSecimleriniKaydetParcali({
        storeSlug: SLUG,
        islemKimligi: ISLEM,
        kaydedilecek: [kart(0)],
        fetcher: (async () => new Response("sunucu hatasi", { status: 500 })) as typeof fetch,
      }),
    ).rejects.toThrow("Değişikliklerin kaydedilemedi. Tekrar dene. (0/1 satır kaydedildi)");
  });
});

describe("fiyatiGirilenKartlariYayinlaAkisi 150 satır", () => {
  it("mutlak satır sıralarını koruyarak yayınlar ve /v/<slug>?editor=1&fatura=1 adresine yönlendirir", async () => {
    const cagrilar: Cagri[] = [];
    const satirlar = Array.from({ length: 150 }, (_, i) => kart(i));
    const degerlendirmeler = satirlar.map((satir) =>
      kartDegerlendir({
        satir,
        satisFiyati: Number(satir.satisFiyati),
        stok: Number(satir.stok),
        onaylandi: satir.onayli,
      }),
    );
    let yonlendirilen = "";
    let onUploadedSayisi = 0;

    const sonuc = await fiyatiGirilenKartlariYayinlaAkisi({
      storeSlug: SLUG,
      satirlar,
      degerlendirmeler,
      belge: null,
      categories: [],
      sahipSecimleriniKaydet: (kaydedilecek) =>
        sahipSecimleriniKaydetParcali({
          storeSlug: SLUG,
          islemKimligi: ISLEM,
          kaydedilecek,
          fetcher: sahteFetcher(cagrilar),
        }),
      onUploaded: async () => {
        onUploadedSayisi += 1;
      },
      fetcher: sahteFetcher(cagrilar),
      yonlendir: (hedef) => {
        yonlendirilen = hedef;
      },
    });

    expect(sonuc.yayinaGonderilenSayi).toBe(150);
    expect(yonlendirilen).toBe(`/v/${SLUG}?editor=1&fatura=1`);
    expect(onUploadedSayisi).toBe(1);

    const istekler = putlar(cagrilar);
    expect(istekler).toHaveLength(2);
    expect(istekler[0].body.satirlar?.[99].satirSirasi).toBe(99);
    expect(istekler[1].body.satirlar?.[0].satirSirasi).toBe(100);
    expect(istekler[1].body.satirlar?.[49].satirSirasi).toBe(149);

    const partiler = cagrilar.filter((c) => c.url === "/api/products/batch");
    expect(partiler.map((c) => c.body.products?.length)).toEqual([100, 50]);

    const yayinlar = cagrilar.filter((c) => c.url === "/api/fatura-yayinla");
    expect(yayinlar.map((c) => c.body.productIds?.length)).toEqual([100, 50]);
    expect(yayinlar[0].body.productIds?.[0]).toBe("urun-0");
    expect(yayinlar[0].body.productIds?.[99]).toBe("urun-99");
    expect(yayinlar[1].body.productIds?.[0]).toBe("urun-100");
    expect(yayinlar[1].body.productIds?.[49]).toBe("urun-149");
  });

  it("ilk sahiplik kaydı başarısız olursa ürün partisi hiç başlatılmaz", async () => {
    const cagrilar: Cagri[] = [];
    const satirlar = [kart(0)];
    const degerlendirmeler = satirlar.map((satir) =>
      kartDegerlendir({ satir, satisFiyati: 20, stok: 1, onaylandi: true }),
    );
    await expect(
      fiyatiGirilenKartlariYayinlaAkisi({
        storeSlug: SLUG,
        satirlar,
        degerlendirmeler,
        belge: null,
        categories: [],
        sahipSecimleriniKaydet: () => Promise.reject(new Error("Değişikliklerin kaydedilemedi. Tekrar dene.")),
        onUploaded: async () => {},
        fetcher: sahteFetcher(cagrilar),
        yonlendir: () => {},
      }),
    ).rejects.toThrow("Değişikliklerin kaydedilemedi. Tekrar dene.");
    expect(cagrilar.filter((c) => c.url !== "/api/fatura-islem")).toHaveLength(0);
  });

  it("tanışma görünür kapasitesi doluyken 150 ürünün tamamını taslak kaydeder, kapasiteye sığan ilk ürünleri yayınlayıp kalanları taslak bırakarak vitrine yönlendirir", async () => {
    const cagrilar: Cagri[] = [];
    const satirlar = Array.from({ length: 150 }, (_, i) => kart(i));
    const degerlendirmeler = satirlar.map((satir) =>
      kartDegerlendir({
        satir,
        satisFiyati: Number(satir.satisFiyati),
        stok: Number(satir.stok),
        onaylandi: satir.onayli,
      }),
    );
    let yayinTur = 0;
    let urunSayaci = 0;
    let yonlendirilen = "";

    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      cagrilar.push({ url, method: init?.method ?? "GET", body });
      if (url === "/api/fatura-islem") {
        return jsonCevap({ tamam: true, kaydedilen: body.satirlar.length });
      }
      if (url === "/api/products/batch") {
        const satirListesi = body.products.map((_: unknown, i: number) => ({
          sira: i,
          id: `urun-${urunSayaci + i}`,
          ad: `Ürün ${urunSayaci + i}`,
          durum: "taslak",
        }));
        urunSayaci += body.products.length;
        return jsonCevap({ yayinda: 0, hazir: 0, taslak: satirListesi.length, hatali: 0, satirlar: satirListesi });
      }
      if (url === "/api/fatura-yayinla") {
        yayinTur += 1;
        if (yayinTur === 1) {
          return jsonCevap({
            tamam: true,
            tuketiciDogrulamasi: "tamam",
            yayinda: 25,
            taslak: 75,
            satirlar: (body.productIds as string[]).map((id, idx) => ({
              id,
              durum: idx < 25 ? "yayinda" : "taslak",
            })),
          });
        }
        return jsonCevap(
          {
            hata: "Görünür ürün sınırınıza ulaştınız (25 ürün). Yeni ürün yayınlamak için paketinizi yükseltin.",
            kod: "URUN_KAPASITESI_DOLDU",
          },
          422,
        );
      }
      throw new Error(`Beklenmeyen istek: ${url}`);
    }) as typeof fetch;

    const sonuc = await fiyatiGirilenKartlariYayinlaAkisi({
      storeSlug: SLUG,
      satirlar,
      degerlendirmeler,
      belge: null,
      categories: [],
      sahipSecimleriniKaydet: (kaydedilecek) =>
        sahipSecimleriniKaydetParcali({
          storeSlug: SLUG,
          islemKimligi: ISLEM,
          kaydedilecek,
          fetcher,
        }),
      onUploaded: async () => {},
      fetcher,
      yonlendir: (hedef) => {
        yonlendirilen = hedef;
      },
    });

    expect(sonuc.yayinaGonderilenSayi).toBe(150);
    expect(cagrilar.filter((c) => c.url === "/api/products/batch")).toHaveLength(2);
    expect(cagrilar.filter((c) => c.url === "/api/fatura-yayinla")).toHaveLength(2);
    expect(yonlendirilen).toBe(`/v/${SLUG}?editor=1&fatura=1`);
  });

  it("hiç ürün yayınlanamadan ilk fatura-yayinla diliminde URUN_KAPASITESI_DOLDU dönerse yönlendirme yapmaz ve hata fırlatır", async () => {
    const satirlar = [kart(0)];
    const degerlendirmeler = satirlar.map((satir) =>
      kartDegerlendir({ satir, satisFiyati: 20, stok: 1, onaylandi: true }),
    );
    let yonlendirildi = false;
    const fetcher = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/products/batch") {
        return jsonCevap({
          yayinda: 0,
          hazir: 0,
          taslak: 1,
          hatali: 0,
          satirlar: [{ sira: 0, id: "urun-0", ad: "Ürün 0", durum: "taslak" }],
        });
      }
      return jsonCevap(
        {
          hata: "Görünür ürün sınırınıza ulaştınız (25 ürün). Yeni ürün yayınlamak için paketinizi yükseltin.",
          kod: "URUN_KAPASITESI_DOLDU",
        },
        422,
      );
    }) as typeof fetch;

    await expect(
      fiyatiGirilenKartlariYayinlaAkisi({
        storeSlug: SLUG,
        satirlar,
        degerlendirmeler,
        belge: null,
        categories: [],
        sahipSecimleriniKaydet: async () => {},
        onUploaded: async () => {},
        fetcher,
        yonlendir: () => {
          yonlendirildi = true;
        },
      }),
    ).rejects.toThrow("Görünür ürün sınırınıza ulaştınız");
    expect(yonlendirildi).toBe(false);
  });

  it("fatura-yayinla yanıtında taslak slug yeni gerçek slug ile dönerse sonraki dilim ve yönlendirme güncel slug kullanır", async () => {
    const cagrilar: Array<{ url: string; body: Record<string, unknown> }> = [];
    const satirlar = Array.from({ length: 120 }, (_, i) => kart(i));
    const degerlendirmeler = satirlar.map((satir) =>
      kartDegerlendir({
        satir,
        satisFiyati: Number(satir.satisFiyati),
        stok: Number(satir.stok),
        onaylandi: satir.onayli,
      }),
    );
    let urunSayaci = 0;
    let yayinTur = 0;
    let yonlendirilen = "";

    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      cagrilar.push({ url, body });
      if (url === "/api/products/batch") {
        const products = body.products as unknown[];
        const satirListesi = products.map((_, i) => ({
          sira: i,
          id: `urun-${urunSayaci + i}`,
          ad: `Ürün ${urunSayaci + i}`,
          durum: "taslak",
        }));
        urunSayaci += products.length;
        return jsonCevap({ yayinda: 0, hazir: 0, taslak: satirListesi.length, hatali: 0, satirlar: satirListesi });
      }
      if (url === "/api/fatura-yayinla") {
        yayinTur += 1;
        const productIds = body.productIds as string[];
        return jsonCevap({
          tamam: true,
          slug: yayinTur === 1 ? "casper-butik" : "casper-butik",
          tuketiciDogrulamasi: "tamam",
          yayinda: productIds.length,
          taslak: 0,
          satirlar: productIds.map((id) => ({ id, durum: "yayinda" })),
        });
      }
      throw new Error(`Beklenmeyen istek: ${url}`);
    }) as typeof fetch;

    const sonuc = await fiyatiGirilenKartlariYayinlaAkisi({
      storeSlug: "taslak-99999",
      satirlar,
      degerlendirmeler,
      belge: null,
      categories: [],
      sahipSecimleriniKaydet: async () => {},
      onUploaded: async () => {},
      fetcher,
      yonlendir: (hedef) => {
        yonlendirilen = hedef;
      },
    });

    const yayinIstekleri = cagrilar.filter((c) => c.url === "/api/fatura-yayinla");
    expect(yayinIstekleri).toHaveLength(2);
    expect(yayinIstekleri[0]?.body.slug).toBe("taslak-99999");
    expect(yayinIstekleri[1]?.body.slug).toBe("casper-butik");
    expect(sonuc.hedefUrl).toBe("/v/casper-butik?editor=1&fatura=1");
    expect(yonlendirilen).toBe("/v/casper-butik?editor=1&fatura=1");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  gorselHakKaydiniRaporla,
  ureticiAlanAdiEslesiyorMu,
  ureticiIzinAnahtariOlustur,
  ureticiIzinOnbellegindenOku,
  ureticiIzinOnbellegineYaz,
  ureticiIzinOnbelleginiTemizle,
} from "@/lib/faturaGorselHakDenetimi";
import {
  kanonikGtinDogrula,
  kanonikMagazaKodu,
  ureticiGtinHavuzunaYaz,
  ureticiGtinHavuzundanOku,
} from "@/lib/ureticiGtinHavuzu";
import { faturaUrunGorselleriniAktar } from "@/lib/faturaUrunHazirlama";
import { sanitizePermissionText } from "@/lib/supplierPermissionRequest";
import {
  fingerprintClient,
  fingerprintSharedNetworkClient,
  normalizeClientIp,
} from "@/lib/rentDemoSecurity";

describe("Tekil Google kimlik, GS1 GTIN uretici havuzu, Kural 32 ve ortak Wi-Fi", () => {
  afterEach(() => {
    ureticiIzinOnbelleginiTemizle();
    vi.unstubAllEnvs();
  });

  it("kanonikMagazaKodu tum magaza kimliklerini tekil VIXREX-8HEX formatina sabitler", () => {
    expect(kanonikMagazaKodu("aabbccdd-1111-4222-8333-444455556666")).toBe("VIXREX-AABBCCDD");
    expect(kanonikMagazaKodu("aabbccdd-1111-4222-8333-444455556666", "vixrex-1234abcd")).toBe(
      "VIXREX-1234ABCD",
    );
    expect(kanonikMagazaKodu("aabbccdd-1111-4222-8333-444455556666", "VIXREX-aabbccdd-111")).toBe(
      "VIXREX-AABBCCDD",
    );
  });

  it("GS1 GTIN kontrol hanesini dogrular ve uretici GTIN havuzundan 0 acik-web istegiyle cozer", async () => {
    vi.stubEnv("R2_PUBLIC_URL", "https://cdn.vixrex.com");
    vi.stubEnv("NEXT_PUBLIC_R2_PUBLIC_URL", "https://cdn.vixrex.com");

    expect(kanonikGtinDogrula("8690504012345")).toBeNull();
    expect(kanonikGtinDogrula("869050401234")).toBeNull();
    expect(kanonikGtinDogrula("4006381333931")).toBe("4006381333931");

    let kaydedilenSatir: Record<string, unknown> | null = null;
    const sahteAdmin = {
      from(tablo: string) {
        expect(tablo).toBe("manufacturer_gtin_pool");
        return {
          async upsert(deger: Record<string, unknown>) {
            kaydedilenSatir = deger;
            return { error: null };
          },
          select() {
            return {
              eq(_alan: string, gtin: string) {
                return {
                  async maybeSingle() {
                    if (kaydedilenSatir && kaydedilenSatir.gtin === gtin) {
                      return { data: kaydedilenSatir, error: null };
                    }
                    return { data: null, error: null };
                  },
                };
              },
            };
          },
        };
      },
    } as never;

    const esnafMedyasiReddi = await ureticiGtinHavuzunaYaz(sahteAdmin, {
      barkod: "4006381333931",
      brand: "Stabilo",
      canonicalName: "Stabilo Boss Fosforlu Kalem",
      manufacturerDomain: "stabilo.com",
      r2ImageUrls: ["https://cdn.vixrex.com/_shared/products/fatura/stabilo.webp"],
      rightsStatus: "merchant_owned_media",
    });
    expect(esnafMedyasiReddi).toBe(false);

    const yazildi = await ureticiGtinHavuzunaYaz(sahteAdmin, {
      barkod: "4006381333931",
      brand: "Stabilo, VKN 1234567890",
      canonicalName: "Stabilo Boss Fosforlu Kalem, alış fiyatı 22 TL",
      description: "Resmi katalog açıklaması, fatura tutarı 4500 TL",
      manufacturerDomain: "https://www.stabilo.com/tr/urun/boss",
      productPageUrl: "https://www.stabilo.com/tr/urun/boss",
      r2ImageUrls: ["https://cdn.vixrex.com/_shared/products/fatura/stabilo.webp"],
      rightsStatus: "verified_supplier_permission",
    });
    expect(yazildi).toBe(true);
    expect(kaydedilenSatir).toMatchObject({
      gtin: "4006381333931",
      brand: "Stabilo",
      canonical_name: "Stabilo Boss Fosforlu Kalem",
      description: "Resmi katalog açıklaması",
      manufacturer_domain: "stabilo.com",
      rights_status: "verified_supplier_permission",
    });

    const okunan = await ureticiGtinHavuzundanOku(sahteAdmin, "4006381333931");
    expect(okunan?.r2ImageUrls).toEqual([
      "https://cdn.vixrex.com/_shared/products/fatura/stabilo.webp",
    ]);

    const aktarim = await faturaUrunGorselleriniAktar({
      admin: sahteAdmin,
      slug: "kirtasiye-vitrin",
      girdi: {
        name: "Stabilo Boss",
        slug: "stabilo-boss",
        description: "",
        brand: "",
        barcode: "4006381333931",
        categoryId: null,
        priceText: "45 TL",
        priceAmount: 45,
        oldPriceAmount: null,
        currency: "TRY",
        imageUrls: [],
        stockStatus: "in_stock",
        stockQuantity: 12,
        badgeTag: null,
        fulfillmentRegion: null,
        variants: [],
        metadata: {},
      } as never,
      satir: {
        satirId: "satir-1",
        sonuc: "kanitli",
        alisBirimFiyati: 22,
        izinliGorseller: new Set(),
        katalog: null,
      } as never,
    });

    expect(aktarim.gorselDurumu).toBe("depoda");
    expect(aktarim.urunGorselleri).toEqual([
      "https://cdn.vixrex.com/_shared/products/fatura/stabilo.webp",
    ]);
    expect(aktarim.gorselKaynaklari[0]).toMatchObject({
      hakKayitDurumu: "verified_supplier_permission",
      hakIncelemeGerekiyor: false,
    });
  });

  it("ayni resmi uretici alan adindaki dogrulanmis izni yeniden kullanir ve Kural 32 suzgecinde Turkce kelimeleri bozmaz", () => {
    const anahtar = ureticiIzinAnahtariOlustur("Korkmaz", "https://www.korkmazstore.com.tr/urun/a332");
    expect(anahtar).toBe("korkmaz:korkmazstore.com.tr");
    expect(
      ureticiAlanAdiEslesiyorMu(
        "https://cdn.korkmazstore.com.tr/img/a332.webp",
        "korkmazstore.com.tr",
      ),
    ).toBe(true);
    expect(
      ureticiAlanAdiEslesiyorMu(
        "https://sahte-korkmazstore.com.tr/img/a332.webp",
        "korkmazstore.com.tr",
      ),
    ).toBe(false);

    expect(
      gorselHakKaydiniRaporla(
        "https://cdn.korkmazstore.com.tr/img/yeni-urun.webp",
        undefined,
        {
          resmiAlanAdi: "korkmazstore.com.tr",
          ureticiKarari: "verified_supplier_permission",
        },
      ),
    ).toEqual({
      hakKayitDurumu: "verified_supplier_permission",
      hakIncelemeGerekiyor: false,
    });

    ureticiIzinOnbellegineYaz("store:magaza-1", "tutku:sehermensucat.com", "verified_supplier_permission");
    expect(ureticiIzinOnbellegindenOku("store:magaza-1", "tutku:sehermensucat.com")).toBe(
      "verified_supplier_permission",
    );
    expect(ureticiIzinOnbellegindenOku("store:magaza-2", "tutku:sehermensucat.com")).toBeUndefined();

    expect(sanitizePermissionText("Ticari Mutfak Ekipmanları")).toBe("Ticari Mutfak Ekipmanları");
    expect(sanitizePermissionText("Çalışkan Kırtasiye Seti")).toBe("Çalışkan Kırtasiye Seti");
    expect(
      sanitizePermissionText(
        "Tutku İç Giyim, TR12 0006 2000 0001 2345 6789 01, ETTN 550e8400-e29b-41d4-a716-446655440000, cari kod: 991, alış fiyatı: 137 TL, fatura tutarı 18500 TL",
      ),
    ).toBe("Tutku İç Giyim");
  });

  it("sikistirilmis :: IPv6 adreslerini tam /64 on ekine acar ve ortak Wi-Fi kota carpanini en fazla 2 platform ailesiyle sinirlar", () => {
    vi.stubEnv("RATE_LIMIT_SECRET", "ortak-wifi-test-gizli-anahtar-2026");

    expect(normalizeClientIp("2001:0db8:85a3:0000:1111:2222:3333:4444")).toBe(
      "2001:0db8:85a3:0000",
    );
    expect(normalizeClientIp("2001:db8::1")).toBe("2001:0db8:0000:0000");
    expect(normalizeClientIp("2001:db8::abcd:1234:5678:9999")).toBe("2001:0db8:0000:0000");
    expect(normalizeClientIp("fe80::1%eth0")).toBe("fe80:0000:0000:0000");

    const istekMobil = new Request("https://vixrex.com/api/rent-demo", {
      headers: {
        "x-vercel-forwarded-for": "88.240.10.20",
        "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
        "sec-ch-ua-platform": '"iOS"',
      },
    });
    const istekMasaustu = new Request("https://vixrex.com/api/rent-demo", {
      headers: {
        "x-vercel-forwarded-for": "88.240.10.20",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        "sec-ch-ua-platform": '"Windows"',
      },
    });

    expect(fingerprintSharedNetworkClient(istekMobil, { recaptchaVerified: false })).toBe(
      fingerprintClient("88.240.10.20"),
    );
    expect(fingerprintSharedNetworkClient(istekMobil, { recaptchaVerified: true })).not.toBe(
      fingerprintSharedNetworkClient(istekMasaustu, { recaptchaVerified: true }),
    );

    const olasiKovalar = new Set<string>();
    for (let i = 0; i < 32; i += 1) {
      const r = new Request("https://vixrex.com/api/rent-demo", {
        headers: {
          "x-vercel-forwarded-for": "88.240.10.20",
          "user-agent": i % 2 === 0 ? `Mozilla/5.0 (Linux; Android ${i})` : `Mozilla/5.0 (Windows NT ${i})`,
        },
      });
      olasiKovalar.add(fingerprintSharedNetworkClient(r, { recaptchaVerified: true }));
    }
    expect(olasiKovalar.size).toBe(2);
  });
});

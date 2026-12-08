import { afterEach, describe, expect, it, vi } from "vitest";
import {
  gorselHakKaydiniRaporla,
  ureticiAlanAdiEslesiyorMu,
  ureticiIzinAnahtariOlustur,
  ureticiIzinOnbellegindenOku,
  ureticiIzinOnbellegineYaz,
  ureticiIzinOnbelleginiTemizle,
} from "@/lib/faturaGorselHakDenetimi";
import { sanitizePermissionText } from "@/lib/supplierPermissionRequest";
import {
  fingerprintClient,
  fingerprintSharedNetworkClient,
  normalizeClientIp,
} from "@/lib/rentDemoSecurity";

describe("B2B üretici marka izni yeniden kullanımı ve Kural 32 süzgeci", () => {
  afterEach(() => {
    ureticiIzinOnbelleginiTemizle();
    vi.unstubAllEnvs();
  });

  it("aynı resmi üretici alan adı ve alt alan adındaki doğrulanmış izni yeniden kullanır, farklı alan adını reddeder", () => {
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

    expect(
      gorselHakKaydiniRaporla(
        "https://cdn.korkmazstore.com.tr/img/yeni-urun.webp",
        undefined,
        {
          resmiAlanAdi: "korkmazstore.com.tr",
          ureticiKarari: "denied",
        },
      ),
    ).toEqual({
      hakKayitDurumu: "denied",
      hakIncelemeGerekiyor: true,
    });
  });

  it("mağaza bazlı izin önbelleğini diğer mağazalardan izole tutar ve ticari sırları süzgeçten geçirir", () => {
    ureticiIzinOnbellegineYaz("store:magaza-1", "tutku:sehermensucat.com", "verified_supplier_permission");
    expect(ureticiIzinOnbellegindenOku("store:magaza-1", "tutku:sehermensucat.com")).toBe(
      "verified_supplier_permission",
    );
    expect(ureticiIzinOnbellegindenOku("store:magaza-2", "tutku:sehermensucat.com")).toBeUndefined();

    const temiz = sanitizePermissionText(
      "Tutku İç Giyim, TR12 0006 2000 0001 2345 6789 01, ETTN 550e8400-e29b-41d4-a716-446655440000, alış fiyatı: 137 TL, fatura tutarı 18500 TL",
    );
    expect(temiz).toBe("Tutku İç Giyim");
  });

  it("ortak AVM Wi-Fi ağında reCAPTCHA doğrulanmış farklı cihazları sınırlı alt kovalara ayırır, doğrulanmamış istekleri tek IP kovasında kilitler", () => {
    vi.stubEnv("RATE_LIMIT_SECRET", "ortak-wifi-test-gizli-anahtar-2026");

    expect(normalizeClientIp("2001:0db8:85a3:0000:1111:2222:3333:4444")).toBe(
      "2001:0db8:85a3:0000",
    );

    const istekIphone = new Request("https://vixrex.com/api/rent-demo", {
      headers: {
        "x-vercel-forwarded-for": "88.240.10.20",
        "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
        "sec-ch-ua-platform": '"iOS"',
        "accept-language": "tr-TR",
      },
    });
    const istekAndroid = new Request("https://vixrex.com/api/rent-demo", {
      headers: {
        "x-vercel-forwarded-for": "88.240.10.20",
        "user-agent": "Mozilla/5.0 (Linux; Android 15; Pixel 9)",
        "sec-ch-ua-platform": '"Android"',
        "accept-language": "tr-TR,tr;q=0.9",
      },
    });

    const dogrulanmamisA = fingerprintSharedNetworkClient(istekIphone, { recaptchaVerified: false });
    const dogrulanmamisB = fingerprintSharedNetworkClient(istekAndroid, { recaptchaVerified: false });
    expect(dogrulanmamisA).toBe(fingerprintClient("88.240.10.20"));
    expect(dogrulanmamisB).toBe(fingerprintClient("88.240.10.20"));

    const olasiAltKovalar = new Set<string>();
    for (let i = 0; i < 32; i += 1) {
      const r = new Request("https://vixrex.com/api/rent-demo", {
        headers: {
          "x-vercel-forwarded-for": "88.240.10.20",
          "user-agent": `Cihaz-${i}`,
          "sec-ch-ua-platform": `"Platform-${i}"`,
        },
      });
      olasiAltKovalar.add(fingerprintSharedNetworkClient(r, { recaptchaVerified: true }));
    }
    expect(olasiAltKovalar.size).toBeGreaterThan(1);
    expect(olasiAltKovalar.size).toBeLessThanOrEqual(4);
  });
});

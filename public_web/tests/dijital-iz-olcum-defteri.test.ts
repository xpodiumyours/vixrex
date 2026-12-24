import { describe, expect, it, vi } from "vitest";

import {
  aktifDijitalIzKanallariniCoz,
  dijitalIzOlcumDefteriniHazirla,
  gunDegeriniSinirla,
  magazaKisisellestirmeTamlijiniOlc,
  type DijitalIzMagazaGirdisi,
} from "@/lib/dijitalIzOlcumDefteri";
import { cozMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";
import type { GbpPerformanceMetricsSummary } from "@/lib/googleBusinessProfileSync";

const SIMDI = new Date("2026-12-24T12:00:00.000Z");
const SIMDI_MS = SIMDI.getTime();
const BOS_ENV: NodeJS.ProcessEnv = { NODE_ENV: "test" };

const tamMagaza: DijitalIzMagazaGirdisi = {
  id: "123e4567-e89b-12d3-a456-426614174000",
  slug: "ada-butik",
  name: "Ada Butik",
  address: "Caferağa Mah. Moda Cad. No:18",
  province_name: "İstanbul",
  district_name: "Kadıköy",
  whatsapp: "05321234567",
  shelf_image_url: "https://cdn.vixrex.com/kapak.webp",
  google_store_code: "VIXREX-ABC12345",
  google_business_location_name: "locations/1234567890",
};

const proPaket = cozMagazaPaketDurumu(
  { plan_tier: "pro_magaza", premium_expires_at: "2027-06-01T00:00:00.000Z" },
  SIMDI_MS,
);
const tanismaPaket = cozMagazaPaketDurumu(
  { created_at: "2026-12-20T00:00:00.000Z" },
  SIMDI_MS,
);
const pasifPaket = cozMagazaPaketDurumu(
  { plan_tier: "pasif_kartvizit" },
  SIMDI_MS,
);

const gbpMetrikleri: GbpPerformanceMetricsSummary = {
  kaynak: "Google İşletme Profili",
  gun: 7,
  aramaGoruntuleme: 120,
  haritaGoruntuleme: 80,
  vitrinGoruntuleme: 200,
  urunGoruntuleme: 15,
  webSitesiTiklama: 15,
  telefon: 4,
  yolTarifi: 9,
  whatsapp: 0,
};

describe("Sahip dijital iz ölçüm defteri", () => {
  it("aktif 5 katman kanalını paket kotalarından okur", () => {
    const proKanallar = aktifDijitalIzKanallariniCoz(proPaket.kotalar);
    expect(proKanallar.map((kanal) => kanal.kod)).toEqual([
      "googleMerchant",
      "tamGeoDizin",
      "markaRafi",
      "raftaAyirt",
      "googleIsletmeSenkron",
    ]);
    expect(proKanallar.every((kanal) => kanal.acik)).toBe(true);

    const tanismaKanallar = aktifDijitalIzKanallariniCoz(tanismaPaket.kotalar);
    expect(
      tanismaKanallar.find((kanal) => kanal.kod === "googleIsletmeSenkron")?.acik,
    ).toBe(false);

    const pasifKanallar = aktifDijitalIzKanallariniCoz(pasifPaket.kotalar);
    expect(pasifKanallar.every((kanal) => kanal.acik)).toBe(false);
  });

  it("6 zorunlu kişiselleştirme maddesini ölçer ve eksikleri adıyla listeler", () => {
    const tam = magazaKisisellestirmeTamlijiniOlc({
      magaza: tamMagaza,
      yayinliGorselliUrunSayisi: 3,
    });
    expect(tam.toplam).toBe(6);
    expect(tam.tamamlanan).toBe(6);
    expect(tam.yuzde).toBe(100);
    expect(tam.eksikler).toEqual([]);

    const eksik = magazaKisisellestirmeTamlijiniOlc({
      magaza: { ...tamMagaza, whatsapp: "  ", district_name: null },
      yayinliGorselliUrunSayisi: 0,
    });
    expect(eksik.tamamlanan).toBe(3);
    expect(eksik.yuzde).toBe(50);
    expect(eksik.eksikler).toEqual(["İlçe", "WhatsApp", "Yayınlı görselli ürün"]);

    const olculemeyenUrun = magazaKisisellestirmeTamlijiniOlc({
      magaza: tamMagaza,
      yayinliGorselliUrunSayisi: null,
    });
    expect(olculemeyenUrun.eksikler).toEqual(["Yayınlı görselli ürün"]);
  });

  it("gün parametresini 1-90 aralığına sınırlar, verilmemişse 28 gün kullanır", () => {
    expect(gunDegeriniSinirla(undefined)).toBe(28);
    expect(gunDegeriniSinirla("")).toBe(28);
    expect(gunDegeriniSinirla("abc")).toBe(28);
    expect(gunDegeriniSinirla(0)).toBe(1);
    expect(gunDegeriniSinirla(-5)).toBe(1);
    expect(gunDegeriniSinirla(7)).toBe(7);
    expect(gunDegeriniSinirla(500)).toBe(90);
  });

  it("bağlı olmayan Google prizleri için sahte sayı uydurmaz: veri null, durum yapılandırılmadı", async () => {
    const defter = await dijitalIzOlcumDefteriniHazirla({
      magaza: tamMagaza,
      paketDurumu: proPaket,
      env: BOS_ENV,
      simdi: SIMDI,
      yayinliGorselliUrunSayisi: 2,
    });

    for (const blok of [
      defter.olcumler.searchConsole,
      defter.olcumler.merchantReports,
      defter.olcumler.businessProfile,
    ]) {
      expect(blok.bagli).toBe(false);
      expect(blok.veri).toBeNull();
      expect(blok.durum).toBe("yapilandirilmadi");
      expect(blok.olcumTarihi).toBe(SIMDI.toISOString());
      expect(blok.kaynak.length).toBeGreaterThan(0);
    }
    expect(JSON.stringify(defter).toLocaleLowerCase("tr-TR")).not.toContain("seo puan");
  });

  it("varsayılan 28 günlük dönemi sabit tarihe göre hesaplar", async () => {
    const defter = await dijitalIzOlcumDefteriniHazirla({
      magaza: tamMagaza,
      paketDurumu: pasifPaket,
      env: BOS_ENV,
      simdi: SIMDI,
    });
    expect(defter.donem).toEqual({
      gun: 28,
      baslangicTarihi: "2026-11-27",
      bitisTarihi: "2026-12-24",
    });
    expect(defter.magaza).toEqual({ id: tamMagaza.id, slug: "ada-butik", ad: "Ada Butik" });
  });

  it("gerçek okuyucu çıktılarını özetler: Search Console, Merchant ve İşletme Profili", async () => {
    const defter = await dijitalIzOlcumDefteriniHazirla({
      magaza: tamMagaza,
      paketDurumu: proPaket,
      gun: 7,
      env: BOS_ENV,
      providerToken: "provider-token",
      yayinliGorselliUrunSayisi: 4,
      simdi: SIMDI,
      okuyucular: {
        searchConsole: async () => ({
          ok: true,
          satirlar: [
            { anahtarlar: ["/v/ada-butik"], tiklama: 10, gosterim: 20, ctr: 0.5, ortalamaPozisyon: 2 },
            { anahtarlar: ["/v/ada-butik/a"], tiklama: 5, gosterim: 30, ctr: 0.1667, ortalamaPozisyon: 4 },
          ],
        }),
        merchantReports: async () => ({
          ok: true,
          satirlar: [
            { offerId: "VIXREX-ABC12345-1", baslik: "Ürün 1", gosterim: 100, tiklama: 5 },
            { offerId: "VIXREX-ABC12345-1", baslik: "Ürün 1", gosterim: 50, tiklama: 2 },
            { offerId: "VIXREX-ABC12345-2", baslik: "Ürün 2", gosterim: 25, tiklama: 1 },
          ],
        }),
        businessProfile: async () => ({ ok: true, metrics: gbpMetrikleri }),
      },
    });

    expect(defter.olcumler.searchConsole.durum).toBe("hazir");
    expect(defter.olcumler.searchConsole.veri).toEqual({
      tiklama: 15,
      gosterim: 50,
      ctr: 0.3,
      pozisyon: 3.2,
    });
    expect(defter.olcumler.merchantReports.durum).toBe("hazir");
    expect(defter.olcumler.merchantReports.veri).toEqual({
      gosterim: 175,
      tiklama: 8,
      urunSayisi: 2,
    });
    expect(defter.olcumler.businessProfile.durum).toBe("hazir");
    expect(defter.olcumler.businessProfile.veri).toEqual({
      haritaGoruntuleme: 80,
      aramaGoruntuleme: 120,
      yolTarifi: 9,
      telefon: 4,
      webSitesiTiklama: 15,
    });
  });

  it("HTTP hatasını 'hata', yetki hatasını 'yapılandırılmadı' olarak ayırır", async () => {
    const hatali = await dijitalIzOlcumDefteriniHazirla({
      magaza: tamMagaza,
      paketDurumu: proPaket,
      env: BOS_ENV,
      providerToken: "provider-token",
      simdi: SIMDI,
      okuyucular: {
        searchConsole: async () => ({ ok: false, sebep: "HTTP_ERROR", status: 500 }),
        merchantReports: async () => ({ ok: false, sebep: "HTTP_ERROR", status: 403 }),
        businessProfile: async () => ({ ok: false, status: 0 }),
      },
    });
    expect(hatali.olcumler.searchConsole.durum).toBe("hata");
    expect(hatali.olcumler.merchantReports.durum).toBe("yapilandirilmadi");
    expect(hatali.olcumler.businessProfile.durum).toBe("hata");
    expect(hatali.olcumler.searchConsole.veri).toBeNull();

    const firlatan = await dijitalIzOlcumDefteriniHazirla({
      magaza: tamMagaza,
      paketDurumu: proPaket,
      env: BOS_ENV,
      providerToken: "provider-token",
      simdi: SIMDI,
      okuyucular: {
        searchConsole: async () => {
          throw new Error("ağ koptu");
        },
      },
    });
    expect(firlatan.olcumler.searchConsole.durum).toBe("hata");
    expect(firlatan.olcumler.searchConsole.veri).toBeNull();
  });

  it("paket kanalı kapalıysa Merchant ve İşletme Profili dış servisi hiç çağırmaz", async () => {
    const merchantOkuyucu = vi.fn(async () => ({ ok: true as const, satirlar: [] }));
    const gbpOkuyucu = vi.fn(async () => ({ ok: true as const, metrics: gbpMetrikleri }));
    const defter = await dijitalIzOlcumDefteriniHazirla({
      magaza: tamMagaza,
      paketDurumu: pasifPaket,
      env: BOS_ENV,
      providerToken: "provider-token",
      simdi: SIMDI,
      okuyucular: {
        searchConsole: async () => null,
        merchantReports: merchantOkuyucu,
        businessProfile: gbpOkuyucu,
      },
    });
    expect(merchantOkuyucu).not.toHaveBeenCalled();
    expect(gbpOkuyucu).not.toHaveBeenCalled();
    expect(defter.olcumler.merchantReports.durum).toBe("yapilandirilmadi");
    expect(defter.olcumler.businessProfile.durum).toBe("yapilandirilmadi");
  });

  it("İşletme Profili ölçümü için sağlayıcı jetonu ve konum kaynağı şarttır", async () => {
    const gbpOkuyucu = vi.fn(async () => ({ ok: true as const, metrics: gbpMetrikleri }));
    const jetonYok = await dijitalIzOlcumDefteriniHazirla({
      magaza: tamMagaza,
      paketDurumu: proPaket,
      env: BOS_ENV,
      simdi: SIMDI,
      okuyucular: { businessProfile: gbpOkuyucu },
    });
    expect(jetonYok.olcumler.businessProfile.durum).toBe("yapilandirilmadi");

    const konumYok = await dijitalIzOlcumDefteriniHazirla({
      magaza: { ...tamMagaza, google_business_location_name: null },
      paketDurumu: proPaket,
      env: BOS_ENV,
      providerToken: "provider-token",
      simdi: SIMDI,
      okuyucular: { businessProfile: gbpOkuyucu },
    });
    expect(konumYok.olcumler.businessProfile.durum).toBe("yapilandirilmadi");
    expect(gbpOkuyucu).not.toHaveBeenCalled();
  });
});

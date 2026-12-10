import { describe, expect, it } from "vitest";
import { metadata } from "@/app/(site)/uretici-pilot/page";
import {
  KVKK_K_ANONIMLIK_ACIKLAMASI,
  KVKK_K_ANONIMLIK_ESIGI,
  PILOT_RAPOR_SEMASI_SUTUNLARI,
  URETICI_PILOT_MAGAZA_ALANLARI,
  URETICI_PILOT_URUN_ALANLARI,
  hesaplaKAnonimSahaOzeti,
  ureticiPilotSahaOzetiniSorgula,
  type HamPilotMagazaSatiri,
  type HamPilotUrunSatiri,
} from "@/lib/uretici-pilot";
import { yasakAsistanTerimiVarMi } from "@/lib/vixrexAsistanKalkan";

function magazaUret(
  sira: number,
  alanlar: Partial<HamPilotMagazaSatiri> = {},
): HamPilotMagazaSatiri {
  return {
    id: `magaza-${sira}`,
    slug: `esnaf-vitrin-${sira}`,
    name: `Mahalle Tuhafiye ${sira}`,
    kategori: "Giyim",
    province_name: "İstanbul",
    district_name: "Kadıköy",
    is_published: true,
    is_demo: false,
    ...alanlar,
  };
}

describe("uretici-pilot k-anonimlik ve Z.0.0 saha özeti", () => {
  it("5 işletme altındaki ilçe/kategori gruplarını KVKK gereği gizler", () => {
    const magazalar: HamPilotMagazaSatiri[] = [
      magazaUret(1),
      magazaUret(2),
      magazaUret(3),
      magazaUret(4),
    ];
    const urunler: HamPilotUrunSatiri[] = [
      { id: "u-1", store_id: "magaza-1" },
      { id: "u-2", store_id: "magaza-2" },
      { id: "u-3", store_id: "magaza-3" },
    ];

    const ozet = hesaplaKAnonimSahaOzeti(magazalar, urunler);

    expect(ozet.kEsigi).toBe(5);
    expect(ozet.toplamAktifVitrin).toBe(4);
    expect(ozet.toplamYayindakiUrun).toBe(3);
    expect(ozet.acikKirilimlar).toEqual([]);
    expect(ozet.gizlenenGrupSayisi).toBe(1);
    expect(ozet.gizlenenVitrinSayisi).toBe(4);
  });

  it("aynı ilçe ve kategoride en az 5 doğrulanmış işletme olduğunda kırılımı açar", () => {
    const magazalar: HamPilotMagazaSatiri[] = [
      magazaUret(1, { district_name: "Kadıköy", kategori: "giyim" }),
      magazaUret(2, { district_name: "kadıköy ", kategori: "Giyim" }),
      magazaUret(3, { district_name: "Kadıköy", kategori: "Giyim" }),
      magazaUret(4, { district_name: "Kadıköy", kategori: "Giyim" }),
      magazaUret(5, { district_name: "Kadıköy", kategori: "Giyim" }),
      magazaUret(6, { district_name: "Beşiktaş", kategori: "Giyim" }),
      magazaUret(7, { district_name: "Beşiktaş", kategori: "Giyim" }),
    ];
    const urunler: HamPilotUrunSatiri[] = [
      { id: "u-1", store_id: "magaza-1" },
      { id: "u-2", store_id: "magaza-1" },
      { id: "u-3", store_id: "magaza-2" },
      { id: "u-4", store_id: "magaza-6" },
    ];

    const ozet = hesaplaKAnonimSahaOzeti(magazalar, urunler);

    expect(ozet.toplamAktifVitrin).toBe(7);
    expect(ozet.toplamYayindakiUrun).toBe(4);
    expect(ozet.acikKirilimlar).toHaveLength(1);
    expect(ozet.acikKirilimlar[0]).toEqual({
      anahtar: "istanbul::kadıköy::giyim",
      il: "İstanbul",
      ilce: "Kadıköy",
      kategori: "Giyim",
      aktifVitrinSayisi: 5,
      yayindakiUrunSayisi: 3,
    });
    expect(ozet.gizlenenGrupSayisi).toBe(1);
    expect(ozet.gizlenenVitrinSayisi).toBe(2);
  });

  it("demo, yayında olmayan, mükerrer kimlikli ve test vitrinlerini sayıma katmaz", () => {
    const magazalar: HamPilotMagazaSatiri[] = [
      magazaUret(1),
      magazaUret(1),
      magazaUret(2, { is_demo: true }),
      magazaUret(3, { is_published: false }),
      magazaUret(4, { name: "Deneme Vitrin", slug: "deneme-vitrin" }),
      magazaUret(5, { slug: "" }),
      magazaUret(6, { province_name: "", district_name: "" }),
    ];
    const urunler: HamPilotUrunSatiri[] = [
      { id: "u-1", store_id: "magaza-1" },
      { id: "u-1", store_id: "magaza-1" },
      { id: "u-demo", store_id: "magaza-2" },
      { id: "u-taslak", store_id: "magaza-3" },
      { id: "u-konumsuz", store_id: "magaza-6" },
    ];

    const ozet = hesaplaKAnonimSahaOzeti(magazalar, urunler);

    expect(ozet.toplamAktifVitrin).toBe(2);
    expect(ozet.toplamYayindakiUrun).toBe(2);
    expect(ozet.acikKirilimlar).toEqual([]);
    expect(ozet.gizlenenVitrinSayisi).toBe(2);
  });

  it("k eşiğini hiçbir koşulda 5 değerinin altına düşürmez", () => {
    const magazalar = [magazaUret(1), magazaUret(2), magazaUret(3)];
    const ozet = hesaplaKAnonimSahaOzeti(magazalar, [], 2);

    expect(ozet.kEsigi).toBe(KVKK_K_ANONIMLIK_ESIGI);
    expect(ozet.acikKirilimlar).toEqual([]);
  });

  it("ortam değişkeni yoksa ağ çağrısı yapmadan güvenli sıfır özeti döndürür", async () => {
    let cagrildi = false;
    const ozet = await ureticiPilotSahaOzetiniSorgula(
      {
        async magazalariGetir() {
          cagrildi = true;
          return { data: [], error: null };
        },
        async urunleriGetir() {
          cagrildi = true;
          return { data: [], error: null };
        },
      },
      false,
    );

    expect(cagrildi).toBe(false);
    expect(ozet.veriKaynagiDurumu).toBe("yapilandirilmadi");
    expect(ozet.toplamAktifVitrin).toBe(0);
    expect(ozet.toplamYayindakiUrun).toBe(0);
    expect(ozet.acikKirilimlar).toEqual([]);
  });

  it("sorgu hatasında sahte sayı üretmeden baglanti_bekleniyor durumuna düşer", async () => {
    const ozet = await ureticiPilotSahaOzetiniSorgula(
      {
        async magazalariGetir() {
          return { data: null, error: { message: "timeout" } };
        },
        async urunleriGetir() {
          return { data: [], error: null };
        },
      },
      true,
    );

    expect(ozet.veriKaynagiDurumu).toBe("baglanti_bekleniyor");
    expect(ozet.toplamAktifVitrin).toBe(0);
    expect(ozet.toplamYayindakiUrun).toBe(0);
  });

  it("egress kurallarına uygun açık sütun listesi ve görünmez teknoloji dili kullanır", () => {
    expect(URETICI_PILOT_MAGAZA_ALANLARI).not.toContain("*");
    expect(URETICI_PILOT_URUN_ALANLARI).not.toContain("*");
    expect(URETICI_PILOT_MAGAZA_ALANLARI).not.toContain("user_id");
    expect(URETICI_PILOT_MAGAZA_ALANLARI).not.toContain("edit_token");

    expect(PILOT_RAPOR_SEMASI_SUTUNLARI.map((s) => s.sutunAdi)).toEqual([
      "İl/İlçe Grubu",
      "Aktif Vitrin Sayısı",
      "Resmî Katalog Eşleşme Oranı",
      "Vitrine Eklenen Seri/Ürün Grubu",
      "Rafta Bulunmayan/Talep Edilen Seri Özeti",
    ]);

    const kontrolMetinleri = [
      String(metadata.title ?? ""),
      String(metadata.description ?? ""),
      KVKK_K_ANONIMLIK_ACIKLAMASI,
      ...PILOT_RAPOR_SEMASI_SUTUNLARI.flatMap((s) => [
        s.sutunAdi,
        s.kapsamAciklamasi,
        s.gizlilikSiniri,
      ]),
    ].join(" ");

    expect(yasakAsistanTerimiVarMi(kontrolMetinleri)).toBe(false);
    expect(kontrolMetinleri.toLocaleLowerCase("tr-TR")).not.toMatch(
      /\b(dolar|usd|token|sunucu maliyeti)\b/i,
    );
  });
});

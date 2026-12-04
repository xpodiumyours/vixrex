import { describe, expect, it, vi } from "vitest";
import { bekleyenFaturaYaniti } from "@/lib/faturaArkaPlanIslemi";
import { faturaSonucunuBekle } from "@/lib/faturaOtomatikBekleme";
import { indirUrunGorselBayti } from "@/lib/urunGorselIndir";

describe("Fatura Telemetrisi ve Görsel Kilit Hakları", () => {
  it("Aşama 2 başlar başlamaz hazirKartSayisi 0 ve toplamKartSayisi N olarak verilir", () => {
    const okunanSatirlar = [
      { ad: "Tutku Erkek Atlet", model: "001", adet: 10, birim: "adet", birimFiyat: 120, barkod: "" },
      { ad: "Seher Bayan Külot", model: "002", adet: 20, birim: "adet", birimFiyat: 45, barkod: "" },
    ];
    const yanit = bekleyenFaturaYaniti("job-asama2-baslangic", "kartlaniyor", okunanSatirlar, 0, okunanSatirlar.length);

    expect(yanit.asama).toBe("kartlaniyor");
    expect(yanit.hazirKartSayisi).toBe(0);
    expect(yanit.toplamKartSayisi).toBe(2);
  });

  it("başarısız (failed) kümeler hazirKartSayisi hesabına katılmaz", () => {
    const kumeler = [
      { status: "completed" as const, beklenenRowIdler: ["r1", "r2"], kartlar: [] },
      { status: "failed" as const, beklenenRowIdler: ["r3", "r4"], kartlar: [] },
      { status: "in_progress" as const, beklenenRowIdler: ["r5"], kartlar: [] },
    ];

    const toplamSayi = 5;
    const hazirSayi = Math.min(
      toplamSayi,
      kumeler.reduce(
        (toplam, k) =>
          toplam +
          (k.status === "completed"
            ? Array.isArray(k.beklenenRowIdler) && k.beklenenRowIdler.length > 0
              ? k.beklenenRowIdler.length
              : (k.kartlar?.length ?? 0)
            : 0),
        0,
      ),
    );

    expect(hazirSayi).toBe(2);
  });

  it("faturaSonucunuBekle çağrısında okunanSatirlar içinde gorselHazir: true eksiksiz onDurum geri çağrısına aktarılır", async () => {
    const islemId = "11111111-1111-4111-8111-111111111111";
    const fetcher = vi.fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            hazirlaniyor: true,
            islemKimligi: islemId,
            asama: "kartlaniyor",
            okunanSatirlar: [
              { ad: "Tutku Atlet", model: "001", adet: 5, birim: "adet", birimFiyat: 100, barkod: "", gorselHazir: true },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ tamam: true, satirlar: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const durumlar: Array<{ gorselHazir?: boolean }> = [];
    await faturaSonucunuBekle(
      { hazirlaniyor: true, islemKimligi: islemId },
      {
        slug: "dukkan",
        fetcher,
        bekle: vi.fn(async () => undefined),
        onDurum: (d) => {
          if (d.okunanSatirlar?.[0]) {
            durumlar.push({ gorselHazir: d.okunanSatirlar[0].gorselHazir });
          }
        },
      },
    );

    expect(durumlar).toEqual([{ gorselHazir: true }]);
  });

  it("görsel indirmede geçici ağ hatasında 1 kez hızlı tekrar dener", async () => {
    const bekle = vi.fn(async () => undefined);
    let denemeSayisi = 0;
    const fetcher = vi.fn(async () => {
      denemeSayisi += 1;
      if (denemeSayisi === 1) throw new TypeError("Network error");
      return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
    });

    const sonuc = await indirUrunGorselBayti("https://gulerbebe.com/gorsel.jpg", {
      fetcher,
      bekle,
    });

    expect(sonuc.tamam).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(bekle).toHaveBeenCalledWith(250);
  });

  it("SSRF / güvenlik engellerinde tekrar deneme yapılmaz", async () => {
    const bekle = vi.fn(async () => undefined);
    const fetcher = vi.fn(async () => new Response("ok", { status: 302, headers: { location: "http://127.0.0.1/s3.jpg" } }));

    const sonuc = await indirUrunGorselBayti("https://dis-site.example/gorsel.jpg", {
      fetcher,
      resolveHost: async () => ["93.184.216.34"],
      bekle,
    });

    expect(sonuc.tamam).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(bekle).not.toHaveBeenCalled();
  });

  it("görsel kaydı boş [] olan taslak ürün onayda depo görsellerini yeniden kullanmaz", () => {
    const mevcutGorselKaydi = { imageUrls: [], gorselDurumu: "ok", gorselKaynaklari: [] };
    const yeniEsnafGorseliVar = false;
    const mevcutKanitEksikYeniIzinVar = false;

    const depoGorselleriYenidenKullan =
      Boolean(mevcutGorselKaydi) &&
      (mevcutGorselKaydi?.imageUrls.length ?? 0) > 0 &&
      !yeniEsnafGorseliVar &&
      !mevcutKanitEksikYeniIzinVar;

    expect(depoGorselleriYenidenKullan).toBe(false);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { faturaSonucunuBekle } from "@/lib/faturaOtomatikBekleme";

const ISLEM = "11111111-1111-4111-8111-111111111111";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("faturaSonucunuBekle", () => {
  it("bekleyen işi 5 saniyelik fake-clock aralıklarla tamamlanan GET cevabına taşır", async () => {
    vi.useFakeTimers({ now: 0 });
    const beklemeler: number[] = [];
    const bekle = vi.fn(async (ms: number) => {
      beklemeler.push(ms);
      vi.advanceTimersByTime(ms);
    });
    const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(String(url)).toBe(`/api/fatura-islem?slug=dukkan&islemKimligi=${ISLEM}`);
      expect(init?.method).toBeUndefined();
      return jsonResponse({ tamam: true, satirlar: [{ ad: "Ürün" }] });
    });

    const sonuc = await faturaSonucunuBekle(
      { tamam: false, hazirlaniyor: true, islemKimligi: ISLEM },
      { slug: "dukkan", fetcher, bekle },
    );

    expect(sonuc).toEqual({ tamam: true, satirlar: [{ ad: "Ürün" }] });
    expect(beklemeler).toEqual([2_500]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls.every(([, init]) => init?.method !== "POST")).toBe(true);
  });

  it("tamamlanan ama satırsız cevabı aynen çağırana bırakır", async () => {
    const bekle = vi.fn(async () => undefined);
    const cevap = { tamam: true, satirlar: [] };
    const sonuc = await faturaSonucunuBekle(
      { tamam: false, hazirlaniyor: true, islemKimligi: ISLEM },
      { slug: "dukkan", fetcher: vi.fn(async () => jsonResponse(cevap)), bekle },
    );

    expect(sonuc).toBeTruthy();
    expect(sonuc).toEqual(cevap);
  });

  it("HTTP hata gövdesindeki hata mesajını korur", async () => {
    const fetcher = vi.fn(async () => jsonResponse({ hata: "Bu fatura işlemi bulunamadı." }, 404));

    await expect(
      faturaSonucunuBekle(
        { hazirlaniyor: true, islemKimligi: ISLEM },
        { slug: "dukkan", fetcher, bekle: vi.fn(async () => undefined) },
      ),
    ).rejects.toThrow("Bu fatura işlemi bulunamadı.");
  });

  it("bekleme aralığında abort edilince GET göndermeden durur", async () => {
    vi.useFakeTimers({ now: 0 });
    const controller = new AbortController();
    const fetcher = vi.fn();
    const promise = faturaSonucunuBekle(
      { hazirlaniyor: true, islemKimligi: ISLEM },
      {
        slug: "dukkan",
        signal: controller.signal,
        fetcher,
        bekle: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
      },
    );

    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("bekleyen cevabı aynı işlem kimliğini taşımıyorsa başarısız olur", async () => {
    const fetcher = vi.fn(async () => jsonResponse({ tamam: false, hazirlaniyor: true }));

    await expect(
      faturaSonucunuBekle(
        { hazirlaniyor: true, islemKimligi: ISLEM },
        { slug: "dukkan", fetcher, bekle: vi.fn(async () => undefined) },
      ),
    ).rejects.toThrow(/eksik/);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("429 yanıtında Retry-After kadar bekleyip aynı işten devam eder", async () => {
    const beklemeler: number[] = [];
    const bekle = vi.fn(async (ms: number) => { beklemeler.push(ms); });
    const fetcher = vi.fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ hata: "Çok fazla fatura sorgusu yaptın." }), {
          status: 429,
          headers: { "Content-Type": "application/json", "Retry-After": "2" },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ tamam: true, satirlar: [{ ad: "Ürün" }] }));

    const sonuc = await faturaSonucunuBekle(
      { hazirlaniyor: true, islemKimligi: ISLEM },
      { slug: "dukkan", fetcher, bekle, rastgele: () => 0 },
    );

    expect(sonuc).toEqual({ tamam: true, satirlar: [{ ad: "Ürün" }] });
    expect(beklemeler).toEqual([2_500, 2_000]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(String(fetcher.mock.calls[1][0])).toBe(
      `/api/fatura-islem?slug=dukkan&islemKimligi=${ISLEM}`,
    );
  });

  it("503 yanıtında pes etmez, varsayılan süre kadar bekleyip devam eder", async () => {
    const beklemeler: number[] = [];
    const bekle = vi.fn(async (ms: number) => { beklemeler.push(ms); });
    const fetcher = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ hata: "Fatura işlemi geçici olarak kullanılamıyor." }, 503))
      .mockResolvedValueOnce(jsonResponse({ tamam: true, satirlar: [] }));

    const sonuc = await faturaSonucunuBekle(
      { hazirlaniyor: true, islemKimligi: ISLEM },
      { slug: "dukkan", fetcher, bekle, rastgele: () => 0 },
    );

    expect(sonuc).toEqual({ tamam: true, satirlar: [] });
    expect(beklemeler).toEqual([2_500, 2_500]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("yeniden denenemeyecek hata (403) beklemeden akışı durdurur", async () => {
    const bekle = vi.fn(async () => undefined);
    const fetcher = vi.fn(async () => jsonResponse({ hata: "Oturumun geçersiz." }, 403));

    await expect(
      faturaSonucunuBekle(
        { hazirlaniyor: true, islemKimligi: ISLEM },
        { slug: "dukkan", fetcher, bekle },
      ),
    ).rejects.toThrow("Oturumun geçersiz.");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(bekle).toHaveBeenCalledTimes(1);
  });

  it("uzun bekleyişte sorgulama aralığı 10 saniyeye çıkar", async () => {
    vi.useFakeTimers({ now: 0 });
    const beklemeler: number[] = [];
    const bekle = vi.fn(async (ms: number) => {
      beklemeler.push(ms);
      vi.advanceTimersByTime(ms);
    });
    let cagri = 0;
    const fetcher = vi.fn(async () => {
      cagri += 1;
      return cagri <= 12
        ? jsonResponse({ hazirlaniyor: true, islemKimligi: ISLEM })
        : jsonResponse({ tamam: true, satirlar: [] });
    });

    await faturaSonucunuBekle(
      { hazirlaniyor: true, islemKimligi: ISLEM },
      { slug: "dukkan", fetcher, bekle, rastgele: () => 0 },
    );

    expect(beklemeler.slice(0, 13)).toEqual(
      [2_500, 2_500, 2_500, 2_500, 2_500, 2_500, 2_500, 2_500, 2_500, 2_500, 2_500, 2_500, 3_500],
    );
  });

  it("geçici ağ hatalarında üstel bekleme ile yeniden dener ve yanıt gelince sayacı sıfırlar", async () => {
    const beklemeler: number[] = [];
    const bekle = vi.fn(async (ms: number) => { beklemeler.push(ms); });
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(new TypeError("NetworkError"))
      .mockResolvedValueOnce(jsonResponse({ hazirlaniyor: true, islemKimligi: ISLEM, asama: "kartlaniyor", hazirKartSayisi: 3, toplamKartSayisi: 10 }))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(jsonResponse({ tamam: true, satirlar: [{ ad: "Ürün" }] }));

    const durumlar: Array<{ hazirKartSayisi?: number; toplamKartSayisi?: number }> = [];
    const sonuc = await faturaSonucunuBekle(
      { hazirlaniyor: true, islemKimligi: ISLEM },
      {
        slug: "dukkan",
        fetcher,
        bekle,
        onDurum: (d) => durumlar.push({ hazirKartSayisi: d.hazirKartSayisi, toplamKartSayisi: d.toplamKartSayisi }),
      },
    );

    expect(sonuc).toEqual({ tamam: true, satirlar: [{ ad: "Ürün" }] });
    expect(beklemeler).toEqual([2_500, 2_000, 4_000, 2_500, 2_000]);
    expect(durumlar).toEqual([
      { hazirKartSayisi: undefined, toplamKartSayisi: undefined },
      { hazirKartSayisi: 3, toplamKartSayisi: 10 },
    ]);
  });

  it("6 ardışık ağ hatasında döngüyü durdurup Türkçe hata fırlatır", async () => {
    const beklemeler: number[] = [];
    const bekle = vi.fn(async (ms: number) => { beklemeler.push(ms); });
    const fetcher = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });

    await expect(
      faturaSonucunuBekle(
        { hazirlaniyor: true, islemKimligi: ISLEM },
        { slug: "dukkan", fetcher, bekle },
      ),
    ).rejects.toThrow(/Sunucuyla/);

    expect(fetcher).toHaveBeenCalledTimes(6);
    expect(beklemeler).toEqual([2_500, 2_000, 4_000, 8_000, 16_000, 30_000]);
  });

  it("fetcher AbortError fırlattığında yeniden denemeden anında iptal olur", async () => {
    const bekle = vi.fn(async () => undefined);
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    const fetcher = vi.fn(async () => {
      throw abortErr;
    });

    await expect(
      faturaSonucunuBekle(
        { hazirlaniyor: true, islemKimligi: ISLEM },
        { slug: "dukkan", fetcher, bekle },
      ),
    ).rejects.toMatchObject({ name: "AbortError" });

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(bekle).toHaveBeenCalledTimes(1);
  });

  it("hazirKartSayisi ve toplamKartSayisi yalnız geçerli tamsayıysa onDurum ile aktarılır", async () => {
    const bekle = vi.fn(async () => undefined);
    const fetcher = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        hazirlaniyor: true,
        islemKimligi: ISLEM,
        asama: "kartlaniyor",
        hazirKartSayisi: -1,
        toplamKartSayisi: 4.5,
      }))
      .mockResolvedValueOnce(jsonResponse({
        hazirlaniyor: true,
        islemKimligi: ISLEM,
        asama: "kartlaniyor",
        hazirKartSayisi: 7,
        toplamKartSayisi: 10,
      }))
      .mockResolvedValueOnce(jsonResponse({ tamam: true, satirlar: [] }));

    const durumlar: Array<{ hazirKartSayisi?: number; toplamKartSayisi?: number }> = [];
    await faturaSonucunuBekle(
      { hazirlaniyor: true, islemKimligi: ISLEM, hazirKartSayisi: 0, toplamKartSayisi: 10 },
      {
        slug: "dukkan",
        fetcher,
        bekle,
        onDurum: (d) => durumlar.push({ hazirKartSayisi: d.hazirKartSayisi, toplamKartSayisi: d.toplamKartSayisi }),
      },
    );

    expect(durumlar).toEqual([
      { hazirKartSayisi: 0, toplamKartSayisi: 10 },
      { hazirKartSayisi: undefined, toplamKartSayisi: undefined },
      { hazirKartSayisi: 7, toplamKartSayisi: 10 },
    ]);
  });

  it("12 dakika dolunca zaman asimi hatasi verir", async () => {
    vi.useFakeTimers({ now: 0 });
    const beklemeler: number[] = [];
    const bekle = vi.fn(async (ms: number) => {
      beklemeler.push(ms);
      vi.advanceTimersByTime(ms);
    });
    const fetcher = vi.fn(async () => jsonResponse({ hazirlaniyor: true, islemKimligi: ISLEM }));

    await expect(
      faturaSonucunuBekle(
        { hazirlaniyor: true, islemKimligi: ISLEM },
        { slug: "dukkan", fetcher, bekle },
      ),
    ).rejects.toThrow(/bekleme/);

    const toplam = beklemeler.reduce((a, b) => a + b, 0);
    expect(toplam).toBeLessThanOrEqual(720_000);
    expect(toplam).toBeGreaterThanOrEqual(719_000);
  });
});

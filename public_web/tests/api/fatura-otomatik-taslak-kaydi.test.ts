import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KayitliIslem, SahipDurumu } from "@/lib/faturaIslemOku";

const m = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn(), row: vi.fn(), catalog: vi.fn(), media: vi.fn() }));
vi.mock("@/lib/faturaIslemOku", async (original) => ({
  ...await original<typeof import("@/lib/faturaIslemOku")>(), islemiYukle: m.load,
}));
vi.mock("@/lib/faturaUrunBaglantisi", () => ({ faturaUrununuKaydet: m.save, satiriDogrula: m.row }));
vi.mock("@/lib/faturaUrunHazirlama", () => ({ kayitliFaturaKatalogunuUygula: m.catalog, faturaUrunGorselleriniAktar: m.media }));
import { faturaTaslakDurumOzeti, faturaTaslakYanitiniHazirla } from "@/lib/faturaOtomatikTaslakKaydi";
import { faturaOzetiniKaydet } from "@/lib/faturaOzeti";

const jobId = "11111111-1111-4111-8111-111111111111";
const owner = (price = ""): SahipDurumu => ({
  satisFiyati: price, stok: "2", kategoriId: "", onayli: Boolean(price), stokOnaylandi: false, esnafGorselleri: [],
});
function invoice(count = 1): KayitliIslem {
  return {
    islemKimligi: jobId, durum: "inceleme", tedarikci: "Firma", tedarikciVergiNo: "", tedarikciAdres: "", tedarikciSite: "",
    belgeAdedi: 2, belgeToplami: 200, belgeUyarisi: null,
    belge: { belgeTuru: "fatura", belgeNo: "1", belgeTarihi: null, malBedeli: 200, kdvTutari: null, indirimTutari: null, odenecekToplam: 200 },
    satirlar: Array.from({ length: count }, (_, i) => ({
      satirId: `line-${i}`, hamSatir: "Ürün 2 100", model: `M${i}`, ad: "Ürün", barkod: "", varyant: "", beden: "", marka: "",
      adet: 2, birim: "adet", alisBirimFiyat: 100, satirToplam: 200, guven: 1, sonuc: "eksik", katalog: null,
      sahipDurumu: null, urunId: null, birlestirmeAdayi: null,
    })),
  };
}
function client(kayit = invoice(), duplicate = false) {
  const products: Array<{ id: string; is_visible: boolean; fatura_kanit: Record<string, unknown> }> = [];
  let errorCode: unknown = null;
  const ownerWrites: unknown[] = [];
  let discoveryState: Record<string, unknown> = structuredClone(kayit.aramaDurumu ?? {}) as Record<string, unknown>;
  const from = vi.fn((table: string) => {
    const filters = new Map<string, unknown>();
    let update: Record<string, unknown> | null = null;
    const q = {
      select: () => q,
      eq: (key: string, value: unknown) => { filters.set(key, value); return q; },
      is: (key: string, value: unknown) => { filters.set(key, value); return q; },
      in: (key: string, value: unknown) => { filters.set(key, value); return q; },
      update: (value: Record<string, unknown>) => { update = value; return q; },
      maybeSingle: async () => {
        if (table === "invoice_jobs") return { data: filters.get("store_id") === "store" ? { id: "job-1", same_purchase_of: duplicate ? "previous-job" : null, discovery_state: discoveryState } : null, error: null };
        if (table === "stores") return { data: filters.get("id") === "store" ? { id: "store", edit_token: "edit", name: "Mağaza" } : null, error: null };
        const line = kayit.satirlar.find((row) => row.satirId === filters.get("id"));
        if (update && line && !line.sahipDurumu && !line.urunId) {
          line.sahipDurumu = update.owner_state as SahipDurumu;
          ownerWrites.push(update.owner_state);
        }
        return { data: line ? { owner_state: line.sahipDurumu, product_id: line.urunId } : null, error: null };
      },
      then: (resolve: (value: unknown) => unknown) => {
        if (table === "invoice_provider_runs") errorCode = update?.error_code;
        if (table === "invoice_jobs" && update?.discovery_state && typeof update.discovery_state === "object") {
          discoveryState = structuredClone(update.discovery_state) as Record<string, unknown>;
        }
        return Promise.resolve(resolve({ data: table === "products" ? products : null, error: null }));
      },
    };
    return q;
  });
  m.row.mockImplementation(async (_admin, _store, identity) => {
    const line = kayit.satirlar[identity.satirSirasi];
    return { satirId: line.satirId, sonuc: line.sonuc, urunId: line.urunId, katalog: line.katalog, izinliGorseller: new Set(), alisBirimFiyati: line.alisBirimFiyat };
  });
  m.save.mockImplementation(async (_admin, args) => {
    const line = kayit.satirlar.find((row) => row.satirId === args.satirId)!;
    line.urunId = `product-${line.satirId}`;
    products.push({ id: line.urunId, is_visible: false, fatura_kanit: args.kanit });
    return { durum: "kaydedildi", id: line.urunId, created: true, kayit: "yeni" };
  });
  m.load.mockImplementation(async () => ({ ...structuredClone(kayit), aramaDurumu: structuredClone(discoveryState) as KayitliIslem["aramaDurumu"] }));
  return { admin: { from } as unknown as SupabaseClient, kayit, products, ownerWrites, errorCode: () => errorCode, discoveryState: () => discoveryState };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.catalog.mockResolvedValue(null);
  m.media.mockResolvedValue({ urunGorselleri: [], gorselDurumu: "", gorselKaynaklari: [] });
});

describe("sunucuda kalıcı görünmez fatura taslağı", () => {
  it("tarayıcı veya satış fiyatı olmadan var olan kayıt yoluyla ürün oluşturur", async () => {
    const c = client();
    const reply = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));
    expect(m.save).toHaveBeenCalledWith(c.admin, expect.objectContaining({
      girdi: expect.objectContaining({ priceAmount: null, priceText: "", stockQuantity: 2 }),
      kanit: expect.objectContaining({ automaticDraft: true, esnafOnayladi: false }),
    }));
    expect(c.ownerWrites).toEqual([owner()]);
    expect(c.products[0].is_visible).toBe(false);
    expect(reply).toMatchObject({ tamam: true, hazirlaniyor: false, otomatikTaslakRaporu: { kaydedildi: 1, atlandi: 0 } });
  });

  it("önceden girilmiş fiyat ve açık onayı değiştirmez", async () => {
    const kayit = invoice(); kayit.satirlar[0].sahipDurumu = owner("149,90");
    const c = client(kayit);
    await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(kayit));
    expect(c.ownerWrites).toEqual([]);
    expect(m.save.mock.calls[0][1]).toMatchObject({
      girdi: { priceAmount: 149.9 }, kanit: { esnafOnayladi: true, automaticDraft: true },
    });
    expect(kayit.satirlar[0].sahipDurumu).toEqual(owner("149,90"));
  });

  it("yeniden açılış bağlı yayınlanmış ürüne veya görsellerine dokunmaz; gizli taslak diye saymaz", async () => {
    const kayit = invoice(); kayit.satirlar[0].urunId = "published";
    const c = client(kayit); c.products.push({ id: "published", is_visible: true, fatura_kanit: {} });
    const reply = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", kayit);
    expect(m.save).not.toHaveBeenCalled(); expect(m.media).not.toHaveBeenCalled(); expect(m.catalog).not.toHaveBeenCalled();
    expect(reply).toMatchObject({ otomatikTaslakRaporu: { kaydedildi: 0 }, hazirlaniyor: false });
  });

  it("dört satırlık paralel parçadan sonra aynı kayıtla devam eder; ikinci ürünü kopyalamaz", async () => {
    const c = client(invoice(5));
    m.media.mockResolvedValueOnce({ urunGorselleri: [], gorselDurumu: "aktarim-bekliyor", gorselKaynaklari: [] });
    const simdi = { an: Date.now() };
    const saat = vi.spyOn(Date, "now").mockImplementation(() => simdi.an);
    const asilKaydet = m.save.getMockImplementation()!;
    let kayitSayisi = 0;
    m.save.mockImplementation(async (...args) => {
      const sonuc = await asilKaydet(...args);
      kayitSayisi += 1;
      if (kayitSayisi === 4) simdi.an += 300_000;
      return sonuc;
    });
    const first = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));
    expect(first).toMatchObject({ hazirlaniyor: true, otomatikTaslakRaporu: { bekleyen: 1, kaydedildi: 4 } });
    expect(first.taslakKayitUyarisi).toContain("fotoğraf");
    expect(c.errorCode()).toBeNull();
    const second = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));
    expect(second).toMatchObject({ hazirlaniyor: false, otomatikTaslakRaporu: { bekleyen: 0, kaydedildi: 5 } });
    expect(c.errorCode()).toBeNull();
    expect(second.ozetSatiri).toContain("hata: yok");
    expect(m.save).toHaveBeenCalledTimes(5);
    saat.mockRestore();
  });

  it("paralel taslak kaydında bir satır hata fırlatsa bile diğer bağımsız satırlar eksiksiz kaydedilir", async () => {
    const c = client(invoice(6));
    const asilKaydet = m.save.getMockImplementation()!;
    m.save.mockImplementation(async (admin, args) => {
      if (args.satirId === "line-1") throw new Error("Satır 2 kayıt hatası.");
      return asilKaydet(admin, args);
    });
    const reply = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));
    expect(m.save).toHaveBeenCalledTimes(6);
    expect(reply).toMatchObject({
      tamam: true,
      hazirlaniyor: false,
      otomatikTaslakRaporu: { kaydedildi: 5, atlandi: 1, bekleyen: 0 },
    });
    expect(reply.taslakKayitUyarisi).toContain("Satır 2 kayıt hatası.");
    expect(c.errorCode()).toBe("FATURA_TASLAKLARI_EKSIK");
    expect(reply.ozetSatiri).toContain("hata: FATURA_TASLAKLARI_EKSIK");
  });

  it("kalıcı yazma hatasında faturayı korur, otomatik tekrarı durdurur ve sebebi gösterir", async () => {
    const c = client(); m.save.mockRejectedValue(new Error("Kayıt başarısız."));
    const reply = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));
    expect(reply).toMatchObject({ tamam: true, hazirlaniyor: false, satirlar: [{ urunId: null }], taslakKayitUyarisi: "Kayıt başarısız." });
    expect(c.errorCode()).toBe("FATURA_TASLAKLARI_EKSIK");
    expect(reply.ozetSatiri).toContain("hata: FATURA_TASLAKLARI_EKSIK");
  });

  it("fotoğraf aktarım hatasını kaydedilmiş taslağı silmeden sonraki açılışta da gösterir", async () => {
    const c = client();
    m.media.mockResolvedValue({ urunGorselleri: [], gorselDurumu: "aktarim-bekliyor", gorselKaynaklari: [] });
    await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));
    const reopened = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", await m.load());
    expect(m.save).toHaveBeenCalledTimes(1);
    expect(reopened.taslakKayitUyarisi).toContain("fotoğraf");
    expect(c.errorCode()).toBeNull();
    expect(reopened.ozetSatiri).toContain("hata: yok");
  });

  it("görselsiz ama eksiksiz kaydedilen taslaklarda error_code null olur, taslakKayitUyarisi korunur", async () => {
    const c = client();
    m.media.mockResolvedValue({ urunGorselleri: [], gorselDurumu: "gorsel-yok", gorselKaynaklari: [] });
    const reply = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));
    expect(reply).toMatchObject({
      tamam: true,
      hazirlaniyor: false,
      otomatikTaslakRaporu: { kaydedildi: 1, gorselsiz: 1 },
    });
    expect(reply.taslakKayitUyarisi).toContain("1 fatura satırı taslağa aktarıldı; ürün aldığınız üretici firmanın web sitesi güncel dijital katalog (Site Haritası) teknolojisiyle uyumlu olmadığı için resmî ürün görseli otomatik çekilemedi. Telefonunuzdan fotoğraf ekleyerek yayınlayabilirsiniz.");
    expect(c.errorCode()).toBeNull();
    expect(reply.ozetSatiri).toContain("hata: yok");
  });

  it("görsel aktarımı başarısız olsa da kalan satırları kaydeder", async () => {
    const c = client(invoice(2));
    m.media.mockResolvedValueOnce({ urunGorselleri: [], gorselDurumu: "aktarim-bekliyor", gorselKaynaklari: [] });

    const reply = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));

    expect(m.save).toHaveBeenCalledTimes(2);
    expect(reply).toMatchObject({ tamam: true, hazirlaniyor: false, otomatikTaslakRaporu: { kaydedildi: 2, bekleyen: 0 } });
    expect(reply.taslakKayitUyarisi).toContain("fotoğraf");
  });

  it("geçici görsel/ağ gecikmesini kalıcı karalisteye yazmaz, sonraki çağrıda satırı tamamlar", async () => {
    const c = client(invoice(2));
    const asilKaydet = m.save.getMockImplementation()!;
    let geciciHataVerildi = false;
    m.save.mockImplementation(async (admin, args) => {
      if (args.satirId === "line-1" && !geciciHataVerildi) {
        geciciHataVerildi = true;
        throw new Error("R2 depolama erisilemedi");
      }
      return asilKaydet(admin, args);
    });

    const ilk = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));

    expect(ilk).toMatchObject({ hazirlaniyor: true, otomatikTaslakRaporu: { bekleyen: 1 } });
    const araDurum = c.discoveryState() as { taslakAraDurum?: { atlananSatirlar?: Record<string, string> } };
    expect(araDurum.taslakAraDurum).toBeDefined();
    expect(araDurum.taslakAraDurum?.atlananSatirlar?.["line-1"]).toBeUndefined();

    const son = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", await m.load());

    expect(son).toMatchObject({ tamam: true, hazirlaniyor: false, otomatikTaslakRaporu: { bekleyen: 0 } });
    expect(c.kayit.satirlar.every((satir) => Boolean(satir.urunId))).toBe(true);
    expect((c.discoveryState() as { taslakAraDurum?: unknown }).taslakAraDurum).toBeUndefined();
  });

  it("aynı alışveriş olarak doğrulanmış belgeyi tekrar ürüne dönüştürmez", async () => {
    const c = client(invoice(), true);
    const reply = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", c.kayit);
    expect(m.save).not.toHaveBeenCalled(); expect(reply.hazirlaniyor).toBe(false);
  });

  it("kontrol hanesi tutmayan barkod ürün taslağına yazılmaz, ham değer metadata'da saklanır", async () => {
    const kayit = invoice();
    kayit.satirlar[0] = { ...kayit.satirlar[0], barkod: "8691234567891", model: "M1" };
    const c = client(kayit);
    await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(kayit));
    const girdi = m.save.mock.calls[0][1].girdi;
    expect(girdi.barcode).toBeNull();
    expect(girdi.metadata.attributes).toContainEqual(
      expect.objectContaining({ key: "rawBarcode", value: "8691234567891" }),
    );
  });

  it("geçerli GTIN barkodu ürün taslağına yazılır", async () => {
    const kayit = invoice();
    kayit.satirlar[0] = { ...kayit.satirlar[0], barkod: "8691234567890", model: "M1" };
    const c = client(kayit);
    await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(kayit));
    const girdi = m.save.mock.calls[0][1].girdi;
    expect(girdi.barcode).toBe("8691234567890");
    expect(girdi.metadata.attributes ?? []).not.toContainEqual(
      expect.objectContaining({ key: "rawBarcode" }),
    );
  });

  it("faturadaki esnaf markası korunur, üreticinin resmî markası metadata'da saklanır", async () => {
    const kayit = invoice();
    kayit.satirlar[0] = {
      ...kayit.satirlar[0], marka: "Tutku",
      katalog: {
        firma: "Firma", kaynakFirma: "Firma", dayanak: "ad",
        resmiAd: "Tutku Fanila", marka: "Resmî Marka", aciklama: "", gorseller: [],
        gorselAdaylari: [], kaynak: "",
      },
    };
    const c = client(kayit);
    await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(kayit));
    const girdi = m.save.mock.calls[0][1].girdi;
    expect(girdi.brand).toBe("Tutku");
    expect(girdi.metadata.attributes).toContainEqual(
      expect.objectContaining({ key: "officialBrand", value: "Resmî Marka" }),
    );
  });

  it("başka mağaza için kayıt yapmaz", async () => {
    const c = client();
    const reply = await faturaTaslakYanitiniHazirla(c.admin, "other-store", "demo", c.kayit);
    expect(m.save).not.toHaveBeenCalled(); expect(reply.taslakKayitUyarisi).toContain("doğrulanamadı");
  });

  it("donmuş süre telemetrisi: tamamlanmış fatura saatler sonra açıldığında 82 sn korunur ve üzerine yazılmaz", async () => {
    const donmusOzet = `Fatura ${jobId} → 1 satır → 1 kart → 1 görselli → 82 sn → hata: yok`;
    const kayit = invoice();
    kayit.satirlar[0].urunId = "published-1";
    kayit.aramaDurumu = { presetCevabi: { gruplar: [] }, ozetSatiri: donmusOzet } as KayitliIslem["aramaDurumu"];
    const jobUpdate = vi.fn();
    const admin = {
      from: vi.fn((table: string) => {
        const q = {
          select: () => q,
          eq: () => q,
          in: () => q,
          update: (val: Record<string, unknown>) => {
            if (table === "invoice_jobs") jobUpdate(val);
            return q;
          },
          maybeSingle: async () => ({
            data: table === "invoice_jobs"
              ? {
                  same_purchase_of: null,
                  created_at: new Date(Date.now() - 12_638_000).toISOString(),
                  discovery_state: { ozetSatiri: donmusOzet },
                }
              : null,
            error: null,
          }),
          then: (resolve: (value: unknown) => unknown) =>
            Promise.resolve(
              resolve({
                data: table === "products"
                  ? [{ id: "published-1", is_visible: true, fatura_kanit: {}, image_urls: ["https://cdn.example.com/a.jpg"] }]
                  : null,
                error: null,
              }),
            ),
        };
        return q;
      }),
    } as unknown as SupabaseClient;

    const reply = await faturaTaslakYanitiniHazirla(admin, "store", "demo", kayit);
    expect(reply.ozetSatiri).toBe(donmusOzet);
    expect(jobUpdate).not.toHaveBeenCalled();

    const saklanan = await faturaOzetiniKaydet(
      admin,
      "store",
      jobId,
      `Fatura ${jobId} → 1 satır → 1 kart → 1 görselli → 12638 sn → hata: yok`,
    );
    expect(saklanan).toBe(donmusOzet);
    expect(jobUpdate).not.toHaveBeenCalled();

    const hataliSaklanan = await faturaOzetiniKaydet(
      admin,
      "store",
      jobId,
      `Fatura ${jobId} → 1 satır → 0 kart → 0 görselli → 95 sn → hata: FATURA_TASLAKLARI_EKSIK`,
    );
    expect(hataliSaklanan).toContain("hata: FATURA_TASLAKLARI_EKSIK");
    expect(jobUpdate).toHaveBeenCalledTimes(1);
  });

  it("tumEksik sıfır ve presetCevabi varken mevcut ozetSatiri yoksa da süreyi yeniden hesaplamaz", async () => {
    const kayit = invoice();
    kayit.satirlar[0].urunId = "published-2";
    kayit.aramaDurumu = { presetCevabi: { gruplar: [] } };
    const jobUpdate = vi.fn();
    const admin = {
      from: vi.fn((table: string) => {
        const q = {
          select: () => q,
          eq: () => q,
          in: () => q,
          update: (val: Record<string, unknown>) => {
            if (table === "invoice_jobs") jobUpdate(val);
            return q;
          },
          maybeSingle: async () => ({
            data: table === "invoice_jobs"
              ? { same_purchase_of: null, created_at: new Date(Date.now() - 12_638_000).toISOString(), discovery_state: {} }
              : null,
            error: null,
          }),
          then: (resolve: (value: unknown) => unknown) =>
            Promise.resolve(
              resolve({
                data: table === "products"
                  ? [{ id: "published-2", is_visible: true, fatura_kanit: {}, image_urls: ["https://cdn.example.com/a.jpg"] }]
                  : null,
                error: null,
              }),
            ),
        };
        return q;
      }),
    } as unknown as SupabaseClient;

    const reply = await faturaTaslakYanitiniHazirla(admin, "store", "demo", kayit);
    expect(reply).not.toHaveProperty("ozetSatiri");
    expect(jobUpdate).not.toHaveBeenCalled();
  });

  it("hazirKartSayisi ve toplamKartSayisi gerçek DB ilerlemesini döndürür ve faturaTaslakDurumOzeti ile tutarlıdır", async () => {
    const kayit = invoice(5);
    kayit.satirlar[0].urunId = "p-0";
    kayit.satirlar[1].urunId = "p-1";
    kayit.satirlar[2].birlestirmeAdayi = { id: "aday-1", ad: "Benzer" };
    expect(faturaTaslakDurumOzeti(kayit)).toEqual({
      eksikSayisi: 2,
      hazirKartSayisi: 2,
      toplamKartSayisi: 5,
    });

    const c = client(invoice(5));
    const simdi = { an: Date.now() };
    const saat = vi.spyOn(Date, "now").mockImplementation(() => simdi.an);
    const asilKaydet = m.save.getMockImplementation()!;
    let kayitSayisi = 0;
    m.save.mockImplementation(async (...args) => {
      const sonuc = await asilKaydet(...args);
      kayitSayisi += 1;
      if (kayitSayisi === 4) simdi.an += 300_000;
      return sonuc;
    });

    const ilk = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));
    expect(ilk).toMatchObject({ hazirlaniyor: true, hazirKartSayisi: 4, toplamKartSayisi: 5 });

    const ikinci = await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(c.kayit));
    expect(ikinci).toMatchObject({ hazirlaniyor: false, tamam: true, hazirKartSayisi: 5, toplamKartSayisi: 5 });
    saat.mockRestore();
  });

  it("çoklu beden grubundaki kanonik ve kardeş satırlar kokModelKodu, bedensiz ad ve varyantlarla kaydedilir", async () => {
    const kayit = invoice(2);
    kayit.satirlar[0] = {
      ...kayit.satirlar[0],
      model: "167-1-XXL",
      ad: "Ceylanoğlu Beyaz Atlet XXL",
      varyant: "Beyaz",
      beden: "XXL",
      marka: "Ceylanoğlu",
      sonuc: "kanitli",
      katalog: {
        firma: "Ceylanoğlu",
        kaynakFirma: "Ceylanoğlu",
        dayanak: "kod",
        resmiAd: "Ceylanoğlu Beyaz Atlet",
        marka: "Ceylanoğlu",
        aciklama: "Ribana atlet",
        gorseller: ["https://cdn.example.com/167-1.jpg"],
        gorselAdaylari: ["https://cdn.example.com/167-1.jpg"],
        kaynak: "https://ceylanoglu.example/167-1",
        beden: "XXL",
        varyant: "Beyaz",
        canonicalRowId: null,
        urunVaryantlari: [
          { id: "iv-beyaz-xxl", secenekler: [{ key: "color", value: "Beyaz" }, { key: "size", value: "XXL" }], barkod: "", gorseller: [] },
          { id: "iv-beyaz-xl", secenekler: [{ key: "color", value: "Beyaz" }, { key: "size", value: "XL" }], barkod: "", gorseller: [] },
        ],
      },
    };
    kayit.satirlar[1] = {
      ...kayit.satirlar[1],
      model: "167-1-XL",
      ad: "Ceylanoğlu Beyaz Atlet XL",
      varyant: "Beyaz",
      beden: "XL",
      marka: "Ceylanoğlu",
      sonuc: "kanitli",
      katalog: {
        ...kayit.satirlar[0].katalog!,
        beden: "XL",
        canonicalRowId: "1",
      },
    };
    const c = client(kayit);
    await faturaTaslakYanitiniHazirla(c.admin, "store", "demo", structuredClone(kayit));

    expect(m.save).toHaveBeenCalledTimes(2);
    expect(m.save.mock.calls[0][1].girdi).toMatchObject({
      name: "Ceylanoğlu Beyaz Atlet",
      kokModelKodu: "167-1",
    });
    expect(m.save.mock.calls[1][1].girdi).toMatchObject({
      name: "Ceylanoğlu Beyaz Atlet",
      kokModelKodu: "167-1",
    });
    expect(m.save.mock.calls[0][1].girdi.variants).toEqual([
      expect.objectContaining({ id: "iv-beyaz-xxl", sku: "167-1-XXL", stockQuantity: 2 }),
    ]);
    expect(m.save.mock.calls[1][1].girdi.variants).toEqual([
      expect.objectContaining({ id: "iv-beyaz-xl", sku: "167-1-XL", stockQuantity: 2 }),
    ]);
  });
});

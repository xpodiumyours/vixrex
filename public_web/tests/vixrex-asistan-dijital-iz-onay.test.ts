import { describe, expect, it } from "vitest";

import { VIXREX_YASAL_YAYIN_KILIT_MESAJI } from "@/lib/vixrexAsistanKalkan";
import {
  denetleMagazaDijitalIzEksikleri,
  dijitalIzTalebiMi,
  onaysizCanliYayinYasagi,
  sssMaddeleriniCoz,
  uretOnayBekleyenDijitalIzOnerisi,
  type AsistanMagazaGirdisi,
} from "@/lib/vixrexAsistanDijitalIz";

const doluMagaza: AsistanMagazaGirdisi = {
  name: "Ada Butik",
  address: "Caferağa Mah. Moda Cad. No:18",
  district_name: "Kadıköy",
  province_name: "İstanbul",
  whatsapp: "05321234567",
  working_hours: "Hafta içi 09:00 - 20:00",
  description: "Kadıköy'de kadın giyim ve aksesuar satıyoruz.",
  corporate_bio: "İstanbul Kadıköy'de 12 yıldır hizmet veren aile işletmesiyiz.",
  faq_items: [
    { question: "Adresiniz nerede?", answer: "Kadıköy Moda Caddesi üzerindeyiz." },
    { question: "Kargo yapıyor musunuz?", answer: "Türkiye'nin her yerine kargo yapıyoruz." },
    { question: "Ürünleri deneyebilir miyim?", answer: "Mağazamızda deneme kabini var." },
    { question: "WhatsApp'tan ulaşabilir miyim?", answer: "Evet, tek dokunuşla yazabilirsiniz." },
  ],
  urunSayisi: 12,
};

describe("Vixrex Asistan onaylı dijital iz önerisi", () => {
  it("mutlak onur kilidi: onaysız canlı yayın, doğrudan yazma ve yasal kutu işaretleme kapalıdır", () => {
    expect(onaysizCanliYayinYasagi).toEqual({
      onaysizYayinYapilabilir: false,
      storesTablosunaDogrudanYazilabilir: false,
      yasalOnayKutulariIsaretlenebilir: false,
      esnafOnayiGerekli: true,
    });
  });

  it("eksiksiz mağazada yayın önermez: onay bekleyen paket her zaman canlıya alınamaz", () => {
    const paket = uretOnayBekleyenDijitalIzOnerisi({
      metin: "Dijital izimi kontrol et",
      magaza: doluMagaza,
    });
    expect(paket.durum).toBe("eksik_yok");
    expect(paket.oneriler).toEqual([]);
    expect(paket.onayGerekli).toBe(true);
    expect(paket.canliyaAlinabilir).toBe(false);
    expect(paket.otomatikYazma).toBe(false);
    expect(JSON.stringify(paket)).not.toContain("is_published");
  });

  it("yayın ve yasal onay isteğini yasal_engel ile durdurur, öneri üretmez", () => {
    for (const metin of [
      "Vitrini yayınla",
      "KVKK ve açık rıza kutularını işaretle",
      "Onayla ve yayınla",
    ]) {
      const paket = uretOnayBekleyenDijitalIzOnerisi({ metin, magaza: doluMagaza });
      expect(paket.durum, metin).toBe("yasal_engel");
      expect(paket.mesaj, metin).toBe(VIXREX_YASAL_YAYIN_KILIT_MESAJI);
      expect(paket.oneriler, metin).toEqual([]);
      expect(paket.canliyaAlinabilir, metin).toBe(false);
    }
  });

  it("eksik alanları tek tek tespit eder", () => {
    const eksikler = denetleMagazaDijitalIzEksikleri({
      ...doluMagaza,
      whatsapp: null,
      working_hours: " ",
      faq_items: [],
    });
    const anahtarlar = eksikler.map((eksik) => eksik.anahtar);
    expect(anahtarlar).toEqual(["whatsapp", "calisma_saatleri", "sss"]);
    expect(eksikler.find((eksik) => eksik.anahtar === "whatsapp")?.oncelik).toBe("yuksek");
  });

  it("SSS AEO eşiği: 4 madde yeterlidir, 3 madde eksik sayılır", () => {
    const ucMadde = denetleMagazaDijitalIzEksikleri({
      ...doluMagaza,
      faq_items: doluMagaza.faq_items as unknown[],
    });
    expect(ucMadde.some((eksik) => eksik.anahtar === "sss")).toBe(false);

    const ikiMadde = denetleMagazaDijitalIzEksikleri({
      ...doluMagaza,
      faq_items: (doluMagaza.faq_items as unknown[]).slice(0, 3),
    });
    expect(ikiMadde.some((eksik) => eksik.anahtar === "sss")).toBe(true);
  });

  it("açıklama ve hakkımızda metninde il/ilçe kanıtı yoksa uyarır", () => {
    const kanitsiz = denetleMagazaDijitalIzEksikleri({
      ...doluMagaza,
      description: "En kaliteli ürünler burada.",
      corporate_bio: "Aile işletmesi olarak hizmetinizdeyiz.",
    });
    const anahtarlar = kanitsiz.map((eksik) => eksik.anahtar);
    expect(anahtarlar).toContain("kisa_tanitim_yer_kaniti");
    expect(anahtarlar).toContain("hakkimizda_yer_kaniti");

    const kanitli = denetleMagazaDijitalIzEksikleri(doluMagaza);
    expect(kanitli).toEqual([]);
  });

  it("ürün sayısı sıfırsa ürün eksiğini; ölçülemiyorsa sessiz kalır", () => {
    const sifir = denetleMagazaDijitalIzEksikleri({ ...doluMagaza, urunSayisi: 0 });
    expect(sifir.some((eksik) => eksik.anahtar === "urunler")).toBe(true);

    const bilinmiyor = denetleMagazaDijitalIzEksikleri({ ...doluMagaza, urunSayisi: null });
    expect(bilinmiyor.some((eksik) => eksik.anahtar === "urunler")).toBe(false);
  });

  it("SSS maddelerini dizi, JSON metni ve bozuk girdilerden güvenle çözer", () => {
    expect(sssMaddeleriniCoz([{ question: "S1", answer: "C1" }])).toEqual([
      { soru: "S1", cevap: "C1" },
    ]);
    expect(sssMaddeleriniCoz(JSON.stringify([{ soru: "S2", cevap: "C2" }]))).toEqual([
      { soru: "S2", cevap: "C2" },
    ]);
    expect(sssMaddeleriniCoz("bozuk json")).toEqual([]);
    expect(sssMaddeleriniCoz([{ question: "", answer: "C" }, null, 3])).toEqual([]);
    expect(sssMaddeleriniCoz(null)).toEqual([]);
  });

  it("yalnız dijital iz taleplerini yakalar", () => {
    expect(dijitalIzTalebiMi("Dijital izimi kontrol et")).toBe(true);
    expect(dijitalIzTalebiMi("Vitrini kurumsal tamamla")).toBe(true);
    expect(dijitalIzTalebiMi("SSS önerir misin?")).toBe(true);
    expect(dijitalIzTalebiMi("Hakkımızda metnini hazırla")).toBe(true);
    expect(dijitalIzTalebiMi("Merhaba, nasılsın?")).toBe(false);
    expect(dijitalIzTalebiMi("Ürün fiyatını 250 TL yap")).toBe(false);
    expect(dijitalIzTalebiMi("")).toBe(false);
  });
});

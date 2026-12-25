import { afterEach, expect, it, vi } from "vitest";
import {
  faturaOzetSatiri,
  faturaSatirlariniTavanaKirp,
  gecenSaniye,
  tasanEkSatirSayisi,
} from "@/lib/faturaOzeti";
import {
  faturaSatirTavaniKesmeAktifMi,
  misafirYapayZekaAktifMi,
} from "@/lib/faturaPrizAyarlari";

afterEach(() => {
  vi.unstubAllEnvs();
});

const kimlik = "1d265b38-6962-4451-b43a-6f1076a20d9a";

it("tek satır rapor biçimi sabittir", () => {
  expect(faturaOzetSatiri({
    islemKimligi: kimlik, satirSayisi: 7, kartSayisi: 7, gorselliSayisi: 7,
    sureSaniye: 246.4, hataKodu: null,
  })).toBe(`Fatura ${kimlik} → 7 satır → 7 kart → 7 görselli → 246 sn → hata: yok`);
});

it("hata kodu satırda görünür", () => {
  expect(faturaOzetSatiri({
    islemKimligi: kimlik, satirSayisi: 7, kartSayisi: 0, gorselliSayisi: 0,
    sureSaniye: 12, hataKodu: "KART_YANITI_COZULEMEDI",
  })).toContain("hata: KART_YANITI_COZULEMEDI");
});

it("ölçülemeyen süre ve görsel sayısı soru işaretiyle yazılır", () => {
  expect(faturaOzetSatiri({
    islemKimligi: kimlik, satirSayisi: 1, kartSayisi: 1, gorselliSayisi: null,
    sureSaniye: null, hataKodu: null,
  })).toBe(`Fatura ${kimlik} → 1 satır → 1 kart → ? görselli → ? sn → hata: yok`);
});

it("geçen süre başlangıç yoksa ölçülmez", () => {
  expect(gecenSaniye(null)).toBeNull();
  expect(gecenSaniye(new Date(Date.now() - 5000).toISOString())).toBeGreaterThanOrEqual(4);
});

it("faturaSatirlariniTavanaKirp tavanı aşan satırları keser ve esnafa sade uyarı üretir", () => {
  const satirlar = Array.from({ length: 180 }, (_, i) => ({ id: i + 1 }));
  const sonuc = faturaSatirlariniTavanaKirp(satirlar, 150);

  expect(sonuc.okunanSatirSayisi).toBe(180);
  expect(sonuc.kirpilanSatirSayisi).toBe(30);
  expect(sonuc.satirlar).toHaveLength(150);
  expect(sonuc.satirlar[0]).toEqual({ id: 1 });
  expect(sonuc.satirlar[149]).toEqual({ id: 150 });
  expect(sonuc.uyariMetni).toBe(
    "Faturanızda 180 ürün satırı okundu; paketinizin kalan 150 satır hakkı kapsamında ilk 150 ürün işlendi. Kalan 30 satır için paket yükseltebilir veya ek fatura paketi alabilirsiniz.",
  );
});

it("negatif: GEMINI_FATURA_SATIR_TAVANI_AKTIF=0 iken kırpma yapmaz, geçersiz/sıfır/tavan içi değerde dokunmaz", () => {
  const satirlar = [{ id: 1 }, { id: 2 }, { id: 3 }];

  vi.stubEnv("GEMINI_FATURA_SATIR_TAVANI_AKTIF", "0");
  expect(faturaSatirTavaniKesmeAktifMi()).toBe(false);
  expect(faturaSatirlariniTavanaKirp(satirlar, 1)).toEqual({
    satirlar,
    okunanSatirSayisi: 3,
    kirpilanSatirSayisi: 0,
    uyariMetni: null,
  });

  vi.stubEnv("GEMINI_FATURA_SATIR_TAVANI_AKTIF", "1");
  expect(faturaSatirTavaniKesmeAktifMi()).toBe(true);
  for (const gecersiz of [null, undefined, 0, -2, 1.5, 3, 10]) {
    expect(faturaSatirlariniTavanaKirp(satirlar, gecersiz).kirpilanSatirSayisi).toBe(0);
    expect(faturaSatirlariniTavanaKirp(satirlar, gecersiz).uyariMetni).toBeNull();
  }
});

it("misafirYapayZekaAktifMi varsay�lan false, yaln�z NEXT_PUBLIC_MISAFIR_AI_AKTIF=1 iken true d�ner", () => {
  expect(misafirYapayZekaAktifMi()).toBe(false);
  vi.stubEnv("VIXREX_MISAFIR_AI_AKTIF", "1");
  expect(misafirYapayZekaAktifMi()).toBe(false);
  vi.stubEnv("NEXT_PUBLIC_MISAFIR_AI_AKTIF", "1");
  expect(misafirYapayZekaAktifMi()).toBe(true);
  vi.stubEnv("NEXT_PUBLIC_MISAFIR_AI_AKTIF", "0");
  expect(misafirYapayZekaAktifMi()).toBe(false);
});

it("tasanEkSatirSayisi baz hakkı aşmayan işte 0, aşan işte kalan ek krediyle sınırlı düşüm döner", () => {
  expect(tasanEkSatirSayisi(15, 20, 100)).toBe(0);
  expect(tasanEkSatirSayisi(55, 20, 100)).toBe(35);
  expect(tasanEkSatirSayisi(200, 20, 100)).toBe(100);
  expect(tasanEkSatirSayisi(50, null, 100)).toBe(0);
});

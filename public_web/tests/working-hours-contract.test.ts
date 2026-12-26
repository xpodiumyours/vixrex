import { describe, expect, it } from "vitest";
import {
  findTimeRange,
  normalizeWeekMap,
  resolveOpenState,
  weekMapFromPlainString,
} from "../src/lib/workingHours";

const fixture = {
  working_hours: {
    "1": { start: "09:00", end: "18:00", active: true },
    "2": { start: "09:00", end: "18:00", active: true },
    "3": { start: "09:00", end: "18:00", active: true },
    "4": { start: "10:00", end: "19:00", active: true },
    "5": { start: "10:00", end: "19:00", active: true },
    "6": { start: "11:00", end: "16:00", active: true },
    "7": { start: "00:00", end: "00:00", active: false },
  },
} as const;

describe("çalışma saatleri ortak sözleşmesi", () => {
  it("1-7 örneğini start/end/active kaybı olmadan okur", () => {
    expect(normalizeWeekMap(fixture.working_hours)).toEqual(fixture.working_hours);
  });

  it("eski metin biçimi fallback davranışını korur", () => {
    const parsed = weekMapFromPlainString("09:00 - 20:00");
    expect(parsed?.["1"]).toEqual({ start: "09:00", end: "20:00", active: true });
    expect(parsed?.["7"].active).toBe(false);
  });
});

/**
 * Serbest metin çıkarımı için eklendi (2026-09-02) — weekMapFromPlainString
 * artık findTimeRange'i kullanıyor (aynı regex, TEK DOĞRU KAYNAK). Bu
 * blok hem yeni fonksiyonu hem de eski davranışın bozulmadığını kanıtlar.
 */
describe("findTimeRange — serbest metin çıkarımının TEK DOĞRU KAYNAĞI", () => {
  it("bir cümlenin ortasındaki saat aralığını bulur (anchor yok)", () => {
    expect(findTimeRange("Hafta içi 09:00 - 18:00 arası açığız, gelin bekleriz.")).toEqual({
      start: "09:00",
      end: "18:00",
      raw: "09:00 - 18:00",
    });
  });

  it("en/tire ayracını da kabul eder", () => {
    expect(findTimeRange("9:00–21:00")).toEqual({ start: "09:00", end: "21:00", raw: "09:00 - 21:00" });
  });

  it("hiç saat aralığı yoksa null döner", () => {
    expect(findTimeRange("Bugün müsait değilim.")).toBeNull();
  });

  it("weekMapFromPlainString ile aynı temel vakada eski davranış korunuyor (regresyon)", () => {
    const eski = weekMapFromPlainString("09:00 - 20:00");
    const yeni = findTimeRange("09:00 - 20:00");
    expect(eski?.["1"]).toEqual({ start: yeni?.start, end: yeni?.end, active: true });
  });
});

describe("noktalama hoşgörüsü — esnaf nasıl yazarsa yazsın tek tipe iner", () => {
  it("nokta ayracını kabul eder", () => {
    expect(findTimeRange("Hafta ici 09.00-20.00")).toEqual({
      start: "09:00",
      end: "20:00",
      raw: "09:00 - 20:00",
    });
  });

  it("virgül ayracını ve boşluksuz tireyi kabul eder", () => {
    expect(findTimeRange("Hafta içi 09,00 – 20,00")).toEqual({
      start: "09:00",
      end: "20:00",
      raw: "09:00 - 20:00",
    });
  });

  it("noktalı yazım vitrinde haftalık haritaya döner", () => {
    const parsed = weekMapFromPlainString("Hafta içi 09.00-20.00, Cumartesi 09.00-19.00, Pazar kapalı");
    expect(parsed?.["1"]).toEqual({ start: "09:00", end: "20:00", active: true });
    expect(parsed?.["7"].active).toBe(false);
  });

  it("aralıksız yazımda null döner, uydurma saat üretilmez", () => {
    expect(findTimeRange("Pazar kapalı")).toBeNull();
    expect(findTimeRange("25.00-26.00")).toBeNull();
    expect(weekMapFromPlainString("Pazar kapalı")).toBeNull();
  });
});

describe("resolveOpenState — saati girilmemiş mağazada sahte kapalı üretilmez", () => {
  const simdi = new Date("2026-12-26T10:00:00+03:00");

  it("harita yok ve durum boşsa fallback ile Açık döner", () => {
    expect(resolveOpenState(null, "", simdi)).toEqual({
      isOpen: true,
      label: "Açık",
      source: "fallback",
    });
    expect(resolveOpenState(null, null, simdi).isOpen).toBe(true);
  });

  it("harita yok ve durum taslak/active olsa da fallback ile Açık döner", () => {
    for (const durum of ["draft", "active", "taslak", "yayinda"]) {
      const sonuc = resolveOpenState(null, durum, simdi);
      expect(sonuc.isOpen).toBe(true);
      expect(sonuc.label).toBe("Açık");
      expect(sonuc.source).toBe("fallback");
    }
  });

  it("durum açıkça Kapalı ise harita yokken de kapalı döner (büyük/küçük harf duyarsız)", () => {
    for (const durum of ["Kapalı", "kapalı", "KAPALI", "  Kapalı  "]) {
      expect(resolveOpenState(null, durum, simdi)).toEqual({
        isOpen: false,
        label: "Kapalı",
        source: "manual",
      });
    }
  });

  it("geçerli harita varken Kapalı durumu saatten önce gelir", () => {
    const harita = normalizeWeekMap(fixture.working_hours);
    expect(resolveOpenState(harita, "Kapalı", simdi)).toEqual({
      isOpen: false,
      label: "Kapalı",
      source: "manual",
    });
  });
});

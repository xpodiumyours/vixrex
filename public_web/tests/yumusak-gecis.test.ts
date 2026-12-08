import { describe, expect, it } from "vitest";
import { kaydirmaSuresi } from "../src/lib/sayfaKaydirma";
import { SECTION_DOM_ID, SECTION_ORDER } from "../src/lib/vitrinFieldSchema";

describe("kaydirmaSuresi — mesafeye göre süre", () => {
  it("yakın hedefe kısa, uzak hedefe uzun sürede gider", () => {
    expect(kaydirmaSuresi(50)).toBeLessThan(kaydirmaSuresi(3000));
  });

  it("yön fark etmez — yukarı ve aşağı aynı süre", () => {
    expect(kaydirmaSuresi(-1500)).toBe(kaydirmaSuresi(1500));
  });

  it("çok uzak mesafede bile süre sınırlıdır (tembellik hissi olmasın)", () => {
    expect(kaydirmaSuresi(100000)).toBeLessThanOrEqual(900);
  });
});

describe("her bölümün duraklama noktası var", () => {
  it("SECTION_DOM_ID şemadaki her bölümü kapsar", () => {
    for (const bolum of SECTION_ORDER) {
      expect(SECTION_DOM_ID[bolum]).toBeTruthy();
    }
  });
});

import { describe, expect, it } from "vitest";
import { hesaplaYerindeIzgaraListesi } from "../src/lib/productCardPresentation";

function liste(adet: number): string[] {
  return Array.from({ length: adet }, (_, index) => `urun-${index}`);
}

function yerlesimDogrula(sutunSayisi: number, urunSayisi: number, acikIndeks: number) {
  const kaynak = liste(urunSayisi);
  const sonuc = hesaplaYerindeIzgaraListesi(kaynak, acikIndeks, sutunSayisi);

  expect(sonuc).toHaveLength(urunSayisi);
  expect(new Set(sonuc.map((oge) => oge.orijinalIndeks)).size).toBe(urunSayisi);
  expect(sonuc.map((oge) => oge.urun).sort()).toEqual([...kaynak].sort());

  const hucreler = new Set<string>();
  let satir = 0;
  let sutun = 0;
  for (const oge of sonuc) {
    const genislik = oge.orijinalIndeks === acikIndeks ? 2 : 1;
    if (sutun + genislik > sutunSayisi) {
      satir += 1;
      sutun = 0;
    }
    for (let i = 0; i < genislik; i += 1) {
      const anahtar = `${satir}:${sutun + i}`;
      expect(hucreler.has(anahtar), `çakışan hücre ${anahtar}`).toBe(false);
      hucreler.add(anahtar);
    }
    sutun += genislik;
    if (sutun >= sutunSayisi) {
      satir += 1;
      sutun = 0;
    }
  }

  const doluSatirlar = new Map<number, number[]>();
  for (const anahtar of hucreler) {
    const [satirNo, sutunNo] = anahtar.split(":").map(Number);
    doluSatirlar.set(satirNo, [...(doluSatirlar.get(satirNo) ?? []), sutunNo]);
  }
  const sonSatir = Math.max(...doluSatirlar.keys());
  for (const [satirNo, sutunlar] of doluSatirlar) {
    sutunlar.sort((a, b) => a - b);
    sutunlar.forEach((sutunNo, sira) => {
      expect(sutunNo, `satır ${satirNo} içinde delik`).toBe(sira);
    });
    if (satirNo < sonSatir) {
      expect(sutunlar, `satır ${satirNo} eksik`).toHaveLength(sutunSayisi);
    }
  }

  const acikPozisyon = sonuc.findIndex((oge) => oge.orijinalIndeks === acikIndeks);
  const hucreBaslangici = sonuc
    .slice(0, acikPozisyon)
    .reduce((toplam, oge) => toplam + (oge.orijinalIndeks === acikIndeks ? 2 : 1), 0);
  expect(hucreBaslangici % sutunSayisi + 2).toBeLessThanOrEqual(sutunSayisi);
}

describe("hesaplaYerindeIzgaraListesi", () => {
  it("açık kart sağ sütunda değilse sıralamayı değiştirmez", () => {
    for (const acikIndeks of [0, 1, 2]) {
      const sonuc = hesaplaYerindeIzgaraListesi(liste(10), acikIndeks, 4);
      expect(sonuc.map((oge) => oge.orijinalIndeks)).toEqual(
        Array.from({ length: 10 }, (_, index) => index),
      );
    }
  });

  it("1. satırın en sağındaki kartı bir yuva sola taşır", () => {
    const sonuc = hesaplaYerindeIzgaraListesi(liste(10), 3, 4);
    expect(sonuc.map((oge) => oge.orijinalIndeks)).toEqual([0, 1, 3, 2, 4, 5, 6, 7, 8, 9]);
  });

  it("2. ve 3. satırın en sağındaki kartta da kaydırmayı uygular", () => {
    expect(hesaplaYerindeIzgaraListesi(liste(10), 7, 4).map((oge) => oge.orijinalIndeks)).toEqual([
      0, 1, 2, 3, 4, 5, 7, 6, 8, 9,
    ]);
    expect(hesaplaYerindeIzgaraListesi(liste(12), 11, 4).map((oge) => oge.orijinalIndeks)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 10,
    ]);
  });

  it("2 sütunda en sağ kartı tam satıra yayar", () => {
    expect(hesaplaYerindeIzgaraListesi(liste(3), 1, 2).map((oge) => oge.orijinalIndeks)).toEqual([
      1, 0, 2,
    ]);
    expect(hesaplaYerindeIzgaraListesi(liste(6), 5, 2).map((oge) => oge.orijinalIndeks)).toEqual([
      0, 1, 2, 3, 5, 4,
    ]);
  });

  it("3 sütunda en sağ kartı bir yuva sola taşır", () => {
    expect(hesaplaYerindeIzgaraListesi(liste(8), 2, 3).map((oge) => oge.orijinalIndeks)).toEqual([
      0, 2, 1, 3, 4, 5, 6, 7,
    ]);
    expect(hesaplaYerindeIzgaraListesi(liste(8), 5, 3).map((oge) => oge.orijinalIndeks)).toEqual([
      0, 1, 2, 3, 5, 4, 6, 7,
    ]);
  });

  it("son eleman en sağdaysa da bir yuva sola taşır ve kartı kaybetmez", () => {
    expect(hesaplaYerindeIzgaraListesi(liste(4), 3, 4).map((oge) => oge.orijinalIndeks)).toEqual([
      0, 1, 3, 2,
    ]);
    expect(hesaplaYerindeIzgaraListesi(liste(8), 7, 4).map((oge) => oge.orijinalIndeks)).toEqual([
      0, 1, 2, 3, 4, 5, 7, 6,
    ]);
  });

  it("geçersiz indeks ve tek sütunda düz listeye güvenli düşer", () => {
    const duz = liste(5).map((urun, orijinalIndeks) => ({ urun, orijinalIndeks }));
    expect(hesaplaYerindeIzgaraListesi(liste(5), null, 4)).toEqual(duz);
    expect(hesaplaYerindeIzgaraListesi(liste(5), -1, 4)).toEqual(duz);
    expect(hesaplaYerindeIzgaraListesi(liste(5), 5, 4)).toEqual(duz);
    expect(hesaplaYerindeIzgaraListesi(liste(5), 1.5, 4)).toEqual(duz);
    expect(hesaplaYerindeIzgaraListesi(liste(5), 3, 1)).toEqual(duz);
  });

  it("her sınır durumunda ızgara deliksizdir ve tüm ürünler tek kez yer alır", () => {
    for (const sutunSayisi of [2, 3, 4]) {
      for (let urunSayisi = 1; urunSayisi <= 13; urunSayisi += 1) {
        for (let acikIndeks = 0; acikIndeks < urunSayisi; acikIndeks += 1) {
          yerlesimDogrula(sutunSayisi, urunSayisi, acikIndeks);
        }
      }
    }
  });
});

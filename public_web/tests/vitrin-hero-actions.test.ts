import { describe, expect, it } from "vitest";
import { heroActions, type HeroActionVeri } from "../src/lib/vitrinHeroActions";
import { PROFILES } from "../src/lib/vitrinProfile";

const doluVeri: HeroActionVeri = {
  phoneUrl: "tel:+905551234567",
  whatsappNumarasi: "905551234567",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=41,29",
};

const kuafor = PROFILES.find((p) => p.id === "kuafor")!;
const giyim = PROFILES.find((p) => p.id === "giyim")!;

describe("heroActions - perakende mağaza aksiyonları", () => {
  it("kuaför profilinde WhatsApp etiketi sabit WhatsApp'tır ve randevu metni taşımaz", () => {
    const butonlar = heroActions(kuafor, doluVeri);
    const whatsapp = butonlar.find((b) => b.anahtar === "whatsapp");
    expect(whatsapp?.etiket).toBe("WhatsApp");
    expect(whatsapp?.href).toContain("wa.me/905551234567");
    expect(whatsapp?.href).not.toContain("randevu");
  });

  it("bookingUrl verilse bile Randevu Al butonu üretilmez", () => {
    const butonlar = heroActions(kuafor, {
      ...doluVeri,
      bookingUrl: "/v/kuafor-ayse/randevu",
    });
    expect(butonlar.some((b) => b.anahtar === "randevu")).toBe(false);
    expect(butonlar.some((b) => b.etiket === "Randevu Al")).toBe(false);
  });

  it("ürün kategorisinde de bookingUrl buton üretmez", () => {
    const butonlar = heroActions(giyim, {
      ...doluVeri,
      bookingUrl: "/v/edefter-butik/randevu",
    });
    expect(butonlar.some((b) => b.anahtar === "randevu")).toBe(false);
  });

  it("giyim profilinde WhatsApp ve Yol Tarifi çıkar, Web Sitesi çıkmaz", () => {
    const butonlar = heroActions(giyim, doluVeri);
    const whatsapp = butonlar.find((b) => b.anahtar === "whatsapp");
    expect(whatsapp?.etiket).toBe("WhatsApp");
    expect(butonlar.some((b) => b.anahtar === "maps")).toBe(true);
    expect(butonlar.some((b) => b.anahtar === "website")).toBe(false);
  });

  it("whatsappNumarasi null ise WhatsApp butonu dönmez", () => {
    const butonlar = heroActions(kuafor, { ...doluVeri, whatsappNumarasi: null });
    expect(butonlar.some((b) => b.anahtar === "whatsapp")).toBe(false);
  });

  it("phoneUrl varsa telefon her zaman ilk sıradadır", () => {
    for (const p of PROFILES) {
      const butonlar = heroActions(p, doluVeri);
      if (butonlar.length === 0) continue;
      expect(butonlar[0], p.id).toEqual(
        expect.objectContaining({ anahtar: "telefon", etiket: "Hemen Ara" })
      );
    }
  });

  it("phoneUrl yoksa ilk buton WhatsApp olur", () => {
    const butonlar = heroActions(kuafor, { ...doluVeri, phoneUrl: null });
    expect(butonlar[0]?.anahtar).toBe("whatsapp");
  });

  it("mapsUrl null ise Yol Tarifi butonu çıkmaz", () => {
    const butonlar = heroActions(giyim, { ...doluVeri, mapsUrl: null });
    expect(butonlar.some((b) => b.anahtar === "maps")).toBe(false);
  });

  it("19 kategorinin hiçbirinde Web Sitesi CTA'sı üretilmez", () => {
    for (const p of PROFILES) {
      const butonlar = heroActions(p, doluVeri);
      expect(butonlar.some((b) => b.anahtar === "website"), p.id).toBe(false);
    }
  });

  it("19 kategorinin hiçbirinde randevu butonu üretilmez", () => {
    for (const p of PROFILES) {
      const butonlar = heroActions(p, { ...doluVeri, bookingUrl: `/v/test-${p.id}/randevu` });
      expect(butonlar.some((b) => b.anahtar === "randevu"), p.id).toBe(false);
      expect(butonlar.some((b) => b.etiket.toLowerCase().includes("randevu")), p.id).toBe(false);
    }
  });

  it("aynı anahtardan iki buton dönmez - 19 profilin hepsinde", () => {
    for (const p of PROFILES) {
      const butonlar = heroActions(p, doluVeri);
      const anahtarlar = butonlar.map((b) => b.anahtar);
      expect(new Set(anahtarlar).size, `${p.id} anahtar tekrarı`).toBe(anahtarlar.length);
    }
  });

  it("19 kategorinin hepsi patlamadan çalışır ve her butonun href'i boş değildir", () => {
    expect(PROFILES.length).toBe(19);
    for (const p of PROFILES) {
      const butonlar = heroActions(p, doluVeri);
      for (const b of butonlar) {
        expect(b.href.length, `${p.id}/${b.anahtar} href boş`).toBeGreaterThan(0);
        expect(b.etiket.length, `${p.id}/${b.anahtar} etiket boş`).toBeGreaterThan(0);
      }
    }
  });
});

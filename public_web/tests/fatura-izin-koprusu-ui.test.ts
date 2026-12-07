import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ index: 0, values: {} as Record<number, unknown> }));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      const index = state.index++;
      return actual.useState(Object.hasOwn(state.values, index) ? state.values[index] : initial);
    },
  };
});

import { HeroTelefonSahnesi } from "@/components/landing/HeroTelefonSahnesi";
import InvoiceToProducts, {
  faturaSatiriDurumunuHazirla,
  izinTalebiIstekGovdesi,
  izinWhatsappPaylasimLinki,
  tamIzinBaglantisi,
} from "@/components/owner/InvoiceToProducts";
import type { EslesmisFaturaSatiri } from "@/lib/faturaEslestir";

const LINE_UUID_1 = "11111111-1111-4111-8111-111111111111";
const LINE_UUID_2 = "22222222-2222-4222-8222-222222222222";
const PRODUCT_UUID_1 = "33333333-3333-4333-8333-333333333333";

function ornekSatir() {
  const satir: EslesmisFaturaSatiri = {
    hamSatir: "Örnek Erkek Fanila",
    model: "",
    ad: "Örnek Erkek Fanila",
    barkod: "",
    varyant: "",
    beden: "",
    marka: "Tutku İç Giyim",
    adet: 10,
    birim: "adet",
    alisBirimFiyat: 85.5,
    satirToplam: 855,
    guven: 1,
    sonuc: "eksik",
    katalog: {
      firma: "",
      kaynakFirma: "Tutku İç Giyim",
      uretici: "Tutku İç Giyim",
      dayanak: "ad",
      izinDurumu: "yok",
      resmiAd: "Örnek Erkek Fanila",
      marka: "Tutku İç Giyim",
      aciklama: "",
      gorseller: [],
      gorselAdaylari: [],
      kaynak: "https://manufacturer.example/fanila",
    },
  };
  return {
    ...faturaSatiriDurumunuHazirla(
      { ...satir, satirId: LINE_UUID_1, urunId: PRODUCT_UUID_1 },
      "",
    ),
    satirId: LINE_UUID_1,
  };
}

function renderEkran(args: {
  adim: string;
  tedarikci: string;
  satirlar: ReturnType<typeof ornekSatir>[];
}) {
  state.index = 0;
  state.values = {
    0: args.adim,
    1: {
      satirlar: args.satirlar,
      belgeAdedi: null,
      belgeToplami: null,
      tedarikci: args.tedarikci,
      tedarikciVergiNo: "1234567890",
    },
    2: args.satirlar,
  };
  return renderToStaticMarkup(
    createElement(InvoiceToProducts, {
      storeSlug: "ornek-butik",
      onUploaded: async () => {},
    }),
  );
}

describe("InvoiceToProducts WhatsApp izin kutusu temizligi ve arayuz hizalamasi", () => {
  it("urunler adiminda tedarikci veya marka dolu olsa bile WhatsApp izin kutusunu gostermez", () => {
    const satirMarkali = {
      ...ornekSatir(),
      marka: "Tutku",
      katalog: { ...ornekSatir().katalog!, marka: "Tutku" },
    };

    for (const tedarikci of ["Örnek Toptancı A.Ş.", ""]) {
      const html = renderEkran({
        adim: "urunler",
        tedarikci,
        satirlar: [satirMarkali],
      });
      expect(html).not.toContain("Üretici İzin Köprüsü");
      expect(html).not.toContain("Üretici İzni Talep Et");
      expect(html).not.toContain("WhatsApp ile Üreticiye İlet");
      expect(html).not.toContain("Onay Linki Hazır");
      expect(html).not.toContain("https://wa.me/?text=");
      expect(html).not.toContain("1234567890");
    }
  });

  it("sec ve okunuyor adimlarinda da uretici izin baglantisi metni veya kutusu gosterilmez", () => {
    const secHtml = renderEkran({
      adim: "sec",
      tedarikci: "Tutku İç Giyim",
      satirlar: [ornekSatir()],
    });
    expect(secHtml).not.toContain("Üretici İzin Köprüsü");
    expect(secHtml).not.toContain("üretici izin bağlantısında");

    const okunuyorHtml = renderEkran({
      adim: "okunuyor",
      tedarikci: "Tutku İç Giyim",
      satirlar: [ornekSatir()],
    });
    expect(okunuyorHtml).not.toContain("Üretici İzin Köprüsü");
  });

  it("sec adiminda tedarikci bos gelen onceki islemlerde Firma okunamadi yazmaz", () => {
    state.index = 0;
    state.values = {
      0: "sec",
      9: [
        {
          islemKimligi: LINE_UUID_1,
          durum: "inceleme",
          tedarikci: "",
          olusturma: "2026-11-19T10:00:00Z",
          satirSayisi: 4,
          asama: "hazir",
        },
      ],
    };
    const html = renderToStaticMarkup(
      createElement(InvoiceToProducts, {
        storeSlug: "ornek-butik",
        onUploaded: async () => {},
      }),
    );
    expect(html).toContain("Fatura kaydı");
    expect(html).not.toContain("Firma okunamadı");
  });

  it("KesfetIcerik masaustunde MascotFab ile cakisamayan alt bosluk ve VitrinKarti tek satir buton hizasi tasir", () => {
    const kesfetKaynak = readFileSync(
      resolve(__dirname, "../src/components/kesfet/KesfetIcerik.tsx"),
      "utf-8",
    );
    expect(kesfetKaynak).toContain("text-lp-text min-[901px]:pb-28");
    expect(kesfetKaynak).toContain("min-[1200px]:grid-cols-4");
    expect(kesfetKaynak).not.toContain("min-[1000px]:grid-cols-4");

    const faturaCss = readFileSync(
      resolve(__dirname, "../src/components/owner/faturaAkis.css"),
      "utf-8",
    );
    expect(faturaCss).not.toContain("fatura-izin-paneli");

    const kartKaynak = readFileSync(
      resolve(__dirname, "../src/components/kesfet/VitrinKarti.tsx"),
      "utf-8",
    );
    expect(kartKaynak).toContain("grid-cols-[minmax(0,1fr)_auto]");
    expect(kartKaynak).toContain("whitespace-nowrap");
    expect(kartKaynak).toContain("Şablonu Kullan");
  });

  it("HeroTelefonSahnesi Instagram alt aciklamasini kesmeden tam metin olarak render eder", () => {
    state.index = 0;
    state.values = {};
    const html = renderToStaticMarkup(
      createElement(HeroTelefonSahnesi, {
        profiller: [],
      }),
    );
    expect(html).toContain("Sosyal medyada seni keşfetsinler");
    expect(html).not.toMatch(/<span class="block truncate[^"]*">Sosyal medyada seni keşfetsinler<\/span>/);
  });
});

describe("Kural 32 izin talebi payload ve link yardimcilari", () => {
  it("gecerli satirId ve urunId ile Kural 32 temizlenmis payload uretir ve UUID tekillestirir", () => {
    const payload = izinTalebiIstekGovdesi(
      "ornek-butik",
      "Tutku A.Ş. VKN 1234567890 ETTN-9999",
      [
        {
          satirId: LINE_UUID_1,
          urunId: PRODUCT_UUID_1,
          marka: "Tutku",
          katalog: { marka: "Tutku İç Giyim iskonto %20" },
        },
        {
          satirId: LINE_UUID_1,
          urunId: "gecersiz-id",
          marka: "Tutku",
          katalog: null,
        },
        {
          satirId: LINE_UUID_2,
          urunId: null,
          marka: "",
          katalog: null,
        },
      ],
    );

    expect(payload).toEqual({
      slug: "ornek-butik",
      supplierName: "Tutku A.Ş.",
      brand: "Tutku İç Giyim",
      lineIds: [LINE_UUID_1, LINE_UUID_2],
      productIds: [PRODUCT_UUID_1],
    });
    const raw = JSON.stringify(payload);
    expect(raw).not.toContain("1234567890");
    expect(raw).not.toContain("ETTN-9999");
    expect(raw).not.toContain("iskonto");
    expect(raw).not.toContain("supplierTaxId");
    expect(raw).not.toContain("alisBirimFiyat");
  });

  it("negatif uc durumlar: eksik slug, bos tedarikci veya gecersiz UUID listesinde null doner", () => {
    expect(
      izinTalebiIstekGovdesi("", "Tutku", [{ satirId: LINE_UUID_1, urunId: PRODUCT_UUID_1 }]),
    ).toBeNull();
    expect(
      izinTalebiIstekGovdesi("ornek-butik", "1234567890", [{ satirId: LINE_UUID_1 }]),
    ).toBeNull();
    expect(
      izinTalebiIstekGovdesi("ornek-butik", "Tutku", [
        { satirId: "not-a-uuid", urunId: "still-bad" },
      ]),
    ).toBeNull();
    expect(izinTalebiIstekGovdesi("ornek-butik", "Tutku", [])).toBeNull();
    expect(
      izinTalebiIstekGovdesi("ornek-butik", "", [
        { satirId: LINE_UUID_1, marka: "VKN 1234567890" },
      ]),
    ).toBeNull();
  });

  it("tedarikci bos iken satir markasindan Kural 32 uyumlu izin talebi payloadu uretir", () => {
    const payload = izinTalebiIstekGovdesi("ornek-butik", "", [
      {
        satirId: LINE_UUID_1,
        urunId: PRODUCT_UUID_1,
        marka: "Tutku",
        katalog: null,
      },
    ]);
    expect(payload).toEqual({
      slug: "ornek-butik",
      supplierName: "Tutku",
      brand: "Tutku",
      lineIds: [LINE_UUID_1],
      productIds: [PRODUCT_UUID_1],
    });
  });

  it("tamIzinBaglantisi ve izinWhatsappPaylasimLinki temiz URL uretir", () => {
    const full = tamIzinBaglantisi("/izin-talebi/abc123", "https://www.vixrex.com/");
    expect(full).toBe("https://www.vixrex.com/izin-talebi/abc123");
    expect(tamIzinBaglantisi("https://vixrex.com/izin-talebi/xyz", "https://ignored.local")).toBe(
      "https://vixrex.com/izin-talebi/xyz",
    );

    const wa = izinWhatsappPaylasimLinki("Tutku VKN 1234567890", full);
    expect(wa.startsWith("https://wa.me/?text=")).toBe(true);
    const decoded = decodeURIComponent(wa.replace("https://wa.me/?text=", ""));
    expect(decoded).toContain("Tutku");
    expect(decoded).toContain(full);
    expect(decoded).not.toContain("1234567890");
    expect(decoded).not.toContain("VKN");
  });
});

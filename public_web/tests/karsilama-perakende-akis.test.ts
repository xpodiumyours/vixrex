import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.com",
  buildSiteUrl: (path: string) => `https://vixrex.com${path.startsWith("/") ? path : `/${path}`}`,
}));

vi.mock("next/link", () => ({
  default: (props: {
    href: string;
    children?: unknown;
    className?: string;
    "aria-label"?: string;
    onClick?: (event: unknown) => void;
  }) =>
    createElement(
      "a",
      {
        href: props.href,
        className: props.className,
        "aria-label": props["aria-label"],
        onClick: props.onClick,
      },
      props.children as never,
    ),
}));

vi.mock("next/image", () => ({
  default: (props: {
    src: string;
    alt: string;
    width?: number;
    height?: number;
    className?: string;
  }) =>
    createElement("img", {
      src: props.src,
      alt: props.alt,
      width: props.width,
      height: props.height,
      className: props.className,
    }),
}));

vi.mock("@/components/landing/LandingApkAssistant", () => ({
  LandingApkAssistant: () => createElement("div", { "data-testid": "mock-apk-assistant" }),
}));

import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { HeroSection } from "@/components/landing/HeroSection";
import { StepsSection } from "@/components/landing/StepsSection";
import { ValueBand } from "@/components/landing/ValueBand";

function gorunurMetin(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function heroHtml(blogErisimi = false): string {
  return renderToStaticMarkup(
    createElement(HeroSection, {
      profiller: [],
      blogErisimi,
      onStartAssistant: vi.fn(),
    }),
  );
}

function degerBandiHtml(): string {
  return renderToStaticMarkup(createElement(ValueBand));
}

function ozelliklerHtml(): string {
  return renderToStaticMarkup(createElement(FeaturesSection));
}

function adimlarHtml(): string {
  return renderToStaticMarkup(createElement(StepsSection));
}

type ElemanSekli = { type?: unknown; props?: Record<string, unknown> };

function elemanBul(
  node: unknown,
  kosul: (el: ElemanSekli) => boolean,
): ElemanSekli | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const parca of node) {
      const bulunan = elemanBul(parca, kosul);
      if (bulunan) return bulunan;
    }
    return null;
  }
  const el = node as ElemanSekli;
  if (kosul(el)) return el;
  return elemanBul(el.props?.children, kosul);
}

describe("karşılama sayfası fiziksel perakende akışı", () => {
  it("HeroSection üretici markalar bağlantısını, perakende rozetlerini ve mevcut kilitleri korur", () => {
    const kapali = heroHtml(false);
    expect(kapali).toContain('href="#uretici-markalar"');
    expect(kapali).toContain("Üretici Markalar");
    expect(kapali).toContain("14 gün kartsız tanışma");
    expect(kapali).toContain("Kapanmayan 10 ürünlük kartvizit");
    expect(kapali).toContain("%0 satış komisyonu");
    expect(kapali).toContain("Link ve QR hazır");
    expect(kapali).not.toContain("Kredi kartı gerekmez");

    expect(kapali).toContain("/images/vixrex_v_crystal_mascot.webp");
    expect(kapali).toContain('href="/kesfet"');
    expect(kapali).toContain('href="/giris"');
    expect(kapali).toContain('href="#neden-vixrex"');
    expect(kapali).toContain('href="#nasil-calisir"');
    expect(kapali).toContain('name="isletme"');
    expect(kapali).toContain("Ücretsiz Vitrinimi Hazırla");
    expect(kapali).not.toContain('href="/blog"');

    expect(heroHtml(true)).toContain('href="/blog"');
  });

  it("HeroSection üretici markalar bağlantısını kaydırır ve form işletme adını kırparak asistanı başlatır", () => {
    const baslat = vi.fn();
    const agac = HeroSection({
      profiller: [],
      blogErisimi: false,
      onStartAssistant: baslat,
    });

    const baglanti = elemanBul(
      agac,
      (el) => el.props?.href === "#uretici-markalar",
    );
    expect(baglanti).not.toBeNull();

    const kaydir = vi.fn();
    const orijinalDocument = globalThis.document;
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { getElementById: () => ({ scrollIntoView: kaydir }) },
    });
    try {
      const engelle = vi.fn();
      (baglanti?.props?.onClick as (event: unknown) => void)({
        preventDefault: engelle,
      });
      expect(engelle).toHaveBeenCalledTimes(1);
      expect(kaydir).toHaveBeenCalledWith({ behavior: "smooth" });
    } finally {
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: orijinalDocument,
      });
    }

    const form = elemanBul(agac, (el) => el.type === "form");
    expect(form).not.toBeNull();

    const orijinalFormData = globalThis.FormData;
    try {
      globalThis.FormData = class {
        get() {
          return "  Mahalle Butik  ";
        }
      } as unknown as typeof FormData;
      const engelle = vi.fn();
      (form?.props?.onSubmit as (event: unknown) => void)({
        preventDefault: engelle,
        currentTarget: {},
      });
      expect(engelle).toHaveBeenCalledTimes(1);
      expect(baslat).toHaveBeenCalledWith("Mahalle Butik");
    } finally {
      globalThis.FormData = orijinalFormData;
    }
  });

  it("ValueBand neden-vixrex kimliğini korur ve fiziksel mağaza değerlerini yazar", () => {
    const html = degerBandiHtml();
    const metin = gorunurMetin(html);

    expect(html).toContain('id="neden-vixrex"');
    expect(metin).toContain("Resmî Marka Rafı");
    expect(metin).toContain("2 Saat Rafta Ayırt");
    expect(metin).toContain("Google Ürün Rafı");
    expect(metin).toContain("İlçe × Marka Ağı");
    expect(metin).toContain("WhatsApp & QR");
    expect(metin).toContain("Fiziksel mağazan");
    expect(metin).not.toContain("Müşterin ihtiyaç duyduğu");
    expect(metin).not.toContain("Sosyal medya");
  });

  it("FeaturesSection dört gerçek perakende yeteneğini yazar ve eski MVP metinlerini taşımaz", () => {
    const html = ozelliklerHtml();
    const metin = gorunurMetin(html);

    expect(html).not.toContain('id="uretici-markalar"');
    expect(metin).toContain("Fiş ve faturadan hazır ürün kartı");
    expect(metin).toContain("Vitrinin üstünde dokunarak yönet");
    expect(metin).toContain("Google ürün rafı ve yerel rehber");
    expect(metin).toContain("2 Saat Rafta Ayırt ile dükkâna müşteri");
    expect(metin).toContain("1–3 orijinal üretici fotoğrafı");
    expect(metin).toContain("21 mağaza alanını");
    expect(metin).toContain("4 yerel SSS");
    expect(metin).toContain("2 saatliğine adına ayırtsın");

    expect(metin).not.toContain("Temel bilgilerini ekle");
    expect(metin).not.toContain("ürün, hizmet ve iletişim");
    expect(metin.toLowerCase()).not.toContain("hizmet");
    expect(html).not.toContain("text-lp-pink");
  });

  it("StepsSection üç adımda fatura gizliliğini, yayın alanlarını ve mağaza müşteri akışını işler", () => {
    const html = adimlarHtml();
    const metin = gorunurMetin(html);

    expect(html).toContain('id="nasil-calisir"');
    expect(metin).toContain("VKN");
    expect(metin).toContain("IBAN");
    expect(metin).toContain("fatura numarası ve iskonto gizli");
    expect(metin).toContain("alış fiyatın yalnız kendi ürün yönetim ekranında kâr hesabın için açıktır");
    expect(metin).toContain("ayrı taslak bölümünde korunur");
    expect(metin).toContain("esnaf fotoğrafınla yayına alınır");
    expect(metin).toContain("1–3 orijinal üretici fotoğrafı");
    expect(metin).toContain("bedenler tek ürün kartında birleşir");
    expect(metin).toContain("6 zorunlu alanla yayına çıkış");
    expect(metin).toContain("Resmî Marka Rafı");
    expect(metin).toContain("İlçe × Marka satış noktası sayfası");
    expect(metin).toContain("2 Saat Rafta Ayırt listesinden bedenini seçip");
  });

  it("dört bileşenin çıktısında eski MVP ifadesi, sahte yıldız/puan ve model jargonu bulunmaz", () => {
    const tumHtml = [
      heroHtml(false),
      heroHtml(true),
      degerBandiHtml(),
      ozelliklerHtml(),
      adimlarHtml(),
    ].join("\n");
    const metin = gorunurMetin(tumHtml);
    const kucukMetin = metin.toLocaleLowerCase("tr-TR");

    expect(metin).not.toContain("ürün, hizmet ve iletişim");
    expect(metin).not.toContain("Temel bilgilerini ekle");
    expect(metin).not.toContain("★");
    expect(metin).not.toContain("4.9");
    expect(metin).not.toContain("4.8");
    expect(kucukMetin).not.toContain("yapay zeka");
    expect(kucukMetin).not.toContain("yapay zekâ");
    expect(metin).not.toContain("Gemini");
    expect(metin).not.toMatch(/\b(ai|bot)\b/i);
  });
});

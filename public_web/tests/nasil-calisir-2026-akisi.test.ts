import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockBlogYayindaMi = vi.hoisted(() => vi.fn(() => false));

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.com",
  buildSiteUrl: (path: string) => `https://vixrex.com${path.startsWith("/") ? path : `/${path}`}`,
}));

vi.mock("@/data/blogYazilari", () => ({
  blogYayindaMi: mockBlogYayindaMi,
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

import HakkimizdaPage from "@/app/(site)/hakkimizda/page";
import YardimPage from "@/app/(site)/yardim/page";
import { HeroSection } from "@/components/landing/HeroSection";
import { StepsSection } from "@/components/landing/StepsSection";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";

function gorunurMetniCikar(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function yasakliJargonYok(html: string) {
  const metin = gorunurMetniCikar(html);
  const kucuk = metin.toLocaleLowerCase("tr-TR");
  expect(kucuk).not.toContain("yapay zekâ");
  expect(kucuk).not.toContain("yapay zeka");
  expect(metin).not.toMatch(/\b(ai|llm|ocr|seo|geo|gemini|bot)\b/i);
}

function eslesmeSayisi(metin: string, aranan: string): number {
  return metin.split(aranan).length - 1;
}

describe("2026 Nasıl Çalışır akışı — gerçek bileşen render doğrulaması", () => {
  beforeEach(() => {
    mockBlogYayindaMi.mockReturnValue(false);
  });

  it("HeroSection 2026 akışını, mobil/masaüstü Nasıl Çalışır düğmesini ve zorunlu kilitleri render eder", () => {
    const html = renderToStaticMarkup(
      createElement(HeroSection, {
        profiller: [],
        onStartAssistant: vi.fn(),
      }),
    );

    expect(html).toContain("birkaç dakikada hazır");
    expect(html).toContain('name="isletme"');
    expect(html).toContain("Ücretsiz Vitrinimi Hazırla");
    expect(html).toContain('href="#neden-vixrex"');
    expect(html).toContain('href="#nasil-calisir"');
    expect(html).toContain("/images/vixrex_v_crystal_mascot.webp");

    expect(html).toContain(
      "Toptancı fişini veya faturanı yükle; ürün kodlarından resmî fotoğraflı ürün kartların hazırlansın, mağaza tanıtımın, ürün rehberin ve Google ürün rafın tek vitrinde kurulsun.",
    );
    expect(html).toContain("Vixrex Nasıl Çalışır?");
    expect(html).toContain("Fişten vitrine 3 adım");
    expect(html).toContain("Fişten Hazır Ürün Kartı");
    expect(html).toContain("Hazır Tanıtım &amp; Google Rafı");
    expect(html).toContain("Mahalleden Dükkâna Müşteri");
    expect(html).not.toContain("animate-pulse");

    yasakliJargonYok(html);
  });

  it("HeroSection içindeki her iki #nasil-calisir bağlantısı tıklamada smooth scroll çağırır ve hedef yoksa hata atmaz", () => {
    const tree = HeroSection({
      profiller: [],
      onStartAssistant: vi.fn(),
    });

    const baglantilariBul = (node: unknown): Array<(event: unknown) => void> => {
      if (!node || typeof node !== "object") return [];
      if (Array.isArray(node)) {
        return node.flatMap((item) => baglantilariBul(item));
      }
      const el = node as {
        type?: unknown;
        props?: { href?: unknown; onClick?: (event: unknown) => void; children?: unknown };
      };
      const altSonuclar = baglantilariBul(el.props?.children);
      if (
        (el.type === "a" || typeof el.type === "function") &&
        el.props?.href === "#nasil-calisir" &&
        typeof el.props?.onClick === "function"
      ) {
        return [el.props.onClick, ...altSonuclar];
      }
      return altSonuclar;
    };

    const baglantilar = baglantilariBul(tree);
    expect(baglantilar).toHaveLength(2);

    const originalDocument = globalThis.document;
    try {
      for (const onClick of baglantilar) {
        expect(onClick).toBeTypeOf("function");
        const scrollIntoView = vi.fn();
        Object.defineProperty(globalThis, "document", {
          configurable: true,
          value: {
            getElementById: (id: string) =>
              id === "nasil-calisir" ? { scrollIntoView } : null,
          },
        });

        const preventDefault = vi.fn();
        onClick({ preventDefault });
        expect(preventDefault).toHaveBeenCalledTimes(1);
        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth" });

        Object.defineProperty(globalThis, "document", {
          configurable: true,
          value: {
            getElementById: () => null,
          },
        });
        expect(() => onClick({ preventDefault: vi.fn() })).not.toThrow();
      }
    } finally {
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: originalDocument,
      });
    }
  });

  it("StepsSection başlık kilidini ve 3 adım güvencelerini render eder, kırık /uretici-pilot bağlantısı içermez", () => {
    const html = renderToStaticMarkup(createElement(StepsSection));

    expect(html).toContain('id="nasil-calisir"');
    expect(html).toContain("scroll-mt-20");
    expect(html).toContain("VİXREX NASIL ÇALIŞIR?");
    expect(html).toContain("Üç adımda dijital vitrinin hazır");
    expect(html).toContain("Alış Fiyatın Gizli Kalır");
    expect(html).toContain("Fişini yükle, ürün kartların hazırlansın");
    expect(html).toContain("Tek Satır Yazı Yazmadan");
    expect(html).toContain("6 temel bilgiyi gir, tüm vitrinin kurulsun");
    expect(html).toContain("%0 Komisyon · Yerinde Teslim");
    expect(html).toContain("Mahalle müşterin rafta ayırtsın, dükkâna gelsin");
    expect(html).toContain("Mahallendeki müşteri");
    expect(html).not.toContain("Yakında");
    expect(html).not.toContain("/uretici-pilot");
    expect(html).not.toContain("Üretici Pilot");
    expect(html).not.toContain("animate-pulse");

    yasakliJargonYok(html);
  });

  it("SiteHeader ve SiteFooter blog kapalı/açık durumlarında Nasıl Çalışır bağlantısını ve tekil yasal linkleri korur, kırık /uretici-pilot bağlantısı içermez", () => {
    const headerBlogKapali = renderToStaticMarkup(createElement(SiteHeader));
    expect(headerBlogKapali).toContain('href="/#nasil-calisir"');
    expect(headerBlogKapali).toContain("Nasıl Çalışır?");
    expect(headerBlogKapali).toContain("hidden");
    expect(headerBlogKapali).toContain("sm:inline-flex");
    expect(headerBlogKapali).not.toContain('href="/blog"');
    expect(headerBlogKapali.indexOf('href="/#nasil-calisir"')).toBeLessThan(
      headerBlogKapali.indexOf('href="/kesfet"'),
    );
    yasakliJargonYok(headerBlogKapali);

    const footerBlogKapali = renderToStaticMarkup(createElement(SiteFooter));
    expect(footerBlogKapali).toContain('href="/#nasil-calisir"');
    expect(footerBlogKapali).toContain("Nasıl Çalışır?");
    expect(footerBlogKapali).not.toContain("/uretici-pilot");
    expect(footerBlogKapali).not.toContain("Üretici Pilot");
    expect(footerBlogKapali).not.toContain('href="/blog"');
    expect(eslesmeSayisi(footerBlogKapali, 'href="/privacy"')).toBe(1);
    expect(eslesmeSayisi(footerBlogKapali, 'href="/legal/terms"')).toBe(1);
    yasakliJargonYok(footerBlogKapali);

    mockBlogYayindaMi.mockReturnValue(true);

    const headerBlogAcik = renderToStaticMarkup(createElement(SiteHeader));
    expect(headerBlogAcik).toContain('href="/blog"');
    expect(headerBlogAcik).toContain('href="/#nasil-calisir"');
    expect(headerBlogAcik.indexOf('href="/#nasil-calisir"')).toBeLessThan(
      headerBlogAcik.indexOf('href="/kesfet"'),
    );
    yasakliJargonYok(headerBlogAcik);

    const footerBlogAcik = renderToStaticMarkup(createElement(SiteFooter));
    expect(footerBlogAcik).toContain('href="/blog"');
    expect(footerBlogAcik).toContain('href="/#nasil-calisir"');
    expect(footerBlogAcik).not.toContain("/uretici-pilot");
    expect(footerBlogAcik).not.toContain("Üretici Pilot");
    expect(eslesmeSayisi(footerBlogAcik, 'href="/privacy"')).toBe(1);
    expect(eslesmeSayisi(footerBlogAcik, 'href="/legal/terms"')).toBe(1);
    yasakliJargonYok(footerBlogAcik);
  });

  it("HakkimizdaPage işletme künyesini render eder ve kırık /uretici-pilot bağlantısı içermez", () => {
    const html = renderToStaticMarkup(createElement(HakkimizdaPage));

    expect(html).toContain("Küçük işletmenin dijital vitrini");
    expect(html).toContain('href="/iletisim"');
    expect(html).not.toContain("/uretici-pilot");
    expect(html).not.toContain("Üretici Pilot");

    yasakliJargonYok(html);
  });

  it("YardimPage 1. sıraya Vixrex nasıl çalışır sorusunu ekler, mevcut 5 soruyu ve tıklanabilir KVKK bağlantısını korur", () => {
    const html = renderToStaticMarkup(createElement(YardimPage));

    const ilkSoruKonumu = html.indexOf("Vixrex nasıl çalışır?");
    const yayinSoruKonumu = html.indexOf("Vitrin nasıl yayınlanır?");
    expect(ilkSoruKonumu).toBeGreaterThan(-1);
    expect(yayinSoruKonumu).toBeGreaterThan(ilkSoruKonumu);

    expect(html).toContain("Ürünleri nasıl eklerim?");
    expect(html).toContain("Müşteriler vitrinimi nasıl görür?");
    expect(html).toContain("Rafta Ayırt ve ürün yönetimi nasıl çalışır?");
    expect(html).toContain("Verilerimi nasıl silebilirim?");
    expect(html).toContain("Rafta Ayırt");
    expect(html).not.toContain("2 Saat Rafta Ayırt");
    expect(html).toContain("mahallendeki müşteri");
    expect(html).not.toContain("Yakında");
    expect(html).toContain('href="/kvkk-basvuru-formu"');
    expect(html).toContain("KVKK Başvuru Formunu Aç");
    expect(gorunurMetniCikar(html)).not.toContain("/kvkk-basvuru-formu");

    yasakliJargonYok(html);
  });
});

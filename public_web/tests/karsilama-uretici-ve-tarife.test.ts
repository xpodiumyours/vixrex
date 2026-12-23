import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: (props: { href: string; children?: unknown; className?: string }) =>
    createElement("a", { href: props.href, className: props.className }, props.children as never),
}));

vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string; className?: string }) =>
    createElement("img", { src: props.src, alt: props.alt, className: props.className }),
}));

import { BottomCta } from "@/components/landing/BottomCta";
import { ComparisonSection } from "@/components/landing/ComparisonSection";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { ManufacturerSection } from "@/components/landing/ManufacturerSection";
import { TrustBand } from "@/components/landing/TrustBand";
import { KATMAN_SOZLESMELERI, kurusTLMetni } from "@/lib/fiyatlandirma";

function duzMetin(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function ciz(bilesen: () => unknown): { html: string; metin: string } {
  const html = renderToStaticMarkup(createElement(bilesen as never));
  return { html, metin: duzMetin(html) };
}

function dugmeBul(node: ReactNode): { props?: Record<string, unknown> } | null {
  if (Array.isArray(node)) {
    for (const parca of node) {
      const bulunan = dugmeBul(parca);
      if (bulunan) return bulunan;
    }
    return null;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return null;
  if (node.type === "button") return node as { props?: Record<string, unknown> };
  return dugmeBul(node.props.children as ReactNode);
}

const aktifUrun = KATMAN_SOZLESMELERI.pasif_kartvizit.kotalar.aktifUrun;
const esnafAylik = kurusTLMetni(KATMAN_SOZLESMELERI.esnaf_vitrin.lansmanAylikKurus);
const tanismaGun = KATMAN_SOZLESMELERI.tanisma.denemeGun ?? 0;
const tanismaUcreti = kurusTLMetni(KATMAN_SOZLESMELERI.tanisma.lansmanAylikKurus);

describe("ManufacturerSection", () => {
  it("üretici/toptancı reyonunu, 4 sütunlu ticari sır kalkanını ve 48 saat telif süresini gerçekten çizer", () => {
    const { html, metin } = ciz(ManufacturerSection);

    expect(metin).toContain("ÜRETİCİ VE TOPTANCI MARKALAR İÇİN");
    expect(metin).toContain("Kestiğiniz her fatura, bayinizin hazır dijital mağazasıdır");
    expect(metin).toContain("Faturadan Resmî Katalog Fotoğraflı Reyon");
    expect(metin).toContain("Toptan Fiyatınız, İskontonuz ve Marka Hakkınız Korumada");
    expect(metin).toContain("4 sütunlu ticari sır kalkanı");
    expect(metin).toContain("en geç 48 saat içinde sonuçlandırılır");
    expect(metin).toContain("1–3 orijinal katalog fotoğrafı");
    expect(metin).toContain("Resmî Marka Rafı");
    expect(metin).toContain("/kesfet/yerel");

    expect(html).toContain('href="/iletisim"');
    expect(html).toContain('href="/telif-bildirimi"');
    expect(metin).toContain("Bayi Ağı Kurumsal İşbirliği →");
    expect(metin).toContain("Telif ve Marka Koruma Kalkanı");

    expect(metin).not.toContain("/uretici-pilot");
    expect(metin.toLowerCase()).not.toContain("yapay zeka");
    expect(metin.toLowerCase()).not.toContain("gemini");
  });
});

describe("FeaturesSection ve ManufacturerSection üretici markalar bağlantısı", () => {
  it("birlikte render edildiğinde üretici-markalar kimliği tam 1 kez geçer ve sabit menü payı bırakır", () => {
    const html = [
      renderToStaticMarkup(createElement(FeaturesSection)),
      renderToStaticMarkup(createElement(ManufacturerSection)),
    ].join("\n");

    expect(html.split('id="uretici-markalar"').length - 1).toBe(1);
    const etiket = html.match(/<section[^>]*id="uretici-markalar"[^>]*>/)?.[0] ?? "";
    expect(etiket).toContain("scroll-mt-20");
  });
});

describe("ComparisonSection", () => {
  it("klasik yöntemlerle Vixrex'i karşılaştırır ve kaldırılan ürün-hizmet dilini taşımaz", () => {
    const { metin } = ciz(ComparisonSection);

    expect(metin).toContain("Klasik yöntemlerle");
    expect(metin).toContain("Vixrex ile");
    expect(metin).toContain("Tek tek ürün fotoğrafı çekme ve beden girme yükü");
    expect(metin).toContain("Yüksek pazaryeri komisyonları ve kargo/iade operasyonu");
    expect(metin).toContain("Mahalle müşterisinin dükkândaki güncel stoğu görememesi");
    expect(metin).toContain("Faturadan 1–3 resmî üretici fotoğrafıyla hazır ürün kartı ve beden birleştirme");
    expect(metin).toContain("Vitrinde Resmî Marka Rafı ve ilçe-marka satış noktası sayfası");
    expect(metin).toContain("21 alanlı bölünmüş ekranda canlı vitrin yönetimi");
    expect(metin).toContain("%0 komisyonla 2 Saat Rafta Ayırt ve doğrudan mağazadan teslim");

    expect(metin.toLowerCase()).not.toContain("ürünler ve hizmetler");
    expect(metin.toLowerCase()).not.toContain("hizmet");
  });
});

describe("TrustBand", () => {
  it("14 gün kartsız tanışmayı ve kapanmayan kartviziti fiyatlandırma sözleşmesinden dinamik okur", () => {
    const { html, metin } = ciz(TrustBand);

    expect(metin).toContain(`${tanismaGun} gün kartsız dene — süre bitse de dijital tabelan kapanmaz`);
    expect(metin).toContain(`${tanismaGun} günlük tanışma sonunda paket seçmezsen vitrinin silinmez; ${aktifUrun} ürünlük Temel Dijital Kartvizit olarak açık kalır.`);
    expect(metin).toContain(`${esnafAylik}'den başlar`);
    expect(metin).toContain(`${tanismaGun} gün kartsız tanışma (${tanismaUcreti})`);
    expect(metin).toContain(`Süre sonunda kapanmayan ${aktifUrun} ürünlük kartvizit`);
    expect(metin).toContain("%0 perakende satış komisyonu");
    expect(metin).toContain("Alış fiyatın yalnız senin ekranında (kâr hesabı)");
    expect(metin).toContain("Sistem hatasında otomatik fatura hakkı iadesi");

    expect(html).toContain('href="/fiyatlandirma"');
    expect(metin).toContain("Kurucu Esnaf Tarifesini İncele →");

    expect(esnafAylik).toBe("1.990 TL");
    expect(aktifUrun).toBe(10);
    expect(tanismaGun).toBe(14);
    expect(tanismaUcreti).toBe("0 TL");
  });
});

describe("BottomCta", () => {
  it("14 gün kartsız ana çağrıyı, üretici köprüsünü ve tarife bağlantısını sunar; buton asistanı başlatır", () => {
    const baslat = vi.fn();
    const html = renderToStaticMarkup(createElement(BottomCta, { onStartAssistant: baslat }));
    const metin = duzMetin(html);

    expect(metin).toContain("14 Gün Kartsız Vitrin Kur");
    expect(metin).toContain("Üretici & Bayi İşbirliği");
    expect(metin).toContain("Paketleri İncele");
    expect(html).toContain('href="/iletisim"');
    expect(html).toContain('href="/fiyatlandirma"');

    const dugme = dugmeBul(BottomCta({ onStartAssistant: baslat }) as ReactNode);
    expect(dugme).not.toBeNull();
    (dugme?.props?.onClick as () => void)();
    expect(baslat).toHaveBeenCalledTimes(1);
  });

  it("negatif: kaldırılan üretici pilot rotası ve yapay zeka dili hiçbir bölümde geçmez", () => {
    const tumMetinler = [
      ciz(ManufacturerSection).metin,
      ciz(ComparisonSection).metin,
      ciz(TrustBand).metin,
      duzMetin(
        renderToStaticMarkup(createElement(BottomCta, { onStartAssistant: () => {} })),
      ),
    ];

    for (const metin of tumMetinler) {
      expect(metin).not.toContain("/uretici-pilot");
      expect(metin.toLowerCase()).not.toContain("yapay zeka");
      expect(metin.toLowerCase()).not.toContain("gemini");
      expect(metin.toLowerCase()).not.toContain("ürünler ve hizmetler");
    }

    const birlesik = tumMetinler.join("\n").toLowerCase();
    expect(birlesik).not.toContain("/uretici-pilot");
    expect(birlesik).not.toContain("yapay zeka");
    expect(birlesik).not.toContain("gemini");
    expect(birlesik).not.toContain("ürünler ve hizmetler");
  });
});

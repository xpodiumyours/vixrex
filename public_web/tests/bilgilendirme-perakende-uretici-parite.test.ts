import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import HakkimizdaPage from "@/app/(site)/hakkimizda/page";
import YardimPage from "@/app/(site)/yardim/page";
import IslemRehberiPage from "@/app/(site)/islem-rehberi/page";
import { GET as llmsGet } from "@/app/llms.txt/route";
import { GET as llmsFullGet } from "@/app/llms-full.txt/route";

const PERAKENDE_KATEGORILERI = [
  "Giyim",
  "Butik",
  "Gıda",
  "Kozmetik",
  "Dekorasyon",
  "Elektronik",
  "Kırtasiye",
];

const KILITLI_SSS_BASLIKLARI = [
  "Vitrin nasıl yayınlanır?",
  "Ürünleri nasıl eklerim?",
  "Müşteriler vitrinimi nasıl görür?",
  "Rafta Ayırt ve ürün yönetimi nasıl çalışır?",
  "Verilerimi nasıl silebilirim?",
];

function yorumlariTemizle(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, "");
}

describe("Bilgilendirme sayfaları ve llms.txt tek sözlük paritesi", () => {
  it("hakkimizda fiziksel perakende kategorilerini ve üretici marka rafı + 48 saat telif kalkanını render eder, sökülen hizmet örneklerini taşımaz", () => {
    const html = yorumlariTemizle(renderToStaticMarkup(createElement(HakkimizdaPage)));

    expect(html).toContain(
      "Üretici ve Toptancı Markalar İçin Yerel Görünürlük ve Hak Koruması",
    );
    expect(html).toContain("Resmî Marka Rafı");
    expect(html).toContain("1–3 orijinal ürün fotoğrafı");
    expect(html).toContain("sitemap.xml");
    expect(html).toContain("48 saat");
    expect(html).toContain('href="/telif-bildirimi"');
    expect(html).toContain('href="/kesfet/yerel"');
    expect(html).toContain('href="/fiyatlandirma"');
    expect(html).toContain("Dört sütunlu ticari sır koruması");
    expect(html).toContain("Birim alış fiyatı yalnız esnafın kendi ürün yönetimi ekranında");
    expect(html).toContain("müşteri vitrininde yayınlanmaz");

    for (const kategori of PERAKENDE_KATEGORILERI) {
      expect(html).toContain(kategori);
    }

    expect(html).not.toContain("Kuaför, teknik servis");
    expect(html).not.toContain("Kuaför");
    expect(html).not.toContain("teknik servis");
  });

  it("yardim SSS kilitli 5 başlığı bg-lp-surface kartlarında korur; fotoğraf bekleyen taslak, 14 gün + 10 ürün kartvizit ve alış fiyatı ayrımını anlatır", () => {
    const html = yorumlariTemizle(renderToStaticMarkup(createElement(YardimPage)));

    for (const baslik of KILITLI_SSS_BASLIKLARI) {
      expect(html).toContain(baslik);
    }

    expect(html).toContain("Faturada resmî fotoğrafı bulunamayan ürünlere ne olur?");
    expect(html).toContain("Fotoğraf Bekleyen Taslak Ürün");
    expect(html).toContain("telefonundan ürün fotoğrafı yükleyip tek dokunuşla yayına alabilir");
    expect(html).toContain(
      "14 günlük tanışma süresi bitince vitrinim kapanır mı ve alış fiyatım görünür mü?",
    );
    expect(html).toContain("10 ürünlük Temel Dijital Kartvizit olarak yayında kalır");
    expect(html).toContain(
      "Üretici firmalar ve markalar Vixrex'te nasıl yer alır, görsel hakları nasıl korunur?",
    );
    expect(html).toContain("Resmî Marka Rafı");
    expect(html).toContain("en geç 48 saat içinde sonuçlandırılır");
    expect(html).toContain('href="/fiyatlandirma"');
    expect(html).toContain('href="/telif-bildirimi"');
    expect(html).toContain("kâr marjı hesabı için görünür, müşteri vitrininde gizlidir");

    expect(html).toContain("bg-lp-surface");
    expect(html).not.toContain("bg-white");
  });

  it("islem-rehberi hizmet kalıntısı yerine perakende ürün kartı der; 14 gün sonunda vitrinin kapanmadan 10 ürünlük kartvizitte kaldığını yazar", () => {
    const html = yorumlariTemizle(renderToStaticMarkup(createElement(IslemRehberiPage)));

    expect(html).toContain("perakende ürün kartlarını hazırlar");
    expect(html).not.toContain("ürün/hizmet kartlarını");
    expect(html).toContain("Süre sonunda vitrin kapanmaz ve veriler silinmez");
    expect(html).toContain("Temel Dijital Kartvizit katmanında yayında kalır");
  });

  it("llms.txt yedi perakende kategorisini, marka rafı + yerel satış noktası modelini, 2 Saat Rafta Ayırt'ı ve alış fiyatı esnaf ekranı/vitrin ayrımını abartısız yazar", async () => {
    const response = await llmsGet();
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");

    for (const kategori of PERAKENDE_KATEGORILERI) {
      expect(body).toContain(kategori);
    }

    expect(body).toContain("Resmî Marka Rafı");
    expect(body).toContain("İlçe × Marka");
    expect(body).toContain("/kesfet/yerel");
    expect(body).toContain("2 Saat Rafta Ayırt");
    expect(body).toContain("48 saat");
    expect(body).toContain("/telif-bildirimi");
    expect(body).toContain("/fiyatlandirma");
    expect(body).toContain("/islem-rehberi");
    expect(body).toContain("Birim alış fiyatı yalnız işletme sahibinin özel yönetim ekranında");
    expect(body).toContain("veri beslemelerinde asla yayınlanmaz");
    expect(body).not.toContain("unit_price");
    expect(body).not.toContain("alis_fiyati");
  });

  it("yardim sayfası FAQPage JSON-LD'sinde yeni üç SSS sorusunu yayınlar", () => {
    const html = yorumlariTemizle(renderToStaticMarkup(createElement(YardimPage)));
    const script =
      html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? "";

    expect(script).not.toBe("");
    const veri = JSON.parse(script) as { "@graph"?: Array<Record<string, unknown>> };
    const faq = (veri["@graph"] ?? []).find((dugum) => dugum["@type"] === "FAQPage");
    expect(faq).toBeDefined();
    const sorular = (faq?.mainEntity as Array<{ name?: string }>).map((soru) => soru.name);

    for (const beklenen of [
      "Faturada resmî fotoğrafı bulunamayan ürünlere ne olur?",
      "14 günlük tanışma süresi bitince vitrinim kapanır mı ve alış fiyatım görünür mü?",
      "Üretici firmalar ve markalar Vixrex'te nasıl yer alır, görsel hakları nasıl korunur?",
    ]) {
      expect(sorular).toContain(beklenen);
    }
  });

  it("llms-full.txt GET çalışma zamanında yapılandırma yokken 200 ve düz metin döner", async () => {
    const response = await llmsFullGet();
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(body).toContain("# Vixrex");
    expect(body).toContain("## Mağaza Bazlı Ürün Kataloğu");
    expect(body).toContain("## İlçe ve Marka Bazlı Yerel Stok Sayfaları");
    expect(body).not.toContain("unit_price");
    expect(body).not.toContain("alis_fiyati");
  });
});

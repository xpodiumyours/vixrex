import { NextResponse } from "next/server";
import { buildSiteUrl } from "@/lib/siteUrl";
import { yayindakiYazilar } from "@/data/blogYazilari";

export const revalidate = 3600;

function llmsTxtIcerigi(): string {
  const blogSatirlari = yayindakiYazilar().map((yazi) => {
    const baslik = String(yazi.baslik || "").replace(/\s+/g, " ").trim();
    const slug = String(yazi.slug || "").trim();
    if (!baslik || !slug) return "";
    return `- [${baslik}](${buildSiteUrl(`/blog/${slug}`)})`;
  }).filter(Boolean);

  const satirlar = [
    "# Vixrex",
    "",
    `> Vixrex (${buildSiteUrl("/")}), Türkiye'deki fiziksel perakende mağazalarının (Giyim, Butik, Gıda, Kozmetik, Dekorasyon, Elektronik, Kırtasiye) ürün vitrinlerini, güncel stoklarını, açık adreslerini ve WhatsApp iletişimini tek bağlantıda yayınlayan dijital vitrin platformudur.`,
    "",
    "## Platform Modeli",
    "",
    "- Fiziksel perakende mağazası vitrinini kurar; mahalle müşterisi ürünleri mağazada yerinde inceler ve 2 Saat Rafta Ayırt ile mağaza içi alışverişe gelir.",
    `- Üretici faturasındaki ürünler resmî katalog fotoğraflarıyla (1–3 orijinal görsel) bayinin vitrininde yayınlanır; vitrinde Resmî Marka Rafı ve İlçe × Marka yerel satış noktası sayfaları (${buildSiteUrl("/kesfet/yerel")}) oluşur. Bayi listesi veya entegrasyon gerekmez.`,
    `- Açık web sitesinde ürünlerini gösteren üreticilerin marka sahipleri katalog görselleri için ${buildSiteUrl("/telif-bildirimi")} üzerinden başvurabilir; başvurular en geç 48 saat içinde sonuçlandırılır.`,
    "",
    "## Kurallar",
    "",
    "- Bu dosya yalnızca herkese açık, doğrulanmış vitrin ve ürün bilgilerini özetler.",
    "- Toptancı unvanı, VKN, TCKN, IBAN, fatura numarası, ETTN, özel iskonto/vade ve kişisel veriler burada yer almaz.",
    "- Birim alış fiyatı yalnız işletme sahibinin özel yönetim ekranında kâr hesabı için tutulur; herkese açık vitrin ve veri beslemelerinde asla yayınlanmaz.",
    "",
    "## Temel Bağlantılar",
    "",
    `- [Ana Sayfa](${buildSiteUrl("/")})`,
    `- [Keşfet](${buildSiteUrl("/kesfet")}): Yayındaki fiziksel mağaza vitrinleri`,
    `- [Yerel Keşfet](${buildSiteUrl("/kesfet/yerel")}): İlçe × Marka yerel satış noktası ağı`,
    `- [Yardım](${buildSiteUrl("/yardim")}): Kurulum ve kullanım rehberi`,
    `- [Fiyatlandırma](${buildSiteUrl("/fiyatlandirma")}): Kurucu Esnaf Tarifesi ve abonelik paketleri`,
    `- [İşlem Rehberi](${buildSiteUrl("/islem-rehberi")}): Abonelik adımları ve yasal bilgilendirme`,
    `- [Telif ve Görsel Kaldırma Bildirimi](${buildSiteUrl("/telif-bildirimi")}): Katalog görseli başvurusu (en geç 48 saatte sonuç)`,
    `- [Kurumsal Blog](${buildSiteUrl("/blog")}): İşletmeler için pratik rehberler`,
    `- [Genişletilmiş LLM Dizini](${buildSiteUrl("/llms-full.txt")}): Mağaza ve ürün katalog dizini`,
    `- [Ürün Beslemesi (JSON)](${buildSiteUrl("/feeds/products.json")}): Yapay zeka ve katalog sistemleri için canlı ürün beslemesi`,
    `- [Merchant Ürün Beslemesi (XML)](${buildSiteUrl("/feeds/merchant.xml")}): Google Merchant uyumlu canlı ürün beslemesi`,
    `- [Ana Site Haritası](${buildSiteUrl("/sitemap.xml")})`,
    `- [Yerel Site Haritası](${buildSiteUrl("/sitemap-yerel.xml")})`,
    "",
    "## Kurumsal Blog Rehberleri",
    "",
    ...(blogSatirlari.length > 0 ? blogSatirlari : ["- Henüz yayınlanmış rehber bulunmuyor."]),
    "",
  ];

  return satirlar.join("\n");
}

export async function GET() {
  return new NextResponse(llmsTxtIcerigi(), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}

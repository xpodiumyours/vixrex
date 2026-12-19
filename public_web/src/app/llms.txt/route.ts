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
    `> Vixrex (${buildSiteUrl("/")}), Türkiye'deki fiziksel esnaf ve işletmelerin mağaza vitrinlerini, güncel ürün stoklarını, açık adreslerini ve WhatsApp iletişimini tek bağlantıda yayınlayan dijital vitrin platformudur.`,
    "",
    "## Kurallar",
    "",
    "- Bu dosya yalnızca herkese açık, doğrulanmış vitrin ve ürün bilgilerini özetler.",
    "- Alış fiyatı, VKN, TCKN, IBAN, fatura numarası, ETTN, toptancı adı, özel iskonto/vade ve kişisel veriler burada yer almaz.",
    "",
    "## Temel Bağlantılar",
    "",
    `- [Ana Sayfa](${buildSiteUrl("/")})`,
    `- [Keşfet](${buildSiteUrl("/kesfet")}): Yayındaki fiziksel mağaza vitrinleri`,
    `- [Yardım](${buildSiteUrl("/yardim")}): Kurulum ve kullanım rehberi`,
    `- [Kurumsal Blog](${buildSiteUrl("/blog")}): İşletmeler için pratik rehberler`,
    `- [Genişletilmiş LLM Dizini](${buildSiteUrl("/llms-full.txt")}): Mağaza ve ürün katalog dizini`,
    `- [Ürün Beslemesi (JSON)](${buildSiteUrl("/feeds/products.json")}): Yapay zeka ve katalog sistemleri için canlı ürün beslemesi`,
    `- [Merchant Ürün Beslemesi (XML)](${buildSiteUrl("/feeds/merchant.xml")}): Google Merchant uyumlu canlı ürün beslemesi`,
    `- [Ürün Beslemesi (JSON)](${buildSiteUrl("/feeds/products.json")}): Yapay zeka ve katalog sistemleri için ürün beslemesi`,
    `- [Merchant Ürün Beslemesi (XML)](${buildSiteUrl("/feeds/merchant.xml")}): Google Merchant Center ürün beslemesi`,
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

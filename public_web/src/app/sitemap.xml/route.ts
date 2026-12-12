import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { getSiteUrl } from "@/lib/siteUrl";
import {
  BUSINESS_CATEGORIES,
  kategoriUrlParcasi,
} from "@/lib/businessCategories";
import {
  blogSonAnlamliDegisiklikTarihi,
  blogYayindaMi,
  yayindakiYazilar,
} from "@/data/blogYazilari";
import { MAX_PRODUCT_IMAGES } from "@/lib/productImagePolicy";
import { getProductImages } from "@/lib/products";
import { turkceSeoSlug } from "@/lib/otomatikYerelSeo";

export const revalidate = 3600;

const SITEMAP_DISI_SLUGLAR = new Set([
  "moda-sofra-ve-ev-gerecleri-mxipfmvb",
  "aasd-mwj3ln80",
  "sssss-mwpepeiq",
  "dename-mwjm5i7b",
  "drbrme-mwjho6k1",
  "deneri-m-mvlf57cg",
  "mwehba-mx0tkky1",
  "afasf-mx1m9ic2",
  "sanane-mx20loru",
  "sananr-mx26rxyy",
  "sananr-mx26suq0",
  "banane-mx27m1t4",
  "denersm-mx28ehwv",
]);

function isTestOrDenemeStore(store: {
  slug?: string | null;
  name?: string | null;
}): boolean {
  const slug = (store.slug || "").trim().toLowerCase();
  const name = (store.name || "").trim().toLowerCase();

  if (SITEMAP_DISI_SLUGLAR.has(slug)) {
    return true;
  }

  if (slug.startsWith("taslak-")) {
    return true;
  }

  const baseSlug = slug.replace(/-(mw[a-z0-9]+|[a-z0-9]{6,10})$/, "");

  const yasakliKelimeler = ["test", "deneme", "debug", "demo", "dename"];
  const hedefler = [slug, baseSlug, name];
  for (const hedef of hedefler) {
    for (const kelime of yasakliKelimeler) {
      if (hedef.includes(kelime)) {
        return true;
      }
    }
  }

  const junkSluglar = ["asdf", "asdfg", "qwerty", "qwert", "zxcv", "1234", "12345", "aasd", "sssss", "mwehba", "afasf", "sanane", "sananr", "banane", "denersm", "denerşm"];
  for (const hedef of hedefler) {
    if (/^(.)\1{2,}$/.test(hedef)) {
      return true;
    }
    if (junkSluglar.some((j) => hedef === j || hedef.startsWith(`${j}-`))) {
      return true;
    }
  }

  return false;
}

async function _getSitemapData() {
  // is_demo eklendi (#345): demo/örnek vitrinler site haritasından çıkar.
  // Bunlar gerçek işletme değil, kiralanmayı bekleyen şablonlar; arama
  // sonuçlarında gerçek müşteri vitrinleriyle yarışmamalılar.
  // Kapsam kararı: YALNIZ is_demo. Kiralanmış kopyalar (cloned_from_slug
  // dolu ama is_demo false) gerçek müşterilerin vitrinidir, indekslenir.
  const { data: stores } = await supabase
    .from("stores")
    .select("id, slug, name, district_name, updated_at, is_demo")
    .eq("is_published", true)
    .eq("is_demo", false);

  const { data: products } = await supabase
    .from("products")
    .select("store_id, slug, name, brand, image_urls, source_type, updated_at")
    .eq("is_active", true)
    .eq("is_visible", true);

  const { data: articles } = await supabase
    .from("store_articles")
    .select("store_slug, slug, updated_at")
    .eq("status", "published");

  return {
    stores: stores || [],
    products: products || [],
    articles: articles || [],
  };
}

const getSitemapData = () =>
  unstable_cache(_getSitemapData, ["sitemap"], {
    tags: ["sitemap"],
    revalidate: 3600,
  })();

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export async function GET() {
  try {
    const { stores, products, articles } = await getSitemapData();
    const filteredStores = (stores || []).filter((s) => !isTestOrDenemeStore(s));
    const baseUrl = getSiteUrl();
    const articleLastModByStore = new Map<string, string>();
    const productsByStoreId = new Map<
      string,
      Array<{
        slug: string;
        name: string; brand: string | null;
        image_urls: unknown;
        source_type: string | null;
        updated_at: string | null;
      }>
    >();

    for (const product of products) {
      const storeId = String(product.store_id || "").trim();
      const productSlug = String(product.slug || "").trim();
      if (!storeId || !productSlug) continue;

      const storeProducts = productsByStoreId.get(storeId) || [];
      storeProducts.push({
        slug: productSlug,
        name: String(product.name || "").trim(), brand: typeof product.brand === "string" ? product.brand.trim() : null,
        image_urls: product.image_urls,
        source_type:
          typeof product.source_type === "string" ? product.source_type : null,
        updated_at: product.updated_at || null,
      });
      productsByStoreId.set(storeId, storeProducts);
    }

    if (articles) {
      for (const article of articles) {
        const lastMod = article.updated_at
          ? new Date(article.updated_at).toISOString()
          : new Date().toISOString();
        const currentLastMod = articleLastModByStore.get(article.store_slug);
        if (!currentLastMod || lastMod > currentLastMod) {
          articleLastModByStore.set(article.store_slug, lastMod);
        }
      }
    }

    // 2026-08-26 (#344): kök artık Flutter'a yönlenmiyor, gerçek bir sayfa.
    // Platform yüzeyleri de site haritasına girer — daha önce yalnız
    // /v/ içerik URL'leri vardı, platformun kendisi hiç yoktu.
    const simdi = new Date().toISOString();
    const blogLastMod = blogSonAnlamliDegisiklikTarihi();
    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">`;

    const platformUrlleri: Array<{
      yol: string;
      oncelik: string;
      siklik: string;
      lastmod?: string;
    }> = [
      { yol: "/", oncelik: "1.0", siklik: "weekly" },
      { yol: "/kesfet", oncelik: "0.9", siklik: "daily" },
      ...BUSINESS_CATEGORIES.map((kategori) => ({
        yol: `/kesfet/${kategoriUrlParcasi(kategori.id)}`,
        oncelik: "0.7",
        siklik: "weekly",
      })),
      // Yardım sayfası aramadan gelen esnaf için giriş kapısı: "vitrin nasıl
      // kurulur", "QR menü" gibi sorulara cevap veriyor. Yasal metinlerden
      // yüksek öncelikli, Keşfet'ten düşük.
      { yol: "/yardim", oncelik: "0.6", siklik: "monthly" },
      // Kimlik sayfalari: hem ziyaretcinin "bu kim" sorusu hem de
      // affiliate programlarinin publisher dogrulamasi buradan geciyor.
      { yol: "/hakkimizda", oncelik: "0.5", siklik: "monthly" },
      { yol: "/iletisim", oncelik: "0.5", siklik: "monthly" },
      // Blog YAYIN ANAHTARINA bağlı: hiç yayında yazı yokken `/blog` 404
      // veriyor, o yüzden site haritasına da hiçbir şey eklenmez. Var
      // olmayan adres bildirmek arama motoruna yanlış sinyal verir.
      ...(blogYayindaMi()
        ? [
            {
              yol: "/blog",
              oncelik: "0.6",
              siklik: "weekly",
              ...(blogLastMod ? { lastmod: blogLastMod } : {}),
            },
            ...yayindakiYazilar().map((yazi) => ({
              yol: `/blog/${yazi.slug}`,
              oncelik: "0.5",
              siklik: "monthly",
              lastmod: yazi.guncellemeTarihi || yazi.yayinTarihi,
            })),
          ]
        : []),
      { yol: "/privacy", oncelik: "0.3", siklik: "yearly" },
      { yol: "/legal/terms", oncelik: "0.3", siklik: "yearly" },
    ];

    for (const platform of platformUrlleri) {
      const platformLastMod = platform.lastmod
        ? new Date(`${platform.lastmod}T00:00:00Z`).toISOString()
        : simdi;
      xml += `
  <url>
    <loc>${escapeXml(`${baseUrl}${platform.yol}`)}</loc>
    <lastmod>${platformLastMod}</lastmod>
    <changefreq>${platform.siklik}</changefreq>
    <priority>${platform.oncelik}</priority>
  </url>`;
    }
    const yerelMarkaLastMod = new Map<string, string>();
    // Add stores + blog list pages only when they have published articles
    if (filteredStores) {
      for (const store of filteredStores) {
        const lastMod = store.updated_at ? new Date(store.updated_at).toISOString() : new Date().toISOString();
        const blogLastMod = articleLastModByStore.get(store.slug);
        xml += `
  <url>
    <loc>${escapeXml(`${baseUrl}/v/${store.slug}`)}</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`;
        const ilceSlug = store.district_name ? turkceSeoSlug(store.district_name) : "";
        const storeProducts = productsByStoreId.get(store.id) || [];
        for (const product of storeProducts) {
          const productLastMod = product.updated_at
            ? new Date(product.updated_at).toISOString()
            : lastMod;
          if (ilceSlug && product.brand) { const markaSlug = turkceSeoSlug(product.brand); if (markaSlug) { const yerelYol = `/kesfet/yerel/${ilceSlug}/${markaSlug}`; const mevcutLastMod = yerelMarkaLastMod.get(yerelYol); if (!mevcutLastMod || productLastMod > mevcutLastMod) { yerelMarkaLastMod.set(yerelYol, productLastMod); } } }
          const productImages = getProductImages({
            name: product.name,
            imageUrls: Array.isArray(product.image_urls)
              ? product.image_urls.filter(
                  (u): u is string => typeof u === "string",
                )
              : [],
            source: product.source_type || undefined,
          })
                .filter((url) => {
                  if (!url.startsWith("https://")) return false;
                  try {
                    return new URL(url).protocol === "https:";
                  } catch {
                    return false;
                  }
                })
                .slice(0, MAX_PRODUCT_IMAGES);

          const imageTags = productImages
            .map(
              (imgUrl) => `
    <image:image>
      <image:loc>${escapeXml(imgUrl)}</image:loc>
    </image:image>`,
            )
            .join("");

          xml += `
  <url>
    <loc>${escapeXml(`${baseUrl}/v/${store.slug}/urun/${product.slug}`)}</loc>
    <lastmod>${productLastMod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.65</priority>${imageTags}
  </url>`;
        }

        if (blogLastMod) {
          xml += `
  <url>
    <loc>${escapeXml(`${baseUrl}/v/${store.slug}/yazilar`)}</loc>
    <lastmod>${blogLastMod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`;
        }
      }
    }
    for (const [yerelYol, lastMod] of yerelMarkaLastMod.entries()) { xml += `\n  <url>\n    <loc>${escapeXml(`${baseUrl}${yerelYol}`)}</loc>\n    <lastmod>${lastMod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.75</priority>\n  </url>`; }
    // Demo vitrinlerin yazıları da çıkar (#345): makale sorgusu store_slug
    // üzerinden geliyor, yukarıdaki demo süzgecinden habersiz.
    const yayindakiSluglar = new Set(
      filteredStores.map((store) => String(store.slug || "").trim())
    );

    if (articles) {
      for (const article of articles) {
        if (!yayindakiSluglar.has(String(article.store_slug || "").trim())) {
          continue;
        }
        const lastMod = article.updated_at ? new Date(article.updated_at).toISOString() : new Date().toISOString();
        xml += `
  <url>
    <loc>${escapeXml(`${baseUrl}/v/${article.store_slug}/yazilar/${article.slug}`)}</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>`;
      }
    }

    xml += "\n</urlset>";

    return new NextResponse(xml, {
      headers: {
        "Content-Type": "application/xml",
        "Cache-Control":
          "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    console.error("Error generating sitemap:", error);
    return new NextResponse("Error generating sitemap", { status: 500 });
  }
}

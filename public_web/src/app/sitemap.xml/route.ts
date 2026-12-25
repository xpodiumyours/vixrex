import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { getSiteUrl } from "@/lib/siteUrl";
import {
  AKTIF_BUSINESS_CATEGORIES,
  kategoriUrlParcasi,
} from "@/lib/businessCategories";
import {
  blogSonAnlamliDegisiklikTarihi,
  blogYayindaMi,
  yayindakiYazilar,
} from "@/data/blogYazilari";
import { MAX_PRODUCT_IMAGES } from "@/lib/productImagePolicy";
import { getProductImages } from "@/lib/products";
import { sayfaliOku } from "@/lib/sayfaliSupabaseOkuma";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";

export const revalidate = 3600;

const SITEMAP_SAYFA_BOYUTU = 50000;

async function _getSitemapData() {
  const stores = await sayfaliOku(
    (from, to) =>
      supabase
        .from("stores")
        .select("id, slug, name, updated_at, is_demo")
        .eq("is_published", true)
        .eq("is_demo", false)
        .range(from, to),
    { hataEtiketi: "sitemap stores" },
  );

  const products = await sayfaliOku(
    (from, to) =>
      supabase
        .from("products")
        .select("store_id, slug, name, image_urls, source_type, updated_at")
        .eq("is_active", true)
        .eq("is_visible", true)
        .range(from, to),
    { hataEtiketi: "sitemap products" },
  );

  const articles = await sayfaliOku(
    (from, to) =>
      supabase
        .from("store_articles")
        .select("store_slug, slug, updated_at")
        .eq("status", "published")
        .range(from, to),
    { hataEtiketi: "sitemap articles" },
  );

  return { stores, products, articles };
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

function gecerliIsoTarih(
  deger: string | null | undefined,
  yedek: string | null = null,
): string | null {
  if (!deger) return yedek;
  const zaman = new Date(deger).getTime();
  if (!Number.isFinite(zaman)) return yedek;
  return new Date(zaman).toISOString();
}

function dahaYeniIsoTarih(
  mevcut: string | null,
  aday: string | null,
): string | null {
  if (!aday) return mevcut;
  if (!mevcut) return aday;
  return aday > mevcut ? aday : mevcut;
}

function lastmodTag(tarih: string | null): string {
  return tarih ? `\n    <lastmod>${escapeXml(tarih)}</lastmod>` : "";
}

function istenenSiteHaritasiSayfasi(request?: Request): number | null {
  if (!request) return null;
  try {
    const ham = new URL(request.url).searchParams.get("page");
    if (!ham) return null;
    const sayfa = Number(ham);
    return Number.isInteger(sayfa) && sayfa > 0 ? sayfa : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const { stores, products, articles } = await getSitemapData();
    const filteredStores = (stores || []).filter((s) => !isTestOrDenemeStore(s));
    const filteredStoreIds = new Set(filteredStores.map((s) => s.id));
    const filteredStoreSlugs = new Set(
      filteredStores.map((s) => String(s.slug || "").trim()).filter(Boolean),
    );
    const baseUrl = getSiteUrl();
    const articleLastModByStore = new Map<string, string>();
    const productsByStoreId = new Map<
      string,
      Array<{
        slug: string;
        name: string;
        image_urls: unknown;
        source_type: string | null;
        updated_at: string | null;
      }>
    >();

    let enSonKatalogGuncellemesi: string | null = null;
    for (const store of filteredStores) {
      enSonKatalogGuncellemesi = dahaYeniIsoTarih(
        enSonKatalogGuncellemesi,
        gecerliIsoTarih(store.updated_at, null),
      );
    }

    for (const product of products) {
      const storeId = String(product.store_id || "").trim();
      const productSlug = String(product.slug || "").trim();
      if (!storeId || !productSlug) continue;

      const productIso = gecerliIsoTarih(product.updated_at, null);
      if (filteredStoreIds.has(storeId)) {
        enSonKatalogGuncellemesi = dahaYeniIsoTarih(enSonKatalogGuncellemesi, productIso);
      }

      const storeProducts = productsByStoreId.get(storeId) || [];
      storeProducts.push({
        slug: productSlug,
        name: String(product.name || "").trim(),
        image_urls: product.image_urls,
        source_type:
          typeof product.source_type === "string" ? product.source_type : null,
        updated_at: product.updated_at || null,
      });
      productsByStoreId.set(storeId, storeProducts);
    }

    if (articles) {
      for (const article of articles) {
        const lastMod = gecerliIsoTarih(article.updated_at, null);
        if (lastMod && filteredStoreSlugs.has(String(article.store_slug || "").trim())) {
          enSonKatalogGuncellemesi = dahaYeniIsoTarih(enSonKatalogGuncellemesi, lastMod);
        }
        if (lastMod) {
          const currentLastMod = articleLastModByStore.get(article.store_slug);
          if (!currentLastMod || lastMod > currentLastMod) {
            articleLastModByStore.set(article.store_slug, lastMod);
          }
        }
      }
    }

    const blogLastMod = blogSonAnlamliDegisiklikTarihi();
    const blogLastModIso = gecerliIsoTarih(
      blogLastMod ? `${blogLastMod}T00:00:00Z` : null,
      null,
    );
    const dinamikMerkezLastMod = dahaYeniIsoTarih(enSonKatalogGuncellemesi, blogLastModIso);
    const urlBloklari: string[] = [];
    const xmlBasligi = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">`;

    const platformUrlleri: Array<{
      yol: string;
      oncelik: string;
      siklik: string;
      lastmod: string | null;
    }> = [
      { yol: "/", oncelik: "1.0", siklik: "weekly", lastmod: dinamikMerkezLastMod },
      { yol: "/kesfet", oncelik: "0.9", siklik: "daily", lastmod: enSonKatalogGuncellemesi ?? blogLastModIso },
      { yol: "/kesfet/yerel", oncelik: "0.8", siklik: "daily", lastmod: enSonKatalogGuncellemesi ?? blogLastModIso },
      ...AKTIF_BUSINESS_CATEGORIES.map((kategori) => ({
        yol: `/kesfet/${kategoriUrlParcasi(kategori.id)}`,
        oncelik: "0.7",
        siklik: "weekly",
        lastmod: enSonKatalogGuncellemesi ?? blogLastModIso,
      })),
      { yol: "/yardim", oncelik: "0.6", siklik: "monthly", lastmod: blogLastModIso },
      { yol: "/fiyatlandirma", oncelik: "0.7", siklik: "weekly", lastmod: blogLastModIso },
      { yol: "/islem-rehberi", oncelik: "0.5", siklik: "monthly", lastmod: blogLastModIso },
      { yol: "/telif-bildirimi", oncelik: "0.3", siklik: "yearly", lastmod: blogLastModIso },
      { yol: "/hakkimizda", oncelik: "0.5", siklik: "monthly", lastmod: blogLastModIso },
      { yol: "/iletisim", oncelik: "0.5", siklik: "monthly", lastmod: blogLastModIso },
      ...(blogYayindaMi()
        ? [
            {
              yol: "/blog",
              oncelik: "0.6",
              siklik: "weekly",
              lastmod: blogLastModIso,
            },
            ...yayindakiYazilar().map((yazi) => {
              const hamTarih = yazi.guncellemeTarihi || yazi.yayinTarihi;
              return {
                yol: `/blog/${yazi.slug}`,
                oncelik: "0.5",
                siklik: "monthly",
                lastmod: gecerliIsoTarih(hamTarih ? `${hamTarih}T00:00:00Z` : null, null),
              };
            }),
          ]
        : []),
      { yol: "/privacy", oncelik: "0.3", siklik: "yearly", lastmod: "2026-01-01T00:00:00.000Z" },
      { yol: "/legal/terms", oncelik: "0.3", siklik: "yearly", lastmod: "2026-01-01T00:00:00.000Z" },
    ];

    for (const platform of platformUrlleri) {
      urlBloklari.push(`
  <url>
    <loc>${escapeXml(`${baseUrl}${platform.yol}`)}</loc>${lastmodTag(platform.lastmod)}
    <changefreq>${platform.siklik}</changefreq>
    <priority>${platform.oncelik}</priority>
  </url>`);
    }
    if (filteredStores) {
      for (const store of filteredStores) {
        const lastMod = gecerliIsoTarih(store.updated_at, null);
        const blogStoreLastMod = articleLastModByStore.get(store.slug) ?? lastMod;
        urlBloklari.push(`
  <url>
    <loc>${escapeXml(`${baseUrl}/v/${store.slug}`)}</loc>${lastmodTag(lastMod)}
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
        const storeProducts = productsByStoreId.get(store.id) || [];
        for (const product of storeProducts) {
          const productLastMod = gecerliIsoTarih(product.updated_at, lastMod);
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

          if (productImages.length === 0) {
            continue;
          }

          const imageTags = productImages
            .map(
              (imgUrl) => `
    <image:image>
      <image:loc>${escapeXml(imgUrl)}</image:loc>
    </image:image>`,
            )
            .join("");

          urlBloklari.push(`
  <url>
    <loc>${escapeXml(`${baseUrl}/v/${store.slug}/urun/${product.slug}`)}</loc>${lastmodTag(productLastMod)}
    <changefreq>weekly</changefreq>
    <priority>0.65</priority>${imageTags}
  </url>`);
        }

        if (articleLastModByStore.has(store.slug)) {
          urlBloklari.push(`
  <url>
    <loc>${escapeXml(`${baseUrl}/v/${store.slug}/yazilar`)}</loc>${lastmodTag(blogStoreLastMod)}
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
        }
      }
    }
    const yayindakiSluglar = new Set(
      filteredStores.map((store) => String(store.slug || "").trim())
    );

    if (articles) {
      for (const article of articles) {
        if (!yayindakiSluglar.has(String(article.store_slug || "").trim())) {
          continue;
        }
        const lastMod = gecerliIsoTarih(article.updated_at, null);
        urlBloklari.push(`
  <url>
    <loc>${escapeXml(`${baseUrl}/v/${article.store_slug}/yazilar/${article.slug}`)}</loc>${lastmodTag(lastMod)}
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>`);
      }
    }

    const istenenSayfa = istenenSiteHaritasiSayfasi(request);
    const seciliBloklar = istenenSayfa
      ? urlBloklari.slice(
          (istenenSayfa - 1) * SITEMAP_SAYFA_BOYUTU,
          istenenSayfa * SITEMAP_SAYFA_BOYUTU,
        )
      : urlBloklari;
    const xml = `${xmlBasligi}${seciliBloklar.join("")}\n</urlset>`;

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

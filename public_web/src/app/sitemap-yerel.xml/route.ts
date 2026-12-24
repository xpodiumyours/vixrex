import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { buildSiteUrl } from "@/lib/siteUrl";
import { sayfaliOku } from "@/lib/sayfaliSupabaseOkuma";
import { getProductImages } from "@/lib/products";
import { MAX_PRODUCT_IMAGES } from "@/lib/productImagePolicy";

export const revalidate = 3600;

const SITEMAP_NS = "http:" + "//www.sitemaps.org/schemas/sitemap/0.9";
const IMAGE_NS = "http://www.google.com/schemas/sitemap-image/1.1";

type StoreRow = {
  id: string;
  slug: string | null;
  name: string | null;
  district_name: string | null;
  is_demo: boolean | null;
  updated_at: string | null;
};

type ProductRow = {
  id: string;
  store_id: string;
  slug: string;
  name: string;
  brand: string | null;
  source_type: string | null;
  fatura_kanit: unknown;
  image_urls?: unknown;
  updated_at: string | null;
};

function guvenliUrunGorselleri(urun: ProductRow): string[] {
  const adaylar = getProductImages({
    name: String(urun.name || ""),
    imageUrls: Array.isArray(urun.image_urls)
      ? urun.image_urls.filter((url): url is string => typeof url === "string")
      : [],
    source: urun.source_type || undefined,
  });
  return adaylar
    .filter((url) => {
      if (!url.startsWith("https://")) return false;
      try {
        return new URL(url).protocol === "https:";
      } catch {
        return false;
      }
    })
    .slice(0, MAX_PRODUCT_IMAGES);
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function gecerliIsoTarih(aday: string | null | undefined): string | undefined {
  if (!aday) return undefined;
  const parsed = new Date(aday);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

function dahaYeniTarih(mevcut: string | undefined, aday: string | null | undefined): string | undefined {
  const yeni = gecerliIsoTarih(aday);
  if (!yeni) return mevcut;
  if (!mevcut) return yeni;
  return yeni > mevcut ? yeni : mevcut;
}

async function _getSitemapYerelData(): Promise<{
  gecerliVitrinler: StoreRow[];
  productRows: ProductRow[];
}> {
  const storeRows = await sayfaliOku<StoreRow>(
    (from, to) =>
      supabase
        .from("stores")
        .select("id, slug, name, district_name, is_demo, updated_at")
        .eq("is_published", true)
        .eq("is_demo", false)
        .range(from, to),
    { hataEtiketi: "sitemap-yerel stores" },
  );

  const gecerliVitrinler = storeRows.filter(
    (s) =>
      s.is_demo !== true &&
      !isTestOrDenemeStore(s) &&
      Boolean(String(s.district_name || "").trim()),
  );

  if (gecerliVitrinler.length === 0) {
    return { gecerliVitrinler: [], productRows: [] };
  }

  const storeIds = gecerliVitrinler.map((s) => s.id);
  const productRows = await sayfaliOku<ProductRow>(
    (from, to) =>
      supabase
        .from("products")
        .select("id, store_id, slug, name, brand, source_type, fatura_kanit, image_urls, updated_at")
        .in("store_id", storeIds)
        .eq("is_active", true)
        .eq("is_visible", true)
        .range(from, to),
    { hataEtiketi: "sitemap-yerel products" },
  );

  return { gecerliVitrinler, productRows };
}

const getSitemapYerelData = () =>
  unstable_cache(_getSitemapYerelData, ["sitemap-yerel"], {
    tags: ["sitemap", "sitemap-yerel"],
    revalidate: 3600,
  })();

export async function GET() {
  try {
    const entries = new Map<string, string | undefined>();
    const ilceEntries = new Map<string, string | undefined>();
    const entryImages = new Map<string, string[]>();
    const markaStats = new Map<string, { stores: Set<string>; products: number; lastmod: string | undefined }>();

    const { gecerliVitrinler, productRows } = await getSitemapYerelData();

    const urunlerByStore = new Map<string, ProductRow[]>();
    for (const urun of productRows) {
      const liste = urunlerByStore.get(urun.store_id) || [];
      liste.push(urun);
      urunlerByStore.set(urun.store_id, liste);
    }

    for (const vitrin of gecerliVitrinler) {
      const ilceSlug = turkceSeoSlug(vitrin.district_name ?? "");
      if (!ilceSlug) continue;

      const storeProducts = urunlerByStore.get(vitrin.id) || [];
      if (storeProducts.length === 0) continue;

      const izinliMarkaSluglari = new Set(
        vitrinMarkaRafiniCikar(storeProducts).map((m) => m.markaSlug),
      );
      if (izinliMarkaSluglari.size === 0) continue;

      const ilceLoc = buildSiteUrl("/kesfet/yerel/" + encodeURIComponent(ilceSlug));
      let ilceLastmod = gecerliIsoTarih(vitrin.updated_at);

      for (const urun of storeProducts) {
        const markaSlug = turkceSeoSlug(urun.brand ?? "");
        if (!markaSlug || !izinliMarkaSluglari.has(markaSlug)) continue;
        const loc = buildSiteUrl(
          "/kesfet/yerel/" + encodeURIComponent(ilceSlug) + "/" + encodeURIComponent(markaSlug),
        );
        const guncelLastmod = dahaYeniTarih(
          dahaYeniTarih(entries.get(loc), vitrin.updated_at),
          urun.updated_at,
        );
        entries.set(loc, guncelLastmod);
        ilceLastmod = dahaYeniTarih(ilceLastmod, urun.updated_at);

        const gorseller = guvenliUrunGorselleri(urun);
        if (gorseller.length > 0) {
          const mevcutGorseller = entryImages.get(loc) || [];
          for (const gorsel of gorseller) {
            if (!mevcutGorseller.includes(gorsel)) mevcutGorseller.push(gorsel);
          }
          entryImages.set(loc, mevcutGorseller);
        }

        const mStat = markaStats.get(markaSlug) ?? { stores: new Set<string>(), products: 0, lastmod: undefined };
        mStat.stores.add(vitrin.id);
        mStat.products += 1;
        mStat.lastmod = dahaYeniTarih(mStat.lastmod, guncelLastmod);
        markaStats.set(markaSlug, mStat);
      }

      ilceEntries.set(ilceLoc, dahaYeniTarih(ilceEntries.get(ilceLoc), ilceLastmod));
    }

    for (const [markaSlug, stat] of markaStats.entries()) {
      if (stat.stores.size >= 2 || stat.products >= 2) {
        entries.set(buildSiteUrl("/kesfet/yerel/marka/" + encodeURIComponent(markaSlug)), stat.lastmod);
      }
    }

    if (ilceEntries.size > 0) {
      let rehberLastmod: string | undefined;
      for (const [loc, lastmod] of ilceEntries.entries()) {
        entries.set(loc, lastmod);
        rehberLastmod = dahaYeniTarih(rehberLastmod, lastmod);
      }
      entries.set(buildSiteUrl("/kesfet/yerel"), rehberLastmod);
    }

    const urlBlocks: string[] = [];
    for (const [loc, lastmod] of entries.entries()) {
      const lastmodTag = lastmod ? "\n    <lastmod>" + escapeXml(lastmod) + "</lastmod>" : "";
      const gorselTaglari = (entryImages.get(loc) || [])
        .map(
          (gorsel) =>
            "\n    <image:image>\n      <image:loc>" +
            escapeXml(gorsel) +
            "</image:loc>\n    </image:image>",
        )
        .join("");
      urlBlocks.push("  <url>\n    <loc>" + escapeXml(loc) + "</loc>" + lastmodTag + gorselTaglari + "\n  </url>");
    }

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="' + SITEMAP_NS + '" xmlns:image="' + IMAGE_NS + '">',
      ...urlBlocks,
      "</urlset>",
    ].join("\n");

    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (err) {
    console.error("[sitemap-yerel] olusturma hatasi:", err instanceof Error ? err.message : String(err));
    return new NextResponse("Sitemap generation error", { status: 500 });
  }
}

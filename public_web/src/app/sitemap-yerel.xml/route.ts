import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { turkceSeoSlug } from "@/lib/otomatikYerelSeo";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { buildSiteUrl } from "@/lib/siteUrl";

export const revalidate = 3600;

const SITEMAP_NS = "http:" + "//www.sitemaps.org/schemas/sitemap/0.9";

type StoreRow = {
id: string;
slug: string | null;
name: string | null;
district_name: string | null;
is_demo: boolean | null;
updated_at: string | null;
};

type ProductRow = {
store_id: string;
brand: string | null;
updated_at: string | null;
};

function escapeXml(value: string): string {
return value
.replaceAll("&", "&amp;")
.replaceAll("<", "&lt;")
.replaceAll(">", "&gt;")
.replaceAll('"', "&quot;")
.replaceAll("'", "&apos;");
}

function dahaYeniTarih(mevcut: string | undefined, aday: string | null | undefined): string | undefined {
if (!aday) return mevcut;
const adayZaman = new Date(aday).getTime();
if (Number.isNaN(adayZaman)) return mevcut;
if (!mevcut) return new Date(adayZaman).toISOString();
const mevcutZaman = new Date(mevcut).getTime();
return adayZaman > mevcutZaman ? new Date(adayZaman).toISOString() : mevcut;
}

export async function GET() {
const entries = new Map<string, string | undefined>();
entries.set(buildSiteUrl("/uretici-pilot"), undefined);

const { data: storeRows } = await supabase
.from("stores")
.select("id, slug, name, district_name, is_demo, updated_at")
.eq("is_published", true)
.eq("is_demo", false);

const gecerliVitrinler = ((storeRows || []) as StoreRow[]).filter(
(s) => !isTestOrDenemeStore(s) && Boolean(s.district_name && turkceSeoSlug(s.district_name))
);

if (gecerliVitrinler.length > 0) {
const vitrinHaritasi = new Map<string, { ilceSlug: string; updatedAt: string | null }>();
for (const vitrin of gecerliVitrinler) {
const ilceSlug = turkceSeoSlug(vitrin.district_name || "");
if (!ilceSlug) continue;
vitrinHaritasi.set(vitrin.id, { ilceSlug, updatedAt: vitrin.updated_at });
}

const storeIds = Array.from(vitrinHaritasi.keys());
if (storeIds.length > 0) {
const { data: productRows } = await supabase
.from("products")
.select("store_id, brand, updated_at")
.in("store_id", storeIds)
.eq("is_active", true)
.eq("is_visible", true);

for (const urun of (productRows || []) as ProductRow[]) {
const vitrinBilgisi = vitrinHaritasi.get(urun.store_id);
if (!vitrinBilgisi || !urun.brand) continue;
const markaSlug = turkceSeoSlug(urun.brand);
if (!markaSlug) continue;
const loc = buildSiteUrl("/kesfet/yerel/" + encodeURIComponent(vitrinBilgisi.ilceSlug) + "/" + encodeURIComponent(markaSlug));
const guncelLastmod = dahaYeniTarih(
dahaYeniTarih(entries.get(loc), vitrinBilgisi.updatedAt),
urun.updated_at
);
entries.set(loc, guncelLastmod);
}
}
}

const urlBlocks: string[] = [];
for (const [loc, lastmod] of entries.entries()) {
const lastmodTag = lastmod ? "\n    <lastmod>" + escapeXml(lastmod) + "</lastmod>" : "";
urlBlocks.push("  <url>\n    <loc>" + escapeXml(loc) + "</loc>" + lastmodTag + "\n  </url>");
}

const xml = [
'<?xml version="1.0" encoding="UTF-8"?>',
'<urlset xmlns="' + SITEMAP_NS + '">',
...urlBlocks,
"</urlset>",
].join("\n");

return new NextResponse(xml, {
status: 200,
headers: {
"Content-Type": "application/xml; charset=utf-8",
"Cache-Control": "public, max-age=3600, s-maxage=3600",
},
});
}

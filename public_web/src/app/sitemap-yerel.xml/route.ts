import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isTestOrDenemeStore } from '@/lib/testStoreFilter';

export const revalidate = 3600;

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://' + 'vixrex.com';
const SITEMAP_NS = 'http:' + '//www.sitemaps.org/schemas/sitemap/0.9';

function slugify(value: string): string {
return value
.toLowerCase()
.replace(/ğ/g, 'g')
.replace(/ü/g, 'u')
.replace(/ş/g, 's')
.replace(/ı/g, 'i')
.replace(/ö/g, 'o')
.replace(/ç/g, 'c')
.replace(/[^a-z0-9]+/g, '-')
.replace(/^-+|-+$/g, '');
}

function escapeXml(value: string): string {
return value
.replace(/&/g, '&amp;')
.replace(/</g, '&lt;')
.replace(/>/g, '&gt;')
.replace(/"/g, '&quot;')
.replace(/'/g, '&apos;');
}

export async function GET() {
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const entries: Array<{ loc: string; lastmod?: string }> = [{ loc: BASE_URL + '/uretici-pilot' }];

if (supabaseUrl && supabaseKey) {
const supabase = createClient(supabaseUrl, supabaseKey);
const { data } = await supabase
.from('stores')
.select('id, slug, name, district, brand_slug, district_slug, is_demo, is_published, updated_at, created_at')
.eq('is_demo', false)
.eq('is_published', true);

if (data) {
const seen = new Set<string>();
for (const store of data) {
if (isTestOrDenemeStore(store)) continue;
const ilceSlug = store.district_slug || (store.district ? slugify(store.district) : '');
const markaSlug = store.brand_slug || store.slug || '';
if (!ilceSlug || !markaSlug) continue;
const loc = BASE_URL + '/kesfet/yerel/' + encodeURIComponent(ilceSlug) + '/' + encodeURIComponent(markaSlug);
if (seen.has(loc)) continue;
seen.add(loc);
const lastmodRaw = store.updated_at || store.created_at;
const lastmod = lastmodRaw ? new Date(lastmodRaw).toISOString() : undefined;
entries.push({ loc, lastmod });
}
}
}

const urlBlocks = entries.map((entry) => {
const lastmodTag = entry.lastmod ? '\n    <lastmod>' + escapeXml(entry.lastmod) + '</lastmod>' : '';
return '  <url>\n    <loc>' + escapeXml(entry.loc) + '</loc>' + lastmodTag + '\n  </url>';
});

const xml = [
'<?xml version="1.0" encoding="UTF-8"?>',
'<urlset xmlns="' + SITEMAP_NS + '">',
...urlBlocks,
'</urlset>',
].join('\n');

return new NextResponse(xml, {
status: 200,
headers: {
'Content-Type': 'application/xml; charset=utf-8',
'Cache-Control': 'public, max-age=3600, s-maxage=3600',
},
});
}

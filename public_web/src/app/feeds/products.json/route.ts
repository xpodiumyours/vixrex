import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  feedSayfaParametresi,
  getPublicProductFeedItems,
  renderAiProductCatalogJson,
  sayfaliFeedDilimi,
} from "@/lib/publicProductFeed";

export const dynamic = "force-dynamic";

function feedYetkiliMi(request: Request): boolean {
  const beklenen = (process.env.VIXREX_FEED_TOKEN || "").trim();
  if (!beklenen) return false;
  const header = request.headers.get("authorization") || "";
  const gelen = header.startsWith("Bearer ")
    ? header.slice(7).trim()
    : (new URL(request.url).searchParams.get("token") || "").trim();
  const a = Buffer.from(beklenen);
  const b = Buffer.from(gelen);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!feedYetkiliMi(request)) {
    return NextResponse.json(
      { error: "forbidden" },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  try {
    const items = await getPublicProductFeedItems();
    const sayfa = sayfaliFeedDilimi(items, feedSayfaParametresi(request));
    const body = renderAiProductCatalogJson(sayfa.items, sayfa);
    return NextResponse.json(body, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "feed_unavailable" }, { status: 500 });
  }
}

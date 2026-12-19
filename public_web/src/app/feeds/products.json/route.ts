import { NextResponse } from "next/server";
import {
  feedSayfaParametresi,
  getPublicProductFeedItems,
  renderAiProductCatalogJson,
  sayfaliFeedDilimi,
} from "@/lib/publicProductFeed";

export const revalidate = 3600;

export async function GET(request: Request) {
  try {
    const items = await getPublicProductFeedItems();
    const sayfa = sayfaliFeedDilimi(items, feedSayfaParametresi(request));
    const body = renderAiProductCatalogJson(sayfa.items, sayfa);
    return NextResponse.json(body, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch {
    return NextResponse.json({ error: "feed_unavailable" }, { status: 500 });
  }
}

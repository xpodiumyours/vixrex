import { NextResponse } from "next/server";
import { getPublicProductFeedItems, renderAiProductCatalogJson } from "@/lib/publicProductFeed";

export const revalidate = 3600;

export async function GET() {
  try {
    const items = await getPublicProductFeedItems();
    const body = renderAiProductCatalogJson(items);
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
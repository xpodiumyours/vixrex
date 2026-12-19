import { NextResponse } from "next/server";
import {
  feedSayfaParametresi,
  getPublicProductFeedItems,
  renderMerchantRssXml,
  sayfaliFeedDilimi,
} from "@/lib/publicProductFeed";

export const revalidate = 3600;

export async function GET(request: Request) {
  try {
    const items = await getPublicProductFeedItems();
    const sayfa = sayfaliFeedDilimi(items, feedSayfaParametresi(request));
    const xml = renderMerchantRssXml(sayfa.items);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch {
    return new NextResponse("Error generating merchant feed", { status: 500 });
  }
}

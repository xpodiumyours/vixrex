import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  feedSayfaParametresi,
  getPublicProductFeedItems,
  renderMerchantRssXml,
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
    return new NextResponse("Forbidden", {
      status: 403,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  try {
    const items = await getPublicProductFeedItems();
    const sayfa = sayfaliFeedDilimi(items, feedSayfaParametresi(request));
    const xml = renderMerchantRssXml(sayfa.items);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new NextResponse("Error generating merchant feed", { status: 500 });
  }
}

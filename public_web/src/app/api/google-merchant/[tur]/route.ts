import { createHash, timingSafeEqual } from "node:crypto";
import { unstable_cache } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  buildGoogleMerchantItems,
  renderGoogleMerchantXml,
  type GoogleMerchantFeedType,
  type MerchantProductRow,
  type MerchantStoreRow,
} from "@/lib/googleMerchantFeed";
import { getSiteUrl } from "@/lib/siteUrl";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

const VALID_FEED_TYPES = new Set<GoogleMerchantFeedType>([
  "ana-urunler",
  "yerel-envanter",
]);

function constantTimeTokenMatch(provided: string, expected: string): boolean {
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

function extractFeedToken(request: NextRequest): string {
  const authHeader = request.headers.get("authorization") ?? "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  return (request.nextUrl.searchParams.get("token") ?? "").trim();
}

async function fetchMerchantFeedRows(): Promise<{
  stores: MerchantStoreRow[];
  products: MerchantProductRow[];
}> {
  const admin = getSupabaseAdmin();

  const { data: stores, error: storesError } = await admin
    .from("stores")
    .select(
      "id,slug,name,is_published,is_demo,business_verified_at,google_store_code",
    )
    .eq("is_published", true)
    .eq("is_demo", false)
    .not("google_store_code", "is", null);

  if (storesError) throw storesError;

  const eligibleStores = (stores ?? []) as MerchantStoreRow[];
  if (eligibleStores.length === 0) {
    return { stores: [], products: [] };
  }

  const storeIds = eligibleStores.map((store) => store.id);
  const { data: products, error: productsError } = await admin
    .from("products")
    .select(
      "id,store_id,slug,name,description,price_amount,price_text,old_price_amount,currency,stock_quantity,stock_status,brand,barcode,image_urls,metadata,variants,source_type,fatura_kanit,is_active,is_visible",
    )
    .in("store_id", storeIds)
    .eq("is_active", true)
    .eq("is_visible", true);

  if (productsError) throw productsError;

  return {
    stores: eligibleStores,
    products: (products ?? []) as MerchantProductRow[],
  };
}

const getCachedMerchantXml = (feedType: GoogleMerchantFeedType) =>
  unstable_cache(
    async () => {
      const { stores, products } = await fetchMerchantFeedRows();
      const baseUrl = getSiteUrl();
      const items = buildGoogleMerchantItems({ stores, products, baseUrl });
      return renderGoogleMerchantXml(items, feedType, baseUrl);
    },
    ["google-merchant-feed", feedType],
    {
      tags: ["google-merchant-feed"],
      revalidate: 3600,
    },
  )();

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tur: string }> },
) {
  const expectedToken = (process.env.GOOGLE_MERCHANT_FEED_TOKEN ?? "").trim();
  if (!expectedToken) {
    return NextResponse.json(
      { error: "Besleme servisi yapılandırılmamış" },
      { status: 503 },
    );
  }

  const providedToken = extractFeedToken(request);
  if (!providedToken || !constantTimeTokenMatch(providedToken, expectedToken)) {
    return NextResponse.json({ error: "Yetkisiz erişim" }, { status: 401 });
  }

  const { tur } = await context.params;
  if (!VALID_FEED_TYPES.has(tur as GoogleMerchantFeedType)) {
    return NextResponse.json({ error: "Besleme türü bulunamadı" }, { status: 404 });
  }

  try {
    const xml = await getCachedMerchantXml(tur as GoogleMerchantFeedType);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "private, max-age=3600",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (error) {
    console.error("[google-merchant] besleme hatası:", error);
    return NextResponse.json(
      { error: "Besleme oluşturulamadı" },
      { status: 500 },
    );
  }
}

import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  fetchGbpPerformanceMetrics,
  normalizeGbpLocationResourceName,
} from "@/lib/googleBusinessProfileSync";

type BootstrapSonucu = { has_store?: boolean; slug?: string };

export async function GET(request: NextRequest) {
  const bearerToken = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  if (!bearerToken) return new NextResponse(null, { status: 401 });

  const providerToken = (request.headers.get("x-google-provider-token") ?? "").trim();
  if (!providerToken) return new NextResponse(null, { status: 204 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "";
  if (!supabaseUrl || !supabaseAnonKey) return new NextResponse(null, { status: 500 });

  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${bearerToken}` } },
  });

  const {
    data: { user },
    error: authError,
  } = await supabaseUser.auth.getUser(bearerToken);
  if (authError || !user || user.is_anonymous) return new NextResponse(null, { status: 401 });

  const { data: durum, error: durumHatasi } = await supabaseUser.rpc("bootstrap_owner_state");
  if (durumHatasi) return new NextResponse(null, { status: 500 });

  const slug = ((durum ?? {}) as BootstrapSonucu).slug?.trim() ?? "";
  if (!slug) return new NextResponse(null, { status: 404 });

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return new NextResponse(null, { status: 500 });
  }

  const { data: storeRow, error: storeErr } = await admin
    .from("stores")
    .select("id, user_id, google_business_location_name")
    .eq("slug", slug)
    .maybeSingle<{
      id: string;
      user_id: string | null;
      google_business_location_name?: string | null;
    }>();

  if (storeErr) return new NextResponse(null, { status: 500 });
  if (!storeRow || storeRow.user_id !== user.id) return new NextResponse(null, { status: 403 });

  const locationName = storeRow.google_business_location_name
    ? normalizeGbpLocationResourceName(storeRow.google_business_location_name)
    : null;
  if (!locationName) return new NextResponse(null, { status: 204 });

  const gun = Math.min(90, Math.max(1, Number(request.nextUrl.searchParams.get("gun") ?? 7) || 7));
  const perf = await fetchGbpPerformanceMetrics({
    providerToken,
    locationName,
    days: gun,
  });

  if (!perf.ok) {
    if (perf.status === 401 || perf.status === 403) {
      return new NextResponse(null, { status: 204 });
    }
    return new NextResponse(null, { status: 502 });
  }

  return NextResponse.json(perf.metrics, {
    headers: { "cache-control": "private, no-store" },
  });
}

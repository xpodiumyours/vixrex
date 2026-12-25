import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  fetchGbpPerformanceMetrics,
  formatCanonicalGbpStoreCode,
  normalizeGbpLocationResourceName,
} from "@/lib/googleBusinessProfileSync";
import {
  fetchMerchantProductPerformanceReport,
  merchantReportsYapilandirmasiDurumu,
} from "@/lib/merchantReportsPriz";
import {
  querySearchConsoleAnalytics,
  searchConsoleYapilandirmasiVarMi,
} from "@/lib/searchConsolePriz";

type BootstrapSonucu = { has_store?: boolean; slug?: string };

interface OlcumOzet {
  tiklama: number;
  gosterim: number;
  durum: "hazir";
}

function tarihAraligiOlustur(gun: number): { startDate: string; endDate: string } {
  const bitis = new Date();
  const baslangic = new Date(bitis.getTime() - Math.max(0, gun - 1) * 86_400_000);
  return {
    startDate: baslangic.toISOString().slice(0, 10),
    endDate: bitis.toISOString().slice(0, 10),
  };
}

function sayiTopla(deger: unknown): number {
  const sayi = Number(deger ?? 0);
  return Number.isFinite(sayi) && sayi > 0 ? Math.trunc(sayi) : 0;
}

function merchantRaporunuOzetle(
  results: unknown[] | undefined,
  storeCodePrefix: string,
): OlcumOzet | null {
  if (!Array.isArray(results) || !storeCodePrefix) return null;
  let tiklama = 0;
  let gosterim = 0;
  let eslesen = 0;
  for (const ham of results) {
    if (!ham || typeof ham !== "object") continue;
    const kayit = ham as {
      offerId?: unknown;
      offer_id?: unknown;
      segments?: { offerId?: unknown; offer_id?: unknown };
      metrics?: { clicks?: unknown; impressions?: unknown };
    };
    const offerId = String(
      kayit.segments?.offerId ??
        kayit.segments?.offer_id ??
        kayit.offerId ??
        kayit.offer_id ??
        "",
    )
      .trim()
      .toLowerCase();
    if (!offerId || !offerId.startsWith(storeCodePrefix)) continue;
    eslesen += 1;
    tiklama += sayiTopla(kayit.metrics?.clicks);
    gosterim += sayiTopla(kayit.metrics?.impressions);
  }
  return eslesen > 0 ? { tiklama, gosterim, durum: "hazir" } : { tiklama: 0, gosterim: 0, durum: "hazir" };
}

function searchConsoleRaporunuOzetle(
  veri: Record<string, unknown> | undefined,
  slug: string,
): OlcumOzet | null {
  const satirlar = Array.isArray(veri?.rows) ? veri.rows : null;
  if (!satirlar) return null;
  const yol = `/v/${slug}`;
  let tiklama = 0;
  let gosterim = 0;
  for (const ham of satirlar) {
    if (!ham || typeof ham !== "object") continue;
    const satir = ham as {
      keys?: unknown[];
      clicks?: unknown;
      impressions?: unknown;
    };
    const sayfa = String(Array.isArray(satir.keys) ? satir.keys[0] ?? "" : "").trim();
    if (!sayfa) continue;
    if (!sayfa.includes(`${yol}/`) && !sayfa.endsWith(yol)) continue;
    tiklama += sayiTopla(satir.clicks);
    gosterim += sayiTopla(satir.impressions);
  }
  return { tiklama, gosterim, durum: "hazir" };
}

export async function GET(request: NextRequest) {
  const bearerToken = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  if (!bearerToken) return new NextResponse(null, { status: 401 });

  const providerToken = (request.headers.get("x-google-provider-token") ?? "").trim();
  const merchantHazir = merchantReportsYapilandirmasiDurumu(process.env) === "hazir";
  const searchConsoleHazir =
    searchConsoleYapilandirmasiVarMi(process.env) &&
    Boolean((process.env.GOOGLE_SEARCH_CONSOLE_SITE_URL ?? "").trim());

  if (!providerToken && !merchantHazir && !searchConsoleHazir) {
    return new NextResponse(null, { status: 204 });
  }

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
    .select("id, user_id, google_business_location_name, google_store_code")
    .eq("slug", slug)
    .maybeSingle<{
      id: string;
      user_id: string | null;
      google_business_location_name?: string | null;
      google_store_code?: string | null;
    }>();

  if (storeErr) return new NextResponse(null, { status: 500 });
  if (!storeRow || storeRow.user_id !== user.id) return new NextResponse(null, { status: 403 });

  const gun = Math.min(90, Math.max(1, Number(request.nextUrl.searchParams.get("gun") ?? 7) || 7));
  const locationName = storeRow.google_business_location_name
    ? normalizeGbpLocationResourceName(storeRow.google_business_location_name)
    : null;
  const { startDate, endDate } = tarihAraligiOlustur(gun);
  const storeCodePrefix = `${formatCanonicalGbpStoreCode(storeRow.id, storeRow.google_store_code).toLowerCase()}-`;

  const [perf, merchantSonuc, searchConsoleSonuc] = await Promise.all([
    providerToken && locationName
      ? fetchGbpPerformanceMetrics({
          providerToken,
          locationName,
          days: gun,
        })
      : Promise.resolve(null),
    merchantHazir
      ? fetchMerchantProductPerformanceReport({
          startDate,
          endDate,
          env: process.env,
        })
      : Promise.resolve(null),
    searchConsoleHazir
      ? querySearchConsoleAnalytics({
          startDate,
          endDate,
          dimensions: ["page"],
          rowLimit: 250,
          env: process.env,
        })
      : Promise.resolve(null),
  ]);

  const merchantRaporu =
    merchantSonuc && merchantSonuc.ok
      ? merchantRaporunuOzetle(merchantSonuc.results, storeCodePrefix)
      : null;
  const aramaKonsolu =
    searchConsoleSonuc && searchConsoleSonuc.ok
      ? searchConsoleRaporunuOzetle(searchConsoleSonuc.veri, slug)
      : null;

  if (perf && perf.ok) {
    return NextResponse.json(
      {
        ...perf.metrics,
        ...(merchantRaporu ? { merchantRaporu } : {}),
        ...(aramaKonsolu ? { aramaKonsolu } : {}),
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  }

  if (merchantRaporu || aramaKonsolu) {
    return NextResponse.json(
      {
        kaynak: "Google Görünürlük",
        gun,
        ...(merchantRaporu ? { merchantRaporu } : {}),
        ...(aramaKonsolu ? { aramaKonsolu } : {}),
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  }

  if (perf && !perf.ok && perf.status !== 401 && perf.status !== 403) {
    return new NextResponse(null, { status: 502 });
  }

  return new NextResponse(null, { status: 204 });
}

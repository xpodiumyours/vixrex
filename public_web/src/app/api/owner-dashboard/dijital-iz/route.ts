import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { okuMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";
import { dijitalIzOlcumDefteriniHazirla } from "@/lib/dijitalIzOlcumDefteri";

export const dynamic = "force-dynamic";

type BootstrapSonucu = { has_store?: boolean; slug?: string };

const MAGAZA_KOLONLARI =
  "id, user_id, slug, name, address, province_name, district_name, whatsapp, shelf_image_url, google_store_code, google_business_location_name";
const URUN_KOLONLARI = "id, is_visible, image_urls";
const URUN_SATIR_TAVANI = 10_000;

interface MagazaSatiri {
  id: string;
  user_id: string | null;
  slug: string;
  name?: string | null;
  address?: string | null;
  province_name?: string | null;
  district_name?: string | null;
  whatsapp?: string | null;
  shelf_image_url?: string | null;
  google_store_code?: string | null;
  google_business_location_name?: string | null;
}

interface UrunSatiri {
  id?: string | null;
  is_visible?: boolean | null;
  image_urls?: unknown;
}

export async function GET(request: NextRequest) {
  const bearerToken = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  if (!bearerToken) return new NextResponse(null, { status: 401 });

  const providerToken = (request.headers.get("x-google-provider-token") ?? "").trim();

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
    .select(MAGAZA_KOLONLARI)
    .eq("slug", slug)
    .maybeSingle<MagazaSatiri>();

  if (storeErr) return new NextResponse(null, { status: 500 });
  if (!storeRow || storeRow.user_id !== user.id) return new NextResponse(null, { status: 403 });

  let paketDurumu;
  try {
    paketDurumu = await okuMagazaPaketDurumu(admin, { storeId: storeRow.id });
  } catch {
    return new NextResponse(null, { status: 503, headers: { "Retry-After": "60" } });
  }

  const { data: urunler, error: urunHatasi } = await admin
    .from("products")
    .select(URUN_KOLONLARI)
    .eq("store_id", storeRow.id)
    .eq("is_visible", true)
    .limit(URUN_SATIR_TAVANI);
  if (urunHatasi) return new NextResponse(null, { status: 500 });

  const yayinliGorselliUrunSayisi = ((urunler ?? []) as UrunSatiri[]).filter((urun) =>
    Array.isArray(urun.image_urls)
      ? urun.image_urls.some((url) => typeof url === "string" && url.trim().length > 0)
      : false,
  ).length;

  const defter = await dijitalIzOlcumDefteriniHazirla({
    magaza: storeRow,
    paketDurumu,
    gun: request.nextUrl.searchParams.get("gun") ?? undefined,
    providerToken,
    yayinliGorselliUrunSayisi,
  });

  return NextResponse.json(defter, {
    headers: { "cache-control": "private, no-store" },
  });
}

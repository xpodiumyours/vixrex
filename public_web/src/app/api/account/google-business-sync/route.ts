import { cookies } from "next/headers";
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import { normalizeExternalUrl } from "@/lib/products";
import { getDistrictsForProvince, turkeyProvinces } from "@/lib/turkeyCities";
import {
  diakritiksizMetin,
  diakritiksizParcaIceriyorMu,
  kural32TemizKonumMetni,
} from "@/lib/productCardPresentation";

export const dynamic = "force-dynamic";

const GBP_ACCOUNT_NAME_RE = /^accounts\/[A-Za-z0-9_-]+$/;
const GBP_LOCATION_NAME_RE = /^(?:accounts\/[A-Za-z0-9_-]+\/)?locations\/[A-Za-z0-9_-]+$/;

interface GbpAccount {
  name?: string;
}

interface GbpLocation {
  name?: string;
  title?: string;
  storeCode?: string;
  storefrontAddress?: {
    addressLines?: string[];
    locality?: string;
    sublocality?: string;
    administrativeArea?: string;
    postalCode?: string;
  };
  latlng?: {
    latitude?: number;
    longitude?: number;
  };
  phoneNumbers?: {
    primaryPhone?: string;
    additionalPhones?: string[];
  };
  metadata?: {
    mapsUri?: string;
    placeId?: string;
  };
}

interface StoreSyncRow {
  id: string;
  slug: string;
  name: string;
  user_id: string | null;
  is_demo: boolean | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  province_name: string | null;
  district_name: string | null;
  google_business_link: string | null;
  business_verified_at: string | null;
}

function last10Digits(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

function resolveTurkishLocationNames(sf?: GbpLocation["storefrontAddress"]) {
  const adminAreaRaw = typeof sf?.administrativeArea === "string" ? sf.administrativeArea.trim() : "";
  const localityRaw = typeof sf?.locality === "string" ? sf.locality.trim() : "";
  const sublocalityRaw = typeof sf?.sublocality === "string" ? sf.sublocality.trim() : "";
  const addressLines = Array.isArray(sf?.addressLines)
    ? sf.addressLines.map((line) => String(line || "").trim()).filter(Boolean)
    : [];

  const adminNorm = diakritiksizMetin(adminAreaRaw);
  const localityNorm = diakritiksizMetin(localityRaw);
  const sublocalityNorm = diakritiksizMetin(sublocalityRaw);

  const matchedProvince =
    turkeyProvinces.find((p) => diakritiksizMetin(p.name) === adminNorm) ??
    turkeyProvinces.find((p) => diakritiksizMetin(p.name) === localityNorm) ??
    null;

  const provinceNameRaw = matchedProvince?.name ?? (adminAreaRaw || null);
  let districtNameRaw: string | null = localityRaw || null;
  if (matchedProvince) {
    const districts = getDistrictsForProvince(matchedProvince.name);
    const matchedDistrict =
      districts.find((d) => diakritiksizMetin(d) === localityNorm) ??
      districts.find((d) => diakritiksizMetin(d) === sublocalityNorm) ??
      null;
    if (matchedDistrict) {
      districtNameRaw = matchedDistrict;
    }
  }

  const provinceName = provinceNameRaw ? kural32TemizKonumMetni(provinceNameRaw) : null;
  const districtName = districtNameRaw ? kural32TemizKonumMetni(districtNameRaw) : null;

  const uniqueParts: string[] = [];
  for (const rawPart of [...addressLines, sublocalityRaw]) {
    const cleanPart = kural32TemizKonumMetni(rawPart);
    if (!cleanPart) continue;
    const norm = diakritiksizMetin(cleanPart);
    if (!uniqueParts.some((existing) => diakritiksizMetin(existing) === norm)) {
      uniqueParts.push(cleanPart);
    }
  }

  let joined = uniqueParts.join(", ");
  if (districtName && !diakritiksizParcaIceriyorMu(joined, districtName)) {
    joined = joined ? `${joined}, ${districtName}` : districtName;
  }
  if (provinceName && !diakritiksizParcaIceriyorMu(joined, provinceName)) {
    joined = joined ? `${joined}, ${provinceName}` : provinceName;
  }

  const acikAdres = joined ? kural32TemizKonumMetni(joined) : null;

  return { acikAdres, provinceName, districtName };
}

function selectMatchingLocation(
  locations: GbpLocation[],
  store: Pick<StoreSyncRow, "phone" | "whatsapp">,
): { selected: GbpLocation | null; reason?: "NO_LOCATION" | "MULTIPLE_LOCATIONS" } {
  const validLocations = locations.filter(
    (loc) => typeof loc?.name === "string" && GBP_LOCATION_NAME_RE.test(loc.name.trim()),
  );
  if (validLocations.length === 0) {
    return { selected: null, reason: "NO_LOCATION" };
  }

  const storePhones = new Set(
    [last10Digits(store.phone), last10Digits(store.whatsapp)].filter(Boolean),
  );

  if (storePhones.size > 0) {
    const phoneMatches = validLocations.filter((loc) => {
      const candidates = [
        loc.phoneNumbers?.primaryPhone,
        ...(Array.isArray(loc.phoneNumbers?.additionalPhones)
          ? loc.phoneNumbers.additionalPhones
          : []),
      ];
      return candidates.some((phone) => {
        const tail = last10Digits(phone);
        return Boolean(tail && storePhones.has(tail));
      });
    });
    if (phoneMatches.length === 1) {
      return { selected: phoneMatches[0] };
    }
    if (phoneMatches.length > 1) {
      return { selected: null, reason: "MULTIPLE_LOCATIONS" };
    }
  }

  if (validLocations.length === 1) {
    return { selected: validLocations[0] };
  }

  return { selected: null, reason: "MULTIPLE_LOCATIONS" };
}

function resolveGbpMapsUri(
  loc: GbpLocation,
  acikAdres: string | null,
  storeName: string,
): string | null {
  const directUri = normalizeExternalUrl(loc.metadata?.mapsUri);
  if (directUri && directUri.startsWith("https://")) {
    return directUri;
  }
  const placeId = typeof loc.metadata?.placeId === "string" ? loc.metadata.placeId.trim() : "";
  if (placeId) {
    const queryText = acikAdres || (typeof loc.title === "string" ? loc.title.trim() : "") || storeName;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryText)}&query_place_id=${encodeURIComponent(placeId)}`;
  }
  return null;
}

export async function POST(request: NextRequest) {
  let govde: { slug?: unknown; providerToken?: unknown };
  try {
    govde = (await request.json()) as { slug?: unknown; providerToken?: unknown };
  } catch {
    return NextResponse.json({ tamam: false, hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";
  const providerToken =
    typeof govde.providerToken === "string" ? govde.providerToken.trim() : "";
  const bearerToken = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();

  if (!slug || !bearerToken) {
    return NextResponse.json({ tamam: false, hata: "Oturum bilgisi eksik." }, { status: 401 });
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    "";
  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json(
      { tamam: false, hata: "Sunucu yapılandırması eksik." },
      { status: 500 },
    );
  }

  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${bearerToken}` } },
  });

  const {
    data: { user },
    error: authError,
  } = await supabaseUser.auth.getUser(bearerToken);

  if (authError || !user || user.is_anonymous) {
    return NextResponse.json(
      { tamam: false, hata: "Google hesabı doğrulanamadı." },
      { status: 401 },
    );
  }

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json(
      { tamam: false, hata: "Sunucu yapılandırması eksik." },
      { status: 500 },
    );
  }

  const { data: store, error: storeError } = await admin
    .from("stores")
    .select(
      "id, slug, name, user_id, is_demo, phone, whatsapp, address, province_name, district_name, google_business_link, business_verified_at",
    )
    .eq("slug", slug)
    .maybeSingle<StoreSyncRow>();

  if (storeError) {
    return NextResponse.json(
      { tamam: false, hata: "Vitrin bilgisi okunamadı." },
      { status: 500 },
    );
  }
  if (!store) {
    return NextResponse.json({ tamam: false, hata: "Vitrin bulunamadı." }, { status: 404 });
  }
  if (store.is_demo === true) {
    return NextResponse.json(
      { tamam: false, hata: "Örnek vitrin güncellenemez." },
      { status: 403 },
    );
  }

  if (store.user_id && store.user_id !== user.id) {
    return NextResponse.json(
      { tamam: false, hata: "Bu vitrin üzerinde yetkin yok." },
      { status: 403 },
    );
  }

  let authorized = store.user_id === user.id;
  if (!authorized && store.user_id === null) {
    const cookieStore = await cookies();
    const ownerSession = verifyOwnerSession(
      cookieStore.get(OWNER_SESSION_COOKIE)?.value,
      slug,
    );
    if (ownerSession && ownerSession.storeId === store.id) {
      authorized = await ownerSessionStillActive(admin, ownerSession);
    }
  }
  if (!authorized) {
    return NextResponse.json(
      { tamam: false, hata: "Bu vitrin üzerinde yetkin yok." },
      { status: 403 },
    );
  }

  if (!providerToken) {
    return NextResponse.json({
      tamam: false,
      sebep: "NO_PROVIDER_TOKEN",
      yedek: "gps",
    });
  }

  let limitData: unknown;
  let limitError: { message: string } | null = null;
  try {
    const rpcResult = await admin.rpc("consume_assistant_request", {
      p_client_key: `gbp-sync:${store.id}`,
      p_max_requests: 5,
      p_window_seconds: 3600,
    });
    limitData = rpcResult.data;
    limitError = rpcResult.error;
  } catch {
    return NextResponse.json(
      { tamam: false, sebep: "RATE_LIMIT_UNAVAILABLE", yedek: "gps" },
      { status: 503 },
    );
  }

  if (limitError) {
    return NextResponse.json(
      { tamam: false, sebep: "RATE_LIMIT_UNAVAILABLE", yedek: "gps" },
      { status: 503 },
    );
  }

  const limitRow = (Array.isArray(limitData) ? limitData[0] : limitData) as
    | boolean
    | { allowed?: unknown }
    | null
    | undefined;
  const allowed =
    typeof limitRow === "boolean"
      ? limitRow
      : limitRow && typeof limitRow.allowed === "boolean"
        ? limitRow.allowed
        : null;

  if (allowed === null) {
    return NextResponse.json(
      { tamam: false, sebep: "RATE_LIMIT_UNAVAILABLE", yedek: "gps" },
      { status: 503 },
    );
  }
  if (!allowed) {
    return NextResponse.json(
      { tamam: false, sebep: "RATE_LIMITED", yedek: "gps" },
      { status: 429 },
    );
  }

  let accountsRes: Response;
  try {
    accountsRes = await fetch(
      "https://mybusinessaccountmanagement.googleapis.com/v1/accounts",
      {
        method: "GET",
        headers: { Authorization: `Bearer ${providerToken}` },
        signal: AbortSignal.timeout(5000),
      },
    );
  } catch {
    return NextResponse.json({
      tamam: false,
      sebep: "GBP_UNAVAILABLE",
      status: 0,
      yedek: "gps",
    });
  }

  if (!accountsRes.ok) {
    return NextResponse.json({
      tamam: false,
      sebep: "GBP_UNAVAILABLE",
      status: accountsRes.status,
      yedek: "gps",
    });
  }

  const accountsPayload = (await accountsRes.json().catch(() => ({}))) as {
    accounts?: GbpAccount[];
  };
  const accounts = (Array.isArray(accountsPayload.accounts) ? accountsPayload.accounts : [])
    .map((acc) => ({
      name: typeof acc?.name === "string" ? acc.name.trim() : "",
    }))
    .filter((acc) => GBP_ACCOUNT_NAME_RE.test(acc.name))
    .slice(0, 3);

  if (accounts.length === 0) {
    return NextResponse.json({
      tamam: false,
      sebep: "NO_LOCATION",
      yedek: "gps",
    });
  }

  const locations: GbpLocation[] = [];
  let failedStatus: number | null = null;
  for (const account of accounts) {
    try {
      const locRes = await fetch(
        `https://mybusinessbusinessinformation.googleapis.com/v1/${account.name}/locations?readMask=name,title,storeCode,storefrontAddress,latlng,phoneNumbers,metadata&pageSize=50`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${providerToken}` },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!locRes.ok) {
        failedStatus = locRes.status;
        continue;
      }
      const locPayload = (await locRes.json().catch(() => ({}))) as {
        locations?: GbpLocation[];
      };
      if (Array.isArray(locPayload.locations)) {
        locations.push(...locPayload.locations);
      }
    } catch {
      failedStatus = failedStatus ?? 0;
    }
  }

  if (locations.length === 0 && failedStatus !== null) {
    return NextResponse.json({
      tamam: false,
      sebep: "GBP_UNAVAILABLE",
      status: failedStatus,
      yedek: "gps",
    });
  }

  const matchResult = selectMatchingLocation(locations, store);
  if (!matchResult.selected || !matchResult.selected.name) {
    return NextResponse.json({
      tamam: false,
      sebep: matchResult.reason ?? "NO_LOCATION",
      yedek: "gps",
    });
  }

  const selected = matchResult.selected;
  const selectedLocationName = String(selected.name ?? "").trim();
  if (!GBP_LOCATION_NAME_RE.test(selectedLocationName)) {
    return NextResponse.json({
      tamam: false,
      sebep: "NO_LOCATION",
      yedek: "gps",
    });
  }

  const { acikAdres, provinceName, districtName } = resolveTurkishLocationNames(
    selected.storefrontAddress,
  );
  const latitude =
    typeof selected.latlng?.latitude === "number" && Number.isFinite(selected.latlng.latitude)
      ? selected.latlng.latitude
      : undefined;
  const longitude =
    typeof selected.latlng?.longitude === "number" && Number.isFinite(selected.latlng.longitude)
      ? selected.latlng.longitude
      : undefined;
  const mapsUri = resolveGbpMapsUri(selected, acikAdres, store.name);

  const existingStoreCode =
    typeof selected.storeCode === "string" ? selected.storeCode.trim() : "";
  const branchCode =
    existingStoreCode || `VIXREX-${store.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  if (!existingStoreCode) {
    try {
      await fetch(
        `https://mybusinessbusinessinformation.googleapis.com/v1/${selectedLocationName}?updateMask=storeCode`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${providerToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ storeCode: branchCode }),
          signal: AbortSignal.timeout(4000),
        },
      );
    } catch {
    }
  }

  const storeUpdate: Record<string, unknown> = {
    business_verified_at: new Date().toISOString(),
    business_verification_method: "google_business_profile",
    google_business_location_name: selectedLocationName,
  };
  if (acikAdres) storeUpdate.address = acikAdres;
  if (provinceName) storeUpdate.province_name = provinceName;
  if (districtName) storeUpdate.district_name = districtName;
  if (latitude !== undefined) storeUpdate.latitude = latitude;
  if (longitude !== undefined) storeUpdate.longitude = longitude;
  if (mapsUri) storeUpdate.google_business_link = mapsUri;

  const trimmedTitle = typeof selected.title === "string" ? selected.title.trim() : "";
  const currentName = typeof store.name === "string" ? store.name.trim() : "";
  if (
    trimmedTitle &&
    (!currentName || currentName === "Yeni Vitrin" || /^taslak-/i.test(currentName))
  ) {
    storeUpdate.name = trimmedTitle;
  }

  const { error: updateError } = await admin
    .from("stores")
    .update(storeUpdate)
    .eq("id", store.id);

  if (updateError) {
    if (updateError.code === "23505") {
      return NextResponse.json(
        {
          tamam: false,
          sebep: "ALREADY_LINKED_OTHER_STORE",
          hata: "Bu Google işletme profili başka bir vitrine bağlı.",
        },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { tamam: false, hata: "Vitrin güncellenemedi." },
      { status: 500 },
    );
  }

  const { data: draftRow } = await admin
    .from("store_working_drafts")
    .select("draft_data")
    .eq("store_id", store.id)
    .maybeSingle<{ draft_data?: Record<string, unknown> | null }>();

  if (draftRow) {
    const existingDraft =
      draftRow.draft_data && typeof draftRow.draft_data === "object"
        ? draftRow.draft_data
        : {};
    const nextDraft: Record<string, unknown> = { ...existingDraft };
    if (acikAdres) nextDraft.address = acikAdres;
    if (provinceName) nextDraft.province_name = provinceName;
    if (districtName) nextDraft.district_name = districtName;
    if (latitude !== undefined) nextDraft.latitude = latitude;
    if (longitude !== undefined) nextDraft.longitude = longitude;
    if (mapsUri) nextDraft.google_business_link = mapsUri;
    if (typeof storeUpdate.name === "string") nextDraft.name = storeUpdate.name;

    await admin
      .from("store_working_drafts")
      .update({ draft_data: nextDraft })
      .eq("store_id", store.id);
  }

  try {
    revalidateTag(`store-${store.slug}`, "max");
    revalidateTag(`products-${store.slug}`, "max");
  } catch {
  }

  const guncelAdres = acikAdres ?? store.address ?? null;
  const guncelIl = provinceName ?? store.province_name ?? null;
  const guncelIlce = districtName ?? store.district_name ?? null;
  const guncelMapsLink = mapsUri ?? store.google_business_link ?? null;
  const guncelAd = typeof storeUpdate.name === "string" ? storeUpdate.name : store.name;

  return NextResponse.json({
    tamam: true,
    branchCode,
    address: guncelAdres,
    provinceName: guncelIl,
    districtName: guncelIlce,
    googleBusinessLink: guncelMapsLink,
    storeName: guncelAd,
  });
}

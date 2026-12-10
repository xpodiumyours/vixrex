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
  buildOfficialGoogleMapsSearchUrl,
  normalizeGooglePlaceId,
} from "@/lib/googleMapsUrls";
import {
  diakritiksizMetin,
  diakritiksizParcaIceriyorMu,
  kural32TemizKonumMetni,
} from "@/lib/productCardPresentation";
import {
  buildExpectedGbpStoreCodes,
  buildGbpLocationPatchPayload,
  fetchPaginatedGbpLocations,
  formatCanonicalGbpStoreCode,
  mapGbpWriteErrorToShopkeeperMessage,
  normalizeGbpLocationResourceName,
  syncGbpPlaceActionLink,
  type GbpLocation,
  type GbpLocationCandidate,
} from "@/lib/googleBusinessProfileSync";
import { onboardAndSyncMerchantOnGoogleConnect, type MerchantOneClickOnboardingResult } from "@/lib/googleMerchantLocalInventory";

export const dynamic = "force-dynamic";

const GBP_LOCATION_NAME_RE = /^(?:accounts\/[A-Za-z0-9_-]+\/)?locations\/[A-Za-z0-9_-]+$/;

interface StoreSyncRow {
  id: string;
  slug: string;
  name: string;
  user_id: string | null;
  is_demo: boolean | null;
  is_published?: boolean | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  province_name: string | null;
  district_name: string | null;
  description?: string | null;
  corporate_bio?: string | null;
  working_hours?: unknown;
  google_business_link: string | null;
  google_business_location_name?: string | null;
  google_store_code?: string | null;
  google_place_id?: string | null;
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

function resolveGbpMapsUri(
  loc: GbpLocation,
  acikAdres: string | null,
  storeName: string,
): string | null {
  const directUri = normalizeExternalUrl(loc.metadata?.mapsUri);
  if (directUri && directUri.startsWith("https://")) {
    return directUri;
  }
  const placeId = normalizeGooglePlaceId(loc.metadata?.placeId);
  if (placeId) {
    const queryText =
      acikAdres || (typeof loc.title === "string" ? loc.title.trim() : "") || storeName;
    return buildOfficialGoogleMapsSearchUrl({ query: queryText, placeId });
  }
  return null;
}

function buildLocationCandidates(
  locations: GbpLocation[],
  storeName: string,
): GbpLocationCandidate[] {
  return locations
    .map((loc) => {
      const canonical = normalizeGbpLocationResourceName(String(loc.name ?? ""));
      if (!canonical) return null;
      const { acikAdres, provinceName, districtName } = resolveTurkishLocationNames(
        loc.storefrontAddress,
      );
      const rawTitle = typeof loc.title === "string" ? loc.title.trim() : "";
      const placeId = normalizeGooglePlaceId(loc.metadata?.placeId);
      const candidate: GbpLocationCandidate = {
        locationName: canonical,
        title: kural32TemizKonumMetni(rawTitle) || "İşletme Şubesi",
        storeCode:
          typeof loc.storeCode === "string" && loc.storeCode.trim()
            ? loc.storeCode.trim()
            : null,
        provinceName,
        districtName,
        mapsUri: resolveGbpMapsUri(loc, acikAdres, storeName),
        ...(placeId ? { placeId } : {}),
      };
      return candidate;
    })
    .filter((item): item is GbpLocationCandidate => item !== null);
}

function selectMatchingLocation(
  locations: GbpLocation[],
  store: Pick<
    StoreSyncRow,
    | "id"
    | "name"
    | "phone"
    | "whatsapp"
    | "province_name"
    | "district_name"
    | "google_business_location_name"
    | "google_store_code"
  >,
  requestedLocationName?: string | null,
): {
  selected: GbpLocation | null;
  reason?: "NO_LOCATION" | "MULTIPLE_LOCATIONS";
  candidates: GbpLocationCandidate[];
} {
  const validLocations = locations.filter(
    (loc) => typeof loc?.name === "string" && GBP_LOCATION_NAME_RE.test(loc.name.trim()),
  );
  if (validLocations.length === 0) {
    return { selected: null, reason: "NO_LOCATION", candidates: [] };
  }

  const normalizedRequested = requestedLocationName
    ? normalizeGbpLocationResourceName(requestedLocationName)
    : null;
  if (normalizedRequested) {
    const found = validLocations.find(
      (loc) => normalizeGbpLocationResourceName(String(loc.name ?? "")) === normalizedRequested,
    );
    if (found) {
      return { selected: found, candidates: [] };
    }
    return {
      selected: null,
      reason: "NO_LOCATION",
      candidates: buildLocationCandidates(validLocations, store.name),
    };
  }

  const normalizedLinked = store.google_business_location_name
    ? normalizeGbpLocationResourceName(store.google_business_location_name)
    : null;
  if (normalizedLinked) {
    const linkedMatch = validLocations.find(
      (loc) => normalizeGbpLocationResourceName(String(loc.name ?? "")) === normalizedLinked,
    );
    if (linkedMatch) {
      return { selected: linkedMatch, candidates: [] };
    }
  }

  const expectedCodes = buildExpectedGbpStoreCodes(store.id, store.google_store_code);
  if (expectedCodes.size > 0) {
    const codeMatches = validLocations.filter((loc) => {
      const code = typeof loc.storeCode === "string" ? loc.storeCode.trim().toUpperCase() : "";
      return Boolean(code && expectedCodes.has(code));
    });
    if (codeMatches.length === 1) {
      return { selected: codeMatches[0], candidates: [] };
    }
  }

  let pool = validLocations;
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
      return { selected: phoneMatches[0], candidates: [] };
    }
    if (phoneMatches.length > 1) {
      pool = phoneMatches;
    }
  }

  if (pool.length > 1) {
    const storeDistrict = diakritiksizMetin(store.district_name ?? "");
    const storeProvince = diakritiksizMetin(store.province_name ?? "");
    if (storeDistrict || storeProvince) {
      const regionMatches = pool.filter((loc) => {
        const resolved = resolveTurkishLocationNames(loc.storefrontAddress);
        const locDistrict = diakritiksizMetin(resolved.districtName ?? "");
        const locProvince = diakritiksizMetin(resolved.provinceName ?? "");
        if (storeDistrict && locDistrict) {
          return (
            locDistrict === storeDistrict &&
            (!storeProvince || !locProvince || locProvince === storeProvince)
          );
        }
        return Boolean(storeProvince && locProvince && locProvince === storeProvince);
      });
      if (regionMatches.length === 1) {
        return { selected: regionMatches[0], candidates: [] };
      }
      if (regionMatches.length > 1) {
        pool = regionMatches;
      }
    }
  }

  if (validLocations.length === 1) {
    return { selected: validLocations[0], candidates: [] };
  }

  return {
    selected: null,
    reason: "MULTIPLE_LOCATIONS",
    candidates: buildLocationCandidates(pool, store.name),
  };
}

type RateLimitOutcome =
  | { allowed: true }
  | { allowed: false; status: 429 | 503; sebep: "RATE_LIMITED" | "RATE_LIMIT_UNAVAILABLE" };

async function checkSyncRateLimit(
  admin: ReturnType<typeof getSupabaseAdmin>,
  clientKey: string,
): Promise<RateLimitOutcome> {
  let limitData: unknown;
  let limitError: { message: string } | null = null;
  try {
    const rpcResult = await admin.rpc("consume_assistant_request", {
      p_client_key: clientKey,
      p_max_requests: 5,
      p_window_seconds: 3600,
    });
    limitData = rpcResult.data;
    limitError = rpcResult.error;
  } catch {
    return { allowed: false, status: 503, sebep: "RATE_LIMIT_UNAVAILABLE" };
  }

  if (limitError) {
    return { allowed: false, status: 503, sebep: "RATE_LIMIT_UNAVAILABLE" };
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
    return { allowed: false, status: 503, sebep: "RATE_LIMIT_UNAVAILABLE" };
  }
  if (!allowed) {
    return { allowed: false, status: 429, sebep: "RATE_LIMITED" };
  }
  return { allowed: true };
}

type GbpLocationLookupResult =
  | { ok: true; location: GbpLocation }
  | { ok: false; sebep: "GBP_UNAVAILABLE"; status: number }
  | {
      ok: false;
      sebep: "NO_LOCATION" | "MULTIPLE_LOCATIONS";
      candidates?: GbpLocationCandidate[];
    };

async function fetchMatchingGbpLocation(
  providerToken: string,
  store: Pick<
    StoreSyncRow,
    | "id"
    | "name"
    | "phone"
    | "whatsapp"
    | "province_name"
    | "district_name"
    | "google_business_location_name"
    | "google_store_code"
  >,
  requestedLocationName?: string | null,
): Promise<GbpLocationLookupResult> {
  const paginated = await fetchPaginatedGbpLocations(providerToken);
  if (!paginated.ok) {
    if (paginated.sebep === "GBP_UNAVAILABLE") {
      return { ok: false, sebep: "GBP_UNAVAILABLE", status: paginated.status };
    }
    return { ok: false, sebep: "NO_LOCATION" };
  }

  const matchResult = selectMatchingLocation(
    paginated.locations,
    store,
    requestedLocationName,
  );
  if (!matchResult.selected || !matchResult.selected.name) {
    return {
      ok: false,
      sebep: matchResult.reason ?? "NO_LOCATION",
      candidates: matchResult.candidates,
    };
  }

  return { ok: true, location: matchResult.selected };
}

function pickDraftOrStoreText(
  draftValue: unknown,
  storeValue: string | null | undefined,
): string | null {
  if (typeof draftValue === "string" && draftValue.trim().length > 0) {
    return draftValue;
  }
  return storeValue ?? null;
}

async function updateStoreWithOptionalIdentityColumns(
  admin: ReturnType<typeof getSupabaseAdmin>,
  storeId: string,
  basePayload: Record<string, unknown>,
  optionalIdentity: { google_store_code?: string; google_place_id?: string | null },
) {
  const fullPayload: Record<string, unknown> = { ...basePayload };
  if (optionalIdentity.google_store_code) {
    fullPayload.google_store_code = optionalIdentity.google_store_code;
  }
  if (optionalIdentity.google_place_id) {
    fullPayload.google_place_id = optionalIdentity.google_place_id;
  }
  const firstTry = await admin.from("stores").update(fullPayload).eq("id", storeId);
  if (firstTry?.error && firstTry.error.code === "42703") {
    return admin.from("stores").update(basePayload).eq("id", storeId);
  }
  return firstTry;
}

async function handleGbpPush(args: {
  admin: ReturnType<typeof getSupabaseAdmin>;
  store: StoreSyncRow;
  providerToken: string;
  requestedLocationName?: string | null;
}) {
  const { admin, store, providerToken, requestedLocationName } = args;
  if (!providerToken) {
    return NextResponse.json(
      {
        tamam: false,
        sebep: "NO_PROVIDER_TOKEN",
        hata: "Google İşletme Profili bağlantısı gerekli.",
      },
      { status: 401 },
    );
  }

  const rateLimit = await checkSyncRateLimit(admin, `gbp-push:${store.id}`);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        tamam: false,
        sebep: rateLimit.sebep,
        hata:
          rateLimit.status === 429
            ? "Çok sık Google Haritalar güncellemesi yaptın. Lütfen bir saat sonra tekrar dene."
            : "Hız sınırı servisi şu an yanıt vermiyor. Lütfen biraz sonra tekrar dene.",
      },
      { status: rateLimit.status },
    );
  }

  const bookingQuery = admin.from("booking_settings");
  const hasBookingSelect =
    Boolean(bookingQuery) &&
    typeof (bookingQuery as unknown as { select?: unknown }).select === "function";

  const [draftRes, bookingRes] = await Promise.all([
    admin
      .from("store_working_drafts")
      .select("draft_data")
      .eq("store_id", store.id)
      .maybeSingle<{ draft_data?: Record<string, unknown> | null }>(),
    hasBookingSelect
      ? bookingQuery
          .select("is_enabled, working_hours")
          .eq("store_id", store.id)
          .maybeSingle<{ is_enabled?: boolean; working_hours?: unknown }>()
      : Promise.resolve({ data: null }),
  ]);

  const draftData =
    draftRes.data?.draft_data && typeof draftRes.data.draft_data === "object"
      ? draftRes.data.draft_data
      : null;

  const { patchBody, updateMask, updatedLabels, websiteSkippedDraft } =
    buildGbpLocationPatchPayload({
      storeId: store.id,
      googleStoreCode: store.google_store_code,
      slug: store.slug,
      isPublished: store.is_published === true,
      isDemo: Boolean(store.is_demo),
      description: pickDraftOrStoreText(draftData?.description, store.description),
      corporateBio: pickDraftOrStoreText(draftData?.corporate_bio, store.corporate_bio),
      phone: pickDraftOrStoreText(draftData?.phone, store.phone),
      whatsapp: pickDraftOrStoreText(draftData?.whatsapp, store.whatsapp),
      storeWorkingHours: draftData?.working_hours ?? store.working_hours ?? null,
      bookingWorkingHours: bookingRes.data?.working_hours ?? null,
    });

  if (updateMask.length === 0) {
    return NextResponse.json(
      {
        tamam: false,
        sebep: "NOTHING_TO_SYNC",
        hata: "Google Haritalar'a gönderilecek açıklama, telefon, çalışma saati veya yayınlanmış vitrin adresi bulunamadı.",
      },
      { status: 400 },
    );
  }

  const preLinkedLocation = store.google_business_location_name
    ? normalizeGbpLocationResourceName(store.google_business_location_name)
    : null;
  const requestedNormalized = requestedLocationName
    ? normalizeGbpLocationResourceName(requestedLocationName)
    : null;

  let normalizedLocation: string | null = null;
  if (preLinkedLocation && (!requestedNormalized || requestedNormalized === preLinkedLocation)) {
    normalizedLocation = preLinkedLocation;
  } else {
    const locLookup = await fetchMatchingGbpLocation(
      providerToken,
      store,
      requestedNormalized ?? requestedLocationName,
    );
    if (!locLookup.ok) {
      if (locLookup.sebep === "GBP_UNAVAILABLE") {
        const mapped = mapGbpWriteErrorToShopkeeperMessage(locLookup.status);
        return NextResponse.json(
          { tamam: false, sebep: mapped.sebep, status: locLookup.status, hata: mapped.hata },
          { status: mapped.httpStatus },
        );
      }
      return NextResponse.json(
        {
          tamam: false,
          sebep: "NO_GBP_LOCATION",
          ...(locLookup.candidates && locLookup.candidates.length > 0
            ? { candidates: locLookup.candidates }
            : {}),
          hata:
            locLookup.sebep === "MULTIPLE_LOCATIONS"
              ? "Google hesabında birden fazla İşletme Profili bulundu; önce vitrin adresini Google ile eşleştir."
              : "Google hesabında bu vitrinle eşleşen doğrulanmış bir İşletme Profili bulunamadı.",
        },
        { status: 404 },
      );
    }
    normalizedLocation = normalizeGbpLocationResourceName(
      String(locLookup.location.name ?? ""),
    );
  }

  if (!normalizedLocation) {
    return NextResponse.json(
      {
        tamam: false,
        sebep: "NO_GBP_LOCATION",
        hata: "Google hesabında bu vitrinle eşleşen doğrulanmış bir İşletme Profili bulunamadı.",
      },
      { status: 404 },
    );
  }

  let patchRes: Response;
  try {
    patchRes = await fetch(
      `https://mybusinessbusinessinformation.googleapis.com/v1/${normalizedLocation}?updateMask=${encodeURIComponent(updateMask.join(","))}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${providerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(patchBody),
        signal: AbortSignal.timeout(5000),
      },
    );
  } catch {
    const mapped = mapGbpWriteErrorToShopkeeperMessage(0);
    return NextResponse.json(
      { tamam: false, sebep: mapped.sebep, status: 0, hata: mapped.hata },
      { status: mapped.httpStatus },
    );
  }

  if (!patchRes.ok) {
    const rawBody = await patchRes.text().catch(() => "");
    const mapped = mapGbpWriteErrorToShopkeeperMessage(patchRes.status, rawBody);
    return NextResponse.json(
      { tamam: false, sebep: mapped.sebep, status: patchRes.status, hata: mapped.hata },
      { status: mapped.httpStatus },
    );
  }

  if (!store.google_business_location_name || store.google_business_location_name !== normalizedLocation) {
    await admin
      .from("stores")
      .update({ google_business_location_name: normalizedLocation })
      .eq("id", store.id);
  }

  const placeActionSynced = await syncGbpPlaceActionLink({
    providerToken,
    locationName: normalizedLocation,
    slug: store.slug,
    isPublished: store.is_published === true,
    isDemo: store.is_demo === true,
    bookingEnabled: bookingRes.data?.is_enabled === true,
  });

  const baseMesaj = `Google Haritalar kaydın güncellendi (${updatedLabels.join(", ")}).`;
  const mesaj = websiteSkippedDraft
    ? `${baseMesaj} Vitrin yayınlandığında web sitesi adresin de otomatik eklenecek.`
    : baseMesaj;

  return NextResponse.json({
    tamam: true,
    direction: "push",
    updatedFields: updateMask,
    updatedLabels,
    websiteSkippedDraft,
    placeActionSynced,
    locationName: normalizedLocation,
    mesaj,
  });
}

export async function POST(request: NextRequest) {
  let govde: {
    slug?: unknown;
    providerToken?: unknown;
    direction?: unknown;
    locationName?: unknown;
  };
  try {
    govde = (await request.json()) as {
      slug?: unknown;
      providerToken?: unknown;
      direction?: unknown;
      locationName?: unknown;
    };
  } catch {
    return NextResponse.json({ tamam: false, hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";
  const providerToken =
    typeof govde.providerToken === "string" ? govde.providerToken.trim() : "";
  const direction =
    govde.direction === "push"
      ? "push"
      : govde.direction === "one_click"
        ? "one_click"
        : "pull";
  const requestedLocationName =
    typeof govde.locationName === "string" && govde.locationName.trim()
      ? govde.locationName.trim()
      : null;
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

  const baseSelect =
    "id, slug, name, user_id, is_demo, is_published, phone, whatsapp, address, province_name, district_name, description, corporate_bio, working_hours, google_business_link, google_business_location_name, business_verified_at";
  let { data: store, error: storeError } = await admin
    .from("stores")
    .select(`${baseSelect}, google_store_code, google_place_id`)
    .eq("slug", slug)
    .maybeSingle<StoreSyncRow>();
  if (storeError && (storeError.code === "42703" || /google_store_code|google_place_id/i.test(storeError.message))) {
    const fallbackRes = await admin
      .from("stores")
      .select(baseSelect)
      .eq("slug", slug)
      .maybeSingle<StoreSyncRow>();
    store = fallbackRes.data;
    storeError = fallbackRes.error;
  }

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

  if (direction === "push") {
    return handleGbpPush({ admin, store, providerToken, requestedLocationName });
  }

  if (!providerToken) {
    return NextResponse.json({
      tamam: false,
      sebep: "NO_PROVIDER_TOKEN",
      yedek: "gps",
    });
  }

  const rateLimit = await checkSyncRateLimit(admin, `gbp-sync:${store.id}`);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { tamam: false, sebep: rateLimit.sebep, yedek: "gps" },
      { status: rateLimit.status },
    );
  }

  const locLookup = await fetchMatchingGbpLocation(
    providerToken,
    store,
    requestedLocationName,
  );
  if (!locLookup.ok) {
    let fallbackMerchant: MerchantOneClickOnboardingResult | null = null;
    if (direction === "one_click") {
      fallbackMerchant = await onboardAndSyncMerchantOnGoogleConnect({
        admin,
        store,
        providerToken,
        userEmail: user.email ?? null,
      }).catch(() => null);
    }
    if (locLookup.sebep === "GBP_UNAVAILABLE") {
      return NextResponse.json({
        tamam: false,
        sebep: "GBP_UNAVAILABLE",
        status: locLookup.status,
        yedek: "gps",
        ...(fallbackMerchant && fallbackMerchant.mode !== "skipped"
          ? { merchant: fallbackMerchant }
          : {}),
      });
    }
    return NextResponse.json({
      tamam: false,
      sebep: locLookup.sebep,
      ...(locLookup.candidates && locLookup.candidates.length > 0
        ? { candidates: locLookup.candidates }
        : {}),
      yedek: "gps",
      ...(fallbackMerchant && fallbackMerchant.mode !== "skipped"
        ? { merchant: fallbackMerchant }
        : {}),
    });
  }

  const selected = locLookup.location;
  const selectedLocationName =
    normalizeGbpLocationResourceName(String(selected.name ?? "")) ?? "";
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
  const placeId = normalizeGooglePlaceId(selected.metadata?.placeId);
  const mapsUri = resolveGbpMapsUri(selected, acikAdres, store.name);

  const canonicalStoreCode = formatCanonicalGbpStoreCode(store.id, store.google_store_code);
  const existingStoreCode =
    typeof selected.storeCode === "string" ? selected.storeCode.trim() : "";
  const hasForeignMerchantCode =
    Boolean(existingStoreCode) && !/^VIXREX-/i.test(existingStoreCode);
  const branchCode = hasForeignMerchantCode ? existingStoreCode : canonicalStoreCode;

  if (!existingStoreCode || (/^VIXREX-/i.test(existingStoreCode) && existingStoreCode !== canonicalStoreCode)) {
    try {
      await fetch(
        `https://mybusinessbusinessinformation.googleapis.com/v1/${selectedLocationName}?updateMask=storeCode`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${providerToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ storeCode: canonicalStoreCode }),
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

  const { error: updateError } = await updateStoreWithOptionalIdentityColumns(
    admin,
    store.id,
    storeUpdate,
    {
      google_store_code: canonicalStoreCode,
      ...(placeId ? { google_place_id: placeId } : {}),
    },
  );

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

  let mergedDraft: Record<string, unknown> | null = null;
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
    mergedDraft = nextDraft;

    await admin
      .from("store_working_drafts")
      .update({ draft_data: nextDraft })
      .eq("store_id", store.id);
  }

  let merchantOnboarding: MerchantOneClickOnboardingResult | null = null;
  if (direction === "one_click") {
    merchantOnboarding = await onboardAndSyncMerchantOnGoogleConnect({
      admin,
      store: {
        ...store,
        name: typeof storeUpdate.name === "string" ? storeUpdate.name : store.name,
        google_store_code: canonicalStoreCode,
      },
      providerToken,
      userEmail: user.email ?? null,
    }).catch(() => null);
  }

  let oneClickUpdatedLabels: string[] = [];
  let placeActionSynced = false;
  if (direction === "one_click") {
    const bookingQuery = admin.from("booking_settings");
    const hasBookingSelect =
      Boolean(bookingQuery) &&
      typeof (bookingQuery as unknown as { select?: unknown }).select === "function";
    const bookingRes = hasBookingSelect
      ? await bookingQuery
          .select("is_enabled, working_hours")
          .eq("store_id", store.id)
          .maybeSingle<{ is_enabled?: boolean; working_hours?: unknown }>()
      : { data: null };

    const pushPayload = buildGbpLocationPatchPayload({
      storeId: store.id,
      googleStoreCode: canonicalStoreCode,
      slug: store.slug,
      isPublished: store.is_published === true,
      isDemo: Boolean(store.is_demo),
      description: pickDraftOrStoreText(mergedDraft?.description, store.description),
      corporateBio: pickDraftOrStoreText(mergedDraft?.corporate_bio, store.corporate_bio),
      phone: pickDraftOrStoreText(mergedDraft?.phone, store.phone),
      whatsapp: pickDraftOrStoreText(mergedDraft?.whatsapp, store.whatsapp),
      storeWorkingHours: mergedDraft?.working_hours ?? store.working_hours ?? null,
      bookingWorkingHours: bookingRes.data?.working_hours ?? null,
    });

    if (pushPayload.updateMask.length > 0) {
      try {
        const pushRes = await fetch(
          `https://mybusinessbusinessinformation.googleapis.com/v1/${selectedLocationName}?updateMask=${encodeURIComponent(pushPayload.updateMask.join(","))}`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${providerToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(pushPayload.patchBody),
            signal: AbortSignal.timeout(5000),
          },
        );
        if (pushRes.ok) {
          oneClickUpdatedLabels = pushPayload.updatedLabels;
        }
      } catch {
      }
    }

    placeActionSynced = await syncGbpPlaceActionLink({
      providerToken,
      locationName: selectedLocationName,
      slug: store.slug,
      isPublished: store.is_published === true,
      isDemo: Boolean(store.is_demo),
      bookingEnabled: bookingRes.data?.is_enabled === true,
    });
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

  if (direction === "one_click") {
    const detay =
      oneClickUpdatedLabels.length > 0
        ? ` Haritalar profiline (${oneClickUpdatedLabels.join(", ")}) işlendi.`
        : "";
    return NextResponse.json({
      tamam: true,
      ...(merchantOnboarding && merchantOnboarding.mode !== "skipped"
        ? { merchant: merchantOnboarding }
        : {}),
      ok: true,
      direction: "one_click",
      branchCode,
      placeId,
      locationName: selectedLocationName,
      matchedLocationTitle: trimmedTitle || guncelAd || null,
      address: guncelAdres,
      provinceName: guncelIl,
      districtName: guncelIlce,
      googleBusinessLink: guncelMapsLink,
      mapsUrl: guncelMapsLink,
      storeName: guncelAd,
      updatedLabels: oneClickUpdatedLabels,
      placeActionSynced,
      push: {
        placeActionCreated: placeActionSynced,
        updatedLabels: oneClickUpdatedLabels,
      },
      mesaj: `Google İşletme Profilin tek tıkla bağlandı ve vitrin adresin eşleştirildi.${detay}`,
    });
  }

  return NextResponse.json({
    tamam: true,
    ...(merchantOnboarding && merchantOnboarding.mode !== "skipped"
      ? { merchant: merchantOnboarding }
      : {}),
    branchCode,
    address: guncelAdres,
    provinceName: guncelIl,
    districtName: guncelIlce,
    googleBusinessLink: guncelMapsLink,
    storeName: guncelAd,
  });
}

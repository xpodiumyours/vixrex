export interface OfficialGoogleMapsSearchInput {
  query: string | null | undefined;
  placeId?: string | null;
}

export interface OfficialGoogleMapsDirectionsInput {
  destination: string | null | undefined;
  placeId?: string | null;
}

const VALID_PLACE_ID_RE = /^[A-Za-z0-9_-]{4,256}$/;

export function normalizeGooglePlaceId(rawPlaceId: unknown): string | null {
  if (typeof rawPlaceId !== "string") return null;
  const trimmed = rawPlaceId.trim().replace(/^places\//i, "");
  if (!trimmed || !VALID_PLACE_ID_RE.test(trimmed)) return null;
  return trimmed;
}

export function extractGooglePlaceIdFromMapsUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const paramPlaceId =
      parsed.searchParams.get("query_place_id") ??
      parsed.searchParams.get("destination_place_id") ??
      parsed.searchParams.get("place_id");
    return normalizeGooglePlaceId(paramPlaceId);
  } catch {
    return null;
  }
}

export function buildOfficialGoogleMapsSearchUrl(
  input: OfficialGoogleMapsSearchInput | string | null | undefined,
): string | null {
  const normalized: OfficialGoogleMapsSearchInput =
    typeof input === "string" || input === null || input === undefined
      ? { query: input }
      : input;
  const cleanQuery = String(normalized.query ?? "").trim();
  const cleanPlaceId = normalizeGooglePlaceId(normalized.placeId);
  if (!cleanQuery && !cleanPlaceId) return null;

  const effectiveQuery = cleanQuery || "Google Haritalar";
  let url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(effectiveQuery)}`;
  if (cleanPlaceId) {
    url += `&query_place_id=${encodeURIComponent(cleanPlaceId)}`;
  }
  return url;
}

export function buildOfficialGoogleMapsDirectionsUrl(
  input: OfficialGoogleMapsDirectionsInput,
): string | null {
  const cleanDestination = String(input.destination ?? "").trim();
  const cleanPlaceId = normalizeGooglePlaceId(input.placeId);
  if (!cleanDestination && !cleanPlaceId) return null;

  const effectiveDestination = cleanDestination || "Google Haritalar";
  let url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(effectiveDestination)}`;
  if (cleanPlaceId) {
    url += `&destination_place_id=${encodeURIComponent(cleanPlaceId)}`;
  }
  return url;
}

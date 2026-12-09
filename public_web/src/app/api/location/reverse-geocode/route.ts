import { NextResponse, type NextRequest } from "next/server";
import {
  nominatimAdresiniCoz,
  type NominatimYaniti,
} from "@/lib/konumCozumleme";
import { getClientIp } from "@/lib/rentDemoSecurity";

const DEFAULT_NOMINATIM_URL = "https://nominatim.openstreetmap.org";
const REVERSE_GEOCODE_LIMIT = 30;
const REVERSE_GEOCODE_WINDOW_MS = 60_000;
const ipBuckets = new Map<string, { count: number; resetAt: number }>();

const ALLOWED_ORIGINS = new Set([
  "https://vixrex.com",
  "https://www.vixrex.com",
  "https://app.vixrex.com",
  "https://app.vixrex.app",
  "https://vixrex-public.vercel.app",
  "https://vixrex-app.vercel.app",
]);

function getCorsHeaders(request: NextRequest): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin) return {};

  let isLocalhost = false;
  try {
    const parsed = new URL(origin);
    isLocalhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  } catch {
    return {};
  }

  if (
    origin !== request.nextUrl.origin &&
    !ALLOWED_ORIGINS.has(origin) &&
    !isLocalhost
  ) {
    return {};
  }

  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Accept, Accept-Language, Content-Type",
    Vary: "Origin",
  };
}

function checkReverseGeocodeRateLimit(request: NextRequest): number | null {
  const nowMs = Date.now();
  if (ipBuckets.size > 2_000) {
    for (const [k, v] of ipBuckets) {
      if (v.resetAt <= nowMs) ipBuckets.delete(k);
    }
  }
  const ip = getClientIp(request);
  if (ip === "unknown") return null;
  const entry = ipBuckets.get(ip);
  if (!entry || entry.resetAt <= nowMs) {
    ipBuckets.set(ip, { count: 1, resetAt: nowMs + REVERSE_GEOCODE_WINDOW_MS });
    return null;
  }
  if (entry.count >= REVERSE_GEOCODE_LIMIT) {
    return Math.max(1, Math.ceil((entry.resetAt - nowMs) / 1000));
  }
  entry.count += 1;
  return null;
}

export function OPTIONS(request: NextRequest) {
  const origin = request.headers.get("origin");
  const corsHeaders = getCorsHeaders(request);
  if (origin && !corsHeaders["Access-Control-Allow-Origin"]) {
    return new NextResponse(null, { status: 403 });
  }
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

export async function GET(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request);
  const retryAfter = checkReverseGeocodeRateLimit(request);
  if (retryAfter !== null) {
    return NextResponse.json(
      { hata: "Çok fazla adres çözümleme isteği. Lütfen biraz sonra tekrar deneyin." },
      { status: 429, headers: { ...corsHeaders, "Retry-After": String(retryAfter) } },
    );
  }
  const latitudeParam = request.nextUrl.searchParams.get("lat");
  const longitudeParam = request.nextUrl.searchParams.get("lng");
  const latitude = Number(latitudeParam);
  const longitude = Number(longitudeParam);

  if (
    latitudeParam === null ||
    longitudeParam === null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return NextResponse.json(
      { hata: "Geçersiz koordinat." },
      { status: 400, headers: corsHeaders },
    );
  }

  const baseUrl = (process.env.NOMINATIM_BASE_URL ?? DEFAULT_NOMINATIM_URL).replace(/\/$/, "");
  const url = new URL(`${baseUrl}/reverse`);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", latitude.toFixed(6));
  url.searchParams.set("lon", longitude.toFixed(6));
  url.searchParams.set("zoom", "18");
  url.searchParams.set("addressdetails", "1");

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Vixrex-Web/1.0 (+https://vixrex.com)",
        "Accept-Language": "tr-TR,tr;q=0.9",
      },
      next: { revalidate: 86_400 },
      signal: AbortSignal.timeout(6_000),
    });
    if (!response.ok) {
      return NextResponse.json(
        { hata: "Adres servisine ulaşılamadı." },
        { status: 502, headers: corsHeaders },
      );
    }

    const konum = nominatimAdresiniCoz((await response.json()) as NominatimYaniti);
    if (!konum) {
      return NextResponse.json(
        { hata: "Koordinat alındı ancak adres çözümlenemedi. Mevcut adresiniz korundu." },
        { status: 422, headers: corsHeaders },
      );
    }

    return NextResponse.json(
      {
        konum,
        attribution: "© OpenStreetMap contributors",
      },
      { headers: corsHeaders },
    );
  } catch {
    return NextResponse.json(
      { hata: "Adres çözümleme zaman aşımına uğradı." },
      { status: 504, headers: corsHeaders },
    );
  }
}

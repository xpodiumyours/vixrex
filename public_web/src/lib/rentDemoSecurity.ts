import { createHmac } from "node:crypto";

const DEV_FALLBACK_SALT = "vixrex-yerel-gelistirme-ip-hash-tuzu-sir-degil";

function expandIpv6Prefix64(rawV6: string): string | null {
  const withoutZone = (rawV6.split("%")[0] ?? rawV6).trim().toLowerCase();
  if (!withoutZone) return null;

  let working = withoutZone;
  const lastColon = working.lastIndexOf(":");
  if (lastColon !== -1 && working.slice(lastColon + 1).includes(".")) {
    const v4Part = working.slice(lastColon + 1);
    const octets = v4Part.split(".").map((n) => Number(n));
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return null;
    }
    const hi = ((octets[0]! << 8) | octets[1]!).toString(16);
    const lo = ((octets[2]! << 8) | octets[3]!).toString(16);
    working = `${working.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const doubleColonParts = working.split("::");
  if (doubleColonParts.length > 2) return null;

  let hextets: string[];
  if (doubleColonParts.length === 2) {
    const left = doubleColonParts[0] ? doubleColonParts[0].split(":") : [];
    const right = doubleColonParts[1] ? doubleColonParts[1].split(":") : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    hextets = [...left, ...Array.from({ length: missing }, () => "0"), ...right];
  } else {
    hextets = working.split(":");
    if (hextets.length !== 8) return null;
  }

  if (hextets.some((h) => !/^[0-9a-f]{1,4}$/.test(h))) return null;
  return hextets
    .slice(0, 4)
    .map((h) => h.padStart(4, "0"))
    .join(":");
}

export function normalizeClientIp(rawIp: string): string {
  const trimmed = rawIp.trim().toLowerCase();
  if (!trimmed) return "unknown";
  const v4Mapped = trimmed.startsWith("::ffff:") ? trimmed.slice(7) : trimmed;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(v4Mapped)) {
    return v4Mapped;
  }
  if (v4Mapped.includes(":")) {
    return expandIpv6Prefix64(v4Mapped) ?? "unknown";
  }
  return v4Mapped;
}

export function getClientIp(request: Request): string {
  const headers = request.headers;
  const vercelForwarded = headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) return normalizeClientIp(vercelForwarded.split(",")[0] ?? "");

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return normalizeClientIp(forwarded.split(",")[0] ?? "");

  const realIp = headers.get("x-real-ip");
  if (realIp) return normalizeClientIp(realIp);

  return "unknown";
}

function resolveHmacSecret(): string {
  const secret = process.env.RATE_LIMIT_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("RATE_LIMIT_SECRET is not configured in production");
  }
  return DEV_FALLBACK_SALT;
}

export function fingerprintClient(ip: string): string {
  const secret = resolveHmacSecret();
  return createHmac("sha256", secret).update(normalizeClientIp(ip)).digest("hex");
}

function classifyDeviceFamily(request: Request): "mobile" | "desktop" | null {
  const chMobile = (request.headers.get("sec-ch-ua-mobile") ?? "").trim();
  const chPlatform = (request.headers.get("sec-ch-ua-platform") ?? "").toLowerCase();
  const ua = (request.headers.get("user-agent") ?? "").toLowerCase();
  if (!chPlatform && !ua) return null;
  if (
    chMobile === "?1" ||
    /android|ios|iphone|ipad|mobile/.test(chPlatform) ||
    /android|iphone|ipad|mobile/.test(ua)
  ) {
    return "mobile";
  }
  return "desktop";
}

export function fingerprintSharedNetworkClient(
  request: Request,
  options?: { recaptchaVerified?: boolean },
): string {
  const ip = getClientIp(request);
  if (!options?.recaptchaVerified) {
    return fingerprintClient(ip);
  }
  const family = classifyDeviceFamily(request);
  if (!family) {
    return fingerprintClient(ip);
  }
  const secret = resolveHmacSecret();
  return createHmac("sha256", secret)
    .update(`${ip}#family:${family}`)
    .digest("hex");
}

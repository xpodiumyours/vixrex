import { createHmac } from "node:crypto";

const DEV_FALLBACK_SALT = "vixrex-yerel-gelistirme-ip-hash-tuzu-sir-degil";
const SHARED_WIFI_MAX_SLOTS = 4;

export function normalizeClientIp(rawIp: string): string {
  const trimmed = rawIp.trim().toLowerCase();
  if (!trimmed) return "unknown";
  const v4Mapped = trimmed.startsWith("::ffff:") ? trimmed.slice(7) : trimmed;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(v4Mapped)) {
    return v4Mapped;
  }
  if (v4Mapped.includes(":")) {
    const cleanV6 = v4Mapped.split("%")[0] ?? v4Mapped;
    const segments = cleanV6.split(":").filter((_, i, arr) => i < 4 || arr.length <= 4);
    return segments.slice(0, 4).join(":") || "unknown";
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

export function fingerprintSharedNetworkClient(
  request: Request,
  options?: { recaptchaVerified?: boolean },
): string {
  const ip = getClientIp(request);
  if (!options?.recaptchaVerified) {
    return fingerprintClient(ip);
  }
  const ua = (request.headers.get("user-agent") ?? "").trim().slice(0, 180);
  const chUa = (request.headers.get("sec-ch-ua-platform") ?? "").trim().slice(0, 40);
  const lang = (request.headers.get("accept-language") ?? "").trim().slice(0, 40);
  if (!ua && !chUa) {
    return fingerprintClient(ip);
  }
  const secret = resolveHmacSecret();
  const deviceDigest = createHmac("sha256", secret)
    .update(`${ua}|${chUa}|${lang}`)
    .digest();
  const slot = deviceDigest[0]! % SHARED_WIFI_MAX_SLOTS;
  return createHmac("sha256", secret)
    .update(`${ip}#slot:${slot}`)
    .digest("hex");
}

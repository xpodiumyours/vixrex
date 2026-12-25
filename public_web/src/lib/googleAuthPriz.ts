import { GoogleAuth, OAuth2Client } from "google-auth-library";

const TOKEN_REFRESH_SAFETY_MS = 5 * 60 * 1_000;

export interface GoogleServiceAccountKey {
  client_email: string;
  private_key: string;
  token_uri?: string;
  [key: string]: unknown;
}

export interface GoogleAccessTokenSonucu {
  accessToken: string;
  developerEmail?: string;
}

interface OnbellekGirdisi {
  accessToken: string;
  expiresAtMs: number;
}

const tokenOnbellegi = new Map<string, OnbellekGirdisi>();

export function resetGoogleAuthCacheForTests(): void {
  tokenOnbellegi.clear();
}

function temizMetin(deger: unknown): string {
  return typeof deger === "string" ? deger.trim() : "";
}

export function parseGoogleServiceAccountJson(raw: string): GoogleServiceAccountKey | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const decoded = trimmed.startsWith("{")
      ? trimmed
      : Buffer.from(trimmed, "base64").toString("utf8");
    const parsed = JSON.parse(decoded) as Record<string, unknown>;
    const clientEmail = temizMetin(parsed.client_email);
    const privateKey = temizMetin(parsed.private_key).replace(/\\n/g, "\n");
    const tokenUriRaw = temizMetin(parsed.token_uri);
    const tokenUri = /^https:\/\//i.test(tokenUriRaw) ? tokenUriRaw : "https://oauth2.googleapis.com/token";
    if (!clientEmail || !privateKey.includes("PRIVATE KEY")) return null;
    return {
      ...(parsed as GoogleServiceAccountKey),
      client_email: clientEmail,
      private_key: privateKey,
      token_uri: tokenUri,
    };
  } catch {
    return null;
  }
}

function onbellektenOku(cacheKey: string): string | null {
  const kayit = tokenOnbellegi.get(cacheKey);
  if (!kayit) return null;
  if (Date.now() + TOKEN_REFRESH_SAFETY_MS >= kayit.expiresAtMs) {
    tokenOnbellegi.delete(cacheKey);
    return null;
  }
  return kayit.accessToken;
}

function onbellegeYaz(cacheKey: string, accessToken: string, expiresAtMs?: number | null): void {
  const sonKullanma =
    typeof expiresAtMs === "number" && Number.isFinite(expiresAtMs) && expiresAtMs > Date.now() + 60_000
      ? expiresAtMs
      : Date.now() + 55 * 60 * 1_000;
  tokenOnbellegi.set(cacheKey, { accessToken, expiresAtMs: sonKullanma });
}



async function serviceAccountTokenAl(
  sa: GoogleServiceAccountKey,
  scope: string,
): Promise<{ accessToken: string; expiresAtMs: number } | null> {
  const cacheKey = `sa:${sa.client_email}:${scope}`;
  const onbellek = onbellektenOku(cacheKey);
  if (onbellek) return { accessToken: onbellek, expiresAtMs: Date.now() + 55 * 60 * 1_000 };
  try {
    const auth = new GoogleAuth({
      credentials: sa as Record<string, unknown>,
      scopes: [scope],
    });
    const client = await auth.getClient();
    const sonuc = await client.getAccessToken();
    const token = temizMetin(sonuc?.token);
    if (!token) return null;
    const expiryDate =
      typeof (client as { credentials?: { expiry_date?: unknown } }).credentials?.expiry_date === "number"
        ? ((client as { credentials?: { expiry_date?: number } }).credentials?.expiry_date ?? null)
        : null;
    const expiresAtMs = expiryDate && expiryDate > Date.now() + 60_000 ? expiryDate : Date.now() + 55 * 60 * 1_000;
    onbellegeYaz(cacheKey, token, expiresAtMs);
    return { accessToken: token, expiresAtMs };
  } catch {
    console.error("google_auth_sa_basarisiz");
    return null;
  }
}

async function refreshTokenAl(args: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ accessToken: string; expiresAtMs: number } | null> {
  const cacheKey = `rt:${args.clientId}:${args.refreshToken.slice(0, 12)}`;
  const onbellek = onbellektenOku(cacheKey);
  if (onbellek) return { accessToken: onbellek, expiresAtMs: Date.now() + 55 * 60 * 1_000 };
  try {
    const client = new OAuth2Client({
      clientId: args.clientId,
      clientSecret: args.clientSecret,
      transporterOptions: {
        fetchImplementation: (input, init) => globalThis.fetch(input, init),
      },
    });
    client.setCredentials({ refresh_token: args.refreshToken });
    const sonuc = await client.getAccessToken();
    const token = temizMetin(sonuc?.token);
    if (!token) return null;
    const expiryDate =
      typeof (client as { credentials?: { expiry_date?: unknown } }).credentials?.expiry_date === "number"
        ? ((client as { credentials?: { expiry_date?: number } }).credentials?.expiry_date ?? null)
        : null;
    const expiresAtMs = expiryDate && expiryDate > Date.now() + 60_000 ? expiryDate : Date.now() + 55 * 60 * 1_000;
    onbellegeYaz(cacheKey, token, expiresAtMs);
    return { accessToken: token, expiresAtMs };
  } catch {
    console.error("google_auth_refresh_basarisiz");
    return null;
  }
}

export async function resolveGoogleAccessTokenFromEnv(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
  options: {
    scope: string;
    serviceAccountJsonEnvNames?: string[];
    refreshTokenEnvName?: string;
    clientIdEnvName?: string;
    clientSecretEnvName?: string;
    directTokenEnvName?: string;
    developerEmailEnvName?: string;
    timeoutMs?: number;
  },
): Promise<GoogleAccessTokenSonucu | null> {
  const scope = temizMetin(options.scope);
  if (!scope) return null;
  const saEnvNames =
    options.serviceAccountJsonEnvNames && options.serviceAccountJsonEnvNames.length > 0
      ? options.serviceAccountJsonEnvNames
      : ["GOOGLE_SERVICE_ACCOUNT_JSON"];

  for (const envName of saEnvNames) {
    const saRaw = temizMetin(env[envName]);
    if (!saRaw) continue;
    const sa = parseGoogleServiceAccountJson(saRaw);
    if (!sa) continue;
    const sonuc = await serviceAccountTokenAl(sa, scope);
    if (sonuc?.accessToken) {
      const developerEmail =
        temizMetin(options.developerEmailEnvName ? env[options.developerEmailEnvName] : "") || sa.client_email;
      return { accessToken: sonuc.accessToken, developerEmail: developerEmail || undefined };
    }
  }

  const refreshToken = temizMetin(options.refreshTokenEnvName ? env[options.refreshTokenEnvName] : "");
  const clientId = temizMetin(options.clientIdEnvName ? env[options.clientIdEnvName] : "");
  const clientSecret = temizMetin(options.clientSecretEnvName ? env[options.clientSecretEnvName] : "");
  if (refreshToken && clientId && clientSecret) {
    const sonuc = await refreshTokenAl({ refreshToken, clientId, clientSecret });
    if (sonuc?.accessToken) {
      const developerEmail = temizMetin(options.developerEmailEnvName ? env[options.developerEmailEnvName] : "") || undefined;
      return { accessToken: sonuc.accessToken, developerEmail };
    }
  }

  const directToken = temizMetin(options.directTokenEnvName ? env[options.directTokenEnvName] : "");
  if (directToken) {
    const developerEmail = temizMetin(options.developerEmailEnvName ? env[options.developerEmailEnvName] : "") || undefined;
    return { accessToken: directToken, developerEmail };
  }

  return null;
}

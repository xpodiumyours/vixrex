import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const googleAuthMock = vi.hoisted(() => ({
  getAccessToken: vi.fn(),
  GoogleAuthCtor: vi.fn(),
  OAuth2ClientCtor: vi.fn(),
  setCredentials: vi.fn(),
}));

vi.mock("google-auth-library", () => ({
  GoogleAuth: class {
    constructor(opts: unknown) {
      googleAuthMock.GoogleAuthCtor(opts);
    }
    async getClient() {
      return {
        getAccessToken: googleAuthMock.getAccessToken,
        credentials: { expiry_date: Date.now() + 3600_000 },
      };
    }
  },
  OAuth2Client: class {
    credentials: { expiry_date?: number } = { expiry_date: Date.now() + 3600_000 };
    constructor(...args: unknown[]) {
      googleAuthMock.OAuth2ClientCtor(...args);
    }
    setCredentials(value: unknown) {
      googleAuthMock.setCredentials(value);
    }
    async getAccessToken() {
      return googleAuthMock.getAccessToken();
    }
  },
}));

import {
  parseGoogleServiceAccountJson,
  resetGoogleAuthCacheForTests,
  resolveGoogleAccessTokenFromEnv,
} from "../src/lib/googleAuthPriz";

function createTestPrivateKey(): string {
  return generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  }).privateKey;
}

describe("googleAuthPriz", () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    resetGoogleAuthCacheForTests();
    googleAuthMock.getAccessToken.mockReset();
    googleAuthMock.GoogleAuthCtor.mockReset();
    googleAuthMock.OAuth2ClientCtor.mockReset();
    googleAuthMock.setCredentials.mockReset();
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("service account json parse eder ve gecersiz veriyi reddeder", () => {
    const testKey = createTestPrivateKey();
    const gecerli = JSON.stringify({
      client_email: "svc@example.iam.gserviceaccount.com",
      private_key: testKey.replace(/\n/g, "\\n"),
      token_uri: "https://oauth2.googleapis.com/token",
    });
    const parsed = parseGoogleServiceAccountJson(gecerli);
    expect(parsed?.client_email).toBe("svc@example.iam.gserviceaccount.com");
    expect(parsed?.private_key).toBe(testKey);
    expect(parseGoogleServiceAccountJson("")).toBeNull();
    expect(parseGoogleServiceAccountJson("{\"client_email\":\"x\"}")).toBeNull();
    expect(
      parseGoogleServiceAccountJson(
        JSON.stringify({
          client_email: "svc@example.iam.gserviceaccount.com",
          private_key: "gecersiz-anahtar-verisi",
        }),
      ),
    ).toBeNull();
  });

  it("service account env ile access token cozer", async () => {
    googleAuthMock.getAccessToken.mockResolvedValue({ token: "sa-token-1" });
    const testKey = createTestPrivateKey();
    const sonuc = await resolveGoogleAccessTokenFromEnv(
      {
        GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({
          client_email: "svc@example.iam.gserviceaccount.com",
          private_key: testKey,
        }),
      } as unknown as NodeJS.ProcessEnv,
      { scope: "https://www.googleapis.com/auth/content" },
    );
    expect(sonuc).toEqual({
      accessToken: "sa-token-1",
      developerEmail: "svc@example.iam.gserviceaccount.com",
    });
    expect(googleAuthMock.GoogleAuthCtor).toHaveBeenCalled();
  });

  it("direct token fallback ve eksik yapilandirma durumunu doner", async () => {
    const direct = await resolveGoogleAccessTokenFromEnv(
      { GOOGLE_DIRECT_TOKEN: "direct-1" } as unknown as NodeJS.ProcessEnv,
      {
        scope: "https://www.googleapis.com/auth/content",
        directTokenEnvName: "GOOGLE_DIRECT_TOKEN",
      },
    );
    expect(direct).toEqual({ accessToken: "direct-1", developerEmail: undefined });

    const yok = await resolveGoogleAccessTokenFromEnv({} as NodeJS.ProcessEnv, {
      scope: "https://www.googleapis.com/auth/content",
    });
    expect(yok).toBeNull();
  });

});

const VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify";
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const DEFAULT_MIN_SCORE = 0.5;

export interface RecaptchaVerifyResult {
  success: boolean;
  score?: number;
  action?: string;
  error?: string;
  errorCodes?: string[];
}

interface GoogleRecaptchaResponse {
  success?: boolean;
  score?: number;
  action?: string;
  "error-codes"?: string[];
}

interface TurnstileVerifyResponse {
  success?: boolean;
  action?: string;
  "error-codes"?: string[];
}

export async function verifyRecaptchaToken(
  token: string,
  expectedAction: string,
  options: { minScore?: number } = {}
): Promise<RecaptchaVerifyResult> {
  const secretKey = process.env.RECAPTCHA_SECRET_KEY?.trim();
  if (!secretKey) {
    return { success: false, error: "reCAPTCHA secret key not configured" };
  }

  const trimmedToken = token.trim();
  const trimmedAction = expectedAction.trim();
  if (!trimmedToken || !trimmedAction) {
    return { success: false, error: "Token and action are required" };
  }

  const minScore = options.minScore ?? DEFAULT_MIN_SCORE;

  let data: GoogleRecaptchaResponse;
  try {
    const params = new URLSearchParams({
      secret: secretKey,
      response: trimmedToken,
    });
    const response = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
    });
    if (!response.ok) {
      throw new Error(`Google verification request failed: ${response.status}`);
    }
    data = (await response.json()) as GoogleRecaptchaResponse;
  } catch (error) {
    console.error("[reCAPTCHA] Verify error:", error);
    return { success: false, error: "Internal server error" };
  }

  if (!data.success) {
    return {
      success: false,
      error: "reCAPTCHA verification failed",
      errorCodes: data["error-codes"],
    };
  }

  if (data.action !== trimmedAction) {
    return { success: false, error: "Action mismatch" };
  }

  if (typeof data.score !== "number" || data.score < minScore) {
    return { success: false, error: "Score too low", score: data.score };
  }

  return { success: true, score: data.score, action: data.action };
}

export async function verifyTurnstileToken(
  token: string,
  options: { expectedAction?: string } = {}
): Promise<RecaptchaVerifyResult> {
  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secretKey) {
    return { success: false, error: "Turnstile secret key not configured" };
  }
  const trimmedToken = token.trim();
  if (!trimmedToken) {
    return { success: false, error: "Token and action are required" };
  }

  let data: TurnstileVerifyResponse;
  try {
    const params = new URLSearchParams({
      secret: secretKey,
      response: trimmedToken,
    });
    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Turnstile verification request failed: ${response.status}`);
    }
    data = (await response.json()) as TurnstileVerifyResponse;
  } catch (error) {
    console.error("[Turnstile] Verify error:", error);
    return { success: false, error: "Internal server error" };
  }

  if (!data.success) {
    return {
      success: false,
      error: "Turnstile verification failed",
      errorCodes: data["error-codes"],
    };
  }

  const expectedAction = options.expectedAction?.trim();
  if (expectedAction && data.action && data.action !== expectedAction) {
    return { success: false, error: "Action mismatch", action: data.action };
  }

  return { success: true, action: data.action };
}

export async function verifyBotToken(
  token: string,
  action: string,
  options: { minScore?: number } = {}
): Promise<RecaptchaVerifyResult> {
  const trimmedToken = token.trim();
  const trimmedAction = action.trim();
  if (!trimmedToken || !trimmedAction) {
    return { success: false, error: "Token and action are required" };
  }

  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const recaptchaSecret = process.env.RECAPTCHA_SECRET_KEY?.trim();

  if (turnstileSiteKey) {
    return verifyTurnstileToken(trimmedToken, { expectedAction: trimmedAction });
  }

  if (recaptchaSecret) {
    return verifyRecaptchaToken(trimmedToken, trimmedAction, options);
  }

  if (turnstileSecret) {
    return verifyTurnstileToken(trimmedToken, { expectedAction: trimmedAction });
  }

  return verifyRecaptchaToken(trimmedToken, trimmedAction, options);
}

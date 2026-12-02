export const VARSAYILAN_PRIZ_ADRESI = "https://openrouter.ai/api/v1/chat/completions";
export const GEMINI_INTERACTIONS_REVIZYON = "2026-05-20";

export function geminiFaturaModeli(): string {
  return (process.env.GEMINI_FATURA_MODEL || "").trim() || "gemini-4-hydrogen";
}

export function geminiInteractionsAdresi(interactionId?: string): string {
  const temel = "https://generativelanguage.googleapis.com/v1beta/interactions";
  const temizId = typeof interactionId === "string" ? interactionId.trim() : "";
  return temizId ? `${temel}/${encodeURIComponent(temizId)}` : temel;
}

export function geminiPrizAdresi(): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${geminiFaturaModeli()}:generateContent`;
}

export function geminiPrizAnahtari(): string {
  return (process.env.GEMINI_API_KEY || "").trim() || (process.env.GOOGLE_API_KEY || "").trim();
}

export function openRouterPrizAnahtari(): string {
  return (process.env.FATURA_PRIZ_API_KEY || "").trim() || (process.env.OPENROUTER_API_KEY || "").trim();
}

export function geminiPrizAktifMi(): boolean {
  const geminiKey = geminiPrizAnahtari();
  if (!geminiKey) return false;
  const acikAdres = (process.env.FATURA_PRIZ_URL || "").trim();
  if (!acikAdres) return true;
  return acikAdres.includes("generativelanguage.googleapis.com");
}

function keyParametresizUrl(adres: string): string {
  try {
    const u = new URL(adres);
    u.searchParams.delete("key");
    return u.toString();
  } catch {
    return adres.replace(/([?&])key=[^&#]*(?:&|$)/gi, "$1").replace(/[?&]$/, "");
  }
}

export function faturaPrizAdresi(): string {
  const acikAdres = (process.env.FATURA_PRIZ_URL || "").trim();
  if (geminiPrizAktifMi()) {
    if (acikAdres.includes("generativelanguage.googleapis.com")) {
      return keyParametresizUrl(acikAdres);
    }
    return geminiPrizAdresi();
  }
  if (acikAdres) return keyParametresizUrl(acikAdres);
  const temelAdres = (process.env.OPENROUTER_BASE_URL || "").trim().replace(/\/+$/, "");
  if (temelAdres) {
    return temelAdres.endsWith("/chat/completions") ? temelAdres : `${temelAdres}/chat/completions`;
  }
  return VARSAYILAN_PRIZ_ADRESI;
}

export function faturaPrizAnahtari(): string {
  if (geminiPrizAktifMi()) {
    return geminiPrizAnahtari();
  }
  const orKey = openRouterPrizAnahtari();
  if (orKey) return orKey;
  return geminiPrizAnahtari();
}

export function faturaPrizZamanSiniri(): number {
  const deger = Number(process.env.OPENROUTER_FATURA_TIMEOUT_MS ?? 240_000);
  return Number.isFinite(deger) && deger >= 30_000 && deger <= 900_000 ? deger : 240_000;
}

export function faturaPrizBasliklari(anahtar: string): Record<string, string> {
  if (geminiPrizAktifMi()) {
    return {
      "Content-Type": "application/json",
      "x-goog-api-key": anahtar,
    };
  }
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${anahtar}`,
    "HTTP-Referer": "https://vixrex.com",
    "X-Title": "Vixrex Fatura",
  };
}

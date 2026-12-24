export const GEMINI_INTERACTIONS_REVIZYON = "2026-05-20";

const ENGEL_KATMANLARI = new Set(["free", "unpaid", "ucretsiz", "deneme", "trial"]);

export function geminiFaturaModeli(): string {
  return (process.env.GEMINI_FATURA_MODEL || "").trim() || "gemini-4-hydrogen";
}

export function geminiKararModeli(): string {
  return (process.env.GEMINI_KARAR_MODEL || "").trim() || "gemini-decision-2";
}

export function geminiInteractionsAdresi(interactionId?: string): string {
  const temel = "https://generativelanguage.googleapis.com/v1/interactions";
  const temizId = typeof interactionId === "string" ? interactionId.trim() : "";
  return temizId ? `${temel}/${encodeURIComponent(temizId)}` : temel;
}

export function geminiPrizAnahtari(): string {
  return (process.env.GEMINI_API_KEY || "").trim() || (process.env.GOOGLE_API_KEY || "").trim();
}

export function geminiPrizAktifMi(): boolean {
  return Boolean(geminiPrizAnahtari());
}

export function faturaPaidTierUygunMu(): boolean {
  const katman = (process.env.GEMINI_API_TIER || process.env.GOOGLE_GENAI_TIER || "").trim().toLowerCase();
  if (!katman) return true;
  return !ENGEL_KATMANLARI.has(katman);
}

export function faturaPrizAnahtari(): string {
  if (!faturaPaidTierUygunMu()) return "";
  return geminiPrizAnahtari();
}

export function faturaPrizZamanSiniri(): number {
  const deger = Number(process.env.GEMINI_FATURA_TIMEOUT_MS ?? 30_000);
  return Number.isFinite(deger) && deger >= 10_000 && deger <= 300_000 ? deger : 30_000;
}

export function faturaSiteHaritasiAktifMi(): boolean {
  return process.env.GEMINI_FATURA_SITEMAP_AKTIF?.trim() !== "0";
}

export function faturaYedekAramaAktifMi(): boolean {
  return process.env.GEMINI_FATURA_YEDEK_ARAMA_AKTIF?.trim() === "1";
}

export const GEMINI_INTERACTIONS_REVIZYON = "2026-05-20";
export const GOOGLE_ARAMA_SORGU_BIRIM_USD = 0.014;

export const GEMINI_TOKEN_TARIFELERI: ReadonlyArray<readonly [string, number, number, number]> = [
  ["gemini-4-carbon", 4.0, 0.2, 20.0], ["gemini-4-argon", 4.0, 0.2, 20.0],
  ["gemini-4-hydrogen", 1.5, 0.075, 7.5], ["gemini-4", 1.5, 0.075, 7.5],
  ["gemini-3.5-flash-lite", 0.3, 0.03, 2.5], ["gemini-3.1-flash-lite", 0.25, 0.025, 1.5],
  ["gemini-3-flash-lite", 0.25, 0.025, 1.5], ["gemini-3.8-flash", 0.75, 0.0375, 3.75],
  ["gemini-3.7-flash", 0.75, 0.0375, 3.75], ["gemini-3.6-flash", 0.75, 0.0375, 3.75],
  ["gemini-3.5-flash", 1.5, 0.15, 9.0], ["gemini-3.1-pro", 2.0, 0.2, 12.0],
  ["gemini-3-pro", 2.0, 0.2, 12.0], ["gemini-3", 0.5, 0.05, 3.0],
];

export function geminiTahminiTokenMaliyeti(
  model: string,
  tokenlar: { faturalananGirdiToken: number; onbellekGirdiToken: number; ciktiToken: number; akilToken: number; toplamToken: number },
): number | null {
  const temiz = model.trim().toLowerCase().replace(/^models\//, "");
  const tarife = temiz ? GEMINI_TOKEN_TARIFELERI.find(([onek]) => temiz.startsWith(onek)) : undefined;
  if (!tarife || tokenlar.toplamToken <= 0) return null;
  const toplamGirdi = Math.max(0, tokenlar.faturalananGirdiToken);
  const etkinOnbellek = Math.min(Math.max(0, tokenlar.onbellekGirdiToken), toplamGirdi);
  const standartGirdi = Math.max(0, toplamGirdi - etkinOnbellek);
  const ciktiVeAkil = Math.max(0, tokenlar.ciktiToken) + Math.max(0, tokenlar.akilToken);
  return Number(((standartGirdi * tarife[1] + etkinOnbellek * tarife[2] + ciktiVeAkil * tarife[3]) / 1_000_000).toFixed(6));
}

export function geminiFaturaModeli(): string { return (process.env.GEMINI_FATURA_MODEL || "").trim() || "gemini-4-hydrogen"; }
export function geminiKararModeli(): string { return (process.env.GEMINI_KARAR_MODEL || "").trim() || "gemini-decision-1"; }
export function geminiInteractionsAdresi(interactionId?: string): string {
  const temel = "https://generativelanguage.googleapis.com/v1beta/interactions";
  const temizId = typeof interactionId === "string" ? interactionId.trim() : "";
  return temizId ? `${temel}/${encodeURIComponent(temizId)}` : temel;
}
export function geminiPrizAnahtari(): string { return (process.env.GEMINI_API_KEY || "").trim() || (process.env.GOOGLE_API_KEY || "").trim(); }
export function geminiPrizAktifMi(): boolean { return Boolean(geminiPrizAnahtari()); }
export function faturaPrizAnahtari(): string { return geminiPrizAnahtari(); }
export function faturaPrizZamanSiniri(): number {
  const deger = Number(process.env.GEMINI_FATURA_TIMEOUT_MS ?? 30_000);
  return Number.isFinite(deger) && deger >= 10_000 && deger <= 300_000 ? deger : 30_000;
}
export function faturaSiteHaritasiAktifMi(): boolean { return process.env.GEMINI_FATURA_SITEMAP_AKTIF?.trim() !== "0"; }
export function faturaYedekAramaAktifMi(): boolean { return process.env.GEMINI_FATURA_YEDEK_ARAMA_AKTIF?.trim() === "1"; }
export function faturaSatirTavaniKesmeAktifMi(): boolean { return process.env.GEMINI_FATURA_SATIR_TAVANI_AKTIF?.trim() !== "0"; }
export function misafirYapayZekaAktifMi(): boolean { return process.env.NEXT_PUBLIC_MISAFIR_AI_AKTIF?.trim() === "1"; }

export function normalizeAddressDisplay(address: string | null | undefined): string | null {
  if (!address) return null;
  const cleaned = address
    .replace(/\bMahallesi\s+Mah\.?\b/gi, "Mahallesi")
    .replace(/\bMah\.?\s+Mahallesi\b/gi, "Mahallesi")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned || null;
}

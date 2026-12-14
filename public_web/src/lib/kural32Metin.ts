export function kural32MetinTemizle(metin: string): string {
  if (!metin) return "";
  return metin
    .replace(/\bTR\d{2}(?:\s?[0-9A-Z]{4}){5}\s?[0-9A-Z]{2}\b/gi, "")
    .replace(/\bTR\d{2}[0-9A-Z]{22,24}\b/gi, "")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "")
    .replace(/\b\d{10,11}\b/g, "")
    .replace(/(^|[\s,.;:(\[\-])%?\s*\d+(?:[.,]\d+)?\s*%?\s*(?:[oöOÖ]zel\s+|genel\s+|sat[iıIİ]r\s+)?[iİıI]skonto(?:\s+(?:oran[iıIİ]|tutar[iıIİ]))?(?=$|[\s,.;:)\]\-])/gi, "$1")
    .replace(/(^|[\s,.;:(\[\-])(?:[oöOÖ]zel\s+|genel\s+|sat[iıIİ]r\s+)?[iİıI]skonto(?:\s+(?:oran[iıIİ]|tutar[iıIİ]))?(?:\s*[:\-]?\s*%?\s*\d+(?:[.,]\d+)?\s*%?(?:\s*(?:tl|try|usd|eur|₺|\$|€))?)?(?=$|[\s,.;:)\]\-])/gi, "$1")
    .replace(/\b\d+\s*(?:g[uüUÜ]n|ay|y[iıIİ]l)\s+vade(?:li|si)?(?=$|[\s,.;:)\]\-])/gi, "")
    .replace(/(^|[\s,.;:(\[\-])(?:[oöOÖ]deme\s+)?vade(?:\s+(?:fark[iıIİ]|tarihi|g[uüUÜ]n[uüUÜ]|s[uüUÜ]resi)|si)?(?:\s*[:\-]?\s*\d+\s*(?:g[uüUÜ]n|ay|y[iıIİ]l)?)?(?=$|[\s,.;:)\]\-])/gi, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

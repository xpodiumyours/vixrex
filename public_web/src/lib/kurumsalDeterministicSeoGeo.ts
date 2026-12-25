import { normalizeProductVariants } from "@/lib/productRichData";
import { asistanGirdisiniKural32Temizle } from "@/lib/vixrexAsistanPriz";
import { vixrexNormalize } from "@/lib/vixrexNormalizer";

function temizle(deger: unknown): string {
  if (typeof deger !== "string") return "";
  return asistanGirdisiniKural32Temizle(deger).trim().replace(/\s+/g, " ");
}

export function jenerikUrunSeoDegeriMi(deger: unknown, urunAdi?: string): boolean {
  const metin = temizle(deger);
  if (!metin) return true;
  if (metin.length < 12) return true;
  if (/[{}\[\]<>]/.test(metin)) return true;
  const urun = temizle(urunAdi);
  if (!urun) return false;
  const metinNorm = vixrexNormalize(metin);
  const urunNorm = vixrexNormalize(urun);
  if (metinNorm === urunNorm) return true;
  if (metinNorm === `${urunNorm} - vixrex`) return true;
  return false;
}

export function urunSeoJenerikMi(params: {
  seoTitle: string | null | undefined;
  seoDescription: string | null | undefined;
  urunAdi: string;
  magazaAdi: string;
  ilceAdi: string;
}): boolean {
  const baslik = temizle(params.seoTitle);
  const aciklama = temizle(params.seoDescription);
  if (!baslik) return true;
  if (!aciklama) return true;
  const urunAdi = temizle(params.urunAdi);
  const magazaAdi = temizle(params.magazaAdi);
  const fallbackBaslik = temizle(`${urunAdi} - ${magazaAdi} | Vixrex`);
  if (vixrexNormalize(baslik) === vixrexNormalize(fallbackBaslik)) return true;
  const sablonBaslangic = temizle(`${magazaAdi} vitrindeki ${urunAdi}`);
  if (
    sablonBaslangic &&
    vixrexNormalize(aciklama).startsWith(vixrexNormalize(sablonBaslangic))
  ) {
    return true;
  }
  return jenerikUrunSeoDegeriMi(baslik, urunAdi) || jenerikUrunSeoDegeriMi(aciklama, urunAdi);
}

export function urunVaryantOzeti(variants: unknown): string | null {
  const liste = normalizeProductVariants(variants);
  if (liste.length === 0) return null;
  const parcalar: string[] = [];
  const gorulen = new Set<string>();
  for (const varyant of liste.slice(0, 3)) {
    for (const [anahtarHam, degerHam] of Object.entries(varyant.options)) {
      const anahtar = temizle(anahtarHam);
      const deger = temizle(degerHam);
      if (!anahtar || !deger) continue;
      const kilit = `${anahtar.toLocaleLowerCase("tr-TR")}=${deger.toLocaleLowerCase("tr-TR")}`;
      if (gorulen.has(kilit)) continue;
      gorulen.add(kilit);
      parcalar.push(`${anahtar}: ${deger}`);
      if (parcalar.length >= 3) break;
    }
    if (parcalar.length >= 3) break;
  }
  if (parcalar.length === 0) return null;
  return temizle(parcalar.join(", "));
}

export function magazaJsonLdMarkaRafiniZenginlestir(
  markaRafi: Array<{ marka: string; urunSayisi?: number }>,
  _publicUrl: string,
): { knowsAbout: string[]; makesOffer: { "@type": "OfferCatalog"; name: string; itemListElement: Array<{ "@type": "OfferCatalog"; name: string }> } } | null {
  const temizRaflar = (Array.isArray(markaRafi) ? markaRafi : [])
    .map((raf) => ({
      marka: temizle(raf?.marka),
      urunSayisi: Number.isFinite(raf?.urunSayisi) ? (raf.urunSayisi as number) : 0,
    }))
    .filter((raf) => raf.marka.length > 0)
    .slice(0, 20);
  if (temizRaflar.length === 0) return null;
  const gorulen = new Set<string>();
  const knowsAbout: string[] = [];
  for (const raf of temizRaflar) {
    const anahtar = vixrexNormalize(raf.marka);
    if (gorulen.has(anahtar)) continue;
    gorulen.add(anahtar);
    knowsAbout.push(raf.marka);
    if (knowsAbout.length >= 20) break;
  }
  const makesOffer = {
    "@type": "OfferCatalog" as const,
    name: "Mağaza Marka Rafı",
    itemListElement: knowsAbout.slice(0, 12).map((name) => ({
      "@type": "OfferCatalog" as const,
      name,
    })),
  };
  return { knowsAbout, makesOffer };
}

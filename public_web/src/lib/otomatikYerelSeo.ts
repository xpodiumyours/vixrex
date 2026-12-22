export interface MarkaRafiOgesi {
  marka: string;
  markaSlug: string;
  urunSayisi: number;
  ornekUrunSlug: string;
  ornekUrunAdi: string;
}

export function turkceSeoSlug(deger: string): string {
  return String(deger || "")
    .trim()
    .replace(/\u0130/g, "i").replace(/I/g, "i").replace(/\u011e/g, "g").replace(/\u00dc/g, "u").replace(/\u015e/g, "s").replace(/\u00d6/g, "o").replace(/\u00c7/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function dogrulanmisMarkaMi(p: {
  brand?: string | null;
  source_type?: string | null;
  fatura_kanit?: unknown;
}): boolean {
  const marka = String(p.brand || "").trim();
  if (!marka) return false;
  if (p.source_type === "invoice") return true;
  return Boolean(p.fatura_kanit);
}

export function vitrinMarkaRafiniCikar(
  products: Array<{
    id: string;
    slug: string;
    name: string;
    brand?: string | null;
    source_type?: string | null;
    fatura_kanit?: unknown;
    isVisible?: boolean;
    imageUrls?: string[] | null;
  }>,
): MarkaRafiOgesi[] {
  const harita = new Map<string, MarkaRafiOgesi>();
  for (const p of products) {
    const marka = String(p.brand || "").trim();
    if (!marka || !p.slug) continue;
    if (p.isVisible === false) continue;
    if (p.imageUrls !== undefined && (!Array.isArray(p.imageUrls) || p.imageUrls.length === 0)) continue;
    if (!dogrulanmisMarkaMi(p) && products.some((x) => dogrulanmisMarkaMi(x))) {
      continue;
    }
    const slug = turkceSeoSlug(marka);
    if (!slug) continue;
    const mevcut = harita.get(slug);
    if (mevcut) {
      mevcut.urunSayisi += 1;
    } else {
      harita.set(slug, {
        marka,
        markaSlug: slug,
        urunSayisi: 1,
        ornekUrunSlug: p.slug,
        ornekUrunAdi: p.name,
      });
    }
  }
  return Array.from(harita.values()).sort((a, b) => b.urunSayisi - a.urunSayisi);
}

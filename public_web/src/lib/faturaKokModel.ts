import type { ProductVariant } from "@/lib/productRichData";

const GENEL_BEDENLER = new Set(["standart", "tek beden", "tek", "standard", "one size", "onesize"]);
const AYIRICI_CHAR = /^[-_/\s.]$/;
const BASLIK_AYIRICI_RE = /[-–—/|,.\s]+$/;
const IZLEME_PARAMETRELERI = new Set(["fbclid", "gclid", "yclid", "mc_cid", "mc_eid", "ref", "srsltid"]);

function kanonikKaynakAnahtari(hamKaynak: string): string {
  const temiz = hamKaynak.trim();
  if (!temiz) return "";
  try {
    const url = new URL(temiz);
    if (url.protocol !== "https:" || url.username || url.password || url.port) {
      return karsilastirmaMetni(temiz);
    }
    const host = url.hostname.toLocaleLowerCase("tr-TR").replace(/^www\./, "").replace(/\.$/, "");
    if (!host || !host.includes(".")) return karsilastirmaMetni(temiz);
    const korunacak = [...url.searchParams.entries()]
      .filter(([k]) => {
        const kucuk = k.toLowerCase();
        return !kucuk.startsWith("utm_") && !IZLEME_PARAMETRELERI.has(kucuk);
      })
      .sort(([a], [b]) => a.localeCompare(b));
    const sorgu = korunacak.length ? `?${new URLSearchParams(korunacak).toString()}` : "";
    const yolHam = url.pathname.replace(/\/+$/, "");
    let yol = "/";
    if (yolHam) {
      try {
        yol = decodeURIComponent(yolHam).toLowerCase();
      } catch {
        yol = yolHam.toLowerCase();
      }
    }
    return `${host}${yol}${sorgu}`;
  } catch {
    return karsilastirmaMetni(temiz);
  }
}

function karsilastirmaMetni(deger: string): string {
  return deger
    .normalize("NFKC")
    .trim()
    .replace(/[IİıîÎ]/g, "i")
    .replace(/[Şş]/g, "s")
    .replace(/[Ğğ]/g, "g")
    .replace(/[ÜüÛû]/g, "u")
    .replace(/[Öö]/g, "o")
    .replace(/[Çç]/g, "c")
    .replace(/[Ââ]/g, "a")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function asciiSlug(deger: string): string {
  return karsilastirmaMetni(deger)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function bedenEkAdaylari(beden: string): string[] {
  const temiz = beden.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!temiz) return [];
  const adaylar: string[] = [temiz];
  const bitisik = temiz.replace(/\s+/g, "");
  if (bitisik && bitisik !== temiz) adaylar.push(bitisik);
  const yasEslesme = /^(\d+)\s*(?:ya[sş]|ay)(?:l[ıi]k)?$/iu.exec(temiz);
  if (yasEslesme?.[1]) adaylar.push(yasEslesme[1]);
  return [...new Set(adaylar)].sort((a, b) => b.length - a.length);
}

export function gecerliBedenMi(beden: string | null | undefined): boolean {
  const temiz = karsilastirmaMetni(String(beden ?? ""));
  return Boolean(temiz) && !GENEL_BEDENLER.has(temiz);
}

export function kokModelKoduCoz(modelKodu: string, beden: string): string {
  const model = (modelKodu ?? "").normalize("NFKC").trim();
  if (!model) return "";
  const adaylar = bedenEkAdaylari(beden ?? "");
  if (adaylar.length === 0) return model;
  const adayKume = new Set(adaylar.map((aday) => karsilastirmaMetni(aday)));

  for (let i = model.length - 1; i >= 1; i -= 1) {
    if (!AYIRICI_CHAR.test(model[i])) continue;
    const son = model.slice(i + 1).replace(/^[-_/\s.]+/, "");
    if (!son) continue;
    if (!adayKume.has(karsilastirmaMetni(son))) continue;
    const kok = model.slice(0, i).replace(/[-_/\s.]+$/, "").trim();
    if (kok) return kok;
  }
  return model;
}

export function bedensizTemizUrunAdi(ad: string, beden: string): string {
  const temizAd = (ad ?? "").normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!temizAd) return "";
  const adaylar = bedenEkAdaylari(beden ?? "");
  if (adaylar.length === 0) return temizAd;
  const adayKume = new Set(adaylar.map((aday) => karsilastirmaMetni(aday)));

  const parantezSonu = /^(.*)\(([^()]+)\)\s*$/.exec(temizAd);
  if (parantezSonu) {
    const ic = karsilastirmaMetni(parantezSonu[2]);
    if (adayKume.has(ic)) {
      const govde = parantezSonu[1].replace(BASLIK_AYIRICI_RE, "").trim();
      if (govde) return govde;
    }
  }

  for (let i = temizAd.length - 1; i >= 1; i -= 1) {
    if (!/[-–—/|.,\s]/.test(temizAd[i])) continue;
    const son = temizAd.slice(i + 1).trim();
    if (!son) continue;
    const normSon = karsilastirmaMetni(son);
    if (!adayKume.has(normSon)) continue;
    const govde = temizAd.slice(0, i).replace(BASLIK_AYIRICI_RE, "").trim();
    if (!govde) continue;
    if (normSon === "l" && /\b\d+$/.test(govde)) continue;
    return govde;
  }

  return temizAd;
}

export interface FaturaBedenSatirGirdisi {
  model?: string | null;
  ad?: string | null;
  varyant?: string | null;
  beden?: string | null;
  marka?: string | null;
  katalog?: {
    kaynakFirma?: string | null;
    marka?: string | null;
    resmiAd?: string | null;
    kaynak?: string | null;
    beden?: string | null;
    varyant?: string | null;
  } | null;
}

export function faturaBedenGrupAnahtari(satir: FaturaBedenSatirGirdisi): string | null {
  const beden = String(satir.beden || satir.katalog?.beden || "").trim();
  if (!gecerliBedenMi(beden)) return null;

  const hamMarka = String(satir.katalog?.kaynakFirma || satir.katalog?.marka || satir.marka || "").trim();
  const marka = karsilastirmaMetni(hamMarka);
  if (!marka) return null;

  const hamVaryant = String(satir.varyant || satir.katalog?.varyant || "").trim();
  const renk = karsilastirmaMetni(hamVaryant);

  const hamKaynak = String(satir.katalog?.kaynak || "").trim();
  const kanonikKaynak = hamKaynak ? kanonikKaynakAnahtari(hamKaynak) : "";

  const hamModel = String(satir.model || "").trim();
  const kokModel = hamModel ? karsilastirmaMetni(kokModelKoduCoz(hamModel, beden)).replace(/\s+/g, "") : "";

  const hamAd = String(satir.katalog?.resmiAd || satir.ad || "").trim();
  const temizAd = karsilastirmaMetni(bedensizTemizUrunAdi(hamAd, beden));

  if (kokModel) {
    if (kanonikKaynak) {
      return JSON.stringify(["m", marka, renk, "u", kanonikKaynak, kokModel]);
    }
    if (!temizAd) return null;
    return JSON.stringify(["m", marka, renk, "t", temizAd, kokModel]);
  }

  if (!temizAd) return null;
  if (kanonikKaynak) {
    return JSON.stringify(["a", marka, renk, "u", kanonikKaynak, temizAd]);
  }
  return JSON.stringify(["a", marka, renk, "t", temizAd]);
}

export function deterministikVaryantId(renk: string, beden: string): string {
  const renkSlug = asciiSlug(renk ?? "");
  const bedenSlug = asciiSlug(beden ?? "");
  const parcalar = [renkSlug, bedenSlug].filter(Boolean);
  if (parcalar.length === 0) return "iv-standart";
  return `iv-${parcalar.join("-")}`;
}

export function renkBedenImzasi(renk: string | null | undefined, beden: string | null | undefined): string {
  return `${karsilastirmaMetni(String(renk ?? ""))}|${karsilastirmaMetni(String(beden ?? ""))}`;
}

export function faturaVaryantiOlustur(args: {
  renk?: string | null;
  beden: string;
  model?: string | null;
  barkod?: string | null;
  stok?: number | null;
  satisFiyati?: number | null;
  gorseller?: string[];
}): ProductVariant {
  const renk = String(args.renk ?? "").trim();
  const beden = String(args.beden ?? "").trim();
  const model = String(args.model ?? "").trim();
  const barkod = String(args.barkod ?? "").trim();
  const gorseller = Array.isArray(args.gorseller) ? args.gorseller.filter(Boolean) : [];
  return {
    id: deterministikVaryantId(renk, beden),
    options: {
      ...(renk ? { color: renk } : {}),
      ...(beden ? { size: beden } : {}),
    },
    ...(model ? { sku: model } : {}),
    ...(barkod ? { barcode: barkod } : {}),
    ...(typeof args.stok === "number" && Number.isInteger(args.stok) && args.stok >= 0
      ? { stockQuantity: args.stok }
      : {}),
    ...(typeof args.satisFiyati === "number" && Number.isFinite(args.satisFiyati) && args.satisFiyati > 0
      ? { priceAmount: args.satisFiyati }
      : {}),
    ...(gorseller.length > 0 ? { imageUrls: gorseller } : {}),
  };
}

export function faturaVaryantlariniBirlestir(
  mevcutlar: readonly ProductVariant[],
  gelenler: readonly ProductVariant[],
): ProductVariant[] {
  const sonuc = mevcutlar.map((v) => ({
    ...v,
    options: { ...v.options },
    ...(v.imageUrls ? { imageUrls: [...v.imageUrls] } : {}),
  }));
  const indeksHaritasi = new Map<string, number>();
  sonuc.forEach((v, idx) => {
    const anahtar = renkBedenImzasi(v.options.color ?? v.options.renk, v.options.size ?? v.options.beden);
    if (anahtar !== "|") indeksHaritasi.set(anahtar, idx);
  });

  for (const gelen of gelenler) {
    const renk = gelen.options.color ?? gelen.options.renk ?? "";
    const beden = gelen.options.size ?? gelen.options.beden ?? "";
    const anahtar = renkBedenImzasi(renk, beden);
    const mevcutIndeks = anahtar !== "|" ? indeksHaritasi.get(anahtar) : undefined;
    if (mevcutIndeks === undefined) {
      const yeniId = gelen.id || deterministikVaryantId(renk, beden);
      const klon: ProductVariant = {
        ...gelen,
        id: yeniId,
        options: { ...gelen.options },
        ...(gelen.imageUrls ? { imageUrls: [...gelen.imageUrls] } : {}),
      };
      indeksHaritasi.set(anahtar, sonuc.length);
      sonuc.push(klon);
      continue;
    }

    const hedef = sonuc[mevcutIndeks];
    if (typeof gelen.stockQuantity === "number" && Number.isInteger(gelen.stockQuantity) && gelen.stockQuantity >= 0) {
      hedef.stockQuantity = (hedef.stockQuantity ?? 0) + gelen.stockQuantity;
    }
    if (!hedef.sku && gelen.sku) hedef.sku = gelen.sku;
    if (!hedef.barcode && gelen.barcode) hedef.barcode = gelen.barcode;
    if (typeof hedef.priceAmount !== "number" && typeof gelen.priceAmount === "number") {
      hedef.priceAmount = gelen.priceAmount;
    }
    if (gelen.imageUrls?.length) {
      hedef.imageUrls = [...new Set([...(hedef.imageUrls ?? []), ...gelen.imageUrls])];
    }
  }

  return sonuc;
}

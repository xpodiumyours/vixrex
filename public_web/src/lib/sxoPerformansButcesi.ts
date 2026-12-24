export type WebVitalAdi = "LCP" | "INP" | "CLS" | "FCP" | "TTFB";

export type WebVitalBirimi = "ms" | "skor";

export interface WebVitalEsigi {
  ad: WebVitalAdi;
  iyi: number;
  orta: number | null;
  birim: WebVitalBirimi;
}

export const WEB_VITAL_ESIKLERI: Record<WebVitalAdi, WebVitalEsigi> = {
  LCP: { ad: "LCP", iyi: 2500, orta: 4000, birim: "ms" },
  INP: { ad: "INP", iyi: 200, orta: 500, birim: "ms" },
  CLS: { ad: "CLS", iyi: 0.1, orta: 0.25, birim: "skor" },
  FCP: { ad: "FCP", iyi: 1800, orta: null, birim: "ms" },
  TTFB: { ad: "TTFB", iyi: 800, orta: null, birim: "ms" },
};

export type WebVitalSeviyesi = "iyi" | "orta" | "kotu" | "olculemedi";

export interface WebVitalDegerlendirmesi {
  ad: string;
  deger: number | null;
  seviye: WebVitalSeviyesi;
  esik: WebVitalEsigi | null;
}

export function degerlendirWebVitalMetrigi(metrik: {
  name: string;
  value: number;
}): WebVitalDegerlendirmesi {
  const ad = typeof metrik?.name === "string" ? metrik.name.trim().toUpperCase() : "";
  const esik =
    (WEB_VITAL_ESIKLERI as Record<string, WebVitalEsigi | undefined>)[ad] ?? null;
  const hamDeger = Number(metrik?.value);
  const deger = Number.isFinite(hamDeger) && hamDeger >= 0 ? hamDeger : null;
  if (!esik || deger === null) {
    return { ad, deger, seviye: "olculemedi", esik };
  }
  if (deger <= esik.iyi) return { ad, deger, seviye: "iyi", esik };
  if (esik.orta !== null && deger <= esik.orta) {
    return { ad, deger, seviye: "orta", esik };
  }
  return { ad, deger, seviye: "kotu", esik };
}

export function webVitalDegeriniYuvarla(
  ad: string,
  deger: number,
): { deger: number; birim: WebVitalBirimi } | null {
  const esik =
    (WEB_VITAL_ESIKLERI as Record<string, WebVitalEsigi | undefined>)[
      String(ad ?? "").trim().toUpperCase()
    ] ?? null;
  const sayi = Number(deger);
  if (!esik || !Number.isFinite(sayi) || sayi < 0) return null;
  if (esik.birim === "skor") {
    return { deger: Math.round(sayi * 1000) / 1000, birim: esik.birim };
  }
  return { deger: Math.round(sayi), birim: esik.birim };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UZUN_JETON_RE = /^[A-Za-z0-9_-]{24,}$/;
const TAM_SAYI_RE = /^\d{4,}$/;
const ONALTILIK_RE = /^[0-9a-f]{12,}$/i;

function segmentiMaskele(segment: string): string {
  const ham = segment.trim();
  if (!ham) return "";
  let sade = ham;
  try {
    sade = decodeURIComponent(ham);
  } catch {
    sade = ham;
  }
  if (sade.includes("@")) return "[eposta]";
  if (UUID_RE.test(sade) || TAM_SAYI_RE.test(sade) || ONALTILIK_RE.test(sade)) {
    return "[kimlik]";
  }
  if (sade.length > 30 || UZUN_JETON_RE.test(sade)) return "[jeton]";
  const guvenli = sade.replace(/[^A-Za-z0-9._~-]/g, "-").slice(0, 30);
  return guvenli || "[maskeli]";
}

function sayfaTipiniCoz(parcalar: string[]): string {
  const ilk = parcalar[0] ?? "";
  if (!ilk) return "ana_sayfa";
  if (ilk === "v") return parcalar[2] === "urun" ? "urun" : "vitrin";
  if (ilk === "app") return "panel";
  if (ilk === "blog" || ilk === "yazilar") return "blog";
  if (ilk === "kesfet") return "kesfet";
  return "kurumsal";
}

export function rotaSablonunuCoz(url: string | undefined): {
  rotaSablonu: string;
  sayfaTipi: string;
} {
  let yol = "/";
  try {
    const cozulen = new URL(String(url ?? "/"), "https://vixrex.local");
    yol = cozulen.pathname || "/";
  } catch {
    yol = "/";
  }
  const parcalar = yol.split("/").filter(Boolean);
  const sablon: string[] = [];
  for (const parca of parcalar) {
    const onceki = sablon[sablon.length - 1];
    if (onceki === "v") {
      sablon.push("[slug]");
    } else if (onceki === "urun") {
      sablon.push("[productSlug]");
    } else if (onceki === "yazilar") {
      sablon.push("[articleSlug]");
    } else {
      sablon.push(segmentiMaskele(parca));
    }
  }
  return {
    rotaSablonu: sablon.length > 0 ? `/${sablon.join("/")}` : "/",
    sayfaTipi: sayfaTipiniCoz(parcalar),
  };
}

export interface WebVitalGtagOlayi {
  olayAdi: string;
  parametreler: Record<string, string>;
}

export function bicimlendirWebVitalGtagOlayi(
  metrik: { name: string; value: number },
  sayfaUrl?: string,
): WebVitalGtagOlayi | null {
  const degerlendirme = degerlendirWebVitalMetrigi(metrik);
  if (degerlendirme.seviye === "olculemedi" || degerlendirme.deger === null) {
    return null;
  }
  const yuvarlanmis = webVitalDegeriniYuvarla(degerlendirme.ad, degerlendirme.deger);
  if (!yuvarlanmis) return null;
  const { rotaSablonu, sayfaTipi } = rotaSablonunuCoz(sayfaUrl);
  return {
    olayAdi: degerlendirme.ad,
    parametreler: {
      value: String(yuvarlanmis.deger),
      unit: yuvarlanmis.birim,
      metric_rating: degerlendirme.seviye,
      non_interaction: "true",
      page_type: sayfaTipi,
      route_template: rotaSablonu,
    },
  };
}

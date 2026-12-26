export type VitrinTemplateId = "1" | "2" | "3" | "4" | "5";

export type ProductCardSize = "kucuk" | "buyuk";

export interface VitrinTemplateOption {
  id: VitrinTemplateId;
  label: string;
  aciklama: string;
}

export interface ProductCardSizeOption {
  id: ProductCardSize;
  label: string;
  aciklama: string;
}

export interface StoreAppearance {
  vitrinTemplate: VitrinTemplateId;
  productCardSize: ProductCardSize;
}

export interface StoreAppearanceRow {
  vitrin_template?: unknown;
  product_card_size?: unknown;
  section_visibility?: unknown;
}

export const VITRIN_TEMPLATE_OPTIONS: readonly VitrinTemplateOption[] = [
  {
    id: "1",
    label: "Sol Sahne",
    aciklama: "Kapak görseli solda, mağaza bilgisi ve ürünler sağda akar.",
  },
  {
    id: "2",
    label: "Merkezi Vitrin",
    aciklama: "Kapak üstte ortalı durur, içerik altında dengeli akar.",
  },
  {
    id: "3",
    label: "Sinematik Tam Kapak",
    aciklama: "Kapak görseli ekranı kaplar, vitrin yazıları görselin üstünde durur.",
  },
  {
    id: "4",
    label: "Mimari Üst Şerit",
    aciklama: "Kapak ince bir üst şerit olarak durur, ürünler hemen altında başlar.",
  },
  {
    id: "5",
    label: "Geniş Butik",
    aciklama: "Geniş aralıklı, ferah ve bol boşluklu butik düzeni.",
  },
];

export const PRODUCT_CARD_SIZE_OPTIONS: readonly ProductCardSizeOption[] = [
  {
    id: "kucuk",
    label: "2'li Küçük Raf",
    aciklama: "Mobilde iki sütunlu küçük kartlar, daha çok ürün bir arada görünür.",
  },
  {
    id: "buyuk",
    label: "Büyük Vitrin Kartı",
    aciklama: "Mobilde tek sütunlu büyük kartlar, görsel ve fiyat daha baskın görünür.",
  },
];

const VITRIN_TEMPLATE_IDS: ReadonlySet<string> = new Set(["1", "2", "3", "4", "5"]);

export function normalizeVitrinTemplate(value: unknown): VitrinTemplateId {
  const metin =
    typeof value === "number"
      ? String(Math.trunc(value))
      : typeof value === "string"
        ? value.trim()
        : "";
  return VITRIN_TEMPLATE_IDS.has(metin) ? (metin as VitrinTemplateId) : "1";
}

export function normalizeProductCardSize(value: unknown): ProductCardSize {
  return typeof value === "string" && value.trim() === "buyuk" ? "buyuk" : "kucuk";
}

function bolumGorunumNesnesi(
  row: StoreAppearanceRow | null | undefined,
): Record<string, unknown> | null {
  const gorunum = row?.section_visibility;
  if (gorunum && typeof gorunum === "object" && !Array.isArray(gorunum)) {
    return gorunum as Record<string, unknown>;
  }
  if (typeof gorunum === "string" && gorunum.trim() !== "") {
    try {
      const cozulen: unknown = JSON.parse(gorunum);
      if (cozulen && typeof cozulen === "object" && !Array.isArray(cozulen)) {
        return cozulen as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function degerVarMi(ham: unknown): boolean {
  return ham !== null && ham !== undefined && !(typeof ham === "string" && ham.trim() === "");
}

function gecerliSablon(ham: unknown): VitrinTemplateId | null {
  const metin =
    typeof ham === "number"
      ? String(Math.trunc(ham))
      : typeof ham === "string"
        ? ham.trim()
        : "";
  return VITRIN_TEMPLATE_IDS.has(metin) ? (metin as VitrinTemplateId) : null;
}

function gecerliKartBoyutu(ham: unknown): ProductCardSize | null {
  if (typeof ham !== "string") return null;
  const metin = ham.trim();
  return metin === "buyuk" || metin === "kucuk" ? metin : null;
}

export function readStoreAppearance(
  row: StoreAppearanceRow | null | undefined,
): StoreAppearance {
  const bolum = bolumGorunumNesnesi(row);
  const hamSablon = row?.vitrin_template;
  const yedekSablon = gecerliSablon(bolum?.__vitrin_template);
  let vitrinTemplate: VitrinTemplateId;
  if (degerVarMi(hamSablon)) {
    const gecerli = gecerliSablon(hamSablon);
    if (!gecerli) {
      vitrinTemplate = "1";
    } else if (gecerli !== "1") {
      vitrinTemplate = gecerli;
    } else {
      vitrinTemplate = yedekSablon && yedekSablon !== "1" ? yedekSablon : "1";
    }
  } else {
    vitrinTemplate = yedekSablon ?? "1";
  }
  const hamBoyut = row?.product_card_size;
  const yedekBoyut = gecerliKartBoyutu(bolum?.__product_card_size);
  let productCardSize: ProductCardSize;
  if (degerVarMi(hamBoyut)) {
    const gecerli = gecerliKartBoyutu(hamBoyut);
    if (!gecerli) {
      productCardSize = "kucuk";
    } else if (gecerli !== "kucuk") {
      productCardSize = gecerli;
    } else {
      productCardSize = yedekBoyut && yedekBoyut !== "kucuk" ? yedekBoyut : "kucuk";
    }
  } else {
    productCardSize = yedekBoyut ?? "kucuk";
  }
  return { vitrinTemplate, productCardSize };
}

export interface OlusturmaGorunumKaydi {
  kolon: "vitrin_template" | "product_card_size";
  deger: string;
}

export function olusturmaGorunumKayitlari(
  row: StoreAppearanceRow | null | undefined,
): OlusturmaGorunumKaydi[] {
  const gorunum = readStoreAppearance(row);
  const taslak = (row ?? {}) as StoreAppearanceRow & Record<string, unknown>;
  const ustDuzeySablon = gecerliSablon(
    taslak.vitrinTemplate ?? taslak.vitrin_template,
  );
  const ustDuzeyBoyut = gecerliKartBoyutu(
    taslak.productCardSize ?? taslak.product_card_size,
  );
  return [
    {
      kolon: "vitrin_template",
      deger: ustDuzeySablon ?? gorunum.vitrinTemplate,
    },
    {
      kolon: "product_card_size",
      deger: ustDuzeyBoyut ?? gorunum.productCardSize,
    },
  ];
}

export interface SecimKayitSonucu {
  kaydedildi: boolean;
  hata: string;
}

export async function secimiKaydetVeyaGeriAl(
  kaydet: () => Promise<void>,
  geriAl: () => void,
): Promise<SecimKayitSonucu> {
  try {
    await kaydet();
    return { kaydedildi: true, hata: "" };
  } catch (error) {
    geriAl();
    return {
      kaydedildi: false,
      hata:
        error instanceof Error && error.message
          ? error.message
          : "Kaydedilemedi. Tekrar dene.",
    };
  }
}

export const VITRIN_GORUNUM_GUNCELLEME_OLAYI = "vixrex:vitrin-gorunum-guncellendi";

export interface VitrinGorunumGuncelleme {
  vitrinTemplate?: VitrinTemplateId;
  productCardSize?: ProductCardSize;
  heroImage?: string;
}

export function vitrinGorunumGuncellemeYayinla(detail: VitrinGorunumGuncelleme): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(VITRIN_GORUNUM_GUNCELLEME_OLAYI, { detail }));
}

export function vitrinGorunumGuncellemesiniDinle(
  handler: (detail: VitrinGorunumGuncelleme) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const dinleyici = (event: Event) => {
    const detail = (event as CustomEvent<VitrinGorunumGuncelleme>).detail;
    if (detail && typeof detail === "object") handler(detail);
  };
  window.addEventListener(VITRIN_GORUNUM_GUNCELLEME_OLAYI, dinleyici);
  return () => window.removeEventListener(VITRIN_GORUNUM_GUNCELLEME_OLAYI, dinleyici);
}

export interface HazirKapak {
  url: string;
  baslik: string;
}

export function kategoriKapaklariniCikar(yanit: unknown): HazirKapak[] {
  if (!yanit || typeof yanit !== "object") return [];
  const kapaklar = (yanit as { images?: { cover?: unknown } }).images?.cover;
  if (!Array.isArray(kapaklar)) return [];
  const gorulen = new Set<string>();
  const liste: HazirKapak[] = [];
  for (const kayit of kapaklar) {
    if (!kayit || typeof kayit !== "object") continue;
    const satir = kayit as { image_url?: unknown; title?: unknown };
    const url = typeof satir.image_url === "string" ? satir.image_url.trim() : "";
    if (!url || gorulen.has(url)) continue;
    gorulen.add(url);
    liste.push({
      url,
      baslik: typeof satir.title === "string" ? satir.title.trim() : "",
    });
  }
  return liste;
}

export interface AcikKapaliRozeti {
  goster: boolean;
  kapali: boolean;
}

export function acikKapaliRozetiHesapla(args: {
  status?: unknown;
  openStateSource?: unknown;
  workingHoursToday?: unknown;
  isClosed?: unknown;
}): AcikKapaliRozeti {
  const kaynak = typeof args.openStateSource === "string" ? args.openStateSource.trim() : "";
  const kelimeHam = String(args.status ?? "").trim().toLocaleLowerCase("tr-TR");
  const kelime = kelimeHam.startsWith("kapalı") || kelimeHam.startsWith("kapali")
    ? "kapali"
    : kelimeHam.startsWith("açık") || kelimeHam.startsWith("acik")
      ? "acik"
      : null;
  if (kaynak === "hours" && Boolean(args.workingHoursToday)) {
    return { goster: true, kapali: Boolean(args.isClosed) || kelime === "kapali" };
  }
  if (kelime && kaynak !== "fallback") {
    return { goster: true, kapali: kelime === "kapali" };
  }
  return { goster: false, kapali: false };
}

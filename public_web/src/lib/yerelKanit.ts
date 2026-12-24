import type { Metadata } from "next";
import { combineUniqueAddressParts } from "@/lib/vitrinCopy";
import { kural32GuvenliMetin, kural32TemizKonumMetni, resmiKaynakBilgisi } from "@/lib/productCardPresentation";
import { parseProductPriceNumber } from "@/lib/productPrice";
import { isLikelyUiScreenshotUrl, safeParseJson } from "@/lib/products";
import { normalizeProductMetadata, normalizeProductVariants } from "@/lib/productRichData";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { resolveWeekMap, toOpeningHoursLines } from "@/lib/workingHours";
import { turkceSeoSlug } from "@/lib/otomatikYerelSeo";
import { literalKacislariMetneDonustur } from "@/lib/sanitize";

export interface KurumsalMagazaKanitGirdisi {
  name?: string | null;
  slug?: string | null;
  is_demo?: boolean | null;
  address?: string | null;
  neighborhood_name?: string | null;
  district_name?: string | null;
  province_name?: string | null;
  whatsapp?: string | null;
  shelf_image_url?: string | null;
  logo_url?: string | null;
  working_hours?: unknown;
  kategori?: string | null;
  business_type?: string | null;
  description?: string | null;
  corporate_bio?: string | null;
  about_values?: unknown;
  faq_items?: unknown;
}

export interface KurumsalUrunKanitGirdisi {
  name?: string | null;
  description?: string | null;
  brand?: string | null;
  barcode?: string | null;
  price?: string | null;
  priceAmount?: number | null;
  currency?: string | null;
  stockStatus?: string | null;
  stockQuantity?: number | null;
  imageUrls?: unknown;
  variants?: unknown;
  metadata?: unknown;
  source?: string | null;
}

export interface UrunAeoYanitModeli {
  soruBasligi: string;
  ilkSatirYanit: string;
  ikinciSatirYanit: string;
  magazaAdi: string;
  acikAdres: string;
  konumEtiketi: string;
  perakendeFiyat: string;
  stokDurumuEtiketi: string;
  stoktaMi: boolean;
  calismaSaatleriOzeti: string;
  varyantEtiketleri: string[];
  esnafUrunNotu: string;
  ureticiKaynakAlanAdi: string;
  ureticiKaynakUrl: string;
  magazaRafFotografiMi: boolean;
  kurumsalBaglantilar: Array<{ href: string; etiket: string }>;
}

function temizMetin(deger: unknown): string {
  if (typeof deger !== "string") return "";
  return kural32GuvenliMetin(deger).replace(/\s+/g, " ").trim();
}

function temizKonum(deger: unknown): string {
  if (typeof deger !== "string") return "";
  return (kural32TemizKonumMetni(deger) ?? "").replace(/\s+/g, " ").trim();
}

export function gecerliHttpGorselMi(deger: unknown): boolean {
  if (typeof deger !== "string") return false;
  const temiz = deger.trim();
  if (!/^https?:\/\//i.test(temiz)) return false;
  if (isLikelyUiScreenshotUrl(temiz)) return false;
  try {
    const parsed = new URL(temiz);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function gecerliUrunGorselListesi(imageUrls: unknown): string[] {
  if (!Array.isArray(imageUrls)) return [];
  const tekil = new Set<string>();
  const sonuc: string[] = [];
  for (const ham of imageUrls) {
    if (typeof ham !== "string") continue;
    const temiz = ham.trim();
    if (!gecerliHttpGorselMi(temiz) || tekil.has(temiz)) continue;
    tekil.add(temiz);
    sonuc.push(temiz);
  }
  return sonuc;
}

function gecerliPerakendeFiyatSayisi(urun: KurumsalUrunKanitGirdisi): number | null {
  if (typeof urun.priceAmount === "number" && Number.isFinite(urun.priceAmount) && urun.priceAmount > 0) {
    return urun.priceAmount;
  }
  const hamMetin = typeof urun.price === "string" ? urun.price.trim() : "";
  if (!hamMetin || /al[iı]s\s*fiyat|toptan|maliyet|unit_price/i.test(hamMetin)) {
    return null;
  }
  const cozulmus = parseProductPriceNumber(hamMetin);
  return cozulmus !== null && cozulmus > 0 ? cozulmus : null;
}

export function bicimlendirPerakendeFiyat(tutar: number, currency?: string | null): string {
  const kod = String(currency ?? "TRY").trim().toUpperCase();
  const formatli = new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(tutar);
  if (!kod || kod === "TRY" || kod === "TL" || kod === "₺") {
    return `${formatli} ₺`;
  }
  if (kod === "EUR" || kod === "€") {
    return `${formatli} €`;
  }
  if (kod === "USD" || kod === "$") {
    return `${formatli} $`;
  }
  if (kod === "GBP" || kod === "£") {
    return `${formatli} £`;
  }
  return `${formatli} ${kod}`;
}

export function vitrinZorunluAltiAdimTamamMi(magaza: KurumsalMagazaKanitGirdisi | null | undefined): boolean {
  if (!magaza) return false;
  const ad = temizMetin(magaza.name);
  const kapakGorseli = gecerliHttpGorselMi(magaza.shelf_image_url);
  const whatsappRakam = String(magaza.whatsapp ?? "").replace(/[^0-9]/g, "");
  const adres = temizKonum(magaza.address);
  const il = temizKonum(magaza.province_name);
  const ilce = temizKonum(magaza.district_name);
  return (
    ad.length >= 2 &&
    kapakGorseli &&
    whatsappRakam.length >= 10 &&
    adres.length >= 3 &&
    il.length >= 2 &&
    ilce.length >= 2
  );
}

export function vitrinSayfasiIndekslenebilirMi(magaza: KurumsalMagazaKanitGirdisi | null | undefined): boolean {
  if (!magaza || magaza.is_demo === true) return false;
  if (isTestOrDenemeStore({ slug: magaza.slug ?? null, name: magaza.name ?? null })) return false;
  return vitrinZorunluAltiAdimTamamMi(magaza);
}

export function magazaOzelHakkimizdaDoluMu(magaza: KurumsalMagazaKanitGirdisi | null | undefined): boolean {
  if (!magaza) return false;
  const bio = temizMetin(literalKacislariMetneDonustur(String(magaza.corporate_bio ?? "")));
  if (bio.length >= 20) return true;
  const degerler = safeParseJson<{ title?: unknown; description?: unknown }>(magaza.about_values);
  return degerler.some(
    (oge) =>
      temizMetin(literalKacislariMetneDonustur(String(oge?.title ?? ""))).length >= 3 &&
      temizMetin(literalKacislariMetneDonustur(String(oge?.description ?? ""))).length >= 5,
  );
}

export function magazaOzelSssDoluMu(magaza: KurumsalMagazaKanitGirdisi | null | undefined): boolean {
  if (!magaza) return false;
  const sorular = safeParseJson<{ question?: unknown; answer?: unknown }>(magaza.faq_items);
  return sorular.some(
    (oge) =>
      temizMetin(literalKacislariMetneDonustur(String(oge?.question ?? ""))).length >= 5 &&
      temizMetin(literalKacislariMetneDonustur(String(oge?.answer ?? ""))).length >= 5,
  );
}

export function urunSayfasiIndekslenebilirMi(
  magaza: KurumsalMagazaKanitGirdisi | null | undefined,
  urun: KurumsalUrunKanitGirdisi | null | undefined,
): boolean {
  if (!vitrinSayfasiIndekslenebilirMi(magaza) || !urun) return false;
  const ad = temizMetin(urun.name);
  const gorselSayisi = gecerliUrunGorselListesi(urun.imageUrls).length;
  const fiyat = gecerliPerakendeFiyatSayisi(urun);
  return ad.length >= 2 && gorselSayisi > 0 && fiyat !== null;
}

export function kurumsalRobotsMeta(indekslenebilir: boolean): NonNullable<Metadata["robots"]> {
  if (!indekslenebilir) {
    return { index: false, follow: true };
  }
  return {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  };
}

function stoktaDurumuCoz(stockStatus?: string | null, stockQuantity?: number | null): boolean {
  if (typeof stockQuantity === "number" && Number.isFinite(stockQuantity) && stockQuantity <= 0) {
    return false;
  }
  const durum = String(stockStatus ?? "").trim().toLocaleLowerCase("tr-TR");
  if (!durum) return true;
  const tukendiKaliplari = ["tükendi", "tukendi", "stokta yok", "mevcut değil", "mevcut degil", "out of stock", "unavailable"];
  return !tukendiKaliplari.some((kalip) => durum.includes(kalip));
}

function varyantOzetiListesi(variants: unknown): string[] {
  const cozulmus = normalizeProductVariants(variants);
  const etiketler: string[] = [];
  const gorulen = new Set<string>();
  for (const varyant of cozulmus) {
    const parcalar = Object.values(varyant.options ?? {})
      .map((deger) => temizMetin(deger))
      .filter(Boolean);
    if (parcalar.length === 0) continue;
    const birlesik = parcalar.join(" / ");
    const anahtar = birlesik.toLocaleLowerCase("tr-TR");
    if (gorulen.has(anahtar)) continue;
    gorulen.add(anahtar);
    etiketler.push(birlesik);
    if (etiketler.length >= 6) break;
  }
  return etiketler;
}

export function urunAeoYanitModeliOlustur(args: {
  magaza: KurumsalMagazaKanitGirdisi;
  urun: KurumsalUrunKanitGirdisi;
  yayindakiYaziSayisi?: number;
}): UrunAeoYanitModeli {
  const { magaza, urun, yayindakiYaziSayisi = 0 } = args;
  const magazaAdi = temizMetin(magaza.name) || "Mağaza";
  const magazaSlug = String(magaza.slug ?? "").trim();
  const urunAdi = temizMetin(urun.name) || "Ürün";
  const marka = temizMetin(urun.brand);
  const markaVeUrun =
    marka && !urunAdi.toLocaleLowerCase("tr-TR").includes(marka.toLocaleLowerCase("tr-TR"))
      ? `${marka} ${urunAdi}`
      : urunAdi;

  const mahalle = temizKonum(magaza.neighborhood_name);
  const ilce = temizKonum(magaza.district_name);
  const il = temizKonum(magaza.province_name);
  const acikAdres = combineUniqueAddressParts(mahalle, magaza.address, ilce, il) || "";
  const konumEtiketi = combineUniqueAddressParts(mahalle, ilce, il) || ilce || il || "";

  const sayisalFiyat = gecerliPerakendeFiyatSayisi(urun);
  const perakendeFiyat =
    sayisalFiyat !== null ? bicimlendirPerakendeFiyat(sayisalFiyat, urun.currency) : "";

  const stoktaMi = stoktaDurumuCoz(urun.stockStatus, urun.stockQuantity);
  const stokDurumuEtiketi = stoktaMi ? "Mağaza rafında mevcut" : "Stok tükendi";

  const hafta = resolveWeekMap(null, magaza.working_hours as string | null | undefined);
  const calismaSatirlari = hafta ? toOpeningHoursLines(hafta) : [];
  const calismaSaatleriOzeti = calismaSatirlari.slice(0, 3).join(" · ");

  const soruBasligi = ilce
    ? `${markaVeUrun} ${ilce} içinde hangi mağazada bulunur?`
    : `${markaVeUrun} hangi fiziksel mağazada yerinde incelenebilir?`;

  const adresParantezi = acikAdres ? ` (${acikAdres})` : "";
  const fiyatIfadesi = perakendeFiyat ? ` ${perakendeFiyat} perakende raf fiyatıyla` : "";
  const stokIfadesi = stoktaMi
    ? "fiziksel mağaza rafında sunulmaktadır."
    : "listelenmekte olup güncel stok için mağazayla iletişime geçilmelidir.";

  const ilkSatirYanit = konumEtiketi
    ? `${markaVeUrun}, ${konumEtiketi} bölgesindeki ${magazaAdi}${adresParantezi} mağazasında${fiyatIfadesi} ${stokIfadesi}`
    : `${markaVeUrun}, ${magazaAdi}${adresParantezi} fiziksel mağazasında${fiyatIfadesi} ${stokIfadesi}`;

  const ikinciSatirYanit = stoktaMi
    ? "Kargo ve online ödeme adımı olmadan ürünü dükkânda yerinde görüp deneyebilir, mağaza rafında ayırtabilir veya WhatsApp üzerinden esnaftan anlık teyit alabilirsiniz."
    : "Bu mağazada kargo ve online ödeme uygulanmaz; benzer modeller veya yeni parti geliş tarihi için WhatsApp üzerinden doğrudan mağazaya ulaşabilirsiniz.";

  const hamAciklama = temizMetin(urun.description);
  const esnafUrunNotu =
    hamAciklama.length >= 18 &&
    hamAciklama.toLocaleLowerCase("tr-TR") !== urunAdi.toLocaleLowerCase("tr-TR")
      ? hamAciklama
      : "";

  const kaynak = resmiKaynakBilgisi(normalizeProductMetadata(urun.metadata));
  const gorseller = gecerliUrunGorselListesi(urun.imageUrls);
  const magazaRafFotografiMi =
    gorseller.length > 0 &&
    String(urun.source ?? "").trim().toLowerCase() !== "invoice" &&
    !gorseller[0]!.includes("/_shared/products/fatura/");

  const kurumsalBaglantilar: Array<{ href: string; etiket: string }> = [];
  if (magazaSlug) {
    kurumsalBaglantilar.push({
      href: `/v/${magazaSlug}`,
      etiket: `${magazaAdi} Vitrini`,
    });
    if (magazaOzelHakkimizdaDoluMu(magaza) || Boolean(temizMetin(magaza.description))) {
      kurumsalBaglantilar.push({
        href: `/v/${magazaSlug}/hakkimizda`,
        etiket: "Hakkımızda ve Mağaza Konumu",
      });
    }
    if (magazaOzelSssDoluMu(magaza)) {
      kurumsalBaglantilar.push({
        href: `/v/${magazaSlug}/sss`,
        etiket: "Mağaza Sıkça Sorulan Sorular",
      });
    }
    if (yayindakiYaziSayisi > 0) {
      kurumsalBaglantilar.push({
        href: `/v/${magazaSlug}/yazilar`,
        etiket: "Mağaza Rehber Yazıları",
      });
    }
  }

  const ilceSlug = ilce ? turkceSeoSlug(ilce) : "";
  const markaSlug = marka ? turkceSeoSlug(marka) : "";
  if (ilceSlug && markaSlug && String(urun.source ?? "").toLowerCase() === "invoice") {
    kurumsalBaglantilar.push({
      href: `/kesfet/yerel/${ilceSlug}/${markaSlug}`,
      etiket: `${ilce} ${marka} Satış Noktaları`,
    });
    kurumsalBaglantilar.push({
      href: `/kesfet/yerel/marka/${markaSlug}`,
      etiket: `${marka} Türkiye Mağaza İtibarı`,
    });
  }

  return {
    soruBasligi,
    ilkSatirYanit,
    ikinciSatirYanit,
    magazaAdi,
    acikAdres,
    konumEtiketi,
    perakendeFiyat,
    stokDurumuEtiketi,
    stoktaMi,
    calismaSaatleriOzeti,
    varyantEtiketleri: varyantOzetiListesi(urun.variants),
    esnafUrunNotu,
    ureticiKaynakAlanAdi: kaynak?.alanAdi ?? "",
    ureticiKaynakUrl: kaynak?.url ?? "",
    magazaRafFotografiMi,
    kurumsalBaglantilar,
  };
}

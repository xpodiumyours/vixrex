import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DogrulanmisSatir } from "@/lib/faturaUrunBaglantisi";
import type { HazirUrunGirdisi } from "@/lib/productIntake";
import { normalizeProductVariants } from "@/lib/productRichData";
import { yonetilenUrunGorseliMi } from "@/lib/productImagePolicy";
import { kaynakGorselleriniHazirla } from "@/lib/faturaGorsel";
import { faturaKatalogMetadatasi } from "@/lib/faturaUrunIcerigi";
import { kategoriBirlestir } from "@/lib/kategoriBirlesim";
import {
  gorselHakKaydiniRaporla,
  ureticiGorselAlanAdiCikar,
  ureticiIzinAnahtariOlustur,
  ureticiIzinOnbellegindenOku,
  ureticiIzinOnbellegineYaz,
  type GorselHakDurumu,
} from "@/lib/faturaGorselHakDenetimi";
import {
  ureticiGtinHavuzunaYaz,
  ureticiGtinHavuzundanOku,
} from "@/lib/ureticiGtinHavuzu";

const HASSAS_ALAN_ANAHTARLARI = new Set([
  "vergino",
  "vergi_no",
  "vkn",
  "tckn",
  "tc_kimlik_no",
  "tc_no",
  "ettn",
  "iban",
  "taxid",
  "tax_id",
  "tedarikcivergino",
  "suppliertaxid",
  "supplier_tax_id",
  "supplier_name",
  "suppliername",
  "supplier_address",
  "supplieraddress",
  "tedarikci",
  "tedarikci_adres",
  "tedarikciadres",
  "iskonto",
  "discount",
  "vade",
  "tevkifat",
  "dipnot",
  "cari_kodu",
  "carikodu",
  "musteri_no",
  "musterino",
  "irsaliye",
  "vergi_dairesi",
  "vergidairesi",
  "seri_no",
  "serino",
  "faturano",
  "fatura_no",
  "invoiceno",
  "invoice_no",
]);

function metinDegeri(deger: unknown): string {
  return typeof deger === "string" ? deger.trim() : "";
}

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

export function kural32UrunKoduTemizle(metin: string): string {
  if (!metin) return "";
  return metin
    .replace(/\bTR\d{2}(?:\s?[0-9A-Z]{4}){5}\s?[0-9A-Z]{2}\b/gi, "")
    .replace(/\bTR\d{2}[0-9A-Z]{22,24}\b/gi, "")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "")
    .replace(/(?:\b(?:vkn|tckn|verg[iıIİ]\s*(?:no|numaras[iıIİ])|tc\s*k[iıIİ]ml[iıIİ]k(?:\s*(?:no|numaras[iıIİ]))?)\b\s*[:#\-]?\s*)\d{10,11}\b/gi, "")
    .replace(/(^|[\s,.;:(\[\-])%?\s*\d+(?:[.,]\d+)?\s*%?\s*(?:[oöOÖ]zel\s+|genel\s+|sat[iıIİ]r\s+)?[iİıI]skonto(?:\s+(?:oran[iıIİ]|tutar[iıIİ]))?(?=$|[\s,.;:)\]\-])/gi, "$1")
    .replace(/(^|[\s,.;:(\[\-])(?:[oöOÖ]zel\s+|genel\s+|sat[iıIİ]r\s+)?[iİıI]skonto(?:\s+(?:oran[iıIİ]|tutar[iıIİ]))?(?:\s*[:\-]?\s*%?\s*\d+(?:[.,]\d+)?\s*%?(?:\s*(?:tl|try|usd|eur|₺|\$|€))?)?(?=$|[\s,.;:)\]\-])/gi, "$1")
    .replace(/\b\d+\s*(?:g[uüUÜ]n|ay|y[iıIİ]l)\s+vade(?:li|si)?(?=$|[\s,.;:)\]\-])/gi, "")
    .replace(/(^|[\s,.;:(\[\-])(?:[oöOÖ]deme\s+)?vade(?:\s+(?:fark[iıIİ]|tarihi|g[uüUÜ]n[uüUÜ]|s[uüUÜ]resi)|si)?(?:\s*[:\-]?\s*\d+\s*(?:g[uüUÜ]n|ay|y[iıIİ]l)?)?(?=$|[\s,.;:)\]\-])/gi, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function alanAdiCikar(deger: unknown): string {
  if (typeof deger !== "string") return "";
  const ham = deger.trim();
  if (!ham || /\s/.test(ham)) return "";
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(ham) && !/^https?:/i.test(ham)) return "";
  let url: URL;
  try {
    url = new URL(ham.includes("://") ? ham : `https://${ham}`);
  } catch {
    return "";
  }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return "";
  const host = url.hostname.toLocaleLowerCase("tr-TR").replace(/^www\./, "").replace(/\.$/, "");
  if (!host || !host.includes(".") || host === "localhost" || host.endsWith(".local")) return "";
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":")) return "";
  return host;
}

function googleIcYonlendirmeMi(host: string): boolean {
  return (
    host === "vertexaisearch.cloud.google.com" ||
    host.endsWith(".vertexaisearch.cloud.google.com")
  );
}

export function gecerliHttpsKaynakUrlMi(adayUrl: unknown): boolean {
  if (typeof adayUrl !== "string") return false;
  let url: URL;
  try {
    url = new URL(adayUrl.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  const host = alanAdiCikar(url.hostname);
  if (!host || googleIcYonlendirmeMi(host)) return false;
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname).toLowerCase();
  } catch {
    pathname = url.pathname.toLowerCase();
  }
  if (/\.(?:svg|ico)$/.test(pathname)) return false;
  return true;
}

const IZLEME_SORGU_ANAHTARLARI = new Set([
  "fbclid",
  "gclid",
  "yclid",
  "mc_cid",
  "mc_eid",
  "ref",
  "srsltid",
]);

export function kanonikUrunSayfasiUrl(
  adayUrl: unknown,
): { tamUrl: string; anahtar: string; alanAdi: string } | null {
  if (!gecerliHttpsKaynakUrlMi(adayUrl)) return null;
  const url = new URL(String(adayUrl).trim());
  url.hash = "";
  const korunacakParamlar = [...url.searchParams.entries()].filter(([k]) => {
    const kucuk = k.toLowerCase();
    return !kucuk.startsWith("utm_") && !IZLEME_SORGU_ANAHTARLARI.has(kucuk);
  });
  url.search = korunacakParamlar.length ? `?${new URLSearchParams(korunacakParamlar).toString()}` : "";
  const siraliParamlar = [...korunacakParamlar].sort(([a], [b]) => a.localeCompare(b));
  const kanonikSorgu = siraliParamlar.length ? `?${new URLSearchParams(siraliParamlar).toString()}` : "";
  const temizYol = url.pathname.replace(/\/+$/, "");
  if (!temizYol && !kanonikSorgu) return null;
  const alanAdi = alanAdiCikar(url.hostname);
  if (!alanAdi) return null;
  let normalizeYol: string;
  try {
    normalizeYol = temizYol ? decodeURIComponent(temizYol).toLowerCase() : "/";
  } catch {
    normalizeYol = temizYol ? temizYol.toLowerCase() : "/";
  }
  const anahtar = `${alanAdi}${normalizeYol}${kanonikSorgu}`;
  return { tamUrl: url.toString(), anahtar, alanAdi };
}

function hassasAnahtarMi(anahtar: string): boolean {
  const temiz = anahtar.toLocaleLowerCase("tr-TR").replace(/[^a-z0-9_]/g, "");
  return HASSAS_ALAN_ANAHTARLARI.has(temiz) || HASSAS_ALAN_ANAHTARLARI.has(temiz.replace(/_/g, ""));
}

function kural32DegerTemizle(deger: unknown, derinlik: number): unknown {
  if (derinlik > 6 || deger === null || typeof deger !== "object") return deger;
  if (Array.isArray(deger)) {
    return deger
      .filter((eleman) => {
        if (!eleman || typeof eleman !== "object" || Array.isArray(eleman)) return true;
        const kayit = eleman as Record<string, unknown>;
        return !hassasAnahtarMi(String(kayit.key ?? "")) && !hassasAnahtarMi(String(kayit.label ?? ""));
      })
      .map((eleman) => kural32DegerTemizle(eleman, derinlik + 1));
  }
  if (Object.getPrototypeOf(deger) !== Object.prototype) return deger;
  const temiz: Record<string, unknown> = {};
  for (const [anahtar, alt] of Object.entries(deger as Record<string, unknown>)) {
    if (hassasAnahtarMi(anahtar)) continue;
    temiz[anahtar] = kural32DegerTemizle(alt, derinlik + 1);
  }
  return temiz;
}

export function kural32NesneTemizle(kayit: Record<string, unknown>): Record<string, unknown> {
  return kural32DegerTemizle(kayit, 0) as Record<string, unknown>;
}

export function gorselAdaylariniSuz(args: {
  adaylar: readonly unknown[];
  seciliGorsel?: unknown;
}): string[] {
  const hamSirali = [args.seciliGorsel, ...args.adaylar];
  const sonuc: string[] = [];
  for (const ham of hamSirali) {
    const hamMetin = metinDegeri(ham);
    if (!hamMetin) continue;
    const url =
      hamMetin.startsWith("//") && !hamMetin.startsWith("///")
        ? `https:${hamMetin}`
        : hamMetin;
    if (!gecerliHttpsKaynakUrlMi(url)) continue;
    if (!sonuc.includes(url)) sonuc.push(url);
  }
  return sonuc;
}

export async function kayitliFaturaKatalogunuUygula(args: {
  admin: SupabaseClient;
  storeId: string;
  editToken: string;
  girdi: HazirUrunGirdisi;
  satir: DogrulanmisSatir;
  kategoriOnbellegi: Map<string, { id: string; templateKey: string }>;
}): Promise<string | null> {
  const { admin, storeId, editToken, girdi, satir, kategoriOnbellegi } = args;
  const hamKatalog =
    satir.katalog && typeof satir.katalog === "object"
      ? kural32NesneTemizle(satir.katalog)
      : null;
  const mevcutKaynak =
    (typeof hamKatalog?.kaynak === "string" ? hamKatalog.kaynak.trim() : "") ||
    (typeof hamKatalog?.siteSayfa === "string" ? hamKatalog.siteSayfa.trim() : "") ||
    (typeof hamKatalog?.official_product_url === "string"
      ? hamKatalog.official_product_url.trim()
      : "");

  const katalog =
    hamKatalog && !hamKatalog.kaynak && mevcutKaynak
      ? { ...hamKatalog, kaynak: mevcutKaynak }
      : hamKatalog;

  if (katalog && typeof katalog.kaynak === "string" && katalog.kaynak.trim()) {
    const gecerliSayfa = kanonikUrunSayfasiUrl(katalog.kaynak);
    katalog.kaynak = gecerliSayfa ? gecerliSayfa.tamUrl : "";
  }

  if (satir.sonuc !== "kanitli" && !katalog) return null;
  if (!katalog || typeof katalog.resmiAd !== "string" || typeof katalog.kaynak !== "string") {
    return "Kayıtlı resmî ürün kaynağı eksik; yeniden eşleştir.";
  }
  if (satir.sonuc === "kanitli" && !katalog.kaynak.trim()) {
    return "Kayıtlı resmî ürün kaynağı eksik; yeniden eşleştir.";
  }
  if (katalog.resmiAd.trim()) girdi.name = katalog.resmiAd.trim();
  satir.katalog = katalog;
  girdi.description = typeof katalog.aciklama === "string" ? katalog.aciklama.trim() : "";
  girdi.brand = typeof katalog.marka === "string" ? katalog.marka : null;
  const gorselKaynagiListesi = [
    katalog.selected_image_url,
    ...(Array.isArray(katalog.gorseller) ? katalog.gorseller : []),
    ...(Array.isArray(katalog.gorselAdaylari) ? katalog.gorselAdaylari : []),
  ];
  const ureticiGorselleri = gorselAdaylariniSuz({ adaylar: gorselKaynagiListesi });
  if (ureticiGorselleri.length > 0) {
    girdi.imageUrls = [...new Set([...ureticiGorselleri, ...girdi.imageUrls])];
    for (const url of ureticiGorselleri) {
      if (satir.gorselHakDurumlari?.get(url) !== "denied") {
        satir.izinliGorseller?.add(url);
      }
    }
  }
  girdi.metadata = kural32NesneTemizle({
    ...girdi.metadata,
    attributes: [],
    manufacturerSource: undefined,
    ...faturaKatalogMetadatasi(katalog),
  });
  const varyantlar = Array.isArray(katalog.urunVaryantlari) ? katalog.urunVaryantlari : [];
  girdi.variants = normalizeProductVariants(
    varyantlar.map((raw) => {
      const variant = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
      const secenekler = Array.isArray(variant.secenekler) ? variant.secenekler : [];
      const options: Record<string, string> = {};
      for (const secenek of secenekler) {
        if (!secenek || typeof secenek !== "object") continue;
        const option = secenek as Record<string, unknown>;
        if (typeof option.key === "string" && typeof option.value === "string") options[option.key] = option.value;
      }
      return { id: variant.id, options, barcode: variant.barkod, imageUrls: variant.gorseller };
    }),
    true,
  );
  const lunaKategori = typeof katalog.kategori === "string" ? katalog.kategori.trim() : "";
  if (!lunaKategori) return null;
  if (typeof admin?.from !== "function") return null;
  const birlesik = kategoriBirlestir(lunaKategori);
  const anahtar = birlesik.anahtar;
  let kategori = kategoriOnbellegi.get(anahtar);
  if (!kategori) {
    const mevcutlar = await admin
      .from("product_categories")
      .select("id,name,product_template_key")
      .eq("store_id", storeId);
    if (mevcutlar.error) return "Luna'nın kategorisi okunamadı; tekrar dene.";
    const eslesen = (Array.isArray(mevcutlar.data) ? mevcutlar.data : []).find(
      (satirKaydi: { name?: string | null; id?: unknown; product_template_key?: string | null }) =>
        kategoriBirlestir(String(satirKaydi.name ?? "")).anahtar === anahtar,
    );
    if (eslesen) {
      kategori = { id: String(eslesen.id), templateKey: eslesen.product_template_key || "generic" };
    } else {
      const ekleme = await admin.rpc("upsert_store_category_v2", {
        p_store_id: storeId,
        p_edit_token: editToken,
        p_name: birlesik.ad,
        p_template_key: "generic",
        p_slug: `luna-${createHash("sha256").update(anahtar).digest("hex").slice(0, 24)}`,
      });
      if (!ekleme.error && ekleme.data?.success === true && typeof ekleme.data.id === "string") {
        kategori = { id: ekleme.data.id, templateKey: "generic" };
      }
    }
    if (!kategori) return "Luna'nın kategorisi kaydedilemedi; tekrar dene.";
    kategoriOnbellegi.set(anahtar, kategori);
  }
  girdi.categoryId = kategori.id;
  girdi.metadata = kural32NesneTemizle({ ...girdi.metadata, templateKey: kategori.templateKey });
  return null;
}

export async function faturaUrunGorselleriniAktar(args: {
  admin: SupabaseClient;
  slug: string;
  girdi: HazirUrunGirdisi;
  satir: DogrulanmisSatir;
  sonTarih?: number;
}) {
  const { admin, slug, girdi, satir } = args;
  const esnafYonetilenGorseller = girdi.imageUrls.filter((adres) => yonetilenUrunGorseliMi(adres));
  if (esnafYonetilenGorseller.length === 0 && girdi.barcode) {
    const havuzKaydi = await ureticiGtinHavuzundanOku(admin, girdi.barcode);
    if (havuzKaydi && havuzKaydi.r2ImageUrls.length > 0) {
      if (!girdi.brand && havuzKaydi.brand) girdi.brand = havuzKaydi.brand;
      if (!girdi.description && havuzKaydi.description) girdi.description = havuzKaydi.description;
      const gorselKaynaklari = havuzKaydi.r2ImageUrls.map((depoUrl) => ({
        depoUrl,
        kaynakGorsel: depoUrl,
        kaynakSayfa: havuzKaydi.productPageUrl || `https://${havuzKaydi.manufacturerDomain}`,
        hakKayitDurumu: havuzKaydi.rightsStatus,
        hakIncelemeGerekiyor: false,
      }));
      return {
        urunGorselleri: havuzKaydi.r2ImageUrls,
        gorselDurumu: "depoda",
        gorselKaynaklari,
        gorselRedleri: [] as Array<{ kaynakGorsel: string; sebep: string }>,
      };
    }
  }

  const kaynakGorselleri = girdi.imageUrls.filter(
    (adres) => yonetilenUrunGorseliMi(adres) || satir.izinliGorseller.has(adres.trim()),
  );
  const disGorseller = kaynakGorselleri.filter((adres) => !yonetilenUrunGorseliMi(adres));
  let urunGorselleri = kaynakGorselleri;
  let gorselDurumu = "";
  let gorselKaynaklari: Array<Record<string, unknown>> = [];
  let gorselRedleri: Array<{ kaynakGorsel: string; sebep: string }> = [];
  const aktarilacakGorseller = [
    ...new Set([
      ...disGorseller,
      ...girdi.variants
        .flatMap((variant) => variant.imageUrls ?? [])
        .filter((url) => !yonetilenUrunGorseliMi(url) && satir.izinliGorseller.has(url.trim())),
    ]),
  ];
  if (aktarilacakGorseller.length > 0) {
    const hamKaynak = typeof satir.katalog?.kaynak === "string" ? satir.katalog.kaynak : "";
    const gecerliSayfa = kanonikUrunSayfasiUrl(hamKaynak);
    const kaynakSayfa = gecerliSayfa ? gecerliSayfa.tamUrl : "";
    const resmiAlanAdi = ureticiGorselAlanAdiCikar(kaynakSayfa);
    const markaDegeri = girdi.brand || satir.katalog?.marka || "";
    const izinAnahtari = ureticiIzinAnahtariOlustur(markaDegeri, resmiAlanAdi);

    if (izinAnahtari && satir.gorselHakDurumlari) {
      for (const [adres, durum] of satir.gorselHakDurumlari.entries()) {
        if (
          (durum === "verified_supplier_permission" || durum === "verified_feed_terms" || durum === "denied") &&
          ureticiGorselAlanAdiCikar(adres)
        ) {
          ureticiIzinOnbellegineYaz("global", izinAnahtari, durum);
          break;
        }
      }
    }
    const ureticiKarari: GorselHakDurumu | null = izinAnahtari
      ? (ureticiIzinOnbellegindenOku("global", izinAnahtari) ?? null)
      : null;

    const hazir = await kaynakGorselleriniHazirla({
      admin,
      slug,
      kaynakSayfa,
      adaylar: aktarilacakGorseller,
      sonTarih: args.sonTarih,
    });
    gorselRedleri = hazir.reddedilenler.map((red) => ({
      kaynakGorsel: red.kaynakGorsel,
      sebep: String(red.sebep),
    }));
    const depodaki = new Map(hazir.gorseller.map((gorsel) => [gorsel.kaynakGorsel, gorsel]));
    const altyapiHatasi = hazir.reddedilenler.some(
      (red) => red.sebep !== "kaynak-uyumsuz" && red.sebep !== "logo-veya-yer-tutucu" && red.sebep !== "cok-kucuk",
    );
    urunGorselleri = kaynakGorselleri.flatMap((adres) => {
      if (yonetilenUrunGorseliMi(adres)) return [adres];
      const kopya = depodaki.get(adres);
      return kopya ? [kopya.url] : [];
    });
    gorselKaynaklari = hazir.gorseller.map((gorsel) => ({
      depoUrl: gorsel.url,
      kaynakGorsel: gorsel.kaynakGorsel,
      kaynakSayfa: gorsel.kaynakSayfa,
      genislik: gorsel.genislik,
      yukseklik: gorsel.yukseklik,
      ...gorselHakKaydiniRaporla(gorsel.kaynakGorsel, satir.gorselHakDurumlari, {
        resmiAlanAdi,
        ureticiKarari,
      }),
    }));
    gorselDurumu = altyapiHatasi ? "aktarim-bekliyor" : urunGorselleri.length === 0 ? "gorsel-yok" : "depoda";

    const ilkHakDurumu = gorselKaynaklari[0]?.hakKayitDurumu;
    if (
      gorselDurumu === "depoda" &&
      urunGorselleri.length > 0 &&
      girdi.barcode &&
      resmiAlanAdi &&
      (ilkHakDurumu === "verified_supplier_permission" || ilkHakDurumu === "verified_feed_terms") &&
      gorselKaynaklari.every((k) => k.hakKayitDurumu === ilkHakDurumu)
    ) {
      await ureticiGtinHavuzunaYaz(admin, {
        barkod: girdi.barcode,
        brand: markaDegeri,
        canonicalName: girdi.name,
        description: girdi.description,
        manufacturerDomain: resmiAlanAdi,
        productPageUrl: kaynakSayfa,
        r2ImageUrls: urunGorselleri,
        rightsStatus: ilkHakDurumu,
      });
    }
  }
  const depoGorselleri = new Map(
    gorselKaynaklari.map((kaynak) => [String(kaynak.kaynakGorsel || ""), String(kaynak.depoUrl || "")]),
  );
  girdi.variants = girdi.variants.map((variant) => ({
    ...variant,
    imageUrls: variant.imageUrls
      ?.map((url) => depoGorselleri.get(url) || (yonetilenUrunGorseliMi(url) ? url : ""))
      .filter(Boolean),
  }));
  if (!gorselDurumu) gorselDurumu = urunGorselleri.length === 0 ? "gorsel-yok" : "depoda";
  return { urunGorselleri, gorselDurumu, gorselKaynaklari, gorselRedleri };
}

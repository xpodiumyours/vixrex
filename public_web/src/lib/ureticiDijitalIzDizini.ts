import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { sayfaliOku } from "@/lib/sayfaliSupabaseOkuma";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { getProductImages, isLikelyUiScreenshotUrl } from "@/lib/products";
import { kural32MetinTemizle } from "@/lib/kural32Metin";
import {
  buildProductCardFacts,
  kural32GizliMetinMi,
  kural32GuvenliMetin,
  kural32TemizKonumMetni,
  tutarYazisi,
} from "@/lib/productCardPresentation";
import { normalizeProductMetadata } from "@/lib/productRichData";
import {
  ureticiKurumsalItibarKayitliOku,
  type UreticiItibarGirdisi,
  type UreticiKurumsalItibarSonucu,
} from "@/lib/ureticiKurumsalItibarPriz";

export interface UreticiIlceDagilimi {
  ilceAdi: string;
  ilceSlug: string;
  ilAdi: string | null;
  magazaSayisi: number;
  urunSayisi: number;
  yerelHref: string;
}

export interface UreticiSatisNoktasi {
  storeId: string;
  magazaSlug: string;
  magazaAdi: string;
  vitrinHref: string;
  ilceAdi: string | null;
  ilceSlug: string | null;
  ilAdi: string | null;
  acikAdres: string | null;
  yerelHref: string | null;
  urunSayisi: number;
}

export interface UreticiUrunTeklifi {
  urunId: string;
  urunAdi: string;
  urunSlug: string;
  urunHref: string;
  gorselUrl: string;
  fiyat: number | null;
  fiyatYazisi: string | null;
  raftaHazirMi: boolean;
  durumEtiketi: string;
  magazaSlug: string;
  magazaAdi: string;
  vitrinHref: string;
  ilceAdi: string | null;
  ilAdi: string | null;
  acikAdres: string | null;
}

export interface UreticiUrunGrubu {
  anahtar: string;
  urunAdi: string;
  gorselUrl: string;
  minFiyat: number | null;
  maxFiyat: number | null;
  fiyatAraligiYazisi: string | null;
  teklifler: UreticiUrunTeklifi[];
}

export interface UreticiMarkaOzeti {
  markaAdi: string;
  markaSlug: string;
  resmiSiteUrl: string | null;
  magazaSayisi: number;
  ilceSayisi: number;
  urunSayisi: number;
  ilceDagilimi: UreticiIlceDagilimi[];
}

export interface UreticiMarkaDetayi extends UreticiMarkaOzeti {
  satisNoktalari: UreticiSatisNoktasi[];
  urunGruplari: UreticiUrunGrubu[];
  kurumsalItibar?: UreticiKurumsalItibarSonucu;
}

interface StoreRow {
  id: string;
  slug: string | null;
  name: string | null;
  district_name: string | null;
  province_name: string | null;
  neighborhood_name: string | null;
  address: string | null;
  is_demo: boolean | null;
}

interface ProductRow {
  id: string;
  store_id: string;
  slug: string | null;
  name: string | null;
  brand: string | null;
  price_amount: number | null;
  currency: string | null;
  stock_status: string | null;
  stock_quantity: number | null;
  source_type: string | null;
  fatura_kanit: unknown;
  image_urls: unknown;
  metadata: unknown;
  is_active: boolean | null;
  is_visible: boolean | null;
}

interface DizinDeposu {
  ozetler: UreticiMarkaOzeti[];
  detaylar: Record<string, UreticiMarkaDetayi>;
}

const DISLANAN_RESMI_HOSTLAR = new Set([
  "vixrex.com",
  "www.vixrex.com",
  "cdn.vixrex.com",
  "vixrex-public.vercel.app",
  "vixrex-app.vercel.app",
  "localhost",
]);

function guvenliAcikMetin(deger: unknown): string {
  const ham = typeof deger === "string" ? deger : "";
  if (!ham.trim()) return "";
  const kuralTemiz = kural32GuvenliMetin(ham);
  if (!kuralTemiz) return "";
  const ekstraTemiz = kuralTemiz
    .replace(/\b(?:toptanc[iı]|tedarik[cç][iı]|unit[_\s-]?price)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!ekstraTemiz || kural32GizliMetinMi(ekstraTemiz)) return "";
  return ekstraTemiz;
}

function guvenliKonum(deger: unknown): string | null {
  const konum = kural32TemizKonumMetni(deger);
  if (!konum) return null;
  const temiz = guvenliAcikMetin(konum);
  return temiz || null;
}

function r2OncelikliGorselSirasi(url: string): number {
  try {
    const host = new URL(url).hostname.toLocaleLowerCase("en-US");
    if (host === "cdn.vixrex.com") return 0;
    if (host.endsWith(".r2.dev")) return 1;
    return 2;
  } catch {
    return 3;
  }
}

function gecerliGorseller(imageUrls: unknown): string[] {
  const hamListe = Array.isArray(imageUrls)
    ? imageUrls.filter((item): item is string => typeof item === "string")
    : [];
  const adaylar = getProductImages({ name: "", imageUrls: hamListe });
  const temizler: string[] = [];
  for (const aday of adaylar) {
    const url = String(aday || "").trim();
    if (!url) continue;
    if (!/^https:\/\//i.test(url)) continue;
    if (isLikelyUiScreenshotUrl(url)) continue;
    if (kural32GizliMetinMi(url)) continue;
    temizler.push(url);
  }
  return temizler.sort((a, b) => r2OncelikliGorselSirasi(a) - r2OncelikliGorselSirasi(b));
}

function gecerliFaturaKanitMi(kanit: unknown): boolean {
  if (!kanit) return false;
  if (typeof kanit === "string") return kanit.trim().length > 0;
  if (Array.isArray(kanit)) return kanit.length > 0;
  if (typeof kanit === "object") {
    return Object.keys(kanit as Record<string, unknown>).length > 0;
  }
  return Boolean(kanit);
}

function dogrulanmisFaturaUrunuMu(urun: ProductRow): boolean {
  if (urun.source_type === "invoice") return true;
  return gecerliFaturaKanitMi(urun.fatura_kanit);
}

function resmiKokUrlTemizle(aday: unknown): string | null {
  if (typeof aday !== "string") return null;
  const ham = aday.trim();
  if (!ham) return null;
  try {
    const parsed = new URL(ham);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLocaleLowerCase("en-US");
    if (!host.includes(".")) return null;
    if (
      DISLANAN_RESMI_HOSTLAR.has(host) ||
      host.endsWith(".supabase.co") ||
      host.endsWith(".r2.dev")
    ) {
      return null;
    }
    const kok = parsed.origin;
    const temiz = kural32MetinTemizle(kok);
    if (!temiz || temiz !== kok || kural32GizliMetinMi(temiz)) {
      return null;
    }
    return temiz;
  } catch {
    return null;
  }
}

function faturaKanitResmiKokUrller(kanit: unknown): string[] {
  if (!kanit || typeof kanit !== "object" || Array.isArray(kanit)) return [];
  const kayit = kayitObjesi(kanit);
  if (!kayit) return [];
  const bulunanlar: string[] = [];
  for (const alan of ["kaynakSayfa", "official_product_url", "resmiSayfa"]) {
    const kok = resmiKokUrlTemizle(kayit[alan]);
    if (kok) bulunanlar.push(kok);
  }
  if (Array.isArray(kayit.gorselKaynaklari)) {
    for (const kaynak of kayit.gorselKaynaklari) {
      const alt = kayitObjesi(kaynak);
      if (!alt) continue;
      const kok = resmiKokUrlTemizle(alt.kaynakSayfa);
      if (kok) bulunanlar.push(kok);
    }
  }
  return bulunanlar;
}

function kayitObjesi(deger: unknown): Record<string, unknown> | null {
  if (!deger || typeof deger !== "object" || Array.isArray(deger)) return null;
  return deger as Record<string, unknown>;
}

function gecerliTryFiyati(
  priceAmount: number | null | undefined,
  currency: string | null | undefined,
): number | null {
  const para = String(currency || "TRY").trim().toLocaleUpperCase("en-US");
  if (para && para !== "TRY" && para !== "TL") return null;
  if (typeof priceAmount !== "number" || !Number.isFinite(priceAmount) || priceAmount <= 0) {
    return null;
  }
  return priceAmount;
}

function fiyatAraligiMetni(minFiyat: number | null, maxFiyat: number | null): string | null {
  if (minFiyat === null || maxFiyat === null) return null;
  if (Math.abs(minFiyat - maxFiyat) < 0.005) {
    return tutarYazisi(minFiyat);
  }
  return `${tutarYazisi(minFiyat)} – ${tutarYazisi(maxFiyat)}`;
}

async function veritabanindanMagazaVeUrunleriOku(): Promise<{
  stores: StoreRow[];
  products: ProductRow[];
}> {
  const stores = await sayfaliOku<StoreRow>(
    (from, to) =>
      supabase
        .from("stores")
        .select(
          "id, slug, name, district_name, province_name, neighborhood_name, address, is_demo",
        )
        .eq("is_published", true)
        .eq("is_demo", false)
        .range(from, to),
    { hataEtiketi: "uretici-dijital-iz stores" },
  );

  const gecerliMagazalar = stores.filter(
    (s) =>
      s.is_demo !== true &&
      !isTestOrDenemeStore(s) &&
      Boolean(String(s.slug || "").trim()),
  );

  if (gecerliMagazalar.length === 0) {
    return { stores: [], products: [] };
  }

  const storeIds = gecerliMagazalar.map((s) => s.id);
  const tumUrunler: ProductRow[] = [];
  const parcaBoyutu = 200;

  for (let i = 0; i < storeIds.length; i += parcaBoyutu) {
    const idParcasi = storeIds.slice(i, i + parcaBoyutu);
    const satirlar = await sayfaliOku<ProductRow>(
      (from, to) =>
        supabase
          .from("products")
          .select(
            "id, store_id, slug, name, brand, price_amount, currency, stock_status, stock_quantity, source_type, fatura_kanit, image_urls, metadata, is_active, is_visible",
          )
          .in("store_id", idParcasi)
          .eq("is_active", true)
          .eq("is_visible", true)
          .range(from, to),
      { hataEtiketi: "uretici-dijital-iz products" },
    );
    tumUrunler.push(...satirlar);
  }

  return { stores: gecerliMagazalar, products: tumUrunler };
}

async function ureticiDijitalIzVerisiniOlustur(): Promise<DizinDeposu> {
  const { stores, products } = await veritabanindanMagazaVeUrunleriOku();
  if (stores.length === 0 || products.length === 0) {
    return { ozetler: [], detaylar: {} };
  }

  const magazaHaritasi = new Map<string, StoreRow>();
  for (const magaza of stores) {
    magazaHaritasi.set(magaza.id, magaza);
  }

  const magazaUrunleri = new Map<string, ProductRow[]>();
  for (const urun of products) {
    if (urun.is_active === false || urun.is_visible === false) continue;
    if (!magazaHaritasi.has(urun.store_id)) continue;
    const liste = magazaUrunleri.get(urun.store_id) || [];
    liste.push(urun);
    magazaUrunleri.set(urun.store_id, liste);
  }

  type MarkaToplayici = {
    markaSlug: string;
    adSayaci: Map<string, number>;
    resmiSiteSayaci: Map<string, number>;
    satisNoktalari: Map<string, UreticiSatisNoktasi>;
    ilceler: Map<
      string,
      {
        ilceAdi: string;
        ilceSlug: string;
        ilAdi: string | null;
        magazaIdleri: Set<string>;
        urunSayisi: number;
      }
    >;
    urunGruplari: Map<
      string,
      {
        anahtar: string;
        urunAdi: string;
        gorseller: string[];
        teklifler: UreticiUrunTeklifi[];
      }
    >;
    toplamUrun: number;
  };

  const markalar = new Map<string, MarkaToplayici>();

  for (const magaza of stores) {
    const hamMagazaUrunleri = magazaUrunleri.get(magaza.id) || [];
    if (hamMagazaUrunleri.length === 0) continue;

    const temizAdaylar: Array<{
      urun: ProductRow;
      urunAdi: string;
      urunSlug: string;
      markaAdi: string;
      markaSlug: string;
      gorseller: string[];
    }> = [];

    for (const urun of hamMagazaUrunleri) {
      if (!dogrulanmisFaturaUrunuMu(urun)) continue;
      const meta = normalizeProductMetadata(urun.metadata);
      if (meta.itemKind === "service") continue;

      const gorseller = gecerliGorseller(urun.image_urls);
      if (gorseller.length === 0) continue;

      const urunSlug = String(urun.slug || "").trim();
      const urunAdi = guvenliAcikMetin(urun.name);
      const markaAdi = guvenliAcikMetin(urun.brand);
      const markaSlug = turkceSeoSlug(markaAdi);
      if (!urunSlug || !urunAdi || !markaAdi || !markaSlug) continue;

      temizAdaylar.push({
        urun,
        urunAdi,
        urunSlug,
        markaAdi,
        markaSlug,
        gorseller,
      });
    }

    if (temizAdaylar.length === 0) continue;

    const izinliRaf = vitrinMarkaRafiniCikar(
      temizAdaylar.map((aday) => ({
        id: aday.urun.id,
        slug: aday.urunSlug,
        name: aday.urunAdi,
        brand: aday.markaAdi,
        source_type: aday.urun.source_type,
        fatura_kanit: aday.urun.fatura_kanit,
        isVisible: aday.urun.is_visible !== false,
        imageUrls: aday.gorseller,
      })),
    );
    const izinliMarkaSluglari = new Set(izinliRaf.map((m) => m.markaSlug));
    if (izinliMarkaSluglari.size === 0) continue;

    const magazaSlug = String(magaza.slug || "").trim();
    const magazaAdi = guvenliAcikMetin(magaza.name) || "Mağaza";
    const ilceAdi = guvenliKonum(magaza.district_name);
    const ilceSlug = ilceAdi ? turkceSeoSlug(ilceAdi) : "";
    const ilAdi = guvenliKonum(magaza.province_name);

    for (const aday of temizAdaylar) {
      if (!izinliMarkaSluglari.has(aday.markaSlug)) continue;

      const kartVerisi = buildProductCardFacts({
        brand: aday.markaAdi,
        metadata: aday.urun.metadata,
        stockStatus: aday.urun.stock_status,
        stockQuantity: aday.urun.stock_quantity,
        storeLocation: {
          district_name: ilceAdi,
          province_name: ilAdi,
          neighborhood_name: guvenliKonum(magaza.neighborhood_name),
          address: guvenliKonum(magaza.address),
          mapsUrl: null,
        },
      });

      const acikAdres =
        guvenliKonum(kartVerisi.location?.acikAdresMetni) ||
        guvenliKonum(magaza.address) ||
        (ilceAdi && ilAdi ? `${ilceAdi}, ${ilAdi}` : ilceAdi || ilAdi);
      const raftaHazirMi = kartVerisi.location?.raftaHazirMi ?? true;

      let markaKaydi = markalar.get(aday.markaSlug);
      if (!markaKaydi) {
        markaKaydi = {
          markaSlug: aday.markaSlug,
          adSayaci: new Map<string, number>(),
          resmiSiteSayaci: new Map<string, number>(),
          satisNoktalari: new Map<string, UreticiSatisNoktasi>(),
          ilceler: new Map(),
          urunGruplari: new Map(),
          toplamUrun: 0,
        };
        markalar.set(aday.markaSlug, markaKaydi);
      }

      markaKaydi.adSayaci.set(
        aday.markaAdi,
        (markaKaydi.adSayaci.get(aday.markaAdi) || 0) + 1,
      );

      const resmiAdaylar = [
        resmiKokUrlTemizle(kartVerisi.resmiKaynak?.url),
        ...faturaKanitResmiKokUrller(aday.urun.fatura_kanit),
      ].filter((u): u is string => Boolean(u));

      for (const resmiUrl of resmiAdaylar) {
        markaKaydi.resmiSiteSayaci.set(
          resmiUrl,
          (markaKaydi.resmiSiteSayaci.get(resmiUrl) || 0) + 1,
        );
      }

      const yerelHref = ilceSlug
        ? `/kesfet/yerel/${encodeURIComponent(ilceSlug)}/${encodeURIComponent(aday.markaSlug)}`
        : null;
      const vitrinHref = `/v/${encodeURIComponent(magazaSlug)}`;
      const urunHref = `${vitrinHref}/urun/${encodeURIComponent(aday.urunSlug)}`;

      const mevcutNokta = markaKaydi.satisNoktalari.get(magaza.id);
      if (mevcutNokta) {
        mevcutNokta.urunSayisi += 1;
      } else {
        markaKaydi.satisNoktalari.set(magaza.id, {
          storeId: magaza.id,
          magazaSlug,
          magazaAdi,
          vitrinHref,
          ilceAdi,
          ilceSlug: ilceSlug || null,
          ilAdi,
          acikAdres: acikAdres || null,
          yerelHref,
          urunSayisi: 1,
        });
      }

      if (ilceAdi && ilceSlug) {
        const mevcutIlce = markaKaydi.ilceler.get(ilceSlug) ?? {
          ilceAdi,
          ilceSlug,
          ilAdi,
          magazaIdleri: new Set<string>(),
          urunSayisi: 0,
        };
        mevcutIlce.magazaIdleri.add(magaza.id);
        mevcutIlce.urunSayisi += 1;
        markaKaydi.ilceler.set(ilceSlug, mevcutIlce);
      }

      const fiyat = gecerliTryFiyati(aday.urun.price_amount, aday.urun.currency);
      const teklif: UreticiUrunTeklifi = {
        urunId: aday.urun.id,
        urunAdi: aday.urunAdi,
        urunSlug: aday.urunSlug,
        urunHref,
        gorselUrl: aday.gorseller[0],
        fiyat,
        fiyatYazisi: fiyat !== null ? tutarYazisi(fiyat) : null,
        raftaHazirMi,
        durumEtiketi: raftaHazirMi ? "Mağazada Rafta Hazır" : "Mağaza Stoğunu Sorunuz",
        magazaSlug,
        magazaAdi,
        vitrinHref,
        ilceAdi,
        ilAdi,
        acikAdres: acikAdres || null,
      };

      const grupAnahtari =
        turkceSeoSlug(aday.urunAdi) || aday.urunAdi.toLocaleLowerCase("tr-TR");
      const mevcutGrup = markaKaydi.urunGruplari.get(grupAnahtari);
      if (mevcutGrup) {
        mevcutGrup.gorseller.push(...aday.gorseller);
        mevcutGrup.teklifler.push(teklif);
      } else {
        markaKaydi.urunGruplari.set(grupAnahtari, {
          anahtar: grupAnahtari,
          urunAdi: aday.urunAdi,
          gorseller: [...aday.gorseller],
          teklifler: [teklif],
        });
      }

      markaKaydi.toplamUrun += 1;
    }
  }

  const ozetler: UreticiMarkaOzeti[] = [];
  const detaylar: Record<string, UreticiMarkaDetayi> = {};

  for (const [markaSlug, kayit] of markalar.entries()) {
    const kanonikAd =
      Array.from(kayit.adSayaci.entries()).sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0], "tr");
      })[0]?.[0] || markaSlug;

    const resmiSiteUrl =
      Array.from(kayit.resmiSiteSayaci.entries()).sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0], "en");
      })[0]?.[0] || null;

    const ilceDagilimi: UreticiIlceDagilimi[] = Array.from(kayit.ilceler.values())
      .map((ilce) => ({
        ilceAdi: ilce.ilceAdi,
        ilceSlug: ilce.ilceSlug,
        ilAdi: ilce.ilAdi,
        magazaSayisi: ilce.magazaIdleri.size,
        urunSayisi: ilce.urunSayisi,
        yerelHref: `/kesfet/yerel/${encodeURIComponent(ilce.ilceSlug)}/${encodeURIComponent(markaSlug)}`,
      }))
      .sort((a, b) => {
        if (b.magazaSayisi !== a.magazaSayisi) return b.magazaSayisi - a.magazaSayisi;
        if (b.urunSayisi !== a.urunSayisi) return b.urunSayisi - a.urunSayisi;
        return a.ilceAdi.localeCompare(b.ilceAdi, "tr");
      });

    const satisNoktalari = Array.from(kayit.satisNoktalari.values()).sort((a, b) => {
      if (b.urunSayisi !== a.urunSayisi) return b.urunSayisi - a.urunSayisi;
      return a.magazaAdi.localeCompare(b.magazaAdi, "tr");
    });

    const urunGruplari: UreticiUrunGrubu[] = Array.from(
      kayit.urunGruplari.values(),
    )
      .map((grup) => {
        const siraliTeklifler = [...grup.teklifler].sort((a, b) => {
          if (a.fiyat !== null && b.fiyat !== null && a.fiyat !== b.fiyat) {
            return a.fiyat - b.fiyat;
          }
          if (a.fiyat !== null && b.fiyat === null) return -1;
          if (a.fiyat === null && b.fiyat !== null) return 1;
          return a.magazaAdi.localeCompare(b.magazaAdi, "tr");
        });
        const fiyatlar = siraliTeklifler
          .map((t) => t.fiyat)
          .filter((f): f is number => f !== null);
        const minFiyat = fiyatlar.length > 0 ? Math.min(...fiyatlar) : null;
        const maxFiyat = fiyatlar.length > 0 ? Math.max(...fiyatlar) : null;
        const siraliGorseller = [...grup.gorseller].sort(
          (a, b) => r2OncelikliGorselSirasi(a) - r2OncelikliGorselSirasi(b),
        );

        return {
          anahtar: grup.anahtar,
          urunAdi: grup.urunAdi,
          gorselUrl: siraliGorseller[0] || siraliTeklifler[0].gorselUrl,
          minFiyat,
          maxFiyat,
          fiyatAraligiYazisi: fiyatAraligiMetni(minFiyat, maxFiyat),
          teklifler: siraliTeklifler,
        };
      })
      .sort((a, b) => {
        if (b.teklifler.length !== a.teklifler.length) {
          return b.teklifler.length - a.teklifler.length;
        }
        return a.urunAdi.localeCompare(b.urunAdi, "tr");
      });

    const ozet: UreticiMarkaOzeti = {
      markaAdi: kanonikAd,
      markaSlug,
      resmiSiteUrl,
      magazaSayisi: satisNoktalari.length,
      ilceSayisi: ilceDagilimi.length,
      urunSayisi: kayit.toplamUrun,
      ilceDagilimi,
    };

    ozetler.push(ozet);
    detaylar[markaSlug] = {
      ...ozet,
      satisNoktalari,
      urunGruplari,
    };
  }

  ozetler.sort((a, b) => {
    if (b.magazaSayisi !== a.magazaSayisi) return b.magazaSayisi - a.magazaSayisi;
    if (b.urunSayisi !== a.urunSayisi) return b.urunSayisi - a.urunSayisi;
    return a.markaAdi.localeCompare(b.markaAdi, "tr");
  });

  return { ozetler, detaylar };
}

const ureticiDijitalIzOnbellegi = unstable_cache(
  ureticiDijitalIzVerisiniOlustur,
  ["uretici-dijital-iz"],
  {
    revalidate: 3600,
    tags: ["kesfet", "marka-dizini"],
  },
);

export async function getAktifUreticiMarkaOzetleri(): Promise<UreticiMarkaOzeti[]> {
  const depo = await ureticiDijitalIzOnbellegi();
  return depo.ozetler;
}

export function ureticiMarkaDetayindanItibarGirdisi(
  detay: UreticiMarkaDetayi,
): UreticiItibarGirdisi {
  return {
    markaAdi: detay.markaAdi,
    markaSlug: detay.markaSlug,
    resmiSiteUrl: detay.resmiSiteUrl,
    magazaSayisi: detay.magazaSayisi,
    ilceSayisi: detay.ilceSayisi,
    urunSayisi: detay.urunSayisi,
    ilceDagilimi: detay.ilceDagilimi,
    satisNoktalari: detay.satisNoktalari,
    urunAdlari: detay.urunGruplari.map((grup) => grup.urunAdi),
  };
}

export async function ureticiMarkaItibarGirdisiGetir(
  markaSlug: string,
): Promise<UreticiItibarGirdisi | null> {
  const temizSlug = turkceSeoSlug(markaSlug);
  if (!temizSlug) return null;
  const depo = await ureticiDijitalIzVerisiniOlustur();
  const detay = depo.detaylar[temizSlug] ?? null;
  return detay ? ureticiMarkaDetayindanItibarGirdisi(detay) : null;
}

export async function getUreticiMarkaDetayi(
  markaSlug: string,
): Promise<UreticiMarkaDetayi | null> {
  const temizSlug = turkceSeoSlug(markaSlug);
  if (!temizSlug) return null;
  const depo = await ureticiDijitalIzOnbellegi();
  const detay = depo.detaylar[temizSlug] ?? null;
  if (!detay) return null;

  const kurumsalItibar = await ureticiKurumsalItibarKayitliOku(
    ureticiMarkaDetayindanItibarGirdisi(detay),
  );

  return {
    ...detay,
    kurumsalItibar,
  };
}

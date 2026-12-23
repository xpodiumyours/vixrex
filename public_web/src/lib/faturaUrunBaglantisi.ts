import type { SupabaseClient } from "@supabase/supabase-js";
import { durumGecerliMi, type KartDurumu } from "@/lib/faturaKartDurumu";
import { normalizeProductMetadata, normalizeProductVariants, type ProductVariant } from "@/lib/productRichData";
import { updateRichCoreProduct } from "@/lib/productCoreServer";
import {
  bedensizTemizUrunAdi,
  faturaVaryantlariniBirlestir,
  kokModelKoduCoz,
} from "@/lib/faturaKokModel";
import {
  alanAdiCikar,
  gorselAdaylariniSuz,
  kanonikUrunSayfasiUrl,
  kural32NesneTemizle,
} from "@/lib/faturaUrunHazirlama";
import { kural32MetinTemizle } from "@/lib/kural32Metin";

const KIMLIK = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DogrulanmisSatir {
  satirId: string;
  sonuc: KartDurumu;
  urunId: string | null;
  izinliGorseller: Set<string>;
  katalog: Record<string, unknown> | null;
  alisBirimFiyati: number | null;
  varyant: string;
  beden: string;
  marka?: string;
  model?: string;
  barkod?: string;
  urunAdi?: string;
  tedarikci?: string;
  tedarikciSite?: string;
  resmiAlanAdi?: string | null;
  uyari?: string;
}

export interface FaturaKanitOzeti {
  taslakSebebi?: string | null;
  [anahtar: string]: unknown;
}

export async function satiriDogrula(
  admin: SupabaseClient,
  storeId: string,
  kimlik: { islemKimligi?: unknown; satirSirasi?: unknown },
  _iddia: KartDurumu,
): Promise<DogrulanmisSatir | null> {
  void _iddia;
  const islemKimligi = typeof kimlik.islemKimligi === "string" ? kimlik.islemKimligi.trim() : "";
  const sira = kimlik.satirSirasi;
  if (!KIMLIK.test(islemKimligi) || typeof sira !== "number" || !Number.isInteger(sira) || sira < 0) {
    return null;
  }

  const is = await admin
    .from("invoice_jobs")
    .select("id,supplier_name,supplier_site")
    .eq("id", islemKimligi)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!is.data?.id) return null;

  const satir = await admin
    .from("invoice_job_lines")
    .select("id,outcome,product_id,catalog_snapshot,unit_price,variant_name,size_text,product_name,brand,model,barcode,warning")
    .eq("job_id", islemKimligi)
    .eq("line_index", sira)
    .maybeSingle();
  if (!satir.data?.id) return null;

  const hamKatalog =
    satir.data.catalog_snapshot && typeof satir.data.catalog_snapshot === "object"
      ? kural32NesneTemizle(satir.data.catalog_snapshot as Record<string, unknown>)
      : null;
  const varyantGorselleri = Array.isArray(hamKatalog?.urunVaryantlari)
    ? hamKatalog.urunVaryantlari.flatMap((v) =>
        v && typeof v === "object" && Array.isArray((v as { gorseller?: unknown }).gorseller)
          ? ((v as { gorseller: unknown[] }).gorseller)
          : [],
      )
    : [];
  const izinli = new Set<string>(
    gorselAdaylariniSuz({
      adaylar: [
        hamKatalog?.selected_image_url,
        ...(Array.isArray(hamKatalog?.gorseller) ? hamKatalog.gorseller : []),
        ...(Array.isArray(hamKatalog?.gorselAdaylari) ? hamKatalog.gorselAdaylari : []),
        ...varyantGorselleri,
      ],
    }),
  );
  if (hamKatalog && typeof hamKatalog.kaynak === "string" && hamKatalog.kaynak.trim()) {
    const gecerliSayfa = kanonikUrunSayfasiUrl(hamKatalog.kaynak);
    hamKatalog.kaynak = gecerliSayfa ? gecerliSayfa.tamUrl : "";
  }
  const isVerisi = is.data as Record<string, unknown>;
  const satirVerisi = satir.data as Record<string, unknown>;
  const tedarikci = String(isVerisi.supplier_name ?? "");
  const tedarikciSite = typeof isVerisi.supplier_site === "string" ? isVerisi.supplier_site.trim() : "";
  const marka = String(satirVerisi.brand ?? "");
  const resmiAlanAdi =
    alanAdiCikar(hamKatalog?.kaynak) ||
    alanAdiCikar(hamKatalog?.official_domain) ||
    alanAdiCikar(hamKatalog?.resmiAlanAdi) ||
    null;

  return {
    katalog: hamKatalog,
    alisBirimFiyati: typeof satir.data.unit_price === "number" ? satir.data.unit_price : null,
    satirId: String(satir.data.id),
    sonuc: durumGecerliMi(satir.data.outcome) ? satir.data.outcome : "eksik",
    urunId: satir.data.product_id ? String(satir.data.product_id) : null,
    izinliGorseller: izinli,
    varyant: String(satir.data.variant_name ?? ""),
    beden: String(satir.data.size_text ?? ""),
    marka,
    model: String(satirVerisi.model ?? ""),
    barkod: String(satirVerisi.barcode ?? ""),
    urunAdi: String(satirVerisi.product_name ?? ""),
    tedarikci,
    tedarikciSite,
    resmiAlanAdi,
    uyari: typeof satirVerisi.warning === "string" ? satirVerisi.warning.trim() : "",
  };
}

export async function satiriUrunleBagla(
  admin: SupabaseClient,
  satirId: string,
  urunId: string,
): Promise<boolean> {
  const guncelleme = admin
    .from("invoice_job_lines")
    .update({ product_id: urunId, product_linked_at: new Date().toISOString() })
    .eq("id", satirId);
  if (typeof guncelleme.is === "function") {
    const secimli = guncelleme.is("product_id", null);
    if (typeof secimli.select === "function") {
      const { data, error } = await secimli.select("id").maybeSingle();
      return !error && Boolean((data as { id?: unknown } | null)?.id);
    }
    const { error } = await secimli;
    return !error;
  }
  const { error } = await guncelleme;
  return !error;
}

export async function urunuGeriAl(
  admin: SupabaseClient,
  storeId: string,
  urunId: string,
): Promise<void> {
  const { error } = await admin.from("products").delete().eq("id", urunId).eq("store_id", storeId);
  if (error) {
    console.error("[faturaUrunBaglantisi] yarim urun geri alinamadi:", error.message);
  }
}

export interface MevcutUrunOzeti {
  id: string;
  stockQuantity: number | null;
  stockStatus: string | null;
  gorunur: boolean;
}

export async function mevcutUrunuOku(
  admin: SupabaseClient,
  storeId: string,
  urunId: string,
): Promise<MevcutUrunOzeti | null> {
  const { data } = await admin
    .from("products")
    .select("id,stock_quantity,stock_status,is_visible")
    .eq("id", urunId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!data?.id) return null;
  return {
    id: String(data.id),
    stockQuantity: typeof data.stock_quantity === "number" ? data.stock_quantity : null,
    stockStatus: typeof data.stock_status === "string" ? data.stock_status : null,
    gorunur: data.is_visible === true,
  };
}

const URUN_ALANLARI =
  "id,slug,name,description,price_text,price_amount,image_urls,category_id,stock_status,stock_quantity,old_price_amount,badge_tag,fulfillment_region,brand,barcode,metadata,variants,fatura_kanit,is_visible,is_active";

const HARF_KATLAMA: Record<string, string> = {
  ş: "s",
  ı: "i",
  ğ: "g",
  ü: "u",
  ö: "o",
  ç: "c",
  â: "a",
  î: "i",
  û: "u",
};

function harfKatla(metin: string): string {
  return metin
    .toLocaleLowerCase("tr-TR")
    .replace(/[şığüöçâîû]/g, (harf) => HARF_KATLAMA[harf] ?? harf)
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function urunAdAnahtari(deger: unknown): string {
  return harfKatla(String(deger ?? ""));
}

const MIKTAR_KALIBI = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gram|ml|cl|cc|lt|l|litre|cm|mm|parca|adet)\b/;

function varyantBedenleri(deger: unknown): string[] {
  if (!Array.isArray(deger)) return [];
  return deger
    .map((v) => {
      if (!v || typeof v !== "object") return "";
      const options = (v as { options?: Record<string, unknown> }).options ?? {};
      return String(options.size ?? options.beden ?? "").trim();
    })
    .filter(Boolean);
}

function urunAdGovdesi(deger: unknown, marka: unknown, variants?: unknown): string {
  let hamAd = String(deger ?? "").trim();
  for (const beden of varyantBedenleri(variants)) {
    hamAd = bedensizTemizUrunAdi(hamAd, beden);
  }
  const katlanmis = harfKatla(hamAd.replace(/\([^)]*\)/g, " "));
  const markaKatlanmis = harfKatla(String(marka ?? ""));
  const markasiz =
    markaKatlanmis && katlanmis.startsWith(`${markaKatlanmis} `)
      ? katlanmis.slice(markaKatlanmis.length + 1)
      : katlanmis;
  return markasiz.replace(MIKTAR_KALIBI, " ").replace(/\s+/g, " ").trim();
}

function miktarImzasi(deger: unknown): string | null {
  const eslesme = MIKTAR_KALIBI.exec(harfKatla(String(deger ?? "")));
  if (!eslesme) return null;
  const deger_ = Number(eslesme[1].replace(",", "."));
  if (!Number.isFinite(deger_) || deger_ <= 0) return null;
  switch (eslesme[2]) {
    case "kg":
      return `${Math.round(deger_ * 1000)} g`;
    case "g":
    case "gr":
    case "gram":
      return `${Math.round(deger_)} g`;
    case "ml":
    case "cc":
      return `${Math.round(deger_)} ml`;
    case "cl":
      return `${Math.round(deger_ * 10)} ml`;
    case "l":
    case "lt":
    case "litre":
      return `${Math.round(deger_ * 1000)} ml`;
    case "cm":
      return `${Math.round(deger_ * 10)} mm`;
    case "mm":
      return `${Math.round(deger_)} mm`;
    case "parca":
      return `${Math.round(deger_)} parca`;
    default:
      return `${Math.round(deger_)} adet`;
  }
}

function urunKokModelKodu(kayit: Record<string, unknown>): string {
  const hamKok = typeof kayit.kokModelKodu === "string" ? kayit.kokModelKodu : "";
  const metadata = kayit.metadata;
  const metaObj =
    metadata && typeof metadata === "object" && !Array.isArray(metadata)
      ? (metadata as Record<string, unknown>)
      : null;
  const metaKok = typeof metaObj?.kokModelKodu === "string" ? metaObj.kokModelKodu : "";
  const identifiers =
    metaObj?.identifiers && typeof metaObj.identifiers === "object" && !Array.isArray(metaObj.identifiers)
      ? (metaObj.identifiers as { sku?: unknown })
      : null;
  const sku = typeof identifiers?.sku === "string" ? identifiers.sku : "";
  const hamKod = (hamKok || metaKok || sku).trim();
  if (!hamKod) return "";
  let cozulmus = hamKod;
  for (const beden of varyantBedenleri(kayit.variants)) {
    const aday = kokModelKoduCoz(cozulmus, beden);
    if (aday !== cozulmus) {
      cozulmus = aday;
      break;
    }
  }
  return harfKatla(cozulmus.normalize("NFKC")).replace(/\s+/g, "").toUpperCase();
}

function farkliModelKoduMu(
  mevcut: Record<string, unknown>,
  girdi: Record<string, unknown>,
): boolean {
  const mevcutKod = urunKokModelKodu(mevcut);
  const girdiKod = urunKokModelKodu(girdi);
  return Boolean(mevcutKod && girdiKod && mevcutKod !== girdiKod);
}

function varyantImzalari(deger: unknown): Set<string> {
  const liste = Array.isArray(deger) ? deger : [];
  const imzalar = new Set<string>();
  for (const varyant of liste) {
    const secenekler =
      varyant && typeof varyant === "object"
        ? ((varyant as { options?: Record<string, unknown> }).options ?? {})
        : {};
    const imza = Object.values(secenekler)
      .map((secenek) => String(secenek ?? "").toLocaleLowerCase("tr-TR").trim())
      .filter(Boolean)
      .sort()
      .join("|");
    if (imza) imzalar.add(imza);
  }
  return imzalar;
}

function varyantRenkVeBedenOzeti(deger: unknown): { renkler: Set<string>; bedenliSayi: number } {
  const liste = Array.isArray(deger) ? deger : [];
  const renkler = new Set<string>();
  let bedenliSayi = 0;
  for (const varyant of liste) {
    if (!varyant || typeof varyant !== "object") continue;
    const secenekler = (varyant as { options?: Record<string, unknown> }).options ?? {};
    const renk = harfKatla(String(secenekler.color ?? secenekler.renk ?? ""));
    const beden = harfKatla(String(secenekler.size ?? secenekler.beden ?? ""));
    if (renk) renkler.add(renk);
    if (beden) bedenliSayi += 1;
  }
  return { renkler, bedenliSayi };
}

function varyantlarUyusuyor(bir: unknown, iki: unknown): boolean {
  const birImza = varyantImzalari(bir);
  const ikiImza = varyantImzalari(iki);
  if (birImza.size === 0 && ikiImza.size === 0) return true;
  for (const imza of birImza) if (ikiImza.has(imza)) return true;

  const birOzet = varyantRenkVeBedenOzeti(bir);
  const ikiOzet = varyantRenkVeBedenOzeti(iki);
  if (
    birOzet.bedenliSayi > 0 &&
    ikiOzet.bedenliSayi > 0 &&
    birOzet.renkler.size === 1 &&
    ikiOzet.renkler.size === 1
  ) {
    const [birRenk] = birOzet.renkler;
    const [ikiRenk] = ikiOzet.renkler;
    return birRenk === ikiRenk;
  }
  return false;
}

export function ayniUrunMu(
  mevcut: Record<string, unknown>,
  girdi: Record<string, unknown>,
): boolean {
  if (farkliModelKoduMu(mevcut, girdi)) return false;
  if (urunAdAnahtari(mevcut.brand) !== urunAdAnahtari(girdi.brand)) return false;
  const govdeMevcut = urunAdGovdesi(mevcut.name, mevcut.brand, mevcut.variants);
  const govdeGirdi = urunAdGovdesi(girdi.name, girdi.brand, girdi.variants);
  if (!govdeMevcut || !govdeGirdi || govdeMevcut !== govdeGirdi) return false;
  const miktarMevcut = miktarImzasi(mevcut.name);
  const miktarGirdi = miktarImzasi(girdi.name);
  if (miktarMevcut && miktarGirdi && miktarMevcut !== miktarGirdi) return false;
  return varyantlarUyusuyor(mevcut.variants, girdi.variants);
}

export async function ayniUrunuBul(
  admin: SupabaseClient,
  storeId: string,
  girdi: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const barkod = String(girdi.barcode ?? "").trim();
  if (barkod) {
    const { data } = await admin
      .from("products")
      .select(URUN_ALANLARI)
      .eq("store_id", storeId)
      .eq("barcode", barkod)
      .eq("is_active", true)
      .maybeSingle();
    if (data?.id) return data as Record<string, unknown>;
  }
  if (!urunAdAnahtari(girdi.name)) return null;
  const { data } = await admin.from("products").select(URUN_ALANLARI).eq("store_id", storeId);
  for (const urun of Array.isArray(data) ? data : []) {
    if (urun.is_active === false) continue;
    if (!ayniUrunMu(urun as Record<string, unknown>, girdi)) continue;
    return urun as Record<string, unknown>;
  }
  return null;
}

function metadataMiktari(kayit: Record<string, unknown>): string | null {
  const metadata = kayit.metadata;
  if (!metadata || typeof metadata !== "object") return null;
  const ozellikler = (metadata as { attributes?: unknown }).attributes;
  if (!Array.isArray(ozellikler)) return null;
  for (const ozellik of ozellikler) {
    if (!ozellik || typeof ozellik !== "object") continue;
    const kayitOzellik = ozellik as { key?: unknown; value?: unknown };
    if (String(kayitOzellik.key ?? "").toLocaleLowerCase("tr-TR") !== "netquantity") continue;
    const imza = miktarImzasi(kayitOzellik.value);
    if (imza) return imza;
  }
  return null;
}

function urunMiktari(kayit: Record<string, unknown>): string | null {
  return miktarImzasi(kayit.name) ?? metadataMiktari(kayit);
}

function kelimeler(metin: string): string[] {
  return metin.split(" ").filter((kelime) => kelime.length >= 3);
}

export function ortakKelimeVar(bir: string, iki: string): boolean {
  const birKume = new Set(kelimeler(bir));
  return kelimeler(iki).some((kelime) => birKume.has(kelime));
}

function govdeDigeriniKapsiyor(bir: string, iki: string): boolean {
  const birKume = new Set(kelimeler(bir));
  const ikiKume = new Set(kelimeler(iki));
  if (birKume.size === 0 || ikiKume.size === 0) return false;
  const [kucuk, buyuk] = birKume.size <= ikiKume.size ? [birKume, ikiKume] : [ikiKume, birKume];
  for (const kelime of kucuk) if (!buyuk.has(kelime)) return false;
  return true;
}

export function ayniUrunOlabilirMi(
  mevcut: Record<string, unknown>,
  girdi: Record<string, unknown>,
): boolean {
  if (String(girdi.barcode ?? "").trim()) return false;
  if (farkliModelKoduMu(mevcut, girdi)) return false;
  const marka = urunAdAnahtari(girdi.brand);
  if (!marka || marka !== urunAdAnahtari(mevcut.brand)) return false;

  const govdeGirdi = urunAdGovdesi(girdi.name, girdi.brand, girdi.variants);
  const govdeMevcut = urunAdGovdesi(mevcut.name, mevcut.brand, mevcut.variants);
  if (!govdeGirdi || !govdeMevcut || govdeGirdi === govdeMevcut) return false;

  const miktarGirdi = urunMiktari(girdi);
  const miktarMevcut = urunMiktari(mevcut);

  if (miktarGirdi && miktarMevcut && miktarGirdi !== miktarMevcut) return false;

  const ayniOlcu = Boolean(miktarGirdi && miktarMevcut) && ortakKelimeVar(govdeGirdi, govdeMevcut);
  const kapsananAd = govdeDigeriniKapsiyor(govdeGirdi, govdeMevcut);
  if (!ayniOlcu && !kapsananAd) return false;

  return varyantlarUyusuyor(mevcut.variants, girdi.variants);
}

export async function ayniUrunAdayiBul(
  admin: SupabaseClient,
  storeId: string,
  girdi: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  if (String(girdi.barcode ?? "").trim()) return null;
  if (!urunAdAnahtari(girdi.name)) return null;
  const { data } = await admin.from("products").select(URUN_ALANLARI).eq("store_id", storeId);
  for (const urun of Array.isArray(data) ? data : []) {
    if (urun.is_active === false) continue;
    if (!ayniUrunOlabilirMi(urun as Record<string, unknown>, girdi)) continue;
    return urun as Record<string, unknown>;
  }
  return null;
}

export type FaturaKayitSonucu =
  | { durum: "kaydedildi"; id: string; slug: string; created: boolean; kayit: "yeni" | "guncellendi" | "mevcut" }
  | { durum: "onay-bekliyor"; aday: { id: string; ad: string } };

interface KayitGirdisi {
  storeId: string;
  editToken: string;
  satirId: string;
  girdi: Record<string, unknown>;
  kanit: Record<string, unknown>;
  alisFiyati: number | null;
  satirBilgisi?: {
    job_id?: unknown;
    catalog_snapshot?: unknown;
  } | null;
}

function stokTamSayisi(ham: unknown): number | null {
  if (typeof ham !== "string" && typeof ham !== "number") return null;
  const temiz = String(ham).trim().replace(",", ".");
  if (!temiz) return null;
  const sayi = Number(temiz);
  return Number.isSafeInteger(sayi) && sayi >= 0 && sayi <= 2147483647 ? sayi : null;
}

async function urunKimligiyleOku(
  admin: SupabaseClient,
  storeId: string,
  urunId: string,
): Promise<Record<string, unknown> | null> {
  const { data } = await admin
    .from("products")
    .select(URUN_ALANLARI)
    .eq("store_id", storeId)
    .eq("id", urunId)
    .maybeSingle();
  if (!data?.id || data.is_active === false) return null;
  return data as Record<string, unknown>;
}

async function faturaKanitiniSenkronla(args: {
  admin: SupabaseClient;
  mevcutId: string;
  satirId: string;
  mevcutStok: number | null;
  eklenenStok: number | null;
  gelenVaryantlar: ProductVariant[];
  mevcutKanit: Record<string, unknown> | null;
  yeniKanit: Record<string, unknown>;
  satirJobId: string;
  satirCatalog: unknown;
}): Promise<void> {
  const {
    admin,
    mevcutId,
    satirId,
    mevcutStok,
    eklenenStok,
    gelenVaryantlar,
    mevcutKanit,
    yeniKanit,
    satirJobId,
    satirCatalog,
  } = args;

  const prevIslemMap =
    mevcutKanit?.islemVaryantStoklari &&
    typeof mevcutKanit.islemVaryantStoklari === "object" &&
    !Array.isArray(mevcutKanit.islemVaryantStoklari)
      ? ({ ...mevcutKanit.islemVaryantStoklari } as Record<string, Record<string, unknown>>)
      : {};
  const digerIslemAnahtarlari = Object.keys(prevIslemMap).filter((k) => k !== satirJobId);
  if (digerIslemAnahtarlari.length === 0 && (!satirJobId || !prevIslemMap[satirJobId]) && (mevcutStok ?? 0) > 0) {
    prevIslemMap._onceki = { toplam: mevcutStok ?? 0 };
  }
  const oncekiAnahtarlar = Object.keys(prevIslemMap).filter((k) => k !== satirJobId);
  const oncekiStokToplami =
    oncekiAnahtarlar.length > 0
      ? oncekiAnahtarlar.reduce((toplam, k) => {
          const kayit = prevIslemMap[k];
          const deger = typeof kayit?.toplam === "number" && Number.isFinite(kayit.toplam) ? kayit.toplam : 0;
          return toplam + deger;
        }, 0)
      : (mevcutStok ?? 0);

  let satirIdler = [satirId];
  let jobToplam =
    (satirJobId && typeof prevIslemMap[satirJobId]?.toplam === "number"
      ? Number(prevIslemMap[satirJobId].toplam)
      : 0) + (eklenenStok ?? 0);
  const oncekiJobVaryantObj =
    satirJobId &&
    prevIslemMap[satirJobId]?.varyantlar &&
    typeof prevIslemMap[satirJobId].varyantlar === "object" &&
    !Array.isArray(prevIslemMap[satirJobId].varyantlar)
      ? (prevIslemMap[satirJobId].varyantlar as Record<string, unknown>)
      : {};
  const oncekiJobVaryantListesi = normalizeProductVariants(Object.values(oncekiJobVaryantObj), true);
  let guncelJobVaryantListesi = faturaVaryantlariniBirlestir(oncekiJobVaryantListesi, gelenVaryantlar);

  if (satirJobId) {
    const { data: isSatirlari } = await admin
      .from("invoice_job_lines")
      .select("id,owner_state")
      .eq("job_id", satirJobId)
      .eq("product_id", mevcutId);
    if (Array.isArray(isSatirlari) && isSatirlari.length > 0) {
      satirIdler = [...new Set([...isSatirlari.map((s) => String(s.id)), satirId])];
      let satirStokToplami = 0;
      let satirStokSayildi = false;
      for (const s of isSatirlari) {
        const os = (s as { owner_state?: { stok?: unknown } | null }).owner_state;
        const deger = stokTamSayisi(os?.stok);
        if (deger !== null) {
          satirStokToplami += deger;
          satirStokSayildi = true;
        } else if (String(s.id) === satirId && eklenenStok !== null) {
          satirStokToplami += eklenenStok;
          satirStokSayildi = true;
        }
      }
      if (satirStokSayildi) {
        jobToplam = satirStokToplami;
      }
    }
    if (guncelJobVaryantListesi.length === 0 && gelenVaryantlar.length > 0) {
      guncelJobVaryantListesi = gelenVaryantlar;
    }
    prevIslemMap[satirJobId] = {
      toplam: jobToplam,
      varyantlar: Object.fromEntries(guncelJobVaryantListesi.map((v) => [v.id, v])),
      baglandiYolu: "mevcut",
    };
  }

  const mevcutGorselKaynaklari = Array.isArray(mevcutKanit?.gorselKaynaklari)
    ? mevcutKanit.gorselKaynaklari
    : [];
  const yeniGorselKaynaklari = Array.isArray(yeniKanit.gorselKaynaklari)
    ? yeniKanit.gorselKaynaklari
    : [];
  const gorselKaynaklari = [...mevcutGorselKaynaklari];
  for (const k of yeniGorselKaynaklari) {
    if (
      k &&
      typeof k === "object" &&
      !gorselKaynaklari.some(
        (m) =>
          m &&
          typeof m === "object" &&
          (m as { depoUrl?: unknown }).depoUrl === (k as { depoUrl?: unknown }).depoUrl &&
          (m as { kaynakSayfa?: unknown }).kaynakSayfa === (k as { kaynakSayfa?: unknown }).kaynakSayfa,
      )
    ) {
      gorselKaynaklari.push(k);
    }
  }

  const katalogNesnesi =
    satirCatalog && typeof satirCatalog === "object" && !Array.isArray(satirCatalog)
      ? (satirCatalog as { kaynak?: unknown })
      : null;
  const kaynak =
    (typeof mevcutKanit?.kaynak === "string" && mevcutKanit.kaynak) ||
    (typeof yeniKanit.kaynak === "string" && yeniKanit.kaynak) ||
    (typeof katalogNesnesi?.kaynak === "string" ? katalogNesnesi.kaynak : "");

  const hamTaslakSebebi =
    typeof yeniKanit.taslakSebebi === "string" && yeniKanit.taslakSebebi.trim()
      ? yeniKanit.taslakSebebi
      : typeof mevcutKanit?.taslakSebebi === "string"
        ? mevcutKanit.taslakSebebi
        : "";
  const guncelKanit: Record<string, unknown> = {
    ...(mevcutKanit ?? {}),
    ...yeniKanit,
    ...(hamTaslakSebebi ? { taslakSebebi: kural32MetinTemizle(hamTaslakSebebi) || null } : {}),
    satirId,
    satirIdler,
    ...(kaynak ? { kaynak } : {}),
    oncekiStokToplami,
    islemVaryantStoklari: prevIslemMap,
    gorselKaynaklari,
    esnafOnayladi: yeniKanit.esnafOnayladi ?? mevcutKanit?.esnafOnayladi ?? false,
    stokOnaylandi: yeniKanit.stokOnaylandi ?? mevcutKanit?.stokOnaylandi ?? false,
  };

  await admin.from("products").update({ fatura_kanit: guncelKanit }).eq("id", mevcutId);
}

async function mevcudaBagla(
  admin: SupabaseClient,
  args: KayitGirdisi,
  mevcut: Record<string, unknown>,
): Promise<FaturaKayitSonucu | null> {
  const baglandi = await satiriUrunleBagla(admin, args.satirId, String(mevcut.id));
  if (!baglandi) return null;

  const mevcutStok = typeof mevcut.stock_quantity === "number" ? mevcut.stock_quantity : null;
  const eklenenStok = typeof args.girdi.stockQuantity === "number" ? args.girdi.stockQuantity : null;
  const mevcutVaryantlar = normalizeProductVariants(mevcut.variants, true);
  const gelenHamVaryantlar = normalizeProductVariants(args.girdi.variants, true);
  const gelenVaryantlar =
    gelenHamVaryantlar.length === 1 &&
    typeof gelenHamVaryantlar[0].stockQuantity !== "number" &&
    eklenenStok !== null
      ? [{ ...gelenHamVaryantlar[0], stockQuantity: eklenenStok }]
      : gelenHamVaryantlar;
  const birlesenVaryantlar =
    mevcutVaryantlar.length > 0 || gelenVaryantlar.length > 0
      ? faturaVaryantlariniBirlestir(mevcutVaryantlar, gelenVaryantlar)
      : [];
  const varyantStoklariTam =
    birlesenVaryantlar.length > 0 &&
    birlesenVaryantlar.every((v) => typeof v.stockQuantity === "number");
  const yeniStok = varyantStoklariTam
    ? birlesenVaryantlar.reduce((toplam, v) => toplam + (v.stockQuantity ?? 0), 0)
    : mevcutStok == null && eklenenStok == null
      ? null
      : (mevcutStok ?? 0) + (eklenenStok ?? 0);
  let urunAdi = String(mevcut.name ?? args.girdi.name ?? "");
  if (birlesenVaryantlar.length > 1) {
    for (const v of birlesenVaryantlar) {
      const beden = v.options.size ?? v.options.beden ?? "";
      if (beden) urunAdi = bedensizTemizUrunAdi(urunAdi, beden);
    }
  }
  const gorseller = [
    ...new Set([
      ...(Array.isArray(mevcut.image_urls) ? mevcut.image_urls.map((adres) => String(adres)) : []),
      ...(Array.isArray(args.girdi.imageUrls) ? args.girdi.imageUrls.map((adres) => String(adres)) : []),
    ]),
  ];
  await updateRichCoreProduct({
    admin,
    productId: String(mevcut.id),
    editToken: args.editToken,
    name: urunAdi,
    description: String(mevcut.description ?? args.girdi.description ?? ""),
    priceText: String(mevcut.price_text ?? args.girdi.priceText ?? ""),
    priceAmount:
      typeof mevcut.price_amount === "number"
        ? mevcut.price_amount
        : typeof args.girdi.priceAmount === "number"
          ? args.girdi.priceAmount
          : null,
    imageUrls: gorseller,
    categoryId: String(mevcut.category_id ?? args.girdi.categoryId ?? ""),
    stockStatus: String(mevcut.stock_status ?? args.girdi.stockStatus ?? ""),
    stockQuantity: yeniStok,
    oldPriceAmount: typeof mevcut.old_price_amount === "number" ? mevcut.old_price_amount : null,
    badgeTag: typeof mevcut.badge_tag === "string" ? mevcut.badge_tag : null,
    fulfillmentRegion: typeof mevcut.fulfillment_region === "string" ? mevcut.fulfillment_region : null,
    brand: typeof mevcut.brand === "string" ? mevcut.brand : null,
    barcode: String(mevcut.barcode ?? args.girdi.barcode ?? ""),
    metadata: normalizeProductMetadata(mevcut.metadata),
    variants: birlesenVaryantlar,
    isVisible: mevcut.is_visible !== false,
  });
  if (typeof args.alisFiyati === "number" && args.alisFiyati > 0) {
    const mevcutAlis = await admin
      .from("product_purchase_prices")
      .select("amount")
      .eq("product_id", String(mevcut.id))
      .maybeSingle();
    const mevcutTutar =
      typeof mevcutAlis?.data?.amount === "number" && Number.isFinite(mevcutAlis.data.amount)
        ? mevcutAlis.data.amount
        : 0;
    const yazilacakAlis = Math.max(mevcutTutar, args.alisFiyati);
    await admin
      .from("product_purchase_prices")
      .upsert(
        {
          product_id: String(mevcut.id),
          store_id: args.storeId,
          amount: yazilacakAlis,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "product_id" },
      );
  }

  const mevcutKanit =
    mevcut.fatura_kanit && typeof mevcut.fatura_kanit === "object" && !Array.isArray(mevcut.fatura_kanit)
      ? (mevcut.fatura_kanit as Record<string, unknown>)
      : null;
  const satirJobId =
    typeof args.satirBilgisi?.job_id === "string" && args.satirBilgisi.job_id
      ? args.satirBilgisi.job_id
      : typeof args.girdi.islemKimligi === "string"
        ? args.girdi.islemKimligi
        : "";
  if (mevcutKanit !== null || Object.keys(args.kanit).length > 0 || satirJobId) {
    await faturaKanitiniSenkronla({
      admin,
      mevcutId: String(mevcut.id),
      satirId: args.satirId,
      mevcutStok,
      eklenenStok,
      gelenVaryantlar,
      mevcutKanit,
      yeniKanit: args.kanit,
      satirJobId,
      satirCatalog: args.satirBilgisi?.catalog_snapshot,
    });
  }

  return {
    durum: "kaydedildi",
    id: String(mevcut.id),
    slug: String(mevcut.slug ?? ""),
    created: false,
    kayit: "guncellendi",
  };
}

async function mevcudaBaglaVeyaMevcutDon(
  admin: SupabaseClient,
  args: KayitGirdisi,
  mevcut: Record<string, unknown>,
): Promise<FaturaKayitSonucu | null> {
  const baglanan = await mevcudaBagla(admin, args, mevcut);
  if (baglanan) return baglanan;
  const guncelSatir = await admin
    .from("invoice_job_lines")
    .select("product_id")
    .eq("id", args.satirId)
    .maybeSingle();
  if (!guncelSatir.data?.product_id) return null;
  return {
    durum: "kaydedildi",
    id: String(guncelSatir.data.product_id),
    slug: String(mevcut.slug ?? ""),
    created: false,
    kayit: "mevcut",
  };
}

export async function faturaUrununuKaydet(
  admin: SupabaseClient,
  args: { storeId: string; editToken: string; satirId: string; girdi: Record<string, unknown>; kanit: FaturaKanitOzeti; alisFiyati: number | null },
): Promise<FaturaKayitSonucu> {
  const guvenliGirdi = kural32NesneTemizle(args.girdi);
  const guvenliKanit = kural32NesneTemizle(args.kanit);
  if (guvenliKanit && typeof guvenliKanit === "object" && typeof guvenliKanit.taslakSebebi === "string") {
    const temizTaslakSebebi = kural32MetinTemizle(guvenliKanit.taslakSebebi).slice(0, 280);
    if (temizTaslakSebebi) guvenliKanit.taslakSebebi = temizTaslakSebebi;
    else delete guvenliKanit.taslakSebebi;
  }
  const guvenliArgs = { ...args, girdi: guvenliGirdi, kanit: guvenliKanit };
  let satirDurumu = await admin
    .from("invoice_job_lines")
    .select("job_id,product_id,merge_candidate_product_id,merge_decision,catalog_snapshot")
    .eq("id", args.satirId)
    .maybeSingle();
  if (satirDurumu.error) {
    satirDurumu = await admin
      .from("invoice_job_lines")
      .select("product_id")
      .eq("id", args.satirId)
      .maybeSingle();
  }
  const bagliSatir = Boolean(satirDurumu.data?.product_id);
  if (!satirDurumu.error && !bagliSatir) {
    const mevcut = await ayniUrunuBul(admin, args.storeId, guvenliGirdi);
    if (mevcut) {
      const mevcutKanit =
        mevcut.fatura_kanit && typeof mevcut.fatura_kanit === "object" && !Array.isArray(mevcut.fatura_kanit)
          ? (mevcut.fatura_kanit as { islemVaryantStoklari?: Record<string, unknown> })
          : null;
      const satirJobId =
        typeof (satirDurumu.data as { job_id?: unknown } | null)?.job_id === "string"
          ? String((satirDurumu.data as { job_id?: unknown }).job_id)
          : typeof guvenliGirdi.islemKimligi === "string"
            ? guvenliGirdi.islemKimligi
            : "";
      const mevcutIslemMap =
        mevcutKanit?.islemVaryantStoklari && typeof mevcutKanit.islemVaryantStoklari === "object"
          ? mevcutKanit.islemVaryantStoklari
          : null;
      const mevcutJobKaydi =
        satirJobId && mevcutIslemMap && Object.hasOwn(mevcutIslemMap, satirJobId)
          ? (mevcutIslemMap[satirJobId] as { baglandiYolu?: unknown } | undefined)
          : undefined;
      const baskaIslemVar = Boolean(
        satirJobId &&
          mevcutIslemMap &&
          Object.keys(mevcutIslemMap).some((anahtar) => anahtar !== satirJobId),
      );
      const ayniIslemGrubu = Boolean(
        satirJobId &&
          mevcutJobKaydi &&
          !baskaIslemVar &&
          mevcutJobKaydi.baglandiYolu !== "mevcut",
      );
      if (!ayniIslemGrubu) {
        const baglanan = await mevcudaBaglaVeyaMevcutDon(
          admin,
          { ...guvenliArgs, satirBilgisi: satirDurumu.data as { job_id?: unknown; catalog_snapshot?: unknown } },
          mevcut,
        );
        if (baglanan) return baglanan;
      }
    }

    if (!String(guvenliGirdi.barcode ?? "").trim()) {
      const karar = String((satirDurumu.data as { merge_decision?: unknown } | null)?.merge_decision ?? "");
      if (karar !== "ayri") {
        const kayitliAdayId = String((satirDurumu.data as { merge_candidate_product_id?: unknown } | null)?.merge_candidate_product_id ?? "");
        const aday = kayitliAdayId
          ? await urunKimligiyleOku(admin, args.storeId, kayitliAdayId)
          : await ayniUrunAdayiBul(admin, args.storeId, guvenliGirdi);
        if (aday) {
          if (karar === "birlestir") {
            const baglanan = await mevcudaBaglaVeyaMevcutDon(
              admin,
              { ...guvenliArgs, satirBilgisi: satirDurumu.data as { job_id?: unknown; catalog_snapshot?: unknown } },
              aday,
            );
            if (baglanan) return baglanan;
          } else if (String(aday.id) !== kayitliAdayId) {
            await admin
              .from("invoice_job_lines")
              .update({ merge_candidate_product_id: String(aday.id) })
              .eq("id", args.satirId);
          }
          return {
            durum: "onay-bekliyor",
            aday: { id: String(aday.id), ad: String(aday.name ?? "") },
          };
        }
      }
    }
  }
  const { data, error } = await admin.rpc("save_invoice_product", {
    p_store_id: args.storeId,
    p_edit_token: args.editToken,
    p_line_id: args.satirId,
    p_product: guvenliGirdi,
    p_evidence: guvenliKanit,
    p_purchase_price: args.alisFiyati,
  });
  if (error || data?.success !== true || !data.id) throw new Error(error?.message || "FATURA_KAYDI_TAMAMLANAMADI");
  return {
    durum: "kaydedildi",
    id: String(data.id),
    slug: String(data.slug ?? ""),
    created: data.created === true,
    kayit: data.kayit,
  };
}

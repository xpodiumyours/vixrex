import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { islemiYukle, islemYaniti, sahipDurumunuTemizle, type KayitliIslem, type SahipDurumu } from "@/lib/faturaIslemOku";
import { faturaTaslaklari } from "@/lib/faturaTaslagi";
import { faturaUrununuKaydet, satiriDogrula, satiriUrunleBagla } from "@/lib/faturaUrunBaglantisi";
import { kayitliFaturaKatalogunuUygula, faturaUrunGorselleriniAktar } from "@/lib/faturaUrunHazirlama";
import { urunGirdisiniHazirla, type HazirUrunGirdisi } from "@/lib/productIntake";
import { faturaKatalogMetadatasi } from "@/lib/faturaUrunIcerigi";
import {
  bedensizTemizUrunAdi,
  faturaBedenGrupAnahtari,
  faturaVaryantiOlustur,
  faturaVaryantlariniBirlestir,
  gecerliBedenMi,
  kokModelKoduCoz,
} from "@/lib/faturaKokModel";
import { barkodDenetimi } from "@/lib/faturaKapiDenetimi";
import type { ProductAttributeValue, ProductMetadata } from "@/lib/productRichData";
import { FATURA_MIN_PRODUCT_IMAGES } from "@/lib/productImagePolicy";
import {
  faturaBaslangicZamani,
  faturaOzetSatiri,
  faturaOzetiniKaydet,
  gecenSaniye,
  mevcutFaturaOzeti,
  tamamlanmisOzetSatiri,
} from "@/lib/faturaOzeti";

export interface OtomatikTaslakRaporu {
  kaydedildi: number;
  atlandi: number;
  bekleyen: number;
  /** Kart açılmadı, esnafın "aynı ürün mü" cevabı bekleniyor. */
  birlestirmeBekleyen: number;
  /** Görseli olmayan kart sayısı. */
  gorselsiz: number;
  hatalar: string[];
}

function fiyat(ham: string): number | null {
  const temiz = ham.trim().replace(/\s/g, "");
  const sayi = Number(temiz.includes(",") ? temiz.replace(/\./g, "").replace(",", ".") : temiz);
  return temiz && Number.isFinite(sayi) && sayi > 0 ? sayi : null;
}

function stok(ham: string): number | null {
  const sayi = Number(ham);
  return ham.trim() && Number.isSafeInteger(sayi) && sayi >= 0 ? sayi : null;
}

async function ilkSahipDurumu(
  admin: SupabaseClient,
  satir: KayitliIslem["satirlar"][number],
): Promise<{ durum: SahipDurumu | null; bagli: boolean }> {
  if (satir.sahipDurumu) return { durum: satir.sahipDurumu, bagli: false };
  const durum: SahipDurumu = {
    satisFiyati: "", stok: satir.adet === null ? "" : String(satir.adet),
    stokOnaylandi: false, kategoriId: "", onayli: false, esnafGorselleri: [],
  };
  const yazma = await admin.from("invoice_job_lines")
    .update({ owner_state: durum, owner_state_updated_at: new Date().toISOString() })
    .eq("id", satir.satirId).is("owner_state", null).is("product_id", null)
    .select("owner_state,product_id").maybeSingle();
  if (yazma.error) throw new Error("Fatura seçimleri saklanamadı.");
  if (yazma.data) return { durum: sahipDurumunuTemizle(yazma.data.owner_state), bagli: Boolean(yazma.data.product_id) };
  const guncel = await admin.from("invoice_job_lines").select("owner_state,product_id")
    .eq("id", satir.satirId).maybeSingle();
  if (guncel.error || !guncel.data) throw new Error("Fatura satırı okunamadı.");
  return { durum: sahipDurumunuTemizle(guncel.data.owner_state), bagli: Boolean(guncel.data.product_id) };
}

const ESZAMANLI_TASLAK_SAYISI = 12;

interface TaslakAraDurum {
  islenenSayisi?: number;
  toplamSayisi?: number;
  atlananSatirlar?: Record<string, string>;
  gorselTurSayisi?: number;
  guncellendi?: string;
}

function kanonikSatirIndeksi(satir: KayitliIslem["satirlar"][number], sira: number, toplam: number): number | null {
  const ham = satir.katalog?.canonicalRowId ?? satir.canonicalRowId;
  if (typeof ham !== "string" || !/^[1-9]\d*$/.test(ham)) return null;
  const hedef = Number(ham) - 1;
  if (hedef < 0 || hedef >= toplam || hedef === sira) return null;
  return hedef;
}

async function tekSatirTaslakIsle(
  admin: SupabaseClient,
  storeId: string,
  slug: string,
  storeData: { edit_token: string; name: string },
  kayit: KayitliIslem,
  satir: KayitliIslem["satirlar"][number],
  sira: number,
  sonTarih: number,
  olusanUrunIdleri: Map<number, string>,
  kategoriOnbellegi: Map<string, { id: string; templateKey: string }>,
): Promise<void> {
  const dogrulanmis = await satiriDogrula(admin, storeId,
    { islemKimligi: kayit.islemKimligi, satirSirasi: sira }, satir.sonuc);
  if (!dogrulanmis || dogrulanmis.satirId !== satir.satirId) throw new Error("Fatura satırı doğrulanamadı.");
  if (dogrulanmis.urunId) return;
  const sahip = await ilkSahipDurumu(admin, satir);
  if (sahip.bagli) return;
  if (!sahip.durum) throw new Error("Fatura seçimleri okunamadı.");
  const kanonikSira = kanonikSatirIndeksi(satir, sira, kayit.satirlar.length);
  const kanonikUrunId = kanonikSira !== null ? olusanUrunIdleri.get(kanonikSira) : undefined;
  const grupAnahtari = faturaBedenGrupAnahtari(satir);
  const cokluBedenGrubu = Boolean(
    grupAnahtari &&
      kayit.satirlar.filter((diger) => faturaBedenGrupAnahtari(diger) === grupAnahtari).length > 1,
  );
  if (kanonikUrunId && dogrulanmis.sonuc !== "kanitli" && typeof satiriUrunleBagla === "function") {
    await satiriUrunleBagla(admin, dogrulanmis.satirId, kanonikUrunId);
    olusanUrunIdleri.set(sira, kanonikUrunId);
    return;
  }
  const durum = sahip.durum;
  const satisFiyati = fiyat(durum.satisFiyati);
  const stokSayisi = stok(durum.stok);
  const katalog = satir.katalog;
  const barkodKontrolu = barkodDenetimi(satir.barkod);
  const barkodGecerli = !barkodKontrolu || barkodKontrolu.gecti;
  const kokModel = kokModelKoduCoz(satir.model, satir.beden);
  const hamAd = katalog?.resmiAd || satir.ad || satir.model || satir.barkod || satir.hamSatir || "";
  const temizAd = cokluBedenGrubu ? bedensizTemizUrunAdi(hamAd, satir.beden) : hamAd;
  const metadata: ProductMetadata = katalog
    ? faturaKatalogMetadatasi(katalog)
    : { lunaInvoice: true };
  const ekBilgiler: ProductAttributeValue[] = [];
  if (!barkodGecerli) {
    ekBilgiler.push({
      key: "rawBarcode", label: "Faturadaki barkod (kontrol hanesi tutmadı)",
      value: String(satir.barkod),
    });
  }
  const faturaMarkasi = (satir.marka ?? "").trim();
  if (katalog && katalog.marka.trim() && faturaMarkasi && katalog.marka.trim() !== faturaMarkasi) {
    ekBilgiler.push({ key: "officialBrand", label: "Resmî marka", value: katalog.marka.trim() });
  }
  const hazirlik = await urunGirdisiniHazirla({
    admin, storeId, storeName: storeData.name,
    gorselPolitikasi: "toplu", lunaVaryantlariniKoru: true,
    enAzGorsel: FATURA_MIN_PRODUCT_IMAGES,
    govde: {
      name: temizAd,
      description: katalog?.aciklama ?? "", brand: satir.marka || katalog?.marka,
      barcode: barkodGecerli ? satir.barkod : "", categoryId: "",
      priceText: satisFiyati === null ? "" : `${satisFiyati} TL`,
      imageUrls: [...new Set([...(katalog?.gorseller ?? []), ...durum.esnafGorselleri])],
      stockQuantity: stokSayisi,
      metadata: {
        ...(satir.model ? { identifiers: { sku: cokluBedenGrubu && kokModel ? kokModel : satir.model } } : {}),
        ...metadata,
        ...(ekBilgiler.length
          ? { attributes: [...(metadata.attributes ?? []), ...ekBilgiler] }
          : {}),
      },
    },
  });
  if (hazirlik.durum === "reddedildi") throw new Error(hazirlik.sebep);
  const katalogHatasi = await kayitliFaturaKatalogunuUygula({
    admin, storeId, editToken: storeData.edit_token, girdi: hazirlik.girdi,
    satir: dogrulanmis, kategoriOnbellegi,
  });
  if (katalogHatasi) throw new Error(katalogHatasi);
  if (cokluBedenGrubu && temizAd) {
    hazirlik.girdi.name = temizAd;
  }
  const medya = await faturaUrunGorselleriniAktar({
    admin, slug, girdi: hazirlik.girdi, satir: dogrulanmis, sonTarih,
  });
  const aktifBeden = (satir.beden || katalog?.beden || "").trim();
  const aktifRenk = (satir.varyant || katalog?.varyant || "").trim();
  const guncelVaryantlar = gecerliBedenMi(aktifBeden)
    ? faturaVaryantlariniBirlestir(hazirlik.girdi.variants, [
        faturaVaryantiOlustur({
          renk: aktifRenk,
          beden: aktifBeden,
          model: satir.model,
          barkod: barkodGecerli ? satir.barkod : "",
          stok: stokSayisi,
          satisFiyati,
        }),
      ])
    : hazirlik.girdi.variants;
  const kayitSonucu = await faturaUrununuKaydet(admin, {
    storeId, editToken: storeData.edit_token, satirId: dogrulanmis.satirId,
    girdi: {
      ...hazirlik.girdi,
      ...(kokModel ? { kokModelKodu: kokModel } : {}),
      variants: guncelVaryantlar,
      islemKimligi: kayit.islemKimligi,
      imageUrls: medya.urunGorselleri,
      sortOrder: sira,
    },
    kanit: {
      automaticDraft: true, kartDurumu: dogrulanmis.sonuc,
      stokOnaylandi: durum.stokOnaylandi, esnafOnayladi: durum.onayli,
      sablonTam: true, ureticiGorsel: false,
      gorselDurumu: medya.gorselDurumu, gorselKaynaklari: medya.gorselKaynaklari,
      gorselRedleri: medya.gorselRedleri,
    },
    alisFiyati: dogrulanmis.alisBirimFiyati,
  });
  if (kayitSonucu.durum === "onay-bekliyor") return;
  olusanUrunIdleri.set(sira, kayitSonucu.id);
}

async function paralelTaslakGrubuIsle(
  grup: Array<{ satir: KayitliIslem["satirlar"][number]; sira: number }>,
  sonTarih: number,
  rapor: OtomatikTaslakRaporu,
  atlananSatirlar: Record<string, string>,
  buTurHataSatirlari: Set<string>,
  isleyici: (eleman: { satir: KayitliIslem["satirlar"][number]; sira: number }) => Promise<void>,
): Promise<boolean> {
  if (!grup.length) return true;
  let sonraki = 0;
  let durdu = false;
  const isciSayisi = Math.min(grup.length >= 10 ? ESZAMANLI_TASLAK_SAYISI : 4, grup.length);
  const isci = async () => {
    while (true) {
      if (durdu || Date.now() + 15_000 >= sonTarih) {
        durdu = true;
        return;
      }
      const indeks = sonraki;
      sonraki += 1;
      if (indeks >= grup.length) return;
      const eleman = grup[indeks];
      try {
        await isleyici(eleman);
      } catch (err) {
        const mesaj = err instanceof Error ? err.message : "Ürün taslağı kaydedilemedi.";
        rapor.hatalar.push(mesaj);
        rapor.atlandi += 1;
        atlananSatirlar[eleman.satir.satirId] = mesaj;
        buTurHataSatirlari.add(eleman.satir.satirId);
      }
    }
  };
  await Promise.all(Array.from({ length: isciSayisi }, () => isci()));
  return !durdu;
}

async function bekleyenGorselAktarimlariniTamamla(args: {
  admin: SupabaseClient;
  storeId: string;
  slug: string;
  kayit: KayitliIslem;
  bekleyen: ReadonlyMap<string, unknown>;
  sonTarih: number;
}): Promise<{ kalan: number; tamamlanan: number; hatali: number }> {
  const { admin, storeId, slug, kayit, bekleyen, sonTarih } = args;
  const hedefler: Array<{ satir: KayitliIslem["satirlar"][number]; sira: number }> = [];
  const gorulen = new Set<string>();
  kayit.satirlar.forEach((satir, sira) => {
    if (!satir.urunId || !bekleyen.has(satir.urunId) || gorulen.has(satir.urunId)) return;
    gorulen.add(satir.urunId);
    hedefler.push({ satir, sira });
  });
  let kalan = bekleyen.size;
  let tamamlanan = 0;
  let hatali = 0;
  for (let i = 0; i < hedefler.length; i += ESZAMANLI_TASLAK_SAYISI) {
    await Promise.all(
      hedefler.slice(i, i + ESZAMANLI_TASLAK_SAYISI).map(async ({ satir, sira }) => {
        const urunId = satir.urunId;
        if (!urunId) return;
        try {
          const dogrulanmis = await satiriDogrula(admin, storeId,
            { islemKimligi: kayit.islemKimligi, satirSirasi: sira }, satir.sonuc);
          if (!dogrulanmis) return;
          const girdi: HazirUrunGirdisi = {
            name: (dogrulanmis.urunAdi || satir.ad || "Ürün").trim(), description: "",
            priceText: "", priceAmount: null, imageUrls: [...dogrulanmis.izinliGorseller],
            categoryId: "", brand: satir.marka || null, barcode: satir.barkod || null,
            stockQuantity: null, stockStatus: null, metadata: {}, variants: [],
          };
          const medya = await faturaUrunGorselleriniAktar({ admin, slug, girdi, satir: dogrulanmis, sonTarih });
          const mevcutKanit = bekleyen.get(urunId);
          const { error } = await admin.from("products").update({
            image_urls: medya.urunGorselleri,
            fatura_kanit: {
              ...(mevcutKanit && typeof mevcutKanit === "object" ? (mevcutKanit as Record<string, unknown>) : {}),
              gorselDurumu: medya.gorselDurumu,
              gorselKaynaklari: medya.gorselKaynaklari,
              gorselRedleri: medya.gorselRedleri,
            },
            updated_at: new Date().toISOString(),
          }).eq("id", urunId).eq("store_id", storeId);
          if (error) {
            hatali += 1;
            return;
          }
          if (medya.gorselDurumu === "depoda") tamamlanan += 1;
          if (medya.gorselDurumu !== "aktarim-bekliyor") kalan -= 1;
        } catch {
          hatali += 1;
          return;
        }
      }),
    );
  }
  return { kalan, tamamlanan, hatali };
}

export function faturaTaslakDurumOzeti(kayit: KayitliIslem): {
  eksikSayisi: number;
  hazirKartSayisi: number;
  toplamKartSayisi: number;
} {
  const toplamKartSayisi = kayit.satirlar.length;
  const hazirKartSayisi = kayit.satirlar.filter((satir) => Boolean(satir.urunId)).length;
  const birlestirmeBekleyen = kayit.satirlar.filter(
    (satir) => !satir.urunId && Boolean(satir.birlestirmeAdayi),
  ).length;
  const eksikSayisi = Math.max(0, toplamKartSayisi - hazirKartSayisi - birlestirmeBekleyen);
  return { eksikSayisi, hazirKartSayisi, toplamKartSayisi };
}

export async function faturaArkaPlanTaslakGerekliMi(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
): Promise<boolean> {
  const [islem, kosu] = await Promise.all([
    admin
      .from("invoice_jobs")
      .select("same_purchase_of")
      .eq("id", islemKimligi)
      .eq("store_id", storeId)
      .maybeSingle(),
    admin
      .from("invoice_provider_runs")
      .select("error_code")
      .eq("job_id", islemKimligi)
      .eq("store_id", storeId)
      .eq("state", "processed")
      .limit(1)
      .maybeSingle(),
  ]);
  if (islem.data?.same_purchase_of) return false;
  if (kosu.data?.error_code === "FATURA_TASLAKLARI_EKSIK") return false;
  return true;
}

function kesifDurumuNesnesi(ham: unknown): Record<string, unknown> {
  if (!ham || typeof ham !== "object" || Array.isArray(ham)) return {};
  return { ...(ham as Record<string, unknown>) };
}

export async function faturaArkaPlanTaslakKirasiAl(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
  kiraSuresiMs = 210_000,
): Promise<{ alindi: true; token: string } | { alindi: false }> {
  if (typeof admin?.from !== "function") {
    return { alindi: true, token: randomUUID() };
  }
  const sorgu = admin.from("invoice_jobs");
  if (typeof sorgu?.select !== "function" || typeof sorgu?.update !== "function") {
    return { alindi: true, token: randomUUID() };
  }
  const mevcut = await sorgu
    .select("discovery_state")
    .eq("id", islemKimligi)
    .eq("store_id", storeId)
    .maybeSingle();
  if (mevcut.error) return { alindi: false };
  const mevcutDurum = kesifDurumuNesnesi(mevcut.data?.discovery_state);
  const mevcutBitis = typeof mevcutDurum.taslakKiraBitis === "string" ? mevcutDurum.taslakKiraBitis : null;
  if (mevcutBitis) {
    const bitisMs = Date.parse(mevcutBitis);
    if (Number.isFinite(bitisMs) && bitisMs > Date.now()) {
      return { alindi: false };
    }
  }
  const token = randomUUID();
  const bitis = new Date(Date.now() + kiraSuresiMs).toISOString();
  const yeniDurum = {
    ...mevcutDurum,
    taslakKiraToken: token,
    taslakKiraBitis: bitis,
  };
  const oncekiToken = typeof mevcutDurum.taslakKiraToken === "string" ? mevcutDurum.taslakKiraToken : null;
  const temelGuncelleme = admin
    .from("invoice_jobs")
    .update({ discovery_state: yeniDurum })
    .eq("id", islemKimligi)
    .eq("store_id", storeId);
  const kosulluGuncelleme =
    oncekiToken !== null
      ? temelGuncelleme.eq("discovery_state->>taslakKiraToken", oncekiToken)
      : typeof temelGuncelleme.is === "function"
        ? temelGuncelleme.is("discovery_state->>taslakKiraToken", null)
        : temelGuncelleme;
  const guncelleme = await kosulluGuncelleme.select("id").maybeSingle();
  if (!guncelleme.error && guncelleme.data?.id) {
    return { alindi: true, token };
  }
  return { alindi: false };
}

export async function faturaArkaPlanTaslakKirasiniBirak(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
  token: string,
): Promise<void> {
  if (!token || typeof admin?.from !== "function") return;
  try {
    const sorgu = admin.from("invoice_jobs");
    if (typeof sorgu?.select !== "function" || typeof sorgu?.update !== "function") return;
    const mevcut = await sorgu
      .select("discovery_state")
      .eq("id", islemKimligi)
      .eq("store_id", storeId)
      .maybeSingle();
    const mevcutDurum = kesifDurumuNesnesi(mevcut.data?.discovery_state);
    if (mevcutDurum.taslakKiraToken !== token) return;
    delete mevcutDurum.taslakKiraToken;
    delete mevcutDurum.taslakKiraBitis;
    await admin
      .from("invoice_jobs")
      .update({ discovery_state: mevcutDurum })
      .eq("id", islemKimligi)
      .eq("store_id", storeId)
      .eq("discovery_state->>taslakKiraToken", token);
  } catch {
    return;
  }
}

function atlananSatirHaritasi(discovery: Record<string, unknown>): Record<string, string> {
  const ara = discovery.taslakAraDurum;
  if (!ara || typeof ara !== "object" || Array.isArray(ara)) return {};
  const atlanan = (ara as { atlananSatirlar?: unknown }).atlananSatirlar;
  if (!atlanan || typeof atlanan !== "object" || Array.isArray(atlanan)) return {};
  const sonuc: Record<string, string> = {};
  for (const [satirId, mesaj] of Object.entries(atlanan as Record<string, unknown>)) {
    if (typeof mesaj === "string" && mesaj.trim()) {
      sonuc[satirId] = mesaj;
    }
  }
  return sonuc;
}

async function taslakAraDurumuGuncelle(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
  araDurum: TaslakAraDurum | null,
): Promise<void> {
  if (typeof admin?.from !== "function") return;
  const sorgu = admin.from("invoice_jobs");
  if (typeof sorgu?.select !== "function" || typeof sorgu?.update !== "function") return;
  const mevcut = await sorgu
    .select("discovery_state")
    .eq("id", islemKimligi)
    .eq("store_id", storeId)
    .maybeSingle();
  if (mevcut.error) return;
  const mevcutDurum = kesifDurumuNesnesi(mevcut.data?.discovery_state);
  if (araDurum === null && !Object.hasOwn(mevcutDurum, "taslakAraDurum")) return;
  const yeniDurum = { ...mevcutDurum };
  if (araDurum === null) {
    delete yeniDurum.taslakAraDurum;
  } else {
    yeniDurum.taslakAraDurum = araDurum;
  }
  await admin
    .from("invoice_jobs")
    .update({ discovery_state: yeniDurum })
    .eq("id", islemKimligi)
    .eq("store_id", storeId);
}

function bekleyenTaslakYaniti(kayit: KayitliIslem, rapor: OtomatikTaslakRaporu): Record<string, unknown> {
  const { hazirKartSayisi, toplamKartSayisi } = faturaTaslakDurumOzeti(kayit);
  return {
    ...islemYaniti(kayit),
    tamam: false,
    hazirlaniyor: true,
    hazirKartSayisi,
    toplamKartSayisi,
    taslaklar: faturaTaslaklari(kayit.satirlar, kayit.islemKimligi),
    otomatikTaslakRaporu: rapor,
  };
}

export async function faturaTaslakYanitiniHazirla(
  admin: SupabaseClient,
  storeId: string,
  slug: string,
  kayit: KayitliIslem,
  secenekler?: { kiraToken?: string; sonTarihMs?: number },
): Promise<Record<string, unknown>> {
  const rapor: OtomatikTaslakRaporu = {
    kaydedildi: kayit.satirlar.filter((satir) => satir.urunId).length,
    atlandi: 0, bekleyen: 0, birlestirmeBekleyen: 0, gorselsiz: 0, hatalar: [],
  };
  let guncelKayit = kayit;
  const tumEksik = kayit.satirlar.map((satir, sira) => ({ satir, sira })).filter(({ satir }) => !satir.urunId);
  const sonTarih = Date.now() + (secenekler?.sonTarihMs ?? 180_000);
  const kategoriOnbellegi = new Map<string, { id: string; templateKey: string }>();
  const oncekiDiscovery = kesifDurumuNesnesi(kayit.aramaDurumu);
  const oncekiAtlanan = atlananSatirHaritasi(oncekiDiscovery);
  const oncekiAraDurum =
    oncekiDiscovery.taslakAraDurum && typeof oncekiDiscovery.taslakAraDurum === "object" && !Array.isArray(oncekiDiscovery.taslakAraDurum)
      ? (oncekiDiscovery.taslakAraDurum as TaslakAraDurum)
      : null;
  let gorselTurSayisi =
    typeof oncekiAraDurum?.gorselTurSayisi === "number" && Number.isFinite(oncekiAraDurum.gorselTurSayisi)
      ? oncekiAraDurum.gorselTurSayisi
      : 0;
  const tumAtlanan: Record<string, string> = { ...oncekiAtlanan };
  const buTurHataSatirlari = new Set<string>();
  const olusanUrunIdleri = new Map<number, string>();
  kayit.satirlar.forEach((satir, sira) => {
    if (satir.urunId) olusanUrunIdleri.set(sira, satir.urunId);
  });
  let icKiraToken: string | null = null;
  let genelHata = false;
  try {
    if (tumEksik.length > 0) {
      try {
        const islem = await admin.from("invoice_jobs").select("same_purchase_of,discovery_state")
          .eq("id", kayit.islemKimligi).eq("store_id", storeId).maybeSingle();
        if (islem.error || !islem.data) throw new Error("Fatura kaydı doğrulanamadı.");
        const tazeDiscovery = kesifDurumuNesnesi(islem.data.discovery_state);
        const tazeAtlanan = atlananSatirHaritasi(tazeDiscovery);
        for (const [satirId, mesaj] of Object.entries(tazeAtlanan)) {
          if (!Object.hasOwn(tumAtlanan, satirId)) tumAtlanan[satirId] = mesaj;
        }
        if (!islem.data.same_purchase_of) {
          const islenebilirEksik = tumEksik.filter(
            ({ satir }) => !Object.hasOwn(tumAtlanan, satir.satirId),
          );
          const bagimsizEksik = islenebilirEksik.filter(
            ({ satir, sira }) => kanonikSatirIndeksi(satir, sira, kayit.satirlar.length) === null,
          );
          const mukerrerEksik = islenebilirEksik.filter(
            ({ satir, sira }) => kanonikSatirIndeksi(satir, sira, kayit.satirlar.length) !== null,
          );
          if (islenebilirEksik.length > 0) {
            const store = await admin.from("stores").select("id,edit_token,name")
              .eq("id", storeId).eq("slug", slug).maybeSingle();
            if (store.error || !store.data?.edit_token) throw new Error("Vitrin kayıt yetkisi doğrulanamadı.");
            if (!secenekler?.kiraToken) {
              const aktifKiraBitis =
                typeof tazeDiscovery.taslakKiraBitis === "string"
                  ? Date.parse(tazeDiscovery.taslakKiraBitis)
                  : Number(tazeDiscovery.taslakKiraBitis ?? 0);
              if (
                typeof tazeDiscovery.taslakKiraToken === "string" &&
                tazeDiscovery.taslakKiraToken &&
                Number.isFinite(aktifKiraBitis) &&
                aktifKiraBitis > Date.now()
              ) {
                return bekleyenTaslakYaniti(kayit, rapor);
              }
              if (Object.hasOwn(islem.data, "discovery_state")) {
                const kira = await faturaArkaPlanTaslakKirasiAl(admin, storeId, kayit.islemKimligi);
                if (!kira.alindi) return bekleyenTaslakYaniti(kayit, rapor);
                icKiraToken = kira.token;
              }
            }
            const storeData = { edit_token: store.data.edit_token, name: store.data.name };
            const zamanYetti = await paralelTaslakGrubuIsle(
              bagimsizEksik,
              sonTarih,
              rapor,
              tumAtlanan,
              buTurHataSatirlari,
              ({ satir, sira }) =>
                tekSatirTaslakIsle(
                  admin,
                  storeId,
                  slug,
                  storeData,
                  kayit,
                  satir,
                  sira,
                  sonTarih,
                  olusanUrunIdleri,
                  kategoriOnbellegi,
                ),
            );
            if (zamanYetti) {
              for (const { satir, sira } of mukerrerEksik) {
                if (Date.now() + 15_000 >= sonTarih) break;
                try {
                  await tekSatirTaslakIsle(
                    admin,
                    storeId,
                    slug,
                    storeData,
                    kayit,
                    satir,
                    sira,
                    sonTarih,
                    olusanUrunIdleri,
                    kategoriOnbellegi,
                  );
                } catch (err) {
                  const mesaj = err instanceof Error ? err.message : "Ürün taslağı kaydedilemedi.";
                  rapor.hatalar.push(mesaj);
                  rapor.atlandi += 1;
                  tumAtlanan[satir.satirId] = mesaj;
                  buTurHataSatirlari.add(satir.satirId);
                }
              }
            }
          }
          const yenilenen = await islemiYukle(admin, storeId, kayit.islemKimligi);
          if (!yenilenen?.satirlar.length) throw new Error("Ürün taslağının kalıcı kaydı doğrulanamadı.");
          guncelKayit = yenilenen;
          rapor.kaydedildi = yenilenen.satirlar.filter((satir) => satir.urunId).length;
          rapor.birlestirmeBekleyen = yenilenen.satirlar.filter(
            (satir) => !satir.urunId && satir.birlestirmeAdayi,
          ).length;
          rapor.bekleyen = yenilenen.satirlar.filter(
            (satir) => !satir.urunId && !satir.birlestirmeAdayi && !Object.hasOwn(tumAtlanan, satir.satirId),
          ).length;
        }
      } catch (err) {
        genelHata = true;
        rapor.hatalar.push(err instanceof Error ? err.message : "Ürün taslağı kaydedilemedi.");
        rapor.atlandi = Math.max(rapor.atlandi, 1);
        const yenilenen = await islemiYukle(admin, storeId, kayit.islemKimligi).catch(() => null);
        if (yenilenen?.satirlar.length) guncelKayit = yenilenen;
        rapor.birlestirmeBekleyen = guncelKayit.satirlar.filter(
          (satir) => !satir.urunId && satir.birlestirmeAdayi,
        ).length;
        rapor.bekleyen = 0;
      }
    }
    const bagliIdler = [...new Set(guncelKayit.satirlar.flatMap((satir) => satir.urunId ? [satir.urunId] : []))];
    rapor.kaydedildi = 0;
    const gorselUyarilari: string[] = [];
    let gorselliSayisi: number | null = bagliIdler.length ? null : 0;
    const gorselBekleyen = new Map<string, unknown>();
    if (bagliIdler.length) {
      const urunler = await admin.from("products").select("id,is_visible,fatura_kanit,image_urls")
        .eq("store_id", storeId).in("id", bagliIdler);
      if (urunler.error || !Array.isArray(urunler.data)) {
        rapor.hatalar.push("Kayıtlı ürün taslakları doğrulanamadı.");
      } else {
        rapor.kaydedildi = urunler.data.filter((urun) => urun.is_visible === false).length;
        rapor.gorselsiz = urunler.data.filter(
          (urun) => (urun.fatura_kanit as { gorselDurumu?: string } | null)?.gorselDurumu === "gorsel-yok",
        ).length;
        gorselliSayisi = urunler.data.filter(
          (urun) => Array.isArray(urun.image_urls) && urun.image_urls.length > 0,
        ).length;
        if (rapor.gorselsiz > 0) {
          gorselUyarilari.push(`${rapor.gorselsiz} kart görselsiz kaydedildi.`);
        }
        for (const urun of urunler.data) {
          const kanit = urun.fatura_kanit as { gorselDurumu?: string } | null;
          if (
            kanit?.gorselDurumu === "aktarim-bekliyor" &&
            (!Array.isArray(urun.image_urls) || urun.image_urls.length === 0)
          ) {
            gorselBekleyen.set(String(urun.id), urun.fatura_kanit);
          }
        }
      }
    }
    let gorselSonuc = { kalan: gorselBekleyen.size, tamamlanan: 0, hatali: 0 };
    if (gorselSonuc.kalan > 0 && gorselTurSayisi < 2 && Date.now() + 15_000 < sonTarih) {
      gorselSonuc = await bekleyenGorselAktarimlariniTamamla({
        admin, storeId, slug, kayit: guncelKayit, bekleyen: gorselBekleyen, sonTarih,
      });
      gorselTurSayisi += 1;
    }
    const gorselDevamEdiyor = gorselSonuc.kalan > 0 && gorselTurSayisi < 2;
    if (gorselliSayisi !== null) gorselliSayisi += gorselSonuc.tamamlanan;
    if (gorselSonuc.hatali > 0) {
      gorselUyarilari.push(`${gorselSonuc.hatali} ürün fotoğrafı aktarılamadı.`);
    }
    if (gorselSonuc.kalan > 0) {
      gorselUyarilari.push("Bazı ürün fotoğrafları henüz aktarılamadı. Kartları düzenleyip yeniden kaydedebilirsin.");
    }
    if (rapor.bekleyen === 0 && !genelHata) {
      const eksikSatirIdleri = new Set(
        guncelKayit.satirlar.filter((satir) => !satir.urunId).map((satir) => satir.satirId),
      );
      for (const [satirId, mesaj] of Object.entries(tumAtlanan)) {
        if (eksikSatirIdleri.has(satirId) && !buTurHataSatirlari.has(satirId)) {
          rapor.hatalar.push(mesaj);
          rapor.atlandi += 1;
        }
      }
    }
    const kayitHatasiVar = rapor.hatalar.length > 0;
    const devamEdiyor = rapor.bekleyen > 0 || gorselDevamEdiyor;
    rapor.hatalar.push(...gorselUyarilari);
    const durum = await admin.from("invoice_provider_runs")
      .update({ error_code: !devamEdiyor && kayitHatasiVar ? "FATURA_TASLAKLARI_EKSIK" : null })
      .eq("job_id", kayit.islemKimligi).eq("store_id", storeId).eq("state", "processed");
    if (durum.error) rapor.hatalar.push("Taslak kayıt durumu saklanamadı.");
    const hazirlaniyor = devamEdiyor && !durum.error;
    if (hazirlaniyor) {
      await taslakAraDurumuGuncelle(admin, storeId, kayit.islemKimligi, {
        islenenSayisi: bagliIdler.length,
        toplamSayisi: guncelKayit.satirlar.length,
        atlananSatirlar: tumAtlanan,
        gorselTurSayisi,
        guncellendi: new Date().toISOString(),
      });
    } else if (gorselSonuc.kalan > 0 && gorselTurSayisi > 0) {
      await taslakAraDurumuGuncelle(admin, storeId, kayit.islemKimligi, {
        islenenSayisi: bagliIdler.length,
        toplamSayisi: guncelKayit.satirlar.length,
        atlananSatirlar: tumAtlanan,
        gorselTurSayisi,
        guncellendi: new Date().toISOString(),
      });
    } else if (!kayitHatasiVar && !durum.error) {
      await taslakAraDurumuGuncelle(admin, storeId, kayit.islemKimligi, null);
    } else if (Object.keys(tumAtlanan).length > 0) {
      await taslakAraDurumuGuncelle(admin, storeId, kayit.islemKimligi, {
        islenenSayisi: bagliIdler.length,
        toplamSayisi: guncelKayit.satirlar.length,
        atlananSatirlar: tumAtlanan,
        gorselTurSayisi,
        guncellendi: new Date().toISOString(),
      });
    }
    let ozetSatiri: string | null = null;
    if (!hazirlaniyor) {
      const temizYenidenAcilis = tumEksik.length === 0 && !kayitHatasiVar && !durum.error;
      const donmusOzet = temizYenidenAcilis
        ? (tamamlanmisOzetSatiri(guncelKayit.aramaDurumu) ?? await mevcutFaturaOzeti(admin, storeId, kayit.islemKimligi))
        : null;
      if (donmusOzet) {
        ozetSatiri = donmusOzet;
      } else if (!temizYenidenAcilis || !guncelKayit.aramaDurumu?.presetCevabi) {
        const baslangic = await faturaBaslangicZamani(admin, storeId, kayit.islemKimligi);
        ozetSatiri = await faturaOzetiniKaydet(
          admin,
          storeId,
          kayit.islemKimligi,
          faturaOzetSatiri({
            islemKimligi: kayit.islemKimligi,
            satirSayisi: guncelKayit.satirlar.length,
            kartSayisi: bagliIdler.length,
            gorselliSayisi,
            sureSaniye: gecenSaniye(baslangic),
            hataKodu: kayitHatasiVar || Boolean(durum.error) ? "FATURA_TASLAKLARI_EKSIK" : null,
          }),
        );
      }
    }
    const { hazirKartSayisi, toplamKartSayisi } = faturaTaslakDurumOzeti(guncelKayit);
    return {
      ...islemYaniti(guncelKayit),
      tamam: !hazirlaniyor, hazirlaniyor,
      hazirKartSayisi,
      toplamKartSayisi,
      taslaklar: faturaTaslaklari(guncelKayit.satirlar, kayit.islemKimligi),
      otomatikTaslakRaporu: rapor,
      ...(ozetSatiri ? { ozetSatiri } : {}),
      ...(rapor.hatalar.length ? { taslakKayitUyarisi: rapor.hatalar.join(" ") } : {}),
    };
  } finally {
    if (icKiraToken) {
      await faturaArkaPlanTaslakKirasiniBirak(admin, storeId, kayit.islemKimligi, icKiraToken);
    }
  }
}

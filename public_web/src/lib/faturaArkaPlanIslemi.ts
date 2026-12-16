import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EslesmisFaturaSatiri } from "@/lib/faturaEslestir";
import {
  geminiPrizAnahtari,
  googleFaturaContinuationDevamBaslat,
  googleFaturaInteractionBaslat,
  googleFaturaInteractionDurumOku,
  googleFaturaInteractionSil,
  googleFaturaKullanimBirlestir,
  googleFaturaYanitiniAyristir,
  type GoogleFaturaCanliIzleme,
  type GoogleFaturaKullanim,
  type GoogleFaturaUrunKarti,
} from "@/lib/faturaPriz";
import { islemKaydet } from "@/lib/faturaIslemKaydi";
import { islemiYukle } from "@/lib/faturaIslemOku";
import {
  faturaArkaPlanTaslakGerekliMi,
  faturaArkaPlanTaslakKirasiAl,
  faturaArkaPlanTaslakKirasiniBirak,
  faturaTaslakDurumOzeti,
  faturaTaslakYanitiniHazirla,
} from "@/lib/faturaOtomatikTaslakKaydi";
import {
  bedensizTemizUrunAdi,
  deterministikVaryantId,
  faturaBedenGrupAnahtari,
  renkBedenImzasi,
} from "@/lib/faturaKokModel";
import { kanonikUrunSayfasiUrl } from "@/lib/faturaUrunHazirlama";
import { faturaKatalogMetadatasi } from "@/lib/faturaUrunIcerigi";
import { FATURA_MAKS_RESMI_GORSEL } from "@/lib/productImagePolicy";
import {
  faturaBaslangicZamani,
  faturaOzetSatiri,
  faturaOzetiniKaydet,
  gecenSaniye,
} from "@/lib/faturaOzeti";

const MAKS_BEKLEME_SATIR_OZETI = 200;
const MAKS_CONTINUATION_HOP_SAYISI = 8;

export function googleKartlariBelgeAdedi(kartlar: ReadonlyArray<{ quantity: number | null }>): number | null {
  if (!kartlar.length) return null;
  if (!kartlar.every((kart) => typeof kart.quantity === "number" && Number.isFinite(kart.quantity))) return null;
  return kartlar.reduce((toplam, kart) => toplam + (kart.quantity ?? 0), 0);
}

export interface FaturaBeklemeSatirOzeti {
  ad: string;
  model: string;
  marka?: string;
  varyant?: string;
  gorsel?: string;
  adet: number | null;
  birim: string;
  birimFiyat: number | null;
  barkod: string;
  gorselHazir?: boolean;
}

function beklemeSatirOzetiCikar(
  satirlar: readonly EslesmisFaturaSatiri[],
  hazirSatirIndeksleri?: ReadonlySet<number>,
): FaturaBeklemeSatirOzeti[] | undefined {
  if (!satirlar.length) return undefined;
  const ozetler: FaturaBeklemeSatirOzeti[] = [];
  const sinirli = satirlar.slice(0, MAKS_BEKLEME_SATIR_OZETI);
  for (let i = 0; i < sinirli.length; i += 1) {
    const r = sinirli[i];
    const ad = r.ad.trim();
    const model = r.model.trim();
    if (!ad && !model) continue;
    const gorselHazir = hazirSatirIndeksleri ? hazirSatirIndeksleri.has(i) : false;
    const marka = (r.katalog?.marka || r.marka || "").trim();
    const varyant = [r.beden, r.varyant].map((x) => (x ?? "").trim()).filter(Boolean).join(" · ");
    const gorsel = (r.katalog?.gorseller?.[0] || "").trim();
    ozetler.push({
      ad: (r.katalog?.resmiAd || ad || "Ürün").trim(),
      model,
      ...(marka ? { marka } : {}),
      ...(varyant ? { varyant } : {}),
      ...(gorsel ? { gorsel } : {}),
      adet: r.adet,
      birim: (r.birim ?? "").trim(),
      birimFiyat: r.alisBirimFiyat,
      barkod: r.barkod.trim(),
      ...(gorselHazir ? { gorselHazir: true } : {}),
    });
  }
  return ozetler.length ? ozetler : undefined;
}

export function bekleyenFaturaYaniti(
  islemKimligi: string,
  asama: "okunuyor" | "kartlaniyor" = "okunuyor",
  okunanSatirlar?: FaturaBeklemeSatirOzeti[],
  hazirKartSayisi?: number,
  toplamKartSayisi?: number,
  canliIzleme?: GoogleFaturaCanliIzleme,
) {
  const izlemeVar =
    canliIzleme &&
    (canliIzleme.dusunmeAdimiSayisi > 0 || canliIzleme.aramaSorguSayisi > 0 || canliIzleme.incelenenSayfaSayisi > 0);
  return {
    tamam: false,
    hazirlaniyor: true,
    islemKimligi,
    asama,
    mesaj: "Fatura okunuyor ve ürün kartları hazırlanıyor. Aynı faturayı tekrar yüklemene gerek yok.",
    ...(okunanSatirlar && okunanSatirlar.length > 0 ? { okunanSatirlar } : {}),
    ...(typeof hazirKartSayisi === "number" && Number.isFinite(hazirKartSayisi) ? { hazirKartSayisi } : {}),
    ...(typeof toplamKartSayisi === "number" && Number.isFinite(toplamKartSayisi) ? { toplamKartSayisi } : {}),
    ...(izlemeVar ? { canliIzleme } : {}),
  };
}

export function googleKartlariniSatirlaraCevir(kartlar: readonly GoogleFaturaUrunKarti[]): EslesmisFaturaSatiri[] {
  const satirlar: EslesmisFaturaSatiri[] = kartlar.map((kart, sira) => {
    const gorseller = [...new Set(kart.image_urls.map((u) => u.trim()).filter(Boolean))].slice(0, FATURA_MAKS_RESMI_GORSEL);
    const dogrudanSayfa = kart.official_product_url ? kanonikUrunSayfasiUrl(kart.official_product_url)?.tamUrl ?? "" : "";
    const gorselKaynagi = !dogrudanSayfa && kart.official_domain && gorseller[0] ? kanonikUrunSayfasiUrl(gorseller[0])?.tamUrl ?? "" : "";
    const kaynakSayfa = dogrudanSayfa || gorselKaynagi;
    const temizAd = kart.title.trim() || (kart.model ?? "").trim();
    const varyant = (kart.variant ?? "").trim();
    const beden = (kart.size ?? "").trim();
    const marka = (kart.brand ?? "").trim();
    const aciklama = (kart.short_description ?? "").trim();
    const kategori = (kart.category ?? "").trim();
    const ozellikler = varyant ? faturaKatalogMetadatasi({ varyant }).attributes : undefined;
    const dogrulamaDurumu = kaynakSayfa ? "Doğrulandı" : "Araştırılamadı";
    const satirToplam =
      kart.unit_price !== null && kart.quantity !== null && Number.isFinite(kart.quantity)
        ? Number((kart.unit_price * kart.quantity).toFixed(2))
        : null;
    const kaynaklar = kaynakSayfa ? [...new Set([kaynakSayfa, ...kart.grounding_sources])] : kart.grounding_sources;

    return {
      satirNo: sira + 1,
      hamSatir: temizAd,
      model: kart.model ?? "",
      ad: temizAd,
      barkod: kart.barcode ?? "",
      varyant,
      beden,
      marka,
      adet: kart.quantity,
      birim: kart.unit ?? "",
      alisBirimFiyat: kart.unit_price,
      satirToplam,
      guven: 1,
      dogrulamaDurumu,
      eksikler: [],
      duplicateGroup: null,
      canonicalRowId: null,
      kaynaklar,
      siteAd: temizAd,
      siteAciklama: aciklama,
      siteGorsel: gorseller[0] ?? "",
      siteGorseller: gorseller,
      siteSayfa: kaynakSayfa,
      siteKategori: kategori,
      siteOzellikler: ozellikler,
      siteMarka: marka,
      sonuc: kaynakSayfa && gorseller.length > 0 ? "kanitli" : "eksik",
      katalog: {
        satirNo: sira + 1,
        dogrulamaDurumu,
        eksikler: [],
        duplicateGroup: null,
        canonicalRowId: null,
        kaynaklar,
        firma: "",
        kaynakFirma: marka,
        dayanak: "ad",
        resmiAd: temizAd,
        marka,
        aciklama,
        gorseller,
        gorselAdaylari: gorseller,
        kaynak: kaynakSayfa,
        kategori,
        ozellikler,
        beden,
        varyant,
      },
    };
  });

  const gruplar = new Map<string, number[]>();
  satirlar.forEach((satir, idx) => {
    const anahtar = faturaBedenGrupAnahtari(satir);
    if (!anahtar) return;
    const liste = gruplar.get(anahtar) ?? [];
    liste.push(idx);
    gruplar.set(anahtar, liste);
  });

  for (const [grupAnahtari, indeksler] of gruplar.entries()) {
    if (indeksler.length <= 1) continue;
    const kanonikIndeks = indeksler[0];
    const kanonikSatirNo = String(satirlar[kanonikIndeks].satirNo ?? kanonikIndeks + 1);
    const varyantHaritasi = new Map<
      string,
      { id: string; secenekler: Array<{ key: string; value: string }>; barkod: string; gorseller: string[] }
    >();
    for (const idx of indeksler) {
      const s = satirlar[idx];
      const renk = (s.varyant || s.katalog?.varyant || "").trim();
      const beden = (s.beden || s.katalog?.beden || "").trim();
      const imza = renkBedenImzasi(renk, beden);
      const mevcut = varyantHaritasi.get(imza);
      const satirGorselleri = s.katalog?.gorseller ?? [];
      if (!mevcut) {
        varyantHaritasi.set(imza, {
          id: deterministikVaryantId(renk, beden),
          secenekler: [...(renk ? [{ key: "color", value: renk }] : []), ...(beden ? [{ key: "size", value: beden }] : [])],
          barkod: s.barkod.trim(),
          gorseller: [...satirGorselleri].slice(0, FATURA_MAKS_RESMI_GORSEL),
        });
      } else {
        if (!mevcut.barkod && s.barkod.trim()) mevcut.barkod = s.barkod.trim();
        mevcut.gorseller = [...new Set([...mevcut.gorseller, ...satirGorselleri])].slice(0, FATURA_MAKS_RESMI_GORSEL);
      }
    }
    const grupVaryantlari = [...varyantHaritasi.values()];
    for (const idx of indeksler) {
      const s = satirlar[idx];
      const temizSatirAd = bedensizTemizUrunAdi(s.katalog?.resmiAd || s.ad, s.beden);
      const canonicalRowId = idx === kanonikIndeks ? null : kanonikSatirNo;
      satirlar[idx] = {
        ...s,
        duplicateGroup: grupAnahtari,
        canonicalRowId,
        siteAd: temizSatirAd || s.siteAd,
        katalog: s.katalog
          ? { ...s.katalog, duplicateGroup: grupAnahtari, canonicalRowId, resmiAd: temizSatirAd || s.katalog.resmiAd, urunVaryantlari: grupVaryantlari }
          : null,
      };
    }
  }
  return satirlar;
}

function gecerliBelgeTutari(deger: unknown): number | null {
  return typeof deger === "number" && Number.isFinite(deger) && deger >= 0 ? deger : null;
}

export function belgeTutarlariniCoz(discoveryState?: Record<string, unknown> | null): {
  malBedeli: number | null;
  kdvTutari: number | null;
  odenecekToplam: number | null;
  belgeToplami: number | null;
} {
  const malBedeli = gecerliBelgeTutari(discoveryState?.belgeMalBedeli);
  const kdvTutari = gecerliBelgeTutari(discoveryState?.belgeKdvTutari);
  const odenecekToplam = gecerliBelgeTutari(discoveryState?.belgeToplami);
  return { malBedeli, kdvTutari, odenecekToplam, belgeToplami: odenecekToplam ?? malBedeli };
}

function temizDiscoveryTemeli(discoveryState: Record<string, unknown>): Record<string, unknown> {
  const kopya = { ...discoveryState };
  delete kopya.googleOncekiMetin;
  delete kopya.googleBirikmisKullanim;
  delete kopya.googleOncekiInteractionIdler;
  delete kopya.googleContinuationSayisi;
  delete kopya.googleKayitKiraBitis;
  return kopya;
}

function nesneKaydiCoz(deger: unknown): Record<string, unknown> | null {
  return deger && typeof deger === "object" && !Array.isArray(deger) ? (deger as Record<string, unknown>) : null;
}

async function googleKartlariniDogrudanKaydet(args: {
  admin: SupabaseClient;
  storeId: string;
  slug: string;
  islemKimligi: string;
  parmakIzi: string;
  discoveryState: Record<string, unknown>;
  interactionId: string;
  oncekiIdler?: string[];
  kartlar: GoogleFaturaUrunKarti[];
  kullanim: GoogleFaturaKullanim;
}): Promise<Record<string, unknown>> {
  const { admin, storeId, slug, islemKimligi, parmakIzi, discoveryState, interactionId, oncekiIdler, kartlar, kullanim } = args;
  if (discoveryState.googleInteractionStatus === "saving" && Number(discoveryState.googleKayitKiraBitis ?? 0) > Date.now()) {
    return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor");
  }
  const oncekiDurum = typeof discoveryState.googleInteractionStatus === "string" ? discoveryState.googleInteractionStatus : null;
  const yeniKiraBitis = Date.now() + 90_000;
  const casSorgu = admin
    .from("invoice_jobs")
    .update({
      discovery_state: { ...discoveryState, googleInteractionStatus: "saving", googleKayitKiraBitis: yeniKiraBitis },
      updated_at: new Date().toISOString(),
    })
    .eq("id", islemKimligi)
    .eq("store_id", storeId)
    .eq("ingest_complete", false)
    .eq("discovery_state->>googleInteractionId", interactionId);
  const casFiltreli =
    oncekiDurum === "saving"
      ? casSorgu.eq("discovery_state->>googleInteractionStatus", "saving").eq("discovery_state->>googleKayitKiraBitis", String(discoveryState.googleKayitKiraBitis ?? 0))
      : oncekiDurum !== null
        ? casSorgu.eq("discovery_state->>googleInteractionStatus", oncekiDurum)
        : typeof casSorgu.is === "function"
          ? casSorgu.is("discovery_state->>googleInteractionStatus", null)
          : casSorgu;
  const casSonuc = typeof casFiltreli.select === "function" ? await casFiltreli.select("id").maybeSingle() : await casFiltreli;
  const casKazandi = typeof casFiltreli.select === "function"
    ? !casSonuc.error && Boolean((casSonuc.data as { id?: unknown } | null)?.id)
    : !casSonuc.error;
  if (!casKazandi) return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor");

  const satirlar = googleKartlariniSatirlaraCevir(kartlar);
  const belgeAdedi = googleKartlariBelgeAdedi(kartlar);
  const beklemeVar = satirlar.some((satir) => satir.sonuc !== "kanitli");
  const aramaDurumu = { erisimHatasi: false, sonrakiSatir: satirlar.length, presetCevabi: { asamaKullanimlari: { okuma: kullanim, kart: null } } };
  const { malBedeli, kdvTutari, odenecekToplam, belgeToplami } = belgeTutarlariniCoz(discoveryState);

  try {
    const id = await islemKaydet({
      slug,
      parmakIzi,
      belgeAdedi,
      belgeToplami,
      tedarikci: "",
      tedarikciVergiNo: "",
      tedarikciAdres: "",
      tedarikciSite: "",
      tedarikciIz: null,
      satirlar,
      belgeTuru: "fatura",
      belgeNo: "",
      belgeTarihi: "",
      malBedeli,
      kdvTutari,
      indirimTutari: null,
      odenecekToplam,
      aramaDurumu,
    });
    if (!id || id !== islemKimligi) throw new Error("FATURA_KAYDI_EKSIK");

    const { error: guncellemeHatasi } = await admin
      .from("invoice_jobs")
      .update({
        status: beklemeVar ? "inceleme" : "eslestirme",
        document_adet: belgeAdedi,
        document_type: "fatura",
        goods_total: malBedeli,
        vat_total: kdvTutari,
        document_total: belgeToplami,
        payable_total: odenecekToplam,
        supplier_site: "",
        discovery_state: { ...temizDiscoveryTemeli(discoveryState), googleInteractionStatus: "completed", ...aramaDurumu },
        updated_at: new Date().toISOString(),
      })
      .eq("id", islemKimligi)
      .eq("store_id", storeId);

    if (guncellemeHatasi) throw new Error("FATURA_KAYDI_EKSIK");
  } catch (hata) {
    const geriAl = admin
      .from("invoice_jobs")
      .update({
        discovery_state: { ...discoveryState, googleInteractionStatus: "in_progress", googleKayitKiraBitis: 0 },
        updated_at: new Date().toISOString(),
      })
      .eq("id", islemKimligi)
      .eq("store_id", storeId);
    if (typeof geriAl.eq === "function") {
      await geriAl
        .eq("discovery_state->>googleInteractionStatus", "saving")
        .eq("discovery_state->>googleKayitKiraBitis", String(yeniKiraBitis));
    } else {
      await geriAl;
    }
    throw hata;
  }

  const silinecekIdler = [...new Set([...(oncekiIdler ?? []), interactionId].filter(Boolean))];
  if (silinecekIdler.length > 0) await Promise.all(silinecekIdler.map((silId) => googleFaturaInteractionSil(silId)));
  let hazirSayisi = 0;
  let toplamSayisi = satirlar.length;
  const hazirIndeksler = new Set<number>();

  try {
    const kayit = await islemiYukle(admin, storeId, islemKimligi);
    if (kayit?.satirlar?.length) {
      const ozet = faturaTaslakDurumOzeti(kayit);
      hazirSayisi = ozet.hazirKartSayisi;
      toplamSayisi = ozet.toplamKartSayisi;
      kayit.satirlar.forEach((s, idx) => {
        if (s.urunId) hazirIndeksler.add(idx);
      });
      const arkaPlanGerekli = ozet.eksikSayisi > 0 && (await faturaArkaPlanTaslakGerekliMi(admin, storeId, islemKimligi));
      if (!arkaPlanGerekli) return await faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
      const kira = await faturaArkaPlanTaslakKirasiAl(admin, storeId, islemKimligi, 210_000);
      if (kira.alindi) {
        try {
          after(async () => {
            try {
              await faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit, { kiraToken: kira.token });
            } catch (err) {
              console.error("[fatura-arka-plan] taslak hazirlama hatasi", { islemKimligi, hata: err instanceof Error ? err.message : String(err) });
            } finally {
              await faturaArkaPlanTaslakKirasiniBirak(admin, storeId, islemKimligi, kira.token);
            }
          });
        } catch {
          await faturaArkaPlanTaslakKirasiniBirak(admin, storeId, islemKimligi, kira.token);
        }
      }
    }
  } catch {
    void 0;
  }
  return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", beklemeSatirOzetiCikar(satirlar, hazirIndeksler), hazirSayisi, toplamSayisi);
}

async function googleArkaPlanHatasiYaz(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
  discoveryState: Record<string, unknown>,
  hataKodu: string,
): Promise<void> {
  await admin
    .from("invoice_jobs")
    .update({ discovery_state: { ...discoveryState, googleInteractionStatus: "failed", googleInteractionError: hataKodu }, updated_at: new Date().toISOString() })
    .eq("id", islemKimligi)
    .eq("store_id", storeId);

  await faturaOzetiniKaydet(
    admin,
    storeId,
    islemKimligi,
    faturaOzetSatiri({ islemKimligi, satirSayisi: 0, kartSayisi: 0, gorselliSayisi: 0, sureSaniye: gecenSaniye(await faturaBaslangicZamani(admin, storeId, islemKimligi)), hataKodu }),
  );
}

export async function faturayiArkaPlanaGonder(
  admin: SupabaseClient,
  storeId: string,
  parmakIzi: string,
  goruntu: string | string[],
): Promise<string> {
  if (!geminiPrizAnahtari()) throw new Error("OKUYUCU_HAZIR_DEGIL");

  let acilanInteractionId: string | null = null;
  try {
    const { data: mevcutIs } = await admin
      .from("invoice_jobs")
      .select("id,status,ingest_complete,discovery_state")
      .eq("store_id", storeId)
      .eq("document_fingerprint", parmakIzi)
      .maybeSingle();

    const mevcutDiscovery = nesneKaydiCoz(mevcutIs?.discovery_state);
    const mevcutGoogleDurumu = typeof mevcutDiscovery?.googleInteractionStatus === "string" ? mevcutDiscovery.googleInteractionStatus : null;
    if (
      typeof mevcutIs?.id === "string" &&
      mevcutIs.id &&
      (mevcutIs.ingest_complete === true || mevcutGoogleDurumu === "in_progress" || mevcutGoogleDurumu === "queued")
    ) {
      return mevcutIs.id;
    }

    const { interactionId, status: baslangicDurumu } = await googleFaturaInteractionBaslat(goruntu);
    acilanInteractionId = interactionId;
    const simdi = new Date().toISOString();
    const yeniDiscovery = {
      googleInteractionId: interactionId,
      googleInteractionStatus: baslangicDurumu === "queued" ? "queued" : "in_progress",
      googleInteractionBaslangic: simdi,
    };

    if (typeof mevcutIs?.id === "string" && mevcutIs.id) {
      const { data: guncelIs, error: guncellemeHatasi } = await admin
        .from("invoice_jobs")
        .update({ status: "inceleme", document_type: "fatura", discovery_state: yeniDiscovery, updated_at: simdi })
        .eq("id", mevcutIs.id)
        .eq("store_id", storeId)
        .eq("ingest_complete", false)
        .select("id")
        .maybeSingle();
      if (guncellemeHatasi || typeof guncelIs?.id !== "string" || !guncelIs.id) throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
      acilanInteractionId = null;
      return guncelIs.id;
    }

    const { data: isKaydi, error: kayitHatasi } = await admin
      .from("invoice_jobs")
      .insert({ store_id: storeId, document_fingerprint: parmakIzi, status: "inceleme", document_type: "fatura", discovery_state: yeniDiscovery, updated_at: simdi })
      .select("id")
      .single();
    if (kayitHatasi || typeof isKaydi?.id !== "string" || !isKaydi.id) throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
    acilanInteractionId = null;
    return isKaydi.id;
  } catch (hata) {
    if (acilanInteractionId) await googleFaturaInteractionSil(acilanInteractionId);
    throw hata;
  }
}

export async function arkaPlanFaturaSonucunuAl(
  admin: SupabaseClient,
  storeId: string,
  slug: string,
  islemKimligi: string,
): Promise<Record<string, unknown>> {
  const { data: isKaydi, error } = await admin
    .from("invoice_jobs")
    .select("document_fingerprint,ingest_complete,discovery_state")
    .eq("id", islemKimligi)
    .eq("store_id", storeId)
    .maybeSingle();

  if (error) throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
  if (!isKaydi) throw new Error("FATURA_ISLEMI_BULUNAMADI");

  const discoveryState = nesneKaydiCoz(isKaydi.discovery_state) ?? {};
  const parmakIzi = typeof isKaydi.document_fingerprint === "string" ? isKaydi.document_fingerprint : "";

  if (isKaydi.ingest_complete === true || discoveryState.googleInteractionStatus === "completed") {
    const kayit = await islemiYukle(admin, storeId, islemKimligi);
    if (!kayit?.satirlar.length) throw new Error("FATURA_KAYDI_EKSIK");
    return faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
  }
  if (discoveryState.googleInteractionStatus === "saving" && Number(discoveryState.googleKayitKiraBitis ?? 0) > Date.now()) {
    return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor");
  }
  if (discoveryState.googleInteractionStatus === "failed") {
    const kayitliHata =
      typeof discoveryState.googleInteractionError === "string" && /^[A-Z_]{1,96}$/.test(discoveryState.googleInteractionError)
        ? discoveryState.googleInteractionError
        : "OKUYUCU_ISLEMI_TAMAMLANMADI";
    throw new Error(kayitliHata);
  }

  const interactionId = typeof discoveryState.googleInteractionId === "string" ? discoveryState.googleInteractionId.trim() : "";
  if (!interactionId) throw new Error("OKUYUCU_EKSIK_CEVAP");

  const oncekiMetin = typeof discoveryState.googleOncekiMetin === "string" ? discoveryState.googleOncekiMetin : "";
  const oncekiKullanim = nesneKaydiCoz(discoveryState.googleBirikmisKullanim) as GoogleFaturaKullanim | null;
  const oncekiIdler = Array.isArray(discoveryState.googleOncekiInteractionIdler)
    ? discoveryState.googleOncekiInteractionIdler.filter((deger): deger is string => typeof deger === "string" && Boolean(deger.trim()))
    : [];
  const continuationSayisi =
    typeof discoveryState.googleContinuationSayisi === "number" && Number.isFinite(discoveryState.googleContinuationSayisi)
      ? Math.max(0, Math.trunc(discoveryState.googleContinuationSayisi))
      : 0;

  const tumInteractionlariSil = async () => {
    const tekilIdler = [...new Set([...oncekiIdler, interactionId].filter(Boolean))];
    await Promise.all(tekilIdler.map((id) => googleFaturaInteractionSil(id)));
  };

  const durum = await googleFaturaInteractionDurumOku(interactionId);
  if (durum.durum === "in_progress") {
    return bekleyenFaturaYaniti(islemKimligi, "okunuyor", undefined, undefined, undefined, durum.izleme);
  }
  if (durum.durum === "failed") {
    const hataKodu = /^[A-Z_]{1,96}$/.test(durum.hata) ? durum.hata : "OKUYUCU_ISLEMI_TAMAMLANMADI";
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(discoveryState), hataKodu);
    await tumInteractionlariSil();
    throw new Error(hataKodu);
  }

  if (durum.durum === "requires_continuation") {
    if (continuationSayisi >= MAKS_CONTINUATION_HOP_SAYISI) {
      await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(discoveryState), "OKUYUCU_ISLEMI_TAMAMLANMADI");
      await tumInteractionlariSil();
      throw new Error("OKUYUCU_ISLEMI_TAMAMLANMADI");
    }
    let yeni: { id: string; status: string };
    try {
      yeni = await googleFaturaContinuationDevamBaslat(interactionId, durum.continuationToken);
    } catch (hata) {
      const kod = hata instanceof Error ? hata.message : "OKUYUCU_CEVAP_VERMEDI";
      if (kod === "OKUYUCU_EKSIK_CEVAP") {
        await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(discoveryState), kod);
        await tumInteractionlariSil();
      }
      throw hata;
    }
    const birikmisKullanim = oncekiKullanim ? googleFaturaKullanimBirlestir(oncekiKullanim, durum.kullanim) : durum.kullanim;
    const { data: casSatiri, error: casHatasi } = await admin
      .from("invoice_jobs")
      .update({
        discovery_state: {
          ...discoveryState,
          googleInteractionId: yeni.id,
          googleInteractionStatus: yeni.status === "queued" ? "queued" : "in_progress",
          googleOncekiMetin: oncekiMetin + durum.araMetin,
          googleBirikmisKullanim: birikmisKullanim,
          googleOncekiInteractionIdler: [...new Set([...oncekiIdler, interactionId])],
          googleContinuationSayisi: continuationSayisi + 1,
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", islemKimligi)
      .eq("store_id", storeId)
      .eq("ingest_complete", false)
      .eq("discovery_state->>googleInteractionId", interactionId)
      .select("id")
      .maybeSingle();

    if (casHatasi || !casSatiri?.id) await googleFaturaInteractionSil(yeni.id);
    return bekleyenFaturaYaniti(islemKimligi, "okunuyor", undefined, undefined, undefined, durum.izleme);
  }

  const cozulmus = oncekiMetin
    ? googleFaturaYanitiniAyristir(oncekiMetin + durum.metin)
    : { kartlar: durum.kartlar, malBedeli: durum.malBedeli, kdvTutari: durum.kdvTutari, belgeToplami: durum.belgeToplami };
  const birikmisKullanim = oncekiKullanim ? googleFaturaKullanimBirlestir(oncekiKullanim, durum.kullanim) : durum.kullanim;

  if (!cozulmus.kartlar.length) {
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(discoveryState), "FOTOGRAFTA_YAZI_YOK");
    await tumInteractionlariSil();
    throw new Error("FOTOGRAFTA_YAZI_YOK");
  }
  return googleKartlariniDogrudanKaydet({
    admin,
    storeId,
    slug,
    islemKimligi,
    parmakIzi,
    discoveryState: {
      ...discoveryState,
      belgeMalBedeli: cozulmus.malBedeli ?? discoveryState.belgeMalBedeli ?? null,
      belgeKdvTutari: cozulmus.kdvTutari ?? discoveryState.belgeKdvTutari ?? null,
      belgeToplami: cozulmus.belgeToplami ?? discoveryState.belgeToplami ?? null,
    },
    interactionId,
    oncekiIdler,
    kartlar: cozulmus.kartlar,
    kullanim: birikmisKullanim,
  });
}

export function arkaPlanFaturaHatasi(kod: string): string {
  if (kod === "OKUYUCU_HAZIR_DEGIL" || kod === "OKUYUCU_ISLEYICI_HAZIR_DEGIL") {
    return "Otomatik fatura işleyicisi şu anda hazır değil. Ürün oluşturulmadı.";
  }
  if (kod === "OKUYUCU_ZAMAN_ASIMI") return "Fatura okuma zaman aşımına uğradı. Birkaç saniye sonra tekrar deneyebilirsin.";
  if (kod === "FOTOGRAFTA_YAZI_YOK") return "Fotoğraftan ürün satırı alınamadı. Ürün oluşturulmadı.";
  if (kod === "KART_KAPSAMI_EKSIK") return "Faturanın bazı satırları için ürün kartı oluşmadı. Eksik kartlar kaydedilmedi.";
  if (kod === "FATURA_KAYDI_EKSIK") return "Gerçek sonuç alındı ancak kaydı henüz tamamlanmadı. Aynı işlemden devam edebilirsin.";
  if (
    kod === "OKUMA_COZULEMEDI" ||
    kod === "OKUMA_YANITI_BOS" ||
    kod === "OKUYUCU_EKSIK_CEVAP" ||
    kod === "OKUYUCU_TAMAMLANMADI" ||
    kod === "OKUYUCU_ISLEMI_TAMAMLANMADI"
  ) {
    return "Fatura belgesi net okunamadı veya işlem tamamlanmadı. Fotoğrafı daha net çekip tekrar yükleyebilirsin.";
  }
  return "Fatura işleyicisi ürün hazırlamayı tamamlayamadı. Eksik cevap ürün kartı olarak kaydedilmedi.";
}

import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EslesmisFaturaSatiri } from "@/lib/faturaEslestir";
import {
  faturaSitemapAktifMi,
  geminiPrizAnahtari,
  googleFaturaAdim1InteractionBaslat,
  googleFaturaAdim1YanitiniAyristir,
  googleFaturaContinuationDevamBaslat,
  googleFaturaInteractionBaslat,
  googleFaturaInteractionDurumOku,
  googleFaturaInteractionSil,
  googleFaturaKullanimBirlestir,
  googleFaturaSitemapEslestirmeAyristir,
  googleFaturaSitemapEslestirmeBaslat,
  googleFaturaYanitiniAyristir,
  googleFaturaYedekAramaBaslat,
  type GoogleFaturaAdim1Sonuc,
  type GoogleFaturaCanliIzleme,
  type GoogleFaturaKullanim,
  type GoogleFaturaUrunKarti,
} from "@/lib/faturaPriz";
import { markaSitemapAdaylariniTopla, type SitemapUrunAdayi } from "@/lib/faturaSitemap";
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
import { gorselAdaylariniSuz, kanonikUrunSayfasiUrl } from "@/lib/faturaUrunHazirlama";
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
  delete kopya.faturaAsama;
  delete kopya.araSatirlar;
  delete kopya.sitemapKatalogHaritasi;
  delete kopya.adim2aKartlar;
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

function adim1SatiriniKartaCevir(satir: GoogleFaturaAdim1Sonuc["kartlar"][number]): GoogleFaturaUrunKarti {
  return {
    row_id: satir.row_id,
    title: satir.title,
    brand: satir.brand,
    model: satir.model,
    barcode: satir.barcode,
    variant: satir.variant,
    size: satir.size,
    quantity: satir.quantity,
    unit: satir.unit,
    unit_price: satir.unit_price,
    category: satir.category,
    short_description: satir.short_description,
    official_domain: satir.official_domain,
    official_product_url: null,
    selected_image_url: null,
    image_urls: [],
    grounding_sources: [],
  };
}

function sitemapAdayListesiOlustur(
  araSatirlar: GoogleFaturaAdim1Sonuc["kartlar"],
  sitemapHaritasi: Record<string, SitemapUrunAdayi[]>,
): Array<{ katalog_no: number; loc: string; image_urls: string[]; brand: string }> {
  const sonuc: Array<{ katalog_no: number; loc: string; image_urls: string[]; brand: string }> = [];
  const markalar = [...new Set(araSatirlar.map((s) => (s.brand ?? "").trim().toLocaleLowerCase("tr-TR")).filter(Boolean))];
  for (const marka of markalar) {
    const domain = (araSatirlar.find((s) => (s.brand ?? "").trim().toLocaleLowerCase("tr-TR") === marka)?.official_domain ?? "").trim().toLowerCase();
    const anahtar = `${(araSatirlar.find((s) => (s.brand ?? "").trim().toLocaleLowerCase("tr-TR") === marka)?.brand ?? "").trim()}||${domain}`;
    const adaylar = sitemapHaritasi[anahtar] ?? [];
    for (const aday of adaylar) {
      sonuc.push({ katalog_no: aday.katalog_no, loc: aday.loc, image_urls: aday.image_urls, brand: marka });
    }
  }
  return sonuc;
}

function sitemapHaritasiniKaydaHazirla(harita: Map<string, SitemapUrunAdayi[]>): Record<string, SitemapUrunAdayi[]> {
  const obj: Record<string, SitemapUrunAdayi[]> = {};
  for (const [k, v] of harita.entries()) obj[k] = v;
  return obj;
}

function sitemapEslesmeleriniKartlaraUygula(args: {
  araSatirlar: GoogleFaturaAdim1Sonuc["kartlar"];
  eslesmeler: Array<{ row_id: string; katalog_no: number }>;
  sitemapHaritasi: Record<string, SitemapUrunAdayi[]>;
}): { tamamlananKartlar: GoogleFaturaUrunKarti[]; eksikSatirlar: GoogleFaturaAdim1Sonuc["kartlar"] } {
  const adayDuz = new Map<string, SitemapUrunAdayi>();
  for (const [anahtar, adaylar] of Object.entries(args.sitemapHaritasi)) {
    const brand = anahtar.split("||")[0]?.trim().toLocaleLowerCase("tr-TR") ?? "";
    for (const aday of adaylar) adayDuz.set(`${brand}||${aday.katalog_no}`, aday);
  }
  const eslesmeMap = new Map<string, number>();
  for (const e of args.eslesmeler) {
    if (!eslesmeMap.has(e.row_id)) eslesmeMap.set(e.row_id, e.katalog_no);
  }
  const tamamlananKartlar: GoogleFaturaUrunKarti[] = [];
  const eksikSatirlar: GoogleFaturaAdim1Sonuc["kartlar"] = [];
  for (const satir of args.araSatirlar) {
    const katalogNo = eslesmeMap.get(satir.row_id);
    const brandKey = (satir.brand ?? "").trim().toLocaleLowerCase("tr-TR");
    const aday = typeof katalogNo === "number" ? adayDuz.get(`${brandKey}||${katalogNo}`) : undefined;
    const loc = aday ? kanonikUrunSayfasiUrl(aday.loc)?.tamUrl ?? "" : "";
    const imageUrls = aday ? gorselAdaylariniSuz({ adaylar: aday.image_urls, ustSinir: FATURA_MAKS_RESMI_GORSEL }) : [];
    if (loc && imageUrls.length > 0) {
      tamamlananKartlar.push({
        ...adim1SatiriniKartaCevir(satir),
        official_product_url: loc,
        selected_image_url: imageUrls[0] ?? null,
        image_urls: imageUrls,
        grounding_sources: [loc],
      });
    } else {
      eksikSatirlar.push(satir);
    }
  }
  return { tamamlananKartlar, eksikSatirlar };
}

function gorselAdaylariniSuzYerel(args: { adaylar: unknown[]; ustSinir: number }): string[] {
  return gorselAdaylariniSuz({ adaylar: args.adaylar, ustSinir: args.ustSinir });
}

async function interactionDurumunuCoz(args: {
  admin: SupabaseClient;
  storeId: string;
  islemKimligi: string;
  discoveryState: Record<string, unknown>;
  interactionId: string;
  oncekiMetin: string;
  oncekiKullanim: GoogleFaturaKullanim | null;
  oncekiIdler: string[];
  continuationSayisi: number;
}): Promise<
  | { tur: "bekle"; yanit: Record<string, unknown> }
  | { tur: "hata"; kod: string }
  | { tur: "tamam"; metin: string; kullanim: GoogleFaturaKullanim; urlContextSayfaSayisi: number; ham: ReturnType<typeof googleFaturaYanitiniAyristir> }
> {
  const { admin, storeId, islemKimligi, discoveryState, interactionId, oncekiMetin, oncekiKullanim, oncekiIdler, continuationSayisi } = args;
  const durum = await googleFaturaInteractionDurumOku(interactionId);
  if (durum.durum === "in_progress") {
    return { tur: "bekle", yanit: bekleyenFaturaYaniti(islemKimligi, "okunuyor", undefined, undefined, undefined, durum.izleme) };
  }
  if (durum.durum === "failed") {
    const hataKodu = /^[A-Z_]{1,96}$/.test(durum.hata) ? durum.hata : "OKUYUCU_ISLEMI_TAMAMLANMADI";
    return { tur: "hata", kod: hataKodu };
  }
  if (durum.durum === "requires_continuation") {
    if (continuationSayisi >= MAKS_CONTINUATION_HOP_SAYISI) {
      return { tur: "hata", kod: "OKUYUCU_ISLEMI_TAMAMLANMADI" };
    }
    let yeni: { id: string; status: string };
    try {
      yeni = await googleFaturaContinuationDevamBaslat(interactionId, durum.continuationToken);
    } catch (hata) {
      const kod = hata instanceof Error ? hata.message : "OKUYUCU_CEVAP_VERMEDI";
      if (kod === "OKUYUCU_EKSIK_CEVAP") return { tur: "hata", kod };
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
    return { tur: "bekle", yanit: bekleyenFaturaYaniti(islemKimligi, "okunuyor", undefined, undefined, undefined, durum.izleme) };
  }
  const birikmisKullanim = oncekiKullanim ? googleFaturaKullanimBirlestir(oncekiKullanim, durum.kullanim) : durum.kullanim;
  const metin = oncekiMetin ? oncekiMetin + durum.metin : durum.metin;
  const ham = oncekiMetin
    ? googleFaturaYanitiniAyristir(metin)
    : { kartlar: durum.kartlar, malBedeli: durum.malBedeli, kdvTutari: durum.kdvTutari, belgeToplami: durum.belgeToplami };
  return { tur: "tamam", metin, kullanim: birikmisKullanim, urlContextSayfaSayisi: durum.urlContextSayfaSayisi, ham };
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

    const baslat = faturaSitemapAktifMi()
      ? await googleFaturaAdim1InteractionBaslat(goruntu)
      : await googleFaturaInteractionBaslat(goruntu);
    const interactionId = "interactionId" in baslat ? baslat.interactionId : (baslat as { interactionId: string }).interactionId;
    const baslangicDurumu = baslat.status;
    acilanInteractionId = interactionId;
    const simdi = new Date().toISOString();
    const yeniDiscovery: Record<string, unknown> = {
      googleInteractionId: interactionId,
      googleInteractionStatus: baslangicDurumu === "queued" ? "queued" : "in_progress",
      googleInteractionBaslangic: simdi,
    };
    if (faturaSitemapAktifMi()) yeniDiscovery.faturaAsama = "ocr_marka";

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
  const faturaAsama = typeof discoveryState.faturaAsama === "string" ? discoveryState.faturaAsama : "";

  const tumInteractionlariSil = async () => {
    const tekilIdler = [...new Set([...oncekiIdler, interactionId].filter(Boolean))];
    await Promise.all(tekilIdler.map((id) => googleFaturaInteractionSil(id)));
  };

  if (!faturaAsama) {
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
      admin, storeId, slug, islemKimligi, parmakIzi,
      discoveryState: {
        ...discoveryState,
        belgeMalBedeli: cozulmus.malBedeli ?? discoveryState.belgeMalBedeli ?? null,
        belgeKdvTutari: cozulmus.kdvTutari ?? discoveryState.belgeKdvTutari ?? null,
        belgeToplami: cozulmus.belgeToplami ?? discoveryState.belgeToplami ?? null,
      },
      interactionId, oncekiIdler, kartlar: cozulmus.kartlar, kullanim: birikmisKullanim,
    });
  }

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

  const birikmisKullanim = oncekiKullanim ? googleFaturaKullanimBirlestir(oncekiKullanim, durum.kullanim) : durum.kullanim;
  const hamMetin = oncekiMetin ? oncekiMetin + durum.metin : durum.metin;

  if (faturaAsama === "ocr_marka") {
    const adim1 = googleFaturaAdim1YanitiniAyristir(hamMetin);
    if (!adim1.kartlar.length) {
      await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(discoveryState), "FOTOGRAFTA_YAZI_YOK");
      await tumInteractionlariSil();
      throw new Error("FOTOGRAFTA_YAZI_YOK");
    }
    const araSatirlar = adim1.kartlar;
    const markaAdaylari = adim1.markalar.filter((m) => m.official_domain).map((m) => ({ brand: m.brand, official_domain: m.official_domain as string }));
    const markaEksikTamamla = [...new Map(
      araSatirlar
        .filter((s) => (s.brand ?? "").trim() && (s.official_domain ?? "").trim())
        .map((s) => [`${(s.brand ?? "").trim().toLocaleLowerCase("tr-TR")}||${(s.official_domain ?? "").trim().toLowerCase()}`, { brand: (s.brand ?? "").trim(), official_domain: (s.official_domain ?? "").trim() }] as const)
    ).values()];
    const tumMarkalar = [...new Map([...markaAdaylari, ...markaEksikTamamla].map((m) => [`${m.brand.toLocaleLowerCase("tr-TR")}||${m.official_domain.toLowerCase()}`, m] as const)).values()];
    const sitemapHaritasi = sitemapHaritasiniKaydaHazirla(await markaSitemapAdaylariniTopla({ markalar: tumMarkalar, satirlar: araSatirlar }));
    const adayListesi = sitemapAdayListesiOlustur(araSatirlar, sitemapHaritasi);
    const sonrakiAsama = adayListesi.length > 0 ? "sitemap_eslestir" : "yedek_arama";
    let yeni: { interactionId: string; status: string };
    if (sonrakiAsama === "sitemap_eslestir") {
      yeni = await googleFaturaSitemapEslestirmeBaslat(araSatirlar, adayListesi);
    } else {
      yeni = await googleFaturaYedekAramaBaslat(araSatirlar);
    }
    const yeniDiscovery: Record<string, unknown> = {
      ...discoveryState,
      faturaAsama: sonrakiAsama,
      googleInteractionId: yeni.interactionId,
      googleInteractionStatus: yeni.status === "queued" ? "queued" : "in_progress",
      googleOncekiMetin: "",
      googleBirikmisKullanim: birikmisKullanim,
      googleOncekiInteractionIdler: [...new Set([...oncekiIdler, interactionId])],
      googleContinuationSayisi: 0,
      araSatirlar,
      sitemapKatalogHaritasi: sitemapHaritasi,
      belgeMalBedeli: adim1.malBedeli ?? discoveryState.belgeMalBedeli ?? null,
      belgeKdvTutari: adim1.kdvTutari ?? discoveryState.belgeKdvTutari ?? null,
      belgeToplami: adim1.belgeToplami ?? discoveryState.belgeToplami ?? null,
    };
    const { data: casSatiri, error: casHatasi } = await admin
      .from("invoice_jobs")
      .update({ discovery_state: yeniDiscovery, updated_at: new Date().toISOString() })
      .eq("id", islemKimligi)
      .eq("store_id", storeId)
      .eq("ingest_complete", false)
      .eq("discovery_state->>googleInteractionId", interactionId)
      .select("id")
      .maybeSingle();
    if (casHatasi || !casSatiri?.id) {
      await googleFaturaInteractionSil(yeni.interactionId);
      return bekleyenFaturaYaniti(islemKimligi, "okunuyor", beklemeSatirOzetiCikar(googleKartlariniSatirlaraCevir(araSatirlar.map(adim1SatiriniKartaCevir))));
    }
    return bekleyenFaturaYaniti(islemKimligi, "okunuyor", beklemeSatirOzetiCikar(googleKartlariniSatirlaraCevir(araSatirlar.map(adim1SatiriniKartaCevir))));
  }

  if (faturaAsama === "sitemap_eslestir") {
    const eslesmeler = googleFaturaSitemapEslestirmeAyristir(hamMetin);
    const araSatirlar = Array.isArray(discoveryState.araSatirlar) ? (discoveryState.araSatirlar as GoogleFaturaAdim1Sonuc["kartlar"]) : [];
    const sitemapHaritasi = (nesneKaydiCoz(discoveryState.sitemapKatalogHaritasi) ?? {}) as Record<string, SitemapUrunAdayi[]>;
    const { tamamlananKartlar, eksikSatirlar } = sitemapEslesmeleriniKartlaraUygula({ araSatirlar, eslesmeler, sitemapHaritasi });
    if (eksikSatirlar.length === 0) {
      return googleKartlariniDogrudanKaydet({
        admin, storeId, slug, islemKimligi, parmakIzi,
        discoveryState: { ...temizDiscoveryTemeli(discoveryState), faturaAsama: undefined, araSatirlar: undefined, sitemapKatalogHaritasi: undefined, adim2aKartlar: undefined },
        interactionId, oncekiIdler, kartlar: tamamlananKartlar, kullanim: birikmisKullanim,
      });
    }
    const yeni = await googleFaturaYedekAramaBaslat(eksikSatirlar);
    const yeniDiscovery: Record<string, unknown> = {
      ...discoveryState,
      faturaAsama: "yedek_arama",
      googleInteractionId: yeni.interactionId,
      googleInteractionStatus: yeni.status === "queued" ? "queued" : "in_progress",
      googleOncekiMetin: "",
      googleBirikmisKullanim: birikmisKullanim,
      googleOncekiInteractionIdler: [...new Set([...oncekiIdler, interactionId])],
      googleContinuationSayisi: 0,
      adim2aKartlar: tamamlananKartlar,
    };
    const { data: casSatiri, error: casHatasi } = await admin
      .from("invoice_jobs")
      .update({ discovery_state: yeniDiscovery, updated_at: new Date().toISOString() })
      .eq("id", islemKimligi)
      .eq("store_id", storeId)
      .eq("ingest_complete", false)
      .eq("discovery_state->>googleInteractionId", interactionId)
      .select("id")
      .maybeSingle();
    if (casHatasi || !casSatiri?.id) {
      await googleFaturaInteractionSil(yeni.interactionId);
      return bekleyenFaturaYaniti(islemKimligi, "okunuyor", beklemeSatirOzetiCikar(googleKartlariniSatirlaraCevir(tamamlananKartlar)));
    }
    return bekleyenFaturaYaniti(islemKimligi, "okunuyor", beklemeSatirOzetiCikar(googleKartlariniSatirlaraCevir(tamamlananKartlar)));
  }

  if (faturaAsama === "yedek_arama") {
    const cozulmus = googleFaturaYanitiniAyristir(hamMetin);
    const adim2aKartlar = Array.isArray(discoveryState.adim2aKartlar) ? (discoveryState.adim2aKartlar as GoogleFaturaUrunKarti[]) : [];
    const yedekMap = new Map(cozulmus.kartlar.map((k) => [k.row_id, k]));
    const araSatirlar = Array.isArray(discoveryState.araSatirlar) ? (discoveryState.araSatirlar as GoogleFaturaAdim1Sonuc["kartlar"]) : [];
    const adim2aMap = new Map(adim2aKartlar.map((k) => [k.row_id, k]));
    const birlesik: GoogleFaturaUrunKarti[] = [];
    const kullanilanRowIdler = new Set<string>();
    for (const satir of araSatirlar) {
      const a2a = adim2aMap.get(satir.row_id);
      if (a2a) { birlesik.push(a2a); kullanilanRowIdler.add(satir.row_id); continue; }
      const yedek = yedekMap.get(satir.row_id);
      if (yedek) { birlesik.push(yedek); kullanilanRowIdler.add(satir.row_id); continue; }
      birlesik.push(adim1SatiriniKartaCevir(satir));
      kullanilanRowIdler.add(satir.row_id);
    }
    for (const kart of cozulmus.kartlar) {
      if (!kullanilanRowIdler.has(kart.row_id)) birlesik.push(kart);
    }
    if (!birlesik.length) {
      await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(discoveryState), "FOTOGRAFTA_YAZI_YOK");
      await tumInteractionlariSil();
      throw new Error("FOTOGRAFTA_YAZI_YOK");
    }
    return googleKartlariniDogrudanKaydet({
      admin, storeId, slug, islemKimligi, parmakIzi,
      discoveryState: {
        ...temizDiscoveryTemeli({ ...discoveryState, faturaAsama: undefined, araSatirlar: undefined, sitemapKatalogHaritasi: undefined, adim2aKartlar: undefined }),
        belgeMalBedeli: cozulmus.malBedeli ?? discoveryState.belgeMalBedeli ?? null,
        belgeKdvTutari: cozulmus.kdvTutari ?? discoveryState.belgeKdvTutari ?? null,
        belgeToplami: cozulmus.belgeToplami ?? discoveryState.belgeToplami ?? null,
      },
      interactionId, oncekiIdler, kartlar: birlesik, kullanim: birikmisKullanim,
    });
  }

  return bekleyenFaturaYaniti(islemKimligi, "okunuyor");
}

export function arkaPlanFaturaHatasi(kod: string): string {
  if (kod === "OKUYUCU_HAZIR_DEGIL" || kod === "OKUYUCU_ISLEYICI_HAZIR_DEGIL") {
    return "Otomatik fatura i�Yleyicisi �Yu anda haz��r de�Yil. �orǬn olu�Yturulmad��.";
  }
  if (kod === "OKUYUCU_ZAMAN_ASIMI") return "Fatura okuma zaman a�Y��m��na u�Yrad��. Birka�� saniye sonra tekrar deneyebilirsin.";
  if (kod === "FOTOGRAFTA_YAZI_YOK") return "Foto�Yraftan ǬrǬn sat��r�� al��namad��. �orǬn olu�Yturulmad��.";
  if (kod === "KART_KAPSAMI_EKSIK") return "Faturan��n baz�� sat��rlar�� i��in ǬrǬn kart�� olu�Ymad��. Eksik kartlar kaydedilmedi.";
  if (kod === "FATURA_KAYDI_EKSIK") return "Ger��ek sonu�� al��nd�� ancak kayd�� henǬz tamamlanmad��. Ayn�� i�Ylemden devam edebilirsin.";
  if (
    kod === "OKUMA_COZULEMEDI" ||
    kod === "OKUMA_YANITI_BOS" ||
    kod === "OKUYUCU_EKSIK_CEVAP" ||
    kod === "OKUYUCU_TAMAMLANMADI" ||
    kod === "OKUYUCU_ISLEMI_TAMAMLANMADI"
  ) {
    return "Fatura belgesi net okunamad�� veya i�Ylem tamamlanmad��. Foto�Yraf�� daha net ��ekip tekrar yǬkleyebilirsin.";
  }
  return "Fatura i�Yleyicisi ǬrǬn haz��rlamay�� tamamlayamad��. Eksik cevap ǬrǬn kart�� olarak kaydedilmedi.";
}

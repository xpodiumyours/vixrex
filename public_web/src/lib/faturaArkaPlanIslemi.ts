import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EslesmisFaturaSatiri } from "@/lib/faturaEslestir";
import {
  faturaSiteHaritasiAktifMi, faturaYedekAramaAktifMi, geminiPrizAnahtari, googleFaturaAdim1InteractionBaslat, googleFaturaAdim1YanitiniAyristir,
  googleFaturaContinuationDevamBaslat, googleFaturaHaritaEslestirmeBaslat, googleFaturaHaritaEslestirmeDetayliAyristir,
  googleFaturaInteractionBaslat, googleFaturaInteractionDurumOku, googleFaturaInteractionSil,
  googleFaturaKullanimBirlestir, googleFaturaYanitiniAyristir, googleFaturaYedekAramaBaslat,
  type GoogleFaturaAdim1Satir, type GoogleFaturaCanliIzleme, type GoogleFaturaKullanim, type GoogleFaturaUrunKarti,
} from "@/lib/faturaPriz";
import { engelliUreticiAlanlariniOku, eslesenHaritaKayitlariniJsonLdIleZenginlestir, haritaKayitlariniCoz, haritaKayitlariniPaketle, kokAlanAdi, siteHaritasiEslestirmeMetni, ureticiSiteHaritalariniTopla, type SiteHaritasiKaydi } from "@/lib/faturaSiteHaritasi";
import { islemKaydet } from "@/lib/faturaIslemKaydi";
import { islemiYukle } from "@/lib/faturaIslemOku";
import {
  faturaArkaPlanTaslakGerekliMi, faturaArkaPlanTaslakKirasiAl, faturaArkaPlanTaslakKirasiniBirak,
  faturaTaslakDurumOzeti, faturaTaslakYanitiniHazirla,
} from "@/lib/faturaOtomatikTaslakKaydi";
import {
  bedensizTemizUrunAdi, deterministikVaryantId, faturaBedenGrupAnahtari, renkBedenImzasi,
} from "@/lib/faturaKokModel";
import { gorselAdaylariniSuz, kanonikUrunSayfasiUrl } from "@/lib/faturaUrunHazirlama";
import { faturaKatalogMetadatasi } from "@/lib/faturaUrunIcerigi";
import { FATURA_MAKS_RESMI_GORSEL } from "@/lib/productImagePolicy";
import {
  faturaBaslangicZamani, faturaEkSatirKredisiDus, faturaEkSatirKredisiIadeEt,
  faturaOzetSatiri, faturaOzetiniKaydet, faturaSatirlariniTavanaKirp, gecenSaniye,
} from "@/lib/faturaOzeti";

const MAKS_BEKLEME_SATIR_OZETI = 200;
const MAKS_CONTINUATION_HOP_SAYISI = 8;
const FATURA_OKUMA_ZAMAN_ASIMI_MS = 720_000;

export function googleKartlariBelgeAdedi(kartlar: ReadonlyArray<{ quantity: number | null }>): number | null {
  if (!kartlar.length) return null;
  if (!kartlar.every((kart) => typeof kart.quantity === "number" && Number.isFinite(kart.quantity))) return null;
  return kartlar.reduce((toplam, kart) => toplam + (kart.quantity ?? 0), 0);
}

export interface FaturaBeklemeSatirOzeti {
  ad: string; model: string; marka?: string; varyant?: string; gorsel?: string;
  adet: number | null; birim: string; birimFiyat: number | null; barkod: string; gorselHazir?: boolean;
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
      ad: (r.katalog?.resmiAd || ad || "Ürün").trim(), model,
      ...(marka ? { marka } : {}), ...(varyant ? { varyant } : {}), ...(gorsel ? { gorsel } : {}),
      adet: r.adet, birim: (r.birim ?? "").trim(), birimFiyat: r.alisBirimFiyat, barkod: r.barkod.trim(),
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
    const kanitliMi = Boolean(kaynakSayfa) && gorseller.length > 0;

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
      sonuc: kanitliMi ? "kanitli" : "eksik",
      ...(kanitliMi || !kart.reason ? {} : { uyari: kart.reason }),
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
  delete kopya.googleKayitKiraBitis; delete kopya.gecisKiraBitis; delete kopya.faturaAsama;
  delete kopya.araSatirlar; delete kopya.siteHaritasiKayitlari; delete kopya.haritaKartlari;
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

  let satirlar = googleKartlariniSatirlaraCevir(kartlar);
  let aktifKartlar = kartlar;
  let belgeUyarisi = typeof discoveryState.belgeUyarisi === "string" && discoveryState.belgeUyarisi.trim() ? discoveryState.belgeUyarisi.trim() : null;
  const { malBedeli, kdvTutari, odenecekToplam, belgeToplami } = belgeTutarlariniCoz(discoveryState);
  let tasanEkSatir = 0;

  try {
    const dusum = await faturaEkSatirKredisiDus(admin, storeId, satirlar.length, discoveryState);
    if (dusum.dusulemedi) {
      const bazSinir = Math.max(0, Math.trunc(Number(discoveryState.bazKalanSatir ?? 0)));
      if (bazSinir <= 0) throw new Error("INSUFFICIENT_EXTRA_CREDITS");
      const okunanSayisi = satirlar.length;
      satirlar = satirlar.slice(0, bazSinir);
      aktifKartlar = kartlar.slice(0, bazSinir);
      belgeUyarisi = `Faturanızda ${okunanSayisi} ürün satırı okundu; ek satır kredisi doğrulanamadığı için paketinizin kalan ${bazSinir} baz satır hakkı kapsamında ilk ${bazSinir} ürün işlendi.`;
    }
    tasanEkSatir = dusum.dusulen;
    const belgeAdedi = googleKartlariBelgeAdedi(aktifKartlar);
    const beklemeVar = satirlar.some((satir) => satir.sonuc !== "kanitli");
    const aramaDurumu = { erisimHatasi: false, sonrakiSatir: satirlar.length, presetCevabi: { asamaKullanimlari: { okuma: kullanim, kart: null } } };

    const id = await islemKaydet({
      slug, parmakIzi, belgeAdedi, belgeToplami, tedarikci: "", tedarikciVergiNo: "", tedarikciAdres: "", tedarikciSite: "", tedarikciIz: null,
      satirlar, belgeTuru: "fatura", belgeNo: "", belgeTarihi: "", malBedeli, kdvTutari, indirimTutari: null, odenecekToplam, belgeUyarisi, aramaDurumu,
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
        ...(belgeUyarisi ? { document_warning: belgeUyarisi } : {}),
        ...(tasanEkSatir > 0 ? { extra_lines_charged: tasanEkSatir } : {}),
        supplier_site: "",
        discovery_state: { ...temizDiscoveryTemeli(discoveryState), googleInteractionStatus: "completed", ...aramaDurumu },
        updated_at: new Date().toISOString(),
      })
      .eq("id", islemKimligi)
      .eq("store_id", storeId);

    if (guncellemeHatasi) throw new Error("FATURA_KAYDI_EKSIK");
  } catch (hata) {
    if (tasanEkSatir > 0) await faturaEkSatirKredisiIadeEt(admin, storeId, tasanEkSatir);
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
      const kira = await faturaArkaPlanTaslakKirasiAl(admin, storeId, islemKimligi, 310_000);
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
  admin: SupabaseClient, storeId: string, islemKimligi: string, discoveryState: Record<string, unknown>, hataKodu: string,
): Promise<void> {
  await admin.from("invoice_jobs")
    .update({ discovery_state: { ...discoveryState, googleInteractionStatus: "failed", googleInteractionError: hataKodu }, updated_at: new Date().toISOString() })
    .eq("id", islemKimligi).eq("store_id", storeId);
  await faturaOzetiniKaydet(admin, storeId, islemKimligi,
    faturaOzetSatiri({ islemKimligi, satirSayisi: 0, kartSayisi: 0, gorselliSayisi: 0, sureSaniye: gecenSaniye(await faturaBaslangicZamani(admin, storeId, islemKimligi)), hataKodu }));
}

function bosUrunKarti(s: GoogleFaturaAdim1Satir, reason?: string | null): GoogleFaturaUrunKarti {
  return {
    row_id: s.row_id, title: s.title, brand: s.brand, model: s.model, barcode: s.barcode, variant: s.variant,
    size: s.size, quantity: s.quantity, unit: s.unit, unit_price: s.unit_price, category: s.category,
    short_description: s.short_description, official_domain: s.official_domain,
    official_product_url: null, selected_image_url: null, image_urls: [], grounding_sources: [],
    reason: reason ?? s.reason ?? null,
  };
}

function tekMarkaliMi(satirlar: readonly GoogleFaturaAdim1Satir[]): boolean {
  const markalar = new Set(satirlar.map((s) => (s.brand ?? "").trim().toLocaleLowerCase("tr-TR")).filter(Boolean));
  const alanlar = new Set(satirlar.map((s) => kokAlanAdi(s.official_domain)).filter(Boolean));
  return satirlar.every((s) => Boolean((s.brand ?? "").trim())) && markalar.size === 1 && alanlar.size <= 1;
}

function haritaEslesmeleriniUygula(
  araSatirlar: readonly GoogleFaturaAdim1Satir[],
  eslesmeler: ReadonlyArray<{ row_id: string; sira_no: number }>,
  kayitlar: readonly SiteHaritasiKaydi[],
): { hazirKartlar: GoogleFaturaUrunKarti[]; eksikSatirlar: GoogleFaturaAdim1Satir[]; sayfaKartlari: Map<string, GoogleFaturaUrunKarti> } {
  const kayitHaritasi = new Map(kayitlar.map((k) => [k.n, k]));
  const tekMarka = tekMarkaliMi(araSatirlar) && new Set(kayitlar.map((k) => k.d)).size === 1;
  const eslesmeHaritasi = new Map<string, number>();
  for (const e of eslesmeler) if (!eslesmeHaritasi.has(e.row_id)) eslesmeHaritasi.set(e.row_id, e.sira_no);
  const hazirKartlar: GoogleFaturaUrunKarti[] = [];
  const eksikSatirlar: GoogleFaturaAdim1Satir[] = [];
  const sayfaKartlari = new Map<string, GoogleFaturaUrunKarti>();
  for (const satir of araSatirlar) {
    const kayit = kayitHaritasi.get(eslesmeHaritasi.get(satir.row_id) ?? -1);
    const satirKok = kokAlanAdi(satir.official_domain);
    const alanUygun = Boolean(kayit && (satirKok ? kayit.d === satirKok : tekMarka));
    const sayfa = alanUygun && kayit ? kanonikUrunSayfasiUrl(kayit.u)?.tamUrl ?? null : null;
    const gorseller = alanUygun && kayit ? gorselAdaylariniSuz({ adaylar: kayit.i, ustSinir: FATURA_MAKS_RESMI_GORSEL }) : [];
    if (sayfa && gorseller.length > 0) {
      hazirKartlar.push({ ...bosUrunKarti(satir), official_domain: satir.official_domain ?? kayit!.d, official_product_url: sayfa, selected_image_url: gorseller[0] ?? null, image_urls: gorseller, grounding_sources: [sayfa] });
      continue;
    }
    if (sayfa) sayfaKartlari.set(satir.row_id, { ...bosUrunKarti(satir), official_domain: satir.official_domain ?? kayit!.d, official_product_url: sayfa, grounding_sources: [sayfa] });
    eksikSatirlar.push(satir);
  }
  return { hazirKartlar, eksikSatirlar, sayfaKartlari };
}

export async function faturayiArkaPlanaGonder(
  admin: SupabaseClient,
  storeId: string,
  parmakIzi: string,
  goruntu: string | string[],
  satirHakki?: { maksSatirHakki: number; bazKalanSatir: number; kalanEkSatir: number },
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

    const haritaAktif = faturaSiteHaritasiAktifMi();
    const { interactionId, status: baslangicDurumu } = haritaAktif
      ? await googleFaturaAdim1InteractionBaslat(goruntu)
      : await googleFaturaInteractionBaslat(goruntu);
    acilanInteractionId = interactionId;
    const simdi = new Date().toISOString();
    const yeniDiscovery: Record<string, unknown> = {
      googleInteractionId: interactionId,
      googleInteractionStatus: baslangicDurumu === "queued" ? "queued" : "in_progress",
      googleInteractionBaslangic: simdi,
      ...(haritaAktif ? { faturaAsama: "ocr_marka" } : {}),
      ...(satirHakki ? { maksSatirHakki: satirHakki.maksSatirHakki, bazKalanSatir: satirHakki.bazKalanSatir, kalanEkSatir: satirHakki.kalanEkSatir } : {}),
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

  const baslangicMs = Date.parse(String(discoveryState.googleInteractionBaslangic ?? ""));
  if (Number.isFinite(baslangicMs) && Date.now() - baslangicMs > FATURA_OKUMA_ZAMAN_ASIMI_MS) {
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(discoveryState), "OKUYUCU_ZAMAN_ASIMI");
    await tumInteractionlariSil();
    throw new Error("OKUYUCU_ZAMAN_ASIMI");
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

  const hamMetin = oncekiMetin ? oncekiMetin + durum.metin : durum.metin;
  const birikmisKullanim = oncekiKullanim ? googleFaturaKullanimBirlestir(oncekiKullanim, durum.kullanim) : durum.kullanim;
  const faturaAsama = typeof discoveryState.faturaAsama === "string" ? discoveryState.faturaAsama : "";

  const gecisKirasiAl = async (): Promise<number | null> => {
    if (Number(discoveryState.gecisKiraBitis ?? 0) > Date.now()) return null;
    const yeniKira = Date.now() + 60_000;
    const sorgu = admin.from("invoice_jobs")
      .update({ discovery_state: { ...discoveryState, gecisKiraBitis: yeniKira }, updated_at: new Date().toISOString() })
      .eq("id", islemKimligi).eq("store_id", storeId).eq("ingest_complete", false)
      .eq("discovery_state->>googleInteractionId", interactionId);
    const filtreli = discoveryState.gecisKiraBitis !== undefined
      ? sorgu.eq("discovery_state->>gecisKiraBitis", String(discoveryState.gecisKiraBitis))
      : typeof sorgu.is === "function" ? sorgu.is("discovery_state->>gecisKiraBitis", null) : sorgu;
    const { data, error: kiraHata } = await filtreli.select("id").maybeSingle();
    return !kiraHata && data?.id ? yeniKira : null;
  };

  const sonrakiInteractionaGec = async (
    kiraBitis: number,
    baslat: () => Promise<{ interactionId: string; status: string }>,
    ekAlanlar: Record<string, unknown>,
    onizlemeKartlari: readonly GoogleFaturaUrunKarti[],
  ) => {
    let yeni: { interactionId: string; status: string };
    try {
      yeni = await baslat();
    } catch (hata) {
      await admin.from("invoice_jobs")
        .update({ discovery_state: { ...discoveryState, gecisKiraBitis: 0 }, updated_at: new Date().toISOString() })
        .eq("id", islemKimligi).eq("store_id", storeId).eq("discovery_state->>googleInteractionId", interactionId).eq("discovery_state->>gecisKiraBitis", String(kiraBitis));
      throw hata;
    }
    const { data: casSatiri, error: casHatasi } = await admin.from("invoice_jobs")
      .update({
        ...(typeof ekAlanlar.belgeUyarisi === "string" && ekAlanlar.belgeUyarisi ? { document_warning: ekAlanlar.belgeUyarisi } : {}),
        discovery_state: {
          ...discoveryState, ...ekAlanlar, gecisKiraBitis: 0,
          googleInteractionId: yeni.interactionId,
          googleInteractionStatus: yeni.status === "queued" ? "queued" : "in_progress",
          googleOncekiMetin: "", googleBirikmisKullanim: birikmisKullanim,
          googleOncekiInteractionIdler: [...new Set([...oncekiIdler, interactionId])],
          googleContinuationSayisi: 0,
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", islemKimligi).eq("store_id", storeId).eq("ingest_complete", false)
      .eq("discovery_state->>googleInteractionId", interactionId)
      .eq("discovery_state->>gecisKiraBitis", String(kiraBitis))
      .select("id").maybeSingle();
    if (casHatasi || !casSatiri?.id) await googleFaturaInteractionSil(yeni.interactionId);
    return bekleyenFaturaYaniti(islemKimligi, "okunuyor", beklemeSatirOzetiCikar(googleKartlariniSatirlaraCevir(onizlemeKartlari)));
  };

  if (faturaAsama === "ocr_marka") {
    const adim1 = googleFaturaAdim1YanitiniAyristir(hamMetin);
    if (adim1.adim1BicimiMi) {
      if (!adim1.satirlar.length) {
        await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(discoveryState), "FOTOGRAFTA_YAZI_YOK");
        await tumInteractionlariSil();
        throw new Error("FOTOGRAFTA_YAZI_YOK");
      }
      const kirpma = faturaSatirlariniTavanaKirp(adim1.satirlar, typeof discoveryState.maksSatirHakki === "number" ? discoveryState.maksSatirHakki : null);
      const sinirliSatirlar = kirpma.satirlar;
      const belgeUyarisi = kirpma.uyariMetni ?? (typeof discoveryState.belgeUyarisi === "string" ? discoveryState.belgeUyarisi : null);
      const onizleme = sinirliSatirlar.map((s) => bosUrunKarti(s));
      const kira = await gecisKirasiAl();
      if (!kira) return bekleyenFaturaYaniti(islemKimligi, "okunuyor", beklemeSatirOzetiCikar(googleKartlariniSatirlaraCevir(onizleme)));
      const kirpilanSatirSayisi = Math.max(0, kirpma.kirpilanSatirSayisi, typeof discoveryState.kirpilanSatirSayisi === "number" ? discoveryState.kirpilanSatirSayisi : 0);
      const tutarlar = {
        belgeMalBedeli: adim1.malBedeli ?? discoveryState.belgeMalBedeli ?? null,
        belgeKdvTutari: adim1.kdvTutari ?? discoveryState.belgeKdvTutari ?? null,
        belgeToplami: adim1.belgeToplami ?? discoveryState.belgeToplami ?? null,
        ...(belgeUyarisi ? { belgeUyarisi } : {}),
        ...(kirpilanSatirSayisi > 0 ? { kirpilanSatirSayisi } : {}),
      };
      const aktifMarkalar = new Set(sinirliSatirlar.map((s) => (s.brand ?? "").trim().toLowerCase()).filter(Boolean));
      const alanAdlari = [
        ...adim1.markalar.filter((m) => kirpma.kirpilanSatirSayisi === 0 || aktifMarkalar.has((m.brand ?? "").trim().toLowerCase())).map((m) => m.official_domain ?? ""),
        ...sinirliSatirlar.map((s) => s.official_domain ?? ""),
      ].filter(Boolean);
      const engelliAlanSeti = await engelliUreticiAlanlariniOku(admin, alanAdlari);
      const haritaKayitlari = await ureticiSiteHaritalariniTopla({ alanAdlari, engelliAlanlar: engelliAlanSeti });
      const haritaKokSeti = new Set(haritaKayitlari.map((k) => k.d));
      const tekMarka = tekMarkaliMi(sinirliSatirlar) && haritaKokSeti.size === 1;
      const haritaAdaySatirlari = sinirliSatirlar.filter((s) => {
        const kok = kokAlanAdi(s.official_domain);
        return kok ? haritaKokSeti.has(kok) : tekMarka;
      });
      if (haritaKayitlari.length > 0 && haritaAdaySatirlari.length > 0) {
        return sonrakiInteractionaGec(
          kira, () => googleFaturaHaritaEslestirmeBaslat(haritaAdaySatirlari, siteHaritasiEslestirmeMetni(haritaKayitlari)),
          { ...tutarlar, faturaAsama: "harita_eslestir", araSatirlar: sinirliSatirlar, siteHaritasiGz: haritaKayitlariniPaketle(haritaKayitlari), engelliAlanlar: [...engelliAlanSeti] }, onizleme,
        );
      }
      const alanliYedekSatirlari = faturaYedekAramaAktifMi() ? sinirliSatirlar.filter((s) => {
        const kok = kokAlanAdi(s.official_domain);
        return Boolean(kok) && !engelliAlanSeti.has(kok);
      }) : [];
      if (!alanliYedekSatirlari.length) {
        return googleKartlariniDogrudanKaydet({
          admin, storeId, slug, islemKimligi, parmakIzi, discoveryState: { ...discoveryState, ...tutarlar, engelliAlanlar: [...engelliAlanSeti] },
          interactionId, oncekiIdler, kartlar: onizleme, kullanim: birikmisKullanim,
        });
      }
      return sonrakiInteractionaGec(
        kira, () => googleFaturaYedekAramaBaslat(alanliYedekSatirlari),
        { ...tutarlar, faturaAsama: "yedek_arama", araSatirlar: sinirliSatirlar, haritaKartlari: [], engelliAlanlar: [...engelliAlanSeti] }, onizleme,
      );
    }
  }

  if (faturaAsama === "harita_eslestir") {
    const araSatirlar = Array.isArray(discoveryState.araSatirlar) ? (discoveryState.araSatirlar as GoogleFaturaAdim1Satir[]) : [];
    const kayitlar = haritaKayitlariniCoz(discoveryState.siteHaritasiGz);
    const haritaSonucu = googleFaturaHaritaEslestirmeDetayliAyristir(hamMetin);
    const unmatchedMap = new Map(haritaSonucu.unmatched.map((u) => [u.row_id, u.reason]));
    const zenginKayitlar = await eslesenHaritaKayitlariniJsonLdIleZenginlestir({ kayitlar, eslesenNolar: haritaSonucu.matches.map((m) => m.sira_no) });
    const { hazirKartlar, eksikSatirlar, sayfaKartlari } = haritaEslesmeleriniUygula(araSatirlar, haritaSonucu.matches, zenginKayitlar);
    const hazirMap = new Map(hazirKartlar.map((k) => [k.row_id, k]));
    const tumOnizleme = araSatirlar.map((s) => hazirMap.get(s.row_id) ?? sayfaKartlari.get(s.row_id) ?? bosUrunKarti(s, unmatchedMap.get(s.row_id)));
    const engelliAlanSeti = new Set(Array.isArray(discoveryState.engelliAlanlar) ? (discoveryState.engelliAlanlar as string[]) : []);
    const alanliEksikler = faturaYedekAramaAktifMi() ? eksikSatirlar.filter((s) => {
      const kok = kokAlanAdi(s.official_domain);
      return Boolean(kok) && !engelliAlanSeti.has(kok);
    }) : [];
    if (alanliEksikler.length === 0) {
      return googleKartlariniDogrudanKaydet({
        admin, storeId, slug, islemKimligi, parmakIzi,
        discoveryState: { ...discoveryState, siteHaritasiGz: undefined },
        interactionId, oncekiIdler, kartlar: tumOnizleme, kullanim: birikmisKullanim,
      });
    }
    const kira = await gecisKirasiAl();
    if (!kira) return bekleyenFaturaYaniti(islemKimligi, "okunuyor", beklemeSatirOzetiCikar(googleKartlariniSatirlaraCevir(tumOnizleme)));
    const yedekAraSatirlar = araSatirlar.map((s) => ({
      ...s,
      reason: unmatchedMap.get(s.row_id) ?? s.reason ?? null,
    }));
    return sonrakiInteractionaGec(
      kira, () => googleFaturaYedekAramaBaslat(alanliEksikler),
      { faturaAsama: "yedek_arama", siteHaritasiGz: undefined, haritaKartlari: hazirKartlar, engelliAlanlar: [...engelliAlanSeti], araSatirlar: yedekAraSatirlar }, tumOnizleme,
    );
  }

  if (faturaAsama === "yedek_arama") {
    const cozulmusYedek = googleFaturaYanitiniAyristir(hamMetin);
    const araSatirlar = Array.isArray(discoveryState.araSatirlar) ? (discoveryState.araSatirlar as GoogleFaturaAdim1Satir[]) : [];
    const haritaKartlari = Array.isArray(discoveryState.haritaKartlari) ? (discoveryState.haritaKartlari as GoogleFaturaUrunKarti[]) : [];
    const haritaMap = new Map(haritaKartlari.map((k) => [k.row_id, k]));
    const yedekMap = new Map(cozulmusYedek.kartlar.map((k) => [k.row_id, k]));
    const birlesik = araSatirlar.map((satir) => {
      const haritadan = haritaMap.get(satir.row_id);
      if (haritadan) return haritadan;
      const yedek = yedekMap.get(satir.row_id);
      if (!yedek) return bosUrunKarti(satir);
      return {
        ...bosUrunKarti(satir),
        title: yedek.title || satir.title, brand: yedek.brand ?? satir.brand, model: yedek.model ?? satir.model,
        barcode: satir.barcode ?? yedek.barcode, variant: yedek.variant ?? satir.variant, size: yedek.size ?? satir.size,
        category: yedek.category ?? satir.category, short_description: yedek.short_description ?? satir.short_description,
        official_domain: yedek.official_domain ?? satir.official_domain, official_product_url: yedek.official_product_url,
        selected_image_url: yedek.selected_image_url, image_urls: yedek.image_urls, grounding_sources: yedek.grounding_sources,
        reason: yedek.reason ?? satir.reason ?? null,
      };
    });
    const sonKartlar = birlesik.length > 0 ? birlesik : cozulmusYedek.kartlar;
    if (!sonKartlar.length) {
      await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(discoveryState), "FOTOGRAFTA_YAZI_YOK");
      await tumInteractionlariSil();
      throw new Error("FOTOGRAFTA_YAZI_YOK");
    }
    return googleKartlariniDogrudanKaydet({
      admin, storeId, slug, islemKimligi, parmakIzi,
      discoveryState: {
        ...discoveryState,
        belgeMalBedeli: discoveryState.belgeMalBedeli ?? cozulmusYedek.malBedeli ?? null,
        belgeKdvTutari: discoveryState.belgeKdvTutari ?? cozulmusYedek.kdvTutari ?? null,
        belgeToplami: discoveryState.belgeToplami ?? cozulmusYedek.belgeToplami ?? null,
      },
      interactionId, oncekiIdler, kartlar: sonKartlar, kullanim: birikmisKullanim,
    });
  }

  const cozulmus = oncekiMetin
    ? googleFaturaYanitiniAyristir(hamMetin)
    : { kartlar: durum.kartlar, malBedeli: durum.malBedeli, kdvTutari: durum.kdvTutari, belgeToplami: durum.belgeToplami };

  if (!cozulmus.kartlar.length) {
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(discoveryState), "FOTOGRAFTA_YAZI_YOK");
    await tumInteractionlariSil();
    throw new Error("FOTOGRAFTA_YAZI_YOK");
  }
  const kirpma = faturaSatirlariniTavanaKirp(cozulmus.kartlar, typeof discoveryState.maksSatirHakki === "number" ? discoveryState.maksSatirHakki : null);
  const belgeUyarisi = kirpma.uyariMetni ?? (typeof discoveryState.belgeUyarisi === "string" ? discoveryState.belgeUyarisi : null);
  const kirpilanSatirSayisi = Math.max(0, kirpma.kirpilanSatirSayisi, typeof discoveryState.kirpilanSatirSayisi === "number" ? discoveryState.kirpilanSatirSayisi : 0);
  return googleKartlariniDogrudanKaydet({
    admin, storeId, slug, islemKimligi, parmakIzi,
    discoveryState: {
      ...discoveryState,
      ...(belgeUyarisi ? { belgeUyarisi } : {}),
      ...(kirpilanSatirSayisi > 0 ? { kirpilanSatirSayisi } : {}),
      belgeMalBedeli: cozulmus.malBedeli ?? discoveryState.belgeMalBedeli ?? null,
      belgeKdvTutari: cozulmus.kdvTutari ?? discoveryState.belgeKdvTutari ?? null,
      belgeToplami: cozulmus.belgeToplami ?? discoveryState.belgeToplami ?? null,
    },
    interactionId, oncekiIdler, kartlar: kirpma.satirlar, kullanim: birikmisKullanim,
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

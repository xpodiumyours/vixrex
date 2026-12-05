import { randomUUID } from "node:crypto";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { faturaIstekGovdesi, faturaYanitiniOku, type GoruSatiri, type GoruSonucu } from "@/lib/faturaGoru";
import {
  faturaPrizAnahtari,
  geminiPrizAktifMi,
  googleBelgeVeKumeKartlariniBirlestir,
  googleFaturaBelgeOkumaBaslat,
  googleFaturaBelgeOkumaDurumOku,
  googleFaturaInteractionDurumOku,
  googleFaturaInteractionSil,
  googleKullanimlariniBirlestir,
  googleUreticiKumelerineAyir,
  googleUreticiKumesiInteractionBaslat,
  openRouterPrizAnahtari,
  type GoogleBelgeOkumaSatiri,
  type GoogleFaturaKullanim,
  type GoogleFaturaUrunKarti,
} from "@/lib/faturaPriz";
import { faturaSatiriniAktar } from "@/lib/faturaPresetAktarimi";
import { islemKaydet } from "@/lib/faturaIslemKaydi";
import { islemiYukle } from "@/lib/faturaIslemOku";
import {
  faturaArkaPlanTaslakKirasiAl,
  faturaArkaPlanTaslakKirasiniBirak,
  faturaTaslakYanitiniHazirla,
} from "@/lib/faturaOtomatikTaslakKaydi";
import {
  akis,
  kartPresetIstekGovdesi,
  kartPresetIstekGovdesiSatirlar,
  kartPresetPaketSatirlari,
  kartPresetYanitiniOku,
  OPENROUTER_KART_PAKET_BOYUTU,
  tekillesmeKarari,
  URUN_KART_PRESET,
  type PresetAkis,
} from "@/lib/faturaKartPreset";
import { faturaBaslangicZamani, faturaOzetSatiri, faturaOzetiniKaydet, gecenSaniye } from "@/lib/faturaOzeti";
import { alanAdiCikar, kural32MetinTemizle, resmiAlanAdiUygunMu } from "@/lib/faturaUrunHazirlama";
import { kaynakGorselleriniHazirla, logoVeyaTemaGorseliMi } from "@/lib/faturaGorsel";
import { r2DepoAktifMi } from "@/lib/gorselDepo";

export const OKUMA_PRESET = "@preset/vixrex-qwen-fatura-okuma-suzme";
export const OTOMATIK_FATURA_PRESET = URUN_KART_PRESET;
export const MAX_OPENROUTER_KART_PAKET = 10;

type PaketKaynagi = "google_tamamlama" | "openrouter_parcali";

interface PaketliOkumaDurumu extends GoruSonucu {
  presetAkis: PresetAkis;
  paketKaynagi: PaketKaynagi;
  paketler: number[][];
  paketIndeksi: number;
  tamamlananSatirlar: Record<string, GoruSatiri>;
  googleKullanim?: GoogleFaturaKullanim | null;
  kartKullanimlari: Array<Record<string, unknown>>;
}

export function googleKartlariBelgeAdedi(kartlar: ReadonlyArray<{ quantity: number | null }>): number | null {
  if (!kartlar.length) return null;
  if (!kartlar.every((kart) => typeof kart.quantity === "number" && Number.isFinite(kart.quantity))) return null;
  return kartlar.reduce((toplam, kart) => toplam + (kart.quantity ?? 0), 0);
}

export interface FaturaBeklemeSatirOzeti {
  ad: string;
  model: string;
  adet: number | null;
  birim: string;
  birimFiyat: number | null;
  barkod: string;
  gorselHazir?: boolean;
}

function beklemeSatirOzetiCikar(ham: unknown): FaturaBeklemeSatirOzeti[] | undefined {
  if (!ham || typeof ham !== "object") return undefined;
  const satirlar = (ham as { satirlar?: unknown }).satirlar;
  if (!Array.isArray(satirlar) || satirlar.length === 0) return undefined;
  const ozetler: FaturaBeklemeSatirOzeti[] = [];
  for (const item of satirlar.slice(0, 30)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const ad = typeof r.ad === "string" ? r.ad.trim() : "";
    const model = typeof r.model === "string" ? r.model.trim() : "";
    if (!ad && !model) continue;
    ozetler.push({
      ad: ad || model,
      model,
      adet: typeof r.adet === "number" && Number.isFinite(r.adet) ? r.adet : null,
      birim: typeof r.birim === "string" ? r.birim.trim() : "",
      birimFiyat: typeof r.birimFiyat === "number" && Number.isFinite(r.birimFiyat) ? r.birimFiyat : null,
      barkod: typeof r.barkod === "string" ? r.barkod.trim() : "",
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
) {
  return {
    tamam: false,
    hazirlaniyor: true,
    islemKimligi,
    asama,
    mesaj: "Fatura okunuyor ve ürün kartları hazırlanıyor. Aynı faturayı tekrar yüklemene gerek yok.",
    ...(okunanSatirlar && okunanSatirlar.length > 0 ? { okunanSatirlar } : {}),
    ...(typeof hazirKartSayisi === "number" && Number.isFinite(hazirKartSayisi) ? { hazirKartSayisi } : {}),
    ...(typeof toplamKartSayisi === "number" && Number.isFinite(toplamKartSayisi) ? { toplamKartSayisi } : {}),
  };
}

function googleKartlariniGoruSatirlarinaCevir(kartlar: GoogleFaturaUrunKarti[]): GoruSatiri[] {
  return kartlar.map((kart, sira) => ({
    satirNo: sira + 1,
    hamSatir: kart.title,
    model: kart.model ?? "",
    ad: kart.title,
    barkod: kart.barcode ?? "",
    varyant: kart.variant ?? "",
    beden: kart.size ?? "",
    marka: kart.brand ?? "",
    adet: kart.quantity,
    birim: kart.unit ?? "",
    birimFiyat: kart.unit_price,
    tutar:
      kart.unit_price !== null && kart.quantity !== null && Number.isFinite(kart.quantity)
        ? Number((kart.unit_price * kart.quantity).toFixed(2))
        : null,
    okumaGuveni: 1,
    dogrulamaDurumu: kart.official_product_url ? "Doğrulandı" : "Araştırılamadı",
    siteGorsel: kart.image_urls[0] ?? "",
    siteGorseller: kart.image_urls,
    siteSayfa: kart.official_product_url ?? "",
    siteKategori: kart.category ?? "",
    siteAciklama: kart.short_description ?? "",
    siteMarka: kart.brand ?? "",
    siteVaryant: kart.variant ?? "",
    kaynaklar: kart.grounding_sources,
  }));
}

function googleKartlariniSatirlaraCevir(kartlar: GoogleFaturaUrunKarti[]) {
  return googleKartlariniGoruSatirlarinaCevir(kartlar).map((satir) => faturaSatiriniAktar(satir, ""));
}

function ortakGoogleResmiAlani(kartlar: GoogleFaturaUrunKarti[]): string {
  const alanlar = new Set<string>();
  for (const kart of kartlar) {
    const alan = alanAdiCikar(kart.official_domain) || alanAdiCikar(kart.official_product_url);
    if (alan) alanlar.add(alan);
  }
  if (alanlar.size !== 1) return "";
  const [tekAlan] = alanlar;
  return resmiAlanAdiUygunMu(`https://${tekAlan}`, null, { gorsel: false }) ? `https://${tekAlan}` : "";
}

const ESZAMANLI_R2_ISITMA = 4;
const R2_ISITMA_SURESI_MS = 45_000;

function gecerliBelgeTutari(deger: unknown): number | null {
  return typeof deger === "number" && Number.isFinite(deger) && deger >= 0 ? deger : null;
}

function belgeTutarlariniCoz(discoveryState?: Record<string, unknown> | null): {
  malBedeli: number | null;
  kdvTutari: number | null;
  odenecekToplam: number | null;
  belgeToplami: number | null;
} {
  const malBedeli = gecerliBelgeTutari(discoveryState?.belgeMalBedeli);
  const kdvTutari = gecerliBelgeTutari(discoveryState?.belgeKdvTutari);
  const odenecekToplam = gecerliBelgeTutari(discoveryState?.belgeToplami);
  const belgeToplami = kdvTutari !== null ? (odenecekToplam ?? malBedeli) : malBedeli;
  return { malBedeli, kdvTutari, odenecekToplam, belgeToplami };
}

function kumeGorselleriniArkaPlandaIsit(
  admin: SupabaseClient,
  slug: string,
  kartlar: readonly GoogleFaturaUrunKarti[],
): void {
  if (!r2DepoAktifMi() || !kartlar.length) return;
  const isler = kartlar
    .map((kart) => {
      const adaylar = (kart.image_urls ?? [])
        .map((u) => (typeof u === "string" ? u.trim() : ""))
        .filter((u) => u.startsWith("https://") && !logoVeyaTemaGorseliMi(u));
      const kaynakSayfa =
        typeof kart.official_product_url === "string" ? kart.official_product_url.trim() : "";
      return { adaylar, kaynakSayfa };
    })
    .filter((is) => is.adaylar.length > 0);
  if (!isler.length) return;
  const calistir = async () => {
    const sonTarih = Date.now() + R2_ISITMA_SURESI_MS;
    let sira = 0;
    const isciSayisi = Math.min(ESZAMANLI_R2_ISITMA, isler.length);
    await Promise.allSettled(
      Array.from({ length: isciSayisi }, async () => {
        while (sira < isler.length) {
          const i = sira;
          sira += 1;
          if (Date.now() >= sonTarih) break;
          await kaynakGorselleriniHazirla({
            admin,
            slug,
            kaynakSayfa: isler[i].kaynakSayfa,
            adaylar: isler[i].adaylar,
            sonTarih,
          });
        }
      }),
    );
  };
  try {
    after(() => calistir());
  } catch {
    void calistir();
  }
}

function googleOkumaKur(
  kartlar: GoogleFaturaUrunKarti[],
  discoveryState?: Record<string, unknown>,
): GoruSonucu {
  const { malBedeli, kdvTutari, odenecekToplam, belgeToplami } = belgeTutarlariniCoz(discoveryState);
  return {
    tedarikci: "",
    tedarikciVergiNo: "",
    tedarikciAdres: "",
    tedarikciSite: ortakGoogleResmiAlani(kartlar),
    satirlar: googleKartlariniGoruSatirlarinaCevir(kartlar),
    belgeAdedi: googleKartlariBelgeAdedi(kartlar),
    belgeToplami,
    belgeTuru: "fatura",
    belgeNo: "",
    belgeTarihi: "",
    malBedeli,
    kdvTutari,
    indirimTutari: null,
    odenecekToplam,
    maliyet: null,
    gercekMaliyet: null,
    girdiToken: 0,
    ciktiToken: 0,
    akilToken: 0,
    gruplar: [],
    uyarilar: [],
  };
}

function paketliReadResultGecerliMi(ham: unknown): ham is PaketliOkumaDurumu {
  if (!ham || typeof ham !== "object" || Array.isArray(ham)) return false;
  const o = ham as Record<string, unknown>;
  if (o.paketKaynagi !== "google_tamamlama" && o.paketKaynagi !== "openrouter_parcali") return false;
  if (o.presetAkis !== "mevcut" && o.presetAkis !== "yeni") return false;
  if (!Array.isArray(o.satirlar) || !o.satirlar.length) return false;
  if (!Array.isArray(o.paketler) || !o.paketler.length || o.paketler.length > MAX_OPENROUTER_KART_PAKET) {
    return false;
  }
  const paketlerGecerli = o.paketler.every(
    (paket) =>
      Array.isArray(paket) &&
      paket.length > 0 &&
      paket.every((satirNo) => typeof satirNo === "number" && Number.isInteger(satirNo) && satirNo >= 1),
  );
  if (!paketlerGecerli) return false;
  if (
    typeof o.paketIndeksi !== "number" ||
    !Number.isInteger(o.paketIndeksi) ||
    o.paketIndeksi < 0 ||
    o.paketIndeksi >= o.paketler.length
  ) {
    return false;
  }
  if (!o.tamamlananSatirlar || typeof o.tamamlananSatirlar !== "object" || Array.isArray(o.tamamlananSatirlar)) {
    return false;
  }
  return true;
}

function googleTamamlamaSatiriniBirlestir(googleSatir: GoruSatiri, orSatir: GoruSatiri): GoruSatiri {
  const googleSayfaGecerli = Boolean(
    googleSatir.siteSayfa && resmiAlanAdiUygunMu(googleSatir.siteSayfa, null, { gorsel: false }),
  );
  const orSayfaGecerli = Boolean(
    orSatir.siteSayfa && resmiAlanAdiUygunMu(orSatir.siteSayfa, null, { gorsel: false }),
  );
  const siteSayfa = googleSayfaGecerli
    ? (googleSatir.siteSayfa ?? "")
    : orSayfaGecerli
      ? (orSatir.siteSayfa ?? "")
      : "";

  const googleGorseller = [
    ...new Set(
      [...(googleSatir.siteGorseller ?? []), googleSatir.siteGorsel ?? ""]
        .map((url) => url.trim())
        .filter(Boolean),
    ),
  ];
  const kilitliAlan = alanAdiCikar(siteSayfa) || null;
  const orGorseller = [
    ...new Set(
      [...(orSatir.siteGorseller ?? []), orSatir.siteGorsel ?? ""]
        .map((url) => url.trim())
        .filter(
          (url) =>
            url.startsWith("https://") &&
            !logoVeyaTemaGorseliMi(url) &&
            resmiAlanAdiUygunMu(url, kilitliAlan, { gorsel: true }),
        ),
    ),
  ];
  const siteGorseller = googleGorseller.length > 0 ? googleGorseller : orGorseller;
  const siteGorsel = siteGorseller[0] ?? "";

  const hamAd = !googleSayfaGecerli && siteSayfa && orSatir.ad ? orSatir.ad : googleSatir.ad;
  const ad = kural32MetinTemizle(hamAd) || kural32MetinTemizle(googleSatir.ad) || googleSatir.ad;
  const siteAciklama = kural32MetinTemizle(googleSatir.siteAciklama || orSatir.siteAciklama || "");
  const siteKategori = kural32MetinTemizle(googleSatir.siteKategori || orSatir.siteKategori || "");
  const marka = kural32MetinTemizle(googleSatir.marka || orSatir.siteMarka || orSatir.marka || "");
  const siteMarka = kural32MetinTemizle(googleSatir.siteMarka || marka || orSatir.siteMarka || "");
  const siteVaryant = kural32MetinTemizle(googleSatir.siteVaryant || googleSatir.varyant || orSatir.siteVaryant || "");
  const mevcutKaynaklar = Array.isArray(googleSatir.kaynaklar) ? googleSatir.kaynaklar : [];
  const kaynaklar =
    siteSayfa && !mevcutKaynaklar.includes(siteSayfa)
      ? [...mevcutKaynaklar, siteSayfa]
      : mevcutKaynaklar;

  return {
    ...googleSatir,
    ad,
    marka,
    siteAciklama,
    siteKategori,
    siteMarka,
    siteVaryant,
    siteSayfa,
    siteGorsel,
    siteGorseller,
    dogrulamaDurumu: siteSayfa ? "Doğrulandı" : googleSatir.dogrulamaDurumu || "Araştırılamadı",
    kaynaklar,
    eksikler: siteSayfa && siteGorseller.length > 0 ? [] : googleSatir.eksikler ?? [],
  };
}

function paketliSatirlariBirlestir(
  paketDurumu: PaketliOkumaDurumu,
  tamamlananlar: Record<string, GoruSatiri>,
  secilenAkis: PresetAkis,
): GoruSatiri[] {
  const birlesik = paketDurumu.satirlar.map((taban, sira) => {
    const anahtar = String(sira + 1);
    return Object.hasOwn(tamamlananlar, anahtar) ? tamamlananlar[anahtar] : taban;
  });
  if (paketDurumu.paketKaynagi === "openrouter_parcali" && secilenAkis === "yeni") {
    const tekrarlar = tekillesmeKarari(paketDurumu.satirlar).indirgenen;
    birlesik.forEach((satir, sira) => {
      const anahtar = String(sira + 1);
      const kanonik = tekrarlar.get(anahtar);
      if (kanonik === undefined || Object.hasOwn(tamamlananlar, anahtar)) return;
      const kaynak = birlesik[kanonik - 1];
      if (!kaynak) return;
      const uyari = `Aynı ürün belgede ${kanonik}. satırda da geçiyor; tek kart açılır.`;
      const mevcutEksikler = Array.isArray(kaynak.eksikler) ? kaynak.eksikler : [];
      birlesik[sira] = {
        ...satir,
        ad: kaynak.ad || satir.ad,
        siteAciklama: kaynak.siteAciklama,
        siteKategori: kaynak.siteKategori,
        siteMarka: kaynak.siteMarka,
        siteVaryant: kaynak.siteVaryant,
        gorselKullanimDurumu: kaynak.gorselKullanimDurumu,
        siteSayfa: kaynak.siteSayfa,
        siteGorsel: kaynak.siteGorsel,
        siteGorseller: kaynak.siteGorseller,
        dogrulamaDurumu: kaynak.dogrulamaDurumu,
        eslesenBilgiler: kaynak.eslesenBilgiler,
        gorselDogrulamaDurumu: kaynak.gorselDogrulamaDurumu,
        kaynaklar: kaynak.kaynaklar,
        duplicateGroup: kaynak.duplicateGroup ?? null,
        canonicalRowId: String(kanonik),
        eksikler: mevcutEksikler.includes(uyari) ? mevcutEksikler : [...mevcutEksikler, uyari],
      };
    });
  }
  return birlesik;
}

async function googleKartlariniDogrudanKaydet(args: {
  admin: SupabaseClient;
  storeId: string;
  slug: string;
  islemKimligi: string;
  parmakIzi: string;
  discoveryState: Record<string, unknown>;
  interactionId: string;
  ekSilinecekInteractionIdler?: readonly string[];
  kartlar: GoogleFaturaUrunKarti[];
  kullanim: GoogleFaturaKullanim;
}): Promise<Record<string, unknown>> {
  const {
    admin,
    storeId,
    slug,
    islemKimligi,
    parmakIzi,
    discoveryState,
    interactionId,
    ekSilinecekInteractionIdler,
    kartlar,
    kullanim,
  } = args;
  const satirlar = googleKartlariniSatirlaraCevir(kartlar);
  const belgeAdedi = googleKartlariBelgeAdedi(kartlar);
  const beklemeVar = satirlar.some((satir) => satir.sonuc !== "kanitli");
  const aramaDurumu = {
    erisimHatasi: false,
    sonrakiSatir: satirlar.length,
    presetCevabi: {
      asamaKullanimlari: {
        okuma: kullanim,
        kart: null,
      },
    },
  };

  const tedarikciSite = ortakGoogleResmiAlani(kartlar);
  const { malBedeli, kdvTutari, odenecekToplam, belgeToplami } = belgeTutarlariniCoz(discoveryState);

  const id = await islemKaydet({
    slug,
    parmakIzi,
    belgeAdedi,
    belgeToplami,
    tedarikci: "",
    tedarikciVergiNo: "",
    tedarikciAdres: "",
    tedarikciSite,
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
      supplier_site: tedarikciSite,
      discovery_state: {
        ...discoveryState,
        googleInteractionStatus: "completed",
        ...aramaDurumu,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", islemKimligi)
    .eq("store_id", storeId);

  if (guncellemeHatasi) throw new Error("FATURA_KAYDI_EKSIK");
  const silinecekler = [interactionId, ...(ekSilinecekInteractionIdler ?? [])].filter(Boolean);
  if (silinecekler.length > 0) {
    await Promise.allSettled(silinecekler.map((silId) => googleFaturaInteractionSil(silId)));
  }
  try {
    const kayit = await islemiYukle(admin, storeId, islemKimligi);
    if (kayit?.satirlar?.length) {
      const kira = await faturaArkaPlanTaslakKirasiAl(admin, storeId, islemKimligi);
      if (kira.alindi) {
        try {
          return await faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
        } finally {
          await faturaArkaPlanTaslakKirasiniBirak(admin, storeId, islemKimligi, kira.token);
        }
      }
    }
  } catch {
    void 0;
  }
  return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", beklemeSatirOzetiCikar({ satirlar }));
}

async function googleTamamlamaFailSafeKaydet(args: {
  admin: SupabaseClient;
  storeId: string;
  slug: string;
  islemKimligi: string;
  parmakIzi: string;
  discoveryState: Record<string, unknown> | null;
  paketDurumu: PaketliOkumaDurumu;
}): Promise<Record<string, unknown>> {
  const { admin, storeId, slug, islemKimligi, parmakIzi, discoveryState, paketDurumu } = args;
  if (!parmakIzi) throw new Error("FATURA_KAYDI_EKSIK");
  const birlesikGoru = paketliSatirlariBirlestir(
    paketDurumu,
    paketDurumu.tamamlananSatirlar,
    paketDurumu.presetAkis,
  );
  const satirlar = birlesikGoru.map((satir) => faturaSatiriniAktar(satir, ""));
  const belgeAdedi = paketDurumu.belgeAdedi ?? null;
  const beklemeVar = satirlar.some((satir) => satir.sonuc !== "kanitli");
  const aramaDurumu = {
    erisimHatasi: false,
    sonrakiSatir: satirlar.length,
    presetCevabi: {
      belgeEkleri: {},
      gruplar: paketDurumu.gruplar ?? [],
      uyarilar: beklemeVar ? [...(paketDurumu.uyarilar ?? []), "Bazı ürünlerin görselleri tamamlanamadı; eksik satırları kontrol edebilirsin."] : (paketDurumu.uyarilar ?? []),
      asamaKullanimlari: {
        okuma: paketDurumu.googleKullanim ?? null,
        kart: Array.isArray(paketDurumu.kartKullanimlari) && paketDurumu.kartKullanimlari.length
          ? paketDurumu.kartKullanimlari
          : null,
      },
    },
  };

  const id = await islemKaydet({
    slug,
    parmakIzi,
    belgeAdedi,
    belgeToplami: paketDurumu.belgeToplami ?? null,
    tedarikci: "",
    tedarikciVergiNo: "",
    tedarikciAdres: "",
    tedarikciSite: paketDurumu.tedarikciSite ?? "",
    tedarikciIz: null,
    satirlar,
    belgeTuru: paketDurumu.belgeTuru || "fatura",
    belgeNo: "",
    belgeTarihi: "",
    malBedeli: paketDurumu.malBedeli ?? null,
    kdvTutari: paketDurumu.kdvTutari ?? null,
    indirimTutari: null,
    odenecekToplam: paketDurumu.odenecekToplam ?? null,
    aramaDurumu,
  });
  if (!id || id !== islemKimligi) throw new Error("FATURA_KAYDI_EKSIK");

  const simdi = new Date().toISOString();
  if (typeof admin.from === "function") {
    const { error: isGuncellemeHatasi } = await admin
      .from("invoice_jobs")
      .update({
        status: beklemeVar ? "inceleme" : "eslestirme",
        document_adet: belgeAdedi,
        document_type: paketDurumu.belgeTuru || "fatura",
        goods_total: paketDurumu.malBedeli ?? null,
        vat_total: paketDurumu.kdvTutari ?? null,
        document_total: paketDurumu.belgeToplami ?? null,
        payable_total: paketDurumu.odenecekToplam ?? null,
        supplier_site: paketDurumu.tedarikciSite ?? "",
        discovery_state: {
          ...(discoveryState ?? {}),
          googleInteractionStatus: "completed",
          ...aramaDurumu,
        },
        updated_at: simdi,
      })
      .eq("id", islemKimligi)
      .eq("store_id", storeId);
    if (isGuncellemeHatasi) throw new Error("FATURA_KAYDI_EKSIK");

    await admin
      .from("invoice_provider_runs")
      .update({
        state: "processed",
        error_code: null,
        response_body: null,
        finished_at: simdi,
      })
      .eq("job_id", islemKimligi)
      .eq("store_id", storeId);
  }

  const kayit = await islemiYukle(admin, storeId, islemKimligi);
  if (!kayit?.satirlar.length) throw new Error("FATURA_KAYDI_EKSIK");
  return faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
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
    .update({
      discovery_state: {
        ...discoveryState,
        googleInteractionStatus: "failed",
        googleInteractionError: hataKodu,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", islemKimligi)
    .eq("store_id", storeId);
}

async function googleOpenRouterYedekSigortasinaDevret(args: {
  admin: SupabaseClient;
  storeId: string;
  slug: string;
  islemKimligi: string;
  parmakIzi: string;
  discoveryState: Record<string, unknown>;
  interactionId: string;
  ekSilinecekInteractionIdler?: readonly string[];
  kartlar: GoogleFaturaUrunKarti[];
  kullanim: GoogleFaturaKullanim;
}): Promise<Record<string, unknown>> {
  const {
    admin,
    storeId,
    slug,
    islemKimligi,
    parmakIzi,
    discoveryState,
    interactionId,
    ekSilinecekInteractionIdler,
    kartlar,
    kullanim,
  } = args;
  const eksikSatirlar = kartlar
    .map((kart, sira) => (!kart.image_urls.length || !kart.official_product_url ? sira + 1 : 0))
    .filter((satirNo) => satirNo > 0);
  const openRouterAnahtar = openRouterPrizAnahtari();

  if (!eksikSatirlar.length || !openRouterAnahtar) {
    return googleKartlariniDogrudanKaydet({
      admin,
      storeId,
      slug,
      islemKimligi,
      parmakIzi,
      discoveryState,
      interactionId,
      ekSilinecekInteractionIdler,
      kartlar,
      kullanim,
    });
  }

  const googleOkuma = googleOkumaKur(kartlar, discoveryState);
  const islemAkisi = akis();
  const paketler: number[][] = [];
  for (
    let bas = 0;
    bas < eksikSatirlar.length && paketler.length < MAX_OPENROUTER_KART_PAKET;
    bas += OPENROUTER_KART_PAKET_BOYUTU
  ) {
    paketler.push(eksikSatirlar.slice(bas, bas + OPENROUTER_KART_PAKET_BOYUTU));
  }
  const paketDurumu: PaketliOkumaDurumu = {
    ...googleOkuma,
    presetAkis: islemAkisi,
    paketKaynagi: "google_tamamlama",
    paketler,
    paketIndeksi: 0,
    tamamlananSatirlar: {},
    googleKullanim: kullanim,
    kartKullanimlari: [],
  };

  try {
    const simdi = new Date().toISOString();
    const { error: stagingHatasi } = await admin
      .from("invoice_provider_runs")
      .upsert(
        {
          job_id: islemKimligi,
          store_id: storeId,
          stage: "reading",
          state: "received",
          request_id: null,
          read_result: paketDurumu,
          callback_sent_at: simdi,
        },
        { onConflict: "job_id", ignoreDuplicates: true },
      );
    if (stagingHatasi) throw new Error("STAGING_HATASI");

    const ilerleme = await admin.rpc("advance_invoice_provider_job", {
      p_store_id: storeId,
      p_job_id: islemKimligi,
      p_read_result: paketDurumu,
      p_body: kartPresetIstekGovdesiSatirlar(googleOkuma, paketler[0], islemAkisi),
      p_api_key: openRouterAnahtar,
    });
    if (ilerleme.error || ilerleme.data?.success !== true) {
      throw new Error("ADVANCE_HATASI");
    }

    const { error: durumHatasi } = await admin
      .from("invoice_jobs")
      .update({
        discovery_state: {
          ...discoveryState,
          googleInteractionStatus: "openrouter_tamamlama",
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", islemKimligi)
      .eq("store_id", storeId);
    if (durumHatasi) throw new Error("DISCOVERY_HATASI");

    const silinecekler = [interactionId, ...(ekSilinecekInteractionIdler ?? [])].filter(Boolean);
    if (silinecekler.length > 0) {
      await Promise.allSettled(silinecekler.map((silId) => googleFaturaInteractionSil(silId)));
    }
    return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", beklemeSatirOzetiCikar(googleOkuma));
  } catch {
    return googleKartlariniDogrudanKaydet({
      admin,
      storeId,
      slug,
      islemKimligi,
      parmakIzi,
      discoveryState,
      interactionId,
      ekSilinecekInteractionIdler,
      kartlar,
      kullanim,
    });
  }
}

const KUME_POLL_KIRA_SURESI_MS = 8_000;
const KUME_IS_MAKS_SURESI_MS = 8 * 60_000;

interface GoogleKumeIsi {
  kumeId: string;
  interactionId: string;
  status: "in_progress" | "completed" | "failed";
  beklenenRowIdler: string[];
  kartlar: GoogleFaturaUrunKarti[];
  kullanim: GoogleFaturaKullanim | null;
}

function gorselHazirRowIdleriBul(kumeler: readonly GoogleKumeIsi[]): Set<string> {
  const set = new Set<string>();
  for (const kume of kumeler) {
    if (kume.status !== "completed" || !Array.isArray(kume.kartlar)) continue;
    for (const kart of kume.kartlar) {
      if (
        kart?.row_id &&
        Array.isArray(kart.image_urls) &&
        kart.image_urls.some((u) => typeof u === "string" && u.trim().length > 0)
      ) {
        set.add(kart.row_id);
      }
    }
  }
  return set;
}

function belgeOkumaOzeti(
  satirlar: readonly GoogleBelgeOkumaSatiri[],
  gorselHazirRowIdler?: ReadonlySet<string>,
): FaturaBeklemeSatirOzeti[] | undefined {
  const ozetler: FaturaBeklemeSatirOzeti[] = [];
  for (const s of satirlar.slice(0, 30)) {
    const ad = s.raw_product_name.trim();
    const model = (s.model ?? "").trim();
    if (!ad && !model) continue;
    const gorselHazir = Boolean(s.row_id && gorselHazirRowIdler?.has(s.row_id));
    ozetler.push({
      ad: ad || model,
      model,
      adet: s.quantity,
      birim: (s.unit ?? "").trim(),
      birimFiyat: s.unit_price,
      barkod: (s.barcode ?? "").trim(),
      ...(gorselHazir ? { gorselHazir: true } : {}),
    });
  }
  return ozetler.length ? ozetler : undefined;
}

function kumeKartlariniIzoleEt(
  kartlar: readonly GoogleFaturaUrunKarti[],
  beklenenRowIdler: readonly string[],
): GoogleFaturaUrunKarti[] {
  if (!beklenenRowIdler.length) return [...kartlar];
  if (beklenenRowIdler.length === 1 && kartlar.length === 1) {
    return [{ ...kartlar[0], row_id: beklenenRowIdler[0] }];
  }
  const izinli = new Set(beklenenRowIdler);
  return kartlar.filter((kart) => izinli.has(kart.row_id));
}

function kaliciKumeHatasiMi(hata: unknown, isBaslangicMs: number, simdiMs: number): boolean {
  if (isBaslangicMs > 0 && simdiMs - isBaslangicMs >= KUME_IS_MAKS_SURESI_MS) {
    return true;
  }
  const causeMetni = hata instanceof Error ? String(hata.cause ?? "") : "";
  return /\b(?:400|404)\b/.test(causeMetni);
}

async function belgeOkumaSonrasiniKontrolEt(
  admin: SupabaseClient,
  storeId: string,
  slug: string,
  islemKimligi: string,
): Promise<Record<string, unknown> | null> {
  if (typeof admin.from !== "function") return null;
  const { data: guncelIs } = await admin
    .from("invoice_jobs")
    .select("ingest_complete,discovery_state")
    .eq("id", islemKimligi)
    .eq("store_id", storeId)
    .maybeSingle();
  const guncelDiscovery =
    guncelIs?.discovery_state &&
    typeof guncelIs.discovery_state === "object" &&
    !Array.isArray(guncelIs.discovery_state)
      ? (guncelIs.discovery_state as Record<string, unknown>)
      : null;
  if (
    guncelIs?.ingest_complete === true ||
    guncelDiscovery?.googleInteractionStatus === "completed"
  ) {
    const kayit = await islemiYukle(admin, storeId, islemKimligi);
    if (kayit?.satirlar.length) {
      return faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
    }
  }
  if (guncelDiscovery?.googleAsama === "uretici_eslestirme") {
    const satirlar = Array.isArray(guncelDiscovery.belgeSatirlari)
      ? (guncelDiscovery.belgeSatirlari as GoogleBelgeOkumaSatiri[])
      : [];
    return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", belgeOkumaOzeti(satirlar), 0, satirlar.length);
  }
  if (guncelDiscovery?.googleInteractionStatus === "openrouter_tamamlama") {
    return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor");
  }
  return null;
}

async function googleBelgeOkumaAsamasiniIsle(args: {
  admin: SupabaseClient;
  storeId: string;
  slug: string;
  islemKimligi: string;
  parmakIzi: string;
  discoveryState: Record<string, unknown>;
  interactionId: string;
}): Promise<Record<string, unknown>> {
  const { admin, storeId, slug, islemKimligi, parmakIzi, discoveryState, interactionId } = args;
  let durum: Awaited<ReturnType<typeof googleFaturaBelgeOkumaDurumOku>>;
  try {
    durum = await googleFaturaBelgeOkumaDurumOku(interactionId);
  } catch (hata) {
    const guncelYanit = await belgeOkumaSonrasiniKontrolEt(admin, storeId, slug, islemKimligi);
    if (guncelYanit) return guncelYanit;
    throw hata;
  }
  if (durum.durum === "in_progress") {
    return bekleyenFaturaYaniti(islemKimligi, "okunuyor");
  }
  if (durum.durum === "failed") {
    const guncelYanit = await belgeOkumaSonrasiniKontrolEt(admin, storeId, slug, islemKimligi);
    if (guncelYanit) return guncelYanit;
    const hataKodu = /^[A-Z_]{1,96}$/.test(durum.hata) ? durum.hata : "OKUYUCU_ISLEMI_TAMAMLANMADI";
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, discoveryState, hataKodu);
    await googleFaturaInteractionSil(interactionId);
    throw new Error(hataKodu);
  }
  if (!durum.satirlar.length) {
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, discoveryState, "FOTOGRAFTA_YAZI_YOK");
    await googleFaturaInteractionSil(interactionId);
    throw new Error("FOTOGRAFTA_YAZI_YOK");
  }

  const okunanOzeti = belgeOkumaOzeti(durum.satirlar);
  const kumeler = googleUreticiKumelerineAyir(durum.satirlar, durum.tedarikciSiteIpucu, durum.tedarikciAdiIpucu);
  const baslatmalar = await Promise.allSettled(
    kumeler.map((kume) => googleUreticiKumesiInteractionBaslat(kume)),
  );
  const kumeIsleri: GoogleKumeIsi[] = kumeler.map((kume, i) => {
    const sonuc = baslatmalar[i];
    const beklenenRowIdler = kume.satirlar.map((s) => s.row_id);
    if (sonuc?.status === "fulfilled") {
      return {
        kumeId: kume.kumeId,
        interactionId: sonuc.value.interactionId,
        status: "in_progress",
        beklenenRowIdler,
        kartlar: [],
        kullanim: null,
      };
    }
    return {
      kumeId: kume.kumeId,
      interactionId: "",
      status: "failed",
      beklenenRowIdler,
      kartlar: [],
      kullanim: null,
    };
  });

  const basariliKumeler = kumeIsleri.filter((k) => k.status === "in_progress");
  if (!basariliKumeler.length) {
    const birlesikKartlar = googleBelgeVeKumeKartlariniBirlestir(durum.satirlar, []);
    return googleOpenRouterYedekSigortasinaDevret({
      admin,
      storeId,
      slug,
      islemKimligi,
      parmakIzi,
      discoveryState: {
        ...discoveryState,
        googleAsama: "tamamlandi",
        belgeMalBedeli: durum.malBedeli ?? null,
        belgeKdvTutari: durum.kdvTutari ?? null,
        belgeToplami: durum.belgeToplami ?? null,
      },
      interactionId,
      kartlar: birlesikKartlar,
      kullanim: durum.kullanim,
    });
  }

  const { data: casSatirlar, error: casHatasi } = await admin
    .from("invoice_jobs")
    .update({
      discovery_state: {
        ...discoveryState,
        googleAsama: "uretici_eslestirme",
        googleInteractionStatus: "in_progress",
        belgeSatirlari: durum.satirlar,
        belgeKullanim: durum.kullanim,
        tedarikciSiteIpucu: durum.tedarikciSiteIpucu,
        belgeMalBedeli: durum.malBedeli ?? null,
        belgeKdvTutari: durum.kdvTutari ?? null,
        belgeToplami: durum.belgeToplami ?? null,
        kumeIsleri,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", islemKimligi)
    .eq("store_id", storeId)
    .eq("discovery_state->>googleAsama", "belge_okuma")
    .select("id");

  if (casHatasi) {
    await Promise.allSettled(
      basariliKumeler.map((k) => googleFaturaInteractionSil(k.interactionId)),
    );
    throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
  }
  if (!Array.isArray(casSatirlar) || casSatirlar.length === 0) {
    await Promise.allSettled(
      basariliKumeler.map((k) => googleFaturaInteractionSil(k.interactionId)),
    );
    return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", okunanOzeti, 0, durum.satirlar.length);
  }

  await googleFaturaInteractionSil(interactionId);
  return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", okunanOzeti, 0, durum.satirlar.length);
}

async function googleUreticiEslestirmeAsamasiniIsle(args: {
  admin: SupabaseClient;
  storeId: string;
  slug: string;
  islemKimligi: string;
  parmakIzi: string;
  discoveryState: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  const { admin, storeId, slug, islemKimligi, parmakIzi, discoveryState } = args;
  const belgeSatirlari = Array.isArray(discoveryState.belgeSatirlari)
    ? (discoveryState.belgeSatirlari as GoogleBelgeOkumaSatiri[])
    : [];
  const belgeKullanim = (discoveryState.belgeKullanim ?? null) as GoogleFaturaKullanim | null;
  const kumeIsleri = Array.isArray(discoveryState.kumeIsleri)
    ? (discoveryState.kumeIsleri as GoogleKumeIsi[])
    : [];

  if (!belgeSatirlari.length || !kumeIsleri.length) {
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, discoveryState, "OKUYUCU_EKSIK_CEVAP");
    throw new Error("OKUYUCU_EKSIK_CEVAP");
  }

  const gorselSet = gorselHazirRowIdleriBul(kumeIsleri);
  const okunanOzeti = belgeOkumaOzeti(belgeSatirlari, gorselSet);
  const toplamSayi = belgeSatirlari.length;
  const hazirSayiHesapla = (kumeler: readonly GoogleKumeIsi[]) =>
    Math.min(
      toplamSayi,
      kumeler.reduce(
        (toplam, k) =>
          toplam +
          (k.status === "completed"
            ? Array.isArray(k.beklenenRowIdler) && k.beklenenRowIdler.length > 0
              ? k.beklenenRowIdler.length
              : (k.kartlar?.length ?? 0)
            : 0),
        0,
      ),
    );
  const hazirSayi = hazirSayiHesapla(kumeIsleri);
  const simdiMs = Date.now();
  const mevcutKiraBitis =
    typeof discoveryState.kumePollKiraBitis === "number" &&
    Number.isFinite(discoveryState.kumePollKiraBitis)
      ? discoveryState.kumePollKiraBitis
      : 0;
  if (mevcutKiraBitis > simdiMs) {
    return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", okunanOzeti, hazirSayi, toplamSayi);
  }

  const oncekiKiraToken =
    typeof discoveryState.kumePollKiraToken === "string" &&
    discoveryState.kumePollKiraToken.trim()
      ? discoveryState.kumePollKiraToken.trim()
      : null;
  const yeniKiraToken = randomUUID();
  const yeniKiraBitis = simdiMs + KUME_POLL_KIRA_SURESI_MS;

  let kiraSorgusu = admin
    .from("invoice_jobs")
    .update({
      discovery_state: {
        ...discoveryState,
        kumePollKiraToken: yeniKiraToken,
        kumePollKiraBitis: yeniKiraBitis,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", islemKimligi)
    .eq("store_id", storeId)
    .eq("discovery_state->>googleAsama", "uretici_eslestirme");
  kiraSorgusu = oncekiKiraToken
    ? kiraSorgusu.eq("discovery_state->>kumePollKiraToken", oncekiKiraToken)
    : kiraSorgusu.is("discovery_state->>kumePollKiraToken", null);

  const { data: kiraSatirlari, error: kiraHatasi } = await kiraSorgusu.select("id");
  if (kiraHatasi || !Array.isArray(kiraSatirlari) || kiraSatirlari.length === 0) {
    return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", okunanOzeti, hazirSayi, toplamSayi);
  }

  const baslangicMetni =
    typeof discoveryState.googleInteractionBaslangic === "string"
      ? Date.parse(discoveryState.googleInteractionBaslangic)
      : NaN;
  const isBaslangicMs = Number.isFinite(baslangicMetni) ? baslangicMetni : 0;

  let kiraTemizlendi = false;
  try {
    const silinecekInteractionIdler: string[] = [];
    const yeniTamamlananKartlar: GoogleFaturaUrunKarti[] = [];
    const guncelKumeIsleri = await Promise.all(
      kumeIsleri.map(async (kume): Promise<GoogleKumeIsi> => {
        if (kume.status !== "in_progress") return kume;
        const beklenenRowIdler = Array.isArray(kume.beklenenRowIdler)
          ? kume.beklenenRowIdler
          : [];
        try {
          const kumeDurum = await googleFaturaInteractionDurumOku(kume.interactionId);
          if (kumeDurum.durum === "in_progress") {
            return kume;
          }
          if (kume.interactionId) {
            silinecekInteractionIdler.push(kume.interactionId);
          }
          if (kumeDurum.durum === "completed") {
            const izoleKartlar = kumeKartlariniIzoleEt(kumeDurum.kartlar, beklenenRowIdler);
            yeniTamamlananKartlar.push(...izoleKartlar);
            return {
              ...kume,
              beklenenRowIdler,
              status: "completed",
              kartlar: izoleKartlar,
              kullanim: kumeDurum.kullanim,
            };
          }
          return {
            ...kume,
            beklenenRowIdler,
            status: "failed",
          };
        } catch (err) {
          if (kaliciKumeHatasiMi(err, isBaslangicMs, simdiMs)) {
            if (kume.interactionId) {
              silinecekInteractionIdler.push(kume.interactionId);
            }
            return {
              ...kume,
              beklenenRowIdler,
              status: "failed",
            };
          }
          return kume;
        }
      }),
    );

    const guncelGorselSet = gorselHazirRowIdleriBul(guncelKumeIsleri);
    const guncelOkunanOzeti = belgeOkumaOzeti(belgeSatirlari, guncelGorselSet);
    const guncelHazirSayi = hazirSayiHesapla(guncelKumeIsleri);

    const kirasizDiscovery = {
      ...discoveryState,
      kumePollKiraToken: null,
      kumePollKiraBitis: null,
    };

    const bekleyenVar = guncelKumeIsleri.some((k) => k.status === "in_progress");
    if (bekleyenVar) {
      const { error: araHatasi } = await admin
        .from("invoice_jobs")
        .update({
          discovery_state: {
            ...kirasizDiscovery,
            kumeIsleri: guncelKumeIsleri,
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", islemKimligi)
        .eq("store_id", storeId);
      if (araHatasi) throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
      kiraTemizlendi = true;
      await Promise.allSettled(
        silinecekInteractionIdler.map((id) => googleFaturaInteractionSil(id)),
      );
      if (yeniTamamlananKartlar.length > 0) {
        kumeGorselleriniArkaPlandaIsit(admin, slug, yeniTamamlananKartlar);
      }
      return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", guncelOkunanOzeti, guncelHazirSayi, toplamSayi);
    }

    const tamamlananKumeler = guncelKumeIsleri.filter((k) => k.status === "completed");
    const tumKumeKartlari = tamamlananKumeler.flatMap((k) => k.kartlar ?? []);
    const birlesikKartlar = googleBelgeVeKumeKartlariniBirlestir(belgeSatirlari, tumKumeKartlari);
    const toplamKullanim = googleKullanimlariniBirlestir([
      belgeKullanim,
      ...tamamlananKumeler.map((k) => k.kullanim),
    ]);

    const sonuc =
      !tamamlananKumeler.length && openRouterPrizAnahtari()
        ? await googleOpenRouterYedekSigortasinaDevret({
            admin,
            storeId,
            slug,
            islemKimligi,
            parmakIzi,
            discoveryState: {
              ...kirasizDiscovery,
              googleAsama: "tamamlandi",
              kumeIsleri: guncelKumeIsleri,
            },
            interactionId: "",
            ekSilinecekInteractionIdler: silinecekInteractionIdler,
            kartlar: birlesikKartlar,
            kullanim: toplamKullanim,
          })
        : await googleKartlariniDogrudanKaydet({
            admin,
            storeId,
            slug,
            islemKimligi,
            parmakIzi,
            discoveryState: {
              ...kirasizDiscovery,
              googleAsama: "tamamlandi",
              kumeIsleri: guncelKumeIsleri,
            },
            interactionId: "",
            ekSilinecekInteractionIdler: silinecekInteractionIdler,
            kartlar: birlesikKartlar,
            kullanim: toplamKullanim,
          });
    kiraTemizlendi = true;
    return sonuc;
  } finally {
    if (!kiraTemizlendi) {
      try {
        await admin
          .from("invoice_jobs")
          .update({
            discovery_state: {
              ...discoveryState,
              kumePollKiraToken: null,
              kumePollKiraBitis: null,
            },
            updated_at: new Date().toISOString(),
          })
          .eq("id", islemKimligi)
          .eq("store_id", storeId)
          .eq("discovery_state->>kumePollKiraToken", yeniKiraToken);
      } catch {
        void 0;
      }
    }
  }
}

async function googleArkaPlanFaturaSonucunuAl(
  admin: SupabaseClient,
  storeId: string,
  slug: string,
  islemKimligi: string,
  parmakIzi: string,
  ingestTamam: boolean,
  discoveryState: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (ingestTamam || discoveryState.googleInteractionStatus === "completed") {
    const kayit = await islemiYukle(admin, storeId, islemKimligi);
    if (!kayit?.satirlar.length) throw new Error("FATURA_KAYDI_EKSIK");
    return faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
  }
  const interactionId = String(discoveryState.googleInteractionId ?? "").trim();
  if (discoveryState.googleInteractionStatus === "failed") {
    const kayitliHata =
      typeof discoveryState.googleInteractionError === "string" &&
      /^[A-Z_]{1,96}$/.test(discoveryState.googleInteractionError)
        ? discoveryState.googleInteractionError
        : "OKUYUCU_ISLEMI_TAMAMLANMADI";
    throw new Error(kayitliHata);
  }

  if (discoveryState.googleAsama === "belge_okuma") {
    return googleBelgeOkumaAsamasiniIsle({
      admin,
      storeId,
      slug,
      islemKimligi,
      parmakIzi,
      discoveryState,
      interactionId,
    });
  }

  if (discoveryState.googleAsama === "uretici_eslestirme") {
    return googleUreticiEslestirmeAsamasiniIsle({
      admin,
      storeId,
      slug,
      islemKimligi,
      parmakIzi,
      discoveryState,
    });
  }

  const durum = await googleFaturaInteractionDurumOku(interactionId);
  if (durum.durum === "in_progress") {
    return bekleyenFaturaYaniti(islemKimligi, "okunuyor");
  }
  if (durum.durum === "failed") {
    const hataKodu = /^[A-Z_]{1,96}$/.test(durum.hata) ? durum.hata : "OKUYUCU_ISLEMI_TAMAMLANMADI";
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, discoveryState, hataKodu);
    await googleFaturaInteractionSil(interactionId);
    throw new Error(hataKodu);
  }
  if (!durum.kartlar.length) {
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, discoveryState, "FOTOGRAFTA_YAZI_YOK");
    await googleFaturaInteractionSil(interactionId);
    throw new Error("FOTOGRAFTA_YAZI_YOK");
  }

  return googleOpenRouterYedekSigortasinaDevret({
    admin,
    storeId,
    slug,
    islemKimligi,
    parmakIzi,
    discoveryState,
    interactionId,
    kartlar: durum.kartlar,
    kullanim: durum.kullanim,
  });
}

/** Sahiplik dosya API'sinde doğrulanır. Bu köprü araştırma veya ürün kararı vermez. */
export async function faturayiArkaPlanaGonder(
  admin: SupabaseClient,
  storeId: string,
  parmakIzi: string,
  goruntu: string | string[],
): Promise<string> {
  if (geminiPrizAktifMi()) {
    let acilanInteractionId: string | null = null;
    try {
      const { data: mevcutIs } = await admin
        .from("invoice_jobs")
        .select("id,status,ingest_complete,discovery_state")
        .eq("store_id", storeId)
        .eq("document_fingerprint", parmakIzi)
        .maybeSingle();
      const mevcutDiscovery =
        mevcutIs?.discovery_state &&
        typeof mevcutIs.discovery_state === "object" &&
        !Array.isArray(mevcutIs.discovery_state)
          ? (mevcutIs.discovery_state as Record<string, unknown>)
          : null;
      const mevcutGoogleDurumu =
        typeof mevcutDiscovery?.googleInteractionStatus === "string"
          ? mevcutDiscovery.googleInteractionStatus
          : null;
      if (
        typeof mevcutIs?.id === "string" &&
        mevcutIs.id &&
        (mevcutIs.ingest_complete === true ||
          mevcutGoogleDurumu === "in_progress" ||
          mevcutGoogleDurumu === "queued")
      ) {
        return mevcutIs.id;
      }
      if (
        typeof mevcutIs?.id === "string" &&
        mevcutIs.id &&
        mevcutGoogleDurumu === "openrouter_tamamlama"
      ) {
        const { data: mevcutKosu } = await admin
          .from("invoice_provider_runs")
          .select("state")
          .eq("job_id", mevcutIs.id)
          .eq("store_id", storeId)
          .maybeSingle();
        if (mevcutKosu?.state === "queued" || mevcutKosu?.state === "received") {
          return mevcutIs.id;
        }
      }

      const { interactionId, status: baslangicDurumu } = await googleFaturaBelgeOkumaBaslat(goruntu);
      acilanInteractionId = interactionId;
      const simdi = new Date().toISOString();
      const yeniDiscovery = {
        googleAsama: "belge_okuma",
        googleInteractionId: interactionId,
        googleInteractionStatus: baslangicDurumu === "queued" ? "queued" : "in_progress",
        googleInteractionBaslangic: simdi,
      };

      if (typeof mevcutIs?.id === "string" && mevcutIs.id) {
        const { data: guncelIs, error: guncellemeHatasi } = await admin
          .from("invoice_jobs")
          .update({
            status: "inceleme",
            document_type: "fatura",
            discovery_state: yeniDiscovery,
            updated_at: simdi,
          })
          .eq("id", mevcutIs.id)
          .eq("store_id", storeId)
          .eq("ingest_complete", false)
          .select("id")
          .maybeSingle();
        if (guncellemeHatasi || typeof guncelIs?.id !== "string" || !guncelIs.id) {
          throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
        }
        return guncelIs.id;
      }

      const { data: isKaydi, error: kayitHatasi } = await admin
        .from("invoice_jobs")
        .insert({
          store_id: storeId,
          document_fingerprint: parmakIzi,
          status: "inceleme",
          document_type: "fatura",
          discovery_state: yeniDiscovery,
          updated_at: simdi,
        })
        .select("id")
        .single();
      if (kayitHatasi || typeof isKaydi?.id !== "string" || !isKaydi.id) {
        throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
      }
      return isKaydi.id;
    } catch (hata) {
      if (acilanInteractionId) {
        await googleFaturaInteractionSil(acilanInteractionId);
      }
      if (hata instanceof Error && hata.message === "FOTOGRAFTA_YAZI_YOK") throw hata;
      const hataMesaji = (hata instanceof Error ? hata.message : String(hata ?? "BILINMEYEN_HATA"))
        .replace(/([?&]key=)[^&\s"']+/gi, "$1***")
        .replace(/(x-goog-api-key[:=]\s*|Bearer\s+)\S+/gi, "$1***")
        .replace(/AIza[0-9A-Za-z_-]{10,}/g, "***")
        .slice(0, 200);
      console.warn("[faturaArkaPlanIslemi] Google Gemini cagrisi basarisiz, OpenRouter yedek hattina devrediliyor:", hataMesaji);
    }
  }
  const anahtar = openRouterPrizAnahtari() || faturaPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");
  const body = { ...faturaIstekGovdesi(goruntu), model: OKUMA_PRESET };
  const { data, error } = await admin.rpc("enqueue_invoice_provider_job", {
    p_store_id: storeId,
    p_fingerprint: parmakIzi,
    p_body: body,
    p_api_key: anahtar,
  });
  if (error || data?.success !== true || typeof data.id !== "string") {
    throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
  }
  return data.id;
}

/** Provider'ın gerçek sonucu, aynı mağazaya ait private işten okunur. */
export async function arkaPlanFaturaSonucunuAl(
  admin: SupabaseClient,
  storeId: string,
  slug: string,
  islemKimligi: string,
): Promise<Record<string, unknown>> {
  let mevcutDiscoveryState: Record<string, unknown> | null = null;
  let mevcutParmakIzi = "";
  if (typeof admin.from === "function") {
    const { data: isKaydi } = await admin
      .from("invoice_jobs")
      .select("document_fingerprint,ingest_complete,discovery_state")
      .eq("id", islemKimligi)
      .eq("store_id", storeId)
      .maybeSingle();
    const discoveryState =
      isKaydi?.discovery_state &&
      typeof isKaydi.discovery_state === "object" &&
      !Array.isArray(isKaydi.discovery_state)
        ? (isKaydi.discovery_state as Record<string, unknown>)
        : null;
    mevcutDiscoveryState = discoveryState;
    mevcutParmakIzi =
      typeof isKaydi?.document_fingerprint === "string" ? isKaydi.document_fingerprint : "";
    if (
      discoveryState &&
      discoveryState.googleInteractionStatus !== "openrouter_tamamlama" &&
      ((typeof discoveryState.googleInteractionId === "string" &&
        discoveryState.googleInteractionId.trim()) ||
        discoveryState.googleAsama === "uretici_eslestirme")
    ) {
      const ingestTamam = isKaydi?.ingest_complete === true;
      return googleArkaPlanFaturaSonucunuAl(
        admin,
        storeId,
        slug,
        islemKimligi,
        mevcutParmakIzi,
        ingestTamam,
        discoveryState,
      );
    }
  }
  const { data: sonuc, error } = await admin.rpc("get_invoice_provider_response", {
    p_store_id: storeId,
    p_job_id: islemKimligi,
  });
  if (error) throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
  if (!sonuc) throw new Error("FATURA_ISLEMI_BULUNAMADI");
  if (sonuc.state === "queued") return bekleyenFaturaYaniti(islemKimligi, sonuc.stage === "cards" ? "kartlaniyor" : "okunuyor", sonuc.stage === "cards" ? beklemeSatirOzetiCikar(sonuc.readResult) : undefined);
  if (sonuc.state === "failed") {
    if (
      paketliReadResultGecerliMi(sonuc.readResult) &&
      sonuc.readResult.paketKaynagi === "google_tamamlama"
    ) {
      return googleTamamlamaFailSafeKaydet({
        admin,
        storeId,
        slug,
        islemKimligi,
        parmakIzi:
          (typeof sonuc.fingerprint === "string" && sonuc.fingerprint) || mevcutParmakIzi,
        discoveryState: mevcutDiscoveryState,
        paketDurumu: sonuc.readResult,
      });
    }
    const hamHata = typeof sonuc.error === "string" && /^[A-Z_]{1,96}$/.test(sonuc.error) ? sonuc.error : "";
    throw new Error(KALICI_ARKA_PLAN_HATA_KODLARI.has(hamHata) ? hamHata : "OKUYUCU_ISLEMI_TAMAMLANMADI");
  }
  if (sonuc.state === "processed") {
    const kayit = await islemiYukle(admin, storeId, islemKimligi);
    if (!kayit?.satirlar.length) throw new Error("FATURA_KAYDI_EKSIK");
    return faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
  }
  if (
    sonuc.state === "received" &&
    sonuc.stage === "reading" &&
    paketliReadResultGecerliMi(sonuc.readResult)
  ) {
    const paketDurumu = sonuc.readResult;
    const aktifPaket = paketDurumu.paketler[paketDurumu.paketIndeksi];
    const kurtarma = await admin.rpc("advance_invoice_provider_job", {
      p_store_id: storeId,
      p_job_id: islemKimligi,
      p_read_result: paketDurumu,
      p_body: kartPresetIstekGovdesiSatirlar(paketDurumu, aktifPaket, paketDurumu.presetAkis),
      p_api_key: openRouterPrizAnahtari() || faturaPrizAnahtari(),
    });
    if (kurtarma.error || kurtarma.data?.success !== true) {
      if (paketDurumu.paketKaynagi === "google_tamamlama") {
        return googleTamamlamaFailSafeKaydet({
          admin,
          storeId,
          slug,
          islemKimligi,
          parmakIzi:
            (typeof sonuc.fingerprint === "string" && sonuc.fingerprint) || mevcutParmakIzi,
          discoveryState: mevcutDiscoveryState,
          paketDurumu,
        });
      }
      throw new Error("KART_ISLEYICI_HAZIR_DEGIL");
    }
    return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", beklemeSatirOzetiCikar(paketDurumu));
  }
  if (sonuc.state !== "received" || typeof sonuc.body !== "string" || typeof sonuc.fingerprint !== "string") {
    if (
      paketliReadResultGecerliMi(sonuc.readResult) &&
      sonuc.readResult.paketKaynagi === "google_tamamlama"
    ) {
      return googleTamamlamaFailSafeKaydet({
        admin,
        storeId,
        slug,
        islemKimligi,
        parmakIzi:
          (typeof sonuc.fingerprint === "string" && sonuc.fingerprint) || mevcutParmakIzi,
        discoveryState: mevcutDiscoveryState,
        paketDurumu: sonuc.readResult,
      });
    }
    throw new Error("OKUYUCU_EKSIK_CEVAP");
  }
  let aktifGoogleTamamlama: PaketliOkumaDurumu | null =
    paketliReadResultGecerliMi(sonuc.readResult) &&
    sonuc.readResult.paketKaynagi === "google_tamamlama"
      ? sonuc.readResult
      : null;
  try {
    const httpStatus = Number(sonuc.httpStatus);
    if (!Number.isInteger(httpStatus) || httpStatus < 200 || httpStatus > 599) throw new Error("OKUYUCU_CEVAP_VERMEDI");
    const cevap = new Response(sonuc.body, {
      status: httpStatus,
      headers: { "content-type": typeof sonuc.contentType === "string" ? sonuc.contentType : "application/json" },
    });
    // Fatura okuyucusu ile ürün kartı preset'i farklı JSON sözleşmeleri üretir.
    // İlk sonucu yalnızca bir kez okur, ikinciyi row_id ile eşleştirir.
    let okuma: GoruSonucu;
    let kartCevabi: unknown;
    let asamaKullanimlari: unknown;
    let islemAkisi: PresetAkis = akis();
    let paketKaynagi: PaketKaynagi | null = null;
    if (sonuc.stage === "reading") {
      okuma = await faturaYanitiniOku(cevap);
      if (!okuma.satirlar.length) throw new Error("FOTOGRAFTA_YAZI_YOK");
      islemAkisi = akis();
      const paketler = kartPresetPaketSatirlari(okuma, islemAkisi, OPENROUTER_KART_PAKET_BOYUTU);
      const parcaliMi = paketler.length > 1;
      const sinirliPaketler = parcaliMi ? paketler.slice(0, MAX_OPENROUTER_KART_PAKET) : paketler;
      const readResultPayload: Record<string, unknown> = parcaliMi
        ? {
            ...okuma,
            presetAkis: islemAkisi,
            paketKaynagi: "openrouter_parcali",
            paketler: sinirliPaketler,
            paketIndeksi: 0,
            tamamlananSatirlar: {},
            kartKullanimlari: [],
          }
        : { ...okuma, presetAkis: islemAkisi };
      const istekGovdesi = parcaliMi
        ? kartPresetIstekGovdesiSatirlar(okuma, sinirliPaketler[0], islemAkisi)
        : kartPresetIstekGovdesi(okuma, islemAkisi);
      const ikinci = await admin.rpc("advance_invoice_provider_job", {
        p_store_id: storeId,
        p_job_id: islemKimligi,
        p_read_result: readResultPayload,
        p_body: istekGovdesi,
        p_api_key: openRouterPrizAnahtari() || faturaPrizAnahtari(),
      });
      if (ikinci.error || ikinci.data?.success !== true) throw new Error("KART_ISLEYICI_HAZIR_DEGIL");
      return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", beklemeSatirOzetiCikar(okuma));
    } else if (sonuc.stage === "cards") {
      const ilkOkuma = sonuc.readResult as (GoruSonucu & { presetAkis?: unknown }) | null;
      if (!ilkOkuma || !Array.isArray(ilkOkuma.satirlar) || !ilkOkuma.satirlar.length) {
        throw new Error("OKUYUCU_EKSIK_CEVAP");
      }
      if (paketliReadResultGecerliMi(ilkOkuma)) {
        const paketDurumu = ilkOkuma;
        paketKaynagi = paketDurumu.paketKaynagi;
        islemAkisi = paketDurumu.presetAkis;
        const aktifPaket = paketDurumu.paketler[paketDurumu.paketIndeksi];
        const kart = await kartPresetYanitiniOku(cevap, paketDurumu, islemAkisi, aktifPaket);
        const yeniTamamlananlar: Record<string, GoruSatiri> = {
          ...paketDurumu.tamamlananSatirlar,
        };
        for (const satirNo of aktifPaket) {
          const orSatir = kart.sonuc.satirlar[satirNo - 1];
          const tabanSatir = paketDurumu.satirlar[satirNo - 1];
          if (!orSatir || !tabanSatir) continue;
          yeniTamamlananlar[String(satirNo)] =
            paketDurumu.paketKaynagi === "google_tamamlama"
              ? googleTamamlamaSatiriniBirlestir(tabanSatir, orSatir)
              : orSatir;
        }
        const yeniKartKullanimlari = [
          ...(Array.isArray(paketDurumu.kartKullanimlari) ? paketDurumu.kartKullanimlari : []),
          kart.kullanim as Record<string, unknown>,
        ];
        if (paketDurumu.paketIndeksi + 1 < paketDurumu.paketler.length) {
          const sonrakiIndeks = paketDurumu.paketIndeksi + 1;
          const sonrakiReadResult: PaketliOkumaDurumu = {
            ...paketDurumu,
            paketIndeksi: sonrakiIndeks,
            tamamlananSatirlar: yeniTamamlananlar,
            kartKullanimlari: yeniKartKullanimlari,
          };
          if (paketDurumu.paketKaynagi === "google_tamamlama") {
            aktifGoogleTamamlama = sonrakiReadResult;
          }
          const simdi = new Date().toISOString();
          const { data: casSatirlar, error: casHatasi } = await admin
            .from("invoice_provider_runs")
            .update({
              stage: "reading",
              read_result: sonrakiReadResult,
              callback_sent_at: simdi,
            })
            .eq("job_id", islemKimligi)
            .eq("store_id", storeId)
            .eq("stage", "cards")
            .eq("state", "received")
            .eq("read_result->>paketIndeksi", String(paketDurumu.paketIndeksi))
            .select("job_id");
          if (casHatasi) throw new Error("KART_ISLEYICI_HAZIR_DEGIL");
          if (!Array.isArray(casSatirlar) || casSatirlar.length === 0) {
            return bekleyenFaturaYaniti(
              islemKimligi,
              "kartlaniyor",
              beklemeSatirOzetiCikar(paketDurumu),
            );
          }
          const sonrakiIlerleme = await admin.rpc("advance_invoice_provider_job", {
            p_store_id: storeId,
            p_job_id: islemKimligi,
            p_read_result: sonrakiReadResult,
            p_body: kartPresetIstekGovdesiSatirlar(
              sonrakiReadResult,
              sonrakiReadResult.paketler[sonrakiIndeks],
              islemAkisi,
            ),
            p_api_key: openRouterPrizAnahtari() || faturaPrizAnahtari(),
          });
          if (sonrakiIlerleme.error || sonrakiIlerleme.data?.success !== true) {
            throw new Error("KART_ISLEYICI_HAZIR_DEGIL");
          }
          return bekleyenFaturaYaniti(
            islemKimligi,
            "kartlaniyor",
            beklemeSatirOzetiCikar(sonrakiReadResult),
          );
        }
        const birlesikSatirlar = paketliSatirlariBirlestir(
          paketDurumu,
          yeniTamamlananlar,
          islemAkisi,
        );
        okuma = { ...paketDurumu, satirlar: birlesikSatirlar };
        kartCevabi = kart.kartCevabi;
        asamaKullanimlari =
          paketDurumu.paketKaynagi === "google_tamamlama"
            ? {
                okuma: paketDurumu.googleKullanim ?? null,
                kart: yeniKartKullanimlari,
              }
            : {
                okuma: {
                  gercekMaliyet: paketDurumu.gercekMaliyet,
                  girdiToken: paketDurumu.girdiToken,
                  ciktiToken: paketDurumu.ciktiToken,
                  akilToken: paketDurumu.akilToken,
                },
                kart: yeniKartKullanimlari,
              };
      } else {
        islemAkisi =
          ilkOkuma.presetAkis === "mevcut"
            ? "mevcut"
            : ilkOkuma.presetAkis === "yeni"
              ? "yeni"
              : akis();
        const kart = await kartPresetYanitiniOku(cevap, ilkOkuma, islemAkisi);
        okuma = kart.sonuc;
        kartCevabi = kart.kartCevabi;
        asamaKullanimlari = {
          okuma: { gercekMaliyet: ilkOkuma.gercekMaliyet, girdiToken: ilkOkuma.girdiToken,
            ciktiToken: ilkOkuma.ciktiToken, akilToken: ilkOkuma.akilToken },
          kart: kart.kullanim,
        };
      }
    } else {
      throw new Error("OKUYUCU_EKSIK_CEVAP");
    }
    const satirlar = okuma.satirlar.map((s) => faturaSatiriniAktar(s, ""));
    const aramaDurumu = {
      erisimHatasi: satirlar.some((s) => s.dogrulamaDurumu?.includes("Araştırılamadı")),
      sonrakiSatir: satirlar.length,
      presetCevabi: { belgeEkleri: {}, gruplar: okuma.gruplar,
        uyarilar: okuma.uyarilar, kartCevabi, asamaKullanimlari },
    };
    const id = await islemKaydet({
      slug, parmakIzi: sonuc.fingerprint, providerJobId: islemKimligi,
      belgeAdedi: okuma.belgeAdedi, belgeToplami: okuma.belgeToplami,
      tedarikci: "", tedarikciVergiNo: "",
      tedarikciAdres: "", tedarikciSite: okuma.tedarikciSite,
      tedarikciIz: null, satirlar,
      belgeTuru: okuma.belgeTuru, belgeNo: "", belgeTarihi: "",
      malBedeli: okuma.malBedeli, kdvTutari: okuma.kdvTutari,
      indirimTutari: null, odenecekToplam: okuma.odenecekToplam,
      belgeUyarisi: (okuma.uyarilar ?? []).join(" · "),
      aramaDurumu,
    });
    if (id !== islemKimligi) throw new Error("FATURA_KAYDI_EKSIK");
    if (paketKaynagi === "google_tamamlama" && typeof admin.from === "function") {
      await admin
        .from("invoice_jobs")
        .update({
          discovery_state: {
            ...(mevcutDiscoveryState ?? {}),
            ...aramaDurumu,
            googleInteractionStatus: "completed",
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", islemKimligi)
        .eq("store_id", storeId);
    }
    const kayit = await islemiYukle(admin, storeId, islemKimligi);
    if (!kayit?.satirlar.length) throw new Error("FATURA_KAYDI_EKSIK");
    return faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
  } catch (err) {
    const kod = err instanceof Error && /^[A-Z_]{1,96}$/.test(err.message) ? err.message : "OKUYUCU_CEVAP_VERMEDI";
    if (aktifGoogleTamamlama && kod !== "FATURA_KAYDI_EKSIK") {
      return googleTamamlamaFailSafeKaydet({
        admin,
        storeId,
        slug,
        islemKimligi,
        parmakIzi:
          (typeof sonuc.fingerprint === "string" && sonuc.fingerprint) || mevcutParmakIzi,
        discoveryState: mevcutDiscoveryState,
        paketDurumu: aktifGoogleTamamlama,
      });
    }
    await faturaOzetiniKaydet(admin, storeId, islemKimligi, faturaOzetSatiri({
      islemKimligi, satirSayisi: 0, kartSayisi: 0, gorselliSayisi: 0,
      sureSaniye: gecenSaniye(await faturaBaslangicZamani(admin, storeId, islemKimligi)), hataKodu: kod,
    }));
    // Geçici DB yazma/okuma hatasında alınmış cevabı harcamadan sonraki GET ile yeniden kaydet.
    if (!["FATURA_KAYDI_EKSIK", "KART_ISLEYICI_HAZIR_DEGIL"].includes(kod)) {
      await admin.rpc("fail_invoice_provider_job", { p_store_id: storeId, p_job_id: islemKimligi, p_error: kod });
    }
    throw new Error(kod);
  }
}

export function arkaPlanFaturaHatasi(kod: string): string {
  if (kod === "OKUYUCU_ISLEYICI_HAZIR_DEGIL") return "Otomatik fatura işleyicisi şu anda hazır değil. Ürün oluşturulmadı.";
  if (kod === "OKUYUCU_MODEL_BULUNAMADI") return "Fatura okuyucu modeline şu anda erişilemiyor. Ürün kartları tamamlanmadı.";
  if (kod === "OKUYUCU_UCRETSIZ_KOTA_DOLDU") return "Fatura okuyucu günlük model sınırına ulaştı. Ürün kartları tamamlanmadı.";
  if (kod === "OKUYUCU_BAKIYE_BITTI") return "Fatura okuyucu fatura işlemini tamamlayamadı. Hesabın kullanım durumunu kontrol edin.";
  if (kod === "FOTOGRAFTA_YAZI_YOK") return "Fotoğraftan ürün satırı alınamadı. Ürün oluşturulmadı.";
  if (kod === "FATURA_KAYDI_EKSIK") return "Gerçek sonuç alındı ancak kaydı henüz tamamlanmadı. Aynı işlemden devam edebilirsin.";
  if (kod === "KART_ISLEYICI_HAZIR_DEGIL") return "Fatura okundu ancak ürün kartı aşaması başlatılamadı. Aynı işlemden devam et.";
  if (kod === "KART_SATIRLARI_ESLESMEDI") return "Kart yanıtındaki ürün kimlikleri faturayla eşleşmedi; yanlış karta bilgi yazılmadı.";
  if (kod === "KART_YANITI_COZULEMEDI") return "Ürün kartları hazırlanırken geçici bir aksaklık oldu; faturanı tekrar yükleyebilirsin.";
  if (kod === "KART_KAPSAMI_EKSIK") return "Faturanın bazı satırları için ürün kartı oluşmadı; hiçbir şey kaydedilmedi. Faturayı aynı fotoğrafla yeniden yükle, kayıtlı cevap yeniden okunur.";
  if (kod === "OKUMA_COZULEMEDI" || kod === "OKUMA_YANITI_BOS" || kod === "OKUYUCU_EKSIK_CEVAP" || kod === "OKUYUCU_TAMAMLANMADI") {
    return "Fatura belgesi net okunamadı veya işlem tamamlanmadı. Fotoğrafı daha net çekip tekrar yükleyebilirsin.";
  }
  return "Fatura işleyicisi ürün hazırlamayı tamamlayamadı. Eksik cevap ürün kartı olarak kaydedilmedi.";
}

const KALICI_ARKA_PLAN_HATA_KODLARI = new Set([
  "FOTOGRAFTA_YAZI_YOK",
  "KART_KAPSAMI_EKSIK",
  "KART_YANITI_COZULEMEDI",
  "KART_SATIRLARI_ESLESMEDI",
  "OKUMA_COZULEMEDI",
  "OKUMA_YANITI_BOS",
  "OKUYUCU_EKSIK_CEVAP",
  "OKUYUCU_TAMAMLANMADI",
  "OKUYUCU_ISLEMI_TAMAMLANMADI",
  "OKUYUCU_MODEL_BULUNAMADI",
  "OKUYUCU_UCRETSIZ_KOTA_DOLDU",
  "OKUYUCU_BAKIYE_BITTI",
  "FATURA_ISLEMI_BULUNAMADI",
]);

const TEKRAR_DENENEBILIR = new Set(["KART_YANITI_COZULEMEDI", "KART_SATIRLARI_ESLESMEDI", "KART_KAPSAMI_EKSIK"]);

export async function basarisizKartIsiniTekrarDene(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
): Promise<boolean> {
  const { data } = await admin
    .from("invoice_provider_runs")
    .select("state,stage,error_code,response_body")
    .eq("store_id", storeId)
    .eq("job_id", islemKimligi)
    .maybeSingle();
  if (!data || data.state !== "failed" || data.stage !== "cards") return false;
  if (!TEKRAR_DENENEBILIR.has(String(data.error_code ?? ""))) return false;
  if (typeof data.response_body !== "string" || !data.response_body.trim()) return false;
  const { error } = await admin
    .from("invoice_provider_runs")
    .update({ state: "received", error_code: null, finished_at: null })
    .eq("store_id", storeId)
    .eq("job_id", islemKimligi)
    .eq("state", "failed");
  return !error;
}

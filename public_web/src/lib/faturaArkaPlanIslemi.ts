import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EslesmisFaturaSatiri } from "@/lib/faturaEslestir";
import {
  geminiPrizAnahtari,
  googleFaturaCanliAkisBaslat,
  googleFaturaCanliDevamAkisBaslat,
  googleFaturaDevamSatirAnahtari,
  googleFaturaEksikDevamHedefleriSec,
  googleFaturaHizliSatirOnizle,
  googleFaturaInteractionDurumOku,
  googleFaturaInteractionSil,
  googleFaturaKartlariBirlestir,
  googleFaturaKullanimBirlestir,
  type FaturaHizliOnizlemeSatiri,
  type GoogleCanliInteractionBaslangici,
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

export function googleKartlariBelgeAdedi(
  kartlar: ReadonlyArray<{ quantity: number | null }>,
): number | null {
  if (!kartlar.length) return null;
  if (!kartlar.every((kart) => typeof kart.quantity === "number" && Number.isFinite(kart.quantity))) {
    return null;
  }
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

const MAKS_BEKLEME_SATIR_OZETI = 200;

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

function hizliOnizlemeyiBeklemeSatirlarinaCevir(
  onizleme: readonly FaturaHizliOnizlemeSatiri[],
): FaturaBeklemeSatirOzeti[] {
  const sonuc: FaturaBeklemeSatirOzeti[] = [];
  for (const satir of onizleme.slice(0, MAKS_BEKLEME_SATIR_OZETI)) {
    if (!satir || typeof satir !== "object") continue;
    const ad = typeof satir.title === "string" ? satir.title.trim() : "";
    const model = typeof satir.model === "string" ? satir.model.trim() : "";
    if (!ad && !model) continue;
    const marka = typeof satir.brand === "string" ? satir.brand.trim() : "";
    const varyant = [satir.size, satir.variant]
      .map((deger) => (typeof deger === "string" ? deger.trim() : ""))
      .filter(Boolean)
      .join(" · ");
    sonuc.push({
      ad: ad || model || "Ürün",
      model,
      ...(marka ? { marka } : {}),
      ...(varyant ? { varyant } : {}),
      adet:
        typeof satir.quantity === "number" && Number.isFinite(satir.quantity)
          ? satir.quantity
          : null,
      birim: typeof satir.unit === "string" ? satir.unit.trim() : "",
      birimFiyat:
        typeof satir.unit_price === "number" && Number.isFinite(satir.unit_price)
          ? satir.unit_price
          : null,
      barkod: "",
    });
  }
  return sonuc;
}

function kayitliCanliIzlemeCoz(deger: unknown): GoogleFaturaCanliIzleme | null {
  if (!deger || typeof deger !== "object" || Array.isArray(deger)) return null;
  const kayit = deger as Record<string, unknown>;
  const sayac = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.trunc(v) : 0;
  const dusunmeAdimiSayisi = sayac(kayit.dusunmeAdimiSayisi);
  const aramaSorguSayisi = sayac(kayit.aramaSorguSayisi);
  const incelenenSayfaSayisi = sayac(kayit.incelenenSayfaSayisi);
  if (dusunmeAdimiSayisi === 0 && aramaSorguSayisi === 0 && incelenenSayfaSayisi === 0) {
    return null;
  }
  return { dusunmeAdimiSayisi, aramaSorguSayisi, incelenenSayfaSayisi };
}

function canliSatirlariOnizlemeyleBirlestir(
  canliOzetler: FaturaBeklemeSatirOzeti[] | undefined,
  onizlemeOzetler: FaturaBeklemeSatirOzeti[],
): FaturaBeklemeSatirOzeti[] | undefined {
  if (!canliOzetler || canliOzetler.length === 0) {
    return onizlemeOzetler.length > 0 ? onizlemeOzetler : undefined;
  }
  if (onizlemeOzetler.length <= canliOzetler.length) {
    return canliOzetler;
  }
  return onizlemeOzetler.map((onizlemeSatir, idx) => canliOzetler[idx] ?? onizlemeSatir);
}

export const MAKS_FATURA_DEVAM_TUR_SAYISI = 4;
const CANLI_DISCOVERY_YAZMA_ARALIGI_MS = 750;
const CANLI_ZINCIR_KIRA_MS = 90_000;

function denenenDevamAnahtarlariniCoz(deger: unknown): string[] {
  if (!Array.isArray(deger)) return [];
  const tekil = new Set<string>();
  for (const oge of deger) {
    if (typeof oge === "string" && oge.trim()) {
      tekil.add(oge.trim());
    }
  }
  return [...tekil];
}

function canliIzlemeleriTopla(
  taban: GoogleFaturaCanliIzleme | null,
  aktif: GoogleFaturaCanliIzleme,
): GoogleFaturaCanliIzleme {
  return {
    dusunmeAdimiSayisi: (taban?.dusunmeAdimiSayisi ?? 0) + aktif.dusunmeAdimiSayisi,
    aramaSorguSayisi: (taban?.aramaSorguSayisi ?? 0) + aktif.aramaSorguSayisi,
    incelenenSayfaSayisi: (taban?.incelenenSayfaSayisi ?? 0) + aktif.incelenenSayfaSayisi,
  };
}

function canliIzlemeEnBuyuk(
  sol: GoogleFaturaCanliIzleme | null,
  sag: GoogleFaturaCanliIzleme | null,
): GoogleFaturaCanliIzleme {
  return {
    dusunmeAdimiSayisi: Math.max(sol?.dusunmeAdimiSayisi ?? 0, sag?.dusunmeAdimiSayisi ?? 0),
    aramaSorguSayisi: Math.max(sol?.aramaSorguSayisi ?? 0, sag?.aramaSorguSayisi ?? 0),
    incelenenSayfaSayisi: Math.max(sol?.incelenenSayfaSayisi ?? 0, sag?.incelenenSayfaSayisi ?? 0),
  };
}

function canliZincirKirasiAktifMi(deger: unknown): boolean {
  if (typeof deger !== "string" || !deger.trim()) return false;
  const bitisMs = Date.parse(deger);
  return Number.isFinite(bitisMs) && bitisMs > Date.now();
}

function faturaCanliArkaPlanIzleyiciPlanla(args: {
  admin: SupabaseClient;
  storeId: string;
  islemKimligi: string;
  interactionId: string;
  goruntu?: string | string[];
  canliBaslangic: GoogleCanliInteractionBaslangici;
  baslangicTabanIzleme?: GoogleFaturaCanliIzleme | null;
}): void {
  const { admin, storeId, islemKimligi, goruntu } = args;

  let aktifInteractionId = args.interactionId;
  let aktifCanli: GoogleCanliInteractionBaslangici | null = args.canliBaslangic;
  let tabanIzleme: GoogleFaturaCanliIzleme | null = args.baslangicTabanIzleme ?? null;
  let guncelIzleme: GoogleFaturaCanliIzleme = { ...args.canliBaslangic.anlikDurum.izleme };
  let guncelAraKartlar: GoogleFaturaUrunKarti[] = [...args.canliBaslangic.anlikDurum.araKartlar];
  let guncelOnizlemeSatirlar: FaturaHizliOnizlemeSatiri[] = [];
  let guncelSonEventId: string | null = args.canliBaslangic.anlikDurum.sonEventId;
  let zincirKiraAktif = true;
  let durduruldu = false;
  let sonYazimZamani = 0;
  let bekleyenZamanlayici: ReturnType<typeof setTimeout> | null = null;
  let yazmaZinciri: Promise<void> = Promise.resolve();

  const veritabaninaYaz = () => {
    if (durduruldu) return yazmaZinciri;
    const hedefInteractionId = aktifInteractionId;
    const hedefTabanIzleme = tabanIzleme;
    const hedefIzleme = { ...guncelIzleme };
    const hedefAraKartlar = [...guncelAraKartlar];
    const hedefOnizleme = [...guncelOnizlemeSatirlar];
    const hedefSonEventId = guncelSonEventId;
    const hedefKiraAktif = zincirKiraAktif;

    yazmaZinciri = yazmaZinciri
      .then(async () => {
        if (durduruldu) return;
        const toplamAktifIzleme = canliIzlemeleriTopla(hedefTabanIzleme, hedefIzleme);
        const izlemeVar =
          toplamAktifIzleme.dusunmeAdimiSayisi > 0 ||
          toplamAktifIzleme.aramaSorguSayisi > 0 ||
          toplamAktifIzleme.incelenenSayfaSayisi > 0;
        if (
          !izlemeVar &&
          hedefAraKartlar.length === 0 &&
          hedefOnizleme.length === 0 &&
          !hedefSonEventId &&
          hedefKiraAktif
        ) {
          return;
        }
        const mevcutSorgu = await admin
          .from("invoice_jobs")
          .select("ingest_complete,discovery_state")
          .eq("id", islemKimligi)
          .eq("store_id", storeId)
          .maybeSingle();
        if (mevcutSorgu.error || !mevcutSorgu.data || mevcutSorgu.data.ingest_complete === true) {
          durduruldu = true;
          return;
        }
        const mevcutDiscovery =
          mevcutSorgu.data.discovery_state &&
          typeof mevcutSorgu.data.discovery_state === "object" &&
          !Array.isArray(mevcutSorgu.data.discovery_state)
            ? (mevcutSorgu.data.discovery_state as Record<string, unknown>)
            : {};
        const aktifDurum =
          typeof mevcutDiscovery.googleInteractionStatus === "string"
            ? mevcutDiscovery.googleInteractionStatus
            : "";
        if (
          mevcutDiscovery.googleInteractionId !== hedefInteractionId ||
          (aktifDurum !== "in_progress" && aktifDurum !== "queued")
        ) {
          durduruldu = true;
          return;
        }
        const oncekiIzleme = kayitliCanliIzlemeCoz(mevcutDiscovery.googleCanliIzleme);
        const birlesikIzleme = canliIzlemeEnBuyuk(toplamAktifIzleme, oncekiIzleme);
        const birlesikIzlemeVar =
          birlesikIzleme.dusunmeAdimiSayisi > 0 ||
          birlesikIzleme.aramaSorguSayisi > 0 ||
          birlesikIzleme.incelenenSayfaSayisi > 0;
        const yeniDiscovery: Record<string, unknown> = {
          ...mevcutDiscovery,
          ...(birlesikIzlemeVar ? { googleCanliIzleme: birlesikIzleme } : {}),
          ...(hedefAraKartlar.length > 0 ? { googleCanliAraKartlar: hedefAraKartlar } : {}),
          ...(hedefOnizleme.length > 0 ? { googleOnizlemeSatirlar: hedefOnizleme } : {}),
          ...(hedefSonEventId ? { googleSonEventId: hedefSonEventId } : {}),
        };
        if (hedefKiraAktif) {
          yeniDiscovery.googleCanliZincirBitis = new Date(
            Date.now() + CANLI_ZINCIR_KIRA_MS,
          ).toISOString();
        } else {
          delete yeniDiscovery.googleCanliZincirBitis;
        }
        sonYazimZamani = Date.now();
        await admin
          .from("invoice_jobs")
          .update({
            discovery_state: yeniDiscovery,
            updated_at: new Date().toISOString(),
          })
          .eq("id", islemKimligi)
          .eq("store_id", storeId)
          .eq("ingest_complete", false)
          .eq("discovery_state->>googleInteractionId", hedefInteractionId)
          .eq("discovery_state->>googleInteractionStatus", aktifDurum);
      })
      .catch(() => {
        return;
      });
    return yazmaZinciri;
  };

  const planliYaz = (hemen = false): Promise<void> => {
    if (durduruldu) return yazmaZinciri;
    if (hemen || sonYazimZamani === 0 || Date.now() - sonYazimZamani >= CANLI_DISCOVERY_YAZMA_ARALIGI_MS) {
      if (bekleyenZamanlayici) {
        clearTimeout(bekleyenZamanlayici);
        bekleyenZamanlayici = null;
      }
      return veritabaninaYaz();
    }
    if (!bekleyenZamanlayici) {
      const kalan = Math.max(50, CANLI_DISCOVERY_YAZMA_ARALIGI_MS - (Date.now() - sonYazimZamani));
      bekleyenZamanlayici = setTimeout(() => {
        bekleyenZamanlayici = null;
        void veritabaninaYaz();
      }, kalan);
    }
    return yazmaZinciri;
  };

  try {
    after(async () => {
      const onizlemeGorevi =
        goruntu !== undefined
          ? (async () => {
              const onizleme = await googleFaturaHizliSatirOnizle(goruntu);
              if (onizleme.length > 0 && !durduruldu) {
                guncelOnizlemeSatirlar = onizleme;
                await planliYaz(true);
              }
            })()
          : Promise.resolve();

      try {
        while (aktifCanli && !durduruldu) {
          const suankiCanli = aktifCanli;
          try {
            await suankiCanli.izle(async (anlik) => {
              if (durduruldu) return;
              guncelIzleme = anlik.izleme;
              if (anlik.araKartlar.length >= guncelAraKartlar.length) {
                guncelAraKartlar = anlik.araKartlar;
              }
              if (anlik.sonEventId) {
                guncelSonEventId = anlik.sonEventId;
              }
              await planliYaz(anlik.tamamlandi);
            });
          } finally {
            await suankiCanli.kapat();
            if (aktifCanli === suankiCanli) {
              aktifCanli = null;
            }
          }

          if (bekleyenZamanlayici) {
            clearTimeout(bekleyenZamanlayici);
            bekleyenZamanlayici = null;
          }
          await veritabaninaYaz();
          if (durduruldu) break;

          const mevcutSorgu = await admin
            .from("invoice_jobs")
            .select("ingest_complete,discovery_state")
            .eq("id", islemKimligi)
            .eq("store_id", storeId)
            .maybeSingle();
          if (mevcutSorgu.error || !mevcutSorgu.data || mevcutSorgu.data.ingest_complete === true) {
            break;
          }
          const mevcutDiscovery =
            mevcutSorgu.data.discovery_state &&
            typeof mevcutSorgu.data.discovery_state === "object" &&
            !Array.isArray(mevcutSorgu.data.discovery_state)
              ? (mevcutSorgu.data.discovery_state as Record<string, unknown>)
              : {};
          if (mevcutDiscovery.googleInteractionId !== aktifInteractionId) {
            break;
          }

          let durum: Awaited<ReturnType<typeof googleFaturaInteractionDurumOku>>;
          try {
            durum = await googleFaturaInteractionDurumOku(aktifInteractionId);
          } catch {
            break;
          }
          if (durum.durum !== "completed" || !durum.kartlar.length) {
            break;
          }

          const oncekiKartlar = Array.isArray(mevcutDiscovery.googleBirikmisKartlar)
            ? (mevcutDiscovery.googleBirikmisKartlar as GoogleFaturaUrunKarti[])
            : [];
          const oncekiKullanim =
            mevcutDiscovery.googleBirikmisKullanim &&
            typeof mevcutDiscovery.googleBirikmisKullanim === "object" &&
            !Array.isArray(mevcutDiscovery.googleBirikmisKullanim)
              ? (mevcutDiscovery.googleBirikmisKullanim as GoogleFaturaKullanim)
              : null;
          const oncekiIdler = Array.isArray(mevcutDiscovery.googleOncekiInteractionIdler)
            ? mevcutDiscovery.googleOncekiInteractionIdler.filter(
                (deger): deger is string => typeof deger === "string" && Boolean(deger.trim()),
              )
            : [];
          const devamTurSayisi =
            typeof mevcutDiscovery.googleDevamTurSayisi === "number" &&
            Number.isFinite(mevcutDiscovery.googleDevamTurSayisi)
              ? Math.max(0, Math.trunc(mevcutDiscovery.googleDevamTurSayisi))
              : 0;
          const denenenAnahtarlar = denenenDevamAnahtarlariniCoz(
            mevcutDiscovery.googleDenenenDevamAnahtarlari,
          );
          const denenenSet = new Set(denenenAnahtarlar);

          const birlesikKartlar =
            oncekiKartlar.length > 0
              ? googleFaturaKartlariBirlestir(oncekiKartlar, durum.kartlar)
              : durum.kartlar;
          const birlesikKullanim = oncekiKullanim
            ? googleFaturaKullanimBirlestir(oncekiKullanim, durum.kullanim)
            : durum.kullanim;
          const guncelBelgeTutarlari = {
            belgeMalBedeli: durum.malBedeli ?? mevcutDiscovery.belgeMalBedeli ?? null,
            belgeKdvTutari: durum.kdvTutari ?? mevcutDiscovery.belgeKdvTutari ?? null,
            belgeToplami: durum.belgeToplami ?? mevcutDiscovery.belgeToplami ?? null,
          };

          const urlTavaninaDayandi =
            devamTurSayisi > 0 ||
            durum.urlContextSayfaSayisi >= 16 ||
            birlesikKartlar.length > 20;
          const eksikHedefler =
            devamTurSayisi < MAKS_FATURA_DEVAM_TUR_SAYISI && urlTavaninaDayandi
              ? googleFaturaEksikDevamHedefleriSec(birlesikKartlar, 18, denenenSet)
              : [];

          if (eksikHedefler.length === 0) {
            break;
          }

          let yeniDevam: GoogleCanliInteractionBaslangici | null = null;
          try {
            yeniDevam = await googleFaturaCanliDevamAkisBaslat(aktifInteractionId, eksikHedefler);
            const buTurIzleme: GoogleFaturaCanliIzleme = {
              dusunmeAdimiSayisi: Math.max(
                guncelIzleme.dusunmeAdimiSayisi,
                durum.kullanim.akilToken > 0 ? 1 : 0,
              ),
              aramaSorguSayisi: Math.max(
                guncelIzleme.aramaSorguSayisi,
                durum.kullanim.aramaSorguSayisi + (durum.kullanim.fileSearchSayisi ?? 0),
              ),
              incelenenSayfaSayisi: Math.max(
                guncelIzleme.incelenenSayfaSayisi,
                durum.urlContextSayfaSayisi,
                durum.kullanim.urlContextSayisi ?? 0,
              ),
            };
            const yeniTabanIzleme = canliIzlemeleriTopla(tabanIzleme, buTurIzleme);
            const yeniCanliIzleme = canliIzlemeEnBuyuk(
              canliIzlemeleriTopla(yeniTabanIzleme, yeniDevam.anlikDurum.izleme),
              kayitliCanliIzlemeCoz(mevcutDiscovery.googleCanliIzleme),
            );
            const yeniDenenenler = [
              ...new Set([
                ...denenenAnahtarlar,
                ...eksikHedefler.map((satir) => googleFaturaDevamSatirAnahtari(satir)),
              ]),
            ];
            const yeniIdler = [...new Set([...oncekiIdler, aktifInteractionId])];
            const korunacakOnizleme =
              guncelOnizlemeSatirlar.length > 0
                ? guncelOnizlemeSatirlar
                : Array.isArray(mevcutDiscovery.googleOnizlemeSatirlar)
                  ? (mevcutDiscovery.googleOnizlemeSatirlar as FaturaHizliOnizlemeSatiri[])
                  : [];

            const yeniDiscovery: Record<string, unknown> = {
              ...mevcutDiscovery,
              ...guncelBelgeTutarlari,
              googleInteractionId: yeniDevam.interactionId,
              googleInteractionStatus: yeniDevam.status === "queued" ? "queued" : "in_progress",
              googleBirikmisKartlar: birlesikKartlar,
              googleBirikmisKullanim: birlesikKullanim,
              googleOncekiInteractionIdler: yeniIdler,
              googleDevamTurSayisi: devamTurSayisi + 1,
              googleDenenenDevamAnahtarlari: yeniDenenenler,
              googleTabanCanliIzleme: yeniTabanIzleme,
              googleCanliIzleme: yeniCanliIzleme,
              googleCanliZincirBitis: new Date(Date.now() + CANLI_ZINCIR_KIRA_MS).toISOString(),
              ...(korunacakOnizleme.length > 0
                ? { googleOnizlemeSatirlar: korunacakOnizleme }
                : {}),
              ...(yeniDevam.anlikDurum.araKartlar.length > 0
                ? { googleCanliAraKartlar: yeniDevam.anlikDurum.araKartlar }
                : {}),
              ...(yeniDevam.anlikDurum.sonEventId
                ? { googleSonEventId: yeniDevam.anlikDurum.sonEventId }
                : {}),
            };
            if (yeniDevam.anlikDurum.araKartlar.length === 0) {
              delete yeniDiscovery.googleCanliAraKartlar;
            }
            if (!yeniDevam.anlikDurum.sonEventId) {
              delete yeniDiscovery.googleSonEventId;
            }

            const { error: devamHatasi } = await admin
              .from("invoice_jobs")
              .update({
                discovery_state: yeniDiscovery,
                updated_at: new Date().toISOString(),
              })
              .eq("id", islemKimligi)
              .eq("store_id", storeId)
              .eq("ingest_complete", false)
              .eq("discovery_state->>googleInteractionId", aktifInteractionId);

            if (devamHatasi) {
              await yeniDevam.kapat();
              await googleFaturaInteractionSil(yeniDevam.interactionId);
              break;
            }

            const dogrulama = await admin
              .from("invoice_jobs")
              .select("ingest_complete,discovery_state")
              .eq("id", islemKimligi)
              .eq("store_id", storeId)
              .maybeSingle();
            const dogrulananDiscovery =
              dogrulama.data?.discovery_state &&
              typeof dogrulama.data.discovery_state === "object" &&
              !Array.isArray(dogrulama.data.discovery_state)
                ? (dogrulama.data.discovery_state as Record<string, unknown>)
                : {};
            if (
              dogrulama.error ||
              dogrulama.data?.ingest_complete === true ||
              dogrulananDiscovery.googleInteractionId !== yeniDevam.interactionId
            ) {
              await yeniDevam.kapat();
              await googleFaturaInteractionSil(yeniDevam.interactionId);
              break;
            }

            aktifInteractionId = yeniDevam.interactionId;
            tabanIzleme = yeniTabanIzleme;
            guncelIzleme = { ...yeniDevam.anlikDurum.izleme };
            guncelAraKartlar = [...yeniDevam.anlikDurum.araKartlar];
            guncelSonEventId = yeniDevam.anlikDurum.sonEventId;
            aktifCanli = yeniDevam;
            yeniDevam = null;
          } catch {
            if (yeniDevam) {
              await yeniDevam.kapat();
              await googleFaturaInteractionSil(yeniDevam.interactionId);
            }
            break;
          }
        }

        await Promise.allSettled([onizlemeGorevi]);
        zincirKiraAktif = false;
        if (bekleyenZamanlayici) {
          clearTimeout(bekleyenZamanlayici);
          bekleyenZamanlayici = null;
        }
        await veritabaninaYaz();
      } finally {
        if (aktifCanli) {
          await aktifCanli.kapat();
          aktifCanli = null;
        }
      }
    });
  } catch {
    if (aktifCanli) {
      void aktifCanli.kapat();
      aktifCanli = null;
    }
  }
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
    (canliIzleme.dusunmeAdimiSayisi > 0 ||
      canliIzleme.aramaSorguSayisi > 0 ||
      canliIzleme.incelenenSayfaSayisi > 0);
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

export function googleKartlariniSatirlaraCevir(
  kartlar: readonly GoogleFaturaUrunKarti[],
): EslesmisFaturaSatiri[] {
  const satirlar: EslesmisFaturaSatiri[] = kartlar.map((kart, sira) => {
    const gorseller = [...new Set(kart.image_urls.map((u) => u.trim()).filter(Boolean))].slice(0, FATURA_MAKS_RESMI_GORSEL);
    const dogrudanSayfa = kart.official_product_url
      ? kanonikUrunSayfasiUrl(kart.official_product_url)?.tamUrl ?? ""
      : "";
    const gorselKaynagi =
      !dogrudanSayfa && kart.official_domain && gorseller[0]
        ? kanonikUrunSayfasiUrl(gorseller[0])?.tamUrl ?? ""
        : "";
    const kaynakSayfa = dogrudanSayfa || gorselKaynagi;
    const temizAd = kart.title.trim() || (kart.model ?? "").trim();
    const varyant = (kart.variant ?? "").trim();
    const beden = (kart.size ?? "").trim();
    const marka = (kart.brand ?? "").trim();
    const aciklama = (kart.short_description ?? "").trim();
    const kategori = (kart.category ?? "").trim();
    const ozellikler = varyant
      ? faturaKatalogMetadatasi({ varyant }).attributes
      : undefined;
    const dogrulamaDurumu = kaynakSayfa ? "Doğrulandı" : "Araştırılamadı";
    const satirToplam =
      kart.unit_price !== null && kart.quantity !== null && Number.isFinite(kart.quantity)
        ? Number((kart.unit_price * kart.quantity).toFixed(2))
        : null;
    const kaynaklar = kaynakSayfa
      ? [...new Set([kaynakSayfa, ...kart.grounding_sources])]
      : kart.grounding_sources;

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
          secenekler: [
            ...(renk ? [{ key: "color", value: renk }] : []),
            ...(beden ? [{ key: "size", value: beden }] : []),
          ],
          barkod: s.barkod.trim(),
          gorseller: [...satirGorselleri].slice(0, FATURA_MAKS_RESMI_GORSEL),
        });
      } else {
        if (!mevcut.barkod && s.barkod.trim()) mevcut.barkod = s.barkod.trim();
        mevcut.gorseller = [...new Set([...mevcut.gorseller, ...satirGorselleri])].slice(
          0,
          FATURA_MAKS_RESMI_GORSEL,
        );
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
          ? {
              ...s.katalog,
              duplicateGroup: grupAnahtari,
              canonicalRowId,
              resmiAd: temizSatirAd || s.katalog.resmiAd,
              urunVaryantlari: grupVaryantlari,
            }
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
  const belgeToplami = odenecekToplam ?? malBedeli;
  return { malBedeli, kdvTutari, odenecekToplam, belgeToplami };
}

async function googleKartlariniDogrudanKaydet(args: {
  admin: SupabaseClient;
  storeId: string;
  slug: string;
  islemKimligi: string;
  parmakIzi: string;
  discoveryState: Record<string, unknown>;
  interactionId: string;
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

  const { malBedeli, kdvTutari, odenecekToplam, belgeToplami } = belgeTutarlariniCoz(discoveryState);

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
  if (interactionId) {
    await googleFaturaInteractionSil(interactionId);
  }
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

      const arkaPlanGerekli =
        ozet.eksikSayisi > 0 &&
        (await faturaArkaPlanTaslakGerekliMi(admin, storeId, islemKimligi));
      if (!arkaPlanGerekli) {
        return await faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
      }

      const kira = await faturaArkaPlanTaslakKirasiAl(admin, storeId, islemKimligi);
      if (kira.alindi) {
        try {
          after(async () => {
            try {
              await faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
            } catch (err) {
              console.error("[fatura-arka-plan] taslak hazirlama hatasi", {
                islemKimligi,
                hata: err instanceof Error ? err.message : String(err),
              });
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
  return bekleyenFaturaYaniti(
    islemKimligi,
    "kartlaniyor",
    beklemeSatirOzetiCikar(satirlar, hazirIndeksler),
    hazirSayisi,
    toplamSayisi,
  );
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

  await faturaOzetiniKaydet(
    admin,
    storeId,
    islemKimligi,
    faturaOzetSatiri({
      islemKimligi,
      satirSayisi: 0,
      kartSayisi: 0,
      gorselliSayisi: 0,
      sureSaniye: gecenSaniye(await faturaBaslangicZamani(admin, storeId, islemKimligi)),
      hataKodu,
    }),
  );
}

export async function faturayiArkaPlanaGonder(
  admin: SupabaseClient,
  storeId: string,
  parmakIzi: string,
  goruntu: string | string[],
): Promise<string> {
  if (!geminiPrizAnahtari()) {
    throw new Error("OKUYUCU_HAZIR_DEGIL");
  }

  let acilanInteractionId: string | null = null;
  let canliBaslangic: GoogleCanliInteractionBaslangici | null = null;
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

    canliBaslangic = await googleFaturaCanliAkisBaslat(goruntu);
    const interactionId = canliBaslangic.interactionId;
    const baslangicDurumu = canliBaslangic.status;
    acilanInteractionId = interactionId;
    const simdi = new Date().toISOString();
    const ilkIzleme = canliBaslangic.anlikDurum.izleme;
    const ilkIzlemeVar =
      ilkIzleme.dusunmeAdimiSayisi > 0 ||
      ilkIzleme.aramaSorguSayisi > 0 ||
      ilkIzleme.incelenenSayfaSayisi > 0;
    const yeniDiscovery = {
      googleInteractionId: interactionId,
      googleInteractionStatus: baslangicDurumu === "queued" ? "queued" : "in_progress",
      googleInteractionBaslangic: simdi,
      ...(ilkIzlemeVar ? { googleCanliIzleme: ilkIzleme } : {}),
      ...(canliBaslangic.anlikDurum.araKartlar.length > 0
        ? { googleCanliAraKartlar: canliBaslangic.anlikDurum.araKartlar }
        : {}),
      ...(canliBaslangic.anlikDurum.sonEventId
        ? { googleSonEventId: canliBaslangic.anlikDurum.sonEventId }
        : {}),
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
      acilanInteractionId = null;
      const aktifCanli = canliBaslangic;
      canliBaslangic = null;
      faturaCanliArkaPlanIzleyiciPlanla({
        admin,
        storeId,
        islemKimligi: guncelIs.id,
        interactionId,
        goruntu,
        canliBaslangic: aktifCanli,
      });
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
    acilanInteractionId = null;
    const aktifCanli = canliBaslangic;
    canliBaslangic = null;
    faturaCanliArkaPlanIzleyiciPlanla({
      admin,
      storeId,
      islemKimligi: isKaydi.id,
      interactionId,
      goruntu,
      canliBaslangic: aktifCanli,
    });
    return isKaydi.id;
  } catch (hata) {
    if (canliBaslangic) {
      await canliBaslangic.kapat();
    }
    if (acilanInteractionId) {
      await googleFaturaInteractionSil(acilanInteractionId);
    }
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

  const discoveryState =
    isKaydi.discovery_state &&
    typeof isKaydi.discovery_state === "object" &&
    !Array.isArray(isKaydi.discovery_state)
      ? (isKaydi.discovery_state as Record<string, unknown>)
      : {};
  const parmakIzi =
    typeof isKaydi.document_fingerprint === "string" ? isKaydi.document_fingerprint : "";

  if (isKaydi.ingest_complete === true || discoveryState.googleInteractionStatus === "completed") {
    const kayit = await islemiYukle(admin, storeId, islemKimligi);
    if (!kayit?.satirlar.length) throw new Error("FATURA_KAYDI_EKSIK");
    return faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
  }

  if (discoveryState.googleInteractionStatus === "failed") {
    const kayitliHata =
      typeof discoveryState.googleInteractionError === "string" &&
      /^[A-Z_]{1,96}$/.test(discoveryState.googleInteractionError)
        ? discoveryState.googleInteractionError
        : "OKUYUCU_ISLEMI_TAMAMLANMADI";
    throw new Error(kayitliHata);
  }

  const interactionId =
    typeof discoveryState.googleInteractionId === "string"
      ? discoveryState.googleInteractionId.trim()
      : "";
  if (!interactionId) {
    throw new Error("OKUYUCU_EKSIK_CEVAP");
  }

  const oncekiKartlar = Array.isArray(discoveryState.googleBirikmisKartlar)
    ? (discoveryState.googleBirikmisKartlar as GoogleFaturaUrunKarti[])
    : [];
  const oncekiKullanim =
    discoveryState.googleBirikmisKullanim &&
    typeof discoveryState.googleBirikmisKullanim === "object" &&
    !Array.isArray(discoveryState.googleBirikmisKullanim)
      ? (discoveryState.googleBirikmisKullanim as GoogleFaturaKullanim)
      : null;
  const oncekiIdler = Array.isArray(discoveryState.googleOncekiInteractionIdler)
    ? discoveryState.googleOncekiInteractionIdler.filter(
        (deger): deger is string => typeof deger === "string" && Boolean(deger.trim()),
      )
    : [];
  const devamTurSayisi =
    typeof discoveryState.googleDevamTurSayisi === "number" &&
    Number.isFinite(discoveryState.googleDevamTurSayisi)
      ? Math.max(0, Math.trunc(discoveryState.googleDevamTurSayisi))
      : 0;

  const tumInteractionlariTemizle = async (...ekIdler: string[]) => {
    const tekilIdler = [...new Set([...oncekiIdler, interactionId, ...ekIdler].filter(Boolean))];
    await Promise.all(tekilIdler.map((id) => googleFaturaInteractionSil(id)));
  };

  const kayitliCanliIzleme = kayitliCanliIzlemeCoz(discoveryState.googleCanliIzleme);
  const kayitliTabanIzleme = kayitliCanliIzlemeCoz(discoveryState.googleTabanCanliIzleme);
  const kayitliCanliAraKartlar = Array.isArray(discoveryState.googleCanliAraKartlar)
    ? (discoveryState.googleCanliAraKartlar as GoogleFaturaUrunKarti[])
    : [];
  const kayitliOnizlemeSatirlar = Array.isArray(discoveryState.googleOnizlemeSatirlar)
    ? (discoveryState.googleOnizlemeSatirlar as FaturaHizliOnizlemeSatiri[])
    : [];
  const denenenDevamAnahtarlari = denenenDevamAnahtarlariniCoz(
    discoveryState.googleDenenenDevamAnahtarlari,
  );

  const temizDiscoveryTemeli = (): Record<string, unknown> => {
    const kopya = { ...discoveryState };
    delete kopya.googleBirikmisKartlar;
    delete kopya.googleBirikmisKullanim;
    delete kopya.googleOncekiInteractionIdler;
    delete kopya.googleDevamTurSayisi;
    delete kopya.googleDenenenDevamAnahtarlari;
    delete kopya.googleTabanCanliIzleme;
    delete kopya.googleCanliZincirBitis;
    delete kopya.googleCanliIzleme;
    delete kopya.googleCanliAraKartlar;
    delete kopya.googleOnizlemeSatirlar;
    delete kopya.googleSonEventId;
    return kopya;
  };

  const durum = await googleFaturaInteractionDurumOku(interactionId);
  if (durum.durum === "in_progress") {
    const guncelAraKartlar =
      (durum.araKartlar?.length ?? 0) >= kayitliCanliAraKartlar.length
        ? (durum.araKartlar ?? [])
        : kayitliCanliAraKartlar;
    const canliKartlar =
      oncekiKartlar.length > 0
        ? googleFaturaKartlariBirlestir(oncekiKartlar, guncelAraKartlar)
        : guncelAraKartlar;
    const canliGorselliIndeksler = new Set(
      canliKartlar
        .map((k, idx) => (k.image_urls.length > 0 ? idx : -1))
        .filter((idx) => idx >= 0),
    );
    const canliKartOzetleri =
      canliKartlar.length > 0
        ? beklemeSatirOzetiCikar(
            googleKartlariniSatirlaraCevir(canliKartlar),
            canliGorselliIndeksler,
          )
        : undefined;
    const onizlemeOzetleri = hizliOnizlemeyiBeklemeSatirlarinaCevir(kayitliOnizlemeSatirlar);
    const araSatirlar = canliSatirlariOnizlemeyleBirlestir(canliKartOzetleri, onizlemeOzetleri);
    const birlesikIzleme = canliIzlemeEnBuyuk(
      canliIzlemeleriTopla(kayitliTabanIzleme, durum.izleme),
      kayitliCanliIzleme,
    );
    return bekleyenFaturaYaniti(
      islemKimligi,
      "okunuyor",
      araSatirlar,
      oncekiKartlar.length > 0 && canliGorselliIndeksler.size > 0
        ? canliGorselliIndeksler.size
        : undefined,
      araSatirlar && araSatirlar.length > 0 ? araSatirlar.length : undefined,
      birlesikIzleme,
    );
  }
  if (durum.durum === "failed") {
    if (oncekiKartlar.length > 0 && oncekiKullanim) {
      await Promise.all(oncekiIdler.map((id) => googleFaturaInteractionSil(id)));
      return googleKartlariniDogrudanKaydet({
        admin,
        storeId,
        slug,
        islemKimligi,
        parmakIzi,
        discoveryState: temizDiscoveryTemeli(),
        interactionId,
        kartlar: oncekiKartlar,
        kullanim: oncekiKullanim,
      });
    }
    const hataKodu = /^[A-Z_]{1,96}$/.test(durum.hata) ? durum.hata : "OKUYUCU_ISLEMI_TAMAMLANMADI";
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(), hataKodu);
    await tumInteractionlariTemizle();
    throw new Error(hataKodu);
  }
  if (!durum.kartlar.length && oncekiKartlar.length === 0) {
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, temizDiscoveryTemeli(), "FOTOGRAFTA_YAZI_YOK");
    await tumInteractionlariTemizle();
    throw new Error("FOTOGRAFTA_YAZI_YOK");
  }

  const birlesikKartlar =
    oncekiKartlar.length > 0
      ? googleFaturaKartlariBirlestir(oncekiKartlar, durum.kartlar)
      : durum.kartlar;
  const birlesikKullanim = oncekiKullanim
    ? googleFaturaKullanimBirlestir(oncekiKullanim, durum.kullanim)
    : durum.kullanim;
  const guncelBelgeTutarlari = {
    belgeMalBedeli: durum.malBedeli ?? discoveryState.belgeMalBedeli ?? null,
    belgeKdvTutari: durum.kdvTutari ?? discoveryState.belgeKdvTutari ?? null,
    belgeToplami: durum.belgeToplami ?? discoveryState.belgeToplami ?? null,
  };

  const simdikiGorselliSayisi = birlesikKartlar.filter((k) => k.image_urls.length > 0).length;
  const denenenSet = new Set(denenenDevamAnahtarlari);
  const urlTavaninaDayandi =
    devamTurSayisi > 0 ||
    durum.urlContextSayfaSayisi >= 16 ||
    birlesikKartlar.length > 20;
  const eksikHedefler =
    devamTurSayisi < MAKS_FATURA_DEVAM_TUR_SAYISI && urlTavaninaDayandi
      ? googleFaturaEksikDevamHedefleriSec(birlesikKartlar, 18, denenenSet)
      : [];

  if (eksikHedefler.length > 0) {
    const gorselliIndeksler = new Set<number>();
    birlesikKartlar.forEach((k, idx) => {
      if (k.image_urls.length > 0) gorselliIndeksler.add(idx);
    });

    if (canliZincirKirasiAktifMi(discoveryState.googleCanliZincirBitis)) {
      return bekleyenFaturaYaniti(
        islemKimligi,
        "okunuyor",
        beklemeSatirOzetiCikar(googleKartlariniSatirlaraCevir(birlesikKartlar), gorselliIndeksler),
        simdikiGorselliSayisi,
        birlesikKartlar.length,
        kayitliCanliIzleme ?? undefined,
      );
    }

    let yeniDevam: GoogleCanliInteractionBaslangici | null = null;
    try {
      yeniDevam = await googleFaturaCanliDevamAkisBaslat(interactionId, eksikHedefler);
      const buTurIzleme: GoogleFaturaCanliIzleme = {
        dusunmeAdimiSayisi: durum.kullanim.akilToken > 0 ? 1 : 0,
        aramaSorguSayisi: durum.kullanim.aramaSorguSayisi + (durum.kullanim.fileSearchSayisi ?? 0),
        incelenenSayfaSayisi: Math.max(
          durum.urlContextSayfaSayisi,
          durum.kullanim.urlContextSayisi ?? 0,
        ),
      };
      const yeniTabanIzleme = canliIzlemeEnBuyuk(
        canliIzlemeleriTopla(kayitliTabanIzleme, buTurIzleme),
        kayitliCanliIzleme,
      );
      const yeniCanliIzleme = canliIzlemeEnBuyuk(
        canliIzlemeleriTopla(yeniTabanIzleme, yeniDevam.anlikDurum.izleme),
        yeniTabanIzleme,
      );
      const yeniCanliIzlemeVar =
        yeniCanliIzleme.dusunmeAdimiSayisi > 0 ||
        yeniCanliIzleme.aramaSorguSayisi > 0 ||
        yeniCanliIzleme.incelenenSayfaSayisi > 0;
      const yeniDenenenler = [
        ...new Set([
          ...denenenDevamAnahtarlari,
          ...eksikHedefler.map((satir) => googleFaturaDevamSatirAnahtari(satir)),
        ]),
      ];
      const yeniIdler = [...new Set([...oncekiIdler, interactionId])];
      const { error: devamKayitHatasi } = await admin
        .from("invoice_jobs")
        .update({
          discovery_state: {
            ...temizDiscoveryTemeli(),
            ...guncelBelgeTutarlari,
            googleInteractionId: yeniDevam.interactionId,
            googleInteractionStatus: yeniDevam.status === "queued" ? "queued" : "in_progress",
            googleBirikmisKartlar: birlesikKartlar,
            googleBirikmisKullanim: birlesikKullanim,
            googleOncekiInteractionIdler: yeniIdler,
            googleDevamTurSayisi: devamTurSayisi + 1,
            googleDenenenDevamAnahtarlari: yeniDenenenler,
            ...(yeniCanliIzlemeVar
              ? {
                  googleTabanCanliIzleme: yeniTabanIzleme,
                  googleCanliIzleme: yeniCanliIzleme,
                }
              : {}),
            ...(kayitliOnizlemeSatirlar.length > 0
              ? { googleOnizlemeSatirlar: kayitliOnizlemeSatirlar }
              : {}),
            ...(yeniDevam.anlikDurum.araKartlar.length > 0
              ? { googleCanliAraKartlar: yeniDevam.anlikDurum.araKartlar }
              : {}),
            ...(yeniDevam.anlikDurum.sonEventId
              ? { googleSonEventId: yeniDevam.anlikDurum.sonEventId }
              : {}),
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", islemKimligi)
        .eq("store_id", storeId)
        .eq("ingest_complete", false)
        .eq("discovery_state->>googleInteractionId", interactionId);

      if (!devamKayitHatasi) {
        const dogrulama = await admin
          .from("invoice_jobs")
          .select("ingest_complete,discovery_state")
          .eq("id", islemKimligi)
          .eq("store_id", storeId)
          .maybeSingle();
        const dogrulananDiscovery =
          dogrulama.data?.discovery_state &&
          typeof dogrulama.data.discovery_state === "object" &&
          !Array.isArray(dogrulama.data.discovery_state)
            ? (dogrulama.data.discovery_state as Record<string, unknown>)
            : {};
        if (
          !dogrulama.error &&
          dogrulama.data?.ingest_complete !== true &&
          dogrulananDiscovery.googleInteractionId === yeniDevam.interactionId
        ) {
          const aktifDevam = yeniDevam;
          yeniDevam = null;
          faturaCanliArkaPlanIzleyiciPlanla({
            admin,
            storeId,
            islemKimligi,
            interactionId: aktifDevam.interactionId,
            canliBaslangic: aktifDevam,
            baslangicTabanIzleme: yeniTabanIzleme,
          });
          return bekleyenFaturaYaniti(
            islemKimligi,
            "okunuyor",
            beklemeSatirOzetiCikar(googleKartlariniSatirlaraCevir(birlesikKartlar), gorselliIndeksler),
            simdikiGorselliSayisi,
            birlesikKartlar.length,
            yeniCanliIzlemeVar ? yeniCanliIzleme : undefined,
          );
        }
        await yeniDevam.kapat();
        await googleFaturaInteractionSil(yeniDevam.interactionId);
        yeniDevam = null;
        if (
          !dogrulama.error &&
          dogrulama.data?.ingest_complete !== true &&
          typeof dogrulananDiscovery.googleInteractionId === "string" &&
          dogrulananDiscovery.googleInteractionId !== interactionId
        ) {
          return bekleyenFaturaYaniti(
            islemKimligi,
            "okunuyor",
            beklemeSatirOzetiCikar(googleKartlariniSatirlaraCevir(birlesikKartlar), gorselliIndeksler),
            simdikiGorselliSayisi,
            birlesikKartlar.length,
            yeniCanliIzlemeVar ? yeniCanliIzleme : undefined,
          );
        }
      } else {
        await yeniDevam.kapat();
        await googleFaturaInteractionSil(yeniDevam.interactionId);
        yeniDevam = null;
      }
    } catch {
      if (yeniDevam) {
        await yeniDevam.kapat();
        await googleFaturaInteractionSil(yeniDevam.interactionId);
      }
    }
  }

  await Promise.all(oncekiIdler.map((id) => googleFaturaInteractionSil(id)));

  return googleKartlariniDogrudanKaydet({
    admin,
    storeId,
    slug,
    islemKimligi,
    parmakIzi,
    discoveryState: {
      ...temizDiscoveryTemeli(),
      ...guncelBelgeTutarlari,
    },
    interactionId,
    kartlar: birlesikKartlar,
    kullanim: birlesikKullanim,
  });
}

export function arkaPlanFaturaHatasi(kod: string): string {
  if (kod === "OKUYUCU_HAZIR_DEGIL" || kod === "OKUYUCU_ISLEYICI_HAZIR_DEGIL") {
    return "Otomatik fatura işleyicisi şu anda hazır değil. Ürün oluşturulmadı.";
  }
  if (kod === "OKUYUCU_ZAMAN_ASIMI") {
    return "Fatura okuma zaman aşımına uğradı. Birkaç saniye sonra tekrar deneyebilirsin.";
  }
  if (kod === "FOTOGRAFTA_YAZI_YOK") {
    return "Fotoğraftan ürün satırı alınamadı. Ürün oluşturulmadı.";
  }
  if (kod === "KART_KAPSAMI_EKSIK") {
    return "Faturanın bazı satırları için ürün kartı oluşmadı. Eksik kartlar kaydedilmedi.";
  }
  if (kod === "FATURA_KAYDI_EKSIK") {
    return "Gerçek sonuç alındı ancak kaydı henüz tamamlanmadı. Aynı işlemden devam edebilirsin.";
  }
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

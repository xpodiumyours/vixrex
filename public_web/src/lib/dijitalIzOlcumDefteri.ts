import {
  fetchGbpPerformanceMetrics,
  formatCanonicalGbpStoreCode,
  normalizeGbpLocationResourceName,
  type GbpPerformanceMetricsSummary,
} from "@/lib/googleBusinessProfileSync";
import type { KatmanKotalari } from "@/lib/fiyatlandirma";
import type { MagazaPaketDurumu } from "@/lib/magazaPaketDurumu";
import {
  merchantPerformansRaporuOku,
  type MerchantRaporSonucu,
  type MerchantRaporSatiri,
} from "@/lib/merchantReportsPriz";
import {
  searchConsoleSorgula,
  type SearchConsoleSorguSatiri,
  type SearchConsoleSorguSonucu,
} from "@/lib/searchConsolePriz";

export type DijitalIzKanalKodu =
  | "googleMerchant"
  | "tamGeoDizin"
  | "markaRafi"
  | "raftaAyirt"
  | "googleIsletmeSenkron";

export interface DijitalIzKanalDurumu {
  kod: DijitalIzKanalKodu;
  etiket: string;
  acik: boolean;
}

const KANAL_ETIKETLERI: Record<DijitalIzKanalKodu, string> = {
  googleMerchant: "Google Merchant",
  tamGeoDizin: "Tam GEO Dizin",
  markaRafi: "Marka Rafı",
  raftaAyirt: "Rafta Ayırt",
  googleIsletmeSenkron: "Google İşletme Senkronu",
};

export function aktifDijitalIzKanallariniCoz(
  kotalar: KatmanKotalari,
): DijitalIzKanalDurumu[] {
  const kodlar: DijitalIzKanalKodu[] = [
    "googleMerchant",
    "tamGeoDizin",
    "markaRafi",
    "raftaAyirt",
    "googleIsletmeSenkron",
  ];
  return kodlar.map((kod) => ({
    kod,
    etiket: KANAL_ETIKETLERI[kod],
    acik: kotalar[kod] === true,
  }));
}

export interface DijitalIzMagazaGirdisi {
  id: string;
  slug: string;
  name?: string | null;
  address?: string | null;
  province_name?: string | null;
  district_name?: string | null;
  whatsapp?: string | null;
  shelf_image_url?: string | null;
  google_store_code?: string | null;
  google_business_location_name?: string | null;
}

export interface KisisellestirmeMaddesi {
  anahtar: string;
  etiket: string;
  tamam: boolean;
}

export interface KisisellestirmeTamliji {
  maddeler: KisisellestirmeMaddesi[];
  tamamlanan: number;
  toplam: number;
  yuzde: number;
  eksikler: string[];
}

export function magazaKisisellestirmeTamlijiniOlc(args: {
  magaza: DijitalIzMagazaGirdisi;
  yayinliGorselliUrunSayisi?: number | null;
}): KisisellestirmeTamliji {
  const dolu = (deger: unknown) => typeof deger === "string" && deger.trim().length > 0;
  const urunSayisi = args.yayinliGorselliUrunSayisi;
  const maddeler: KisisellestirmeMaddesi[] = [
    { anahtar: "acik_adres", etiket: "Açık adres", tamam: dolu(args.magaza.address) },
    { anahtar: "il", etiket: "İl", tamam: dolu(args.magaza.province_name) },
    { anahtar: "ilce", etiket: "İlçe", tamam: dolu(args.magaza.district_name) },
    { anahtar: "whatsapp", etiket: "WhatsApp", tamam: dolu(args.magaza.whatsapp) },
    { anahtar: "kapak_gorseli", etiket: "Kapak görseli", tamam: dolu(args.magaza.shelf_image_url) },
    {
      anahtar: "yayinli_gorselli_urun",
      etiket: "Yayınlı görselli ürün",
      tamam: typeof urunSayisi === "number" && urunSayisi > 0,
    },
  ];
  const tamamlanan = maddeler.filter((madde) => madde.tamam).length;
  return {
    maddeler,
    tamamlanan,
    toplam: maddeler.length,
    yuzde: Math.round((tamamlanan * 100) / maddeler.length),
    eksikler: maddeler.filter((madde) => !madde.tamam).map((madde) => madde.etiket),
  };
}

export type DijitalIzOlcumDurumu = "hazir" | "yapilandirilmadi" | "hata";

export interface DijitalIzOlcumBlogu<T> {
  bagli: boolean;
  veri: T | null;
  durum: DijitalIzOlcumDurumu;
  kaynak: string;
  olcumTarihi: string;
}

export interface SearchConsoleOzeti {
  tiklama: number;
  gosterim: number;
  ctr: number;
  pozisyon: number;
}

export interface MerchantOzeti {
  gosterim: number;
  tiklama: number;
  urunSayisi: number;
}

export interface BusinessProfileOzeti {
  haritaGoruntuleme: number;
  aramaGoruntuleme: number;
  yolTarifi: number;
  telefon: number;
  webSitesiTiklama: number;
}

export interface DijitalIzOlcumDefteri {
  magaza: { id: string; slug: string; ad: string };
  donem: { gun: number; baslangicTarihi: string; bitisTarihi: string };
  kanallar: DijitalIzKanalDurumu[];
  kisisellestirme: KisisellestirmeTamliji;
  olcumler: {
    searchConsole: DijitalIzOlcumBlogu<SearchConsoleOzeti>;
    merchantReports: DijitalIzOlcumBlogu<MerchantOzeti>;
    businessProfile: DijitalIzOlcumBlogu<BusinessProfileOzeti>;
  };
}

export interface DijitalIzOkuyuculari {
  searchConsole?: (girdi: {
    slug: string;
    baslangicTarihi: string;
    bitisTarihi: string;
    env: NodeJS.ProcessEnv;
  }) => Promise<SearchConsoleSorguSonucu | null>;
  merchantReports?: (girdi: {
    storeCode: string;
    baslangicTarihi: string;
    bitisTarihi: string;
    env: NodeJS.ProcessEnv;
  }) => Promise<MerchantRaporSonucu | null>;
  businessProfile?: (girdi: {
    providerToken: string;
    locationName: string;
    gun: number;
    simdi: Date;
  }) => Promise<
    { ok: true; metrics: GbpPerformanceMetricsSummary } | { ok: false; status: number }
  >;
}

const VARSAYILAN_OKUYUCULAR: Required<DijitalIzOkuyuculari> = {
  searchConsole: (girdi) =>
    searchConsoleSorgula({
      baslangicTarihi: girdi.baslangicTarihi,
      bitisTarihi: girdi.bitisTarihi,
      boyutlar: ["page"],
      yolOneki: `/v/${girdi.slug}`,
      satirLimiti: 1000,
      env: girdi.env,
    }),
  merchantReports: (girdi) =>
    merchantPerformansRaporuOku({
      baslangicTarihi: girdi.baslangicTarihi,
      bitisTarihi: girdi.bitisTarihi,
      storeCode: girdi.storeCode,
      limit: 1000,
      env: girdi.env,
    }),
  businessProfile: (girdi) =>
    fetchGbpPerformanceMetrics({
      providerToken: girdi.providerToken,
      locationName: girdi.locationName,
      days: girdi.gun,
      now: girdi.simdi,
    }),
};

export function gunDegeriniSinirla(gun: unknown, varsayilan = 28): number {
  if (gun === undefined || gun === null || gun === "") return varsayilan;
  const sayi = Number(gun);
  if (!Number.isFinite(sayi)) return varsayilan;
  return Math.min(90, Math.max(1, Math.trunc(sayi)));
}

function isoTarih(tarih: Date): string {
  return tarih.toISOString().slice(0, 10);
}

function donemAraligi(gun: number, simdi: Date): { baslangicTarihi: string; bitisTarihi: string } {
  const bitis = new Date(simdi.getTime());
  const baslangic = new Date(simdi.getTime() - (gun - 1) * 86_400_000);
  return { baslangicTarihi: isoTarih(baslangic), bitisTarihi: isoTarih(bitis) };
}

function olcumBlogu<T>(args: {
  veri: T | null;
  durum: DijitalIzOlcumDurumu;
  kaynak: string;
  olcumTarihi: string;
}): DijitalIzOlcumBlogu<T> {
  return {
    bagli: args.durum === "hazir",
    veri: args.durum === "hazir" ? args.veri : null,
    durum: args.durum,
    kaynak: args.kaynak,
    olcumTarihi: args.olcumTarihi,
  };
}

export function searchConsoleOzetle(satirlar: SearchConsoleSorguSatiri[]): SearchConsoleOzeti {
  let tiklama = 0;
  let gosterim = 0;
  let agirlikliPozisyon = 0;
  for (const satir of satirlar) {
    tiklama += satir.tiklama;
    gosterim += satir.gosterim;
    agirlikliPozisyon += satir.ortalamaPozisyon * satir.gosterim;
  }
  return {
    tiklama,
    gosterim,
    ctr: gosterim > 0 ? Math.round((tiklama / gosterim) * 10_000) / 10_000 : 0,
    pozisyon: gosterim > 0 ? Math.round((agirlikliPozisyon / gosterim) * 10) / 10 : 0,
  };
}

export function merchantOzetle(satirlar: MerchantRaporSatiri[]): MerchantOzeti {
  let gosterim = 0;
  let tiklama = 0;
  const urunler = new Set<string>();
  for (const satir of satirlar) {
    gosterim += satir.gosterim;
    tiklama += satir.tiklama;
    if (satir.offerId) urunler.add(satir.offerId);
  }
  return { gosterim, tiklama, urunSayisi: urunler.size };
}

export function businessProfileOzetle(
  metrikler: GbpPerformanceMetricsSummary,
): BusinessProfileOzeti {
  return {
    haritaGoruntuleme: metrikler.haritaGoruntuleme,
    aramaGoruntuleme: metrikler.aramaGoruntuleme,
    yolTarifi: metrikler.yolTarifi,
    telefon: metrikler.telefon,
    webSitesiTiklama: metrikler.webSitesiTiklama,
  };
}

function hataDurumu(status: number | null): DijitalIzOlcumDurumu {
  return status === 401 || status === 403 ? "yapilandirilmadi" : "hata";
}

export async function dijitalIzOlcumDefteriniHazirla(args: {
  magaza: DijitalIzMagazaGirdisi;
  paketDurumu: MagazaPaketDurumu;
  gun?: unknown;
  env?: NodeJS.ProcessEnv;
  providerToken?: string | null;
  yayinliGorselliUrunSayisi?: number | null;
  simdi?: Date;
  okuyucular?: DijitalIzOkuyuculari;
}): Promise<DijitalIzOlcumDefteri> {
  const env = args.env ?? process.env;
  const simdi = args.simdi ?? new Date();
  const olcumTarihi = simdi.toISOString();
  const gun = gunDegeriniSinirla(args.gun);
  const { baslangicTarihi, bitisTarihi } = donemAraligi(gun, simdi);
  const okuyucular = { ...VARSAYILAN_OKUYUCULAR, ...args.okuyucular };
  const kanallar = aktifDijitalIzKanallariniCoz(args.paketDurumu.kotalar);
  const kanalAcik = (kod: DijitalIzKanalKodu) =>
    kanallar.some((kanal) => kanal.kod === kod && kanal.acik);

  const searchConsoleIstegi = okuyucular
    .searchConsole({ slug: args.magaza.slug, baslangicTarihi, bitisTarihi, env })
    .catch(() => ({ ok: false as const, sebep: "AG_HATASI" as const, status: null }));

  const merchantIstegi = kanalAcik("googleMerchant")
    ? okuyucular
        .merchantReports({
          storeCode: formatCanonicalGbpStoreCode(args.magaza.id, args.magaza.google_store_code),
          baslangicTarihi,
          bitisTarihi,
          env,
        })
        .catch(() => ({ ok: false as const, sebep: "AG_HATASI" as const, status: null }))
    : Promise.resolve(null);

  const providerToken = (args.providerToken ?? "").trim();
  const locationName = args.magaza.google_business_location_name
    ? normalizeGbpLocationResourceName(args.magaza.google_business_location_name)
    : null;
  const businessProfileIstegi =
    kanalAcik("googleIsletmeSenkron") && providerToken && locationName
      ? okuyucular
          .businessProfile({ providerToken, locationName, gun, simdi })
          .catch(() => ({ ok: false as const, status: 0 }))
      : Promise.resolve(null);

  const [searchConsoleSonuc, merchantSonuc, businessProfileSonuc] = await Promise.all([
    searchConsoleIstegi,
    merchantIstegi,
    businessProfileIstegi,
  ]);

  const searchConsoleBlogu: DijitalIzOlcumBlogu<SearchConsoleOzeti> =
    searchConsoleSonuc === null
      ? olcumBlogu<SearchConsoleOzeti>({ veri: null, durum: "yapilandirilmadi", kaynak: "Google Search Console", olcumTarihi })
      : searchConsoleSonuc.ok
        ? olcumBlogu({
            veri: searchConsoleOzetle(searchConsoleSonuc.satirlar),
            durum: "hazir",
            kaynak: "Google Search Console",
            olcumTarihi,
          })
        : olcumBlogu<SearchConsoleOzeti>({
            veri: null,
            durum: hataDurumu(searchConsoleSonuc.status),
            kaynak: "Google Search Console",
            olcumTarihi,
          });

  const merchantBlogu: DijitalIzOlcumBlogu<MerchantOzeti> =
    merchantSonuc === null
      ? olcumBlogu<MerchantOzeti>({ veri: null, durum: "yapilandirilmadi", kaynak: "Google Merchant Reports", olcumTarihi })
      : merchantSonuc.ok
        ? olcumBlogu({
            veri: merchantOzetle(merchantSonuc.satirlar),
            durum: "hazir",
            kaynak: "Google Merchant Reports",
            olcumTarihi,
          })
        : olcumBlogu<MerchantOzeti>({
            veri: null,
            durum: hataDurumu(merchantSonuc.status),
            kaynak: "Google Merchant Reports",
            olcumTarihi,
          });

  const businessProfileBlogu: DijitalIzOlcumBlogu<BusinessProfileOzeti> =
    businessProfileSonuc === null
      ? olcumBlogu<BusinessProfileOzeti>({ veri: null, durum: "yapilandirilmadi", kaynak: "Google İşletme Profili", olcumTarihi })
      : businessProfileSonuc.ok
        ? olcumBlogu({
            veri: businessProfileOzetle(businessProfileSonuc.metrics),
            durum: "hazir",
            kaynak: "Google İşletme Profili",
            olcumTarihi,
          })
        : olcumBlogu<BusinessProfileOzeti>({
            veri: null,
            durum: hataDurumu(businessProfileSonuc.status),
            kaynak: "Google İşletme Profili",
            olcumTarihi,
          });

  return {
    magaza: {
      id: args.magaza.id,
      slug: args.magaza.slug,
      ad: (args.magaza.name ?? "").trim(),
    },
    donem: { gun, baslangicTarihi, bitisTarihi },
    kanallar,
    kisisellestirme: magazaKisisellestirmeTamlijiniOlc({
      magaza: args.magaza,
      yayinliGorselliUrunSayisi: args.yayinliGorselliUrunSayisi,
    }),
    olcumler: {
      searchConsole: searchConsoleBlogu,
      merchantReports: merchantBlogu,
      businessProfile: businessProfileBlogu,
    },
  };
}

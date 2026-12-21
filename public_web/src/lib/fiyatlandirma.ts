import fiyatSozlesmesi from "../../../shared/fiyatlandirma.json";

/**
 * Premium üyelik bedelinin tek kaynağı: shared/fiyatlandirma.json.
 *
 * Flutter tarafı aynı dosyadan lib/config/fiyatlandirma.g.dart'ı üretir
 * (tool/fiyatlandirma_uret.dart). Fiyat değişince yalnız ortak JSON
 * düzenlenir; iki yüzey de aynı metni gösterir.
 */

export const AYLIK_PREMIUM_KURUS = fiyatSozlesmesi.aylikPremiumKurus;
export const PARA_BIRIMI = fiyatSozlesmesi.paraBirimi;

function fiyatMetni(kurus: number, simge: string): string {
  const tamKisim = Math.floor(kurus / 100);
  const kurusKisim = kurus % 100;
  if (kurusKisim === 0) return `${tamKisim} ${simge}`;
  return `${tamKisim},${String(kurusKisim).padStart(2, "0")} ${simge}`;
}

function kalipDoldur(kalip: string, fiyat: string, aylikBedel: string): string {
  return kalip.replaceAll("{aylikBedel}", aylikBedel).replaceAll("{fiyat}", fiyat);
}

const kaliplar = fiyatSozlesmesi.metinKaliplari;

/** Görüntülenen bedel, ör. "1295 TL". */
export const AYLIK_PREMIUM_FIYAT = fiyatMetni(
  AYLIK_PREMIUM_KURUS,
  fiyatSozlesmesi.paraBirimiSimgesi,
);

/** Aylık bedel cümlesi, ör. "Aylık 1295 TL". */
export const AYLIK_PREMIUM_BEDEL = kalipDoldur(
  kaliplar.aylikBedel,
  AYLIK_PREMIUM_FIYAT,
  "",
);

function metin(kalip: string): string {
  return kalipDoldur(kalip, AYLIK_PREMIUM_FIYAT, AYLIK_PREMIUM_BEDEL);
}

/** Premium olmayan vitrin kartı rozeti. */
export const PREMIUM_DEGIL_ROZET = metin(kaliplar.premiumDegilRozet);

/** Yayın çağrısı düğmesi. */
export const PREMIUM_ILE_YAYINLA = metin(kaliplar.premiumIleYayinla);

/** Yayın kapısı uyarısı. */
export const YAYIN_KAPISI_UYARISI = metin(kaliplar.yayinKapisiUyarisi);

/** PayTR ödeme açıklaması. */
export const ODEME_ACIKLAMASI = metin(kaliplar.odemeAciklamasi);

/** PayTR sepet satırı başlığı. */
export const ODEME_SEPET_BASLIGI = kaliplar.odemeSepetBasligi;

/** PayTR sepet tutarı, ör. "1295.00". */
export const ODEME_SEPET_TUTARI = (AYLIK_PREMIUM_KURUS / 100).toFixed(2);

export type PaketKatmanKodu =
  | "tanisma"
  | "pasif_kartvizit"
  | "esnaf_vitrin"
  | "buyuyen_magaza"
  | "pro_magaza";

export type UcretliPaketKodu = "esnaf_vitrin" | "buyuyen_magaza" | "pro_magaza";

export type EkFaturaPaketKodu = "ek_fatura_5" | "ek_fatura_15";

export type OdemePlanKodu =
  | "esnaf_vitrin_aylik"
  | "esnaf_vitrin_yillik"
  | "buyuyen_magaza_aylik"
  | "buyuyen_magaza_yillik"
  | "pro_magaza_aylik"
  | "pro_magaza_yillik"
  | "ek_fatura_5"
  | "ek_fatura_15";

export interface KatmanKotalari {
  faturaAdet: number;
  faturaGunlukTavan: number;
  faturaSatir: number;
  aktifUrun: number;
  asistanMesaj: number;
  blogYazisi: number;
  blogOneriGunluk: number;
  seoYenileme: number;
  raftaAyirt: boolean;
  googleMerchant: boolean;
  tamGeoDizin: boolean;
  markaRafi: boolean;
  googleIsletmeSenkron: boolean;
}

export interface KatmanSozlesmesi {
  kod: string;
  ad: string;
  aciklama?: string;
  denemeGun?: number;
  listeAylikKurus: number;
  lansmanAylikKurus: number;
  listeYillikKurus: number;
  lansmanYillikKurus: number;
  oneCikan?: boolean;
  kotalar: KatmanKotalari;
}

export interface EkFaturaPaketi {
  kod: string;
  ad: string;
  listeKurus: number;
  lansmanKurus: number;
  ekFaturaAdet: number;
  ekFaturaSatir: number;
}

export interface CozulenOdemePlani {
  planCode: OdemePlanKodu;
  tur: "abonelik" | "ek_fatura";
  katmanKodu: PaketKatmanKodu | null;
  donem: "aylik" | "yillik" | "tek_sefer";
  tutarKurus: number;
  listeTutarKurus: number;
  sepetBasligi: string;
  uzatmaGun: number;
  ekFaturaAdet: number;
  ekFaturaSatir: number;
}

export const LANSMAN_INDIRIM_YUZDESI = fiyatSozlesmesi.lansmanIndirimYuzdesi;

export const KATMAN_SOZLESMELERI: Record<PaketKatmanKodu, KatmanSozlesmesi> =
  fiyatSozlesmesi.katmanlar;

export const UCRETLI_PAKET_LISTESI: KatmanSozlesmesi[] = [
  KATMAN_SOZLESMELERI.esnaf_vitrin,
  KATMAN_SOZLESMELERI.buyuyen_magaza,
  KATMAN_SOZLESMELERI.pro_magaza,
];

export const EK_FATURA_PAKET_LISTESI: EkFaturaPaketi[] = [
  fiyatSozlesmesi.ekPaketler.ek_fatura_5,
  fiyatSozlesmesi.ekPaketler.ek_fatura_15,
];

export function kurusTLMetni(kurus: number): string {
  const isaret = kurus < 0 ? "-" : "";
  const mutlak = Math.abs(Math.trunc(kurus));
  const tamKisim = Math.floor(mutlak / 100);
  const kurusKisim = mutlak % 100;
  const grupluTam = String(tamKisim).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const simge = fiyatSozlesmesi.paraBirimiSimgesi;
  if (kurusKisim === 0) return `${isaret}${grupluTam} ${simge}`;
  return `${isaret}${grupluTam},${String(kurusKisim).padStart(2, "0")} ${simge}`;
}

export function katmanKotalariniAl(katman: PaketKatmanKodu): KatmanKotalari {
  return KATMAN_SOZLESMELERI[katman].kotalar;
}

export function odemePlaniniCoz(planCode: string): CozulenOdemePlani | null {
  const abonelik =
    /^(esnaf_vitrin|buyuyen_magaza|pro_magaza)_(aylik|yillik)$/.exec(planCode);

  if (abonelik) {
    const katmanKodu = abonelik[1] as UcretliPaketKodu;
    const donem = abonelik[2] as "aylik" | "yillik";
    const katman = KATMAN_SOZLESMELERI[katmanKodu];
    const aylik = donem === "aylik";
    return {
      planCode: planCode as OdemePlanKodu,
      tur: "abonelik",
      katmanKodu,
      donem,
      tutarKurus: aylik ? katman.lansmanAylikKurus : katman.lansmanYillikKurus,
      listeTutarKurus: aylik ? katman.listeAylikKurus : katman.listeYillikKurus,
      sepetBasligi: `${katman.ad} (${aylik ? "Aylık" : "Yıllık"})`,
      uzatmaGun: aylik ? 30 : 365,
      ekFaturaAdet: 0,
      ekFaturaSatir: 0,
    };
  }

  if (planCode !== "ek_fatura_5" && planCode !== "ek_fatura_15") return null;
  const ek = fiyatSozlesmesi.ekPaketler[planCode];
  return {
    planCode,
    tur: "ek_fatura",
    katmanKodu: null,
    donem: "tek_sefer",
    tutarKurus: ek.lansmanKurus,
    listeTutarKurus: ek.listeKurus,
    sepetBasligi: ek.ad,
    uzatmaGun: 0,
    ekFaturaAdet: ek.ekFaturaAdet,
    ekFaturaSatir: ek.ekFaturaSatir,
  };
}

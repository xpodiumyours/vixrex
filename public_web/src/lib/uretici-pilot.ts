import { unstable_cache } from "next/cache";
import { resolveBusinessCategory } from "./businessCategories";
import { isSupabaseConfigured, supabase } from "./supabase";
import { isTestOrDenemeStore } from "./testStoreFilter";

export const KVKK_K_ANONIMLIK_ESIGI = 5;

export const URETICI_PILOT_MAGAZA_ALANLARI =
  "id,slug,name,kategori,business_type,province_name,district_name,is_published,is_demo";

export const URETICI_PILOT_URUN_ALANLARI = "id,store_id";

export const KVKK_K_ANONIMLIK_ACIKLAMASI =
  "KVKK k-anonimlik koruması gereği ilçe ve kategori kırılımları ilgili grupta en az 5 doğrulanmış işletme vitrini yayına alındığında otomatik açılır.";

export interface PilotRaporSutunTanimi {
  sutunAdi: string;
  kapsamAciklamasi: string;
  gizlilikSiniri: string;
}

export const PILOT_RAPOR_SEMASI_SUTUNLARI: readonly PilotRaporSutunTanimi[] = [
  {
    sutunAdi: "İl/İlçe Grubu",
    kapsamAciklamasi:
      "Doğrulanmış esnaf vitrinlerinin bulunduğu il ve ilçe kümesi.",
    gizlilikSiniri:
      "Yalnızca aynı grupta en az 5 doğrulanmış işletme (k ≥ 5) bulunduğunda raporlanır; tekil dükkân adresi veya unvanı paylaşılmaz.",
  },
  {
    sutunAdi: "Aktif Vitrin Sayısı",
    kapsamAciklamasi:
      "İlgili ilçe ve kategori kümesinde yayında olan, demo olmayan gerçek esnaf vitrini adedi.",
    gizlilikSiniri:
      "5 işletme altındaki kümeler tekil işletme çıkarımını önlemek amacıyla toplulaştırılır veya maskelenir.",
  },
  {
    sutunAdi: "Resmî Katalog Eşleşme Oranı",
    kapsamAciklamasi:
      "Kümedeki ürün kartları içinde üreticinin resmî ürün adı, görseli ve barkod/seri standardıyla eşleşen kartların oranı.",
    gizlilikSiniri:
      "Fatura alış bedeli, iskonto oranı, vade, VKN ve tedarikçi ticari sırları hesaplamaya ve rapora dahil edilmez.",
  },
  {
    sutunAdi: "Vitrine Eklenen Seri/Ürün Grubu",
    kapsamAciklamasi:
      "Esnafın fatura veya sevk irsaliyesi doğrulamasıyla dijital vitrinine taşıdığı resmî ürün serisi ve grup dağılımı.",
    gizlilikSiniri:
      "Perakende satış fiyatları esnaf serbestisinde olduğundan raporda fiyat karşılaştırması veya bayi bazlı stok adedi yer almaz.",
  },
  {
    sutunAdi: "Rafta Bulunmayan/Talep Edilen Seri Özeti",
    kapsamAciklamasi:
      "Mahalle müşterisinin vitrinlerde incelediği veya sorduğu ancak ilgili ilçe kümesinde henüz yeterince listelenmeyen seri özeti.",
    gizlilikSiniri:
      "Son kullanıcı kimliği, telefon numarası veya WhatsApp mesaj içeriği işlenmez; yalnızca anonim seri düzeyinde özet üretilir.",
  },
];

export interface HamPilotMagazaSatiri {
  id: string;
  slug?: string | null;
  name?: string | null;
  kategori?: string | null;
  business_type?: string | null;
  province_name?: string | null;
  district_name?: string | null;
  is_published?: boolean | null;
  is_demo?: boolean | null;
}

export interface HamPilotUrunSatiri {
  id: string;
  store_id: string;
}

export interface KAnonimKirilimSatiri {
  anahtar: string;
  il: string;
  ilce: string;
  kategori: string;
  aktifVitrinSayisi: number;
  yayindakiUrunSayisi: number;
}

export type SahaVeriKaynagiDurumu =
  | "gercek_veri"
  | "yapilandirilmadi"
  | "baglanti_bekleniyor";

export interface KAnonimSahaOzeti {
  kEsigi: number;
  toplamAktifVitrin: number;
  toplamYayindakiUrun: number;
  acikKirilimlar: KAnonimKirilimSatiri[];
  gizlenenGrupSayisi: number;
  gizlenenVitrinSayisi: number;
  veriKaynagiDurumu: SahaVeriKaynagiDurumu;
}

function boslukTemizle(deger: string | null | undefined): string {
  return (deger ?? "").trim().replace(/\s+/g, " ");
}

function anahtarNormallestir(deger: string): string {
  return boslukTemizle(deger).toLocaleLowerCase("tr-TR");
}

function kategoriEtiketiCoz(satir: HamPilotMagazaSatiri): string {
  const ham =
    boslukTemizle(satir.kategori) || boslukTemizle(satir.business_type);
  if (!ham) return "Genel Esnaf Vitrini";
  const cozulen = resolveBusinessCategory(ham);
  return cozulen?.label ?? ham;
}

export function gecerliPilotMagazasiMi(satir: HamPilotMagazaSatiri): boolean {
  const kimlik = boslukTemizle(satir.id);
  if (!kimlik) return false;
  if (satir.is_published === false) return false;
  if (satir.is_demo === true) return false;
  if (satir.slug !== undefined && boslukTemizle(satir.slug).length === 0) {
    return false;
  }
  if (
    isTestOrDenemeStore({
      name: satir.name,
      slug: satir.slug,
      is_demo: false,
    })
  ) {
    return false;
  }
  return true;
}

export function bosSahaOzeti(
  veriKaynagiDurumu: SahaVeriKaynagiDurumu,
  kEsigi = KVKK_K_ANONIMLIK_ESIGI,
): KAnonimSahaOzeti {
  const guvenliEsik = Math.max(KVKK_K_ANONIMLIK_ESIGI, Math.trunc(kEsigi));
  return {
    kEsigi: guvenliEsik,
    toplamAktifVitrin: 0,
    toplamYayindakiUrun: 0,
    acikKirilimlar: [],
    gizlenenGrupSayisi: 0,
    gizlenenVitrinSayisi: 0,
    veriKaynagiDurumu,
  };
}

export function hesaplaKAnonimSahaOzeti(
  magazalar: readonly HamPilotMagazaSatiri[],
  urunler: readonly HamPilotUrunSatiri[],
  ozelKEsigi: number = KVKK_K_ANONIMLIK_ESIGI,
): KAnonimSahaOzeti {
  const kEsigi = Math.max(
    KVKK_K_ANONIMLIK_ESIGI,
    Number.isFinite(ozelKEsigi) ? Math.trunc(ozelKEsigi) : KVKK_K_ANONIMLIK_ESIGI,
  );

  const tekilMagazalar = new Map<string, HamPilotMagazaSatiri>();
  for (const satir of magazalar) {
    if (!gecerliPilotMagazasiMi(satir)) continue;
    const id = boslukTemizle(satir.id);
    if (!tekilMagazalar.has(id)) {
      tekilMagazalar.set(id, satir);
    }
  }

  const urunSayaclari = new Map<string, number>();
  const gorulenUrunKimlikleri = new Set<string>();
  let toplamYayindakiUrun = 0;

  for (const urun of urunler) {
    const magazaId = boslukTemizle(urun.store_id);
    if (!magazaId || !tekilMagazalar.has(magazaId)) continue;
    const urunId = boslukTemizle(urun.id);
    if (urunId) {
      if (gorulenUrunKimlikleri.has(urunId)) continue;
      gorulenUrunKimlikleri.add(urunId);
    }
    urunSayaclari.set(magazaId, (urunSayaclari.get(magazaId) ?? 0) + 1);
    toplamYayindakiUrun += 1;
  }

  interface GrupBirikimi {
    anahtar: string;
    il: string;
    ilce: string;
    kategori: string;
    konumTamMi: boolean;
    aktifVitrinSayisi: number;
    yayindakiUrunSayisi: number;
  }

  const gruplar = new Map<string, GrupBirikimi>();

  for (const [magazaId, satir] of tekilMagazalar.entries()) {
    const il = boslukTemizle(satir.province_name);
    const ilce = boslukTemizle(satir.district_name);
    const kategori = kategoriEtiketiCoz(satir);
    const konumTamMi = il.length > 0 && ilce.length > 0;
    const anahtar = konumTamMi
      ? `${anahtarNormallestir(il)}::${anahtarNormallestir(ilce)}::${anahtarNormallestir(kategori)}`
      : `__eksik_konum__::${anahtarNormallestir(il || "belirsiz")}::${anahtarNormallestir(ilce || "belirsiz")}::${anahtarNormallestir(kategori)}`;

    const mevcut = gruplar.get(anahtar);
    const magazaUrunAdedi = urunSayaclari.get(magazaId) ?? 0;

    if (mevcut) {
      mevcut.aktifVitrinSayisi += 1;
      mevcut.yayindakiUrunSayisi += magazaUrunAdedi;
    } else {
      gruplar.set(anahtar, {
        anahtar,
        il,
        ilce,
        kategori,
        konumTamMi,
        aktifVitrinSayisi: 1,
        yayindakiUrunSayisi: magazaUrunAdedi,
      });
    }
  }

  const acikKirilimlar: KAnonimKirilimSatiri[] = [];
  let gizlenenGrupSayisi = 0;
  let gizlenenVitrinSayisi = 0;

  for (const grup of gruplar.values()) {
    if (grup.konumTamMi && grup.aktifVitrinSayisi >= kEsigi) {
      acikKirilimlar.push({
        anahtar: grup.anahtar,
        il: grup.il,
        ilce: grup.ilce,
        kategori: grup.kategori,
        aktifVitrinSayisi: grup.aktifVitrinSayisi,
        yayindakiUrunSayisi: grup.yayindakiUrunSayisi,
      });
    } else {
      gizlenenGrupSayisi += 1;
      gizlenenVitrinSayisi += grup.aktifVitrinSayisi;
    }
  }

  acikKirilimlar.sort((sol, sag) => {
    if (sag.aktifVitrinSayisi !== sol.aktifVitrinSayisi) {
      return sag.aktifVitrinSayisi - sol.aktifVitrinSayisi;
    }
    if (sag.yayindakiUrunSayisi !== sol.yayindakiUrunSayisi) {
      return sag.yayindakiUrunSayisi - sol.yayindakiUrunSayisi;
    }
    const ilFarki = sol.il.localeCompare(sag.il, "tr-TR");
    if (ilFarki !== 0) return ilFarki;
    const ilceFarki = sol.ilce.localeCompare(sag.ilce, "tr-TR");
    if (ilceFarki !== 0) return ilceFarki;
    return sol.kategori.localeCompare(sag.kategori, "tr-TR");
  });

  return {
    kEsigi,
    toplamAktifVitrin: tekilMagazalar.size,
    toplamYayindakiUrun,
    acikKirilimlar,
    gizlenenGrupSayisi,
    gizlenenVitrinSayisi,
    veriKaynagiDurumu: "gercek_veri",
  };
}

export interface PilotVeritabaniOkuyucu {
  magazalariGetir: () => Promise<{
    data: HamPilotMagazaSatiri[] | null;
    error: { message: string } | null;
  }>;
  urunleriGetir: (magazaKimlikleri: string[]) => Promise<{
    data: HamPilotUrunSatiri[] | null;
    error: { message: string } | null;
  }>;
}

const MAGAZA_SORGU_PARCA_BOYUTU = 200;

function varsayilanOkuyucuOlustur(): PilotVeritabaniOkuyucu {
  return {
    async magazalariGetir() {
      const { data, error } = await supabase
        .from("stores")
        .select(URETICI_PILOT_MAGAZA_ALANLARI)
        .eq("is_published", true)
        .eq("is_demo", false);
      return {
        data: (data as unknown as HamPilotMagazaSatiri[] | null) ?? null,
        error: error ? { message: error.message } : null,
      };
    },
    async urunleriGetir(magazaKimlikleri: string[]) {
      const tumUrunler: HamPilotUrunSatiri[] = [];
      for (
        let baslangic = 0;
        baslangic < magazaKimlikleri.length;
        baslangic += MAGAZA_SORGU_PARCA_BOYUTU
      ) {
        const dilim = magazaKimlikleri.slice(
          baslangic,
          baslangic + MAGAZA_SORGU_PARCA_BOYUTU,
        );
        const { data, error } = await supabase
          .from("products")
          .select(URETICI_PILOT_URUN_ALANLARI)
          .in("store_id", dilim)
          .eq("is_active", true)
          .eq("is_visible", true);
        if (error) {
          return { data: null, error: { message: error.message } };
        }
        if (Array.isArray(data)) {
          tumUrunler.push(...(data as unknown as HamPilotUrunSatiri[]));
        }
      }
      return { data: tumUrunler, error: null };
    },
  };
}

export async function ureticiPilotSahaOzetiniSorgula(
  okuyucu: PilotVeritabaniOkuyucu = varsayilanOkuyucuOlustur(),
  yapilandirildiMi: boolean = isSupabaseConfigured(),
): Promise<KAnonimSahaOzeti> {
  if (!yapilandirildiMi) {
    return bosSahaOzeti("yapilandirilmadi");
  }

  try {
    const { data: magazaVerisi, error: magazaHatasi } =
      await okuyucu.magazalariGetir();
    if (magazaHatasi || !magazaVerisi) {
      return bosSahaOzeti("baglanti_bekleniyor");
    }

    const gecerliMagazalar = magazaVerisi.filter(gecerliPilotMagazasiMi);
    if (gecerliMagazalar.length === 0) {
      return hesaplaKAnonimSahaOzeti([], []);
    }

    const magazaKimlikleri = [
      ...new Set(gecerliMagazalar.map((satir) => boslukTemizle(satir.id))),
    ];
    const { data: urunVerisi, error: urunHatasi } =
      await okuyucu.urunleriGetir(magazaKimlikleri);
    if (urunHatasi || !urunVerisi) {
      return bosSahaOzeti("baglanti_bekleniyor");
    }

    return hesaplaKAnonimSahaOzeti(gecerliMagazalar, urunVerisi);
  } catch {
    return bosSahaOzeti("baglanti_bekleniyor");
  }
}

const onbellekliUreticiPilotSahaOzeti = unstable_cache(
  async () => ureticiPilotSahaOzetiniSorgula(),
  ["uretici-pilot-saha-ozeti-v1"],
  {
    tags: ["uretici-pilot", "kesfet"],
    revalidate: 300,
  },
);

export async function ureticiPilotSahaOzetiniGetir(): Promise<KAnonimSahaOzeti> {
  if (!isSupabaseConfigured()) {
    return bosSahaOzeti("yapilandirilmadi");
  }
  return onbellekliUreticiPilotSahaOzeti();
}

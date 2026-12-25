import type { SupabaseClient } from "@supabase/supabase-js";
import type { EslesmisFaturaSatiri, KatalogBilgisi } from "@/lib/faturaEslestir";
import { sonucOzeti } from "@/lib/faturaEslestir";
import { durumGecerliMi } from "@/lib/faturaKartDurumu";
import { yonetilenUrunGorseliMi } from "@/lib/productImagePolicy";
import type { DijitalIzAramaDurumu } from "@/lib/faturaIslemKaydi";

export interface SahipDurumu {
  satisFiyati: string;
  stok: string;
  stokOnaylandi: boolean;
  kategoriId: string;
  onayli: boolean;
  esnafGorselleri: string[];
}

export interface KayitliSatir extends EslesmisFaturaSatiri {
  satirId: string;
  gorsel?: string | null;
  sahipDurumu: SahipDurumu | null;
  urunId: string | null;
  birlestirmeAdayi: { id: string; ad: string } | null;
}

export interface KayitliIslem {
  islemKimligi: string;
  durum: string;
  tedarikci: string;
  tedarikciVergiNo: string;
  tedarikciAdres: string;
  tedarikciSite: string;
  belgeAdedi: number | null;
  belgeToplami: number | null;
  belgeUyarisi: string | null;
  belge: {
    belgeTuru: string;
    belgeNo: string;
    belgeTarihi: string | null;
    malBedeli: number | null;
    kdvTutari: number | null;
    indirimTutari: number | null;
    odenecekToplam: number | null;
  };
  satirlar: KayitliSatir[];
  aramaDurumu?: DijitalIzAramaDurumu;
  tedarikciDijitalIz?: Record<string, unknown> | null;
}

export type IslemAsamasi = "hazir" | "okunuyor" | "yarida";

export interface IslemOzeti {
  islemKimligi: string;
  durum: string;
  tedarikci: string;
  olusturma: string;
  satirSayisi: number;
  asama: IslemAsamasi;
  hata: string | null;
}

export function islemAsamasi(
  satirSayisi: number,
  saglayiciDurumu: string | null | undefined,
  googleDurumu?: string | null,
): IslemAsamasi {
  if (satirSayisi > 0) return "hazir";
  if (saglayiciDurumu === "queued" || saglayiciDurumu === "received") return "okunuyor";
  if (googleDurumu === "in_progress" || googleDurumu === "queued") return "okunuyor";
  return "yarida";
}

function sayiVeyaNull(deger: unknown): number | null {
  if (deger === null || deger === undefined || deger === "") return null;
  const n = Number(deger);
  return Number.isFinite(n) ? n : null;
}

function metin(deger: unknown, sinir: number): string {
  return typeof deger === "string" ? deger.slice(0, sinir) : "";
}

export function sahipDurumunuTemizle(ham: unknown): SahipDurumu | null {
  if (!ham || typeof ham !== "object") return null;
  const girdi = ham as Record<string, unknown>;
  const gorseller = Array.isArray(girdi.esnafGorselleri)
    ? girdi.esnafGorselleri
        .filter((adres): adres is string => typeof adres === "string" && adres.startsWith("https://"))
        .map((adres) => adres.slice(0, 500))
        .slice(0, 11)
    : [];
  return {
    satisFiyati: metin(girdi.satisFiyati, 20),
    stok: metin(girdi.stok, 10),
    stokOnaylandi: girdi.stokOnaylandi === true,
    kategoriId: metin(girdi.kategoriId, 64),
    onayli: girdi.onayli === true,
    esnafGorselleri: gorseller,
  };
}

export async function islemiYukle(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
): Promise<KayitliIslem | null> {
  const is = await admin
    .from("invoice_jobs")
    .select(
      "id,status,supplier_name,supplier_tax_id,supplier_address,supplier_site,supplier_trace,document_adet,document_total,document_warning,document_type,document_no,document_date,goods_total,vat_total,discount_total,payable_total,discovery_state",
    )
    .eq("id", islemKimligi)
    .eq("store_id", storeId)
    .maybeSingle();
  if (is.error || !is.data?.id) return null;

  const satirAlanlari =
    "id,line_index,raw_line,model,product_name,barcode,variant_name,size_text,qty,qty_unit,unit_price,line_total,confidence,outcome,brand,warning,catalog_snapshot,conflict_snapshot,owner_state,product_id";
  type SatirSorgusu = { data: Array<Record<string, unknown>> | null; error: unknown };
  let satirlar = (await admin
    .from("invoice_job_lines")
    .select(`${satirAlanlari},merge_candidate_product_id,merge_decision`)
    .eq("job_id", islemKimligi)
    .order("line_index", { ascending: true })) as unknown as SatirSorgusu;
  if (satirlar.error) {
    satirlar = (await admin
      .from("invoice_job_lines")
      .select(satirAlanlari)
      .eq("job_id", islemKimligi)
      .order("line_index", { ascending: true })) as unknown as SatirSorgusu;
  }
  if (satirlar.error || !Array.isArray(satirlar.data)) return null;
  const kayitlar = satirlar.data;

  const adayKimlikleri = [
    ...new Set(
      kayitlar
        .map((kayit) => (kayit.merge_candidate_product_id ? String(kayit.merge_candidate_product_id) : ""))
        .filter(Boolean),
    ),
  ];
  const adayAdlari = new Map<string, string>();
  if (adayKimlikleri.length > 0) {
    const adaylar = await admin.from("products").select("id,name").in("id", adayKimlikleri);
    for (const aday of Array.isArray(adaylar.data) ? adaylar.data : []) {
      adayAdlari.set(String(aday.id), String(aday.name ?? ""));
    }
  }
  const urunGorselleri = new Map<string, string>();
  const urunGorselDizileri = new Map<string, string[]>();
  const urunKimlikleri = [
    ...new Set(
      kayitlar.map((kayit) => (kayit.product_id ? String(kayit.product_id) : "")).filter(Boolean),
    ),
  ];
  if (urunKimlikleri.length > 0) {
    const urunler = await admin
      .from("products")
      .select("id,image_urls")
      .in("id", urunKimlikleri);
    for (const urun of Array.isArray(urunler.data) ? urunler.data : []) {
      const yonetilenler = Array.isArray(urun.image_urls)
        ? urun.image_urls.filter((url): url is string => typeof url === "string" && yonetilenUrunGorseliMi(url))
        : [];
      if (yonetilenler.length > 0) {
        urunGorselleri.set(String(urun.id), yonetilenler[0]);
        urunGorselDizileri.set(String(urun.id), yonetilenler);
      }
    }
  }

  const hamAramaDurumu =
    is.data.discovery_state && typeof is.data.discovery_state === "object"
      ? (is.data.discovery_state as DijitalIzAramaDurumu)
      : undefined;
  const aramaDurumu = hamAramaDurumu?.presetCevabi
    ? {
        ...hamAramaDurumu,
        presetCevabi: {
          ...hamAramaDurumu.presetCevabi,
          belgeEkleri: {},
        },
      }
    : hamAramaDurumu;

  return {
    tedarikciDijitalIz: null,
    aramaDurumu,
    islemKimligi: String(is.data.id),
    durum: String(is.data.status ?? ""),
    tedarikci: "",
    tedarikciVergiNo: "",
    tedarikciAdres: "",
    tedarikciSite: String(is.data.supplier_site ?? ""),
    belgeAdedi: sayiVeyaNull(is.data.document_adet),
    belgeToplami: sayiVeyaNull(is.data.document_total),
    belgeUyarisi: is.data.document_warning ? String(is.data.document_warning) : null,
    belge: {
      belgeTuru: String(is.data.document_type ?? ""),
      belgeNo: "",
      belgeTarihi: null,
      malBedeli: sayiVeyaNull(is.data.goods_total),
      kdvTutari: sayiVeyaNull(is.data.vat_total),
      indirimTutari: null,
      odenecekToplam: sayiVeyaNull(is.data.payable_total),
    },
    satirlar: kayitlar.map((kayit) => ({
      satirId: String(kayit.id),
      gorsel: kayit.product_id ? urunGorselleri.get(String(kayit.product_id)) ?? null : null,
      hamSatir: String(kayit.raw_line ?? ""),
      model: String(kayit.model ?? ""),
      ad: String(kayit.product_name ?? ""),
      barkod: String(kayit.barcode ?? ""),
      varyant: String(kayit.variant_name ?? ""),
      beden: String(kayit.size_text ?? ""),
      marka: String(kayit.brand ?? ""),
      adet: sayiVeyaNull(kayit.qty),
      birim: String(kayit.qty_unit ?? ""),
      alisBirimFiyat: sayiVeyaNull(kayit.unit_price),
      satirToplam: sayiVeyaNull(kayit.line_total),
      guven: sayiVeyaNull(kayit.confidence) ?? 0,
      katalog: (() => {
        const hamKatalog = (kayit.catalog_snapshot as KatalogBilgisi | null) ?? null;
        if (!hamKatalog) return null;
        const pid = kayit.product_id ? String(kayit.product_id) : "";
        const yonetilenListe = pid ? urunGorselDizileri.get(pid) : undefined;
        if (!yonetilenListe || yonetilenListe.length === 0) return hamKatalog;
        return {
          ...hamKatalog,
          gorseller: yonetilenListe,
        };
      })(),
      sonuc: durumGecerliMi(kayit.outcome) ? kayit.outcome : "eksik",
      celiski: (kayit.conflict_snapshot as EslesmisFaturaSatiri["celiski"]) ?? undefined,
      uyari: kayit.warning ? String(kayit.warning) : undefined,
      sahipDurumu: sahipDurumunuTemizle(kayit.owner_state),
      urunId: kayit.product_id ? String(kayit.product_id) : null,
      birlestirmeAdayi:
        !kayit.product_id && kayit.merge_candidate_product_id
          ? {
              id: String(kayit.merge_candidate_product_id),
              ad: adayAdlari.get(String(kayit.merge_candidate_product_id)) ?? "",
            }
          : null,
    })),
  };
}

export function islemYaniti(islem: KayitliIslem): Record<string, unknown> {
  return {
    tamam: true,
    tekrar: true,
    satirlar: islem.satirlar,
    belgeToplami: islem.belgeToplami,
    belgeAdedi: islem.belgeAdedi,
    ...(islem.belgeUyarisi ? { belgeUyarisi: islem.belgeUyarisi } : {}),
    tedarikci: "",
    tedarikciVergiNo: "",
    tedarikciAdres: "",
    tedarikciSite: islem.tedarikciSite,
    tedarikciDijitalIz: null,
    siteDurumu: islem.aramaDurumu?.siteDurumu ?? null,
    katalogEslesmesi: islem.satirlar.filter((satir) => satir.katalog !== null).length,
    sonucOzeti: sonucOzeti(islem.satirlar),
    islemKimligi: islem.islemKimligi,
    aramaSuruyor: islem.aramaDurumu?.sinirDoldu === true,
    belge: {
      ...islem.belge,
      belgeNo: "",
      belgeTarihi: null,
      indirimTutari: null,
    },
    ayniAlisveris: [],
    belgeEkleri: {},
    gruplar: islem.aramaDurumu?.presetCevabi?.gruplar ?? [],
    uyarilar: islem.aramaDurumu?.presetCevabi?.uyarilar ?? [],
  };
}

interface GomuluIs {
  id: string;
  status?: string | null;
  supplier_name?: string | null;
  created_at?: string | null;
  discovery_state?: Record<string, unknown> | null;
  invoice_job_lines?: Array<{ count?: number | null }> | { count?: number | null } | null;
  invoice_provider_runs?:
    | Array<{ state?: string | null; error_code?: string | null }>
    | { state?: string | null; error_code?: string | null }
    | null;
}

const LISTE_SECIMI =
  "id,status,created_at,discovery_state,invoice_job_lines(count),invoice_provider_runs(state,error_code)";

function googleDiscoveryBilgisi(ham: unknown): { durum: string | null; hata: string | null } {
  if (!ham || typeof ham !== "object" || Array.isArray(ham)) {
    return { durum: null, hata: null };
  }
  const kayit = ham as Record<string, unknown>;
  const durum = typeof kayit.googleInteractionStatus === "string" ? kayit.googleInteractionStatus : null;
  const hata = typeof kayit.googleInteractionError === "string" ? kayit.googleInteractionError : null;
  return { durum, hata };
}

export function gomuluIslemOzeti(kayit: GomuluIs): IslemOzeti {
  const satir = Array.isArray(kayit.invoice_job_lines)
    ? kayit.invoice_job_lines[0]
    : kayit.invoice_job_lines;
  const kosu = Array.isArray(kayit.invoice_provider_runs)
    ? kayit.invoice_provider_runs[0]
    : kayit.invoice_provider_runs;
  const satirSayisi = Number(satir?.count ?? 0);
  const google = googleDiscoveryBilgisi(kayit.discovery_state);
  return {
    islemKimligi: String(kayit.id),
    durum: String(kayit.status ?? ""),
    tedarikci: "",
    olusturma: String(kayit.created_at ?? ""),
    satirSayisi,
    asama: islemAsamasi(satirSayisi, kosu?.state ?? null, google.durum),
    hata: kosu?.error_code ?? google.hata,
  };
}

export async function islemleriListele(
  admin: SupabaseClient,
  storeId: string,
): Promise<IslemOzeti[]> {
  const gomulu = await admin
    .from("invoice_jobs")
    .select(LISTE_SECIMI)
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (!gomulu.error && Array.isArray(gomulu.data)) {
    return (gomulu.data as unknown as GomuluIs[]).map(gomuluIslemOzeti);
  }

  const isler = await admin
    .from("invoice_jobs")
    .select("id,status,created_at,discovery_state")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(20);
  const kayitlar = Array.isArray(isler.data) ? isler.data : [];
  if (!kayitlar.length) return [];

  const kimlikler = kayitlar.map((kayit) => String(kayit.id));
  const [satirlarSonucu, kosularSonucu] = await Promise.all([
    admin.from("invoice_job_lines").select("job_id").in("job_id", kimlikler),
    admin.from("invoice_provider_runs").select("job_id,state,error_code").in("job_id", kimlikler),
  ]);

  const satirSayilari = new Map<string, number>();
  for (const satir of Array.isArray(satirlarSonucu.data) ? satirlarSonucu.data : []) {
    const anahtar = String(satir.job_id);
    satirSayilari.set(anahtar, (satirSayilari.get(anahtar) ?? 0) + 1);
  }
  const kosular = new Map<string, { state: string; error_code: string | null }>();
  for (const kosu of Array.isArray(kosularSonucu.data) ? kosularSonucu.data : []) {
    kosular.set(String(kosu.job_id), {
      state: String(kosu.state ?? ""),
      error_code: kosu.error_code ? String(kosu.error_code) : null,
    });
  }

  return kayitlar.map((kayit) => {
    const islemKimligi = String(kayit.id);
    const satirSayisi = satirSayilari.get(islemKimligi) ?? 0;
    const kosu = kosular.get(islemKimligi);
    const google = googleDiscoveryBilgisi((kayit as { discovery_state?: unknown }).discovery_state);
    return {
      islemKimligi,
      durum: String(kayit.status ?? ""),
      tedarikci: "",
      olusturma: String(kayit.created_at ?? ""),
      satirSayisi,
      asama: islemAsamasi(satirSayisi, kosu?.state, google.durum),
      hata: kosu?.error_code ?? google.hata,
    };
  });
}

export async function urundenIslemBul(
  admin: SupabaseClient,
  storeId: string,
  urunId: string,
): Promise<string | null> {
  const satir = await admin
    .from("invoice_job_lines")
    .select("job_id")
    .eq("product_id", urunId)
    .limit(1)
    .maybeSingle();
  const islemKimligi = satir.data?.job_id ? String(satir.data.job_id) : "";
  if (!islemKimligi) return null;

  const is = await admin
    .from("invoice_jobs")
    .select("id")
    .eq("id", islemKimligi)
    .eq("store_id", storeId)
    .maybeSingle();
  return is.data?.id ? String(is.data.id) : null;
}

export async function parmakIzindenIslemBul(
  admin: SupabaseClient,
  storeId: string,
  parmakIzi: string,
): Promise<string | null> {
  const is = await admin
    .from("invoice_jobs")
    .select("id")
    .eq("store_id", storeId)
    .eq("document_fingerprint", parmakIzi)
    .eq("ingest_complete", true)
    .maybeSingle();
  if (is.error || !is.data?.id) return null;
  const say = await admin
    .from("invoice_job_lines")
    .select("id", { count: "exact", head: true })
    .eq("job_id", is.data.id);
  return (say.count ?? 0) > 0 ? String(is.data.id) : null;
}

export async function basarisizYarimIslemBul(
  admin: SupabaseClient,
  storeId: string,
  parmakIzi: string,
): Promise<string | null> {
  if (typeof admin.from !== "function") return null;
  const ilk = admin
    .from("invoice_jobs")
    .select("id, discovery_state")
    .eq("store_id", storeId) as unknown as {
    eq?: (col: string, val: unknown) => {
      eq?: (col: string, val: unknown) => {
        maybeSingle?: () => Promise<{ data?: { id?: unknown; discovery_state?: unknown } | null; error?: unknown }>;
      };
    };
  };
  if (typeof ilk?.eq !== "function") return null;
  const ikinci = ilk.eq("document_fingerprint", parmakIzi);
  if (typeof ikinci?.eq !== "function") return null;
  const ucuncu = ikinci.eq("ingest_complete", false);
  if (typeof ucuncu?.maybeSingle !== "function") return null;
  const { data: yarim, error } = await ucuncu.maybeSingle();
  if (error || !yarim?.id) return null;
  const discovery =
    yarim.discovery_state && typeof yarim.discovery_state === "object" && !Array.isArray(yarim.discovery_state)
      ? (yarim.discovery_state as Record<string, unknown>)
      : null;
  if (discovery?.googleInteractionStatus === "failed") {
    return String(yarim.id);
  }
  const runIlk = admin
    .from("invoice_provider_runs")
    .select("state")
    .eq("store_id", storeId) as unknown as {
    eq?: (col: string, val: unknown) => {
      maybeSingle?: () => Promise<{ data?: { state?: unknown } | null }>;
    };
  };
  if (typeof runIlk?.eq !== "function") return null;
  const runIkinci = runIlk.eq("job_id", yarim.id);
  if (typeof runIkinci?.maybeSingle !== "function") return null;
  const { data: run } = await runIkinci.maybeSingle();
  return run?.state === "failed" ? String(yarim.id) : null;
}

function kirpmaBelgeUyarisiMi(belgeUyarisi: string, aramaDurumu: unknown): boolean {
  const durum = aramaDurumu as { kirpilanSatirSayisi?: unknown } | undefined;
  if (typeof durum?.kirpilanSatirSayisi === "number" && durum.kirpilanSatirSayisi > 0) {
    return true;
  }
  return /satır hakkı kapsamında/.test(belgeUyarisi) && /satır için paket yükseltebilir/.test(belgeUyarisi);
}

export function oncekiIslemSaglikliMi(onceki: KayitliIslem): boolean {
  if (!onceki.satirlar.length) return false;
  if (onceki.belgeUyarisi?.trim()) {
    if (!kirpmaBelgeUyarisiMi(onceki.belgeUyarisi, onceki.aramaDurumu)) return false;
  }
  if (typeof onceki.belgeAdedi === "number" && onceki.belgeAdedi > 0) {
    const toplamAdet = onceki.satirlar.reduce((toplam, satir) => toplam + (satir.adet ?? 0), 0);
    if (toplamAdet !== onceki.belgeAdedi) return false;
  }
  if (onceki.aramaDurumu?.sinirDoldu === true) return false;
  if (onceki.satirlar.some((satir) => satir.sonuc === "iz-yok" || !satir.katalog?.kaynak?.trim())) {
    return false;
  }
  if (
    onceki.aramaDurumu !== undefined &&
    onceki.satirlar.some(
      (satir) =>
        !satir.gorsel &&
        !(satir.katalog?.gorseller?.length) &&
        !(satir.katalog?.gorselAdaylari?.length),
    )
  ) {
    return false;
  }
  return true;
}

export async function oncekiSahipMudahalesiVarMi(
  admin: SupabaseClient,
  storeId: string,
  onceki: KayitliIslem,
): Promise<boolean> {
  if (
    onceki.satirlar.some(
      (satir) =>
        satir.sahipDurumu?.onayli === true ||
        Boolean(satir.sahipDurumu?.satisFiyati?.trim()) ||
        (satir.sahipDurumu?.esnafGorselleri?.length ?? 0) > 0,
    )
  ) {
    return true;
  }
  const urunIdleri = [
    ...new Set(
      onceki.satirlar
        .map((satir) => satir.urunId)
        .filter((id): id is string => typeof id === "string" && id.trim().length > 0),
    ),
  ];
  if (!urunIdleri.length) return false;
  const { data } = await admin
    .from("products")
    .select("id")
    .eq("store_id", storeId)
    .in("id", urunIdleri)
    .eq("is_visible", true)
    .limit(1);
  return Array.isArray(data) && data.length > 0;
}

export async function hataliOncekiIslemiSifirla(
  admin: SupabaseClient,
  storeId: string,
  onceki: KayitliIslem,
): Promise<void> {
  const taslakUrunIdleri = [
    ...new Set(
      onceki.satirlar
        .map((satir) => satir.urunId)
        .filter((id): id is string => typeof id === "string" && id.trim().length > 0),
    ),
  ];
  if (taslakUrunIdleri.length > 0) {
    const { error: urunSilmeHatasi } = await admin
      .from("products")
      .delete()
      .eq("store_id", storeId)
      .in("id", taslakUrunIdleri)
      .eq("is_visible", false);
    if (urunSilmeHatasi) {
      throw new Error("ONCEKI_TASLAK_SILINEMEDI");
    }
  }
  const { error: isSilmeHatasi } = await admin
    .from("invoice_jobs")
    .delete()
    .eq("id", onceki.islemKimligi)
    .eq("store_id", storeId);
  if (isSilmeHatasi) {
    throw new Error("ONCEKI_ISLEM_SILINEMEDI");
  }
}

const RPC_UST_SINIR = 100;

export type SahipDurumuKayitSonucu =
  | { durum: "tamam"; kaydedilen: number }
  | { durum: "bulunamadi" }
  | { durum: "gecersiz"; sebep: string }
  | { durum: "hata"; kaydedilen: number; toplam: number };

const BULUNAMADI_HATALARI = new Set(["FATURA_ISLEMI_BULUNAMADI", "FATURA_SATIRI_BULUNAMADI"]);
const GECERSIZ_HATALARI = new Set([
  "FATURA_SATIRLARI_GECERSIZ",
  "FATURA_SATIR_SAYISI_GECERSIZ",
  "FATURA_SATIRLARI_TEKRARLI",
  "FATURA_SAHIP_DURUMU_GECERSIZ",
]);

export async function sahipDurumlariniKaydet(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
  guncellemeler: Array<{ satirSirasi: number; sahipDurumu: SahipDurumu }>,
): Promise<SahipDurumuKayitSonucu> {
  const toplam = guncellemeler.length;
  const gorulen = new Set<number>();
  for (const guncelleme of guncellemeler) {
    if (
      !Number.isInteger(guncelleme.satirSirasi) ||
      guncelleme.satirSirasi < 0 ||
      gorulen.has(guncelleme.satirSirasi)
    ) {
      return { durum: "gecersiz", sebep: "Satır sırası geçersiz ya da yineleniyor." };
    }
    gorulen.add(guncelleme.satirSirasi);
  }
  let kaydedilen = 0;
  for (let baslangic = 0; baslangic < toplam; baslangic += RPC_UST_SINIR) {
    const parca = guncellemeler.slice(baslangic, baslangic + RPC_UST_SINIR);
    const { data, error } = await admin.rpc("save_invoice_owner_state", {
      p_store_id: storeId,
      p_job_id: islemKimligi,
      p_updates: parca,
    });
    if (error) {
      const kod = String(error.message ?? error.code ?? "RPC_HATASI");
      if (BULUNAMADI_HATALARI.has(kod)) return { durum: "bulunamadi" };
      if (GECERSIZ_HATALARI.has(kod)) {
        return { durum: "gecersiz", sebep: "Satır bilgisi sunucuda reddedildi." };
      }
      console.error("[fatura-islem] sahip durumu dilimi kaydedilemedi", {
        baslangic,
        uzunluk: parca.length,
        kaydedilen,
        toplam,
        kod,
      });
      return { durum: "hata", kaydedilen, toplam };
    }
    const dilimKaydedilen = typeof data?.kaydedilen === "number" ? data.kaydedilen : 0;
    if (data?.success !== true || dilimKaydedilen !== parca.length) {
      const toplamKaydedilen = kaydedilen + dilimKaydedilen;
      if (toplamKaydedilen === 0) return { durum: "bulunamadi" };
      console.error("[fatura-islem] sahip durumu dilimi eksik kaydedildi", {
        baslangic,
        uzunluk: parca.length,
        kaydedilen: toplamKaydedilen,
        toplam,
      });
      return { durum: "hata", kaydedilen: toplamKaydedilen, toplam };
    }
    kaydedilen += parca.length;
  }
  return { durum: "tamam", kaydedilen };
}

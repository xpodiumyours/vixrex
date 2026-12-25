import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import {
  aiKullanimOzetleriniBirlestir,
  aiKullanimTelemetrisiniKaydet,
  interactionKullanimParcasiniCoz,
  type AiKullanimParcasi,
} from "@/lib/aiKullanimTelemetri";
import { geminiPrizAnahtari } from "@/lib/faturaPrizAyarlari";
import { kural32GizliMetinMi } from "@/lib/productCardPresentation";
import { literalKacislariMetneDonustur } from "@/lib/sanitize";
import { buildSiteUrl } from "@/lib/siteUrl";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  abartiVeyaSismeIhlaliVarMi,
  yasakAsistanTerimiVarMi,
} from "@/lib/vixrexAsistanKalkan";
import {
  asistanGirdisiniKural32Temizle,
  googleAsistanInteractionMetniniCikar,
  googleAsistanIstemcisiOlustur,
  jsonCiktisiniCoz,
  maskeliAsistanHatasi,
} from "@/lib/vixrexAsistanPriz";

type AdminClient = ReturnType<typeof getSupabaseAdmin>;

export interface UreticiItibarOpsiyonlari {
  fetcher?: typeof fetch;
  admin?: AdminClient;
  storeId?: string;
}

export interface UreticiItibarSenkronSonucu {
  guncellendi: boolean;
  sonuc: UreticiKurumsalItibarSonucu;
}

export interface UreticiItibarGirdisi {
  markaAdi: string;
  markaSlug: string;
  resmiSiteUrl: string | null;
  magazaSayisi: number;
  ilceSayisi: number;
  urunSayisi: number;
  ilceDagilimi: Array<{
    ilceAdi: string;
    ilAdi: string | null;
    magazaSayisi: number;
    urunSayisi: number;
  }>;
  satisNoktalari: Array<{
    magazaAdi: string;
    ilceAdi: string | null;
    ilAdi: string | null;
    acikAdres: string | null;
    urunSayisi: number;
  }>;
  urunAdlari: string[];
}

export interface UreticiItibarSssMaddesi {
  question: string;
  answer: string;
}

export interface UreticiSayisalGercekler {
  magazaSayisi: number;
  ilceSayisi: number;
  urunSayisi: number;
  ornekUrunler: string[];
  ornekIlceler: string[];
}

export interface UreticiItibarSchemaAlanlari {
  brand: {
    "@type": "Brand";
    name: string;
    url: string;
    sameAs?: string[];
    description?: string;
  };
  organization: {
    "@type": "Organization";
    name: string;
    url?: string;
    sameAs?: string[];
    areaServed: string[];
    numberOfLocations: number;
  };
}

export interface UreticiKurumsalItibarSonucu {
  kaynak: "ai_dogrulanmis" | "sayisal_gercek";
  kurumsalOzet: string | null;
  sayisalGercekler: UreticiSayisalGercekler;
  sssMaddeleri: UreticiItibarSssMaddesi[];
  schemaAlanlari: UreticiItibarSchemaAlanlari;
}

export const URETICI_KURUMSAL_ITIBAR_SEMASI = {
  type: "object",
  additionalProperties: false,
  required: ["kurumsal_ozet", "sss_maddeleri"],
  properties: {
    kurumsal_ozet: {
      type: "string",
      description:
        "120 ile 420 karakter arası nesnel Türkçe marka özeti. Yalnızca doğrulanmış ürün çeşitleri, fiziksel satış noktası sayısı ve ilçe dağılımı kanıtına dayanır. Övgü sıfatı, uydurma tarihçe, liderlik iddiası, kargo veya online ödeme sözü içeremez.",
    },
    sss_maddeleri: {
      type: "array",
      minItems: 2,
      maxItems: 4,
      description:
        "2 ile 4 arası doğrulanmış fiziksel tedarik SSS maddesi. Müşterinin bu markanın ürünlerini hangi ilçe ve açık adresli fiziksel mağazalarda yerinde görüp teslim alabileceğini açıklar.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "answer"],
        properties: {
          question: {
            type: "string",
            description: "15 ile 130 karakter arası nesnel Türkçe soru.",
          },
          answer: {
            type: "string",
            description:
              "40 ile 320 karakter arası doğrulanmış ilçe, mağaza ve ürün kanıtına dayalı yanıt.",
          },
        },
      },
    },
  },
} as const;

const ITIBAR_TTL_MS = 15 * 60 * 1000;
const ITIBAR_ZAMAN_SINIRI_MS = 25_000;
const SILME_ZAMAN_SINIRI_MS = 8_000;
const GENEL_SAATLIK_LIMIT = 30;
const AUDIT_ACTION = "brand_reputation_summary";
const AUDIT_TARGET_TYPE = "brand_reputation";
const TELEMETRY_ACTION = "ai_marka_itibar_kullanim";
const E_TICARET_IDDIA_RE =
  /\b(?:kargo\s+ile|ucretsiz\s+kargo|kapida\s+odeme|online\s+odeme|sepete\s+ekle|kredi\s+kartina\s+taksit)\b/i;

export function markaItibarAktifMi(): boolean {
  return process.env.VIXREX_MARKA_ITIBAR_AKTIF?.trim() !== "0";
}

export function markaItibarGunlukLimiti(): number {
  const ham = Number((process.env.VIXREX_MARKA_ITIBAR_GUNLUK_LIMIT ?? "").trim());
  return Number.isFinite(ham) && ham >= 1 ? Math.trunc(ham) : 2;
}

const itibarOnbellegi = new Map<
  string,
  { parmakIzi: string; zamanMs: number; sonuc: UreticiKurumsalItibarSonucu }
>();

export function ureticiItibarOnbelleginiTemizle(): void {
  itibarOnbellegi.clear();
}

function guvenliSupabaseAdmin(admin?: AdminClient): AdminClient | null {
  if (admin) return admin;
  try {
    return getSupabaseAdmin();
  } catch {
    return null;
  }
}

function modelSec(): string {
  return (
    (process.env.GEMINI_VITRIN_SEO_MODEL || "").trim() ||
    (process.env.GEMINI_ASISTAN_MODEL || "").trim() ||
    "gemini-4-hydrogen"
  );
}

function temizMetin(deger: unknown): string {
  if (typeof deger !== "string") return "";
  return literalKacislariMetneDonustur(deger).trim().replace(/\s+/g, " ");
}

function guvenliIfade(deger: unknown): string {
  const temiz = temizMetin(deger);
  if (!temiz) return "";
  const kuralTemiz = asistanGirdisiniKural32Temizle(temiz);
  if (!kuralTemiz || kuralTemiz !== temiz || kural32GizliMetinMi(kuralTemiz)) {
    return "";
  }
  return kuralTemiz;
}

function yapayZekaVeSismeIhlaliVarMi(
  metin: string,
  izinliIfadeler: readonly string[],
): boolean {
  if (!metin) return true;
  if (kural32GizliMetinMi(metin)) return true;
  if (asistanGirdisiniKural32Temizle(metin) !== metin) return true;
  if (yasakAsistanTerimiVarMi(metin, izinliIfadeler)) return true;
  if (abartiVeyaSismeIhlaliVarMi(metin, izinliIfadeler)) return true;
  if (E_TICARET_IDDIA_RE.test(metin)) return true;
  return /\b(?:otomatik|yapay\s*zeka|ai|gemini|llm|bot)\b/i.test(metin);
}

function parmakIziHesapla(girdi: UreticiItibarGirdisi): string {
  const kanonik = {
    markaAdi: girdi.markaAdi,
    markaSlug: girdi.markaSlug,
    resmiSiteUrl: girdi.resmiSiteUrl,
    magazaSayisi: girdi.magazaSayisi,
    ilceSayisi: girdi.ilceSayisi,
    urunSayisi: girdi.urunSayisi,
    ilceDagilimi: [...girdi.ilceDagilimi]
      .map((i) => `${i.ilceAdi}|${i.ilAdi ?? ""}|${i.magazaSayisi}|${i.urunSayisi}`)
      .sort(),
    satisNoktalari: [...girdi.satisNoktalari]
      .map((s) => `${s.magazaAdi}|${s.acikAdres ?? ""}|${s.urunSayisi}`)
      .sort(),
    urunAdlari: [...girdi.urunAdlari].sort(),
  };
  return createHash("sha256").update(JSON.stringify(kanonik)).digest("hex");
}

function sayisalGercekleriOlustur(
  girdi: UreticiItibarGirdisi,
): UreticiSayisalGercekler {
  const ornekUrunler = Array.from(
    new Set(girdi.urunAdlari.map((u) => guvenliIfade(u)).filter(Boolean)),
  ).slice(0, 8);
  const ornekIlceler = Array.from(
    new Set(
      girdi.ilceDagilimi
        .map((i) => {
          const ilce = guvenliIfade(i.ilceAdi);
          const il = guvenliIfade(i.ilAdi);
          if (!ilce) return "";
          return il ? `${ilce}, ${il}` : ilce;
        })
        .filter(Boolean),
    ),
  ).slice(0, 8);

  return {
    magazaSayisi: Math.max(0, Math.trunc(girdi.magazaSayisi)),
    ilceSayisi: Math.max(0, Math.trunc(girdi.ilceSayisi)),
    urunSayisi: Math.max(0, Math.trunc(girdi.urunSayisi)),
    ornekUrunler,
    ornekIlceler,
  };
}

function schemaAlanlariniOlustur(
  girdi: UreticiItibarGirdisi,
  sayisalGercekler: UreticiSayisalGercekler,
  kurumsalOzet: string | null,
): UreticiItibarSchemaAlanlari {
  const sayfaUrl = buildSiteUrl(`/marka/${girdi.markaSlug}`);
  return {
    brand: {
      "@type": "Brand",
      name: girdi.markaAdi,
      url: sayfaUrl,
      ...(girdi.resmiSiteUrl ? { sameAs: [girdi.resmiSiteUrl] } : {}),
      ...(kurumsalOzet ? { description: kurumsalOzet } : {}),
    },
    organization: {
      "@type": "Organization",
      name: girdi.markaAdi,
      ...(girdi.resmiSiteUrl
        ? { url: girdi.resmiSiteUrl, sameAs: [girdi.resmiSiteUrl] }
        : {}),
      areaServed: sayisalGercekler.ornekIlceler,
      numberOfLocations: sayisalGercekler.magazaSayisi,
    },
  };
}

function fallbackSonuc(girdi: UreticiItibarGirdisi): UreticiKurumsalItibarSonucu {
  const sayisalGercekler = sayisalGercekleriOlustur(girdi);
  return {
    kaynak: "sayisal_gercek",
    kurumsalOzet: null,
    sayisalGercekler,
    sssMaddeleri: [],
    schemaAlanlari: schemaAlanlariniOlustur(girdi, sayisalGercekler, null),
  };
}

function sistemTalimatiOlustur(): string {
  return [
    "Sen doğrulanmış fiziksel mağaza stoklarına göre nesnel üretici marka bilgi özeti hazırlayan editörsün.",
    "KESİN SIFIR ŞİŞİRME KURALI: 'Türkiye\\'nin lideri', 'eşsiz', 'mükemmel', 'üstün kaliteli', 'sektörün öncüsü', 'rakipsiz', 'benzersiz', 'en iyi', 'kusursuz', 'efsanevi' gibi övgü sıfatları ve pazarlama şişirmesi KESİNLİKLE YASAKTIR.",
    "UYDURMA TARİHÇE YASAĞI: Kuruluş yılı ('1985 yılından beri', '20 yıllık tecrübe'), ödül, küresel sıralama, kargo veya online ödeme iddiası kesinlikle yazma.",
    "GÖRÜNMEZ TEKNOLOJİ KURALI: 'yapay zeka', 'AI', 'bot', 'Gemini', 'otomatik' veya 'LLM' kelimeleri geçemez.",
    "KURAL 32 TİCARİ SIR KALKANI: Toptancı, tedarikçi, alış fiyatı, iskonto, VKN, TCKN, IBAN, ETTN veya fatura numarası kesinlikle yazılamaz.",
    "YALNIZ VERİLEN KANIT: Sadece bağlamda verilen ürün adları, doğrulanmış satış noktası sayısı, il/ilçe dağılımı ve açık sokak adresli mağaza bilgilerini nesnel ve sade Türkçe ile özetle.",
  ].join("\n");
}

function girdiTemizle(girdi: UreticiItibarGirdisi): UreticiItibarGirdisi | null {
  const markaAdi = guvenliIfade(girdi.markaAdi);
  const markaSlug = temizMetin(girdi.markaSlug);
  if (!markaAdi || !markaSlug || girdi.urunSayisi <= 0 || girdi.magazaSayisi <= 0) {
    return null;
  }
  return {
    ...girdi,
    markaAdi,
    markaSlug,
    urunAdlari: girdi.urunAdlari.map((u) => guvenliIfade(u)).filter(Boolean),
    satisNoktalari: girdi.satisNoktalari.slice(0, 12).map((s) => ({
      magazaAdi: guvenliIfade(s.magazaAdi),
      ilceAdi: s.ilceAdi ? guvenliIfade(s.ilceAdi) || null : null,
      ilAdi: s.ilAdi ? guvenliIfade(s.ilAdi) || null : null,
      acikAdres: s.acikAdres ? guvenliIfade(s.acikAdres) || null : null,
      urunSayisi: s.urunSayisi,
    })),
  };
}

function izinliIfadelerListesi(
  girdi: UreticiItibarGirdisi,
  sayisalGercekler: UreticiSayisalGercekler,
): string[] {
  return [
    girdi.markaAdi,
    ...sayisalGercekler.ornekUrunler,
    ...girdi.satisNoktalari.map((s) => s.magazaAdi).filter(Boolean),
  ];
}

function gecerliOzetCoz(deger: unknown, izinliIfadeler: readonly string[]): string | null {
  const adayOzet = temizMetin(deger);
  if (
    adayOzet.length >= 60 &&
    adayOzet.length <= 500 &&
    !yapayZekaVeSismeIhlaliVarMi(adayOzet, izinliIfadeler)
  ) {
    return adayOzet;
  }
  return null;
}

function gecerliSssListesiCoz(
  deger: unknown,
  izinliIfadeler: readonly string[],
): UreticiItibarSssMaddesi[] {
  const sssMaddeleri: UreticiItibarSssMaddesi[] = [];
  if (!Array.isArray(deger)) return sssMaddeleri;
  for (const hamSss of deger.slice(0, 4)) {
    if (!hamSss || typeof hamSss !== "object") continue;
    const kayit = hamSss as Record<string, unknown>;
    const question = temizMetin(kayit.question);
    const answer = temizMetin(kayit.answer);
    if (
      question.length < 15 ||
      question.length > 150 ||
      answer.length < 40 ||
      answer.length > 400
    ) {
      continue;
    }
    if (
      yapayZekaVeSismeIhlaliVarMi(question, izinliIfadeler) ||
      yapayZekaVeSismeIhlaliVarMi(answer, izinliIfadeler)
    ) {
      continue;
    }
    sssMaddeleri.push({ question, answer });
  }
  return sssMaddeleri;
}

function tazeSonucOlustur(
  girdi: UreticiItibarGirdisi,
  sayisalGercekler: UreticiSayisalGercekler,
  kurumsalOzet: string | null,
  sssMaddeleri: UreticiItibarSssMaddesi[],
): UreticiKurumsalItibarSonucu {
  return {
    kaynak: "ai_dogrulanmis",
    kurumsalOzet,
    sayisalGercekler,
    sssMaddeleri,
    schemaAlanlari: schemaAlanlariniOlustur(girdi, sayisalGercekler, kurumsalOzet),
  };
}

interface KayitliAuditOzeti {
  id: string | null;
  parmakIzi: string | null;
  kurumsalOzet: string | null;
  sssMaddeleri: UreticiItibarSssMaddesi[];
}

async function auditLogsKaydiniOku(
  admin: AdminClient,
  markaSlug: string,
  izinliIfadeler: readonly string[],
): Promise<KayitliAuditOzeti | null> {
  try {
    let sorgu = admin
      .from("audit_logs")
      .select("id, new_value, created_at")
      .eq("action", AUDIT_ACTION)
      .eq("target_type", AUDIT_TARGET_TYPE)
      .eq("target_id", markaSlug) as unknown as {
      order?: (col: string, opts: { ascending: boolean }) => unknown;
      limit?: (n: number) => unknown;
      maybeSingle?: () => Promise<{ data?: unknown; error?: unknown }>;
    };
    if (typeof sorgu.order === "function") {
      sorgu = sorgu.order("created_at", { ascending: false }) as typeof sorgu;
    }
    if (typeof sorgu.limit === "function") {
      sorgu = sorgu.limit(1) as typeof sorgu;
    }
    if (typeof sorgu.maybeSingle !== "function") return null;
    const { data, error } = await sorgu.maybeSingle();
    if (error || !data || typeof data !== "object") return null;
    const kayit = data as { id?: unknown; new_value?: unknown };
    const newValue =
      kayit.new_value && typeof kayit.new_value === "object" && !Array.isArray(kayit.new_value)
        ? (kayit.new_value as Record<string, unknown>)
        : null;
    if (!newValue) return null;
    const kurumsalOzet = gecerliOzetCoz(newValue.kurumsalOzet, izinliIfadeler);
    const sssMaddeleri = gecerliSssListesiCoz(newValue.sssMaddeleri, izinliIfadeler);
    if (!kurumsalOzet && sssMaddeleri.length === 0) return null;
    return {
      id: typeof kayit.id === "string" && kayit.id.trim() ? kayit.id.trim() : null,
      parmakIzi: typeof newValue.parmakIzi === "string" ? newValue.parmakIzi.trim() || null : null,
      kurumsalOzet,
      sssMaddeleri,
    };
  } catch (hata) {
    console.error("[ureticiKurumsalItibarPriz] audit_logs okuma hatasi:", maskeliAsistanHatasi(hata));
    return null;
  }
}

async function auditLogsKaydiniYaz(
  admin: AdminClient,
  params: {
    mevcutId: string | null;
    markaSlug: string;
    parmakIzi: string;
    kurumsalOzet: string | null;
    sssMaddeleri: UreticiItibarSssMaddesi[];
  },
): Promise<boolean> {
  try {
    const newValue = {
      parmakIzi: params.parmakIzi,
      kurumsalOzet: params.kurumsalOzet,
      sssMaddeleri: params.sssMaddeleri,
      uretilmeZamani: new Date().toISOString(),
    };
    if (params.mevcutId) {
      const { error } = await admin
        .from("audit_logs")
        .update({ new_value: newValue, user_id: null })
        .eq("id", params.mevcutId);
      if (error) {
        console.error("[ureticiKurumsalItibarPriz] audit_logs guncellenemedi:", maskeliAsistanHatasi(error));
        return false;
      }
      return true;
    }
    const { error } = await admin.from("audit_logs").insert({
      action: AUDIT_ACTION,
      target_type: AUDIT_TARGET_TYPE,
      target_id: params.markaSlug,
      user_id: null,
      new_value: newValue,
    });
    if (error) {
      console.error("[ureticiKurumsalItibarPriz] audit_logs eklenemedi:", maskeliAsistanHatasi(error));
      return false;
    }
    return true;
  } catch (hata) {
    console.error("[ureticiKurumsalItibarPriz] audit_logs yazma hatasi:", maskeliAsistanHatasi(hata));
    return false;
  }
}

async function kotaTuket(
  admin: AdminClient,
  clientKey: string,
  maks: number,
  pencereSaniye: number,
): Promise<boolean> {
  try {
    const { data, error } = await admin.rpc("consume_assistant_request", {
      p_client_key: clientKey,
      p_max_requests: maks,
      p_window_seconds: pencereSaniye,
    });
    if (error) {
      console.error("[ureticiKurumsalItibarPriz] kota tuketilemedi:", maskeliAsistanHatasi(error));
      return false;
    }
    const satir = Array.isArray(data) ? data[0] : data;
    return Boolean(satir && typeof satir === "object" && (satir as { allowed?: unknown }).allowed === true);
  } catch (hata) {
    console.error("[ureticiKurumsalItibarPriz] kota tuketim hatasi:", maskeliAsistanHatasi(hata));
    return false;
  }
}

async function kotaIadeEt(
  admin: AdminClient,
  scope: string,
  pencereSaniye: number,
): Promise<void> {
  try {
    const { error } = await admin.rpc("refund_assistant_request", {
      p_scope: scope,
      p_key: "",
      p_window_seconds: pencereSaniye,
    });
    if (error) {
      console.error("[ureticiKurumsalItibarPriz] kota iade edilemedi:", maskeliAsistanHatasi(error));
    }
  } catch (hata) {
    console.error("[ureticiKurumsalItibarPriz] kota iade hatasi:", maskeliAsistanHatasi(hata));
  }
}

async function kayitliAuditOzetiniOkuCached(
  markaSlug: string,
  izinliIfadeler: readonly string[],
): Promise<KayitliAuditOzeti | null> {
  const oku = unstable_cache(
    async () => {
      const admin = guvenliSupabaseAdmin();
      if (!admin) return null;
      return auditLogsKaydiniOku(admin, markaSlug, izinliIfadeler);
    },
    ["marka-itibar-kayit", markaSlug],
    { tags: ["marka-dizini", `marka-itibar-${markaSlug}`], revalidate: 900 },
  );
  return oku();
}

export async function ureticiKurumsalItibarKayitliOku(
  girdi: UreticiItibarGirdisi,
  opsiyonlar?: { admin?: AdminClient },
): Promise<UreticiKurumsalItibarSonucu> {
  const temizGirdi = girdiTemizle(girdi);
  if (!temizGirdi) return fallbackSonuc(girdi);

  const sayisalGercekler = sayisalGercekleriOlustur(temizGirdi);
  const onbellek = itibarOnbellegi.get(temizGirdi.markaSlug);
  if (
    onbellek &&
    onbellek.sonuc.kaynak === "ai_dogrulanmis" &&
    Date.now() - onbellek.zamanMs < ITIBAR_TTL_MS
  ) {
    return tazeSonucOlustur(
      temizGirdi,
      sayisalGercekler,
      onbellek.sonuc.kurumsalOzet,
      onbellek.sonuc.sssMaddeleri,
    );
  }

  const izinliIfadeler = izinliIfadelerListesi(temizGirdi, sayisalGercekler);
  const dbKayit = opsiyonlar?.admin
    ? await auditLogsKaydiniOku(opsiyonlar.admin, temizGirdi.markaSlug, izinliIfadeler)
    : await kayitliAuditOzetiniOkuCached(temizGirdi.markaSlug, izinliIfadeler);
  if (dbKayit) {
    const sonuc = tazeSonucOlustur(
      temizGirdi,
      sayisalGercekler,
      dbKayit.kurumsalOzet,
      dbKayit.sssMaddeleri,
    );
    itibarOnbellegi.set(temizGirdi.markaSlug, {
      parmakIzi: dbKayit.parmakIzi ?? parmakIziHesapla(temizGirdi),
      zamanMs: Date.now(),
      sonuc,
    });
    return sonuc;
  }

  return fallbackSonuc(temizGirdi);
}

async function ureticiKurumsalItibarCalistir(
  girdi: UreticiItibarGirdisi,
  opsiyonlar?: UreticiItibarOpsiyonlari,
): Promise<UreticiItibarSenkronSonucu> {
  if (!markaItibarAktifMi()) {
    return { guncellendi: false, sonuc: fallbackSonuc(girdi) };
  }

  const temizGirdi = girdiTemizle(girdi);
  if (!temizGirdi) {
    return { guncellendi: false, sonuc: fallbackSonuc(girdi) };
  }

  const parmakIzi = parmakIziHesapla(temizGirdi);
  const sayisalGercekler = sayisalGercekleriOlustur(temizGirdi);
  const izinliIfadeler = izinliIfadelerListesi(temizGirdi, sayisalGercekler);
  const hariciFetcherVar = Boolean(opsiyonlar?.fetcher);

  if (!hariciFetcherVar) {
    const onbellek = itibarOnbellegi.get(temizGirdi.markaSlug);
    if (
      onbellek &&
      onbellek.parmakIzi === parmakIzi &&
      Date.now() - onbellek.zamanMs < ITIBAR_TTL_MS
    ) {
      return { guncellendi: false, sonuc: onbellek.sonuc };
    }
  }

  const admin = guvenliSupabaseAdmin(opsiyonlar?.admin);
  let mevcutDbKaydi: KayitliAuditOzeti | null = null;
  if (admin) {
    mevcutDbKaydi = await auditLogsKaydiniOku(admin, temizGirdi.markaSlug, izinliIfadeler);
    if (mevcutDbKaydi && mevcutDbKaydi.parmakIzi === parmakIzi) {
      const sonuc = tazeSonucOlustur(
        temizGirdi,
        sayisalGercekler,
        mevcutDbKaydi.kurumsalOzet,
        mevcutDbKaydi.sssMaddeleri,
      );
      if (!hariciFetcherVar) {
        itibarOnbellegi.set(temizGirdi.markaSlug, {
          parmakIzi,
          zamanMs: Date.now(),
          sonuc,
        });
      }
      return { guncellendi: false, sonuc };
    }
  }

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) {
    return { guncellendi: false, sonuc: fallbackSonuc(temizGirdi) };
  }

  const gunlukAnahtar = `marka_itibar_gunluk:${temizGirdi.markaSlug}`;
  const genelAnahtar = "marka_itibar_genel_1h";
  let gunlukTuketildi = false;
  let genelTuketildi = false;

  if (admin && typeof (admin as { rpc?: unknown }).rpc === "function") {
    gunlukTuketildi = await kotaTuket(
      admin,
      gunlukAnahtar,
      markaItibarGunlukLimiti(),
      86_400,
    );
    if (!gunlukTuketildi) {
      return { guncellendi: false, sonuc: fallbackSonuc(temizGirdi) };
    }
    genelTuketildi = await kotaTuket(admin, genelAnahtar, GENEL_SAATLIK_LIMIT, 3_600);
    if (!genelTuketildi) {
      await kotaIadeEt(admin, gunlukAnahtar, 86_400);
      return { guncellendi: false, sonuc: fallbackSonuc(temizGirdi) };
    }
  }

  const istemci = googleAsistanIstemcisiOlustur(anahtar, opsiyonlar?.fetcher);
  const silinecekIdler: string[] = [];
  const baslangicMs = Date.now();
  const model = modelSec();
  let kullanimParcasi: AiKullanimParcasi | null = null;
  let uretimBasarili = false;
  let geminiDenendi = false;

  try {
    geminiDenendi = true;
    const yanit = await istemci.interactions.create(
      {
        model,
        system_instruction: sistemTalimatiOlustur(),
        input: JSON.stringify({
          marka: temizGirdi.markaAdi,
          resmi_site: temizGirdi.resmiSiteUrl,
          magaza_sayisi: sayisalGercekler.magazaSayisi,
          ilce_sayisi: sayisalGercekler.ilceSayisi,
          urun_sayisi: sayisalGercekler.urunSayisi,
          ilce_dagilimi: temizGirdi.ilceDagilimi.slice(0, 12),
          satis_noktalari: temizGirdi.satisNoktalari,
          dogrulanmis_urunler: sayisalGercekler.ornekUrunler,
        }),
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: URETICI_KURUMSAL_ITIBAR_SEMASI,
        },
        store: false,
        background: false,
      },
      { timeout_ms: ITIBAR_ZAMAN_SINIRI_MS },
    );

    const interactionId =
      typeof (yanit as { id?: unknown })?.id === "string"
        ? (yanit as { id: string }).id.trim()
        : "";
    if (interactionId) silinecekIdler.push(interactionId);

    kullanimParcasi = interactionKullanimParcasiniCoz(
      yanit as unknown as Record<string, unknown>,
      model,
    );

    const hamMetin = googleAsistanInteractionMetniniCikar(
      yanit as unknown as Record<string, unknown>,
    );
    const cozulen = jsonCiktisiniCoz(hamMetin);
    if (!cozulen) return { guncellendi: false, sonuc: fallbackSonuc(temizGirdi) };

    const gecerliOzet = gecerliOzetCoz(cozulen.kurumsal_ozet, izinliIfadeler);
    const sssMaddeleri = gecerliSssListesiCoz(cozulen.sss_maddeleri, izinliIfadeler);

    if (!gecerliOzet && sssMaddeleri.length === 0) {
      return { guncellendi: false, sonuc: fallbackSonuc(temizGirdi) };
    }

    uretimBasarili = true;
    const sonuc = tazeSonucOlustur(
      temizGirdi,
      sayisalGercekler,
      gecerliOzet,
      sssMaddeleri,
    );

    const kayitBasarili = admin
      ? await auditLogsKaydiniYaz(admin, {
          mevcutId: mevcutDbKaydi?.id ?? null,
          markaSlug: temizGirdi.markaSlug,
          parmakIzi,
          kurumsalOzet: gecerliOzet,
          sssMaddeleri,
        })
      : true;

    if (!kayitBasarili) {
      uretimBasarili = false;
      return { guncellendi: false, sonuc };
    }

    if (!hariciFetcherVar) {
      itibarOnbellegi.set(temizGirdi.markaSlug, {
        parmakIzi,
        zamanMs: Date.now(),
        sonuc,
      });
    }
    return { guncellendi: true, sonuc };
  } catch (hata) {
    console.error(
      "[ureticiKurumsalItibarPriz] Google Interactions hatasi:",
      maskeliAsistanHatasi(hata),
    );
    return { guncellendi: false, sonuc: fallbackSonuc(temizGirdi) };
  } finally {
    for (const id of silinecekIdler) {
      try {
        await istemci.interactions.delete(id, undefined, {
          timeout_ms: SILME_ZAMAN_SINIRI_MS,
          retries: { strategy: "none" },
        });
      } catch (hata) {
        console.error(
          "[ureticiKurumsalItibarPriz] interaction silinemedi:",
          maskeliAsistanHatasi(hata),
        );
      }
    }
    if (!uretimBasarili && admin) {
      if (genelTuketildi) await kotaIadeEt(admin, genelAnahtar, 3_600);
      if (gunlukTuketildi) await kotaIadeEt(admin, gunlukAnahtar, 86_400);
    }
    if (admin && geminiDenendi) {
      const ozet = aiKullanimOzetleriniBirlestir(
        kullanimParcasi ? [kullanimParcasi] : [],
        baslangicMs,
        model,
      );
      await aiKullanimTelemetrisiniKaydet(admin, {
        storeId: opsiyonlar?.storeId || temizGirdi.markaSlug,
        action: TELEMETRY_ACTION,
        ozet,
        detay: {
          markaSlug: temizGirdi.markaSlug,
          basarili: uretimBasarili,
        },
      });
    }
  }
}

export async function ureticiKurumsalItibarUret(
  girdi: UreticiItibarGirdisi,
  opsiyonlar?: UreticiItibarOpsiyonlari,
): Promise<UreticiKurumsalItibarSonucu> {
  const { sonuc } = await ureticiKurumsalItibarCalistir(girdi, opsiyonlar);
  return sonuc;
}

export async function ureticiKurumsalItibarArkaPlandaSenkronla(
  girdi: UreticiItibarGirdisi,
  opsiyonlar?: UreticiItibarOpsiyonlari,
): Promise<UreticiItibarSenkronSonucu> {
  return ureticiKurumsalItibarCalistir(girdi, opsiyonlar);
}

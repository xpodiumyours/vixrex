import { createHash } from "node:crypto";
import { geminiPrizAnahtari } from "@/lib/faturaPrizAyarlari";
import { kural32GizliMetinMi } from "@/lib/productCardPresentation";
import { literalKacislariMetneDonustur } from "@/lib/sanitize";
import { buildSiteUrl } from "@/lib/siteUrl";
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
const E_TICARET_IDDIA_RE =
  /\b(?:kargo\s+ile|ucretsiz\s+kargo|kapida\s+odeme|online\s+odeme|sepete\s+ekle|kredi\s+kartina\s+taksit)\b/i;

const itibarOnbellegi = new Map<
  string,
  { parmakIzi: string; zamanMs: number; sonuc: UreticiKurumsalItibarSonucu }
>();

export function ureticiItibarOnbelleginiTemizle(): void {
  itibarOnbellegi.clear();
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

export async function ureticiKurumsalItibarUret(
  girdi: UreticiItibarGirdisi,
  opsiyonlar?: { fetcher?: typeof fetch },
): Promise<UreticiKurumsalItibarSonucu> {
  const markaAdi = guvenliIfade(girdi.markaAdi);
  const markaSlug = temizMetin(girdi.markaSlug);
  if (!markaAdi || !markaSlug || girdi.urunSayisi <= 0 || girdi.magazaSayisi <= 0) {
    return fallbackSonuc(girdi);
  }

  const temizGirdi: UreticiItibarGirdisi = {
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

  const parmakIzi = parmakIziHesapla(temizGirdi);
  const hariciFetcherVar = Boolean(opsiyonlar?.fetcher);
  if (!hariciFetcherVar) {
    const onbellek = itibarOnbellegi.get(markaSlug);
    if (
      onbellek &&
      onbellek.parmakIzi === parmakIzi &&
      Date.now() - onbellek.zamanMs < ITIBAR_TTL_MS
    ) {
      return onbellek.sonuc;
    }
  }

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) {
    return fallbackSonuc(temizGirdi);
  }

  const sayisalGercekler = sayisalGercekleriOlustur(temizGirdi);
  const izinliIfadeler = [
    markaAdi,
    ...sayisalGercekler.ornekUrunler,
    ...temizGirdi.satisNoktalari.map((s) => s.magazaAdi).filter(Boolean),
  ];

  const istemci = googleAsistanIstemcisiOlustur(anahtar, opsiyonlar?.fetcher);
  const silinecekIdler: string[] = [];

  try {
    const yanit = await istemci.interactions.create(
      {
        model: modelSec(),
        system_instruction: sistemTalimatiOlustur(),
        input: JSON.stringify({
          marka: markaAdi,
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

    const hamMetin = googleAsistanInteractionMetniniCikar(
      yanit as unknown as Record<string, unknown>,
    );
    const cozulen = jsonCiktisiniCoz(hamMetin);
    if (!cozulen) return fallbackSonuc(temizGirdi);

    const adayOzet = temizMetin(cozulen.kurumsal_ozet);
    const gecerliOzet =
      adayOzet.length >= 60 &&
      adayOzet.length <= 500 &&
      !yapayZekaVeSismeIhlaliVarMi(adayOzet, izinliIfadeler)
        ? adayOzet
        : null;

    const sssMaddeleri: UreticiItibarSssMaddesi[] = [];
    if (Array.isArray(cozulen.sss_maddeleri)) {
      for (const hamSss of cozulen.sss_maddeleri.slice(0, 4)) {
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
    }

    if (!gecerliOzet && sssMaddeleri.length === 0) {
      return fallbackSonuc(temizGirdi);
    }

    const sonuc: UreticiKurumsalItibarSonucu = {
      kaynak: "ai_dogrulanmis",
      kurumsalOzet: gecerliOzet,
      sayisalGercekler,
      sssMaddeleri,
      schemaAlanlari: schemaAlanlariniOlustur(
        temizGirdi,
        sayisalGercekler,
        gecerliOzet,
      ),
    };

    if (!hariciFetcherVar) {
      itibarOnbellegi.set(markaSlug, {
        parmakIzi,
        zamanMs: Date.now(),
        sonuc,
      });
    }
    return sonuc;
  } catch (hata) {
    console.error(
      "[ureticiKurumsalItibarPriz] Google Interactions hatasi:",
      maskeliAsistanHatasi(hata),
    );
    return fallbackSonuc(temizGirdi);
  } finally {
    for (const id of silinecekIdler) {
      try {
        await istemci.interactions.delete(id, undefined, {
          timeout_ms: SILME_ZAMAN_SINIRI_MS,
          retries: { strategy: "none" },
        });
      } catch {}
    }
  }
}

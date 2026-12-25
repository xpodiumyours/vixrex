import { GoogleGenAI } from "@google/genai";
import {
  GEMINI_INTERACTIONS_REVIZYON,
  geminiPrizAnahtari,
} from "@/lib/faturaPrizAyarlari";
import {
  FIELD_BY_KEY,
  VITRIN_FIELDS,
  type VitrinField,
} from "@/lib/vitrinFieldSchema";
import { validateField, type FieldValue } from "@/lib/vitrinFieldValidation";
import { VIXREX_DOGAL_GENEL_SORU } from "@/lib/vixrexConversationContext";
import { turkeyProvinces } from "@/lib/turkeyCities";
import { normalizeBusinessCategoryTerm } from "@/lib/businessCategories";
import {
  VIXREX_YASAL_YAYIN_KILIT_MESAJI,
  gorunmezAsistanMetniTemizle,
  vixrexYasalVeyaYayinEngeliMi,
} from "@/lib/vixrexAsistanKalkan";

const MAKS_COKLU_ALAN = 16;
const KANONIK_IL_HARITASI = new Map(
  turkeyProvinces.map((il) => [normalizeBusinessCategoryTerm(il.name), il.name]),
);

export type VixrexPipelineOutcome =
  | "handled"
  | "needsClarification"
  | "notUnderstood"
  | "needsSpecialFlow"
  | "blockedLegal";

export interface VixrexPipelineResult {
  outcome: VixrexPipelineOutcome;
  message: string;
  anahtar?: string;
  deger?: unknown;
  tumu?: Array<{ anahtar: string; kolon: string; deger: unknown }>;
}

export const VITRIN_IZINLI_ANAHTARLAR = VITRIN_FIELDS.filter(
  (alan) => alan.anahtar !== "kategori" && alan.anahtar !== "isletmeTuru",
).map((alan) => alan.anahtar);

export const VIXREX_ASISTAN_NLU_SEMASI = {
  type: "object",
  additionalProperties: false,
  required: ["durum", "yanit", "alanlar"],
  properties: {
    durum: {
      type: "string",
      enum: ["cozuldu", "netlestir", "anlasilmadi", "yasal_engel"],
    },
    yanit: {
      type: "string",
    },
    alanlar: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["anahtar", "deger"],
        properties: {
          anahtar: {
            type: "string",
            enum: VITRIN_IZINLI_ANAHTARLAR,
          },
          deger: {
            type: ["string", "number", "boolean", "null"],
          },
        },
      },
    },
  },
} as const;

function alanRehberMetni(izinliAnahtarlar: readonly string[]): string {
  const izinli = new Set(izinliAnahtarlar);
  return VITRIN_FIELDS.filter((alan) => izinli.has(alan.anahtar))
    .map((alan) => {
      const secenekBilgisi =
        alan.secenekler && alan.secenekler.length > 0
          ? ` [seçenekler: ${alan.secenekler.join(" | ")}]`
          : "";
      return `- ${alan.anahtar} (${alan.etiket}, tip=${alan.tip})${secenekBilgisi}`;
    })
    .join("\n");
}

function vixrexAsistanSistemTalimati(izinliAnahtarlar: readonly string[]): string {
  return [
    "Esnafın dijital vitrin düzenleme mesajından yalnızca açıkça belirtilen vitrin alanlarını çıkar ve Türkçe kısa, doğal esnaf diliyle yanıt üret.",
    `Yalnız izinli ${izinliAnahtarlar.length} vitrin alan anahtarını kullan; mesajda açıkça söylenmeyen hiçbir alanı tahmin etme veya uydurma.`,
    "Yasal onay kutularını (KVKK, aydınlatma metni, açık rıza, kullanım şartları) işaretleme veya vitrini yayınlama isteği gelirse alanlar dizisini boş bırak ve durum alanını yasal_engel yap.",
    "Kullanıcı değişiklikten vazgeçer veya iptal isterse alanlar dizisini boş bırak, durum alanını netlestir yap ve değişiklik yapılmadığını sade Türkçe ile belirt.",
    "Yanıt metninde teknik terim, sağlayıcı adı, model adı veya yazılım kimliği ifadeleri kesinlikle kullanma; doğrudan sade Türkçe konuş.",
    "Sayı alanlarında number, alan temizleme isteğinde null döndür.",
    `İzinli ${izinliAnahtarlar.length} alan listesi:`,
    alanRehberMetni(izinliAnahtarlar),
  ].join("\n");
}

export function vixrexAsistanNluSemasi(
  izinliAnahtarlar: readonly string[] = VITRIN_IZINLI_ANAHTARLAR,
) {
  return {
    ...VIXREX_ASISTAN_NLU_SEMASI,
    properties: {
      ...VIXREX_ASISTAN_NLU_SEMASI.properties,
      alanlar: {
        ...VIXREX_ASISTAN_NLU_SEMASI.properties.alanlar,
        items: {
          ...VIXREX_ASISTAN_NLU_SEMASI.properties.alanlar.items,
          properties: {
            ...VIXREX_ASISTAN_NLU_SEMASI.properties.alanlar.items.properties,
            anahtar: {
              type: "string",
              enum: [...izinliAnahtarlar],
            },
          },
        },
      },
    },
  };
}

export function geminiAsistanModeli(): string {
  return (process.env.GEMINI_ASISTAN_MODEL || "").trim() || "gemini-4-hydrogen";
}

export function geminiAsistanZamanSiniri(): number {
  const deger = Number(process.env.GEMINI_ASISTAN_TIMEOUT_MS ?? 12_000);
  return Number.isFinite(deger) && deger >= 4_000 && deger <= 30_000 ? deger : 12_000;
}

export function asistanGirdisiniKural32Temizle(girdi: string): string {
  return girdi
    .replace(/\bTR\d{2}(?:\s?[0-9A-Z]{4}){5}\s?[0-9A-Z]{2}\b/gi, "[IBAN]")
    .replace(/\bTR\d{2}[0-9A-Z]{22,24}\b/gi, "[IBAN]")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[ETTN]")
    .replace(/\b[A-Z]{3}20\d{2}\d{9}\b/gi, "[FATURA_NO]")
    .replace(
      /(?<![a-zA-Z0-9ığüşöçİĞÜŞÖÇ])(?:vkn|tckn|verg[iıIİ]\s*(?:no|numaras[iıIİ])|t\.?c\.?\s*k[iıIİ]ml[iıIİ]k(?:\s*(?:no|numaras[iıIİ]))?)\s*[:=]?\s*\d{10,11}\b/gi,
      "[VERGI_NO]",
    )
    .replace(
      /(?<![a-zA-Z0-9ığüşöçİĞÜŞÖÇ])(?:al[iıIİ][şsS]\s*f[iıIİ]yat[iıIİ]?|b[iıIİ]r[iıIİ]m\s*maliyet[iıIİ]?|toptan\s*(?:f[iıIİ]yat[iıIİ]?|maliyet[iıIİ]?)|fatura\s*(?:tutar[iıIİ]?|toplam[iıIİ]?))\s*[:=]?\s*(?:₺\s*)?\d[\d.,]*\s*(?:tl|₺|try)?/gi,
      "[TICARI_SIR]",
    )
    .replace(/\s+/g, " ")
    .trim();
}

export function maskeliAsistanHatasi(hata: unknown): string {
  const ham = hata instanceof Error ? hata.message : String(hata ?? "");
  return ham
    .replace(/([?&]key=)[^&\s"']+/gi, "$1***")
    .replace(/(x-goog-api-key[:=]\s*)\S+/gi, "$1***")
    .replace(/(Bearer\s+)\S+/gi, "$1***")
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "***")
    .slice(0, 240);
}

export function googleAsistanIstemcisiOlustur(
  anahtar: string,
  fetcher?: typeof fetch,
): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: anahtar,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "Api-Revision": GEMINI_INTERACTIONS_REVIZYON,
      },
      ...(fetcher ? { fetch: fetcher } : {}),
    },
  });
}

export function googleAsistanInteractionMetniniCikar(
  veri: Record<string, unknown> | null,
): string {
  if (!veri) return "";
  if (typeof veri.output_text === "string" && veri.output_text.trim()) {
    return veri.output_text;
  }
  const parcalar: string[] = [];
  if (Array.isArray(veri.steps)) {
    for (const adim of veri.steps) {
      if (!adim || typeof adim !== "object") continue;
      const kayit = adim as Record<string, unknown>;
      if (kayit.type !== "model_output" || !Array.isArray(kayit.content)) continue;
      for (const blok of kayit.content) {
        if (!blok || typeof blok !== "object") continue;
        const b = blok as Record<string, unknown>;
        if (b.type === "text" && typeof b.text === "string") {
          parcalar.push(b.text);
        }
      }
    }
  }
  if (parcalar.length > 0) return parcalar.join("");
  if (Array.isArray(veri.outputs)) {
    for (const cikti of veri.outputs) {
      if (!cikti || typeof cikti !== "object") continue;
      const c = cikti as Record<string, unknown>;
      if (c.type === "text" && typeof c.text === "string") {
        parcalar.push(c.text);
      }
    }
  }
  return parcalar.join("");
}

export function jsonCiktisiniCoz(ham: string): Record<string, unknown> | null {
  const temiz = ham.trim();
  if (!temiz) return null;
  const adaylar = [
    temiz,
    ...temiz
      .split("```")
      .map((parca) => parca.replace(/^json\s*/i, "").trim())
      .filter(Boolean),
  ];
  for (const aday of adaylar) {
    try {
      const cozulen = JSON.parse(aday);
      if (cozulen && typeof cozulen === "object" && !Array.isArray(cozulen)) {
        return cozulen as Record<string, unknown>;
      }
    } catch {
      continue;
    }
  }
  return null;
}

function hamDegeriTipeUyarla(alan: VitrinField, deger: unknown): unknown {
  if (deger === null) return null;
  if (alan.tip === "sayi" && typeof deger === "string" && deger.trim() !== "") {
    return Number(deger.trim().replace(",", "."));
  }
  return deger;
}

function kanonikIlBul(deger: string): string | null {
  return KANONIK_IL_HARITASI.get(normalizeBusinessCategoryTerm(deger)) ?? null;
}

interface DogrulananAlanKaydi {
  anahtar: string;
  kolon: string;
  etiket: string;
  deger: FieldValue;
}

export function adayAlanlariDogrula(
  adaylar: ReadonlyArray<{ anahtar?: unknown; deger?: unknown }>,
  izinliAnahtarlar?: readonly string[],
): { ok: true; kayitlar: DogrulananAlanKaydi[] } | { ok: false; hata: string; anahtar?: string } {
  const izinli = izinliAnahtarlar ? new Set(izinliAnahtarlar) : null;
  if (adaylar.length === 0 || adaylar.length > MAKS_COKLU_ALAN) {
    return {
      ok: false,
      hata:
        adaylar.length > MAKS_COKLU_ALAN
          ? "Tek mesajda çok fazla değişiklik var; birkaç parça hâlinde yazar mısın?"
          : VIXREX_DOGAL_GENEL_SORU,
    };
  }

  const gorulen = new Set<string>();
  const kayitlar: DogrulananAlanKaydi[] = [];

  for (const ham of adaylar) {
    const anahtar = typeof ham?.anahtar === "string" ? ham.anahtar.trim() : "";
    if (!anahtar) {
      return { ok: false, hata: VIXREX_DOGAL_GENEL_SORU };
    }
    const semadakiAlan = FIELD_BY_KEY.get(anahtar);
    if (!semadakiAlan) {
      return { ok: false, hata: "Bu alan vitrin ayarlarından düzenlenemez." };
    }
    if (izinli && !izinli.has(anahtar)) {
      return {
        ok: false,
        anahtar,
        hata: "Yayın kurulumu sırasında yalnız zorunlu bilgileri düzenleyebilirsin.",
      };
    }
    if (gorulen.has(anahtar)) {
      return {
        ok: false,
        anahtar,
        hata: `${semadakiAlan.etiket} için tek mesajda birden fazla değer algıladım; hangisini yazmamı istersin?`,
      };
    }

    let islenecekDeger = hamDegeriTipeUyarla(semadakiAlan, ham.deger);

    if (anahtar === "il" && typeof islenecekDeger === "string" && islenecekDeger.trim()) {
      const kanonikIl = kanonikIlBul(islenecekDeger.trim());
      if (!kanonikIl) {
        return {
          ok: false,
          anahtar: "il",
          hata: "Geçerli bir Türkiye il adı yazın. Örnek: İstanbul",
        };
      }
      islenecekDeger = kanonikIl;
    }

    const dogrulama = validateField(anahtar, islenecekDeger);
    if (!dogrulama.ok) {
      return {
        ok: false,
        anahtar,
        hata: dogrulama.hata,
      };
    }

    gorulen.add(anahtar);
    kayitlar.push({
      anahtar,
      kolon: semadakiAlan.kolon,
      etiket: semadakiAlan.etiket,
      deger: dogrulama.deger,
    });
  }

  return { ok: true, kayitlar };
}

export async function cozVixrexAsistanMesaji(args: {
  metin: string;
  mevcutIl?: string;
  apiKey?: string;
  fetcher?: typeof fetch;
  izinliAnahtarlar?: readonly string[];
}): Promise<VixrexPipelineResult> {
  const temizMetin = args.metin.trim();
  const izinliAnahtarlar = args.izinliAnahtarlar ?? VITRIN_IZINLI_ANAHTARLAR;
  if (!temizMetin) {
    return { outcome: "notUnderstood", message: VIXREX_DOGAL_GENEL_SORU };
  }

  if (vixrexYasalVeyaYayinEngeliMi(temizMetin)) {
    return {
      outcome: "blockedLegal",
      message: VIXREX_YASAL_YAYIN_KILIT_MESAJI,
    };
  }

  const anahtar = (args.apiKey ?? geminiPrizAnahtari()).trim();
  if (!anahtar) {
    return { outcome: "notUnderstood", message: VIXREX_DOGAL_GENEL_SORU };
  }

  try {
    const istemci = googleAsistanIstemcisiOlustur(anahtar, args.fetcher);
    const guvenliGirdi = asistanGirdisiniKural32Temizle(temizMetin);
    const baglamBilgisi = args.mevcutIl?.trim()
      ? `Mevcut kayıtlı il: ${args.mevcutIl.trim()}\nEsnaf mesajı: ${guvenliGirdi}`
      : `Esnaf mesajı: ${guvenliGirdi}`;

    const yanit = await istemci.interactions.create(
      {
        model: geminiAsistanModeli(),
        system_instruction: vixrexAsistanSistemTalimati(izinliAnahtarlar),
        input: baglamBilgisi,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: vixrexAsistanNluSemasi(izinliAnahtarlar),
        },
        store: false,
        background: false,
      },
      {
        timeout_ms: geminiAsistanZamanSiniri(),
      },
    );

    const hamMetin = googleAsistanInteractionMetniniCikar(
      yanit as unknown as Record<string, unknown>,
    );
    const json = jsonCiktisiniCoz(hamMetin);
    if (!json) {
      return { outcome: "notUnderstood", message: VIXREX_DOGAL_GENEL_SORU };
    }

    const durum = typeof json.durum === "string" ? json.durum : "";
    const hamAlanlar = Array.isArray(json.alanlar)
      ? (json.alanlar as Array<{ anahtar?: unknown; deger?: unknown }>)
      : [];

    if (durum === "yasal_engel") {
      return {
        outcome: "blockedLegal",
        message: VIXREX_YASAL_YAYIN_KILIT_MESAJI,
      };
    }

    const izinliKelimeler = [
      temizMetin,
      ...hamAlanlar
        .map((a) => (typeof a?.deger === "string" ? a.deger : ""))
        .filter(Boolean),
    ];

    if (durum === "cozuldu" && hamAlanlar.length > 0) {
      const dogrulanan = adayAlanlariDogrula(hamAlanlar, izinliAnahtarlar);
      if (!dogrulanan.ok) {
        return {
          outcome: "needsClarification",
          message: dogrulanan.hata,
          ...(dogrulanan.anahtar ? { anahtar: dogrulanan.anahtar } : {}),
        };
      }
      const varsayilanMesaj = dogrulanan.kayitlar
        .map((k) => `Kaydettim: ${k.etiket} → ${String(k.deger ?? "")}`)
        .join("\n");
      return {
        outcome: "handled",
        message: gorunmezAsistanMetniTemizle(
          json.yanit,
          varsayilanMesaj,
          izinliKelimeler,
        ),
        anahtar: dogrulanan.kayitlar[0]!.anahtar,
        deger: dogrulanan.kayitlar[0]!.deger,
        tumu: dogrulanan.kayitlar.map(({ anahtar: k, kolon, deger }) => ({
          anahtar: k,
          kolon,
          deger,
        })),
      };
    }

    if (durum === "netlestir") {
      return {
        outcome: "needsClarification",
        message: gorunmezAsistanMetniTemizle(
          json.yanit,
          VIXREX_DOGAL_GENEL_SORU,
          izinliKelimeler,
        ),
      };
    }

    return { outcome: "notUnderstood", message: VIXREX_DOGAL_GENEL_SORU };
  } catch (hata) {
    console.error("[vixrexAsistanPriz] model hatasi:", maskeliAsistanHatasi(hata));
    return { outcome: "notUnderstood", message: VIXREX_DOGAL_GENEL_SORU };
  }
}

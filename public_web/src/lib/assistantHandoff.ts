import type { HazirlikRaporu } from "./vitrinReadiness";

const COMPLETED_STEPS = [
  "name",
  "category",
  "whatsapp",
  "location",
  "legal",
  "publishing",
] as const;
const NEXT_STEPS = [...COMPLETED_STEPS, "done"] as const;
const SECRET_KEY = /^(edit_token|session_token|ocode)$/i;
const SECRET_TEXT = /(edit_token|session_token|ocode)\s*[:=]/i;
const MAX_HANDOFF_BYTES = 16 * 1024;

export type AssistantHandoffStep = (typeof NEXT_STEPS)[number];

export interface AssistantHandoffMessage {
  role: "assistant" | "user";
  text: string;
}

export interface AssistantHandoffV1 {
  version: 1;
  completed_steps: Array<(typeof COMPLETED_STEPS)[number]>;
  next_step: AssistantHandoffStep | null;
  messages: AssistantHandoffMessage[];
}

/**
 * Hızlı cevap düğmesi — Faz C2 (Tek Asistan planı, 2026-09-02).
 * Flutter'daki `QuickReply` (lib/models/chat_message.dart) ile aynı
 * fikir, kasıtlı olarak küçültülmüş: Flutter'ın `VixRexAction` enum'ı
 * OCR/XML/scrollTo gibi yalnız Flutter'a özgü aksiyonlar taşıyor, bunların
 * hiçbiri owner panelinde anlamsız. `payload` serbest bir string —
 * hangi tıklamanın ne yapacağına çağıran taraf (mesajı ekleyen kod) karar
 * verir, bu tip yalnız görünümü taşır.
 */
export interface QuickReply {
  label: string;
  payload: string;
}

export interface OwnerChatMessage {
  id: number;
  kimden: "asistan" | "kullanici";
  metin: string;
  /** Yalnız oturum belleğinde tutulur, DB'ye yazılmaz (bkz. useOwnerChat
   * mesajEkle) — sayfa yenilenince veya başka cihazdan pollenince kaybolur.
   * Kalıcılık gerekirse ilk gerçek kullanım (Faz C3) karar versin. */
  hizliCevaplar?: QuickReply[];
  /**
   * Sistem kartı ikonu — Faz D3/E/F mesajlarını (otomatik doldurma,
   * yönetim önerisi, haftalık performans) sıradan sohbet balonundan
   * görsel olarak ayırmak için. Yoksa mesaj normal balon olarak kalır.
   * Yalnız oturum belleğinde tutulur (hizliCevaplar ile aynı sebep).
   */
  sistemIkon?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function containsSecretKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsSecretKey);
  if (!isRecord(value)) return false;
  return Object.entries(value).some(
    ([key, child]) => SECRET_KEY.test(key) || containsSecretKey(child)
  );
}

function isCompletedStep(value: unknown): value is (typeof COMPLETED_STEPS)[number] {
  return typeof value === "string" && COMPLETED_STEPS.includes(value as never);
}

function isNextStep(value: unknown): value is AssistantHandoffStep {
  return typeof value === "string" && NEXT_STEPS.includes(value as never);
}

/**
 * CORE'dan gelen JSON'u Server Component → Client Component sınırında
 * yalnız izin verilen, serileştirilebilir handoff_v1 alanlarına indirger.
 */
export function parseAssistantHandoff(value: unknown): AssistantHandoffV1 | null {
  if (!isRecord(value) || containsSecretKey(value)) return null;

  try {
    if (new TextEncoder().encode(JSON.stringify(value)).byteLength > MAX_HANDOFF_BYTES) {
      return null;
    }
  } catch {
    return null;
  }

  if (value.version !== 1) return null;
  if (!Array.isArray(value.completed_steps) || value.completed_steps.length > 6) {
    return null;
  }
  if (!value.completed_steps.every(isCompletedStep)) return null;
  if (new Set(value.completed_steps).size !== value.completed_steps.length) return null;
  if (value.next_step !== null && !isNextStep(value.next_step)) return null;
  if (!Array.isArray(value.messages) || value.messages.length > 24) return null;

  const messages: AssistantHandoffMessage[] = [];
  for (const message of value.messages) {
    if (!isRecord(message)) return null;
    if (message.role !== "assistant" && message.role !== "user") return null;
    if (typeof message.text !== "string") return null;
    const text = message.text.trim();
    if (!text || Array.from(text).length > 500 || SECRET_TEXT.test(text)) return null;
    messages.push({ role: message.role, text });
  }

  return {
    version: 1,
    completed_steps: [...value.completed_steps],
    next_step: value.next_step,
    messages,
  };
}

const STEP_CONTINUATION: Record<Exclude<AssistantHandoffStep, "done">, string> = {
  name: "İşletme adı adımından kaldığımız yerden devam edelim.",
  category: "İşletme kategorisi adımından kaldığımız yerden devam edelim.",
  whatsapp: "WhatsApp bilgisi adımından kaldığımız yerden devam edelim.",
  location: "Konum bilgisi adımından kaldığımız yerden devam edelim.",
  legal: "Yasal onay adımından kaldığımız yerden devam edelim.",
  publishing: "Yayınlama adımından kaldığımız yerden devam edelim.",
};

const AKIS_ADIM_ESLEMESI: Record<
  string,
  Exclude<AssistantHandoffStep, "done"> | null
> = {
  name: "name",
  category: "category",
  whatsapp: "whatsapp",
  location: "location",
  address: "location",
  legal: "legal",
  publish: "publishing",
  publishing: "publishing",
  share: null,
};

export function handoffAdimDevami(
  akisAdimi: string | null | undefined,
): string | null {
  if (!akisAdimi) return null;
  const adim = AKIS_ADIM_ESLEMESI[akisAdimi];
  return adim ? STEP_CONTINUATION[adim] : null;
}

const EDIT_PROMPT =
  "Değiştirmek istediğin yazıya vitrinde tıkla — buradan düzenleriz.";

export function yeniYayinlandiTaslakMesaji(taslakUrunSayisi: number): string {
  return `Vitrinin yayınlandı! Faturadan gelen ${taslakUrunSayisi} taslak ürün kartın şu an müşterilere kapalı. Üretici görsel izni ve ürün yayını için Ürünlerim sayfasını kullanabilirsin.`;
}

function readinessMessages(
  rapor: HazirlikRaporu,
  faturaHazirUrunSayisi = 0,
  yeniYayinlandiTaslakSayisi = 0,
): Array<Omit<OwnerChatMessage, "id">> {
  if (yeniYayinlandiTaslakSayisi > 0) {
    return [
      {
        kimden: "asistan",
        metin: yeniYayinlandiTaslakMesaji(yeniYayinlandiTaslakSayisi),
      },
      { kimden: "asistan", metin: EDIT_PROMPT },
    ];
  }
  if (faturaHazirUrunSayisi > 0) {
    if (!rapor.temelTamam) {
      return [
        {
          kimden: "asistan",
          metin: `${faturaHazirUrunSayisi} ürün kartın vitrininde hazır! Vitrini yayına almak için sadece zorunlu ilk bilgiler (İşletme Adı, Kategori, WhatsApp, İl, İlçe, Adres) ve yasal onay kaldı.`,
        },
        ...(rapor.sonrakiAdim
          ? [{ kimden: "asistan" as const, metin: rapor.sonrakiAdim }]
          : []),
      ];
    }
    return [
      {
        kimden: "asistan",
        metin: `${faturaHazirUrunSayisi} ürün kartın vitrininde hazır ve zorunlu bilgilerin tamam! Üstteki "Yayınla" düğmesine dokunup yasal onayı vererek vitrinini açabilirsin.`,
      },
    ];
  }
  const greeting = rapor.temelTamam
    ? `Vitrinin yayına hazır görünüyor. Doluluk: %${rapor.yuzde}.`
    : `Vitrininin doluluk oranı %${rapor.yuzde}. Birkaç alan eksik.`;
  return [
    { kimden: "asistan", metin: greeting },
    ...(rapor.sonrakiAdim
      ? [{ kimden: "asistan" as const, metin: rapor.sonrakiAdim }]
      : []),
    { kimden: "asistan", metin: EDIT_PROMPT },
  ];
}

/** Geçerli handoff varsa konuşmayı taşır; yoksa mevcut hazırlık akışını korur. */
export function ownerChatInitialMessages(
  rapor: HazirlikRaporu,
  handoff: AssistantHandoffV1 | null,
  akisAdimi?: string | null,
  faturaHazirUrunSayisi?: number,
  yeniYayinlandiTaslakSayisi?: number,
): OwnerChatMessage[] {
  const initial: Array<Omit<OwnerChatMessage, "id">> = handoff
    ? handoff.messages.map((message) => ({
        kimden: message.role === "assistant" ? "asistan" : "kullanici",
        metin: message.text,
      }))
    : readinessMessages(rapor, faturaHazirUrunSayisi ?? 0, yeniYayinlandiTaslakSayisi ?? 0);

  if (handoff) {
    const continuation =
      handoff.next_step && handoff.next_step !== "done"
        ? STEP_CONTINUATION[handoff.next_step]
        : rapor.sonrakiAdim;
    if (continuation && initial.at(-1)?.metin !== continuation) {
      initial.push({ kimden: "asistan", metin: continuation });
    }
    if (initial.at(-1)?.metin !== EDIT_PROMPT) {
      initial.push({ kimden: "asistan", metin: EDIT_PROMPT });
    }
  } else {
    const devam = handoffAdimDevami(akisAdimi);
    if (devam) {
      // Tek EDIT_PROMPT kalsın: sondaki edit istemini kaldır, devamı ekle,
      // ardından tek bir edit istemi ile bitir.
      if (initial.at(-1)?.metin === EDIT_PROMPT) initial.pop();
      initial.push({ kimden: "asistan", metin: devam });
      initial.push({ kimden: "asistan", metin: EDIT_PROMPT });
    }
  }

  return initial.map((message, index) => ({ id: index + 1, ...message }));
}

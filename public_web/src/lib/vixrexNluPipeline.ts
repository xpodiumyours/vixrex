"use client";

import { supabase } from "./supabase";
import { VIXREX_NIYET_SOZLUGU, type VixrexNiyetAlan } from "./vixrexNiyetSozlugu";
import { resolveVixrexIntent, resolveVixrexIntentsAll } from "./vixrexIntentResolver";
import { extractVixrexValue } from "./vixrexValueExtractor";
import { validateField } from "./vitrinFieldValidation";
import { vixrexNormalizeDartParity } from "./vixrexNormalizer";
import { vixrexGeneralFallback } from "./vixrexGeneralFallback";
import {
  VIXREX_DOGAL_GENEL_SORU,
  vixrexBaglamsalCevapKarari,
  vixrexDegisiklikIptaliMi,
} from "./vixrexConversationContext";
import { ilIlceCikar } from "./turkeyPlaceMatcher";
import { serbestMetindenAlanlariCikar } from "./serbestMetinCikarim";
import { VIXREX_YASAL_YAYIN_KILIT_MESAJI, vixrexYasalVeyaYayinEngeliMi } from "./vixrexAsistanKalkan";

export type VixrexPipelineOutcome = "handled" | "needsClarification" | "notUnderstood" | "needsSpecialFlow" | "blockedLegal";

export interface VixrexPipelineResult {
  outcome: VixrexPipelineOutcome;
  message: string;
  anahtar?: string;
  deger?: unknown;
  /** Tek cümlede birden çok alan anlaşıldıysa hepsi burada. `anahtar`/`deger`
   * geriye dönük uyum için ilkini taşımaya devam eder — yalnız onu okuyan
   * çağıran diğer alanları sessizce kaybederdi. */
  tumu?: Array<{ anahtar: string; kolon: string; deger: unknown }>;
}

type PendingSlot = {
  anahtar: string;
  etiket: string;
  tip: string;
  eylem?: "kaldir";
};

const ACIK_KAPALI_NEGATIF = new Set([
  "kapat", "kapali", "gizle", "pasif", "hayir", "off", "false", "0",
  "gorunmesin", "olmasin", "gosterme",
]);
const ACIK_KAPALI_POZITIF = new Set([
  "ac", "acik", "goster", "aktif", "evet", "on", "true", "1",
  "gorunsun", "olsun",
]);

function acikKapaliTokenlari(input: string): string[] {
  return vixrexNormalizeDartParity(input)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function acikKapaliDegeri(input: string): boolean | null {
  const tokens = acikKapaliTokenlari(input);
  if (tokens.some((t) => ACIK_KAPALI_NEGATIF.has(t))) return false;
  if (tokens.some((t) => ACIK_KAPALI_POZITIF.has(t))) return true;
  return null;
}

/**
 * Sözlükteki aç/kapat alanlarının ad kısmını kullanır; alan adına özel yeni
 * regex eklemez. Örn. "puan göster" -> "puan", "navigasyon göster" ->
 * "navigasyon". Yalnız cümlede açık bir durum sözcüğü varsa devreye girer.
 */
function resolveNaturalToggleIntents(input: string): VixrexNiyetAlan[] {
  if (acikKapaliDegeri(input) === null) return [];
  const haystack = ` ${vixrexNormalizeDartParity(input).replace(/[^a-z0-9]+/g, " ").trim()} `;
  const found: VixrexNiyetAlan[] = [];

  for (const alan of VIXREX_NIYET_SOZLUGU) {
    if (alan.tip !== "acikKapali") continue;
    let matched = false;
    for (const ea of alan.esAnlamlar) {
      let base = vixrexNormalizeDartParity(ea).replace(/[^a-z0-9]+/g, " ").trim();
      base = base.replace(/\s+goster$/, "").trim();
      if (!base) continue;
      if (haystack.includes(` ${base} `)) {
        matched = true;
        break;
      }
    }
    if (matched) found.push(alan);
  }
  return found;
}

function mergeIntentLists(...lists: VixrexNiyetAlan[][]): VixrexNiyetAlan[] {
  const out: VixrexNiyetAlan[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const alan of list) {
      if (seen.has(alan.anahtar)) continue;
      seen.add(alan.anahtar);
      out.push(alan);
    }
  }
  return out;
}

// Adım 4 (2026-09-03): pending slot artık localStorage DEĞİL, kalıcı ve
// paylaşılan `assistant_conversations.pending_slot` (Furkan, 2026-09-02,
// "NLU Faz 1-3") — RPC'ler auth.uid() ister. OwnerAssistantPanel panel
// açılışında ensureAnonymousSession() çağırıp her esnafa (hesabı olmasa
// bile) gerçek bir auth.uid() sağlıyor; böylece assistant_conversations'ın
// NOT NULL user_id kısıtına dokunmadan, mevcut cross-client tabloya
// yazabiliyoruz. Oturum henüz kurulmadıysa RPC NOT_AUTHENTICATED döner —
// diğer fire-and-forget yazımlarla aynı desende sessizce yutulur, pending
// o turda basitçe "yok" sayılır.
async function loadPending(): Promise<PendingSlot | null> {
  try {
    const { data, error } = await supabase.rpc("get_assistant_pending_slot");
    if (error || !data) return null;
    return data as PendingSlot;
  } catch { return null; }
}
async function savePending(a: VixrexNiyetAlan, eylem?: "kaldir"): Promise<void> {
  try {
    await supabase.rpc("set_assistant_pending_slot", {
      p_slot: {
        anahtar: a.anahtar,
        etiket: a.etiket,
        tip: a.tip,
        ...(eylem ? { eylem } : {}),
      },
    });
  } catch { /* sessizce yut — bellek modu korunur */ }
}
async function clearPending(): Promise<void> {
  try {
    await supabase.rpc("set_assistant_pending_slot", { p_slot: null });
  } catch { /* sessizce yut */ }
}

function needsSpecialFlow(anahtar: string): boolean {
  return anahtar === "il" || anahtar === "ilce";
}

function clarifyAsk(alan: VixrexNiyetAlan): string {
  return `${alan.etiket} için ne yazayım?`;
}
function clarifySuccess(alan: VixrexNiyetAlan, deger: unknown): string {
  return `Kaydettim: ${alan.etiket} → ${String(deger)}`;
}

/**
 * Aç/kapat alanlarında değer, çoğu zaman alan adından ayrı bir "değer"
 * değil komut fiilidir: "puanı göster", "yol tarifini gizle".
 *
 * İki dar değer-koruma kuralı da burada tutulur:
 * - `<görsel/url alanı>: https://...` biçiminde URL'nin içindeki alan adı silinmez.
 * - kampanya açıklamasının başındaki "Seçili" kelimesi "seç" komutu sanılmaz.
 */
function extractPipelineValue(input: string, alan: VixrexNiyetAlan): unknown | null {
  if (alan.tip === "acikKapali") return acikKapaliDegeri(input);

  if (alan.tip === "url" || alan.tip === "gorsel") {
    const colonUrl = input.match(/^[^:\n]{1,120}:\s*(https?:\/\/\S+)\s*$/iu);
    if (colonUrl?.[1]) return colonUrl[1].trim();
  }

  if (alan.anahtar === "bantAciklama") {
    const natural = input.match(/^\s*(?:kampanya|bant)\s+(?:açıklaması|aciklamasi)\s*:?\s+(.+?)\s*$/iu);
    if (natural?.[1]) {
      return natural[1]
        .replace(/^(?:değiştir|degistir|güncelle|guncelle|ekle|ayarla|yaz)\s+/iu, "")
        .replace(/\s+(?:yap|olsun)\s*[.!]?\s*$/iu, "")
        .trim();
    }
  }

  if (alan.anahtar === "il") {
    const yer = ilIlceCikar(input);
    if (yer?.il) return yer.il;
  }

  if (alan.anahtar === "ilce") {
    const yer = ilIlceCikar(input);
    if (yer?.ilce) return yer.ilce;
  }

  return extractVixrexValue(input, alan);
}

export function vixrexSunucuNluGerekliMi(
  input: string,
  yerelSonuc: VixrexPipelineResult,
): boolean {
  const temiz = input.trim();
  if (temiz.length < 4) return false;
  if (
    yerelSonuc.outcome === "blockedLegal" ||
    yerelSonuc.outcome === "needsSpecialFlow"
  ) {
    return false;
  }
  if (yerelSonuc.outcome === "handled") {
    if ((yerelSonuc.tumu?.length ?? 0) === 1 && /[,;]/.test(temiz)) {
      const serbest = serbestMetindenAlanlariCikar(temiz);
      const konumGrubuVar = Boolean(serbest.ilAdi || serbest.ilceAdi || serbest.adres);
      const bagimsizGrupSayisi = [
        konumGrubuVar,
        Boolean(serbest.whatsapp),
        Boolean(serbest.kategoriEtiketi),
        Boolean(serbest.calismaSaatleriMetni),
      ].filter(Boolean).length;
      if (bagimsizGrupSayisi > 1) return true;
    }
    return false;
  }
  if (vixrexDegisiklikIptaliMi(temiz) || vixrexYasalVeyaYayinEngeliMi(temiz)) {
    return false;
  }
  if (yerelSonuc.outcome === "notUnderstood") {
    return yerelSonuc.message === VIXREX_DOGAL_GENEL_SORU;
  }
  if (yerelSonuc.outcome === "needsClarification") {
    if (!yerelSonuc.anahtar && resolveVixrexIntentsAll(temiz).length > 1) {
      return true;
    }
    return temiz.split(/\s+/).length >= 4;
  }
  return false;
}

export async function handleVixrexNluMessage(input: string): Promise<VixrexPipelineResult> {
  const trimmed = input.trim();
  if (!trimmed) {
    return { outcome: "notUnderstood", message: VIXREX_DOGAL_GENEL_SORU };
  }
  if (vixrexYasalVeyaYayinEngeliMi(trimmed)) {
    return {
      outcome: "blockedLegal",
      message: VIXREX_YASAL_YAYIN_KILIT_MESAJI,
    };
  }

  const pending = await loadPending();

  // "Telefonu değiştirme" gibi kısa ve açık bir vazgeçme cümlesi alan adı
  // içerdiği için resolver'a bırakılırsa yeni bir değişiklik isteği sanılabilir.
  // Önce bu güvenli no-write kapısından geçir; varsa bekleyen soruyu da kapat.
  if (vixrexDegisiklikIptaliMi(trimmed)) {
    const pendingAlan = pending
      ? VIXREX_NIYET_SOZLUGU.find((a) => a.anahtar === pending.anahtar) ?? null
      : null;
    const baglam = vixrexBaglamsalCevapKarari(
      trimmed,
      pendingAlan
        ? {
            anahtar: pendingAlan.anahtar,
            etiket: pendingAlan.etiket,
            tip: pendingAlan.tip,
            eylem: pending?.eylem,
          }
        : null,
    );
    if (pending) await clearPending();
    return { outcome: "needsClarification", message: baglam.mesaj };
  }

  // Önceki soru varsa kısa cevabı o bağlamla birlikte değerlendir. Yeni bir
  // alan açıkça söylenmişse pending'e zorlamayız; normal niyet çözümü devralır.
  if (pending) {
    const alan = VIXREX_NIYET_SOZLUGU.find((a) => a.anahtar === pending.anahtar) ?? null;
    if (alan) {
      const resolved = resolveVixrexIntent(trimmed) ?? resolveNaturalToggleIntents(trimmed)[0] ?? null;
      if (!resolved) {
        const baglam = vixrexBaglamsalCevapKarari(trimmed, {
          anahtar: alan.anahtar,
          etiket: alan.etiket,
          tip: alan.tip,
          eylem: pending.eylem,
        });

        if (baglam.karar === "iptal" || baglam.karar === "ayni_kalsin") {
          await clearPending();
          return { outcome: "needsClarification", message: baglam.mesaj };
        }

        if (!baglam.yazma) {
          if (baglam.karar === "kaldirma_onayi" && pending.eylem !== "kaldir") {
            await savePending(alan, "kaldir");
          }
          return {
            outcome: "needsClarification",
            message: baglam.mesaj,
            anahtar: alan.anahtar,
          };
        }

        if (needsSpecialFlow(alan.anahtar)) {
          const yer = ilIlceCikar(trimmed);
          return {
            outcome: "needsSpecialFlow",
            message: clarifyAsk(alan),
            anahtar: alan.anahtar,
            ...(alan.anahtar === "il" && yer?.il
              ? { deger: yer.il }
              : alan.anahtar === "ilce" && yer?.ilce
              ? { deger: yer.ilce }
              : {}),
          };
        }

        const pendingDeger = baglam.karar === "kaldir" ? null : baglam.deger ?? trimmed;
        const v = validateField(alan.anahtar, pendingDeger);
        if (!v.ok) {
          return {
            outcome: "needsClarification",
            message: (v as { hata: string }).hata,
            anahtar: alan.anahtar,
          };
        }
        await clearPending();
        const kesin = (v as { deger: unknown }).deger;
        return {
          outcome: "handled",
          message:
            baglam.karar === "kaldir"
              ? `${alan.etiket} bilgisini kaldırdım.`
              : clarifySuccess(alan, kesin ?? pendingDeger),
          anahtar: alan.anahtar,
          deger: kesin,
          tumu: [{ anahtar: alan.anahtar, kolon: alan.kolon, deger: kesin }],
        };
      }
    }
  }

  const all = mergeIntentLists(resolveVixrexIntentsAll(trimmed), resolveNaturalToggleIntents(trimmed));
  if (all.length === 0) {
    // Flutter Companion aynı durumda ChatbotService'e düşer. Next.js de aynı
    // shared/vixrex_mesajlar.json kaynağından yalnız güvenli sabit rehber
    // cevabını üretir. Outcome notUnderstood kalır: bu dal ASLA alan yazmaz.
    const genel = vixrexGeneralFallback(trimmed);
    return {
      outcome: "notUnderstood",
      message: genel?.message ?? VIXREX_DOGAL_GENEL_SORU,
    };
  }
  if (all.length > 1) {
    const ok: Array<{ alan: VixrexNiyetAlan; deger: unknown }> = [];
    const hatalar: string[] = [];
    const degersizAlanlar: VixrexNiyetAlan[] = [];
    let ozelAkisVar = false;
    for (const a of all) {
      if (needsSpecialFlow(a.anahtar)) { ozelAkisVar = true; hatalar.push(`${a.etiket} için panelden devam et`); continue; }
      const ham = extractPipelineValue(trimmed, a);
      if (ham === null || ham === "") { degersizAlanlar.push(a); continue; }
      const v = validateField(a.anahtar, ham);
      if (!v.ok) { degersizAlanlar.push(a); hatalar.push((v as { hata: string }).hata); continue; }
      ok.push({ alan: a, deger: (v as { deger: unknown }).deger ?? ham });
    }

    // Çoklu niyette kısmi başarı güvenli değildir: kullanıcı iki alan
    // söylediyse birini sessizce atıp diğerini kaydetmek yerine tüm mesaj
    // netleştirilir. Böylece Flutter ile aynı "bir hata → hiçbir yazım" kuralı.
    if (ok.length === 0 || ozelAkisVar) {
      const tumu = hatalar.length > 0
        ? hatalar
        : degersizAlanlar.map((a) => `${a.etiket} için değer bulunamadı`);
      return {
        outcome: "needsClarification",
        message: tumu.join("\n") || VIXREX_DOGAL_GENEL_SORU,
      };
    }

    await clearPending();
    const basarilar = ok.map(({ alan, deger }) => clarifySuccess(alan, deger));
    const anlasilmayan = degersizAlanlar.map(
      (a) => `"${a.etiket}" için bir değer bulamadım, onu ayrıca yazar mısın?`,
    );
    const metin = [...basarilar, ...anlasilmayan].join("\n");
    return {
      outcome: "handled",
      message: metin,
      anahtar: ok[0].alan.anahtar,
      deger: ok[0].deger,
      tumu: ok.map(({ alan, deger }) => ({ anahtar: alan.anahtar, kolon: alan.kolon, deger })),
    };
  }
  const alan = all[0];
  if (needsSpecialFlow(alan.anahtar)) {
    const yer = ilIlceCikar(trimmed);
    await savePending(alan);
    return {
      outcome: "needsSpecialFlow",
      message: clarifyAsk(alan),
      anahtar: alan.anahtar,
      ...(alan.anahtar === "il" && yer?.il
        ? { deger: yer.il }
        : alan.anahtar === "ilce" && yer?.ilce
        ? { deger: yer.ilce }
        : {}),
    };
  }
  const ham = extractPipelineValue(trimmed, alan);
  if (ham === null || ham === "") {
    await savePending(alan);
    return { outcome: "needsClarification", message: clarifyAsk(alan), anahtar: alan.anahtar };
  }
  const v = validateField(alan.anahtar, ham);
  if (!v.ok) return { outcome: "needsClarification", message: (v as { hata: string }).hata, anahtar: alan.anahtar };
  await clearPending();
  const kesinDeger = (v as { deger: unknown }).deger ?? ham;
  return {
    outcome: "handled",
    message: clarifySuccess(alan, kesinDeger),
    anahtar: alan.anahtar,
    deger: kesinDeger,
    tumu: [{ anahtar: alan.anahtar, kolon: alan.kolon, deger: kesinDeger }],
  };
}

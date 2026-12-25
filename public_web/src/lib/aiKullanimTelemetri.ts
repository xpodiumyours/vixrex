import type { SupabaseClient } from "@supabase/supabase-js";
import {
  GOOGLE_ARAMA_SORGU_BIRIM_USD,
  geminiTahminiTokenMaliyeti,
} from "@/lib/faturaPrizAyarlari";

export interface AiKullanimParcasi {
  model: string;
  girdiToken: number;
  onbellekGirdiToken: number;
  ciktiToken: number;
  akilToken: number;
  aracGirdiToken: number;
  toplamToken: number;
  aramaSorguSayisi: number;
  tokenMaliyetiUsd: number | null;
}

export interface AiKullanimOzeti {
  model: string;
  girdiToken: number;
  onbellekGirdiToken: number;
  ciktiToken: number;
  akilToken: number;
  toplamToken: number;
  aramaSorguSayisi: number;
  tokenMaliyetiUsd: number | null;
  aramaMaliyetiUsd: number;
  toplamMaliyetUsd: number | null;
  maliyetUsd: number | null;
  sureMs: number;
  kaydedildiAt: string;
}

function tokenSayisi(deger: unknown): number {
  return typeof deger === "number" && Number.isFinite(deger) && deger > 0
    ? Math.trunc(deger)
    : 0;
}

function aramaCagrisiSay(bloklar: unknown[]): { bulundu: boolean; sayi: number } {
  let bulundu = false;
  let sayi = 0;
  for (const blok of bloklar) {
    if (!blok || typeof blok !== "object") continue;
    const kayit = blok as Record<string, unknown>;
    if (kayit.type === "google_search_call") {
      bulundu = true;
      const args =
        kayit.arguments && typeof kayit.arguments === "object" && !Array.isArray(kayit.arguments)
          ? (kayit.arguments as Record<string, unknown>)
          : null;
      sayi += Array.isArray(args?.queries)
        ? args.queries.filter((q) => typeof q === "string" && q.trim().length > 0).length
        : 1;
      continue;
    }
    if (kayit.type === "model_output" && Array.isArray(kayit.content)) {
      const alt = aramaCagrisiSay(kayit.content);
      if (alt.bulundu) {
        bulundu = true;
        sayi += alt.sayi;
      }
    }
  }
  return { bulundu, sayi };
}

function aramaSorguSayisiniCoz(veri: Record<string, unknown> | null): number {
  if (!veri) return 0;
  const usage =
    veri.usage && typeof veri.usage === "object" && !Array.isArray(veri.usage)
      ? (veri.usage as Record<string, unknown>)
      : null;
  if (usage && Array.isArray(usage.grounding_tool_count)) {
    let toplam = 0;
    let bulundu = false;
    for (const oge of usage.grounding_tool_count) {
      if (!oge || typeof oge !== "object") continue;
      const kayit = oge as { type?: unknown; count?: unknown };
      if (
        kayit.type === "google_search" &&
        typeof kayit.count === "number" &&
        Number.isFinite(kayit.count)
      ) {
        bulundu = true;
        toplam += Math.max(0, Math.trunc(kayit.count));
      }
    }
    if (bulundu) return toplam;
  }
  const adim = aramaCagrisiSay(Array.isArray(veri.steps) ? veri.steps : []);
  if (adim.bulundu) return adim.sayi;
  return aramaCagrisiSay(Array.isArray(veri.outputs) ? veri.outputs : []).sayi;
}

export function interactionKullanimParcasiniCoz(
  veri: Record<string, unknown> | null,
  varsayilanModel: string,
): AiKullanimParcasi {
  const usage =
    veri?.usage && typeof veri.usage === "object" && !Array.isArray(veri.usage)
      ? (veri.usage as Record<string, unknown>)
      : null;
  const meta =
    veri?.usageMetadata &&
    typeof veri.usageMetadata === "object" &&
    !Array.isArray(veri.usageMetadata)
      ? (veri.usageMetadata as Record<string, unknown>)
      : null;

  const girdiToken = usage
    ? tokenSayisi(usage.total_input_tokens ?? usage.input_tokens)
    : tokenSayisi(meta?.promptTokenCount);
  const onbellekGirdiToken = usage
    ? tokenSayisi(usage.total_cached_tokens ?? usage.cached_tokens)
    : tokenSayisi(meta?.cachedContentTokenCount);
  const ciktiToken = usage
    ? tokenSayisi(usage.total_output_tokens ?? usage.output_tokens)
    : tokenSayisi(meta?.candidatesTokenCount);
  const akilToken = usage
    ? tokenSayisi(usage.total_thought_tokens ?? usage.thought_tokens)
    : tokenSayisi(meta?.thoughtsTokenCount);
  const aracGirdiToken = usage
    ? tokenSayisi(usage.total_tool_use_tokens ?? usage.tool_use_tokens)
    : tokenSayisi(meta?.toolUsePromptTokenCount);
  const faturalananGirdiToken = usage ? girdiToken : girdiToken + aracGirdiToken;
  const hamToplam = usage
    ? tokenSayisi(usage.total_tokens)
    : tokenSayisi(meta?.totalTokenCount);
  const toplamToken =
    hamToplam > 0 ? hamToplam : faturalananGirdiToken + ciktiToken + akilToken;
  const hamModel =
    typeof veri?.model === "string" && veri.model.trim()
      ? veri.model.trim()
      : typeof veri?.modelVersion === "string" && veri.modelVersion.trim()
        ? veri.modelVersion.trim()
        : varsayilanModel;
  const tokenMaliyetiUsd = geminiTahminiTokenMaliyeti(hamModel, {
    faturalananGirdiToken,
    onbellekGirdiToken,
    ciktiToken,
    akilToken,
    toplamToken,
  });

  return {
    model: hamModel,
    girdiToken,
    onbellekGirdiToken,
    ciktiToken,
    akilToken,
    aracGirdiToken,
    toplamToken,
    aramaSorguSayisi: aramaSorguSayisiniCoz(veri),
    tokenMaliyetiUsd,
  };
}

export function aiKullanimOzetleriniBirlestir(
  parcalar: readonly AiKullanimParcasi[],
  baslangicMs: number,
  varsayilanModel: string,
): AiKullanimOzeti {
  let model = varsayilanModel;
  let girdiToken = 0;
  let onbellekGirdiToken = 0;
  let ciktiToken = 0;
  let akilToken = 0;
  let toplamToken = 0;
  let aramaSorguSayisi = 0;
  let tokenMaliyetiToplam = 0;
  let tokenMaliyetiBilinen = false;

  for (const p of parcalar) {
    if (p.model) model = p.model;
    girdiToken += p.girdiToken;
    onbellekGirdiToken += p.onbellekGirdiToken;
    ciktiToken += p.ciktiToken;
    akilToken += p.akilToken;
    toplamToken += p.toplamToken;
    aramaSorguSayisi += p.aramaSorguSayisi;
    if (typeof p.tokenMaliyetiUsd === "number") {
      tokenMaliyetiToplam += p.tokenMaliyetiUsd;
      tokenMaliyetiBilinen = true;
    }
  }

  const tokenMaliyetiUsd = tokenMaliyetiBilinen
    ? Number(tokenMaliyetiToplam.toFixed(6))
    : null;
  const aramaMaliyetiUsd = Number(
    (aramaSorguSayisi * GOOGLE_ARAMA_SORGU_BIRIM_USD).toFixed(6),
  );
  const toplamMaliyetUsd =
    tokenMaliyetiUsd !== null || aramaSorguSayisi > 0
      ? Number(((tokenMaliyetiUsd ?? 0) + aramaMaliyetiUsd).toFixed(6))
      : null;

  return {
    model,
    girdiToken,
    onbellekGirdiToken,
    ciktiToken,
    akilToken,
    toplamToken,
    aramaSorguSayisi,
    tokenMaliyetiUsd,
    aramaMaliyetiUsd,
    toplamMaliyetUsd,
    maliyetUsd: toplamMaliyetUsd,
    sureMs: Math.max(0, Date.now() - baslangicMs),
    kaydedildiAt: new Date().toISOString(),
  };
}

export function aiOzetListesiniBirlestir(
  ozetler: readonly (AiKullanimOzeti | null | undefined)[],
): AiKullanimOzeti | null {
  const gecerliler = ozetler.filter((o): o is AiKullanimOzeti => Boolean(o));
  if (gecerliler.length === 0) return null;
  const sonModel = gecerliler[gecerliler.length - 1]!.model;
  const parcalar: AiKullanimParcasi[] = gecerliler.map((o) => ({
    model: o.model,
    girdiToken: o.girdiToken,
    onbellekGirdiToken: o.onbellekGirdiToken,
    ciktiToken: o.ciktiToken,
    akilToken: o.akilToken,
    aracGirdiToken: 0,
    toplamToken: o.toplamToken,
    aramaSorguSayisi: o.aramaSorguSayisi,
    tokenMaliyetiUsd: o.tokenMaliyetiUsd,
  }));
  const toplamSure = gecerliler.reduce((acc, o) => acc + o.sureMs, 0);
  const birlesik = aiKullanimOzetleriniBirlestir(parcalar, Date.now(), sonModel);
  return {
    ...birlesik,
    sureMs: toplamSure,
  };
}

export async function aiKullanimTelemetrisiniKaydet(
  admin: SupabaseClient,
  params: {
    storeId: string;
    action: string;
    ozet: AiKullanimOzeti;
    detay?: Record<string, unknown>;
  },
): Promise<void> {
  if (!params.storeId) return;
  try {
    const { error } = await admin.from("audit_logs").insert({
      action: params.action,
      target_type: "store",
      target_id: params.storeId,
      metadata: {
        ...params.ozet,
        ...(params.detay ?? {}),
      },
    });
    if (error) {
      console.warn("[aiKullanimTelemetri] audit_logs yazilamadi:", error.message);
    }
  } catch (hata) {
    console.warn(
      "[aiKullanimTelemetri] audit_logs kayit atlandi:",
      hata instanceof Error ? hata.message : String(hata),
    );
  }
}

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  KATMAN_SOZLESMELERI,
  katmanKotalariniAl,
  type KatmanKotalari,
  type PaketKatmanKodu,
} from "./fiyatlandirma";

const GUN_MS = 24 * 60 * 60 * 1000;
const DENEME_GUN = KATMAN_SOZLESMELERI.tanisma.denemeGun ?? 14;
const EK_BEKLEME_GUN = 3;

const UCRETLI_KATMANLAR: ReadonlySet<string> = new Set([
  "esnaf_vitrin",
  "buyuyen_magaza",
  "pro_magaza",
]);

const TAM_KOLONLAR =
  "id, slug, created_at, trial_started_at, premium_expires_at, plan_tier, billing_cycle, extra_invoice_credits, extra_invoice_line_credits";
const YEDEK_KOLONLAR = "id, slug, created_at, premium_expires_at";

export interface MagazaPaketGirdisi {
  created_at?: string | null;
  trial_started_at?: string | null;
  premium_expires_at?: string | null;
  plan_tier?: string | null;
  billing_cycle?: string | null;
  extra_invoice_credits?: number | null;
  extra_invoice_line_credits?: number | null;
}

export interface MagazaPaketDurumu {
  katman: PaketKatmanKodu;
  kotalar: KatmanKotalari;
  ucretliAktif: boolean;
  denemeAktif: boolean;
  pasifKartvizit: boolean;
  ekFaturaAdet: number;
  ekFaturaSatir: number;
  bazFaturaAdetTavani: number;
  bazFaturaSatirTavani: number;
  toplamFaturaAdetTavani: number;
  toplamFaturaSatirTavani: number;
}

export interface MagazaPaketFiltresi {
  storeId?: string;
  slug?: string;
}

export type UrunKapasitesiDurumu = "uygun" | "dolu" | "olculemedi";

function tarihMs(deger: string | null | undefined): number | null {
  if (typeof deger !== "string" || !deger.trim()) return null;
  const ms = Date.parse(deger);
  return Number.isFinite(ms) ? ms : null;
}

function ucretliKatmanKodu(planTier: string | null | undefined): PaketKatmanKodu {
  return planTier && UCRETLI_KATMANLAR.has(planTier)
    ? (planTier as PaketKatmanKodu)
    : "buyuyen_magaza";
}

function kontor(deger: number | null | undefined): number {
  return Math.max(0, Math.trunc(Number(deger ?? 0) || 0));
}

export function cozMagazaPaketDurumu(
  magaza: MagazaPaketGirdisi | null | undefined,
  simdiMs = Date.now(),
): MagazaPaketDurumu {
  const bitisMs = tarihMs(magaza?.premium_expires_at);
  const denemeBaslangicHam = magaza?.trial_started_at ?? magaza?.created_at;
  const denemeBaslangicMs =
    denemeBaslangicHam === undefined ? undefined : tarihMs(denemeBaslangicHam);

  let katman: PaketKatmanKodu;
  let ucretliAktif = false;
  let denemeAktif = false;

  if (bitisMs !== null && bitisMs > simdiMs) {
    ucretliAktif = true;
    katman = ucretliKatmanKodu(magaza?.plan_tier);
  } else if (magaza?.plan_tier === "pasif_kartvizit") {
    katman = "pasif_kartvizit";
  } else if (bitisMs !== null) {
    katman =
      simdiMs - bitisMs <= EK_BEKLEME_GUN * GUN_MS
        ? ucretliKatmanKodu(magaza?.plan_tier)
        : "pasif_kartvizit";
  } else if (denemeBaslangicHam === undefined) {
    katman = "tanisma";
    denemeAktif = true;
  } else if (
    denemeBaslangicMs === null ||
    denemeBaslangicMs === undefined ||
    simdiMs - denemeBaslangicMs > DENEME_GUN * GUN_MS
  ) {
    katman = "pasif_kartvizit";
  } else {
    katman = "tanisma";
    denemeAktif = true;
  }

  const kotalar = katmanKotalariniAl(katman);
  const ekFaturaAdet = kontor(magaza?.extra_invoice_credits);
  const ekFaturaSatir = kontor(magaza?.extra_invoice_line_credits);
  const pasifKartvizit = katman === "pasif_kartvizit";

  return {
    katman,
    kotalar,
    ucretliAktif,
    denemeAktif,
    pasifKartvizit,
    ekFaturaAdet,
    ekFaturaSatir,
    bazFaturaAdetTavani: kotalar.faturaAdet,
    bazFaturaSatirTavani: kotalar.faturaSatir,
    toplamFaturaAdetTavani: pasifKartvizit ? 0 : kotalar.faturaAdet + ekFaturaAdet,
    toplamFaturaSatirTavani: pasifKartvizit ? 0 : kotalar.faturaSatir + ekFaturaSatir,
  };
}

export async function okuMagazaPaketDurumu(
  admin: SupabaseClient,
  filtre: MagazaPaketFiltresi,
  simdiMs = Date.now(),
): Promise<MagazaPaketDurumu> {
  const sorgula = (kolonlar: string) => {
    const temel = admin.from("stores").select(kolonlar);
    const sorgu = filtre.storeId
      ? temel.eq("id", filtre.storeId)
      : temel.eq("slug", filtre.slug ?? "");
    return sorgu.maybeSingle();
  };

  let tamVeri: MagazaPaketGirdisi | null = null;
  let tamHataVar = true;
  try {
    const { data, error } = await sorgula(TAM_KOLONLAR);
    tamVeri = (data ?? null) as MagazaPaketGirdisi | null;
    tamHataVar = Boolean(error);
  } catch {
    tamHataVar = true;
  }
  if (!tamHataVar) return cozMagazaPaketDurumu(tamVeri, simdiMs);

  try {
    const { data, error } = await sorgula(YEDEK_KOLONLAR);
    if (!error) return cozMagazaPaketDurumu(data as MagazaPaketGirdisi | null, simdiMs);
  } catch {
    throw new Error("STORE_PLAN_LOOKUP_FAILED");
  }
  throw new Error("STORE_PLAN_LOOKUP_FAILED");
}

export async function gorunurUrunSayisi(
  admin: SupabaseClient,
  storeId: string,
): Promise<number | null> {
  try {
    const temel = admin
      .from("products")
      .select("id", { count: "exact", head: true });
    const sorgu =
      typeof (temel as unknown as { eq?: unknown }).eq === "function"
        ? temel.eq("store_id", storeId).eq("is_visible", true)
        : temel;
    const { count, error } = await sorgu;
    if (error) return null;
    return typeof count === "number" && Number.isFinite(count) ? count : 0;
  } catch {
    return null;
  }
}

export async function gorunurUrunKapasitesi(
  admin: SupabaseClient,
  storeId: string,
  eklenecek: number,
  tavan: number,
): Promise<UrunKapasitesiDurumu> {
  const mevcut = await gorunurUrunSayisi(admin, storeId);
  if (mevcut === null) return "olculemedi";
  return mevcut + Math.max(0, eklenecek) > tavan ? "dolu" : "uygun";
}

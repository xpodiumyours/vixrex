import type { SupabaseClient } from "@supabase/supabase-js";
import { faturaSatirTavaniKesmeAktifMi } from "@/lib/faturaPrizAyarlari";

export interface FaturaSatirTavanSonucu<T> {
  satirlar: T[];
  okunanSatirSayisi: number;
  kirpilanSatirSayisi: number;
  uyariMetni: string | null;
}

export function faturaSatirlariniTavanaKirp<T>(
  satirlar: readonly T[],
  maksSatirHakki?: number | null,
): FaturaSatirTavanSonucu<T> {
  const okunanSatirSayisi = satirlar.length;
  if (
    !faturaSatirTavaniKesmeAktifMi() ||
    typeof maksSatirHakki !== "number" ||
    !Number.isInteger(maksSatirHakki) ||
    maksSatirHakki <= 0 ||
    okunanSatirSayisi <= maksSatirHakki
  ) {
    return {
      satirlar: [...satirlar],
      okunanSatirSayisi,
      kirpilanSatirSayisi: 0,
      uyariMetni: null,
    };
  }
  const kirpilanSatirSayisi = okunanSatirSayisi - maksSatirHakki;
  return {
    satirlar: satirlar.slice(0, maksSatirHakki),
    okunanSatirSayisi,
    kirpilanSatirSayisi,
    uyariMetni: `Faturanızda ${okunanSatirSayisi} ürün satırı okundu; paketinizin kalan ${maksSatirHakki} satır hakkı kapsamında ilk ${maksSatirHakki} ürün işlendi. Kalan ${kirpilanSatirSayisi} satır için paket yükseltebilir veya ek fatura paketi alabilirsiniz.`,
  };
}

export function tasanEkSatirSayisi(
  islenenSatir: number,
  bazKalanSatir: unknown,
  kalanEkSatir: unknown,
): number {
  if (
    typeof bazKalanSatir !== "number" ||
    !Number.isFinite(bazKalanSatir) ||
    typeof kalanEkSatir !== "number" ||
    !Number.isFinite(kalanEkSatir)
  ) {
    return 0;
  }
  const baz = Math.max(0, Math.trunc(bazKalanSatir));
  const ek = Math.max(0, Math.trunc(kalanEkSatir));
  const asim = Math.max(0, Math.trunc(islenenSatir) - baz);
  return Math.min(ek, asim);
}

export async function faturaEkSatirKredisiDus(
  admin: SupabaseClient,
  storeId: string,
  islenenSatir: number,
  discoveryState: Record<string, unknown>,
): Promise<{ dusulen: number; dusulemedi: boolean }> {
  const tasanEkSatir = tasanEkSatirSayisi(
    islenenSatir,
    discoveryState.bazKalanSatir,
    discoveryState.kalanEkSatir,
  );
  if (tasanEkSatir <= 0 || typeof (admin as { rpc?: unknown }).rpc !== "function") {
    return { dusulen: 0, dusulemedi: false };
  }
  try {
    const { error } = await admin.rpc("consume_store_extra_invoice_credit", {
      p_store_id: storeId,
      p_adet: 0,
      p_satir: tasanEkSatir,
    });
    if (error) {
      console.error("[fatura-arka-plan] ek satir kredisi dusulemedi", {
        code: (error as { code?: unknown }).code ?? "EXTRA_LINE_CREDIT_CONSUME_FAILED",
      });
      return { dusulen: 0, dusulemedi: true };
    }
    return { dusulen: tasanEkSatir, dusulemedi: false };
  } catch (hata) {
    console.error("[fatura-arka-plan] ek satir kredisi dusum hatasi", {
      hata: hata instanceof Error ? hata.message : String(hata),
    });
    return { dusulen: 0, dusulemedi: true };
  }
}

export async function faturaEkSatirKredisiIadeEt(
  admin: SupabaseClient,
  storeId: string,
  tasanEkSatir: number,
): Promise<void> {
  if (tasanEkSatir <= 0 || typeof (admin as { rpc?: unknown }).rpc !== "function") return;
  try {
    const { error } = await admin.rpc("refund_store_extra_invoice_credit", {
      p_store_id: storeId,
      p_adet: 0,
      p_satir: tasanEkSatir,
    });
    if (error) {
      console.error("[fatura-arka-plan] ek satir kredisi iade edilemedi", {
        code: (error as { code?: unknown }).code ?? "EXTRA_LINE_CREDIT_REFUND_FAILED",
      });
    }
  } catch (hata) {
    console.error("[fatura-arka-plan] ek satir kredisi iade hatasi", {
      hata: hata instanceof Error ? hata.message : String(hata),
    });
  }
}

export interface FaturaOzetGirdisi {
  islemKimligi: string;
  satirSayisi: number;
  kartSayisi: number;
  gorselliSayisi: number | null;
  sureSaniye: number | null;
  hataKodu?: string | null;
}

export function faturaOzetSatiri(girdi: FaturaOzetGirdisi): string {
  const sure = girdi.sureSaniye === null ? "?" : String(Math.max(0, Math.round(girdi.sureSaniye)));
  const gorselli = girdi.gorselliSayisi === null ? "?" : String(girdi.gorselliSayisi);
  return `Fatura ${girdi.islemKimligi} → ${girdi.satirSayisi} satır → ${girdi.kartSayisi} kart → ${gorselli} görselli → ${sure} sn → hata: ${girdi.hataKodu || "yok"}`;
}

export async function faturaBaslangicZamani(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
): Promise<string | null> {
  try {
    const { data } = await admin.from("invoice_jobs").select("created_at")
      .eq("id", islemKimligi).eq("store_id", storeId).maybeSingle();
    const zaman = data?.created_at;
    return typeof zaman === "string" && Number.isFinite(Date.parse(zaman)) ? zaman : null;
  } catch {
    return null;
  }
}

export function gecenSaniye(baslangic: string | null): number | null {
  if (!baslangic) return null;
  const fark = Date.now() - Date.parse(baslangic);
  return Number.isFinite(fark) && fark >= 0 ? fark / 1000 : null;
}

function hataliOzetMi(ozet: string): boolean {
  return /hata:\s*(?!yok\b)\S+/i.test(ozet);
}

export function tamamlanmisOzetSatiri(discoveryState: unknown): string | null {
  if (!discoveryState || typeof discoveryState !== "object") return null;
  const ozet = (discoveryState as Record<string, unknown>).ozetSatiri;
  if (typeof ozet !== "string") return null;
  const temiz = ozet.trim();
  return temiz && !hataliOzetMi(temiz) ? temiz : null;
}

export async function mevcutFaturaOzeti(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
): Promise<string | null> {
  try {
    const { data } = await admin.from("invoice_jobs").select("discovery_state")
      .eq("id", islemKimligi).eq("store_id", storeId).maybeSingle();
    return tamamlanmisOzetSatiri(data?.discovery_state);
  } catch {
    return null;
  }
}

export async function faturaOzetiniKaydet(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
  ozetSatiri: string,
): Promise<string> {
  try {
    const { data } = await admin.from("invoice_jobs").select("discovery_state")
      .eq("id", islemKimligi).eq("store_id", storeId).maybeSingle();
    if (!data) return ozetSatiri;
    const mevcut = data.discovery_state && typeof data.discovery_state === "object"
      ? data.discovery_state as Record<string, unknown> : {};
    const donmusOzet = tamamlanmisOzetSatiri(mevcut);
    if (donmusOzet && !hataliOzetMi(ozetSatiri)) return donmusOzet;
    await admin.from("invoice_jobs").update({ discovery_state: { ...mevcut, ozetSatiri } })
      .eq("id", islemKimligi).eq("store_id", storeId);
    return ozetSatiri;
  } catch {
    return ozetSatiri;
  }
}

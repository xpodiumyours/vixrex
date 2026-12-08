import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ureticiGorselAlanAdiCikar,
  type GorselHakDurumu,
} from "@/lib/faturaGorselHakDenetimi";
import { yonetilenUrunGorseliMi } from "@/lib/productImagePolicy";
import { sanitizePermissionText } from "@/lib/supplierPermissionRequest";

export type HavuzHakDurumu = "verified_supplier_permission" | "verified_feed_terms";

export interface UreticiGtinHavuzKaydi {
  gtin: string;
  brand: string;
  canonicalName: string;
  description: string;
  manufacturerDomain: string;
  productPageUrl: string;
  r2ImageUrls: string[];
  youtubeVideoUrl: string | null;
  rightsStatus: HavuzHakDurumu;
}

const KANONIK_MAGAZA_KODU_RE = /^VIXREX-[0-9A-F]{8}$/;
const GECERLI_GTIN_UZUNLUKLARI = new Set([8, 12, 13, 14]);

export function kanonikMagazaKodu(
  storeId: string,
  mevcutKod?: string | null,
): string {
  const aday = typeof mevcutKod === "string" ? mevcutKod.trim().toUpperCase() : "";
  if (KANONIK_MAGAZA_KODU_RE.test(aday)) {
    return aday;
  }
  const hex = String(storeId ?? "")
    .replace(/[^0-9a-fA-F]/g, "")
    .slice(0, 8)
    .toUpperCase();
  if (hex.length === 8) {
    return `VIXREX-${hex}`;
  }
  const yedek = String(storeId ?? "")
    .replace(/[^0-9a-zA-Z]/g, "")
    .slice(0, 8)
    .toUpperCase()
    .padEnd(8, "0");
  return `VIXREX-${yedek}`;
}

export function kanonikGtinDogrula(barkod: unknown): string | null {
  if (typeof barkod !== "string" && typeof barkod !== "number") return null;
  const rakamlar = String(barkod).trim().replace(/[\s-]+/g, "");
  if (!/^\d+$/.test(rakamlar) || !GECERLI_GTIN_UZUNLUKLARI.has(rakamlar.length)) {
    return null;
  }
  if (/^0+$/.test(rakamlar)) return null;

  const sonIndeks = rakamlar.length - 1;
  const beklenenKontrol = Number(rakamlar[sonIndeks]);
  let toplam = 0;
  for (let i = 0; i < sonIndeks; i += 1) {
    const hane = Number(rakamlar[sonIndeks - 1 - i]);
    toplam += hane * (i % 2 === 0 ? 3 : 1);
  }
  const hesaplanan = (10 - (toplam % 10)) % 10;
  return hesaplanan === beklenenKontrol ? rakamlar : null;
}

function havuzHakDurumuMu(durum: unknown): durum is HavuzHakDurumu {
  return durum === "verified_supplier_permission" || durum === "verified_feed_terms";
}

function gecerliYoutubeUrl(deger: unknown): string | null {
  if (typeof deger !== "string") return null;
  const temiz = deger.trim();
  if (!temiz) return null;
  try {
    const parsed = new URL(temiz);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "youtube.com" || host === "youtu.be" || host === "youtube-nocookie.com") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export async function ureticiGtinHavuzundanOku(
  admin: SupabaseClient,
  barkod: unknown,
): Promise<UreticiGtinHavuzKaydi | null> {
  const gtin = kanonikGtinDogrula(barkod);
  if (!gtin || typeof (admin as { from?: unknown })?.from !== "function") return null;

  try {
    const sorgu = admin.from("manufacturer_gtin_pool");
    if (!sorgu || typeof sorgu.select !== "function") return null;
    const secim = sorgu.select(
      "gtin,brand,canonical_name,description,manufacturer_domain,product_page_url,r2_image_urls,youtube_video_url,rights_status",
    );
    if (!secim || typeof secim.eq !== "function") return null;
    const filtre = secim.eq("gtin", gtin);
    if (!filtre || typeof filtre.maybeSingle !== "function") return null;
    const { data, error } = await filtre.maybeSingle();
    if (error || !data) return null;

    const kayit = data as Record<string, unknown>;
    if (!havuzHakDurumuMu(kayit.rights_status)) return null;

    const r2ImageUrls = Array.isArray(kayit.r2_image_urls)
      ? kayit.r2_image_urls
          .filter((u): u is string => typeof u === "string")
          .map((u) => u.trim())
          .filter((u) => yonetilenUrunGorseliMi(u))
      : [];
    if (r2ImageUrls.length === 0) return null;

    const canonicalName = sanitizePermissionText(kayit.canonical_name);
    const manufacturerDomain = ureticiGorselAlanAdiCikar(kayit.manufacturer_domain);
    if (!canonicalName || !manufacturerDomain) return null;

    return {
      gtin,
      brand: sanitizePermissionText(kayit.brand),
      canonicalName,
      description: sanitizePermissionText(kayit.description),
      manufacturerDomain,
      productPageUrl: typeof kayit.product_page_url === "string" ? kayit.product_page_url.trim() : "",
      r2ImageUrls,
      youtubeVideoUrl: gecerliYoutubeUrl(kayit.youtube_video_url),
      rightsStatus: kayit.rights_status,
    };
  } catch {
    return null;
  }
}

export async function ureticiGtinHavuzunaYaz(
  admin: SupabaseClient,
  girdi: {
    barkod: unknown;
    brand?: unknown;
    canonicalName: unknown;
    description?: unknown;
    manufacturerDomain: unknown;
    productPageUrl?: unknown;
    r2ImageUrls: readonly string[];
    youtubeVideoUrl?: unknown;
    rightsStatus: GorselHakDurumu;
  },
): Promise<boolean> {
  const gtin = kanonikGtinDogrula(girdi.barkod);
  if (!gtin || !havuzHakDurumuMu(girdi.rightsStatus)) return false;
  if (typeof (admin as { from?: unknown })?.from !== "function") return false;

  const manufacturerDomain = ureticiGorselAlanAdiCikar(girdi.manufacturerDomain);
  const canonicalName = sanitizePermissionText(girdi.canonicalName);
  if (!manufacturerDomain || !canonicalName) return false;

  const r2ImageUrls = [
    ...new Set(
      girdi.r2ImageUrls
        .map((u) => u.trim())
        .filter((u) => yonetilenUrunGorseliMi(u)),
    ),
  ];
  if (r2ImageUrls.length === 0) return false;

  const brand = sanitizePermissionText(girdi.brand);
  const description = sanitizePermissionText(girdi.description);
  const productPageUrl =
    typeof girdi.productPageUrl === "string" &&
    ureticiGorselAlanAdiCikar(girdi.productPageUrl) === manufacturerDomain
      ? girdi.productPageUrl.trim()
      : "";

  try {
    const tablo = admin.from("manufacturer_gtin_pool") as unknown as {
      upsert?: (
        values: Record<string, unknown>,
        opts?: { onConflict?: string },
      ) => Promise<{ error?: unknown }>;
    };
    if (!tablo || typeof tablo.upsert !== "function") return false;
    const { error } = await tablo.upsert(
      {
        gtin,
        brand,
        canonical_name: canonicalName,
        description,
        manufacturer_domain: manufacturerDomain,
        product_page_url: productPageUrl,
        r2_image_urls: r2ImageUrls,
        youtube_video_url: gecerliYoutubeUrl(girdi.youtubeVideoUrl),
        rights_status: girdi.rightsStatus,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "gtin" },
    );
    return !error;
  } catch {
    return false;
  }
}

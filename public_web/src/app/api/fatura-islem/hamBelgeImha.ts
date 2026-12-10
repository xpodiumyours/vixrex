import { createHash } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  GEMINI_INTERACTIONS_REVIZYON,
  geminiPrizAnahtari,
  googleFaturaInteractionSil,
} from "@/lib/faturaPriz";
import { imzaliR2Istek, r2Yapilandirmasi } from "@/lib/gorselDepo";

const KIMLIK_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA_URL_BASE64_RE = /^data:[^;,]+(?:;[^,]*)?;base64,/i;
const GEMINI_FILE_NAME_RE = /^files\/[A-Za-z0-9_-]{3,128}$/;
const GEMINI_FILE_URI_RE = /https:\/\/generativelanguage\.googleapis\.com\/[^\s"'/?#]*\/?files\/([A-Za-z0-9_-]{3,128})/i;
const UZAK_SILME_ZAMAN_ASIMI_MS = 10_000;
const VARSAYILAN_DEPO_KOVASI = "shelf-images";

const HAM_BELGE_DEPO_ANAHTARLARI = new Set([
  "rawstoragepath",
  "rawstoragepaths",
  "documentstoragepath",
  "documentstoragepaths",
  "belgedepoyolu",
  "belgedepoyollari",
  "hambelgeyolu",
  "hambelgeyollari",
  "rawfileurl",
  "rawinvoicepath",
  "storagepath",
]);

const HAM_YUK_ANAHTARLARI = new Set([
  ...HAM_BELGE_DEPO_ANAHTARLARI,
  "rawbase64",
  "rawdocument",
  "documentbase64",
  "invoicebase64",
  "fotograflar",
  "rawfiles",
  "rawpayload",
  "googleinteractionid",
  "googlefilename",
  "googlefilenames",
  "googlefileuri",
  "googlefileuris",
  "fileuri",
  "remotefiles",
]);

function anahtarNorm(anahtar: string): string {
  return anahtar.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function xmlKacir(deger: string): string {
  return deger
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function guvenliHamBelgeDepoYolu(yol: string, slug?: string): { bucket: string; key: string } | null {
  const ham = yol.trim();
  if (!ham || DATA_URL_BASE64_RE.test(ham)) return null;

  let temiz = ham;
  let bucket = VARSAYILAN_DEPO_KOVASI;

  if (/^https?:\/\//i.test(ham)) {
    try {
      const url = new URL(ham);
      const supaEslesme = /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/.exec(
        url.pathname,
      );
      if (supaEslesme) {
        bucket = decodeURIComponent(supaEslesme[1]);
        temiz = decodeURIComponent(supaEslesme[2]);
      } else {
        temiz = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
      }
    } catch {
      return null;
    }
  } else {
    temiz = ham.replace(/^\/+/, "");
    const ilkBolum = temiz.split("/")[0] ?? "";
    if (ilkBolum === "invoices" || ilkBolum === "raw-invoices" || ilkBolum === "fatura-belgeleri") {
      bucket = ilkBolum;
      temiz = temiz.slice(ilkBolum.length + 1);
    }
  }

  temiz = temiz.replace(/^\/+/, "").trim();
  if (!temiz || temiz.includes("..") || temiz.includes("\\")) return null;
  const kucuk = temiz.toLowerCase();
  if (kucuk === "_shared" || kucuk.startsWith("_shared/")) return null;
  if (/(?:^|\/)products(?:\/|$)/i.test(temiz)) return null;

  if (slug) {
    const guvenliSlug = slug.replace(/[^a-zA-Z0-9-]/g, "").toLowerCase();
    if (
      guvenliSlug &&
      bucket === VARSAYILAN_DEPO_KOVASI &&
      !kucuk.startsWith(`${guvenliSlug}/`) &&
      !kucuk.startsWith("invoices/") &&
      !kucuk.startsWith("fatura-ham/")
    ) {
      return null;
    }
  }

  return { bucket, key: temiz };
}

function geminiDosyaAdiniCoz(deger: unknown): string | null {
  if (typeof deger !== "string") return null;
  const temiz = deger.trim();
  if (!temiz) return null;
  if (GEMINI_FILE_NAME_RE.test(temiz)) return temiz;
  const uriEslesme = GEMINI_FILE_URI_RE.exec(temiz);
  if (uriEslesme?.[1]) return `files/${uriEslesme[1]}`;
  return null;
}

function kesifDurumundanIzleriTopla(
  durum: Record<string, unknown>,
  slug?: string,
): {
  interactionIdler: string[];
  geminiDosyalari: string[];
  depoNesneleri: Array<{ bucket: string; key: string }>;
} {
  const interactionIdler = new Set<string>();
  const geminiDosyalari = new Set<string>();
  const depoMap = new Map<string, { bucket: string; key: string }>();

  if (typeof durum.googleInteractionId === "string" && durum.googleInteractionId.trim()) {
    interactionIdler.add(durum.googleInteractionId.trim());
  }

  const gez = (deger: unknown, ustAnahtar: string, derinlik: number) => {
    if (derinlik > 5 || deger === null || deger === undefined) return;
    if (typeof deger === "string") {
      const dosyaAdi = geminiDosyaAdiniCoz(deger);
      if (dosyaAdi) geminiDosyalari.add(dosyaAdi);
      if (HAM_BELGE_DEPO_ANAHTARLARI.has(ustAnahtar)) {
        const cozulmus = guvenliHamBelgeDepoYolu(deger, slug);
        if (cozulmus) depoMap.set(`${cozulmus.bucket}:${cozulmus.key}`, cozulmus);
      }
      return;
    }
    if (Array.isArray(deger)) {
      for (const oge of deger) gez(oge, ustAnahtar, derinlik + 1);
      return;
    }
    if (typeof deger === "object") {
      for (const [k, v] of Object.entries(deger as Record<string, unknown>)) {
        gez(v, anahtarNorm(k), derinlik + 1);
      }
    }
  };

  gez(durum, "", 0);
  return {
    interactionIdler: [...interactionIdler],
    geminiDosyalari: [...geminiDosyalari],
    depoNesneleri: [...depoMap.values()],
  };
}

export function kesifDurumundanHamYukuTemizle(
  durum: Record<string, unknown>,
): { temizDurum: Record<string, unknown>; degisti: boolean } {
  let degisti = false;

  const temizle = (deger: unknown, derinlik: number): unknown => {
    if (derinlik > 6 || deger === null || deger === undefined) return deger;
    if (typeof deger === "string") {
      if (DATA_URL_BASE64_RE.test(deger.trim()) || geminiDosyaAdiniCoz(deger) !== null) {
        degisti = true;
        return null;
      }
      return deger;
    }
    if (Array.isArray(deger)) {
      const yeniDizi: unknown[] = [];
      for (const oge of deger) {
        if (typeof oge === "string" && (DATA_URL_BASE64_RE.test(oge.trim()) || geminiDosyaAdiniCoz(oge) !== null)) {
          degisti = true;
          continue;
        }
        yeniDizi.push(temizle(oge, derinlik + 1));
      }
      return yeniDizi;
    }
    if (typeof deger === "object") {
      const sonuc: Record<string, unknown> = {};
      for (const [anahtar, alt] of Object.entries(deger as Record<string, unknown>)) {
        const norm = anahtarNorm(anahtar);
        if (HAM_YUK_ANAHTARLARI.has(norm)) {
          degisti = true;
          continue;
        }
        if (norm === "belgeekleri" && alt && typeof alt === "object" && Object.keys(alt).length > 0) {
          degisti = true;
          sonuc[anahtar] = {};
          continue;
        }
        sonuc[anahtar] = temizle(alt, derinlik + 1);
      }
      return sonuc;
    }
    return deger;
  };

  const temizlenmis = temizle(durum, 0) as Record<string, unknown>;
  if (temizlenmis.hamBelgeImhaEdildi !== true) {
    temizlenmis.hamBelgeImhaEdildi = true;
    degisti = true;
  }
  return { temizDurum: temizlenmis, degisti };
}

async function googleUzakDosyaSil(dosyaAdi: string, fetcher?: typeof fetch): Promise<void> {
  const temizAd = geminiDosyaAdiniCoz(dosyaAdi);
  const anahtar = geminiPrizAnahtari();
  if (!temizAd || !anahtar) return;
  try {
    const zamanSinirliFetch: typeof fetch = (input, init) =>
      (fetcher ?? fetch)(input, {
        ...init,
        signal: init?.signal ?? AbortSignal.timeout(UZAK_SILME_ZAMAN_ASIMI_MS),
      });
    const istemci = new GoogleGenAI({
      apiKey: anahtar,
      apiVersion: "v1beta",
      httpOptions: {
        headers: { "Api-Revision": GEMINI_INTERACTIONS_REVIZYON },
        fetch: zamanSinirliFetch,
      },
    });
    await istemci.files.delete({ name: temizAd });
  } catch {
    return;
  }
}

async function r2TekNesneSil(anahtar: string, fetcher?: typeof fetch): Promise<void> {
  try {
    const r2 = r2Yapilandirmasi();
    if (!r2) return;
    const temizAnahtar = anahtar.replace(/^\/+/, "");
    if (!temizAnahtar || temizAnahtar.startsWith("_shared/") || /(?:^|\/)products(?:\/|$)/i.test(temizAnahtar)) {
      return;
    }
    const xmlGovde = `<?xml version="1.0" encoding="UTF-8"?><Delete><Object><Key>${xmlKacir(
      temizAnahtar,
    )}</Key></Object></Delete>`;
    const contentMd5 = createHash("md5").update(xmlGovde, "utf8").digest("base64");
    const canonicalUri = `/${encodeURIComponent(r2.bucketName)}`;
    const { url, headers } = imzaliR2Istek({
      r2,
      method: "POST",
      canonicalUri,
      queryParams: [["delete", ""]],
      headers: {
        "content-type": "application/xml",
        "content-md5": contentMd5,
      },
      body: xmlGovde,
    });
    const yanit = await (fetcher ?? fetch)(url, {
      method: "POST",
      headers,
      body: xmlGovde,
      signal: AbortSignal.timeout(UZAK_SILME_ZAMAN_ASIMI_MS),
    });
    if (!yanit.ok) {
      await yanit.body?.cancel();
    }
  } catch {
    return;
  }
}

async function hamDepoNesnesiniSil(
  admin: SupabaseClient,
  nesne: { bucket: string; key: string },
  fetcher?: typeof fetch,
): Promise<void> {
  try {
    const storage = (
      admin as unknown as {
        storage?: {
          from?: (kova: string) => {
            remove?: (yollar: string[]) => Promise<unknown>;
          };
        };
      }
    )?.storage;
    if (typeof storage?.from === "function") {
      const kova = storage.from(nesne.bucket);
      if (typeof kova?.remove === "function") {
        await kova.remove([nesne.key]);
      }
    }
  } catch {
    // Depo temizligi yayin veya iptal akisini kirmaz.
  }
  await r2TekNesneSil(nesne.key, fetcher);
}

export interface HamFaturaImhaGirdisi {
  admin: SupabaseClient;
  storeId: string;
  slug?: string;
  islemKimlikleri: readonly string[];
  veritabaniKaydiSilinecekMi?: boolean;
  fetcher?: typeof fetch;
}

export interface HamFaturaImhaSonucu {
  temizlenenIslemSayisi: number;
  silinenInteractionSayisi: number;
  silinenUzakDosyaSayisi: number;
  silinenDepoNesnesiSayisi: number;
}

export async function hamFaturaBelgesiniImhaEt(
  girdi: HamFaturaImhaGirdisi,
): Promise<HamFaturaImhaSonucu> {
  const bosSonuc: HamFaturaImhaSonucu = {
    temizlenenIslemSayisi: 0,
    silinenInteractionSayisi: 0,
    silinenUzakDosyaSayisi: 0,
    silinenDepoNesnesiSayisi: 0,
  };
  const kimlikler = [
    ...new Set(
      girdi.islemKimlikleri
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => KIMLIK_RE.test(id)),
    ),
  ];
  if (kimlikler.length === 0 || typeof girdi.admin?.from !== "function") {
    return bosSonuc;
  }

  const interactionIdler = new Set<string>();
  const geminiDosyalari = new Set<string>();
  const depoMap = new Map<string, { bucket: string; key: string }>();
  const guncellenecekIsler: Array<{ id: string; temizDurum: Record<string, unknown> }> = [];
  const bulunanIsIdleri: string[] = [];

  try {
    const isSorgu = girdi.admin
      .from("invoice_jobs")
      .select("id,discovery_state")
      .eq("store_id", girdi.storeId);
    const isYanit =
      typeof (isSorgu as { in?: unknown }).in === "function"
        ? await isSorgu.in("id", kimlikler)
        : kimlikler.length === 1 && typeof (isSorgu as { eq?: unknown }).eq === "function"
          ? await isSorgu.eq("id", kimlikler[0]).maybeSingle()
          : { data: null, error: null };

    const kayitlar = Array.isArray(isYanit?.data)
      ? isYanit.data
      : isYanit?.data
        ? [isYanit.data]
        : [];

    for (const kayit of kayitlar) {
      if (!kayit || typeof kayit !== "object") continue;
      const isId = typeof (kayit as { id?: unknown }).id === "string" ? (kayit as { id: string }).id : "";
      if (!isId) continue;
      bulunanIsIdleri.push(isId);

      const hamDurum = (kayit as { discovery_state?: unknown }).discovery_state;
      const durum =
        hamDurum && typeof hamDurum === "object" && !Array.isArray(hamDurum)
          ? (hamDurum as Record<string, unknown>)
          : {};
      const izler = kesifDurumundanIzleriTopla(durum, girdi.slug);
      for (const intId of izler.interactionIdler) interactionIdler.add(intId);
      for (const dosya of izler.geminiDosyalari) geminiDosyalari.add(dosya);
      for (const nesne of izler.depoNesneleri) depoMap.set(`${nesne.bucket}:${nesne.key}`, nesne);

      if (!girdi.veritabaniKaydiSilinecekMi) {
        const { temizDurum, degisti } = kesifDurumundanHamYukuTemizle(durum);
        if (degisti) {
          guncellenecekIsler.push({ id: isId, temizDurum });
        }
      }
    }
  } catch {
    // Tablo okunamazsa diger adimlara guvenle devam edilir.
  }

  const hedefIsIdleri = bulunanIsIdleri.length > 0 ? bulunanIsIdleri : kimlikler;

  try {
    const kosuSorgu = girdi.admin
      .from("invoice_provider_runs")
      .select("job_id,request_id")
      .eq("store_id", girdi.storeId);
    if (typeof (kosuSorgu as { in?: unknown }).in === "function") {
      const kosuYanit = await kosuSorgu.in("job_id", hedefIsIdleri);
      for (const kosu of Array.isArray(kosuYanit?.data) ? kosuYanit.data : []) {
        const reqId = typeof kosu?.request_id === "string" ? kosu.request_id.trim() : "";
        if (reqId.startsWith("int_") || reqId.startsWith("interactions/")) {
          interactionIdler.add(reqId.replace(/^interactions\//, ""));
        }
      }
    }
  } catch {
    // Opsiyonel saglayici kosu tablosu; hata yutulur.
  }

  await Promise.allSettled([
    ...[...interactionIdler].map((id) => googleFaturaInteractionSil(id, girdi.fetcher)),
    ...[...geminiDosyalari].map((ad) => googleUzakDosyaSil(ad, girdi.fetcher)),
    ...[...depoMap.values()].map((nesne) => hamDepoNesnesiniSil(girdi.admin, nesne, girdi.fetcher)),
  ]);

  if (!girdi.veritabaniKaydiSilinecekMi) {
    for (const guncel of guncellenecekIsler) {
      try {
        await girdi.admin
          .from("invoice_jobs")
          .update({
            discovery_state: guncel.temizDurum,
            updated_at: new Date().toISOString(),
          })
          .eq("id", guncel.id)
          .eq("store_id", girdi.storeId);
      } catch {
        // Yayin akisi kirilmaz.
      }
    }

    try {
      const temizleme = girdi.admin
        .from("invoice_provider_runs")
        .update({ response_body: null, read_result: null })
        .eq("store_id", girdi.storeId);
      if (typeof (temizleme as { in?: unknown }).in === "function") {
        await temizleme.in("job_id", hedefIsIdleri);
      }
    } catch {
      // Yayin akisi kirilmaz.
    }
  }

  return {
    temizlenenIslemSayisi: bulunanIsIdleri.length,
    silinenInteractionSayisi: interactionIdler.size,
    silinenUzakDosyaSayisi: geminiDosyalari.size,
    silinenDepoNesnesiSayisi: depoMap.size,
  };
}

export async function yayinlananUrunlerinHamFaturasiniImhaEt(girdi: {
  admin: SupabaseClient;
  storeId: string;
  slug?: string;
  productIds: readonly string[];
  fetcher?: typeof fetch;
}): Promise<void> {
  try {
    const urunIdleri = [
      ...new Set(
        girdi.productIds
          .map((id) => (typeof id === "string" ? id.trim() : ""))
          .filter(Boolean),
      ),
    ];
    if (urunIdleri.length === 0 || typeof girdi.admin?.from !== "function") return;

    const satirSorgu = girdi.admin
      .from("invoice_job_lines")
      .select("job_id")
      .in("product_id", urunIdleri);
    const { data: satirlar, error } = await satirSorgu;
    if (error || !Array.isArray(satirlar) || satirlar.length === 0) return;

    const islemKimlikleri = [
      ...new Set(
        satirlar
          .map((satir) => (satir && typeof satir.job_id === "string" ? satir.job_id.trim() : ""))
          .filter((id) => KIMLIK_RE.test(id)),
      ),
    ];
    if (islemKimlikleri.length === 0) return;

    await hamFaturaBelgesiniImhaEt({
      admin: girdi.admin,
      storeId: girdi.storeId,
      slug: girdi.slug,
      islemKimlikleri,
      veritabaniKaydiSilinecekMi: false,
      fetcher: girdi.fetcher,
    });
  } catch {
    return;
  }
}

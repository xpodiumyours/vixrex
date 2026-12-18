import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { paylasimliR2GorselSil } from "@/lib/gorselDepo";
import { syncStorePublishedCatalogToMerchant } from "@/lib/googleMerchantLocalInventory";

const IKI_PARCALI_UZANTILAR = new Set([
  "com.tr", "gen.tr", "net.tr", "org.tr", "biz.tr", "web.tr", "av.tr", "dr.tr", "bel.tr", "gov.tr", "edu.tr", "k12.tr",
  "co.uk", "org.uk", "com.au", "com.br", "co.jp", "co.kr",
  "myshopify.com", "myikas.com", "ikas.shop", "myideasoft.com", "ticimax.cloud", "ticimax.net", "tsoft.biz",
]);

function kokAlanAdi(deger: unknown): string {
  const ham = typeof deger === "string" ? deger.trim() : "";
  if (!ham) return "";
  let host = "";
  try {
    const aday = /^https?:\/\//i.test(ham) ? ham : `https://${ham.replace(/^\/+/, "")}`;
    host = new URL(aday).hostname.toLowerCase().replace(/^www\./, "").replace(/\.+$/, "");
  } catch {
    return "";
  }
  if (!host || !host.includes(".")) return "";
  const parcalar = host.split(".").filter(Boolean);
  if (parcalar.length <= 2) return parcalar.join(".");
  const sonIki = `${parcalar[parcalar.length - 2]}.${parcalar[parcalar.length - 1]}`;
  return IKI_PARCALI_UZANTILAR.has(sonIki) && parcalar.length >= 3
    ? parcalar.slice(-3).join(".")
    : sonIki;
}

export interface TelifAdminResult<TData> {
  data: TData | null;
  error: unknown;
}

export interface TelifAdminListResult<TData> {
  data: TData[] | null;
  error: unknown;
}

export interface TelifAdminQuery extends PromiseLike<TelifAdminListResult<Record<string, unknown>>> {
  select: (columns: string) => TelifAdminQuery;
  eq: (column: string, value: unknown) => TelifAdminQuery;
  in: (column: string, values: readonly unknown[]) => TelifAdminQuery;
  insert: (payload: unknown) => TelifAdminQuery;
  update: (payload: Record<string, unknown>) => TelifAdminQuery;
  upsert: (payload: unknown, options?: Record<string, unknown>) => Promise<TelifAdminResult<unknown>>;
  order: (column: string, options?: Record<string, unknown>) => TelifAdminQuery;
  limit: (count: number) => Promise<TelifAdminListResult<Record<string, unknown>>>;
  maybeSingle: () => Promise<TelifAdminResult<Record<string, unknown>>>;
  single: () => Promise<TelifAdminResult<Record<string, unknown>>>;
}

export interface AdminClient {
  from: (table: string) => TelifAdminQuery;
}

export interface TelifUrunKaydi {
  id: string;
  store_id: string;
  slug: string;
  image_urls: unknown;
  is_visible: boolean;
  fatura_kanit: unknown;
}

export interface TelifBasvuruGirdisi {
  requesterName: string;
  requesterRole: string;
  requesterEmail: string;
  requesterPhone: string;
  brandName: string;
  ownershipProof: string;
  scope: string;
  targetUrl: string;
  targetDomain?: string;
  goodFaithDeclared: boolean;
  reporterIpHash?: string | null;
}

export interface TelifBasvuruKaydi {
  id: string;
  tracking_code: string;
  requester_name: string;
  requester_role: string;
  requester_email: string;
  requester_phone: string;
  brand_name: string;
  ownership_proof: string;
  scope: "single_image" | "entire_domain";
  target_url: string;
  target_domain: string | null;
  target_r2_key: string | null;
  good_faith_declared: boolean;
  reporter_ip_hash: string | null;
  status: "pending" | "approved" | "rejected";
  decision_note: string | null;
  resolved_by_email: string | null;
  affected_product_count: number;
  created_at: string;
  resolved_at: string | null;
}

export interface TelifUrunSatiri {
  id: string;
  store_id: string;
  slug: string;
  image_urls: unknown;
  is_visible: boolean;
  fatura_kanit: unknown;
}

export interface TelifEngelliKaynaklar {
  engelliAlanlar: Set<string>;
  engelliUrller: Set<string>;
  engelliHashler: Set<string>;
}

export interface TelifSonuclandirmaSonucu {
  durum: "approved" | "rejected";
  trackingCode: string;
  affectedProductCount: number;
  alreadyResolved: boolean;
}

const YASAKLI_OZ_ALANLAR = new Set([
  "vixrex.com",
  "cdn.vixrex.com",
  "vixrex-public.vercel.app",
  "localhost",
]);

const YONETICI_SABIT_EPOSTALAR = new Set([
  "xpodiumyours@gmail.com",
  "vixrex.app@gmail.com",
]);

function temizMetin(deger: unknown): string {
  return typeof deger === "string" ? deger.trim() : "";
}

function gecerliEpostaMi(deger: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(deger);
}

function simdiIso(): string {
  return new Date().toISOString();
}

function tarihKoduTarih(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const gun = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${gun}`;
}

function rastgeleKod6(): string {
  const alfabe = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bayt = randomBytes(6);
  let sonuc = "";
  for (let i = 0; i < 6; i += 1) {
    sonuc += alfabe[bayt[i] % alfabe.length];
  }
  return sonuc;
}

export function takipKoduUret(tarih: Date = new Date()): string {
  return `VXR-TLF-${tarihKoduTarih(tarih)}-${rastgeleKod6()}`;
}

export function telifYoneticisiEpostasiMi(eposta: unknown): boolean {
  const normalized = temizMetin(eposta).toLowerCase();
  if (!normalized) return false;
  if (YONETICI_SABIT_EPOSTALAR.has(normalized)) return true;
  const envList = temizMetin(process.env.COPYRIGHT_ADMIN_EMAILS)
    .split(",")
    .map((parca) => parca.trim().toLowerCase())
    .filter(Boolean);
  return envList.includes(normalized);
}

export function paylasimliR2AnahtariCikar(urlVeyaYol: unknown): { r2Key: string; imageHash: string } | null {
  const ham = temizMetin(urlVeyaYol);
  if (!ham) return null;
  let aday = ham;
  if (ham.startsWith("https://") || ham.startsWith("http://")) {
    try {
      aday = new URL(ham).pathname;
    } catch {
      return null;
    }
  }
  const eslesme = /_shared\/products\/fatura\/(u-([a-f0-9]{24})\.(?:jpg|jpeg|png|webp|avif))/i.exec(aday);
  if (!eslesme) return null;
  return { r2Key: `_shared/products/fatura/${eslesme[1].toLowerCase()}`, imageHash: eslesme[2].toLowerCase() };
}

function urlNormalizeEt(deger: unknown): string | null {
  const ham = temizMetin(deger);
  if (!ham) return null;
  try {
    const url = new URL(ham);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    return url.toString();
  } catch {
    return null;
  }
}

function alanAdiNormalizeEt(deger: unknown): string {
  const ham = temizMetin(deger).toLowerCase();
  if (!ham) return "";
  const kok = kokAlanAdi(ham);
  if (kok) return kok;
  return ham.replace(/^www\./, "").replace(/\/.*$/, "").trim();
}

export function telifYasakliOzAlanMi(alanAdi: unknown): boolean {
  const normalized = alanAdiNormalizeEt(alanAdi);
  if (!normalized) return false;
  if (YASAKLI_OZ_ALANLAR.has(normalized)) return true;
  for (const yasakli of YASAKLI_OZ_ALANLAR) {
    if (normalized === yasakli || normalized.endsWith(`.${yasakli}`)) return true;
  }
  return false;
}

function hedefUrunSayfasiBilgisiCikar(targetUrl: string): { storeSlug: string; productSlug: string } | null {
  const ham = temizMetin(targetUrl);
  if (!ham) return null;
  let pathname = ham;
  if (ham.startsWith("https://") || ham.startsWith("http://")) {
    try {
      pathname = new URL(ham).pathname;
    } catch {
      return null;
    }
  }
  const eslesme = /^\/v\/([^/]+)\/urun\/([^/?#]+)\/?$/i.exec(pathname);
  if (!eslesme) return null;
  return { storeSlug: decodeURIComponent(eslesme[1]), productSlug: decodeURIComponent(eslesme[2]) };
}

function urunFaturaKanitindanAlanAdlari(kanit: unknown): string[] {
  if (!kanit || typeof kanit !== "object" || Array.isArray(kanit)) return [];
  const kayit = kanit as Record<string, unknown>;
  const adaylar: unknown[] = [
    kayit.kaynakSayfa,
    kayit.official_product_url,
    kayit.resmiSayfa,
    kayit.kaynak,
    kayit.siteSayfa,
  ];
  if (Array.isArray(kayit.gorselKaynaklari)) {
    for (const kaynak of kayit.gorselKaynaklari) {
      if (!kaynak || typeof kaynak !== "object") continue;
      const satir = kaynak as Record<string, unknown>;
      adaylar.push(satir.kaynakSayfa, satir.kaynakGorsel);
    }
  }
  if (Array.isArray(kayit.gorseller)) {
    for (const g of kayit.gorseller) adaylar.push(g);
  }
  if (Array.isArray(kayit.gorselAdaylari)) {
    for (const g of kayit.gorselAdaylari) adaylar.push(g);
  }
  const sonuc = new Set<string>();
  for (const aday of adaylar) {
    const metin = temizMetin(aday);
    if (!metin) continue;
    const alan = alanAdiNormalizeEt(metin);
    if (alan) sonuc.add(alan);
  }
  return [...sonuc];
}

function urunFaturaKanitindanUrller(kanit: unknown): string[] {
  if (!kanit || typeof kanit !== "object" || Array.isArray(kanit)) return [];
  const kayit = kanit as Record<string, unknown>;
  const adaylar: unknown[] = [
    kayit.kaynakSayfa,
    kayit.official_product_url,
    kayit.resmiSayfa,
    kayit.kaynak,
    kayit.siteSayfa,
  ];
  if (Array.isArray(kayit.gorselKaynaklari)) {
    for (const kaynak of kayit.gorselKaynaklari) {
      if (!kaynak || typeof kaynak !== "object") continue;
      const satir = kaynak as Record<string, unknown>;
      adaylar.push(satir.kaynakSayfa, satir.kaynakGorsel);
    }
  }
  if (Array.isArray(kayit.gorseller)) {
    for (const g of kayit.gorseller) adaylar.push(g);
  }
  if (Array.isArray(kayit.gorselAdaylari)) {
    for (const g of kayit.gorselAdaylari) adaylar.push(g);
  }
  const sonuc = new Set<string>();
  for (const aday of adaylar) {
    const normalized = urlNormalizeEt(aday);
    if (normalized) sonuc.add(normalized);
  }
  return [...sonuc];
}

function urunGorsellerindenHashler(imageUrls: unknown): string[] {
  if (!Array.isArray(imageUrls)) return [];
  const sonuc = new Set<string>();
  for (const url of imageUrls) {
    const bilgi = paylasimliR2AnahtariCikar(url);
    if (bilgi) sonuc.add(bilgi.imageHash);
  }
  return [...sonuc];
}

function yonetilenPaylasimliGorselMi(url: unknown): boolean {
  return paylasimliR2AnahtariCikar(url) !== null;
}

function kanitObjesi(kanit: unknown): Record<string, unknown> {
  if (!kanit || typeof kanit !== "object" || Array.isArray(kanit)) return {};
  return { ...(kanit as Record<string, unknown>) };
}

function hata(status: number, code: string, message: string): never {
  const err = new Error(message) as Error & { status: number; code: string };
  err.status = status;
  err.code = code;
  throw err;
}

async function tekUrunuBul(admin: SupabaseClient, storeSlug: string, productSlug: string): Promise<TelifUrunKaydi | null> {
  const magaza = await admin
    .from("stores")
    .select("id, slug")
    .eq("slug", storeSlug)
    .maybeSingle();
  if (magaza.error) throw magaza.error;
  if (!magaza.data?.id) return null;
  const urun = await admin
    .from("products")
    .select("id, store_id, slug, image_urls, is_visible, fatura_kanit")
    .eq("store_id", magaza.data.id)
    .eq("slug", productSlug)
    .maybeSingle();
  if (urun.error) throw urun.error;
  return (urun.data ?? null) as unknown as TelifUrunKaydi | null;
}

export async function telifEngelliKaynaklariOku(
  admin: unknown,
  args: { alanAdlari?: string[]; gorselUrlleri?: string[]; gorselHashleri?: string[] },
): Promise<TelifEngelliKaynaklar> {
  const bos: TelifEngelliKaynaklar = {
    engelliAlanlar: new Set<string>(),
    engelliUrller: new Set<string>(),
    engelliHashler: new Set<string>(),
  };
  try {
    const istemci = admin as AdminClient | null;
    if (!istemci || typeof istemci.from !== "function") return bos;

    const alanAdaylari = [...new Set((args.alanAdlari ?? []).map((d) => alanAdiNormalizeEt(d)).filter(Boolean))];
    const urlAdaylari = [...new Set((args.gorselUrlleri ?? []).map((d) => urlNormalizeEt(d)).filter((d): d is string => Boolean(d)))];
    const hashAdaylari = [...new Set((args.gorselHashleri ?? []).map((d) => temizMetin(d).toLowerCase()).filter((d) => /^[a-f0-9]{24}$/.test(d)))];

    if (alanAdaylari.length > 0) {
      const sonuc = await istemci
        .from("copyright_blocked_sources")
        .select("block_type, block_value")
        .eq("block_type", "domain")
        .in("block_value", alanAdaylari);
      if (!sonuc.error && Array.isArray(sonuc.data)) {
        for (const satir of sonuc.data) {
          const deger = alanAdiNormalizeEt(satir.block_value);
          if (deger) bos.engelliAlanlar.add(deger);
        }
      }
    }

    if (urlAdaylari.length > 0) {
      const sonuc = await istemci
        .from("copyright_blocked_sources")
        .select("block_type, block_value")
        .eq("block_type", "image_url")
        .in("block_value", urlAdaylari);
      if (!sonuc.error && Array.isArray(sonuc.data)) {
        for (const satir of sonuc.data) {
          const deger = urlNormalizeEt(satir.block_value);
          if (deger) bos.engelliUrller.add(deger);
        }
      }
    }

    if (hashAdaylari.length > 0) {
      const sonuc = await istemci
        .from("copyright_blocked_sources")
        .select("block_type, block_value")
        .eq("block_type", "image_hash")
        .in("block_value", hashAdaylari);
      if (!sonuc.error && Array.isArray(sonuc.data)) {
        for (const satir of sonuc.data) {
          const deger = temizMetin(satir.block_value).toLowerCase();
          if (/^[a-f0-9]{24}$/.test(deger)) bos.engelliHashler.add(deger);
        }
      }
    }

    return bos;
  } catch {
    return bos;
  }
}

export async function kurucuyaTelifAlarmiGonder(args: {
  brandName: string;
  trackingCode: string;
  scope: string;
  fetcher?: typeof fetch;
}): Promise<boolean> {
  const kanal = temizMetin(process.env.TELIF_ALARM_NTFY_KANAL);
  if (!kanal || kanal === "kapali") return false;
  const brandName = temizMetin(args.brandName);
  const trackingCode = temizMetin(args.trackingCode);
  const scope = temizMetin(args.scope);
  const aktifFetch = args.fetcher ?? fetch;
  await aktifFetch(`https://ntfy.sh/${encodeURIComponent(kanal)}`, {
    method: "POST",
    headers: {
      Title: "Yeni Telif Basvurusu",
      Priority: "high",
      Tags: "rotating_light",
    },
    body: `${brandName} icin yeni uyar-kaldir basvurusu alindi (${trackingCode}, kapsam: ${scope}). 48 saatlik yasal sure basladi.`,
    signal: AbortSignal.timeout(4000),
  });
  return true;
}

export async function telifBasvurusuOlustur(
  admin: SupabaseClient,
  girdi: TelifBasvuruGirdisi,
  fetcher?: typeof fetch,
): Promise<TelifBasvuruKaydi> {
  const requesterName = temizMetin(girdi.requesterName);
  const requesterRole = temizMetin(girdi.requesterRole);
  const requesterEmail = temizMetin(girdi.requesterEmail).toLowerCase();
  const requesterPhone = temizMetin(girdi.requesterPhone);
  const brandName = temizMetin(girdi.brandName);
  const ownershipProof = temizMetin(girdi.ownershipProof);
  const scope = temizMetin(girdi.scope);
  const targetUrl = temizMetin(girdi.targetUrl);
  const goodFaithDeclared = girdi.goodFaithDeclared === true;
  const reporterIpHash = temizMetin(girdi.reporterIpHash) || null;

  if (!requesterName) hata(400, "INVALID_REQUEST", "Ad soyad veya ticari unvan zorunludur.");
  if (requesterRole !== "brand_owner" && requesterRole !== "authorized_representative") {
    hata(400, "INVALID_REQUEST", "Başvuran sıfatı geçersiz.");
  }
  if (!gecerliEpostaMi(requesterEmail)) hata(400, "INVALID_REQUEST", "Geçerli bir e-posta adresi girin.");
  if (!requesterPhone) hata(400, "INVALID_REQUEST", "Telefon zorunludur.");
  if (!brandName) hata(400, "INVALID_REQUEST", "Marka adı zorunludur.");
  if (ownershipProof.length < 5) hata(400, "INVALID_REQUEST", "Hak sahipliği beyanı zorunludur.");
  if (scope !== "single_image" && scope !== "entire_domain") {
    hata(400, "INVALID_REQUEST", "Talep kapsamı geçersiz.");
  }
  if (!targetUrl) hata(400, "INVALID_REQUEST", "Hedef bağlantı zorunludur.");
  if (!goodFaithDeclared) hata(400, "INVALID_REQUEST", "Hukuki doğruluk beyanı onaylanmalıdır.");

  let targetDomain = alanAdiNormalizeEt(girdi.targetDomain);
  const hedefUrun = hedefUrunSayfasiBilgisiCikar(targetUrl);
  let hedefR2: string | null = null;
  const dogrudanR2 = paylasimliR2AnahtariCikar(targetUrl);
  if (dogrudanR2) hedefR2 = dogrudanR2.r2Key;

  if (hedefUrun) {
    const urun = await tekUrunuBul(admin, hedefUrun.storeSlug, hedefUrun.productSlug);
    if (urun) {
      const urunGorselleri = Array.isArray(urun.image_urls) ? urun.image_urls : [];
      for (const gorsel of urunGorselleri) {
        const bilgi = paylasimliR2AnahtariCikar(gorsel);
        if (bilgi) {
          hedefR2 = hedefR2 || bilgi.r2Key;
          break;
        }
      }
      if (!targetDomain) {
        const alanlar = urunFaturaKanitindanAlanAdlari(urun.fatura_kanit);
        const disAlan = alanlar.find((alan) => alan && !telifYasakliOzAlanMi(alan));
        if (disAlan) targetDomain = disAlan;
      }
    }
  }

  if (!targetDomain) {
    const urlAlan = alanAdiNormalizeEt(targetUrl);
    if (urlAlan && !telifYasakliOzAlanMi(urlAlan)) {
      targetDomain = urlAlan;
    }
  }

  if (scope === "entire_domain") {
    if (!targetDomain) hata(400, "INVALID_REQUEST", "Üretici alan adı zorunludur.");
    if (telifYasakliOzAlanMi(targetDomain)) {
      hata(400, "INVALID_TARGET", "Vixrex kendi alan adı engellenemez.");
    }
  } else if (targetDomain && telifYasakliOzAlanMi(targetDomain)) {
    targetDomain = "";
  }

  try {
    const bekleyenSecim = "id, tracking_code, requester_name, requester_role, requester_email, requester_phone, brand_name, ownership_proof, scope, target_url, target_domain, target_r2_key, good_faith_declared, reporter_ip_hash, status, decision_note, resolved_by_email, affected_product_count, created_at, resolved_at";
    if (scope === "entire_domain") {
      const mevcutBekleyen = await admin
        .from("copyright_takedown_requests")
        .select(bekleyenSecim)
        .eq("status", "pending")
        .eq("scope", "entire_domain")
        .eq("target_domain", targetDomain)
        .maybeSingle();
      if (mevcutBekleyen.data) return mevcutBekleyen.data as unknown as TelifBasvuruKaydi;
    } else {
      const hedefUrlNormalized = urlNormalizeEt(targetUrl) ?? targetUrl;
      let sorgu = admin
        .from("copyright_takedown_requests")
        .select(bekleyenSecim)
        .eq("status", "pending")
        .eq("scope", "single_image");
      sorgu = hedefR2 ? sorgu.eq("target_r2_key", hedefR2) : sorgu.eq("target_url", hedefUrlNormalized);
      const mevcutBekleyen = await sorgu.maybeSingle();
      if (mevcutBekleyen.data) return mevcutBekleyen.data as unknown as TelifBasvuruKaydi;
    }
  } catch {
  }

  const kayit = {
    tracking_code: takipKoduUret(new Date()),
    requester_name: requesterName,
    requester_role: requesterRole,
    requester_email: requesterEmail,
    requester_phone: requesterPhone,
    brand_name: brandName,
    ownership_proof: ownershipProof,
    scope,
    target_url: targetUrl,
    target_domain: targetDomain || null,
    target_r2_key: hedefR2,
    good_faith_declared: true,
    reporter_ip_hash: reporterIpHash,
    status: "pending" as const,
    decision_note: null,
    resolved_by_email: null,
    affected_product_count: 0,
    created_at: simdiIso(),
    resolved_at: null,
  };

  const sonuc = await admin
    .from("copyright_takedown_requests")
    .insert(kayit)
    .select("id, tracking_code, requester_name, requester_role, requester_email, requester_phone, brand_name, ownership_proof, scope, target_url, target_domain, target_r2_key, good_faith_declared, reporter_ip_hash, status, decision_note, resolved_by_email, affected_product_count, created_at, resolved_at")
    .single();

  if (sonuc.error || !sonuc.data) {
    throw sonuc.error || new Error("Başvuru kaydedilemedi.");
  }

  try {
    await kurucuyaTelifAlarmiGonder({
      brandName: String((sonuc.data as Record<string, unknown>).brand_name ?? brandName),
      trackingCode: String((sonuc.data as Record<string, unknown>).tracking_code ?? kayit.tracking_code),
      scope: String((sonuc.data as Record<string, unknown>).scope ?? scope),
      fetcher,
    });
  } catch {
  }

  return sonuc.data as unknown as TelifBasvuruKaydi;
}

function urunTekilId(urun: { id?: unknown } | null | undefined): string {
  return temizMetin(urun?.id);
}

function normalizeImageUrlList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const sonuc: string[] = [];
  const gorulen = new Set<string>();
  for (const item of value) {
    const url = temizMetin(item);
    if (!url || gorulen.has(url)) continue;
    gorulen.add(url);
    sonuc.push(url);
  }
  return sonuc;
}

function ayniHashMi(url: unknown, hash: string): boolean {
  const bilgi = paylasimliR2AnahtariCikar(url);
  return bilgi?.imageHash === hash;
}

function ayniUrlMi(url: unknown, hedef: string): boolean {
  const n1 = urlNormalizeEt(url);
  const n2 = urlNormalizeEt(hedef);
  return Boolean(n1 && n2 && n1 === n2);
}

function urunKanitindaUrlVarMi(kanit: unknown, hedefUrl: string): boolean {
  const hedef = urlNormalizeEt(hedefUrl);
  if (!hedef) return false;
  return urunFaturaKanitindanUrller(kanit).includes(hedef);
}

function urunKanitindaHashVarMi(kanit: unknown, hash: string): boolean {
  if (!/^[a-f0-9]{24}$/.test(hash)) return false;
  if (!kanit || typeof kanit !== "object" || Array.isArray(kanit)) return false;
  const kayit = kanit as Record<string, unknown>;
  const adaylar: unknown[] = [];
  if (Array.isArray(kayit.gorselKaynaklari)) {
    for (const kaynak of kayit.gorselKaynaklari) {
      if (!kaynak || typeof kaynak !== "object") continue;
      const satir = kaynak as Record<string, unknown>;
      adaylar.push(satir.kaynakGorsel, satir.depoUrl);
    }
  }
  if (Array.isArray(kayit.gorseller)) for (const g of kayit.gorseller) adaylar.push(g);
  if (Array.isArray(kayit.gorselAdaylari)) for (const g of kayit.gorselAdaylari) adaylar.push(g);
  return adaylar.some((aday) => ayniHashMi(aday, hash));
}

function urunHedefAlanlaEslesiyorMu(kanit: unknown, hedefAlan: string): boolean {
  const hedef = alanAdiNormalizeEt(hedefAlan);
  if (!hedef) return false;
  return urunFaturaKanitindanAlanAdlari(kanit).some((alan) => alan === hedef);
}

async function urunleriOku(admin: SupabaseClient): Promise<TelifUrunSatiri[]> {
  const tum: TelifUrunSatiri[] = [];
  const sayfaBoyutu = 1000;
  const guvenlikTavani = 50;
  for (let sayfa = 0; sayfa < guvenlikTavani; sayfa += 1) {
    const offset = sayfa * sayfaBoyutu;
    const temel = admin
      .from("products")
      .select("id, store_id, slug, image_urls, is_visible, fatura_kanit") as unknown as Record<string, unknown>;
    const orderFn = (temel as { order?: unknown }).order;
    const sirali =
      typeof orderFn === "function"
        ? (orderFn as (column: string, options?: Record<string, unknown>) => unknown).call(temel, "id", { ascending: true }) as Record<string, unknown>
        : temel;
    const rangeFn = (sirali as { range?: unknown }).range;
    const aralikli =
      typeof rangeFn === "function"
        ? (rangeFn as (from: number, to: number) => unknown).call(sirali, offset, offset + sayfaBoyutu - 1)
        : sirali;
    const sonuc = (await (aralikli as unknown as PromiseLike<{ data: unknown; error: unknown }>)) as {
      data: unknown;
      error: unknown;
    };
    if (sonuc.error) throw sonuc.error;
    const satirlar = Array.isArray(sonuc.data) ? (sonuc.data as unknown as TelifUrunSatiri[]) : [];
    tum.push(...satirlar);
    const sayfalamaDestekleniyor = typeof orderFn === "function" && typeof rangeFn === "function";
    if (!sayfalamaDestekleniyor || satirlar.length < sayfaBoyutu) break;
  }
  return tum;
}

async function magazalariOku(
  admin: SupabaseClient,
  storeIds: string[],
): Promise<Map<string, { id: string; slug: string; is_published: boolean; user_id: string | null }>> {
  const sonucHarita = new Map<string, { id: string; slug: string; is_published: boolean; user_id: string | null }>();
  const ids = [...new Set(storeIds.filter(Boolean))];
  if (ids.length === 0) return sonucHarita;
  const sonuc = await admin
    .from("stores")
    .select("id, slug, is_published, user_id")
    .in("id", ids);
  if (sonuc.error) throw sonuc.error;
  for (const satir of Array.isArray(sonuc.data) ? sonuc.data : []) {
    const satirKayit = satir as Record<string, unknown>;
    const id = temizMetin(satirKayit.id);
    const slug = temizMetin(satirKayit.slug);
    if (!id || !slug) continue;
    const userId = temizMetin(satirKayit.user_id) || null;
    sonucHarita.set(id, { id, slug, is_published: satirKayit.is_published === true, user_id: userId });
  }
  return sonucHarita;
}

async function revalidateVeMerchantSenkronla(
  admin: SupabaseClient,
  storeIds: string[],
  etkilenenUrunler: Array<{ storeId: string; productSlug: string }> = [],
): Promise<void> {
  const magazalar = await magazalariOku(admin, storeIds);
  for (const magaza of magazalar.values()) {
    try {
      revalidatePath(`/v/${magaza.slug}`);
    } catch {
    }
    for (const urun of etkilenenUrunler) {
      if (urun.storeId !== magaza.id) continue;
      const productSlug = temizMetin(urun.productSlug);
      if (!productSlug) continue;
      try {
        revalidatePath(`/v/${magaza.slug}/urun/${productSlug}`);
      } catch {
      }
    }
    try {
      await syncStorePublishedCatalogToMerchant(admin, magaza.id);
    } catch {
    }
  }
}

export async function telifBasvurusuSonuclandir(
  admin: SupabaseClient,
  args: { requestId: string; karar: "approved" | "rejected"; yoneticiEposta: string; kararNotu?: string; fetcher?: typeof fetch },
): Promise<TelifSonuclandirmaSonucu> {
  const requestId = temizMetin(args.requestId);
  const karar = args.karar;
  const yoneticiEposta = temizMetin(args.yoneticiEposta).toLowerCase();
  const kararNotu = temizMetin(args.kararNotu) || null;
  if (!requestId) hata(400, "INVALID_REQUEST", "Başvuru kimliği zorunludur.");
  if (karar !== "approved" && karar !== "rejected") hata(400, "INVALID_REQUEST", "Karar geçersiz.");

  const mevcutSonuc = await admin
    .from("copyright_takedown_requests")
    .select("id, tracking_code, requester_name, requester_role, requester_email, requester_phone, brand_name, ownership_proof, scope, target_url, target_domain, target_r2_key, good_faith_declared, reporter_ip_hash, status, decision_note, resolved_by_email, affected_product_count, created_at, resolved_at")
    .eq("id", requestId)
    .maybeSingle();
  if (mevcutSonuc.error) throw mevcutSonuc.error;
  if (!mevcutSonuc.data) hata(404, "NOT_FOUND", "Başvuru bulunamadı.");
  const mevcut = mevcutSonuc.data as unknown as TelifBasvuruKaydi;

  if (mevcut.status === "approved" || mevcut.status === "rejected") {
    return {
      durum: mevcut.status,
      trackingCode: mevcut.tracking_code,
      affectedProductCount: Number(mevcut.affected_product_count || 0),
      alreadyResolved: true,
    };
  }

  const resolvedAt = simdiIso();

  if (karar === "rejected") {
    const guncelle = await admin
      .from("copyright_takedown_requests")
      .update({
        status: "rejected",
        resolved_at: resolvedAt,
        resolved_by_email: yoneticiEposta || null,
        decision_note: kararNotu,
      })
      .eq("id", requestId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (guncelle.error) throw guncelle.error;
    return {
      durum: "rejected",
      trackingCode: mevcut.tracking_code,
      affectedProductCount: 0,
      alreadyResolved: false,
    };
  }

  const hedefHashBilgisi = paylasimliR2AnahtariCikar(mevcut.target_r2_key || mevcut.target_url);
  const hedefUrun = hedefUrunSayfasiBilgisiCikar(mevcut.target_url);
  const hedefAlan = alanAdiNormalizeEt(mevcut.target_domain);
  const hedefNormalizeUrl = urlNormalizeEt(mevcut.target_url);
  const engelKayitlari: Array<{ block_type: string; block_value: string; brand_name: string; request_id: string }> = [];

  if (mevcut.scope === "entire_domain") {
    if (!hedefAlan || telifYasakliOzAlanMi(hedefAlan)) {
      hata(400, "INVALID_TARGET", "Geçersiz üretici alan adı.");
    }
    engelKayitlari.push({
      block_type: "domain",
      block_value: hedefAlan,
      brand_name: mevcut.brand_name,
      request_id: mevcut.id,
    });
  } else {
    if (hedefHashBilgisi) {
      engelKayitlari.push({
        block_type: "image_hash",
        block_value: hedefHashBilgisi.imageHash,
        brand_name: mevcut.brand_name,
        request_id: mevcut.id,
      });
      engelKayitlari.push({
        block_type: "image_url",
        block_value: hedefHashBilgisi.r2Key,
        brand_name: mevcut.brand_name,
        request_id: mevcut.id,
      });
    }
    if (hedefNormalizeUrl && !paylasimliR2AnahtariCikar(hedefNormalizeUrl)) {
      engelKayitlari.push({
        block_type: "image_url",
        block_value: hedefNormalizeUrl,
        brand_name: mevcut.brand_name,
        request_id: mevcut.id,
      });
    }
  }

  if (engelKayitlari.length > 0) {
    const upsert = await admin
      .from("copyright_blocked_sources")
      .upsert(engelKayitlari, { onConflict: "block_type,block_value" });
    if (upsert.error) throw upsert.error;
  }

  const urunler = await urunleriOku(admin);
  const hedefUrunKaydi = hedefUrun ? await tekUrunuBul(admin, hedefUrun.storeSlug, hedefUrun.productSlug) : null;
  const hedefUrunId = urunTekilId(hedefUrunKaydi);
  const silinecekR2Anahtarlari = new Set<string>();
  const etkilenenStoreIdleri = new Set<string>();
  const etkilenenUrunler: Array<{ storeId: string; productSlug: string }> = [];
  const hedefCikarilanHashler = new Set<string>();
  const ekEngelKayitlari: Array<{ block_type: string; block_value: string; brand_name: string; request_id: string }> = [];
  let affectedProductCount = 0;

  if (mevcut.scope === "single_image" && hedefUrunKaydi) {
    for (const url of normalizeImageUrlList(hedefUrunKaydi.image_urls)) {
      const bilgi = paylasimliR2AnahtariCikar(url);
      if (!bilgi) continue;
      hedefCikarilanHashler.add(bilgi.imageHash);
      if (
        !engelKayitlari.some((k) => k.block_type === "image_hash" && k.block_value === bilgi.imageHash) &&
        !ekEngelKayitlari.some((k) => k.block_type === "image_hash" && k.block_value === bilgi.imageHash)
      ) {
        ekEngelKayitlari.push({
          block_type: "image_hash",
          block_value: bilgi.imageHash,
          brand_name: mevcut.brand_name,
          request_id: mevcut.id,
        });
      }
      if (
        !engelKayitlari.some((k) => k.block_type === "image_url" && k.block_value === bilgi.r2Key) &&
        !ekEngelKayitlari.some((k) => k.block_type === "image_url" && k.block_value === bilgi.r2Key)
      ) {
        ekEngelKayitlari.push({
          block_type: "image_url",
          block_value: bilgi.r2Key,
          brand_name: mevcut.brand_name,
          request_id: mevcut.id,
        });
      }
    }
  }

  for (const urun of urunler) {
    const urunId = urunTekilId(urun);
    if (!urunId) continue;
    const imageUrls = normalizeImageUrlList(urun.image_urls);
    if (imageUrls.length === 0 && mevcut.scope !== "single_image") {
      continue;
    }
    const kaldirilacaklar = new Set<string>();

    if (mevcut.scope === "single_image") {
      const buHedefUrun = hedefUrunId && urunId === hedefUrunId;
      const ayniHashliUrun = hedefHashBilgisi
        ? urunGorsellerindenHashler(imageUrls).includes(hedefHashBilgisi.imageHash) || urunKanitindaHashVarMi(urun.fatura_kanit, hedefHashBilgisi.imageHash)
        : false;
      const dogrudanUrlEslesmesi = hedefNormalizeUrl
        ? imageUrls.some((url) => ayniUrlMi(url, hedefNormalizeUrl)) || urunKanitindaUrlVarMi(urun.fatura_kanit, hedefNormalizeUrl)
        : false;
      const hedefCikarilanHashEslesmesi = hedefCikarilanHashler.size > 0
        ? imageUrls.some((url) => {
            const bilgi = paylasimliR2AnahtariCikar(url);
            return Boolean(bilgi && hedefCikarilanHashler.has(bilgi.imageHash));
          }) || [...hedefCikarilanHashler].some((hash) => urunKanitindaHashVarMi(urun.fatura_kanit, hash))
        : false;
      const hedefliUrun =
        buHedefUrun ||
        (hedefHashBilgisi ? ayniHashliUrun : false) ||
        (!hedefHashBilgisi && dogrudanUrlEslesmesi) ||
        hedefCikarilanHashEslesmesi;

      if (!hedefliUrun) continue;

      if (buHedefUrun && hedefUrunKaydi) {
        for (const url of imageUrls) {
          if (yonetilenPaylasimliGorselMi(url)) {
            kaldirilacaklar.add(url);
          }
        }
        const hedefUrunKanitUrlleri = urunFaturaKanitindanUrller(hedefUrunKaydi.fatura_kanit);
        for (const kanitUrl of hedefUrunKanitUrlleri) {
          if (paylasimliR2AnahtariCikar(kanitUrl)) continue;
          if (
            !engelKayitlari.some((k) => k.block_type === "image_url" && k.block_value === kanitUrl) &&
            !ekEngelKayitlari.some((k) => k.block_type === "image_url" && k.block_value === kanitUrl)
          ) {
            ekEngelKayitlari.push({
              block_type: "image_url",
              block_value: kanitUrl,
              brand_name: mevcut.brand_name,
              request_id: mevcut.id,
            });
          }
        }
      } else if (!hedefUrun && hedefNormalizeUrl && !hedefHashBilgisi && dogrudanUrlEslesmesi) {
        const spesifikGorseller = new Set<string>();
        for (const url of imageUrls) {
          if (ayniUrlMi(url, hedefNormalizeUrl) && yonetilenPaylasimliGorselMi(url)) {
            spesifikGorseller.add(url);
          }
        }
        if (urun.fatura_kanit && typeof urun.fatura_kanit === "object" && !Array.isArray(urun.fatura_kanit)) {
          const kanit = urun.fatura_kanit as Record<string, unknown>;
          if (Array.isArray(kanit.gorselKaynaklari)) {
            for (const kaynak of kanit.gorselKaynaklari) {
              if (!kaynak || typeof kaynak !== "object") continue;
              const satir = kaynak as Record<string, unknown>;
              const kaynakEslesmesi = ayniUrlMi(satir.kaynakGorsel, hedefNormalizeUrl) || ayniUrlMi(satir.kaynakSayfa, hedefNormalizeUrl);
              if (!kaynakEslesmesi) continue;
              const depoUrl = temizMetin(satir.depoUrl);
              if (!depoUrl) continue;
              const eslesenDepo = imageUrls.find((url) => ayniUrlMi(url, depoUrl) || url === depoUrl);
              if (eslesenDepo && yonetilenPaylasimliGorselMi(eslesenDepo)) {
                spesifikGorseller.add(eslesenDepo);
              }
            }
          }
        }
        if (spesifikGorseller.size > 0) {
          for (const url of spesifikGorseller) {
            kaldirilacaklar.add(url);
          }
        } else {
          for (const url of imageUrls) {
            if (yonetilenPaylasimliGorselMi(url)) {
              kaldirilacaklar.add(url);
            }
          }
        }
      } else {
        for (const url of imageUrls) {
          const bilgi = paylasimliR2AnahtariCikar(url);
          if (hedefHashBilgisi && bilgi && bilgi.imageHash === hedefHashBilgisi.imageHash) {
            kaldirilacaklar.add(url);
            continue;
          }
          if (bilgi && hedefCikarilanHashler.has(bilgi.imageHash)) {
            kaldirilacaklar.add(url);
            continue;
          }
          if (hedefNormalizeUrl && ayniUrlMi(url, hedefNormalizeUrl)) {
            kaldirilacaklar.add(url);
          }
        }
        if (kaldirilacaklar.size === 0 && hedefHashBilgisi) {
          for (const url of imageUrls) {
            const bilgi = paylasimliR2AnahtariCikar(url);
            if (bilgi && bilgi.imageHash === hedefHashBilgisi.imageHash) {
              kaldirilacaklar.add(url);
            }
          }
        }
      }

      if (kaldirilacaklar.size > 0) {
        for (const url of kaldirilacaklar) {
          const bilgi = paylasimliR2AnahtariCikar(url);
          if (!bilgi) continue;
          hedefCikarilanHashler.add(bilgi.imageHash);
          if (
            !engelKayitlari.some((k) => k.block_type === "image_hash" && k.block_value === bilgi.imageHash) &&
            !ekEngelKayitlari.some((k) => k.block_type === "image_hash" && k.block_value === bilgi.imageHash)
          ) {
            ekEngelKayitlari.push({
              block_type: "image_hash",
              block_value: bilgi.imageHash,
              brand_name: mevcut.brand_name,
              request_id: mevcut.id,
            });
          }
          if (
            !engelKayitlari.some((k) => k.block_type === "image_url" && k.block_value === bilgi.r2Key) &&
            !ekEngelKayitlari.some((k) => k.block_type === "image_url" && k.block_value === bilgi.r2Key)
          ) {
            ekEngelKayitlari.push({
              block_type: "image_url",
              block_value: bilgi.r2Key,
              brand_name: mevcut.brand_name,
              request_id: mevcut.id,
            });
          }
        }
      }
    } else {
      const alanEslesmesi = urunHedefAlanlaEslesiyorMu(urun.fatura_kanit, hedefAlan);
      if (!alanEslesmesi) continue;
      for (const url of imageUrls) {
        if (yonetilenPaylasimliGorselMi(url)) {
          kaldirilacaklar.add(url);
        }
      }
      if (kaldirilacaklar.size === 0) continue;
    }

    if (kaldirilacaklar.size === 0) continue;

    const kalanGorseller = imageUrls.filter((url) => !kaldirilacaklar.has(url));
    for (const url of kaldirilacaklar) {
      const bilgi = paylasimliR2AnahtariCikar(url);
      if (bilgi) silinecekR2Anahtarlari.add(bilgi.r2Key);
    }

    const guncelleme: Record<string, unknown> = {
      image_urls: kalanGorseller,
    };
    if (kalanGorseller.length === 0) {
      const guncelKanit = kanitObjesi(urun.fatura_kanit);
      guncelKanit.gorselDurumu = "gorsel-yok";
      guncelKanit.telifKaldirma = {
        takipKodu: mevcut.tracking_code,
        tarih: resolvedAt,
        mesaj: "Üretici telif bildirimiyle katalog görseli kaldırıldı. Kendi çektiğiniz ürün fotoğrafını yükleyerek tekrar yayınlayabilirsiniz.",
      };
      guncelleme.fatura_kanit = guncelKanit;
      guncelleme.is_visible = false;
    }

    const guncelle = await admin
      .from("products")
      .update(guncelleme)
      .eq("id", urunId);
    if (guncelle.error) throw guncelle.error;

    affectedProductCount += 1;
    const storeId = temizMetin(urun.store_id);
    if (storeId) {
      etkilenenStoreIdleri.add(storeId);
      etkilenenUrunler.push({ storeId, productSlug: temizMetin(urun.slug) });
    }
  }

  if (ekEngelKayitlari.length > 0) {
    const ekUpsert = await admin
      .from("copyright_blocked_sources")
      .upsert(ekEngelKayitlari, { onConflict: "block_type,block_value" });
    if (ekUpsert.error) throw ekUpsert.error;
  }

  for (const anahtar of silinecekR2Anahtarlari) {
    await paylasimliR2GorselSil(anahtar, args.fetcher);
  }

  await revalidateVeMerchantSenkronla(admin, [...etkilenenStoreIdleri], etkilenenUrunler);

  const etkilenenMagazalar = await magazalariOku(admin, [...etkilenenStoreIdleri]);
  for (const magaza of etkilenenMagazalar.values()) {
    if (!magaza.user_id) continue;
    try {
      await (admin as unknown as AdminClient)
        .from("notification_inbox")
        .upsert(
          {
            user_id: magaza.user_id,
            id: `telif-${mevcut.tracking_code}-${magaza.slug}`.slice(0, 120),
            title: "Ürün görseliniz telif bildirimiyle taslağa alındı".slice(0, 160),
            body: `${mevcut.brand_name} hak sahibinin resmi telif bildirimi (${mevcut.tracking_code}) üzerine katalog görseli kaldırıldı. Ürün, fiyat ve stok bilginiz korundu; kendi çektiğiniz fotoğrafı yükleyerek tekrar yayınlayabilirsiniz.`.slice(
              0,
              1000,
            ),
            store_slug: magaza.slug,
            type: "copyright_takedown".slice(0, 40),
          },
          { onConflict: "user_id,id" },
        );
    } catch {
    }
  }

  const sonucGuncelle = await admin
    .from("copyright_takedown_requests")
    .update({
      status: "approved",
      affected_product_count: affectedProductCount,
      resolved_at: resolvedAt,
      resolved_by_email: yoneticiEposta || null,
      decision_note: kararNotu,
    })
    .eq("id", requestId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (sonucGuncelle.error) throw sonucGuncelle.error;

  return {
    durum: "approved",
    trackingCode: mevcut.tracking_code,
    affectedProductCount,
    alreadyResolved: false,
  };
}

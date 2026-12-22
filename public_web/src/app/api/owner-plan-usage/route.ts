import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  KATMAN_SOZLESMELERI,
  type KatmanKotalari,
  type PaketKatmanKodu,
} from "@/lib/fiyatlandirma";
import { gorunurUrunSayisi, okuMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";

export const dynamic = "force-dynamic";

const GUN_MS = 24 * 60 * 60 * 1000;
const OTUZ_GUN_MS = 30 * GUN_MS;
const DENEME_GUN = KATMAN_SOZLESMELERI.tanisma.denemeGun ?? 14;

const MAGAZA_KOLONLARI =
  "id, slug, created_at, trial_started_at, premium_expires_at, billing_cycle, plan_tier, extra_invoice_credits, extra_invoice_line_credits, privacy_notice_acknowledged, privacy_notice_version, privacy_notice_hash, terms_accepted, terms_version, terms_hash, publication_consent_accepted";

interface MagazaSatiri {
  id: string;
  slug: string;
  created_at: string | null;
  trial_started_at: string | null;
  premium_expires_at: string | null;
  billing_cycle: string | null;
  privacy_notice_acknowledged: boolean | null;
  privacy_notice_version: string | null;
  privacy_notice_hash: string | null;
  terms_accepted: boolean | null;
  terms_version: string | null;
  terms_hash: string | null;
  publication_consent_accepted: boolean | null;
}

interface KullanimSayaclari {
  faturaAdet: number;
  faturaSatir: number;
  gorunurUrun: number;
  blogYazisi: number;
}

interface PlanKullanimYaniti {
  tamam: true;
  magazaVar: true;
  slug: string;
  katman: PaketKatmanKodu;
  katmanAdi: string;
  donem: "aylik" | "yillik";
  ucretliAktif: boolean;
  denemeAktif: boolean;
  pasifKartvizit: boolean;
  kotalar: KatmanKotalari;
  ekFaturaAdet: number;
  ekFaturaSatir: number;
  premiumExpiresAt: string | null;
  kalanGun: number;
  kullanim: KullanimSayaclari;
  yasalOnayTam: boolean;
  acikRizaOnayli: boolean;
}

function hataYaniti(mesaj: string, durum: number) {
  return NextResponse.json({ hata: mesaj }, { status: durum });
}

function bearerTokenAl(request: NextRequest): string {
  const header = request.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ")
    ? header.slice("Bearer ".length).trim()
    : "";
}

function sayiCoz(deger: unknown): number {
  const sayi = Number(deger ?? 0);
  return Number.isFinite(sayi) && sayi > 0 ? Math.trunc(sayi) : 0;
}

function tarihMs(deger: string | null | undefined): number | null {
  if (typeof deger !== "string" || !deger.trim()) return null;
  const ms = Date.parse(deger);
  return Number.isFinite(ms) ? ms : null;
}

export async function GET(request: NextRequest) {
  const admin = getSupabaseAdmin();
  const bearerToken = bearerTokenAl(request);
  const slugParam = (request.nextUrl.searchParams.get("slug") ?? "").trim();

  let magaza: MagazaSatiri | null = null;

  if (bearerToken) {
    const { data: kullaniciYaniti, error: kullaniciHatasi } =
      await admin.auth.getUser(bearerToken);
    const kullanici = kullaniciYaniti?.user;
    if (kullaniciHatasi || !kullanici || kullanici.is_anonymous) {
      return hataYaniti("Oturum geçersiz.", 401);
    }
    const magazaSorgusu = admin
      .from("stores")
      .select(MAGAZA_KOLONLARI)
      .eq("user_id", kullanici.id);
    const { data, error } = await (slugParam
      ? magazaSorgusu.eq("slug", slugParam)
      : magazaSorgusu.order("created_at", { ascending: true }).limit(1)
    ).maybeSingle();
    if (error) {
      console.error("[owner-plan-usage] stores lookup failed:", error.message);
      return hataYaniti("Paket bilgileri şu an okunamıyor.", 503);
    }
    if (slugParam && !data) {
      return hataYaniti("Vitrin bulunamadı.", 404);
    }
    magaza = (data ?? null) as MagazaSatiri | null;
  } else if (slugParam) {
    const cookieStore = await cookies();
    const oturum = verifyOwnerSession(
      cookieStore.get(OWNER_SESSION_COOKIE)?.value,
      slugParam
    );
    if (!oturum) return hataYaniti("Oturum geçersiz.", 401);
    const { data, error } = await admin
      .from("stores")
      .select(MAGAZA_KOLONLARI)
      .eq("id", oturum.storeId)
      .maybeSingle();
    if (error) {
      console.error("[owner-plan-usage] stores lookup failed:", error.message);
      return hataYaniti("Paket bilgileri şu an okunamıyor.", 503);
    }
    magaza = (data ?? null) as MagazaSatiri | null;
  } else {
    return hataYaniti("Oturum bulunamadı.", 401);
  }

  if (!magaza) {
    return NextResponse.json({ tamam: true, magazaVar: false });
  }

  const paketDurumu = await okuMagazaPaketDurumu(admin, {
    storeId: magaza.id,
  }).catch((err: unknown) => {
    console.error(
      "[owner-plan-usage] plan lookup failed:",
      err instanceof Error ? err.message : "unknown"
    );
    return null;
  });
  if (!paketDurumu) {
    return hataYaniti("Paket bilgileri şu an okunamıyor.", 503);
  }

  const simdi = Date.now();
  const baslangicIso =
    paketDurumu.katman === "tanisma"
      ? null
      : new Date(simdi - OTUZ_GUN_MS).toISOString();

  const isSorgusu = admin
    .from("invoice_jobs")
    .select("id")
    .eq("store_id", magaza.id)
    .eq("ingest_complete", true);
  const { data: isler, error: isHatasi } = baslangicIso
    ? await isSorgusu.gte("created_at", baslangicIso)
    : await isSorgusu;

  if (isHatasi) {
    console.error("[owner-plan-usage] invoice_jobs lookup failed:", isHatasi.message);
    return hataYaniti("Kullanım bilgileri şu an okunamıyor.", 503);
  }

  const isKimlikleri = Array.isArray(isler)
    ? isler
        .map((kayit) =>
          kayit && typeof kayit === "object"
            ? (kayit as { id?: unknown }).id
            : null
        )
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];

  let faturaSatir = 0;
  if (isKimlikleri.length > 0) {
    const { count, error } = await admin
      .from("invoice_job_lines")
      .select("job_id", { count: "exact", head: true })
      .in("job_id", isKimlikleri);
    if (error) {
      console.error(
        "[owner-plan-usage] invoice_job_lines lookup failed:",
        error.message
      );
      return hataYaniti("Kullanım bilgileri şu an okunamıyor.", 503);
    }
    faturaSatir = sayiCoz(count);
  }

  const gorunurUrun = await gorunurUrunSayisi(admin, magaza.id);
  if (gorunurUrun === null) {
    console.error("[owner-plan-usage] products lookup failed");
    return hataYaniti("Kullanım bilgileri şu an okunamıyor.", 503);
  }

  const { count: blogSayisi, error: blogHatasi } = await admin
    .from("store_articles")
    .select("id", { count: "exact", head: true })
    .eq("store_slug", magaza.slug)
    .gte("created_at", new Date(simdi - OTUZ_GUN_MS).toISOString());
  if (blogHatasi) {
    console.error("[owner-plan-usage] store_articles lookup failed:", blogHatasi.message);
    return hataYaniti("Kullanım bilgileri şu an okunamıyor.", 503);
  }

  const { data: belgeler, error: belgeHatasi } = await admin
    .from("legal_documents")
    .select("document_type, version, content_hash")
    .eq("is_active", true)
    .in("document_type", ["privacy", "terms"]);
  if (belgeHatasi) {
    console.error("[owner-plan-usage] legal_documents lookup failed:", belgeHatasi.message);
    return hataYaniti("Yasal onay durumu şu an okunamıyor.", 503);
  }

  const belgeListesi = Array.isArray(belgeler)
    ? (belgeler as Array<{
        document_type?: string;
        version?: string;
        content_hash?: string;
      }>)
    : [];
  const privacyBelgesi = belgeListesi.find(
    (belge) => belge.document_type === "privacy"
  );
  const termsBelgesi = belgeListesi.find(
    (belge) => belge.document_type === "terms"
  );

  const yasalOnayTam = Boolean(
    privacyBelgesi?.version &&
      privacyBelgesi.content_hash &&
      termsBelgesi?.version &&
      termsBelgesi.content_hash &&
      magaza.privacy_notice_acknowledged === true &&
      magaza.privacy_notice_version === privacyBelgesi.version &&
      magaza.privacy_notice_hash === privacyBelgesi.content_hash &&
      magaza.terms_accepted === true &&
      magaza.terms_version === termsBelgesi.version &&
      magaza.terms_hash === termsBelgesi.content_hash
  );

  const bitisMs = tarihMs(magaza.premium_expires_at);
  const denemeBaslangicMs = tarihMs(magaza.trial_started_at ?? magaza.created_at);
  let kalanGun = 0;
  if (bitisMs !== null && bitisMs > simdi) {
    kalanGun = Math.max(1, Math.ceil((bitisMs - simdi) / GUN_MS));
  } else if (paketDurumu.denemeAktif && denemeBaslangicMs !== null) {
    kalanGun = Math.max(
      0,
      Math.ceil((denemeBaslangicMs + DENEME_GUN * GUN_MS - simdi) / GUN_MS)
    );
  }

  const yanit: PlanKullanimYaniti = {
    tamam: true,
    magazaVar: true,
    slug: magaza.slug,
    katman: paketDurumu.katman,
    katmanAdi: KATMAN_SOZLESMELERI[paketDurumu.katman].ad,
    donem: magaza.billing_cycle === "yillik" ? "yillik" : "aylik",
    ucretliAktif: paketDurumu.ucretliAktif,
    denemeAktif: paketDurumu.denemeAktif,
    pasifKartvizit: paketDurumu.pasifKartvizit,
    kotalar: paketDurumu.kotalar,
    ekFaturaAdet: paketDurumu.ekFaturaAdet,
    ekFaturaSatir: paketDurumu.ekFaturaSatir,
    premiumExpiresAt: magaza.premium_expires_at,
    kalanGun,
    kullanim: {
      faturaAdet: isKimlikleri.length,
      faturaSatir,
      gorunurUrun,
      blogYazisi: sayiCoz(blogSayisi),
    },
    yasalOnayTam,
    acikRizaOnayli: magaza.publication_consent_accepted === true,
  };

  return NextResponse.json(yanit);
}

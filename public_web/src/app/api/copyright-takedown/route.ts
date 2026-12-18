import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { fingerprintClient, getClientIp } from "@/lib/rentDemoSecurity";
import {
  telifBasvurusuOlustur,
  telifBasvurusuSonuclandir,
  telifYoneticisiEpostasiMi,
} from "@/lib/telifKalkani";

export const dynamic = "force-dynamic";

type AdminUser = {
  id: string;
  email: string;
};

function jsonHata(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ hata: message, ...(extra ?? {}) }, { status });
}

async function rateLimitKontrol(
  request: NextRequest,
  admin: ReturnType<typeof getSupabaseAdmin>,
  aksiyon: "post" | "get" | "patch",
): Promise<NextResponse | null> {
  let clientKey: string;
  try {
    clientKey = fingerprintClient(getClientIp(request));
  } catch {
    return jsonHata("Bu işlem şu anda kullanılamıyor.", 503);
  }

  const maxRequests = aksiyon === "post" ? 5 : 30;
  const windowSeconds = 3600;
  const { data, error } = await admin.rpc("consume_assistant_request", {
    p_client_key: `copyright_takedown:${aksiyon}:${clientKey}`,
    p_max_requests: maxRequests,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    return jsonHata("Bu işlem şu anda kullanılamıyor.", 503);
  }

  const satir = Array.isArray(data) ? data[0] : data;
  if (!satir || typeof satir.allowed !== "boolean") {
    return jsonHata("Bu işlem şu anda kullanılamıyor.", 503);
  }
  if (satir.allowed === false) {
    return jsonHata("Çok fazla istek gönderildi. Lütfen daha sonra tekrar deneyin.", 429, {
      retryAfterSeconds: Number(satir.retry_after_seconds ?? windowSeconds),
    });
  }

  return null;
}

async function bearerKullanicisi(request: NextRequest): Promise<AdminUser | null> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length).trim() : "";
  if (!token) return null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "";
  if (!supabaseUrl || !supabaseAnonKey) return null;

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  const kullanici = data.user;
  if (!kullanici.email || !kullanici.email_confirmed_at) return null;
  const appMetadata = kullanici.app_metadata;
  const googleSaglayici =
    appMetadata?.provider === "google" ||
    (Array.isArray(appMetadata?.providers) && appMetadata.providers.includes("google")) ||
    (Array.isArray(kullanici.identities) && kullanici.identities.some((kimlik) => kimlik?.provider === "google"));
  if (!googleSaglayici) return null;
  return { id: kullanici.id, email: kullanici.email };
}

function genelDurumOzeti(kayit: Record<string, unknown>) {
  return {
    takipKodu: String(kayit.tracking_code ?? ""),
    markaAdi: String(kayit.brand_name ?? ""),
    kapsam: String(kayit.scope ?? ""),
    durum: String(kayit.status ?? ""),
    olusturulmaTarihi: String(kayit.created_at ?? ""),
    sonuclanmaTarihi: kayit.resolved_at ? String(kayit.resolved_at) : null,
    kararNotu: kayit.decision_note ? String(kayit.decision_note) : null,
  };
}

function yoneticiOzet(kayit: Record<string, unknown>) {
  return {
    id: String(kayit.id ?? ""),
    takipKodu: String(kayit.tracking_code ?? ""),
    markaAdi: String(kayit.brand_name ?? ""),
    kapsam: String(kayit.scope ?? ""),
    durum: String(kayit.status ?? ""),
    hedefUrl: String(kayit.target_url ?? ""),
    hedefAlanAdi: kayit.target_domain ? String(kayit.target_domain) : null,
    hedefR2Anahtari: kayit.target_r2_key ? String(kayit.target_r2_key) : null,
    basvuranAdSoyad: String(kayit.requester_name ?? ""),
    basvuranSifat: String(kayit.requester_role ?? ""),
    basvuranEposta: String(kayit.requester_email ?? ""),
    basvuranTelefon: String(kayit.requester_phone ?? ""),
    hakSahipligiKaniti: String(kayit.ownership_proof ?? ""),
    olusturulmaTarihi: String(kayit.created_at ?? ""),
    sonuclanmaTarihi: kayit.resolved_at ? String(kayit.resolved_at) : null,
    kararNotu: kayit.decision_note ? String(kayit.decision_note) : null,
    etkilenenUrunSayisi: Number(kayit.affected_product_count ?? 0),
  };
}

export async function POST(request: NextRequest) {
  let admin: ReturnType<typeof getSupabaseAdmin>;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return jsonHata("Sunucu yapılandırması eksik.", 500);
  }

  const limitYaniti = await rateLimitKontrol(request, admin, "post");
  if (limitYaniti) return limitYaniti;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonHata("Geçersiz istek gövdesi.", 400);
  }

  let reporterIpHash: string | null = null;
  try {
    reporterIpHash = fingerprintClient(getClientIp(request));
  } catch {
    reporterIpHash = null;
  }

  try {
    const kayit = await telifBasvurusuOlustur(admin, {
      requesterName: String(body.requesterName ?? ""),
      requesterRole: String(body.requesterRole ?? ""),
      requesterEmail: String(body.requesterEmail ?? ""),
      requesterPhone: String(body.requesterPhone ?? ""),
      brandName: String(body.brandName ?? ""),
      ownershipProof: String(body.ownershipProof ?? ""),
      scope: String(body.scope ?? ""),
      targetUrl: String(body.targetUrl ?? ""),
      targetDomain: String(body.targetDomain ?? ""),
      goodFaithDeclared: body.goodFaithDeclared === true,
      reporterIpHash,
    });
    return NextResponse.json(
      {
        basarili: true,
        takipKodu: kayit.tracking_code,
        durum: "pending",
        olusturulmaTarihi: kayit.created_at,
      },
      { status: 201 },
    );
  } catch (err: unknown) {
    const status = typeof (err as { status?: unknown })?.status === "number" ? (err as { status: number }).status : 500;
    const message =
      status >= 400 && status < 500 && err instanceof Error && err.message
        ? err.message
        : "Başvuru kaydedilemedi.";
    return jsonHata(message, status);
  }
}

export async function GET(request: NextRequest) {
  let admin: ReturnType<typeof getSupabaseAdmin>;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return jsonHata("Sunucu yapılandırması eksik.", 500);
  }

  const limitYaniti = await rateLimitKontrol(request, admin, "get");
  if (limitYaniti) return limitYaniti;

  const kullanici = await bearerKullanicisi(request);
  if (kullanici && telifYoneticisiEpostasiMi(kullanici.email)) {
    const sonuc = await admin
      .from("copyright_takedown_requests")
      .select("id, tracking_code, requester_name, requester_role, requester_email, requester_phone, brand_name, ownership_proof, scope, target_url, target_domain, target_r2_key, status, decision_note, affected_product_count, created_at, resolved_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (sonuc.error) {
      return jsonHata("Başvurular okunamadı.", 500);
    }
    const basvurular = (Array.isArray(sonuc.data) ? sonuc.data : []).map((kayit) =>
      yoneticiOzet(kayit as Record<string, unknown>),
    );
    return NextResponse.json({ yonetici: true, basvurular });
  }

  const takipKodu = (request.nextUrl.searchParams.get("takipKodu") ?? "").trim();
  if (!takipKodu) {
    return jsonHata("Takip kodu zorunludur.", 400);
  }

  const sonuc = await admin
    .from("copyright_takedown_requests")
    .select("tracking_code, brand_name, scope, status, created_at, resolved_at, decision_note")
    .eq("tracking_code", takipKodu)
    .maybeSingle();
  if (sonuc.error) {
    return jsonHata("Başvuru durumu okunamadı.", 500);
  }
  if (!sonuc.data) {
    return jsonHata("Başvuru bulunamadı.", 404);
  }
  return NextResponse.json({ basvuru: genelDurumOzeti(sonuc.data as Record<string, unknown>) });
}

export async function PATCH(request: NextRequest) {
  let admin: ReturnType<typeof getSupabaseAdmin>;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return jsonHata("Sunucu yapılandırması eksik.", 500);
  }

  const limitYaniti = await rateLimitKontrol(request, admin, "patch");
  if (limitYaniti) return limitYaniti;

  const kullanici = await bearerKullanicisi(request);
  if (!kullanici) {
    return jsonHata("Oturum bulunamadı.", 401);
  }
  if (!telifYoneticisiEpostasiMi(kullanici.email)) {
    return jsonHata("Bu işlem için yetkiniz yok.", 403);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonHata("Geçersiz istek gövdesi.", 400);
  }

  const requestId = String(body.requestId ?? "").trim();
  const karar = String(body.karar ?? "").trim();
  const kararNotu = String(body.kararNotu ?? "").trim();

  if (karar !== "approved" && karar !== "rejected") {
    return jsonHata("Karar geçersiz.", 400);
  }

  try {
    const sonuc = await telifBasvurusuSonuclandir(admin, {
      requestId,
      karar,
      yoneticiEposta: kullanici.email,
      kararNotu,
    });
    return NextResponse.json({
      basarili: true,
      durum: sonuc.durum,
      takipKodu: sonuc.trackingCode,
      etkilenenUrunSayisi: sonuc.affectedProductCount,
      zatenSonuclanmis: sonuc.alreadyResolved,
    });
  } catch (err: unknown) {
    const status = typeof (err as { status?: unknown })?.status === "number" ? (err as { status: number }).status : 500;
    const message =
      status >= 400 && status < 500 && err instanceof Error && err.message
        ? err.message
        : "Başvuru sonuçlandırılamadı.";
    return jsonHata(message, status);
  }
}

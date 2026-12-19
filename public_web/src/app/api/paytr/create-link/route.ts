import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import {
  OWNER_SESSION_COOKIE,
  verifyOwnerSession,
} from "@/lib/ownerSession";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  paytrCreateLinkPayload,
  paytrEnv,
  PAYTR_AYLIK_PREMIUM_KRUS,
  PAYTR_LINK_API_URL,
} from "@/lib/paytr";
import { trafikIzKaydet } from "@/lib/trafikIzKaydet";

// "Premium ile yayınla" → PayTR ödeme linki üretir (spec PR #4).
//
// Zincir:
//   istek {slug}
//   → HttpOnly sahip çerezi doğrulanır (storeId çerezden gelir, gövdeden
//     token ALINMAZ — owner-publish deseni)
//   → create_premium_order RPC (bekleyen sipariş, service_role)
//   → PayTR Link API Create (imzalı) → { link } döner
//
// callback_id benzersiz üretilir (vx_ + uuid) — premium_orders'taki unique
// kısıtı aynı siparişin iki kez açılmasını engeller. merchant_oid'i PayTR
// kendisi üretir (bkz. lib/paytr.ts); sipariş eşleştirmesi callback_id
// iledir. Ödeme yalnız /api/paytr/callback üzerinden (imza doğrulanmış)
// işlenir; bu rota yalnız linki üretir, premium YAZMAZ.
//
// Loglama yalnız hata mesajı; oturum tokenı ve sipariş içeriği loglanmaz.

export const dynamic = "force-dynamic";

const HATA_METNI: Record<string, string> = {
  INVALID_SESSION_TOKEN:
    "Oturumun geçersiz veya süresi dolmuş. Önizlemeyi tekrar aç.",
  STORE_NOT_FOUND: "Vitrin bulunamadı.",
  RATE_LIMITED: "Çok fazla ödeme isteği yapıldı. Lütfen biraz sonra tekrar dene.",
};

export async function POST(request: NextRequest) {
  let govde: { slug?: unknown };
  try {
    govde = await request.json();
  } catch {
    return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";

  if (!slug) {
    return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 400 });
  }

  // Oturum YALNIZ çerezden okunur.
  const cookieStore = await cookies();
  const ownerSessionCookie = cookieStore.get(OWNER_SESSION_COOKIE)?.value;
  const ownerSession = verifyOwnerSession(ownerSessionCookie, slug);

  if (!ownerSession) {
    return NextResponse.json(
      { hata: HATA_METNI.INVALID_SESSION_TOKEN },
      { status: 401 }
    );
  }

  const admin = getSupabaseAdmin();
  const { data: magaza, error: magazaHatasi } = await admin
    .from("stores")
    .select(
      "privacy_notice_acknowledged, privacy_notice_version, privacy_notice_hash, terms_accepted, terms_version, terms_hash"
    )
    .eq("id", ownerSession.storeId)
    .maybeSingle();

  if (magazaHatasi) {
    console.error("[paytr/create-link] stores lookup failed:", magazaHatasi.message);
    return NextResponse.json(
      { hata: "Vitrin doğrulanamadı. Lütfen tekrar dene." },
      { status: 500 }
    );
  }

  if (!magaza) {
    return NextResponse.json({ hata: HATA_METNI.STORE_NOT_FOUND }, { status: 400 });
  }

  const magazaKaydi = magaza as {
    privacy_notice_acknowledged: boolean | null;
    privacy_notice_version: string | null;
    privacy_notice_hash: string | null;
    terms_accepted: boolean | null;
    terms_version: string | null;
    terms_hash: string | null;
  };

  if (
    magazaKaydi.privacy_notice_acknowledged !== true ||
    magazaKaydi.terms_accepted !== true
  ) {
    return NextResponse.json(
      {
        hata: "Ödeme başlatılmadan önce Aydınlatma Metni ve Kullanım Şartları onaylanmalıdır.",
        kod: "LEGAL_ACCEPTANCE_REQUIRED",
      },
      { status: 422 }
    );
  }

  const { data: aktifBelgeler, error: belgeHatasi } = await admin
    .from("legal_documents")
    .select("document_type, version, content_hash")
    .eq("is_active", true)
    .in("document_type", ["privacy", "terms"]);

  if (belgeHatasi) {
    console.error("[paytr/create-link] legal_documents lookup failed:", belgeHatasi.message);
    return NextResponse.json(
      { hata: "Yasal onay durumu şu an doğrulanamıyor. Lütfen daha sonra tekrar dene." },
      { status: 503 }
    );
  }

  const aktifBelgeListesi = Array.isArray(aktifBelgeler)
    ? (aktifBelgeler as Array<{
        document_type?: string;
        version?: string;
        content_hash?: string;
      }>)
    : [];
  const privacyBelgesi = aktifBelgeListesi.find(
    (belge) => belge.document_type === "privacy"
  );
  const termsBelgesi = aktifBelgeListesi.find(
    (belge) => belge.document_type === "terms"
  );

  if (
    !privacyBelgesi?.version ||
    !privacyBelgesi.content_hash ||
    !termsBelgesi?.version ||
    !termsBelgesi.content_hash
  ) {
    return NextResponse.json(
      { hata: "Yasal onay durumu şu an doğrulanamıyor. Lütfen daha sonra tekrar dene." },
      { status: 503 }
    );
  }

  const onayEskiMi =
    !magazaKaydi.privacy_notice_version ||
    !magazaKaydi.privacy_notice_hash ||
    !magazaKaydi.terms_version ||
    !magazaKaydi.terms_hash ||
    magazaKaydi.privacy_notice_version !== privacyBelgesi.version ||
    magazaKaydi.privacy_notice_hash !== privacyBelgesi.content_hash ||
    magazaKaydi.terms_version !== termsBelgesi.version ||
    magazaKaydi.terms_hash !== termsBelgesi.content_hash;

  if (onayEskiMi) {
    return NextResponse.json(
      {
        hata: "Sözleşme metinleri güncellenmiş. Ödeme öncesinde güncel Aydınlatma Metni ve Kullanım Şartları onaylanmalıdır.",
        kod: "LEGAL_VERSION_STALE",
      },
      { status: 422 }
    );
  }

  // PayTR kimlikleri henüz tanımlı değilse dürüstçe söyle — numara Vercel
  // env'ine girilince bu rota hiç değişmeden çalışır.
  const env = paytrEnv();
  if (!env) {
    return NextResponse.json(
      {
        hata: "Ödeme altyapısı henüz yapılandırılmadı. Lütfen daha sonra tekrar dene.",
      },
      { status: 503 }
    );
  }

  const callbackId = `vx_${randomUUID().replace(/-/g, "")}`;

  const { error: siparisHatasi } = await admin.rpc(
    "create_premium_order",
    {
      p_store_id: ownerSession.storeId,
      p_callback_id: callbackId,
      p_amount_kurus: PAYTR_AYLIK_PREMIUM_KRUS,
      p_currency: "TRY",
    }
  );

  if (siparisHatasi) {
    const metin = HATA_METNI[siparisHatasi.message] ?? "Ödeme başlatılamadı.";
    console.error("[paytr/create-link] create_premium_order failed:", siparisHatasi.message);
    return NextResponse.json({ hata: metin }, { status: 400 });
  }

  const payload = paytrCreateLinkPayload({
    merchantId: env.merchantId,
    merchantKey: env.merchantKey,
    merchantSalt: env.merchantSalt,
    name: "Vixrex Premium — Aylık",
    callbackId,
    callbackLink: `${request.nextUrl.origin}/api/paytr/callback`,
  });

  let paytrYanit: Response;
  try {
    paytrYanit = await fetch(PAYTR_LINK_API_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: payload.toString(),
      cache: "no-store",
    });
  } catch (err) {
    console.error("[paytr/create-link] PayTR isteği başarısız:", err);
    return NextResponse.json(
      { hata: "Ödeme sağlayıcısına ulaşılamadı. Lütfen tekrar dene." },
      { status: 502 }
    );
  }

  const paytrBody = (await paytrYanit.json().catch(() => null)) as {
    status?: string;
    link?: string;
    error_message?: string;
  } | null;

  if (!paytrYanit.ok || !paytrBody || paytrBody.status !== "success" || !paytrBody.link) {
    console.error(
      "[paytr/create-link] PayTR hata:",
      paytrBody?.error_message ?? `http ${paytrYanit.status}`
    );
    return NextResponse.json(
      { hata: "Ödeme linki oluşturulamadı. Lütfen tekrar dene." },
      { status: 502 }
    );
  }

  await trafikIzKaydet(request, {
    action: "paytr.order.created",
    storeId: ownerSession.storeId,
    ek: {
      slug,
      callbackId,
      amountKurus: PAYTR_AYLIK_PREMIUM_KRUS,
      termsVersion: magazaKaydi.terms_version,
      privacyNoticeVersion: magazaKaydi.privacy_notice_version,
    },
  });

  return NextResponse.json({ tamam: true, link: paytrBody.link });
}

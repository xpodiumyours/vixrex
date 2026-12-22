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
  PAYTR_LINK_API_URL,
} from "@/lib/paytr";
import { odemePlaniniCoz } from "@/lib/fiyatlandirma";
import { cozMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";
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
  let govde: { slug?: unknown; planCode?: unknown } = {};
  try {
    const hamGovde = await request.json();
    if (hamGovde && typeof hamGovde === "object" && !Array.isArray(hamGovde)) {
      govde = hamGovde as { slug?: unknown; planCode?: unknown };
    }
  } catch {
    govde = {};
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";

  const authHeader = request.headers.get("authorization") ?? "";
  const bearerToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length).trim()
    : "";

  if (!slug && !bearerToken) {
    return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 400 });
  }

  if (govde.planCode !== undefined) {
    if (typeof govde.planCode !== "string" || govde.planCode.trim() === "") {
      return NextResponse.json(
        { hata: "Geçersiz paket kodu.", kod: "INVALID_PLAN_CODE" },
        { status: 400 }
      );
    }
  }

  const planKodu =
    typeof govde.planCode === "string"
      ? govde.planCode.trim()
      : "esnaf_vitrin_aylik";
  const plan = odemePlaniniCoz(planKodu);

  if (!plan) {
    return NextResponse.json(
      { hata: "Geçersiz paket kodu.", kod: "INVALID_PLAN_CODE" },
      { status: 400 }
    );
  }

  // Oturum YALNIZ çerezden okunur.
  const cookieStore = await cookies();
  const ownerSessionCookie = cookieStore.get(OWNER_SESSION_COOKIE)?.value;
  const ownerSession = slug ? verifyOwnerSession(ownerSessionCookie, slug) : null;

  const admin = getSupabaseAdmin();

  let storeId = ownerSession?.storeId ?? "";
  let cozulenSlug = ownerSession?.slug ?? slug;
  let sahipKullaniciId = "";

  if (!ownerSession) {
    if (!bearerToken) {
      return NextResponse.json(
        { hata: HATA_METNI.INVALID_SESSION_TOKEN },
        { status: 401 }
      );
    }
    const { data: kullaniciYaniti, error: kullaniciHatasi } =
      await admin.auth.getUser(bearerToken);
    const kullanici = kullaniciYaniti?.user;
    if (kullaniciHatasi || !kullanici || kullanici.is_anonymous) {
      return NextResponse.json(
        { hata: HATA_METNI.INVALID_SESSION_TOKEN },
        { status: 401 }
      );
    }
    sahipKullaniciId = kullanici.id;
  }

  const magazaSorgusu = admin
    .from("stores")
    .select(
      "id, slug, privacy_notice_acknowledged, privacy_notice_version, privacy_notice_hash, terms_accepted, terms_version, terms_hash, premium_expires_at, created_at, trial_started_at, plan_tier"
    );

  const { data: magaza, error: magazaHatasi } = ownerSession
    ? await magazaSorgusu.eq("id", ownerSession.storeId).maybeSingle()
    : await (slug
        ? magazaSorgusu.eq("user_id", sahipKullaniciId).eq("slug", slug)
        : magazaSorgusu
            .eq("user_id", sahipKullaniciId)
            .order("created_at", { ascending: true })
            .limit(1)
      ).maybeSingle();

  if (magazaHatasi) {
    console.error("[paytr/create-link] stores lookup failed:", magazaHatasi.message);
    return NextResponse.json(
      { hata: "Vitrin doğrulanamadı. Lütfen tekrar dene." },
      { status: 500 }
    );
  }

  if (!magaza) {
    if (ownerSession) {
      return NextResponse.json({ hata: HATA_METNI.STORE_NOT_FOUND }, { status: 400 });
    }
    return NextResponse.json(
      { hata: "Bu mağaza bu hesaba bağlı değil.", kod: "STORE_FORBIDDEN" },
      { status: 403 }
    );
  }

  if (!ownerSession) {
    const magazaKimligi = magaza as { id?: string | null; slug?: string | null };
    if (!magazaKimligi.id || !magazaKimligi.slug) {
      return NextResponse.json(
        { hata: "Bu mağaza bu hesaba bağlı değil.", kod: "STORE_FORBIDDEN" },
        { status: 403 }
      );
    }
    storeId = magazaKimligi.id;
    cozulenSlug = magazaKimligi.slug;
  }

  const magazaKaydi = magaza as {
    privacy_notice_acknowledged: boolean | null;
    privacy_notice_version: string | null;
    privacy_notice_hash: string | null;
    terms_accepted: boolean | null;
    terms_version: string | null;
    terms_hash: string | null;
    premium_expires_at: string | null;
    created_at: string | null;
    trial_started_at: string | null;
    plan_tier: string | null;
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

  const simdi = Date.now();
  const premiumBitis = magazaKaydi.premium_expires_at
    ? Date.parse(magazaKaydi.premium_expires_at)
    : Number.NaN;
  const paketDurumu = cozMagazaPaketDurumu(magazaKaydi);
  const aktifMi = !paketDurumu.pasifKartvizit;

  if (plan.tur === "ek_fatura") {
    if (!aktifMi) {
      return NextResponse.json(
        {
          hata: "Ek fatura paketi için aktif bir paket veya geçerli deneme süresi gerekir.",
          kod: "ACTIVE_PLAN_REQUIRED",
        },
        { status: 422 }
      );
    }
  }

  const katmanSirasi: Record<string, number> = {
    esnaf_vitrin: 1,
    buyuyen_magaza: 2,
    pro_magaza: 3,
  };
  const mevcutKatman =
    typeof magazaKaydi.plan_tier === "string" ? magazaKaydi.plan_tier : "";
  const yeniKatman = plan.katmanKodu ?? "";
  if (
    plan.tur === "abonelik" &&
    yeniKatman &&
    Number.isFinite(premiumBitis) &&
    premiumBitis > simdi + 7 * 24 * 60 * 60 * 1000 &&
    (katmanSirasi[mevcutKatman] ?? 0) > (katmanSirasi[yeniKatman] ?? 0)
  ) {
    return NextResponse.json(
      {
        kod: "HIGHER_PLAN_ACTIVE",
        hata: "Mevcut üst paket süreniz devam ederken alt pakete geçiş yapılamaz; dönem sonunda geçebilirsiniz.",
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
      p_store_id: storeId,
      p_callback_id: callbackId,
      p_amount_kurus: plan.tutarKurus,
      p_currency: "TRY",
      p_plan_code: plan.planCode,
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
    productName: plan.sepetBasligi,
    amountKurus: plan.tutarKurus,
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
    storeId,
    ek: {
      slug: cozulenSlug,
      callbackId,
      planCode: plan.planCode,
      amountKurus: plan.tutarKurus,
      termsVersion: magazaKaydi.terms_version,
      privacyNoticeVersion: magazaKaydi.privacy_notice_version,
    },
  });

  return NextResponse.json({ tamam: true, link: paytrBody.link });
}

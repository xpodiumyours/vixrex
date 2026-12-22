import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import {
  renewOwnerSessionFromBearer,
  renewOwnerSessionFromGuestDevice,
  setOwnerSessionCookie,
} from "@/lib/guestDeviceSession";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { trafikIzKaydet } from "@/lib/trafikIzKaydet";

// Sahip oturumundan yasal onay verir (Vixrex Asistan içinden, üyelik
// paneline gitmeden). owner-publish/route.ts ile birebir aynı oturum
// deseni: token yalnız HttpOnly çerezden okunur, gövdeden ALINMAZ.
//
// Zincir:
//   istek {slug}
//   → sahip çerezi doğrulanır
//   → accept_store_legal_consent RPC'si çağrılır
//   → RPC aktif legal_documents sürümünü SUNUCUDA okuyup stores'a yazar
//   → başarıda owner-publish artık PRIVACY/TERMS/CONSENT hatası vermez
//
// Bu uç genel taslak alan düzenleme yolundan (owner-draft) AYRIDIR —
// yasal alanlar owner_forbidden_draft_keys()'te kalmaya devam eder
// (docs/vitrin-alan-semasi.md §7). Buradan yalnız TEK, dar bir eylem
// yapılır: aktif sürümü kabul et.

export const dynamic = "force-dynamic";

const HATA_METNI: Record<string, string> = {
  INVALID_SESSION_TOKEN:
    "Oturumun geçersiz veya süresi dolmuş. Önizlemeyi tekrar aç.",
  DEMO_STORE_IMMUTABLE: "Bu örnek vitrin için onay verilemez.",
  LEGAL_DOCUMENT_MISSING:
    "Yasal belgeler şu an yüklenemiyor. Lütfen daha sonra tekrar dene.",
};

const DURUM_MAP: Record<string, number> = {
  INVALID_SESSION_TOKEN: 401,
  DEMO_STORE_IMMUTABLE: 409,
  LEGAL_DOCUMENT_MISSING: 503,
};

function supabaseAnon() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      ""
  );
}

export async function POST(request: NextRequest) {
  let govde: { slug?: unknown; privacyAcknowledged?: unknown; termsAccepted?: unknown; publicationConsent?: unknown };
  try {
    govde = await request.json();
  } catch {
    return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";

  if (!slug) {
    return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 400 });
  }

  if (
    govde.privacyAcknowledged !== true ||
    govde.termsAccepted !== true
  ) {
    return NextResponse.json(
      { hata: "Aydınlatma Metni ve Kullanım Şartları ayrı ayrı işaretlenmelidir." },
      { status: 422 }
    );
  }

  const acikRiza = govde.publicationConsent === true;

  // Oturum YALNIZ çerezden okunur. Gövdeden gelen bir token kabul edilmez.
  const cookieStore = await cookies();
  const ownerSessionCookie = cookieStore.get(OWNER_SESSION_COOKIE)?.value;
  let ownerSession = verifyOwnerSession(ownerSessionCookie, slug);
  let yeniOturumCerez: string | undefined;

  if (!ownerSession) {
    const yenilenen = await renewOwnerSessionFromGuestDevice(cookieStore, slug);
    if (yenilenen) {
      ownerSession = yenilenen.session;
      yeniOturumCerez = yenilenen.yeniCerez;
    }
  }

  if (!ownerSession) {
    const authHeader = request.headers.get("authorization") ?? "";
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice("Bearer ".length).trim()
      : "";
    if (bearerToken) {
      const admin = getSupabaseAdmin();
      const { data: kullaniciYaniti, error: kullaniciHatasi } =
        await admin.auth.getUser(bearerToken);
      const kullanici = kullaniciYaniti?.user;
      if (kullaniciHatasi || !kullanici || kullanici.is_anonymous) {
        return NextResponse.json(
          { hata: HATA_METNI.INVALID_SESSION_TOKEN },
          { status: 401 }
        );
      }
      const { data: magaza, error: magazaHatasi } = await admin
        .from("stores")
        .select("id, user_id")
        .eq("slug", slug)
        .maybeSingle();
      if (magazaHatasi) {
        console.error("[owner-accept-legal] stores lookup failed:", magazaHatasi.message);
        return NextResponse.json(
          { hata: "Vitrin doğrulanamadı. Lütfen tekrar dene." },
          { status: 500 }
        );
      }
      if (!magaza) {
        return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });
      }
      if (magaza.user_id !== kullanici.id) {
        return NextResponse.json(
          { hata: "Bu vitrin bu hesaba bağlı değil." },
          { status: 403 }
        );
      }
      const yenilenen = await renewOwnerSessionFromBearer(authHeader, slug);
      if (!yenilenen) {
        return NextResponse.json(
          { hata: HATA_METNI.INVALID_SESSION_TOKEN },
          { status: 401 }
        );
      }
      ownerSession = yenilenen.session;
      yeniOturumCerez = yenilenen.yeniCerez;
    }
  }

  if (!ownerSession) {
    return NextResponse.json(
      { hata: HATA_METNI.INVALID_SESSION_TOKEN },
      { status: 401 }
    );
  }

  const rpcArgumanlari = (sessionToken: string) =>
    acikRiza
      ? { p_session_token: sessionToken }
      : { p_session_token: sessionToken, p_publication_consent: false };

  let sonuc = await supabaseAnon().rpc(
    "accept_store_legal_consent",
    rpcArgumanlari(ownerSession.sessionToken),
  );
  if (sonuc.error?.message === "INVALID_SESSION_TOKEN" && !yeniOturumCerez) {
    const yenilenen = await renewOwnerSessionFromGuestDevice(cookieStore, slug);
    if (yenilenen) {
      ownerSession = yenilenen.session;
      yeniOturumCerez = yenilenen.yeniCerez;
      sonuc = await supabaseAnon().rpc(
        "accept_store_legal_consent",
        rpcArgumanlari(ownerSession.sessionToken),
      );
    }
  }
  const { error, data } = sonuc;

  if (error) {
    const metin =
      HATA_METNI[error.message] ?? "Onay verilemedi. Lütfen tekrar dene.";
    // Hata kodu loglanır; oturum tokenı ve taslak içeriği loglanmaz.
    console.error("[owner-accept-legal] accept failed:", error.message);
    const durum = DURUM_MAP[error.message] ?? 500;
    return NextResponse.json({ hata: metin }, { status: durum });
  }

  const response = NextResponse.json({
    tamam: true,
    slug,
    kabulEdildi: (data as { accepted?: boolean } | null)?.accepted ?? false,
  });
  await trafikIzKaydet(request, {
    action: "legal.consent.accepted",
    storeId: ownerSession.storeId,
    ek: { slug, acikRiza },
  });
  if (yeniOturumCerez) setOwnerSessionCookie(response, yeniOturumCerez);
  return response;
}

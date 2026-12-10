import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  OWNER_SESSION_COOKIE,
  signGuestDeviceBinding,
  signOwnerSession,
  verifyOwnerSession,
} from "@/lib/ownerSession";
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import {
  renewOwnerSessionFromGuestDevice,
  setGuestDeviceCookie,
  setOwnerSessionCookie,
} from "@/lib/guestDeviceSession";
import { fingerprintClient, getClientIp } from "@/lib/rentDemoSecurity";

/**
 * Fatura ile vitrin oluşturma akışı için yayınlanmamış (is_published=false)
 * taslak vitrin başlatır veya cihaz/hesap üzerindeki mevcut vitrini döner.
 *
 * Güvenlik ve maliyet kuralları:
 * - İdempotent: geçerli sahip oturumu, 14 günlük misafir cihaz bağı veya kalıcı
 *   kullanıcı vitrini varsa yeni satır açmaz, mevcut vitrini döner.
 * - IP HMAC oran sınırı: saatte en fazla 5 yeni taslak (üretimde fail-closed;
 *   Preview ortamında service-role yoksa owner-draft ile aynı dar istisna).
 * - Dış dünyaya kapalı: is_published=false kalır; /v/[slug], /kesfet ve arama
 *   motorlarında görünmez.
 */

export const dynamic = "force-dynamic";

const IP_TASLAK_LIMIT_SAAT = 5;
const PENCERE_SANIYE = 3600;

function generateDraftSlug(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const rand = Array.from(bytes, (b) => b.toString(36).padStart(2, "0"))
    .join("")
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 8);
  const ts = Date.now().toString(36);
  return `taslak-${ts}-${rand}`.slice(0, 60);
}

function generateEditToken(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => b.toString(16).padStart(2, "0")).join("");
}

function supabaseAnon(bearerToken?: string) {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      "",
    {
      ...(bearerToken
        ? { global: { headers: { Authorization: `Bearer ${bearerToken}` } } }
        : {}),
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
}

function optionalAdmin(): SupabaseClient | null {
  try {
    return getSupabaseAdmin();
  } catch (err) {
    if (process.env.VERCEL_ENV === "preview") {
      console.warn("[create-draft-store] preview service role unavailable");
      return null;
    }
    throw err;
  }
}

async function acikOturumOlustur(
  client: SupabaseClient,
  slug: string,
  editToken: string,
): Promise<{ cerez: string; storeId: string } | null> {
  const { data: olusan, error: olusmaHatasi } = await client.rpc(
    "create_owner_session",
    { p_slug: slug, p_edit_token: editToken },
  );
  const kod =
    typeof olusan === "object" && olusan !== null
      ? String((olusan as { code?: unknown }).code ?? "").trim()
      : "";
  if (olusmaHatasi || !kod) return null;

  const { data: tuketilen, error: tuketimHatasi } = await client.rpc(
    "consume_owner_session",
    { p_slug: slug, p_code: kod },
  );
  const oturum = tuketilen as {
    store_id?: string;
    slug?: string;
    session_token?: string;
  } | null;
  if (
    tuketimHatasi ||
    !oturum?.store_id ||
    !oturum?.session_token ||
    oturum.slug !== slug
  ) {
    return null;
  }
  return {
    cerez: signOwnerSession(oturum.store_id, slug, oturum.session_token),
    storeId: oturum.store_id,
  };
}

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    let admin: SupabaseClient | null;
    try {
      admin = optionalAdmin();
    } catch (err) {
      console.error("[create-draft-store] admin init failed:", err);
      return NextResponse.json(
        { hata: "Taslak vitrin şu an başlatılamıyor. Bir dakika sonra tekrar dene." },
        { status: 503 },
      );
    }

    // 1. Geçerli kısa süreli sahip oturumu varsa mevcut vitrini yeniden kullan.
    const rawOwnerCookie = cookieStore.get(OWNER_SESSION_COOKIE)?.value;
    let hintedSlug = "";
    if (rawOwnerCookie) {
      try {
        const part = rawOwnerCookie.split(".")[0] ?? "";
        const decoded = JSON.parse(
          Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf-8"),
        ) as { slug?: unknown };
        hintedSlug = typeof decoded.slug === "string" ? decoded.slug : "";
      } catch {
        hintedSlug = "";
      }
    }
    const mevcutOturum = hintedSlug
      ? verifyOwnerSession(rawOwnerCookie, hintedSlug)
      : null;
    if (mevcutOturum) {
      if (!admin) {
        return NextResponse.json(
          {
            tamam: true,
            slug: mevcutOturum.slug,
            storeId: mevcutOturum.storeId,
            is_published: false,
            mevcut: true,
          },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      }
      if (await ownerSessionStillActive(admin, mevcutOturum)) {
        const { data: magaza } = await admin
          .from("stores")
          .select("id, slug, is_published")
          .eq("id", mevcutOturum.storeId)
          .maybeSingle();
        if (magaza?.slug) {
          return NextResponse.json(
            {
              tamam: true,
              slug: magaza.slug,
              storeId: magaza.id,
              is_published: Boolean(magaza.is_published),
              mevcut: true,
            },
            { headers: { "Cache-Control": "private, no-store" } },
          );
        }
      }
    }

    // 2. 14 günlük misafir cihaz bağı varsa yeni taslak açma, oturumu yenile.
    const yenilenen = await renewOwnerSessionFromGuestDevice(cookieStore);
    if (yenilenen) {
      let yayinda = false;
      if (admin) {
        const { data: magaza } = await admin
          .from("stores")
          .select("is_published")
          .eq("id", yenilenen.session.storeId)
          .maybeSingle();
        yayinda = Boolean(magaza?.is_published);
      }
      const response = NextResponse.json(
        {
          tamam: true,
          slug: yenilenen.session.slug,
          storeId: yenilenen.session.storeId,
          is_published: yayinda,
          mevcut: true,
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
      setOwnerSessionCookie(response, yenilenen.yeniCerez);
      return response;
    }

    // 3. İstemci Bearer token gönderdiyse kalıcı kullanıcıyı kontrol et.
    const authHeader = request.headers.get("authorization") || "";
    const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
    let kaliciKullaniciId: string | null = null;
    const rpcClient = supabaseAnon(bearerToken || undefined);

    if (bearerToken) {
      const { data: userData } = await rpcClient.auth.getUser();
      const user = userData?.user;
      if (user && user.is_anonymous !== true) {
        kaliciKullaniciId = user.id;
        if (admin) {
          const { data: mevcutMagaza } = await admin
            .from("stores")
            .select("id, slug, edit_token, is_published")
            .eq("user_id", user.id)
            .maybeSingle();
          if (mevcutMagaza?.slug && mevcutMagaza.edit_token) {
            const yeniOturum = await acikOturumOlustur(
              admin,
              String(mevcutMagaza.slug),
              String(mevcutMagaza.edit_token),
            );
            const response = NextResponse.json(
              {
                tamam: true,
                slug: mevcutMagaza.slug,
                storeId: mevcutMagaza.id,
                is_published: Boolean(mevcutMagaza.is_published),
                mevcut: true,
              },
              { headers: { "Cache-Control": "private, no-store" } },
            );
            if (yeniOturum) setOwnerSessionCookie(response, yeniOturum.cerez);
            return response;
          }
        }
      }
    }

    // 4. IP tabanlı oran sınırı (bot / tek kullanımlık taslak spam koruması).
    if (admin) {
      let clientKey = "";
      try {
        clientKey = fingerprintClient(getClientIp(request));
      } catch (err) {
        console.error("[create-draft-store] IP parmak izi üretilemedi:", err);
        return NextResponse.json(
          { hata: "Taslak vitrin şu an başlatılamıyor. Bir dakika sonra tekrar dene." },
          { status: 503 },
        );
      }

      const limitSonucu = await admin.rpc("consume_assistant_request", {
        p_client_key: `draft_store_ip:${clientKey}`,
        p_max_requests: IP_TASLAK_LIMIT_SAAT,
        p_window_seconds: PENCERE_SANIYE,
      });
      const limit = Array.isArray(limitSonucu.data)
        ? limitSonucu.data[0]
        : limitSonucu.data;
      if (limitSonucu.error || typeof limit?.allowed !== "boolean") {
        console.error("[create-draft-store] kota sayaci kullanilamiyor", {
          code: limitSonucu.error?.code ?? "INVALID_RATE_LIMIT_RESPONSE",
        });
        return NextResponse.json(
          { hata: "Taslak vitrin şu an başlatılamıyor. Bir dakika sonra tekrar dene." },
          { status: 503, headers: { "Retry-After": "60" } },
        );
      }
      if (!limit.allowed) {
        return NextResponse.json(
          {
            hata: `Çok fazla taslak denemesi yapıldı. ${limit.retry_after_seconds} sn sonra tekrar dene.`,
          },
          { status: 429 },
        );
      }
    }

    // 5. Yayınlanmamış taslak vitrin oluştur (is_published = false).
    const slug = generateDraftSlug();
    const editToken = generateEditToken();

    const { error: olusturmaHatasi } = await rpcClient.rpc(
      "create_store_with_token",
      {
        p_slug: slug,
        p_edit_token: editToken,
        p_store: {
          show_directions_link: true,
        },
      },
    );
    if (olusturmaHatasi) {
      console.error("[create-draft-store] create_store_with_token hata:", olusturmaHatasi.message);
      return NextResponse.json(
        { hata: "Taslak vitrin hazırlanamadı. Lütfen tekrar dene." },
        { status: 500 },
      );
    }

    // Kalıcı kullanıcıysa hesaba bağla.
    if (kaliciKullaniciId) {
      await rpcClient.rpc("claim_store_for_user", { p_edit_token: editToken });
    }

    // Çalışma taslağını başlat (VitrinimEditor ve owner-publish bunu bekler).
    await rpcClient.rpc("get_or_create_working_draft", {
      p_slug: slug,
      p_edit_token: editToken,
    });

    const oturum = await acikOturumOlustur(rpcClient, slug, editToken);
    if (!oturum) {
      return NextResponse.json(
        { hata: "Taslak vitrin oturumu açılamadı. Lütfen tekrar dene." },
        { status: 500 },
      );
    }

    const response = NextResponse.json(
      {
        tamam: true,
        slug,
        storeId: oturum.storeId,
        is_published: false,
        mevcut: false,
      },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );

    setOwnerSessionCookie(response, oturum.cerez);
    if (!kaliciKullaniciId) {
      try {
        setGuestDeviceCookie(response, signGuestDeviceBinding(slug, editToken));
      } catch {
        // İmza anahtarı yoksa kısa süreli oturumla devam.
      }
    }

    return response;
  } catch (err) {
    console.error("[create-draft-store] beklenmeyen hata:", err);
    return NextResponse.json(
      { hata: "Taslak vitrin başlatılırken bir sorun oluştu. Lütfen tekrar dene." },
      { status: 500 },
    );
  }
}

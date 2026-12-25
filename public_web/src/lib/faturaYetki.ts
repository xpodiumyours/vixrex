import { cookies, headers } from "next/headers";
import type { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import {
  renewOwnerSessionFromBearer,
  renewOwnerSessionFromGuestDevice,
  setOwnerSessionCookie,
} from "@/lib/guestDeviceSession";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { verifyStoreEditToken } from "@/lib/instagramServer";
import { misafirYapayZekaAktifMi } from "@/lib/faturaPrizAyarlari";

export type YetkiSonucu =
  | { tamam: true; storeId: string; slug: string; yeniOturumCerez?: string }
  | { tamam: false; durum: 401 | 404; hata: string; kod?: string };

export interface SahipYetkisiSecenekleri {
  kaliciHesapZorunlu?: boolean;
}

const KALICI_HESAP_KODU = "KALICI_HESAP_GEREKLI";
const VARSAYILAN_KALICI_HESAP_HATASI = "Fatura okuma için Google hesabınla giriş yapmalısın.";

export function oturumCereziniEkle(
  response: NextResponse,
  yeniOturumCerez?: string,
): NextResponse {
  if (yeniOturumCerez) {
    setOwnerSessionCookie(response, yeniOturumCerez);
  }
  return response;
}

async function istekAuthorizationBasligi(acikBaslik?: string | null): Promise<string | null> {
  if (typeof acikBaslik === "string" && acikBaslik.trim()) {
    return acikBaslik.trim();
  }
  try {
    const headerStore = await headers();
    const deger = headerStore?.get?.("authorization");
    return typeof deger === "string" && deger.trim() ? deger.trim() : null;
  } catch (hata) {
    console.error("[faturaYetki] istek basliklari okunamadi:", hata instanceof Error ? hata.message : String(hata));
    return null;
  }
}

async function erisimJetonundanKullaniciIdAl(
  admin: SupabaseClient,
  token: string,
): Promise<string | null> {
  if (!token) return null;
  try {
    const authApi = (admin as unknown as {
      auth?: {
        getUser?: (jwt: string) => Promise<{
          data?: { user?: { id?: string; is_anonymous?: boolean } | null };
          error?: unknown;
        }>;
      };
    }).auth;
    if (authApi && typeof authApi.getUser === "function") {
      const { data, error } = await authApi.getUser(token);
      if (error || !data?.user?.id || data.user.is_anonymous === true) return null;
      return data.user.id;
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "";
    if (!supabaseUrl || !supabaseAnonKey) return null;
    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data, error } = await supabaseUser.auth.getUser(token);
    if (error || !data?.user?.id || data.user.is_anonymous === true) return null;
    return data.user.id;
  } catch (hata) {
    console.error("[faturaYetki] kullanici jetonu dogrulanamadi:", hata instanceof Error ? hata.message : String(hata));
    return null;
  }
}

export async function kaliciHesapYetkisiDogrula(secenekler: {
  admin: SupabaseClient;
  slug: string;
  editToken?: string;
  authHeader?: string | null;
  hataMesaji?: string;
  bulunamazsaDurum?: 401 | 404;
}): Promise<YetkiSonucu> {
  const {
    admin,
    slug,
    editToken = "",
    authHeader,
    hataMesaji = VARSAYILAN_KALICI_HESAP_HATASI,
  } = secenekler;

  let dogrulananUserId: string | null = null;
  let editStoreId = "";
  const bearerHeader = await istekAuthorizationBasligi(authHeader);

  if (bearerHeader) {
    const bearerToken = bearerHeader.replace(/^Bearer\s+/i, "").trim();
    dogrulananUserId = await erisimJetonundanKullaniciIdAl(admin, bearerToken);
    if (!dogrulananUserId) {
      return { tamam: false, durum: 401, kod: KALICI_HESAP_KODU, hata: hataMesaji };
    }
  } else {
    const cookieStore = await cookies();
    const cerezliOturum = verifyOwnerSession(cookieStore.get(OWNER_SESSION_COOKIE)?.value, slug);
    const cerezGecerli = Boolean(
      cerezliOturum && (await ownerSessionStillActive(admin, cerezliOturum)),
    );
    if (!cerezGecerli) {
      const temizEditToken = editToken.trim();
      if (!temizEditToken) {
        return {
          tamam: false,
          durum: 401,
          kod: KALICI_HESAP_KODU,
          hata: cerezliOturum ? "Oturumun geçersiz veya süresi dolmuş." : hataMesaji,
        };
      }
      try {
        const store = await verifyStoreEditToken(slug, temizEditToken);
        if (!store || (!store.id && !store.slug)) {
          return { tamam: false, durum: 401, kod: KALICI_HESAP_KODU, hata: hataMesaji };
        }
        editStoreId = store.id ?? "";
      } catch (hata) {
        console.error("[faturaYetki] editToken dogrulanamadi:", hata instanceof Error ? hata.message : String(hata));
        return { tamam: false, durum: 401, kod: KALICI_HESAP_KODU, hata: hataMesaji };
      }
    }
  }

  if (typeof (admin as { from?: unknown }).from !== "function") {
    return { tamam: false, durum: 401, kod: KALICI_HESAP_KODU, hata: hataMesaji };
  }

  const { data: magaza, error: magazaHatasi } = await admin
    .from("stores")
    .select("id, user_id")
    .eq("slug", slug)
    .maybeSingle<{ id?: string | null; user_id?: string | null }>();

  if (magazaHatasi || !magaza || !magaza.user_id) {
    return { tamam: false, durum: 401, kod: KALICI_HESAP_KODU, hata: hataMesaji };
  }
  if (dogrulananUserId && magaza.user_id !== dogrulananUserId) {
    return { tamam: false, durum: 401, kod: KALICI_HESAP_KODU, hata: hataMesaji };
  }
  if (editStoreId && magaza.id && editStoreId !== magaza.id) {
    return { tamam: false, durum: 401, kod: KALICI_HESAP_KODU, hata: hataMesaji };
  }

  return {
    tamam: true,
    storeId: magaza.id ?? "",
    slug,
  };
}

export async function sahipYetkisi(
  slug: string,
  editToken: string,
  authHeader?: string | null,
  secenekler?: SahipYetkisiSecenekleri,
): Promise<YetkiSonucu> {
  if (!slug) return { tamam: false, durum: 404, hata: "Vitrin belirtilmedi." };

  if (secenekler?.kaliciHesapZorunlu === true && !misafirYapayZekaAktifMi()) {
    return kaliciHesapYetkisiDogrula({
      admin: getSupabaseAdmin(),
      slug,
      editToken,
      authHeader,
      hataMesaji: VARSAYILAN_KALICI_HESAP_HATASI,
      bulunamazsaDurum: 404,
    });
  }

  const cookieStore = await cookies();
  const cerezliOturum = verifyOwnerSession(cookieStore.get(OWNER_SESSION_COOKIE)?.value, slug);
  if (cerezliOturum && (await ownerSessionStillActive(getSupabaseAdmin(), cerezliOturum))) {
    return { tamam: true, storeId: cerezliOturum.storeId, slug: cerezliOturum.slug ?? slug };
  }

  if (!editToken) {
    const yenilenen = await renewOwnerSessionFromGuestDevice(cookieStore, slug);
    if (yenilenen) {
      return {
        tamam: true,
        storeId: yenilenen.session.storeId,
        slug: yenilenen.session.slug ?? slug,
        yeniOturumCerez: yenilenen.yeniCerez,
      };
    }

    const bearer = await istekAuthorizationBasligi(authHeader);
    if (bearer) {
      const hesaptanYenilenen = await renewOwnerSessionFromBearer(bearer, slug);
      if (hesaptanYenilenen) {
        return {
          tamam: true,
          storeId: hesaptanYenilenen.session.storeId,
          slug: hesaptanYenilenen.session.slug ?? slug,
          yeniOturumCerez: hesaptanYenilenen.yeniCerez,
        };
      }
    }

    return { tamam: false, durum: 401, hata: "Oturumun geçersiz veya süresi dolmuş." };
  }
  try {
    const store = await verifyStoreEditToken(slug, editToken);
    if (!store.id && !store.slug) return { tamam: false, durum: 404, hata: "Vitrin bulunamadı." };
    return { tamam: true, storeId: store.id ?? "", slug: store.slug ?? slug };
  } catch (hata) {
    console.error("[faturaYetki] sahipYetkisi editToken hatasi:", hata instanceof Error ? hata.message : String(hata));
    return { tamam: false, durum: 401, hata: "Oturumun geçersiz veya süresi dolmuş." };
  }
}

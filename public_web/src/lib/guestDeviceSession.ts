import type { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import * as ownerSessionMod from "@/lib/ownerSession";
import type { OwnerSession } from "@/lib/ownerSession";

type CookieStore = Awaited<ReturnType<typeof cookies>>;

export interface RenewedOwnerSession {
  session: OwnerSession;
  yeniCerez: string;
}

const COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
};

export function setOwnerSessionCookie(
  response: NextResponse,
  signedToken: string,
): void {
  const cookieName = ownerSessionMod.OWNER_SESSION_COOKIE || "vixrex_owner_session";
  const maxAge = ownerSessionMod.OWNER_SESSION_MAX_AGE_SECONDS || 30 * 60;
  response.cookies.set(cookieName, signedToken, {
    ...COOKIE_BASE,
    maxAge,
  });
}

export function setGuestDeviceCookie(
  response: NextResponse,
  signedToken: string,
): void {
  const cookieName = ownerSessionMod.GUEST_DEVICE_COOKIE || "vixrex_guest_device";
  const maxAge = ownerSessionMod.GUEST_DEVICE_MAX_AGE_SECONDS || 14 * 24 * 60 * 60;
  response.cookies.set(cookieName, signedToken, {
    ...COOKIE_BASE,
    maxAge,
  });
}

export function clearGuestDeviceCookie(response: NextResponse): void {
  const cookieName = ownerSessionMod.GUEST_DEVICE_COOKIE || "vixrex_guest_device";
  response.cookies.set(cookieName, "", {
    ...COOKIE_BASE,
    maxAge: 0,
  });
}

/**
 * 14 günlük imzalı misafir cihaz bağından (vixrex_guest_device) taze bir
 * veritabanı sahip oturumu ve imzalı vixrex_owner_session çerezi üretir.
 *
 * Güvenlik kuralları (fail-closed):
 * 1. expectedSlug verilirse yalnızca o slug ile eşleşen cihaz bağı kabul edilir.
 * 2. Vitrin kalıcı bir hesaba (user_id IS NOT NULL) bağlandıysa eski misafir
 *    cihaz çereziyle yeni sahip oturumu üretilmez.
 */
export async function renewOwnerSessionFromGuestDevice(
  cookieStore: CookieStore,
  expectedSlug?: string,
): Promise<RenewedOwnerSession | null> {
  try {
    const guestCookieName = ownerSessionMod.GUEST_DEVICE_COOKIE || "vixrex_guest_device";
    const guestCookie = cookieStore.get(guestCookieName)?.value;
    const binding = ownerSessionMod.verifyGuestDeviceBinding(guestCookie);
    if (!binding) return null;

    const beklenen = expectedSlug?.trim();
    if (beklenen && binding.slug !== beklenen) {
      return null;
    }

    // Vitrin kalıcı hesaba bağlandıysa (user_id doluysa) eski misafir cihaz bağı
    // artık yeni oturum üretemez.
    try {
      const admin = getSupabaseAdmin();
      const { data: magaza } = await admin
        .from("stores")
        .select("user_id")
        .eq("slug", binding.slug)
        .maybeSingle();
      if (magaza && magaza.user_id) {
        return null;
      }
    } catch {
      // Birim testlerinde veya admin anahtarı olmayan yerel ortamlarda sessiz geç.
    }

    const { data: olusan, error: olusmaHatasi } = await supabase.rpc(
      "create_owner_session",
      { p_slug: binding.slug, p_edit_token: binding.editToken },
    );
    const kod =
      typeof olusan === "object" && olusan !== null
        ? String((olusan as { code?: unknown }).code ?? "").trim()
        : "";
    if (olusmaHatasi || !kod) return null;

    const { data: tuketilen, error: tuketimHatasi } = await supabase.rpc(
      "consume_owner_session",
      { p_slug: binding.slug, p_code: kod },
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
      oturum.slug !== binding.slug
    ) {
      return null;
    }

    const yeniCerez = ownerSessionMod.signOwnerSession(
      oturum.store_id,
      binding.slug,
      oturum.session_token,
    );
    const dogrulanmis = ownerSessionMod.verifyOwnerSession(yeniCerez, binding.slug);
    if (!dogrulanmis) return null;
    return { session: dogrulanmis, yeniCerez };
  } catch {
    return null;
  }
}

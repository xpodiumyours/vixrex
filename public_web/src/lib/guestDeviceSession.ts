import { createClient } from "@supabase/supabase-js";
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
 * Google / Supabase Auth ile giriş yapmış kalıcı hesap sahibinin Bearer jetonundan
 * taze bir veritabanı sahip oturumu ve imzalı vixrex_owner_session çerezi üretir.
 */
export async function renewOwnerSessionFromBearer(
  authHeaderOrToken: string | null | undefined,
  expectedSlug?: string,
): Promise<RenewedOwnerSession | null> {
  try {
    const raw = typeof authHeaderOrToken === "string" ? authHeaderOrToken.trim() : "";
    if (!raw) return null;
    const bearerToken = raw.replace(/^Bearer\s+/i, "").trim();
    if (!bearerToken) return null;

    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      "";
    if (!supabaseUrl || !supabaseAnonKey) return null;

    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${bearerToken}` } },
    });

    const {
      data: { user },
      error: authError,
    } = await supabaseUser.auth.getUser(bearerToken);
    if (authError || !user?.id || user.is_anonymous === true) {
      return null;
    }

    const admin = getSupabaseAdmin();
    const beklenen = expectedSlug?.trim();
    const sorgu = admin
      .from("stores")
      .select("id, slug, user_id, edit_token")
      .eq("user_id", user.id);
    const { data: magaza } = beklenen
      ? await sorgu.eq("slug", beklenen).maybeSingle()
      : await sorgu.limit(1).maybeSingle();

    const storeSlug = typeof magaza?.slug === "string" ? magaza.slug.trim() : "";
    const editToken = typeof magaza?.edit_token === "string" ? magaza.edit_token.trim() : "";
    if (!magaza?.id || !storeSlug || !editToken || magaza.user_id !== user.id) {
      return null;
    }
    if (beklenen && storeSlug !== beklenen) {
      return null;
    }

    const { data: olusan, error: olusmaHatasi } = await supabaseUser.rpc(
      "create_owner_session",
      { p_slug: storeSlug, p_edit_token: editToken },
    );
    const kod =
      typeof olusan === "object" && olusan !== null
        ? String((olusan as { code?: unknown }).code ?? "").trim()
        : "";
    if (olusmaHatasi || !kod) return null;

    const { data: tuketilen, error: tuketimHatasi } = await supabase.rpc(
      "consume_owner_session",
      { p_slug: storeSlug, p_code: kod },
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
      oturum.slug !== storeSlug
    ) {
      return null;
    }

    const yeniCerez = ownerSessionMod.signOwnerSession(
      oturum.store_id,
      storeSlug,
      oturum.session_token,
    );
    const dogrulanmis = ownerSessionMod.verifyOwnerSession(yeniCerez, storeSlug);
    if (!dogrulanmis) return null;
    return { session: dogrulanmis, yeniCerez };
  } catch {
    return null;
  }
}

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

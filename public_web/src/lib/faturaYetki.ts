import { cookies, headers } from "next/headers";
import type { NextResponse } from "next/server";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import {
  renewOwnerSessionFromBearer,
  renewOwnerSessionFromGuestDevice,
  setOwnerSessionCookie,
} from "@/lib/guestDeviceSession";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { verifyStoreEditToken } from "@/lib/instagramServer";

export type YetkiSonucu =
  | { tamam: true; storeId: string; slug: string; yeniOturumCerez?: string }
  | { tamam: false; durum: 401 | 404; hata: string };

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
  } catch {
    return null;
  }
}

export async function sahipYetkisi(
  slug: string,
  editToken: string,
  authHeader?: string | null,
): Promise<YetkiSonucu> {
  if (!slug) return { tamam: false, durum: 404, hata: "Vitrin belirtilmedi." };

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
  } catch {
    return { tamam: false, durum: 401, hata: "Oturumun geçersiz veya süresi dolmuş." };
  }
}

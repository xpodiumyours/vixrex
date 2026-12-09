import { sahipOturumuAc } from "./ownerCookie";
import { supabase } from "./supabase";

/**
 * Önce doğrudan tarayıcı çereziyle isteği gönderir (sıfır ek gecikme).
 * Google ile bağlanmış dükkânlarda sahip çerezi eksik veya 30 dk sonra düşmüşse (HTTP 401),
 * Supabase oturumundan sahip çerezini tazeler, Bearer jetonunu ekleyip bir kez yeniden dener;
 * sunucu da yenilenen vixrex_owner_session çerezini yanıtta tarayıcıya geri yazar.
 */
export async function sahipFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const first = await fetch(input, init);
  if (first.status !== 401) return first;

  let accessToken = "";
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token && session.user?.is_anonymous !== true) {
      accessToken = session.access_token;
    }
  } catch {
    return first;
  }

  if (!accessToken) return first;

  await sahipOturumuAc();

  const headers = new Headers(init?.headers ?? undefined);
  if (!headers.has("authorization")) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  return fetch(input, { ...init, headers });
}

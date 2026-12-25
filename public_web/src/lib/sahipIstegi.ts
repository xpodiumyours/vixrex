import { sahipOturumuAc } from "./ownerCookie";
import { supabase } from "./supabase";

/**
 * Önce doğrudan tarayıcı çereziyle isteği gönderir (sıfır ek gecikme).
 * Google ile bağlanmış dükkânlarda sahip çerezi eksik veya 30 dk sonra düşmüşse (HTTP 401),
 * Supabase oturumundan sahip çerezini tazeler, Bearer jetonunu ekleyip bir kez yeniden dener;
 * sunucu da yenilenen vixrex_owner_session çerezini yanıtta tarayıcıya geri yazar.
 */
async function kaliciErisimJetonuAl(): Promise<string> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token && session.user?.is_anonymous !== true) {
      return session.access_token;
    }
  } catch (hata) {
    console.error("[sahipIstegi] kalici erisim jetonu okunamadi:", hata instanceof Error ? hata.message : String(hata));
  }
  return "";
}

export async function sahipFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const initialToken = await kaliciErisimJetonuAl();
  const initialHeaders = new Headers(init?.headers ?? undefined);
  if (initialToken && !initialHeaders.has("authorization")) {
    initialHeaders.set("Authorization", `Bearer ${initialToken}`);
  }

  const first = await fetch(input, { ...init, headers: initialHeaders });
  if (first.status !== 401) return first;

  try {
    const govde = (await first.clone().json()) as { kod?: unknown } | null;
    if (govde?.kod === "KALICI_HESAP_GEREKLI") {
      return first;
    }
  } catch (hata) {
    console.error("[sahipIstegi] 401 yaniti cozumlenemedi:", hata instanceof Error ? hata.message : String(hata));
  }

  const accessToken = initialToken || (await kaliciErisimJetonuAl());
  if (!accessToken) return first;

  await sahipOturumuAc();

  const headers = new Headers(init?.headers ?? undefined);
  if (!headers.has("authorization")) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  return fetch(input, { ...init, headers });
}

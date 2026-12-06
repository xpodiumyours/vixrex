"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  parseConsentSnapshot,
  readConsentSnapshot,
  subscribeToConsent,
  type CookieConsent,
} from "@/lib/cookieConsent";

interface OneSignalInstance {
  init: (options: { appId: string }) => Promise<void>;
  login: (externalId: string) => Promise<void>;
  logout: () => Promise<void>;
}

declare global {
  interface Window {
    OneSignalDeferred?: Array<(OneSignal: OneSignalInstance) => void | Promise<void>>;
  }
}

export const ONESIGNAL_SDK_URL =
  "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";

export function oneSignalBaslatilabilirMi(
  appId: string | undefined,
  consent: CookieConsent | null,
): boolean {
  return Boolean(appId?.trim()) && consent !== null && (consent.marketing === true || consent.analytics === true);
}

export type OneSignalKimlikKarari =
  | { eylem: "login"; userId: string }
  | { eylem: "logout" }
  | { eylem: "yok" };

export function oneSignalKimlikKarari(
  user: { id: string; is_anonymous?: boolean } | null | undefined,
  oncekiUserId: string | null,
): OneSignalKimlikKarari {
  if (user && !user.is_anonymous && user.id) {
    if (oncekiUserId === user.id) return { eylem: "yok" };
    return { eylem: "login", userId: user.id };
  }
  if (oncekiUserId !== null) {
    return { eylem: "logout" };
  }
  return { eylem: "yok" };
}

export function OneSignalWebInit() {
  const consentSnapshot = useSyncExternalStore(
    subscribeToConsent,
    readConsentSnapshot,
    () => null,
  );
  const consent = parseConsentSnapshot(consentSnapshot);
  const appId = process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID;
  const baslatilabilir = oneSignalBaslatilabilirMi(appId, consent);

  const initializedRef = useRef(false);
  const lastUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!baslatilabilir || !appId) return;

    let unmounted = false;
    window.OneSignalDeferred = window.OneSignalDeferred || [];

    if (!initializedRef.current) {
      initializedRef.current = true;
      window.OneSignalDeferred.push(async (OneSignal) => {
        await OneSignal.init({ appId });
      });
    }

    if (!document.querySelector(`script[src="${ONESIGNAL_SDK_URL}"]`)) {
      const script = document.createElement("script");
      script.src = ONESIGNAL_SDK_URL;
      script.defer = true;
      document.head.appendChild(script);
    }

    if (!isSupabaseConfigured()) return;

    const syncUser = (user: { id: string; is_anonymous?: boolean } | null | undefined) => {
      if (unmounted) return;
      const karar = oneSignalKimlikKarari(user, lastUserIdRef.current);
      if (karar.eylem === "login") {
        lastUserIdRef.current = karar.userId;
        window.OneSignalDeferred = window.OneSignalDeferred || [];
        window.OneSignalDeferred.push(async (OneSignal) => {
          await OneSignal.login(karar.userId);
        });
      } else if (karar.eylem === "logout") {
        lastUserIdRef.current = null;
        window.OneSignalDeferred = window.OneSignalDeferred || [];
        window.OneSignalDeferred.push(async (OneSignal) => {
          await OneSignal.logout();
        });
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      syncUser(data.session?.user);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncUser(session?.user);
    });

    return () => {
      unmounted = true;
      subscription.unsubscribe();
    };
  }, [appId, baslatilabilir]);

  return null;
}

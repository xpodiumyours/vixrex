"use client";

import { useEffect } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";

interface OneSignalInstance {
  init: (options: { appId: string }) => Promise<void>;
  login: (externalId: string) => Promise<void>;
}

declare global {
  interface Window {
    OneSignalDeferred?: Array<(OneSignal: OneSignalInstance) => void | Promise<void>>;
  }
}

const ONESIGNAL_SDK_URL =
  "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";

export function OneSignalWebInit() {
  useEffect(() => {
    const appId = process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID;
    if (!appId) return;

    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async (OneSignal) => {
      await OneSignal.init({ appId });
    });

    if (!document.querySelector(`script[src="${ONESIGNAL_SDK_URL}"]`)) {
      const script = document.createElement("script");
      script.src = ONESIGNAL_SDK_URL;
      script.defer = true;
      document.head.appendChild(script);
    }

    if (!isSupabaseConfigured()) return;

    const syncUser = (user: { id: string; is_anonymous?: boolean } | null | undefined) => {
      if (user && !user.is_anonymous) {
        window.OneSignalDeferred = window.OneSignalDeferred || [];
        window.OneSignalDeferred.push(async (OneSignal) => {
          await OneSignal.login(user.id);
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
      subscription.unsubscribe();
    };
  }, []);

  return null;
}

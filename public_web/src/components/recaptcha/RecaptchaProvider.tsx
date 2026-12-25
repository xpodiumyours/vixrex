"use client";

import {
  createContext,
  useContext,
  useCallback,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import Script from "next/script";

const GERCEK_EYLEMLER = new Set(["rent_demo", "booking_create"]);

function botIstemciAyarlariniOku() {
  const turnstileSiteKey = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "").trim();
  const recaptchaSiteKey = (process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || "").trim();
  return {
    turnstileSiteKey,
    recaptchaSiteKey,
    mode: turnstileSiteKey ? ("turnstile" as const) : recaptchaSiteKey ? ("recaptcha" as const) : null,
  };
}

interface RecaptchaContextValue {
  executeRecaptcha: (action?: string) => Promise<string | null>;
  isReady: boolean;
  /** Google betiğini önden başlatır (yalnız onu gerçekten kullanan sayfalar çağırır). */
  hazirla: () => void;
}

const RecaptchaContext = createContext<RecaptchaContextValue>({
  executeRecaptcha: async () => null,
  isReady: false,
  hazirla: () => {},
});

export function useRecaptcha() {
  return useContext(RecaptchaContext);
}

interface TurnstileRenderOptions {
  sitekey: string;
  action?: string;
  execution?: "render" | "execute";
  appearance?: "always" | "execute" | "interaction-only";
  callback?: (token: string) => void;
  "error-callback"?: () => void;
  "expired-callback"?: () => void;
  "timeout-callback"?: () => void;
}

declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      execute: (siteKey: string, options: { action: string }) => Promise<string>;
    };
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileRenderOptions) => string | undefined;
      remove: (widgetId: string) => void;
      reset: (widgetId?: string) => void;
    };
  }
}

export function RecaptchaProvider({ children }: { children: ReactNode }) {
  const { recaptchaSiteKey, mode } = botIstemciAyarlariniOku();
  const [isReady, setIsReady] = useState(false);
  const [scriptEklendi, setScriptEklendi] = useState(false);
  const turnstileContainerRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  // Betiği talep üzerine yükler. executeRecaptcha çağrıldığında tetiklenir;
  // rent-demo ayrıca mount'ta hazırlığı başlatmak için hazirla()'yı çağırır.
  const hazirla = useCallback(() => {
    setScriptEklendi(true);
  }, []);

  useEffect(() => {
    if (!mode || !scriptEklendi) return;

    const hazirMiKontrol = () =>
      mode === "turnstile"
        ? Boolean(window.turnstile && typeof window.turnstile.render === "function")
        : Boolean(window.grecaptcha && typeof window.grecaptcha.execute === "function");

    if (hazirMiKontrol()) {
      const immediateTimer = setTimeout(() => setIsReady(true), 0);
      return () => clearTimeout(immediateTimer);
    }

    const checkReady = setInterval(() => {
      if (hazirMiKontrol()) {
        setIsReady(true);
        clearInterval(checkReady);
      }
    }, 200);

    return () => clearInterval(checkReady);
  }, [mode, scriptEklendi]);

  const executeRecaptcha = useCallback(
    async (action: string = "submit"): Promise<string | null> => {
      const guncel = botIstemciAyarlariniOku();
      if (!guncel.mode) return null;
      if (guncel.mode === "turnstile" || GERCEK_EYLEMLER.has(action)) {
        setScriptEklendi(true);
      }

      if (guncel.mode === "turnstile") {
        if (!window.turnstile || typeof window.turnstile.render !== "function") {
          const hazirMi = await new Promise<boolean>((resolve) => {
            let deneme = 0;
            const kontrol = setInterval(() => {
              deneme += 1;
              if (window.turnstile && typeof window.turnstile.render === "function") {
                clearInterval(kontrol);
                resolve(true);
              } else if (deneme > 150) {
                clearInterval(kontrol);
                resolve(false);
              }
            }, 200);
          });
          if (!hazirMi) return null;
        }

        const container = turnstileContainerRef.current;
        if (!container || !window.turnstile) return null;

        if (turnstileWidgetIdRef.current) {
          try {
            window.turnstile.remove(turnstileWidgetIdRef.current);
          } catch {
          }
          turnstileWidgetIdRef.current = null;
        }

        try {
          return await new Promise<string | null>((resolve) => {
            let settled = false;
            const finish = (value: string | null) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              resolve(value);
            };
            const timer = setTimeout(() => finish(null), 15_000);
            const widgetId = window.turnstile!.render(container, {
              sitekey: guncel.turnstileSiteKey,
              action,
              execution: "render",
              appearance: "interaction-only",
              callback: (token) => finish(token.trim() || null),
              "error-callback": () => finish(null),
              "expired-callback": () => finish(null),
              "timeout-callback": () => finish(null),
            });
            turnstileWidgetIdRef.current = widgetId ?? null;
          });
        } catch (err) {
          console.error("[Turnstile] Execute error:", err);
          return null;
        }
      }

      if (!window.grecaptcha) {
        const hazirMi = await new Promise<boolean>((resolve) => {
          let deneme = 0;
          const kontrol = setInterval(() => {
            deneme += 1;
            if (window.grecaptcha && typeof window.grecaptcha.execute === "function") {
              clearInterval(kontrol);
              resolve(true);
            } else if (deneme > 150) {
              clearInterval(kontrol);
              resolve(false);
            }
          }, 200);
        });
        if (!hazirMi) return null;
      }

      try {
        return await new Promise<string>((resolve, reject) => {
          window.grecaptcha!.ready(() => {
            window
              .grecaptcha!.execute(guncel.recaptchaSiteKey, { action })
              .then(resolve)
              .catch(reject);
          });
        });
      } catch (err) {
        console.error("[reCAPTCHA] Execute error:", err);
        return null;
      }
    },
    [],
  );

  if (!mode) {
    return <>{children}</>;
  }

  const scriptSrc =
    mode === "turnstile"
      ? "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      : `https://www.google.com/recaptcha/api.js?render=${recaptchaSiteKey}`;

  return (
    <RecaptchaContext.Provider value={{ executeRecaptcha, isReady, hazirla }}>
      {scriptEklendi ? <Script src={scriptSrc} strategy="afterInteractive" /> : null}
      {mode === "turnstile" ? (
        <div
          ref={turnstileContainerRef}
          className="fixed bottom-4 right-4 z-50"
          style={{ pointerEvents: "auto" }}
        />
      ) : null}
      {children}
    </RecaptchaContext.Provider>
  );
}

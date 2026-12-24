"use client";

import { useCallback } from "react";
import { useReportWebVitals } from "next/web-vitals";
import { readConsent } from "@/lib/cookieConsent";
import { bicimlendirWebVitalGtagOlayi } from "@/lib/sxoPerformansButcesi";

type WebVitalsCallback = Parameters<typeof useReportWebVitals>[0];

export function WebVitalsReporter() {
  const raporla = useCallback<WebVitalsCallback>((metrik) => {
    if (typeof window === "undefined" || typeof window.gtag !== "function") return;
    if (readConsent()?.analytics !== true) return;
    const olay = bicimlendirWebVitalGtagOlayi(metrik, window.location.href);
    if (!olay) return;
    window.gtag("event", olay.olayAdi, olay.parametreler);
  }, []);

  useReportWebVitals(raporla);
  return null;
}

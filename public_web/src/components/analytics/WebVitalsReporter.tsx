"use client";

import { useReportWebVitals } from "next/web-vitals";

const TRACKED_METRICS = new Set(["LCP", "INP", "CLS", "FCP", "TTFB"]);

export interface WebVitalMetricInput {
  id: string;
  name: string;
  value: number;
  rating?: string;
}

type GtagFn = (
  command: "event",
  eventName: string,
  params: Record<string, unknown>,
) => void;

export function sendWebVitalToGtag(metric: WebVitalMetricInput): boolean {
  if (!TRACKED_METRICS.has(metric.name)) return false;
  if (!Number.isFinite(metric.value)) return false;
  if (typeof window === "undefined") return false;

  const gaId = process.env.NEXT_PUBLIC_GA_ID ?? "";
  const win = window as unknown as Record<string, unknown> & { gtag?: GtagFn };
  if (gaId && win[`ga-disable-${gaId}`] === true) {
    return false;
  }

  const gtag = win.gtag;
  if (typeof gtag !== "function") return false;

  const value =
    metric.name === "CLS"
      ? Math.round(metric.value * 1000)
      : Math.round(metric.value);

  gtag("event", metric.name, {
    value,
    metric_id: metric.id,
    metric_value: metric.value,
    metric_rating: metric.rating,
    non_interaction: true,
  });

  return true;
}

export function WebVitalsReporter() {
  useReportWebVitals((metric) => {
    sendWebVitalToGtag(metric);
  });

  return null;
}

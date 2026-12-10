"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useResmiGorselZemini } from "@/lib/useResmiGorselZemini";

const RETRY_GECIKMELERI_MS = [600, 1500] as const;

export function yenidenDenemeGorselUrl(src: string, deneme: number): string {
  if (deneme <= 0) return src;
  try {
    const url = new URL(src);
    url.searchParams.set("_r", String(deneme));
    return url.toString();
  } catch {
    const ayirac = src.includes("?") ? "&" : "?";
    return `${src}${ayirac}_r=${deneme}`;
  }
}

export function FaturaKartGorseli({
  src,
  alt,
  surfaceColor,
}: {
  src: string;
  alt: string;
  surfaceColor?: string | null;
}) {
  const [oncekiSrc, setOncekiSrc] = useState(src);
  const [deneme, setDeneme] = useState(0);
  const [tur, setTur] = useState(0);
  const [bekleyenDeneme, setBekleyenDeneme] = useState<number | null>(null);
  const [basarisiz, setBasarisiz] = useState(false);

  if (src !== oncekiSrc) {
    setOncekiSrc(src);
    setDeneme(0);
    setTur(0);
    setBekleyenDeneme(null);
    setBasarisiz(false);
  }

  useEffect(() => {
    if (bekleyenDeneme === null) return;
    const gecikme = RETRY_GECIKMELERI_MS[bekleyenDeneme - 1] ?? 1500;
    const zamanlayici = window.setTimeout(() => {
      setDeneme(bekleyenDeneme);
      setBekleyenDeneme(null);
    }, gecikme);
    return () => window.clearTimeout(zamanlayici);
  }, [bekleyenDeneme]);

  const { zeminRengi, onGorselYuklendi } = useResmiGorselZemini({
    src,
    kayitliZeminRengi: surfaceColor,
    faturaUrunuMu: true,
    devreDisi: basarisiz,
  });

  if (basarisiz) {
    return (
      <div className="fatura-kart-gorselsiz w-full h-full flex flex-col items-center justify-center gap-2 px-3 text-center text-xs text-[var(--owner-muted)] bg-[var(--owner-bg-soft)]">
        <span>Görsel yüklenemedi</span>
        <button
          type="button"
          onClick={() => {
            setBasarisiz(false);
            setBekleyenDeneme(null);
            setDeneme(0);
            setTur((onceki) => onceki + 1);
          }}
          className="rounded-lg border border-[var(--owner-border)] bg-[var(--owner-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--owner-text)] hover:border-[var(--owner-primary)] cursor-pointer"
        >
          Tekrar dene
        </button>
      </div>
    );
  }

  const sorguDeneme = tur > 0 ? tur * (RETRY_GECIKMELERI_MS.length + 1) + deneme : deneme;
  const aktifSrc = yenidenDenemeGorselUrl(src, sorguDeneme);

  return (
    <Image
      className="fatura-kart-gorsel w-full h-full object-contain"
      style={zeminRengi ? { backgroundColor: zeminRengi } : undefined}
      src={aktifSrc}
      alt={alt}
      fill
      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
      loading="lazy"
      unoptimized
      onLoad={(event) => {
        onGorselYuklendi(event.currentTarget);
      }}
      onError={() => {
        if (bekleyenDeneme !== null) return;
        if (deneme < RETRY_GECIKMELERI_MS.length) {
          setBekleyenDeneme(deneme + 1);
          return;
        }
        setBasarisiz(true);
      }}
    />
  );
}

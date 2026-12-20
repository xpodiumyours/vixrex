"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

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
  images,
  alt,
}: {
  src: string;
  images?: readonly string[];
  alt: string;
}) {
  const hamListe = (images && images.length > 0 ? images : [src])
    .map((u) => (typeof u === "string" ? u.trim() : ""))
    .filter(Boolean);
  const benzersiz = [...new Set(hamListe)].slice(0, 3);
  const liste = benzersiz.length > 0 ? benzersiz : [src];
  const listeAnahtari = liste.join("\n");

  const [oncekiUrl, setOncekiUrl] = useState(liste[0]);
  const [deneme, setDeneme] = useState(0);
  const [tur, setTur] = useState(0);
  const [bekleyenDeneme, setBekleyenDeneme] = useState<number | null>(null);
  const [basarisiz, setBasarisiz] = useState(false);
  const [aktifIndeks, setAktifIndeks] = useState(0);
  const [oncekiListeAnahtari, setOncekiListeAnahtari] = useState(listeAnahtari);

  let gecerliIndeks = aktifIndeks >= 0 && aktifIndeks < liste.length ? aktifIndeks : 0;
  if (listeAnahtari !== oncekiListeAnahtari) {
    setOncekiListeAnahtari(listeAnahtari);
    setAktifIndeks(0);
    gecerliIndeks = 0;
  }

  const mevcutUrl = liste[gecerliIndeks];
  if (mevcutUrl !== oncekiUrl) {
    setOncekiUrl(mevcutUrl);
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

  const gorselIcerik = basarisiz ? (
    <div className="fatura-kart-gorselsiz w-full h-full flex flex-col items-center justify-center gap-2 px-3 text-center text-xs text-[var(--owner-muted)] bg-[var(--owner-bg-soft)]">
      <span>Görsel yüklenemedi</span>
      <button
        type="button"
        onClick={(e) => {
          e?.stopPropagation?.();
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
  ) : (
    <Image
      className="fatura-kart-gorsel w-full h-full object-contain"
      src={yenidenDenemeGorselUrl(
        mevcutUrl,
        tur > 0 ? tur * (RETRY_GECIKMELERI_MS.length + 1) + deneme : deneme,
      )}
      alt={alt}
      width={640}
      height={640}
      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
      loading="lazy"
      unoptimized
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

  if (liste.length <= 1) {
    return gorselIcerik;
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      {gorselIcerik}
      <button
        type="button"
        onClick={(e) => {
          e?.stopPropagation?.();
          setAktifIndeks((onceki) => (onceki - 1 + liste.length) % liste.length);
        }}
        aria-label="Önceki fotoğraf"
        className="absolute left-2 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#091226]/80 text-sm font-bold text-white backdrop-blur transition hover:border-white/40 cursor-pointer"
      >
        ‹
      </button>
      <button
        type="button"
        onClick={(e) => {
          e?.stopPropagation?.();
          setAktifIndeks((onceki) => (onceki + 1) % liste.length);
        }}
        aria-label="Sonraki fotoğraf"
        className="absolute right-2 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#091226]/80 text-sm font-bold text-white backdrop-blur transition hover:border-white/40 cursor-pointer"
      >
        ›
      </button>
      <span className="pointer-events-none absolute bottom-2 right-3 z-10 rounded-full border border-white/15 bg-[#091226]/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">
        {gecerliIndeks + 1}/{liste.length}
      </span>
    </div>
  );
}

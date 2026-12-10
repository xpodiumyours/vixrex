"use client";

import { useState } from "react";
import {
  gecerliHexRenk,
  kosePiksellerindenZeminRengiCoz,
  mevcutUrunCorsFallbackZemini,
  type RgbaPiksel,
} from "@/lib/urunGorselZemini";

const zeminOnbellegi = new Map<string, string>();

function gorseldenKosePikselleriOku(img: HTMLImageElement): RgbaPiksel[] | null {
  if (typeof document === "undefined") return null;
  const dogalGenislik = img.naturalWidth || img.width;
  const dogalYukseklik = img.naturalHeight || img.height;
  if (!dogalGenislik || !dogalYukseklik) return null;

  const boy = 16;
  const canvas = document.createElement("canvas");
  canvas.width = boy;
  canvas.height = boy;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.clearRect(0, 0, boy, boy);
  ctx.drawImage(img, 0, 0, boy, boy);
  const veri = ctx.getImageData(0, 0, boy, boy).data;

  const pikseller: RgbaPiksel[] = [];
  const dilimler = [
    [0, 3, 0, 3],
    [boy - 3, boy, 0, 3],
    [0, 3, boy - 3, boy],
    [boy - 3, boy, boy - 3, boy],
  ] as const;

  for (const [x0, x1, y0, y1] of dilimler) {
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const i = (y * boy + x) * 4;
        pikseller.push([veri[i], veri[i + 1], veri[i + 2], veri[i + 3]]);
      }
    }
  }
  return pikseller;
}

export async function yukluGorselZemininiCoz(
  img: HTMLImageElement | null,
  secenekler: {
    src: string;
    faturaUrunuMu?: boolean;
    sayfaZeminRengi?: string | null;
  },
): Promise<string | null> {
  const temizSrc = secenekler.src.trim();
  if (!temizSrc) return null;

  const onbellekteki = zeminOnbellegi.get(temizSrc);
  if (onbellekteki) return onbellekteki;

  if (img) {
    try {
      const dogrudanPikseller = gorseldenKosePikselleriOku(img);
      if (dogrudanPikseller) {
        const cozum = kosePiksellerindenZeminRengiCoz(dogrudanPikseller, secenekler.sayfaZeminRengi);
        zeminOnbellegi.set(temizSrc, cozum.zeminRengi);
        return cozum.zeminRengi;
      }
    } catch {
      // Cross-origin görsel: görünür <img> etiketini bozmadan arka planda CORS yoklaması yapılır.
    }
  }

  if (typeof window !== "undefined" && typeof window.Image === "function") {
    const corsPikseller = await new Promise<RgbaPiksel[] | null>((resolve) => {
      const probe = new window.Image();
      let bitti = false;
      const bitir = (sonuc: RgbaPiksel[] | null) => {
        if (bitti) return;
        bitti = true;
        window.clearTimeout(zamanlayici);
        resolve(sonuc);
      };
      const zamanlayici = window.setTimeout(() => bitir(null), 2500);
      probe.crossOrigin = "anonymous";
      probe.onload = () => {
        try {
          bitir(gorseldenKosePikselleriOku(probe));
        } catch {
          bitir(null);
        }
      };
      probe.onerror = () => bitir(null);
      probe.src = temizSrc;
    });

    if (corsPikseller) {
      const cozum = kosePiksellerindenZeminRengiCoz(corsPikseller, secenekler.sayfaZeminRengi);
      zeminOnbellegi.set(temizSrc, cozum.zeminRengi);
      return cozum.zeminRengi;
    }
  }

  const yedek = mevcutUrunCorsFallbackZemini(secenekler);
  if (yedek) {
    zeminOnbellegi.set(temizSrc, yedek);
  }
  return yedek;
}

export function useResmiGorselZemini(args: {
  src: string | null | undefined;
  kayitliZeminRengi?: string | null;
  faturaUrunuMu?: boolean;
  devreDisi?: boolean;
}): {
  zeminRengi: string | null;
  onGorselYuklendi: (img: HTMLImageElement | null) => void;
} {
  const temizSrc = typeof args.src === "string" ? args.src.trim() : "";
  const kayitli = gecerliHexRenk(args.kayitliZeminRengi);
  const [cozulenHarita, setCozulenHarita] = useState<Record<string, string>>({});

  const onGorselYuklendi = (img: HTMLImageElement | null) => {
    if (args.devreDisi || !temizSrc || kayitli) return;
    const hazir = zeminOnbellegi.get(temizSrc);
    if (hazir) {
      setCozulenHarita((onceki) => (onceki[temizSrc] === hazir ? onceki : { ...onceki, [temizSrc]: hazir }));
      return;
    }
    void yukluGorselZemininiCoz(img, {
      src: temizSrc,
      faturaUrunuMu: args.faturaUrunuMu,
    }).then((renk) => {
      if (!renk) return;
      setCozulenHarita((onceki) => (onceki[temizSrc] === renk ? onceki : { ...onceki, [temizSrc]: renk }));
    });
  };

  if (args.devreDisi || !temizSrc) {
    return { zeminRengi: null, onGorselYuklendi };
  }
  if (kayitli) {
    return { zeminRengi: kayitli, onGorselYuklendi };
  }
  return {
    zeminRengi: cozulenHarita[temizSrc] ?? zeminOnbellegi.get(temizSrc) ?? null,
    onGorselYuklendi,
  };
}

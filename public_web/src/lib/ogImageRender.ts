import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import sharp from "sharp";
import {
  indirUrunGorselBayti,
  type GorselIndirmeSecenekleri,
} from "@/lib/urunGorselIndir";

const OG_GORSEL_ZAMAN_ASIMI_MS = 5_000;
const OG_GORSEL_MAKS_KENAR = 640;

interface SafeOgImageOptions {
  size: { width: number; height: number };
  contentType: string;
  hasImages: boolean;
  renderCard: (includeImages: boolean) => ReactElement;
}

export function ogFiyatEtiketi(hamEtiket: string | null | undefined): string {
  const temiz = String(hamEtiket ?? "").trim();
  if (!temiz) return "";
  if (!temiz.includes("\u20BA")) return temiz;
  const sembolsuz = temiz.replace(/\u20BA/g, " ").replace(/\s+/g, " ").trim();
  if (!sembolsuz) return "";
  return /\bTL\b/i.test(sembolsuz) ? sembolsuz : `${sembolsuz} TL`;
}

export async function ogGorselKaynaginiHazirla(
  url: string | null | undefined,
  secenekler?: GorselIndirmeSecenekleri,
): Promise<string | null> {
  const temiz = String(url ?? "").trim();
  if (!temiz) return null;
  if (temiz.startsWith("data:image/")) return temiz;
  if (!temiz.startsWith("https://")) return null;

  try {
    const indirilen = await indirUrunGorselBayti(temiz, {
      zamanAsimiMs: OG_GORSEL_ZAMAN_ASIMI_MS,
      ...secenekler,
    });
    if (!indirilen.tamam || indirilen.bayt.byteLength === 0) {
      return temiz;
    }
    const pngBuffer = await sharp(Buffer.from(indirilen.bayt))
      .rotate()
      .resize({
        width: OG_GORSEL_MAKS_KENAR,
        height: OG_GORSEL_MAKS_KENAR,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
    if (pngBuffer.byteLength === 0) {
      return temiz;
    }
    return `data:image/png;base64,${pngBuffer.toString("base64")}`;
  } catch {
    return temiz;
  }
}

export async function ogGorselListesiniHazirla(
  urls: readonly string[],
  secenekler?: GorselIndirmeSecenekleri,
): Promise<string[]> {
  const sonuclar = await Promise.all(
    urls.map((item) => ogGorselKaynaginiHazirla(item, secenekler)),
  );
  return sonuclar.filter((item): item is string => Boolean(item));
}

export async function renderSafeOgImage({
  size,
  contentType,
  hasImages,
  renderCard,
}: SafeOgImageOptions): Promise<Response> {
  if (hasImages) {
    try {
      const response = new ImageResponse(renderCard(true), size);
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > 0) {
        return new Response(buffer, {
          status: 200,
          headers: { "Content-Type": contentType },
        });
      }
    } catch {
      console.error("[opengraph-image] görselli kart render edilemedi, sade karta düşülüyor");
    }
  }

  const fallback = new ImageResponse(renderCard(false), size);
  const fallbackBuffer = await fallback.arrayBuffer();
  return new Response(fallbackBuffer, {
    status: 200,
    headers: { "Content-Type": contentType },
  });
}

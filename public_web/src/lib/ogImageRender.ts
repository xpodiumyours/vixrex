import { ImageResponse } from "next/og";
import type { ReactElement } from "react";

interface SafeOgImageOptions {
  size: { width: number; height: number };
  contentType: string;
  hasImages: boolean;
  renderCard: (includeImages: boolean) => ReactElement;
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

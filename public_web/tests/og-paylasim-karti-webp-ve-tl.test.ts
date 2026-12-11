import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { ImageResponse } from "next/og";
import { createElement } from "react";
import {
  ogFiyatEtiketi,
  ogGorselKaynaginiHazirla,
  ogGorselListesiniHazirla,
} from "@/lib/ogImageRender";

describe("OpenGraph WhatsApp paylaşım kartı WebP ve TL koruması", () => {
  it("₺ sembolünü Satori fontlarında bozuk kutu (☒) çıkmaması için güvenli TL etiketine çevirir", () => {
    expect(ogFiyatEtiketi("351,00 ₺")).toBe("351,00 TL");
    expect(ogFiyatEtiketi("₺351,00")).toBe("351,00 TL");
    expect(ogFiyatEtiketi("2.580,00 ₺")).toBe("2.580,00 TL");
    expect(ogFiyatEtiketi("1.290 TL")).toBe("1.290 TL");
    expect(ogFiyatEtiketi("Fiyat sorun")).toBe("Fiyat sorun");
    expect(ogFiyatEtiketi("")).toBe("");
    expect(ogFiyatEtiketi(null)).toBe("");
  });

  it("WebP ürün fotoğrafını gerçek next/og ImageResponse motorunun çizebildiği PNG data URI formatına dönüştürür", async () => {
    const kirmiziWebp = await sharp({
      create: {
        width: 1400,
        height: 1400,
        channels: 3,
        background: { r: 220, g: 38, b: 38 },
      },
    })
      .webp({ quality: 90 })
      .toBuffer();

    const hazirKaynak = await ogGorselKaynaginiHazirla(
      "https://cdn.vixrex.com/_shared/products/fatura/u-ornek.webp",
      {
        resolveHost: async () => ["93.184.216.34"],
        fetcher: async () =>
          new Response(new Uint8Array(kirmiziWebp), {
            status: 200,
            headers: { "Content-Type": "image/webp" },
          }),
      },
    );

    expect(hazirKaynak).not.toBeNull();
    expect(hazirKaynak?.startsWith("data:image/png;base64,")).toBe(true);

    const ogResponse = new ImageResponse(
      createElement(
        "div",
        {
          style: {
            width: 1200,
            height: 630,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "#FFFFFF",
            padding: 40,
          },
        },
        createElement("img", {
          src: hazirKaynak ?? "",
          width: 500,
          height: 500,
        }),
        createElement(
          "div",
          {
            style: {
              display: "flex",
              fontSize: 40,
              color: "#111827",
            },
          },
          ogFiyatEtiketi("351,00 ₺"),
        ),
      ),
      { width: 1200, height: 630 },
    );

    const kartPng = Buffer.from(await ogResponse.arrayBuffer());
    const meta = await sharp(kartPng).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(1200);
    expect(meta.height).toBe(630);

    const solKarePiksel = await sharp(kartPng)
      .extract({ left: 200, top: 250, width: 10, height: 10 })
      .raw()
      .toBuffer();
    expect(solKarePiksel[0]).toBeGreaterThan(180);
    expect(solKarePiksel[1]).toBeLessThan(80);
    expect(solKarePiksel[2]).toBeLessThan(80);
  });

  it("çoklu sipariş görsellerinde bozuk adreslerde çökmeyip güvenli geri dönüş sağlar", async () => {
    const maviWebp = await sharp({
      create: {
        width: 400,
        height: 400,
        channels: 3,
        background: { r: 20, g: 125, b: 255 },
      },
    })
      .webp()
      .toBuffer();

    const liste = await ogGorselListesiniHazirla(
      [
        "https://cdn.vixrex.com/urun-1.webp",
        "https://cdn.vixrex.com/eksik.webp",
      ],
      {
        resolveHost: async () => ["93.184.216.34"],
        fetcher: async (url) => {
          if (url.includes("eksik")) {
            return new Response("Not Found", { status: 404 });
          }
          return new Response(new Uint8Array(maviWebp), {
            status: 200,
            headers: { "Content-Type": "image/webp" },
          });
        },
      },
    );

    expect(liste).toHaveLength(2);
    expect(liste[0].startsWith("data:image/png;base64,")).toBe(true);
    expect(liste[1]).toBe("https://cdn.vixrex.com/eksik.webp");
  });
});

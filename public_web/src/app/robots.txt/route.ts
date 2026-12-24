import { NextResponse } from "next/server";
import { buildSiteUrl } from "@/lib/siteUrl";

const IZINLI_ARAMA_BOTLARI = [
  "Googlebot",
  "Bingbot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "Claude-SearchBot",
  "Claude-User",
] as const;

const ENGELLENEN_EGITIM_BOTLARI = [
  "GPTBot",
  "ClaudeBot",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "Bytespider",
] as const;

const ORTAK_ERISIM_KURALLARI = [
  "Allow: /",
  "Disallow: /app",
  "Disallow: /giris",
  "Disallow: /kayit",
  "Disallow: /sifre-sifirla",
  "Disallow: /hesap-bagla",
  "Disallow: /v/*/blog-yonetim",
  "Disallow: /api/*",
  "Disallow: /feeds/*",
  "Disallow: /rent-demo",
].join("\n");

export function GET() {
  const izinBloklari = ["*", ...IZINLI_ARAMA_BOTLARI].map(
    (bot) => `User-agent: ${bot}\n${ORTAK_ERISIM_KURALLARI}`,
  );
  const engelBloklari = ENGELLENEN_EGITIM_BOTLARI.map(
    (bot) => `User-agent: ${bot}\nDisallow: /`,
  );

  const robots = `${[...izinBloklari, ...engelBloklari].join("\n\n")}

Sitemap: ${buildSiteUrl("/sitemap.xml")}
Sitemap: ${buildSiteUrl("/sitemap-yerel.xml")}
`;

  return new NextResponse(robots, {
    headers: {
      "Content-Type": "text/plain",
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
    },
  });
}

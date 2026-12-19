import { NextResponse } from "next/server";
import { buildSiteUrl } from "@/lib/siteUrl";

const AI_ARAMA_BOTLARI = [
  "OAI-SearchBot",
  "OAI-AdsBot",
  "ChatGPT-User",
  "GPTBot",
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "Google-Extended",
  "Applebot-Extended",
  "Bingbot",
] as const;

const ORTAK_ERISIM_KURALLARI = [
  "Allow: /",
  "Disallow: /app",
  "Disallow: /giris",
  "Disallow: /kayit",
  "Disallow: /sifre-sifirla",
  "Disallow: /hesap-bagla",
  "Disallow: /v/*/randevu/*",
  "Disallow: /v/*/blog-yonetim",
  "Disallow: /v/*/randevu-yonetim",
  "Disallow: /api/*",
  "Disallow: /rent-demo",
].join("\n");

export function GET() {
  const botBloklari = ["*", ...AI_ARAMA_BOTLARI].map(
    (bot) => `User-agent: ${bot}\n${ORTAK_ERISIM_KURALLARI}`,
  );

  const robots = `${botBloklari.join("\n\n")}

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

import { NextResponse } from "next/server";
import { buildSiteUrl } from "@/lib/siteUrl";

export function GET() {
  const robots = `User-agent: *
Allow: /
Disallow: /app
Disallow: /giris
Disallow: /kayit
Disallow: /sifre-sifirla
Disallow: /hesap-bagla
Disallow: /v/*/randevu/*
Disallow: /api/*
Disallow: /rent-demo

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

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "@/components/site/SiteFooter";
import {
  GOOGLE_PLAY_APP_URL,
  mobileApplicationJsonLd,
  organizationJsonLd,
  safeJsonLdHtml,
  webSiteJsonLd,
} from "@/lib/jsonLd";

describe("Google Play köprüsü ve JSON-LD sözleşmesi", () => {
  it("organizationJsonLd sameAs ve mevcut DUNS alanlarını korur", () => {
    const data = organizationJsonLd("https://vixrex.com/");

    expect(data.url).toBe("https://vixrex.com");
    expect(data.logo).toBe("https://vixrex.com/icon-512.png");
    expect(data.sameAs).toEqual([GOOGLE_PLAY_APP_URL]);
    expect(data.duns).toBe("751147069");
    expect(data.iso6523Code).toBe("0060:751147069");
  });

  it("webSiteJsonLd sondaki eğik çizgiyi temizler", () => {
    const data = webSiteJsonLd("https://vixrex.com/");

    expect(data.url).toBe("https://vixrex.com");
    expect(data.publisher).toEqual({
      "@type": "Organization",
      name: "Vixrex",
      url: "https://vixrex.com",
    });
  });

  it("mobileApplicationJsonLd Google Play Android uygulamasını tanımlar", () => {
    const data = mobileApplicationJsonLd("https://vixrex.com");

    expect(data).toEqual({
      "@context": "https://schema.org",
      "@type": "MobileApplication",
      name: "Vixrex",
      operatingSystem: "ANDROID",
      applicationCategory: "BusinessApplication",
      installUrl: GOOGLE_PLAY_APP_URL,
      url: "https://vixrex.com",
      inLanguage: "tr-TR",
      publisher: {
        "@type": "Organization",
        name: "Vixrex",
        url: "https://vixrex.com",
      },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "TRY",
      },
    });
  });

  it("geçersiz veya tehlikeli siteUrl değerlerini fail-closed reddeder", () => {
    expect(() => organizationJsonLd("")).toThrow();
    expect(() => organizationJsonLd("   ")).toThrow();
    expect(() => mobileApplicationJsonLd("javascript:alert(1)")).toThrow();
    expect(() => mobileApplicationJsonLd("gecersiz-url")).toThrow();
    expect(() => webSiteJsonLd("data:text/html,<script>alert(1)</script>")).toThrow();
  });

  it("safeJsonLdHtml </script> enjeksiyonunu unicode kaçışıyla etkisizleştirir", () => {
    const html = safeJsonLdHtml({
      name: "</script><script>alert(1)</script>",
      installUrl: GOOGLE_PLAY_APP_URL,
    });

    expect(html).not.toContain("</script>");
    expect(html).toContain("\\u003c/script>");
  });

  it("SiteFooter Google Play rozetini ve mevcut yasal bağlantıları render eder", () => {
    const html = renderToStaticMarkup(createElement(SiteFooter));

    expect(html).toContain(`href="${GOOGLE_PLAY_APP_URL}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain(
      'aria-label="Vixrex Android uygulamasını Google Play&#x27;den İndir"',
    );
    expect(html).toContain("Google Play&#x27;den İndir");
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/legal/terms"');
    expect(html).toContain('href="/legal/data-deletion"');
  });
});

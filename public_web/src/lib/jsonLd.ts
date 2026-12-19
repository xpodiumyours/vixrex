/**
 * JSON-LD verisini <script type="application/ld+json"> içine güvenli basar.
 *
 * NEDEN
 * `JSON.stringify` çıktısında `<` karakteri kaçmaz. Mağaza adı, ürün adı,
 * yazı başlığı gibi kullanıcı girdisi doğrudan JSON-LD içine gömülüyor
 * (dangerouslySetInnerHTML ile). Birisi mağaza adına
 * `</script><script>...` yazarsa, ld+json bloğu erken kapanır ve arkasına
 * gerçekten çalışan bir <script> eklenmiş olur — saklı (stored) XSS.
 *
 * ÇÖZÜM: `<` karakterini, unicode kod noktasının (U+003C) JSON escape
 * biçimiyle değiştir. Bu geçerli bir JSON kaçışı — tarayıcı içeriği hâlâ
 * doğru ayrıştırır — ama artık HTML parser'ı tarafından `</script` olarak
 * okunamaz.
 */
export const GOOGLE_PLAY_APP_URL =
  "https://play.google.com/store/apps/details?id=com.vixrex.app" as const;

function normalizeJsonLdSiteOrigin(siteUrl: string): string {
  const trimmed = siteUrl.trim();
  if (!trimmed) {
    throw new Error("JSON-LD siteUrl boş olamaz.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Geçersiz JSON-LD siteUrl: ${siteUrl}`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Desteklenmeyen JSON-LD siteUrl protokolü: ${parsed.protocol}`);
  }

  return parsed.origin.replace(/\/+$/, "");
}

export function safeJsonLdHtml(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Platformun kendisini tanımlayan yapılandırılmış veri.
 *
 * 2026-08-26'ya kadar sitede yalnız vitrin/ürün/yazı düzeyinde JSON-LD
 * vardı; "Vixrex nedir, bu site kimin" sorusunun makine tarafından
 * okunabilir bir cevabı yoktu. Vitrin sayfalarındaki BreadcrumbList
 * zaten 1. basamakta siteUrl'e "Ana Sayfa" diye işaret ediyordu — o
 * adres bugüne kadar başka bir yere yönleniyordu.
 *
 * `potentialAction`/`SearchAction` BİLEREK yok: gerçek bir site içi arama
 * yokken beyan etmek boş sinyaldir.
 */
export function organizationJsonLd(siteUrl: string) {
  const cleanSiteUrl = normalizeJsonLdSiteOrigin(siteUrl);
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Vixrex",
    url: cleanSiteUrl,
    logo: `${cleanSiteUrl}/icon-512.png`,
    description:
      "İşletmelerin bilgilerini, ürünlerini, adresini ve WhatsApp iletişimini tek linkte toplayan dijital vitrin platformu.",
    areaServed: "TR",
    identifier: {
      "@type": "PropertyValue",
      propertyID: "D-U-N-S",
      value: "751147069",
    },
    duns: "751147069",
    iso6523Code: "0060:751147069",
    sameAs: [GOOGLE_PLAY_APP_URL],
    email: "destek@vixrex.com",
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: "destek@vixrex.com",
      availableLanguage: ["tr"],
    },
  };
}

export function webSiteJsonLd(siteUrl: string) {
  const cleanSiteUrl = normalizeJsonLdSiteOrigin(siteUrl);
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Vixrex",
    url: cleanSiteUrl,
    inLanguage: "tr-TR",
    publisher: { "@type": "Organization", name: "Vixrex", url: cleanSiteUrl },
  };
}

export function mobileApplicationJsonLd(siteUrl: string) {
  const cleanSiteUrl = normalizeJsonLdSiteOrigin(siteUrl);
  return {
    "@context": "https://schema.org",
    "@type": "MobileApplication",
    name: "Vixrex",
    operatingSystem: "ANDROID",
    applicationCategory: "BusinessApplication",
    installUrl: GOOGLE_PLAY_APP_URL,
    url: cleanSiteUrl,
    inLanguage: "tr-TR",
    publisher: { "@type": "Organization", name: "Vixrex", url: cleanSiteUrl },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "TRY",
    },
  };
}

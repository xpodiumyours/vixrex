import sanitizeHtmlLib from "sanitize-html";
import { getSiteUrl } from "@/lib/siteUrl";

/**
 * Esnafın yazdığı blog içeriğini güvenli hâle getirir.
 *
 * NEDEN KÜTÜPHANE, NEDEN DÜZENLİ İFADE DEĞİL
 * Bu dosya eskiden regex ile etiket siliyordu. O yöntem atlatılabilir:
 *
 *     <scr<script>ipt>alert(1)</scr</script>ipt>
 *
 * İçteki `<script>` silinince geriye çalışan bir `<script>` kalır. CodeQL
 * bunu "Bad HTML filtering regexp" ve "Incomplete multi-character
 * sanitization" olarak üç ayrı yüksek önemli uyarıyla bildirdi
 * (2026-07-18'den beri açıktı).
 *
 * İçerik `dangerouslySetInnerHTML` ile doğrudan sayfaya basılıyor ve
 * yazıyı esnaf giriyor — yani girdi güvenilmez, çıktı herkese görünür.
 * Bu ikisi bir aradayken regex temizleme yeterli değildir.
 *
 * YAKLAŞIM: izin listesi (allowlist). Aşağıda sayılmayan her etiket ve
 * her öznitelik atılır — yeni bir saldırı yöntemi çıktığında listeyi
 * güncellemek gerekmez, çünkü bilinmeyen her şey zaten reddedilir.
 */

const IZINLI_ETIKETLER = [
  "p", "br", "strong", "b", "em", "i", "u",
  "ul", "ol", "li",
  "h2", "h3", "h4",
  "blockquote",
  "a",
];

export function literalKacislariMetneDonustur(deger: string): string {
  if (!deger || !deger.includes("\\")) return deger;
  return deger
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\n")
    .replace(/\\t/g, " ");
}

export function icBaglantiMi(href: string): boolean {
  const temiz = href.trim();
  if (!temiz) return false;
  if (/[\u0000-\u001F\u007F\\]/.test(temiz) || temiz.startsWith("//")) {
    return false;
  }
  if (temiz.startsWith("#")) return true;

  if (temiz.startsWith("/")) {
    try {
      const parsed = new URL(temiz, "https://vixrex.com");
      return parsed.origin === "https://vixrex.com";
    } catch {
      return false;
    }
  }

  const lower = temiz.toLowerCase();
  if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
    return false;
  }

  try {
    const parsed = new URL(temiz);
    if (parsed.username || parsed.password) return false;
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }

    const host = parsed.hostname.toLowerCase();
    let siteHost = "vixrex.com";
    try {
      siteHost = new URL(getSiteUrl()).hostname.toLowerCase();
    } catch {
      siteHost = "vixrex.com";
    }

    return (
      host === siteHost ||
      host === "vixrex.com" ||
      host === "www.vixrex.com" ||
      host === "localhost"
    );
  } catch {
    return false;
  }
}

export function sanitizeHtml(html: string): string {
  if (!html) return "";

  return sanitizeHtmlLib(html, {
    allowedTags: IZINLI_ETIKETLER,

    allowedAttributes: {
      // Bağlantıda yalnız adres, başlık ve sekme davranışı.
      // class/style/id yok: sayfa düzeni ele geçirilemesin.
      a: ["href", "title", "target", "rel"],
      p: ["class"],
    },

    // javascript: ve data: adresleri düşer; yalnız bunlar kalır.
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesAppliedToAttributes: ["href"],

    // Dış bağlantılar yeni sekmede ve referans sızdırmadan açılır.
    transformTags: {
      a: (_etiket, oz) => {
        const raw = oz.href ?? "";
        const trimmed = raw.trim();
        const kontrolsuz = trimmed.replace(/[\u0000-\u001F\u007F]/g, "");
        const semasizKontrol = kontrolsuz.replace(/\s+/g, "").toLowerCase();

        if (
          !trimmed ||
          trimmed !== kontrolsuz ||
          trimmed.includes("\\") ||
          semasizKontrol.startsWith("javascript:") ||
          semasizKontrol.startsWith("data:") ||
          semasizKontrol.startsWith("vbscript:") ||
          semasizKontrol.startsWith("//")
        ) {
          return { tagName: "span", attribs: {} };
        }

        const baseAttribs: Record<string, string> = {
          href: trimmed,
          ...(oz.title ? { title: oz.title } : {}),
        };

        if (
          semasizKontrol.startsWith("mailto:") ||
          semasizKontrol.startsWith("tel:")
        ) {
          return { tagName: "a", attribs: baseAttribs };
        }

        if (trimmed.startsWith("#") || icBaglantiMi(trimmed)) {
          return { tagName: "a", attribs: baseAttribs };
        }

        if (
          semasizKontrol.startsWith("https://") ||
          semasizKontrol.startsWith("http://")
        ) {
          try {
            const parsed = new URL(trimmed);
            if (parsed.protocol === "https:" || parsed.protocol === "http:") {
              return {
                tagName: "a",
                attribs: {
                  ...baseAttribs,
                  target: "_blank",
                  rel: "noopener noreferrer nofollow ugc",
                },
              };
            }
          } catch {
            return { tagName: "span", attribs: {} };
          }
        }

        return { tagName: "span", attribs: {} };
      },
    },

    // İzinsiz etiketin İÇERİĞİ korunur, etiketin kendisi atılır —
    // böylece yazı kaybolmaz, yalnız biçimlendirme düşer.
    disallowedTagsMode: "discard",
  });
}

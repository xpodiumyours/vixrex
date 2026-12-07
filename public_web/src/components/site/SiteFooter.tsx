import Link from "next/link";
import { blogYayindaMi } from "@/data/blogYazilari";
import { VixrexAvatar } from "@/app/v/[slug]/components/VixrexAvatar";
import { GOOGLE_PLAY_APP_URL } from "@/lib/jsonLd";

/**
 * Platform altbilgisi (envanter §2.11) — aynı zamanda #346'nın çözümü.
 *
 * #346: yasal sayfalara sitenin hiçbir yerinden bağlantı yoktu. Sayfalar
 * yayındaydı ama ne kullanıcı ne de arama motoru onlara ulaşabiliyordu.
 *
 * Flutter altbilgisi üç bağlantı taşıyor; web'de ikisi var:
 *   - `/privacy`  → mevcut, statik KVKK metni
 *   - `/terms`    → BÖYLE BİR ROTA YOK. Doğrusu `/legal/terms`
 *                   (src/app/legal/[type], türler: privacy|terms|consent)
 *   - `/legal/data-deletion` → hesap ve veri silme metni (/legal/[type])
 */
export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-lp-bg-editor py-[60px]">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-center gap-4 px-5 text-center">
        <div className="flex items-center gap-2.5 text-lp-text">
          <VixrexAvatar size={32} decorative />
          <span className="text-[20px] font-black tracking-[-0.5px]">Vixrex</span>
        </div>
        <p className="text-[14px] font-semibold text-lp-muted">
          İşletmenizin paylaşılabilir dijital vitrini
        </p>
        <p className="text-[12px] text-lp-muted">
          <a
            href="mailto:destek@vixrex.com"
            className="font-semibold hover:text-lp-text-alt"
          >
            destek@vixrex.com
          </a>
        </p>

        <nav
          aria-label="Yardım ve yasal bilgiler"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          {/* Blog bağlantısı YAYIN ANAHTARINA bağlı: hiç yayında yazı
              yokken `/blog` 404 verdiği için bağlantı da gösterilmez.
              Bkz. src/data/blogYazilari.ts */}
          {blogYayindaMi() ? (
            <Link
              href="/blog"
              className="px-3 py-2 text-[13px] font-extrabold text-lp-muted transition-colors hover:text-lp-text-alt"
            >
              Blog
            </Link>
          ) : null}
          <Link
            href="/hakkimizda"
            className="px-3 py-2 text-[13px] font-extrabold text-lp-muted transition-colors hover:text-lp-text-alt"
          >
            Hakkımızda
          </Link>
          <Link
            href="/iletisim"
            className="px-3 py-2 text-[13px] font-extrabold text-lp-muted transition-colors hover:text-lp-text-alt"
          >
            İletişim
          </Link>
          <Link
            href="/yardim"
            className="px-3 py-2 text-[13px] font-extrabold text-lp-muted transition-colors hover:text-lp-text-alt"
          >
            Yardım ve Destek
          </Link>
          <Link
            href="/privacy"
            className="px-3 py-2 text-[13px] font-extrabold text-lp-muted transition-colors hover:text-lp-text-alt"
          >
            KVKK ve Gizlilik Politikası
          </Link>
          <Link
            href="/legal/terms"
            className="px-3 py-2 text-[13px] font-extrabold text-lp-muted transition-colors hover:text-lp-text-alt"
          >
            Kullanım Şartları
          </Link>
          <Link
            href="/legal/data-deletion"
            className="px-3 py-2 text-[13px] font-extrabold text-lp-muted transition-colors hover:text-lp-text-alt"
          >
            Hesap ve Veri Silme
          </Link>
        </nav>

        <a
          href={GOOGLE_PLAY_APP_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Vixrex Android uygulamasını Google Play'den İndir"
          className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-lp-primary/45 bg-lp-surface-soft px-4 py-2 text-[13px] font-bold text-lp-text transition-colors hover:border-lp-primary hover:bg-lp-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-secondary"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            className="h-4 w-4 shrink-0 text-lp-secondary"
            fill="currentColor"
          >
            <path d="M4.5 3.65a1.25 1.25 0 0 1 1.9-.1l13.2 7.6a1 1 0 0 1 0 1.73l-13.2 7.6A1.25 1.25 0 0 1 4.5 19.4V3.65Z" />
          </svg>
          <span>{"Google Play'den İndir"}</span>
        </a>
      </div>
    </footer>
  );
}

import Link from "next/link";
import { blogYayindaMi } from "@/data/blogYazilari";
import { KesfetIkonu } from "./icons";
import { VixrexAvatar } from "@/app/v/[slug]/components/VixrexAvatar";

/**
 * Platform yüzeyinin üst gezinmesi (envanter §2.1).
 *
 * Sunucu bileşenidir, sıfır istemci JavaScript'i taşır. Flutter'daki
 * karşılığı oturum durumuna göre "Giriş Yap"/"Çıkış Yap" gösteriyor;
 * web'de henüz hesap oturumu yok (Faz 2), o yüzden giriş bağlantısı
 * şimdilik uygulamaya gider.
 *
 * DİKKAT: bu bileşen kök `layout.tsx`'e KONMAZ — o layout `/v/[slug]`
 * vitrin sayfalarını da sarıyor. Yalnız `(site)` route grubunda yaşar.
 */
export function SiteHeader() {
  return (
    <header className="bg-lp-bg-editor">
      <nav
        aria-label="Ana gezinme"
        className="mx-auto flex w-full max-w-[1200px] items-center justify-between px-6 py-4 md:px-6"
      >
        <Link
          href="/"
          className="flex items-center gap-2.5 text-lp-text"
          aria-label="Vixrex ana sayfa"
        >
          <VixrexAvatar size={34} decorative />
          <span className="text-[20px] font-black tracking-[-0.5px]">
            Vixrex
          </span>
        </Link>

        <div className="flex items-center gap-2.5">
          {blogYayindaMi() ? <Link href="/blog" className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-lp-text outline-none hover:text-lp-secondary focus-visible:ring-2 focus-visible:ring-lp-secondary">Blog</Link> : null}
          <Link
            href="/fiyatlandirma"
            className="hidden min-h-11 items-center whitespace-nowrap rounded-lg px-2 text-sm font-bold text-lp-text outline-none hover:text-lp-secondary focus-visible:ring-2 focus-visible:ring-lp-secondary sm:inline-flex"
          >
            Fiyatlandırma
          </Link>
          <Link
            href="/#nasil-calisir"
            className="hidden min-h-11 items-center whitespace-nowrap rounded-lg px-2 text-sm font-bold text-lp-text outline-none hover:text-lp-secondary focus-visible:ring-2 focus-visible:ring-lp-secondary sm:inline-flex"
          >
            Nasıl Çalışır?
          </Link>
          <Link
            href="/#uretici-markalar"
            className="hidden min-h-11 items-center whitespace-nowrap rounded-lg px-2 text-sm font-bold text-lp-text outline-none hover:text-lp-secondary focus-visible:ring-2 focus-visible:ring-lp-secondary sm:inline-flex"
          >
            Üretici Markalar
          </Link>
          <Link
            href="/kesfet"
            className="hidden items-center gap-2 rounded-full border border-lp-primary/45 bg-lp-surface-soft px-4 py-3 text-[12px] font-black text-lp-primary transition-colors hover:bg-lp-surface md:flex"
            aria-label="Vitrinleri Keşfet"
          >
            <KesfetIkonu boyut={16} />
            Vitrinleri Keşfet
          </Link>
          <Link
            href="/kesfet"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-lp-border bg-lp-surface-soft text-lp-text md:hidden"
            aria-label="Vitrinleri Keşfet"
          >
            <KesfetIkonu boyut={18} />
          </Link>

          <a
            href="/giris"
            className="hidden items-center gap-2 rounded-full bg-lp-primary px-4 py-3 text-[12px] font-black text-lp-on-primary md:flex"
          >
            Giriş Yap
          </a>
          <a
            href="/giris"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-lp-primary text-lp-on-primary md:hidden"
            aria-label="Giriş Yap"
          >
            <span aria-hidden className="text-[16px]">→</span>
          </a>
        </div>
      </nav>
    </header>
  );
}

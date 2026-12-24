import type { Metadata } from "next";
import Link from "next/link";
import { FiyatlandirmaKartlari } from "@/components/site/FiyatlandirmaKartlari";

export const metadata: Metadata = {
  title: "Paketler ve Kurucu Esnaf Tarifesi | Vixrex",
  description:
    "Vixrex paketleri ve Kurucu Esnaf Tarifesi: aylık veya yıllık peşin ödeme, %0 satış komisyonu, 14 gün kartsız başlangıç ve sezonluk ek fatura paketleri.",
  alternates: { canonical: "/fiyatlandirma" },
};

export default function FiyatlandirmaPage() {
  return (
    <div className="bg-lp-bg-light px-5 py-12 sm:py-16">
      <div className="mx-auto w-full max-w-5xl">
        <section className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-bg-editor px-6 py-8 shadow-[0_24px_70px_rgba(14,32,58,0.12)] sm:px-10 sm:py-12">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">
            Fiyatlandırma
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-black tracking-tight text-lp-text sm:text-4xl">
            Toptancı Faturanı Yükle, 6 Adımda Dijital Vitrinin Kurulsun — %0 Satış Komisyonu
          </h1>
          <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-lp-muted">
            Her paket KDV dâhil tüm vergiler içinde tek bedelle çalışır; vitrin satışlarından komisyon alınmaz.
            Aylık ödeyebilir veya yıllık peşin ödemede 2 ay bizden avantajını kullanabilirsin.
          </p>

          <h2 className="mt-8 text-xl font-black tracking-tight text-lp-text">
            Kurucu Esnaf Tarifesi
          </h2>
          <FiyatlandirmaKartlari />

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/app"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-lp-primary px-5 py-3 text-sm font-black text-lp-on-primary transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-secondary"
            >
              14 Gün Kartsız Vitrin Kur
            </Link>
            <Link
              href="/app/hesap"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-lp-primary/60 bg-lp-surface px-5 py-3 text-sm font-black text-lp-text transition hover:bg-lp-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-secondary"
            >
              Mevcut Mağazam İçin Paket Seç
            </Link>
            <Link
              href="/islem-rehberi"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-lp-border px-5 py-3 text-sm font-bold text-lp-muted transition hover:text-lp-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-secondary"
            >
              Ön Bilgilendirme ve İşlem Rehberi
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

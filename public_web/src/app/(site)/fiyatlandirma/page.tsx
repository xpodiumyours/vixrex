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
    <div className="bg-lp-bg-light px-4 py-8 sm:px-5 sm:py-16">
      <div className="mx-auto w-full max-w-5xl">
        <section className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-bg-editor px-4 py-6 shadow-[0_24px_70px_rgba(14,32,58,0.12)] sm:px-10 sm:py-12">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-lp-primary sm:text-xs">
            Fiyatlandırma
          </p>
          <h1 className="mt-3 max-w-3xl text-[21px] font-black leading-[1.25] tracking-tight text-lp-text sm:text-3xl lg:text-4xl">
            Toptancı Faturanı Yükle, 6 Adımda Dijital Vitrinin Kurulsun — %0 Satış Komisyonu
          </h1>
          <p className="mt-3 max-w-3xl text-[13px] leading-relaxed text-lp-muted sm:mt-4 sm:text-[15px]">
            Her paket tüm vergiler dâhil tek bedelle çalışır; vitrin satışlarından komisyon alınmaz.
            Aylık ödeyebilir veya yıllık peşin ödemede 2 ay bizden avantajını kullanabilirsin.
          </p>

          <h2 className="mt-6 text-base font-black tracking-tight text-lp-text sm:mt-8 sm:text-xl">
            Kurucu Esnaf Tarifesi
          </h2>
          <FiyatlandirmaKartlari />

          <div className="mt-6 flex flex-wrap gap-3 sm:mt-8">
            <Link
              href="/app"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-lp-primary px-5 py-2.5 text-xs font-black text-lp-on-primary transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-secondary sm:py-3 sm:text-sm"
            >
              14 Gün Kartsız Vitrin Kur
            </Link>
            <Link
              href="/app/hesap"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-lp-primary/60 bg-lp-surface px-5 py-2.5 text-xs font-black text-lp-text transition hover:bg-lp-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-secondary sm:py-3 sm:text-sm"
            >
              Mevcut Mağazam İçin Paket Seç
            </Link>
            <Link
              href="/islem-rehberi"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-lp-border px-5 py-2.5 text-xs font-bold text-lp-muted transition hover:text-lp-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-secondary sm:py-3 sm:text-sm"
            >
              Ön Bilgilendirme ve İşlem Rehberi
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

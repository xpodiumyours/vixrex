import type { Metadata } from "next";
import Link from "next/link";
import { KesfetIcerik } from "@/components/kesfet/KesfetIcerik";
import { kesfetVitrinleriniGetir } from "@/lib/explore";
import { getAktifYerelMarkaBaglantilari } from "@/lib/yerelMarkaDizini";
import { googleBotRobots } from "@/lib/vitrinStorefrontBundle";

/**
 * Keşfet dizini (#344).
 *
 * Bugüne kadar yayındaki vitrinlere yalnız uygulamanın içinden ya da doğrudan
 * adresi bilerek ulaşılabiliyordu: platformun hiçbir yerinde "işte vitrinler"
 * diyen taranabilir bir sayfa yoktu. Bu sayfa hem ziyaretçiye giriş kapısı,
 * hem de her vitrine giden iç bağlantıyı üreten yüzey.
 */
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Keşfet — yayındaki Vixrex vitrinleri",
  description:
    "Yayındaki işletme vitrinlerini ve hazır şablonları incele. Sektörünüze uygun hazır şablonla kendi işletme vitrininizi dakikalar içinde kurun.",
  alternates: { canonical: "/kesfet" },
  robots: googleBotRobots(true),
  openGraph: {
    type: "website",
    siteName: "Vixrex",
    locale: "tr_TR",
    title: "Keşfet — yayındaki Vixrex vitrinleri",
    description:
      "Yayındaki işletme vitrinlerini ve hazır şablonları incele.",
    url: "/kesfet",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Keşfet — yayındaki Vixrex vitrinleri",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Keşfet — yayındaki Vixrex vitrinleri",
    description:
      "Yayındaki işletme vitrinlerini ve hazır şablonları incele.",
    images: ["/opengraph-image"],
  },
};

export default async function KesfetPage() {
  const [vitrinler, yerelBaglantilar] = await Promise.all([
    kesfetVitrinleriniGetir(),
    getAktifYerelMarkaBaglantilari(),
  ]);

  return (
    <>
      <KesfetIcerik
        vitrinler={vitrinler}
        baslik="Vixrex'leri Keşfet"
        aciklama="Yayındaki tüm Vixrex vitrinlerini inceleyin. Sektörünüze uygun hazır şablonla kendi işletme vitrininizi dakikalar içinde kurun."
      />
      {yerelBaglantilar.length > 0 ? (
        <nav
          aria-label="Yerel marka vitrinleri"
          className="mx-3 mb-8 mt-2 rounded-2xl border border-lp-border bg-lp-surface px-4 py-4 sm:mx-4 sm:px-5 min-[901px]:mx-6"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-lp-muted">
            İlçe ve Marka Vitrinleri{" "}
            <Link
              href="/kesfet/yerel"
              className="ml-1 font-black text-lp-primary hover:underline"
            >
              Yerel Rehber →
            </Link>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {yerelBaglantilar.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-full border border-lp-border bg-lp-bg-editor px-3 py-1.5 text-[12px] font-medium text-lp-muted transition-colors hover:border-lp-primary/40 hover:text-lp-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary"
              >
                {item.ilceAdi} {item.markaAdi}
              </Link>
            ))}
          </div>
        </nav>
      ) : null}
    </>
  );
}

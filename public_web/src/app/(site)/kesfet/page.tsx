import type { Metadata } from "next";
import { KesfetIcerik } from "@/components/kesfet/KesfetIcerik";
import { kesfetVitrinleriniGetir } from "@/lib/explore";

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
  const vitrinler = await kesfetVitrinleriniGetir();

  return (
    <KesfetIcerik
      vitrinler={vitrinler}
      baslik="Vixrex'leri Keşfet"
      aciklama="Yayındaki tüm Vixrex vitrinlerini inceleyin. Sektörünüze uygun hazır şablonla kendi işletme vitrininizi dakikalar içinde kurun."
    />
  );
}

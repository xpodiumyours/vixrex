import type { Metadata } from "next";
import { blogYayindaMi } from "@/data/blogYazilari";
import { BlogRehberleri } from "@/components/landing/BlogRehberleri";
import { ComparisonSection } from "@/components/landing/ComparisonSection";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { LandingChatWrapper } from "@/components/landing/LandingChatWrapper";
import { ManufacturerSection } from "@/components/landing/ManufacturerSection";
import { StepsSection } from "@/components/landing/StepsSection";
import { TemplateCatalog } from "@/components/landing/TemplateCatalog";
import { TrustBand } from "@/components/landing/TrustBand";
import { ValueBand } from "@/components/landing/ValueBand";
import { mockupProfilleriniGetir } from "@/components/landing/mockupProfilleri";

// Kök sayfa, 2026-08-26'ya kadar yalnızca uygulamaya yönlendiriyordu:
// adrese giren herkes Flutter uygulamasına atılıyor, Google'ın okuyabileceği
// hiçbir platform sayfası bulunmuyordu (#344). Yönlendirme hem burada hem de
// `next.config.ts`'in `redirects()` bloğunda iki kez tanımlıydı.
//
// Bu dosya SİLİNMEMELİ: gerçek bir App Router sayfası kökü sahiplenmezse
// eski, statik Flutter `index.html` çıktısı `/` adresini kapabiliyor.
//
// Bölümlerin metinleri ve ölçüleri, Flutter landing'inden çıkarılan
// envanterden birebir alınmıştır.

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Vixrex — İşletmenin dijital vitrini, dakikalar içinde",
  description:
    "Mahalle esnafının fiziksel mağaza vitrini: üretici faturasından resmî katalog fotoğraflı ürün reyonu, ilçe satış noktası ve 2 Saat Rafta Ayırt. 14 gün kartsız tanışma, %0 perakende satış komisyonu.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Vixrex",
    locale: "tr_TR",
    title: "Vixrex — İşletmenin dijital vitrini",
    description:
      "Faturadan resmî katalog fotoğraflı reyon, ilçe satış noktası ve 2 Saat Rafta Ayırt. 14 gün kartsız tanışma, %0 komisyon.",
    url: "/",
    images: [{ url: "/icon-512.png", width: 512, height: 512, alt: "Vixrex" }],
  },
  twitter: {
    card: "summary",
    title: "Vixrex — İşletmenin dijital vitrini",
    description:
      "Tek linkte işletme bilgilerin, ürünlerin, adresin ve WhatsApp iletişimin.",
    images: ["/icon-512.png"],
  },
};

export default async function HomePage() {
  const profiller = await mockupProfilleriniGetir();

  return (
    <div className="lp-cinematic-bg">
      <LandingChatWrapper profiller={profiller} blogErisimi={blogYayindaMi()}>
        <ValueBand />
        <FeaturesSection />
        <ComparisonSection />
        <TrustBand />
        <StepsSection />
        <ManufacturerSection />
        <TemplateCatalog />
        <BlogRehberleri />
      </LandingChatWrapper>
    </div>
  );
}

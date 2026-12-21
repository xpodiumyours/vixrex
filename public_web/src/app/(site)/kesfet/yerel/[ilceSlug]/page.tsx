import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { buildSiteUrl } from "@/lib/siteUrl";
import { kural32GuvenliMetin } from "@/lib/productCardPresentation";
import { getYerelIlceDetayi } from "@/lib/yerelMarkaDizini";

export const revalidate = 900;

type Props = { params: Promise<{ ilceSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ilceSlug } = await params;
  const detay = await getYerelIlceDetayi(ilceSlug);
  if (!detay) return { title: "Yerel Rehber Bulunamadı" };

  const ilceAdi = kural32GuvenliMetin(detay.ilce.ilceAdi);
  const ilAdi = kural32GuvenliMetin(detay.ilce.ilAdi);
  const konum = ilAdi ? `${ilceAdi}, ${ilAdi}` : ilceAdi;
  const baslik = `${ilceAdi} Yerel Mağazalar ve Marka Stokları`;
  const aciklama = `${konum} bölgesindeki doğrulanmış mağaza stokları: ${detay.ilce.magazaSayisi} fiziksel mağaza, ${detay.ilce.markaSayisi} marka ve ${detay.ilce.urunSayisi} aktif ürün.`;
  const yol = `/kesfet/yerel/${ilceSlug}`;

  return {
    title: baslik,
    description: aciklama,
    robots: { index: true, follow: true },
    alternates: { canonical: yol },
    openGraph: {
      type: "website",
      siteName: "Vixrex",
      locale: "tr_TR",
      title: baslik,
      description: aciklama,
      url: buildSiteUrl(yol),
    },
    twitter: {
      card: "summary",
      title: baslik,
      description: aciklama,
    },
  };
}

export default async function YerelIlcePage({ params }: Props) {
  const { ilceSlug } = await params;
  const detay = await getYerelIlceDetayi(ilceSlug);
  if (!detay) notFound();

  const { ilce, markalar } = detay;
  const ilceAdi = kural32GuvenliMetin(ilce.ilceAdi);
  const ilAdi = kural32GuvenliMetin(ilce.ilAdi);
  const konum = ilAdi ? `${ilceAdi}, ${ilAdi}` : ilceAdi;
  const sayfaYolu = `/kesfet/yerel/${ilceSlug}`;
  const sayfaUrl = buildSiteUrl(sayfaYolu);
  const sayfaBasligi = `${ilceAdi} Yerel Mağazalar ve Marka Stokları`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: buildSiteUrl("/") },
          { "@type": "ListItem", position: 2, name: "Keşfet", item: buildSiteUrl("/kesfet") },
          { "@type": "ListItem", position: 3, name: "Yerel Rehber", item: buildSiteUrl("/kesfet/yerel") },
          { "@type": "ListItem", position: 4, name: ilceAdi, item: sayfaUrl },
        ],
      },
      {
        "@type": "CollectionPage",
        "@id": `${sayfaUrl}#collection`,
        url: sayfaUrl,
        name: sayfaBasligi,
        inLanguage: "tr-TR",
        spatialCoverage: { "@type": "AdministrativeArea", name: konum },
        mainEntity: { "@id": `${sayfaUrl}#itemlist` },
      },
      {
        "@type": "ItemList",
        "@id": `${sayfaUrl}#itemlist`,
        name: `${ilceAdi} doğrulanmış markaları`,
        url: sayfaUrl,
        numberOfItems: markalar.length,
        itemListElement: markalar.map((marka, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: kural32GuvenliMetin(marka.markaAdi),
          url: buildSiteUrl(marka.href),
        })),
      },
    ],
  };

  return (
    <main className="px-6 py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(jsonLd) }}
      />
      <div className="mx-auto w-full max-w-[1200px]">
        <nav aria-label="Sayfa yolu" className="text-[12px] font-black tracking-[1.5px] text-lp-primary">
          <Link href="/">ANA SAYFA</Link> / <Link href="/kesfet">KEŞFET</Link> /{" "}
          <Link href="/kesfet/yerel">YEREL REHBER</Link> / {ilceAdi.toUpperCase()}
        </nav>
        <h1 className="mt-3 text-[32px] font-black leading-tight text-lp-text md:text-[38px]">
          {sayfaBasligi}
        </h1>

        <aside
          id="yerel-stok-ozeti"
          aria-label="Yerel stok özeti"
          className="mt-5 rounded-2xl border border-lp-border bg-lp-surface-soft/80 p-5 shadow-lp-card"
        >
          <p className="text-[12px] font-black uppercase tracking-[1.2px] text-lp-secondary">
            Yerel Stok Özeti
          </p>
          <p className="mt-2 text-[15px] leading-[1.6] text-lp-text-alt">
            {konum} bölgesinde {ilce.magazaSayisi} fiziksel esnaf mağazasında{" "}
            {ilce.markaSayisi} markaya ait {ilce.urunSayisi} doğrulanmış ürün
            rafında sunulmaktadır. Ürünleri dükkânda yerinde inceleyip teslim
            alabilir veya mağaza sayfasından mağazada yerinde incelemek üzere rafta ayırtabilirsiniz.
          </p>
        </aside>

        <section className="mt-10">
          <h2 className="text-[22px] font-black text-lp-text">Markalar</h2>
          {markalar.length === 0 ? (
            <p className="mt-3 text-[14px] font-semibold text-lp-muted">
              Bu ilçede listelenen doğrulanmış marka bulunmuyor.
            </p>
          ) : (
            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {markalar.map((marka) => {
                const markaAdi = kural32GuvenliMetin(marka.markaAdi);
                if (!markaAdi) return null;
                return (
                  <li key={marka.href}>
                    <Link
                      href={marka.href}
                      className="flex items-center justify-between rounded-xl border border-lp-border bg-lp-surface px-4 py-3 text-[14px] font-bold text-lp-text transition-colors hover:border-lp-primary/40 hover:text-lp-primary"
                    >
                      <span>{markaAdi}</span>
                      <span className="text-[12px] font-semibold text-lp-muted">
                        {marka.urunSayisi} ürün
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="mt-10">
          <h2 className="text-[22px] font-black text-lp-text">Mağazalar</h2>
          {ilce.magazalar.length === 0 ? (
            <p className="mt-3 text-[14px] font-semibold text-lp-muted">
              Bu ilçede listelenen mağaza bulunmuyor.
            </p>
          ) : (
            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ilce.magazalar.map((magaza) => {
                const magazaAdi = kural32GuvenliMetin(magaza.name) || magaza.slug;
                return (
                  <li key={magaza.slug}>
                    <Link
                      href={`/v/${magaza.slug}`}
                      className="block rounded-xl border border-lp-border bg-lp-surface px-4 py-3 text-[14px] font-bold text-lp-text transition-colors hover:border-lp-primary/40 hover:text-lp-primary"
                    >
                      {magazaAdi}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

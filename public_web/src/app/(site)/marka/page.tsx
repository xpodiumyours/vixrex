import type { Metadata } from "next";
import Link from "next/link";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { buildWebPageSpeakableJsonLd } from "@/lib/seoAeoFaq";
import { buildSiteUrl } from "@/lib/siteUrl";
import { getAktifUreticiMarkaOzetleri } from "@/lib/ureticiDijitalIzDizini";

export const revalidate = 900;

const SAYFA_YOLU = "/marka";
const SAYFA_BASLIGI = "Doğrulanmış Üretici Markalar ve Fiziksel Satış Noktaları";
const SAYFA_ACIKLAMASI =
  "Faturadan doğrulanmış ürün stoğu bulunan üretici markaları, açık sokak adresli fiziksel mağazaları ve ilçe dağılımlarını inceleyin.";

export const metadata: Metadata = {
  title: SAYFA_BASLIGI,
  description: SAYFA_ACIKLAMASI,
  alternates: { canonical: SAYFA_YOLU },
  openGraph: {
    type: "website",
    siteName: "Vixrex",
    locale: "tr_TR",
    title: SAYFA_BASLIGI,
    description: SAYFA_ACIKLAMASI,
    url: buildSiteUrl(SAYFA_YOLU),
  },
  twitter: {
    card: "summary",
    title: SAYFA_BASLIGI,
    description: SAYFA_ACIKLAMASI,
  },
};

export default async function UreticiMarkalarDiziniPage() {
  const markalar = await getAktifUreticiMarkaOzetleri();
  const sayfaUrl = buildSiteUrl(SAYFA_YOLU);
  const toplamMagaza = markalar.reduce((toplam, m) => toplam + m.magazaSayisi, 0);
  const toplamUrun = markalar.reduce((toplam, m) => toplam + m.urunSayisi, 0);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: buildSiteUrl("/") },
          { "@type": "ListItem", position: 2, name: "Keşfet", item: buildSiteUrl("/kesfet") },
          { "@type": "ListItem", position: 3, name: "Markalar", item: sayfaUrl },
        ],
      },
      buildWebPageSpeakableJsonLd({
        pageUrl: sayfaUrl,
        name: SAYFA_BASLIGI,
        description: SAYFA_ACIKLAMASI,
        speakableCssSelectors: ["h1", "#marka-dizin-ozeti"],
      }),
      {
        "@type": "CollectionPage",
        "@id": `${sayfaUrl}#collection`,
        url: sayfaUrl,
        name: SAYFA_BASLIGI,
        description: SAYFA_ACIKLAMASI,
        inLanguage: "tr-TR",
        mainEntity: { "@id": `${sayfaUrl}#itemlist` },
      },
      {
        "@type": "ItemList",
        "@id": `${sayfaUrl}#itemlist`,
        name: "Doğrulanmış Üretici Markalar",
        url: sayfaUrl,
        numberOfItems: markalar.length,
        itemListElement: markalar.map((marka, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: marka.markaAdi,
          url: buildSiteUrl(`/marka/${marka.markaSlug}`),
        })),
      },
    ],
  };

  return (
    <main className="min-w-0 overflow-x-hidden bg-[#050B1A] px-4 py-10 text-[#F7FBFF] sm:px-6 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(jsonLd) }}
      />
      <div className="mx-auto w-full max-w-[1200px] min-w-0">
        <nav
          aria-label="Sayfa yolu"
          className="flex flex-wrap items-center gap-1.5 text-[12px] font-black tracking-[1.4px] text-[#147DFF]"
        >
          <Link href="/" className="hover:text-[#57B7FF]">
            ANA SAYFA
          </Link>
          <span aria-hidden>/</span>
          <Link href="/kesfet" className="hover:text-[#57B7FF]">
            KEŞFET
          </Link>
          <span aria-hidden>/</span>
          <span className="text-[#D9E7FF]">MARKALAR</span>
        </nav>

        <section className="mt-4 rounded-2xl border border-[#294D88] bg-[#0B1730] p-6 shadow-lp-card sm:p-8">
          <span className="inline-flex items-center rounded-full border border-[#147DFF]/45 bg-[#102B59] px-3 py-1 text-[12px] font-bold text-[#57B7FF]">
            Doğrulanmış Üretici Marka Ağı
          </span>
          <h1 className="mt-3 text-[28px] font-black leading-tight text-[#F7FBFF] sm:text-[36px]">
            {SAYFA_BASLIGI}
          </h1>
          <p
            id="marka-dizin-ozeti"
            className="mt-3 max-w-[780px] text-[15px] leading-[1.6] text-[#D9E7FF] sm:text-[16px]"
          >
            {markalar.length > 0
              ? `${markalar.length} üretici markanın ${toplamMagaza} mağaza rafında yer alan ${toplamUrun} doğrulanmış ürünü açık sokak adresleriyle listeleniyor.`
              : "Henüz doğrulanmış üretici marka kaydı bulunmuyor."}
          </p>
        </section>

        {markalar.length === 0 ? (
          <p className="mt-10 rounded-2xl border border-[#294D88] bg-[#0B1730] px-5 py-8 text-[14px] font-semibold text-[#A9BBDA]">
            Üretici marka dizini, mağazalar fatura kanıtlı ürün yayınladıkça kendiliğinden dolar.
          </p>
        ) : (
          <ul className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {markalar.map((marka) => {
              const markaHref = `/marka/${encodeURIComponent(marka.markaSlug)}`;
              return (
                <li
                  key={marka.markaSlug}
                  className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#294D88] bg-[#0B1730] p-5"
                >
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="min-w-0 break-words text-[20px] font-black text-[#F7FBFF]">
                        <Link href={markaHref} className="hover:text-[#57B7FF]">
                          {marka.markaAdi}
                        </Link>
                      </h2>
                      <span className="shrink-0 rounded-full border border-[#147DFF]/45 bg-[#102B59] px-2.5 py-1 text-[11px] font-bold text-[#57B7FF]">
                        {marka.urunSayisi} ürün
                      </span>
                    </div>

                    <p className="mt-2 text-[13px] font-semibold text-[#A9BBDA]">
                      {marka.magazaSayisi} fiziksel mağaza · {marka.ilceSayisi} ilçe
                    </p>

                    {marka.ilceDagilimi.length > 0 ? (
                      <ul className="mt-4 flex flex-wrap gap-2">
                        {marka.ilceDagilimi.slice(0, 6).map((ilce) => (
                          <li key={ilce.ilceSlug}>
                            <Link
                              href={ilce.yerelHref}
                              className="inline-flex rounded-full border border-[#294D88] bg-[#112448] px-3 py-1 text-[12px] font-medium text-[#D9E7FF] transition-colors hover:border-[#147DFF] hover:text-[#57B7FF]"
                            >
                              {ilce.ilceAdi}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#294D88]/70 pt-4">
                    <Link
                      href={markaHref}
                      className="inline-flex flex-1 items-center justify-center rounded-xl bg-[#147DFF] px-4 py-2.5 text-[13px] font-black text-[#06152F] transition-colors hover:bg-[#57B7FF]"
                    >
                      Satış Noktalarını Gör
                    </Link>
                    {marka.resmiSiteUrl ? (
                      <a
                        href={marka.resmiSiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center rounded-xl border border-[#294D88] bg-[#08132D] px-3 py-2.5 text-[12px] font-bold text-[#D9E7FF] transition-colors hover:border-[#147DFF] hover:text-[#57B7FF]"
                      >
                        Resmî Site
                      </a>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}

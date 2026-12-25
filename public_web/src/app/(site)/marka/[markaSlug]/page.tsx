import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { buildOfficialGoogleMapsDirectionsUrl } from "@/lib/googleMapsUrls";
import { buildWebPageSpeakableJsonLd } from "@/lib/seoAeoFaq";
import { buildSiteUrl } from "@/lib/siteUrl";
import {
  getUreticiMarkaDetayi,
  type UreticiMarkaDetayi,
} from "@/lib/ureticiDijitalIzDizini";
import { UreticiKurumsalItibarBolumu } from "@/components/marka/UreticiKurumsalItibarBolumu";

export const revalidate = 900;

type Props = { params: Promise<{ markaSlug: string }> };

function markaSayfaBaslikAciklama(detay: UreticiMarkaDetayi) {
  const baslik = `${detay.markaAdi} Satış Noktaları ve Doğrulanmış Ürün Ağı`;
  const gercekler = detay.kurumsalItibar?.sayisalGercekler;
  const magazaSayisi = gercekler?.magazaSayisi ?? detay.magazaSayisi;
  const ilceSayisi = gercekler?.ilceSayisi ?? detay.ilceSayisi;
  const urunSayisi = gercekler?.urunSayisi ?? detay.urunSayisi;
  const ilceMetni = ilceSayisi > 0 ? `${ilceSayisi} ilçede ` : "";
  const varsayilanAciklama = `${detay.markaAdi} markasının ${ilceMetni}${magazaSayisi} fiziksel mağazada rafta hazır bulunan ${urunSayisi} doğrulanmış ürününü açık sokak adresleriyle inceleyin.`;
  const aciklama = detay.kurumsalItibar?.kurumsalOzet ?? varsayilanAciklama;
  return { baslik, aciklama };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { markaSlug } = await params;
  const detay = await getUreticiMarkaDetayi(markaSlug);
  if (!detay || detay.urunSayisi === 0) {
    notFound();
  }

  const { baslik, aciklama } = markaSayfaBaslikAciklama(detay);
  const yol = `/marka/${detay.markaSlug}`;
  const sayfaUrl = buildSiteUrl(yol);
  const gorselUrl =
    detay.urunGruplari[0]?.gorselUrl || buildSiteUrl("/icon-512.png");
  const inceSayfaMi = detay.magazaSayisi <= 1 && detay.urunSayisi <= 1;

  return {
    title: baslik,
    description: aciklama,
    robots: { index: !inceSayfaMi, follow: true },
    ...(inceSayfaMi ? {} : { alternates: { canonical: yol } }),
    openGraph: {
      type: "website",
      siteName: "Vixrex",
      locale: "tr_TR",
      title: baslik,
      description: aciklama,
      url: sayfaUrl,
      images: [{ url: gorselUrl, alt: baslik }],
    },
    twitter: {
      card: "summary_large_image",
      title: baslik,
      description: aciklama,
      images: [gorselUrl],
    },
  };
}

function markaJsonLdOlustur(detay: UreticiMarkaDetayi, sayfaUrl: string) {
  const { baslik, aciklama } = markaSayfaBaslikAciklama(detay);
  const brandId = `${sayfaUrl}#brand`;
  const orgId = `${sayfaUrl}#organization`;
  const listId = `${sayfaUrl}#itemlist`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Ana Sayfa",
            item: buildSiteUrl("/"),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Keşfet",
            item: buildSiteUrl("/kesfet"),
          },
          {
            "@type": "ListItem",
            position: 3,
            name: detay.markaAdi,
            item: sayfaUrl,
          },
        ],
      },
      {
        "@type": "Brand",
        "@id": brandId,
        ...(detay.kurumsalItibar?.schemaAlanlari.brand ?? {
          name: detay.markaAdi,
          url: sayfaUrl,
          ...(detay.resmiSiteUrl ? { sameAs: [detay.resmiSiteUrl] } : {}),
        }),
      },
      {
        "@type": "Organization",
        "@id": orgId,
        ...(detay.kurumsalItibar?.schemaAlanlari.organization ?? {
          name: detay.markaAdi,
          ...(detay.resmiSiteUrl
            ? { url: detay.resmiSiteUrl, sameAs: [detay.resmiSiteUrl] }
            : {}),
        }),
      },
      buildWebPageSpeakableJsonLd({
        pageUrl: sayfaUrl,
        name: baslik,
        description: aciklama,
        speakableCssSelectors: ["h1", "#marka-ag-ozeti"],
      }),
      {
        "@type": "CollectionPage",
        "@id": `${sayfaUrl}#collection`,
        url: sayfaUrl,
        name: baslik,
        description: aciklama,
        inLanguage: "tr-TR",
        about: { "@id": brandId },
        publisher: { "@id": orgId },
        mainEntity: { "@id": listId },
      },
      ...(detay.kurumsalItibar && detay.kurumsalItibar.sssMaddeleri.length > 0
        ? [
            {
              "@type": "FAQPage",
              "@id": `${sayfaUrl}#faq`,
              mainEntity: detay.kurumsalItibar.sssMaddeleri.map((madde) => ({
                "@type": "Question",
                name: madde.question,
                acceptedAnswer: {
                  "@type": "Answer",
                  text: madde.answer,
                },
              })),
            },
          ]
        : []),
      {
        "@type": "ItemList",
        "@id": listId,
        name: `${detay.markaAdi} Fiziksel Mağaza Ürünleri`,
        url: sayfaUrl,
        numberOfItems: detay.urunGruplari.length,
        itemListElement: detay.urunGruplari.map((grup, index) => {
          const ilkTeklif = grup.teklifler[0];
          return {
            "@type": "ListItem",
            position: index + 1,
            name: grup.urunAdi,
            url: buildSiteUrl(ilkTeklif.urunHref),
            image: grup.gorselUrl,
            item: {
              "@type": "Product",
              name: grup.urunAdi,
              image: grup.gorselUrl,
              url: buildSiteUrl(ilkTeklif.urunHref),
              brand: { "@id": brandId },
              offers: grup.teklifler.map((teklif) => ({
                "@type": "Offer",
                url: buildSiteUrl(teklif.urunHref),
                availability: teklif.raftaHazirMi
                  ? "https://schema.org/InStoreOnly"
                  : "https://schema.org/OutOfStock",
                ...(teklif.fiyat !== null
                  ? {
                      priceCurrency: "TRY",
                      price: teklif.fiyat.toFixed(2),
                    }
                  : {}),
                availableAtOrFrom: {
                  "@type": "Store",
                  name: teklif.magazaAdi,
                  url: buildSiteUrl(teklif.vitrinHref),
                  ...(teklif.acikAdres
                    ? {
                        address: {
                          "@type": "PostalAddress",
                          streetAddress: teklif.acikAdres,
                          ...(teklif.ilceAdi
                            ? { addressLocality: teklif.ilceAdi }
                            : {}),
                          ...(teklif.ilAdi
                            ? { addressRegion: teklif.ilAdi }
                            : {}),
                          addressCountry: "TR",
                        },
                      }
                    : {}),
                },
              })),
            },
          };
        }),
      },
    ],
  };
}

export default async function UreticiMarkaPage({ params }: Props) {
  const { markaSlug } = await params;
  const detay = await getUreticiMarkaDetayi(markaSlug);
  if (!detay || detay.urunSayisi === 0) {
    notFound();
  }

  const { baslik, aciklama } = markaSayfaBaslikAciklama(detay);
  const sayfaYolu = `/marka/${detay.markaSlug}`;
  const sayfaUrl = buildSiteUrl(sayfaYolu);
  const jsonLd = markaJsonLdOlustur(detay, sayfaUrl);

  return (
    <main className="min-w-0 overflow-x-hidden bg-lp-bg-editor px-4 py-10 text-lp-text sm:px-6 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(jsonLd) }}
      />
      <div className="mx-auto w-full max-w-[1200px] min-w-0">
        <nav
          aria-label="Sayfa yolu"
          className="flex flex-wrap items-center gap-1.5 text-[12px] font-black tracking-[1.4px] text-lp-primary"
        >
          <Link href="/" className="hover:text-lp-secondary">
            ANA SAYFA
          </Link>
          <span aria-hidden>/</span>
          <Link href="/kesfet" className="hover:text-lp-secondary">
            KEŞFET
          </Link>
          <span aria-hidden>/</span>
          <span className="text-lp-text-alt">
            {detay.markaAdi.toLocaleUpperCase("tr-TR")}
          </span>
        </nav>

        <section className="mt-4 rounded-2xl border border-lp-border bg-lp-surface p-6 shadow-lp-card sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center rounded-full border border-lp-primary/45 bg-lp-turquoise-surface px-3 py-1 text-[12px] font-bold text-lp-secondary">
                Doğrulanmış Üretici ve Satış Noktaları Ağı
              </span>
              <h1 className="mt-3 break-words text-[28px] font-black leading-tight text-lp-text sm:text-[36px]">
                {baslik}
              </h1>
              <p
                id="marka-ag-ozeti"
                className="mt-3 max-w-[780px] text-[15px] leading-[1.6] text-lp-text-alt sm:text-[16px]"
              >
                {aciklama}
              </p>
            </div>

            {detay.resmiSiteUrl ? (
              <a
                href={detay.resmiSiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-lp-primary px-5 py-3 text-[13px] font-black text-lp-on-primary transition-transform hover:-translate-y-0.5"
              >
                Üretici Resmî Web Sitesi
              </a>
            ) : null}
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-lp-border bg-lp-surface-soft px-4 py-3.5">
              <dt className="text-[12px] font-bold uppercase tracking-[1px] text-lp-muted">
                Fiziksel Satış Noktası
              </dt>
              <dd className="mt-1 text-[26px] font-black text-lp-text">
                {detay.magazaSayisi}
              </dd>
            </div>
            <div className="rounded-xl border border-lp-border bg-lp-surface-soft px-4 py-3.5">
              <dt className="text-[12px] font-bold uppercase tracking-[1px] text-lp-muted">
                İlçe Kapsamı
              </dt>
              <dd className="mt-1 text-[26px] font-black text-lp-text">
                {detay.ilceSayisi}
              </dd>
            </div>
            <div className="rounded-xl border border-lp-border bg-lp-surface-soft px-4 py-3.5">
              <dt className="text-[12px] font-bold uppercase tracking-[1px] text-lp-muted">
                Doğrulanmış Raf Ürünü
              </dt>
              <dd className="mt-1 text-[26px] font-black text-lp-text">
                {detay.urunSayisi}
              </dd>
            </div>
          </dl>
        </section>

        {detay.kurumsalItibar ? (
          <UreticiKurumsalItibarBolumu
            markaAdi={detay.markaAdi}
            itibar={detay.kurumsalItibar}
          />
        ) : null}

        <section
          aria-labelledby="satis-noktalari-baslik"
          className="mt-10 rounded-2xl border border-lp-border bg-lp-surface p-6 sm:p-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="satis-noktalari-baslik"
              className="text-[22px] font-black text-lp-text"
            >
              İlçe Bazlı Fiziksel Satış Noktaları Ağı
            </h2>
            <span className="text-[13px] font-semibold text-lp-muted">
              Yalnız gerçek fiziksel mağaza rafları
            </span>
          </div>

          {detay.ilceDagilimi.length > 0 ? (
            <ul className="mt-4 flex flex-wrap gap-2.5">
              {detay.ilceDagilimi.map((ilce) => (
                <li key={ilce.ilceSlug}>
                  <Link
                    href={ilce.yerelHref}
                    className="inline-flex items-center gap-2 rounded-full border border-lp-border bg-lp-surface-soft px-3.5 py-2 text-[13px] font-bold text-lp-text-alt transition-colors hover:border-lp-primary hover:text-lp-secondary"
                  >
                    <span>
                      {ilce.ilAdi
                        ? `${ilce.ilceAdi}, ${ilce.ilAdi}`
                        : ilce.ilceAdi}
                    </span>
                    <span className="text-[12px] font-semibold text-lp-muted">
                      {ilce.magazaSayisi} mağaza · {ilce.urunSayisi} ürün
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}

          <ul className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {detay.satisNoktalari.map((magaza) => (
              <li
                key={magaza.storeId}
                className="flex min-w-0 flex-col justify-between rounded-xl border border-lp-border bg-lp-bg-light p-5"
              >
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="min-w-0 break-words text-[18px] font-black text-lp-text">
                      <Link
                        href={magaza.vitrinHref}
                        className="hover:text-lp-secondary"
                      >
                        {magaza.magazaAdi}
                      </Link>
                    </h3>
                    <span className="shrink-0 rounded-full border border-lp-mint/40 bg-lp-mint/15 px-2.5 py-1 text-[11px] font-bold text-lp-mint">
                      {magaza.urunSayisi} ürün
                    </span>
                  </div>

                  {magaza.acikAdres ? (
                    <div className="mt-2">
                      <p className="break-words text-[13px] leading-[1.5] text-lp-text-alt">
                        {magaza.acikAdres}
                      </p>
                      {(() => {
                        const yolTarifiUrl = buildOfficialGoogleMapsDirectionsUrl({
                          destination: magaza.acikAdres,
                        });
                        if (!yolTarifiUrl) return null;
                        return (
                          <a
                            href={yolTarifiUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-bold text-lp-secondary hover:underline"
                          >
                            Yol Tarifi
                          </a>
                        );
                      })()}
                    </div>
                  ) : null}

                  {magaza.yerelHref && magaza.ilceAdi ? (
                    <p className="mt-2 text-[12px] font-semibold text-lp-secondary">
                      <Link href={magaza.yerelHref} className="hover:underline">
                        {magaza.ilAdi
                          ? `${magaza.ilceAdi}, ${magaza.ilAdi}`
                          : magaza.ilceAdi}{" "}
                        {detay.markaAdi} listesi
                      </Link>
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 pt-3 border-t border-lp-border/60">
                  <Link
                    href={magaza.vitrinHref}
                    className="inline-flex w-full items-center justify-center rounded-lg bg-lp-primary px-4 py-2.5 text-[13px] font-black text-lp-on-primary transition-colors hover:bg-lp-secondary"
                  >
                    Mağaza Vitrinini İncele
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="urun-agi-baslik"
          className="mt-10 rounded-2xl border border-lp-border bg-lp-surface p-6 sm:p-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="urun-agi-baslik"
              className="text-[22px] font-black text-lp-text"
            >
              Fiziksel Raflardaki Doğrulanmış Ürün Ağı
            </h2>
            <p className="text-[13px] font-semibold text-lp-muted">
              Mağazada sıcak satış · Ön ödeme veya kargo yoktur
            </p>
          </div>

          <ul className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            {detay.urunGruplari.map((grup) => (
              <li
                key={grup.anahtar}
                className="flex min-w-0 flex-col rounded-xl border border-lp-border bg-lp-bg-light p-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <div className="shrink-0 overflow-hidden rounded-xl border border-lp-border/60 bg-lp-surface p-2 sm:w-36">
                    <Image
                      src={grup.gorselUrl}
                      alt={grup.urunAdi}
                      width={288}
                      height={216}
                      loading="lazy"
                      sizes="(max-width: 640px) 100vw, 144px"
                      className="h-36 w-full object-contain sm:h-28"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words text-[18px] font-black leading-snug text-lp-text">
                      {grup.urunAdi}
                    </h3>
                    {grup.fiyatAraligiYazisi ? (
                      <p className="mt-1.5 text-[15px] font-black text-lp-secondary">
                        {grup.fiyatAraligiYazisi}
                      </p>
                    ) : null}
                    <p className="mt-1 text-[12px] font-semibold text-lp-muted">
                      {grup.teklifler.length} fiziksel satış noktasında kayıtlı
                    </p>
                  </div>
                </div>

                <ul className="mt-4 space-y-2.5 border-t border-lp-border/70 pt-4">
                  {grup.teklifler.map((teklif) => (
                    <li
                      key={teklif.urunId}
                      className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-lp-border/80 bg-lp-surface-soft px-3.5 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          href={teklif.urunHref}
                          className="block truncate text-[14px] font-black text-lp-text hover:text-lp-secondary"
                        >
                          {teklif.magazaAdi}
                        </Link>
                        {teklif.acikAdres ? (
                          <p className="mt-0.5 break-words text-[12px] text-lp-muted">
                            {teklif.acikAdres}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span
                          className={
                            teklif.raftaHazirMi
                              ? "rounded-full border border-lp-mint/40 bg-lp-mint/15 px-2.5 py-0.5 text-[11px] font-bold text-lp-mint"
                              : "rounded-full border border-lp-border bg-lp-surface px-2.5 py-0.5 text-[11px] font-bold text-lp-muted"
                          }
                        >
                          {teklif.durumEtiketi}
                        </span>
                        <div className="flex items-center gap-2">
                          {teklif.fiyatYazisi ? (
                            <span className="text-[14px] font-black text-lp-text">
                              {teklif.fiyatYazisi}
                            </span>
                          ) : null}
                          <Link
                            href={teklif.urunHref}
                            className="rounded-lg bg-lp-primary px-3 py-1.5 text-[12px] font-black text-lp-on-primary transition-colors hover:bg-lp-secondary"
                          >
                            Ürüne Git
                          </Link>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

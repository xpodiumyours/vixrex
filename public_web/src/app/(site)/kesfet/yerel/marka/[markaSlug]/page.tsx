import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Brand, ItemList, WithContext } from "schema-dts";
import { getYerelMarkaDetayi } from "@/lib/yerelMarkaDizini";
import { buildSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";

export const revalidate = 3600;

interface PageProps {
  params: Promise<{ markaSlug: string }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { markaSlug } = await props.params;
  const marka = await getYerelMarkaDetayi(markaSlug);
  if (!marka) return { robots: { index: false, follow: false } };

  const indekslenebilir = marka.magazaSayisi >= 2 || marka.urunSayisi >= 2;
  const title = `${marka.markaAdi} Fiziksel Satış Noktaları ve Dijital Mağaza Ağı | Vixrex`;
  const description = `${marka.markaAdi} ürünlerini ${marka.ilceSayisi} ilçede ${marka.magazaSayisi} fiziksel esnaf mağazasında yerinde görerek inceleyin, 2 saat rafta ayırtın ve yol tarifi alın.`;

  return {
    title,
    description,
    alternates: { canonical: marka.href },
    robots: { index: indekslenebilir, follow: true },
  };
}

export default async function YerelMarkaItibarPage(props: PageProps) {
  const { markaSlug } = await props.params;
  const marka = await getYerelMarkaDetayi(markaSlug);
  if (!marka) notFound();

  const pageUrl = buildSiteUrl(marka.href);
  const brandJsonLd: WithContext<Brand> = {
    "@context": "https://schema.org",
    "@type": "Brand",
    "@id": `${pageUrl}#brand`,
    name: marka.markaAdi,
    url: pageUrl,
  };
  const listJsonLd: WithContext<ItemList> = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${marka.markaAdi} Fiziksel Mağaza ve İlçe Satış Noktaları`,
    numberOfItems: marka.magazalar.length,
    itemListElement: marka.magazalar.map((magaza, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: magaza.name,
      url: buildSiteUrl(`/v/${magaza.slug}`),
    })),
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 text-lp-text sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(brandJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(listJsonLd) }}
      />

      <nav aria-label="Gezinme izi" className="text-xs font-semibold text-lp-text-alt">
        <Link href="/kesfet" className="hover:text-white">
          Keşfet
        </Link>
        {" / "}
        <Link href="/kesfet/yerel" className="hover:text-white">
          Yerel Marka ve İlçe Rehberi
        </Link>
        {" / "}
        <span className="text-lp-text">{marka.markaAdi}</span>
      </nav>

      <section className="mt-4 rounded-3xl border border-white/10 bg-lp-surface p-6 sm:p-8">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-sky-300">
          Canlı Fiziksel Perakende ve Dijital İtibar Ağı
        </p>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-lp-text sm:text-4xl">
          {marka.markaAdi} hangi fiziksel mağazalarda rafta hazır?
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-lp-text-alt sm:text-base">
          {marka.markaAdi} ürünleri şu anda{" "}
          <strong className="text-lp-text">{marka.ilSayisi || 1} il</strong> ve{" "}
          <strong className="text-lp-text">{marka.ilceSayisi} ilçede</strong>{" "}
          toplam <strong className="text-lp-text">{marka.magazaSayisi} doğrulanmış fiziksel mağazada</strong>{" "}
          ve <strong className="text-lp-text">{marka.urunSayisi} yayındaki üründe</strong>{" "}
          açık sokak adresi, resmî harita yol tarifi ve 2 saat rafta ayırtma seçeneğiyle sunulmaktadır.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs text-lp-text-alt">Fiziksel Mağaza</p>
            <p className="mt-1 text-2xl font-black tabular-nums text-lp-text">{marka.magazaSayisi}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs text-lp-text-alt">Aktif İlçe Ağı</p>
            <p className="mt-1 text-2xl font-black tabular-nums text-lp-text">{marka.ilceSayisi}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs text-lp-text-alt">Yayındaki Ürün</p>
            <p className="mt-1 text-2xl font-black tabular-nums text-lp-text">{marka.urunSayisi}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs text-lp-text-alt">Barkod Doğrulanmış</p>
            <p className="mt-1 text-2xl font-black tabular-nums text-lp-primary">
              {marka.barkodDogrulanmisUrunSayisi}
            </p>
          </div>
        </div>
      </section>

      <section className="mt-8 space-y-4">
        <h2 className="text-xl font-extrabold text-lp-text">
          İlçe Bazında {marka.markaAdi} Satış Noktaları
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {marka.ilceBaglantilari.map((ilce) => (
            <Link
              key={`${ilce.ilceSlug}-${ilce.markaSlug}`}
              href={ilce.href}
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-lp-surface px-5 py-4 transition hover:border-lp-primary/50"
            >
              <div>
                <p className="text-sm font-extrabold text-lp-text">
                  {ilce.ilceAdi} {marka.markaAdi} Mağazaları
                </p>
                <p className="mt-0.5 text-xs text-lp-text-alt">
                  Açık adres, yol tarifi ve 2 saat rafta ayırtma
                </p>
              </div>
              <span className="rounded-xl bg-lp-primary/15 px-2.5 py-1 text-xs font-black tabular-nums text-sky-200">
                {ilce.urunSayisi} ürün
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-8 space-y-4">
        <h2 className="text-xl font-extrabold text-lp-text">
          {marka.markaAdi} Satan Doğrulanmış Esnaf Mağazaları
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {marka.magazalar.map((magaza) => (
            <Link
              key={magaza.slug}
              href={`/v/${magaza.slug}`}
              className="rounded-2xl border border-white/10 bg-lp-surface p-5 transition hover:border-lp-primary/50"
            >
              <p className="text-base font-extrabold text-lp-text">{magaza.name}</p>
              {magaza.ilceAdi ? (
                <p className="mt-1 text-xs text-lp-text-alt">
                  {[magaza.ilceAdi, magaza.ilAdi].filter(Boolean).join(", ")}
                </p>
              ) : null}
              <p className="mt-3 text-xs font-bold text-sky-300">
                Mağaza vitrinini ve yol tarifini aç →
              </p>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}

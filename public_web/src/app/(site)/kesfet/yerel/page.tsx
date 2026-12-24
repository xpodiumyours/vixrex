import type { Metadata } from "next";
import Link from "next/link";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { buildSiteUrl } from "@/lib/siteUrl";
import { kural32GuvenliMetin } from "@/lib/productCardPresentation";
import { getAktifMarkaDijitalItibarOzetleri, getAktifYerelIlceOzetleri } from "@/lib/yerelMarkaDizini";

export const revalidate = 900;

const SAYFA_YOLU = "/kesfet/yerel";
const SAYFA_BASLIGI = "Yerel Rehber — doğrulanmış mağaza stokları";
const SAYFA_ACIKLAMASI =
  "Doğrulanmış ürün stoğu bulunan ilçeleri, markaları ve fiziksel mağazaları keşfedin. Mahallenizdeki esnafın gerçek raf stokları tek sayfada.";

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
    url: SAYFA_YOLU,
  },
  twitter: {
    card: "summary",
    title: SAYFA_BASLIGI,
    description: SAYFA_ACIKLAMASI,
  },
};

export default async function YerelRehberPage() {
  const [ilceler, markalar] = await Promise.all([
    getAktifYerelIlceOzetleri(),
    getAktifMarkaDijitalItibarOzetleri(),
  ]);
  const sayfaUrl = buildSiteUrl(SAYFA_YOLU);
  const toplamMagaza = ilceler.reduce((toplam, ilce) => toplam + ilce.magazaSayisi, 0);
  const toplamUrun = ilceler.reduce((toplam, ilce) => toplam + ilce.urunSayisi, 0);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: buildSiteUrl("/") },
          { "@type": "ListItem", position: 2, name: "Keşfet", item: buildSiteUrl("/kesfet") },
          { "@type": "ListItem", position: 3, name: "Yerel Rehber", item: sayfaUrl },
        ],
      },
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
        name: "Doğrulanmış yerel stok bulunan ilçeler",
        url: sayfaUrl,
        numberOfItems: ilceler.length,
        itemListElement: ilceler.map((ilce, index) => {
          const ilceAdi = kural32GuvenliMetin(ilce.ilceAdi);
          const ilAdi = kural32GuvenliMetin(ilce.ilAdi);
          return {
            "@type": "ListItem",
            position: index + 1,
            name: ilAdi ? `${ilceAdi}, ${ilAdi}` : ilceAdi,
            url: buildSiteUrl(`${SAYFA_YOLU}/${ilce.ilceSlug}`),
          };
        }),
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
          <Link href="/">ANA SAYFA</Link> / <Link href="/kesfet">KEŞFET</Link> / YEREL REHBER
        </nav>
        <h1 className="mt-3 text-[32px] font-black leading-tight text-lp-text md:text-[38px]">
          Yerel Rehber
        </h1>
        <p className="mt-3 max-w-[720px] text-[16px] leading-[1.5] text-lp-text-alt">
          Doğrulanmış ürün stoğu bulunan ilçeleri, markaları ve fiziksel esnaf
          mağazalarını tek yerde keşfedin. Ürünleri dükkânda yerinde inceleyip
          teslim alabilir veya mağaza sayfasından mağazada yerinde incelemek üzere rafta ayırtabilirsiniz.
        </p>

        <aside
          id="yerel-rehber-ozeti"
          aria-label="Yerel rehber özeti"
          className="mt-5 rounded-2xl border border-lp-border bg-lp-surface-soft/80 p-5 shadow-lp-card"
        >
          <p className="text-[12px] font-black uppercase tracking-[1.2px] text-lp-secondary">
            Yerel Stok Özeti
          </p>
          <p className="mt-2 text-[15px] leading-[1.6] text-lp-text-alt">
            {ilceler.length > 0
              ? `${ilceler.length} ilçede ${toplamMagaza} fiziksel mağaza ve ${toplamUrun} doğrulanmış ürün rafı listeleniyor.`
              : "Henüz doğrulanmış yerel stok bulunmuyor."}
          </p>
        </aside>

        {markalar.length > 0 ? (
          <section className="mt-10" aria-label="Doğrulanmış üretici markalar">
            <h2 className="text-[22px] font-black text-lp-text">
              Doğrulanmış Markalar ve Fiziksel Mağaza İtibarı
            </h2>
            <p className="mt-1.5 text-[14px] text-lp-muted">
              Markaların hangi il ve ilçelerde kaç doğrulanmış esnaf mağazasında yer aldığını ve 5 katmanlı dijital görünürlük katkısını canlı inceleyin.
            </p>
            <ul className="mt-4 flex flex-wrap gap-2.5">
              {markalar.slice(0, 24).map((marka) => {
                const markaAdi = kural32GuvenliMetin(marka.markaAdi);
                if (!markaAdi) return null;
                return (
                  <li key={marka.markaSlug}>
                    <Link
                      href={marka.href}
                      className="inline-flex items-center gap-2 rounded-full border border-lp-border bg-lp-surface px-4 py-2 text-[13px] font-bold text-lp-text transition hover:border-lp-primary hover:text-lp-primary"
                    >
                      <span>{markaAdi}</span>
                      <span className="text-[11px] font-semibold text-lp-muted">
                        {marka.magazaSayisi} mağaza · {marka.ilceSayisi} ilçe
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {ilceler.length === 0 ? (
          <p className="mt-10 rounded-2xl border border-lp-border bg-lp-surface px-5 py-8 text-[14px] font-semibold text-lp-muted">
            Yerel rehber, mağazalar ürün yayınladıkça kendiliğinden dolar.
          </p>
        ) : (
          <ul className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {ilceler.map((ilce) => {
              const ilceAdi = kural32GuvenliMetin(ilce.ilceAdi);
              const ilAdi = kural32GuvenliMetin(ilce.ilAdi);
              const ilceUrl = `${SAYFA_YOLU}/${ilce.ilceSlug}`;
              return (
                <li
                  key={ilce.ilceSlug}
                  className="rounded-2xl border border-lp-border bg-lp-surface p-5"
                >
                  <h2 className="text-[20px] font-black text-lp-text">
                    <Link href={ilceUrl} className="hover:text-lp-primary">
                      {ilAdi ? `${ilceAdi}, ${ilAdi}` : ilceAdi}
                    </Link>
                  </h2>
                  <p className="mt-1 text-[13px] font-semibold text-lp-muted">
                    {ilce.magazaSayisi} mağaza · {ilce.markaSayisi} marka ·{" "}
                    {ilce.urunSayisi} doğrulanmış ürün
                  </p>
                  {ilce.oneCikanMarkalar.length > 0 ? (
                    <ul className="mt-4 flex flex-wrap gap-2">
                      {ilce.oneCikanMarkalar.map((marka) => {
                        const markaAdi = kural32GuvenliMetin(marka.markaAdi);
                        if (!markaAdi) return null;
                        return (
                          <li key={marka.href}>
                            <Link
                              href={marka.href}
                              className="rounded-full border border-lp-border bg-lp-bg-editor px-3 py-1.5 text-[12px] font-medium text-lp-muted transition-colors hover:border-lp-primary/40 hover:text-lp-primary"
                            >
                              {markaAdi}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                  <Link
                    href={ilceUrl}
                    className="mt-5 inline-flex rounded-xl bg-lp-primary px-4 py-2.5 text-[13px] font-black text-lp-on-primary transition-transform hover:-translate-y-0.5"
                  >
                    İlçeyi İncele
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  buildStoreGoogleMapsUrl,
  getCachedPublicStoreRow,
  isStoreMandatorySixStepsReady,
} from "@/lib/vitrinStorefrontBundle";
import { VitrinSubpageHeader } from "@/components/VitrinSubpageHeader";
import { buildFaqPageJsonLd, type AeoFaqItem } from "@/lib/seoAeoFaq";
import { buildSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { literalKacislariMetneDonustur } from "@/lib/sanitize";
import { normalizeAddressDisplay } from "@/lib/vitrinCopy";
import { safeParseJson } from "@/lib/products";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { kural32GuvenliMetin } from "@/lib/productCardPresentation";

export const revalidate = 300;

interface PageProps {
  params: Promise<{ slug: string }>;
}

function ayiklaOzelSss(raw: unknown): AeoFaqItem[] {
  return safeParseJson<{ question?: string; answer?: string }>(raw)
    .map((item) => {
      const question = kural32GuvenliMetin(literalKacislariMetneDonustur(String(item?.question || ""))).trim();
      const answer = kural32GuvenliMetin(literalKacislariMetneDonustur(String(item?.answer || ""))).trim();
      return question.length >= 6 && answer.length >= 10 ? { question, answer } : null;
    })
    .filter((v): v is AeoFaqItem => Boolean(v));
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { slug } = await props.params;
  const store = await getCachedPublicStoreRow(slug);
  if (!store) return { robots: { index: false, follow: false } };

  const storeRec = store as unknown as Record<string, unknown>;
  const ozelSorular = ayiklaOzelSss(storeRec.faq_items);
  const indekslenebilir =
    store.is_demo !== true &&
    !isTestOrDenemeStore(store) &&
    isStoreMandatorySixStepsReady(storeRec) &&
    ozelSorular.length > 0;

  const konum = [store.district_name, store.province_name].filter(Boolean).join(", ");
  const title = konum
    ? `${store.name} Sıkça Sorulan Sorular — ${konum} | Vixrex`
    : `${store.name} Sıkça Sorulan Sorular | Vixrex`;
  const description =
    ozelSorular[0]?.answer.slice(0, 155) ||
    `${store.name} mağaza ziyareti, 2 saat rafta ayırtma, stok durumu ve yol tarifi hakkında sıkça sorulan sorular.`;

  return {
    title,
    description,
    alternates: { canonical: `/v/${store.slug}/sss` },
    robots: { index: indekslenebilir, follow: true },
  };
}

export default async function StoreFaqPage(props: PageProps) {
  const { slug } = await props.params;
  const store = await getCachedPublicStoreRow(slug);
  if (!store) notFound();

  const storeRec = store as unknown as Record<string, unknown>;
  const displayAddress = normalizeAddressDisplay(store.address);
  const ozelSorular = ayiklaOzelSss(storeRec.faq_items);
  const gorunenSorular: AeoFaqItem[] =
    ozelSorular.length > 0
      ? ozelSorular
      : [
          {
            question: `${store.name} mağazasında ürünleri yerinde görüp satın alabilir miyim?`,
            answer: displayAddress
              ? `Evet. ${store.name}, ${displayAddress} adresindeki fiziksel mağazasında yerinde görerek alışveriş imkânı sunar; beğendiğiniz ürünü 2 saat rafta ayırtabilirsiniz.`
              : `Evet. ${store.name} fiziksel mağazasında ürünleri yerinde inceleyebilir ve 2 saat rafta ayırtma özelliğini kullanabilirsiniz.`,
          },
          {
            question: `${store.name} ürünlerinde kargo veya internetten kartla ödeme var mı?`,
            answer:
              "Hayır. Kargo ve internet üzerinden ödeme alınmaz; ürünler mağaza rafında 2 saatliğine adınıza ayrılır ve alışveriş mağazada yüz yüze tamamlanır.",
          },
        ];

  const mapsUrl = buildStoreGoogleMapsUrl({ ...store, address: displayAddress });
  const pageUrl = buildSiteUrl(`/v/${store.slug}/sss`);
  const faqJsonLd = {
    "@context": "https://schema.org",
    ...buildFaqPageJsonLd({
      pageUrl,
      pageName: `${store.name} Sıkça Sorulan Sorular`,
      items: gorunenSorular,
    }),
  };

  return (
    <main className="min-h-screen bg-lp-bg-editor px-4 py-8 text-lp-text sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(faqJsonLd) }}
      />
      <div className="mx-auto max-w-4xl space-y-6">
        <VitrinSubpageHeader
          storeName={store.name}
          storeSlug={store.slug}
          storeLogoUrl={store.logo_url}
          sectionLabel="Sıkça Sorulan Sorular"
          secondaryHref={`/v/${store.slug}`}
          secondaryLabel="Mağaza Vitrini"
        />

        <section className="rounded-3xl border border-white/10 bg-lp-surface p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-300">
            Mağaza Soru ve Yanıtları
          </p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-lp-text sm:text-3xl">
            {store.name} Sıkça Sorulan Sorular
          </h1>
          <div className="mt-6 space-y-4">
            {gorunenSorular.map((item, idx) => (
              <article
                key={`faq-${idx}`}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
              >
                <h2 className="text-base font-extrabold text-lp-text">{item.question}</h2>
                <p className="mt-2 text-sm leading-relaxed text-lp-text-alt">{item.answer}</p>
              </article>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            {mapsUrl ? (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-xl bg-lp-primary px-4 py-2.5 text-xs font-extrabold text-white transition hover:opacity-95"
              >
                Google Haritalar Yol Tarifi
              </a>
            ) : null}
            <Link
              href={`/v/${store.slug}/hakkimizda`}
              className="inline-flex items-center rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-bold text-lp-text-alt transition hover:text-white"
            >
              Kurumsal Hakkımızda
            </Link>
            <Link
              href={`/v/${store.slug}`}
              className="inline-flex items-center rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-bold text-lp-text-alt transition hover:text-white"
            >
              Ürün Vitrini
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

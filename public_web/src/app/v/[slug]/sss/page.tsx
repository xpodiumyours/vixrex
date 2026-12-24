import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { buildSiteUrl, getSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { VitrinSubpageHeader } from "@/components/VitrinSubpageHeader";
import { combineUniqueAddressParts } from "@/lib/vitrinCopy";
import { kural32GuvenliMetin, kural32TemizKonumMetni } from "@/lib/productCardPresentation";
import { normalizeExternalUrl, safeParseJson } from "@/lib/products";
import { literalKacislariMetneDonustur } from "@/lib/sanitize";
import { resolveWeekMap, formatWeekLines } from "@/lib/workingHours";
import { buildFaqPageJsonLd, buildWebPageSpeakableJsonLd, type AeoFaqItem } from "@/lib/seoAeoFaq";
import { kurumsalRobotsMeta, magazaOzelSssDoluMu, vitrinSayfasiIndekslenebilirMi } from "@/lib/yerelKanit";

export const revalidate = 900;

interface PageProps {
  params: Promise<{ slug: string }>;
}

interface StoreFaqRow {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  shelf_image_url: string | null;
  is_demo: boolean | null;
  whatsapp: string | null;
  address: string | null;
  neighborhood_name: string | null;
  district_name: string | null;
  province_name: string | null;
  latitude: number | null;
  longitude: number | null;
  google_business_link: string | null;
  working_hours: string | null;
  kategori: string | null;
  business_type: string | null;
  faq_items: unknown;
}

async function _getFaqPageData(slug: string) {
  const { data: store, error } = await supabase
    .from("stores")
    .select(
      "id, slug, name, logo_url, shelf_image_url, is_demo, whatsapp, address, neighborhood_name, district_name, province_name, latitude, longitude, google_business_link, working_hours, kategori, business_type, faq_items",
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle<StoreFaqRow>();

  if (error || !store) return null;
  return { store };
}

const getFaqPageData = (slug: string) =>
  unstable_cache(() => _getFaqPageData(slug), [`store-faq-${slug}`], {
    tags: [`store-${slug}`],
    revalidate: 900,
  })();

function magazaSssListesiUret(store: StoreFaqRow): AeoFaqItem[] {
  const ozelSorular = safeParseJson<{ question?: string; answer?: string }>(store.faq_items)
    .map((item) => ({
      question: kural32GuvenliMetin(literalKacislariMetneDonustur(String(item.question || ""))),
      answer: kural32GuvenliMetin(literalKacislariMetneDonustur(String(item.answer || ""))),
    }))
    .filter((item) => item.question.length >= 5 && item.answer.length >= 5);

  if (ozelSorular.length > 0) {
    return ozelSorular;
  }

  const magazaAdi = kural32GuvenliMetin(store.name) || "Mağaza";
  const mahalle = kural32TemizKonumMetni(store.neighborhood_name) || "";
  const ilce = kural32TemizKonumMetni(store.district_name) || "";
  const il = kural32TemizKonumMetni(store.province_name) || "";
  const sokak = kural32TemizKonumMetni(store.address) || "";
  const acikAdres = combineUniqueAddressParts(mahalle, sokak, ilce, il);
  const hafta = resolveWeekMap(null, store.working_hours);
  const saatSatirlari = hafta
    ? formatWeekLines(hafta)
        .filter((g) => g.hours !== "Kapalı")
        .map((g) => `${g.day}: ${g.hours}`)
        .join(", ")
    : "";

  const turetlenler: AeoFaqItem[] = [];
  if (acikAdres) {
    turetlenler.push({
      question: `${magazaAdi} açık adresi nedir ve mağazaya nasıl gidilir?`,
      answer: `${magazaAdi}, ${acikAdres} adresinde hizmet vermektedir. Vitrin ve ürün kartlarındaki Google Haritalar yol tarifi bağlantısıyla doğrudan kapıya navigasyon açabilirsiniz.`,
    });
  }
  turetlenler.push({
    question: `${magazaAdi} ürünlerinde kargo veya online ödeme var mı?`,
    answer: `Hayır, ${magazaAdi} fiziksel mağaza satışı yapar; kargo ve online ödeme bulunmaz. Ürünleri mağazada yerinde görüp deneyerek doğrudan dükkândan teslim alabilirsiniz.`,
  });
  turetlenler.push({
    question: `${magazaAdi} vitrinindeki bir ürünü gelmeden önce rafta ayırtabilir miyim?`,
    answer: `Evet. Stokta görünen ürün kartlarında 2 Saat Rafta Ayırt seçeneğini kullanabilir veya ürün bağlantısıyla doğrudan mağaza WhatsApp hattından teyit isteyebilirsiniz.`,
  });
  if (saatSatirlari) {
    turetlenler.push({
      question: `${magazaAdi} hangi gün ve saatlerde açıktır?`,
      answer: `${magazaAdi} çalışma saatleri: ${saatSatirlari}. Resmi tatil veya özel gün değişiklikleri için gelmeden önce WhatsApp üzerinden bilgi alabilirsiniz.`,
    });
  }
  return turetlenler;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { slug } = await props.params;
  const data = await getFaqPageData(slug);
  if (!data) return { robots: { index: false, follow: false } };

  const { store } = data;
  const magazaAdi = kural32GuvenliMetin(store.name) || "Mağaza";
  const ilce = kural32TemizKonumMetni(store.district_name) || "";
  const il = kural32TemizKonumMetni(store.province_name) || "";
  const konum = combineUniqueAddressParts(ilce, il);
  const title = konum
    ? `${magazaAdi} Sıkça Sorulan Sorular | ${konum} - Vixrex`
    : `${magazaAdi} Sıkça Sorulan Sorular - Vixrex`;
  const description = `${magazaAdi}${konum ? ` (${konum})` : ""} açık mağaza adresi, çalışma saatleri, 2 saat rafta ayırtma ve mağazada yerinde inceleme hakkında sıkça sorulan sorular.`;
  const canonicalPath = `/v/${store.slug}/sss`;
  const indekslenebilir = vitrinSayfasiIndekslenebilirMi(store) && magazaOzelSssDoluMu(store);

  return {
    title,
    description: description.slice(0, 160),
    robots: kurumsalRobotsMeta(indekslenebilir),
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "website",
      siteName: "Vixrex",
      locale: "tr_TR",
      title,
      description: description.slice(0, 160),
      url: buildSiteUrl(canonicalPath),
    },
  };
}

export default async function StoreFaqPage(props: PageProps) {
  const { slug } = await props.params;
  const data = await getFaqPageData(slug);
  if (!data) notFound();

  const { store } = data;
  const faqItems = magazaSssListesiUret(store);
  if (faqItems.length === 0) notFound();

  const siteUrl = getSiteUrl();
  const magazaAdi = kural32GuvenliMetin(store.name) || "Mağaza";
  const mahalle = kural32TemizKonumMetni(store.neighborhood_name) || "";
  const ilce = kural32TemizKonumMetni(store.district_name) || "";
  const il = kural32TemizKonumMetni(store.province_name) || "";
  const sokak = kural32TemizKonumMetni(store.address) || "";
  const acikAdres = combineUniqueAddressParts(mahalle, sokak, ilce, il) || "";
  const storeUrl = buildSiteUrl(`/v/${store.slug}`);
  const pageUrl = buildSiteUrl(`/v/${store.slug}/sss`);

  const mapsUrl =
    normalizeExternalUrl(store.google_business_link) ||
    (acikAdres
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(acikAdres)}`
      : null);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: siteUrl },
          { "@type": "ListItem", position: 2, name: magazaAdi, item: storeUrl },
          { "@type": "ListItem", position: 3, name: "Sıkça Sorulan Sorular", item: pageUrl },
        ],
      },
      buildWebPageSpeakableJsonLd({
        pageUrl,
        name: `${magazaAdi} Sıkça Sorulan Sorular`,
        description: `${magazaAdi} fiziksel mağaza alışverişi, açık adres ve rafta ayırtma yanıtları.`,
        speakableCssSelectors: ["h1", "#magaza-sss-ozet"],
      }),
      buildFaqPageJsonLd({
        pageUrl,
        pageName: `${magazaAdi} Sıkça Sorulan Sorular`,
        items: faqItems,
      }),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(jsonLd) }}
      />
      <div className="vixrex-koyu-yuzey min-h-screen bg-lp-bg-editor bg-[radial-gradient(circle_at_50%_-10%,rgba(20,125,255,0.16),transparent_36rem)] px-4 py-6 text-lp-text sm:px-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-[820px] flex-col gap-6">
          <VitrinSubpageHeader
            storeName={magazaAdi}
            storeSlug={store.slug}
            storeLogoUrl={store.logo_url}
            sectionLabel="Sıkça Sorulan Sorular"
            secondaryHref={`/v/${store.slug}`}
            secondaryLabel="Vitrine Dön"
          />

          <section className="space-y-4 rounded-3xl border border-lp-border/55 bg-lp-surface p-6 sm:p-8">
            <header className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-lp-secondary">
                Mağaza Ziyareti ve Rafta Ayırtma Rehberi
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight text-lp-text sm:text-3xl">
                {magazaAdi} Sıkça Sorulan Sorular
              </h1>
            </header>

            <div
              id="magaza-sss-ozet"
              className="rounded-2xl border border-lp-primary/35 bg-lp-surface-soft/65 p-4 text-sm leading-relaxed text-lp-text-alt"
            >
              {acikAdres
                ? `${magazaAdi} (${acikAdres}) mağazamızda tüm ürünler yerinde incelenerek teslim alınır; kargo veya online kasa bulunmaz ve stoktaki ürünler için 2 saat rafta ayırtma yapılabilir.`
                : `${magazaAdi} fiziksel mağazamızda tüm ürünler yerinde incelenerek teslim alınır; kargo veya online kasa bulunmaz ve stoktaki ürünler için 2 saat rafta ayırtma yapılabilir.`}
            </div>

            <div className="space-y-3 pt-2">
              {faqItems.map((item, idx) => (
                <article
                  key={`${idx}-${item.question.slice(0, 24)}`}
                  className="rounded-2xl border border-lp-border/50 bg-lp-bg-editor/75 p-5"
                >
                  <h2 className="text-base font-extrabold leading-snug text-lp-text">
                    {item.question}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-lp-text-alt/90">{item.answer}</p>
                </article>
              ))}
            </div>

            <nav
              aria-label="Mağaza bağlantıları"
              className="flex flex-wrap gap-2.5 border-t border-lp-border/45 pt-5"
            >
              <Link
                href={`/v/${store.slug}`}
                className="rounded-xl bg-lp-primary px-4 py-2 text-xs font-extrabold text-white transition hover:brightness-110"
              >
                Mağaza Ürünlerini İncele
              </Link>
              <Link
                href={`/v/${store.slug}/hakkimizda`}
                className="rounded-xl border border-lp-border/70 bg-lp-surface-soft/60 px-4 py-2 text-xs font-extrabold text-lp-text transition hover:border-lp-primary"
              >
                Hakkımızda ve Konum
              </Link>
              {mapsUrl ? (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl border border-lp-border/70 bg-lp-surface-soft/60 px-4 py-2 text-xs font-extrabold text-lp-text transition hover:border-lp-primary"
                >
                  Google Haritalar Yol Tarifi
                </a>
              ) : null}
            </nav>
          </section>
        </div>
      </div>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { buildSiteUrl, getSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { VitrinSubpageHeader } from "@/components/VitrinSubpageHeader";
import { combineUniqueAddressParts } from "@/lib/vitrinCopy";
import { kural32GuvenliMetin, kural32TemizKonumMetni } from "@/lib/productCardPresentation";
import { normalizeExternalUrl, normalizeWhatsappDigits, safeParseJson } from "@/lib/products";
import { literalKacislariMetneDonustur } from "@/lib/sanitize";
import { resolveWeekMap, formatWeekLines, toOpeningHoursLines } from "@/lib/workingHours";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { resolveBusinessCategory } from "@/lib/businessCategories";
import { resolveStoreSchemaType } from "@/lib/productStructuredData";
import { kurumsalRobotsMeta, magazaOzelHakkimizdaDoluMu, vitrinSayfasiIndekslenebilirMi } from "@/lib/yerelKanit";

export const revalidate = 900;

interface PageProps {
  params: Promise<{ slug: string }>;
}

interface StoreAboutRow {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  shelf_image_url: string | null;
  is_demo: boolean | null;
  whatsapp: string | null;
  email: string | null;
  instagram: string | null;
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
  description: string | null;
  corporate_bio: string | null;
  about_kicker: string | null;
  about_title: string | null;
  about_image_url: string | null;
  about_values: unknown;
  faq_items: unknown;
}

interface StoreBrandProductRow {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  source_type: string | null;
  fatura_kanit: unknown;
}

async function _getAboutPageData(slug: string) {
  const { data: store, error } = await supabase
    .from("stores")
    .select(
      "id, slug, name, logo_url, shelf_image_url, is_demo, whatsapp, email, instagram, address, neighborhood_name, district_name, province_name, latitude, longitude, google_business_link, working_hours, kategori, business_type, description, corporate_bio, about_kicker, about_title, about_image_url, about_values, faq_items",
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle<StoreAboutRow>();

  if (error || !store) return null;

  const [productsRes, articlesRes] = await Promise.all([
    supabase
      .from("products")
      .select("id, slug, name, brand, source_type, fatura_kanit")
      .eq("store_id", store.id)
      .eq("is_active", true)
      .eq("is_visible", true),
    supabase
      .from("store_articles")
      .select("id")
      .eq("store_slug", store.slug)
      .eq("status", "published")
      .limit(12),
  ]);

  return {
    store,
    products: (productsRes.data || []) as StoreBrandProductRow[],
    articleCount: (articlesRes.data || []).length,
  };
}

const getAboutPageData = (slug: string) =>
  unstable_cache(() => _getAboutPageData(slug), [`store-about-${slug}`], {
    tags: [`store-${slug}`, `products-${slug}`],
    revalidate: 900,
  })();

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { slug } = await props.params;
  const data = await getAboutPageData(slug);
  if (!data) return { robots: { index: false, follow: false } };

  const { store } = data;
  const magazaAdi = kural32GuvenliMetin(store.name) || "Mağaza";
  const ilce = kural32TemizKonumMetni(store.district_name) || "";
  const il = kural32TemizKonumMetni(store.province_name) || "";
  const konum = combineUniqueAddressParts(ilce, il);
  const title = konum
    ? `${magazaAdi} Hakkımızda ve Mağaza Konumu | ${konum} - Vixrex`
    : `${magazaAdi} Hakkımızda - Vixrex`;
  const hamOzet =
    literalKacislariMetneDonustur(store.corporate_bio || store.description || "")
      .replace(/\s+/g, " ")
      .trim() ||
    `${magazaAdi}${konum ? ` (${konum})` : ""} kurumsal bilgileri, açık mağaza adresi, çalışma saatleri ve yerinde inceleme rehberi.`;
  const description = hamOzet.slice(0, 160);
  const canonicalPath = `/v/${store.slug}/hakkimizda`;
  const indekslenebilir = vitrinSayfasiIndekslenebilirMi(store) && magazaOzelHakkimizdaDoluMu(store);

  return {
    title,
    description,
    robots: kurumsalRobotsMeta(indekslenebilir),
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "website",
      siteName: "Vixrex",
      locale: "tr_TR",
      title,
      description,
      url: buildSiteUrl(canonicalPath),
    },
  };
}

export default async function StoreAboutPage(props: PageProps) {
  const { slug } = await props.params;
  const data = await getAboutPageData(slug);
  if (!data) notFound();

  const { store, products, articleCount } = data;
  const siteUrl = getSiteUrl();
  const magazaAdi = kural32GuvenliMetin(store.name) || "Mağaza";
  const mahalle = kural32TemizKonumMetni(store.neighborhood_name) || "";
  const ilce = kural32TemizKonumMetni(store.district_name) || "";
  const il = kural32TemizKonumMetni(store.province_name) || "";
  const temizSokak = kural32TemizKonumMetni(store.address) || "";
  const acikAdres = combineUniqueAddressParts(mahalle, temizSokak, ilce, il) || "";
  const konumOzeti = combineUniqueAddressParts(mahalle, ilce, il) || "";
  const kategoriEtiketi =
    resolveBusinessCategory(String(store.kategori || store.business_type || ""))?.label ||
    kural32GuvenliMetin(store.business_type || store.kategori) ||
    "Fiziksel Perakende Mağazası";

  const mapsUrl =
    normalizeExternalUrl(store.google_business_link) ||
    (acikAdres
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(acikAdres)}`
      : typeof store.latitude === "number" && typeof store.longitude === "number"
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${magazaAdi} ${store.latitude},${store.longitude}`)}`
        : null);

  const phoneDigits = normalizeWhatsappDigits(store.whatsapp);
  const whatsappUrl = phoneDigits
    ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(`Merhaba ${magazaAdi}, mağazanız ve ürün stoklarınız hakkında bilgi almak istiyorum.`)}`
    : null;

  const hafta = resolveWeekMap(null, store.working_hours);
  const calismaGunleri = hafta ? formatWeekLines(hafta) : [];
  const schemaSaatler = hafta ? toOpeningHoursLines(hafta) : [];

  const bioMetin = literalKacislariMetneDonustur(store.corporate_bio || store.description || "")
    .replace(/\r\n/g, "\n")
    .trim();
  const bioParagraflar = bioMetin
    ? bioMetin
        .split(/\n{2,}/)
        .map((p) => kural32GuvenliMetin(p))
        .filter(Boolean)
    : [];

  const degerler = safeParseJson<{ id?: string; title?: string; description?: string }>(
    store.about_values,
  )
    .map((item, idx) => ({
      id: String(item.id || idx),
      title: kural32GuvenliMetin(literalKacislariMetneDonustur(String(item.title || ""))),
      description: kural32GuvenliMetin(
        literalKacislariMetneDonustur(String(item.description || "")),
      ),
    }))
    .filter((item) => item.title && item.description);

  const markaRafi = vitrinMarkaRafiniCikar(products);
  const ilceSlug = ilce ? turkceSeoSlug(ilce) : "";
  const storeUrl = buildSiteUrl(`/v/${store.slug}`);
  const pageUrl = buildSiteUrl(`/v/${store.slug}/hakkimizda`);
  const storeSchemaType = resolveStoreSchemaType(store.kategori || store.business_type);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: siteUrl },
          { "@type": "ListItem", position: 2, name: magazaAdi, item: storeUrl },
          { "@type": "ListItem", position: 3, name: "Hakkımızda", item: pageUrl },
        ],
      },
      {
        "@type": "AboutPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: `${magazaAdi} Hakkımızda`,
        inLanguage: "tr-TR",
        mainEntity: { "@id": `${storeUrl}#store` },
      },
      {
        "@type": storeSchemaType,
        "@id": `${storeUrl}#store`,
        name: magazaAdi,
        url: storeUrl,
        ...(phoneDigits ? { telephone: `+${phoneDigits}` } : {}),
        ...(mapsUrl ? { hasMap: mapsUrl } : {}),
        ...(schemaSaatler.length > 0 ? { openingHours: schemaSaatler } : {}),
        ...(store.shelf_image_url || store.logo_url
          ? { image: store.shelf_image_url || store.logo_url }
          : {}),
        ...(acikAdres || ilce || il
          ? {
              address: {
                "@type": "PostalAddress",
                ...(acikAdres ? { streetAddress: acikAdres } : {}),
                ...(ilce ? { addressLocality: ilce } : {}),
                ...(il ? { addressRegion: il } : {}),
                addressCountry: "TR",
              },
            }
          : {}),
        ...(typeof store.latitude === "number" && typeof store.longitude === "number"
          ? {
              geo: {
                "@type": "GeoCoordinates",
                latitude: store.latitude,
                longitude: store.longitude,
              },
            }
          : {}),
      },
    ],
  };

  const aeoSoru = konumOzeti
    ? `${magazaAdi} nerede, hangi alanda hizmet veriyor ve alışveriş nasıl yapılır?`
    : `${magazaAdi} hangi alanda hizmet veriyor ve mağazadan alışveriş nasıl yapılır?`;
  const aeoSatir1 = acikAdres
    ? `${magazaAdi}, ${acikAdres} adresinde ${kategoriEtiketi} alanında doğrudan fiziksel mağaza üzerinden hizmet vermektedir.`
    : `${magazaAdi}, ${kategoriEtiketi} alanında doğrudan fiziksel mağaza üzerinden hizmet vermektedir.`;
  const aeoSatir2 =
    "Vixrex üzerindeki vitrinimizde yer alan ürünleri kargo veya online ödeme adımı olmadan mağazamızda yerinde inceleyebilir, beğendiğiniz ürünü 2 saat rafta ayırtabilir veya WhatsApp hattımızdan anlık stok bilgisi alabilirsiniz.";

  const kapakGorsel = store.about_image_url || store.shelf_image_url || "";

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
            sectionLabel="Hakkımızda ve Kurumsal Kimlik"
            secondaryHref={`/v/${store.slug}`}
            secondaryLabel="Vitrine Dön"
          />

          <article className="space-y-6 rounded-3xl border border-lp-border/55 bg-lp-surface p-6 sm:p-8">
            <header className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-lp-secondary">
                {kural32GuvenliMetin(store.about_kicker) || kategoriEtiketi}
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight text-lp-text sm:text-3xl">
                {kural32GuvenliMetin(store.about_title) || `${magazaAdi} Hakkında`}
              </h1>
            </header>

            <section
              id="kurumsal-aeo-ozet"
              aria-label="Hızlı mağaza yanıtı"
              className="rounded-2xl border border-lp-primary/35 bg-lp-surface-soft/65 p-5"
            >
              <h2 className="text-base font-extrabold text-lp-text sm:text-lg">{aeoSoru}</h2>
              <p className="mt-2 text-sm leading-relaxed text-lp-text-alt">{aeoSatir1}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-lp-muted">{aeoSatir2}</p>
            </section>

            {kapakGorsel ? (
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-lp-border/50 bg-lp-bg-editor">
                <Image
                  src={kapakGorsel}
                  alt={`${magazaAdi} mağaza görünümü`}
                  fill
                  sizes="(max-width: 820px) 100vw, 820px"
                  className="object-cover"
                />
              </div>
            ) : null}

            {bioParagraflar.length > 0 ? (
              <div className="space-y-4 text-sm leading-relaxed text-lp-text-alt sm:text-base">
                {bioParagraflar.map((paragraf, idx) => (
                  <p key={`bio-${idx}`}>{paragraf}</p>
                ))}
              </div>
            ) : null}

            {degerler.length > 0 ? (
              <section className="space-y-3 pt-2">
                <h2 className="text-lg font-extrabold text-lp-text">Hizmet İlkelerimiz</h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  {degerler.map((deger, index) => (
                    <div
                      key={deger.id}
                      className="rounded-2xl border border-lp-border/50 bg-lp-bg-editor/70 p-4"
                    >
                      <span className="text-xs font-extrabold text-lp-secondary">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <h3 className="mt-1.5 text-sm font-bold text-lp-text">{deger.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-lp-muted">
                        {deger.description}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="grid gap-4 border-t border-lp-border/45 pt-6 sm:grid-cols-2">
              <div className="space-y-2 rounded-2xl border border-lp-border/45 bg-lp-bg-editor/60 p-4">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-lp-secondary">
                  Açık Mağaza Adresi
                </h2>
                <p className="text-sm font-semibold leading-relaxed text-lp-text">
                  {acikAdres || konumOzeti || "Adres bilgisi mağaza vitrininde yer almaktadır."}
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  {mapsUrl ? (
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center rounded-xl bg-lp-primary px-3.5 py-2 text-xs font-extrabold text-white transition hover:brightness-110"
                    >
                      Google Haritalar Yol Tarifi
                    </a>
                  ) : null}
                  {whatsappUrl ? (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center rounded-xl border border-lp-border bg-lp-surface-soft px-3.5 py-2 text-xs font-extrabold text-lp-text transition hover:border-lp-primary"
                    >
                      WhatsApp İletişim
                    </a>
                  ) : null}
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-lp-border/45 bg-lp-bg-editor/60 p-4">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-lp-secondary">
                  Çalışma Saatleri
                </h2>
                {calismaGunleri.length > 0 ? (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    {calismaGunleri.map((gun) => (
                      <div key={gun.day} className="contents">
                        <dt className="font-semibold text-lp-muted">{gun.day}</dt>
                        <dd className="text-right font-bold text-lp-text">{gun.hours}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-xs leading-relaxed text-lp-muted">
                    Güncel ziyaret saatleri için mağaza WhatsApp hattından teyit alabilirsiniz.
                  </p>
                )}
              </div>
            </section>

            {markaRafi.length > 0 ? (
              <section className="space-y-3 border-t border-lp-border/45 pt-6">
                <h2 className="text-base font-extrabold text-lp-text">
                  Mağaza Rafındaki Doğrulanmış Markalar
                </h2>
                <div className="flex flex-wrap gap-2">
                  {markaRafi.map((marka) => {
                    const href = ilceSlug
                      ? `/kesfet/yerel/${ilceSlug}/${marka.markaSlug}`
                      : `/kesfet/yerel/marka/${marka.markaSlug}`;
                    return (
                      <Link
                        key={marka.markaSlug}
                        href={href}
                        className="rounded-full border border-lp-border/70 bg-lp-surface-soft/70 px-3.5 py-1.5 text-xs font-bold text-lp-text-alt transition hover:border-lp-primary hover:text-white"
                      >
                        {marka.marka} ({marka.urunSayisi})
                      </Link>
                    );
                  })}
                </div>
              </section>
            ) : null}

            <nav
              aria-label="Mağaza kurumsal sayfaları"
              className="flex flex-wrap gap-2.5 border-t border-lp-border/45 pt-5"
            >
              <Link
                href={`/v/${store.slug}`}
                className="rounded-xl border border-lp-border/70 bg-lp-surface-soft/60 px-4 py-2 text-xs font-extrabold text-lp-text transition hover:border-lp-primary"
              >
                Ürün Kataloğu
              </Link>
              <Link
                href={`/v/${store.slug}/sss`}
                className="rounded-xl border border-lp-border/70 bg-lp-surface-soft/60 px-4 py-2 text-xs font-extrabold text-lp-text transition hover:border-lp-primary"
              >
                Sıkça Sorulan Sorular
              </Link>
              {articleCount > 0 ? (
                <Link
                  href={`/v/${store.slug}/yazilar`}
                  className="rounded-xl border border-lp-border/70 bg-lp-surface-soft/60 px-4 py-2 text-xs font-extrabold text-lp-text transition hover:border-lp-primary"
                >
                  Mağaza Rehber Yazıları
                </Link>
              ) : null}
            </nav>
          </article>
        </div>
      </div>
    </>
  );
}

import { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { buildSiteUrl, getSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { duzMetinCikar } from "@/lib/blogSeo";
import { literalKacislariMetneDonustur } from "@/lib/sanitize";
import { googleBotRobots } from "@/lib/vitrinStorefrontBundle";
import { VitrinSubpageHeader, yaziTuruEtiketi } from "@/components/VitrinSubpageHeader";

export const revalidate = 900;

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function _getBlogData(slug: string) {
  const { data: store, error: storeErr } = await supabase
    .from("stores")
    .select("slug, name, logo_url, is_demo")
    .eq("slug", slug)
    .eq("is_published", true)
    .single();

  if (storeErr || !store) return null;

  const { data: articles } = await supabase
    .from("store_articles")
    .select("id, slug, title, summary, content, cover_image_url, article_type, published_at, created_at, target_city")
    .eq("store_slug", slug)
    .eq("status", "published")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  return {
    store,
    articles: articles || [],
  };
}

const getBlogData = (slug: string) =>
  unstable_cache(
    () => _getBlogData(slug),
    [`store-${slug}`],
    { tags: [`store-${slug}`], revalidate: 900 }
  )();

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const data = await getBlogData(params.slug);
  if (!data || data.articles.length === 0) return {};

  // #345: demo vitrinin yazı listesi de indekslenmez.
  if ((data.store as { is_demo?: boolean | null }).is_demo) {
    return { robots: googleBotRobots(false) };
  }

  const title = `${data.store.name} İçerik ve Duyurular - Vixrex`;
  const description = `${data.store.name} işletmesinin güncel yazıları, duyuruları ve rehberleri.`;

  return {
    title,
    description,
    robots: googleBotRobots(true),
    alternates: {
      canonical: `/v/${data.store.slug}/yazilar`,
    },
  };
}

export default async function BlogIndexPage(props: PageProps) {
  const params = await props.params;
  const data = await getBlogData(params.slug);
  if (!data) notFound();

  const { store, articles } = data;
  if (articles.length === 0) notFound();
  const siteUrl = getSiteUrl();

  const formatDateTR = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("tr-TR", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Ana Sayfa",
        item: siteUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: store.name,
        item: buildSiteUrl(`/v/${store.slug}`),
      },
      {
        "@type": "ListItem",
        position: 3,
        name: "Yazılar",
        item: buildSiteUrl(`/v/${store.slug}/yazilar`),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(jsonLd) }}
      />
      <div className="vixrex-koyu-yuzey min-h-screen bg-[#050B1A] bg-[radial-gradient(circle_at_50%_-10%,rgba(20,125,255,0.16),transparent_36rem)] px-4 py-6 text-[#F7FBFF] sm:px-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6 animate-fade-in">
          <VitrinSubpageHeader
            storeName={store.name}
            storeSlug={store.slug}
            storeLogoUrl={store.logo_url}
            sectionLabel="Rehber ve Duyurular"
          />

          <div className="space-y-2 py-2 text-center">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#F7FBFF] sm:text-3xl">
              {store.name} Rehber ve Yazıları
            </h1>
            <p className="text-xs font-semibold text-[#A9BBDA]">
              Güncel paylaşımlar, rehberler ve duyurular.
            </p>
          </div>

          <div className="grid gap-3">
            {articles.map((article) => {
              const coverSrc = article.cover_image_url?.trim() || "";
              return (
                <Link
                  key={article.id}
                  href={`/v/${store.slug}/yazilar/${article.slug}`}
                  className="flex flex-col gap-4 rounded-2xl border border-[#294D88]/55 bg-[#0B1730] p-4 transition hover:-translate-y-0.5 hover:border-[#147DFF]/60 md:flex-row"
                >
                  {coverSrc && (
                    <Image
                      src={coverSrc}
                      alt={literalKacislariMetneDonustur(article.title || "").replace(/\s+/g, " ").trim()}
                      width={128}
                      height={128}
                      className="aspect-video w-full shrink-0 rounded-xl bg-[#0B1730] object-contain p-1.5 md:aspect-square md:w-32"
                    />
                  )}
                  <div className="flex flex-1 flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <span className="inline-flex items-center rounded-full border border-[#147DFF]/35 bg-[#147DFF]/15 px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide text-[#57B7FF]">
                        {yaziTuruEtiketi(article.article_type, "Rehber")}
                      </span>
                      <h2 className="text-base font-extrabold leading-snug text-[#F7FBFF]">
                        {literalKacislariMetneDonustur(article.title || "").replace(/\s+/g, " ").trim()}
                      </h2>
                      <p className="line-clamp-2 text-xs font-medium leading-relaxed text-[#D9E7FF]/85">
                        {literalKacislariMetneDonustur(article.summary || "").replace(/\s+/g, " ").trim() || literalKacislariMetneDonustur(duzMetinCikar(article.content)).replace(/\s+/g, " ").trim().slice(0, 150)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#294D88]/45 pt-2 text-[11px] font-semibold text-[#A9BBDA]">
                      <span>{formatDateTR(article.published_at || article.created_at)}</span>
                      {article.target_city && (
                        <span className="rounded-full border border-[#294D88]/60 bg-[#112448]/70 px-2.5 py-0.5 text-[#D9E7FF]">
                          {article.target_city}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

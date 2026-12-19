import { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { literalKacislariMetneDonustur, sanitizeHtml } from "@/lib/sanitize";
import { duzMetinCikar } from "@/lib/blogSeo";
import { buildSiteUrl, getSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { VitrinSubpageHeader, yaziTuruEtiketi } from "@/components/VitrinSubpageHeader";

export const revalidate = 900; // Enable 5-minute ISR

interface PageProps {
  params: Promise<{ slug: string; articleSlug: string }>;
}

interface ArticleRow {
  slug: string;
  title: string;
  summary: string | null;
  content: string;
  cover_image_url: string | null;
  article_type: string | null;
  target_city: string | null;
  target_topic: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string | null;
  store: {
    name: string;
    logo_url: string | null;
    slug: string;
    is_demo?: boolean | null;
    isDemo?: boolean;
  };
}

// Convert plain text paragraph breaks into HTML paragraphs for better formatting
function formatContent(text: string): string {
  if (!text) return "";

  const sanitizedInput = sanitizeHtml(literalKacislariMetneDonustur(text));

  if (
    sanitizedInput.includes("<p>") ||
    sanitizedInput.includes("<p ") ||
    sanitizedInput.includes("<br") ||
    sanitizedInput.includes("<h2>") ||
    sanitizedInput.includes("<h3>") ||
    sanitizedInput.includes("<h4>") ||
    sanitizedInput.includes("<ul>") ||
    sanitizedInput.includes("<ol>") ||
    sanitizedInput.includes("<blockquote>")
  ) {
    return sanitizedInput;
  }

  return sanitizedInput
    .split(/\n\s*\n/)
    .map(p => `<p class="mb-4 leading-relaxed">${p.replace(/\n/g, "<br />")}</p>`)
    .join("");
}

async function _getArticleData(slug: string, articleSlug: string) {
  const { data: article, error } = await supabase
    .from("store_articles")
    .select(
      "slug, title, summary, content, cover_image_url, article_type, target_city, target_topic, published_at, created_at, updated_at, store:stores(name, logo_url, slug, is_demo)",
    )
    .eq("store_slug", slug)
    .eq("slug", articleSlug)
    .eq("status", "published")
    .single<ArticleRow>();

  if (error || !article) return null;
  return {
    ...article,
    store: {
      ...article.store,
      isDemo: Boolean(article.store.is_demo),
    },
  };
}

const getArticleData = (slug: string, articleSlug: string) =>
  unstable_cache(
    () => _getArticleData(slug, articleSlug),
    [`article-${slug}-${articleSlug}`],
    { tags: [`store-${slug}`, `article-${slug}-${articleSlug}`], revalidate: 900 }
  )();

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const article = await getArticleData(params.slug, params.articleSlug);
  if (!article) return {};

  const articleTitle = literalKacislariMetneDonustur(article.title || "").replace(/\s+/g, " ").trim();
  const articleSummary = literalKacislariMetneDonustur(article.summary || "").replace(/\s+/g, " ").trim();
  const title = `${articleTitle} - ${article.store.name} | Vixrex`;
  const description = articleSummary || literalKacislariMetneDonustur(duzMetinCikar(article.content)).replace(/\s+/g, " ").trim().substring(0, 150);
  const image = article.cover_image_url || "";

  return {
    title,
    description,
    robots: article.store.isDemo
      ? { index: false, follow: true }
      : { index: true, follow: true },
    alternates: {
      canonical: `/v/${article.store.slug}/yazilar/${article.slug}`,
    },
    openGraph: {
      title,
      description,
      images: image ? [{ url: image }] : [],
      type: "article",
      publishedTime: article.published_at || article.created_at,
    },
  };
}

export default async function ArticleDetailPage(props: PageProps) {
  const params = await props.params;
  const article = await getArticleData(params.slug, params.articleSlug);
  if (!article) notFound();

  const articleTitle = literalKacislariMetneDonustur(article.title || "").replace(/\s+/g, " ").trim();
  const articleSummary = literalKacislariMetneDonustur(article.summary || "").replace(/\s+/g, " ").trim();
  const formattedHtml = formatContent(article.content);
  const siteUrl = getSiteUrl();
  const articleUrl = buildSiteUrl(
    `/v/${article.store.slug}/yazilar/${article.slug}`
  );

  const formatDateTR = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("tr-TR", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const coverImage = article.cover_image_url?.trim() || "";
  const storeLogo = article.store.logo_url?.trim() || "";
  const targetCity = article.target_city?.trim() || "";
  const targetTopic = article.target_topic?.trim() || "";
  const descriptionText = articleSummary || literalKacislariMetneDonustur(duzMetinCikar(article.content)).replace(/\s+/g, " ").trim().substring(0, 150);

  // BlogPosting Schema Markup
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": articleUrl,
    },
    "headline": articleTitle,
    ...(coverImage ? { "image": coverImage } : {}),
    "datePublished": article.published_at || article.created_at,
    "dateModified": article.updated_at || article.published_at || article.created_at,
    "description": descriptionText,
    "inLanguage": "tr-TR",
    ...(targetCity
      ? {
          "spatialCoverage": {
            "@type": "Place",
            "name": targetCity,
          },
        }
      : {}),
    ...(targetTopic
      ? {
          "about": {
            "@type": "Thing",
            "name": targetTopic,
          },
        }
      : {}),
    "author": {
      "@type": "Organization",
      "name": article.store.name,
      "url": buildSiteUrl(`/v/${article.store.slug}`),
      ...(storeLogo ? { "logo": storeLogo } : {}),
    },
    "publisher": {
      "@type": "Organization",
      "name": "Vixrex",
      "logo": {
        "@type": "ImageObject",
        "url": buildSiteUrl("/icon-512.png"),
      },
    },
  };

  // BreadcrumbList JSON-LD Schema
  const breadcrumbList = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Ana Sayfa",
        "item": siteUrl
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": article.store.name,
        "item": buildSiteUrl(`/v/${article.store.slug}`)
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": "Yazılar",
        "item": buildSiteUrl(`/v/${article.store.slug}/yazilar`)
      },
      {
        "@type": "ListItem",
        "position": 4,
        "name": articleTitle,
        "item": articleUrl
      }
    ]
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(breadcrumbList) }}
      />

      <div className="vixrex-koyu-yuzey min-h-screen bg-[#050B1A] bg-[radial-gradient(circle_at_50%_-10%,rgba(20,125,255,0.16),transparent_36rem)] px-4 py-6 text-[#F7FBFF] sm:px-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 animate-fade-in">
          <VitrinSubpageHeader
            storeName={article.store.name}
            storeSlug={article.store.slug}
            storeLogoUrl={article.store.logo_url}
            sectionLabel="Mağaza Rehberi"
            secondaryHref={`/v/${article.store.slug}/yazilar`}
            secondaryLabel="Tüm Yazılar"
            primaryLabel="← Vitrine Dön"
          />

          {coverImage && (
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-[#294D88]/55 bg-[#0B1730]">
              <Image
                src={coverImage}
                alt={articleTitle}
                fill
                className="object-contain p-2"
              />
            </div>
          )}

          <article className="space-y-6 rounded-3xl border border-[#294D88]/55 bg-[#0B1730] p-5 shadow-[0_18px_40px_-24px_rgba(5,11,26,0.85)] sm:p-8">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-[#147DFF]/35 bg-[#147DFF]/15 px-3 py-1 text-[11px] font-extrabold tracking-wide text-[#57B7FF]">
                  {yaziTuruEtiketi(article.article_type, "Rehber")}
                </span>
                <span className="text-xs font-semibold text-[#A9BBDA]">
                  {formatDateTR(article.published_at || article.created_at)}
                </span>
                {article.target_city && (
                  <span className="rounded-full border border-[#294D88]/60 bg-[#112448]/70 px-2.5 py-0.5 text-[11px] font-bold text-[#D9E7FF]">
                    {article.target_city}
                  </span>
                )}
              </div>

              <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-[#F7FBFF] sm:text-3xl">
                {articleTitle}
              </h1>

              {articleSummary && (
                <p className="rounded-r-xl border-l-2 border-[#147DFF] bg-[#112448]/45 py-2.5 pl-4 pr-3 text-sm font-medium leading-relaxed text-[#D9E7FF]">
                  {articleSummary}
                </p>
              )}
            </div>

            <div
              className="space-y-4 border-t border-[#294D88]/45 pt-6 text-[15px] leading-relaxed text-[#D9E7FF] sm:text-base [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-extrabold [&_h2]:text-[#F7FBFF] [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-[#F7FBFF] [&_p]:mb-4 [&_p]:leading-relaxed [&_ul]:mb-5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_ol]:mb-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-2 [&_li::marker]:text-[#57B7FF] [&_strong]:font-bold [&_strong]:text-[#F7FBFF] [&_a]:font-semibold [&_a]:text-[#57B7FF] [&_a]:underline [&_a]:decoration-[#57B7FF]/50 [&_a]:underline-offset-4 hover:[&_a]:text-sky-300"
              dangerouslySetInnerHTML={{ __html: formattedHtml }}
            />
          </article>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#294D88]/55 bg-[#0B1730] p-4">
            <div className="flex items-center gap-3">
              {storeLogo ? (
                <Image
                  src={storeLogo}
                  alt={article.store.name}
                  width={40}
                  height={40}
                  className="h-10 w-10 rounded-full border border-[#147DFF]/35 bg-[#112448] object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#147DFF]/35 bg-[#147DFF]/15 text-base font-extrabold text-[#57B7FF]">
                  {(article.store.name.trim().charAt(0) || "V").toLocaleUpperCase("tr-TR")}
                </div>
              )}
              <div>
                <div className="text-xs font-bold text-[#F7FBFF]">{article.store.name}</div>
                <div className="text-[11px] font-semibold text-[#A9BBDA]">Vitrin sahibi</div>
              </div>
            </div>
            <Link
              href={`/v/${article.store.slug}`}
              className="inline-flex min-h-9 items-center justify-center rounded-xl bg-[#147DFF] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#0B5FD7]"
            >
              Mağaza Vitrinini Aç →
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}

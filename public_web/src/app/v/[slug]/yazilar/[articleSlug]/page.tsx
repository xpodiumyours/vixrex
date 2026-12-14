import { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { sanitizeHtml } from "@/lib/sanitize";
import { duzMetinCikar } from "@/lib/blogSeo";
import { buildSiteUrl, getSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";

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

  const sanitizedInput = sanitizeHtml(text);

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

  const title = `${article.title} - ${article.store.name} | Vixrex`;
  const description = article.summary?.trim() || duzMetinCikar(article.content).substring(0, 150);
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
  const descriptionText = article.summary?.trim() || duzMetinCikar(article.content).substring(0, 150);

  // BlogPosting Schema Markup
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": articleUrl,
    },
    "headline": article.title,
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
        "name": article.title,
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

      <div className="min-h-screen bg-[#0c0d10] px-4 py-8 text-[#f4f1ea]">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 animate-fade-in">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#15171c] px-4 py-3 text-xs font-bold">
            <Link
              href={`/v/${article.store.slug}/yazilar`}
              className="inline-flex items-center gap-1 text-white/55 hover:text-[#E8A87C]"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
              Tüm yazılar
            </Link>
            <Link
              href={`/v/${article.store.slug}`}
              className="text-[#E8A87C] hover:text-[#f0d0b4]"
            >
              {article.store.name}
            </Link>
          </div>

          {article.cover_image_url && (
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/8">
              <Image
                src={article.cover_image_url}
                alt={article.title}
                fill
                className="object-cover"
              />
            </div>
          )}

          <article className="space-y-6 rounded-2xl border border-white/8 bg-[#15171c] p-6 sm:p-8">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-white/40">
                <span className="text-[#E8A87C]">{article.article_type || "Yazı"}</span>
                <span>·</span>
                <span>{formatDateTR(article.published_at || article.created_at)}</span>
                {article.target_city && (
                  <>
                    <span>·</span>
                    <span>{article.target_city}</span>
                  </>
                )}
              </div>

              <h1 className="font-vitrin-display text-2xl font-normal leading-tight text-white sm:text-3xl">
                {article.title}
              </h1>

              {article.summary && (
                <p className="border-l-2 border-[#E8A87C] py-1 pl-4 text-sm font-medium italic leading-relaxed text-white/55">
                  {article.summary}
                </p>
              )}
            </div>

            <div
              className="space-y-4 border-t border-white/8 pt-6 text-sm leading-relaxed text-white/70 sm:text-base [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-extrabold [&_h2]:text-white [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-slate-100 [&_p]:mb-4 [&_p]:leading-relaxed [&_ul]:mb-5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_ol]:mb-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-2 [&_li::marker]:text-[#57B7FF] [&_strong]:font-bold [&_strong]:text-white [&_a]:font-semibold [&_a]:text-[#57B7FF] [&_a]:underline [&_a]:decoration-[#57B7FF]/50 [&_a]:underline-offset-4 hover:[&_a]:text-sky-300"
              dangerouslySetInnerHTML={{ __html: formattedHtml }}
            />
          </article>

          <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/8 bg-[#15171c] p-4">
            <div className="flex items-center gap-3">
              {article.store.logo_url ? (
                <Image
                  src={article.store.logo_url}
                  alt="Logo"
                  width={40}
                  height={40}
                  className="h-10 w-10 rounded-full border border-white/15 bg-white object-contain"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8A87C]/20 text-base font-bold text-[#E8A87C]">
                  {article.store.name[0].toUpperCase()}
                </div>
              )}
              <div>
                <div className="text-xs font-bold text-white">{article.store.name}</div>
                <div className="text-[10px] font-semibold text-white/40">Vitrin sahibi</div>
              </div>
            </div>
            <Link
              href={`/v/${article.store.slug}`}
              className="rounded-full border border-white/15 px-4 py-2 text-[10px] font-extrabold text-white/70"
            >
              Vitrine git
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}

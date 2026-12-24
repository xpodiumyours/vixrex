import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { unstable_cache } from "next/cache";
import { fetchPublicStoreRow } from "@/lib/vitrinStorefrontBundle";
import { VitrinSubpageHeader } from "@/components/VitrinSubpageHeader";
import { buildLocalBusinessSeller } from "@/lib/productStructuredData";
import { buildWebPageSpeakableJsonLd } from "@/lib/seoAeoFaq";
import { buildSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { literalKacislariMetneDonustur } from "@/lib/sanitize";
import { normalizeAddressDisplay } from "@/lib/vitrinCopy";
import { normalizeWhatsappDigits } from "@/lib/products";

function resmiHaritaAdresi(store: {
  google_business_link?: string | null;
  name: string;
  address?: string | null;
  district_name?: string | null;
  province_name?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}): string | null {
  if (typeof store.google_business_link === "string" && /^https?:\/\//i.test(store.google_business_link.trim())) {
    return store.google_business_link.trim();
  }
  if (typeof store.latitude === "number" && typeof store.longitude === "number") {
    return `https://www.google.com/maps/search/?api=1&query=${store.latitude},${store.longitude}`;
  }
  const sorgu = [store.name, store.address, store.district_name, store.province_name]
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .join(", ");
  return sorgu ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(sorgu)}` : null;
}

import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { kural32GuvenliMetin } from "@/lib/productCardPresentation";

export const revalidate = 900;

interface PageProps {
  params: Promise<{ slug: string }>;
}

const getCachedStore = (slug: string) =>
  unstable_cache(() => fetchPublicStoreRow(slug), [`store-about-${slug}`], {
    tags: [`store-${slug}`],
    revalidate: 900,
  })();

function ozelHakkimizdaVarMi(store: Record<string, unknown>): boolean {
  const bio = String(store.corporate_bio || "").trim();
  const vals = Array.isArray(store.about_values) ? store.about_values : [];
  return bio.length >= 24 || vals.length > 0;
}

function zorunluAltiAdimTamamMi(store: Record<string, unknown>): boolean {
  return Boolean(
    String(store.name || "").trim() &&
      String(store.shelf_image_url || "").trim() &&
      normalizeWhatsappDigits(String(store.whatsapp || "")).length >= 10 &&
      String(store.address || "").trim() &&
      String(store.province_name || "").trim() &&
      String(store.district_name || "").trim(),
  );
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { slug } = await props.params;
  const store = await getCachedStore(slug);
  if (!store) return { robots: { index: false, follow: false } };

  const storeRec = store as unknown as Record<string, unknown>;
  const indekslenebilir =
    store.is_demo !== true &&
    !isTestOrDenemeStore(store) &&
    zorunluAltiAdimTamamMi(storeRec) &&
    ozelHakkimizdaVarMi(storeRec);

  const konum = [store.district_name, store.province_name].filter(Boolean).join(", ");
  const title = konum
    ? `${store.name} Hakkımızda — ${konum} Fiziksel Mağaza | Vixrex`
    : `${store.name} Hakkımızda | Vixrex`;
  const hamBio = kural32GuvenliMetin(literalKacislariMetneDonustur(String(store.corporate_bio || store.description || "")));
  const description =
    hamBio.slice(0, 155) ||
    `${store.name} fiziksel mağaza kimliği, açık sokak adresi, yol tarifi ve mağazadan görerek alışveriş bilgileri.`;

  return {
    title,
    description,
    alternates: { canonical: `/v/${store.slug}/hakkimizda` },
    robots: { index: indekslenebilir, follow: true },
  };
}

export default async function StoreAboutPage(props: PageProps) {
  const { slug } = await props.params;
  const store = await getCachedStore(slug);
  if (!store) notFound();

  const storeRec = store as unknown as Record<string, unknown>;
  const displayAddress = normalizeAddressDisplay(store.address);
  const konum = [store.neighborhood_name, store.district_name, store.province_name]
    .map((v) => kural32GuvenliMetin(v))
    .filter(Boolean)
    .join(", ");
  const mapsUrl = resmiHaritaAdresi({ ...store, address: displayAddress });
  const waDigits = normalizeWhatsappDigits(store.whatsapp || "");
  const whatsappUrl = waDigits ? `https://wa.me/${waDigits}` : null;

  const bioText = kural32GuvenliMetin(
    literalKacislariMetneDonustur(String(store.corporate_bio || store.description || "")),
  );
  const bioParagraflari = bioText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const rawValues = Array.isArray(storeRec.about_values) ? storeRec.about_values : [];
  const degerler = rawValues
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const t = kural32GuvenliMetin(String(obj.title || "")).trim();
      const d = kural32GuvenliMetin(String(obj.description || "")).trim();
      return t && d ? { title: t, description: d } : null;
    })
    .filter((v): v is { title: string; description: string } => Boolean(v));

  const pageUrl = buildSiteUrl(`/v/${store.slug}/hakkimizda`);
  const storeUrl = buildSiteUrl(`/v/${store.slug}`);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      buildWebPageSpeakableJsonLd({
        pageUrl,
        name: `${store.name} Hakkımızda`,
        description: bioParagraflari[0] || `${store.name} kurumsal mağaza bilgileri`,
        speakableCssSelectors: ["h1", "#magaza-ozet"],
      }),
      buildLocalBusinessSeller(store.name, {
        url: storeUrl,
        address: displayAddress || undefined,
        locality: store.district_name,
        region: store.province_name,
        latitude: store.latitude,
        longitude: store.longitude,
        mapsUrl,
      }),
    ],
  };

  return (
    <main className="min-h-screen bg-lp-bg-editor px-4 py-8 text-lp-text sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(jsonLd) }}
      />
      <div className="mx-auto max-w-4xl space-y-6">
        <VitrinSubpageHeader
          storeName={store.name}
          storeSlug={store.slug}
          storeLogoUrl={store.logo_url}
          sectionLabel="Kurumsal Hakkımızda"
          secondaryHref={`/v/${store.slug}`}
          secondaryLabel="Mağaza Vitrini"
        />

        <section className="rounded-3xl border border-white/10 bg-lp-surface p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-300">
            {kural32GuvenliMetin(String(storeRec.about_kicker || "")) || "Fiziksel Perakende Mağazası"}
          </p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-lp-text sm:text-4xl">
            {kural32GuvenliMetin(String(storeRec.about_title || "")) || `${store.name} Hakkında`}
          </h1>
          <p id="magaza-ozet" className="mt-4 text-sm leading-relaxed text-lp-text-alt sm:text-base">
            {konum
              ? `${store.name}, ${konum} bölgesinde fiziksel mağazasında yerinde görerek alışveriş, 2 saat rafta ayırtma ve doğrudan mağaza iletişimi sunar.`
              : `${store.name}, fiziksel mağazasında yerinde görerek alışveriş ve 2 saat rafta ayırtma hizmeti sunar.`}
          </p>

          {typeof storeRec.about_image_url === "string" && storeRec.about_image_url.trim() ? (
            <div className="relative mt-6 h-64 w-full overflow-hidden rounded-2xl border border-white/10">
              <Image
                src={storeRec.about_image_url.trim()}
                alt={`${store.name} mağaza görünümü`}
                fill
                sizes="(max-width: 896px) 100vw, 896px"
                className="object-cover"
              />
            </div>
          ) : null}

          {bioParagraflari.length > 0 ? (
            <div className="mt-6 space-y-4 text-sm leading-relaxed text-lp-text/90 sm:text-base">
              {bioParagraflari.map((p, idx) => (
                <p key={`bio-${idx}`}>{p}</p>
              ))}
            </div>
          ) : null}

          {degerler.length > 0 ? (
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {degerler.map((deger, idx) => (
                <article key={`val-${idx}`} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <h2 className="text-sm font-bold text-lp-text">{deger.title}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-lp-text-alt">{deger.description}</p>
                </article>
              ))}
            </div>
          ) : null}
        </section>

        <section className="rounded-3xl border border-white/10 bg-lp-surface p-6 sm:p-8">
          <h2 className="text-lg font-extrabold text-lp-text">
            {store.name} mağazasına nasıl gidilir?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-lp-text-alt">
            {displayAddress
              ? `Açık adres: ${displayAddress}. Mağazada kargo veya online ödeme yoktur; beğendiğiniz ürünü 2 saat rafta ayırtıp mağazada görerek teslim alabilirsiniz.`
              : "Mağaza konumu ve ürün stok teyidi için doğrudan mağazayla iletişime geçebilirsiniz."}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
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
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                WhatsApp ile Mağazaya Sor
              </a>
            ) : null}
            <Link
              href={`/v/${store.slug}/sss`}
              className="inline-flex items-center rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-bold text-lp-text-alt transition hover:text-white"
            >
              Sıkça Sorulan Sorular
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

import { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { isPublicCatalogProduct } from "@/lib/products";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import {
  buildPublicStoreMetadata,
  buildVitrinRenderModel,
  fetchPublicCatalogRows,
  fetchPublicStoreRow,
  fetchStoreMetaAndContent,
  normalizeDemoTemplateProductImages,
  pasifKartvizitSiniriUygula,
  type PublicStoreRow,
  type StorefrontProductItem,
} from "@/lib/vitrinStorefrontBundle";
import ProductCatalog from "./ProductCatalog";
import VitrinProfileView from "./VitrinProfileView";
import { VitrinGorunumProvider } from "@/components/vitrin/VitrinGorunumProvider";

export const revalidate = 300;

export async function generateStaticParams() {
  const { data: stores } = await supabase
    .from("stores")
    .select("slug")
    .eq("is_published", true);

  return (stores || []).map((store: { slug: string }) => ({ slug: store.slug }));
}

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

async function _buildStoreDataBundle(store: PublicStoreRow) {
  const slug = store.slug;
  try {
    const [{ articles }, { categories, productRows }] = await Promise.all([
      fetchStoreMetaAndContent(slug, store.id),
      fetchPublicCatalogRows(store.id),
    ]);

    const categoryMap = new Map<string, string>();
    categories.forEach((cat) => {
      categoryMap.set(cat.id, cat.name);
    });

    const visibleProducts = productRows
      .filter((p: Record<string, unknown>) => (p.name as string)?.trim())
      .map((p: Record<string, unknown>) => ({
        id: p.id as string,
        slug: p.slug as string,
        name: p.name as string,
        description: (p.description as string) || undefined,
        price:
          (p.price_text as string) ||
          (p.price_amount != null
            ? `${p.price_amount} ${p.currency}`
            : undefined),
        priceAmount: (p.price_amount as number | null) ?? null,
        currency: (p.currency as string) || undefined,
        stockQuantity: (p.stock_quantity as number | null) ?? null,
        brand: (p.brand as string | null) ?? null,
        barcode: (p.barcode as string | null) ?? null,
        variants: p.variants,
        oldPriceAmount: (p.old_price_amount as number | null) ?? null,
        badgeTag: (p.badge_tag as string | null) ?? null,
        fulfillmentRegion: (p.fulfillment_region as string | null) ?? null,
        imageUrls: normalizeDemoTemplateProductImages(
          Array.isArray(p.image_urls) ? (p.image_urls as string[]) : [],
          String(p.name || ""),
          {
            isDemo: store.is_demo,
            storeSlug: store.slug,
            sourceType: p.source_type as string | null,
          },
        ),
        categoryId: (p.category_id as string) || undefined,
        category:
          (p.category_id ? categoryMap.get(p.category_id as string) : undefined) ||
          undefined,
        stockStatus: (p.stock_status as string) || undefined,
        isVisible: p.is_visible as boolean,
        source: p.source_type as string,
        metadata: p.metadata,
      }))
      .filter((p: StorefrontProductItem) => isPublicCatalogProduct(p));

    const sinir = await pasifKartvizitSiniriUygula(store, visibleProducts);

    return {
      store,
      articles,
      visibleProducts: sinir.urunler,
      categories,
      pasifKartvizit: sinir.pasifKartvizit,
      markaRafiAcik: sinir.markaRafiAcik,
    };
  } catch (err) {
    console.error(`Store data fetch error for slug=${slug}:`, err);
    throw err;
  }
}

async function _getStoreData(slug: string) {
  const row = await fetchPublicStoreRow(slug);
  if (!row) return null;
  return _buildStoreDataBundle(row);
}

const getStoreData = (slug: string) =>
  unstable_cache(
    () => _getStoreData(slug),
    [`store-${slug}-v2`],
    { tags: [`store-${slug}`, `products-${slug}`], revalidate: 300 }
  )();

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const data = await getStoreData(params.slug);
  if (!data) return { robots: { index: false, follow: false } };
  return buildPublicStoreMetadata(data.store);
}

const LEGACY_STORE_SLUGS: Record<string, string> = {
  "demo-aymira-giyim": "kiralik-aymira-giyim",
  "demo-lezzet-duragi": "kiralik-lezzet-duragi",
  "demo-nova-kuafor": "kiralik-nova-kuafor",
  "demo-teknofix": "kiralik-teknofix",
};

export default async function StorePage(props: PageProps) {
  const params = await props.params;

  const legacySlug = LEGACY_STORE_SLUGS[params.slug];
  if (legacySlug) {
    permanentRedirect(`/v/${legacySlug}`);
  }

  const data = await getStoreData(params.slug);
  if (!data) {
    notFound();
  }

  const model = await buildVitrinRenderModel({
    store: data.store,
    articles: data.articles,
    visibleProducts: data.visibleProducts,
    categories: data.categories,
    ownerTemplatePreview: false,
    pasifKartvizit: data.pasifKartvizit,
    markaRafiAcik: data.markaRafiAcik,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(model.jsonLd) }}
      />
      <VitrinGorunumProvider
        vitrinTemplate={model.vitrinTemplate}
        productCardSize={model.productCardSize}
        heroImage={String(model.profileViewProps.heroImage ?? "")}
      >
        <VitrinProfileView
          {...model.profileViewProps}
          vitrinTemplate={model.vitrinTemplate}
          productCardSize={model.productCardSize}
          catalog={
            <ProductCatalog
              {...model.catalogProps}
              productCardSize={model.productCardSize}
              trackingEnabled={true}
              isOwner={false}
              isOwnerMode={false}
            />
          }
          isPreviewMode={false}
          isPublished={data.store.is_published}
          ownerMode={false}
          isDemo={Boolean(data.store.is_demo)}
        />
      </VitrinGorunumProvider>
    </>
  );
}

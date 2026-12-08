import { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { renewOwnerSessionFromGuestDevice } from "@/lib/guestDeviceSession";
import {
  deriveCollections,
  getProductUrlSlug,
  isPublicCatalogProduct,
  normalizeExternalUrl,
  normalizeWhatsappDigits,
  safeParseJson,
  type ProductItem,
} from "@/lib/products";
import { buildSiteUrl, getSiteUrl } from "@/lib/siteUrl";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { getVitrinCopy, normalizeAddressDisplay } from "@/lib/vitrinCopy";
import {
  formatTodayLine,
  formatWeekLines,
  resolveOpenState,
  resolveWeekMap,
  toOpeningHoursSpecification,
} from "@/lib/workingHours";
import ProductCatalog from "./ProductCatalog";
import VitrinProfileView from "./VitrinProfileView";
import OwnerWorkspaceShell, { WorkingDraftData } from "./OwnerWorkspaceShell";
import { VixrexAvatar } from "./components/VixrexAvatar";
import { parseAssistantHandoff } from "@/lib/assistantHandoff";
import { loadAssistantMessagesForStore, loadOwnerFlowStateForStore } from "@/lib/assistantConversationServer";
import { resolveVitrinProfile } from "@/lib/vitrinProfile";
import { normalizeProductMetadata } from "@/lib/productRichData";
import { gorselIzinBekliyorMu } from "@/lib/faturaGorselHakDenetimi";
import {
  PUBLIC_STORE_SELECT,
  PUBLIC_STORE_SELECT_WITH_VERIFICATION,
} from "@/lib/publicStoreSelect";

export const revalidate = 60;
// generateStaticParams yalnızca yayınlı slug'ları önceden üretiyor. Sahip
// oturumu çerezi okunduğu için sayfa isteğe göre değişiyor
// — Next.js bu ikisini aynı anda "statik" modda çalıştırmaya çalışınca
// DYNAMIC_SERVER_USAGE hatasıyla çöküyordu (canlıda doğrulandı). Route'u
// tamamen dinamik yapmak bu çakışmayı ortadan kaldırıyor; asıl veri sorgusu
// zaten unstable_cache ile ayrıca 60sn önbelleklendiği için performans kaybı
// sınırlı.
export const dynamic = "force-dynamic";

export async function generateStaticParams() {
  const { data: stores } = await supabase
    .from("stores")
    .select("slug")
    .eq("is_published", true);

  return (stores || []).map((store: { slug: string }) => ({ slug: store.slug }));
}

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

interface GalleryItem {
  id?: string;
  imageUrl: string;
  title?: string;
}

interface MarketplaceLinkItem {
  id?: string;
  platform: string;
  url: string;
  subtitle?: string;
}

interface PublicStoreRow {
  id: string;
  slug: string;
  name: string;
  business_type: string | null;
  description: string | null;
  corporate_bio: string | null;
  whatsapp: string | null;
  phone: string | null;
  email: string | null;
  hero_badge: string | null;
  instagram: string | null;
  website: string | null;
  address: string | null;
  status: string | null;
  marketplace_links: unknown;
  gallery_items: unknown;
  faq_items: unknown;
  about_kicker: string | null;
  about_title: string | null;
  about_image_url: string | null;
  about_image_caption: string | null;
  about_values: unknown;
  gallery_section_kicker: string | null;
  gallery_section_title: string | null;
  show_storefront_rating: boolean | null;
  show_directions_link: boolean | null;
  references_link: string | null;
  shelf_image_url: string | null;
  logo_url: string | null;
  working_hours: unknown;
  is_published: boolean;
  is_demo?: boolean | null;
  kategori: string | null;
  latitude: number | null;
  longitude: number | null;
  google_business_link: string | null;
  business_verified_at?: string | null;
  product_storage_version: number | null;
  theme_preset?: string | null;
  rating_score?: number | null;
  review_count?: number | null;
  featured_banner_label: string | null;
  featured_banner_title: string | null;
  featured_banner_description: string | null;
  featured_banner_image_url: string | null;
  featured_banner_price_text: string | null;
  hero_location_text: string | null;
  map_label: string | null;
  province_name: string | null;
  district_name: string | null;
  neighborhood_name: string | null;
  category_section_title: string | null;
  product_section_title: string | null;
  gallery_action_label: string | null;
  gallery_action_href: string | null;
  blog_section_kicker: string | null;
  blog_section_title: string | null;
  faq_section_kicker: string | null;
  faq_section_title: string | null;
  faq_section_description: string | null;
  section_visibility: Record<string, boolean> | null;
}

interface CategoryRow {
  id: string;
  name: string;
}

interface OwnerCatalogData {
  categories: CategoryRow[];
  products: Array<Record<string, unknown>>;
}

const OWNER_TEMPLATE_FALLBACK_KEYS: ReadonlyArray<keyof PublicStoreRow> = [
  "name",
  "logo_url",
  "whatsapp",
  "phone",
  "address",
  "working_hours",
  "province_name",
  "district_name",
];

function bosGorunumDegeri(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === "string" && value.trim() === "");
}

function maskVariantImages(variants: unknown): unknown {
  if (!Array.isArray(variants)) return variants;
  return variants.map((variant) =>
    variant && typeof variant === "object"
      ? { ...(variant as Record<string, unknown>), imageUrls: [] }
      : variant,
  );
}

/**
 * Kiralanan demo vitrinde gerçek işletme kimliği DB'ye bilinçli olarak boş
 * yazılır. Ancak sahip ekranı bu yüzden satın alınan/incelemede görülen kaliteli
 * vitrini boş bir şantiye gibi göstermemeli. Bu fonksiyon yalnız GÖRÜNÜM için
 * şablondaki örnek kimliği boş alanlara taşır; draft_data değişmez, hazırlık
 * motoru ve yayın kapısı gerçek esnaf bilgisini istemeye devam eder.
 */
function ownerGorunumunuSablonlaTamamla(
  draftStore: PublicStoreRow,
  templateStore: PublicStoreRow,
): { store: PublicStoreRow; ornekKullanildi: boolean } {
  const merged = { ...draftStore };
  let ornekKullanildi = false;

  for (const key of OWNER_TEMPLATE_FALLBACK_KEYS) {
    if (bosGorunumDegeri(merged[key]) && !bosGorunumDegeri(templateStore[key])) {
      (merged as Record<string, unknown>)[key] = templateStore[key];
      ornekKullanildi = true;
    }
  }

  // Klon satırında status='draft' teknik durumdur; müşteri vitrininin açık/
  // kapalı rozetini bozmasın. Bu da yalnız render değeri, DB'ye yazılmaz.
  if (merged.status === "draft" && templateStore.status) {
    merged.status = templateStore.status;
    ornekKullanildi = true;
  }

  return { store: merged, ornekKullanildi };
}

async function _buildStoreDataBundle(
  store: PublicStoreRow,
  ownerCatalog: OwnerCatalogData | null = null,
) {
  const slug = store.slug;
  try {
    const storeId = store.id;

    const [bookingResult, articlesResult] = await Promise.all([
      supabase
        .from("booking_settings")
        .select("is_enabled, capacity, working_hours, lunch_break")
        .eq("store_slug", slug)
        .maybeSingle(),
      supabase
        .from("store_articles")
        .select("id, slug, title, summary, content")
        .eq("store_slug", slug)
        .eq("status", "published")
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(3),
    ]);

    let categories: CategoryRow[];
    let productRows: Array<Record<string, unknown>>;

    if (ownerCatalog) {
      // Yayınlanmamış sahip taslağında normal public RLS ürün/kategorileri
      // gizler. Owner session tokenı doğrulanmış dar RPC'den gelen katalog
      // kullanılır; public RLS gevşetilmez.
      categories = ownerCatalog.categories;
      productRows = ownerCatalog.products;
    } else {
      const [categoryResult, productResult] = await Promise.all([
        supabase
          .from("product_categories")
          .select("id,name")
          .eq("store_id", storeId)
          .eq("is_active", true)
          .order("sort_order"),
        supabase
          .from("products")
          .select(
            "id,name,slug,description,price_text,price_amount,old_price_amount,badge_tag,fulfillment_region,currency,stock_status,stock_quantity,brand,barcode,variants,image_urls,category_id,is_visible,is_active,source_type,sort_order,metadata"
          )
          .eq("store_id", storeId)
          .eq("is_active", true)
          .eq("is_visible", true)
          .order("sort_order", { ascending: true })
          .order("id", { ascending: true }),
      ]);
      categories = (categoryResult.data || []) as CategoryRow[];
      productRows = (productResult.data || []) as Array<Record<string, unknown>>;
    }

    const gorselIzinDurumlari = new Map<string, boolean>();
    let kanitSorguBasarisiz = false;
    try {
      const urunKimlikleri = productRows
        .map((p: Record<string, unknown>) => String(p.id ?? ""))
        .filter(Boolean);
      if (urunKimlikleri.length > 0) {
        const { data: kanitSatirlari, error: kanitHatasi } = await supabase
          .from("products")
          .select("id,fatura_kanit")
          .in("id", urunKimlikleri);
        if (kanitHatasi || !Array.isArray(kanitSatirlari)) {
          kanitSorguBasarisiz = true;
        } else {
          for (const satir of kanitSatirlari) {
            const bekliyor = gorselIzinBekliyorMu(
              (satir as { fatura_kanit?: unknown }).fatura_kanit,
            );
            if (bekliyor !== undefined) {
              gorselIzinDurumlari.set(String((satir as { id?: unknown }).id ?? ""), bekliyor);
            }
          }
        }
      }
    } catch {
      gorselIzinDurumlari.clear();
      kanitSorguBasarisiz = true;
    }

    const categoryMap = new Map<string, string>();
    categories.forEach((cat) => {
      categoryMap.set(cat.id, cat.name);
    });

    const visibleProducts = productRows
      .filter((p: Record<string, unknown>) => (p.name as string)?.trim())
      .map((p: Record<string, unknown>) => {
        const telifBekliyor =
          gorselIzinDurumlari.get(String(p.id ?? "")) === true ||
          (kanitSorguBasarisiz && p.source_type === "invoice");
        const gorselGizli = !ownerCatalog && telifBekliyor;
        return {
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
          variants: gorselGizli ? maskVariantImages(p.variants) : p.variants,
          oldPriceAmount: (p.old_price_amount as number | null) ?? null,
          badgeTag: (p.badge_tag as string | null) ?? null,
          fulfillmentRegion: (p.fulfillment_region as string | null) ?? null,
          imageUrls: gorselGizli
            ? []
            : Array.isArray(p.image_urls)
              ? (p.image_urls as string[])
              : [],
          categoryId: (p.category_id as string) || undefined,
          category:
            (p.category_id ? categoryMap.get(p.category_id as string) : undefined) ||
            undefined,
          stockStatus: (p.stock_status as string) || undefined,
          isVisible: p.is_visible as boolean,
          source: p.source_type as string,
          metadata: p.metadata,
          gorselIzinBekliyor: telifBekliyor,
        };
      })
      .filter((p: ProductItem) =>
        Boolean(ownerCatalog) ? Boolean(p.name?.trim()) : isPublicCatalogProduct(p),
      );

    return {
      store,
      bookingSettings: bookingResult.data,
      articles: articlesResult.data || [],
      visibleProducts,
      categories,
    };
  } catch (err) {
    console.error(`Store data fetch error for slug=${slug}:`, err);
    throw err;
  }
}

async function _getStoreData(slug: string) {
  let result = await supabase
    .from("stores")
    .select(PUBLIC_STORE_SELECT_WITH_VERIFICATION)
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  // Migration ile Vercel deploy'u kısa süreli farklı sırada çalışırsa vitrin
  // kapanmasın; yalnız rozet geçici olarak gösterilmez.
  if (
    result.error &&
    (result.error.code === "42703" ||
      result.error.message.includes("business_verified_at"))
  ) {
    result = await supabase
      .from("stores")
      .select(PUBLIC_STORE_SELECT)
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle();
  }

  const { data, error: storeError } = result;
  if (storeError) {
    console.error(`Public store query failed for slug=${slug}:`, storeError);
    throw storeError;
  }
  if (!data) return null;

  return _buildStoreDataBundle(data as unknown as PublicStoreRow);
}

const getStoreData = (slug: string) =>
  unstable_cache(
    () => _getStoreData(slug),
    [`store-${slug}-v2`],
    { tags: [`store-${slug}`, `products-${slug}`], revalidate: 300 }
  )();

// getStorePreviewData KALDIRILDI (Commit 12): kalıcı edit_token ile açılan
// önizleme yolu tamamen kapatıldı. Taslağı görmenin tek yolu doğrulanmış
// sahip oturumudur — aşağıdaki getWorkingDraft.

/// Sahip çalışma alanı: get_working_draft_for_session RPC'si ile çalışma taslağını getirir.
/// HMAC çerezi doğrulanır; session_token çerezden okunur; yetki owner_sessions tablosundan gelir.
async function getWorkingDraft(sessionToken: string): Promise<WorkingDraftData | null> {
  const { data, error } = await supabase.rpc("get_working_draft_for_session", {
    p_session_token: sessionToken,
  });

  if (error) {
    console.error(`Working draft query failed:`, error);
    return null;
  }
  if (!data) return null;

  const draft = data as unknown as WorkingDraftData;

  // Kiralık şablon vitrinin premium süresi aktif mi — SUNUCUDA hesaplanır.
  // İstemci render'ında Date.now() çağırmak React purity kuralını bozar
  // (react-hooks/purity); premium kapısı zaten RPC'de (PREMIUM_REQUIRED),
  // bu değer yalnız PublishBar düğmesinin dürüst etiketidir.
  const premiumBitis = draft.draft_data?.premium_expires_at;
  draft.is_premium_active = Boolean(
    typeof premiumBitis === "string" &&
      premiumBitis.trim().length > 0 &&
      new Date(premiumBitis).getTime() > Date.now()
  );

  return draft;
}

async function getOwnerCatalog(sessionToken: string): Promise<OwnerCatalogData | null> {
  const { data, error } = await supabase.rpc("get_owner_catalog_for_session", {
    p_session_token: sessionToken,
  });
  if (error || !data) {
    console.error("Owner catalog query failed:", error);
    return null;
  }

  const raw = data as { categories?: unknown; products?: unknown };
  return {
    categories: Array.isArray(raw.categories) ? (raw.categories as CategoryRow[]) : [],
    products: Array.isArray(raw.products)
      ? (raw.products as Array<Record<string, unknown>>)
      : [],
  };
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const ownerToken = (await cookies()).get(OWNER_SESSION_COOKIE)?.value;
  const ownerSession = verifyOwnerSession(ownerToken, params.slug);
  if (ownerSession) {
    return { robots: { index: false, follow: false } };
  }

  const data = await getStoreData(params.slug);
  if (!data) return { robots: { index: false, follow: false } };

  const { store } = data;

  // #345: demo/örnek vitrinler indekslenmez. Bunlar gerçek bir işletme
  // değil, kiralanmayı bekleyen şablonlar — arama sonuçlarında gerçek
  // müşteri vitrinleriyle yarışırlarsa hem kullanıcıyı yanıltır hem de
  // aynı içeriği çoğaltmış oluruz. `follow` açık bırakılıyor: sayfadaki
  // gerçek ürün/yazı bağlantıları değerini taşımaya devam etsin.
  const title = `${store.name} - Vixrex`;
  const description =
    store.description || store.corporate_bio || `${store.name} Dijital Vitrini`;
  const image = store.shelf_image_url || store.logo_url || "";
  const canonicalPath = `/v/${store.slug}`;
  const canonicalUrl = buildSiteUrl(canonicalPath);
  const ogImages = image
    ? [{ url: image.startsWith("http") ? image : buildSiteUrl(image) }]
    : [{ url: buildSiteUrl("/opengraph-image"), width: 1200, height: 630, alt: title }];

  return {
    title,
    description,
    ...(store.is_demo ? { robots: { index: false, follow: true } } : { robots: { index: true, follow: true } }),
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "Vixrex",
      locale: "tr_TR",
      images: ogImages,
      type: "profile",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImages.map((item) => item.url),
    },
  };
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

  const cookieStore = await cookies();
  const sp = await props.searchParams;
  const editorNiyeti = sp.editor === "1" || sp.owner === "true";
  // DİKKAT: bu çerezin TAMAMI (imzalı paket), oturum tokenının kendisi DEĞİL.
  // Gerçek 64 hex karakterlik token paketin içindedir ve yalnız
  // verifyOwnerSession() ile çıkarılır. İkisine aynı ad verilirse RPC'ye
  // yanlış değer gider ve INVALID_SESSION_TOKEN alınır.
  const ownerSessionCookie = cookieStore.get(OWNER_SESSION_COOKIE)?.value;
  let activeOwnerSessionCookie = ownerSessionCookie;
  let ownerSession = ownerSessionCookie
    ? verifyOwnerSession(ownerSessionCookie, params.slug)
    : null;
  let guestSessionRenewed = false;

  if (!ownerSession) {
    const yenilenen = await renewOwnerSessionFromGuestDevice(cookieStore, params.slug);
    if (yenilenen) {
      ownerSession = yenilenen.session;
      activeOwnerSessionCookie = yenilenen.yeniCerez;
      guestSessionRenewed = true;
    }
  }

  let isOwnerMode = Boolean(ownerSession);

  let data;
  let draft: WorkingDraftData | null = null;
  let ownerCatalog: OwnerCatalogData | null = null;
  let ownerTemplatePreview = false;
  let sessionExpiresAt: number | null = null;

  if (isOwnerMode && ownerSession && ownerSessionCookie) {
    // RPC'ye çerez değil, paketin içinden çıkarılan gerçek token gider.
    draft = await getWorkingDraft(ownerSession.sessionToken);

    // 15 dakikalık DB oturumu düştüyse 14 günlük misafir cihaz bağından yenile.
    if (!draft && !guestSessionRenewed) {
      const yenilenen = await renewOwnerSessionFromGuestDevice(cookieStore, params.slug);
      if (yenilenen) {
        ownerSession = yenilenen.session;
        activeOwnerSessionCookie = yenilenen.yeniCerez;
        guestSessionRenewed = true;
        draft = await getWorkingDraft(ownerSession.sessionToken);
      }
    }
  } else if (isOwnerMode && ownerSession && activeOwnerSessionCookie) {
    // Kısa süreli sahip çerezi düşmüş ama 14 günlük misafir cihaz bağı yenilemiş.
    draft = await getWorkingDraft(ownerSession.sessionToken);
  }

  if (isOwnerMode && ownerSession && activeOwnerSessionCookie) {
    // Fail-closed: draft yüklenemezse owner modunu kapat
    if (!draft) {
      isOwnerMode = false;
    } else {
      if (!editorNiyeti && (await getStoreData(params.slug))) {
        isOwnerMode = false;
      }
      ownerCatalog = await getOwnerCatalog(ownerSession.sessionToken);

      if (ownerSession) {
        try {
          const payloadPart = activeOwnerSessionCookie.split(".")[0];
          const decoded = JSON.parse(
            Buffer.from(payloadPart.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf-8")
          );
          sessionExpiresAt = decoded.exp ?? null;
        } catch {
          sessionExpiresAt = null;
        }
      }
    }
  }

  if (isOwnerMode && draft) {
    if (draft.draft_data) {
      let ownerDisplayStore = {
        ...draft.draft_data,
        id: draft.store_id,
        slug: draft.slug,
        is_published: draft.draft_data.is_published === true,
      } as unknown as PublicStoreRow;

      const sourceSlug = String(draft.draft_data.cloned_from_slug || "").trim();
      if (sourceSlug) {
        const templateBundle = await getStoreData(sourceSlug);
        if (templateBundle?.store) {
          const merged = ownerGorunumunuSablonlaTamamla(
            ownerDisplayStore,
            templateBundle.store,
          );
          ownerDisplayStore = merged.store;
          ownerTemplatePreview = merged.ornekKullanildi;
        }
      }

      data = await _buildStoreDataBundle(ownerDisplayStore, ownerCatalog);
    } else {
      data = await getStoreData(params.slug);
    }
  } else {
    data = await getStoreData(params.slug);
    if (
      data &&
      ownerSession &&
      draft?.store_id === ownerSession.storeId &&
      ownerCatalog &&
      ownerCatalog.products.length > 0
    ) {
      data = await _buildStoreDataBundle(data.store, ownerCatalog);
    }
  }

  const assistantHandoff = draft
    ? parseAssistantHandoff(draft.assistant_handoff)
    : null;

  if (!data) {
    notFound();
  }

  const assistantHistory =
    isOwnerMode && draft
      ? await loadAssistantMessagesForStore(params.slug, ownerSession?.storeId ?? null)
      : { conversationId: null, messages: [] };
  const ownerFlowState =
    isOwnerMode && draft
      ? await loadOwnerFlowStateForStore(params.slug, ownerSession?.storeId ?? null)
      : null;

  const { store, bookingSettings, articles, visibleProducts: rawVisibleProducts, categories } = data;
  const isOwner = Boolean(ownerSession && draft?.store_id === ownerSession.storeId);
  const visibleProducts = isOwner
    ? rawVisibleProducts
    : rawVisibleProducts.map((p) =>
        p.gorselIzinBekliyor
          ? { ...p, imageUrls: [], variants: maskVariantImages(p.variants) }
          : p,
      );
  const storeIsPublished = store.is_published === true;
  const taslakUrunSayisi = visibleProducts.filter((p) => p.isVisible === false).length;
  const faturaKurulumModu = sp.fatura === "1" && !storeIsPublished && visibleProducts.length > 0;
  const yeniYayinlandi = sp.yayinlandi === "1" && storeIsPublished;

  const galleryItems = safeParseJson<GalleryItem>(store.gallery_items);
  const marketplaceLinks = safeParseJson<MarketplaceLinkItem>(store.marketplace_links);
  const faqItems = safeParseJson<{ id?: string; question?: string; answer?: string }>(
    store.faq_items
  )
    .map((item) => ({
      id: String(item.id || ""),
      question: String(item.question || "").trim(),
      answer: String(item.answer || "").trim(),
    }))
    .filter((item) => item.question && item.answer);
  const aboutValues = safeParseJson<{ id?: string; title?: string; description?: string }>(
    store.about_values
  )
    .map((item) => ({
      id: String(item.id || ""),
      title: String(item.title || "").trim(),
      description: String(item.description || "").trim(),
    }))
    .filter((item) => item.title && item.description);
  const aboutSection = {
    kicker: String(store.about_kicker || "").trim(),
    title: String(store.about_title || "").trim(),
    body: String(store.corporate_bio || "").trim(),
    imageUrl: String(store.about_image_url || "").trim(),
    imageCaption: String(store.about_image_caption || "").trim(),
    values: aboutValues,
  };
  const gallerySection = {
    kicker: String(store.gallery_section_kicker || "").trim(),
    title: String(store.gallery_section_title || "").trim(),
    items: galleryItems
      .map((item) => ({
        id: item.id,
        imageUrl: String(item.imageUrl || "").trim(),
        title: String(item.title || "").trim(),
      }))
      .filter((item) => item.imageUrl),
  };
  const showDirectionsLink = store.show_directions_link !== false;
  const showStorefrontRating = store.show_storefront_rating === true;
  const ratingScore =
    typeof store.rating_score === "number" ? store.rating_score : null;
  const reviewCount =
    typeof store.review_count === "number" ? store.review_count : null;

  const siteUrl = getSiteUrl();
  const publicUrl = buildSiteUrl(`/v/${store.slug}`);
  const heroImage = store.shelf_image_url || "";
  const hasPhysicalLocation =
    store.address && store.latitude != null && store.longitude != null;
  const isBookingEnabled = bookingSettings?.is_enabled ?? false;
  const whatsappDigits = normalizeWhatsappDigits(store.whatsapp);
  const waBaseUrl = whatsappDigits ? `https://wa.me/${whatsappDigits}` : null;
  const whatsappActionUrl = waBaseUrl
    ? `${waBaseUrl}?text=${encodeURIComponent(`Merhaba, ${store.name} vitrininiz hakkında bilgi almak istiyorum.`)}`
    : null;
  const displayPhone = String(store.phone || "").trim();
  const phoneDigits = normalizeWhatsappDigits(displayPhone);
  const phoneUrl = phoneDigits ? `tel:+${phoneDigits}` : null;
  const displayEmail = String(store.email || "").trim();
  const displayHeroBadge = ownerTemplatePreview
    ? "ÖRNEK GÖRÜNÜM · DOKUNUP DEĞİŞTİR"
    : String(store.hero_badge || "").trim();
  const phoneDigitsForSchema = phoneDigits || whatsappDigits;
  const featuredBanner = (() => {
    const label = String(store.featured_banner_label || "").trim();
    const title = String(store.featured_banner_title || "").trim();
    const description = String(store.featured_banner_description || "").trim();
    const priceText = String(store.featured_banner_price_text || "").trim();
    const imageUrl = String(store.featured_banner_image_url || "").trim();
    if (!label && !title && !description && !priceText && !imageUrl) {
      return null;
    }
    return { label, title, description, priceText, imageUrl };
  })();
  const instagramValue = String(store.instagram || "").trim();
  const instagramUrl = (() => {
    if (!instagramValue) return null;
    if (/instagram\.com/i.test(instagramValue)) {
      return normalizeExternalUrl(instagramValue);
    }
    const username = instagramValue.replace(/^@/, "").replace(/\//g, "").trim();
    return username ? `https://instagram.com/${username}` : null;
  })();
  const websiteUrl = normalizeExternalUrl(store.website);
  const referencesUrl = normalizeExternalUrl(store.references_link);
  const googleBusinessUrl = normalizeExternalUrl(store.google_business_link);
  const canonicalBranchCode = `VIXREX-${store.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const canonicalStoreMapUrl =
    googleBusinessUrl ||
    (store.address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(store.address)}`
      : hasPhysicalLocation
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${store.name} ${store.latitude},${store.longitude}`)}`
        : null);
  const mapsUrl = showDirectionsLink ? canonicalStoreMapUrl : null;
  const mapsEmbedUrl =
    store.latitude != null && store.longitude != null
      ? `https://maps.google.com/maps?q=${store.latitude},${store.longitude}&output=embed`
      : store.address
        ? `https://maps.google.com/maps?q=${encodeURIComponent(store.address)}&output=embed`
        : null;
  // Hizmet vitrini mi? Tum gorunur kayitlar hizmet sablonundaysa arayuzde
  // "urun" degil "hizmet" dili kullanilir. Yeni sorgu yok; cekilmis veriden.
  const isServiceStore =
    visibleProducts.length > 0 &&
    visibleProducts.every(
      (p) => normalizeProductMetadata(p.metadata).itemKind === "service"
    );
  const rawCollections = deriveCollections(visibleProducts);
  const collections = rawCollections.map((col) => {
    const firstProduct = visibleProducts.find(
      (p) => p.category === col.name && Array.isArray(p.imageUrls) && (p.imageUrls as string[]).length > 0
    );
    const imageUrl = (firstProduct?.imageUrls as string[] | undefined)?.[0] ?? undefined;
    return { ...col, imageUrl };
  });
  const vitrinProfile = resolveVitrinProfile(store.kategori, store.business_type);
  const vitrinCopy = getVitrinCopy(vitrinProfile.id);
  const displayDescription =
    store.description ||
    store.corporate_bio ||
    vitrinCopy.defaultBio(store.name);
  const displayAddress = normalizeAddressDisplay(store.address);

  const categoryLower = (store.kategori || "").toLowerCase();
  let businessType = "LocalBusiness";
  if (categoryLower.includes("kuaför") || categoryLower.includes("hair")) {
    businessType = "HairSalon";
  } else if (
    categoryLower.includes("güzellik") ||
    categoryLower.includes("beauty") ||
    categoryLower.includes("bakım")
  ) {
    businessType = "BeautySalon";
  }

  const weekMap = resolveWeekMap(
    (bookingSettings as { working_hours?: unknown } | null)?.working_hours,
    store.working_hours,
  );
  const workingHoursToday = weekMap ? formatTodayLine(weekMap) : null;
  const workingHoursWeek = weekMap ? formatWeekLines(weekMap) : [];
  const openState = resolveOpenState(weekMap, store.status);
  const displayStatus = openState.detail
    ? `${openState.label} · ${openState.detail}`
    : openState.label;

  const breadcrumbSchema = {
    "@type": "BreadcrumbList",
    "@id": `${publicUrl}#breadcrumb`,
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
        item: publicUrl,
      },
    ],
  };

  const openingHoursSpecification = weekMap
    ? toOpeningHoursSpecification(weekMap)
    : undefined;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": businessType,
        "@id": `${publicUrl}#store`,
        name: store.name,
        branchCode: canonicalBranchCode,
        description: store.description || store.corporate_bio,
        image: store.shelf_image_url || store.logo_url,
        logo: store.logo_url,
        telephone: phoneDigitsForSchema ? `+${phoneDigitsForSchema}` : undefined,
        url: publicUrl,
        address:
          hasPhysicalLocation || store.address || store.district_name || store.province_name
            ? {
                "@type": "PostalAddress",
                ...(displayAddress || store.address
                  ? { streetAddress: displayAddress || store.address }
                  : {}),
                ...(store.district_name ? { addressLocality: store.district_name } : {}),
                ...(store.province_name ? { addressRegion: store.province_name } : {}),
                addressCountry: "TR",
              }
            : undefined,
        geo: hasPhysicalLocation
          ? {
              "@type": "GeoCoordinates",
              latitude: store.latitude,
              longitude: store.longitude,
            }
          : undefined,
        hasMap: canonicalStoreMapUrl || undefined,
        openingHoursSpecification: openingHoursSpecification,
      },
      {
        "@type": "WebPage",
        "@id": `${publicUrl}#webpage`,
        url: publicUrl,
        name: `${store.name} | Vixrex`,
        description: store.description || store.corporate_bio,
      },
      ...(visibleProducts.length > 0
        ? [
            {
              "@type": "ItemList",
              "@id": `${publicUrl}#products`,
              name: `${store.name} ürünleri`,
              itemListElement: visibleProducts.slice(0, 12).map((product, index) => {
                return {
                  "@type": "ListItem",
                  position: index + 1,
                  url: buildSiteUrl(
                    `/v/${store.slug}/urun/${getProductUrlSlug(product, index)}`
                  ),
                  name: product.name,
                };
              }),
            },
          ]
        : []),
      breadcrumbSchema,
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(jsonLd) }}
      />
      <VitrinProfileView
        storeName={store.name}
        storeSlug={store.slug}
        kategori={store.kategori}
        businessType={store.business_type}
        status={displayStatus}
        isClosed={!openState.isOpen}
        logoUrl={store.logo_url}
        heroImage={heroImage}
        heroBadge={displayHeroBadge || null}
        isBusinessVerified={Boolean(store.business_verified_at)}
        description={displayDescription}
        corporateBio={store.corporate_bio}
        address={displayAddress}
        phone={displayPhone || null}
        phoneUrl={phoneUrl}
        email={displayEmail || null}
        featuredBanner={featuredBanner}
        aboutSection={aboutSection}
        gallerySection={gallerySection}
        faqItems={faqItems}
        showStorefrontRating={showStorefrontRating}
        ratingScore={ratingScore}
        reviewCount={reviewCount}
        workingHoursToday={workingHoursToday}
        workingHoursWeek={workingHoursWeek}
        googleBusinessLink={store.google_business_link}
        publicUrl={publicUrl}
        whatsappUrl={whatsappActionUrl}
        instagramUrl={instagramUrl}
        websiteUrl={websiteUrl}
        mapsUrl={mapsUrl}
        mapsEmbedUrl={mapsEmbedUrl}
        referencesUrl={referencesUrl}
        isBookingEnabled={isBookingEnabled}
        profile={vitrinProfile}
        collections={collections}
        productCount={visibleProducts.length}
        isServiceStore={isServiceStore}
        sectionVisibility={store.section_visibility}
        heroLocationText={store.hero_location_text}
        mapLabel={store.map_label}
        provinceName={store.province_name}
        districtName={store.district_name}
        neighborhoodName={store.neighborhood_name}
        categorySectionTitle={store.category_section_title}
        productSectionTitle={store.product_section_title}
        galleryActionLabel={store.gallery_action_label}
        galleryActionHref={store.gallery_action_href}
        blogSectionKicker={store.blog_section_kicker}
        blogSectionTitle={store.blog_section_title}
        faqSectionKicker={store.faq_section_kicker}
        faqSectionTitle={store.faq_section_title}
        faqSectionDescription={store.faq_section_description}
        galleryItems={gallerySection.items}
        marketplaceLinks={marketplaceLinks}
        articles={articles}
        catalog={
          <ProductCatalog
            storeSlug={store.slug}
            storeName={store.name}
            whatsappBaseUrl={waBaseUrl}
            storeLocationText={displayAddress}
            storeMapsUrl={mapsUrl}
            storeDistrictName={store.district_name}
            storeNeighborhoodName={store.neighborhood_name}
            storeProvinceName={store.province_name}
            trackingEnabled={!isOwnerMode}
            isOwner={isOwner}
            isOwnerMode={isOwnerMode}
            products={visibleProducts}
            categoryMap={(categories || []).map((c) => ({ id: c.id, name: c.name }))}
            fallbackImage={store.logo_url || "/images/vixrex_v_crystal_mascot.webp"}
            storeInitial={store.name?.trim()?.[0]?.toUpperCase() || "V"}
          />
        }
        isPreviewMode={isOwnerMode}
        isPublished={store.is_published}
        ownerMode={isOwnerMode}
        // Yalnız sahip modunda: hangi alanın boş olduğunu bilmek için.
        // Ziyaretçi isteğinde undefined kalır, "bu bölüme eklenebilir"
        // şeridi hiç çizilmez (bkz. BolumEksikleri).
        ownerDraft={
          isOwnerMode
            ? ((draft?.draft_data ?? {}) as Record<string, unknown>)
            : undefined
        }
        isDemo={Boolean(store.is_demo)}
      />
      {!isOwnerMode &&
      !editorNiyeti &&
      ownerSession &&
      draft?.store_id === ownerSession.storeId &&
      draft.slug === store.slug ? (
        <Link
          href={`/v/${encodeURIComponent(store.slug)}?editor=1`}
          prefetch={false}
          aria-label="Vixrex Asistan ile düzenle"
          className="fixed bottom-5 right-5 z-40 flex items-center justify-center p-0 bg-transparent border-0 cursor-pointer transition-transform duration-300 hover:scale-110 active:scale-95 group focus:outline-none"
        >
          <VixrexAvatar size={72} variant="fab" decorative />
          <span className="sr-only">Vixrex Asistan ile düzenle</span>
        </Link>
      ) : null}
      {isOwnerMode ? (
        <OwnerWorkspaceShell
          storeName={store.name}
          storeSlug={store.slug}
          bookingSettings={bookingSettings as Record<string, unknown> | null}
          campaignBanner={featuredBanner}
          kategori={store.kategori}
          businessType={store.business_type}
          status={displayStatus}
          isClosed={!openState.isOpen}
          logoUrl={store.logo_url}
          heroImage={heroImage}
          heroBadge={displayHeroBadge || null}
          description={displayDescription}
          corporateBio={store.corporate_bio}
          address={displayAddress}
          phone={displayPhone || null}
          phoneUrl={phoneUrl}
          email={displayEmail || null}
          featuredBanner={featuredBanner}
          aboutSection={aboutSection}
          gallerySection={gallerySection}
          faqItems={faqItems}
          showStorefrontRating={showStorefrontRating}
          ratingScore={ratingScore}
          reviewCount={reviewCount}
          workingHoursToday={workingHoursToday}
          workingHoursWeek={workingHoursWeek}
          googleBusinessLink={store.google_business_link}
          publicUrl={publicUrl}
          whatsappUrl={whatsappActionUrl}
          instagramUrl={instagramUrl}
          websiteUrl={websiteUrl}
          mapsUrl={mapsUrl}
          mapsEmbedUrl={mapsEmbedUrl}
          referencesUrl={referencesUrl}
          isBookingEnabled={isBookingEnabled}
          profile={vitrinProfile}
          collections={collections}
          productCount={visibleProducts.length}
          isPublished={storeIsPublished}
          taslakUrunSayisi={taslakUrunSayisi}
          faturaKurulumModu={faturaKurulumModu}
          yeniYayinlandi={yeniYayinlandi}
          isServiceStore={isServiceStore}
          // Faz E (Tek Asistan planı): yönetim modu için ucuz sayaçlar —
          // yeni sorgu yok, zaten çekilmiş visibleProducts'tan türetiliyor.
          urunFiyatsizSayisi={visibleProducts.filter((p) => !p.price).length}
          urunAciklamasizSayisi={visibleProducts.filter((p) => !p.description?.trim()).length}
          galleryItems={gallerySection.items}
          marketplaceLinks={marketplaceLinks}
          articles={articles}
          isPreviewMode={true}
          draft={draft}
          sessionExpiresAt={sessionExpiresAt}
          assistantHandoff={assistantHandoff}
          flowState={ownerFlowState}
          initialAssistantMessages={assistantHistory.messages}
          initialAssistantConversationId={assistantHistory.conversationId}
          isDemo={Boolean(store.is_demo)}
          guestSessionRenewed={guestSessionRenewed}
        />
      ) : null}
    </>
  );
}

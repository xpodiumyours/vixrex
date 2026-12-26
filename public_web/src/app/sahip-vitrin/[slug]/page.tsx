import { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { faturaKanitTaslakSebebi } from "@/lib/richProductItem";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { renewOwnerSessionFromGuestDevice } from "@/lib/guestDeviceSession";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { parseAssistantHandoff } from "@/lib/assistantHandoff";
import { loadAssistantMessagesForStore, loadOwnerFlowStateForStore } from "@/lib/assistantConversationServer";
import {
  LEGACY_STORE_SLUGS,
  buildStoreDataBundleFromRow,
  buildVitrinRenderModel,
  getCachedPublicStoreData,
  type CategoryRow,
  type OwnerCatalogData,
  type PublicStoreRow,
} from "@/lib/vitrinStorefrontBundle";
import ProductCatalog from "@/app/v/[slug]/ProductCatalog";
import VitrinProfileView from "@/app/v/[slug]/VitrinProfileView";
import OwnerWorkspaceShell, { WorkingDraftData } from "@/app/v/[slug]/OwnerWorkspaceShell";
import { VitrinGorunumProvider } from "@/components/vitrin/VitrinGorunumProvider";
import { VixrexAvatar } from "@/app/v/[slug]/components/VixrexAvatar";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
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

  if (merged.status === "draft" && templateStore.status) {
    merged.status = templateStore.status;
    ornekKullanildi = true;
  }

  return { store: merged, ornekKullanildi };
}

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

export async function generateMetadata(): Promise<Metadata> {
  return { robots: { index: false, follow: false } };
}

export default async function OwnerStorePage(props: PageProps) {
  const params = await props.params;

  const legacySlug = LEGACY_STORE_SLUGS[params.slug];
  if (legacySlug) {
    permanentRedirect(`/v/${legacySlug}`);
  }

  const cookieStore = await cookies();
  const sp = await props.searchParams;
  const editorNiyeti =
    sp.editor === "1" ||
    sp.owner === "true" ||
    sp.fatura === "1" ||
    sp.yayinlandi === "1";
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
    draft = await getWorkingDraft(ownerSession.sessionToken);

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
    draft = await getWorkingDraft(ownerSession.sessionToken);
  }

  if (isOwnerMode && ownerSession && activeOwnerSessionCookie) {
    if (!draft) {
      isOwnerMode = false;
    } else {
      if (!editorNiyeti && (await getCachedPublicStoreData(params.slug))) {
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
        const templateBundle = await getCachedPublicStoreData(sourceSlug);
        if (templateBundle?.store) {
          const merged = ownerGorunumunuSablonlaTamamla(
            ownerDisplayStore,
            templateBundle.store,
          );
          ownerDisplayStore = merged.store;
          ownerTemplatePreview = merged.ornekKullanildi;
        }
      }

      data = await buildStoreDataBundleFromRow(ownerDisplayStore, ownerCatalog);
    } else {
      data = await getCachedPublicStoreData(params.slug);
    }
  } else {
    data = await getCachedPublicStoreData(params.slug);
    if (
      data &&
      ownerSession &&
      draft?.store_id === ownerSession.storeId &&
      ownerCatalog &&
      ownerCatalog.products.length > 0
    ) {
      data = await buildStoreDataBundleFromRow(data.store, ownerCatalog);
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

  const { store, categories } = data;
  const isOwner = Boolean(ownerSession && draft?.store_id === ownerSession.storeId);
  let visibleProducts = data.visibleProducts;

  if (isOwner && ownerSession) {
    const taslakUrunIdleri = visibleProducts
      .filter(
        (urun) =>
          urun.isVisible === false &&
          (!Array.isArray(urun.imageUrls) || urun.imageUrls.length === 0),
      )
      .map((urun) => String(urun.id || "").trim())
      .filter(Boolean);

    if (taslakUrunIdleri.length > 0) {
      try {
        const { data: kanitSatirlari } = await getSupabaseAdmin()
          .from("products")
          .select("id, fatura_kanit")
          .eq("store_id", ownerSession.storeId)
          .in("id", taslakUrunIdleri);
        const sebepHaritasi = new Map<string, string>();
        for (const kayit of kanitSatirlari ?? []) {
          const kayitNesnesi = kayit as { id?: unknown; fatura_kanit?: unknown };
          const kayitId = typeof kayitNesnesi.id === "string" ? kayitNesnesi.id : "";
          const sebep = faturaKanitTaslakSebebi(kayitNesnesi.fatura_kanit);
          if (kayitId && sebep) sebepHaritasi.set(kayitId, sebep);
        }
        if (sebepHaritasi.size > 0) {
          visibleProducts = visibleProducts.map((urun) => {
            const sebep = sebepHaritasi.get(String(urun.id || ""));
            return sebep ? { ...urun, taslakSebebi: sebep } : urun;
          });
        }
      } catch (kanitHatasi) {
        console.error(
          "[sahip-vitrin] Taslak nedeni okunamadı:",
          kanitHatasi instanceof Error ? kanitHatasi.message : "bilinmeyen hata",
        );
      }
    }
  }

  const storeIsPublished = store.is_published === true;
  const taslakUrunSayisi = visibleProducts.filter((p) => p.isVisible === false).length;
  const faturaKurulumModu = sp.fatura === "1" && !storeIsPublished && visibleProducts.length > 0;
  const yeniYayinlandi = sp.yayinlandi === "1" && storeIsPublished;

  const model = await buildVitrinRenderModel({
    store,
    articles: data.articles,
    visibleProducts,
    categories,
    ownerTemplatePreview,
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
              trackingEnabled={!isOwnerMode}
              isOwner={isOwner}
              isOwnerMode={isOwnerMode}
            />
          }
          isPreviewMode={isOwnerMode}
          isPublished={store.is_published}
          ownerMode={isOwnerMode}
          isDemo={Boolean(store.is_demo)}
        />
      </VitrinGorunumProvider>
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
          {...model.sharedStoreProps}
          isPublished={storeIsPublished}
          taslakUrunSayisi={taslakUrunSayisi}
          faturaKurulumModu={faturaKurulumModu}
          yeniYayinlandi={yeniYayinlandi}
          urunFiyatsizSayisi={visibleProducts.filter((p) => !p.price).length}
          urunAciklamasizSayisi={visibleProducts.filter((p) => !p.description?.trim()).length}
          isPreviewMode={true}
          draft={draft}
          sessionExpiresAt={sessionExpiresAt}
          assistantHandoff={assistantHandoff}
          flowState={ownerFlowState}
          initialAssistantMessages={assistantHistory.messages}
          initialAssistantConversationId={assistantHistory.conversationId}
          isDemo={Boolean(store.is_demo)}
          guestSessionRenewed={guestSessionRenewed}
          urunler={visibleProducts}
        />
      ) : null}
    </>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { sahipOturumuAc } from "@/lib/ownerCookie";
import type { User } from "@supabase/supabase-js";
import {
  taslagiOku,
  taslagiTemizle,
  type AsistanCevaplari,
} from "@/lib/landingAsistanAkisi";
import { importLandingFlowStateIfNeeded } from "@/lib/ownerFlowImport";
import type {
  OwnerProduct,
  OwnerProductCategory,
} from "@/components/owner/OwnerProductManager";
import { VitrinimEditor } from "@/components/owner/VitrinimEditor";
import { useAppShell } from "@/components/app/AppShellContext";
import {
  olusturmaGorunumKayitlari,
} from "@/lib/vitrinGorunumSablonu";
import {
  PUBLIC_STORE_SELECT,
  PUBLIC_STORE_SELECT_WITH_APPEARANCE,
  PUBLIC_STORE_SELECT_WITH_VERIFICATION,
} from "@/lib/publicStoreSelect";

interface Store {
  id: string;
  slug: string;
  name: string;
  is_published: boolean;
  kategori: string | null;
  updated_at: string | null;
  shelf_image_url?: string | null;
  section_visibility?: Record<string, unknown> | null;
  vitrin_template?: string | null;
  product_card_size?: string | null;
  products: OwnerProduct[];
  product_categories: OwnerProductCategory[];
}

interface BootstrapOwnerState {
  has_store?: boolean;
  slug?: string;
  reason?: string;
}

export const dynamic = "force-dynamic";

export default function AppPage() {
  const router = useRouter();
  const { refreshShellStatus } = useAppShell();
  // Oturum yalnız yönlendirme için okunuyor; ekranda gösterilmiyor.
  const [, setUser] = useState<User | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [olusturuyor, setOlusturuyor] = useState(false);
  const [yeniAd, setYeniAd] = useState("");
  const [hata, setHata] = useState("");
  const [workingDraft, setWorkingDraft] = useState<Record<string, unknown>>({});

  // Ana sayfadaki asistanla konuşulduysa cevaplar tarayıcı oturumunda
  // duruyor. Vitrin kurulurken doğrudan kullanılır; kullanıcıya aynı
  // soruları ikinci kez sormayız.
  const [asistanTaslagi, setAsistanTaslagi] = useState<AsistanCevaplari>({});

  const magazaDetayiniGetir = useCallback(async function magazaDetayiniGetir(
    slug: string,
    draftOverride?: Record<string, unknown> | null
  ): Promise<boolean> {
    let storeResult = await supabase
      .from("stores")
      .select(`${PUBLIC_STORE_SELECT_WITH_APPEARANCE},updated_at`)
      .eq("slug", slug)
      .maybeSingle();

    if (storeResult.error?.code === "42703") {
      storeResult = await supabase
        .from("stores")
        .select(`${PUBLIC_STORE_SELECT_WITH_VERIFICATION},updated_at`)
        .eq("slug", slug)
        .maybeSingle();
    }

    if (storeResult.error?.code === "42703") {
      storeResult = await supabase
        .from("stores")
        .select(`${PUBLIC_STORE_SELECT},updated_at`)
        .eq("slug", slug)
        .maybeSingle();
    }

    const { data: storeData, error: storeError } = storeResult;

    if (storeError || !storeData) {
      console.error(
        "[app/bootstrap] store detail query failed",
        storeError?.message ?? "STORE_NOT_FOUND"
      );
      return false;
    }

    const storeRow = storeData as unknown as Record<string, unknown>;
    const storeId = String(storeRow.id ?? "");
    if (!storeId) return false;

    const [productsResult, categoriesResult] = await Promise.all([
      supabase
        .from("products")
        .select("id, slug, name, description, price_text, price_amount, currency, image_urls, category_id, stock_status, stock_quantity, brand, barcode, metadata, variants, old_price_amount, badge_tag, fulfillment_region, is_visible, source_type, product_categories(name, product_template_key)")
        .eq("store_id", storeId),
      supabase
        .from("product_categories")
        .select("id, name, product_template_key")
        .eq("store_id", storeId),
    ]);

    if (productsResult.error || categoriesResult.error) {
      console.error(
        "[app/bootstrap] catalog query failed",
        productsResult.error?.message ?? categoriesResult.error?.message
      );
    }

    setWorkingDraft(draftOverride ?? storeRow);
    setStores([
      {
        ...(storeData as unknown as Store),
        products: (productsResult.data as unknown as OwnerProduct[]) ?? [],
        product_categories:
          (categoriesResult.data as unknown as OwnerProductCategory[]) ?? [],
      },
    ]);
    return true;
  }, []);

  const magazalariGetir = useCallback(async function magazalariGetir(showLoading = true) {
    if (showLoading) setYukleniyor(true);
    setHata("");

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const kaliciHesap = session != null && session.user?.is_anonymous !== true;

    if (kaliciHesap) {
      let { data: durum, error: durumHatasi } = await supabase.rpc(
        "get_owner_workspace_bootstrap"
      );

      if (durumHatasi) {
        console.warn(
          "[app/bootstrap] birleşik bootstrap kullanılamadı; güvenli yedek yol kullanılıyor.",
          durumHatasi.code
        );
        // Yeni birleşik RPC canlı şemada geçici olarak bozulursa kullanıcıyı
        // "vitrinin yok" ekranına düşürme. Kalıcı sahiplik RPC'sinden slug'ı
        // alıp aynı RLS korumalı tablolardan vitrini doğrudan yükle.
        const eskiBootstrap = await supabase.rpc("bootstrap_owner_state");
        if (eskiBootstrap.error) {
          setHata("Vitrin bilgileri yüklenemedi. Lütfen sayfayı yenileyip tekrar dene.");
          setStores([]);
          if (showLoading) setYukleniyor(false);
          return;
        }
        durum = eskiBootstrap.data;
        durumHatasi = null;
      }

      const sonuc = (durum ?? {}) as Record<string, unknown>;
      // PR3-C12: yeni bootstrap (store + flow_state + conversation) — paralel başlangıç kaldırıldı
      const yeniStore = (sonuc as { store?: Store | null }).store;
      const yeniWorkingDraft = (sonuc as { working_draft?: { draft_data?: Record<string, unknown> } | null }).working_draft;
      // Yeni ve eski bootstrap sonuçlarını tek slug yolunda birleştir.
      const eskiSonuc = sonuc as BootstrapOwnerState;
      const slug =
        yeniStore && typeof yeniStore === "object" && (yeniStore as Store).slug
          ? (yeniStore as Store).slug.trim()
          : eskiSonuc.has_store === true
            ? eskiSonuc.slug?.trim() ?? ""
            : "";

      if (slug) {
        let workingDraftOverride = yeniWorkingDraft?.draft_data ?? null;
        if (!workingDraftOverride) {
          try {
            const ownerWorkspaceResponse = await fetch("/api/owner-workspace/current", {
              method: "GET",
              cache: "no-store",
              credentials: "same-origin",
            });
            if (ownerWorkspaceResponse.ok) {
              const ownerWorkspace = (await ownerWorkspaceResponse.json()) as {
                working_draft?: { draft_data?: Record<string, unknown> } | null;
              };
              if (ownerWorkspace?.working_draft?.draft_data) {
                workingDraftOverride = ownerWorkspace.working_draft.draft_data;
              }
            }
          } catch (ownerWorkspaceError) {
            console.warn(
              "[app/bootstrap] yedek yolda working_draft okunamadı",
              ownerWorkspaceError
            );
          }
        }
        const tamam = await magazaDetayiniGetir(
          slug,
          workingDraftOverride
        );
        if (!tamam) {
          setHata("Vitrin bilgileri yüklenemedi. Lütfen sayfayı yenileyip tekrar dene.");
          setStores([]);
        }
        if (showLoading) setYukleniyor(false);
        return;
      }
    }

    // Hesaba bağlı vitrin bulunamadıysa (veya kullanıcı anonim misafirse),
    // aynı tarayıcıdaki doğrulanmış sahiplik oturumunu / 14 günlük cihaz bağını
    // dene. Geçici hata veya oturum yenileme aksaklığı sessizce boş kurulum
    // ekranına düşürülmez.
    try {
      const ownerWorkspaceResponse = await fetch("/api/owner-workspace/current", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      const ownerWorkspace = (await ownerWorkspaceResponse.json().catch(() => ({}))) as {
        store?: Store | null;
        working_draft?: { draft_data?: Record<string, unknown> } | null;
        sebep?: string;
      };
      if (ownerWorkspaceResponse.ok && ownerWorkspace.store?.slug) {
        setStores([ownerWorkspace.store]);
        setWorkingDraft(ownerWorkspace.working_draft?.draft_data ?? {});
        if (showLoading) setYukleniyor(false);
        return;
      }
      if (
        ownerWorkspaceResponse.status !== 404 ||
        (ownerWorkspace.sebep !== "NO_OWNER_SESSION" &&
          ownerWorkspace.sebep !== "STORE_NOT_FOUND")
      ) {
        setHata(
          ownerWorkspaceResponse.status === 401
            ? "Vitrin sahiplik oturumu doğrulanamadı. Sayfayı yenileyip tekrar dene."
            : "Vitrin bilgilerin geçici olarak okunamadı. Sayfayı yenileyip tekrar dene."
        );
        if (showLoading) setYukleniyor(false);
        return;
      }
    } catch (ownerWorkspaceError) {
      console.warn(
        "[app/bootstrap] sahiplik çerezi çalışma alanı okunamadı",
        ownerWorkspaceError
      );
      setHata("Vitrin bilgilerin geçici olarak okunamadı. Sayfayı yenileyip tekrar dene.");
      if (showLoading) setYukleniyor(false);
      return;
    }

    // Gerçekten vitrin yok: Flutter Web /app gibi doğrudan manuel
    // Vitrinim oluşturma paneline düş. Eski flow_state ayrı bir ekran açmaz;
    // landing taslağı aşağıdaki VitrinimEditor'ü yalnızca önceden doldurur.
    setStores([]);
    setWorkingDraft({});
    if (showLoading) setYukleniyor(false);
    return;
  }, [magazaDetayiniGetir]);



  useEffect(() => {
    async function init() {
      let {
        data: { session },
      } = await supabase.auth.getSession();
      // Flutter web ile parite: Vitrinim anonimken manuel panele açılmalı,
      // Google login'e zorlamamalı. Yoksa Keşfet alt menüdeki Vitrinim
      // tıklaması /giris'e düşüyordu (mobil eşitlik sonrası raporlandı).
      // Mevcut /app akışı korunur — yalnız oturum yoksa Flutter'daki
      // _oturumuGuvenceyeAl gibi anonim oturum denenir, başarısızsa /giris'e düşer.
      if (!session) {
        try {
          const { data: anonData } = await supabase.auth.signInAnonymously();
          if (anonData?.session) {
            session = anonData.session;
          }
        } catch {
          session = null;
        }
      }
      if (!session) {
        setYukleniyor(false);
        router.replace("/giris");
        return;
      }
      setUser(session.user);

      // PR3-C11: hesap sonrası yerel landing başlangıcını tek active conversation'a aktar
      await importLandingFlowStateIfNeeded();

      // Asistan taslağı varsa vitrin adını doldur — kullanıcı formu boş
      // görmesin, konuştuğu şeyin kaybolmadığını görsün.
      const taslak = taslagiOku();
      if (Object.keys(taslak).length > 0) {
        setAsistanTaslagi(taslak);
        if (taslak.name) setYeniAd(taslak.name);
      }

      // Sahip çerezi kısa ömürlü. Panoya her dönüşte yeniden kuruluyor —
      // yoksa kullanıcı ikinci ziyaretinde ürün ekleyemez/silemez, her
      // çağrı 401 döner. Vitrini olmayan hesapta sessizce başarısız olur,
      // kurulum akışı zaten ayrı.
      if (session.user?.is_anonymous !== true) {
        await sahipOturumuAc();
      }

      // Düzenleyiciyi ancak sahip çerezi kurulmayı denedikten sonra aç.
      // Böylece ilk alan değişikliği, sayfa daha yeni görünür olmuşken 401
      // ile düşmez.
      await magazalariGetir();
    }
    init();
    const geriDonusteYenile = () => {
      if (document.visibilityState === "visible") {
        void magazalariGetir(false);
      }
    };
    window.addEventListener("pageshow", geriDonusteYenile);
    window.addEventListener("popstate", geriDonusteYenile);
    document.addEventListener("visibilitychange", geriDonusteYenile);
    return () => {
      window.removeEventListener("pageshow", geriDonusteYenile);
      window.removeEventListener("popstate", geriDonusteYenile);
      document.removeEventListener("visibilitychange", geriDonusteYenile);
    };
  }, [router, magazalariGetir]);

  if (yukleniyor) {
    return (
      <main className="owner-shell flex items-center justify-center px-4">
        <div className="owner-card flex items-center gap-3 px-5 py-4" role="status" aria-live="polite">
          <span className="h-3 w-3 animate-pulse rounded-full bg-[var(--owner-primary)]" aria-hidden="true" />
          <span className="text-sm text-[var(--owner-muted)]">Vitrinin yükleniyor…</span>
        </div>
      </main>
    );
  }

  if (stores.length > 0) {
    return (
      <VitrinimEditor
        store={stores[0]}
        initialDraft={workingDraft}
        onRefresh={async () => {
          await magazalariGetir(false);
        }}
      />
    );
  }

  return (
    <main className="owner-shell">
      {/* Flutter'daki Vitrinim ekranıyla hizalı: ikinci üst çubuk (Vixrex/Vitrinim +
          Profil·Ayarlar·Çıkış) ve "Vitrinini yönet" başlığı yok. Gezinme soldaki
          AppSidebar'da; Profil/Ayarlar/Çıkış /app/profil altında. Ekranın en
          üstündeki tek şerit VitrinimEditor'ün yayın durumu çubuğudur. */}
      <div className="w-full">
        {hata ? <p className="owner-error mb-6 text-sm" role="alert">{hata}</p> : null}

        <div className="space-y-6">
          <VitrinimEditor
            store={{ slug: "taslak", name: yeniAd, is_published: false, products: [], product_categories: [] }}
            initialDraft={{ ...asistanTaslagi, ...workingDraft, name: yeniAd }}
            isCreationMode
            onCreate={async (draft, coverFile) => {
              const readValue = (column: string, key: string) =>
                draft[column] ?? draft[key];
              const ad = String(readValue("name", "isletmeAdi") || yeniAd || "").trim();
              if (!ad) throw new Error("İşletme adı zorunludur.");
              setOlusturuyor(true);
              setHata("");
              try {
                let { data: { session } } = await supabase.auth.getSession();
                if (!session) {
                  try {
                    const { data: anonData } = await supabase.auth.signInAnonymously();
                    session = anonData?.session ?? null;
                  } catch {
                    session = null;
                  }
                }
                if (!session) throw new Error("Oturum kurulamadı. Lütfen sayfayı yenileyip tekrar dene.");

                const authHeaders = { Authorization: `Bearer ${session.access_token}` };
                const draftRes = await fetch("/api/create-draft-store", {
                  method: "POST",
                  credentials: "same-origin",
                  headers: authHeaders,
                });
                const draftBody = await draftRes.json().catch(() => ({})) as {
                  slug?: string;
                  is_published?: boolean;
                  hata?: string;
                };
                if (!draftRes.ok || !draftBody.slug) {
                  throw new Error(draftBody.hata || "Taslak vitrin hazırlanamadı.");
                }
                if (draftBody.is_published) {
                  throw new Error("Bu hesapta zaten yayında bir vitrin var.");
                }
                const slug = draftBody.slug;

                const existingCover = readValue("shelf_image_url", "kapakGorseli");
                let coverUrl = typeof existingCover === "string" && !existingCover.startsWith("blob:")
                  ? existingCover.trim()
                  : "";
                if (coverFile) {
                  const form = new FormData();
                  form.append("slug", slug);
                  form.append("anahtar", "kapakGorseli");
                  form.append("dosya", coverFile);
                  const uploadRes = await fetch("/api/owner-upload", {
                    method: "POST",
                    credentials: "same-origin",
                    body: form,
                  });
                  const uploadBody = await uploadRes.json().catch(() => ({})) as { url?: string; hata?: string };
                  if (!uploadRes.ok || !uploadBody.url) {
                    throw new Error(uploadBody.hata || "Kapak görseli yüklenemedi.");
                  }
                  coverUrl = uploadBody.url;
                }
                if (!coverUrl) throw new Error("Yayınlamak için kapak görseli seç.");

                const fields: Array<[string, unknown, string]> = [
                  ["isletmeAdi", ad, "İşletme adı"],
                  ["whatsapp", readValue("whatsapp", "whatsapp"), "WhatsApp"],
                  ["adres", readValue("address", "adres"), "Açık adres"],
                  ["il", readValue("province_name", "il"), "İl"],
                  ["ilce", readValue("district_name", "ilce"), "İlçe"],
                  ["kapakGorseli", coverUrl, "Kapak görseli"],
                ];
                for (const [key, value, label] of fields) {
                  if (value == null || String(value).trim() === "") {
                    throw new Error(`Yayınlamak için ${label} gerekli.`);
                  }
                  const saveRes = await fetch("/api/owner-draft", {
                    method: "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ slug, anahtar: key, deger: value, clientId: null }),
                  });
                  const saveBody = await saveRes.json().catch(() => ({})) as { hata?: string };
                  if (!saveRes.ok) throw new Error(saveBody.hata || `${label} kaydedilemedi.`);
                }

                const gorunumKayitlari = olusturmaGorunumKayitlari({
                  vitrin_template: (draft as Record<string, unknown>).vitrin_template ?? (draft as Record<string, unknown>).vitrinTemplate,
                  product_card_size: (draft as Record<string, unknown>).product_card_size ?? (draft as Record<string, unknown>).productCardSize,
                  section_visibility: (draft as Record<string, unknown>).section_visibility,
                });
                for (const kayit of gorunumKayitlari) {
                  const gorunumRes = await fetch("/api/owner-structured-field", {
                    method: "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ slug, kolon: kayit.kolon, deger: kayit.deger, clientId: null }),
                  });
                  const gorunumBody = await gorunumRes.json().catch(() => ({})) as { hata?: string };
                  if (!gorunumRes.ok) throw new Error(gorunumBody.hata || "Vitrin görünümü kaydedilemedi.");
                }

                const legalRes = await fetch("/api/owner-accept-legal", {
                  method: "POST",
                  credentials: "same-origin",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    slug,
                    privacyAcknowledged: draft.privacy_notice_acknowledged === true || draft.legal_consent === true,
                    termsAccepted: draft.terms_accepted === true || draft.legal_consent === true,
                    publicationConsent: draft.publication_consent_accepted === true,
                  }),
                });
                const legalBody = await legalRes.json().catch(() => ({})) as { hata?: string };
                if (!legalRes.ok) throw new Error(legalBody.hata || "Yasal onay kaydedilemedi.");

                const publishRes = await fetch("/api/owner-publish", {
                  method: "POST",
                  credentials: "same-origin",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ slug }),
                });
                const publishBody = await publishRes.json().catch(() => ({})) as { slug?: string; hata?: string };
                if (!publishRes.ok) throw new Error(publishBody.hata || "Vitrin yayınlanamadı.");
                const finalSlug = publishBody.slug || slug;
                taslagiTemizle();
                setAsistanTaslagi({});
                refreshShellStatus();
                await magazalariGetir(false);
                router.push(`/v/${encodeURIComponent(finalSlug)}?editor=1`);
              } finally {
                setOlusturuyor(false);
              }
            }}
            onRefresh={async () => {
              await magazalariGetir(false);
            }}
          />
          {hata ? <p className="owner-error text-sm" role="alert">{hata}</p> : null}
          {olusturuyor ? <p className="text-sm text-[var(--owner-muted)]" role="status">Vitrin oluşturuluyor…</p> : null}
        </div>
      </div>
    </main>
  );
}

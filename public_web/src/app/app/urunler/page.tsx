"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { sahipOturumuAc } from "@/lib/ownerCookie";
import { OwnerProductManager, type OwnerProduct, type OwnerProductCategory } from "@/components/owner/OwnerProductManager";
import { isletmeUrunSablonu } from "@/lib/businessCategories";

interface Store {
  id: string;
  slug: string;
  name: string;
  kategori: string | null;
  business_type: string | null;
  is_published?: boolean;
  address?: string | null;
  district_name?: string | null;
  province_name?: string | null;
  google_business_link?: string | null;
  products: OwnerProduct[];
  product_categories: OwnerProductCategory[];
}

function mergeStoreDraftLocation(
  storeData: Store,
  draftData?: Record<string, unknown> | null,
): Store {
  if (!draftData) return storeData;
  const pickString = (key: string) =>
    typeof draftData[key] === "string" && draftData[key].trim()
      ? draftData[key].trim()
      : null;
  return {
    ...storeData,
    address: pickString("address") ?? storeData.address ?? null,
    district_name: pickString("district_name") ?? storeData.district_name ?? null,
    province_name: pickString("province_name") ?? storeData.province_name ?? null,
    google_business_link:
      pickString("google_business_link") ?? storeData.google_business_link ?? null,
  };
}

export const dynamic = "force-dynamic";

export default function UrunlerPage() {
  const router = useRouter();
  const [store, setStore] = useState<Store | null>(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [hata, setHata] = useState("");
  const [faturaModu, setFaturaModu] = useState(false);
  const [initialEditProductId] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("urunId")
      : null,
  );

  useEffect(() => {
    const sync = () => {
      const aktif = new URLSearchParams(window.location.search).get("fatura") === "1";
      setFaturaModu(aktif);
      window.dispatchEvent(new CustomEvent("vixrex:fatura-modu", { detail: { fatura: aktif } }));
    };
    const onEvent = (e: Event) => {
      const detay = (e as CustomEvent<{ fatura?: boolean }>).detail;
      if (typeof detay?.fatura === "boolean") setFaturaModu(detay.fatura);
    };
    sync();
    window.addEventListener("popstate", sync);
    window.addEventListener("vixrex:fatura-modu", onEvent);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("vixrex:fatura-modu", onEvent);
    };
  }, []);

  const yukle = useCallback(async () => {
    setYukleniyor(true);
    setHata("");
    try {
      const faturaAkisi =
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("fatura") === "1";
      const misafirFaturaAktif = process.env.NEXT_PUBLIC_MISAFIR_AI_AKTIF === "1";
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw new Error("Vitrin bilgileri yüklenemedi. Lütfen tekrar dene.");
      if (session && session.user?.is_anonymous !== true) {
        const [{ data: durum, error: durumHatasi }] = await Promise.all([
          supabase.rpc("bootstrap_owner_state"),
          sahipOturumuAc(),
        ]);
        const bootstrap = durum as { has_store?: boolean; slug?: string } | null;
        if (durumHatasi) throw new Error("Vitrin bilgileri yüklenemedi. Lütfen tekrar dene.");
        if (!durumHatasi && bootstrap?.has_store === true) {
          const slug = String(bootstrap.slug ?? "").trim();
          if (!slug) throw new Error("Vitrin bilgileri okunamadı. Lütfen tekrar dene.");
          const { data, error } = await supabase
            .from("stores")
            .select("id, slug, name, kategori, business_type, is_published, address, district_name, province_name, google_business_link, products(id, slug, name, description, price_text, price_amount, currency, image_urls, category_id, stock_status, stock_quantity, brand, barcode, metadata, variants, old_price_amount, badge_tag, fulfillment_region, is_visible, source_type, fatura_kanit, product_categories(name, product_template_key)), product_categories(id, name, product_template_key)")
            .eq("slug", slug)
            .maybeSingle();
          if (error || !data) throw new Error("Ürünler yüklenemedi. Lütfen tekrar dene.");
          setStore(data as unknown as Store);
          return;
        }
        if (faturaAkisi && !misafirFaturaAktif) {
          const draftRes = await fetch("/api/create-draft-store", {
            method: "POST",
            credentials: "same-origin",
            headers: { Authorization: `Bearer ${session.access_token}` },
          });
          if (!draftRes.ok) {
            const draftErr = (await draftRes.json().catch(() => ({}))) as { hata?: string };
            throw new Error(draftErr.hata || "Taslak vitrin hazırlanamadı. Lütfen tekrar dene.");
          }
          await sahipOturumuAc();
          const { data: yeniDurum, error: yeniDurumHatasi } = await supabase.rpc("bootstrap_owner_state");
          const yeniBootstrap = yeniDurum as { has_store?: boolean; slug?: string } | null;
          const yeniSlug = !yeniDurumHatasi && yeniBootstrap?.has_store ? String(yeniBootstrap.slug ?? "").trim() : "";
          if (yeniSlug) {
            const { data: yeniMagaza, error: yeniMagazaHatasi } = await supabase
              .from("stores")
              .select("id, slug, name, kategori, business_type, is_published, address, district_name, province_name, google_business_link, products(id, slug, name, description, price_text, price_amount, currency, image_urls, category_id, stock_status, stock_quantity, brand, barcode, metadata, variants, old_price_amount, badge_tag, fulfillment_region, is_visible, source_type, fatura_kanit, product_categories(name, product_template_key)), product_categories(id, name, product_template_key)")
              .eq("slug", yeniSlug)
              .maybeSingle();
            if (!yeniMagazaHatasi && yeniMagaza) {
              setStore(yeniMagaza as unknown as Store);
              return;
            }
          }
          const retryRes = await fetch("/api/owner-workspace/current", { cache: "no-store" });
          const retryBody = (await retryRes.json()) as {
            store?: Store;
            working_draft?: { draft_data?: Record<string, unknown> };
          };
          if (retryRes.ok && retryBody.store?.slug) {
            setStore(mergeStoreDraftLocation(retryBody.store, retryBody.working_draft?.draft_data));
            return;
          }
          throw new Error("Taslak vitrin hazırlanamadı. Lütfen tekrar dene.");
        }
      }

      const response = await fetch("/api/owner-workspace/current", { cache: "no-store" });
      const workspace = await response.json() as {
        store?: Store;
        sebep?: string;
        working_draft?: { draft_data?: Record<string, unknown> };
      };
      if (response.ok && workspace.store?.slug) {
        if (faturaAkisi && !misafirFaturaAktif && (!session || session.user?.is_anonymous === true)) {
          router.replace(
            `/hesap-bagla?slug=${encodeURIComponent(workspace.store.slug)}&next=${encodeURIComponent("/app/urunler?fatura=1")}`,
          );
          return;
        }
        setStore(mergeStoreDraftLocation(workspace.store, workspace.working_draft?.draft_data));
        return;
      }
      if (response.status === 401 || response.status === 403) {
        throw new Error("Vitrin sahiplik oturumun geçersiz veya süresi dolmuş. Vitrinine yeniden giriş yap.");
      }
      if (response.status === 404 && workspace.sebep === "NO_OWNER_SESSION") {
        if (faturaAkisi && !misafirFaturaAktif) {
          router.replace("/giris?next=" + encodeURIComponent("/app/urunler?fatura=1"));
          return;
        }
        if (faturaAkisi) {
          let activeSession = session;
          if (!activeSession) {
            try {
              const { data: anonData } = await supabase.auth.signInAnonymously();
              activeSession = anonData?.session ?? null;
            } catch {
              activeSession = null;
            }
          }
          const draftHeaders: Record<string, string> = {};
          if (activeSession?.access_token) {
            draftHeaders.Authorization = `Bearer ${activeSession.access_token}`;
          }
          const draftRes = await fetch("/api/create-draft-store", {
            method: "POST",
            credentials: "same-origin",
            headers: draftHeaders,
          });
          if (draftRes.ok) {
            const retryRes = await fetch("/api/owner-workspace/current", { cache: "no-store" });
            const retryBody = (await retryRes.json()) as {
              store?: Store;
              working_draft?: { draft_data?: Record<string, unknown> };
            };
            if (retryRes.ok && retryBody.store?.slug) {
              setStore(mergeStoreDraftLocation(retryBody.store, retryBody.working_draft?.draft_data));
              return;
            }
          } else {
            const draftErr = (await draftRes.json().catch(() => ({}))) as { hata?: string };
            throw new Error(draftErr.hata || "Taslak vitrin hazırlanamadı. Lütfen tekrar dene.");
          }
        }
        if (!session) {
          router.push("/giris");
          return;
        }
        throw new Error("Vitrin bulunamadı. Önce vitrin oluştur.");
      }
      throw new Error("Vitrin bilgileri yüklenemedi. Lütfen tekrar dene.");
    } catch (error) {
      setHata(error instanceof Error ? error.message : "Ürünler yüklenemedi. Lütfen tekrar dene.");
    } finally {
      setYukleniyor(false);
    }
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(yukle);
  }, [yukle]);

  if (yukleniyor && !store) {
    return (
      <div className="owner-shell p-3 sm:p-6">
        <div className="mx-auto max-w-7xl space-y-3">
          <div className="h-7 w-36 animate-pulse rounded bg-white/10" />
          <div className="h-32 animate-pulse rounded-2xl bg-white/5" />
        </div>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="owner-shell p-3 sm:p-6">
        <div className="mx-auto max-w-7xl rounded-2xl border border-white/10 bg-white/5 p-6 text-center">
          <p className="text-sm font-bold text-white">{hata || "Henüz aktif vitrinin yok"}</p>
          <p className="mt-1.5 text-xs text-white/60">Fatura yükleyerek ya da vitrinini adım adım kurarak hemen başlayabilirsin.</p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <Link href="/app/urunler?fatura=1" className="owner-button-primary inline-flex">Fatura ile vitrin oluştur</Link>
            <Link href="/app" className="owner-button-secondary inline-flex">Vitrinini kur</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="owner-shell overflow-x-clip px-2.5 py-2.5 sm:p-6">
      <div className="mx-auto max-w-7xl min-w-0 space-y-2.5 sm:space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="order-1 min-w-0 flex-1">
            <h1 className="truncate text-sm font-extrabold text-white sm:text-lg">
              {store.name || (faturaModu ? "Faturadan ürün kartı" : "Ürünlerim")}
            </h1>
          </div>

          <div className="order-3 inline-flex w-full shrink-0 rounded-lg border border-white/10 bg-white/[0.04] p-0.5 min-[768px]:order-2 min-[768px]:w-auto">
            <Link
              href="/app/urunler"
              onClick={() => {
                setFaturaModu(false);
                if (typeof window !== "undefined") {
                  window.dispatchEvent(new CustomEvent("vixrex:fatura-modu", { detail: { fatura: false } }));
                }
              }}
              className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                !faturaModu ? "bg-white/15 text-white shadow-sm" : "text-white/60 hover:text-white"
              }`}
            >
              Ürünlerim
            </Link>
            <Link
              href="/app/urunler?fatura=1"
              onClick={() => {
                setFaturaModu(true);
                if (typeof window !== "undefined") {
                  window.dispatchEvent(new CustomEvent("vixrex:fatura-modu", { detail: { fatura: true } }));
                }
              }}
              className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                faturaModu ? "bg-[#147DFF] text-white shadow-sm" : "text-white/60 hover:text-white"
              }`}
            >
              Faturadan Ürün Ekle
            </Link>
          </div>
          <Link
            href={`/v/${encodeURIComponent(store.slug)}?editor=1`}
            aria-label="Kapat"
            title="Kapat"
            className="order-2 ml-auto inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#1E3A6E]/70 bg-[#0B1730]/90 text-lg leading-none font-medium text-[#DCEBFF] transition hover:border-[#147DFF] hover:bg-[#147DFF]/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#147DFF] min-[768px]:order-3"
          >
            ×
          </Link>
        </div>
        {hata && <p role="alert" className="owner-error text-sm">{hata}</p>}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11px] leading-5 text-white/70 sm:px-4">
          <p className="font-semibold text-white/90">Görünürlük nasıl çalışır?</p>
          <p className="mt-1">
            <span className="font-semibold text-emerald-300">Hesapsız otomatik:</span> Vitrin ve ürün sayfalarınız, adres listeleri, yapay zekâ dosyaları ve ürün beslemeleri VixRex tarafından otomatik hazırlanır.
          </p>
          <p className="mt-1">
            <span className="font-semibold text-sky-300">İsteğe bağlı Google bağlantısı:</span> Google İşletme Profili ve Google hesabı bağlamak zorunlu değildir; bağlamak isteyen esnaf için ek güç sağlar.
          </p>
        </div>
        <OwnerProductManager storeSlug={store.slug} storePublished={store.is_published !== false} products={store.products ?? []} categories={store.product_categories ?? []} varsayilanUrunTipi={isletmeUrunSablonu(store.kategori, store.business_type)} storeName={store.name} storeAddress={store.address ?? null} storeDistrictName={store.district_name ?? null} storeProvinceName={store.province_name ?? null} storeGoogleBusinessLink={store.google_business_link ?? null} initialEditProductId={initialEditProductId} onRefresh={yukle} />
      </div>
    </div>
  );
}

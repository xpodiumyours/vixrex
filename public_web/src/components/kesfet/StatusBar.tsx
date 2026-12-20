"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppShell } from "@/components/app/AppShellContext";
import { VitrinQrSheet } from "@/components/app/VitrinQrSheet";
import { supabase } from "@/lib/supabase";
import { OwnerGoogleOlcumHapi } from "@/components/owner/OwnerGoogleOlcumHapi";

type BootstrapSonucu = {
  has_store?: boolean;
  slug?: string;
  store?: { slug?: string; is_published?: boolean } | null;
};

const OWNER_STORE_CACHE_KEY = "vixrex-owner-store-cache-v1";

function cacheYaz(slug: string | null, yayinda: boolean | null) {
  if (typeof window === "undefined") return;
  try {
    if (!slug) {
      window.sessionStorage.removeItem(OWNER_STORE_CACHE_KEY);
      return;
    }
    window.sessionStorage.setItem(
      OWNER_STORE_CACHE_KEY,
      JSON.stringify({ slug, yayinda: yayinda === true })
    );
  } catch {
  }
}

function cacheOku(): { slug: string | null; yayinda: boolean | null } {
  if (typeof window === "undefined") return { slug: null, yayinda: null };
  try {
    const ham = window.sessionStorage.getItem(OWNER_STORE_CACHE_KEY);
    if (!ham) return { slug: null, yayinda: null };
    const veri = JSON.parse(ham) as { slug?: unknown; yayinda?: unknown };
    const slug = typeof veri.slug === "string" && veri.slug.trim() ? veri.slug : null;
    return { slug, yayinda: slug ? veri.yayinda === true : null };
  } catch {
    return { slug: null, yayinda: null };
  }
}

export function StatusBar() {
  const router = useRouter();
  const { statusVersion, setHasOwnerStore } = useAppShell();
  const [slug, setSlug] = useState<string | null>(() => cacheOku().slug);
  const [yayinda, setYayinda] = useState<boolean | null>(() => cacheOku().yayinda);
  const [yukleniyor, setYukleniyor] = useState(() => cacheOku().slug === null);
  const [qrAcik, setQrAcik] = useState(false);

  useEffect(() => {
    let aktif = true;
    let istekSuruyor = false;
    let sonKontrolZamanı = 0;

    async function durumuGetirIcerik() {
      let bulunanSlug = "";
      let yayinDurumu: boolean | null = null;
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        if (session && session.user?.is_anonymous !== true) {
          let { data: bootstrap, error } = await supabase.rpc("get_owner_workspace_bootstrap");
          if (error) {
            const eski = await supabase.rpc("bootstrap_owner_state");
            bootstrap = eski.data;
            error = eski.error;
          }

          if (error) throw error;
          if (!error) {
            const sonuc = (bootstrap ?? {}) as BootstrapSonucu;
            bulunanSlug = sonuc.store?.slug?.trim() || (sonuc.has_store === true ? sonuc.slug?.trim() || "" : "");
            if (typeof sonuc.store?.is_published === "boolean") {
              yayinDurumu = sonuc.store.is_published;
            } else if (bulunanSlug) {
              const { data: vitrin } = await supabase.from("stores").select("is_published").eq("slug", bulunanSlug).maybeSingle();
              yayinDurumu = typeof vitrin?.is_published === "boolean" ? vitrin.is_published : null;
            }
          }
        }

        if (!bulunanSlug) {
          const response = await fetch("/api/owner-workspace/current", { cache: "no-store" });
          if (response.ok) {
            const current = await response.json();
            bulunanSlug = typeof current.store?.slug === "string" ? current.store.slug : "";
            yayinDurumu = typeof current.store?.is_published === "boolean" ? current.store.is_published : null;
          }
        }
      } catch {
        yayinDurumu = null;
      }

      if (!aktif) return;
      const sonrakiSlug = bulunanSlug || null;
      setSlug(sonrakiSlug);
      setHasOwnerStore(Boolean(sonrakiSlug));
      setYayinda(yayinDurumu);
      setYukleniyor(false);
      cacheYaz(sonrakiSlug, yayinDurumu);
    }

    async function durumuGetir() {
      if (istekSuruyor) return;
      istekSuruyor = true;
      sonKontrolZamanı = Date.now();
      try {
        await durumuGetirIcerik();
      } finally {
        istekSuruyor = false;
      }
    }

    void durumuGetir();
    const authSubscription =
      typeof supabase.auth.onAuthStateChange === "function"
        ? supabase.auth.onAuthStateChange(() => {
            void durumuGetir();
          })
        : null;
    const geriDonusteYenile = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        if (Date.now() - sonKontrolZamanı >= 10000) {
          void durumuGetir();
        }
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("pageshow", geriDonusteYenile);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", geriDonusteYenile);
    }
    return () => {
      aktif = false;
      if (typeof window !== "undefined") {
        window.removeEventListener("pageshow", geriDonusteYenile);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", geriDonusteYenile);
      }
      authSubscription?.data?.subscription?.unsubscribe();
    };
  }, [statusVersion, setHasOwnerStore]);

  if (!slug) return null;

  async function linkiKopyala() {
    if (!slug) return;
    await navigator.clipboard.writeText(`${window.location.origin}/v/${slug}`);
  }

  return (
    <>
      <div className="flex min-h-[44px] items-center justify-between gap-2.5 border-b border-[#182E5B]/80 bg-lp-bg-light px-3.5 py-1.5 sm:px-5 sm:py-2">
        <div className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${yayinda === true ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-400" : "border-white/10 bg-white/[0.04] text-lp-muted"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${yayinda === true ? "bg-emerald-400" : "bg-lp-muted"}`} aria-hidden="true" />
          {yukleniyor && !slug ? "Yükleniyor…" : yayinda === true ? "Yayında" : "Taslak vitrin"}
        </div>
        <p className="hidden min-w-0 flex-1 truncate text-[12px] font-medium text-lp-muted min-[901px]:block">
          {yayinda === true ? `vixrex.com/v/${slug}` : "Vitrinin henüz yayınlanmadı"}
        </p>

        {yayinda === true ? (
          <div className="ml-auto min-[901px]:ml-0">
            <OwnerGoogleOlcumHapi />
          </div>
        ) : null}

        {yayinda === true ? (
          <div className="hidden shrink-0 items-center gap-1.5 min-[901px]:flex">
            <button type="button" onClick={() => void linkiKopyala()} className="h-7 rounded-lg border border-lp-border bg-lp-surface px-2.5 text-[11px] font-semibold text-lp-text-alt hover:bg-lp-surface-soft">Kopyala</button>
            <button type="button" onClick={() => setQrAcik(true)} className="h-7 rounded-lg border border-lp-border bg-lp-surface px-2.5 text-[11px] font-semibold text-lp-text-alt hover:bg-lp-surface-soft">QR</button>
            <button type="button" onClick={() => router.push(`/v/${slug}`)} className="h-7 rounded-lg bg-lp-primary px-3 text-[11px] font-bold text-lp-on-primary hover:brightness-110">Vitrini aç</button>
          </div>
        ) : (
          <button type="button" onClick={() => router.push("/app/vixrex")} className="ml-auto h-7 shrink-0 rounded-lg bg-lp-primary px-3 text-[11px] font-bold text-lp-on-primary hover:brightness-110 min-[901px]:ml-0">Vitrini yayınla</button>
        )}
      </div>
      <VitrinQrSheet slug={slug} acik={qrAcik} kapat={() => setQrAcik(false)} />
    </>
  );
}

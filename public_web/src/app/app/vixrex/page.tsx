"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LandingAsistanSohbeti } from "@/components/landing/LandingAsistanSohbeti";
import { supabase } from "@/lib/supabase";
import { sahipOturumuAc } from "@/lib/ownerCookie";

type Gorunum = "kontrol" | "asistan" | "hata";

type Bootstrap = {
  has_store?: boolean;
  slug?: string;
  store?: { slug?: string; name?: string | null; is_published?: boolean } | null;
};

type CurrentWorkspaceResponse = {
  store?: {
    slug?: string;
    name?: string | null;
    is_published?: boolean;
    products?: unknown[];
  };
};

function taslakHazirUrunVarMi(current: CurrentWorkspaceResponse | null): boolean {
  return Array.isArray(current?.store?.products) && current.store.products.length > 0;
}

/**
 * Mevcut vitrini olan esnafı aynı vitrinin sahiplik asistanına geri taşır.
 * Hesaba bağlı vitrin önceliklidir. Hesapta vitrin yoksa yalnız doğrulanmış
 * HttpOnly sahip çerezindeki vitrin kullanılabilir; slug tahmin edilmez.
 */
export default function VixrexPage() {
  const router = useRouter();
  const [gorunum, setGorunum] = useState<Gorunum>("kontrol");
  const [hata, setHata] = useState("");
  const [taslakSlug, setTaslakSlug] = useState<string | undefined>(undefined);

  useEffect(() => {
    let aktif = true;
    const emniyetZamanlayici = setTimeout(() => {
      if (aktif) {
        setGorunum((onceki) => (onceki === "kontrol" ? "asistan" : onceki));
      }
    }, 6000);

    async function sahipligiCoz() {
      try {
        const { data: { session }, error: sessionHatasi } = await supabase.auth.getSession();
        if (sessionHatasi) throw new Error("Oturum bilgisi okunamadı. Lütfen yeniden dene.");

        if (session && session.user?.is_anonymous !== true) {
          let { data: bootstrap, error } = await supabase.rpc("get_owner_workspace_bootstrap");
          if (error) {
            const eski = await supabase.rpc("bootstrap_owner_state");
            bootstrap = eski.data;
            error = eski.error;
          }
          if (error) throw new Error("Vitrin sahipliği doğrulanamadı. Lütfen yeniden dene.");

          const sonuc = (bootstrap ?? {}) as Bootstrap;
          const hesapSlug = sonuc.store?.slug?.trim() || (sonuc.has_store === true ? sonuc.slug?.trim() : "") || "";
          if (hesapSlug) {
            // Hesap vitrini bulunduysa çerezi bu hesaba göre kur. Başka bir
            // vitrinin eski çerezine sessizce düşme.
            const oturumAcildi = await sahipOturumuAc();
            if (!oturumAcildi) {
              throw new Error("Vitrinin düzenleme oturumu açılamadı. Vitrinim bölümünden yeniden dene.");
            }
            const hesapAdsizTaslak =
              sonuc.store?.is_published === false &&
              !String(sonuc.store?.name ?? "").trim();
            if (sonuc.store?.is_published === false) {
              const currentRes = await fetch("/api/owner-workspace/current", {
                cache: "no-store",
                credentials: "same-origin",
              }).catch(() => null);
              const current = currentRes?.ok
                ? ((await currentRes.json().catch(() => null)) as CurrentWorkspaceResponse | null)
                : null;
              if (
                taslakHazirUrunVarMi(current) &&
                (!current?.store?.slug || current.store.slug === hesapSlug)
              ) {
                if (aktif) router.replace("/v/" + encodeURIComponent(hesapSlug) + "?editor=1&fatura=1");
                return;
              }
            }
            if (hesapAdsizTaslak) {
              if (aktif) {
                setTaslakSlug(hesapSlug);
                setGorunum("asistan");
              }
              return;
            }
            if (aktif) router.replace("/v/" + encodeURIComponent(hesapSlug) + "?editor=1");
            return;
          }
        }

        // Hesaba bağlı vitrin yoksa aynı tarayıcıdaki imzalı sahiplik
        // oturumunu sunucuda doğrula. Bu yol landing/misafir vitrini içindir.
        const response = await fetch("/api/owner-workspace/current", { cache: "no-store", credentials: "same-origin" });
        if (response.ok) {
          const current = (await response.json()) as CurrentWorkspaceResponse;
          if (current.store?.slug) {
            if (current.store.is_published === false && taslakHazirUrunVarMi(current)) {
              if (aktif) router.replace("/v/" + encodeURIComponent(current.store.slug) + "?editor=1&fatura=1");
              return;
            }
            const adsizTaslak =
              current.store.is_published === false &&
              !String(current.store.name ?? "").trim();
            if (adsizTaslak) {
              if (aktif) {
                setTaslakSlug(current.store.slug);
                setGorunum("asistan");
              }
              return;
            }
            if (aktif) router.replace("/v/" + encodeURIComponent(current.store.slug) + "?editor=1");
            return;
          }
        }

        if (aktif) setGorunum("asistan");
      } catch (error) {
        if (!aktif) return;
        setHata(error instanceof Error ? error.message : "Vitrin bilgisi doğrulanamadı.");
        setGorunum("hata");
      }
    }

    void sahipligiCoz().finally(() => {
      clearTimeout(emniyetZamanlayici);
    });
    const geriDonusteKontrol = () => {
      if (typeof window !== "undefined" && window.location.pathname === "/app/vixrex") {
        void sahipligiCoz();
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("popstate", geriDonusteKontrol);
    }
    return () => {
      aktif = false;
      clearTimeout(emniyetZamanlayici);
      if (typeof window !== "undefined") {
        window.removeEventListener("popstate", geriDonusteKontrol);
      }
    };
  }, [router]);

  if (gorunum === "kontrol") {
    return <main className="min-h-full bg-[#060B18] p-6" role="status">Vitrinin açılıyor…</main>;
  }
  if (gorunum === "hata") {
    return (
      <main className="min-h-full bg-[#060B18] p-6">
        <p className="rounded-xl border border-lp-border bg-lp-surface p-4 text-sm text-lp-text" role="alert">{hata}</p>
        <button className="mt-4 rounded-xl bg-lp-primary px-4 py-2 font-bold text-lp-on-primary" onClick={() => router.push("/app")}>Vitrinim</button>
      </main>
    );
  }
  return (
    <main className="flex h-[calc(100dvh-var(--vx-app-bottom-nav-height,68px))] min-h-[calc(100dvh-var(--vx-app-bottom-nav-height,68px))] w-full flex-col bg-[#060B18] min-[901px]:h-dvh min-[901px]:min-h-dvh">
      <div className="flex min-h-0 w-full flex-1 flex-col bg-[#060B18]">
        <LandingAsistanSohbeti genisEkran taslakSlug={taslakSlug} />
      </div>
    </main>
  );
}

"use client";

import { useState, useCallback, useEffect, type ReactNode } from "react";
import Link from "next/link";
import { BottomCta } from "./BottomCta";
import { MascotFab } from "./MascotFab";
import { HeroSection } from "./HeroSection";
import type { MockupProfili } from "./mockupProfilleri";

export function CihazVitriniSeridi({ slug, name }: { slug: string; name: string }) {
  const [kapatildi, setKapatildi] = useState(false);
  if (kapatildi) return null;
  return (
    <div
      role="region"
      aria-label="Mevcut vitrinin"
      className="fixed inset-x-3 top-[74px] z-30 rounded-2xl border border-sky-400/30 bg-[#0A162E]/95 px-4 py-2.5 text-white shadow-[0_18px_44px_rgba(0,0,0,0.5)] backdrop-blur-md sm:inset-x-auto sm:right-4 sm:top-[76px] sm:w-[360px]"
    >
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-sky-100">
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
          Vitrinin bu cihazda hazır: <strong className="font-black text-white">{name}</strong>
        </p>
        <div className="flex items-center gap-2">
          <Link
            href="/app"
            className="rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-black text-slate-950 transition hover:bg-sky-400"
          >
            Vitrinim
          </Link>
          <Link
            href={`/v/${encodeURIComponent(slug)}?editor=1`}
            className="rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/10"
          >
            Vitrinini aç
          </Link>
          <button
            type="button"
            aria-label="Kapat"
            onClick={() => setKapatildi(true)}
            className="rounded-lg border border-white/20 bg-white/5 px-2 py-1.5 text-[11px] font-bold leading-none text-white transition hover:bg-white/10"
          >
            ×
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Landing sayfasının client tarafı state yönetimi.
 *
 * Flutter / APK sözleşmesi:
 *  1. Maskot veya landing CTA tıklanır → telefon mockup'ının içinde asistan açılır.
 *  2. Mobilde landing 560px konumuna 450ms easeOutCubic ile kayar.
 *  3. Masaüstünde hero başlangıcına (0px) kayar.
 *  4. Sohbet "Kapat" denilirse mockup slaytları geri döner.
 */
export function LandingChatWrapper({
  children,
  profiller,
  blogErisimi = false,
}: {
  children: ReactNode;
  profiller: MockupProfili[];
  blogErisimi?: boolean;
}) {
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [initialAssistantName, setInitialAssistantName] = useState("");
  const [cihazVitrini, setCihazVitrini] = useState<{ slug: string; name: string } | null>(null);

  useEffect(() => {
    let aktif = true;
    let istekSuruyor = false;
    let sayfaGizliydi = false;

    async function cihazVitrininiKontrolEt() {
      if (istekSuruyor) return;
      istekSuruyor = true;
      try {
        const res = await fetch("/api/owner-workspace/current", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!aktif) return;
        if (res.ok) {
          const data = (await res.json()) as { store?: { slug?: string; name?: string } };
          const slug = data.store?.slug;
          if (slug) {
            const ad = data.store?.name?.trim() || "Vitrinin";
            setCihazVitrini((mevcut) =>
              mevcut && mevcut.slug === slug && mevcut.name === ad ? mevcut : { slug, name: ad },
            );
            return;
          }
        }
        if (res.status === 404) {
          setCihazVitrini((mevcut) => (mevcut === null ? mevcut : null));
        }
      } catch {
        // Ağ hatasında mevcut görünümü bozma.
      } finally {
        istekSuruyor = false;
      }
    }

    void cihazVitrininiKontrolEt();

    const geriDonusteKontrolEt = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      void cihazVitrininiKontrolEt();
    };
    const gorunurlukDegisti = () => {
      if (document.visibilityState === "hidden") {
        sayfaGizliydi = true;
        return;
      }
      if (sayfaGizliydi) {
        sayfaGizliydi = false;
        void cihazVitrininiKontrolEt();
      }
    };
    window.addEventListener("pageshow", geriDonusteKontrolEt);
    document.addEventListener("visibilitychange", gorunurlukDegisti);
    return () => {
      aktif = false;
      window.removeEventListener("pageshow", geriDonusteKontrolEt);
      document.removeEventListener("visibilitychange", gorunurlukDegisti);
    };
  }, []);

  const mockupKonumunaKaydir = useCallback(() => {
    const hedef = window.innerWidth <= 768 ? 560 : 0;
    const maxKaydirma = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    const bitis = Math.min(Math.max(hedef, 0), maxKaydirma);
    const baslangic = window.scrollY;
    const fark = bitis - baslangic;

    if (Math.abs(fark) < 1) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.scrollTo(0, bitis);
      return;
    }

    const sure = 450;
    const baslangicAni = performance.now();

    const adim = (simdi: number) => {
      const oran = Math.min(1, (simdi - baslangicAni) / sure);
      const easeOutCubic = 1 - Math.pow(1 - oran, 3);
      window.scrollTo(0, baslangic + fark * easeOutCubic);
      if (oran < 1) window.requestAnimationFrame(adim);
    };

    window.requestAnimationFrame(adim);
  }, []);

  const asistaniAc = useCallback(
    (initialName = "") => {
      const temizAd = initialName.trim();
      setInitialAssistantName(temizAd);
      setIsChatOpen(true);
      window.requestAnimationFrame(mockupKonumunaKaydir);
    },
    [mockupKonumunaKaydir],
  );

  const handleStartAssistant = useCallback(
    (initialName = "") => {
      asistaniAc(initialName);
    },
    [asistaniAc],
  );

  const handleChatClose = useCallback(() => {
    setIsChatOpen(false);
    setInitialAssistantName("");
  }, []);

  const handleToggle = useCallback(() => {
    if (isChatOpen) {
      handleChatClose();
      return;
    }
    asistaniAc();
  }, [asistaniAc, handleChatClose, isChatOpen]);

  return (
    <>
      {cihazVitrini ? (
        <CihazVitriniSeridi slug={cihazVitrini.slug} name={cihazVitrini.name} />
      ) : null}
      <HeroSection
        profiller={profiller}
        blogErisimi={blogErisimi}
        isChatOpen={isChatOpen}
        initialAssistantName={initialAssistantName}
        onStartAssistant={handleStartAssistant}
        onChatClose={handleChatClose}
      />
      {children}
      <BottomCta onStartAssistant={() => handleStartAssistant()} />
      <MascotFab onToggle={handleToggle} />
    </>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { memo, useRef } from "react";
import type { KesfetVitrini } from "@/lib/explore";
import { useKesfetKirala } from "@/lib/useKesfetKirala";
import { PREMIUM_DEGIL_ROZET } from "@/lib/fiyatlandirma";
import { VixrexAvatar } from "@/app/v/[slug]/components/VixrexAvatar";

export type PremiumBilgisi = {
  aktif: boolean;
  bitis: string | null;
};

function DukkanIkonu() {
  return (
    <svg className="shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M3 9.5 4.5 5h15L21 9.5" />
      <path d="M3 9.5a2.5 2.5 0 0 0 4.5 1.5 2.5 2.5 0 0 0 4.5 0 2.5 2.5 0 0 0 4.5 0A2.5 2.5 0 0 0 21 9.5" />
      <path d="M5 12v7h14v-7" />
    </svg>
  );
}

function premiumEtiketi(premium: PremiumBilgisi | null): string | null {
  if (!premium) return null;
  if (!premium.aktif) return PREMIUM_DEGIL_ROZET;
  if (!premium.bitis) return "Premium aktif";
  const bitis = Date.parse(premium.bitis);
  if (!Number.isFinite(bitis)) return "Premium aktif";
  const gun = Math.floor((bitis - Date.now()) / 86_400_000);
  if (gun <= 0) return "Premium aktif · bugün bitiyor";
  return `Premium aktif · ${gun} gün kaldı`;
}

function mesafeEtiketi(mesafeMetre?: number | null): string | null {
  if (typeof mesafeMetre !== "number" || !Number.isFinite(mesafeMetre) || mesafeMetre < 0) {
    return null;
  }
  const yuvarlanmis = Math.round(mesafeMetre);
  if (yuvarlanmis < 1000) return `${yuvarlanmis} m`;
  return `${(yuvarlanmis / 1000).toFixed(1)} km`;
}

function kapakGorseliIzinliMi(kapakUrl: string | null): boolean {
  if (!kapakUrl) return false;
  const deger = kapakUrl.trim();
  if (!deger) return false;
  if (deger.startsWith("/") && !deger.startsWith("//")) return true;
  try {
    const parsed = new URL(deger);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function VitrinKartiIci({
  vitrin,
  favoriMi = false,
  favoriyiDegistir,
  sahipMi = false,
  premium = null,
}: {
  vitrin: KesfetVitrini;
  favoriMi?: boolean;
  favoriyiDegistir?: (ad: string) => void;
  sahipMi?: boolean;
  premium?: PremiumBilgisi | null;
}) {
  // Faz C3 (Tek Asistan planı): "Kirala" artık Keşfet'ten ayrılmıyor.
  const kiralaDialogRef = useRef<HTMLDialogElement>(null);
  const {
    durum: kiralaDurumu,
    hataMesaji: kiralaHatasi,
    mevcutSlug: kiralaMevcutSlug,
    token: kiralaToken,
    formRef: kiralaFormRef,
    baslat: kiralaBaslat,
    sifirla: kiralaSifirla,
  } = useKesfetKirala(vitrin.slug);
  const premiumMetni = sahipMi ? premiumEtiketi(premium) : null;
  const mesafeMetni = mesafeEtiketi(vitrin.mesafeMetre);
  const kapakUrlKirpilmis = vitrin.kapakUrl?.trim() ?? "";
  const kapakIzinliMi = kapakGorseliIzinliMi(kapakUrlKirpilmis);
  const kapakUrlTemiz = kapakIzinliMi ? kapakUrlKirpilmis : null;

  return (
    <>
      <article
        className={`group kesfet-card flex min-h-[320px] h-full flex-col overflow-hidden rounded-2xl motion-reduce:transform-none${
          sahipMi ? " border-2! border-lp-primary! shadow-[0_0_14px_rgba(20,125,255,0.2)]" : ""
        }`}
      >
        <div className="relative aspect-[16/9] shrink-0 overflow-hidden bg-gradient-to-br from-lp-surface-soft to-lp-bg-editor">
          <Link href={`/v/${vitrin.slug}`} className="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-lp-primary">
            {kapakUrlTemiz ? (
              <Image
                src={kapakUrlTemiz}
                alt={`${vitrin.ad} vitrin kapak görseli`}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                className="kesfet-card-img object-cover object-top"
              />
            ) : kapakUrlKirpilmis ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={kapakUrlKirpilmis}
                alt={`${vitrin.ad} vitrin kapak görseli`}
                className="kesfet-card-img h-full w-full object-cover object-top"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <span className="flex h-full flex-col items-center justify-center gap-2 px-3 text-center text-lp-muted">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M3 10.5 12 4l9 6.5V20H3z" />
                  <path d="M8 20v-6h8v6" />
                </svg>
                {/* Kapak yoksa kart "yarım" görünmesin: kategori öne çıkar,
                    altında neyin eksik olduğu açıkça yazılır. */}
                <span className="text-[12px] font-black uppercase leading-[1.25] tracking-[0.6px] text-lp-primary">
                  {vitrin.kategoriEtiketi}
                </span>
                <span className="text-[10px] font-bold">
                  {vitrin.kiralikMi
                    ? "Kapak görseli bekleniyor"
                    : "Kapak görseli eklenmedi"}
                </span>
              </span>
            )}
            <span className="absolute inset-0 bg-gradient-to-t from-[#0A1728] via-[#0A1728]/20 to-transparent" aria-hidden="true" />
          </Link>

          {vitrin.kiralikMi ? (
            <span className="kesfet-glass absolute left-2.5 top-2.5 rounded-[6px] border-sky-400/35! px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
              HAZIR ŞABLON
            </span>
          ) : (
            <span className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full border border-white/20 bg-black/60 px-2 py-1 text-[9px] font-black tracking-[0.5px]">
              <span className={`h-1.5 w-1.5 rounded-full ${vitrin.acikMi ? "bg-lp-mint" : "bg-red-400"}`} aria-hidden="true" />
              <span className={vitrin.acikMi ? "text-lp-mint" : "text-red-400"}>
                {vitrin.acikMi ? "AÇIK" : "KAPALI"}
              </span>
            </span>
          )}

          {sahipMi ? (
            <span className="absolute bottom-2 left-2.5 rounded-lg border border-lp-primary bg-lp-primary px-2 py-1 text-[9px] font-black text-lp-on-primary">
              Senin vitrinin
            </span>
          ) : null}

          {favoriyiDegistir ? (
            <button
              type="button"
              onClick={() => favoriyiDegistir(vitrin.ad)}
              aria-label={favoriMi ? `${vitrin.ad} favorilerden çıkar` : `${vitrin.ad} favorilere ekle`}
              aria-pressed={favoriMi}
              className="kesfet-glass absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center rounded-full border-white/25! bg-[#050C1C]/70 text-white backdrop-blur-md transition-all hover:bg-[#050C1C]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill={favoriMi ? "#ff5252" : "none"} stroke={favoriMi ? "#ff5252" : "currentColor"} strokeWidth="1.8" aria-hidden="true">
                <path d="M12 21s-6.5-4.2-8.2-8.2A5.2 5.2 0 0 1 12 5.2a5.2 5.2 0 0 1 8.2 7.6C18.5 16.8 12 21 12 21z" />
              </svg>
            </button>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col justify-between gap-3 p-4">
          <div className="space-y-1">
            <p className="line-clamp-2 text-[10px] font-bold uppercase leading-[1.25] tracking-[0.12em] text-lp-primary">
              {vitrin.kategoriEtiketi}
            </p>
            <h3 className="truncate text-base font-extrabold tracking-tight text-lp-text">
              <Link href={`/v/${vitrin.slug}`} className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary">
                {vitrin.ad}
              </Link>
            </h3>
            <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] font-semibold text-lp-muted">
              <span className="flex min-w-0 items-center gap-1 truncate">
                <svg className="shrink-0 text-lp-primary" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2C8.1 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13c0-3.9-3.1-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5z" />
                </svg>
                <span className="truncate">{vitrin.konum}</span>
                {mesafeMetni ? (
                  <span className="shrink-0 rounded-full border border-lp-primary/30 bg-lp-primary/10 px-1.5 py-0.5 text-[9px] font-black text-lp-primary">
                    {mesafeMetni}
                  </span>
                ) : null}
              </span>
              {typeof vitrin.puan === "number" ? (
                <span className="flex shrink-0 items-center gap-1 font-bold text-lp-text">
                  <svg className="shrink-0 text-amber-400" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="m12 2 3 6 6.5 1-4.7 4.6 1.1 6.4L12 17l-5.9 3 1.1-6.4L2.5 9 9 8z" />
                  </svg>
                  <span>{vitrin.puan.toFixed(1)}</span>
                </span>
              ) : null}
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            {!vitrin.kiralikMi ? (
              <p className="text-[10px] font-semibold text-lp-muted">
                {vitrin.urunSayisi > 0 ? `${vitrin.urunSayisi} ürün` : "Henüz ürün eklenmedi"}
              </p>
            ) : null}

            {vitrin.kiralikMi ? (
              <p className="flex min-w-0 items-baseline gap-1.5 text-xs">
                <span className="shrink-0 font-extrabold text-amber-400">Ücretsiz dene</span>
                <span className="truncate text-[11px] text-slate-300">· Sektöre özel hazır şablon</span>
              </p>
            ) : null}

            {premiumMetni ? (
              <p className="flex min-w-0 items-center gap-1 text-[10px] font-bold text-amber-600">
                <svg className="shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="m12 2 3 6 6.5 1-4.7 4.6 1.1 6.4L12 17l-5.9 3 1.1-6.4L2.5 9 9 8z" />
                </svg>
                <span className="truncate">{premiumMetni}</span>
              </p>
            ) : null}

            <div className={vitrin.kiralikMi ? "grid grid-cols-[minmax(0,1fr)_auto] gap-1.5" : "grid grid-cols-1 gap-2"}>
              {vitrin.kiralikMi ? (
                <>
                  <Link href={`/v/${vitrin.slug}`} className="flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white/[0.06] px-2.5 text-[11.5px] font-bold text-slate-100 transition-colors hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary">
                    <DukkanIkonu />
                    İncele
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      kiralaDialogRef.current?.showModal();
                      kiralaBaslat();
                    }}
                    className="kesfet-btn-primary flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-[11.5px] font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary focus-visible:ring-offset-2"
                  >
                    <svg className="shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <circle cx="8" cy="12" r="3.5" />
                      <path d="M11.5 12H21l-1.5 2.5M17 12v2.5" />
                    </svg>
                    Şablonu Kullan
                  </button>
                </>
              ) : (
                <Link href={`/v/${vitrin.slug}`} className="flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white/[0.06] px-3 text-xs font-bold text-slate-100 transition-colors hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary">
                  <DukkanIkonu />
                  İncele
                </Link>
              )}
            </div>
          </div>
        </div>
      </article>

      {/* Faz C3 (Tek Asistan planı, 2026-09-02): "Kirala" artık ayrı bir
       * sayfaya (/rent-demo) sıçramıyor — kullanıcı Keşfet'ten hiç
       * ayrılmadan aynı akışı (useKesfetKirala) burada görüyor. Yalnız
       * son adımda (native form POST → 303 zinciri) tarayıcı /v/:slug'a
       * geçer; bu her zaman olması gereken, tek kaçınılmaz sıçrama. */}
      <dialog
        ref={kiralaDialogRef}
        aria-labelledby={`kirala-baslik-${vitrin.slug}`}
        onClose={kiralaSifirla}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-lp-border bg-lp-surface p-0 text-lp-text shadow-2xl backdrop:bg-black/60"
      >
        <div className="p-5">
          <div className="flex items-start gap-3">
            <VixrexAvatar size={40} halo decorative />
            <div className="min-w-0">
              <h2 id={`kirala-baslik-${vitrin.slug}`} className="truncate text-[14px] font-black">Vixrex</h2>
              <p className="mt-1 text-[12px] font-semibold text-lp-muted">{vitrin.ad} vitrini işletmene ayarlıyorum</p>
            </div>
            <button
              type="button"
              onClick={() => kiralaDialogRef.current?.close()}
              aria-label="Kurulum panelini kapat"
              className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lp-muted hover:bg-lp-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="mt-4 space-y-2" aria-live="polite">
            {kiralaDurumu === "kontrolEdiliyor" || kiralaDurumu === "gonderiliyor" ? (
              <>
                <div className="max-w-[85%] rounded-t-xl rounded-br-xl rounded-bl-[4px] border border-lp-border bg-lp-surface-soft px-3.5 py-3 text-[13px] leading-relaxed text-lp-text-alt">
                  Vitrini işletmene ayarlıyorum… 🎉
                </div>
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] leading-[1.5] text-lp-text-alt">
                  <span className="font-black text-amber-500">⚠️ Deneme sürümü — yalnız bu cihazda.</span>{" "}
                  Vitrinin 14 gün boyunca ücretsiz. Kalıcı hale getirmek için
                  vitrin yönetim ekranından Google ile giriş yapman yeterli.
                </div>
              </>
            ) : null}

            {kiralaDurumu === "hata" ? (
              <>
                <div className="max-w-[85%] rounded-t-xl rounded-br-xl rounded-bl-[4px] border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-[13px] leading-relaxed text-red-300">
                  {kiralaHatasi || "Şablon şu anda hazırlanamıyor."}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    kiralaSifirla();
                    kiralaBaslat();
                  }}
                  className="flex min-h-10 w-full items-center justify-center rounded-xl bg-lp-primary px-3 text-[12px] font-black text-lp-on-primary"
                >
                  Tekrar dene
                </button>
              </>
            ) : null}

            {kiralaDurumu === "zatenVitriniVar" ? (
              <>
                <div className="max-w-[85%] rounded-t-xl rounded-br-xl rounded-bl-[4px] border border-lp-border bg-lp-surface-soft px-3.5 py-3 text-[13px] leading-relaxed text-lp-text-alt">
                  Bu hesapla ikinci bir vitrin oluşturulamaz — zaten bir vitrinin var.
                </div>
                {kiralaMevcutSlug ? (
                  <Link
                    href={`/v/${encodeURIComponent(kiralaMevcutSlug)}`}
                    className="flex min-h-10 w-full items-center justify-center rounded-xl bg-lp-primary px-3 text-[12px] font-black text-lp-on-primary"
                  >
                    Mevcut vitrinine git
                  </Link>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </dialog>
      {/* Misafir yolu: gerçek <form> POST — fetch/JS ile yönlendirme takip
       * edilmez, tarayıcı 303 zincirini native izlesin diye (bkz.
       * useKesfetKirala.ts ve /rent-demo/page.tsx'teki aynı desen). */}
      <form ref={kiralaFormRef} method="POST" action="/api/rent-demo" hidden>
        <input type="hidden" name="slug" value={vitrin.slug} />
        <input type="hidden" name="recaptchaToken" value={kiralaToken ?? ""} />
      </form>
    </>
  );
}

export const VitrinKarti = memo(VitrinKartiIci);

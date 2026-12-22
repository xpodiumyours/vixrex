"use client";

import { useState } from "react";
import Link from "next/link";
import { PREMIUM_ILE_YAYINLA } from "@/lib/fiyatlandirma";

interface Props {
  yayinlaniyor: boolean;
  silmeOnayi: boolean;
  yayinla: () => Promise<void>;
  silmeOnayla: () => void;
  sil: () => Promise<void>;
  setSilmeOnayi: (v: boolean) => void;
  temelTamam: boolean;
  eksikTemelSayisi: number;
  kiralikVitrinMi: boolean;
  premiumAktifMi: boolean;
  yasalOnayli: boolean;
  onayVeriliyor: boolean;
  onayVer: (beyanlar: { privacyAcknowledged: boolean; termsAccepted: boolean; publicationConsent: boolean }) => Promise<boolean>;
  showPublishButton?: boolean;
  durumMetni?: string;
  yuzde?: number;
  isPublished?: boolean;
  disOnayAcik?: boolean;
  onDisOnayDegisti?: (acik: boolean) => void;
}

export function PublishBar({
  yayinlaniyor,
  silmeOnayi,
  yayinla,
  silmeOnayla,
  sil,
  setSilmeOnayi,
  temelTamam,
  eksikTemelSayisi,
  kiralikVitrinMi,
  premiumAktifMi,
  yasalOnayli,
  onayVeriliyor,
  onayVer,
  showPublishButton = true,
  durumMetni: _durumMetni,
  yuzde = 0,
  isPublished = true,
  disOnayAcik,
  onDisOnayDegisti,
}: Props) {
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [publicationConsent, setPublicationConsent] = useState(false);
  const [reapproving, setReapproving] = useState(false);
  const [onayAcik, setOnayAcik] = useState(false);
  const readyToRecord = privacyAcknowledged && termsAccepted && !yayinlaniyor;
  const showConsentForm = !yasalOnayli || reapproving;
  const aktifOnayAcik = disOnayAcik !== undefined ? disOnayAcik : onayAcik;
  const gosterOnayFormu = !yasalOnayli && showConsentForm && aktifOnayAcik;

  const premiumGerekli = kiralikVitrinMi && !premiumAktifMi;
  const hazir = yasalOnayli && (temelTamam || premiumGerekli);
  const doluluk = Math.max(0, Math.min(100, Math.round(yuzde)));
  const yayinEtiketi = yayinlaniyor
    ? "Yayınlanıyor…"
    : !yasalOnayli
    ? "Yayınla — önce yasal onay gerekiyor"
    : premiumGerekli
    ? PREMIUM_ILE_YAYINLA
    : temelTamam
    ? "Yayınla"
    : `Yayınla — ${eksikTemelSayisi} zorunlu alan eksik`;

  return (
    <>
      <div className="ml-auto flex items-center gap-1.5">
        {isPublished ? (
          silmeOnayi ? (
            <div className="flex flex-wrap items-center gap-1.5 bg-red-950/80 border border-red-500/40 rounded-lg px-2 py-0.5">
              <span className="text-[10px] text-red-300">Yaptığın tüm değişiklikler silinecek ve vitrin son yayınlanan hâline dönecek. Emin misin?</span>
              <button
                type="button"
                onClick={() => void sil()}
                disabled={yayinlaniyor}
                className="whitespace-nowrap text-[10px] font-bold text-red-400 underline decoration-dotted hover:text-red-300 disabled:opacity-50"
              >
                {yayinlaniyor ? "Siliniyor…" : "Evet, sil"}
              </button>
              <button
                type="button"
                onClick={() => setSilmeOnayi(false)}
                disabled={yayinlaniyor}
                className="whitespace-nowrap text-[10px] font-semibold text-[#A9BBDA] underline decoration-dotted hover:text-[#F7FBFF] disabled:opacity-50"
              >
                Vazgeç
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={silmeOnayla}
              disabled={yayinlaniyor}
              className="whitespace-nowrap text-[10px] font-medium text-[#A9BBDA] hover:text-[#F7FBFF] underline decoration-dotted disabled:opacity-50 px-1"
              title="Değişiklikleri bırak"
            >
              Değişiklikleri bırak
            </button>
          )
        ) : null}

        {premiumGerekli ? (
          <Link
            href="/app/hesap"
            className="whitespace-nowrap rounded-lg border border-[#294D88] bg-[#112448] px-2 py-1 text-[10px] font-bold text-[#D9E7FF] transition hover:border-[#147DFF] hover:text-[#F7FBFF]"
          >
            Paketleri İncele
          </Link>
        ) : null}

        {showPublishButton ? (
          <button
            type="button"
            onClick={() => {
              const next = !aktifOnayAcik;
              if (!yasalOnayli) onDisOnayDegisti?.(next);
              return yasalOnayli ? void yayinla() : setOnayAcik(next);
            }}
            disabled={
              yayinlaniyor || (yasalOnayli && !premiumGerekli && !temelTamam)
            }
            aria-label={yayinEtiketi}
            aria-expanded={!yasalOnayli ? aktifOnayAcik : undefined}
            title={
              !yasalOnayli
                ? "Yayınlamadan önce yasal onay gerekli."
                : temelTamam || premiumGerekli
                ? premiumGerekli
                  ? "Bu hazır vitrin premium üyelikle yayınlanır."
                  : undefined
                : `Yayınlamadan önce ${eksikTemelSayisi} zorunlu alanı doldur.`
            }
            className={`relative h-7 shrink-0 overflow-hidden rounded-lg border px-3 text-[11px] font-bold text-[#F7FBFF] shadow-sm transition disabled:cursor-not-allowed ${
              hazir
                ? "border-[#57B7FF]/40 bg-gradient-to-r from-[#57B7FF] to-[#147DFF] hover:brightness-110"
                : "border-[#294D88] bg-[#112448] hover:border-[#147DFF]"
            }`}
          >
            {!hazir ? (
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#57B7FF]/70 to-[#147DFF]/70 transition-all duration-500"
                style={{ width: `${doluluk}%` }}
              />
            ) : null}
            <span className="relative flex items-center gap-1.5">
              <span>{yayinlaniyor ? "Yayınlanıyor…" : "Yayınla"}</span>
              {!hazir && !yayinlaniyor ? (
                <span className="rounded-md bg-[#050B1A]/60 px-1 py-px text-[9px] font-black tabular-nums text-[#D9E7FF]">
                  %{doluluk}
                </span>
              ) : null}
            </span>
          </button>
        ) : null}
      </div>

      {gosterOnayFormu ? (
        <div
          data-vixrex-legal-card="true"
          className="basis-full w-full mt-2 space-y-2 rounded-xl border border-[#294D88] bg-[#112448] p-3 text-[11px] leading-relaxed text-[#D9E7FF] shadow-lg"
        >
          <p className="font-bold text-[#F7FBFF] text-[11px]">Yayın Öncesi Yasal Onay</p>
          <p className="text-[#A9BBDA]">Aydınlatma Metni ve Kullanım Şartları yayınlama için gereklidir; Açık Rıza Beyanı isteğe bağlıdır.</p>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              aria-label="Aydınlatma metnini okudum"
              checked={privacyAcknowledged}
              disabled={onayVeriliyor}
              onChange={(e) => setPrivacyAcknowledged(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#147DFF]"
            />
            <span>
              <a href="/legal/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#57B7FF] underline">Aydınlatma Metni</a>
              {"'ni okudum ve bilgilendirildim."}
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              aria-label="Kullanım şartlarını kabul ediyorum"
              checked={termsAccepted}
              disabled={onayVeriliyor}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#147DFF]"
            />
            <span>
              <a href="/legal/terms" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#57B7FF] underline">Kullanım Şartları</a>
              {"'nı kabul ediyorum."}
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              aria-label="Açık rıza veriyorum"
              checked={publicationConsent}
              disabled={onayVeriliyor}
              onChange={(e) => setPublicationConsent(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#147DFF]"
            />
            <span>
              {"(İsteğe bağlı) "}
              <a href="/legal/consent" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#57B7FF] underline">Açık Rıza Beyanı</a>
              {"'nda açıklanan yenilik, kampanya ve vitrin geliştirme bildirimlerine kendi isteğimle rıza veriyorum."}
            </span>
          </label>
          <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#294D88]">
            <button
              type="button"
              onClick={() => {
                setOnayAcik(false);
                onDisOnayDegisti?.(false);
              }}
              className="px-2 py-0.5 text-[#A9BBDA] hover:text-[#F7FBFF]"
            >
              Kapat
            </button>
            <button
              type="button"
              disabled={!readyToRecord || onayVeriliyor}
              onClick={async () => {
                if (yayinlaniyor) return;
                const ok = await onayVer({ privacyAcknowledged, termsAccepted, publicationConsent });
                if (ok) {
                  setReapproving(false);
                  setOnayAcik(false);
                  onDisOnayDegisti?.(false);
                  if (temelTamam) await yayinla();
                }
              }}
              className="rounded-lg bg-[#10B981] px-3 py-1 font-bold text-[#06152F] transition hover:brightness-110 disabled:opacity-50"
            >
              {onayVeriliyor ? "Kaydediliyor…" : temelTamam ? "Onayla ve Yayınla" : "Onayı Kaydet"}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

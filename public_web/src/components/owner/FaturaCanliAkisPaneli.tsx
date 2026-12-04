"use client";

import { useEffect, useState } from "react";
import type { FaturaBeklemeSatir } from "@/lib/faturaOtomatikBekleme";

interface FaturaCanliAkisPaneliProps {
  asama: "okunuyor" | "kartlaniyor";
  okunanSatirlar: FaturaBeklemeSatir[];
  hazirKartSayisi?: number;
  toplamKartSayisi?: number;
  dosyaAdi?: string | null;
  dosyaOnizleme?: string | null;
  dosyaOzeti?: string | null;
  onArkaPlanaAl?: () => void;
}

function sureBicimle(saniye: number): string {
  const dk = String(Math.floor(saniye / 60)).padStart(2, "0");
  const sn = String(saniye % 60).padStart(2, "0");
  return `${dk}:${sn}`;
}

function fiyatYaz(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "";
  return `${n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
}

/**
 * 3D okuma sahnesinin üstünde geçen süreyi, aşama durumunu, yüklenen belge özetini,
 * Arka Plana Al özgürlüğünü ve platformdan 1. aşama bittiğinde dönen gerçek satırları
 * yavaşça birer birer ekrana akıtır.
 */
function FaturaSureSayaci() {
  const [gecenSaniye, setGecenSaniye] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setGecenSaniye((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span className="fatura-sure-sayac text-sky-400 font-mono tabular-nums" aria-label="Geçen süre">
      {sureBicimle(gecenSaniye)}
    </span>
  );
}

export function FaturaCanliAkisPaneli({
  asama,
  okunanSatirlar,
  hazirKartSayisi,
  toplamKartSayisi,
  dosyaAdi,
  dosyaOnizleme,
  dosyaOzeti,
  onArkaPlanaAl,
}: FaturaCanliAkisPaneliProps) {
  const [gorunenAdet, setGorunenAdet] = useState(0);

  const etkinAdet = okunanSatirlar.length === 0 ? 0 : Math.min(gorunenAdet, okunanSatirlar.length);

  // Platformdan gelen gerçek satırları yavaş yavaş birer birer ekrana akıt
  useEffect(() => {
    if (okunanSatirlar.length === 0 || etkinAdet >= okunanSatirlar.length) return;
    const t = window.setTimeout(() => {
      setGorunenAdet((n) => Math.min(okunanSatirlar.length, n + 1));
    }, 450);
    return () => window.clearTimeout(t);
  }, [okunanSatirlar.length, etkinAdet]);

  const gosterilenler = okunanSatirlar.slice(0, etkinAdet);
  const gercekToplam =
    typeof toplamKartSayisi === "number" && Number.isInteger(toplamKartSayisi) && toplamKartSayisi > 0
      ? toplamKartSayisi
      : 0;
  const gercekHazir =
    typeof hazirKartSayisi === "number" && Number.isInteger(hazirKartSayisi) && hazirKartSayisi >= 0
      ? Math.min(hazirKartSayisi, gercekToplam)
      : 0;
  const gercekYuzde =
    asama === "kartlaniyor" && gercekToplam > 0
      ? Math.min(99, Math.round((gercekHazir / gercekToplam) * 100))
      : null;

  return (
    <div className="fatura-canli-akis w-full max-w-xl mx-auto flex flex-col gap-5">
      <div className="fatura-canli-ust flex flex-wrap items-center justify-between gap-3">
        <span className="fatura-canli-hap inline-flex items-center gap-2.5 px-4 py-2 rounded-full text-xs font-semibold text-slate-200">
          <span className="energy-dot fatura-enerji-nokta" aria-hidden="true" />
          <span>
            {asama === "kartlaniyor"
              ? "Aşama 2 / 2 · Görseller ve katalog bilgileri eşleştiriliyor"
              : "Aşama 1 / 2 · Fatura satırları okunuyor"}
          </span>
          <span className="text-slate-500">|</span>
          <FaturaSureSayaci />
        </span>
        {onArkaPlanaAl && (
          <button
            type="button"
            className="btn-ghost fatura-arka-plan-btn px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer"
            onClick={onArkaPlanaAl}
          >
            <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
            </svg>
            Arka Plana Al · İşine Devam Et
          </button>
        )}
      </div>

      {/* Yüklenen belge + sürekli ilerleme çubuğu */}
      <div className="fatura-belge-serit-kutu rounded-2xl p-4 sm:p-5 text-left w-full">
        <div className="fatura-belge-serit flex items-center justify-between mb-3">
          <div className="fatura-belge-sol flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-sky-400 shrink-0 fatura-mini-belge" aria-hidden="true">
              {dosyaOnizleme ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={dosyaOnizleme} alt="" className="fatura-mini-belge-img w-full h-full object-cover rounded-xl" />
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              )}
            </div>
            <div className="fatura-belge-meta min-w-0">
              <strong className="text-xs font-bold text-white tracking-tight block truncate">{dosyaAdi || "Yüklenen fatura belgesi"}</strong>
              <span className="text-[11px] text-slate-400 block truncate">{dosyaOzeti || "Arka planda güvenle işleniyor"}</span>
            </div>
          </div>
          <span className="fatura-yuzde-deger text-xs font-bold font-mono text-sky-400 bg-sky-500/10 px-2.5 py-1 rounded-lg shrink-0">
            {gercekYuzde !== null
              ? `%${gercekYuzde} · ${gercekHazir} / ${gercekToplam} kart hazır`
              : asama === "kartlaniyor"
                ? "Ürün kartları hazırlanıyor"
                : "Fatura okunuyor"}
          </span>
        </div>
        <div className="fatura-ilerleme-iz w-full h-1.5 rounded-full bg-white/5 overflow-hidden" aria-hidden="true">
          {gercekYuzde !== null ? (
            <div className="fatura-ilerleme-dolgu h-full bg-gradient-to-r from-sky-400 to-blue-500 rounded-full transition-all duration-300" style={{ width: `${gercekYuzde}%` }} />
          ) : (
            <div className="fatura-ilerleme-dolgu fatura-ilerleme-dolgu--belirsiz h-full bg-gradient-to-r from-sky-400 to-blue-500 rounded-full" />
          )}
        </div>
      </div>

      {/* Yavaş yavaş akan gerçek okunan satırlar */}
      <div className="fatura-akan-liste w-full text-left" aria-live="polite">
        <div className="fatura-akan-baslik flex items-center justify-between px-1 mb-2.5 text-xs font-bold text-slate-400 uppercase tracking-wider">
          <span>Okunan Bilgiler</span>
          <strong className="text-xs text-sky-400 font-medium normal-case">
            {okunanSatirlar.length > 0
              ? `${gosterilenler.length} / ${okunanSatirlar.length} satır yakalandı`
              : "Satırlar bekleniyor…"}
          </strong>
        </div>

        {gosterilenler.length === 0 ? (
          <div className="fatura-akan-bekle flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.03] text-xs text-slate-400">
            <span className="fatura-yukleyici" aria-hidden="true" />
            <span>Belge bağlantısı kuruldu, ürün satırları ve adetler çıkarılıyor…</span>
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {gosterilenler.map((satir, idx) => (
              <li key={`${satir.model}-${satir.ad}-${idx}`} className="stream-row fatura-akan-satir">
                <div className="fatura-akan-sol">
                  <span className="fatura-akan-ikon" aria-hidden="true">
                    {satir.model ? satir.model.slice(-3) : String(idx + 1).padStart(2, "0")}
                  </span>
                  <div className="fatura-akan-detay">
                    <div className="fatura-akan-baslik-satir">
                      {satir.model && <span className="fatura-akan-kod">{satir.model}</span>}
                      <span className="fatura-akan-ad">{satir.ad}</span>
                    </div>
                    <div className="fatura-akan-alt">
                      {satir.adet !== null && (
                        <span>{satir.adet}{satir.birim ? ` ${satir.birim}` : " adet"}</span>
                      )}
                      {satir.birimFiyat !== null && (
                        <span>· Alış <strong>{fiyatYaz(satir.birimFiyat)}</strong></span>
                      )}
                      {satir.barkod && <span>· Barkod {satir.barkod}</span>}
                    </div>
                  </div>
                </div>
                <span className={`fatura-akan-durum${asama === "kartlaniyor" ? " fatura-akan-durum--eslesiyor" : ""}`}>
                  {satir.gorselHazir === true
                    ? "Görsel bulundu ✓"
                    : asama === "kartlaniyor"
                      ? "Görsel aranıyor…"
                      : "Satır okundu"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

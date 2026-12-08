"use client";

import { useEffect, useRef, useState } from "react";
import type { FaturaBeklemeSatir, FaturaCanliIzleme } from "@/lib/faturaOtomatikBekleme";

interface FaturaCanliAkisPaneliProps {
  asama: "okunuyor" | "kartlaniyor";
  okunanSatirlar: FaturaBeklemeSatir[];
  hazirKartSayisi?: number;
  toplamKartSayisi?: number;
  canliIzleme?: FaturaCanliIzleme | null;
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
 * 3D okuma sahnesinin üstünde geçen süreyi, canlı okuma ve katalog eşleştirme adımlarını,
 * yüklenen belge özetini, Arka Plana Al özgürlüğünü ve okunan gerçek fatura satırlarını
 * (adet ve alış fiyatlarıyla birlikte) sabit kaydırma penceresi içinde akıcı biçimde sunar.
 */
export function FaturaCanliAkisPaneli({
  asama,
  okunanSatirlar,
  hazirKartSayisi,
  toplamKartSayisi,
  canliIzleme,
  dosyaAdi,
  dosyaOnizleme,
  dosyaOzeti,
  onArkaPlanaAl,
}: FaturaCanliAkisPaneliProps) {
  const [gecenSaniye, setGecenSaniye] = useState(0);
  const [gorunenAdet, setGorunenAdet] = useState(0);
  const listeRef = useRef<HTMLUListElement | null>(null);
  const kullaniciYukariKaydirdi = useRef(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setGecenSaniye((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const etkinAdet = okunanSatirlar.length === 0 ? 0 : Math.min(gorunenAdet, okunanSatirlar.length);

  // Okunan gerçek satırları faturadaki kalem sayısına uyumlu akıcı hızla ekrana akıt
  useEffect(() => {
    if (okunanSatirlar.length === 0 || etkinAdet >= okunanSatirlar.length) return;
    const gecikmeMs = etkinAdet === 0 ? 80 : okunanSatirlar.length >= 25 ? 150 : 260;
    const t = window.setTimeout(() => {
      setGorunenAdet((n) => Math.min(okunanSatirlar.length, n + 1));
    }, gecikmeMs);
    return () => window.clearTimeout(t);
  }, [okunanSatirlar.length, etkinAdet]);

  // Yeni satır aktıkça pencereyi yumuşakça en son satıra kaydır (esnaf yukarı kaydırıp incelemiyorsa)
  useEffect(() => {
    const el = listeRef.current;
    if (!el || kullaniciYukariKaydirdi.current) return;
    el.scrollTop = el.scrollHeight;
  }, [etkinAdet]);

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

  const dusunmeSayisi = canliIzleme?.dusunmeAdimiSayisi ?? 0;
  const aramaSayisi = canliIzleme?.aramaSorguSayisi ?? 0;
  const incelenenSayfaSayisi = canliIzleme?.incelenenSayfaSayisi ?? 0;

  const adim1Tamam = dusunmeSayisi > 0 || aramaSayisi > 0 || incelenenSayfaSayisi > 0 || gecenSaniye >= 7;
  const adim2Tamam = incelenenSayfaSayisi > 0 || aramaSayisi >= 2 || gecenSaniye >= 18;

  const canliAdimlar: Array<{
    baslik: string;
    durum: "tamam" | "aktif" | "bekliyor";
    etiket: string;
  }> = [
    {
      baslik: "Fatura tablosu, ürün satırları, adetler ve alış fiyatları okunuyor",
      durum: adim1Tamam ? "tamam" : "aktif",
      etiket: adim1Tamam ? "Okundu" : "İşleniyor",
    },
    {
      baslik: "Stok kodları ve ürün adları üretici markalarla eşleştiriliyor",
      durum: adim2Tamam ? "tamam" : adim1Tamam ? "aktif" : "bekliyor",
      etiket: adim2Tamam
        ? "Eşleşti"
        : aramaSayisi > 0
          ? `${aramaSayisi} katalog sorgusu`
          : adim1Tamam
            ? "Eşleşiyor"
            : "Sırada",
    },
    {
      baslik: "Resmî üretici katalog sayfaları ve ürün görselleri doğrulanıyor",
      durum: adim2Tamam ? "aktif" : "bekliyor",
      etiket:
        incelenenSayfaSayisi > 0
          ? `${incelenenSayfaSayisi} sayfa incelendi`
          : adim2Tamam
            ? "Taranıyor"
            : "Sırada",
    },
  ];

  const sagDurumMetni =
    okunanSatirlar.length > 0
      ? `${gosterilenler.length} / ${okunanSatirlar.length} satır yakalandı`
      : incelenenSayfaSayisi > 0
        ? `${incelenenSayfaSayisi} katalog sayfası incelendi`
        : aramaSayisi > 0
          ? `${aramaSayisi} marka kataloğu taranıyor`
          : "Satırlar bekleniyor…";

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
          <span className="fatura-sure-sayac text-sky-400 font-mono tabular-nums" aria-label="Geçen süre">
            {sureBicimle(gecenSaniye)}
          </span>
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

      {/* Yüklenen belge + kesintisiz canlı ilerleme çubuğu */}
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
                : incelenenSayfaSayisi > 0
                  ? "Katalog görselleri taranıyor"
                  : "Fatura okunuyor"}
          </span>
        </div>
        <div className="fatura-ilerleme-iz w-full h-1.5 rounded-full bg-white/5 overflow-hidden" aria-hidden="true">
          {gercekYuzde !== null ? (
            <div className="fatura-ilerleme-dolgu h-full bg-gradient-to-r from-sky-400 to-blue-500 rounded-full transition-all duration-300" style={{ width: `${gercekYuzde}%` }} />
          ) : (
            <div className="fatura-ilerleme-dolgu fatura-ilerleme-dolgu--belirsiz h-full rounded-full" />
          )}
        </div>
      </div>

      {/* Canlı okuma adımları ve kaydırmalı ürün satırı akışı */}
      <div className="fatura-akan-liste w-full text-left" aria-live="polite">
        <div className="fatura-akan-baslik flex items-center justify-between px-1 mb-2.5 text-xs font-bold text-slate-400 uppercase tracking-wider">
          <span>Okunan Bilgiler</span>
          <strong className="text-xs text-sky-400 font-medium normal-case">
            {sagDurumMetni}
          </strong>
        </div>

        {gosterilenler.length === 0 ? (
          <div className="fatura-canli-adimlar" role="status">
            {canliAdimlar.map((adimItem, idx) => (
              <div
                key={adimItem.baslik}
                className={`fatura-canli-adim fatura-canli-adim--${adimItem.durum}`}
              >
                <div className="fatura-canli-adim-sol">
                  {adimItem.durum === "tamam" ? (
                    <span className="fatura-adim-tamam-ikon" aria-hidden="true">✓</span>
                  ) : adimItem.durum === "aktif" ? (
                    <span className="fatura-yukleyici" aria-hidden="true" />
                  ) : (
                    <span className="fatura-adim-bekle-nokta" aria-hidden="true">
                      {idx + 1}
                    </span>
                  )}
                  <span className="fatura-canli-adim-metin">{adimItem.baslik}</span>
                </div>
                <span className={`fatura-canli-adim-rozet fatura-canli-adim-rozet--${adimItem.durum}`}>
                  {adimItem.etiket}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <ul
            ref={listeRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              const altMesafe = el.scrollHeight - el.scrollTop - el.clientHeight;
              kullaniciYukariKaydirdi.current = altMesafe > 48;
            }}
            className="fatura-akan-pencere flex flex-col gap-2.5"
          >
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
                <span
                  className={`fatura-akan-durum${
                    satir.gorselHazir === true
                      ? " fatura-akan-durum--hazir"
                      : asama === "kartlaniyor"
                        ? " fatura-akan-durum--eslesiyor"
                        : ""
                  }`}
                >
                  {satir.gorselHazir === true
                    ? "Kart hazır ✓"
                    : asama === "kartlaniyor"
                      ? "Kart hazırlanıyor…"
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

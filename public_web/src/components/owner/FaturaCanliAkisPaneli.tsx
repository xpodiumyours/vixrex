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

const KADRAN_YARICAP = 28;
const KADRAN_CEVRE = Number((2 * Math.PI * KADRAN_YARICAP).toFixed(2));

/**
 * Vixrex Özel Canlı Fatura & Katalog Komuta Sahnesi:
 * Optik tarama mercekli belge prizması, dairesel hassas ilerleme kadranı,
 * 3'lü canlı ticari telemetri şeridi, ışıklı dikey istasyon hattı ve
 * alış fiyatlarını koruyan kaydırmalı ürün kartı akışı.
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

  useEffect(() => {
    if (okunanSatirlar.length === 0 || etkinAdet >= okunanSatirlar.length) return;
    const gecikmeMs = etkinAdet === 0 ? 80 : okunanSatirlar.length >= 25 ? 150 : 250;
    const t = window.setTimeout(() => {
      setGorunenAdet((n) => Math.min(okunanSatirlar.length, n + 1));
    }, gecikmeMs);
    return () => window.clearTimeout(t);
  }, [okunanSatirlar.length, etkinAdet]);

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
  const aktifFazNo = adim2Tamam ? 3 : adim1Tamam ? 2 : 1;

  const canliAdimlar: Array<{
    baslik: string;
    alt: string;
    durum: "tamam" | "aktif" | "bekliyor";
    etiket: string;
  }> = [
    {
      baslik: "Fatura tablosu, ürün satırları, adetler ve alış fiyatları okunuyor",
      alt: "Birim alış tutarları kâr marjı hesabın için korunuyor",
      durum: adim1Tamam ? "tamam" : "aktif",
      etiket: adim1Tamam ? "Okundu" : "İşleniyor",
    },
    {
      baslik: "Stok kodları ve ürün adları üretici markalarla eşleştiriliyor",
      alt: "Çok markalı satırlar kendi resmî üreticisine ayrıştırılıyor",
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
      alt: "Doğrulanan ürün fotoğrafları yüksek çözünürlükle çekiliyor",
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

  const kadranOffset =
    gercekYuzde !== null
      ? Number((KADRAN_CEVRE * (1 - gercekYuzde / 100)).toFixed(2))
      : Number((KADRAN_CEVRE * 0.66).toFixed(2));

  return (
    <div className="fatura-canli-akis w-full max-w-2xl mx-auto flex flex-col gap-4">
      {/* Üst Durum & Arka Plana Al Şeridi */}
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

      {/* Vixrex Özel Optik Belge & Dairesel Hassas Kadran Konsolu */}
      <div className="fatura-imza-konsol rounded-3xl p-4 sm:p-5 text-left w-full">
        <div className="fatura-komuta-izgara">
          <div className="fatura-optik-sol">
            <div className="fatura-optik-mercek" aria-hidden="true">
              {dosyaOnizleme ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={dosyaOnizleme} alt="" className="fatura-mini-belge-img" />
              ) : (
                <svg className="w-6 h-6 text-sky-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              )}
              <span className="fatura-optik-isin" />
              <span className="fatura-optik-kose fatura-optik-kose--ust" />
              <span className="fatura-optik-kose fatura-optik-kose--alt" />
            </div>

            <div className="fatura-belge-meta min-w-0">
              <span className="fatura-imza-etiket">VIXREX CANLI KATALOG MOTORU</span>
              <strong className="fatura-imza-dosya">{dosyaAdi || "Yüklenen fatura belgesi"}</strong>
              <span className="fatura-imza-alt">{dosyaOzeti || "Belge ve resmî üretici katalogları işleniyor"}</span>
              <div className="mt-2">
                <span className="fatura-yuzde-deger">
                  {gercekYuzde !== null
                    ? `%${gercekYuzde} · ${gercekHazir} / ${gercekToplam} kart hazır`
                    : asama === "kartlaniyor"
                      ? "Ürün kartları hazırlanıyor"
                      : incelenenSayfaSayisi > 0
                        ? "Katalog görselleri taranıyor"
                        : "Fatura okunuyor"}
                </span>
              </div>
            </div>
          </div>

          {/* Çift Halkalı Hassas Kadran */}
          <div className="fatura-kadran-kutu" aria-hidden="true">
            <svg className="fatura-kadran-svg" viewBox="0 0 72 72">
              <defs>
                <linearGradient id="vx-kadran-renk" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#7DD3FC" />
                  <stop offset="55%" stopColor="#25A4FC" />
                  <stop offset="100%" stopColor="#34D399" />
                </linearGradient>
              </defs>
              <circle className="fatura-kadran-iz" cx="36" cy="36" r={KADRAN_YARICAP} fill="none" />
              <circle
                className={`fatura-kadran-yay${gercekYuzde === null ? " fatura-kadran-yay--canli" : ""}`}
                cx="36"
                cy="36"
                r={KADRAN_YARICAP}
                fill="none"
                stroke="url(#vx-kadran-renk)"
                strokeDasharray={KADRAN_CEVRE}
                strokeDashoffset={kadranOffset}
              />
            </svg>
            <div className="fatura-kadran-merkez">
              <strong>{gercekYuzde !== null ? `${gercekHazir}/${gercekToplam}` : `${aktifFazNo}/3`}</strong>
              <span>{gercekYuzde !== null ? "KART" : "ADIM"}</span>
            </div>
          </div>
        </div>

        {/* Kesintisiz Çift Katmanlı Prizma Işık Şeridi */}
        <div className="fatura-ilerleme-iz mt-4" aria-hidden="true">
          {gercekYuzde !== null ? (
            <div
              className="fatura-ilerleme-dolgu"
              style={{ width: `${gercekYuzde}%` }}
            />
          ) : (
            <div className="fatura-ilerleme-dolgu fatura-ilerleme-dolgu--belirsiz" />
          )}
        </div>

        {/* 3'lü Canlı Ticari Telemetri Şeridi */}
        <div className="fatura-telemetri-serit mt-3.5">
          <div className="fatura-telemetri-kutu">
            <span>FATURA SATIRI</span>
            <strong>
              {okunanSatirlar.length > 0
                ? `${okunanSatirlar.length} Kalem`
                : adim1Tamam
                  ? "Tablo Okundu"
                  : "Taranıyor"}
            </strong>
          </div>
          <div className="fatura-telemetri-kutu">
            <span>RESMÎ KATALOG</span>
            <strong>
              {incelenenSayfaSayisi > 0
                ? `${incelenenSayfaSayisi} Sayfa`
                : aramaSayisi > 0
                  ? `${aramaSayisi} Sorgu`
                  : asama === "kartlaniyor"
                    ? "Doğrulandı"
                    : "Eşleşiyor"}
            </strong>
          </div>
          <div className="fatura-telemetri-kutu">
            <span>HAZIR ÜRÜN KARTI</span>
            <strong>
              {gercekToplam > 0
                ? `${gercekHazir} / ${gercekToplam}`
                : asama === "kartlaniyor"
                  ? "Kaydediliyor"
                  : "Sırada"}
            </strong>
          </div>
        </div>
      </div>

      {/* Işıklı İstasyon Hattı & Alış Fiyatlı Mini Ürün Kartı Akışı */}
      <div className="fatura-akan-liste w-full text-left" aria-live="polite">
        <div className="fatura-akan-baslik flex items-center justify-between px-1 mb-2.5 text-xs font-bold text-slate-400 uppercase tracking-wider">
          <span>Okunan Bilgiler</span>
          <strong className="text-xs text-sky-400 font-medium normal-case">
            {sagDurumMetni}
          </strong>
        </div>

        {gosterilenler.length === 0 ? (
          <div className="fatura-boru-hatti" role="status">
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
                  <div className="fatura-canli-adim-govde">
                    <span className="fatura-canli-adim-metin">{adimItem.baslik}</span>
                    <span className="fatura-canli-adim-alt">{adimItem.alt}</span>
                  </div>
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
              <li
                key={`${satir.model}-${satir.ad}-${idx}`}
                className={`stream-row fatura-akan-satir${
                  satir.gorselHazir === true ? " fatura-akan-satir--hazir" : ""
                }`}
              >
                <div className="fatura-akan-sol">
                  <span className="fatura-akan-ikon" aria-hidden="true">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div className="fatura-akan-detay">
                    <div className="fatura-akan-baslik-satir">
                      {satir.model && <span className="fatura-akan-kod">{satir.model}</span>}
                      <span className="fatura-akan-ad">{satir.ad}</span>
                    </div>
                    <div className="fatura-akan-alt">
                      {satir.adet !== null && (
                        <span className="fatura-akan-miktar-hap">
                          {satir.adet}{satir.birim ? ` ${satir.birim}` : " adet"}
                        </span>
                      )}
                      {satir.birimFiyat !== null && (
                        <span className="fatura-akan-alis-hap">
                          Alış <strong>{fiyatYaz(satir.birimFiyat)}</strong>
                        </span>
                      )}
                      {satir.barkod && <span className="fatura-akan-barkod">Barkod {satir.barkod}</span>}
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

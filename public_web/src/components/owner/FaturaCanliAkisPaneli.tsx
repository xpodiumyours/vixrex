"use client";

import { useEffect, useState } from "react";
import type { FaturaBeklemeSatir, FaturaCanliIzleme } from "@/lib/faturaOtomatikBekleme";
import { onizlemeKartiGorseli } from "@/lib/faturaOnizlemeGorseli";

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
const RAF_ONIZLEME_YUVALARI = ["01", "02", "03", "04"] as const;

/**
 * Vixrex Canlı Okuma ve Ürün Kartı Hazırlık Akışı:
 * - Küçültülmüş fatura fotoğrafı veya lazer yoktur.
 * - Merkezde gerçek Vixrex asistan ikonunun etrafında %100 GPU (transform 3D) ile dönen
 *   3 farklı Vixrex mavisi 3D gradyan yörüngesi çalışır (sıfır ekran kasması).
 * - İç kaydırma kilidi (max-height / zorla scrollTop) yoktur; hazırlanan ürün kartları
 *   okumanın doğal devamı olarak sayfa boyunca özgürce aşağı akar ve serbestçe gezilir.
 */
export function FaturaCanliAkisPaneli({
  asama,
  okunanSatirlar,
  hazirKartSayisi,
  toplamKartSayisi,
  canliIzleme,
  dosyaAdi,
  dosyaOzeti,
  onArkaPlanaAl,
}: FaturaCanliAkisPaneliProps) {
  const [gecenSaniye, setGecenSaniye] = useState(0);
  const [gorunenAdet, setGorunenAdet] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setGecenSaniye((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const etkinAdet = okunanSatirlar.length === 0 ? 0 : Math.min(gorunenAdet, okunanSatirlar.length);

  useEffect(() => {
    if (okunanSatirlar.length === 0 || etkinAdet >= okunanSatirlar.length) return;
    const gecikmeMs = etkinAdet === 0 ? 70 : okunanSatirlar.length >= 25 ? 120 : 210;
    const t = window.setTimeout(() => {
      setGorunenAdet((n) => Math.min(okunanSatirlar.length, n + 1));
    }, gecikmeMs);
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

  const dusunmeSayisi = canliIzleme?.dusunmeAdimiSayisi ?? 0;
  const aramaSayisi = canliIzleme?.aramaSorguSayisi ?? 0;
  const incelenenSayfaSayisi = canliIzleme?.incelenenSayfaSayisi ?? 0;

  const adim1Tamam = dusunmeSayisi > 0 || aramaSayisi > 0 || incelenenSayfaSayisi > 0 || gecenSaniye >= 7;
  const adim2Tamam = incelenenSayfaSayisi > 0 || aramaSayisi >= 2 || gecenSaniye >= 18;
  const aktifFazNo = adim2Tamam ? 3 : adim1Tamam ? 2 : 1;

  const canliAdimlar: Array<{
    kisaBaslik: string;
    baslik: string;
    durum: "tamam" | "aktif" | "bekliyor";
    etiket: string;
  }> = [
    {
      kisaBaslik: "1. Tablo & Alış",
      baslik: "Fatura tablosu, ürün satırları, adetler ve alış fiyatları okunuyor",
      durum: adim1Tamam ? "tamam" : "aktif",
      etiket: adim1Tamam ? "Okundu" : "İşleniyor",
    },
    {
      kisaBaslik: "2. Marka Bağı",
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
      kisaBaslik: "3. Katalog Fotoğrafı",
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

  const kadranOffset =
    gercekYuzde !== null
      ? Number((KADRAN_CEVRE * (1 - gercekYuzde / 100)).toFixed(2))
      : Number((KADRAN_CEVRE * 0.64).toFixed(2));

  return (
    <div className="fatura-canli-akis w-full max-w-2xl mx-auto flex flex-col gap-4">
      {/* Üst Aşama & Arka Plana Al Şeridi */}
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

      {/* Nano Banana 3D Safir Kristal Dalga + 3D Üçlü Vixrex Mavisi Yörüngeli Asistan ve Safir Sayaç Kadranı */}
      <div className="fatura-vitrin-tezgah rounded-3xl p-4 sm:p-5 text-left w-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/vixrex_okuma_kristal_dalga.webp"
          alt=""
          aria-hidden="true"
          className="fatura-kristal-dalga-doku"
          decoding="async"
        />
        <div className="fatura-komuta-izgara relative z-10">
          <div className="fatura-asistan-sol">
            <div className="fatura-asistan-3d" aria-hidden="true">
              <span className="fatura-asistan-cekirdek-isik" />
              <span className="fatura-3d-yorunge fatura-3d-yorunge--ana" />
              <span className="fatura-3d-yorunge fatura-3d-yorunge--buz" />
              <span className="fatura-3d-yorunge fatura-3d-yorunge--safir" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/vixrex_v_crystal_mascot.webp"
                alt=""
                width={46}
                height={46}
                className="fatura-asistan-ikon"
                decoding="async"
              />
            </div>

            <div className="fatura-belge-meta min-w-0">
              <span className="fatura-imza-etiket">VIXREX CANLI ÜRÜN HAZIRLIĞI</span>
              <strong className="fatura-imza-dosya">{dosyaAdi || "Yüklenen fatura belgesi"}</strong>
              <span className="fatura-imza-alt">
                {dosyaOzeti || "Okunan ürünler hemen aşağıda satış fiyatı belirlemeye hazırlanıyor"}
              </span>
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

          {/* Nano Banana 3D Safir Saatçi İlerleme Kadranı + Canlı Değer */}
          <div className="fatura-kadran-kutu" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/vixrex_sayac_safir_kadran.webp"
              alt=""
              width={86}
              height={86}
              className="fatura-safir-kadran-gorsel"
              decoding="async"
            />
            <svg className="fatura-kadran-svg" viewBox="0 0 72 72">
              <defs>
                <linearGradient id="vx-kadran-renk" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1D4ED8" />
                  <stop offset="50%" stopColor="#147DFF" />
                  <stop offset="100%" stopColor="#7DD3FC" />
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

        {/* %100 GPU Hızlandırmalı (translate3d) Üçlü Vixrex Mavisi Enerji Şeridi */}
        <div className="fatura-ilerleme-iz mt-4 relative z-10" aria-hidden="true">
          {gercekYuzde !== null ? (
            <div
              className="fatura-ilerleme-dolgu"
              style={{ width: `${gercekYuzde}%` }}
            />
          ) : (
            <div className="fatura-ilerleme-dolgu fatura-ilerleme-dolgu--belirsiz" />
          )}
        </div>

        {/* 3'lü Canlı Vitrin Göstergesi */}
        <div className="fatura-telemetri-serit mt-3.5 relative z-10">
          <div className="fatura-telemetri-kutu">
            <span>YAKALANAN KALEM</span>
            <strong>
              {okunanSatirlar.length > 0
                ? `${okunanSatirlar.length} Ürün`
                : adim1Tamam
                  ? "Tablo Okundu"
                  : "Taranıyor"}
            </strong>
          </div>
          <div className="fatura-telemetri-kutu">
            <span>ÜRETİCİ KATALOĞU</span>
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
            <span>ÜRÜN KARTLARI</span>
            <strong>
              {gercekToplam > 0
                ? `${gercekHazir} / ${gercekToplam} Hazır`
                : asama === "kartlaniyor"
                  ? "Diziliyor"
                  : "Hazırlıkta"}
            </strong>
          </div>
        </div>
      </div>

      {/* Okumanın Doğrudan Devamı Olarak Serbestçe Sayfada Aşağı Akan Ürün Kartları (Kaydırma Kilidi Yok) */}
      <div className="fatura-akan-liste w-full text-left" aria-live="polite">
        <div className="fatura-akan-baslik flex items-center justify-between px-1 mb-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
          <span>Okunan Bilgiler · Hazırlanan Ürün Kartları</span>
          <strong className="text-xs text-sky-400 font-medium normal-case">
            {sagDurumMetni}
          </strong>
        </div>

        {gosterilenler.length === 0 ? (
          <div className="fatura-hazirlik-sahne" role="status">
            <div className="fatura-faz-serit">
              {canliAdimlar.map((adimItem, idx) => (
                <div
                  key={adimItem.kisaBaslik}
                  className={`fatura-faz-kapsul fatura-faz-kapsul--${adimItem.durum}`}
                >
                  <div className="fatura-faz-ust">
                    {adimItem.durum === "tamam" ? (
                      <span className="fatura-adim-tamam-ikon" aria-hidden="true">✓</span>
                    ) : adimItem.durum === "aktif" ? (
                      <span className="fatura-yukleyici" aria-hidden="true" />
                    ) : (
                      <span className="fatura-adim-bekle-nokta" aria-hidden="true">{idx + 1}</span>
                    )}
                    <strong className="fatura-faz-kisa">{adimItem.kisaBaslik}</strong>
                    <span className={`fatura-canli-adim-rozet fatura-canli-adim-rozet--${adimItem.durum}`}>
                      {adimItem.etiket}
                    </span>
                  </div>
                  <p className="fatura-canli-adim-metin">{adimItem.baslik}</p>
                </div>
              ))}
            </div>

            <div className="fatura-raf-iskelet-izgara" aria-hidden="true">
              {RAF_ONIZLEME_YUVALARI.map((no, idx) => (
                <div
                  key={no}
                  className={`fatura-raf-yuva${idx < aktifFazNo ? " fatura-raf-yuva--canli" : ""}`}
                >
                  <div className="fatura-raf-yuva-ust">
                    <span className="fatura-raf-yuva-no">KART {no}</span>
                    <span className="fatura-raf-yuva-durum">
                      {incelenenSayfaSayisi > 0 ? "Görsel eşleşiyor" : "Yuva hazırlanıyor"}
                    </span>
                  </div>
                  <div className="fatura-raf-yuva-cizgi fatura-raf-yuva-cizgi--uzun" />
                  <div className="fatura-raf-yuva-alt">
                    <span className="fatura-raf-yuva-etiket">Adet</span>
                    <span className="fatura-raf-yuva-etiket fatura-raf-yuva-etiket--mavi">Alış &amp; Serbest Kâr</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <ul className="fatura-raf-izgara">
            {gosterilenler.map((satir, idx) => {
              const guvenliGorsel = onizlemeKartiGorseli(satir.gorsel);
              return (
                <li
                  key={`canli-kart-${idx}`}
                  className={`stream-row fatura-akan-satir fatura-raf-kart${
                    satir.gorselHazir === true ? " fatura-akan-satir--hazir" : ""
                  }`}
                >
                  <div className="fatura-akan-vitrin-medya">
                    {guvenliGorsel ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={guvenliGorsel}
                        alt={satir.ad}
                        className="fatura-akan-vitrin-gorsel"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <div className="fatura-akan-vitrin-bekleme">
                        <span>Katalog görseli hazırlanıyor</span>
                      </div>
                    )}
                    <span
                      className={`fatura-akan-durum fatura-akan-durum--kose${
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
                          ? "Görsel eşleşiyor…"
                          : "Okundu"}
                    </span>
                  </div>

                  <div className="fatura-akan-vitrin-govde">
                    <div className="fatura-raf-kart-ust">
                      <span className="fatura-akan-marka">{satir.marka || "Vitrin Ürünü"}</span>
                      {satir.adet !== null && (
                        <span className="fatura-akan-miktar-hap">
                          {satir.adet}{satir.birim ? ` ${satir.birim}` : " adet"}
                        </span>
                      )}
                    </div>

                    <span className="fatura-akan-ad">{satir.ad}</span>
                    {satir.varyant && <span className="fatura-akan-varyant">{satir.varyant}</span>}

                    {satir.birimFiyat !== null && (
                      <div className="fatura-akan-alt">
                        <span className="fatura-akan-alis-hap">
                          Alış <strong>{fiyatYaz(satir.birimFiyat)}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

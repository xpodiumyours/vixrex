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
const RAF_ONIZLEME_YUVALARI = ["01", "02", "03", "04"] as const;

/**
 * Vixrex Canlı Vitrin Tezgâhı (Sıfır Lazer, Sıfır Kasma / %100 GPU Hızlandırmalı):
 * Gerçek VixrexAvatar kristal asistan çekirdeği, dairesel vitrin doluluk kadranı,
 * boyama maliyetsiz (translate3d) elektrik mavisi-zümrüt enerji kemeri ve
 * fatura satırlarını 2 sütunlu mini vitrin rafı kartlarına dönüştüren canlı sahne.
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
    const gecikmeMs = etkinAdet === 0 ? 70 : okunanSatirlar.length >= 25 ? 140 : 230;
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

      {/* Vixrex Asistan Çekirdeği & Vitrin Dönüşüm Konsolu */}
      <div className="fatura-vitrin-tezgah rounded-3xl p-4 sm:p-5 text-left w-full">
        <div className="fatura-komuta-izgara">
          <div className="fatura-asistan-sol">
            <div className="fatura-asistan-merkez" aria-hidden="true">
              <span className="fatura-asistan-hale" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/vixrex_v_crystal_mascot.webp" alt="" width={44} height={44} className="w-11 h-11 object-contain" decoding="async" />
            </div>

            <div className="fatura-belge-meta min-w-0">
              <div className="fatura-belge-muhur-satir">
                {dosyaOnizleme && (
                  <span className="fatura-belge-pul" aria-hidden="true">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={dosyaOnizleme} alt="" className="fatura-mini-belge-img" />
                  </span>
                )}
                <span className="fatura-imza-etiket">VIXREX VİTRİN TEZGÂHI</span>
              </div>
              <strong className="fatura-imza-dosya">{dosyaAdi || "Yüklenen fatura belgesi"}</strong>
              <span className="fatura-imza-alt">{dosyaOzeti || "Ürünlerin vitrin raflarına hazırlanıyor"}</span>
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

          {/* GPU Dostu Dairesel Vitrin Doluluk Kadranı */}
          <div className="fatura-kadran-kutu" aria-hidden="true">
            <svg className="fatura-kadran-svg" viewBox="0 0 72 72">
              <defs>
                <linearGradient id="vx-kadran-renk" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#147DFF" />
                  <stop offset="52%" stopColor="#38BDF8" />
                  <stop offset="100%" stopColor="#10B981" />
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

        {/* %100 GPU Hızlandırmalı (translate3d) Elektrik Mavisi → Zümrüt Enerji Kemeri */}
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

        {/* 3'lü Canlı Vitrin Göstergesi */}
        <div className="fatura-telemetri-serit mt-3.5">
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
            <span>VİTRİN RAFI</span>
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

      {/* Canlı Oluşan 2 Sütunlu Vitrin Rafı Sahnesi */}
      <div className="fatura-akan-liste w-full text-left" aria-live="polite">
        <div className="fatura-akan-baslik flex items-center justify-between px-1 mb-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
          <span>Okunan Bilgiler</span>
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

            {/* Canlı Hazırlanan 2 Sütunlu Vitrin Rafı Yuvaları */}
            <div className="fatura-raf-iskelet-izgara" aria-hidden="true">
              {RAF_ONIZLEME_YUVALARI.map((no, idx) => (
                <div
                  key={no}
                  className={`fatura-raf-yuva${idx < aktifFazNo ? " fatura-raf-yuva--canli" : ""}`}
                >
                  <div className="fatura-raf-yuva-ust">
                    <span className="fatura-raf-yuva-no">RAF {no}</span>
                    <span className="fatura-raf-yuva-durum">
                      {incelenenSayfaSayisi > 0 ? "Görsel çekiliyor" : "Kart yuvası hazır"}
                    </span>
                  </div>
                  <div className="fatura-raf-yuva-cizgi fatura-raf-yuva-cizgi--uzun" />
                  <div className="fatura-raf-yuva-alt">
                    <span className="fatura-raf-yuva-etiket">Adet</span>
                    <span className="fatura-raf-yuva-etiket fatura-raf-yuva-etiket--yesil">Alış Fiyatı</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <ul
            ref={listeRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              const altMesafe = el.scrollHeight - el.scrollTop - el.clientHeight;
              kullaniciYukariKaydirdi.current = altMesafe > 48;
            }}
            className="fatura-akan-pencere fatura-raf-izgara"
          >
            {gosterilenler.map((satir, idx) => (
              <li
                key={`${satir.model}-${satir.ad}-${idx}`}
                className={`stream-row fatura-akan-satir fatura-raf-kart${
                  satir.gorselHazir === true ? " fatura-akan-satir--hazir" : ""
                }`}
              >
                <div className="fatura-raf-kart-ust">
                  <div className="fatura-raf-kod-grup">
                    <span className="fatura-akan-ikon" aria-hidden="true">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    {satir.model && <span className="fatura-akan-kod">{satir.model}</span>}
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
                </div>

                <span className="fatura-akan-ad">{satir.ad}</span>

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
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

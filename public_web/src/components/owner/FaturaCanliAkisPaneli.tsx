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
  magazaAdresi?: string | null;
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

const BEKLEME_KART_YUVALARI = ["01", "02"] as const;

export function VixrexVektorAsistanSahnesi() {
  return (
    <div className="fatura-vektor-sahne" aria-hidden="true">
      <span className="fatura-vektor-h1-cekirdek" />
      <svg className="fatura-vektor-svg fatura-vektor-h4-dis" viewBox="0 0 180 180" fill="none">
        <circle
          cx="90"
          cy="90"
          r="80"
          stroke="rgba(56, 189, 248, 0.22)"
          strokeWidth="1.2"
          strokeDasharray="4 7"
        />
        <circle cx="90" cy="10" r="3.2" fill="#7DD3FC" />
        <circle cx="90" cy="170" r="2.6" fill="#147DFF" />
      </svg>
      <svg className="fatura-vektor-svg fatura-vektor-h3-orta" viewBox="0 0 180 180" fill="none">
        <defs>
          <linearGradient id="vxOrtaSafir" x1="18" y1="18" x2="162" y2="162" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#147DFF" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#147DFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle
          cx="90"
          cy="90"
          r="66"
          stroke="url(#vxOrtaSafir)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray="250 170"
        />
      </svg>
      <svg className="fatura-vektor-svg fatura-vektor-h2-ic" viewBox="0 0 180 180" fill="none">
        <circle
          cx="90"
          cy="90"
          r="53"
          stroke="#38BDF8"
          strokeOpacity="0.72"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray="96 72"
        />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/vixrex_v_crystal_mascot.webp"
        alt=""
        width={82}
        height={82}
        className="fatura-vektor-asistan-ikon"
        decoding="async"
      />
    </div>
  );
}

/**
 * Vixrex Vektör Safir Okuma ve Tüketici Kalitesinde Ürün Kartı Akışı:
 * - Sabit yükseklikli üst sahne elemanları birbirini itmez (CLS = 0).
 * - Yapay bit-eşlem görseller yerine net SVG vektör halkaları ve baskın Vixrex asistan ikonu kullanılır.
 * - Hazırlanan kartlarda ham stok kodu veya yapay "Mağaza GPS" ön eki bulunmaz; yalnızca gerçek mağaza adresi yazılır.
 */
export function FaturaCanliAkisPaneli({
  asama,
  okunanSatirlar,
  hazirKartSayisi,
  toplamKartSayisi,
  canliIzleme,
  magazaAdresi,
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

  const aramaSayisi = canliIzleme?.aramaSorguSayisi ?? 0;
  const incelenenSayfaSayisi = canliIzleme?.incelenenSayfaSayisi ?? 0;

  const solDurumMetni =
    gercekYuzde !== null
      ? `%${gercekYuzde} · ${gercekHazir} / ${gercekToplam} kart hazır`
      : asama === "kartlaniyor"
        ? "Ürün kartları hazırlanıyor"
        : incelenenSayfaSayisi > 0
          ? "Katalog görselleri taranıyor"
          : aramaSayisi > 0
            ? "Marka katalogları taranıyor"
            : "Fatura okunuyor";

  const sagDurumMetni =
    okunanSatirlar.length > 0
      ? `${gosterilenler.length} / ${okunanSatirlar.length} satır yakalandı`
      : incelenenSayfaSayisi > 0
        ? `${incelenenSayfaSayisi} katalog sayfası incelendi`
        : aramaSayisi > 0
          ? `${aramaSayisi} marka kataloğu taranıyor`
          : "Satırlar bekleniyor…";

  return (
    <div className="fatura-canli-akis w-full max-w-2xl mx-auto flex flex-col gap-3.5">
      <div className="fatura-canli-ust flex flex-wrap items-center justify-between gap-2">
        <span className="fatura-canli-hap inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold text-slate-200 min-w-0 max-w-full">
          <span className="truncate">
            {asama === "kartlaniyor"
              ? "Aşama 2 / 2 · Görseller ve katalog bilgileri eşleştiriliyor"
              : "Aşama 1 / 2 · Fatura satırları okunuyor"}
          </span>
        </span>
        {onArkaPlanaAl && (
          <button
            type="button"
            className="btn-ghost fatura-arka-plan-btn px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
            onClick={onArkaPlanaAl}
          >
            <svg className="w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
            </svg>
            Arka Plana Al · İşine Devam Et
          </button>
        )}
      </div>

      {/* Sabit Yükseklikli, Sıfır Kayma Yapan Vektör Safir Okuma Sahnesi */}
      <div className="fatura-vitrin-tezgah rounded-3xl p-5 w-full">
        <div className="fatura-ferah-merkez">
          <VixrexVektorAsistanSahnesi />

          <div className="fatura-sabit-durum-cubuk w-full" role="status">
            <div className="fatura-sabit-durum-ust">
              <span className="fatura-sabit-durum-sol">
                <span className="energy-dot fatura-enerji-nokta shrink-0" aria-hidden="true" />
                <span className="truncate">{solDurumMetni}</span>
              </span>
              <span className="fatura-sure-sayac text-sky-400 font-mono tabular-nums shrink-0" aria-label="Geçen süre">
                {sureBicimle(gecenSaniye)}
              </span>
            </div>
            <div className="fatura-ilerleme-iz" aria-hidden="true">
              {gercekYuzde !== null ? (
                <div className="fatura-ilerleme-dolgu" style={{ width: `${gercekYuzde}%` }} />
              ) : (
                <div className="fatura-ilerleme-dolgu fatura-ilerleme-dolgu--belirsiz" />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Ürün Kartları Akışı — Tek Satır Başlık, Sabit Izgara, Eleman İtme Yok */}
      <div className="fatura-akan-liste w-full text-left" aria-live="polite">
        <div className="fatura-akan-baslik flex items-center justify-between gap-2 px-1 mb-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
          <span className="truncate">Okunan Bilgiler</span>
          <strong className="text-xs text-sky-400 font-semibold normal-case shrink-0 tabular-nums">
            {sagDurumMetni}
          </strong>
        </div>

        {gosterilenler.length === 0 ? (
          <div className="fatura-raf-izgara" aria-hidden="true">
            {BEKLEME_KART_YUVALARI.map((no) => (
              <div key={no} className="fatura-raf-yuva fatura-raf-yuva--canli">
                <div className="fatura-raf-yuva-ust">
                  <span className="fatura-raf-yuva-no">KART {no}</span>
                  <span className="fatura-raf-yuva-durum">{incelenenSayfaSayisi > 0 ? `${incelenenSayfaSayisi} sayfa incelendi` : "Hazırlanıyor"}</span>
                </div>
                <div className="fatura-raf-yuva-cizgi fatura-raf-yuva-cizgi--uzun" />
                <div className="fatura-raf-yuva-cizgi" />
              </div>
            ))}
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
                        <span>Görsel hazırlanıyor</span>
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
                        ? "Hazır"
                        : asama === "kartlaniyor"
                          ? "Eşleşiyor"
                          : "Okundu"}
                    </span>
                  </div>

                  <div className="fatura-akan-vitrin-govde">
                    <div className="fatura-raf-kart-ust">
                      <span className="fatura-akan-marka">{satir.marka || "Ürün"}</span>
                      {satir.adet !== null && (
                        <span className="fatura-akan-miktar-hap">
                          {satir.adet}{satir.birim ? ` ${satir.birim}` : " adet"}
                        </span>
                      )}
                    </div>

                    <span className="fatura-akan-ad">{satir.ad}</span>
                    {satir.varyant && <span className="fatura-akan-varyant">{satir.varyant}</span>}

                    {magazaAdresi && (
                      <p className="fatura-kart-adres">{magazaAdresi}</p>
                    )}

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

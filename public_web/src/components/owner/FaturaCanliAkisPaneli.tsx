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

export function VixrexVektorAsistanSahnesi({ kompakt = false }: { kompakt?: boolean } = {}) {
  const disBoyut = kompakt ? 42 : 96;
  const ikonBoyut = kompakt ? 23 : 50;

  return (
    <div
      className={`fatura-vektor-sahne relative inline-flex items-center justify-center shrink-0${
        kompakt ? " fatura-vektor-sahne--kompakt" : ""
      }`}
      style={{ position: "relative", width: disBoyut, height: disBoyut }}
      aria-hidden="true"
    >
      <span
        className="fatura-vektor-h1-cekirdek absolute rounded-full pointer-events-none"
        style={{
          position: "absolute",
          width: Math.round(disBoyut * 0.72),
          height: Math.round(disBoyut * 0.72),
        }}
      />
      <svg
        className="fatura-vektor-svg fatura-vektor-halka absolute inset-0 pointer-events-none"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        width={disBoyut}
        height={disBoyut}
        viewBox="0 0 120 120"
        fill="none"
      >
        <defs>
          <linearGradient id="vxSeffafSafirHalka" x1="12" y1="12" x2="108" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.92" />
            <stop offset="52%" stopColor="#147DFF" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#147DFF" stopOpacity="0.04" />
          </linearGradient>
        </defs>
        <circle
          cx="60"
          cy="60"
          r="52"
          stroke="rgba(56, 189, 248, 0.16)"
          strokeWidth="1.5"
        />
        <circle
          cx="60"
          cy="60"
          r="52"
          stroke="url(#vxSeffafSafirHalka)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="195 135"
        />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/vixrex_v_crystal_mascot.webp"
        alt=""
        width={ikonBoyut}
        height={ikonBoyut}
        className="fatura-vektor-asistan-ikon relative object-contain select-none pointer-events-none"
        style={{ position: "relative", zIndex: 2, width: ikonBoyut, height: ikonBoyut }}
        decoding="async"
      />
    </div>
  );
}

export function FaturaCanliAkisPaneli({
  asama,
  okunanSatirlar,
  hazirKartSayisi,
  toplamKartSayisi,
  canliIzleme,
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
    const gecikmeMs = etkinAdet === 0 ? 40 : okunanSatirlar.length >= 25 ? 65 : 130;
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
  const gercekAdimToplami = dusunmeSayisi + aramaSayisi + incelenenSayfaSayisi;

  const zamanTabanliOkumaMetni =
    gecenSaniye < 6
      ? "Fatura okunuyor"
      : gecenSaniye < 15
        ? "Belge satırları ve adetler ayrıştırılıyor"
        : gecenSaniye < 26
          ? "Marka ve stok kodları kontrol ediliyor"
          : "Üretici kataloğu ve ürün fotoğrafları doğrulanıyor";

  const hazirGorselliSatirSayisi = okunanSatirlar.filter((s) => s.gorselHazir === true).length;

  const solDurumMetni =
    gercekYuzde !== null
      ? `%${gercekYuzde} · ${gercekHazir} / ${gercekToplam} kart hazır`
      : asama === "kartlaniyor"
        ? "Ürün kartları hazırlanıyor"
        : incelenenSayfaSayisi > 0
          ? "Katalog görselleri taranıyor"
          : aramaSayisi > 0
            ? "Marka katalogları taranıyor"
            : okunanSatirlar.length > 0
              ? "Fatura satırları okundu · Katalog taranıyor"
              : dusunmeSayisi > 0
                ? "Belge satırları çözümleniyor"
                : zamanTabanliOkumaMetni;

  const canliKatalogOzetMetni =
    incelenenSayfaSayisi > 0
      ? `${incelenenSayfaSayisi} katalog sayfası incelendi`
      : aramaSayisi > 0
        ? `${aramaSayisi} marka kataloğu taranıyor`
        : "";

  const sagDurumMetni =
    okunanSatirlar.length > 0
      ? gosterilenler.length < okunanSatirlar.length
        ? `${gosterilenler.length} / ${okunanSatirlar.length} satır yakalandı`
        : hazirGorselliSatirSayisi > 0 && hazirGorselliSatirSayisi < okunanSatirlar.length
          ? `${okunanSatirlar.length} satır · ${hazirGorselliSatirSayisi} görsel hazır`
          : canliKatalogOzetMetni
            ? `${okunanSatirlar.length} satır · ${canliKatalogOzetMetni}`
            : `${gosterilenler.length} / ${okunanSatirlar.length} satır yakalandı`
      : incelenenSayfaSayisi > 0
        ? `${gercekAdimToplami} adım · ${incelenenSayfaSayisi} katalog sayfası incelendi`
        : aramaSayisi > 0
          ? `${gercekAdimToplami} adım · ${aramaSayisi} marka kataloğu taranıyor`
          : gercekAdimToplami > 0
            ? `${gercekAdimToplami} okuma adımı işlendi`
            : gecenSaniye >= 6
              ? "Belge taranıyor… Ekranı kapatmadan bekleyebilirsin."
              : "Satırlar bekleniyor…";

  const kompaktUstGorunum = gosterilenler.length > 0;

  return (
    <div className="fatura-canli-akis w-full max-w-2xl mx-auto min-w-0 flex flex-col gap-2.5">
      <div className="fatura-canli-ust flex items-center justify-between gap-2 min-w-0">
        <span className="fatura-canli-hap min-w-0">
          <span className="truncate">
            {asama === "kartlaniyor"
              ? "Aşama 2 / 2 · Görseller ve katalog bilgileri eşleştiriliyor"
              : okunanSatirlar.length > 0
                ? `Aşama 1 / 2 · ${okunanSatirlar.length} ürün okundu`
                : "Aşama 1 / 2 · Fatura satırları okunuyor"}
          </span>
        </span>
        {onArkaPlanaAl && (
          <button
            type="button"
            className="fatura-arka-plan-btn shrink-0"
            onClick={onArkaPlanaAl}
          >
            <svg className="w-3 h-3 text-sky-300 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
            </svg>
            <span>Arka Plana Al · İşine Devam Et</span>
          </button>
        )}
      </div>

      {/* Tek birleşik sahne kartı: satırlar akarken çift kutu / çift görünüm oluşturmaz */}
      <div className="fatura-vitrin-tezgah rounded-2xl p-3.5 sm:p-4 w-full min-w-0">
        <div className={kompaktUstGorunum ? "fatura-ferah-merkez fatura-ferah-merkez--kompakt" : "fatura-ferah-merkez"}>
          <VixrexVektorAsistanSahnesi kompakt={kompaktUstGorunum} />

          <div className="fatura-sabit-durum-cubuk w-full min-w-0" role="status">
            <div className="fatura-sabit-durum-ust">
              <span className="fatura-sabit-durum-sol">
                <span className="energy-dot fatura-enerji-nokta shrink-0" aria-hidden="true" />
                <span className="truncate">{solDurumMetni}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 shrink-0">
                {gercekAdimToplami > 0 && (
                  <span
                    className="fatura-adim-rozet rounded-md bg-sky-500/15 border border-sky-400/30 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 tabular-nums"
                    aria-label="Tamamlanan okuma adımı"
                  >
                    {gercekAdimToplami}. adım
                  </span>
                )}
                <span className="fatura-sure-sayac text-sky-400 font-mono text-xs tabular-nums shrink-0" aria-label="Geçen süre">
                  {sureBicimle(gecenSaniye)}
                </span>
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

        <div className="fatura-akan-bolum mt-3 pt-3 border-t border-white/[0.07] w-full min-w-0 text-left" aria-live="polite">
          <div className="fatura-akan-baslik flex items-center justify-between gap-2 px-0.5 mb-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider min-w-0">
            <span className="truncate">Okunan Bilgiler</span>
            <strong className="text-[11px] text-sky-400 font-semibold normal-case shrink-0 tabular-nums">
              {sagDurumMetni}
            </strong>
          </div>

          {gosterilenler.length === 0 ? (
            <div className="fatura-raf-izgara" aria-hidden="true">
              {BEKLEME_KART_YUVALARI.map((no) => (
                <div key={no} className="fatura-raf-yuva fatura-raf-yuva--canli">
                  <div className="fatura-raf-yuva-ust">
                    <span className="fatura-raf-yuva-no">KART {no}</span>
                    <span className="fatura-raf-yuva-durum">
                      {incelenenSayfaSayisi > 0
                        ? `${incelenenSayfaSayisi} sayfa incelendi`
                        : aramaSayisi > 0
                          ? `${aramaSayisi} arama yürütülüyor`
                          : gercekAdimToplami > 0
                            ? `${gercekAdimToplami}. adım işleniyor`
                            : gecenSaniye >= 6
                              ? "Satırlar okunuyor…"
                              : "Hazırlanıyor"}
                    </span>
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
                    <div className="fatura-akan-kompakt-satir">
                      <div className="fatura-akan-vitrin-medya shrink-0">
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
                            <span>Görsel</span>
                          </div>
                        )}
                      </div>

                      <div className="fatura-akan-vitrin-govde min-w-0 flex-1">
                        <div className="fatura-raf-kart-ust">
                          <span className="fatura-akan-marka">{satir.marka || "Ürün"}</span>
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
                              ? "Hazır"
                              : asama === "kartlaniyor"
                                ? "Eşleşiyor"
                                : "Okundu"}
                          </span>
                        </div>

                        <span className="fatura-akan-ad">{satir.ad}</span>
                        {satir.varyant && <span className="fatura-akan-varyant truncate">{satir.varyant}</span>}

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
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

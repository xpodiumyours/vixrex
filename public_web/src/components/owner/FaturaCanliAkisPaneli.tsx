"use client";

import { useEffect, useState } from "react";
import type { FaturaBeklemeSatir } from "@/lib/faturaOtomatikBekleme";

interface FaturaCanliAkisPaneliProps {
  asama: "okunuyor" | "kartlaniyor";
  okunanSatirlar: FaturaBeklemeSatir[];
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
export function FaturaCanliAkisPaneli({
  asama,
  okunanSatirlar,
  dosyaAdi,
  dosyaOnizleme,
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

  // Platformdan gelen gerçek satırları yavaş yavaş birer birer ekrana akıt
  useEffect(() => {
    if (okunanSatirlar.length === 0 || etkinAdet >= okunanSatirlar.length) return;
    const t = window.setTimeout(() => {
      setGorunenAdet((n) => Math.min(okunanSatirlar.length, n + 1));
    }, 450);
    return () => window.clearTimeout(t);
  }, [okunanSatirlar.length, etkinAdet]);

  const gosterilenler = okunanSatirlar.slice(0, etkinAdet);
  const yuzde = asama === "kartlaniyor"
    ? Math.min(92, 55 + Math.round((etkinAdet / Math.max(1, okunanSatirlar.length)) * 34))
    : Math.min(48, 12 + Math.min(34, Math.floor(gecenSaniye * 1.4)));

  return (
    <div className="fatura-canli-akis">
      <div className="fatura-canli-ust">
        <span className="fatura-canli-hap">
          <span className="fatura-enerji-nokta" aria-hidden="true" />
          {asama === "kartlaniyor"
            ? "Aşama 2 / 2 · Görseller ve katalog bilgileri eşleştiriliyor"
            : "Aşama 1 / 2 · Fatura satırları okunuyor"}
          <span className="fatura-sure-sayac" aria-label="Geçen süre">
            {sureBicimle(gecenSaniye)}
          </span>
        </span>
        {onArkaPlanaAl && (
          <button
            type="button"
            className="fatura-arka-plan-btn"
            onClick={onArkaPlanaAl}
          >
            Arka Plana Al · İşine Devam Et
          </button>
        )}
      </div>

      {/* Yüklenen belge + sürekli ilerleme çubuğu */}
      <div className="fatura-belge-serit">
        <div className="fatura-belge-sol">
          <div className="fatura-mini-belge" aria-hidden="true">
            {dosyaOnizleme ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={dosyaOnizleme} alt="" className="fatura-mini-belge-img" />
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 2-1.3V8Z" />
              </svg>
            )}
          </div>
          <div className="fatura-belge-meta">
            <strong>{dosyaAdi || "Yüklenen fatura belgesi"}</strong>
            <span>{dosyaOzeti || "Arka planda güvenle işleniyor"}</span>
          </div>
        </div>
        <span className="fatura-yuzde-deger">%{yuzde}</span>
      </div>
      <div className="fatura-ilerleme-iz" aria-hidden="true">
        <div className="fatura-ilerleme-dolgu" style={{ width: `${yuzde}%` }} />
      </div>

      {/* Yavaş yavaş akan gerçek okunan satırlar */}
      <div className="fatura-akan-liste" aria-live="polite">
        <div className="fatura-akan-baslik">
          <span>Okunan Bilgiler</span>
          <strong>
            {okunanSatirlar.length > 0
              ? `${gosterilenler.length} / ${okunanSatirlar.length} satır yakalandı`
              : "Satırlar bekleniyor…"}
          </strong>
        </div>

        {gosterilenler.length === 0 ? (
          <div className="fatura-akan-bekle">
            <span className="fatura-yukleyici" aria-hidden="true" />
            <span>Belge bağlantısı kuruldu, ürün satırları ve adetler çıkarılıyor…</span>
          </div>
        ) : (
          <ul>
            {gosterilenler.map((satir, idx) => (
              <li key={`${satir.model}-${satir.ad}-${idx}`} className="fatura-akan-satir">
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
                  {asama === "kartlaniyor" ? "Görsel aranıyor…" : "Satır okundu"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

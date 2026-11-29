"use client";

import { useEffect, useState } from "react";
import type { FaturaBeklemeSatir } from "@/lib/faturaOtomatikBekleme";

interface FaturaCanliAkisPaneliProps {
  asama: "okunuyor" | "kartlaniyor";
  okunanSatirlar: FaturaBeklemeSatir[];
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
 * 3D okuma sahnesinin üstünde geçen süreyi, aşama durumunu, Arka Plana Al özgürlüğünü
 * ve platformdan 1. aşama bittiğinde dönen gerçek satırları yavaşça birer birer ekrana akıtır.
 */
export function FaturaCanliAkisPaneli({
  asama,
  okunanSatirlar,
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
    }, 420);
    return () => window.clearTimeout(t);
  }, [okunanSatirlar.length, etkinAdet]);

  const gosterilenler = okunanSatirlar.slice(0, etkinAdet);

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
            Arka plana al · işine devam et
          </button>
        )}
      </div>

      {gosterilenler.length > 0 && (
        <div className="fatura-akan-liste" aria-live="polite">
          <div className="fatura-akan-baslik">
            <span>Okunan gerçek satırlar</span>
            <strong>{gosterilenler.length} / {okunanSatirlar.length}</strong>
          </div>
          <ul>
            {gosterilenler.map((satir, idx) => (
              <li key={`${satir.model}-${satir.ad}-${idx}`} className="fatura-akan-satir">
                <div className="fatura-akan-sol">
                  {satir.model && <span className="fatura-akan-kod">{satir.model}</span>}
                  <span className="fatura-akan-ad">{satir.ad}</span>
                </div>
                <div className="fatura-akan-sag">
                  {satir.adet !== null && (
                    <span>{satir.adet}{satir.birim ? ` ${satir.birim}` : " ad"}</span>
                  )}
                  {satir.birimFiyat !== null && (
                    <strong>{fiyatYaz(satir.birimFiyat)}</strong>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

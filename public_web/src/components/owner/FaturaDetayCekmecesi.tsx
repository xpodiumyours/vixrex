"use client";

import { useState } from "react";
import Image from "next/image";
import { buildProductDetailFacts } from "@/lib/productCardPresentation";
import { faturaKatalogMetadatasi } from "@/lib/faturaUrunIcerigi";
import { onizlemeKartGorselleri } from "@/lib/faturaOnizlemeGorseli";
import { gecerliHttpsKaynakUrlMi } from "@/lib/faturaYayinKilidi";
import type { FaturaSatiri } from "./InvoiceToProducts";

const TASLAK_KATALOG_ACIKLAMASI =
  "Üretici firmanın güncel dijital ürün kataloğu (resmî site haritası) bulunamadığı ve telif güvenliği gereği pazaryerlerinden izinsiz görsel çekilmediği için ürün taslağa ayrıldı. Ürünlerim ekranından telefonunuzla fotoğraf ekleyip yayınlayabilirsiniz.";

interface FaturaDetayCekmecesiProps {
  acik: boolean;
  mod: "kart" | "fark";
  onKapat: () => void;
  satir?: FaturaSatiri & { satisFiyati?: string; onayli?: boolean; esnafGorselleri?: string[] };
  satirIndex?: number;
  gorselSayisi?: number;
  duzeltmeDegeri?: { model: string; barkod: string; marka: string };
  onDuzeltmeDegis?: (alan: "model" | "barkod" | "marka", deger: string) => void;
  onSatirDuzelt?: () => void;
  onAdaySec?: (kaynak: string) => void;
  duzeltiliyor?: boolean;
  yaziliyor?: boolean;
  islemKimligiVar?: boolean;
  farkOzeti?: {
    satirSayisi: number;
    miktarOzeti: string;
    belgeAdedi: number | null;
    adetTutuyor: boolean | null;
    tutarToplam: string;
    araToplam: string | null;
    tutarTutuyor: boolean | null;
  };
}

export function FaturaDetayCekmecesi({
  acik,
  mod,
  onKapat,
  satir,
  duzeltmeDegeri,
  onDuzeltmeDegis,
  onSatirDuzelt,
  onAdaySec,
  duzeltiliyor = false,
  yaziliyor = false,
  islemKimligiVar = false,
  farkOzeti,
}: FaturaDetayCekmecesiProps) {
  const katalog = satir?.katalog ?? null;
  const kaynakAdresi = gecerliHttpsKaynakUrlMi(katalog?.kaynak)
    ? (katalog?.kaynak ?? "").trim()
    : "";
  const gorseller = acik && satir ? onizlemeKartGorselleri(satir) : [];
  const gorselAnahtari = gorseller.join("\n");
  const [aktifIndeks, setAktifIndeks] = useState(0);
  const [oncekiAnahtar, setOncekiAnahtar] = useState(gorselAnahtari);
  let gecerliIndeks = aktifIndeks >= 0 && aktifIndeks < gorseller.length ? aktifIndeks : 0;
  if (gorselAnahtari !== oncekiAnahtar) {
    setOncekiAnahtar(gorselAnahtari);
    setAktifIndeks(0);
    gecerliIndeks = 0;
  }
  const gorsel = gorseller[gecerliIndeks] ?? null;

  if (!acik) return null;
  const urunBilgileri = katalog
    ? buildProductDetailFacts({ metadata: faturaKatalogMetadatasi(katalog) })
    : [];

  return (
    <div
      className="fatura-cekmece-perde drawer-active fixed inset-0 z-50 bg-black/70 backdrop-blur-md transition-opacity duration-300"
      role="dialog"
      aria-modal="true"
      aria-label={mod === "kart" ? "Kart detayı ve kod düzeltme" : "Belge kontrol notu"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onKapat();
      }}
    >
      <div className="fatura-cekmece glass drawer-sheet absolute top-0 right-0 bottom-0 w-full max-w-lg p-6 flex flex-col justify-between overflow-y-auto">
        <div className="fatura-cekmece-ust flex items-center justify-between pb-5 border-b border-white/10">
          <div>
            <div className="fatura-cekmece-goz text-[10px] font-bold uppercase tracking-wider text-sky-400">
              {mod === "kart" ? "Kart Detayı ve Kod Düzeltme" : "Belge Kontrol Notu"}
            </div>
            <h4 className="text-base font-extrabold text-white mt-0.5">
              {mod === "kart"
                ? katalog?.resmiAd || satir?.ad || satir?.model || "Ürün Kartı"
                : "Miktar ve Tutar Karşılaştırması"}
            </h4>
          </div>
          <button
            type="button"
            className="fatura-cekmece-kapat w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center text-sm transition-colors cursor-pointer"
            onClick={onKapat}
            aria-label="Kapat"
          >
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="fatura-cekmece-govde">
          {mod === "fark" && farkOzeti ? (
            <div className="fatura-cekmece-bloklar">
              <div className="fatura-cekmece-kutu">
                <div className="fatura-cekmece-satir">
                  <span>Okunan ürün satırı</span>
                  <strong>{farkOzeti.satirSayisi} satır</strong>
                </div>
                <div className="fatura-cekmece-satir">
                  <span>Satır miktar toplamı</span>
                  <strong>{farkOzeti.miktarOzeti || "—"}</strong>
                </div>
                {farkOzeti.belgeAdedi !== null && (
                  <div className="fatura-cekmece-satir">
                    <span>Belgedeki genel miktar</span>
                    <strong className={farkOzeti.adetTutuyor === false ? "fatura-uyari-renk" : ""}>
                      {farkOzeti.belgeAdedi}
                    </strong>
                  </div>
                )}
                <div className="fatura-cekmece-satir">
                  <span>Satır tutarları (KDV hariç)</span>
                  <strong>{farkOzeti.tutarToplam}</strong>
                </div>
                {farkOzeti.araToplam && (
                  <div className="fatura-cekmece-satir">
                    <span>Belge ara toplamı</span>
                    <strong className={farkOzeti.tutarTutuyor === false ? "fatura-uyari-renk" : ""}>
                      {farkOzeti.araToplam}
                    </strong>
                  </div>
                )}
              </div>
              <p className="fatura-aciklama">
                Vixrex uydurma sayı kullanmaz. Belgedeki genel toplamla satır toplamları arasında fark varsa onaylamadan önce ilgili kartın adedini ve tutarını kontrol edebilirsin.
              </p>
            </div>
          ) : satir ? (
            <div className="fatura-cekmece-bloklar">
              {gorsel ? (
                <div>
                  <div className="fatura-cekmece-gorsel-kutu bg-[#0B1730]">
                    <Image
                      src={gorsel}
                      alt={katalog?.resmiAd || satir.ad}
                      width={640}
                      height={640}
                      unoptimized
                      className="fatura-cekmece-gorsel object-contain"
                    />
                  </div>
                  {gorseller.length > 1 && (
                    <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                      {gorseller.map((fotoUrl, idx) => (
                        <button
                          key={`${fotoUrl}-${idx}`}
                          type="button"
                          onClick={() => setAktifIndeks(idx)}
                          aria-label={`${idx + 1}. fotoğrafı göster`}
                          aria-pressed={idx === gecerliIndeks}
                          className={`relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border bg-[#0B1730] p-1 transition cursor-pointer ${
                            idx === gecerliIndeks
                              ? "border-sky-400 ring-2 ring-sky-400/20"
                              : "border-white/10 opacity-70 hover:opacity-100"
                          }`}
                        >
                          <Image
                            src={fotoUrl}
                            alt={`${katalog?.resmiAd || satir.ad} - ${idx + 1}. fotoğraf`}
                            width={120}
                            height={120}
                            sizes="56px"
                            unoptimized
                            className="vixrex-oz-gorsel h-auto max-h-full w-auto max-w-full rounded-[6px] object-contain"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="fatura-cekmece-gorselsiz">Üretici kataloğu yok (Taslak)</div>
              )}

              <div className="fatura-cekmece-kutu">
                <div className="fatura-cekmece-satir">
                  <span>Kaynak</span>
                  <strong>
                    {kaynakAdresi ? (
                      <a href={kaynakAdresi} target="_blank" rel="noreferrer" className="fatura-cekmece-link">
                        {katalog?.kaynakFirma || "Resmî Kaynak"} ↗
                      </a>
                    ) : (
                      satir.uyari?.trim() || "Üretici kataloğu yok (Taslak)"
                    )}
                  </strong>
                </div>
                {!katalog ? (
                  <p className="fatura-aciklama">
                    {TASLAK_KATALOG_ACIKLAMASI}
                  </p>
                ) : !kaynakAdresi && !satir.uyari?.trim() ? (
                  <p className="fatura-aciklama">
                    {TASLAK_KATALOG_ACIKLAMASI}
                  </p>
                ) : null}
                {katalog && (
                  <>
                    <div className="fatura-cekmece-satir">
                      <span>Eşleşme</span>
                      <strong>
                        {katalog.dayanak === "barkod"
                          ? "Barkod"
                          : katalog.dayanak === "ad"
                            ? "Ürün adı"
                            : "Ürün kodu"}
                      </strong>
                    </div>
                    <div className="fatura-cekmece-satir">
                      <span>Hazır görsel</span>
                      <strong>{gorseller.length} adet</strong>
                    </div>
                    {katalog.gorselAdaylari.length > 0 && (
                      <div className="fatura-cekmece-satir">
                        <span>Fotoğraf adayları</span>
                        <span className="flex flex-wrap gap-2 justify-end">
                          {katalog.gorselAdaylari.slice(0, 3).map((aday, idx) => (
                            <a key={aday} href={aday} target="_blank" rel="noreferrer" className="fatura-cekmece-link">
                              Aday {idx + 1} ↗
                            </a>
                          ))}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>

              {(satir.celiski?.adaylar.length ?? 0) > 0 && (
                <div className="fatura-cekmece-kutu">
                  <div className="fatura-cekmece-etiket">Aday Eşleşmeler</div>
                  <ul className="fatura-adaylar">
                    {satir.celiski?.adaylar.map((aday) => (
                      <li key={aday.kaynak || aday.ad}>
                        {gecerliHttpsKaynakUrlMi(aday.kaynak) ? (
                          <a href={aday.kaynak} target="_blank" rel="noreferrer">
                            {aday.ad}
                          </a>
                        ) : (
                          aday.ad
                        )}
                        {gecerliHttpsKaynakUrlMi(aday.kaynak) && Array.isArray(aday.gorseller) && onAdaySec && (
                          <button
                            type="button"
                            className="fatura-ikincil"
                            onClick={() => onAdaySec(aday.kaynak)}
                            disabled={yaziliyor || duzeltiliyor}
                          >
                            Bunu seç
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {katalog?.aciklama && (
                <div className="fatura-cekmece-kutu">
                  <div className="fatura-cekmece-etiket">Ürün Açıklaması</div>
                  <p className="fatura-aciklama">{katalog.aciklama}</p>
                </div>
              )}

              {urunBilgileri.length > 0 && (
                <div className="fatura-cekmece-kutu">
                  <div className="fatura-cekmece-etiket">Ürün Bilgileri</div>
                  <dl className="fatura-cekmece-ozellikler">
                    {urunBilgileri.map((ozellik, i) => (
                      <div key={`${ozellik.key}-${i}`} className="fatura-cekmece-satir">
                        <dt>{ozellik.label}</dt>
                        <dd>{ozellik.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {islemKimligiVar && onDuzeltmeDegis && onSatirDuzelt && (
                <form
                  className="fatura-cekmece-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSatirDuzelt();
                  }}
                >
                  <div className="fatura-cekmece-etiket">Kodu veya Markayı Düzelt</div>
                  <label>
                    <span>Ürün Kodu</span>
                    <input
                      type="text"
                      value={duzeltmeDegeri?.model ?? satir.model}
                      onChange={(e) => onDuzeltmeDegis("model", e.target.value)}
                    />
                  </label>
                  <label>
                    <span>Barkod</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="869..."
                      value={duzeltmeDegeri?.barkod ?? satir.barkod}
                      onChange={(e) => onDuzeltmeDegis("barkod", e.target.value)}
                    />
                  </label>
                  <label>
                    <span>Marka</span>
                    <input
                      type="text"
                      value={duzeltmeDegeri?.marka ?? satir.marka ?? ""}
                      onChange={(e) => onDuzeltmeDegis("marka", e.target.value)}
                    />
                  </label>
                  <button
                    type="submit"
                    className="fatura-birincil"
                    disabled={yaziliyor || duzeltiliyor}
                  >
                    {duzeltiliyor ? "Aranıyor…" : "Yeniden Eşleştir"}
                  </button>
                </form>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

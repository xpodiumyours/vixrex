import type { ReactNode } from "react";
import type { VitrinField } from "@/lib/vitrinFieldSchema";
import { alanOnemi } from "@/lib/vitrinReadiness";
import { ImagePickerPanel } from "./ImagePickerPanel";
import { turkeyProvinces, getDistrictsForProvince } from "@/lib/turkeyCities";
import { GoogleIcon } from "@/lib/vitrinBrandIcons";
import type { HazirGorsel } from "../hooks/useOwnerActions";

// TEK giriş bileşeni — metin/uzunMetin/görsel/seçim/il/ilçe/GPS hepsi
// burada, `seciliAlan.tip`e göre dallanır. 2026-09-03'ten (Çalışma masası
// / Yön C, Faz 3) beri panelin ALT ŞERİDİNDE render edilir — sayfada
// dolaşan balonun (SpotlightGuide) içinde DEĞİL; balon yeniden konumlanınca
// yazma yeri artık sıçramıyor, sabit kalıyor. `seciliAlan` boşken de
// (özgür yazım, NLU motoru cümleden alanı kendi bulur) aynı kutu çalışır.

interface Props {
  compact?: boolean;
  isPublished?: boolean;
  /** Seçili alanın kayıtlı değeri — kutuya yazılmaz, üst şeritte özet olarak
   * görünür (esnaf mevcut değeri kendi mesajı sanmasın). */
  kayitliDeger?: string;
  /** "Tüm alanlar" haritasını açar — bilgi artık panelin içinde olduğu için
   * erişim buradan verilir. */
  onHaritaAc?: () => void;
  trailing?: ReactNode;
  seciliAlan: VitrinField | null;
  giris: string;
  girisRef: React.RefObject<HTMLTextAreaElement | null>;
  /** owner draft'tan okunan mevcut il değeri — ilçe dropdown'unun bağımlısı */
  mevcutIl?: string;
  /** owner draft'tan okunan mevcut ilçe değeri */
  mevcutIlce?: string;
  /**İl değiştiğinde çağrılır — ilçe dropdown'unu temizler */
  onIlDegisti?: (il: string) => void;
  /** İlçe değiştiğinde çağrılır */
  onIlceDegisti?: (ilce: string) => void;
  kaydediliyor: boolean;
  geriAliniyor: boolean;
  hazirGorseller: HazirGorsel[];
  hazirYukleniyor: boolean;
  setGiris: (v: string) => void;
  gorselYukle: (dosya: File) => Promise<void>;
  hazirGorselleriAc: () => Promise<void>;
  hazirGorselSec: (url: string) => Promise<void>;
  gonder: () => Promise<void>;
  alanAtla: () => Promise<void>;
  canliyaDondur: () => Promise<void>;
  /** Kalite alanında "Sonra" — sırayı ilerletir, `atlanmislar`'a YAZMAZ
   * (ADR 0002: "boş geç" yalnız isteğe bağlıda). Yoksa düğme çizilmez. */
  sonrayaBirak?: () => void;
  /** GPS: adres/enlem/boylam için konum al */
  onGpsKonumAl?: () => void;
  gpsLoading?: boolean;
  onGoogleIsletmeBagla?: () => void;
  googleIsletmeLoading?: boolean;
}

export function FieldInputArea({
  compact = true,
  isPublished = true,
  kayitliDeger = "",
  onHaritaAc,
  trailing,
  seciliAlan,
  giris,
  girisRef,
  kaydediliyor,
  geriAliniyor,
  hazirGorseller,
  hazirYukleniyor,
  mevcutIl = "",
  mevcutIlce = "",
  setGiris,
  gorselYukle,
  hazirGorselleriAc,
  hazirGorselSec,
  gonder,
  alanAtla,
  canliyaDondur,
  onIlDegisti,
  onIlceDegisti,
  sonrayaBirak,
  onGpsKonumAl,
  gpsLoading = false,
  onGoogleIsletmeBagla,
  googleIsletmeLoading = false,
}: Props) {
  // "Boş geç" yalnız isteğe bağlı alanlarda çıkar — temel/kalite alanlar
  // rehberli akışta atlanamaz (ADR 0002).
  const istegeBagliMi = seciliAlan ? alanOnemi(seciliAlan) === "istege-bagli" : false;

  const kaliteMi = seciliAlan ? alanOnemi(seciliAlan) === "kalite" : false;

  const gonderVeVitriniGoster = async () => {
    await gonder();
  };

  const isGorsel = seciliAlan?.tip === "gorsel";
  const isIl = seciliAlan?.anahtar === "il";
  const isIlce = seciliAlan?.anahtar === "ilce";
  const isSecim = seciliAlan?.tip === "secim" && Boolean(seciliAlan.secenekler);
  const isUzunMetin =
    !isIl && !isIlce && !(isSecim && seciliAlan?.secenekler) && seciliAlan?.tip === "uzunMetin";
  const isGpsAlani = Boolean(
    seciliAlan && ["il", "ilce", "adres", "enlem", "boylam"].includes(seciliAlan.anahtar),
  );
  const seciliIl = giris || mevcutIl;
  const seciliIlce = giris || mevcutIlce;
  const gonderEngelli =
    kaydediliyor ||
    (isIl ? !seciliIl : isIlce ? !seciliIlce : isSecim ? !giris : false);

  return (
    <div data-vixrex-mobile-composer="true" className="flex flex-col gap-1.5">
      {compact && seciliAlan ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-[#A9BBDA]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="h-1.5 w-1.5 rounded-full bg-[#147DFF] shrink-0" />
            <span className="font-bold text-[#F7FBFF] truncate">{seciliAlan.etiket}</span>
            {kayitliDeger ? (
              <span className="text-[#A9BBDA] truncate max-w-[140px]">({kayitliDeger})</span>
            ) : null}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {seciliAlan.maxUzunluk ? (
              <span className="text-[10px] tabular-nums text-[#A9BBDA]">
                {giris.length}/{seciliAlan.maxUzunluk}
              </span>
            ) : null}
            {isPublished ? (
              <button
                type="button"
                onClick={() => void canliyaDondur()}
                disabled={kaydediliyor || geriAliniyor}
                className="whitespace-nowrap text-[10px] text-[#A9BBDA] hover:text-[#F7FBFF] underline decoration-dotted disabled:opacity-50"
              >
                {geriAliniyor ? "Döndürülüyor…" : "Canlı hâline döndür"}
              </button>
            ) : null}
            {istegeBagliMi ? (
              <button
                type="button"
                onClick={() => void alanAtla()}
                disabled={kaydediliyor}
                className="whitespace-nowrap text-[10px] text-[#A9BBDA] hover:text-[#F7FBFF] underline decoration-dotted disabled:opacity-50"
              >
                Boş geç
              </button>
            ) : null}
            {kaliteMi && sonrayaBirak ? (
              <button
                type="button"
                onClick={sonrayaBirak}
                disabled={kaydediliyor}
                className="whitespace-nowrap text-[10px] text-[#A9BBDA] hover:text-[#F7FBFF] underline decoration-dotted disabled:opacity-50"
              >
                Sonra
              </button>
            ) : null}
            {onHaritaAc ? (
              <button
                type="button"
                onClick={onHaritaAc}
                className="whitespace-nowrap text-[10px] text-[#A9BBDA] hover:text-[#F7FBFF]"
              >
                ☰ Tüm alanlar
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {isGpsAlani && (onGpsKonumAl || onGoogleIsletmeBagla) ? (
        <div className="space-y-1">
          {onGoogleIsletmeBagla ? (
            <button
              type="button"
              onClick={onGoogleIsletmeBagla}
              disabled={googleIsletmeLoading || gpsLoading || kaydediliyor}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#294D88] bg-[#112448] px-3 py-2 text-xs font-bold text-[#F7FBFF] transition hover:border-[#147DFF] disabled:opacity-50"
            >
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-white text-[#147DFF]">
                <GoogleIcon size={11} />
              </span>
              <span>
                {googleIsletmeLoading
                  ? "Google dükkân bilgisi alınıyor…"
                  : "Google ile Dükkân Konumumu Bağla"}
              </span>
            </button>
          ) : null}
          {onGpsKonumAl ? (
            <>
              <button
                type="button"
                onClick={onGpsKonumAl}
                disabled={gpsLoading || googleIsletmeLoading || kaydediliyor}
                className="w-full rounded-xl border border-[#57B7FF]/40 bg-[#147DFF] px-3 py-2 text-xs font-bold text-[#F7FBFF] shadow-[0_8px_20px_-6px_rgba(20,125,255,0.65)] transition hover:brightness-110 disabled:opacity-50"
              >
                {gpsLoading ? "Konum alınıyor…" : "📍 GPS ile konumumu al (İl · İlçe · Adres Tek Tık)"}
              </button>
              <p className="px-1 text-[10px] text-[#A9BBDA]">
                GPS kapalıysa aşağıdan elle seçebilirsin:
              </p>
            </>
          ) : null}
        </div>
      ) : null}

      {isGorsel ? (
        <div className="flex min-w-0 flex-col">
          <div className="flex min-w-0 items-center gap-2">
            <label
              className={`flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#57B7FF]/40 bg-[#147DFF] px-3 py-2.5 text-xs font-bold text-[#F7FBFF] shadow-[0_8px_20px_-6px_rgba(20,125,255,0.65)] transition hover:brightness-110 active:scale-[0.99] ${
                kaydediliyor ? "pointer-events-none opacity-50" : ""
              }`}
              title="Görsel veya Fotoğraf Yükle"
              aria-label="Görsel veya Fotoğraf Yükle"
            >
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={kaydediliyor}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void gorselYukle(f);
                }}
              />
              <span className="truncate">
                {kaydediliyor ? "Görsel yükleniyor…" : "📷 Cihazından Fotoğraf Yükle"}
              </span>
            </label>
            {trailing}
          </div>
          <ImagePickerPanel
            hazirGorseller={hazirGorseller}
            hazirYukleniyor={hazirYukleniyor}
            kaydediliyor={kaydediliyor}
            hazirGorselleriAc={hazirGorselleriAc}
            hazirGorselSec={hazirGorselSec}
          />
        </div>
      ) : (
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={`flex min-w-0 flex-1 gap-1 overflow-hidden rounded-xl border border-[#294D88] bg-[#0B1730] pl-3 pr-1 focus-within:border-[#147DFF] ${
              isUzunMetin ? "min-h-[64px] items-end py-1.5" : "h-11 items-center"
            }`}
          >
            {isIl ? (
              <select
                aria-label="İl seç"
                value={seciliIl}
                onChange={(e) => {
                  const val = e.target.value;
                  setGiris(val);
                  if (!compact) onIlDegisti?.(val);
                }}
                disabled={kaydediliyor}
                className="h-10 min-w-0 flex-1 bg-transparent text-sm text-[#F7FBFF] outline-none"
              >
                <option value="" disabled className="bg-[#0B1730] text-[#A9BBDA]">İl seç…</option>
                {turkeyProvinces.map((p) => (
                  <option key={p.code} value={p.name} className="bg-[#0B1730] text-[#F7FBFF]">{p.name}</option>
                ))}
              </select>
            ) : isIlce ? (
              <select
                aria-label="İlçe seç"
                value={seciliIlce}
                onChange={(e) => {
                  const val = e.target.value;
                  setGiris(val);
                  if (!compact) onIlceDegisti?.(val);
                }}
                disabled={kaydediliyor || !mevcutIl}
                className="h-10 min-w-0 flex-1 bg-transparent text-sm text-[#F7FBFF] outline-none disabled:opacity-50"
              >
                <option value="" disabled className="bg-[#0B1730] text-[#A9BBDA]">
                  {mevcutIl ? "İlçe seç…" : "Önce il seç"}
                </option>
                {getDistrictsForProvince(mevcutIl).map((d) => (
                  <option key={d} value={d} className="bg-[#0B1730] text-[#F7FBFF]">{d}</option>
                ))}
              </select>
            ) : isSecim && seciliAlan?.secenekler ? (
              <select
                aria-label={seciliAlan.etiket}
                value={giris}
                onChange={(e) => setGiris(e.target.value)}
                disabled={kaydediliyor}
                className="h-10 min-w-0 flex-1 bg-transparent text-sm text-[#F7FBFF] outline-none"
              >
                <option value="" disabled className="bg-[#0B1730] text-[#A9BBDA]">Kategori seç…</option>
                {seciliAlan.secenekler.map((secenek) => (
                  <option key={secenek} value={secenek} className="bg-[#0B1730] text-[#F7FBFF]">
                    {secenek}
                  </option>
                ))}
              </select>
            ) : (
              <textarea
                ref={girisRef}
                value={giris}
                onChange={(e) => setGiris(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (!kaydediliyor) void gonderVeVitriniGoster();
                  }
                }}
                rows={isUzunMetin ? 2 : 1}
                disabled={kaydediliyor}
                aria-label="Vixrex Asistan'a yaz"
                placeholder="Mesajını yaz…"
                className={
                  isUzunMetin
                    ? "min-h-[48px] min-w-0 flex-1 resize-none bg-transparent py-1.5 text-sm text-[#F7FBFF] outline-none placeholder:text-[#A9BBDA]/60"
                    : "h-10 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-sm text-[#F7FBFF] outline-none placeholder:text-[#A9BBDA]/60"
                }
              />
            )}
            <button
              type="button"
              aria-label="Gönder"
              onClick={() => void gonderVeVitriniGoster()}
              disabled={gonderEngelli}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-[#57B7FF]/30 bg-[#147DFF] text-[#F7FBFF] shadow-[0_6px_14px_rgba(20,125,255,0.28)] transition hover:brightness-110 disabled:opacity-50"
            >
              {kaydediliyor ? (
                <span className="text-[11px] font-bold">…</span>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  className="h-[15px] w-[15px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 12h13" />
                  <path d="M12 6l6 6-6 6" />
                </svg>
              )}
            </button>
          </div>
          {trailing}
        </div>
      )}
    </div>
  );
}

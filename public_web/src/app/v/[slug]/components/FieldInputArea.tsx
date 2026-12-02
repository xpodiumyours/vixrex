import type { ReactNode } from "react";
import type { VitrinField } from "@/lib/vitrinFieldSchema";
import { alanOnemi } from "@/lib/vitrinReadiness";
import { ImagePickerPanel } from "./ImagePickerPanel";
import { turkeyProvinces, getDistrictsForProvince } from "@/lib/turkeyCities";
import type { HazirGorsel } from "../hooks/useOwnerActions";

// TEK giriş bileşeni — metin/uzunMetin/görsel/seçim/il/ilçe/GPS hepsi
// burada, `seciliAlan.tip`e göre dallanır. 2026-09-03'ten (Çalışma masası
// / Yön C, Faz 3) beri panelin ALT ŞERİDİNDE render edilir — sayfada
// dolaşan balonun (SpotlightGuide) içinde DEĞİL; balon yeniden konumlanınca
// yazma yeri artık sıçramıyor, sabit kalıyor. `seciliAlan` boşken de
// (özgür yazım, NLU motoru cümleden alanı kendi bulur) aynı kutu çalışır.

interface Props {
  compact?: boolean;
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
}

export function FieldInputArea({
  compact = false,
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
}: Props) {
  // "Boş geç" yalnız isteğe bağlı alanlarda çıkar — temel/kalite alanlar
  // rehberli akışta atlanamaz (ADR 0002).
  const istegeBagliMi = seciliAlan ? alanOnemi(seciliAlan) === "istege-bagli" : false;

  const kaliteMi = seciliAlan ? alanOnemi(seciliAlan) === "kalite" : false;

  const onem = seciliAlan ? alanOnemi(seciliAlan) : null;
  const onemEtiket =
    onem === "temel" ? "Zorunlu" : onem === "kalite" ? "Kalite" : "İsteğe bağlı";
  const onemSinif =
    onem === "temel"
      ? "border-red-400/30 bg-red-500/15 text-red-300"
      : onem === "kalite"
        ? "border-sky-400/30 bg-sky-500/15 text-sky-300"
        : "border-white/15 bg-white/10 text-slate-400";

  // Normal detay görünümünde eski mobil davranış korunur. Compact mobil
  // composer ise kapanmaz: mesaj kutusu sürekli görünür, kayıt sürerken küçük
  // gönder düğmesi kendi loading durumunu gösterir. Masaüstü etkilenmez.
  const gonderVeVitriniGoster = async () => {
    const mobil =
      !compact &&
      typeof window !== "undefined" &&
      !window.matchMedia("(min-width: 640px)").matches;

    if (!giris.trim() && seciliAlan?.tip !== "acikKapali") {
      await gonder();
      return;
    }

    if (mobil) {
      document.body.classList.add("vixrex-asistan-isliyor");
      document
        .querySelector<HTMLButtonElement>(
          'button[aria-label="Vixrex Asistan"][aria-expanded="true"]'
        )
        ?.click();
    }

    try {
      await gonder();
    } finally {
      if (mobil) {
        document.body.classList.remove("vixrex-asistan-isliyor");
      }
    }
  };

  if (compact) {
    const isGorsel = seciliAlan?.tip === "gorsel";
    const isIl = seciliAlan?.anahtar === "il";
    const isIlce = seciliAlan?.anahtar === "ilce";
    const isSecim = seciliAlan?.tip === "secim" && Boolean(seciliAlan.secenekler);
    const isGpsAlani = Boolean(
      seciliAlan && ["il", "ilce", "adres", "enlem", "boylam"].includes(seciliAlan.anahtar),
    );
    const seciliIl = giris || mevcutIl;
    const seciliIlce = giris || mevcutIlce;
    const aktifDeger = isIl ? seciliIl : isIlce ? seciliIlce : giris.trim();
    const gonderEngelli =
      kaydediliyor ||
      (isIl ? !seciliIl : isIlce ? !seciliIlce : isSecim ? !giris : false);
    return (
      <div data-vixrex-mobile-composer="true" className="flex flex-col gap-1.5">
        {seciliAlan ? (
          <div className="flex items-center justify-between text-[10px] px-1 text-slate-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400 shrink-0" />
              <span className="font-bold text-white truncate">{seciliAlan.etiket}</span>
              {kayitliDeger ? (
                <span className="text-slate-500 truncate max-w-[140px]">({kayitliDeger})</span>
              ) : null}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void canliyaDondur()}
                disabled={geriAliniyor}
                className="text-[10px] text-slate-400 hover:text-slate-200 underline decoration-dotted disabled:opacity-50"
              >
                {geriAliniyor ? "Döndürülüyor…" : "Canlı hâline döndür"}
              </button>
              <button
                type="button"
                onClick={() => setGiris("")}
                disabled={kaydediliyor || !giris}
                className="text-[10px] text-slate-500 hover:text-slate-300 disabled:opacity-40"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => void gonder()}
                disabled={kaydediliyor || !aktifDeger}
                className="rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-blue-500 disabled:opacity-40"
              >
                {kaydediliyor ? "…" : "Kaydet ✓"}
              </button>
              {onHaritaAc ? (
                <button
                  type="button"
                  onClick={onHaritaAc}
                  className="text-[10px] text-slate-400 hover:text-white"
                >
                  ☰ Tüm alanlar
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {isGorsel ? (
          <div className="px-1">
            <ImagePickerPanel
              hazirGorseller={hazirGorseller}
              hazirYukleniyor={hazirYukleniyor}
              kaydediliyor={kaydediliyor}
              hazirGorselleriAc={hazirGorselleriAc}
              hazirGorselSec={hazirGorselSec}
            />
          </div>
        ) : null}

        {isGpsAlani && onGpsKonumAl ? (
          <button
            type="button"
            onClick={onGpsKonumAl}
            disabled={gpsLoading || kaydediliyor}
            className="w-full rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-[11px] font-bold text-blue-300 transition hover:bg-blue-500/20 disabled:opacity-50"
          >
            {gpsLoading ? "Konum alınıyor…" : "📍 GPS ile konumumu al"}
          </button>
        ) : null}

        <div className="flex min-w-0 items-center gap-2">
        {isGorsel ? (
          <label
            className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-sky-400/30 bg-sky-500/15 text-sky-300 shadow-[0_4px_12px_rgba(56,189,248,0.15)] transition hover:bg-sky-500/25 active:scale-95"
            title="Görsel veya Fotoğraf Yükle"
            aria-label="Görsel veya Fotoğraf Yükle"
          >
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={kaydediliyor}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void gorselYukle(f);
              }}
            />
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
          </label>
        ) : null}
        <div className="flex h-11 min-w-0 flex-1 items-center gap-1 overflow-hidden rounded-xl border border-sky-200/20 bg-slate-900/70 pl-3 pr-1 focus-within:border-blue-500/60">
          {isIl ? (
            <select
              aria-label="İl seç"
              value={seciliIl}
              onChange={(e) => setGiris(e.target.value)}
              disabled={kaydediliyor}
              className="h-10 min-w-0 flex-1 bg-transparent text-sm text-white outline-none"
            >
              <option value="" disabled className="bg-slate-900 text-slate-400">İl seç…</option>
              {turkeyProvinces.map((p) => (
                <option key={p.code} value={p.name} className="bg-slate-900 text-white">{p.name}</option>
              ))}
            </select>
          ) : isIlce ? (
            <select
              aria-label="İlçe seç"
              value={seciliIlce}
              onChange={(e) => setGiris(e.target.value)}
              disabled={kaydediliyor || !mevcutIl}
              className="h-10 min-w-0 flex-1 bg-transparent text-sm text-white outline-none disabled:opacity-50"
            >
              <option value="" disabled className="bg-slate-900 text-slate-400">
                {mevcutIl ? "İlçe seç…" : "Önce il seç"}
              </option>
              {getDistrictsForProvince(mevcutIl).map((d) => (
                <option key={d} value={d} className="bg-slate-900 text-white">{d}</option>
              ))}
            </select>
          ) : isSecim && seciliAlan?.secenekler ? (
            <select
              aria-label={seciliAlan.etiket}
              value={giris}
              onChange={(e) => setGiris(e.target.value)}
              disabled={kaydediliyor}
              className="h-10 min-w-0 flex-1 bg-transparent text-sm text-white outline-none"
            >
              <option value="" disabled className="bg-slate-900 text-slate-400">Kategori seç…</option>
              {seciliAlan.secenekler.map((secenek) => (
                <option key={secenek} value={secenek} className="bg-slate-900 text-white">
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
              rows={1}
              disabled={kaydediliyor}
              aria-label="Vixrex Asistan'a yaz"
              placeholder="Mesajını yaz…"
              className="h-10 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-slate-500"
            />
          )}
          <button
            type="button"
            aria-label="Gönder"
            onClick={() => void gonderVeVitriniGoster()}
            disabled={gonderEngelli}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-blue-400/30 bg-blue-600 text-white shadow-[0_6px_14px_rgba(37,99,235,0.22)] transition hover:bg-blue-500 disabled:opacity-50"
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
      </div>
    );
  }

  return (
    <div>
      {seciliAlan && (
        <div className="mb-2 rounded-xl border border-sky-400/20 bg-sky-500/[0.07] px-3 py-2">
          <div className="flex items-center gap-2">
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${onemSinif}`}
            >
              {onemEtiket}
            </span>
            <span className="truncate text-[13px] font-extrabold text-white">
              {seciliAlan.etiket}
            </span>
          </div>
          {seciliAlan.neden ? (
            <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
              {seciliAlan.neden}
            </p>
          ) : null}
        </div>
      )}
      {seciliAlan && (
        <p className="mb-2 flex items-center justify-end gap-2 text-[11px] text-slate-400">
          <button
            type="button"
            onClick={() => void canliyaDondur()}
            disabled={kaydediliyor || geriAliniyor}
            className="mr-auto shrink-0 text-blue-300 underline decoration-dotted hover:text-blue-200 disabled:opacity-50"
          >
            {geriAliniyor ? "Döndürülüyor…" : "Canlı hâline döndür"}
          </button>
          {seciliAlan.maxUzunluk && (
            <span>
              {giris.length}/{seciliAlan.maxUzunluk}
            </span>
          )}
          {istegeBagliMi && (
            <button
              type="button"
              onClick={() => void alanAtla()}
              disabled={kaydediliyor}
              className="shrink-0 text-slate-400 underline decoration-dotted hover:text-slate-200 disabled:opacity-50"
            >
              Boş geç
            </button>
          )}
          {/* Kalite alanında "boş geç" YOK (ADR 0002) — "Sonra" sırayı
           * ilerletir ama atlanmislar'a YAZMAZ, bir sonraki turda yine
           * önerilir. */}
          {kaliteMi && sonrayaBirak && (
            <button
              type="button"
              onClick={sonrayaBirak}
              disabled={kaydediliyor}
              className="shrink-0 text-slate-400 underline decoration-dotted hover:text-slate-200 disabled:opacity-50"
            >
              Sonra
            </button>
          )}
        </p>
      )}
      {seciliAlan?.tip === "gorsel" ? (
        <div>
          <label
            className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-blue-500/40 bg-blue-500/[0.06] px-4 py-4 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/10 ${
              kaydediliyor ? "pointer-events-none opacity-50" : ""
            }`}
          >
            <span className="text-base">📷</span>
            {kaydediliyor ? "Yükleniyor…" : "Fotoğraf Seç"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={kaydediliyor}
              className="hidden"
              onChange={(e) => {
                const dosya = e.target.files?.[0];
                e.target.value = ""; // aynı dosya tekrar seçilebilsin
                if (dosya) void gorselYukle(dosya);
              }}
            />
          </label>
          <ImagePickerPanel
            hazirGorseller={hazirGorseller}
            hazirYukleniyor={hazirYukleniyor}
            kaydediliyor={kaydediliyor}
            hazirGorselleriAc={hazirGorselleriAc}
            hazirGorselSec={hazirGorselSec}
          />
          <p className="mt-2 text-center text-[11px] text-slate-500">
            JPG, PNG veya WebP · en fazla 5 MB
          </p>
        </div>
      ) : seciliAlan?.anahtar === "il" ? (
        /* İl dropdown — Flutter Web FormLocationInfo karşılığı */
        <div className="space-y-2">
          {onGpsKonumAl && (
            <button
              type="button"
              onClick={onGpsKonumAl}
              disabled={gpsLoading || kaydediliyor}
              className="w-full rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-[11px] font-bold text-blue-300 hover:bg-blue-500/20 disabled:opacity-50"
            >
              {gpsLoading ? "Konum alınıyor…" : "📍 GPS ile konumumu al"}
            </button>
          )}
          <div className="flex items-end gap-2">
            <select
              value={mevcutIl}
              onChange={(e) => {
                const secilen = e.target.value;
                setGiris(secilen);
                onIlDegisti?.(secilen);
              }}
              disabled={kaydediliyor}
              className="h-12 flex-1 rounded-lg border border-white/10 bg-slate-900/70 px-3.5 text-sm text-white outline-none focus:border-blue-500/60"
            >
              <option value="" disabled>İl seçin…</option>
              {turkeyProvinces.map((p) => (
                <option key={p.code} value={p.name}>{p.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void gonderVeVitriniGoster()}
              disabled={kaydediliyor || !mevcutIl}
              className="h-12 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {kaydediliyor ? "…" : "Gönder"}
            </button>
          </div>
        </div>
      ) : seciliAlan?.anahtar === "ilce" ? (
        /* İlçe dropdown — seçili ile göre filtrelenmiş */
        <div className="space-y-2">
          {onGpsKonumAl && (
            <button
              type="button"
              onClick={onGpsKonumAl}
              disabled={gpsLoading || kaydediliyor}
              className="w-full rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-[11px] font-bold text-blue-300 hover:bg-blue-500/20 disabled:opacity-50"
            >
              {gpsLoading ? "Konum alınıyor…" : "📍 GPS ile konumumu al"}
            </button>
          )}
          <div className="flex items-end gap-2">
            <select
              value={mevcutIlce}
              onChange={(e) => {
                const secilen = e.target.value;
                setGiris(secilen);
                onIlceDegisti?.(secilen);
              }}
              disabled={kaydediliyor || !mevcutIl}
              className="h-12 flex-1 rounded-lg border border-white/10 bg-slate-900/70 px-3.5 text-sm text-white outline-none focus:border-blue-500/60 disabled:opacity-50"
            >
              <option value="" disabled>{mevcutIl ? "İlçe seçin…" : "Önce il seçin"}</option>
              {getDistrictsForProvince(mevcutIl).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void gonderVeVitriniGoster()}
              disabled={kaydediliyor || !mevcutIlce}
              className="h-12 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {kaydediliyor ? "…" : "Gönder"}
            </button>
          </div>
        </div>
      ) : seciliAlan?.tip === "secim" && seciliAlan.secenekler ? (
        <div className="flex items-end gap-2">
          <select
            value={giris}
            onChange={(e) => setGiris(e.target.value)}
            disabled={kaydediliyor}
            className="h-12 flex-1 rounded-lg border border-white/10 bg-slate-900/70 px-3.5 text-sm text-white outline-none focus:border-blue-500/60"
          >
            <option value="" disabled>Kategori seçin…</option>
            {seciliAlan.secenekler.map((secenek) => (
              <option key={secenek} value={secenek}>
                {secenek}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void gonderVeVitriniGoster()}
            disabled={kaydediliyor || !giris}
            className="h-12 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {kaydediliyor ? "…" : "Gönder"}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {seciliAlan && ["adres", "enlem", "boylam"].includes(seciliAlan.anahtar) && onGpsKonumAl && (
            <button
              type="button"
              onClick={onGpsKonumAl}
              disabled={gpsLoading || kaydediliyor}
              className="w-full rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-[11px] font-bold text-blue-300 hover:bg-blue-500/20 disabled:opacity-50"
            >
              {gpsLoading ? "Konum alınıyor…" : "📍 GPS ile konumumu al"}
            </button>
          )}
          <div className="flex items-end gap-2">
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
              rows={seciliAlan?.tip === "uzunMetin" ? 3 : 1}
              /* Kutuya alan sınırı UYGULANMAZ: seçili alan varken bile
               * esnaf zengin/uzun bir cümle yazabilmeli — gonder() zaten
               * bu cümleden seçili alanın kendi değerini ayıklıyor
               * (temizlenmisSeciliDeger) ve kalanı bonusAlanlariCikarVeKaydet
               * ile diğer alanlara dağıtıyor (useOwnerActions.ts). Alanın
               * kendi maxUzunluk'u, ayıklanan DEĞERE sunucuda validateField
               * ile uygulanıyor — ham mesaja değil. */
              disabled={kaydediliyor}
              aria-label="Vixrex Asistan'a yaz"
              placeholder={
                seciliAlan
                  ? `${seciliAlan.etiket} için yaz…`
                  : "Yaz, ben hallederim. Örn: işletme adım Öz Kardeşler"
              }
              className={`flex-1 resize-none rounded-lg border border-white/10 bg-slate-900/70 px-3.5 text-sm text-white outline-none focus:border-blue-500/60 ${
                seciliAlan?.tip === "uzunMetin" ? "py-3" : "h-12 py-3"
              }`}
            />
            <button
              type="button"
              onClick={() => void gonderVeVitriniGoster()}
              disabled={kaydediliyor}
              className="h-12 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {kaydediliyor ? "…" : "Gönder"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

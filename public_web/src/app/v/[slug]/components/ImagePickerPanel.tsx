import type { HazirGorsel } from "../hooks/useOwnerActions";

interface Props {
  hazirGorseller: HazirGorsel[];
  hazirYukleniyor: boolean;
  kaydediliyor: boolean;
  hazirGorselleriAc: () => Promise<void>;
  tumSektorKapaklariniAc?: () => Promise<void>;
  hazirGorselSec: (url: string) => Promise<void>;
  alanAnahtari?: string;
  hazirGorselleriKapat?: () => void;
}

export function ImagePickerPanel({
  hazirGorseller,
  hazirYukleniyor,
  kaydediliyor,
  hazirGorselleriAc,
  tumSektorKapaklariniAc,
  hazirGorselSec,
  alanAnahtari,
  hazirGorselleriKapat,
}: Props) {
  const yatayKartMi = alanAnahtari !== "logo";
  return (
    <>
      {/* HAZIR GÖRSELLER — kütüphane BURADA açılır.
          Eskiden "hazır şablon seç" denince kütüphane Flutter
          manuel panelinde açılıyordu; esnaf o sırada yayındaki
          vitrinini düzenliyordu, yani yanlış taraftaydı. */}
      {hazirGorseller.length === 0 ? (
        <button
          type="button"
          onClick={() => void hazirGorselleriAc()}
          disabled={kaydediliyor}
          className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08] disabled:opacity-50"
        >
          🖼️ {hazirYukleniyor ? "Getiriliyor…" : "Hazır görsellerden seç"}
        </button>
      ) : (
        <div data-vixrex-image-picker-card="true" className="mt-2 rounded-xl border border-[#294D88]/60 bg-[#08132D]/95 p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#D9E7FF]">
              🖼️ Hazır görsellerden seç ({hazirGorseller.length})
            </span>
            {tumSektorKapaklariniAc ? (
              <button
                type="button"
                onClick={() => void tumSektorKapaklariniAc()}
                disabled={kaydediliyor || hazirYukleniyor}
                className="rounded-md border border-[#294D88]/60 bg-[#0B1730] px-2 py-0.5 text-[11px] font-semibold text-[#A9BBDA] transition hover:border-[#147DFF] hover:text-[#F7FBFF] disabled:opacity-50"
              >
                Tüm sektör kapakları
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Hazır görselleri kapat"
              onClick={() => (hazirGorselleriKapat ? hazirGorselleriKapat() : void hazirGorselleriAc())}
              disabled={kaydediliyor}
              className="rounded-md border border-[#294D88]/60 bg-[#0B1730] px-2 py-0.5 text-[11px] font-semibold text-[#A9BBDA] transition hover:border-[#147DFF] hover:text-[#F7FBFF] disabled:opacity-50"
            >
              Kapat ✕
            </button>
          </div>
          <div data-vixrex-gallery-scroll="true" className="vixrex-panel-kaydirici max-h-44 overflow-y-auto overscroll-contain pr-1">
            <div
              data-vixrex-gallery-grid={yatayKartMi ? "2-col" : "3-col"}
              className={yatayKartMi ? "grid grid-cols-2 gap-2" : "grid grid-cols-3 gap-2"}
            >
              {hazirGorseller.map((g) => (
                <button
                  key={g.image_url}
                  type="button"
                  disabled={kaydediliyor}
                  onClick={() => void hazirGorselSec(g.image_url)}
                  title={g.title ?? ""}
                  className={`group relative overflow-hidden ${yatayKartMi ? "aspect-[16/10]" : "aspect-square"} rounded-lg border border-[#294D88]/60 bg-[#050B1A] transition hover:border-[#147DFF] disabled:opacity-50`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={g.image_url}
                    alt={g.title ?? "Hazır görsel"}
                    className="h-full w-full object-cover transition group-hover:scale-105"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

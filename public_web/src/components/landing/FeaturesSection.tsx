import type { JSX } from "react";
import {
  DuzenleIkonu,
  IletisimIkonu,
  PaylasIkonu,
  SimsekIkonu,
} from "@/components/site/icons";
import { TiltCard } from "./TiltCard";

/** Özellik kartları — envanter §2.5. */
type Kart = {
  ikon: JSX.Element;
  renk: string;
  baslik: string;
  aciklama: string;
};

const KARTLAR: Kart[] = [
  {
    ikon: <SimsekIkonu />,
    renk: "text-lp-primary",
    baslik: "Fiş ve faturadan hazır ürün kartı",
    aciklama:
      "Toptancı faturanı yükle; 1–3 orijinal üretici fotoğrafıyla hazır ürünler üstte, fotoğraf bekleyen taslaklar altta ayrı bölümde kurulsun. Dilersen telefonundan fotoğraf çekip yayına al.",
  },
  {
    ikon: <DuzenleIkonu />,
    renk: "text-lp-mint",
    baslik: "Vitrinin üstünde dokunarak yönet",
    aciklama:
      "Vixrex Asistan ile 21 mağaza alanını, kapağını, çalışma saatini ve tek tık açık adresini bölünmüş ekranda anında görerek güncelle.",
  },
  {
    ikon: <IletisimIkonu />,
    renk: "text-lp-secondary",
    baslik: "Google ürün rafı ve yerel rehber",
    aciklama:
      "Yayınladığın anda Hakkımızda yazın, 4 yerel SSS yanıtın, mağaza rehberin ve ilçe-marka satış noktası görünürlüğün tek satır yazmadan yerleşsin.",
  },
  {
    ikon: <PaylasIkonu />,
    renk: "text-lp-primary",
    baslik: "2 Saat Rafta Ayırt ile dükkâna müşteri",
    aciklama:
      "%0 satış komisyonu, kargo ve iade yükü yok. Müşteri stoktaki bedeni seçip 2 saatliğine adına ayırtsın veya WhatsApp'tan sorup doğrudan mağazana gelsin.",
  },
];

export function FeaturesSection() {
  return (
    <section className="border-t border-white/5 lp-yan-bosluk py-lp-section">
      <div className="mx-auto w-full max-w-lp">
        <h2 className="text-center text-[38px] font-black leading-[1.1] text-lp-text">
          Dijital vitrinini kolayca hazırla
        </h2>
        <p className="mx-auto mt-5 max-w-lp-dar text-center text-[18px] leading-[1.5] text-lp-text-alt">
          Faturadan ürün kartına, yerel rehberden raf ayırtmaya kadar mağazanın
          tüm akışı tek vitrinde toplansın.
        </p>

        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {KARTLAR.map((kart) => (
            <TiltCard
              key={kart.baslik}
              className="lp-glass-panel h-full rounded-[28px] p-6"
            >
              <article className="h-full">
                <span
                  className={`flex h-[54px] w-[54px] items-center justify-center rounded-[18px] bg-current/15 ${kart.renk}`}
                >
                  {kart.ikon}
                </span>
                <h3 className="mt-[18px] text-[22px] font-black leading-[1.15] tracking-[-0.6px] text-lp-text">
                  {kart.baslik}
                </h3>
                <p className="mt-2.5 text-[16px] font-semibold leading-[1.6] text-lp-text-alt">
                  {kart.aciklama}
                </p>
              </article>
            </TiltCard>
          ))}
        </div>
      </div>
    </section>
  );
}

import Link from "next/link";
import { OnayIkonu } from "@/components/site/icons";

/** Üç adım — envanter §2.8. */
const ADIMLAR = [
  {
    hap: "Alış Fiyatın Gizli Kalır",
    baslik: "Fişini yükle, ürün kartların hazırlansın",
    aciklama:
      "Toptancı fişini veya faturanı yükle. Fişte marka yazmasa bile ürün kodlarından üreticisi çözülür, resmî ürün fotoğrafları ve tam Türkçe ürün adları çekilir.",
    maddeler: [
      "Markasız fiş kodundan üretici çözümü",
      "1–3 orijinal resmî üretici fotoğrafı",
      "Alış fiyatı, VKN ve iskonto vitrine yansımaz",
    ],
  },
  {
    hap: "Tek Satır Yazı Yazmadan",
    baslik: "6 temel bilgiyi gir, tüm vitrinin kurulsun",
    aciklama:
      "İşletme adı, kapak, WhatsApp ve açık adresini tamamlayıp Yayınla'ya bas. Kalıcı mağaza adresin açılır; tanıtım yazın, ürün rehberin ve Google ürün rafın arka planda yerleşir.",
    maddeler: [
      "Kalıcı mağaza linki ve paylaşılabilir QR kod",
      "Hakkımızda, sık sorulan sorular ve uzman rehber yazısı",
      "Google ürün rafı ve ilçe-marka satış noktası sayfası",
    ],
  },
  {
    hap: "%0 Komisyon · Yerinde Teslim",
    baslik: "Mahalle müşterin rafta ayırtsın, dükkâna gelsin",
    aciklama:
      "Mahallendeki müşteri arama sonuçlarında, ürün rehberinde ve ilçe-marka sayfasında ürününü gerçek mağaza stoğunla görür; doğrudan fiziksel dükkânına ulaşır.",
    maddeler: [
      "2 Saat Rafta Ayırt ile hazır mağaza müşterisi",
      "WhatsApp tek tık beden ve stok teyidi",
      "Açık sokak adresi ve yol tarifi (%0 komisyon)",
    ],
  },
] as const;

export function StepsSection() {
  return (
    <section
      id="nasil-calisir"
      className="scroll-mt-20 border-t border-white/5 lp-yan-bosluk py-lp-section"
    >
      <div className="mx-auto w-full max-w-lp">
        <div className="text-center">
          <p className="inline-block rounded-full border border-sky-400/30 bg-[#147DFF]/15 px-3.5 py-1.5 text-[11px] font-black tracking-[1.2px] text-sky-300">
            VİXREX NASIL ÇALIŞIR?
          </p>
        </div>
        <h2 className="mt-4 text-center text-[32px] font-black leading-[1.15] text-lp-text sm:text-[36px]">
          Üç adımda dijital vitrinin hazır
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-[15px] font-medium leading-[1.6] text-white/70">
          Tek tek ürün fotoğrafı çekmeden, tek satır tanıtım yazısı yazmadan
          toptancı fişinden mahalle müşterisine uzanan gerçek mağaza akışı.
        </p>
        <ol className="mt-12 grid gap-6 lg:grid-cols-3">
          {ADIMLAR.map((adim, sira) => (
            <li
              key={adim.baslik}
              className="lp-glass-panel flex flex-col rounded-[28px] border border-white/10 bg-[#050B1A]/80 p-7 text-left"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border-2 border-[#147DFF]/45 bg-[#147DFF]/15 text-[22px] font-black text-sky-300 shadow-lg shadow-[#147DFF]/25"
                >
                  {sira + 1}
                </span>
                <span className="whitespace-nowrap rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-[11px] font-extrabold text-sky-200">
                  {adim.hap}
                </span>
              </div>
              <h3 className="mt-5 text-[18px] font-bold leading-[1.35] text-lp-text">
                {adim.baslik}
              </h3>
              <p className="mt-2.5 text-[14px] font-medium leading-[1.55] text-lp-muted">
                {adim.aciklama}
              </p>
              <ul className="mt-5 space-y-2 border-t border-white/10 pt-4">
                {adim.maddeler.map((madde) => (
                  <li
                    key={madde}
                    className="flex items-start gap-2 text-[13px] font-semibold text-white/80"
                  >
                    <span className="mt-0.5 shrink-0 text-lp-mint">
                      <OnayIkonu boyut={15} />
                    </span>
                    <span>{madde}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <div className="mx-auto mt-8 flex max-w-3xl flex-col items-center justify-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-5 text-center backdrop-blur-md">
          <p className="text-[13px] font-semibold text-white/85">
            Üretici veya marka sahibi misiniz? Bayi ağınıza müdahale etmeyen 90
            günlük bedelsiz gözlem programını inceleyin
          </p>
          <Link
            href="/uretici-pilot"
            className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-sky-400/50 bg-[#147DFF]/25 px-5 py-2.5 text-[13px] font-black text-sky-100 shadow-md shadow-[#147DFF]/20 transition-colors hover:border-sky-300 hover:bg-[#147DFF]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            Üretici Pilot Programı →
          </Link>
        </div>
      </div>
    </section>
  );
}

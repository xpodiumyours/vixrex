import Link from "next/link";
import { OnayIkonu } from "@/components/site/icons";
import { KATMAN_SOZLESMELERI, kurusTLMetni } from "@/lib/fiyatlandirma";

/** Güven bandı — envanter §2.7. */
const TANISMA_GUN = KATMAN_SOZLESMELERI.tanisma.denemeGun ?? 0;
const TANISMA_UCRETI = kurusTLMetni(KATMAN_SOZLESMELERI.tanisma.lansmanAylikKurus);

const ROZETLER = [
  `${TANISMA_GUN} gün kartsız tanışma (${TANISMA_UCRETI})`,
  `Süre sonunda kapanmayan ${KATMAN_SOZLESMELERI.pasif_kartvizit.kotalar.aktifUrun} ürünlük kartvizit`,
  "%0 perakende satış komisyonu",
  "Alış fiyatın yalnız senin ekranında (kâr hesabı)",
  "Sistem hatasında otomatik fatura hakkı iadesi",
] as const;

const DENEME_SOZLESMESI = `${TANISMA_GUN} günlük tanışma sonunda paket seçmezsen vitrinin silinmez; ${KATMAN_SOZLESMELERI.pasif_kartvizit.kotalar.aktifUrun} ürünlük Temel Dijital Kartvizit olarak açık kalır. Aktif fatura okuma ve büyüme paketleri aylık ${kurusTLMetni(KATMAN_SOZLESMELERI.esnaf_vitrin.lansmanAylikKurus)}'den başlar.`;

export function TrustBand() {
  return (
    <section className="border-t border-white/5 lp-yan-bosluk py-lp-section">
      <div className="mx-auto w-full max-w-lp text-center">
        <h2 className="mx-auto max-w-[820px] text-[26px] font-black leading-[1.2] text-lp-text sm:text-[30px]">
          {TANISMA_GUN} gün kartsız dene — süre bitse de dijital tabelan kapanmaz
        </h2>
        <p className="mx-auto mt-4 max-w-lp-dar text-[16px] leading-[1.5] text-lp-text-alt">
          {DENEME_SOZLESMESI}
        </p>
        <Link
          href="/fiyatlandirma"
          className="mt-5 inline-flex items-center justify-center rounded-2xl border border-sky-400/30 bg-[#147DFF]/10 px-5 py-3 text-[14px] font-extrabold text-sky-300 transition-colors hover:border-sky-400/60 hover:text-white"
        >
          Kurucu Esnaf Tarifesini İncele →
        </Link>
        <ul className="mt-7 flex flex-wrap justify-center gap-3">
          {ROZETLER.map((rozet) => (
            <li
              key={rozet}
              className="lp-glass-panel flex items-center gap-2 rounded-full px-4 py-3 text-[13px] font-extrabold text-lp-text"
            >
              <span className="text-lp-primary">
                <OnayIkonu boyut={18} />
              </span>
              {rozet}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

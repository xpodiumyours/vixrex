import Link from "next/link";
import { OnayIkonu, TikIkonu } from "@/components/site/icons";

const KATALOG_MADDELERI = [
  "Renk ve beden satırları tek ürün kartında birleşir; bozuk veya uydurma görsel basılmaz.",
  "Açık katalogda fotoğrafı bulunmayan satırlar yayına çıkmaz; ayrı taslak bölümünde korunur.",
  "Vitrinin üstünde markanıza özel Resmî Marka Rafı ve İlçe × Marka yerel satış noktası sayfası (/kesfet/yerel) oluşur.",
] as const;

export function ManufacturerSection() {
  return (
    <section
      id="uretici-markalar"
      className="scroll-mt-20 border-t border-white/5 lp-yan-bosluk py-lp-section"
    >
      <div className="mx-auto w-full max-w-lp">
        <p className="mx-auto max-w-full rounded-full border border-sky-400/30 bg-[#147DFF]/10 px-3 py-2 text-center text-[10px] font-black tracking-[0.08em] text-sky-300 sm:w-fit sm:px-4 sm:text-[12px] sm:tracking-[0.18em]">
          ÜRETİCİ VE TOPTANCI MARKALAR İÇİN
        </p>
        <h2 className="mx-auto mt-5 max-w-[900px] text-center text-[28px] font-black leading-[1.15] tracking-[-0.5px] text-lp-text sm:text-[38px]">
          Kestiğiniz her fatura, bayinizin hazır dijital mağazasıdır
        </h2>
        <p className="mx-auto mt-5 max-w-lp-dar text-center text-[16px] leading-[1.5] text-lp-text-alt">
          Bayi listesi paylaşmadan ve ek yazılım entegrasyonu kurmadan; açık
          web sitenizdeki orijinal ürün fotoğraflarınız, ürünlerinizi satan
          fiziksel esnafın dijital vitrininde ve ilçe satış noktası aramalarında
          doğru kimlikle yer alır.
        </p>

        <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <article className="lp-glass-panel-primary min-w-0 rounded-[28px] p-6 sm:p-8">
            <h3 className="text-[20px] font-black leading-[1.2] tracking-[-0.3px] text-lp-text sm:text-[22px]">
              Faturadan Resmî Katalog Fotoğraflı Reyon
            </h3>
            <p className="mt-3 text-[15px] font-semibold leading-[1.6] text-lp-text-alt">
              Bayiniz toptancı faturasını yüklediğinde ürün kodlarından markanız
              çözülür; açık web sitenizden veya ürün site haritanızdan
              (sitemap.xml) 1–3 orijinal katalog fotoğrafı piksel ve zeminine
              dokunulmadan vitrine taşınır.
            </p>
            <ul className="mt-5 space-y-3">
              {KATALOG_MADDELERI.map((madde) => (
                <li key={madde} className="flex min-w-0 gap-3">
                  <span
                    aria-hidden
                    className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#147DFF]/30 text-emerald-300"
                  >
                    <TikIkonu boyut={16} />
                  </span>
                  <span className="min-w-0 break-words text-[14px] font-semibold leading-[1.55] text-lp-text/85">
                    {madde}
                  </span>
                </li>
              ))}
            </ul>
          </article>

          <article className="lp-glass-panel min-w-0 rounded-[28px] p-6 sm:p-8">
            <h3 className="text-[20px] font-black leading-[1.2] tracking-[-0.3px] text-lp-text sm:text-[22px]">
              Toptan Fiyatınız, İskontonuz ve Marka Hakkınız Korumada
            </h3>
            <p className="mt-3 text-[15px] font-semibold leading-[1.6] text-lp-text-alt">
              Vixrex bir fiyat kırma pazaryeri değildir; satıştan komisyon almaz,
              kargo veya perakende fiyat belirlemez. Alışveriş yalnızca fiziksel
              mağazada, esnaf ile mahalle müşterisi arasında tamamlanır.
            </p>
            <ul className="mt-5 space-y-3">
              <li className="flex min-w-0 gap-3">
                <span
                  aria-hidden
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sky-300"
                >
                  <OnayIkonu boyut={16} />
                </span>
                <span className="min-w-0 break-words text-[14px] font-semibold leading-[1.55] text-lp-text/85">
                  <strong className="font-black text-lp-text">
                    4 sütunlu ticari sır kalkanı:
                  </strong>{" "}
                  Toptancı unvanı, VKN, IBAN, ETTN/fatura numarası, vade ve özel
                  bayi iskontoları vitrine ve dış ağlara çıkmaz.
                </span>
              </li>
              <li className="flex min-w-0 gap-3">
                <span
                  aria-hidden
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sky-300"
                >
                  <OnayIkonu boyut={16} />
                </span>
                <span className="min-w-0 break-words text-[14px] font-semibold leading-[1.55] text-lp-text/85">
                  <strong className="font-black text-lp-text">
                    Marka söz hakkı:
                  </strong>{" "}
                  Resmî telif bildirim kanalından (/telif-bildirimi) iletilen
                  katalog görseli talepleri en geç 48 saat içinde
                  sonuçlandırılır.
                </span>
              </li>
            </ul>
          </article>
        </div>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/iletisim"
            className="inline-flex w-full items-center justify-center rounded-2xl bg-lp-primary px-6 py-4 text-[15px] font-black text-white shadow-lp-panel transition-transform hover:-translate-y-0.5 sm:w-auto"
          >
            Bayi Ağı Kurumsal İşbirliği →
          </Link>
          <Link
            href="/kesfet/yerel"
            className="inline-flex w-full items-center justify-center rounded-2xl border border-sky-400/35 bg-lp-primary/15 px-6 py-4 text-[14px] font-extrabold text-sky-200 transition-colors hover:border-sky-400 hover:text-white sm:w-auto"
          >
            Canlı Marka ve Mağaza Ağını İncele
          </Link>
          <Link
            href="/telif-bildirimi"
            className="inline-flex w-full items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] px-6 py-4 text-[14px] font-extrabold text-lp-text-alt transition-colors hover:border-sky-400/40 hover:text-white sm:w-auto"
          >
            Telif ve Marka Koruma Kalkanı
          </Link>
        </div>
      </div>
    </section>
  );
}

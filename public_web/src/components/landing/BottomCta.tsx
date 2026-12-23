import Link from "next/link";

/**
 * Alt çağrı — envanter §2.10.
 *
 * İKİ BİLİNÇLİ SAPMA (2026-08-26, tarayıcıda ölçülerek bulundu):
 *
 * 1. Gradient'e ara durak eklendi. Envanterdeki iki duraklı gradient
 *    (bgEditor → primary) Flutter'ın uzun, dar bölümünde metni karanlık
 *    tarafta bırakıyor; webin geniş ve kısa bölümünde ise metin doğrudan
 *    parlak mavinin üstüne düşüyordu.
 *
 * 2. Alt metin `border` (#294D88) yerine `darkTextAlt` (#D9E7FF).
 *    Ölçüldü: #294D88 bu zeminde okunmuyordu. İkisi de envanterdeki
 *    palet renkleri; okunabilirlik tercih edildi.
 *
 * BAŞLIK RENGİ NEDEN SINIFLA VERİLMİYOR: `globals.css:100`'deki
 * `h1,h2,...{color:var(--text-dark)}` kuralı bir Tailwind KATMANINDA
 * değil, bu yüzden başlıklara verilen `text-*` yardımcı sınıflarını
 * eziyor. Sınıf yazmak yanıltıcı olurdu — başlık her hâlükârda
 * `--text-dark` (#F8FAFC) çiziliyor ve bu zeminde doğru olan da o.
 */

export function BottomCta({
  onStartAssistant,
}: {
  onStartAssistant: () => void;
}) {
  return (
    <section
      id="basla"
      className="border-t border-white/5 lp-yan-bosluk py-lp-section"
    >
      <div className="mx-auto w-full max-w-lp">
        <div className="lp-glass-panel-primary relative overflow-hidden rounded-[32px] bg-gradient-to-br from-lp-bg-editor/85 via-lp-turquoise-surface/75 to-lp-primary/35 px-6 py-12 text-center sm:px-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-[#147DFF]/30 blur-3xl"
          />
          <div className="relative z-10 mx-auto w-full max-w-lp-dar text-center">
            <h2 className="text-[36px] font-black leading-[1.2]">
              İşletmenizi tek linkte müşterilerinizle buluşturun
            </h2>
            <p className="mx-auto mt-6 max-w-[640px] text-[18px] leading-[1.5] text-lp-text-alt">
              Vixrex’ini oluştur; linkini, QR kodunu ve WhatsApp iletişimini
              paylaşmaya başla.
            </p>
            <button
              type="button"
              onClick={onStartAssistant}
              className="mt-12 inline-flex items-center justify-center rounded-3xl bg-lp-primary px-10 py-6 text-[18px] font-black text-white shadow-lp-panel transition-transform hover:-translate-y-0.5"
            >
              14 Gün Kartsız Vitrin Kur
            </button>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/iletisim"
                className="inline-flex w-full items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06] px-6 py-4 text-[14px] font-extrabold text-lp-text-alt transition-colors hover:border-sky-400/40 hover:text-white sm:w-auto"
              >
                Üretici &amp; Bayi İşbirliği
              </Link>
              <Link
                href="/fiyatlandirma"
                className="inline-flex w-full items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06] px-6 py-4 text-[14px] font-extrabold text-lp-text-alt transition-colors hover:border-sky-400/40 hover:text-white sm:w-auto"
              >
                Paketleri İncele
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

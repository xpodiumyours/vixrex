import type { Metadata } from "next";
import Link from "next/link";
import { TelifBildirimiClient } from "@/components/legal/TelifBildirimiClient";

export const metadata: Metadata = {
  title: "Telif ve Görsel Kaldırma Bildirimi | Vixrex",
  description:
    "5846 sayılı FSEK Ek Madde 4 ve 6563 sayılı Kanun m. 9 kapsamında telif ve katalog görseli uyar-kaldır başvurusu.",
  alternates: { canonical: "/telif-bildirimi" },
};

export default function TelifBildirimiPage() {
  return (
    <div className="vixrex-koyu-yuzey bg-lp-bg-light px-5 py-12 text-lp-text sm:py-16">
      <div className="mx-auto w-full max-w-3xl">
        <section className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-bg-editor px-6 py-8 shadow-[0_24px_70px_rgba(14,32,58,0.12)] sm:px-10 sm:py-12">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">
            5846 Sayılı FSEK Ek Madde 4 ve 6563 Sayılı Kanun m. 9
          </p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-lp-text sm:text-3xl">
            Telif ve Görsel Kaldırma Bildirimi (Uyar-Kaldır)
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-lp-muted">
            Bu sayfa; marka sahibi veya yetkili temsilcilerin, hak sahibi oldukları katalog görsellerinin Vixrex üzerindeki ürün kartlarından kaldırılması için başvuru göndermesi içindir. Başvurular kayıt numarası ile alınır ve yasal süresi içinde (en geç 48 saat) değerlendirilip sonuçlandırılır. Faturadan eşleşen katalog fotoğraflarında görselin alındığı açık üretici sayfası, alan adı ve kayıt zamanı sistemde tutulduğu için, bildiriminiz doğrudan ilgili kaynak kayıtlarıyla eşleştirilerek sonuçlandırılır.
          </p>

          <div className="mt-5 rounded-2xl border border-lp-border bg-lp-surface p-4 text-xs leading-relaxed text-lp-muted">
            <p className="font-black text-lp-text">Önemli Bilgiler</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4">
              <li>
                <strong className="text-lp-text">Kapsam:</strong> 6769 sayılı Sınai Mülkiyet Kanunu m. 152 uyarınca faturalı orijinal ürünün satış hakkı korunur; bu başvuru yalnızca hak sahibine ait katalog görselinin kaldırılmasına ilişkindir.
              </li>
              <li>
                <strong className="text-lp-text">Sonuç:</strong> Onaylanan başvuruda ilgili katalog görseli kaldırılır, aynı kaynaktan yeniden çekilmesi engellenir ve ürün kaydı silinmez; görselsiz kalan ürün esnafın kendi fotoğrafını yükleyene kadar taslağa alınır.
              </li>
              <li>
                <strong className="text-lp-text">Beyan Sorumluluğu:</strong> Gerçeğe aykırı veya kötü niyetli bildirimlerden doğan hukuki sorumluluk başvuru sahibine aittir.
              </li>
            </ul>
          </div>

          <TelifBildirimiClient />

          <p className="mt-6 text-xs leading-relaxed text-lp-muted">
            Diğer yasal başvurular için{" "}
            <Link href="/kvkk-basvuru-formu" className="font-black text-lp-primary underline">
              KVKK Başvuru Formu
            </Link>{" "}
            ve{" "}
            <Link href="/legal/terms" className="font-black text-lp-primary underline">
              Kullanım Şartları
            </Link>{" "}
            sayfalarını inceleyebilirsiniz.
          </p>
        </section>
      </div>
    </div>
  );
}

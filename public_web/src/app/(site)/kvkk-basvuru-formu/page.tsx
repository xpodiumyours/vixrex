import type { Metadata } from "next";
import Link from "next/link";
import { KvkkBasvuruFormuClient } from "@/components/legal/KvkkBasvuruFormuClient";

export const metadata: Metadata = {
  title: "KVKK İlgili Kişi Başvuru Formu | Vixrex",
  description:
    "6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) Madde 11 ve Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ kapsamında resmi başvuru formu.",
  alternates: { canonical: "/kvkk-basvuru-formu" },
};

export default function KvkkBasvuruFormuPage() {
  return (
    <main className="bg-lp-bg-light px-5 py-12 text-lp-text sm:py-16">
      <div className="mx-auto w-full max-w-3xl">
        <section className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-bg-editor px-6 py-8 shadow-[0_24px_70px_rgba(14,32,58,0.12)] sm:px-10 sm:py-12">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">
            6698 Sayılı KVKK Madde 11 ve Başvuru Tebliği
          </p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-lp-text sm:text-3xl">
            KVKK İlgili Kişi Başvuru Formu
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-lp-muted">
            6698 sayılı Kişisel Verilerin Korunması Kanunu&apos;nun 11. ve 13. maddeleri ile{" "}
            <em>Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ</em> uyarınca kişisel verilerinize ilişkin taleplerinizi aşağıdaki form aracılığıyla veri sorumlusu{" "}
            <strong className="text-lp-text">Furkan Aksakal — Aksakal Ticaret</strong>&apos;e iletebilirsiniz.
          </p>

          <div className="mt-5 rounded-2xl border border-lp-border bg-lp-surface p-4 text-xs leading-relaxed text-lp-muted">
            <p className="font-black text-lp-text">Resmî Başvuru Kanalları ve 30 Gün Yanıt Süresi</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4">
              <li>
                <strong className="text-lp-text">Yazılı Başvuru (Islak İmzalı / Noter):</strong> Bu formu doldurup yazdırarak ıslak imzalı şekilde{" "}
                <strong>Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul</strong> adresine elden, iadeli taahhütlü posta veya noter aracılığıyla gönderebilirsiniz (zarfın üzerine &quot;KVKK Bilgi Talebi&quot; yazılması önerilir).
              </li>
              <li>
                <strong className="text-lp-text">Kayıtlı Elektronik Posta / Sistemde Kayıtlı E-posta:</strong> Vixrex hesabınızda daha önce bildirdiğiniz ve sistemimizde kayıtlı bulunan e-posta adresinizden{" "}
                <a href="mailto:destek@vixrex.com" className="font-bold text-lp-primary underline">
                  destek@vixrex.com
                </a>{" "}
                adresine gönderebilirsiniz (güvenli elektronik imza, mobil imza veya KEP yoluyla başvuru haklarınız saklıdır).
              </li>
              <li>
                <strong className="text-lp-text">Sonuçlandırma Süresi ve Ücret:</strong> Usulüne uygun başvurular niteliğine göre en kısa sürede ve en geç <strong>30 (otuz) gün</strong> içinde ücretsiz olarak sonuçlandırılır.
              </li>
              <li>
                <strong className="text-lp-text">Vitrin Müşterileri İçin Önemli Not:</strong> Belirli bir esnaf vitrinindeki Randevu Al veya Adıma Ayırt (2 Saat) kaydına ilişkin taleplerde veri sorumlusu ilgili vitrin işletmesidir; ilgili vitrin bağlantısını formda belirtmeniz hâlinde talebiniz teknik veri işleyen sıfatıyla ilgili işletmeye de gecikmeksizin yönlendirilir.
              </li>
            </ul>
          </div>

          <KvkkBasvuruFormuClient />

          <p className="mt-6 text-xs leading-relaxed text-lp-muted print:hidden">
            Detaylı veri işleme kuralları için{" "}
            <Link href="/privacy" className="font-black text-lp-primary underline">
              KVKK ve Gizlilik Politikası
            </Link>{" "}
            ve{" "}
            <Link href="/cerez-politikasi" className="font-black text-lp-primary underline">
              Çerez Politikası
            </Link>{" "}
            sayfalarını inceleyebilirsiniz.
          </p>
        </section>
      </div>
    </main>
  );
}

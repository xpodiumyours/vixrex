import type { Metadata } from "next";
import Link from "next/link";
import { kunyeSatirlari } from "@/lib/resmiKunye";

export const metadata: Metadata = {
  title: "Hakkımızda | Vixrex",
  description:
    "Vixrex, Türkiye'deki fiziksel perakende mağazaları ile onlara ürün sağlayan üretici/toptancı markaları ve mahalle müşterisini buluşturan dijital vitrin yazılım platformudur.",
  alternates: { canonical: "/hakkimizda" },
};

const YAPTIKLARIMIZ = [
  {
    baslik: "İşletme kendi vitrinini kurar",
    metin:
      "Perakende mağazaları ve onlara ürün sağlayan üretici/toptancı markalar kod bilmeden kendi vitrinini oluşturur. Ürünler, fiyatlar, çalışma saatleri ve konum işletmenin kendi bilgisidir.",
  },
  {
    baslik: "Müşteri doğrudan işletmeye ulaşır",
    metin:
      "Vitrindeki WhatsApp, telefon ve yol tarifi düğmeleri müşteriyi doğrudan işletmeye bağlar. Arada bir aracı, bekleme veya satış komisyonu yoktur.",
  },
  {
    baslik: "Vitrin her yerde paylaşılabilir",
    metin:
      "Her vitrinin kendine ait bir web adresi ve QR kodu olur. İşletme onu tabelasına, kartvizitine ve sosyal medyasına koyar.",
  },
];

const YAPMADIKLARIMIZ = [
  "Vixrex bir pazaryeri veya satıcı değildir; vitrindeki ürünlerin satışı ve tahsilatı işletme ile müşteri arasındadır.",
  "Vixrex kargo göndermez, iade almaz. Bu işlemler ilgili işletmeye aittir.",
  "Vixrex ürünlerin fiyatını, stoğunu veya içeriğini belirlemez; bilgiler işletme tarafından girilir ve yönetilir.",
];

export default function HakkimizdaPage() {
  return (
    <div className="bg-lp-bg-light px-5 py-12 sm:py-16">
      <div className="mx-auto w-full max-w-3xl">
        <section className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-bg-editor px-6 py-8 shadow-[0_24px_70px_rgba(14,32,58,0.12)] sm:px-10 sm:py-12">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">
            Hakkımızda
          </p>
          <h1 className="mt-3 max-w-xl text-3xl font-black tracking-tight text-lp-text sm:text-4xl">
            Küçük işletmenin dijital vitrini
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-lp-muted">
            Vixrex, esnafın internette bir adresi olmadığı için müşteri
            kaybetmesini çözmek üzere kuruldu. Web sitesi yaptırmak pahalı ve
            uzun; sosyal medya hesabı ise ürünleri, fiyatları ve çalışma
            saatlerini düzenli gösteremiyor. Vixrex ikisinin arasındaki boşluğu
            dolduruyor: dakikalar içinde kurulan, telefonda düzgün görünen,
            tek bağlantıyla paylaşılan bir dijital vitrin yazılımı.
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-lp-muted">
            Vixrex bugün Türkiye&apos;deki fiziksel perakende mağazaları
            (Giyim, Butik, Gıda, Kozmetik, Dekorasyon, Elektronik, Kırtasiye),
            onlara ürün sağlayan üretici/toptancı markaları ve mahalle
            müşterisini aynı dijital vitrinde buluşturur.
          </p>

          <h2 className="mt-10 text-xl font-black tracking-tight text-lp-text">
            Ne yapıyoruz
          </h2>
          <div className="mt-4 space-y-4">
            {YAPTIKLARIMIZ.map((madde) => (
              <div
                key={madde.baslik}
                className="rounded-2xl border border-lp-border bg-lp-surface px-5 py-4"
              >
                <p className="text-[15px] font-black text-lp-text">
                  {madde.baslik}
                </p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-lp-muted">
                  {madde.metin}
                </p>
              </div>
            ))}
          </div>

          <h2 className="mt-10 text-xl font-black tracking-tight text-lp-text">
            Üretici ve Toptancı Markalar İçin Yerel Görünürlük ve Hak Koruması
          </h2>
          <div className="mt-4 rounded-2xl border border-lp-border bg-lp-surface px-5 py-4">
            <p className="text-[14px] leading-relaxed text-lp-muted">
              Üretici ve toptancı markalar bayi listesi paylaşmadan, faturadan
              gelen açık katalog (sitemap.xml) üzerinden vitrine taşınır: her
              ürün için 1–3 orijinal ürün fotoğrafı kullanılır; vitrinde
              Resmî Marka Rafı ve{" "}
              <Link href="/kesfet/yerel" className="font-black text-lp-primary hover:underline">
                ilçe-marka satış noktası ağı
              </Link>{" "}
              oluşur.
            </p>
            <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-lp-muted">
              <li className="flex gap-2.5">
                <span aria-hidden="true" className="text-lp-primary">•</span>
                Dört sütunlu ticari sır koruması: toptancı unvanı, vergi ve
                banka bilgileri, fatura numarası ve iskonto gizli kalır.
              </li>
              <li className="flex gap-2.5">
                <span aria-hidden="true" className="text-lp-primary">•</span>
                Birim alış fiyatı yalnız esnafın kendi ürün yönetimi ekranında
                kâr hesabı için görünür; müşteri vitrininde yayınlanmaz.
              </li>
              <li className="flex gap-2.5">
                <span aria-hidden="true" className="text-lp-primary">•</span>
                Katalog görseli talepleri{" "}
                <Link href="/telif-bildirimi" className="font-black text-lp-primary hover:underline">
                  telif bildirimi
                </Link>{" "}
                üzerinden iletilir ve en geç 48 saatte sonuçlanır.
              </li>
            </ul>
          </div>

          <h2 className="mt-10 text-xl font-black tracking-tight text-lp-text">
            Ne yapmıyoruz
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-lp-muted">
            Bunları açıkça yazıyoruz, çünkü hem işletmenin hem müşterinin rol
            ayrımını net bilmesi gerekir.
          </p>
          <ul className="mt-4 space-y-2">
            {YAPMADIKLARIMIZ.map((madde) => (
              <li
                key={madde}
                className="flex gap-2.5 text-[14px] leading-relaxed text-lp-muted"
              >
                <span aria-hidden="true" className="text-lp-primary">
                  •
                </span>
                {madde}
              </li>
            ))}
          </ul>

          <p className="mt-4 text-[14px] leading-relaxed text-lp-muted">
            Vixrex, Aksakal Ticaret kurucu ürün liderliğinde; yazılım
            mühendisliği disiplini, otomatik testler ve bağımsız kalite
            doğrulama kapılarıyla geliştirilir. Her güncelleme canlıya
            alınmadan önce güvenlik, veri gizliliği ve gerçek ekran
            kontrollerinden geçer.{" "}
            <Link
              href="/blog/vixrex-muhendislik-ve-dogrulama-disiplini"
              className="font-black text-lp-primary hover:underline"
            >
              Mühendislik ve doğrulama disiplinimizi okuyun
            </Link>
            .
          </p>

          <h2 className="mt-10 text-xl font-black tracking-tight text-lp-text">
            İşletme künyesi ve yasal bilgiler
          </h2>
          <dl className="mt-4 divide-y divide-lp-border overflow-hidden rounded-2xl border border-lp-border bg-lp-surface">
            {kunyeSatirlari().map(({ etiket, deger }) => (
              <div key={etiket} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:gap-4">
                <dt className="text-[13px] font-black uppercase tracking-wide text-lp-muted sm:w-48 sm:shrink-0">
                  {etiket}
                </dt>
                <dd className="text-[14px] font-semibold text-lp-text">{deger}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-8 text-[14px] leading-relaxed text-lp-muted">
            Sorunuz mu var?{" "}
            <Link href="/iletisim" className="font-black text-lp-primary hover:underline">
              İletişim sayfasından
            </Link>{" "}
            bize ulaşabilirsiniz. Yasal metinler ve veri sahibi başvuruları için{" "}
            <Link href="/islem-rehberi" className="font-black text-lp-primary hover:underline">
              İşlem Rehberi
            </Link>
            ,{" "}
            <Link href="/legal/terms" className="font-black text-lp-primary hover:underline">
              Kullanım Şartları
            </Link>
            ,{" "}
            <Link href="/privacy" className="font-black text-lp-primary hover:underline">
              KVKK ve Gizlilik Politikası
            </Link>
            ,{" "}
            <Link href="/cerez-politikasi" className="font-black text-lp-primary hover:underline">
              Çerez Politikası
            </Link>{" "}
            ve{" "}
            <Link href="/kvkk-basvuru-formu" className="font-black text-lp-primary hover:underline">
              KVKK Başvuru Formu
            </Link>
            ,{" "}
            <Link href="/fiyatlandirma" className="font-black text-lp-primary hover:underline">
              Fiyatlandırma
            </Link>{" "}
            ve{" "}
            <Link href="/telif-bildirimi" className="font-black text-lp-primary hover:underline">
              Telif Bildirimi
            </Link>{" "}
            sayfalarını inceleyebilirsiniz.
          </p>
        </section>
      </div>
    </div>
  );
}

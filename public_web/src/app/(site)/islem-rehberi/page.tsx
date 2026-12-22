import type { Metadata } from "next";
import Link from "next/link";
import { AYLIK_PREMIUM_FIYAT, EK_FATURA_PAKET_LISTESI, KATMAN_SOZLESMELERI, LANSMAN_INDIRIM_YUZDESI, UCRETLI_PAKET_LISTESI, kurusTLMetni } from "@/lib/fiyatlandirma";
import { kunyeSatirlari } from "@/lib/resmiKunye";

export const metadata: Metadata = {
  title: "İşlem Rehberi ve Ön Bilgilendirme | Vixrex",
  description:
    "6563 sayılı Elektronik Ticaretin Düzenlenmesi Hakkında Kanun Madde 3 ve Madde 4 kapsamında Vixrex B2B dijital vitrin yazılım aboneliği işlem rehberi, sözleşme adımları ve yasal sınırlar.",
  alternates: { canonical: "/islem-rehberi" },
};

const SOZLESME_ADIMLARI = [
  {
    adim: "1. Google ile Giriş ve Ücretsiz Deneme Vitrini",
    detay:
      "İşletme sahibi vixrex.com üzerinden parola oluşturmadan Google hesabı ile giriş yapar veya ücretsiz deneme vitrinini başlatarak işletme bilgilerini ve ürün/hizmet kartlarını hazırlar.",
  },
  {
    adim: "2. Ön İzleme ve Veri Giriş Kontrolü",
    detay:
      "Yayın öncesinde işletme adı, iletişim bilgileri, kategori, çalışma saatleri ve vitrin görünümü canlı ön izleme ekranında kontrol edilir; eksik veya hatalı alanlar ödeme adımına geçmeden düzeltilir.",
  },
  {
    adim: "3. Plan Özeti ve Sözleşme Şartlarının Onayı",
    detay: `Seçilen paketin adı, aylık veya yıllık bedeli (${AYLIK_PREMIUM_FIYAT}'den başlayan %50 Kurucu Lansman fiyatları, tüm vergiler dâhil, %0 satış komisyonu), abonelik kapsamı ve Kullanım Şartları açıkça ekranda gösterilir. İşletme sahibi onayı vermeden ödeme ekranı başlatılmaz.`,
  },
  {
    adim: "4. Lisanslı Ödeme Kuruluşu Üzerinden Güvenli Tahsilat",
    detay:
      "Ödeme işlemi; web üzerinde TCMB lisanslı ödeme kuruluşu PayTR güvenli ödeme altyapısı, Android mobil uygulamada ise Google Play Faturalandırma sistemi üzerinden gerçekleştirilir. Vixrex kredi veya banka kartı numarası saklamaz.",
  },
  {
    adim: "5. Anında Yayın, Elektronik Teyit ve Fatura",
    detay:
      "Ödeme onaylandığı anda dijital vitrin yayına alınır, abonelik başlangıç ve bitiş tarihi yönetim panelinde (/app) anında görüntülenir ve elektronik teyit ile fatura kaydı hesabın e-posta adresine iletilir.",
  },
];

export default function IslemRehberiPage() {
  return (
    <div className="bg-lp-bg-light px-5 py-12 sm:py-16">
      <div className="mx-auto w-full max-w-3xl">
        <section className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-bg-editor px-6 py-8 shadow-[0_24px_70px_rgba(14,32,58,0.12)] sm:px-10 sm:py-12">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">
            6563 Sayılı Kanun m. 3 ve m. 4 Bilgilendirmesi
          </p>
          <h1 className="mt-3 max-w-2xl text-3xl font-black tracking-tight text-lp-text sm:text-4xl">
            İşlem Rehberi ve Ön Bilgilendirme
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-lp-muted">
            Bu işlem rehberi; 6563 sayılı Elektronik Ticaretin Düzenlenmesi
            Hakkında Kanun&apos;un 3. ve 4. maddeleri ile Elektronik Ticarette
            Hizmet Sağlayıcı ve Aracı Hizmet Sağlayıcılar Hakkında Yönetmelik
            uyarınca, Vixrex dijital vitrin yazılım aboneliğinin kurulma
            adımlarını, hata düzeltme yollarını, kayıt saklama düzenini ve
            platformun hukuki sınırlarını açıkça bilgilendirmek amacıyla
            hazırlanmıştır.
          </p>

          <h2 className="mt-10 text-xl font-black tracking-tight text-lp-text">
            1. Hizmet Sağlayıcı Künyesi
          </h2>
          <dl className="mt-4 divide-y divide-lp-border overflow-hidden rounded-2xl border border-lp-border bg-lp-surface">
            {kunyeSatirlari().map(({ etiket, deger }) => (
              <div key={etiket} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:gap-4">
                <dt className="text-[13px] font-black uppercase tracking-wide text-lp-muted sm:w-52 sm:shrink-0">
                  {etiket}
                </dt>
                <dd className="text-[14px] font-semibold text-lp-text">{deger}</dd>
              </div>
            ))}
          </dl>

          <h2 className="mt-10 text-xl font-black tracking-tight text-lp-text">
            2. Hizmetin Kapsamı ve Pazaryeri / Mesafeli Satış Sınırı
          </h2>
          <div className="mt-4 space-y-3 rounded-2xl border border-lp-border bg-lp-surface px-5 py-4 text-[14px] leading-relaxed text-lp-muted">
            <p>
              <strong className="text-lp-text">B2B Yazılım Aboneliği:</strong>{" "}
              Vixrex üzerinden elektronik ortamda kurulan tek ticari sözleşme,
              işletme sahibinin kendi dijital vitrinini yayınlamak için satın
              aldığı aylık <strong className="text-lp-text">{AYLIK_PREMIUM_FIYAT}</strong>{" "}
              bedelli yazılım aboneliğidir. Vixrex vitrin içi ürünlerden
              komisyon almaz (%0 komisyon).
            </p>
            <p>
              <strong className="text-lp-text">
                Rafta Ayırt Özelliği Online Sipariş Değildir:
              </strong>{" "}
              İşletme vitrinlerinde (/v/...) yer alan{" "}
              <strong className="text-lp-text">Rafta Ayırt</strong> ve{" "}
              <strong className="text-lp-text">Rafta Ayırtma Sepeti</strong>{" "}
              araçları; ziyaretçinin tek veya birden fazla ürünü fiziksel
              mağazaya gelip yerinde inceleyebilmesi için mağazada yerinde incelemek üzere rafta ayırtmasını sağlayan bağlayıcı olmayan ön ziyaret kaydıdır (ayırma süresi ve teslim zamanı işletme ile tüketici arasında doğrudan iletişimle netleştirilir). Bu
              işlemle internet üzerinden mesafeli satış sözleşmesi kurulmaz,
              online sipariş alınmaz, kapora veya ödeme tahsil edilmez; satın
              alma ve ödeme yalnızca ilgili işletmenin fiziki adresinde yüz yüze
              gerçekleşir.
            </p>
          </div>

          <h2 className="mt-10 text-xl font-black tracking-tight text-lp-text">
            3. Abonelik Sözleşmesinin Kurulması İçin Teknik Adımlar
          </h2>
          <ol className="mt-4 space-y-3">
            {SOZLESME_ADIMLARI.map((item) => (
              <li
                key={item.adim}
                className="rounded-2xl border border-lp-border bg-lp-surface px-5 py-4"
              >
                <p className="text-[15px] font-black text-lp-text">{item.adim}</p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-lp-muted">
                  {item.detay}
                </p>
              </li>
            ))}
          </ol>

          <h2 className="mt-10 text-xl font-black tracking-tight text-lp-text">
            4. Veri Giriş Hatalarının Belirlenmesi ve Düzeltilmesi
          </h2>
          <div className="mt-4 rounded-2xl border border-lp-border bg-lp-surface px-5 py-4 text-[14px] leading-relaxed text-lp-muted">
            <ul className="space-y-2">
              <li>
                • Ödeme onayından önce abonelik özet ekranından geri dönülerek
                işletme unvanı, vergi/fatura bilgileri ve iletişim alanları
                anında düzeltilebilir.
              </li>
              <li>
                • Ödeme tamamlandıktan sonra vitrin içeriği, fiyatlar, çalışma
                saatleri ve iletişim bilgileri yönetim panelinden (/app) 7/24
                ücretsiz güncellenebilir.
              </li>
              <li>
                • Fatura unvanı veya vergi numarası düzeltme talepleri{" "}
                <a
                  href="mailto:destek@vixrex.com"
                  className="font-black text-lp-primary hover:underline"
                >
                  destek@vixrex.com
                </a>{" "}
                adresine iletildiğinde yasal süresi içinde işleme alınır.
              </li>
            </ul>
          </div>

          <h2 className="mt-10 text-xl font-black tracking-tight text-lp-text">
            5. Sözleşme ve İşlem Kayıtlarının Saklanması ve Erişim
          </h2>
          <p className="mt-3 text-[14px] leading-relaxed text-lp-muted">
            Kurulan elektronik abonelik sözleşmesine, yürürlükteki şartlara ve
            ödeme özetine işletme sahibi yönetim panelindeki hesap/abonelik
            bölümünden her zaman erişebilir. Elektronik ticaret işlem kayıtları
            6563 sayılı Kanun ve ilgili yönetmelik uyarınca 3 yıl, vergi
            mevzuatı kapsamındaki kayıtlar 5 yıl, Türk Ticaret Kanunu
            kapsamındaki ticari defter ve belgeler ise 10 yıl süreyle güvenli
            elektronik ortamda saklanır. 5651 sayılı Kanun m. 5/3 uyarınca yer
            sağlayıcı trafik bilgileri ise 1 yıldan az ve 2 yıldan fazla olmamak
            üzere 24 ay süreyle, bütünlüğü korunarak saklanır.
          </p>

          <h2 className="mt-10 text-xl font-black tracking-tight text-lp-text">
            6. Abonelik Paketleri, 14 Gün Deneme ve Sezonluk Ek Fatura Paketleri
          </h2>
          <p className="mt-3 text-[14px] leading-relaxed text-lp-muted">
            Yeni mağaza {KATMAN_SOZLESMELERI.tanisma.denemeGun ?? 14} gün kartsız
            denemeyle başlar. Süre sonunda veriler silinmez; mağaza{" "}
            {KATMAN_SOZLESMELERI.pasif_kartvizit.kotalar.aktifUrun} ürünlük Temel
            Dijital Kartvizit ile yayında kalır. Aşağıdaki üç abonelik paketi %
            {LANSMAN_INDIRIM_YUZDESI} Kurucu Lansman indirimiyle sunulur ve tüm
            paketlerde satış komisyonu %0&apos;dır.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {UCRETLI_PAKET_LISTESI.map((katman) => (
              <div key={katman.kod} className="rounded-2xl border border-lp-border bg-lp-surface px-5 py-4">
                <p className="text-[15px] font-black text-lp-text">{katman.ad}</p>
                {katman.aciklama ? (
                  <p className="mt-1 text-[13px] leading-relaxed text-lp-muted">{katman.aciklama}</p>
                ) : null}
                <p className="mt-3 text-[12px] font-bold text-lp-muted line-through">
                  Liste: {kurusTLMetni(katman.listeAylikKurus)} / ay · {kurusTLMetni(katman.listeYillikKurus)} / yıl
                </p>
                <p className="mt-1 text-[15px] font-black text-lp-primary">
                  Lansman: {kurusTLMetni(katman.lansmanAylikKurus)} / ay · {kurusTLMetni(katman.lansmanYillikKurus)} / yıl
                </p>
                <p className="mt-2 text-[13px] leading-relaxed text-lp-muted">
                  {katman.kotalar.faturaAdet} fatura okuma · {katman.kotalar.faturaSatir} ürün satırı ·{" "}
                  {katman.kotalar.aktifUrun} yayındaki ürün · {katman.kotalar.blogYazisi} mağaza rehber
                  yazısı · {katman.kotalar.asistanMesaj} mağaza asistanı düzenlemesi
                </p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[14px] font-black text-lp-text">Sezonluk Ek Fatura Paketleri</p>
          <ul className="mt-2 space-y-2 text-[14px] leading-relaxed text-lp-muted">
            {EK_FATURA_PAKET_LISTESI.map((ekPaket) => (
              <li key={ekPaket.kod} className="rounded-2xl border border-lp-border bg-lp-surface px-5 py-3">
                <strong className="text-lp-text">{ekPaket.ad}:</strong>{" "}
                <span className="line-through">{kurusTLMetni(ekPaket.listeKurus)}</span>{" "}
                <strong className="text-lp-primary">{kurusTLMetni(ekPaket.lansmanKurus)}</strong>
              </li>
            ))}
          </ul>

          <h2 className="mt-10 text-xl font-black tracking-tight text-lp-text">
            7. Gizlilik, İptal/Fesih ve Uyuşmazlık Çözümü
          </h2>
          <p className="mt-3 text-[14px] leading-relaxed text-lp-muted">
            Kişisel verilerin işlenmesine ve çerez tercihlerine ilişkin kurallar{" "}
            <Link href="/privacy" className="font-black text-lp-primary hover:underline">
              KVKK ve Gizlilik Politikası
            </Link>{" "}
            ile{" "}
            <Link href="/cerez-politikasi" className="font-black text-lp-primary hover:underline">
              Çerez Politikası
            </Link>{" "}
            sayfalarında yer alır. Abonelikler belirsiz sürelidir; işletme
            sahibi hiçbir cezai şart ödemeksizin yönetim panelinden veya{" "}
            <a
              href="mailto:destek@vixrex.com"
              className="font-black text-lp-primary hover:underline"
            >
              destek@vixrex.com
            </a>{" "}
            üzerinden dilediği an aboneliğini sonlandırabilir. Tam sözleşme
            hükümleri ve İstanbul Anadolu Mahkemeleri yetki şartı için{" "}
            <Link href="/legal/terms" className="font-black text-lp-primary hover:underline">
              Kullanım Şartları
            </Link>{" "}
            sayfasını inceleyebilirsiniz.
          </p>
        </section>
      </div>
    </div>
  );
}

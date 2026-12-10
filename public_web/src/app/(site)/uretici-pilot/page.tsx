import type { Metadata } from "next";
import Link from "next/link";
import {
  KVKK_K_ANONIMLIK_ACIKLAMASI,
  PILOT_RAPOR_SEMASI_SUTUNLARI,
  ureticiPilotSahaOzetiniGetir,
} from "@/lib/uretici-pilot";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Üretici Pilot Gözlem ve İş Birliği Ekranı | Vixrex",
  description:
    "Üretici ve marka sahipleri için 90 günlük bedelsiz Resmî Katalog ve Yerel Vitrin Pilot Programı, dört adımlı ticari sır güvenliği ve KVKK k-anonim saha özeti.",
  alternates: { canonical: "/uretici-pilot" },
};

const DEGER_ILKELERI = [
  {
    etiket: "Kanal Dengesi",
    baslik: "Toptancı–bayi zincirine müdahale edilmez",
    aciklama:
      "Vixrex mal satmaz, depo tutmaz ve mevcut dağıtım ağınızın arasına girmez. Yalnızca ürününüzü satan yerel esnafın vitrininde resmî ürün kartı standardı sağlar.",
  },
  {
    etiket: "Fiyat Serbestisi",
    baslik: "Perakende fiyat rekabeti yaratılmaz",
    aciklama:
      "Platformda merkezî fiyat listesi veya mağazalar arası fiyat kıyaslama motoru bulunmaz; her esnaf 4054 sayılı Kanun çerçevesinde kendi raf fiyatını bağımsız belirler.",
  },
  {
    etiket: "Sıfır Liste Zorunluluğu",
    baslik: "Bayi veya müşteri listesi talep edilmez",
    aciklama:
      "Üreticiden bayi ağı tablosu istenmez. Esnaf kendi faturası veya sevk irsaliyesiyle başvurduğunda yalnızca belgede yer alan resmî katalog kalemleri eşleştirilir.",
  },
] as const;

const MIMARI_ADIMLAR = [
  {
    adimNo: "01",
    dayanak: "5846 s. FSEK ve 6769 s. SMK Uyumlu · Münhasır Değil",
    baslik: "Resmî Katalog ve Görsel İzni",
    aciklama:
      "Üretici firma; ürün görsellerinin, doğru seri adlarının ve barkod bilgisinin yalnızca ürünü fiilen tedarik eden yerel esnaf vitrinlerinde kullanılmasına münhasır olmayan izin verir. Marka ve eser üzerindeki tüm mülkiyet hakları üreticide kalır.",
  },
  {
    adimNo: "02",
    dayanak: "Ticari Sır Koruması · Onay Sonrası Ham Belge İmhası",
    baslik: "Fatura veya Sevk İrsaliyesiyle Esnaf Kurulumu",
    aciklama:
      "Esnaf, üretici ya da toptancıdan aldığı fatura veya sevk irsaliyesini yükleyerek ürün kartlarını taslak olarak hazırlar. Alış fiyatı, iskonto, vade, VKN ve IBAN bilgileri vitrine kesinlikle taşınmaz; esnaf onayının ardından ham belge kaydı silinir.",
  },
  {
    adimNo: "03",
    dayanak: "%0 Komisyon · 4054 s. Rekabet Kanunu Uyumu",
    baslik: "Mahallede 2 Saat Rafta Ayırt ve Doğrudan WhatsApp Siparişi",
    aciklama:
      "Mahalle müşterisi ürünü resmî katalog netliğinde inceler; Bugün Rafta Ayırt (2 saatlik raf opsiyonu) veya WhatsApp'tan Sor adımıyla doğrudan dükkâna bağlanır. Vixrex satıştan komisyon almaz ve esnafın satış fiyatına karışmaz.",
  },
  {
    adimNo: "04",
    dayanak: "Sürdürülebilir Geçiş · Cezai Silme Yasağı",
    baslik: "90 Gün Sonu Esnaf Koruması",
    aciklama:
      "90 günlük bedelsiz pilot süresi tamamlandığında ücretli pakete geçmeyen esnafın vitrini cezai olarak kapatılmaz veya silinmez; işletme 10 ürünlük ücretsiz temel vitrin hakkıyla yayında kalmayı sürdürür.",
  },
] as const;

const PROTOKOL_EPOSTA_ADRESI =
  "mailto:destek@vixrex.com?subject=Resm%C3%AE%20Katalog%20ve%2090%20G%C3%BCnl%C3%BCk%20%C3%9Cretici%20Pilot%20Protokol%C3%BC%20Talebi";

function sayiBicimle(deger: number): string {
  return new Intl.NumberFormat("tr-TR").format(deger);
}

export default async function UreticiPilotPage() {
  const sahaOzeti = await ureticiPilotSahaOzetiniGetir();
  const veritabaniBagli = sahaOzeti.veriKaynagiDurumu === "gercek_veri";

  return (
    <div className="min-w-0 overflow-x-hidden bg-lp-bg-light px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
      <div className="mx-auto w-full max-w-5xl space-y-8 sm:space-y-10">
        <section className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-bg-editor px-5 py-8 shadow-lp-card sm:px-10 sm:py-12">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-full border border-lp-border bg-lp-turquoise-surface px-3.5 py-1 text-xs font-black uppercase tracking-[0.16em] text-lp-secondary">
              90 Günlük Bedelsiz Pilot Programı
            </span>
            <span className="inline-flex items-center rounded-full border border-lp-border bg-lp-surface px-3.5 py-1 text-xs font-bold text-lp-text-alt">
              Üretici Gözlem ve İş Birliği Protokolü
            </span>
          </div>

          <h1 className="mt-5 max-w-3xl text-3xl font-black leading-tight tracking-tight text-lp-text sm:text-5xl">
            Resmî Katalog ve{" "}
            <span className="font-vitrin-display font-normal italic text-lp-secondary">
              Yerel Vitrin
            </span>{" "}
            Pilot Programı
          </h1>

          <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-lp-text-alt sm:text-base">
            Üretici ve marka sahipleri için hazırlanan bu program; mevcut
            toptancı–bayi kanalınızı bozmadan, perakende fiyat rekabeti
            yaratmadan ve bayi listesi paylaşma zorunluluğu getirmeden
            ürünlerinizin yerel esnaf vitrinlerinde standart resmî katalog
            görünümüyle sergilenmesini sağlar.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {DEGER_ILKELERI.map((ilke) => (
              <div
                key={ilke.baslik}
                className="min-w-0 rounded-2xl border border-lp-border bg-lp-surface p-5"
              >
                <p className="text-[11px] font-black uppercase tracking-[0.16em] text-lp-secondary">
                  {ilke.etiket}
                </p>
                <h2 className="mt-2 text-base font-black leading-snug text-lp-text">
                  {ilke.baslik}
                </h2>
                <p className="mt-2 text-[13px] leading-relaxed text-lp-muted">
                  {ilke.aciklama}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="calisma-mimarisi-baslik"
          className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-bg-editor px-5 py-8 shadow-lp-card sm:px-10 sm:py-10"
        >
          <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">
            Çalışma ve Güvenlik Mimarisi
          </p>
          <h2
            id="calisma-mimarisi-baslik"
            className="mt-2 text-2xl font-black tracking-tight text-lp-text sm:text-3xl"
          >
            Dört adımda hukuki sınırlar ve ticari sır koruması
          </h2>
          <p className="mt-3 max-w-3xl text-[14px] leading-relaxed text-lp-muted sm:text-[15px]">
            İmza masasında mutabık kalınan her kural, ürün yayın kapısında
            doğrudan teknik kısıt olarak çalışır; hiçbir ticari sır vitrine
            veya kamuya açık sayfalara sızmaz.
          </p>

          <ol className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2">
            {MIMARI_ADIMLAR.map((adim) => (
              <li
                key={adim.adimNo}
                className="min-w-0 rounded-2xl border border-lp-border bg-lp-surface p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lp-turquoise-surface text-xs font-black text-lp-secondary">
                    {adim.adimNo}
                  </span>
                  <span className="min-w-0 break-words text-[11px] font-bold text-lp-mint">
                    {adim.dayanak}
                  </span>
                </div>
                <h3 className="mt-3.5 text-base font-black leading-snug text-lp-text sm:text-lg">
                  {adim.baslik}
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-lp-muted sm:text-[14px]">
                  {adim.aciklama}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="saha-ozeti-baslik"
          className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-bg-editor px-5 py-8 shadow-lp-card sm:px-10 sm:py-10"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">
                Gerçek Ağ Durumu ve KVKK Uyumu
              </p>
              <h2
                id="saha-ozeti-baslik"
                className="mt-2 text-2xl font-black tracking-tight text-lp-text sm:text-3xl"
              >
                Doğrulanmış saha özeti ve k-anonimlik tablosu
              </h2>
            </div>
            <p className="text-xs font-semibold text-lp-muted">
              {veritabaniBagli
                ? "Kaynak: Yayındaki demo dışı gerçek vitrin kayıtları"
                : "Kaynak: Veritabanı bağlantısı bu ortamda tanımlı değil"}
            </p>
          </div>

          <p className="mt-3 max-w-3xl text-[14px] leading-relaxed text-lp-muted">
            Aşağıdaki sayaçlar yalnızca yayında olan, örnek/kiralık şablon
            niteliği taşımayan gerçek işletme vitrinlerini ve bu vitrinlerdeki
            aktif ürün kartlarını gösterir. Tahmini veya temsili sayı
            kullanılmaz.
          </p>

          <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="min-w-0 rounded-2xl border border-lp-border bg-lp-surface p-5">
              <dt className="text-xs font-bold uppercase tracking-wide text-lp-muted">
                Yayındaki Doğrulanmış Vitrin
              </dt>
              <dd className="mt-2 text-3xl font-black tracking-tight text-lp-text">
                {sayiBicimle(sahaOzeti.toplamAktifVitrin)}
              </dd>
              <p className="mt-1.5 text-xs leading-relaxed text-lp-muted">
                Demo ve test kayıtları hariç açık esnaf vitrinleri
              </p>
            </div>

            <div className="min-w-0 rounded-2xl border border-lp-border bg-lp-surface p-5">
              <dt className="text-xs font-bold uppercase tracking-wide text-lp-muted">
                Yayındaki Aktif Ürün Kartı
              </dt>
              <dd className="mt-2 text-3xl font-black tracking-tight text-lp-text">
                {sayiBicimle(sahaOzeti.toplamYayindakiUrun)}
              </dd>
              <p className="mt-1.5 text-xs leading-relaxed text-lp-muted">
                Doğrulanmış vitrinlerde müşteriye açık ürün kartları
              </p>
            </div>

            <div className="min-w-0 rounded-2xl border border-lp-border bg-lp-surface p-5">
              <dt className="text-xs font-bold uppercase tracking-wide text-lp-muted">
                KVKK Görünürlük Barajı
              </dt>
              <dd className="mt-2 text-3xl font-black tracking-tight text-lp-secondary">
                k ≥ {sahaOzeti.kEsigi}
              </dd>
              <p className="mt-1.5 text-xs leading-relaxed text-lp-muted">
                6698 sayılı KVKK kapsamında ilçe/kategori açılma alt sınırı
              </p>
            </div>
          </dl>

          {sahaOzeti.acikKirilimlar.length > 0 ? (
            <div className="mt-7">
              <h3 className="text-base font-black text-lp-text">
                Açık İlçe ve Kategori Kırılımları (k ≥ {sahaOzeti.kEsigi})
              </h3>
              <div className="mt-3 overflow-x-auto rounded-2xl border border-lp-border bg-lp-surface">
                <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-lp-border bg-lp-surface-soft text-[11px] font-black uppercase tracking-wider text-lp-text-alt">
                      <th scope="col" className="px-4 py-3">
                        İl / İlçe Grubu
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Kategori
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Aktif Vitrin Sayısı
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Yayındaki Ürün Kartı
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-lp-border">
                    {sahaOzeti.acikKirilimlar.map((satir) => (
                      <tr key={satir.anahtar}>
                        <td className="px-4 py-3 font-bold text-lp-text">
                          {satir.il} / {satir.ilce}
                        </td>
                        <td className="px-4 py-3 text-lp-text-alt">
                          {satir.kategori}
                        </td>
                        <td className="px-4 py-3 text-right font-black text-lp-mint">
                          {sayiBicimle(satir.aktifVitrinSayisi)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-lp-text">
                          {sayiBicimle(satir.yayindakiUrunSayisi)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {sahaOzeti.acikKirilimlar.length === 0 ||
          sahaOzeti.gizlenenGrupSayisi > 0 ? (
            <div className="mt-6 rounded-2xl border border-lp-border bg-lp-turquoise-surface p-5">
              <p className="text-xs font-black uppercase tracking-[0.14em] text-lp-secondary">
                6698 Sayılı KVKK k-Anonimlik Koruması
              </p>
              <p className="mt-2 text-[14px] font-semibold leading-relaxed text-lp-text">
                {KVKK_K_ANONIMLIK_ACIKLAMASI}
              </p>
              {sahaOzeti.gizlenenGrupSayisi > 0 ? (
                <p className="mt-2 text-xs leading-relaxed text-lp-text-alt">
                  Şu anda {sayiBicimle(sahaOzeti.gizlenenGrupSayisi)} ilçe/kategori
                  kümesi {sahaOzeti.kEsigi} işletme eşiğinin altında kaldığı
                  için tekil esnaf kimliğini koruma amacıyla kırılım tablosunda
                  maskelenmektedir.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="mt-8">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
              <h3 className="text-lg font-black tracking-tight text-lp-text">
                Pilot Rapor Şeması (Sütun Tanımı)
              </h3>
              <span className="text-xs font-bold text-lp-secondary">
                Örnek veri içermez · 90. gün toplu teslim şeması
              </span>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-lp-muted">
              Pilot dönem sonunda üretici firmaya teslim edilecek saha gözlem
              raporunun sütun yapısı ve veri gizliliği sınırları aşağıda
              tanımlanmıştır:
            </p>

            <div className="mt-4 divide-y divide-lp-border overflow-hidden rounded-2xl border border-lp-border bg-lp-surface">
              {PILOT_RAPOR_SEMASI_SUTUNLARI.map((sutun, sira) => (
                <div
                  key={sutun.sutunAdi}
                  className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-12 sm:gap-4 sm:px-5 sm:py-4"
                >
                  <div className="min-w-0 sm:col-span-4">
                    <p className="text-[11px] font-black uppercase tracking-wider text-lp-secondary">
                      Sütun {sira + 1}
                    </p>
                    <p className="mt-0.5 break-words text-[14px] font-black text-lp-text">
                      {sutun.sutunAdi}
                    </p>
                  </div>
                  <div className="min-w-0 sm:col-span-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-lp-muted">
                      Kapsam
                    </p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-lp-text-alt">
                      {sutun.kapsamAciklamasi}
                    </p>
                  </div>
                  <div className="min-w-0 sm:col-span-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-lp-muted">
                      Gizlilik ve Rekabet Sınırı
                    </p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-lp-muted">
                      {sutun.gizlilikSiniri}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="protokol-iletisim-baslik"
          className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-surface px-5 py-8 shadow-lp-card sm:px-10 sm:py-10"
        >
          <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-secondary">
            Başvuru ve Protokol Talebi
          </p>
          <h2
            id="protokol-iletisim-baslik"
            className="mt-2 font-vitrin-display text-3xl font-normal italic tracking-tight text-lp-text sm:text-4xl"
          >
            Resmî Katalog ve 90 Günlük Pilot Protokolü
          </h2>
          <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-lp-text-alt sm:text-[15px]">
            Markanızın resmî ürün kataloğunu yerel esnaf vitrinlerinde standart
            görünümle doğrulamak ve karşılıklı hakları koruyan 90 günlük
            bedelsiz pilot protokol taslağını talep etmek için doğrudan kurumsal
            e-posta hattımızdan iletişime geçebilirsiniz.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <a
              href={PROTOKOL_EPOSTA_ADRESI}
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-lp-primary px-6 py-3 text-center text-sm font-black text-lp-text transition hover:bg-lp-secondary hover:text-lp-on-primary"
            >
              Protokol Talebi Gönder (destek@vixrex.com)
            </a>
            <Link
              href="/hakkimizda"
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-lp-border bg-lp-surface-soft px-5 py-3 text-center text-sm font-bold text-lp-text-alt transition hover:border-lp-primary hover:text-lp-text"
            >
              Kurumsal Künye ve İşletme Bilgileri
            </Link>
          </div>

          <p className="mt-5 text-xs leading-relaxed text-lp-muted">
            Kişisel verilerin korunması ve platform kuralları hakkında ayrıntılı
            bilgi için{" "}
            <Link
              href="/legal/privacy"
              className="font-bold text-lp-secondary hover:underline"
            >
              KVKK Aydınlatma Metni
            </Link>{" "}
            ve{" "}
            <Link
              href="/legal/terms"
              className="font-bold text-lp-secondary hover:underline"
            >
              Kullanım Şartları
            </Link>{" "}
            sayfalarını inceleyebilirsiniz.
          </p>
        </section>
      </div>
    </div>
  );
}

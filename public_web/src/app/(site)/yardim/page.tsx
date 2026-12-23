import type { Metadata } from "next";
import Link from "next/link";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { buildSiteUrl } from "@/lib/siteUrl";
import { buildFaqPageJsonLd, buildWebPageSpeakableJsonLd } from "@/lib/seoAeoFaq";

export const metadata: Metadata = {
  title: "Yardım ve Destek | Vixrex",
  description:
    "Vixrex vitrini yayınlama, ürün ekleme, paylaşma, Rafta Ayırt, ürün yönetimi ve hesap işlemleri hakkında yardım.",
  alternates: { canonical: "/yardim" },
};

type YardimSorusu = {
  soru: string;
  cevap: string;
  ekBaglanti?: {
    etiket: string;
    href: string;
  };
};

const SORULAR: readonly YardimSorusu[] = [
  {
    soru: "Vixrex nasıl çalışır?",
    cevap:
      "Toptancı fişini veya faturanı yüklediğinde ürün kodlarından üretici ve 1–3 resmî ürün fotoğrafı çözülerek ürün kartların hazırlanır. İşletme adı, kapak, WhatsApp ve açık adres gibi 6 temel bilgiyi tamamlayıp Yayınla'ya bastığında mağaza tanıtımın, ürün rehberin, ilçe-marka satış noktası sayfan ve Google ürün rafın vitrininle birlikte kurulur.",
  },
  {
    soru: "Vitrin nasıl yayınlanır?",
    cevap:
      "Vitrinim sayfasında işletme adı, kapak, WhatsApp ve açık adres dahil 6 temel bilgiyi doldurup Yayınla düğmesine bas. Kalıcı mağaza adresin ve paylaşılabilir QR kodun açılır; Hakkımızda, SSS ve ürün rehberin vitrinine yerleşir.",
  },
  {
    soru: "Ürünleri nasıl eklerim?",
    cevap:
      "Vitrinim içindeki Ürün Yönetimi bölümünden toptancı fişi veya faturası yükleyerek ürün kodlarından resmî fotoğraflı ürün kartları oluşturabilir, tek tek veya CSV/Excel dosyasıyla toplu ürün ekleyebilirsin. Toptancı unvanı, VKN, IBAN, fatura numarası ve iskonto vitrine çıkmaz; birim alış fiyatı yalnız senin yönetim ekranında kâr marjı hesabı için görünür, müşteri vitrininde gizlidir.",
  },
  {
    soru: "Müşteriler vitrinimi nasıl görür?",
    cevap:
      "Yayınlanan vitrini kalıcı web bağlantısı ve QR kod ile paylaşabilirsin. Ayrıca vitrinin ve ürünlerin Keşfet bölümünde, ürün rehberlerinde, ilçe-marka satış noktası sayfalarında ve Google ürün rafında görünür; mahallendeki müşteri Rafta Ayırt, WhatsApp tek tık beden/stok teyidi ve açık adres yol tarifi ile doğrudan dükkânına gelir.",
  },
    {
    soru: "Rafta Ayırt ve ürün yönetimi nasıl çalışır?",
    cevap:
      "Müşteriler vitrindeki fiziksel ürünü rafta ayırtabilir ve süre ile teslim detayını WhatsApp üzerinden doğrudan seninle netleştirir; sen de panelden ürünlerini fatura veya barkodla ekleyip stok ve fiyatlarını güncel tutarsın.",
  },
  {
    soru: "Verilerimi nasıl silebilirim?",
    cevap:
      "Hesap yönetimi sayfasından hesabını ve vitrini silebilirsin. Kişisel verilerinle ilgili ayrıca KVKK Başvuru Formu üzerinden veya destek@vixrex.com adresinden talep oluşturabilirsin.",
    ekBaglanti: {
      etiket: "KVKK Başvuru Formunu Aç →",
      href: "/kvkk-basvuru-formu",
    },
  },
  {
    soru: "Faturada resmî fotoğrafı bulunamayan ürünlere ne olur?",
    cevap:
      "Hazır fotoğraflı ürünlerden ayrı olarak alttaki Fotoğraf Bekleyen Taslak Ürün bölümünde sebep açıklamasıyla korunur, vitrine bozuk görselle çıkmaz; mağaza sahibi telefonundan ürün fotoğrafı yükleyip tek dokunuşla yayına alabilir.",
  },
  {
    soru: "14 günlük tanışma süresi bitince vitrinim kapanır mı ve alış fiyatım görünür mü?",
    cevap:
      "14 günlük kartsız tanışma sonunda paket seçilmezse vitrin silinmez, 10 ürünlük Temel Dijital Kartvizit olarak yayında kalır. Toptancı unvanı, VKN, IBAN, fatura numarası ve iskonto vitrine çıkmaz; birim alış fiyatı yalnız esnafın kendi ürün yönetimi ekranında kâr marjı hesabı için görünür, müşteri vitrininde gizlidir.",
    ekBaglanti: {
      etiket: "Fiyatlandırma →",
      href: "/fiyatlandirma",
    },
  },
  {
    soru: "Üretici firmalar ve markalar Vixrex'te nasıl yer alır, görsel hakları nasıl korunur?",
    cevap:
      "Açık web sitesinde ürünlerini gösteren üreticilerin kestiği faturalar, bayilerinin vitrininde Resmî Marka Rafı ve ilçe-marka satış noktası sayfası oluşturur; bayi listesi veya entegrasyon gerekmez. Marka sahipleri /telif-bildirimi üzerinden katalog görseli taleplerini iletebilir; başvurular en geç 48 saat içinde sonuçlandırılır.",
    ekBaglanti: {
      etiket: "Telif Bildirimini Aç →",
      href: "/telif-bildirimi",
    },
  },
];

export default function YardimPage() {
  const sayfaUrl = buildSiteUrl("/yardim");
  const sayfaAdi = "Vixrex Yardım ve Destek";
  const sayfaAciklama =
    "Vixrex vitrini yayınlama, ürün ekleme, paylaşma, Rafta Ayırt, ürün yönetimi ve hesap işlemleri hakkında yardım.";
  const faqItems = SORULAR.map((item) => ({
    question: item.soru,
    answer: item.cevap,
  }));
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      buildWebPageSpeakableJsonLd({
        pageUrl: sayfaUrl,
        name: sayfaAdi,
        description: sayfaAciklama,
        speakableCssSelectors: ["h1", "#sss-baslik"],
      }),
      buildFaqPageJsonLd({
        pageUrl: sayfaUrl,
        pageName: sayfaAdi,
        items: faqItems,
      }),
    ],
  };

  return (
    <div className="bg-lp-bg-light px-5 py-12 sm:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(jsonLd) }}
      />
      <div className="mx-auto w-full max-w-3xl">
        <section className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-bg-editor px-6 py-8 shadow-[0_24px_70px_rgba(14,32,58,0.12)] sm:px-10 sm:py-12">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">
            Yardım merkezi
          </p>
          <h1 className="mt-3 max-w-xl text-3xl font-black tracking-tight text-lp-text sm:text-4xl">
            Vitrinini kullanırken yanında olalım
          </h1>
          <p className="mt-4 max-w-2xl text-sm font-medium leading-7 text-lp-muted sm:text-base">
            Yayınlama, ürünler, paylaşım, Rafta Ayırt ve ürün yönetimiyle ilgili en sık sorulan soruların kısa yanıtları burada.
          </p>
        </section>

        <section className="mt-8" aria-labelledby="sss-baslik">
          <h2 id="sss-baslik" className="text-xl font-black text-lp-text sm:text-2xl">
            Sıkça sorulan sorular
          </h2>
          <div className="mt-4 space-y-3">
            {SORULAR.map((item) => (
              <details key={item.soru} className="group rounded-2xl border border-lp-border bg-lp-surface px-5 py-1 shadow-sm open:border-lp-primary/50">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-sm font-black text-lp-text marker:content-none sm:text-base">
                  {item.soru}
                  <span className="text-xl text-lp-primary transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                </summary>
                <div className="border-t border-lp-border pb-5 pt-4 text-sm font-medium leading-7 text-lp-muted">
                  <p>{item.cevap}</p>
                  {item.ekBaglanti ? (
                    <p className="mt-2">
                      <Link
                        href={item.ekBaglanti.href}
                        className="font-bold text-lp-primary underline"
                      >
                        {item.ekBaglanti.etiket}
                      </Link>
                    </p>
                  ) : null}
                </div>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-lp-primary/30 bg-lp-primary/[0.08] p-6 sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div>
            <h2 className="text-lg font-black text-lp-text">Yanıtını bulamadın mı?</h2>
            <p className="mt-2 text-sm font-medium leading-6 text-lp-muted">
              Sorunu ve mümkünse ekran görüntüsünü gönder; destek ekibi inceleyip sana dönüş yapsın.
            </p>
          </div>
          <a href="mailto:destek@vixrex.com?subject=Vixrex%20Destek" className="mt-5 inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl bg-lp-primary px-5 py-3 text-sm font-black text-lp-on-primary transition hover:brightness-105 sm:mt-0">
            E-posta gönder
          </a>
        </section>
      </div>
    </div>
  );
}

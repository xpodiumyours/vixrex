import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { buildSiteUrl } from "@/lib/siteUrl";
import { kural32GuvenliMetin } from "@/lib/productCardPresentation";
import { buildWebPageSpeakableJsonLd } from "@/lib/seoAeoFaq";
import { getMarkaDijitalItibarOzeti } from "@/lib/yerelMarkaDizini";
import { kurumsalRobotsMeta } from "@/lib/yerelKanit";

export const revalidate = 900;

type Props = {
  params: Promise<{ markaSlug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { markaSlug } = await params;
  const marka = await getMarkaDijitalItibarOzeti(markaSlug);
  if (!marka) {
    return { robots: { index: false, follow: false } };
  }

  const markaAdi = kural32GuvenliMetin(marka.markaAdi) || "Marka";
  const sayfaYolu = `/kesfet/yerel/marka/${marka.markaSlug}`;
  const baslik = `${markaAdi} Satış Noktaları ve Fiziksel Mağaza Ağı — Vixrex`;
  const aciklama = `${markaAdi} ürünlerini fiziksel mağaza rafında bulunduran ${marka.ilSayisi > 0 ? `${marka.ilSayisi} il ve ` : ""}${marka.ilceSayisi} ilçedeki ${marka.magazaSayisi} doğrulanmış esnaf mağazası ve canlı dijital görünürlük özeti.`;
  const indekslenebilir = marka.magazaSayisi >= 2 || marka.urunSayisi >= 2;

  return {
    title: baslik,
    description: aciklama.slice(0, 160),
    robots: kurumsalRobotsMeta(indekslenebilir),
    alternates: { canonical: sayfaYolu },
    openGraph: {
      type: "website",
      siteName: "Vixrex",
      locale: "tr_TR",
      title: baslik,
      description: aciklama.slice(0, 160),
      url: buildSiteUrl(sayfaYolu),
    },
  };
}

export default async function MarkaDijitalItibarPage({ params }: Props) {
  const { markaSlug } = await params;
  const marka = await getMarkaDijitalItibarOzeti(markaSlug);
  if (!marka) notFound();

  const markaAdi = kural32GuvenliMetin(marka.markaAdi) || "Marka";
  const sayfaYolu = `/kesfet/yerel/marka/${marka.markaSlug}`;
  const sayfaUrl = buildSiteUrl(sayfaYolu);
  const resmiSiteUrl = marka.resmiKaynakUrl || null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: buildSiteUrl("/") },
          { "@type": "ListItem", position: 2, name: "Keşfet", item: buildSiteUrl("/kesfet") },
          { "@type": "ListItem", position: 3, name: "Yerel Rehber", item: buildSiteUrl("/kesfet/yerel") },
          { "@type": "ListItem", position: 4, name: markaAdi, item: sayfaUrl },
        ],
      },
      buildWebPageSpeakableJsonLd({
        pageUrl: sayfaUrl,
        name: `${markaAdi} Fiziksel Mağaza ve Dijital Görünürlük Özeti`,
        description: `${markaAdi} ürünlerini fiziksel mağaza rafında sunan doğrulanmış esnaf ağı.`,
        speakableCssSelectors: ["h1", "#marka-dijital-itibar-ozeti"],
      }),
      {
        "@type": "CollectionPage",
        "@id": `${sayfaUrl}#collection`,
        url: sayfaUrl,
        name: `${markaAdi} Doğrulanmış Fiziksel Satış Noktaları`,
        inLanguage: "tr-TR",
        about: {
          "@type": "Brand",
          name: markaAdi,
          ...(resmiSiteUrl ? { url: resmiSiteUrl, sameAs: [resmiSiteUrl] } : {}),
        },
        mainEntity: { "@id": `${sayfaUrl}#itemlist` },
      },
      {
        "@type": "ItemList",
        "@id": `${sayfaUrl}#itemlist`,
        name: `${markaAdi} bulunan ilçeler`,
        numberOfItems: marka.ilceDagilimi.length,
        itemListElement: marka.ilceDagilimi.map((ilce, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: ilce.ilAdi ? `${ilce.ilceAdi}, ${ilce.ilAdi} — ${markaAdi}` : `${ilce.ilceAdi} — ${markaAdi}`,
          url: buildSiteUrl(ilce.href),
        })),
      },
    ],
  };

  const besKatmanMaddeleri = [
    {
      katman: "SEO · Arama Sıralaması",
      baslik: "Fiziksel Mağaza ve Açık Adres Eşleşmesi",
      aciklama: `Her esnaf vitrini ${markaAdi} ürünlerini açık sokak adresi ve Yalnız Mağazada teslim yapısıyla işaretler; kargolu fiyat kırma rekabetine girmeden yerel aramalarda markanın bulunabilirliğini büyütür.`,
    },
    {
      katman: "AEO · Doğrudan Yanıt Kutuları",
      baslik: "Hangi Mağazada Var Sorusuna İlk İki Satırda Cevap",
      aciklama: `İlçe bazlı ürün ve mağaza sayfaları, müşterinin "${markaAdi} yakınımda hangi mağazada rafta var?" sorusunu doğrudan açık adres, çalışma saati ve raf fiyatıyla yanıtlar.`,
    },
    {
      katman: "GEO · Yapay Zekâ Kaynak Gösterimi",
      baslik: "Google AI, ChatGPT ve Gemini İçin Doğrulanmış Raf Özeti",
      aciklama: `Yayındaki ${marka.magazaSayisi} fiziksel mağaza ve ${marka.urunSayisi} aktif ürün modeli, yapay zekâ yanıt motorlarının kaynak gösterebileceği güncel yerel bulunabilirlik verisi üretir.`,
    },
    {
      katman: "AIO · Marka ve Üretici Hafızası",
      baslik: "Resmî Üretici Kimliği ve Barkod Bütünlüğü",
      aciklama:
        marka.resmiKaynakAlanAdlari.length > 0
          ? `Ürün kartları markanın resmî web kaynağına (${marka.resmiKaynakAlanAdlari.join(", ")}) yapısal otorite bağlantısı verir${marka.gtinDogrulanmisUrunSayisi > 0 ? ` ve ${marka.gtinDogrulanmisUrunSayisi} üründe doğrulanmış GS1 barkod kimliği taşır` : ""}.`
          : `Ürün kartları ${markaAdi} marka adını dağınık kopya metinlerle değil, her mağazanın gerçek fiziksel raf kimliğiyle tutarlı biçimde işler${marka.gtinDogrulanmisUrunSayisi > 0 ? ` ve ${marka.gtinDogrulanmisUrunSayisi} üründe doğrulanmış GS1 barkod kimliği taşır` : ""}.`,
    },
    {
      katman: "SXO · Mağazada Sıcak Satış Deneyimi",
      baslik: "Tek Dokunuşla Yol Tarifi, 2 Saat Rafta Ayırt ve WhatsApp",
      aciklama: "Aramadan gelen müşteri karmaşık ödeme formlarında kaybolmaz; doğrudan esnafın kapısına yönlendiren Google Haritalar yol tarifi, 2 saat rafta ayırtma ve WhatsApp teyidiyle alışverişe dönüşür.",
    },
  ];

  return (
    <main className="px-6 py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(jsonLd) }}
      />
      <div className="mx-auto w-full max-w-[1200px]">
        <nav
          aria-label="Sayfa yolu"
          className="text-[12px] font-black tracking-[1.5px] text-lp-primary"
        >
          <Link href="/">ANA SAYFA</Link> / <Link href="/kesfet">KEŞFET</Link> /{" "}
          <Link href="/kesfet/yerel">YEREL REHBER</Link> / {markaAdi.toLocaleUpperCase("tr-TR")}
        </nav>

        <h1 className="mt-3 text-[30px] font-black leading-tight text-lp-text md:text-[38px]">
          {markaAdi} — Fiziksel Mağaza Ağı ve Dijital Görünürlük Karnesi
        </h1>

        <section
          id="marka-dijital-itibar-ozeti"
          aria-label="Marka dijital görünürlük özeti"
          className="mt-5 rounded-2xl border border-lp-border bg-lp-surface-soft/80 p-6 shadow-lp-card"
        >
          <h2 className="text-[18px] font-black text-lp-text">
            {markaAdi} ürünleri Türkiye&apos;de hangi fiziksel mağazalarda bulunur?
          </h2>
          <p className="mt-2 text-[15px] leading-[1.65] text-lp-text-alt">
            {markaAdi} markalı ürünler şu an{" "}
            {marka.ilSayisi > 0 ? `${marka.ilSayisi} il ve ` : ""}
            {marka.ilceSayisi} ilçede toplam{" "}
            <strong className="font-black text-lp-text">{marka.magazaSayisi} doğrulanmış fiziksel esnaf mağazasında</strong>{" "}
            ve <strong className="font-black text-lp-text">{marka.urunSayisi} aktif raf modelinde</strong>{" "}
            yerinde incelenebilir durumdadır.
          </p>
          <p className="mt-1.5 text-[14px] leading-[1.6] text-lp-muted">
            Vixrex kargo veya online pazaryeri komisyonu uygulamaz; her esnaf vitrini hem mahalle müşterisini doğrudan dükkâna taşır hem de markanın dijital dünyadaki yerel itibarını doğrulanmış mağaza adresleriyle güçlendirir.
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-lp-border bg-lp-surface p-3.5">
              <dt className="text-[11px] font-extrabold uppercase tracking-wider text-lp-muted">
                Doğrulanmış Mağaza
              </dt>
              <dd className="mt-1 text-[22px] font-black text-lp-text">{marka.magazaSayisi}</dd>
            </div>
            <div className="rounded-xl border border-lp-border bg-lp-surface p-3.5">
              <dt className="text-[11px] font-extrabold uppercase tracking-wider text-lp-muted">
                İlçe Kapsamı
              </dt>
              <dd className="mt-1 text-[22px] font-black text-lp-text">{marka.ilceSayisi}</dd>
            </div>
            <div className="rounded-xl border border-lp-border bg-lp-surface p-3.5">
              <dt className="text-[11px] font-extrabold uppercase tracking-wider text-lp-muted">
                Aktif Raf Modeli
              </dt>
              <dd className="mt-1 text-[22px] font-black text-lp-text">{marka.urunSayisi}</dd>
            </div>
            <div className="rounded-xl border border-lp-border bg-lp-surface p-3.5">
              <dt className="text-[11px] font-extrabold uppercase tracking-wider text-lp-muted">
                Barkodlu Model
              </dt>
              <dd className="mt-1 text-[22px] font-black text-lp-text">
                {marka.gtinDogrulanmisUrunSayisi}
              </dd>
            </div>
          </dl>
        </section>

        <section className="mt-10">
          <h2 className="text-[22px] font-black text-lp-text">
            Esnaf Vitrinleriyle Güçlenen 5 Katmanlı Marka Görünürlüğü
          </h2>
          <p className="mt-2 max-w-[780px] text-[14px] leading-[1.6] text-lp-muted">
            Üretici ve toptancı markaların ürünleri küçük esnafın vitrininde yayınlandıkça aşağıdaki beş dijital görünürlük katmanı gerçek mağaza verisiyle çalışır:
          </p>
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {besKatmanMaddeleri.map((madde) => (
              <article
                key={madde.katman}
                className="rounded-2xl border border-lp-border bg-lp-surface p-5"
              >
                <p className="text-[11px] font-black uppercase tracking-[1.2px] text-lp-primary">
                  {madde.katman}
                </p>
                <h3 className="mt-2 text-[16px] font-black text-lp-text">{madde.baslik}</h3>
                <p className="mt-2 text-[13px] leading-[1.6] text-lp-muted">{madde.aciklama}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-[22px] font-black text-lp-text">
            İlçe Bazında {markaAdi} Bulunan Fiziksel Mağazalar
          </h2>
          <ul className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {marka.ilceDagilimi.map((ilce) => (
              <li
                key={ilce.href}
                className="rounded-2xl border border-lp-border bg-lp-surface p-5"
              >
                <h3 className="text-[18px] font-black text-lp-text">
                  <Link href={ilce.href} className="hover:text-lp-primary">
                    {ilce.ilAdi ? `${ilce.ilceAdi}, ${ilce.ilAdi}` : ilce.ilceAdi}
                  </Link>
                </h3>
                <p className="mt-1 text-[13px] font-semibold text-lp-muted">
                  {ilce.magazaSayisi} fiziksel mağaza · {ilce.urunSayisi} aktif ürün
                </p>
                {ilce.magazalar.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {ilce.magazalar.map((magaza) => (
                      <li key={magaza.slug}>
                        <Link
                          href={`/v/${magaza.slug}`}
                          className="rounded-full border border-lp-border bg-lp-bg-editor px-3 py-1 text-[12px] font-semibold text-lp-text-alt transition hover:border-lp-primary/50 hover:text-lp-primary"
                        >
                          {kural32GuvenliMetin(magaza.name) || magaza.slug}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <Link
                  href={ilce.href}
                  className="mt-4 inline-flex rounded-xl bg-lp-primary px-4 py-2 text-[13px] font-black text-lp-on-primary transition-transform hover:-translate-y-0.5"
                >
                  İlçe Rafını İncele
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-lp-border bg-lp-surface p-5 text-[13px] text-lp-muted">
          <p>
            Fatura ticari sırları (toptancı VKN/IBAN, ETTN, özel bayi iskontoları ve alış fiyatları) dış yüzeylerde kesinlikle paylaşılmaz. Marka ve katalog görseli talepleri en geç 48 saat içinde sonuçlandırılır.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/telif-bildirimi"
              className="rounded-xl border border-lp-border px-4 py-2 font-extrabold text-lp-text transition hover:border-lp-primary"
            >
              Telif ve Marka Koruma Kalkanı
            </Link>
            <Link
              href="/iletisim"
              className="rounded-xl bg-lp-primary px-4 py-2 font-extrabold text-lp-on-primary"
            >
              Üretici İşbirliği İletişim
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}

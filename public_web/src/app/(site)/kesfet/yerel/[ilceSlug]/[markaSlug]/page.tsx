import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { buildSiteUrl } from "@/lib/siteUrl";
import {
  kural32GizliMetinMi,
  kural32TemizKonumMetni,
  tutarYazisi,
} from "@/lib/productCardPresentation";
import { kural32MetinTemizle } from "@/lib/kural32Metin";
import { buildFaqPageJsonLd, buildWebPageSpeakableJsonLd, buildYerelMarkaAeoFaqItems } from "@/lib/seoAeoFaq";

export const revalidate = 900;

interface StoreRow {
  id: string;
  slug: string;
  name: string;
  district_name: string | null;
  province_name: string | null;
  neighborhood_name: string | null;
  address: string | null;
  kategori: string | null;
  is_demo?: boolean | null;
}

interface ProductRow {
  id: string;
  store_id: string;
  slug: string;
  name: string;
  brand: string | null;
  price_amount: number | null;
  currency: string | null;
  stock_status: string | null;
  stock_quantity: number | null;
  source_type: string | null;
  fatura_kanit: unknown;
  description: string | null;
  image_urls: string[] | null;
}

interface YerelMarkaVerisi {
  ilceAdi: string;
  ilAdi: string;
  markaAdi: string;
  vitrinler: Array<StoreRow & { urunler: ProductRow[] }>;
  toplamUrun: number;
}

function ilkUrunGorseli(imageUrls: string[] | null): string | null {
  if (!Array.isArray(imageUrls)) return null;
  const gecerli = imageUrls.find(
    (url): url is string => typeof url === "string" && url.trim().length > 0,
  );
  return gecerli ? gecerli.trim() : null;
}

function urunStoktaMi(urun: ProductRow): boolean {
  if (urun.stock_quantity !== null && urun.stock_quantity !== undefined) {
    return Number(urun.stock_quantity) > 0;
  }
  const status = String(urun.stock_status || "")
    .trim()
    .toLocaleLowerCase("tr-TR");
  if (!status) return true;
  return ![
    "tükendi",
    "tukendi",
    "stokta yok",
    "mevcut değil",
    "mevcut degil",
    "out_of_stock",
    "out of stock",
    "unavailable",
  ].some((token) => status.includes(token));
}

function dogrulanmisUrunMu(urun: ProductRow): boolean {
  if (!String(urun.brand || "").trim()) return false;
  if (urun.source_type === "invoice") return true;
  return Boolean(urun.fatura_kanit);
}

function guvenliKural32Metin(deger: unknown, yedek = ""): string {
  if (typeof deger !== "string") return yedek;
  const piiTemiz = kural32MetinTemizle(deger)
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "")
    .replace(/(?:\+?90[\s.-]*)?(?:\(\s*0?\d{3}\s*\)|0?\d{3})[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!piiTemiz || kural32GizliMetinMi(piiTemiz)) {
    return yedek;
  }
  return piiTemiz;
}

function guvenliKural32Konum(deger: unknown, yedek = ""): string {
  const konum = kural32TemizKonumMetni(deger);
  if (!konum) return yedek;
  return guvenliKural32Metin(konum, yedek);
}

async function _yerelMarkaVerisiGetir(
  ilceSlug: string,
  markaSlug: string,
): Promise<YerelMarkaVerisi | null> {
  const { data: storeRows, error: storeError } = await supabase
    .from("stores")
    .select(
      "id, slug, name, district_name, province_name, neighborhood_name, address, kategori, is_demo",
    )
    .eq("is_published", true)
    .eq("is_demo", false);

  if (storeError) {
    throw new Error(`yerel-marka stores query failed: ${storeError.message}`);
  }

  const eslesenVitrinler = ((storeRows || []) as StoreRow[]).filter(
    (s) =>
      s.is_demo !== true &&
      !isTestOrDenemeStore(s) &&
      s.district_name &&
      turkceSeoSlug(s.district_name) === ilceSlug,
  );

  if (eslesenVitrinler.length === 0) {
    return null;
  }

  const storeIds = eslesenVitrinler.map((s) => s.id);
  const { data: productRows, error: productError } = await supabase
    .from("products")
    .select(
      "id, store_id, slug, name, brand, price_amount, currency, stock_status, stock_quantity, source_type, fatura_kanit, description, image_urls",
    )
    .in("store_id", storeIds)
    .eq("is_active", true)
    .eq("is_visible", true)
    .order("sort_order", { ascending: true });

  if (productError) {
    throw new Error(`yerel-marka products query failed: ${productError.message}`);
  }

  const urunHaritasi = new Map<string, ProductRow[]>();
  for (const urun of (productRows || []) as ProductRow[]) {
    const liste = urunHaritasi.get(urun.store_id) || [];
    liste.push(urun);
    urunHaritasi.set(urun.store_id, liste);
  }

  const vitrinler = eslesenVitrinler
    .map((v) => {
      const magazaUrunleri = urunHaritasi.get(v.id) || [];
      const raf = vitrinMarkaRafiniCikar(magazaUrunleri);
      if (!raf.some((m) => m.markaSlug === markaSlug)) {
        return { ...v, urunler: [] as ProductRow[] };
      }
      const kanitliVar = magazaUrunleri.some(dogrulanmisUrunMu);
      const seciliUrunler = magazaUrunleri.filter((p) => {
        if (!p.brand || turkceSeoSlug(p.brand) !== markaSlug) return false;
        return !kanitliVar || dogrulanmisUrunMu(p);
      });
      return {
        ...v,
        urunler: seciliUrunler,
      };
    })
    .filter((v) => v.urunler.length > 0);

  if (vitrinler.length === 0) {
    return null;
  }

  const tumSeciliUrunler = vitrinler.flatMap((v) => v.urunler);
  const ilceAdi = guvenliKural32Konum(vitrinler[0].district_name, ilceSlug);
  const ilAdi = guvenliKural32Konum(vitrinler[0].province_name, "");
  const markaAdi = guvenliKural32Metin(tumSeciliUrunler[0]?.brand, markaSlug);

  return {
    ilceAdi,
    ilAdi,
    markaAdi,
    vitrinler,
    toplamUrun: tumSeciliUrunler.length,
  };
}

function yerelMarkaVerisiGetir(
  ilceSlug: string,
  markaSlug: string,
): Promise<YerelMarkaVerisi | null> {
  return unstable_cache(
    () => _yerelMarkaVerisiGetir(ilceSlug, markaSlug),
    ["yerel-marka", ilceSlug, markaSlug],
    {
      tags: ["kesfet", "yerel-marka", `yerel-marka-${ilceSlug}-${markaSlug}`],
      revalidate: 900,
    },
  )();
}

type Props = { params: Promise<{ ilceSlug: string; markaSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ilceSlug, markaSlug } = await params;
  const veri = await yerelMarkaVerisiGetir(ilceSlug, markaSlug);
  if (!veri) {
    return { title: "Yerel Marka Rehberi Bulunamadı" };
  }

  const konum = veri.ilAdi ? `${veri.ilceAdi}, ${veri.ilAdi}` : veri.ilceAdi;
  const baslik = `${veri.ilceAdi} ${veri.markaAdi} Satış Noktaları ve Mağaza Stokları`;
  const aciklama = `${konum} bölgesindeki gerçek esnaf vitrinlerinde bulunan ${veri.markaAdi} ürünleri (${veri.toplamUrun} ürün, ${veri.vitrinler.length} mağaza).`;
  const yol = `/kesfet/yerel/${ilceSlug}/${markaSlug}`;
  const sayfaUrl = buildSiteUrl(yol);
  const gorselUrl = buildSiteUrl("/icon-512.png");
  const inceSayfaMi = veri.vitrinler.length <= 1 && veri.toplamUrun <= 1;

  return {
    title: baslik,
    description: aciklama,
    robots: { index: !inceSayfaMi, follow: true },
    alternates: { canonical: yol },
    openGraph: {
      type: "website",
      siteName: "Vixrex",
      locale: "tr_TR",
      title: baslik,
      description: aciklama,
      url: sayfaUrl,
      images: [{ url: gorselUrl, width: 512, height: 512, alt: baslik }],
    },
    twitter: {
      card: "summary",
      title: baslik,
      description: aciklama,
      images: [gorselUrl],
    },
  };
}

export default async function YerelMarkaPage({ params }: Props) {
  const { ilceSlug, markaSlug } = await params;
  const veri = await yerelMarkaVerisiGetir(ilceSlug, markaSlug);
  if (!veri) {
    notFound();
  }

  const konum = veri.ilAdi ? `${veri.ilceAdi}, ${veri.ilAdi}` : veri.ilceAdi;
  const yol = `/kesfet/yerel/${ilceSlug}/${markaSlug}`;
  const sayfaUrl = buildSiteUrl(yol);
  const sayfaBasligi = `${veri.ilceAdi} ${veri.markaAdi} Mağazaları ve Ürünleri`;

  const listeOgeleri = veri.vitrinler.flatMap((vitrin) =>
    vitrin.urunler.map((urun) => ({
      vitrin,
      urun,
    })),
  );

  const magazaAdlari = veri.vitrinler.map((v) => guvenliKural32Metin(v.name, "Mağaza"));
  const fiyatlar = listeOgeleri
    .map((oge) => oge.urun.price_amount)
    .filter((fiyat): fiyat is number => typeof fiyat === "number" && Number.isFinite(fiyat) && fiyat > 0);
  const minFiyat = fiyatlar.length > 0 ? Math.min(...fiyatlar) : null;
  const maxFiyat = fiyatlar.length > 0 ? Math.max(...fiyatlar) : null;
  const faqItems = buildYerelMarkaAeoFaqItems({
    ilceAdi: veri.ilceAdi,
    markaAdi: veri.markaAdi,
    magazaAdlari,
    toplamUrun: veri.toplamUrun,
    minFiyatText: minFiyat != null ? tutarYazisi(minFiyat) : null,
    maxFiyatText: maxFiyat != null ? tutarYazisi(maxFiyat) : null,
  });

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Ana Sayfa",
            item: buildSiteUrl("/"),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Keşfet",
            item: buildSiteUrl("/kesfet"),
          },
          {
            "@type": "ListItem",
            position: 3,
            name: `${veri.ilceAdi} ${veri.markaAdi}`,
            item: sayfaUrl,
          },
        ],
      },
      buildWebPageSpeakableJsonLd({
        pageUrl: sayfaUrl,
        name: sayfaBasligi,
        description: `${konum} bölgesindeki ${veri.markaAdi} mağaza ve ürün listesi.`,
        speakableCssSelectors: ["h1", "#yerel-hizli-cevaplar"],
      }),
      {
        "@type": "CollectionPage",
        "@id": `${sayfaUrl}#collection`,
        url: sayfaUrl,
        name: sayfaBasligi,
        inLanguage: "tr-TR",
        about: {
          "@type": "Brand",
          name: veri.markaAdi,
        },
        spatialCoverage: {
          "@type": "AdministrativeArea",
          name: konum,
        },
        mainEntity: {
          "@id": `${sayfaUrl}#itemlist`,
        },
      },
      {
        "@type": "ItemList",
        "@id": `${sayfaUrl}#itemlist`,
        name: `${veri.ilceAdi} ${veri.markaAdi} Mağaza Ürünleri`,
        url: sayfaUrl,
        numberOfItems: listeOgeleri.length,
        itemListElement: listeOgeleri.map((oge, index) => {
          const gorsel = ilkUrunGorseli(oge.urun.image_urls);
          const urunUrl = buildSiteUrl(`/v/${oge.vitrin.slug}/urun/${oge.urun.slug}`);
          const fiyat = Number(oge.urun.price_amount);
          const temizUrunAdi = guvenliKural32Metin(oge.urun.name, "Ürün");
          const temizAdres = guvenliKural32Konum(oge.vitrin.address, "");
          const temizIlce = guvenliKural32Konum(oge.vitrin.district_name, veri.ilceAdi);
          const temizIl = guvenliKural32Konum(oge.vitrin.province_name, veri.ilAdi);
          const temizVitrinAdi = guvenliKural32Metin(oge.vitrin.name, "Mağaza");

          return {
            "@type": "ListItem",
            position: index + 1,
            url: urunUrl,
            name: temizUrunAdi,
            ...(gorsel ? { image: gorsel } : {}),
            item: {
              "@type": "Product",
              name: temizUrunAdi,
              url: urunUrl,
              brand: {
                "@type": "Brand",
                name: veri.markaAdi,
              },
              ...(gorsel ? { image: gorsel } : {}),
              ...(Number.isFinite(fiyat) && fiyat > 0
                ? {
                    offers: {
                      "@type": "Offer",
                      priceCurrency: oge.urun.currency?.trim() || "TRY",
                      price: String(fiyat),
                      availability: urunStoktaMi(oge.urun)
                        ? "https://schema.org/InStock"
                        : "https://schema.org/OutOfStock",
                      availableAtOrFrom: {
                        "@type": "Store",
                        name: temizVitrinAdi,
                        url: buildSiteUrl(`/v/${oge.vitrin.slug}`),
                        ...(temizAdres
                          ? {
                              address: {
                                "@type": "PostalAddress",
                                streetAddress: temizAdres,
                                addressLocality: temizIlce,
                                ...(temizIl ? { addressRegion: temizIl } : {}),
                                addressCountry: "TR",
                              },
                            }
                          : {}),
                      },
                    },
                  }
                : {}),
            },
          };
        }),
      },
      ...(faqItems.length > 0
        ? [
            buildFaqPageJsonLd({
              pageUrl: sayfaUrl,
              pageName: sayfaBasligi,
              items: faqItems,
            }),
          ]
        : []),
    ],
  };

  return (
    <main className="px-6 py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdHtml(jsonLd) }}
      />
      <div className="mx-auto w-full max-w-[1200px]">
        <p className="text-[12px] font-black tracking-[1.5px] text-lp-primary">
          <Link href="/kesfet">KEŞFET</Link> / {veri.ilceAdi.toUpperCase()}
        </p>
        <h1 className="mt-3 text-[32px] font-black leading-tight text-lp-text md:text-[38px]">
          {sayfaBasligi}
        </h1>
        <aside
          aria-label="Yerel stok özeti"
          className="mt-5 rounded-2xl border border-lp-border bg-lp-surface-soft/80 p-5 shadow-lp-card"
        >
          <p className="text-[12px] font-black uppercase tracking-[1.2px] text-lp-secondary">
            Yerel Stok Özeti
          </p>
          <p className="mt-2 text-[15px] leading-[1.6] text-lp-text-alt">
            {konum} bölgesinde {veri.markaAdi} ürünleri şu an {veri.vitrinler.length}{" "}
            fiziksel esnaf mağazasında toplam {veri.toplamUrun} aktif modelle
            doğrudan mağaza rafında sunulmaktadır.{" "}
            {magazaAdlari.length > 0
              ? `Stoğu bulunan mağazalar: ${magazaAdlari.join(", ")}. `
              : ""}
            Ürünleri dükkânda yerinde inceleyip teslim alabilir veya mağaza sayfasından
            2 saatliğine rafta ayırtabilirsiniz.
          </p>
        </aside>
        {faqItems.length > 0 ? (
          <section id="yerel-hizli-cevaplar" className="mt-8 rounded-2xl border border-lp-border bg-lp-surface p-5">
            <p className="text-[12px] font-black uppercase tracking-[1.2px] text-lp-secondary">
              Hızlı Cevaplar
            </p>
            <div className="mt-4 space-y-3">
              {faqItems.map((item) => (
                <details key={item.question} className="group rounded-xl border border-lp-border/80 bg-lp-surface-soft/60 px-4 py-1">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 text-sm font-black text-lp-text marker:content-none">
                    {item.question}
                    <span className="text-lg text-lp-primary transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                  </summary>
                  <div className="border-t border-lp-border pb-4 pt-3 text-sm font-medium leading-7 text-lp-muted">
                    <p>{item.answer}</p>
                  </div>
                </details>
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-10 space-y-8">
          {veri.vitrinler.map((vitrin) => {
            const vitrinAdi = guvenliKural32Metin(vitrin.name, "Mağaza");
            const temizMahalle = guvenliKural32Konum(vitrin.neighborhood_name, "");
            const temizIlce = guvenliKural32Konum(vitrin.district_name, "");
            const temizIl = guvenliKural32Konum(vitrin.province_name, "");
            const temizAdres = guvenliKural32Konum(vitrin.address, "");
            const temizKategori = guvenliKural32Metin(vitrin.kategori, "");
            const vitrinKonum = [temizMahalle, temizIlce, temizIl]
              .filter(Boolean)
              .join(", ");

            return (
              <div
                key={vitrin.id}
                className="rounded-2xl border border-lp-border bg-lp-surface p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-[22px] font-black text-lp-text">
                      <Link
                        href={`/v/${vitrin.slug}`}
                        className="hover:text-lp-primary"
                      >
                        {vitrinAdi}
                      </Link>
                    </h2>
                    <p className="mt-1 text-[14px] font-semibold text-lp-muted">
                      {vitrinKonum || temizAdres || veri.ilceAdi}
                      {temizKategori ? ` · ${temizKategori}` : ""}
                    </p>
                  </div>
                  <Link
                    href={`/v/${vitrin.slug}`}
                    className="inline-flex rounded-xl bg-lp-primary px-4 py-2.5 text-[13px] font-black text-lp-on-primary transition-transform hover:-translate-y-0.5"
                  >
                    Vitrini İncele
                  </Link>
                </div>

                <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {vitrin.urunler.map((urun) => {
                    const gorsel = ilkUrunGorseli(urun.image_urls);
                    const urunAdi = guvenliKural32Metin(urun.name, "Ürün");
                    const urunAciklama = guvenliKural32Metin(urun.description, "");
                    const urunMarka = guvenliKural32Metin(urun.brand, veri.markaAdi);
                    return (
                      <li
                        key={urun.id}
                        className="rounded-xl border border-lp-border/80 bg-lp-surface p-4"
                      >
                        {gorsel ? (
                          <Link
                            href={`/v/${vitrin.slug}/urun/${urun.slug}`}
                            className="mb-3 block overflow-hidden rounded-lg"
                          >
                            <img
                              src={gorsel}
                              alt={urunAdi}
                              loading="lazy"
                              className="h-40 w-full object-cover"
                            />
                          </Link>
                        ) : null}
                        <Link
                          href={`/v/${vitrin.slug}/urun/${urun.slug}`}
                          className="block font-bold text-lp-text hover:text-lp-primary"
                        >
                          {urunAdi}
                        </Link>
                        {urunAciklama ? (
                          <p className="mt-1.5 line-clamp-2 text-[13px] text-lp-muted">
                            {urunAciklama}
                          </p>
                        ) : null}
                        <div className="mt-3 flex items-center justify-between text-[13px]">
                          <span className="font-semibold text-lp-muted">
                            {urunMarka}
                          </span>
                          {typeof urun.price_amount === "number" &&
                          Number.isFinite(urun.price_amount) &&
                          urun.price_amount > 0 ? (
                            <span className="font-black text-lp-text">
                              {tutarYazisi(urun.price_amount)}
                            </span>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}

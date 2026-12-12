import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { turkceSeoSlug } from "@/lib/otomatikYerelSeo";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { safeJsonLdHtml } from "@/lib/jsonLd";
import { buildSiteUrl } from "@/lib/siteUrl";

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
}

interface ProductRow {
  id: string;
  store_id: string;
  slug: string;
  name: string;
  brand: string | null;
  price_amount: number | null;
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

async function yerelMarkaVerisiGetir(
  ilceSlug: string,
  markaSlug: string,
): Promise<YerelMarkaVerisi | null> {
  const { data: storeRows } = await supabase
    .from("stores")
    .select(
      "id, slug, name, district_name, province_name, neighborhood_name, address, kategori",
    )
    .eq("is_published", true)
    .eq("is_demo", false);

  const eslesenVitrinler = ((storeRows || []) as StoreRow[]).filter(
    (s) =>
      !isTestOrDenemeStore(s) &&
      s.district_name &&
      turkceSeoSlug(s.district_name) === ilceSlug,
  );

  if (eslesenVitrinler.length === 0) {
    return null;
  }

  const storeIds = eslesenVitrinler.map((s) => s.id);
  const { data: productRows } = await supabase
    .from("products")
    .select("id, store_id, slug, name, brand, price_amount, description, image_urls")
    .in("store_id", storeIds)
    .eq("is_active", true)
    .eq("is_visible", true)
    .order("sort_order", { ascending: true });

  const eslesenUrunler = ((productRows || []) as ProductRow[]).filter(
    (p) => p.brand && turkceSeoSlug(p.brand) === markaSlug,
  );

  if (eslesenUrunler.length === 0) {
    return null;
  }

  const urunHaritasi = new Map<string, ProductRow[]>();
  for (const urun of eslesenUrunler) {
    const liste = urunHaritasi.get(urun.store_id) || [];
    liste.push(urun);
    urunHaritasi.set(urun.store_id, liste);
  }

  const vitrinler = eslesenVitrinler
    .map((v) => ({
      ...v,
      urunler: urunHaritasi.get(v.id) || [],
    }))
    .filter((v) => v.urunler.length > 0);

  if (vitrinler.length === 0) {
    return null;
  }

  const ilceAdi = vitrinler[0].district_name?.trim() || ilceSlug;
  const ilAdi = vitrinler[0].province_name?.trim() || "";
  const markaAdi = eslesenUrunler[0].brand?.trim() || markaSlug;

  return {
    ilceAdi,
    ilAdi,
    markaAdi,
    vitrinler,
    toplamUrun: eslesenUrunler.length,
  };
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

  return {
    title: baslik,
    description: aciklama,
    alternates: { canonical: yol },
    openGraph: {
      type: "website",
      siteName: "Vixrex",
      locale: "tr_TR",
      title: baslik,
      description: aciklama,
      url: yol,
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
  const sayfaUrl = buildSiteUrl(`/kesfet/yerel/${ilceSlug}/${markaSlug}`);

  const listeOgeleri = veri.vitrinler.flatMap((vitrin) =>
    vitrin.urunler.map((urun) => ({
      vitrinSlug: vitrin.slug,
      urun,
    })),
  );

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
      {
        "@type": "ItemList",
        name: `${veri.ilceAdi} ${veri.markaAdi} Mağaza Ürünleri`,
        url: sayfaUrl,
        numberOfItems: listeOgeleri.length,
        itemListElement: listeOgeleri.map((oge, index) => {
          const gorsel = ilkUrunGorseli(oge.urun.image_urls);
          return {
            "@type": "ListItem",
            position: index + 1,
            url: buildSiteUrl(`/v/${oge.vitrinSlug}/urun/${oge.urun.slug}`),
            name: oge.urun.name,
            ...(gorsel ? { image: gorsel } : {}),
          };
        }),
      },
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
          {veri.ilceAdi} {veri.markaAdi} Mağazaları ve Ürünleri
        </h1>
        <p className="mt-3 max-w-[720px] text-[16px] leading-[1.5] text-lp-text-alt">
          {konum} bölgesindeki {veri.vitrinler.length} esnaf vitrininde toplam{" "}
          {veri.toplamUrun} aktif {veri.markaAdi} ürünü doğrudan mağaza
          stoğunda yer alıyor.
        </p>

        <section className="mt-10 space-y-8">
          {veri.vitrinler.map((vitrin) => {
            const vitrinKonum = [
              vitrin.neighborhood_name?.trim(),
              vitrin.district_name?.trim(),
              vitrin.province_name?.trim(),
            ]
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
                        {vitrin.name}
                      </Link>
                    </h2>
                    <p className="mt-1 text-[14px] font-semibold text-lp-muted">
                      {vitrinKonum || vitrin.address || veri.ilceAdi}
                      {vitrin.kategori ? ` · ${vitrin.kategori}` : ""}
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
                              alt={urun.name}
                              loading="lazy"
                              className="h-40 w-full object-cover"
                            />
                          </Link>
                        ) : null}
                        <Link
                          href={`/v/${vitrin.slug}/urun/${urun.slug}`}
                          className="block font-bold text-lp-text hover:text-lp-primary"
                        >
                          {urun.name}
                        </Link>
                        {urun.description ? (
                          <p className="mt-1.5 line-clamp-2 text-[13px] text-lp-muted">
                            {urun.description}
                          </p>
                        ) : null}
                        <div className="mt-3 flex items-center justify-between text-[13px]">
                          <span className="font-semibold text-lp-muted">
                            {urun.brand || veri.markaAdi}
                          </span>
                          {typeof urun.price_amount === "number" ? (
                            <span className="font-black text-lp-text">
                              {urun.price_amount.toLocaleString("tr-TR")} TL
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

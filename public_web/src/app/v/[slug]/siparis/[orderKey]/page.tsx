import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildSiteUrl } from "@/lib/siteUrl";
import { getVitrinSiparisOzeti } from "@/lib/vitrinSiparisOzet";
import { tutarYazisi } from "@/lib/productCardPresentation";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string; orderKey: string }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { slug, orderKey } = await props.params;
  const order = await getVitrinSiparisOzeti(slug, orderKey);

  if (!order) {
    return {
      title: "Rafta Ayırtma Özeti | Vixrex",
      robots: { index: false, follow: false },
    };
  }

  const amountPart =
    order.totalAmount != null ? ` · ${tutarYazisi(order.totalAmount)}` : "";
  const title = `Ayırtma Özeti #${order.shortCode} — ${order.store.name} | Vixrex`;
  const description = `${order.totalQuantity} ürün${amountPart}. Mağazada yerinde incelemek üzere ayrılan ürünlerin fotoğrafları ve detayları.`;
  const canonicalPath = `/v/${order.store.slug}/siparis/${order.orderKey}`;
  const ogImageUrl = buildSiteUrl(`${canonicalPath}/opengraph-image`);

  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      url: buildSiteUrl(canonicalPath),
      siteName: "Vixrex",
      locale: "tr_TR",
      type: "website",
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function SiparisOzetPage(props: PageProps) {
  const { slug, orderKey } = await props.params;
  const order = await getVitrinSiparisOzeti(slug, orderKey);

  if (!order) {
    notFound();
  }

  const tarihMetni = new Date(order.createdAt).toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <main className="min-h-screen bg-[#F4F5F8] px-4 py-8 text-[#182028] sm:px-6">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold tracking-widest text-[#147DFF] uppercase">
                Rafta Ayırtma Özeti (2 Saat)
              </p>
              <h1 className="mt-1 text-2xl font-black text-slate-900">
                {order.store.name}
              </h1>
            </div>
            <div className="rounded-2xl bg-slate-100 px-4 py-2 text-right">
              <p className="text-xs font-bold text-slate-500">Ayırtma Kodu</p>
              <p className="text-base font-black text-slate-900">#{order.shortCode}</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-sm font-semibold text-slate-600">
            <span>Tarih: {tarihMetni}</span>
            <span>Toplam adet: {order.totalQuantity}</span>
            {order.totalAmount != null ? (
              <span className="font-black text-[#147DFF]">
                Toplam: {tutarYazisi(order.totalAmount)}
              </span>
            ) : null}
          </div>
        </header>

        <section className="space-y-3" aria-label="Ayrılan ürünler">
          {order.items.map((item, idx) => {
            const productHref = item.product_slug
              ? `/v/${order.store.slug}/urun/${item.product_slug}`
              : `/v/${order.store.slug}`;
            const lineTotal =
              item.unit_price != null ? item.unit_price * item.quantity : null;

            return (
              <article
                key={`${item.product_slug || item.name}-${idx}`}
                className="flex gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <Link
                  href={productHref}
                  className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-1"
                >
                  {item.image_url ? (
                    <Image
                      src={item.image_url}
                      alt={item.name}
                      width={96}
                      height={96}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs font-extrabold text-[#147DFF]">VIXREX</span>
                  )}
                </Link>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={productHref}
                      className="text-base font-extrabold text-slate-900 hover:text-[#147DFF]"
                    >
                      {item.name}
                    </Link>
                    <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-black text-[#147DFF]">
                      {item.quantity} adet
                    </span>
                  </div>

                  {item.variant ? (
                    <p className="mt-1 text-xs font-semibold text-slate-500">
                      Seçenek: {item.variant}
                    </p>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-bold text-slate-700">
                      {item.unit_price != null ? (
                        <>
                          Birim: {tutarYazisi(item.unit_price)}
                          {lineTotal != null && item.quantity > 1 ? (
                            <span className="ml-2 font-black text-slate-900">
                              (Toplam: {tutarYazisi(lineTotal)})
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-slate-500">Fiyat işletmeden teyit edilecek</span>
                      )}
                    </div>
                    <Link
                      href={productHref}
                      className="text-xs font-bold text-[#147DFF] underline-offset-2 hover:underline"
                    >
                      Ürünü aç →
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </section>

        <footer className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 text-xs text-slate-600 shadow-sm">
          <p className="font-semibold">
            Bu özet yalnızca mağazada yerinde incelemek üzere ayrılan ürünlerin bilgilendirme kaydıdır; internetten mesafeli satış sözleşmesi veya online sipariş değildir. Satın alma ve ödeme yalnızca mağazada yüz yüze gerçekleşir.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/v/${order.store.slug}`}
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#147DFF] px-5 text-sm font-extrabold text-white hover:bg-blue-600"
            >
              Vitrini aç
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}

"use client";

import {
  birimFiyatBilgisi,
  eskiFiyatYazisi,
  indirimOrani,
  tutarYazisi,
} from "@/lib/productCardPresentation";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { TrackedWhatsAppLink } from "@/components/TrackedWhatsAppLink";
import ProductCommercePanel from "@/components/ProductCommercePanel";
import {
  ProductInfoBody,
  productImageAlt,
  productLocationLabel,
  productMapsUrl,
} from "@/components/ProductSurfaceShared";
import type { RichProductItem } from "@/lib/richProductItem";
import { MAX_PRODUCT_IMAGES } from "@/lib/productImagePolicy";
import {
  buildVariantOptionGroups,
  findMatchingVariant,
  nextSelectedVariantOptions,
  productVariantsForTemplate,
  resolveInitialVariantOptions,
  resolveVariantSelectionPrompt,
  variantIsInStock,
  variantOptionCanBeSelected,
  type ProductQuickFact,
} from "@/lib/productCardPresentation";
import { normalizeProductMetadata } from "@/lib/productRichData";
import { buildSiteUrl } from "@/lib/siteUrl";
import { vitrinGorunum } from "@/lib/vitrinGorunum";

export { formatVariantPrice, stockTone } from "@/components/ProductSurfaceShared";

interface ProductDetailExperienceProps {
  product: RichProductItem;
  images: string[];
  storeName: string;
  storeSlug: string;
  storeUrl: string;
  productSlug: string;
  detailFacts: ProductQuickFact[];
  whatsappUrl?: string | null;
  instagramUrl?: string | null;
  sourceUrl?: string | null;
  storeAddress?: string | null;
  storeDistrictName?: string | null;
  storeNeighborhoodName?: string | null;
  storeProvinceName?: string | null;
  storeMapsUrl?: string | null;
  isOwner?: boolean;
  initialVariantId?: string | null;
}

export function whatsappWithVariantSelection(
  url: string | null,
  selectedVariantText: string,
): string | null {
  if (!url || !selectedVariantText) return url;
  try {
    const parsed = new URL(url);
    const current = parsed.searchParams.get("text") || "";
    parsed.searchParams.set(
      "text",
      `${current}${current ? "\n" : ""}Seçenek: ${selectedVariantText}`,
    );
    return parsed.toString();
  } catch {
    return url;
  }
}

export default function ProductDetailExperience({
  product,
  images,
  storeName,
  storeSlug,
  storeUrl,
  productSlug,
  detailFacts,
  whatsappUrl = null,
  instagramUrl = null,
  sourceUrl = null,
  storeAddress = null,
  storeDistrictName = null,
  storeNeighborhoodName = null,
  storeProvinceName = null,
  storeMapsUrl = null,
  isOwner = false,
  initialVariantId = null,
}: ProductDetailExperienceProps) {
  void isOwner;
  const metadata = useMemo(() => normalizeProductMetadata(product.metadata), [product.metadata]);
  const isService = metadata.itemKind === "service";
  const variants = useMemo(
    () => productVariantsForTemplate(product.variants, metadata.templateKey, metadata.lunaInvoice),
    [product.variants, metadata.templateKey, metadata.lunaInvoice],
  );
  const groups = useMemo(
    () => buildVariantOptionGroups(product.variants, metadata.templateKey, metadata.lunaInvoice),
    [product.variants, metadata.templateKey, metadata.lunaInvoice],
  );
  const variantKeys = useMemo(
    () => new Set(groups.map((group) => group.key)),
    [groups],
  );
  const groupIndexByKey = useMemo(
    () => new Map(groups.map((group, index) => [group.key, index])),
    [groups],
  );
  const resetKey = `${product.id || productSlug}:${initialVariantId ?? ""}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>(() =>
    resolveInitialVariantOptions(variants, initialVariantId),
  );
  const [variantWarningRequested, setVariantWarningRequested] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    setSelectedOptions(resolveInitialVariantOptions(variants, initialVariantId));
    setVariantWarningRequested(false);
    setImageIndex(0);
  }
  const selectedVariant = useMemo(
    () => findMatchingVariant(product.variants, selectedOptions, metadata.templateKey, metadata.lunaInvoice),
    [product.variants, selectedOptions, metadata.templateKey, metadata.lunaInvoice],
  );
  const requiresVariantSelection = !isService && variants.length > 1 && !selectedVariant;
  const variantPromptText = resolveVariantSelectionPrompt(groups, selectedOptions);
  const variantSelectionAlert =
    requiresVariantSelection && variantWarningRequested ? variantPromptText : null;
  const triggerVariantSelectionWarning = () => {
    setVariantWarningRequested(true);
    if (typeof document !== "undefined") {
      document
        .getElementById("detail-variant-selector")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };
  const gallery = useMemo(
    () =>
      Array.from(new Set([...(selectedVariant?.imageUrls || []), ...images])).slice(0, metadata.lunaInvoice ? Infinity : MAX_PRODUCT_IMAGES),
    [images, selectedVariant, metadata.lunaInvoice],
  );

  const selectOption = (key: string, value: string) => {
    const groupIndex = groupIndexByKey.get(key) ?? 0;
    if (
      !variantOptionCanBeSelected(
        product.variants,
        selectedOptions,
        key,
        value,
        groupIndex,
        metadata.templateKey,
        metadata.lunaInvoice,
      )
    ) {
      return;
    }
    setSelectedOptions(nextSelectedVariantOptions(variants, selectedOptions, key, value));
    setVariantWarningRequested(false);
    setImageIndex(0);
  };

  const isOptionAvailable = (key: string, value: string) => {
    const groupIndex = groupIndexByKey.get(key) ?? 0;
    return variantOptionCanBeSelected(
      product.variants,
      selectedOptions,
      key,
      value,
      groupIndex,
      metadata.templateKey,
      metadata.lunaInvoice,
    );
  };

  const currentImage = gallery[imageIndex] || null;
  const rozet = String(product.badgeTag || "").trim() || null;
  const hamFiyat = selectedVariant?.priceAmount ?? product.priceAmount ?? null;
  const fiyatTutar =
    typeof hamFiyat === "number" && Number.isFinite(hamFiyat) && hamFiyat > 0 ? hamFiyat : null;
  const displayedPrice = fiyatTutar != null ? tutarYazisi(fiyatTutar) : product.price || "Fiyat sorun";
  const oran =
    !isService && fiyatTutar != null
      ? indirimOrani({
          priceAmount: fiyatTutar,
          oldPriceAmount: product.oldPriceAmount,
        })
      : null;
  const miktarBilgisi = isService ? null : birimFiyatBilgisi(product.metadata, fiyatTutar);
  const allVariantsOutOfStock = variants.length > 0 && !variants.some(variantIsInStock);
  const stockQuantity = selectedVariant
    ? (selectedVariant.stockQuantity ?? null)
    : allVariantsOutOfStock
      ? 0
      : variants.length > 0
        ? null
        : (product.stockQuantity ?? null);
  const stockStatus = selectedVariant
    ? selectedVariant.stockQuantity === 0
      ? "Tükendi"
      : selectedVariant.stockStatus || product.stockStatus || undefined
    : allVariantsOutOfStock
      ? "Tükendi"
      : variants.length > 0
        ? product.stockStatus || undefined
        : product.stockQuantity === 0
          ? "Tükendi"
          : product.stockStatus || undefined;
  const tukendi =
    !isService &&
    (variants.length > 0
      ? selectedVariant
        ? !variantIsInStock(selectedVariant)
        : allVariantsOutOfStock
      : stockQuantity === 0 ||
        String(stockStatus || "")
          .toLocaleLowerCase("tr-TR")
          .includes("tükendi"));
  const fulfillmentRegion = String(product.fulfillmentRegion || "").trim();
  const storeLocationLabel = productLocationLabel({
    neighborhoodName: storeNeighborhoodName,
    districtName: storeDistrictName,
    provinceName: storeProvinceName,
  });
  const storeMapUrl = storeMapsUrl || productMapsUrl(storeAddress || storeLocationLabel);
  const gorselAlt = productImageAlt({
    name: product.name,
    storeName,
    locality: storeDistrictName || storeNeighborhoodName,
  });
  const visibleDetailFacts = detailFacts.filter((fact) => !variantKeys.has(fact.key));
  const selectedVariantText = groups
    .map((group) => {
      const value = selectedOptions[group.key];
      return value ? `${group.label}: ${value}` : null;
    })
    .filter((value): value is string => Boolean(value))
    .join(", ");
  const selectedWhatsappUrl = whatsappWithVariantSelection(
    whatsappUrl,
    selectedVariantText,
  );
  const urunTamAdresi = buildSiteUrl(`/v/${encodeURIComponent(storeSlug)}/urun/${encodeURIComponent(productSlug)}`);
  const markaTemiz = String(product.brand || "").trim();
  const hakSahibiHref = `/telif-bildirimi?kapsam=single_image&hedef=${encodeURIComponent(urunTamAdresi)}${markaTemiz ? `&marka=${encodeURIComponent(markaTemiz)}` : ""}`;

  return (
    <main className="vixrex-koyu-yuzey min-h-screen bg-[#050B1A] bg-[radial-gradient(circle_at_50%_-10%,rgba(20,125,255,0.14),transparent_36rem)] px-4 py-6 text-[#F7FBFF] sm:px-6 sm:py-8">
      <section className="mx-auto w-full max-w-[1120px]">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#294D88]/55 bg-[#0B1730]/95 px-3.5 py-3 shadow-[0_14px_32px_-18px_rgba(5,11,26,0.9)] backdrop-blur-md sm:px-4">
          <Link
            href={storeUrl}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[#57B7FF]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#147DFF]/35 bg-[#147DFF]/15 text-sm font-extrabold text-[#57B7FF]">
              {(storeName.trim().charAt(0) || "V").toLocaleUpperCase("tr-TR")}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold leading-tight text-[#F7FBFF] sm:text-[15px]">
                {storeName}
              </span>
              <span className="block truncate text-[11px] font-semibold text-[#A9BBDA]">
                {storeLocationLabel || "Mağaza Vitrini"}
              </span>
            </span>
          </Link>
          <Link
            href={storeUrl}
            className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-[#147DFF] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-[0_8px_20px_-8px_rgba(20,125,255,0.65)] transition hover:bg-[#0B5FD7]"
          >
            ← Vitrine Dön
          </Link>
        </header>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.92fr)_minmax(360px,0.78fr)]">
          <div className={`rounded-3xl ${vitrinGorunum.yuzey.panel} p-2.5`}>
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-[#0B1730] lg:max-h-[560px]">
              {currentImage ? (
                <Image
                  src={currentImage}
                  alt={gorselAlt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 55vw"
                  className="object-contain object-center"
                  priority
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm font-bold text-white/40">
                  {isService ? "Hizmet görseli bekleniyor" : "Ürün görseli bekleniyor"}
                </div>
              )}
            </div>
            {gallery.length > 1 ? (
              <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1">
                {gallery.map((imageUrl, index) => (
                  <button
                    key={`${imageUrl}-${index}`}
                    type="button"
                    onClick={() => setImageIndex(index)}
                    className={`relative h-16 w-14 shrink-0 overflow-hidden rounded-xl border bg-[#0B1730] transition ${
                      index === imageIndex
                        ? "border-blue-400 ring-2 ring-blue-400/15"
                        : "border-white/10 opacity-70 hover:opacity-100"
                    }`}
                    aria-label={`${index + 1}. görseli göster`}
                  >
                    <Image
                      src={imageUrl}
                      alt={`${gorselAlt} - ${index + 1}. fotoğraf`}
                      fill
                      sizes="56px"
                      className="object-contain p-1"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <aside className={`rounded-3xl ${vitrinGorunum.yuzey.panel} p-5 sm:p-7`}>
            <ProductInfoBody
              isService={isService}
              category={product.category}
              name={product.name}
              brand={product.brand}
              heading="h1"
              displayedPrice={displayedPrice}
              discountPercent={oran}
              oldPriceText={eskiFiyatYazisi(product.oldPriceAmount)}
              badge={rozet}
              unitPrice={miktarBilgisi}
              variantGroups={groups}
              selectedOptions={selectedOptions}
              onSelectOption={selectOption}
              isOptionAvailable={isOptionAvailable}
              variantSelectionError={variantSelectionAlert}
              variantSectionId="detail-variant-selector"
              highlightVariantSelector={Boolean(variantSelectionAlert)}
              stockStatus={stockStatus}
              stockQuantity={stockQuantity}
              facts={visibleDetailFacts}
              manufacturerSource={metadata.manufacturerSource}
              fulfillmentRegion={fulfillmentRegion}
              storeLocationLabel={storeLocationLabel}
              storeAddress={storeAddress}
              storeMapUrl={storeMapUrl}
              description={product.description}
            >
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {selectedWhatsappUrl ? (
                  <TrackedWhatsAppLink
                    href={selectedWhatsappUrl}
                    storeSlug={storeSlug}
                    productSlug={productSlug}
                    clickLocation="product_detail"
                    onClick={(event) => {
                      if (requiresVariantSelection) {
                        event.preventDefault();
                        triggerVariantSelectionWarning();
                      }
                    }}
                    className={`flex min-h-12 items-center justify-center rounded-xl px-5 text-center text-sm font-extrabold ${vitrinGorunum.buton.whatsapp}`}
                  >
                    {isService ? "WhatsApp’tan hizmeti sor" : "WhatsApp’tan ürünü sor"}
                  </TrackedWhatsAppLink>
                ) : null}
                {instagramUrl ? (
                  <Link
                    href={instagramUrl}
                    className={`flex min-h-12 items-center justify-center rounded-xl px-5 text-center text-sm font-extrabold ${vitrinGorunum.buton.ikincil}`}
                  >
                    Instagram
                  </Link>
                ) : null}
              </div>
              {sourceUrl ? (
                <Link
                  href={sourceUrl}
                  className="mt-2 flex min-h-11 items-center justify-center rounded-xl border border-white/10 px-5 text-center text-xs font-extrabold text-white/60"
                >
                  Kaynak paylaşımı
                </Link>
              ) : null}

              <div className="mt-3 border-t border-white/10 pt-3">
                <ProductCommercePanel
                  storeSlug={storeSlug}
                  storeName={storeName}
                  productSlug={productSlug}
                  productName={product.name}
                  imageUrl={currentImage}
                  priceText={displayedPrice}
                  priceAmount={fiyatTutar}
                  selectedVariantText={selectedVariantText}
                  selectedVariantId={selectedVariant?.id ?? null}
                  stockQuantity={stockQuantity}
                  requiresVariantSelection={requiresVariantSelection}
                  variantSelectionPrompt={variantPromptText}
                  onRequireVariantSelection={triggerVariantSelectionWarning}
                  cartEnabled={!isService && !tukendi}
                  cartDisabledReason={
                    isService
                      ? "Hizmetler rafta ayırtma sepetine eklenmez; WhatsApp üzerinden bilgi alabilirsin."
                      : tukendi
                        ? "Bu ürün şu anda tükendi."
                        : ""
                  }
                />
              </div>
            </ProductInfoBody>
          </aside>
        </div>
        <div className="mb-36 mt-6 flex flex-col items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-center text-[11px] text-slate-400 sm:mb-12 sm:flex-row sm:text-left">
          <p>{`Ürün fiyat, stok ve satış bilgileri ${storeName} işletmesine aittir; markalar kendi hak sahiplerinindir.`}</p>
          <Link href={hakSahibiHref} className="shrink-0 font-extrabold text-blue-400 transition hover:text-blue-300">
            Marka / Görsel Hak Sahibi Bildirimi →
          </Link>
        </div>
      </section>
    </main>
  );
}

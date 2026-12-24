"use client";

import {
  birimFiyatBilgisi,
  eskiFiyatYazisi,
  indirimOrani,
  tutarYazisi,
} from "@/lib/productCardPresentation";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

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
  selectedVariantId?: string | null,
): string | null {
  if (!url || (!selectedVariantText && !selectedVariantId)) return url;
  try {
    const parsed = new URL(url);
    let current = parsed.searchParams.get("text") || "";
    const temizVaryantId = String(selectedVariantId || "").trim();
    if (temizVaryantId) {
      current = current.replace(
        /(Ürün:\s*https?:\/\/[^\s?]+)(?:\?variant=[^\s]*)?/,
        `$1?variant=${encodeURIComponent(temizVaryantId)}`,
      );
    }
    if (selectedVariantText) {
      current = `${current}${current ? "\n" : ""}Seçenek: ${selectedVariantText}`;
    }
    parsed.searchParams.set("text", current);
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

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (variants.length <= 1 && window.location.search.includes("variant=")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("variant");
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, [variants.length]);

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
    const nextOpts = nextSelectedVariantOptions(variants, selectedOptions, key, value);
    setSelectedOptions(nextOpts);
    setVariantWarningRequested(false);
    setImageIndex(0);
    if (typeof window !== "undefined") {
      const matched =
        variants.length > 1
          ? findMatchingVariant(product.variants, nextOpts, metadata.templateKey, metadata.lunaInvoice)
          : null;
      const url = new URL(window.location.href);
      if (matched?.id) {
        url.searchParams.set("variant", matched.id);
      } else {
        url.searchParams.delete("variant");
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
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
    variants.length > 1 ? selectedVariant?.id ?? null : null,
  );
  const urunTamAdresi = buildSiteUrl(`/v/${encodeURIComponent(storeSlug)}/urun/${encodeURIComponent(productSlug)}`);
  const markaTemiz = String(product.brand || "").trim();
  const hakSahibiHref = `/telif-bildirimi?kapsam=single_image&hedef=${encodeURIComponent(urunTamAdresi)}${markaTemiz ? `&marka=${encodeURIComponent(markaTemiz)}` : ""}`;

  const kategoriEtiketi = String(product.category || (isService ? "Hizmet" : "Ürün")).trim() || (isService ? "Hizmet" : "Ürün");

  return (
    <main className="vixrex-koyu-yuzey min-h-screen bg-[#050B1A] bg-[radial-gradient(circle_at_50%_-10%,rgba(20,125,255,0.14),transparent_36rem)] px-3 pb-16 pt-2.5 text-[#F7FBFF] sm:px-6 sm:pb-8 sm:pt-8">
      <section className="mx-auto w-full max-w-[1120px]">
        <header className="mb-2.5 rounded-xl border border-[#294D88]/45 bg-[#0B1730]/95 px-3 py-2 shadow-[0_10px_24px_-18px_rgba(5,11,26,0.9)] backdrop-blur-md sm:mb-4 sm:rounded-2xl sm:px-4 sm:py-2.5">
          <div className="flex items-center justify-between gap-3">
            <Link
              href={storeUrl}
              className="flex min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#57B7FF]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#147DFF]/35 bg-[#147DFF]/15 text-[11px] font-extrabold text-[#57B7FF] sm:h-9 sm:w-9 sm:text-sm">
                {(storeName.trim().charAt(0) || "V").toLocaleUpperCase("tr-TR")}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-extrabold leading-tight text-[#F7FBFF] sm:text-[15px]">
                  {storeName}
                </span>
                <span className="block truncate text-[10px] font-semibold text-[#A9BBDA] sm:text-[11px]">
                  {storeLocationLabel || "Mağaza Vitrini"}
                </span>
              </span>
            </Link>
            <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] font-semibold text-[#A9BBDA]">
              {kategoriEtiketi}
            </span>
          </div>
        </header>

        <div className="grid gap-2.5 sm:gap-4 lg:grid-cols-[minmax(0,0.92fr)_minmax(360px,0.78fr)] lg:gap-5">
          <div className="sm:rounded-3xl sm:border sm:border-[#294D88]/40 sm:bg-[#0B1730]/60 sm:p-2.5">
            <div
              className={
                gallery.length > 1
                  ? "grid grid-cols-[52px_minmax(0,1fr)] items-start gap-2.5 sm:grid-cols-[64px_minmax(0,1fr)] sm:gap-3"
                  : ""
              }
            >
              {gallery.length > 1 ? (
                <div className="flex max-h-[248px] flex-col gap-2 overflow-y-auto pr-0.5 sm:max-h-[360px] lg:max-h-[520px]">
                  {gallery.map((imageUrl, index) => (
                    <button
                      key={`${imageUrl}-${index}`}
                      type="button"
                      onClick={() => setImageIndex(index)}
                      className={`relative flex h-14 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border bg-[#0B1730] p-1 transition sm:h-16 sm:w-14 ${
                        index === imageIndex
                          ? "border-[#147DFF] ring-2 ring-[#147DFF]/25"
                          : "border-white/12 opacity-70 hover:opacity-100"
                      }`}
                      aria-label={`${index + 1}. görseli göster`}
                    >
                      <Image
                        src={imageUrl}
                        alt={`${gorselAlt} - ${index + 1}. fotoğraf`}
                        width={120}
                        height={120}
                        sizes="56px"
                        className="vixrex-oz-gorsel h-auto max-h-full w-auto max-w-full rounded-[6px] object-contain"
                      />
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="relative h-[248px] w-full overflow-hidden rounded-[16px] bg-[#0B1730] sm:h-[360px] lg:h-auto lg:aspect-[4/5] lg:max-h-[520px]">
                {currentImage ? (
                  <div className="absolute inset-2.5 flex items-center justify-center sm:inset-3">
                    <Image
                      src={currentImage}
                      alt={gorselAlt}
                      width={1080}
                      height={1080}
                      sizes="(max-width: 1024px) 85vw, 50vw"
                      className="vixrex-oz-gorsel h-auto max-h-full w-auto max-w-full rounded-[12px] object-contain object-center shadow-[0_12px_32px_rgba(2,6,23,0.55)] ring-1 ring-white/12 sm:rounded-[14px]"
                      priority
                    />
                  </div>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm font-bold text-white/40">
                    {isService ? "Hizmet görseli bekleniyor" : "Ürün görseli bekleniyor"}
                  </div>
                )}
                {gallery.length > 1 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setImageIndex((current) => Math.max(0, current - 1))}
                      disabled={imageIndex === 0}
                      className="absolute left-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-slate-950/80 text-base font-bold text-white backdrop-blur disabled:opacity-30 sm:h-9 sm:w-9 sm:text-lg"
                      aria-label="Önceki görsel"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setImageIndex((current) =>
                          Math.min(gallery.length - 1, current + 1),
                        )
                      }
                      disabled={imageIndex === gallery.length - 1}
                      className="absolute right-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-slate-950/80 text-base font-bold text-white backdrop-blur disabled:opacity-30 sm:h-9 sm:w-9 sm:text-lg"
                      aria-label="Sonraki görsel"
                    >
                      ›
                    </button>
                    <span className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 rounded-full border border-white/15 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-200 backdrop-blur">
                      {imageIndex + 1} / {gallery.length}
                    </span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <aside className="min-w-0 sm:rounded-3xl sm:border sm:border-[#294D88]/40 sm:bg-[#0B1730]/60 sm:p-5 lg:p-7">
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
              locationVariant="strip"
            >
              <div className="mt-2.5 border-t border-white/10 pt-2.5">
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
                  whatsappUrl={selectedWhatsappUrl}
                  whatsappLabel={isService ? "Mağazaya WhatsApp ile sor" : "Mağazaya WhatsApp ile sor"}
                  bare
                />
              </div>
              {instagramUrl || sourceUrl ? (
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] font-semibold text-white/45">
                  {instagramUrl ? (
                    <Link href={instagramUrl} className="inline-flex min-h-8 items-center underline-offset-2 hover:text-white/75 hover:underline">
                      Instagram
                    </Link>
                  ) : null}
                  {sourceUrl ? (
                    <Link href={sourceUrl} className="inline-flex min-h-8 items-center underline-offset-2 hover:text-white/75 hover:underline">
                      Kaynak paylaşımı
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </ProductInfoBody>
          </aside>
        </div>
        <div className="mb-4 mt-5 flex flex-col items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-center text-[11px] text-slate-400 sm:mb-8 sm:flex-row sm:text-left">
          <p>{`Ürün fiyat, stok ve satış bilgileri ${storeName} işletmesine aittir; markalar kendi hak sahiplerinindir.`}</p>
          <Link href={hakSahibiHref} className="shrink-0 font-extrabold text-blue-400 transition hover:text-blue-300">
            Marka / Görsel Hak Sahibi Bildirimi →
          </Link>
        </div>
      </section>
    </main>
  );
}

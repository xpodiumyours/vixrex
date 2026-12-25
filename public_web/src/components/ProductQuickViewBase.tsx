"use client";

import {
  birimFiyatBilgisi,
  eskiFiyatYazisi,
  indirimOrani,
  tutarYazisi,
} from "@/lib/productCardPresentation";
import { buildSiteUrl } from "@/lib/siteUrl";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import type { RichProductItem } from "@/lib/richProductItem";
import { MAX_PRODUCT_IMAGES } from "@/lib/productImagePolicy";
import {
  buildConsumerDetailFacts,
  buildVariantOptionGroups,
  findMatchingVariant,
  nextSelectedVariantOptions,
  productVariantsForTemplate,
  resolveInitialVariantOptions,
  resolveVariantSelectionPrompt,
  variantIsInStock,
  variantOptionCanBeSelected,
} from "@/lib/productCardPresentation";
import {
  normalizeProductMetadata,
  productIsService,
  type ProductVariant,
} from "@/lib/productRichData";
import ProductCommercePanel from "@/components/ProductCommercePanel";
import {
  ProductInfoBody,
  productImageAlt,
  productLocationLabel,
  productMapsUrl,
} from "@/components/ProductSurfaceShared";

export { formatVariantPrice, stockTone } from "@/components/ProductSurfaceShared";

interface ProductQuickViewProps {
  product: RichProductItem;
  images: string[];
  productUrl: string;
  storeName: string;
  storeSlug: string;
  productSlug: string;
  commerceEnabled?: boolean;
  cartEnabled?: boolean;
  whatsappBaseUrl?: string | null;
  storeLocationText?: string | null;
  storeDistrictName?: string | null;
  storeNeighborhoodName?: string | null;
  storeProvinceName?: string | null;
  storeMapsUrl?: string | null;
  isOwner?: boolean;
  initialVariantId?: string | null;
  onSelectedVariantChange?: (variant: ProductVariant | null) => void;
  onClose: () => void;
}

export function productWhatsappUrl(
  baseUrl: string | null | undefined,
  storeName: string,
  productName: string,
  isService: boolean,
  selectedVariantText: string,
  productLinkUrl?: string | null,
): string | null {
  if (!baseUrl) return null;
  const noun = isService ? "hizmeti" : "ürünü";
  const optionLine = selectedVariantText ? `\nSeçenek: ${selectedVariantText}` : "";
  const cleanLink = String(productLinkUrl ?? "").trim();
  const linkLine =
    cleanLink.startsWith("https://") || cleanLink.startsWith("http://")
      ? `\nÜrün: ${cleanLink}`
      : "";
  const message = `Merhaba, ${storeName} vitrininizdeki "${productName}" ${noun} hakkında bilgi almak istiyorum.${optionLine}${linkLine}`;
  const separator = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${separator}text=${encodeURIComponent(message)}`;
}

export default function ProductQuickView({
  product,
  images,
  productUrl,
  storeName,
  storeSlug,
  productSlug,
  commerceEnabled = true,
  cartEnabled = true,
  whatsappBaseUrl = null,
  storeLocationText = null,
  storeDistrictName = null,
  storeNeighborhoodName = null,
  storeProvinceName = null,
  storeMapsUrl = null,
  isOwner = false,
  initialVariantId = null,
  onSelectedVariantChange,
  onClose,
}: ProductQuickViewProps) {
  const metadata = useMemo(
    () => normalizeProductMetadata(product.metadata),
    [product.metadata],
  );
  void isOwner;
  const isService = productIsService(product.metadata);
  const variants = useMemo(
    () => productVariantsForTemplate(product.variants, metadata.templateKey, metadata.lunaInvoice),
    [product.variants, metadata.templateKey, metadata.lunaInvoice],
  );
  const variantGroups = useMemo(
    () => buildVariantOptionGroups(product.variants, metadata.templateKey, metadata.lunaInvoice),
    [product.variants, metadata.templateKey, metadata.lunaInvoice],
  );
  const variantKeys = useMemo(
    () => new Set(variantGroups.map((group) => group.key)),
    [variantGroups],
  );
  const groupIndexByKey = useMemo(
    () => new Map(variantGroups.map((group, index) => [group.key, index])),
    [variantGroups],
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

  useEffect(() => {
    onSelectedVariantChange?.(selectedVariant);
  }, [onSelectedVariantChange, selectedVariant]);

  const requiresVariantSelection = !isService && variants.length > 1 && !selectedVariant;
  const variantPromptText = resolveVariantSelectionPrompt(variantGroups, selectedOptions);
  const variantSelectionAlert =
    requiresVariantSelection && variantWarningRequested ? variantPromptText : null;

  const triggerVariantSelectionWarning = () => {
    setVariantWarningRequested(true);
    if (typeof document !== "undefined") {
      document
        .getElementById("quick-view-variant-selector")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const displayImages = useMemo(() => {
    const variantImages = selectedVariant?.imageUrls || [];
    return Array.from(new Set([...variantImages, ...images])).slice(0, metadata.lunaInvoice ? Infinity : MAX_PRODUCT_IMAGES);
  }, [images, selectedVariant, metadata.lunaInvoice]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") {
        setImageIndex((current) => Math.max(0, current - 1));
      }
      if (event.key === "ArrowRight") {
        setImageIndex((current) =>
          Math.min(Math.max(0, displayImages.length - 1), current + 1),
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [displayImages.length, onClose]);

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

  const quickFacts = buildConsumerDetailFacts({
    brand: product.brand,
    barcode: product.barcode,
    metadata: product.metadata,
  })
    .filter((fact) => fact.key !== "brand" && !variantKeys.has(fact.key))
    .slice(0, 4);

  const allVariantsOutOfStock = variants.length > 0 && !variants.some(variantIsInStock);
  const selectedStockQuantity = selectedVariant
    ? (selectedVariant.stockQuantity ?? null)
    : allVariantsOutOfStock
      ? 0
      : variants.length > 0
        ? null
        : (product.stockQuantity ?? null);
  const selectedStockStatus = selectedVariant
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
      : selectedStockQuantity === 0 ||
        String(selectedStockStatus || "").toLocaleLowerCase("tr-TR").includes("tükendi"));
  const seciliFiyat = selectedVariant?.priceAmount ?? product.priceAmount ?? null;
  const fiyatTutar =
    typeof seciliFiyat === "number" && Number.isFinite(seciliFiyat) && seciliFiyat > 0
      ? seciliFiyat
      : null;
  const displayedPrice =
    fiyatTutar != null ? tutarYazisi(fiyatTutar) : product.price || "Fiyat sorun";
  const indirim =
    !isService && fiyatTutar != null
      ? indirimOrani({ priceAmount: fiyatTutar, oldPriceAmount: product.oldPriceAmount })
      : null;
  const miktarBilgisi = isService ? null : birimFiyatBilgisi(product.metadata, fiyatTutar);
  const rozet = String(product.badgeTag || "").trim() || null;
  const storeLocationLabelText =
    productLocationLabel({
      neighborhoodName: storeNeighborhoodName,
      districtName: storeDistrictName,
      provinceName: storeProvinceName,
    }) || String(storeLocationText || "").trim();
  const storeDirectionsUrl =
    storeMapsUrl || productMapsUrl(storeLocationText || storeLocationLabelText);
  const selectedVariantText = variantGroups
    .map((group) => {
      const value = selectedOptions[group.key];
      return value ? `${group.label}: ${value}` : null;
    })
    .filter((value): value is string => Boolean(value))
    .join(", ");
  const detailProductUrl =
    selectedVariant?.id && !productUrl.includes("variant=")
      ? `${productUrl}?variant=${encodeURIComponent(selectedVariant.id)}`
      : productUrl;
  const fullProductUrl = detailProductUrl.startsWith("http")
    ? detailProductUrl
    : buildSiteUrl(detailProductUrl);
  const whatsappUrl = productWhatsappUrl(
    whatsappBaseUrl,
    storeName,
    product.name,
    isService,
    selectedVariantText,
    fullProductUrl,
  );
  const currentImage = displayImages[imageIndex] || null;
  const gorselAlt = productImageAlt({
    name: product.name,
    storeName,
    locality: storeDistrictName || storeNeighborhoodName,
  });
  const markaHam = String(product.brand || "").trim();
  const markaMagazaIleAyni =
    markaHam.toLocaleLowerCase("tr-TR") === storeName.trim().toLocaleLowerCase("tr-TR");
  const kategoriHam = String(product.category || "").trim();
  const ustAltBaslik = !markaHam || markaMagazaIleAyni
    ? [storeLocationLabelText, kategoriHam].filter(Boolean).join(" · ") || "Mağaza Vitrini"
    : [markaHam, kategoriHam || storeLocationLabelText].filter(Boolean).join(" · ");

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end bg-slate-950/75 backdrop-blur-sm sm:items-stretch sm:justify-end"
      role="presentation"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <div
        className="relative mt-auto flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-white/12 bg-[#071122] shadow-[0_-24px_80px_rgba(2,6,23,0.75)] sm:mt-0 sm:h-dvh sm:max-h-none sm:w-[480px] sm:rounded-none sm:border-l sm:border-t-0 sm:border-white/12 sm:shadow-[-24px_0_80px_rgba(2,6,23,0.75)] lg:w-[540px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-quick-view-title"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-white">{storeName}</p>
            <p className="truncate text-[11px] font-semibold text-slate-400">{ustAltBaslik}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={detailProductUrl}
              className="inline-flex min-h-9 items-center rounded-xl border border-white/10 bg-white/[0.04] px-3 text-[11px] font-bold text-slate-200 transition hover:border-[#147DFF]/50 hover:text-white"
            >
              Ürün Sayfası ↗
            </a>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-lg text-white transition hover:bg-white/[0.1]"
              aria-label="Kapat"
            >
              ×
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
          <div
            className={
              displayImages.length > 1
                ? "grid grid-cols-[52px_minmax(0,1fr)] items-start gap-2.5 sm:grid-cols-[60px_minmax(0,1fr)] sm:gap-3"
                : ""
            }
          >
            {displayImages.length > 1 ? (
              <div className="flex max-h-[252px] flex-col gap-2 overflow-y-auto pr-0.5 sm:max-h-[312px]">
                {displayImages.map((imageUrl, index) => (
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
                      alt=""
                      width={120}
                      height={120}
                      sizes="56px"
                      className="vixrex-oz-gorsel h-auto max-h-full w-auto max-w-full rounded-[6px] object-contain"
                    />
                  </button>
                ))}
              </div>
            ) : null}

            <div className="relative h-[252px] w-full overflow-hidden rounded-[16px] bg-[#0B1730] sm:h-[312px]">
              {currentImage ? (
                <div className="absolute inset-2.5 flex items-center justify-center sm:inset-3">
                  <Image
                    src={currentImage}
                    alt={gorselAlt}
                    width={960}
                    height={960}
                    sizes="(max-width: 640px) 85vw, 460px"
                    className="vixrex-oz-gorsel h-auto max-h-full w-auto max-w-full rounded-[12px] object-contain object-center shadow-[0_12px_30px_rgba(2,6,23,0.55)] ring-1 ring-white/12"
                    priority
                  />
                </div>
              ) : (
                <div className="flex h-full items-center justify-center text-sm font-bold text-slate-500">
                  {isService ? "Hizmet görseli yok" : "Ürün görseli yok"}
                </div>
              )}
              {displayImages.length > 1 ? (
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
                        Math.min(displayImages.length - 1, current + 1),
                      )
                    }
                    disabled={imageIndex === displayImages.length - 1}
                    className="absolute right-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-slate-950/80 text-base font-bold text-white backdrop-blur disabled:opacity-30 sm:h-9 sm:w-9 sm:text-lg"
                    aria-label="Sonraki görsel"
                  >
                    ›
                  </button>
                  <span className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 rounded-full border border-white/15 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-200 backdrop-blur">
                    {imageIndex + 1} / {displayImages.length}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          <div className="mt-4">
            <ProductInfoBody
              isService={isService}
              category={product.category}
              name={product.name}
              brand={product.brand}
              heading="h2"
              headingId="product-quick-view-title"
              displayedPrice={displayedPrice}
              discountPercent={indirim}
              oldPriceText={eskiFiyatYazisi(product.oldPriceAmount)}
              badge={rozet}
              unitPrice={miktarBilgisi}
              variantGroups={variantGroups}
              selectedOptions={selectedOptions}
              onSelectOption={selectOption}
              isOptionAvailable={isOptionAvailable}
              variantSelectionError={variantSelectionAlert}
              variantSectionId="quick-view-variant-selector"
              highlightVariantSelector={Boolean(variantSelectionAlert)}
              stockStatus={selectedStockStatus}
              stockQuantity={selectedStockQuantity}
              facts={quickFacts}
              manufacturerSource={metadata.manufacturerSource}
              storeLocationLabel={storeLocationLabelText}
              storeAddress={storeLocationText}
              storeMapUrl={storeDirectionsUrl}
              description={product.description}
              clampDescription
              locationVariant="strip"
            />
          </div>
        </div>

        <div className="shrink-0 border-t border-white/10 bg-[#071122]/98 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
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
            stockQuantity={selectedStockQuantity}
            requiresVariantSelection={requiresVariantSelection}
            variantSelectionPrompt={variantPromptText}
            onRequireVariantSelection={triggerVariantSelectionWarning}
            cartEnabled={!isService && !tukendi && cartEnabled}
            enabled={commerceEnabled}
            cartDisabledReason={
              isService
                ? "Hizmetler rafta ayırtma sepetine eklenmez; WhatsApp üzerinden bilgi alabilirsin."
                : !cartEnabled
                  ? "Bu mağaza şu anda rafta ayırtmaya kapalı."
                  : tukendi
                    ? "Bu seçenek şu anda stokta görünmüyor."
                    : ""
            }
            whatsappUrl={whatsappUrl}
            whatsappLabel="Mağazaya WhatsApp ile sor"
            showComments={false}
            bare
          />
        </div>
      </div>
    </div>
  );
}

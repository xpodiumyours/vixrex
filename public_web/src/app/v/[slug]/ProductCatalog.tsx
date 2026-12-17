"use client";

import { buildOfficialGoogleMapsSearchUrl } from "@/lib/googleMapsUrls";
import { turkceSeoSlug } from "@/lib/otomatikYerelSeo";

import Link from "next/link";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { productWhatsappUrl } from "@/components/ProductQuickViewBase";
import VitrinCartDock from "@/components/VitrinCartDock";
import { TrackedDirectionsLink } from "@/components/TrackedContactLink";
import { TrackedWhatsAppLink } from "@/components/TrackedWhatsAppLink";
import { buildSiteUrl } from "@/lib/siteUrl";
import {
  readVitrinCart,
  addToVitrinCart,
  setVitrinCartQuantity,
  removeFromVitrinCart,
  VITRIN_CART_EVENT,
  type VitrinCartItem,
} from "@/lib/vitrinCart";
import { MapPinIcon, WhatsAppIcon } from "@/lib/vitrinBrandIcons";
import { MAX_PRODUCT_IMAGES } from "@/lib/productImagePolicy";
import {
  getProductImages,
  isLunaInvoiceProduct,
  getProductUrlSlug,
  isLikelyUiScreenshotUrl,
  isPublicCatalogProduct,
  resolveCatalogImage,
} from "@/lib/products";
import type { RichProductItem } from "@/lib/richProductItem";
import {
  birimFiyatBilgisi,
  buildProductCardFacts,
  eskiFiyatYazisi,
  kartRozeti,
  productCardSizePills,
  productPhotoCountBadge,
  productVariantCount,
  productVariantLabel,
  tutarYazisi,
} from "@/lib/productCardPresentation";
import { normalizeProductMetadata } from "@/lib/productRichData";
import { faturaUrunBasliginiZenginlestir } from "@/lib/faturaUrunIcerigi";
import { kategoriBirlestir } from "@/lib/kategoriBirlesim";
import { vitrinGorunum } from "@/lib/vitrinGorunum";
import { prototipKartlari } from "./prototip/prototipOrtak";

const ProductQuickView = dynamic(() => import("@/components/ProductQuickView"), { ssr: false });
const PrototipAnahtar = dynamic(
  () => import("./prototip/prototipOrtak").then((m) => m.PrototipAnahtar),
  { ssr: false },
);
const PrototipVaryantA = dynamic(() => import("./prototip/VaryantA"), { ssr: false });
const PrototipVaryantB = dynamic(() => import("./prototip/VaryantB"), { ssr: false });
const PrototipVaryantC = dynamic(() => import("./prototip/VaryantC"), { ssr: false });

type CatalogProduct = RichProductItem;

interface CategoryItem {
  id: string;
  name: string;
}

interface ProductCatalogProps {
  storeSlug: string;
  storeName: string;
  products: CatalogProduct[];
  categoryMap: CategoryItem[];
  whatsappBaseUrl?: string | null;
  storeLocationText?: string | null;
  storeMapsUrl?: string | null;
  storePlaceId?: string | null;
  storeDistrictName?: string | null;
  storeNeighborhoodName?: string | null;
  storeProvinceName?: string | null;
  trackingEnabled?: boolean;
  isOwner?: boolean;
  isOwnerMode?: boolean;
  isPreview?: boolean;
  /** Mevcut çağrı sözleşmesini kırmamak için korunur. Yeni kart ürün görseli yoksa mağaza görselini ürünmüş gibi kullanmaz. */
  fallbackImage?: string | null;
  /** Mevcut çağrı sözleşmesini kırmamak için korunur. */
  storeInitial?: string;
}

interface QuickViewSelection {
  product: CatalogProduct;
  images: string[];
  productUrl: string;
  productSlug: string;
}

const PAGE_SIZE = 24;

function productImageOnly(product: CatalogProduct): string | null {
  const resolved = resolveCatalogImage(product, null);
  return resolved === "/images/vixrex_v_crystal_mascot.webp" ? null : resolved;
}

function productImagesOnly(product: CatalogProduct): string[] {
  const primary = productImageOnly(product);
  if (!primary) return [];

  const images = Array.from(
    new Set([
      primary,
      ...getProductImages(product).filter((url) => isLunaInvoiceProduct(product) || !isLikelyUiScreenshotUrl(url)),
    ]),
  );
  return isLunaInvoiceProduct(product) ? images : images.slice(0, MAX_PRODUCT_IMAGES);
}

function productLocationMapUrl(location: string, placeId?: string | null): string | null {
  return buildOfficialGoogleMapsSearchUrl({ query: location, placeId });
}

function stockTone(stockStatus: string | undefined) {
  const value = String(stockStatus || "").toLocaleLowerCase("tr-TR");
  if (value.includes("tükendi")) {
    return {
      dot: "bg-red-500 shadow-[0_0_0_4px_rgba(239,68,68,0.10)]",
      text: "text-red-300",
    };
  }
  if (value.includes("son") || value.includes("az") || value.includes("sınırl")) {
    return {
      dot: "bg-amber-500 shadow-[0_0_0_4px_rgba(245,158,11,0.10)]",
      text: "text-amber-300",
    };
  }
  return {
    dot: "bg-emerald-500 shadow-[0_0_0_4px_rgba(34,197,94,0.10)]",
    text: "text-emerald-300",
  };
}

export function CatalogProductImage(props: {
  src: string | null;
  alt: string;
  emptyLabel?: string;
  isOwner?: boolean;
  isService?: boolean;
}) {
  const {
    src,
    alt,
    emptyLabel = "Ürün görseli yok",
    isService = false,
  } = props;
  const [prevSrc, setPrevSrc] = useState(src);
  const [imgSrc, setImgSrc] = useState<string | null>(src);
  const [hasError, setHasError] = useState(false);

  if (src !== prevSrc) {
    setPrevSrc(src);
    setImgSrc(src);
    setHasError(false);
  }

  if (!imgSrc || hasError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 px-4 text-center">
        <span className="text-xs font-extrabold text-slate-400">{emptyLabel}</span>
        <span className="mt-1 text-[10px] font-medium text-slate-600">
          Fotoğraf eklendiğinde burada gösterilir
        </span>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      <Image
        src={imgSrc}
        alt={alt}
        fill
        sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
        onError={() => setHasError(true)}
        className={`${isService ? "object-cover object-top" : "object-contain max-h-full max-w-full object-center"} transition duration-500 group-hover:scale-[1.03]`}
      />
    </div>
  );
}

const EMPTY_CART_ITEMS: VitrinCartItem[] = [];

type CatalogStoreLocationBase = {
  district_name?: string | null;
  province_name?: string | null;
  neighborhood_name?: string | null;
  address?: string | null;
  mapsUrl?: string | null;
  placeId?: string | null;
} | null;

interface CatalogProductCardProps {
  product: CatalogProduct;
  productSlug: string;
  storeSlug: string;
  storeName: string;
  whatsappBaseUrl: string | null;
  storeDistrictName: string | null;
  storeNeighborhoodName: string | null;
  storeLocationBase: CatalogStoreLocationBase;
  trackingEnabled: boolean;
  isOwnerSession: boolean;
  isOwnerMode: boolean;
  cartItems: VitrinCartItem[];
  onQuickView: (selection: QuickViewSelection) => void;
  onAddCart: (item: VitrinCartItem) => void;
  onSetCartQty: (productSlug: string, variantKey: string, quantity: number) => void;
  onOpenLocationModal: () => void;
}

function sameCartItems(a: VitrinCartItem[], b: VitrinCartItem[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      a[i].productSlug !== b[i].productSlug ||
      a[i].variantKey !== b[i].variantKey ||
      a[i].quantity !== b[i].quantity
    ) {
      return false;
    }
  }
  return true;
}

function areCatalogCardPropsEqual(prev: CatalogProductCardProps, next: CatalogProductCardProps): boolean {
  return (
    prev.product === next.product &&
    prev.productSlug === next.productSlug &&
    prev.storeSlug === next.storeSlug &&
    prev.storeName === next.storeName &&
    prev.whatsappBaseUrl === next.whatsappBaseUrl &&
    prev.storeDistrictName === next.storeDistrictName &&
    prev.storeNeighborhoodName === next.storeNeighborhoodName &&
    prev.storeLocationBase === next.storeLocationBase &&
    prev.trackingEnabled === next.trackingEnabled &&
    prev.isOwnerSession === next.isOwnerSession &&
    prev.isOwnerMode === next.isOwnerMode &&
    prev.onQuickView === next.onQuickView &&
    prev.onAddCart === next.onAddCart &&
    prev.onSetCartQty === next.onSetCartQty &&
    prev.onOpenLocationModal === next.onOpenLocationModal &&
    sameCartItems(prev.cartItems, next.cartItems)
  );
}

const CatalogProductCard = memo(function CatalogProductCard({
  product,
  productSlug,
  storeSlug,
  storeName,
  whatsappBaseUrl,
  storeDistrictName,
  storeNeighborhoodName,
  storeLocationBase,
  trackingEnabled,
  isOwnerSession,
  isOwnerMode,
  cartItems,
  onQuickView,
  onAddCart,
  onSetCartQty,
  onOpenLocationModal,
}: CatalogProductCardProps) {
  const productUrl = `/v/${storeSlug}/urun/${productSlug}`;
  const metadata = normalizeProductMetadata(product.metadata);
  const kartBasligi =
    metadata.lunaInvoice === true
      ? faturaUrunBasliginiZenginlestir(product.name, {
          varyant: metadata.attributes?.find((a) => a.key === "variant")?.value,
          gramaj: metadata.attributes?.find((a) => a.key === "netQuantity")?.value,
          beden: metadata.attributes?.find((a) => a.key === "size")?.value,
        })
      : product.name;
  const gorselAlt = [
    kartBasligi,
    storeName,
    String(storeDistrictName || storeNeighborhoodName || "").trim(),
  ]
    .filter(Boolean)
    .join(" - ");
  const image = productImageOnly(product);
  const quickImages = productImagesOnly(product);
  const photoCountBadge = productPhotoCountBadge(quickImages.length);
  const category = String(product.category || "").trim();
  const isService = metadata.itemKind === "service";
  const brand = isService ? "" : String(product.brand || "").trim();
  const serviceLabel = isService
    ? String(metadata.service?.serviceType || "").trim() || "HİZMET"
    : "";
  const ustSatirMetni = isService ? serviceLabel : brand;
  const stockStatus = isService
    ? ""
    : product.stockQuantity === 0
      ? "Tükendi"
      : String(product.stockStatus || "").trim();
  const tone = stockTone(stockStatus);
  const variantLabel = isService
    ? null
    : productVariantLabel(product.variants, metadata.templateKey, metadata.lunaInvoice);
  const sizePills = isService
    ? []
    : productCardSizePills(product.variants, metadata.templateKey, metadata.lunaInvoice);
  const fulfillmentRegion = String(product.fulfillmentRegion || "").trim();
  const fulfillmentMapUrl = productLocationMapUrl(fulfillmentRegion);
  const storeLocationInput = storeLocationBase
    ? storeLocationBase
    : fulfillmentRegion
      ? {
          address: fulfillmentRegion,
          mapsUrl: fulfillmentMapUrl,
        }
      : null;
  const cardFacts = buildProductCardFacts({
    brand: product.brand,
    barcode: isService ? undefined : product.barcode,
    metadata: product.metadata,
    variants: isService ? undefined : product.variants,
    stockStatus,
    stockQuantity: product.stockQuantity,
    storeLocation: storeLocationInput,
  });
  const kartOzellikleri = cardFacts.ozellikler;
  const kategoriEtiketi =
    category && category.toLocaleLowerCase("tr-TR") !== "tümü"
      ? kategoriBirlestir(category).ad || category
      : null;
  const kartEtiketleri =
    kategoriEtiketi && !kartOzellikleri.some((ozellik) => ozellik.key === "category")
      ? [
          { key: "category", label: "Kategori", value: kategoriEtiketi },
          ...kartOzellikleri,
        ].slice(0, 3)
      : kartOzellikleri;
  const rozet = kartRozeti({
    badgeTag: product.badgeTag,
    priceAmount: product.priceAmount,
    oldPriceAmount: product.oldPriceAmount,
  });
  const eskiFiyat = eskiFiyatYazisi(product.oldPriceAmount);
  const fiyatTutar =
    typeof product.priceAmount === "number" && product.priceAmount > 0
      ? product.priceAmount
      : null;
  const birimFiyat = isService
    ? null
    : birimFiyatBilgisi(product.metadata, fiyatTutar);
  const tukendi =
    !isService &&
    (product.stockQuantity === 0 ||
      stockStatus.toLocaleLowerCase("tr-TR").includes("tükendi"));
  const maxQuantity =
    typeof product.stockQuantity === "number" && product.stockQuantity > 0
      ? product.stockQuantity
      : null;
  const matchingCartItems = cartItems.filter((item) => item.productSlug === productSlug);
  const totalProductCartQty = matchingCartItems.reduce((acc, item) => acc + item.quantity, 0);
  const singleCartItem = matchingCartItems[0];
  const variantKey = singleCartItem?.variantKey || "standart";
  const priceText =
    fiyatTutar != null ? tutarYazisi(fiyatTutar) : String(product.price || "").trim();
  const hasVariants =
    !isService &&
    (metadata.lunaInvoice
      ? productVariantCount(product.variants, metadata.templateKey, true) > 1
      : productVariantCount(product.variants, metadata.templateKey) > 1);
  const stokSinirinda = maxQuantity != null && totalProductCartQty >= maxQuantity;
  const whatsappAskUrl = productWhatsappUrl(
    whatsappBaseUrl,
    storeName,
    product.name,
    isService,
    "",
    buildSiteUrl(productUrl),
  );

  return (
    <article
      className={`vitrin-card urun-karti group relative flex min-w-0 flex-col overflow-hidden rounded-2xl ${vitrinGorunum.yuzey.panel} shadow-sm transition duration-300 hover:border-blue-400/35 hover:shadow-[0_14px_32px_rgba(2,6,23,0.42)]`}
    >
      <a
        href={productUrl}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onQuickView({ product, images: quickImages, productUrl, productSlug });
        }}
        className="block min-w-0 flex-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
        aria-label={`${kartBasligi} ${isService ? "hizmetini" : "ürününü"} hızlı incele`}
      >
        <div
          className="urun-karti-gorsel relative flex h-[155px] w-full items-center justify-center overflow-hidden bg-[#0B1730] sm:h-[185px] lg:h-[210px]"
          style={{ minHeight: "140px" }}
        >
          <CatalogProductImage
            src={image}
            alt={gorselAlt}
            emptyLabel={isService ? "Hizmet görseli yok" : "Ürün görseli yok"}
            isOwner={isOwnerSession}
            isService={isService}
          />
          {rozet ? (
            <span className={`absolute left-2 top-2 z-10 max-w-[70%] truncate ${vitrinGorunum.rozet.gorsel} px-2.5 py-1 text-[10px] font-extrabold shadow-md`}>
              {rozet}
            </span>
          ) : null}
          {isOwnerSession && product.isVisible === false ? (
            <span className="absolute right-2 top-2 z-10 rounded-full border border-amber-400/40 bg-amber-500/90 px-2 py-0.5 text-[10px] font-extrabold text-slate-950 shadow-md">
              Taslak
            </span>
          ) : null}
          {photoCountBadge ? (
            <span className="absolute bottom-2 right-2 z-10 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
              {photoCountBadge}
            </span>
          ) : null}
        </div>

        <div className="urun-karti-info flex flex-col gap-1.5 px-2.5 pb-1 pt-1.5 sm:gap-2.5">
          <div className="space-y-1">
            <div className="flex h-5 min-h-[20px] items-center overflow-hidden">
              {ustSatirMetni ? (
                <p
                  className={`truncate text-[9px] font-extrabold uppercase tracking-[0.12em] sm:text-[10px] ${
                    isService ? "text-[#57B7FF]" : "text-slate-400"
                  }`}
                >
                  {ustSatirMetni}
                </p>
              ) : null}
            </div>
            <h3 className="line-clamp-2 min-h-[2rem] text-xs font-extrabold leading-tight text-[#F7FBFF] sm:text-sm">
              {kartBasligi}
            </h3>
            <p className="line-clamp-1 text-[10px] font-semibold leading-tight text-slate-400 sm:text-[11px]">
              {kartEtiketleri.length > 0
                ? kartEtiketleri.map((ozellik) => ozellik.value).join(" · ")
                : null}
            </p>
          </div>
          <div className="space-y-px border-t border-white/5 pt-1.5 sm:space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <div className="flex min-w-0 items-baseline gap-2 tabular-nums">
                <p className={`truncate text-xs font-extrabold sm:text-sm ${vitrinGorunum.fiyat.ana}`}>
                  {fiyatTutar != null ? tutarYazisi(fiyatTutar) : product.price || "Fiyat sorun"}
                </p>
                {eskiFiyat ? (
                  <span className={`shrink-0 text-[10px] font-medium sm:text-[11px] ${vitrinGorunum.fiyat.eski}`}>
                    {eskiFiyat}
                  </span>
                ) : null}
              </div>
              {!isService ? (
                <span className={`inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold sm:text-[11px] ${tone.text}`}>
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} />
                  <span className="truncate">{stockStatus || "Mevcut"}</span>
                </span>
              ) : null}
            </div>
            {birimFiyat ? (
              <p className="truncate text-[10px] font-semibold text-slate-400 tabular-nums sm:text-[11px]">
                {birimFiyat.miktar} · <span className="text-slate-300">{birimFiyat.birimFiyat}</span>
              </p>
            ) : null}
            {(!isService && variantLabel) || isService || cardFacts.resmiKatalogRozeti ? (
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                {!isService && variantLabel ? (
                  <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-bold text-slate-400 sm:text-[10px]">
                    {variantLabel}
                  </span>
                ) : null}
                {isService ? (
                  <span className="rounded-md border border-cyan-500/20 bg-cyan-500/10 px-1.5 py-0.5 text-[9px] font-bold text-cyan-300 sm:text-[10px]">
                    Hizmet
                  </span>
                ) : null}
                {cardFacts.resmiKatalogRozeti ? (
                  <span
                    className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300"
                    title={
                      cardFacts.resmiKaynak
                        ? `${cardFacts.resmiKatalogRozeti} (${cardFacts.resmiKaynak.alanAdi})`
                        : cardFacts.resmiKatalogRozeti
                    }
                  >
                    <svg
                      className="h-3 w-3 shrink-0 text-emerald-400"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z" />
                    </svg>
                    <span className="truncate">{cardFacts.resmiKatalogRozeti}</span>
                  </span>
                ) : null}
              </div>
            ) : null}
            {!isService && sizePills.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1 pt-0.5" aria-label="Beden seçenekleri">
                {sizePills.slice(0, 6).map((pill) => (
                  <span
                    key={pill.label}
                    className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold leading-none sm:text-[10px] ${
                      pill.available
                        ? "border-blue-400/25 bg-[#0B1730] text-slate-200"
                        : "border-white/5 bg-white/[0.02] text-slate-500 line-through opacity-50"
                    }`}
                  >
                    {pill.label}
                  </span>
                ))}
                {sizePills.length > 6 ? (
                  <span className="text-[9px] font-bold text-slate-400 sm:text-[10px]">
                    +{sizePills.length - 6}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </a>

      <div className="mt-auto">
        {cardFacts.location?.acikAdresMetni || cardFacts.location?.ilceIlMetni ? (() => {
          const konumMetni =
            cardFacts.location.rozetMetni ??
            cardFacts.location.acikAdresMetni ??
            cardFacts.location.ilceIlMetni;
          return (
            <div className="px-2.5 pb-1">
              {cardFacts.location.mapsUrl ? (
                <TrackedDirectionsLink
                  href={cardFacts.location.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  storeSlug={storeSlug}
                  clickLocation="product_card"
                  productSlug={productSlug}
                  trackingEnabled={trackingEnabled}
                  onClick={(event) => event.stopPropagation()}
                  className="inline-flex max-w-full min-w-0 items-start gap-1 rounded-xl border border-blue-400/25 bg-blue-500/10 px-2 py-1 text-[9px] font-bold text-blue-200 transition hover:border-blue-400/50 hover:bg-blue-500/20 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 sm:text-[10px]"
                  title={konumMetni ?? "Google Maps ile yol tarifi al"}
                >
                  <MapPinIcon className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 line-clamp-2 break-words text-left leading-snug">
                    {konumMetni}
                  </span>
                </TrackedDirectionsLink>
              ) : (
                <span
                  className="inline-flex max-w-full min-w-0 items-start gap-1 rounded-xl border border-blue-400/20 bg-blue-500/10 px-2 py-1 text-[9px] font-bold text-blue-200 sm:text-[10px]"
                  title={konumMetni ?? "Google Maps ile yol tarifi al"}
                >
                  <MapPinIcon className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 line-clamp-2 break-words text-left leading-snug">
                    {konumMetni}
                  </span>
                </span>
              )}
            </div>
          );
        })() : !cardFacts.location && isOwnerMode && !isService ? (
          <div data-vixrex-sahip-serit="true" className="px-2.5 pb-1">
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onOpenLocationModal();
              }}
              className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/20"
            >
              <MapPinIcon className="h-3 w-3 shrink-0 text-amber-300" aria-hidden="true" />
              <span className="truncate">Dükkân açık adresini ekle →</span>
            </button>
          </div>
        ) : null}

        <div className="flex items-center gap-1.5 overflow-hidden px-2.5 pb-2 pt-0.5">
          {isService ? (
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onQuickView({ product, images: quickImages, productUrl, productSlug });
              }}
              className="vitrin-btn-primary flex h-8 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl px-2 text-xs font-bold whitespace-nowrap text-white"
            >
              <span className="truncate">Hizmeti incele →</span>
            </button>
          ) : tukendi ? (
            <button
              type="button"
              disabled
              className={`flex h-8 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl px-2 text-xs font-bold whitespace-nowrap ${vitrinGorunum.buton.devreDisi}`}
            >
              <span className="truncate">Tükendi</span>
            </button>
          ) : hasVariants ? (
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onQuickView({ product, images: quickImages, productUrl, productSlug });
              }}
              aria-label="Seçenekleri gör"
              className={`vitrin-btn-primary flex h-8 min-w-0 flex-1 items-center justify-center gap-1 overflow-hidden rounded-xl px-2 text-xs font-bold whitespace-nowrap ${vitrinGorunum.buton.ana}`}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="shrink-0">
                <circle cx="9" cy="20" r="1.5" />
                <circle cx="18" cy="20" r="1.5" />
                <path d="M2 3h3l2.5 12h11l2-8H6" />
              </svg>
              <span className="truncate">
                {totalProductCartQty > 0 ? `Sepette (${totalProductCartQty})` : "Rafta Ayırt"}
              </span>
            </button>
          ) : totalProductCartQty === 0 ? (
            <>
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onQuickView({ product, images: quickImages, productUrl, productSlug });
                }}
                className={`vitrin-btn-primary flex h-8 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl px-1.5 text-[11px] font-bold whitespace-nowrap sm:px-2 sm:text-xs ${vitrinGorunum.buton.ana}`}
              >
                <span className="truncate">Rafta Ayırt</span>
              </button>
              <button
                type="button"
                aria-label="Sepete ekle"
                title="Sepete ekle"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (!trackingEnabled) {
                    onQuickView({ product, images: quickImages, productUrl, productSlug });
                    return;
                  }
                  onAddCart({
                    productSlug,
                    productName: product.name,
                    variantKey: "standart",
                    variantText: "",
                    priceText,
                    priceAmount: fiyatTutar,
                    imageUrl: image,
                    maxQuantity,
                    quantity: 1,
                  });
                }}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${vitrinGorunum.buton.ikincil}`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="9" cy="20" r="1.5" />
                  <circle cx="18" cy="20" r="1.5" />
                  <path d="M2 3h3l2.5 12h11l2-8H6" />
                </svg>
              </button>
            </>
          ) : (
            <div className="flex h-8 min-w-0 flex-1 items-center justify-between overflow-hidden rounded-xl border border-[#147DFF]/40 bg-[#147DFF]/10 px-0.5">
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (!trackingEnabled) {
                    onQuickView({ product, images: quickImages, productUrl, productSlug });
                    return;
                  }
                  onSetCartQty(productSlug, variantKey, totalProductCartQty - 1);
                }}
                aria-label="Adedi azalt"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-black text-white transition active:scale-90"
              >
                −
              </button>
              <span aria-live="polite" className="min-w-0 truncate text-xs font-extrabold text-white">
                {totalProductCartQty}
              </span>
              <button
                type="button"
                disabled={stokSinirinda}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (!trackingEnabled) {
                    onQuickView({ product, images: quickImages, productUrl, productSlug });
                    return;
                  }
                  if (stokSinirinda) return;
                  onSetCartQty(productSlug, variantKey, totalProductCartQty + 1);
                }}
                aria-label={stokSinirinda ? "Stok sınırına ulaşıldı" : "Adedi artır"}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-black transition active:scale-90 ${
                  stokSinirinda
                    ? "cursor-not-allowed text-white/25"
                    : "text-white hover:bg-white/10"
                }`}
              >
                +
              </button>
            </div>
          )}
          {whatsappAskUrl ? (
            <TrackedWhatsAppLink
              href={whatsappAskUrl}
              target="_blank"
              rel="noopener noreferrer"
              storeSlug={storeSlug}
              productSlug={productSlug}
              clickLocation="product_card"
              trackingEnabled={trackingEnabled}
              aria-label="WhatsApp'tan Sor"
              title="WhatsApp'tan Sor"
              onClick={(event) => event.stopPropagation()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 transition hover:bg-emerald-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
            >
              <WhatsAppIcon size={15} />
            </TrackedWhatsAppLink>
          ) : null}
        </div>
      </div>
    </article>
  );
}, areCatalogCardPropsEqual);

/**
 * Public vitrin ürün kataloğu.
 * Kart hızlı tarama için kısa kalır; normal tıklama kategori-duyarlı hızlı
 * incelemeyi açar. Gerçek ürün URL'si href olarak korunur.
 */
export default function ProductCatalog({
  storeSlug,
  storeName,
  products,
  categoryMap,
  whatsappBaseUrl = null,
  storeLocationText = null,
  storeMapsUrl = null,
  storePlaceId = null,
  storeDistrictName = null,
  storeNeighborhoodName = null,
  storeProvinceName = null,
  trackingEnabled = true,
  isOwner = false,
  isOwnerMode = false,
}: ProductCatalogProps) {
  const searchParams = useSearchParams();
  const [quickView, setQuickView] = useState<QuickViewSelection | null>(null);
  const [cartItems, setCartItems] = useState<VitrinCartItem[]>([]);

  const isOwnerSession = Boolean(isOwner);

  useEffect(() => {
    const refresh = () => setCartItems(readVitrinCart(storeSlug).items);
    refresh();
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ storeSlug?: string }>).detail;
      if (!detail?.storeSlug || detail.storeSlug === storeSlug) refresh();
    };
    window.addEventListener(VITRIN_CART_EVENT, listener);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(VITRIN_CART_EVENT, listener);
      window.removeEventListener("storage", refresh);
    };
  }, [storeSlug]);

  const currentPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const currentCategory = searchParams.get("category") || "";
  const currentQuery = searchParams.get("q") || "";
  const currentBrand = searchParams.get("marka") || "";
  
  const birlesikCipler = useMemo(() => {
    const gruplar = new Map<string, CategoryItem>();
    for (const cat of categoryMap) {
      const birlesik = kategoriBirlestir(cat.name);
      if (!birlesik.anahtar || gruplar.has(birlesik.anahtar)) continue;
      gruplar.set(birlesik.anahtar, { id: birlesik.anahtar, name: birlesik.ad });
    }
    return Array.from(gruplar.values());
  }, [categoryMap]);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      if (!isOwnerSession && !isPublicCatalogProduct(product)) return false;
      if (isOwnerSession && !String(product.name || "").trim()) return false;
      if (
        currentCategory &&
        product.categoryId !== currentCategory &&
        kategoriBirlestir(String(product.category || "")).anahtar !== currentCategory
      ) return false;
      if (currentQuery) {
        const q = currentQuery.toLowerCase();
        const matchName = product.name.toLowerCase().includes(q);
        const matchDesc = product.description?.toLowerCase().includes(q) || false;
        const matchCat = product.category?.toLowerCase().includes(q) || false;
        const matchBrand = product.brand?.toLowerCase().includes(q) || false;
        if (!matchName && !matchDesc && !matchCat && !matchBrand) return false;
      }
            if (currentBrand && turkceSeoSlug(String(product.brand || "")) !== currentBrand) return false;
      return true;
    });
  }, [products, currentCategory, currentQuery, currentBrand, isOwnerSession]);

  const totalCount = filteredProducts.length;
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
    window.dispatchEvent(
      new CustomEvent("vixrex-catalog-count", {
        detail: { storeSlug, count: totalCount },
      }),
    );
  }, [storeSlug, totalCount]);
  const totalPages = Math.ceil(totalCount / PAGE_SIZE);
  const safePage = Math.min(currentPage, Math.max(1, totalPages));
  const from = (safePage - 1) * PAGE_SIZE;
  const paginatedProducts = useMemo(
    () => filteredProducts.slice(from, from + PAGE_SIZE),
    [filteredProducts, from],
  );
  const hasNext = safePage < totalPages;

  const cartItemsBySlug = useMemo(() => {
    const map = new Map<string, VitrinCartItem[]>();
    for (const item of cartItems) {
      const list = map.get(item.productSlug);
      if (list) list.push(item);
      else map.set(item.productSlug, [item]);
    }
    return map;
  }, [cartItems]);

  const storeLocationBase = useMemo<CatalogStoreLocationBase>(
    () =>
      storeDistrictName ||
      storeProvinceName ||
      storeNeighborhoodName ||
      storeLocationText ||
      storeMapsUrl
        ? {
            district_name: storeDistrictName,
            province_name: storeProvinceName,
            neighborhood_name: storeNeighborhoodName,
            address: storeLocationText,
            mapsUrl: storeMapsUrl,
            placeId: storePlaceId,
          }
        : null,
    [
      storeDistrictName,
      storeProvinceName,
      storeNeighborhoodName,
      storeLocationText,
      storeMapsUrl,
      storePlaceId,
    ],
  );

  const handleOpenQuickView = useCallback((selection: QuickViewSelection) => {
    setQuickView(selection);
  }, []);

  const handleCloseQuickView = useCallback(() => {
    setQuickView(null);
  }, []);

  const handleAddCart = useCallback(
    (item: VitrinCartItem) => {
      const next = addToVitrinCart(storeSlug, item);
      setCartItems(next);
    },
    [storeSlug],
  );

  const handleSetCartQty = useCallback(
    (productSlug: string, variantKey: string, quantity: number) => {
      const next =
        quantity <= 0
          ? removeFromVitrinCart(storeSlug, productSlug, variantKey)
          : setVitrinCartQuantity(storeSlug, productSlug, variantKey, quantity);
      setCartItems(next);
    },
    [storeSlug],
  );

  const handleOpenLocationModal = useCallback(() => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("vixrex:konum-ac"));
    }
  }, []);

  const buildPageUrl = useCallback(
    (pageNum: number) => {
      const params = new URLSearchParams();
      if (pageNum > 1) params.set("page", String(pageNum));
      if (currentCategory) params.set("category", currentCategory);
      if (currentQuery) params.set("q", currentQuery); if (currentBrand) params.set("marka", currentBrand);
      const qs = params.toString();
      return `/v/${storeSlug}${qs ? `?${qs}` : ""}`;
    },
    [storeSlug, currentCategory, currentQuery, currentBrand],
  );

  const buildCategoryUrl = useCallback(
    (catId: string) => {
      const params = new URLSearchParams();
      if (catId) params.set("category", catId);
      if (currentQuery) params.set("q", currentQuery); if (currentBrand) params.set("marka", currentBrand);
      const qs = params.toString();
      return `/v/${storeSlug}${qs ? `?${qs}` : ""}`;
    },
    [storeSlug, currentQuery, currentBrand],
  );

  const prototipVaryant =
    process.env.NODE_ENV === "production" ? null : searchParams.get("variant");
  if (prototipVaryant === "A" || prototipVaryant === "B" || prototipVaryant === "C") {
    const kartlar = prototipKartlari(paginatedProducts, storeSlug);
    return (
      <section>
        {prototipVaryant === "A" ? (
          <PrototipVaryantA kartlar={kartlar} storeName={storeName} whatsappBaseUrl={whatsappBaseUrl} />
        ) : prototipVaryant === "B" ? (
          <PrototipVaryantB kartlar={kartlar} storeName={storeName} whatsappBaseUrl={whatsappBaseUrl} />
        ) : (
          <PrototipVaryantC kartlar={kartlar} storeName={storeName} whatsappBaseUrl={whatsappBaseUrl} />
        )}
        <PrototipAnahtar aktif={prototipVaryant} />
      </section>
    );
  }

  return (
    <section className="@container/katalog">
      {birlesikCipler.length > 1 && (
        <div className="vitrin-drag vitrin-no-scrollbar mb-8 flex items-center gap-2.5 overflow-x-auto pb-2 pr-6 scrollbar-none">
          <Link
            href={buildCategoryUrl("")}
            scroll={false}
            className={`inline-flex shrink-0 items-center justify-center rounded-full px-5 py-2.5 text-xs transition duration-200 sm:text-sm ${
              currentCategory === ""
                ? "border border-blue-400/40 bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 font-extrabold text-white shadow-lg shadow-blue-500/25"
                : "border border-blue-500/15 bg-slate-900/60 font-semibold text-slate-300 shadow-sm backdrop-blur-xl hover:border-blue-500/30 hover:text-white"
            }`}
          >
            Tümü
          </Link>
          {birlesikCipler.map((cat) => (
            <Link
              key={cat.id}
              href={buildCategoryUrl(cat.id)}
              scroll={false}
              className={`inline-flex shrink-0 items-center justify-center rounded-full px-5 py-2.5 text-xs transition duration-200 sm:text-sm ${
                currentCategory === cat.id
                  ? "border border-blue-400/40 bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 font-extrabold text-white shadow-lg shadow-blue-500/25"
                  : "border border-blue-500/15 bg-slate-900/60 font-semibold text-slate-300 shadow-sm backdrop-blur-xl hover:border-blue-500/30 hover:text-white"
              }`}
            >
              {cat.name}
            </Link>
          ))}
        </div>
      )}

      <div
        className="grid grid-cols-2 @min-[700px]/katalog:grid-cols-3 @min-[1000px]/katalog:grid-cols-4"
        style={{ gap: "var(--v-card-gap, 0.75rem)" }}
      >
        {paginatedProducts.map((product, index) => {
          const globalIndex = from + index;
          const productSlug = getProductUrlSlug(product, globalIndex);
          return (
            <CatalogProductCard
              key={product.id || `${product.name}-${index}`}
              product={product}
              productSlug={productSlug}
              storeSlug={storeSlug}
              storeName={storeName}
              whatsappBaseUrl={whatsappBaseUrl}
              storeDistrictName={storeDistrictName}
              storeNeighborhoodName={storeNeighborhoodName}
              storeLocationBase={storeLocationBase}
              trackingEnabled={trackingEnabled}
              isOwnerSession={isOwnerSession}
              isOwnerMode={isOwnerMode}
              cartItems={cartItemsBySlug.get(productSlug) ?? EMPTY_CART_ITEMS}
              onQuickView={handleOpenQuickView}
              onAddCart={handleAddCart}
              onSetCartQty={handleSetCartQty}
              onOpenLocationModal={handleOpenLocationModal}
            />
          );
        })}
      </div>

      {(safePage > 1 || hasNext) && (
        <div className="mt-4 flex items-center justify-between gap-3">
          {safePage > 1 ? (
            <a
              href={buildPageUrl(safePage - 1)}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/10 bg-[#0B1730] px-5 text-sm font-black text-white/80 transition hover:border-white/25 hover:text-white"
            >
              Önceki
            </a>
          ) : (
            <div />
          )}
          <span className="text-xs font-bold text-white/40">
            {safePage} / {Math.max(1, totalPages)}
          </span>
          {hasNext ? (
            <a
              href={buildPageUrl(safePage + 1)}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#147DFF]/40 bg-blue-600 px-5 text-sm font-black text-white transition hover:bg-[#147DFF]"
            >
              Sonraki
            </a>
          ) : (
            <div />
          )}
        </div>
      )}

      {quickView ? (
        <ProductQuickView
          product={quickView.product}
          images={quickView.images}
          productUrl={quickView.productUrl}
          productSlug={quickView.productSlug}
          storeSlug={storeSlug}
          storeName={storeName}
          whatsappBaseUrl={whatsappBaseUrl}
          storeLocationText={storeLocationText}
          storeDistrictName={storeDistrictName}
          storeNeighborhoodName={storeNeighborhoodName}
          storeProvinceName={storeProvinceName}
          storeMapsUrl={storeMapsUrl}
          trackingEnabled={trackingEnabled}
          isOwner={isOwnerSession}
          onClose={handleCloseQuickView}
        />
      ) : null}

      <VitrinCartDock
        storeSlug={storeSlug}
        storeName={storeName}
        whatsappBaseUrl={whatsappBaseUrl}
        trackingEnabled={trackingEnabled}
      />
    </section>
  );
}

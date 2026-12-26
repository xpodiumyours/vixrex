"use client";

import { turkceSeoSlug } from "@/lib/otomatikYerelSeo";

import Link from "next/link";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import VitrinCartDock from "@/components/VitrinCartDock";
import { productWhatsappUrl } from "@/components/ProductQuickViewBase";
import { TrackedDirectionsLink } from "@/components/TrackedContactLink";
import { TrackedWhatsAppLink } from "@/components/TrackedWhatsAppLink";
import {
  readVitrinCart,
  addToVitrinCart,
  setVitrinCartQuantity,
  removeFromVitrinCart,
  VITRIN_CART_EVENT,
  type VitrinCartItem,
} from "@/lib/vitrinCart";
import { MapPinIcon, WhatsAppIcon } from "@/lib/vitrinBrandIcons";
import { buildSiteUrl } from "@/lib/siteUrl";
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
  buildVariantOptionGroups,
  eskiFiyatYazisi,
  findMatchingVariant,
  hesaplaYerindeIzgaraListesi,
  kartRozeti,
  nextSelectedVariantOptions,
  productCardSizePills,
  productPhotoCountBadge,
  productVariantCount,
  productVariantLabel,
  productVariantsForTemplate,
  resolveInitialVariantOptions,
  tutarYazisi,
  variantIsInStock,
} from "@/lib/productCardPresentation";
import { normalizeProductMetadata } from "@/lib/productRichData";
import { faturaUrunBasliginiZenginlestir } from "@/lib/faturaUrunIcerigi";
import { kategoriBirlestir } from "@/lib/kategoriBirlesim";
import { vitrinGorunum } from "@/lib/vitrinGorunum";
import {
  normalizeProductCardSize,
  type ProductCardSize,
} from "@/lib/vitrinGorunumSablonu";
import { useVitrinGorunum } from "@/components/vitrin/VitrinGorunumProvider";
import { prototipKartlari, PrototipAnahtar } from "./prototip/prototipOrtak";
import PrototipVaryantA from "./prototip/VaryantA";
import PrototipVaryantB from "./prototip/VaryantB";
import PrototipVaryantC from "./prototip/VaryantC";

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
  cartEnabled?: boolean;
  isOwner?: boolean;
  isOwnerMode?: boolean;
  isPreview?: boolean;
  /** Mevcut çağrı sözleşmesini kırmamak için korunur. Yeni kart ürün görseli yoksa mağaza görselini ürünmüş gibi kullanmaz. */
  fallbackImage?: string | null;
  /** Mevcut çağrı sözleşmesini kırmamak için korunur. */
  storeInitial?: string;
  productCardSize?: ProductCardSize;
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

function markaEslesir(product: CatalogProduct, markaSlug: string): boolean {
  return !markaSlug || turkceSeoSlug(String(product.brand || "")) === markaSlug;
}

function kategoriEslesir(product: CatalogProduct, kategoriId: string): boolean {
  return (
    !kategoriId ||
    product.categoryId === kategoriId ||
    kategoriBirlestir(String(product.category || "")).anahtar === kategoriId
  );
}

function sorguEslesir(product: CatalogProduct, sorgu: string): boolean {
  if (!sorgu) return true;
  const q = sorgu.toLowerCase();
  return (
    product.name.toLowerCase().includes(q) ||
    Boolean(product.description?.toLowerCase().includes(q)) ||
    Boolean(product.category?.toLowerCase().includes(q)) ||
    Boolean(product.brand?.toLowerCase().includes(q))
  );
}

export function CatalogProductImage(props: {
  src: string | null;
  alt: string;
  emptyLabel?: string;
  isOwner?: boolean;
  isService?: boolean;
}) {
  const { src, alt, emptyLabel = "Ürün görseli yok" } = props;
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
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#0B1730] px-4 text-center">
        <span className="text-xs font-extrabold text-slate-400">{emptyLabel}</span>
        <span className="mt-1 text-[10px] font-medium text-slate-600">
          Fotoğraf eklendiğinde burada gösterilir
        </span>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
      <Image
        src={imgSrc}
        alt=""
        aria-hidden="true"
        fill
        sizes="(max-width: 768px) 50vw, 25vw"
        className="z-0 scale-110 object-cover object-top opacity-100 blur-[14px]"
      />
      <Image
        src={imgSrc}
        alt={alt}
        width={0}
        height={0}
        sizes="(max-width: 768px) 50vw, 25vw"
        onError={() => setHasError(true)}
        className="relative z-10 h-auto max-h-full w-auto max-w-full object-contain object-center transition duration-500"
      />
    </div>
  );
}

interface VitrinUrunKartiProps {
  product: CatalogProduct;
  kartIndex: number;
  globalIndex: number;
  storeSlug: string;
  storeName: string;
  whatsappBaseUrl?: string | null;
  storeDistrictName?: string | null;
  storeNeighborhoodName?: string | null;
  storeProvinceName?: string | null;
  storeLocationText?: string | null;
  storeMapsUrl?: string | null;
  storePlaceId?: string | null;
  trackingEnabled: boolean;
  cartEnabled?: boolean;
  isOwnerSession: boolean;
  isOwnerMode: boolean;
  totalProductCartQty: number;
  variantKey: string;
  onQuickViewOpen: (index: number) => void;
  onCartItemsChange: (items: VitrinCartItem[]) => void;
  isExpanded?: boolean;
  onCollapse?: () => void;
  kapaliBoy?: number | null;
  buyukKart?: boolean;
}

export const VitrinUrunKarti = memo(function VitrinUrunKarti({
  product,
  kartIndex,
  globalIndex,
  storeSlug,
  storeName,
  whatsappBaseUrl,
  storeDistrictName,
  storeNeighborhoodName,
  storeProvinceName,
  storeLocationText,
  storeMapsUrl,
  storePlaceId,
  trackingEnabled,
  cartEnabled = true,
  isOwnerSession,
  isOwnerMode,
  totalProductCartQty,
  variantKey,
  onQuickViewOpen,
  onCartItemsChange,
  isExpanded = false,
  onCollapse,
  kapaliBoy = null,
  buyukKart = false,
}: VitrinUrunKartiProps) {
  const [aktifGorselIndex, setAktifGorselIndex] = useState(0);
  const productSlug = getProductUrlSlug(product, globalIndex);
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
  const varyantGruplari = isService
    ? []
    : buildVariantOptionGroups(product.variants, metadata.templateKey, metadata.lunaInvoice);
  const varyantlar = isService
    ? []
    : productVariantsForTemplate(product.variants, metadata.templateKey, metadata.lunaInvoice);
  const [seciliSecenekler, setSeciliSecenekler] = useState<Record<string, string>>(() =>
    resolveInitialVariantOptions(varyantlar, null),
  );
  const seciliVaryant = findMatchingVariant(
    product.variants,
    seciliSecenekler,
    metadata.templateKey,
    metadata.lunaInvoice,
  );
  const etkinVariantKey = seciliVaryant?.id ? String(seciliVaryant.id) : variantKey;
  const aciklamaMetni = String(product.description || "").trim();
  const stokAdediMetni = isService
    ? null
    : typeof product.stockQuantity === "number" && product.stockQuantity > 0
      ? `${product.stockQuantity} adet`
      : stockStatus || null;
  const storeMapsUrlEntry = storeMapsUrl ? { mapsUrl: storeMapsUrl } : {};
  const storeLocationInput =
    storeDistrictName || storeProvinceName || storeNeighborhoodName || storeLocationText || storeMapsUrl
      ? {
          district_name: storeDistrictName,
          province_name: storeProvinceName,
          neighborhood_name: storeNeighborhoodName,
          address: storeLocationText,
          placeId: storePlaceId,
          ...storeMapsUrlEntry,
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
  const priceText =
    fiyatTutar != null ? tutarYazisi(fiyatTutar) : String(product.price || "").trim();
  const hasVariants =
    !isService &&
    (metadata.lunaInvoice
      ? productVariantCount(product.variants, metadata.templateKey, true) > 1
      : productVariantCount(product.variants, metadata.templateKey) > 1);
  const stokSinirinda = maxQuantity != null && totalProductCartQty >= maxQuantity;
  const eylemTukendi =
    tukendi ||
    (varyantlar.length > 0 &&
      (seciliVaryant
        ? !variantIsInStock(seciliVaryant)
        : !varyantlar.some((varyant) => variantIsInStock(varyant))));
  const konumMetni =
    cardFacts.location?.rozetMetni ??
    cardFacts.location?.acikAdresMetni ??
    cardFacts.location?.ilceIlMetni;
  const aktifGorselUrl = quickImages[aktifGorselIndex] ?? quickImages[0] ?? image;

  const ayirt = () => {
    if (!cartEnabled) return;
    if (!trackingEnabled) {
      onQuickViewOpen(kartIndex);
      return;
    }
    const hedefVaryant =
      seciliVaryant ?? varyantlar.find((varyant) => variantIsInStock(varyant)) ?? null;
    if (hedefVaryant) setSeciliSecenekler({ ...hedefVaryant.options });
    const next = addToVitrinCart(storeSlug, {
      productSlug,
      productName: product.name,
      variantKey: hedefVaryant?.id ? String(hedefVaryant.id) : variantKey,
      variantText: hedefVaryant
        ? Object.values(hedefVaryant.options).filter(Boolean).join(" / ")
        : "",
      priceText,
      priceAmount: fiyatTutar,
      imageUrl: image,
      maxQuantity,
      quantity: 1,
    });
    onCartItemsChange(next);
  };

  const adetAyarla = (miktar: number) => {
    if (!cartEnabled) return;
    if (!trackingEnabled) {
      onQuickViewOpen(kartIndex);
      return;
    }
    const next =
      miktar <= 0
        ? removeFromVitrinCart(storeSlug, productSlug, etkinVariantKey)
        : setVitrinCartQuantity(storeSlug, productSlug, etkinVariantKey, miktar);
    onCartItemsChange(next);
  };

  const whatsappAskUrl = productWhatsappUrl(
    whatsappBaseUrl,
    storeName,
    product.name,
    isService,
    seciliVaryant ? Object.values(seciliVaryant.options).filter(Boolean).join(" / ") : "",
    buildSiteUrl(productUrl),
  );

  return (
    <article
      data-expanded={isExpanded ? "true" : "false"}
      data-kart-index={kartIndex}
      className={`vitrin-card urun-karti group relative flex min-w-0 flex-col overflow-hidden rounded-2xl ${vitrinGorunum.yuzey.panel} shadow-sm transition duration-300 hover:border-blue-400/35 hover:shadow-[0_14px_32px_rgba(2,6,23,0.42)]${isExpanded ? (buyukKart ? " z-20 col-span-full @min-[640px]/katalog:col-span-2 ring-1 ring-blue-400/30 @min-[700px]/katalog:h-[var(--kapali-boy)]" : " z-20 col-span-2 ring-1 ring-blue-400/30 @min-[700px]/katalog:h-[var(--kapali-boy)]") : ""}`}
      style={{
        minHeight: "140px",
        ...(isExpanded && kapaliBoy ? ({ "--kapali-boy": `${kapaliBoy}px` } as React.CSSProperties) : {}),
      }}
    >
      {isExpanded ? (
        <div className="grid min-h-0 w-full flex-1 grid-cols-1 gap-1.5 p-1.5 @min-[700px]/katalog:h-full @min-[700px]/katalog:grid-cols-11 @min-[700px]/katalog:gap-2 @min-[700px]/katalog:p-2">
          <div className="relative col-span-1 aspect-[4/3] max-h-[290px] w-full overflow-hidden rounded-xl @min-[700px]/katalog:col-span-5 @min-[700px]/katalog:aspect-auto @min-[700px]/katalog:h-full @min-[700px]/katalog:max-h-none @min-[700px]/katalog:min-h-0">
            <CatalogProductImage
              src={aktifGorselUrl}
              alt={gorselAlt}
              emptyLabel={isService ? "Hizmet görseli yok" : "Ürün görseli yok"}
            />
            <div className="absolute left-1.5 top-1.5 z-20 flex max-w-[80%] flex-col items-start gap-1">
              {rozet ? (
                <span className={`pointer-events-none max-w-full truncate ${vitrinGorunum.rozet.gorsel} px-2 py-0.5 text-[9px] font-extrabold shadow-md`}>
                  {rozet}
                </span>
              ) : null}
              {cardFacts.resmiKatalogRozeti ? (
                <span
                  className="pointer-events-none inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold text-emerald-300"
                  title={
                    cardFacts.resmiKaynak
                      ? `${cardFacts.resmiKatalogRozeti} (${cardFacts.resmiKaynak.alanAdi})`
                      : cardFacts.resmiKatalogRozeti
                  }
                >
                  <svg className="h-3 w-3 shrink-0 text-emerald-400" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z" />
                  </svg>
                  <span className="truncate">{cardFacts.resmiKatalogRozeti}</span>
                </span>
              ) : null}
            </div>
            {quickImages.length > 1 ? (
              <div className="vitrin-no-scrollbar absolute bottom-1.5 left-1.5 z-20 flex max-w-[calc(100%-0.75rem)] items-center gap-1 overflow-x-auto">
                {quickImages.slice(0, 6).map((gorselUrl, i) => (
                  <button
                    key={`${gorselUrl}-${i}`}
                    type="button"
                    aria-label={`${i + 1}. görseli göster`}
                    aria-pressed={i === aktifGorselIndex}
                    onClick={() => setAktifGorselIndex(i)}
                    className={`h-2.5 w-2.5 shrink-0 rounded-full border transition ${
                      i === aktifGorselIndex
                        ? "border-[#147DFF] bg-[#147DFF]"
                        : "border-white/50 bg-black/40 hover:bg-white/60"
                    }`}
                  />
                ))}
              </div>
            ) : null}
            <div className="absolute right-1.5 top-1.5 z-20 flex items-center gap-1.5 @min-[700px]/katalog:hidden">
              <Link
                href={productUrl}
                className="shrink-0 rounded-lg bg-black/55 px-2 py-1 text-[10px] font-bold text-white backdrop-blur-sm"
                title="Ürün sayfası"
              >
                Sayfa ↗
              </Link>
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onCollapse?.();
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/55 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-black/75"
                aria-label="Kapat"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="col-span-1 flex min-h-0 flex-col @min-[700px]/katalog:col-span-6">
            <div className="flex shrink-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 pb-1">
              {ustSatirMetni ? (
                <span className="max-w-[45%] truncate rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-slate-300">
                  {ustSatirMetni}
                </span>
              ) : null}
              {kategoriEtiketi ? (
                <span className="max-w-[35%] truncate text-[9px] font-extrabold uppercase tracking-[0.12em] text-slate-400">
                  {kategoriEtiketi}
                </span>
              ) : null}
              <Link
                href={productUrl}
                className="ml-auto hidden shrink-0 text-[10px] font-bold text-[#147DFF] hover:underline @min-[700px]/katalog:inline-flex"
                title="Ürün sayfası"
              >
                Ürün Sayfası ↗
              </Link>
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onCollapse?.();
                }}
                className="hidden shrink-0 rounded p-0.5 text-slate-400 transition hover:text-white @min-[700px]/katalog:inline-flex"
                aria-label="Kapat"
              >
                ✕
              </button>
            </div>

            <div className="vitrin-no-scrollbar pr-0.5 @min-[700px]/katalog:min-h-0 @min-[700px]/katalog:flex-1 @min-[700px]/katalog:overflow-y-auto">
              <h3 className="line-clamp-2 text-xs font-extrabold leading-tight text-[#F7FBFF] sm:text-sm">
                {kartBasligi}
              </h3>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <p className={`truncate text-sm font-extrabold ${vitrinGorunum.fiyat.ana}`}>
                  {fiyatTutar != null ? tutarYazisi(fiyatTutar) : product.price || "Fiyat sorun"}
                </p>
                {eskiFiyat ? (
                  <span className={`shrink-0 text-[10px] font-medium ${vitrinGorunum.fiyat.eski}`}>
                    {eskiFiyat}
                  </span>
                ) : null}
                {!isService && stokAdediMetni ? (
                  <span className={`inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold ${tone.text}`}>
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} />
                    <span className="truncate">{stokAdediMetni}</span>
                  </span>
                ) : null}
              </div>
              {birimFiyat ? (
                <p className="truncate text-[10px] font-semibold text-slate-400 tabular-nums">
                  {birimFiyat.miktar} · <span className="text-slate-300">{birimFiyat.birimFiyat}</span>
                </p>
              ) : null}
              {varyantGruplari.length > 0 ? (
                <div className="vitrin-no-scrollbar mt-1 flex items-center gap-1 overflow-x-auto whitespace-nowrap @min-[700px]/katalog:flex-wrap @min-[700px]/katalog:overflow-visible">
                  {varyantGruplari.map((grup) => (
                    <span key={grup.key} className="inline-flex shrink-0 items-center gap-1">
                      <span className="text-[9px] font-bold uppercase tracking-[0.08em] text-slate-500">
                        {grup.label}
                      </span>
                      {grup.values.map((deger) => {
                        const secili = seciliSecenekler[grup.key] === deger;
                        return (
                          <button
                            key={deger}
                            type="button"
                            aria-pressed={secili}
                            onClick={() =>
                              setSeciliSecenekler((oncekiler) =>
                                nextSelectedVariantOptions(varyantlar, oncekiler, grup.key, deger),
                              )
                            }
                            className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold transition ${
                              secili
                                ? "border-[#147DFF] bg-[#147DFF] text-white"
                                : "border-blue-400/25 bg-blue-500/10 text-slate-200 hover:border-blue-400/50"
                            }`}
                          >
                            {deger}
                          </button>
                        );
                      })}
                    </span>
                  ))}
                </div>
              ) : null}
              {aciklamaMetni ? (
                <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-slate-300">
                  {aciklamaMetni}
                </p>
              ) : null}
              {kartOzellikleri.length > 0 ? (
                <div className="mt-1 space-y-0.5 border-t border-white/5 pt-1">
                  {kartOzellikleri.map((ozellik) => (
                    <div key={ozellik.key} className="flex justify-between gap-2 text-[9px]">
                      <span className="shrink-0 text-slate-500">{ozellik.label}</span>
                      <span className="truncate text-slate-200">{ozellik.value}</span>
                    </div>
                  ))}
                </div>
              ) : null}
              {cardFacts.location?.mapsUrl ? (
                <TrackedDirectionsLink
                  href={cardFacts.location.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  storeSlug={storeSlug}
                  clickLocation="product_card"
                  productSlug={productSlug}
                  trackingEnabled={trackingEnabled}
                  onClick={(event) => event.stopPropagation()}
                  className="mt-1 inline-flex max-w-full min-w-0 items-start gap-1 rounded-xl border border-blue-400/25 bg-blue-500/10 px-2 py-1 text-[9px] font-bold text-blue-200 transition hover:border-blue-400/50 hover:bg-blue-500/20 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 sm:text-[10px]"
                  title={konumMetni ?? "Google Maps ile yol tarifi al"}
                >
                  <MapPinIcon className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 line-clamp-2 break-words text-left leading-snug">
                    {konumMetni}
                  </span>
                </TrackedDirectionsLink>
              ) : null}
            </div>

            <div className="flex shrink-0 flex-col items-stretch gap-1 pt-1 @min-[700px]/katalog:flex-row @min-[700px]/katalog:items-center">
              {eylemTukendi ? (
                <button
                  type="button"
                  disabled
                  className={`flex h-8 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl px-2 text-xs font-bold whitespace-nowrap ${vitrinGorunum.buton.devreDisi}`}
                >
                  <span className="truncate">Tükendi</span>
                </button>
              ) : totalProductCartQty === 0 && !cartEnabled ? (
                <button
                  type="button"
                  disabled
                  className={`flex h-8 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl px-2 text-xs font-bold whitespace-nowrap ${vitrinGorunum.buton.devreDisi}`}
                >
                  <span className="truncate">Rafta Ayırt</span>
                </button>
              ) : totalProductCartQty === 0 ? (
                <button
                  type="button"
                  onClick={ayirt}
                  className={`vitrin-btn-primary flex h-8 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl px-2 text-[11px] font-bold whitespace-nowrap ${vitrinGorunum.buton.ana}`}
                >
                  <span className="truncate">2 Saat Rafta Ayırt</span>
                </button>
              ) : (
                <div className="flex h-8 min-w-0 flex-1 items-center justify-between overflow-hidden rounded-xl border border-[#147DFF]/40 bg-[#147DFF]/10 px-0.5">
                  <button
                    type="button"
                    onClick={() => adetAyarla(totalProductCartQty - 1)}
                    aria-label="Adedi azalt"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-black text-white transition active:scale-90"
                  >
                    −
                  </button>
                  <span aria-live="polite" className="min-w-0 truncate text-xs font-extrabold text-white">
                    {totalProductCartQty} adet
                  </span>
                  <button
                    type="button"
                    disabled={stokSinirinda}
                    onClick={() => adetAyarla(totalProductCartQty + 1)}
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
              {!eylemTukendi ? (
                <button
                  type="button"
                  onClick={() => ayirt()}
                  disabled={stokSinirinda}
                  className={`flex h-8 shrink-0 items-center justify-center rounded-xl px-2 text-[10px] font-bold whitespace-nowrap ${vitrinGorunum.buton.ikincil} ${
                    stokSinirinda ? "cursor-not-allowed opacity-50" : ""
                  }`}
                >
                  + Çoklu Liste
                </button>
              ) : null}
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
        </div>
      ) : (
        <>
          <a
            href={productUrl}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              event.stopPropagation();
              onQuickViewOpen(kartIndex);
            }}
            className="block min-w-0 flex-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
            aria-label={`${kartBasligi} ${isService ? "hizmetini" : "ürününü"} hızlı incele`}
          >
            <div className={`urun-karti-gorsel relative w-full shrink-0 overflow-hidden ${buyukKart ? "aspect-[4/3] @min-[640px]/katalog:aspect-[4/5]" : "aspect-[4/5]"}`}>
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

            <div className={`urun-karti-info flex flex-col ${buyukKart ? "gap-2.5 px-3 pb-2 pt-2" : "gap-1.5 px-2.5 pb-1 pt-1.5 sm:gap-2.5"}`}>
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
                <h3 className={`line-clamp-2 min-h-[2rem] font-extrabold leading-tight text-[#F7FBFF] ${buyukKart ? "text-sm sm:text-base" : "text-xs sm:text-sm"}`}>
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
                    <p
                      className={`truncate font-extrabold ${buyukKart ? "text-sm sm:text-base" : "text-xs sm:text-sm"} ${vitrinGorunum.fiyat.ana}`}
                    >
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
                    if (typeof window !== "undefined") {
                      window.dispatchEvent(new CustomEvent("vixrex:konum-ac"));
                    }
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
                    onQuickViewOpen(kartIndex);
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
                    onQuickViewOpen(kartIndex);
                  }}
                  aria-label="Seçenekleri gör"
                  className={`vitrin-btn-primary flex h-8 min-w-0 flex-1 items-center justify-center gap-1 overflow-hidden rounded-xl px-2 text-xs font-bold whitespace-nowrap ${vitrinGorunum.buton.ana}`}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="shrink-0">
                    <rect x="3" y="4" width="18" height="16" rx="2.5" />
                    <path d="M12 8v4l2.5 2" />
                  </svg>
                  <span className="truncate">
                    {totalProductCartQty > 0 ? `Ayırtma (${totalProductCartQty})` : "Rafta Ayırt"}
                  </span>
                </button>
              ) : totalProductCartQty === 0 ? (
                <>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      onQuickViewOpen(kartIndex);
                    }}
                    className={`vitrin-btn-primary flex h-8 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl px-1.5 text-[11px] font-bold whitespace-nowrap sm:px-2 sm:text-xs ${vitrinGorunum.buton.ana}`}
                  >
                    <span className="truncate">Rafta Ayırt</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Ayırtma sepetine ekle"
                    title="2. veya 3. ürün olarak ayırtma sepetine ekle"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      onQuickViewOpen(kartIndex);
                    }}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${vitrinGorunum.buton.ikincil}`}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <rect x="3" y="4" width="18" height="16" rx="2.5" />
                      <path d="M12 8.5v7M8.5 12h7" />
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
                      adetAyarla(totalProductCartQty - 1);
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
                      adetAyarla(totalProductCartQty + 1);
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
            </div>
          </div>
        </>
      )}
    </article>
  );
});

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
  cartEnabled = true,
  isOwner = false,
  isOwnerMode = false,
  productCardSize = "kucuk",
}: ProductCatalogProps) {
  const gorunumContext = useVitrinGorunum();
  const [yerelKartBoyutu, setYerelKartBoyutu] = useState<ProductCardSize>(
    normalizeProductCardSize(productCardSize),
  );
  const [oncekiProductCardSize, setOncekiProductCardSize] = useState(productCardSize);
  if (oncekiProductCardSize !== productCardSize) {
    setOncekiProductCardSize(productCardSize);
    setYerelKartBoyutu(normalizeProductCardSize(productCardSize));
  }
  const canliKartBoyutu = gorunumContext?.productCardSize ?? yerelKartBoyutu;
  const buyukKart = canliKartBoyutu === "buyuk";
  const searchParams = useSearchParams();
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [sutunSayisi, setSutunSayisi] = useState(buyukKart ? 1 : 2);
  const [kapaliBoy, setKapaliBoy] = useState<number | null>(null);
  const [cartItems, setCartItems] = useState<VitrinCartItem[]>([]);
  const gridRef = useRef<HTMLDivElement>(null);
  const sutunSayisiRef = useRef(buyukKart ? 1 : 2);

  const isOwnerSession = Boolean(isOwner);

  const kapaliBoyOlc = useCallback(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const kartlar = Array.from(grid.querySelectorAll<HTMLElement>(".urun-karti"));
    const genisKart = kartlar.find((kart) => kart.dataset.expanded === "true") ?? null;
    const sutun = buyukKart
      ? Math.max(1, sutunSayisiRef.current)
      : Math.max(2, sutunSayisiRef.current);
    const oncekiYukseklik = genisKart?.style.height ?? "";
    if (genisKart) genisKart.style.height = "0px";
    const genisSira = genisKart ? kartlar.indexOf(genisKart) : -1;
    const genisSatir = genisSira >= 0 ? Math.floor(genisSira / sutun) : -1;
    let aday: HTMLElement | null = null;
    for (let i = 0; i < kartlar.length; i += 1) {
      const kart = kartlar[i];
      if (kart === genisKart) continue;
      if (Math.floor(i / sutun) === genisSatir) continue;
      if (kart.getBoundingClientRect().height > 0) {
        aday = kart;
        break;
      }
    }
    if (!aday) {
      aday =
        kartlar.find(
          (kart) => kart !== genisKart && kart.getBoundingClientRect().height > 0,
        ) ?? null;
    }
    const boy = aday ? Math.round(aday.getBoundingClientRect().height) : null;
    if (genisKart) genisKart.style.height = oncekiYukseklik;
    setKapaliBoy(boy && boy > 0 ? boy : null);
  }, [buyukKart]);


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


  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const olc = () => {
      const sablon = window.getComputedStyle(grid).gridTemplateColumns;
      const sayi = sablon ? sablon.split(" ").filter(Boolean).length : 0;
      const genislik = grid.getBoundingClientRect().width;
      const sutun = buyukKart
        ? sayi >= 1 && sayi <= 3
          ? sayi
          : genislik >= 1000
            ? 3
            : genislik >= 640
              ? 2
              : 1
        : sayi >= 2 && sayi <= 4
          ? sayi
          : genislik >= 1000
            ? 4
            : genislik >= 700
              ? 3
              : 2;
      sutunSayisiRef.current = sutun;
      setSutunSayisi(sutun);
      kapaliBoyOlc();
    };
    olc();
    const observer = new ResizeObserver(olc);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [kapaliBoyOlc, buyukKart]);

  useLayoutEffect(() => {
    if (expandedIndex === null) return;
    kapaliBoyOlc();
  }, [expandedIndex, sutunSayisi, kapaliBoyOlc]);

  const currentPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const currentCategory = searchParams.get("category") || "";
  const currentQuery = searchParams.get("q") || "";
  const currentBrand = searchParams.get("marka") || "";

  const gorselsizTaslakMi = useCallback(
    (product: CatalogProduct) =>
      product.isVisible === false &&
      (!Array.isArray(product.imageUrls) || product.imageUrls.length === 0),
    [],
  );

  const birlesikCipler = useMemo(() => {
    const izgaraUrunleri = isOwnerSession
      ? products.filter((p) => !gorselsizTaslakMi(p))
      : products.filter(isPublicCatalogProduct);
    const gruplar = new Map<string, CategoryItem>();
    for (const cat of categoryMap || []) {
      const birlesik = kategoriBirlestir(cat.name);
      if (!birlesik.anahtar || gruplar.has(birlesik.anahtar)) continue;
      const urunVar = izgaraUrunleri.some((p) => kategoriEslesir(p, birlesik.anahtar));
      if (!urunVar) continue;
      gruplar.set(birlesik.anahtar, { id: birlesik.anahtar, name: birlesik.ad });
    }
    return Array.from(gruplar.values());
  }, [categoryMap, products, isOwnerSession, gorselsizTaslakMi]);

  const gorselsizTaslaklar = useMemo(() => {
    if (!isOwnerSession) return [];
    return products.filter(gorselsizTaslakMi);
  }, [products, isOwnerSession, gorselsizTaslakMi]);

  const temelUrunler = useMemo(() => {
    return products.filter((product) => {
      if (!isOwnerSession && !isPublicCatalogProduct(product)) return false;
      if (isOwnerSession && !String(product.name || "").trim()) return false;
      if (isOwnerSession && gorselsizTaslakMi(product)) return false;
      if (!markaEslesir(product, currentBrand)) return false;
      return true;
    });
  }, [products, currentBrand, isOwnerSession, gorselsizTaslakMi]);

  const kategoriSayilari = useMemo(() => {
    const sayilar = new Map<string, number>();
    for (const cat of birlesikCipler) {
      sayilar.set(
        cat.id,
        temelUrunler.filter((product) => kategoriEslesir(product, cat.id)).length,
      );
    }
    return sayilar;
  }, [birlesikCipler, temelUrunler]);

  const filteredProducts = useMemo(() => {
    return temelUrunler.filter(
      (product) =>
        kategoriEslesir(product, currentCategory) &&
        sorguEslesir(product, currentQuery),
    );
  }, [temelUrunler, currentCategory, currentQuery]);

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
  const paginatedProducts = filteredProducts.slice(from, from + PAGE_SIZE);
  const hasNext = safePage < totalPages;

  const yerlesimListesi = useMemo(
    () => hesaplaYerindeIzgaraListesi(paginatedProducts, expandedIndex, sutunSayisi),
    [paginatedProducts, expandedIndex, sutunSayisi],
  );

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

  const handleExpand = useCallback((index: number) => {
    setExpandedIndex(index);
  }, []);
  const handleCollapse = useCallback(() => {
    setExpandedIndex(null);
    setKapaliBoy(null);
  }, []);

  const handleCartItemsChange = useCallback((items: VitrinCartItem[]) => {
    setCartItems(items);
  }, []);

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
        <div className="vitrin-drag vitrin-no-scrollbar mb-3 flex items-center gap-2.5 overflow-x-auto pb-1 pr-6 scrollbar-none">
          <Link
            href={buildCategoryUrl("")}
            scroll={false}
            aria-current={currentCategory === "" ? "true" : undefined}
            className={`inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-5 py-2.5 text-xs transition duration-200 sm:text-sm ${
              currentCategory === ""
                ? "border border-blue-400/40 bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 font-extrabold text-white shadow-lg shadow-blue-500/25"
                : "border border-blue-500/15 bg-slate-900/60 font-semibold text-slate-300 shadow-sm backdrop-blur-xl hover:border-blue-500/30 hover:text-white"
            }`}
          >
            Tümü<span className="ml-1.5 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">{temelUrunler.length}</span>
          </Link>
          {birlesikCipler.map((cat) => (
            <Link
              key={cat.id}
              href={buildCategoryUrl(cat.id)}
              scroll={false}
              aria-current={currentCategory === cat.id ? "true" : undefined}
              className={`inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-5 py-2.5 text-xs transition duration-200 sm:text-sm ${
                currentCategory === cat.id
                  ? "border border-blue-400/40 bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 font-extrabold text-white shadow-lg shadow-blue-500/25"
                  : "border border-blue-500/15 bg-slate-900/60 font-semibold text-slate-300 shadow-sm backdrop-blur-xl hover:border-blue-500/30 hover:text-white"
              }`}
            >
              {cat.name}<span className="ml-1.5 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">{kategoriSayilari.get(cat.id) ?? 0}</span>
            </Link>
          ))}
        </div>
      )}

      <div ref={gridRef} className={buyukKart ? "grid grid-cols-1 @min-[640px]/katalog:grid-cols-2 @min-[1000px]/katalog:grid-cols-3" : "grid grid-cols-2 @min-[700px]/katalog:grid-cols-3 @min-[1000px]/katalog:grid-cols-4"} style={{ gap: "var(--v-card-gap, 0.75rem)" }}>
        {yerlesimListesi.map(({ urun: product, orijinalIndeks: index }) => {
          const globalIndex = from + index;
          const productSlug = getProductUrlSlug(product, globalIndex);
          const matchingCartItems = cartItems.filter((item) => item.productSlug === productSlug);
          const totalProductCartQty = matchingCartItems.reduce((acc, item) => acc + item.quantity, 0);
          const isExpandedCard = expandedIndex !== null && expandedIndex === index;

          return (
            <VitrinUrunKarti
              key={product.id || `${product.name}-${index}`}
              product={product}
              kartIndex={index}
              globalIndex={globalIndex}
              storeSlug={storeSlug}
              storeName={storeName}
              whatsappBaseUrl={whatsappBaseUrl}
              storeDistrictName={storeDistrictName}
              storeNeighborhoodName={storeNeighborhoodName}
              storeProvinceName={storeProvinceName}
              storeLocationText={storeLocationText}
              storeMapsUrl={storeMapsUrl}
              storePlaceId={storePlaceId}
              trackingEnabled={trackingEnabled}
              cartEnabled={cartEnabled}
              isOwnerSession={isOwnerSession}
              isOwnerMode={isOwnerMode}
              totalProductCartQty={totalProductCartQty}
              variantKey={matchingCartItems[0]?.variantKey || "standart"}
              onQuickViewOpen={handleExpand}
              onCartItemsChange={handleCartItemsChange}
              isExpanded={isExpandedCard}
              onCollapse={handleCollapse}
              kapaliBoy={isExpandedCard ? kapaliBoy : null}
              buyukKart={buyukKart}
            />
          );
        })}
      </div>

      {isOwnerSession && gorselsizTaslaklar.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-[#147DFF]/30 bg-[#0B1730] p-4">
          <h2 className="text-sm font-extrabold text-[#F7FBFF]">
            Fotoğraf Bekleyen {gorselsizTaslaklar.length} Taslak Ürün (Müşterilere Gizli)
          </h2>
          <p className="mt-1.5 text-[11px] leading-5 text-slate-300 sm:text-xs">
            Bu ürünlerin üretici firmasına ait güncel dijital ürün kataloğu (resmî site haritası) bulunamadığı ve telif güvenliği gereği pazaryerlerinden izinsiz görsel çekilmediği için otomatik fotoğraf eklenmedi. Telefonunuzdan fotoğraf ekleyerek yayına alabilirsiniz.
          </p>
          <ul className="mt-3 divide-y divide-white/5">
            {gorselsizTaslaklar.map((product, index) => (
              <li
                key={product.id || `${product.slug || product.name}-${index}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-slate-200">
                    {[product.brand, product.name].filter(Boolean).join(" · ")}
                  </span>
                  {product.taslakSebebi ? (
                    <p className="mt-0.5 text-[11px] leading-4 text-slate-300">{product.taslakSebebi}</p>
                  ) : null}
                </div>
                <a
                  href={product.id ? "/app/urunler?urunId=" + encodeURIComponent(product.id) : "/app/urunler"}
                  className="shrink-0 rounded-full border border-[#147DFF]/40 bg-[#147DFF]/10 px-3 py-1 text-[11px] font-bold text-[#57B7FF] transition hover:bg-[#147DFF]/20"
                >
                  Fotoğraf Ekle
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {(safePage > 1 || hasNext) && (
        <div className="mt-4 flex items-center justify-between gap-3">
          {safePage > 1 ? (
            <Link
              href={buildPageUrl(safePage - 1)}
              scroll={false}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/10 bg-[#0B1730] px-5 text-sm font-black text-white/80 transition hover:border-white/25 hover:text-white"
            >
              Önceki
            </Link>
          ) : (
            <div />
          )}
          <span className="text-xs font-bold text-white/40">
            {safePage} / {Math.max(1, totalPages)}
          </span>
          {hasNext ? (
            <Link
              href={buildPageUrl(safePage + 1)}
              scroll={false}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#147DFF]/40 bg-blue-600 px-5 text-sm font-black text-white transition hover:bg-[#147DFF]"
            >
              Sonraki
            </Link>
          ) : (
            <div />
          )}
        </div>
      )}

      <VitrinCartDock
        storeSlug={storeSlug}
        storeName={storeName}
        whatsappBaseUrl={whatsappBaseUrl}
        trackingEnabled={trackingEnabled && cartEnabled}
      />
    </section>
  );
}

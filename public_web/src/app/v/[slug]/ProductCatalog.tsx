"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import ProductQuickView from "@/components/ProductQuickView";
import { productWhatsappUrl } from "@/components/ProductQuickViewBase";
import VitrinCartDock from "@/components/VitrinCartDock";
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
  productPhotoCountBadge,
  productVariantCount,
  productVariantLabel,
  tutarYazisi,
} from "@/lib/productCardPresentation";
import { normalizeProductMetadata } from "@/lib/productRichData";
import { kategoriBirlestir } from "@/lib/kategoriBirlesim";
import { vitrinGorunum } from "@/lib/vitrinGorunum";
import { prototipKartlari, PrototipAnahtar } from "./prototip/prototipOrtak";
import PrototipVaryantA from "./prototip/VaryantA";
import PrototipVaryantB from "./prototip/VaryantB";
import PrototipVaryantC from "./prototip/VaryantC";
import {
  TELIF_ANAHTARI,
  TelifKalkani,
  type TelifAnahtari,
} from "@/components/ProductDetailExperienceBase";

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

function productLocationMapUrl(location: string): string | null {
  const normalized = location.trim();
  if (!normalized) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(normalized)}`;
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
} & {
  [K in TelifAnahtari]?: boolean;
}) {
  const {
    src,
    alt,
    emptyLabel = "Ürün görseli yok",
    isOwner = false,
    isService = false,
  } = props;
  const telifBekliyor = Boolean(props[TELIF_ANAHTARI]);
  const [prevSrc, setPrevSrc] = useState(src);
  const [imgSrc, setImgSrc] = useState<string | null>(src);
  const [hasError, setHasError] = useState(false);

  if (src !== prevSrc) {
    setPrevSrc(src);
    setImgSrc(src);
    setHasError(false);
  }

  // Genel tüketici vitrininde telif onayı bekleyen üretici görseli kalkan arkasına alınır;
  // esnaf önizlemesinde (isOwner === true) ise tam görsel gösterilir.
  if (telifBekliyor && !isOwner) {
    return <TelifKalkani />;
  }

  if (!imgSrc || hasError) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 px-4 text-center">
        <span className="text-xs font-extrabold text-slate-400">{emptyLabel}</span>
        <span className="mt-1 text-[10px] font-medium text-slate-600">
          Fotoğraf eklendiğinde burada gösterilir
        </span>
      </div>
    );
  }

  return (
    <Image
      src={imgSrc}
      alt={alt}
      fill
      sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
      onError={() => setHasError(true)}
      className={`${isService ? "object-cover object-top" : "object-contain max-h-full max-w-full object-center"} transition duration-500 group-hover:scale-[1.03]`}
    />
  );
}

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
  storeDistrictName = null,
  storeNeighborhoodName = null,
  storeProvinceName = null,
  trackingEnabled = true,
  isOwner = false,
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
      return true;
    });
  }, [products, currentCategory, currentQuery, isOwnerSession]);

  const totalCount = filteredProducts.length;
  const totalPages = Math.ceil(totalCount / PAGE_SIZE);
  const safePage = Math.min(currentPage, Math.max(1, totalPages));
  const from = (safePage - 1) * PAGE_SIZE;
  const paginatedProducts = filteredProducts.slice(from, from + PAGE_SIZE);
  const hasNext = safePage < totalPages;

  const buildPageUrl = useCallback(
    (pageNum: number) => {
      const params = new URLSearchParams();
      if (pageNum > 1) params.set("page", String(pageNum));
      if (currentCategory) params.set("category", currentCategory);
      if (currentQuery) params.set("q", currentQuery);
      const qs = params.toString();
      return `/v/${storeSlug}${qs ? `?${qs}` : ""}`;
    },
    [storeSlug, currentCategory, currentQuery],
  );

  const buildCategoryUrl = useCallback(
    (catId: string) => {
      const params = new URLSearchParams();
      if (catId) params.set("category", catId);
      if (currentQuery) params.set("q", currentQuery);
      const qs = params.toString();
      return `/v/${storeSlug}${qs ? `?${qs}` : ""}`;
    },
    [storeSlug, currentQuery],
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
          <a
            href={buildCategoryUrl("")}
            className={`inline-flex shrink-0 items-center justify-center rounded-full px-5 py-2.5 text-xs transition duration-200 sm:text-sm ${
              currentCategory === ""
                ? "border border-blue-400/40 bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 font-extrabold text-white shadow-lg shadow-blue-500/25"
                : "border border-blue-500/15 bg-slate-900/60 font-semibold text-slate-300 shadow-sm backdrop-blur-xl hover:border-blue-500/30 hover:text-white"
            }`}
          >
            Tümü
          </a>
          {birlesikCipler.map((cat) => (
            <a
              key={cat.id}
              href={buildCategoryUrl(cat.id)}
              className={`inline-flex shrink-0 items-center justify-center rounded-full px-5 py-2.5 text-xs transition duration-200 sm:text-sm ${
                currentCategory === cat.id
                  ? "border border-blue-400/40 bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 font-extrabold text-white shadow-lg shadow-blue-500/25"
                  : "border border-blue-500/15 bg-slate-900/60 font-semibold text-slate-300 shadow-sm backdrop-blur-xl hover:border-blue-500/30 hover:text-white"
              }`}
            >
              {cat.name}
            </a>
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
          const productUrl = `/v/${storeSlug}/urun/${productSlug}`;
          const gorselAlt = [
            product.name,
            storeName,
            String(storeDistrictName || storeNeighborhoodName || "").trim(),
          ]
            .filter(Boolean)
            .join(" - ");
          const urunTelifBekliyor = Boolean(product[TELIF_ANAHTARI]);
          const image = urunTelifBekliyor && !isOwnerSession ? null : productImageOnly(product);
          const quickImages =
            urunTelifBekliyor && !isOwnerSession ? [] : productImagesOnly(product);
          const photoCountBadge = productPhotoCountBadge(quickImages.length);
          const category = String(product.category || "").trim();
          const metadata = normalizeProductMetadata(product.metadata);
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
            : productVariantLabel(product.variants, metadata.templateKey);
          const fulfillmentRegion = String(product.fulfillmentRegion || "").trim();
          const fulfillmentMapUrl = productLocationMapUrl(fulfillmentRegion);
          const storeLocationInput =
            storeDistrictName || storeProvinceName || storeNeighborhoodName || storeLocationText || storeMapsUrl
              ? {
                  district_name: storeDistrictName,
                  province_name: storeProvinceName,
                  neighborhood_name: storeNeighborhoodName,
                  address: storeLocationText,
                  mapsUrl: storeMapsUrl,
                }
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
            !isService && productVariantCount(product.variants, metadata.templateKey) > 1;
          const stokSinirinda = maxQuantity != null && totalProductCartQty >= maxQuantity;
          const whatsappAskUrl = productWhatsappUrl(
            whatsappBaseUrl,
            storeName,
            product.name,
            isService,
            "",
          );

          return (
            <article
              key={product.id || `${product.name}-${index}`}
              className={`vitrin-card urun-karti group relative flex min-w-0 flex-col overflow-hidden rounded-2xl ${vitrinGorunum.yuzey.panel} shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-blue-400/35 hover:shadow-[0_14px_32px_rgba(2,6,23,0.42)]`}
            >
              <a
                href={productUrl}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  setQuickView({ product, images: quickImages, productUrl, productSlug });
                }}
                className="block min-w-0 flex-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
                aria-label={`${product.name} ${isService ? "hizmetini" : "ürününü"} hızlı incele`}
              >
                <div className="urun-karti-gorsel relative flex w-full items-center justify-center overflow-hidden rounded-xl bg-[#0B1730] ring-1 ring-inset ring-[#294D88]/35">
                  {!isService && image && !(urunTelifBekliyor && !isOwnerSession) ? (
                    <Image
                      src={image}
                      alt=""
                      aria-hidden="true"
                      fill
                      sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
                      className="scale-110 object-cover opacity-30 blur-xl"
                    />
                  ) : null}
                  <CatalogProductImage
                    src={image}
                    alt={gorselAlt}
                    emptyLabel={isService ? "Hizmet görseli yok" : "Ürün görseli yok"}
                    {...{ [TELIF_ANAHTARI]: urunTelifBekliyor }}
                    isOwner={isOwnerSession}
                    isService={isService}
                  />
                  {rozet ? (
                    <span className={`absolute left-2 top-2 z-10 max-w-[70%] truncate ${vitrinGorunum.rozet.gorsel} px-2.5 py-1 text-[10px] font-extrabold shadow-md`}>
                      {rozet}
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
                    <div className="hidden h-5 min-h-[20px] items-center sm:flex">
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
                      {product.name}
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
                  </div>
                </div>
              </a>

              <div className="mt-auto">
              {cardFacts.location?.ilceIlMetni ? (
                <div className="hidden px-2.5 pb-1 sm:block">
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
                      className="hidden max-w-full min-w-0 items-center gap-1 rounded-full border border-blue-400/25 bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-200 transition hover:border-blue-400/50 hover:bg-blue-500/20 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 sm:inline-flex"
                      title="Google Maps ile yol tarifi al"
                    >
                      <MapPinIcon className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-words text-left leading-4">
                        {cardFacts.location.rozetMetni ?? cardFacts.location.ilceIlMetni}
                      </span>
                    </TrackedDirectionsLink>
                  ) : (
                    <span className="hidden max-w-full min-w-0 items-center gap-1 rounded-full border border-blue-400/20 bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-200 sm:inline-flex">
                      <MapPinIcon className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-words text-left leading-4">
                        {cardFacts.location.rozetMetni ?? cardFacts.location.ilceIlMetni}
                      </span>
                    </span>
                  )}
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5 px-2.5 pb-1.5 pt-0.5">
                {isService ? (
                  <>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setQuickView({ product, images: quickImages, productUrl, productSlug });
                      }}
                      className={`vitrin-btn-primary flex h-9 min-h-9 w-full items-center justify-center rounded-xl px-2 text-[11px] font-extrabold whitespace-nowrap text-white`}
                    >
                      Hizmeti incele →
                    </button>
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
                        className="flex h-9 min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2 text-[11px] font-extrabold text-emerald-300 transition hover:bg-emerald-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
                      >
                        <WhatsAppIcon size={14} />
                        <span className="truncate">WhatsApp&apos;tan Sor</span>
                      </TrackedWhatsAppLink>
                    ) : null}
                  </>
                ) : tukendi ? (
                  <>
                    <button
                      type="button"
                      disabled
                      className={`flex h-9 min-h-9 w-full items-center justify-center rounded-xl px-2 text-[11px] font-extrabold whitespace-nowrap ${vitrinGorunum.buton.devreDisi}`}
                    >
                      Tükendi
                    </button>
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
                        className="flex h-9 min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2 text-[11px] font-extrabold text-emerald-300 transition hover:bg-emerald-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
                      >
                        <WhatsAppIcon size={14} />
                        <span className="truncate">WhatsApp&apos;tan Sor</span>
                      </TrackedWhatsAppLink>
                    ) : null}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setQuickView({ product, images: quickImages, productUrl, productSlug });
                      }}
                      className={`vitrin-btn-primary flex h-9 min-h-9 w-full items-center justify-center rounded-xl px-2 text-[11px] font-extrabold whitespace-nowrap ${vitrinGorunum.buton.ana}`}
                    >
                      Rafta Ayırt
                    </button>
                    <div className="flex items-center gap-1.5">
                      {hasVariants ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            setQuickView({ product, images: quickImages, productUrl, productSlug });
                          }}
                          aria-label="Seçenekleri gör"
                          className={`relative flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-[11px] font-bold whitespace-nowrap ${vitrinGorunum.buton.ikincil}`}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <circle cx="9" cy="20" r="1.5" />
                            <circle cx="18" cy="20" r="1.5" />
                            <path d="M2 3h3l2.5 12h11l2-8H6" />
                          </svg>
                          <span className="truncate">
                            {totalProductCartQty > 0 ? `Sepette (${totalProductCartQty})` : "Seçenekler"}
                          </span>
                        </button>
                      ) : totalProductCartQty === 0 ? (
                        <button
                          type="button"
                          aria-label="Sepete ekle"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            if (!trackingEnabled) {
                              setQuickView({ product, images: quickImages, productUrl, productSlug });
                              return;
                            }
                            const next = addToVitrinCart(storeSlug, {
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
                            setCartItems(next);
                          }}
                          className={`flex h-8 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-1.5 text-[11px] font-bold whitespace-nowrap sm:gap-1.5 sm:px-2.5 sm:text-xs ${vitrinGorunum.buton.ikincil}`}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <circle cx="9" cy="20" r="1.5" />
                            <circle cx="18" cy="20" r="1.5" />
                            <path d="M2 3h3l2.5 12h11l2-8H6" />
                          </svg>
                          <span className="truncate">Sepete ekle</span>
                        </button>
                      ) : (
                        <div className="flex h-9 min-w-0 flex-1 items-center justify-between rounded-xl border border-blue-500/40 bg-blue-500/10 px-0.5">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              if (!trackingEnabled) {
                                setQuickView({ product, images: quickImages, productUrl, productSlug });
                                return;
                              }
                              const next =
                                totalProductCartQty <= 1
                                  ? removeFromVitrinCart(storeSlug, productSlug, variantKey)
                                  : setVitrinCartQuantity(
                                      storeSlug,
                                      productSlug,
                                      variantKey,
                                      totalProductCartQty - 1,
                                    );
                              setCartItems(next);
                            }}
                            aria-label="Adedi azalt"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base font-black text-white transition active:scale-90"
                          >
                            −
                          </button>
                          <span aria-live="polite" className="text-xs font-extrabold text-white">
                            {totalProductCartQty}
                          </span>
                          <button
                            type="button"
                            disabled={stokSinirinda}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              if (!trackingEnabled) {
                                setQuickView({ product, images: quickImages, productUrl, productSlug });
                                return;
                              }
                              if (stokSinirinda) return;
                              const next = setVitrinCartQuantity(
                                storeSlug,
                                productSlug,
                                variantKey,
                                totalProductCartQty + 1,
                              );
                              setCartItems(next);
                            }}
                            aria-label={stokSinirinda ? "Stok sınırına ulaşıldı" : "Adedi artır"}
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base font-black transition active:scale-90 ${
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
                  </>
                )}
              </div>
              </div>

            </article>
          );
        })}
      </div>

      {(safePage > 1 || hasNext) && (
        <div className="mt-4 flex items-center justify-between gap-3">
          {safePage > 1 ? (
            <a
              href={buildPageUrl(safePage - 1)}
              className="min-h-11 rounded-full border border-white/10 bg-[#15171c] px-5 text-sm font-black text-white/70"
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
              className="min-h-11 rounded-full border border-[#E8A87C]/40 bg-[#E8A87C]/10 px-5 text-sm font-black text-[#E8A87C]"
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
          onClose={() => setQuickView(null)}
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

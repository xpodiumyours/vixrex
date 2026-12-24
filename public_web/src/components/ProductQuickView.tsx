"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import ProductQuickViewBase from "./ProductQuickViewBase";
import { trackDirectionsClick } from "./TrackedContactLink";
import { trackWhatsAppClick } from "./TrackedWhatsAppLink";
import type { RichProductItem } from "@/lib/richProductItem";
import { normalizeProductMetadata, type ProductVariant } from "@/lib/productRichData";
import { productVariantsForTemplate } from "@/lib/productCardPresentation";

interface ProductQuickViewProps {
  product: RichProductItem;
  images: string[];
  productUrl: string;
  productSlug: string;
  storeSlug: string;
  storeName: string;
  whatsappBaseUrl?: string | null;
  storeLocationText?: string | null;
  storeDistrictName?: string | null;
  storeNeighborhoodName?: string | null;
  storeProvinceName?: string | null;
  storeMapsUrl?: string | null;
  trackingEnabled?: boolean;
  isOwner?: boolean;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function ownerPreviewActive(): boolean {
  return typeof document !== "undefined" && Boolean(document.querySelector("[data-vixrex-editable]"));
}

function isWhatsAppUrl(href: string): boolean {
  try {
    const url = new URL(href, window.location.origin);
    return url.hostname === "wa.me" || url.hostname.endsWith(".whatsapp.com");
  } catch {
    return false;
  }
}

function isMapsUrl(href: string): boolean {
  try {
    const url = new URL(href, window.location.origin);
    return url.hostname.includes("google.") && url.pathname.includes("/maps");
  } catch {
    return false;
  }
}

export default function ProductQuickView(props: ProductQuickViewProps) {
  const sessionKey = props.product.id || props.productUrl;
  return <ProductQuickViewSession key={sessionKey} {...props} />;
}

function ProductQuickViewSession({
  product,
  images,
  productUrl,
  productSlug,
  storeSlug,
  storeName,
  whatsappBaseUrl = null,
  storeLocationText = null,
  storeDistrictName = null,
  storeNeighborhoodName = null,
  storeProvinceName = null,
  storeMapsUrl = null,
  trackingEnabled = true,
  isOwner = false,
  onClose,
}: ProductQuickViewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);

  useEffect(() => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const dialog = rootRef.current?.querySelector<HTMLElement>('[role="dialog"]');
    const title = dialog?.querySelector<HTMLElement>("#product-quick-view-title");
    if (title) {
      title.setAttribute("tabindex", "-1");
      title.focus();
    } else {
      dialog?.focus();
    }

    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter((element) => !element.hasAttribute("disabled") && element.getAttribute("aria-hidden") !== "true");
      if (focusable.length === 0) {
        event.preventDefault();
        title?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (active === title || !dialog.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", trapFocus);
    return () => {
      document.removeEventListener("keydown", trapFocus);
      returnFocusRef.current?.focus();
    };
  }, []);

  const qvMeta = normalizeProductMetadata(product.metadata);
  const qvVariants = productVariantsForTemplate(product.variants, qvMeta.templateKey, qvMeta.lunaInvoice);
  const detailUrl = qvVariants.length > 1 && selectedVariant?.id
    ? `${productUrl}?variant=${encodeURIComponent(selectedVariant.id)}`
    : productUrl;

  function handleClickCapture(event: MouseEvent<HTMLDivElement>) {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const anchor = target.closest("a");
    if (!(anchor instanceof HTMLAnchorElement)) return;
    if (!trackingEnabled || ownerPreviewActive()) return;

    const href = anchor.href;
    if (isWhatsAppUrl(href)) {
      trackWhatsAppClick(window.gtag, {
        storeSlug,
        clickLocation: "product_quick_view",
        productSlug,
      });
      return;
    }
    if (isMapsUrl(href)) {
      trackDirectionsClick(window.gtag, {
        storeSlug,
        clickLocation: "product_quick_view",
        productSlug,
      });
    }
  }

  return (
    <div ref={rootRef} onClickCapture={handleClickCapture}>
      <ProductQuickViewBase
        product={product}
        images={images}
        productUrl={detailUrl}
        storeName={storeName}
        storeSlug={storeSlug}
        productSlug={productSlug}
        commerceEnabled={trackingEnabled}
        whatsappBaseUrl={whatsappBaseUrl}
        storeLocationText={storeLocationText}
        storeDistrictName={storeDistrictName}
        storeNeighborhoodName={storeNeighborhoodName}
        storeProvinceName={storeProvinceName}
        storeMapsUrl={storeMapsUrl}
        isOwner={isOwner}
        onSelectedVariantChange={setSelectedVariant}
        onClose={onClose}
      />
    </div>
  );
}

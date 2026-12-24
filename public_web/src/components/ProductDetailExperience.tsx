"use client";

import { Suspense, type MouseEvent } from "react";
import { useSearchParams } from "next/navigation";
import ProductDetailExperienceBase from "./ProductDetailExperienceBase";
import { trackDirectionsClick } from "./TrackedContactLink";
import type { RichProductItem } from "@/lib/richProductItem";
import type { ProductQuickFact } from "@/lib/productCardPresentation";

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
}

function isMapsUrl(href: string): boolean {
  try {
    const url = new URL(href, window.location.origin);
    return url.hostname.includes("google.") && url.pathname.includes("/maps");
  } catch {
    return false;
  }
}

function ProductDetailSearchParamsReader(props: ProductDetailExperienceProps) {
  const searchParams = useSearchParams();
  const selectedVariantId = searchParams.get("variant")?.trim() || "";
  return (
    <ProductDetailExperienceBase
      key={`${props.product.id || props.productSlug}:${selectedVariantId}`}
      {...props}
      initialVariantId={selectedVariantId || null}
    />
  );
}

export default function ProductDetailExperience(props: ProductDetailExperienceProps) {
  function handleClickCapture(event: MouseEvent<HTMLDivElement>) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest("a");
    if (!(anchor instanceof HTMLAnchorElement) || !isMapsUrl(anchor.href)) return;
    trackDirectionsClick(window.gtag, {
      storeSlug: props.storeSlug,
      clickLocation: "product_detail",
      productSlug: props.productSlug,
    });
  }

  return (
    <div onClickCapture={handleClickCapture}>
      <Suspense fallback={<ProductDetailExperienceBase {...props} initialVariantId={null} />}>
        <ProductDetailSearchParamsReader {...props} />
      </Suspense>
    </div>
  );
}

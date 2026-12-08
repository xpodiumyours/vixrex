import { buildSiteUrl } from "./siteUrl";
import { normalizeGoogleGtin, parseProductPriceAmount } from "./productStructuredData";
import { kural32TemizKonumMetni } from "./productCardPresentation";

const CANONICAL_STORE_CODE_RE = /^VIXREX-[0-9A-F]{8}$/;
const MERCHANT_API_TIMEOUT_MS = 10_000;

export interface MerchantLocalProductInput {
  storeId: string;
  googleStoreCode?: string | null;
  storeSlug: string;
  isStorePublished: boolean;
  isDemoStore: boolean;
  productId: string;
  productSlug: string;
  title: string;
  description?: string | null;
  brand?: string | null;
  barcode?: string | null;
  sku?: string | null;
  priceAmount?: number | null;
  priceText?: string;
  currency?: string | null;
  imageUrls: readonly string[];
  copyrightPending?: boolean;
  stockQuantity?: number | null;
  stockStatus?: string | null;
}

export interface MerchantMcaCredentials {
  merchantAccountId: string;
  dataSourceName: string;
  accessToken: string;
}

export type MerchantLocalSyncOutcome =
  | {
      ok: true;
      storeCode: string;
      offerId: string;
      availability: "in_store" | "out_of_stock";
      productResourceName: string;
    }
  | {
      ok: false;
      reason:
        | "STORE_NOT_ELIGIBLE"
        | "PRODUCT_IMAGE_OR_RIGHTS_MISSING"
        | "PRODUCT_PRICE_MISSING"
        | "INVALID_CREDENTIALS"
        | "MERCHANT_PRODUCT_INSERT_FAILED"
        | "MERCHANT_INVENTORY_INSERT_FAILED";
      status?: number;
    };

export function resolveCanonicalMerchantStoreCode(
  storeId: string,
  googleStoreCode?: string | null,
): string {
  const existing =
    typeof googleStoreCode === "string" ? googleStoreCode.trim().toUpperCase() : "";
  if (CANONICAL_STORE_CODE_RE.test(existing)) {
    return existing;
  }
  const hex = String(storeId || "")
    .replace(/[^0-9a-fA-F]/g, "")
    .slice(0, 8)
    .toUpperCase();
  return `VIXREX-${hex.padEnd(8, "0")}`;
}

function resolvePriceMicros(
  priceAmount?: number | null,
  priceText?: string,
): string | null {
  const numeric =
    typeof priceAmount === "number" && Number.isFinite(priceAmount) && priceAmount > 0
      ? priceAmount
      : Number(parseProductPriceAmount(priceText) ?? NaN);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return String(Math.round(numeric * 1_000_000));
}

function resolveLocalAvailability(
  stockQuantity?: number | null,
  stockStatus?: string | null,
): "in_store" | "out_of_stock" {
  if (typeof stockQuantity === "number" && Number.isFinite(stockQuantity)) {
    return stockQuantity > 0 ? "in_store" : "out_of_stock";
  }
  const normalized = String(stockStatus ?? "")
    .trim()
    .toLocaleLowerCase("tr-TR");
  if (
    normalized &&
    ["tükendi", "stokta yok", "mevcut değil", "mevcut degil", "out of stock"].some((tok) =>
      normalized.includes(tok),
    )
  ) {
    return "out_of_stock";
  }
  return "in_store";
}

export function buildMerchantApiV1Payloads(input: MerchantLocalProductInput):
  | {
      ok: true;
      storeCode: string;
      offerId: string;
      contentLanguage: "tr";
      feedLabel: "TR";
      availability: "in_store" | "out_of_stock";
      productInputBody: Record<string, unknown>;
      localInventoryBody: Record<string, unknown>;
    }
  | {
      ok: false;
      reason:
        | "STORE_NOT_ELIGIBLE"
        | "PRODUCT_IMAGE_OR_RIGHTS_MISSING"
        | "PRODUCT_PRICE_MISSING";
    } {
  if (!input.isStorePublished || input.isDemoStore || !input.storeSlug.trim()) {
    return { ok: false, reason: "STORE_NOT_ELIGIBLE" };
  }
  if (input.copyrightPending === true) {
    return { ok: false, reason: "PRODUCT_IMAGE_OR_RIGHTS_MISSING" };
  }
  const cleanImages = input.imageUrls
    .map((u) => String(u || "").trim())
    .filter((u) => /^https:\/\//i.test(u));
  if (cleanImages.length === 0) {
    return { ok: false, reason: "PRODUCT_IMAGE_OR_RIGHTS_MISSING" };
  }

  const amountMicros = resolvePriceMicros(input.priceAmount, input.priceText);
  if (!amountMicros) {
    return { ok: false, reason: "PRODUCT_PRICE_MISSING" };
  }

  const storeCode = resolveCanonicalMerchantStoreCode(
    input.storeId,
    input.googleStoreCode,
  );
  const cleanTitle = kural32TemizKonumMetni(input.title) || input.title.trim();
  const cleanDesc =
    kural32TemizKonumMetni(input.description ?? "") || cleanTitle;
  const cleanBrand = kural32TemizKonumMetni(input.brand ?? "") || undefined;
  const gtin = normalizeGoogleGtin(input.barcode);
  const mpn = input.sku?.trim() || undefined;
  const currencyCode = (input.currency || "TRY").trim().toUpperCase();
  const offerId = `${storeCode}-${input.productId.trim()}`.slice(0, 50);
  const productUrl = buildSiteUrl(
    `/v/${encodeURIComponent(input.storeSlug.trim())}/urun/${encodeURIComponent(input.productSlug.trim())}`,
  );
  const availability = resolveLocalAvailability(
    input.stockQuantity,
    input.stockStatus,
  );

  const productAttributes: Record<string, unknown> = {
    title: cleanTitle,
    description: cleanDesc,
    link: productUrl,
    imageLink: cleanImages[0],
    ...(cleanImages.length > 1
      ? { additionalImageLinks: cleanImages.slice(1, 10) }
      : {}),
    condition: "new",
    price: {
      amountMicros,
      currencyCode,
    },
    ...(cleanBrand ? { brand: cleanBrand } : {}),
    ...(gtin ? { gtins: [gtin] } : {}),
    ...(mpn ? { mpn } : {}),
    ...(!gtin && !cleanBrand ? { identifierExists: false } : {}),
  };

  const productInputBody: Record<string, unknown> = {
    offerId,
    contentLanguage: "tr",
    feedLabel: "TR",
    productAttributes,
  };

  const localInventoryBody: Record<string, unknown> = {
    storeCode,
    localInventoryAttributes: {
      availability,
      price: {
        amountMicros,
        currencyCode,
      },
      ...(typeof input.stockQuantity === "number" &&
      Number.isInteger(input.stockQuantity) &&
      input.stockQuantity >= 0
        ? { quantity: String(input.stockQuantity) }
        : {}),
    },
  };

  return {
    ok: true,
    storeCode,
    offerId,
    contentLanguage: "tr",
    feedLabel: "TR",
    availability,
    productInputBody,
    localInventoryBody,
  };
}

export async function syncLocalProductToGoogleMerchantV1(
  credentials: MerchantMcaCredentials,
  input: MerchantLocalProductInput,
): Promise<MerchantLocalSyncOutcome> {
  const accountId = credentials.merchantAccountId.trim().replace(/^accounts\//, "");
  const dataSource = credentials.dataSourceName.trim();
  const token = credentials.accessToken.trim();
  if (!accountId || !/^\d+$/.test(accountId) || !dataSource || !token) {
    return { ok: false, reason: "INVALID_CREDENTIALS" };
  }

  const built = buildMerchantApiV1Payloads(input);
  if (!built.ok) {
    return built;
  }

  let productRes: Response;
  try {
    productRes = await fetch(
      `https://merchantapi.googleapis.com/products/v1/accounts/${accountId}/productInputs:insert?dataSource=${encodeURIComponent(dataSource)}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(built.productInputBody),
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      },
    );
  } catch {
    return { ok: false, reason: "MERCHANT_PRODUCT_INSERT_FAILED", status: 0 };
  }

  if (!productRes.ok) {
    return {
      ok: false,
      reason: "MERCHANT_PRODUCT_INSERT_FAILED",
      status: productRes.status,
    };
  }

  const productKey = `${built.contentLanguage}~${built.feedLabel}~${built.offerId}`;
  let invRes: Response;
  try {
    invRes = await fetch(
      `https://merchantapi.googleapis.com/inventories/v1/accounts/${accountId}/products/${encodeURIComponent(productKey)}/localInventories:insert`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(built.localInventoryBody),
        signal: AbortSignal.timeout(MERCHANT_API_TIMEOUT_MS),
      },
    );
  } catch {
    return { ok: false, reason: "MERCHANT_INVENTORY_INSERT_FAILED", status: 0 };
  }

  if (!invRes.ok) {
    return {
      ok: false,
      reason: "MERCHANT_INVENTORY_INSERT_FAILED",
      status: invRes.status,
    };
  }

  return {
    ok: true,
    storeCode: built.storeCode,
    offerId: built.offerId,
    availability: built.availability,
    productResourceName: `accounts/${accountId}/products/${productKey}`,
  };
}

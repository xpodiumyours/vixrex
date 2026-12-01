import "server-only";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { gorselIzinBekliyorMu } from "@/lib/faturaGorselHakDenetimi";

export interface SiparisOzetKalemi {
  product_slug: string;
  name: string;
  quantity: number;
  unit_price: number | null;
  variant: string | null;
  image_url: string | null;
}

export interface SiparisOzetVerisi {
  orderKey: string;
  shortCode: string;
  createdAt: string;
  totalQuantity: number;
  totalAmount: number | null;
  store: {
    id: string;
    slug: string;
    name: string;
    logoUrl: string | null;
    shelfImageUrl: string | null;
  };
  items: SiparisOzetKalemi[];
}

interface RawOrderRow {
  order_key: string;
  total_quantity: number;
  total_amount: number | string | null;
  items: unknown;
  created_at: string;
}

interface RawStoreRow {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  shelf_image_url: string | null;
}

interface RawProductImageRow {
  slug: string;
  image_urls: unknown;
  source_type: string | null;
  fatura_kanit: unknown;
}

export function formatOrderShortCodeServer(orderKey: string): string {
  const cleaned = orderKey.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return cleaned.length >= 8 ? cleaned.slice(0, 8) : cleaned || "SIPARIS";
}

function firstValidImageUrl(raw: unknown): string | null {
  if (!Array.isArray(raw)) return null;
  for (const entry of raw) {
    if (typeof entry === "string" && entry.trim().startsWith("http")) {
      return entry.trim();
    }
  }
  return null;
}

export async function getVitrinSiparisOzeti(
  storeSlug: string,
  orderKey: string,
): Promise<SiparisOzetVerisi | null> {
  const cleanSlug = storeSlug.trim();
  const cleanKey = orderKey.trim();
  if (!cleanSlug || cleanKey.length < 8 || cleanKey.length > 64) {
    return null;
  }

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return null;
  }

  const { data: store, error: storeError } = await admin
    .from("stores")
    .select("id,slug,name,logo_url,shelf_image_url")
    .eq("slug", cleanSlug)
    .eq("is_published", true)
    .maybeSingle<RawStoreRow>();

  if (storeError || !store?.id) return null;

  const { data: order, error: orderError } = await admin
    .from("vitrin_whatsapp_orders")
    .select("order_key,total_quantity,total_amount,items,created_at")
    .eq("store_id", store.id)
    .eq("order_key", cleanKey)
    .maybeSingle<RawOrderRow>();

  if (orderError || !order) return null;

  const rawItems = Array.isArray(order.items) ? order.items : [];
  const parsedItems = rawItems
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry) => {
      const unitRaw = entry.unit_price;
      const unitNum =
        typeof unitRaw === "number"
          ? unitRaw
          : typeof unitRaw === "string" && unitRaw.trim() !== ""
            ? Number(unitRaw)
            : null;
      return {
        product_slug: typeof entry.product_slug === "string" ? entry.product_slug.trim() : "",
        name: typeof entry.name === "string" ? entry.name.trim() : "Ürün",
        quantity:
          typeof entry.quantity === "number" && Number.isFinite(entry.quantity)
            ? Math.max(1, Math.round(entry.quantity))
            : 1,
        unit_price: unitNum != null && Number.isFinite(unitNum) && unitNum > 0 ? unitNum : null,
        variant: typeof entry.variant === "string" && entry.variant.trim() ? entry.variant.trim() : null,
      };
    });

  const slugs = Array.from(
    new Set(parsedItems.map((item) => item.product_slug).filter(Boolean)),
  );

  const imageBySlug = new Map<string, string>();
  if (slugs.length > 0) {
    const { data: products } = await admin
      .from("products")
      .select("slug,image_urls,source_type,fatura_kanit")
      .eq("store_id", store.id)
      .in("slug", slugs)
      .returns<RawProductImageRow[]>();

    for (const prod of products ?? []) {
      const telifMaskeli =
        prod.source_type === "invoice" && gorselIzinBekliyorMu(prod.fatura_kanit) === true;
      if (telifMaskeli) continue;
      const url = firstValidImageUrl(prod.image_urls);
      if (url) imageBySlug.set(prod.slug, url);
    }
  }

  const totalAmountNum =
    order.total_amount == null
      ? null
      : Number.isFinite(Number(order.total_amount)) && Number(order.total_amount) > 0
        ? Number(order.total_amount)
        : null;

  return {
    orderKey: order.order_key,
    shortCode: formatOrderShortCodeServer(order.order_key),
    createdAt: order.created_at,
    totalQuantity: order.total_quantity,
    totalAmount: totalAmountNum,
    store: {
      id: store.id,
      slug: store.slug,
      name: store.name,
      logoUrl: store.logo_url,
      shelfImageUrl: store.shelf_image_url,
    },
    items: parsedItems.map((item) => ({
      ...item,
      image_url: imageBySlug.get(item.product_slug) ?? null,
    })),
  };
}

import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { formatOrderShortCodeServer } from "@/lib/vitrinSiparisOzet";

export const dynamic = "force-dynamic";

const ONESIGNAL_URL = "https://api.onesignal.com/notifications";

interface IncomingItem {
  product_slug: string;
  name: string;
  quantity: number;
  unit_price: number | null;
  variant: string | null;
}

interface IncomingBody {
  storeSlug?: unknown;
  sessionKey?: unknown;
  orderKey?: unknown;
  items?: unknown;
  totalQuantity?: unknown;
  totalAmount?: unknown;
}

function sanitizeItems(raw: unknown): IncomingItem[] {
  if (!Array.isArray(raw)) return [];
  const out: IncomingItem[] = [];
  for (const entry of raw.slice(0, 200)) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const name = typeof rec.name === "string" ? rec.name.trim().slice(0, 180) : "";
    if (!name) continue;
    const productSlug =
      typeof rec.product_slug === "string" ? rec.product_slug.trim().slice(0, 120) : "";
    const qtyRaw = Number(rec.quantity);
    const quantity = Number.isFinite(qtyRaw) ? Math.max(1, Math.min(999, Math.round(qtyRaw))) : 1;
    const priceRaw = rec.unit_price == null ? null : Number(rec.unit_price);
    const unitPrice =
      priceRaw != null && Number.isFinite(priceRaw) && priceRaw > 0 ? priceRaw : null;
    const variant =
      typeof rec.variant === "string" && rec.variant.trim()
        ? rec.variant.trim().slice(0, 180)
        : null;
    out.push({
      product_slug: productSlug,
      name,
      quantity,
      unit_price: unitPrice,
      variant,
    });
  }
  return out;
}

async function sendOwnerOrderPush(args: {
  userId: string;
  storeSlug: string;
  orderKey: string;
  title: string;
  body: string;
}) {
  const appId = process.env.ONESIGNAL_APP_ID?.trim();
  const restKey = process.env.ONESIGNAL_REST_API_KEY?.trim();
  if (!appId || !restKey) return;

  try {
    const res = await fetch(ONESIGNAL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Authorization: `Key ${restKey}`,
      },
      body: JSON.stringify({
        app_id: appId,
        include_aliases: { external_id: [args.userId] },
        target_channel: "push",
        headings: { en: args.title, tr: args.title },
        contents: { en: args.body, tr: args.body },
        data: {
          type: "order",
          storeSlug: args.storeSlug,
          slug: args.storeSlug,
          orderKey: args.orderKey,
        },
      }),
    });
    if (!res.ok) {
      console.error(
        "[api/vitrin-siparis] OneSignal bildirimi başarısız:",
        args.storeSlug,
        res.status,
      );
    }
  } catch (err) {
    console.error("[api/vitrin-siparis] OneSignal hatası:", args.storeSlug, err);
  }
}

export async function POST(req: NextRequest) {
  let payload: IncomingBody;
  try {
    payload = (await req.json()) as IncomingBody;
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }

  const storeSlug = typeof payload.storeSlug === "string" ? payload.storeSlug.trim() : "";
  const sessionKey = typeof payload.sessionKey === "string" ? payload.sessionKey.trim() : "";
  const orderKey = typeof payload.orderKey === "string" ? payload.orderKey.trim() : "";
  const items = sanitizeItems(payload.items);

  if (
    !storeSlug ||
    sessionKey.length < 16 ||
    orderKey.length < 8 ||
    orderKey.length > 64 ||
    items.length === 0
  ) {
    return NextResponse.json({ error: "Eksik veya geçersiz sipariş verisi" }, { status: 400 });
  }

  const rawQty = Number(payload.totalQuantity);
  const totalQuantity = Number.isFinite(rawQty)
    ? Math.max(1, Math.min(99999, Math.round(rawQty)))
    : items.reduce((acc, item) => acc + item.quantity, 0);

  const rawAmount = payload.totalAmount == null ? null : Number(payload.totalAmount);
  const totalAmount =
    rawAmount != null && Number.isFinite(rawAmount) && rawAmount > 0 ? rawAmount : null;

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json({ error: "Sunucu yapılandırması eksik" }, { status: 503 });
  }

  const { error: rpcError } = await admin.rpc("record_vitrin_whatsapp_order", {
    p_store_slug: storeSlug,
    p_session_key: sessionKey,
    p_order_key: orderKey,
    p_items: items,
    p_total_quantity: totalQuantity,
    p_total_amount: totalAmount,
  });

  if (rpcError) {
    console.error("[api/vitrin-siparis] sipariş kaydı başarısız:", rpcError.message);
    return NextResponse.json({ error: "Sipariş kaydedilemedi" }, { status: 500 });
  }

  // Esnafın bildirim kutusuna ve OneSignal push kanalına sipariş uyarısı düşür.
  const { data: store } = await admin
    .from("stores")
    .select("slug,name,user_id")
    .eq("slug", storeSlug)
    .eq("is_published", true)
    .maybeSingle<{ slug: string; name: string; user_id: string | null }>();

  if (store?.user_id) {
    const shortCode = formatOrderShortCodeServer(orderKey);
    const firstNames = items
      .slice(0, 2)
      .map((item) => `${item.quantity}× ${item.name}`)
      .join(", ");
    const extraCount = items.length > 2 ? ` +${items.length - 2} ürün` : "";
    const amountText =
      totalAmount != null
        ? ` · ${totalAmount.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TL`
        : "";
    const title = `Yeni WhatsApp siparişi (#${shortCode})`;
    const body = `${firstNames}${extraCount} (${totalQuantity} adet${amountText}) — ${store.name}`.slice(
      0,
      950,
    );

    const { error: inboxError } = await admin.from("notification_inbox").upsert(
      {
        user_id: store.user_id,
        id: `order-${orderKey}`,
        title,
        body,
        store_slug: store.slug,
        type: "order",
      },
      { onConflict: "user_id,id", ignoreDuplicates: true },
    );

    if (inboxError) {
      console.error("[api/vitrin-siparis] bildirim kutusu kaydı başarısız:", inboxError.message);
    }

    await sendOwnerOrderPush({
      userId: store.user_id,
      storeSlug: store.slug,
      orderKey,
      title,
      body,
    });
  }

  return NextResponse.json({ ok: true });
}

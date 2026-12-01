import { supabase } from "@/lib/supabase";
import { gorselIzinBekliyorMu } from "@/lib/faturaGorselHakDenetimi";
import { tutarYazisi } from "@/lib/productCardPresentation";
import { renderSafeOgImage } from "@/lib/ogImageRender";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Vixrex ürün önizlemesi";

interface StoreOgRow {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  shelf_image_url: string | null;
}

interface ProductOgRow {
  id: string;
  name: string;
  price_text: string | null;
  price_amount: number | null;
  image_urls: unknown;
  source_type: string | null;
  fatura_kanit: unknown;
}

function firstHttpsUrl(raw: unknown): string | null {
  if (!Array.isArray(raw)) return null;
  for (const item of raw) {
    if (typeof item === "string" && item.trim().startsWith("https://")) {
      return item.trim();
    }
  }
  return null;
}

function safeHttps(raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim();
  return value.startsWith("https://") ? value : null;
}

export default async function ProductOpengraphImage({
  params,
}: {
  params: Promise<{ slug: string; productSlug: string }>;
}) {
  const { slug, productSlug } = await params;

  let storeName = "Vixrex Vitrin";
  let productName = "Ürün Detayı";
  let priceLabel = "";
  let imageUrl: string | null = null;

  try {
    const { data: store } = await supabase
      .from("stores")
      .select("id,slug,name,logo_url,shelf_image_url")
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle<StoreOgRow>();

    if (store?.id) {
      storeName = store.name;
      const { data: product } = await supabase
        .from("products")
        .select("id,name,price_text,price_amount,image_urls,source_type,fatura_kanit")
        .eq("store_id", store.id)
        .eq("slug", productSlug)
        .eq("is_active", true)
        .eq("is_visible", true)
        .maybeSingle<ProductOgRow>();

      if (product?.name) {
        productName = product.name.trim();
        if (product.price_amount != null && Number.isFinite(Number(product.price_amount)) && Number(product.price_amount) > 0) {
          priceLabel = tutarYazisi(Number(product.price_amount));
        } else if (product.price_text?.trim()) {
          priceLabel = product.price_text.trim();
        }

        const telifMaskeli =
          product.source_type === "invoice" && gorselIzinBekliyorMu(product.fatura_kanit) === true;
        imageUrl = telifMaskeli
          ? safeHttps(store.shelf_image_url) || safeHttps(store.logo_url)
          : firstHttpsUrl(product.image_urls) || safeHttps(store.shelf_image_url) || safeHttps(store.logo_url);
      }
    }
  } catch {
    // Varsayılan sade karta düş
  }

  return renderSafeOgImage({
    size,
    contentType,
    hasImages: Boolean(imageUrl),
    renderCard: (includeImages) => {
      const visibleImageUrl = includeImages ? imageUrl : null;
      return (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            backgroundColor: "#FFFFFF",
            color: "#111827",
            padding: 40,
            gap: 40,
            alignItems: "center",
          }}
        >
          <div
            style={{
              width: 540,
              height: 550,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#FFFFFF",
              border: "2px solid #E5E7EB",
              borderRadius: 28,
              overflow: "hidden",
              padding: 16,
            }}
          >
            {visibleImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={visibleImageUrl}
                alt=""
                width={508}
                height={518}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                }}
              />
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#147DFF",
                  fontSize: 42,
                  fontWeight: 800,
                }}
              >
                VIXREX
              </div>
            )}
          </div>

          <div
            style={{
              flex: 1,
              height: 550,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              paddingTop: 12,
              paddingBottom: 12,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  fontSize: 24,
                  fontWeight: 800,
                  color: "#147DFF",
                  letterSpacing: 3,
                }}
              >
                VIXREX
              </div>
              <div
                style={{
                  fontSize: 28,
                  fontWeight: 600,
                  color: "#4B5563",
                }}
              >
                {storeName.slice(0, 48)}
              </div>
              <div
                style={{
                  fontSize: 50,
                  fontWeight: 800,
                  lineHeight: 1.15,
                  color: "#111827",
                }}
              >
                {productName.slice(0, 72)}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {priceLabel ? (
                <div
                  style={{
                    display: "flex",
                    alignSelf: "flex-start",
                    backgroundColor: "#147DFF",
                    color: "#FFFFFF",
                    fontSize: 38,
                    fontWeight: 800,
                    padding: "14px 28px",
                    borderRadius: 18,
                  }}
                >
                  {priceLabel}
                </div>
              ) : null}
              <div
                style={{
                  fontSize: 22,
                  color: "#6B7280",
                  fontWeight: 600,
                }}
              >
                vixrex.com · WhatsApp ile doğrudan iletişim
              </div>
            </div>
          </div>
        </div>
      );
    },
  });
}

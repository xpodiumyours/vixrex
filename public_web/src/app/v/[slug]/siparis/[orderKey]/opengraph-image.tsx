import { getVitrinSiparisOzeti, type SiparisOzetVerisi } from "@/lib/vitrinSiparisOzet";
import { tutarYazisi } from "@/lib/productCardPresentation";
import { ogFiyatEtiketi, ogGorselListesiniHazirla, renderSafeOgImage } from "@/lib/ogImageRender";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Vixrex WhatsApp sipariş özeti";

export default async function SiparisOpengraphImage({
  params,
}: {
  params: Promise<{ slug: string; orderKey: string }>;
}) {
  const { slug, orderKey } = await params;
  let order: SiparisOzetVerisi | null = null;
  try {
    order = await getVitrinSiparisOzeti(slug, orderKey);
  } catch {
    order = null;
  }

  const storeName = order?.store.name || "Vixrex Vitrin";
  const shortCode = order?.shortCode || "SIPARIS";
  const totalQuantity = order?.totalQuantity ?? 0;
  const totalAmountLabel =
    order?.totalAmount != null ? ogFiyatEtiketi(tutarYazisi(order.totalAmount)) : "";
  const images = (order?.items ?? [])
    .map((item) => item.image_url)
    .filter((url): url is string => Boolean(url && url.startsWith("https://")))
    .slice(0, 4);

  const itemPreviewLines = (order?.items ?? [])
    .slice(0, 3)
    .map((item) => `${item.quantity}× ${item.name.slice(0, 34)}`);
  const remainingCount = Math.max(0, (order?.items.length ?? 0) - 3);

  const hazirGorseller = images.length > 0 ? await ogGorselListesiniHazirla(images) : [];

  return renderSafeOgImage({
    size,
    contentType,
    hasImages: hazirGorseller.length > 0,
    renderCard: (includeImages) => {
      const visibleImages = includeImages ? hazirGorseller : [];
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
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "center",
              gap: 14,
              backgroundColor: "#F9FAFB",
              border: "2px solid #E5E7EB",
              borderRadius: 28,
              padding: 18,
            }}
          >
            {visibleImages.length === 1 ? (
              <div
                style={{
                  width: 500,
                  height: 510,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "#FFFFFF",
                  borderRadius: 20,
                  padding: 12,
                }}
              >
                <img
                  src={visibleImages[0]}
                  alt=""
                  width={476}
                  height={486}
                  style={{ width: "100%", height: "100%", objectFit: "contain" }}
                />
              </div>
            ) : visibleImages.length >= 2 ? (
              visibleImages.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  style={{
                    width: 243,
                    height: visibleImages.length === 2 ? 510 : 248,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: "#FFFFFF",
                    borderRadius: 18,
                    border: "1px solid #E5E7EB",
                    padding: 8,
                  }}
                >
                    <img
                    src={url}
                    alt=""
                    width={227}
                    height={visibleImages.length === 2 ? 494 : 232}
                    style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  />
                </div>
              ))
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
              paddingTop: 8,
              paddingBottom: 8,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 800,
                  color: "#147DFF",
                  letterSpacing: 3,
                }}
              >
                VIXREX · SİPARİŞ ÖZETİ
              </div>
              <div style={{ fontSize: 30, fontWeight: 700, color: "#374151" }}>
                {storeName.slice(0, 44)}
              </div>
              <div style={{ fontSize: 44, fontWeight: 800, color: "#111827" }}>
                #{shortCode} · {totalQuantity} ürün
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
                {itemPreviewLines.map((line, i) => (
                  <div key={i} style={{ fontSize: 24, color: "#4B5563", fontWeight: 600 }}>
                    • {line}
                  </div>
                ))}
                {remainingCount > 0 ? (
                  <div style={{ fontSize: 22, color: "#6B7280", fontWeight: 600 }}>
                    + {remainingCount} ürün daha
                  </div>
                ) : null}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {totalAmountLabel ? (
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
                  {totalAmountLabel}
                </div>
              ) : null}
              <div style={{ fontSize: 22, color: "#6B7280", fontWeight: 600 }}>
                Tüm ürün fotoğrafları ve detaylar için dokunun
              </div>
            </div>
          </div>
        </div>
      );
    },
  });
}

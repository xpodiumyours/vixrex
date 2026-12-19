import { describe, expect, it } from "vitest";
import {
  PUBLIC_PRODUCT_FEED_PAGE_SIZE,
  buildPublicFeedItems,
  feedSayfaParametresi,
  renderAiProductCatalogJson,
  renderMerchantRssXml,
  sayfaliFeedDilimi,
  type PublicFeedItem,
} from "@/lib/publicProductFeed";

const store = {
  id: "11111111-2222-3333-4444-555555555555",
  slug: "ornek-magaza",
  name: "Ornek Magaza",
  province_name: "Amasya",
  district_name: "Merzifon",
  neighborhood_name: "Merkez",
  address: "Cumhuriyet Caddesi No: 12",
  is_demo: false,
};

function urun(no: number) {
  return {
    id: `prod-${no}`,
    store_id: store.id,
    slug: `urun-${no}`,
    name: `Ürün ${no}`,
    brand: "VixMarka",
    barcode: null,
    price_amount: 199.9,
    currency: "TRY",
    stock_status: "in_stock",
    stock_quantity: 3,
    image_urls: [`https://cdn.example.com/${no}.jpg`],
    variants: [],
    metadata: {},
    description: `Açıklama ${no}`,
    is_active: true,
    is_visible: true,
  };
}

describe("publicProductFeed sayfalama ve 500 tavanının kaldırılması", () => {
  it("500 ürün tavanını aşan tüm ürünleri üretir", () => {
    const urunler = Array.from({ length: 505 }, (_, i) => urun(i + 1));
    const items = buildPublicFeedItems([store], urunler);

    expect(items).toHaveLength(505);
    expect(items.some((item) => item.title === "Ürün 505")).toBe(true);
  });

  it("2500 ürünlük güvenli dilimlerle sayfalar ve hasMore bilgisini doğru üretir", () => {
    const items = Array.from({ length: 6000 }, (_, i) => ({
      id: `item-${i}`,
    })) as unknown as PublicFeedItem[];

    const ilk = sayfaliFeedDilimi(items, 1);
    expect(PUBLIC_PRODUCT_FEED_PAGE_SIZE).toBe(2500);
    expect(ilk.items).toHaveLength(2500);
    expect(ilk.page).toBe(1);
    expect(ilk.pageSize).toBe(2500);
    expect(ilk.hasMore).toBe(true);
    expect(ilk.total).toBe(6000);

    const ucuncu = sayfaliFeedDilimi(items, 3);
    expect(ucuncu.items).toHaveLength(1000);
    expect(ucuncu.hasMore).toBe(false);
    expect(ucuncu.items[0].id).toBe("item-5000");
  });

  it("feedSayfaParametresi geçerli sayfayı okur, geçersizde 1 döner", () => {
    expect(
      feedSayfaParametresi(new Request("https://vixrex.test/feeds/products.json?page=2")),
    ).toBe(2);
    expect(
      feedSayfaParametresi(new Request("https://vixrex.test/feeds/products.json")),
    ).toBe(1);
    expect(
      feedSayfaParametresi(new Request("https://vixrex.test/feeds/products.json?page=0")),
    ).toBe(1);
    expect(
      feedSayfaParametresi(new Request("https://vixrex.test/feeds/products.json?page=abc")),
    ).toBe(1);
    expect(feedSayfaParametresi()).toBe(1);
  });

  it("AI katalog JSON'u mevcut alanları korurken 2026 alanlarını ve sayfa bilgisini ekler", () => {
    const items = buildPublicFeedItems(
      [store],
      [
        {
          ...urun(1),
          variants: [
            {
              id: "v1",
              priceAmount: 199.9,
              stockQuantity: 2,
              imageUrls: ["https://cdn.example.com/v1.jpg"],
              options: { size: "M" },
            },
            {
              id: "v2",
              priceAmount: 209.9,
              stockQuantity: 1,
              imageUrls: ["https://cdn.example.com/v2.jpg"],
              options: { size: "L" },
            },
          ],
        },
      ],
    );
    expect(items).toHaveLength(2);

    const json = renderAiProductCatalogJson(items, {
      page: 2,
      pageSize: 2500,
      hasMore: true,
      total: 6000,
    });

    expect(json.version).toBe("1.0");
    expect(json.platform).toBe("Vixrex");
    expect(json.enable_search).toBe(true);
    expect(json.enable_checkout).toBe(false);
    expect(json.pickup_reserve_hours).toBe(2);
    expect(json.page).toBe(2);
    expect(json.pageSize).toBe(2500);
    expect(json.hasMore).toBe(true);
    expect(json.nextPageUrl).toContain("/feeds/products.json?page=3");
    expect(json.itemCount).toBe(2);

    const ilk = json.items[0];
    expect(ilk.id).toBe("prod-1:v1");
    expect(ilk.item_id).toBe("prod-1:v1");
    expect(ilk.item_group_id).toBe("prod-1");
    expect(ilk.group_id).toBe("prod-1");
    expect(ilk.listing_has_variations).toBe(true);
    expect(ilk.image_url).toBe("https://cdn.example.com/v1.jpg");
    expect(ilk.price).toBe("199.90 TRY");
    expect(ilk.formatted_price).toBe("199.9 TRY");
    expect(ilk.seller_name).toBe("Ornek Magaza");
    expect(ilk.store_name).toBe("Ornek Magaza");
    expect(ilk.currency).toBe("TRY");
    expect(ilk.pickup_method).toBe("reserve");
    expect(ilk.pickup_sla).toBe("same day");
  });

  it("son sayfada nextPageUrl null olur ve tek ürünlü kayıtta varyasyon bayrağı false kalır", () => {
    const items = buildPublicFeedItems([store], [urun(1)]);
    const json = renderAiProductCatalogJson(items, {
      page: 1,
      pageSize: 2500,
      hasMore: false,
      total: 1,
    });

    expect(json.nextPageUrl).toBeNull();
    expect(json.items[0].group_id).toBeNull();
    expect(json.items[0].listing_has_variations).toBe(false);
  });

  it("merchant XML dilimlenen öğeleri aynı alanlarla üretmeye devam eder", () => {
    const items = buildPublicFeedItems([store], [urun(1)]);
    const xml = renderMerchantRssXml(items);
    expect(xml).toContain("<g:id>prod-1</g:id>");
    expect(xml).toContain("<g:price>199.9 TRY</g:price>");
    expect(xml).toContain("<g:pickup_method>reserve</g:pickup_method>");
  });
});

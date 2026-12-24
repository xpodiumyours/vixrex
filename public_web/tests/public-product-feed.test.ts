import { describe, expect, it } from "vitest";
import {
  buildPublicFeedItems,
  renderAiProductCatalogJson,
  renderMerchantRssXml,
} from "@/lib/publicProductFeed";

const store = {
  id: "11111111-2222-3333-4444-555555555555",
  slug: "ornek-magaza",
  name: "Ornek Magaza",
  province_name: "Amasya",
  district_name: "Merzifon",
  neighborhood_name: "Merkez",
  address: "Cumhuriyet Caddesi No: 12",
  google_place_id: "ChIJN1t_tDeuEmsRUsoyG83frY4",
  is_demo: false,
};

describe("publicProductFeed", () => {
  it("varyantli urunu ayri satirlara acar ve varyant alanlarini doldurur", () => {
    const items = buildPublicFeedItems(
      [store],
      [
        {
          id: "prod-1",
          store_id: store.id,
          slug: "coklu-urun",
          name: "Klasik Ayakkabi",
          brand: "VixMarka",
          barcode: "8680000000000",
          price_amount: 100,
          currency: "TRY",
          stock_status: "in_stock",
          stock_quantity: 5,
          image_urls: ["https://cdn.example.com/a.jpg"],
          variants: [
            {
              id: "v1",
              barcode: "8690123456789",
              priceAmount: 120,
              stockQuantity: 2,
              imageUrls: ["https://cdn.example.com/v1.jpg"],
              options: { Renk: "Kirmizi", Beden: "42" },
            },
            {
              id: "v2",
              barcode: "123",
              priceAmount: 130,
              stockQuantity: 0,
              imageUrls: ["https://cdn.example.com/v2.jpg"],
              options: { color: "Mavi", size: "43" },
            },
          ],
          metadata: { itemKind: "physical" },
          description: "Rahat gunluk ayakkabi",
          is_active: true,
          is_visible: true,
        },
      ],
    );

    expect(items).toHaveLength(2);
    expect(items[0].id).toBe("prod-1:v1");
    expect(items[0].itemGroupId).toBe("prod-1");
    expect(items[0].url).toContain("/v/ornek-magaza/urun/coklu-urun?variant=v1");
    expect(items[0].gtin).toBe("8690123456789");
    expect(items[0].identifierExists).toBe(true);
    expect(items[0].color).toBe("Kirmizi");
    expect(items[0].size).toBe("42");
    expect(items[0].formattedPrice).toBe("120 TRY");
    expect(items[0].availability).toBe("in_stock");
    expect(items[0].storeGooglePlaceId).toBe("ChIJN1t_tDeuEmsRUsoyG83frY4");
    expect(items[1].id).toBe("prod-1:v2");
    expect(items[1].gtin).toBeNull();
    expect(items[1].identifierExists).toBe(false);
    expect(items[1].color).toBe("Mavi");
    expect(items[1].size).toBe("43");
    expect(items[1].availability).toBe("out_of_stock");

    const catalog = renderAiProductCatalogJson(items);
    expect(catalog.target_countries).toEqual(["TR"]);
    expect(catalog.store_country).toBe("TR");
    expect(catalog.items[0].enable_search).toBe(true);
    expect(catalog.items[0].enable_checkout).toBe(false);
    expect(catalog.items[0].target_countries).toEqual(["TR"]);
    expect(catalog.items[0].store_country).toBe("TR");
    expect(catalog.items[0].price).toBe("120.00 TRY");
    expect(catalog.items[0].store_google_place_id).toBe("ChIJN1t_tDeuEmsRUsoyG83frY4");
  });

  it("0 fotografli, fiyatsiz, demo, hizmet ve gorunmez urunleri dislar", () => {
    const items = buildPublicFeedItems(
      [
        store,
        {
          ...store,
          id: "demo-store",
          slug: "demo-magaza",
          name: "Demo Magaza",
          is_demo: true,
        },
      ],
      [
        {
          id: "p-no-image",
          store_id: store.id,
          slug: "fotosuz",
          name: "Fotosuz Urun",
          brand: "Marka",
          barcode: null,
          price_amount: 90,
          currency: "TRY",
          stock_status: "in_stock",
          stock_quantity: 1,
          image_urls: [],
          variants: [],
          metadata: {},
          description: "aciklama",
          is_active: true,
          is_visible: true,
        },
        {
          id: "p-no-price",
          store_id: store.id,
          slug: "fiyatsiz",
          name: "Fiyatsiz Urun",
          brand: "Marka",
          barcode: null,
          price_amount: 0,
          currency: "TRY",
          stock_status: "in_stock",
          stock_quantity: 1,
          image_urls: ["https://cdn.example.com/p.jpg"],
          variants: [],
          metadata: {},
          description: "aciklama",
          is_active: true,
          is_visible: true,
        },
        {
          id: "p-demo",
          store_id: "demo-store",
          slug: "demo-urun",
          name: "Demo Urun",
          brand: "Marka",
          barcode: null,
          price_amount: 50,
          currency: "TRY",
          stock_status: "in_stock",
          stock_quantity: 1,
          image_urls: ["https://cdn.example.com/d.jpg"],
          variants: [],
          metadata: {},
          description: "aciklama",
          is_active: true,
          is_visible: true,
        },
        {
          id: "p-service",
          store_id: store.id,
          slug: "hizmet",
          name: "Montaj Hizmeti",
          brand: "Marka",
          barcode: null,
          price_amount: 200,
          currency: "TRY",
          stock_status: "in_stock",
          stock_quantity: 1,
          image_urls: ["https://cdn.example.com/s.jpg"],
          variants: [],
          metadata: { itemKind: "service" },
          description: "aciklama",
          is_active: true,
          is_visible: true,
        },
        {
          id: "p-hidden",
          store_id: store.id,
          slug: "gizli",
          name: "Gizli Urun",
          brand: "Marka",
          barcode: null,
          price_amount: 200,
          currency: "TRY",
          stock_status: "in_stock",
          stock_quantity: 1,
          image_urls: ["https://cdn.example.com/h.jpg"],
          variants: [],
          metadata: {},
          description: "aciklama",
          is_active: true,
          is_visible: false,
        },
        {
          id: "p-ok",
          store_id: store.id,
          slug: "gercek-urun",
          name: "Gercek Urun",
          brand: "Marka",
          barcode: null,
          price_amount: 75,
          currency: "TRY",
          stock_status: "in_stock",
          stock_quantity: 3,
          image_urls: ["https://cdn.example.com/ok.jpg"],
          variants: [],
          metadata: {},
          description: "aciklama",
          is_active: true,
          is_visible: true,
        },
      ],
    );

    expect(items.map((item) => item.id)).toEqual(["p-ok"]);
  });

  it("identifier_exists no durumunu ve XML kacislamasini dogrular", () => {
    const items = buildPublicFeedItems(
      [store],
      [
        {
          id: "p-xml",
          store_id: store.id,
          slug: "xml-urun",
          name: 'Kablo & "Ozel" <Model>',
          brand: null,
          barcode: null,
          price_amount: 10,
          currency: "TRY",
          stock_status: "in_stock",
          stock_quantity: 1,
          image_urls: ["https://cdn.example.com/x.jpg?x=1&y=2"],
          variants: [],
          metadata: {},
          description: "Aciklama <test> & 'ozel'",
          is_active: true,
          is_visible: true,
        },
      ],
    );

    expect(items).toHaveLength(1);
    expect(items[0].identifierExists).toBe(false);
    expect(items[0].gtin).toBeNull();
    expect(items[0].mpn).toBeNull();

    const xml = renderMerchantRssXml(items);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('xmlns:g="http://base.google.com/ns/1.0"');
    expect(xml).toContain("<g:identifier_exists>no</g:identifier_exists>");
    expect(xml).toContain("Kablo &amp; &quot;Ozel&quot; &lt;Model&gt;");
    expect(xml).toContain("Aciklama &lt;test&gt; &amp; &apos;ozel&apos;");
    expect(xml).toContain("https://cdn.example.com/x.jpg?x=1&amp;y=2");
    expect(xml).toContain("<g:pickup_method>reserve</g:pickup_method>");
    expect(xml).toContain("<g:pickup_sla>same day</g:pickup_sla>");
    expect(xml).toContain(`<g:store_code>${items[0].storeCode}</g:store_code>`);
  });

  it("Kural 32 ticari sir alanlarini XML ve JSON beslemesine sizdirmaz", () => {
    const items = buildPublicFeedItems(
      [store],
      [
        {
          id: "p-secret",
          store_id: store.id,
          slug: "gizli-bilgili-urun",
          name: "Pamuklu Gomlek",
          brand: "Marka",
          barcode: "12345678",
          price_amount: 499,
          currency: "TRY",
          stock_status: "in_stock",
          stock_quantity: 4,
          image_urls: ["https://cdn.example.com/g.jpg"],
          variants: [],
          metadata: {},
          description: "VKN 1234567890 IBAN TR330006100519786457841326 ETTN 123e4567-e89b-12d3-a456-426614174000 alis fiyati 175 TL toptanci ABC",
          is_active: true,
          is_visible: true,
        },
      ],
    );

    expect(items).toHaveLength(1);
    const xml = renderMerchantRssXml(items);
    const json = JSON.stringify(renderAiProductCatalogJson(items));

    const yasaklar = [
      "1234567890",
      "TR330006100519786457841326",
      "123e4567-e89b-12d3-a456-426614174000",
      "alis fiyati",
      "alış fiyatı",
      "alis_fiyati",
      "unit_price",
      "175 TL",
      "toptanci",
      "toptancı",
    ];

    for (const yasak of yasaklar) {
      expect(xml.toLowerCase()).not.toContain(yasak.toLowerCase());
      expect(json.toLowerCase()).not.toContain(yasak.toLowerCase());
    }

    expect(xml).toContain("<g:id>p-secret</g:id>");
    expect(json).toContain("\"id\":\"p-secret\"");
  });
});
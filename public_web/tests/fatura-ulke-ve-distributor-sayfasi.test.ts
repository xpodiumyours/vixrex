import { afterEach, describe, expect, it, vi } from "vitest";
import { ayniResmiMarkaAlaniMi, resmiAlanAdiUygunMu } from "@/lib/faturaUrunHazirlama";
import { googleFaturaInteractionDurumOku } from "@/lib/faturaPriz";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Ülke / Distribütör Resmî Sayfası ve Haricî Ürün Görseli Sözleşmesi", () => {
  it("aynı markanın global ve ülke/resmî mağaza alan adlarını uyumlu sayar, farklı markaları ve paylaşımlı barındırmayı reddeder", () => {
    expect(ayniResmiMarkaAlaniMi("makita.com.tr", "makita.com")).toBe(true);
    expect(ayniResmiMarkaAlaniMi("www.makita.com.tr", "makitatools.com")).toBe(true);
    expect(ayniResmiMarkaAlaniMi("makita.com.tr", "makita.co.jp")).toBe(true);
    expect(ayniResmiMarkaAlaniMi("bosch-professional.com", "bosch.com")).toBe(true);
    expect(ayniResmiMarkaAlaniMi("bosch-home.com.tr", "bosch.com")).toBe(true);
    expect(ayniResmiMarkaAlaniMi("korkmazstore.com.tr", "korkmaz.com.tr")).toBe(true);
    expect(ayniResmiMarkaAlaniMi("pasabahcemagazalari.com", "pasabahce.com")).toBe(true);
    expect(ayniResmiMarkaAlaniMi("se.com.tr", "se.com")).toBe(true);
    expect(ayniResmiMarkaAlaniMi("arzum.com.tr", "arzum.com")).toBe(true);

    expect(
      resmiAlanAdiUygunMu(
        "https://www.makita.com.tr/elektropnmatik-delici-kirici-p-f8583944-b5ba-4c51-6d9a-08daa04b0b98",
        "makita.com",
        { gorsel: false },
      ),
    ).toBe(true);

    // Negatif güvenlik kontrolleri
    expect(ayniResmiMarkaAlaniMi("beko.com.tr", "vestel.com.tr")).toBe(false);
    expect(ayniResmiMarkaAlaniMi("abstore.com", "ab.com")).toBe(false);
    expect(resmiAlanAdiUygunMu("https://www.beko.com.tr/urun", "vestel.com.tr", { gorsel: false })).toBe(false);
    expect(resmiAlanAdiUygunMu("https://makita.myshopify.com/products/hr2470", "makita.com", { gorsel: false })).toBe(
      false,
    );
    expect(resmiAlanAdiUygunMu("https://makita.vercel.app/hr2470", "makita.com", { gorsel: false })).toBe(false);
    expect(
      resmiAlanAdiUygunMu("https://rastgele-kova.s3.amazonaws.com/urun.jpg", "makita.com.tr", {
        gorsel: true,
        resmiSayfaDogrulandi: false,
      }),
    ).toBe(false);
    expect(
      resmiAlanAdiUygunMu("https://cdn.dsmcdn.com/mnresize/1200/1800/hr2470.jpg", "makita.com.tr", {
        gorsel: true,
        resmiSayfaDogrulandi: true,
      }),
    ).toBe(false);
  });

  it("çok satırlı kümede global official_domain (makita.com) ile Türkiye resmî sayfası (makita.com.tr) çakışmaz ve distribütör görsel sunucusu (marsellonline.com) korunur", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-makita-tr-cluster");

    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_makita_cluster",
          model: "gemini-4-hydrogen",
          status: "completed",
          steps: [
            {
              type: "google_search_result",
              result: [
                { url: "https://www.makita.com.tr/elektropnmatik-delici-kirici-p-f8583944-b5ba-4c51-6d9a-08daa04b0b98" },
                { url: "https://www.makita.com.tr/darbesiz-matkap-vidalama-108v-p-93c8d327-f7a5-488e-76cb-08daa04b0b98" },
              ],
            },
            {
              type: "url_context_result",
              result: [
                {
                  image_url: "https://marsellonline.com//images/product/Makita/DF333D_Z.pdf.png",
                  source_url: "https://www.makita.com.tr/darbesiz-matkap-vidalama-108v-p-93c8d327-f7a5-488e-76cb-08daa04b0b98",
                },
                {
                  image_url: "https://marsellonline.com//images/product/Makita/HR2470F_act_1.pdf.png",
                },
              ],
            },
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    items: [
                      {
                        row_id: "5",
                        title: "Makita HR2470 Elektropnömatik Delici Kırıcı 780 W",
                        brand: "Makita",
                        model: "HR2470",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 3,
                        unit: "AD",
                        unit_price: 5280,
                        category: "Elektropnömatik Kırıcı Deliciler",
                        short_description: "780 W SDS-Plus delici kırıcı",
                        official_domain: "makita.com",
                        official_product_url:
                          "https://www.makita.com.tr/elektropnmatik-delici-kirici-p-f8583944-b5ba-4c51-6d9a-08daa04b0b98",
                        selected_image_url: "https://marsellonline.com//images/product/Makita/HR2470_im.pdf.png",
                        image_urls: [
                          "https://marsellonline.com//images/product/Makita/HR2470_im.pdf.png",
                          "https://cdn.dsmcdn.com/korsan-hr2470.jpg",
                        ],
                      },
                      {
                        row_id: "6",
                        title: "Makita DF333DWAE Darbesiz Matkap Vidalama 10.8V",
                        brand: "Makita",
                        model: "DF333D",
                        barcode: null,
                        variant: null,
                        size: null,
                        quantity: 4,
                        unit: "ST",
                        unit_price: 4190,
                        category: "Akülü Matkap Vidalama",
                        short_description: "10.8V çift akülü vidalama seti",
                        official_domain: "makitatools.com",
                        official_product_url:
                          "https://www.makita.com.tr/darbesiz-matkap-vidalama-108v-p-93c8d327-f7a5-488e-76cb-08daa04b0b98",
                        selected_image_url: null,
                        image_urls: [],
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await googleFaturaInteractionDurumOku("int_makita_cluster", fetcher);
    expect(sonuc.durum).toBe("completed");
    if (sonuc.durum !== "completed") return;

    expect(sonuc.kartlar).toHaveLength(2);
    expect(sonuc.kartlar[0]?.official_domain).toBe("makita.com.tr");
    expect(sonuc.kartlar[0]?.official_product_url).toBe(
      "https://www.makita.com.tr/elektropnmatik-delici-kirici-p-f8583944-b5ba-4c51-6d9a-08daa04b0b98",
    );
    expect(sonuc.kartlar[0]?.image_urls).toEqual([
      "https://marsellonline.com//images/product/Makita/HR2470_im.pdf.png",
    ]);

    // 2. satırda grounding görseli model koduyla (DF333D) eşleşip kurtarılır; HR2470F sızmaz
    expect(sonuc.kartlar[1]?.official_domain).toBe("makita.com.tr");
    expect(sonuc.kartlar[1]?.image_urls).toEqual([
      "https://marsellonline.com//images/product/Makita/DF333D_Z.pdf.png",
    ]);
  });
});

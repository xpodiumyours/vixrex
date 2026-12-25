import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
  sahipDogrula: vi.fn(),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

vi.mock("@/lib/ownerGuard", () => ({
  sahipDogrula: mocks.sahipDogrula,
}));

import { GET, POST } from "@/app/api/articles/assistant/route";

function ornekRehberHtml(): string {
  const paragraflar = [
    '<p>Kadıköy çevresinde bebek battaniyesi, atkı veya dekoratif kırlent örmek isteyenler için doğru iplik dokusunu yakından görmek büyük fark yaratır. Moda Örgü ve Tuhafiye vitrinimizde yer alan <strong>Alize Puffy iplik</strong> çeşitleri, şiş veya tığ gerektirmeyen hazır ilmekli yapısıyla hem yeni başlayanlara hem de hızlı sonuç almak isteyen örgü severlere pratik bir kullanım sunar. Mağazamıza uğradığınızda yumakların gerçek renk tonlarını gün ışığında karşılaştırabilir ve yerel stok bilgisini inceleyerek projenize en uygun seriyi seçebilirsiniz.</p>',
    "<h2>Kadıköy Mağazamızda Alize Puffy İplik Seçerken Nelere Bakılmalı?</h2>",
    '<p>El örgüsü projelerinde yumak seçimi yaparken yalnızca ekran üzerindeki renge güvenmek bazen ton farklarına yol açabilir. Fiziksel mağaza rafımızda sergilenen <a href="/v/moda-orgu-evi/urun/alize-puffy-el-orgu-ipligi">Alize Puffy El Örgü İpliği</a> alternatiflerini yan yana inceleyerek ilmek yüksekliğini, kadifemsi mikro polyester lif yapısını ve yumak gramajını doğrudan değerlendirebilirsiniz. Özellikle bebek odası tekstilinde yumuşaklık, tüy bırakmama ve kolay yıkanabilirlik temel seçim ölçütleridir.</p>',
    "<ul><li>Projenizin en ve boy ölçüsüne göre kaç yumak gerektiğini aynı kazan parti numarasından seçerek renk bütünlüğünü koruyabilirsiniz.</li><li>Hazır ilmekli kadife dokulu yumaklarda ilmek sıklığını yerinde inceleyerek battaniye veya boyunluk için ideal kalınlığı belirleyebilirsiniz.</li><li>Daha ince tığ işi amigurumi veya hırka detayları düşünüyorsanız farklı iplik dokularını rafımızda karşılaştırabilirsiniz.</li><li>Mağazamıza gelmeden önce WhatsApp hattımızdan aradığınız renk kodunun güncel raf stoğunu kolayca teyit edebilirsiniz.</li></ul>",
    "<h2>Doğru Yumak Miktarı ve Parti Numarası Uyumu</h2>",
    "<p>Örgü battaniye veya yatak örtüsü hazırlarken en sık karşılaşılan durum, sonradan alınan yumağın kazan numarası farkı nedeniyle hafif ton ayrımı göstermesidir. Caferağa Mahallesi Moda Caddesi üzerindeki dükkânımızda ihtiyacınız olan tüm yumakları aynı parti serisinden tek seferde kontrol ederek teslim alabilirsiniz. Böylece bekleme yaşamadan aynı gün projenize başlayabilir, eksik kalan yardımcı tuhafiye malzemelerini de rafta görerek tamamlayabilirsiniz.</p>",
    "<h3>Bakım, Yıkama ve Uzun Ömürlü Kullanım İpuçları</h3>",
    '<p>Mikro polyester dokulu örgü ürünlerin formunu uzun süre koruması için düşük sıcaklıkta hassas yıkama yapılması ve düz zeminde sererek kurutulması önerilir. Ütü gerektirmeyen bu özel ilmek yapısı, doğru bakım uygulandığında ilk günkü hacmini korur. Tüm güncel iplik çeşitlerimizi <a href="/v/moda-orgu-evi">mağaza vitrinimizden</a> inceleyebilir, Kadıköy dükkânımıza uğrayarak ürünleri yerinde görüp hemen teslim alabilirsiniz.</p>',
  ];
  return paragraflar.join("\n");
}

function sahteAdminOlustur() {
  const auditLogs: Array<Record<string, unknown>> = [];
  const makaleler: Array<Record<string, unknown>> = [];

  const admin = {
    rpc: vi.fn(async () => ({ data: [{ allowed: true }], error: null })),
    from: (tablo: string) => {
      if (tablo === "audit_logs") {
        return {
          insert: async (satir: Record<string, unknown>) => {
            auditLogs.push(satir);
            return { error: null };
          },
        };
      }
      const z: Record<string, unknown> = {};
      z.select = () => z;
      z.eq = () => z;
      z.in = () => z;
      z.limit = () => z;
      z.maybeSingle = async () => {
        if (tablo === "stores") {
          return {
            data: {
              id: "store-asistan-1",
              slug: "moda-orgu-evi",
              name: "Moda Örgü ve Tuhafiye",
              kategori: "Butik",
              business_type: "Butik",
              province_name: "İstanbul",
              district_name: "Kadıköy",
              address: "Caferağa Mah. Moda Cad. No:24 Kadıköy",
              working_hours: "09:30 - 19:30",
              whatsapp: "905321234567",
              created_at: "2026-01-01T00:00:00.000Z",
              trial_started_at: null,
              premium_expires_at: "2099-01-01T00:00:00.000Z",
              plan_tier: "esnaf_vitrin",
            },
            error: null,
          };
        }
        return { data: null, error: null };
      };
      z.then = (basari: never, hata: never) => {
        if (tablo === "products") {
          return Promise.resolve({
            data: [
              {
                name: "Alize Puffy El Örgü İpliği",
                slug: "alize-puffy-el-orgu-ipligi",
                brand: "Alize",
              },
            ],
            error: null,
          }).then(basari, hata);
        }
        if (tablo === "store_articles") {
          return Promise.resolve({ data: [], error: null }).then(basari, hata);
        }
        return Promise.resolve({ data: [], error: null }).then(basari, hata);
      };
      z.insert = async (satir: Record<string, unknown>) => {
        if (tablo === "store_articles") {
          makaleler.push(satir);
        }
        return { error: null };
      };
      return z;
    },
  };

  mocks.getSupabaseAdmin.mockReturnValue(admin);
  return { auditLogs, makaleler };
}

describe("articles assistant gerçek audit_logs telemetri entegrasyonu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");
    mocks.sahipDogrula.mockResolvedValue({ ok: true, storeId: "store-asistan-1" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("GET ve POST çağrıları audit_logs içine token/USD maliyeti işler ve HTTP yanıt gövdesine sızdırmaz", async () => {
    const { auditLogs, makaleler } = sahteAdminOlustur();
    const sahteFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = (
        input instanceof Request ? input.method : (init?.method ?? "GET")
      ).toUpperCase();
      if (method === "DELETE") {
        return new Response("{}", { status: 200 });
      }
      const rawBody =
        typeof init?.body === "string"
          ? init.body
          : input instanceof Request
            ? await input.clone().text()
            : "";
      if (rawBody.includes("istenen_konu")) {
        return new Response(
          JSON.stringify({
            id: "int_assistant_post_1",
            status: "completed",
            model: "gemini-4-hydrogen",
            usage: {
              input_tokens: 4_000,
              output_tokens: 1_000,
              thought_tokens: 500,
              total_tokens: 5_500,
            },
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  baslik: "Kadıköy Alize Puffy İplik Seçimi ve Battaniye Rehberi",
                  ozet: "Kadıköy Moda mağazamızda Alize Puffy iplik renklerini yerinde inceleyin, yumak dokusunu karşılaştırıp aynı parti serisinden hemen teslim alın.",
                  icerik_html: ornekRehberHtml(),
                  hedef_konu: "Alize Puffy iplik",
                  hedef_sehir: "Kadıköy",
                  notlar: [],
                }),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          id: "int_assistant_get_1",
          status: "completed",
          model: "gemini-4-hydrogen",
          usage: {
            input_tokens: 4_000,
            output_tokens: 1_000,
            thought_tokens: 500,
            total_tokens: 5_500,
          },
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                konular: [
                  {
                    konu: "Alize Puffy iplik",
                    baslik: "Kadıköy Alize Puffy İplik Seçimi ve Renk Karşılaştırması",
                    gerekce: "Mağazada en çok sorulan kadife ilmekli iplik",
                  },
                ],
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", sahteFetch);

    const getYanit = await GET(
      new NextRequest("http://localhost/api/articles/assistant?slug=moda-orgu-evi"),
    );
    expect(getYanit.status).toBe(200);
    const getGovdeText = await getYanit.text();
    const getGovde = JSON.parse(getGovdeText) as Record<string, unknown>;
    expect(getGovde.tamam).toBe(true);
    expect(getGovde.konular).toHaveLength(1);
    expect(getGovde.kullanimOzeti).toBeUndefined();
    expect(getGovdeText).not.toContain("maliyetUsd");
    expect(getGovdeText).not.toContain("girdiToken");

    const postYanit = await POST(
      new NextRequest("http://localhost/api/articles/assistant", {
        method: "POST",
        body: JSON.stringify({ slug: "moda-orgu-evi", konu: "Alize Puffy iplik" }),
        headers: { "content-type": "application/json" },
      }),
    );
    expect(postYanit.status).toBe(200);
    const postGovdeText = await postYanit.text();
    const postGovde = JSON.parse(postGovdeText) as Record<string, unknown>;
    expect(postGovde.tamam).toBe(true);
    expect(postGovde.kullanimOzeti).toBeUndefined();
    expect(postGovdeText).not.toContain("maliyetUsd");
    expect(postGovdeText).not.toContain("girdiToken");
    expect(makaleler).toHaveLength(1);

    expect(auditLogs).toHaveLength(2);
    expect(auditLogs[0]).toMatchObject({
      action: "ai_blog_konu_kullanim",
      target_type: "store",
      target_id: "store-asistan-1",
      metadata: expect.objectContaining({
        basarili: true,
        girdiToken: 4_000,
        ciktiToken: 1_000,
        akilToken: 500,
        maliyetUsd: 0.01725,
      }),
    });
    expect(auditLogs[1]).toMatchObject({
      action: "ai_blog_taslak_kullanim",
      target_type: "store",
      target_id: "store-asistan-1",
      metadata: expect.objectContaining({
        basarili: true,
        girdiToken: 4_000,
        ciktiToken: 1_000,
        akilToken: 500,
        maliyetUsd: 0.01725,
      }),
    });
  });
});

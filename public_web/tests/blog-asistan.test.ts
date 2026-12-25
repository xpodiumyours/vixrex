import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BLOG_TAZELEME_GUN,
  blogKonulariUret,
  blogTaslagiUret,
  otomatikMagazaRehberiSenkronizeEt,
  tazelemeGerektirenler,
  type VitrinOzeti,
} from "@/lib/blogAsistan";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
}));

vi.mock("@/lib/indexNow", () => ({
  notifyIndexNowUrls: vi.fn(async () => ({ sent: false, urlCount: 0 })),
}));
import {
  BLOG_BASLIK_EN_AZ,
  BLOG_BASLIK_EN_FAZLA,
  BLOG_EN_AZ_KELIME,
  BLOG_OZET_EN_AZ,
  BLOG_OZET_EN_FAZLA,
  BLOG_YAYIN_ESIGI,
  blogKelimeSayisi,
  blogSeoAnalizi,
  blogYayinEngelleri,
} from "@/lib/blogSeo";

const ornekVitrin: VitrinOzeti = {
  slug: "moda-orgu-evi",
  ad: "Moda Örgü ve Tuhafiye",
  kategori: "Butik",
  il: "İstanbul",
  ilce: "Kadıköy",
  adres: "Caferağa Mah. Moda Cad. No:24 Kadıköy",
  calismaSaatleri: "09:30 - 19:30",
  whatsapp: "905321234567",
  urunler: ["Alize Puffy El Örgü İpliği", "Nako Pırlanta El Örgü İpliği"],
  urunBaglantilari: [
    {
      ad: "Alize Puffy El Örgü İpliği",
      slug: "alize-puffy-el-orgu-ipligi",
      marka: "Alize",
    },
    {
      ad: "Nako Pırlanta El Örgü İpliği",
      slug: "nako-pirlanta-el-orgu-ipligi",
      marka: "Nako",
    },
  ],
};

function ornekUzmanRehberHtml(): string {
  const paragraflar = [
    '<p>Kadıköy çevresinde bebek battaniyesi, atkı veya dekoratif kırlent örmek isteyenler için doğru iplik dokusunu yakından görmek büyük fark yaratır. Moda Örgü ve Tuhafiye vitrinimizde yer alan <strong>Alize Puffy iplik</strong> çeşitleri, şiş veya tığ gerektirmeyen hazır ilmekli yapısıyla hem yeni başlayanlara hem de hızlı sonuç almak isteyen örgü severlere pratik bir kullanım sunar. Mağazamıza uğradığınızda yumakların gerçek renk tonlarını gün ışığında karşılaştırabilir ve <a href="/kesfet/yerel/kadikoy/alize">Kadıköy Alize satış noktaları</a> sayfasındaki yerel stok bilgisini inceleyerek projenize en uygun seriyi seçebilirsiniz.</p>',
    '<h2>Kadıköy Mağazamızda Alize Puffy İplik Seçerken Nelere Bakılmalı?</h2>',
    '<p>El örgüsü projelerinde yumak seçimi yaparken yalnızca ekran üzerindeki renge güvenmek bazen ton farklarına yol açabilir. Fiziksel mağaza rafımızda sergilenen <a href="/v/moda-orgu-evi/urun/alize-puffy-el-orgu-ipligi">Alize Puffy El Örgü İpliği</a> ve <a href="/v/moda-orgu-evi/urun/nako-pirlanta-el-orgu-ipligi">Nako Pırlanta El Örgü İpliği</a> alternatiflerini yan yana inceleyerek ilmek yüksekliğini, kadifemsi mikro polyester lif yapısını ve yumak gramajını doğrudan değerlendirebilirsiniz. Özellikle bebek odası tekstilinde yumuşaklık, tüy bırakmama ve kolay yıkanabilirlik temel seçim ölçütleridir.</p>',
    '<ul><li>Projenizin en ve boy ölçüsüne göre kaç yumak gerektiğini aynı kazan parti numarasından seçerek renk bütünlüğünü koruyabilirsiniz.</li><li>Hazır ilmekli kadife dokulu yumaklarda ilmek sıklığını yerinde inceleyerek battaniye veya boyunluk için ideal kalınlığı belirleyebilirsiniz.</li><li>Daha ince tığ işi amigurumi veya hırka detayları düşünüyorsanız Nako Pırlanta serisinin parlak dokusunu rafımızda karşılaştırabilirsiniz.</li><li>Mağazamıza gelmeden önce WhatsApp hattımızdan aradığınız renk kodunun güncel raf stoğunu kolayca teyit edebilirsiniz.</li></ul>',
    '<h2>Doğru Yumak Miktarı ve Parti Numarası Uyumu</h2>',
    '<p>Örgü battaniye veya yatak örtüsü hazırlarken en sık karşılaşılan durum, sonradan alınan yumağın kazan numarası farkı nedeniyle hafif ton ayrımı göstermesidir. Caferağa Mahallesi Moda Caddesi üzerindeki dükkânımızda ihtiyacınız olan tüm yumakları aynı parti serisinden tek seferde kontrol ederek teslim alabilirsiniz. Böylece bekleme yaşamadan aynı gün projenize başlayabilir, eksik kalan yardımcı tuhafiye malzemelerini de rafta görerek tamamlayabilirsiniz.</p>',
    '<h3>Bakım, Yıkama ve Uzun Ömürlü Kullanım İpuçları</h3>',
    '<p>Mikro polyester dokulu örgü ürünlerin formunu uzun süre koruması için düşük sıcaklıkta hassas yıkama yapılması ve düz zeminde sererek kurutulması önerilir. Ütü gerektirmeyen bu özel ilmek yapısı, doğru bakım uygulandığında ilk günkü hacmini korur. Tüm güncel iplik çeşitlerimizi <a href="/v/moda-orgu-evi">mağaza vitrinimizden</a> inceleyebilir, Kadıköy dükkânımıza uğrayarak ürünleri yerinde görüp hemen teslim alabilirsiniz.</p>',
  ];
  return paragraflar.join("\n");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("vitrin blog asistanı resmi Google Interactions prizi", () => {
  it("API anahtarı yokken hiçbir şablon metin üretmez ve fail-closed döner", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_API_KEY", "");
    const sahteFetch = vi.fn() as unknown as typeof fetch;

    const konular = await blogKonulariUret(ornekVitrin, { fetcher: sahteFetch });
    const taslak = await blogTaslagiUret(ornekVitrin, "Alize Puffy iplik", {
      fetcher: sahteFetch,
    });

    expect(konular).toEqual([]);
    expect(taslak).toBeNull();
    expect(sahteFetch).not.toHaveBeenCalled();
  });

  it("Google hata döndüğünde yedek kalıp üretmez ve boş/null döner", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");
    const hataliFetch: typeof fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { message: "Bad Request" } }), {
          status: 400,
          headers: { "content-type": "application/json" },
        }),
    ) as unknown as typeof fetch;

    const konular = await blogKonulariUret(ornekVitrin, { fetcher: hataliFetch });
    const taslak = await blogTaslagiUret(ornekVitrin, "Alize Puffy iplik", {
      fetcher: hataliFetch,
    });

    expect(konular).toEqual([]);
    expect(taslak).toBeNull();
  });

  it("resmi @google/genai interactions.create ile web araması aracı göndermeden Kural 32 temizlenmiş konular üretir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");
    const yakalananGovdeler: Array<Record<string, unknown>> = [];

    const sahteFetch: typeof fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        expect(url).toContain("/v1beta/interactions");
        const ham =
          input instanceof Request
            ? await input.clone().text()
            : String(init?.body ?? "{}");
        yakalananGovdeler.push(JSON.parse(ham) as Record<string, unknown>);

        return new Response(
          JSON.stringify({
            id: "int_blog_konu_1",
            status: "completed",
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  konular: [
                    {
                      konu: "Alize Puffy iplik",
                      baslik: "Kadıköy Alize Puffy İplik Seçimi ve Örgü Rehberi",
                      gerekce:
                        "Kadıköy çevresinde el örgüsü battaniye ipliği arayan müşterilerin doğrudan mağaza rafına yönelmesini sağlar.",
                    },
                    {
                      konu: "Nako Pırlanta iplik",
                      baslik: "Kadıköy Nako Pırlanta Amigurumi İplik Seçim Rehberi",
                      gerekce:
                        "Tığ işi ve amigurumi yapan yerel müşterilerin renk tonunu yerinde görerek alışveriş yapma niyetini yakalar.",
                    },
                  ],
                }),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    ) as unknown as typeof fetch;

    const kirliVitrin: VitrinOzeti = {
      ...ornekVitrin,
      adres:
        "Caferağa Mah. Moda Cad. No:24 VERGİ NO: 1234567890 GIB2026000001234 ALIŞ FİYATI: ₺145,50",
    };

    const konular = await blogKonulariUret(kirliVitrin, { fetcher: sahteFetch });

    expect(konular).toHaveLength(2);
    expect(konular[0]?.konu).toBe("Alize Puffy iplik");
    const yakalananGovde = yakalananGovdeler[0];
    expect(yakalananGovde?.store).toBe(false);
    expect(yakalananGovde?.background).toBe(false);
    expect(yakalananGovde?.tools).toBeUndefined();
    const gonderilenInput = String(yakalananGovde?.input ?? "");
    expect(gonderilenInput).not.toContain("1234567890");
    expect(gonderilenInput).not.toContain("GIB2026000001234");
    expect(gonderilenInput).not.toContain("145,50");
  });

  it("resmi @google/genai interactions.create ile SEO eşiğini geçen temiz HTML blog taslağı üretir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");

    const sahteFetch: typeof fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          id: "int_blog_taslak_1",
          status: "completed",
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                baslik: "Kadıköy Alize Puffy İplik Seçimi ve Battaniye Rehberi",
                ozet: "Kadıköy Moda mağazamızda Alize Puffy iplik renklerini yerinde inceleyin, yumak dokusunu karşılaştırıp aynı parti serisinden hemen teslim alın.",
                icerik_html: `${ornekUzmanRehberHtml()}<p><a href="/v/moda-orgu-evi/urun/olmayan-sahte-urun">Sahte bağlantı</a></p>`,
                hedef_konu: "Alize Puffy iplik",
                hedef_sehir: "Kadıköy",
                notlar: [
                  "Raftaki yeni sezon renk kodlarını yayın öncesi kontrol edebilirsiniz.",
                ],
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const taslak = await blogTaslagiUret(ornekVitrin, "Alize Puffy iplik", {
      fetcher: sahteFetch,
    });

    expect(taslak).not.toBeNull();
    expect(taslak!.baslik.length).toBeGreaterThanOrEqual(BLOG_BASLIK_EN_AZ);
    expect(taslak!.baslik.length).toBeLessThanOrEqual(BLOG_BASLIK_EN_FAZLA);
    expect(taslak!.ozet.length).toBeGreaterThanOrEqual(BLOG_OZET_EN_AZ);
    expect(taslak!.ozet.length).toBeLessThanOrEqual(BLOG_OZET_EN_FAZLA);
    expect(blogKelimeSayisi(taslak!.icerik)).toBeGreaterThanOrEqual(
      BLOG_EN_AZ_KELIME,
    );
    expect(taslak!.icerik).toContain(
      'href="/v/moda-orgu-evi/urun/alize-puffy-el-orgu-ipligi"',
    );
    expect(taslak!.icerik).toContain('href="/kesfet/yerel/kadikoy/alize"');
    expect(taslak!.icerik).not.toContain("olmayan-sahte-urun");

    const seoGirdi = {
      title: taslak!.baslik,
      summary: taslak!.ozet,
      content: taslak!.icerik,
      topic: taslak!.hedefKonu,
      city: taslak!.hedefSehir,
      hasCover: false,
    };
    expect(blogYayinEngelleri(seoGirdi)).toEqual([]);
    expect(blogSeoAnalizi(seoGirdi).score).toBeGreaterThanOrEqual(
      BLOG_YAYIN_ESIGI,
    );
  });

  it("ilk turda 63 karakter başlık geldiğinde kesme yapmadan previous_interaction_id ile düzeltme turu çalıştırır ve interactions.delete çağırır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");

    const uzunBaslik =
      "Kadıköy Moda Mağazamızda Alize Puffy İplik ve Battaniye Rehberi";
    const duzeltilmisBaslik =
      "Kadıköy Alize Puffy İplik Seçimi ve Battaniye Rehberi";
    expect(uzunBaslik).toHaveLength(63);
    expect(duzeltilmisBaslik).toHaveLength(53);

    const createGovdeleri: Array<Record<string, unknown>> = [];
    const silinenIdler: string[] = [];

    const sahteFetch: typeof fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();

        if (method === "POST" && /\/v1beta\/interactions(?:\?|$)/.test(url)) {
          const ham =
            input instanceof Request
              ? await input.clone().text()
              : String(init?.body ?? "{}");
          const govde = JSON.parse(ham) as Record<string, unknown>;
          createGovdeleri.push(govde);

          const secilenBaslik =
            createGovdeleri.length === 1 ? uzunBaslik : duzeltilmisBaslik;
          const secilenId =
            createGovdeleri.length === 1
              ? "int_taslak_ilk_63"
              : "int_taslak_duzeltme_53";

          return new Response(
            JSON.stringify({
              id: secilenId,
              status: "completed",
              outputs: [
                {
                  type: "text",
                  text: JSON.stringify({
                    baslik: secilenBaslik,
                    ozet: "Kadıköy Moda mağazamızda Alize Puffy iplik renklerini yerinde inceleyin, yumak dokusunu karşılaştırıp aynı parti serisinden hemen teslim alın.",
                    icerik_html: ornekUzmanRehberHtml(),
                    hedef_konu: "Alize Puffy iplik",
                    hedef_sehir: "Kadıköy",
                    notlar: [
                      "Yumak renk kodlarını yayın öncesi kontrol edebilirsiniz.",
                    ],
                  }),
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }

        if (method === "DELETE") {
          const eslesme = /\/v1beta\/interactions\/([^/?]+)/.exec(url);
          if (eslesme?.[1]) {
            silinenIdler.push(eslesme[1]);
          }
          return new Response("{}", { status: 200 });
        }

        return new Response("Not Found", { status: 404 });
      },
    ) as unknown as typeof fetch;

    const taslak = await blogTaslagiUret(ornekVitrin, "Alize Puffy iplik", {
      fetcher: sahteFetch,
    });

    expect(createGovdeleri).toHaveLength(2);
    expect(createGovdeleri[0]?.store).toBe(true);
    expect(createGovdeleri[0]?.background).toBe(false);
    expect(createGovdeleri[1]?.previous_interaction_id).toBe("int_taslak_ilk_63");
    expect(createGovdeleri[1]?.store).toBe(false);
    expect(createGovdeleri[1]?.background).toBe(false);
    expect(String(createGovdeleri[1]?.input ?? "")).toContain("63");

    expect(taslak).not.toBeNull();
    expect(taslak!.baslik).toBe(duzeltilmisBaslik);
    expect(silinenIdler).toEqual(["int_taslak_ilk_63"]);
  });

  it("yasakliIlceBasliklari verildiğinde konu ve taslak istemlerine tekrar yasağını ve sabit fiyat yasağını işler, tools göndermez", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");
    const yakalananGovdeler: Array<Record<string, unknown>> = [];

    const sahteFetch: typeof fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "DELETE") {
          return new Response("{}", { status: 200 });
        }
        const ham =
          input instanceof Request
            ? await input.clone().text()
            : String(init?.body ?? "{}");
        const govde = JSON.parse(ham) as Record<string, unknown>;
        yakalananGovdeler.push(govde);
        const taslakIstegi = String(govde.input ?? "").includes(
          "istenen_konu",
        );
        const govdeCiktisi = taslakIstegi
          ? {
              baslik: "Kadıköy Alize Puffy İplik Seçimi ve Battaniye Rehberi",
              ozet:
                "Kadıköy Moda mağazamızda Alize Puffy iplik renklerini yerinde inceleyin, yumak dokusunu karşılaştırıp aynı parti serisinden hemen teslim alın.",
              icerik_html: ornekUzmanRehberHtml(),
              hedef_konu: "Alize Puffy iplik",
              hedef_sehir: "Kadıköy",
              notlar: ["Yumak renk kodlarını yayın öncesi kontrol edebilirsiniz."],
            }
          : {
              konular: [
                {
                  konu: "Alize Puffy iplik",
                  baslik: "Kadıköy Alize Puffy İplik Seçimi ve Örgü Rehberi",
                  gerekce:
                    "Kadıköy çevresinde el örgüsü battaniye ipliği arayan müşterilerin doğrudan mağaza rafına yönelmesini sağlar.",
                },
              ],
            };
        return new Response(
          JSON.stringify({
            id: taslakIstegi ? "int_yasak_taslak_1" : "int_yasak_konu_1",
            status: "completed",
            outputs: [{ type: "text", text: JSON.stringify(govdeCiktisi) }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    ) as unknown as typeof fetch;

    const yasakliVitrin: VitrinOzeti = {
      ...ornekVitrin,
      yasakliIlceBasliklari: [
        "Kadıköy Alize Puffy İplik Seçimi ve Örgü Rehberi",
        "Kadıköy Nako Pırlanta Amigurumi Rehberi",
      ],
    };

    const konular = await blogKonulariUret(yasakliVitrin, {
      fetcher: sahteFetch,
    });
    const taslak = await blogTaslagiUret(yasakliVitrin, "Alize Puffy iplik", {
      fetcher: sahteFetch,
    });

    expect(konular).toHaveLength(1);
    expect(taslak).not.toBeNull();
    expect(yakalananGovdeler).toHaveLength(2);
    for (const govde of yakalananGovdeler) {
      expect(govde?.tools).toBeUndefined();
      const sistemTalimati = String(govde?.system_instruction ?? "");
      expect(sistemTalimati).toContain(
        "İLÇEDEKİ MEVCUT BAŞLIKLAR — TEKRAR YASAĞI",
      );
      expect(sistemTalimati).toContain(
        "Kadıköy Alize Puffy İplik Seçimi ve Örgü Rehberi",
      );
      expect(sistemTalimati).toContain(
        "Kadıköy Nako Pırlanta Amigurumi Rehberi",
      );
      expect(sistemTalimati).toContain("sabit TL rakamı yazma");
      const girdi = String(govde?.input ?? "");
      expect(girdi).toContain("yasakli_ilce_basliklari");
      expect(girdi).toContain("Kadıköy Nako Pırlanta Amigurumi Rehberi");
    }
  });
});

describe("içerik tazeleme sinyali", () => {
  const simdi = Date.parse("2026-12-12T00:00:00Z");
  const gunOnce = (gun: number) =>
    new Date(simdi - gun * 86_400_000).toISOString();

  it("yayındaki bayat yazıları eskiyen sırayla bildirir", () => {
    const sonuc = tazelemeGerektirenler(
      [
        { slug: "a", title: "Eski", status: "published", updated_at: gunOnce(200) },
        {
          slug: "b",
          title: "Orta",
          status: "published",
          updated_at: gunOnce(BLOG_TAZELEME_GUN),
        },
        { slug: "c", title: "Yeni", status: "published", updated_at: gunOnce(10) },
        { slug: "d", title: "Taslak", status: "draft", updated_at: gunOnce(400) },
      ],
      BLOG_TAZELEME_GUN,
      simdi,
    );

    expect(sonuc.map((yazi) => yazi.slug)).toEqual(["a", "b"]);
    expect(sonuc[0]?.gun).toBe(200);
  });

  it("bozuk tarihi tazeleme nedeni saymaz", () => {
    const sonuc = tazelemeGerektirenler(
      [{ slug: "x", title: "Bozuk", status: "published", updated_at: "yok" }],
      BLOG_TAZELEME_GUN,
      simdi,
    );
    expect(sonuc).toEqual([]);
  });
});

describe("otomatikMagazaRehberiSenkronizeEt", () => {
  function sahteAdmin(opts: {
    store?: Record<string, unknown> | null;
    articles?: Array<Record<string, unknown>>;
    products?: Array<Record<string, unknown>>;
    rpcAllowed?: boolean;
  }) {
    const inserted: Array<Record<string, unknown>> = [];
    const auditLogs: Array<Record<string, unknown>> = [];
    const updated: Array<Record<string, unknown>> = [];
    const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
    const store = Object.prototype.hasOwnProperty.call(opts, "store")
      ? opts.store
      : {
          id: "store-1",
          slug: "moda-orgu-evi",
          name: "Moda Örgü ve Tuhafiye",
          shelf_image_url: "https://cdn.vixrex.com/kapak.webp",
          whatsapp: "905321234567",
          province_name: "İstanbul",
          district_name: "Kadıköy",
          address: "Caferağa Mah. Moda Cad. No:24 Kadıköy",
          working_hours: "09:30 - 19:30",
          kategori: "Butik",
          business_type: "Tuhafiye ve Örgü",
          is_published: true,
          is_demo: false,
          created_at: new Date().toISOString(),
          trial_started_at: new Date().toISOString(),
          premium_expires_at: null,
          plan_tier: "tanisma",
        };
    const articles = opts.articles ?? [];
    const products = opts.products ?? [
      {
        id: "p1",
        slug: "alize-puffy-el-orgu-ipligi",
        name: "Alize Puffy El Örgü İpliği",
        brand: "Alize",
        image_urls: ["https://cdn.vixrex.com/alize.webp"],
      },
      {
        id: "p2",
        slug: "nako-pirlanta-el-orgu-ipligi",
        name: "Nako Pırlanta El Örgü İpliği",
        brand: "Nako",
        image_urls: ["https://cdn.vixrex.com/nako.webp"],
      },
    ];
    const admin = {
      rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
        rpcCalls.push({ fn, args });
        return { data: [{ allowed: opts.rpcAllowed !== false }], error: null };
      }),
      from: (tablo: string) => {
        const filtreler: Array<{ alan: string; deger: unknown; op: string }> = [];
        const z: Record<string, unknown> = {
          select: () => z,
          eq: (alan: string, deger: unknown) => {
            filtreler.push({ alan, deger, op: "eq" });
            return z;
          },
          neq: (alan: string, deger: unknown) => {
            filtreler.push({ alan, deger, op: "neq" });
            return z;
          },
          in: () => z,
          limit: () => z,
          maybeSingle: async () => ({
            data: tablo === "stores" ? store : null,
            error: null,
          }),
          insert: async (satir: Record<string, unknown>) => {
            if (tablo === "audit_logs") auditLogs.push(satir);
            else inserted.push(satir);
            return { error: null };
          },
          update: (yama: Record<string, unknown>) => ({
            eq: () => ({
              eq: async () => {
                updated.push(yama);
                return { error: null };
              },
            }),
          }),
          then: (basari: (v: unknown) => unknown, hata: (e: unknown) => unknown) => {
            const isDigerMagaza = filtreler.some((f) => f.op === "neq");
            const data =
              tablo === "stores"
                ? isDigerMagaza
                  ? []
                  : store
                    ? [store]
                    : []
                : tablo === "store_articles"
                  ? isDigerMagaza
                    ? []
                    : articles
                  : products;
            return Promise.resolve({ data, error: null }).then(basari, hata);
          },
        };
        return z;
      },
    };
    return { admin, inserted, auditLogs, updated, rpcCalls };
  }

  it("API anahtarı yokken fail-closed null döner ve store_articles tablosuna yazmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_API_KEY", "");
    const { admin, inserted } = sahteAdmin({});
    const sonuc = await otomatikMagazaRehberiSenkronizeEt({
      admin: admin as never,
      storeId: "store-1",
      slug: "moda-orgu-evi",
    });
    expect(sonuc).toBeNull();
    expect(inserted).toHaveLength(0);
  });

  it("pasif_kartvizit veya 6 fiziksel bilgisi eksik mağazada rehber üretmez", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");
    const pasif = sahteAdmin({
      store: {
        id: "store-1",
        slug: "moda-orgu-evi",
        name: "Moda Örgü",
        shelf_image_url: "https://cdn.vixrex.com/kapak.webp",
        whatsapp: "905321234567",
        province_name: "İstanbul",
        district_name: "Kadıköy",
        address: "Caferağa Mah. Moda Cad. No:24",
        is_published: true,
        is_demo: false,
        created_at: "2024-01-01T00:00:00.000Z",
        trial_started_at: "2024-01-01T00:00:00.000Z",
        premium_expires_at: null,
        plan_tier: "pasif_kartvizit",
      },
    });
    expect(
      await otomatikMagazaRehberiSenkronizeEt({
        admin: pasif.admin as never,
        storeId: "store-1",
      }),
    ).toBeNull();

    const eksik = sahteAdmin({
      store: {
        id: "store-1",
        slug: "moda-orgu-evi",
        name: "Moda Örgü",
        shelf_image_url: "",
        whatsapp: "905321234567",
        province_name: "İstanbul",
        district_name: "Kadıköy",
        address: "Caferağa Mah.",
        is_published: true,
        is_demo: false,
        created_at: new Date().toISOString(),
        trial_started_at: new Date().toISOString(),
        premium_expires_at: null,
      },
    });
    expect(
      await otomatikMagazaRehberiSenkronizeEt({
        admin: eksik.admin as never,
        storeId: "store-1",
      }),
    ).toBeNull();
  });

  it("abartı veya yapay zekâ şişirmesi içeren çıktı gelirse kaydetmez ve kotayı iade eder", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");
    const { admin, inserted, rpcCalls } = sahteAdmin({});
    const sismeFetch: typeof fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_sisme_1",
          status: "completed",
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                baslik: "Kadıköy Alize Puffy İplik Seçimi ve Battaniye Rehberi",
                ozet: "Kadıköy Moda mağazamızda eşsiz ve mükemmel Alize Puffy iplik renklerini yerinde inceleyin, hemen teslim alın.",
                icerik_html: ornekUzmanRehberHtml(),
                hedef_konu: "Alize Puffy iplik",
                hedef_sehir: "Kadıköy",
                notlar: [],
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await otomatikMagazaRehberiSenkronizeEt({
      admin: admin as never,
      storeId: "store-1",
      fetcher: sismeFetch,
    });
    expect(sonuc).toBeNull();
    expect(inserted).toHaveLength(0);
    expect(rpcCalls.some((c) => c.fn === "refund_assistant_request")).toBe(true);
  });

  it("aktif tanisma mağazasında yayınlı rehber yoksa otomatik yayınlı rehber üretip kaydeder, taze rehber varken tekrar çağrıda atlar", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");
    const { admin, inserted } = sahteAdmin({ articles: [] });
    const basariliFetch: typeof fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_oto_rehber_1",
          status: "completed",
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                baslik: "Kadıköy Alize Puffy İplik Seçimi ve Battaniye Rehberi",
                ozet: "Kadıköy Moda mağazamızda Alize Puffy iplik renklerini yerinde inceleyin, yumak dokusunu karşılaştırıp aynı parti serisinden hemen teslim alın.",
                icerik_html: ornekUzmanRehberHtml(),
                hedef_konu: "Alize Puffy iplik",
                hedef_sehir: "Kadıköy",
                notlar: [],
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await otomatikMagazaRehberiSenkronizeEt({
      admin: admin as never,
      storeId: "store-1",
      fetcher: basariliFetch,
    });
    expect(sonuc?.islem).toBe("eklendi");
    expect(inserted).toHaveLength(1);
    expect(inserted[0]?.status).toBe("published");
    expect(inserted[0]?.cover_image_url).toBe("https://cdn.vixrex.com/alize.webp");

    const tazeMevcut = sahteAdmin({
      articles: [
        {
          id: "art-1",
          slug: sonuc!.slug,
          title: "Taze Rehber",
          status: "published",
          published_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ],
    });
    const fetchTekrar = vi.fn() as unknown as typeof fetch;
    const tekrarSonuc = await otomatikMagazaRehberiSenkronizeEt({
      admin: tazeMevcut.admin as never,
      storeId: "store-1",
      fetcher: fetchTekrar,
    });
    expect(tekrarSonuc).toBeNull();
    expect(fetchTekrar).not.toHaveBeenCalled();
  });

  it("bayat otomatik rehber (BLOG_TAZELEME_GUN) varsa mevcut otomatik yazıyı tazeler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");
    const simdi = Date.parse("2026-12-25T00:00:00.000Z");
    const eskiTarih = new Date(simdi - (BLOG_TAZELEME_GUN + 5) * 86_400_000).toISOString();
    const { admin, updated } = sahteAdmin({
      articles: [
        {
          id: "art-eski",
          slug: "rehber-eski-alize",
          title: "Eski Rehber",
          status: "published",
          published_at: eskiTarih,
          updated_at: eskiTarih,
        },
      ],
    });
    const tazeFetch: typeof fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_taze_rehber",
          status: "completed",
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                baslik: "Kadıköy Alize Puffy İplik Seçimi ve Battaniye Rehberi",
                ozet: "Kadıköy Moda mağazamızda Alize Puffy iplik renklerini yerinde inceleyin, yumak dokusunu karşılaştırıp aynı parti serisinden hemen teslim alın.",
                icerik_html: ornekUzmanRehberHtml(),
                hedef_konu: "Alize Puffy iplik",
                hedef_sehir: "Kadıköy",
                notlar: [],
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await otomatikMagazaRehberiSenkronizeEt({
      admin: admin as never,
      storeId: "store-1",
      fetcher: tazeFetch,
      simdiMs: simdi,
    });
    expect(sonuc).toEqual(
      expect.objectContaining({
        slug: "rehber-eski-alize",
        islem: "tazelendi",
      }),
    );
    expect(updated).toHaveLength(1);
    expect(updated[0]?.status).toBe("published");
  });

  it("otomatikMagazaRehberiSenkronizeEt ve blogTaslagiUret gerçek usage token maliyetini hesaplayıp audit_logs içine kaydeder; usage yoksa null maliyette kalır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");
    const { admin, auditLogs } = sahteAdmin({ articles: [] });
    const basariliFetch: typeof fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_blog_maliyet_1",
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
                icerik_html: ornekUzmanRehberHtml(),
                hedef_konu: "Alize Puffy iplik",
                hedef_sehir: "Kadıköy",
                notlar: [],
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await otomatikMagazaRehberiSenkronizeEt({
      admin: admin as never,
      storeId: "store-1",
      fetcher: basariliFetch,
    });

    expect(sonuc?.kullanimOzeti).toMatchObject({
      model: "gemini-4-hydrogen",
      girdiToken: 4_000,
      ciktiToken: 1_000,
      akilToken: 500,
      toplamToken: 5_500,
      aramaSorguSayisi: 0,
      tokenMaliyetiUsd: 0.01725,
      toplamMaliyetUsd: 0.01725,
      maliyetUsd: 0.01725,
    });
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0]).toMatchObject({
      action: "ai_blog_rehber_kullanim",
      target_type: "store",
      target_id: "store-1",
      metadata: expect.objectContaining({
        basarili: true,
        girdiToken: 4_000,
        ciktiToken: 1_000,
        akilToken: 500,
        maliyetUsd: 0.01725,
      }),
    });

    const usagesizFetch: typeof fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_blog_usagesiz",
          status: "completed",
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                baslik: "Kadıköy Alize Puffy İplik Seçimi ve Battaniye Rehberi",
                ozet: "Kadıköy Moda mağazamızda Alize Puffy iplik renklerini yerinde inceleyin, yumak dokusunu karşılaştırıp aynı parti serisinden hemen teslim alın.",
                icerik_html: ornekUzmanRehberHtml(),
                hedef_konu: "Alize Puffy iplik",
                hedef_sehir: "Kadıköy",
                notlar: [],
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const usagesizTaslak = await blogTaslagiUret(ornekVitrin, "Alize Puffy iplik", {
      fetcher: usagesizFetch,
    });
    expect(usagesizTaslak?.kullanimOzeti?.toplamToken).toBe(0);
    expect(usagesizTaslak?.kullanimOzeti?.tokenMaliyetiUsd).toBeNull();
    expect(usagesizTaslak?.kullanimOzeti?.maliyetUsd).toBeNull();
    expect(typeof usagesizTaslak?.kullanimOzeti?.sureMs).toBe("number");
  });

  it("blogTaslagiUret 1. tur usage olustuktan sonra 2. tur gecersiz JSON donup null uretse bile harcanan 1. ve 2. tur maliyetini basarili false ile audit_logs icine tekil yazar", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-anahtar-123");
    const { admin, auditLogs } = sahteAdmin({ articles: [] });
    let tur = 0;
    const ikincisiBozukFetch: typeof fetch = vi.fn(async (_input, init) => {
      const method = (init?.method ?? "POST").toUpperCase();
      if (method === "DELETE") {
        return new Response("{}", { status: 200 });
      }
      tur += 1;
      if (tur === 1) {
        return new Response(
          JSON.stringify({
            id: "int_blog_tur1",
            status: "completed",
            model: "gemini-4-hydrogen",
            usage: {
              input_tokens: 2_000,
              output_tokens: 500,
              thought_tokens: 250,
              total_tokens: 2_750,
            },
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  baslik: "Kısa",
                  ozet: "Kısa özet",
                  icerik_html: "<p>Çok kısa</p>",
                  hedef_konu: "Alize Puffy",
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
          id: "int_blog_tur2",
          status: "completed",
          model: "gemini-4-hydrogen",
          usage: {
            input_tokens: 2_000,
            output_tokens: 500,
            thought_tokens: 250,
            total_tokens: 2_750,
          },
          outputs: [{ type: "text", text: "gecersiz ikinci tur json" }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const sonuc = await otomatikMagazaRehberiSenkronizeEt({
      admin: admin as never,
      storeId: "store-1",
      fetcher: ikincisiBozukFetch,
    });

    expect(sonuc).toBeNull();
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0]).toMatchObject({
      action: "ai_blog_rehber_kullanim",
      target_type: "store",
      target_id: "store-1",
      metadata: expect.objectContaining({
        basarili: false,
        girdiToken: 4_000,
        ciktiToken: 1_000,
        akilToken: 500,
        toplamToken: 5_500,
        maliyetUsd: 0.01725,
      }),
    });
  });
});

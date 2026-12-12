import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BLOG_YAYIN_ESIGI } from "@/lib/blogSeo";
import { vitrinGoogleSeoPriziniCalistir } from "@/lib/vitrinSeoPriz";

interface BellekMagaza {
  id: string;
  slug: string;
  name: string | null;
  shelf_image_url: string | null;
  whatsapp: string | null;
  province_name: string | null;
  district_name: string | null;
  neighborhood_name: string | null;
  address: string | null;
  kategori: string | null;
  business_type: string | null;
  working_hours: string | null;
  description: string | null;
  corporate_bio: string | null;
  about_kicker: string | null;
  about_title: string | null;
  hero_badge: string | null;
  faq_items: unknown;
  is_published: boolean;
  is_demo: boolean;
  version: number;
  updated_at?: string;
}

interface BellekTaslak {
  store_id: string;
  draft_data: Record<string, unknown>;
  base_live_version: number;
  updated_at?: string;
}

interface BellekMakale {
  id: string;
  store_slug: string;
  slug: string;
  title: string;
  summary: string;
  content: string;
  cover_image_url: string | null;
  article_type: string;
  target_topic: string | null;
  target_city: string | null;
  seo_score: number;
  seo_errors: string[];
  status: string;
  created_at: string;
  published_at: string | null;
  updated_at: string | null;
}

interface BellekUrun {
  id: string;
  store_id: string;
  slug: string;
  name: string;
  brand: string | null;
  description: string | null;
  price_text: string | null;
  currency: string | null;
  image_urls: string[];
  seo_title: string | null;
  seo_description: string | null;
  fatura_kanit: unknown;
  is_active: boolean;
  is_visible: boolean;
  sort_order: number;
  updated_at?: string;
}

interface BellekVeritabani {
  store: BellekMagaza | null;
  draft: BellekTaslak | null;
  articles: BellekMakale[];
  products: BellekUrun[];
}

function sahteAdminOlustur(db: BellekVeritabani): SupabaseClient {
  const from = (tablo: string) => {
    if (tablo === "stores") {
      return {
        select: () => ({
          eq: (_alan: string, deger: unknown) => ({
            maybeSingle: async () => ({
              data: db.store && db.store.id === deger ? { ...db.store } : null,
              error: null,
            }),
          }),
        }),
        update: (yama: Record<string, unknown>) => ({
          eq: (_a1: string, idDegeri: unknown) => ({
            eq: (_a2: string, demoDegeri: unknown) => ({
              select: () => ({
                maybeSingle: async () => {
                  if (
                    !db.store ||
                    db.store.id !== idDegeri ||
                    db.store.is_demo !== demoDegeri
                  ) {
                    return { data: null, error: null };
                  }
                  db.store = {
                    ...db.store,
                    ...(yama as Partial<BellekMagaza>),
                    version: db.store.version + 1,
                  };
                  return { data: { version: db.store.version }, error: null };
                },
              }),
            }),
          }),
        }),
      };
    }

    if (tablo === "store_working_drafts") {
      return {
        select: () => ({
          eq: (_alan: string, storeId: unknown) => ({
            maybeSingle: async () => ({
              data:
                db.draft && db.draft.store_id === storeId
                  ? {
                      draft_data: { ...db.draft.draft_data },
                      base_live_version: db.draft.base_live_version,
                    }
                  : null,
              error: null,
            }),
          }),
        }),
        update: (yama: Record<string, unknown>) => ({
          eq: async (_alan: string, storeId: unknown) => {
            if (db.draft && db.draft.store_id === storeId) {
              db.draft = {
                ...db.draft,
                draft_data: (yama.draft_data as Record<string, unknown>) ?? db.draft.draft_data,
                base_live_version:
                  typeof yama.base_live_version === "number"
                    ? yama.base_live_version
                    : db.draft.base_live_version,
                updated_at:
                  typeof yama.updated_at === "string"
                    ? yama.updated_at
                    : db.draft.updated_at,
              };
            }
            return { data: null, error: null };
          },
        }),
      };
    }

    if (tablo === "products") {
      return {
        select: () => ({
          eq: (_a1: string, storeId: unknown) => ({
            eq: (_a2: string, activeVal: unknown) => ({
              eq: (_a3: string, visibleVal: unknown) => ({
                order: () => ({
                  limit: async (sinir: number) => ({
                    data: db.products
                      .filter(
                        (u) =>
                          u.store_id === storeId &&
                          u.is_active === activeVal &&
                          u.is_visible === visibleVal,
                      )
                      .sort((a, b) => a.sort_order - b.sort_order)
                      .slice(0, sinir)
                      .map((u) => ({ ...u })),
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
        update: (yama: Record<string, unknown>) => ({
          eq: (_a1: string, urunId: unknown) => ({
            eq: async (_a2: string, storeId: unknown) => {
              const idx = db.products.findIndex(
                (u) => u.id === urunId && u.store_id === storeId,
              );
              if (idx >= 0) {
                db.products[idx] = {
                  ...db.products[idx]!,
                  ...(yama as Partial<BellekUrun>),
                };
              }
              return { data: null, error: null };
            },
          }),
        }),
      };
    }

    if (tablo === "store_articles") {
      return {
        select: () => ({
          eq: (_a1: string, storeSlug: unknown) => ({
            gte: async (_a2: string, tarihIso: string) => ({
              data: db.articles
                .filter(
                  (m) =>
                    m.store_slug === storeSlug &&
                    Date.parse(m.created_at) >= Date.parse(tarihIso),
                )
                .map((m) => ({ id: m.id })),
              error: null,
            }),
            eq: (_a2: string, makaleSlug: unknown) => ({
              maybeSingle: async () => {
                const bulunan = db.articles.find(
                  (m) => m.store_slug === storeSlug && m.slug === makaleSlug,
                );
                return {
                  data: bulunan
                    ? {
                        id: bulunan.id,
                        published_at: bulunan.published_at,
                        updated_at: bulunan.updated_at,
                      }
                    : null,
                  error: null,
                };
              },
            }),
          }),
        }),
        insert: async (yeni: Record<string, unknown>) => {
          db.articles.push({
            id: `art-${db.articles.length + 1}`,
            store_slug: String(yeni.store_slug ?? ""),
            slug: String(yeni.slug ?? ""),
            title: String(yeni.title ?? ""),
            summary: String(yeni.summary ?? ""),
            content: String(yeni.content ?? ""),
            cover_image_url:
              typeof yeni.cover_image_url === "string" ? yeni.cover_image_url : null,
            article_type: String(yeni.article_type ?? "standard"),
            target_topic:
              typeof yeni.target_topic === "string" ? yeni.target_topic : null,
            target_city:
              typeof yeni.target_city === "string" ? yeni.target_city : null,
            seo_score: Number(yeni.seo_score ?? 0),
            seo_errors: Array.isArray(yeni.seo_errors)
              ? (yeni.seo_errors as string[])
              : [],
            status: String(yeni.status ?? "published"),
            created_at: new Date().toISOString(),
            published_at:
              typeof yeni.published_at === "string" ? yeni.published_at : null,
            updated_at:
              typeof yeni.updated_at === "string" ? yeni.updated_at : null,
          });
          return { data: null, error: null };
        },
        update: (yama: Record<string, unknown>) => ({
          eq: (_a1: string, id: unknown) => ({
            eq: async (_a2: string, storeSlug: unknown) => {
              const idx = db.articles.findIndex(
                (m) => m.id === id && m.store_slug === storeSlug,
              );
              if (idx >= 0) {
                db.articles[idx] = {
                  ...db.articles[idx]!,
                  ...(yama as Partial<BellekMakale>),
                };
              }
              return { data: null, error: null };
            },
          }),
        }),
      };
    }

    throw new Error(`Beklenmeyen tablo: ${tablo}`);
  };

  return { from } as unknown as SupabaseClient;
}

function tamMagazaOlustur(ek?: Partial<BellekMagaza>): BellekMagaza {
  return {
    id: "store-kadikoy-1",
    slug: "anadolu-züccaciye-kadikoy",
    name: "Anadolu Züccaciye",
    shelf_image_url: "https://cdn.vixrex.com/kapak/anadolu-zuccaciye.webp",
    whatsapp: "905321112233",
    province_name: "İstanbul",
    district_name: "Kadıköy",
    neighborhood_name: "Caferağa",
    address: "Caferağa Mah. Mühürdar Cad. No:42 Kadıköy",
    kategori: "diger",
    business_type: "Züccaciye ve Mutfak Eşyaları",
    working_hours: "09:30 - 20:00",
    description: null,
    corporate_bio: null,
    about_kicker: null,
    about_title: null,
    hero_badge: null,
    faq_items: [],
    is_published: true,
    is_demo: false,
    version: 3,
    ...ek,
  };
}

function ornekUrunlerOlustur(): BellekUrun[] {
  return [
    {
      id: "urun-pa-1",
      store_id: "store-kadikoy-1",
      slug: "pasabahce-elysia-6li-su-bardagi",
      name: "Paşabahçe Elysia 6'lı Su Bardağı 355 cc",
      brand: "Paşabahçe",
      description: "Kristal kesim görünümlü 6 parçalı cam su bardağı takımı.",
      price_text: "540 TL",
      currency: "TRY",
      image_urls: ["https://cdn.vixrex.com/urun/pasabahce-elysia-1.webp"],
      seo_title: null,
      seo_description: null,
      fatura_kanit: {
        kartDurumu: "kanitli",
        tedarikciUnvan: "GİZLİ TOPTAN CAM A.Ş.",
        tedarikciVkn: "1234567890",
        alisFiyati: 310.5,
        faturaNo: "GIB2026000098765",
        gorselKaynaklari: [
          {
            depoUrl: "https://cdn.vixrex.com/urun/pasabahce-elysia-1.webp",
            kaynakGorsel: "https://www.pasabahcemagazalari.com/cdn/elysia.jpg",
            kaynakSayfa:
              "https://www.pasabahcemagazalari.com/elysia-6li-mevsim-bardagi-355-cc",
          },
        ],
      },
      is_active: true,
      is_visible: true,
      sort_order: 1,
    },
    {
      id: "urun-kr-2",
      store_id: "store-kadikoy-1",
      slug: "karaca-biogranit-26cm-karniyarik-tenceresi",
      name: "Karaca Biogranit 26 cm Karnıyarık Tenceresi",
      brand: "Karaca",
      description: "Yanmaz yapışmaz granit kaplama cam kapaklı basık tencere.",
      price_text: "1.290 TL",
      currency: "TRY",
      image_urls: ["https://cdn.vixrex.com/urun/karaca-biogranit-26.webp"],
      seo_title: "Esnafın Özel Karaca Tencere Başlığı Kadıköy",
      seo_description: null,
      fatura_kanit: {
        gorselKaynaklari: [
          {
            depoUrl: "https://cdn.vixrex.com/urun/karaca-biogranit-26.webp",
            kaynakSayfa:
              "https://www.karaca.com/urun/karaca-biogranit-26-cm-karniyarik-tenceresi",
          },
        ],
      },
      is_active: true,
      is_visible: true,
      sort_order: 2,
    },
  ];
}

function zenginMakaleHtml(ekMetin = ""): string {
  return [
    `<p>Kadıköy Caferağa Mahallesi Mühürdar Caddesi üzerindeki Anadolu Züccaciye mağazamızda günlük sofra düzeninden misafir sunumlarına kadar dayanıklı cam ve pişirme gereçlerini yakından inceleyebilirsiniz. Özellikle <strong>Paşabahçe Elysia bardak</strong> serisi, dikey kesme cam dokusu ve dengeli taban ağırlığıyla hem su hem meşrubat ikramlarında estetik ve sağlam bir kullanım sunar. Fotoğraftan tahminde bulunmak yerine mağazamıza uğrayarak bardağın ışık kırılımını, cam kalınlığını ve elde tutuş dengesini bizzat deneyimleyebilirsiniz. ${ekMetin}</p>`,
    "<h2>Kadıköy Mağazamızda Paşabahçe Elysia Bardak ve Sofra Seçimi</h2>",
    '<p>Cam bardak takımı seçerken hacim ölçüsü, bulaşık makinesinde matlaşmaya karşı yüzey direnci ve taban dengesi en belirleyici kriterlerdir. Rafımızda yer alan <a href="/v/anadolu-züccaciye-kadikoy/urun/pasabahce-elysia-6li-su-bardagi">Paşabahçe Elysia 6\'lı Su Bardağı 355 cc</a> modeli, 355 cc iç hacmi sayesinde günlük su ve soğuk içecek servisinde ideal ölçüyü karşılar. Aynı alışverişte mutfak pişirme ihtiyaçlarınız için <a href="/v/anadolu-züccaciye-kadikoy/urun/karaca-biogranit-26cm-karniyarik-tenceresi">Karaca Biogranit 26 cm Karnıyarık Tenceresi</a> modelinin kapak uyumunu ve gövde ağırlığını da rafımızda kontrol edebilirsiniz.</p>',
    "<ul><li>Cam su bardağı setlerinde her parçanın ağız kenarı pürüzsüzlüğünü ve kutu içi sağlamlığını mağazamızda teslim alırken tek tek kontrol edebilirsiniz.</li><li>355 cc hacimli kesme desenli bardaklar hem günlük aile sofralarında hem de özel davet masalarında tabak takımlarıyla kolayca uyum sağlar.</li><li>Granit kaplama basık tencerelerde 26 cm çap ölçüsü dört kişilik zeytinyağlı ve fırın üstü ocak yemekleri için dengeli ısı dağılımı sunar.</li><li>Mağazamıza yola çıkmadan önce WhatsApp hattımızdan aradığınız takım adedini yazarak güncel raf stoğunu saniyeler içinde teyit edebilirsiniz.</li></ul>",
    "<h2>Yerinde İnceleyip Kırılma Riski Olmadan Mağazadan Teslim Avantajı</h2>",
    "<p>Cam ve porselen mutfak eşyalarında taşıma sırasındaki darbe riski en büyük endişedir. Kadıköy mağazamızdan yaptığınız alışverişlerde kutuyu birlikte açıp her bir parçayı yerinde kontrol ederek özenle paketlenmiş biçimde doğrudan teslim alırsınız. Eksik parça veya takım tamamlama ihtiyaçlarınızda aynı serinin devam ürünlerini yine dükkânımızda bulabilir, mevcut bardak ve tencere ölçülerinize birebir uyan alternatifleri yan yana karşılaştırabilirsiniz.</p>",
    "<h3>Cam ve Granit Mutfak Gereçlerinde Uzun Ömürlü Bakım Önerileri</h3>",
    "<p>Kesme desenli cam bardakların parlaklığını koruması için aşırı sert parlatıcı ayarlarından kaçınmak ve makine rafında bardakların birbirine temas etmeyeceği aralık bırakmak önerilir. Biogranit tencerelerde ise tahta veya silikon servis kaşığı kullanmak iç yüzey ömrünü uzatır. Güncel vitrin ürünlerimizi inceledikten sonra Caferağa Mahallesi Mühürdar Caddesi üzerindeki mağazamıza uğrayarak ürünleri yerinde görüp hemen teslim alabilirsiniz.</p>",
  ].join("\n");
}

function ornekGoogleSeoCiktisi(
  sssBirinciSoru = "Paşabahçe Elysia bardak takımı Kadıköy mağazanızda stokta mı?",
  ekMakaleMetni = "",
) {
  return {
    hero_badge: "Kadıköy Sofra ve Mutfak Uzmanı",
    description:
      "Kadıköy Caferağa'da Paşabahçe cam bardak takımları ve Karaca mutfak gereçlerini Anadolu Züccaciye mağazamızda yerinde inceleyip hemen teslim alın.",
    about_kicker: "Kadıköy Caferağa Mağazamız",
    about_title: "Kadıköy'de Seçkin Cam ve Mutfak Gereçleri Vitrini",
    corporate_bio:
      "İstanbul Kadıköy Caferağa Mahallesi Mühürdar Caddesi üzerinde hizmet veren Anadolu Züccaciye, Paşabahçe cam sofra grupları ve Karaca pişirme gereçlerini tek çatı altında buluşturur.\n\nVitrinimizdeki tüm bardak takımlarını ve mutfak ürünlerini mağazamızda yakından inceleyebilir, gelmeden önce WhatsApp hattımızdan güncel stok teyidi alarak ürünlerinizi yerinde kontrol edip teslim alabilirsiniz.",
    kategori_label: "Dekorasyon",
    faq_items: [
      {
        question: sssBirinciSoru,
        answer:
          "Vitrinimizde yer alan Paşabahçe Elysia 6'lı su bardağı takımını Kadıköy Caferağa mağazamızda yakından inceleyebilir, gelmeden önce WhatsApp üzerinden güncel adet teyidi alabilirsiniz.",
      },
      {
        question: "Karaca Biogranit 26 cm tencereyi mağazada görüp teslim alabilir miyim?",
        answer:
          "Evet, Mühürdar Caddesi No:42 adresindeki dükkânımızda tencerenin kapak ve iç yüzey kalitesini yerinde kontrol ederek doğrudan mağazamızdan teslim alabilirsiniz.",
      },
      {
        question: "Anadolu Züccaciye Kadıköy mağazasına nasıl ulaşabilirim?",
        answer:
          "Mağazamız Kadıköy Caferağa Mahallesi Mühürdar Caddesi No:42 adresindedir; 09:30 - 20:00 çalışma saatlerimiz içinde uğrayabilirsiniz.",
      },
      {
        question: "Cam bardak takımlarını teslim alırken kutu kontrolü yapılıyor mu?",
        answer:
          "Mağazamızdan teslim edilen tüm Paşabahçe cam takımları kutusu açılarak parça parça sağlamlık kontrolü yapıldıktan sonra paketlenir.",
      },
    ],
    articles: [
      {
        title: "Kadıköy Paşabahçe Elysia Bardak Seçimi ve Sofra Rehberi",
        summary:
          "Kadıköy mağazamızda Paşabahçe Elysia bardak takımını ve Karaca mutfak gereçlerini yerinde inceleyip kırılma riski olmadan teslim alma rehberi.",
        target_topic: "Paşabahçe Elysia bardak",
        target_city: "Kadıköy",
        cover_product_slug: "pasabahce-elysia-6li-su-bardagi",
        content_html: zenginMakaleHtml(ekMakaleMetni),
      },
    ],
    product_seo: [
      {
        product_id: "urun-pa-1",
        seo_title: "Paşabahçe Elysia 6'lı Su Bardağı 355 cc | Kadıköy Mağaza",
        seo_description:
          "Paşabahçe Elysia 6'lı 355 cc su bardağı takımı Kadıköy Caferağa Anadolu Züccaciye mağaza stoğunda; yerinde kontrol edip hemen teslim alabilirsiniz.",
      },
      {
        product_id: "urun-kr-2",
        seo_title: "Bu Başlık Dolu Olduğu İçin Yazılmamalı Kadıköy Mağaza",
        seo_description:
          "Karaca Biogranit 26 cm cam kapaklı karnıyarık tenceresi Kadıköy Anadolu Züccaciye mağaza rafında; yerinde inceleyip WhatsApp ile stok teyit edin.",
      },
    ],
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("vitrinGoogleSeoPriziniCalistir — 6 adım kapısı ve Google Interactions SEO prizi", () => {
  it("zorunlu 6 adımdan biri boşken veya is_published false iken Google API'yi hiç çağırmadan null döner", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    const sahteFetch = vi.fn() as unknown as typeof fetch;

    const yayindaDegilDb: BellekVeritabani = {
      store: tamMagazaOlustur({ is_published: false }),
      draft: null,
      articles: [],
      products: ornekUrunlerOlustur(),
    };
    expect(
      await vitrinGoogleSeoPriziniCalistir(
        sahteAdminOlustur(yayindaDegilDb),
        "store-kadikoy-1",
        { fetcher: sahteFetch, beklemeMs: 0 },
      ),
    ).toBeNull();

    const ilceBosDb: BellekVeritabani = {
      store: tamMagazaOlustur({ district_name: "" }),
      draft: null,
      articles: [],
      products: ornekUrunlerOlustur(),
    };
    expect(
      await vitrinGoogleSeoPriziniCalistir(
        sahteAdminOlustur(ilceBosDb),
        "store-kadikoy-1",
        { fetcher: sahteFetch, beklemeMs: 0 },
      ),
    ).toBeNull();

    const adresBosDb: BellekVeritabani = {
      store: tamMagazaOlustur({ address: "   " }),
      draft: null,
      articles: [],
      products: ornekUrunlerOlustur(),
    };
    expect(
      await vitrinGoogleSeoPriziniCalistir(
        sahteAdminOlustur(adresBosDb),
        "store-kadikoy-1",
        { fetcher: sahteFetch, beklemeMs: 0 },
      ),
    ).toBeNull();

    const kapakBosDb: BellekVeritabani = {
      store: tamMagazaOlustur({ shelf_image_url: null }),
      draft: null,
      articles: [],
      products: ornekUrunlerOlustur(),
    };
    expect(
      await vitrinGoogleSeoPriziniCalistir(
        sahteAdminOlustur(kapakBosDb),
        "store-kadikoy-1",
        { fetcher: sahteFetch, beklemeMs: 0 },
      ),
    ).toBeNull();

    expect(sahteFetch).not.toHaveBeenCalled();
  });

  it("6 adım dolu ve yayındayken interactions create -> get -> delete akışıyla stores, store_working_drafts, store_articles ve products kayıtlarını günceller", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const db: BellekVeritabani = {
      store: tamMagazaOlustur(),
      draft: {
        store_id: "store-kadikoy-1",
        draft_data: {
          name: "Anadolu Züccaciye",
          kategori: "diger",
          faq_items: [],
        },
        base_live_version: 3,
      },
      articles: [],
      products: ornekUrunlerOlustur(),
    };

    const adimlar: string[] = [];
    const gonderilenCreateGovdeleri: Array<Record<string, unknown>> = [];

    const sahteFetch: typeof fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();

        if (method === "POST" && /\/v1beta\/interactions(?:\?|$)/.test(url)) {
          adimlar.push("create");
          const ham =
            input instanceof Request
              ? await input.clone().text()
              : String(init?.body ?? "{}");
          gonderilenCreateGovdeleri.push(JSON.parse(ham) as Record<string, unknown>);
          return new Response(
            JSON.stringify({
              id: "int_vitrin_seo_42",
              status: "in_progress",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }

        if (method === "GET" && url.includes("/v1beta/interactions/int_vitrin_seo_42")) {
          adimlar.push("get");
          return new Response(
            JSON.stringify({
              id: "int_vitrin_seo_42",
              status: "completed",
              outputs: [
                {
                  type: "text",
                  text: JSON.stringify(ornekGoogleSeoCiktisi()),
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }

        if (method === "DELETE" && url.includes("/v1beta/interactions/int_vitrin_seo_42")) {
          adimlar.push("delete");
          return new Response(JSON.stringify({}), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }

        return new Response("Not Found", { status: 404 });
      },
    ) as unknown as typeof fetch;

    const sonuc = await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: sahteFetch, beklemeMs: 0 },
    );

    expect(adimlar).toEqual(["create", "get", "delete"]);
    const gonderilenCreateGovdesi = gonderilenCreateGovdeleri[0];
    expect(gonderilenCreateGovdesi?.background).toBe(true);
    expect(gonderilenCreateGovdesi?.store).toBe(true);
    expect(gonderilenCreateGovdesi?.tools).toEqual([
      { type: "google_search" },
      { type: "url_context" },
    ]);
    expect(gonderilenCreateGovdesi?.generation_config).toEqual({
      thinking_level: "medium",
    });

    const istekMetni = JSON.stringify(gonderilenCreateGovdesi?.input ?? "");
    expect(istekMetni).toContain("pasabahcemagazalari.com");
    expect(istekMetni).not.toContain("GİZLİ TOPTAN CAM");
    expect(istekMetni).not.toContain("1234567890");
    expect(istekMetni).not.toContain("310.5");
    expect(istekMetni).not.toContain("GIB2026000098765");

    expect(sonuc).not.toBeNull();
    expect(sonuc!.makaleSayisi).toBe(1);
    expect(sonuc!.urunSayisi).toBe(2);
    expect(sonuc!.magazaAlanlari).toEqual(
      expect.arrayContaining([
        "hero_badge",
        "description",
        "about_kicker",
        "about_title",
        "corporate_bio",
        "kategori",
        "faq_items",
      ]),
    );

    expect(db.store?.about_title).toBe(
      "Kadıköy'de Seçkin Cam ve Mutfak Gereçleri Vitrini",
    );
    expect(db.store?.corporate_bio).toContain("Caferağa Mahallesi");
    expect(db.store?.kategori).toBe("Dekorasyon");
    const sss = db.store?.faq_items as Array<{ id: string; question: string }>;
    expect(sss).toHaveLength(4);
    expect(sss.map((s) => s.id)).toEqual([
      "oto-sss-1",
      "oto-sss-2",
      "oto-sss-3",
      "oto-sss-4",
    ]);

    expect(db.store?.version).toBe(4);
    expect(db.draft?.base_live_version).toBe(4);
    expect(db.draft?.draft_data.about_title).toBe(db.store?.about_title);
    expect(db.draft?.draft_data.corporate_bio).toBe(db.store?.corporate_bio);
    expect(db.draft?.draft_data.kategori).toBe("Dekorasyon");
    expect(db.draft?.draft_data.faq_items).toEqual(sss);

    expect(db.articles).toHaveLength(1);
    expect(db.articles[0]?.slug).toBe("rehber-pasabahce-elysia-bardak");
    expect(db.articles[0]?.article_type).toBe("standard");
    expect(db.articles[0]?.status).toBe("published");
    expect(db.articles[0]?.cover_image_url).toBe(
      "https://cdn.vixrex.com/urun/pasabahce-elysia-1.webp",
    );
    expect(db.articles[0]?.seo_score).toBeGreaterThanOrEqual(BLOG_YAYIN_ESIGI);
    expect(db.articles[0]?.published_at).toBe(db.articles[0]?.updated_at);

    expect(db.products[0]?.seo_title).toBe(
      "Paşabahçe Elysia 6'lı Su Bardağı 355 cc | Kadıköy Mağaza",
    );
    expect(db.products[0]?.seo_description).toContain("Kadıköy");
    expect(db.products[1]?.seo_title).toBe(
      "Esnafın Özel Karaca Tencere Başlığı Kadıköy",
    );
    expect(db.products[1]?.seo_description).toContain("Karaca Biogranit");
  });

  it("esnafın elle yazdığı corporate_bio ve manuel faq_items alanlarını asla ezmez, ancak oto-sss-* olan otomatik SSS'leri yeni faturada tazeler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const esnafBio =
      "Esnafın kendi kalemiyle yazdığı özel mağaza tanıtımı kesinlikle korunmalıdır.";
    const otomatikEskiSss = [
      {
        id: "oto-sss-1",
        question: "Eski faturadaki otomatik soru?",
        answer: "Eski faturadaki otomatik yanıt.",
      },
    ];

    const dbOtomatikSss: BellekVeritabani = {
      store: tamMagazaOlustur({
        kategori: "Butik",
        about_title: "Esnafın Kendi Başlığı",
        corporate_bio: esnafBio,
        faq_items: otomatikEskiSss,
      }),
      draft: {
        store_id: "store-kadikoy-1",
        draft_data: {
          kategori: "Butik",
          about_title: "Esnafın Kendi Başlığı",
          corporate_bio: esnafBio,
          faq_items: otomatikEskiSss,
        },
        base_live_version: 3,
      },
      articles: [
        {
          id: "art-esnaf-1",
          store_slug: "anadolu-züccaciye-kadikoy",
          slug: "rehber-pasabahce-elysia-bardak",
          title: "Esnafın Elle Düzenlediği Rehber Başlığı",
          summary: "Esnafın elle düzenlediği özet metni burada yer alıyor.",
          content: "<p>Esnafın kendi düzenlediği içerik.</p>",
          cover_image_url: null,
          article_type: "standard",
          target_topic: "Paşabahçe Elysia bardak",
          target_city: "Kadıköy",
          seo_score: 85,
          seo_errors: [],
          status: "published",
          created_at: "2026-12-10T10:00:00.000Z",
          published_at: "2026-12-10T10:00:00.000Z",
          updated_at: "2026-12-11T15:30:00.000Z",
        },
      ],
      products: ornekUrunlerOlustur(),
    };

    const tazeFetch: typeof fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "DELETE") {
          return new Response("{}", { status: 200 });
        }
        return new Response(
          JSON.stringify({
            id: "int_taze_1",
            status: "completed",
            outputs: [
              {
                type: "text",
                text: JSON.stringify(
                  ornekGoogleSeoCiktisi(
                    "Yeni fatura sonrası Paşabahçe Elysia stokta mı?",
                    "Yeni seri stoklarımız güncellendi.",
                  ),
                ),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    ) as unknown as typeof fetch;

    await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(dbOtomatikSss),
      "store-kadikoy-1",
      { fetcher: tazeFetch, beklemeMs: 0 },
    );

    expect(dbOtomatikSss.store?.corporate_bio).toBe(esnafBio);
    expect(dbOtomatikSss.store?.about_title).toBe("Esnafın Kendi Başlığı");
    expect(dbOtomatikSss.store?.kategori).toBe("Butik");
    const yenilenenSss = dbOtomatikSss.store?.faq_items as Array<{
      id: string;
      question: string;
    }>;
    expect(yenilenenSss[0]?.id).toBe("oto-sss-1");
    expect(yenilenenSss[0]?.question).toBe(
      "Yeni fatura sonrası Paşabahçe Elysia stokta mı?",
    );
    expect(dbOtomatikSss.articles[0]?.title).toBe(
      "Esnafın Elle Düzenlediği Rehber Başlığı",
    );

    const manuelSss = [
      {
        id: "faq-manuel-1",
        question: "Pazar günleri Kadıköy mağazanız açık mı?",
        answer: "Pazar günleri saat 11:00 ile 18:00 arasında mağazamız açıktır.",
      },
    ];
    const dbManuelSss: BellekVeritabani = {
      store: tamMagazaOlustur({
        corporate_bio: esnafBio,
        about_title: "Esnafın Kendi Başlığı",
        faq_items: manuelSss,
      }),
      draft: {
        store_id: "store-kadikoy-1",
        draft_data: {
          corporate_bio: esnafBio,
          about_title: "Esnafın Kendi Başlığı",
          faq_items: manuelSss,
        },
        base_live_version: 3,
      },
      articles: [],
      products: ornekUrunlerOlustur(),
    };

    await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(dbManuelSss),
      "store-kadikoy-1",
      { fetcher: tazeFetch, beklemeMs: 0 },
    );

    expect(dbManuelSss.store?.corporate_bio).toBe(esnafBio);
    expect(dbManuelSss.store?.faq_items).toEqual(manuelSss);
    expect(dbManuelSss.draft?.draft_data.faq_items).toEqual(manuelSss);
  });
});

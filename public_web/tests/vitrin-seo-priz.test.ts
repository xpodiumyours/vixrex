import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
}));
vi.mock("@/lib/indexNow", () => ({
  notifyIndexNowUrls: vi.fn(async () => ({ sent: false, reason: "SKIPPED_ENV", urlCount: 0 })),
}));
import { BLOG_YAYIN_ESIGI, blogKelimeSayisi } from "@/lib/blogSeo";
import { notifyIndexNowUrls } from "@/lib/indexNow";
import { revalidatePath } from "next/cache";
import {
  vitrinGoogleSeoPriziniCalistir,
  vitrinSeoParmakIziOnbelleginiTemizle,
  vitrinYayinSonrasiSeoVeMerchantTetikle,
} from "@/lib/vitrinSeoPriz";
import { buildFaqPageJsonLd } from "@/lib/seoAeoFaq";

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
  created_at?: string;
  trial_started_at?: string;
  premium_expires_at?: string | null;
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
  source_type?: string | null;
  fatura_kanit: unknown;
  variants?: unknown;
  stock_quantity?: number | null;
  stock_status?: string | null;
  is_active: boolean;
  is_visible: boolean;
  sort_order: number;
  updated_at?: string;
}

interface BellekVeritabani {
  store: BellekMagaza | null;
  digerMagazalar?: BellekMagaza[];
  draft: BellekTaslak | null;
  articles: BellekMakale[];
  products: BellekUrun[];
  auditLogs?: Array<Record<string, unknown>>;
}

function sahteAdminOlustur(db: BellekVeritabani): SupabaseClient {
  const rpcSayimlari = new Map<string, number>();
  const from = (tablo: string) => {
    if (tablo === "stores") {
      return {
        select: () => {
          const filtreler: Array<(m: BellekMagaza) => boolean> = [];
          let sinir: number | undefined;
          const tumMagazalar = () =>
            [db.store, ...(db.digerMagazalar ?? [])].filter(
              (m): m is BellekMagaza => Boolean(m),
            );
          const cozulenListeyiAl = () => {
            let sonuc = tumMagazalar().filter((m) =>
              filtreler.every((filtre) => filtre(m)),
            );
            if (typeof sinir === "number") sonuc = sonuc.slice(0, sinir);
            return sonuc;
          };
          const builder: Record<string, unknown> = {
            eq: (alan: string, deger: unknown) => {
              filtreler.push(
                (m) =>
                  (m as unknown as Record<string, unknown>)[alan] === deger,
              );
              return builder;
            },
            neq: (alan: string, deger: unknown) => {
              filtreler.push(
                (m) =>
                  (m as unknown as Record<string, unknown>)[alan] !== deger,
              );
              return builder;
            },
            limit: (n: number) => {
              sinir = n;
              return builder;
            },
            maybeSingle: async () => {
              const sonuc = cozulenListeyiAl();
              return {
                data: sonuc[0] ? { ...sonuc[0] } : null,
                error: null,
              };
            },
            then: (
              resolve: (deger: unknown) => unknown,
              reject?: (hata: unknown) => unknown,
            ) =>
              Promise.resolve({
                data: cozulenListeyiAl().map((m) => ({ ...m })),
                error: null,
              }).then(resolve, reject),
          };
          return builder;
        },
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
                draft_data:
                  (yama.draft_data as Record<string, unknown>) ??
                  db.draft.draft_data,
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
        select: () => {
          const filtreler: Array<(u: BellekUrun) => boolean> = [];
          let siralamaAlani: string | null = null;
          let artan = true;
          const calistir = (sinir?: number) => {
            let sonuc = db.products.filter((u) =>
              filtreler.every((filtre) => filtre(u)),
            );
            if (siralamaAlani) {
              const alan = siralamaAlani;
              sonuc = [...sonuc].sort((a, b) => {
                const av = (a as unknown as Record<string, unknown>)[alan];
                const bv = (b as unknown as Record<string, unknown>)[alan];
                const karsilastirma =
                  typeof av === "number" && typeof bv === "number"
                    ? av - bv
                    : String(av ?? "").localeCompare(String(bv ?? ""));
                return artan ? karsilastirma : -karsilastirma;
              });
            }
            if (typeof sinir === "number") sonuc = sonuc.slice(0, sinir);
            return {
              data: sonuc.map((u) => ({ ...u })),
              error: null,
            };
          };
          const builder: Record<string, unknown> = {
            eq: (alan: string, deger: unknown) => {
              filtreler.push(
                (u) =>
                  (u as unknown as Record<string, unknown>)[alan] === deger,
              );
              return builder;
            },
            in: (alan: string, degerler: unknown) => {
              filtreler.push((u) =>
                Array.isArray(degerler)
                  ? degerler.includes(
                      (u as unknown as Record<string, unknown>)[alan],
                    )
                  : false,
              );
              return builder;
            },
            is: (alan: string, deger: unknown) => {
              filtreler.push(
                (u) =>
                  (u as unknown as Record<string, unknown>)[alan] === deger,
              );
              return builder;
            },
            order: (alan: string, secenek?: { ascending?: boolean }) => {
              siralamaAlani = alan;
              artan = secenek?.ascending !== false;
              return builder;
            },
            limit: async (sinir: number) => calistir(sinir),
            maybeSingle: async () => {
              const sonuc = calistir(1);
              return { data: sonuc.data[0] ?? null, error: null };
            },
            then: (
              resolve: (deger: unknown) => unknown,
              reject?: (hata: unknown) => unknown,
            ) => Promise.resolve(calistir()).then(resolve, reject),
          };
          return builder;
        },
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
        select: () => {
          const filtreler: Array<(m: BellekMakale) => boolean> = [];
          let siralamaAlani: string | null = null;
          let artan = true;
          let sinir: number | undefined;
          const calistir = () => {
            let sonuc = db.articles.filter((m) =>
              filtreler.every((filtre) => filtre(m)),
            );
            if (siralamaAlani) {
              const alan = siralamaAlani;
              sonuc = [...sonuc].sort((a, b) => {
                const av = (a as unknown as Record<string, unknown>)[alan];
                const bv = (b as unknown as Record<string, unknown>)[alan];
                const karsilastirma =
                  typeof av === "number" && typeof bv === "number"
                    ? av - bv
                    : String(av ?? "").localeCompare(String(bv ?? ""));
                return artan ? karsilastirma : -karsilastirma;
              });
            }
            if (typeof sinir === "number") sonuc = sonuc.slice(0, sinir);
            return {
              data: sonuc.map((m) => ({ ...m })),
              error: null,
            };
          };
          const builder: Record<string, unknown> = {
            eq: (alan: string, deger: unknown) => {
              filtreler.push(
                (m) =>
                  (m as unknown as Record<string, unknown>)[alan] === deger,
              );
              return builder;
            },
            in: (alan: string, degerler: unknown) => {
              filtreler.push((m) =>
                Array.isArray(degerler)
                  ? degerler.includes(
                      (m as unknown as Record<string, unknown>)[alan],
                    )
                  : false,
              );
              return builder;
            },
            gte: (alan: string, tarihIso: string) => {
              filtreler.push(
                (m) =>
                  Date.parse(
                    String(
                      (m as unknown as Record<string, unknown>)[alan] ?? "",
                    ),
                  ) >= Date.parse(tarihIso),
              );
              return builder;
            },
            order: (alan: string, secenek?: { ascending?: boolean }) => {
              siralamaAlani = alan;
              artan = secenek?.ascending !== false;
              return builder;
            },
            limit: (n: number) => {
              sinir = n;
              return builder;
            },
            maybeSingle: async () => {
              const sonuc = calistir();
              return { data: sonuc.data[0] ?? null, error: null };
            },
            then: (
              resolve: (deger: unknown) => unknown,
              reject?: (hata: unknown) => unknown,
            ) => Promise.resolve(calistir()).then(resolve, reject),
          };
          return builder;
        },
        insert: async (yeni: Record<string, unknown>) => {
          db.articles.push({
            id: `art-${db.articles.length + 1}`,
            store_slug: String(yeni.store_slug ?? ""),
            slug: String(yeni.slug ?? ""),
            title: String(yeni.title ?? ""),
            summary: String(yeni.summary ?? ""),
            content: String(yeni.content ?? ""),
            cover_image_url:
              typeof yeni.cover_image_url === "string"
                ? yeni.cover_image_url
                : null,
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

    if (tablo === "audit_logs") {
      return {
        insert: async (satir: Record<string, unknown>) => {
          db.auditLogs?.push(satir);
          return { error: null };
        },
      };
    }

    throw new Error(`Beklenmeyen tablo: ${tablo}`);
  };

  const rpc = async (
    fonksiyon: string,
    argumanlar: Record<string, unknown>,
  ) => {
    if (fonksiyon === "consume_assistant_request") {
      const anahtar = String(argumanlar.p_client_key ?? "");
      const maksimum = Number(argumanlar.p_max_requests ?? 0);
      const yeniSayi = (rpcSayimlari.get(anahtar) ?? 0) + 1;
      rpcSayimlari.set(anahtar, yeniSayi);
      const izinli = yeniSayi <= maksimum;
      return {
        data: [{ allowed: izinli, retry_after_seconds: izinli ? 0 : 900 }],
        error: null,
      };
    }
    return { data: null, error: null };
  };

  return { from, rpc } as unknown as SupabaseClient;
}

function ilceSorgusuBozukAdminOlustur(
  db: BellekVeritabani,
  mod: "hata" | "patlat",
): SupabaseClient {
  const gercekAdmin = sahteAdminOlustur(db) as unknown as {
    from: (tablo: string) => {
      select: (sutunlar: string) => unknown;
      update: (yama: Record<string, unknown>) => unknown;
    };
    rpc: (
      fonksiyon: string,
      argumanlar: Record<string, unknown>,
    ) => Promise<unknown>;
  };
  const from = (tablo: string) => {
    const gercekTablo = gercekAdmin.from(tablo);
    if (tablo !== "stores") return gercekTablo;
    return {
      ...gercekTablo,
      select: (sutunlar: string) => {
        if (sutunlar !== "id, slug") return gercekTablo.select(sutunlar);
        const builder: Record<string, unknown> = {
          eq: () => builder,
          neq: () => builder,
          then: (
            resolve: (deger: unknown) => unknown,
            reject?: (hata: unknown) => unknown,
          ) =>
            mod === "patlat"
              ? Promise.reject(new Error("stores baglanti koptu")).then(
                  resolve,
                  reject,
                )
              : Promise.resolve({
                  data: null,
                  error: { message: "stores sorgu hatasi" },
                }).then(resolve, reject),
        };
        return builder;
      },
    };
  };
  return { from, rpc: gercekAdmin.rpc } as unknown as SupabaseClient;
}

function ilceNegatifFetchOlustur(
  gonderilenGovdeler: Array<Record<string, unknown>>,
): typeof fetch {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = (
      input instanceof Request ? input.method : (init?.method ?? "GET")
    ).toUpperCase();
    if (method === "POST") {
      const ham =
        input instanceof Request
          ? await input.clone().text()
          : String(init?.body ?? "{}");
      gonderilenGovdeler.push(JSON.parse(ham) as Record<string, unknown>);
      return new Response(
        JSON.stringify({
          id: "int_ilce_negatif_1",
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
    if (method === "DELETE") {
      return new Response("{}", { status: 200 });
    }
    return new Response("Not Found", { status: 404 });
  }) as unknown as typeof fetch;
}

function govdedenIlceMakaleleriniCikar(
  govde: Record<string, unknown> | undefined,
): Array<{ title: string; slug: string }> {
  const girdiDizisi = govde?.input as Array<{ text?: unknown }> | undefined;
  const girdiMetni = String(girdiDizisi?.[0]?.text ?? "");
  const baglamPayload = JSON.parse(
    girdiMetni.slice(girdiMetni.indexOf("{")),
  ) as {
    ilcedeki_mevcut_makaleler: Array<{ title: string; slug: string }>;
  };
  return baglamPayload.ilcedeki_mevcut_makaleler;
}

function ilceNegatifDbOlustur(): BellekVeritabani {
  return {
    store: tamMagazaOlustur(),
    digerMagazalar: [
      tamMagazaOlustur({
        id: "store-diger-1",
        slug: "moda-cam-ev",
        name: "Moda Cam Ev",
      }),
    ],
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
    created_at: "2026-12-01T00:00:00.000Z",
    trial_started_at: new Date().toISOString(),
    premium_expires_at: null,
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
      source_type: "invoice",
      variants: [
        {
          id: "varyant-elysia-1",
          options: { beden: "6'lı 355 cc", renk: "Kristal Desenli" },
          stockQuantity: 12,
          stockStatus: "mevcut",
        },
      ],
      stock_quantity: 12,
      stock_status: "in_stock",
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
      source_type: "invoice",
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

function hirdavatUrunleriOlustur(): BellekUrun[] {
  return [
    {
      id: "urun-iz-1",
      store_id: "store-kadikoy-1",
      slug: "izeltas-kurbagacik-anahtar-250mm",
      name: "İzeltaş Kurbağacık Anahtar 250 mm",
      brand: "İzeltaş",
      description: "Krom vanadyum çelik dövme ayarlı kurbağacık anahtar.",
      price_text: "780 TL",
      currency: "TRY",
      image_urls: ["https://cdn.vixrex.com/urun/izeltas-kurbagacik-250.webp"],
      seo_title: null,
      seo_description: null,
      source_type: "invoice",
      fatura_kanit: {
        kartDurumu: "kanitli",
        gorselKaynaklari: [
          {
            depoUrl: "https://cdn.vixrex.com/urun/izeltas-kurbagacik-250.webp",
            kaynakSayfa:
              "https://www.izeltas.com.tr/urun/kurbagacik-anahtar-250-mm",
          },
        ],
      },
      is_active: true,
      is_visible: true,
      sort_order: 1,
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

function zenginHirdavatMakaleHtml(magazaSlug: string): string {
  return [
    `<p>Kadıköy Caferağa bölgesindeki atölye ustaları ve ev tadilatı yapan kullanıcılar için el aletinin çene boşluğunu ve çelik dengesini tezgahta deneyerek seçmek iş güvenliği açısından kritik önem taşır. Dükkânımızda yer alan <strong>İzeltaş kurbağacık anahtar</strong> modelleri, sıcak dövme krom vanadyum çeliği gövdesi sayesinde yüksek tork gerektiren tesisat ve somun sökme işlemlerinde uzun yıllar güvenle kullanılır. Kadıköy çevresindeki tüm güncel noktaları görmek için <a href="/kesfet/yerel/kadikoy/izeltas">Kadıköy İzeltaş satış noktaları</a> rehberini inceleyebilir veya doğrudan mağaza rafımıza uğrayabilirsiniz.</p>`,
    "<h2>Kadıköy Mağazamızda İzeltaş Kurbağacık Anahtar Seçim Kriterleri</h2>",
    `<p>Ayarlı anahtar satın alırken çene açılma kapasitesi, milimetrik lazer ölçü skalası ve tırtıllı ayar makarasının takılmadan dönmesi en önemli kalite göstergeleridir. Vitrinimizde sergilenen <a href="/v/${magazaSlug}/urun/izeltas-kurbagacik-anahtar-250mm">İzeltaş Kurbağacık Anahtar 250 mm</a> modeli, hem su tesisatı rekorlarında hem de mekanik montaj somunlarında kaydırma yapmadan tam kavrama sağlar. Mağazamıza geldiğinizde anahtarın sap ergonomisini elinizde tartarak işinize en uygun boyu yerinde belirleyebilirsiniz.</p>`,
    "<ul><li>250 mm gövde uzunluğu ev tipi sıhhi tesisat bağlantılarında ve dar tezgah altı alanlarda ideal manivela kuvveti üretir.</li><li>Fosfat ve krom kaplama yüzey yapısı nemli çalışma ortamlarında paslanmaya karşı ekstra koruma sağlar.</li><li>Hareketli çene kızak toleransının sıkılığını mağazamızda teslim alırken bizzat test ederek somun köşe aşınmasını önleyebilirsiniz.</li><li>Dükkânımıza yola çıkmadan önce WhatsApp hattımızdan aradığınız anahtar ölçüsünün güncel raf adedini hızlıca sorabilirsiniz.</li></ul>",
    "<h2>Tezgahta Deneyerek Hemen Teslim Alma ve Usta Desteği</h2>",
    "<p>El aletlerinde yalnızca katalog ölçüsüne bakmak bazen kullanılacak somun veya boru rekoru çapıyla uyumsuzluk yaşanmasına neden olabilir. Kadıköy mağazamıza mevcut bağlantı parçanızla birlikte gelerek çene açıklığını birebir eşleştirebilir, beklemeden aynı gün takım çantanızı tamamlayabilirsiniz. Doğru anahtar boyunu seçmek hem bağlantı elemanının diş yapısını korur hem de çalışma süresini kısaltır.</p>",
    "<h3>Krom Vanadyum El Aletlerinde Bakım ve Saklama İpuçları</h3>",
    "<p>Ayarlı kurbağacık anahtarların sonsuz vida mekanizmasını toz ve metal talaşından arındırmak, gerektiğinde ince makine yağıyla hafifçe yağlamak çene hareketinin yıllarca ilk günkü akıcılığında kalmasını sağlar. İş bitiminde nemli yüzeyleri kuru bezle silerek takım çantasında muhafaza etmeniz çeliğin ömrünü uzatır. Caferağa Mahallesi Mühürdar Caddesi üzerindeki mağazamızda tüm el aleti çeşitlerimizi yakından inceleyip hemen teslim alabilirsiniz.</p>",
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
    business_type: "Züccaciye ve Mutfak",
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
  vitrinSeoParmakIziOnbelleginiTemizle();
});

describe("vitrinGoogleSeoPriziniCalistir — 6 adım kapısı ve Google Interactions SEO prizi", () => {
  it("zorunlu 6 adımdan biri boşken veya is_published false iken Google API'yi hiç çağırmadan null döner", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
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

  it("durum adımı bütçesi maxDuration içinde kalır: sürekli in_progress yanıtta en fazla 65 sorgu yapar (65 x 3 sn = 195 sn <= 300 sn)", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    vi.useFakeTimers();
    try {
      const db: BellekVeritabani = {
        store: tamMagazaOlustur(),
        draft: null,
        articles: [],
        products: ornekUrunlerOlustur(),
      };
      let getSayisi = 0;
      const sahteFetch = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = input instanceof Request ? input.url : String(input);
          const method = (
            input instanceof Request ? input.method : (init?.method ?? "GET")
          ).toUpperCase();
          if (method === "POST" && /\/v1beta\/interactions(?:\?|$)/.test(url)) {
            return new Response(
              JSON.stringify({ id: "int_butce_1", status: "in_progress" }),
              { status: 200, headers: { "content-type": "application/json" } },
            );
          }
          if (method === "GET" && url.includes("/v1beta/interactions/int_butce_1")) {
            getSayisi += 1;
            return new Response(
              JSON.stringify({ id: "int_butce_1", status: "in_progress" }),
              { status: 200, headers: { "content-type": "application/json" } },
            );
          }
          if (method === "DELETE") {
            return new Response(JSON.stringify({}), {
              status: 200,
              headers: { "content-type": "application/json" },
            });
          }
          return new Response("Not Found", { status: 404 });
        },
      ) as unknown as typeof fetch;

      const calisma = vitrinGoogleSeoPriziniCalistir(
        sahteAdminOlustur(db),
        "store-kadikoy-1",
        { fetcher: sahteFetch },
      );
      await vi.advanceTimersByTimeAsync(65 * 3_000);
      const sonuc = await calisma;

      expect(sonuc).toBeNull();
      expect(getSayisi).toBe(65);
      expect(getSayisi * 3_000).toBeLessThanOrEqual(300_000);
    } finally {
      vi.useRealTimers();
    }
  });

  it("6 adım dolu ve yayındayken interactions create -> get -> delete akışıyla stores, store_working_drafts, store_articles ve products kayıtlarını günceller", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));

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
          gonderilenCreateGovdeleri.push(
            JSON.parse(ham) as Record<string, unknown>,
          );
          return new Response(
            JSON.stringify({
              id: "int_vitrin_seo_42",
              status: "in_progress",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }

        if (
          method === "GET" &&
          url.includes("/v1beta/interactions/int_vitrin_seo_42")
        ) {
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

        if (
          method === "DELETE" &&
          url.includes("/v1beta/interactions/int_vitrin_seo_42")
        ) {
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
    expect(gonderilenCreateGovdesi?.tools).toBeUndefined();
    expect(gonderilenCreateGovdesi?.generation_config).toEqual({
      thinking_level: "medium",
    });

    const istekMetni = JSON.stringify(gonderilenCreateGovdesi?.input ?? "");
    expect(istekMetni).toContain("Kristal Desenli");
    expect(istekMetni).toContain("stok_adedi");
    expect(istekMetni).toContain("sabit TL rakamı yazma");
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
        "faq_items",
      ]),
    );

    expect(db.store?.about_title).toBe(
      "Kadıköy'de Seçkin Cam ve Mutfak Gereçleri Vitrini",
    );
    expect(db.store?.corporate_bio).toContain("Caferağa Mahallesi");
    expect(db.store?.kategori).toBe("diger");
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
    expect(db.draft?.draft_data.kategori).toBe("diger");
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

  it("aynı ilçedeki diğer mağazaların yayınlanmış başlıklarını isteme tekrar yasağı olarak verir ve slug çakışmasında mağaza slug'ıyla ayrıştırır", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));

    const db: BellekVeritabani = {
      store: tamMagazaOlustur(),
      digerMagazalar: [
        tamMagazaOlustur({
          id: "store-kadikoy-2",
          slug: "moda-cam-ev",
          name: "Moda Cam Ev",
        }),
      ],
      draft: null,
      articles: [
        {
          id: "art-diger-1",
          store_slug: "moda-cam-ev",
          slug: "rehber-pasabahce-elysia-bardak",
          title: "Kadıköy Paşabahçe Elysia Bardak Seçimi ve Sofra Rehberi",
          summary: "Diğer mağazanın yayınlanmış özeti burada yer alıyor.",
          content: "<p>Diğer mağazanın yayınlanmış rehberi.</p>",
          cover_image_url: null,
          article_type: "standard",
          target_topic: "Paşabahçe Elysia bardak",
          target_city: "Kadıköy",
          seo_score: 85,
          seo_errors: [],
          status: "published",
          created_at: "2026-12-14T10:00:00.000Z",
          published_at: "2026-12-14T10:00:00.000Z",
          updated_at: "2026-12-14T10:00:00.000Z",
        },
        {
          id: "art-diger-taslak",
          store_slug: "moda-cam-ev",
          slug: "rehber-yayinlanmamis-bosch",
          title: "Yayınlanmamış Taslak Başlığı Kesinlikle Görünmemeli",
          summary: "Taslak özeti burada yer alıyor.",
          content: "<p>Taslak içerik.</p>",
          cover_image_url: null,
          article_type: "standard",
          target_topic: "Bosch",
          target_city: "Kadıköy",
          seo_score: 10,
          seo_errors: [],
          status: "draft",
          created_at: "2026-12-15T10:00:00.000Z",
          published_at: null,
          updated_at: "2026-12-15T10:00:00.000Z",
        },
      ],
      products: ornekUrunlerOlustur(),
    };

    const gonderilenGovdeler: Array<Record<string, unknown>> = [];
    const sahteFetch: typeof fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "POST") {
          const ham =
            input instanceof Request
              ? await input.clone().text()
              : String(init?.body ?? "{}");
          gonderilenGovdeler.push(JSON.parse(ham) as Record<string, unknown>);
          return new Response(
            JSON.stringify({
              id: "int_ilce_tekrar_1",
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
        if (method === "DELETE") {
          return new Response("{}", { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      },
    ) as unknown as typeof fetch;

    const sonuc = await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: sahteFetch, beklemeMs: 0 },
    );

    expect(sonuc).not.toBeNull();
    expect(sonuc!.makaleSayisi).toBe(1);
    expect(gonderilenGovdeler[0]?.tools).toBeUndefined();
    const govdeMetni = JSON.stringify(gonderilenGovdeler[0] ?? "");
    expect(govdeMetni).toContain("İLÇEDEKİ MEVCUT BAŞLIKLAR — TEKRAR YASAĞI");
    expect(govdeMetni).toContain(
      "Kadıköy Paşabahçe Elysia Bardak Seçimi ve Sofra Rehberi",
    );
    expect(govdeMetni).not.toContain("Yayınlanmamış Taslak Başlığı");
    expect(govdeMetni).toContain("sabit TL rakamı yazma");

    const girdiDizisi = gonderilenGovdeler[0]?.input as
      | Array<{ text?: unknown }>
      | undefined;
    const girdiMetni = String(girdiDizisi?.[0]?.text ?? "");
    const baglamPayload = JSON.parse(
      girdiMetni.slice(girdiMetni.indexOf("{")),
    ) as {
      ilcedeki_mevcut_makaleler: Array<{ title: string; slug: string }>;
    };
    expect(baglamPayload.ilcedeki_mevcut_makaleler).toEqual([
      {
        title: "Kadıköy Paşabahçe Elysia Bardak Seçimi ve Sofra Rehberi",
        slug: "rehber-pasabahce-elysia-bardak",
      },
    ]);

    const eklenenMakale = db.articles.find(
      (m) => m.store_slug === "anadolu-züccaciye-kadikoy",
    );
    expect(eklenenMakale?.slug).toBe(
      "rehber-anadolu-züccaciye-kadikoy-pasabahce-elysia-bardak",
    );
    expect(sonuc!.makaleSlug).toBe(eklenenMakale?.slug);
  });

  it("ilce mağaza sorgusu hata döndürürse console.warn basar ve yayın akışı boş ilçe listesiyle sürer", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const gonderilenGovdeler: Array<Record<string, unknown>> = [];
      const sonuc = await vitrinGoogleSeoPriziniCalistir(
        ilceSorgusuBozukAdminOlustur(ilceNegatifDbOlustur(), "hata"),
        "store-kadikoy-1",
        { fetcher: ilceNegatifFetchOlustur(gonderilenGovdeler), beklemeMs: 0 },
      );
      expect(sonuc).not.toBeNull();
      expect(warnSpy).toHaveBeenCalledWith(
        "[vitrinSeoPriz] ilce makaleleri okunamadi:",
        expect.stringContaining("stores sorgu hatasi"),
      );
      expect(govdedenIlceMakaleleriniCikar(gonderilenGovdeler[0])).toEqual(
        [],
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("ilce mağaza sorgusu istisna fırlatırsa console.warn basar ve yayın akışı boş ilçe listesiyle sürer", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const gonderilenGovdeler: Array<Record<string, unknown>> = [];
      const sonuc = await vitrinGoogleSeoPriziniCalistir(
        ilceSorgusuBozukAdminOlustur(ilceNegatifDbOlustur(), "patlat"),
        "store-kadikoy-1",
        { fetcher: ilceNegatifFetchOlustur(gonderilenGovdeler), beklemeMs: 0 },
      );
      expect(sonuc).not.toBeNull();
      expect(warnSpy).toHaveBeenCalledWith(
        "[vitrinSeoPriz] ilce makaleleri okunamadi:",
        expect.stringContaining("stores baglanti koptu"),
      );
      expect(govdedenIlceMakaleleriniCikar(gonderilenGovdeler[0])).toEqual(
        [],
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("district_name null iken priz Google API'yi hiç çağırmadan null döner", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const db = ilceNegatifDbOlustur();
    db.store = tamMagazaOlustur({ district_name: null });
    const hicCagrilmayanFetch = vi.fn() as unknown as typeof fetch;
    const sonuc = await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: hicCagrilmayanFetch, beklemeMs: 0 },
    );
    expect(sonuc).toBeNull();
    expect(hicCagrilmayanFetch).not.toHaveBeenCalled();
  });

  it("esnafın elle yazdığı corporate_bio ve manuel faq_items alanlarını asla ezmez, ancak oto-sss-* olan otomatik SSS'leri yeni faturada tazeler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));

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

    expect(dbOtomatikSss.store?.corporate_bio).toContain("Caferağa Mahallesi");
    expect(dbOtomatikSss.store?.about_title).toBe(
      "Kadıköy'de Seçkin Cam ve Mutfak Gereçleri Vitrini",
    );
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

    expect(dbManuelSss.store?.corporate_bio).toContain("Caferağa Mahallesi");
    expect(dbManuelSss.store?.faq_items).toEqual(manuelSss);
    expect(dbManuelSss.draft?.draft_data.faq_items).toEqual(manuelSss);
  });

  it("7 aktif kategoriye girmeyen hırdavat/nalbur esnafında kategori_label boş döndüğünde yanlış kategori yazmaz, business_type alanını stores ve store_working_drafts içine eşitler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));

    const magazaSlug = "kadikoy-usta-nalburiye";
    const db: BellekVeritabani = {
      store: tamMagazaOlustur({
        slug: magazaSlug,
        name: "Kadıköy Usta Nalburiye",
        kategori: "",
        business_type: "",
      }),
      draft: {
        store_id: "store-kadikoy-1",
        draft_data: {
          name: "Kadıköy Usta Nalburiye",
          kategori: "",
          business_type: "",
          faq_items: [],
        },
        base_live_version: 3,
      },
      articles: [],
      products: hirdavatUrunleriOlustur(),
    };

    const hirdavatCiktisi = {
      ...ornekGoogleSeoCiktisi(),
      hero_badge: "Kadıköy El Aletleri Uzmanı",
      description:
        "Kadıköy Caferağa'da İzeltaş kurbağacık anahtar ve profesyonel el aletlerini Kadıköy Usta Nalburiye mağazamızda yerinde deneyip hemen teslim alın.",
      about_kicker: "Kadıköy Nalbur ve Hırdavat",
      about_title: "Kadıköy'de İzeltaş El Aletleri ve Hırdavat Mağazası",
      corporate_bio:
        "İstanbul Kadıköy Caferağa Mahallesi Mühürdar Caddesi üzerinde hizmet veren Kadıköy Usta Nalburiye, İzeltaş el aletleri ve tesisat ekipmanlarını ustalarla buluşturur.\n\nTezgahımızdaki tüm anahtar ve el aleti ölçülerini mağazamızda yerinde deneyebilir, gelmeden önce WhatsApp hattımızdan güncel raf stoğunu teyit ederek hemen teslim alabilirsiniz.",
      kategori_label: "",
      business_type: "Hırdavat ve El Aletleri",
      articles: [
        {
          title: "Kadıköy İzeltaş Kurbağacık Anahtar Seçim Rehberi",
          summary:
            "Kadıköy mağazamızda İzeltaş kurbağacık anahtar ölçülerini tezgahta deneyerek doğru çene açıklığını seçme ve yerinde teslim alma rehberi.",
          target_topic: "İzeltaş kurbağacık anahtar",
          target_city: "Kadıköy",
          cover_product_slug: "izeltas-kurbagacik-anahtar-250mm",
          content_html: zenginHirdavatMakaleHtml(magazaSlug),
        },
      ],
      product_seo: [
        {
          product_id: "urun-iz-1",
          seo_title: "İzeltaş Kurbağacık Anahtar 250 mm | Kadıköy Mağaza",
          seo_description:
            "İzeltaş 250 mm krom vanadyum kurbağacık anahtar Kadıköy Usta Nalburiye mağaza stoğunda; çene açıklığını yerinde deneyip hemen teslim alın.",
        },
      ],
    };

    const sahteFetch: typeof fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "DELETE") {
          return new Response("{}", { status: 200 });
        }
        return new Response(
          JSON.stringify({
            id: "int_hirdavat_1",
            status: "completed",
            outputs: [
              {
                type: "text",
                text: JSON.stringify(hirdavatCiktisi),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    ) as unknown as typeof fetch;

    const sonuc = await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: sahteFetch, beklemeMs: 0 },
    );

    expect(sonuc).not.toBeNull();
    expect(sonuc!.magazaAlanlari).toContain("business_type");
    expect(sonuc!.magazaAlanlari).not.toContain("kategori");
    expect(db.store?.kategori).toBe("");
    expect(db.store?.business_type).toBe("Hırdavat ve El Aletleri");
    expect(db.draft?.draft_data.kategori).toBe("");
    expect(db.draft?.draft_data.business_type).toBe("Hırdavat ve El Aletleri");
  });

  it("ilk turda 64 karakter makale başlığı ve 63 karakter ürün seo_title geldiğinde kesme yapmadan previous_interaction_id ile ikinci Google interaction çağırır, 48 karakterlik düzeltilmiş başlıkları kaydeder ve her iki interaction ID'yi siler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));

    const uzunMakaleBasligi =
      "Kadıköy Paşabahçe Elysia Bardak Takımı Seçimi ve Sofra Rehberler";
    const uzunUrunSeoBasligi =
      "Paşabahçe Elysia 6'lı Su Bardağı 355 cc Takımı | Kadıköy Mağaza";
    const duzeltilmisMakaleBasligi =
      "Kadıköy Paşabahçe Elysia Bardak ve Sofra Rehberi";
    const duzeltilmisUrunSeoBasligi =
      "Paşabahçe Elysia 6'lı Bardak 355cc | Kadıköy Raf";

    expect(uzunMakaleBasligi).toHaveLength(64);
    expect(uzunUrunSeoBasligi).toHaveLength(63);
    expect(duzeltilmisMakaleBasligi).toHaveLength(48);
    expect(duzeltilmisUrunSeoBasligi).toHaveLength(48);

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

    const ilkTurCiktisi = ornekGoogleSeoCiktisi();
    ilkTurCiktisi.articles[0]!.title = uzunMakaleBasligi;
    ilkTurCiktisi.product_seo[0]!.seo_title = uzunUrunSeoBasligi;

    const ikinciTurCiktisi = ornekGoogleSeoCiktisi();
    ikinciTurCiktisi.articles[0]!.title = duzeltilmisMakaleBasligi;
    ikinciTurCiktisi.product_seo[0]!.seo_title = duzeltilmisUrunSeoBasligi;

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

          if (createGovdeleri.length === 1) {
            return new Response(
              JSON.stringify({
                id: "int_ilk_tur_64",
                status: "in_progress",
              }),
              { status: 200, headers: { "content-type": "application/json" } },
            );
          }

          return new Response(
            JSON.stringify({
              id: "int_ikinci_tur_48",
              status: "in_progress",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }

        if (
          method === "GET" &&
          url.includes("/v1beta/interactions/int_ilk_tur_64")
        ) {
          return new Response(
            JSON.stringify({
              id: "int_ilk_tur_64",
              status: "completed",
              outputs: [
                {
                  type: "text",
                  text: JSON.stringify(ilkTurCiktisi),
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }

        if (
          method === "GET" &&
          url.includes("/v1beta/interactions/int_ikinci_tur_48")
        ) {
          return new Response(
            JSON.stringify({
              id: "int_ikinci_tur_48",
              status: "completed",
              outputs: [
                {
                  type: "text",
                  text: JSON.stringify(ikinciTurCiktisi),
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

    expect(createGovdeleri).toHaveLength(2);
    expect(createGovdeleri[1]?.previous_interaction_id).toBe("int_ilk_tur_64");
    expect(createGovdeleri[1]?.background).toBe(true);
    expect(createGovdeleri[1]?.store).toBe(true);
    const ikinciGirdi = String(createGovdeleri[1]?.input ?? "");
    expect(ikinciGirdi).toContain("duzeltilecek_alanlar");
    expect(ikinciGirdi).toContain("64");
    expect(ikinciGirdi).toContain("63");

    expect(sonuc).not.toBeNull();
    expect(sonuc!.makaleSayisi).toBe(1);
    expect(sonuc!.urunSayisi).toBe(2);
    expect(db.articles).toHaveLength(1);
    expect(db.articles[0]?.title).toBe(duzeltilmisMakaleBasligi);
    expect(db.products[0]?.seo_title).toBe(duzeltilmisUrunSeoBasligi);
    expect(silinenIdler).toEqual(["int_ilk_tur_64", "int_ikinci_tur_48"]);
  });

  it("Google girdi bağlamında yerel_marka_sayfalari listesini iletir ve makale içindeki hem /kesfet/yerel/kadikoy/izeltas hem /v/.../urun/... bağlantılarını koruyarak kaydeder", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));

    const magazaSlug = "kadikoy-izeltas-nalbur";
    const db: BellekVeritabani = {
      store: tamMagazaOlustur({
        slug: magazaSlug,
        name: "Kadıköy İzeltaş Nalbur",
        kategori: "",
        business_type: "",
      }),
      draft: null,
      articles: [],
      products: hirdavatUrunleriOlustur(),
    };

    const gonderilenGovdeler: Array<Record<string, unknown>> = [];
    const cikti = {
      ...ornekGoogleSeoCiktisi(),
      kategori_label: "",
      business_type: "Hırdavat ve El Aletleri",
      articles: [
        {
          title: "Kadıköy İzeltaş Kurbağacık Anahtar Seçim Rehberi",
          summary:
            "Kadıköy mağazamızda İzeltaş kurbağacık anahtar modellerini yerinde deneyerek doğru ölçüyü seçme ve aynı gün mağazadan teslim alma rehberi.",
          target_topic: "İzeltaş kurbağacık anahtar",
          target_city: "Kadıköy",
          cover_product_slug: "izeltas-kurbagacik-anahtar-250mm",
          content_html: zenginHirdavatMakaleHtml(magazaSlug),
        },
      ],
      product_seo: [
        {
          product_id: "urun-iz-1",
          seo_title: "İzeltaş Kurbağacık Anahtar 250 mm | Kadıköy Mağaza",
          seo_description:
            "İzeltaş 250 mm krom vanadyum kurbağacık anahtar Kadıköy İzeltaş Nalbur rafında; yerinde deneyip WhatsApp stok teyidiyle hemen teslim alın.",
        },
      ],
    };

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
          gonderilenGovdeler.push(JSON.parse(ham) as Record<string, unknown>);
          return new Response(
            JSON.stringify({
              id: "int_yerel_baglanti_1",
              status: "completed",
              outputs: [
                {
                  type: "text",
                  text: JSON.stringify(cikti),
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }

        if (method === "DELETE") {
          return new Response("{}", { status: 200 });
        }

        return new Response("Not Found", { status: 404 });
      },
    ) as unknown as typeof fetch;

    const sonuc = await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: sahteFetch, beklemeMs: 0 },
    );

    expect(sonuc).not.toBeNull();
    expect(sonuc!.makaleSayisi).toBe(1);
    const ilkGirdiMetni = JSON.stringify(gonderilenGovdeler[0]?.input ?? "");
    expect(ilkGirdiMetni).toContain("yerel_marka_sayfalari");
    expect(ilkGirdiMetni).toContain("/kesfet/yerel/kadikoy/izeltas");

    expect(db.articles).toHaveLength(1);
    expect(db.articles[0]?.content).toContain(
      '<a href="/kesfet/yerel/kadikoy/izeltas">',
    );
    expect(db.articles[0]?.content).toContain(
      `<a href="/v/${magazaSlug}/urun/izeltas-kurbagacik-anahtar-250mm">`,
    );
  });

  it("55 ürünlü mağazada 53. sıradaki seo_title null ürün 50 ürünlük çalışma listesine öncelikle girer", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));

    const urunler: BellekUrun[] = Array.from({ length: 55 }, (_, idx) => {
      const sira = idx + 1;
      return {
        id: `urun-${sira}`,
        store_id: "store-kadikoy-1",
        slug: `urun-${sira}-slug`,
        name: `Kadıköy Mutfak Ürünü ${sira}`,
        brand: "Paşabahçe",
        description: "Kadıköy mağaza rafında yerinde incelenebilir mutfak ürünü.",
        price_text: "100 TL",
        currency: "TRY",
        image_urls: ["https://cdn.vixrex.com/urun/genel-1.webp"],
        seo_title:
          sira === 53 ? null : `Dolu SEO Başlığı Ürün ${sira} Kadıköy Mağaza`,
        seo_description: `Dolu ürün açıklaması ${sira} Kadıköy mağaza rafında yerinde kontrol edilip hemen teslim alınabilir ürün bilgisi burada yer alır.`,
        source_type: "invoice",
        fatura_kanit: {},
        is_active: true,
        is_visible: true,
        sort_order: sira,
      };
    });

    const db: BellekVeritabani = {
      store: tamMagazaOlustur(),
      draft: null,
      articles: [],
      products: urunler,
    };

    const gonderilenGovdeler: Array<Record<string, unknown>> = [];
    const cikti = {
      ...ornekGoogleSeoCiktisi(),
      articles: [],
      product_seo: [
        {
          product_id: "urun-53",
          seo_title: "Kadıköy Raf Ürün 53 İçin Özel SEO Başlığı",
          seo_description:
            "Kadıköy Anadolu Züccaciye rafındaki 53 numaralı mutfak ürünü mağaza stoğunda; yerinde inceleyip hemen teslim alabilirsiniz.",
        },
      ],
    };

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
          gonderilenGovdeler.push(JSON.parse(ham) as Record<string, unknown>);
          return new Response(
            JSON.stringify({
              id: "int_55urun_1",
              status: "completed",
              outputs: [{ type: "text", text: JSON.stringify(cikti) }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "DELETE") {
          return new Response("{}", { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      },
    ) as unknown as typeof fetch;

    const sonuc = await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: sahteFetch, beklemeMs: 0 },
    );

    expect(sonuc).not.toBeNull();
    const ilkGirdi = gonderilenGovdeler[0]?.input as
      | Array<{ text?: unknown }>
      | undefined;
    const ilkGirdiMetni = String(ilkGirdi?.[0]?.text ?? "");
    const baglamPayload = JSON.parse(
      ilkGirdiMetni.slice(ilkGirdiMetni.indexOf("{")),
    ) as { urunler: Array<{ id: string }> };
    const baglamUrunIdleri = baglamPayload.urunler.map((u) => u.id);
    expect(baglamUrunIdleri).toHaveLength(50);
    expect(baglamUrunIdleri).toContain("urun-53");
    expect(baglamUrunIdleri[0]).toBe("urun-53");
    expect(db.products.find((u) => u.id === "urun-53")?.seo_title).toBe(
      "Kadıköy Raf Ürün 53 İçin Özel SEO Başlığı",
    );
  });

  it("taslak_yenile modunda canlı stores alanları ezilmez, yeni metinler taslakDegisiklikleri içinde döner ve ürün SEO alanları güncellenir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));

    const canliBio =
      "Esnafın canlıda duran kendi özel mağaza tanıtımı kesinlikle korunmalıdır ve taslak yenilemede ezilmemelidir.";
    const db: BellekVeritabani = {
      store: tamMagazaOlustur({
        hero_badge: "Canlı Rozet",
        description: "Canlı kısa tanıtım metni burada duruyor.",
        about_kicker: "Canlı Üst Başlık",
        about_title: "Canlı Başlık",
        corporate_bio: canliBio,
        kategori: "Butik",
        business_type: "Züccaciye ve Mutfak",
        faq_items: [
          {
            id: "oto-sss-1",
            question: "Eski otomatik soru Kadıköy mağazanızda stokta mı?",
            answer: "Eski otomatik yanıt burada yer alıyor.",
          },
        ],
      }),
      draft: null,
      articles: [],
      products: ornekUrunlerOlustur(),
    };

    const sahteFetch: typeof fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "DELETE") {
          return new Response("{}", { status: 200 });
        }
        return new Response(
          JSON.stringify({
            id: "int_taslak_1",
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
      },
    ) as unknown as typeof fetch;

    const sonuc = await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: sahteFetch, beklemeMs: 0, uygulamaModu: "taslak_yenile" },
    );

    expect(sonuc).not.toBeNull();
    expect(db.store?.corporate_bio).toBe(canliBio);
    expect(db.store?.hero_badge).toBe("Canlı Rozet");
    expect(db.store?.description).toBe("Canlı kısa tanıtım metni burada duruyor.");
    expect(db.store?.about_title).toBe("Canlı Başlık");
    expect(db.store?.version).toBe(3);

    expect(sonuc!.taslakDegisiklikleri.hakkindaMetin).toContain(
      "Caferağa Mahallesi",
    );
    expect(sonuc!.taslakDegisiklikleri.hakkindaBaslik).toBe(
      "Kadıköy'de Seçkin Cam ve Mutfak Gereçleri Vitrini",
    );
    expect(sonuc!.taslakDegisiklikleri.heroRozet).toBe(
      "Kadıköy Sofra ve Mutfak Uzmanı",
    );
    expect(sonuc!.taslakDegisiklikleri.kisaTanitim).toContain("Kadıköy");
    expect(sonuc!.taslakDegisiklikleri.hakkindaUstBaslik).toBe(
      "Kadıköy Caferağa Mağazamız",
    );
    const taslakSss = JSON.parse(
      sonuc!.taslakDegisiklikleri.faq_items ?? "[]",
    ) as Array<{ id: string }>;
    expect(taslakSss.map((s) => s.id)).toEqual([
      "oto-sss-1",
      "oto-sss-2",
      "oto-sss-3",
      "oto-sss-4",
    ]);

    expect(db.products[0]?.seo_title).toBe(
      "Paşabahçe Elysia 6'lı Su Bardağı 355 cc | Kadıköy Mağaza",
    );
    expect(sonuc!.makaleSlug).toBe("rehber-pasabahce-elysia-bardak");
  });

  it("aynı katalog özetiyle ikinci vitrinYayinSonrasiSeoVeMerchantTetikle çağrısı 15 dakika içinde Gemini'yi çağırmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));

    const db: BellekVeritabani = {
      store: tamMagazaOlustur(),
      draft: null,
      articles: [],
      products: ornekUrunlerOlustur(),
    };
    const admin = sahteAdminOlustur(db);

    let createSayisi = 0;
    const cikti = {
      ...ornekGoogleSeoCiktisi(),
      articles: [],
      product_seo: [],
    };
    const sahteFetch: typeof fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "POST" && /\/v1beta\/interactions(?:\?|$)/.test(url)) {
          createSayisi += 1;
          return new Response(
            JSON.stringify({
              id: "int_oto_1",
              status: "completed",
              outputs: [{ type: "text", text: JSON.stringify(cikti) }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "DELETE") {
          return new Response("{}", { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      },
    ) as unknown as typeof fetch;

    const ilkSonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({
      storeId: "store-kadikoy-1",
      slug: "anadolu-züccaciye-kadikoy",
      admin,
      fetcher: sahteFetch,
      beklemeMs: 0,
    });
    expect(ilkSonuc).not.toBeNull();
    expect(createSayisi).toBe(1);

    const ikinciSonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({
      storeId: "store-kadikoy-1",
      slug: "anadolu-züccaciye-kadikoy",
      admin,
      fetcher: sahteFetch,
      beklemeMs: 0,
    });
    expect(ikinciSonuc).toBeNull();
    expect(createSayisi).toBe(1);
  });

  it("basarili yayin sonrasi tetikte llms ve feed yollarini revalidate eder, makale slug varsa IndexNow ping listesine ekler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    vi.mocked(revalidatePath).mockClear();
    vi.mocked(notifyIndexNowUrls).mockClear();

    const db: BellekVeritabani = {
      store: tamMagazaOlustur({ premium_expires_at: "2099-01-01T00:00:00.000Z" }),
      draft: {
        store_id: "store-kadikoy-1",
        draft_data: { name: "Anadolu Züccaciye", kategori: "diger", faq_items: [] },
        base_live_version: 3,
      },
      articles: [],
      products: ornekUrunlerOlustur(),
    };

    const sahteFetch: typeof fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = (input instanceof Request ? input.method : (init?.method ?? "GET")).toUpperCase();
      if (method === "POST") {
        return new Response(
          JSON.stringify({
            id: "int_publish_1",
            status: "completed",
            outputs: [{ type: "text", text: JSON.stringify(ornekGoogleSeoCiktisi()) }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (method === "DELETE") {
        return new Response("{}", { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;

    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({
      storeId: "store-kadikoy-1",
      slug: "anadolu-züccaciye-kadikoy",
      admin: sahteAdminOlustur(db),
      fetcher: sahteFetch,
      beklemeMs: 0,
    });

    expect(sonuc).not.toBeNull();
    expect(sonuc?.makaleSlug).toBeTruthy();
    const revalidateArgumanlari = vi.mocked(revalidatePath).mock.calls.map((c) => String(c[0]));
    expect(revalidateArgumanlari).toContain("/v/anadolu-züccaciye-kadikoy");
    expect(revalidateArgumanlari).toContain("/v/anadolu-züccaciye-kadikoy/yazilar");
    expect(revalidateArgumanlari).toContain("/llms.txt");
    expect(revalidateArgumanlari).toContain("/llms-full.txt");
    expect(revalidateArgumanlari).toContain("/sitemap.xml");
    expect(revalidateArgumanlari).toContain("/sitemap-yerel.xml");
    expect(revalidateArgumanlari).toContain("/feeds/merchant.xml");
    expect(revalidateArgumanlari).toContain("/feeds/products.json");

    expect(notifyIndexNowUrls).toHaveBeenCalledTimes(1);
    const pingListesi = vi.mocked(notifyIndexNowUrls).mock.calls[0]?.[0] as string[];
    expect(pingListesi).toContain("/v/anadolu-züccaciye-kadikoy");
    expect(pingListesi).toContain("/v/anadolu-züccaciye-kadikoy/yazilar");
    expect(pingListesi).toContain("/llms.txt");
    expect(pingListesi).toContain("/feeds/merchant.xml");
    expect(pingListesi).toContain("/feeds/products.json");
    expect(pingListesi).toContain("/v/anadolu-züccaciye-kadikoy/yazilar/" + sonuc?.makaleSlug);
  });

  it("jenerik seo baslikli urun AI product_seo dondugunde bos olmasa bile guncellenir", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const urunler = ornekUrunlerOlustur();
    urunler[0] = {
      ...urunler[0]!,
      seo_title: "Paşabahçe Elysia 6'lı Su Bardağı 355 cc - Anadolu Züccaciye | Vixrex",
      seo_description: "Anadolu Züccaciye vitrindeki Paşabahçe Elysia 6'lı Su Bardağı 355 cc ürünü için detay ve iletişim bilgileri.",
    };

    const db: BellekVeritabani = {
      store: tamMagazaOlustur(),
      draft: {
        store_id: "store-kadikoy-1",
        draft_data: { name: "Anadolu Züccaciye", kategori: "diger", faq_items: [] },
        base_live_version: 3,
      },
      articles: [],
      products: urunler,
    };

    const sahteFetch: typeof fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = (input instanceof Request ? input.method : (init?.method ?? "GET")).toUpperCase();
      if (method === "POST") {
        return new Response(
          JSON.stringify({
            id: "int_jenerik_1",
            status: "completed",
            outputs: [{ type: "text", text: JSON.stringify(ornekGoogleSeoCiktisi()) }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (method === "DELETE") {
        return new Response("{}", { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;

    const sonuc = await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: sahteFetch, beklemeMs: 0 },
    );

    expect(sonuc).not.toBeNull();
    expect(sonuc!.urunSayisi).toBe(2);
    expect(db.products[0]?.seo_title).toBe(
      "Paşabahçe Elysia 6'lı Su Bardağı 355 cc | Kadıköy Mağaza",
    );
    expect(db.products[0]?.seo_description).toContain("Kadıköy");
    expect(db.products[0]?.seo_description).not.toContain("detay ve iletişim bilgileri");
  });

  it("0 ürünlü mağazada ücretsiz SEO kotasını tüketmez ve Google API'yi çağırmaz", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const db: BellekVeritabani = {
      store: tamMagazaOlustur(),
      draft: null,
      articles: [],
      products: [],
    };
    const admin = sahteAdminOlustur(db);
    const rpcSpy = vi.spyOn(admin, "rpc");
    const fetcher = vi.fn() as unknown as typeof fetch;

    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({
      storeId: "store-kadikoy-1",
      slug: "anadolu-züccaciye-kadikoy",
      admin,
      fetcher,
      beklemeMs: 0,
    });

    expect(sonuc).toBeNull();
    expect(rpcSpy).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sektör şablonu dolu mağazada 6 zorunlu alan + ürün yayınında Hakkımızda, 4 yerel SSS (FAQPage) ve 300+ kelimelik Blog rehberini tek seferde yazar; yeni makale ve ilçe yolunu revalidate eder", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    vi.mocked(revalidatePath).mockClear();

    const db: BellekVeritabani = {
      store: tamMagazaOlustur({
        kategori: "",
        hero_badge: "",
        description:
          "",
        about_kicker: "",
        about_title: "",
        corporate_bio:
          "",
        faq_items: [],
      }),
      draft: {
        store_id: "store-kadikoy-1",
        draft_data: { name: "Anadolu Züccaciye", kategori: "", faq_items: [] },
        base_live_version: 3,
      },
      articles: [],
      products: ornekUrunlerOlustur(),
    };

    const gonderilenGovdeler: Array<Record<string, unknown>> = [];
    const sahteFetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "POST") {
          const ham =
            input instanceof Request
              ? await input.clone().text()
              : String(init?.body ?? "{}");
          gonderilenGovdeler.push(JSON.parse(ham) as Record<string, unknown>);
          return new Response(
            JSON.stringify({
              id: "int_sablon_paket_2",
              status: "completed",
              outputs: [
                { type: "text", text: JSON.stringify(ornekGoogleSeoCiktisi()) },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "DELETE") {
          return new Response("{}", { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      },
    ) as unknown as typeof fetch;

    const sonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({
      storeId: "store-kadikoy-1",
      slug: "anadolu-züccaciye-kadikoy",
      admin: sahteAdminOlustur(db),
      fetcher: sahteFetch,
      beklemeMs: 0,
    });

    expect(sonuc).not.toBeNull();
    expect(db.store?.hero_badge).toBe("Kadıköy Sofra ve Mutfak Uzmanı");
    expect(db.store?.description).toContain("Kadıköy Caferağa");
    expect(db.store?.about_kicker).toBe("Kadıköy Caferağa Mağazamız");
    expect(db.store?.about_title).toBe(
      "Kadıköy'de Seçkin Cam ve Mutfak Gereçleri Vitrini",
    );
    expect(db.store?.corporate_bio).toContain("Caferağa Mahallesi");

    const yerelSss = db.store?.faq_items as Array<{
      id: string;
      question: string;
      answer: string;
    }>;
    expect(yerelSss).toHaveLength(4);
    expect(yerelSss.map((s) => s.id)).toEqual([
      "oto-sss-1",
      "oto-sss-2",
      "oto-sss-3",
      "oto-sss-4",
    ]);
    const faqJsonLd = buildFaqPageJsonLd({
      pageUrl: "https://vixrex.com/v/anadolu-züccaciye-kadikoy",
      pageName: "Anadolu Züccaciye",
      items: yerelSss,
    });
    expect(faqJsonLd["@type"]).toBe("FAQPage");
    expect(faqJsonLd.mainEntity).toHaveLength(4);

    expect(db.articles).toHaveLength(1);
    expect(blogKelimeSayisi(db.articles[0]!.content)).toBeGreaterThanOrEqual(300);
    const makaleSlug = db.articles[0]!.slug;
    const revalidateArgumanlari = vi
      .mocked(revalidatePath)
      .mock.calls.map((c) => String(c[0]));
    expect(revalidateArgumanlari).toContain(
      `/v/anadolu-züccaciye-kadikoy/yazilar/${makaleSlug}`,
    );
    expect(revalidateArgumanlari).toContain("/kesfet/yerel/kadikoy");

    const sema = (
      gonderilenGovdeler[0]?.response_format as {
        schema?: {
          properties?: Record<string, { minItems?: number; maxItems?: number }>;
        };
      }
    )?.schema;
    expect(sema?.properties?.faq_items).toMatchObject({
      minItems: 4,
      maxItems: 5,
    });
    expect(sema?.properties?.articles).toMatchObject({
      minItems: 1,
      maxItems: 1,
    });
  });

  it("esnafın zaman damgalı elle eklediği SSS'yi ve özel Hakkımızda metnini asla ezmez", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));

    const esnafBio =
      "Esnafın kendi kalemiyle yazdığı özel Hakkımızda metni kesinlikle korunmalıdır ve yapay zekâ tarafından ezilmemelidir.";
    const esnafSss = [
      {
        id: "faq-1797800000000",
        question: "Pazar günleri Kadıköy mağazanız açık mı?",
        answer: "Pazar günleri saat 11:00 ile 18:00 arasında mağazamız açıktır.",
      },
    ];
    const db: BellekVeritabani = {
      store: tamMagazaOlustur({
        about_kicker: "Esnafın Üst Başlığı",
        about_title: "Esnafın Kendi Hakkımızda Başlığı",
        corporate_bio: esnafBio,
        faq_items: esnafSss,
      }),
      draft: {
        store_id: "store-kadikoy-1",
        draft_data: {
          about_kicker: "Esnafın Üst Başlığı",
          about_title: "Esnafın Kendi Hakkımızda Başlığı",
          corporate_bio: esnafBio,
          faq_items: esnafSss,
        },
        base_live_version: 3,
      },
      articles: [],
      products: ornekUrunlerOlustur(),
    };

    const sahteFetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "POST") {
          return new Response(
            JSON.stringify({
              id: "int_esnaf_koruma_3",
              status: "completed",
              outputs: [
                { type: "text", text: JSON.stringify(ornekGoogleSeoCiktisi()) },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "DELETE") {
          return new Response("{}", { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      },
    ) as unknown as typeof fetch;

    await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: sahteFetch, beklemeMs: 0 },
    );

    expect(db.store?.faq_items).toEqual(esnafSss);
    expect(db.store?.corporate_bio).toContain("Caferağa Mahallesi");
    expect(db.store?.about_title).toBe(
      "Kadıköy'de Seçkin Cam ve Mutfak Gereçleri Vitrini",
    );
    expect(db.store?.about_kicker).toBe("Kadıköy Caferağa Mağazamız");
    expect(db.draft?.draft_data.faq_items).toEqual(esnafSss);
  });

  it("tanisma mağazasında raf ürünleri değiştiğinde ikinci yayında description, corporate_bio ve oto-sss alanlarını günceller", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const db: BellekVeritabani = {
      store: tamMagazaOlustur({
        description: "İlk faturadaki eski açıklama metni burada duruyor.",
        corporate_bio:
          "İlk faturadaki eski kurumsal mağaza tanıtımı burada yer alıyordu.\n\nİkinci paragrafta eski ürünlerden söz ediliyordu.",
        about_title: "Eski Hakkımızda Başlığı",
        faq_items: [
          {
            id: "oto-sss-1",
            question: "Eski faturadaki ilk soru?",
            answer: "Eski faturadaki ilk otomatik yanıt.",
          },
        ],
      }),
      draft: {
        store_id: "store-kadikoy-1",
        draft_data: {
          name: "Anadolu Züccaciye",
          corporate_bio: "Eski taslak metni",
          faq_items: [{ id: "oto-sss-1", question: "Eski?", answer: "Eski." }],
        },
        base_live_version: 3,
      },
      articles: [],
      products: ornekUrunlerOlustur(),
    };

    const guncelCikti = ornekGoogleSeoCiktisi(
      "Yeni ürün sonrası Paşabahçe ve Karaca stokta mı?",
    );
    const sahteFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = (
        input instanceof Request ? input.method : (init?.method ?? "GET")
      ).toUpperCase();
      if (method === "POST") {
        return new Response(
          JSON.stringify({
            id: "int_raf_degisti_1",
            status: "completed",
            outputs: [{ type: "text", text: JSON.stringify(guncelCikti) }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (method === "DELETE") {
        return new Response("{}", { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;

    const ilkSonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({
      storeId: "store-kadikoy-1",
      slug: "anadolu-züccaciye-kadikoy",
      admin: sahteAdminOlustur(db),
      fetcher: sahteFetch,
      beklemeMs: 0,
    });

    expect(ilkSonuc).not.toBeNull();
    expect(db.store?.description).toBe(guncelCikti.description);
    expect(db.store?.corporate_bio).toBe(guncelCikti.corporate_bio);
    expect(
      (db.store?.faq_items as Array<{ question: string }>)[0]?.question,
    ).toBe("Yeni ürün sonrası Paşabahçe ve Karaca stokta mı?");

    db.products.push({
      ...ornekUrunlerOlustur()[0]!,
      id: "urun-yeni-3",
      slug: "korkmaz-caydanlik",
      name: "Korkmaz A102 Çaydanlık Takımı",
      brand: "Korkmaz",
      sort_order: 3,
    });

    const ikinciSonuc = await vitrinYayinSonrasiSeoVeMerchantTetikle({
      storeId: "store-kadikoy-1",
      slug: "anadolu-züccaciye-kadikoy",
      admin: sahteAdminOlustur(db),
      fetcher: sahteFetch,
      beklemeMs: 0,
    });
    expect(ikinciSonuc).not.toBeNull();
  });

  it("Mah./Cad. kısaltmalı kısa ilk cümleli SSS cevaplarını ve <h1> içeren makaleyi çöpe atmadan yayınlar", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));

    const db: BellekVeritabani = {
      store: tamMagazaOlustur({
        address: "Atatürk Mah. Alemdağ Cad. No:118 Ümraniye",
      }),
      draft: null,
      articles: [],
      products: ornekUrunlerOlustur(),
    };

    const cikti = ornekGoogleSeoCiktisi();
    cikti.faq_items = [
      {
        question: "Mağazanızın açık adresi nedir?",
        answer:
          "Atatürk Mah. Alemdağ Cad. No:118 adresindeyiz. Ürünleri yerinde inceleyip teslim alabilirsiniz.",
      },
      {
        question: "Otomatik kapaklı tencere var mı?",
        answer:
          "Evet, otomatik kapaklı tencere modelleri rafımızda mevcuttur. WhatsApp hattımızdan güncel stok teyidi alabilirsiniz.",
      },
      {
        question: "Ürünleri mağazada deneyebilir miyim?",
        answer:
          "Tüm ürünleri mağazamızda yakından inceleyebilirsiniz. Gelmeden önce adet teyidi için bize yazabilirsiniz.",
      },
    ];
    cikti.articles[0]!.content_html =
      "<h1>Kadıköy Rehber</h1>" + zenginMakaleHtml();

    const sahteFetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "POST") {
          return new Response(
            JSON.stringify({
              id: "int_kisa_sss_4",
              status: "completed",
              outputs: [{ type: "text", text: JSON.stringify(cikti) }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "DELETE") {
          return new Response("{}", { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      },
    ) as unknown as typeof fetch;

    const sonuc = await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: sahteFetch, beklemeMs: 0 },
    );

    expect(sonuc).not.toBeNull();
    const sss = db.store?.faq_items as Array<{ id: string; answer: string }>;
    expect(sss).toHaveLength(3);
    expect(sss[0]!.answer).toContain("Atatürk Mah.");
    expect(db.articles).toHaveLength(1);
    expect(db.articles[0]!.content).toContain("<h2>Kadıköy Rehber</h2>");
    expect(db.articles[0]!.content).not.toContain("<h1>");
  });

  it("vitrinGoogleSeoPriziniCalistir gerçek usage token ve google_search sayısından kuruşu kuruşuna USD maliyet hesaplar ve audit_logs içine kaydeder", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const db: BellekVeritabani = {
      store: tamMagazaOlustur(),
      draft: null,
      articles: [],
      products: ornekUrunlerOlustur(),
      auditLogs: [],
    };
    const cikti = ornekGoogleSeoCiktisi();
    const sahteFetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "POST") {
          return new Response(
            JSON.stringify({
              id: "int_maliyet_1",
              status: "completed",
              model: "gemini-4-hydrogen",
              usage: {
                input_tokens: 10_000,
                cached_tokens: 2_000,
                output_tokens: 2_000,
                thought_tokens: 1_000,
                total_tokens: 15_000,
                grounding_tool_count: [{ type: "google_search", count: 2 }],
              },
              outputs: [{ type: "text", text: JSON.stringify(cikti) }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "DELETE") return new Response("{}", { status: 200 });
        return new Response("Not Found", { status: 404 });
      },
    ) as unknown as typeof fetch;

    const sonuc = await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: sahteFetch, beklemeMs: 0 },
    );

    expect(sonuc?.kullanimOzeti).toMatchObject({
      model: "gemini-4-hydrogen",
      girdiToken: 10_000,
      onbellekGirdiToken: 2_000,
      ciktiToken: 2_000,
      akilToken: 1_000,
      toplamToken: 15_000,
      aramaSorguSayisi: 2,
      tokenMaliyetiUsd: 0.03465,
      aramaMaliyetiUsd: 0.028,
      toplamMaliyetUsd: 0.06265,
      maliyetUsd: 0.06265,
    });
    expect(typeof sonuc?.kullanimOzeti?.sureMs).toBe("number");
    expect(Number.isFinite(Date.parse(sonuc?.kullanimOzeti?.kaydedildiAt ?? ""))).toBe(true);
    expect(db.auditLogs).toHaveLength(1);
    expect(db.auditLogs?.[0]).toMatchObject({
      action: "ai_seo_priz_kullanim",
      target_type: "store",
      target_id: "store-kadikoy-1",
      metadata: expect.objectContaining({
        basarili: true,
        model: "gemini-4-hydrogen",
        girdiToken: 10_000,
        ciktiToken: 2_000,
        akilToken: 1_000,
        toplamToken: 15_000,
        aramaSorguSayisi: 2,
        maliyetUsd: 0.06265,
      }),
    });
  });

  it("vitrinGoogleSeoPriziniCalistir 1. tur usage olustuktan sonra JSON gecersiz gelip null donse bile harcanan maliyeti basarili false ile audit_logs icine yazar", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const db: BellekVeritabani = {
      store: tamMagazaOlustur(),
      draft: null,
      articles: [],
      products: ornekUrunlerOlustur(),
      auditLogs: [],
    };
    const sahteFetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "POST") {
          return new Response(
            JSON.stringify({
              id: "int_gecersiz_json_1",
              status: "completed",
              model: "gemini-4-hydrogen",
              usage: {
                input_tokens: 4_000,
                output_tokens: 1_000,
                thought_tokens: 500,
                total_tokens: 5_500,
              },
              outputs: [{ type: "text", text: "gecersiz json cikti" }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "DELETE") return new Response("{}", { status: 200 });
        return new Response("Not Found", { status: 404 });
      },
    ) as unknown as typeof fetch;

    const sonuc = await vitrinGoogleSeoPriziniCalistir(
      sahteAdminOlustur(db),
      "store-kadikoy-1",
      { fetcher: sahteFetch, beklemeMs: 0 },
    );

    expect(sonuc).toBeNull();
    expect(db.auditLogs).toHaveLength(1);
    expect(db.auditLogs?.[0]).toMatchObject({
      action: "ai_seo_priz_kullanim",
      target_type: "store",
      target_id: "store-kadikoy-1",
      metadata: expect.objectContaining({
        basarili: false,
        model: "gemini-4-hydrogen",
        girdiToken: 4_000,
        ciktiToken: 1_000,
        akilToken: 500,
        toplamToken: 5_500,
        maliyetUsd: 0.01725,
      }),
    });
  });
});

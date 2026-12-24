import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import sanitizeHtmlLib from "sanitize-html";
import { literalKacislariMetneDonustur } from "@/lib/sanitize";
import { kesfetOnbelleginiYenile } from "@/lib/explore";
import {
  hasGoogleMerchantCredentialsFromEnv,
  syncStorePublishedCatalogToMerchant,
} from "@/lib/googleMerchantLocalInventory";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { cozMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";
import { vitrinOnbelleginiYenile } from "@/lib/vitrinYayinDogrula";
import { AKTIF_BUSINESS_CATEGORIES } from "@/lib/businessCategories";
import {
  BLOG_YAYIN_ESIGI,
  blogSeoAnalizi,
  blogYayinEngelleri,
} from "@/lib/blogSeo";
import { geminiPrizAnahtari } from "@/lib/faturaPrizAyarlari";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { normalizeProductVariants } from "@/lib/productRichData";
import { yasakAsistanTerimiVarMi } from "@/lib/vixrexAsistanKalkan";
import {
  asistanGirdisiniKural32Temizle,
  googleAsistanInteractionMetniniCikar,
  googleAsistanIstemcisiOlustur,
  jsonCiktisiniCoz,
  maskeliAsistanHatasi,
} from "@/lib/vixrexAsistanPriz";
import { notifyIndexNowUrls } from "@/lib/indexNow";
import { urunSeoJenerikMi } from "@/lib/kurumsalDeterministicSeoGeo";
import { sektorelPaketUret } from "@/lib/sektorelSablonlar";

export interface VitrinSeoPrizSonucu {
  magazaAlanlari: string[];
  makaleSayisi: number;
  urunSayisi: number;
  taslakDegisiklikleri: Record<string, string>;
  makaleSlug: string | null;
}

export interface VitrinSeoPrizOpsiyonlari {
  fetcher?: typeof fetch;
  beklemeMs?: number;
  uygulamaModu?: "otomatik" | "taslak_yenile";
  kotaKontrolu?: () => Promise<boolean>;
}

export interface VitrinYayinSonrasiSecenekleri {
  storeId: string;
  slug: string;
  syncFullMerchantCatalog?: boolean;
  admin?: SupabaseClient;
  fetcher?: typeof fetch;
  beklemeMs?: number;
}

interface MagazaSatiri {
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
  about_values?: unknown;
  hero_badge: string | null;
  faq_items: unknown;
  is_published: boolean | null;
  is_demo: boolean | null;
  version: number | null;
  premium_expires_at: string | null;
}

interface UrunSatiri {
  id: string;
  slug: string;
  name: string | null;
  brand: string | null;
  description: string | null;
  price_text: string | null;
  currency: string | null;
  image_urls: unknown;
  seo_title: string | null;
  seo_description: string | null;
  source_type?: string | null;
  fatura_kanit: unknown;
  variants?: unknown;
  stock_quantity?: number | null;
  stock_status?: string | null;
}

interface SssOgesi {
  id: string;
  question: string;
  answer: string;
}

interface IlceMevcutMakale {
  title: string;
  slug: string;
}

const MAGAZA_SECIM_SUTUNLARI =
  "id, slug, name, shelf_image_url, whatsapp, province_name, district_name, neighborhood_name, address, kategori, business_type, working_hours, description, corporate_bio, about_kicker, about_title, about_values, hero_badge, faq_items, is_published, is_demo, version, premium_expires_at";

const URUN_SECIM_SUTUNLARI =
  "id, slug, name, brand, description, price_text, currency, image_urls, seo_title, seo_description, source_type, fatura_kanit, variants, stock_quantity, stock_status";

const AKTIF_KATEGORI_ETIKETLERI = AKTIF_BUSINESS_CATEGORIES.map((k) => k.label);
const KATEGORI_ENUM_SECENEKLERI = [...AKTIF_KATEGORI_ETIKETLERI, ""];
const MAKS_RESMI_URL = 15;
const MAKS_DURUM_ADIMI = 65;
const VARSAYILAN_BEKLEME_MS = 3_000;
const INTERACTION_ZAMAN_SINIRI_MS = 30_000;
const INTERACTION_SILME_ZAMAN_SINIRI_MS = 10_000;
const GUNLUK_MAKALE_KOTASI = 5;
const GORSEL_UZANTI_RE = /\.(?:jpe?g|png|webp|gif|svg|ico|avif|bmp|pdf)(?:$|[?#])/i;
const YEREL_MARKA_SAYFASI_RE =
  /^\/kesfet\/yerel\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;
const BASARISIZ_DURUMLAR = new Set(["failed", "cancelled", "canceled", "expired"]);
const IZINLI_MAKALE_ETIKETLERI = ["p", "h2", "h3", "ul", "li", "strong", "a"];
const SABLON_VITRIN_ALANLARI = [
  "hero_badge",
  "description",
  "about_kicker",
  "about_title",
  "corporate_bio",
] as const;
type SablonVitrinAlani = (typeof SABLON_VITRIN_ALANLARI)[number];
const SABLON_VITRIN_METINLERI = (() => {
  const sonuc: Record<SablonVitrinAlani, Set<string>> = {
    hero_badge: new Set<string>(),
    description: new Set<string>(),
    about_kicker: new Set<string>(),
    about_title: new Set<string>(),
    corporate_bio: new Set<string>(),
  };
  for (const etiket of [...AKTIF_KATEGORI_ETIKETLERI, ""]) {
    const paket = sektorelPaketUret(etiket);
    for (const alan of SABLON_VITRIN_ALANLARI) {
      sonuc[alan].add(paket[alan].trim().replace(/\s+/g, " "));
    }
  }
  return sonuc;
})();

function sektorelSablonMetniMi(alan: SablonVitrinAlani, deger: unknown): boolean {
  if (typeof deger !== "string") return false;
  const temiz = deger.trim().replace(/\s+/g, " ");
  return temiz.length > 0 && SABLON_VITRIN_METINLERI[alan].has(temiz);
}

export const VITRIN_SEO_PRIZ_SEMASI = {
  type: "object",
  additionalProperties: false,
  required: [
    "hero_badge",
    "description",
    "about_kicker",
    "about_title",
    "corporate_bio",
    "kategori_label",
    "business_type",
    "faq_items",
    "articles",
    "product_seo",
  ],
  properties: {
    hero_badge: {
      type: "string",
      description:
        "2-5 kelimelik yerel uzmanlık rozeti (en fazla 55 karakter). Yapay zeka, AI, bot, Gemini, otomatik kelimeleri kesinlikle yasaktır.",
    },
    description: {
      type: "string",
      description:
        "Kesinlikle 90 ile 160 karakter arası Türkçe Google vitrin meta özeti; mağazanın gerçek mahalle/ilçe konumu, raftaki doğrulanmış markalar ve fiziksel mağazada yerinde inceleyip teslim alma sinyalini net biçimde içermelidir.",
    },
    about_kicker: {
      type: "string",
      description:
        "İlçe veya uzmanlık üst başlığı (en fazla 35 karakter).",
    },
    about_title: {
      type: "string",
      description:
        "Doğal Türkçe Hakkımızda bölüm başlığı (en fazla 80 karakter, kesinlikle boş bırakılamaz).",
    },
    corporate_bio: {
      type: "string",
      description:
        "İki doğal paragraftan oluşan ve paragrafları \\n\\n ile ayrılmış 250-700 karakter arası Türkçe mağaza tanıtımı. Uydurma kuruluş yılı, sahte aile hikayesi, kargo ve online ödeme iddiası kesinlikle yasaktır; yalnızca gerçek mahalle/ilçe/adres, raftaki gerçek markalar/ürün kategorileri, mağazada yerinde inceleyip teslim alma ve WhatsApp stok teyidi ile rafta ayırtma gerçeği anlatılır. Cümleler alıntılanabilir ve net olmalıdır.",
    },
    about_values: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      description:
        "3 öğeli mağaza değer kartı dizisi; dükkânın ilçesi, raftaki gerçek ürün çeşitleri, mağazada yerinde görerek alışveriş ve 2 saat rafta ayırtma düzenine özel somut başlık ve açıklamalar.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "description"],
        properties: {
          title: {
            type: "string",
            description: "2-4 kelimelik kısa Türkçe değer başlığı (8-36 karakter).",
          },
          description: {
            type: "string",
            description: "Mağazaya özgü tek cümlelik somut Türkçe açıklama (30-130 karakter).",
          },
        },
      },
    },
    kategori_label: {
      type: "string",
      enum: KATEGORI_ENUM_SECENEKLERI,
      description:
        `Mağazanın sattığı ürünler bu aktif perakende kategorilerinden (${AKTIF_KATEGORI_ETIKETLERI.join(", ")}) birine doğrudan ve gerçekten giriyorsa o etiketi seç; Hırdavat/Nalbur, Tuhafiye/Örgü, Oto Yedek Parça, Pet Shop, Oyuncak gibi listede olmayan bir perakende sektörü ise zorla yanlış kategori seçme, "" (boş dizge) döndür ve gerçek mesleği business_type alanına yaz.`,
    },
    business_type: {
      type: "string",
      description:
        "Mağazanın faturadaki gerçek ürünlerine dayalı, 2-4 kelimelik doğal Türkçe uzmanlık/meslek türü (en fazla 40 karakter; örn. Hırdavat ve El Aletleri, Tuhafiye ve Örgü Malzemeleri, Kırtasiye ve Ofis Gereçleri, Züccaciye ve Mutfak).",
    },
    faq_items: {
      type: "array",
      minItems: 4,
      maxItems: 5,
      description:
        "4 veya 5 öğeli yerel müşteri soru-cevap dizisi; o ilçedeki müşterinin bu dükkândaki gerçek marka/modellere, adres/ulaşıma, WhatsApp stok teyidine, mağazadan teslim almaya ve rafta ayırtmaya dair soracağı özgün sorular.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "answer"],
        properties: {
          question: {
            type: "string",
            description:
              "O ilçedeki müşterinin sesli asistana veya arama motoruna soracağı doğal ve özgün Türkçe soru cümlesi (15-140 karakter).",
          },
          answer: {
            type: "string",
            description:
              "Gerçek mağaza adresine, raftaki ürünlere, WhatsApp stok teyidine ve mağazadan teslim gerçeğine dayalı net Türkçe yanıt (40-360 karakter). İlk cümlede sorunun doğrudan cevabını ver, toplam 30-75 kelime aralığını hedefle; kargo veya online ödeme uydurulamaz.",
          },
        },
      },
    },
    articles: {
      type: "array",
      minItems: 1,
      maxItems: 1,
      description:
        "1 öğeli uzman mağaza ürün ve seçim rehberi makalesi dizisi.",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "title",
          "summary",
          "target_topic",
          "target_city",
          "cover_product_slug",
          "content_html",
        ],
        properties: {
          title: {
            type: "string",
            description:
              "Kesinlikle 32 ile 58 karakter arası Türkçe başlık; içinde target_topic ve mağaza ilçesi (target_city) doğal biçimde geçmelidir.",
          },
          summary: {
            type: "string",
            description:
              "Kesinlikle 85 ile 155 karakter arası Türkçe Google arama özeti.",
          },
          target_topic: {
            type: "string",
            description:
              "2-4 kelimelik ana ürün veya marka konusu; title ve content_html içinde birebir aynı ifadeyle geçmelidir.",
          },
          target_city: {
            type: "string",
            description:
              "Mağazanın ilçesi (district_name); title ve content_html içinde birebir geçmelidir.",
          },
          cover_product_slug: {
            type: "string",
            description:
              "Verilen raftaki ürünlerden birinin birebir gerçek slug değeri.",
          },
          content_html: {
            type: "string",
            description:
              "Kesinlikle en az 340 kelime (350-550 kelime arası), yalnızca izinli temiz HTML etiketleriyle (<p>, <h2>, <h3>, <ul>, <li>, <strong>, <a href=\"/v/<magazaSlug>/urun/<gercekUrunSlug>\">, <a href=\"/kesfet/yerel/<ilceSlug>/<markaSlug>\">) yazılmış özgün Türkçe rehber. <h1> etiketi ve Markdown ## işaretleri kesinlikle yasaktır. Raftaki gerçek ürün modellerini, kullanım ve seçim kriterlerini ve ilçedeki fiziksel mağazadan yerinde inceleme avantajını anlatır. Makale içinde hem mağazadaki ilgili ürün sayfalarına (/v/<magazaSlug>/urun/<urunSlug>) hem de bağlamda verilen ilgili ilçe-marka sayfasına (/kesfet/yerel/<ilceSlug>/<markaSlug>) doğal Türkçe cümle içinde <a href=\"...\"> bağlantısı ver.",
          },
        },
      },
    },
    product_seo: {
      type: "array",
      description:
        "seo_title veya seo_description alanı eksik ya da jenerik/sablon kalmış görünür ürünler için ürün SEO başlığı ve açıklaması dizisi.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["product_id", "seo_title", "seo_description"],
        properties: {
          product_id: {
            type: "string",
            description: "Verilen ürün listesindeki gerçek id değeri.",
          },
          seo_title: {
            type: "string",
            description:
              "Kesinlikle 32 ile 58 karakter arası Türkçe ürün SEO başlığı; ürün adı, marka ve mümkünse ilçe sinyalini doğal biçimde taşır.",
          },
          seo_description: {
            type: "string",
            description:
              "Kesinlikle 85 ile 155 karakter arası Türkçe ürün SEO açıklaması; ürün adı, marka, model/ölçü, ilçedeki fiziksel mağaza stoğu ve yerinde inceleme/WhatsApp teyidi bilgisini içerir.",
          },
        },
      },
    },
  },
} as const;

export function geminiVitrinSeoModeli(): string {
  return (
    (process.env.GEMINI_VITRIN_SEO_MODEL || "").trim() ||
    (process.env.GEMINI_ASISTAN_MODEL || "").trim() ||
    "gemini-4-hydrogen"
  );
}

function bosMu(deger: unknown): boolean {
  return typeof deger !== "string" || deger.trim().length === 0;
}

function tekSatirTemizle(deger: unknown): string {
  if (typeof deger !== "string") return "";
  return literalKacislariMetneDonustur(deger).trim().replace(/\s+/g, " ");
}

function cokParagrafTemizle(deger: unknown): string {
  if (typeof deger !== "string") return "";
  return literalKacislariMetneDonustur(deger)
    .split(/\n\s*\n/)
    .map((p) => p.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .join("\n\n");
}

function kelimeSinirindaKirp(deger: string, maks: number): string {
  const temiz = tekSatirTemizle(deger);
  if (temiz.length <= maks) return temiz;
  const kesik = temiz.slice(0, maks + 1);
  const sonBosluk = kesik.lastIndexOf(" ");
  const taban =
    sonBosluk >= Math.floor(maks * 0.55)
      ? kesik.slice(0, sonBosluk)
      : temiz.slice(0, maks);
  return taban.replace(/[\s,;:.\-]+$/g, "").trim();
}

function jenerikUrunSeoMetniMi(deger: unknown, urunAdi?: string): boolean {
  const metin = tekSatirTemizle(deger);
  if (!metin) return true;
  const katli = turkceKatla(metin);
  if (katli.length < 12) return true;
  if (/[{}\[\]<>]/.test(metin)) return true;
  const kaliplar = [
    "urun seo basligi",
    "seo basligi",
    "seo title",
    "urun aciklamasi",
    "seo aciklamasi",
    "meta aciklama",
    "lorem ipsum",
    "ornek urun",
    "ornek baslik",
    "test urun",
    "deneme urun",
    "baslik buraya",
    "aciklama buraya",
  ];
  if (kaliplar.some((kalip) => katli.includes(kalip))) return true;
  const urunKatli = turkceKatla(tekSatirTemizle(urunAdi));
  if (urunKatli && katli === urunKatli) return true;
  return false;
}

function turkceKatla(deger: string): string {
  return deger
    .replace(/\u0130/g, "i")
    .replace(/I/g, "i")
    .replace(/\u0131/g, "i")
    .replace(/\u011e/g, "g")
    .replace(/\u011f/g, "g")
    .replace(/\u00dc/g, "u")
    .replace(/\u00fc/g, "u")
    .replace(/\u015e/g, "s")
    .replace(/\u015f/g, "s")
    .replace(/\u00d6/g, "o")
    .replace(/\u00f6/g, "o")
    .replace(/\u00c7/g, "c")
    .replace(/\u00e7/g, "c")
    .toLowerCase();
}

function gorunmezYapayZekaIhlaliVarMi(
  metin: string,
  izinliIfadeler: readonly string[],
): boolean {
  if (yasakAsistanTerimiVarMi(metin, izinliIfadeler)) return true;
  let kontrol = turkceKatla(metin);
  for (const ifade of izinliIfadeler) {
    const katli = turkceKatla(ifade.trim());
    if (katli.length >= 2) {
      kontrol = kontrol.replaceAll(katli, " ");
    }
  }
  return /\b(?:bot|yapay\s*zeka|ai|gemini|llm|chatgpt)\b/.test(kontrol);
}

function kategoriBosVeyaDigerMi(deger: unknown): boolean {
  if (typeof deger !== "string") return true;
  const temiz = deger.trim();
  if (!temiz) return true;
  const norm = turkceKatla(temiz);
  return norm === "diger";
}

function sssDizisiniCoz(deger: unknown): unknown[] | null {
  if (deger == null) return [];
  if (Array.isArray(deger)) return deger;
  if (typeof deger === "string") {
    const temiz = deger.trim();
    if (!temiz) return [];
    try {
      const cozulen = JSON.parse(temiz);
      return Array.isArray(cozulen) ? cozulen : null;
    } catch {
      return null;
    }
  }
  return null;
}

function mevcutSssYazilabilirMi(deger: unknown): boolean {
  const dizi = sssDizisiniCoz(deger);
  if (!dizi) return false;
  if (dizi.length === 0) return true;
  return dizi.every((oge) => {
    if (!oge || typeof oge !== "object") return false;
    const id = (oge as { id?: unknown }).id;
    return (
      typeof id === "string" &&
      (id.startsWith("oto-sss-") || /^faq-\d{1,2}$/.test(id))
    );
  });
}

function mevcutAboutValuesYazilabilirMi(deger: unknown): boolean {
  const dizi = sssDizisiniCoz(deger);
  if (!dizi) return false;
  if (dizi.length === 0) return true;
  return dizi.every((oge) => {
    if (!oge || typeof oge !== "object") return false;
    const id = (oge as { id?: unknown }).id;
    return (
      typeof id === "string" &&
      (id.startsWith("oto-deger-") || /^(?:val|about)-\d{1,2}$/.test(id))
    );
  });
}

function resmiHttpsSayfaUrlAyikla(aday: unknown): string | null {
  if (typeof aday !== "string") return null;
  const ham = aday.trim();
  if (!ham) return null;
  try {
    const url = new URL(ham);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (!url.hostname.includes(".")) return null;
    if (!url.pathname || url.pathname === "/") return null;
    if (GORSEL_UZANTI_RE.test(url.pathname)) return null;
    url.hash = "";
    const temiz = asistanGirdisiniKural32Temizle(url.toString());
    if (!temiz || temiz.includes("[") || temiz.includes(" ")) return null;
    return temiz;
  } catch {
    return null;
  }
}

function faturaKanittanResmiUrller(kanit: unknown): string[] {
  if (!kanit || typeof kanit !== "object") return [];
  const kayit = kanit as Record<string, unknown>;
  const bulunanlar: string[] = [];
  for (const anahtar of ["kaynakSayfa", "official_product_url", "resmiSayfa"]) {
    const dogrudan = resmiHttpsSayfaUrlAyikla(kayit[anahtar]);
    if (dogrudan) bulunanlar.push(dogrudan);
  }
  if (Array.isArray(kayit.gorselKaynaklari)) {
    for (const kaynak of kayit.gorselKaynaklari) {
      if (!kaynak || typeof kaynak !== "object") continue;
      const sayfa = resmiHttpsSayfaUrlAyikla(
        (kaynak as Record<string, unknown>).kaynakSayfa,
      );
      if (sayfa) bulunanlar.push(sayfa);
    }
  }
  return bulunanlar;
}

function ilkUrunGorseliniAl(imageUrls: unknown): string | null {
  if (!Array.isArray(imageUrls)) return null;
  for (const oge of imageUrls) {
    if (typeof oge !== "string") continue;
    const temiz = oge.trim();
    if (!temiz) continue;
    try {
      const url = new URL(temiz);
      if (url.protocol === "https:" || url.protocol === "http:") {
        return temiz;
      }
    } catch {
      continue;
    }
  }
  return null;
}

function hataMesajiniAl(hata: unknown, varsayilan: string): string {
  if (hata instanceof Error) return hata.message;
  if (hata && typeof hata === "object" && "message" in hata) {
    const mesaj = (hata as { message?: unknown }).message;
    if (typeof mesaj === "string" && mesaj) return mesaj;
  }
  return hata ? String(hata) : varsayilan;
}

async function ilcedekiMevcutMakaleleriGetir(
  adminSupabase: SupabaseClient,
  magaza: MagazaSatiri,
): Promise<IlceMevcutMakale[]> {
  const ilceAdiHam =
    typeof magaza.district_name === "string" ? magaza.district_name.trim() : "";
  if (!ilceAdiHam || !magaza.id) return [];
  try {
    const { data: digerMagazalar, error: digerMagazaHatasi } =
      await adminSupabase
        .from("stores")
        .select("id, slug")
        .eq("district_name", ilceAdiHam)
        .eq("is_published", true)
        .eq("is_demo", false)
        .neq("id", magaza.id);
    if (digerMagazaHatasi || !Array.isArray(digerMagazalar)) {
      console.warn(
        "[vitrinSeoPriz] ilce makaleleri okunamadi:",
        hataMesajiniAl(digerMagazaHatasi, "stores yaniti dizi degil"),
      );
      return [];
    }
    const digerSluglar = digerMagazalar
      .map((satir) => {
        const kayit = satir as { slug?: unknown };
        return typeof kayit.slug === "string" ? kayit.slug.trim() : "";
      })
      .filter(Boolean);
    if (digerSluglar.length === 0) return [];
    const { data: makaleler, error: makaleHatasi } = await adminSupabase
      .from("store_articles")
      .select("title, slug")
      .in("store_slug", digerSluglar)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(25);
    if (makaleHatasi || !Array.isArray(makaleler)) {
      console.warn(
        "[vitrinSeoPriz] ilce makaleleri okunamadi:",
        hataMesajiniAl(makaleHatasi, "store_articles yaniti dizi degil"),
      );
      return [];
    }
    const sonuc: IlceMevcutMakale[] = [];
    for (const satir of makaleler) {
      const kayit = satir as { title?: unknown; slug?: unknown };
      const title =
        typeof kayit.title === "string"
          ? asistanGirdisiniKural32Temizle(kayit.title.trim())
          : "";
      const slug = typeof kayit.slug === "string" ? kayit.slug.trim() : "";
      if (title && slug) sonuc.push({ title, slug });
    }
    return sonuc;
  } catch (hata) {
    console.warn(
      "[vitrinSeoPriz] ilce makaleleri okunamadi:",
      hata instanceof Error ? hata.message : String(hata),
    );
    return [];
  }
}

function makaleHtmlTemizle(
  hamHtml: string,
  storeSlug: string,
  gecerliUrunSluglari: ReadonlySet<string>,
): string | null {
  const ham = literalKacislariMetneDonustur(hamHtml)
    .replace(/<\s*h1\b[^>]*>/gi, "<h2>")
    .replace(/<\s*\/\s*h1\s*>/gi, "</h2>")
    .trim();
  if (!ham) return null;
  if (/(?:^|\n)\s*#{1,6}\s+\S/.test(ham)) return null;

  const vitrinKok = `/v/${storeSlug}`;
  const yazilarYolu = `/v/${storeSlug}/yazilar`;
  const urunOneki = `/v/${storeSlug}/urun/`;

  const temiz = sanitizeHtmlLib(ham, {
    allowedTags: IZINLI_MAKALE_ETIKETLERI,
    allowedAttributes: {
      a: ["href"],
    },
    allowedSchemes: ["https", "http"],
    allowedSchemesAppliedToAttributes: ["href"],
    allowProtocolRelative: false,
    transformTags: {
      a: (_etiket, oznitelikler) => {
        const href = (oznitelikler.href ?? "").trim();
        const normHref = href.replace(/\/+$/, "");
        if (normHref === vitrinKok || normHref === yazilarYolu) {
          const baglantiAttribs: Record<string, string> = { href: normHref };
          return { tagName: "a", attribs: baglantiAttribs };
        }
        if (href.startsWith(urunOneki)) {
          const adaySlug = href.slice(urunOneki.length).replace(/\/+$/, "");
          if (adaySlug && gecerliUrunSluglari.has(adaySlug)) {
            const urunAttribs: Record<string, string> = {
              href: `${urunOneki}${adaySlug}`,
            };
            return {
              tagName: "a",
              attribs: urunAttribs,
            };
          }
        }
        const yerelEslesme = YEREL_MARKA_SAYFASI_RE.exec(href);
        if (yerelEslesme) {
          const yerelAttribs: Record<string, string> = {
            href: `/kesfet/yerel/${yerelEslesme[1]}/${yerelEslesme[2]}`,
          };
          return {
            tagName: "a",
            attribs: yerelAttribs,
          };
        }
        const bosAttribs: Record<string, string> = {};
        return { tagName: "span", attribs: bosAttribs };
      },
    },
    disallowedTagsMode: "discard",
  }).trim();

  return temiz || null;
}

function sistemTalimatiniOlustur(storeSlug: string, ilce: string): string {
  return [
    "Sen yerel fiziksel mağaza vitrinleri için Türkçe içerik ve yerel SEO uzmanısın.",
    "MUTLAK GÖRÜNMEZ YAPAY ZEKA KURALI: Ürettiğin hiçbir metinde (hero_badge, description, about_kicker, about_title, corporate_bio, business_type, faq_items, articles, product_seo) kesinlikle 'yapay zeka', 'AI', 'bot', 'Gemini', 'otomatik', 'LLM' veya 'dil modeli' ifadeleri geçemez.",
    "MUTLAK GERÇEKLİK KURALI: Asla kuruluş yılı ('1995 yılından beri', '20 yıllık tecrübe' vb.), sahte aile hikayesi, uydurma ödül/istatistik, kargo ile gönderim, kurye veya online ödeme/kredi kartı/taksit iddiası uydurma. Bu işletme fiziksel bir yerel mağaza vitrinidir; müşteriler ürünleri dükkânda yerinde inceleyip mağazadan teslim alır ve mağazaya gelmeden önce WhatsApp üzerinden stok teyidi yapabilir.",
    "KURAL 32 TİCARİ SIR KALKANI: Toptancı veya tedarikçi adı, VKN, TCKN, IBAN, fatura numarası, ETTN, alış fiyatı veya iskonto bilgisini kesinlikle yazma.",
    "VERİ KULLANIMI: Web araması aracı kullanılmaz; yalnızca bağlamda verilen doğrulanmış mağaza, ürün, beden/renk (variants) ve stok verisini kullan; uydurma teknik özellik veya fiyat yazma.",
    "FİYAT KURALI: Blog/rehber gövdesine (articles.content_html) fiyat değiştiğinde bayatlayacak sabit TL rakamı yazma; bunun yerine ürün bağlantısı ve mevcut beden/kumaş bilgisini kullan.",
    "GEO VARLIK NETLİĞİ: corporate_bio ve description içinde mağazanın gerçek mahalle/ilçe/şehir konumu, raftaki doğrulanmış gerçek markalar, ürün kategorileri, fiziksel mağazada yerinde inceleyip teslim alma ve rafta ayırtma / WhatsApp stok teyidi gerçekleri net, alıntılanabilir (quotable) cümlelerle yer alsın. Kargo ve online ödeme kesinlikle yasaktır.",
    "AEO DOĞRUDAN CEVAP STANDARDI: faq_items 4 veya 5 soru-cevap olsun. Her cevap ilk cümlede sorunun net cevabını versin, toplam 30-75 kelime aralığını hedeflesin. Müşterinin sesli asistanlara ve arama motorlarına soracağı gerçek yerel ürün/marka/adres/stok/rafta ayırtma sorularına cevap ver.",
    "ÜRÜN BAZLI SEO/GEO TAMLIĞI: seo_eksik alanı true olan ürünler için üretim yap; bu ürünler boş ya da jenerik/sablon kalmış olabilir. Her ürün için seo_title 32-58 karakter, seo_description 85-155 karakter olsun; ürün adı, marka, model/ölçü/varyant ve ilçedeki fiziksel mağaza stoğu ile yerinde inceleme/WhatsApp teyidi sinyali doğal biçimde geçsin.",
    "ZORUNLU UZUNLUK VE ŞEMA KURALLARI (Google şema motoru minLength/maxLength anahtarlarını yok saydığı için bu sınırlara harfiyen uy):",
    "1) hero_badge: 2-5 kelimelik yerel uzmanlık rozeti, en fazla 55 karakter.",
    "2) description: Kesinlikle 90 ile 160 karakter arası; mağaza ilçesi/mahallesi, raftaki gerçek markalar ve mağazadan yerinde teslim bilgisini içeren Google vitrin meta özeti.",
    "3) about_kicker: İlçe veya uzmanlık üst başlığı, en fazla 35 karakter.",
    "4) about_title: Doğal Türkçe Hakkımızda başlığı, en fazla 80 karakter, kesinlikle boş bırakılamaz.",
    "5) corporate_bio: \\n\\n ile ayrılmış 2 doğal paragraf, toplam 250 ile 700 karakter arası; yalnızca gerçek mahalle/ilçe/adres, raftaki gerçek markalar/ürünler, mağazada yerinde inceleyip teslim alma, rafta ayırtma ve WhatsApp stok teyidi.",
    "5b) about_values: 3 öğeli { title, description } dizisi; mağazanın ürün uzmanlığını, yerinde görerek alışverişi ve 2 saat rafta ayırtmayı anlatan özgün değer kartları.",
    "6) kategori_label: Mağazanın sattığı ürünler bu 7 kategoriden (Giyim, Butik, Gıda, Kozmetik, Dekorasyon, Elektronik, Kırtasiye) birine doğrudan ve gerçekten giriyorsa o etiketi seç; Hırdavat/Nalbur, Tuhafiye, Züccaciye, Küçük Ev Aletleri, Oto, Pet Shop gibi bu 7 kategoriye girmeyen bir esnaf sektörü ise zorla yanlış kategori seçme, \"\" (boş dizge) döndür.",
    "7) business_type: Mağazanın faturadaki gerçek ürünlerine dayalı, 2-4 kelimelik doğal Türkçe uzmanlık/meslek türü (en fazla 40 karakter; örn. Hırdavat ve El Aletleri, Tuhafiye ve Örgü Malzemeleri, Kırtasiye ve Ofis Gereçleri, Züccaciye ve Mutfak).",
    "8) faq_items: 4 veya 5 öğeli { question, answer } dizisi; o ilçedeki müşterinin bu dükkândaki gerçek marka/modellere, adres/ulaşıma, WhatsApp stok teyidine, mağazadan teslim almaya ve rafta ayırtmaya dair soracağı özgün sorular. Her cevap ilk cümlede doğrudan net cevap versin ve 30-75 kelime aralığını hedeflesin.",
    `9) articles: 1 öğeli uzman mağaza rehber makalesi dizisi. Her makalede: title kesinlikle 32 ile 58 karakter arası Türkçe başlık (içinde target_topic ve '${ilce}' ilçesi doğal geçmeli); summary kesinlikle 85 ile 155 karakter arası Google arama özeti; target_topic 2-4 kelimelik ana ürün/marka konusu (title ve content_html içinde birebir geçmeli); target_city '${ilce}' (title ve content_html içinde birebir geçmeli); cover_product_slug raftaki ürünlerden birinin gerçek slug değeri; content_html kesinlikle en az 340 kelime (350-550 kelime arası), yalnızca <p>, <h2>, <h3>, <ul>, <li>, <strong> ve <a href="..."> temiz HTML etiketleriyle yazılmış özgün uzman rehberi (<h1> etiketi ve Markdown ## işaretleri kesinlikle YASAK). Makale içinde hem mağazadaki ilgili ürün sayfalarına (/v/${storeSlug}/urun/<urunSlug>) hem de bağlamda verilen ilgili ilçe-marka sayfasına (/kesfet/yerel/<ilceSlug>/<markaSlug>) doğal Türkçe cümle içinde <a href="..."> bağlantısı ver.`,
    "10) product_seo: seo_eksik alanı true olan ürünler için { product_id, seo_title, seo_description }; seo_title kesinlikle 32 ile 58 karakter arası, seo_description kesinlikle 85 ile 155 karakter arası (ürün + marka + model/ölçü + ilçe mağaza stoğu + yerinde inceleme/WhatsApp teyidi).",
  ].join("\n");
}

function bekle(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((coz) => setTimeout(coz, ms));
}

function esitZamanDamgasiMi(
  publishedAt: string | null | undefined,
  updatedAt: string | null | undefined,
): boolean {
  if (!publishedAt || !updatedAt) return false;
  if (publishedAt === updatedAt) return true;
  const pubMs = Date.parse(publishedAt);
  const updMs = Date.parse(updatedAt);
  return Number.isFinite(pubMs) && Number.isFinite(updMs) && pubMs === updMs;
}

async function interactionTamamlananaKadarBekle(
  istemci: ReturnType<typeof googleAsistanIstemcisiOlustur>,
  baslangicYaniti: unknown,
  beklemeSuresi: number,
  silinecekInteractionIdler: string[],
): Promise<{ id: string; veri: Record<string, unknown> } | null> {
  let sonVeri =
    baslangicYaniti && typeof baslangicYaniti === "object"
      ? (baslangicYaniti as Record<string, unknown>)
      : null;

  const interactionId =
    typeof sonVeri?.id === "string" ? sonVeri.id.trim() : "";

  if (interactionId && !silinecekInteractionIdler.includes(interactionId)) {
    silinecekInteractionIdler.push(interactionId);
  }

  let durum =
    typeof sonVeri?.status === "string" ? sonVeri.status.trim() : "";

  if (durum !== "completed") {
    if (!interactionId || BASARISIZ_DURUMLAR.has(durum)) {
      return null;
    }

    for (let adim = 0; adim < MAKS_DURUM_ADIMI; adim += 1) {
      await bekle(beklemeSuresi);
      const durumYaniti = await istemci.interactions.get(
        interactionId,
        undefined,
        { timeout_ms: INTERACTION_ZAMAN_SINIRI_MS },
      );
      sonVeri =
        durumYaniti && typeof durumYaniti === "object"
          ? (durumYaniti as unknown as Record<string, unknown>)
          : null;
      durum =
        typeof sonVeri?.status === "string" ? sonVeri.status.trim() : "";
      if (durum === "completed") {
        break;
      }
      if (!sonVeri || BASARISIZ_DURUMLAR.has(durum)) {
        return null;
      }
    }
  }

  if (durum !== "completed" || !sonVeri) {
    return null;
  }

  return { id: interactionId, veri: sonVeri };
}

function duzeltmeGerekceleriniTopla(params: {
  cozulen: Record<string, unknown>;
  storeSlug: string;
  ilceAdi: string;
  magazaAdi: string;
  gecerliUrunSluglari: ReadonlySet<string>;
  urunKapakHaritasi: ReadonlyMap<string, string>;
  varsayilanUrunKapagi: string | null;
  urunHaritasi: ReadonlyMap<string, UrunSatiri>;
}): string[] {
  const duzeltmeGerekceleri: string[] = [];
  const {
    cozulen,
    storeSlug,
    ilceAdi,
    magazaAdi,
    gecerliUrunSluglari,
    urunKapakHaritasi,
    varsayilanUrunKapagi,
    urunHaritasi,
  } = params;

  if (Array.isArray(cozulen.articles)) {
    const makaleler = cozulen.articles.slice(0, 1);
    for (let idx = 0; idx < makaleler.length; idx += 1) {
      const hamMakale = makaleler[idx];
      if (!hamMakale || typeof hamMakale !== "object") continue;
      const m = hamMakale as Record<string, unknown>;
      const title = tekSatirTemizle(m.title);
      const summary = tekSatirTemizle(m.summary);
      const targetTopic = tekSatirTemizle(m.target_topic);
      const targetCity = tekSatirTemizle(m.target_city) || ilceAdi;
      const coverSlug = tekSatirTemizle(m.cover_product_slug);
      const hamHtml = typeof m.content_html === "string" ? m.content_html : "";
      const temizHtml = makaleHtmlTemizle(
        hamHtml,
        storeSlug,
        gecerliUrunSluglari,
      );
      const kapakGorseli =
        (coverSlug ? urunKapakHaritasi.get(coverSlug) : undefined) ??
        varsayilanUrunKapagi;

      if (!temizHtml) {
        duzeltmeGerekceleri.push(
          `articles[${idx}].content_html geçersiz veya boş HTML geldi; <h1> ve Markdown ## kullanmadan en az 300 kelime temiz HTML ile yeniden yaz.`,
        );
      }

      const seoGirdi = {
        title,
        summary,
        content: temizHtml ?? "",
        topic: targetTopic,
        city: targetCity,
        hasCover: Boolean(kapakGorseli),
      };
      const engeller = blogYayinEngelleri(seoGirdi);
      const analiz = blogSeoAnalizi(seoGirdi);

      for (const engel of engeller) {
        duzeltmeGerekceleri.push(`articles[${idx}]: ${engel}`);
      }
      if (analiz.score < BLOG_YAYIN_ESIGI) {
        duzeltmeGerekceleri.push(
          `articles[${idx}] SEO puanı ${analiz.score} (en az ${BLOG_YAYIN_ESIGI} olmalı): ${analiz.recommendations.join(" ")}`,
        );
      }
    }
  }

  if (Array.isArray(cozulen.product_seo)) {
    const gorulenUrunIdleri = new Set<string>();
    for (const hamSeo of cozulen.product_seo) {
      if (!hamSeo || typeof hamSeo !== "object") continue;
      const kayit = hamSeo as Record<string, unknown>;
      const urunId = tekSatirTemizle(kayit.product_id);
      if (!urunId || gorulenUrunIdleri.has(urunId)) continue;
      const hedefUrun = urunHaritasi.get(urunId);
      if (!hedefUrun) continue;
      gorulenUrunIdleri.add(urunId);

      const urunAdi = String(hedefUrun.name ?? "");
      const fallbackBaslik = tekSatirTemizle(`${urunAdi} - ${magazaAdi} | Vixrex`).toLocaleLowerCase("tr-TR");
      const fallbackAciklamaBaslangic = tekSatirTemizle(`${magazaAdi} vitrindeki ${urunAdi}`).toLocaleLowerCase("tr-TR");
      const baslikEksik =
        bosMu(hedefUrun.seo_title) ||
        tekSatirTemizle(hedefUrun.seo_title).toLocaleLowerCase("tr-TR") === fallbackBaslik;
      const aciklamaEksik =
        bosMu(hedefUrun.seo_description) ||
        jenerikUrunSeoMetniMi(hedefUrun.seo_description, urunAdi) ||
        tekSatirTemizle(hedefUrun.seo_description).toLocaleLowerCase("tr-TR").startsWith(fallbackAciklamaBaslangic);
      if (!baslikEksik && !aciklamaEksik) continue;

      if (baslikEksik) {
        const adayBaslik = tekSatirTemizle(kayit.seo_title);
        if (adayBaslik.length < 30 || adayBaslik.length > 60) {
          duzeltmeGerekceleri.push(
            `product_seo(${urunId}).seo_title ${adayBaslik.length} karakter geldi; 30-60 karakter aralığında doğal Türkçe ile yeniden yaz.`,
          );
        }
      }

      if (aciklamaEksik) {
        const adayAciklama = tekSatirTemizle(kayit.seo_description);
        if (adayAciklama.length < 80 || adayAciklama.length > 160) {
          duzeltmeGerekceleri.push(
            `product_seo(${urunId}).seo_description ${adayAciklama.length} karakter geldi; 80-160 karakter aralığında doğal Türkçe ile yeniden yaz.`,
          );
        }
      }
    }
  }

  return duzeltmeGerekceleri;
}

function ikinciTurSonucunuBirlestir(
  birinci: Record<string, unknown>,
  ikinci: Record<string, unknown>,
): Record<string, unknown> {
  const birlesik: Record<string, unknown> = { ...birinci };
  for (const [alan, deger] of Object.entries(ikinci)) {
    const onceki = birlesik[alan];
    const oncekiGecerli = Array.isArray(onceki) && onceki.length > 0;
    const yeniGecerli = Array.isArray(deger) && deger.length > 0;
    if (
      (alan === "faq_items" || alan === "articles") &&
      oncekiGecerli &&
      !yeniGecerli
    ) {
      continue;
    }
    birlesik[alan] = deger;
  }
  return birlesik;
}

export async function vitrinGoogleSeoPriziniCalistir(
  admin: SupabaseClient,
  storeId: string,
  opsiyonlar?: VitrinSeoPrizOpsiyonlari,
): Promise<VitrinSeoPrizSonucu | null> {
  const temizStoreId = typeof storeId === "string" ? storeId.trim() : "";
  if (!temizStoreId) return null;

  const { data: hamMagaza, error: magazaHatasi } = await admin
    .from("stores")
    .select(MAGAZA_SECIM_SUTUNLARI)
    .eq("id", temizStoreId)
    .maybeSingle();

  if (magazaHatasi || !hamMagaza) return null;
  const store = hamMagaza as unknown as MagazaSatiri;

  if (store.is_demo === true || store.is_published !== true) {
    return null;
  }

  if (
    bosMu(store.slug) ||
    bosMu(store.name) ||
    bosMu(store.shelf_image_url) ||
    bosMu(store.whatsapp) ||
    bosMu(store.province_name) ||
    bosMu(store.district_name) ||
    bosMu(store.address)
  ) {
    return null;
  }

  const { data: hamEksikNullUrunler } = await admin
    .from("products")
    .select(URUN_SECIM_SUTUNLARI)
    .eq("store_id", temizStoreId)
    .eq("is_active", true)
    .eq("is_visible", true)
    .is("seo_title", null)
    .order("sort_order", { ascending: true })
    .limit(50);

  const { data: hamEksikBosUrunler } = await admin
    .from("products")
    .select(URUN_SECIM_SUTUNLARI)
    .eq("store_id", temizStoreId)
    .eq("is_active", true)
    .eq("is_visible", true)
    .eq("seo_title", "")
    .order("sort_order", { ascending: true })
    .limit(50);

  const { data: hamEksikAciklamaNullUrunler } = await admin
    .from("products")
    .select(URUN_SECIM_SUTUNLARI)
    .eq("store_id", temizStoreId)
    .eq("is_active", true)
    .eq("is_visible", true)
    .is("seo_description", null)
    .order("sort_order", { ascending: true })
    .limit(50);

  const { data: hamEksikAciklamaBosUrunler } = await admin
    .from("products")
    .select(URUN_SECIM_SUTUNLARI)
    .eq("store_id", temizStoreId)
    .eq("is_active", true)
    .eq("is_visible", true)
    .eq("seo_description", "")
    .order("sort_order", { ascending: true })
    .limit(50);

  const { data: hamUrunler, error: urunHatasi } = await admin
    .from("products")
    .select(URUN_SECIM_SUTUNLARI)
    .eq("store_id", temizStoreId)
    .eq("is_active", true)
    .eq("is_visible", true)
    .order("sort_order", { ascending: true })
    .limit(50);

  if (urunHatasi || !Array.isArray(hamUrunler)) {
    return null;
  }
  const gorulenUrunIdleri = new Set<string>();
  const birlesikUrunler: UrunSatiri[] = [];
  for (const satir of [
    ...(Array.isArray(hamEksikNullUrunler)
      ? (hamEksikNullUrunler as unknown as UrunSatiri[])
      : []),
    ...(Array.isArray(hamEksikBosUrunler)
      ? (hamEksikBosUrunler as unknown as UrunSatiri[])
      : []),
    ...(Array.isArray(hamEksikAciklamaNullUrunler)
      ? (hamEksikAciklamaNullUrunler as unknown as UrunSatiri[])
      : []),
    ...(Array.isArray(hamEksikAciklamaBosUrunler)
      ? (hamEksikAciklamaBosUrunler as unknown as UrunSatiri[])
      : []),
    ...(hamUrunler as unknown as UrunSatiri[]),
  ]) {
    if (!satir || typeof satir.id !== "string" || gorulenUrunIdleri.has(satir.id)) {
      continue;
    }
    gorulenUrunIdleri.add(satir.id);
    birlesikUrunler.push(satir);
  }
  const urunler = birlesikUrunler.slice(0, 50);
  if (urunler.length === 0) {
    return null;
  }

  if (opsiyonlar?.kotaKontrolu) {
    const kotaVar = await opsiyonlar.kotaKontrolu();
    if (!kotaVar) return null;
  }

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) return null;

  const storeSlug = store.slug.trim();
  const magazaAdi = asistanGirdisiniKural32Temizle(store.name!.trim());
  const ilAdi = asistanGirdisiniKural32Temizle(store.province_name!.trim());
  const ilceAdi = asistanGirdisiniKural32Temizle(store.district_name!.trim());
  const mahalleAdi = store.neighborhood_name
    ? asistanGirdisiniKural32Temizle(store.neighborhood_name.trim())
    : "";
  const acikAdres = asistanGirdisiniKural32Temizle(store.address!.trim());
  const calismaSaatleri = store.working_hours
    ? asistanGirdisiniKural32Temizle(store.working_hours.trim())
    : "";
  const mevcutKategori = store.kategori
    ? asistanGirdisiniKural32Temizle(store.kategori.trim())
    : "";
  const isletmeTuru = store.business_type
    ? asistanGirdisiniKural32Temizle(store.business_type.trim())
    : "";

  const resmiUrlKumesi = new Set<string>();
  const gecerliUrunSatirlari = urunler.filter(
    (u) => !bosMu(u.id) && !bosMu(u.slug) && !bosMu(u.name),
  );
  const baglamUrunleri = gecerliUrunSatirlari.map((urun) => {
    const adayUrller = faturaKanittanResmiUrller(urun.fatura_kanit);
    let secilenResmiUrl: string | null = null;
    for (const aday of adayUrller) {
      if (resmiUrlKumesi.has(aday)) {
        secilenResmiUrl = aday;
        break;
      }
      if (resmiUrlKumesi.size < MAKS_RESMI_URL) {
        resmiUrlKumesi.add(aday);
        secilenResmiUrl = aday;
        break;
      }
    }
    return {
      id: urun.id,
      slug: urun.slug,
      name: asistanGirdisiniKural32Temizle(String(urun.name ?? "")),
      brand: urun.brand ? asistanGirdisiniKural32Temizle(urun.brand) : null,
      description: urun.description
        ? asistanGirdisiniKural32Temizle(urun.description).slice(0, 400)
        : null,
      price_text: urun.price_text
        ? asistanGirdisiniKural32Temizle(urun.price_text)
        : null,
      official_url: secilenResmiUrl,
      seo_eksik:
        bosMu(urun.seo_title) ||
        bosMu(urun.seo_description) ||
        urunSeoJenerikMi({
          seoTitle: urun.seo_title,
          seoDescription: urun.seo_description,
          urunAdi: asistanGirdisiniKural32Temizle(String(urun.name ?? "")),
          magazaAdi,
          ilceAdi,
        }),
      variants: normalizeProductVariants(urun.variants).map((varyant) => ({
        secenekler: Object.fromEntries(
          Object.entries(varyant.options).map(([anahtar, deger]) => [
            anahtar,
            asistanGirdisiniKural32Temizle(deger),
          ]),
        ),
        ...(typeof varyant.stockQuantity === "number"
          ? { stok_adedi: varyant.stockQuantity }
          : {}),
        ...(varyant.stockStatus
          ? {
              stok_durumu: asistanGirdisiniKural32Temizle(varyant.stockStatus),
            }
          : {}),
      })),
      stok_adedi:
        typeof urun.stock_quantity === "number" ? urun.stock_quantity : null,
      stok_durumu: urun.stock_status
        ? asistanGirdisiniKural32Temizle(urun.stock_status)
        : null,
    };
  });

  if (baglamUrunleri.length === 0) return null;

  const ilceSlug = turkceSeoSlug(ilceAdi);
  const markaRafi = vitrinMarkaRafiniCikar(
    gecerliUrunSatirlari.map((urun) => ({
      id: urun.id,
      slug: urun.slug.trim(),
      name: asistanGirdisiniKural32Temizle(String(urun.name ?? "")),
      brand: urun.brand ? asistanGirdisiniKural32Temizle(urun.brand) : null,
      source_type: urun.source_type ?? null,
      fatura_kanit: urun.fatura_kanit,
    })),
  );
  const yerelMarkaSayfalari: Array<{ marka: string; url: string }> = ilceSlug
    ? markaRafi.map((marka) => ({
        marka: marka.marka,
        url: `/kesfet/yerel/${ilceSlug}/${marka.markaSlug}`,
      }))
    : [];

  const ilcedekiMevcutMakaleler = await ilcedekiMevcutMakaleleriGetir(
    admin,
    store,
  );

  const baglamPayload = {
    magaza: {
      slug: storeSlug,
      ad: magazaAdi,
      il: ilAdi,
      ilce: ilceAdi,
      mahalle: mahalleAdi || null,
      adres: acikAdres,
      calisma_saatleri: calismaSaatleri || null,
      mevcut_kategori: mevcutKategori || null,
      isletme_turu: isletmeTuru || null,
    },
    resmi_urun_sayfalari: [...resmiUrlKumesi],
    yerel_marka_sayfalari: yerelMarkaSayfalari,
    ilcedeki_mevcut_makaleler: ilcedekiMevcutMakaleler,
    urunler: baglamUrunleri,
  };

  const girisKurallari = [
    "FİYAT KURALI: Blog/rehber gövdesine bayatlayacak sabit TL rakamı yazma; bunun yerine ürün linki ve mevcut beden/kumaş bilgisini kullan.",
    ...(ilcedekiMevcutMakaleler.length > 0
      ? [
          `İLÇEDEKİ MEVCUT BAŞLIKLAR — TEKRAR YASAĞI\nAynı ilçede diğer mağazalarda şu rehber başlıkları zaten yayınlandı: ${ilcedekiMevcutMakaleler.map((makale) => makale.title).join(", ")}. Kopya içerik oluşmaması için bu başlıkları, aynı açıyı ve kalıp SSS sorularını kesinlikle tekrarlama; bu mağazanın kendi mahallesi/sokağı ve rafındaki ürün-beden kombinasyonuna özel farklı bir rehber başlığı, özgün Hakkımızda ve özgün 4 SSS üret.`,
        ]
      : []),
  ];
  const girisMetni = `${girisKurallari.join("\n")}\nAşağıdaki doğrulanmış fiziksel mağaza ve vitrin rafı verisini kullanarak sistem talimatındaki tüm kurallara uygun JSON çıktısını üret:\n${JSON.stringify(baglamPayload)}`;

  const gecerliUrunSluglari = new Set(
    urunler.map((u) => u.slug?.trim()).filter((s): s is string => Boolean(s)),
  );
  const urunKapakHaritasi = new Map<string, string>();
  let varsayilanUrunKapagi: string | null = null;
  for (const urun of urunler) {
    const ilkGorsel = ilkUrunGorseliniAl(urun.image_urls);
    if (ilkGorsel && urun.slug) {
      urunKapakHaritasi.set(urun.slug.trim(), ilkGorsel);
      if (!varsayilanUrunKapagi) {
        varsayilanUrunKapagi = ilkGorsel;
      }
    }
  }
  const urunHaritasi = new Map<string, UrunSatiri>(
    urunler.map((u) => [u.id, u]),
  );

  const istemci = googleAsistanIstemcisiOlustur(anahtar, opsiyonlar?.fetcher);
  const model = geminiVitrinSeoModeli();
  const sistemTalimati = sistemTalimatiniOlustur(storeSlug, ilceAdi);
  const beklemeSuresi =
    typeof opsiyonlar?.beklemeMs === "number" &&
    Number.isFinite(opsiyonlar.beklemeMs) &&
    opsiyonlar.beklemeMs >= 0
      ? opsiyonlar.beklemeMs
      : VARSAYILAN_BEKLEME_MS;

  const silinecekInteractionIdler: string[] = [];
  let cozulen: Record<string, unknown> | null = null;

  try {
    const baslangicYaniti = await istemci.interactions.create(
      {
        model,
        background: true,
        store: true,
        system_instruction: sistemTalimati,
        input: [{ type: "text", text: girisMetni }],
        generation_config: { thinking_level: "medium" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: VITRIN_SEO_PRIZ_SEMASI,
        },
      },
      { timeout_ms: INTERACTION_ZAMAN_SINIRI_MS },
    );

    const ilkTamamlanan = await interactionTamamlananaKadarBekle(
      istemci,
      baslangicYaniti,
      beklemeSuresi,
      silinecekInteractionIdler,
    );
    if (!ilkTamamlanan) {
      return null;
    }

    const ilkMetin = googleAsistanInteractionMetniniCikar(ilkTamamlanan.veri);
    cozulen = jsonCiktisiniCoz(ilkMetin);
    if (!cozulen) {
      return null;
    }

    const duzeltmeGerekceleri = duzeltmeGerekceleriniTopla({
      cozulen,
      storeSlug,
      ilceAdi,
      magazaAdi,
      gecerliUrunSluglari,
      urunKapakHaritasi,
      varsayilanUrunKapagi,
      urunHaritasi,
    });

    if (duzeltmeGerekceleri.length > 0 && ilkTamamlanan.id) {
      const duzeltmeBaslangic = await istemci.interactions.create(
        {
          model,
          previous_interaction_id: ilkTamamlanan.id,
          background: true,
          store: true,
          system_instruction: sistemTalimati,
          input: JSON.stringify({
            duzeltilecek_alanlar: duzeltmeGerekceleri,
          }),
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: VITRIN_SEO_PRIZ_SEMASI,
          },
        },
        { timeout_ms: INTERACTION_ZAMAN_SINIRI_MS },
      );

      const ikinciTamamlanan = await interactionTamamlananaKadarBekle(
        istemci,
        duzeltmeBaslangic,
        beklemeSuresi,
        silinecekInteractionIdler,
      );
      if (ikinciTamamlanan) {
        const ikinciMetin = googleAsistanInteractionMetniniCikar(
          ikinciTamamlanan.veri,
        );
        const ikinciCozulen = jsonCiktisiniCoz(ikinciMetin);
        if (ikinciCozulen) {
          cozulen = ikinciTurSonucunuBirlestir(cozulen, ikinciCozulen);
        }
      }
    }
  } catch (hata) {
    console.error(
      "[vitrinSeoPriz] Google Interactions hatasi:",
      maskeliAsistanHatasi(hata),
    );
    if (!cozulen) {
      return null;
    }
  } finally {
    for (const silinecekId of silinecekInteractionIdler) {
      try {
        await istemci.interactions.delete(silinecekId, undefined, {
          timeout_ms: INTERACTION_SILME_ZAMAN_SINIRI_MS,
          retries: { strategy: "none" },
        });
      } catch (silmeHatasi) {
        console.warn("[vitrinSeoPriz] interaction silinemedi:", maskeliAsistanHatasi(silmeHatasi));
      }
    }
  }

  if (!cozulen) return null;

  const izinliIfadeler = [
    magazaAdi,
    ...baglamUrunleri.map((u) => u.name),
    ...baglamUrunleri.map((u) => u.brand ?? "").filter(Boolean),
  ];

  const nowIso = new Date().toISOString();
  const storePatch: Record<string, unknown> = {};
  const magazaAlanlari: string[] = [];
  const taslakModu = opsiyonlar?.uygulamaModu === "taslak_yenile";
  const taslakDegisiklikleri: Record<string, string> = {};

  const adayHeroBadge = tekSatirTemizle(cozulen.hero_badge);
  const gecerliHeroBadge =
    adayHeroBadge.length >= 3 &&
    adayHeroBadge.length <= 60 &&
    !gorunmezYapayZekaIhlaliVarMi(adayHeroBadge, izinliIfadeler)
      ? adayHeroBadge
      : "";
  if (taslakModu) {
    if (gecerliHeroBadge) {
      taslakDegisiklikleri.heroRozet = gecerliHeroBadge;
      magazaAlanlari.push("hero_badge");
    }
  } else if (
    (bosMu(store.hero_badge) ||
      sektorelSablonMetniMi("hero_badge", store.hero_badge)) &&
    gecerliHeroBadge
  ) {
    storePatch.hero_badge = gecerliHeroBadge;
    magazaAlanlari.push("hero_badge");
  }

  const adayDescription = tekSatirTemizle(cozulen.description);
  const gecerliDescription =
    adayDescription.length >= 70 &&
    adayDescription.length <= 220 &&
    !gorunmezYapayZekaIhlaliVarMi(adayDescription, izinliIfadeler)
      ? adayDescription
      : "";
  if (taslakModu) {
    if (gecerliDescription) {
      taslakDegisiklikleri.kisaTanitim = gecerliDescription;
      magazaAlanlari.push("description");
    }
  } else if (
    (bosMu(store.description) ||
      sektorelSablonMetniMi("description", store.description)) &&
    gecerliDescription
  ) {
    storePatch.description = gecerliDescription;
    magazaAlanlari.push("description");
  }

  const adayAboutKicker = tekSatirTemizle(cozulen.about_kicker);
  const gecerliAboutKicker =
    adayAboutKicker.length >= 2 &&
    adayAboutKicker.length <= 40 &&
    !gorunmezYapayZekaIhlaliVarMi(adayAboutKicker, izinliIfadeler)
      ? adayAboutKicker
      : "";
  if (taslakModu) {
    if (gecerliAboutKicker) {
      taslakDegisiklikleri.hakkindaUstBaslik = gecerliAboutKicker;
      magazaAlanlari.push("about_kicker");
    }
  } else if (
    (bosMu(store.about_kicker) ||
      sektorelSablonMetniMi("about_kicker", store.about_kicker)) &&
    gecerliAboutKicker
  ) {
    storePatch.about_kicker = gecerliAboutKicker;
    magazaAlanlari.push("about_kicker");
  }

  const adayAboutTitle = tekSatirTemizle(cozulen.about_title);
  const gecerliAboutTitle =
    adayAboutTitle.length >= 3 &&
    adayAboutTitle.length <= 90 &&
    !gorunmezYapayZekaIhlaliVarMi(adayAboutTitle, izinliIfadeler)
      ? adayAboutTitle
      : "";

  const adayCorporateBio = cokParagrafTemizle(cozulen.corporate_bio);
  const gecerliCorporateBio =
    adayCorporateBio.length >= 180 &&
    adayCorporateBio.length <= 1200 &&
    !gorunmezYapayZekaIhlaliVarMi(adayCorporateBio, izinliIfadeler)
      ? adayCorporateBio
      : "";

  const aboutTitleYazilabilir =
    bosMu(store.about_title) ||
    sektorelSablonMetniMi("about_title", store.about_title);
  const corporateBioYazilabilir =
    bosMu(store.corporate_bio) ||
    sektorelSablonMetniMi("corporate_bio", store.corporate_bio);

  if (taslakModu) {
    if (gecerliAboutTitle) {
      taslakDegisiklikleri.hakkindaBaslik = gecerliAboutTitle;
      magazaAlanlari.push("about_title");
    }
    if (gecerliCorporateBio) {
      taslakDegisiklikleri.hakkindaMetin = gecerliCorporateBio;
      magazaAlanlari.push("corporate_bio");
    }
  } else if (aboutTitleYazilabilir && corporateBioYazilabilir) {
    if (gecerliAboutTitle && gecerliCorporateBio) {
      storePatch.about_title = gecerliAboutTitle;
      storePatch.corporate_bio = gecerliCorporateBio;
      magazaAlanlari.push("about_title", "corporate_bio");
    } else if (gecerliAboutTitle) {
      storePatch.about_title = gecerliAboutTitle;
      magazaAlanlari.push("about_title");
    } else if (gecerliCorporateBio) {
      storePatch.corporate_bio = gecerliCorporateBio;
      magazaAlanlari.push("corporate_bio");
    }
  } else if (aboutTitleYazilabilir && gecerliAboutTitle) {
    storePatch.about_title = gecerliAboutTitle;
    magazaAlanlari.push("about_title");
  } else if (corporateBioYazilabilir && gecerliCorporateBio) {
    storePatch.corporate_bio = gecerliCorporateBio;
    magazaAlanlari.push("corporate_bio");
  }

  if (!taslakModu && kategoriBosVeyaDigerMi(store.kategori)) {
    const adayKategori = tekSatirTemizle(cozulen.kategori_label);
    if (adayKategori) {
      const eslesenKategori = AKTIF_BUSINESS_CATEGORIES.find(
        (k) => turkceKatla(k.label) === turkceKatla(adayKategori),
      );
      if (eslesenKategori) {
        storePatch.kategori = eslesenKategori.label;
        magazaAlanlari.push("kategori");
      }
    }
  }

  if (!taslakModu && bosMu(store.business_type)) {
    const adayIsletmeTuru = tekSatirTemizle(cozulen.business_type);
    if (
      adayIsletmeTuru.length >= 2 &&
      adayIsletmeTuru.length <= 40 &&
      !gorunmezYapayZekaIhlaliVarMi(adayIsletmeTuru, izinliIfadeler)
    ) {
      storePatch.business_type = adayIsletmeTuru;
      magazaAlanlari.push("business_type");
    }
  }

  if (mevcutSssYazilabilirMi(store.faq_items) && Array.isArray(cozulen.faq_items)) {
    const temizSss: SssOgesi[] = [];
    for (const hamOge of cozulen.faq_items.slice(0, 5)) {
      if (!hamOge || typeof hamOge !== "object") continue;
      const kayit = hamOge as Record<string, unknown>;
      const soru = tekSatirTemizle(kayit.question);
      const cevap = tekSatirTemizle(kayit.answer);
      if (soru.length < 12 || cevap.length < 40 || cevap.length > 650) {
        continue;
      }
      if (
        asistanGirdisiniKural32Temizle(soru) !== soru ||
        asistanGirdisiniKural32Temizle(cevap) !== cevap
      ) {
        continue;
      }
      if (
        gorunmezYapayZekaIhlaliVarMi(soru, izinliIfadeler) ||
        gorunmezYapayZekaIhlaliVarMi(cevap, izinliIfadeler)
      ) {
        continue;
      }
      temizSss.push({
        id: `oto-sss-${temizSss.length + 1}`,
        question: soru,
        answer: cevap,
      });
    }
    if (temizSss.length >= 3) {
      if (taslakModu) {
        taslakDegisiklikleri.faq_items = JSON.stringify(temizSss);
      } else {
        storePatch.faq_items = temizSss;
      }
      magazaAlanlari.push("faq_items");
    }
  }

  if (
    mevcutAboutValuesYazilabilirMi(store.about_values) &&
    Array.isArray((cozulen as Record<string, unknown>).about_values)
  ) {
    const hamDegerler = (cozulen as { about_values: unknown[] }).about_values;
    const temizDegerler: Array<{ id: string; title: string; description: string }> = [];
    for (const hamOge of hamDegerler.slice(0, 3)) {
      if (!hamOge || typeof hamOge !== "object") continue;
      const kayit = hamOge as Record<string, unknown>;
      const baslik = tekSatirTemizle(kayit.title);
      const aciklama = tekSatirTemizle(kayit.description);
      if (baslik.length < 4 || baslik.length > 44 || aciklama.length < 20 || aciklama.length > 160) {
        continue;
      }
      if (
        asistanGirdisiniKural32Temizle(baslik) !== baslik ||
        asistanGirdisiniKural32Temizle(aciklama) !== aciklama
      ) {
        continue;
      }
      if (
        gorunmezYapayZekaIhlaliVarMi(baslik, izinliIfadeler) ||
        gorunmezYapayZekaIhlaliVarMi(aciklama, izinliIfadeler)
      ) {
        continue;
      }
      temizDegerler.push({
        id: `oto-deger-${temizDegerler.length + 1}`,
        title: baslik,
        description: aciklama,
      });
    }
    if (temizDegerler.length === 3) {
      if (taslakModu) {
        taslakDegisiklikleri.about_values = JSON.stringify(temizDegerler);
      } else {
        storePatch.about_values = temizDegerler;
      }
      magazaAlanlari.push("about_values");
    }
  }

  if (Object.keys(storePatch).length > 0) {
    const { data: guncelStore, error: storeUpdateHatasi } = await admin
      .from("stores")
      .update({ ...storePatch, updated_at: nowIso })
      .eq("id", temizStoreId)
      .eq("is_demo", false)
      .select("version")
      .maybeSingle();

    if (storeUpdateHatasi) {
      console.error(
        "[vitrinSeoPriz] stores guncellemesi basarisiz:",
        hataMesajiniAl(storeUpdateHatasi, "bilinmeyen hata"),
      );
    } else {
      const yeniVersiyon =
        typeof (guncelStore as { version?: unknown } | null)?.version === "number"
          ? (guncelStore as { version: number }).version
          : typeof store.version === "number"
            ? store.version + 1
            : 1;

      const { data: taslakSatiri } = await admin
        .from("store_working_drafts")
        .select("draft_data, base_live_version")
        .eq("store_id", temizStoreId)
        .maybeSingle();

      if (taslakSatiri && typeof taslakSatiri === "object") {
        const mevcutDraft =
          (taslakSatiri as { draft_data?: unknown }).draft_data &&
          typeof (taslakSatiri as { draft_data?: unknown }).draft_data === "object" &&
          !Array.isArray((taslakSatiri as { draft_data?: unknown }).draft_data)
            ? {
                ...(taslakSatiri as { draft_data: Record<string, unknown> })
                  .draft_data,
              }
            : {};

        for (const [alan, yeniDeger] of Object.entries(storePatch)) {
          if (alan === "faq_items") {
            if (mevcutSssYazilabilirMi(mevcutDraft.faq_items)) {
              mevcutDraft.faq_items = yeniDeger;
            }
          } else if (alan === "kategori") {
            if (kategoriBosVeyaDigerMi(mevcutDraft.kategori)) {
              mevcutDraft.kategori = yeniDeger;
            }
          } else if (alan === "about_values") {
            if (mevcutAboutValuesYazilabilirMi(mevcutDraft.about_values)) {
              mevcutDraft.about_values = yeniDeger;
            }
          } else if (alan === "business_type") {
            if (bosMu(mevcutDraft.business_type)) {
              mevcutDraft.business_type = yeniDeger;
            }
          } else if (
            bosMu(mevcutDraft[alan]) ||
            ((SABLON_VITRIN_ALANLARI as readonly string[]).includes(alan) &&
              sektorelSablonMetniMi(alan as SablonVitrinAlani, mevcutDraft[alan]))
          ) {
            mevcutDraft[alan] = yeniDeger;
          }
        }

        const { error: taslakGuncellemeHatasi } = await admin
          .from("store_working_drafts")
          .update({
            draft_data: mevcutDraft,
            base_live_version: yeniVersiyon,
            updated_at: nowIso,
          })
          .eq("store_id", temizStoreId);
        if (taslakGuncellemeHatasi) {
          console.error(
            "[vitrinSeoPriz] store_working_drafts guncellemesi basarisiz:",
            hataMesajiniAl(taslakGuncellemeHatasi, "bilinmeyen hata"),
          );
        }
      }
    }
  }

  let makaleSayisi = 0;
  let ilkMakaleSlug: string | null = null;

  if (Array.isArray(cozulen.articles) && cozulen.articles.length > 0) {
    const yirmiDortSaatOnceIso = new Date(
      Date.now() - 24 * 60 * 60 * 1000,
    ).toISOString();
    const { data: sonYazilar } = await admin
      .from("store_articles")
      .select("id")
      .eq("store_slug", storeSlug)
      .gte("created_at", yirmiDortSaatOnceIso);

    let kalanKota = Math.max(
      0,
      GUNLUK_MAKALE_KOTASI - (Array.isArray(sonYazilar) ? sonYazilar.length : 0),
    );
    const islenenMakaleSluglari = new Set<string>();

    for (const hamMakale of cozulen.articles.slice(0, 1)) {
      if (!hamMakale || typeof hamMakale !== "object") continue;
      const m = hamMakale as Record<string, unknown>;
      const title = kelimeSinirindaKirp(tekSatirTemizle(m.title), 60);
      const summary = kelimeSinirindaKirp(tekSatirTemizle(m.summary), 160);
      const targetTopic = tekSatirTemizle(m.target_topic);
      const targetCity = tekSatirTemizle(m.target_city) || ilceAdi;
      const coverSlug = tekSatirTemizle(m.cover_product_slug);
      const hamHtml = typeof m.content_html === "string" ? m.content_html : "";

      if (!title || !summary || !hamHtml) continue;
      if (
        gorunmezYapayZekaIhlaliVarMi(title, izinliIfadeler) ||
        gorunmezYapayZekaIhlaliVarMi(summary, izinliIfadeler) ||
        gorunmezYapayZekaIhlaliVarMi(hamHtml, izinliIfadeler)
      ) {
        continue;
      }

      const temizHtml = makaleHtmlTemizle(
        hamHtml,
        storeSlug,
        gecerliUrunSluglari,
      );
      if (!temizHtml) continue;

      const konuSlug = turkceSeoSlug(targetTopic || title);
      if (!konuSlug) continue;
      const varsayilanMakaleSlug = `rehber-${konuSlug}`
        .slice(0, 80)
        .replace(/-+$/g, "");
      const makaleSlug = ilcedekiMevcutMakaleler.some(
        (makale) => makale.slug === varsayilanMakaleSlug,
      )
        ? `rehber-${storeSlug}-${konuSlug}`.slice(0, 80).replace(/-+$/g, "")
        : varsayilanMakaleSlug;
      if (islenenMakaleSluglari.has(makaleSlug)) continue;
      islenenMakaleSluglari.add(makaleSlug);

      const kapakGorseli =
        (coverSlug ? urunKapakHaritasi.get(coverSlug) : undefined) ??
        varsayilanUrunKapagi;

      const seoGirdi = {
        title,
        summary,
        content: temizHtml,
        topic: targetTopic,
        city: targetCity,
        hasCover: Boolean(kapakGorseli),
      };
      const engeller = blogYayinEngelleri(seoGirdi);
      const analiz = blogSeoAnalizi(seoGirdi);
      if (engeller.length > 0 || analiz.score < BLOG_YAYIN_ESIGI) {
        continue;
      }

      const { data: mevcutMakale } = await admin
        .from("store_articles")
        .select("id, published_at, updated_at")
        .eq("store_slug", storeSlug)
        .eq("slug", makaleSlug)
        .maybeSingle();

      if (mevcutMakale && typeof mevcutMakale === "object") {
        const kayit = mevcutMakale as {
          id: string;
          published_at?: string | null;
          updated_at?: string | null;
        };
        if (esitZamanDamgasiMi(kayit.published_at, kayit.updated_at)) {
          const { error: yaziGuncelleHatasi } = await admin
            .from("store_articles")
            .update({
              title,
              summary,
              content: temizHtml,
              cover_image_url: kapakGorseli,
              article_type: "standard",
              target_topic: targetTopic || null,
              target_city: targetCity || null,
              seo_score: analiz.score,
              seo_errors: engeller,
              status: "published",
              published_at: nowIso,
              updated_at: nowIso,
            })
            .eq("id", kayit.id)
            .eq("store_slug", storeSlug);
          if (yaziGuncelleHatasi) {
            console.error(
              "[vitrinSeoPriz] store_articles guncellemesi basarisiz:",
              hataMesajiniAl(yaziGuncelleHatasi, "bilinmeyen hata"),
            );
          } else {
            makaleSayisi += 1;
            if (!ilkMakaleSlug) ilkMakaleSlug = makaleSlug;
          }
        }
      } else if (kalanKota > 0) {
        const { error: yaziEkleHatasi } = await admin
          .from("store_articles")
          .insert({
            store_slug: storeSlug,
            slug: makaleSlug,
            title,
            summary,
            content: temizHtml,
            cover_image_url: kapakGorseli,
            article_type: "standard",
            target_topic: targetTopic || null,
            target_city: targetCity || null,
            seo_score: analiz.score,
            seo_errors: engeller,
            status: "published",
            published_at: nowIso,
            updated_at: nowIso,
          });
        if (yaziEkleHatasi) {
          console.error(
            "[vitrinSeoPriz] store_articles eklemesi basarisiz:",
            hataMesajiniAl(yaziEkleHatasi, "bilinmeyen hata"),
          );
        } else {
          kalanKota -= 1;
          makaleSayisi += 1;
          if (!ilkMakaleSlug) ilkMakaleSlug = makaleSlug;
        }
      }
    }
  }

  let urunSayisi = 0;
  if (Array.isArray(cozulen.product_seo) && cozulen.product_seo.length > 0) {
    const islenenUrunIdleri = new Set<string>();

    for (const hamSeo of cozulen.product_seo) {
      if (!hamSeo || typeof hamSeo !== "object") continue;
      const kayit = hamSeo as Record<string, unknown>;
      const urunId = tekSatirTemizle(kayit.product_id);
      if (!urunId || islenenUrunIdleri.has(urunId)) continue;
      const hedefUrun = urunHaritasi.get(urunId);
      if (!hedefUrun) continue;
      islenenUrunIdleri.add(urunId);

      const urunAdi = String(hedefUrun.name ?? "");
      const fallbackBaslik = tekSatirTemizle(`${urunAdi} - ${magazaAdi} | Vixrex`).toLocaleLowerCase("tr-TR");
      const fallbackAciklamaBaslangic = tekSatirTemizle(`${magazaAdi} vitrindeki ${urunAdi}`).toLocaleLowerCase("tr-TR");
      const baslikJenerik =
        bosMu(hedefUrun.seo_title) ||
        tekSatirTemizle(hedefUrun.seo_title).toLocaleLowerCase("tr-TR") === fallbackBaslik;
      const aciklamaJenerik =
        bosMu(hedefUrun.seo_description) ||
        jenerikUrunSeoMetniMi(hedefUrun.seo_description, urunAdi) ||
        tekSatirTemizle(hedefUrun.seo_description).toLocaleLowerCase("tr-TR").startsWith(fallbackAciklamaBaslangic);
      const urunPatch: Record<string, unknown> = {};
      if (baslikJenerik) {
        const adayBaslik = tekSatirTemizle(kayit.seo_title);
        if (
          adayBaslik.length >= 30 &&
          adayBaslik.length <= 60 &&
          !gorunmezYapayZekaIhlaliVarMi(adayBaslik, izinliIfadeler)
        ) {
          urunPatch.seo_title = adayBaslik;
        }
      }

      if (aciklamaJenerik) {
        const adayAciklama = tekSatirTemizle(kayit.seo_description);
        if (
          adayAciklama.length >= 80 &&
          adayAciklama.length <= 160 &&
          !gorunmezYapayZekaIhlaliVarMi(adayAciklama, izinliIfadeler)
        ) {
          urunPatch.seo_description = adayAciklama;
        }
      }

      if (Object.keys(urunPatch).length > 0) {
        const { error: urunSeoHatasi } = await admin
          .from("products")
          .update({ ...urunPatch, updated_at: nowIso })
          .eq("id", hedefUrun.id)
          .eq("store_id", temizStoreId);
        if (urunSeoHatasi) {
          console.error(
            "[vitrinSeoPriz] products SEO guncellemesi basarisiz:",
            hataMesajiniAl(urunSeoHatasi, "bilinmeyen hata"),
          );
        } else {
          urunSayisi += 1;
        }
      }
    }
  }

  return {
    magazaAlanlari,
    makaleSayisi,
    urunSayisi,
    taslakDegisiklikleri,
    makaleSlug: ilkMakaleSlug,
  };
}

export async function vitrinYayinSonrasiSeoVeMerchantTetikle(
  secenekler: VitrinYayinSonrasiSecenekleri,
): Promise<VitrinSeoPrizSonucu | null> {
  const storeId = typeof secenekler?.storeId === "string" ? secenekler.storeId.trim() : "";
  const slug = typeof secenekler?.slug === "string" ? secenekler.slug.trim() : "";
  if (!storeId || !slug) return null;

  let admin: SupabaseClient;
  try {
    admin = secenekler.admin ?? getSupabaseAdmin();
  } catch (hata) {
    console.error(
      "[vitrinYayinSonrasiSeoVeMerchantTetikle] admin istemcisi olusturulamadi:",
      maskeliAsistanHatasi(hata),
    );
    return null;
  }

  const { data: magaza, error: magazaHatasi } = await admin
    .from("stores")
    .select(
      "id, is_published, is_demo, created_at, trial_started_at, premium_expires_at, plan_tier, faq_items, district_name",
    )
    .eq("id", storeId)
    .maybeSingle();

  if (magazaHatasi || !magaza) return null;
  const magazaKaydi = magaza as {
    is_published?: unknown;
    is_demo?: unknown;
    created_at?: string | null;
    trial_started_at?: string | null;
    premium_expires_at?: unknown;
    plan_tier?: string | null;
    faq_items?: unknown;
    district_name?: unknown;
  };
  if (magazaKaydi.is_published !== true || magazaKaydi.is_demo === true) {
    return null;
  }

  const paket = cozMagazaPaketDurumu({
    created_at: magazaKaydi.created_at,
    trial_started_at: magazaKaydi.trial_started_at,
    premium_expires_at:
      typeof magazaKaydi.premium_expires_at === "string"
        ? magazaKaydi.premium_expires_at
        : null,
    plan_tier: magazaKaydi.plan_tier,
  });
  if (paket.pasifKartvizit) return null;

  if (
    secenekler.syncFullMerchantCatalog === true &&
    hasGoogleMerchantCredentialsFromEnv()
  ) {
    try {
      await syncStorePublishedCatalogToMerchant(admin, storeId);
    } catch {}
  }

  const premiumAktif = paket.ucretliAktif;

  const izinVarMi = async (
    istemciAnahtari: string,
    maksimum: number,
    pencereSaniye: number,
  ): Promise<boolean> => {
    const { data, error } = await admin.rpc("consume_assistant_request", {
      p_client_key: istemciAnahtari,
      p_max_requests: maksimum,
      p_window_seconds: pencereSaniye,
    });
    if (error) {
      console.error(
        "[vitrinSeoPriz] kota RPC hatasi:",
        hataMesajiniAl(error, "bilinmeyen hata"),
      );
      return false;
    }
    const sonuc = Array.isArray(data) ? data[0] : data;
    if (!sonuc || typeof sonuc !== "object") return false;
    const izinDegeri = (sonuc as { allowed?: unknown }).allowed;
    return typeof izinDegeri === "boolean" && izinDegeri === true;
  };

  if (!premiumAktif) {
    const faqDizi = sssDizisiniCoz(magazaKaydi.faq_items);
    const otoSssVar = Array.isArray(faqDizi) && faqDizi.some((oge) => {
      if (!oge || typeof oge !== "object") return false;
      const id = (oge as { id?: unknown }).id;
      return typeof id === "string" && id.startsWith("oto-sss-");
    });
    if (otoSssVar) return null;
  }

  const kotaKontrolu = async (): Promise<boolean> => {
    if (!premiumAktif) {
      return izinVarMi(`vitrin_seo_oto_ucretsiz_ilk:${storeId}`, 1, 86_400);
    }
    const gunlukIzin = await izinVarMi(
      `vitrin_seo_oto_gunluk:${storeId}`,
      1,
      86_400,
    );
    if (!gunlukIzin) return false;
    return izinVarMi(
      `vitrin_seo_oto_30gun:${storeId}`,
      paket.kotalar.seoYenileme,
      2_592_000,
    );
  };

  const sonuc = await vitrinGoogleSeoPriziniCalistir(admin, storeId, {
    fetcher: secenekler.fetcher,
    beklemeMs: secenekler.beklemeMs,
    kotaKontrolu,
  });
  if (!sonuc) return null;

  const ilceSlug = turkceSeoSlug(
    typeof magazaKaydi.district_name === "string"
      ? magazaKaydi.district_name.trim()
      : "",
  );

  let markaSluglari: string[] = [];
  try {
    const { data: yayinliUrunler } = await admin
      .from("products")
      .select("id, slug, name, brand, source_type, fatura_kanit")
      .eq("store_id", storeId)
      .eq("is_active", true)
      .eq("is_visible", true);
    if (Array.isArray(yayinliUrunler)) {
      markaSluglari = vitrinMarkaRafiniCikar(
        yayinliUrunler
          .map((u) => {
            const kayit = u as Record<string, unknown>;
            return {
              id: String(kayit.id || ""),
              slug: String(kayit.slug || "").trim(),
              name: String(kayit.name || "").trim(),
              brand: typeof kayit.brand === "string" ? kayit.brand.trim() : null,
              source_type: typeof kayit.source_type === "string" ? kayit.source_type.trim() : null,
              fatura_kanit: kayit.fatura_kanit ?? null,
            };
          })
          .filter((u) => u.slug.length > 0 && u.name.length > 0),
      ).map((raf) => raf.markaSlug);
    }
  } catch (markaHatasi) {
    console.warn("[vitrinSeoPriz] marka rafi okunamadi:", maskeliAsistanHatasi(markaHatasi));
  }

  vitrinOnbelleginiYenile(slug);
  try {
    revalidatePath(`/v/${slug}`);
    revalidatePath(`/v/${slug}/hakkimizda`);
    revalidatePath(`/v/${slug}/sss`);
    revalidatePath(`/v/${slug}/yazilar`);
    if (sonuc.makaleSlug) {
      revalidatePath(`/v/${slug}/yazilar/${sonuc.makaleSlug}`);
    }
    if (ilceSlug) {
      revalidatePath(`/kesfet/yerel/${ilceSlug}`);
      for (const mSlug of markaSluglari) {
        revalidatePath(`/kesfet/yerel/${ilceSlug}/${mSlug}`);
      }
    }
    for (const mSlug of markaSluglari) {
      revalidatePath(`/kesfet/yerel/marka/${mSlug}`);
    }
    revalidatePath("/sitemap.xml");
    revalidatePath("/sitemap-yerel.xml");
    revalidatePath("/llms.txt");
    revalidatePath("/llms-full.txt");
    revalidatePath("/feeds/merchant.xml");
    revalidatePath("/feeds/products.json");
  } catch (onbellekHatasi) {
    console.warn("[vitrinSeoPriz] yol yenileme uyarisi:", maskeliAsistanHatasi(onbellekHatasi));
  }
  kesfetOnbelleginiYenile();
  const indexNowUrls = [
    `/v/${slug}`,
    `/v/${slug}/hakkimizda`,
    `/v/${slug}/sss`,
    `/v/${slug}/yazilar`,
    ...(ilceSlug ? [`/kesfet/yerel/${ilceSlug}`] : []),
    ...markaSluglari.map((mSlug) => `/kesfet/yerel/marka/${mSlug}`),
    ...(ilceSlug ? markaSluglari.map((mSlug) => `/kesfet/yerel/${ilceSlug}/${mSlug}`) : []),
    "/llms.txt",
    "/llms-full.txt",
    "/sitemap.xml",
    "/sitemap-yerel.xml",
    "/feeds/merchant.xml",
    "/feeds/products.json",
  ];
  if (sonuc.makaleSlug) {
    indexNowUrls.push(`/v/${slug}/yazilar/${sonuc.makaleSlug}`);
  }
  try {
    await notifyIndexNowUrls(indexNowUrls);
  } catch {}

  return sonuc;
}

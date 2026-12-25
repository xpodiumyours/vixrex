import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { buildSiteUrl } from "@/lib/siteUrl";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { kural32GizliMetinMi, kural32TemizKonumMetni } from "@/lib/productCardPresentation";
import { kural32MetinTemizle } from "@/lib/kural32Metin";
import { asistanGirdisiniKural32Temizle } from "@/lib/vixrexAsistanPriz";
import { getProductImages, isLikelyUiScreenshotUrl } from "@/lib/products";
import { yayindakiYazilar } from "@/data/blogYazilari";
import { sayfaliOku } from "@/lib/sayfaliSupabaseOkuma";
import { cozMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";

export const revalidate = 3600;

const MAGAZA_PARCA_BOYUTU = 200;
const URUN_SAYFA_BOYUTU = 1000;
const MAKS_URUN_SAYISI = 50000;
const MAKS_KATALOG_URUNU = 2500;
const MAKS_GORSEL_SAYISI = 3;

interface StoreRow {
  id: string;
  slug: string | null;
  name: string | null;
  description: string | null;
  kategori: string | null;
  business_type: string | null;
  province_name: string | null;
  district_name: string | null;
  neighborhood_name: string | null;
  address: string | null;
  is_demo: boolean | null;
  updated_at: string | null;
  created_at?: string | null;
  premium_expires_at?: string | null;
  plan_tier?: string | null;
  trial_started_at?: string | null;
}

interface ProductRow {
  id: string;
  store_id: string;
  slug: string | null;
  name: string | null;
  brand: string | null;
  price_amount: number | null;
  currency: string | null;
  stock_status: string | null;
  stock_quantity: number | null;
  image_urls: unknown;
  variants: unknown;
  category_id: string | null;
  source_type?: string | null;
  fatura_kanit?: unknown;
  updated_at: string | null;
  is_active: boolean | null;
  is_visible: boolean | null;
}

interface CategoryRow {
  id: string;
  name: string | null;
}

interface YerelStokKaydi {
  ilceSlug: string;
  markaSlug: string;
  ilceAdi: string;
  ilAdi: string;
  markaAdi: string;
  storeIds: Set<string>;
  urunSayisi: number;
}

function magazaPaketiBelirliMi(store: StoreRow): boolean {
  return store.premium_expires_at !== undefined || store.plan_tier !== undefined;
}

function magazaPasifKartvizitMi(store: StoreRow): boolean {
  return magazaPaketiBelirliMi(store) && cozMagazaPaketDurumu(store).pasifKartvizit;
}

function magazaTamGeoDizineUygunMu(store: StoreRow): boolean {
  if (!magazaPaketiBelirliMi(store)) return true;
  return cozMagazaPaketDurumu(store).kotalar.tamGeoDizin;
}

function temizKonum(deger: string | null | undefined): string {
  const temiz = kural32TemizKonumMetni(deger);
  if (!temiz) return "";
  return temizMetin(temiz);
}

function temizMetin(deger: string | null | undefined): string {
  const ham = String(deger || "").replace(/\s+/g, " ").trim();
  if (!ham) return "";
  const maskeli = asistanGirdisiniKural32Temizle(ham).replace(
    /\[(?:IBAN|VERGI_NO|ETTN|FATURA_NO|TICARI_SIR)\]/g,
    "",
  );
  const piiTemiz = kural32MetinTemizle(maskeli)
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "")
    .replace(/(?:\+?90[\s.-]*)?(?:\(\s*0?\d{3}\s*\)|0?\d{3})[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!piiTemiz || kural32GizliMetinMi(piiTemiz)) return "";
  return piiTemiz;
}

function platformOzetiSatirlari(): string[] {
  const blogSatirlari = yayindakiYazilar().map((yazi) => {
    const baslik = temizMetin(yazi.baslik);
    const slug = String(yazi.slug || "").trim();
    if (!baslik || !slug) return "";
    return `- [${baslik}](${buildSiteUrl(`/blog/${slug}`)})`;
  }).filter(Boolean);

  return [
    "# Vixrex — Genişletilmiş Platform ve Yerel Stok Rehberi",
    "",
    "## Platform Özeti",
    "",
    `Vixrex (${buildSiteUrl("/")}), Türkiye'deki fiziksel perakende mağazalarının (Giyim, Butik, Gıda, Kozmetik, Dekorasyon, Elektronik, Kırtasiye) ürün vitrinlerini, güncel stoklarını, açık adreslerini ve WhatsApp iletişimini tek bağlantıda yayınlayan dijital vitrin platformudur.`,
    "Üretici faturasındaki ürünler resmî katalog fotoğraflarıyla bayinin vitrininde yayınlanır; vitrinde Resmî Marka Rafı ve İlçe × Marka yerel satış noktası sayfaları oluşur. Müşteriler ürünleri mahallesindeki fiziksel mağazada yerinde inceleyip teslim alabilir veya Rafta Gör → WhatsApp / Yol Tarifi ile mağaza içi alışverişe gelebilir.",
    "Platform perakende satıştan komisyon almaz. Toptancı unvanı, VKN, IBAN, fatura numarası, iskonto ve vade gibi ticari sırlar yayınlanmaz; birim alış fiyatı yalnız işletme sahibinin özel yönetim ekranında kâr hesabı için tutulur ve herkese açık vitrin ile veri beslemelerinde asla yer almaz.",
    "",
    "### Temel Bağlantılar",
    "",
    `- [Keşfet](${buildSiteUrl("/kesfet")}): Yayındaki tüm fiziksel mağaza vitrinleri`,
    `- [Yardım](${buildSiteUrl("/yardim")}): Kurulum ve kullanım rehberi`,
    `- [Kurumsal Blog](${buildSiteUrl("/blog")}): İşletmeler için pratik rehberler`,
    `- [Ürün Beslemesi (JSON)](${buildSiteUrl("/feeds/products.json")}): Yapay zeka ve katalog sistemleri için canlı ürün beslemesi`,
    `- [Merchant Ürün Beslemesi (XML)](${buildSiteUrl("/feeds/merchant.xml")}): Google Merchant uyumlu canlı ürün beslemesi`,
    `- [Yerel Site Haritası](${buildSiteUrl("/sitemap-yerel.xml")}): İlçe ve marka bazlı yerel stok sayfaları dizini`,
    `- [Ana Site Haritası](${buildSiteUrl("/sitemap.xml")}): Tüm mağaza, ürün ve yazı bağlantıları`,
    "",
    "## Kurumsal Blog Rehberleri",
    "",
    ...(blogSatirlari.length > 0 ? blogSatirlari : ["- Henüz yayınlanmış rehber bulunmuyor."]),
  ];
}

function gecerliGorseller(imageUrls: unknown): string[] {
  const adaylar = getProductImages({ name: "", imageUrls: Array.isArray(imageUrls) ? imageUrls as string[] : undefined, imagePath: typeof imageUrls === "string" ? imageUrls : undefined });
  const sonuc: string[] = [];
  for (const aday of adaylar) {
    const url = String(aday || "").trim();
    if (!url) continue;
    if (isLikelyUiScreenshotUrl(url)) continue;
    if (!/^https?:\/\//i.test(url)) continue;
    if (kural32GizliMetinMi(url)) continue;
    sonuc.push(url);
    if (sonuc.length >= MAKS_GORSEL_SAYISI) break;
  }
  return sonuc;
}

function perakendeFiyatMetni(priceAmount: number | null | undefined, currency: string | null | undefined): string {
  const fiyat = typeof priceAmount === "number" && Number.isFinite(priceAmount) ? priceAmount : null;
  if (fiyat === null || fiyat <= 0) return "";
  const paraBirimi = String(currency || "TRY").trim().toUpperCase() || "TRY";
  if (paraBirimi !== "TRY" && paraBirimi !== "TL") return "";
  const sayi = Number.isInteger(fiyat) ? String(fiyat) : fiyat.toFixed(2).replace(/\.?0+$/, "");
  return `${sayi} TL`;
}

function stokDurumuMetni(stockStatus: string | null | undefined, stockQuantity: number | null | undefined): string {
  if (typeof stockQuantity === "number" && Number.isFinite(stockQuantity)) {
    return stockQuantity <= 0 ? "Stokta yok" : "Stokta / rafta ayırtılabilir";
  }
  const durum = String(stockStatus || "").trim().toLocaleLowerCase("tr-TR");
  if (!durum) return "Mağazadan stok teyidi alın";
  const yok = ["tükendi", "tukendi", "stokta yok", "mevcut değil", "mevcut degil", "out_of_stock", "out of stock", "unavailable", "siparişle", "siparisle", "ön sipariş", "on siparis"];
  if (yok.some((token) => durum.includes(token))) return "Stokta yok";
  const varMi = ["in_stock", "in stock", "stokta", "mevcut", "var", "rafta", "available", "hazır", "hazir"];
  if (varMi.some((token) => durum.includes(token))) return "Stokta / rafta ayırtılabilir";
  return "Mağazadan stok teyidi alın";
}

function varyantMetni(variants: unknown): string {
  if (!Array.isArray(variants)) return "";
  const parcalar: string[] = [];
  for (const ham of variants) {
    if (!ham || typeof ham !== "object" || Array.isArray(ham)) continue;
    const kayit = ham as Record<string, unknown>;
    const options = kayit.options && typeof kayit.options === "object" && !Array.isArray(kayit.options)
      ? kayit.options as Record<string, unknown>
      : null;
    const adaylar = [
      options?.size,
      options?.beden,
      options?.numara,
      options?.renk,
      kayit.size,
      kayit.beden,
      kayit.name,
      kayit.label,
      kayit.value,
    ];
    for (const aday of adaylar) {
      const temiz = temizMetin(typeof aday === "string" || typeof aday === "number" ? String(aday) : "");
      if (!temiz) continue;
      const kucuk = temiz.toLocaleLowerCase("tr-TR");
      if (parcalar.some((p) => p.toLocaleLowerCase("tr-TR") === kucuk)) continue;
      parcalar.push(temiz);
      if (parcalar.length >= 8) return parcalar.join(", ");
    }
  }
  return parcalar.join(", ");
}

function guncelZamanDegeri(deger: string | null | undefined): number {
  if (!deger) return 0;
  const ms = Date.parse(deger);
  return Number.isFinite(ms) ? ms : 0;
}

async function _getLlmsFullData(): Promise<{
  stores: StoreRow[];
  products: ProductRow[];
  categories: CategoryRow[];
}> {
  const supabaseAdmin = getSupabaseAdmin();
  const storeRows = await sayfaliOku<StoreRow>(
    (from, to) =>
      supabaseAdmin
        .from("stores")
        .select(
          "id, slug, name, description, kategori, business_type, province_name, district_name, neighborhood_name, address, is_demo, updated_at, created_at, premium_expires_at, plan_tier, trial_started_at",
        )
        .eq("is_published", true)
        .eq("is_demo", false)
        .range(from, to),
    { hataEtiketi: "llms-full stores" },
  );

  const gecerliMagazalar = storeRows.filter(
    (s) =>
      s.is_demo !== true &&
      !isTestOrDenemeStore(s) &&
      !magazaPasifKartvizitMi(s) &&
      Boolean((s.slug || "").trim()),
  );
  if (gecerliMagazalar.length === 0) {
    return { stores: [], products: [], categories: [] };
  }

  const magazaIdleri = gecerliMagazalar
    .filter(magazaTamGeoDizineUygunMu)
    .map((s) => s.id);
  const allProducts: ProductRow[] = [];

  for (let i = 0; i < magazaIdleri.length; i += MAGAZA_PARCA_BOYUTU) {
    const magazaIdleriParca = magazaIdleri.slice(i, i + MAGAZA_PARCA_BOYUTU);
    const satirlar = await sayfaliOku<ProductRow>(
      (from, to) =>
        supabaseAdmin
          .from("products")
          .select("id, store_id, slug, name, brand, price_amount, currency, stock_status, stock_quantity, image_urls, variants, category_id, source_type, fatura_kanit, updated_at, is_active, is_visible")
          .in("store_id", magazaIdleriParca)
          .eq("is_active", true)
          .eq("is_visible", true)
          .range(from, to),
      {
        sayfaBoyutu: URUN_SAYFA_BOYUTU,
        ustSinir: MAKS_URUN_SAYISI,
        hataEtiketi: "llms-full products",
      },
    );
    allProducts.push(...satirlar);
    if (allProducts.length >= MAKS_URUN_SAYISI) break;
  }

  const kategoriIdleri = Array.from(new Set(allProducts.map((p) => String(p.category_id || "").trim()).filter(Boolean)));
  let categories: CategoryRow[] = [];
  if (kategoriIdleri.length > 0) {
    for (let i = 0; i < kategoriIdleri.length; i += MAGAZA_PARCA_BOYUTU) {
      const parca = kategoriIdleri.slice(i, i + MAGAZA_PARCA_BOYUTU);
      const { data: kategoriSatirlari, error: kategoriError } = await supabaseAdmin
        .from("product_categories")
        .select("id, name")
        .in("id", parca);
      if (kategoriError) {
        throw new Error(`llms-full categories query failed: ${kategoriError.message}`);
      }
      categories = categories.concat((kategoriSatirlari || []) as CategoryRow[]);
    }
  }

  return {
    stores: gecerliMagazalar,
    products: allProducts,
    categories,
  };
}

const getLlmsFullData = () =>
  unstable_cache(_getLlmsFullData, ["llms-full"], {
    tags: ["llms-full", "sitemap", "kesfet"],
    revalidate: 3600,
  })();

function llmsFullMarkdownOlustur(stores: StoreRow[], products: ProductRow[], categories: CategoryRow[]): string {
  const gecerliMagazalar = stores.filter(
    (s) =>
      s.is_demo !== true &&
      !isTestOrDenemeStore(s) &&
      !magazaPasifKartvizitMi(s) &&
      Boolean((s.slug || "").trim()),
  );

  const tamGeoIzni = new Map<string, boolean>();
  for (const store of gecerliMagazalar) {
    tamGeoIzni.set(store.id, magazaTamGeoDizineUygunMu(store));
  }

  const kategoriAdlari = new Map<string, string>();
  for (const kategori of categories) {
    const id = String(kategori.id || "").trim();
    const ad = temizMetin(kategori.name);
    if (id && ad) kategoriAdlari.set(id, ad);
  }

  const urunlerByStore = new Map<string, ProductRow[]>();
  for (const product of products) {
    const storeId = String(product.store_id || "").trim();
    if (!storeId) continue;
    if (tamGeoIzni.get(storeId) === false) continue;
    if (product.is_active === false || product.is_visible === false) continue;
    const liste = urunlerByStore.get(storeId) || [];
    liste.push(product);
    urunlerByStore.set(storeId, liste);
  }

  const yerelStokHaritasi = new Map<string, YerelStokKaydi>();
  const magazaSatirlari: string[] = [];
  const katalogSatirlari: string[] = [];

  const katalogAdaylari: Array<{ store: StoreRow; product: ProductRow; gorseller: string[]; fiyat: string }> = [];

  for (const store of gecerliMagazalar) {
    const slug = (store.slug || "").trim();
    const ad = temizMetin(store.name) || "Mağaza";
    const aciklama = temizMetin(store.description);
    const kategori = temizMetin(store.kategori || store.business_type);
    const ilce = temizKonum(store.district_name);
    const il = temizKonum(store.province_name);
    const mahalle = temizKonum(store.neighborhood_name);
    const adres = temizKonum(store.address);

    const storeProducts = urunlerByStore.get(store.id) || [];
    const normalizedForShelf = storeProducts
      .filter((p) => Boolean(String(p.slug || "").trim()))
      .map((p) => ({
        id: p.id,
        slug: String(p.slug || "").trim(),
        name: temizMetin(p.name) || "Ürün",
        brand: temizMetin(p.brand),
        source_type: p.source_type ?? null,
        fatura_kanit: p.fatura_kanit ?? null,
      }));

    const markaRafi = vitrinMarkaRafiniCikar(normalizedForShelf);
    const ilceSlug = ilce ? turkceSeoSlug(ilce) : "";

    if (ilceSlug && markaRafi.length > 0) {
      for (const markaOgesi of markaRafi) {
        const markaAdi = temizMetin(markaOgesi.marka);
        const markaSlug = turkceSeoSlug(markaAdi);
        if (!markaAdi || !markaSlug) continue;
        const key = `${ilceSlug}/${markaSlug}`;
        const mevcut = yerelStokHaritasi.get(key);
        if (mevcut) {
          mevcut.storeIds.add(store.id);
          mevcut.urunSayisi += markaOgesi.urunSayisi;
        } else {
          yerelStokHaritasi.set(key, {
            ilceSlug,
            markaSlug,
            ilceAdi: ilce,
            ilAdi: il,
            markaAdi,
            storeIds: new Set([store.id]),
            urunSayisi: markaOgesi.urunSayisi,
          });
        }
      }
    }

    const konumMetni = [ilce, il].filter(Boolean).join(", ");
    const acikAdresParcalari = [mahalle, adres, ilce, il].filter(Boolean);
    const acikAdres = acikAdresParcalari.filter(
      (parca, idx) => idx === 0 || parca !== acikAdresParcalari[idx - 1],
    ).join(", ");
    const baslicaMarkalar = markaRafi
      .slice(0, 8)
      .map((m) => temizMetin(m.marka))
      .filter(Boolean);

    const detaylar: string[] = [];
    if (konumMetni) detaylar.push(`Konum: ${konumMetni}`);
    if (acikAdres) detaylar.push(`Adres: ${acikAdres}`);
    if (kategori) detaylar.push(`Kategori: ${kategori}`);
    if (tamGeoIzni.get(store.id) !== false) {
      detaylar.push(`Aktif ürün: ${storeProducts.length}`);
    }
    if (baslicaMarkalar.length > 0) {
      detaylar.push(`Başlıca markalar: ${baslicaMarkalar.join(", ")}`);
    }
    if (aciklama) detaylar.push(`Açıklama: ${aciklama}`);

    magazaSatirlari.push(`- [${ad}](${buildSiteUrl(`/v/${slug}`)}) — ${detaylar.join(" | ")}`);

    for (const product of storeProducts) {
      const urunSlug = String(product.slug || "").trim();
      const urunAdi = temizMetin(product.name);
      if (!urunSlug || !urunAdi) continue;
      const gorseller = gecerliGorseller(product.image_urls);
      if (gorseller.length === 0) continue;
      const fiyat = perakendeFiyatMetni(product.price_amount, product.currency);
      if (!fiyat) continue;
      katalogAdaylari.push({ store, product, gorseller, fiyat });
    }
  }

  katalogAdaylari.sort((a, b) => {
    const fark = guncelZamanDegeri(b.product.updated_at) - guncelZamanDegeri(a.product.updated_at);
    if (fark !== 0) return fark;
    return String(a.product.name || "").localeCompare(String(b.product.name || ""), "tr");
  });

  const secilenKatalog = katalogAdaylari.slice(0, MAKS_KATALOG_URUNU);
  const secilenStoreIds = new Set<string>();
  for (const kayit of secilenKatalog) secilenStoreIds.add(kayit.store.id);

  for (const store of gecerliMagazalar) {
    if (!secilenStoreIds.has(store.id)) continue;
    const storeSlug = String(store.slug || "").trim();
    const magazaAdi = temizMetin(store.name) || "Mağaza";
    const ilce = temizKonum(store.district_name);
    const il = temizKonum(store.province_name);
    const mahalle = temizKonum(store.neighborhood_name);
    const adres = temizKonum(store.address);
    const konum = [ilce, il].filter(Boolean).join(" / ");
    const acikAdresParcalari = [mahalle, adres, ilce, il].filter(Boolean);
    const acikAdres = acikAdresParcalari.filter((parca, idx) => idx === 0 || parca !== acikAdresParcalari[idx - 1]).join(", ");
    const magazaKonum = [magazaAdi, konum ? `(${konum})` : "", acikAdres ? `- ${acikAdres}` : ""].filter(Boolean).join(" ");

    katalogSatirlari.push(`### ${magazaKonum}`);
    katalogSatirlari.push("");

    const storeUrunleri = secilenKatalog.filter((k) => k.store.id === store.id);
    for (const kayit of storeUrunleri) {
      const urunAdi = temizMetin(kayit.product.name) || "Ürün";
      const marka = temizMetin(kayit.product.brand) || "-";
      const kategoriAdi = temizMetin(kategoriAdlari.get(String(kayit.product.category_id || "").trim()) || "") || "-";
      const stok = stokDurumuMetni(kayit.product.stock_status, kayit.product.stock_quantity);
      const varyantlar = varyantMetni(kayit.product.variants) || "-";
      const urunSlug = String(kayit.product.slug || "").trim();
      const urunLinki = buildSiteUrl(`/v/${storeSlug}/urun/${urunSlug}`);
      const gorsel = kayit.gorseller.join(" | ");
      katalogSatirlari.push(`- ${urunAdi} | Marka: ${marka} | Kategori: ${kategoriAdi} | Perakende Satış Fiyatı: ${kayit.fiyat} | Stok / Rafta Gör → WhatsApp / Yol Tarifi Durumu: ${stok} | Beden/Varyantlar: ${varyantlar} | Mağaza: ${magazaKonum} | Ürün Bağlantısı: ${urunLinki} | Ürün Görseli: ${gorsel}`);
    }
    katalogSatirlari.push("");
  }

  const yerelSatirlar = Array.from(yerelStokHaritasi.values())
    .sort((a, b) => b.urunSayisi - a.urunSayisi)
    .map((kayit) => {
      const konum = kayit.ilAdi ? `${kayit.ilceAdi}, ${kayit.ilAdi}` : kayit.ilceAdi;
      const url = buildSiteUrl(
        `/kesfet/yerel/${encodeURIComponent(kayit.ilceSlug)}/${encodeURIComponent(kayit.markaSlug)}`,
      );
      return `- [${kayit.ilceAdi} ${kayit.markaAdi}](${url}) — ${konum} | ${kayit.storeIds.size} mağaza, ${kayit.urunSayisi} aktif ürün`;
    });

  const bolumler = [
    ...platformOzetiSatirlari(),
    "",
    "## Mağaza Bazlı Ürün Kataloğu",
    "",
    ...(katalogSatirlari.length > 0
      ? katalogSatirlari
      : ["- Henüz yayınlanmış, görselli ve geçerli fiyatlı ürün bulunmuyor."]),
    "## İlçe ve Marka Bazlı Yerel Stok Sayfaları",
    "",
    ...(yerelSatirlar.length > 0
      ? yerelSatirlar
      : ["- Henüz yayınlanmış ilçe ve marka yerel stok sayfası bulunmuyor."]),
    "",
    "## Yayındaki Doğrulanmış Fiziksel Mağazalar",
    "",
    ...(magazaSatirlari.length > 0
      ? magazaSatirlari
      : ["- Henüz yayınlanmış fiziksel mağaza bulunmuyor."]),
    "",
  ];

  return bolumler.join("\n");
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    const statik = [
      ...platformOzetiSatirlari(),
      "",
      "## Mağaza Bazlı Ürün Kataloğu",
      "",
      `- [Keşfet](${buildSiteUrl("/kesfet")}) üzerinden mağaza ve ürünlere ulaşabilirsiniz.`,
      "",
      "## İlçe ve Marka Bazlı Yerel Stok Sayfaları",
      "",
      `- [Keşfet](${buildSiteUrl("/kesfet")}) üzerinden yerel mağazalara ulaşabilirsiniz.`,
      "",
    ].join("\n");

    return new NextResponse(statik, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  try {
    const { stores, products, categories } = await getLlmsFullData();
    const icerik = llmsFullMarkdownOlustur(stores, products, categories);

    return new NextResponse(icerik, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    console.error("[llms-full] generation failed:", error);
    return new NextResponse("Geçici olarak kullanılamıyor.", {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Retry-After": "300",
        "Cache-Control": "no-store",
      },
    });
  }
}

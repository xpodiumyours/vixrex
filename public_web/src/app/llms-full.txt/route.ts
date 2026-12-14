import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { buildSiteUrl } from "@/lib/siteUrl";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { kural32GizliMetinMi, kural32TemizKonumMetni } from "@/lib/productCardPresentation";
import { kural32MetinTemizle } from "@/lib/kural32Metin";
import { asistanGirdisiniKural32Temizle } from "@/lib/vixrexAsistanPriz";

export const revalidate = 3600;

const MAGAZA_PARCA_BOYUTU = 200;
const URUN_SAYFA_BOYUTU = 1000;
const MAKS_URUN_SAYFASI = 10;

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
}

interface ProductRow {
  id: string;
  store_id: string;
  slug: string | null;
  name: string | null;
  brand: string | null;
  source_type: string | null;
  fatura_kanit: unknown;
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
  return [
    "# Vixrex — Genişletilmiş Platform ve Yerel Stok Rehberi",
    "",
    "## Platform Özeti",
    "",
    `Vixrex (${buildSiteUrl("/")}), Türkiye'deki fiziksel esnaf ve işletmelerin mağaza vitrinlerini, güncel ürün stoklarını, açık adreslerini ve WhatsApp iletişimini tek bağlantıda yayınladığı dijital vitrin platformudur.`,
    "Müşteriler ürünleri mahallesindeki fiziksel mağazada yerinde inceleyip teslim alabilir veya mağaza sayfasından 2 saatliğine rafta ayırtabilir.",
    "Platform perakende satıştan komisyon almaz; alış fiyatı, VKN, TCKN, IBAN ve ETTN gibi ticari sırlar kesinlikle yayınlanmaz.",
    "",
    "### Temel Bağlantılar",
    "",
    `- [Keşfet](${buildSiteUrl("/kesfet")}): Yayındaki tüm fiziksel mağaza vitrinleri`,
    `- [Üretici Pilot](${buildSiteUrl("/uretici-pilot")}): Üretici ve marka sahipleri için 90 günlük bedelsiz pilot ve KVKK k-anonim saha özeti`,
    `- [Yerel Site Haritası](${buildSiteUrl("/sitemap-yerel.xml")}): İlçe ve marka bazlı yerel stok sayfaları dizini`,
    `- [Ana Site Haritası](${buildSiteUrl("/sitemap.xml")}): Tüm mağaza, ürün ve yazı bağlantıları`,
  ];
}

async function _getLlmsFullData(): Promise<{
  stores: StoreRow[];
  products: ProductRow[];
}> {
  const { data: stores, error: storeError } = await supabase
    .from("stores")
    .select(
      "id, slug, name, description, kategori, business_type, province_name, district_name, neighborhood_name, address, is_demo, updated_at",
    )
    .eq("is_published", true)
    .eq("is_demo", false)
    .limit(500);

  if (storeError) {
    throw new Error(`llms-full stores query failed: ${storeError.message}`);
  }

  const gecerliMagazalar = ((stores || []) as StoreRow[]).filter(
    (s) => s.is_demo !== true && !isTestOrDenemeStore(s) && Boolean((s.slug || "").trim()),
  );
  if (gecerliMagazalar.length === 0) {
    return { stores: [], products: [] };
  }

  const magazaIdleri = gecerliMagazalar.map((s) => s.id);
  const allProducts: ProductRow[] = [];

  for (let i = 0; i < magazaIdleri.length; i += MAGAZA_PARCA_BOYUTU) {
    const magazaIdleriParca = magazaIdleri.slice(i, i + MAGAZA_PARCA_BOYUTU);
    for (let sayfa = 0; sayfa < MAKS_URUN_SAYFASI; sayfa += 1) {
      const offset = sayfa * URUN_SAYFA_BOYUTU;
      const { data: productPage, error: productError } = await supabase
        .from("products")
        .select("id, store_id, slug, name, brand, source_type, fatura_kanit")
        .in("store_id", magazaIdleriParca)
        .eq("is_active", true)
        .eq("is_visible", true)
        .range(offset, offset + URUN_SAYFA_BOYUTU - 1);

      if (productError) {
        throw new Error(`llms-full products query failed: ${productError.message}`);
      }

      const satirlar = (productPage || []) as ProductRow[];
      allProducts.push(...satirlar);
      if (satirlar.length < URUN_SAYFA_BOYUTU) {
        break;
      }
    }
  }

  return {
    stores: gecerliMagazalar,
    products: allProducts,
  };
}

const getLlmsFullData = () =>
  unstable_cache(_getLlmsFullData, ["llms-full"], {
    tags: ["llms-full", "sitemap", "kesfet"],
    revalidate: 3600,
  })();

function llmsFullMarkdownOlustur(stores: StoreRow[], products: ProductRow[]): string {
  const gecerliMagazalar = stores.filter(
    (s) => s.is_demo !== true && !isTestOrDenemeStore(s) && Boolean((s.slug || "").trim()),
  );

  const urunlerByStore = new Map<string, ProductRow[]>();
  for (const product of products) {
    const storeId = String(product.store_id || "").trim();
    if (!storeId) continue;
    const liste = urunlerByStore.get(storeId) || [];
    liste.push(product);
    urunlerByStore.set(storeId, liste);
  }

  const yerelStokHaritasi = new Map<string, YerelStokKaydi>();
  const magazaSatirlari: string[] = [];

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
        source_type: p.source_type,
        fatura_kanit: p.fatura_kanit,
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
    detaylar.push(`Aktif ürün: ${storeProducts.length}`);
    if (baslicaMarkalar.length > 0) {
      detaylar.push(`Başlıca markalar: ${baslicaMarkalar.join(", ")}`);
    }
    if (aciklama) detaylar.push(`Açıklama: ${aciklama}`);

    magazaSatirlari.push(`- [${ad}](${buildSiteUrl(`/v/${slug}`)}) — ${detaylar.join(" | ")}`);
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
    const { stores, products } = await getLlmsFullData();
    const icerik = llmsFullMarkdownOlustur(stores, products);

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

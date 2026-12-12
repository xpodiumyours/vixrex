import type { SupabaseClient } from "@supabase/supabase-js";
import {
  BLOG_BASLIK_EN_AZ,
  BLOG_BASLIK_EN_FAZLA,
  BLOG_OZET_EN_AZ,
  BLOG_OZET_EN_FAZLA,
  blogKelimeSayisi,
  blogSeoAnalizi,
  blogYayinEngelleri,
} from "@/lib/blogSeo";
import { formatTodayLine } from "@/lib/workingHours";

export interface MarkaRafiOgesi {
  marka: string;
  markaSlug: string;
  urunSayisi: number;
  ornekUrunSlug: string;
  ornekUrunAdi: string;
}

export interface YerelSssOgesi {
  question: string;
  answer: string;
}

interface StoreRowForSeo {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  corporate_bio: string | null;
  about_kicker: string | null;
  about_title: string | null;
  faq_items: unknown;
  working_hours: unknown;
  neighborhood_name: string | null;
  district_name: string | null;
  province_name: string | null;
  address: string | null;
  kategori: string | null;
  is_published: boolean | null;
  is_demo: boolean | null;
}

interface ProductRowForSeo {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  description: string | null;
  category_id: string | null;
  source_type: string | null;
  fatura_kanit: unknown;
  image_urls: unknown;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string | null;
}

export function turkceSeoSlug(deger: string): string {
  return String(deger || "")
    .trim()
    .replace(/\u0130/g, "i").replace(/I/g, "i").replace(/\u011e/g, "g").replace(/\u00dc/g, "u").replace(/\u015e/g, "s").replace(/\u00d6/g, "o").replace(/\u00c7/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function bosMetin(deger: unknown): boolean {
  return typeof deger !== "string" || deger.trim().length === 0;
}

function boslukTemizle(metin: string): string {
  return String(metin || "").replace(/\s+/g, " ").trim();
}

function kelimeSinirindaKisalt(metin: string, enFazla: number): string {
  const temiz = boslukTemizle(metin);
  if (temiz.length <= enFazla) return temiz;
  const kesit = temiz.slice(0, enFazla + 1);
  const sonBosluk = kesit.lastIndexOf(" ");
  const ham = sonBosluk >= Math.floor(enFazla * 0.4) ? kesit.slice(0, sonBosluk) : temiz.slice(0, enFazla);
  return ham.replace(/[,;:\-–—\s]+$/g, "").trim();
}

function araliktaMetinOlustur(
  adaylar: string[],
  yedekEkler: string[],
  enAz: number,
  enFazla: number,
): string {
  for (const hamAday of adaylar) {
    const aday = boslukTemizle(hamAday);
    if (!aday) continue;
    if (aday.length >= enAz && aday.length <= enFazla) {
      return aday;
    }
    if (aday.length > enFazla) {
      const kisaltilmis = kelimeSinirindaKisalt(aday, enFazla);
      if (kisaltilmis.length >= enAz && kisaltilmis.length <= enFazla) {
        return kisaltilmis;
      }
    }
    if (aday.length < enAz) {
      let genisletilmis = aday;
      for (const ek of yedekEkler) {
        const birlesik = boslukTemizle(`${genisletilmis} ${ek}`);
        if (birlesik.length <= enFazla) {
          genisletilmis = birlesik;
          if (genisletilmis.length >= enAz) {
            return genisletilmis;
          }
        } else {
          const kisaltilmis = kelimeSinirindaKisalt(birlesik, enFazla);
          if (kisaltilmis.length >= enAz) {
            return kisaltilmis;
          }
        }
      }
    }
  }
  const temel = boslukTemizle(adaylar[0] || "");
  const birlesik = boslukTemizle(`${temel} ${yedekEkler.join(" ")}`);
  return kelimeSinirindaKisalt(birlesik, enFazla);
}

function dogrulanmisMarkaMi(p: {
  brand?: string | null;
  source_type?: string | null;
  fatura_kanit?: unknown;
}): boolean {
  const marka = String(p.brand || "").trim();
  if (!marka) return false;
  if (p.source_type === "invoice") return true;
  return Boolean(p.fatura_kanit);
}

export function vitrinMarkaRafiniCikar(
  products: Array<{
    id: string;
    slug: string;
    name: string;
    brand?: string | null;
    source_type?: string | null;
    fatura_kanit?: unknown;
  }>,
): MarkaRafiOgesi[] {
  const harita = new Map<string, MarkaRafiOgesi>();
  for (const p of products) {
    const marka = String(p.brand || "").trim();
    if (!marka || !p.slug) continue;
    if (!dogrulanmisMarkaMi(p) && products.some((x) => dogrulanmisMarkaMi(x))) {
      continue;
    }
    const slug = turkceSeoSlug(marka);
    if (!slug) continue;
    const mevcut = harita.get(slug);
    if (mevcut) {
      mevcut.urunSayisi += 1;
    } else {
      harita.set(slug, {
        marka,
        markaSlug: slug,
        urunSayisi: 1,
        ornekUrunSlug: p.slug,
        ornekUrunAdi: p.name,
      });
    }
  }
  return Array.from(harita.values()).sort((a, b) => b.urunSayisi - a.urunSayisi);
}

function konumMetniOlustur(store: StoreRowForSeo): string {
  const parcalar = [
    store.neighborhood_name?.trim(),
    store.district_name?.trim(),
    store.province_name?.trim(),
  ].filter((x): x is string => Boolean(x));
  return parcalar.join(", ") || store.address?.trim() || "bölgenizde";
}

function calismaSaatiMetni(workingHours: unknown): string {
  try {
    const satir = formatTodayLine(workingHours as Parameters<typeof formatTodayLine>[0]);
    if (satir && satir.trim()) return satir.trim();
  } catch {
  }
  return "hafta içi ve cumartesi mağaza mesai saatleri içinde";
}

function ilkCdnGorseliBul(urunler: ProductRowForSeo[]): string | null {
  for (const urun of urunler) {
    const gorseller = Array.isArray(urun.image_urls) ? urun.image_urls : [];
    for (const oge of gorseller) {
      if (typeof oge === "string") {
        const temiz = oge.trim();
        if (temiz.startsWith("http") && temiz.includes("cdn.vixrex.com")) {
          return temiz;
        }
      }
    }
  }
  return null;
}

function urunSeoBasligiUret(urun: ProductRowForSeo, store: StoreRowForSeo): string {
  const urunAdi = boslukTemizle(urun.name);
  const ilce = boslukTemizle(store.district_name || store.province_name || "Yerel");
  const magaza = boslukTemizle(store.name);
  return araliktaMetinOlustur(
    [
      `${urunAdi} — ${ilce} | ${magaza}`,
      `${urunAdi} — ${magaza}`,
      `${urunAdi} (${ilce})`,
      `${urunAdi} — ${ilce} Mağaza Stoğu`,
    ],
    ["— Mağaza Stoğu", "— Yerinde İnceleme", "— Rafta Ayırtma ve Teslim"],
    BLOG_BASLIK_EN_AZ,
    BLOG_BASLIK_EN_FAZLA,
  );
}

function urunSeoAciklamasiUret(urun: ProductRowForSeo, store: StoreRowForSeo): string {
  const urunAdi = boslukTemizle(urun.name);
  const konum = konumMetniOlustur(store);
  const magaza = boslukTemizle(store.name);
  return araliktaMetinOlustur(
    [
      `${konum} konumundaki ${magaza} mağaza stoğunda bulunan ${urunAdi} ürününü yerinde inceleyin, kargo beklemeden rafta ayırtın.`,
      `${konum} ${magaza} mağaza stoğunda ${urunAdi} sizi bekliyor. Ürünü mağazada inceleyip hemen rafta ayırtabilirsiniz.`,
      `${magaza} (${konum}) mağaza stoğundaki ${urunAdi} için yerinde inceleme ve rafta ayırtma imkanı.`,
    ],
    ["Mağazadan doğrudan teslim alabilirsiniz.", "Güncel raf stoğu ve konum bilgisi vitrinimizde."],
    BLOG_OZET_EN_AZ,
    BLOG_OZET_EN_FAZLA,
  );
}

function dortYerelSssUret(
  store: StoreRowForSeo,
  urunler: ProductRowForSeo[],
  markalar: MarkaRafiOgesi[],
): YerelSssOgesi[] {
  const dukkanAdi = store.name.trim();
  const mahalle = store.neighborhood_name?.trim();
  const ilce = store.district_name?.trim();
  const il = store.province_name?.trim();
  const konum = [mahalle, ilce, il].filter(Boolean).join(", ") || "mağazamızda";
  const saat = calismaSaatiMetni(store.working_hours);
  const ornekMarkalar = markalar
    .slice(0, 3)
    .map((m) => m.marka)
    .join(", ");
  const ornekUrunler = urunler
    .slice(0, 3)
    .map((u) => u.name.trim())
    .filter(Boolean)
    .join(", ");

  return [
    {
      question: `${dukkanAdi} nerede ve çalışma saatleri nedir?`,
      answer: `${dukkanAdi}, ${konum} adresinde hizmet vermektedir. Güncel çalışma durumumuz ${saat} şeklindedir; mağazamıza gelmeden önce vitrin üzerinden konum ve yol tarifi alabilirsiniz.`,
    },
    {
      question: `${ilce || "Mağazanızda"} hangi marka ve ürünler bulunuyor?`,
      answer: ornekMarkalar
        ? `Mağazamızda ${ornekMarkalar} başta olmak üzere ${ornekUrunler || "seçili ürün gruplarımız"} doğrudan raf stoğumuzda yer almaktadır.`
        : `Mağazamızda ${ornekUrunler || "güncel vitrin ürünlerimiz"} doğrudan fiziksel raf stoğumuzda sunulmaktadır.`,
    },
    {
      question: "Ürünleri kargo beklemeden mağazadan teslim alabilir miyim?",
      answer: `Evet. ${dukkanAdi} fiziksel mağaza vitrinidir; kargo veya online ödeme süreci olmadan ürünleri yerinde inceleyip doğrudan mağazamızdan teslim alabilirsiniz.`,
    },
    {
      question: "Stok teyidi ve bilgi için nasıl ulaşabilirim?",
      answer: `Vitrin sayfamızdaki ürün kartları üzerinden aradığınız ürünü seçip mağaza iletişim kanallarımızdan anında stok ve fiyat teyidi alabilirsiniz.`,
    },
  ];
}

function rehberIcerigiUret(params: {
  store: StoreRowForSeo;
  grupAdi: string;
  urunler: ProductRowForSeo[];
  markalar: MarkaRafiOgesi[];
}): { title: string; summary: string; content: string } {
  const { store, grupAdi, urunler, markalar } = params;
  const magaza = boslukTemizle(store.name);
  const konum = konumMetniOlustur(store);
  const ilce = boslukTemizle(store.district_name || store.province_name || "Yerel");
  const mahalle = boslukTemizle(store.neighborhood_name || "");
  const acikAdres = boslukTemizle(store.address || "");
  const saat = calismaSaatiMetni(store.working_hours);

  const grupMarkalari = Array.from(
    new Set(
      urunler
        .map((u) => boslukTemizle(u.brand || ""))
        .filter(Boolean),
    ),
  );
  const genelMarkalar = markalar.slice(0, 5).map((m) => m.marka);
  const markaOzeti = (grupMarkalari.length > 0 ? grupMarkalari : genelMarkalar).join(", ");

  const listeHtml = urunler
    .slice(0, 12)
    .map((u) => {
      const aciklama = u.description ? ` — ${kelimeSinirindaKisalt(u.description, 120)}` : "";
      const markaEk = u.brand ? ` (${boslukTemizle(u.brand)})` : "";
      return `<li><a href="/v/${store.slug}/urun/${u.slug}">${boslukTemizle(u.name)}</a>${markaEk}${aciklama}</li>`;
    })
    .join("\n");

  const title = araliktaMetinOlustur(
    [
      `${ilce} ${grupAdi} Rehberi — ${magaza}`,
      `${ilce} ${grupAdi} — ${magaza}`,
      `${grupAdi} Seçim Rehberi — ${magaza}`,
      `${ilce} ${grupAdi} Mağaza Rehberi`,
    ],
    ["— Mağaza Rehberi", "Yerinde İnceleme ve Stok Rehberi"],
    BLOG_BASLIK_EN_AZ,
    BLOG_BASLIK_EN_FAZLA,
  );

  const summary = araliktaMetinOlustur(
    [
      `${konum} konumundaki ${magaza} mağazasında ${grupAdi} ürünleri için yerel seçim, stok inceleme ve rafta ayırtma rehberi.`,
      `${konum} ${magaza} mağazasındaki ${grupAdi} ürünleri için yerinde inceleme ve mağazadan teslim alma rehberi.`,
    ],
    ["Kargo beklemeden mağazada yerinde inceleyip rafta ayırtabilirsiniz."],
    BLOG_OZET_EN_AZ,
    BLOG_OZET_EN_FAZLA,
  );

  const bolumler: string[] = [
    `<p>${konum} bölgesinde ${grupAdi} ürünlerini yakından inceleyerek seçmek isteyen müşteriler için ${magaza} mağazamızda güncel raf stoğumuzla hizmet veriyoruz. Fiziksel mağaza vitrinimizde yer alan tüm ${grupAdi} seçenekleri, doğrudan raflarımızda bulunan ve mağazamızda görüp teslim alabileceğiniz ürünlerden oluşur. Kargo sürecini beklemeden veya ürünün gerçek boyutunu, dokusunu ya da teknik uyumunu görmeden karar vermek istemeyen ziyaretçilerimiz için ${magaza}, ${ilce} içinde güvenilir bir yerel buluşma noktasıdır.</p>`,
    `<h2>${ilce} Bölgesinde ${grupAdi} Ürün Seçimi ve Doğrulanmış Raf Stoğu</h2>`,
    `<p>${mahalle ? `${mahalle} ve ${ilce} çevresinden` : `${ilce} ve çevresinden`} mağazamızı ziyaret eden müşterilerimiz, ${markaOzeti ? `${markaOzeti} başta olmak üzere` : "vitrinimizde yer alan"} doğrulanmış ürün gruplarımızı tek noktada karşılaştırabilir. Mağazamızda şu anda bu grupta ${urunler.length} farklı vitrin ürünü aktif olarak listelenmektedir. Her ürün kartına tıklayarak ürünün kendi detay sayfasına geçebilir, mağaza stoğumuzdaki yerini ve temel özelliklerini önceden inceleyebilirsiniz.</p>`,
    `<h2>${magaza} Mağazasında Bulunan ${grupAdi} Ürünleri</h2>`,
    `<ul>\n${listeHtml}\n</ul>`,
    `<h2>Yerinde İnceleme, Rafta Ayırtma ve Mağazaya Yol Tarifi</h2>`,
    `<p>${magaza} fiziksel mağazamız ${saat} düzeninde hizmet vermektedir. ${acikAdres ? `Açık adresimiz ${acikAdres} olarak kayıtlıdır; ` : ""}mağazamıza gelmeden önce <a href="/v/${store.slug}">${magaza} vitrin sayfası</a> üzerinden tek dokunuşla yol tarifi alabilirsiniz. Beğendiğiniz ${grupAdi} ürününü mağaza sayfamızdaki ürün kartı üzerinden seçerek rafta ayırtma talebi iletebilir, böylece mağazaya geldiğinizde ürününüzün sizin için hazır beklediğinden emin olabilirsiniz.</p>`,
    `<h2>${magaza} Hakkında Yerel Sık Sorulan Bilgiler</h2>`,
    `<h3>${magaza} nerede ve çalışma saatleri nedir?</h3>`,
    `<p>Mağazamız ${konum} konumunda${acikAdres ? ` (${acikAdres})` : ""} yer almaktadır. Güncel çalışma saatlerimiz ${saat} şeklindedir. Ziyaret öncesinde vitrin sayfamızdan konum bilgisi ve yol tarifi alabilirsiniz.</p>`,
    `<h3>Ürünleri rafta ayırtıp mağazadan teslim alabilir miyim?</h3>`,
    `<p>Evet. Yukarıdaki listede yer alan tüm ${grupAdi} ürünlerinin üzerine tıklayarak ürün kartını açabilir, stok teyidi isteyebilir ve kargo beklemeden mağazamızdan elden teslim alabilirsiniz.</p>`,
    `<h3>Mağazada hangi marka ve ürün grupları öne çıkıyor?</h3>`,
    `<p>${magaza} vitrininde ${markaOzeti ? `${markaOzeti} gibi` : "seçili"} ürün gruplarımız güncel fiziksel raf stoğumuzla sunulmaktadır. Tüm seçenekleri görmek için <a href="/v/${store.slug}">${magaza} ana vitrinini</a> ziyaret edebilirsiniz.</p>`,
  ];

  const ekParagraflar = [
    `<p>${ilce} ilçesinde ${grupAdi} alışverişi yaparken ürünleri bizzat görerek, mağaza ekibimizle birebir görüşerek ve uyumluluk detaylarını yerinde teyit ederek seçim yapmak büyük kolaylık sağlar. ${magaza} vitrinindeki her ürün bağlantısı, mağazamızdaki gerçek ürün kartına açılır.</p>`,
    `<p>Mağaza ziyaretinizi planlarken ${saat} çalışma düzenimizi göz önünde bulundurabilir, <a href="/v/${store.slug}">${magaza} vitrin sayfası</a> aracılığıyla iletişim kanallarımıza ve yol tarifi bağlantımıza doğrudan ulaşabilirsiniz. ${konum} konumundaki mağazamızda sizleri ağırlamaktan memnuniyet duyarız.</p>`,
  ];

  let ekIndeks = 0;
  while (blogKelimeSayisi(bolumler.join("\n\n")) < 320 && ekIndeks < ekParagraflar.length) {
    bolumler.push(ekParagraflar[ekIndeks]);
    ekIndeks += 1;
  }

  return { title, summary, content: bolumler.join("\n\n") };
}

export async function otomatikYerelSeoVeRehberGuncelle(
  admin: SupabaseClient,
  storeId: string,
): Promise<{ guncellenenAlanlar: string[]; rehberSayisi: number; urunSeoSayisi: number }> {
  const { data: storeRow } = await admin
    .from("stores")
    .select(
      "id, slug, name, description, corporate_bio, about_kicker, about_title, faq_items, working_hours, neighborhood_name, district_name, province_name, address, kategori, is_published, is_demo",
    )
    .eq("id", storeId)
    .maybeSingle();

  const store = storeRow as StoreRowForSeo | null;
  if (!store || store.is_demo || !store.is_published) {
    return { guncellenenAlanlar: [], rehberSayisi: 0, urunSeoSayisi: 0 };
  }

  const [{ data: productRows }, { data: categoryRows }] = await Promise.all([
    admin
      .from("products")
      .select(
        "id, slug, name, brand, description, category_id, source_type, fatura_kanit, image_urls, seo_title, seo_description, updated_at",
      )
      .eq("store_id", storeId)
      .eq("is_active", true)
      .eq("is_visible", true)
      .order("sort_order", { ascending: true }),
    admin
      .from("product_categories")
      .select("id, name")
      .eq("store_id", storeId)
      .eq("is_active", true),
  ]);

  const urunler = (productRows || []) as ProductRowForSeo[];
  if (urunler.length === 0) {
    return { guncellenenAlanlar: [], rehberSayisi: 0, urunSeoSayisi: 0 };
  }

  const kategoriAdlari = new Map<string, string>();
  for (const cat of (categoryRows || []) as Array<{ id: string; name: string }>) {
    kategoriAdlari.set(cat.id, cat.name);
  }

  const markalar = vitrinMarkaRafiniCikar(urunler);
  const konum = konumMetniOlustur(store);
  const saat = calismaSaatiMetni(store.working_hours);
  const ilkUrunler = urunler
    .slice(0, 4)
    .map((u) => u.name.trim())
    .filter(Boolean)
    .join(", ");

  const storePatch: Record<string, unknown> = {};
  const guncellenenAlanlar: string[] = [];

  if (bosMetin(store.description)) {
    storePatch.description = `${store.name}, ${konum} konumunda ${ilkUrunler} ürünleriyle fiziksel mağaza hizmeti sunar. (${saat})`;
    guncellenenAlanlar.push("description");
  }

  if (bosMetin(store.corporate_bio)) {
    const markaMetni =
      markalar.length > 0
        ? `${markalar
            .slice(0, 4)
            .map((m) => m.marka)
            .join(", ")} markaları başta olmak üzere `
        : "";
    storePatch.corporate_bio = `${store.name}, ${konum} adresinde ${markaMetni}${ilkUrunler} ürün gruplarını doğrudan mağaza stoğundan sunmaktadır.\n\nÇalışma saatlerimiz ${saat} düzenindedir. Müşterilerimiz kargo beklemeden ürünleri mağazamızda yerinde inceleyip teslim alabilir.`;
    guncellenenAlanlar.push("corporate_bio");
  }

  if (bosMetin(store.about_kicker)) {
    storePatch.about_kicker = store.district_name?.trim() || "Mağazamız";
    guncellenenAlanlar.push("about_kicker");
  }

  if (bosMetin(store.about_title)) {
    storePatch.about_title = `${store.name} Hakkında`;
    guncellenenAlanlar.push("about_title");
  }

  const mevcutFaq = Array.isArray(store.faq_items) ? store.faq_items : [];
  if (mevcutFaq.length === 0) {
    storePatch.faq_items = dortYerelSssUret(store, urunler, markalar);
    guncellenenAlanlar.push("faq_items");
  }

  const nowIso = new Date().toISOString();
  if (guncellenenAlanlar.length > 0) {
    storePatch.updated_at = nowIso;
    await admin.from("stores").update(storePatch).eq("id", storeId);
  }

  let urunSeoSayisi = 0;
  for (const urun of urunler) {
    const baslikBos = bosMetin(urun.seo_title);
    const aciklamaBos = bosMetin(urun.seo_description);
    if (!baslikBos && !aciklamaBos) continue;

    const urunPatch: Record<string, unknown> = {
      updated_at: nowIso,
    };
    if (baslikBos) {
      urunPatch.seo_title = urunSeoBasligiUret(urun, store);
    }
    if (aciklamaBos) {
      urunPatch.seo_description = urunSeoAciklamasiUret(urun, store);
    }

    await admin.from("products").update(urunPatch).eq("id", urun.id);
    urunSeoSayisi += 1;
  }

  const gruplar = new Map<string, { grupAdi: string; urunler: ProductRowForSeo[] }>();
  for (const urun of urunler) {
    const grupAdi =
      String(urun.brand || "").trim() ||
      (urun.category_id ? kategoriAdlari.get(urun.category_id) : "") ||
      store.kategori?.trim() ||
      "Mağaza Seçkisi";
    const grupSlug = turkceSeoSlug(grupAdi);
    if (!grupSlug) continue;
    const mevcut = gruplar.get(grupSlug);
    if (mevcut) {
      mevcut.urunler.push(urun);
    } else {
      gruplar.set(grupSlug, { grupAdi, urunler: [urun] });
    }
  }

  let rehberSayisi = 0;
  const hedefSehir = store.district_name?.trim() || store.province_name?.trim() || null;

  for (const [grupSlug, grup] of Array.from(gruplar.entries()).slice(0, 6)) {
    const articleSlug = `yerel-rehber-${grupSlug}`;
    const { title, summary, content } = rehberIcerigiUret({
      store,
      grupAdi: grup.grupAdi,
      urunler: grup.urunler,
      markalar,
    });
    const coverImageUrl = ilkCdnGorseliBul(grup.urunler);
    const seoGirdi = {
      title,
      summary,
      content,
      topic: grup.grupAdi,
      city: hedefSehir || "",
      hasCover: Boolean(coverImageUrl),
    };
    const seoSonuc = blogSeoAnalizi(seoGirdi);
    const seoEngeller = blogYayinEngelleri(seoGirdi);

    const { data: mevcutYazi } = await admin
      .from("store_articles")
      .select("id, published_at")
      .eq("store_slug", store.slug)
      .eq("slug", articleSlug)
      .maybeSingle();

    if (mevcutYazi?.id) {
      await admin
        .from("store_articles")
        .update({
          title,
          summary,
          content,
          cover_image_url: coverImageUrl,
          article_type: "standard",
          target_topic: grup.grupAdi,
          target_city: hedefSehir,
          seo_score: seoSonuc.score,
          seo_errors: seoEngeller,
          status: "published",
          published_at: mevcutYazi.published_at || nowIso,
          updated_at: nowIso,
        })
        .eq("id", mevcutYazi.id);
    } else {
      await admin.from("store_articles").insert({
        store_slug: store.slug,
        slug: articleSlug,
        title,
        summary,
        content,
        cover_image_url: coverImageUrl,
        article_type: "standard",
        target_topic: grup.grupAdi,
        target_city: hedefSehir,
        seo_score: seoSonuc.score,
        seo_errors: seoEngeller,
        status: "published",
        published_at: nowIso,
        updated_at: nowIso,
      });
    }
    rehberSayisi += 1;
  }

  return { guncellenenAlanlar, rehberSayisi, urunSeoSayisi };
}

export interface MarkaRafiOgesi {
  marka: string;
  markaSlug: string;
  urunSayisi: number;
  ornekUrunSlug: string;
  ornekUrunAdi: string;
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
}): { title: string; summary: string; content: string } {
  const { store, grupAdi, urunler } = params;
  const konum = konumMetniOlustur(store);
  const ilce = store.district_name?.trim() || store.province_name?.trim() || "Yerel";
  const saat = calismaSaatiMetni(store.working_hours);
  const listeHtml = urunler
    .slice(0, 8)
    .map(
      (u) =>
        `<li><a href="/v/${store.slug}/urun/${u.slug}">${u.name}</a>${u.description ? ` — ${u.description.trim().slice(0, 120)}` : ""}</li>`,
    )
    .join("\n");

  const title = `${ilce} ${grupAdi} Kullanım ve Mağaza Seçim Rehberi — ${store.name}`;
  const summary = `${konum} konumundaki ${store.name} mağazasında bulunan ${grupAdi} ürünleri için yerel seçim, kullanım ve yerinde teslim alma rehberi.`;
  const content = [
    `<p>${konum} bölgesinde ${grupAdi} ürünlerini yakından inceleyerek seçmek isteyen müşteriler için ${store.name} mağazamızda güncel raf stoğumuzla hizmet veriyoruz.</p>`,
    `<h2>Mağazamızda Bulunan ${grupAdi} Ürünleri</h2>`,
    `<ul>\n${listeHtml}\n</ul>`,
    `<h2>Yerinde İnceleme ve Teslim Alma</h2>`,
    `<p>${store.name} fiziksel mağazamız ${saat} hizmet vermektedir. Kargo beklemeden ürünleri yerinde görüp karşılaştırabilir, mağaza ekibimizden kullanım ve uyumluluk bilgisi alabilirsiniz.</p>`,
  ].join("\n\n");

  return { title, summary, content };
}

export async function otomatikYerelSeoVeRehberGuncelle(
  admin: SupabaseClient,
  storeId: string,
): Promise<{ guncellenenAlanlar: string[]; rehberSayisi: number }> {
  const { data: storeRow } = await admin
    .from("stores")
    .select(
      "id, slug, name, description, corporate_bio, about_kicker, about_title, faq_items, working_hours, neighborhood_name, district_name, province_name, address, kategori, is_published, is_demo",
    )
    .eq("id", storeId)
    .maybeSingle();

  const store = storeRow as StoreRowForSeo | null;
  if (!store || store.is_demo || !store.is_published) {
    return { guncellenenAlanlar: [], rehberSayisi: 0 };
  }

  const [{ data: productRows }, { data: categoryRows }] = await Promise.all([
    admin
      .from("products")
      .select(
        "id, slug, name, brand, description, category_id, source_type, fatura_kanit, updated_at",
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
    return { guncellenenAlanlar: [], rehberSayisi: 0 };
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
  for (const [grupSlug, grup] of Array.from(gruplar.entries()).slice(0, 6)) {
    const articleSlug = `yerel-rehber-${grupSlug}`;
    const { title, summary, content } = rehberIcerigiUret({
      store,
      grupAdi: grup.grupAdi,
      urunler: grup.urunler,
    });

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
          article_type: "Kullanım Rehberi",
          target_city: store.district_name?.trim() || store.province_name?.trim() || null,
          status: "published",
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
        article_type: "Kullanım Rehberi",
        target_city: store.district_name?.trim() || store.province_name?.trim() || null,
        status: "published",
        published_at: nowIso,
        updated_at: nowIso,
      });
    }
    rehberSayisi += 1;
  }

  return { guncellenenAlanlar, rehberSayisi };
}

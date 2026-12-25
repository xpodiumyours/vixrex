import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { sahipDogrula } from "@/lib/ownerGuard";
import { blogSeoAnalizi, blogYayinEngelleri } from "@/lib/blogSeo";
import { blogSlugUret } from "@/lib/blogSlug";
import {
  blogKonulariUret,
  blogTaslagiUret,
  tazelemeGerektirenler,
  type VitrinOzeti,
} from "@/lib/blogAsistan";
import { cozMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";

export const dynamic = "force-dynamic";

const VITRIN_ALANLARI =
  "id,slug,name,kategori,business_type,province_name,district_name,address,working_hours,whatsapp,created_at,trial_started_at,premium_expires_at,plan_tier";

type VitrinOzetiPremium = VitrinOzeti & {
  storeId: string;
  premiumExpiresAt: string | null;
  createdAt: string | null | undefined;
  trialStartedAt: string | null | undefined;
  planTier: string | null | undefined;
};

type VitrinSonucu =
  | { durum: "tamam"; vitrin: VitrinOzetiPremium }
  | { durum: "yok" }
  | { durum: "hata" };

function paketDurumu(vitrin: VitrinOzetiPremium) {
  return cozMagazaPaketDurumu({
    created_at: vitrin.createdAt,
    trial_started_at: vitrin.trialStartedAt,
    premium_expires_at: vitrin.premiumExpiresAt,
    plan_tier: vitrin.planTier,
  });
}

async function vitrinOzeti(
  admin: ReturnType<typeof getSupabaseAdmin>,
  slug: string
): Promise<VitrinSonucu> {
  const { data, error } = await admin
    .from("stores")
    .select(VITRIN_ALANLARI)
    .eq("slug", slug)
    .maybeSingle();

  if (error) {
    console.error("[articles-assistant] store read failed:", error.message);
    return { durum: "hata" };
  }
  if (!data) return { durum: "yok" };

  const { data: urunler, error: urunHatasi } = await admin
    .from("products")
    .select("name,slug,brand")
    .eq("store_id", data.id)
    .eq("is_active", true)
    .eq("is_visible", true)
    .limit(20);

  if (urunHatasi) {
    console.error("[articles-assistant] products read failed:", urunHatasi.message);
  }

  const urunSatirlari = (urunler ?? []) as Array<{
    name?: string | null;
    slug?: string | null;
    brand?: string | null;
  }>;

  const premiumExpiresAt = typeof (data as { premium_expires_at?: unknown }).premium_expires_at === "string"
    ? ((data as { premium_expires_at: string }).premium_expires_at)
    : null;
  const createdAt = (data as { created_at?: string | null }).created_at;
  const trialStartedAt = (data as { trial_started_at?: string | null }).trial_started_at;
  const planTier = (data as { plan_tier?: string | null }).plan_tier;

  const storeId =
    typeof (data as { id?: unknown }).id === "string"
      ? (data as { id: string }).id
      : "";

  return {
    durum: "tamam",
    vitrin: {
      storeId,
      slug: data.slug ?? slug,
      ad: data.name ?? "",
      kategori: data.kategori ?? data.business_type ?? "",
      il: data.province_name ?? "",
      ilce: data.district_name ?? "",
      adres: data.address ?? "",
      calismaSaatleri: data.working_hours ?? "",
      whatsapp: data.whatsapp ?? "",
      premiumExpiresAt,
      createdAt,
      trialStartedAt,
      planTier,
      urunler: urunSatirlari
        .map((urun) => urun.name ?? "")
        .filter((ad) => ad.trim().length > 0),
      urunBaglantilari: urunSatirlari
        .filter(
          (urun) =>
            typeof urun.name === "string" &&
            urun.name.trim().length > 0 &&
            typeof urun.slug === "string" &&
            urun.slug.trim().length > 0,
        )
        .map((urun) => ({
          ad: urun.name!.trim(),
          slug: urun.slug!.trim(),
          marka: typeof urun.brand === "string" ? urun.brand.trim() : null,
        })),
    },
  };
}

async function kotaTuket(
  admin: ReturnType<typeof getSupabaseAdmin>,
  anahtar: string,
  maks: number,
  pencereSaniye: number,
): Promise<{ izin: boolean | null; hata: boolean }> {
  try {
    const { data, error } = await admin.rpc("consume_assistant_request", {
      p_client_key: anahtar,
      p_max_requests: maks,
      p_window_seconds: pencereSaniye,
    });
    const satir = (Array.isArray(data) ? data[0] : data) as
      | boolean
      | { allowed?: unknown }
      | null
      | undefined;
    const izin =
      typeof satir === "boolean"
        ? satir
        : satir && typeof satir.allowed === "boolean"
          ? satir.allowed
          : null;
    if (error || izin === null) return { izin: null, hata: true };
    return { izin, hata: false };
  } catch {
    return { izin: null, hata: true };
  }
}

async function kotaIade(
  admin: ReturnType<typeof getSupabaseAdmin>,
  anahtar: string,
  pencereSaniye: number,
): Promise<void> {
  try {
    await admin.rpc("refund_assistant_request", {
      p_scope: anahtar,
      p_key: "",
      p_window_seconds: pencereSaniye,
    });
  } catch {}
}

export async function GET(request: NextRequest) {
  const slug = new URL(request.url).searchParams.get("slug")?.trim() ?? "";
  if (!slug) {
    return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 400 });
  }

  const auth = await sahipDogrula(slug);
  if (!auth.ok) {
    return NextResponse.json({ hata: auth.error }, { status: 401 });
  }

  let admin: ReturnType<typeof getSupabaseAdmin>;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json(
      { hata: "Servis şu an kullanılamıyor." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }

  const vitrinSonucu = await vitrinOzeti(admin, slug);
  if (vitrinSonucu.durum === "hata") {
    return NextResponse.json(
      { hata: "Servis şu an kullanılamıyor." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }
  if (vitrinSonucu.durum === "yok") {
    return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });
  }
  const vitrin = vitrinSonucu.vitrin;
  const paket = paketDurumu(vitrin);

  if (
    paket.pasifKartvizit ||
    (!paket.ucretliAktif && !paket.denemeAktif) ||
    paket.kotalar.blogYazisi <= 0
  ) {
    return NextResponse.json(
      { hata: "Yazı asistanı yalnızca aktif üyelikte kullanılabilir. Devam etmek için üyeliğini aktifleştirebilirsin." },
      { status: 403 },
    );
  }

  const konuKotasi = await kotaTuket(
    admin,
    `articles_assistant_get:1d:${slug}`,
    paket.kotalar.blogOneriGunluk,
    86_400,
  );
  if (konuKotasi.hata) {
    return NextResponse.json(
      { hata: "Yoğunluk nedeniyle şu an konu önerisi üretilemiyor. Lütfen biraz sonra tekrar dene." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }
  if (!konuKotasi.izin) {
    return NextResponse.json(
      { hata: `Günlük konu önerisi sınırına ulaştın (${paket.kotalar.blogOneriGunluk}/gün). Yarın tekrar deneyebilirsin.` },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const konuAylikKotasi = await kotaTuket(
    admin,
    `articles_assistant_get:30d:${slug}`,
    paket.kotalar.blogYazisi * 5,
    2_592_000,
  );
  if (konuAylikKotasi.hata) {
    await kotaIade(admin, `articles_assistant_get:1d:${slug}`, 86_400);
    return NextResponse.json(
      { hata: "Yoğunluk nedeniyle şu an konu önerisi üretilemiyor. Lütfen biraz sonra tekrar dene." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }
  if (!konuAylikKotasi.izin) {
    await kotaIade(admin, `articles_assistant_get:1d:${slug}`, 86_400);
    return NextResponse.json(
      { hata: `30 günlük konu önerisi sınırına ulaştın (${paket.kotalar.blogYazisi * 5}/30 gün). Daha sonra tekrar deneyebilirsin.` },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const { data: yazilar, error } = await admin
    .from("store_articles")
    .select("slug,title,status,updated_at")
    .eq("store_slug", slug);

  if (error) {
    console.error("[articles-assistant] article list failed:", error.message);
    await kotaIade(admin, `articles_assistant_get:1d:${slug}`, 86_400);
    await kotaIade(admin, `articles_assistant_get:30d:${slug}`, 2_592_000);
    return NextResponse.json({ hata: "Yazılar okunamadı." }, { status: 500 });
  }

  let konular: Awaited<ReturnType<typeof blogKonulariUret>> = [];
  try {
    konular = await blogKonulariUret(
      vitrin,
      vitrin.storeId ? { admin, storeId: vitrin.storeId } : undefined,
    );
  } catch {
    konular = [];
  }
  if (konular.length === 0) {
    await kotaIade(admin, `articles_assistant_get:1d:${slug}`, 86_400);
    await kotaIade(admin, `articles_assistant_get:30d:${slug}`, 2_592_000);
  }

  return NextResponse.json({
    tamam: true,
    konular,
    tazeleme: tazelemeGerektirenler(
      (yazilar ?? []) as {
        slug: string;
        title: string;
        status: string;
        updated_at: string;
      }[]
    ),
  });
}

export async function POST(request: NextRequest) {
  let govde: Record<string, unknown>;
  try {
    govde = await request.json();
  } catch {
    return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";
  if (!slug) {
    return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 400 });
  }

  const auth = await sahipDogrula(slug);
  if (!auth.ok) {
    return NextResponse.json({ hata: auth.error }, { status: 401 });
  }

  let admin: ReturnType<typeof getSupabaseAdmin>;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json(
      { hata: "Servis şu an kullanılamıyor." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }

  if (typeof (admin as { rpc?: unknown }).rpc !== "function") {
    return NextResponse.json(
      { hata: "Servis şu an kullanılamıyor." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }

  const vitrinSonucu = await vitrinOzeti(admin, slug);
  if (vitrinSonucu.durum === "hata") {
    return NextResponse.json(
      { hata: "Servis şu an kullanılamıyor." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }
  if (vitrinSonucu.durum === "yok") {
    return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });
  }
  const vitrin = vitrinSonucu.vitrin;
  const paket = paketDurumu(vitrin);

  if (
    paket.pasifKartvizit ||
    (!paket.ucretliAktif && !paket.denemeAktif) ||
    paket.kotalar.blogYazisi <= 0
  ) {
    return NextResponse.json(
      { hata: "Yazı asistanı yalnızca aktif üyelikte kullanılabilir. Devam etmek için üyeliğini aktifleştirebilirsin." },
      { status: 403 },
    );
  }

  const gunlukKota = await kotaTuket(admin, `articles_assistant_post:1d:${slug}`, 2, 86_400);
  if (gunlukKota.hata) {
    return NextResponse.json(
      { hata: "Yoğunluk nedeniyle şu an taslak üretilemiyor." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }
  if (!gunlukKota.izin) {
    return NextResponse.json(
      { hata: "Günlük yazı üretim sınırına ulaştın (2/gün). Yarın tekrar deneyebilirsin." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const aylikKota = await kotaTuket(
    admin,
    `articles_assistant_post:30d:${slug}`,
    paket.kotalar.blogYazisi,
    2_592_000,
  );
  if (aylikKota.hata) {
    await kotaIade(admin, `articles_assistant_post:1d:${slug}`, 86_400);
    return NextResponse.json(
      { hata: "Yoğunluk nedeniyle şu an taslak üretilemiyor." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }
  if (!aylikKota.izin) {
    await kotaIade(admin, `articles_assistant_post:1d:${slug}`, 86_400);
    return NextResponse.json(
      { hata: `30 günlük yazı üretim sınırına ulaştın (${paket.kotalar.blogYazisi}/30 gün). Daha sonra tekrar deneyebilirsin.` },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }
  const konu = typeof govde.konu === "string" ? govde.konu.trim() : "";
  let taslak: Awaited<ReturnType<typeof blogTaslagiUret>> = null;
  try {
    taslak = await blogTaslagiUret(
      vitrin,
      konu,
      vitrin.storeId ? { admin, storeId: vitrin.storeId } : undefined,
    );
  } catch {
    taslak = null;
  }
  if (!taslak) {
    await kotaIade(admin, `articles_assistant_post:1d:${slug}`, 86_400);
    await kotaIade(admin, `articles_assistant_post:30d:${slug}`, 2_592_000);
    return NextResponse.json(
      { hata: "Blog taslağı şu anda hazırlanamadı. Lütfen biraz sonra tekrar deneyin." },
      { status: 503 },
    );
  }

  const analiz = blogSeoAnalizi({
    title: taslak.baslik,
    summary: taslak.ozet,
    content: taslak.icerik,
    topic: taslak.hedefKonu,
    city: taslak.hedefSehir,
    hasCover: false,
  });
  const engeller = blogYayinEngelleri({
    title: taslak.baslik,
    summary: taslak.ozet,
    content: taslak.icerik,
    topic: taslak.hedefKonu,
    city: taslak.hedefSehir,
    hasCover: false,
  });

  if (engeller.length) {
    console.error("[articles-assistant] taslak standardı tutmadı:", engeller.join(" "));
    return NextResponse.json(
      { hata: "Taslak yayın standardını tutmadı.", engeller },
      { status: 500 }
    );
  }

  let articleSlug = blogSlugUret(taslak.baslik);
  const { data: mevcut, error: slugHatasi } = await admin
    .from("store_articles")
    .select("id")
    .eq("store_slug", slug)
    .eq("slug", articleSlug)
    .maybeSingle();

  if (slugHatasi) {
    console.error("[articles-assistant] slug check failed:", slugHatasi.message);
    return NextResponse.json({ hata: "Taslak oluşturulamadı." }, { status: 500 });
  }
  if (mevcut) {
    articleSlug = `${articleSlug}-${Date.now().toString(36)}`;
  }

  const { error } = await admin.from("store_articles").insert({
    store_slug: slug,
    title: taslak.baslik,
    summary: taslak.ozet,
    content: taslak.icerik,
    article_type: taslak.tur,
    target_topic: taslak.hedefKonu,
    target_city: taslak.hedefSehir,
    seo_score: analiz.score,
    seo_errors: [...taslak.notlar, ...analiz.recommendations],
    status: "draft",
    slug: articleSlug,
  });

  if (error) {
    console.error("[articles-assistant] insert failed:", error.message);
    return NextResponse.json({ hata: "Taslak oluşturulamadı." }, { status: 500 });
  }

  return NextResponse.json({
    tamam: true,
    slug: articleSlug,
    baslik: taslak.baslik,
    seoScore: analiz.score,
    notlar: taslak.notlar,
  });
}

import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { validateField } from "@/lib/vitrinFieldValidation";
import { broadcastTaslakGuncellendi } from "@/lib/workingDraftBroadcast";
import {
  hasGoogleMerchantCredentialsFromEnv,
  syncStorePublishedCatalogToMerchant,
} from "@/lib/googleMerchantLocalInventory";
import { vitrinGoogleSeoPriziniCalistir } from "@/lib/vitrinSeoPriz";
import { cozMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";
import { kesfetOnbelleginiYenile } from "@/lib/explore";
import { vitrinOnbelleginiYenile } from "@/lib/vitrinYayinDogrula";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function supabaseAnon() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      "",
  );
}

function bosMu(deger: unknown): boolean {
  return typeof deger !== "string" || deger.trim().length === 0;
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

const ZORUNLU_ALANLAR: Array<{ kolon: string; etiket: string }> = [
  { kolon: "name", etiket: "İşletme adı" },
  { kolon: "shelf_image_url", etiket: "Kapak görseli" },
  { kolon: "whatsapp", etiket: "WhatsApp numarası" },
  { kolon: "province_name", etiket: "İl" },
  { kolon: "district_name", etiket: "İlçe" },
  { kolon: "address", etiket: "Açık adres" },
];

export async function POST(request: NextRequest) {
  let govde: { slug?: unknown; clientId?: unknown };
  try {
    govde = await request.json();
  } catch {
    return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";
  const clientId = typeof govde.clientId === "string" ? govde.clientId : null;

  if (!slug) {
    return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 422 });
  }

  const cookieStore = await cookies();
  const ownerSession = verifyOwnerSession(
    cookieStore.get(OWNER_SESSION_COOKIE)?.value,
    slug,
  );
  if (!ownerSession) {
    return NextResponse.json(
      { hata: "Oturumun geçersiz veya süresi dolmuş. Önizlemeyi tekrar aç." },
      { status: 401 },
    );
  }

  let admin: ReturnType<typeof getSupabaseAdmin>;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json(
      { hata: "Yenileme servisi şu anda kullanılamıyor. Lütfen tekrar dene." },
      { status: 503 },
    );
  }

  const { data: magaza, error: magazaHatasi } = await admin
    .from("stores")
    .select(
      "id, slug, name, shelf_image_url, whatsapp, province_name, district_name, address, is_demo, created_at, trial_started_at, premium_expires_at, plan_tier",
    )
    .eq("id", ownerSession.storeId)
    .maybeSingle();

  if (magazaHatasi) {
    return NextResponse.json(
      { hata: "Yenileme servisi şu anda kullanılamıyor. Lütfen tekrar dene." },
      { status: 503 },
    );
  }
  if (!magaza) {
    return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });
  }

  const magazaKaydi = magaza as Record<string, unknown>;
  if (magazaKaydi.is_demo === true) {
    return NextResponse.json(
      { hata: "Bu örnek vitrin ürünlerine göre yenilenemez." },
      { status: 403 },
    );
  }

  const eksikEtiketler = ZORUNLU_ALANLAR.filter(
    (alan) => bosMu(magazaKaydi[alan.kolon]),
  ).map((alan) => alan.etiket);
  if (eksikEtiketler.length > 0) {
    return NextResponse.json(
      {
        hata: `Yenileme için eksik bilgiler: ${eksikEtiketler.join(", ")}. Önce vitrin bilgilerini tamamla.`,
      },
      { status: 422 },
    );
  }

  const { data: urunler, error: urunHatasi } = await admin
    .from("products")
    .select("id")
    .eq("store_id", ownerSession.storeId)
    .eq("is_active", true)
    .eq("is_visible", true)
    .limit(1);

  if (urunHatasi) {
    return NextResponse.json(
      { hata: "Vitrin ürünleri okunamadı. Lütfen tekrar dene." },
      { status: 502 },
    );
  }
  if (!Array.isArray(urunler) || urunler.length === 0) {
    return NextResponse.json(
      {
        hata: "Yenilemek için görünür en az bir ürün gerekli. Önce bir ürün ekleyip yayınla.",
      },
      { status: 422 },
    );
  }

  const paket = cozMagazaPaketDurumu({
    created_at: magazaKaydi.created_at as string | null | undefined,
    trial_started_at: magazaKaydi.trial_started_at as string | null | undefined,
    premium_expires_at: magazaKaydi.premium_expires_at as string | null | undefined,
    plan_tier: magazaKaydi.plan_tier as string | null | undefined,
  });
  if (!paket.ucretliAktif) {
    return NextResponse.json(
      { hata: "Vitrin yenileme yalnızca aktif üyelikte kullanılabilir. Devam etmek için üyeliğini aktifleştirebilirsin." },
      { status: 403 },
    );
  }

  const gunlukKotaVerisi = await admin.rpc("consume_assistant_request", {
    p_client_key: `vitrin_seo_manuel_gunluk:${ownerSession.storeId}`,
    p_max_requests: 1,
    p_window_seconds: 86400,
  });
  if (gunlukKotaVerisi.error) {
    return NextResponse.json(
      { hata: "Yenileme servisi şu anda kullanılamıyor. Lütfen tekrar dene." },
      { status: 503 },
    );
  }
  const gunlukKotaSonucu = Array.isArray(gunlukKotaVerisi.data) ? gunlukKotaVerisi.data[0] : gunlukKotaVerisi.data;
  if (!gunlukKotaSonucu || typeof gunlukKotaSonucu !== "object" || typeof gunlukKotaSonucu.allowed !== "boolean") {
    return NextResponse.json(
      { hata: "Yenileme servisi şu anda kullanılamıyor. Lütfen tekrar dene." },
      { status: 503 },
    );
  }
  if (gunlukKotaSonucu.allowed === false) {
    return NextResponse.json(
      { hata: "Günlük vitrin yenileme sınırına ulaştın (1/gün). Yarın tekrar deneyebilirsin." },
      { status: 429 },
    );
  }

  const aylikKotaVerisi = await admin.rpc("consume_assistant_request", {
    p_client_key: `vitrin_seo_manuel_30gun:${ownerSession.storeId}`,
    p_max_requests: paket.kotalar.seoYenileme,
    p_window_seconds: 2592000,
  });
  if (aylikKotaVerisi.error) {
    await kotaIade(admin, `vitrin_seo_manuel_gunluk:${ownerSession.storeId}`, 86_400);
    return NextResponse.json(
      { hata: "Yenileme servisi şu anda kullanılamıyor. Lütfen tekrar dene." },
      { status: 503 },
    );
  }
  const aylikKotaSonucu = Array.isArray(aylikKotaVerisi.data) ? aylikKotaVerisi.data[0] : aylikKotaVerisi.data;
  if (!aylikKotaSonucu || typeof aylikKotaSonucu !== "object" || typeof aylikKotaSonucu.allowed !== "boolean") {
    await kotaIade(admin, `vitrin_seo_manuel_gunluk:${ownerSession.storeId}`, 86_400);
    return NextResponse.json(
      { hata: "Yenileme servisi şu anda kullanılamıyor. Lütfen tekrar dene." },
      { status: 503 },
    );
  }
  if (aylikKotaSonucu.allowed === false) {
    await kotaIade(admin, `vitrin_seo_manuel_gunluk:${ownerSession.storeId}`, 86_400);
    return NextResponse.json(
      { hata: `30 günlük vitrin yenileme sınırına ulaştın (${paket.kotalar.seoYenileme}/30 gün). Daha sonra tekrar deneyebilirsin.` },
      { status: 429 },
    );
  }

  let sonuc: Awaited<ReturnType<typeof vitrinGoogleSeoPriziniCalistir>> = null;
  try {
    sonuc = await vitrinGoogleSeoPriziniCalistir(
      admin,
      ownerSession.storeId,
      { uygulamaModu: "taslak_yenile" },
    );
  } catch {
    sonuc = null;
  }
  if (!sonuc) {
    await kotaIade(admin, `vitrin_seo_manuel_gunluk:${ownerSession.storeId}`, 86_400);
    await kotaIade(admin, `vitrin_seo_manuel_30gun:${ownerSession.storeId}`, 2_592_000);
    return NextResponse.json(
      { hata: "Vitrin yenilenemedi. Lütfen tekrar dene." },
      { status: 502 },
    );
  }

  const p_changes: Record<string, unknown> = {};
  let faqItems: unknown[] | null = null;
  let aboutValues: unknown[] | null = null;
  for (const [anahtar, deger] of Object.entries(sonuc.taslakDegisiklikleri ?? {})) {
    if (anahtar === "about_values") {
      try {
        const cozulen: unknown = JSON.parse(deger);
        if (Array.isArray(cozulen) && cozulen.length > 0) {
          const gecerli = cozulen.every((oge) => {
            if (!oge || typeof oge !== "object") return false;
            const k = oge as { id?: unknown; title?: unknown; description?: unknown };
            return (
              typeof k.id === "string" &&
              k.id.startsWith("oto-deger-") &&
              typeof k.title === "string" &&
              k.title.trim().length > 0 &&
              typeof k.description === "string" &&
              k.description.trim().length > 0
            );
          });
          if (gecerli) aboutValues = cozulen;
        }
      } catch {
        continue;
      }
      continue;
    }
    if (anahtar === "faq_items") {
      try {
        const cozulen: unknown = JSON.parse(deger);
        if (!Array.isArray(cozulen) || cozulen.length === 0) continue;
        const gecerliMi = cozulen.every((oge) => {
          if (!oge || typeof oge !== "object") return false;
          const kayit = oge as { id?: unknown; question?: unknown; answer?: unknown };
          return (
            typeof kayit.id === "string" &&
            kayit.id.startsWith("oto-sss-") &&
            typeof kayit.question === "string" &&
            kayit.question.trim().length > 0 &&
            typeof kayit.answer === "string" &&
            kayit.answer.trim().length > 0
          );
        });
        if (gecerliMi) faqItems = cozulen;
      } catch {
        continue;
      }
      continue;
    }

    const dogrulama = validateField(anahtar, deger);
    if (!dogrulama.ok || dogrulama.deger === null) continue;
    p_changes[dogrulama.alan.kolon] = dogrulama.deger;
  }

  if (Object.keys(p_changes).length > 0) {
    const { error: taslakHatasi } = await supabaseAnon().rpc(
      "apply_working_draft_command",
      {
        p_session_token: ownerSession.sessionToken,
        p_command_id: randomUUID(),
        p_changes,
      },
    );
    if (taslakHatasi) {
      const durum = taslakHatasi.message === "INVALID_SESSION_TOKEN" ? 401 : 502;
      return NextResponse.json(
        { hata: "Yenilenen metinler taslağa kaydedilemedi. Lütfen tekrar dene." },
        { status: durum },
      );
    }
  }

  if (faqItems) {
    const { error: faqHatasi } = await admin.rpc("update_working_draft_field", {
      p_session_token: ownerSession.sessionToken,
      p_key: "faq_items",
      p_value: faqItems,
    });
    if (faqHatasi) {
      const durum = faqHatasi.message === "INVALID_SESSION_TOKEN" ? 401 : 502;
      return NextResponse.json(
        { hata: "Yenilenen metinler taslağa kaydedilemedi. Lütfen tekrar dene." },
        { status: durum },
      );
    }
  }

  if (aboutValues) {
    const { error: degerHatasi } = await admin.rpc("update_working_draft_field", {
      p_session_token: ownerSession.sessionToken,
      p_key: "about_values",
      p_value: aboutValues,
    });
    if (degerHatasi) {
      const durum = degerHatasi.message === "INVALID_SESSION_TOKEN" ? 401 : 502;
      return NextResponse.json(
        { hata: "Yenilenen metinler taslağa kaydedilemedi. Lütfen tekrar dene." },
        { status: durum },
      );
    }
  }

  if (faqItems || aboutValues || Object.keys(p_changes).length > 0) {
    broadcastTaslakGuncellendi(ownerSession.slug, clientId);
  }

  if (hasGoogleMerchantCredentialsFromEnv()) {
    try {
      await syncStorePublishedCatalogToMerchant(admin, ownerSession.storeId);
    } catch {}
  }

  vitrinOnbelleginiYenile(ownerSession.slug);
  try {
    revalidatePath(`/v/${ownerSession.slug}`);
    revalidatePath(`/v/${ownerSession.slug}/hakkimizda`);
    revalidatePath(`/v/${ownerSession.slug}/sss`);
    revalidatePath(`/v/${ownerSession.slug}/yazilar`);
    revalidatePath("/sitemap.xml");
    revalidatePath("/sitemap-yerel.xml");
    revalidatePath("/llms-full.txt");
    revalidatePath("/llms.txt");
    revalidatePath("/feeds/merchant.xml");
    revalidatePath("/feeds/products.json");
  } catch {}
  kesfetOnbelleginiYenile();

  return NextResponse.json({
    tamam: true,
    slug: ownerSession.slug,
    taslakAlanlari: [
      ...Object.keys(p_changes),
      ...(aboutValues ? ["about_values"] : []),
      ...(faqItems ? ["faq_items"] : []),
    ],
    urunSeoSayisi: sonuc.urunSayisi,
    makaleSlug: sonuc.makaleSlug ?? null,
  });
}

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

const SLUG_FK_TABLOLARI = [
  "appointments",
  "booking_blocks",
  "booking_settings",
  "store_articles",
  "store_instagram_connections",
  "store_instagram_imports",
] as const;

function slugUret(ad: string): string {
  const temel = ad
    .toLowerCase()
    .replace(/[çğıöşü]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" }[c] ?? c))
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const ek = Date.now().toString(36);
  return `${temel || "vitrin"}-${ek}`.slice(0, 60);
}

/**
 * Fatura ile açılan geçici "taslak-*" slug'ını ilk yayında işletmenin gerçek
 * adına çevirir, esnafın kendi yüklediği ürün fotoğraflarını yeni slug klasörüne
 * kopyalayıp URL'leri eşitler.
 */
export async function taslakSluginiYenileVeGorselEsitle(
  storeId: string,
  eskiSlug: string,
): Promise<{ yeniSlug: string; editToken: string | null; userId: string | null } | null> {
  if (!eskiSlug.startsWith("taslak-")) return null;
  try {
    const admin = getSupabaseAdmin();
    const { data: magaza } = await admin
      .from("stores")
      .select("id, slug, name, edit_token, user_id, is_demo")
      .eq("id", storeId)
      .maybeSingle();
    if (!magaza || magaza.is_demo || magaza.slug !== eskiSlug) return null;
    const gercekAd = String(magaza.name ?? "").trim();
    if (!gercekAd) return null;

    for (const tablo of SLUG_FK_TABLOLARI) {
      const { count } = await admin
        .from(tablo)
        .select("store_slug", { count: "exact", head: true })
        .eq("store_slug", eskiSlug);
      if ((count ?? 0) > 0) return null;
    }

    let yeniSlug = slugUret(gercekAd);
    const [{ data: mevcut }, { data: silinmis }] = await Promise.all([
      admin.from("stores").select("slug").eq("slug", yeniSlug).maybeSingle(),
      admin.from("deleted_store_slugs").select("slug").eq("slug", yeniSlug).maybeSingle(),
    ]);
    if (mevcut || silinmis) {
      yeniSlug = `${yeniSlug.slice(0, 54)}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const { error: guncellemeHatasi } = await admin
      .from("stores")
      .update({ slug: yeniSlug })
      .eq("id", storeId)
      .eq("slug", eskiSlug);
    if (guncellemeHatasi) return null;

    const { data: urunler } = await admin
      .from("products")
      .select("id, image_urls")
      .eq("store_id", storeId);
    const eskiOnek = `/storage/v1/object/public/shelf-images/${eskiSlug}/products/`;
    const yeniOnek = `/storage/v1/object/public/shelf-images/${yeniSlug}/products/`;
    if (Array.isArray(urunler)) {
      for (const urun of urunler) {
        const urls = Array.isArray(urun.image_urls) ? (urun.image_urls as string[]) : [];
        if (!urls.some((u) => typeof u === "string" && u.includes(eskiOnek))) continue;
        const guncelUrls: string[] = [];
        for (const u of urls) {
          if (typeof u === "string" && u.includes(eskiOnek)) {
            const parca = u.split(eskiOnek)[1] ?? "";
            if (parca) {
              const { error: kopyaHatasi } = await admin.storage
                .from("shelf-images")
                .copy(`${eskiSlug}/products/${parca}`, `${yeniSlug}/products/${parca}`);
              guncelUrls.push(kopyaHatasi ? u : u.replace(eskiOnek, yeniOnek));
              continue;
            }
          }
          guncelUrls.push(u);
        }
        await admin.from("products").update({ image_urls: guncelUrls }).eq("id", urun.id);
      }
    }

    return {
      yeniSlug,
      editToken: typeof magaza.edit_token === "string" ? magaza.edit_token : null,
      userId: typeof magaza.user_id === "string" ? magaza.user_id : null,
    };
  } catch {
    return null;
  }
}

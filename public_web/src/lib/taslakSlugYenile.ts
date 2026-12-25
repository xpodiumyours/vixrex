import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { slugifyTR } from "@/lib/products";

const ENGELLEYICI_TABLOLAR = [
  "store_instagram_connections",
  "store_instagram_imports",
] as const;

const SLUG_FK_TABLOLARI = [
  "appointments",
  "store_articles",
] as const;

export function slugUret(ad: string): string {
  const temel = slugifyTR(ad).slice(0, 40).replace(/-+$/g, "");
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
  const geciciSlugMu =
    eskiSlug.startsWith("taslak-") ||
    eskiSlug.startsWith("kiralik-") ||
    /-m[a-z0-9]{7,}$/.test(eskiSlug);
  if (!geciciSlugMu) return null;
  try {
    const admin = getSupabaseAdmin();
    const { data: magaza } = await admin
      .from("stores")
      .select("id, slug, name, edit_token, user_id, is_demo, shelf_image_url")
      .eq("id", storeId)
      .maybeSingle();
    if (!magaza || magaza.is_demo || magaza.slug !== eskiSlug) return null;
    const gercekAd = String(magaza.name ?? "").trim();
    if (!gercekAd) return null;

    for (const tablo of ENGELLEYICI_TABLOLAR) {
      const { count } = await admin
        .from(tablo)
        .select("store_slug", { count: "exact", head: true })
        .eq("store_slug", eskiSlug);
      if ((count ?? 0) > 0) return null;
    }

    const temelSlug = slugifyTR(gercekAd).slice(0, 50).replace(/-+$/g, "") || "vitrin";
    if (temelSlug === eskiSlug) return null;

    const slugMusaitMi = async (aday: string): Promise<boolean> => {
      if (!aday || aday === eskiSlug) return false;
      const [{ data: mevcut }, { data: silinmis }] = await Promise.all([
        admin.from("stores").select("slug").eq("slug", aday).neq("id", storeId).maybeSingle(),
        admin.from("deleted_store_slugs").select("slug").eq("slug", aday).maybeSingle(),
      ]);
      return !mevcut && !silinmis;
    };

    let yeniSlug = temelSlug;
    if (!(await slugMusaitMi(yeniSlug))) {
      const { data: konum } = await admin
        .from("stores")
        .select("district_name")
        .eq("id", storeId)
        .maybeSingle();
      const ilceSlug = slugifyTR(String(konum?.district_name ?? "").trim())
        .slice(0, 20)
        .replace(/-+$/g, "");
      const ilceliAday = ilceSlug
        ? `${temelSlug.slice(0, 60 - ilceSlug.length - 1).replace(/-+$/g, "")}-${ilceSlug}`
        : "";
      if (ilceliAday && (await slugMusaitMi(ilceliAday))) {
        yeniSlug = ilceliAday;
      } else {
        let bulundu = false;
        for (let sayac = 2; sayac <= 99; sayac++) {
          const ek = `-${sayac}`;
          const sayiliAday = `${temelSlug.slice(0, 60 - ek.length).replace(/-+$/g, "")}${ek}`;
          if (await slugMusaitMi(sayiliAday)) {
            yeniSlug = sayiliAday;
            bulundu = true;
            break;
          }
        }
        if (!bulundu) return null;
      }
    }

    const { error: guncellemeHatasi } = await admin
      .from("stores")
      .update({ slug: yeniSlug })
      .eq("id", storeId)
      .eq("slug", eskiSlug);
    if (guncellemeHatasi) return null;

    for (const tablo of SLUG_FK_TABLOLARI) {
      const { error: fkHatasi } = await admin
        .from(tablo)
        .update({ store_slug: yeniSlug })
        .eq("store_slug", eskiSlug);
      if (fkHatasi) {
        console.error(
          `[taslakSlugYenile] ${tablo} store_slug guncellenemedi:`,
          fkHatasi.message,
        );
      }
    }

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

    const kapakUrl =
      typeof magaza.shelf_image_url === "string" ? magaza.shelf_image_url : "";
    const eskiKapakOnek = `/shelf-images/${eskiSlug}/`;
    if (kapakUrl.includes(eskiKapakOnek)) {
      const kapakParca = kapakUrl.split(eskiKapakOnek)[1] ?? "";
      if (kapakParca) {
        const { error: kapakKopyaHatasi } = await admin.storage
          .from("shelf-images")
          .copy(`${eskiSlug}/${kapakParca}`, `${yeniSlug}/${kapakParca}`);
        if (kapakKopyaHatasi) {
          console.error(
            "[taslakSlugYenile] kapak gorseli kopyalanamadi:",
            kapakKopyaHatasi.message,
          );
        } else {
          const { error: kapakGuncellemeHatasi } = await admin
            .from("stores")
            .update({
              shelf_image_url: kapakUrl.replace(
                eskiKapakOnek,
                `/shelf-images/${yeniSlug}/`,
              ),
            })
            .eq("id", storeId);
          if (kapakGuncellemeHatasi) {
            console.error(
              "[taslakSlugYenile] kapak adresi guncellenemedi:",
              kapakGuncellemeHatasi.message,
            );
          }
        }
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

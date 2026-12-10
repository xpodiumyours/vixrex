import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { KATEGORI_GORSEL_YEDEK_ANAHTARI, resolveBusinessCategory } from "@/lib/businessCategories";

const KATEGORI_GORSEL_SUTUNLARI =
  "id,category_key,category_label,image_type,image_url,thumbnail_url,title,display_order";
const KATEGORI_GORSEL_ONBELLEK_BASLIGI = {
  "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
};

/**
 * Kategori gorsel sablonlarini getir
 * GET /api/category-images?category={category_key}
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");

  if (!category) {
    return NextResponse.json(
      { error: "category parameter required" },
      { status: 400 }
    );
  }

  try {
    const { data, error } = await supabase
      .from("category_image_templates")
      .select(KATEGORI_GORSEL_SUTUNLARI)
      .eq("category_key", category)
      .eq("is_active", true)
      .order("display_order");

    if (error) {
      console.error("Category images fetch error:", error);
      return NextResponse.json(
        { error: "Internal server error" },
        { status: 500 }
      );
    }

    if (category === "diger") {
      const satirlar = data ?? [];
      const { data: seckinKapaklar, error: kapakHatasi } = await supabase
        .from("category_image_templates")
        .select(KATEGORI_GORSEL_SUTUNLARI)
        .eq("image_type", "cover")
        .eq("is_active", true)
        .order("display_order")
        .limit(24);

      if (kapakHatasi) {
        console.error("Category cover templates fetch error:", kapakHatasi);
        return NextResponse.json(
          { error: "Internal server error" },
          { status: 500 }
        );
      }

      const gorulenUrller = new Set<string>();
      const tekilKapaklar = [
        ...satirlar.filter((i) => i.image_type === "cover"),
        ...(seckinKapaklar ?? []),
      ]
        .filter((i) => {
          const url = typeof i?.image_url === "string" ? i.image_url.trim() : "";
          if (!url || gorulenUrller.has(url)) return false;
          gorulenUrller.add(url);
          return true;
        })
        .slice(0, 18);

      const logoPlaceholder = satirlar.filter((i) => i.image_type === "logo_placeholder");
      const gallery = satirlar.filter((i) => i.image_type === "gallery");
      const product = satirlar.filter((i) => i.image_type === "product");

      return NextResponse.json(
        {
          category_key: category,
          category_label: "Hazır Vitrin Görselleri",
          images: {
            cover: tekilKapaklar,
            logo_placeholder: logoPlaceholder,
            gallery,
            product,
          },
          total_count:
            tekilKapaklar.length +
            logoPlaceholder.length +
            gallery.length +
            product.length,
        },
        { headers: KATEGORI_GORSEL_ONBELLEK_BASLIGI },
      );
    }

    let etkinVeri = data ?? [];
    const yedekAnahtar = KATEGORI_GORSEL_YEDEK_ANAHTARI[category];
    if (etkinVeri.length === 0 && yedekAnahtar) {
      const { data: yedekVeri, error: yedekHata } = await supabase
        .from("category_image_templates")
        .select(KATEGORI_GORSEL_SUTUNLARI)
        .eq("category_key", yedekAnahtar)
        .eq("is_active", true)
        .order("display_order");
      if (!yedekHata && yedekVeri && yedekVeri.length > 0) {
        etkinVeri = yedekVeri;
      }
    }

    const cozulenKategori = resolveBusinessCategory(category);
    // image_type'a gore grupla
    const grouped = {
      category_key: category,
      category_label:
        (data ?? []).length > 0
          ? data![0].category_label
          : (cozulenKategori?.label ??
              (etkinVeri.length > 0 ? etkinVeri[0].category_label : category)),
      images: {
        cover: etkinVeri.filter((i) => i.image_type === "cover"),
        logo_placeholder: etkinVeri.filter((i) => i.image_type === "logo_placeholder"),
        gallery: etkinVeri.filter((i) => i.image_type === "gallery"),
        product: etkinVeri.filter((i) => i.image_type === "product"),
      },
      total_count: etkinVeri.length,
    };

    return NextResponse.json(grouped, { headers: KATEGORI_GORSEL_ONBELLEK_BASLIGI });
  } catch (error) {
    console.error("Category images API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * Store'u kategori sablonuyla otomatik doldur
 * POST /api/category-images/apply
 * Body: { store_id, category_key, edit_token, fill_cover?, fill_logo?, fill_gallery?, fill_products? }
 *
 * V-56 Fix: edit_token zorunlu — RPC sahiplik kontrolü için gerektirir.
 * Flutter (auto_fill_service.dart:102) zaten edit_token gönderiyor.
 * Web caller'ları da edit_token sağlamalı.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      store_id,
      category_key,
      edit_token,
      fill_cover = true,
      fill_logo = true,
      fill_gallery = true,
      fill_products = true,
    } = body;

    if (!store_id || !category_key) {
      return NextResponse.json(
        { error: "store_id and category_key required" },
        { status: 400 }
      );
    }

    // V-56: edit_token zorunlu — sahiplik kontrolü RPC içinde yapılır
    // (auth.uid() NULL olduğunda edit_token ile yetki doğrulanır)
    if (
      typeof edit_token !== "string" ||
      edit_token.trim().length < 24
    ) {
      return NextResponse.json(
        { error: "edit_token required (min 24 chars)" },
        { status: 400 }
      );
    }

    let etkinKategoriAnahtari = category_key;
    const yedekPostAnahtar = KATEGORI_GORSEL_YEDEK_ANAHTARI[category_key];
    if (yedekPostAnahtar) {
      const { data: mevcutSablon } = await supabase
        .from("category_image_templates")
        .select("id")
        .eq("category_key", category_key)
        .eq("is_active", true)
        .limit(1);
      if (!mevcutSablon || mevcutSablon.length === 0) {
        etkinKategoriAnahtari = yedekPostAnahtar;
      }
    }

    // RPC fonksiyonunu cagir
    const result = await supabase.rpc("apply_category_template", {
      p_store_id: store_id,
      p_category_key: etkinKategoriAnahtari,
      p_edit_token: edit_token.trim(),
      p_fill_cover: fill_cover,
      p_fill_logo: fill_logo,
      p_fill_gallery: fill_gallery,
      p_fill_products: fill_products,
    });

    if (result.error) {
      console.error("Apply template error:", result.error);
      return NextResponse.json(
        { error: "Internal server error" },
        { status: 500 }
      );
    }

    return NextResponse.json(result.data);
  } catch (error) {
    console.error("Apply template API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

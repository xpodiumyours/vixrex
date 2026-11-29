import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { verifyStoreEditToken } from "@/lib/instagramServer";
import { publishInvoiceProduct } from "@/lib/productCoreServer";
import { tuketicideGorunenler, vitrinOnbelleginiYenile } from "@/lib/vitrinYayinDogrula";

// Fatura taslaklarının AYRI Yayınla ucu (P5 + P6).
//
// "Bilgileri onayla" (/api/products/batch, yayinIstegi yok) yalnız taslak
// kaydeder; bu uç taslağı sunucuda tekrar okuyup görünür yapar. İki giriş
// yolu var: tarayıcı çerezle (verifyOwnerSession), Flutter store
// edit_token ile (verifyStoreEditToken) — /api/fatura-oku ile aynı desen,
// böylece web ve telefon aynı kapıdan yayınlar.
//
// Kapılar publish_invoice_product RPC'sinde veritabanı düzeyinde de yeniden
// okunur; bu uçtaki kontroller erken, anlaşılır hata içindir.

export const dynamic = "force-dynamic";

const YAYIN_ESZAMANLILIK = 5;

interface YayinSonucu {
  id: string;
  durum: "yayinda" | "hazir" | "taslak";
  sebep?: string;
}

interface UrunSatiri {
  id?: string;
  source_type?: string;
  is_visible?: boolean;
}

const URUN_SECIM =
  "id,source_type,is_visible,price_amount,image_urls,stock_quantity,fatura_kanit";

async function urunleriTopluOku(
  admin: ReturnType<typeof getSupabaseAdmin>,
  storeId: string,
  productIds: string[],
): Promise<Map<string, UrunSatiri>> {
  const harita = new Map<string, UrunSatiri>();
  const benzersizIdler = [...new Set(productIds)];

  if (benzersizIdler.length > 1) {
    const secim = admin.from("products").select(URUN_SECIM) as unknown as {
      in?: (
        kolon: string,
        degerler: string[],
      ) => { eq: (kolon: string, deger: string) => Promise<{ data: UrunSatiri[] | null }> };
    };
    if (typeof secim.in === "function") {
      const { data: satirlar } = await secim.in("id", benzersizIdler).eq("store_id", storeId);
      for (const satir of satirlar ?? []) {
        if (satir?.id) harita.set(satir.id, satir);
      }
      return harita;
    }
  }

  await Promise.all(
    benzersizIdler.map(async (id) => {
      const { data: urun } = await admin
        .from("products")
        .select(URUN_SECIM)
        .eq("id", id)
        .eq("store_id", storeId)
        .maybeSingle();
      if (urun) harita.set(id, urun as UrunSatiri);
    }),
  );
  return harita;
}

async function sinirliParalel<T, R>(
  ogeler: T[],
  limit: number,
  isleyici: (oge: T, sira: number) => Promise<R>,
): Promise<R[]> {
  const sonuclar = new Array<R>(ogeler.length);
  let sonraki = 0;
  const isciSayisi = Math.min(limit, ogeler.length);

  await Promise.all(
    Array.from({ length: isciSayisi }, async () => {
      while (sonraki < ogeler.length) {
        const sira = sonraki++;
        sonuclar[sira] = await isleyici(ogeler[sira], sira);
      }
    }),
  );

  return sonuclar;
}

export async function POST(request: NextRequest) {
  let govde: { slug?: unknown; productIds?: unknown; editToken?: unknown };
  try {
    govde = await request.json();
  } catch {
    return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";
  const productIds = Array.isArray(govde.productIds)
    ? govde.productIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
    : [];
  const editTokenGovde = typeof govde.editToken === "string" ? govde.editToken.trim() : "";

  if (!slug) {
    return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 422 });
  }
  if (productIds.length === 0) {
    return NextResponse.json({ hata: "Yayınlanacak ürün belirtilmedi." }, { status: 422 });
  }
  if (productIds.length > 100) {
    return NextResponse.json({ hata: "Tek seferde en fazla 100 ürün yayınlanabilir." }, { status: 422 });
  }

  const cookieStore = await cookies();
  const cerezliOturum = verifyOwnerSession(cookieStore.get(OWNER_SESSION_COOKIE)?.value, slug);

  const admin = getSupabaseAdmin();
  let storeId = "";
  let editToken = "";

  if (cerezliOturum && (await ownerSessionStillActive(admin, cerezliOturum))) {
    storeId = cerezliOturum.storeId;
    const { data: store } = await admin
      .from("stores")
      .select("id, edit_token")
      .eq("id", cerezliOturum.storeId)
      .single();
    if (!store?.edit_token) {
      return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });
    }
    editToken = store.edit_token as string;
  } else if (editTokenGovde) {
    try {
      const store = await verifyStoreEditToken(slug, editTokenGovde);
      storeId = store.id;
      editToken = editTokenGovde;
    } catch {
      return NextResponse.json({ hata: "Oturumun geçersiz veya süresi dolmuş." }, { status: 401 });
    }
    if (!storeId) {
      return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });
    }
  } else {
    return NextResponse.json({ hata: "Oturumun geçersiz veya süresi dolmuş." }, { status: 401 });
  }

  const urunHaritasi = await urunleriTopluOku(admin, storeId, productIds);

  const sonuclar = await sinirliParalel(
    productIds,
    YAYIN_ESZAMANLILIK,
    async (id): Promise<YayinSonucu> => {
      const satir = urunHaritasi.get(id);

      if (!satir) {
        return { id, durum: "taslak", sebep: "Ürün bu vitrine ait değil." };
      }

      if (satir.source_type !== "invoice") {
        return { id, durum: "taslak", sebep: "Bu ürün fatura akışından gelmedi." };
      }

      // Görsel hak durumu publish_invoice_product RPC'sinde denetlenir;
      // üretici görsel izni doğrulanmamışsa kart vitrine açılmaz, "hazir" bekler.
      try {
        const yayin = await publishInvoiceProduct({ admin, productId: id, editToken });
        if (yayin.success && yayin.gorunur === false) {
          return {
            id,
            durum: "hazir",
            sebep: "Kart hazır; üretici görsel izni doğrulanınca vitrinde görünecek.",
          };
        }
        if (yayin.success) {
          return { id, durum: "yayinda" };
        }
        return { id, durum: "taslak", sebep: yayin.hata ?? "Ürün yayınlanamadı." };
      } catch (err) {
        console.error("[fatura-yayinla] publish failed:", err);
        return { id, durum: "taslak", sebep: "Ürün yayınlanamadı." };
      }
    },
  );

  let yayinda = 0;
  let hazir = 0;
  let taslak = 0;
  for (const sonuc of sonuclar) {
    if (sonuc.durum === "yayinda") yayinda += 1;
    else if (sonuc.durum === "hazir") hazir += 1;
    else taslak += 1;
  }

  const yayindakiler = sonuclar.filter((sonuc) => sonuc.durum === "yayinda").map((sonuc) => sonuc.id);
  const gorunum = await tuketicideGorunenler(admin, storeId, yayindakiler);
  let dogrulanamayan = 0;
  if (gorunum) {
    for (const sonuc of sonuclar) {
      if (sonuc.durum !== "yayinda") continue;
      const durum = gorunum.get(sonuc.id);
      if (durum && !durum.gorunur) {
        sonuc.durum = "taslak";
        sonuc.sebep = durum.sebep;
        yayinda -= 1;
        taslak += 1;
      }
    }
  } else {
    dogrulanamayan = yayindakiler.length;
  }
  if (yayinda > 0) vitrinOnbelleginiYenile(slug);

  return NextResponse.json({
    tamam: true,
    yayinda,
    hazir,
    taslak,
    satirlar: sonuclar,
    ...(dogrulanamayan > 0 ? { tuketiciDogrulamasi: "yapilamadi" } : { tuketiciDogrulamasi: "tamam" }),
  });
}

import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import {
  OWNER_SESSION_COOKIE,
  signGuestDeviceBinding,
  signOwnerSession,
  verifyOwnerSession,
} from "@/lib/ownerSession";
import {
  renewOwnerSessionFromBearer,
  renewOwnerSessionFromGuestDevice,
  setGuestDeviceCookie,
  setOwnerSessionCookie,
} from "@/lib/guestDeviceSession";
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { verifyStoreEditToken } from "@/lib/instagramServer";
import { publishInvoiceProduct } from "@/lib/productCoreServer";
import { tuketicideGorunenler } from "@/lib/vitrinYayinDogrula";
import { taslakSluginiYenileVeGorselEsitle } from "@/lib/taslakSlugYenile";
import { triggerEsnafKurumsalYayinOtomasyonu } from "@/lib/esnafYayinOtomasyonu";
import { gorunurUrunSayisi, okuMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface YayinSonucu {
  id: string;
  durum: "yayinda" | "taslak";
  sebep?: string;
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
  let cerezliOturum = verifyOwnerSession(cookieStore.get(OWNER_SESSION_COOKIE)?.value, slug);
  let yeniOturumCerez: string | undefined;

  const admin = getSupabaseAdmin();
  let storeId = "";
  let editToken = "";

  let oturumGecerli = Boolean(cerezliOturum && (await ownerSessionStillActive(admin, cerezliOturum)));
  if (!oturumGecerli && !editTokenGovde) {
    const yenilenen =
      (await renewOwnerSessionFromGuestDevice(cookieStore, slug)) ??
      (await renewOwnerSessionFromBearer(request.headers.get("authorization"), slug));
    if (yenilenen) {
      cerezliOturum = yenilenen.session;
      yeniOturumCerez = yenilenen.yeniCerez;
      oturumGecerli = true;
    }
  }

  if (cerezliOturum && oturumGecerli) {
    storeId = cerezliOturum.storeId;
    const { data: store } = await admin
      .from("stores")
      .select(
        "id, edit_token, created_at, premium_expires_at, plan_tier, extra_invoice_credits, extra_invoice_line_credits",
      )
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

  const paketDurumu = await okuMagazaPaketDurumu(admin, { storeId }).catch(() => null);
  if (!paketDurumu) {
    return NextResponse.json(
      {
        hata: "Mağaza paket durumu şu an doğrulanamıyor, lütfen tekrar deneyin.",
        kod: "PAKET_DOGRULANAMADI",
      },
      { status: 503 },
    );
  }
  let yeniYayinSayisi = productIds.length;
  try {
    const { data: zatenGorunur } = await admin
      .from("products")
      .select("id")
      .eq("store_id", storeId)
      .in("id", productIds)
      .eq("is_visible", true);
    if (Array.isArray(zatenGorunur)) {
      yeniYayinSayisi = Math.max(0, productIds.length - zatenGorunur.length);
    }
  } catch {
    yeniYayinSayisi = productIds.length;
  }
  const mevcutGorunur = await gorunurUrunSayisi(admin, storeId);
  if (mevcutGorunur === null) {
    return NextResponse.json(
      { hata: "Ürün kapasitesi denetlenemedi. Lütfen tekrar dene." },
      { status: 503 },
    );
  }
  let kalanKapasite = Math.max(0, paketDurumu.kotalar.aktifUrun - mevcutGorunur);
  if (yeniYayinSayisi > 0 && kalanKapasite === 0) {
    return NextResponse.json(
      {
        hata: `Görünür ürün sınırınıza ulaştınız (${paketDurumu.kotalar.aktifUrun} ürün). Yeni ürün yayınlamak için paketinizi yükseltin.`,
        kod: "URUN_KAPASITESI_DOLDU",
      },
      { status: 422 },
    );
  }

  const sonuclar: YayinSonucu[] = [];
  let yayinda = 0;
  let taslak = 0;

  for (const id of productIds) {
    const { data: urun } = await admin
      .from("products")
      .select("id,source_type,is_visible,price_amount,image_urls,stock_quantity,fatura_kanit")
      .eq("id", id)
      .eq("store_id", storeId)
      .maybeSingle();

    if (!urun) {
      taslak += 1;
      sonuclar.push({ id, durum: "taslak", sebep: "Ürün bu vitrine ait değil." });
      continue;
    }

    const satir = urun as {
      source_type?: string;
      is_visible?: boolean;
    };

    if (satir.source_type !== "invoice") {
      taslak += 1;
      sonuclar.push({ id, durum: "taslak", sebep: "Bu ürün fatura akışından gelmedi." });
      continue;
    }

    const zatenGorunur = satir.is_visible === true;
    if (!zatenGorunur && kalanKapasite <= 0) {
      taslak += 1;
      sonuclar.push({
        id,
        durum: "taslak",
        sebep: `Görünür ürün sınırına ulaştınız (${paketDurumu.kotalar.aktifUrun} ürün); ürün taslak olarak kaydedildi.`,
      });
      continue;
    }

    try {
      const yayin = await publishInvoiceProduct({ admin, productId: id, editToken });
      if (yayin.success) {
        yayinda += 1;
        if (!zatenGorunur) kalanKapasite = Math.max(0, kalanKapasite - 1);
        sonuclar.push({ id, durum: "yayinda" });
      } else if (String(yayin.hata ?? "").includes("PRODUCT_CAPACITY_EXCEEDED")) {
        return NextResponse.json(
          {
            hata: "Görünür ürün sınırınıza ulaştınız. Yeni ürün yayınlamak için paketinizi yükseltin.",
            kod: "PRODUCT_CAPACITY_EXCEEDED",
          },
          { status: 429 },
        );
      } else {
        taslak += 1;
        sonuclar.push({ id, durum: "taslak", sebep: yayin.hata ?? "Ürün yayınlanamadı." });
      }
    } catch (err) {
      console.error("[fatura-yayinla] publish failed:", err);
      if (err instanceof Error && err.message.includes("PRODUCT_CAPACITY_EXCEEDED")) {
        return NextResponse.json(
          {
            hata: "Görünür ürün sınırınıza ulaştınız. Yeni ürün yayınlamak için paketinizi yükseltin.",
            kod: "PRODUCT_CAPACITY_EXCEEDED",
          },
          { status: 429 },
        );
      }
      taslak += 1;
      sonuclar.push({ id, durum: "taslak", sebep: "Ürün yayınlanamadı." });
    }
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

  let finalSlug = slug;
  let yeniMisafirCerez: string | undefined;
  if (yayinda > 0) {
    const yenilenenSlug = await taslakSluginiYenileVeGorselEsitle(storeId, slug);
    if (yenilenenSlug) {
      finalSlug = yenilenenSlug.yeniSlug;
      try {
        if (cerezliOturum) {
          yeniOturumCerez = signOwnerSession(
            storeId,
            finalSlug,
            cerezliOturum.sessionToken,
          );
        }
        if (!yenilenenSlug.userId && yenilenenSlug.editToken) {
          yeniMisafirCerez = signGuestDeviceBinding(finalSlug, yenilenenSlug.editToken);
        }
      } catch (cerezHatasi) {
        console.error(
          "[fatura-yayinla] yeni slug oturum cerezi imzalanamadi:",
          cerezHatasi instanceof Error ? cerezHatasi.message : "bilinmeyen hata",
        );
      }
    }

    const kesinYayindakiler = sonuclar
      .filter((sonuc) => sonuc.durum === "yayinda")
      .map((sonuc) => sonuc.id);

    await triggerEsnafKurumsalYayinOtomasyonu({
      storeId,
      slug: finalSlug,
      previousSlug: finalSlug !== slug ? slug : null,
      publishedProductIds: kesinYayindakiler,
      triggerAiSeoPriz: true,
      syncFullMerchantCatalog: false,
      admin,
    });
  }

  const response = NextResponse.json({
    tamam: true,
    slug: finalSlug,
    yayinda,
    hazir: 0,
    taslak,
    satirlar: sonuclar,
    ...(dogrulanamayan > 0 ? { tuketiciDogrulamasi: "yapilamadi" } : { tuketiciDogrulamasi: "tamam" }),
  });
  if (yeniOturumCerez) setOwnerSessionCookie(response, yeniOturumCerez);
  if (yeniMisafirCerez) setGuestDeviceCookie(response, yeniMisafirCerez);
  return response;
}

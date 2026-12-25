import { normalizeProductVariants } from "@/lib/productRichData";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import {
  renewOwnerSessionFromBearer,
  renewOwnerSessionFromGuestDevice,
  setOwnerSessionCookie,
} from "@/lib/guestDeviceSession";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import {
  createRichCoreProduct,
  updateRichCoreProduct,
} from "@/lib/productCoreServer";
import { triggerEsnafKurumsalYayinOtomasyonu } from "@/lib/esnafYayinOtomasyonu";
import {
  FATURA_MIN_PRODUCT_IMAGES,
  MIN_PRODUCT_IMAGES,
  normalizeProductImageUrls,
  validateProductImageUrlsAllowingFewerImages,
} from "@/lib/productImagePolicy";
import { productTemplateByKey } from "@/lib/productAttributeSchema";
import { faturaGrupOwnerSenkronu, faturaSahipGuncellemesi, magazaEsnafGorselleriniSuz } from "@/lib/faturaYayinKilidi";
import { cozMagazaPaketDurumu, gorunurUrunKapasitesi } from "@/lib/magazaPaketDurumu";
import { parseProductPriceNumber } from "@/lib/productPrice";
import { eksikZorunluAlanlar, eksikZorunluAlanMesaji } from "@/lib/productRequiredFields";
import {
  categoryTemplateKey,
  cleanAmount,
  cleanNonNegativeInt,
  cleanString,
  markaVeyaMagazaAdi,
  metadataForTemplate,
  urunGirdisiniHazirla,
  validateVariantSet,
  variantsForTemplate,
} from "@/lib/productIntake";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function hasOwn(value: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function sameStringList(left: string[], right: string[]) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function kapasiteHatasiMi(hata: unknown): boolean {
  return hata instanceof Error && hata.message.includes("PRODUCT_CAPACITY_EXCEEDED");
}

function kapasiteAsildiYaniti(): NextResponse {
  return NextResponse.json(
    {
      hata: "Görünür ürün sınırınıza ulaştınız. Yeni ürün yayınlamak için paketinizi yükseltin.",
      kod: "PRODUCT_CAPACITY_EXCEEDED",
    },
    { status: 429 },
  );
}

async function ownerContext(slug: string, request?: NextRequest) {
  const cookieStore = await cookies();
  let admin: ReturnType<typeof getSupabaseAdmin> | null = null;
  let ownerSession = verifyOwnerSession(cookieStore.get(OWNER_SESSION_COOKIE)?.value, slug);
  let yeniOturumCerez: string | undefined;
  let active = false;
  if (ownerSession) {
    admin = getSupabaseAdmin();
    active = await ownerSessionStillActive(admin, ownerSession);
  }
  if (!active) {
    const yenilenen =
      (await renewOwnerSessionFromGuestDevice(cookieStore, slug)) ??
      (request ? await renewOwnerSessionFromBearer(request.headers.get("authorization"), slug) : null);
    if (yenilenen) {
      ownerSession = yenilenen.session;
      yeniOturumCerez = yenilenen.yeniCerez;
      active = true;
    }
  }
  if (!ownerSession || !active) return null;
  if (!admin) admin = getSupabaseAdmin();
  const { data: store } = await admin
    .from("stores")
    .select(
      "id, slug, edit_token, name, is_published, is_demo, google_store_code, created_at, trial_started_at, premium_expires_at, plan_tier, extra_invoice_credits, extra_invoice_line_credits",
    )
    .eq("id", ownerSession.storeId)
    .single();
  if (!store?.id || !store.edit_token) return null;
  return { admin, store, yeniOturumCerez };
}

function finalizeOwnedJson(
  payload: Record<string, unknown>,
  yeniOturumCerez?: string,
  status = 200,
  privateNoStore = false,
) {
  const res = NextResponse.json(payload, { status });
  if (privateNoStore) res.headers.set("Cache-Control", "private, no-store");
  if (yeniOturumCerez) setOwnerSessionCookie(res, yeniOturumCerez);
  return res;
}

export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("slug")?.trim() || "";
  const alisFiyatlariIstegi = request.nextUrl.searchParams.get("alisFiyatlari") === "1";
  if (alisFiyatlariIstegi) {
    if (!slug) {
      return NextResponse.json(
        { hata: "Vitrin zorunludur." },
        { status: 422, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const owned = await ownerContext(slug, request);
    if (!owned) {
      return NextResponse.json(
        { hata: "Oturumun geçersiz veya süresi dolmuş." },
        { status: 401, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const alisFiyatlari: Record<string, number> = {};
    const tutarEkle = (urunIdHam: unknown, tutarHam: unknown) => {
      const urunId = typeof urunIdHam === "string" ? urunIdHam.trim() : "";
      const tutar = typeof tutarHam === "number" ? tutarHam : Number(tutarHam);
      if (!urunId || !Number.isFinite(tutar) || tutar <= 0) return;
      const onceki = alisFiyatlari[urunId];
      if (onceki === undefined || tutar > onceki) {
        alisFiyatlari[urunId] = tutar;
      }
    };

    const [{ data: cekmeceKayitlari }, { data: faturaIsleri }] = await Promise.all([
      owned.admin
        .from("product_purchase_prices")
        .select("product_id,amount")
        .eq("store_id", owned.store.id),
      owned.admin
        .from("invoice_jobs")
        .select("id")
        .eq("store_id", owned.store.id),
    ]);

    for (const kayit of cekmeceKayitlari ?? []) {
      tutarEkle(
        (kayit as { product_id?: unknown }).product_id,
        (kayit as { amount?: unknown }).amount,
      );
    }

    const islemIdleri = (faturaIsleri ?? [])
      .map((is) => (typeof (is as { id?: unknown }).id === "string" ? (is as { id: string }).id.trim() : ""))
      .filter(Boolean);

    const cekmeceUrunIdleri = new Set(Object.keys(alisFiyatlari));

    if (islemIdleri.length > 0) {
      const { data: faturaSatirlari } = await owned.admin
        .from("invoice_job_lines")
        .select("product_id,unit_price")
        .in("job_id", islemIdleri)
        .not("product_id", "is", null);

      for (const satir of faturaSatirlari ?? []) {
        const urunId = (satir as { product_id?: unknown }).product_id;
        if (typeof urunId === "string" && !cekmeceUrunIdleri.has(urunId.trim())) {
          tutarEkle(urunId, (satir as { unit_price?: unknown }).unit_price);
        }
      }
    }

    return finalizeOwnedJson({ tamam: true, alisFiyatlari }, owned.yeniOturumCerez, 200, true);
  }

  const productId = request.nextUrl.searchParams.get("productId")?.trim() || "";
  if (!slug || !productId) {
    return NextResponse.json({ hata: "Vitrin ve ürün ID zorunludur." }, { status: 422 });
  }
  const owned = await ownerContext(slug, request);
  if (!owned) return NextResponse.json({ hata: "Oturumun geçersiz veya süresi dolmuş." }, { status: 401 });

  const { data, error } = await owned.admin
    .from("products")
    .select("id,slug,name,description,price_text,price_amount,currency,image_urls,category_id,stock_status,stock_quantity,brand,barcode,metadata,variants,old_price_amount,badge_tag,fulfillment_region,product_categories(name,product_template_key)")
    .eq("id", productId)
    .eq("store_id", owned.store.id)
    .maybeSingle();
  if (error || !data) return finalizeOwnedJson({ hata: "Ürün bulunamadı." }, owned.yeniOturumCerez, 404);
  return finalizeOwnedJson({ tamam: true, product: data }, owned.yeniOturumCerez);
}

export async function POST(request: NextRequest) {
  let govde: Record<string, unknown>;
  try { govde = await request.json(); } catch { return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 }); }

  const slug = cleanString(govde.slug) || "";
  const name = cleanString(govde.name) || "";
  if (!slug || !name) return NextResponse.json({ hata: "Vitrin ve ürün adı zorunludur." }, { status: 422 });

  const owned = await ownerContext(slug, request);
  if (!owned) return NextResponse.json({ hata: "Oturumun geçersiz veya süresi dolmuş." }, { status: 401 });

  const hazirlik = await urunGirdisiniHazirla({
    admin: owned.admin,
    storeId: owned.store.id,
    storeName: owned.store.name,
    govde,
    gorselPolitikasi: "sahip",
  });
  if (hazirlik.durum === "reddedildi") {
    return NextResponse.json({ hata: hazirlik.sebep }, { status: 422 });
  }
  const eksikFotografSayisi = Math.max(
    0,
    MIN_PRODUCT_IMAGES - hazirlik.girdi.imageUrls.length,
  );
  const gorunur = hazirlik.durum === "hazir";

  if (gorunur) {
    const paketDurumu = cozMagazaPaketDurumu(owned.store);
    const kapasite = await gorunurUrunKapasitesi(
      owned.admin,
      owned.store.id,
      1,
      paketDurumu.kotalar.aktifUrun,
    );
    if (kapasite === "olculemedi") {
      return NextResponse.json(
        { hata: "Ürün kapasitesi denetlenemedi. Lütfen tekrar dene." },
        { status: 503 },
      );
    }
    if (kapasite === "dolu") {
      return NextResponse.json(
        {
          hata: `Görünür ürün sınırınıza ulaştınız (${paketDurumu.kotalar.aktifUrun} ürün). Yeni ürün yayınlamak için paketinizi yükseltin.`,
          kod: "URUN_KAPASITESI_DOLDU",
        },
        { status: 422 },
      );
    }
  }

  try {
    const result = await createRichCoreProduct({
      admin: owned.admin,
      storeId: owned.store.id,
      editToken: owned.store.edit_token,
      name: hazirlik.girdi.name,
      description: hazirlik.girdi.description,
      priceText: hazirlik.girdi.priceText,
      priceAmount: hazirlik.girdi.priceAmount,
      imageUrls: hazirlik.girdi.imageUrls,
      categoryId: hazirlik.girdi.categoryId,
      sourceType: "manual",
      externalProductId: "",
      oldPriceAmount: cleanAmount(govde.oldPriceAmount),
      badgeTag: cleanString(govde.badgeTag),
      fulfillmentRegion: cleanString(govde.fulfillmentRegion),
      brand: hazirlik.girdi.brand,
      barcode: hazirlik.girdi.barcode,
      stockQuantity: hazirlik.girdi.stockQuantity,
      stockStatus: hazirlik.girdi.stockStatus,
      metadata: hazirlik.girdi.metadata,
      variants: hazirlik.girdi.variants,
      isVisible: gorunur,
    });
    if (owned.store.is_published === true && owned.store.is_demo !== true) {
      await triggerEsnafKurumsalYayinOtomasyonu({
        storeId: owned.store.id,
        slug: owned.store.slug,
        publishedProductIds: gorunur ? [result.id] : [],
        publishedProductSlugs: gorunur && result.slug ? [result.slug] : [],
        triggerAiSeoPriz: gorunur,
        syncFullMerchantCatalog: false,
        admin: owned.admin,
      });
    }
    return finalizeOwnedJson(
      {
        tamam: true,
        id: result.id,
        slug: result.slug,
        taslak: !gorunur,
        eksikFotografSayisi,
        eksik: gorunur ? undefined : hazirlik.eksik,
      },
      owned.yeniOturumCerez,
    );
  } catch (err) {
    console.error("[products] create failed:", err);
    if (kapasiteHatasiMi(err)) return kapasiteAsildiYaniti();
    return NextResponse.json({ hata: "Ürün oluşturulamadı." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  let govde: Record<string, unknown>;
  try { govde = await request.json(); } catch { return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 }); }

  const productId = cleanString(govde.productId) || "";
  const slug = cleanString(govde.slug) || "";
  if (!productId || !slug) return NextResponse.json({ hata: "Ürün ID ve vitrin zorunludur." }, { status: 422 });

  const owned = await ownerContext(slug, request);
  if (!owned) return NextResponse.json({ hata: "Oturumun geçersiz veya süresi dolmuş." }, { status: 401 });

  const { data: current } = await owned.admin
    .from("products")
    .select("slug,name,description,price_text,price_amount,category_id,metadata,variants,brand,barcode,external_product_id,stock_quantity,stock_status,image_urls,old_price_amount,badge_tag,fulfillment_region,source_type,is_visible,fatura_kanit")
    .eq("id", productId)
    .eq("store_id", owned.store.id)
    .maybeSingle();
  if (!current) return NextResponse.json({ hata: "Ürün bulunamadı." }, { status: 404 });

  // Fatura taslağı sıradan düzenlemeyle yayına çıkmaz (bayrak aşağıda,
  // görünürlük hesabının yanında uygulanır). Geçerli yayındaki fatura
  // ürünü de sıradan düzenlemeyle taslağa düşmez.
  const faturaSatiri = (current as { source_type?: string }).source_type === "invoice";
  const faturaTaslak = faturaSatiri && (current as { is_visible?: boolean }).is_visible !== true;

  const currentImageUrls = normalizeProductImageUrls(current.image_urls);
  const requestedImageUrls = hasOwn(govde, "imageUrls")
    ? normalizeProductImageUrls(govde.imageUrls)
    : currentImageUrls;
  const imageListChanged = !sameStringList(requestedImageUrls, currentImageUrls);
  let imageUrls = currentImageUrls;
  let gorunurlukYenidenHesaplanacak = false;
  if (imageListChanged) {
    const imageValidation = validateProductImageUrlsAllowingFewerImages(govde.imageUrls);
    if (!imageValidation.ok) {
      return NextResponse.json({ hata: imageValidation.error ?? "Ürün fotoğrafları geçersiz." }, { status: 422 });
    }
    imageUrls = imageValidation.imageUrls;
    gorunurlukYenidenHesaplanacak = true;
  }
  // Fatura taslağı: fotoğraf tamamlansa bile görünürlük korunur (taslak
  // kalır); yalnız /api/fatura-yayinla görünür yapar. Böylece eski sürüm,
  // toplu düzenleme veya fotoğraf ekleme kapıyı atlayamaz.
  if (faturaTaslak) {
    gorunurlukYenidenHesaplanacak = false;
  }
  const enAzGorsel = faturaSatiri ? FATURA_MIN_PRODUCT_IMAGES : MIN_PRODUCT_IMAGES;
  const eksikFotografSayisi = Math.max(0, enAzGorsel - imageUrls.length);

  const categoryId = hasOwn(govde, "categoryId")
    ? cleanString(govde.categoryId) || ""
    : cleanString(current.category_id) || "";
  const templateKey = await categoryTemplateKey(owned.admin, owned.store.id, categoryId);
  if (!templateKey) return NextResponse.json({ hata: "Kategori bu vitrine ait değil veya ürün tipi geçersiz." }, { status: 422 });
  const template = productTemplateByKey(templateKey);
  if (!template) return NextResponse.json({ hata: "Ürün tipi geçersiz." }, { status: 422 });
  const isService = template.itemKind === "service";

  const metadataInput = hasOwn(govde, "metadata") ? govde.metadata : current.metadata;
  const metadata = metadataForTemplate(faturaSatiri
    ? { ...(metadataInput && typeof metadataInput === "object" ? metadataInput : {}), lunaInvoice: true }
    : metadataInput, templateKey);
  if (!metadata) return NextResponse.json({ hata: "Ürün detayları kategori tipiyle uyuşmuyor." }, { status: 422 });
  const variantInput = hasOwn(govde, "variants") ? govde.variants : current.variants;
  const variants = faturaSatiri
    ? normalizeProductVariants(variantInput, true)
    : variantsForTemplate(variantInput, templateKey, imageUrls);

  const name = hasOwn(govde, "name") ? cleanString(govde.name) || "" : cleanString(current.name) || "";
  if (!name) return NextResponse.json({ hata: "Ürün adı zorunludur." }, { status: 422 });
  const description = hasOwn(govde, "description")
    ? typeof govde.description === "string" ? govde.description.trim() : ""
    : typeof current.description === "string" ? current.description.trim() : "";
  const priceText = hasOwn(govde, "priceText")
    ? typeof govde.priceText === "string" ? govde.priceText.trim() : ""
    : typeof current.price_text === "string" ? current.price_text.trim() : "";
  const priceAmount = hasOwn(govde, "priceAmount")
    ? cleanAmount(govde.priceAmount)
    : hasOwn(govde, "priceText")
      ? parseProductPriceNumber(priceText)
      : cleanAmount(current.price_amount);
  const stockQuantity = isService
    ? null
    : hasOwn(govde, "stockQuantity")
      ? cleanNonNegativeInt(govde.stockQuantity)
      : cleanNonNegativeInt(current.stock_quantity);
  const stockStatus = isService
    ? ""
    : hasOwn(govde, "stockStatus")
      ? cleanString(govde.stockStatus) || "Mevcut"
      : cleanString(current.stock_status) || "Mevcut";
  const brand = isService
    ? null
    : markaVeyaMagazaAdi(
        hasOwn(govde, "brand") ? govde.brand : current.brand,
        templateKey,
        owned.store.name,
      );
  const barcode = isService
    ? null
    : hasOwn(govde, "barcode")
      ? cleanString(govde.barcode)
      : cleanString(current.barcode);
  const oldPriceAmount = hasOwn(govde, "oldPriceAmount")
    ? cleanAmount(govde.oldPriceAmount)
    : cleanAmount(current.old_price_amount);
  const badgeTag = hasOwn(govde, "badgeTag")
    ? cleanString(govde.badgeTag)
    : cleanString(current.badge_tag);
  const fulfillmentRegion = hasOwn(govde, "fulfillmentRegion")
    ? cleanString(govde.fulfillmentRegion)
    : cleanString(current.fulfillment_region);
  const variantError = faturaSatiri ? null : validateVariantSet(variants, barcode);
  if (variantError) return NextResponse.json({ hata: variantError }, { status: 422 });

  const eksikMesaji = faturaSatiri ? "" : eksikZorunluAlanMesaji(
    eksikZorunluAlanlar({ templateKey, brand, metadata, variants }),
  );
  if (eksikMesaji) return NextResponse.json({ hata: eksikMesaji }, { status: 422 });

  const gorunurHaleGelecek =
    (current as { is_visible?: boolean }).is_visible !== true &&
    !faturaTaslak &&
    gorunurlukYenidenHesaplanacak &&
    eksikFotografSayisi === 0;
  if (gorunurHaleGelecek) {
    const paketDurumu = cozMagazaPaketDurumu(owned.store);
    const kapasite = await gorunurUrunKapasitesi(
      owned.admin,
      owned.store.id,
      1,
      paketDurumu.kotalar.aktifUrun,
    );
    if (kapasite === "olculemedi") {
      return NextResponse.json(
        { hata: "Ürün kapasitesi denetlenemedi. Lütfen tekrar dene." },
        { status: 503 },
      );
    }
    if (kapasite === "dolu") {
      return NextResponse.json(
        {
          hata: `Görünür ürün sınırınıza ulaştınız (${paketDurumu.kotalar.aktifUrun} ürün). Yeni ürün yayınlamak için paketinizi yükseltin.`,
          kod: "URUN_KAPASITESI_DOLDU",
        },
        { status: 422 },
      );
    }
  }

  try {
    await updateRichCoreProduct({
      admin: owned.admin,
      productId,
      editToken: owned.store.edit_token,
      name,
      description,
      priceText,
      priceAmount,
      imageUrls,
      categoryId,
      stockStatus,
      stockQuantity,
      oldPriceAmount,
      badgeTag,
      fulfillmentRegion,
      brand,
      barcode,
      metadata,
      variants,
      isVisible: gorunurlukYenidenHesaplanacak ? eksikFotografSayisi === 0 : undefined,
    });

    if (faturaSatiri && (hasOwn(govde, "priceText") || hasOwn(govde, "stockQuantity") || hasOwn(govde, "imageUrls"))) {
      const faturaKanitGirdi = (current as { fatura_kanit?: Record<string, unknown> | null }).fatura_kanit ?? null;
      const satirId = typeof faturaKanitGirdi?.satirId === "string" ? faturaKanitGirdi.satirId : "";
      if (satirId) {
        const grupSatirIdleri = Array.isArray(faturaKanitGirdi?.satirIdler)
          ? faturaKanitGirdi.satirIdler.filter((id): id is string => typeof id === "string" && id.trim() !== "")
          : [];
        const tumSatirIdleri = Array.from(new Set([satirId, ...grupSatirIdleri]));
        const { data: satirlar, error: satirHata } = await owned.admin
          .from("invoice_job_lines")
          .select("id,line_index,job_id,owner_state,product_id")
          .in("id", tumSatirIdleri);
        if (satirHata || !Array.isArray(satirlar) || satirlar.length === 0) {
          console.error("[products] invoice line read failed:", satirHata);
          return NextResponse.json({ hata: "Ürün güncellenemedi." }, { status: 500 });
        }
        const esnafGorselleri = magazaEsnafGorselleriniSuz(
          [...imageUrls, ...currentImageUrls],
          owned.store.slug,
        );
        let faturaKanitGuncellemesi: Record<string, unknown> | null = null;
        const anaSatir = satirlar.find(
          (satir) => (satir as { id?: string }).id === satirId,
        ) as { id: string; owner_state?: Record<string, unknown> | null } | undefined;
        const anaMevcutSahip = anaSatir?.owner_state
          ? {
              ...anaSatir.owner_state,
              esnafGorselleri: magazaEsnafGorselleriniSuz(
                anaSatir.owner_state.esnafGorselleri,
                owned.store.slug,
              ),
            }
          : null;
        const anaGuncelleme = faturaSahipGuncellemesi({
          priceAmount,
          stockQuantity,
          mevcutOwnerState: anaMevcutSahip,
          mevcutFaturaKanit: faturaKanitGirdi ?? {},
          esnafGorselleri,
        });
        for (const satir of satirlar) {
          const satirKayit = satir as { id: string; owner_state?: Record<string, unknown> | null };
          const mevcutSahip = satirKayit.owner_state
            ? {
                ...satirKayit.owner_state,
                esnafGorselleri: magazaEsnafGorselleriniSuz(
                  satirKayit.owner_state.esnafGorselleri,
                  owned.store.slug,
                ),
              }
            : null;
          let ownerState: Record<string, unknown> | null;
          if (anaGuncelleme) {
            ownerState =
              satirKayit.id === satirId
                ? anaGuncelleme.ownerState
                : faturaGrupOwnerSenkronu(mevcutSahip, esnafGorselleri);
          } else if (mevcutSahip) {
            const mevcutGorseller = Array.isArray(mevcutSahip.esnafGorselleri)
              ? mevcutSahip.esnafGorselleri.filter(
                  (gorsel): gorsel is string => typeof gorsel === "string",
                )
              : [];
            ownerState = {
              ...mevcutSahip,
              esnafGorselleri: Array.from(new Set([...mevcutGorseller, ...esnafGorselleri])),
            };
          } else {
            ownerState = null;
          }
          if (!ownerState) continue;
          const { error: satirGuncellemeHata } = await owned.admin
            .from("invoice_job_lines")
            .update({ owner_state: ownerState })
            .eq("id", satirKayit.id);
          if (satirGuncellemeHata) {
            console.error("[products] invoice line sync failed:", satirGuncellemeHata);
            return NextResponse.json({ hata: "Ürün güncellenemedi." }, { status: 500 });
          }
          if (satirKayit.id === satirId && anaGuncelleme) {
            faturaKanitGuncellemesi = {
              ...(faturaKanitGirdi ?? {}),
              esnafOnayladi: true,
            };
          }
        }
        if (faturaKanitGuncellemesi) {
          const { error: kanitGuncellemeHata } = await owned.admin
            .from("products")
            .update({ fatura_kanit: faturaKanitGuncellemesi })
            .eq("id", productId)
            .eq("store_id", owned.store.id);
          if (kanitGuncellemeHata) {
            console.error("[products] invoice sync failed:", kanitGuncellemeHata);
            return NextResponse.json({ hata: "Ürün güncellenemedi." }, { status: 500 });
          }
        }
      }
    }

    const gorunurKayit = faturaTaslak
      ? false
      : gorunurlukYenidenHesaplanacak
        ? eksikFotografSayisi === 0
        : (current as { is_visible?: boolean }).is_visible === true;
    if (owned.store.is_published === true && owned.store.is_demo !== true) {
      const urunSlug = cleanString((current as { slug?: string | null }).slug) || "";
      await triggerEsnafKurumsalYayinOtomasyonu({
        storeId: owned.store.id,
        slug: owned.store.slug,
        publishedProductIds: gorunurKayit ? [productId] : [],
        publishedProductSlugs: urunSlug ? [urunSlug] : [],
        triggerAiSeoPriz: gorunurKayit,
        syncFullMerchantCatalog: false,
        admin: owned.admin,
      });
    }

    return finalizeOwnedJson(
      {
        tamam: true,
        // Fatura taslağı fotoğrafı tam olsa da taslaktır; yalnız Yayınla açar.
        taslak: faturaTaslak ? true : eksikFotografSayisi > 0,
        eksikFotografSayisi,
      },
      owned.yeniOturumCerez,
    );
  } catch (err) {
    console.error("[products] update failed:", err);
    if (kapasiteHatasiMi(err)) return kapasiteAsildiYaniti();
    return NextResponse.json({ hata: "Ürün güncellenemedi." }, { status: 500 });
  }
}

export const PUT = PATCH;

export async function DELETE(request: NextRequest) {
  let govde: Record<string, unknown>;
  try { govde = await request.json(); } catch { return NextResponse.json({ hata: "Ge\u00e7ersiz istek." }, { status: 400 }); }

  const productId = cleanString(govde.productId) || "";
  const slug = cleanString(govde.slug) || "";
  if (!productId || !slug) return NextResponse.json({ hata: "\u00dcr\u00fcn ID ve vitrin zorunludur." }, { status: 422 });

  const owned = await ownerContext(slug, request);
  if (!owned) return NextResponse.json({ hata: "Oturumun ge\u00e7ersiz veya s\u00fcresi dolmu\u015f." }, { status: 401 });

  try {
    const { data: mevcut } = await owned.admin
      .from("products")
      .select("slug")
      .eq("id", productId)
      .eq("store_id", owned.store.id)
      .maybeSingle();
    const urunSlug = cleanString((mevcut as { slug?: string | null } | null)?.slug) || "";

    const { error } = await owned.admin.rpc("delete_store_product", {
      p_product_id: productId,
      p_edit_token: owned.store.edit_token,
    });
    if (error) return NextResponse.json({ hata: "\u00dcr\u00fcn silinemedi." }, { status: 500 });

    if (owned.store.is_published === true && owned.store.is_demo !== true) {
      await triggerEsnafKurumsalYayinOtomasyonu({
        storeId: owned.store.id,
        slug: owned.store.slug,
        publishedProductSlugs: urunSlug ? [urunSlug] : [],
        triggerAiSeoPriz: false,
        syncFullMerchantCatalog: false,
        admin: owned.admin,
      });
    }

    return finalizeOwnedJson({ tamam: true }, owned.yeniOturumCerez);
  } catch (err) {
    console.error("[products] delete failed:", err);
    return NextResponse.json({ hata: "\u00dcr\u00fcn silinemedi." }, { status: 500 });
  }
}

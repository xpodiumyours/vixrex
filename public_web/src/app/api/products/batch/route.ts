import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { renewOwnerSessionFromBearer, renewOwnerSessionFromGuestDevice, setOwnerSessionCookie } from "@/lib/guestDeviceSession";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import {
  createRichCoreProduct,
  publishInvoiceProduct,
  updateRichCoreProduct,
} from "@/lib/productCoreServer";
import {
  faturaUrununuKaydet,
  mevcutUrunuOku,
  satiriDogrula,
  satiriUrunleBagla,
  urunuGeriAl,
} from "@/lib/faturaUrunBaglantisi";
import { urunGirdisiniHazirla } from "@/lib/productIntake";
import { faturaKanitYazisiHazirla } from "@/lib/faturaYayinKilidi";
import { durumGecerliMi, yayinEksikleri } from "@/lib/faturaKartDurumu";
import { FATURA_MIN_PRODUCT_IMAGES, yonetilenUrunGorseliMi } from "@/lib/productImagePolicy";
import { kayitliFaturaKatalogunuUygula, faturaUrunGorselleriniAktar } from "@/lib/faturaUrunHazirlama";
import { faturaUrunBasliginiZenginlestir } from "@/lib/faturaUrunIcerigi";
import {
  bedensizTemizUrunAdi,
  faturaVaryantiOlustur,
  faturaVaryantlariniBirlestir,
  gecerliBedenMi,
  kokModelKoduCoz,
} from "@/lib/faturaKokModel";
import { tuketicideGorunenler } from "@/lib/vitrinYayinDogrula";
import { triggerEsnafKurumsalYayinOtomasyonu } from "@/lib/esnafYayinOtomasyonu";
import { cozMagazaPaketDurumu, gorunurUrunSayisi } from "@/lib/magazaPaketDurumu";

/**
 * Toplu ürün oluşturma API'si.
 *
 * POST: Birden fazla ürünü tek seferde oluşturur.
 *
 */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Fatura fotoğrafından gelen satırların kaynak etiketi. */
const FATURA_KAYNAGI = "invoice";
const ESZAMANLI_BATCH = 5;

async function mevcutDepoGorselleriniOku(
  admin: ReturnType<typeof getSupabaseAdmin>,
  storeId: string,
  urunId: string,
): Promise<{
  imageUrls: string[];
  gorselDurumu: string;
  gorselKaynaklari: Array<Record<string, unknown>>;
} | null> {
  try {
    const { data, error } = await admin
      .from("products")
      .select("id, image_urls, fatura_kanit")
      .eq("id", urunId)
      .eq("store_id", storeId)
      .maybeSingle();
    if (error || !data || typeof data !== "object") return null;
    const kayit = data as {
      image_urls?: unknown;
      fatura_kanit?: unknown;
    };
    const mevcutManaged = Array.isArray(kayit.image_urls)
      ? kayit.image_urls.filter(
          (u): u is string => typeof u === "string" && yonetilenUrunGorseliMi(u),
        )
      : [];
    if (mevcutManaged.length === 0) return null;
    const kanit =
      kayit.fatura_kanit && typeof kayit.fatura_kanit === "object"
        ? (kayit.fatura_kanit as Record<string, unknown>)
        : null;
    const gorselKaynaklari = Array.isArray(kanit?.gorselKaynaklari)
      ? kanit.gorselKaynaklari.filter(
          (k): k is Record<string, unknown> => Boolean(k && typeof k === "object"),
        )
      : [];
    const gorselDurumu =
      typeof kanit?.gorselDurumu === "string" && kanit.gorselDurumu.trim()
        ? kanit.gorselDurumu.trim()
        : "depoda";
    return {
      imageUrls: mevcutManaged,
      gorselDurumu,
      gorselKaynaklari,
    };
  } catch {
    return null;
  }
}

function pozitifSayi(value: unknown): number | null {
  const sayi =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value.trim().replace(",", "."))
        : NaN;
  return Number.isFinite(sayi) && sayi > 0 ? sayi : null;
}

function faturaKapisiSebebi(args: {
  hazirlik: { durum: string; eksik?: string };
  faturaKaynakli: boolean;
  faturaEksikleri: string[];
  yayinIstegi: boolean;
}): string {
  if (!args.faturaKaynakli && args.hazirlik.durum === "taslak" && args.hazirlik.eksik) return args.hazirlik.eksik;
  if (args.faturaKaynakli && args.faturaEksikleri.length > 0) {
    return args.faturaEksikleri[0];
  }
  if (args.faturaKaynakli && !args.yayinIstegi) {
    return "Yayın onayı verilmedi; ürün taslak kaydedildi.";
  }
  return "Görünürlük kapalı istendi.";
}

interface ProductBatchItem {
  name?: string;
  description?: string;
  price_text?: string;
  priceText?: string;
  category_id?: string;
  categoryId?: string;
  image_urls?: string[];
  imageUrls?: string[];
  source_type?: string;
  sourceType?: string;
  sort_order?: number;
  sortOrder?: number;
  isVisible?: boolean;
  brand?: unknown;
  barcode?: unknown;
  stockQuantity?: unknown;
  stockStatus?: unknown;
  metadata?: unknown;
  variants?: unknown;
  externalProductId?: string;
  /** Faturadan gelen satırlarda esnafın açık bilgi onayı (taslak kaydı). */
  ownerApproved?: boolean;
  /**
   * Faturadan gelen satırlarda esnafın ayrı Yayınla onayı. Yalnız true ise
   * ve bütün kapılar geçerse ürün görünür olur; yoksa taslak kaydedilir.
   * Bilgileri onayla ile Yayınla iki ayrı eylemdir.
   */
  yayinIstegi?: boolean;
  /** Eski istemciler gönderir. Kapı buna bakmaz; stok faturadaki adettir. */
  stokOnaylandi?: boolean;
  gorselKaynagi?: string;
  islemKimligi?: string;
  satirSirasi?: number;
  /** Satırın kanıt durumu. Yalnız "kanitli" satır yayına çıkar. */
  kartDurumu?: unknown;
  /** Faturadaki birim alış fiyatı. Karta yazılmaz, müşteriye gösterilmez. */
  purchasePriceAmount?: unknown;
}

interface SatirSonucu {
  sira: number;
  ad: string;
  durum: "yayinda" | "hazir" | "taslak" | "atlandi";
  sebep?: string;
  id?: string;
  kayit?: "yeni" | "guncellendi" | "mevcut";
  gorsel?: string | null;
}

export async function POST(request: NextRequest) {
  let govde: { slug?: unknown; products?: unknown; editToken?: unknown };
  try {
    govde = await request.json();
  } catch {
    return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";
  if (!slug) {
    return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 422 });
  }

  if (!Array.isArray(govde.products) || govde.products.length === 0) {
    return NextResponse.json({ hata: "En az bir ürün belirtilmeli." }, { status: 422 });
  }

  if (govde.products.length > 100) {
    return NextResponse.json({ hata: "Tek seferde en fazla 100 ürün yüklenebilir." }, { status: 422 });
  }

  const cookieStore = await cookies();
  const ownerSessionCookie = cookieStore.get(OWNER_SESSION_COOKIE)?.value;
  const cerezliOturum = verifyOwnerSession(ownerSessionCookie, slug);
  const editTokenGovde = typeof govde.editToken === "string" ? govde.editToken.trim() : "";
  const admin = getSupabaseAdmin();
  let yeniOturumCerez: string | undefined;
  let ownerSession: { storeId: string } | null =
    cerezliOturum && await ownerSessionStillActive(admin, cerezliOturum)
      ? cerezliOturum
      : null;
  if (!ownerSession && !editTokenGovde) {
    const yenilenen =
      (await renewOwnerSessionFromGuestDevice(cookieStore, slug)) ??
      (await renewOwnerSessionFromBearer(request.headers.get("authorization"), slug));
    if (yenilenen) {
      ownerSession = yenilenen.session;
      yeniOturumCerez = yenilenen.yeniCerez;
    }
  }
  if (!ownerSession && editTokenGovde) {
    try {
      const { verifyStoreEditToken } = await import("@/lib/instagramServer");
      const dogrulanan = await verifyStoreEditToken(slug, editTokenGovde);
      if (dogrulanan.id) ownerSession = { storeId: dogrulanan.id };
    } catch {
      ownerSession = null;
    }
  }
  if (!ownerSession) {
    return NextResponse.json(
      { hata: "Oturumun geçersiz veya süresi dolmuş." },
      { status: 401 }
    );
  }

  const { data: store } = await admin
    .from("stores")
    .select(
      "id, edit_token, name, created_at, trial_started_at, premium_expires_at, plan_tier, extra_invoice_credits, extra_invoice_line_credits",
    )
    .eq("id", ownerSession.storeId)
    .single();

  if (!store?.edit_token) {
    return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });
  }
  const aktifStore = store;
  const paketDurumu = cozMagazaPaketDurumu(aktifStore);
  const mevcutGorunurSayisi = await gorunurUrunSayisi(admin, aktifStore.id);
  let kalanGorunurSlot = Math.max(
    0,
    paketDurumu.kotalar.aktifUrun - (mevcutGorunurSayisi ?? paketDurumu.kotalar.aktifUrun),
  );
  const kapasiteSebebi =
    "Görünür ürün sınırı doldu. Yeni ürün yayınlamak için mağaza paketinizi yükseltin.";

  function gorunurSlotAl(): boolean {
    if (kalanGorunurSlot > 0) {
      kalanGorunurSlot -= 1;
      return true;
    }
    return false;
  }

  const sablonOnbellegi = new Map<string, string | null>();
  const lunaKategoriOnbellegi = new Map<string, { id: string; templateKey: string }>();
  let kapasiteAsildi = false;

  async function tekSatiriIsle(index: number, ham: ProductBatchItem): Promise<SatirSonucu> {
    const ad = (ham.name || "").trim();
    const satirGovdesi: Record<string, unknown> = {
      name: ad,
      description: ham.description ?? "",
      priceText: ham.priceText ?? ham.price_text ?? "",
      categoryId: (ham.sourceType || ham.source_type || "").trim() === FATURA_KAYNAGI
        ? "" : ham.categoryId ?? ham.category_id ?? "",
      imageUrls: ham.imageUrls ?? ham.image_urls ?? [],
      brand: ham.brand,
      barcode: ham.barcode,
      stockQuantity: ham.stockQuantity,
      stockStatus: ham.stockStatus,
      metadata: (ham.sourceType || ham.source_type || "").trim() === FATURA_KAYNAGI
        ? { ...(ham.metadata ?? {}), lunaInvoice: true } : ham.metadata,
      variants: ham.variants,
    };

    const hazirlik = await urunGirdisiniHazirla({
      admin,
      storeId: aktifStore.id,
      storeName: aktifStore.name,
      govde: satirGovdesi,
      gorselPolitikasi: "toplu",
      lunaVaryantlariniKoru: (ham.sourceType || ham.source_type || "").trim() === FATURA_KAYNAGI,
      enAzGorsel:
        (ham.sourceType || ham.source_type || "").trim() === FATURA_KAYNAGI
          ? FATURA_MIN_PRODUCT_IMAGES
          : undefined,
      sablonOnbellegi,
    });

    if (hazirlik.durum === "reddedildi") {
      return { sira: index, ad, durum: "atlandi", sebep: hazirlik.sebep };
    }

    const kaynak = (ham.sourceType || ham.source_type || "bulk_import").trim();

    // Faturadan gelen satır, fotoğrafı ve zorunlu alanları tam olsa bile
    // kendiliğinden yayına çıkmaz: esnaf satış fiyatını girmeli, kartı
    // açıkça onaylamalı VE ayrıca Yayınla demeli. Bilgileri onayla yalnız
    // taslak kaydeder. Fatura alış fiyatı satış fiyatı yerine geçmez.
    const faturaKaynakli = kaynak === FATURA_KAYNAGI;
    const esnafOnayladi = ham.ownerApproved === true;
    const stokOnaylandi = ham.stokOnaylandi === true;
    const iddiaDurumu = durumGecerliMi(ham.kartDurumu) ? ham.kartDurumu : "eksik";
    const dogrulanmis = faturaKaynakli
      ? await satiriDogrula(
          admin,
          aktifStore.id,
          { islemKimligi: ham.islemKimligi, satirSirasi: ham.satirSirasi },
          iddiaDurumu,
        )
      : null;
    if (faturaKaynakli && !dogrulanmis) {
      return { sira: index, ad, durum: "atlandi", sebep: "Fatura satırı doğrulanamadı; tekrar dene." };
    }
    if (dogrulanmis) {
      const hata = await kayitliFaturaKatalogunuUygula({
        admin, storeId: aktifStore.id, editToken: aktifStore.edit_token,
        girdi: hazirlik.girdi, satir: dogrulanmis, kategoriOnbellegi: lunaKategoriOnbellegi,
      });
      if (hata) {
        return { sira: index, ad, durum: "atlandi", sebep: hata };
      }
      const aktifBeden = (dogrulanmis.beden || String(dogrulanmis.katalog?.beden ?? "")).trim();
      const cokluVaryant = hazirlik.girdi.variants.length > 1;
      const temizBaslik = cokluVaryant
        ? bedensizTemizUrunAdi(hazirlik.girdi.name, aktifBeden)
        : hazirlik.girdi.name;
      hazirlik.girdi.name = faturaUrunBasliginiZenginlestir(temizBaslik, {
        varyant: dogrulanmis.varyant || dogrulanmis.katalog?.varyant,
        beden: cokluVaryant ? undefined : aktifBeden,
        gramaj: dogrulanmis.katalog?.gramaj,
      });
    }
    const kartDurumu = faturaKaynakli ? (dogrulanmis?.sonuc ?? "eksik") : iddiaDurumu;
    const yayinIstegi = ham.yayinIstegi === true;

    const ureticiGorselVar = false;
    const mevcutGorselKaydi =
      faturaKaynakli && dogrulanmis?.urunId
        ? await mevcutDepoGorselleriniOku(admin, aktifStore.id, dogrulanmis.urunId)
        : null;
    const mevcutDepoKumesi = new Set(mevcutGorselKaydi?.imageUrls ?? []);
    const yeniEsnafGorseliVar = hazirlik.girdi.imageUrls.some(
      (url) => yonetilenUrunGorseliMi(url) && !mevcutDepoKumesi.has(url),
    );
    const izinliDisGorselVar = Array.from(dogrulanmis?.izinliGorseller ?? []).some(
      (url) => !yonetilenUrunGorseliMi(url),
    );
    const mevcutKanitEksikYeniIzinVar =
      (mevcutGorselKaydi?.gorselKaynaklari.length ?? 0) === 0 && izinliDisGorselVar;
    const depoGorselleriYenidenKullan =
      Boolean(mevcutGorselKaydi) &&
      (mevcutGorselKaydi?.imageUrls.length ?? 0) > 0 &&
      !yeniEsnafGorseliVar &&
      !mevcutKanitEksikYeniIzinVar;

    let urunGorselleri: string[];
    let gorselDurumu: string;
    let gorselKaynaklari: Array<Record<string, unknown>>;
    let taslakSebebi: string | null = null;

    if (dogrulanmis && depoGorselleriYenidenKullan && mevcutGorselKaydi) {
      urunGorselleri = mevcutGorselKaydi.imageUrls;
      gorselDurumu = mevcutGorselKaydi.gorselDurumu;
      gorselKaynaklari = mevcutGorselKaydi.gorselKaynaklari;
      const depoEsleme = new Map(
        gorselKaynaklari.map((k) => [
          String(k.kaynakGorsel || ""),
          String(k.depoUrl || ""),
        ]),
      );
      hazirlik.girdi.variants = hazirlik.girdi.variants.map((variant) => ({
        ...variant,
        imageUrls: variant.imageUrls
          ?.map((url) => depoEsleme.get(url) || (yonetilenUrunGorseliMi(url) ? url : ""))
          .filter(Boolean),
      }));
    } else if (dogrulanmis) {
      const aktarilan = await faturaUrunGorselleriniAktar({
        admin,
        slug,
        girdi: hazirlik.girdi,
        satir: dogrulanmis,
      });
      urunGorselleri = aktarilan.urunGorselleri;
      gorselDurumu = aktarilan.gorselDurumu;
      gorselKaynaklari = aktarilan.gorselKaynaklari;
      taslakSebebi = aktarilan.taslakSebebi;
    } else {
      urunGorselleri = hazirlik.girdi.imageUrls;
      gorselDurumu = "";
      gorselKaynaklari = [];
    }
    const onizlemeGorseli = faturaKaynakli
      ? urunGorselleri.find((adres) => yonetilenUrunGorseliMi(adres)) ?? null
      : null;

    const sablonTam = Boolean(faturaKaynakli);
    const faturaEksikleri = faturaKaynakli
      ? yayinEksikleri({
          durum: kartDurumu,
          satisFiyati: hazirlik.girdi.priceAmount,
          stok: hazirlik.girdi.stockQuantity,
          stokOnaylandi,
          onaylandi: esnafOnayladi,
          gorselSayisi: urunGorselleri.length,
        })
      : [];

    // Ayrı Yayınla kapısı: fatura satırı bütün bilgi kapılarını geçse bile
    // esnaf açıkça yayın istemedikçe taslak kalır. Fatura dışı kaynaklar
    // (Excel/CSV/XML, tekil, kopya) eski davranışını korur.
    const faturaKapisi =
      !faturaKaynakli || (faturaEksikleri.length === 0 && yayinIstegi);

    // Fatura dışı kaynaklarda eski kural: hazır ve kapatılmamışsa görünür.
    // Fatura satırı önce TASLAK kurulur; ayrı Yayınla isteği ve bütün
    // kapılar tamamsa aşağıdaki publish RPC'si görünür yapar. Bu sıra,
    // veritabanı tetiğiyle (fatura_yayin_kilidi) birebir aynıdır.
    const normalGorunur =
      hazirlik.durum === "hazir" && ham.isVisible !== false;
    let gorunur = faturaKaynakli ? false : normalGorunur;
    let gorunurlukSebebi = "";
    if (gorunur && !gorunurSlotAl()) {
      gorunur = false;
      gorunurlukSebebi = kapasiteSebebi;
    }

    try {
      if (faturaKaynakli && dogrulanmis) {
        const aktifBeden = (dogrulanmis.beden || String(dogrulanmis.katalog?.beden ?? "")).trim();
        const aktifRenk = (dogrulanmis.varyant || String(dogrulanmis.katalog?.varyant ?? "")).trim();
        const kokModel = kokModelKoduCoz(dogrulanmis.model ?? "", aktifBeden);
        const varyantlar = gecerliBedenMi(aktifBeden)
          ? faturaVaryantlariniBirlestir(hazirlik.girdi.variants, [
              faturaVaryantiOlustur({
                renk: aktifRenk,
                beden: aktifBeden,
                model: dogrulanmis.model ?? "",
                barkod: hazirlik.girdi.barcode ?? "",
                stok: hazirlik.girdi.stockQuantity,
                satisFiyati: hazirlik.girdi.priceAmount,
              }),
            ])
          : hazirlik.girdi.variants;
        const olusan = await faturaUrununuKaydet(admin, {
          storeId: aktifStore.id,
          editToken: aktifStore.edit_token,
          satirId: dogrulanmis.satirId,
          girdi: {
            ...hazirlik.girdi,
            ...(kokModel ? { kokModelKodu: kokModel } : {}),
            ...(typeof ham.islemKimligi === "string" && ham.islemKimligi.trim()
              ? { islemKimligi: ham.islemKimligi.trim() }
              : {}),
            variants: varyantlar,
            imageUrls: urunGorselleri,
            sortOrder: ham.sortOrder ?? ham.sort_order ?? index,
          },
          kanit: { kartDurumu, stokOnaylandi, esnafOnayladi, sablonTam, ureticiGorsel: ureticiGorselVar, gorselDurumu, gorselKaynaklari, taslakSebebi: taslakSebebi || dogrulanmis.uyari || null },
          alisFiyati: dogrulanmis.alisBirimFiyati,
        });
        if (olusan.durum === "onay-bekliyor") {
          return {
            sira: index,
            ad: hazirlik.girdi.name,
            durum: "taslak",
            sebep: olusan.aday.ad
              ? `Vitrinde "${olusan.aday.ad}" kartı olabilir; aynı ürün mü, ayrı ürün mü seçilmedi.`
              : "Vitrinde aynı ürün olabilecek bir kart var; aynı ürün mü, ayrı ürün mü seçilmedi.",
          };
        }
        const kayitli = olusan.created ? null : await mevcutUrunuOku(admin, aktifStore.id, olusan.id);
        if (!olusan.created && !kayitli) throw new Error("FATURA_KAYDI_EKSIK");
        let sonuc: SatirSonucu = { sira: index, ad: hazirlik.girdi.name, durum: kayitli?.gorunur ? "yayinda" : "taslak", id: olusan.id, kayit: olusan.kayit,
          sebep: kayitli?.gorunur ? undefined : faturaKapisiSebebi({ hazirlik, faturaKaynakli, faturaEksikleri, yayinIstegi }) };
        if (faturaKapisi) {
          const zatenGorunur = Boolean(kayitli?.gorunur);
          if (!zatenGorunur && !gorunurSlotAl()) {
            sonuc = { ...sonuc, sebep: kapasiteSebebi };
          } else {
            const yayin = await publishInvoiceProduct({ admin, productId: olusan.id, editToken: aktifStore.edit_token });
            if (yayin.success) {
              sonuc = { ...sonuc, durum: "yayinda", sebep: undefined };
            } else {
              sonuc.sebep = yayin.hata ?? (sonuc.durum === "yayinda" ? "Yayın onayı yenilenemedi." : "Ürün yayınlanamadı; taslak kaydedildi.");
            }
          }
        }
        return sonuc;
      }
      const mevcutBagli = dogrulanmis?.urunId
        ? await mevcutUrunuOku(admin, aktifStore.id, dogrulanmis.urunId)
        : null;
      let kayit: "yeni" | "guncellendi" | "mevcut" = mevcutBagli ? "guncellendi" : "yeni";

      if (mevcutBagli) {
        await updateRichCoreProduct({
          admin,
          productId: mevcutBagli.id,
          editToken: aktifStore.edit_token,
          name: hazirlik.girdi.name,
          description: hazirlik.girdi.description,
          priceText: hazirlik.girdi.priceText,
          priceAmount: hazirlik.girdi.priceAmount,
          imageUrls: urunGorselleri,
          categoryId: hazirlik.girdi.categoryId,
          stockStatus: mevcutBagli.stockStatus ?? hazirlik.girdi.stockStatus ?? "",
          stockQuantity: mevcutBagli.stockQuantity,
          brand: hazirlik.girdi.brand,
          barcode: hazirlik.girdi.barcode,
          metadata: hazirlik.girdi.metadata,
          variants: hazirlik.girdi.variants,
        });
      }

      const olusan = mevcutBagli
        ? { id: mevcutBagli.id, slug: "", created: false }
        : await createRichCoreProduct({
        admin,
        storeId: aktifStore.id,
        editToken: aktifStore.edit_token,
        name: hazirlik.girdi.name,
        description: hazirlik.girdi.description,
        priceText: hazirlik.girdi.priceText,
        priceAmount: hazirlik.girdi.priceAmount,
        imageUrls: urunGorselleri,
        categoryId: hazirlik.girdi.categoryId,
        sourceType: kaynak,
        externalProductId: ham.externalProductId || "",
        brand: hazirlik.girdi.brand,
        barcode: hazirlik.girdi.barcode,
        stockQuantity: hazirlik.girdi.stockQuantity,
        stockStatus: hazirlik.girdi.stockStatus,
        metadata: hazirlik.girdi.metadata,
        variants: hazirlik.girdi.variants,
        isVisible: gorunur,
        sortOrder: typeof ham.sortOrder === "number"
          ? ham.sortOrder
          : typeof ham.sort_order === "number"
            ? ham.sort_order
            : index,
      });

      // Alış fiyatı ürün kartına DEĞİL, kilitli kendi tablosuna yazılır.
      // products tablosunda anon'un tablo düzeyinde okuma yetkisi olduğu için
      // oraya konulan her kolon müşteriye de açılırdı (2026-09-26 ölçümü).
      const alisFiyati = pozitifSayi(ham.purchasePriceAmount);
      if (alisFiyati !== null) {
        const { error: alisHatasi } = await admin
          .from("product_purchase_prices")
          .upsert(
            { product_id: olusan.id, store_id: aktifStore.id, amount: alisFiyati, updated_at: new Date().toISOString() },
            { onConflict: "product_id" },
          );
        if (alisHatasi) {
          console.error("[products/batch] alis fiyati yazilamadi:", alisHatasi.message);
        }
      }

      // Fatura kanıt özeti satıra yazılır; ayrı Yayınla adımı (bu uçtaki
      // yayinIstegi veya /api/fatura-yayinla) kapıları buradan yeniden okur.
      // ureticiGorsel işareti, kullanım izni sonra istenecek kartların
      // listesidir (kilitli kapsam: önce çalışan sistem). create/update
      // RPC'leri bu kolonu taşımadığı için doğrudan yazılır.
      if (faturaKaynakli) {
        if (olusan.created === false && !mevcutBagli) kayit = "mevcut";
        const kanitYazilsin =
          kayit === "yeni" || (kayit === "guncellendi" && mevcutBagli !== null && !mevcutBagli.gorunur);

        if (kanitYazilsin) {
          const { data: mevcutUrunKaniti } = await admin
            .from("products")
            .select("fatura_kanit")
            .eq("id", olusan.id)
            .eq("store_id", aktifStore.id)
            .maybeSingle();
          const mevcutKanit =
            mevcutUrunKaniti?.fatura_kanit &&
            typeof mevcutUrunKaniti.fatura_kanit === "object" &&
            !Array.isArray(mevcutUrunKaniti.fatura_kanit)
              ? (mevcutUrunKaniti.fatura_kanit as Record<string, unknown>)
              : null;
          const { error: kanitHatasi } = await admin
            .from("products")
            .update({
              fatura_kanit: faturaKanitYazisiHazirla({
                mevcutKanit,
                kartDurumu,
                stokOnaylandi,
                ureticiGorsel: ureticiGorselVar,
                gorselDurumu,
                gorselKaynaklari,
                taslakSebebi,
                uyari: dogrulanmis?.uyari,
              }),
            })
            .eq("id", olusan.id);
          if (kanitHatasi) {
            console.error("[products/batch] fatura kaniti yazilamadi:", kanitHatasi.message);
            if (kayit === "yeni") {
              await urunuGeriAl(admin, aktifStore.id, olusan.id);
              throw new Error("FATURA_KANIT_YAZILAMADI");
            }
          }
        }

        if (dogrulanmis && kayit !== "guncellendi") {
          const baglandi = await satiriUrunleBagla(admin, dogrulanmis.satirId, olusan.id);
          if (!baglandi && kayit === "yeni") {
            await urunuGeriAl(admin, aktifStore.id, olusan.id);
            throw new Error("FATURA_BAGLANTISI_YAZILAMADI");
          }
        }
      }

      let sonuc: SatirSonucu;
      if (!faturaKaynakli) {
        if (gorunur) {
          sonuc = { sira: index, ad, durum: "yayinda", id: olusan.id };
        } else {
          sonuc = {
            sira: index,
            ad,
            durum: "taslak",
            id: olusan.id,
            sebep:
              gorunurlukSebebi ||
              faturaKapisiSebebi({
                hazirlik,
                faturaKaynakli,
                faturaEksikleri,
                yayinIstegi,
              }),
          };
        }
      } else if (faturaKapisi) {
        // Esnaf ayrıca Yayınla dedi ve bilgi kapıları tam: publish RPC'si
        // güncel satırı sunucuda tekrar okuyup görünür yapar.
        if (!gorunurSlotAl()) {
          sonuc = { sira: index, ad, durum: "taslak", id: olusan.id, sebep: kapasiteSebebi };
        } else {
          const yayin = await publishInvoiceProduct({
            admin,
            productId: olusan.id,
            editToken: aktifStore.edit_token,
          });
          if (yayin.success) {
            sonuc = { sira: index, ad, durum: "yayinda", id: olusan.id };
          } else {
            sonuc = {
              sira: index,
              ad,
              durum: "taslak",
              id: olusan.id,
              sebep: yayin.hata ?? "Ürün yayınlanamadı.",
            };
          }
        }
      } else {
        sonuc = {
          sira: index,
          ad,
          durum: "taslak",
          id: olusan.id,
          sebep: faturaKapisiSebebi({
            hazirlik,
            faturaKaynakli,
            faturaEksikleri,
            yayinIstegi,
          }),
        };
      }
      if (faturaKaynakli) {
        sonuc.kayit = kayit;
        sonuc.gorsel = onizlemeGorseli;
      }
      return sonuc;
    } catch (err) {
      console.error("[products/batch] create failed:", err);
      if (err instanceof Error && err.message.includes("PRODUCT_CAPACITY_EXCEEDED")) {
        kapasiteAsildi = true;
        return { sira: index, ad, durum: "atlandi", sebep: kapasiteSebebi };
      }
      return { sira: index, ad, durum: "atlandi", sebep: "Ürün oluşturulamadı." };
    }
  }

  const urunler = govde.products as ProductBatchItem[];
  const siraliSonuclar: Array<SatirSonucu | undefined> = new Array(urunler.length);
  let sonrakiIndeks = 0;
  const isciSayisi = Math.min(ESZAMANLI_BATCH, urunler.length);
  await Promise.all(
    Array.from({ length: isciSayisi }, async () => {
      while (sonrakiIndeks < urunler.length) {
        const suanki = sonrakiIndeks;
        sonrakiIndeks += 1;
        siraliSonuclar[suanki] = await tekSatiriIsle(suanki, urunler[suanki]);
      }
    }),
  );

  const sonuclar: SatirSonucu[] = siraliSonuclar.filter(
    (satir): satir is SatirSonucu => Boolean(satir),
  );
  let yayinda = 0;
  let hazir = 0;
  let taslak = 0;
  let atlandi = 0;
  for (const satir of sonuclar) {
    if (satir.durum === "yayinda") yayinda += 1;
    else if (satir.durum === "hazir") hazir += 1;
    else if (satir.durum === "taslak") taslak += 1;
    else atlandi += 1;
  }

  const faturaYayinlari = sonuclar.filter(
    (sonuc) => sonuc.kayit !== undefined && sonuc.durum === "yayinda" && sonuc.id,
  );
  if (faturaYayinlari.length > 0) {
    const gorunum = await tuketicideGorunenler(
      admin,
      store.id,
      faturaYayinlari.map((sonuc) => sonuc.id as string),
    );
    if (gorunum) {
      for (const sonuc of faturaYayinlari) {
        const durum = gorunum.get(sonuc.id as string);
        if (durum && !durum.gorunur) {
          sonuc.durum = "taslak";
          sonuc.sebep = durum.sebep;
          yayinda -= 1;
          taslak += 1;
        }
      }
    }
  }
  if (yayinda > 0) {
    const yayinlananUrunIdleri = sonuclar
      .filter((satir) => satir.durum === "yayinda" && satir.id)
      .map((satir) => satir.id as string);
    try {
      await triggerEsnafKurumsalYayinOtomasyonu({
        storeId: aktifStore.id,
        slug,
        publishedProductIds: yayinlananUrunIdleri,
        triggerAiSeoPriz: true,
        syncFullMerchantCatalog: true,
        admin,
      });
    } catch {}
  }

  // "İstek işlendi" (tamam) ve "gerçek ürün ID'si kaydedildi"
  // farklı sonuçlardır. Sıfır ürün yazıldığında sahte başarı üretme.
  const kayitliUrunIdleri = [...new Set(
    sonuclar.filter((satir) => (satir.durum === "taslak" || satir.durum === "yayinda" || satir.durum === "hazir") && satir.id)
      .map((satir) => satir.id as string),
  )];
  if (kapasiteAsildi && kayitliUrunIdleri.length === 0) {
    const kapasiteYaniti = NextResponse.json(
      {
        hata: "Görünür ürün sınırınıza ulaştınız. Yeni ürün yayınlamak için paketinizi yükseltin.",
        kod: "PRODUCT_CAPACITY_EXCEEDED",
      },
      { status: 429 },
    );
    if (yeniOturumCerez) setOwnerSessionCookie(kapasiteYaniti, yeniOturumCerez);
    return kapasiteYaniti;
  }
  const response = NextResponse.json({
    tamam: true,
    kayitBasarili: kayitliUrunIdleri.length > 0,
    kayitliUrunIdleri,
    toplam: sonuclar.length,
    eklenen: yayinda + hazir + taslak,
    yayinda,
    hazir,
    taslak,
    hatali: atlandi,
    satirlar: sonuclar,
    hataDetaylari: sonuclar
      .filter((satir) => satir.durum === "atlandi")
      .map((satir) => ({ index: satir.sira, error: satir.sebep })),
  });
  if (yeniOturumCerez) setOwnerSessionCookie(response, yeniOturumCerez);
  return response;
}

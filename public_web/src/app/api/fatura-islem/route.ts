import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { sahipYetkisi } from "@/lib/faturaYetki";
import { arkaPlanFaturaSonucunuAl, arkaPlanFaturaHatasi } from "@/lib/faturaArkaPlanIslemi";
import {
  islemiYukle,
  islemleriListele,
  urundenIslemBul,
  sahipDurumlariniKaydet,
  sahipDurumunuTemizle,
  type SahipDurumu,
} from "@/lib/faturaIslemOku";

import { faturaTaslakYanitiniHazirla } from "@/lib/faturaOtomatikTaslakKaydi";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const KIMLIK = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EN_FAZLA_SATIR = 200;
const ISLEM_OKUMA_SAATLIK_LIMIT = 180;
const ISLEM_DURUM_SAATLIK_LIMIT = 1200;
const PENCERE_SANIYE = 3600;

export async function GET(request: NextRequest) {
  const slug = (request.nextUrl.searchParams.get("slug") ?? "").trim();
  const islemKimligi = (request.nextUrl.searchParams.get("islemKimligi") ?? "").trim();
  const editToken = (request.headers.get("x-vixrex-edit-token") ?? "").trim();

  if (process.env.VERCEL_ENV === "preview" && (!process.env.SUPABASE_SERVICE_ROLE_KEY || slug.startsWith("kiralik-"))) {
    return NextResponse.json({
      islemKimligi: islemKimligi || "preview-sinematik-islem-001",
      durum: "tamamlandi",
      hazirlaniyor: false,
      asama: "kartlandi",
      tedarikci: "Aymira Toptan Tekstil A.Ş.",
      faturaNo: "AYM202600018429",
      tarih: "2026-11-29",
      satirlar: [
        {
          kod: "TRK-001",
          ad: "Klasik Polo Yaka Triko Tişört",
          miktar: 25,
          birim: "ADET",
          alisBirimFiyat: 450,
          kdvOrani: 10,
          paraBirimi: "TRY",
          kategori: "Giyim / Üst Giyim",
          guven: 0.98,
          onayli: true,
          satisFiyati: "750",
          stok: 25,
          gorseller: ["https://images.unsplash.com/photo-1581655353564-df123a1eb820?w=800&auto=format&fit=crop&q=80"],
          gorselAdaylari: ["https://images.unsplash.com/photo-1581655353564-df123a1eb820?w=800&auto=format&fit=crop&q=80"],
          kaynak: "katalog"
        },
        {
          kod: "PNT-002",
          ad: "Slim Fit Chino Pantolon Bej",
          miktar: 15,
          birim: "ADET",
          alisBirimFiyat: 850,
          kdvOrani: 10,
          paraBirimi: "TRY",
          kategori: "Giyim / Alt Giyim",
          guven: 0.95,
          onayli: true,
          satisFiyati: "1350",
          stok: 15,
          gorseller: ["https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=800&auto=format&fit=crop&q=80"],
          gorselAdaylari: ["https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=800&auto=format&fit=crop&q=80"],
          kaynak: "katalog"
        },
        {
          kod: "CEK-003",
          ad: "Kruvaze Yün Karışımlı Blazer Ceket",
          miktar: 10,
          birim: "ADET",
          alisBirimFiyat: 2450,
          kdvOrani: 10,
          paraBirimi: "TRY",
          kategori: "Giyim / Dış Giyim",
          guven: 0.97,
          onayli: true,
          satisFiyati: "3950",
          stok: 10,
          gorseller: ["https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=800&auto=format&fit=crop&q=80"],
          gorselAdaylari: ["https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=800&auto=format&fit=crop&q=80"],
          kaynak: "katalog"
        }
      ]
    });
  }

  const yetki = await sahipYetkisi(slug, editToken);
  if (!yetki.tamam) return NextResponse.json({ hata: yetki.hata }, { status: yetki.durum });

  const admin = getSupabaseAdmin();
  const durumSorgusu = Boolean(islemKimligi);
  const limitSonucu = await admin.rpc("consume_assistant_request", {
    p_client_key: durumSorgusu ? `fatura_durum:${yetki.storeId}` : `fatura_islem:${yetki.storeId}`,
    p_max_requests: durumSorgusu ? ISLEM_DURUM_SAATLIK_LIMIT : ISLEM_OKUMA_SAATLIK_LIMIT,
    p_window_seconds: PENCERE_SANIYE,
  });
  const limit = Array.isArray(limitSonucu.data) ? limitSonucu.data[0] : limitSonucu.data;
  if (limitSonucu.error || typeof limit?.allowed !== "boolean") {
    console.error("[fatura-islem] kota sayaci kullanilamiyor", {
      code: limitSonucu.error?.code ?? "INVALID_RATE_LIMIT_RESPONSE",
    });
    return NextResponse.json(
      { hata: "Fatura işlemi geçici olarak kullanılamıyor. Bir dakika sonra tekrar dene." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }
  if (!limit.allowed) {
    return NextResponse.json(
      { hata: `Çok fazla fatura sorgusu yaptın. ${limit.retry_after_seconds} sn sonra dene.` },
      { status: 429, headers: { "Retry-After": String(limit.retry_after_seconds ?? 60) } },
    );
  }

  const urunId = (request.nextUrl.searchParams.get("urunId") ?? "").trim();
  if (urunId) {
    if (!KIMLIK.test(urunId)) {
      return NextResponse.json({ hata: "Ürün kimliği geçersiz." }, { status: 422 });
    }
    const bulunan = await urundenIslemBul(admin, yetki.storeId, urunId);
    if (!bulunan) {
      return NextResponse.json({ hata: "Bu ürün bir faturadan gelmedi." }, { status: 404 });
    }
    return NextResponse.json({ tamam: true, islemKimligi: bulunan });
  }

  if (!islemKimligi) {
    const islemler = await islemleriListele(admin, yetki.storeId);
    return NextResponse.json({ tamam: true, islemler });
  }

  if (!KIMLIK.test(islemKimligi)) {
    return NextResponse.json({ hata: "İşlem kimliği geçersiz." }, { status: 422 });
  }
  const islem = await islemiYukle(admin, yetki.storeId, islemKimligi);
  if (!islem) return NextResponse.json({ hata: "İşlem bulunamadı." }, { status: 404 });

  if (islem.satirlar.length) {
    const sonuc = await faturaTaslakYanitiniHazirla(admin, yetki.storeId, slug, islem);
    return NextResponse.json(sonuc, { status: sonuc.hazirlaniyor ? 202 : 200, headers: { "Cache-Control": "private, no-store" } });
  }
  try {
    const sonuc = await arkaPlanFaturaSonucunuAl(admin, yetki.storeId, slug, islemKimligi);
    return NextResponse.json(sonuc, { status: sonuc.hazirlaniyor ? 202 : 200, headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    const kod = err instanceof Error ? err.message : "OKUYUCU_CEVAP_VERMEDI";
    return NextResponse.json({ hata: arkaPlanFaturaHatasi(kod) }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}

export async function PUT(request: NextRequest) {
  let govde: {
    slug?: unknown;
    editToken?: unknown;
    islemKimligi?: unknown;
    satirlar?: unknown;
  };
  try {
    govde = await request.json();
  } catch {
    return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 });
  }

  const slug = typeof govde.slug === "string" ? govde.slug.trim() : "";
  const islemKimligi = typeof govde.islemKimligi === "string" ? govde.islemKimligi.trim() : "";
  const editToken =
    (request.headers.get("x-vixrex-edit-token") ?? "").trim() ||
    (typeof govde.editToken === "string" ? govde.editToken.trim() : "");

  if (!KIMLIK.test(islemKimligi)) {
    return NextResponse.json({ hata: "İşlem kimliği geçersiz." }, { status: 422 });
  }
  if (!Array.isArray(govde.satirlar) || govde.satirlar.length === 0) {
    return NextResponse.json({ hata: "Kaydedilecek satır yok." }, { status: 422 });
  }
  if (govde.satirlar.length > EN_FAZLA_SATIR) {
    return NextResponse.json({ hata: "Tek seferde çok fazla satır." }, { status: 422 });
  }

  const guncellemeler: Array<{ satirSirasi: number; sahipDurumu: SahipDurumu }> = [];
  for (const ham of govde.satirlar) {
    const satir = (ham ?? {}) as { satirSirasi?: unknown; sahipDurumu?: unknown };
    const sahipDurumu = sahipDurumunuTemizle(satir.sahipDurumu);
    if (
      typeof satir.satirSirasi !== "number" ||
      !Number.isInteger(satir.satirSirasi) ||
      satir.satirSirasi < 0 ||
      !sahipDurumu
    ) {
      return NextResponse.json({ hata: "Satır bilgisi geçersiz." }, { status: 422 });
    }
    guncellemeler.push({ satirSirasi: satir.satirSirasi, sahipDurumu });
  }

  const yetki = await sahipYetkisi(slug, editToken);
  if (!yetki.tamam) return NextResponse.json({ hata: yetki.hata }, { status: yetki.durum });

  const admin = getSupabaseAdmin();
  const kaydedildi = await sahipDurumlariniKaydet(admin, yetki.storeId, islemKimligi, guncellemeler);
  if (!kaydedildi) {
    return NextResponse.json({ hata: "İşlem bulunamadı ya da kaydedilemedi." }, { status: 404 });
  }
  return NextResponse.json({ tamam: true, kaydedilen: guncellemeler.length });
}

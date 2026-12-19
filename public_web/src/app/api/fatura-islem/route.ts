import { after, NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { sahipYetkisi } from "@/lib/faturaYetki";
import { setOwnerSessionCookie } from "@/lib/guestDeviceSession";
import { arkaPlanFaturaSonucunuAl, arkaPlanFaturaHatasi } from "@/lib/faturaArkaPlanIslemi";
import {
  islemiYukle,
  islemleriListele,
  islemYaniti,
  urundenIslemBul,
  sahipDurumlariniKaydet,
  sahipDurumunuTemizle,
  type SahipDurumu,
} from "@/lib/faturaIslemOku";

import {
  faturaArkaPlanTaslakGerekliMi,
  faturaArkaPlanTaslakKirasiAl,
  faturaArkaPlanTaslakKirasiniBirak,
  faturaTaslakDurumOzeti,
  faturaTaslakYanitiniHazirla,
} from "@/lib/faturaOtomatikTaslakKaydi";
import { faturaTaslaklari } from "@/lib/faturaTaslagi";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const KIMLIK = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EN_FAZLA_SATIR = 500;
const ISLEM_OKUMA_SAATLIK_LIMIT = 180;
const ISLEM_DURUM_SAATLIK_LIMIT = 1200;
const PENCERE_SANIYE = 3600;
const KALICI_FATURA_HATA_KODLARI: readonly string[] = [
  "FOTOGRAFTA_YAZI_YOK",
  "KART_KAPSAMI_EKSIK",
  "KART_YANITI_COZULEMEDI",
  "KART_SATIRLARI_ESLESMEDI",
  "OKUMA_COZULEMEDI",
  "OKUMA_YANITI_BOS",
  "OKUYUCU_EKSIK_CEVAP",
  "OKUYUCU_TAMAMLANMADI",
  "OKUYUCU_ISLEMI_TAMAMLANMADI",
  "OKUYUCU_MODEL_BULUNAMADI",
  "OKUYUCU_UCRETSIZ_KOTA_DOLDU",
  "OKUYUCU_BAKIYE_BITTI",
  "FATURA_ISLEMI_BULUNAMADI",
];

function cerezleDon(response: NextResponse, yeniOturumCerez?: string): NextResponse {
  if (yeniOturumCerez) {
    setOwnerSessionCookie(response, yeniOturumCerez);
  }
  return response;
}

export async function GET(request: NextRequest) {
  const slug = (request.nextUrl.searchParams.get("slug") ?? "").trim();
  const islemKimligi = (request.nextUrl.searchParams.get("islemKimligi") ?? "").trim();
  const editToken = (request.headers.get("x-vixrex-edit-token") ?? "").trim();

  const yetki = await sahipYetkisi(slug, editToken, request.headers.get("authorization"));
  if (!yetki.tamam) return NextResponse.json({ hata: yetki.hata }, { status: yetki.durum });
  const yeniCerez = yetki.yeniOturumCerez;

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
    return cerezleDon(
      NextResponse.json(
        { hata: "Fatura işlemi geçici olarak kullanılamıyor. Bir dakika sonra tekrar dene." },
        { status: 503, headers: { "Retry-After": "60" } },
      ),
      yeniCerez,
    );
  }
  if (!limit.allowed) {
    return cerezleDon(
      NextResponse.json(
        { hata: `Çok fazla fatura sorgusu yaptın. ${limit.retry_after_seconds} sn sonra dene.` },
        { status: 429, headers: { "Retry-After": String(limit.retry_after_seconds ?? 60) } },
      ),
      yeniCerez,
    );
  }

  const urunId = (request.nextUrl.searchParams.get("urunId") ?? "").trim();
  if (urunId) {
    if (!KIMLIK.test(urunId)) {
      return cerezleDon(NextResponse.json({ hata: "Ürün kimliği geçersiz." }, { status: 422 }), yeniCerez);
    }
    const bulunan = await urundenIslemBul(admin, yetki.storeId, urunId);
    if (!bulunan) {
      return cerezleDon(NextResponse.json({ hata: "Bu ürün bir faturadan gelmedi." }, { status: 404 }), yeniCerez);
    }
    return cerezleDon(NextResponse.json({ tamam: true, islemKimligi: bulunan }), yeniCerez);
  }

  if (!islemKimligi) {
    const islemler = await islemleriListele(admin, yetki.storeId);
    return cerezleDon(NextResponse.json({ tamam: true, islemler }), yeniCerez);
  }

  if (!KIMLIK.test(islemKimligi)) {
    return cerezleDon(NextResponse.json({ hata: "İşlem kimliği geçersiz." }, { status: 422 }), yeniCerez);
  }
  const islem = await islemiYukle(admin, yetki.storeId, islemKimligi);
  if (!islem) return cerezleDon(NextResponse.json({ hata: "İşlem bulunamadı." }, { status: 404 }), yeniCerez);

  if (islem.satirlar.length) {
    const ozet = faturaTaslakDurumOzeti(islem);
    const arkaPlanGerekli =
      ozet.eksikSayisi > 0 &&
      (await faturaArkaPlanTaslakGerekliMi(admin, yetki.storeId, islemKimligi));
    if (!arkaPlanGerekli) {
      const sonuc = await faturaTaslakYanitiniHazirla(admin, yetki.storeId, slug, islem);
      return cerezleDon(
        NextResponse.json(sonuc, { status: sonuc.hazirlaniyor ? 202 : 200, headers: { "Cache-Control": "private, no-store" } }),
        yeniCerez,
      );
    }
    let arkaPlanaAlindi = false;
    const kira = await faturaArkaPlanTaslakKirasiAl(admin, yetki.storeId, islemKimligi);
    if (!kira.alindi) {
      arkaPlanaAlindi = true;
    } else {
      try {
        after(async () => {
          try {
            await faturaTaslakYanitiniHazirla(admin, yetki.storeId, slug, islem, { kiraToken: kira.token });
          } catch (err) {
            console.error("[fatura-islem] arka plan taslak hatasi", {
              islemKimligi,
              hata: err instanceof Error ? err.message : String(err),
            });
          } finally {
            await faturaArkaPlanTaslakKirasiniBirak(admin, yetki.storeId, islemKimligi, kira.token);
          }
        });
        arkaPlanaAlindi = true;
      } catch {
        await faturaArkaPlanTaslakKirasiniBirak(admin, yetki.storeId, islemKimligi, kira.token);
        arkaPlanaAlindi = false;
      }
    }
    if (arkaPlanaAlindi) {
      const okunanSatirlar = islem.satirlar.map((satir) => {
        const marka = (satir.katalog?.marka || satir.marka || "").trim();
        const varyant = [satir.beden, satir.varyant].map((x) => (x ?? "").trim()).filter(Boolean).join(" · ");
        const gorsel = (satir.gorsel || satir.katalog?.gorseller?.[0] || "").trim();
        return {
          ad: (satir.katalog?.resmiAd || satir.ad || "Ürün").trim(),
          model: satir.model,
          ...(marka ? { marka } : {}),
          ...(varyant ? { varyant } : {}),
          ...(gorsel ? { gorsel } : {}),
          adet: satir.adet,
          birim: satir.birim ?? "",
          birimFiyat: satir.alisBirimFiyat,
          barkod: satir.barkod,
          ...(satir.urunId ? { gorselHazir: true } : {}),
        };
      });
      return cerezleDon(
        NextResponse.json(
          {
            ...islemYaniti(islem),
            tamam: false,
            hazirlaniyor: true,
            islemKimligi,
            asama: "kartlaniyor",
            hazirKartSayisi: ozet.hazirKartSayisi,
            toplamKartSayisi: ozet.toplamKartSayisi,
            okunanSatirlar,
            ozet,
            taslaklar: faturaTaslaklari(islem.satirlar, islemKimligi),
          },
          { status: 202, headers: { "Cache-Control": "private, no-store" } },
        ),
        yeniCerez,
      );
    }
    const sonuc = await faturaTaslakYanitiniHazirla(admin, yetki.storeId, slug, islem);
    return cerezleDon(
      NextResponse.json(sonuc, { status: sonuc.hazirlaniyor ? 202 : 200, headers: { "Cache-Control": "private, no-store" } }),
      yeniCerez,
    );
  }
  try {
    const sonuc = await arkaPlanFaturaSonucunuAl(admin, yetki.storeId, slug, islemKimligi);
    return cerezleDon(
      NextResponse.json(sonuc, { status: sonuc.hazirlaniyor ? 202 : 200, headers: { "Cache-Control": "private, no-store" } }),
      yeniCerez,
    );
  } catch (err) {
    const kod = err instanceof Error ? err.message : "OKUYUCU_CEVAP_VERMEDI";
    const durum = KALICI_FATURA_HATA_KODLARI.includes(kod) ? 422 : 503;
    return cerezleDon(
      NextResponse.json({ hata: arkaPlanFaturaHatasi(kod) }, { status: durum, headers: { "Cache-Control": "private, no-store" } }),
      yeniCerez,
    );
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
  const gorulenSatirlar = new Set<number>();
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
    if (gorulenSatirlar.has(satir.satirSirasi)) {
      return NextResponse.json({ hata: "Aynı satır birden fazla kez gönderilemez." }, { status: 422 });
    }
    gorulenSatirlar.add(satir.satirSirasi);
    guncellemeler.push({ satirSirasi: satir.satirSirasi, sahipDurumu });
  }

  const yetki = await sahipYetkisi(slug, editToken, request.headers.get("authorization"));
  if (!yetki.tamam) return NextResponse.json({ hata: yetki.hata }, { status: yetki.durum });

  const admin = getSupabaseAdmin();
  const sonuc = await sahipDurumlariniKaydet(admin, yetki.storeId, islemKimligi, guncellemeler);
  if (sonuc.durum === "gecersiz") {
    return cerezleDon(NextResponse.json({ hata: sonuc.sebep }, { status: 422 }), yetki.yeniOturumCerez);
  }
  if (sonuc.durum === "bulunamadi") {
    return cerezleDon(
      NextResponse.json({ hata: "İşlem bulunamadı ya da kaydedilemedi." }, { status: 404 }),
      yetki.yeniOturumCerez,
    );
  }
  if (sonuc.durum === "hata") {
    return cerezleDon(
      NextResponse.json(
        { hata: `Kayıt tamamlanamadı: ${sonuc.kaydedilen}/${sonuc.toplam} satır kaydedildi. Tekrar dene.` },
        { status: 500 },
      ),
      yetki.yeniOturumCerez,
    );
  }
  return cerezleDon(
    NextResponse.json({ tamam: true, kaydedilen: sonuc.kaydedilen }),
    yetki.yeniOturumCerez,
  );
}

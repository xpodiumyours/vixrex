import { NextResponse, type NextRequest } from "next/server";
import { inflateSync } from "node:zlib";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { oturumCereziniEkle, sahipYetkisi } from "@/lib/faturaYetki";
import { fingerprintClient, getClientIp } from "@/lib/rentDemoSecurity";
import { belgeParmakIzi } from "@/lib/faturaIslemKaydi";
import { faturaPrizAnahtari } from "@/lib/faturaPriz";
import { faturaTaslakYanitiniHazirla } from "@/lib/faturaOtomatikTaslakKaydi";
import {
  basarisizYarimIslemBul,
  hataliOncekiIslemiSifirla,
  islemiYukle,
  oncekiIslemSaglikliMi,
  oncekiSahipMudahalesiVarMi,
  parmakIzindenIslemBul,
  type KayitliIslem,
} from "@/lib/faturaIslemOku";
import { hamFaturaBelgesiniImhaEt } from "@/app/api/fatura-islem/hamBelgeImha";
import {
  arkaPlanFaturaHatasi,
  bekleyenFaturaYaniti,
  faturayiArkaPlanaGonder,
} from "@/lib/faturaArkaPlanIslemi";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAKS_BAYT = 4 * 1024 * 1024;
const MAKS_SAYFA = 3;
const MAKS_PDF_AKIS_BAYT = 4 * 1024 * 1024;
const VITRIN_BASINA_LIMIT = 30;
const TASLAK_VITRIN_LIMIT_SAAT = 3;
const TASLAK_IP_LIMIT_SAAT = 3;
const TASLAK_GENEL_LIMIT_SAAT = 100;
const TASLAK_MAKS_FARKLI_FATURA = 2;
const PENCERE_SANIYE = 3600;
const IZINLI_TURLER = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

function pdfMetinParcalari(bayt: Uint8Array): string[] {
  const ham = Buffer.from(bayt).toString("latin1");
  const parcalar = [ham];
  const akisDeseni = /<<(?:(?!<<|>>)[\s\S])*?\/Type\s*\/ObjStm\b(?:(?!<<|>>)[\s\S])*?>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let toplamAcilan = 0;
  let sayac = 0;
  for (const eslesme of ham.matchAll(akisDeseni)) {
    if (sayac >= 32 || toplamAcilan >= MAKS_PDF_AKIS_BAYT) break;
    sayac += 1;
    try {
      const acilan = inflateSync(Buffer.from(eslesme[1], "latin1"), {
        maxOutputLength: Math.min(2 * 1024 * 1024, MAKS_PDF_AKIS_BAYT - toplamAcilan),
      });
      toplamAcilan += acilan.byteLength;
      parcalar.push(acilan.toString("latin1"));
    } catch {
      continue;
    }
  }
  return parcalar;
}

function pdfSayfaSayisi(bayt: Uint8Array): number {
  let etiketSayisi = 0;
  let agacSayisi = 0;
  for (const metin of pdfMetinParcalari(bayt)) {
    etiketSayisi += metin.match(/\/Type\s*\/Page\b(?![sS])/g)?.length ?? 0;
    for (const eslesme of metin.matchAll(
      /<<(?:(?!<<|>>)[\s\S])*?\/Type\s*\/Pages\b(?:(?!<<|>>)[\s\S])*?\/Count\s+(\d+)/g,
    )) {
      agacSayisi = Math.max(agacSayisi, Number(eslesme[1]));
    }
    for (const eslesme of metin.matchAll(
      /<<(?:(?!<<|>>)[\s\S])*?\/Count\s+(\d+)(?:(?!<<|>>)[\s\S])*?\/Type\s*\/Pages\b/g,
    )) {
      agacSayisi = Math.max(agacSayisi, Number(eslesme[1]));
    }
    for (const eslesme of metin.matchAll(
      /<<(?:(?!<<|>>)[\s\S])*?\/Linearized\b(?:(?!<<|>>)[\s\S])*?\/N\s+(\d+)/g,
    )) {
      agacSayisi = Math.max(agacSayisi, Number(eslesme[1]));
    }
  }
  return Math.max(etiketSayisi, agacSayisi);
}

function gercekTur(bayt: Uint8Array): string | null {
  if (bayt.length < 12) return null;
  if (bayt[0] === 0x25 && bayt[1] === 0x50 && bayt[2] === 0x44 && bayt[3] === 0x46 && bayt[4] === 0x2d) return "application/pdf";
  if (bayt[0] === 0xff && bayt[1] === 0xd8 && bayt[2] === 0xff) return "image/jpeg";
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bayt[i] === b)) return "image/png";
  if ([0x52, 0x49, 0x46, 0x46].every((b, i) => bayt[i] === b) && [0x57, 0x45, 0x42, 0x50].every((b, i) => bayt[8 + i] === b)) return "image/webp";
  return null;
}

async function kotaDenetle(
  admin: ReturnType<typeof getSupabaseAdmin>,
  anahtar: string,
  maks: number,
  hataMesaji: (saniye: number) => string,
): Promise<NextResponse | null> {
  const limitSonucu = await admin.rpc("consume_assistant_request", {
    p_client_key: anahtar,
    p_max_requests: maks,
    p_window_seconds: PENCERE_SANIYE,
  });
  const limit = Array.isArray(limitSonucu.data) ? limitSonucu.data[0] : limitSonucu.data;
  if (limitSonucu.error || typeof limit?.allowed !== "boolean") {
    console.error("[fatura-oku] kota sayaci kullanilamiyor", {
      code: limitSonucu.error?.code ?? "INVALID_RATE_LIMIT_RESPONSE",
    });
    return NextResponse.json(
      { hata: "Fatura okuma geçici olarak kullanılamıyor. Bir dakika sonra tekrar dene." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }
  if (!limit.allowed) {
    return NextResponse.json({ hata: hataMesaji(Number(limit.retry_after_seconds ?? 60)) }, { status: 429 });
  }
  return null;
}

export async function POST(request: NextRequest) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 });
  }
  const slug = String(form.get("slug") ?? "").trim();
  const dosyalar = form.getAll("dosya");
  const editToken = String(form.get("editToken") ?? "").trim();
  const yenidenOku = String(form.get("yenidenOku") ?? "").trim() === "1";
  if (!slug) return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 400 });
  if (!dosyalar.length || dosyalar.some((d) => !(d instanceof File))) {
    return NextResponse.json({ hata: "Fatura fotoğrafı bulunamadı." }, { status: 400 });
  }
  if (dosyalar.length > MAKS_SAYFA) {
    return NextResponse.json({ hata: "Tek faturada en fazla 3 sayfa fotoğrafı yüklenebilir." }, { status: 413 });
  }
  const secilen = dosyalar as File[];

  const yetki = await sahipYetkisi(slug, editToken, request.headers.get("authorization"));
  if (!yetki.tamam) {
    return NextResponse.json({ hata: yetki.hata }, { status: yetki.durum });
  }
  const ownerSlug = yetki.slug;
  const yeniOturumCerez = yetki.yeniOturumCerez;

  const admin = getSupabaseAdmin();
  const magaza = await admin
    .from("stores")
    .select("id, is_published, user_id")
    .eq("slug", ownerSlug)
    .maybeSingle();
  const storeId = magaza.data?.id;
  if (!storeId) return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });

  if (secilen.reduce((sum, f) => sum + f.size, 0) > MAKS_BAYT) {
    return oturumCereziniEkle(
      NextResponse.json({ hata: "Sayfa fotoğraflarının toplamı en fazla 4 MB olabilir." }, { status: 413 }),
      yeniOturumCerez,
    );
  }
  const baytlar = await Promise.all(secilen.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  const turler = baytlar.map(gercekTur);
  if (turler.some((t) => !t || !IZINLI_TURLER.has(t))) {
    return oturumCereziniEkle(
      NextResponse.json({ hata: "Fatura yalnız JPG, PNG, WebP veya PDF biçiminde olmalıdır." }, { status: 415 }),
      yeniOturumCerez,
    );
  }
  const toplamSayfa = baytlar.reduce(
    (toplam, bayt, i) => toplam + (turler[i] === "application/pdf" ? Math.max(1, pdfSayfaSayisi(bayt)) : 1),
    0,
  );
  if (toplamSayfa > MAKS_SAYFA) {
    return oturumCereziniEkle(
      NextResponse.json({ hata: `Tek faturada en fazla ${MAKS_SAYFA} sayfa yüklenebilir.` }, { status: 400 }),
      yeniOturumCerez,
    );
  }

  const ozet = Buffer.concat(
    baytlar.map((b) => {
      const uzunluk = Buffer.alloc(4);
      uzunluk.writeUInt32BE(b.length, 0);
      return Buffer.concat([uzunluk, Buffer.from(b)]);
    }),
  );
  const parmakIzi = belgeParmakIzi(ozet);
  const eskiId = await parmakIzindenIslemBul(admin, storeId, parmakIzi);
  const onceki = eskiId ? await islemiYukle(admin, storeId, eskiId) : null;
  let sifirlanacakOnceki: KayitliIslem | null = null;
  if (onceki?.satirlar.length) {
    const sahipMudahalesi = await oncekiSahipMudahalesiVarMi(admin, storeId, onceki);
    const sifirlanmali = !sahipMudahalesi && (yenidenOku || !oncekiIslemSaglikliMi(onceki));
    if (!sifirlanmali) {
      const sonuc = await faturaTaslakYanitiniHazirla(admin, storeId, ownerSlug, onceki);
      return oturumCereziniEkle(
        NextResponse.json(sonuc, {
          status: sonuc.hazirlaniyor ? 202 : 200,
          headers: { "Cache-Control": "private, no-store" },
        }),
        yeniOturumCerez,
      );
    }
    sifirlanacakOnceki = onceki;
  }
  const oluYarimId = eskiId ? null : await basarisizYarimIslemBul(admin, storeId, parmakIzi);
  const haricTutulacakId = sifirlanacakOnceki?.islemKimligi ?? oluYarimId;

  const yayinlanmamisMisafir = magaza.data?.is_published === false && !magaza.data?.user_id;
  if (yayinlanmamisMisafir) {
    const faturaSayisiSorgusu = admin
      .from("invoice_jobs")
      .select("id", { count: "exact", head: true })
      .eq("store_id", storeId);
    const { count: hamFaturaSayisi } =
      haricTutulacakId && typeof faturaSayisiSorgusu.neq === "function"
        ? await faturaSayisiSorgusu.neq("id", haricTutulacakId)
        : await faturaSayisiSorgusu;
    const mevcutFaturaSayisi =
      haricTutulacakId && typeof faturaSayisiSorgusu.neq !== "function"
        ? Math.max(0, (hamFaturaSayisi ?? 0) - 1)
        : (hamFaturaSayisi ?? 0);
    if (mevcutFaturaSayisi >= TASLAK_MAKS_FARKLI_FATURA) {
      return oturumCereziniEkle(
        NextResponse.json(
          {
            hata: `Vitrinini yayınlamadan önce en fazla ${TASLAK_MAKS_FARKLI_FATURA} farklı fatura yükleyebilirsin. Mevcut ürünlerinle vitrinini yayınladıktan sonra devam edebilirsin.`,
          },
          { status: 429 },
        ),
        yeniOturumCerez,
      );
    }

    let ipAnahtari = "";
    try {
      ipAnahtari = fingerprintClient(getClientIp(request));
    } catch {
      return oturumCereziniEkle(
        NextResponse.json(
          { hata: "Fatura okuma geçici olarak kullanılamıyor. Bir dakika sonra tekrar dene." },
          { status: 503, headers: { "Retry-After": "60" } },
        ),
        yeniOturumCerez,
      );
    }
    const ipEngel = await kotaDenetle(
      admin,
      `fatura_oku_ip:${ipAnahtari}`,
      TASLAK_IP_LIMIT_SAAT,
      (sn) => `Çok fazla deneme yapıldı. ${sn} sn sonra tekrar dene.`,
    );
    if (ipEngel) return oturumCereziniEkle(ipEngel, yeniOturumCerez);

    const genelEngel = await kotaDenetle(
      admin,
      "fatura_oku_misafir_genel",
      TASLAK_GENEL_LIMIT_SAAT,
      (sn) => `Fatura okuyucu şu an yoğun. ${sn} sn sonra tekrar dene.`,
    );
    if (genelEngel) return oturumCereziniEkle(genelEngel, yeniOturumCerez);
  }

  const vitrinEngel = await kotaDenetle(
    admin,
    `fatura_oku:${ownerSlug}`,
    yayinlanmamisMisafir ? TASLAK_VITRIN_LIMIT_SAAT : VITRIN_BASINA_LIMIT,
    (sn) => `Çok fazla fatura okudun. ${sn} sn sonra dene.`,
  );
  if (vitrinEngel) return oturumCereziniEkle(vitrinEngel, yeniOturumCerez);

  if (!faturaPrizAnahtari()) {
    return oturumCereziniEkle(
      NextResponse.json({ hata: "Fatura okuyucu hazır değil." }, { status: 503 }),
      yeniOturumCerez,
    );
  }
  if (sifirlanacakOnceki) {
    try {
      await hamFaturaBelgesiniImhaEt({
        admin,
        storeId,
        slug: ownerSlug,
        islemKimlikleri: [sifirlanacakOnceki.islemKimligi],
        veritabaniKaydiSilinecekMi: true,
      });
      await hataliOncekiIslemiSifirla(admin, storeId, sifirlanacakOnceki);
    } catch (err) {
      console.error("[fatura-oku] hatali onceki islem sifirlanamadi", {
        jobId: sifirlanacakOnceki.islemKimligi,
        hata: err instanceof Error ? err.message : String(err),
      });
      return oturumCereziniEkle(
        NextResponse.json({ hata: "Önceki eksik fatura sıfırlanamadı. Tekrar dene." }, { status: 503 }),
        yeniOturumCerez,
      );
    }
  } else if (oluYarimId) {
    await hamFaturaBelgesiniImhaEt({
      admin,
      storeId,
      slug: ownerSlug,
      islemKimlikleri: [oluYarimId],
      veritabaniKaydiSilinecekMi: true,
    });
    const { error: yarimSilmeHatasi } = await admin
      .from("invoice_jobs")
      .delete()
      .eq("id", oluYarimId)
      .eq("store_id", storeId)
      .eq("ingest_complete", false);
    if (yarimSilmeHatasi) {
      return oturumCereziniEkle(
        NextResponse.json({ hata: "Önceki eksik fatura sıfırlanamadı. Tekrar dene." }, { status: 503 }),
        yeniOturumCerez,
      );
    }
  }
  const fotograflar = baytlar.map((b, i) => `data:${turler[i]};base64,${Buffer.from(b).toString("base64")}`);
  try {
    const id = await faturayiArkaPlanaGonder(admin, storeId, parmakIzi, fotograflar);
    fotograflar.length = 0;
    return oturumCereziniEkle(
      NextResponse.json(bekleyenFaturaYaniti(id), {
        status: 202,
        headers: { "Cache-Control": "private, no-store" },
      }),
      yeniOturumCerez,
    );
  } catch (err) {
    fotograflar.length = 0;
    const kod = err instanceof Error ? err.message : "OKUYUCU_CEVAP_VERMEDI";
    return oturumCereziniEkle(
      NextResponse.json({ hata: arkaPlanFaturaHatasi(kod) }, { status: 503 }),
      yeniOturumCerez,
    );
  }
}

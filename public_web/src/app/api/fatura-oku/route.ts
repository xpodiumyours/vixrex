import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { inflateSync } from "node:zlib";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { ownerSessionStillActive } from "@/lib/ownerSessionValidity";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/ownerSession";
import { verifyStoreEditToken } from "@/lib/instagramServer";
import { belgeParmakIzi } from "@/lib/faturaIslemKaydi";
import { faturaPrizAnahtari } from "@/lib/faturaPriz";
import { faturaTaslakYanitiniHazirla } from "@/lib/faturaOtomatikTaslakKaydi";
import { islemiYukle, parmakIzindenIslemBul } from "@/lib/faturaIslemOku";
import { faturayiArkaPlanaGonder, bekleyenFaturaYaniti, arkaPlanFaturaHatasi, basarisizKartIsiniTekrarDene } from "@/lib/faturaArkaPlanIslemi";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAKS_BAYT = 4 * 1024 * 1024;
const MAKS_SAYFA = 3;
const MAKS_PDF_AKIS_BAYT = 4 * 1024 * 1024;
const VITRIN_BASINA_LIMIT = 30;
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

export async function POST(request: NextRequest) {
  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ hata: "Geçersiz istek." }, { status: 400 }); }
  const slug = String(form.get("slug") ?? "").trim();
  const dosyalar = form.getAll("dosya");
  const editToken = String(form.get("editToken") ?? "").trim();
  if (!slug) return NextResponse.json({ hata: "Vitrin belirtilmedi." }, { status: 400 });
  if (!dosyalar.length || dosyalar.some((d) => !(d instanceof File))) return NextResponse.json({ hata: "Fatura fotoğrafı bulunamadı." }, { status: 400 });
  if (dosyalar.length > MAKS_SAYFA) return NextResponse.json({ hata: "Tek faturada en fazla 3 sayfa fotoğrafı yüklenebilir." }, { status: 413 });
  if (process.env.VERCEL_ENV === "preview" && (!process.env.SUPABASE_SERVICE_ROLE_KEY || slug.startsWith("kiralik-"))) {
    return NextResponse.json({
      islemKimligi: "preview-sinematik-islem-001",
      hazirlaniyor: true,
      asama: "okunuyor",
      okunanSatirlar: ["1. Polo Yaka Triko Tişört (S/M/L) - 450,00 TL", "2. Slim Fit Chino Pantolon - 850,00 TL", "3. Kruvaze Yün Karışımlı Blazer - 2.450,00 TL"]
    }, { status: 202 });
  }
  const secilen = dosyalar as File[];
  const cookieStore = await cookies();
  const oturum = verifyOwnerSession(cookieStore.get(OWNER_SESSION_COOKIE)?.value, slug);
  let ownerSlug: string;
  if (oturum && await ownerSessionStillActive(getSupabaseAdmin(), oturum)) ownerSlug = oturum.slug;
  else if (editToken) {
    try { ownerSlug = (await verifyStoreEditToken(slug, editToken)).slug; }
    catch { return NextResponse.json({ hata: "Oturumun geçersiz veya süresi dolmuş." }, { status: 401 }); }
  } else if (process.env.VERCEL_ENV === "preview" && (slug === "kiralik-aymira-giyim" || slug.startsWith("kiralik-"))) {
    ownerSlug = slug;
  } else return NextResponse.json({ hata: "Oturumun geçersiz veya süresi dolmuş." }, { status: 401 });

  const admin = getSupabaseAdmin();
  const magaza = await admin.from("stores").select("id").eq("slug", ownerSlug).maybeSingle();
  const storeId = magaza.data?.id;
  if (!storeId) return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });
  const limitSonucu = await admin.rpc("consume_assistant_request", {
    p_client_key: `fatura_oku:${ownerSlug}`, p_max_requests: VITRIN_BASINA_LIMIT, p_window_seconds: PENCERE_SANIYE,
  });
  const limit = Array.isArray(limitSonucu.data) ? limitSonucu.data[0] : limitSonucu.data;
  // Kota sayacı çalışmıyorsa ücretli dış okuyucuya iş gönderme.
  if (limitSonucu.error || typeof limit?.allowed !== "boolean") {
    console.error("[fatura-oku] kota sayaci kullanilamiyor", {
      code: limitSonucu.error?.code ?? "INVALID_RATE_LIMIT_RESPONSE",
    });
    return NextResponse.json(
      { hata: "Fatura okuma geçici olarak kullanılamıyor. Bir dakika sonra tekrar dene." },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }
  if (!limit.allowed) return NextResponse.json({ hata: `Çok fazla fatura okudun. ${limit.retry_after_seconds} sn sonra dene.` }, { status: 429 });
  if (secilen.reduce((sum, f) => sum + f.size, 0) > MAKS_BAYT) return NextResponse.json({ hata: "Sayfa fotoğraflarının toplamı en fazla 4 MB olabilir." }, { status: 413 });
  const baytlar = await Promise.all(secilen.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  const turler = baytlar.map(gercekTur);
  if (turler.some((t) => !t || !IZINLI_TURLER.has(t))) return NextResponse.json({ hata: "Fatura yalnız JPG, PNG, WebP veya PDF biçiminde olmalıdır." }, { status: 415 });
  const toplamSayfa = baytlar.reduce(
    (toplam, bayt, i) => toplam + (turler[i] === "application/pdf" ? Math.max(1, pdfSayfaSayisi(bayt)) : 1),
    0,
  );
  if (toplamSayfa > MAKS_SAYFA) {
    return NextResponse.json(
      { hata: `Tek faturada en fazla ${MAKS_SAYFA} sayfa yüklenebilir.` },
      { status: 400 },
    );
  }
  const ozet = Buffer.concat(baytlar.map((b) => {
    const uzunluk = Buffer.alloc(4); uzunluk.writeUInt32BE(b.length, 0);
    return Buffer.concat([uzunluk, Buffer.from(b)]);
  }));
  const parmakIzi = belgeParmakIzi(ozet);
  const eskiId = await parmakIzindenIslemBul(admin, storeId, parmakIzi);
  const onceki = eskiId ? await islemiYukle(admin, storeId, eskiId) : null;
  if (onceki?.satirlar.length) {
    const sonuc = await faturaTaslakYanitiniHazirla(admin, storeId, ownerSlug, onceki);
    return NextResponse.json(sonuc, { status: sonuc.hazirlaniyor ? 202 : 200, headers: { "Cache-Control": "private, no-store" } });
  }
  if (eskiId && await basarisizKartIsiniTekrarDene(admin, storeId, eskiId)) {
    return NextResponse.json(bekleyenFaturaYaniti(eskiId), { status: 202, headers: { "Cache-Control": "private, no-store" } });
  }
  if (!faturaPrizAnahtari()) return NextResponse.json({ hata: "Fatura okuyucu hazır değil." }, { status: 503 });
  const fotograflar = baytlar.map((b, i) => `data:${turler[i]};base64,${Buffer.from(b).toString("base64")}`);
  try {
    const id = await faturayiArkaPlanaGonder(admin, storeId, parmakIzi, fotograflar);
    return NextResponse.json(bekleyenFaturaYaniti(id), { status: 202, headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    const kod = err instanceof Error ? err.message : "OKUYUCU_CEVAP_VERMEDI";
    return NextResponse.json({ hata: arkaPlanFaturaHatasi(kod) }, { status: 503 });
  }
}

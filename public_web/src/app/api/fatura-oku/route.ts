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
import {
  arkaPlanFaturaHatasi,
  bekleyenFaturaYaniti,
  faturayiArkaPlanaGonder,
} from "@/lib/faturaArkaPlanIslemi";
import { cozMagazaPaketDurumu, type MagazaPaketDurumu } from "@/lib/magazaPaketDurumu";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAKS_BAYT = 4 * 1024 * 1024;
const MAKS_SAYFA = 3;
const MAKS_PDF_AKIS_BAYT = 4 * 1024 * 1024;
const TASLAK_IP_LIMIT_SAAT = 3;
const TASLAK_GENEL_LIMIT_SAAT = 100;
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

interface KotaTuketimi {
  anahtar: string;
  pencereSaniye: number;
}

interface IadeDurumu {
  kotalar: KotaTuketimi[];
  ekAdet: number;
  ekSatir: number;
  satirIsi: { id: string; onceki: number } | null;
}

async function kotaDenetle(
  admin: ReturnType<typeof getSupabaseAdmin>,
  anahtar: string,
  maks: number,
  pencereSaniye: number,
  hataMesaji: (saniye: number) => string,
  tuketimler?: KotaTuketimi[],
): Promise<NextResponse | null> {
  const limitSonucu = await admin.rpc("consume_assistant_request", {
    p_client_key: anahtar,
    p_max_requests: maks,
    p_window_seconds: pencereSaniye,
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
  tuketimler?.push({ anahtar, pencereSaniye });
  return null;
}

function satirKotasiDolduYaniti(): NextResponse {
  return NextResponse.json(
    {
      hata: "Fatura satır hakkınız doldu. Yeni fatura okutmak için mağaza paketinizi yükseltin veya ek fatura paketi alın.",
      kod: "FATURA_SATIR_KOTASI_DOLDU",
    },
    { status: 429 },
  );
}

function ekKrediYetersizYaniti(): NextResponse {
  return NextResponse.json(
    {
      hata: "Ek fatura hakkınız doldu. Yeni fatura okutmak için mağaza paketinizi yükseltin veya ek fatura paketi alın.",
      kod: "INSUFFICIENT_EXTRA_CREDITS",
    },
    { status: 429 },
  );
}

function kotaSayaciDogrulanamadiYaniti(): NextResponse {
  return NextResponse.json(
    { hata: "Fatura kota sayacı şu an doğrulanamıyor, lütfen biraz sonra tekrar deneyin." },
    { status: 503, headers: { "Retry-After": "60" } },
  );
}

interface DonemSatirDurumu {
  toplamSatir: number;
  oncedenMahsupEdilen: number;
  sonIsKimligi: string | null;
  sonIsMahsubu: number;
}

const AKTIF_IS_ZAMAN_ASIMI_MS = 720_000;

function aktifIsRezerveSatiri(kayit: unknown, haricTutulacakId?: string | null): number {
  if (!kayit || typeof kayit !== "object") return 0;
  const satir = kayit as { id?: unknown; discovery_state?: unknown };
  if (typeof satir.id === "string" && haricTutulacakId && satir.id === haricTutulacakId) return 0;
  const ds = satir.discovery_state;
  if (!ds || typeof ds !== "object" || Array.isArray(ds)) return 0;
  const durum = ds as Record<string, unknown>;
  const googleDurum = typeof durum.googleInteractionStatus === "string" ? durum.googleInteractionStatus : "";
  if (googleDurum === "failed" || googleDurum === "completed") return 0;
  const baslangicMs = Date.parse(String(durum.googleInteractionBaslangic ?? ""));
  if (Number.isFinite(baslangicMs) && Date.now() - baslangicMs > AKTIF_IS_ZAMAN_ASIMI_MS) return 0;
  if (Array.isArray(durum.araSatirlar) && durum.araSatirlar.length > 0) return durum.araSatirlar.length;
  if (typeof durum.maksSatirHakki === "number" && Number.isFinite(durum.maksSatirHakki) && durum.maksSatirHakki > 0) {
    return Math.trunc(durum.maksSatirHakki);
  }
  return 0;
}

async function aktifIsRezerveSatirSayisi(
  admin: ReturnType<typeof getSupabaseAdmin>,
  storeId: string,
  haricTutulacakId?: string | null,
): Promise<number> {
  const { data, error } = await admin
    .from("invoice_jobs")
    .select("id, discovery_state")
    .eq("store_id", storeId)
    .eq("ingest_complete", false);
  if (error) throw new Error("FATURA_KOTA_SAYACI_OKUNAMADI");
  if (!Array.isArray(data)) return 0;
  return data.reduce((toplam, kayit) => toplam + aktifIsRezerveSatiri(kayit, haricTutulacakId), 0);
}

async function donemSatirDurumunuAl(
  admin: ReturnType<typeof getSupabaseAdmin>,
  storeId: string,
  baslangicMs?: number,
): Promise<DonemSatirDurumu> {
  let isSorgusu = admin
    .from("invoice_jobs")
    .select("id, extra_lines_charged")
    .eq("store_id", storeId)
    .eq("ingest_complete", true);
  if (baslangicMs !== undefined && typeof isSorgusu.gte === "function") {
    isSorgusu = isSorgusu.gte("created_at", new Date(baslangicMs).toISOString());
  }
  if (typeof isSorgusu.order === "function") {
    isSorgusu = isSorgusu.order("created_at", { ascending: true });
  }
  const { data: isler, error: isHatasi } = await isSorgusu;
  if (isHatasi) throw new Error("FATURA_KOTA_SAYACI_OKUNAMADI");
  const isKayitlari: Array<{ id: string; mahsup: number }> = [];
  if (Array.isArray(isler)) {
    for (const is of isler) {
      if (typeof is === "string") {
        isKayitlari.push({ id: is, mahsup: 0 });
        continue;
      }
      if (!is || typeof is !== "object" || typeof (is as { id?: unknown }).id !== "string") continue;
      const mahsup = Number((is as { extra_lines_charged?: unknown }).extra_lines_charged ?? 0);
      isKayitlari.push({
        id: (is as { id: string }).id,
        mahsup: Number.isFinite(mahsup) && mahsup > 0 ? Math.trunc(mahsup) : 0,
      });
    }
  }
  if (isKayitlari.length === 0) {
    return { toplamSatir: 0, oncedenMahsupEdilen: 0, sonIsKimligi: null, sonIsMahsubu: 0 };
  }
  const { count, error: satirHatasi } = await admin
    .from("invoice_job_lines")
    .select("job_id", { count: "exact", head: true })
    .in("job_id", isKayitlari.map((kayit) => kayit.id));
  if (satirHatasi) throw new Error("FATURA_KOTA_SAYACI_OKUNAMADI");
  const sonKayit = isKayitlari[isKayitlari.length - 1];
  return {
    toplamSatir: typeof count === "number" && Number.isFinite(count) ? count : 0,
    oncedenMahsupEdilen: isKayitlari.reduce((toplam, kayit) => toplam + kayit.mahsup, 0),
    sonIsKimligi: sonKayit.id,
    sonIsMahsubu: sonKayit.mahsup,
  };
}

async function ekFaturaAdetKredisiniDus(
  admin: ReturnType<typeof getSupabaseAdmin>,
  storeId: string,
  adet: number,
): Promise<"tamam" | "yetersiz" | "hata"> {
  try {
    const { error } = await admin.rpc("consume_store_extra_invoice_credit", {
      p_store_id: storeId,
      p_adet: adet,
      p_satir: 0,
    });
    if (error) {
      const kod = String(error.message ?? "");
      if (kod.includes("INSUFFICIENT_EXTRA_CREDITS")) return "yetersiz";
      console.error("[fatura-oku] ek fatura kredisi düşülemedi", {
        code: error.code ?? "EXTRA_CREDIT_CONSUME_FAILED",
      });
      return "hata";
    }
    return "tamam";
  } catch {
    return "hata";
  }
}

async function tuketilenleriIadeEt(
  admin: ReturnType<typeof getSupabaseAdmin>,
  storeId: string,
  iade: IadeDurumu,
): Promise<void> {
  for (const tuketim of iade.kotalar) {
    try {
      await admin.rpc("refund_assistant_request", {
        p_scope: tuketim.anahtar,
        p_key: "",
        p_window_seconds: tuketim.pencereSaniye,
      });
    } catch {}
  }
  if (iade.ekAdet > 0 || iade.ekSatir > 0) {
    try {
      await admin.rpc("refund_store_extra_invoice_credit", {
        p_store_id: storeId,
        p_adet: iade.ekAdet,
        p_satir: iade.ekSatir,
      });
    } catch {}
  }
  if (iade.satirIsi) {
    try {
      await admin
        .from("invoice_jobs")
        .update({ extra_lines_charged: iade.satirIsi.onceki })
        .eq("id", iade.satirIsi.id);
    } catch {}
  }
  iade.kotalar.length = 0;
  iade.ekAdet = 0;
  iade.ekSatir = 0;
  iade.satirIsi = null;
}

type SatirKotasiSonucu =
  | { engel: NextResponse }
  | { engel: null; maksSatirHakki: number; bazKalanSatir: number; kalanEkSatir: number };

async function satirKotasiEngeliniCoz(
  admin: ReturnType<typeof getSupabaseAdmin>,
  storeId: string,
  paketDurumu: MagazaPaketDurumu,
  iade: IadeDurumu,
  baslangicMs?: number,
  haricTutulacakId?: string | null,
): Promise<SatirKotasiSonucu> {
  let satirDurumu: DonemSatirDurumu;
  let aktifRezerve: number;
  try {
    [satirDurumu, aktifRezerve] = await Promise.all([
      donemSatirDurumunuAl(admin, storeId, baslangicMs),
      aktifIsRezerveSatirSayisi(admin, storeId, haricTutulacakId),
    ]);
  } catch {
    return { engel: kotaSayaciDogrulanamadiYaniti() };
  }
  const toplamAsim = Math.max(0, satirDurumu.toplamSatir - paketDurumu.bazFaturaSatirTavani);
  const yeniDusulecekSatir = Math.max(0, toplamAsim - satirDurumu.oncedenMahsupEdilen);
  let mahsupEdilen = 0;
  if (yeniDusulecekSatir > 0) {
    const dusulecek = Math.min(paketDurumu.ekFaturaSatir, yeniDusulecekSatir);
    if (dusulecek > 0) {
      const { error: krediHatasi } = await admin.rpc("consume_store_extra_invoice_credit", {
        p_store_id: storeId,
        p_adet: 0,
        p_satir: dusulecek,
      });
      if (krediHatasi) {
        if (String(krediHatasi.message ?? "").includes("INSUFFICIENT_EXTRA_CREDITS")) {
          return { engel: ekKrediYetersizYaniti() };
        }
        console.error("[fatura-oku] ek satır kredisi düşülemedi", {
          code: krediHatasi.code ?? "EXTRA_LINE_CREDIT_CONSUME_FAILED",
        });
        return { engel: kotaSayaciDogrulanamadiYaniti() };
      }
      iade.ekSatir += dusulecek;
      mahsupEdilen = dusulecek;
      if (satirDurumu.sonIsKimligi) {
        const { error: guncellemeHatasi } = await admin
          .from("invoice_jobs")
          .update({ extra_lines_charged: satirDurumu.sonIsMahsubu + dusulecek })
          .eq("id", satirDurumu.sonIsKimligi);
        if (guncellemeHatasi) {
          console.error("[fatura-oku] ek satır mahsubu işe yazılamadı", {
            code: guncellemeHatasi.code ?? "EXTRA_LINE_CHARGE_UPDATE_FAILED",
          });
          await tuketilenleriIadeEt(admin, storeId, iade);
          return { engel: kotaSayaciDogrulanamadiYaniti() };
        }
        iade.satirIsi = { id: satirDurumu.sonIsKimligi, onceki: satirDurumu.sonIsMahsubu };
      }
    }
  }
  const bazOncesiKalan = Math.max(0, paketDurumu.bazFaturaSatirTavani - satirDurumu.toplamSatir);
  const aktifEkRezerve = Math.max(0, aktifRezerve - bazOncesiKalan);
  const bazKalanSatir = Math.max(0, bazOncesiKalan - aktifRezerve);
  const kalanEkSatir = Math.max(0, paketDurumu.ekFaturaSatir - mahsupEdilen - aktifEkRezerve);
  const maksSatirHakki = bazKalanSatir + kalanEkSatir;
  if (satirDurumu.toplamSatir >= paketDurumu.bazFaturaSatirTavani) {
    if (yeniDusulecekSatir > paketDurumu.ekFaturaSatir || kalanEkSatir <= 0) {
      return { engel: satirKotasiDolduYaniti() };
    }
  }
  if (maksSatirHakki <= 0) {
    return { engel: satirKotasiDolduYaniti() };
  }
  return { engel: null, maksSatirHakki, bazKalanSatir, kalanEkSatir };
}

function tanismaFaturaKotasiYaniti(toplamTavan: number): NextResponse {
  return NextResponse.json(
    {
      hata: `Aktif üyeliğin olmadığı için en fazla ${toplamTavan} farklı fatura yükleyebilirsin. Devam etmek için üyeliğini aktifleştirebilirsin.`,
    },
    { status: 429 },
  );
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

  const yetki = await sahipYetkisi(slug, editToken, request.headers.get("authorization"), {
    kaliciHesapZorunlu: true,
  });
  if (!yetki.tamam) {
    return NextResponse.json(
      yetki.kod ? { hata: yetki.hata, kod: yetki.kod } : { hata: yetki.hata },
      { status: yetki.durum },
    );
  }
  const ownerSlug = yetki.slug;
  const yeniOturumCerez = yetki.yeniOturumCerez;

  const admin = getSupabaseAdmin();
  const magaza = await admin
    .from("stores")
    .select(
      "id, is_published, user_id, created_at, trial_started_at, premium_expires_at, plan_tier, extra_invoice_credits, extra_invoice_line_credits",
    )
    .eq("slug", ownerSlug)
    .maybeSingle();
  const storeId = magaza.data?.id;
  if (!storeId) return NextResponse.json({ hata: "Vitrin bulunamadı." }, { status: 404 });

  const iade: IadeDurumu = { kotalar: [], ekAdet: 0, ekSatir: 0, satirIsi: null };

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

  const paketDurumu = cozMagazaPaketDurumu(
    magaza.data as
      | {
          created_at?: string | null;
          trial_started_at?: string | null;
          premium_expires_at?: string | null;
          plan_tier?: string | null;
          billing_cycle?: string | null;
          extra_invoice_credits?: number | null;
          extra_invoice_line_credits?: number | null;
        }
      | null,
  );

  if (paketDurumu.pasifKartvizit) {
    return oturumCereziniEkle(
      NextResponse.json(
        {
          hata: "Mağaza paketinizin süresi doldu. Fatura okutmaya devam etmek için mağaza paketinizi seçin.",
          kod: "FATURA_PAKET_GEREKLI",
        },
        { status: 429 },
      ),
      yeniOturumCerez,
    );
  }

  let satirHakki: { maksSatirHakki: number; bazKalanSatir: number; kalanEkSatir: number };
  if (paketDurumu.katman === "tanisma") {
    const satirSonuc = await satirKotasiEngeliniCoz(admin, storeId, paketDurumu, iade, undefined, haricTutulacakId);
    if (satirSonuc.engel) return oturumCereziniEkle(satirSonuc.engel, yeniOturumCerez);
    satirHakki = { maksSatirHakki: satirSonuc.maksSatirHakki, bazKalanSatir: satirSonuc.bazKalanSatir, kalanEkSatir: satirSonuc.kalanEkSatir };

    const faturaSayisiSorgusu = admin
      .from("invoice_jobs")
      .select("id", { count: "exact", head: true })
      .eq("store_id", storeId);
    const { count: hamFaturaSayisi, error: faturaSayisiHatasi } =
      haricTutulacakId && typeof faturaSayisiSorgusu.neq === "function"
        ? await faturaSayisiSorgusu.neq("id", haricTutulacakId)
        : await faturaSayisiSorgusu;
    if (faturaSayisiHatasi) {
      await tuketilenleriIadeEt(admin, storeId, iade);
      return oturumCereziniEkle(kotaSayaciDogrulanamadiYaniti(), yeniOturumCerez);
    }
    const mevcutFaturaSayisi =
      haricTutulacakId && typeof faturaSayisiSorgusu.neq !== "function"
        ? Math.max(0, (hamFaturaSayisi ?? 0) - 1)
        : (hamFaturaSayisi ?? 0);
    if (mevcutFaturaSayisi >= paketDurumu.bazFaturaAdetTavani) {
      const toplamTavan = paketDurumu.toplamFaturaAdetTavani;
      if (paketDurumu.ekFaturaAdet < 1) {
        await tuketilenleriIadeEt(admin, storeId, iade);
        return oturumCereziniEkle(tanismaFaturaKotasiYaniti(toplamTavan), yeniOturumCerez);
      }
      const ekAdetSonucu = await ekFaturaAdetKredisiniDus(admin, storeId, 1);
      if (ekAdetSonucu === "yetersiz") {
        await tuketilenleriIadeEt(admin, storeId, iade);
        return oturumCereziniEkle(ekKrediYetersizYaniti(), yeniOturumCerez);
      }
      if (ekAdetSonucu !== "tamam") {
        await tuketilenleriIadeEt(admin, storeId, iade);
        return oturumCereziniEkle(tanismaFaturaKotasiYaniti(toplamTavan), yeniOturumCerez);
      }
      iade.ekAdet += 1;
    }

    let ipAnahtari = "";
    try {
      ipAnahtari = fingerprintClient(getClientIp(request));
    } catch {
      await tuketilenleriIadeEt(admin, storeId, iade);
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
      PENCERE_SANIYE,
      (sn) => `Çok fazla deneme yapıldı. ${sn} sn sonra tekrar dene.`,
      iade.kotalar,
    );
    if (ipEngel) {
      await tuketilenleriIadeEt(admin, storeId, iade);
      return oturumCereziniEkle(ipEngel, yeniOturumCerez);
    }

    const genelEngel = await kotaDenetle(
      admin,
      "fatura_oku_misafir_genel",
      TASLAK_GENEL_LIMIT_SAAT,
      PENCERE_SANIYE,
      (sn) => `Fatura okuyucu şu an yoğun. ${sn} sn sonra tekrar dene.`,
      iade.kotalar,
    );
    if (genelEngel) {
      await tuketilenleriIadeEt(admin, storeId, iade);
      return oturumCereziniEkle(genelEngel, yeniOturumCerez);
    }
  } else {
    const satirSonuc = await satirKotasiEngeliniCoz(
      admin,
      storeId,
      paketDurumu,
      iade,
      Date.now() - 30 * 24 * 60 * 60 * 1000,
      haricTutulacakId,
    );
    if (satirSonuc.engel) return oturumCereziniEkle(satirSonuc.engel, yeniOturumCerez);
    satirHakki = { maksSatirHakki: satirSonuc.maksSatirHakki, bazKalanSatir: satirSonuc.bazKalanSatir, kalanEkSatir: satirSonuc.kalanEkSatir };

    const kotaAnahtari = storeId || ownerSlug;
    const gunlukTavan = paketDurumu.kotalar.faturaGunlukTavan;
    const gunlukEngel = await kotaDenetle(
      admin,
      `fatura_oku_premium_gunluk:${kotaAnahtari}`,
      gunlukTavan,
      86_400,
      (sn) => `Günlük fatura okuma sınırına ulaştın (${gunlukTavan} fatura/gün). ${sn} saniye sonra tekrar deneyebilirsin.`,
      iade.kotalar,
    );
    if (gunlukEngel) {
      await tuketilenleriIadeEt(admin, storeId, iade);
      return oturumCereziniEkle(gunlukEngel, yeniOturumCerez);
    }

    const bazAdetTavani = paketDurumu.bazFaturaAdetTavani;
    const aylikEngel = await kotaDenetle(
      admin,
      `fatura_oku_premium_30gun:${kotaAnahtari}`,
      bazAdetTavani,
      2_592_000,
      (sn) => `30 günlük fatura okuma sınırına ulaştın (${bazAdetTavani} fatura/30 gün). ${sn} saniye sonra tekrar deneyebilirsin.`,
      iade.kotalar,
    );
    if (aylikEngel) {
      if (aylikEngel.status !== 429) {
        await tuketilenleriIadeEt(admin, storeId, iade);
        return oturumCereziniEkle(aylikEngel, yeniOturumCerez);
      }
      if (paketDurumu.ekFaturaAdet < 1) {
        await tuketilenleriIadeEt(admin, storeId, iade);
        return oturumCereziniEkle(aylikEngel, yeniOturumCerez);
      }
      const ekAdetSonucu = await ekFaturaAdetKredisiniDus(admin, storeId, 1);
      if (ekAdetSonucu === "yetersiz") {
        await tuketilenleriIadeEt(admin, storeId, iade);
        return oturumCereziniEkle(ekKrediYetersizYaniti(), yeniOturumCerez);
      }
      if (ekAdetSonucu !== "tamam") {
        await tuketilenleriIadeEt(admin, storeId, iade);
        return oturumCereziniEkle(aylikEngel, yeniOturumCerez);
      }
      iade.ekAdet += 1;
    }
  }

  if (!faturaPrizAnahtari()) {
    await tuketilenleriIadeEt(admin, storeId, iade);
    return oturumCereziniEkle(
      NextResponse.json({ hata: "Fatura okuyucu hazır değil." }, { status: 503 }),
      yeniOturumCerez,
    );
  }
  if (sifirlanacakOnceki) {
    try {
      await hataliOncekiIslemiSifirla(admin, storeId, sifirlanacakOnceki);
    } catch (err) {
      console.error("[fatura-oku] hatali onceki islem sifirlanamadi", {
        jobId: sifirlanacakOnceki.islemKimligi,
        hata: err instanceof Error ? err.message : String(err),
      });
      await tuketilenleriIadeEt(admin, storeId, iade);
      return oturumCereziniEkle(
        NextResponse.json({ hata: "Önceki eksik fatura sıfırlanamadı. Tekrar dene." }, { status: 503 }),
        yeniOturumCerez,
      );
    }
  } else if (oluYarimId) {
    const { error: yarimSilmeHatasi } = await admin
      .from("invoice_jobs")
      .delete()
      .eq("id", oluYarimId)
      .eq("store_id", storeId)
      .eq("ingest_complete", false);
    if (yarimSilmeHatasi) {
      await tuketilenleriIadeEt(admin, storeId, iade);
      return oturumCereziniEkle(
        NextResponse.json({ hata: "Önceki eksik fatura sıfırlanamadı. Tekrar dene." }, { status: 503 }),
        yeniOturumCerez,
      );
    }
  }
  const fotograflar = baytlar.map((b, i) => `data:${turler[i]};base64,${Buffer.from(b).toString("base64")}`);
  try {
    const id = await faturayiArkaPlanaGonder(admin, storeId, parmakIzi, fotograflar, satirHakki);
    return oturumCereziniEkle(
      NextResponse.json(bekleyenFaturaYaniti(id), {
        status: 202,
        headers: { "Cache-Control": "private, no-store" },
      }),
      yeniOturumCerez,
    );
  } catch (err) {
    await tuketilenleriIadeEt(admin, storeId, iade);
    const kod = err instanceof Error ? err.message : "OKUYUCU_CEVAP_VERMEDI";
    return oturumCereziniEkle(
      NextResponse.json({ hata: arkaPlanFaturaHatasi(kod) }, { status: 503 }),
      yeniOturumCerez,
    );
  }
}

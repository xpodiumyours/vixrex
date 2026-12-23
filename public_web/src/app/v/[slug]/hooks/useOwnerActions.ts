"use client";

import { useCallback, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { resolveVitrinProfile } from "@/lib/vitrinProfile";
import { taslakClientId } from "@/lib/canliVitrinSenkron";
import { FIELD_BY_KEY, type VitrinField } from "@/lib/vitrinFieldSchema";
import { serbestMetindenAlanlariCikar, type SerbestMetinSonuc } from "@/lib/serbestMetinCikarim";
import { handleVixrexNluMessage, vixrexSunucuNluGerekliMi, type VixrexPipelineResult } from "@/lib/vixrexNluPipeline";
import { vixrexYasalVeyaYayinEngeliMi } from "@/lib/vixrexAsistanKalkan";
import { resolveVixrexIntentsAll } from "@/lib/vixrexIntentResolver";
import { VIXREX_NIYET_ALAN_BY_ANAHTAR } from "@/lib/vixrexNiyetSozlugu";
import { extractVixrexValue, digerAlanaAitIpucuVarMi } from "@/lib/vixrexValueExtractor";
import { resolveIlce } from "@/lib/turkeyPlaceMatcher";
import { getDistrictsForProvince, turkeyProvinces } from "@/lib/turkeyCities";
import { supabase } from "@/lib/supabase";
import type { Mesaj } from "./useOwnerChat";

/** Hangi alan hangi tür hazır görsele karşılık geliyor. */
const GORSEL_TURU: Record<string, "cover" | "logo_placeholder" | "gallery" | "product"> = {
  kapakGorseli: "cover",
  logo: "logo_placeholder",
  hakkindaGorsel: "gallery",
};

/** globals.css'teki kısa "değişti" parıltısı. */
const PARLAMA_SINIFI = "vixrex-degisti";

const ANLIK_METIN_ALANLARI = new Set([
  "isletmeAdi",
  "heroRozet",
  "ustTanitimRozeti",
  "kisaTanitim",
  "adres",
  "calismaSaatleri",
  "telefon",
  "eposta",
  "hakkindaUstBaslik",
  "hakkindaBaslik",
  "hakkindaMetin",
  "hakkindaYazisi",
]);

export function vitrindeAnlikMetinYansit(anahtar: string, metin: string): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") return false;
  if (!ANLIK_METIN_ALANLARI.has(anahtar)) return false;
  const oge = document.querySelector(`[data-vixrex-editable="${anahtar}"]`);
  if (!oge) return false;
  if (oge.querySelector("button, a, input, select, textarea")) return false;
  const yalnizMetin = Array.from(oge.childNodes).every((dugum) => dugum.nodeType === 3);
  if (!yalnizMetin) return false;
  oge.textContent = metin;
  const kutu = oge.getBoundingClientRect();
  window.scrollTo({
    top: Math.max(0, window.scrollY + kutu.top - 116),
    behavior: "smooth",
  });
  return true;
}

export interface HazirGorsel {
  image_url: string;
  title?: string | null;
}

export function cozAktifAlanHazirGorselleri<T>(
  paket: { alanAnahtari: string; liste: T[] } | null,
  aktifAlanAnahtari: string | null | undefined,
): T[] {
  return paket && aktifAlanAnahtari && paket.alanAnahtari === aktifAlanAnahtari ? paket.liste : [];
}

export interface HazirGorselKontrolDurumu {
  istekNo: number;
  abortController: AbortController | null;
}

export function hazirGorselleriIptalEt(
  durum: HazirGorselKontrolDurumu,
  setHazirGorselPaketi: (paket: { alanAnahtari: string; liste: HazirGorsel[] } | null) => void,
  setHazirYuklenenAlan: (alan: string | null) => void,
) {
  durum.istekNo += 1;
  durum.abortController?.abort();
  durum.abortController = null;
  setHazirGorselPaketi(null);
  setHazirYuklenenAlan(null);
}

export async function hazirGorselleriYukle(girdi: {
  durum: HazirGorselKontrolDurumu;
  seciliAlan: VitrinField | null;
  mevcutHazirGorseller: HazirGorsel[];
  yerelTaslak: Record<string, unknown>;
  urunler?: ReadonlyArray<{ category?: string | null; kategori?: string | null; name?: string | null }>;
  mesajEkle: Deps["mesajEkle"];
  setHazirGorselPaketi: (paket: { alanAnahtari: string; liste: HazirGorsel[] } | null) => void;
  setHazirYuklenenAlan: (alan: string | null) => void;
  fetcher?: typeof fetch;
}) {
  const {
    durum,
    seciliAlan,
    mevcutHazirGorseller,
    yerelTaslak,
    urunler,
    mesajEkle,
    setHazirGorselPaketi,
    setHazirYuklenenAlan,
    fetcher = fetch,
  } = girdi;

  if (!seciliAlan || seciliAlan.tip !== "gorsel") return;

  if (mevcutHazirGorseller.length > 0) {
    setHazirGorselPaketi(null); // ikinci tıklamada kapanır
    return;
  }

  durum.istekNo += 1;
  const istekNo = durum.istekNo;
  durum.abortController?.abort();
  const controller = new AbortController();
  durum.abortController = controller;

  const hedefAnahtar = seciliAlan.anahtar;
  setHazirYuklenenAlan(hedefAnahtar);
  try {
    const profil = resolveVitrinProfile(
      (yerelTaslak.kategori as string) ?? null,
      (yerelTaslak.business_type as string) ?? null
    );
    const profilId = hazirKapakProfilId(yerelTaslak, urunler);
    const secilenProfil = profilId === profil.id ? profil : resolveVitrinProfile(profilId, profilId);
    const yanit = await fetcher(
      `/api/category-images?category=${encodeURIComponent(secilenProfil.id)}`,
      { signal: controller.signal }
    );
    if (!yanit.ok) throw new Error("category_images_http_error");
    const govde = await yanit.json();

    if (istekNo !== durum.istekNo || controller.signal.aborted) return;

    const tur = GORSEL_TURU[hedefAnahtar] ?? "gallery";
    const liste: HazirGorsel[] = govde?.images?.[tur] ?? [];

    if (liste.length === 0) {
      mesajEkle(
        "asistan",
        `${secilenProfil.label} kategorisi için hazır görsel bulunamadı. Kendi fotoğrafını yükleyebilirsin.`
      );
      return;
    }
    setHazirGorselPaketi({ alanAnahtari: hedefAnahtar, liste });
  } catch (err) {
    if (
      istekNo !== durum.istekNo ||
      controller.signal.aborted ||
      (err instanceof Error && err.name === "AbortError")
    ) {
      return;
    }
    mesajEkle("asistan", "Hazır görseller getirilemedi. Tekrar dene.");
  } finally {
    if (durum.abortController === controller) {
      durum.abortController = null;
    }
    if (istekNo === durum.istekNo) {
      setHazirYuklenenAlan(null);
    }
  }
}

export interface OwnerActionsHook {
  kaydediliyor: boolean;
  yayinlaniyor: boolean;
  silmeOnayi: boolean;
  hazirGorseller: HazirGorsel[];
  hazirYukleniyor: boolean;
  gorselYukle: (dosya: File) => Promise<void>;
  hazirGorselleriAc: () => Promise<void>;
  hazirGorselSec: (url: string) => Promise<void>;
  hazirGorselleriKapat: () => void;
  gonder: () => Promise<void>;
  alanAtla: () => Promise<void>;
  yayinla: () => Promise<void>;
  silmeOnayla: () => void;
  sil: () => Promise<void>;
  setSilmeOnayi: (v: boolean) => void;
  onayVeriliyor: boolean;
  onayVer: (beyanlar: { privacyAcknowledged: boolean; termsAccepted: boolean; publicationConsent: boolean }) => Promise<boolean>;
}

interface Deps {
  slug: string;
  seciliAlan: VitrinField | null;
  giris: string;
  yerelTaslak: Record<string, unknown>;
  mesajEkle: (
    kimden: Mesaj["kimden"],
    metin: string,
    hizliCevaplar?: Mesaj["hizliCevaplar"],
    sistemIkon?: Mesaj["sistemIkon"]
  ) => void;
  setAlan: (kolon: string, deger: unknown) => void;
  setGiris: (v: string) => void;
  /** Akıllı motor alanı anladı ama değeri eksikse o alanı seçili yapar —
   * esnaf devamında yalnız değeri yazsın. */
  alanSec?: (anahtar: string) => void;
  /** Kayıt (veya boş geçme) başarılı olunca çağrılır: sırada başka alan
   * varsa oraya geçer. */
  alanaGecVeyaBitir: (
    kaydedilenAnahtar: string,
    guncelTaslak?: Record<string, unknown>,
  ) => void;
  /** "Boş geç" kalıcı işaretlendiğinde yerel state'e yansıtır
   * (`useOwnerDraft.alanAtlandi`). */
  alanAtlandi: (anahtar: string) => void;
  girisRef?: React.RefObject<
    HTMLTextAreaElement | HTMLInputElement | HTMLSelectElement | null
  >;
  kayitOnayiniGoster?: (anahtar: string) => void;
  taslakUrunSayisi?: number;
  urunler?: ReadonlyArray<{ category?: string | null; kategori?: string | null; name?: string | null }>;
}

function dogrudanSecimDegeriMi(
  alan: VitrinField | null,
  metin: string,
  yerelTaslak: Record<string, unknown>,
): boolean {
  if (!alan || !metin) return false;
  if (alan.tip === "secim" && alan.secenekler?.includes(metin)) return true;
  if (alan.anahtar === "il") return turkeyProvinces.some((p) => p.name === metin);
  if (alan.anahtar === "ilce") {
    return getDistrictsForProvince(String(yerelTaslak.province_name ?? "")).includes(metin);
  }
  return false;
}

export function hazirKapakProfilId(
  yerelTaslak: Record<string, unknown>,
  urunler?: ReadonlyArray<{ category?: string | null; kategori?: string | null; name?: string | null }>
): string {
  const profil = resolveVitrinProfile(
    (yerelTaslak.kategori as string) ?? null,
    (yerelTaslak.business_type as string) ?? null
  );
  if (profil.id !== "diger") return profil.id;
  const kategoriBos = !String(yerelTaslak.kategori ?? "").trim();
  const businessTypeBos = !String(yerelTaslak.business_type ?? "").trim();
  if (!kategoriBos || !businessTypeBos || !urunler || urunler.length === 0) return profil.id;
  const metin = urunler
    .map((u) => [u.category, u.kategori, u.name].map((v) => String(v ?? "").trim()).filter(Boolean).join(" "))
    .filter(Boolean)
    .join(" ");
  if (!metin) return profil.id;
  const urunProfil = resolveVitrinProfile(metin, null);
  return urunProfil.id !== "diger" ? urunProfil.id : profil.id;
}

/**
 * Kaydedilen alanı sayfada kısa süre parlatır (Faz 2).
 *
 * Neden gerekli: değişiklik artık sayfaya anında yansıyor, ama esnaf
 * gözünü kutuya dikmişken vitrindeki yazının değiştiğini kaçırabiliyor.
 * Bu, "kaydettim" demenin sayfa üstündeki karşılığı.
 *
 * `router.refresh()` sunucudan gelen içerikle DOM'u yamalar, className'i
 * değiştirmez — bu yüzden sınıf tazeleme sırasında da yerinde kalır.
 */
function alaniParlat(anahtar: string) {
  if (typeof document === "undefined") return;
  const oge = document.querySelector(`[data-vixrex-editable="${anahtar}"]`);
  if (!oge) return;
  oge.classList.add(PARLAMA_SINIFI);
  window.setTimeout(() => oge.classList.remove(PARLAMA_SINIFI), 1400);
}

// Serbest metinden bonus alan çıkarımının VITRIN_FIELDS `anahtar`
// isimlerine eşlemesi.
const SERBEST_ANLATIM_ESLEME: ReadonlyArray<[keyof SerbestMetinSonuc, string]> = [
  ["whatsapp", "whatsapp"],
  ["kategoriEtiketi", "kategori"],
  ["calismaSaatleriMetni", "calismaSaatleri"],
  ["ilAdi", "il"],
  ["ilceAdi", "ilce"],
  ["adres", "adres"],
];

/**
 * Seçili bir kutuya (ör. "İşletme Adı") zengin bir cümle yazılınca, kutunun
 * KENDİ değerini cümleden temizce ayırmayı dener.
 *
 * 2026-09-03 (Casper canlıda buldu, kiralık-kafe vitrini): "işletme adım
 * Konak Kafe, whatsapp numaram 0542..." yazılınca eskiden TÜM cümle
 * olduğu gibi isim alanına kaydediliyordu ("KONAK KAFE 05421802573").
 * Whatsapp'ı `serbestMetindenAlanlariCikar` zaten AYRI ve doğru buluyordu
 * (regex kalıbı), ama isim kutusunun kendisi hiç ayrıştırılmıyordu.
 *
 * Üç adım, en güvenliden en riskliye:
 *  1) Seçili alan bonus'un kapsadığı (whatsapp/kategori/saat/il/ilçe/adres)
 *     kolonlardan biriyse, bonus'un kendi regex/sözlük tabanlı çıkarıcısı
 *     kullanılır — bu, anahtar kelime aramasından güçlüdür (ör. "whatsapp"
 *     kelimesi hiç geçmese de bir telefon kalıbını yakalar).
 *  2) Aksi hâlde 21 alanlık niyet motoru (hiçbir kutu seçili değilken zaten
 *     kullanılan aynı motor, `vixrexValueExtractor.ts`) cümlede bu alanın
 *     kendi anahtar kelimesini (ör. "işletme adı") arar ve ondan sonraki
 *     kısmı, BAŞKA bir alana ait ipucuna kadar (bkz. o dosyadaki sınır
 *     düzeltmesi) ayırır.
 *  3) İkisinden en az biri bir şey bulduysa, İKİSİ ARASINDA EN KISA OLAN
 *     kullanılır — bulaşma her zaman metni UZATIR, hiç kısaltmaz, o yüzden
 *     kısa olan daha temizdir (ör. adres bonus'u "adresimiz Atatürk Cad.
 *     No:24" döndürse de niyet motoru "Atatürk Cad. No:24" verir, ikincisi
 *     seçilir).
 *  4) İkisi de bir şey bulamadıysa: cümlede başka bir alana ait TANINAN bir
 *     ipucu var mı diye bakılır (`digerAlanaAitIpucuVarMi` — kelime sınırlı,
 *     kısa/genel eş-anlamları saymaz). Yoksa muhtemelen tek parça düz bir
 *     cevaptır (ör. uzun bir "hakkında" metni) — olduğu gibi kaydedilir.
 *     Varsa, hangi kısmın seçili alana ait olduğunu güvenle ayıramadık
 *     demektir — `null` döner, çağıran taraf ham metni YAZMAZ, dürüstçe
 *     sorar (bonus yine de diğer alanları ayrıca doğru kaydeder).
 */
export function temizlenmisSeciliDeger(metin: string, alan: VitrinField): string | null {
  const adaylar: string[] = [];

  const bonusAnahtari = SERBEST_ANLATIM_ESLEME.find(([, anahtar]) => anahtar === alan.anahtar)?.[0];
  if (bonusAnahtari) {
    const bonusDeger = serbestMetindenAlanlariCikar(metin)[bonusAnahtari];
    if (bonusDeger) adaylar.push(bonusDeger);
  }

  const niyetAlani = VIXREX_NIYET_ALAN_BY_ANAHTAR.get(alan.anahtar);
  if (niyetAlani) {
    const cikan = extractVixrexValue(metin, niyetAlani);
    if (cikan) adaylar.push(cikan);
  }

  if (adaylar.length > 0) {
    return adaylar.reduce((enKisa, aday) => (aday.length < enKisa.length ? aday : enKisa));
  }

  const bonus = serbestMetindenAlanlariCikar(metin);
  const bonusIpuclari = Object.entries(bonus).filter(([, v]) => Boolean(v));
  const normMetin = " " + metin.toLowerCase().replace(/ı/g, "i").replace(/İ/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c") + " ";
  const acikKategoriKalibi = /[^a-z0-9](kategorim[a-z]*|kategorisi|sektor[a-z]*|turum[a-z]*|turunuz|isletme turu|is kolum[a-z]*|is kolumuz)([^a-z0-9]|$)/.test(normMetin);
  const izinliIsletmeAdiBonusAnahtarlari = new Set(["kategoriEtiketi", "ilAdi", "ilceAdi"]);
  const sadeceKategoriIpucu =
    alan.anahtar === "isletmeAdi" &&
    bonusIpuclari.length > 0 &&
    bonusIpuclari.every(([k]) => izinliIsletmeAdiBonusAnahtarlari.has(k)) &&
    !digerAlanaAitIpucuVarMi(metin, alan.anahtar) &&
    !acikKategoriKalibi;
  const baskaIpucuVarMi =
    (bonusIpuclari.length > 0 && !sadeceKategoriIpucu) ||
    digerAlanaAitIpucuVarMi(metin, alan.anahtar);
  return baskaIpucuVarMi ? null : metin;
}

/**
 * "Esnaf 21 alanı tek tek dolaşmasın" (2026-09-02) — YENİ bir ekran
 * elemanı EKLEMEDEN: esnaf zaten var olan bir soru kutusuna (ör.
 * "İşletme adın?") normalden uzun bir cümle yazarsa, aynı kutu üstünden
 * arka planda diğer alanları da doldurur (bkz. serbestMetinCikarim.ts).
 * Az önce doğrudan cevaplanan alan (`cevaplananKolon`) hariç tutulur —
 * o zaten kendi normal yoluyla (gonder() içinde) kaydedildi.
 *
 * Bonus, gönderimin ANA sonucunu asla etkilemez: hata olursa sessizce
 * yutulur, "işledim" gibi yanıltıcı bir mesaj da verilmez (bkz.
 * serbestMetinCikarim.ts dosya başı yorumu — dürüstlük kuralı aynı).
 *
 * Güvenlik: bonus alanlar da tek kullanıcı cümlesinden çıktığı için parçalı
 * kayıt YASAK. Tümü batch route üzerinden tek transaction'da doğrulanır ve
 * yazılır; bir alan geçersizse bonusların hiçbiri uygulanmaz.
 */
// Döngü kırıcı (2026-09-25): asistan motoru aynı alana yazılan aynı
// değeri iki kez "işlemedi" derse artık sessizce soruyu tekrarlamak
// yerine alan kayıt yolunu dener; o da başarısızsa hatayı SOHBETE
// gerçek mesajla yazar. Arka plan: esnaf aynı adı tekrar tekrar
// yazıp sonsuz soru döngüsüne giriyordu; hata ekrana hiç çıkmıyordu.
const DONGU_KIRICI_ESIK = 2;

export async function bonusAlanlariCikarVeKaydet(
  metin: string,
  cevaplananKolon: string,
  slug: string,
  mesajEkle: Deps["mesajEkle"],
  setAlan: (kolon: string, deger: unknown) => void,
  routerRefresh: () => void,
) {
  const sonuc = serbestMetindenAlanlariCikar(metin);
  const bulunanlar = SERBEST_ANLATIM_ESLEME
    .map(([sonucAnahtari, anahtar]): {
      anahtar: string;
      kolon: string;
      etiket: string;
      deger: string | null;
    } | null => {
      const deger = sonuc[sonucAnahtari];
      const alan = FIELD_BY_KEY.get(anahtar);
      if (!deger || !alan || alan.kolon === cevaplananKolon) return null;
      return { anahtar, kolon: alan.kolon, etiket: alan.etiket, deger };
    })
    .filter((x): x is { anahtar: string; kolon: string; etiket: string; deger: string | null } => x !== null);

  const ilKaydi = bulunanlar.find((x) => x.anahtar === "il");
  const ilceKaydiVar = bulunanlar.some((x) => x.anahtar === "ilce");
  if (ilKaydi && !ilceKaydiVar && cevaplananKolon !== "district_name") {
    const ilceAlan = FIELD_BY_KEY.get("ilce");
    setAlan("district_name", null);
    if (ilceAlan) {
      bulunanlar.push({
        anahtar: "ilce",
        kolon: ilceAlan.kolon,
        etiket: ilceAlan.etiket,
        deger: null,
      });
    }
  }

  if (bulunanlar.length === 0) {
    routerRefresh();
    return;
  }

  try {
    const commandId = crypto.randomUUID();
    const yanit = await fetch("/api/owner-draft-batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug,
        commandId,
        degisiklikler: bulunanlar.map(({ anahtar, deger }) => ({ anahtar, deger })),
        clientId: taslakClientId(),
      }),
    });
    const govde = await yanit.json();
    if (!yanit.ok) {
      routerRefresh();
      mesajEkle("asistan", govde?.hata ?? "Ek alanlar kaydedilemedi.");
      return;
    }
    if (typeof govde?.commandId !== "string" || govde.commandId !== commandId) {
      routerRefresh();
      mesajEkle("asistan", "Ek alanlar kaydedildi ancak doğrulanamadı; vitrini yeniledim.");
      return;
    }

    const kesinDegisiklikler = Array.isArray(govde?.degisiklikler)
      ? (govde.degisiklikler as Array<{
          anahtar?: unknown;
          kolon?: unknown;
          etiket?: unknown;
          deger?: unknown;
        }>)
      : [];
    const basarili: Array<{ etiket: string }> = [];

    for (const item of kesinDegisiklikler) {
      if (typeof item.anahtar !== "string" || typeof item.kolon !== "string") continue;
      const alan = FIELD_BY_KEY.get(item.anahtar);
      if (!alan || alan.kolon !== item.kolon) continue;
      setAlan(alan.kolon, item.deger);
      basarili.push({
        etiket: typeof item.etiket === "string" ? item.etiket : alan.etiket,
      });
    }

    if (basarili.length !== bulunanlar.length) {
      routerRefresh();
      return;
    }

    routerRefresh();
    const liste = basarili.map(({ etiket }) => `✓ ${etiket}`).join("\n");
    mesajEkle(
      "asistan",
      `Yazdığından ayrıca şunları da anladım:\n${liste}`,
      [{ label: "Harika, devam et", payload: "onay_tamam" }],
      "✨"
    );
  } catch {
    // Bonus bir zenginleştirme: esnaf haberdar edilir, asıl kayıt bozulmaz.
    routerRefresh();
    mesajEkle("asistan", "Yazdığından çıkardığım ek alanlar kaydedilemedi; bağlantıyı kontrol et.");
  }
}

export function useOwnerActions({
  slug,
  seciliAlan,
  giris,
  yerelTaslak,
  mesajEkle,
  setAlan,
  setGiris,
  alanaGecVeyaBitir,
  alanAtlandi,
  alanSec,
  girisRef,
  kayitOnayiniGoster,
  taslakUrunSayisi = 0,
  urunler = [],
}: Deps): OwnerActionsHook {
  const router = useRouter();
  const [kaydediliyor, setKaydediliyor] = useState(false);
  // Döngü kırıcı hafızası: son reddedilen (alan, girdi) ve kaç kez.
  const sonReddedilenRef = useRef<{ anahtar: string; metin: string; adet: number } | null>(null);
  const [yayinlaniyor, setYayinlaniyor] = useState(false);
  const [silmeOnayi, setSilmeOnayi] = useState(false);
  const [onayVeriliyor, setOnayVeriliyor] = useState(false);
  const [hazirGorselPaketi, setHazirGorselPaketi] = useState<{
    alanAnahtari: string;
    liste: HazirGorsel[];
  } | null>(null);
  const [hazirYuklenenAlan, setHazirYuklenenAlan] = useState<string | null>(null);
  const hazirGorselIstekRef = useRef<HazirGorselKontrolDurumu>({
    istekNo: 0,
    abortController: null,
  });
  const hazirGorseller = cozAktifAlanHazirGorselleri(hazirGorselPaketi, seciliAlan?.anahtar);
  const hazirYukleniyor = Boolean(seciliAlan?.anahtar && hazirYuklenenAlan === seciliAlan.anahtar);

  const kayitSonrasiOnay = useCallback(
    (anahtar: string, deger?: unknown): boolean => {
      girisRef?.current?.blur();
      const anlikYansidi =
        typeof deger === "string" && vitrindeAnlikMetinYansit(anahtar, deger);
      kayitOnayiniGoster?.(anahtar);
      return anlikYansidi;
    },
    [girisRef, kayitOnayiniGoster],
  );

  // Görsel alanları: URL yazdırmak yerine dosya yükletiyoruz. Esnafın
  // elinde adres yok, telefonunda fotoğraf var.
  const gorselYukle = useCallback(
    async (dosya: File) => {
      if (!seciliAlan || seciliAlan.tip !== "gorsel") return;
      const alan = seciliAlan;

      mesajEkle("kullanici", `📷 ${dosya.name}`);
      setKaydediliyor(true);

      try {
        const form = new FormData();
        form.append("slug", slug);
        form.append("anahtar", alan.anahtar);
        form.append("dosya", dosya);

        const yukleme = await fetch("/api/owner-upload", {
          method: "POST",
          body: form,
        });
        const yuklemeGovde = await yukleme.json();

        if (!yukleme.ok) {
          mesajEkle("asistan", yuklemeGovde?.hata ?? "Görsel yüklenemedi.");
          return;
        }

        // Yükleme başarılı — adres NORMAL alan kayıt yolundan geçer. Böylece
        // doğrulama ve yetki kontrolü tek yerde kalır, ikinci kayıt yolu açılmaz.
        const kayit = await fetch("/api/owner-draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug,
            anahtar: alan.anahtar,
            deger: yuklemeGovde.url,
            clientId: taslakClientId(),
          }),
        });
        const kayitGovde = await kayit.json();

        if (!kayit.ok) {
          mesajEkle("asistan", kayitGovde?.hata ?? "Görsel kaydedilemedi.");
          return;
        }

        mesajEkle("asistan", `${alan.etiket} güncellendi.`);
        setAlan(alan.kolon, yuklemeGovde.url as unknown);
        kayitSonrasiOnay(alan.anahtar);
        // Sirali gecise TAZE taslak verilir: setAlan bu tepki turunda
        // henuz yansimadigi icin kaydedilen alan "bos" gorunurdu.
        const tazeTaslak = { ...yerelTaslak, [alan.kolon]: yuklemeGovde.url };
        // Sayfa sunucuda çizildiği için yeni değer ancak yeniden
        // okununca vitrine yansır — yoksa esnaf kaydeder, sayfada
        // eski yazı durmaya devam ederdi (Faz 2).
        router.refresh();
        alaniParlat(alan.anahtar);
        alanaGecVeyaBitir(alan.anahtar, tazeTaslak);
      } catch {
        mesajEkle("asistan", "Bağlantı kurulamadı. Tekrar dene.");
      } finally {
        setKaydediliyor(false);
      }
    },
    [seciliAlan, slug, mesajEkle, setAlan, alanaGecVeyaBitir, router, yerelTaslak, kayitSonrasiOnay]
  );

  const hazirGorselleriKapat = useCallback(() => {
    hazirGorselleriIptalEt(
      hazirGorselIstekRef.current,
      setHazirGorselPaketi,
      setHazirYuklenenAlan,
    );
  }, []);

  // Kategorinin hazır görsellerini getirir. Kategori anahtarı
  // vitrinProfile'dan çözülür — veritabanındaki category_key ile birebir
  // aynı (butik, kuafor, kafe_lokanta ...). 19 kategori × 10 görsel.
  const hazirGorselleriAc = useCallback(async () => {
    await hazirGorselleriYukle({
      durum: hazirGorselIstekRef.current,
      seciliAlan,
      mevcutHazirGorseller: hazirGorseller,
      yerelTaslak,
      urunler,
      mesajEkle,
      setHazirGorselPaketi,
      setHazirYuklenenAlan,
    });
  }, [seciliAlan, hazirGorseller, yerelTaslak, urunler, mesajEkle]);

  // Seçilen hazır görsel NORMAL alan kayıt yolundan geçer — yükleme
  // yolundan değil. Doğrulama ve yetki tek yerde kalır.
  const hazirGorselSec = useCallback(
    async (url: string) => {
      if (!seciliAlan) return;
      const alan = seciliAlan;

      mesajEkle("kullanici", "🖼️ hazır görsel seçildi");
      setKaydediliyor(true);
      try {
        const yanit = await fetch("/api/owner-draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug,
            anahtar: alan.anahtar,
            deger: url,
            clientId: taslakClientId(),
          }),
        });
        const govde = await yanit.json();

        if (!yanit.ok) {
          mesajEkle("asistan", govde?.hata ?? "Görsel kaydedilemedi.");
          return;
        }

        mesajEkle("asistan", `${alan.etiket} güncellendi.`);
        hazirGorselleriKapat();
        setAlan(alan.kolon, url);
        kayitSonrasiOnay(alan.anahtar);
        const tazeTaslak = { ...yerelTaslak, [alan.kolon]: url };
        // Sayfa sunucuda çizildiği için yeni değer ancak yeniden
        // okununca vitrine yansır — yoksa esnaf kaydeder, sayfada
        // eski yazı durmaya devam ederdi (Faz 2).
        router.refresh();
        alaniParlat(alan.anahtar);
        alanaGecVeyaBitir(alan.anahtar, tazeTaslak);
      } catch {
        mesajEkle("asistan", "Bağlantı kurulamadı. Tekrar dene.");
      } finally {
        setKaydediliyor(false);
      }
    },
    [seciliAlan, slug, mesajEkle, hazirGorselleriKapat, setAlan, alanaGecVeyaBitir, router, yerelTaslak, kayitSonrasiOnay]
  );

  // Alan kayıt yolu — döngü kırıcı da buraya düşer. Hata mesajları SOHBETE
  // gerçek metinle yazılır (sessiz yutma yasağı, 2026-09-25).
  const kaydetSeciliAlana = useCallback(async (hamMetin: string) => {
    const alan = seciliAlan;
    if (!alan) {
      mesajEkle("asistan", "Önce vitrinde düzenlenecek bir yere tıkla.");
      return;
    }
    const metin = hamMetin.trim();

    // Zengin cümle ayrıştırması (2026-09-03, bkz. temizlenmisSeciliDeger
    // yorumu): kısa girdilerde ve aç/kapa alanlarda davranış AYNI kalır —
    // ayrıştırma yalnız 15+ karakterlik metinlerde denenir (bonus'un
    // tetiklenme eşiğiyle aynı, aşağıda).
    const dogrudanSecim = dogrudanSecimDegeriMi(alan, metin, yerelTaslak);
    let gonderilecek: string | boolean;
    if (alan.tip === "acikKapali") {
      gonderilecek = ["evet", "aç", "açık", "göster", "true"].includes(metin.toLowerCase());
    } else if (dogrudanSecim || metin.length < 15) {
      gonderilecek = metin;
    } else {
      const temiz = temizlenmisSeciliDeger(metin, alan);
      if (temiz === null) {
        // Cümlede başka bir alana ait ipucu var ama seçili alanın kendi
        // değerini güvenle ayıramadık — ham metni YAZMAYIZ, dürüstçe
        // sorarız. Bonus yine de diğer alanları ayrıca doğru kaydeder.
        mesajEkle("kullanici", metin);
        mesajEkle(
          "asistan",
          `Bu cümlede birden fazla bilgi var gibi görünüyor. "${alan.etiket}" için sadece onu yazar mısın?`
        );
        setGiris("");
        return;
      }
      gonderilecek = temiz;
    }

    mesajEkle("kullanici", metin || "(boş bırak)");
    setKaydediliyor(true);

    try {
      const yanit = await fetch("/api/owner-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          anahtar: alan.anahtar,
          deger: gonderilecek,
          clientId: taslakClientId(),
        }),
      });
      const govde = await yanit.json();

      if (!yanit.ok) {
        mesajEkle("asistan", govde?.hata ?? "Kaydedilemedi.");
        return;
      }

      const temizIlce = alan.anahtar === "il" && String(yerelTaslak.province_name ?? "") !== String(gonderilecek);
      if (temizIlce) {
        await fetch("/api/owner-draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug,
            anahtar: "ilce",
            deger: null,
            clientId: taslakClientId(),
          }),
        }).catch(() => null);
      }

      mesajEkle(
        "asistan",
        `${alan.etiket} güncellendi. Müşteriler yayınlayana kadar göremez.`
      );
      setGiris("");
      setAlan(alan.kolon, gonderilecek);
      if (temizIlce) {
        setAlan("district_name", "");
      }
      const tazeTaslak = {
        ...yerelTaslak,
        [alan.kolon]: gonderilecek,
        ...(temizIlce ? { district_name: "" } : {}),
      };
      const metinUzun = !dogrudanSecim && typeof gonderilecek === "string" && metin.length >= 15;

      const anlikYansidi = kayitSonrasiOnay(alan.anahtar, gonderilecek);

      if (!metinUzun || anlikYansidi) {
        router.refresh();
      }
      alaniParlat(alan.anahtar);
      alanaGecVeyaBitir(alan.anahtar, tazeTaslak);

      void supabase.rpc("set_assistant_pending_slot", { p_slot: null }).then(
        () => {},
        () => {}
      );

      if (metinUzun) {
        void bonusAlanlariCikarVeKaydet(
          metin,
          alan.kolon,
          slug,
          mesajEkle,
          setAlan,
          () => router.refresh()
        );
      }
    } catch {
      mesajEkle("asistan", "Bağlantı kurulamadı. Tekrar dene.");
    } finally {
      setKaydediliyor(false);
    }
  }, [seciliAlan, slug, mesajEkle, setAlan, setGiris, alanaGecVeyaBitir, router, yerelTaslak, kayitSonrasiOnay]);

  const gonder = useCallback(async () => {
    const metin =
      giris.trim() ||
      (seciliAlan?.anahtar === "il"
        ? String(yerelTaslak.province_name ?? "").trim()
        : seciliAlan?.anahtar === "ilce"
          ? String(yerelTaslak.district_name ?? "").trim()
          : "");
    const dogrudanSecim = dogrudanSecimDegeriMi(seciliAlan, metin, yerelTaslak);

    let motorSonucu: Awaited<ReturnType<typeof handleVixrexNluMessage>> | null = null;
    const yasalEngelli = Boolean(metin && vixrexYasalVeyaYayinEngeliMi(metin));
    if (metin && seciliAlan && !dogrudanSecim && (yasalEngelli || resolveVixrexIntentsAll(metin).length > 0)) {
      try {
        motorSonucu = await handleVixrexNluMessage(metin);
      } catch {
        motorSonucu = null;
      }
    }
    const motorCozdu =
      motorSonucu?.outcome === "blockedLegal" ||
      (motorSonucu?.outcome === "handled" && (motorSonucu.tumu?.length ?? 0) > 0);

    if (!seciliAlan || motorCozdu) {
      if (!metin) return;
      mesajEkle("kullanici", metin);
      setGiris("");
      setKaydediliyor(true);
      try {
        let sonuc: VixrexPipelineResult =
          motorSonucu ?? (await handleVixrexNluMessage(metin));
        if (vixrexSunucuNluGerekliMi(metin, sonuc)) {
          try {
            const sunucuYaniti = await fetch("/api/owner-assistant-nlu", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                slug,
                metin,
                mevcutIl: String(yerelTaslak.province_name ?? "").trim(),
              }),
            });
            if (sunucuYaniti.ok) {
              const sunucuGovde = (await sunucuYaniti.json().catch(() => null)) as {
                tamam?: boolean;
                sonuc?: VixrexPipelineResult;
              } | null;
              if (sunucuGovde?.tamam && sunucuGovde.sonuc) {
                sonuc = sunucuGovde.sonuc;
              }
            } else if (sunucuYaniti.status === 429 || sunucuYaniti.status === 503) {
              const hataGovde = (await sunucuYaniti.json().catch(() => null)) as {
                hata?: string;
              } | null;
              if (hataGovde?.hata) {
                sonuc = { outcome: "needsClarification", message: hataGovde.hata };
              }
            }
          } catch {
          }
        }
        const cozulen = sonuc.tumu ?? [];

        if (sonuc.outcome !== "handled" || cozulen.length === 0) {
          if (sonuc.outcome === "needsSpecialFlow" && sonuc.anahtar === "il" && typeof sonuc.deger === "string") {
            setAlan("province_name", sonuc.deger);
            setAlan("district_name", "");
          } else if (sonuc.outcome === "needsSpecialFlow" && sonuc.anahtar === "ilce" && typeof sonuc.deger === "string") {
            setAlan(
              "district_name",
              resolveIlce(String(yerelTaslak.province_name ?? ""), sonuc.deger) ?? ""
            );
          }
          mesajEkle("asistan", sonuc.message);
          // Motor alani anladi ama degeri eksikse o alani secili hale getir:
          // esnaf devaminda sadece degeri yazsin, alani tekrar tarif etmesin.
          if (sonuc.anahtar) alanSec?.(sonuc.anahtar);

          // Döngü kırıcı (2026-09-25, 2. tur): motor aynı girdiyi ikinci kez
          // işlemediyse soruyu tekrarlamak yerine mümkün olan her kayıt yolunu
          // DENER, olmuyorsa GERÇEK nedeni sohbete yazar. İki yol:
          //  a) Alan seçiliyse → değeri o alana doğrudan kaydet.
          //  b) Alan seçili değilse → serbest metinden whatsapp/adres/saat
          //     gibi alanları çıkarıp toplu kaydet (bonus yolunun aynısı).
          const reddedilen = sonReddedilenRef.current;
          const anahtar = seciliAlan?.anahtar ?? sonuc.anahtar ?? "";
          if (metin) {
            if (reddedilen && reddedilen.anahtar === anahtar && reddedilen.metin === metin) {
              reddedilen.adet += 1;
            } else {
              sonReddedilenRef.current = { anahtar, metin, adet: 1 };
            }
            if (sonReddedilenRef.current && sonReddedilenRef.current.adet >= DONGU_KIRICI_ESIK) {
              sonReddedilenRef.current = null;
              if (seciliAlan) {
                mesajEkle(
                  "asistan",
                  "Aynı yazıyı ikinci kez işleyemedim — seçili alana doğrudan kaydetmeyi deniyorum."
                );
                await kaydetSeciliAlana(metin);
              } else {
                mesajEkle(
                  "asistan",
                  "Aynı yazıyı ikinci kez işleyemedim — içinden tanıdığım bilgileri kaydetmeyi deniyorum."
                );
                await bonusAlanlariCikarVeKaydet(
                  metin,
                  "",
                  slug,
                  mesajEkle,
                  setAlan,
                  () => router.refresh()
                );
                mesajEkle(
                  "asistan",
                  "İşletme adı için lütfen vitrindeki İŞLETME ADI yazısına tıkla, sonra sadece adı yaz."
                );
              }
            }
          }
          return;
        }

        let tazeTaslak = { ...yerelTaslak };
        const kaydedilen: string[] = [];
        const kaydedilenSatirlar: string[] = [];
        const commandId = crypto.randomUUID();
        const ilDegistiIlceYok =
          cozulen.some((x) => x.anahtar === "il") &&
          !cozulen.some((x) => x.anahtar === "ilce");
        if (ilDegistiIlceYok) {
          setAlan("district_name", "");
          tazeTaslak = { ...tazeTaslak, district_name: "" };
        }

        // Assistant serbest-metin yazımı TEK ALAN olsa bile aynı command
        // güvenlik kapısından geçer. Bir kullanıcı mesajı bir commandId alır;
        // retry aynı ID ile yeniden yazmaz, undo da yalnız bu command'a bağlıdır.
        const yanit = await fetch("/api/owner-draft-batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug,
            commandId,
            degisiklikler: cozulen.map(({ anahtar, deger }) => ({ anahtar, deger })),
            clientId: taslakClientId(),
          }),
        });
        const govde = await yanit.json();

        if (!yanit.ok) {
          mesajEkle("asistan", govde?.hata ?? "Değişiklikler kaydedilemedi.");
          return;
        }
        if (typeof govde?.commandId !== "string" || govde.commandId !== commandId) {
          router.refresh();
          mesajEkle(
            "asistan",
            "Kayıt tamamlandı ancak işlem kimliği doğrulanamadı. Vitrini yeniledim."
          );
          return;
        }

        const kesinDegisiklikler = Array.isArray(govde?.degisiklikler)
          ? (govde.degisiklikler as Array<{
              anahtar?: unknown;
              kolon?: unknown;
              etiket?: unknown;
              deger?: unknown;
            }>)
          : [];

        // Yerel görünümü yalnız sunucunun gerçekten kaydettiğini bildirdiği
        // normalize sonuçtan güncelle. Pipeline tahmini kayıt kanıtı değildir.
        for (const item of kesinDegisiklikler) {
          if (typeof item.anahtar !== "string" || typeof item.kolon !== "string") {
            continue;
          }
          const etiket =
            typeof item.etiket === "string"
              ? item.etiket
              : FIELD_BY_KEY.get(item.anahtar)?.etiket ?? item.anahtar;
          setAlan(item.kolon, item.deger);
          tazeTaslak = { ...tazeTaslak, [item.kolon]: item.deger };
          kaydedilen.push(item.anahtar);
          kaydedilenSatirlar.push(`Kaydettim: ${etiket} → ${String(item.deger)}`);
          alaniParlat(item.anahtar);
          if (typeof item.deger === "string") {
            vitrindeAnlikMetinYansit(item.anahtar, item.deger);
          }
        }

        if (kaydedilen.length !== cozulen.length) {
          // Sunucu başarılı dediği halde sözleşme eksik cevap döndürürse
          // "hepsi kaydedildi" diye uydurmayız. Yeniden okuma gerçeği getirir.
          router.refresh();
          mesajEkle(
            "asistan",
            "Kayıt tamamlandı ancak sonuç ayrıntısı doğrulanamadı. Vitrini yeniledim."
          );
          return;
        }

        if (kaydedilen.length === 0) {
          mesajEkle("asistan", "Kaydedemedim, tekrar dener misin?");
          return;
        }

        // Motorun tahmini değil, gerçek kayıt sonucu gösterilir. Undo payload'ı
        // alan adı değil commandId taşır; eski kart yeni aynı-alan command'ını
        // geri alamaz.
        mesajEkle(
          "asistan",
          kaydedilenSatirlar.join("\n"),
          [
            { label: "Doğru", payload: "onay_tamam" },
            { label: "Geri al", payload: `geri_al:${commandId}` },
          ],
          "✅"
        );
        girisRef?.current?.blur();
        kayitOnayiniGoster?.(kaydedilen[kaydedilen.length - 1]);
        router.refresh();
        alanaGecVeyaBitir(kaydedilen[kaydedilen.length - 1], tazeTaslak);
      } catch {
        mesajEkle("asistan", "Bağlantı kurulamadı. Tekrar dene.");
      } finally {
        setKaydediliyor(false);
      }
      return;
    }

    await kaydetSeciliAlana(metin);
  }, [giris, seciliAlan, slug, mesajEkle, setAlan, setGiris, alanaGecVeyaBitir, router, yerelTaslak, alanSec, sonReddedilenRef, kaydetSeciliAlana, girisRef, kayitOnayiniGoster]);


  // Yalnız isteğe bağlı alanlarda gösterilen "Boş geç" (ADR 0002, 3. alt-faz).
  // Vitrin İÇERİĞİ yazmaz — /api/owner-draft'tan bağımsız, kendi dar
  // rotasından (/api/owner-draft-skip) geçer; kalıcı olsun diye.
  const alanAtla = useCallback(async () => {
    if (!seciliAlan) return;
    const alan = seciliAlan;

    mesajEkle("kullanici", "(boş geç)");
    setKaydediliyor(true);

    try {
      const yanit = await fetch("/api/owner-draft-skip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, anahtar: alan.anahtar }),
      });
      const govde = await yanit.json();

      if (!yanit.ok) {
        mesajEkle("asistan", govde?.hata ?? "Kaydedilemedi.");
        return;
      }

      mesajEkle("asistan", `${alan.etiket} şimdilik boş geçildi.`);
      alanAtlandi(alan.anahtar);
      alanaGecVeyaBitir(alan.anahtar);
    } catch {
      mesajEkle("asistan", "Bağlantı kurulamadı. Tekrar dene.");
    } finally {
      setKaydediliyor(false);
    }
  }, [seciliAlan, slug, mesajEkle, alanAtlandi, alanaGecVeyaBitir]);

  const yayinla = useCallback(async () => {
    // Kutuda yazılıp "Gönder"e hiç basılmamış bir değer varken "Yayınla"
    // sessizce eski (kayıtlı) hâli yayınlıyordu — esnaf yazdığını sanıyor,
    // yayınlanan hiç değişmiyordu (canlıda bulundu, 2026-08-13: WhatsApp
    // numarası kutuya yazıldı, Gönder'e basılmadan Yayınla'ya basıldı,
    // eski/boş numara yayınlandı). metin/sayı/telefon/url gibi yazılabilir
    // tiplerde kutu, kayıtlı değerden farklıysa durdurup uyarır.
    if (
      seciliAlan &&
      seciliAlan.tip !== "acikKapali" &&
      seciliAlan.tip !== "gorsel" &&
      seciliAlan.tip !== "secim"
    ) {
      const kayitli = yerelTaslak[seciliAlan.kolon];
      const kayitliMetin =
        kayitli === null || kayitli === undefined ? "" : String(kayitli);
      if (giris.trim() !== "" && giris !== kayitliMetin) {
        mesajEkle(
          "asistan",
          `"${seciliAlan.etiket}" için yazdığın değer henüz gönderilmedi. Önce "Gönder"e bas, sonra yayınla — yoksa eski hâli yayınlanır.`
        );
        return;
      }
    }

    mesajEkle("kullanici", "Yayınla");
    setYayinlaniyor(true);

    try {
      const yanit = await fetch("/api/owner-publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      const govde = await yanit.json();

      if (!yanit.ok) {
        // Sunucunun mesajı OLDUĞU GİBİ gösterilir; kendi metnimiz uydurulmaz.
        mesajEkle("asistan", govde?.hata ?? "Yayınlanamadı. Lütfen tekrar dene.");
        return;
      }

      mesajEkle(
        "asistan",
        "Vitrinin yayınlandı. Müşterilerin artık yeni hâlini görüyor."
      );
      if ((taslakUrunSayisi ?? 0) > 0) {
        mesajEkle(
          "asistan",
          `Faturadan gelen ${taslakUrunSayisi} taslak ürün kartın şu an müşterilere kapalı. Fiyat onayı ve ürün yayını için Ürünlerim sayfasını kullanabilirsin.`
        );
      }
      const yeniSlug = typeof govde?.slug === "string" ? govde.slug.trim() : "";
      if (yeniSlug && yeniSlug !== slug) {
        router.replace(`/v/${encodeURIComponent(yeniSlug)}?editor=1&yayinlandi=1`);
      } else {
        router.refresh();
      }
    } catch {
      mesajEkle("asistan", "Bağlantı kurulamadı. Tekrar dene.");
    } finally {
      setYayinlaniyor(false);
    }
  }, [slug, mesajEkle, router, seciliAlan, giris, yerelTaslak, taslakUrunSayisi]);

  // Yasal onay — accept_store_legal_consent RPC'sini çağırır (bkz.
  // supabase/migrations/20260820000000_accept_store_legal_consent.sql).
  // Başarıdan sonra router.refresh() gerekir: draftData sunucuda yeniden
  // okunmadan yerelTaslak'taki onay bayrakları güncellenmez, PublishBar
  // hâlâ "onaylanmadı" görür.
  const onayVer = useCallback(async (beyanlar: { privacyAcknowledged: boolean; termsAccepted: boolean; publicationConsent: boolean }): Promise<boolean> => {
    mesajEkle("kullanici", "Onaylıyorum");
    setOnayVeriliyor(true);

    try {
      const yanit = await fetch("/api/owner-accept-legal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, ...beyanlar }),
      });
      const govde = await yanit.json();

      if (!yanit.ok) {
        mesajEkle("asistan", govde?.hata ?? "Onay verilemedi. Lütfen tekrar dene.");
        return false;
      }

      mesajEkle("asistan", "Beyanların kaydedildi. Artık yayınlayabilirsin.");
      router.refresh();
      return true;
    } catch {
      mesajEkle("asistan", "Bağlantı kurulamadı. Tekrar dene.");
      return false;
    } finally {
      setOnayVeriliyor(false);
    }
  }, [slug, mesajEkle, router]);

  // "Değişiklikleri bırak" TEK TIKLA silmez: önce onay istenir.
  // Bu düğme kullanıcının saatlerce yaptığı işi silebilir.
  const silmeOnayla = useCallback(() => {
    mesajEkle(
      "asistan",
      "Yaptığın tüm değişiklikler silinecek ve vitrin son yayınlanan hâline dönecek. Emin misin?"
    );
    setSilmeOnayi(true);
  }, [mesajEkle]);

  const sil = useCallback(async () => {
    setYayinlaniyor(true);

    try {
      const yanit = await fetch("/api/owner-discard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      const govde = await yanit.json();

      if (!yanit.ok) {
        mesajEkle("asistan", govde?.hata ?? "Değişiklikler geri alınamadı.");
        return;
      }

      setSilmeOnayi(false);
      mesajEkle(
        "asistan",
        "Değişiklikler silindi. Vitrin son yayınlanan hâlinde."
      );
      router.refresh();
    } catch {
      mesajEkle("asistan", "Bağlantı kurulamadı. Tekrar dene.");
    } finally {
      setYayinlaniyor(false);
    }
  }, [slug, mesajEkle, router]);

  return {
    kaydediliyor,
    yayinlaniyor,
    silmeOnayi,
    hazirGorseller,
    hazirYukleniyor,
    gorselYukle,
    hazirGorselleriAc,
    hazirGorselSec,
    hazirGorselleriKapat,
    gonder,
    alanAtla,
    yayinla,
    silmeOnayla,
    sil,
    setSilmeOnayi,
    onayVeriliyor,
    onayVer,
  };
}

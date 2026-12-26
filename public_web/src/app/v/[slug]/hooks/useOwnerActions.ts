"use client";

import { useCallback, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { resolveVitrinProfile } from "@/lib/vitrinProfile";
import { taslakClientId } from "@/lib/canliVitrinSenkron";
import {
  FIELD_BY_KEY,
  YAYIN_ZORUNLU_ANAHTARLARI,
  type VitrinField,
} from "@/lib/vitrinFieldSchema";
import { vixrexYasalVeyaYayinEngeliMi } from "@/lib/vixrexAsistanKalkan";
import type { VixrexPipelineResult } from "@/lib/vixrexAsistanPriz";
import { getDistrictsForProvince, turkeyProvinces } from "@/lib/turkeyCities";
import { supabase } from "@/lib/supabase";
import type { Mesaj } from "./useOwnerChat";

const GORSEL_TURU: Record<string, "cover" | "logo_placeholder" | "gallery" | "product"> = {
  kapakGorseli: "cover",
  logo: "logo_placeholder",
  hakkindaGorsel: "gallery",
};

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
  isPublished?: boolean;
  tumSektorKapaklari?: boolean;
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
    tumSektorKapaklari = false,
  } = girdi;

  if (!seciliAlan || seciliAlan.tip !== "gorsel") return;

  if (mevcutHazirGorseller.length > 0 && !tumSektorKapaklari) {
    setHazirGorselPaketi(null);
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
      `/api/category-images?category=${encodeURIComponent(tumSektorKapaklari ? "diger" : secilenProfil.id)}`,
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
        tumSektorKapaklari
          ? "Tüm sektör kapakları için hazır görsel bulunamadı. Kendi fotoğrafını yükleyebilirsin."
          : `${secilenProfil.label} kategorisi için hazır görsel bulunamadı. Kendi fotoğrafını yükleyebilirsin.`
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
  tumSektorKapaklariniAc: () => Promise<void>;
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
  isPublished?: boolean;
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
  alanSec?: (anahtar: string) => void;
  alanaGecVeyaBitir: (
    kaydedilenAnahtar: string,
    guncelTaslak?: Record<string, unknown>,
  ) => void;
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

export function useOwnerActions({
  slug,
  isPublished = true,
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
      isPublished,
    });
  }, [seciliAlan, hazirGorseller, yerelTaslak, urunler, mesajEkle, isPublished]);

  const tumSektorKapaklariniAc = useCallback(async () => {
    await hazirGorselleriYukle({
      durum: hazirGorselIstekRef.current,
      seciliAlan,
      mevcutHazirGorseller: [],
      yerelTaslak,
      urunler,
      mesajEkle,
      setHazirGorselPaketi,
      setHazirYuklenenAlan,
      isPublished,
      tumSektorKapaklari: true,
    });
  }, [seciliAlan, yerelTaslak, urunler, mesajEkle, isPublished]);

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
    if (!isPublished && !alan.zorunlu) {
      mesajEkle("asistan", "Yayın kurulumu sırasında yalnız zorunlu bilgileri düzenleyebilirsin.");
      return;
    }
    const metin = hamMetin.trim();
    const dogrudanSecim = dogrudanSecimDegeriMi(alan, metin, yerelTaslak);
    let gonderilecek: string | boolean;
    if (alan.tip === "acikKapali") {
      gonderilecek = ["evet", "aç", "açık", "göster", "true"].includes(metin.toLowerCase());
    } else {
      gonderilecek = metin;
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

    } catch {
      mesajEkle("asistan", "Bağlantı kurulamadı. Tekrar dene.");
    } finally {
      setKaydediliyor(false);
    }
  }, [seciliAlan, slug, mesajEkle, setAlan, setGiris, alanaGecVeyaBitir, router, yerelTaslak, kayitSonrasiOnay, isPublished]);

  const gonder = useCallback(async () => {
    const metin =
      giris.trim() ||
      (seciliAlan?.anahtar === "il"
        ? String(yerelTaslak.province_name ?? "").trim()
        : seciliAlan?.anahtar === "ilce"
          ? String(yerelTaslak.district_name ?? "").trim()
          : "");
    const dogrudanSecim = dogrudanSecimDegeriMi(seciliAlan, metin, yerelTaslak);

    if (!seciliAlan) {
      if (!metin) return;
      mesajEkle("kullanici", metin);
      setGiris("");
      setKaydediliyor(true);
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        try {
          const authRes = await supabase.auth?.getSession?.();
          const session = authRes?.data?.session;
          if (session?.access_token && session.user?.is_anonymous !== true) {
            headers.Authorization = `Bearer ${session.access_token}`;
          }
        } catch (hata) {
          console.error('[useOwnerActions] oturum okunamadi:', hata);
        }
        const sunucuYaniti = await fetch("/api/owner-assistant-nlu", {
          method: "POST",
          headers,
          body: JSON.stringify({
            slug,
            metin,
            mevcutIl: String(yerelTaslak.province_name ?? "").trim(),
          }),
        });
        const govde = (await sunucuYaniti.json().catch(() => null)) as
          | { tamam?: boolean; sonuc?: VixrexPipelineResult; hata?: string; kod?: string }
          | null;
        if (sunucuYaniti.status === 401 && govde?.kod === "KALICI_HESAP_GEREKLI") {
          mesajEkle(
            "asistan",
            "Akıllı toplu asistan için vitrinini Google hesabına bağlamalısın. Üstteki Hesaba Kaydet düğmesini kullanabilir veya vitrin alanlarını tek tek ücretsiz düzenleyebilirsin.",
          );
          return;
        }
        const sonuc = govde?.sonuc;
        if (!sunucuYaniti.ok || !govde?.tamam || !sonuc) {
          mesajEkle("asistan", govde?.hata ?? "Şu an anlayamadım. Lütfen alanı seçip doğrudan yazmayı deneyin.");
          return;
        }
        const hamCozulen = sonuc.tumu ?? [];
        const kurulumAnahtarlar = new Set(YAYIN_ZORUNLU_ANAHTARLARI);
        const cozulen = isPublished
          ? hamCozulen
          : hamCozulen.filter((item) => kurulumAnahtarlar.has(item.anahtar));
        if (!isPublished && cozulen.length !== hamCozulen.length) {
          mesajEkle("asistan", "Yayın kurulumu sırasında yalnız İşletme Adı, Kapak Görseli, WhatsApp, Açık Adres, İl ve İlçe düzenlenebilir.");
          return;
        }
        if (sonuc.outcome !== "handled" || cozulen.length === 0) {
          mesajEkle("asistan", sonuc.message || "Şu an anlayamadım. Lütfen alanı seçip doğrudan yazmayı deneyin.");
          if (sonuc.anahtar && (isPublished || kurulumAnahtarlar.has(sonuc.anahtar))) {
            alanSec?.(sonuc.anahtar);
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
        const kayitGovde = await yanit.json();
        if (!yanit.ok) {
          mesajEkle("asistan", kayitGovde?.hata ?? "Değişiklikler kaydedilemedi.");
          return;
        }
        if (typeof kayitGovde?.commandId !== "string" || kayitGovde.commandId !== commandId) {
          router.refresh();
          mesajEkle("asistan", "Kayıt tamamlandı ancak işlem kimliği doğrulanamadı. Vitrini yeniledim.");
          return;
        }
        const kesinDegisiklikler = Array.isArray(kayitGovde?.degisiklikler)
          ? (kayitGovde.degisiklikler as Array<{ anahtar?: unknown; kolon?: unknown; etiket?: unknown; deger?: unknown }>)
          : [];
        for (const item of kesinDegisiklikler) {
          if (typeof item.anahtar !== "string" || typeof item.kolon !== "string") continue;
          const etiket = typeof item.etiket === "string" ? item.etiket : FIELD_BY_KEY.get(item.anahtar)?.etiket ?? item.anahtar;
          setAlan(item.kolon, item.deger);
          tazeTaslak = { ...tazeTaslak, [item.kolon]: item.deger };
          kaydedilen.push(item.anahtar);
          kaydedilenSatirlar.push(`Kaydettim: ${etiket} → ${String(item.deger ?? "")}`);
          alaniParlat(item.anahtar);
          if (typeof item.deger === "string") {
            vitrindeAnlikMetinYansit(item.anahtar, item.deger);
          }
        }
        if (kaydedilen.length === 0) {
          mesajEkle("asistan", "Kaydedemedim, tekrar dener misin?");
          return;
        }
        mesajEkle(
          "asistan",
          kaydedilenSatirlar.join("\n"),
          [
            { label: "Doğru", payload: "onay_tamam" },
            { label: "Geri al", payload: `geri_al:${commandId}` },
          ],
          "✓"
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

    if (seciliAlan && !dogrudanSecim && metin && vixrexYasalVeyaYayinEngeliMi(metin)) {
      mesajEkle("kullanici", metin);
      setGiris("");
      mesajEkle("asistan", "Yasal onay ve yayın işlemleri sohbetten yapılamaz. Lütfen yayına hazır kutusundaki onayları ve Yayınla düğmesini kullan.");
      return;
    }

    await kaydetSeciliAlana(metin);
  }, [giris, seciliAlan, slug, mesajEkle, setAlan, setGiris, alanaGecVeyaBitir, router, yerelTaslak, alanSec, kaydetSeciliAlana, girisRef, kayitOnayiniGoster, isPublished]);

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
    tumSektorKapaklariniAc,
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


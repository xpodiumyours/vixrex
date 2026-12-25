"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FIELD_BY_KEY,
  SECTION_DOM_ID,
  SECTION_LABELS,
  type VitrinField,
  type VitrinSection,
} from "@/lib/vitrinFieldSchema";
import { bolumdeKalanSayisi, sonrakiRehberAlan } from "@/lib/vitrinReadiness";
import {
  bekle,
  ogeIcinHedefY,
  rahatGorunuyorMu,
  yumusakKaydir,
} from "@/lib/sayfaKaydirma";
import type { Mesaj } from "./useOwnerChat";

const VURGU_SINIFI = "vixrex-secili-alan";

export type GirisElemani =
  | HTMLTextAreaElement
  | HTMLInputElement
  | HTMLSelectElement;

export interface FieldSelectionHook {
  seciliAlan: VitrinField | null;
  giris: string;
  girisRef: React.RefObject<GirisElemani | null>;
  setGiris: (v: string) => void;
  setSeciliAlan: (alan: VitrinField | null) => void;
  alanSec: (
    anahtar: string,
    oge?: Element | null,
    secenekler?: { otomatikOdakla?: boolean; otomatikGecis?: boolean },
  ) => void;
  sonOnaylananAlan: string | null;
  kayitOnayiniGoster: (anahtar: string) => void;
  vurguyuTemizle: () => void;
  /** Rehber şu an bir hedefe yürüyor mu — balon yolda kapalı durur. */
  gecisSuruyor: boolean;
  /** Bir alan kaydedildikten SONRA çağrılır: sırada başka alan varsa oraya
   * geçer, yoksa akışı bitirir. `useOwnerActions`'ın kaydetme yolları da
   * eski `setSeciliAlan(null)` yerine bunu çağırır. */
  alanaGecVeyaBitir: (
    kaydedilenAnahtar: string,
    guncelTaslak?: Record<string, unknown>,
  ) => void;
}

interface Deps {
  yerelTaslak: Record<string, unknown>;
  /** "Boş geç" denen isteğe bağlı alanlar — sunucudan kalıcı gelir
   * (`useOwnerDraft`), burada yalnız sıradaki alanı bulmak için okunur. */
  atlanmisAlanlar: ReadonlySet<string>;
  mesajEkle: (kimden: Mesaj["kimden"], metin: string) => void;
  /**
   * Vitrinde bir alana tıklanınca çağrılır; karar asistanYuzeyi'ndedir.
   */
  onAlanSecildi?: () => void;
  sadeceZorunlu?: boolean;
}

export function useFieldSelection({
  yerelTaslak,
  atlanmisAlanlar,
  mesajEkle,
  onAlanSecildi,
  sadeceZorunlu = false,
}: Deps): FieldSelectionHook {
  const [seciliAlan, setSeciliAlan] = useState<VitrinField | null>(null);
  const [giris, setGiris] = useState("");
  const girisRef = useRef<GirisElemani>(null);
  const vurguluRef = useRef<Element | null>(null);
  // Aynı alan state/geçiş nedeniyle arka arkaya yeniden seçilirse aynı
  // "alanını seçtin" balonunu tekrar basmayız. Başka alana geçince ref
  // değişir; kullanıcı geri dönerse yeni bağlam mesajını yine görür.
  const sonMesajlananAlanRef = useRef<string | null>(null);
  // Her geçişe artan numara: yolda yeni bir alan seçilirse eskisi susar.
  const gecisRef = useRef(0);
  const oncekiBolumRef = useRef<VitrinSection | null>(null);
  const [gecisSuruyor, setGecisSuruyor] = useState(false);
  const [sonOnaylananAlan, setSonOnaylananAlan] = useState<string | null>(null);
  const onayRef = useRef<{
    anahtar: string;
    zamanlayici: ReturnType<typeof setTimeout>;
    bekleyenGecis: (() => void) | null;
  } | null>(null);

  const vurguyuTemizle = useCallback(() => {
    vurguluRef.current?.classList.remove(VURGU_SINIFI);
    vurguluRef.current = null;
  }, []);

  /**
   * Rehberin hedefe YÜRÜMESİ (Faz 3b).
   *
   * Eskiden tarayıcının kendi yumuşak kaydırması kullanılıyordu. Uzak
   * hedefte tarayıcı aynı kısa sürede gidiyor, ekran "çakılıyor" gibi
   * hissettiriyordu (Casper, canlı test). Artık:
   *   - hedef zaten rahat görünüyorsa sayfa HİÇ oynamaz,
   *   - bölüm değişiyorsa önce bölümün başına inilir, kısa durulur,
   *     sonra alana yaklaşılır — esnaf nereye gittiğini görür,
   *   - mesafeye göre süre seçilir (bkz. sayfaKaydirma.ts).
   *
   * Yazma alanı ancak VARINCA odaklanır: mobilde klavye yol ortasında
   * açılırsa kaydırma hesabı bozuluyor.
   */
  const hedefeGit = useCallback(async (hedef: Element, bolum: VitrinSection, otomatikOdakla: boolean) => {
    const numara = ++gecisRef.current;
    const gecerli = () => numara === gecisRef.current;

    const bitir = () => {
      if (!gecerli()) return;
      setGecisSuruyor(false);
      oncekiBolumRef.current = bolum;
      if (!otomatikOdakla) return;
      window.setTimeout(() => {
        if (gecerli()) girisRef.current?.focus();
      }, 40);
    };

    const mobilGorunum = window.innerWidth < 640;
    if (
      rahatGorunuyorMu(
        hedef,
        mobilGorunum ? 116 : 88,
        window.innerHeight * (mobilGorunum ? 0.46 : 0.62),
      )
    ) {
      bitir();
      return;
    }

    setGecisSuruyor(true);

    const oncekiBolum = oncekiBolumRef.current;
    if (oncekiBolum && oncekiBolum !== bolum) {
      const bolumOgesi = document.getElementById(SECTION_DOM_ID[bolum]);
      if (bolumOgesi) {
        await yumusakKaydir(ogeIcinHedefY(bolumOgesi, 90));
        if (!gecerli()) return;
        await bekle(300);
        if (!gecerli()) return;
      }
    }

    await yumusakKaydir(
      ogeIcinHedefY(
        hedef,
        mobilGorunum ? 120 : Math.round(window.innerHeight * 0.28),
      ),
    );
    bitir();
  }, []);

  const alanSec = useCallback(
    (
      anahtar: string,
      oge?: Element | null,
      secenekler?: { otomatikOdakla?: boolean; otomatikGecis?: boolean },
    ) => {
      const alan = FIELD_BY_KEY.get(anahtar);
      if (!alan || (sadeceZorunlu && !alan.zorunlu)) return;

      const onay = onayRef.current;
      if (onay) {
        clearTimeout(onay.zamanlayici);
        onayRef.current = null;
        setSonOnaylananAlan(null);
      }

      vurguyuTemizle();
      const hedef =
        oge ?? document.querySelector(`[data-vixrex-editable="${anahtar}"]`);
      if (hedef) {
        hedef.classList.add(VURGU_SINIFI);
        vurguluRef.current = hedef;
        void hedefeGit(hedef, alan.bolum, secenekler?.otomatikOdakla ?? true);
      }

      // Gönder sonrası mobil işlem sürerken sıradaki alan otomatik seçilir.
      // Bu seçim paneli tekrar açmamalı; kullanıcı "Düzenleniyor…" sırasında
      // vitrini görmeye devam eder.
      if (secenekler?.otomatikGecis !== true) {
        onAlanSecildi?.();
      }
      setSeciliAlan(alan);
      sonMesajlananAlanRef.current = anahtar;
      // Kutu BOŞ açılır. Önceden alanın kayıtlı değeri kutuya yazılıyordu;
      // esnaf bunu kendi yazdığı mesaj sanıp "yanlış alana yazıyor" diyordu.
      // Kayıtlı değer artık yalnız kutunun üst şeridinde özet olarak görünür.
      setGiris("");
    },
    [vurguyuTemizle, onAlanSecildi, hedefeGit, sadeceZorunlu]
  );

  const kayitOnayiniGoster = useCallback((anahtar: string) => {
    const onceki = onayRef.current;
    if (onceki) clearTimeout(onceki.zamanlayici);
    const zamanlayici = setTimeout(() => {
      const onay = onayRef.current;
      if (!onay || onay.zamanlayici !== zamanlayici) return;
      onayRef.current = null;
      setSonOnaylananAlan(null);
      onay.bekleyenGecis?.();
    }, 1800);
    onayRef.current = { anahtar, zamanlayici, bekleyenGecis: null };
    setSonOnaylananAlan(anahtar);
  }, []);

  const alanaGecVeyaBitir = useCallback(
    function alanaGecVeyaBitirIc(
      kaydedilenAnahtar: string,
      guncelTaslak?: Record<string, unknown>,
    ) {
      const onay = onayRef.current;
      const mobil =
        typeof window !== "undefined" && window.innerWidth < 640;
      if (onay && mobil) {
        onay.bekleyenGecis = () => alanaGecVeyaBitirIc(kaydedilenAnahtar, guncelTaslak);
        return;
      }
      // `yerelTaslak` bu tepki turunda henüz tazelenmemiş olabilir —
      // `setAlan` ile `alanaGecVeyaBitir` aynı anda çağrılıyor. Kaydeden
      // taraf yeni hâli verirse onu kullanırız; yoksa (ör. "boş geç")
      // eldeki taslak zaten doğrudur.
      const taslak = guncelTaslak ?? yerelTaslak;

      const sonraki = sonrakiRehberAlan(
        taslak,
        kaydedilenAnahtar,
        atlanmisAlanlar
      );

      if (sadeceZorunlu && (!sonraki || !sonraki.zorunlu)) {
        vurguyuTemizle();
        setSeciliAlan(null);
        sonMesajlananAlanRef.current = null;
        mesajEkle(
          "asistan",
          'Zorunlu bilgilerin tamam! Şimdi üstteki "Yayınla" düğmesine dokunup yasal onayı vererek vitrinini yayına alabilirsin.'
        );
        return;
      }

      if (sonraki) {
        // Bölüm değişiyorsa esnaf nereye gittiğini bilsin — sayfa sırası
        // düzeldi ama geçişin kendisi de anlatılmalı (Casper, 2026-08-22:
        // "yumuşak bir şekilde gezerek, sert inmesin").
        const kaydedilen = FIELD_BY_KEY.get(kaydedilenAnahtar);
        if (kaydedilen && kaydedilen.bolum !== sonraki.bolum) {
          const oncekiKalan = bolumdeKalanSayisi(
            taslak,
            kaydedilen.bolum,
            atlanmisAlanlar
          );
          const sonrakiKalan = bolumdeKalanSayisi(
            taslak,
            sonraki.bolum,
            atlanmisAlanlar
          );
          const bas =
            oncekiKalan === 0
              ? `${SECTION_LABELS[kaydedilen.bolum]} tamam ✓ — şimdi`
              : "Şimdi";
          const kuyruk = sonrakiKalan > 1 ? ` (${sonrakiKalan} alan)` : "";
          mesajEkle(
            "asistan",
            `${bas} ${SECTION_LABELS[sonraki.bolum]} bölümüne bakıyoruz${kuyruk}.`
          );
        }
        alanSec(sonraki.anahtar, undefined, {
          otomatikOdakla: !(
            typeof window !== "undefined" && window.innerWidth < 640
          ),
          otomatikGecis: true,
        });
        return;
      }

      vurguyuTemizle();
      setSeciliAlan(null);
      sonMesajlananAlanRef.current = null;
      mesajEkle("asistan", "Harika, şu an eklenecek başka bir şey yok! 🎉");
    },
    [yerelTaslak, atlanmisAlanlar, alanSec, vurguyuTemizle, mesajEkle, sadeceZorunlu]
  );

  // Vitrindeki işaretli öğeler için tek dinleyici.
  useEffect(() => {
    const tiklama = (e: MouseEvent) => {
      const hedef = (e.target as HTMLElement | null)?.closest(
        "[data-vixrex-editable]"
      );
      if (!hedef) return;
      const anahtar = hedef.getAttribute("data-vixrex-editable");
      if (!anahtar) return;
      e.preventDefault();
      alanSec(anahtar, hedef);
    };
    document.addEventListener("click", tiklama);
    return () => document.removeEventListener("click", tiklama);
  }, [alanSec]);

  useEffect(() => {
    return () => {
      vurguyuTemizle();
      if (onayRef.current?.zamanlayici) {
        window.clearTimeout(onayRef.current.zamanlayici);
      }
    };
  }, [vurguyuTemizle]);

  return {
    seciliAlan,
    giris,
    girisRef,
    setGiris,
    setSeciliAlan,
    alanSec,
    sonOnaylananAlan,
    kayitOnayiniGoster,
    vurguyuTemizle,
    alanaGecVeyaBitir,
    gecisSuruyor,
  };
}

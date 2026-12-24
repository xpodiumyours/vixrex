"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useOwnerDraft } from "./hooks/useOwnerDraft";
import { useOwnerChat } from "./hooks/useOwnerChat";
import { useFieldSelection } from "./hooks/useFieldSelection";
import { useOwnerActions, bonusAlanlariCikarVeKaydet, vitrindeAnlikMetinYansit } from "./hooks/useOwnerActions";
import { useFieldRestore } from "./hooks/useFieldRestore";
import { ChatBubble } from "./components/ChatBubble";
import { ChatTopBar } from "./components/ChatTopBar";
import { HesapBaglaSeridi } from "./components/HesapBaglaSeridi";
import { UpNextList } from "./components/UpNextList";
import { SectionProgressList } from "./components/SectionProgressList";
import { SectionVisibilityToggle } from "./components/SectionVisibilityToggle";
import { AboutEditor } from "./components/AboutEditor";
import { FaqEditor } from "./components/FaqEditor";
import { MarketplaceEditor } from "./components/MarketplaceEditor";
import { GalleryEditor } from "./components/GalleryEditor";
import { VixrexAvatar } from "./components/VixrexAvatar";
import { SpotlightGuide } from "./components/SpotlightGuide";
import { FieldInputArea } from "./components/FieldInputArea";
import { alanSecimiPaneliAcarMi, asistanYuzeyi } from "./asistanYuzeyi";
import { alanOnemi, sonrakiRehberAlan } from "@/lib/vitrinReadiness";
import type { AssistantHandoffV1 } from "@/lib/assistantHandoff";
import { taslakClientId } from "@/lib/canliVitrinSenkron";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { gpsAdresiniCoz } from "@/lib/konumCozumleme";
import { FIELD_BY_KEY, VITRIN_FIELDS } from "@/lib/vitrinFieldSchema";
import { otomatikDeger } from "@/lib/otomatikVitrinIcerik";
import { yonetimOnerileriUret } from "@/lib/yonetimOnerileri";
import { supabase } from "@/lib/supabase";
import { ensureAnonymousSession } from "@/lib/assistantConversation";
import { safeParseJson } from "@/lib/products";
import { GOOGLE_ONE_CLICK_MERCHANT_SCOPES, shouldStartGbpOAuthRedirect } from "@/lib/googleBusinessProfileSync";
import OwnerEditorBar from "./components/OwnerEditorBar";

// Vixrex Asistan — sahip paneli (implementation_plan.md Commit 9;
// yeniden dizilim Faz G3 (Tek Asistan planı), G3.1).
//
// TEK PANEL, İKİ YOL:
//   1. Vitrindeki alana tıkla → asistan o alanı seçer, kutuya yazarsın
//   2. Rehberden seç (Sırada / bölümler) → aynı yere gelir
//
// Alan başına bileşen veya dallanma YOKTUR: hangi kutunun çizileceğine
// şemadaki `tip` karar verir. Yeni alan eklemek bu dosyayı değiştirmez.
//
// DÜRÜSTLÜK KURALI: asistan anlamadığı bir şeyi "işledim" diye geçiştirmez.
// Yayınla düğmesi de yalan söylemez — temel alan eksikken pasif ve nedenini
// yazar (bkz. PublishBar).

// ============================================================================
// SAHİPLİK EKRANI — GÜNCEL GÖRSEL SÖZLEŞME (2026-09-21)
// ============================================================================
// TELEFON (<640px): PR #545 ile onaylandı. Altta sürekli compact mesaj kutusu,
// küçük gönder düğmesi ve SAĞDA canonical Vixrex maskotu bulunur; yukarı
// çekilince sohbet geçmişi açılır. Masaüstü çalışmaları bu yüzeyi değiştirmez.
//
// TABLET (640–1023px): mevcut yüzen panel davranışı korunur.
//
// MASAÜSTÜ (>=1024px): üstte OwnerEditorBar + solda gerçek vitrin + sağda
// yerleşik Vixrex Asistan sütunu. Sütun genişliği tek kaynaktan
// --owner-rail-w ile gelir. İçerik üç çalışma alanına ayrılır:
//   - Sohbet: yalnız konuşma + sade compact composer.
//   - Alanlar: 21 alan, seçili alan ve özel düzenleme araçları.
//   - Eksikler: zorunlu eksikler, kalite önerileri, hesap/yasal hazırlık.
// Yayın ana eylemi OwnerEditorBar'da TEK yerde kalır. PublishBar'ın güvenlik
// mantığı (yasal onay, premium, taslağı bırakma) kaybolmaz; Eksikler içinde
// gerektiğinde yalnız hazırlık kontrolleri gösterilir.
//
// Veri/iş mantığı değişmez: useOwnerChat, useOwnerActions, NLU, 21 alan şeması,
// store_working_drafts ve Supabase aynı kaynak olmaya devam eder.
// ============================================================================

export function useZamanliSayfaYenile(router: { refresh: () => void }) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bekleyenRef = useRef(false);
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      bekleyenRef.current = false;
    };
  }, []);
  return useCallback(() => {
    if (timerRef.current !== null) {
      bekleyenRef.current = true;
      return;
    }
    router.refresh();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (bekleyenRef.current) {
        bekleyenRef.current = false;
        router.refresh();
      }
    }, 250);
  }, [router]);
}

export function hesaplaMobilAsistanPeekDurumu(girdi: {
  masaustu: boolean;
  genisEkran: boolean;
  mobilTamAcik: boolean;
  haritaAcik: boolean;
  disOnayAcik: boolean;
  seciliAlanTipi?: string | null;
  hazirYukleniyor: boolean;
  hazirGorselSayisi: number;
}): { gorselGaleriAcik: boolean; mobilKompaktOdak: boolean; mobilPeekModu: boolean } {
  const gorselGaleriAcik =
    girdi.seciliAlanTipi === "gorsel" && (girdi.hazirYukleniyor || girdi.hazirGorselSayisi > 0);
  const mobilKompaktOdak =
    !girdi.masaustu &&
    !girdi.genisEkran &&
    !girdi.mobilTamAcik &&
    !girdi.haritaAcik;
  const mobilPeekModu = mobilKompaktOdak && !gorselGaleriAcik && !girdi.disOnayAcik;
  return { gorselGaleriAcik, mobilKompaktOdak, mobilPeekModu };
}

export function cozMobilAsistanKapatEylemi(girdi: {
  masaustu: boolean;
  gorselGaleriAcik: boolean;
  mobilTamAcik: boolean;
  haritaAcik: boolean;
  disOnayAcik: boolean;
}): "yok" | "yalniz_galeri_kapat" | "tam_gorunumu_daralt" | "paneli_kapat" {
  if (girdi.masaustu) return "yok";
  if (girdi.gorselGaleriAcik && !girdi.mobilTamAcik && !girdi.haritaAcik && !girdi.disOnayAcik) {
    return "yalniz_galeri_kapat";
  }
  if (girdi.mobilTamAcik || girdi.haritaAcik || girdi.disOnayAcik) {
    return "tam_gorunumu_daralt";
  }
  return "paneli_kapat";
}

interface Props {
  slug: string;
  /** Vitrin bir hesaba bağlı değil — cihaz belleğinde duruyor. Uyarı şeridi
   * eskiden "Sahip Çalışma Alanı" çekmecesindeydi; çekmece kalkınca buraya
   * taşındı (Çalışma masası / Yön C). */
  hesapBagliDegil?: boolean;
  /** Sahip önizleme oturumundan kalan saniye; yalnız son 5 dakikada gösterilir. */
  oturumSaniye?: number | null;
  /** Taslak sürümü canlıdan ileride mi — "yayınlanmamış değişiklik var". */
  yayinlanmamisDegisiklik?: boolean;
  draftData: Record<string, unknown>;
  assistantHandoff?: AssistantHandoffV1 | null;
  initialDbMessages?: Array<{ role: string; message_text: string; message_key?: string | null }> | null;
  /** Sunucudaki konuşmanın kimliği — poll yalnız bu konuşmayı tazeler. */
  initialConversationId?: string | null;
  /** "Boş geç" denen isteğe bağlı alanlar — sunucudan kalıcı gelir (ADR 0002,
   * 3. alt-faz). */
  atlananAlanlar?: readonly string[] | null;
  /** Kiralık şablon vitrinin premium süresi aktif mi — sunucuda hesaplanır
   * (page.tsx getWorkingDraft). Yalnız PublishBar düğmesinin dürüst
   * etiketidir; güvenlik katmanı RPC'dedir (PREMIUM_REQUIRED). */
  premiumAktifMi?: boolean;
  bookingSettings?: Record<string, unknown> | null;
  aboutSection?: { kicker: string; title: string; body: string; imageUrl: string; values: Array<{ id: string; title: string; description: string }> } | null;
  faqItems?: Array<{ id: string; question: string; answer: string }> | null;
  marketplaceLinks?: Array<{ id: string; platform: string; url: string; subtitle?: string }> | null;
  galleryItems?: Array<{ id?: string; imageUrl: string; title?: string }> | null;
  /** Faz D3 (Tek Asistan planı): get_working_draft_for_session'ın `created`
   * alanı — bu taslak İLK KEZ şu çağrıda oluşturulduysa true. Kiralanan bir
   * şablonda kategori zaten dolu gelir; bu ikisi birlikteyken otomatik
   * doldurma tek seferlik tetiklenir (bkz. aşağıdaki useEffect). Sıfırdan
   * kurulumda da true gelir ama kategori henüz seçilmediği için hiçbir şey
   * yapmaz — otomatikDeger() kategori olmadan null döner. */
  draftYeniOlusturuldu?: boolean;
  /** Faz E: yönetim modu önerileri için — sayfa server'da zaten hesaplıyor. */
  urunFiyatsizSayisi?: number;
  urunAciklamasizSayisi?: number;
  isPublished?: boolean;
  productCount?: number;
  taslakUrunSayisi?: number;
  faturaKurulumModu?: boolean;
  yeniYayinlandi?: boolean;
  urunler?: ReadonlyArray<{ category?: string | null; kategori?: string | null; name?: string | null }>;
}

export default function OwnerAssistantPanel({
  slug,
  draftData,
  assistantHandoff = null,
  initialDbMessages = null,
  initialConversationId = null,
  atlananAlanlar = null,
  premiumAktifMi = false,
  bookingSettings: _bookingSettings = null,
  aboutSection = null,
  faqItems = null,
  marketplaceLinks = null,
  galleryItems = null,
  draftYeniOlusturuldu = false,
  urunFiyatsizSayisi = 0,
  urunAciklamasizSayisi = 0,
  flowState = null,
  hesapBagliDegil = false,
  oturumSaniye = null,
  yayinlanmamisDegisiklik = false,
  isPublished = true,
  productCount = 0,
  taslakUrunSayisi = 0,
  faturaKurulumModu = false,
  yeniYayinlandi = false,
  urunler = [],
}: Props & { flowState?: Record<string, unknown> | null }) {
  const flowStateAdimi = flowState && typeof flowState === "object"
    ? (flowState as { current_step?: string }).current_step
    : null;
  const yerelFlowAdimi =
    typeof flowStateAdimi === "string" && flowStateAdimi.trim()
      ? flowStateAdimi
      : null;
  const kurulumHandoffVar = !isPublished && Boolean(assistantHandoff || flowStateAdimi);
  const yayinBilgiAcilsin =
    faturaKurulumModu || kurulumHandoffVar || (yeniYayinlandi && taslakUrunSayisi > 0);
  const [acik, setAcik] = useState(() => Boolean(flowStateAdimi) || yayinBilgiAcilsin);
  const [haritaAcik, setHaritaAcik] = useState(false);
  const [mobilGecmisAcik, setMobilGecmisAcik] = useState(() => yayinBilgiAcilsin);
  const [mobilTamAcik, setMobilTamAcik] = useState(false);
  const [disOnayAcik, setDisOnayAcik] = useState(false);
  const [masaustu, setMasaustu] = useState(false);
  const [masaustuSekme, setMasaustuSekme] = useState<"sohbet" | "alanlar">("sohbet");

  useEffect(() => {
    const sorgu = window.matchMedia("(min-width: 1024px)");
    const guncelle = () => setMasaustu(sorgu.matches);
    guncelle();
    sorgu.addEventListener("change", guncelle);
    return () => sorgu.removeEventListener("change", guncelle);
  }, []);

  // Tablet (640–1023): masaüstü sekmelerine geçilmez, telefon çubuğu da
  // `sm:` ile gizlenir — bu aralıkta yazma yeri panelin dibine konur ki
  // hiçbir genişlikte "kutusuz sohbet" kalmasın. Telefonda çubuk zaten var.
  const [genisEkran, setGenisEkran] = useState(false);

  useEffect(() => {
    const sorgu = window.matchMedia("(min-width: 640px)");
    const guncelle = () => setGenisEkran(sorgu.matches);
    guncelle();
    sorgu.addEventListener("change", guncelle);
    return () => sorgu.removeEventListener("change", guncelle);
  }, []);

  const yuzey = asistanYuzeyi({
    masaustu,
    genisEkran,
    acik,
    haritaAcik,
    mobilGecmisAcik,
  });
  const mobilPanelAcik = !masaustu && (mobilGecmisAcik || haritaAcik);
  const peekMesajSiniri =
    yayinBilgiAcilsin && !(initialDbMessages && initialDbMessages.length > 0) ? 2 : 1;

  // Adım 4 (2026-09-03): pending slot ve sohbet geçmişi artık kalıcı
  // `assistant_conversations` tablosuna (auth.uid() ile) yazılıyor —
  // localStorage değil. Panel açılır açılmaz (hesap bağlı olsun olmasın)
  // anonim bir Supabase Auth oturumu garanti eder; zaten oturum varsa
  // (landing'den taşınmış veya gerçek hesap) hiçbir şey değişmez. Hata
  // sessizce yutulur — akışı bloklamaz, yalnız kalıcılık o oturumda
  // devreye girmez (bkz. vixrexNluPipeline.ts, useOwnerChat.ts).

  useEffect(() => {
    void ensureAnonymousSession();
  }, []);

  // 2026-09-03 (Casper'ın onayladığı "C" tasarımına sadakat): tuvalde
  // asistan masaüstünde HEP AÇIK, kapanmayan bir panel olarak tasarlanmıştı
  // — esnaf ekranı açar açmaz oradaydı. Yalnız BİR KEZ, masaüstü ilk fark
  // edildiğinde otomatik açar; esnaf sonradan elle kapatırsa (ör. vitrini
  // engelsiz görmek için) bir daha kendiliğinden açılıp üstüne binmez.
  // Mobilde dokunulmadı — Faz 4'ün "sadece maskot" kararı geçerli kalır.
  const masaustuIlkAcilisRef = useRef(false);
  useEffect(() => {
    if (masaustu && !masaustuIlkAcilisRef.current) {
      masaustuIlkAcilisRef.current = true;
      setAcik(true);
    }
  }, [masaustu]);

  // PR4-C14: aktif kurulum/kiralama akışı varsa asistan açık ve sıradaki alan odaklı başlar.
  // Faz A (Tek Asistan planı, 2026-09-02): harita artık burada otomatik açılmıyor —
  // SpotlightGuide varsayılan yol, harita yalnız "Tüm alanlar" (☰) ile elle açılır.
  //
  // Effect değil, render-zamanında ayarlama (react-hooks/set-state-in-effect,
  // 2026-09-02): flowState prop'u değiştiğinde acik'i güncellemek için
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  // deseni — bir önceki flowState ile karşılaştırıp farklıysa aynı render
  // içinde setState çağır, ekstra bir paint/effect turu gerekmiyor.
  const [prevFlowState, setPrevFlowState] = useState(flowState);
  if (flowState !== prevFlowState) {
    setPrevFlowState(flowState);
    if (flowState && typeof flowState === "object" && (flowState as { current_step?: string }).current_step) {
      setAcik(true);
    }
  }

  // Panel açık/kapalı durumunu body sınıfında tut. Bu sınıf artık vitrindeki
  // bütün düzenlenebilir alanları topluca ışıklandırmaz; masaüstü/tablet
  // kabuğundaki panel davranışları için korunur. Tuval vurgusu yalnız hover
  // ve seçili tek alan üzerinden globals.css'te yönetilir.
  useEffect(() => {
    document.body.classList.toggle("vixrex-asistan-acik", acik);
    return () => document.body.classList.remove("vixrex-asistan-acik");
  }, [acik]);

  useEffect(() => {
    const masaustuOnizleme = false;
    document.body.classList.toggle("vixrex-owner-onizleme", masaustuOnizleme);
    if (masaustuOnizleme) {
      document.documentElement.style.setProperty("--owner-rail-w", "0px");
    } else {
      document.documentElement.style.removeProperty("--owner-rail-w");
    }
    return () => {
      document.body.classList.remove("vixrex-owner-onizleme");
      document.documentElement.style.removeProperty("--owner-rail-w");
    };
  }, [masaustu, acik]);

  useEffect(() => {
    document.body.classList.toggle("vixrex-asistan-mobil-acik", mobilPanelAcik);
    return () => document.body.classList.remove("vixrex-asistan-mobil-acik");
  }, [mobilPanelAcik]);

  const { yerelTaslak, setAlan, rapor, atlanmisAlanlar, alanAtlandi } = useOwnerDraft(
    slug,
    draftData,
    atlananAlanlar ?? []
  );
  const faturaHazirUrunSayisi = !isPublished && productCount > 0 ? productCount : 0;
  const yeniYayinlandiTaslakSayisi = yeniYayinlandi && taslakUrunSayisi > 0 ? taslakUrunSayisi : 0;
  const { mesajlar, mesajEkle, akisRef } = useOwnerChat(rapor, assistantHandoff, {
    slug,
    initialDbMessages: initialDbMessages ?? undefined,
    initialConversationId: initialConversationId ?? undefined,
    akisAdimi: yerelFlowAdimi,
    faturaHazirUrunSayisi,
    yeniYayinlandiTaslakSayisi,
  });

  const {
    seciliAlan,
    giris,
    girisRef,
    setGiris,
    setSeciliAlan,
    alanSec,
    alanaGecVeyaBitir,
    vurguyuTemizle,
    gecisSuruyor,
    sonOnaylananAlan,
    kayitOnayiniGoster,
  } = useFieldSelection({
      yerelTaslak,
      atlanmisAlanlar,
      mesajEkle,
      sadeceZorunlu: !isPublished,
      onAlanSecildi: () => {
        if (!alanSecimiPaneliAcarMi()) return;
        setAcik(true);
        if (!window.matchMedia("(min-width: 640px)").matches) {
          setMobilGecmisAcik(true);
        }
      },
    });

  // 2026-08-22: "sayfada dolaşan rehber" — panel ilk açıldığında henüz
  // hiçbir alan seçili değilse, sırayı elle aramaya gerek kalmadan ilk
  // eksik alanı (önce zorunlu, sonra kalite — sonrakiRehberAlan zaten bu
  // sırayı uyguluyor) otomatik seçer. Kullanıcı istediği alana da hâlâ
  // doğrudan tıklayabilir (useFieldSelection'daki global dinleyici).
  useEffect(() => {
    if (!acik || seciliAlan) return;
    if (rapor.temelTamam) return;
    const ilkEksik = sonrakiRehberAlan(yerelTaslak, null, atlanmisAlanlar);
    if (ilkEksik) alanSec(ilkEksik.anahtar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acik]);

  // Faz C2/D3 polish: hızlı cevap düğmelerinin ilk gerçek kullanımı —
  // otomatik doldurma mesajındaki "Başlayalım" düğmesi, panel ilk
  // açıldığındaki otomatik-seçimle (yukarıdaki `acik`/`seciliAlan` efekti)
  // aynı mantığı kullanıcı isteğiyle tekrar tetikler.
  const handleHizliCevap = (payload: string) => {
    if (payload === "ilk_eksik_alana_git") {
      const ilkEksik = sonrakiRehberAlan(yerelTaslak, null, atlanmisAlanlar);
      if (ilkEksik) alanSec(ilkEksik.anahtar);
      return;
    }
    if (payload === "onay_tamam") {
      mesajEkle(
        "asistan",
        "Kaydı onayladın. Sıradaki eksik alana geçelim mi?",
        [{ label: "Sıradaki alana geç", payload: "ilk_eksik_alana_git" }],
        "✅"
      );
      return;
    }
    // Faz 5 (Çalışma masası / Yön C): onay kartındaki "Geri al" —
    // motorun tek cümleden doldurduğu tüm alanları birden canlı hâline
    // döndürür (bkz. useOwnerActions.gonder, useFieldRestore.coklaCanliyaDondur).
    // "Doğru" için ayrı bir dal YOK — kayıt zaten olmuş, düğme yalnız
    // onayı görünür kılar.
    if (payload.startsWith("geri_al:")) {
      const anahtarlar = payload
        .slice("geri_al:".length)
        .split(",")
        .filter(Boolean);
      if (anahtarlar.length > 0) void fieldRestore.coklaCanliyaDondur(anahtarlar);
    }
  };

  const actions = useOwnerActions({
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
    taslakUrunSayisi,
    urunler,
  });

  const { gorselGaleriAcik, mobilKompaktOdak, mobilPeekModu } = hesaplaMobilAsistanPeekDurumu({
    masaustu,
    genisEkran,
    mobilTamAcik,
    haritaAcik,
    disOnayAcik,
    seciliAlanTipi: seciliAlan?.tip ?? null,
    hazirYukleniyor: actions.hazirYukleniyor,
    hazirGorselSayisi: actions.hazirGorseller.length,
  });

  const fieldRestore = useFieldRestore({
    slug,
    seciliAlan,
    mesajEkle,
    setAlan,
    setGiris,
  });

  // Faz 2: kayıt sürerken seçili alan sayfada hafifçe nefes alsın —
  // esnaf "gitti mi, gitmedi mi" diye beklemesin. Gerçek stil
  // globals.css'te (`body.vixrex-kaydediliyor .vixrex-secili-alan`).
  useEffect(() => {
    document.body.classList.toggle("vixrex-kaydediliyor", actions.kaydediliyor);
    return () => document.body.classList.remove("vixrex-kaydediliyor");
  }, [actions.kaydediliyor]);

  const eksikTemelSayisi = rapor.eksikler.filter((e) => e.onem === "temel").length;

  // Kiralık şablon vitrin mi (cloned_from_slug dolu) + premium aktif mi.
  // draftData stores satırının tam kopyasıdır — cloned_from_slug ve
  // premium_expires_at orada durur (owner_forbidden_draft_keys bunların
  // DRAFT'A YAZILMASINI engeller, okunmasını değil). Premium kapısı
  // güvenlik katmanı RPC'de (publish_working_draft → PREMIUM_REQUIRED);
  // buradaki bilgi yalnız düğmenin dürüst etiketidir.
  const kiralikVitrinMi = Boolean(
    (yerelTaslak.cloned_from_slug as string | null | undefined)?.trim()
  );

  // Düzenleme modalleri için state
  const [aboutAcik, setAboutAcik] = useState(false);
  const [faqAcik, setFaqAcik] = useState(false);
  const [marketplaceAcik, setMarketplaceAcik] = useState(false);
  const [galeriAcik, setGaleriAcik] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [googleIsletmeLoading, setGoogleIsletmeLoading] = useState(false);
  const [googlePushYukleniyor, setGooglePushYukleniyor] = useState(false);
  const [gbpSubeAdaylari, setGbpSubeAdaylari] = useState<Array<{ locationName: string; title: string; districtName: string | null; provinceName: string | null }>>([]);
  const gbpPushOtoTetiklendiRef = useRef(false);
  const router = useRouter();
  const zamanliSayfaYenile = useZamanliSayfaYenile(router);
  const alanSecRef = useRef(alanSec);
  const masaustuRef = useRef(masaustu);

  useEffect(() => {
    alanSecRef.current = alanSec;
  }, [alanSec]);

  useEffect(() => {
    masaustuRef.current = masaustu;
  }, [masaustu]);


  useEffect(() => {
    const onKonumAc = () => {
      setAcik(true);
      setHaritaAcik(false);
      if (!masaustuRef.current) {
        setMobilGecmisAcik(true);
      }
      alanSecRef.current("adres");
    };
    window.addEventListener("vixrex:konum-ac", onKonumAc);
    return () => window.removeEventListener("vixrex:konum-ac", onKonumAc);
  }, []);

  const guncelAboutSection = {
    kicker: String(yerelTaslak.about_kicker ?? aboutSection?.kicker ?? "").trim(),
    title: String(yerelTaslak.about_title ?? aboutSection?.title ?? "").trim(),
    body: String(yerelTaslak.corporate_bio ?? aboutSection?.body ?? "").trim(),
    imageUrl: String(yerelTaslak.about_image_url ?? aboutSection?.imageUrl ?? "").trim(),
    values:
      yerelTaslak.about_values !== undefined
        ? safeParseJson<{ id?: string; title?: string; description?: string }>(yerelTaslak.about_values)
            .map((v, i) => ({
              id: String(v.id || `about-value-${i + 1}`),
              title: String(v.title || "").trim(),
              description: String(v.description || "").trim(),
            }))
            .filter((v) => v.title)
        : (aboutSection?.values ?? []),
  };

  const guncelFaqItems =
    yerelTaslak.faq_items !== undefined
      ? safeParseJson<{ id?: string; question?: string; answer?: string }>(yerelTaslak.faq_items)
          .map((f, i) => ({
            id: String(f.id || `faq-${i + 1}`),
            question: String(f.question || "").trim(),
            answer: String(f.answer || "").trim(),
          }))
          .filter((f) => f.question && f.answer)
      : (faqItems ?? []);

  const guncelMarketplaceLinks =
    yerelTaslak.marketplace_links !== undefined
      ? safeParseJson<{ id?: string; platform?: string; url?: string; subtitle?: string }>(yerelTaslak.marketplace_links)
          .map((l, i) => ({
            id: String(l.id || `ml-${i}`),
            platform: String(l.platform || "").trim(),
            url: String(l.url || "").trim(),
            subtitle: String(l.subtitle || "").trim(),
          }))
          .filter((l) => l.platform && l.url)
      : (marketplaceLinks ?? []).map((l, i) => ({
          id: l.id || `ml-${i}`,
          platform: l.platform || "",
          url: l.url || "",
          subtitle: l.subtitle || "",
        }));

  const guncelGalleryItems =
    yerelTaslak.gallery_items !== undefined
      ? safeParseJson<{ id?: string; imageUrl?: string; title?: string }>(yerelTaslak.gallery_items)
          .map((g, i) => ({
            id: String(g.id || `gallery-${i}`),
            imageUrl: String(g.imageUrl || "").trim(),
            title: String(g.title || "").trim(),
          }))
          .filter((g) => g.imageUrl)
      : (galleryItems ?? []).map((g) => ({
          id: g.id || "",
          imageUrl: g.imageUrl || "",
          title: g.title || "",
        }));

  // UpNextList içindeki "Atla" tıklandığında yalnızca yerel state'i değil,
  // veritabanındaki draft_skipped_fields tablosunu da günceller (kalıcı atlama).
  const anahtariAtlaVeKaydet = useCallback(
    async (anahtar: string) => {
      alanAtlandi(anahtar);
      try {
        const yanit = await fetch("/api/owner-draft-skip", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug, anahtar }),
        });
        if (!yanit.ok) {
          console.error("owner-draft-skip kaydı başarısız", yanit.status, anahtar);
        }
      } catch (hata) {
        console.error("owner-draft-skip isteği başarısız", hata, anahtar);
      }
    },
    [slug, alanAtlandi]
  );

  // Faz D3 (Tek Asistan planı, 2026-09-02): kiralanan bir şablon ilk kez
  // açıldığında (draftYeniOlusturuldu) ve kategori zaten doluysa, yapısal/
  // kozmetik alanları (otomatikDoldurulabilir) kategoriye göre otomatik
  // doldurur — GERÇEK işletme kimliğine hiç dokunmaz (o alanlar zaten
  // clone_demo_store_as_draft'ta boş geliyor, bkz. Faz D2 migration).
  // Sıfırdan kurulumda da draftYeniOlusturuldu true gelir ama kategori
  // henüz seçilmediği için otomatikDeger() null döner, hiçbir şey olmaz.
  const otomatikDoldurmaBasladiRef = useRef(false);
  useEffect(() => {
    if (!draftYeniOlusturuldu || otomatikDoldurmaBasladiRef.current) return;
    const kategoriEtiketi =
      typeof yerelTaslak.kategori === "string" ? yerelTaslak.kategori : null;
    if (!kategoriEtiketi) return;
    otomatikDoldurmaBasladiRef.current = true;

    const otomatikAlanlar = VITRIN_FIELDS.filter(
      (alan) => alan.otomatikDoldurulabilir && alan.tip !== "gorsel"
    );

    (async () => {
      const degisiklikler: Array<{ anahtar: string; deger: unknown; kolon: string }> = [];
      for (const alan of otomatikAlanlar) {
        // Zaten doluysa üzerine yazma — yalnız boşu doldur.
        const mevcut = yerelTaslak[alan.kolon];
        if (typeof mevcut === "string" && mevcut.trim().length > 0) continue;

        const deger = otomatikDeger(alan, kategoriEtiketi);
        if (!deger) continue;

        degisiklikler.push({ anahtar: alan.anahtar, deger, kolon: alan.kolon });
      }

      if (degisiklikler.length === 0) return;

      try {
        const hazirlananEtiketler: string[] = [];
        for (const d of degisiklikler) {
          const yanit = await fetch("/api/owner-draft", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              slug,
              anahtar: d.anahtar,
              deger: d.deger,
              clientId: taslakClientId(),
            }),
          });
          if (yanit.ok) {
            setAlan(d.kolon, d.deger);
            hazirlananEtiketler.push(d.anahtar);
          }
        }
        if (hazirlananEtiketler.length > 0) {
          zamanliSayfaYenile();
        }
      } catch {
        // Ağ hatası durumunda akış sessizce devam eder.
      }
    })();
  }, [draftYeniOlusturuldu, yerelTaslak, slug, setAlan, zamanliSayfaYenile]);

  // Landing'de anlatılanın panele taşınması (2026-09-02) — "kullanıcı
  // landing'de yazdığı bilgilerle vitrin doldurulmaya başlasın" isteği.
  // Faz G1'in tek konuşma köprüsü landing'in niyet akışını zaten
  // assistant_conversations'a yazıyordu; eksik olan tek parça, o
  // konuşmanın panelde OKUNMASIYDI. Burada: taze bir taslakta (kiralık ya
  // da sıfırdan, aynı draftYeniOlusturuldu sinyali) landing'de
  // NIYET_SERBEST_METIN_ANAHTARI ile işaretlenmiş bir mesaj varsa, aynı
  // motoru (bonusAlanlariCikarVeKaydet — panelin kendi soru kutusunun da
  // kullandığı fonksiyon) o metin üzerinde çalıştırır. İkinci argüman
  // ("") hariç tutulacak bir kolon olmadığını belirtir — burada "az önce
  // cevaplanan alan" diye bir şey yok, hepsi adaydır.
  const landingNiyetIslendiRef = useRef(false);
  useEffect(() => {
    if (!draftYeniOlusturuldu || landingNiyetIslendiRef.current) return;
    landingNiyetIslendiRef.current = true;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const { data, error } = await supabase.rpc("get_assistant_conversation");
        if (error || !data) return;
        const conv = data as {
          messages?: Array<{ role: string; message_text: string; message_key?: string | null }>;
        };
        const niyetMesaji = (conv.messages ?? []).find(
          (m) => m.message_key === "niyet_serbest_metin" && m.role === "user"
        );
        if (!niyetMesaji?.message_text) return;
        await bonusAlanlariCikarVeKaydet(
          niyetMesaji.message_text,
          "",
          slug,
          mesajEkle,
          setAlan,
          () => zamanliSayfaYenile()
        );
      } catch {
        // Köprü opsiyonel bir zenginleştirme — bulunamazsa/başarısız
        // olursa normal tek-tek soru akışı hiç etkilenmeden devam eder.
      }
    })();
  }, [draftYeniOlusturuldu, slug, mesajEkle, setAlan, zamanliSayfaYenile]);

  // Faz E (Tek Asistan planı, 2026-09-02): yönetim modu — vitrin yayında
  // ise kurulum rehberi yerine "bugün ilgilenmen gereken şey" önerisi.
  // Panel her açılışta bir kez söyler (gün takibi yok — kapsam bilerek
  // küçük tutuldu, gerçek ihtiyaç görülürse eklenir).
  // Yasal onay üçü birden — aynı desen, aynı yorum: draftData stores
  // satırının tam kopyası, owner_forbidden_draft_keys yalnız YAZMAYI
  // engeller (bkz. accept_store_legal_consent RPC'si, /api/owner-accept-legal).
  const yasalOnayli = Boolean(
    yerelTaslak.privacy_notice_acknowledged &&
      yerelTaslak.terms_accepted
  );

  // Kutunun üst şeridi: hangi alana yazıldığı + kayıtlı değerin özeti.
  // Kutu artık kayıtlı değerle ÖN-DOLDURULMAZ (bkz. useFieldSelection) —
  // esnaf "inci-butik" gibi mevcut değeri kendi yazdığı mesaj sanıyordu.
  const seciliAlanKayitliDeger = (() => {
    if (!seciliAlan) return "";
    const v = yerelTaslak[seciliAlan.kolon];
    return typeof v === "string" || typeof v === "number" ? String(v) : "";
  })();

  // Kalite alanında "Sonra": sırayı ilerletir, atlanmislar'a YAZMAZ (ADR
  // 0002 — "boş geç" yalnız isteğe bağlıda). Yalnız seçili alan gerçekten
  // kalite ise anlamlı; StepCard/FieldInputArea zaten yalnız o durumda çizer.
  const sonrayaBirak =
    seciliAlan && alanOnemi(seciliAlan) === "kalite"
      ? () => {
          mesajEkle("kullanici", "(sonra)");
          alanaGecVeyaBitir(seciliAlan.anahtar);
        }
      : undefined;

  // Rehber balonundaki ✕: yalnız o alanın vurgusunu/balonunu kapatır,
  // panelin kendisine ya da "sonraki alana geç" akışına dokunmaz — esnaf
  // rehberi susturup istediği zaman elle devam edebilsin.
  const rehberiKapat = () => {
    vurguyuTemizle();
    setSeciliAlan(null);
  };

  const handleGpsKonumAl = () => {
    if (!navigator.geolocation) {
      mesajEkle("asistan", "Bu tarayıcı GPS konumunu desteklemiyor; adresi elle yazabilirsin.");
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = pos.coords.accuracy;
        try {
          const cozulen = await gpsAdresiniCoz(lat, lng);
          const alanlar = [
            { anahtar: "enlem", deger: lat },
            { anahtar: "boylam", deger: lng },
            { anahtar: "adres", deger: cozulen.address },
            { anahtar: "il", deger: cozulen.provinceName },
            { anahtar: "ilce", deger: cozulen.districtName },
          ] as const;
          const clientId = taslakClientId();
          const batchYanit = await fetch("/api/owner-draft-batch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              slug,
              commandId: crypto.randomUUID(),
              degisiklikler: alanlar.map(({ anahtar, deger }) => ({ anahtar, deger })),
              alanlar: alanlar.map(({ anahtar, deger }) => ({ anahtar, deger })),
              clientId,
            }),
          });
          if (!batchYanit.ok) {
            const firstErr = await batchYanit.json().catch(() => null);
            mesajEkle("asistan", firstErr?.hata ?? "Konum kaydedilemedi.");
            setGpsLoading(false);
            return;
          }
          setAlan("latitude", lat);
          setAlan("longitude", lng);
          setAlan("address", cozulen.address);
          setAlan("province_name", cozulen.provinceName);
          setAlan("district_name", cozulen.districtName);
          (setAlan as unknown as (k: string, v: unknown) => void)("location_accuracy_meters", accuracy);
          (setAlan as unknown as (k: string, v: unknown) => void)("location_source", "browser_gps");
          const guncelTaslak = {
            ...yerelTaslak,
            latitude: lat,
            longitude: lng,
            address: cozulen.address,
            province_name: cozulen.provinceName,
            district_name: cozulen.districtName,
          };
          mesajEkle("asistan", `${cozulen.districtName}, ${cozulen.provinceName} adresi GPS ile dolduruldu (±${Math.round(accuracy)}m).`);
          girisRef.current?.blur();
          vitrindeAnlikMetinYansit("adres", cozulen.address);
          kayitOnayiniGoster("adres");
          zamanliSayfaYenile();
          alanaGecVeyaBitir("adres", guncelTaslak);
        } catch (error) {
          mesajEkle(
            "asistan",
            error instanceof Error ? error.message : "Adres çözümlenemedi. Tekrar dene.",
          );
        } finally {
          setGpsLoading(false);
        }
      },
      () => {
        mesajEkle("asistan", "Konum izni alınamadı; il, ilçe ve adresi elle yazabilirsin.");
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const startGoogleBusinessOAuth = useCallback(
    async (
      gbpMode: "1" | "push",
      existingSession: Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"],
      fallbackErrorMessage: string,
    ): Promise<boolean> => {
      let activeSession = existingSession;
      if (!activeSession) {
        const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously();
        if (anonError) {
          mesajEkle("asistan", fallbackErrorMessage);
          return false;
        }
        activeSession = anonData?.session ?? null;
      }

      const oauthOptions = {
        scopes: GOOGLE_ONE_CLICK_MERCHANT_SCOPES,
        queryParams: { include_granted_scopes: "true" },
        redirectTo: `${window.location.origin}/hesap-bagla?slug=${encodeURIComponent(slug)}&gbp=${gbpMode}`,
      };

      const isAnonymous = !activeSession || activeSession.user?.is_anonymous === true;
      const { error: oauthError } = isAnonymous
        ? await supabase.auth.linkIdentity({ provider: "google", options: oauthOptions })
        : await supabase.auth.signInWithOAuth({ provider: "google", options: oauthOptions });

      if (oauthError) {
        mesajEkle("asistan", fallbackErrorMessage);
        return false;
      }
      return true;
    },
    [slug, mesajEkle],
  );

  const handleGoogleIsletmeBagla = async (secilenLocationName?: string) => {
    setGoogleIsletmeLoading(true);
    setGbpSubeAdaylari([]);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session && session.user && !session.user.is_anonymous && session.provider_token) {
        const res = await fetch("/api/account/google-business-sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            slug,
            providerToken: session.provider_token,
            direction: "one_click",
            ...(secilenLocationName ? { locationName: secilenLocationName } : {}),
          }),
        });
        const payload = (await res.json().catch(() => null)) as {
          tamam?: boolean;
          sebep?: string;
          status?: number;
          address?: string | null;
          provinceName?: string | null;
          districtName?: string | null;
          googleBusinessLink?: string | null;
          candidates?: Array<{
            locationName: string;
            title: string;
            districtName: string | null;
            provinceName: string | null;
          }>;
        } | null;

        if (res.ok && payload?.tamam === true) {
          if (payload.address) setAlan("address", payload.address);
          if (payload.provinceName) setAlan("province_name", payload.provinceName);
          if (payload.districtName) setAlan("district_name", payload.districtName);
          if (payload.googleBusinessLink) {
            setAlan("google_business_link", payload.googleBusinessLink);
          }
          mesajEkle("asistan", "Google Haritalar dükkân açık adresin tüm ürün kartlarına işlendi.");
          zamanliSayfaYenile();
          setGoogleIsletmeLoading(false);
          return;
        }

        const scopeEksikMi =
          payload?.tamam === false &&
          payload.sebep === "GBP_UNAVAILABLE" &&
          (payload.status === 401 || payload.status === 403) &&
          new URLSearchParams(window.location.search).get("gbp") !== "1";

        if (scopeEksikMi) {
          const started = await startGoogleBusinessOAuth(
            "1",
            session,
            "Google bağlantısı başlatılamadı; hemen aşağıdaki GPS düğmesiyle açık adresini tek tıkla alabilirsin.",
          );
          if (!started) {
            setGoogleIsletmeLoading(false);
          }
          return;
        }

        if (
          payload?.sebep === "MULTIPLE_LOCATIONS" &&
          Array.isArray(payload.candidates) &&
          payload.candidates.length > 0
        ) {
          setGbpSubeAdaylari(payload.candidates);
          mesajEkle(
            "asistan",
            "Google hesabında birden fazla şube bulundu. Eşleştirmek istediğin şubeyi aşağıdan tek dokunuşla seç.",
          );
          setGoogleIsletmeLoading(false);
          return;
        }

        mesajEkle(
          "asistan",
          "Google hesabında eşleşen İşletme Profili bulunamadı; hemen aşağıdaki GPS düğmesiyle açık adresini tek tıkla alabilirsin.",
        );
        setGoogleIsletmeLoading(false);
        return;
      }

      const started = await startGoogleBusinessOAuth(
        "1",
        session,
        "Google bağlantısı başlatılamadı; hemen aşağıdaki GPS düğmesiyle açık adresini tek tıkla alabilirsin.",
      );
      if (!started) {
        setGoogleIsletmeLoading(false);
      }
    } catch {
      mesajEkle(
        "asistan",
        "Google bağlantısı sırasında hata oluştu; hemen aşağıdaki GPS düğmesiyle açık adresini tek tıkla alabilirsin.",
      );
      setGoogleIsletmeLoading(false);
    }
  };

  const handleGoogleIsletmePush = useCallback(
    async (initialGbpParam?: string) => {
      setGooglePushYukleniyor(true);
      try {
        const gbpParam =
          initialGbpParam ??
          (typeof window !== "undefined" && window.location?.search
            ? new URLSearchParams(window.location.search).get("gbp")
            : null);
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session && session.user && !session.user.is_anonymous && session.provider_token) {
          const res = await fetch("/api/account/google-business-sync", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              slug,
              providerToken: session.provider_token,
              direction: "one_click",
            }),
          });
          const payload = (await res.json().catch(() => null)) as {
            tamam?: boolean;
            sebep?: string;
            mesaj?: string;
            hata?: string;
            address?: string | null;
            provinceName?: string | null;
            districtName?: string | null;
            googleBusinessLink?: string | null;
          } | null;

          if (res.ok && payload?.tamam === true) {
            if (payload.address) setAlan("address", payload.address);
            if (payload.provinceName) setAlan("province_name", payload.provinceName);
            if (payload.districtName) setAlan("district_name", payload.districtName);
            if (payload.googleBusinessLink) {
              setAlan("google_business_link", payload.googleBusinessLink);
            }
            mesajEkle(
              "asistan",
              payload.mesaj || "Google Haritalar kaydın Vixrex vitrin bilgilerinle güncellendi.",
            );
            zamanliSayfaYenile();
            setGooglePushYukleniyor(false);
            return;
          }

          if (
            shouldStartGbpOAuthRedirect({
              status: res.status,
              sebep: payload?.sebep,
              gbpParam,
              hasProviderToken: true,
            })
          ) {
            const started = await startGoogleBusinessOAuth(
              "push",
              session,
              "Google İşletme Profili yazma izni başlatılamadı. Lütfen tekrar dene.",
            );
            if (!started) {
              setGooglePushYukleniyor(false);
            }
            return;
          }

          mesajEkle(
            "asistan",
            payload?.hata ||
              "Google Haritalar kaydı şu an güncellenemedi. Lütfen bilgilerini kontrol edip tekrar dene.",
          );
          setGooglePushYukleniyor(false);
          return;
        }

        if (
          !shouldStartGbpOAuthRedirect({
            gbpParam,
            hasProviderToken: false,
          })
        ) {
          mesajEkle(
            "asistan",
            "Google İşletme Profili yazma izni alınamadı. Google hesabını yeniden bağlayıp tekrar dene.",
          );
          setGooglePushYukleniyor(false);
          return;
        }

        const started = await startGoogleBusinessOAuth(
          "push",
          session,
          "Google İşletme Profili bağlantısı başlatılamadı. Lütfen tekrar dene.",
        );
        if (!started) {
          setGooglePushYukleniyor(false);
        }
      } catch {
        mesajEkle(
          "asistan",
          "Google Haritalar güncellemesi sırasında bir hata oluştu. Lütfen tekrar dene.",
        );
        setGooglePushYukleniyor(false);
      }
    },
    [slug, mesajEkle, zamanliSayfaYenile, setAlan, startGoogleBusinessOAuth],
  );

  useEffect(() => {
    if (gbpPushOtoTetiklendiRef.current) return;
    if (typeof window === "undefined" || !window.location?.search) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("gbp") !== "push") return;
    gbpPushOtoTetiklendiRef.current = true;
    params.delete("gbp");
    const remainingQuery = params.toString();
    const cleanedUrl = `${window.location.pathname ?? ""}${remainingQuery ? `?${remainingQuery}` : ""}${window.location.hash ?? ""}`;
    if (typeof window.history?.replaceState === "function") {
      window.history.replaceState(null, "", cleanedUrl);
    }
    void (async () => {
      setAcik(true);
      if (!masaustuRef.current) {
        setMobilGecmisAcik(true);
      }
      await handleGoogleIsletmePush("push");
    })();
  }, [handleGoogleIsletmePush]);

  const gosterilenMesajlar =
    mobilKompaktOdak && mesajlar.length > peekMesajSiniri ? mesajlar.slice(-1) : mesajlar;
  const gizliMesajSayisi = mesajlar.length - gosterilenMesajlar.length;

  return (
    <>
      <OwnerEditorBar
        kaydediliyor={actions.kaydediliyor}
        panelAcik={masaustu ? true : acik}
        yayinlaniyor={actions.yayinlaniyor}
        yasalOnayli={yasalOnayli}
        onOnizleme={() => {
          if (masaustu) {
            window.open(`/v/${encodeURIComponent(slug)}`, "_blank", "noopener,noreferrer");
            return;
          }
          setAcik((onceki) => !onceki);
        }}
        onizlemeEtiketi={masaustu ? "Vitrini aç" : undefined}
        onAyarlar={() => {
          setAcik(true);
          if (masaustu) {
            setMasaustuSekme("alanlar");
          } else {
            setHaritaAcik(true);
          }
        }}
        onYayinla={
          rapor.temelTamam
            ? actions.yayinla
            : async () => {
                setAcik(true);
                if (masaustu) {
                  setMasaustuSekme("alanlar");
                } else {
                  setHaritaAcik(true);
                }
              }
        }
        onYasalOnayGerek={() => {
          setAcik(true);
          setDisOnayAcik(true);
        }}
      />

      {/* Sayfada dolaşan rehber — panel açık ve bir alan seçiliyken,
       * hedef alanın üzerinde/yanında görünür (bkz. SpotlightGuide). */}
      {seciliAlan && !(!masaustu && haritaAcik) && !(masaustu && !acik) && (
        <SpotlightGuide
          seciliAlan={
            (sonOnaylananAlan ? FIELD_BY_KEY.get(sonOnaylananAlan) : null) ??
            seciliAlan
          }
          geriAliniyor={fieldRestore.geriAliniyor}
          canliyaDondur={fieldRestore.canliyaDondur}
          onKapat={rehberiKapat}
          olcumTetikleyici={yerelTaslak}
          gecisSuruyor={gecisSuruyor}
          onHaritaAc={() => setHaritaAcik(true)}
          kartGoster={false}
          onayModu={Boolean(sonOnaylananAlan)}
        />
      )}

      {!masaustu && !(mobilGecmisAcik || haritaAcik) && !yuzey.telefonCubugu && (
        <button
          type="button"
          onClick={() => {
            setAcik(true);
            setMobilGecmisAcik(true);
          }}
          aria-label="Vixrex Asistanı Aç"
          className="fixed bottom-5 right-5 z-[74] flex items-center justify-center p-0 bg-transparent border-0 cursor-pointer transition-transform duration-300 hover:scale-110 active:scale-95 group focus:outline-none"
        >
          <VixrexAvatar size={72} variant="fab" decorative />
        </button>
      )}

      {(masaustu || mobilGecmisAcik || haritaAcik) && (
        // 2026-09-03 (Çalışma masası / Yön C, Faz 3) — Casper'ın kararı:
        // yazma yeri panelin ALT ŞERİDİNDE ve asistan açıkken HEP açık,
        // "Tüm alanlar" (☰) kapalıyken de. Önceki hâlde bu kutu yalnız
        // SpotlightGuide'ın balonundaydı; balon her alanda yeniden
        // konumlanınca göz sıçrıyordu.
        //
        // 2026-08-22 mobil uyum düzeltmesi: eski className yalnız
        // `bottom-24 right-5` idi (üst sınır YOKTU) — 9 bölümlük
        // SectionProgressList tamamen açıldığında panel içeriği ekranın
        // üstünden taşıp kayboluyordu. `top-16` sabitiyle çözülmüştü; artık
        // kutu içeriğe göre büyüyor (`max-h`, sabit `top` YOK) — kapalıyken
        // (yalnız sohbet+giriş) ekranın dibine yaslanır, açıkken yukarı
        // doğru büyür. Ortadaki gövde tek kaydırma alanı, başlık sabit kalır.
        // Mobilde bu hâliyle KALIR (Faz 4, 2026-08-22 — Casper: "sadece
        // maskot olsun", tam ekran kaplayan bir panel mobilde istenmedi).
        //
        // 2026-09-03 (Casper'ın onayladığı "C" tasarım tuvaline sadakat
        // düzeltmesi, iki turda): tuvalde asistan sağda rail tokenı kadar, EKRANIN
        // TAMAMI kadar yükseklikte, başlığı/SIRADA'sı HER ZAMAN görünen,
        // hep açık bir panel olarak tasarlanmıştı — burada (Faz 1-5
        // yazılırken) sessizce alt köşede kapalı-varsayılan, başlıksız
        // küçük bir karta dönüşmüştü, Casper'a hiç sorulmadan. Masaüstünde
        // (`sm:`) artık sağa sabitlenmiş, taslak şeridinin (36px — navbar'ın
        // DEĞİL: sahip modunda navbar'ın sağ tarafı zaten hep boş, bkz.
        // VitrinProfileView.tsx `{!ownerMode && whatsappUrl && ...}`, o
        // yüzden üstüne binmesi sorun değil) altından ekranın dibine kadar
        // uzanan kalıcı bir sütun; `acik` masaüstünde ilk açılışta otomatik
        // true olur (aşağı bkz. masaustuIlkAcilisRef). Başlık (ChatTopBar) +
        // SIRADA artık `haritaAcik`ten bağımsız, panel açıkken hep çizilir
        // (aşağıda). Mobil davranış hiç değişmedi.
        <div
          data-vixrex-mobile-details={haritaAcik ? "true" : "false"}
          data-vixrex-mobile-peek={mobilPeekModu ? "true" : "false"}
          data-vixrex-mobile-image-picker={gorselGaleriAcik ? "true" : "false"}
          className="vixrex-owner-assistant-shell fixed inset-x-3 bottom-24 z-[75] flex max-h-[calc(100vh-8rem)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B1120] shadow-2xl lg:bg-[#0E1729] sm:inset-x-auto sm:inset-y-auto sm:top-9 sm:bottom-5 sm:right-5 sm:max-h-none sm:w-[460px] lg:bottom-0 lg:right-0 lg:top-[var(--owner-bar-h)] lg:w-[var(--owner-rail-w)] lg:rounded-none lg:border-y-0 lg:border-r-0 lg:shadow-none"
        >
          {/* 2026-09-03 (Casper'ın onayladığı "C" tasarımına sadakat, ikinci
           * tur): tuvalde maskot+"Vixrex Asistan"+%hazır başlığı ve SIRADA
           * listesi panel her açıldığında GÖRÜNÜRDÜ — "☰ Tüm alanlar" gibi
           * bir gizleme yoktu. Burada ikisi de yanlışlıkla `haritaAcik`
           * (yalnız "☰" ile açılan DETAY görünümü) koşuluna bağlanmıştı;
           * panel `acik` olsa bile `haritaAcik` false olduğu sürece boş/
           * başsız görünüyordu. Şimdi ikisi de `acik`e taşındı — yalnız
           * gerçekten İKİNCİL olan detaylar (Tüm bölümler, rezervasyon
           * ayarları, içerik düzenleme kısayolları, yayınla çubuğu)
           * `haritaAcik`'in ardında kalmaya devam ediyor (Faz 2'nin
           * "sihirbaz kalabalığı kalksın" kararı bunlar için hâlâ geçerli). */}
          <ChatTopBar
            rapor={rapor}
            hesapRozeti={
              hesapBagliDegil ? (
                <HesapBaglaSeridi slug={slug} gorunum="rozet" />
              ) : null
            }
            mobilPeek={mobilPeekModu}
            onMobilGenislet={() => setMobilTamAcik(true)}
            yayin={{
              yayinlaniyor: actions.yayinlaniyor,
              yayinla: actions.yayinla,
              yasalOnayli,
              onayVeriliyor: actions.onayVeriliyor,
              onayVer: actions.onayVer,
              temelTamam: rapor.temelTamam,
              eksikTemelSayisi,
              kiralikVitrinMi,
              premiumAktifMi,
              silmeOnayi: actions.silmeOnayi,
              sil: actions.sil,
              silmeOnayla: actions.silmeOnayla,
              setSilmeOnayi: actions.setSilmeOnayi,
              isPublished,
              disOnayAcik,
              onDisOnayDegisti: setDisOnayAcik,
              durumMetni: !isPublished
                ? "Taslak vitrin — henüz yayında değil."
                : yayinlanmamisDegisiklik
                  ? "Yayınlanmamış değişikliklerin var."
                  : "Vitrinin yayındaki hâliyle aynı.",
            }}
            onKapat={() => {
              const eylem = cozMobilAsistanKapatEylemi({
                masaustu,
                gorselGaleriAcik,
                mobilTamAcik,
                haritaAcik,
                disOnayAcik,
              });
              if (eylem === "yok") return;
              if (eylem === "yalniz_galeri_kapat") {
                actions.hazirGorselleriKapat();
                return;
              }
              if (eylem === "tam_gorunumu_daralt") {
                setMobilTamAcik(false);
                setHaritaAcik(false);
                setDisOnayAcik(false);
                actions.hazirGorselleriKapat();
                return;
              }
              setHaritaAcik(false);
              setMobilGecmisAcik(false);
            }}
          />

          {masaustu ? (
            <div className="shrink-0 border-b border-white/10 px-3 pt-2">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/[0.04] p-1">
                <button
                  type="button"
                  onClick={() => setMasaustuSekme("sohbet")}
                  className={`min-h-9 rounded-lg px-3 text-[12px] font-bold transition-colors ${masaustuSekme === "sohbet" ? "bg-[#147DFF] text-white" : "text-slate-300 hover:bg-white/[0.05]"}`}
                >
                  Sohbet
                </button>
                <button
                  type="button"
                  onClick={() => setMasaustuSekme("alanlar")}
                  className={`min-h-9 rounded-lg px-3 text-[12px] font-bold transition-colors ${masaustuSekme === "alanlar" ? "bg-[#147DFF] text-white" : "text-slate-300 hover:bg-white/[0.05]"}`}
                >
                  Vitrin Alanları
                </button>
              </div>
            </div>
          ) : null}

          {/* Telefon geçmişi: mobil PR #545'in onaylanan davranışı.
           * Masaüstü yeniden düzeni bu kola dokunmaz. */}
          <div
            ref={akisRef}
            data-vixrex-tek-govde="true"
            className="vixrex-panel-kaydirici min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-2 sm:px-4 sm:py-3"
          >
            {hesapBagliDegil && yeniYayinlandi ? (
              <HesapBaglaSeridi slug={slug} gorunum="kart" />
            ) : null}

            {oturumSaniye !== null && oturumSaniye < 300 ? (
              <p className="rounded-lg border border-amber-400/20 bg-amber-500/[0.08] px-3 py-2 text-[10px] font-semibold text-amber-300">
                Oturumunun bitmesine az kaldı — değişikliklerin kayıtlı.
              </p>
            ) : null}

            {!mobilKompaktOdak && !masaustu ? (
              <button
                type="button"
                onClick={() => setHaritaAcik((onceki) => !onceki)}
                aria-expanded={haritaAcik}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-left text-[11px] font-bold text-slate-300 hover:bg-white/[0.06]"
              >
                <span>{haritaAcik ? "Alanları kapat" : "Tüm alanlar ve yayına hazırlık"}</span>
                <span className="shrink-0 text-[10px] font-semibold text-slate-500">
                  {eksikTemelSayisi > 0 ? `${eksikTemelSayisi} zorunlu eksik` : "Zorunlular tamam"}
                </span>
              </button>
            ) : null}

            {!mobilKompaktOdak && (!masaustu || masaustuSekme === "alanlar") ? (
              <Link
                href="/app/urunler?fatura=1"
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#147DFF]/35 bg-[#10233D] px-3 py-2 text-left text-[11px] font-bold text-slate-100 transition hover:border-[#147DFF]/65 hover:bg-[#142C4C]"
              >
                <span>📄 Faturadan Ürün Ekle</span>
                <span className="shrink-0 text-[10px] font-bold text-sky-400">
                  Fatura yükle →
                </span>
              </Link>
            ) : null}

            {!mobilKompaktOdak && (!masaustu || masaustuSekme === "alanlar") ? (
              <button
                type="button"
                onClick={() => void handleGoogleIsletmePush()}
                disabled={googlePushYukleniyor}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#294D88] bg-[#112448] px-3 py-2 text-left text-[11px] font-bold text-[#F7FBFF] transition hover:border-[#147DFF] disabled:opacity-60"
              >
                <span className="min-w-0 truncate">
                  {googlePushYukleniyor
                    ? "Google Haritalar güncelleniyor…"
                    : "Google Haritalar Kaydımı Vixrex ile Doldur"}
                </span>
                <span className="shrink-0 text-[10px] font-bold text-sky-400">
                  {googlePushYukleniyor ? "…" : "Gönder →"}
                </span>
              </button>
            ) : null}

            {(masaustu ? masaustuSekme === "alanlar" : haritaAcik) ? (
              <div className="space-y-1 rounded-xl border border-white/10 bg-white/[0.02]">
                <UpNextList
                  yerelTaslak={yerelTaslak}
                  suankiAnahtar={seciliAlan?.anahtar ?? null}
                  atlanmisAlanlar={atlanmisAlanlar}
                  alanSec={(anahtar) => {
                    setHaritaAcik(false);
                    setMasaustuSekme("sohbet");
                    alanSec(anahtar);
                  }}
                  alanAtla={anahtariAtlaVeKaydet}
                />

                {eksikTemelSayisi > 0 ? (
                  <div className="border-t border-white/10 px-3 py-2">
                    <p className="mb-1.5 text-[9px] font-black uppercase tracking-[0.12em] text-slate-500">
                      Yayın için gerekli
                    </p>
                    <div className="space-y-1.5">
                      {rapor.eksikler
                        .filter((eksik) => eksik.onem === "temel")
                        .map((eksik) => (
                          <button
                            key={eksik.anahtar}
                            type="button"
                            onClick={() => {
                              setHaritaAcik(false);
                              setMasaustuSekme("sohbet");
                              alanSec(eksik.anahtar);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-500/[0.07] px-2.5 py-2 text-left hover:bg-amber-500/[0.12]"
                          >
                            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-amber-400/15 text-[10px] font-black text-amber-300">
                              !
                            </span>
                            <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-white">
                              {eksik.etiket}
                            </span>
                            <span className="text-slate-600">›</span>
                          </button>
                        ))}
                    </div>
                  </div>
                ) : null}

                <div className="border-t border-white/10 px-3 py-2">
                  <p className="mb-1.5 text-[9px] font-black uppercase tracking-[0.12em] text-slate-500">
                    Kalite önerileri
                  </p>
                  <div className="space-y-1.5">
                    {rapor.eksikler
                      .filter((eksik) => eksik.onem === "kalite")
                      .map((eksik) => (
                        <button
                          key={eksik.anahtar}
                          type="button"
                          onClick={() => {
                            setHaritaAcik(false);
                            setMasaustuSekme("sohbet");
                            alanSec(eksik.anahtar);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-2.5 py-2 text-left hover:bg-white/[0.06]"
                        >
                          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sky-400/10 text-[10px] font-black text-sky-300">
                            +
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-white">
                            {eksik.etiket}
                          </span>
                          <span className="text-slate-600">›</span>
                        </button>
                      ))}

                    {yonetimOnerileriUret(
                      yerelTaslak,
                      urunFiyatsizSayisi,
                      urunAciklamasizSayisi
                    ).map((oneri) => {
                      const hedefLink = oneri.id.startsWith("urun_") ? "/app/urunler" : null;
                      const hedefAlan =
                        oneri.id === "calisma_saatleri" ? "calismaSaatleri" : oneri.id === "logo" ? "logo" : null;
                      return (
                        <div
                          key={oneri.id}
                          className="rounded-lg border border-white/10 bg-white/[0.035] px-2.5 py-2 text-[11px] leading-relaxed text-slate-300"
                        >
                          <p>
                            {oneri.mesaj}{" "}
                            {hedefLink ? (
                              <Link href={hedefLink} className="font-bold text-sky-400 hover:underline">
                                Ürünleri Düzenle ›
                              </Link>
                            ) : hedefAlan ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setHaritaAcik(false);
                                  setMasaustuSekme("sohbet");
                                  alanSec(hedefAlan);
                                }}
                                className="font-bold text-sky-400 hover:underline"
                              >
                                Alana Git ›
                              </button>
                            ) : null}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <SectionProgressList
                  yerelTaslak={yerelTaslak}
                  alanSec={(anahtar) => {
                    setHaritaAcik(false);
                    setMasaustuSekme("sohbet");
                    alanSec(anahtar);
                  }}
                />

                <SectionVisibilityToggle
                  slug={slug}
                  visibility={yerelTaslak.section_visibility as Record<string, boolean> | null}
                  setAlan={setAlan}
                  mesajEkle={mesajEkle}
                />


                <div className="border-t border-white/10 px-3 py-2">
                  <p className="mb-1.5 text-[9px] font-black uppercase tracking-[0.12em] text-slate-500">
                    İçerik düzenleme
                  </p>
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setAboutAcik(true)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12px] font-semibold text-slate-300 hover:bg-white/5"
                    >
                      <span className="flex-1">Hakkımızda</span>
                      <span className="text-[9px] text-slate-600">{guncelAboutSection.title ? "Dolu" : "Boş"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGaleriAcik(true)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12px] font-semibold text-slate-300 hover:bg-white/5"
                    >
                      <span className="flex-1">Galeri</span>
                      <span className="text-[9px] text-slate-600">{guncelGalleryItems.length > 0 ? `${guncelGalleryItems.length} görsel` : "Boş"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarketplaceAcik(true)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12px] font-semibold text-slate-300 hover:bg-white/5"
                    >
                      <span className="flex-1">Pazaryeri bağlantıları</span>
                      <span className="text-[9px] text-slate-600">{guncelMarketplaceLinks.length > 0 ? `${guncelMarketplaceLinks.length} link` : "Boş"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFaqAcik(true)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12px] font-semibold text-slate-300 hover:bg-white/5"
                    >
                      <span className="flex-1">Sık Sorulan Sorular</span>
                      <span className="text-[9px] text-slate-600">{guncelFaqItems.length > 0 ? `${guncelFaqItems.length} soru` : "Boş"}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {(!masaustu || masaustuSekme === "sohbet") ? (
              <>
                {mobilKompaktOdak && gizliMesajSayisi > 0 ? (
                  <button
                    type="button"
                    onClick={() => setMobilTamAcik(true)}
                    className="w-full text-center text-[10px] font-semibold text-[#57B7FF] hover:underline"
                  >
                    Önceki mesajları gör ({gizliMesajSayisi}) ↑
                  </button>
                ) : null}
                {gosterilenMesajlar.map((m) => (
                  <ChatBubble key={m.id} mesaj={m} onHizliCevap={handleHizliCevap} />
                ))}
                {gbpSubeAdaylari.length > 0 ? (
                  <div className="space-y-1.5 rounded-xl border border-[#147DFF]/35 bg-[#0B1730] p-2.5">
                    <p className="text-[11px] font-bold text-white">Google Haritalar şubeni seç:</p>
                    {gbpSubeAdaylari.map((aday) => (
                      <button
                        key={aday.locationName}
                        type="button"
                        disabled={googleIsletmeLoading}
                        onClick={() => void handleGoogleIsletmeBagla(aday.locationName)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#147DFF]/40 bg-[#112448] px-2.5 py-2 text-left text-[11px] font-bold text-[#DCEBFF] transition hover:bg-[#147DFF]/20 disabled:opacity-50"
                      >
                        <span className="truncate">{aday.title}</span>
                        <span className="shrink-0 text-[10px] text-[#57B7FF]">
                          {[aday.districtName, aday.provinceName].filter(Boolean).join(" / ") || "Seç"}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}
          </div>

          {yuzey.panelKutusu ? (
            <div
              className={
                gorselGaleriAcik
                  ? "shrink-0 max-h-[min(64dvh,460px)] overflow-y-auto border-t border-white/10 px-3 py-2 sm:max-h-none sm:overflow-visible sm:py-2.5"
                  : "shrink-0 border-t border-white/10 px-3 py-2 sm:py-2.5"
              }
            >
              <FieldInputArea
                compact
                isPublished={isPublished}
                kayitliDeger={seciliAlanKayitliDeger}
                onHaritaAc={() => {
                  setHaritaAcik((onceki) => !onceki);
                  if (masaustu) {
                    setMasaustuSekme((onceki) =>
                      onceki === "alanlar" ? "sohbet" : "alanlar",
                    );
                  }
                }}
                haritaAcik={haritaAcik}
                seciliAlan={seciliAlan}
                giris={giris}
                girisRef={girisRef}
                kaydediliyor={actions.kaydediliyor}
                geriAliniyor={fieldRestore.geriAliniyor}
                hazirGorseller={actions.hazirGorseller}
                hazirYukleniyor={actions.hazirYukleniyor}
                setGiris={setGiris}
                gorselYukle={actions.gorselYukle}
                hazirGorselleriAc={actions.hazirGorselleriAc}
                hazirGorselSec={actions.hazirGorselSec}
                hazirGorselleriKapat={actions.hazirGorselleriKapat}
                gonder={async () => {
                  await actions.gonder();
                  setMobilTamAcik(false);
                }}
                alanAtla={actions.alanAtla}
                canliyaDondur={fieldRestore.canliyaDondur}
                sonrayaBirak={sonrayaBirak}
                onGpsKonumAl={handleGpsKonumAl}
                gpsLoading={gpsLoading}
                onGoogleIsletmeBagla={() => void handleGoogleIsletmeBagla()}
                googleIsletmeLoading={googleIsletmeLoading}
              />
            </div>
          ) : null}

        </div>
      )}
      {aboutAcik && (
        <AboutEditor
          slug={slug}
          mevcut={guncelAboutSection}
          onSaved={(d) => {
            setAlan("about_kicker", d.kicker);
            setAlan("about_title", d.title);
            setAlan("corporate_bio", d.body);
            setAlan("about_image_url", d.imageUrl);
            setAlan("about_values", d.values);
          }}
          onClose={() => {
            setAboutAcik(false);
            zamanliSayfaYenile();
          }}
        />
      )}
      {faqAcik && (
        <FaqEditor
          slug={slug}
          items={guncelFaqItems}
          onSaved={(items) => setAlan("faq_items", items)}
          onClose={() => {
            setFaqAcik(false);
            zamanliSayfaYenile();
          }}
        />
      )}
      {marketplaceAcik && (
        <MarketplaceEditor
          slug={slug}
          links={guncelMarketplaceLinks}
          onSaved={(links) => setAlan("marketplace_links", links)}
          onClose={() => {
            setMarketplaceAcik(false);
            zamanliSayfaYenile();
          }}
        />
      )}
      {galeriAcik && (
        <GalleryEditor
          slug={slug}
          items={guncelGalleryItems}
          onSaved={(items) => setAlan("gallery_items", items)}
          onClose={() => {
            setGaleriAcik(false);
            zamanliSayfaYenile();
          }}
        />
      )}
    </>
  );
}

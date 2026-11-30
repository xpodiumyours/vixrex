"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useCallback, useRef, useEffect } from "react";
import {
  ASISTAN_ADIMLARI,
  ASISTAN_BITIS,
  ASISTAN_KARSILAMA,
  ASISTAN_SAHNE_METINLERI,
  asistanHandoffOlustur,
  handoffMesajMetni,
  taslagiKaydet,
  taslagiTemizle,
  yayinCevaplariHazirla,
  type AsistanCevaplari,
} from "@/lib/landingAsistanAkisi";
import { vixRexMesajlari, hizliSecenekEtiketi } from "@/lib/vixrexMesajlari";
import { validateField } from "@/lib/vitrinFieldValidation";
import { PROFILES } from "@/lib/vitrinProfile";
import { resolveBusinessCategory, kategoriUrlParcasi } from "@/lib/businessCategories";
import { VixrexAvatar } from "@/app/v/[slug]/components/VixrexAvatar";

/**
 * Yayınlama sonrası bitiş metinleri — Flutter Web'deki "İşte bu kadar!"
 * ve "Artık dijitalde varsın..." karşılığı. Katalogda `all_done_*`
 * anahtarları farklı metin içeriyor ("Tebrikler!"), bu yüzden
 * Flutter Web referansına göre burada tanımlı.
 */
const BITIS_BASLIK = "İşte bu kadar!";
const BITIS_ACKLAMA = "Artık dijitalde varsın. İşletme adına özel vitrinin hazır.";
const HATA_VITRIN_OLUSTURULAMADI = "Vitrin oluşturulamadı.";
const HATA_TEKRAR_DENE = "Bir hata oluştu. Lütfen tekrar dene.";
const HATA_GPS_DESTEKLEMIYOR = "Bu tarayıcı GPS konumunu desteklemiyor; adresi elle yazabilirsin.";
const HATA_KONUM_IZNI = "Konum izni alınamadı; il, ilçe ve adresi elle yazabilirsin.";
const HATA_YASAL_ONAY = "Yayın için yasal onayları işaretlemeniz gerekiyor.";
/**
 * "Hazır vitrin bul" niyet sorusu — Tek Asistan planı Faz C1 (2026-09-02).
 * Akış 1 paritesi (2026-09-03) ile katalogda: shared/vixrex_mesajlar.json
 * `niyet_*` anahtarları. Flutter aynı anahtarları okuyor
 * (lib/config/vixrex_mesajlar.g.dart) — iki yüzey tek kaynaktan konuşur.
 * Sabit adları korunur (tek-konusma-koprusu bekçisi NIYET_KATEGORI_SORUSU
 * adını arar).
 */
const NIYET_KATEGORI_SORUSU = vixRexMesajlari.niyet_kategori_baslik;
const NIYET_KATEGORI_ACIKLAMA = vixRexMesajlari.niyet_kategori_aciklama;
import {
  turkeyProvinces,
  getDistrictsForProvince,
} from "@/lib/turkeyCities";
import { addressHataMesaji } from "@/lib/addressValidator";
import { gpsAdresiniCoz } from "@/lib/konumCozumleme";
import { supabase } from "@/lib/supabase";
import {
  appendRawSharedAssistantMessage,
  ensureAnonymousSession,
  ensureSharedAssistantConversation,
} from "@/lib/assistantConversation";

/**
 * Tek konuşma köprüsü (UI/UX cilası devamı, 2026-09-02) — landing'deki
 * niyet sorusu artık `assistant_conversations`'a da yazılıyor. Kullanıcı
 * salt "Sıfırdan Oluştur"/"Bakınıyorum" derse (ya da hiçbir şeye
 * dokunmazsa) oturum açılmaz — yalnız "Hazır Vitrin Seç" akışı (Keşfet'e
 * yönlendiren, gerçek bir niyet taşıyan tek dal) köprüyü kurar. Hata
 * sessizce yutulur: DB yazımı başarısız olsa da yönlendirme engellenmez.
 */
async function niyetSohbetiKaydet(
  mesajlar: Array<{ role: "assistant" | "user"; text: string; messageKey?: string }>,
) {
  try {
    const oturumVar = await ensureAnonymousSession();
    if (!oturumVar) return;
    const conversationId = await ensureSharedAssistantConversation();
    if (!conversationId) return;
    for (const mesaj of mesajlar) {
      await appendRawSharedAssistantMessage(
        conversationId,
        mesaj.role,
        mesaj.text,
        mesaj.messageKey ?? null,
      );
    }
  } catch {
    // Konuşma köprüsü opsiyonel bir zenginleştirme — akışı hiç bloklamaz.
  }
}

/**
 * Panelin (OwnerAssistantPanel) landing'de yazılan bu mesajı bulup serbest
 * metin çıkarımını (serbestMetinCikarim.ts) üstünde çalıştırabilmesi için
 * sabit bir işaret — bkz. OwnerAssistantPanel.tsx'teki
 * "landingNiyetSerbestMetniIsle" efekti.
 */
const NIYET_SERBEST_METIN_ANAHTARI = "niyet_serbest_metin";

/**
 * Ana sayfadaki Vixrex Asistan — telefon mockup'ının içinde çalışır.
 *
 * Flutter'daki VixRexOnboardingChatScreen ile birebir aynı akış:
 *   welcome → name → category → whatsapp → location → legal → publish → done
 *
 * Legal ve publish adımları demo kipinden çıkar —真正 hesap oluşturma ve
 * vitrin publish işlemi yapılır.
 */
export function LandingAsistanSohbeti({
  initialName = "",
  onClose,
  genisEkran = false,
  taslakSlug,
}: {
  initialName?: string;
  onClose?: () => void;
  /** `/app/vixrex` gibi tam ekran yüzeylerde balon genişliğini masaüstüne açar. */
  genisEkran?: boolean;
  /** Fatura ile açılan adsız taslak vitrin varsa sohbeti doğrudan işletme adı adımından başlatır. */
  taslakSlug?: string;
}) {
  const router = useRouter();
  const tasinanIsletmeAdi = initialName.trim();
  const [adim, setAdim] = useState(tasinanIsletmeAdi ? 1 : taslakSlug ? 0 : -1); // -1: karşılama
  // Faz C1 (Tek Asistan planı): "Hazır Vitrin Seç" artık direkt /kesfet'e
  // atlamıyor, önce hangi işe uygun vitrin aradığını soruyor.
  const [niyetKategoriSoruluyor, setNiyetKategoriSoruluyor] = useState(false);
  // Serbest niyet anlatımı (2026-09-02) — "esnaf sohbetten aldığımız
  // bilgiyle vitrini doldursun" isteği: kategori kutucuklarına ek,
  // opsiyonel bir serbest metin. Yazılırsa NIYET_SERBEST_METIN_ANAHTARI
  // ile konuşmaya işaretlenir; panel (OwnerAssistantPanel) vitrin
  // kiralanınca bunu bulup serbestMetinCikarim.ts ile otomatik dolduruyor.
  const [niyetSerbestMetin, setNiyetSerbestMetin] = useState("");
  const [girdi, setGirdi] = useState("");
  const [cevaplar, setCevaplar] = useState<AsistanCevaplari>(() => {
    if (!tasinanIsletmeAdi) return {};
    const baslangic = { name: initialName.trim() };
    taslagiKaydet(baslangic);
    return baslangic;
  });
  const [il, setIl] = useState("");
  const [ilce, setIlce] = useState("");
  const [adres, setAdres] = useState("");
  const [hata, setHata] = useState("");
  const [faturaBaslatiyor, setFaturaBaslatiyor] = useState(false);

  async function faturaIleVitrinBaslat() {
    if (faturaBaslatiyor) return;
    setFaturaBaslatiyor(true);
    setHata("");
    try {
      await ensureAnonymousSession();
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }
      const res = await fetch("/api/create-draft-store", {
        method: "POST",
        credentials: "same-origin",
        headers,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { hata?: string };
        setHata(body.hata || "Fatura ekranı şu an açılamadı. Lütfen tekrar dene.");
        return;
      }
      router.push("/app/urunler?fatura=1");
    } catch {
      setHata("Bağlantı kurulamadı. Lütfen tekrar dene.");
    } finally {
      setFaturaBaslatiyor(false);
    }
  }
  const [gpsBekleniyor, setGpsBekleniyor] = useState(false);
  const [yayinliyor, setYayinliyor] = useState(false);
  const [yayinTamamlandi, setYayinTamamlandi] = useState(false);
  const [olusturulanSlug, setOlusturulanSlug] = useState<string | null>(null);
  const [hesapKorumasiz, setHesapKorumasiz] = useState(false);
  const [hesapBaglaniyor, setHesapBaglaniyor] = useState(false);
  const [mevcutCihazVitrini, setMevcutCihazVitrini] = useState<{ slug: string; name: string } | null>(null);

  useEffect(() => {
    let aktif = true;
    async function mevcutVitriniOku() {
      try {
        const res = await fetch("/api/owner-workspace/current", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!aktif) return;
        if (res.ok) {
          const data = (await res.json()) as { store?: { slug?: string; name?: string } };
          if (data.store?.slug) {
            setMevcutCihazVitrini({
              slug: data.store.slug,
              name: data.store.name?.trim() || "Vitrinin",
            });
            return;
          }
        }
        if (res.status === 404) {
          setMevcutCihazVitrini(null);
        }
      } catch {
        // Ağ hatası sohbeti bloklamaz.
      }
    }
    void mevcutVitriniOku();
    const geriDonusteYenile = () => {
      if (document.visibilityState === "visible") {
        void mevcutVitriniOku();
      }
    };
    window.addEventListener("pageshow", geriDonusteYenile);
    return () => {
      aktif = false;
      window.removeEventListener("pageshow", geriDonusteYenile);
    };
  }, []);

  // Legal onay durumları — Flutter'daki LegalConsentSection ile birebir
  const [aydinlatmaOnay, setAydinlatmaOnay] = useState(false);
  const [sartlarOnay, setSartlarOnay] = useState(false);
  const [acikRizaOnay, setAcikRizaOnay] = useState(false);

  const bitti = adim >= ASISTAN_ADIMLARI.length;
  const aktif = bitti ? null : ASISTAN_ADIMLARI[adim];

  // GAP-22: Flutter _inputFocus gibi — adım değişince metin inputuna focus
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!bitti && aktif?.girdi === "metin") {
      const t = setTimeout(() => inputRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [adim, bitti, aktif?.girdi]);

  function ilerle(deger: string) {
    if (!aktif || !aktif.cevapAnahtari) return;
    const semaAnahtari = aktif.kolonlar[0] === "name" ? "isletmeAdi" : aktif.kolonlar[0];
    const sonuc = validateField(semaAnahtari, deger);
    if (!sonuc.ok || sonuc.deger === null) {
      setHata(sonuc.ok ? "Bu alan zorunlu." : sonuc.hata);
      return;
    }

    const yeni = { ...cevaplar, [aktif.cevapAnahtari]: String(sonuc.deger) };
    setCevaplar(yeni);
    taslagiKaydet(yeni);
    setGirdi("");
    setHata("");
    setAdim(adim + 1);
  }

  function baslangicAdiniGonder(deger: string) {
    const temiz = deger.trim();
    if (!temiz) return;
    void ensureAnonymousSession();
    const sonuc = validateField("isletmeAdi", temiz);
    if (!sonuc.ok || sonuc.deger === null) {
      setHata(sonuc.ok ? "Bu alan zorunlu." : sonuc.hata);
      setAdim(0);
      return;
    }
    const yeni = { ...cevaplar, name: String(sonuc.deger) };
    setCevaplar(yeni);
    taslagiKaydet(yeni);
    setGirdi("");
    setHata("");
    setAdim(1);
  }

  function konumEksigi(): string | null {
    if (il.trim().length === 0) return "İl seç";
    if (ilce.trim().length === 0) return "İlçe seç";
    const hata = addressHataMesaji(adres);
    if (hata) return "Açık adresi yaz";
    return null;
  }

  function konumuKaydet() {
    if (il.trim().length === 0 || ilce.trim().length === 0) {
      setHata("İl ve ilçe gerekli. GPS ile bul ya da listeden seç.");
      return;
    }
    const adresHatasi = addressHataMesaji(adres);
    if (adresHatasi) {
      setHata(adresHatasi);
      return;
    }
    const konumluCevaplar: AsistanCevaplari = {
      ...cevaplar,
      province_name: il.trim(),
      district_name: ilce.trim(),
      address: adres.trim(),
      location_source: cevaplar.latitude == null ? "manual" : "browser_gps",
    };
    const yeni: AsistanCevaplari = {
      ...konumluCevaplar,
      assistant_handoff: asistanHandoffOlustur(konumluCevaplar),
    };
    setCevaplar(yeni);
    taslagiKaydet(yeni);
    setHata("");
    setAdim(adim + 1);
  }

  function gpsKonumuAl() {
    if (!navigator.geolocation) {
      setHata(HATA_GPS_DESTEKLEMIYOR);
      return;
    }
    setGpsBekleniyor(true);
    navigator.geolocation.getCurrentPosition(
      async (konum) => {
        try {
          const cozulen = await gpsAdresiniCoz(
            konum.coords.latitude,
            konum.coords.longitude,
          );
          setIl(cozulen.provinceName);
          setIlce(cozulen.districtName);
          setAdres(cozulen.address);

          const yeni = {
          ...cevaplar,
          latitude: konum.coords.latitude,
          longitude: konum.coords.longitude,
          location_accuracy_meters: konum.coords.accuracy,
          location_source: "browser_gps" as const,
            province_name: cozulen.provinceName,
            district_name: cozulen.districtName,
            address: cozulen.address,
          };
          setCevaplar(yeni);
          taslagiKaydet(yeni);
          setHata("");
        } catch (error) {
          setHata(
            error instanceof Error
              ? error.message
              : "Koordinat alındı ancak adres çözümlenemedi. Mevcut adresiniz korundu.",
          );
        } finally {
          setGpsBekleniyor(false);
        }
      },
      () => {
        setGpsBekleniyor(false);
        setHata(HATA_KONUM_IZNI);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function cevapOzeti(alan: (typeof ASISTAN_ADIMLARI)[number]) {
    return handoffMesajMetni(alan, cevaplar);
  }

  const yasalOnayVerildi = aydinlatmaOnay && sartlarOnay && acikRizaOnay;

  const yayinla = useCallback(async () => {
    if (!yasalOnayVerildi || yayinliyor) return;

    setYayinliyor(true);
    setHata("");

    const yayinCevaplari = yayinCevaplariHazirla(
      cevaplar,
      {
        aydinlatma: aydinlatmaOnay,
        sartlar: sartlarOnay,
        acikRiza: acikRizaOnay,
      },
      { yayinlandi: true },
    );
    const yayinIstegi = yayinCevaplariHazirla(cevaplar, {
      aydinlatma: aydinlatmaOnay,
      sartlar: sartlarOnay,
      acikRiza: acikRizaOnay,
    });

    try {
      if (taslakSlug) {
        const alanlar: Array<[string, unknown]> = [
          ["isletmeAdi", yayinIstegi.name],
          ["kategori", yayinIstegi.kategori],
          ["whatsapp", yayinIstegi.whatsapp],
          ["adres", yayinIstegi.address],
          ["il", yayinIstegi.province_name],
          ["ilce", yayinIstegi.district_name],
          ...(yayinIstegi.latitude != null ? [["enlem", yayinIstegi.latitude] as [string, unknown]] : []),
          ...(yayinIstegi.longitude != null ? [["boylam", yayinIstegi.longitude] as [string, unknown]] : []),
        ];
        for (const [anahtar, deger] of alanlar) {
          if (deger == null || String(deger).trim() === "") continue;
          const draftRes = await fetch("/api/owner-draft", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ slug: taslakSlug, anahtar, deger, clientId: null }),
          });
          if (!draftRes.ok) {
            const draftErr = (await draftRes.json().catch(() => ({}))) as { hata?: string };
            setHata(draftErr.hata || HATA_VITRIN_OLUSTURULAMADI);
            setYayinliyor(false);
            return;
          }
        }
        const legalRes = await fetch("/api/owner-accept-legal", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: taslakSlug,
            privacyAcknowledged: aydinlatmaOnay,
            termsAccepted: sartlarOnay,
            publicationConsent: acikRizaOnay,
          }),
        });
        if (!legalRes.ok) {
          const legalErr = (await legalRes.json().catch(() => ({}))) as { hata?: string };
          setHata(legalErr.hata || HATA_YASAL_ONAY);
          setYayinliyor(false);
          return;
        }
        const pubRes = await fetch("/api/owner-publish", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug: taslakSlug }),
        });
        const pubSonuc = (await pubRes.json().catch(() => ({}))) as { slug?: string; hata?: string };
        if (!pubRes.ok) {
          setHata(pubSonuc.hata || HATA_VITRIN_OLUSTURULAMADI);
          setYayinliyor(false);
          return;
        }
        const finalSlug = pubSonuc.slug || taslakSlug;
        setOlusturulanSlug(finalSlug);
        setYayinTamamlandi(true);
        setAdim(ASISTAN_ADIMLARI.length);
        taslagiKaydet(yayinCevaplari);
        router.push(`/v/${encodeURIComponent(finalSlug)}?editor=1`);
        return;
      }

      // Supabase auth session kontrolü
      let { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        const { data: anonim, error: anonimHata } = await supabase.auth.signInAnonymously();
        if (anonimHata || !anonim?.session) {
          taslagiKaydet(
            yayinCevaplariHazirla(cevaplar, {
              aydinlatma: aydinlatmaOnay,
              sartlar: sartlarOnay,
              acikRiza: acikRizaOnay,
            }),
          );
          setHata(HATA_VITRIN_OLUSTURULAMADI);
          setYayinliyor(false);
          return;
        }
        session = anonim.session;
      }

      // API'yi çağır — vitrin oluştur ve yayınla
      const res = await fetch("/api/create-store", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          ...yayinIstegi,
          legal_consent: true,
          privacy_notice_acknowledged: aydinlatmaOnay,
          terms_accepted: sartlarOnay,
          publication_consent_accepted: acikRizaOnay,
          is_published: true,
        }),
      });

      const sonuc = await res.json();

      if (!res.ok) {
        setHata(sonuc.hata || HATA_VITRIN_OLUSTURULAMADI);
        setYayinliyor(false);
        return;
      }

      // Başarılı — slug'ı kaydet, bitiş ekranını göster
      setOlusturulanSlug(sonuc.slug);
      setHesapKorumasiz(sonuc.hesapKorumasiz === true);
      if (!sonuc.oturumKuruldu && typeof sonuc.yonlendir === "string" && sonuc.yonlendir) {
        // Tek kullanımlık sahip kodunu tüketip HttpOnly sahip çerezini kur.
        // Edit token tarayıcı JavaScript'ine hiç açılmaz.
        await fetch(sonuc.yonlendir, {
          redirect: "manual",
          credentials: "same-origin",
        });
      }
      setYayinTamamlandi(true);
      setAdim(ASISTAN_ADIMLARI.length); // bitti = true yapar
      taslagiKaydet(yayinCevaplari);
      router.push(`/v/${encodeURIComponent(sonuc.slug)}?editor=1`);
    } catch (e) {
      setHata(HATA_TEKRAR_DENE);
      console.error("[landing-asistan] publish error:", e);
    } finally {
      setYayinliyor(false);
    }
  }, [cevaplar, yasalOnayVerildi, yayinliyor, aydinlatmaOnay, sartlarOnay, acikRizaOnay, router, taslakSlug]);

  async function hesabiGoogleaBagla() {
    if (!olusturulanSlug || hesapBaglaniyor) return;
    setHesapBaglaniyor(true);
    setHata("");

    const { error } = await supabase.auth.linkIdentity({
      provider: "google",
      options: {
        redirectTo:
          `${window.location.origin}/hesap-bagla?slug=` +
          encodeURIComponent(olusturulanSlug),
      },
    });
    if (error) {
      setHata(error.message || vixRexMesajlari.hesap_bagla_hata);
      setHesapBaglaniyor(false);
    }
  }

  return (
    <div className="flex h-full w-full flex-col bg-[#060B18]">
      {/* Başlık çubuğu — Flutter ChatTopBar ile parite: 40px avatar, 13px başlık */}
      <div className="flex w-full items-center justify-between gap-2 border-b border-white/10 bg-gradient-to-b from-[#0f1b2f]/98 to-[#09101d]/98 px-3.5 py-2.5 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative shrink-0">
            <VixrexAvatar size={32} halo decorative />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0b111e] bg-emerald-400" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-black tracking-[-0.01em] text-white">Vixrex</p>
            <p className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-slate-400">
              <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
              <span className="truncate">Dijital vitrin asistanı</span>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {(adim !== -1 || niyetKategoriSoruluyor) ? (
            <button
              type="button"
              onClick={() => {
                setAdim(-1);
                setNiyetKategoriSoruluyor(false);
                setNiyetSerbestMetin("");
                setGirdi("");
                setHata("");
                setCevaplar({});
                setIl("");
                setIlce("");
                setAdres("");
                taslagiTemizle();
              }}
              aria-label={ASISTAN_SAHNE_METINLERI.yeniSohbet}
              title={ASISTAN_SAHNE_METINLERI.yeniSohbet}
              className="grid h-7 w-7 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-slate-300 shadow-sm transition hover:bg-white/[0.12] hover:text-white"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          ) : null}
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="grid h-7 w-7 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-slate-400 shadow-sm transition hover:border-rose-400/40 hover:bg-rose-500/20 hover:text-rose-200"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          ) : null}
        </div>
      </div>

      {/* Konuşma */}
      <div className="w-full flex-1 overflow-y-auto px-3.5 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {mevcutCihazVitrini && !yayinTamamlandi ? (
          <div className="mx-auto mb-3 max-w-2xl rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 text-left">
            <p className="text-[11px] font-black text-emerald-300">
              Bu cihazda yayında olan vitrinin var: {mevcutCihazVitrini.name}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link
                href="/app"
                className="rounded-lg bg-emerald-400 px-3 py-1.5 text-[11px] font-black text-slate-950 transition hover:bg-emerald-300"
              >
                Vitrinim
              </Link>
              <Link
                href={`/v/${encodeURIComponent(mevcutCihazVitrini.slug)}?editor=1`}
                className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/10"
              >
                Vitrinini aç
              </Link>
            </div>
          </div>
        ) : null}
        {adim === -1 && !niyetKategoriSoruluyor ? (
          <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center py-4 text-center">
            <p className="sr-only">Hızlı Seçenekler</p>
            <div className="mb-3">
              <VixrexAvatar size={genisEkran ? 64 : 52} variant="fab" decorative />
            </div>
            <h2 className="text-lg font-black tracking-tight text-white sm:text-xl">
              {ASISTAN_SAHNE_METINLERI.sahneBaslik}
            </h2>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
              {ASISTAN_SAHNE_METINLERI.sahneAciklama}
            </p>
            <div className="mt-5 w-full space-y-2.5 text-left">
              <button
                type="button"
                onClick={() => {
                  setNiyetKategoriSoruluyor(true);
                  void niyetSohbetiKaydet([
                    {
                      role: "user",
                      text: hizliSecenekEtiketi("hazir_vitrin_sec"),
                    },
                    { role: "assistant", text: `${NIYET_KATEGORI_SORUSU} ${NIYET_KATEGORI_ACIKLAMA}` },
                  ]);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-sky-400/30 bg-white/[0.04] px-3.5 py-3 text-left shadow-sm backdrop-blur-sm transition hover:border-sky-400/60 hover:bg-white/[0.08]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-white">
                    {hizliSecenekEtiketi("hazir_vitrin_sec")}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {ASISTAN_SAHNE_METINLERI.hazirVitrinAciklama}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold text-sky-400" aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                onClick={() => { void ensureAnonymousSession(); setGirdi(""); setAdim(0); }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-left shadow-sm backdrop-blur-sm transition hover:border-sky-400/40 hover:bg-white/[0.06]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-white">
                    {hizliSecenekEtiketi("sifirdan_olustur")}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {ASISTAN_SAHNE_METINLERI.sifirdanAciklama}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold text-slate-400" aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                onClick={() => router.push("/kesfet")}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-left shadow-sm backdrop-blur-sm transition hover:border-sky-400/40 hover:bg-white/[0.06]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-white">
                    {hizliSecenekEtiketi("bakiniyorum")}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {ASISTAN_SAHNE_METINLERI.bakiniyorumAciklama}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold text-slate-400" aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                disabled={faturaBaslatiyor}
                onClick={() => { void faturaIleVitrinBaslat(); }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-emerald-400/35 bg-emerald-500/[0.08] px-3.5 py-3 text-left shadow-sm backdrop-blur-sm transition hover:border-emerald-400/65 hover:bg-emerald-500/[0.14] disabled:opacity-60"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-white">
                    {faturaBaslatiyor ? "Fatura ekranı hazırlanıyor…" : ASISTAN_SAHNE_METINLERI.faturaIleBaslik}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    {ASISTAN_SAHNE_METINLERI.faturaIleAciklama}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold text-emerald-400" aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        ) : (
          <div className={`space-y-3 ${genisEkran ? "mx-auto w-full max-w-2xl" : ""}`}>
            <Balon genis={genisEkran}>
              <p className="font-bold">{ASISTAN_KARSILAMA.baslik}</p>
              <p className="mt-1 text-lp-text-alt">{ASISTAN_KARSILAMA.aciklama}</p>
            </Balon>

            {niyetKategoriSoruluyor ? (
              <Balon genis={genisEkran}>
                <p className="font-bold">{NIYET_KATEGORI_SORUSU}</p>
                <p className="mt-1 text-lp-text-alt">{NIYET_KATEGORI_ACIKLAMA}</p>
              </Balon>
            ) : null}

            {ASISTAN_ADIMLARI.slice(0, Math.max(adim, 0)).map((gecmis) => (
              <div key={gecmis.alan} className="space-y-3 opacity-60">
                <Balon gecmis genis={genisEkran}>
                  <p className="font-bold">{gecmis.baslik}</p>
                </Balon>
                <p className="ml-auto max-w-[80%] rounded-2xl rounded-tr-xs border border-sky-400/30 bg-gradient-to-r from-sky-600 to-blue-600 px-3.5 py-2 text-right text-xs font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_16px_rgba(2,132,199,0.2)]">
                  {cevapOzeti(gecmis) || "—"}
                </p>
              </div>
            ))}

            {aktif ? (
              <Balon genis={genisEkran}>
                <p className="font-bold">{aktif.baslik}</p>
                <p className="mt-1 text-lp-text-alt">{aktif.aciklama}</p>
              </Balon>
            ) : null}

            {bitti && !yayinTamamlandi ? (
              <Balon genis={genisEkran}>
                <p className="font-bold">{ASISTAN_BITIS.baslik}</p>
                <p className="mt-1 text-lp-text-alt">{ASISTAN_BITIS.aciklama}</p>
              </Balon>
            ) : null}

            {yayinTamamlandi ? (
              <Balon genis={genisEkran}>
                <p className="font-bold">{BITIS_BASLIK}</p>
                <p className="mt-1 text-lp-text-alt">
                  {BITIS_ACKLAMA}
                </p>
              </Balon>
            ) : null}
          </div>
        )}
      </div>

      {/* Girdi alanı */}
      <div className="w-full border-t border-white/10 bg-gradient-to-b from-[#0b1324]/95 to-[#060b16]/98 p-3 backdrop-blur-md">
        <div className={genisEkran ? "mx-auto w-full max-w-2xl" : ""}>
        {/* Karşılama — hızlı seçenekler tek katalogdan (PR2-C6) */}
        {adim === -1 && niyetKategoriSoruluyor ? (
          /* Faz C1 (Tek Asistan planı): "Hazır Vitrin Seç" niyet sorusu —
           * kategori seçilince doğrudan filtreli Keşfet'e gider (Faz B'nin
           * ?kategori= kablosunu kullanır). Burada henüz hesap/kiralama
           * yok. Tek konuşma köprüsü (2026-09-02, bkz. niyetSohbetiKaydet)
           * seçimi/anlatılanı assistant_conversations'a da yazıyor —
           * serbest metin alanı yazılırsa (NIYET_SERBEST_METIN_ANAHTARI
           * ile işaretli) panel kiralama sonrası bunu bulup
           * serbestMetinCikarim.ts ile otomatik dolduruyor. */
          <div className="space-y-2">
            <KategoriGrid
              secenekler={PROFILES.map((p) => p.label)}
              secilen=""
              onSelect={(deger) => {
                const kategori = resolveBusinessCategory(deger);
                const hedef = kategori
                  ? `/kesfet?kategori=${encodeURIComponent(kategoriUrlParcasi(kategori.id))}`
                  : "/kesfet";
                void niyetSohbetiKaydet([
                  { role: "user", text: deger },
                  { role: "assistant", text: `${deger} işletmesine uygun hazır vitrinleri buldum.` },
                ]);
                router.push(hedef);
              }}
            />
            <p className="text-center text-[10px] font-bold text-lp-muted">veya</p>
            <textarea
              value={niyetSerbestMetin}
              onChange={(e) => setNiyetSerbestMetin(e.target.value)}
              placeholder={vixRexMesajlari.niyet_serbest_yertutucu}
              rows={2}
              className="w-full rounded-xl border border-lp-border bg-lp-surface px-3 py-2.5 text-[12px] font-medium text-lp-text outline-none placeholder:text-lp-muted"
            />
            {niyetSerbestMetin.trim().length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  const metin = niyetSerbestMetin.trim();
                  const kategori = resolveBusinessCategory(metin);
                  const hedef = kategori
                    ? `/kesfet?kategori=${encodeURIComponent(kategoriUrlParcasi(kategori.id))}`
                    : "/kesfet";
                  void niyetSohbetiKaydet([
                    { role: "user", text: metin, messageKey: NIYET_SERBEST_METIN_ANAHTARI },
                    {
                      role: "assistant",
                      text: vixRexMesajlari.niyet_ack,
                    },
                  ]);
                  router.push(hedef);
                }}
                className="w-full rounded-xl bg-lp-primary px-3 py-2.5 text-[12px] font-black text-lp-on-primary"
              >
                {vixRexMesajlari.niyet_anlat_buton}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setNiyetKategoriSoruluyor(false)}
              className="w-full text-center text-[11px] font-bold text-lp-muted hover:text-lp-text"
            >
              {vixRexMesajlari.niyet_geri_buton}
            </button>
          </div>
        ) : adim === -1 ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              baslangicAdiniGonder(girdi);
            }}
            className="flex h-11 items-center gap-2 overflow-hidden rounded-2xl border border-white/12 bg-white/[0.04] px-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06),0_4px_16px_rgba(0,0,0,0.4)] backdrop-blur-md transition focus-within:border-sky-400/50 focus-within:ring-2 focus-within:ring-sky-400/20"
          >
            <input
              value={girdi}
              onChange={(e) => setGirdi(e.target.value)}
              placeholder={ASISTAN_SAHNE_METINLERI.girdiYerTutucu}
              className="h-10 min-w-0 flex-1 bg-transparent text-xs font-medium text-white outline-none placeholder:text-slate-400/70"
            />
            <button
              type="submit"
              disabled={!girdi.trim()}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-tr from-sky-500 to-blue-600 text-white shadow-[0_0_12px_rgba(56,189,248,0.35)] transition-all hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-30 disabled:shadow-none"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-[15px] w-[15px]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 19V5" />
                <path d="M5 12l7-7 7 7" />
              </svg>
            </button>
          </form>
        ) : null}

        {/* Konum adımı — Flutter FormLocationInfo ile parite */}
        {aktif?.girdi === "konum" ? (
          <div className="space-y-3">
            <div>
              <label htmlFor="asistan-il" className="flex items-center text-[13px] font-bold text-lp-text">
                İl <span className="ml-0.5 text-red-500" aria-hidden="true"> *</span>
              </label>
              <select
                id="asistan-il"
                aria-required="true"
                aria-describedby={hata ? "asistan-konum-hata" : undefined}
                value={il}
                onChange={(e) => { setIl(e.target.value); setIlce(""); setHata(""); }}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-lp-border bg-lp-surface px-3 py-3 text-[13px] font-semibold text-lp-text"
              >
                <option value="">İl seçiniz</option>
                {turkeyProvinces.map((p) => (
                  <option key={p.code} value={p.name}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="asistan-ilce" className="flex items-center text-[13px] font-bold text-lp-text">
                İlçe <span className="ml-0.5 text-red-500" aria-hidden="true"> *</span>
              </label>
              <select
                id="asistan-ilce"
                aria-required="true"
                aria-describedby={hata ? "asistan-konum-hata" : undefined}
                value={ilce}
                onChange={(e) => { setIlce(e.target.value); setHata(""); }}
                disabled={!il}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-lp-border bg-lp-surface px-3 py-3 text-[13px] font-semibold text-lp-text disabled:opacity-50"
              >
                <option value="">{il ? "İlçe seçiniz" : "Önce il seçiniz"}</option>
                {getDistrictsForProvince(il).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="asistan-adres" className="flex items-center text-[13px] font-bold text-lp-text">
                Açık Adres (Mahalle, Cadde, Sokak, No) <span className="ml-0.5 text-red-500" aria-hidden="true"> *</span>
              </label>
              <input
                id="asistan-adres"
                aria-required="true"
                aria-describedby={hata ? "asistan-konum-hata" : "asistan-adres-ipucu"}
                value={adres}
                onChange={(e) => { setAdres(e.target.value); if (hata) setHata(""); }}
                placeholder="Örn: Çatalmeşe Mah. 207. Sokak No: 12"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-lp-border bg-lp-surface px-3 py-3 text-[13px] font-semibold text-lp-text outline-none placeholder:text-white/40"
              />
              <p id="asistan-adres-ipucu" className="sr-only">Örnek adres</p>
            </div>
            <button
              type="button"
              onClick={gpsKonumuAl}
              disabled={gpsBekleniyor}
              className="flex h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-lp-primary bg-white/[0.04] px-3 text-[13px] font-bold text-lp-primary disabled:opacity-50"
            >
              <span aria-hidden="true">◎</span>
              {gpsBekleniyor ? "GPS Taranıyor..." : cevaplar.latitude == null ? "GPS ile Konumumu Al" : "GPS konumu alındı ✓"}
            </button>
            {cevaplar.latitude != null ? (
              <p className="text-center text-[10px] text-lp-muted">
                Adres verisi © OpenStreetMap katkıcıları
              </p>
            ) : null}
            <button
              type="button"
              onClick={konumuKaydet}
              disabled={!!konumEksigi()}
              aria-describedby={konumEksigi() ? "asistan-konum-yardim" : undefined}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-lp-primary px-3 text-[13px] font-black text-lp-on-primary disabled:opacity-50"
            >
              Konumu onayla, devam
            </button>
            {konumEksigi() ? (
              <p id="asistan-konum-yardim" className="text-center text-[11px] font-semibold text-lp-muted">
                Devam etmek için: {konumEksigi()}
              </p>
            ) : null}
          </div>
        ) : aktif?.girdi === "onay" ? (
          /* Yasal onay adımı — Flutter'daki LegalConsentSection ile birebir */
          <div className="space-y-3">
            <p className="text-[13px] font-black text-lp-text">{vixRexMesajlari["setup_legal_baslik"]}</p>
            <p className="text-[11px] leading-[1.4] text-lp-muted">{vixRexMesajlari["setup_legal_aciklama"]}</p>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={aydinlatmaOnay}
                onChange={(e) => setAydinlatmaOnay(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-lp-border text-lp-primary focus:ring-lp-primary"
              />
              <span className="text-[13px] text-lp-text">
                <Link href="/legal/privacy" className="text-lp-primary underline" target="_blank">Aydınlatma Metni</Link>
                ni okudum ve bilgilendirildim.
              </span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sartlarOnay}
                onChange={(e) => setSartlarOnay(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-lp-border text-lp-primary focus:ring-lp-primary"
              />
              <span className="text-[13px] text-lp-text">
                <Link href="/legal/terms" className="text-lp-primary underline" target="_blank">Kullanım Şartları</Link>
                nı okudum ve kabul ediyorum.
              </span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={acikRizaOnay}
                onChange={(e) => setAcikRizaOnay(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-lp-border text-lp-primary focus:ring-lp-primary"
              />
              <span className="text-[13px] text-lp-text">
                <Link href="/legal/consent" className="text-lp-primary underline" target="_blank">Açık Rıza Beyanı</Link>
                nı okudum, anladım ve kabul ediyorum.
              </span>
            </label>
            <button
              type="button"
              onClick={() => {
                if (!yasalOnayVerildi) {
                  setHata(HATA_YASAL_ONAY);
                  return;
                }
                const yeni = yayinCevaplariHazirla(cevaplar, {
                  aydinlatma: aydinlatmaOnay,
                  sartlar: sartlarOnay,
                  acikRiza: acikRizaOnay,
                });
                setCevaplar(yeni);
                taslagiKaydet(yeni);
                setHata("");
                setAdim(adim + 1);
              }}
              disabled={!yasalOnayVerildi}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-lp-primary px-3 text-[13px] font-black text-lp-on-primary disabled:opacity-50"
            >
              {aktif.dugme}
            </button>
          </div>
        ) : aktif?.girdi === "eylem" ? (
          /* Yayın adımı */
          <div className="space-y-2">
            <button
              type="button"
              onClick={yayinla}
              disabled={yayinliyor}
              className="w-full rounded-xl bg-lp-primary px-3 py-2.5 text-[12px] font-black text-lp-on-primary disabled:opacity-50"
            >
              {yayinliyor ? "Yayınlanıyor…" : "Yayınla"}
            </button>
          </div>
        ) : aktif ? (
          /* Metin/Seçim girdisi */
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ilerle(girdi);
            }}
            className={aktif.girdi === "secim" ? "flex flex-col gap-2" : "flex gap-2"}
          >
            <label className="sr-only" htmlFor={`asistan-${aktif.alan}`}>
              {aktif.baslik}
            </label>
            {aktif.girdi === "secim" ? (
              <KategoriGrid secenekler={aktif.secenekler} secilen={girdi} onSelect={(v) => { setGirdi(v); ilerle(v); }} />
            ) : (
              <input
                id={`asistan-${aktif.alan}`}
                ref={inputRef}
                value={girdi}
                onChange={(e) => setGirdi(e.target.value)}
                placeholder={aktif.yerTutucu}
                className="flex h-11 min-w-0 flex-1 rounded-2xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.06),0_4px_16px_rgba(0,0,0,0.4)] outline-none backdrop-blur-md transition placeholder:text-slate-400/70 focus:border-sky-400/50 focus:ring-2 focus:ring-sky-400/20"
              />
            )}
            <button
              type="submit"
              className={
                aktif.girdi === "secim"
                  ? "flex h-[46px] w-full items-center justify-center rounded-xl bg-gradient-to-tr from-sky-500 to-blue-600 px-3.5 text-[11px] font-black text-white shadow-[0_0_12px_rgba(56,189,248,0.35)] transition-all hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-30 disabled:shadow-none"
                  : "flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-gradient-to-tr from-sky-500 to-blue-600 px-3.5 text-[11px] font-black text-white shadow-[0_0_12px_rgba(56,189,248,0.35)] transition-all hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-30 disabled:shadow-none"
              }
              disabled={!girdi.trim()}
            >
              {aktif.dugme}
            </button>
          </form>
        ) : null}

        {hata ? <p id="asistan-konum-hata" className="mt-2 text-[11px] font-bold text-red-500" role="alert" aria-live="assertive">{hata}</p> : null}

        {/* Bitiş — Kayıt yoksa /kayit'a yönlendir (Flutter'daki hesapKorumasız karşılığı) */}
        {bitti && !yayinTamamlandi ? (
          <Link
            href="/kayit"
            className="flex w-full items-center justify-center rounded-xl bg-lp-primary px-3 py-2.5 text-[12px] font-black text-lp-on-primary"
          >
            {ASISTAN_BITIS.dugme}
          </Link>
        ) : null}

        {/* Yayın tamamlandı — Flutter Web'deki "Vitrinini aç" + "Detaylı formu aç" */}
        {yayinTamamlandi && olusturulanSlug ? (
          <div className="space-y-2">
            {hesapKorumasiz ? (
              <div className="rounded-xl border border-lp-primary/40 bg-lp-primary/[0.08] p-3">
                <p className="text-[12px] font-black text-lp-text">
                  {vixRexMesajlari.hesap_bagla_baslik}
                </p>
                <p className="mt-1 text-[10px] leading-[1.45] text-lp-muted">
                  {vixRexMesajlari.hesap_bagla_aciklama}
                </p>
                <button
                  type="button"
                  onClick={hesabiGoogleaBagla}
                  disabled={hesapBaglaniyor}
                  className="mt-2 flex w-full items-center justify-center rounded-xl bg-lp-primary px-3 py-2.5 text-[12px] font-black text-lp-on-primary disabled:opacity-50"
                >
                  {hesapBaglaniyor ? vixRexMesajlari.hesap_bagla_yukleniyor : vixRexMesajlari.hesap_bagla_buton}
                </button>
              </div>
            ) : null}
            <Link
              href={`/v/${olusturulanSlug}?owner=true`}
              className="flex w-full items-center justify-center rounded-xl bg-lp-primary px-3 py-2.5 text-[12px] font-black text-lp-on-primary"
            >
              Vitrinini aç
            </Link>
            <Link
              href={`/v/${olusturulanSlug}?owner=true&tab=profile`}
              className="flex w-full items-center justify-center rounded-xl border border-lp-border px-3 py-2 text-[11px] font-bold text-lp-text-alt"
            >
              Detaylı formu aç
            </Link>
          </div>
        ) : null}
        </div>
      </div>
    </div>
  );
}

function Balon({ children, gecmis = false, genis = false }: { children: React.ReactNode; gecmis?: boolean; genis?: boolean }) {
  return (
    <div className="flex gap-2 items-start">
      <div className="shrink-0 mt-0.5" aria-hidden="true">
        <VixrexAvatar size={24} halo decorative />
      </div>
      {/* GAP-08: aktif adım border daha belirgin, geçmiş adım soluk */}
      <div className={`rounded-2xl rounded-tl-xs border px-3.5 py-2.5 text-xs leading-relaxed text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_16px_rgba(0,0,0,0.3)] ${genis ? "max-w-[88%] sm:max-w-[540px] lg:max-w-[620px]" : "max-w-[260px]"} ${gecmis ? "border-white/10 bg-[#0C1426]/70" : "border-sky-400/20 bg-[linear-gradient(180deg,rgba(15,31,54,0.92)_0%,rgba(10,21,38,0.96)_100%)]"}`}>
        {children}
      </div>
    </div>
  );
}

/**
 * Kategori ızgarası — Flutter'daki KategoriSecici widget'ının birebir karşılığı.
 * 2 sütunlu grid, her hücrede ikon + label.
 *
 * Presentation label tercümanı: shared JSON kısa label kullanır
 * ("Danışmanlık"), Flutter Web uzun label kullanır ("Hizmet & Danışmanlık").
 * Kullanıcıya gösterilen metin Flutter Web ile aynı olmalı.
 * Veri olarak kısa label (shared JSON) gönderilir — canonical key korunur.
 */
const FLUTTER_WEB_LABEL: Record<string, string> = {
  "Danışmanlık": "Hizmet & Danışmanlık",
  "Eğitim": "Eğitim & Ders",
  "Ev Temizlik": "Ev & Temizlik",
  "Spor / Fitness": "Spor & Fitness",
  "Pet / Veteriner": "Pet Shop & Veteriner",
  "Sağlık / Yaşam": "Sağlık & Yaşam",
  "Oto / Araç": "Oto & Araç Hizmetleri",
};

/** Shared JSON label → Flutter Web presentation label */
function gosterimLabeli(sharedLabel: string): string {
  return FLUTTER_WEB_LABEL[sharedLabel] ?? sharedLabel;
}

/** Flutter Web presentation label → shared JSON label (seçim sonrası veri için) */
function veriLabeli(gosterim: string): string {
  for (const [kisa, uzun] of Object.entries(FLUTTER_WEB_LABEL)) {
    if (uzun === gosterim) return kisa;
  }
  return gosterim;
}

const KATEGORI_SIMGELERI: Record<string, string> = {
  "Giyim": "👕",
  "Butik": "🛍️",
  "Gıda": "🍎",
  "Fırın": "🍞",
  "Kozmetik": "💄",
  "Dekorasyon": "🪴",
  "Elektronik": "📱",
  "Kırtasiye": "📚",
  "Kafe / Lokanta": "☕",
  "Kuaför": "✂️",
  "Teknik Servis": "🔧",
  "Hizmet & Danışmanlık": "💼",
  "Eğitim & Ders": "🎓",
  "Ev & Temizlik": "🧹",
  "Spor & Fitness": "🏋️",
  "Pet Shop & Veteriner": "🐾",
  "Sağlık & Yaşam": "🏥",
  "Oto & Araç Hizmetleri": "🚗",
  "Diğer": "🏪",
};

function KategoriGrid({
  secenekler,
  secilen,
  onSelect,
}: {
  secenekler: readonly string[];
  secilen: string;
  onSelect: (deger: string) => void;
}) {
  return (
    <div className="relative max-h-[272px] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <p className="mb-2 text-center text-[11px] font-bold text-lp-muted">İşini seç</p>
      <div className="grid grid-cols-2 gap-2">
        {secenekler.map((secenek) => {
          const gorunen = gosterimLabeli(secenek);
          return (
            <button
              key={secenek}
              type="button"
              onClick={() => onSelect(veriLabeli(gorunen))}
              className={`flex aspect-[2.35] flex-col items-center justify-center gap-1 rounded-xl border px-2 text-[12px] font-bold transition-all ${
                secilen === veriLabeli(gorunen)
                  ? "border-lp-primary bg-lp-primary/10 text-lp-text"
                  : "border-lp-border bg-lp-surface text-lp-text hover:border-lp-primary/50"
              }`}
            >
              <span className="text-[18px]">{KATEGORI_SIMGELERI[gorunen] ?? "🏪"}</span>
              <span className="text-center text-[11px] leading-tight">{gorunen}</span>
            </button>
          );
        })}
      </div>
      {/* Solma efekti — Flutter'daki ShaderMask ile aynı */}
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-lp-bg-editor to-transparent" />
    </div>
  );
}

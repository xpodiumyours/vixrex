"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  EK_FATURA_PAKET_LISTESI,
  UCRETLI_PAKET_LISTESI,
  kurusTLMetni,
  type KatmanKotalari,
} from "@/lib/fiyatlandirma";

interface VitrinDurumu {
  slug: string;
  name: string;
  is_published: boolean;
}

interface BootstrapOwnerState {
  has_store?: boolean;
  slug?: string;
}

interface PlanKullanim {
  tamam: boolean;
  magazaVar: boolean;
  slug?: string;
  katman?: string;
  katmanAdi?: string;
  donem?: "aylik" | "yillik";
  ucretliAktif?: boolean;
  denemeAktif?: boolean;
  pasifKartvizit?: boolean;
  kotalar?: KatmanKotalari;
  ekFaturaAdet?: number;
  ekFaturaSatir?: number;
  premiumExpiresAt?: string | null;
  kalanGun?: number;
  kullanim?: {
    faturaAdet: number;
    faturaSatir: number;
    gorunurUrun: number;
    blogYazisi: number;
  };
  yasalOnayTam?: boolean;
  acikRizaOnayli?: boolean;
}

export default function HesapPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [vitrin, setVitrin] = useState<VitrinDurumu | null>(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [islem, setIslem] = useState<"unpublish" | "store" | "account" | null>(null);
  const [vitrinOnayi, setVitrinOnayi] = useState("");
  const [hesapOnayi, setHesapOnayi] = useState("");
  const [hata, setHata] = useState("");
  const [bilgi, setBilgi] = useState("");
  const [paket, setPaket] = useState<PlanKullanim | null>(null);
  const [paketYukleniyor, setPaketYukleniyor] = useState(false);
  const [paketHatasi, setPaketHatasi] = useState("");
  const [odemeDonemi, setOdemeDonemi] = useState<"aylik" | "yillik">("aylik");
  const [secilenPaket, setSecilenPaket] = useState("");
  const [sozlesmeOnayKutusu, setSozlesmeOnayKutusu] = useState(false);
  const [acikRizaKutusu, setAcikRizaKutusu] = useState(false);
  const [odemeMesaji, setOdemeMesaji] = useState("");
  const [odemeSuruyor, setOdemeSuruyor] = useState(false);
  const [onaySuruyor, setOnaySuruyor] = useState(false);

  useEffect(() => {
    async function init() {
      const { data: sessionData } = await supabase.auth.getSession();
      let session = sessionData.session;
      if (!session) {
        try {
          const { data: anonData } = await supabase.auth.signInAnonymously();
          if (anonData?.session) session = anonData.session;
          else {
            router.replace("/giris");
            return;
          }
        } catch {
          router.replace("/giris");
          return;
        }
      }
      setEmail(session.user.email ?? "");

      let bulundu = false;
      if (session.user?.is_anonymous !== true) {
        const { data: durum, error: durumHatasi } = await supabase.rpc(
          "bootstrap_owner_state"
        );
        const sonuc = (durum ?? {}) as BootstrapOwnerState;
        if (durumHatasi) {
          setHata("Vitrin bilgileri yüklenemedi.");
        } else if (sonuc.has_store && sonuc.slug) {
          const { data, error } = await supabase
            .from("stores")
            .select("slug, name, is_published")
            .eq("slug", sonuc.slug)
            .maybeSingle();
          if (error) setHata("Vitrin bilgileri yüklenemedi.");
          else {
            setVitrin(data as VitrinDurumu | null);
            bulundu = Boolean(data);
          }
        }
      }

      if (!bulundu) {
        try {
          const res = await fetch("/api/owner-workspace/current", {
            cache: "no-store",
            credentials: "same-origin",
          });
          if (res.ok) {
            const current = (await res.json()) as {
              store?: { slug?: string; name?: string; is_published?: boolean };
            };
            if (current.store?.slug) {
              setVitrin({
                slug: current.store.slug,
                name: current.store.name ?? "",
                is_published: current.store.is_published === true,
              });
            }
          }
        } catch (err) {
          if (process.env.NODE_ENV === "development") {
            console.warn(
              "[HesapPage] owner-workspace/current okunamadi:",
              err instanceof Error ? err.message : String(err),
            );
          }
        }
      }

      if (session.user?.is_anonymous !== true) {
        setPaketYukleniyor(true);
        try {
          const paketYaniti = await fetch("/api/owner-plan-usage", {
            cache: "no-store",
            headers: { authorization: `Bearer ${session.access_token}` },
          });
          if (paketYaniti.ok) {
            setPaket((await paketYaniti.json()) as PlanKullanim);
          } else {
            setPaketHatasi("Mağaza paketi bilgileri yüklenemedi.");
          }
        } catch {
          setPaketHatasi("Mağaza paketi bilgileri yüklenemedi.");
        }
        setPaketYukleniyor(false);
      }
      setYukleniyor(false);
    }
    void init();
  }, [router]);

  async function tokenGetir() {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? "";
  }

  async function odemeyiBaslat(planCode: string) {
    if (!paket?.slug) {
      router.push("/app");
      return;
    }
    setOdemeSuruyor(true);
    setOdemeMesaji("");
    const token = await tokenGetir();
    try {
      const yanit = await fetch("/api/paytr/create-link", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ slug: paket.slug, planCode }),
      });
      const sonuc = (await yanit.json()) as { link?: unknown; hata?: unknown };
      if (yanit.ok && typeof sonuc.link === "string") {
        window.location.assign(sonuc.link);
        return;
      }
      setOdemeMesaji(
        typeof sonuc.hata === "string" ? sonuc.hata : "Ödeme başlatılamadı."
      );
    } catch {
      setOdemeMesaji("Ödeme başlatılamadı. Lütfen tekrar dene.");
    }
    setOdemeSuruyor(false);
  }

  function paketSecildi(planCode: string) {
    if (!paket?.magazaVar || !paket.slug) {
      router.push("/app");
      return;
    }
    if (paket.yasalOnayTam !== true) {
      setSecilenPaket(planCode);
      setSozlesmeOnayKutusu(false);
      setAcikRizaKutusu(paket.acikRizaOnayli === true);
      return;
    }
    void odemeyiBaslat(planCode);
  }

  async function sozlesmeyiOnaylaVeOdemeyeGec() {
    if (!paket?.slug || !secilenPaket) return;
    setOnaySuruyor(true);
    setOdemeMesaji("");
    const token = await tokenGetir();
    const planKodu = secilenPaket;
    try {
      const yanit = await fetch("/api/owner-accept-legal", {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          slug: paket.slug,
          privacyAcknowledged: true,
          termsAccepted: true,
          publicationConsent: acikRizaKutusu,
        }),
      });
      const sonuc = (await yanit.json()) as { hata?: unknown };
      if (!yanit.ok) {
        setOdemeMesaji(
          typeof sonuc.hata === "string"
            ? sonuc.hata
            : "Sözleşmeler onaylanamadı. Lütfen tekrar dene."
        );
        setOnaySuruyor(false);
        return;
      }
      setPaket((onceki) =>
        onceki
          ? { ...onceki, yasalOnayTam: true, acikRizaOnayli: acikRizaKutusu }
          : onceki
      );
      setSecilenPaket("");
      setSozlesmeOnayKutusu(false);
      setAcikRizaKutusu(false);
      setOnaySuruyor(false);
      await odemeyiBaslat(planKodu);
    } catch {
      setOdemeMesaji("Sözleşmeler onaylanamadı. Lütfen tekrar dene.");
      setOnaySuruyor(false);
    }
  }

  async function yayindanKaldir() {
    if (!vitrin) return;
    setIslem("unpublish");
    setHata("");
    setBilgi("");
    const token = await tokenGetir();
    const response = await fetch("/api/account", {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ slug: vitrin.slug }),
    });
    const sonuc = await response.json();
    if (response.ok) {
      setVitrin({ ...vitrin, is_published: false });
      setBilgi("Vitrinin yayından kaldırıldı. Verileriniz korunur.");
    } else {
      setHata(sonuc.hata || "Vitrin yayından kaldırılamadı.");
    }
    setIslem(null);
  }

  async function vitriniSil() {
    if (!vitrin || vitrinOnayi.trim() !== "SİL") return;
    setIslem("store");
    setHata("");
    setBilgi("");
    const token = await tokenGetir();
    const response = await fetch("/api/account", {
      method: "DELETE",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        target: "store",
        slug: vitrin.slug,
        confirmation: vitrinOnayi,
      }),
    });
    const sonuc = await response.json();
    if (response.ok) {
      setVitrin(null);
      setVitrinOnayi("");
      setBilgi("Vitrinin kalıcı olarak silindi. Hesabın açık kalmaya devam ediyor.");
    } else {
      setHata(sonuc.hata || "Vitrin silinemedi.");
    }
    setIslem(null);
  }

  async function hesabiSil() {
    if (hesapOnayi.trim() !== "SİL") return;
    setIslem("account");
    setHata("");
    setBilgi("");
    const token = await tokenGetir();
    const response = await fetch("/api/account", {
      method: "DELETE",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        target: "account",
        slug: vitrin?.slug,
        confirmation: hesapOnayi,
      }),
    });
    const sonuc = await response.json();
    if (!response.ok) {
      setHata(sonuc.hata || "Hesap silinemedi.");
      setIslem(null);
      return;
    }

    await supabase.auth.signOut({ scope: "local" });
    router.replace("/");
    router.refresh();
  }

  if (yukleniyor) {
    return <main className="owner-shell flex items-center justify-center"><p role="status">Hesap bilgileri yükleniyor…</p></main>;
  }

  const mesgul = islem !== null;
  const kotalar = paket?.kotalar;
  const kullanim = paket?.kullanim;
  const kullanimKutulari =
    paket?.magazaVar && kotalar
      ? [
          {
            baslik: "Fatura Okuma",
            deger: `${kullanim?.faturaAdet ?? 0} / ${kotalar.faturaAdet}`,
            ek: (paket.ekFaturaAdet ?? 0) > 0 ? `+${paket.ekFaturaAdet} ek hak` : "",
            alt: `${kullanim?.faturaSatir ?? 0} / ${kotalar.faturaSatir} ürün satırı`,
            altEk: (paket.ekFaturaSatir ?? 0) > 0 ? `+${paket.ekFaturaSatir} ek satır` : "",
          },
          {
            baslik: "Yayındaki Ürün",
            deger: `${kullanim?.gorunurUrun ?? 0} / ${kotalar.aktifUrun}`,
            ek: "",
            alt: kotalar.raftaAyirt ? "2 Saat Rafta Ayırt Açık" : "Temel Kartvizit Sınırı",
            altEk: "",
          },
          {
            baslik: "Mağaza Rehber Yazısı",
            deger: `${kullanim?.blogYazisi ?? 0} / ${kotalar.blogYazisi}`,
            ek: "",
            alt: kotalar.googleMerchant && kotalar.tamGeoDizin
              ? "Google Rafı ve tam dizin açık"
              : kotalar.blogYazisi > 0
                ? "Aylık mağaza rehber yazısı açık"
                : "Rehber yazısı bu pakette kapalı",
            altEk: "",
          },
          {
            baslik: "Mağaza Asistanı",
            deger: `Aylık ${kotalar.asistanMesaj} düzenleme hakkı`,
            ek: "",
            alt: "",
            altEk: "",
          },
        ]
      : [];
  return (
    <main className="owner-shell px-4 py-8 sm:px-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-5" aria-busy={mesgul}>
        <header className="owner-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold text-[var(--owner-text)]">Hesap ve Veri Yönetimi</h1>
              <p className="mt-2 text-sm text-[var(--owner-muted)]">{email}</p>
            </div>
            <Link href="/app" aria-label="Kapat" title="Kapat" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#1E3A6E]/70 bg-[#0B1730]/90 text-lg leading-none font-medium text-[#DCEBFF] transition hover:border-[#147DFF] hover:bg-[#147DFF]/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#147DFF]">×</Link>
          </div>
        </header>

        {hata ? <p className="owner-error" role="alert">{hata}</p> : null}
        {bilgi ? <p className="owner-card p-4 text-sm font-bold text-[var(--owner-success)]" role="status">{bilgi}</p> : null}

        {vitrin ? (
          <section className="owner-card p-5" aria-labelledby="dis-platform-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="dis-platform-title" className="text-lg font-extrabold text-[var(--owner-text)]">Tek Tık Dış Platform Bağlantıları</h2>
                <p className="mt-2 text-sm leading-6 text-[var(--owner-muted)]">
                  Google İşletme Profili adresini ve Google Haritalar ürün rafını tek tıkla vitrininle eşleştirebilirsin.
                </p>
              </div>
              <Link
                href={`/v/${encodeURIComponent(vitrin.slug)}?editor=1&gbp=push`}
                className="inline-flex shrink-0 items-center rounded-xl bg-[#147DFF] px-4 py-2.5 text-xs font-extrabold text-[#06152F] transition hover:bg-[#3A94FF]"
              >
                Google Haritalar ile Eşleştir
              </Link>
            </div>
          </section>
        ) : null}

        {vitrin ? (
          <section className="owner-card p-5" aria-labelledby="unpublish-title">
            <h2 id="unpublish-title" className="text-lg font-extrabold text-[var(--owner-text)]">Vitrini Yayından Kaldır</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--owner-muted)]">
              Vitrinin müşterilere ve Keşfet sayfasına kapanır. Verileriniz korunur; yeniden yayınlayabilirsiniz.
            </p>
            <button type="button" className="owner-button-secondary mt-4" disabled={mesgul || !vitrin.is_published} onClick={() => void yayindanKaldir()}>
              {vitrin.is_published ? (islem === "unpublish" ? "Yayından kaldırılıyor…" : "Vitrini Yayından Kaldır") : "Vitrin Yayında Değil"}
            </button>
          </section>
        ) : null}

        {vitrin ? (
          <section className="owner-card border-[var(--owner-error)] p-5" aria-labelledby="delete-store-title">
            <h2 id="delete-store-title" className="text-lg font-extrabold text-[var(--owner-error)]">Vitrini Kalıcı Sil</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--owner-muted)]">
              Vitrininiz, ürünleriniz, blog yazılarınız ve randevularınız kalıcı olarak silinir. Hesabınız açık kalır. Bu işlem geri alınamaz.
            </p>
            <label className="owner-label mt-4 block" htmlFor="vitrin-sil-onay">Onaylamak için SİL yazın</label>
            <input id="vitrin-sil-onay" className="owner-input mt-2" placeholder="SİL" value={vitrinOnayi} onChange={(event) => setVitrinOnayi(event.target.value)} />
            <button type="button" className="mt-3 rounded-xl bg-[var(--owner-error)] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50" disabled={mesgul || vitrinOnayi.trim() !== "SİL"} onClick={() => void vitriniSil()}>
              {islem === "store" ? "Vitrin siliniyor…" : "Vitrini Kalıcı Sil"}
            </button>
          </section>
        ) : null}

        <section className="owner-card min-w-0 overflow-hidden p-5" aria-labelledby="paket-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="paket-title" className="text-lg font-extrabold text-[var(--owner-text)]">Mağaza Paketi ve Kullanım Haklarım</h2>
              <p className="mt-2 text-sm leading-6 text-[var(--owner-muted)]">Aktif paketin, kalan hakların ve sezonluk ek fatura paketleri tek ekranda.</p>
            </div>
            {paket?.magazaVar ? (
              <span className="inline-flex shrink-0 items-center rounded-full border border-[#147DFF]/50 bg-[#147DFF]/15 px-3 py-1 text-xs font-extrabold text-[#57B7FF]">
                {paket.kalanGun ?? 0} gün kaldı
              </span>
            ) : null}
          </div>

          {paketYukleniyor ? (
            <p role="status" className="mt-4 text-sm text-[var(--owner-muted)]">Paket bilgileri yükleniyor…</p>
          ) : null}
          {paketHatasi ? <p className="owner-error mt-4" role="alert">{paketHatasi}</p> : null}
          {odemeMesaji ? <p className="owner-error mt-4" role="alert">{odemeMesaji}</p> : null}

          {paket?.magazaVar && kotalar ? (
            <div className="mt-5 min-w-0 overflow-hidden rounded-2xl border border-[#147DFF]/40 bg-[#08132D] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 text-sm font-extrabold text-[#F7FBFF]">{paket.katmanAdi ?? "Mağaza Paketi"}</p>
                <span className="text-xs font-bold text-[#A9BBDA]">{paket.donem === "yillik" ? "Yıllık Peşin" : "Aylık Ödeme"}</span>
              </div>
              <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {kullanimKutulari.map((kutu) => (
                  <div key={kutu.baslik} className="min-w-0 overflow-hidden rounded-xl border border-[#112448] bg-[#0B1730] p-3">
                    <p className="text-[11px] font-black uppercase tracking-wide text-[#A9BBDA]">{kutu.baslik}</p>
                    <p className="mt-1 break-words text-sm font-extrabold text-[#F7FBFF]">{kutu.deger}</p>
                    {kutu.ek ? <p className="mt-0.5 text-[11px] font-bold text-[#57B7FF]">{kutu.ek}</p> : null}
                    {kutu.alt ? <p className="mt-1 break-words text-[11px] text-[#A9BBDA]">{kutu.alt}</p> : null}
                    {kutu.altEk ? <p className="mt-0.5 text-[11px] font-bold text-[#57B7FF]">{kutu.altEk}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-5 flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-[#112448] bg-[#0B1730] p-1.5">
            <button
              type="button"
              aria-pressed={odemeDonemi === "aylik"}
              onClick={() => setOdemeDonemi("aylik")}
              className={`min-w-0 rounded-xl px-3 py-2 text-xs font-extrabold transition ${odemeDonemi === "aylik" ? "bg-[#147DFF] text-[#06152F]" : "text-[#D9E7FF] hover:bg-[#112448]"}`}
            >
              Aylık Ödeme (Kurucu Esnaf Tarifesi)
            </button>
            <button
              type="button"
              aria-pressed={odemeDonemi === "yillik"}
              onClick={() => setOdemeDonemi("yillik")}
              className={`min-w-0 rounded-xl px-3 py-2 text-xs font-extrabold transition ${odemeDonemi === "yillik" ? "bg-[#147DFF] text-[#06152F]" : "text-[#D9E7FF] hover:bg-[#112448]"}`}
            >
              Yıllık Peşin (2 Ay Bizden)
            </button>
          </div>

          <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 md:grid-cols-3">
            {UCRETLI_PAKET_LISTESI.map((katman) => {
              const aylik = odemeDonemi === "aylik";
              const lansmanTutar = aylik ? katman.lansmanAylikKurus : katman.lansmanYillikKurus;
              const planKodu = `${katman.kod}_${odemeDonemi}`;
              return (
                <div
                  key={katman.kod}
                  className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border p-4 ${katman.oneCikan ? "border-[#147DFF] bg-[#112448]" : "border-[#112448] bg-[#0B1730]"}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 text-base font-extrabold text-[#F7FBFF]">{katman.ad}</p>
                    {katman.oneCikan ? (
                      <span className="rounded-full bg-[#147DFF] px-2.5 py-1 text-[10px] font-black text-[#06152F]">En Çok Tercih Edilen</span>
                    ) : null}
                  </div>
                  {katman.aciklama ? <p className="mt-2 text-xs leading-5 text-[#A9BBDA]">{katman.aciklama}</p> : null}
                  <p className="mt-3 break-words text-2xl font-black text-[#57B7FF]">
                    {kurusTLMetni(lansmanTutar)}
                    <span className="text-sm font-bold text-[#D9E7FF]"> / {aylik ? "ay" : "yıl"}</span>
                  </p>
                  {!aylik ? (
                    <p className="mt-1 text-xs font-bold text-[#A9BBDA]">Aylık ödemeye göre 2 ay bizden</p>
                  ) : null}
                  <p className="mt-1 text-xs font-extrabold text-[#57B7FF]">%0 satış komisyonu</p>
                  <ul className="mt-3 min-w-0 flex-1 space-y-1.5 text-xs leading-5 text-[#D9E7FF]">
                    <li>{katman.kotalar.faturaAdet} fatura okuma · {katman.kotalar.faturaSatir} ürün satırı</li>
                    <li>{katman.kotalar.aktifUrun} yayındaki ürün</li>
                    <li>{katman.kotalar.blogYazisi} mağaza rehber yazısı</li>
                    <li>{katman.kotalar.asistanMesaj} mağaza asistanı düzenlemesi</li>
                    <li>{katman.kotalar.raftaAyirt ? "2 Saat Rafta Ayırt" : "Temel kartvizit sınırı"}</li>
                    {katman.kotalar.googleIsletmeSenkron ? <li>Google İşletme Profili Senkronu</li> : null}
                    {katman.kotalar.googleMerchant ? <li>Google Yerel Mağaza Rafı</li> : null}
                    {katman.kotalar.tamGeoDizin ? <li>İlçe & Marka Keşfet</li> : null}
                  </ul>
                  <button
                    type="button"
                    disabled={odemeSuruyor}
                    onClick={() => paketSecildi(planKodu)}
                    className={`mt-4 w-full rounded-xl px-3 py-2.5 text-sm font-extrabold disabled:opacity-50 ${katman.oneCikan ? "bg-[#147DFF] text-[#06152F]" : "border border-[#147DFF]/60 bg-[#112448] text-[#DCEBFF]"}`}
                  >
                    {paket?.magazaVar ? "Paketi Seç" : "Mağaza Oluştur"}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-5 min-w-0">
            <p className="text-sm font-extrabold text-[var(--owner-text)]">Sezonluk Ek Fatura Paketleri</p>
            <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
              {EK_FATURA_PAKET_LISTESI.map((ekPaket) => (
                <div key={ekPaket.kod} className="min-w-0 overflow-hidden rounded-2xl border border-[#112448] bg-[#0B1730] p-4">
                  <p className="break-words text-sm font-extrabold text-[#F7FBFF]">{ekPaket.ad}</p>
                  <p className="mt-2 text-xl font-black text-[#57B7FF]">{kurusTLMetni(ekPaket.lansmanKurus)}</p>
                  <button
                    type="button"
                    disabled={odemeSuruyor}
                    onClick={() => paketSecildi(ekPaket.kod)}
                    className="mt-3 w-full rounded-xl border border-[#147DFF]/60 bg-[#112448] px-3 py-2 text-xs font-extrabold text-[#DCEBFF] disabled:opacity-50"
                  >
                    Ek Paket Al
                  </button>
                </div>
              ))}
            </div>
          </div>

          {secilenPaket ? (
            <div className="mt-5 min-w-0 overflow-hidden rounded-2xl border border-[#147DFF]/50 bg-[#112448] p-4">
              <p className="text-sm font-extrabold text-[#F7FBFF]">Ödeme Öncesi Sözleşme Onayı</p>
              <p className="mt-2 text-xs leading-5 text-[#D9E7FF]">
                <a href="/legal/privacy" target="_blank" rel="noopener noreferrer" className="font-bold text-[#57B7FF] underline">Aydınlatma Metni</a>
                {" ve "}
                <a href="/legal/terms" target="_blank" rel="noopener noreferrer" className="font-bold text-[#57B7FF] underline">Kullanım Şartları</a>
                {" ödeme öncesinde onaylanmalıdır."}
              </p>
              <label className="mt-3 flex items-start gap-2 text-xs text-[#D9E7FF]">
                <input
                  type="checkbox"
                  checked={sozlesmeOnayKutusu}
                  onChange={(event) => setSozlesmeOnayKutusu(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#147DFF]"
                />
                <span>Aydınlatma Metni&apos;ni okudum; Kullanım Şartları&apos;nı kabul ediyorum.</span>
              </label>
              <label className="mt-2 flex items-start gap-2 text-xs text-[#D9E7FF]">
                <input
                  type="checkbox"
                  checked={acikRizaKutusu}
                  onChange={(event) => setAcikRizaKutusu(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#147DFF]"
                />
                <span>(İsteğe bağlı) Açık Rıza Beyanı&apos;nı okudum, kabul ediyorum.</span>
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!sozlesmeOnayKutusu || onaySuruyor}
                  onClick={() => void sozlesmeyiOnaylaVeOdemeyeGec()}
                  className="rounded-xl bg-[#147DFF] px-3 py-2 text-xs font-extrabold text-[#06152F] disabled:opacity-50"
                >
                  {onaySuruyor ? "Onaylanıyor..." : "Sözleşmeleri Onayla ve Ödemeye Geç"}
                </button>
                <button
                  type="button"
                  onClick={() => setSecilenPaket("")}
                  className="rounded-xl border border-[#147DFF]/40 bg-[#0B1730] px-3 py-2 text-xs font-extrabold text-[#D9E7FF]"
                >
                  Vazgeç
                </button>
              </div>
            </div>
          ) : null}
        </section>

        <section className="owner-card border-[var(--owner-error)] p-5" aria-labelledby="delete-account-title">
          <h2 id="delete-account-title" className="text-lg font-extrabold text-[var(--owner-error)]">Hesabı Kalıcı Sil</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--owner-muted)]">
            Giriş hesabınız ve varsa vitrininizle bağlantılı tüm veriler kalıcı olarak silinir. Bu işlem geri alınamaz.
          </p>
          <label className="owner-label mt-4 block" htmlFor="hesap-sil-onay">Onaylamak için SİL yazın</label>
          <input id="hesap-sil-onay" className="owner-input mt-2" placeholder="SİL" value={hesapOnayi} onChange={(event) => setHesapOnayi(event.target.value)} />
          <button type="button" className="mt-3 rounded-xl bg-[var(--owner-error)] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50" disabled={mesgul || hesapOnayi.trim() !== "SİL"} onClick={() => void hesabiSil()}>
            {islem === "account" ? "Hesap siliniyor…" : "Hesabı Kalıcı Sil"}
          </button>
        </section>
      </div>
    </main>
  );
}

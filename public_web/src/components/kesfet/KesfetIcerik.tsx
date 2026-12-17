"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { useAppShellSearch } from "@/components/app/AppShellContext";
import {
  AKTIF_BUSINESS_CATEGORIES,
  BUSINESS_CATEGORIES,
  kategoriUrlParcasi,
  kategoriUrlParcasindanCoz,
  type BusinessTemplateGroup,
} from "@/lib/businessCategories";
import type { KesfetVitrini } from "@/lib/explore";
import { kesfetVitrinleriniFiltrele } from "@/lib/kesfetFiltreleme";
import { supabase } from "@/lib/supabase";
import { hizliSecenekEtiketi } from "@/lib/vixrexMesajlari";
import { VitrinKarti, type PremiumBilgisi } from "./VitrinKarti";
import { MascotFab } from "@/components/landing/MascotFab";

const FAVORI_ANAHTARI = "favorite_stores";
const KATEGORI_GRUPLARI = new Map(
  BUSINESS_CATEGORIES.map((kategori) => [kategori.id, kategori.templateGroup])
);
type PanoOzeti = {
  slug?: string;
  premiumAktif?: boolean;
  premiumBitis?: string | null;
};

export function KesfetIcerik({
  vitrinler,
  ilkSahipSlug = null,
  sadeceKiralik = false,
  ilkKategoriKimligi = null,
  baslik,
  aciklama,
}: {
  vitrinler: KesfetVitrini[];
  ilkSahipSlug?: string | null;
  sadeceKiralik?: boolean;
  ilkKategoriKimligi?: string | null;
  baslik: string;
  aciklama: string;
}) {
  const router = useRouter();
  const { globalSearch: sorgu, setGlobalSearch: setSorgu } = useAppShellSearch();
  const [grup, setGrup] = useState<BusinessTemplateGroup | undefined>(undefined);
  const [kategoriKimligi, setKategoriKimligi] = useState<string | null>(ilkKategoriKimligi);
  const [sadeceKiralikAktif, setSadeceKiralikAktif] = useState(sadeceKiralik);
  const [sadeceFavoriler, setSadeceFavoriler] = useState(false);
  const [favoriAdlari, setFavoriAdlari] = useState<string[]>([]);
  const [sadeceYakinim, setSadeceYakinim] = useState(false);
  const [yakinVitrinler, setYakinVitrinler] = useState<KesfetVitrini[] | null>(null);
  const [konumYukleniyor, setKonumYukleniyor] = useState(false);
  const [konumHatasi, setKonumHatasi] = useState<string | null>(null);
  const [sahipSlug, setSahipSlug] = useState<string | null>(ilkSahipSlug);
  const [premium, setPremium] = useState<PremiumBilgisi | null>(null);

  useEffect(() => {
    let iptal = false;
    const params = new URLSearchParams(window.location.search);
    const query = params.get("q")?.trim() ?? "";
    if (query) setSorgu(query);
    if (params.get("vixrex") === "1") router.replace("/app/vixrex");
    const yalnizKiralik = params.get("yalniz_kiralik") === "1";
    const kategoriParam = params.get("kategori");
    const cozulenKategori = kategoriParam
      ? (kategoriUrlParcasindanCoz(kategoriParam)?.id ?? null)
      : null;
    if (yalnizKiralik || cozulenKategori) {
      void Promise.resolve().then(() => {
        if (iptal) return;
        if (yalnizKiralik) setSadeceKiralikAktif(true);
        if (cozulenKategori) setKategoriKimligi(cozulenKategori);
      });
    }
    return () => {
      iptal = true;
    };
  }, [router, setSorgu]);

  useEffect(() => {
    let iptal = false;
    async function tarayiciDurumunuGetir() {
      await Promise.resolve();
      let kayitliFavoriler: string[] = [];
      try {
        const kayitli = localStorage.getItem(FAVORI_ANAHTARI);
        if (kayitli) {
          const cozulmus = JSON.parse(kayitli);
          if (Array.isArray(cozulmus)) {
            kayitliFavoriler = cozulmus.filter(
              (ad): ad is string => typeof ad === "string"
            );
          }
        }
      } catch {
        kayitliFavoriler = [];
      }
      if (!iptal) setFavoriAdlari(kayitliFavoriler);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session || session.user.is_anonymous || iptal) return;

      const yanit = await fetch("/api/owner-dashboard/summary", {
        headers: { authorization: `Bearer ${session.access_token}` },
      });
      if (!yanit.ok || iptal) return;

      const ozet = (await yanit.json()) as PanoOzeti;
      if (ozet.slug) setSahipSlug(ozet.slug);
      setPremium({
        aktif: ozet.premiumAktif === true,
        bitis: ozet.premiumBitis ?? null,
      });
    }
    void tarayiciDurumunuGetir();
    return () => {
      iptal = true;
    };
  }, []);

  const kategoriler = useMemo(
    () =>
      grup
        ? AKTIF_BUSINESS_CATEGORIES.filter(
            (kategori) => kategori.templateGroup === grup
          )
        : AKTIF_BUSINESS_CATEGORIES,
    [grup]
  );

  const filtreliVitrinler = useMemo(() => {
    const kaynakVitrinler =
      sadeceYakinim && yakinVitrinler ? yakinVitrinler : vitrinler;
    const sonuc = kesfetVitrinleriniFiltrele(
      kaynakVitrinler,
      {
        sorgu,
        grup,
        kategoriKimligi,
        sadeceFavoriler,
        favoriAdlari,
        sadeceKiralik: sadeceKiralikAktif,
      },
      KATEGORI_GRUPLARI
    );
    if (sadeceYakinim) return sonuc;
    const sahipIndex = sahipSlug
      ? sonuc.findIndex((vitrin) => vitrin.slug === sahipSlug)
      : -1;
    if (sahipIndex <= 0) return sonuc;
    return [sonuc[sahipIndex], ...sonuc.slice(0, sahipIndex), ...sonuc.slice(sahipIndex + 1)];
  }, [
    vitrinler,
    sadeceYakinim,
    yakinVitrinler,
    sorgu,
    grup,
    kategoriKimligi,
    sadeceFavoriler,
    favoriAdlari,
    sadeceKiralikAktif,
    sahipSlug,
  ]);

  function yakinimdakileriAcKapat() {
    if (konumYukleniyor) return;
    if (sadeceYakinim) {
      setSadeceYakinim(false);
      setYakinVitrinler(null);
      setKonumHatasi(null);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setKonumHatasi("Tarayıcınız konum paylaşımını desteklemiyor.");
      return;
    }

    setKonumHatasi(null);
    setKonumYukleniyor(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const params = new URLSearchParams({
            lat: String(pos.coords.latitude),
            lng: String(pos.coords.longitude),
          });
          const yanit = await fetch(`/api/kesfet/yakin?${params.toString()}`);
          if (!yanit.ok) {
            setKonumHatasi("Yakındaki vitrinler yüklenemedi.");
            return;
          }
          const veri = (await yanit.json()) as { vitrinler?: KesfetVitrini[] };
          setYakinVitrinler(Array.isArray(veri.vitrinler) ? veri.vitrinler : []);
          setSadeceYakinim(true);
        } catch {
          setKonumHatasi("Yakındaki vitrinler yüklenemedi.");
        } finally {
          setKonumYukleniyor(false);
        }
      },
      (err) => {
        setKonumYukleniyor(false);
        setSadeceYakinim(false);
        if (err.code === err.PERMISSION_DENIED) {
          setKonumHatasi(
            "Konum izni reddedildi. Yakındaki vitrinleri görmek için tarayıcıdan konum izni verin."
          );
          return;
        }
        if (err.code === err.TIMEOUT) {
          setKonumHatasi("Konum bilgisi zaman aşımına uğradı. Tekrar deneyin.");
          return;
        }
        setKonumHatasi("Konum bilgisi alınamadı.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  const favoriyiDegistir = useMemo(() => (ad: string) => {
    setFavoriAdlari((onceki) => {
      const sonraki = onceki.includes(ad)
        ? onceki.filter((kayitliAd) => kayitliAd !== ad)
        : [...onceki, ad];
      try {
        localStorage.setItem(FAVORI_ANAHTARI, JSON.stringify(sonraki));
      } catch {
        // Tarayıcı depolaması kapalıysa ekran durumu yine çalışmaya devam eder.
      }
      return sonraki;
    });
  }, []);

  function filtreleriTemizle() {
    setSorgu("");
    setGrup(undefined);
    setKategoriKimligi(null);
    setSadeceFavoriler(false);
    setSadeceYakinim(false);
    setYakinVitrinler(null);
    setKonumHatasi(null);
  }

  function kategoriBaglantisiniFiltreyeCevir(
    event: MouseEvent<HTMLAnchorElement>,
    kimlik: string | null
  ) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setGrup(undefined);
    setKategoriKimligi(kimlik);
  }

  const filtreVar = Boolean(
    sorgu.trim() ||
      grup !== undefined ||
      kategoriKimligi ||
      sadeceFavoriler ||
      sadeceYakinim
  );
  const gosterilenBaslik = sadeceKiralikAktif
    ? hizliSecenekEtiketi("hazir_vitrin_sec")
    : baslik;
  const gosterilenAciklama = sadeceKiralikAktif
    ? "Sektörünüze uygun şablonu seçin, kendi vitrininiz olsun"
    : aciklama;

  return (
    <main className="kesfet-ambient min-h-full min-w-0 bg-lp-bg-editor text-lp-text min-[901px]:pb-28">
      <MascotFab mesajGoster={false} onToggle={() => router.push("/app/vixrex")} />

      <section className="pb-[84px] min-[901px]:pb-0" aria-labelledby="kesfet-baslik">
        <header className="px-4 pt-4 min-[901px]:px-6 min-[901px]:pt-5">
          <div className="flex flex-col gap-4 pb-4 min-[901px]:flex-row min-[901px]:items-end min-[901px]:justify-between">
            <div className="min-w-0">
              {sadeceKiralikAktif ? (
                <p className="mb-2 text-[10px] font-black uppercase tracking-[0.12em] text-lp-muted">
                  {filtreliVitrinler.length} hazır vitrin
                </p>
              ) : null}
              <h1 id="kesfet-baslik" className="text-[22px] font-black leading-[1.1] tracking-[-0.03em] text-lp-text min-[901px]:text-[26px]">
                {gosterilenBaslik}
              </h1>
              <p className="mt-1.5 text-[12px] font-normal leading-[1.45] text-lp-muted">
                {gosterilenAciklama}
              </p>
            </div>

            <div className="kesfet-glass flex h-12 w-full items-center gap-1.5 rounded-2xl border-0! bg-[#0A1728]/90! shadow-[0_6px_20px_rgba(0,0,0,0.35)] min-[901px]:w-auto">
              <label htmlFor="kesfet-arama" className="sr-only">
                Vitrin, ürün veya il/ilçe ara
              </label>
              <div className="relative min-w-0 flex-1 min-[901px]:w-[320px] min-[901px]:flex-none">
                <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lp-muted">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-4.5-4.5" />
                  </svg>
                </span>
                <input
                  id="kesfet-arama"
                  type="text"
                  value={sorgu}
                  onChange={(event) => setSorgu(event.target.value)}
                  placeholder="Vitrin, ürün veya il/ilçe ara"
                  className="h-10 w-full rounded-xl bg-white/[0.04] py-2 pl-10 pr-10 text-[12px] font-normal text-lp-text placeholder:text-lp-muted focus:bg-white/[0.08] focus:outline-none focus:ring-2 focus:ring-lp-primary/20"
                />
                {sorgu ? (
                  <button
                    type="button"
                    onClick={() => setSorgu("")}
                    aria-label="Aramayı temizle"
                    className="absolute right-0 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-lp-muted transition-colors hover:text-lp-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                ) : null}
              </div>

              <button
                type="button"
                aria-label="Favorilerim"
                title="Favorilerim"
                aria-pressed={sadeceFavoriler}
                onClick={() => setSadeceFavoriler((deger) => !deger)}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary ${
                  sadeceFavoriler
                    ? "bg-lp-primary/15 text-red-400"
                    : "bg-white/[0.04] text-lp-muted hover:bg-white/[0.09] hover:text-lp-text"
                }`}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill={sadeceFavoriler ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 21s-6.5-4.2-8.2-8.2A5.2 5.2 0 0 1 12 5.2a5.2 5.2 0 0 1 8.2 7.6C18.5 16.8 12 21 12 21z" />
                </svg>
              </button>

              <button
                type="button"
                aria-label="Yakınımdakiler"
                title="Yakınımdakiler — Tıkladığınızda anlık konumunuz yalnızca yakın vitrinleri sıralamak için tek seferlik kullanılır, arka planda izlenmez ve kalıcı kaydedilmez."
                aria-pressed={sadeceYakinim}
                disabled={konumYukleniyor}
                onClick={yakinimdakileriAcKapat}
                className={`flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary disabled:opacity-60 sm:px-3 sm:text-[12px] ${
                  sadeceYakinim
                    ? "bg-lp-primary/15 text-lp-primary"
                    : "bg-white/[0.04] text-lp-muted hover:bg-white/[0.09] hover:text-lp-text"
                }`}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" />
                  <circle cx="12" cy="11" r="2.2" />
                </svg>
                <span>{konumYukleniyor ? "Aranıyor..." : "Yakınımdakiler"}</span>
              </button>
            </div>
          </div>

          <nav
            className="kesfet-drag kesfet-no-scrollbar flex gap-2 overflow-x-auto py-0.5"
            aria-label="Vitrin kategorileri"
          >
            <button
              type="button"
              aria-pressed={kategoriKimligi === null}
              onClick={() => {
                setGrup(undefined);
                setKategoriKimligi(null);
              }}
              className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary ${
                kategoriKimligi === null
                  ? "bg-lp-primary text-white shadow-lg shadow-lp-primary/30"
                  : "bg-white/[0.04] text-lp-muted hover:bg-white/[0.09] hover:text-lp-text"
              }`}
            >
              Tümü
            </button>

            {kategoriler.map((kategori) => (
              <Link
                key={kategori.id}
                href={`/kesfet/${kategoriUrlParcasi(kategori.id)}`}
                onClick={(event) => kategoriBaglantisiniFiltreyeCevir(event, kategori.id)}
                aria-current={kategoriKimligi === kategori.id ? "page" : undefined}
                className={`flex shrink-0 items-center whitespace-nowrap rounded-full px-4 py-2 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary ${
                  kategoriKimligi === kategori.id
                    ? "bg-lp-primary text-white shadow-lg shadow-lp-primary/30"
                    : "bg-white/[0.04] text-lp-muted hover:bg-white/[0.09] hover:text-lp-text"
                }`}
              >
                {kategori.label}
              </Link>
            ))}
          </nav>

          {konumHatasi ? (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[12px] font-semibold text-lp-text-alt"
            >
              {konumHatasi}
            </p>
          ) : null}
        </header>

        {filtreliVitrinler.length === 0 ? (
          <div className="m-3 rounded-2xl border border-lp-border bg-lp-surface px-5 py-8 text-center">
            <svg className="mx-auto text-lp-primary" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path d="M3 10.5 12 4l9 6.5V20H3z" />
              <path d="M8 20v-6h8v6" />
            </svg>
            <p className="mt-3 text-[15px] font-black text-lp-text">
              {sadeceFavoriler
                ? "Favorilere ekli vitrin yok"
                : sadeceYakinim
                  ? "Yakınınızda kayıtlı vitrin yok"
                  : "Aramanızla eşleşen vitrin yok"}
            </p>
            <p className="mt-2 text-[13px] font-semibold text-lp-muted">
              {sadeceFavoriler
                ? "Beğendiğiniz vitrinleri kalp simgesiyle kaydedin."
                : sadeceYakinim
                  ? "Yakın çevrenizde konumu eklenmiş yayında vitrin bulunamadı."
                  : "Farklı bir kelime deneyin veya filtreleri temizleyin."}
            </p>
            <button
              type="button"
              onClick={
                sadeceFavoriler
                  ? () => setSadeceFavoriler(false)
                  : sadeceYakinim
                    ? () => {
                        setSadeceYakinim(false);
                        setYakinVitrinler(null);
                      }
                    : filtreleriTemizle
              }
              className="mt-4 min-h-11 rounded-xl border border-lp-border bg-lp-surface-soft px-4 text-[12px] font-black text-lp-text-alt hover:bg-lp-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary"
            >
              {sadeceFavoriler || sadeceYakinim ? "Tüm vitrinleri gör" : "Filtreleri temizle"}
            </button>
          </div>
        ) : (
          <ul
            className="grid grid-cols-1 gap-3 p-3 sm:gap-4 min-[700px]:grid-cols-3 min-[1200px]:grid-cols-4 min-[1200px]:gap-5"
            aria-label="Vitrinler"
          >
            {filtreliVitrinler.map((vitrin, index) => (
              <li
                key={vitrin.slug}
                className="animate-fade-in motion-reduce:animate-none"
                style={{ animationDelay: `${Math.min(index, 6) * 30}ms` }}
              >
                <VitrinKarti
                  vitrin={vitrin}
                  favoriMi={favoriAdlari.includes(vitrin.ad)}
                  favoriyiDegistir={favoriyiDegistir}
                  sahipMi={sahipSlug === vitrin.slug}
                  premium={sahipSlug === vitrin.slug ? premium : null}
                />
              </li>
            ))}
          </ul>
        )}

        {sadeceKiralikAktif ? (
          <div className="px-6 pb-3 pt-2">
            <Link
              href="/"
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-lp-border bg-lp-surface px-5 text-[14px] font-bold text-lp-text-alt hover:bg-lp-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-primary"
            >
              Uygun olan yok, sıfırdan oluştur
            </Link>
          </div>
        ) : null}

        {!filtreVar && vitrinler.length > 0 ? (
          <p className="sr-only" aria-live="polite">{vitrinler.length} vitrin gösteriliyor.</p>
        ) : null}
      </section>
    </main>
  );
}

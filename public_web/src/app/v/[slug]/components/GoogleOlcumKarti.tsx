"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type Olcum = {
  kaynak?: string;
  gun: number;
  aramaGoruntuleme?: number;
  haritaGoruntuleme?: number;
  vitrinGoruntuleme: number;
  urunGoruntuleme: number;
  webSitesiTiklama?: number;
  telefon: number;
  yolTarifi: number;
};

type DijitalIzOzeti = {
  kanallar: Array<{ kod: string; etiket: string; acik: boolean }>;
  kisisellestirme: {
    tamamlanan: number;
    toplam: number;
    yuzde: number;
    eksikler: string[];
  };
  olcumler?: {
    searchConsole?: {
      durum: string;
      veri: { tiklama: number; gosterim: number } | null;
    };
    merchantReports?: {
      durum: string;
      veri: { tiklama: number; gosterim: number; urunSayisi: number } | null;
    };
  };
};

function sayi(deger: number | undefined) {
  return (deger ?? 0).toLocaleString("tr-TR");
}

export function GoogleOlcumKarti() {
  const [olcum, setOlcum] = useState<Olcum | null>(null);
  const [acik, setAcik] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [dijitalIz, setDijitalIz] = useState<DijitalIzOzeti | null>(null);
  const kutuRef = useRef<HTMLDivElement | null>(null);

  const getir = async () => {
    setYukleniyor(true);
    setHata(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session || session.user.is_anonymous) {
        setOlcum(null);
        setDijitalIz(null);
        setHata("Google hesabı bağlı değil.");
        return;
      }

      const ortakBasliklar: Record<string, string> = {
        authorization: `Bearer ${session.access_token}`,
      };
      if (session.provider_token) {
        ortakBasliklar["x-google-provider-token"] = session.provider_token;
      }

      const izIstegi = fetch("/api/owner-dashboard/dijital-iz?gun=7", {
        headers: ortakBasliklar,
      })
        .then(async (r) => (r.ok ? ((await r.json()) as DijitalIzOzeti) : null))
        .catch(() => null);

      if (!session.provider_token) {
        const izVerisi = await izIstegi;
        setDijitalIz(izVerisi);
        setOlcum(null);
        setHata("Google İşletme Profili izni yok. Google hesabını yeniden bağla.");
        return;
      }

      const [yanit, izVerisi] = await Promise.all([
        fetch("/api/owner-dashboard/google-olcum?gun=7", {
          headers: ortakBasliklar,
        }),
        izIstegi,
      ]);
      setDijitalIz(izVerisi);

      if (yanit.status === 204) {
        setOlcum(null);
        setHata("Google İşletme Profili verisi henüz yok.");
        return;
      }
      if (!yanit.ok) {
        setOlcum(null);
        setHata(`Google ölçümü alınamadı (${yanit.status}).`);
        return;
      }
      setOlcum((await yanit.json()) as Olcum);
    } catch {
      setOlcum(null);
      setHata("Google ölçümü alınamadı.");
    } finally {
      setYukleniyor(false);
    }
  };

  const degistir = () => {
    const yeni = !acik;
    setAcik(yeni);
    if (yeni && !olcum && !dijitalIz && !yukleniyor) void getir();
  };

  useEffect(() => {
    if (!acik) return;
    const kapat = (olay: MouseEvent) => {
      if (!kutuRef.current?.contains(olay.target as Node)) setAcik(false);
    };
    document.addEventListener("mousedown", kapat);
    return () => document.removeEventListener("mousedown", kapat);
  }, [acik]);

  const goruntuleme = olcum?.vitrinGoruntuleme ?? 0;
  const webTiklama = olcum?.webSitesiTiklama ?? olcum?.urunGoruntuleme ?? 0;

  return (
    <div ref={kutuRef} className="relative">
      <button
        type="button"
        onClick={degistir}
        aria-expanded={acik}
        aria-label="Google İşletme Profili resmi ölçümleri"
        className="flex h-7 items-center gap-1.5 rounded-lg border border-lp-primary/30 bg-lp-primary/10 px-2 text-[10px] font-bold text-sky-200 transition hover:bg-lp-primary/20"
      >
        <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-white/90 text-[8px] font-black text-lp-primary">
          G
        </span>
        {olcum ? (
          <>
            <span className="tabular-nums">{sayi(goruntuleme)}</span>
            <span className="hidden font-medium text-sky-300/80 sm:inline">görüntüleme</span>
          </>
        ) : (
          <span className="font-medium">Google ölçümleri</span>
        )}
      </button>

      {acik ? (
        <div className="absolute left-0 top-9 z-40 w-64 max-w-[calc(100vw-2.5rem)] space-y-2.5 rounded-xl border border-lp-primary/25 bg-lp-surface p-3 text-[10px] text-slate-300 shadow-2xl">
          <div>
            <p className="text-[11px] font-bold text-white">Google İşletme Performansı</p>
            <p className="text-slate-400">
              {olcum
                ? `Son ${olcum.gun} gün · Resmi Google Haritalar & Arama`
                : "Resmi Google Haritalar & Arama ölçümü"}
            </p>
          </div>

          {dijitalIz ? (
            <div className="space-y-1.5 rounded-lg border border-white/10 bg-white/[0.04] p-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Dijital İz Hazırlığı</span>
                <span className="font-bold tabular-nums text-lp-primary">
                  {dijitalIz.kisisellestirme.tamamlanan}/{dijitalIz.kisisellestirme.toplam}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {dijitalIz.kanallar.map((kanal) => (
                  <span
                    key={kanal.kod}
                    className={
                      kanal.acik
                        ? "rounded border border-lp-primary/35 bg-lp-primary/15 px-1.5 py-0.5 text-[9px] font-semibold text-sky-200"
                        : "rounded border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[9px] text-slate-400"
                    }
                  >
                    {kanal.etiket}
                  </span>
                ))}
              </div>
              {dijitalIz.olcumler?.searchConsole?.veri ? (
                <p className="text-[9px] text-slate-300">
                  Arama: {sayi(dijitalIz.olcumler.searchConsole.veri.gosterim)} gösterim ·{" "}
                  {sayi(dijitalIz.olcumler.searchConsole.veri.tiklama)} tıklama
                </p>
              ) : null}
              {dijitalIz.olcumler?.merchantReports?.veri ? (
                <p className="text-[9px] text-slate-300">
                  Alışveriş Rafı: {sayi(dijitalIz.olcumler.merchantReports.veri.gosterim)} gösterim ·{" "}
                  {sayi(dijitalIz.olcumler.merchantReports.veri.tiklama)} tıklama
                </p>
              ) : null}
            </div>
          ) : null}

          {yukleniyor ? (
            <p className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2 text-slate-300">
              Google ölçümleri alınıyor…
            </p>
          ) : olcum ? (
            <div className="grid grid-cols-2 gap-1.5">
              <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
                <p className="text-[9px] text-slate-400">Google Haritalar</p>
                <p className="text-sm font-black tabular-nums text-white">{sayi(olcum.haritaGoruntuleme)}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
                <p className="text-[9px] text-slate-400">Google Arama</p>
                <p className="text-sm font-black tabular-nums text-white">{sayi(olcum.aramaGoruntuleme)}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
                <p className="text-[9px] text-slate-400">Yol tarifi isteği</p>
                <p className="text-sm font-black tabular-nums text-lp-primary">{sayi(olcum.yolTarifi)}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
                <p className="text-[9px] text-slate-400">Telefon araması</p>
                <p className="text-sm font-black tabular-nums text-white">{sayi(olcum.telefon)}</p>
              </div>
              <div className="col-span-2 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
                <p className="text-[9px] text-slate-400">Vitrin bağlantısı tıklama</p>
                <p className="text-sm font-black tabular-nums text-lp-primary">{sayi(webTiklama)}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2 text-slate-300">
                {hata ?? "Google ölçümü yok."}
              </p>
              <button
                type="button"
                onClick={() => void getir()}
                className="rounded-lg border border-lp-primary/40 bg-lp-primary/10 px-2 py-1 text-[10px] font-bold text-sky-200 transition hover:bg-lp-primary/20"
              >
                Yenile
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

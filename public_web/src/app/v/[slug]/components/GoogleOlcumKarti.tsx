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

function sayi(deger: number | undefined) {
  return (deger ?? 0).toLocaleString("tr-TR");
}

export function GoogleOlcumKarti() {
  const [olcum, setOlcum] = useState<Olcum | null>(null);
  const [acik, setAcik] = useState(false);
  const kutuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let iptal = false;
    const getir = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session || session.user.is_anonymous || !session.provider_token) return;
        const yanit = await fetch("/api/owner-dashboard/google-olcum?gun=7", {
          headers: {
            authorization: `Bearer ${session.access_token}`,
            "x-google-provider-token": session.provider_token,
          },
        });
        if (!yanit.ok || yanit.status === 204 || iptal) return;
        setOlcum((await yanit.json()) as Olcum);
      } catch {
        setOlcum(null);
      }
    };
    void getir();
    return () => {
      iptal = true;
    };
  }, []);

  useEffect(() => {
    if (!acik) return;
    const kapat = (olay: MouseEvent) => {
      if (!kutuRef.current?.contains(olay.target as Node)) setAcik(false);
    };
    document.addEventListener("mousedown", kapat);
    return () => document.removeEventListener("mousedown", kapat);
  }, [acik]);

  if (!olcum) return null;

  const goruntuleme = olcum.vitrinGoruntuleme;
  const webTiklama = olcum.webSitesiTiklama ?? olcum.urunGoruntuleme;

  return (
    <div ref={kutuRef} className="relative">
      <button
        type="button"
        onClick={() => setAcik((onceki) => !onceki)}
        aria-expanded={acik}
        aria-label="Google İşletme Profili resmi ölçümleri"
        className="flex h-7 items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2 text-[10px] font-bold text-emerald-200 transition hover:bg-emerald-500/20"
      >
        <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-white/90 text-[8px] font-black text-[#1a73e8]">
          G
        </span>
        <span className="tabular-nums">{sayi(goruntuleme)}</span>
        <span className="hidden font-medium text-emerald-300/80 sm:inline">görüntüleme</span>
      </button>

      {acik ? (
        <div className="absolute left-0 top-9 z-40 w-64 max-w-[calc(100vw-2.5rem)] space-y-2.5 rounded-xl border border-emerald-400/25 bg-[#0b162a] p-3 text-[10px] text-slate-300 shadow-2xl">
          <div>
            <p className="text-[11px] font-bold text-white">Google İşletme Performansı</p>
            <p className="text-slate-500">Son {olcum.gun} gün · Resmi Google Haritalar & Arama</p>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
              <p className="text-[9px] text-slate-500">Google Haritalar</p>
              <p className="text-sm font-black tabular-nums text-white">{sayi(olcum.haritaGoruntuleme)}</p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
              <p className="text-[9px] text-slate-500">Google Arama</p>
              <p className="text-sm font-black tabular-nums text-white">{sayi(olcum.aramaGoruntuleme)}</p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
              <p className="text-[9px] text-slate-500">Yol tarifi isteği</p>
              <p className="text-sm font-black tabular-nums text-sky-300">{sayi(olcum.yolTarifi)}</p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
              <p className="text-[9px] text-slate-500">Telefon araması</p>
              <p className="text-sm font-black tabular-nums text-white">{sayi(olcum.telefon)}</p>
            </div>
            <div className="col-span-2 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
              <p className="text-[9px] text-slate-500">Vitrin bağlantısı tıklama</p>
              <p className="text-sm font-black tabular-nums text-emerald-300">{sayi(webTiklama)}</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

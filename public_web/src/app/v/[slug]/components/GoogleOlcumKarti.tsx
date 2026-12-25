"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type KurumsalGorunurlukOzet = {
  tiklama: number;
  gosterim: number;
  durum: "hazir";
};

type Olcum = {
  kaynak?: string;
  gun: number;
  aramaGoruntuleme?: number;
  haritaGoruntuleme?: number;
  vitrinGoruntuleme?: number;
  urunGoruntuleme?: number;
  webSitesiTiklama?: number;
  telefon?: number;
  yolTarifi?: number;
  merchantRaporu?: KurumsalGorunurlukOzet;
  aramaKonsolu?: KurumsalGorunurlukOzet;
};

type Durum = "hazir" | "yukleniyor" | "ok" | "hata" | "yapilandirilmadi";

function sayi(deger: number | undefined): string {
  if (typeof deger !== "number" || !Number.isFinite(deger)) return "—";
  return deger.toLocaleString("tr-TR");
}

export function GoogleOlcumKarti() {
  const [olcum, setOlcum] = useState<Olcum | null>(null);
  const [acik, setAcik] = useState(false);
  const [durum, setDurum] = useState<Durum>("hazir");
  const kutuRef = useRef<HTMLDivElement | null>(null);
  const yukleniyorRef = useRef(false);

  const yukle = async () => {
    if (yukleniyorRef.current) return;
    yukleniyorRef.current = true;
    setDurum("yukleniyor");
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session || session.user.is_anonymous) {
        setOlcum(null);
        setDurum("yapilandirilmadi");
        setAcik(true);
        return;
      }
      const yanit = await fetch("/api/owner-dashboard/google-olcum?gun=7", {
        headers: {
          authorization: `Bearer ${session.access_token}`,
          ...(session.provider_token
            ? { "x-google-provider-token": session.provider_token }
            : {}),
        },
      });
      if (yanit.status === 204) {
        setOlcum(null);
        setDurum("yapilandirilmadi");
        setAcik(true);
        return;
      }
      if (!yanit.ok) {
        setOlcum(null);
        setDurum("hata");
        setAcik(true);
        return;
      }
      const veri = (await yanit.json()) as Olcum;
      setOlcum(veri);
      setDurum("ok");
      setAcik(true);
    } catch {
      setOlcum(null);
      setDurum("hata");
      setAcik(true);
    } finally {
      yukleniyorRef.current = false;
    }
  };

  useEffect(() => {
    if (!acik) return;
    const kapat = (olay: MouseEvent) => {
      if (!kutuRef.current?.contains(olay.target as Node)) setAcik(false);
    };
    document.addEventListener("mousedown", kapat);
    return () => document.removeEventListener("mousedown", kapat);
  }, [acik]);

  const goruntuleme = olcum?.vitrinGoruntuleme;
  const webTiklama = olcum?.webSitesiTiklama ?? olcum?.urunGoruntuleme;
  const sayisalGoruntulemeVar =
    typeof goruntuleme === "number" && Number.isFinite(goruntuleme);
  const gbpMetrikleriVar =
    typeof olcum?.haritaGoruntuleme === "number" ||
    typeof olcum?.aramaGoruntuleme === "number";

  return (
    <div ref={kutuRef} className="relative">
      <button
        type="button"
        onClick={() => {
          if (durum === "ok" && olcum) {
            setAcik((onceki) => !onceki);
            return;
          }
          if (acik) {
            setAcik(false);
            return;
          }
          void yukle();
        }}
        aria-expanded={acik}
        aria-label="Google İşletme Profili resmi ölçümleri"
        className="flex h-7 items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2 text-[10px] font-bold text-emerald-200 transition hover:bg-emerald-500/20"
      >
        <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-white/90 text-[8px] font-black text-[#1a73e8]">
          G
        </span>
        {durum === "ok" && sayisalGoruntulemeVar ? (
          <>
            <span className="tabular-nums">{sayi(goruntuleme)}</span>
            <span className="hidden font-medium text-emerald-300/80 sm:inline">görüntüleme</span>
          </>
        ) : (
          <span className="font-medium text-emerald-300/90">
            {durum === "yukleniyor" ? "Ölçüm yükleniyor..." : "Google Ölçümlerini Göster"}
          </span>
        )}
      </button>

      {acik ? (
        <div className="absolute left-0 top-9 z-40 w-64 max-w-[calc(100vw-2.5rem)] space-y-2.5 rounded-xl border border-emerald-400/25 bg-[#0b162a] p-3 text-[10px] text-slate-300 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold text-white">Google İşletme Performansı</p>
              <p className="text-slate-500">
                {olcum ? `Son ${olcum.gun} gün · Resmi Google Haritalar & Arama` : "Resmi Google Haritalar & Arama"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void yukle()}
              disabled={durum === "yukleniyor"}
              className="rounded-md border border-white/10 px-1.5 py-1 text-[9px] font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50"
            >
              {durum === "yukleniyor" ? "Yükleniyor" : "Yenile"}
            </button>
          </div>

          {durum === "yukleniyor" ? (
            <p className="text-slate-400">Ölçümler yükleniyor...</p>
          ) : null}

          {durum === "yapilandirilmadi" ? (
            <p className="text-slate-400">Ölçüm henüz bağlı değil. Google bağlantısı yapılandırılınca burada görünür.</p>
          ) : null}

          {durum === "hata" ? (
            <p className="text-amber-300">Ölçümler şu an alınamadı. Biraz sonra yeniden deneyin.</p>
          ) : null}

          {olcum && durum !== "hata" && durum !== "yapilandirilmadi" ? (
            <div className="grid grid-cols-2 gap-1.5">
              {gbpMetrikleriVar ? (
                <>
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
                </>
              ) : null}
              {olcum.merchantRaporu?.durum === "hazir" ? (
                <div className="col-span-2 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
                  <p className="text-[9px] text-slate-500">Google Alışveriş (Merchant)</p>
                  <p className="text-xs font-bold tabular-nums text-sky-200">
                    {sayi(olcum.merchantRaporu.tiklama)} tıklama · {sayi(olcum.merchantRaporu.gosterim)} gösterim
                  </p>
                </div>
              ) : null}
              {olcum.aramaKonsolu?.durum === "hazir" ? (
                <div className="col-span-2 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
                  <p className="text-[9px] text-slate-500">Google Arama Konsolu</p>
                  <p className="text-xs font-bold tabular-nums text-emerald-200">
                    {sayi(olcum.aramaKonsolu.tiklama)} tıklama · {sayi(olcum.aramaKonsolu.gosterim)} gösterim
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

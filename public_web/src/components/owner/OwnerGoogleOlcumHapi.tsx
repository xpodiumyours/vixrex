"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Olcum = {
  gun: number;
  vitrinGoruntuleme: number;
  webSitesiTiklama?: number;
  telefon?: number;
  yolTarifi: number;
};

function sayi(deger: number | undefined) {
  return (deger ?? 0).toLocaleString("tr-TR");
}

export function OwnerGoogleOlcumHapi() {
  const [olcum, setOlcum] = useState<Olcum | null>(null);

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

  if (!olcum) return null;

  return (
    <div className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-lp-border bg-lp-surface px-2 py-1 text-[10px] font-bold text-lp-muted min-[901px]:gap-2 min-[901px]:px-3 min-[901px]:py-[5px] min-[901px]:text-[12px]">
      <span
        className="grid h-4 w-4 place-items-center rounded-full bg-white text-[9px] font-black text-[#1a73e8] min-[901px]:h-[18px] min-[901px]:w-[18px] min-[901px]:text-[10px]"
        aria-hidden="true"
      >
        G
      </span>
      <span className="font-black tabular-nums text-lp-text">{sayi(olcum.vitrinGoruntuleme)}</span>
      <span>Harita & Arama</span>
      <span className="font-black tabular-nums text-lp-secondary">{sayi(olcum.yolTarifi)}</span>
      <span>Yol tarifi</span>
      <span className="font-black tabular-nums text-[#147DFF]">{sayi(olcum.webSitesiTiklama)}</span>
      <span>Vitrin tık</span>
    </div>
  );
}

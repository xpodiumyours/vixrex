"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { GOOGLE_ONE_CLICK_MERCHANT_SCOPES } from "@/lib/googleBusinessProfileSync";

/** Hesapsız vitrin uyarısı — Google ile hesap bağlama şeridi.
 *
 * Mobilde asistanın ana işini (vitrini düzenleme + sohbet) itmemesi için
 * tek satırlık kompakt uyarı olarak görünür; açıklama masaüstünde korunur.
 * Kimlik bağlama mantığı değişmez.
 */
export function HesapBaglaSeridi({
  slug,
  gorunum = "rozet",
}: {
  slug: string;
  gorunum?: "rozet" | "kart";
}) {
  const [baglaniyor, setBaglaniyor] = useState(false);
  const [hata, setHata] = useState("");

  async function bagla() {
    setHata("");
    setBaglaniyor(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        const { error: anonHata } = await supabase.auth.signInAnonymously();
        if (anonHata) {
          setHata("Bağlantı başlatılamadı. Lütfen tekrar dene.");
          setBaglaniyor(false);
          return;
        }
      }
      const { error } = await supabase.auth.linkIdentity({
        provider: "google",
        options: {
          scopes: GOOGLE_ONE_CLICK_MERCHANT_SCOPES,
          queryParams: { include_granted_scopes: "true" },
          redirectTo: `${window.location.origin}/hesap-bagla?slug=${encodeURIComponent(slug)}&gbp=one_click`,
        },
      });
      if (error) {
        setHata("Google ile bağlanamadı. Lütfen tekrar dene.");
        setBaglaniyor(false);
      }
      // Başarılıysa tarayıcı Google'a yönlenir; bundan sonrası
      // /hesap-bagla sayfasının işi.
    } catch {
      setHata("Bir şeyler ters gitti. Lütfen tekrar dene.");
      setBaglaniyor(false);
    }
  }

  if (gorunum === "rozet") {
    return (
      <div className="inline-flex flex-col items-start">
        <button
          type="button"
          disabled={baglaniyor}
          onClick={() => void bagla()}
          title="Vitrinini Google hesabına bağla"
          className="inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#294D88] bg-[#112448] px-2.5 text-[10px] font-bold text-[#D9E7FF] transition hover:border-[#147DFF] hover:text-[#F7FBFF] disabled:opacity-60"
        >
          <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-white text-[8px] font-black text-[#147DFF]">
            G
          </span>
          <span>{baglaniyor ? "Bağlanıyor…" : "Hesaba Kaydet"}</span>
        </button>
        {hata ? (
          <p className="mt-1 text-[10px] font-bold text-red-400" role="alert">
            {hata}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#294D88] bg-[#102B59] px-3 py-2.5 sm:px-4 sm:py-3">
      <div className="flex items-center gap-3 sm:block">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-black text-[#F7FBFF] sm:text-[12px]">
            Vitrinini hesabına bağla
          </p>
          <p className="mt-1 text-[11px] leading-[1.45] text-[#D9E7FF]">
            Vitrinin yayında! Telefonunu değiştirirsen kaybetmemek için Google hesabına bağla.
          </p>
        </div>

        <button
          type="button"
          disabled={baglaniyor}
          onClick={() => void bagla()}
          className="shrink-0 rounded-lg bg-[#147DFF] px-3 py-2 text-[10px] font-black text-white transition-colors hover:brightness-110 disabled:opacity-60 sm:mt-2 sm:w-full sm:rounded-xl sm:text-[11px]"
        >
          {baglaniyor ? "Bağlanıyor…" : "Google ile bağla"}
        </button>
      </div>

      {hata ? (
        <p className="mt-2 text-[10px] font-bold text-red-400" role="alert">
          {hata}
        </p>
      ) : null}
    </div>
  );
}

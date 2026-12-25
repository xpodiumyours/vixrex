"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  GOOGLE_ONE_CLICK_MERCHANT_SCOPES,
  resolveHesapBaglaGbpAction,
} from "@/lib/googleBusinessProfileSync";
import { guvenliDonusYolu } from "@/lib/guvenliDonus";

export default function HesapBaglaPage() {
  const router = useRouter();
  const [hata, setHata] = useState("");
  const [baglamaGerekliSlug, setBaglamaGerekliSlug] = useState("");
  const [baglamaGerekliNext, setBaglamaGerekliNext] = useState("");
  const [baglaniyor, setBaglaniyor] = useState(false);
  const [mevcutHesaplaGirisGoster, setMevcutHesaplaGirisGoster] = useState(false);
  const gbpSyncAttemptedRef = useRef(false);

  useEffect(() => {
    let iptal = false;

    async function tamamla() {
      const searchParams = new URLSearchParams(window.location.search);
      const slug = searchParams.get("slug")?.trim();
      const gbpMode = searchParams.get("gbp")?.trim() ?? "";
      const nextParam = searchParams.get("next")?.trim() ?? "";
      if (!slug) {
        setHata("Vitrin bilgisi eksik.");
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (iptal) return;
      if (!session || session.user.is_anonymous) {
        setBaglamaGerekliSlug(slug);
        setBaglamaGerekliNext(nextParam ? guvenliDonusYolu(nextParam) : "");
        return;
      }

      const yanit = await fetch("/api/account/link-store", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ slug }),
      });
      const sonuc = await yanit.json();
      if (iptal) return;
      if (!yanit.ok) {
        setHata(sonuc.hata || "Vitrin hesabına bağlanamadı.");
        return;
      }

      const gbpAction = resolveHesapBaglaGbpAction(
        gbpMode,
        Boolean(session.provider_token),
      );
      if (gbpAction.shouldSyncOnCallback && !gbpSyncAttemptedRef.current) {
        gbpSyncAttemptedRef.current = true;
        try {
          await fetch("/api/account/google-business-sync", {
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
        } catch (hata) {
          console.error("[hesap-bagla] google-business-sync basarisiz:", hata instanceof Error ? hata.message : String(hata));
        }
      }

      if (iptal) return;
      const guvenliHedef = nextParam ? guvenliDonusYolu(nextParam) : "";
      router.replace(
        guvenliHedef || `/v/${encodeURIComponent(slug)}?${gbpAction.redirectQuery}`,
      );
    }

    void tamamla();
    return () => {
      iptal = true;
    };
  }, [router]);

  async function googleIleBagla() {
    if (!baglamaGerekliSlug || baglaniyor) return;
    setHata("");
    setMevcutHesaplaGirisGoster(false);
    setBaglaniyor(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        const { error: anonHata } = await supabase.auth.signInAnonymously();
        if (anonHata) {
          setHata("Google hesabı bağlanamadı. Mevcut Google hesabınla giriş yaparak devam edebilirsin.");
          setMevcutHesaplaGirisGoster(true);
          setBaglaniyor(false);
          return;
        }
      }
      const hedefParametreler = new URLSearchParams({
        slug: baglamaGerekliSlug,
        gbp: "one_click",
      });
      if (baglamaGerekliNext) {
        hedefParametreler.set("next", baglamaGerekliNext);
      }
      const { error } = await supabase.auth.linkIdentity({
        provider: "google",
        options: {
          scopes: GOOGLE_ONE_CLICK_MERCHANT_SCOPES,
          queryParams: { include_granted_scopes: "true" },
          redirectTo: `${window.location.origin}/hesap-bagla?${hedefParametreler.toString()}`,
        },
      });
      if (error) {
        const mesaj = String(error.message ?? "").toLowerCase();
        const baskaHesabaBagli =
          mesaj.includes("already") || mesaj.includes("exists") || mesaj.includes("linked") || mesaj.includes("identity");
        setHata(
          baskaHesabaBagli
            ? "Bu Google hesabı zaten başka bir hesaba bağlı. Mevcut Google hesabınla giriş yaparak devam edebilirsin."
            : "Google hesabı bağlanamadı. Mevcut Google hesabınla giriş yaparak devam edebilirsin.",
        );
        setMevcutHesaplaGirisGoster(true);
        setBaglaniyor(false);
      }
    } catch {
      setHata("Google hesabı bağlanamadı. Mevcut Google hesabınla giriş yaparak devam edebilirsin.");
      setMevcutHesaplaGirisGoster(true);
      setBaglaniyor(false);
    }
  }

  const girisHedefi = baglamaGerekliSlug
    ? `/giris?next=${encodeURIComponent(
        baglamaGerekliNext || `/v/${encodeURIComponent(baglamaGerekliSlug)}?editor=1`,
      )}`
    : "/giris";

  return (
    <main className="grid min-h-screen place-items-center bg-[#071126] px-6 text-white">
      <div className="w-full max-w-md rounded-2xl border border-blue-400/30 bg-[#0d1b38] p-6 text-center">
        <p className="text-lg font-black">
          {baglamaGerekliSlug
            ? "Vitrinini Google hesabına bağla"
            : hata
              ? "Hesap bağlantısı tamamlanamadı"
              : "Vitrinin hesabına bağlanıyor…"}
        </p>
        {baglamaGerekliSlug ? (
          <>
            <p className="mt-3 text-sm leading-6 text-white/75">
              Mevcut vitrin taslağını kaybetmeden fatura okuma ve diğer akıllı araçları kullanmak için Google hesabını bağla.
            </p>
            {hata ? (
              <p className="mt-3 text-sm leading-6 text-red-300" role="alert">
                {hata}
              </p>
            ) : null}
            <button
              type="button"
              disabled={baglaniyor}
              onClick={() => void googleIleBagla()}
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-blue-500 px-5 py-3 font-bold text-white transition hover:bg-blue-400 disabled:opacity-60"
            >
              {baglaniyor ? "Google’a yönlendiriliyor…" : "Google ile Bağla ve Devam Et"}
            </button>
            {mevcutHesaplaGirisGoster ? (
              <Link
                href={girisHedefi}
                className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-blue-400/40 bg-[#12264d] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#193366]"
              >
                Mevcut Google Hesabınla Giriş Yap
              </Link>
            ) : null}
            <Link
              href={`/v/${encodeURIComponent(baglamaGerekliSlug)}?editor=1`}
              className="mt-3 inline-flex text-xs font-semibold text-white/70 hover:text-white"
            >
              Vitrini düzenlemeye dön
            </Link>
          </>
        ) : hata ? (
          <>
            <p className="mt-3 text-sm leading-6 text-white/70" role="alert">
              {hata}
            </p>
            <Link href="/" className="mt-5 inline-flex rounded-xl bg-blue-500 px-5 py-3 font-bold">
              Ana sayfaya dön
            </Link>
          </>
        ) : null}
      </div>
    </main>
  );
}

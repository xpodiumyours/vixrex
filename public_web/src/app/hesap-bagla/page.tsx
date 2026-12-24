"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { resolveHesapBaglaGbpAction } from "@/lib/googleBusinessProfileSync";

export default function HesapBaglaPage() {
  const router = useRouter();
  const [hata, setHata] = useState("");
  const gbpSyncAttemptedRef = useRef(false);

  useEffect(() => {
    let iptal = false;

    async function tamamla() {
      const searchParams = new URLSearchParams(window.location.search);
      const slug = searchParams.get("slug")?.trim();
      const gbpMode = searchParams.get("gbp")?.trim() ?? "";
      if (!slug) {
        setHata("Vitrin bilgisi eksik.");
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (iptal) return;
      if (!session || session.user.is_anonymous) {
        setHata("Google hesabı bağlanamadı. Lütfen vitrinden tekrar dene.");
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
        } catch (err) {
          console.warn(
            "[hesap-bagla] google-business-sync hatasi:",
            err instanceof Error ? err.message : String(err),
          );
        }
      }

      if (iptal) return;
      router.replace(`/v/${encodeURIComponent(slug)}?${gbpAction.redirectQuery}`);
    }

    void tamamla();
    return () => {
      iptal = true;
    };
  }, [router]);

  return (
    <main className="grid min-h-screen place-items-center bg-[#071126] px-6 text-white">
      <div className="w-full max-w-md rounded-2xl border border-blue-400/30 bg-[#0d1b38] p-6 text-center">
        <p className="text-lg font-black">
          {hata ? "Hesap bağlantısı tamamlanamadı" : "Vitrinin hesabına bağlanıyor…"}
        </p>
        {hata ? (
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

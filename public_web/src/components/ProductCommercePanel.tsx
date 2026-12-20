"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { ziyaretAnahtariniOkuyaUret } from "@/lib/vitrinZiyaretAnahtari";
import { addToVitrinCart, cartItemKey } from "@/lib/vitrinCart";
import { tutarYazisi } from "@/lib/productCardPresentation";
import { vitrinGorunum } from "@/lib/vitrinGorunum";
import { useRecaptcha } from "@/components/recaptcha/RecaptchaProvider";
import { TrackedWhatsAppLink } from "@/components/TrackedWhatsAppLink";

export function clampCartQuantity(
  current: number,
  stockQuantity: number | null | undefined,
): number {
  if (stockQuantity != null && stockQuantity > 0) {
    return Math.min(Math.max(1, current), stockQuantity);
  }
  return 1;
}

export function holdErrorMessage(raw: string): string {
  if (raw.includes("VARIANT_REQUIRED")) {
    return "Lütfen önce beden seçin.";
  }
  if (raw.includes("VARIANT_NOT_FOUND")) {
    return "Seçilen beden bulunamadı, lütfen tekrar seçin.";
  }
  if (raw.includes("STOCK_UNAVAILABLE")) {
    return "Bu ürün için yeterli stok kalmadı.";
  }
  if (raw.includes("DAILY_LIMIT_EXCEEDED")) {
    return "Günlük ayırtma sınırına ulaştın. Lütfen daha sonra tekrar dene.";
  }
  if (raw.includes("PRODUCT_NOT_FOUND")) {
    return "Ürün şu anda ayırtmaya kapalı.";
  }
  if (raw.includes("INVALID_HOLD_INPUT")) {
    return "Lütfen ad, telefon ve adet bilgilerini kontrol et.";
  }
  return raw || "Ayırtma talebi şu anda oluşturulamadı.";
}

type SocialComment = {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
  can_delete?: boolean;
};

type SocialState = {
  comment_count: number;
  comments: SocialComment[];
};

interface ProductCommercePanelProps {
  storeSlug: string;
  storeName?: string;
  productSlug: string;
  productName: string;
  imageUrl?: string | null;
  priceText?: string | null;
  priceAmount?: number | null;
  selectedVariantText?: string;
  selectedVariantId?: string | null;
  stockQuantity?: number | null;
  requiresVariantSelection?: boolean;
  variantSelectionPrompt?: string;
  onRequireVariantSelection?: () => void;
  cartEnabled?: boolean;
  cartDisabledReason?: string;
  enabled?: boolean;
  whatsappUrl?: string | null;
  whatsappLabel?: string;
  whatsappClassName?: string;
}

export default function ProductCommercePanel({
  storeSlug,
  storeName,
  productSlug,
  productName,
  imageUrl = null,
  priceText = null,
  priceAmount = null,
  selectedVariantText = "",
  selectedVariantId = null,
  stockQuantity = null,
  requiresVariantSelection = false,
  variantSelectionPrompt = "Lütfen beden seçin",
  onRequireVariantSelection,
  cartEnabled = true,
  cartDisabledReason = "",
  enabled = true,
  whatsappUrl = null,
  whatsappLabel = "WhatsApp’tan sor",
  whatsappClassName,
}: ProductCommercePanelProps) {
  const { executeRecaptcha, hazirla } = useRecaptcha();
  const [social, setSocial] = useState<SocialState>({
    comment_count: 0,
    comments: [],
  });
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [adet, setAdet] = useState(1);
  const [sepetTeyidi, setSepetTeyidi] = useState("");
  const [holdFormOpen, setHoldFormOpen] = useState(false);
  const [holdName, setHoldName] = useState("");
  const [holdPhone, setHoldPhone] = useState("");
  const [holdNotes, setHoldNotes] = useState("");
  const [holdBusy, setHoldBusy] = useState(false);
  const [holdError, setHoldError] = useState("");
  const [holdSuccess, setHoldSuccess] = useState<{ token: string; expiresAt: string } | null>(null);
  const [variantPromptShown, setVariantPromptShown] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const variantSyncKey = `${selectedVariantId ?? ""}:${stockQuantity ?? ""}`;
  const [prevVariantSyncKey, setPrevVariantSyncKey] = useState(variantSyncKey);
  if (prevVariantSyncKey !== variantSyncKey) {
    setPrevVariantSyncKey(variantSyncKey);
    setSepetTeyidi("");
    setHoldError("");
    setAdet((current) => clampCartQuantity(current, stockQuantity));
  }
  const activeVariantPrompt =
    requiresVariantSelection && variantPromptShown ? variantSelectionPrompt : "";

  useEffect(() => {
    if (!enabled) return;

    const key = ziyaretAnahtariniOkuyaUret();
    let active = true;
    async function load() {
      const { data, error } = await supabase.rpc("get_product_social_state", {
        p_store_slug: storeSlug,
        p_product_slug: productSlug,
        p_session_key: key,
      });
      if (!active || error || !data) return;
      const value = data as Partial<SocialState>;
      setSocial({
        comment_count: Number(value.comment_count) || 0,
        comments: Array.isArray(value.comments) ? (value.comments as SocialComment[]) : [],
      });
    }
    void load();
    return () => {
      active = false;
    };
  }, [enabled, productSlug, storeSlug]);

  if (!enabled) return null;

  async function submitComment() {
    const sessionKey = ziyaretAnahtariniOkuyaUret();
    const body = comment.trim();
    if (body.length < 3 || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session || session.user.is_anonymous) {
        setMessage("Yorum yazmak için Google ile giriş yapmalısın.");
        return;
      }

      const { data, error } = await supabase.rpc("create_product_comment", {
        p_store_slug: storeSlug,
        p_product_slug: productSlug,
        p_session_key: sessionKey,
        p_body: body,
      });
      if (error) throw error;
      const created = data as SocialComment;
      setSocial((current) => ({
        ...current,
        comment_count: current.comment_count + 1,
        comments: [created, ...current.comments].slice(0, 20),
      }));
      setComment("");
      setMessage("Yorumun yayınlandı.");
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error || "");
      if (detail.includes("COMMENT_RATE_LIMIT")) {
        setMessage("Çok kısa sürede fazla yorum gönderdin. Biraz sonra tekrar dene.");
      } else if (detail.includes("DUPLICATE_COMMENT")) {
        setMessage("Aynı yorumu kısa süre içinde tekrar gönderemezsin.");
      } else {
        setMessage("Yorum şu anda kaydedilemedi.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function deleteComment(commentId: string) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.rpc("delete_my_product_comment", {
        p_comment_id: commentId,
      });
      if (error) throw error;
      setSocial((current) => ({
        ...current,
        comment_count: Math.max(0, current.comment_count - 1),
        comments: current.comments.filter((item) => item.id !== commentId),
      }));
      setMessage("Yorumun silindi.");
    } catch {
      setMessage("Yorum silinemedi.");
    } finally {
      setBusy(false);
    }
  }

  const stokSinirinda = stockQuantity != null && adet >= stockQuantity;

  function ensureVariantSelected(): boolean {
    if (!requiresVariantSelection) return true;
    setHoldError("");
    setSepetTeyidi("");
    setVariantPromptShown(true);
    onRequireVariantSelection?.();
    return false;
  }

  async function addCart() {
    if (!ensureVariantSelected()) return;
    if (!cartEnabled || stockQuantity === 0) return;
    const variantKey = selectedVariantId?.trim() || selectedVariantText.trim() || "standart";
    const guncel = addToVitrinCart(storeSlug, {
      productSlug,
      productName,
      variantKey,
      variantText: selectedVariantText.trim(),
      priceText: String(priceText || "").trim(),
      priceAmount,
      imageUrl,
      maxQuantity: stockQuantity,
      quantity: adet,
    });
    const kalem = guncel.find(
      (item) => cartItemKey(item) === cartItemKey({ productSlug, variantKey }),
    );
    const toplamAdet = kalem?.quantity ?? adet;
    setMessage("");
    setSepetTeyidi(
      `${toplamAdet} adet ayırtma sepetinde${priceAmount != null ? ` · ${tutarYazisi(toplamAdet * priceAmount)}` : ""} — diğer ürünlerle birlikte 2 saatliğine rafta ayırtabilirsin`,
    );
  }

  function openHoldForm() {
    if (!ensureVariantSelected()) return;
    hazirla();
    setHoldError("");
    setHoldFormOpen((current) => !current);
  }

  async function submitHold(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ensureVariantSelected()) return;
    if (holdBusy || !cartEnabled || stockQuantity === 0) return;

    const customerName = holdName.trim();
    const customerPhone = holdPhone.trim();
    if (!customerName || !customerPhone) {
      setHoldError("Lütfen ad soyad ve telefon bilgilerini gir.");
      return;
    }
    if (adet < 1 || adet > 10) {
      setHoldError("Tek seferde en fazla 10 adet ayırtabilirsin.");
      return;
    }

    setHoldBusy(true);
    setHoldError("");
    try {
      const recaptchaToken = await executeRecaptcha("booking_create");
      if (!recaptchaToken) {
        setHoldError("Güvenlik doğrulaması tamamlanamadı. Lütfen tekrar dene.");
        return;
      }

      const variantKey = selectedVariantId?.trim() || selectedVariantText.trim() || null;
      const response = await fetch("/api/create-booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "product_hold",
          storeSlug,
          productSlug,
          customerName,
          customerPhone,
          customerNotes: holdNotes.trim(),
          variantKey,
          quantity: adet,
          recaptchaToken,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        data?: { token?: string; expires_at?: string };
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.data?.token) {
        setHoldError(holdErrorMessage(payload?.error?.message || ""));
        return;
      }

      setHoldSuccess({
        token: payload.data.token,
        expiresAt: payload.data.expires_at || "",
      });
      setHoldFormOpen(false);
    } catch {
      setHoldError("Bağlantı kurulamadı. Lütfen tekrar dene.");
    } finally {
      setHoldBusy(false);
    }
  }

  return (
    <section className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3" aria-label="Ürün etkileşimleri">
      {stockQuantity === 0 ? (
        <div className="mt-1">
          <button
            type="button"
            disabled
            className={`min-h-11 w-full rounded-xl px-4 py-2.5 text-sm font-extrabold ${vitrinGorunum.buton.devreDisi}`}
          >
            Tükendi
          </button>
          {whatsappUrl ? (
            <TrackedWhatsAppLink
              href={whatsappUrl}
              storeSlug={storeSlug}
              productSlug={productSlug}
              clickLocation="product_detail"
              onClick={(event) => {
                if (requiresVariantSelection) {
                  event.preventDefault();
                  ensureVariantSelected();
                }
              }}
              className={`mt-2 flex min-h-10 w-full items-center justify-center rounded-xl px-4 text-center text-xs font-extrabold ${whatsappClassName ?? vitrinGorunum.buton.whatsapp}`}
            >
              {whatsappLabel}
            </TrackedWhatsAppLink>
          ) : null}
        </div>
      ) : cartEnabled ? (
        <div className="mt-1">
          <div className="flex items-center gap-2">
            <div className="flex h-11 w-[120px] shrink-0 items-center justify-between rounded-xl border border-blue-500/40 bg-blue-500/10 px-1.5">
              <button
                type="button"
                onClick={() => setAdet((mevcut) => Math.max(1, mevcut - 1))}
                aria-label="Adedi azalt"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-lg font-black text-white transition active:scale-90"
              >
                −
              </button>
              <span aria-live="polite" className="min-w-6 text-center text-sm font-extrabold text-white">
                {adet}
              </span>
              <button
                type="button"
                onClick={() => setAdet((mevcut) => mevcut + 1)}
                disabled={stokSinirinda}
                aria-label={stokSinirinda ? "Stok sınırına ulaşıldı" : "Adedi artır"}
                title={
                  stokSinirinda && stockQuantity != null
                    ? `Stokta ${stockQuantity} adet var`
                    : undefined
                }
                className={`flex h-8 w-8 items-center justify-center rounded-lg text-lg font-black transition active:scale-90 ${
                  stokSinirinda ? "cursor-not-allowed text-white/25" : "text-white hover:bg-white/10"
                }`}
              >
                +
              </button>
            </div>
            <button
              type="button"
              onClick={openHoldForm}
              className={`min-h-11 min-w-0 flex-1 rounded-xl px-3 text-sm font-extrabold ${vitrinGorunum.buton.ana}`}
            >
              {priceAmount != null
                ? `Adıma Ayırt (2 Saat) · ${tutarYazisi(priceAmount * adet)}`
                : "Adıma Ayırt (2 Saat)"}
            </button>
          </div>
          {stokSinirinda && stockQuantity != null ? (
            <p className={`mt-1 text-center text-[11px] font-bold ${vitrinGorunum.durum.uyari}`}>
              Stok sınırı: en fazla {stockQuantity} adet
            </p>
          ) : null}
          <div className={`mt-2 grid gap-2 ${whatsappUrl ? "grid-cols-2" : "grid-cols-1"}`}>
            <button
              type="button"
              onClick={() => void addCart()}
              className={`min-h-10 w-full rounded-xl px-3 text-xs font-extrabold ${vitrinGorunum.buton.ikincil}`}
            >
              {priceAmount != null
                ? `Ayırtma sepetine ekle · ${tutarYazisi(priceAmount * adet)}`
                : "Ayırtma sepetine ekle"}
            </button>
            {whatsappUrl ? (
              <TrackedWhatsAppLink
                href={whatsappUrl}
                storeSlug={storeSlug}
                productSlug={productSlug}
                clickLocation="product_detail"
                onClick={(event) => {
                  if (requiresVariantSelection) {
                    event.preventDefault();
                    ensureVariantSelected();
                  }
                }}
                className={`flex min-h-10 w-full items-center justify-center rounded-xl px-3 text-center text-xs font-extrabold ${whatsappClassName ?? vitrinGorunum.buton.whatsapp}`}
              >
                {whatsappLabel}
              </TrackedWhatsAppLink>
            ) : null}
          </div>
          {activeVariantPrompt ? (
            <p role="alert" className="mt-2 text-center text-xs font-bold text-amber-300">
              {activeVariantPrompt}
            </p>
          ) : null}
          {sepetTeyidi ? (
            <p aria-live="polite" className={`mt-2 text-center text-xs font-bold ${vitrinGorunum.durum.teyit}`}>
              {sepetTeyidi}
            </p>
          ) : null}
          {holdFormOpen ? (
            <form
              onSubmit={(event) => void submitHold(event)}
              className="mt-3 space-y-2.5 rounded-xl border border-white/10 bg-slate-950/75 p-3"
            >
              <div className="text-xs font-extrabold text-white">2 saatliğine ürün ayırt ({adet} adet)</div>
              <input
                type="text"
                value={holdName}
                onChange={(event) => setHoldName(event.target.value)}
                placeholder="Ad Soyad"
                required
                className="min-h-10 w-full rounded-lg border border-white/10 bg-slate-950 px-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-blue-500/50"
              />
              <input
                type="tel"
                value={holdPhone}
                onChange={(event) => setHoldPhone(event.target.value)}
                placeholder="Telefon (05xx...)"
                required
                className="min-h-10 w-full rounded-lg border border-white/10 bg-slate-950 px-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-blue-500/50"
              />
              <input
                type="text"
                value={holdNotes}
                onChange={(event) => setHoldNotes(event.target.value)}
                placeholder="İsteğe bağlı not"
                maxLength={240}
                className="min-h-10 w-full rounded-lg border border-white/10 bg-slate-950 px-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-blue-500/50"
              />
              <p className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px] leading-relaxed text-white/75">
                <strong className="font-bold text-white/95">KVKK ve Mağaza Ziyaret Notu:</strong>{" "}
                Ad-soyad, telefon ve not bilgileriniz, veri sorumlusu{" "}
                <strong className="font-semibold text-white/95">{storeName?.trim() || "ilgili vitrin işletmesi"}</strong>{" "}
                adına ürünün 2 saat süreyle rafta ayrılması amacıyla KVKK m. 5/2-c kapsamında Vixrex (veri işleyen — Aksakal Ticaret) altyapısında işlenir; açık takvimde yayınlanmaz. Çevrim içi sipariş, ödeme veya kargo yoktur; satın alma yalnızca mağazada yüz yüze gerçekleşir.{" "}
                <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="font-bold text-sky-300 underline">
                  KVKK Aydınlatma Metni
                </Link>
              </p>
              {holdError ? (
                <p role="alert" className={`text-xs font-semibold ${vitrinGorunum.durum.uyari}`}>
                  {holdError}
                </p>
              ) : null}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={holdBusy}
                  className={`min-h-10 flex-1 rounded-lg px-3 text-xs font-extrabold disabled:opacity-55 ${vitrinGorunum.buton.ana}`}
                >
                  {holdBusy ? "Ayırtılıyor..." : "Ayırtmayı Onayla"}
                </button>
                <button
                  type="button"
                  onClick={() => setHoldFormOpen(false)}
                  className={`min-h-10 rounded-lg px-3 text-xs font-extrabold ${vitrinGorunum.buton.ikincil}`}
                >
                  Vazgeç
                </button>
              </div>
            </form>
          ) : null}
          {holdSuccess ? (
            <div
              role="status"
              className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200"
            >
              <p className="font-bold">Ürün 2 saatliğine adına ayrıldı.</p>
              <Link
                href={`/v/${storeSlug}/randevu/${holdSuccess.token}`}
                className="mt-1 inline-flex font-extrabold text-emerald-300 underline"
              >
                Rezervasyon takip bağlantısını aç
              </Link>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="mt-1">
          <button
            type="button"
            disabled
            className={`min-h-11 w-full rounded-xl px-4 py-2.5 text-sm font-extrabold ${vitrinGorunum.buton.devreDisi}`}
          >
            Adıma Ayırt (2 Saat)
          </button>
          {whatsappUrl ? (
            <TrackedWhatsAppLink
              href={whatsappUrl}
              storeSlug={storeSlug}
              productSlug={productSlug}
              clickLocation="product_detail"
              onClick={(event) => {
                if (requiresVariantSelection) {
                  event.preventDefault();
                  ensureVariantSelected();
                }
              }}
              className={`mt-2 flex min-h-10 w-full items-center justify-center rounded-xl px-4 text-center text-xs font-extrabold ${whatsappClassName ?? vitrinGorunum.buton.whatsapp}`}
            >
              {whatsappLabel}
            </TrackedWhatsAppLink>
          ) : null}
        </div>
      )}

      {!cartEnabled && cartDisabledReason ? (
        <p className="mt-2 text-xs font-semibold leading-5 text-amber-200/80">{cartDisabledReason}</p>
      ) : null}

      <div className="mt-4 border-t border-white/10 pt-3">
        <button
          type="button"
          onClick={() => setCommentsOpen((current) => !current)}
          className="flex w-full items-center justify-between gap-3 rounded-lg px-1 py-1.5 text-left"
          aria-expanded={commentsOpen}
          aria-controls="urun-yorumlar-paneli"
        >
          <span className="text-xs font-extrabold text-white/85">
            Yorumlar ({social.comment_count}) · {commentsOpen ? "Kapat" : "Yorum yaz / gör"}
          </span>
          <span className="text-[11px] font-bold text-white/45">{commentsOpen ? "▲" : "▼"}</span>
        </button>

        {commentsOpen ? (
          <div id="urun-yorumlar-paneli" className="mt-2">
            <div className="flex gap-2">
              <input
                value={comment}
                maxLength={500}
                onChange={(event) => setComment(event.target.value)}
                placeholder="Ürün hakkında yorum yaz"
                className="min-h-10 w-0 min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-950 px-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-blue-500/50"
              />
              <button
                type="button"
                onClick={() => void submitComment()}
                disabled={busy || comment.trim().length < 3}
                className="min-h-10 rounded-xl border border-blue-500/30 px-4 text-xs font-extrabold text-blue-200 disabled:opacity-45"
              >
                Gönder
              </button>
            </div>

            {message.includes("Google") ? (
              <Link
                href={`/giris?next=${encodeURIComponent(`/v/${storeSlug}/urun/${productSlug}`)}`}
                className="mt-2 inline-flex text-xs font-extrabold text-blue-300 underline"
              >
                Google ile giriş yap
              </Link>
            ) : null}

            {social.comments.length > 0 ? (
              <div className="mt-3 max-h-52 space-y-2 overflow-y-auto pr-1">
                {social.comments.map((item) => (
                  <article key={item.id} className="rounded-xl border border-white/8 bg-slate-950/55 px-3 py-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold text-white/55">{item.author_name}</div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-white/80">{item.body}</p>
                      </div>
                      {item.can_delete ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void deleteComment(item.id)}
                          className={`shrink-0 text-[10px] font-extrabold disabled:opacity-50 ${vitrinGorunum.baglanti.sessiz}`}
                        >
                          Sil
                        </button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs font-medium text-white/40">Henüz yorum yok.</p>
            )}
          </div>
        ) : null}
      </div>

      {message ? <p className="mt-3 text-xs font-semibold text-blue-200" role="status">{message}</p> : null}
    </section>
  );
}

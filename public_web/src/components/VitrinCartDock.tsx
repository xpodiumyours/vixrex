"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  VITRIN_CART_EVENT,
  buildWhatsappOrderUrl,
  cartTotalAmount,
  cartTotalQuantity,
  clearVitrinCart,
  readVitrinCart,
  removeFromVitrinCart,
  setVitrinCartQuantity,
  type VitrinCartItem,
} from "@/lib/vitrinCart";
import { tutarYazisi } from "@/lib/productCardPresentation";
import { vitrinGorunum } from "@/lib/vitrinGorunum";
import { useRecaptcha } from "@/components/recaptcha/RecaptchaProvider";
import { holdErrorMessage } from "@/components/ProductCommercePanel";

const odakHalkasi =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400";

interface BatchHoldRecord {
  productSlug: string;
  productName: string;
  variantText: string;
  quantity: number;
  token: string;
}

interface VitrinCartDockProps {
  storeSlug: string;
  storeName: string;
  whatsappBaseUrl?: string | null;
  trackingEnabled?: boolean;
}

export default function VitrinCartDock({
  storeSlug,
  storeName,
  whatsappBaseUrl = null,
  trackingEnabled = true,
}: VitrinCartDockProps) {
  const { executeRecaptcha, hazirla } = useRecaptcha();
  const [items, setItems] = useState<VitrinCartItem[]>([]);
  const [open, setOpen] = useState(false);
  const [holdName, setHoldName] = useState("");
  const [holdPhone, setHoldPhone] = useState("");
  const [holdNotes, setHoldNotes] = useState("");
  const [holdBusy, setHoldBusy] = useState(false);
  const [holdError, setHoldError] = useState("");
  const [completedHolds, setCompletedHolds] = useState<BatchHoldRecord[]>([]);
  const [whatsappNotifyUrl, setWhatsappNotifyUrl] = useState<string | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const kapat = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    if (!open) return;
    const sheet = sheetRef.current;
    if (!sheet) return;

    const odaklanabilirler = () =>
      Array.from(
        sheet.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.getClientRects().length > 0);

    const kapatDugmesi = sheet.querySelector<HTMLButtonElement>('button[aria-label="Ayırtma sepetini kapat"]');
    (kapatDugmesi ?? sheet).focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        kapat();
        return;
      }
      if (event.key !== "Tab") return;
      const liste = odaklanabilirler();
      if (liste.length === 0) {
        event.preventDefault();
        sheet.focus();
        return;
      }
      const ilk = liste[0];
      const son = liste[liste.length - 1];
      const aktif = document.activeElement as HTMLElement | null;
      if (!aktif || !sheet.contains(aktif)) {
        event.preventDefault();
        ilk.focus();
        return;
      }
      if (event.shiftKey && aktif === ilk) {
        event.preventDefault();
        son.focus();
      } else if (!event.shiftKey && aktif === son) {
        event.preventDefault();
        ilk.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, kapat]);

  useEffect(() => {
    if (!trackingEnabled) return;
    const refresh = () => setItems(readVitrinCart(storeSlug).items);
    refresh();
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ storeSlug?: string }>).detail;
      if (!detail?.storeSlug || detail.storeSlug === storeSlug) refresh();
    };
    window.addEventListener(VITRIN_CART_EVENT, listener);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(VITRIN_CART_EVENT, listener);
      window.removeEventListener("storage", refresh);
    };
  }, [storeSlug, trackingEnabled]);

  const totalQuantity = useMemo(() => cartTotalQuantity(items), [items]);
  const toplamTutar = useMemo(() => cartTotalAmount(items), [items]);
  if (!trackingEnabled || (items.length === 0 && completedHolds.length === 0)) return null;

  async function changeQuantity(item: VitrinCartItem, quantity: number) {
    const next = setVitrinCartQuantity(storeSlug, item.productSlug, item.variantKey, quantity);
    setItems(next);
  }

  async function remove(item: VitrinCartItem) {
    const next = removeFromVitrinCart(storeSlug, item.productSlug, item.variantKey);
    setItems(next);
  }

  async function submitBatchHold(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (holdBusy || items.length === 0) return;

    const customerName = holdName.trim();
    const customerPhone = holdPhone.trim();
    if (!customerName || !customerPhone) {
      setHoldError("Lütfen ad soyad ve telefon bilgilerini gir.");
      return;
    }
    if (items.length > 5) {
      setHoldError("Günlük ayırtma sınırı gereği tek seferde en fazla 5 farklı ürün rafta ayırtılabilir.");
      return;
    }
    if (items.some((item) => item.quantity < 1 || item.quantity > 10)) {
      setHoldError("Ürün başına en fazla 10 adet rafta ayırtabilirsin.");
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

      const snapshotItems = [...items];
      const response = await fetch("/api/create-booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "product_hold_batch",
          storeSlug,
          customerName,
          customerPhone,
          customerNotes: holdNotes.trim(),
          recaptchaToken,
          items: snapshotItems.map((item) => ({
            productSlug: item.productSlug,
            variantKey: item.variantKey === "standart" ? null : item.variantKey,
            quantity: item.quantity,
          })),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        data?: {
          holds?: Array<{ productSlug: string; variantKey: string | null; token: string }>;
          partialError?: string;
        };
        error?: { message?: string };
      } | null;

      const holds = payload?.data?.holds ?? [];
      if (!response.ok || holds.length === 0) {
        setHoldError(holdErrorMessage(payload?.error?.message || ""));
        return;
      }

      const eslesenKayitlar: BatchHoldRecord[] = holds.map((kayit, idx) => {
        const kaynak = snapshotItems[idx] ?? snapshotItems.find((s) => s.productSlug === kayit.productSlug);
        return {
          productSlug: kayit.productSlug,
          productName: kaynak?.productName || kayit.productSlug,
          variantText: kaynak?.variantText || "",
          quantity: kaynak?.quantity || 1,
          token: kayit.token,
        };
      });

      const wpUrl = buildWhatsappOrderUrl(
        whatsappBaseUrl,
        storeName,
        snapshotItems.slice(0, holds.length),
        holds[0]?.token,
      );
      setWhatsappNotifyUrl(wpUrl);
      setCompletedHolds(eslesenKayitlar);

      if (holds.length >= snapshotItems.length) {
        clearVitrinCart(storeSlug);
        setItems([]);
      } else {
        let kalan = snapshotItems;
        for (let i = 0; i < holds.length; i += 1) {
          const kalem = snapshotItems[i];
          if (kalem) {
            kalan = removeFromVitrinCart(storeSlug, kalem.productSlug, kalem.variantKey);
          }
        }
        setItems(kalan);
        if (payload?.data?.partialError) {
          setHoldError(holdErrorMessage(payload.data.partialError));
        }
      }
    } catch {
      setHoldError("Bağlantı kurulamadı. Lütfen tekrar dene.");
    } finally {
      setHoldBusy(false);
    }
  }

  return (
    <>
      {items.length > 0 ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => {
            hazirla();
            setHoldError("");
            setCompletedHolds([]);
            setOpen(true);
          }}
          className={`fixed bottom-5 right-4 z-[80] min-h-12 rounded-full border border-blue-400/35 bg-[#0B1730]/95 px-4 text-sm font-extrabold text-white shadow-2xl backdrop-blur ${odakHalkasi}`}
          aria-label={`Ayırtma sepetini aç, ${totalQuantity} ürün`}
        >
          Rafta Ayırt · {totalQuantity}
          {toplamTutar != null ? ` · ${tutarYazisi(toplamTutar)}` : ""}
        </button>
      ) : null}

      {open ? (
        <div className="fixed inset-0 z-[100] flex items-end bg-slate-950/75 backdrop-blur-sm sm:items-center sm:justify-center sm:p-5">
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sepet-basligi"
            tabIndex={-1}
            className={`max-h-[88vh] w-full overflow-y-auto rounded-t-[28px] ${vitrinGorunum.yuzey.panel} p-5 text-white shadow-2xl sm:max-w-xl sm:rounded-[28px]`}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 id="sepet-basligi" className="text-lg font-black">
                  Adıma Ayırtma Sepeti (2 Saat)
                </h2>
                <p className="mt-1 text-xs font-semibold text-white/55">
                  {items.length > 0
                    ? `${items.length} kalem (${totalQuantity} adet) · Mağazada yerinde incelemek için 2 saatliğine ayrılır`
                    : "Seçilen ürünler 2 saatliğine mağaza rafında adına ayrıldı"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (items.length === 0) setCompletedHolds([]);
                  kapat();
                }}
                className={`h-10 w-10 rounded-full border border-white/10 text-lg ${odakHalkasi}`}
                aria-label="Ayırtma sepetini kapat"
              >
                ×
              </button>
            </div>

            {items.length > 0 ? (
              <>
                <div className="mt-4 space-y-2.5">
                  {items.map((item) => (
                    <article
                      key={`${item.productSlug}-${item.variantKey}`}
                      className="rounded-2xl border border-white/10 bg-white/[0.03] p-3"
                    >
                      <div className="flex gap-3">
                        {item.imageUrl ? (
                          <Link
                            href={`/v/${storeSlug}/urun/${item.productSlug}`}
                            onClick={() => setOpen(false)}
                            aria-label={`${item.productName} ürün sayfasına git`}
                            className="shrink-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                          >
                            <Image
                              src={item.imageUrl}
                              alt=""
                              width={56}
                              height={56}
                              className="h-14 w-14 rounded-xl border border-white/10 bg-white object-contain"
                            />
                          </Link>
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/v/${storeSlug}/urun/${item.productSlug}`}
                            onClick={() => setOpen(false)}
                            className="inline-flex min-h-6 items-center rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                          >
                            <h3 className="text-sm font-extrabold">{item.productName}</h3>
                          </Link>
                          {item.variantText ? (
                            <p className="mt-0.5 text-xs font-semibold text-blue-200">{item.variantText}</p>
                          ) : null}
                          {item.priceText ? (
                            <p className={`mt-0.5 text-xs font-bold ${vitrinGorunum.metin.ikincil}`}>
                              {item.priceText}
                            </p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => void remove(item)}
                          className={`inline-flex min-h-6 items-center self-start text-xs font-bold ${vitrinGorunum.baglanti.sessiz} ${odakHalkasi}`}
                        >
                          Kaldır
                        </button>
                      </div>
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void changeQuantity(item, Math.max(1, item.quantity - 1))}
                          disabled={item.quantity <= 1}
                          className={`h-8 w-8 rounded-lg border border-blue-500/40 bg-blue-500/10 font-black disabled:cursor-not-allowed disabled:opacity-35 ${odakHalkasi}`}
                          aria-label="Adedi azalt"
                        >
                          −
                        </button>
                        <span className="min-w-8 text-center text-sm font-extrabold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => void changeQuantity(item, item.quantity + 1)}
                          disabled={
                            item.quantity >= 10 ||
                            (item.maxQuantity != null && item.quantity >= item.maxQuantity)
                          }
                          className={`h-8 w-8 rounded-lg border border-blue-500/40 bg-blue-500/10 font-black disabled:cursor-not-allowed disabled:opacity-35 ${odakHalkasi}`}
                          aria-label="Adedi artır"
                        >
                          +
                        </button>
                        {item.maxQuantity != null && item.quantity >= item.maxQuantity ? (
                          <span className="ml-2 text-[10px] font-semibold text-amber-200/80">
                            Stok sınırı: en fazla {item.maxQuantity} adet
                          </span>
                        ) : null}
                        {item.priceAmount != null && item.quantity > 1 ? (
                          <span className="ml-auto text-sm font-black text-white">
                            {tutarYazisi(item.priceAmount * item.quantity)}
                          </span>
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>

                <form
                  onSubmit={(event) => void submitBatchHold(event)}
                  className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-slate-950/75 p-3.5"
                >
                  <div className="text-xs font-extrabold text-white">
                    2 saatliğine rafta ayırt ({items.length} ürün · {totalQuantity} adet)
                  </div>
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
                    <strong className="font-semibold text-white/95">{storeName.trim() || "ilgili vitrin işletmesi"}</strong>{" "}
                    adına seçtiğiniz ürünlerin 2 saat süreyle rafta ayrılması amacıyla KVKK m. 5/2-c kapsamında Vixrex (veri işleyen — Aksakal Ticaret) altyapısında işlenir; açık takvimde yayınlanmaz. Çevrim içi sipariş, tahsilat veya kargo yoktur; satın alma yalnızca mağazada yüz yüze gerçekleşir.{" "}
                    <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="font-bold text-sky-300 underline">
                      KVKK Aydınlatma Metni
                    </Link>
                  </p>
                  {holdError ? (
                    <p role="alert" className={`text-xs font-semibold ${vitrinGorunum.durum.uyari}`}>
                      {holdError}
                    </p>
                  ) : null}
                  <button
                    type="submit"
                    disabled={holdBusy}
                    className={`min-h-12 w-full rounded-xl px-4 text-sm font-extrabold disabled:opacity-55 ${vitrinGorunum.buton.ana} ${odakHalkasi}`}
                  >
                    {holdBusy
                      ? "Rafta Ayırtılıyor..."
                      : toplamTutar != null
                        ? `Tümünü Rafta Ayırt (2 Saat) · ${tutarYazisi(toplamTutar)}`
                        : "Tümünü Rafta Ayırt (2 Saat)"}
                  </button>
                </form>
              </>
            ) : null}

            {completedHolds.length > 0 ? (
              <div
                role="status"
                className="mt-4 space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200"
              >
                <p className="font-bold">
                  {completedHolds.length} ürün 2 saatliğine mağaza rafında adına ayrıldı.
                </p>
                <ul className="space-y-1.5">
                  {completedHolds.map((kayit) => (
                    <li key={kayit.token} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-white/90">
                        {kayit.quantity}× {kayit.productName}
                        {kayit.variantText ? ` (${kayit.variantText})` : ""}
                      </span>
                      <Link
                        href={`/v/${storeSlug}/randevu/${kayit.token}`}
                        className="font-extrabold text-emerald-300 underline"
                      >
                        Takip bağlantısı →
                      </Link>
                    </li>
                  ))}
                </ul>
                {whatsappNotifyUrl ? (
                  <a
                    href={whatsappNotifyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`mt-2 flex min-h-10 w-full items-center justify-center rounded-xl px-4 text-xs font-extrabold ${vitrinGorunum.buton.whatsappDolu} ${odakHalkasi}`}
                  >
                    Mağazaya WhatsApp&apos;tan ziyaret bilgisi ilet
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

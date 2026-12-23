"use client";

import "./faturaAkis.css";
import Image from "next/image";
import Link from "next/link";
import { useState, useCallback, useMemo, useEffect, useRef, memo, type Dispatch, type SetStateAction } from "react";
import dynamic from "next/dynamic";
import BulkProductUpload from "./BulkProductUpload";
import { FaturaKartGorseli } from "./FaturaKartGorseli";
import { paraYaz, trFiyatSayiYaz } from "./faturaTezgahYardimcilari";

const InvoiceToProducts = dynamic(() => import("./InvoiceToProducts"), {
  ssr: false,
});
import { OwnerCategoryManager } from "./OwnerCategoryManager";
import { OwnerKatalogAsistani } from "./OwnerKatalogAsistani";
import { OwnerTopluDuzenle, type TopluAksiyon } from "./OwnerTopluDuzenle";
import { OwnerXmlYukle } from "./OwnerXmlYukle";
import {
  OwnerRichProductFields,
  createRichProductDraft,
  type RichProductDraft,
} from "./OwnerRichProductFields";
import {
  productQueueEnqueue,
  productQueueFlush,
  productQueueCount,
} from "@/lib/productQueue";
import {
  MAX_PRODUCT_IMAGES,
  MAX_PRODUCT_IMAGE_SOURCE_BYTES,
  MAX_PRODUCT_IMAGE_SOURCE_MEGABYTES,
  MIN_PRODUCT_IMAGES,
  MIN_PRODUCT_IMAGE_SOURCE_SHORT_EDGE,
  normalizeProductImageUrls,
} from "@/lib/productImagePolicy";
import { parseProductPriceNumber } from "@/lib/productPrice";
import { sahipFetch } from "@/lib/sahipIstegi";
import { fiyatUygula } from "@/lib/topluAlanGuncelle";
import { eksikZorunluAlanlar, eksikZorunluAlanMesaji } from "@/lib/productRequiredFields";
import { buildProductCardFacts } from "@/lib/productCardPresentation";
import { normalizeProductVariants } from "@/lib/productRichData";
import { faturaKanitTaslakSebebi } from "@/lib/richProductItem";

export interface OwnerProductCategory {
  id: string;
  name: string;
  product_template_key?: string | null;
}

export interface OwnerProduct {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price_text: string | null;
  price_amount?: number | null;
  currency?: string | null;
  image_urls: string[] | null;
  category_id: string | null;
  stock_status: string | null;
  stock_quantity?: number | null;
  brand?: string | null;
  barcode?: string | null;
  metadata?: unknown;
  variants?: unknown;
  product_categories?: { name?: string | null; product_template_key?: string | null } | null;
  old_price_amount?: number | null;
  badge_tag?: string | null;
  fulfillment_region?: string | null;
  is_active?: boolean | null;
  is_visible?: boolean | null;
  source_type?: string | null;
  fatura_kanit?: unknown;
}

interface OwnerProductManagerProps {
  storeSlug: string;
  products: OwnerProduct[];
  categories: OwnerProductCategory[];
  varsayilanUrunTipi?: string;
  storeName?: string | null;
  storePublished?: boolean;
  storeAddress?: string | null;
  storeDistrictName?: string | null;
  storeProvinceName?: string | null;
  storeGoogleBusinessLink?: string | null;
  alisFiyatlari?: Record<string, number>;
  onRefresh: () => Promise<void>;
  onClose?: () => void;
  initialEditProductId?: string | null;
}

const STOCK_OPTIONS = ["Mevcut", "Tükendi", "Son birkaç adet"] as const;

function responseError(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object" && "hata" in payload) {
    const message = (payload as { hata?: unknown }).hata;
    if (typeof message === "string" && message.trim()) return message;
  }
  return fallback;
}

function parseAmount(raw: string): number | null {
  return parseProductPriceNumber(raw);
}

function sameStringList(left: string[], right: string[]) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function urunBasliginiDuzelt(ham: string): string {
  const temiz = ham.trim().replace(/\s+/g, " ");
  if (!temiz) return temiz;
  return temiz
    .split(" ")
    .map((kelime) => {
      if (!kelime) return kelime;
      if (kelime.length === 1) return kelime.toUpperCase();
      return kelime[0].toUpperCase() + kelime.slice(1).toLowerCase();
    })
    .join(" ");
}

export function kartSatisFiyatiHazirla(
  ham: string,
  mevcutFiyat?: string | null,
): { gecerli: boolean; degisti: boolean; priceText: string | null } {
  const temiz = ham.trim();
  if (!temiz || temiz.includes("-")) {
    return { gecerli: false, degisti: false, priceText: null };
  }
  const tutar = parseProductPriceNumber(temiz);
  if (tutar === null || tutar <= 0) {
    return { gecerli: false, degisti: false, priceText: null };
  }
  const onceki = (mevcutFiyat ?? "").trim();
  return {
    gecerli: true,
    degisti: temiz !== onceki,
    priceText: temiz,
  };
}

export function kartStokAdimiHesapla(
  mevcutStok: number | null | undefined,
  delta: number,
): number {
  const taban =
    typeof mevcutStok === "number" && Number.isFinite(mevcutStok) && mevcutStok > 0
      ? Math.floor(mevcutStok)
      : 0;
  if (!Number.isFinite(delta)) return taban;
  return Math.max(0, Math.floor(taban + delta));
}

export const URUN_YAYINLANAMADI_MESAJI = "Ürün yayınlanamadı. Tekrar dene.";
export const URUN_TASLAK_KALDI_MESAJI = "Ürün taslak kaldı.";
export const URUN_VITRINDE_GORUNUYOR_MESAJI = "Ürün vitrinde görünüyor.";
export const YAYIN_KAYDI_ALINDI_MESAJI = "Yayın kaydı alındı. Tüketici görünümü doğrulanamadı.";

export function topluYayinSonucMesaji({
  basarili,
  basarisiz,
  ilkHataMesaji,
}: {
  basarili: number;
  basarisiz: number;
  ilkHataMesaji?: string | null;
}): string {
  if (basarili > 0 && basarisiz === 0) {
    return `${basarili} hazır taslak ürün yayınlandı.`;
  }
  if (basarili > 0) {
    return `${basarili} ürün yayınlandı, ${basarisiz} ürün yayınlanamadı${ilkHataMesaji ? `: ${ilkHataMesaji}` : "."}`;
  }
  return ilkHataMesaji || "Hazır taslaklar yayınlanamadı. Tekrar dene.";
}

export type KartAnaAksiyonu = "fatura-yayinla" | "duzenle" | "yayinda";
export type UrunDurumFiltresi = "tumu" | "yayinda" | "taslak" | "kontrol";

export function kartAnaAksiyonu(
  product: Pick<OwnerProduct, "is_visible" | "source_type">,
): KartAnaAksiyonu {
  if (product.is_visible !== false) return "yayinda";
  if (product.source_type === "invoice") return "fatura-yayinla";
  return "duzenle";
}

export function kartBedenDokumuCikar(
  variants: unknown,
): Array<{ id: string; etiket: string; adet: number | null }> {
  const varyantlar = normalizeProductVariants(variants);
  const satirlar: Array<{ id: string; etiket: string; adet: number | null }> = [];
  for (const varyant of varyantlar) {
    const etiket = String(varyant.options.size ?? varyant.options.beden ?? "").trim();
    if (!etiket) continue;
    const adet =
      typeof varyant.stockQuantity === "number" &&
      Number.isFinite(varyant.stockQuantity) &&
      varyant.stockQuantity >= 0
        ? Math.floor(varyant.stockQuantity)
        : null;
    satirlar.push({ id: varyant.id || etiket, etiket, adet });
  }
  if (satirlar.length < 2 && !satirlar.some((satir) => satir.adet !== null)) {
    return [];
  }
  return satirlar;
}

export function urunlereAlisKariUygula({
  products,
  alisFiyatlari,
  mevcutTaslaklar,
  karYuzdesi,
  seciliIdler,
}: {
  products: readonly OwnerProduct[];
  alisFiyatlari: Readonly<Record<string, number>>;
  mevcutTaslaklar: Readonly<Record<string, string>>;
  karYuzdesi: string | number;
  seciliIdler?: ReadonlySet<string>;
}): {
  guncellenenSayisi: number;
  yeniTaslaklar: Record<string, string>;
  hata: string | null;
} {
  const hamMetin = String(karYuzdesi ?? "").trim().replace(",", ".");
  if (!hamMetin) {
    return {
      guncellenenSayisi: 0,
      yeniTaslaklar: { ...mevcutTaslaklar },
      hata: "Geçerli bir kâr yüzdesi girin (0 veya daha büyük).",
    };
  }
  const oran = Number(hamMetin);
  if (!Number.isFinite(oran) || oran < 0) {
    return {
      guncellenenSayisi: 0,
      yeniTaslaklar: { ...mevcutTaslaklar },
      hata: "Geçerli bir kâr yüzdesi girin (0 veya daha büyük).",
    };
  }
  const seciliMod = Boolean(seciliIdler && seciliIdler.size > 0);
  const yeniTaslaklar: Record<string, string> = { ...mevcutTaslaklar };
  let guncellenenSayisi = 0;

  for (const urun of products) {
    if (urun.source_type !== "invoice") continue;
    if (urun.product_categories?.product_template_key === "service") continue;
    if (seciliMod) {
      if (!seciliIdler?.has(urun.id)) continue;
    } else {
      if (urun.is_visible !== false) continue;
      if (kartSatisFiyatiHazirla(urun.price_text ?? "", "").gecerli) continue;
    }
    const alis = alisFiyatlari[urun.id];
    if (typeof alis !== "number" || !Number.isFinite(alis) || alis <= 0) continue;
    const hesap = Math.round(alis * (1 + oran / 100) * 100) / 100;
    if (!Number.isFinite(hesap) || hesap <= 0) continue;
    yeniTaslaklar[urun.id] = trFiyatSayiYaz(hesap);
    guncellenenSayisi += 1;
  }

  return {
    guncellenenSayisi,
    yeniTaslaklar,
    hata: null,
  };
}

async function fetchCategoryTemplateKeys(
  storeSlug: string,
): Promise<Record<string, string> | null> {
  try {
    const response = await fetch(
      `/api/product-categories?slug=${encodeURIComponent(storeSlug)}`,
      { cache: "no-store" },
    );
    const payload = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(payload?.categories)) return null;
    const nextTemplateKeys: Record<string, string> = {};
    for (const category of payload.categories as OwnerProductCategory[]) {
      const id = String(category.id || "").trim();
      if (!id) continue;
      nextTemplateKeys[id] = category.product_template_key || "generic";
    }
    return nextTemplateKeys;
  } catch {
    return null;
  }
}

async function fetchOwnerPurchasePrices(
  storeSlug: string,
): Promise<Record<string, number> | null> {
  try {
    const response = await sahipFetch(
      `/api/products?slug=${encodeURIComponent(storeSlug)}&alisFiyatlari=1`,
      { cache: "no-store" },
    );
    const payload = await response.json().catch(() => null);
    if (
      !response.ok ||
      !payload ||
      typeof payload.alisFiyatlari !== "object" ||
      payload.alisFiyatlari === null
    ) {
      return null;
    }
    const sonuc: Record<string, number> = {};
    for (const [urunId, deger] of Object.entries(
      payload.alisFiyatlari as Record<string, unknown>,
    )) {
      const sayi = typeof deger === "number" ? deger : Number(deger);
      if (urunId.trim() && Number.isFinite(sayi) && sayi > 0) {
        sonuc[urunId.trim()] = sayi;
      }
    }
    return sonuc;
  } catch {
    return null;
  }
}

type EsnafUrunSatiriProps = {
  product: OwnerProduct;
  isService: boolean;
  faturaFizikselMi: boolean;
  secili: boolean;
  siralamaAcik: boolean;
  busy: boolean;
  secimModu: boolean;
  satirIslemde: boolean;
  taslakMi: boolean;
  anaAksiyon: KartAnaAksiyonu;
  urunAlisFiyati: number | null;
  fiyatDegeri: string;
  mevcutStok: number;
  karOrani: number | null;
  rozetMetni: string;
  rozetRenkSinifi: string;
  menuAcikMi: boolean;
  surukleniyorMu: boolean;
  suruklemeAktifMi: boolean;
  yayinlaniyorMu: boolean;
  setAcikMenuId: Dispatch<SetStateAction<string | null>>;
  setDeleting: Dispatch<SetStateAction<OwnerProduct | null>>;
  setDragId: Dispatch<SetStateAction<string | null>>;
  setFiyatTaslaklari: Dispatch<SetStateAction<Record<string, string>>>;
  kartFiyatKaydet: (product: OwnerProduct) => Promise<boolean>;
  kartStokGuncelle: (product: OwnerProduct, delta: number) => Promise<void>;
  kartOnaylaVeYayinla: (product: OwnerProduct) => Promise<void>;
  openEditProduct: (product: OwnerProduct) => void;
  faturayaDon: (product: OwnerProduct) => Promise<void>;
  urunCogalt: (urun: OwnerProduct) => Promise<void>;
  urunSecimiDegistir: (id: string) => void;
  urunTasiById: (targetId: string) => Promise<void>;
};

export const EsnafUrunSatiri = memo(function EsnafUrunSatiri(props: EsnafUrunSatiriProps) {
  const {
    product,
    isService,
    faturaFizikselMi,
    secili,
    siralamaAcik,
    busy,
    secimModu,
    satirIslemde,
    taslakMi,
    anaAksiyon,
    urunAlisFiyati,
    fiyatDegeri,
    mevcutStok,
    karOrani,
    rozetMetni,
    rozetRenkSinifi,
    menuAcikMi,
    surukleniyorMu,
    suruklemeAktifMi,
    yayinlaniyorMu,
    setAcikMenuId,
    setDeleting,
    setDragId,
    setFiyatTaslaklari,
    kartFiyatKaydet,
    kartStokGuncelle,
    kartOnaylaVeYayinla,
    openEditProduct,
    faturayaDon,
    urunCogalt,
    urunSecimiDegistir,
    urunTasiById,
  } = props;
  const gecerliGorseller = useMemo(() => normalizeProductImageUrls(product.image_urls), [product.image_urls]);
  const image = gecerliGorseller[0] ?? null;
  const taslakSebebi = faturaKanitTaslakSebebi(product.fatura_kanit);
  const cardFacts = useMemo(
    () =>
      !isService
        ? buildProductCardFacts({
            brand: product.brand,
            barcode: product.barcode,
            metadata: product.metadata,
            variants: product.variants,
            stockStatus: product.stock_status,
            stockQuantity: product.stock_quantity,
          })
        : null,
    [isService, product.brand, product.barcode, product.metadata, product.variants, product.stock_status, product.stock_quantity],
  );
  const bedenDokumu = useMemo(() => (!isService ? kartBedenDokumuCikar(product.variants) : []), [isService, product.variants]);
  const ustMetaYazisi = useMemo(() => {
    const markaAdi = (cardFacts?.marka || product.brand || "").trim();
    const kategoriAdi = (product.product_categories?.name || "").trim();
    return markaAdi && kategoriAdi && markaAdi.toLocaleLowerCase("tr-TR") !== kategoriAdi.toLocaleLowerCase("tr-TR")
      ? `${markaAdi} ? ${kategoriAdi}`
      : markaAdi || kategoriAdi || "Kategorisiz";
  }, [cardFacts?.marka, product.brand, product.product_categories?.name]);
  return (
              <article
                key={product.id}
                className={`fatura-kart owner-card relative overflow-hidden${!taslakMi ? " fatura-kart-onayli" : ""}${secimModu ? " cursor-pointer" : ""}${secili ? " ring-2 ring-[var(--owner-primary)]" : ""}${siralamaAcik ? " cursor-grab active:cursor-grabbing" : ""}${surukleniyorMu ? " opacity-50" : ""}`}
                onClick={secimModu ? () => urunSecimiDegistir(product.id) : undefined}
                draggable={siralamaAcik && !secili}
                onDragStart={(e) => {
                  const hedef = e.target as HTMLElement | null;
                  if (hedef && hedef.closest("input, button, a, select, textarea, [role='menu']")) {
                    e.preventDefault();
                    return;
                  }
                  e.dataTransfer.effectAllowed = "move";
                  setDragId(product.id);
                }}
                onDragEnd={() => setDragId(null)}
                onDragOver={(e) => {
                  if (suruklemeAktifMi && !surukleniyorMu) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragId(null);
                  if (suruklemeAktifMi && !surukleniyorMu) void urunTasiById(product.id);
                }}
              >
                <div className="flex h-full flex-col">
                  {secimModu ? (
                    <label className="flex cursor-pointer items-center gap-2 px-4 pt-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={secili}
                        onChange={() => urunSecimiDegistir(product.id)}
                        className="h-4 w-4 accent-[var(--owner-primary)]"
                        disabled={busy}
                      />
                      <span className="text-xs font-bold text-[var(--owner-text)]">Bu ürünü seç</span>
                    </label>
                  ) : null}

                  {image ? (
                    <div className="fatura-kart-medya relative aspect-[16/11] w-full overflow-hidden border-b border-[var(--owner-border)]/60 bg-[#0B1730]">
                      <FaturaKartGorseli
                        src={image}
                        images={gecerliGorseller}
                        alt={`${product.name} ürün görseli`}
                      />
                      {!secimModu ? (
                        <div className="fatura-kart-ust-katman pointer-events-none absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`rounded-full border px-2.5 py-[3px] text-[10px] font-bold uppercase tracking-[0.06em] backdrop-blur ${rozetRenkSinifi}`}>
                              {rozetMetni}
                            </span>
                            {product.badge_tag ? (
                              <span className="rounded-full border border-blue-400/40 bg-[#091226]/85 px-2.5 py-[3px] text-[10px] font-bold text-blue-300 backdrop-blur">
                                {product.badge_tag}
                              </span>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditProduct(product);
                            }}
                            className="fatura-kart-menu-btn pointer-events-auto rounded-lg border border-[var(--owner-border)] bg-[var(--owner-surface)]/95 px-2.5 py-1 text-xs font-semibold text-[var(--owner-text)] shadow-sm backdrop-blur transition hover:border-[var(--owner-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Düzenle
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="min-h-[72px] w-full border-b border-[var(--owner-border)]/60 bg-[var(--owner-bg-soft)] px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs text-[var(--owner-muted)]">
                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 opacity-80">
                              <rect x="3" y="4" width="18" height="16" rx="3" />
                              <circle cx="9" cy="10" r="1.6" />
                              <path d="M4 17l4.5-4.5 3.5 3.5 3-3L20 17" />
                            </svg>
                            <span>Fotoğraf bekliyor (Taslak)</span>
                          </div>
                          {!isService ? (
                            <p className="mt-1.5 text-[11px] leading-5 text-amber-300/90">
                              {taslakSebebi || "Üretici firmanın dijital kataloğu bulunamadığı için otomatik fotoğraf eklenmedi (müşterilere gizli). Düzenle düğmesinden telefonunuzla fotoğraf ekleyerek yayına alabilirsiniz."}
                            </p>
                          ) : null}
                        </div>
                        {!secimModu ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditProduct(product);
                            }}
                            className="shrink-0 rounded-lg border border-[var(--owner-border)] bg-[var(--owner-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--owner-text)] transition hover:border-[var(--owner-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Düzenle
                          </button>
                        ) : null}
                      </div>
                    </div>
                  )}

                  <div className="fatura-kart-govde flex flex-1 flex-col justify-between gap-3 p-4">
                  {!image && !secimModu && (taslakMi || product.badge_tag) ? (
                    <div className="flex flex-wrap gap-1.5">
                      {taslakMi ? (
                        <span className={`rounded-full border px-2.5 py-[3px] text-[10px] font-bold uppercase tracking-[0.06em] ${rozetRenkSinifi}`}>
                          {rozetMetni}
                        </span>
                      ) : null}
                      {product.badge_tag ? (
                        <span className="rounded-full border border-blue-400/40 bg-[#091226]/80 px-2.5 py-[3px] text-[10px] font-bold text-blue-300">
                          {product.badge_tag}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="min-w-0">
                    <h3 className="fatura-ad line-clamp-2 min-h-[40px] text-[15px] font-bold leading-[1.32] text-[var(--owner-text)]">{product.name}</h3>
                    <div className="fatura-kart-ust-meta mt-1 flex items-center justify-between gap-2 text-xs text-[var(--owner-muted)]">
                      <span className="min-w-0 truncate">{ustMetaYazisi}</span>
                      {!isService ? (
                        <span className="fatura-kart-adet-rozet shrink-0">{mevcutStok} adet</span>
                      ) : null}
                    </div>

                    {(cardFacts?.resmiKatalogRozeti || isService || product.old_price_amount != null || product.fulfillment_region) ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {cardFacts?.resmiKatalogRozeti ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            <svg className="h-2.5 w-2.5 shrink-0 text-emerald-400" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                              <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z" />
                            </svg>
                            <span>{cardFacts.resmiKatalogRozeti}</span>
                          </span>
                        ) : null}
                        {isService ? (
                          <span className="rounded-full border border-[var(--owner-border)] px-2 py-0.5 text-[10px] text-[var(--owner-text-alt)]">Hizmet</span>
                        ) : null}
                        {product.old_price_amount != null ? (
                          <span className="text-[11px] line-through tabular-nums text-[var(--owner-muted)]">
                            {product.old_price_amount.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL
                          </span>
                        ) : null}
                        {product.fulfillment_region ? (
                          <span className="text-[10px] text-[var(--owner-muted)]">• {product.fulfillment_region}</span>
                        ) : null}
                      </div>
                    ) : null}

                    {bedenDokumu.length > 0 ? (
                      <div className="fatura-beden-dokumu mt-2 flex flex-wrap gap-1.5" aria-label="Beden dağılımı">
                        {bedenDokumu.map((beden) => (
                          <span
                            key={`${product.id}-${beden.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold text-slate-200 tabular-nums"
                          >
                            <span>{beden.etiket}:</span>
                            {beden.adet !== null ? <span>{beden.adet} ad</span> : null}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  {!secimModu ? (
                    <div className="fatura-kart-alt flex flex-col gap-3">
                      <div className="h-px w-full bg-[#294D88]/55" />

                      <div
                        className="flex flex-col gap-2.5"
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <div className={faturaFizikselMi ? "fatura-fiyat-izgara grid grid-cols-2 gap-2.5" : "grid grid-cols-1"}>
                          {faturaFizikselMi ? (
                            <div className="fatura-alis-kutu rounded-xl border border-[var(--owner-border)]/70 bg-[var(--owner-bg-soft)] px-3 py-1.5">
                              <span className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--owner-muted)]">
                                Alış
                              </span>
                              <strong className="mt-1 block text-sm font-bold tabular-nums text-[var(--owner-text-alt)]">
                                {paraYaz(urunAlisFiyati)}
                              </strong>
                            </div>
                          ) : null}

                          <div className="fatura-fiyat min-w-0 rounded-xl border border-[var(--owner-border)] bg-[var(--owner-bg-soft)] px-3 py-1.5 transition-colors focus-within:border-[#147DFF]">
                            <label
                              htmlFor={`kart-fiyat-${product.id}`}
                              className="fatura-satis-etiket flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--owner-muted)]"
                            >
                              <span>Satış fiyatı</span>
                              {karOrani !== null ? (
                                <span
                                  className={`fatura-kar-rozet text-[10px] font-bold tabular-nums ${
                                    karOrani >= 0 ? "text-emerald-400" : "text-amber-300"
                                  }`}
                                >
                                  {karOrani >= 0 ? `+%${karOrani}` : `%${karOrani}`}
                                </span>
                              ) : null}
                            </label>
                            <div className="fatura-satis-giris-satir mt-1 flex min-w-0 items-center justify-between gap-1.5">
                              <input
                                id={`kart-fiyat-${product.id}`}
                                type="text"
                                inputMode="decimal"
                                value={fiyatDegeri}
                                placeholder="Fiyat gir"
                                disabled={busy || satirIslemde}
                                onChange={(e) => {
                                  const deger = e.target.value;
                                  setFiyatTaslaklari((onceki) => ({ ...onceki, [product.id]: deger }));
                                }}
                                onBlur={() => {
                                  void kartFiyatKaydet(product);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.currentTarget.blur();
                                  }
                                }}
                                className="w-full min-w-0 flex-1 bg-transparent text-[15px] font-bold leading-none tracking-[-0.02em] text-[var(--owner-text)] outline-none placeholder:text-xs placeholder:font-medium placeholder:text-[var(--owner-muted)]/70"
                              />
                              {!/(?:tl|₺)/i.test(fiyatDegeri) ? (
                                <span className="fatura-tl-birim shrink-0 text-xs font-bold text-[#57B7FF]">₺</span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {!isService ? (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--owner-border)]/70 bg-[var(--owner-bg-soft)] px-3 py-1">
                            <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--owner-muted)]">
                              Stok
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`${product.name} stoğu azalt`}
                                disabled={busy || satirIslemde || mevcutStok <= 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void kartStokGuncelle(product, -1);
                                }}
                                className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-lg border border-[var(--owner-border)] bg-transparent text-sm font-semibold text-[var(--owner-text-alt)] transition hover:border-[var(--owner-secondary)] disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                −
                              </button>
                              <span
                                aria-live="polite"
                                className="min-w-[28px] text-center text-[14px] font-bold tabular-nums text-[var(--owner-text)]"
                              >
                                {mevcutStok}
                              </span>
                              <button
                                type="button"
                                aria-label={`${product.name} stoğu artır`}
                                disabled={busy || satirIslemde}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void kartStokGuncelle(product, 1);
                                }}
                                className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-lg border border-[var(--owner-border)] bg-transparent text-sm font-semibold text-[var(--owner-text-alt)] transition hover:border-[var(--owner-secondary)] disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>

                      <div
                        className="relative flex items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        {anaAksiyon === "fatura-yayinla" ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void kartOnaylaVeYayinla(product);
                            }}
                            disabled={busy || satirIslemde || yayinlaniyorMu}
                            className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#147DFF] px-3 py-2 text-[13.5px] font-bold tracking-[0.01em] text-white shadow-sm transition hover:bg-[#147DFF]/90 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {yayinlaniyorMu ? "Yayınlanıyor…" : "Yayınla"}
                          </button>
                        ) : anaAksiyon === "duzenle" ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditProduct(product);
                            }}
                            disabled={busy || satirIslemde}
                            className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#147DFF] px-3 py-2 text-[13.5px] font-bold tracking-[0.01em] text-white shadow-sm transition hover:bg-[#147DFF]/90 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Düzenle ve Yayınla
                          </button>
                        ) : (
                          <div className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#10B981]/40 bg-[#10B981]/12 px-3 py-2 text-[12.5px] font-bold text-[#6EE7B7]">
                            ✓ Yayında
                          </div>
                        )}

                        <button
                          type="button"
                          aria-label={`${product.name} seçenekleri`}
                          aria-expanded={menuAcikMi}
                          aria-haspopup="menu"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            setAcikMenuId((onceki) => (onceki === product.id ? null : product.id));
                          }}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--owner-border)] bg-[var(--owner-bg-soft)] text-base font-bold text-[var(--owner-muted)] transition hover:border-[var(--owner-secondary)] hover:text-[var(--owner-text)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          ⋮
                        </button>

                        {menuAcikMi ? (
                          <div
                            role="menu"
                            aria-label={`${product.name} işlemleri`}
                            onClick={(e) => e.stopPropagation()}
                            className="absolute bottom-full right-0 z-20 mb-2 w-48 overflow-hidden rounded-xl border border-[var(--owner-border)] bg-[var(--owner-surface)] p-1 shadow-xl"
                          >
                            {product.source_type === "invoice" ? (
                              <button
                                type="button"
                                role="menuitem"
                                disabled={busy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setAcikMenuId(null);
                                  void faturayaDon(product);
                                }}
                                className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-[var(--owner-text-alt)] transition hover:bg-[var(--owner-surface-soft)]"
                              >
                                Fatura Detayı
                              </button>
                            ) : null}
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                setAcikMenuId(null);
                                openEditProduct(product);
                              }}
                              className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-[var(--owner-text-alt)] transition hover:bg-[var(--owner-surface-soft)]"
                            >
                              Başlık & Açıklama
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                setAcikMenuId(null);
                                void urunCogalt(product);
                              }}
                              className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-[var(--owner-text-alt)] transition hover:bg-[var(--owner-surface-soft)]"
                            >
                              Ürünü Çoğalt (Kopya)
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                setAcikMenuId(null);
                                setDeleting(product);
                              }}
                              className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-red-400 transition hover:bg-red-500/10"
                            >
                              Ürünü Sil
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                  </div>
                </div>
              </article>
  );
});

export function OwnerProductManager({
  storeSlug,
  products,
  categories,
  varsayilanUrunTipi = "generic",
  storeName,
  storePublished = true,
  storeAddress = null,
  storeDistrictName = null,
  storeProvinceName = null,
  storeGoogleBusinessLink = null,
  alisFiyatlari,
  onRefresh,
  onClose,
  initialEditProductId = null,
}: OwnerProductManagerProps) {
  const [editing, setEditing] = useState<OwnerProduct | "new" | null>(() => {
    if (!initialEditProductId) return null;
    return products.find((urun) => urun.id === initialEditProductId) ?? null;
  });
  const [deleting, setDeleting] = useState<OwnerProduct | null>(null);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [showInvoice, setShowInvoice] = useState(
    () =>
      editing === null &&
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("fatura") === "1",
  );

  useEffect(() => {
    const syncFatura = () => {
      setShowInvoice(new URLSearchParams(window.location.search).get("fatura") === "1");
    };
    const onFaturaEvent = (e: Event) => {
      const detay = (e as CustomEvent<{ fatura?: boolean }>).detail;
      if (typeof detay?.fatura === "boolean") setShowInvoice(detay.fatura);
      else syncFatura();
    };
    window.addEventListener("popstate", syncFatura);
    window.addEventListener("vixrex:fatura-modu", onFaturaEvent);
    return () => {
      window.removeEventListener("popstate", syncFatura);
      window.removeEventListener("vixrex:fatura-modu", onFaturaEvent);
    };
  }, []);
  const [faturaIslemKimligi, setFaturaIslemKimligi] = useState<string | null>(null);
  const [faturaOkuyucuHazir, setFaturaOkuyucuHazir] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [queuedCount, setQueuedCount] = useState(0);
  const [fetchedTemplateKeys, setFetchedTemplateKeys] = useState<Record<string, string>>({});
  const [secimModu, setSecimModu] = useState(false);
  const [seciliIdler, setSeciliIdler] = useState<Set<string>>(new Set());
  const [topluAcik, setTopluAcik] = useState(false);
  const [xmlAcik, setXmlAcik] = useState(false);
  const [kategoriAcik, setKategoriAcik] = useState(false);
  const resolvedCategories = useMemo(
    () => categories.map((category) => ({
      ...category,
      product_template_key:
        category.product_template_key || fetchedTemplateKeys[category.id] || "generic",
    })),
    [categories, fetchedTemplateKeys],
  );

  const faturaUrunuVar = useMemo(
    () => products.some((p) => p.source_type === "invoice"),
    [products],
  );

  useEffect(() => {
    let cancelled = false;
    const sor = async () => {
      try {
        const cevap = await fetch("/api/fatura-okuyucu-durumu", { cache: "no-store" });
        if (!cevap.ok) return;
        const govde = (await cevap.json()) as { hazir?: unknown };
        if (!cancelled) setFaturaOkuyucuHazir(govde.hazir === true);
      } catch {
      }
    };
    void sor();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const keys = await fetchCategoryTemplateKeys(storeSlug);
      if (!cancelled && keys) setFetchedTemplateKeys(keys);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);

  const setYuklenenAlisFiyatlariRef = useRef<Dispatch<SetStateAction<Record<string, number>>>>(() => {});
  const refreshAllRef = useRef<() => Promise<void>>(async () => {});
  const urunGuncelleBodyRef = useRef<(govde: Record<string, unknown>) => Promise<{ ok: boolean; hata: string }>>(async () => ({ ok: false, hata: "" }));
  const refreshAll = useCallback(async () => {
    await onRefresh();
    const [keys, alislar] = await Promise.all([
      fetchCategoryTemplateKeys(storeSlug),
      faturaUrunuVar ? fetchOwnerPurchasePrices(storeSlug) : Promise.resolve(null),
    ]);
    if (keys) setFetchedTemplateKeys(keys);
    if (alislar) setYuklenenAlisFiyatlariRef.current(alislar);
  }, [storeSlug, onRefresh, faturaUrunuVar]);

  useEffect(() => {
    const syncQueued = () => setQueuedCount(productQueueCount(storeSlug));
    syncQueued();
    const flush = async () => {
      const res = await productQueueFlush(async (op) => {
        try {
          let r: Response | null = null;
          if (op.type === "create") {
            r = await sahipFetch("/api/products", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: op.slug, ...op.payload }) });
          } else if (op.type === "update") {
            r = await sahipFetch("/api/products", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: op.slug, ...op.payload }) });
          } else if (op.type === "delete") {
            r = await sahipFetch("/api/products", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: op.slug, ...op.payload }) });
          } else if (op.type === "reorder") {
            r = await sahipFetch("/api/products/reorder", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: op.slug, ...op.payload }) });
          }
          if (!r) return false;
          if (r.ok) return true;
          if (r.status >= 400 && r.status < 500) return true;
          return false;
        } catch {
          return false;
        }
      }, storeSlug);
      if (res.flushed > 0) {
        await refreshAll();
        setSuccess(`${res.flushed} kuyruktaki ürün işlemi gönderildi.`);
      }
      syncQueued();
    };
    void flush();
    const onOnline = () => void flush();
    const onVisible = () => { if (typeof document !== "undefined" && document.visibilityState === "visible") void flush(); };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    const id = setInterval(syncQueued, 2000);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(id);
    };
  }, [storeSlug, refreshAll]);

  const categoriesWithCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      const cid = p.category_id;
      if (cid) map.set(cid, (map.get(cid) || 0) + 1);
    }
    return resolvedCategories.map((c) => ({ ...c, productCount: map.get(c.id) || 0 }));
  }, [resolvedCategories, products]);

  const [filterText, setFilterText] = useState("");
  const [durumFiltresi, setDurumFiltresi] = useState<UrunDurumFiltresi>("tumu");
  const [karOraniGirdisi, setKarOraniGirdisi] = useState("30");
  const [publishingIds, setPublishingIds] = useState<Set<string>>(new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [fiyatTaslaklari, setFiyatTaslaklari] = useState<Record<string, string>>({});
  const [stokTaslaklari, setStokTaslaklari] = useState<Record<string, number>>({});
  const [satirGuncellenenId, setSatirGuncellenenId] = useState<string | null>(null);
  const [acikMenuId, setAcikMenuId] = useState<string | null>(null);
  const [vitrinYenileniyor, setVitrinYenileniyor] = useState(false);
  const [vitrinTaslakHazir, setVitrinTaslakHazir] = useState(false);
  const [topluYayinSuruyor, setTopluYayinSuruyor] = useState(false);
  const [yuklenenAlisFiyatlari, setYuklenenAlisFiyatlari] = useState<Record<string, number>>({});
  const fiyatTaslaklariRef = useRef(fiyatTaslaklari);
  const stokTaslaklariRef = useRef(stokTaslaklari);
  const publishingIdsRef = useRef(publishingIds);
  const satirGuncellenenIdRef = useRef(satirGuncellenenId);

  const fiyatKayitIslemleriRef = useRef<Map<string, Promise<boolean>>>(new Map());
  const yayinKilidiSetRef = useRef<Set<string>>(new Set());
  const vitrinYenilemeKilidiRef = useRef(false);
  const dragIdRef = useRef<string | null>(null);
  const productsRef = useRef(products);
  const urunTasiRef = useRef<(fromIndex: number, toIndex: number) => Promise<void>>(async () => {});
  const kartFiyatKaydetRef = useRef<(product: OwnerProduct) => Promise<boolean>>(async () => true);
  const kartStokGuncelleRef = useRef<(product: OwnerProduct, delta: number) => Promise<void>>(async () => {}); 
  const urunYayinlaRef = useRef<(product: OwnerProduct) => Promise<string | null>>(async () => null);

  const birlesikAlisFiyatlari = useMemo(
    () => ({ ...yuklenenAlisFiyatlari, ...(alisFiyatlari ?? {}) }),
    [yuklenenAlisFiyatlari, alisFiyatlari],
  );

  useEffect(() => {
    if (!storeSlug || !faturaUrunuVar) return;
    let cancelled = false;
    const load = async () => {
      const alislar = await fetchOwnerPurchasePrices(storeSlug);
      if (!cancelled && alislar) setYuklenenAlisFiyatlari(alislar);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [storeSlug, faturaUrunuVar]);

  useEffect(() => {
    if (!acikMenuId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAcikMenuId(null);
    };
    const onClick = () => setAcikMenuId(null);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("click", onClick);
    };
  }, [acikMenuId]);

  const urunKontrolGerekliMi = useCallback(
    (p: OwnerProduct): boolean => {
      if (p.is_visible !== false) return false;
      const hizmetSablonu = p.product_categories?.product_template_key === "service";
      const gorselVar = (p.image_urls ?? []).some((u) => typeof u === "string" && u.trim().length > 0);
      if (!gorselVar && !hizmetSablonu) return true;
      const fiyatKaynak = Object.hasOwn(fiyatTaslaklari, p.id) ? fiyatTaslaklari[p.id] : (p.price_text ?? "");
      return !kartSatisFiyatiHazirla(fiyatKaynak, p.price_text ?? "").gecerli;
    },
    [fiyatTaslaklari],
  );

  const filteredProducts = useMemo(() => {
    const trKatla = (s: string) =>
      s
        .trim()
        .replace(/İ/g, "i")
        .replace(/I/g, "ı")
        .toLocaleLowerCase("tr-TR");
    const asciiKatla = (s: string) =>
      trKatla(s)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/ı/g, "i")
        .replace(/ğ/g, "g")
        .replace(/ü/g, "u")
        .replace(/ş/g, "s")
        .replace(/ö/g, "o")
        .replace(/ç/g, "c");
    const q = trKatla(filterText);
    const qAscii = asciiKatla(filterText);
    return products.filter((p) => {
      if (durumFiltresi === "yayinda" && p.is_visible === false) return false;
      if (durumFiltresi === "taslak" && p.is_visible !== false) return false;
      if (durumFiltresi === "kontrol" && !urunKontrolGerekliMi(p)) return false;
      if (!q) return true;
      return (
        [
          p.name,
          p.description || "",
          p.price_text || "",
          p.badge_tag || "",
          p.brand || "",
          p.product_categories?.name || "",
        ].some(
          (alan) => trKatla(alan).includes(q) || (qAscii.length > 0 && asciiKatla(alan).includes(qAscii)),
        )
      );
    });
  }, [products, filterText, durumFiltresi, urunKontrolGerekliMi]);

  const gorselsizTaslakMi = useCallback(
    (urun: OwnerProduct) =>
      urun.is_visible === false &&
      urun.product_categories?.product_template_key !== "service" &&
      normalizeProductImageUrls(urun.image_urls).length === 0,
    [],
  );

  const taslakBolumuUrunleri = useMemo(
    () => (durumFiltresi === "tumu" ? filteredProducts.filter(gorselsizTaslakMi) : []),
    [filteredProducts, durumFiltresi, gorselsizTaslakMi],
  );

  const anaIzgaraUrunleri = useMemo(
    () =>
      taslakBolumuUrunleri.length > 0
        ? filteredProducts.filter((urun) => !gorselsizTaslakMi(urun))
        : filteredProducts,
    [filteredProducts, taslakBolumuUrunleri, gorselsizTaslakMi],
  );

  const urunBolumleri = [
    ...(anaIzgaraUrunleri.length > 0 ? [{ taslak: false, urunler: anaIzgaraUrunleri }] : []),
    ...(taslakBolumuUrunleri.length > 0 ? [{ taslak: true, urunler: taslakBolumuUrunleri }] : []),
  ];

  const faturayaDon = useCallback(async (product: OwnerProduct) => {
    setError("");
    setSuccess("");
    try {
      const cevap = await sahipFetch(
        `/api/fatura-islem?slug=${encodeURIComponent(storeSlug)}&urunId=${encodeURIComponent(product.id)}`,
      );
      const govde = await cevap.json().catch(() => null);
      if (!cevap.ok || typeof govde?.islemKimligi !== "string") {
        setError(responseError(govde, "Bu ürün bir faturadan gelmedi."));
        return;
      }
      setFaturaIslemKimligi(govde.islemKimligi);
      setShowBulkUpload(false);
      setEditing(null);
      setShowInvoice(true);
    } catch {
      setError("Fatura açılamadı. Tekrar dene.");
    }
  }, [storeSlug]);

  const openEditProduct = useCallback((product: OwnerProduct) => {
    setError("");
    setSuccess("");
    setEditing(product);
  }, []);

  function secimModunuDegistir() {
    setSecimModu((onceki) => !onceki);
    setSeciliIdler(new Set());
    setTopluAcik(false);
  }

  const urunSecimiDegistir = useCallback((id: string) => {
    setSeciliIdler((onceki) => {
      const sonraki = new Set(onceki);
      if (sonraki.has(id)) sonraki.delete(id);
      else sonraki.add(id);
      return sonraki;
    });
  }, []);

  const urunGuncelleBody = useCallback(async (govde: Record<string, unknown>): Promise<{ ok: boolean; hata: string }> => {
    try {
      const cevap = await sahipFetch("/api/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: storeSlug, ...govde }),
      });
      const cevapGovde = await cevap.json().catch(() => null);
      if (cevap.ok) return { ok: true, hata: "" };
      return { ok: false, hata: responseError(cevapGovde, "Ürün güncellenemedi.") };
    } catch {
      return { ok: false, hata: "Bağlantı kurulamadı." };
    }
  }, [storeSlug]);

  async function topluUygula(aksiyon: TopluAksiyon) {
    const secili = products.filter((urun) => seciliIdler.has(urun.id));
    if (secili.length === 0) return;
    setBusy(true);
    setError("");
    setSuccess("");
    let atlananFiyat = 0;
    let beklenen = secili.length;
    let basarili = 0;
    let ilkHata = "";
    try {
      if (aksiyon.tip === "fiyat") {
        const fiyatSonuc = fiyatUygula(
          secili.map((urun) => ({ id: urun.id, priceText: urun.price_text ?? "" })),
          aksiyon.mod,
          aksiyon.deger,
        );
        atlananFiyat = fiyatSonuc.atlanan.length;
        beklenen = fiyatSonuc.guncellenen.length;
        for (const guncel of fiyatSonuc.guncellenen) {
          const sonuc = await urunGuncelleBody({ productId: guncel.id, priceText: guncel.priceText });
          if (sonuc.ok) basarili++;
          else if (!ilkHata) ilkHata = sonuc.hata;
        }
      } else if (aksiyon.tip === "stok") {
        for (const urun of secili) {
          const sonuc = await urunGuncelleBody({ productId: urun.id, stockStatus: aksiyon.deger });
          if (sonuc.ok) basarili++;
          else if (!ilkHata) ilkHata = sonuc.hata;
        }
      } else {
        for (const urun of secili) {
          const sonuc = await urunGuncelleBody({ productId: urun.id, categoryId: aksiyon.kategoriId });
          if (sonuc.ok) basarili++;
          else if (!ilkHata) ilkHata = sonuc.hata;
        }
      }
      await refreshAll();
      if (basarili === 0) {
        setError(ilkHata || "Ürünler kaydedilemedi.");
        return;
      }
      const atlamaNotu = atlananFiyat > 0 ? ` ${atlananFiyat} ürünün fiyatı sayı olarak okunamadığı için atlandı.` : "";
      const eksikNotu = basarili < beklenen ? ` ${beklenen - basarili} ürün güncellenemedi.` : "";
      setSuccess(`Seçili ürünler güncellendi.${atlamaNotu}${eksikNotu}`);
      setSecimModu(false);
      setSeciliIdler(new Set());
    } finally {
      setBusy(false);
    }
  }

  async function baslikOnerileriniUygula() {
    if (products.length === 0) {
      setSuccess("Önce ürün ekleyin, sonra başlık önerilerini uygulayın.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    let iyilestirilen = 0;
    let ilkHata = "";
    try {
      for (const urun of products) {
        const sonraki = urunBasliginiDuzelt(urun.name);
        if (sonraki === urun.name) continue;
        const sonuc = await urunGuncelleBody({ productId: urun.id, name: sonraki });
        if (sonuc.ok) iyilestirilen++;
        else if (!ilkHata) ilkHata = sonuc.hata;
      }
      await refreshAll();
      if (iyilestirilen > 0) setSuccess(`${iyilestirilen} ürün başlığı iyileştirildi.`);
      else if (ilkHata) setError(ilkHata);
      else setSuccess("Ürün başlıkları zaten düzenli görünüyor.");
    } finally {
      setBusy(false);
    }
  }

  async function vitrinUrunlereGoreYenile() {
    if (vitrinYenilemeKilidiRef.current) return;
    vitrinYenilemeKilidiRef.current = true;
    setVitrinYenileniyor(true);
    setError("");
    setSuccess("");
    try {
      const cevap = await sahipFetch("/api/owner-seo-refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: storeSlug }),
      });
      const govde = await cevap.json().catch(() => null);
      if (!cevap.ok) {
        setError(responseError(govde, "Vitrin yenilenemedi. Lütfen tekrar dene."));
        setVitrinTaslakHazir(false);
        return;
      }
      await refreshAll();
      setVitrinTaslakHazir(true);
    } catch {
      setError("Vitrin yenilenemedi. Lütfen tekrar dene.");
      setVitrinTaslakHazir(false);
    } finally {
      vitrinYenilemeKilidiRef.current = false;
      setVitrinYenileniyor(false);
    }
  }

  const urunCogalt = useCallback(async (urun: OwnerProduct) => {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const cevap = await sahipFetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: storeSlug,
          name: `${urun.name} (Kopya)`,
          description: urun.description ?? "",
          priceText: urun.price_text ?? "",
          imageUrls: urun.image_urls ?? [],
          categoryId: urun.category_id ?? "",
          stockStatus: urun.stock_status || "Mevcut",
          stockQuantity: urun.stock_quantity ?? null,
          oldPriceAmount: urun.old_price_amount ?? null,
          badgeTag: urun.badge_tag ?? null,
          fulfillmentRegion: urun.fulfillment_region ?? null,
          brand: urun.brand ?? null,
          barcode: urun.barcode ?? null,
          ...(urun.metadata ? { metadata: urun.metadata } : {}),
          ...(urun.variants ? { variants: urun.variants } : {}),
        }),
      });
      const cevapGovde = await cevap.json().catch(() => null);
      if (!cevap.ok) throw new Error(responseError(cevapGovde, "Ürün kopyalanamadı."));
      await refreshAll();
      setSuccess("Ürün kopyalandı.");
    } catch (kopyaHata) {
      setError(kopyaHata instanceof Error && kopyaHata.message ? kopyaHata.message : "Ürün kopyalanamadı.");
    } finally {
      setBusy(false);
    }
  }, [refreshAll, storeSlug]);

  const kartFiyatKaydet = useCallback(async (product: OwnerProduct): Promise<boolean> => {
    const devamEden = fiyatKayitIslemleriRef.current.get(product.id);
    if (devamEden) return devamEden;
    if (yayinKilidiSetRef.current.has(product.id) || publishingIdsRef.current.has(product.id)) return false;
    if (satirGuncellenenIdRef.current === product.id) return false;
    const fiyatTaslaklariSimdiki = fiyatTaslaklariRef.current;
    if (!Object.hasOwn(fiyatTaslaklariSimdiki, product.id)) return true;
    const taslak = fiyatTaslaklariSimdiki[product.id];
    const sonuc = kartSatisFiyatiHazirla(taslak, product.price_text);
    if (!sonuc.gecerli) {
      setFiyatTaslaklari((onceki) => {
        const sonraki = { ...onceki };
        delete sonraki[product.id];
        return sonraki;
      });
      if (taslak.trim() !== "") {
        setError("Ge?erli bir sat?? fiyat? girin (0'dan b?y?k olmal?).");
      }
      return false;
    }
    if (!sonuc.degisti || !sonuc.priceText) {
      setFiyatTaslaklari((onceki) => {
        const sonraki = { ...onceki };
        delete sonraki[product.id];
        return sonraki;
      });
      return true;
    }
    const islem = (async () => {
      setSatirGuncellenenId(product.id);
      setError("");
      setSuccess("");
      try {
        const yanit = await urunGuncelleBodyRef.current({ productId: product.id, priceText: sonuc.priceText });
        if (!yanit.ok) {
          setError(yanit.hata);
          return false;
        }
        await refreshAllRef.current();
        setFiyatTaslaklari((onceki) => {
          const sonraki = { ...onceki };
          delete sonraki[product.id];
          return sonraki;
        });
        setSuccess("Sat?? fiyat? g?ncellendi.");
        return true;
      } finally {
        fiyatKayitIslemleriRef.current.delete(product.id);
        setSatirGuncellenenId(null);
      }
    })();
    fiyatKayitIslemleriRef.current.set(product.id, islem);
    return islem;
  }, []);

  const kartStokGuncelle = useCallback(async (product: OwnerProduct, delta: number) => {
    const stokTaslaklariSimdiki = stokTaslaklariRef.current;
    const mevcut = Object.hasOwn(stokTaslaklariSimdiki, product.id)
      ? stokTaslaklariSimdiki[product.id]
      : kartStokAdimiHesapla(product.stock_quantity, 0);
    const sonraki = kartStokAdimiHesapla(mevcut, delta);
    if (sonraki === mevcut && product.stock_quantity === sonraki) return;
    setStokTaslaklari((onceki) => ({ ...onceki, [product.id]: sonraki }));
    setSatirGuncellenenId(product.id);
    setError("");
    setSuccess("");
    try {
      const yanit = await urunGuncelleBodyRef.current({ productId: product.id, stockQuantity: sonraki });
      if (!yanit.ok) {
        setStokTaslaklari((onceki) => {
          const kopya = { ...onceki };
          delete kopya[product.id];
          return kopya;
        });
        setError(yanit.hata);
        return;
      }
      await refreshAllRef.current();
      setStokTaslaklari((onceki) => {
        const kopya = { ...onceki };
        delete kopya[product.id];
        return kopya;
      });
    } finally {
      setSatirGuncellenenId(null);
    }
  }, []);

  const kartOnaylaVeYayinla = useCallback(async (product: OwnerProduct) => {
    if (yayinKilidiSetRef.current.has(product.id) || publishingIdsRef.current.has(product.id)) return;
    const fiyatTamam = await kartFiyatKaydetRef.current(product);
    if (!fiyatTamam) return;
    await urunYayinlaRef.current(product);
  }, []);

  async function saveProduct(form: ProductFormValue) {
    setBusy(true);
    setError("");
    setSuccess("");

    const isNew = editing === "new";
    const stockQuantity = form.rich.stockQuantity.trim()
      ? Number.parseInt(form.rich.stockQuantity, 10)
      : null;
    const body = {
      slug: storeSlug,
      name: form.name,
      description: form.description,
      priceText: form.priceText,
      imageUrls: form.imageUrls,
      categoryId: form.categoryId,
      stockStatus: form.stockStatus,
      stockQuantity: Number.isInteger(stockQuantity) && (stockQuantity ?? -1) >= 0 ? stockQuantity : null,
      oldPriceAmount: form.oldPriceAmount,
      badgeTag: form.badgeTag,
      fulfillmentRegion: form.fulfillmentRegion,
      brand: form.rich.brand.trim() || null,
      barcode: form.rich.barcode.trim() || null,
      metadata: form.rich.metadata,
      variants: form.rich.variants,
      ...(!isNew && editing ? { productId: editing.id } : {}),
    };

    try {
      const response = await sahipFetch("/api/products", {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(responseError(payload, isNew ? "Ürün oluşturulamadı." : "Ürün güncellenemedi."));
      }

      await refreshAll();
      setEditing(null);
      const taslak = Boolean(payload && typeof payload === "object" && (payload as { taslak?: unknown }).taslak);
      const eksikFotografSayisi =
        payload && typeof payload === "object" && typeof (payload as { eksikFotografSayisi?: unknown }).eksikFotografSayisi === "number"
          ? (payload as { eksikFotografSayisi: number }).eksikFotografSayisi
          : 0;
      if (isNew) {
        setSuccess(
          taslak
            ? `Ürün taslak olarak kaydedildi — ${eksikFotografSayisi} fotoğraf eksik, tamamlanana kadar vitrinde görünmeyecek.`
            : "Ürün kaydedildi.",
        );
      } else {
        setSuccess(
          taslak
            ? `Ürün güncellendi — ${eksikFotografSayisi} fotoğraf eksik, profesyonel görünüm için tamamla.`
            : "Ürün güncellendi.",
        );
      }
    } catch (saveError) {
      const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
      const isNetworkError = saveError instanceof TypeError && String(saveError.message).includes("fetch");
      if (isOffline || isNetworkError) {
        productQueueEnqueue({ slug: storeSlug, type: isNew ? "create" : "update", payload: body });
        setQueuedCount(productQueueCount(storeSlug));
        setError("Bağlantı yok — ürün kuyruğa alındı, bağlantı gelince otomatik gönderilecek.");
      } else {
        setError(saveError instanceof Error ? saveError.message : "Ürün kaydedilemedi.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function deleteProduct() {
    if (!deleting) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await sahipFetch("/api/products", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: storeSlug, productId: deleting.id }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(responseError(payload, "Ürün silinemedi. Lütfen tekrar dene."));
      await refreshAll();
      setDeleting(null);
      setSuccess("Ürün kalıcı olarak silindi.");
    } catch (deleteError) {
      const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
      const isNetworkError = deleteError instanceof TypeError && String(deleteError.message).includes("fetch");
      if (isOffline || isNetworkError) {
        productQueueEnqueue({ slug: storeSlug, type: "delete", payload: { productId: deleting!.id } });
        setQueuedCount(productQueueCount(storeSlug));
        setError("Bağlantı yok — silme kuyruğa alındı.");
      } else {
        setError(deleteError instanceof Error ? deleteError.message : "Ürün silinemedi.");
      }
    } finally {
      setBusy(false);
    }
  }

  // Sıralama APK ile aynı etkileşimle: sürükleyip bırak. ↑↓ butonları
  // kaldırıldı (2026-10-04 Casper kararı — iki platformda da sürükleme).
  const urunTasi = useCallback(async (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= products.length) return;
    const reordered = [...products];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    const newIds = reordered.map((p) => p.id);
    try {
      const response = await sahipFetch("/api/products/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: storeSlug, productIds: newIds }),
      });
      if (!response.ok) throw new Error("Sıralama güncellenemedi.");
      await refreshAll();
    } catch (err) {
      const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
      const isNetworkError = err instanceof TypeError && String(err.message).includes("fetch");
      if (isOffline || isNetworkError) {
        productQueueEnqueue({ slug: storeSlug, type: "reorder", payload: { productIds: newIds } });
        setQueuedCount(productQueueCount(storeSlug));
        setError("Bağlantı yok — sıralama kuyruğa alındı.");
      } else {
        setError(err instanceof Error ? err.message : "Sıralama güncellenemedi.");
      }
      await refreshAll();
    }
  }, [products, storeSlug, refreshAll]);

  const urunTasiById = useCallback(async (targetId: string) => {
    const fromId = dragIdRef.current;
    if (!fromId) return;
    const fromIndex = productsRef.current.findIndex((p) => p.id === fromId);
    const toIndex = productsRef.current.findIndex((p) => p.id === targetId);
    if (fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex) await urunTasiRef.current(fromIndex, toIndex);
  }, []);

  // APK'deki menüdeki "Yayınla" ile AYNI kapı: /api/fatura-yayinla sunucuda
  // kartı yeniden okur, kapılar kapalıysa ürün taslak kalır.
  async function urunYayinla(product: OwnerProduct): Promise<string | null> {
    if (yayinKilidiSetRef.current.has(product.id)) return URUN_YAYINLANAMADI_MESAJI;
    yayinKilidiSetRef.current.add(product.id);
    setError("");
    setSuccess("");
    setPublishingIds((onceki) => {
      const sonraki = new Set(onceki);
      sonraki.add(product.id);
      return sonraki;
    });
    try {
      const cevap = await sahipFetch("/api/fatura-yayinla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: storeSlug, productIds: [product.id] }),
      });
      const govde = await cevap.json().catch(() => null);
      if (!cevap.ok) {
        const mesaj = responseError(govde, URUN_YAYINLANAMADI_MESAJI);
        setError(mesaj);
        return mesaj;
      }
      const satirlar = (
        Array.isArray(govde?.satirlar) ? govde.satirlar : []
      ) as Array<{ id?: string; durum?: string; sebep?: string }>;
      const satir = satirlar.find((item) => item.id === product.id);
      if (!satir || satir.durum !== "yayinda") {
        const mesaj =
          satirlar.length === 0
            ? URUN_TASLAK_KALDI_MESAJI
            : (satir?.sebep ?? URUN_TASLAK_KALDI_MESAJI);
        setError(mesaj);
        return mesaj;
      }
      await refreshAll();
      setSuccess(
        govde?.tuketiciDogrulamasi === "tamam"
          ? URUN_VITRINDE_GORUNUYOR_MESAJI
          : YAYIN_KAYDI_ALINDI_MESAJI,
      );
      return null;
    } catch {
      const mesaj = URUN_YAYINLANAMADI_MESAJI;
      setError(mesaj);
      return mesaj;
    } finally {
      yayinKilidiSetRef.current.delete(product.id);
      setPublishingIds((onceki) => {
        const sonraki = new Set(onceki);
        sonraki.delete(product.id);
        return sonraki;
      });
    }
  }


  function yayinlanabilirHazirTaslakMi(p: OwnerProduct): boolean {
    if (p.is_visible !== false) return false;
    if (p.source_type !== "invoice") return false;
    const hizmetSablonu = p.product_categories?.product_template_key === "service";
    const gorselVar = (p.image_urls ?? []).some((u) => typeof u === "string" && u.trim().length > 0);
    if (!gorselVar && !hizmetSablonu) return false;
    const fiyatKaynak = Object.hasOwn(fiyatTaslaklari, p.id) ? fiyatTaslaklari[p.id] : (p.price_text ?? "");
    return kartSatisFiyatiHazirla(fiyatKaynak, p.price_text ?? "").gecerli;
  }

  async function hazirTaslaklariTopluYayinla() {
    if (topluYayinSuruyor) return;
    const adaylar = products.filter(yayinlanabilirHazirTaslakMi);
    if (adaylar.length === 0) return;
    setTopluYayinSuruyor(true);
    setError("");
    setSuccess("");
    let basarili = 0;
    let basarisiz = 0;
    let ilkHataMesaji = "";
    for (const urun of adaylar) {
      if (yayinKilidiSetRef.current.has(urun.id) || publishingIds.has(urun.id)) continue;
      const fiyatTamam = await kartFiyatKaydet(urun);
      if (!fiyatTamam) {
        basarisiz += 1;
        if (!ilkHataMesaji) ilkHataMesaji = "Geçerli bir satış fiyatı girin (0'dan büyük olmalı).";
        continue;
      }
      const yayinHatasi = await urunYayinla(urun);
      if (!yayinHatasi) {
        basarili += 1;
      } else {
        basarisiz += 1;
        if (!ilkHataMesaji) ilkHataMesaji = yayinHatasi;
      }
    }
    setTopluYayinSuruyor(false);
    if (basarili > 0 && basarisiz === 0) {
      setSuccess(topluYayinSonucMesaji({ basarili, basarisiz, ilkHataMesaji }));
    } else if (basarili > 0) {
      setSuccess("");
      setError(topluYayinSonucMesaji({ basarili, basarisiz, ilkHataMesaji }));
    } else if (basarisiz > 0) {
      setSuccess("");
      setError(topluYayinSonucMesaji({ basarili, basarisiz, ilkHataMesaji }));
    }
  }

  function alisFiyatlarinaKarUygula() {
    setError("");
    setSuccess("");
    const sonuc = urunlereAlisKariUygula({
      products,
      alisFiyatlari: birlesikAlisFiyatlari,
      mevcutTaslaklar: fiyatTaslaklari,
      karYuzdesi: karOraniGirdisi,
      seciliIdler: secimModu && seciliIdler.size > 0 ? seciliIdler : undefined,
    });
    if (sonuc.hata) {
      setError(sonuc.hata);
      return;
    }
    if (sonuc.guncellenenSayisi === 0) {
      setError(
        secimModu && seciliIdler.size > 0
          ? "Seçili ürünlerde alış fiyatı bulunan fatura ürünü yok."
          : "Alış fiyatı bulunan fiyatsız fatura taslağı yok.",
      );
      return;
    }
    setFiyatTaslaklari(sonuc.yeniTaslaklar);
    setSuccess(
      `${sonuc.guncellenenSayisi} ürünün satış fiyatı hesaplandı. Yayınla ile vitrine açabilirsin.`,
    );
  }


  useEffect(() => {
    setYuklenenAlisFiyatlariRef.current = setYuklenenAlisFiyatlari;
    refreshAllRef.current = refreshAll;
    urunGuncelleBodyRef.current = urunGuncelleBody;
    kartFiyatKaydetRef.current = kartFiyatKaydet;
    kartStokGuncelleRef.current = kartStokGuncelle;
    urunYayinlaRef.current = urunYayinla;
    urunTasiRef.current = urunTasi;
    productsRef.current = products;
    dragIdRef.current = dragId;
    fiyatTaslaklariRef.current = fiyatTaslaklari;
    stokTaslaklariRef.current = stokTaslaklari;
    publishingIdsRef.current = publishingIds;
    satirGuncellenenIdRef.current = satirGuncellenenId;
  }, [refreshAll, urunGuncelleBody, kartFiyatKaydet, kartStokGuncelle, urunYayinla, urunTasi, products, dragId, fiyatTaslaklari, stokTaslaklari, publishingIds, satirGuncellenenId]);
  const hazirTaslaklar = products.filter(yayinlanabilirHazirTaslakMi);
  const hazirTaslakSayisi = hazirTaslaklar.length;
  const yayindaSayisi = products.filter((p) => p.is_visible !== false).length;
  const taslakSayisi = products.filter((p) => p.is_visible === false).length;
  const kontrolSayisi = products.filter(urunKontrolGerekliMi).length;
  const gorunurUrunVar = products.some((p) => p.is_active !== false && p.is_visible === true);
  const vitrinYenileGoster = storePublished !== false && Boolean(storeSlug) && gorunurUrunVar;

  return (
    <section className={onClose ? "" : "mt-8"} aria-labelledby="products-title" aria-busy={busy}>
      <div className={onClose ? "mb-4 flex items-start justify-between gap-3" : "sr-only"}>
        <div>
          <h2 id="products-title" className="text-xl font-bold text-[var(--owner-text)]">Ürün Yönetimi</h2>
          <p className="mt-1 text-sm text-[var(--owner-muted)]">Ürünlerini ve kategorilerini tek yerden yönet.</p>
        </div>
        {onClose && !showInvoice && !editing ? (
          <button type="button" onClick={onClose} disabled={busy} aria-label="Kapat" className="owner-button-secondary flex h-9 w-9 shrink-0 items-center justify-center p-0 text-lg">×</button>
        ) : null}
      </div>

      {error ? <p className="owner-error mb-4 text-sm" role="alert">{error}</p> : null}
      {queuedCount > 0 ? <p className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm font-bold text-amber-600" role="status">{queuedCount} ürün işlemi kuyrukta — bağlantı gelince otomatik gönderilecek (vitrin metin kuyruğundan ayrı).</p> : null}
      {success ? <p className="mb-4 rounded-xl border border-[var(--owner-success)]/40 bg-[var(--owner-success)]/10 p-3 text-sm text-[var(--owner-success)]" role="status">{success}</p> : null}

      {!showInvoice ? (
      <>
        {vitrinTaslakHazir ? (
          <div className="mb-3 rounded-xl border border-[#10B981] bg-[#10B981]/10 p-3" role="status">
            <p className="text-xs font-semibold leading-5 text-[#6EE7B7]">Ürün Google başlıkların ve rehber yazın yenilendi; yeni Hakkımızda ve SSS metinleri vitrin önizleme taslağına hazırlandı.</p>
            <Link href={`/v/${encodeURIComponent(storeSlug)}?editor=1`} className="mt-2 inline-flex text-xs font-extrabold text-[#147DFF]">Taslağı İncele &amp; Yayınla →</Link>
          </div>
        ) : null}
        <OwnerKatalogAsistani
          onFaturaCikar={() => { setError(""); setSuccess(""); setShowBulkUpload(false); setEditing(null); setShowInvoice(true); }}
          onBaslikOnerileri={() => { void baslikOnerileriniUygula(); }}
          onVitrinYenile={vitrinYenileGoster ? vitrinUrunlereGoreYenile : undefined}
          vitrinYenileniyor={vitrinYenileniyor}
        />
      </>
      ) : null}

      {!showInvoice ? (
      <div className="mt-4">
        <OwnerCategoryManager storeSlug={storeSlug} categories={categoriesWithCount} varsayilanUrunTipi={varsayilanUrunTipi} onRefresh={refreshAll} acik={kategoriAcik} onAcikDegis={setKategoriAcik} />
      </div>
      ) : null}

      {!showInvoice && !editing ? (
      <section className="fatura-arac-karti mt-4 mb-5 rounded-[24px] border border-[var(--owner-border)]/70 p-4 sm:p-5">
        <div className="fatura-arac-ust flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Ürün ara..."
              className="owner-input !min-h-[40px] min-w-[180px] flex-[1_1_220px] !py-1.5 text-sm"
            />
            <button
              type="button"
              className="owner-button-secondary !min-h-[40px] !px-3.5 !py-1.5 text-xs"
              onClick={secimModunuDegistir}
              disabled={busy}
            >
              {secimModu ? "Vazgeç" : "Seç"}
            </button>
            <button
              type="button"
              className="owner-button-secondary !min-h-[40px] !px-3.5 !py-1.5 text-xs"
              onClick={() => setKategoriAcik(true)}
              disabled={busy}
            >
              Kategoriler
            </button>
          </div>

          <div className="fatura-arac-butonlar flex w-full min-w-0 flex-wrap items-center gap-2.5 sm:w-auto">
            <label className="fatura-kar-grup flex min-w-0 max-w-full items-center gap-1.5 rounded-xl border border-white/10 px-2.5 py-1.5">
              <span className="shrink-0 text-xs font-medium text-slate-400">Alışa</span>
              <span className="fatura-kar-kutu flex min-w-0 flex-1 items-center gap-1">
                <span className="fatura-kar-yuzde shrink-0 text-xs font-bold text-sky-400">+%</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  placeholder="Oran"
                  value={karOraniGirdisi}
                  aria-label="Alış fiyatının üzerine kâr yüzdesi"
                  onChange={(e) => setKarOraniGirdisi(e.target.value)}
                  disabled={busy || topluYayinSuruyor}
                  className="fatura-kar-input w-14 min-w-0 bg-transparent text-center text-[16px] font-bold text-white focus:outline-none sm:w-16 sm:text-xs"
                />
              </span>
              <button
                type="button"
                className="fatura-kar-uygula shrink-0 cursor-pointer rounded-lg bg-sky-500/20 px-2.5 py-1 text-[11px] font-bold text-sky-300 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                onClick={alisFiyatlarinaKarUygula}
                disabled={busy || topluYayinSuruyor}
              >
                Uygula
              </button>
            </label>

            {!secimModu ? (
              <button
                type="button"
                onClick={() => { void hazirTaslaklariTopluYayinla(); }}
                disabled={busy || topluYayinSuruyor || hazirTaslakSayisi === 0}
                className="btn-primary fatura-yayinla-birincil inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-[#147DFF] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#147DFF]/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {topluYayinSuruyor
                  ? "Yayınlanıyor…"
                  : hazirTaslakSayisi > 0
                    ? `Yayınla (${hazirTaslakSayisi})`
                    : "Yayınla"}
              </button>
            ) : null}
          </div>
        </div>

        <div className="fatura-filtre-serit">
          <div className="fatura-filtre-grup" role="group" aria-label="Kart filtreleri">
            {([
              { k: "tumu" as const, etiket: `Tümü (${products.length})` },
              { k: "yayinda" as const, etiket: `Yayında (${yayindaSayisi})` },
              { k: "taslak" as const, etiket: `Taslak (${taslakSayisi})` },
              { k: "kontrol" as const, etiket: `Kontrol (${kontrolSayisi})` },
            ]).map((filtre) => (
              <button
                key={filtre.k}
                type="button"
                onClick={() => setDurumFiltresi(filtre.k)}
                className={`fatura-filtre-hap min-h-[36px]${durumFiltresi === filtre.k ? " fatura-filtre-hap--aktif" : ""}`}
              >
                {filtre.etiket}
              </button>
            ))}
          </div>
          {(filterText || durumFiltresi !== "tumu") ? (
            <span className="text-xs tabular-nums text-[var(--owner-muted)]">
              {filteredProducts.length}/{products.length}
            </span>
          ) : null}
        </div>
      </section>
      ) : null}

      {showInvoice && !editing && (
        <InvoiceToProducts
          storeSlug={storeSlug}
          categories={resolvedCategories}
          onUploaded={async () => { await refreshAll(); }}
          onClose={() => { setShowInvoice(false); setFaturaIslemKimligi(null); }}
          baslangicIslemKimligi={faturaIslemKimligi ?? undefined}
          okuyucuHazir={faturaOkuyucuHazir}
          storePublished={storePublished}
          storeAddress={storeAddress}
          storeDistrictName={storeDistrictName}
          storeProvinceName={storeProvinceName}
          storeGoogleBusinessLink={storeGoogleBusinessLink}
        />
      )}

      {!showInvoice ? (
      <>
      {showBulkUpload && !editing && (
        <BulkProductUpload storeSlug={storeSlug} categories={resolvedCategories} onUploaded={async () => { await refreshAll(); setShowBulkUpload(false); setSuccess("Ürünler toplu olarak eklendi."); }} />
      )}

      {editing ? (
        <ProductForm
          key={editing === "new" ? "new" : editing.id}
          product={editing === "new" ? null : editing}
          categories={resolvedCategories}
          busy={busy}
          storeSlug={storeSlug}
          storeName={storeName}
          onCancel={() => { setEditing(null); }}
          onSave={saveProduct}
        />
      ) : products.length === 0 ? (
        <div className="owner-card px-5 py-10 text-center sm:px-8">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mx-auto h-11 w-11 text-[var(--owner-primary)]">
            <path d="M6 7h12l1 13H5L6 7z" />
            <path d="M9 7a3 3 0 0 1 6 0" />
          </svg>
          <h3 className="mt-3 font-bold text-[var(--owner-text)]">Henüz ürün yok</h3>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[var(--owner-muted)]">İlk ürününü ekleyerek kataloğunu oluştur.</p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <p className="mt-6 text-center text-sm text-[var(--owner-muted)]">Aramana uygun ürün bulunamadı.</p>
      ) : (
        urunBolumleri.map((bolum) => {
          const kartlar = bolum.urunler.map((product) => {
            const isService = product.product_categories?.product_template_key === "service";
            const faturaFizikselMi = product.source_type === "invoice" && !isService;
            const secili = seciliIdler.has(product.id);
            const siralamaAcik =
              !busy &&
              !secimModu &&
              !filterText &&
              durumFiltresi === "tumu" &&
              products.length > 1;
            const hamKayitliFiyat = (product.price_text ?? "").trim();
            const duzeltilmisKayitliFiyat =
              /^\d+\.\d+(?:\s*(?:TL|₺))?$/i.test(hamKayitliFiyat) &&
              typeof product.price_amount === "number" &&
              Number.isFinite(product.price_amount)
                ? `${product.price_amount.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${/(?:tl|₺)/i.test(hamKayitliFiyat) ? " TL" : ""}`
                : hamKayitliFiyat;
            const fiyatDegeri = Object.hasOwn(fiyatTaslaklari, product.id)
              ? fiyatTaslaklari[product.id]
              : duzeltilmisKayitliFiyat;
            const mevcutStok = Object.hasOwn(stokTaslaklari, product.id)
              ? stokTaslaklari[product.id]
              : kartStokAdimiHesapla(product.stock_quantity, 0);
            const satirIslemde = satirGuncellenenId === product.id;
            const taslakMi = product.is_visible === false;
            const kontrolGerekli = urunKontrolGerekliMi(product);
            const anaAksiyon = kartAnaAksiyonu(product);
            const hamAlis = faturaFizikselMi ? birlesikAlisFiyatlari[product.id] : undefined;
            const urunAlisFiyati =
              typeof hamAlis === "number" && Number.isFinite(hamAlis) && hamAlis > 0 ? hamAlis : null;
            const satisSayisi = parseProductPriceNumber(fiyatDegeri);
            const karOrani =
              urunAlisFiyati !== null && satisSayisi !== null && satisSayisi > 0
                ? Math.round(((satisSayisi - urunAlisFiyati) / urunAlisFiyati) * 100)
                : null;
            const rozetMetni = !taslakMi
              ? "Yay?nda"
              : kontrolGerekli
                ? "Kontrol et"
                : "Taslak";
            const rozetRenkSinifi = !taslakMi
              ? "fatura-rozet fatura-rozet--onayli border-emerald-400/50 bg-[#091226]/85 text-emerald-300"
              : kontrolGerekli
                ? "fatura-rozet fatura-rozet--kontrol border-amber-500/45 bg-[#091226]/85 text-amber-300"
                : "fatura-rozet border-blue-400/40 bg-[#091226]/85 text-blue-300";

            return (
              <EsnafUrunSatiri
                key={product.id}
                product={product}
                isService={isService}
                faturaFizikselMi={faturaFizikselMi}
                secili={secili}
                siralamaAcik={siralamaAcik}
                busy={busy}
                secimModu={secimModu}
                satirIslemde={satirIslemde}
                taslakMi={taslakMi}
                anaAksiyon={anaAksiyon}
                urunAlisFiyati={urunAlisFiyati}
                fiyatDegeri={fiyatDegeri}
                mevcutStok={mevcutStok}
                karOrani={karOrani}
                rozetMetni={rozetMetni}
                rozetRenkSinifi={rozetRenkSinifi}
                menuAcikMi={acikMenuId === product.id}
                surukleniyorMu={dragId === product.id}
                suruklemeAktifMi={dragId !== null}
                yayinlaniyorMu={publishingIds.has(product.id)}
                setAcikMenuId={setAcikMenuId}
                setDeleting={setDeleting}
                setDragId={setDragId}
                setFiyatTaslaklari={setFiyatTaslaklari}
                kartFiyatKaydet={kartFiyatKaydet}
                kartStokGuncelle={kartStokGuncelle}
                kartOnaylaVeYayinla={kartOnaylaVeYayinla}
                openEditProduct={openEditProduct}
                faturayaDon={faturayaDon}
                urunCogalt={urunCogalt}
                urunSecimiDegistir={urunSecimiDegistir}
                urunTasiById={urunTasiById}
              />
            );
          });
          if (bolum.taslak) {
            return (
              <section
                key="taslak"
                aria-label="Fotoğraf Bekleyen Taslak Ürünler"
                className="mt-6 rounded-2xl border border-[#147DFF]/30 bg-[#0B1730] p-4"
              >
                <h2 className="text-sm font-extrabold text-white">
                  Fotoğraf Bekleyen {bolum.urunler.length} Taslak Ürün (Müşterilere Gizli)
                </h2>
                <p className="mt-1.5 text-[11px] leading-5 text-slate-300 sm:text-xs">
                  İsim, beden, stok ve alış fiyatları eksiksiz kaydedildi; hazır vitrin akışınızı bozmamak için ayrı bölüme alındı.
                </p>
                <div className="mt-3 fatura-izgara grid items-stretch gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))]">
                  {kartlar}
                </div>
              </section>
            );
          }
          return (
            <div key="ana" className="fatura-izgara grid items-stretch gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))]">
              {kartlar}
            </div>
          );
        })
      )}

      {!editing ? (
        secimModu ? (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--owner-border)] bg-[var(--owner-bg-soft)] p-3">
            <p className="text-sm font-bold text-[var(--owner-text)]">
              {seciliIdler.size === 0 ? "Düzenlemek için ürün seç" : `${seciliIdler.size} ürün seçili`}
            </p>
            <button
              type="button"
              className="owner-button-primary shrink-0"
              onClick={() => setTopluAcik(true)}
              disabled={busy || seciliIdler.size === 0}
            >
              Toplu Düzenle
            </button>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-2">
            <button type="button" className="owner-button-primary w-full" onClick={() => { setError(""); setSuccess(""); setShowBulkUpload(false); setEditing("new"); }} disabled={busy}>+ Yeni Ürün Ekle</button>
            <button type="button" className="owner-button-secondary w-full" onClick={() => { setError(""); setSuccess(""); setShowBulkUpload(!showBulkUpload); setEditing(null); }} disabled={busy}>Toplu Ürün Yükle</button>
            <button type="button" className="owner-button-secondary w-full" onClick={() => { setError(""); setSuccess(""); setXmlAcik(true); }} disabled={busy}>XML ile Yükle</button>
          </div>
        )
      ) : null}

      {topluAcik && seciliIdler.size > 0 ? (
        <OwnerTopluDuzenle
          seciliSayi={seciliIdler.size}
          kategoriler={resolvedCategories}
          onKapat={() => setTopluAcik(false)}
          onUygula={topluUygula}
        />
      ) : null}

      {xmlAcik ? (
        <OwnerXmlYukle
          storeSlug={storeSlug}
          kategoriler={resolvedCategories}
          onKapat={() => setXmlAcik(false)}
          onYukuldu={async () => { await refreshAll(); }}
        />
      ) : null}

      {deleting ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="presentation">
          <div className="owner-card w-full max-w-md p-5 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="delete-product-title">
            <h2 id="delete-product-title" className="text-xl font-bold text-[var(--owner-text)]">Ürünü Sil</h2>
            <p className="mt-3 text-sm leading-6 text-[var(--owner-text-alt)]"><strong>{deleting.name}</strong> kalıcı olarak silinecek. Bu işlem geri alınamaz.</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" className="owner-button-secondary" onClick={() => setDeleting(null)} disabled={busy}>Vazgeç</button>
              <button type="button" className="owner-button-danger" onClick={deleteProduct} disabled={busy}>{busy ? "Siliniyor…" : "Kalıcı Sil"}</button>
            </div>
          </div>
        </div>
      ) : null}
      </>
      ) : null}
    </section>
  );
}

interface ProductFormValue {
  name: string;
  priceText: string;
  description: string;
  imageUrls: string[];
  categoryId: string;
  stockStatus: string;
  oldPriceAmount: number | null;
  badgeTag: string | null;
  fulfillmentRegion: string | null;
  rich: RichProductDraft;
}

interface ProductFormBaslangic {
  ad?: string;
  fiyat?: string;
  aciklama?: string;
  kategori?: string;
}

interface ProductFormProps {
  product: OwnerProduct | null;
  categories: OwnerProductCategory[];
  busy: boolean;
  storeSlug: string;
  storeName?: string | null;
  baslangic?: ProductFormBaslangic;
  onCancel: () => void;
  onSave: (value: ProductFormValue) => Promise<void>;
}

function ProductForm({ product, categories, busy, storeSlug, storeName, baslangic, onCancel, onSave }: ProductFormProps) {
  const lunaFaturaKarti = product?.source_type === "invoice";
  const initialImageUrls = useMemo(
    () => normalizeProductImageUrls(product?.image_urls).slice(0, product?.source_type === "invoice" ? Infinity : MAX_PRODUCT_IMAGES),
    [product],
  );
  const [name, setName] = useState(product?.name || baslangic?.ad || "");
  const [priceText, setPriceText] = useState(product?.price_text || baslangic?.fiyat || "");
  const [oldPriceText, setOldPriceText] = useState(product?.old_price_amount != null ? String(product.old_price_amount) : "");
  const [badgeTag, setBadgeTag] = useState(product?.badge_tag || "");
  const [fulfillmentRegion, setFulfillmentRegion] = useState(product?.fulfillment_region || "");
  const [description, setDescription] = useState(product?.description || baslangic?.aciklama || "");
  const [imageUrls, setImageUrls] = useState<string[]>(() => initialImageUrls);
  const [rich, setRich] = useState<RichProductDraft>(() => createRichProductDraft(product?.source_type === "invoice"
    ? { ...product, metadata: { ...(product.metadata && typeof product.metadata === "object" ? product.metadata : {}), lunaInvoice: true } }
    : product));
  const [categoryId, setCategoryId] = useState(() => {
    const explicit = product?.category_id?.trim() ?? "";
    if (categories.some((c) => c.id === explicit)) return explicit;
    const label = (product?.product_categories?.name ?? baslangic?.kategori ?? "").trim().toLowerCase();
    for (const c of categories) if (c.name.trim().toLowerCase() === label) return c.id;
    return lunaFaturaKarti ? "" : categories.length > 0 ? categories[0].id : "";
  });
  const [stockStatus, setStockStatus] = useState(product?.stock_status || "Mevcut");
  const [validation, setValidation] = useState("");
  const [uploading, setUploading] = useState(false);

  const selectedCategory = categories.find((category) => category.id === categoryId);
  const templateKey =
    selectedCategory?.product_template_key ||
    product?.product_categories?.product_template_key ||
    rich.metadata.templateKey ||
    "generic";
  const isService = templateKey === "service";
  const imageListChanged = !sameStringList(imageUrls, initialImageUrls);
  const legacyImagesKept = Boolean(
    product && initialImageUrls.length < MIN_PRODUCT_IMAGES && !imageListChanged,
  );

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const remaining = MAX_PRODUCT_IMAGES - imageUrls.length;
    if (remaining <= 0) {
      setValidation(`Bir ürüne en fazla ${MAX_PRODUCT_IMAGES} fotoğraf eklenebilir.`);
      return;
    }
    setUploading(true);
    setValidation("");
    const toUpload = Array.from(files).slice(0, remaining);
    const newUrls: string[] = [];
    for (const file of toUpload) {
      if (file.size > MAX_PRODUCT_IMAGE_SOURCE_BYTES) {
        setValidation(`${file.name} çok büyük. En fazla ${MAX_PRODUCT_IMAGE_SOURCE_MEGABYTES} MB.`);
        continue;
      }
      const form = new FormData();
      form.append("slug", storeSlug);
      form.append("productId", product?.id || "new");
      form.append("dosya", file);
      try {
        const res = await fetch("/api/product-image-upload", { method: "POST", body: form });
        const govde = await res.json();
        if (!res.ok) {
          setValidation(govde?.hata ?? "Görsel yüklenemedi.");
          continue;
        }
        if (govde.url) newUrls.push(govde.url);
      } catch {
        setValidation("Bağlantı kurulamadı.");
      }
    }
    if (newUrls.length > 0) setImageUrls((prev) => [...prev, ...newUrls].slice(0, MAX_PRODUCT_IMAGES));
    setUploading(false);
  }

  function moveImage(index: number, dir: -1 | 1) {
    const to = index + dir;
    if (to < 0 || to >= imageUrls.length) return;
    setImageUrls((prev) => {
      const n = [...prev];
      const [m] = n.splice(index, 1);
      n.splice(to, 0, m);
      return n;
    });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) { setValidation("Ürün adı zorunludur."); return; }
    if (!lunaFaturaKarti && categories.length > 0 && !categoryId) { setValidation("Ürün kategorisi zorunludur."); return; }
    const mustMeetImagePolicy = !lunaFaturaKarti && (!product || imageListChanged);
    if (mustMeetImagePolicy && imageUrls.length > MAX_PRODUCT_IMAGES) { setValidation(`Bir ürüne en fazla ${MAX_PRODUCT_IMAGES} fotoğraf eklenebilir.`); return; }
    if (mustMeetImagePolicy && imageUrls.some((url) => !/^https?:\/\//i.test(url))) { setValidation("Görsel bağlantıları http:// veya https:// ile başlamalıdır."); return; }
    const oldPriceAmount = oldPriceText.trim() ? parseAmount(oldPriceText) : null;
    if (oldPriceText.trim() && oldPriceAmount == null) { setValidation("Eski fiyat sayı olmalı."); return; }
    if (badgeTag.trim().length > 20) { setValidation("Rozet en fazla 20 karakter."); return; }
    if (!isService && rich.stockQuantity.trim() && (!/^\d+$/.test(rich.stockQuantity) || Number(rich.stockQuantity) < 0)) { setValidation("Stok adedi 0 veya daha büyük tam sayı olmalı."); return; }
    const eksikler = lunaFaturaKarti ? [] : eksikZorunluAlanlar({
      templateKey,
      brand: rich.brand,
      metadata: rich.metadata,
      variants: rich.variants,
      storeName,
    });
    const eksikMesaji = eksikZorunluAlanMesaji(eksikler);
    if (eksikMesaji) { setValidation(eksikMesaji); return; }

    setValidation("");
    void onSave({
      name: cleanName,
      priceText: priceText.trim(),
      description: description.trim(),
      imageUrls,
      categoryId,
      stockStatus: isService ? "" : stockStatus,
      oldPriceAmount,
      badgeTag: badgeTag.trim() || null,
      fulfillmentRegion: fulfillmentRegion.trim() || null,
      rich,
    });
  }

  const descriptionHelper = (() => {
    const t = description.trim();
    if (!t || t.length >= 40) return null;
    return "Açıklama kısa görünüyor — birkaç cümle eklemek müşteri güvenini ve aramada bulunmayı artırır.";
  })();

  return (
    <form onSubmit={submit} className="owner-card mb-5 p-5 sm:p-6" aria-busy={busy}>
      <h3 className="text-lg font-bold text-[var(--owner-text)]">{product ? "Ürünü Düzenle" : "Yeni Ürün"}</h3>

      <div className="mt-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-[var(--owner-text)]">Ürün görselleri *</span>
          <span className="text-xs text-[var(--owner-muted)]">{imageUrls.length}/{MAX_PRODUCT_IMAGES}</span>
        </div>
        <div className="vixrex-yatay-serit mt-2 flex gap-2 overflow-x-auto pb-2">
          {imageUrls.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-[var(--owner-border)] bg-[#0B1730]"
            >
              {url ? (
                <Image
                  src={url}
                  alt={`görsel ${idx + 1}`}
                  fill
                  unoptimized
                  sizes="96px"
                  className="object-contain"
                />
              ) : null}
              <button type="button" onClick={() => setImageUrls((p) => p.filter((_, i) => i !== idx))} className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-[10px] text-white">✕</button>
              <div className="absolute bottom-1 left-1 right-1 flex justify-between gap-1">
                <button type="button" onClick={() => moveImage(idx, -1)} disabled={idx === 0} className="flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-[10px] text-white disabled:opacity-30">‹</button>
                <button type="button" onClick={() => moveImage(idx, 1)} disabled={idx === imageUrls.length - 1} className="flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-[10px] text-white disabled:opacity-30">›</button>
              </div>
            </div>
          ))}
          {imageUrls.length < MAX_PRODUCT_IMAGES && (
            <label className={`flex h-24 w-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--owner-border)] bg-[var(--owner-bg-soft)] text-xs text-[var(--owner-muted)] hover:bg-[var(--owner-bg)] ${uploading ? "pointer-events-none opacity-50" : ""}`}>
              <span className="text-lg">{uploading ? "…" : "+"}</span>
              <span className="text-[10px]">{uploading ? "Yükleniyor" : "Görsel ekle"}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => { void handleFiles(e.target.files); e.target.value = ""; }} disabled={busy || uploading} />
            </label>
          )}
        </div>
        <p className="mt-1 text-[11px] text-[var(--owner-muted)]">
          {legacyImagesKept
            ? `Mevcut fotoğraflar korunur. Fotoğraf listesini değiştirirsen en az ${MIN_PRODUCT_IMAGES}, en fazla ${MAX_PRODUCT_IMAGES} fotoğraf gerekir.`
            : `En az ${MIN_PRODUCT_IMAGES}, en fazla ${MAX_PRODUCT_IMAGES} fotoğraf. İlk fotoğraf ürün kapağıdır.`}
          {` JPG/PNG/WebP, en fazla ${MAX_PRODUCT_IMAGE_SOURCE_MEGABYTES} MB. Kaynak görselin kısa kenarı en az ${MIN_PRODUCT_IMAGE_SOURCE_SHORT_EDGE} px olmalıdır.`}
        </p>
        {!legacyImagesKept && imageUrls.length < MIN_PRODUCT_IMAGES ? (
          <p className="mt-1 text-[11px] font-bold text-amber-500" role="status">
            {`${MIN_PRODUCT_IMAGES} fotoğraf gerekiyor, ${imageUrls.length} tane var. Eksik olsa da kaydedebilirsin.`}
          </p>
        ) : null}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="space-y-2 sm:col-span-2"><span className="owner-label">Ürün adı *</span><input className="owner-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} disabled={busy} /></label>
        <label className="space-y-2"><span className="owner-label">Fiyat</span><input className="owner-input" value={priceText} onChange={(e) => setPriceText(e.target.value)} maxLength={30} placeholder="Ör. Fiyat girin" disabled={busy} /></label>
        <label className="space-y-2">
          <span className="owner-label">Eski fiyat (üstü çizili)</span>
          <input className="owner-input" value={oldPriceText} onChange={(e) => setOldPriceText(e.target.value)} maxLength={30} placeholder="Ör. 799" disabled={busy} />
          {oldPriceText.trim() ? (
            <span className="block text-[11px] leading-4 text-amber-400">
              Yasal uyarı: üstü çizili fiyat, indirimden önceki dönemde gerçekten uyguladığın en düşük fiyat olmalı. İspat yükü sende.
            </span>
          ) : null}
        </label>
        <label className="space-y-2"><span className="owner-label">Rozet</span><input className="owner-input" value={badgeTag} onChange={(e) => setBadgeTag(e.target.value)} maxLength={20} placeholder="Örn. Yeni, -31%" disabled={busy} /></label>
        <label className="space-y-2"><span className="owner-label">Teslim bölgesi</span><input className="owner-input" value={fulfillmentRegion} onChange={(e) => setFulfillmentRegion(e.target.value)} maxLength={80} placeholder="Örn. İstanbul içi" disabled={busy} /></label>
        {!isService ? (
          <label className="space-y-2"><span className="owner-label">Stok durumu</span><select className="owner-input" value={stockStatus} onChange={(e) => setStockStatus(e.target.value)} disabled={busy}>{STOCK_OPTIONS.map((s) => <option key={s}>{s}</option>)}</select></label>
        ) : null}
        <label className="space-y-2 sm:col-span-2">
          <span className="owner-label">Kısa açıklama</span>
          <textarea className="owner-input min-h-28 resize-y" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} disabled={busy} />
          {descriptionHelper && <span className="block text-xs text-amber-400">{descriptionHelper}</span>}
        </label>
        {resolvedCategorySelect(categories, categoryId, setCategoryId, busy)}
      </div>

      {categoryId ? (
        <OwnerRichProductFields
          templateKey={templateKey}
          value={rich}
          onChange={setRich}
          imageUrls={imageUrls}
          disabled={busy}
        />
      ) : null}

      {validation ? <p className="owner-error mt-4 text-sm" role="alert">{validation}</p> : null}
      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" className="owner-button-secondary" onClick={onCancel} disabled={busy}>İptal</button>
        <button type="submit" className="owner-button-primary" disabled={busy || uploading}>{busy ? "Kaydediliyor…" : "Ürünü Kaydet"}</button>
      </div>
    </form>
  );
}

function resolvedCategorySelect(
  categories: OwnerProductCategory[],
  categoryId: string,
  setCategoryId: (value: string) => void,
  busy: boolean,
) {
  if (categories.length === 0) {
    return <p className="text-sm text-[var(--owner-muted)] sm:col-span-2">Bu vitrinde kategori bulunmadığı için ürün kategorisiz kaydedilecek.</p>;
  }
  return (
    <label className="space-y-2 sm:col-span-2">
      <span className="owner-label">Kategori *</span>
      <select className="owner-input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} disabled={busy}>
        <option value="">Kategori seç</option>
        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
      </select>
    </label>
  );
}

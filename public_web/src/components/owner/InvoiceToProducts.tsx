"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { buildProductDetailFacts } from "@/lib/productCardPresentation";
import { faturaKatalogMetadatasi } from "@/lib/faturaUrunIcerigi";
import { faturaSonucunuBekle, type FaturaBeklemeSatir } from "@/lib/faturaOtomatikBekleme";
import { Fatura3DKristalSahne } from "./Fatura3DKristalSahne";
import { FaturaCanliAkisPaneli } from "./FaturaCanliAkisPaneli";
import { FaturaDetayCekmecesi } from "./FaturaDetayCekmecesi";
import { onizlemeKartiGorseli } from "@/lib/faturaOnizlemeGorseli";
import { FaturaAkisBasligi } from "./FaturaAkisBasligi";
import { FaturaIslemSonucu, type FaturaSonucKarti, type YazmaSonucu } from "./FaturaIslemSonucu";
import "./faturaSinematik.css";
import "./faturaAkis.css";
import type { ProductAttributeValue } from "@/lib/productRichData";
import { SUPPLIER_PERMISSION_UUID_RE, sanitizePermissionText } from "@/lib/supplierPermissionRequest";
import {
  KART_DURUM_ETIKETI,
  durumBilgisi,
  kartDegerlendir,
  type KartDurumu,
} from "@/lib/faturaKartDurumu";
// Faturadan ürün kartına.
// Esnaf satış fiyatını ve satışa açacağı tam-adet stoku kontrol eder; fatura miktarı öneridir.
// Alış fiyatı satış fiyatı olmaz. Sunucu fiyatı ve fotoğrafı ayrıca kontrol eder.

export interface CeliskiBilgisi {
  dayanak: "kod" | "barkod" | "ad";
  adaylar: Array<{ ad: string; kaynak: string; gorseller?: string[] }>;
}

export interface FaturaSatiri {
  hamSatir?: string;
  model: string;
  ad: string;
  barkod: string;
  varyant: string;
  beden: string;
  marka?: string;
  adet: number | null;
  birim?: string;
  alisBirimFiyat: number | null;
  satirToplam: number | null;
  guven: number;
  sonuc: KartDurumu;
  uyari?: string;
  celiski?: CeliskiBilgisi;
  katalog: KatalogBilgisi | null;
  gorsel?: string | null;
}

export interface KatalogBilgisi {
  firma: string;
  kaynakFirma: string;
  dayanak: "kod" | "barkod" | "ad";
  izinDurumu: "yok" | "bekliyor" | "var";
  resmiAd: string;
  marka: string;
  aciklama: string;
  gorseller: string[];
  gorselAdaylari: string[];
  kategori?: string;
  beden?: string;
  varyant?: string;
  uretici?: string;
  gramaj?: string;
  dogrulamaDurumu?: string;
  ozellikler?: ProductAttributeValue[];
  urunVaryantlari?: Array<{ id: string; secenekler: Array<{ key: string; value: string }>; barkod: string; gorseller: string[] }>;
  varyantlar?: Array<{ ad: string; barkod: string; gorseller: string[] }>;
  kaynak: string;
}

interface AyniAlisverisAdayi {
  islemKimligi: string;
  iliski: "ayni" | "olasi";
  sebep: string;
  belgeTuru: string;
  belgeNo: string;
  belgeTarihi: string | null;
  satirSayisi: number;
  satirlar: Array<{ kod: string; adet: number | null }>;
}

interface KayitliSahipDurumu {
  satisFiyati?: string;
  stok?: string;
  stokOnaylandi?: boolean;
  kategoriId?: string;
  onayli?: boolean;
  esnafGorselleri?: string[];
}

interface FaturaOkumaSatiri extends FaturaSatiri {
  satirId?: string;
  sahipDurumu?: KayitliSahipDurumu | null;
  urunId?: string | null;
  birlestirmeAdayi?: { id: string; ad: string } | null;
}

interface OncekiIslem {
  islemKimligi: string;
  durum: string;
  tedarikci: string;
  olusturma: string;
  satirSayisi: number;
}

interface FaturaOkumaSonucu {
  otomatikTaslakRaporu?: { kaydedildi: number; atlandi: number; bekleyen: number; birlestirmeBekleyen?: number; hatalar: string[] };
  taslakKayitUyarisi?: string;
  ozetSatiri?: string;
  hazirlaniyor?: boolean;
  asama?: string;
  maliyetOzeti?: {
    kayitSayisi: number;
    gercekUsd: number;
    tahminiUsd: number;
    tahminiKayitSayisi: number;
    ayrilanButceUsd: number;
  };
  satirlar: FaturaOkumaSatiri[];
  belgeToplami: number | null;
  belgeAdedi: number | null;
  belge?: { malBedeli?: number | null; kdvTutari?: number | null; indirimTutari?: number | null; odenecekToplam?: number | null };
  /** Eski kayıtlarda kalabilir. Tutmayan yeni okuma buraya gelmez. */
  belgeUyarisi?: string;
  tedarikci: string;
  tedarikciVergiNo?: string;
  tedarikciAdres?: string;
  tedarikciSite?: string;
  katalogEslesmesi?: number;
  sonucOzeti?: Record<string, number>;
  islemKimligi?: string | null;
  ayniAlisveris?: AyniAlisverisAdayi[];
  aramaSuruyor?: boolean;
}

interface SatirDurumu extends FaturaSatiri {
  satirId?: string;
  satisFiyati: string;
  onayli: boolean;
  kategoriId: string;
  stok: string;
  stokOnaylandi: boolean;
  esnafGorselleri: string[];
  ayniAlisverisTekrari?: boolean;
  urunId?: string | null;
  birlestirmeAdayi?: { id: string; ad: string } | null;
}

interface InvoiceToProductsProps {
  storeSlug: string;
  categories?: Array<{ id: string; name: string; product_template_key?: string | null }>;
  onUploaded: () => Promise<void>;
  onClose?: () => void;
  baslangicIslemKimligi?: string;
  okuyucuHazir?: boolean;
  /** Yalnızca önizleme/test sayfasında gerçek veriye dokunmadan örnek akışı açar. */
  ornekModu?: boolean;
}

/** Bu eşiğin altındaki satır toplu onaya girmez; esnaf ona tek tek bakar. */
const GUVEN_ESIGI = 0.7;
const MAKS_BAYT = 4 * 1024 * 1024; // Vercel 4.5 MB request body, multipart payi.
const MAKS_SAYFA = 3;
const TOPLU_UST_SINIR = 100;
const BEKLEYEN_FATURA_ANAHTAR = "vixrex:fatura-bekleyen-islem:";

function bekleyenFaturaAnahtari(storeSlug: string): string {
  return `${BEKLEYEN_FATURA_ANAHTAR}${encodeURIComponent(storeSlug)}`;
}

function bekleyenIslemKimliginiOku(storeSlug: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const kimlik = window.localStorage.getItem(bekleyenFaturaAnahtari(storeSlug));
    return kimlik?.trim() || null;
  } catch {
    return null;
  }
}

function bekleyenIslemKimliginiKaydet(storeSlug: string, islemKimligi: string): void {
  if (typeof window === "undefined" || !islemKimligi.trim()) return;
  try {
    window.localStorage.setItem(bekleyenFaturaAnahtari(storeSlug), islemKimligi);
  } catch {
    // Özel tarama modu/localStorage kotası akışı durdurmamalı.
  }
}

function bekleyenIslemKimliginiSil(storeSlug: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(bekleyenFaturaAnahtari(storeSlug));
  } catch {
    return;
  }
}

function paraYaz(n: number | null): string {
  if (n === null) return "—";
  return `${n.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} TL`;
}

function fiyatSayisi(ham: string): number | null {
  const giris = ham.trim().replace(/\s/g, "");
  const temiz = giris.includes(",") ? giris.replace(/\./g, "").replace(",", ".") : giris;
  if (!temiz) return null;
  const n = Number(temiz);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function stokSayisi(ham: string): number | null {
  const temiz = ham.trim();
  if (!temiz) return null;
  const n = Number(temiz);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function faturaSatiriDurumunuHazirla(
  satir: FaturaOkumaSatiri,
  kategoriId: string,
): SatirDurumu {
  const kayitli = satir.sahipDurumu;
  return {
    ...satir,
    satisFiyati: kayitli?.satisFiyati ?? "",
    onayli: kayitli?.onayli === true,
    kategoriId: kayitli?.kategoriId || kategoriId,
    stok: kayitli?.stok ?? (satir.adet === null ? "" : String(satir.adet)),
    stokOnaylandi: kayitli?.stokOnaylandi === true,
    esnafGorselleri: kayitli?.esnafGorselleri ?? [],
    urunId: satir.urunId ?? null,
  };
}

export interface IzinTalebiGonderi {
  slug: string;
  supplierName: string;
  brand: string;
  lineIds: string[];
  productIds: string[];
}

function izinAliciAdiCoz(
  tedarikci: string | null | undefined,
  satirlar: Array<{
    marka?: string;
    katalog?: { marka?: string } | null;
  }>,
): { temizTedarikci: string; ilkMarka: string; aliciAdi: string } {
  const temizTedarikci = sanitizePermissionText(tedarikci);
  const ilkMarka =
    satirlar
      .map((satir) => sanitizePermissionText(satir.katalog?.marka || satir.marka))
      .find(Boolean) ?? "";
  return {
    temizTedarikci,
    ilkMarka,
    aliciAdi: temizTedarikci || ilkMarka,
  };
}

export function izinTalebiIstekGovdesi(
  storeSlug: string,
  tedarikci: string | null | undefined,
  satirlar: Array<{
    satirId?: string;
    urunId?: string | null;
    marka?: string;
    katalog?: { marka?: string } | null;
  }>,
): IzinTalebiGonderi | null {
  const slug = storeSlug.trim();
  const { temizTedarikci, ilkMarka, aliciAdi } = izinAliciAdiCoz(tedarikci, satirlar);
  if (!slug || !aliciAdi) return null;

  const lineIds = [
    ...new Set(
      satirlar
        .map((satir) => (typeof satir.satirId === "string" ? satir.satirId.trim() : ""))
        .filter((id) => SUPPLIER_PERMISSION_UUID_RE.test(id)),
    ),
  ];
  const productIds = [
    ...new Set(
      satirlar
        .map((satir) => (typeof satir.urunId === "string" ? satir.urunId.trim() : ""))
        .filter((id) => SUPPLIER_PERMISSION_UUID_RE.test(id)),
    ),
  ];
  if (lineIds.length === 0 && productIds.length === 0) return null;

  return {
    slug,
    supplierName: aliciAdi,
    brand: ilkMarka || temizTedarikci,
    lineIds,
    productIds,
  };
}

export function tamIzinBaglantisi(urlYolu: string, origin: string): string {
  const temiz = urlYolu.trim();
  if (/^https?:\/\//i.test(temiz)) return temiz;
  const taban = origin.replace(/\/+$/, "");
  const yol = temiz.startsWith("/") ? temiz : `/${temiz}`;
  return `${taban}${yol}`;
}

export function izinWhatsappPaylasimLinki(tedarikci: string, tamUrl: string): string {
  const temizTedarikci = sanitizePermissionText(tedarikci) || "Yetkili";
  const mesaj = `Merhaba, ${temizTedarikci} ürünlerinizi Vixrex vitrinimizde resmi görselleriyle sergileyebilmek için tek tıkla görsel kullanım izni onay bağlantımız: ${tamUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(mesaj)}`;
}


/** Tek hazırlama yolu: otomatik taslak ve esnaf onayında aynı ürün alanları. */
function faturaUrunIstekGirdisi(
 satir: SatirDurumu,
 sira: number,
 degerlendirme: ReturnType<typeof kartDegerlendir>,
 kaynakBelge: FaturaOkumaSonucu | null,
 categories: Array<{ id: string; name: string; product_template_key?: string | null }>,
 yayinIstegi = false,
) {
            const satisFiyati = fiyatSayisi(satir.satisFiyati);
            const katalog = satir.katalog;
            return {
              name: katalog?.resmiAd || satir.ad || satir.model || satir.barkod || satir.hamSatir,
              description: katalog?.aciklama ?? "",
              priceText: satisFiyati === null ? "" : `${satisFiyati} TL`,
              categoryId: satir.kategoriId,
              imageUrls: degerlendirme.gorseller,
              gorselKaynagi: katalog?.kaynak || undefined,
              brand: katalog?.marka || undefined,
              barcode: satir.barkod || undefined,
              stockQuantity: stokSayisi(satir.stok),
              sourceType: "invoice",
              kartDurumu: satir.sonuc,
              stokOnaylandi: satir.stokOnaylandi,
              externalProductId:
                satir.barkod || satir.model
                  ? satir.barkod || satir.model
                  : undefined,
              islemKimligi: kaynakBelge?.islemKimligi || undefined,
              satirSirasi: sira,
              ownerApproved: satir.onayli,
              yayinIstegi,
              purchasePriceAmount: satir.alisBirimFiyat ?? undefined,
              metadata: (() => {
                return {
                  ...(satir.model ? { identifiers: { sku: satir.model } } : {}),
                  ...(katalog ? faturaKatalogMetadatasi(katalog) : {}),
                };
              })(),
              variants: (katalog?.urunVaryantlari ?? []).map((varyant) => ({
                id: varyant.id,
                options: Object.fromEntries(varyant.secenekler.map((secenek) => [secenek.key, secenek.value])),
                barcode: varyant.barkod || undefined,
                imageUrls: varyant.gorseller,
              })),
              sortOrder: sira,
            };
}

export default function InvoiceToProducts({
  storeSlug,
  categories = [],
  onUploaded,
  onClose,
  baslangicIslemKimligi,
  okuyucuHazir = true,
  ornekModu = false,
}: InvoiceToProductsProps) {
  const [adim, setAdim] = useState<"sec" | "okunuyor" | "urunler" | "yaziliyor" | "bitti">(
    "sec",
  );
  const [belge, setBelge] = useState<FaturaOkumaSonucu | null>(null);
  const [satirlar, setSatirlar] = useState<SatirDurumu[]>([]);
  const [kar, setKar] = useState("30");
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [sonuc, setSonuc] = useState<YazmaSonucu | null>(null);
  const [otomatikTaslakRaporu, setOtomatikTaslakRaporu] = useState<{
    kaydedildi: number;
    atlandi: number;
    birlestirmeBekleyen?: number;
  } | null>(null);
  const [alisverisCevaplari, setAlisverisCevaplari] = useState<Record<string, boolean>>({});
  const [oncekiIslemler, setOncekiIslemler] = useState<OncekiIslem[]>([]);
  const [duzeltmeler, setDuzeltmeler] = useState<
    Record<number, { model: string; barkod: string; marka: string }>
  >({});
  const [duzeltilen, setDuzeltilen] = useState<number | null>(null);
  const [baglantiKopyalandi, setBaglantiKopyalandi] = useState(false);
  const dosyaRef = useRef<HTMLInputElement>(null);
  const sonFaturaDosyasi = useRef<File[] | null>(null);
  const kayitSirasi = useRef<Promise<void>>(Promise.resolve());

  const [beklemeAsamasi, setBeklemeAsamasi] = useState<"okunuyor" | "kartlaniyor">("okunuyor");
  const [yuklenenBelge, setYuklenenBelge] = useState<{ sayfa: number; bayt: number; pdf: boolean } | null>(null);
  const [izinYukleniyor, setIzinYukleniyor] = useState(false);
  const [izinLinki, setIzinLinki] = useState<string | null>(null);
  const [izinKopyalandi, setIzinKopyalandi] = useState(false);
  const [izinHata, setIzinHata] = useState<string | null>(null);
  const [okunanOnizlemeSatirlar, setOkunanOnizlemeSatirlar] = useState<FaturaBeklemeSatir[]>([]);
  const [kartFiltre, setKartFiltre] = useState<"tumu" | "hazir" | "kontrol" | "onayli">("tumu");
  const [arkaPlanda, setArkaPlanda] = useState(false);
  const [cekmece, setCekmece] = useState<{ mod: "kart"; index: number } | { mod: "fark" } | null>(null);
  const [suruklemeAktif, setSuruklemeAktif] = useState(false);
  const [yuklenenDosyaAdi, setYuklenenDosyaAdi] = useState<string | null>(null);
  const [yuklenenOnizleme, setYuklenenOnizleme] = useState<string | null>(null);
  const aktifFaturaBeklemesi = useRef<Promise<FaturaOkumaSonucu> | null>(null);
  const faturaBeklemeIptali = useRef<AbortController | null>(null);
  const ornekZamanlayicilar = useRef<number[]>([]);

  const ornekZamanlayicilariTemizle = useCallback(() => {
    for (const id of ornekZamanlayicilar.current) window.clearTimeout(id);
    ornekZamanlayicilar.current = [];
  }, []);

  const ornekFaturaBaslat = useCallback(
    (yavas = false) => {
      if (!ornekModu) return;
      ornekZamanlayicilariTemizle();
      setHata(null);
      setArkaPlanda(false);
      setYuklenenDosyaAdi("Tedarikçi Toptan Tekstil · 28.11.2026");
      setYuklenenBelge({ sayfa: 1, bayt: 412000, pdf: true });
      setOkunanOnizlemeSatirlar([]);
      setBeklemeAsamasi("okunuyor");
      setAdim("okunuyor");

      const ornekOnizleme: FaturaBeklemeSatir[] = [
        { model: "TER0126", ad: "Tutku TER0126 Erkek Thermal Fanila", adet: 4, birim: "adet", birimFiyat: 179.9, barkod: "8690001012601" },
        { model: "TER0125", ad: "Tutku TER0125 Erkek Thermal Tayt", adet: 4, birim: "adet", birimFiyat: 149.5, barkod: "8690001012502" },
        { model: "TER0124", ad: "Tutku TER0124 Erkek Thermal Boxer", adet: 3, birim: "adet", birimFiyat: 98.0, barkod: "8690001012403" },
      ];

      const adimMs = yavas ? 2400 : 950;
      ornekOnizleme.forEach((_, idx) => {
        const t = window.setTimeout(() => {
          setOkunanOnizlemeSatirlar(ornekOnizleme.slice(0, idx + 1));
        }, adimMs * (idx + 1));
        ornekZamanlayicilar.current.push(t);
      });

      const tKart = window.setTimeout(() => {
        setBeklemeAsamasi("kartlaniyor");
      }, adimMs * 4);
      ornekZamanlayicilar.current.push(tKart);

      const tBitir = window.setTimeout(() => {
        const hazirSatirlar: SatirDurumu[] = ornekOnizleme.map((s, idx) =>
          faturaSatiriDurumunuHazirla(
            {
              model: s.model,
              ad: s.ad,
              barkod: s.barkod,
              varyant: idx === 0 ? "Siyah · Uzun Kollu" : idx === 1 ? "Siyah · Termal Alt" : "Siyah · Termal",
              beden: "L",
              marka: "Tutku",
              adet: s.adet,
              birim: s.birim,
              alisBirimFiyat: s.birimFiyat,
              satirToplam: Number(((s.adet ?? 1) * (s.birimFiyat ?? 0)).toFixed(2)),
              guven: idx === 1 ? 0.68 : 0.96,
              sonuc: idx === 1 ? "eksik" : "kanitli",
              katalog: {
                firma: "Tutku",
                kaynakFirma: "Tutku",
                dayanak: "kod",
                izinDurumu: "yok",
                resmiAd: s.ad,
                marka: "Tutku",
                aciklama: "Örnek önizleme ürünü — canlı veritabanına kaydedilmez.",
                gorseller: [],
                gorselAdaylari: [],
                kaynak: "ornek",
              },
              sahipDurumu: {
                satisFiyati: ((s.birimFiyat ?? 0) * 1.3).toFixed(2).replace(".", ","),
                stok: String(s.adet ?? 1),
                stokOnaylandi: true,
                onayli: false,
              },
            },
            "",
          ),
        );
        setBelge({
          tedarikci: "Tedarikçi Toptan Tekstil",
          belgeAdedi: 10,
          belgeToplami: 1611.6,
          satirlar: hazirSatirlar,
        });
        setSatirlar(hazirSatirlar);
        setAdim("urunler");
      }, adimMs * 5 + 400);
      ornekZamanlayicilar.current.push(tBitir);
    },
    [ornekModu, ornekZamanlayicilariTemizle],
  );

  const bekleyenFaturaSonucunuAl = useCallback(
    (ilk: FaturaOkumaSonucu): Promise<FaturaOkumaSonucu> => {
      if (aktifFaturaBeklemesi.current) return aktifFaturaBeklemesi.current;

      const controller = new AbortController();
      faturaBeklemeIptali.current = controller;
      const istek = faturaSonucunuBekle(ilk, {
        slug: storeSlug,
        signal: controller.signal,
        onDurum: (durum) => {
          setBeklemeAsamasi(durum.asama === "kartlaniyor" ? "kartlaniyor" : "okunuyor");
          if (durum.okunanSatirlar && durum.okunanSatirlar.length > 0) {
            setOkunanOnizlemeSatirlar(durum.okunanSatirlar);
          }
        },
      }).finally(() => {
        if (aktifFaturaBeklemesi.current === istek) aktifFaturaBeklemesi.current = null;
        if (faturaBeklemeIptali.current === controller) faturaBeklemeIptali.current = null;
      });
      aktifFaturaBeklemesi.current = istek;
      return istek;
    },
    [storeSlug],
  );

  useEffect(() => () => {
    faturaBeklemeIptali.current?.abort();
    faturaBeklemeIptali.current = null;
    aktifFaturaBeklemesi.current = null;
  }, []);

  const sahipSecimleriniKaydet = useCallback((kaydedilecek: SatirDurumu[]) => {
    if (!belge?.islemKimligi || kaydedilecek.length === 0) return Promise.resolve();
    const islemKimligi = belge.islemKimligi;
    const istek = kayitSirasi.current.catch(() => undefined).then(async () => {
      const cevap = await fetch("/api/fatura-islem", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: storeSlug, islemKimligi,
          satirlar: kaydedilecek.map((satir, sira) => ({
            satirSirasi: sira,
            sahipDurumu: {
              satisFiyati: satir.satisFiyati, stok: satir.stok,
              stokOnaylandi: satir.stokOnaylandi, kategoriId: satir.kategoriId,
              onayli: satir.onayli, esnafGorselleri: satir.esnafGorselleri,
            },
          })),
        }),
      });
      if (!cevap.ok) throw new Error("Değişikliklerin kaydedilemedi. Tekrar dene.");
    });
    kayitSirasi.current = istek;
    return istek;
  }, [belge, storeSlug]);

  const kapat = async () => {
    if (yukleniyor || adim === "okunuyor" || adim === "yaziliyor") return;
    try {
      await sahipSecimleriniKaydet(satirlar);
      onClose?.();
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Değişikliklerin kaydedilemedi.");
    }
  };

  const degerlendirmeler = useMemo(
    () =>
      satirlar.map((satir) =>
        kartDegerlendir({
          satir,
          satisFiyati: fiyatSayisi(satir.satisFiyati),
          stok: stokSayisi(satir.stok),
          esnafGorselleri: satir.esnafGorselleri,
          onaylandi: satir.onayli,
          templateKey: categories.find((kategori) => kategori.id === satir.kategoriId)?.product_template_key,
        }),
      ),
    [satirlar, categories],
  );

  const hazirSayisi = degerlendirmeler.filter(
    (d, i) => d.yayinaHazir && !satirlar[i].ayniAlisverisTekrari,
  ).length;

  /** Faturanın üç beklenen sayısı satırlardan yeniden hesaplanır ve belgedeki
   * değerle karşılaştırılır: tutmayan fark esnafın gözünden saklanmaz. */
  const kontrol = useMemo(() => {
    // Sunucu gibi, miktarlar yalnız aynı ölçüdeyse karşılaştırılabilir.
    const normalizeBirim = (ham: string | undefined) => {
      const birim = (ham ?? "").trim().toLocaleLowerCase("tr-TR").replace(/[.]$/, "");
      return ["ad", "adet", "pcs", "piece"].includes(birim) ? "adet" : birim || "belirtilmedi";
    };
    const miktarGruplari = new Map<string, number>();
    for (const satir of satirlar) {
      const birim = normalizeBirim(satir.birim);
      miktarGruplari.set(birim, (miktarGruplari.get(birim) ?? 0) + (satir.adet ?? 0));
    }
    const karisikBirim = miktarGruplari.size > 1;
    const miktarOzeti = [...miktarGruplari.entries()]
      .map(([birim, miktar]) => `${miktar.toLocaleString("tr-TR")} ${birim}`).join(" + ");
    const adetToplam = satirlar.reduce((toplam, satir) => toplam + (satir.adet ?? 0), 0);
    const tutarToplam = satirlar.reduce((toplam, satir) => toplam + (satir.satirToplam ?? 0), 0);
    const araToplam = belge?.belge?.malBedeli ??
      (belge?.belge?.kdvTutari == null && belge?.belge?.indirimTutari == null
        ? belge?.belgeToplami : null);
    return {
      satirSayisi: satirlar.length,
      adetToplam, miktarOzeti, karisikBirim,
      tutarToplam, araToplam,
      adetTutuyor: belge?.belgeAdedi == null || karisikBirim ? null
        : Math.abs(adetToplam - belge.belgeAdedi) < 0.00001,
      tutarTutuyor: araToplam == null ? null : Math.abs(tutarToplam - araToplam) <= 0.05,
    };
  }, [satirlar, belge]);

  const satirlariHazirla = useCallback(
    (okunan: FaturaOkumaSonucu): SatirDurumu[] =>
      okunan.satirlar.map((satir) => {
        const lunaKategori = satir.katalog?.kategori?.normalize("NFKC").trim().toLocaleLowerCase("tr-TR");
        const kategoriId = lunaKategori
          ? categories.find((kategori) => kategori.name.normalize("NFKC").trim().toLocaleLowerCase("tr-TR") === lunaKategori)?.id ?? ""
          : "";
        return faturaSatiriDurumunuHazirla(satir, kategoriId);
      }),
    [categories],
  );

  useEffect(() => {
    let iptal = false;
    void (async () => {
      try {
        const cevap = await fetch(`/api/fatura-islem?slug=${encodeURIComponent(storeSlug)}`);
        if (!cevap.ok) return;
        const govde = await cevap.json().catch(() => null);
        if (!iptal && govde && Array.isArray(govde.islemler)) {
          setOncekiIslemler(govde.islemler as OncekiIslem[]);
        }
      } catch {
        return;
      }
    })();
    return () => {
      iptal = true;
    };
  }, [storeSlug]);

  useEffect(() => {
    if (adim !== "urunler" || !belge?.islemKimligi || satirlar.length === 0) return;
    const zamanlayici = setTimeout(() => {
      void sahipSecimleriniKaydet(satirlar).catch((err) =>
        setHata(err instanceof Error ? err.message : "Değişikliklerin kaydedilemedi."),
      );
    }, 800);
    return () => clearTimeout(zamanlayici);
  }, [adim, belge?.islemKimligi, satirlar, sahipSecimleriniKaydet]);


  // Faturanın tanımlanabilir HER satırını kalıcı görünmez taslağa kaydeder.
  // Resmî kaynak/fotoğraf bulunmaması veya çelişki, yayın izni değildir.
  // Aynı satır tekrar açılınca güncel kaynak bilgisiyle tekrar kaydedilebilir.
  // Bu akış otomatik satış/yayın onayı VERMEZ.
  const otomatikTaslakRaporunuGoster = useCallback(async (okunan: FaturaOkumaSonucu, hazir: SatirDurumu[]) => {
    setOtomatikTaslakRaporu(okunan.otomatikTaslakRaporu ?? {
      kaydedildi: hazir.filter((satir) => satir.urunId).length,
      atlandi: hazir.filter((satir) => !satir.urunId && !satir.ayniAlisverisTekrari).length,
    });
    if (okunan.taslakKayitUyarisi) setHata(okunan.taslakKayitUyarisi);
    if (hazir.some((satir) => satir.urunId)) await onUploaded();
  }, [onUploaded]);

  async function islemiAc(islemKimligi: string) {
    setHata(null);
    setIzinLinki(null);
    setIzinKopyalandi(false);
    setIzinHata(null);
    setYukleniyor(true);
    try {
      const cevap = await fetch(
        `/api/fatura-islem?slug=${encodeURIComponent(storeSlug)}&islemKimligi=${encodeURIComponent(islemKimligi)}`,
      );
      const govde = await cevap.json().catch(() => null);
      if (!cevap.ok) {
        throw new Error(
          govde && typeof govde.hata === "string" ? govde.hata : "İşlem açılamadı. Tekrar dene.",
        );
      }
      const ilk = govde as FaturaOkumaSonucu;
      if (ilk.hazirlaniyor === true) {
        setBelge(null); setSatirlar([]); setSonuc(null); setBeklemeAsamasi("okunuyor"); setOkunanOnizlemeSatirlar([]);
        setAdim("okunuyor");
        if (ilk.islemKimligi) bekleyenIslemKimliginiKaydet(storeSlug, ilk.islemKimligi);
      }
      const acilan = await bekleyenFaturaSonucunuAl(ilk);
      bekleyenIslemKimliginiSil(storeSlug);
      const hazir = satirlariHazirla(acilan);
      setBelge(acilan);
      setSatirlar(hazir);
      try { await otomatikTaslakRaporunuGoster(acilan, hazir); }
      catch (hata) { setHata(hata instanceof Error ? hata.message : "Otomatik taslak kaydı başarısız."); }
      setAdim("urunler");
    } catch (err) {
      setHata(err instanceof Error ? err.message : "İşlem açılamadı.");
    }
    setYukleniyor(false);
  }

  /** Barkodsuz satırda "aynı ürün mü" sorusunun cevabı. Cevapla birlikte
   * fatura yeniden işlenir: birleştirmede satır var olan karta bağlanır,
   * ayrı denince kart normal yoldan açılır. */
  async function birlestirmeKarariVer(index: number, karar: "birlestir" | "ayri") {
    if (!belge?.islemKimligi || yukleniyor) return;
    setHata(null);
    setYukleniyor(true);
    try {
      const cevap = await fetch("/api/fatura-eslestirme", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: storeSlug,
          islemKimligi: belge.islemKimligi,
          satirSirasi: index,
          karar,
        }),
      });
      const govde = await cevap.json().catch(() => null);
      if (!cevap.ok) {
        throw new Error(
          govde && typeof govde.hata === "string" ? govde.hata : "Karar kaydedilemedi. Tekrar dene.",
        );
      }
      const acilan = govde as FaturaOkumaSonucu;
      const hazir = satirlariHazirla(acilan);
      setBelge(acilan);
      setSatirlar(hazir);
      if (hazir.some((satir) => satir.urunId)) await onUploaded();
      if (acilan.taslakKayitUyarisi) setHata(acilan.taslakKayitUyarisi);
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Karar kaydedilemedi.");
    }
    setYukleniyor(false);
  }

  useEffect(() => {
    const kayitliIslemKimligi = baslangicIslemKimligi || bekleyenIslemKimliginiOku(storeSlug);
    if (!kayitliIslemKimligi) return;
    const zamanlayici = setTimeout(() => void islemiAc(kayitliIslemKimligi), 0);
    return () => clearTimeout(zamanlayici);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baslangicIslemKimligi, storeSlug]);

  async function adaySec(index: number, kaynak: string) {
    if (!belge?.islemKimligi || !kaynak) return;
    setHata(null);
    setDuzeltilen(index);
    try {
      await sahipSecimleriniKaydet(satirlar);
      const cevap = await fetch("/api/fatura-satir-duzelt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: storeSlug,
          islemKimligi: belge.islemKimligi,
          satirSirasi: index,
          secilenKaynak: kaynak,
        }),
      });
      const govde = await cevap.json().catch(() => null);
      if (!cevap.ok) {
        throw new Error(govde && typeof govde.hata === "string" ? govde.hata : "Seçim kaydedilemedi. Tekrar dene.");
      }
      const yeni = govde.satir as FaturaSatiri;
      setSatirlar((oncekiler) =>
        oncekiler.map((satir, i) =>
          i === index ? {
            ...satir, ...yeni,
            onayli: govde.onaySifirlandi ? false : satir.onayli,
            stokOnaylandi: govde.onaySifirlandi ? false : satir.stokOnaylandi,
            ayniAlisverisTekrari: false,
          } : satir,
        ),
      );
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Seçim kaydedilemedi.");
    }
    setDuzeltilen(null);
  }

  async function satiriDuzelt(index: number) {
    const giris = duzeltmeler[index] ?? satirlar[index];
    if (!giris || !belge?.islemKimligi) return;
    setHata(null);
    setDuzeltilen(index);
    try {
      await sahipSecimleriniKaydet(satirlar);
      const cevap = await fetch("/api/fatura-satir-duzelt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: storeSlug,
          islemKimligi: belge.islemKimligi,
          satirSirasi: index,
          model: giris.model,
          barkod: giris.barkod,
          marka: giris.marka,
        }),
      });
      const govde = await cevap.json().catch(() => null);
      if (!cevap.ok) {
        throw new Error(
          govde && typeof govde.hata === "string" ? govde.hata : "Satır düzeltilemedi. Tekrar dene.",
        );
      }
      const yeni = govde.satir as FaturaSatiri;
      setSatirlar((oncekiler) =>
        oncekiler.map((satir, i) =>
          i === index ? {
            ...satir, ...yeni,
            onayli: govde.onaySifirlandi ? false : satir.onayli,
            stokOnaylandi: govde.onaySifirlandi ? false : satir.stokOnaylandi,
            ayniAlisverisTekrari: false,
          } : satir,
        ),
      );
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Satır düzeltilemedi.");
    }
    setDuzeltilen(null);
  }

  const dosyaSecildi = useCallback(
    async (dosyalar: File[]) => {
      setHata(null);
      setIzinLinki(null);
      setIzinKopyalandi(false);
      setIzinHata(null);
      setOtomatikTaslakRaporu(null);
      if (!dosyalar.length || dosyalar.length > MAKS_SAYFA) {
        setHata("Bir faturaya ait en fazla 3 sayfa fotoğrafı seç.");
        return;
      }
      if (dosyalar.reduce((toplam, dosya) => toplam + dosya.size, 0) > MAKS_BAYT) {
        setHata("Sayfa fotoğraflarının toplamı en fazla 4 MB olabilir.");
        return;
      }
      // Esnaf yalnız faturasını seçer. PDF ile fotoğraflar karıştırılmaz.
      const pdfMi = dosyalar[0]?.type === "application/pdf"
        || dosyalar[0]?.name.toLocaleLowerCase("tr-TR").endsWith(".pdf");
      if (pdfMi && dosyalar.length !== 1) {
        setHata("PDF faturayı tek dosya olarak seç.");
        return;
      }
      sonFaturaDosyasi.current = dosyalar;
      setBelge(null);
      setSatirlar([]);
      setSonuc(null);
      setBeklemeAsamasi("okunuyor"); setOkunanOnizlemeSatirlar([]);
      setArkaPlanda(false);
      setYuklenenDosyaAdi(dosyalar[0]?.name || null);
      if (!pdfMi && dosyalar[0] && typeof FileReader !== "undefined") {
        const okuyucu = new FileReader();
        okuyucu.onload = (ev) => {
          if (typeof ev.target?.result === "string") setYuklenenOnizleme(ev.target.result);
        };
        okuyucu.readAsDataURL(dosyalar[0]);
      } else {
        setYuklenenOnizleme(null);
      }
      setYuklenenBelge({
        sayfa: dosyalar.length,
        bayt: dosyalar.reduce((toplam, dosya) => toplam + dosya.size, 0),
        pdf: pdfMi,
      });

      setAdim("okunuyor");

      try {
        const form = new FormData();
        form.append("slug", storeSlug);
        for (const dosya of dosyalar) form.append("dosya", dosya);

        const cevap = await fetch("/api/fatura-oku", { method: "POST", body: form });
        const govde = await cevap.json().catch(() => null);

        if (!cevap.ok) {
          throw new Error(
            govde && typeof govde.hata === "string"
              ? govde.hata
              : "Fatura okunamadı. Tekrar dene.",
          );
        }

        const ilk = govde as FaturaOkumaSonucu;
        if (ilk.hazirlaniyor === true && ilk.islemKimligi) {
          bekleyenIslemKimliginiKaydet(storeSlug, ilk.islemKimligi);
        }
        const okunan = await bekleyenFaturaSonucunuAl(ilk);
        bekleyenIslemKimliginiSil(storeSlug);
        const hazir = satirlariHazirla(okunan);
        setBelge(okunan);
        setSatirlar(hazir);
        try { await otomatikTaslakRaporunuGoster(okunan, hazir); }
        catch (hata) { setHata(hata instanceof Error ? hata.message : "Otomatik taslak kaydı başarısız."); }
        setArkaPlanda(false);
        setAdim("urunler");
      } catch (err) {
        setHata(err instanceof Error ? err.message : "Fatura okunamadı.");
        setAdim("sec");
      }
    },
    [bekleyenFaturaSonucunuAl, otomatikTaslakRaporunuGoster, satirlariHazirla, storeSlug],
  );

  function satirGuncelle(index: number, degisiklik: Partial<SatirDurumu>) {
    setSatirlar((oncekiler) =>
      oncekiler.map((satir, i) => (i === index ? {
        ...satir,
        ...degisiklik,
        onayli: degisiklik.onayli ?? false,
        stokOnaylandi: degisiklik.stokOnaylandi ?? satir.stokOnaylandi,
      } : satir)),
    );
  }

  function karUygula() {
    const oran = Math.max(0, Number(kar) || 0);
    setSatirlar((oncekiler) =>
      oncekiler.map((satir) => {
        if (satir.alisBirimFiyat === null) return satir;
        const hesap = Math.round(satir.alisBirimFiyat * (1 + oran / 100) * 100) / 100;
        return { ...satir, satisFiyati: String(hesap), onayli: false };
      }),
    );
  }

  async function vitriniPaylas() {
    const baglanti = `${window.location.origin}/v/${storeSlug}`;
    try {
      await navigator.clipboard.writeText(baglanti);
      setBaglantiKopyalandi(true);
    } catch {
      setBaglantiKopyalandi(false);
    }
  }

  async function ureticiIzniTalepEt() {
    if (izinYukleniyor || adim === "yaziliyor") return;
    setIzinHata(null);
    setIzinKopyalandi(false);
    const govde = izinTalebiIstekGovdesi(storeSlug, belge?.tedarikci, satirlar);
    if (!govde) {
      setIzinHata("İzin talebi için kayıtlı ürün veya fatura satırı bulunamadı.");
      return;
    }

    setIzinYukleniyor(true);
    try {
      const cevap = await fetch("/api/izin-talebi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(govde),
      });
      const yanit = await cevap.json().catch(() => null);
      if (!cevap.ok || !yanit || typeof yanit.url !== "string" || !yanit.url.trim()) {
        throw new Error(
          yanit && typeof yanit.hata === "string"
            ? yanit.hata
            : "İzin talebi bağlantısı oluşturulamadı.",
        );
      }
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      setIzinLinki(tamIzinBaglantisi(yanit.url, origin));
    } catch (err) {
      setIzinHata(err instanceof Error ? err.message : "İzin talebi oluşturulamadı.");
    } finally {
      setIzinYukleniyor(false);
    }
  }

  async function izinLinkiniKopyala() {
    if (!izinLinki) return;
    try {
      await navigator.clipboard.writeText(izinLinki);
      setIzinKopyalandi(true);
    } catch {
      setIzinKopyalandi(false);
      setIzinHata("Bağlantı panoya kopyalanamadı.");
    }
  }

  function kodTemiz(ham: string): string {
    return ham.toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  async function alisverisCevapla(aday: AyniAlisverisAdayi, ayni: boolean) {
    if (!belge?.islemKimligi) return;
    setHata(null);
    try {
      const cevap = await fetch("/api/fatura-alisveris-teyit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: storeSlug,
          islemKimligi: belge.islemKimligi,
          digerIslemKimligi: aday.islemKimligi,
          ayni,
        }),
      });
      const govde = await cevap.json().catch(() => null);
      if (!cevap.ok) {
        throw new Error(
          govde && typeof govde.hata === "string" ? govde.hata : "Cevabın kaydedilemedi.",
        );
      }
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Cevabın kaydedilemedi.");
      return;
    }

    setAlisverisCevaplari((onceki) => ({ ...onceki, [aday.islemKimligi]: ayni }));
    const ilkKodlar = new Set(aday.satirlar.map((satir) => kodTemiz(satir.kod)).filter(Boolean));
    setSatirlar((oncekiler) =>
      oncekiler.map((satir) => {
        const kod = kodTemiz(satir.model || satir.barkod);
        if (!kod || !ilkKodlar.has(kod)) return satir;
        return ayni
          ? { ...satir, ayniAlisverisTekrari: true, onayli: false, stokOnaylandi: false, stok: "" }
          : { ...satir, ayniAlisverisTekrari: false, stok: satir.adet === null ? "" : String(satir.adet) };
      }),
    );
  }

  /**
   * Esnafın BU düğmeye basması satır bilgilerine açık onaydır.
   * Önce sunucudaki invoice_job_lines.owner_state güncellenir, sonra
   * yalnız kalıcı TASLAK kaydı istenir. Yayınlama ayrı bir eylemdir.
   */
  async function vitrineYaz() {
    const gonderilecek = satirlar
      .map((satir, sira) => ({ satir, sira, degerlendirme: degerlendirmeler[sira] }))
      .filter(({ satir, degerlendirme }) =>
        !satir.ayniAlisverisTekrari && satir.onayli && degerlendirme.onaylanabilir,
      );

    if (gonderilecek.length === 0) return;

    // Önceki satırlarda kaydedilmiş gerçek kararlar korunur.
    // Yalnız esnafın bu düğmeyle onayladığı, yayına uygun satırlar onaylanır.
    const secili = new Set(gonderilecek.map((girdi) => girdi.sira));
    const onaylanan = satirlar.map((satir, index) =>
      secili.has(index) && degerlendirmeler[index].onaylanabilir
        ? { ...satir, onayli: true, stokOnaylandi: stokSayisi(satir.stok) !== null }
        : satir,
    );
    const onayliGonderilecek = gonderilecek.map((girdi) => ({
      ...girdi,
      satir: onaylanan[girdi.sira],
    }));

    setAdim("yaziliyor");
    setHata(null);

    try {
      // DB'de gerçek onay saklanmadan kart yazma isteği gönderilmez.
      await sahipSecimleriniKaydet(onaylanan);
      setSatirlar(onaylanan);
      const istekler = onayliGonderilecek.map(({ satir, sira, degerlendirme }) => ({
        sira,
        // Flutter ile aynı sözleşme: bu adım bilgileri onaylar ve görünmez
        // taslak oluşturur; vitrinde görünürlük ayrı Yayınla adımındadır.
        govde: faturaUrunIstekGirdisi(satir, sira, degerlendirme, belge, categories, false),
      }));
      const birlesenSatirlar: YazmaSonucu["satirlar"] = [];
      let yayinda = 0;
      let hazir = 0;
      let taslak = 0;
      let hatali = 0;
      for (let baslangic = 0; baslangic < istekler.length; baslangic += TOPLU_UST_SINIR) {
        const parca = istekler.slice(baslangic, baslangic + TOPLU_UST_SINIR);
        const cevap = await fetch("/api/products/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug: storeSlug, products: parca.map((istek) => istek.govde) }),
        });
        const govde = await cevap.json().catch(() => null);
        if (!cevap.ok) {
          throw new Error(
            govde && typeof govde.hata === "string" ? govde.hata : "Ürünler kaydedilemedi.",
          );
        }
        if (!govde || !Array.isArray(govde.satirlar)) {
          throw new Error("Ürünler kaydedilemedi.");
        }
        for (const kayit of govde.satirlar as YazmaSonucu["satirlar"]) {
          const genelSira = parca[kayit.sira]?.sira;
          if (genelSira === undefined) throw new Error("Ürün taslağı ile fatura satırı uyuşmuyor.");
          birlesenSatirlar.push({ ...kayit, sira: genelSira });
        }
        yayinda += typeof govde.yayinda === "number" ? govde.yayinda : 0;
        hazir += typeof govde.hazir === "number" ? govde.hazir : 0;
        taslak += typeof govde.taslak === "number" ? govde.taslak : 0;
        hatali += typeof govde.hatali === "number" ? govde.hatali : 0;
      }

      // HTTP 200 veya tamam:true, tek başına ürün yazıldığını ispatlamaz.
      if (birlesenSatirlar.filter((satir) => satir.durum === "yayinda" || satir.durum === "hazir" || satir.durum === "taslak").length < 1) {
        const hata = birlesenSatirlar.map((item) => item.sebep).filter(Boolean).join(" · ");
        throw new Error(hata || "Hiçbir ürün kartı kaydedilemedi. Değişiklikler faturada saklandı.");
      }
      setSonuc({
        toplam: birlesenSatirlar.length,
        yayinda,
        hazir,
        taslak,
        hatali,
        satirlar: birlesenSatirlar,
      });
      setAdim("bitti");
      await onUploaded();
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Ürünler kaydedilemedi.");
      setAdim("urunler");
    }
  }

  /** Sonuç ekranındaki ayrı Yayınla: taslak kalan ürünler sunucuda tekrar
   * okunup görünür yapılır. Kapı kapalıysa ürün taslak kalır, sebep yazar. */
  async function taslaklariYayinla() {
    const taslakIdler = (sonuc?.satirlar ?? [])
      .filter((satir) => satir.durum === "taslak" && satir.id)
      .map((satir) => satir.id as string);
    if (taslakIdler.length === 0 || yukleniyor) return;

    setYukleniyor(true);
    setHata(null);
    try {
      const yayinlananIdler = new Set<string>();
      const hazirIdler = new Set<string>();
      const sebepler = new Map<string, string>();
      let dogrulandi = true;
      for (let baslangic = 0; baslangic < taslakIdler.length; baslangic += TOPLU_UST_SINIR) {
        const parca = taslakIdler.slice(baslangic, baslangic + TOPLU_UST_SINIR);
        const cevap = await fetch("/api/fatura-yayinla", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug: storeSlug, productIds: parca }),
        });
        const govde = await cevap.json().catch(() => null);
        if (!cevap.ok) {
          throw new Error(
            govde && typeof govde.hata === "string" ? govde.hata : "Ürünler yayınlanamadı.",
          );
        }
        dogrulandi = dogrulandi && govde?.tuketiciDogrulamasi === "tamam";
        for (const satir of ((govde?.satirlar ?? []) as Array<{ id: string; durum: string; sebep?: string }>)) {
          if (satir.durum === "yayinda") yayinlananIdler.add(satir.id);
          else if (satir.durum === "hazir") hazirIdler.add(satir.id);
          if (satir.sebep) sebepler.set(satir.id, satir.sebep);
        }
      }
      setSonuc((onceki) => {
        if (!onceki) return onceki;
        const satirlar = onceki.satirlar.map((satir) => {
          if (!satir.id) return satir;
          if (hazirIdler.has(satir.id)) {
            return {
              ...satir,
              durum: "hazir",
              sebep: sebepler.get(satir.id)
                ?? "Kart hazır; üretici görsel izni doğrulanınca vitrinde görünecek.",
            };
          }
          if (satir.durum !== "taslak" || !yayinlananIdler.has(satir.id)) {
            const yeniSebep = sebepler.get(satir.id);
            return yeniSebep ? { ...satir, sebep: yeniSebep } : satir;
          }
          return { ...satir, durum: "yayinda", sebep: undefined };
        });
        const yayinda = satirlar.filter((satir) => satir.durum === "yayinda").length;
        return {
          ...onceki,
          tuketiciDogrulandi: dogrulandi,
          yayinda,
          hazir: satirlar.filter((satir) => satir.durum === "hazir").length,
          taslak: satirlar.filter((satir) => satir.durum === "taslak").length,
          satirlar,
        };
      });
      await onUploaded();
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Ürünler yayınlanamadı.");
    } finally {
      setYukleniyor(false);
    }
  }

  function bastanBasla() {
    setAdim("sec");
    setBelge(null);
    setSatirlar([]);
    setSonuc(null);
    setOtomatikTaslakRaporu(null);
    setYuklenenBelge(null);
    setHata(null);
    setIzinLinki(null);
    setIzinKopyalandi(false);
    setIzinHata(null);
    if (dosyaRef.current) dosyaRef.current.value = "";
  }

  // ─── 1. Fatura seç ─────────────────────────────────────────────

  const gecmisFaturalar = oncekiIslemler.filter((islem) => islem.satirSayisi > 0);
  const okumaDevamEdiyor = adim === "okunuyor" || arkaPlanda;

  const ustAdimSec = (hedef: "sec" | "okunuyor" | "urunler") => {
    if (hedef === "sec") {
      if (adim === "okunuyor") setArkaPlanda(true);
      setAdim("sec");
    } else if (hedef === "okunuyor" && okumaDevamEdiyor) {
      setArkaPlanda(false);
      setAdim("okunuyor");
    } else if (hedef === "urunler" && satirlar.length > 0) {
      setAdim("urunler");
    }
  };

  const arkaPlanKapsulu = arkaPlanda ? (
    <button
      type="button"
      className="fatura-bg-kapsul"
      onClick={() => {
        setArkaPlanda(false);
        setAdim(satirlar.length > 0 && !aktifFaturaBeklemesi.current ? "urunler" : "okunuyor");
      }}
    >
      <span className="fatura-enerji-nokta" aria-hidden="true" />
      <span>
        <strong>
          {beklemeAsamasi === "kartlaniyor"
            ? "Görseller ve katalog eşleştiriliyor…"
            : "Fatura okunuyor…"}
        </strong>
        <span>
          {okunanOnizlemeSatirlar.length > 0
            ? `${okunanOnizlemeSatirlar.length} satır okundu · Canlı izlemek için dokun`
            : "Canlı izlemek için dokun"}
        </span>
      </span>
    </button>
  ) : null;

  if (adim === "sec") {
    return (
      <div className="fatura-akis">
        <Fatura3DKristalSahne asama={1} enerji={0.55} />
        <div className="fatura-okuma-vinyet vignette-layer" aria-hidden="true" />
        <FaturaAkisBasligi
          adim={adim}
          baslik=""
          aciklama=""
          onAdimSec={ustAdimSec}
          okumaAktif={okumaDevamEdiyor}
          kartHazir={satirlar.length > 0}
        />

        {hata && <p className="fatura-hata" role="alert">{hata}</p>}

        <div className="fatura-yukleme-grid grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <section className="fatura-yukleme-portal spatial-drop lg:col-span-8 rounded-[30px] p-6 sm:p-9 text-center relative overflow-hidden group">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-500/10 text-sky-400 text-xs font-semibold tracking-wide uppercase mb-6 fatura-adim-etiket">
                <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse fatura-enerji-nokta" aria-hidden="true" />
                Aşama 1 / 3 · Fatura Girişi
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight max-w-xl mx-auto fatura-portal-baslik">
                Fatura fotoğrafı veya PDF&apos;ini <span className="bg-gradient-to-r from-sky-400 to-blue-500 bg-clip-text text-transparent">içeri bırak</span>
              </h2>
              <p className="fatura-aciklama text-slate-400 text-sm mt-3 max-w-lg mx-auto">
                Alış faturandaki ürünleri satır satır çıkarır, resmî katalog görseli ve kâr marjlı satış fiyatı önerisiyle ürün kartlarına dönüştürür.
              </p>

              {!okuyucuHazir && <p className="fatura-aciklama text-amber-300 text-xs mt-3">Fotoğraf okuyucu şu an hazır değil.</p>}

              <label
                className={`fatura-dosya-sec mt-8 mx-auto max-w-md rounded-2xl border-2 border-dashed border-sky-400/30 group-hover:border-sky-400/70 bg-[#050D20]/60 p-8 transition-all duration-300 block cursor-pointer${!okuyucuHazir ? " fatura-dosya-kapali opacity-50 cursor-not-allowed" : ""}${suruklemeAktif ? " fatura-dosya-surukle border-sky-400 shadow-lg shadow-sky-500/20" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (okuyucuHazir) setSuruklemeAktif(true);
                }}
                onDragLeave={() => setSuruklemeAktif(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setSuruklemeAktif(false);
                  if (!okuyucuHazir) return;
                  const dosyalar = Array.from(e.dataTransfer.files ?? []);
                  if (dosyalar.length) void dosyaSecildi(dosyalar);
                }}
              >
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-sky-500/20 to-blue-600/20 flex items-center justify-center text-sky-400 mb-4 group-hover:scale-110 transition-transform fatura-dosya-ikon" aria-hidden="true">
                  <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                </div>
                <strong className="text-base font-bold text-white block">Fatura fotoğrafı veya PDF seç</strong>
                <span className="text-xs text-slate-400 mt-1 block">1–3 sayfa · en fazla 4 MB · Sürükle bırak veya dokun</span>
                <span className="btn-primary mt-5 px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/></svg>
                  Dosya Seç
                </span>
                <input
                  aria-label="Fatura fotoğrafı veya PDF seç"
                  aria-describedby="fatura-veri-aktarim-bilgisi"
                  disabled={!okuyucuHazir}
                  ref={dosyaRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  multiple
                  onChange={(e) => {
                    const dosyalar = Array.from(e.target.files ?? []);
                    if (dosyalar.length) void dosyaSecildi(dosyalar);
                  }}
                />
              </label>

              {ornekModu && (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => ornekFaturaBaslat(false)}
                    className="btn-primary px-6 py-3 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    Örnek Faturayla Başlat
                  </button>
                  <button
                    type="button"
                    onClick={() => ornekFaturaBaslat(true)}
                    className="btn-ghost px-5 py-3 rounded-2xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    Yavaş Akış (Uzun Bekleme)
                  </button>
                </div>
              )}

              <div className="fatura-gizlilik-notu mt-7 pt-6 border-t border-white/5 text-left flex flex-col gap-2.5 text-xs text-slate-400 max-w-xl mx-auto">
                <div className="flex items-start gap-3">
                  <svg className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                  <p className="leading-relaxed">
                    <strong className="text-slate-300 font-semibold">Sıfır İhlal Güvencesi:</strong> Alış fiyatı, VKN, iskonto ve ETTN yalnızca senin kontrolün içindir; tüketici vitrininde veya üretici izin bağlantısında asla paylaşılmaz.
                  </p>
                </div>
                <p id="fatura-veri-aktarim-bilgisi" className="text-[11px] text-slate-400/90 leading-relaxed pl-8">
                  Yüklediğin belge yalnızca ürün satırlarını okumak ve ürün kartlarını hazırlamak amacıyla güvenli şekilde işlenir.
                  Belgede tedarikçi veya diğer kişilere ait bilgiler bulunabileceğinden, yalnız bu işlem için gerekli belgeyi yükleyin.
                </p>
                {onClose && (
                  <div className="pl-8 pt-1">
                    <button type="button" className="btn-ghost fatura-ikincil px-4 py-2 rounded-xl text-xs font-semibold" onClick={() => void kapat()}>
                      Vazgeç
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          <aside className="fatura-onceki glass lg:col-span-4 flex flex-col gap-5 rounded-[28px] p-6">
            <div className="fatura-onceki-ust flex items-center justify-between pb-4 border-b border-white/5">
              <div>
                <h4 className="text-sm font-bold text-white tracking-tight">Devam edebileceğin faturalar</h4>
                <p className="fatura-aciklama text-xs text-slate-400 mt-0.5">
                  Yarım kalan kayıtlar doğrudan kartlara açılır
                </p>
              </div>
              <span className="fatura-onceki-sayac w-6 h-6 rounded-full bg-white/10 text-xs font-bold text-white flex items-center justify-center">
                {gecmisFaturalar.length}
              </span>
            </div>

            {gecmisFaturalar.length > 0 ? (
              <ul className="flex flex-col gap-2.5">
                {gecmisFaturalar.map((islem) => (
                  <li key={islem.islemKimligi} className="flex items-center justify-between p-3.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] transition-colors border border-white/5">
                    <div className="fatura-onceki-meta min-w-0 pr-3">
                      <span className="fatura-onceki-ad block text-xs font-bold text-white truncate">{islem.tedarikci || "Fatura kaydı"}</span>
                      <span className="fatura-onceki-alt block text-[11px] text-slate-400 mt-0.5 font-mono">
                        {islem.satirSayisi} satır · {new Date(islem.olusturma).toLocaleDateString("tr-TR")}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 hover:text-white text-xs font-bold transition-colors whitespace-nowrap"
                      onClick={() => void islemiAc(islem.islemKimligi)}
                      disabled={yukleniyor}
                    >
                      Aç →
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="fatura-onceki-bos text-center py-8 text-xs text-slate-500">
                Henüz yarım kalan faturan yok. İlk faturanı soldan yükleyebilirsin.
              </div>
            )}
          </aside>
        </div>

        {arkaPlanKapsulu}
      </div>
    );
  }

  // ─── 2. Hazırlanıyor ───────────────────────────────────────────

  if (adim === "okunuyor") {
    const dosyaOzeti = yuklenenBelge
      ? `${yuklenenBelge.sayfa} ${yuklenenBelge.pdf ? "sayfa PDF" : yuklenenBelge.sayfa > 1 ? "sayfa fotoğraf" : "fotoğraf"} · ${(yuklenenBelge.bayt / (1024 * 1024)).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`
      : null;
    return (
      <div className="fatura-akis">
        <FaturaAkisBasligi
          adim={adim}
          baslik={
            beklemeAsamasi === "kartlaniyor"
              ? "Ürün görselleri ve katalog bilgileri eşleştiriliyor"
              : "Belgedeki bilgiler çözülüyor"
          }
          aciklama="Okunan her ürün satırı, adet ve alış tutarı aşağıya canlı olarak akar. Aynı faturayı tekrar yüklemene gerek yok."
          onAdimSec={ustAdimSec}
          okumaAktif={true}
          kartHazir={satirlar.length > 0}
        />

        <div className="fatura-okuma-sahne page-view relative rounded-[28px] overflow-hidden">
          <Fatura3DKristalSahne
            asama={beklemeAsamasi === "kartlaniyor" ? 2 : 1}
            darbeSayaci={okunanOnizlemeSatirlar.length}
            enerji={1}
          />
          <div className="fatura-okuma-vinyet vignette-layer" aria-hidden="true" />
          <div className="fatura-okuma relative z-10 flex flex-col items-center text-center py-4">
            <FaturaCanliAkisPaneli
              asama={beklemeAsamasi}
              okunanSatirlar={okunanOnizlemeSatirlar}
              dosyaAdi={yuklenenDosyaAdi}
              dosyaOnizleme={yuklenenOnizleme}
              dosyaOzeti={dosyaOzeti}
              onArkaPlanaAl={() => {
                setArkaPlanda(true);
                setAdim("sec");
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  // ─── 4. Sonuç ──────────────────────────────────────────────────

  if (adim === "bitti" && sonuc) {
    const sonucKartlari: FaturaSonucKarti[] = [];
    for (const satir of sonuc.satirlar) {
      if (satir.durum !== "yayinda" && satir.durum !== "hazir") continue;
      const yerel = satirlar[satir.sira];
      if (!yerel) continue;
      sonucKartlari.push({
        sira: satir.sira, ad: yerel.katalog?.resmiAd || yerel.ad, fiyat: yerel.satisFiyati,
        gorsel: onizlemeKartiGorseli(satir.gorsel), durum: satir.durum === "hazir" ? "hazir" : "yayinda",
      });
    }
    const hazirSonucSayisi = sonuc.hazir ?? sonuc.satirlar.filter((satir) => satir.durum === "hazir").length;
    const baslik = sonuc.yayinda > 0
      ? sonuc.tuketiciDogrulandi ? "Vitrin hazır" : "Yayın kaydı alındı"
      : hazirSonucSayisi > 0
        ? "Kartlar hazır — üretici izni bekleniyor"
        : "Onaylı kartların yayınlanmaya hazır";
    return (
      <div className="fatura-akis">
        <FaturaAkisBasligi
          adim={adim}
          baslik={baslik}
          yayinDogrulandi={sonuc.tuketiciDogrulandi && sonuc.yayinda > 0}
          aciklama={sonuc.yayinda > 0
            ? sonuc.tuketiciDogrulandi ? "Ürünlerin satış fiyatlarıyla vitrinde görünüyor. Vitrinini açıp kontrol edebilirsin."
              : "Ürünlerin yayın kaydı alındı. Tüketici görünümü henüz doğrulanamadı; vitrini açıp kontrol et."
            : hazirSonucSayisi > 0
              ? "Kartlar hazırlandı. Üretici görsel izni doğrulanınca vitrinde görünecek; şu an tüketiciye gösterilmiyor."
              : "Bilgilerin taslak olarak kaydedildi. Ürünleri vitrinde göstermek için yayınla."}
          onAdimSec={ustAdimSec}
          kartHazir={satirlar.length > 0}
        />
        <FaturaIslemSonucu sonuc={sonuc} kartlar={sonucKartlari} storeSlug={storeSlug} hata={hata}
          yukleniyor={yukleniyor} baglantiKopyalandi={baglantiKopyalandi}
          onYayinla={() => void taslaklariYayinla()} onPaylas={() => void vitriniPaylas()}
          onKartlaraDon={() => setAdim("urunler")} onYeniFatura={bastanBasla}
          onClose={onClose ? () => void kapat() : undefined} />
      </div>
    );
  }

  // ─── 3. Ürünler (yazma sırasında kilitli hâliyle aynı ekran) ───

  const yaziliyor = adim === "yaziliyor";
  const kanitliSayisi = satirlar.filter((satir) => satir.sonuc === "kanitli").length;
  const kontrolSayisi = satirlar.length - kanitliSayisi;
  const onayliSayisi = satirlar.filter((satir) => satir.onayli).length;
  const bekleyenSatir = satirlar.length - hazirSayisi;
  const ozet = belge?.sonucOzeti;
  const izinAliciAdi = izinAliciAdiCoz(belge?.tedarikci, satirlar).aliciAdi;

  const gorunenSatirlar = satirlar
    .map((satir, index) => ({ satir, index }))
    .filter(({ satir }) => {
      if (kartFiltre === "hazir") return satir.sonuc === "kanitli";
      if (kartFiltre === "kontrol") return satir.sonuc !== "kanitli";
      if (kartFiltre === "onayli") return satir.onayli;
      return true;
    });

  const cekmeceSatir = cekmece?.mod === "kart" ? satirlar[cekmece.index] : undefined;
  const cekmeceDegerlendirme = cekmece?.mod === "kart" ? degerlendirmeler[cekmece.index] : undefined;

  return (
    <div className="fatura-akis">
      <FaturaAkisBasligi
        adim={adim}
        baslik={`${satirlar.length} Ürün Kartı Hazır`}
        aciklama="Satış fiyatlarını belirle ve yayınlamak istediğin kartları onayla. Bilgilerin önce taslak olarak kaydedilir."
        onAdimSec={ustAdimSec}
        okumaAktif={okumaDevamEdiyor}
        kartHazir={satirlar.length > 0}
      />

      {/* Cam Üst Araç Çubuğu + Kâr Marjı + Filtreler */}
      <section className="fatura-arac-karti glass rounded-[24px] p-5 mb-7">
        <div className="fatura-arac-ust flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400/20 to-teal-500/20 flex items-center justify-center text-emerald-400 shrink-0">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div>
              <div className="fatura-kart-baslik-satir flex items-center gap-2">
                <h3 className="text-base font-extrabold text-white tracking-tight">{satirlar.length} Ürün Kartı Hazırlandı</h3>
                {otomatikTaslakRaporu && (
                  <span className="fatura-taslak-rozet px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-semibold">Taslak kaydedildi</span>
                )}
              </div>

              {otomatikTaslakRaporu && (
                <p role="status" className="fatura-aciklama text-xs text-slate-400 mt-1">
                  {otomatikTaslakRaporu.kaydedildi} ürün görünmez taslak olarak kaydedildi.
                  {(otomatikTaslakRaporu.birlestirmeBekleyen ?? 0) > 0
                    ? ` ${otomatikTaslakRaporu.birlestirmeBekleyen} satır için "aynı ürün mü" cevabın bekleniyor; kart açılmadı.`
                    : ""}
                  {otomatikTaslakRaporu.atlandi > 0 ? ` ${otomatikTaslakRaporu.atlandi} satır kaydedilemedi.` : ""}
                </p>
              )}

              <div className="fatura-meta-serit text-xs text-slate-400 flex items-center gap-2 mt-1">
                {belge && belge.belgeAdedi !== null && (
                  <span>Belgede toplam miktar: {belge.belgeAdedi}</span>
                )}
                {belge && belge.belgeToplami !== null && (
                  <>
                    <span>·</span>
                    <span>{paraYaz(belge.belgeToplami)} alış toplamı</span>
                  </>
                )}
                {(kontrol.adetTutuyor === false || kontrol.tutarTutuyor === false) && (
                  <>
                    <span>·</span>
                    <button
                      type="button"
                      className="fatura-fark-buton text-amber-300 underline font-semibold cursor-pointer"
                      onClick={() => setCekmece({ mod: "fark" })}
                    >
                      Belge farkını incele
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="fatura-arac-butonlar flex items-center gap-3 flex-wrap">
            <label className="fatura-kar-grup flex items-center gap-2 glass-light rounded-xl px-3 py-1.5 border border-white/5">
              <span className="text-xs text-slate-400 font-medium">Alışa</span>
              <span className="fatura-kar-kutu flex items-center gap-1">
                <span className="fatura-kar-yuzde text-xs font-bold text-sky-400">+%</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={kar}
                  aria-label="Alış fiyatının üzerine kâr yüzdesi"
                  onChange={(e) => setKar(e.target.value)}
                  disabled={yaziliyor}
                  className="w-12 bg-transparent text-xs font-bold text-white text-center focus:outline-none"
                />
              </span>
              <button
                type="button"
                className="fatura-kar-uygula text-[11px] font-bold text-sky-400 hover:text-white px-2 py-0.5 rounded bg-sky-500/20 transition-colors cursor-pointer"
                onClick={karUygula}
                disabled={yaziliyor}
              >
                Uygula
              </button>
            </label>

            <button
              type="button"
              className="btn-ghost fatura-birincil px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
              disabled={yaziliyor || !degerlendirmeler.some((d, i) => d.onaylanabilir && !satirlar[i].ayniAlisverisTekrari)}
              onClick={() => setSatirlar((oncekiler) => oncekiler.map((satir, index) =>
                degerlendirmeler[index].onaylanabilir && !satir.ayniAlisverisTekrari && !(satir.birlestirmeAdayi && !satir.urunId)
                  ? { ...satir, onayli: true }
                  : satir))}
            >
              Hazırları Onayla
            </button>

            <button
              type="button"
              className="btn-ghost fatura-ikincil px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition-all cursor-pointer"
              disabled={yaziliyor || !satirlar.some((satir) => satir.onayli)}
              onClick={() => setSatirlar((oncekiler) => oncekiler.map((satir) => ({ ...satir, onayli: false })))}
            >
              Onayları kaldır
            </button>
          </div>
        </div>

        <div className="fatura-filtre-serit">
          <div className="fatura-filtre-grup" role="group" aria-label="Kart filtreleri">
            {[
              { k: "tumu" as const, etiket: `Tümü (${satirlar.length})` },
              { k: "hazir" as const, etiket: `Hazır (${kanitliSayisi})` },
              { k: "kontrol" as const, etiket: `Kontrol (${kontrolSayisi})` },
              { k: "onayli" as const, etiket: `Onaylı (${onayliSayisi})` },
            ].map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setKartFiltre(f.k)}
                className={`fatura-filtre-hap${kartFiltre === f.k ? " fatura-filtre-hap--aktif" : ""}`}
              >
                {f.etiket}
              </button>
            ))}
          </div>
          <p className="fatura-aciklama">
            Faturadaki tutar <strong>alış fiyatıdır</strong>; satış fiyatı yerine geçmez. Satış fiyatını belirleyip onayla.
          </p>
        </div>
      </section>

      {belge?.belgeUyarisi && (
        <p className="fatura-hata" role="status">
          Belge kontrolü: {belge.belgeUyarisi}
        </p>
      )}

      <ul className="fatura-kontrol" role="status">
        <li>
          <strong>{kontrol.satirSayisi}</strong> ürün satırı bulundu
        </li>
        <li className={kontrol.adetTutuyor === false ? "fatura-kontrol-farkli" : undefined}>
          <strong>{kontrol.miktarOzeti || "—"}</strong> fatura miktarı
          {kontrol.karisikBirim && <> — farklı ölçü birimleri toplanmadı</>}
          {kontrol.adetTutuyor === false && <> — belgede toplam {belge?.belgeAdedi} yazıyor</>}
        </li>
        <li className={kontrol.tutarTutuyor === false ? "fatura-kontrol-farkli" : undefined}>
          <strong>{paraYaz(kontrol.tutarToplam)}</strong> ürün satırları toplamı (KDV hariç)
          {kontrol.tutarTutuyor === false && (
            <> — belgede KDV hariç ara toplam {paraYaz(kontrol.araToplam ?? null)}</>
          )}
          {kontrol.tutarTutuyor === null && <> — belge ara toplamıyla karşılaştırılamadı</>}
        </li>
      </ul>

      {(belge?.ayniAlisveris ?? []).map((aday) => (
        <div key={aday.islemKimligi} className="fatura-hata" role="status">
          <p>
            Bu belge, daha önce yüklediğin{aday.belgeNo ? ` ${aday.belgeNo} numaralı` : ""}
            {aday.belgeTarihi ? ` ${aday.belgeTarihi} tarihli` : ""} belgeyle aynı alışveriş olabilir.{" "}
            {aday.sebep} Aynı alışverişse adetler ikinci kez eklenmez.
          </p>
          {alisverisCevaplari[aday.islemKimligi] === undefined ? (
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem", flexWrap: "wrap" }}>
              <button type="button" className="fatura-ikincil" onClick={() => alisverisCevapla(aday, true)}>
                Evet, aynı alışveriş
              </button>
              <button type="button" className="fatura-ikincil" onClick={() => alisverisCevapla(aday, false)}>
                Hayır, ayrı alışveriş
              </button>
            </div>
          ) : (
            <p style={{ marginTop: "0.35rem" }}>
              {alisverisCevaplari[aday.islemKimligi]
                ? "Aynı alışveriş olarak kaydedildi."
                : "Ayrı alışveriş olarak kaydedildi."}
            </p>
          )}
        </div>
      ))}

      {ozet && (
        <ul className="fatura-ozet-satirlari">
          <li><strong>{ozet.kanitli ?? 0}</strong> kanıtlı</li>
          <li><strong>{ozet.eksik ?? 0}</strong> eksik bilgi</li>
          <li><strong>{ozet.celiski ?? 0}</strong> çelişki</li>
          <li><strong>{ozet.izYok ?? 0}</strong> iz bulunamadı</li>
        </ul>
      )}

      {hata && <p className="fatura-hata" role="alert">{hata}</p>}

      {/* Eşit Yükseklikli Cam Ürün Kartları Izgarası (grid-cols-1 md:grid-cols-2 lg:grid-cols-3) */}
      <div className="fatura-izgara grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
        {gorunenSatirlar.length === 0 ? (
          <div className="fatura-onceki-bos text-center py-12 text-xs text-slate-500" style={{ gridColumn: "1 / -1" }}>
            Bu filtrede gösterilecek ürün kartı yok.
          </div>
        ) : (
          gorunenSatirlar.map(({ satir, index }) => {
            const degerlendirme = degerlendirmeler[index];
            const bilgi = durumBilgisi(satir);
            const katalog = satir.katalog;
            const urunBilgileri = katalog
              ? buildProductDetailFacts({ metadata: faturaKatalogMetadatasi(katalog) })
              : [];
            const dusukGuven = satir.guven < GUVEN_ESIGI;
            const kartGorseli = onizlemeKartiGorseli(satir.gorsel);
            const satisSayi = fiyatSayisi(satir.satisFiyati);
            const karOrani =
              satisSayi !== null && satir.alisBirimFiyat !== null && satir.alisBirimFiyat > 0
                ? Math.round(((satisSayi - satir.alisBirimFiyat) / satir.alisBirimFiyat) * 100)
                : null;
            const rozetSinif = satir.onayli
              ? "fatura-rozet fatura-rozet--onayli"
              : satir.sonuc === "kanitli" && !dusukGuven
                ? "fatura-rozet"
                : "fatura-rozet fatura-rozet--kontrol";
            const rozetYazi = satir.onayli
              ? "✓ Onaylandı"
              : dusukGuven
                ? "Kontrol et"
                : KART_DURUM_ETIKETI[satir.sonuc];

            return (
              <article
                key={`${satir.model}-${satir.barkod}-${index}`}
                id={`card-${index}`}
                className={`fatura-kart product-card fatura-kart-${satir.sonuc}${satir.onayli ? " fatura-kart-onayli product-card-approved" : ""}`}
                aria-label={katalog?.resmiAd || satir.ad || satir.model}
              >
                <div className="fatura-kart-medya relative w-full aspect-[4/3] bg-slate-900/60 overflow-hidden group">
                  {kartGorseli ? (
                    <Image
                      className="fatura-kart-gorsel w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      src={kartGorseli}
                      alt={katalog?.resmiAd || satir.ad}
                      width={360}
                      height={270}
                      loading="lazy"
                      unoptimized
                    />
                  ) : (
                    <div className="fatura-kart-gorselsiz w-full h-full flex items-center justify-center text-xs text-slate-500 bg-slate-900/80">
                      {yukleniyor || belge?.aramaSuruyor ? "Görsel hazırlanıyor" : "Görsel bulunamadı"}
                    </div>
                  )}

                  <div className="fatura-kart-ust-katman absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between pointer-events-none">
                    <span className={`${rozetSinif} px-2.5 py-1 rounded-full text-[11px] font-bold backdrop-blur-md shadow-md ${satir.onayli ? "bg-emerald-500/90 text-white" : satir.sonuc === "kanitli" && !dusukGuven ? "bg-slate-900/80 text-sky-300 border border-white/10" : "bg-amber-500/80 text-white"}`}>
                      {rozetYazi}
                    </span>
                    <button
                      type="button"
                      className="fatura-kart-menu-btn pointer-events-auto w-7 h-7 rounded-full bg-slate-900/80 hover:bg-slate-800 text-slate-300 flex items-center justify-center text-xs backdrop-blur-md transition-colors cursor-pointer"
                      onClick={() => setCekmece({ mod: "kart", index })}
                      title="Detay ve kod düzeltme"
                      aria-label={`${katalog?.resmiAd || satir.ad} detaylarını aç`}
                    >
                      •••
                    </button>
                  </div>

                  {satir.adet !== null && (
                    <span className="fatura-kart-adet-hap absolute bottom-3 left-3.5 px-2.5 py-0.5 rounded-lg bg-black/60 backdrop-blur-md text-white text-[11px] font-mono font-semibold">
                      {satir.adet}{satir.birim?.trim() ? ` ${satir.birim.trim()}` : " adet"}
                    </span>
                  )}
                </div>

                <div className="fatura-kart-govde p-5 flex flex-col flex-1 justify-between gap-4">
                  <div>
                    <div className="fatura-kart-kod-satir flex items-center justify-between text-[11px] text-slate-400 font-mono mb-1.5">
                      <span className="fatura-model">{satir.model || satir.barkod || "ÜRÜN"}</span>
                      <span>{[satir.beden, satir.varyant].filter(Boolean).join(" · ")}</span>
                    </div>

                    <div className="fatura-ad text-sm font-bold text-white leading-snug line-clamp-2">{katalog?.resmiAd || satir.ad}</div>

                    <button
                      type="button"
                      className="fatura-detay-serit text-xs text-sky-400 hover:text-sky-300 font-medium mt-1.5 flex items-center gap-1 cursor-pointer"
                      onClick={() => setCekmece({ mod: "kart", index })}
                    >
                      <span>
                        {satir.birlestirmeAdayi && !satir.urunId
                          ? "Vitrinde benzer kart var — seçim yap"
                          : bilgi.detay}
                      </span>
                      <strong>Detay</strong>
                    </button>
                  </div>

                  {satir.birlestirmeAdayi && !satir.urunId && (
                    <div className="fatura-birlestir-kutu" role="status">
                      <p>
                        Vitrinde aynı ürün olabilecek bir kart var:{" "}
                        <strong>{satir.birlestirmeAdayi.ad || "kayıtlı ürün"}</strong>. Barkod okunmadığı
                        için aynı ürün olduğu kanıtlanamadı; bu yüzden kart açılmadan önce sana soruyoruz.
                      </p>
                      <div className="fatura-birlestir-butonlar">
                        <button
                          type="button"
                          className="fatura-ikincil"
                          onClick={() => void birlestirmeKarariVer(index, "birlestir")}
                          disabled={yaziliyor || yukleniyor}
                        >
                          Aynı ürün — kartları birleştir
                        </button>
                        <button
                          type="button"
                          className="fatura-ikincil"
                          onClick={() => void birlestirmeKarariVer(index, "ayri")}
                          disabled={yaziliyor || yukleniyor}
                        >
                          Farklı ürün — ayrı kart aç
                        </button>
                      </div>
                    </div>
                  )}

                  <details className="fatura-duzelt">
                    <summary>Kaynak, fotoğraf ve ürün bilgileri</summary>

                    {(satir.celiski?.adaylar.length ?? 0) > 0 && (
                      <ul className="fatura-adaylar">
                        {satir.celiski?.adaylar.map((aday) => (
                          <li key={aday.kaynak}>
                            {aday.kaynak ? (
                              <a href={aday.kaynak} target="_blank" rel="noreferrer">{aday.ad}</a>
                            ) : (
                              aday.ad
                            )}
                            {aday.kaynak && Array.isArray(aday.gorseller) && (
                              <button
                                type="button"
                                onClick={() => void adaySec(index, aday.kaynak)}
                                disabled={yaziliyor || duzeltilen !== null}
                              >
                                Bunu seç
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {katalog ? (
                      <div className="fatura-eslesme">
                        <a href={katalog.kaynak} target="_blank" rel="noreferrer">Kaynak</a>
                        {" · "}
                        {katalog.kaynakFirma}
                        {" · "}
                        {katalog.dayanak === "barkod" ? "barkod" : katalog.dayanak === "ad" ? "ürün adı" : "ürün kodu"}
                        {" · "}
                        {degerlendirme.gorseller.length} fotoğraf
                        {" · "}
                        {katalog.izinDurumu === "var"
                          ? "üretici izni var"
                          : "üretici fotoğrafı — izin doğrulanınca vitrinde görünür"}
                      </div>
                    ) : (
                      <div className="fatura-eslesme fatura-eslesme-yok">
                        Resmî ürün kaynağı bulunamadı. Kart faturadaki bilgilerle taslak olarak korunur.
                      </div>
                    )}

                    {katalog?.aciklama ? (
                      <p className="fatura-aciklama" style={{ marginTop: "0.4rem" }}>{katalog.aciklama}</p>
                    ) : katalog ? (
                      <div className="fatura-durum">Kaynaktan açıklama gelmedi.</div>
                    ) : null}

                    {urunBilgileri.length > 0 && (
                      <section className="mt-2 rounded-xl border border-white/10 p-2.5" aria-label="Ürün bilgileri">
                        <h4 className="mb-1.5 text-xs font-bold text-white">Ürün bilgileri</h4>
                        <dl className="grid gap-1.5 text-xs">
                          {urunBilgileri.map((ozellik, sira) => (
                            <div key={`${ozellik.key}-${sira}`} className="grid grid-cols-[minmax(80px,0.65fr)_minmax(0,1fr)] gap-2">
                              <dt className="font-semibold text-slate-400">{ozellik.label}</dt>
                              <dd className="break-words text-slate-100">{ozellik.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    )}

                    {katalog?.dogrulamaDurumu && (
                      <p className="fatura-durum" style={{ marginTop: "0.35rem" }}>
                        Katalog doğrulaması: {katalog.dogrulamaDurumu}
                      </p>
                    )}
                  </details>

                  {/* Alt Sabit Fiyat + Onay Bloğu */}
                  <div className="fatura-kart-alt pt-4 border-t border-white/5 flex flex-col gap-3">
                    <div className="fatura-fiyat-izgara grid grid-cols-2 gap-3">
                      <div className="fatura-alis-kutu bg-black/30 rounded-xl p-2.5 border border-white/5">
                        <span className="text-[10px] text-slate-400 font-medium block">Alış</span>
                        <strong className="text-xs font-bold text-slate-200 font-mono block mt-0.5">{paraYaz(satir.alisBirimFiyat)}</strong>
                      </div>

                      <label className="fatura-fiyat bg-black/40 rounded-xl p-2.5 border border-sky-400/30 focus-within:border-sky-400 transition-colors block">
                        <span className="fatura-satis-etiket flex items-center justify-between text-[10px] text-slate-400 font-medium">
                          <span>Satış</span>
                          {karOrani !== null && <span className="fatura-kar-rozet text-[9px] font-bold text-emerald-400 font-mono">+%{karOrani}</span>}
                        </span>
                        <span className="fatura-satis-giris-satir flex items-center mt-0.5">
                          <input
                            aria-label={`${katalog?.resmiAd || satir.ad} satış fiyatı`}
                            inputMode="decimal"
                            placeholder="0,00"
                            value={satir.satisFiyati}
                            onChange={(e) => satirGuncelle(index, { satisFiyati: e.target.value })}
                            disabled={yaziliyor}
                            className="w-full bg-transparent text-xs font-bold text-white font-mono focus:outline-none"
                          />
                          <span className="fatura-tl-birim text-[10px] text-slate-400 ml-1">TL</span>
                        </span>
                      </label>
                    </div>

                    <button
                      type="button"
                      className={`fatura-onay w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${satir.onayli ? "fatura-onay-acik bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30" : "btn-primary"}`}
                      aria-pressed={satir.onayli}
                      disabled={yaziliyor || satir.ayniAlisverisTekrari || Boolean(satir.birlestirmeAdayi && !satir.urunId) || (!degerlendirme.onaylanabilir && !satir.onayli)}
                      onClick={() => satirGuncelle(index, { onayli: !satir.onayli })}
                    >
                      {satir.onayli ? (
                        <>
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                          ✓ Onaylandı
                        </>
                      ) : (satir.birlestirmeAdayi && !satir.urunId ? "Önce birleştirme seç" : "Kartı onayla")}
                    </button>

                    {degerlendirme.bilgiEksikleri.length > 0 && (
                      <ul className="fatura-eksikler">
                        {degerlendirme.bilgiEksikleri.map((eksik) => (
                          <li key={eksik}>{eksik}</li>
                        ))}
                      </ul>
                    )}

                    {satir.ayniAlisverisTekrari && (
                      <p className="fatura-hata" role="status">
                        Bu ürün aynı alışverişin ilk belgesinde zaten var; stok ikinci kez eklenmez.
                      </p>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Üretici İzin Köprüsü */}
      {satirlar.length > 0 && Boolean(izinAliciAdi) && (
        <section className="fatura-izin-paneli" aria-label="Üretici İzin Köprüsü">
          <div>
            <h4>Üretici İzin Köprüsü</h4>
            <p className="fatura-aciklama" style={{ marginTop: "0.25rem" }}>
              Faturadaki ürünler için tek tıkla görsel kullanım izni bağlantısı oluşturun. Alış fiyatı, VKN, iskonto ve ETTN paylaşılmaz.
            </p>
          </div>
          {izinHata && <p className="fatura-hata" role="alert">{izinHata}</p>}
          {!izinLinki ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="fatura-birincil"
                onClick={() => void ureticiIzniTalepEt()}
                disabled={yaziliyor || izinYukleniyor}
              >
                {izinYukleniyor ? "Bağlantı hazırlanıyor…" : "Üretici İzni Talep Et (WhatsApp / Link)"}
              </button>
            </div>
          ) : (
            <div className="grid gap-2">
              <p role="status" className="fatura-aciklama">
                <strong>Onay Linki Hazır</strong>
              </p>
              <input
                type="text"
                readOnly
                aria-label="Üretici onay bağlantısı"
                value={izinLinki}
                className="w-full rounded-xl border border-white/10 bg-[#040A18] px-3 py-2 text-xs text-sky-300 font-mono"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="fatura-ikincil"
                  onClick={() => void izinLinkiniKopyala()}
                  disabled={yaziliyor}
                >
                  {izinKopyalandi ? "Link Kopyalandı" : "Linki Kopyala"}
                </button>
                <a
                  className="fatura-birincil"
                  href={izinWhatsappPaylasimLinki(izinAliciAdi, izinLinki)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp ile Üreticiye İlet
                </a>
              </div>
            </div>
          )}
        </section>
      )}

      {belge?.aramaSuruyor && (
        <button
          type="button"
          className="fatura-ikincil"
          disabled={yaziliyor || yukleniyor}
          onClick={() => {
            const dosya = sonFaturaDosyasi.current;
            if (dosya) void dosyaSecildi(dosya);
          }}
        >
          Kalan satırların araştırmasına devam et
        </button>
      )}

      {/* Yüzen Alt Yayın Kapsülü */}
      <div className="fatura-alt-cubuk sticky bottom-6 mt-8 z-30">
        <div className="glass max-w-2xl mx-auto rounded-2xl p-4 px-6 flex items-center justify-between shadow-2xl shadow-black/80 border border-white/10 fatura-alt-cubuk-ic">
          <div className="fatura-yayin-sol flex items-center gap-3">
            <span className="fatura-yayin-sayac w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs flex items-center justify-center font-mono">
              {hazirSayisi}/{satirlar.length}
            </span>
            <div>
              <p className="text-xs font-bold text-white tracking-tight">
                {hazirSayisi} / {satirlar.length} hazır
              </p>
              <p className="text-[11px] text-slate-400">
                onaylananlar taslak kaydedilir
              </p>
            </div>
          </div>
          <div className="fatura-yayin-sag flex items-center gap-2">
            <button
              type="button"
              className="btn-primary fatura-birincil px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer"
              onClick={() => void vitrineYaz()}
              disabled={hazirSayisi === 0 || yaziliyor}
            >
              {yaziliyor ? "Bilgiler kaydediliyor…" : `${hazirSayisi} kartla devam et`}
            </button>
            {onClose && (
              <button
                type="button"
                className="btn-ghost fatura-ikincil px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                onClick={() => void kapat()}
                disabled={yaziliyor || yukleniyor}
              >
                Kapat
              </button>
            )}
          </div>
        </div>
      </div>

      {bekleyenSatir > 0 && (
        <p className="fatura-aciklama">
          <strong>{bekleyenSatir}</strong> satır yayına hazır değil; onlar inceleme kaydında
          kalır, yayına girmez.
          {kanitliSayisi < satirlar.length && (
            <> Kanıtsız satırlar için tahmin yapılmaz.</>
          )}
        </p>
      )}

      {/* Sağdan Açılan Detay & Kod Düzeltme Çekmecesi */}
      <FaturaDetayCekmecesi
        acik={cekmece !== null}
        mod={cekmece?.mod ?? "kart"}
        onKapat={() => setCekmece(null)}
        satir={cekmeceSatir}
        satirIndex={cekmece?.mod === "kart" ? cekmece.index : undefined}
        gorselSayisi={cekmeceDegerlendirme?.gorseller.length ?? 0}
        duzeltmeDegeri={cekmece?.mod === "kart" ? duzeltmeler[cekmece.index] : undefined}
        onDuzeltmeDegis={(alan, deger) => {
          if (cekmece?.mod !== "kart" || !cekmeceSatir) return;
          const idxCek = cekmece.index;
          setDuzeltmeler((onceki) => ({
            ...onceki,
            [idxCek]: {
              model: alan === "model" ? deger : (onceki[idxCek]?.model ?? cekmeceSatir.model),
              barkod: alan === "barkod" ? deger : (onceki[idxCek]?.barkod ?? cekmeceSatir.barkod),
              marka: alan === "marka" ? deger : (onceki[idxCek]?.marka ?? cekmeceSatir.marka ?? ""),
            },
          }));
        }}
        onSatirDuzelt={() => {
          if (cekmece?.mod === "kart") void satiriDuzelt(cekmece.index);
        }}
        onAdaySec={(kaynak) => {
          if (cekmece?.mod === "kart") void adaySec(cekmece.index, kaynak);
        }}
        duzeltiliyor={duzeltilen !== null}
        yaziliyor={yaziliyor}
        islemKimligiVar={Boolean(belge?.islemKimligi)}
        farkOzeti={{
          satirSayisi: kontrol.satirSayisi,
          miktarOzeti: kontrol.miktarOzeti,
          belgeAdedi: belge?.belgeAdedi ?? null,
          adetTutuyor: kontrol.adetTutuyor,
          tutarToplam: paraYaz(kontrol.tutarToplam),
          araToplam: kontrol.araToplam != null ? paraYaz(kontrol.araToplam) : null,
          tutarTutuyor: kontrol.tutarTutuyor,
        }}
      />
    </div>
  );
}

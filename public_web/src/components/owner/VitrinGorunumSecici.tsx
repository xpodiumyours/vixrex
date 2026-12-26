"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { taslakClientId } from "@/lib/canliVitrinSenkron";
import {
  PRODUCT_CARD_SIZE_OPTIONS,
  VITRIN_TEMPLATE_OPTIONS,
  kategoriKapaklariniCikar,
  normalizeProductCardSize,
  normalizeVitrinTemplate,
  secimiKaydetVeyaGeriAl,
  vitrinGorunumGuncellemeYayinla,
  type HazirKapak,
  type ProductCardSize,
  type VitrinTemplateId,
} from "@/lib/vitrinGorunumSablonu";
import { useVitrinGorunum } from "@/components/vitrin/VitrinGorunumProvider";
import { resolveVitrinProfile } from "@/lib/vitrinProfile";

export interface VitrinGorunumDegisimi {
  vitrinTemplate: VitrinTemplateId;
  productCardSize: ProductCardSize;
  heroImage: string;
}

export interface VitrinGorunumSeciciProps {
  slug: string;
  kategori?: string | null;
  businessType?: string | null;
  categoryKey?: string | null;
  vitrinTemplate?: VitrinTemplateId | string | null;
  productCardSize?: ProductCardSize | string | null;
  heroImage?: string | null;
  olusturmaModu?: boolean;
  compact?: boolean;
  onGorunumDegisti?: (detail: VitrinGorunumDegisimi) => void;
  onKapakSecildi?: (url: string) => void;
  onKendiFotografiSecildi?: (dosya: File) => Promise<boolean | void> | boolean | void;
}

const KOMPAKT_SABLON_ETIKETI: Record<VitrinTemplateId, string> = {
  "1": "Sol",
  "2": "Merkez",
  "3": "Tam",
  "4": "Şerit",
  "5": "Butik",
};

const KART_BOYUTU_ALT_YAZI: Record<ProductCardSize, string> = {
  kucuk: "Yan yana kompakt",
  buyuk: "Tam genişlik odak",
};

function SablonMinyaturSvg({
  id,
  boyut,
}: {
  id: VitrinTemplateId;
  boyut: "kompakt" | "tam";
}) {
  const icerik =
    id === "1" ? (
      <>
        <rect x="2" y="2" width="44" height="30" rx="4" fill="#050B1A" stroke="#263252" strokeWidth="1" />
        <rect x="5" y="5" width="16" height="14" rx="2.5" fill="#147DFF" fillOpacity="0.75" />
        <line x1="5" y1="23" x2="26" y2="23" stroke="#EDF0FF" strokeWidth="2" strokeLinecap="round" />
        <line x1="5" y1="27" x2="18" y2="27" stroke="#A5ABBF" strokeWidth="1.5" strokeLinecap="round" />
      </>
    ) : id === "2" ? (
      <>
        <rect x="2" y="2" width="44" height="30" rx="4" fill="#050B1A" stroke="#263252" strokeWidth="1" />
        <rect x="11" y="5" width="26" height="12" rx="2.5" fill="#4A8EFF" fillOpacity="0.6" />
        <line x1="13" y1="22" x2="35" y2="22" stroke="#EDF0FF" strokeWidth="2" strokeLinecap="round" />
        <line x1="17" y1="26.5" x2="31" y2="26.5" stroke="#A5ABBF" strokeWidth="1.5" strokeLinecap="round" />
      </>
    ) : id === "3" ? (
      <>
        <rect x="2" y="2" width="44" height="30" rx="4" fill="#111B36" stroke="#263252" strokeWidth="1" />
        <rect x="3" y="3" width="42" height="28" rx="3" fill="#147DFF" fillOpacity="0.32" />
        <line x1="7" y1="21" x2="31" y2="21" stroke="#EDF0FF" strokeWidth="2" strokeLinecap="round" />
        <line x1="7" y1="26" x2="22" y2="26" stroke="#ADC6FF" strokeWidth="1.5" strokeLinecap="round" />
      </>
    ) : id === "4" ? (
      <>
        <rect x="2" y="2" width="44" height="30" rx="4" fill="#050B1A" stroke="#263252" strokeWidth="1" />
        <rect x="4" y="4" width="40" height="8" rx="2" fill="#4A8EFF" fillOpacity="0.65" />
        <line x1="6" y1="18" x2="30" y2="18" stroke="#EDF0FF" strokeWidth="2" strokeLinecap="round" />
        <line x1="6" y1="23" x2="22" y2="23" stroke="#A5ABBF" strokeWidth="1.5" strokeLinecap="round" />
      </>
    ) : (
      <>
        <rect x="2" y="2" width="44" height="30" rx="4" fill="#050B1A" stroke="#263252" strokeWidth="1" />
        <rect x="25" y="5" width="18" height="24" rx="2.5" fill="#147DFF" fillOpacity="0.5" />
        <rect x="5" y="8" width="12" height="4" rx="2" fill="#ADC6FF" fillOpacity="0.5" />
        <line x1="5" y1="18" x2="21" y2="18" stroke="#EDF0FF" strokeWidth="2" strokeLinecap="round" />
        <line x1="5" y1="23" x2="17" y2="23" stroke="#A5ABBF" strokeWidth="1.5" strokeLinecap="round" />
      </>
    );

  if (boyut === "kompakt") {
    return (
      <svg viewBox="0 0 48 34" aria-hidden="true" className="h-7 w-full">
        {icerik}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 52 54" aria-hidden="true" className="h-12 w-full">
      <g transform="translate(2 0)">{icerik}</g>
      <rect x="4" y="38" width="20" height="12" rx="2" fill="#172447" stroke="#263252" strokeWidth="1" />
      <rect x="28" y="38" width="20" height="12" rx="2" fill="#172447" stroke="#263252" strokeWidth="1" />
    </svg>
  );
}

function KartBoyutuSemasiSvg({ id }: { id: ProductCardSize }) {
  if (id === "kucuk") {
    return (
      <svg viewBox="0 0 120 76" aria-hidden="true" className="h-[72px] w-full">
        <rect x="6" y="4" width="50" height="31" rx="4" fill="#050B1A" stroke="#263252" strokeWidth="1" />
        <rect x="10" y="8" width="42" height="14" rx="2.5" fill="#147DFF" fillOpacity="0.45" />
        <line x1="10" y1="27" x2="36" y2="27" stroke="#EDF0FF" strokeWidth="2" strokeLinecap="round" />
        <line x1="10" y1="31" x2="26" y2="31" stroke="#4A8EFF" strokeWidth="1.5" strokeLinecap="round" />

        <rect x="64" y="4" width="50" height="31" rx="4" fill="#050B1A" stroke="#263252" strokeWidth="1" />
        <rect x="68" y="8" width="42" height="14" rx="2.5" fill="#4A8EFF" fillOpacity="0.45" />
        <line x1="68" y1="27" x2="94" y2="27" stroke="#EDF0FF" strokeWidth="2" strokeLinecap="round" />
        <line x1="68" y1="31" x2="84" y2="31" stroke="#4A8EFF" strokeWidth="1.5" strokeLinecap="round" />

        <rect x="6" y="41" width="50" height="31" rx="4" fill="#050B1A" stroke="#263252" strokeWidth="1" />
        <rect x="10" y="45" width="42" height="14" rx="2.5" fill="#4A8EFF" fillOpacity="0.35" />
        <line x1="10" y1="64" x2="36" y2="64" stroke="#EDF0FF" strokeWidth="2" strokeLinecap="round" />
        <line x1="10" y1="68" x2="26" y2="68" stroke="#4A8EFF" strokeWidth="1.5" strokeLinecap="round" />

        <rect x="64" y="41" width="50" height="31" rx="4" fill="#050B1A" stroke="#263252" strokeWidth="1" />
        <rect x="68" y="45" width="42" height="14" rx="2.5" fill="#147DFF" fillOpacity="0.35" />
        <line x1="68" y1="64" x2="94" y2="64" stroke="#EDF0FF" strokeWidth="2" strokeLinecap="round" />
        <line x1="68" y1="68" x2="84" y2="68" stroke="#4A8EFF" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 120 76" aria-hidden="true" className="h-[72px] w-full">
      <rect x="8" y="4" width="104" height="68" rx="6" fill="#050B1A" stroke="#263252" strokeWidth="1" />
      <rect x="14" y="10" width="92" height="32" rx="4" fill="#147DFF" fillOpacity="0.45" />
      <line x1="14" y1="50" x2="72" y2="50" stroke="#EDF0FF" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="14" y1="57" x2="48" y2="57" stroke="#A5ABBF" strokeWidth="2" strokeLinecap="round" />
      <rect x="76" y="54" width="30" height="11" rx="4" fill="#147DFF" fillOpacity="0.85" />
    </svg>
  );
}

async function kapaklariGetir(category: string): Promise<HazirKapak[]> {
  const yanit = await fetch(
    `/api/category-images?category=${encodeURIComponent(category)}`,
  );
  if (!yanit.ok) throw new Error("category_images_http_error");
  const govde: unknown = await yanit.json();
  return kategoriKapaklariniCikar(govde);
}

export default function VitrinGorunumSecici({
  slug,
  kategori,
  businessType,
  categoryKey,
  vitrinTemplate,
  productCardSize,
  heroImage,
  olusturmaModu = false,
  compact = false,
  onGorunumDegisti,
  onKapakSecildi,
  onKendiFotografiSecildi,
}: VitrinGorunumSeciciProps) {
  const gorunumContext = useVitrinGorunum();
  const dosyaKimligi = `vitrin-gorunum-${slug}`;
  const baslangicSablon = normalizeVitrinTemplate(vitrinTemplate);
  const baslangicKartBoyutu = normalizeProductCardSize(productCardSize);
  const baslangicKapak = String(heroImage || "").trim();
  const [sablon, setSablon] = useState<VitrinTemplateId>(baslangicSablon);
  const [kartBoyutu, setKartBoyutu] = useState<ProductCardSize>(baslangicKartBoyutu);
  const [seciliKapak, setSeciliKapak] = useState(baslangicKapak);
  const [kapaklar, setKapaklar] = useState<HazirKapak[]>([]);
  const [kapakListesiKategorisi, setKapakListesiKategorisi] = useState<string | null>(null);
  const [tumSektorMu, setTumSektorMu] = useState(false);
  const [kapakAcik, setKapakAcik] = useState(compact ? false : !baslangicKapak);
  const [kapakHatasi, setKapakHatasi] = useState("");
  const [durumMesaji, setDurumMesaji] = useState("");
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const oncekiPropsRef = useRef({
    vitrinTemplate: baslangicSablon,
    productCardSize: baslangicKartBoyutu,
    heroImage: baslangicKapak,
  });

  const profilId =
    categoryKey?.trim() || resolveVitrinProfile(kategori, businessType).id;
  const istenenKapakKategorisi = tumSektorMu ? "diger" : profilId;
  const kapakYukleniyor =
    kapakAcik && kapakListesiKategorisi !== istenenKapakKategorisi;

  useEffect(() => {
    const onceki = oncekiPropsRef.current;
    if (onceki.vitrinTemplate !== baslangicSablon) {
      setSablon(baslangicSablon);
      onceki.vitrinTemplate = baslangicSablon;
    }
    if (onceki.productCardSize !== baslangicKartBoyutu) {
      setKartBoyutu(baslangicKartBoyutu);
      onceki.productCardSize = baslangicKartBoyutu;
    }
    if (onceki.heroImage !== baslangicKapak) {
      setSeciliKapak(baslangicKapak);
      onceki.heroImage = baslangicKapak;
    }
  }, [baslangicSablon, baslangicKartBoyutu, baslangicKapak]);

  useEffect(() => {
    if (!kapakAcik) return;
    const istenen = tumSektorMu ? "diger" : profilId;
    if (kapakListesiKategorisi === istenen) return;
    let iptal = false;
    kapaklariGetir(istenen)
      .then((liste) => {
        if (iptal) return;
        setKapaklar(liste);
        setKapakListesiKategorisi(istenen);
        setKapakHatasi("");
        if (liste.length === 0) {
          setKapakHatasi(
            tumSektorMu
              ? "Tüm sektörler için hazır kapak bulunamadı. Kendi fotoğrafını yükleyebilirsin."
              : "Bu sektör için hazır kapak bulunamadı. Tüm Sektörler düğmesinden başka kapaklara bakabilir veya kendi fotoğrafını yükleyebilirsin.",
          );
        }
      })
      .catch(() => {
        if (iptal) return;
        setKapakListesiKategorisi(istenen);
        setKapakHatasi("Hazır kapaklar yüklenemedi. Kapatıp yeniden açmak tekrar dener.");
      });
    return () => {
      iptal = true;
    };
  }, [kapakAcik, profilId, tumSektorMu, kapakListesiKategorisi]);

  async function gorunumuKaydet(
    kolon: "vitrin_template" | "product_card_size",
    deger: string,
  ): Promise<void> {
    const yanit = await fetch("/api/owner-structured-field", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, kolon, deger, clientId: taslakClientId() }),
    });
    if (!yanit.ok) {
      const govde = (await yanit.json().catch(() => null)) as { hata?: string } | null;
      throw new Error(govde?.hata ?? "Kaydedilemedi.");
    }
  }

  async function kapagiKaydet(url: string): Promise<void> {
    const yanit = await fetch("/api/owner-draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug,
        anahtar: "kapakGorseli",
        deger: url,
        clientId: taslakClientId(),
      }),
    });
    if (!yanit.ok) {
      const govde = (await yanit.json().catch(() => null)) as { hata?: string } | null;
      throw new Error(govde?.hata ?? "Kapak kaydedilemedi.");
    }
  }

  function hataMetni(error: unknown): string {
    return error instanceof Error && error.message
      ? error.message
      : "Bağlantı kurulamadı. Tekrar dene.";
  }

  function sablonUygula(hedefSablon: VitrinTemplateId): void {
    setSablon(hedefSablon);
    gorunumContext?.guncelle({ vitrinTemplate: hedefSablon });
    vitrinGorunumGuncellemeYayinla({ vitrinTemplate: hedefSablon });
    onGorunumDegisti?.({
      vitrinTemplate: hedefSablon,
      productCardSize: kartBoyutu,
      heroImage: seciliKapak,
    });
  }

  async function sablonSec(id: VitrinTemplateId): Promise<void> {
    const oncekiSablon = sablon;
    sablonUygula(id);
    if (olusturmaModu) {
      setDurumMesaji("Şablon seçildi, vitrin oluşurken uygulanacak.");
      return;
    }
    setKaydediliyor(true);
    setDurumMesaji("Kaydediliyor…");
    const sonuc = await secimiKaydetVeyaGeriAl(
      () => gorunumuKaydet("vitrin_template", id),
      () => sablonUygula(oncekiSablon),
    );
    setKaydediliyor(false);
    setDurumMesaji(sonuc.kaydedildi ? "Kaydedildi." : `Kaydedilemedi: ${sonuc.hata}`);
  }

  function kartBoyutuUygula(hedefBoyut: ProductCardSize): void {
    setKartBoyutu(hedefBoyut);
    gorunumContext?.guncelle({ productCardSize: hedefBoyut });
    vitrinGorunumGuncellemeYayinla({ productCardSize: hedefBoyut });
    onGorunumDegisti?.({
      vitrinTemplate: sablon,
      productCardSize: hedefBoyut,
      heroImage: seciliKapak,
    });
  }

  async function kartBoyutuSec(id: ProductCardSize): Promise<void> {
    const oncekiKartBoyutu = kartBoyutu;
    kartBoyutuUygula(id);
    if (olusturmaModu) {
      setDurumMesaji("Kart boyutu seçildi, vitrin oluşurken uygulanacak.");
      return;
    }
    setKaydediliyor(true);
    setDurumMesaji("Kaydediliyor…");
    const sonuc = await secimiKaydetVeyaGeriAl(
      () => gorunumuKaydet("product_card_size", id),
      () => kartBoyutuUygula(oncekiKartBoyutu),
    );
    setKaydediliyor(false);
    setDurumMesaji(sonuc.kaydedildi ? "Kaydedildi." : `Kaydedilemedi: ${sonuc.hata}`);
  }

  function kapakUygula(hedefKapak: string): void {
    setSeciliKapak(hedefKapak);
    gorunumContext?.guncelle({ heroImage: hedefKapak });
    vitrinGorunumGuncellemeYayinla({ heroImage: hedefKapak });
    onKapakSecildi?.(hedefKapak);
    onGorunumDegisti?.({
      vitrinTemplate: sablon,
      productCardSize: kartBoyutu,
      heroImage: hedefKapak,
    });
  }

  async function kapakSec(url: string): Promise<void> {
    const oncekiKapak = seciliKapak;
    kapakUygula(url);
    if (olusturmaModu) {
      setDurumMesaji("Kapak seçildi.");
      if (compact) setKapakAcik(false);
      return;
    }
    setKaydediliyor(true);
    setDurumMesaji("Kaydediliyor…");
    const sonuc = await secimiKaydetVeyaGeriAl(
      () => kapagiKaydet(url),
      () => kapakUygula(oncekiKapak),
    );
    setKaydediliyor(false);
    if (sonuc.kaydedildi) {
      setDurumMesaji("Kaydedildi.");
      if (compact) setKapakAcik(false);
    } else {
      setDurumMesaji(`Kaydedilemedi: ${sonuc.hata}`);
    }
  }

  async function fotografSec(dosya: File): Promise<void> {
    if (onKendiFotografiSecildi) {
      try {
        const sonuc = await onKendiFotografiSecildi(dosya);
        if (sonuc === false) {
          setDurumMesaji("");
          return;
        }
        setDurumMesaji("Fotoğrafın seçildi.");
      } catch (error) {
        setDurumMesaji(hataMetni(error));
      }
      return;
    }
    setKaydediliyor(true);
    setDurumMesaji("Fotoğraf yükleniyor…");
    try {
      const form = new FormData();
      form.append("slug", slug);
      form.append("anahtar", "kapakGorseli");
      form.append("dosya", dosya);
      const yukleme = await fetch("/api/owner-upload", { method: "POST", body: form });
      const yuklemeGovde = (await yukleme.json().catch(() => null)) as { url?: string; hata?: string } | null;
      if (!yukleme.ok || !yuklemeGovde?.url) {
        throw new Error(yuklemeGovde?.hata ?? "Fotoğraf yüklenemedi.");
      }
      await kapakSec(yuklemeGovde.url);
    } catch (error) {
      setDurumMesaji(hataMetni(error));
    } finally {
      setKaydediliyor(false);
    }
  }

  const dosyaInputu = (
    <input
      id={`${dosyaKimligi}-kapak-dosya`}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      className="sr-only"
      onChange={(event) => {
        const dosya = event.target.files?.[0];
        event.target.value = "";
        if (dosya) void fotografSec(dosya);
      }}
    />
  );

  const yukleKaresi = (boyutSinifi: string) => (
    <label
      htmlFor={`${dosyaKimligi}-kapak-dosya`}
      aria-label="Kendi Fotoğrafımı Yükle"
      className={`flex shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-[14px] border border-dashed border-[#147DFF]/70 bg-[#050B1A]/75 text-[#ADC6FF] transition-colors hover:border-[#147DFF] hover:bg-[#147DFF]/15 ${boyutSinifi}`}
    >
      <span aria-hidden="true" className="text-base font-bold leading-none">+</span>
      <span className="text-[10px] font-extrabold leading-none">Yükle</span>
    </label>
  );

  const kapakSeridi = (kareBoyutuSinifi: string, imgSizes: string, hazirKapaklariGoster: boolean) => (
    <div className="mt-2 min-w-0">
      <div className="flex min-w-0 items-center gap-2 overflow-x-auto pb-1">
        {yukleKaresi(kareBoyutuSinifi)}
        {seciliKapak && (!hazirKapaklariGoster || !kapaklar.some((kapak) => kapak.url === seciliKapak)) ? (
          <button
            type="button"
            aria-pressed={true}
            aria-label="Seçili kapak görseli"
            disabled={kaydediliyor}
            onClick={() => void kapakSec(seciliKapak)}
            className={`relative shrink-0 overflow-hidden rounded-[14px] border border-[#147DFF] ring-2 ring-[#147DFF] transition-colors ${kareBoyutuSinifi}`}
          >
            <Image src={seciliKapak} alt="" fill sizes={imgSizes} className="object-cover" />
            <span
              aria-hidden="true"
              className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#147DFF] text-[10px] font-black text-white shadow"
            >
              ✓
            </span>
          </button>
        ) : null}
        {!hazirKapaklariGoster ? (
          <button
            type="button"
            aria-expanded={false}
            onClick={() => setKapakAcik(true)}
            className={`flex shrink-0 flex-col items-center justify-center gap-1 rounded-[14px] border border-[#263252]/80 bg-[#050B1A]/70 px-2.5 text-center text-[11px] font-bold text-[#EDF0FF] transition-colors hover:border-[#147DFF] ${kareBoyutuSinifi}`}
          >
            <span>Hazır</span>
            <span className="text-[10px] font-semibold text-[#A5ABBF]">Kapaklar</span>
          </button>
        ) : kapakYukleniyor ? (
          <p className="px-1 text-[11px] text-slate-300">Hazır kapaklar yükleniyor…</p>
        ) : kapakHatasi && kapakListesiKategorisi === istenenKapakKategorisi ? (
          <p className="px-1 text-[11px] leading-relaxed text-amber-200">{kapakHatasi}</p>
        ) : kapaklar.length === 0 ? (
          <p className="px-1 text-[11px] text-slate-300">Hazır kapaklar yükleniyor…</p>
        ) : (
          kapaklar.map((kapak) => {
            const secili = seciliKapak === kapak.url;
            return (
              <button
                key={kapak.url}
                type="button"
                aria-pressed={secili}
                aria-label={kapak.baslik ? `Hazır kapak: ${kapak.baslik}` : "Hazır kapağı seç"}
                disabled={kaydediliyor}
                onClick={() => void kapakSec(kapak.url)}
                className={`relative shrink-0 overflow-hidden rounded-[14px] border transition-colors ${kareBoyutuSinifi} ${
                  secili
                    ? "border-[#147DFF] ring-2 ring-[#147DFF]"
                    : "border-[#263252]/80 hover:border-[#147DFF]"
                }`}
              >
                <Image
                  src={kapak.url}
                  alt=""
                  fill
                  sizes={imgSizes}
                  className="object-cover"
                />
                {secili ? (
                  <span
                    aria-hidden="true"
                    className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#147DFF] text-[10px] font-black text-white shadow"
                  >
                    ✓
                  </span>
                ) : null}
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  if (compact) {
    return (
      <section
        data-vitrin-gorunum-secici="true"
        aria-label="Vitrin Görünümü — Hemen Seç Kullan"
        className="w-full min-w-0 rounded-[24px] bg-[#0B1328]/92 backdrop-blur-xl border border-[#263252]/80 px-3 py-2.5 shadow-[0_12px_32px_-8px_rgba(5,11,26,0.9)] flex flex-col gap-2 text-[#EDF0FF]"
      >
        {dosyaInputu}
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[12px] font-extrabold leading-tight text-[#EDF0FF]">
            Vitrin Görünümü — Hemen Seç Kullan
          </h2>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {VITRIN_TEMPLATE_OPTIONS.map((secenek) => {
            const secili = sablon === secenek.id;
            return (
              <button
                key={secenek.id}
                type="button"
                aria-pressed={secili}
                aria-label={`${secenek.id}. ${secenek.label}`}
                title={`${secenek.id}. ${secenek.label}`}
                disabled={kaydediliyor}
                onClick={() => void sablonSec(secenek.id)}
                className={`flex min-w-0 flex-col items-center gap-1 rounded-xl border px-1.5 py-1.5 transition-all ${
                  secili
                    ? "border-[#147DFF] bg-[#147DFF]/15 text-[#EDF0FF] shadow-[0_0_16px_-4px_rgba(20,125,255,0.55)]"
                    : "border-[#263252]/60 bg-[#050B1A]/60 text-[#A5ABBF] hover:border-[#147DFF]/60"
                }`}
              >
                <SablonMinyaturSvg id={secenek.id} boyut="kompakt" />
                <span className="truncate text-[10px] font-bold leading-none">
                  {KOMPAKT_SABLON_ETIKETI[secenek.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={kapakAcik}
            onClick={() => setKapakAcik((acik) => !acik)}
            className="inline-flex min-h-[36px] min-w-0 items-center gap-2 rounded-full border border-[#263252]/80 bg-[#050B1A]/80 py-1 pl-1.5 pr-3 text-[11px] font-bold text-[#EDF0FF] transition-colors hover:border-[#147DFF]"
          >
            {seciliKapak ? (
              <span className="relative h-[22px] w-[22px] shrink-0 overflow-hidden rounded-[7px] border border-white/15">
                <Image src={seciliKapak} alt="" fill sizes="22px" className="object-cover" />
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] border border-[#263252] bg-gradient-to-br from-[#147DFF]/35 to-[#050B1A] text-[10px] text-[#ADC6FF]"
              >
                +
              </span>
            )}
            <span>Kapak Seç</span>
          </button>

          <div
            role="group"
            aria-label="Ürün Kartı Boyutu"
            className="inline-flex shrink-0 items-center rounded-full border border-[#263252]/70 bg-[#050B1A] p-0.5"
          >
            {PRODUCT_CARD_SIZE_OPTIONS.map((secenek) => {
              const secili = kartBoyutu === secenek.id;
              return (
                <button
                  key={secenek.id}
                  type="button"
                  aria-pressed={secili}
                  aria-label={secenek.label}
                  title={secenek.label}
                  disabled={kaydediliyor}
                  onClick={() => void kartBoyutuSec(secenek.id)}
                  className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    secili
                      ? "bg-[#147DFF] text-white shadow-[0_0_12px_-3px_rgba(20,125,255,0.65)]"
                      : "text-[#A5ABBF] hover:text-[#EDF0FF]"
                  }`}
                >
                  {secenek.id === "kucuk" ? (
                    <svg viewBox="0 0 18 14" aria-hidden="true" className="h-3.5 w-4 shrink-0" fill="currentColor">
                      <rect x="1" y="1" width="7" height="12" rx="1.5" />
                      <rect x="10" y="1" width="7" height="12" rx="1.5" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 18 14" aria-hidden="true" className="h-3.5 w-4 shrink-0" fill="currentColor">
                      <rect x="1" y="1" width="16" height="12" rx="2" />
                    </svg>
                  )}
                  <span>{secenek.id === "kucuk" ? "2'li" : "Büyük"}</span>
                </button>
              );
            })}
          </div>
        </div>

        {kapakAcik ? (
          <div className="min-w-0 border-t border-[#263252]/60 pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#A5ABBF]">Hazır Kapaklar</span>
              <button
                type="button"
                aria-pressed={tumSektorMu}
                onClick={() => setTumSektorMu((onceki) => !onceki)}
                className={`inline-flex min-h-[28px] items-center rounded-full border px-2.5 text-[10px] font-bold transition-colors ${
                  tumSektorMu
                    ? "border-[#147DFF] bg-[#147DFF] text-white"
                    : "border-[#263252]/80 bg-[#050B1A]/70 text-[#EDF0FF] hover:border-[#147DFF]"
                }`}
              >
                {tumSektorMu ? "Sektörüm" : "Tüm Sektörler"}
              </button>
            </div>
            {kapakSeridi("h-14 w-14", "56px", true)}
          </div>
        ) : null}

        {durumMesaji ? (
          <p role="status" className="text-[11px] font-semibold text-[#EDF0FF]">
            {durumMesaji}
          </p>
        ) : null}
      </section>
    );
  }

  return (
    <section
      data-vitrin-gorunum-secici="true"
      aria-label="Vitrin görünümü"
      className="w-full min-w-0 rounded-[24px] border border-[#263252]/80 bg-[#0B1328] p-4 text-[#EDF0FF] shadow-[0_12px_32px_-8px_rgba(5,11,26,0.65)]"
    >
      {dosyaInputu}
      <h2 className="text-base font-extrabold">Vitrin Görünümü — Hemen Seç Kullan</h2>
      <p className="mt-1 text-xs leading-relaxed text-[#A5ABBF]">
        Şablon, kapak ve kart boyutu seçtiğin anda önizlemede anında değişir.
      </p>

      <div className="mt-4">
        <h3 className="text-sm font-bold">Vitrin Şablonu</h3>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {VITRIN_TEMPLATE_OPTIONS.map((secenek) => {
            const secili = sablon === secenek.id;
            return (
              <button
                key={secenek.id}
                type="button"
                aria-pressed={secili}
                aria-label={`${secenek.id}. ${secenek.label}`}
                title={`${secenek.id}. ${secenek.label} — ${secenek.aciklama}`}
                disabled={kaydediliyor}
                onClick={() => void sablonSec(secenek.id)}
                className={`flex min-w-0 flex-col items-center gap-1.5 rounded-xl border px-1.5 py-2 transition-all ${
                  secili
                    ? "border-[#147DFF] bg-[#147DFF]/15 text-[#EDF0FF] shadow-[0_0_16px_-4px_rgba(20,125,255,0.55)]"
                    : "border-[#263252]/60 bg-[#050B1A]/60 text-[#A5ABBF] hover:border-[#147DFF]/60"
                }`}
              >
                <SablonMinyaturSvg id={secenek.id} boyut="tam" />
                <span className="truncate text-[11px] font-bold leading-none">
                  {KOMPAKT_SABLON_ETIKETI[secenek.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold">Kapak Görseli</h3>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-expanded={kapakAcik}
              onClick={() => setKapakAcik((acik) => !acik)}
              className="inline-flex min-h-[34px] items-center rounded-full border border-[#263252]/80 bg-[#050B1A]/70 px-3 text-xs font-bold text-[#EDF0FF] transition-colors hover:border-[#147DFF]"
            >
              {kapakAcik ? "Hazır Kapakları Gizle" : "Hazır Kapak Seç"}
            </button>
            <button
              type="button"
              aria-pressed={tumSektorMu}
              onClick={() => {
                setTumSektorMu((onceki) => !onceki);
                setKapakAcik(true);
              }}
              className={`inline-flex min-h-[34px] items-center rounded-full border px-3 text-xs font-bold transition-colors ${
                tumSektorMu
                  ? "border-[#147DFF] bg-[#147DFF] text-white"
                  : "border-[#263252]/80 bg-[#050B1A]/70 text-[#EDF0FF] hover:border-[#147DFF]"
              }`}
            >
              {tumSektorMu ? "Sektörüm" : "Tüm Sektörler"}
            </button>
          </div>
        </div>
        {kapakSeridi("h-16 w-16", "64px", kapakAcik)}
      </div>

      <div className="mt-5">
        <h3 className="text-sm font-bold">Ürün Kartı Boyutu</h3>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {PRODUCT_CARD_SIZE_OPTIONS.map((secenek) => {
            const secili = kartBoyutu === secenek.id;
            return (
              <button
                key={secenek.id}
                type="button"
                aria-pressed={secili}
                disabled={kaydediliyor}
                onClick={() => void kartBoyutuSec(secenek.id)}
                className={`flex min-w-0 flex-col items-start gap-2 rounded-2xl border p-3 text-left transition-all ${
                  secili
                    ? "border-[#147DFF] bg-[#147DFF]/15 text-[#EDF0FF] shadow-[0_0_16px_-4px_rgba(20,125,255,0.55)]"
                    : "border-[#263252]/60 bg-[#050B1A]/60 text-[#A5ABBF] hover:border-[#147DFF]/60"
                }`}
              >
                <KartBoyutuSemasiSvg id={secenek.id} />
                <div className="min-w-0">
                  <span className="block text-[13px] font-extrabold text-[#EDF0FF]">
                    {secenek.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-[#A5ABBF]">
                    {KART_BOYUTU_ALT_YAZI[secenek.id]}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {durumMesaji ? (
        <p role="status" className="mt-3 text-xs font-semibold text-[#EDF0FF]">
          {durumMesaji}
        </p>
      ) : null}
    </section>
  );
}

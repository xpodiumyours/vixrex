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
  onKendiFotografiSecildi?: (dosya: File) => void | Promise<void>;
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

  async function sablonSec(id: VitrinTemplateId): Promise<void> {
    const oncekiSablon = sablon;
    setSablon(id);
    gorunumContext?.guncelle({ vitrinTemplate: id });
    onGorunumDegisti?.({
      vitrinTemplate: id,
      productCardSize: kartBoyutu,
      heroImage: seciliKapak,
    });
    if (olusturmaModu) {
      setDurumMesaji("Şablon seçildi, vitrin oluşurken uygulanacak.");
      return;
    }
    setKaydediliyor(true);
    setDurumMesaji("Kaydediliyor…");
    try {
      await gorunumuKaydet("vitrin_template", id);
      setDurumMesaji("Kaydedildi.");
    } catch (error) {
      setSablon(oncekiSablon);
      gorunumContext?.guncelle({ vitrinTemplate: oncekiSablon });
      onGorunumDegisti?.({
        vitrinTemplate: oncekiSablon,
        productCardSize: kartBoyutu,
        heroImage: seciliKapak,
      });
      setDurumMesaji(`Kaydedilemedi: ${hataMetni(error)}`);
    } finally {
      setKaydediliyor(false);
    }
  }

  async function kartBoyutuSec(id: ProductCardSize): Promise<void> {
    const oncekiKartBoyutu = kartBoyutu;
    setKartBoyutu(id);
    gorunumContext?.guncelle({ productCardSize: id });
    onGorunumDegisti?.({
      vitrinTemplate: sablon,
      productCardSize: id,
      heroImage: seciliKapak,
    });
    if (olusturmaModu) {
      setDurumMesaji("Kart boyutu seçildi, vitrin oluşurken uygulanacak.");
      return;
    }
    setKaydediliyor(true);
    setDurumMesaji("Kaydediliyor…");
    try {
      await gorunumuKaydet("product_card_size", id);
      setDurumMesaji("Kaydedildi.");
    } catch (error) {
      setKartBoyutu(oncekiKartBoyutu);
      gorunumContext?.guncelle({ productCardSize: oncekiKartBoyutu });
      onGorunumDegisti?.({
        vitrinTemplate: sablon,
        productCardSize: oncekiKartBoyutu,
        heroImage: seciliKapak,
      });
      setDurumMesaji(`Kaydedilemedi: ${hataMetni(error)}`);
    } finally {
      setKaydediliyor(false);
    }
  }

  async function kapakSec(url: string): Promise<void> {
    const oncekiKapak = seciliKapak;
    setSeciliKapak(url);
    gorunumContext?.guncelle({ heroImage: url });
    onKapakSecildi?.(url);
    onGorunumDegisti?.({
      vitrinTemplate: sablon,
      productCardSize: kartBoyutu,
      heroImage: url,
    });
    if (olusturmaModu) {
      setDurumMesaji("Kapak seçildi.");
      if (compact) setKapakAcik(false);
      return;
    }
    setKaydediliyor(true);
    setDurumMesaji("Kaydediliyor…");
    try {
      await kapagiKaydet(url);
      setDurumMesaji("Kaydedildi.");
      if (compact) setKapakAcik(false);
    } catch (error) {
      setSeciliKapak(oncekiKapak);
      gorunumContext?.guncelle({ heroImage: oncekiKapak });
      onKapakSecildi?.(oncekiKapak);
      onGorunumDegisti?.({
        vitrinTemplate: sablon,
        productCardSize: kartBoyutu,
        heroImage: oncekiKapak,
      });
      setDurumMesaji(`Kaydedilemedi: ${hataMetni(error)}`);
    } finally {
      setKaydediliyor(false);
    }
  }

  async function fotografSec(dosya: File): Promise<void> {
    if (onKendiFotografiSecildi) {
      await onKendiFotografiSecildi(dosya);
      setDurumMesaji("Fotoğrafın seçildi.");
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

  const secimButonSinifi = (secili: boolean) =>
    `min-h-[44px] min-w-0 rounded-xl border px-3 py-2.5 text-left transition-colors ${
      secili
        ? "border-[#147DFF] bg-[#147DFF] text-white"
        : "border-[#294D88]/70 bg-[#050B1A]/70 text-[#F7FBFF] hover:border-[#147DFF]"
    }`;

  const kompaktPillSinifi = (secili: boolean) =>
    `shrink-0 rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
      secili
        ? "border-[#147DFF] bg-[#147DFF] text-white"
        : "border-[#294D88]/70 bg-[#050B1A]/70 text-[#E6EEFF] hover:border-[#147DFF]"
    }`;

  const kompaktAksiyonSinifi =
    "inline-flex min-h-[36px] items-center rounded-full border border-[#294D88]/70 bg-[#050B1A]/70 px-3 text-[11px] font-bold text-[#E6EEFF] transition-colors hover:border-[#147DFF]";

  if (compact) {
    return (
      <section
        data-vitrin-gorunum-secici="true"
        aria-label="Vitrin görünümü"
        className="w-full min-w-0 rounded-2xl border border-[#294D88]/60 bg-[#0B1730] px-3 py-2.5 text-[#F7FBFF]"
      >
        <h2 className="text-[13px] font-extrabold leading-tight">Vitrin Görünümü — Hemen Seç Kullan</h2>
        <div className="mt-2 flex min-w-0 flex-wrap gap-1.5">
          {VITRIN_TEMPLATE_OPTIONS.map((secenek) => (
            <button
              key={secenek.id}
              type="button"
              aria-pressed={sablon === secenek.id}
              disabled={kaydediliyor}
              onClick={() => void sablonSec(secenek.id)}
              className={`rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                sablon === secenek.id
                  ? "border-[#147DFF] bg-[#147DFF] text-white"
                  : "border-[#294D88]/70 bg-[#050B1A]/70 text-[#E6EEFF] hover:border-[#147DFF]"
              }`}
            >
              {secenek.id}. {secenek.label}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-expanded={kapakAcik}
              onClick={() => setKapakAcik((acik) => !acik)}
              className={kompaktAksiyonSinifi}
            >
              {kapakAcik ? "Hazır Kapakları Gizle" : "Hazır Kapak Seç"}
            </button>
            <label
              htmlFor={`${dosyaKimligi}-kapak-dosya`}
              className="inline-flex min-h-[36px] cursor-pointer items-center rounded-full border border-[#147DFF]/60 bg-[#147DFF]/15 px-3 text-[11px] font-bold text-[#E6EEFF] transition-colors hover:border-[#147DFF]"
            >
              Fotoğraf Yükle
            </label>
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
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {PRODUCT_CARD_SIZE_OPTIONS.map((secenek) => (
              <button
                key={secenek.id}
                type="button"
                aria-pressed={kartBoyutu === secenek.id}
                disabled={kaydediliyor}
                onClick={() => void kartBoyutuSec(secenek.id)}
                className={kompaktPillSinifi(kartBoyutu === secenek.id)}
              >
                {secenek.label}
              </button>
            ))}
          </div>
        </div>
        {kapakAcik ? (
          <div className="mt-2 min-w-0">
            <div className="mb-1.5 flex items-center gap-2">
              <button
                type="button"
                aria-pressed={tumSektorMu}
                onClick={() => {
                  setTumSektorMu(true);
                }}
                className={`inline-flex min-h-[30px] items-center rounded-full border px-2.5 text-[10px] font-bold transition-colors ${
                  tumSektorMu
                    ? "border-[#147DFF] bg-[#147DFF] text-white"
                    : "border-[#294D88]/70 bg-[#050B1A]/70 text-[#E6EEFF] hover:border-[#147DFF]"
                }`}
              >
                Tüm Sektörler
              </button>
              {tumSektorMu ? (
                <button
                  type="button"
                  onClick={() => {
                    setTumSektorMu(false);
                  }}
                  className="inline-flex min-h-[30px] items-center rounded-full border border-[#294D88]/70 bg-[#050B1A]/70 px-2.5 text-[10px] font-bold text-[#E6EEFF] transition-colors hover:border-[#147DFF]"
                >
                  Sektörüm
                </button>
              ) : null}
            </div>
            {kapakYukleniyor ? (
              <p className="text-[11px] text-slate-300">Hazır kapaklar yükleniyor…</p>
            ) : kapakHatasi && kapakListesiKategorisi === istenenKapakKategorisi ? (
              <p className="text-[11px] leading-relaxed text-amber-200">{kapakHatasi}</p>
            ) : kapaklar.length === 0 ? (
              <p className="text-[11px] text-slate-300">Hazır kapaklar yükleniyor…</p>
            ) : (
              <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
                {kapaklar.map((kapak) => (
                  <button
                    key={kapak.url}
                    type="button"
                    aria-pressed={seciliKapak === kapak.url}
                    aria-label={kapak.baslik ? `Hazır kapak: ${kapak.baslik}` : "Hazır kapağı seç"}
                    disabled={kaydediliyor}
                    onClick={() => void kapakSec(kapak.url)}
                    className={`relative h-[68px] w-[102px] shrink-0 overflow-hidden rounded-xl border transition-colors ${
                      seciliKapak === kapak.url
                        ? "border-[#147DFF] ring-2 ring-[#147DFF]"
                        : "border-[#294D88]/70 hover:border-[#147DFF]"
                    }`}
                  >
                    <Image
                      src={kapak.url}
                      alt=""
                      fill
                      sizes="102px"
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}
        {durumMesaji ? (
          <p role="status" className="mt-1.5 text-[11px] font-semibold text-[#E6EEFF]">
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
      className="w-full min-w-0 rounded-2xl border border-[#294D88]/60 bg-[#0B1730] p-4 text-[#F7FBFF]"
    >
      <h2 className="text-base font-extrabold">Vitrin Görünümü — Hemen Seç Kullan</h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-300">
        Şablon, kapak ve kart boyutu seçtiğin anda önizlemede anında değişir.
      </p>

      <div className="mt-4">
        <h3 className="text-sm font-bold">Vitrin Şablonu</h3>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {VITRIN_TEMPLATE_OPTIONS.map((secenek) => (
            <button
              key={secenek.id}
              type="button"
              aria-pressed={sablon === secenek.id}
              disabled={kaydediliyor}
              onClick={() => void sablonSec(secenek.id)}
              className={secimButonSinifi(sablon === secenek.id)}
            >
              <span className="block text-[13px] font-extrabold">
                {secenek.id}. {secenek.label}
              </span>
              <span className="mt-1 block text-[11px] leading-snug opacity-80">
                {secenek.aciklama}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-sm font-bold">Kapak Görseli</h3>
          <button
            type="button"
            aria-expanded={kapakAcik}
            onClick={() => setKapakAcik((acik) => !acik)}
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[#294D88]/70 bg-[#050B1A]/70 px-3 text-[13px] font-bold transition-colors hover:border-[#147DFF]"
          >
            {kapakAcik ? "Hazır Kapakları Gizle" : "Hazır Kapak Seç"}
          </button>
          <button
            type="button"
            aria-pressed={tumSektorMu}
            onClick={() => {
              setTumSektorMu(true);
              setKapakAcik(true);
            }}
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[#294D88]/70 bg-[#050B1A]/70 px-3 text-[13px] font-bold transition-colors hover:border-[#147DFF]"
          >
            Tüm Sektörler
          </button>
          <label
            htmlFor={`${dosyaKimligi}-kapak-dosya`}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-[#147DFF]/60 bg-[#147DFF]/15 px-3 text-[13px] font-bold text-[#E6EEFF] transition-colors hover:border-[#147DFF]"
          >
            Kendi Fotoğrafımı Yükle
          </label>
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
        </div>
        {kapakAcik ? (
          <div className="mt-2 min-w-0">
            {kapakYukleniyor ? (
              <p className="text-xs text-slate-300">Hazır kapaklar yükleniyor…</p>
            ) : kapakHatasi && kapakListesiKategorisi === istenenKapakKategorisi ? (
              <p className="text-xs leading-relaxed text-amber-200">{kapakHatasi}</p>
            ) : kapaklar.length === 0 ? (
              <p className="text-xs text-slate-300">Hazır kapaklar yükleniyor…</p>
            ) : (
              <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
                {kapaklar.map((kapak) => (
                  <button
                    key={kapak.url}
                    type="button"
                    aria-pressed={seciliKapak === kapak.url}
                    aria-label={kapak.baslik ? `Hazır kapak: ${kapak.baslik}` : "Hazır kapağı seç"}
                    disabled={kaydediliyor}
                    onClick={() => void kapakSec(kapak.url)}
                    className={`relative h-16 w-24 min-h-[44px] shrink-0 overflow-hidden rounded-xl border transition-colors ${
                      seciliKapak === kapak.url
                        ? "border-[#147DFF] ring-2 ring-[#147DFF]"
                        : "border-[#294D88]/70 hover:border-[#147DFF]"
                    }`}
                  >
                    <Image
                      src={kapak.url}
                      alt=""
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : seciliKapak ? (
          <p className="mt-1 text-xs text-slate-300">Kapak görselin hazır.</p>
        ) : null}
      </div>

      <div className="mt-5">
        <h3 className="text-sm font-bold">Ürün Kartı Boyutu</h3>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {PRODUCT_CARD_SIZE_OPTIONS.map((secenek) => (
            <button
              key={secenek.id}
              type="button"
              aria-pressed={kartBoyutu === secenek.id}
              disabled={kaydediliyor}
              onClick={() => void kartBoyutuSec(secenek.id)}
              className={secimButonSinifi(kartBoyutu === secenek.id)}
            >
              <span className="block text-[13px] font-extrabold">{secenek.label}</span>
              <span className="mt-1 block text-[11px] leading-snug opacity-80">
                {secenek.aciklama}
              </span>
            </button>
          ))}
        </div>
      </div>

      {durumMesaji ? (
        <p role="status" className="mt-3 text-xs font-semibold text-[#E6EEFF]">
          {durumMesaji}
        </p>
      ) : null}
    </section>
  );
}


"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sahipFetch as sahipIstegi } from "@/lib/sahipIstegi";
import { FaturaKartGorseli } from "./FaturaKartGorseli";
import { buildProductCardFacts, buildProductDetailFacts, productPhotoCountBadge } from "@/lib/productCardPresentation";
import { faturaKatalogMetadatasi } from "@/lib/faturaUrunIcerigi";
import { faturaSonucunuBekle, type FaturaBeklemeSatir, type FaturaCanliIzleme } from "@/lib/faturaOtomatikBekleme";
import { Fatura3DKristalSahne } from "./Fatura3DKristalSahne";
import { FaturaCanliAkisPaneli, VixrexVektorAsistanSahnesi } from "./FaturaCanliAkisPaneli";
import { FaturaDetayCekmecesi } from "./FaturaDetayCekmecesi";
import { onizlemeKartGorselleri, onizlemeKartiGorseli } from "@/lib/faturaOnizlemeGorseli";
import { gecerliHttpsKaynakUrlMi } from "@/lib/faturaYayinKilidi";
import { FaturaAkisBasligi } from "./FaturaAkisBasligi";
import { FaturaIslemSonucu, type FaturaSonucKarti, type YazmaSonucu } from "./FaturaIslemSonucu";
import "./faturaSinematik.css";
import "./faturaAkis.css";
import {
  KART_DURUM_ETIKETI,
  kartDegerlendir,
} from "@/lib/faturaKartDurumu";
import {
  GUVEN_ESIGI,
  MAKS_BAYT,
  MAKS_SAYFA,
  TOPLU_UST_SINIR,
  bekleyenIslemKimliginiOku,
  bekleyenIslemKimliginiKaydet,
  bekleyenIslemKimliginiSil,
  trFiyatSayiYaz,
  paraYaz,
  fiyatSayisi,
  stokSayisi,
  faturaSatiriDurumunuHazirla,
  faturaSatirlarinaKarUygula,
  faturaSatirlariniGrupla,
  faturaUrunIstekGirdisi,
  grupEksikleriVeAdayi,
  type CeliskiBilgisi,
  type FaturaSatiri,
  type KatalogBilgisi,
  type AyniAlisverisAdayi,
  type KayitliSahipDurumu,
  type FaturaOkumaSatiri,
  type OncekiIslem,
  type FaturaOkumaSonucu,
  type SatirDurumu,
} from "./faturaTezgahYardimcilari";

const TASLAK_KATALOG_ACIKLAMASI =
  "Üretici firmanın güncel dijital ürün kataloğu (resmî site haritası) bulunamadığı ve telif güvenliği gereği pazaryerlerinden izinsiz görsel çekilmediği için ürün taslağa ayrıldı. Ürünlerim ekranından telefonunuzla fotoğraf ekleyip yayınlayabilirsiniz.";

export type {
  CeliskiBilgisi,
  FaturaSatiri,
  KatalogBilgisi,
  AyniAlisverisAdayi,
  KayitliSahipDurumu,
  FaturaOkumaSatiri,
  OncekiIslem,
  FaturaOkumaSonucu,
  SatirDurumu,
};
export { faturaSatiriDurumunuHazirla };

export interface FiyatiGirilenYayinlaSecenekleri {
  storeSlug: string;
  satirlar: SatirDurumu[];
  degerlendirmeler: Array<ReturnType<typeof kartDegerlendir>>;
  belge: FaturaOkumaSonucu | null;
  categories: Array<{ id: string; name: string; product_template_key?: string | null }>;
  sahipSecimleriniKaydet: (kaydedilecek: SatirDurumu[]) => Promise<void>;
  onUploaded: () => Promise<void>;
  fetcher?: typeof fetch;
  yonlendir?: (hedefUrl: string) => void;
}

export function fiyatiGirilenYayinAdayiMi(
  satir: SatirDurumu,
  degerlendirme: ReturnType<typeof kartDegerlendir>,
): boolean {
  const girilenFiyat = fiyatSayisi(satir.satisFiyati);
  return (
    girilenFiyat !== null &&
    girilenFiyat > 0 &&
    degerlendirme.onaylanabilir &&
    !satir.ayniAlisverisTekrari &&
    !(satir.birlestirmeAdayi && !satir.urunId)
  );
}

export interface SahipSecimleriniKaydetSecenekleri {
  storeSlug: string;
  islemKimligi: string;
  kaydedilecek: SatirDurumu[];
  fetcher?: typeof fetch;
}

export async function sahipSecimleriniKaydetParcali({
  storeSlug,
  islemKimligi,
  kaydedilecek,
  fetcher = sahipIstegi,
}: SahipSecimleriniKaydetSecenekleri): Promise<void> {
  if (kaydedilecek.length === 0) return;
  let kaydedilen = 0;
  for (let baslangic = 0; baslangic < kaydedilecek.length; baslangic += TOPLU_UST_SINIR) {
    const parca = kaydedilecek.slice(baslangic, baslangic + TOPLU_UST_SINIR);
    const cevap = await fetcher("/api/fatura-islem", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: storeSlug,
        islemKimligi,
        satirlar: parca.map((satir, parcaIndeksi) => ({
          satirSirasi: baslangic + parcaIndeksi,
          sahipDurumu: {
            satisFiyati: satir.satisFiyati,
            stok: satir.stok,
            stokOnaylandi: satir.stokOnaylandi,
            kategoriId: satir.kategoriId,
            onayli: satir.onayli,
            esnafGorselleri: satir.esnafGorselleri,
          },
        })),
      }),
    });
    if (!cevap.ok) {
      const govde = await cevap.json().catch(() => null);
      const mesaj =
        govde && typeof govde.hata === "string" ? govde.hata : "Değişikliklerin kaydedilemedi. Tekrar dene.";
      throw new Error(`${mesaj} (${kaydedilen}/${kaydedilecek.length} satır kaydedildi)`);
    }
    kaydedilen += parca.length;
  }
}

/**
 * Kâr marjı aracının yanındaki Yayınla düğmesi:
 * Yalnızca satış fiyatı girilmiş ve birleştirme beklemeyen uygun ürün kartlarını
 * 1) sahipSecimleriniKaydet (sunucu owner_state açık onayı),
 * 2) POST /api/products/batch (Kural 32 alış fiyatı yalıtımlı taslak kaydı),
 * 3) POST /api/fatura-yayinla (SQL publish_invoice_product telif & kanıt kapısı)
 * adımlarından geçirip doğrudan Vitrin Düzenle (/v/<slug>?editor=1&fatura=1) sayfasına yönlendirir.
 */
export async function fiyatiGirilenKartlariYayinlaAkisi({
  storeSlug,
  satirlar,
  degerlendirmeler,
  belge,
  categories,
  sahipSecimleriniKaydet,
  onUploaded,
  fetcher = sahipIstegi,
  yonlendir,
}: FiyatiGirilenYayinlaSecenekleri): Promise<{
  onaylananSatirlar: SatirDurumu[];
  yayinaGonderilenSayi: number;
  hedefUrl: string;
}> {
  const gonderilecek = satirlar
    .map((satir, sira) => ({ satir, sira, degerlendirme: degerlendirmeler[sira] }))
    .filter(({ satir, degerlendirme }) => fiyatiGirilenYayinAdayiMi(satir, degerlendirme));

  if (gonderilecek.length === 0) {
    throw new Error("Yayınlamak için en az bir ürüne satış fiyatı girin.");
  }

  const secili = new Set(gonderilecek.map((girdi) => girdi.sira));
  const onaylananSatirlar = satirlar.map((satir, index) =>
    secili.has(index)
      ? { ...satir, onayli: true, stokOnaylandi: stokSayisi(satir.stok) !== null }
      : satir,
  );

  await sahipSecimleriniKaydet(onaylananSatirlar);

  const istekler = gonderilecek.map(({ sira, degerlendirme }) => ({
    sira,
    govde: faturaUrunIstekGirdisi(
      onaylananSatirlar[sira],
      sira,
      degerlendirme,
      belge,
      categories,
      false,
    ),
  }));

  const birlesenSatirlar: YazmaSonucu["satirlar"] = [];
  for (let baslangic = 0; baslangic < istekler.length; baslangic += TOPLU_UST_SINIR) {
    const parca = istekler.slice(baslangic, baslangic + TOPLU_UST_SINIR);
    const cevap = await fetcher("/api/products/batch", {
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
      if (genelSira === undefined) {
        throw new Error("Ürün taslağı ile fatura satırı uyuşmuyor.");
      }
      birlesenSatirlar.push({ ...kayit, sira: genelSira });
    }
  }

  const kaydedilenler = birlesenSatirlar.filter(
    (satir) => satir.durum === "yayinda" || satir.durum === "hazir" || satir.durum === "taslak",
  );
  if (kaydedilenler.length < 1) {
    const sebep = birlesenSatirlar.map((item) => item.sebep).filter(Boolean).join(" · ");
    throw new Error(sebep || "Hiçbir ürün kartı kaydedilemedi.");
  }

  const yayinlanacakIdler = [
    ...new Set(
      birlesenSatirlar
        .filter((satir) => (satir.durum === "taslak" || satir.durum === "hazir") && Boolean(satir.id))
        .map((satir) => satir.id as string),
    ),
  ];

  let yayinVeyaHazirToplam = birlesenSatirlar.filter((satir) => satir.durum === "yayinda").length;
  const yayinSebepleri: string[] = [];
  let hedefSlug = storeSlug;

  for (let baslangic = 0; baslangic < yayinlanacakIdler.length; baslangic += TOPLU_UST_SINIR) {
    const parca = yayinlanacakIdler.slice(baslangic, baslangic + TOPLU_UST_SINIR);
    const cevap = await fetcher("/api/fatura-yayinla", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: hedefSlug, productIds: parca }),
    });
    const govde = await cevap.json().catch(() => null);
    if (!cevap.ok) {
      if (yayinVeyaHazirToplam > 0 && govde?.kod === "URUN_KAPASITESI_DOLDU") {
        break;
      }
      throw new Error(
        govde && typeof govde.hata === "string" ? govde.hata : "Ürünler yayınlanamadı.",
      );
    }
    if (typeof govde?.slug === "string" && govde.slug.trim()) {
      hedefSlug = govde.slug.trim();
    }
    const donenSatirlar = Array.isArray(govde?.satirlar)
      ? (govde.satirlar as Array<{ durum?: string; sebep?: string }>)
      : [];
    for (const s of donenSatirlar) {
      if (s.durum === "yayinda" || s.durum === "hazir") {
        yayinVeyaHazirToplam += 1;
      } else if (typeof s.sebep === "string" && s.sebep.trim()) {
        yayinSebepleri.push(s.sebep.trim());
      }
    }
  }

  if (yayinlanacakIdler.length > 0 && yayinVeyaHazirToplam < 1) {
    throw new Error(yayinSebepleri.join(" · ") || "Ürünler yayın kapısından geçemedi.");
  }

  await onUploaded();

  const hedefYol = `/v/${encodeURIComponent(hedefSlug)}?editor=1&fatura=1`;
  const hedefUrl =
    typeof window !== "undefined" && window.location?.origin
      ? new URL(hedefYol, window.location.origin).toString()
      : hedefYol;

  if (yonlendir) {
    yonlendir(hedefUrl);
  } else if (typeof window !== "undefined") {
    window.location.assign(hedefUrl);
  }

  return {
    onaylananSatirlar,
    yayinaGonderilenSayi: gonderilecek.length,
    hedefUrl,
  };
}

export interface InvoiceToProductsProps {
  storeSlug: string;
  categories?: Array<{ id: string; name: string; product_template_key?: string | null }>;
  onUploaded: () => Promise<void>;
  onClose?: () => void;
  baslangicIslemKimligi?: string;
  okuyucuHazir?: boolean;
  storePublished?: boolean;
  storeAddress?: string | null;
  storeDistrictName?: string | null;
  storeProvinceName?: string | null;
  storeGoogleBusinessLink?: string | null;
}

type FaturaKartGrubu = ReturnType<typeof faturaSatirlariniGrupla>[number];

export type FaturaKartFiltresi = "tumu" | "hazir" | "kontrol" | "onayli";

export function faturaKartOzeti(kartGruplari: ReadonlyArray<FaturaKartGrubu>): {
  kanitliSayisi: number;
  kontrolSayisi: number;
  baslik: string;
  taslakAyriBolumRozeti: boolean;
} {
  const kanitliSayisi = kartGruplari.filter((grup) => grup.sonuc === "kanitli").length;
  const kontrolSayisi = kartGruplari.length - kanitliSayisi;
  return {
    kanitliSayisi,
    kontrolSayisi,
    baslik: kanitliSayisi > 0 ? `${kanitliSayisi} Ürün Kartı Hazır` : `${kartGruplari.length} Taslak Ürün Kaydedildi`,
    taslakAyriBolumRozeti: kanitliSayisi > 0 && kontrolSayisi > 0,
  };
}

export function faturaKartBolumleriniHazirla(
  kartGruplari: ReadonlyArray<FaturaKartGrubu>,
  kartFiltre: FaturaKartFiltresi,
): { ayriTaslakBolumu: boolean; kartBolumleri: Array<{ taslak: boolean; gruplar: FaturaKartGrubu[] }> } {
  const gorunenGruplar = kartGruplari.filter((grup) => {
    if (kartFiltre === "hazir") return grup.sonuc === "kanitli";
    if (kartFiltre === "kontrol") return grup.sonuc !== "kanitli";
    if (kartFiltre === "onayli") return grup.hepsiOnayli;
    return true;
  });
  const hazirGruplar = gorunenGruplar.filter((grup) => grup.sonuc === "kanitli");
  const taslakGruplari = gorunenGruplar.filter((grup) => grup.sonuc !== "kanitli");
  const ayriTaslakBolumu = kartFiltre === "tumu" && taslakGruplari.length > 0;
  const kartBolumleri = [
    { taslak: false, gruplar: ayriTaslakBolumu ? hazirGruplar : gorunenGruplar },
    ...(ayriTaslakBolumu ? [{ taslak: true, gruplar: taslakGruplari }] : []),
  ].filter((bolum) => bolum.taslak || bolum.gruplar.length > 0 || !ayriTaslakBolumu);
  return { ayriTaslakBolumu, kartBolumleri };
}

export function faturaKartDegerlendirmeleri(
  satirlar: ReadonlyArray<SatirDurumu>,
  categories: ReadonlyArray<{ id: string; product_template_key?: string | null }>,
): Array<ReturnType<typeof kartDegerlendir>> {
  return satirlar.map((satir) =>
    kartDegerlendir({
      satir,
      satisFiyati: fiyatSayisi(satir.satisFiyati),
      stok: stokSayisi(satir.stok),
      esnafGorselleri: satir.esnafGorselleri,
      onaylandi: satir.onayli,
      templateKey: categories.find((kategori) => kategori.id === satir.kategoriId)?.product_template_key,
    }),
  );
}

export interface FaturaUrunKartListesiProps {
  satirlar: SatirDurumu[];
  degerlendirmeler: Array<ReturnType<typeof kartDegerlendir>>;
  kartFiltre: FaturaKartFiltresi;
  categories: Array<{ id: string; name: string; product_template_key?: string | null }>;
  yukleniyor: boolean;
  belge?: Pick<FaturaOkumaSonucu, "aramaSuruyor"> | null;
  yaziliyor: boolean;
  duzeltilen: number | null;
  onCekmeceAc: (index: number) => void;
  onSatirGuncelle: (hedef: number | number[], degisiklik: Partial<SatirDurumu>) => void;
  onSatirFiyatBicimle: (indeksler: number[], fiyat: string) => void;
  onAdaySec: (index: number, kaynak: string) => void;
  onBirlestirmeKarari: (hedef: number | number[], karar: "birlestir" | "ayri") => void;
}

export function FaturaUrunKartListesi({
  satirlar,
  degerlendirmeler,
  kartFiltre,
  categories,
  yukleniyor,
  belge,
  yaziliyor,
  duzeltilen,
  onCekmeceAc,
  onSatirGuncelle,
  onSatirFiyatBicimle,
  onAdaySec,
  onBirlestirmeKarari,
}: FaturaUrunKartListesiProps) {
  const kartGruplari = faturaSatirlariniGrupla(satirlar);
  const { kartBolumleri } = faturaKartBolumleriniHazirla(kartGruplari, kartFiltre);
  return (
    <>
      {kartBolumleri.map((bolum) => {
        const kartlar = bolum.gruplar.map((grup) => {
            const index = grup.kanonikIndex;
            const satir = satirlar[index];
            const degerlendirme = degerlendirmeler[index];
            const grupDurum = grupEksikleriVeAdayi(grup, satirlar, degerlendirmeler);
            const katalog = satir.katalog;
            const kaynakAdresi = gecerliHttpsKaynakUrlMi(katalog?.kaynak)
              ? (katalog?.kaynak ?? "").trim()
              : "";
            const urunBilgileri = katalog
              ? buildProductDetailFacts({ metadata: faturaKatalogMetadatasi(katalog) })
              : [];
            const dusukGuven = grup.indeksler.some((idx) => satirlar[idx].guven < GUVEN_ESIGI);
            const kartGorselleri = onizlemeKartGorselleri(satir);
            const kartGorseli = onizlemeKartiGorseli(satir.gorsel) ?? kartGorselleri[0] ?? null;
            const gosterilenAlis = grup.cokluBeden ? grup.enYuksekAlisFiyati : satir.alisBirimFiyat;
            const gosterilenAdet = grup.cokluBeden ? grup.toplamAdet : satir.adet;
            const kartOnayli = grup.cokluBeden ? grup.hepsiOnayli : satir.onayli;
            const kartOnaylanabilir = grup.indeksler.every((idx) => degerlendirmeler[idx].onaylanabilir);
            const grupTekrar = grup.indeksler.some((idx) => satirlar[idx].ayniAlisverisTekrari);
            const grupBirlestirmeBekliyor = grupDurum.bekleyenAdayIndeksler.length > 0;
            const satisSayi = fiyatSayisi(satir.satisFiyati);
            const karOrani =
              satisSayi !== null && gosterilenAlis !== null && gosterilenAlis > 0
                ? Math.round(((satisSayi - gosterilenAlis) / gosterilenAlis) * 100)
                : null;
            const rozetSinif = kartOnayli
              ? "fatura-rozet fatura-rozet--onayli"
              : grup.sonuc === "kanitli" && !dusukGuven
                ? "fatura-rozet"
                : "fatura-rozet fatura-rozet--kontrol";
            const rozetYazi = kartOnayli
              ? "✓ Onaylandı"
              : dusukGuven
                ? "Kontrol et"
                : KART_DURUM_ETIKETI[grup.sonuc];

            const tuketiciBasligi = grup.temizBaslik;
            const markaVeyaKategori =
              (katalog?.marka || satir.marka || katalog?.kategori || categories.find((k) => k.id === satir.kategoriId)?.name || "Vitrin Ürünü").trim();
            const tuketiciAltOzellik = (
              grup.cokluBeden
                ? [grup.renk, katalog?.gramaj]
                : [katalog?.beden || satir.beden, katalog?.varyant || satir.varyant, katalog?.gramaj]
            )
              .map((parca) => (typeof parca === "string" ? parca.trim() : ""))
              .filter(Boolean)
              .filter((parca, idx, dizi) => dizi.indexOf(parca) === idx)
              .join(" · ");
            const fotoSayacRozeti = productPhotoCountBadge(kartGorselleri.length);
            const kontrolSeridiGerekli = Boolean(grupBirlestirmeBekliyor || grup.sonuc !== "kanitli");
            const taslakNedeni = (grupDurum.uyariDetay || satir.uyari || "").trim();

            return (
              <article
                key={grup.anahtar}
                id={`card-${index}`}
                className={`fatura-kart owner-card relative overflow-hidden fatura-kart-${grup.sonuc}${kartOnayli ? " fatura-kart-onayli ring-2 ring-emerald-400/60" : ""}`}
                aria-label={tuketiciBasligi}
              >
                <div
                  className={`fatura-kart-medya relative aspect-[16/11] w-full overflow-hidden ${kartGorseli ? "bg-[#0B1730] border-b border-[var(--owner-border)]/60" : "bg-[var(--owner-bg-soft)] border-b border-[var(--owner-border)]/60"}`}
                >
                  {kartGorseli ? (
                    <FaturaKartGorseli
                      src={kartGorseli}
                      images={kartGorselleri}
                      alt={tuketiciBasligi}
                    />
                  ) : (
                    <div className="fatura-kart-gorselsiz w-full h-full flex items-center justify-center text-xs text-[var(--owner-muted)] bg-[var(--owner-bg-soft)]">
                      {yukleniyor || belge?.aramaSuruyor ? "Görsel hazırlanıyor" : "Üretici kataloğu yok (Taslak)"}
                    </div>
                  )}

                  <div className="fatura-kart-ust-katman pointer-events-none absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                    <span className={`${rozetSinif} rounded-full border px-2.5 py-[3px] text-[10px] font-bold uppercase tracking-[0.06em] backdrop-blur ${kartOnayli ? "border-emerald-400/50 bg-[#091226]/85 text-emerald-300" : grup.sonuc === "kanitli" && !dusukGuven ? "border-blue-400/40 bg-[#091226]/85 text-blue-300" : "border-amber-500/45 bg-[#091226]/85 text-amber-300"}`}>
                      {rozetYazi}
                    </span>
                    <button
                      type="button"
                      className="fatura-kart-menu-btn pointer-events-auto rounded-lg border border-[var(--owner-border)] bg-[var(--owner-surface)]/95 px-2.5 py-1 text-xs font-semibold text-[var(--owner-text)] shadow-sm backdrop-blur transition hover:border-[var(--owner-primary)] cursor-pointer"
                      onClick={() => onCekmeceAc(index)}
                      title="Detay ve kod düzeltme"
                      aria-label={`${tuketiciBasligi} detaylarını aç`}
                    >
                      Düzenle
                    </button>
                  </div>

                  {fotoSayacRozeti && kartGorselleri.length <= 1 && (
                    <span className="pointer-events-none absolute bottom-2 right-3 z-10 rounded-full border border-white/15 bg-[#091226]/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                      {fotoSayacRozeti}
                    </span>
                  )}
                </div>

                <div className="fatura-kart-govde flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <h3 className="fatura-ad line-clamp-2 min-h-[40px] text-[15px] font-bold leading-[1.32] text-[var(--owner-text)]">{tuketiciBasligi}</h3>
                    <div className="fatura-kart-ust-meta mt-1 flex items-center justify-between gap-2 text-xs text-[var(--owner-muted)]">
                      <span className="min-w-0 truncate">
                        {markaVeyaKategori}
                      </span>
                      {gosterilenAdet !== null && (
                        <span className="fatura-kart-adet-rozet shrink-0">
                          {gosterilenAdet}{satir.birim?.trim() ? ` ${satir.birim.trim()}` : " adet"}
                        </span>
                      )}
                    </div>

                    {(tuketiciAltOzellik || kaynakAdresi) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {tuketiciAltOzellik && (
                          <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 truncate max-w-full">
                            {tuketiciAltOzellik}
                          </span>
                        )}
                        {kaynakAdresi && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            <svg className="h-2.5 w-2.5 shrink-0 text-emerald-400" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                              <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z" />
                            </svg>
                            <span>Resmî Katalog</span>
                          </span>
                        )}
                      </div>
                    )}

                    {grup.cokluBeden && (
                      <div className="fatura-beden-dokumu mt-2 flex flex-wrap gap-1.5" aria-label="Beden dağılımı">
                        {grup.bedenSatirlari.map((b) => (
                          <span
                            key={`${grup.anahtar}-${b.index}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold text-slate-200 tabular-nums"
                          >
                            <span>{b.beden}:</span>
                            <span>{b.adet ?? 0} ad</span>
                            {b.alisBirimFiyat !== null && (
                              <span className="text-slate-400">· {trFiyatSayiYaz(b.alisBirimFiyat)} ₺</span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}

                    {kontrolSeridiGerekli && (
                      <button
                        type="button"
                        className="fatura-detay-serit text-[11px] text-sky-400 hover:text-sky-300 font-medium mt-1.5 flex items-center gap-1 cursor-pointer"
                        onClick={() => onCekmeceAc(index)}
                      >
                        <span>
                          {grupBirlestirmeBekliyor
                            ? "Vitrinde benzer kart var — seçim yap"
                            : bolum.taslak && taslakNedeni
                              ? null
                              : grupDurum.uyariDetay}
                        </span>
                        <strong>Detay</strong>
                      </button>
                    )}
                  </div>

                  {bolum.taslak && (grupDurum.uyariDetay || satir.uyari || "").trim() ? (
                    <div className="mt-2 rounded-lg border-l-2 border-[#147DFF] bg-[#147DFF]/10 px-3 py-2 text-xs leading-relaxed text-slate-200">
                      <strong className="font-bold text-[#57B7FF]">Neden ayrıldı:</strong>{" "}
                      {(grupDurum.uyariDetay || satir.uyari || "").trim()}
                    </div>
                  ) : null}

                  {grupDurum.ilkBirlestirmeAdayi && (
                    <div className="fatura-birlestir-kutu" role="status">
                      <p>
                        Vitrinde aynı ürün olabilecek bir kart var:{" "}
                        <strong>{grupDurum.ilkBirlestirmeAdayi.ad || "kayıtlı ürün"}</strong>. Barkod okunmadığı
                        için aynı ürün olduğu kanıtlanamadı; bu yüzden kart açılmadan önce sana soruyoruz.
                      </p>
                      <div className="fatura-birlestir-butonlar">
                        <button
                          type="button"
                          className="fatura-ikincil"
                          onClick={() => void onBirlestirmeKarari(grupDurum.bekleyenAdayIndeksler, "birlestir")}
                          disabled={yaziliyor || yukleniyor}
                        >
                          Aynı ürün — kartları birleştir
                        </button>
                        <button
                          type="button"
                          className="fatura-ikincil"
                          onClick={() => void onBirlestirmeKarari(grupDurum.bekleyenAdayIndeksler, "ayri")}
                          disabled={yaziliyor || yukleniyor}
                        >
                          Farklı ürün — ayrı kart aç
                        </button>
                      </div>
                    </div>
                  )}

                  <details className="fatura-duzelt">
                    <summary>Kaynak ve ürün bilgileri</summary>

                    {(satir.celiski?.adaylar.length ?? 0) > 0 && (
                      <ul className="fatura-adaylar">
                        {satir.celiski?.adaylar.map((aday) => (
                          <li key={aday.kaynak}>
                            {gecerliHttpsKaynakUrlMi(aday.kaynak) ? (
                              <a href={aday.kaynak} target="_blank" rel="noreferrer">{aday.ad}</a>
                            ) : (
                              aday.ad
                            )}
                            {gecerliHttpsKaynakUrlMi(aday.kaynak) && Array.isArray(aday.gorseller) && (
                              <button
                                type="button"
                                onClick={() => void onAdaySec(index, aday.kaynak)}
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
                        {kaynakAdresi ? (
                          <>
                            <a href={kaynakAdresi} target="_blank" rel="noreferrer">Kaynak</a>
                            {" · "}
                          </>
                        ) : null}
                        {katalog.kaynakFirma}
                        {" · "}
                        {katalog.dayanak === "barkod" ? "barkod" : katalog.dayanak === "ad" ? "ürün adı" : "ürün kodu"}
                        {" · "}
                        {degerlendirme.gorseller.length} fotoğraf
                      </div>
                    ) : (
                      <div className="fatura-eslesme fatura-eslesme-yok">
                        Üretici kataloğu yok (Taslak)
                        <p className="fatura-aciklama" style={{ marginTop: "0.3rem" }}>
                          {TASLAK_KATALOG_ACIKLAMASI}
                        </p>
                      </div>
                    )}

                    {katalog && !kaynakAdresi ? (
                      <p className="fatura-aciklama" style={{ marginTop: "0.3rem" }}>
                        {bolum.taslak && taslakNedeni ? TASLAK_KATALOG_ACIKLAMASI : satir.uyari?.trim() || TASLAK_KATALOG_ACIKLAMASI}
                      </p>
                    ) : null}

                    {katalog?.aciklama ? (
                      <p className="fatura-aciklama" style={{ marginTop: "0.3rem" }}>{katalog.aciklama}</p>
                    ) : katalog ? (
                      <div className="fatura-durum">Kaynaktan açıklama gelmedi.</div>
                    ) : null}

                    {urunBilgileri.length > 0 && (
                      <section className="mt-2 rounded-lg border border-white/10 p-2" aria-label="Ürün bilgileri">
                        <h4 className="mb-1 text-[11px] font-bold text-white">Ürün bilgileri</h4>
                        <dl className="grid gap-1 text-[11px]">
                          {urunBilgileri.map((ozellik, sira) => (
                            <div key={`${ozellik.key}-${sira}`} className="grid grid-cols-[minmax(72px,0.65fr)_minmax(0,1fr)] gap-1.5">
                              <dt className="font-semibold text-slate-400">{ozellik.label}</dt>
                              <dd className="break-words text-slate-100">{ozellik.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    )}

                    {katalog?.dogrulamaDurumu && (
                      <p className="fatura-durum" style={{ marginTop: "0.25rem" }}>
                        Katalog doğrulaması: {katalog.dogrulamaDurumu}
                      </p>
                    )}
                  </details>

                  <div className="fatura-kart-alt flex flex-col gap-3">
                    <div className="h-px w-full bg-[#294D88]/55" />
                    <div className="fatura-fiyat-izgara grid grid-cols-2 gap-2.5">
                      <div className="fatura-alis-kutu rounded-xl border border-[var(--owner-border)]/70 bg-[var(--owner-bg-soft)] px-3 py-1.5">
                        <span className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--owner-muted)]">Alış</span>
                        <strong className="mt-1 block text-sm font-bold tabular-nums text-[var(--owner-text-alt)]">{paraYaz(gosterilenAlis)}</strong>
                      </div>

                      <label className="fatura-fiyat block rounded-xl border border-[var(--owner-border)] bg-[var(--owner-bg-soft)] px-3 py-1.5 transition-colors focus-within:border-[#147DFF]">
                        <span className="fatura-satis-etiket flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--owner-muted)]">
                          <span>Satış fiyatı</span>
                          {karOrani !== null && <span className="fatura-kar-rozet text-[10px] font-bold tabular-nums text-emerald-400">+%{karOrani}</span>}
                        </span>
                        <span className="fatura-satis-giris-satir mt-1 flex items-center justify-between gap-1.5">
                          <input
                            aria-label={`${tuketiciBasligi} satış fiyatı`}
                            inputMode="decimal"
                            placeholder="0,00"
                            value={satir.satisFiyati}
                            onChange={(e) => onSatirGuncelle(grup.indeksler, { satisFiyati: e.target.value })}
                            onBlur={() => {
                              const sayisal = fiyatSayisi(satir.satisFiyati);
                              if (sayisal !== null) {
                                const bicimli = trFiyatSayiYaz(sayisal);
                                if (bicimli !== satir.satisFiyati) onSatirFiyatBicimle(grup.indeksler, bicimli);
                              }
                            }}
                            disabled={yaziliyor}
                            className="min-w-0 flex-1 bg-transparent text-[16px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[var(--owner-text)] outline-none placeholder:text-sm placeholder:font-medium placeholder:text-[var(--owner-muted)]/70"
                          />
                          <span className="fatura-tl-birim shrink-0 text-xs font-bold text-[#57B7FF]">₺</span>
                        </span>
                      </label>
                    </div>

                    <button
                      type="button"
                      className={`fatura-onay flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[13.5px] font-bold tracking-[0.01em] transition cursor-pointer ${kartOnayli ? "fatura-onay-acik border border-[#10B981]/40 bg-[#10B981]/12 text-[#6EE7B7] hover:bg-[#10B981]/20" : "bg-[#147DFF] text-white shadow-sm hover:bg-[#147DFF]/90"}`}
                      aria-pressed={kartOnayli}
                      disabled={yaziliyor || grupTekrar || grupBirlestirmeBekliyor || (!kartOnaylanabilir && !kartOnayli)}
                      onClick={() => onSatirGuncelle(grup.indeksler, { onayli: !kartOnayli })}
                    >
                      {kartOnayli ? (
                        <>
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                          Onaylandı
                        </>
                      ) : (grupBirlestirmeBekliyor ? "Önce birleştirme seç" : "Kartı onayla")}
                    </button>

                    {grupDurum.bilgiEksikleri.length > 0 && (
                      <ul className="fatura-eksikler">
                        {grupDurum.bilgiEksikleri.map((eksik) => (
                          <li key={eksik}>{eksik}</li>
                        ))}
                      </ul>
                    )}

                    {grupTekrar && (
                      <p className="fatura-hata" role="status">
                        Bu ürün aynı alışverişin ilk belgesinde zaten var; stok ikinci kez eklenmez.
                      </p>
                    )}
                  </div>
                </div>
              </article>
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
                Fotoğraf Bekleyen {bolum.gruplar.length} Taslak Ürün (Müşterilere Gizli)
              </h2>
              <p className="mt-1.5 text-[11px] leading-5 text-slate-300 sm:text-xs">
                İsim, beden, stok ve alış fiyatları eksiksiz kaydedildi; hazır vitrin akışınızı bozmamak için ayrı bölüme alındı.
              </p>
              <div className="mt-3 fatura-izgara grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] items-stretch">
                {kartlar}
              </div>
            </section>
          );
        }
        return (
          <div
            key="ana"
            className="fatura-izgara grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] items-stretch"
          >
            {kartlar.length === 0 ? (
              <div className="fatura-onceki-bos text-center py-8 text-xs text-slate-500" style={{ gridColumn: "1 / -1" }}>
                Bu filtrede gösterilecek ürün kartı yok.
              </div>
            ) : (
              kartlar
            )}
          </div>
        );
      })}
    </>
  );
}

export default function InvoiceToProducts({
  storeSlug,
  categories = [],
  onUploaded,
  onClose,
  baslangicIslemKimligi,
  okuyucuHazir = true,
  storePublished = true,
  storeAddress = null,
  storeDistrictName = null,
  storeProvinceName = null,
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
  const [okunanOnizlemeSatirlar, setOkunanOnizlemeSatirlar] = useState<FaturaBeklemeSatir[]>([]);
  const [kartFiltre, setKartFiltre] = useState<FaturaKartFiltresi>("tumu");
  const [arkaPlanda, setArkaPlanda] = useState(false);
  const [cekmece, setCekmece] = useState<{ mod: "kart"; index: number } | { mod: "fark" } | null>(null);
  const [suruklemeAktif, setSuruklemeAktif] = useState(false);
  const [yuklenenDosyaAdi, setYuklenenDosyaAdi] = useState<string | null>(null);
  const [yuklenenOnizleme, setYuklenenOnizleme] = useState<string | null>(null);
  const [kartIlerleme, setKartIlerleme] = useState<{ hazir: number; toplam: number } | null>(null);
  const [canliIzleme, setCanliIzleme] = useState<FaturaCanliIzleme | null>(null);
  const aktifFaturaBeklemesi = useRef<Promise<FaturaOkumaSonucu> | null>(null);
  const faturaBeklemeIptali = useRef<AbortController | null>(null);
  const bekleyenFaturaSonucunuAl = useCallback(
    (ilk: FaturaOkumaSonucu): Promise<FaturaOkumaSonucu> => {
      if (aktifFaturaBeklemesi.current) return aktifFaturaBeklemesi.current;

      const controller = new AbortController();
      faturaBeklemeIptali.current = controller;
      const istek = faturaSonucunuBekle(ilk, {
        slug: storeSlug,
        signal: controller.signal,
        fetcher: sahipIstegi,
        onDurum: (durum) => {
          setBeklemeAsamasi(durum.asama === "kartlaniyor" ? "kartlaniyor" : "okunuyor");
          if (durum.okunanSatirlar && durum.okunanSatirlar.length > 0) {
            setOkunanOnizlemeSatirlar(durum.okunanSatirlar);
          }
          if (typeof durum.toplamKartSayisi === "number" && durum.toplamKartSayisi > 0) {
            setKartIlerleme({
              hazir: durum.hazirKartSayisi ?? 0,
              toplam: durum.toplamKartSayisi,
            });
          }
          if (durum.canliIzleme) {
            setCanliIzleme(durum.canliIzleme);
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
      await sahipSecimleriniKaydetParcali({ storeSlug, islemKimligi, kaydedilecek });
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
    () => faturaKartDegerlendirmeleri(satirlar, categories),
    [satirlar, categories],
  );

  const kartGruplari = useMemo(() => faturaSatirlariniGrupla(satirlar), [satirlar]);

  const hazirSayisi = kartGruplari.filter((grup) =>
    grup.indeksler.every((i) => degerlendirmeler[i]?.yayinaHazir && !satirlar[i].ayniAlisverisTekrari),
  ).length;

  const magazaAdresi = useMemo(() => {
    const varMi = Boolean(storeAddress || storeDistrictName || storeProvinceName);
    if (!varMi) return null;
    const ozet = buildProductCardFacts({
      storeLocation: {
        address: storeAddress,
        district_name: storeDistrictName,
        province_name: storeProvinceName,
      },
    });
    return ozet.location?.acikAdresMetni ?? ozet.location?.ilceIlMetni ?? null;
  }, [storeAddress, storeDistrictName, storeProvinceName]);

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

  const oncekiIslemleriYenile = useCallback(async () => {
    try {
      const cevap = await sahipIstegi(`/api/fatura-islem?slug=${encodeURIComponent(storeSlug)}`);
      if (!cevap.ok) return;
      const govde = await cevap.json().catch(() => null);
      if (govde && Array.isArray(govde.islemler)) {
        setOncekiIslemler(govde.islemler as OncekiIslem[]);
      }
    } catch {
      return;
    }
  }, [storeSlug]);

  useEffect(() => {
    let iptal = false;
    void (async () => {
      try {
        const cevap = await sahipIstegi(`/api/fatura-islem?slug=${encodeURIComponent(storeSlug)}`);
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
    setYukleniyor(true);
    try {
      const cevap = await sahipIstegi(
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
        setBelge(null); setSatirlar([]); setSonuc(null); setBeklemeAsamasi("okunuyor"); setOkunanOnizlemeSatirlar([]); setKartIlerleme(null); setCanliIzleme(null);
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
  async function birlestirmeKarariVer(hedef: number | number[], karar: "birlestir" | "ayri") {
    const indeksler = [...new Set(Array.isArray(hedef) ? hedef : [hedef])];
    if (!belge?.islemKimligi || yukleniyor || indeksler.length === 0) return;
    setHata(null);
    setYukleniyor(true);
    try {
      let acilan: FaturaOkumaSonucu | null = null;
      for (const satirSirasi of indeksler) {
        const cevap = await sahipIstegi("/api/fatura-eslestirme", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: storeSlug,
            islemKimligi: belge.islemKimligi,
            satirSirasi,
            karar,
          }),
        });
        const govde = await cevap.json().catch(() => null);
        if (!cevap.ok) {
          throw new Error(
            govde && typeof govde.hata === "string" ? govde.hata : "Karar kaydedilemedi. Tekrar dene.",
          );
        }
        acilan = govde as FaturaOkumaSonucu;
      }
      if (acilan) {
        const hazir = satirlariHazirla(acilan);
        setBelge(acilan);
        setSatirlar(hazir);
        if (hazir.some((satir) => satir.urunId)) await onUploaded();
        if (acilan.taslakKayitUyarisi) setHata(acilan.taslakKayitUyarisi);
      }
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
    const grupIndeksler =
      faturaSatirlariniGrupla(satirlar).find((g) => g.indeksler.includes(index))?.indeksler ?? [index];
    try {
      await sahipSecimleriniKaydet(satirlar);
      const cevap = await sahipIstegi("/api/fatura-satir-duzelt", {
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
      const guncellenenSatirlar = new Map<number, { satir: FaturaSatiri; onaySifirlandi: boolean }>();
      guncellenenSatirlar.set(index, {
        satir: govde.satir as FaturaSatiri,
        onaySifirlandi: Boolean(govde.onaySifirlandi),
      });
      for (const kardesIdx of grupIndeksler) {
        if (kardesIdx === index) continue;
        const kardesCevap = await sahipIstegi("/api/fatura-satir-duzelt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: storeSlug,
            islemKimligi: belge.islemKimligi,
            satirSirasi: kardesIdx,
            secilenKaynak: kaynak,
          }),
        });
        const kardesGovde = await kardesCevap.json().catch(() => null);
        if (kardesCevap.ok && kardesGovde?.satir) {
          guncellenenSatirlar.set(kardesIdx, {
            satir: kardesGovde.satir as FaturaSatiri,
            onaySifirlandi: Boolean(kardesGovde.onaySifirlandi),
          });
        }
      }
      setSatirlar((oncekiler) =>
        oncekiler.map((satir, i) => {
          const guncel = guncellenenSatirlar.get(i);
          if (!guncel) return satir;
          return {
            ...satir,
            ...guncel.satir,
            model: i === index ? guncel.satir.model : satir.model,
            beden: i === index ? guncel.satir.beden : satir.beden,
            onayli: guncel.onaySifirlandi ? false : satir.onayli,
            stokOnaylandi: guncel.onaySifirlandi ? false : satir.stokOnaylandi,
            ayniAlisverisTekrari: false,
          };
        }),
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
    const grupIndeksler =
      faturaSatirlariniGrupla(satirlar).find((g) => g.indeksler.includes(index))?.indeksler ?? [index];
    try {
      await sahipSecimleriniKaydet(satirlar);
      const cevap = await sahipIstegi("/api/fatura-satir-duzelt", {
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
      const guncellenenSatirlar = new Map<number, { satir: FaturaSatiri; onaySifirlandi: boolean }>();
      guncellenenSatirlar.set(index, {
        satir: govde.satir as FaturaSatiri,
        onaySifirlandi: Boolean(govde.onaySifirlandi),
      });
      for (const kardesIdx of grupIndeksler) {
        if (kardesIdx === index) continue;
        const kardesCevap = await sahipIstegi("/api/fatura-satir-duzelt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: storeSlug,
            islemKimligi: belge.islemKimligi,
            satirSirasi: kardesIdx,
            marka: giris.marka,
          }),
        });
        const kardesGovde = await kardesCevap.json().catch(() => null);
        if (kardesCevap.ok && kardesGovde?.satir) {
          guncellenenSatirlar.set(kardesIdx, {
            satir: kardesGovde.satir as FaturaSatiri,
            onaySifirlandi: Boolean(kardesGovde.onaySifirlandi),
          });
        }
      }
      setSatirlar((oncekiler) =>
        oncekiler.map((satir, i) => {
          const guncel = guncellenenSatirlar.get(i);
          if (!guncel) return satir;
          return {
            ...satir,
            ...guncel.satir,
            onayli: guncel.onaySifirlandi ? false : satir.onayli,
            stokOnaylandi: guncel.onaySifirlandi ? false : satir.stokOnaylandi,
            ayniAlisverisTekrari: false,
          };
        }),
      );
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Satır düzeltilemedi.");
    }
    setDuzeltilen(null);
  }

  const dosyaSecildi = useCallback(
    async (dosyalar: File[]) => {
      setHata(null);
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
      setBeklemeAsamasi("okunuyor"); setOkunanOnizlemeSatirlar([]); setKartIlerleme(null); setCanliIzleme(null);
      setArkaPlanda(false);
      setYuklenenDosyaAdi(dosyalar[0]?.name || null);
      setYuklenenOnizleme(null);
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

        const cevap = await sahipIstegi("/api/fatura-oku", { method: "POST", body: form });
        const govde = await cevap.json().catch(() => null);

        if (cevap.status === 401 && govde?.kod === "KALICI_HESAP_GEREKLI") {
          const donus = encodeURIComponent("/app/urunler?fatura=1");
          const hedef = storeSlug
            ? `/hesap-bagla?slug=${encodeURIComponent(storeSlug)}&next=${donus}`
            : `/giris?next=${donus}`;
          if (typeof window !== "undefined") {
            window.location.assign(hedef);
          }
          return;
        }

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
        void oncekiIslemleriYenile();
      }
    },
    [bekleyenFaturaSonucunuAl, oncekiIslemleriYenile, otomatikTaslakRaporunuGoster, satirlariHazirla, storeSlug],
  );

  function satirGuncelle(hedef: number | number[], degisiklik: Partial<SatirDurumu>) {
    const hedefKumesi = new Set(Array.isArray(hedef) ? hedef : [hedef]);
    setSatirlar((oncekiler) =>
      oncekiler.map((satir, i) => (hedefKumesi.has(i) ? {
        ...satir,
        ...degisiklik,
        onayli: degisiklik.onayli ?? false,
        stokOnaylandi: degisiklik.stokOnaylandi ?? satir.stokOnaylandi,
      } : satir)),
    );
  }

  function satirFiyatiniBicimle(indeksler: number[], fiyat: string) {
    const hedefKumesi = new Set(indeksler);
    setSatirlar((oncekiler) =>
      oncekiler.map((satir, i) => (hedefKumesi.has(i) ? { ...satir, satisFiyati: fiyat } : satir)),
    );
  }

  function karUygula() {
    setSatirlar((oncekiler) => faturaSatirlarinaKarUygula(oncekiler, kar));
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

  function kodTemiz(ham: string): string {
    return ham.toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  async function alisverisCevapla(aday: AyniAlisverisAdayi, ayni: boolean) {
    if (!belge?.islemKimligi) return;
    setHata(null);
    try {
      const cevap = await sahipIstegi("/api/fatura-alisveris-teyit", {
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
        const cevap = await sahipIstegi("/api/products/batch", {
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
      if (!storePublished && hatali === 0 && typeof window !== "undefined") {
        await onUploaded();
        const hedefYol = `/v/${encodeURIComponent(storeSlug)}?editor=1&fatura=1`;
        const hedefUrl = window.location.origin
          ? new URL(hedefYol, window.location.origin).toString()
          : hedefYol;
        window.location.assign(hedefUrl);
        return;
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
    const taslakIdler = [
      ...new Set(
        (sonuc?.satirlar ?? [])
          .filter((satir) => satir.durum === "taslak" && satir.id)
          .map((satir) => satir.id as string),
      ),
    ];
    if (taslakIdler.length === 0 || yukleniyor) return;

    setYukleniyor(true);
    setHata(null);
    try {
      const yayinlananIdler = new Set<string>();
      const sebepler = new Map<string, string>();
      let dogrulandi = true;
      let hedefSlug = storeSlug;
      for (let baslangic = 0; baslangic < taslakIdler.length; baslangic += TOPLU_UST_SINIR) {
        const parca = taslakIdler.slice(baslangic, baslangic + TOPLU_UST_SINIR);
        const cevap = await sahipIstegi("/api/fatura-yayinla", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug: hedefSlug, productIds: parca }),
        });
        const govde = await cevap.json().catch(() => null);
        if (!cevap.ok) {
          if (yayinlananIdler.size > 0 && govde?.kod === "URUN_KAPASITESI_DOLDU") {
            break;
          }
          throw new Error(
            govde && typeof govde.hata === "string" ? govde.hata : "Ürünler yayınlanamadı.",
          );
        }
        if (typeof govde?.slug === "string" && govde.slug.trim()) {
          hedefSlug = govde.slug.trim();
        }
        dogrulandi = dogrulandi && govde?.tuketiciDogrulamasi === "tamam";
        for (const satir of ((govde?.satirlar ?? []) as Array<{ id: string; durum: string; sebep?: string }>)) {
          if (satir.durum === "yayinda") yayinlananIdler.add(satir.id);
          if (satir.sebep) sebepler.set(satir.id, satir.sebep);
        }
      }
      setSonuc((onceki) => {
        if (!onceki) return onceki;
        const satirlar = onceki.satirlar.map((satir) => {
          if (!satir.id) return satir;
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

  async function fiyatiGirilenleriYayinla() {
    if (yukleniyor || adim === "yaziliyor") return;
    setAdim("yaziliyor");
    setHata(null);
    try {
      const sonucAkis = await fiyatiGirilenKartlariYayinlaAkisi({
        storeSlug,
        satirlar,
        degerlendirmeler,
        belge,
        categories,
        sahipSecimleriniKaydet,
        onUploaded,
      });
      setSatirlar(sonucAkis.onaylananSatirlar);
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Ürünler yayınlanamadı.");
      setAdim("urunler");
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

        <div className="fatura-yukleme-grid">
          <section className="fatura-yukleme-portal spatial-drop rounded-[30px] p-6 sm:p-9 text-center relative overflow-hidden group">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-500/10 text-sky-400 text-xs font-semibold tracking-wide uppercase mb-6 fatura-adim-etiket">
                <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse fatura-enerji-nokta" aria-hidden="true" />
                Aşama 1 / 2 · Fatura Girişi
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


              <div className="fatura-gizlilik-notu mt-7 pt-6 border-t border-white/5 text-left flex flex-col gap-2.5 text-xs text-slate-400 max-w-xl mx-auto">
                <div className="flex items-start gap-3">
                  <svg className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                  <p className="leading-relaxed">
                    <strong className="text-slate-300 font-semibold">Sıfır İhlal Güvencesi:</strong> Alış fiyatı, VKN, iskonto ve ETTN yalnızca senin kontrolün içindir; tüketici vitrininde asla paylaşılmaz.
                  </p>
                </div>
                <p id="fatura-veri-aktarim-bilgisi" className="text-[11px] text-slate-400/90 leading-relaxed pl-8">
                  <strong className="font-semibold text-slate-300">Yurt Dışı Yapay Zekâ İşleme Bilgilendirmesi (KVKK m. 9):</strong>{" "}
                  Yüklediğin fatura görseli veya PDF belgesi, yalnızca senin talebinle ürün satırlarını okumak ve resmi ürün kartı taslaklarını eşleştirmek amacıyla yurt dışı bulut yapay zekâ altyapısına (Google Gemini API ve Google Arama doğrulaması) iletilir. Belgede üçüncü kişilere ait gereksiz kişisel veri varsa yüklemeden önce kapatabilirsin. Detaylar için{" "}
                  <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-400 underline">
                    KVKK Aydınlatma Metni
                  </a>
                  &apos;ni inceleyebilirsin.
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

          <aside className="fatura-onceki glass flex flex-col gap-5 rounded-[28px] p-6">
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
                      {yukleniyor ? "Açılıyor…" : "Aç →"}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="fatura-onceki-bos text-center py-8 text-xs text-slate-500">
                Henüz yarım kalan faturan yok. İlk faturanı yüklediğinde işlem kaydı burada görünür; kaldığın yerden tek tıkla devam edebilirsin.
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
          aciklama=""
          onAdimSec={ustAdimSec}
          okumaAktif={true}
          kartHazir={satirlar.length > 0}
        />

        <div className="fatura-okuma-sahne page-view relative rounded-[28px] overflow-hidden">
          <Fatura3DKristalSahne
            asama={beklemeAsamasi === "kartlaniyor" ? 2 : 1}
            darbeSayaci={
              okunanOnizlemeSatirlar.length +
              (kartIlerleme?.hazir ?? 0) +
              (canliIzleme
                ? canliIzleme.dusunmeAdimiSayisi +
                  canliIzleme.aramaSorguSayisi +
                  canliIzleme.incelenenSayfaSayisi
                : 0)
            }
            enerji={1}
          />
          <div className="fatura-okuma-vinyet vignette-layer" aria-hidden="true" />
          <div className="fatura-okuma relative z-10 flex flex-col items-center text-center py-4">
            <FaturaCanliAkisPaneli
              asama={beklemeAsamasi}
              okunanSatirlar={okunanOnizlemeSatirlar}
              hazirKartSayisi={kartIlerleme?.hazir}
              toplamKartSayisi={kartIlerleme?.toplam}
              canliIzleme={canliIzleme}
              dosyaAdi={yuklenenDosyaAdi}
              dosyaOnizleme={yuklenenOnizleme}
              dosyaOzeti={dosyaOzeti}
              magazaAdresi={magazaAdresi}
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
    const gorulenSonucUrunIdleri = new Set<string>();
    for (const satir of sonuc.satirlar) {
      if (satir.durum !== "yayinda" && satir.durum !== "hazir") continue;
      if (satir.id) {
        if (gorulenSonucUrunIdleri.has(satir.id)) continue;
        gorulenSonucUrunIdleri.add(satir.id);
      }
      const yerel = satirlar[satir.sira];
      if (!yerel) continue;
      const eslesenGrup = kartGruplari.find((grup) => grup.indeksler.includes(satir.sira));
      sonucKartlari.push({
        sira: satir.sira,
        ad: eslesenGrup?.cokluBeden ? eslesenGrup.temizBaslik : (yerel.katalog?.resmiAd || yerel.ad),
        fiyat: yerel.satisFiyati,
        gorsel: onizlemeKartiGorseli(satir.gorsel),
        durum: satir.durum === "hazir" ? "hazir" : "yayinda",
      });
    }
    const baslik = sonuc.yayinda > 0
      ? sonuc.tuketiciDogrulandi ? "Vitrin hazır" : "Yayın kaydı alındı"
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
            : "Bilgilerin taslak olarak kaydedildi. Ürünleri vitrinde göstermek için yayınla."}
          onAdimSec={ustAdimSec}
          kartHazir={satirlar.length > 0}
        />
        <FaturaIslemSonucu sonuc={sonuc} kartlar={sonucKartlari} storeSlug={storeSlug} storePublished={storePublished} hata={hata}
          yukleniyor={yukleniyor} baglantiKopyalandi={baglantiKopyalandi}
          onYayinla={() => void taslaklariYayinla()} onPaylas={() => void vitriniPaylas()}
          onKartlaraDon={() => setAdim("urunler")} onYeniFatura={bastanBasla}
          onClose={onClose ? () => void kapat() : undefined} />
      </div>
    );
  }

  // ─── 3. Ürünler (yazma sırasında kilitli hâliyle aynı ekran) ───

  const yaziliyor = adim === "yaziliyor";
  const kanitliSayisi = kartGruplari.filter((grup) => grup.sonuc === "kanitli").length;
  const kontrolSayisi = kartGruplari.length - kanitliSayisi;
  const onayliSayisi = kartGruplari.filter((grup) => grup.hepsiOnayli).length;
  const bekleyenSatir = kartGruplari.length - hazirSayisi;
  const ozet = belge?.sonucOzeti;
  const fiyatiGirilenSayisi = kartGruplari.filter((grup) =>
    grup.indeksler.every((idx) => fiyatiGirilenYayinAdayiMi(satirlar[idx], degerlendirmeler[idx])),
  ).length;

  const cekmeceSatir = cekmece?.mod === "kart" ? satirlar[cekmece.index] : undefined;
  const cekmeceGorselSayisi = onizlemeKartGorselleri(cekmeceSatir).length;


  return (
    <div className="fatura-akis">
      <FaturaAkisBasligi
        adim={adim}
        baslik={faturaKartOzeti(kartGruplari).baslik}
        aciklama="Satış fiyatlarını belirle ve yayınlamak istediğin kartları onayla. Bilgilerin önce taslak olarak kaydedilir."
        onAdimSec={ustAdimSec}
        okumaAktif={okumaDevamEdiyor}
        kartHazir={satirlar.length > 0}
      />

      {faturaKartOzeti(kartGruplari).taslakAyriBolumRozeti ? (
        <div className="mb-3 flex">
          <span className="rounded-full border border-[#147DFF]/40 bg-[#147DFF]/15 px-2.5 py-0.5 text-xs font-bold text-[#57B7FF]">
            {kontrolSayisi} Taslak Ayrı Bölümde
          </span>
        </div>
      ) : null}

      {okumaDevamEdiyor && (
        <div className="fatura-okuma-devam-serit rounded-2xl px-3.5 py-2.5 mb-3 flex items-center justify-between gap-3" role="status">
          <div className="flex items-center gap-3 min-w-0">
            <VixrexVektorAsistanSahnesi kompakt />
            <div className="min-w-0">
              <strong className="block text-xs font-bold text-white truncate">
                {beklemeAsamasi === "kartlaniyor"
                  ? "Arka planda görseller eşleştiriliyor"
                  : "Arka planda fatura okunuyor"}
              </strong>
              <span className="block text-[11px] text-sky-300 truncate tabular-nums">
                {kartIlerleme && kartIlerleme.toplam > 0
                  ? `${kartIlerleme.hazir} / ${kartIlerleme.toplam} kart hazır`
                  : okunanOnizlemeSatirlar.length > 0
                    ? `${okunanOnizlemeSatirlar.length} satır okundu`
                    : canliIzleme
                      ? `${canliIzleme.dusunmeAdimiSayisi + canliIzleme.aramaSorguSayisi + canliIzleme.incelenenSayfaSayisi} okuma adımı işlendi`
                      : "Okuma sürüyor"}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="btn-ghost px-3 py-1.5 rounded-xl text-xs font-bold text-sky-300 hover:text-white shrink-0 cursor-pointer"
            onClick={() => {
              setArkaPlanda(false);
              setAdim("okunuyor");
            }}
          >
            Canlı İzle
          </button>
        </div>
      )}

      {/* Cam Üst Araç Çubuğu + Serbest Kâr Marjı + Filtreler */}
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

          <div className="fatura-arac-butonlar flex items-center gap-2.5 flex-wrap w-full sm:w-auto min-w-0">
            <label className="fatura-kar-grup flex items-center gap-1.5 glass-light rounded-xl px-2.5 py-1.5 border border-white/5 min-w-0 max-w-full">
              <span className="text-xs text-slate-400 font-medium shrink-0">Alışa</span>
              <span className="fatura-kar-kutu flex items-center gap-1 min-w-0 flex-1">
                <span className="fatura-kar-yuzde text-xs font-bold text-sky-400 shrink-0">+%</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  placeholder="Oran"
                  value={kar}
                  aria-label="Alış fiyatının üzerine kâr yüzdesi"
                  onChange={(e) => setKar(e.target.value)}
                  disabled={yaziliyor}
                  className="fatura-kar-input w-14 sm:w-16 min-w-0 bg-transparent text-[16px] sm:text-xs font-bold text-white text-center focus:outline-none"
                />
              </span>
              <button
                type="button"
                className="fatura-kar-uygula shrink-0 text-[11px] font-bold text-sky-400 hover:text-white px-2.5 py-1 rounded-lg bg-sky-500/20 transition-colors cursor-pointer"
                onClick={karUygula}
                disabled={yaziliyor}
              >
                Uygula
              </button>
            </label>

            <button
              type="button"
              className="btn-primary fatura-yayinla-birincil px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0"
              disabled={yaziliyor || yukleniyor || fiyatiGirilenSayisi === 0}
              onClick={() => void fiyatiGirilenleriYayinla()}
            >
              {fiyatiGirilenSayisi > 0 ? `Yayınla (${fiyatiGirilenSayisi})` : "Yayınla"}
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
              { k: "tumu" as const, etiket: `Tümü (${kartGruplari.length})` },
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

      {/* Kompakt, Mobil Uyumlu Ürün Kartları Izgarası */}
      <FaturaUrunKartListesi
        satirlar={satirlar}
        degerlendirmeler={degerlendirmeler}
        kartFiltre={kartFiltre}
        categories={categories}
        yukleniyor={yukleniyor}
        belge={belge}
        yaziliyor={yaziliyor}
        duzeltilen={duzeltilen}
        onCekmeceAc={(index) => setCekmece({ mod: "kart", index })}
        onSatirGuncelle={satirGuncelle}
        onSatirFiyatBicimle={satirFiyatiniBicimle}
        onAdaySec={(index, kaynak) => void adaySec(index, kaynak)}
        onBirlestirmeKarari={(hedef, karar) => void birlestirmeKarariVer(hedef, karar)}
      />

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
        <div className="glass max-w-2xl mx-auto rounded-2xl p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-2xl shadow-black/80 border border-white/10 fatura-alt-cubuk-ic">
          <div className="fatura-yayin-sol flex items-center gap-3">
            <span className="fatura-yayin-sayac w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs flex items-center justify-center font-mono">
              {hazirSayisi}/{kartGruplari.length}
            </span>
            <div>
              <p className="text-xs font-bold text-white tracking-tight">
                {hazirSayisi} / {kartGruplari.length} hazır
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
              {yaziliyor
                ? "Bilgiler kaydediliyor…"
                : storePublished === false
                  ? `${hazirSayisi} kartla vitrine geç`
                  : `${hazirSayisi} kartla devam et`}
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
          {kanitliSayisi < kartGruplari.length && (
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
        gorselSayisi={cekmeceGorselSayisi}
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

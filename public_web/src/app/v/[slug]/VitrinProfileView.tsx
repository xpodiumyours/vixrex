"use client";
import { useSearchParams } from "next/navigation";
import { turkceSeoSlug, type MarkaRafiOgesi } from "@/lib/otomatikYerelSeo";
import { duzMetinCikar } from "@/lib/blogSeo";

import Image from "next/image";
import { VitrinIkon } from "./components/VitrinIkon";

/** Eylem butonunun arkasındaki şema alanı.
 *
 * Sahip modunda bu butonlar LİNK DEĞİL, düzenleme kancasıdır. Eskiden
 * esnaf kendi WhatsApp'ına mesaj atıyor ya da kendi haritasına gidiyordu;
 * düzenleme kutusu hiç açılmıyordu (2026-08-07, bulgu 6). Casper:
 * "whatsaptan kendi kendimize mesaj atmak veya instagramda kendi
 * sayfamızı açmak için değil".
 *
 * Ziyaretçi modunda hiçbir şey değişmez — editableProps boş nesne döner.
 */
const EYLEM_ALANI: Record<string, string> = {
  telefon: "telefon",
  whatsapp: "whatsapp",
  maps: "adres",
};
import Link from "next/link";
import { Suspense, type ReactNode, useEffect, useState } from "react";
import type { VitrinCategoryProfile } from "@/lib/vitrinProfile";
import { normalizeAddressDisplay } from "@/lib/vitrinCopy";
import {
  InstagramIcon,
  LinkIcon,
  MapPinIcon,
  MessageIcon,
  WhatsAppIcon,
} from "@/lib/vitrinBrandIcons";
import { editableProps } from "@/lib/vitrinEditableProps";
import { BolumEksikleri, BolumIskeleti } from "./components/BolumEksikleri";
import { heroActions } from "@/lib/vitrinHeroActions";
import { normalizeExternalUrl } from "@/lib/products";
import {
  TrackedWhatsAppLink,
  trackWhatsAppClick,
} from "@/components/TrackedWhatsAppLink";
import {
  TrackedDirectionsLink,
  TrackedPhoneLink,
} from "@/components/TrackedContactLink";

const camStil = {
  backdropFilter: "blur(18px)",
  WebkitBackdropFilter: "blur(18px)",
} as const;

export interface VitrinGalleryItem {
  id?: string;
  imageUrl: string;
  title?: string;
}

export interface VitrinMarketplaceLink {
  id?: string;
  platform: string;
  url: string;
  subtitle?: string;
}

export interface VitrinArticleTeaser {
  id: string;
  slug: string;
  title: string;
  summary?: string | null;
  content: string;
}

export interface VitrinCollection {
  name: string;
  count: number;
  imageUrl?: string;
}

export interface VitrinFeaturedBanner {
  label: string;
  title: string;
  description: string;
  priceText: string;
  imageUrl: string;
}

export interface VitrinAboutValue {
  id?: string;
  title: string;
  description: string;
}

export interface VitrinAboutSection {
  kicker: string;
  title: string;
  body: string;
  imageUrl: string;
  imageCaption: string;
  values: VitrinAboutValue[];
}

export interface VitrinGallerySection {
  kicker: string;
  title: string;
  items: VitrinGalleryItem[];
}

export interface VitrinFaqItem {
  id?: string;
  question: string;
  answer: string;
}

export interface VitrinProfileViewProps {
  storeName: string;
  storeSlug: string;
  kategori: string | null;
  businessType: string | null;
  status: string | null;
  isClosed?: boolean;
  logoUrl: string | null;
  heroImage: string;
  heroBadge?: string | null;
  isBusinessVerified?: boolean;
  description: string;
  corporateBio: string | null;
  address: string | null;
  phone?: string | null;
  phoneUrl?: string | null;
  email?: string | null;
  featuredBanner?: VitrinFeaturedBanner | null;
  aboutSection?: VitrinAboutSection | null;
  gallerySection?: VitrinGallerySection | null;
  faqItems?: VitrinFaqItem[];
  showStorefrontRating?: boolean;
  ratingScore?: number | null;
  reviewCount?: number | null;
  workingHoursToday: string | null;
  workingHoursWeek: Array<{ day: string; hours: string; isToday: boolean }>;
  googleBusinessLink: string | null;
  publicUrl: string;
  qrCodeSrc?: string | null;
  whatsappUrl: string | null;
  instagramUrl: string | null;
  websiteUrl: string | null;
  mapsUrl: string | null;
  mapsEmbedUrl: string | null;
  referencesUrl: string | null;
  isBookingEnabled: boolean;
  profile: VitrinCategoryProfile;
  collections: VitrinCollection[];
  productCount: number;
  isServiceStore?: boolean;
  sectionVisibility: Record<string, boolean> | null;
  heroLocationText: string | null;
  mapLabel: string | null;
  provinceName: string | null;
  districtName: string | null;
  neighborhoodName: string | null;
  categorySectionTitle: string | null;
  productSectionTitle: string | null;
  galleryActionLabel: string | null;
  galleryActionHref: string | null;
  blogSectionKicker: string | null;
  blogSectionTitle: string | null;
  faqSectionKicker: string | null;
  faqSectionTitle: string | null;
  faqSectionDescription: string | null;
  galleryItems: VitrinGalleryItem[];
  marketplaceLinks: VitrinMarketplaceLink[];
  articles: VitrinArticleTeaser[];
  catalog: ReactNode;
  markaRafi?: MarkaRafiOgesi[];
  isPreviewMode?: boolean;
  isPublished?: boolean;
  /**
   * Sahip modu. Yalnız true iken vitrindeki öğelere tıkla-düzenle
   * işaretleri eklenir. Müşteri görünümünde bu öznitelikler DOM'a hiç
   * yazılmaz — koruma sınırı 3 (sahip araçları müşteri yanıtına sızmaz).
   */
  ownerMode?: boolean;
  /**
   * Sahip modundaki çalışma taslağı (`store_working_drafts.draft_data`).
   * Yalnız hangi alanın BOŞ olduğunu bilmek için okunur — "bu bölüme
   * eklenebilir" şeridi (BolumEksikleri) bunu kullanır. Ziyaretçi
   * isteğinde hiç geçirilmez, şerit de hiç çizilmez. İçeriği ekrana
   * basmaz; gösterilen değerler eskisi gibi tek tek prop'lardan gelir,
   * ikinci bir veri yolu açılmaz.
   */
  ownerDraft?: Record<string, unknown>;
  /** Kiralık demo vitrin mi — kiralama bandı yalnız burada çıkar. */
  isDemo?: boolean;
}

function MarkaRafiSeridi({
  storeSlug,
  markaRafi, districtName,
}: {
  storeSlug: string;
  markaRafi: MarkaRafiOgesi[]; districtName?: string | null;
}) {
  const searchParams = useSearchParams();
  const aktifMarka = searchParams.get("marka") || ""; const ilceSlug = districtName?.trim() ? turkceSeoSlug(districtName) : "";
  const buildMarkaUrl = (markaSlug: string) => {
    const params = new URLSearchParams();
    const cat = searchParams.get("category") || "";
    const q = searchParams.get("q") || "";
    if (cat) params.set("category", cat);
    if (q) params.set("q", q);
    if (markaSlug) params.set("marka", markaSlug);
    const qs = params.toString();
    return "/v/" + storeSlug + (qs ? "?" + qs : "");
  };
  return (
    <div className="mb-6 rounded-2xl border border-blue-500/15 bg-slate-900/50 p-4 backdrop-blur-xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Marka Rafı
        </span>
        {aktifMarka ? (
          <Link
            href={buildMarkaUrl("")}
            scroll={false}
            className="text-xs font-semibold text-blue-400 hover:text-blue-300"
          >
            Tüm Markalar
          </Link>
        ) : null}
      </div>
      <div className="vitrin-drag vitrin-no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {markaRafi.map((oge) => {
          const secili = aktifMarka === oge.markaSlug;
          return (
            <Link
              key={oge.markaSlug}
              href={buildMarkaUrl(secili ? "" : oge.markaSlug)}
              scroll={false}
              className={
                "inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs transition duration-200 sm:text-sm " +
                (secili
                  ? "border border-blue-400/40 bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 font-extrabold text-white shadow-lg shadow-blue-500/25"
                  : "border border-blue-500/15 bg-slate-900/60 font-semibold text-slate-300 shadow-sm hover:border-blue-500/30 hover:text-white")
              }
            >
              <span>{oge.marka}</span>
              <span className={secili ? "text-blue-100/90" : "text-slate-400"}>
                {oge.urunSayisi}
              </span>
            </Link>
          );
        })}
      </div>
      {ilceSlug ? (<div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-800/70 pt-2.5"><span className="text-[11px] font-semibold text-slate-400">{districtName} Yerel Marka Rehberi:</span>{markaRafi.map((oge) => (<Link key={`yerel-${oge.markaSlug}`} href={`/kesfet/yerel/${ilceSlug}/${oge.markaSlug}`} className="inline-flex items-center gap-1 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 transition hover:border-cyan-400/50 hover:bg-cyan-500/20 hover:text-white"><span>{oge.marka}</span><span aria-hidden="true">{"\u2197"}</span></Link>))}</div>) : null}</div>
  );
}

export default function VitrinProfileView({
  markaRafi = [],
  storeName,
  storeSlug,
  kategori,
  isClosed,
  logoUrl,
  heroImage,
  heroBadge,
  isBusinessVerified = false,
  description,
  address,
  phone,
  phoneUrl,
  email,
  featuredBanner,
  aboutSection,
  gallerySection,
  faqItems = [],
  showStorefrontRating = false,
  ratingScore = null,
  reviewCount = null,
  workingHoursToday,
  workingHoursWeek,
  googleBusinessLink,
  publicUrl,
  qrCodeSrc,
  whatsappUrl,
  instagramUrl,
  websiteUrl,
  mapsUrl,
  mapsEmbedUrl,
  referencesUrl,
  isBookingEnabled = false,
  profile,
  collections,
  productCount,
  isServiceStore = false,
  sectionVisibility,
  heroLocationText,
  mapLabel,
  provinceName,
  districtName,
  neighborhoodName,
  categorySectionTitle,
  productSectionTitle,
  galleryActionLabel,
  galleryActionHref,
  blogSectionKicker,
  blogSectionTitle,
  faqSectionKicker,
  faqSectionTitle,
  faqSectionDescription,
  galleryItems,
  marketplaceLinks,
  articles,
  catalog,
  isPreviewMode = false,
  isPublished = false,
  ownerMode = false,
  ownerDraft,
  isDemo = false,
}: VitrinProfileViewProps) {
  const [copied, setCopied] = useState(false);
  const [liveCatalogCount, setLiveCatalogCount] = useState<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const onCount = (event: Event) => {
      const detail = (event as CustomEvent<{ storeSlug?: string; count?: number }>).detail;
      if (detail?.storeSlug === storeSlug && typeof detail.count === "number") {
        setLiveCatalogCount(detail.count);
      }
    };
    window.addEventListener("vixrex-catalog-count", onCount);
    return () => window.removeEventListener("vixrex-catalog-count", onCount);
  }, [storeSlug]);

  const displayAddress = normalizeAddressDisplay(address);
  // Faz F (Tek Asistan planı): il/ilçe artık şemada zorunlu alan
  // (docs/alan-eslemesi.md) ama sahibin serbest yazdığı heroLocationText
  // (ör. "Kadıköy, İstanbul") zaten aynı bilgiyi taşıyabiliyor — o doluysa
  // tekrar göstermeyiz. Boşsa yapılandırılmış il/ilçe (+ isteğe bağlı
  // mahalle, #264) buraya düşer, konum etiketi hiç eksik kalmaz.
  const districtProvinceLabel =
    !heroLocationText && (neighborhoodName || districtName || provinceName)
      ? [neighborhoodName, districtName, provinceName].filter(Boolean).join(", ")
      : null;
  const showOpenBadge =
    typeof isClosed === "boolean" && (Boolean(workingHoursToday) || isClosed);
  const displayPhone = String(phone || "").trim();
  const displayEmail = String(email || "").trim();
  const bolumGorunur = (anahtar: string, varsayilan: boolean) =>
    sectionVisibility?.[anahtar] === false ? false : varsayilan;
  const hasPhone = Boolean(phoneUrl && displayPhone);
  const featuredLabel = String(featuredBanner?.label || "").trim();
  const featuredTitle = String(featuredBanner?.title || "").trim();
  const featuredDescription = String(featuredBanner?.description || "").trim();
  const featuredPriceText = String(featuredBanner?.priceText || "").trim();
  const featuredImageUrl = String(featuredBanner?.imageUrl || "").trim();
  const showFeaturedBanner = Boolean(
    featuredLabel ||
      featuredTitle ||
      featuredDescription ||
      featuredPriceText ||
      featuredImageUrl
  );
  const aboutTitle = String(aboutSection?.title || "").trim();
  const aboutKicker = String(aboutSection?.kicker || "").trim();
  const aboutBody = String(aboutSection?.body || "").trim();
  const aboutImageUrl = String(aboutSection?.imageUrl || "").trim();
  const aboutImageCaption = String(aboutSection?.imageCaption || "").trim();
  const aboutParagraphs = aboutBody
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const aboutValues = (aboutSection?.values || []).filter(
    (value) => value.title.trim() && value.description.trim()
  );
  const showAbout = bolumGorunur(
    "about",
    Boolean(aboutTitle) && (aboutParagraphs.length > 0 || aboutValues.length > 0),
  );
  const galleryMeta = gallerySection || {
    kicker: "",
    title: "",
    items: galleryItems,
  };
  const visibleGalleryItems = (galleryMeta.items || []).filter((item) =>
    String(item.imageUrl || "").trim()
  );
  const showGallery = bolumGorunur("gallery", visibleGalleryItems.length > 0);
  const galleryKicker = String(galleryMeta.kicker || "").trim();
  const galleryTitle = String(galleryMeta.title || "").trim() || "Galeri";
  const visibleFaqItems = (faqItems || []).filter(
    (item) => item.question.trim() && item.answer.trim()
  );
  const showFaq = bolumGorunur("faq", visibleFaqItems.length > 0);
  const visibleArticles = (articles || []).filter((article) =>
    String(article.title || "").trim()
  );
  const showArticles = bolumGorunur("blog", visibleArticles.length > 0);
  const showRating =
    showStorefrontRating &&
    typeof ratingScore === "number" &&
    Number.isFinite(ratingScore);
  const showContact = bolumGorunur(
    "contact",
    Boolean(displayAddress) ||
      hasPhone ||
      Boolean(whatsappUrl) ||
      Boolean(displayEmail) ||
      Boolean(workingHoursToday) ||
      Boolean(mapsEmbedUrl) ||
      Boolean(mapsUrl),
  );
  const showCategories = bolumGorunur("categories", collections.length > 0);
  const showProducts = bolumGorunur("products", productCount > 0);
  const trimmedGalleryHref = galleryActionHref ? galleryActionHref.trim() : "";
  const safeGalleryActionHref =
    trimmedGalleryHref &&
    (/^https:\/\//i.test(trimmedGalleryHref) ||
      /^(\/[a-zA-Z0-9]|#[a-zA-Z0-9_-])/.test(trimmedGalleryHref))
      ? trimmedGalleryHref
      : null;
  const canDownloadVcard = Boolean(displayPhone || displayEmail);
  const vcardLines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN;CHARSET=UTF-8:${storeName.replace(/[\r\n;]/g, " ")}`,
    ...(displayPhone ? [`TEL;TYPE=WORK,VOICE:${displayPhone}`] : []),
    ...(displayEmail ? [`EMAIL;CHARSET=UTF-8:${displayEmail}`] : []),
    "END:VCARD",
  ];
  const vcardContent = `${vcardLines.join("\r\n")}\r\n`;
  const vcardHref = `data:text/vcard;charset=utf-8,${encodeURIComponent(vcardContent)}`;

  // Hero butonları kategori profiline göre üretilir (vitrinHeroActions).
  const heroButonlari = heroActions(profile, {
    phoneUrl: phoneUrl ?? null,
    whatsappNumarasi: whatsappUrl?.match(/wa\.me\/([0-9]+)/)?.[1] ?? null,
    mapsUrl: mapsUrl ?? null,
    // Randevu Sistemi açıksa sihirbaz linki hero'dan gider; kapalıyken
    // sayfa zaten 404 (randevu/page.tsx) — ölü buton basılmaz.
    bookingUrl: isBookingEnabled ? `/v/${storeSlug}/randevu` : null,
  });

  const handleCopyUrl = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const formattedUrlDisplay = publicUrl.replace(/^https?:\/\//i, "");

  return (
    // Sahip modunda sayfanın altında iki yüzen düğme duruyor (kalem ve
    // Vixrex Asistan); alttaki içerik onların altında kalıp okunamıyordu
    // (galeri başlıkları ekran görüntüsünde kayboldu). Düğme yüksekliği
    // kadar boşluk bırakılır.
    <div
      className={`vixrex-koyu-yuzey min-h-screen bg-[#0B1120] text-[#F8FAFC] font-sans vitrin-ambient-glow selection:bg-blue-500 selection:text-white${
        ownerMode
          ? " pb-28 lg:h-[calc(100vh-var(--owner-bar-h))] lg:overflow-y-auto lg:pb-0 lg:pt-[var(--owner-bar-h)] lg:pr-[var(--owner-rail-w)]"
          : ""
      }`}
    >
      {isPreviewMode && (
        <div className="fixed top-0 left-0 right-0 z-[60] h-8 bg-[#0c1628]/95 border-b border-amber-500/25 text-amber-300 text-xs font-semibold px-4 shadow-lg backdrop-blur-md flex items-center justify-center gap-2 lg:hidden">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />
          <span className="truncate">
            {isPublished
              ? "Taslak önizleme — müşteriler yayındaki hâli görüyor, buradaki değişiklikler henüz yayınlanmadı."
              : "Taslak önizleme — bu vitrin henüz yayında değil, müşteriler göremez."}
          </span>
        </div>
      )}
      {/* ===== NAVBAR ===== */}
      <nav
        style={{ borderTop: 0, borderLeft: 0, borderRight: 0, ...camStil }}
        className={`fixed left-0 right-0 z-50 h-[68px] vitrin-glass px-5 sm:px-8 flex items-center justify-between transition-all duration-300 translate-y-0 opacity-100 ${
          ownerMode ? "lg:right-[var(--owner-rail-w)] lg:top-[var(--owner-bar-h)]" : ""
        } ${
          isPreviewMode ? "top-9" : "top-0"
        }`}
      >
        {/* Ust cubuk magazanindir. 2026-08-29 oncesinde burada Vixrex
            maskotu + kelime markasi vardi, saginda da "Vitrin Olustur"
            dugmesi: musterinin baktigi sayfada esnafin degil PLATFORMUN
            reklami. Mobilde sag taraf zaten gizliydi, yani 68px'lik cubuk
            tamamen bize gidiyordu. Vixrex imzasi kalkmadi — sayfa altinda
            "VIXREX ile olusturuldu" satiri duruyor, dogru yer orasi. */}
        <a
          href="#ust-bolum"
          aria-label="Sayfanın başına dön"
          className="flex min-w-0 items-center gap-2.5"
        >
          {logoUrl ? (
            <Image
              src={logoUrl}
              alt=""
              width={34}
              height={34}
              className="h-[34px] w-[34px] shrink-0 rounded-full border border-blue-500/25 object-cover"
            />
          ) : (
            <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-blue-500/25 bg-blue-500/10 text-sm font-extrabold text-blue-300">
              {(storeName.trim().charAt(0) || "V").toUpperCase()}
            </span>
          )}
          <span className="truncate text-[17px] font-extrabold leading-none tracking-tight text-white">
            {storeName}
          </span>
        </a>


        {/* Ust seritteki tek eylem WhatsApp. Ekranin ortasinda yuzen
            yesil balon kaldirildi: dokuz ekran goruntusunun sekizinde
            bir fiyatin ya da cumlenin uzerinde duruyordu. Isini bu
            dugme goruyor, icerigi de kapatmiyor. */}
        {!ownerMode && whatsappUrl && (
          <TrackedWhatsAppLink
            href={whatsappUrl}
            storeSlug={storeSlug}
            clickLocation="storefront_floating"
            target="_blank"
            rel="noopener noreferrer"
            className="ml-3 flex shrink-0 items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 py-2 text-sm font-bold text-[#04140a] shadow-lg shadow-black/25 transition hover:brightness-110"
          >
            <WhatsAppIcon size={17} className="text-[#04140a]" />
            WhatsApp
          </TrackedWhatsAppLink>
        )}
      </nav>

      {/* ===== HERO ===== */}
      <section
        id="ust-bolum"
        className={`relative w-full min-h-[380px] sm:min-h-[440px] flex flex-col justify-end overflow-hidden ${isPreviewMode ? "pt-[112px]" : "pt-[76px]"} ${ownerMode ? "lg:pt-[88px]" : "lg:pt-0"} lg:min-h-[420px] xl:min-h-[440px]`}
      >
        {/* Kapak yoksa SAHTE FOTOĞRAF BASILMAZ.
            Eskiden burada sabit bir Unsplash adresi vardı: kapak
            koymamış her işletme — butikçi de, kuaför de — aynı yabancı
            fotoğrafla açılıyordu. Esnaf "ben bunu koymadım" diyordu ve
            haklıydı; kendi vitrini gibi hissettirmiyordu.
            Yerine kendi renk dilimizde sade bir zemin: boş görünmüyor,
            ama sahip olmadığı bir şeyi de sahiplenmiyor. */}
        <div
          {...editableProps("kapakGorseli", ownerMode)}
          className={
            heroImage
              ? "absolute inset-0 bg-cover bg-center"
              : "absolute inset-0 bg-gradient-to-br from-[#111C33] via-[#0B1120] to-[#16223D]"
          }
          style={
            heroImage
              ? { backgroundImage: `url(${heroImage})` }
              : undefined
          }
        >
          {/* Yazının okunması için alt tarafta güçlü karartma. Eskiden üst
              kısım neredeyse şeffaftı, başlık fotoğrafın detayına karışıyor
              ve hiçbiri net görünmüyordu (Casper, 28 Ağustos). */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1120]/95 via-[#0B1120]/70 to-[#0B1120]/35 lg:hidden" />
          {/* Masaüstünde kapak net kalsın diye karartma tam ekrana değil,
              yalnız metnin durduğu sol-alt bölgeye uygulanır. Mobildeki
              28 Ağustos okunurluk koruması yukarıda aynen sürüyor. */}
          <div
            className="absolute inset-0 hidden lg:block"
            style={{
              background:
                "linear-gradient(to top, rgba(11,17,32,0.94) 0%, rgba(11,17,32,0.38) 44%, rgba(11,17,32,0) 72%), linear-gradient(to right, rgba(11,17,32,0.93) 0%, rgba(11,17,32,0.68) 34%, rgba(11,17,32,0.12) 62%, rgba(11,17,32,0) 78%)",
            }}
          />
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 vitrin-hero-scrim" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 vitrin-ambient-glow" />

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 grid md:grid-cols-[1fr_auto] gap-6 items-end lg:block lg:px-8 lg:py-7">
          <div className="max-w-2xl lg:w-[min(720px,62vw)] lg:max-w-[720px]">
            {/* Rozet şeridi artık yalnız DURUM taşıyor (açık/kapalı,
                doğrulanmış). Kategori buradan kimlik satırına taşındı:
                aynı kelime hem rozette hem altında yazınca sayfa
                "her bilgi iki kez" görünüyordu (Casper, 28 Ağustos).
                Hiçbir bilgi silinmedi — yeri değişti. */}
            {(heroBadge?.trim() || showOpenBadge || isBusinessVerified) && (
              <div className="flex flex-wrap items-center gap-2 mb-3">
                {heroBadge && heroBadge.trim() && (
                  <div
                    {...editableProps("heroRozet", ownerMode)}
                    className="inline-flex items-center gap-2 bg-blue-500/12 border border-blue-500/25 text-blue-400 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider backdrop-blur-md"
                  >
                    <span className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_10px_#3B82F6]" />
                    {heroBadge.trim()}
                  </div>
                )}
                {showOpenBadge && (
                  <div
                    className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider backdrop-blur-md ${
                      isClosed
                        ? "bg-red-500/12 border border-red-500/25 text-red-300"
                        : "bg-green-500/12 border border-green-500/25 text-green-300"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isClosed
                          ? "bg-red-500 shadow-[0_0_10px_#EF4444]"
                          : "vitrin-pulse-dot bg-green-500 shadow-[0_0_10px_#22C55E]"
                      }`}
                    />
                    {isClosed ? "Şu an kapalı" : "Şu an açık"}
                  </div>
                )}
                {isBusinessVerified && (
                  <div
                    className="inline-flex items-center gap-2 rounded-full border border-green-500/30 bg-green-500/12 px-3.5 py-1 text-xs font-bold text-green-300 backdrop-blur-md"
                    title="Google İşletme Profili ile sahiplik doğrulandı"
                    aria-label="Google İşletme Profili ile sahiplik doğrulandı"
                  >
                    <span aria-hidden="true">✓</span>
                    Doğrulanmış işletme
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-3 sm:gap-4 mb-2">
              <div
                {...editableProps("logo", ownerMode)}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border border-blue-500/20 bg-blue-500/10 flex items-center justify-center shrink-0"
              >
                {logoUrl ? (
                  <Image
                    src={logoUrl}
                    alt={storeName}
                    width={56}
                    height={56}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-blue-400 font-extrabold text-xl sm:text-2xl">
                    {(storeName.trim().charAt(0) || "V").toLocaleUpperCase("tr-TR")}
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <h1
                  {...editableProps("isletmeAdi", ownerMode)}
                  className="text-3xl sm:text-5xl lg:text-[40px] lg:leading-[1.05] font-extrabold tracking-tight bg-gradient-to-r from-white to-blue-200 bg-clip-text text-transparent"
                >
                  {storeName.toLocaleUpperCase("tr-TR")}
                </h1>

                {/* Kategori ve kısa konum TEK satırda. Eskiden ikisi ayrı
                    satırdaydı ve konum aşağıdaki tam adresle üst üste
                    biniyordu ("Bağcılar" üç kez okunuyordu). Bilgi aynı,
                    satır sayısı yarıya indi. */}
                {(kategori?.trim() || heroLocationText || districtProvinceLabel) && (
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-bold uppercase tracking-widest text-blue-400/90">
                    {kategori && kategori.trim() && (
                      <span {...editableProps("kategori", ownerMode)}>
                        {kategori.trim()}
                      </span>
                    )}
                    {(kategori?.trim() && (heroLocationText || districtProvinceLabel)) ? (
                      <span aria-hidden="true" className="text-blue-400/40">·</span>
                    ) : null}
                    {heroLocationText ? (
                      <span {...editableProps("konumMetni", ownerMode)}>
                        {heroLocationText}
                      </span>
                    ) : districtProvinceLabel ? (
                      <span>{districtProvinceLabel}</span>
                    ) : null}
                  </p>
                )}
              </div>
            </div>

            {description.trim() && (
              <p
                {...editableProps("kisaTanitim", ownerMode)}
                className="text-slate-300 text-sm sm:text-base lg:text-[15px] max-w-xl mb-4 leading-relaxed line-clamp-2 lg:line-clamp-4 lg:max-w-2xl"
              >
                {description}
              </p>
            )}

            {/* Detay şeridi: hiçbir alan silinmedi, AĞIRLIĞI düştü.
                Eskiden bu satırlar başlıkla aynı puntodaydı ve altı ayrı
                bilgi eşit görünüyordu — göz hangisini okuyacağını
                bilmiyordu. Artık küçük, gri ve tek grup: kimlik önde,
                detay arkada. Kısa konum yukarı taşındı (kimlik satırına),
                burada yalnız TAM adres kaldı. */}
            {(displayAddress || displayEmail || workingHoursToday || showRating) && (
              <div style={camStil} className="vitrin-glass inline-flex w-fit max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-3 py-2 text-xs text-slate-400/90 sm:px-4">
                {displayAddress && (
                  <span {...editableProps("adres", ownerMode)} className="flex items-center gap-1.5">
                    <VitrinIkon ad="konum" className="h-3.5 w-3.5 shrink-0" /> {displayAddress}
                  </span>
                )}
                {showRating && (
                  <span {...editableProps("puanGoster", ownerMode)} className="flex items-center gap-1.5">
                    <VitrinIkon ad="yildiz" className="h-3.5 w-3.5 shrink-0" /> {ratingScore!.toFixed(1)}
                    {typeof reviewCount === "number" && reviewCount > 0
                      ? ` (${reviewCount} değerlendirme)`
                      : ""}
                  </span>
                )}
                {displayEmail && (
                  <a href={`mailto:${displayEmail}`} className="flex items-center gap-1.5 hover:text-blue-300 transition">
                    <VitrinIkon ad="zarf" className="h-3.5 w-3.5 shrink-0" /> {displayEmail}
                  </a>
                )}
                {workingHoursToday && <span className="flex items-center gap-1.5"><VitrinIkon ad="saat" className="h-3.5 w-3.5 shrink-0" /> {workingHoursToday}</span>}
              </div>
            )}

            {heroButonlari.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex sm:flex-wrap">
                  {heroButonlari.map((buton) => (
                    <a
                      key={buton.anahtar}
                      href={buton.href}
                      onClick={
                        buton.anahtar === "whatsapp" &&
                        !ownerMode &&
                        !isPreviewMode
                          ? () =>
                              trackWhatsAppClick(window.gtag, {
                                storeSlug,
                                clickLocation: "storefront_hero",
                              })
                          : undefined
                      }
                      {...(buton.disKapi
                        ? { target: "_blank", rel: "noopener noreferrer" }
                        : {})}
                      {...editableProps(EYLEM_ALANI[buton.anahtar] ?? "", ownerMode)}
                      className={`inline-flex w-full min-w-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition sm:w-auto ${
                        buton.anahtar === "randevu"
                          ? "vitrin-btn-primary border border-transparent text-white"
                          : "border border-white/15 bg-black/20 text-slate-100 backdrop-blur-md hover:border-white/25 hover:bg-white/10"
                      }`}
                    >
                      {buton.anahtar === "telefon" && (
                        <svg className="h-4 w-4 shrink-0 text-blue-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                        </svg>
                      )}
                      {buton.anahtar === "whatsapp" && (
                        <WhatsAppIcon size={16} className="shrink-0 text-[#25D366]" />
                      )}
                      {buton.anahtar === "randevu" && (
                        <svg className="h-4 w-4 shrink-0 text-blue-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <rect x="3" y="4.5" width="18" height="16" rx="2.5" />
                          <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
                        </svg>
                      )}
                      {buton.anahtar === "maps" && <MapPinIcon size={16} />}
                      <span className="min-w-0 truncate">{buton.etiket}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        <BolumEksikleri bolum="hero" taslak={ownerDraft} ownerMode={ownerMode} />
      </section>

      {/* ===== CATEGORIES ===== */}
      {showCategories ? (
        <section className="w-full lg:bg-[#111C33]/35" id="kategoriler" style={{ scrollMarginTop: "88px" }}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 lg:px-8 lg:py-10">
            <div className="flex flex-wrap items-baseline justify-between mb-5 sm:mb-8">
              <h2 {...editableProps("kategoriBolumBaslik", ownerMode)} className="text-[26px] sm:text-4xl lg:text-[30px] font-extrabold tracking-tight text-white">
                {categorySectionTitle || "Kategoriler"}
              </h2>
              <a href="#urunler" className="text-sm font-semibold text-blue-400 hover:text-blue-300 transition">Tümünü gör →</a>
            </div>

            <div className="vitrin-drag vitrin-no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:gap-5 sm:px-6 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
              {collections.map((cat) => (
                <div
                  key={cat.name}
                  className="vitrin-card vitrin-cat-card group relative h-44 w-[74vw] max-w-[280px] shrink-0 snap-start cursor-pointer overflow-hidden rounded-2xl md:w-auto md:max-w-none"
                >
                  {/* Aynı kural: görseli olmayan kategoriye yabancı bir
                      fotoğraf konmaz. Kendi kapağı varsa o kullanılır,
                      yoksa sade zemin — ad zaten üstünde yazıyor. */}
                  {cat.imageUrl || heroImage ? (
                    <Image
                      src={cat.imageUrl || heroImage}
                      alt={cat.name}
                      fill
                      className="object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-[#16223D] to-[#0B1120]" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/45 to-transparent" />
                  {/* Ad ve sayi ayri ayri `absolute` iken uzun kategori adi
                      ikinci satira sarip rozetin altina giriyordu (mobilde
                      "Telefon Ekran & Batarya D" diye kesiliyordu). Tek satir
                      icinde: ad daralir ve iki satira sigar, rozet sabit kalir. */}
                  <div className="absolute inset-x-0 bottom-0 z-10 p-3.5">
                    <span className="mb-1.5 inline-block whitespace-nowrap rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200 backdrop-blur-md">
                      {cat.count} ürün
                    </span>
                    <p className="min-h-[2.5em] text-[15px] font-bold leading-tight text-white line-clamp-2">
                      {cat.name}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <BolumEksikleri bolum="categories" taslak={ownerDraft} ownerMode={ownerMode} />
          </div>
        </section>
      ) : (
        <BolumIskeleti bolum="categories" taslak={ownerDraft} ownerMode={ownerMode} />
      )}

      {/* ===== FEATURED BANNER ===== */}
      {showFeaturedBanner ? (
        <div id="one-cikan" style={{ scrollMarginTop: "88px" }} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-12">
          <div
            className={`vitrin-card relative overflow-hidden rounded-3xl p-8 sm:p-11 ${
              featuredImageUrl ? "grid md:grid-cols-2 gap-8 items-center" : ""
            }`}
          >
            <div>
              {featuredLabel && (
                <span
                  {...editableProps("bantEtiket", ownerMode)}
                  className="inline-block bg-gradient-to-r from-blue-600 to-blue-700 text-white text-xs font-extrabold uppercase tracking-wider px-4 py-1.5 rounded-lg mb-4 shadow-md"
                >
                  {featuredLabel}
                </span>
              )}
              {featuredTitle && (
                <h2
                  {...editableProps("bantBaslik", ownerMode)}
                  className="text-2xl sm:text-4xl font-extrabold tracking-tight mb-3 text-white"
                >
                  {featuredTitle}
                </h2>
              )}
              {featuredDescription && (
                <p
                  {...editableProps("bantAciklama", ownerMode)}
                  className="text-slate-300 text-base mb-6 max-w-md leading-relaxed"
                >
                  {featuredDescription}
                </p>
              )}
              {featuredPriceText && (
                <div
                  {...editableProps("bantFiyat", ownerMode)}
                  className="text-3xl font-extrabold text-blue-400 tracking-tight"
                >
                  {featuredPriceText}
                </div>
              )}
            </div>

            {featuredImageUrl && (
              <div {...editableProps("bantGorsel", ownerMode)} className="h-64 sm:h-72 rounded-2xl overflow-hidden border border-blue-500/15 relative">
                <Image
                  src={featuredImageUrl}
                  alt={featuredTitle || featuredLabel || "Öne çıkan kampanya"}
                  fill
                  className="object-cover"
                />
              </div>
            )}
          </div>
          <BolumEksikleri bolum="featured" taslak={ownerDraft} ownerMode={ownerMode} />
        </div>
      ) : (
        <BolumIskeleti bolum="featured" taslak={ownerDraft} ownerMode={ownerMode} />
      )}

      {/* ===== PRODUCTS ===== */}
      {showProducts ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10" id="urunler" style={{ scrollMarginTop: "88px" }}>
          <div className="flex items-baseline justify-between mb-5 sm:mb-8">
            <h2 {...editableProps("urunBolumBaslik", ownerMode)} className="text-[26px] sm:text-4xl lg:text-[30px] font-extrabold tracking-tight text-white">
              {productSectionTitle || (isServiceStore ? "Tüm Hizmetler" : "Tüm Ürünler")}
            </h2>
            <span className="text-sm font-semibold text-slate-400">{liveCatalogCount ?? productCount} {isServiceStore ? "Hizmet" : "Ürün"} Listeleniyor</span>
          </div>

          {!isServiceStore && markaRafi.length > 0 ? (
            <Suspense fallback={null}>
              <MarkaRafiSeridi storeSlug={storeSlug} markaRafi={markaRafi}  districtName={districtName}/>
            </Suspense>
          ) : null}
          <Suspense fallback={<div className="h-64 flex items-center justify-center text-slate-400">Ürünler yükleniyor...</div>}>
            {catalog}
          </Suspense>
          <BolumEksikleri bolum="products" taslak={ownerDraft} ownerMode={ownerMode} />
        </section>
      ) : (
        <BolumIskeleti bolum="products" taslak={ownerDraft} ownerMode={ownerMode} />
      )}

      {/* ===== ABOUT ===== */}
      {showAbout ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12" id="hakkimizda" style={{ scrollMarginTop: "88px" }}>
          <div className={`grid gap-10 items-start ${aboutImageUrl ? "md:grid-cols-2" : ""}`}>
            {aboutImageUrl && (
              <div {...editableProps("hakkindaGorsel", ownerMode)} className="relative min-h-[280px] rounded-3xl overflow-hidden border border-blue-500/15">
                <Image
                  src={aboutImageUrl}
                  alt={aboutTitle}
                  fill
                  className="object-cover"
                />
                {aboutImageCaption && (
                  <p
                    {...editableProps("hakkindaGorselAlt", ownerMode)}
                    className="absolute bottom-0 left-0 right-0 bg-[#0B1120]/80 px-4 py-3 text-xs text-slate-200"
                  >
                    {aboutImageCaption}
                  </p>
                )}
              </div>
            )}
            <div>
              {aboutKicker && (
                <p
                  {...editableProps("hakkindaUstBaslik", ownerMode)}
                  className="text-xs font-bold uppercase tracking-[0.18em] text-blue-400 mb-3"
                >
                  {aboutKicker}
                </p>
              )}
              <h2
                {...editableProps("hakkindaBaslik", ownerMode)}
                className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white mb-5 leading-tight"
              >
                {aboutTitle}
              </h2>
              <div
                {...editableProps("hakkindaMetin", ownerMode)}
                className="space-y-4 text-slate-300 text-sm sm:text-base leading-relaxed"
              >
                {aboutParagraphs.map((paragraph) => (
                  <p key={paragraph.slice(0, 24)}>{paragraph}</p>
                ))}
              </div>
              {aboutValues.length > 0 && (
                <div className="mt-8 grid sm:grid-cols-3 gap-4">
                  {aboutValues.map((value, index) => (
                    <div
                      key={value.id || value.title}
                      className="vitrin-card rounded-2xl p-4"
                    >
                      <span className="text-xs font-extrabold text-blue-400">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <h3 className="mt-2 text-sm font-bold text-white">{value.title}</h3>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">{value.description}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <BolumEksikleri bolum="about" taslak={ownerDraft} ownerMode={ownerMode} />
        </section>
      ) : (
        <BolumIskeleti bolum="about" taslak={ownerDraft} ownerMode={ownerMode} />
      )}

      {/* ===== GALLERY ===== */}
      {showGallery ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12" id="galeri" style={{ scrollMarginTop: "88px" }}>
          <div className="flex flex-wrap items-baseline justify-between mb-8 gap-4">
            <div>
              {galleryKicker && (
                <p
                  {...editableProps("galeriUstBaslik", ownerMode)}
                  className="text-xs font-bold uppercase tracking-[0.18em] text-blue-400 mb-2"
                >
                  {galleryKicker}
                </p>
              )}
              <h2
                {...editableProps("galeriBaslik", ownerMode)}
                className="text-[26px] sm:text-4xl lg:text-[30px] font-extrabold tracking-tight text-white"
              >
                {galleryTitle}
              </h2>
            </div>
            {galleryActionLabel && safeGalleryActionHref ? (
              // Tek elemanda iki alan birden işaretlenemez (issue #215):
              // görünen asıl metin galeriAksiyonMetni — href (galeriAksiyonLinki)
              // panelin "Tüm alanlar" listesinden düzenlenmeye devam eder.
              <a
                href={safeGalleryActionHref}
                {...editableProps("galeriAksiyonMetni", ownerMode)}
                className="text-sm font-semibold text-blue-400 hover:text-blue-300 transition shrink-0"
              >
                {galleryActionLabel}
              </a>
            ) : showContact ? (
              <a href="#iletisim" className="text-sm font-semibold text-blue-400 hover:text-blue-300 transition shrink-0">
                Mağazaya gel →
              </a>
            ) : null}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 auto-rows-[160px] sm:auto-rows-[200px]">
            {visibleGalleryItems.slice(0, 8).map((item, index) => (
              <figure
                key={item.id || item.imageUrl}
                className={`vitrin-card relative overflow-hidden rounded-2xl ${
                  index === 0 ? "md:col-span-2 md:row-span-2" : ""
                }`}
              >
                <Image
                  src={item.imageUrl}
                  alt={item.title || `${storeName} galeri görseli ${index + 1}`}
                  fill
                  className="object-cover transition duration-500 hover:scale-105"
                />
                {item.title && (
                  <figcaption className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-[#0B1120]/90 to-transparent px-3 py-3 text-xs font-semibold text-white">
                    {item.title}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
          <BolumEksikleri bolum="gallery" taslak={ownerDraft} ownerMode={ownerMode} />
        </section>
      ) : (
        <BolumIskeleti bolum="gallery" taslak={ownerDraft} ownerMode={ownerMode} />
      )}

      {/* ===== ARTICLES ===== */}
      {showArticles ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12" id="blog" style={{ scrollMarginTop: "88px" }}>
          <div className="flex items-baseline justify-between mb-5 sm:mb-8">
            <div>
              {blogSectionKicker && (
                <p {...editableProps("blogUstBaslik", ownerMode)} className="text-xs font-bold uppercase tracking-[0.18em] text-blue-400 mb-2">
                  {blogSectionKicker}
                </p>
              )}
              <h2 {...editableProps("blogBaslik", ownerMode)} className="text-[26px] sm:text-4xl lg:text-[30px] font-extrabold tracking-tight text-white">
                {blogSectionTitle || "Yazılar"}
              </h2>
            </div>
            <Link href={`/v/${storeSlug}/yazilar`} className="text-sm font-semibold text-blue-400 hover:text-blue-300 transition">
              {visibleArticles.length} yazı →
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleArticles.slice(0, 3).map((article) => (
              <Link
                key={article.id}
                href={`/v/${storeSlug}/yazilar/${article.slug}`}
                className="vitrin-card rounded-2xl p-5"
              >
                <h3 className="text-base font-bold text-white mb-2 line-clamp-2">{article.title}</h3>
                <p className="text-xs text-slate-400 line-clamp-3">
                  {article.summary || duzMetinCikar(article.content)}
                </p>
                <span className="mt-4 inline-block text-xs font-semibold text-blue-400">Yazıyı oku →</span>
              </Link>
            ))}
          </div>
          <BolumEksikleri bolum="blog" taslak={ownerDraft} ownerMode={ownerMode} />
        </section>
      ) : (
        <BolumIskeleti bolum="blog" taslak={ownerDraft} ownerMode={ownerMode} />
      )}

      {/* ===== FAQ ===== */}
      {showFaq ? (
        <section className="w-full lg:bg-[#16223D]/25" id="sss" style={{ scrollMarginTop: "88px" }}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-20">
            <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-8 items-start">
              <div>
                <p {...editableProps("sssUstBaslik", ownerMode)} className="text-xs font-bold uppercase tracking-[0.18em] text-blue-400 mb-3">
                  {faqSectionKicker || "SSS"}
                </p>
                <h2 {...editableProps("sssBaslik", ownerMode)} className="text-[26px] sm:text-4xl lg:text-[30px] font-extrabold tracking-tight text-white mb-3">
                  {faqSectionTitle || "Sıkça sorulan sorular"}
                </h2>
                <p {...editableProps("sssAciklama", ownerMode)} className="text-sm text-slate-400 leading-relaxed">
                  {faqSectionDescription || "Sipariş, stok ve mağaza ziyareti hakkında merak edilenler."}
                </p>
              </div>
              <div className="space-y-3">
                {visibleFaqItems.map((item, index) => (
                  <details
                    key={item.id || item.question}
                    open={index === 0}
                    className="vitrin-card rounded-2xl px-5 py-4"
                  >
                    <summary className="cursor-pointer list-none text-sm font-bold text-white pr-6 relative after:content-['+'] after:absolute after:right-0 after:top-0 after:text-blue-400">
                      {item.question}
                    </summary>
                    <p className="mt-3 text-sm text-slate-300 leading-relaxed">{item.answer}</p>
                  </details>
                ))}
              </div>
            </div>
            <BolumEksikleri bolum="faq" taslak={ownerDraft} ownerMode={ownerMode} />
          </div>
        </section>
      ) : (
        <BolumIskeleti bolum="faq" taslak={ownerDraft} ownerMode={ownerMode} />
      )}

      {/* ===== CONTACT & LOCATION ===== */}
      {showContact ? (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12" id="iletisim" style={{ scrollMarginTop: "88px" }}>
        <div className="grid md:grid-cols-2 gap-6">
          {/* Left Contact Panel */}
          <div style={camStil} className="vitrin-glass relative overflow-hidden rounded-3xl p-8">
            <div className="flex items-center gap-3 text-lg font-bold text-white mb-6">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/20 flex items-center justify-center text-lg"><VitrinIkon ad="konum" className="h-5 w-5 text-blue-300" /></div>
              İletişim & Konum
            </div>

            <div className="space-y-5">
              {displayAddress && (
                <div className="flex items-start gap-4 pb-4 border-b border-blue-500/10">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-blue-500/15 flex items-center justify-center text-lg shrink-0"><VitrinIkon ad="ev" className="h-5 w-5 text-blue-300" /></div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Adres</h4>
                    {/* İki alan tek satırda: mapLabel varsa o görünür (tıklama
                        haritaEtiketi'ni açar), yoksa adres görünür. Kullanıcı
                        kararı 2026-08-17: bu satır haritaEtiketi'ni düzenler;
                        adres kısayolu hero'daki adres satırına taşındı. */}
                    <p
                      {...editableProps("haritaEtiketi", ownerMode)}
                      className="text-xs text-slate-300 leading-relaxed mt-0.5"
                    >
                      {mapLabel || displayAddress}
                    </p>
                  </div>
                </div>
              )}

              {hasPhone && (
                <div className="flex items-start gap-4 pb-4 border-b border-blue-500/10">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-blue-500/15 flex items-center justify-center text-lg shrink-0"><VitrinIkon ad="telefon" className="h-5 w-5 text-blue-300" /></div>
                  <div
                    {...editableProps("telefon", ownerMode)}
                  >
                    <h4 className="text-sm font-bold text-white">Telefon</h4>
                    <TrackedPhoneLink
                      href={phoneUrl!}
                      storeSlug={storeSlug}
                      clickLocation="storefront_contact"
                      trackingEnabled={!ownerMode && !isPreviewMode}
                      className="text-xs font-semibold text-blue-400 hover:text-blue-300"
                    >
                      {displayPhone}
                    </TrackedPhoneLink>
                  </div>
                </div>
              )}

              {whatsappUrl && (
                <div className="flex items-start gap-4 pb-4 border-b border-blue-500/10">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-blue-500/15 flex items-center justify-center text-lg shrink-0"><VitrinIkon ad="mesaj" className="h-5 w-5 text-blue-300" /></div>
                  <div>
                    <h4 className="text-sm font-bold text-white">WhatsApp</h4>
                    <TrackedWhatsAppLink
                      href={whatsappUrl}
                      storeSlug={storeSlug}
                      clickLocation="storefront_contact"
                      trackingEnabled={!ownerMode && !isPreviewMode}
                      target="_blank"
                      rel="noopener noreferrer"
                      {...editableProps("whatsapp", ownerMode)}
                      className="text-xs font-semibold text-blue-400 hover:text-blue-300"
                    >
                      WhatsApp&apos;tan İletişime Geç
                    </TrackedWhatsAppLink>
                  </div>
                </div>
              )}

              {displayEmail && (
                <div className="flex items-start gap-4 pb-4 border-b border-blue-500/10">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-blue-500/15 flex items-center justify-center text-lg shrink-0"><VitrinIkon ad="zarf" className="h-5 w-5 text-blue-300" /></div>
                  <div
                    {...editableProps("eposta", ownerMode)}
                  >
                    <h4 className="text-sm font-bold text-white">E-posta</h4>
                    <a href={`mailto:${displayEmail}`} className="text-xs font-semibold text-blue-400 hover:text-blue-300">
                      {displayEmail}
                    </a>
                  </div>
                </div>
              )}

              {ownerMode && websiteUrl && (
                <div className="flex items-start gap-4 pb-4 border-b border-blue-500/10">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-blue-500/15 flex items-center justify-center text-lg shrink-0"><VitrinIkon ad="kure" className="h-5 w-5 text-blue-300" /></div>
                  <div
                    {...editableProps("website", ownerMode)}
                  >
                    <h4 className="text-sm font-bold text-white">Web Sitesi</h4>
                    <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-blue-400 hover:text-blue-300">
                      {websiteUrl.replace(/^https?:\/\//i, "")}
                    </a>
                  </div>
                </div>
              )}

              {workingHoursToday && (
                <div className="flex items-start gap-4 pb-4 border-b border-blue-500/10">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-blue-500/15 flex items-center justify-center text-lg shrink-0"><VitrinIkon ad="saat" className="h-5 w-5 text-blue-300" /></div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Çalışma Saatleri</h4>
                    <p
                      {...editableProps("calismaSaatleri", ownerMode)}
                      className="text-xs text-slate-300 mt-0.5"
                    >
                      {workingHoursToday}
                    </p>
                    {workingHoursWeek.length > 0 && (
                      <details className="mt-2">
                        <summary className="cursor-pointer list-none inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300">
                          Haftalık saatleri gör
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d="m6 9 6 6 6-6" />
                          </svg>
                        </summary>
                        <div className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
                          {workingHoursWeek.map((gun) => (
                            <div key={gun.day} className="contents">
                              <span
                                className={`text-xs ${gun.isToday ? "font-bold text-white" : "text-slate-400"}`}
                              >
                                {gun.day}
                              </span>
                              <span
                                className={`text-xs text-right tabular-nums ${
                                  gun.hours === "Kapalı"
                                    ? "text-red-400/80"
                                    : "text-slate-300"
                                } ${gun.isToday ? "font-bold" : ""}`}
                              >
                                {gun.hours}
                              </span>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                </div>
              )}

              {marketplaceLinks.length > 0 && (
                <div className="flex items-start gap-4 pb-4 border-b border-blue-500/10">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-blue-500/15 flex items-center justify-center text-lg shrink-0"><VitrinIkon ad="sepet" className="h-5 w-5 text-blue-300" /></div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Pazaryeri Bağlantıları</h4>
                    <div className="mt-0.5 space-y-0.5">
                      {marketplaceLinks.map((link) => {
                        const href = normalizeExternalUrl(link.url);
                        const rawLower = String(link.url ?? "").trim().toLowerCase();
                        const hasDangerousScheme = /^(javascript|data|vbscript):/i.test(rawLower);
                        if (!href || hasDangerousScheme) return null;
                        return (
                          <a
                            key={link.id || link.url || link.platform}
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-xs font-semibold text-blue-400 hover:text-blue-300"
                          >
                            {link.platform}
                          </a>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {googleBusinessLink && (
                <div className="flex items-start gap-4 pb-4 border-b border-blue-500/10">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-blue-500/15 flex items-center justify-center text-lg shrink-0"><VitrinIkon ad="bina" className="h-5 w-5 text-blue-300" /></div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Google İşletme Profili</h4>
                    <a href={googleBusinessLink} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-blue-400 hover:text-blue-300">
                      {googleBusinessLink.replace(/^https?:\/\//i, "")}
                    </a>
                  </div>
                </div>
              )}

              {referencesUrl && (
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-blue-500/15 flex items-center justify-center text-lg shrink-0"><VitrinIkon ad="rehber" className="h-5 w-5 text-blue-300" /></div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Referanslar</h4>
                    <a
                      href={referencesUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      {...editableProps("referansLinki", ownerMode)}
                      className="text-xs font-semibold text-blue-400 hover:text-blue-300"
                    >
                      {referencesUrl.replace(/^https?:\/\//i, "")}
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Map Panel */}
          {(mapsEmbedUrl || mapsUrl) && (
          <div style={camStil} className="vitrin-glass relative overflow-hidden rounded-3xl p-8 flex flex-col justify-between">
            <div className="flex items-center gap-3 text-lg font-bold text-white mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/20 flex items-center justify-center text-lg"><VitrinIkon ad="harita" className="h-5 w-5 text-blue-300" /></div>
              Harita & Navigasyon
            </div>

            <div className="h-60 rounded-2xl overflow-hidden border border-blue-500/15 mb-4 relative">
              {mapsEmbedUrl ? (
                <iframe
                  src={mapsEmbedUrl}
                  width="100%"
                  height="100%"
                  style={{ border: 0, filter: "invert(90%) hue-rotate(180deg) contrast(0.85)" }}
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-slate-800/60 text-slate-400 text-sm">
                  <VitrinIkon ad="harita" className="mr-1 inline h-4 w-4 align-[-3px]" /> Konum bilgisi bulunamadı
                </div>
              )}
            </div>

            <div className="flex gap-3">
              {mapsUrl && (
                <TrackedDirectionsLink
                  href={mapsUrl}
                  storeSlug={storeSlug}
                  clickLocation="storefront_contact"
                  trackingEnabled={!ownerMode && !isPreviewMode}
                  target="_blank"
                  rel="noopener noreferrer"
                  {...editableProps("haritaLinki", ownerMode)}
                  className="vitrin-btn-primary flex-1 rounded-xl px-4 py-3 text-center text-xs font-bold text-white transition"
                >
                  <VitrinIkon ad="harita" className="mr-1 inline h-4 w-4 align-[-3px]" /> Yol Tarifi Al
                </TrackedDirectionsLink>
              )}
              {canDownloadVcard ? (
                <a href={vcardHref} download={`${storeSlug}.vcf`} className="flex-1 py-3 px-4 rounded-xl text-xs font-bold text-center bg-white/5 border border-blue-500/20 text-white hover:bg-white/10 transition">
                  <VitrinIkon ad="cihaz" className="mr-1 inline h-4 w-4 align-[-3px]" /> Rehbere Ekle
                </a>
              ) : null}
            </div>
          </div>
          )}
        </div>
        <BolumEksikleri bolum="contact" taslak={ownerDraft} ownerMode={ownerMode} />
      </div>
      ) : (
        <BolumIskeleti bolum="contact" taslak={ownerDraft} ownerMode={ownerMode} />
      )}

      {/* ===== SHARE & QR SECTION =====
          Sahip modunda (ownerMode) gösterilmez: taslak henüz yayında
          değil, paylaşılacak bir şey yok — WhatsApp/Instagram/SMS
          butonları düzenleme kancası da değil, gerçek dış linkler. Sahip
          bunlara tıklarsa kendi WhatsApp'ına/Instagram'ına atılır, kafa
          karıştırır (Casper, 2026-08-14 canlı ekran görüntüsü). Yayından
          sonra normal ziyaretçi modunda tekrar görünür. */}
      {!ownerMode && (
      <div id="paylas" style={{ scrollMarginTop: "88px" }} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-16">
        <div className="vitrin-card relative overflow-hidden rounded-3xl p-8 sm:p-10">
          <div className="flex items-center gap-3 mb-5 sm:mb-8">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 flex items-center justify-center text-white shadow-lg shadow-blue-500/25">
              <VitrinIkon ad="baglanti" className="h-5 w-5 text-blue-300" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">Vitrini Paylaş</h3>
              <p className="text-xs text-slate-400 font-medium">Tek link, her yerde kolay paylaşım</p>
            </div>
          </div>

          <div className={`grid min-w-0 ${qrCodeSrc?.trim() ? "lg:grid-cols-[auto_1fr]" : ""} gap-8 items-center`}>
            {qrCodeSrc?.trim() ? (
              <div className="relative p-1 rounded-3xl bg-gradient-to-r from-blue-500/25 to-cyan-500/15 mx-auto">
                <div className="bg-white p-5 rounded-2xl relative text-center">
                  <Image
                    src={qrCodeSrc}
                    alt={`${storeName} vitrin QR kodu`}
                    width={160}
                    height={160}
                    unoptimized
                    className="rounded-lg block"
                  />
                  <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 bg-[#0B1120] border border-blue-500/30 text-blue-400 text-[11px] font-bold px-4 py-1 rounded-full whitespace-nowrap shadow-lg">
                    Tara ve ziyaret et
                  </span>
                </div>
              </div>
            ) : null}

            {/* Share Links & URL Box */}
            <div className="space-y-5 min-w-0">
              <div className="bg-slate-800/80 border border-blue-500/20 rounded-2xl p-4 flex items-center justify-between gap-4">
                <span className="font-mono text-sm text-slate-300 truncate min-w-0 flex-1">{formattedUrlDisplay}</span>
                <button
                  onClick={handleCopyUrl}
                  className="px-4 py-2 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400 text-xs font-bold hover:bg-blue-500/25 transition shrink-0"
                >
                  {copied ? "Kopyalandı!" : "Kopyala"}
                </button>
              </div>

              <div className="h-px bg-gradient-to-r from-transparent via-blue-500/20 to-transparent" />

              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Sosyal Medyada Paylaş</div>

              <div className="grid min-w-0 grid-cols-2 sm:grid-cols-4 gap-3">
                <a href={`https://api.whatsapp.com/send?text=${encodeURIComponent(publicUrl)}`} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-slate-800/60 border border-emerald-500/30 hover:border-emerald-500/60 hover:shadow-[0_8px_24px_rgba(34,197,94,0.15)] transition group">
                  <WhatsAppIcon size={24} className="text-[#22C55E] group-hover:scale-110 transition duration-300" />
                  <span className="text-xs font-bold text-slate-300 group-hover:text-white">WhatsApp</span>
                </a>
                <a href={instagramUrl || "#"} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-slate-800/60 border border-pink-500/30 hover:border-pink-500/60 hover:shadow-[0_8px_24px_rgba(236,72,153,0.15)] transition group">
                  <InstagramIcon size={24} className="text-[#EC4899] group-hover:scale-110 transition duration-300" />
                  <span className="text-xs font-bold text-slate-300 group-hover:text-white">Instagram</span>
                </a>
                <a href={`sms:?body=${encodeURIComponent(publicUrl)}`} className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-slate-800/60 border border-blue-500/30 hover:border-blue-500/60 transition group">
                  <MessageIcon size={24} className="text-[#60A5FA] group-hover:scale-110 transition duration-300" />
                  <span className="text-xs font-bold text-slate-300 group-hover:text-white">Mesaj</span>
                </a>
                <button onClick={handleCopyUrl} className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-slate-800/60 border border-amber-500/30 hover:border-amber-500/60 hover:shadow-[0_8px_24px_rgba(245,158,11,0.15)] transition group">
                  <LinkIcon size={24} className="text-[#F59E0B] group-hover:scale-110 transition duration-300" />
                  <span className="text-xs font-bold text-slate-300 group-hover:text-white">Link</span>
                </button>
              </div>
            </div>
          </div>

          <div className="mt-8 text-center text-xs font-medium text-slate-400">
            <strong className="text-blue-500 font-extrabold tracking-widest">VIXREX</strong> ile oluşturuldu
          </div>
        </div>
      </div>
      )}

      {/* ===== KİRALA — yalnız hazır demo vitrinlerde =====
          Hedef HTML'de bu bölüm vardı, gerçek vitrinde yoktu. İş modelinin
          giriş kapısı burası: esnaf Google'dan hazır bir vitrine düşüyor,
          beğeniyor, buradan kiralıyor.
          Para ödeyen esnafın kendi vitrininde ÇIKMAZ — isDemo şartı bunun
          içindir. */}
      {isDemo && (
        <section
          id="kirala" style={{ scrollMarginTop: "88px" }}
          className="border-t border-blue-500/15 bg-gradient-to-b from-blue-950/30 to-transparent py-14"
        >
          <div className="max-w-4xl mx-auto px-6 sm:px-8 text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-400">
              Hazır vitrin şablonu
            </p>
            <h2 className="mt-3 text-[26px] sm:text-4xl lg:text-[30px] font-extrabold text-white">
              Bu hazır {profile.label.toLowerCase()} vitrinini işletmenize göre
              kişiselleştirin
            </h2>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              Bu şablonla başladığınızda vitrin sizin olur: adınız, ürünleriniz,
              fotoğraflarınız. Vixrex Asistan ile yazıya tıklayıp
              değiştirirsiniz — kod bilmeniz gerekmez.
            </p>

            <ul className="mt-6 grid gap-3 sm:grid-cols-3 text-left">
              {[
                `${profile.label} sektörüne özel hazır içerik ve görseller`,
                "Her yazıyı, fotoğrafı ve bölümü değiştirme imkânı",
                "İşletmenize özel paylaşım linki ve QR kod",
              ].map((madde) => (
                <li
                  key={madde}
                  className="vitrin-card rounded-xl px-4 py-3 text-xs leading-relaxed text-slate-300"
                >
                  {madde}
                </li>
              ))}
            </ul>

            {/* Fiyat modeli: Pilot dönemde ücretsiz kullanım, tek kaynaktan gelen abonelik bilgisi. */}
            <div className="vitrin-card mt-8 inline-flex flex-col items-center rounded-2xl px-8 py-6">
              <span className="text-3xl font-extrabold tracking-tight text-white">
                Ücretsiz dene
              </span>
              <span className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Hazır vitrin şablonu
              </span>
              <a
                href={`/rent-demo?slug=${encodeURIComponent(storeSlug)}`}
                className="vitrin-btn-primary mt-4 rounded-xl px-8 py-3 text-sm font-bold text-white transition"
              >
                Bu şablonla vitrinini kur
              </a>
              <span className="mt-3 text-[11px] text-slate-400">
                Hemen dene, kod bilmene gerek yok · Vitrindeki fiyatlar
                örnek ürün fiyatlarıdır
              </span>
            </div>
          </div>
        </section>
      )}

      {/* ===== FLOATING WHATSAPP (mobil) ===== */}

      {/* ===== FOOTER ===== */}
      <footer className="border-t border-blue-500/15 py-10 text-center">
        <div className="text-xl font-extrabold tracking-widest bg-gradient-to-r from-blue-500 to-blue-400 bg-clip-text text-transparent mb-2">
          VIXREX
        </div>
        <p className="text-xs text-slate-400">Bu vitrin Vixrex ile oluşturuldu · Dijital vitrinlerin yeni nesli</p>
      </footer>
    </div>
  );
}

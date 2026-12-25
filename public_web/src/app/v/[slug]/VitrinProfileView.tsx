"use client";
import { useSearchParams } from "next/navigation";
import { turkceSeoSlug, type MarkaRafiOgesi } from "@/lib/otomatikYerelSeo";
import { duzMetinCikar } from "@/lib/blogSeo";

import Image from "next/image";
import { VitrinIkon } from "./components/VitrinIkon";
import { VixrexAvatar } from "./components/VixrexAvatar";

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
import { Suspense, type ReactNode, useState } from "react";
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
import { literalKacislariMetneDonustur } from "@/lib/sanitize";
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

function gorselAdresiIzinliMi(adres: string): boolean {
  const deger = String(adres || "").trim();
  if (!deger) return false;
  if (deger.startsWith("/") && !deger.startsWith("//")) return true;
  try {
    const parsed = new URL(deger);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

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
  values: VitrinAboutValue[];
}

export interface VitrinGallerySection {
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
  openStateSource?: "hours" | "manual" | "fallback";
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
  aboutSection?: VitrinAboutSection | null;
  gallerySection?: VitrinGallerySection | null;
  faqItems?: VitrinFaqItem[];
  workingHoursToday: string | null;
  workingHoursWeek: Array<{ day: string; hours: string; isToday: boolean }>;
  googleBusinessLink: string | null;
  publicUrl: string;
  qrCodeSrc?: string | null;
  whatsappUrl: string | null;
  instagramUrl: string | null;
  mapsUrl: string | null;
  mapsEmbedUrl: string | null;
  profile: VitrinCategoryProfile;
  collections: VitrinCollection[];
  productCount: number;
  isServiceStore?: boolean;
  sectionVisibility: Record<string, boolean> | null;
  provinceName: string | null;
  districtName: string | null;
  neighborhoodName: string | null;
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
  /** Kiralık demo vitrin mi — kiralama bandı yalnız burada çıkar. */
  isDemo?: boolean;
}

function MarkaRafiSeridi({
  storeSlug,
  markaRafi,
}: {
  storeSlug: string;
  markaRafi: MarkaRafiOgesi[];
}) {
  const searchParams = useSearchParams();
  const aktifMarka = searchParams.get("marka") || "";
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
    <div aria-label="Marka filtresi" className="mb-3 flex min-w-0 items-center gap-2">
      <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-slate-400">
        Marka
      </span>
      <div className="vitrin-drag vitrin-no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto scrollbar-none">
        {markaRafi.map((oge) => {
          const secili = aktifMarka === oge.markaSlug;
          return (
            <Link
              key={oge.markaSlug}
              href={buildMarkaUrl(secili ? "" : oge.markaSlug)}
              scroll={false}
              className={
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] transition duration-200 sm:text-xs " +
                (secili
                  ? "border border-[#57B7FF]/45 bg-[#147DFF] font-extrabold text-white shadow-lg shadow-[#147DFF]/25"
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
      {aktifMarka ? (
        <Link
          href={buildMarkaUrl("")}
          scroll={false}
          className="shrink-0 text-[11px] font-semibold text-blue-400 hover:text-blue-300"
        >
          Temizle
        </Link>
      ) : null}
    </div>
  );
}

function YerelMarkaRehberiSeridi({
  markaRafi,
  ilceSlug,
  ilceAdi,
}: {
  markaRafi: MarkaRafiOgesi[];
  ilceSlug: string;
  ilceAdi?: string | null;
}) {
  return (
    <div aria-label="Yerel marka rehberi" className="vitrin-drag vitrin-no-scrollbar mt-3 flex min-w-0 items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
      <span className="shrink-0 text-[11px] font-semibold text-slate-400">{ilceAdi} Yerel Marka Rehberi:</span>
      {markaRafi.map((oge) => (
        <Link key={`yerel-${oge.markaSlug}`} href={`/kesfet/yerel/${ilceSlug}/${oge.markaSlug}`} className="inline-flex shrink-0 items-center gap-1 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 transition hover:border-cyan-400/50 hover:bg-cyan-500/20 hover:text-white">
          <span>{oge.marka}</span>
          <span aria-hidden="true">{"\u2197"}</span>
        </Link>
      ))}
    </div>
  );
}

export default function VitrinProfileView({
  markaRafi = [],
  storeName,
  storeSlug,
  kategori,
  businessType,
  status: _status,
  isClosed,
  openStateSource,
  logoUrl,
  heroImage,
  heroBadge: _heroBadge,
  isBusinessVerified = false,
  description,
  address,
  phone,
  phoneUrl,
  email,
  aboutSection,
  gallerySection,
  faqItems = [],
  workingHoursToday,
  workingHoursWeek,
  googleBusinessLink,
  publicUrl,
  qrCodeSrc,
  whatsappUrl,
  instagramUrl,
  mapsUrl,
  mapsEmbedUrl,
  profile,
  collections: _collections,
  productCount,
  isServiceStore = false,
  sectionVisibility,
  provinceName,
  districtName,
  neighborhoodName,
  galleryItems,
  marketplaceLinks: _marketplaceLinks,
  articles,
  catalog,
  isPreviewMode = false,
  isPublished = false,
  ownerMode = false,
  isDemo = false,
}: VitrinProfileViewProps) {
  const [copied, setCopied] = useState(false);

  const hamAdres = normalizeAddressDisplay(address) || "";
  const ilceAdiDuz = (districtName || "").trim();
  const ilIlce = [districtName, provinceName].filter((v) => (v || "").trim()).join(", ").trim();
  const adresIlceIceriyor = ilceAdiDuz
    ? hamAdres.toLocaleLowerCase("tr-TR").includes(ilceAdiDuz.toLocaleLowerCase("tr-TR"))
    : false;
  const displayAddress = hamAdres
    ? (adresIlceIceriyor ? hamAdres : (ilIlce ? hamAdres + ", " + ilIlce : hamAdres))
    : ilIlce;
  const rawDescription = literalKacislariMetneDonustur(String(description || ""))
    .replace(/\s+/g, " ")
    .trim();
  const aciklamaTemiz = (metin: string) => {
    const ham = (metin || "").trim();
    if (ham.length < 30) return ham;
    const kalip = /^(.{0,180}?)(?:ma(?:g|\u011f)azas(?:i|\u0131)nda|ma(?:g|\u011f)azam(?:i|\u0131)zda|d(?:u|\u00fc)kk(?:a|\u00e2)n(?:i|\u0131)nda|d(?:u|\u00fc)kk(?:a|\u00e2)n(?:i|\u0131)m(?:i|\u0131)zda|(?:s|\u015f)ubesinde|(?:s|\u015f)ubemizde|vitrininde)\s+(.+)$/i;
    const eslesme = ham.match(kalip);
    if (eslesme) {
      const bas = (eslesme[1] || "").toLocaleLowerCase("tr-TR");
      const adKucuk = (storeName || "").toLocaleLowerCase("tr-TR");
      const yerParcalari = [districtName, neighborhoodName, provinceName, adKucuk, "mahallesi", "mahallesi'ndeki", "mahallesindeki"]
        .map((v) => (v || "").toLocaleLowerCase("tr-TR").trim())
        .filter((v) => v.length >= 3);
      const yerGeciyor = yerParcalari.some((v) => bas.includes(v));
      if (yerGeciyor) {
        const kalan = (eslesme[2] || "").trim();
        if (kalan.length >= 30) return kalan.charAt(0).toLocaleUpperCase("tr-TR") + kalan.slice(1);
      }
    }
    const yerTemiz = (deger: string) =>
      (deger || "")
        .toLocaleLowerCase("tr-TR")
        .replace(/[’'`]/g, "")
        .replace(/ı/g, "i")
        .replace(/ğ/g, "g")
        .replace(/ü/g, "u")
        .replace(/ş/g, "s")
        .replace(/ö/g, "o")
        .replace(/ç/g, "c")
        .replace(/[^a-z0-9\s-]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    const yerAdlari = [districtName, neighborhoodName]
      .map((v) => yerTemiz(v || ""))
      .filter((v) => v.length >= 3);
    if (yerAdlari.length > 0) {
      const kelimeler = ham.split(/\s+/);
      let kes = 0;
      let yerBulundu = false;
      for (let i = 0; i < Math.min(3, kelimeler.length); i++) {
        const kHam = kelimeler[i] || "";
        const k = yerTemiz(kHam);
        if (!k) break;
        const locatif = /(nda|nde|da|de|ta|te)$/.test(k);
        const kKok = k.replace(/(nda|nde|da|de|ta|te)$/, "");
        const yerEslesiyor = yerAdlari.some((ad) => {
          if (k === ad || k.startsWith(ad) || ad.startsWith(k)) return true;
          if (!locatif) return false;
          return kKok.length >= 3 && (ad.startsWith(kKok) || kKok.startsWith(ad) || ad.includes(kKok) || kKok.includes(ad));
        });
        if (!yerEslesiyor) break;
        kes = i + 1;
        if (locatif) yerBulundu = true;
      }
      if (yerBulundu && kes > 0) {
        const kalan = kelimeler.slice(kes).join(" ").trim();
        if (kalan.length >= 35) return kalan.charAt(0).toLocaleUpperCase("tr-TR") + kalan.slice(1);
      }
    }
    return ham;
  };
  const displayDescription = aciklamaTemiz(rawDescription);
  const yerelIlceSlug = districtName?.trim() ? turkceSeoSlug(districtName) : "";
  const uzmanlikEtiketi = (kategori?.trim() || businessType?.trim() || "").trim();
  const kucukBaglaclar = new Set(["ve", "ile", "veya", "icin"]);
  const storeNameGorunen = storeName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((kelime, index) => {
      const kucuk = kelime.toLocaleLowerCase("tr-TR");
      if (index > 0 && kucukBaglaclar.has(kucuk)) return kucuk;
      return kucuk.charAt(0).toLocaleUpperCase("tr-TR") + kucuk.slice(1);
    })
    .join(" ");
  const calismaSaatiVar = workingHoursWeek.length > 0 || Boolean(workingHoursToday);
  const manuelDurumSecili = openStateSource === "manual";
  const showOpenBadge =
    typeof isClosed === "boolean" &&
    (calismaSaatiVar || manuelDurumSecili || (openStateSource === undefined && isClosed));
  const displayPhone = String(phone || "").trim();
  const displayEmail = String(email || "").trim();
  const bolumGorunur = (anahtar: string, varsayilan: boolean) =>
    sectionVisibility?.[anahtar] === false ? false : varsayilan;
  const hasPhone = Boolean(phoneUrl && displayPhone);
  const instagramHam = instagramUrl
    ? instagramUrl.replace(/^https?:\/\/(www\.)?instagram\.com\/?/i, "").replace(/\/+$/, "").split(/[/?#]/)[0] || ""
    : "";
  const instagramKullaniciAdi = instagramHam ? `@${instagramHam}` : null;
  const aboutTitle = literalKacislariMetneDonustur(String(aboutSection?.title || ""))
    .replace(/\s+/g, " ")
    .trim();
  const aboutKicker = literalKacislariMetneDonustur(String(aboutSection?.kicker || ""))
    .replace(/\s+/g, " ")
    .trim();
  const aboutBody = literalKacislariMetneDonustur(String(aboutSection?.body || "")).trim();
  const aboutImageUrl = String(aboutSection?.imageUrl || "").trim();
  const heroImageKirpilmis = String(heroImage || "").trim();
  const heroIzinliMi = gorselAdresiIzinliMi(heroImageKirpilmis);
  const aboutParagraphs = aboutBody
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const aboutValues = (aboutSection?.values || [])
    .map((value) => ({
      ...value,
      title: literalKacislariMetneDonustur(String(value.title || ""))
        .replace(/\s+/g, " ")
        .trim(),
      description: literalKacislariMetneDonustur(String(value.description || ""))
        .replace(/\s+/g, " ")
        .trim(),
    }))
    .filter((value) => value.title && value.description);
  const showAbout = bolumGorunur(
    "about",
    Boolean(aboutTitle) && (aboutParagraphs.length > 0 || aboutValues.length > 0),
  );
  const galleryMeta = gallerySection || {
    items: galleryItems,
  };
  const visibleGalleryItems = (galleryMeta.items || []).filter((item) =>
    String(item.imageUrl || "").trim()
  );
  const showGallery = bolumGorunur("gallery", visibleGalleryItems.length > 0);
  const visibleFaqItems = (faqItems || []).filter(
    (item) => item.question.trim() && item.answer.trim()
  );
  const showFaq = bolumGorunur("faq", visibleFaqItems.length > 0);
  const visibleArticles = (articles || []).filter((article) =>
    String(article.title || "").trim()
  );
  const showArticles = bolumGorunur("blog", visibleArticles.length > 0);
  const showContact = bolumGorunur(
    "contact",
    Boolean(displayAddress) ||
      hasPhone ||
      Boolean(whatsappUrl) ||
      Boolean(displayEmail) ||
      Boolean(workingHoursToday) ||
      Boolean(mapsEmbedUrl) ||
      Boolean(mapsUrl) ||
      Boolean(instagramUrl),
  );
  const showProducts = bolumGorunur("products", productCount > 0);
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
      className={`vixrex-koyu-yuzey min-h-screen bg-[#050B1A] text-[#F8FAFC] font-sans vitrin-ambient-glow selection:bg-[#147DFF] selection:text-white${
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
            {storeNameGorunen}
          </span>
        </a>


        <div className="ml-3 flex shrink-0 items-center gap-2">
          <Link
            href="/"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#294D88]/55 bg-[#0B1730]/80 px-2.5 py-1.5 text-xs font-extrabold tracking-tight text-[#F7FBFF] transition hover:border-[#147DFF]"
          >
            <VixrexAvatar size={20} decorative />
            <span>Vixrex</span>
          </Link>
          {!ownerMode && whatsappUrl && (
            <TrackedWhatsAppLink
              href={whatsappUrl}
              storeSlug={storeSlug}
              clickLocation="storefront_floating"
              target="_blank"
              rel="noopener noreferrer"
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 py-2 text-sm font-bold text-[#04140a] shadow-lg shadow-black/25 transition hover:brightness-110"
            >
              <WhatsAppIcon size={17} className="text-[#04140a]" />
              WhatsApp
            </TrackedWhatsAppLink>
          )}
        </div>
      </nav>

      {/* ===== HERO ===== */}
      <section
        id="ust-bolum"
        className={`relative w-full min-h-[380px] sm:min-h-[440px] flex flex-col justify-end overflow-hidden ${isPreviewMode ? "pt-[112px]" : "pt-[76px]"} ${ownerMode ? "lg:pt-[88px]" : "lg:pt-0"} lg:min-h-[420px] xl:min-h-[440px]`}
      >
        {heroImageKirpilmis && heroIzinliMi ? (
          <>
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(20,125,255,0.16),_transparent_48%),linear-gradient(180deg,#0B1730_0%,#050B1A_52%,#050B1A_100%)]" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 vitrin-ambient-glow" />
          </>
        ) : (
          <>
            <div
              {...editableProps("kapakGorseli", ownerMode)}
              className={
                heroImageKirpilmis
                  ? "absolute inset-0 bg-cover bg-center"
                  : "absolute inset-0 bg-gradient-to-br from-[#0B1730] via-[#050B1A] to-[#112448]"
              }
              style={
                heroImageKirpilmis && !heroIzinliMi
                  ? { backgroundImage: `url(${heroImageKirpilmis})` }
                  : undefined
              }
            />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 vitrin-hero-scrim" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 vitrin-ambient-glow" />
          </>
        )}

        <div className="relative z-10 mx-auto grid w-full max-w-7xl gap-6 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-12 lg:items-end lg:gap-8 lg:px-8 lg:py-8">
          <div className={heroImageKirpilmis && heroIzinliMi ? "relative z-10 order-2 min-w-0 lg:order-1 lg:col-span-7" : "relative z-10 min-w-0 max-w-2xl lg:w-[min(720px,62vw)] lg:max-w-[720px]"}>
            {heroImageKirpilmis && heroIzinliMi ? (
              <div className="mb-4 lg:hidden">
                <div
                  {...editableProps("kapakGorseli", ownerMode)}
                  className="vitrin-kapak-gir relative aspect-[16/10] overflow-hidden rounded-2xl border border-white/10 bg-[#0B1730] shadow-2xl ring-1 ring-white/15"
                >
                  <Image
                    src={heroImageKirpilmis}
                    alt={storeName}
                    fill
                    priority
                    sizes="(max-width: 1023px) 100vw, 40vw"
                    className="object-cover object-center"
                  />
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-white/5" />
                </div>
              </div>
            ) : null}
            <div className={heroImageKirpilmis && heroIzinliMi ? "vitrin-glass rounded-3xl border border-white/10 p-5 shadow-[0_20px_60px_rgba(0,0,0,0.28)] sm:p-6 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-blur-0" : ""}>
{(uzmanlikEtiketi || showOpenBadge || isBusinessVerified || (ownerMode && !uzmanlikEtiketi)) && (
              <div className="mb-4 flex flex-wrap items-center gap-2.5">
                {uzmanlikEtiketi ? (
                  <div {...editableProps("heroRozet", ownerMode)} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-200/90 sm:text-xs">
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="vitrin-canli-nokta absolute inline-flex h-full w-full rounded-full bg-[#57B7FF]/70" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#57B7FF] shadow-[0_0_10px_rgba(87,183,255,0.9)]" />
                    </span>
                    <span>{uzmanlikEtiketi}</span>
                  </div>
                ) : ownerMode ? (
                  <span {...editableProps("heroRozet", ownerMode)} className="hidden" />
                ) : null}
                {showOpenBadge && (
                  <div
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wide backdrop-blur-md ${
                      isClosed
                        ? "border-red-500/25 bg-red-500/10 text-red-200"
                        : "border-emerald-500/25 bg-emerald-500/10 text-emerald-200"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isClosed
                          ? "bg-red-400 shadow-[0_0_10px_#EF4444]"
                          : "vitrin-pulse-dot bg-emerald-400 shadow-[0_0_10px_#22C55E]"
                      }`}
                    />
                    {isClosed ? "Şu an kapalı" : "Şu an açık"}
                  </div>
                )}
                {isBusinessVerified && (
                  <div
                    className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-200 backdrop-blur-md"
                    title="Google İşletme Profili ile sahiplik doğrulandı"
                    aria-label="Google İşletme Profili ile sahiplik doğrulandı"
                  >
                    <span aria-hidden="true">✓</span>
                    Doğrulanmış işletme
                  </div>
                )}
              </div>
            )}

            <div className="mb-3 flex items-center gap-3 sm:gap-4">
              {logoUrl ? (
                <div
                  {...editableProps("logo", ownerMode)}
                  className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-blue-500/20 bg-blue-500/10 sm:h-14 sm:w-14"
                >
                  <Image
                    src={logoUrl}
                    alt={storeName}
                    width={56}
                    height={56}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : ownerMode ? (
                <span {...editableProps("logo", ownerMode)} className="hidden" />
              ) : null}

              <div className="min-w-0">
                <h1
                  {...editableProps("isletmeAdi", ownerMode)}
                  className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[44px] lg:leading-[1.05]"
                >
                  {storeNameGorunen}
                </h1>
              </div>
            </div>

            {displayDescription && (
              <p
                {...editableProps("kisaTanitim", ownerMode)}
                className="mb-5 max-w-xl text-sm leading-7 text-slate-200/88 sm:text-[15px] sm:leading-7 lg:max-w-2xl lg:text-[15px] vitrin-fade-up vitrin-fade-up-2"
              >
                {displayDescription}
              </p>
            )}

            {/* Detay şeridi: hiçbir alan silinmedi, AĞIRLIĞI düştü.
                Eskiden bu satırlar başlıkla aynı puntodaydı ve altı ayrı
                bilgi eşit görünüyordu — göz hangisini okuyacağını
                bilmiyordu. Artık küçük, gri ve tek grup: kimlik önde,
                detay arkada. Kısa konum yukarı taşındı (kimlik satırına),
                burada yalnız TAM adres kaldı. */}
            {(displayAddress || displayEmail || workingHoursToday) && (
              <div style={camStil} className="vitrin-glass inline-flex w-fit max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-3 py-2 text-xs text-slate-400/90 sm:px-4">
                {displayAddress && (
                  <span {...editableProps("adres", ownerMode)} className="flex items-center gap-1.5">
                    <VitrinIkon ad="konum" className="h-3.5 w-3.5 shrink-0" /> {displayAddress}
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

            {(() => {
              const topBarWhatsappGorunur = !ownerMode && Boolean(whatsappUrl);
              const urunButonu = showProducts
                ? { anahtar: "urunler", href: "#urunler", etiket: "Ürünleri İncele", disKapi: false }
                : null;
              const yolButonu = mapsUrl ? { anahtar: "maps", href: mapsUrl, etiket: "Yol Tarifi", disKapi: true } : null;
              const telButonu = hasPhone ? { anahtar: "telefon", href: phoneUrl as string, etiket: "Ara", disKapi: false } : null;
              const whatsappButonu = whatsappUrl && !topBarWhatsappGorunur
                ? { anahtar: "whatsapp", href: whatsappUrl, etiket: "WhatsApp", disKapi: true }
                : null;
              const butonlar = [urunButonu, yolButonu, telButonu, whatsappButonu].filter(Boolean) as Array<{ anahtar: string; href: string; etiket: string; disKapi: boolean }>;
              if (butonlar.length === 0) return null;
              return (
                <div className="mt-5 flex flex-wrap items-center gap-2 vitrin-fade-up vitrin-fade-up-4">
                  <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex sm:flex-wrap">
                    {butonlar.map((buton) => {
                      const birincil = buton.anahtar === "urunler";
                      return (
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
                          className={
                            birincil
                              ? "vitrin-birincil-cta inline-flex w-full min-w-0 items-center justify-center gap-2 rounded-xl border border-[#57B7FF]/40 bg-[#147DFF] px-4 py-2.5 text-[13px] font-bold text-white shadow-[0_10px_30px_rgba(20,125,255,0.28)] sm:w-auto"
                              : "inline-flex w-full min-w-0 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-black/20 px-3 py-2.5 text-[13px] font-semibold text-slate-100 backdrop-blur-md transition sm:w-auto hover:border-white/25 hover:bg-white/10"
                          }
                        >
                          {buton.anahtar === "urunler" && (
                            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M5 12h14" />
                              <path d="m12 5 7 7-7 7" />
                            </svg>
                          )}
                          {buton.anahtar === "telefon" && (
                            <svg className="h-4 w-4 shrink-0 text-blue-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                            </svg>
                          )}
                          {buton.anahtar === "whatsapp" && (
                            <WhatsAppIcon size={16} className="shrink-0 text-[#25D366]" />
                          )}
                          {buton.anahtar === "maps" && <MapPinIcon size={16} />}
                          <span className="min-w-0 truncate">{buton.etiket}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
            </div>
          </div>
          {heroImageKirpilmis && heroIzinliMi ? (
            <div className="relative order-1 hidden min-w-0 lg:order-2 lg:col-span-5 lg:block">
              <div
                {...editableProps("kapakGorseli", ownerMode)}
                className="vitrin-kapak-gir relative w-full aspect-[4/3] overflow-hidden rounded-3xl border border-white/10 bg-[#0B1730] shadow-[0_24px_80px_rgba(0,0,0,0.42)] ring-1 ring-white/15"
              >
                <Image
                  src={heroImageKirpilmis}
                  alt={storeName}
                  fill
                  priority
                  sizes="(min-width: 1024px) 40vw, 100vw"
                  className="object-cover object-center"
                />
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/18 via-transparent to-white/5" />
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#050B1A]/35 to-transparent" />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* ===== PRODUCTS ===== */}
      {showProducts ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 pb-6 sm:pt-4 sm:pb-8" id="urunler" style={{ scrollMarginTop: "88px" }}>
          <h2 className="sr-only">
            Tüm Ürünler
          </h2>

          {!isServiceStore && markaRafi.length >= 2 ? (
            <Suspense fallback={null}>
              <MarkaRafiSeridi storeSlug={storeSlug} markaRafi={markaRafi} />
            </Suspense>
          ) : null}
          <Suspense fallback={<div className="h-64 flex items-center justify-center text-slate-400">Ürünler yükleniyor...</div>}>
            {catalog}
          </Suspense>
          {!isServiceStore && markaRafi.length > 0 && yerelIlceSlug ? (
            <YerelMarkaRehberiSeridi markaRafi={markaRafi} ilceSlug={yerelIlceSlug} ilceAdi={districtName} />
          ) : null}
        </section>
      ) : null}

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
                  sizes="(max-width: 767px) 100vw, 50vw"
                  className="object-cover"
                />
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
        </section>
      ) : null}

      {/* ===== GALLERY ===== */}
      {showGallery ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12" id="galeri" style={{ scrollMarginTop: "88px" }}>
          <div className="flex flex-wrap items-baseline justify-between mb-8 gap-4">
            <div>
              <h2
                className="text-[26px] sm:text-4xl lg:text-[30px] font-extrabold tracking-tight text-white"
              >
                Galeri
              </h2>
            </div>
            {showContact ? (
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
                  sizes="(max-width: 767px) 50vw, 25vw"
                  className="object-cover transition duration-500 hover:scale-105"
                />
                {item.title && (
                  <figcaption className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-[#050B1A]/90 to-transparent px-3 py-3 text-xs font-semibold text-white">
                    {item.title}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        </section>
      ) : null}

      {/* ===== ARTICLES ===== */}
      {showArticles ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12" id="blog" style={{ scrollMarginTop: "88px" }}>
          <div className="flex items-baseline justify-between mb-5 sm:mb-8">
            <div>
              <h2 className="text-[26px] sm:text-4xl lg:text-[30px] font-extrabold tracking-tight text-white">
                Yazılar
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
        </section>
      ) : null}

      {/* ===== FAQ ===== */}
      {showFaq ? (
        <section className="w-full lg:bg-[#16223D]/25" id="sss" style={{ scrollMarginTop: "88px" }}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-20">
            <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-8 items-start">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-400 mb-3">
                  SSS
                </p>
                <h2 className="text-[26px] sm:text-4xl lg:text-[30px] font-extrabold tracking-tight text-white mb-3">
                  Sıkça sorulan sorular
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  2 saat rafta ayırtma, stok durumu ve mağaza ziyareti hakkında merak edilenler.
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
          </div>
        </section>
      ) : null}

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
                    <p className="text-xs text-slate-300 leading-relaxed mt-0.5">
                      {displayAddress}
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

              {instagramUrl && (
                <div className="flex items-start gap-4 pb-4 border-b border-blue-500/10">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-blue-500/15 flex items-center justify-center text-lg shrink-0"><InstagramIcon size={20} className="text-pink-400" /></div>
                  <div
                    {...editableProps("instagram", ownerMode)}
                  >
                    <h4 className="text-sm font-bold text-white">Instagram</h4>
                    <a href={instagramUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-blue-400 hover:text-blue-300">
                      {instagramKullaniciAdi}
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
      </div>
      ) : null}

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
            <div className="w-11 h-11 rounded-xl bg-[#147DFF] flex items-center justify-center text-white shadow-lg shadow-[#147DFF]/25">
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
                  <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 bg-[#050B1A] border border-blue-500/30 text-blue-400 text-[11px] font-bold px-4 py-1 rounded-full whitespace-nowrap shadow-lg">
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
                14 gün kartsız dene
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
      <footer className="border-t border-blue-500/15 pt-10 pb-40 md:pb-14 text-center">
        <Link href="/" className="mb-2 inline-block text-xl font-extrabold tracking-widest bg-gradient-to-r from-blue-500 to-blue-400 bg-clip-text text-transparent">
          VIXREX
        </Link>
        <p className="text-xs text-slate-400">Bu vitrin Vixrex ile oluşturuldu · Ürün fiyat, stok ve satış bilgileri ilgili bağımsız işletmeye aittir; markalar kendi hak sahiplerinindir.</p>
        <a
          href={`/telif-bildirimi?hedef=${encodeURIComponent(publicUrl)}`}
          className="mt-3 inline-flex min-h-9 items-center justify-center rounded-xl border border-blue-500/20 bg-slate-900/60 px-4 py-1.5 text-[11px] font-bold text-slate-300 transition hover:border-blue-400/50 hover:text-white"
        >
          Marka ve Hak Sahibi Bildirimi →
        </a>
      </footer>
    </div>
  );
}

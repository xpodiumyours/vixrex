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
import { Suspense, type ReactNode, useEffect, useRef, useState } from "react";
import VitrinGorunumSecici from "@/components/owner/VitrinGorunumSecici";
import {
  acikKapaliRozetiHesapla,
  normalizeProductCardSize,
  normalizeVitrinTemplate,
  type ProductCardSize,
  type VitrinTemplateId,
} from "@/lib/vitrinGorunumSablonu";
import { useVitrinGorunum } from "@/components/vitrin/VitrinGorunumProvider";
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
import { heroActions } from "@/lib/vitrinHeroActions";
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
  openStateSource?: string | null;
  logoUrl: string | null;
  heroImage: string;
  vitrinTemplate?: VitrinTemplateId | string | null;
  productCardSize?: ProductCardSize | string | null;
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
  status,
  isClosed,
  openStateSource,
  logoUrl,
  heroImage,
  vitrinTemplate,
  productCardSize,
  heroBadge,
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
  const gorunumContext = useVitrinGorunum();
  const [yerelTemplate, setYerelTemplate] = useState(() =>
    normalizeVitrinTemplate(vitrinTemplate),
  );
  const [oncekiVitrinTemplate, setOncekiVitrinTemplate] = useState(vitrinTemplate);
  if (oncekiVitrinTemplate !== vitrinTemplate) {
    setOncekiVitrinTemplate(vitrinTemplate);
    setYerelTemplate(normalizeVitrinTemplate(vitrinTemplate));
  }
  const [yerelHeroImage, setYerelHeroImage] = useState(() => String(heroImage || ""));
  const [oncekiHeroImage, setOncekiHeroImage] = useState(heroImage);
  if (oncekiHeroImage !== heroImage) {
    setOncekiHeroImage(heroImage);
    setYerelHeroImage(String(heroImage || ""));
  }
  const canliTemplate = gorunumContext?.vitrinTemplate ?? yerelTemplate;
  const canliHeroImage = gorunumContext?.heroImage ?? yerelHeroImage;
  const [heroGorunur, setHeroGorunur] = useState(true);
  const ustBolumRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const node = ustBolumRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const gozlemci = new IntersectionObserver(
      (kayitlar) => {
        const ilk = kayitlar[0];
        if (ilk) setHeroGorunur(ilk.isIntersecting);
      },
      { threshold: 0.12, rootMargin: "-60px 0px 0px 0px" },
    );
    gozlemci.observe(node);
    return () => gozlemci.disconnect();
  }, []);
  const navSeffaf = !ownerMode && heroGorunur;

  const displayAddress = normalizeAddressDisplay(address);
  const displayDescription = literalKacislariMetneDonustur(String(description || ""))
    .replace(/\s+/g, " ")
    .trim();
  const yerelIlceSlug = districtName?.trim() ? turkceSeoSlug(districtName) : "";
  const heroRozetMetni = String(heroBadge || "").trim();
  const ilceDegeri = String(districtName || "").trim();
  const heroRozetTekrar =
    Boolean(heroRozetMetni) &&
    ilceDegeri.length >= 2 &&
    heroRozetMetni.toLocaleLowerCase("tr-TR").includes(
      ilceDegeri.toLocaleLowerCase("tr-TR"),
    );
  const heroRozetGoster = Boolean(heroRozetMetni) && !heroRozetTekrar;
  const heroRozetGorun = Boolean(heroRozetMetni) && (ownerMode || heroRozetGoster);
  const kategoriMetni = String(kategori || "").trim();
  const businessTypeMetni = String(businessType || "").trim();
  const kategoriNorm = kategoriMetni.toLocaleLowerCase("tr-TR");
  const businessTypeNorm = businessTypeMetni.toLocaleLowerCase("tr-TR");
  const kickerSatiri = (() => {
    if (kategoriMetni && businessTypeMetni) {
      if (kategoriNorm === businessTypeNorm) return businessTypeMetni;
      if (businessTypeNorm.includes(kategoriNorm)) return businessTypeMetni;
      if (kategoriNorm.includes(businessTypeNorm)) return kategoriMetni;
      return `${kategoriMetni} · ${businessTypeMetni}`;
    }
    return kategoriMetni || businessTypeMetni;
  })();
  const konumParcalari = displayAddress
    ? [displayAddress]
    : [neighborhoodName?.trim(), districtName?.trim(), provinceName?.trim()]
        .filter((parca): parca is string => Boolean(parca))
        .filter((parca, index, liste) => liste.indexOf(parca) === index);
  const konumSatiri = konumParcalari.length > 0 ? konumParcalari.join(", ") : null;
  const acikKapaliRozeti = acikKapaliRozetiHesapla({
    status,
    openStateSource,
    workingHoursToday,
    isClosed,
  });
  const showOpenBadge = acikKapaliRozeti.goster;
  const rozetKapaliMi = acikKapaliRozeti.kapali;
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
  const heroImageKirpilmis = String(canliHeroImage || "").trim();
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

  const heroButonlari = heroActions(profile, {
    phoneUrl: phoneUrl ?? null,
    whatsappNumarasi: whatsappUrl?.match(/wa\.me\/([0-9]+)/)?.[1] ?? null,
    mapsUrl: mapsUrl ?? null,
  });

  function kapakDiv(sinif: string, overlay?: ReactNode) {
    return (
      <div
        {...editableProps("kapakGorseli", ownerMode)}
        className={
          heroImageKirpilmis
            ? sinif
            : `${sinif} bg-gradient-to-br from-[#050B1A] via-[#0D1F40] to-[#050B1A]`
        }
        style={
          heroImageKirpilmis && !heroIzinliMi
            ? { backgroundImage: `url(${heroImageKirpilmis})` }
            : undefined
        }
      >
        {heroImageKirpilmis && heroIzinliMi ? (
          <Image
            src={heroImageKirpilmis}
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
        ) : null}
        {overlay}
      </div>
    );
  }

  function heroMetni(merkez: boolean, kompakt: "mobil" | "tam" | false = false) {
    return (
      <div
        className={
          merkez
            ? "mx-auto flex w-full max-w-3xl flex-col items-center text-center"
            : "w-full max-w-2xl"
        }
      >
        {(ownerMode || showOpenBadge || isBusinessVerified || heroRozetGoster) && (
          <div className={`${kompakt === "tam" ? "mb-2" : kompakt === "mobil" ? "mb-2 lg:mb-3" : "mb-3"} flex flex-wrap items-center gap-2 ${merkez ? "justify-center" : ""}`}>
            {heroRozetGorun ? (
              <div
                {...editableProps("heroRozet", ownerMode)}
                className="inline-flex items-center gap-2 bg-blue-500/12 border border-blue-500/25 text-blue-400 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
              >
                <span className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_10px_#3B82F6]" />
                {heroRozetMetni}
              </div>
            ) : ownerMode ? (
              <div {...editableProps("heroRozet", ownerMode)} aria-hidden="true" className="min-h-[28px] min-w-[44px]" />
            ) : null}
            {showOpenBadge && (
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                  rozetKapaliMi
                    ? "bg-red-500/10 border border-red-500/25 text-red-300"
                    : "bg-green-500/10 border border-green-500/25 text-green-300"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${rozetKapaliMi ? "bg-red-500" : "bg-green-500"}`}
                />
                {rozetKapaliMi ? "Şu an kapalı" : "Şu an açık"}
              </div>
            )}
            {isBusinessVerified && (
              <div
                className="inline-flex items-center gap-2 rounded-full border border-green-500/30 bg-green-500/10 px-3.5 py-1 text-xs font-bold text-green-300"
                title="Google İşletme Profili ile sahiplik doğrulandı"
                aria-label="Google İşletme Profili ile sahiplik doğrulandı"
              >
                <span aria-hidden="true">✓</span>
                Doğrulanmış işletme
              </div>
            )}
          </div>
        )}

        <div className={`flex items-center gap-3 sm:gap-4 ${kompakt === "tam" ? "mb-1.5" : kompakt === "mobil" ? "mb-1.5 lg:mb-2" : "mb-2"} ${merkez ? "flex-col justify-center" : ""}`}>
          {logoUrl ? (
            <div
              {...editableProps("logo", ownerMode)}
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border border-blue-500/20 bg-blue-500/10 flex items-center justify-center shrink-0"
            >
              <Image
                src={logoUrl}
                alt={storeName}
                width={56}
                height={56}
                className="w-full h-full object-cover"
              />
            </div>
          ) : ownerMode ? (
            <div
              {...editableProps("logo", ownerMode)}
              aria-hidden="true"
              className="min-h-[44px] min-w-[44px] shrink-0"
            />
          ) : null}

          <div className={`min-w-0 ${merkez ? "w-full" : ""}`}>
            <h1
              {...editableProps("isletmeAdi", ownerMode)}
              className="text-3xl sm:text-5xl lg:text-[40px] lg:leading-[1.05] font-extrabold tracking-tight bg-gradient-to-r from-white to-blue-200 bg-clip-text text-transparent"
            >
              {storeName.toLocaleUpperCase("tr-TR")}
            </h1>
            {kickerSatiri && (
              <p className={`${kompakt ? "mt-0.5" : "mt-1"} text-[11px] sm:text-xs font-bold uppercase tracking-widest text-blue-400/90`}>
                {kickerSatiri}
              </p>
            )}
          </div>
        </div>

        {displayDescription && (
          <p
            {...editableProps("kisaTanitim", ownerMode)}
            className={`text-slate-300 text-sm sm:text-base lg:text-[15px] ${kompakt === "tam" ? "mb-2.5" : kompakt === "mobil" ? "mb-2.5 lg:mb-4" : "mb-4"} leading-relaxed ${merkez ? "mx-auto max-w-2xl" : "max-w-xl lg:max-w-2xl"}`}
          >
            {displayDescription}
          </p>
        )}

        {(konumSatiri || workingHoursToday) && (
          <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 ${merkez ? "justify-center" : ""}`}>
            {konumSatiri && (
              <span {...editableProps("adres", ownerMode)} className="flex items-center gap-1.5">
                <VitrinIkon ad="konum" className="h-3.5 w-3.5 shrink-0" /> {konumSatiri}
              </span>
            )}
            {workingHoursToday && (
              <span className="flex items-center gap-1.5">
                <VitrinIkon ad="saat" className="h-3.5 w-3.5 shrink-0" /> {workingHoursToday}
              </span>
            )}
          </p>
        )}

        {heroButonlari.length > 0 && (
          <div className={`${kompakt === "tam" ? "mt-3" : kompakt === "mobil" ? "mt-3 lg:mt-4" : "mt-4"} flex flex-wrap items-center gap-2 ${merkez ? "justify-center" : ""}`}>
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
                  className="inline-flex min-h-[44px] w-full min-w-0 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-black/20 px-3 py-1.5 text-[13px] font-semibold text-slate-100 transition-colors sm:w-auto hover:border-white/25 hover:bg-white/10"
                >
                  {buton.anahtar === "telefon" && (
                    <svg className="h-4 w-4 shrink-0 text-blue-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                    </svg>
                  )}
                  {buton.anahtar === "whatsapp" && (
                    <WhatsAppIcon size={16} className="shrink-0 text-[#25D366]" />
                  )}
                  {buton.anahtar === "maps" && <MapPinIcon size={16} />}
                  <span className="min-w-0 truncate">{buton.etiket}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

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
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
          <span className="truncate">
            {isPublished
              ? "Taslak önizleme — müşteriler yayındaki hâli görüyor, buradaki değişiklikler henüz yayınlanmadı."
              : "Taslak önizleme — bu vitrin henüz yayında değil, müşteriler göremez."}
          </span>
        </div>
      )}
      {/* ===== NAVBAR ===== */}
      <nav
        style={{ borderTop: 0, borderLeft: 0, borderRight: 0, ...(navSeffaf ? {} : camStil) }}
        className={`fixed left-0 right-0 z-50 h-[68px] px-5 sm:px-8 flex items-center justify-between transition-all duration-300 translate-y-0 opacity-100 ${
          navSeffaf
            ? "bg-transparent border-transparent backdrop-blur-none shadow-none pointer-events-none"
            : "vitrin-glass"
        } ${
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
        {!heroGorunur ? (
          <a
            href="#ust-bolum"
            aria-label="Sayfanın başına dön"
            data-ust-bar-kompakt="true"
            className="flex min-w-0 items-center gap-2.5"
          >
            <span className="truncate text-[17px] font-extrabold leading-none tracking-tight text-white">
              {storeName}
            </span>
          </a>
        ) : (
          <span aria-hidden="true" className="min-w-0" />
        )}


        <div className="ml-3 flex shrink-0 items-center gap-2">
          <Link
            href="/"
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold tracking-tight text-[#F7FBFF] transition hover:border-[#147DFF] ${
              navSeffaf
                ? "pointer-events-auto border-white/10 bg-[#050B1A]/65 backdrop-blur-sm shadow-[0_8px_20px_rgba(0,0,0,0.22)]"
                : "border-[#294D88]/55 bg-[#0B1730]/80"
            }`}
          >
            <VixrexAvatar size={20} decorative />
            <span>Vixrex</span>
          </Link>
          {!ownerMode && !heroGorunur && whatsappUrl && (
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

      {ownerMode ? (
        <div className={`mx-auto mb-3 w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${isPreviewMode ? "pt-[108px]" : "pt-[80px]"} lg:pt-[144px]`}>
          <VitrinGorunumSecici
            slug={storeSlug}
            kategori={kategori}
            businessType={businessType}
            categoryKey={profile.id}
            vitrinTemplate={canliTemplate}
            productCardSize={normalizeProductCardSize(productCardSize)}
            heroImage={canliHeroImage}
            compact={true}
            onGorunumDegisti={(detail) => {
              if (!gorunumContext) {
                setYerelTemplate(detail.vitrinTemplate);
                setYerelHeroImage(detail.heroImage);
              }
            }}
          />
        </div>
      ) : null}
      <section
        ref={ustBolumRef}
        id="ust-bolum"
        data-vitrin-template={canliTemplate}
        className={`relative w-full overflow-hidden bg-[#050B1A] ${
          ownerMode
            ? "lg:pt-0"
            : isPreviewMode
              ? canliTemplate === "3"
                ? "pt-[96px] lg:pt-[112px]"
                : canliTemplate === "4"
                  ? "pt-8 lg:pt-8"
                  : canliTemplate === "1"
                    ? "pt-8 lg:pt-[84px]"
                    : "pt-8 lg:pt-[84px]"
              : canliTemplate === "3"
                ? "pt-[96px] lg:pt-[112px]"
                : canliTemplate === "4"
                  ? "pt-0 mt-0"
                  : canliTemplate === "1"
                    ? "pt-0 mt-0 lg:pt-[84px]"
                    : "pt-3 lg:pt-[84px]"
        } ${canliTemplate === "3" ? "flex min-h-[420px] flex-col justify-end lg:min-h-[480px]" : ""}`}
      >
        {canliTemplate === "1" ? (
          <div className="grid lg:grid-cols-2 lg:items-center lg:gap-6 lg:px-8 lg:py-8">
            {kapakDiv(
              ownerMode
                ? "relative order-1 aspect-[16/10] w-full overflow-hidden lg:order-2 lg:rounded-2xl"
                : "relative order-1 h-[200px] w-full overflow-hidden sm:h-[240px] lg:order-2 lg:aspect-[16/10] lg:h-auto lg:rounded-2xl",
              <>
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[20%] bg-gradient-to-t from-[#050B1A]/80 to-transparent lg:hidden" />
              </>,
            )}
            <div className={ownerMode ? "order-2 px-4 py-6 sm:px-6 lg:order-1 lg:px-0 lg:py-0" : "order-2 px-4 pt-2.5 pb-3.5 sm:px-6 lg:order-1 lg:px-0 lg:py-0"}>
              <span aria-hidden="true" className={`block h-[3px] w-12 bg-[#147DFF] ${ownerMode ? "mb-3" : "mb-2 lg:mb-3"}`} />
              {heroMetni(false, ownerMode ? false : "mobil")}
            </div>
          </div>
        ) : canliTemplate === "2" ? (
          <div className={ownerMode ? "mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10" : "mx-auto w-full max-w-6xl px-4 pt-0 pb-3.5 sm:px-6 lg:px-8 lg:py-10"}>
            {kapakDiv(ownerMode ? "relative aspect-[16/9] w-full overflow-hidden rounded-2xl" : "relative h-[185px] w-full overflow-hidden rounded-2xl lg:aspect-[16/9] lg:h-auto")}
            <div className={ownerMode ? "pt-6" : "pt-3 lg:pt-6"}>{heroMetni(true, ownerMode ? false : "mobil")}</div>
          </div>
        ) : canliTemplate === "3" ? (
          <>
            {kapakDiv(
              "absolute inset-0 overflow-hidden",
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-[#050B1A] via-[rgba(5,11,26,0.88)] to-transparent" />,
            )}
            <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
              {heroMetni(false)}
            </div>
          </>
        ) : canliTemplate === "4" ? (
          <div className="w-full">
            {kapakDiv(ownerMode ? "relative h-[185px] w-full overflow-hidden lg:h-[250px]" : "relative h-[156px] w-full overflow-hidden lg:h-[230px]")}
            <div className={ownerMode ? "mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:px-8" : "mx-auto w-full max-w-7xl px-4 pt-3 pb-3.5 sm:px-6 lg:px-8"}>
              {heroMetni(false, ownerMode ? false : "tam")}
            </div>
          </div>
        ) : (
          <div className={ownerMode ? "mx-auto grid w-full max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:px-8 lg:py-10" : "mx-auto grid w-full max-w-7xl gap-4 px-4 pt-0 pb-3.5 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-6 lg:px-8 lg:py-10"}>
            {kapakDiv(ownerMode ? "relative aspect-[4/3] max-h-[250px] w-full overflow-hidden rounded-2xl lg:aspect-auto lg:max-h-none lg:min-h-[380px]" : "relative h-[195px] w-full overflow-hidden rounded-2xl lg:aspect-auto lg:h-auto lg:max-h-none lg:min-h-[380px]")}
            <div>{heroMetni(false, ownerMode ? false : "mobil")}</div>
          </div>
        )}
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
                  className="object-cover transition-colors"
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
                  <WhatsAppIcon size={24} className="text-[#22C55E] transition-colors" />
                  <span className="text-xs font-bold text-slate-300 group-hover:text-white">WhatsApp</span>
                </a>
                <a href={instagramUrl || "#"} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-slate-800/60 border border-pink-500/30 hover:border-pink-500/60 hover:shadow-[0_8px_24px_rgba(236,72,153,0.15)] transition group">
                  <InstagramIcon size={24} className="text-[#EC4899] transition-colors" />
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

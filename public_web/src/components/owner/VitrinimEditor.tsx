"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { OnayIkonu, StorefrontIkonu } from "@/components/site/icons";
import { useAppShell } from "@/components/app/AppShellContext";
import { taslakClientId, useCanliVitrinSenkron } from "@/lib/canliVitrinSenkron";
import { sahipFetch } from "@/lib/sahipIstegi";
import { VitrinPaylasimKarti } from "@/components/owner/VitrinPaylasimKarti";
import { OwnerDashboardMetrics } from "@/components/owner/OwnerDashboardMetrics";
import { FIELD_BY_KEY, SYSTEM_FIELD_BY_KEY } from "@/lib/vitrinFieldSchema";
import { safeParseJson } from "@/lib/products";
import { gpsAdresiniCoz } from "@/lib/konumCozumleme";
import { getDistrictsForProvince, turkeyProvinces } from "@/lib/turkeyCities";
import type { OwnerProduct, OwnerProductCategory } from "./OwnerProductManager";
import { AboutEditor } from "@/app/v/[slug]/components/AboutEditor";
import { FaqEditor } from "@/app/v/[slug]/components/FaqEditor";
import { GalleryEditor } from "@/app/v/[slug]/components/GalleryEditor";
import VitrinGorunumSecici from "@/components/owner/VitrinGorunumSecici";
import {
  readStoreAppearance,
  type ProductCardSize,
  type VitrinTemplateId,
} from "@/lib/vitrinGorunumSablonu";

type Draft = Record<string, unknown>;

interface Props {
  store: {
    slug: string;
    name: string;
    is_published: boolean;
    products: OwnerProduct[];
    product_categories: OwnerProductCategory[];
  };
  initialDraft: Draft;
  onRefresh: () => Promise<void>;
  isCreationMode?: boolean;
  onCreate?: (draft: Draft, coverFile?: File | null) => Promise<void>;
}

function alanEtiketi(field: { key: string; label?: string }): string {
  return field.label ?? FIELD_BY_KEY.get(field.key)?.etiket ?? field.key;
}

type FieldSpec = {
  key: string;
  /** Şemada karşılığı olmayan alanlar için elle etiket. Şemadaki alanlar
   *  etiketini `vitrinFieldSchema`'dan alır — iki istemci aynı ismi görsün. */
  label?: string;
  placeholder?: string;
  kind?: "text" | "textarea" | "url" | "email" | "tel" | "select" | "hidden";
  required?: boolean;
  options?: readonly string[];
};

const SECTIONS: Array<{ title: string; required?: boolean; fields: FieldSpec[] }> = [
  {
    title: "Kimlik",
    required: true,
    fields: [
      { key: "isletmeAdi", placeholder: "Örn: Aymira Butik", required: true },
      { key: "kisaTanitim", placeholder: "Bugün vitrinde ne var? Kısa bir tanıtım yaz.", kind: "textarea" },
      { key: "heroRozet", placeholder: "Örn: Atölye / Mağaza" },
      { key: "logo", placeholder: "Logo görsel bağlantısı", kind: "url" },
    ],
  },
  {
    title: "İletişim",
    required: true,
    fields: [
      { key: "whatsapp", placeholder: "05xx xxx xx xx", kind: "tel", required: true },
      { key: "telefon", placeholder: "05xx xxx xx xx", kind: "tel" },
      { key: "eposta", placeholder: "iletisim@isletme.com", kind: "email" },
      { key: "instagram", placeholder: "kullaniciadi" },
    ],
  },
  {
    title: "Konum ve saatler",
    required: true,
    fields: [
      { key: "adres", placeholder: "Mahalle, cadde, bina no", kind: "textarea", required: true },
      { key: "il", kind: "select", required: true, options: turkeyProvinces.map((il) => il.name) },
      { key: "ilce", kind: "select", required: true },
      { key: "mahalle", placeholder: "Örn: Caddebostan" },
      { key: "calismaSaatleri", placeholder: "Pzt–Cmt 09.00–19.00", kind: "textarea" },
    ],
  },
  {
    title: "Görseller",
    fields: [
      { key: "kapakGorseli", placeholder: "Görsel bağlantısı", kind: "url", required: true },
    ],
  },
  {
    title: "İçerik ve SEO",
    fields: [
      { key: "hakkindaUstBaslik", placeholder: "Örn: Biz kimiz" },
      { key: "hakkindaBaslik", placeholder: "Örn: Kadıköy'ün 12 yıllık servisi" },
      { key: "hakkindaMetin", kind: "textarea", placeholder: "İşletmenizin hikâyesini anlatın" },
      { key: "hakkindaGorsel", kind: "url", placeholder: "Görsel bağlantısı" },
      { key: "haritaLinki", kind: "url", placeholder: "https://" },
    ],
  },
];

function valueFor(draft: Draft, key: string): string {
  const column = (FIELD_BY_KEY.get(key) ?? SYSTEM_FIELD_BY_KEY.get(key))?.kolon ?? key;
  const value = draft[column] ?? draft[key];
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function filled(value: unknown): boolean {
  if (typeof value === "boolean") return true;
  if (Array.isArray(value)) return value.length > 0;
  return typeof value === "string" ? value.trim().length > 0 : Boolean(value);
}

function taslaktanGorunumOku(taslak: Draft) {
  return readStoreAppearance({
    vitrin_template: taslak.vitrin_template ?? taslak.vitrinSablonu,
    product_card_size: taslak.product_card_size ?? taslak.urunKartiBoyutu,
    section_visibility: taslak.section_visibility,
  });
}

export function VitrinimEditor({ store, initialDraft, onRefresh, isCreationMode = false, onCreate }: Props) {
  const router = useRouter();
  const { refreshShellStatus } = useAppShell();
  useCanliVitrinSenkron(
    store.slug,
    !isCreationMode && Boolean(store.slug) && store.slug !== "taslak",
    true,
    () => { void onRefresh(); }
  );
  const [draft, setDraft] = useState<Draft>({ name: store.name, ...initialDraft });
  const [openSection, setOpenSection] = useState(0);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [creationCoverFile, setCreationCoverFile] = useState<File | null>(null);
  const [creationCoverPreview, setCreationCoverPreview] = useState("");
  const [locating, setLocating] = useState(false);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(() =>
    initialDraft.privacy_notice_acknowledged === true || initialDraft.aydinlatma_onay === true);
  const [termsAccepted, setTermsAccepted] = useState(() =>
    initialDraft.terms_accepted === true || initialDraft.sartlar_onay === true);
  const [publicationConsent, setPublicationConsent] = useState(() =>
    initialDraft.publication_consent_accepted === true || initialDraft.acik_riza_onay === true);
  const [legalAccepted, setLegalAccepted] = useState(() => Boolean(
    initialDraft.privacy_notice_acknowledged === true &&
    initialDraft.terms_accepted === true
  ));
  const explicitDeclarationsReady = privacyAcknowledged && termsAccepted;
  const legalReady = isCreationMode ? explicitDeclarationsReady : legalAccepted;
  const [message, setMessage] = useState("");
  const [vitrinYenileniyor, setVitrinYenileniyor] = useState(false);
  const vitrinYenilemeKilidiRef = useRef(false);
  const [activeEditor, setActiveEditor] = useState<"about" | "faq" | "gallery" | null>(null);
  const baslangicGorunumu = taslaktanGorunumOku(initialDraft);
  const [canliSablon, setCanliSablon] = useState<VitrinTemplateId>(baslangicGorunumu.vitrinTemplate);
  const [canliKartBoyutu, setCanliKartBoyutu] = useState<ProductCardSize>(baslangicGorunumu.productCardSize);
  const draftRef = useRef<Draft>({ name: store.name, ...initialDraft });
  const sonSunucuTaslagiRef = useRef<Draft>({ name: store.name, ...initialDraft });
  const oncekiInitialDraftRef = useRef(initialDraft);
  const oncekiStoreNameRef = useRef(store.name);
  const oncekiGorunumAlanlariRef = useRef({
    vitrinSablonu: initialDraft.vitrinSablonu,
    urunKartiBoyutu: initialDraft.urunKartiBoyutu,
    vitrinTemplate: initialDraft.vitrin_template,
    productCardSize: initialDraft.product_card_size,
    sectionVisibility: initialDraft.section_visibility,
  });
  const bekleyenKayitlarRef = useRef<Set<Promise<boolean>>>(new Set());
  const istemciKimligiRef = useRef<string | null>(null);

  function aktifIstemciKimligi(): string | null {
    if (!istemciKimligiRef.current && typeof taslakClientId === "function") {
      istemciKimligiRef.current = taslakClientId();
    }
    return istemciKimligiRef.current;
  }

  useEffect(() => {
    const onceki = oncekiGorunumAlanlariRef.current;
    if (
      onceki.vitrinSablonu === initialDraft.vitrinSablonu &&
      onceki.urunKartiBoyutu === initialDraft.urunKartiBoyutu &&
      onceki.vitrinTemplate === initialDraft.vitrin_template &&
      onceki.productCardSize === initialDraft.product_card_size &&
      onceki.sectionVisibility === initialDraft.section_visibility
    ) {
      return;
    }
    oncekiGorunumAlanlariRef.current = {
      vitrinSablonu: initialDraft.vitrinSablonu,
      urunKartiBoyutu: initialDraft.urunKartiBoyutu,
      vitrinTemplate: initialDraft.vitrin_template,
      productCardSize: initialDraft.product_card_size,
      sectionVisibility: initialDraft.section_visibility,
    };
    let active = true;
    async function syncGorunum() {
      await Promise.resolve();
      if (!active) return;
      const guncelGorunum = taslaktanGorunumOku(initialDraft);
      setCanliSablon(guncelGorunum.vitrinTemplate);
      setCanliKartBoyutu(guncelGorunum.productCardSize);
    }
    void syncGorunum();
    return () => { active = false; };
  }, [
    initialDraft,
    initialDraft.vitrinSablonu,
    initialDraft.urunKartiBoyutu,
    initialDraft.vitrin_template,
    initialDraft.product_card_size,
    initialDraft.section_visibility,
  ]);

  useEffect(() => {
    if (oncekiInitialDraftRef.current === initialDraft && oncekiStoreNameRef.current === store.name) {
      return;
    }
    oncekiInitialDraftRef.current = initialDraft;
    oncekiStoreNameRef.current = store.name;
    let active = true;
    async function syncDraft() {
      await Promise.resolve();
      if (!active) return;
      const gelen: Draft = { name: store.name, ...initialDraft };
      const birlesik: Draft = { ...gelen };
      for (const field of SECTIONS.flatMap((s) => s.fields)) {
        const column = (FIELD_BY_KEY.get(field.key) ?? SYSTEM_FIELD_BY_KEY.get(field.key))?.kolon ?? field.key;
        const yerel = valueFor(draftRef.current, field.key);
        const sunucu = valueFor(sonSunucuTaslagiRef.current, field.key);
        if (yerel !== sunucu) {
          birlesik[column] = draftRef.current[column] ?? yerel;
        }
      }
      draftRef.current = birlesik;
      sonSunucuTaslagiRef.current = gelen;
      setDraft(birlesik);
    }
    void syncDraft();
    return () => { active = false; };
  }, [initialDraft, store.name]);

  useEffect(() => {
    return () => {
      if (creationCoverPreview) URL.revokeObjectURL(creationCoverPreview);
    };
  }, [creationCoverPreview]);

  const setupModu = isCreationMode || !store.is_published;
  const sections = useMemo(() => {
    if (!setupModu) return SECTIONS;
    return SECTIONS
      .map((section) => ({
        ...section,
        fields: section.fields.filter((field) => field.required === true),
      }))
      .filter((section) => section.fields.length > 0);
  }, [setupModu]);

  const progress = useMemo(() => {
    const count = (keys: string[]) => keys.filter((key) => {
      const column = (FIELD_BY_KEY.get(key) ?? SYSTEM_FIELD_BY_KEY.get(key))?.kolon ?? key;
      return filled(draft[column] ?? draft[key]);
    }).length;
    const counts = setupModu
      ? sections.map((section) => ({
          done: count(section.fields.map((field) => field.key)),
          total: section.fields.length,
        }))
      : [
          { done: count(["isletmeAdi", "kisaTanitim", "heroRozet", "logo"]), total: 4 },
          { done: count(["whatsapp", "telefon", "eposta", "instagram"]), total: 4 },
          { done: count(["adres", "il", "ilce", "mahalle", "calismaSaatleri"]), total: 5 },
          { done: count(["kapakGorseli", "gallery_items"]), total: 2 },
          {
            done:
              count(["hakkindaUstBaslik", "hakkindaBaslik", "hakkindaMetin", "hakkindaGorsel", "faq_items", "haritaLinki"])
              + (store.products?.length ? 1 : 0),
            total: 7,
          },
        ];
    const done = counts.reduce((sum, item) => sum + item.done, 0);
    const total = counts.reduce((sum, item) => sum + item.total, 0);
    return { counts, done, total, percent: total ? Math.round((done / total) * 100) : 0 };
  }, [draft, store.products, setupModu, sections]);

  // Zorunlu alan adları da şemadan gelir: iki istemci aynı ismi söylesin.
  const missing = ["isletmeAdi", "kapakGorseli", "whatsapp", "adres", "il", "ilce"]
    .filter((key) => !filled(valueFor(draft, key)))
    .map((key) => alanEtiketi({ key }));

  function updateLocal(key: string, value: string) {
    const column = (FIELD_BY_KEY.get(key) ?? SYSTEM_FIELD_BY_KEY.get(key))?.kolon ?? key;
    draftRef.current = { ...draftRef.current, [column]: value };
    setDraft((current) => ({ ...current, [column]: value }));
  }

  function kayitTakipEt(islem: Promise<boolean>): Promise<boolean> {
    bekleyenKayitlarRef.current.add(islem);
    void islem.finally(() => {
      bekleyenKayitlarRef.current.delete(islem);
    });
    return islem;
  }

  function save(key: string, deger?: string): Promise<boolean> {
    if (isCreationMode) {
      setMessage("Taslak güncellendi — yayınlayınca kaydedilecek.");
      return Promise.resolve(true);
    }
    const column = (FIELD_BY_KEY.get(key) ?? SYSTEM_FIELD_BY_KEY.get(key))?.kolon ?? key;
    const gonderilecekDeger = deger !== undefined ? deger : valueFor(draftRef.current, key);
    const istek = (async (): Promise<boolean> => {
      setSavingKey(key);
      setMessage("");
      try {
        const response = await fetch("/api/owner-draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: store.slug,
            anahtar: key,
            deger: gonderilecekDeger || null,
            clientId: aktifIstemciKimligi(),
          }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body?.hata ?? "Kaydedilemedi.");
        sonSunucuTaslagiRef.current = { ...sonSunucuTaslagiRef.current, [column]: gonderilecekDeger };
        setMessage("Değişiklik kaydedildi.");
        return true;
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Değişiklik kaydedilemedi.");
        return false;
      } finally {
        setSavingKey((aktif) => (aktif === key ? null : aktif));
      }
    })();
    return kayitTakipEt(istek);
  }

  async function bekleyenTaslaklariSenkronizeEt(): Promise<boolean> {
    if (isCreationMode) return true;
    while (bekleyenKayitlarRef.current.size > 0) {
      await Promise.allSettled([...bekleyenKayitlarRef.current]);
    }
    const alanlar = SECTIONS.flatMap((section) => section.fields).filter((field) => field.kind !== "hidden");
    for (const field of alanlar) {
      const guncelDeger = valueFor(draftRef.current, field.key);
      const sunucuDeger = valueFor(sonSunucuTaslagiRef.current, field.key);
      if (guncelDeger !== sunucuDeger) {
        const kaydedildi = await save(field.key, guncelDeger);
        if (!kaydedildi) return false;
      }
    }
    return true;
  }

  async function publish() {
    if (isCreationMode && onCreate) {
      setPublishing(true);
      setMessage("");
      try {
        // Vitrin daha oluşmadı: onay sunucuya ayrı bir çağrıyla yazılamaz,
        // ama onay ALINMIŞTIR ve create-store'a legal_consent olarak gider —
        // orada aktif belge sürüm/hash'i sunucuda damgalanır.
        await onCreate(
          explicitDeclarationsReady
            ? { ...draft, legal_consent: true,
                privacy_notice_acknowledged: true, terms_accepted: true,
                publication_consent_accepted: publicationConsent }
            : draft,
          creationCoverFile,
        );
        refreshShellStatus();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Vitrin oluşturulamadı.");
      } finally {
        setPublishing(false);
      }
      return;
    }
    setPublishing(true);
    setMessage("");
    try {
      const senkronOk = await bekleyenTaslaklariSenkronizeEt();
      if (!senkronOk) return;
      const response = await fetch("/api/owner-publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: store.slug }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.hata ?? "Vitrin yayınlanamadı.");
      setMessage("Vitrinin yayınlandı.");
      await onRefresh();
      refreshShellStatus();
      if (!store.is_published && typeof body?.slug === "string" && body.slug) {
        router.push(`/v/${encodeURIComponent(body.slug)}?editor=1`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Vitrin yayınlanamadı.");
    } finally {
      setPublishing(false);
    }
  }

  async function acceptLegal() {
    setPublishing(true);
    setMessage("");
    try {
      const senkronOk = await bekleyenTaslaklariSenkronizeEt();
      if (!senkronOk) return;
      const response = await fetch("/api/owner-accept-legal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: store.slug, privacyAcknowledged, termsAccepted, publicationConsent,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.hata ?? "Yasal onay kaydedilemedi.");
      setLegalAccepted(true);
      setMessage("Yasal onayın kaydedildi.");
      await onRefresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Yasal onay kaydedilemedi.");
    } finally {
      setPublishing(false);
    }
  }

  async function vitrinUrunlereGoreYenile() {
    if (vitrinYenilemeKilidiRef.current || vitrinYenileniyor) return;
    vitrinYenilemeKilidiRef.current = true;
    setVitrinYenileniyor(true);
    setMessage("");
    try {
      const response = await sahipFetch("/api/owner-seo-refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: store.slug }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(body?.hata ?? "Vitrin yenilenemedi. Lütfen tekrar dene.");
      }
      await onRefresh();
      setMessage("Vitrin taslağın, ürün Google başlıkların ve rehber yazın güncel ürünlerine göre yenilendi. Bilgileri inceleyip yayınlayabilirsin.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Vitrin yenilenemedi. Lütfen tekrar dene.");
    } finally {
      vitrinYenilemeKilidiRef.current = false;
      setVitrinYenileniyor(false);
    }
  }

  async function uploadGorsel(file: File, anahtar: string): Promise<boolean> {
    if (isCreationMode) {
      if (anahtar !== "kapakGorseli") {
        setMessage("Bu aşamada yalnız kapak görseli seçilebilir.");
        return false;
      }
      const preview = URL.createObjectURL(file);
      setCreationCoverFile(file);
      setCreationCoverPreview(preview);
      updateLocal(anahtar, preview);
      setMessage("Kapak görseli seçildi — yayınlarken yüklenecek.");
      return true;
    }
    setUploading(true);
    setMessage("");
    try {
      const form = new FormData();
      form.append("slug", store.slug);
      form.append("anahtar", anahtar);
      form.append("dosya", file);
      const uploadResponse = await fetch("/api/owner-upload", { method: "POST", body: form });
      const uploadBody = await uploadResponse.json();
      if (!uploadResponse.ok || !uploadBody?.url) {
        throw new Error(uploadBody?.hata ?? "Görsel yüklenemedi.");
      }
      updateLocal(anahtar, uploadBody.url);
      const saveResponse = await fetch("/api/owner-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: store.slug, anahtar, deger: uploadBody.url, clientId: aktifIstemciKimligi() }),
      });
      const saveBody = await saveResponse.json();
      if (!saveResponse.ok) throw new Error(saveBody?.hata ?? "Görsel kaydedilemedi.");
      const column = (FIELD_BY_KEY.get(anahtar) ?? SYSTEM_FIELD_BY_KEY.get(anahtar))?.kolon ?? anahtar;
      sonSunucuTaslagiRef.current = { ...sonSunucuTaslagiRef.current, [column]: uploadBody.url };
      setMessage(`${FIELD_BY_KEY.get(anahtar)?.etiket ?? "Görsel"} kaydedildi.`);
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Görsel yüklenemedi.");
      return false;
    } finally {
      setUploading(false);
    }
  }

  async function konumuAl() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setMessage("Tarayıcı konum desteği vermiyor.");
      return;
    }
    setLocating(true);
    setMessage("");
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000 }),
      );
      const lat = pos.coords.latitude.toFixed(6);
      const lng = pos.coords.longitude.toFixed(6);
      updateLocal("enlem", lat);
      updateLocal("boylam", lng);
      await save("enlem", lat);
      await save("boylam", lng);
      try {
        const cozum = await gpsAdresiniCoz(Number(lat), Number(lng));
        if (cozum.provinceName) { updateLocal("il", cozum.provinceName); await save("il", cozum.provinceName); }
        if (cozum.districtName) { updateLocal("ilce", cozum.districtName); await save("ilce", cozum.districtName); }
        const mevcutAdres = valueFor(draft, "adres").trim();
        if (!mevcutAdres && cozum.address) { updateLocal("adres", cozum.address); await save("adres", cozum.address); }
        setMessage("Konum haritada işaretlendi ve il/ilçe güncellendi.");
      } catch (e) {
        setMessage(e instanceof Error ? e.message : "Konum haritada işaretlendi, açık adresi istersen elle yazabilirsin.");
      }
    } catch (e) {
      const msg = e instanceof GeolocationPositionError ? e.message : "Konum alınamadı. İzin verin ve tekrar deneyin.";
      setMessage(msg);
    } finally {
      setLocating(false);
    }
  }

  async function closeStructuredEditor() {
    setActiveEditor(null);
    await onRefresh();
  }

  const galleryItems = safeParseJson<{ id?: string; imageUrl: string; title?: string }>(draft.gallery_items);
  const faqItems = safeParseJson<{ id?: string; question?: string; answer?: string }>(draft.faq_items).map((item, index) => ({ id: String(item.id || `faq-${index + 1}`), question: String(item.question || ""), answer: String(item.answer || "") }));
  const aboutValues = safeParseJson<{ id?: string; title?: string; description?: string }>(draft.about_values).map((item, index) => ({ id: String(item.id || `about-${index + 1}`), title: String(item.title || ""), description: String(item.description || "") }));

  const editorButtonClass = "min-h-11 rounded-xl border border-lp-border bg-lp-surface px-4 text-[13px] font-black text-lp-text hover:border-lp-primary hover:text-lp-secondary";

  return (
    <main className="min-w-0 flex-1 bg-lp-bg-editor text-lp-text">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-[18px] min-[901px]:px-8 min-[901px]:py-7">
        <div className="mb-2 flex items-center justify-between gap-4">
          <h1 className="text-[24px] font-black leading-[1.15]">{store.is_published ? "Vixrex Düzenle" : "Vixrex Oluştur"}</h1>
          <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-lp-primary px-3 py-1.5 text-[12px] font-extrabold text-lp-on-primary">
            <StorefrontIkonu boyut={13} /> Vixrex ile
          </span>
        </div>
        <p className="mb-4 text-[13px] font-semibold leading-[1.4] text-lp-muted">
          {store.is_published ? "Düzenledikten sonra kaydet, linkin ve QR kodun güncellenir." : "Ad, WhatsApp ve konumunu gir — vitrin hazır. Diğer detayları sonra ekleyebilirsin."}
        </p>

        {store.is_published && !isCreationMode ? <OwnerDashboardMetrics /> : null}

        <div className="grid gap-4 min-[901px]:grid-cols-2 min-[901px]:items-stretch">
          <div className="rounded-2xl border border-lp-border bg-lp-surface p-4">
            <VitrinPaylasimKarti
              slug={store.slug}
              adVar={Boolean(valueFor(draft, "isletmeAdi").trim())}
              yayinda={store.is_published}
              olusturmaModu={isCreationMode}
              yayinaKaydir={() => document.getElementById("yasal-yayin-bolumu")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            />
          </div>

          <section
            aria-label="Faturadan ürün ekleme"
            className="flex flex-col justify-between rounded-2xl border border-lp-primary/45 bg-lp-surface p-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-extrabold text-lp-secondary">Hızlı Katalog &amp; Raf Kurulumu</p>
                <span className="rounded-lg bg-lp-primary/15 px-2.5 py-1 text-[11px] font-extrabold text-lp-secondary">
                  {store.products?.length ?? 0} ürün
                </span>
              </div>
              <h2 className="mt-1.5 text-[16px] font-black text-lp-text">Toptancı Faturasından Rafları Doldur</h2>
              <p className="mt-1 text-[12.5px] font-semibold leading-[1.45] text-lp-muted">
                Fatura fotoğrafını veya PDF belgeni yükle; ürünlerin fiyat ve fotoğraflarıyla incelemene hazır gelsin.
              </p>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Link
                href="/app/urunler?fatura=1"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-lp-primary px-4 text-[12.5px] font-black text-lp-on-primary transition-colors hover:brightness-110"
              >
                + Faturadan Ürün Ekle
              </Link>
              <Link
                href="/app/urunler"
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-[12px] font-bold text-lp-text transition-colors hover:border-lp-primary"
              >
                Ürünlerimi Yönet
              </Link>
              {store.is_published && !isCreationMode && (store.products ?? []).some((p) => p.is_active !== false && p.is_visible === true) ? (
                <button
                  type="button"
                  onClick={() => { void vitrinUrunlereGoreYenile(); }}
                  disabled={vitrinYenileniyor}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[#147DFF]/55 bg-[#112448] px-3.5 text-[12px] font-extrabold text-[#F7FBFF] transition-colors hover:border-[#147DFF] disabled:opacity-50"
                >
                  Vitrinimi Ürünlerime Göre Yenile
                </button>
              ) : null}
            </div>
          </section>
        </div>

        <section className="mt-4 overflow-hidden rounded-2xl border border-lp-border bg-lp-surface" aria-labelledby="vitrinim-editor-title">
          <div className="border-b border-lp-border px-6 py-5">
            <div className="flex items-center justify-between gap-4">
              <h1 id="vitrinim-editor-title" className="text-[18px] font-black">Vitrinim</h1>
              <span className="text-[13px] font-black text-lp-secondary">%{progress.percent} bilgi doluluğu</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-lp-surface-soft"><div className="h-full rounded-full bg-lp-primary transition-all" style={{ width: `${progress.percent}%` }} /></div>
            <p className="mt-3 text-[12px] font-medium text-lp-muted">{store.is_published ? "Vitrinin yayında. Buradan bilgilerini düzenleyebilirsin." : missing.length ? `Yayına çıkmak için ${missing.join(", ")}${legalReady || explicitDeclarationsReady ? "" : " ve Yasal onay"} alanları kaldı.` : legalReady || explicitDeclarationsReady ? "Temel bilgiler ve yasal onay hazır. Yayınlayabilirsin." : "Temel bilgiler hazır. Yasal onaydan sonra yayınlayabilirsin."}</p>
          </div>

          {message ? <p className="mx-6 mt-4 rounded-xl border border-lp-border bg-lp-bg-light px-4 py-3 text-[12px] text-lp-text" role="status">{message}</p> : null}

          <div className="px-4 pt-4">
            <VitrinGorunumSecici
              slug={store.slug}
              kategori={valueFor(draft, "kategori") || null}
              businessType={valueFor(draft, "isletmeTuru") || null}
              vitrinTemplate={canliSablon}
              productCardSize={canliKartBoyutu}
              heroImage={valueFor(draft, "kapakGorseli")}
              olusturmaModu={isCreationMode}
              onKapakSecildi={(url) => {
                setCreationCoverFile(null);
                setCreationCoverPreview("");
                updateLocal("kapakGorseli", url);
              }}
              onKendiFotografiSecildi={(dosya) => uploadGorsel(dosya, "kapakGorseli")}
              onGorunumDegisti={(detail) => {
                setCanliSablon(detail.vitrinTemplate);
                setCanliKartBoyutu(detail.productCardSize);
                draftRef.current = {
                  ...draftRef.current,
                  vitrin_template: detail.vitrinTemplate,
                  product_card_size: detail.productCardSize,
                };
                setDraft((current) => ({
                  ...current,
                  vitrin_template: detail.vitrinTemplate,
                  product_card_size: detail.productCardSize,
                }));
              }}
            />
          </div>

          <div className="grid gap-4 p-4 min-[901px]:grid-cols-2">
            {sections.map((section, index) => {
              const count = progress.counts[index];
              const isOpen = openSection === index;
              return (
                <section key={section.title} className="rounded-2xl border border-lp-border bg-lp-surface p-5 transition hover:border-[#57B7FF]/40">
                  <button type="button" onClick={() => setOpenSection(isOpen ? -1 : index)} className="flex min-h-[76px] w-full items-center gap-3 px-0 text-left hover:bg-lp-surface-soft/45" aria-expanded={isOpen}>
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[13px] font-bold ${count.done === count.total ? "border-emerald-500 bg-emerald-500/15 text-emerald-300" : "border-lp-border bg-lp-surface-soft text-lp-secondary"}`}>{index + 1}</span>
                    <span className="min-w-0 flex-1"><span className="block text-[16px] font-black">{section.title}</span><span className="mt-0.5 block text-[12px] font-semibold text-lp-muted">{count.done} / {count.total} alan dolu{section.required ? " · zorunlu" : ""}</span></span>
                    <span className="text-[12px] font-bold text-lp-muted">{isOpen ? "Kapat" : "Aç"}</span>
                  </button>

                  {isOpen ? (
                    <div className="space-y-4">
                      {section.title === "Konum ve saatler" ? (
                        <div className="space-y-2 pt-1">
                          <button type="button" onClick={() => void konumuAl()} disabled={locating} className={`${editorButtonClass} w-full`}>{locating ? "Konum alınıyor…" : "📍 Konumumu al (GPS — İl · İlçe · Adres Tek Tık)"}</button>
                          <p className="text-[11px] leading-relaxed text-lp-muted">
                            Butona bastığında anlık koordinatın yalnızca adres alanlarını doldurmak için OpenStreetMap Nominatim harita servisine iletilir; arka planda konum takibi yapılmaz.
                          </p>
                          {(draft.latitude != null && draft.longitude != null) || (valueFor(draft, "il") && valueFor(draft, "ilce")) ? (
                            <p className="flex items-center gap-1.5 text-xs text-emerald-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                              {[valueFor(draft, "il"), valueFor(draft, "ilce")].filter(Boolean).join(" / ") || "Konum haritada işaretli"}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      {section.fields.map((field) => {
                        const id = `vitrin-${field.key}`;
                        const value = valueFor(draft, field.key);
                        if (field.kind === "hidden") return null;
                        const common = "min-h-12 w-full rounded-xl border border-lp-border bg-lp-bg-light px-4 text-[14px] font-semibold text-lp-text outline-none transition placeholder:text-lp-muted/70 focus:border-lp-secondary focus:ring-2 focus:ring-lp-primary/25";
                        return (
                          <div key={field.key}>
                            <label htmlFor={id} className="mb-2 block text-[13px] font-bold text-lp-text-alt">{alanEtiketi(field)}{field.required ? <span className="text-lp-primary"> *</span> : null}</label>
                            {field.key === "kapakGorseli" || field.key === "logo" ? (
                              <div className="space-y-3">
                                {value ? <div className="relative aspect-[16/7] w-full overflow-hidden rounded-2xl border border-lp-border"><Image src={value} alt={`${alanEtiketi(field)} önizlemesi`} fill sizes="(max-width: 1024px) 100vw, 540px" className="object-cover" /></div> : null}
                                <label htmlFor={id} className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-lp-border bg-lp-bg-light px-4 text-[13px] font-black text-lp-secondary hover:border-lp-primary">{uploading ? "Yükleniyor…" : value ? `${alanEtiketi(field)} değiştir` : `${alanEtiketi(field)} yükle`}</label>
                                <input id={id} type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadGorsel(file, field.key); }} className="sr-only" />
                              </div>
                            ) : field.kind === "textarea" ? (
                              <textarea id={id} value={value} placeholder={field.placeholder} onChange={(event) => updateLocal(field.key, event.target.value)} onBlur={() => save(field.key)} className={`${common} min-h-24 resize-y py-3`} />
                            ) : field.kind === "select" ? (
                              <select
                                id={id}
                                value={value}
                                onChange={(event) => {
                                  const yeni = event.target.value;
                                  if (field.key === "il") {
                                    const oncekiIl = valueFor(draftRef.current, "il");
                                    const mevcutIlce = valueFor(draftRef.current, "ilce");
                                    updateLocal("il", yeni);
                                    if (oncekiIl !== yeni && (mevcutIlce || valueFor(sonSunucuTaslagiRef.current, "ilce"))) {
                                      updateLocal("ilce", "");
                                      void kayitTakipEt((async () => {
                                        const ilKaydedildi = await save("il", yeni);
                                        if (!ilKaydedildi) return false;
                                        if (valueFor(draftRef.current, "ilce") === "") {
                                          return save("ilce", "");
                                        }
                                        return true;
                                      })());
                                    } else {
                                      if (oncekiIl !== yeni) updateLocal("ilce", "");
                                      void save("il", yeni);
                                    }
                                    return;
                                  }
                                  updateLocal(field.key, yeni);
                                  void save(field.key, yeni);
                                }}
                                onBlur={() => {
                                  if (valueFor(draftRef.current, field.key) !== valueFor(sonSunucuTaslagiRef.current, field.key)) {
                                    void save(field.key);
                                  }
                                }}
                                className={common}
                              >
                                <option value="">Seç</option>
                                {(field.key === "ilce" ? getDistrictsForProvince(valueFor(draft, "il")) : field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
                              </select>
                            ) : (
                              <input id={id} type={field.kind ?? "text"} value={value} placeholder={field.placeholder} onChange={(event) => updateLocal(field.key, event.target.value)} onBlur={() => save(field.key)} className={common} />
                            )}
                            {savingKey === field.key ? <span className="mt-1 block text-right text-[11px] font-semibold text-lp-secondary">Kaydediliyor…</span> : null}
                          </div>
                        );
                      })}

                      {section.title === "İçerik ve SEO" ? (
                        <div className="space-y-6 pt-2">
                          <div className="space-y-4"><h3 className="text-[13px] font-black text-lp-text">Hakkımızda</h3><AboutEditor inline slug={store.slug} mevcut={{ kicker: String(draft.about_kicker || ""), title: String(draft.about_title || ""), body: String(draft.corporate_bio || ""), imageUrl: String(draft.about_image_url || ""), values: aboutValues }} onSaved={(d) => { setDraft((current) => ({ ...current, about_kicker: d.kicker, about_title: d.title, corporate_bio: d.body, about_image_url: d.imageUrl, about_values: d.values })); void onRefresh(); }} onClose={() => { void onRefresh(); }} /></div>
                          <div className="space-y-4"><h3 className="text-[13px] font-black text-lp-text">Sık sorulanlar</h3><FaqEditor inline slug={store.slug} items={faqItems} onSaved={(items) => { setDraft((current) => ({ ...current, faq_items: items })); void onRefresh(); }} onClose={() => { void onRefresh(); }} /></div>
                          <Link href={`/v/${store.slug}/blog-yonetim`} className={`${editorButtonClass} flex items-center justify-center`}>Blog yönetimi</Link>
                        </div>
                      ) : null}
                      {section.title === "Görseller" ? <div className="pt-2"><h3 className="mb-3 text-[13px] font-black text-lp-text">Galeri</h3><GalleryEditor inline slug={store.slug} items={galleryItems} onSaved={(items) => { setDraft((current) => ({ ...current, gallery_items: items })); void onRefresh(); }} onClose={() => { void onRefresh(); }} /></div> : null}
                    </div>
                  ) : null}
                </section>
              );
            })}
            <section className="rounded-2xl border border-lp-border bg-lp-surface p-5 transition hover:border-[#57B7FF]/40">
              <Link href="/app/urunler" className="flex min-h-[76px] w-full items-center gap-3 px-0 text-left hover:bg-lp-surface-soft/45">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-lp-border bg-lp-surface-soft text-[13px] font-bold text-lp-secondary">6</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-black">Ürünlerimi Yönet</span>
                  <span className="mt-0.5 block text-[12px] font-semibold text-lp-muted">Fatura fotoğrafından ürün kartı · {store.products?.length ?? 0} ürün</span>
                </span>
                <span className="text-[12px] font-bold text-lp-muted">Aç</span>
              </Link>
            </section>
          </div>

          <div id="yasal-yayin-bolumu" className="scroll-mt-6 px-6 py-6">
            <div className={`rounded-[18px] border bg-lp-surface-soft p-4 ${legalAccepted ? "border-lp-primary" : "border-lp-border"}`}>
              <h2 className="flex items-center gap-2 text-[16px] font-black"><OnayIkonu boyut={20} className="text-lp-primary" /> Yasal Bilgilendirme ve Yayınlama Onayı</h2>
              <p className="mt-2 text-[12px] font-medium leading-5 text-lp-muted">Taslağını onay vermeden düzenleyebilirsin. Bu beyanlar yalnızca herkese açık yayınlama için gereklidir.</p>
              <div className="mt-4 space-y-3 text-[12.5px] font-semibold leading-5 text-lp-text">
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" aria-label="Aydınlatma metnini okudum"
                    checked={privacyAcknowledged} disabled={legalAccepted || publishing}
                    onChange={(event) => setPrivacyAcknowledged(event.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#147DFF]" />
                  <span><Link href="/legal/privacy" target="_blank" className="font-bold text-lp-secondary underline">Aydınlatma Metni</Link>&apos;ni okudum ve bilgilendirildim.</span>
                </label>
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" aria-label="Kullanım şartlarını kabul ediyorum"
                    checked={termsAccepted} disabled={legalAccepted || publishing}
                    onChange={(event) => setTermsAccepted(event.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#147DFF]" />
                  <span><Link href="/legal/terms" target="_blank" className="font-bold text-lp-secondary underline">Kullanım Şartları</Link>&apos;nı kabul ediyorum.</span>
                </label>
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" aria-label="Açık rıza veriyorum"
                    checked={publicationConsent} disabled={legalAccepted || publishing}
                    onChange={(event) => setPublicationConsent(event.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#147DFF]" />
                  <span>(İsteğe bağlı) <Link href="/legal/consent" target="_blank" className="font-bold text-lp-secondary underline">Açık Rıza Beyanı</Link>&apos;nda açıklanan yenilik, kampanya ve vitrin geliştirme bildirimlerine kendi isteğimle rıza veriyorum.</span>
                </label>
                {!isCreationMode && !legalAccepted ? (
                  <button type="button" onClick={() => void acceptLegal()}
                    disabled={!explicitDeclarationsReady || publishing}
                    className="rounded-lg border border-lp-primary px-4 py-2 font-bold text-lp-primary disabled:opacity-50">
                    {publishing ? "Kaydediliyor…" : "Ayrı beyanları kaydet"}
                  </button>
                ) : null}
              </div>
            </div>
            <button type="button" onClick={publish} disabled={publishing || !legalReady || missing.length > 0} className="mt-4 min-h-[54px] w-full rounded-2xl bg-lp-primary px-5 text-[15px] font-black text-lp-on-primary disabled:bg-lp-surface-soft disabled:text-lp-muted disabled:opacity-70">{publishing ? "Yayına alınıyor…" : store.is_published ? "Değişiklikleri Kaydet & Yayına Al" : "Vitrinimi Yayına Al"}</button>
            <p className="mt-2 text-center text-[12px] font-semibold text-lp-muted">{store.is_published ? "Mevcut linkin korunur, Keşfet görünümün güncellenir." : "Linkin oluşur, Keşfet'te görünürsün."}</p>
          </div>
        </section>
      </div>

      {activeEditor === "gallery" ? <GalleryEditor slug={store.slug} items={galleryItems} onClose={() => { void closeStructuredEditor(); }} /> : null}
      {activeEditor === "faq" ? <FaqEditor slug={store.slug} items={faqItems} onClose={() => { void closeStructuredEditor(); }} /> : null}
      {activeEditor === "about" ? <AboutEditor slug={store.slug} mevcut={{ kicker: String(draft.about_kicker || ""), title: String(draft.about_title || ""), body: String(draft.corporate_bio || ""), imageUrl: String(draft.about_image_url || ""), values: aboutValues }} onClose={() => { void closeStructuredEditor(); }} /> : null}
    </main>
  );
}

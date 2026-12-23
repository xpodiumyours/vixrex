// Vitrin alan şeması — sahibin düzenleyebileceği her alanın tek kaynağı.
//
// İnsan tarafı: docs/vitrin-alan-semasi.md
// Plan: implementation_plan.md Commit 8
//
// NEDEN BU DOSYA VAR
// Alan başına ayrı dallanma yazılırsa kırk alanda tıkanılır. Referans
// sablonlar/hedef-vitrin.html'de tam olarak bu oldu: sekiz elle yazılmış
// dal var, o yüzden orada yalnız dokuz alan tıklanabiliyor; Hakkımızda ve
// SSS bölümleri tıklanamıyor bile.
//
// Buradaki her satır tek başına şunları üretir:
//   - izin listesi (hangi alan yazılabilir)
//   - sunucu doğrulaması (tip ve sınırlar)
//   - kullanıcıya gösterilen Türkçe etiket
//   - tıkla-düzenle işareti (data-vixrex-editable / data-vixrex-label)
//   - hangi bölüme odaklanılacağı
//
// YENİ ALAN EKLEMEK = BU LİSTEYE BİR SATIR. Kod değişikliği gerekiyorsa
// mekanizma yanlış kurulmuştur.
//
// `anahtar` yayına çıktıktan sonra DEĞİŞTİRİLMEZ: asistan komutları ve
// kayıtlı taslaklar ona bağlıdır. Yeni alan eklenir, eski anahtar silinmez.

import { AKTIF_BUSINESS_CATEGORIES } from "./businessCategories";

export type VitrinFieldType =
  | "metin"
  | "uzunMetin"
  | "sayi"
  | "telefon"
  | "eposta"
  | "url"
  | "gorsel"
  | "secim"
  | "acikKapali";

export type VitrinSection =
  | "hero"
  | "contact"
  | "categories"
  | "products"
  | "about"
  | "gallery"
  | "blog"
  | "faq";

export interface VitrinField {
  /** Komutlarda kullanılan sabit ad. Yayına çıktıktan sonra değişmez. */
  anahtar: string;
  tip: VitrinFieldType;
  /** Kullanıcıya gösterilen Türkçe ad. Asistan bunu konuşur. */
  etiket: string;
  /** stores tablosundaki / draft_data içindeki hedef anahtar. */
  kolon: string;
  /** Vitrindeki hangi bölüm — tıkla-düzenle odaklaması için. */
  bolum: VitrinSection;
  zorunlu?: boolean;
  /**
   * Şart değil ama vitrini web sitesi kalitesine çıkarır — hazırlık
   * raporunun "kalite" önem sınıfı buradan gelir (bkz. vitrinReadiness.ts).
   * Bir alan aynı anda hem zorunlu hem kalite olamaz.
   */
  kalite?: boolean;
  minUzunluk?: number;
  maxUzunluk?: number;
  /** sayi tipi için sınırlar. */
  min?: number;
  max?: number;
  /** secim tipi için geçerli değerler. Boşsa serbest seçim. */
  secenekler?: readonly string[];
  /** Kısa yardım metni; asistan ve form birlikte kullanır. */
  ipucu?: string;
  /**
   * Bu alan esnafa NE KAZANDIRIR — tek cümle, zorlamayan, öğreten.
   * Rehber balonu bunu konuşur (bkz. SpotlightGuide). `ipucu` "nasıl
   * yazılır"ı söyler, bu "neden yazılır"ı; ikisi ayrı iştir.
   *
   * tool/sema_disa_aktar.ts bu alanı DIŞA AKTARMAZ — Flutter tarafının
   * ihtiyacı yok, shared/vitrin_alanlari.json değişmesin diye bilerek
   * listeye alınmadı (schema-drift CI'ı).
   */
  neden?: string;
  /**
   * Doğrulama kuralının adı (ör. "tr_mobil", "adres"). Flutter ve Next.js
   * bu kuralı kendi doğrulama adapter'larında uygular; şema kuralın ortak
   * adını taşır.
   */
  dogrulama?: string;
  /**
   * Bu değerlere sahip bir alan "boş" sayılır — örn. kategori için
   * "Diğer" seçilmesi teknik olarak dolu ama işlevsel olarak eksik
   * (kategoriye bağlı hiçbir şey çalışmaz). `doluMu()` bunu okur.
   */
  bosDegerler?: readonly string[];
  /**
   * Faz D (Tek Asistan planı, 2026-09-02): bu alan asistan tarafından
   * kategoriye göre otomatik doldurulabilir mi — kiralanan bir şablonu
   * işletmeye uyarlarken "8'ini ben hazırladım" dediği alanlar bunlar.
   *
   * Kural seti (kullanıcı onayıyla): yalnız YAPISAL/kozmetik alanlar
   * otomatik — gerçek işletme kimliği (ad, iletişim, adres, saatler,
   * logo, ürünler), sahte olamayacak "hikaye" metni (hakkındaMetin) ve
   * yanlışsa utandırıcı olan ince ayrımlar (işletmeTuru) HİÇBİR ZAMAN
   * otomatik doldurulmaz — bkz. otomatikVitrinIcerik.ts başındaki not.
   */
  otomatikDoldurulabilir?: boolean;
}

export const VITRIN_FIELDS: readonly VitrinField[] = [
  // ── Hero / işletme kimliği ────────────────────────────────────────────
  {
    anahtar: "isletmeAdi",
    tip: "metin",
    etiket: "İşletme Adı",
    neden: "Müşterinin ilk gördüğü isim. Google aramalarında ve paylaşımlarda da bu çıkar.",
    kolon: "name",
    bolum: "hero",
    zorunlu: true,
    minUzunluk: 2,
    maxUzunluk: 60,
  },
  {
    anahtar: "heroRozet",
    tip: "metin",
    etiket: "Üst Tanıtım Rozeti",
    neden: "Adının yanında duran küçük vurgu — seni benzer işletmelerden ayıran cümle.",
    kolon: "hero_badge",
    bolum: "hero",
    kalite: true,
    maxUzunluk: 60,
    ipucu: "Örn: Aymira Giyim & Tuhafiye / Çekmeköy",
    otomatikDoldurulabilir: true,
  },
  {
    anahtar: "kisaTanitim",
    tip: "uzunMetin",
    etiket: "Kısa Tanıtım",
    neden: "Sayfaya giren kişi iki saniyede ne yaptığını anlar. Boş kalırsa vitrin sessiz görünür.",
    kolon: "description",
    bolum: "hero",
    maxUzunluk: 300,
    otomatikDoldurulabilir: true,
  },
  {
    anahtar: "kategori",
    tip: "secim",
    etiket: "İşletme Kategorisi",
    neden: "Mağazanın ana sektörünü seç (Tuhafiye gibi özel sektörlerde İşletme Türü tek başına yeterlidir).",
    kolon: "kategori",
    bolum: "hero",
    maxUzunluk: 40,
    dogrulama: "kategori",
    // Tek kaynak businessCategories.ts — ayrı liste tutulmaz.
    secenekler: AKTIF_BUSINESS_CATEGORIES.map((k) => k.label),
    // Flutter'ın categoryCompleted getter'ıyla aynı kural (Faz F): "Diğer"
    // teknik olarak dolu ama kategoriye bağlı hiçbir şey (butonlar, hazır
    // görseller) çalışmadığı için işlevsel olarak eksik sayılır.
    bosDegerler: ["diger", "diğer"],
  },
  {
    anahtar: "isletmeTuru",
    tip: "metin",
    etiket: "İşletme Türü",
    neden: "Kategorinin altındaki ince tanım — \"Giyim\" yerine \"Kadın giyim butiği\" gibi.",
    kolon: "business_type",
    bolum: "hero",
    maxUzunluk: 40,
  },
  {
    anahtar: "logo",
    tip: "gorsel",
    etiket: "Logo",
    neden: "Küçük de olsa bir logo, vitrini şablon değil gerçek bir işletme gibi gösterir.",
    kolon: "logo_url",
    bolum: "hero",
    kalite: true,
  },
  {
    anahtar: "kapakGorseli",
    tip: "gorsel",
    etiket: "Kapak / Hero Görseli",
    neden: "Sayfanın en üstündeki büyük görsel. İlk izlenimin yarısı budur.",
    kolon: "shelf_image_url",
    bolum: "hero",
    zorunlu: true,
    // Mevcut hazirGorseller/kategori görsel önerisi mekanizmasından
    // doldurulur — gerçek fotoğraf yüklenene kadar makul bir yer tutucu.
    otomatikDoldurulabilir: true,
  },

  // ── İletişim ──────────────────────────────────────────────────────────
  {
    anahtar: "whatsapp",
    tip: "telefon",
    etiket: "WhatsApp Numarası",
    neden: "Müşterinin sana ulaşmasının en kısa yolu. Tek dokunuşla sohbet açılır.",
    kolon: "whatsapp",
    bolum: "contact",
    zorunlu: true,
    dogrulama: "tr_mobil",
  },
  {
    anahtar: "telefon",
    tip: "telefon",
    etiket: "Telefon",
    neden: "Arayarak ulaşmak isteyenler için. WhatsApp kullanmayan müşteri de var.",
    kolon: "phone",
    bolum: "contact",
  },
  {
    anahtar: "eposta",
    tip: "eposta",
    etiket: "E-posta",
    neden: "Kurumsal iş ve teklif isteyenler buradan yazar.",
    kolon: "email",
    bolum: "contact",
    maxUzunluk: 120,
  },
  {
    anahtar: "adres",
    tip: "uzunMetin",
    etiket: "Açık Adres",
    neden: "Müşteri kapına gelebilsin diye. Haritada işaretlenen yer de burasıdır.",
    kolon: "address",
    bolum: "contact",
    zorunlu: true,
    maxUzunluk: 200,
    dogrulama: "adres",
  },
  // Faz F (Tek Asistan planı) eklendi: Flutter'ın addressCompleted'ı ve
  // asıl yayın kapısı store_publish_validator.dart adresle BİRLİKTE il/ilçe
  // de zorunlu tutuyordu, ama şemada hiç alan olarak yoktu — Next.js
  // tarafı bunu hiç bilmiyordu (bkz. docs/alan-eslemesi.md). Kolonlar
  // (province_name/district_name) DB'de zaten var, migration gerekmedi.
  {
    anahtar: "il",
    tip: "metin",
    etiket: "İl",
    neden: "Yayın için gerekli. Bulunduğun ilin aramalarında çıkmanı sağlar.",
    kolon: "province_name",
    bolum: "contact",
    zorunlu: true,
    maxUzunluk: 60,
  },
  {
    anahtar: "ilce",
    tip: "metin",
    etiket: "İlçe",
    neden: "Yayın için gerekli. \"Kadıköy kırtasiye\" gibi aramalarda seni öne çıkarır.",
    kolon: "district_name",
    bolum: "contact",
    zorunlu: true,
    maxUzunluk: 60,
  },
  // #264: il/ilçeden daha yerel bir SEO sinyali yoktu. Zorunlu değil —
  // il/ilçe zaten yayın kapısını karşılıyor, bu yalnız kaliteyi artırır.
  {
    anahtar: "mahalle",
    tip: "metin",
    etiket: "Mahalle",
    neden: "En yerel arama sinyali — yakınındaki müşteri seni daha kolay bulur.",
    kolon: "neighborhood_name",
    bolum: "contact",
    kalite: true,
    maxUzunluk: 60,
    ipucu: "Örn: Caddebostan",
  },
  {
    anahtar: "calismaSaatleri",
    tip: "metin",
    etiket: "Çalışma Saatleri",
    neden: "Müşteri boşuna gelmesin. Açık/kapalı rozeti de buradan hesaplanır.",
    kolon: "working_hours",
    bolum: "contact",
    maxUzunluk: 400,
    kalite: true,
    ipucu: "Örn: Hafta içi 09:00 - 20:00",
  },
  {
    anahtar: "instagram",
    tip: "metin",
    etiket: "Instagram Kullanıcı Adı",
    neden: "Instagram hesabın vitrine bağlanır, müşteri işlerini oradan da görür.",
    kolon: "instagram",
    bolum: "contact",
    maxUzunluk: 30,
    ipucu: "@ işareti olmadan yazın",
  },
  {
    anahtar: "haritaLinki",
    tip: "url",
    etiket: "Google İşletme / Harita Bağlantısı",
    neden: "Google İşletme kaydın — yol tarifi ve yorumlar oraya bağlanır.",
    kolon: "google_business_link",
    bolum: "contact",
    kalite: true,
  },
  // ── Hakkımızda ────────────────────────────────────────────────────────
  {
    anahtar: "hakkindaUstBaslik",
    tip: "metin",
    etiket: "Hakkımızda Üst Başlık",
    neden: "Hakkında bölümünün üstündeki küçük yazı. Örn: Biz kimiz.",
    kolon: "about_kicker",
    bolum: "about",
    maxUzunluk: 40,
  },
  {
    anahtar: "hakkindaBaslik",
    tip: "metin",
    etiket: "Hakkımızda Başlığı",
    neden: "\"Hakkımızda\" yerine kendi cümlen — örn. Kadıköy'ün 12 yıllık kırtasiyesi.",
    kolon: "about_title",
    bolum: "about",
    maxUzunluk: 90,
    kalite: true,
    otomatikDoldurulabilir: true,
  },
  {
    anahtar: "hakkindaMetin",
    tip: "uzunMetin",
    etiket: "Hakkımızda Yazısı",
    neden: "Hikâyeni anlattığın yer. Güven buradan doğar; şablon vitrinden ayıran şey budur.",
    kolon: "corporate_bio",
    bolum: "about",
    maxUzunluk: 1200,
    kalite: true,
  },
  {
    anahtar: "hakkindaGorsel",
    tip: "gorsel",
    etiket: "Hakkımızda Görseli",
    neden: "Dükkânın veya ekibin fotoğrafı. Gerçek bir yer olduğunu gösterir.",
    kolon: "about_image_url",
    bolum: "about",
  },
] as const;

export const SYSTEM_COORDINATE_FIELDS: readonly VitrinField[] = [
  {
    anahtar: "enlem",
    tip: "sayi",
    etiket: "Mağaza Konumu",
    kolon: "latitude",
    bolum: "contact",
    min: -90,
    max: 90,
  },
  {
    anahtar: "boylam",
    tip: "sayi",
    etiket: "Mağaza Konumu",
    kolon: "longitude",
    bolum: "contact",
    min: -180,
    max: 180,
  },
];

export const SYSTEM_FIELD_BY_KEY: ReadonlyMap<string, VitrinField> = new Map(
  SYSTEM_COORDINATE_FIELDS.map((f) => [f.anahtar, f]),
);

/** anahtar → alan. Komut işleyicisi bunu kullanır. */
export const FIELD_BY_KEY: ReadonlyMap<string, VitrinField> = new Map(
  VITRIN_FIELDS.map((f) => [f.anahtar, f]),
);

/** Yazılabilir kolon adları. Sunucu tarafı izin listesi. */
export const EDITABLE_COLUMNS: readonly string[] = VITRIN_FIELDS.map(
  (f) => f.kolon,
);

/** Belirli bir bölümün alanları — tıkla-düzenle ve panel gruplaması için. */
/** Bölümlerin Türkçe adı — panelde başlık olarak kullanılır. */
export const SECTION_LABELS: Record<VitrinSection, string> = {
  hero: "Üst bölüm",
  contact: "İletişim ve konum",
  categories: "Kategoriler",
  products: "Ürünler",
  about: "Hakkında",
  gallery: "Galeri",
  blog: "Yazılar",
  faq: "Sık sorulanlar",
};

/**
 * Bölümlerin vitrinde YUKARIDAN AŞAĞIYA gerçek sırası.
 *
 * 2026-08-22 düzeltmesi: buradaki yorum "vitrindeki sırayla aynı" diyordu
 * ama değildi — `contact` ikinci sıradaydı, oysa sayfanın en altında.
 * Rehber bu listeyi izlediği için esnaf işletme adını kaydeder kaydetmez
 * sayfanın dibine fırlatılıyordu (Casper, canlı test). Sıra artık
 * `VitrinProfileView`'daki gerçek bölüm sırasıyla birebir; değiştirmeden
 * önce oradaki "===== BÖLÜM ADI =====" yorum işaretlerine bak.
 */
export const SECTION_ORDER: readonly VitrinSection[] = [
  "hero",
  "categories",
  "products",
  "about",
  "gallery",
  "blog",
  "faq",
  "contact",
];

/**
 * Bölümün vitrindeki HTML kimliği (`<section id="...">`).
 *
 * Rehber uzak bir alana giderken önce bölümün başına iner, kısa durur,
 * sonra alana yaklaşır (Faz 3b) — o duraklama noktası buradan bulunur.
 */
export const SECTION_DOM_ID: Record<VitrinSection, string> = {
  hero: "ust-bolum",
  categories: "kategoriler",
  products: "urunler",
  about: "hakkimizda",
  gallery: "galeri",
  blog: "blog",
  faq: "sss",
  contact: "iletisim",
};

export function fieldsOfSection(bolum: VitrinSection): VitrinField[] {
  return VITRIN_FIELDS.filter((f) => f.bolum === bolum);
}

/**
 * Web landing'inde OLUP Flutter'da BİLEREK olmayan metinler.
 *
 * Kural basit: Web'deki her kullanıcı metni Flutter'da da bulunmalı;
 * bulunmayan her metin ya Flutter'a eklenmeli ya da BURAYA gerekçesiyle
 * yazılmalı. Üçüncü seçenek yok — sessizce ayrışmak mümkün değil.
 *
 * Liste bayatlarsa da test kırılır: burada olup web'de artık bulunmayan
 * bir metin, temizlenmemiş istisna demektir ve gerçek bir ayrışmayı
 * gizleyebilir.
 *
 * Bu dosya, landingEsitlikIstisnalari.ts'nin ayna karşılığıdır.
 * İkisini karıştırma: biri "Flutter'da var, webde yok" (diğer dosya),
 * diğeri "Web'de var, Flutter'da yok" (bu dosya).
 */

type Istisna = { metin: string; neden: string };

const PASIF_KATEGORI_ETIKETI =
  "Pasif kategorinin gösterim etiketi. Kategori shared/business_categories.json " +
  "içinde `aktif: false` olduğu için ekranda çizilmiyor; etiket ve simge " +
  "eşlemesi kategori yeniden açılırsa hazır olsun diye kaynakta bırakıldı.";

const ERISEBILIRLIK =
  "Ekran okuyucu etiketi (aria-label), gözle görünen metin değil. Flutter'da " +
  "erişilebilirlik farklı bir mekanizmayla sağlanıyor.";

const KONUM_WEB_OZEL =  "Web landing'i konumu tarayıcının `navigator.geolocation` özelliğiyle " +
  "alıyor; Flutter landing'inde konum adımı YOK — orada konum vitrin " +
  "düzenleme ekranında `Geolocator` ile toplanıyor (form_location_info). " +
  "Yani bu dört cümle pencereye özel: aynı karar motoruna aynı " +
  "`konum_onaylandi` olayı gidiyor, yalnız izin isteme yüzeyi farklı. " +
  "Flutter landing'ine konum adımı eklenirse bu kayıtlar silinmeli.";





const HERO_REFERANS_DEKOR =
  "Web hero referans tasarıma geçirildi: telefon çevresindeki cam kartlar, " +
  "nav bağlantıları ve alt özellik satırı yalnız webde var. Flutter landing " +
  "kendi hero düzenini koruyor; bunlar pazarlama süsü, işlevsel metin değil. " +
  "Flutter aynı hero'yu alırsa bu kayıtlar silinmeli.";

const BLOG_REHBERLERI_DEKOR =
  "11 Eylül 2026 kurumsal blog görevi: vixrex.com landing sayfasına yayın " +
  "anahtarlı blog erişimi eklendi. Flutter kaynakları bu görevin kapsamında " +
  "değil; blog landing metinleri yalnız web yüzeyinde bulunuyor.";

export const LANDING_ESITLIK_ISTISNALARI_WEB: Istisna[] = [
  ...[
    "İşletmen için pratik rehberler.",
    "Dijital vitrin, keşfedilme ve müşteri iletişimi için doğrudan uygulayabileceğin içerikler.",
    "Tüm rehberler →",
  ].map((metin) => ({
    metin,
    neden: BLOG_REHBERLERI_DEKOR,
  })),
  // --- Landing maket sohbeti (PhoneMockup AsistanSohbetIcerigi) ---

  // "2 bağlantı" istisnası SİLİNDİ (2026-09-08 canlı karşılaştırma):
  // web artık sabit "2 bağlantı" yazmıyor, Flutter'daki gibi profil
  // verisinden dinamik üretiyor ({profil.eylemSatirlari.length} bağlantı).
  // Ayrışma ortadan kalktı; bayat istisna kaydı da temizlendi.

  // --- Erişilebilirlik ---
  {
    metin: "Vixrex Asistan'ı aç",
    neden: ERISEBILIRLIK,
  },
  {
    metin: "Vixrex Asistanını Başlat",
    neden: ERISEBILIRLIK,
  },

  // --- Çıkarıcı kapsamı ---
  {
    metin: "Dijital vitrin asistanı",
    neden:
      "Bu metin Flutter'da DA var — `lib/screens/vixrex_onboarding_chat_" +
      "screen.dart:325`, aynı cümle. Gerçek bir ayrışma değil: çıkarıcı " +
      "yalnız `landing_screen.dart`, `widgets/landing/` ve " +
      "`chatbot_badge.dart` dosyalarını tarıyor, asistan ekranını değil. " +
      "Kapsamı asistan ekranını da içerecek şekilde genişletmek ayrı bir " +
      "iş: o dosyada tek seferde onlarca yeni metin dökülür ve her biri " +
      "tek tek değerlendirilmeli. Toplu istisnaya yazmamak için burada " +
      "tek kayıt olarak duruyor.",
  },
  // --- Konum akışı: web tarayıcı GPS'i, Flutter kendi ekranında ---
  {
    metin: "GPS Taranıyor...",
    neden: KONUM_WEB_OZEL,
  },
  {
    metin: "GPS konumu alındı ✓",
    neden: KONUM_WEB_OZEL,
  },
  {
    metin: "Adres verisi © OpenStreetMap katkıcıları",
    neden:
      "Web, Flutter ile aynı Nominatim adres verisini sunucu vekili üzerinden " +
      "kullanıyor. Nominatim kullanım politikası web yüzeyinde görünür kaynak " +
      "göstermeyi gerektirdiği için bu yasal/servis atfı yalnız webde bulunur.",
  },
  {
    metin: "Konum izni alınamadı; il, ilçe ve adresi elle yazabilirsin.",
    neden: KONUM_WEB_OZEL,
  },
  {
    metin: "Örn: Çatalmeşe Mah. 207. Sokak No: 12",
    neden:
      "Flutter FormLocationInfo hint’i — `location_editor_section.dart:417` " +
      "aynen bu metin; web placeholder’ı parite için buna eşitlendi.",
  },
  {
    metin: "Açık Adres (Mahalle, Cadde, Sokak, No)",
    neden:
      "Flutter label — `location_editor_section.dart:389` aynı metin; " +
      "web label’ı parite için eklendi, extractor kapsamı dışında.",
  },
  {
    metin: "Örnek adres",
    neden:
      "Açık adres sr-only ipucu — Flutter'da hint olarak aynı örnek var " +
      "ama landing extractor'ında değil; erişilebilirlik için eklendi.",
  },
  {
    metin: "Konumu onayla, devam",
    neden:
      "Flutter primary buton — `vixrex_onboarding_chat_screen.dart:456` " +
      "aynı metin; web katalog `Adres Ekle` diyordu, parite için Flutter’a hizalandı.",
  },
  {
    metin: "İl seç",
    neden:
      "Flutter konumEksigi helper — `vixrex_onboarding_controller.dart:307` " +
      "`İl seç`; web helper’ı parite için eklendi, landing extractor " +
      "onboarding controller’ı taramıyor.",
  },
  {
    metin: "İlçe seç",
    neden:
      "Flutter konumEksigi helper — `vixrex_onboarding_controller.dart:308` " +
      "`İlçe seç`; aynı gerekçe.",
  },
  {
    metin: "Açık adresi yaz",
    neden:
      "Flutter konumEksigi helper — `vixrex_onboarding_controller.dart:311` " +
      "`Açık adresi yaz`; aynı gerekçe.",
  },

  // --- Bitiş mesajları (Flutter Web onboarding bitişi) ---
  {
    metin: "İşte bu kadar!",
    neden:
      "Flutter Web onboarding bitiş balonu. Katalog `all_done_baslik` " +
      "olarak 'Tebrikler!' diyor; Flutter Web ise 'İşte bu kadar!' " +
      "kullanıyor. Bitiş metni parity'si ayrı değerlendirilmeli.",
  },
  {
    metin: "Artık dijitalde varsın. İşletme adına özel vitrinin hazır.",
    neden:
      "Flutter Web onboarding bitiş açıklaması. Katalog `all_done_aciklama` " +
      "ile farklı metin içeriyor.",
  },

  // --- Hata mesajları (platform-spesifik) ---
  {
    metin: "Vitrin oluşturulamadı.",
    neden:
      "Landing publish hata mesajı. Flutter'da bu hata aynı API tarafından " +
      "döndürülüyor ama landing akışında gösterilmiyor — orada asistan " +
      "hata mesajını kendi içinde yönetiyor.",
  },
  {
    metin: "Bir hata oluştu. Lütfen tekrar dene.",
    neden:
      "Landing publish catch hata mesajı. Flutter Web'de benzer mesaj " +
      "var ama landing akışında farklı yüzeyde gösteriliyor.",
  },
  {
    metin: "Yayın için yasal onayları işaretlemeniz gerekiyor.",
    neden:
      "Landing yasal onay hata mesajı. Flutter Web'de bu kontrol " +
      "farklı bir katmanda (asistan controller) yapılıyor, landing'de " +
      "yok.",
  },
  {
    metin: "[landing-asistan] publish error:",
    neden:
      "console.error teknik logu, kullanıcıya gösterilmiyor. " +
      "Flutter'da karşılığı debugPrint ile loglanıyor.",
  },

  // --- Select option metinleri ---
  {
    metin: "İlçe seçiniz",
    neden:
      "İlçe dropdown boş seçenek metni. Flutter Web'de bu metin " +
      "dropdown içinde sabit yazılıyor, katalogdan gelmiyor.",
  },
  {
    metin: "Önce il seçiniz",
    neden:
      "İlçe dropdown devre dışıyken gösterilen metin. Flutter Web'de " +
      "aynı metin kullanılıyor.",
  },
  {
    metin: "İl seçiniz",
    neden:
      "İl dropdown boş seçenek metni. Flutter Web ile aynı.",
  },



  // --- Karşılama / hızlı seçim buton metinleri ---
  {
    metin: "Hızlı Seçenekler",
    neden:
      "Flutter Web onboarding karşılama başlığı. Katalogda " +
      "karşılığı yok — Flutter Web'de sabit yazılı.",
  },
  // "Hazır Vitrin Seç" / "Sıfırdan Oluştur" kayıtları 2026-09-09'da silindi.
  // Gerekçeleri baştan yanlıştı ("katalogda karşılığı yok" deniyordu; oysa
  // ikisi de shared/vixrex_mesajlar.json → hizliSecenekler içinde). Artık
  // web'de literal olarak da geçmiyorlar: her yüzey `hizliSecenekEtiketi()`
  // ile tek kaynaktan okuyor, yani eşitlik karşılaştırmayla değil YAPIYLA
  // garanti. Kilidi: tests/hizli-secenek-tek-kaynak.test.ts
  {
    metin: "Detaylı formu aç",
    neden:
      "Flutter Web bitiş butonu. Katalogda karşılığı yok.",
  },
  {
    metin: "İşini seç",
    neden:
      "Flutter Web kategori grid başlığı. Katalogda karşılığı yok.",
  },

  // --- Kategori sunum label farkları (A sınıfı — sunum label) ---
  {
    metin: "Spor & Fitness",
    neden:
      "Flutter Web kategori presentation label'ı. Next.js shared JSON " +
      "'Spor / Fitness' kullanıyor. Sunum label farkı (A sınıfı).",
  },
  {
    metin: "Sağlık / Yaşam",
    neden:
      "Shared JSON kategori label'ı. Flutter Web 'Sağlık & Yaşam' " +
      "kullanıyor. Sunum label farkı (A sınıfı).",
  },
  {
    metin: "Sağlık & Yaşam",
    neden:
      "Flutter Web kategori presentation label'ı. Sunum label farkı.",
  },
  {
    metin: "Oto / Araç",
    neden:
      "Shared JSON kategori label'ı. Flutter Web 'Oto & Araç Hizmetleri' " +
      "kullanıyor. Sunum label farkı (A sınıfı).",
  },
  {
    metin: "Oto & Araç Hizmetleri",
    neden:
      "Flutter Web kategori presentation label'ı. Sunum label farkı.",
  },

  // --- Hesap bağlama / Google kimlik bağlama metinleri (Akış 3 paritesi,
  // 2026-09-03): artık katalogda (shared/vixrex_mesajlar.json `hesap_bagla_*`)
  // — iki yüzey de aynı anahtarları okuyor, istisnaya gerek kalmadı.
  // Kayıtlar silindi; metinler bileşende literal olarak geçmiyor.

  // --- Yasal onay link metinleri ---
  {
    metin: "Aydınlatma Metni",
    neden:
      "Yasal onay checkbox link metni. Flutter Web'de aynı metin " +
      "kullanılıyor ama Flutter landing extractoru bu ekranı kapsamıyor.",
  },
  {
    metin: "Açık Rıza Beyanı",
    neden:
      "Yasal onay checkbox link metni. Aynı neden.",
  },
  {
    metin: "nı okudum, anladım ve kabul ediyorum.",
    neden:
      "Yasal onay checkbox açıklama metni parçası. Flutter Web'de " +
      "aynı metin kullanılıyor ama Flutter landing extractoru bu " +
      "ekranı kapsamıyor.",
  },
  {
    metin: "Vitrinini aç",
    neden:
      "Flutter Web bitiş butonu. Katalogda `landing_finish_buton` olarak " +
      "'Hesap Aç ve Vitrini Kur' yazıyor; Flutter Web ise 'Vitrinini aç' " +
      "kullanıyor.",
  },

  // --- Faz C1 (Tek Asistan planı, 2026-09-02) → Akış 1 paritesi (2026-09-03):
  // "Hazır Vitrin Seç" niyet sorusu artık katalogda
  // (shared/vixrex_mesajlar.json `niyet_*`) — iki yüzey de aynı
  // anahtarları okuyor, istisnaya gerek kalmadı. Kayıtlar silindi;
  // soru metinleri bileşende literal olarak geçmiyor.

  // --- Landing telefon çizimindeki asistan (LandingApkAssistant)
  // 2026-09-07'de web, çizimin içine KENDİ karşılama + hızlı-seçenek
  // katmanını kurmuştu; buradaki 14 kayıt o ikinci katmanın kaynağındaki
  // literallerdi. 2026-09-09'da (#454) o katman kaldırıldı ve yüzey doğrudan
  // ortak LandingAsistanSohbeti motoruna bağlandı — metinler web landing'inde
  // artık geçmiyor, kayıtlar silindi. İşlev kaybı yok: işletme adı hero
  // formundan alınıp `initialName` ile ortak motora geçiyor (PhoneMockup).
  {
    metin: "Hızlı Kurulum",
    neden: HERO_REFERANS_DEKOR,
  },
  {
    metin: "Dakikalar içinde hazır",
    neden: HERO_REFERANS_DEKOR,
  },
  {
    metin: "Tüm İşletmeler İçin",
    neden: HERO_REFERANS_DEKOR,
  },
  {
    metin: "Küçük, orta, büyük fark etmez",
    neden: HERO_REFERANS_DEKOR,
  },
  {
    metin: "Müşterine Daha Yakın",
    neden: HERO_REFERANS_DEKOR,
  },
  {
    metin: "Neden Vixrex?",
    neden: HERO_REFERANS_DEKOR,
  },
  {
    metin: "Nasıl Çalışır?",
    neden: HERO_REFERANS_DEKOR,
  },
  {
    metin: "Tek tıkla iletişim",
    neden: HERO_REFERANS_DEKOR,
  },
  {
    metin: "Kolay randevu aldır",
    neden: HERO_REFERANS_DEKOR,
  },
  {
    metin: "Paylaşması kolay",
    neden: HERO_REFERANS_DEKOR,
  },
  {
    metin: "İşletmeni daha fazla kişiye ulaştır",
    neden: HERO_REFERANS_DEKOR,
  },
  {
    metin: "Hizmet & Danışmanlık",
    neden: PASIF_KATEGORI_ETIKETI,
  },
  {
    metin: "Eğitim & Ders",
    neden: PASIF_KATEGORI_ETIKETI,
  },
  {
    metin: "Ev & Temizlik",
    neden: PASIF_KATEGORI_ETIKETI,
  },
  {
    metin: "Kredi kartı gerekmez",
    neden:
      "Web ana sayfasındaki esnaf güven vaadi; Google Play Payments Policy gereği " +
      "Android mobil uygulamada ödeme/ücretsiz/komisyon ifadeleri nötrleştirildi.",
  },
  {
    metin: "Ücretsiz Vitrinimi Hazırla",
    neden:
      "Web ana sayfasındaki CTA butonu; Google Play Payments Policy gereği Android " +
      "mobil uygulamada ücretsiz/ödeme vaadi yerine 'Vitrinimi Hazırla' kullanılıyor.",
  },
  {
    metin: "Satıştan komisyon alınmaz",
    neden:
      "Web ana sayfasındaki esnaf güven vaadi; Google Play Payments Policy gereği " +
      "Android mobil uygulamada komisyon/ödeme ifadeleri nötrleştirildi.",
  },
  {
    metin: "Tümünü gör →",
    neden:
      "Web ana sayfası sinematik telefon mockup'ında 2x2 vitrin kategori bölümü " +
      "başlık satırındaki görsel etiket; Flutter landing eski mockup yapısını korur.",
  },
  {
    metin: "Fatura ekranı hazırlanıyor…",
    neden:
      "Web karşılama ekranındaki Fatura ile Vitrin Oluştur butonunun taslak vitrin açma sırasındaki yüklenme durumu; web'e özgü akış.",
  },
  {
    metin: "Fatura ekranı şu an açılamadı. Lütfen tekrar dene.",
    neden:
      "Web karşılama ekranındaki Fatura ile Vitrin Oluştur taslak başlatma hata mesajı; web'e özgü akış.",
  },
  {
    metin: "Bağlantı kurulamadı. Lütfen tekrar dene.",
    neden:
      "Web karşılama ekranındaki Fatura ile Vitrin Oluştur ağ hatası mesajı; web'e özgü akış.",
  },
  {
    metin: "Vitrinime Geç →",
    neden:
      "Web karşılama asistanı vitrini doğrudan yayınlamak yerine taslak kurup kapak görseli seçimi için canlı vitrin tezgâhına devreder.",
  },
];

// Blog altbilgi bağlantısı (28 Ağustos) buraya İSTİSNA OLARAK GİRMEDİ ve
// girmemeli: web→Flutter yönündeki çıkarıcı yalnız
// `public_web/src/components/landing` dizinini tarıyor ve en az 6 karakter
// + boşluk arıyor. "Blog" ikisini de karşılamıyor, altbilgi de o dizinde
// değil. Buraya yazılırsa "bayat istisna" kontrolü kırılır — ölçüldü.

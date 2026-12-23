import 'package:flutter/material.dart';
import 'package:vixrex/config/business_categories.g.dart';

class BusinessCategoryConfig {
  final String id;
  final String label;
  final String sectionTitle;
  final String ctaLabel;
  final String whatsappTemplate;
  final String emoji;
  final IconData icon;
  final List<SuggestedOffering> suggestedOfferings;

  /// 4 ana sablon grubu: perakende, hizmet, gida, diger
  /// Her kiralik vitrin bu gruba gore master sablondan turetilir.
  final String templateGroup;

  const BusinessCategoryConfig({
    required this.id,
    required this.label,
    required this.sectionTitle,
    required this.ctaLabel,
    required this.whatsappTemplate,
    required this.emoji,
    required this.icon,
    required this.suggestedOfferings,
    this.templateGroup = 'diger',
  });

  /// Tum benzersiz sablon gruplarini dondurur.
  static List<String> get templateGroups =>
      categories.map((c) => c.templateGroup).toSet().toList();

  /// Belirli bir gruba ait tum kategorileri dondurur.
  static List<BusinessCategoryConfig> categoriesByGroup(String group) =>
      categories.where((c) => c.templateGroup == group).toList();

  static const List<BusinessCategoryConfig> _presentationCategories = [
    BusinessCategoryConfig(
      id: 'giyim',
      label: 'Giyim',
      sectionTitle: 'Yeni Sezon',
      ctaLabel: 'Ürün Sor',
      whatsappTemplate:
          'Merhaba, {storeName}. Ürünleriniz hakkında bilgi almak istiyorum.',
      emoji: '👕',
      icon: Icons.checkroom_rounded,
      suggestedOfferings: [
        SuggestedOffering(
          title: 'Yeni Sezon Günlük Giyim',
          description: 'Mevsimlik mont, ceket, pantolon seçenekleri',
        ),
        SuggestedOffering(
          title: 'Basic & Rahat Kombinler',
          description: 'Günlük pamuklu t-shirt ve sweat modelleri',
        ),
        SuggestedOffering(
          title: 'Dış Giyim & Kaban Modelleri',
          description: 'Şık trençkot ve mont alternatifleri',
        ),
        SuggestedOffering(
          title: 'Spor Giyim ve Aktif Yaşam',
          description: 'Eşofman takımları, spor tayt ve büstiyerler',
        ),
      ],
      templateGroup: 'perakende',
    ),
    BusinessCategoryConfig(
      id: 'butik',
      label: 'Butik',
      sectionTitle: 'Özel Tasarımlar',
      ctaLabel: 'Ürün Sor',
      whatsappTemplate:
          'Merhaba, {storeName}. Özel tasarım / butik ürünleriniz hakkında bilgi almak istiyorum.',
      emoji: '🛍',
      icon: Icons.local_mall_rounded,
      suggestedOfferings: [
        SuggestedOffering(
          title: 'Kişiye Özel Tasarım Elbiseler',
          description: 'Özel gün ve davetler için sınırlı üretim tasarımlar',
        ),
        SuggestedOffering(
          title: 'Butik Takı & Aksesuar Serisi',
          description: 'El yapımı kolyeler, küpeler ve tasarım çantalar',
        ),
        SuggestedOffering(
          title: 'Sınırlı Sayıda Özel Koleksiyonlar',
          description: 'Sezonluk özel kumaş ve dikim ürünler',
        ),
        SuggestedOffering(
          title: 'Tarz & Kombin Danışmanlığı',
          description: 'Müşterinin stiline uygun kombin öneri hizmeti',
        ),
      ],
      templateGroup: 'perakende',
    ),
    BusinessCategoryConfig(
      id: 'gida',
      label: 'Gıda',
      sectionTitle: 'Taze Ürünler',
      ctaLabel: 'Sipariş Talebi',
      whatsappTemplate:
          'Merhaba, {storeName}. Taze gıda ürünleriniz için sipariş talebi oluşturmak istiyorum.',
      emoji: '🍎',
      icon: Icons.local_grocery_store_rounded,
      suggestedOfferings: [
        SuggestedOffering(
          title: 'Organik & Taze Sebze/Meyve',
          description: 'Yerel üreticilerden doğrudan temin edilen taze gıdalar',
        ),
        SuggestedOffering(
          title: 'Şarküteri & Yöresel Ürünler',
          description: 'Özel peynir, zeytin ve doğal kahvaltılık çeşitleri',
        ),
        SuggestedOffering(
          title: 'Doğal Ev Yapımı Soslar & Reçeller',
          description: 'Katkısız, geleneksel yöntemlerle hazırlanan kavanozlar',
        ),
        SuggestedOffering(
          title: 'Sağlıklı Atıştırmalık & Kuru Meyveler',
          description: 'Diyet ve ketojenik beslenmeye uygun kuruyemiş setleri',
        ),
      ],
      templateGroup: 'gida',
    ),
    BusinessCategoryConfig(
      id: 'kozmetik',
      label: 'Kozmetik',
      sectionTitle: 'Ürünler',
      ctaLabel: 'Bilgi Al',
      whatsappTemplate:
          'Merhaba, {storeName}. Kozmetik ve kişisel bakım ürünleriniz hakkında bilgi almak istiyorum.',
      emoji: '💄',
      icon: Icons.face_retouching_natural_rounded,
      suggestedOfferings: [
        SuggestedOffering(
          title: 'Profesyonel Cilt Analizi',
          description: 'Cilt tipinize en uygun bakım ürünlerinin belirlenmesi',
        ),
        SuggestedOffering(
          title: 'Doğal / Organik Makyaj Ürünleri',
          description:
              'Cilde zarar vermeyen bitkisel içerikli makyaj malzemeleri',
        ),
        SuggestedOffering(
          title: 'Dökülme Karşıtı Saç Serumları',
          description: 'Dökülme karşıtı ve uzatıcı profesyonel saç serumları',
        ),
        SuggestedOffering(
          title: 'Özel Kalıcı Parfümler',
          description: 'Teninize en uygun kokuların seçimi ve satışı',
        ),
      ],
      templateGroup: 'perakende',
    ),
    BusinessCategoryConfig(
      id: 'dekorasyon',
      label: 'Dekorasyon',
      sectionTitle: 'Ürünler',
      ctaLabel: 'Stok & Fiyat Sor',
      whatsappTemplate:
          'Merhaba, {storeName}. Ev dekorasyonu ürünleriniz için stok ve fiyat bilgisi almak istiyorum.',
      emoji: '🪴',
      icon: Icons.local_florist_rounded,
      suggestedOfferings: [
        SuggestedOffering(
          title: 'İç Mekan Salon Bitkileri',
          description: 'Ev ve ofis ortamları için canlı yeşil bitki yerleşimi',
        ),
        SuggestedOffering(
          title: 'Özel Gün Çiçek Aranjmanı',
          description: 'Söz, nişan ve kutlamalara özel şık çiçek buketleri',
        ),
        SuggestedOffering(
          title: 'El Yapımı Seramik Saksı & Obje',
          description: 'El yapımı seramik saksılar ve modern ev aksesuarları',
        ),
        SuggestedOffering(
          title: 'Yapay Çiçek / Teraryum Tasarımı',
          description: 'Bakım gerektirmeyen şık cam fanus tasarımları',
        ),
      ],
      templateGroup: 'perakende',
    ),
    BusinessCategoryConfig(
      id: 'elektronik',
      label: 'Elektronik',
      sectionTitle: 'Ürünler',
      ctaLabel: 'Ürün Sor',
      whatsappTemplate:
          'Merhaba, {storeName}. Elektronik ürünleriniz hakkında bilgi almak istiyorum.',
      emoji: '📱',
      icon: Icons.devices_rounded,
      suggestedOfferings: [
        SuggestedOffering(
          title: 'Telefon Kılıfı & Ekran Koruyucu',
          description: 'Kılıf, ekran koruyucu ve hızlı şarj setleri',
        ),
        SuggestedOffering(
          title: 'Bluetooth Kablosuz Kulaklık',
          description: 'Aktif gürültü engelleyici (ANC) özellikli kulaklıklar',
        ),
        SuggestedOffering(
          title: 'Akıllı Saat & Spor Bileklik',
          description: 'Adım sayar ve sağlık takibi yapan modern saatler',
        ),
        SuggestedOffering(
          title: 'Yüksek Kapasiteli Powerbank',
          description: 'Taşınabilir şarj bataryaları ve dayanıklı kablolar',
        ),
      ],
      templateGroup: 'perakende',
    ),
    BusinessCategoryConfig(
      id: 'kirtasiye',
      label: 'Kırtasiye',
      sectionTitle: 'Ürünler',
      ctaLabel: 'Sipariş Talebi',
      whatsappTemplate:
          'Merhaba, {storeName}. Kırtasiye malzemeleri için sipariş talebi oluşturmak istiyorum.',
      emoji: '📚',
      icon: Icons.menu_book_rounded,
      suggestedOfferings: [
        SuggestedOffering(
          title: 'Okul & Kırtasiye Başlangıç Seti',
          description:
              'Defter, kalem, silgi ve boyaları içeren temel okul paketi',
        ),
        SuggestedOffering(
          title: 'Akrilik Boya & Sanatsal Hobi Seti',
          description: 'Resim yapmaya yeni başlayanlar için boya ve fırça seti',
        ),
        SuggestedOffering(
          title: 'Haftalık/Aylık Planner & Ajanda',
          description:
              'Haftalık ve aylık planlama yapabileceğiniz şık defterler',
        ),
        SuggestedOffering(
          title: 'Ofis Kırtasiye İhtiyaçları',
          description: 'Klasör, zımba, dosya ve fotokopi kağıtları paketi',
        ),
      ],
      templateGroup: 'perakende',
    ),
  ];

  static final List<BusinessCategoryConfig> categories = _presentationCategories
      .map((presentation) {
        final core = businessCategoryById[presentation.id]!;
        return BusinessCategoryConfig(
          id: core.id,
          label: core.label,
          sectionTitle: presentation.sectionTitle,
          ctaLabel: presentation.ctaLabel,
          whatsappTemplate: presentation.whatsappTemplate,
          emoji: presentation.emoji,
          icon: presentation.icon,
          suggestedOfferings: presentation.suggestedOfferings,
          templateGroup: presentation.templateGroup,
        );
      })
      .toList(growable: false);

  /// Eski key formatlarından (ör: 'butik_giyim') güncel label'a eşleme.
  /// [StoreLocalStorageService.loadPendingCategoryKey] tarafından kullanılır.
  static String? labelForKey(String key) {
    const legacyMappings = {
      'butik_giyim': 'giyim',
      'kuafor_guzellik': 'kuafor',
      'kafe_restoran': 'kafe_lokanta',
      'berber': 'kuafor',
      'oto_kuafor': 'oto_arac',
      'market_bakkal': 'gida',
      'pastane_tatlici': 'firin',
      'mobilya_dekorasyon': 'dekorasyon',
      'spor_salonu': 'spor_fitness',
      'dis_klinigi': 'saglik_yasam',
      'eczane': 'saglik_yasam',
    };
    final id = legacyMappings[key] ?? key;
    return businessCategoryById[id]?.label;
  }

  static BusinessCategoryConfig fromCategoryLabel(String label) {
    final id = resolveBusinessCategoryId(label) ?? 'diger';
    return categories.firstWhere((category) => category.id == id);
  }

  /// Randevu paketi (bildirim ayarı, ileride CTA): kategoriye göre otomatik.
  /// Perakende vitrinlerde kapalı; hizmet / randevu kategorilerinde açık.
  static const Set<String> bookingCategoryIds = <String>{};

  /// Magazanin isletme kategorisinden urun alan sablonunu turetir.
  /// Kategori adindan tahmin yapilmaz; yalniz shared/business_categories.json
  /// icinde acikca kayitli productTemplateKey degeri kullanilir.
  /// Eslesme yoksa mevcut davranis korunur: 'generic'.
  static String productTemplateKeyForCategory(String? kategori) {
    final trimmed = kategori?.trim() ?? '';
    if (trimmed.isEmpty) return 'generic';
    final id = resolveBusinessCategoryId(trimmed);
    if (id == null) return 'generic';
    final key = businessCategoryById[id]?.productTemplateKey.trim() ?? '';
    return key.isEmpty ? 'generic' : key;
  }

  static bool supportsBookingPackage(String? kategori) {
    final trimmed = kategori?.trim() ?? '';
    if (trimmed.isEmpty) return false;
    return bookingCategoryIds.contains(fromCategoryLabel(trimmed).id);
  }
}

class SuggestedOffering {
  final String title;
  final String description;
  final String price;
  final int durationMinutes;
  final bool isBookable;

  const SuggestedOffering({
    required this.title,
    this.description = '',
    this.price = '',
    this.durationMinutes = 30,
    this.isBookable = false,
  });
}

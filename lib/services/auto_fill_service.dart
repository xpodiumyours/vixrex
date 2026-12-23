import 'package:supabase_flutter/supabase_flutter.dart';

// ─── Otomatik Doldurma Secenekleri ───────────────────────────────────────────

class AutoFillOptions {
  final bool fillCover;
  final bool fillLogo;
  final bool fillGallery;
  final bool fillProducts;

  const AutoFillOptions({
    this.fillCover = true,
    this.fillLogo = true,
    this.fillGallery = true,
    this.fillProducts = true,
  });

  factory AutoFillOptions.all() => const AutoFillOptions();

  factory AutoFillOptions.galleryOnly() => const AutoFillOptions(
    fillCover: false,
    fillLogo: false,
    fillGallery: true,
    fillProducts: false,
  );

  factory AutoFillOptions.coverOnly() => const AutoFillOptions(
    fillCover: true,
    fillLogo: false,
    fillGallery: false,
    fillProducts: false,
  );

  List<String> get enabledFields {
    final fields = <String>[];
    if (fillCover) fields.add('kapak');
    if (fillLogo) fields.add('logo');
    if (fillGallery) fields.add('galeri');
    if (fillProducts) fields.add('urunler');
    return fields;
  }
}

// ─── Sonuc Modeli ────────────────────────────────────────────────────────────

class AutoFillResult {
  final bool success;
  final List<String> appliedFields;
  final int imageCount;
  final String? error;

  const AutoFillResult({
    required this.success,
    this.appliedFields = const [],
    this.imageCount = 0,
    this.error,
  });

  factory AutoFillResult.error(String message) =>
      AutoFillResult(success: false, error: message);

  /// Kac alanin guncellendigini gosterir
  int get appliedCount => appliedFields.length;

  /// Tahmini puan artisi (her alan ~10 puan)
  int get estimatedScoreBoost => appliedCount * 10;
}

// ─── Auto Fill Service ───────────────────────────────────────────────────────

class AutoFillService {
  static SupabaseClient? _supabaseClient;
  static SupabaseClient get _client =>
      _supabaseClient ??= Supabase.instance.client;

  /// Vitrini kategori sablonuyla otomatik doldur (RPC fonksiyonunu kullanir)
  static Future<AutoFillResult> applyCategoryTemplate({
    required String storeId,
    required String categoryKey,
    AutoFillOptions options = const AutoFillOptions(),
    String? editToken,
    SupabaseClient? client,
  }) async {
    final supabase = client ?? _client;
    try {
      final result = await supabase.rpc(
        'apply_category_template',
        params: {
          'p_store_id': storeId,
          'p_category_key': categoryKey,
          'p_fill_cover': options.fillCover,
          'p_fill_logo': options.fillLogo,
          'p_fill_gallery': options.fillGallery,
          'p_fill_products': options.fillProducts,
          'p_edit_token': editToken,
        },
      );

      final resultMap = result as Map<String, dynamic>;

      if (resultMap['error'] != null) {
        return AutoFillResult.error(resultMap['error'] as String);
      }

      final success = resultMap['success'] as bool? ?? false;
      final appliedFields = <String>[];

      if (resultMap['cover'] == true) appliedFields.add('kapak');
      if (resultMap['logo'] == true) appliedFields.add('logo');
      if (resultMap['gallery'] == true) appliedFields.add('galeri');
      if (resultMap['products'] == true) appliedFields.add('urunler');

      return AutoFillResult(
        success: success,
        appliedFields: appliedFields,
        imageCount: resultMap['image_count'] as int? ?? 0,
      );
    } catch (e) {
      return AutoFillResult.error('Kategori şablonu uygulanamadı: $e');
    }
  }

  static List<String> templateProductNames(String categoryKey) {
    switch (categoryKey) {
      case 'giyim':
        return [
          'Keten Gömlek',
          'Midi Elbise',
          'Slim Fit Pantolon',
          'Triko Hırka',
        ];
      case 'butik':
        return ['Özel Tasarım Elbise', 'İpek Fular', 'Deri Çanta', 'Takı Seti'];
      case 'gida':
        return [
          'Organik Sebze Sepeti',
          'Yöresel Peynir',
          'Ev Yapımı Reçel',
          'Kuru Meyve Karışımı',
        ];
      case 'kozmetik':
        return ['Cilt Bakım Serumu', 'Nemlendirici Krem', 'Mat Ruj', 'Parfüm'];
      case 'dekorasyon':
        return [
          'Seramik Vazo',
          'Dekoratif Mumluk',
          'Keten Kırlent',
          'Duvar Tablosu',
        ];
      case 'elektronik':
        return [
          'Kablosuz Kulaklık',
          'Powerbank',
          'Akıllı Saat',
          'Telefon Kılıfı',
        ];
      case 'kirtasiye':
        return [
          'Okul Başlangıç Seti',
          'Akrilik Boya Seti',
          'Haftalık Ajanda',
          'Ofis Klasörü',
        ];
      default:
        return ['Urun 1', 'Urun 2', 'Urun 3', 'Urun 4'];
    }
  }

  /// Daha once auto-fill yapilip yapilmadigini kontrol et
  static Future<bool> wasAutoFillApplied(String storeId) async {
    final response = await _client
        .from('store_category_image_usage')
        .select('id')
        .eq('store_id', storeId)
        .limit(1);

    return (response as List).isNotEmpty;
  }
}

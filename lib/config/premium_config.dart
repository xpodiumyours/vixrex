import 'package:vixrex/config/fiyatlandirma.g.dart';

/// Vitrin özellikleri için yapılandırma.
class PremiumConfig {
  const PremiumConfig._();

  /// Günlük OCR kullanım limiti.
  static int get freeOcrDailyLimit => Fiyatlandirma.tanisma.faturaAdet;

  /// Özellik anahtarları.
  static const bool ocrEnabledForFree = true; // Sınırlı kullanım
  static const bool bulkUploadEnabledForFree = false;
  static const bool advancedAnalyticsEnabledForFree = false;

  /// Kullanıcının OCR kullanıp kullanamayacağını kontrol et.
  static bool canUseOcr(int dailyUsage) {
    return dailyUsage < freeOcrDailyLimit;
  }

  /// Kalan kullanım hakkını hesapla.
  static int remainingFreeOcr(int dailyUsage) {
    final remaining = freeOcrDailyLimit - dailyUsage;
    return remaining > 0 ? remaining : 0;
  }

  static FiyatlandirmaKatmani? katmanCoz(String? tier) {
    final kod = (tier ?? '').trim().toLowerCase();
    if (kod.isEmpty) return null;
    return Fiyatlandirma.tumKatmanlar[kod];
  }

  static String planTierLabel(String? tier) => katmanCoz(tier)?.ad ?? '';

  static int invoiceLimitForTier(String? tier) =>
      katmanCoz(tier)?.faturaAdet ?? 0;

  static int invoiceLineLimitForTier(String? tier) =>
      katmanCoz(tier)?.faturaSatir ?? 0;

  static int productLimitForTier(String? tier) =>
      katmanCoz(tier)?.gorunurUrun ?? 0;

  static int blogArticleLimitForTier(String? tier) =>
      katmanCoz(tier)?.blogYazisi ?? 0;

  static int assistantMessageLimitForTier(String? tier) =>
      katmanCoz(tier)?.asistanMesaj ?? 0;

  static bool shelfEnabledForTier(String? tier) =>
      (katmanCoz(tier)?.gorunurUrun ?? 0) > 10;
}

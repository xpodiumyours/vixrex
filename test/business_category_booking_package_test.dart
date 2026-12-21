import 'package:flutter_test/flutter_test.dart';
import 'package:vixrex/config/business_category_config.dart';

void main() {
  group('supportsBookingPackage', () {
    test('perakende sözleşmesinde tüm kategoriler kapalı', () {
      expect(BusinessCategoryConfig.supportsBookingPackage('Giyim'), isFalse);
      expect(BusinessCategoryConfig.supportsBookingPackage('Butik'), isFalse);
      expect(BusinessCategoryConfig.supportsBookingPackage('Gıda'), isFalse);
      expect(
        BusinessCategoryConfig.supportsBookingPackage('Kozmetik'),
        isFalse,
      );
      expect(
        BusinessCategoryConfig.supportsBookingPackage('Dekorasyon'),
        isFalse,
      );
      expect(
        BusinessCategoryConfig.supportsBookingPackage('Elektronik'),
        isFalse,
      );
      expect(
        BusinessCategoryConfig.supportsBookingPackage('Kırtasiye'),
        isFalse,
      );
    });

    test('boş veya yoksa kapalı', () {
      expect(BusinessCategoryConfig.supportsBookingPackage(null), isFalse);
      expect(BusinessCategoryConfig.supportsBookingPackage(''), isFalse);
    });
  });
}

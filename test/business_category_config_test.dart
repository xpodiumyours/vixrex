import 'package:flutter_test/flutter_test.dart';
import 'package:vixrex/config/business_categories.g.dart';
import 'package:vixrex/config/business_category_config.dart';

void main() {
  group('BusinessCategoryConfig & SuggestedOffering Tests', () {
    test(
      'SuggestedOffering can hold durationMinutes and isBookable properties',
      () {
        const offering = SuggestedOffering(
          title: 'Örnek Hizmet',
          description: 'Örnek açıklama',
          price: '100 TL',
          durationMinutes: 45,
          isBookable: true,
        );

        expect(offering.title, 'Örnek Hizmet');
        expect(offering.description, 'Örnek açıklama');
        expect(offering.price, '100 TL');
        expect(offering.durationMinutes, 45);
        expect(offering.isBookable, true);
      },
    );

    test(
      'aktif perakende kategorilerinde öneriler varsayılan olarak rezerve edilemez',
      () {
        for (final category in BusinessCategoryConfig.categories) {
          expect(category.suggestedOfferings, isNotEmpty);
          for (final offering in category.suggestedOfferings) {
            expect(offering.isBookable, isFalse);
          }
        }
      },
    );
    test('Giyim has suggestions that are not bookable by default', () {
      final clothing = BusinessCategoryConfig.categories.firstWhere(
        (c) => c.id == 'giyim',
      );

      expect(clothing.suggestedOfferings, isNotEmpty);
      final dress = clothing.suggestedOfferings.firstWhere(
        (o) => o.title == 'Yeni Sezon Günlük Giyim',
      );
      expect(dress.isBookable, false);
    });

    test('fromCategoryLabel maps categories correctly', () {
      final categoryGiyim = BusinessCategoryConfig.fromCategoryLabel(
        'Giyim & Butik',
      );
      expect(categoryGiyim.id, 'giyim');

      final categoryGida = BusinessCategoryConfig.fromCategoryLabel(
        'Gıda & Fırın',
      );
      expect(categoryGida.id, 'gida');
    });

    test(
      'fromCategoryLabel is tolerant to English-character Turkish inputs (normalization)',
      () {
        expect(BusinessCategoryConfig.fromCategoryLabel('giyim').id, 'giyim');
        expect(BusinessCategoryConfig.fromCategoryLabel('gida').id, 'gida');
        expect(
          BusinessCategoryConfig.fromCategoryLabel('kozmetik').id,
          'kozmetik',
        );
        expect(
          BusinessCategoryConfig.fromCategoryLabel('elektronik').id,
          'elektronik',
        );
        expect(
          BusinessCategoryConfig.fromCategoryLabel('kirtasiye').id,
          'kirtasiye',
        );
        expect(
          BusinessCategoryConfig.fromCategoryLabel('dekorasyon').id,
          'dekorasyon',
        );
      },
    );

    test('all category labels map back to themselves', () {
      for (final category in BusinessCategoryConfig.categories) {
        final mapped = BusinessCategoryConfig.fromCategoryLabel(category.label);
        expect(
          mapped.id,
          category.id,
          reason: 'Failed for label: ${category.label}',
        );
      }
    });

    test('labelForKey resolves all new landing category keys', () {
      for (final entry
          in const {
            'butik': 'Butik',
            'kozmetik': 'Kozmetik',
            'elektronik': 'Elektronik',
            'kirtasiye': 'Kırtasiye',
            'pet_shop_veteriner': 'Pet / Veteriner',
            'hizmet_danismanlik': 'Danışmanlık',
            'egitim_ders': 'Eğitim',
            'ev_temizlik': 'Ev Temizlik',
          }.entries) {
        expect(
          BusinessCategoryConfig.labelForKey(entry.key),
          entry.value,
          reason: 'labelForKey("${entry.key}") did not resolve',
        );
      }
    });

    test('resolveBusinessCategoryId resolves Next.js "/" formatted labels', () {
      expect(resolveBusinessCategoryId('Oto / Araç'), 'oto_arac');
      expect(resolveBusinessCategoryId('Spor / Fitness'), 'spor_fitness');
      expect(resolveBusinessCategoryId('Sağlık / Yaşam'), 'saglik_yasam');
      expect(
        resolveBusinessCategoryId('Pet / Veteriner'),
        'pet_shop_veteriner',
      );
      expect(resolveBusinessCategoryId('Kafe / Lokanta'), 'kafe_lokanta');
    });

    test('all active categories are configured with valid fields', () {
      expect(BusinessCategoryConfig.categories, hasLength(7));
      for (final category in BusinessCategoryConfig.categories) {
        expect(category.id, isNotEmpty);
        expect(category.label, isNotEmpty);
        expect(category.emoji, isNotEmpty);
        expect(category.sectionTitle, isNotEmpty);
        expect(category.ctaLabel, isNotEmpty);
        expect(category.whatsappTemplate, isNotEmpty);
        expect(category.whatsappTemplate, contains('{storeName}'));
        expect(category.suggestedOfferings, isNotEmpty);
      }
    });
  });
}

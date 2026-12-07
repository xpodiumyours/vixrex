import 'package:flutter_test/flutter_test.dart';
import 'package:vixrex/services/store_publish_slug_generator.dart';

void main() {
  group('StorePublishSlugGenerator', () {
    const generator = StorePublishSlugGenerator();

    test(
      'converts Turkish uppercase I/dotted I without combining dot dash',
      () {
        expect(
          generator.generateSlug('I\u0307lmek Âlem İpek'),
          'ilmek-alem-ipek',
        );
        expect(
          generator.generateSlug('İlmek Tuhafiye & İç Giyim'),
          'ilmek-tuhafiye-ic-giyim',
        );
        expect(
          generator.generateSlug('Çarşı İç Giyim & Ev Tekstili'),
          'carsi-ic-giyim-ev-tekstili',
        );
        expect(generator.generateSlug('Işık Örgü Şal'), 'isik-orgu-sal');
        expect(generator.generateSlug('i\u0307ç giyim'), 'ic-giyim');
        expect(generator.generateSlug(''), 'magazaniz');
      },
    );
  });
}

import 'package:flutter_test/flutter_test.dart';
import 'package:vixrex/models/store_data.dart';
import 'package:vixrex/services/store_content_editing_service.dart';

void main() {
  final service = const StoreContentEditingService();

  StoreData yeniData() => StoreData(kategori: 'Diğer', status: 'Açık');

  group('writeField', () {
    test('trim edilen ve edilmeyen alanlar farklı davranır', () {
      final data = yeniData();

      service.writeField(data, 'whatsapp', '  0555 111 22 33  ');
      expect(data.whatsapp, '  0555 111 22 33  ');

      service.writeField(data, 'telefon', '  0555 999 88 77  ');
      expect(data.phone, '0555 999 88 77');
    });

    test('isletmeAdi doğru alana yazar', () {
      final data = yeniData();
      service.writeField(data, 'isletmeAdi', 'Test İşletmesi');
      expect(data.name, 'Test İşletmesi');
    });

    test('bilinmeyen anahtar hata fırlatır', () {
      final data = yeniData();
      expect(
        () => service.writeField(data, 'uydurma-alan', 'x'),
        throwsArgumentError,
      );
    });

    test('kaldırılan alanlar writeField tarafından kabul edilmez', () {
      final data = yeniData();
      for (final anahtar in [
        'puanGoster',
        'yolTarifiGoster',
        'galeriAksiyonMetni',
        'galeriAksiyonLinki',
        'blogUstBaslik',
        'blogBaslik',
        'sssUstBaslik',
        'sssBaslik',
        'sssAciklama',
        'kategoriBolumBaslik',
        'urunBolumBaslik',
        'referansLinki',
        'website',
        'konumMetni',
        'haritaEtiketi',
        'enlem',
        'boylam',
        'bantEtiket',
        'bantBaslik',
        'bantAciklama',
        'bantGorsel',
        'bantFiyat',
        'hakkindaGorselAlt',
        'galeriUstBaslik',
        'galeriBaslik',
      ]) {
        expect(
          () => service.writeField(data, anahtar, 'x'),
          throwsArgumentError,
          reason: anahtar,
        );
      }
    });
  });

  group('writeAboutSection', () {
    test('alanları yazar ve values en fazla 3 tutar', () {
      final data = yeniData();
      service.writeAboutSection(
        data,
        kicker: '  Hakkımızda  ',
        title: '  Biz Kimiz  ',
        body: 'Uzun bir hikaye',
        imageUrl: '  https://x.com/a.png  ',
        values: [
          StoreAboutValue(id: 'a1', title: '1'),
          StoreAboutValue(id: 'a2', title: '2'),
          StoreAboutValue(id: 'a3', title: '3'),
          StoreAboutValue(id: 'a4', title: '4'),
        ],
      );

      expect(data.aboutKicker, 'Hakkımızda');
      expect(data.aboutTitle, 'Biz Kimiz');
      expect(data.corporateBio, 'Uzun bir hikaye');
      expect(data.aboutImageUrl, 'https://x.com/a.png');
      expect(data.aboutValues, hasLength(3));
    });
  });
}

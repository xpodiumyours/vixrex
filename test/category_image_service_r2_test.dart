import 'package:flutter_test/flutter_test.dart';
import 'package:vixrex/services/category_image_service.dart';

void main() {
  const beklenenKapaklar = <String, String>{
    'giyim':
        'https://cdn.vixrex.com/category-templates/giyim/cover-1-2b2b0a.jpg',
    'butik':
        'https://cdn.vixrex.com/category-templates/butik/cover-1-69582d.jpg',
    'gida': 'https://cdn.vixrex.com/category-templates/gida/cover-1-cc7904.jpg',
    'kozmetik':
        'https://cdn.vixrex.com/category-templates/kozmetik/cover-2-fbb6b3.jpg',
    'dekorasyon':
        'https://cdn.vixrex.com/category-templates/dekorasyon/cover-1-6d5475.jpg',
    'elektronik':
        'https://cdn.vixrex.com/category-templates/elektronik/cover-3-3837b6.jpg',
    'kirtasiye':
        'https://cdn.vixrex.com/category-templates/kirtasiye/cover-1-91edf5.jpg',
  };

  test(
    'yedi perakende kategorisinin yedek kapagi VixRex R2 CDN uzerindedir',
    () {
      for (final entry in beklenenKapaklar.entries) {
        final gorselSeti = CategoryImageService.getFallbackImageSet(entry.key);

        expect(gorselSeti.coverImages, hasLength(1));
        expect(gorselSeti.coverImages.single.imageUrl, entry.value);
        expect(
          gorselSeti.galleryImages.single.imageUrl,
          startsWith('https://cdn.vixrex.com/category-templates/'),
        );
      }
    },
  );

  test(
    'eski hizmet kategorileri ve bilinmeyen anahtar butik R2 yedegine duser',
    () {
      for (final eskiAnahtar in [
        'kafe_lokanta',
        'kuafor',
        'teknik_servis',
        'berber',
        'oto_kuafor',
        'mobilya_dekorasyon',
      ]) {
        final gorselSeti = CategoryImageService.getFallbackImageSet(
          eskiAnahtar,
        );

        expect(
          gorselSeti.coverImages.single.imageUrl,
          beklenenKapaklar['butik'],
        );
      }

      final bilinmeyen = CategoryImageService.getFallbackImageSet(
        'bilinmeyen-kategori',
      );
      expect(bilinmeyen.coverImages.single.imageUrl, beklenenKapaklar['butik']);
    },
  );

  test('kategori etiketi buyuk harfle de gelse dogru R2 kapagini bulur', () {
    final gorselSeti = CategoryImageService.getFallbackImageSet('Giyim');

    expect(gorselSeti.coverImages.single.imageUrl, beklenenKapaklar['giyim']);
  });

  test('yedi perakende etiketi kendi kategori kimligine cozulur', () {
    expect(mapKategoriToKey('Giyim'), 'giyim');
    expect(mapKategoriToKey('Butik'), 'butik');
    expect(mapKategoriToKey('Gıda'), 'gida');
    expect(mapKategoriToKey('Kozmetik'), 'kozmetik');
    expect(mapKategoriToKey('Dekorasyon'), 'dekorasyon');
    expect(mapKategoriToKey('Elektronik'), 'elektronik');
    expect(mapKategoriToKey('Kırtasiye'), 'kirtasiye');
  });
}

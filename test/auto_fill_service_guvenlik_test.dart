import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vixrex/services/auto_fill_service.dart';

void main() {
  SupabaseClient istemciKur(
    Future<http.Response> Function(http.Request request) isleyici,
  ) {
    final istemci = SupabaseClient(
      'https://ornek.supabase.co',
      'anon-anahtar',
      httpClient: MockClient(isleyici),
    );
    addTearDown(istemci.dispose);
    return istemci;
  }

  test(
    'RPC hata verirse duz tablo yazimi denemeden durust hata doner',
    () async {
      final istekler = <http.Request>[];
      final istemci = istemciKur((istek) async {
        istekler.add(istek);
        return http.Response(
          '{"message":"sema hatasi","code":"XX000"}',
          500,
          request: istek,
          headers: {'content-type': 'application/json'},
        );
      });

      final sonuc = await AutoFillService.applyCategoryTemplate(
        storeId: 'magaza-1',
        categoryKey: 'giyim',
        editToken: 'gecersiz-jeton',
        client: istemci,
      );

      expect(sonuc.success, isFalse);
      expect(sonuc.error, isNotNull);
      expect(
        istekler.where((istek) => istek.url.path.contains('/rest/v1/stores')),
        isEmpty,
      );
      expect(
        istekler.where(
          (istek) =>
              istek.url.path.contains('/rest/v1/rpc/apply_category_template'),
        ),
        hasLength(1),
      );
    },
  );

  test('RPC error alani donerse hata nesnesi doner', () async {
    final istemci = istemciKur((istek) async {
      return http.Response(
        '{"error":"yetkisiz"}',
        200,
        request: istek,
        headers: {'content-type': 'application/json'},
      );
    });

    final sonuc = await AutoFillService.applyCategoryTemplate(
      storeId: 'magaza-1',
      categoryKey: 'butik',
      client: istemci,
    );

    expect(sonuc.success, isFalse);
    expect(sonuc.error, 'yetkisiz');
  });

  test('RPC basarili olursa alanlari uygulanan alanlara tasir', () async {
    final istemci = istemciKur((istek) async {
      return http.Response(
        '{"success":true,"cover":true,"logo":false,"gallery":true,"products":false,"image_count":4}',
        200,
        request: istek,
        headers: {'content-type': 'application/json'},
      );
    });

    final sonuc = await AutoFillService.applyCategoryTemplate(
      storeId: 'magaza-1',
      categoryKey: 'butik',
      client: istemci,
    );

    expect(sonuc.success, isTrue);
    expect(sonuc.error, isNull);
    expect(sonuc.appliedFields, ['kapak', 'galeri']);
    expect(sonuc.imageCount, 4);
  });

  test('yedi perakende kategorisinin urun adlari gercek Turkce adlardir', () {
    const anahtarlar = [
      'giyim',
      'butik',
      'gida',
      'kozmetik',
      'dekorasyon',
      'elektronik',
      'kirtasiye',
    ];
    final listeler = <List<String>>[];

    for (final anahtar in anahtarlar) {
      final adlar = AutoFillService.templateProductNames(anahtar);
      expect(adlar, hasLength(4));
      expect(adlar, everyElement(isNotEmpty));
      expect(adlar.any((ad) => ad.startsWith('Urun ')), isFalse);
      listeler.add(adlar);
    }

    expect(listeler.map((liste) => liste.join('|')).toSet(), hasLength(7));
  });

  test('eski hizmet kategorisi anahtari genel urun adlarina duser', () {
    expect(AutoFillService.templateProductNames('kuafor'), [
      'Urun 1',
      'Urun 2',
      'Urun 3',
      'Urun 4',
    ]);
    expect(AutoFillService.templateProductNames('teknik_servis'), [
      'Urun 1',
      'Urun 2',
      'Urun 3',
      'Urun 4',
    ]);
  });
}

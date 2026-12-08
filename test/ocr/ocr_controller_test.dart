import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:vixrex/controllers/ocr_controller.dart';
import 'package:vixrex/controllers/store_editor_controller.dart';
import 'package:vixrex/models/store_data.dart';
import 'package:vixrex/services/invoice_catalog/fatura_oku_servisi.dart';
import 'package:vixrex/services/invoice_catalog/fatura_urun_kaydi_servisi.dart';
import 'package:vixrex/services/store_local_storage_service.dart';

class _SahteEditor extends StoreEditorController {
  _SahteEditor() : super(initialData: StoreData(productCategories: []));

  @override
  PublishedVitrinInfo get publishedInfo => const PublishedVitrinInfo(
    slug: 'test-magaza',
    publicLink: 'https://vixrex.com/v/test-magaza',
    name: 'Test Magaza',
    editToken: 'edit-tok-123',
  );

  @override
  Future<void> reloadRemoteProducts() async {}
}

void main() {
  group('OcrController', () {
    test('OcrController olusturulabilir', () {
      final controller = OcrController(editorController: null);
      expect(controller, isNotNull);
      expect(controller.isProcessing, false);
      expect(controller.hasResult, false);
      expect(controller.errorMessage, isNull);
    });

    test('Sonuc yokken onaylama calismaz', () {
      final controller = OcrController(editorController: null);
      controller.approveProduct(0);
      expect(controller.hasResult, false);
    });

    test('Sonuc yokken reddetme calismaz', () {
      final controller = OcrController(editorController: null);
      controller.rejectProduct(0);
      expect(controller.hasResult, false);
    });

    test('Tumunu onaylama calisir', () {
      final controller = OcrController(editorController: null);
      controller.approveAll();
      expect(controller.hasResult, false);
    });

    test('Tumunu reddetme calisir', () {
      final controller = OcrController(editorController: null);
      controller.rejectAll();
      expect(controller.hasResult, false);
    });

    test('Sonucu temizleme calisir', () {
      final controller = OcrController(editorController: null);
      controller.clearResult();
      expect(controller.hasResult, false);
      expect(controller.errorMessage, isNull);
    });

    test('Hata mesajini temizleme calisir', () {
      final controller = OcrController(editorController: null);
      controller.clearError();
      expect(controller.errorMessage, isNull);
    });

    test('analyzeImage 202 yoklamasini tamamlar', () async {
      final editor = _SahteEditor();
      var pollSayisi = 0;
      var kayitSayisi = 0;
      final mockHttp = MockClient((request) async {
        if (request.url.path == '/api/fatura-oku') {
          return http.Response(
            jsonEncode({'hazirlaniyor': true, 'islemKimligi': 'islem-ctrl-1'}),
            202,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }
        final islemMi = request.url.path == '/api/fatura-islem';
        if (islemMi && request.method == 'GET') {
          pollSayisi += 1;
          if (pollSayisi == 1) {
            return http.Response(
              jsonEncode({'tamam': false, 'hazirlaniyor': true}),
              202,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }
          return http.Response(
            jsonEncode({
              'tamam': true,
              'islemKimligi': 'islem-ctrl-1',
              'tedarikci': 'Korkmaz',
              'tedarikciVergiNo': '9876543210',
              'satirlar': [
                {
                  'urunId': 'urun-sunucu-1',
                  'model': 'A332',
                  'ad': 'Korkmaz Caydanlik',
                  'adet': 2,
                  'guven': 0.9,
                  'sonuc': 'kanitli',
                  'katalog': {
                    'firma': 'Korkmaz',
                    'resmiAd': 'Korkmaz Tombik Caydanlik',
                    'marka': 'Korkmaz',
                    'izinDurumu': 'var',
                    'gorseller': ['https://cdn.vixrex.com/korkmaz.webp'],
                    'kaynak': 'https://korkmazstore.com.tr/a332',
                  },
                },
              ],
            }),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }
        if (request.url.path == '/api/fatura-urun-kaydi') {
          kayitSayisi += 1;
        }
        return http.Response(
          jsonEncode({'tamam': true, 'taslak': 1, 'satirlar': []}),
          200,
          headers: {'content-type': 'application/json; charset=utf-8'},
        );
      });

      final controller = OcrController(
        editorController: editor,
        faturaOkuServisi: FaturaOkuServisi(
          originOverride: 'https://vixrex-test.local',
          httpClient: mockHttp,
          pollInterval: const Duration(milliseconds: 5),
          bekle: (_) async {},
        ),
        faturaKaydiServisi: FaturaUrunKaydiServisi(
          originOverride: 'https://vixrex-test.local',
          httpClient: mockHttp,
        ),
      );

      await controller.analyzeImage(Uint8List.fromList([1, 2, 3]));
      await Future<void>.delayed(Duration.zero);
      expect(controller.isProcessing, isFalse);
      expect(controller.errorMessage, isNull);
      expect(controller.hasResult, isTrue);
      final urunAdi = controller.result!.products.single.name;
      expect(urunAdi, 'Korkmaz Tombik Caydanlik');
      expect(pollSayisi, 2);
      expect(kayitSayisi, 0);

      controller.dispose();
      editor.dispose();
    });

    test('dispose aktif 202 yoklamasini iptal eder', () async {
      final editor = _SahteEditor();
      final beklemeBasladi = Completer<void>();
      final controller = OcrController(
        editorController: editor,
        faturaOkuServisi: FaturaOkuServisi(
          originOverride: 'https://vixrex-test.local',
          pollInterval: const Duration(seconds: 30),
          httpClient: MockClient((request) async {
            if (request.url.path == '/api/fatura-oku') {
              if (!beklemeBasladi.isCompleted) beklemeBasladi.complete();
              return http.Response(
                jsonEncode({'hazirlaniyor': true, 'job_id': 'job-1'}),
                202,
                headers: {'content-type': 'application/json; charset=utf-8'},
              );
            }
            return http.Response(
              jsonEncode({'tamam': false, 'hazirlaniyor': true}),
              202,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }),
        ),
      );

      final islem = controller.analyzeImage(Uint8List.fromList([4, 5]));
      await beklemeBasladi.future;
      await Future<void>.delayed(const Duration(milliseconds: 10));
      controller.dispose();
      await islem.timeout(const Duration(seconds: 1));
      editor.dispose();
    });
  });
}

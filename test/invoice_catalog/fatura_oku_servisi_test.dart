import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:vixrex/models/invoice_product_draft.dart';
import 'package:vixrex/services/invoice_catalog/fatura_islem_servisi.dart';
import 'package:vixrex/services/invoice_catalog/fatura_oku_servisi.dart';

void main() {
  group('FaturaOkuServisi — telefonun tek okuma ucu çağrısı', () {
    test('fotoğrafı multipart olarak /api/fatura-oku uçuna gönderir', () async {
      late http.BaseRequest yakalanan;
      final servis = FaturaOkuServisi(
        originOverride: 'https://vixrex-test.local',
        httpClient: MockClient((request) async {
          yakalanan = request;
          return http.Response(
            jsonEncode({
              'tamam': true,
              'tedarikci': 'Seher Mensucat',
              'tedarikciVergiNo': '1234567890',
              'tedarikciAdres': 'İstanbul Güngören',
              'tedarikciSite': 'sehermensucat.com',
              'satirlar': [
                {
                  'hamSatir':
                      'ELT1302 Elit Erkek Elastan Sıfır Yaka '
                      '8681128321677 2 137,00 274,00',
                  'model': 'ELT1302',
                  'ad': 'Elit Erkek Elastan Sıfır Yaka',
                  'barkod': '8681128321677',
                  'varyant': 'Siyah',
                  'beden': 'L',
                  'adet': 2,
                  'alisBirimFiyat': 137,
                  'satirToplam': 274,
                  'guven': 0.9,
                  'katalog': {
                    'firma': 'Seher Mensucat',
                    'dayanak': 'kod',
                    'izinDurumu': 'bekliyor',
                    'resmiAd': 'ELT1302 Elit Erkek Elastan Sıfır Yaka Uzun Kol',
                    'marka': 'Tutku Elit',
                    'aciklama': '',
                    'gorseller': [
                      'https://cdn.myikas.com/1.webp',
                      'https://cdn.myikas.com/2.webp',
                      'https://cdn.myikas.com/3.webp',
                    ],
                    'kaynak': 'https://sehermensucat.com/elt1302',
                  },
                },
              ],
            }),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );

      final sonuc = await servis.oku(
        imageBytes: Uint8List.fromList([1, 2, 3, 4]),
        storeSlug: 'deneme-vitrin',
        editToken: 'token-1',
      );

      expect(yakalanan.method, 'POST');
      expect(yakalanan.url.path, '/api/fatura-oku');
      expect(
        yakalanan.headers['content-type'] ?? '',
        contains('multipart/form-data'),
      );
      final govdeMetni = (yakalanan as http.Request).body;
      expect(govdeMetni, contains('name="slug"'));
      expect(govdeMetni, contains('deneme-vitrin'));
      expect(govdeMetni, contains('name="editToken"'));
      expect(govdeMetni, contains('token-1'));
      expect(govdeMetni, contains('name="dosya"'));

      expect(sonuc.isSuccess, isTrue);
      final katalog = sonuc.data!;
      expect(katalog.products, hasLength(1));
      expect(katalog.invoiceDrafts, hasLength(1));
      final taslak = katalog.invoiceDrafts.single;
      expect(taslak.rawSourceLine, contains('137,00'));
      expect(taslak.supplierName?.value, 'Seher Mensucat');
      expect(taslak.supplierTaxOrTradeIdentifier?.value, '1234567890');
      expect(taslak.supplierAddress?.value, 'İstanbul Güngören');
      expect(taslak.supplierOfficialDomain?.value, 'sehermensucat.com');
    });

    test('PDF baytlarını fatura.pdf dosya adıyla iletir', () async {
      late http.Request yakalanan;
      final servis = FaturaOkuServisi(
        originOverride: 'https://vixrex-test.local',
        httpClient: MockClient((request) async {
          yakalanan = request;
          return http.Response(
            jsonEncode({
              'tamam': true,
              'satirlar': [
                {'ad': 'PDF Urun', 'adet': 1, 'guven': 0.8},
              ],
            }),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );

      final pdfBytes = Uint8List.fromList([
        0x25,
        0x50,
        0x44,
        0x46,
        0x2d,
        0x31,
        0x2e,
        0x34,
      ]);
      final sonuc = await servis.oku(
        imageBytes: pdfBytes,
        storeSlug: 'deneme-vitrin',
        editToken: 'token-1',
      );

      expect(sonuc.isSuccess, isTrue);
      expect(yakalanan.body, contains('filename="fatura.pdf"'));
    });

    test(
      'katalogda bulunan satır GERÇEKTEN strong kanıtla gelir — cihaz üstü OCR'
      ' yolundaki eski hata (hep weak) burada tekrar etmez',
      () async {
        final servis = FaturaOkuServisi(
          originOverride: 'https://vixrex-test.local',
          httpClient: MockClient((request) async {
            return http.Response(
              jsonEncode({
                'tedarikci': 'Seher Mensucat',
                'satirlar': [
                  {
                    'model': 'ELT1302',
                    'ad': 'Elit Erkek',
                    'barkod': '8681128321677',
                    'guven': 0.9,
                    'katalog': {
                      'firma': 'Seher Mensucat',
                      'dayanak': 'kod',
                      'izinDurumu': 'var',
                      'resmiAd':
                          'ELT1302 Elit Erkek Elastan Sıfır Yaka Uzun Kol',
                      'marka': 'Tutku Elit',
                      'aciklama': '',
                      'gorseller': ['https://cdn.myikas.com/1.webp'],
                      'kaynak': 'https://sehermensucat.com/elt1302',
                    },
                  },
                ],
              }),
              200,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }),
        );

        final sonuc = await servis.oku(
          imageBytes: Uint8List.fromList([1]),
          storeSlug: 'deneme-vitrin',
          editToken: 'token-1',
        );

        final taslak = sonuc.data!.invoiceDrafts.single;
        expect(taslak.supplierIdentityStrength, EvidenceStrength.strong);
        expect(taslak.productIdentityStrength, EvidenceStrength.strong);
        expect(taslak.normalizedName?.value, contains('ELT1302'));
        expect(taslak.imageCandidates, hasLength(1));
        expect(taslak.rightsStatus, RightsStatus.verifiedSupplierPermission);

        final urun = sonuc.data!.products.single;
        expect(urun.isInvoiceSource, isTrue);
        expect(urun.name, contains('ELT1302'));
      },
    );

    test('kesirli fatura miktarı korunur; stok adede yuvarlanmaz', () async {
      final servis = FaturaOkuServisi(
        originOverride: 'https://vixrex-test.local',
        httpClient: MockClient((request) async {
          return http.Response(
            jsonEncode({
              'tedarikci': 'Deneme Üretim',
              'satirlar': [
                {
                  'model': 'KG-5',
                  'ad': 'Peynir',
                  'adet': 2.5,
                  'birim': 'KG',
                  'guven': 0.9,
                  'katalog': null,
                },
              ],
            }),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );
      final sonuc = await servis.oku(
        imageBytes: Uint8List.fromList([1]),
        storeSlug: 'deneme-vitrin',
        editToken: 'token-1',
      );
      expect(sonuc.isSuccess, isTrue);
      final urun = sonuc.data!.products.single;
      final taslak = sonuc.data!.invoiceDrafts.single;
      expect(urun.documentQuantity, isNull);
      expect(urun.quantity, isNot(2));
      expect(urun.isApproved, isFalse);
      expect(taslak.quantity?.value, 2.5);
    });

    test('katalogda bulunamayan satır zayıf kalır, tahmin edilmez', () async {
      final servis = FaturaOkuServisi(
        originOverride: 'https://vixrex-test.local',
        httpClient: MockClient((request) async {
          return http.Response(
            jsonEncode({
              'satirlar': [
                {
                  'model': 'BILINMEYEN999',
                  'ad': 'Bilinmeyen ürün',
                  'guven': 0.4,
                  'katalog': null,
                },
              ],
            }),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );

      final sonuc = await servis.oku(
        imageBytes: Uint8List.fromList([1]),
        storeSlug: 'deneme-vitrin',
        editToken: 'token-1',
      );

      final taslak = sonuc.data!.invoiceDrafts.single;
      expect(taslak.supplierIdentityStrength, EvidenceStrength.weak);
      expect(taslak.productIdentityStrength, EvidenceStrength.weak);
      expect(taslak.normalizedName, isNull);
    });

    test(
      'vitrin yayınlanmamışsa (slug/editToken boş) ağa hiç çıkmaz',
      () async {
        var cagrildi = false;
        final servis = FaturaOkuServisi(
          httpClient: MockClient((request) async {
            cagrildi = true;
            return http.Response('{}', 200);
          }),
        );

        final sonuc = await servis.oku(
          imageBytes: Uint8List.fromList([1]),
          storeSlug: '',
          editToken: '',
        );

        expect(cagrildi, isFalse);
        expect(sonuc.isFailure, isTrue);
      },
    );

    test('sunucu hata dönerse anlaşılır mesajla başarısız olur', () async {
      final servis = FaturaOkuServisi(
        originOverride: 'https://vixrex-test.local',
        httpClient: MockClient((request) async {
          return http.Response(
            jsonEncode({'hata': 'Bu fotoğrafta ürün satırı bulunamadı.'}),
            422,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );

      final sonuc = await servis.oku(
        imageBytes: Uint8List.fromList([1]),
        storeSlug: 'deneme-vitrin',
        editToken: 'token-1',
      );

      expect(sonuc.isFailure, isTrue);
      expect(sonuc.failure?.message, contains('ürün satırı bulunamadı'));
    });

    test(
      'sunucunun kart hali, celiskisi ve islem kimligi telefonda aynen tasinir',
      () async {
        final servis = FaturaOkuServisi(
          originOverride: 'https://vixrex-test.local',
          httpClient: MockClient((request) async {
            return http.Response(
              jsonEncode({
                'tamam': true,
                'islemKimligi': 'islem-42',
                'satirlar': [
                  {
                    'model': 'TER0117',
                    'ad': 'Tutku Erkek Atlet',
                    'guven': 0.9,
                    'sonuc': 'celiski',
                    'katalog': null,
                    'celiski': {
                      'dayanak': 'barkod',
                      'adaylar': [
                        {
                          'ad': 'Tutku Erkek Atlet Siyah L',
                          'kaynak': 'https://sehermensucat.com/a',
                        },
                        {
                          'ad': 'Tutku Erkek Atlet Siyah XL',
                          'kaynak': 'https://sehermensucat.com/b',
                        },
                      ],
                    },
                  },
                  {
                    'model': 'YOK999',
                    'ad': 'Bilinmeyen ürün',
                    'guven': 0.9,
                    'sonuc': 'iz-yok',
                    'katalog': null,
                  },
                ],
              }),
              200,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }),
        );

        final sonuc = await servis.oku(
          imageBytes: Uint8List.fromList([1]),
          storeSlug: 'deneme-vitrin',
          editToken: 'token-1',
        );

        final katalog = sonuc.data!;
        expect(katalog.islemKimligi, 'islem-42');

        final celiskili = katalog.invoiceDrafts[0];
        expect(celiskili.etkinKartDurumu, KartDurumu.celiski);
        expect(celiskili.celiskiAdaylari, hasLength(2));
        expect(celiskili.celiskiDayanak, 'barkod');
        expect(celiskili.islemKimligi, 'islem-42');

        final izsiz = katalog.invoiceDrafts[1];
        expect(izsiz.etkinKartDurumu, KartDurumu.izYok);

        expect(
          katalog.invoiceDrafts.every(
            (taslak) =>
                taslak.stockConfirmed == (taslak.quantity?.value != null),
          ),
          isTrue,
        );
      },
    );

    test('ağ hatasında çökmez, anlaşılır hata döner', () async {
      final servis = FaturaOkuServisi(
        httpClient: MockClient(
          (request) async => throw Exception('bağlantı yok'),
        ),
      );

      final sonuc = await servis.oku(
        imageBytes: Uint8List.fromList([1]),
        storeSlug: 'deneme-vitrin',
        editToken: 'token-1',
      );

      expect(sonuc.isFailure, isTrue);
    });

    test('202 yanitinda /api/fatura-islem yoklar', () async {
      final yollar = <String>[];
      var yoklamaAdedi = 0;
      final servis = FaturaOkuServisi(
        originOverride: 'https://vixrex-test.local',
        pollInterval: const Duration(milliseconds: 5),
        bekle: (_) async {},
        httpClient: MockClient((request) async {
          yollar.add('${request.method} ${request.url.path}');
          if (request.url.path == '/api/fatura-oku') {
            return http.Response(
              jsonEncode({
                'tamam': false,
                'hazirlaniyor': true,
                'job_id': 'job-202-test',
                'asama': 'okunuyor',
              }),
              202,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }
          yoklamaAdedi += 1;
          expect(request.url.queryParameters['islemKimligi'], 'job-202-test');
          expect(request.headers['x-vixrex-edit-token'], 'token-1');
          if (yoklamaAdedi == 1) {
            return http.Response(
              jsonEncode({
                'tamam': false,
                'hazirlaniyor': true,
                'islemKimligi': 'job-202-test',
                'asama': 'kartlaniyor',
              }),
              202,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }
          if (yoklamaAdedi == 2) {
            return http.Response(
              jsonEncode({'hata': 'Yogunluk'}),
              429,
              headers: {
                'content-type': 'application/json; charset=utf-8',
                'retry-after': '1',
              },
            );
          }
          return http.Response(
            jsonEncode({
              'tamam': true,
              'islemKimligi': 'job-202-test',
              'tedarikci': 'Alize Yun',
              'satirlar': [
                {
                  'model': 'ALZ-10',
                  'ad': 'Alize Puffy',
                  'adet': 4,
                  'guven': 0.95,
                  'sonuc': 'kanitli',
                  'katalog': {
                    'firma': 'Alize',
                    'resmiAd': 'Alize Puffy El Orgusu',
                    'marka': 'Alize',
                    'izinDurumu': 'var',
                    'gorseller': ['https://cdn.vixrex.com/alize.webp'],
                    'kaynak': 'https://alize.gen.tr/puffy',
                  },
                },
              ],
            }),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );

      final sonuc = await servis.oku(
        imageBytes: Uint8List.fromList([9, 8, 7]),
        storeSlug: 'deneme-vitrin',
        editToken: 'token-1',
      );

      expect(sonuc.isSuccess, isTrue);
      expect(yoklamaAdedi, 3);
      expect(yollar.first, 'POST /api/fatura-oku');
      expect(sonuc.data!.islemKimligi, 'job-202-test');
      expect(sonuc.data!.products.single.name, 'Alize Puffy El Orgusu');
    });

    test('202 yoklamasinda kalici HTTP 500 firtina yaratmadan durur', () async {
      var yoklama = 0;
      final servis = FaturaOkuServisi(
        originOverride: 'https://vixrex-test.local',
        pollInterval: const Duration(milliseconds: 5),
        bekle: (_) async {},
        httpClient: MockClient((request) async {
          if (request.url.path == '/api/fatura-oku') {
            return http.Response(
              jsonEncode({'hazirlaniyor': true, 'islemKimligi': 'job-500'}),
              202,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }
          yoklama += 1;
          return http.Response(
            jsonEncode({'hata': 'Kalici sunucu hatasi'}),
            500,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );

      final sonuc = await servis.oku(
        imageBytes: Uint8List.fromList([1]),
        storeSlug: 'deneme-vitrin',
        editToken: 'token-1',
      );

      expect(sonuc.isFailure, isTrue);
      expect(yoklama, 1);
      expect(sonuc.failure?.message, 'Kalici sunucu hatasi');
    });

    test('202 zaman asiminda temiz hata doner', () async {
      final servis = FaturaOkuServisi(
        originOverride: 'https://vixrex-test.local',
        pollInterval: const Duration(milliseconds: 10),
        pollTimeout: const Duration(milliseconds: 25),
        bekle: (_) async {},
        httpClient: MockClient((request) async {
          if (request.url.path == '/api/fatura-oku') {
            return http.Response(
              jsonEncode({'hazirlaniyor': true, 'islemKimligi': 'job-timeout'}),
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
      );

      final sonuc = await servis.oku(
        imageBytes: Uint8List.fromList([1, 2]),
        storeSlug: 'deneme-vitrin',
        editToken: 'token-1',
      );

      expect(sonuc.isFailure, isTrue);
      expect(sonuc.failure?.message, contains('uzun sürdü'));
    });

    test('iptal edildiginde 202 yoklamasi aninda durur', () async {
      final iptal = FaturaBeklemeIptali();
      var yoklama = 0;
      final servis = FaturaOkuServisi(
        originOverride: 'https://vixrex-test.local',
        pollInterval: const Duration(milliseconds: 5),
        bekle: (_) async {
          iptal.iptalEt();
        },
        httpClient: MockClient((request) async {
          if (request.url.path == '/api/fatura-oku') {
            return http.Response(
              jsonEncode({'hazirlaniyor': true, 'islem_id': 'job-cancel'}),
              202,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }
          yoklama += 1;
          return http.Response('{}', 200);
        }),
      );

      final sonuc = await servis.oku(
        imageBytes: Uint8List.fromList([1]),
        storeSlug: 'deneme-vitrin',
        editToken: 'token-1',
        iptal: iptal,
      );

      expect(sonuc.isFailure, isTrue);
      expect(sonuc.failure, isA<FaturaBeklemeIptalHatasi>());
      expect(yoklama, 0);
    });
  });
}

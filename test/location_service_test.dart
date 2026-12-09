import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:vixrex/services/location_service.dart';

void main() {
  group('LocationResult', () {
    test('failure() isSuccess returns false', () {
      final result = LocationResult.failure('Konum alinamadi.');
      expect(result.isSuccess, isFalse);
      expect(result.errorMessage, 'Konum alinamadi.');
      expect(result.position, isNull);
    });
  });

  group('LocationService.buildAccuracyMessage', () {
    test('success message for <= 10m', () {
      final message = LocationService.buildAccuracyMessage(10);
      expect(message, contains('10'));
      expect(message, contains('basariyla'));
      expect(message, isNot(contains('hata payi yuksek')));
    });

    // 2026-08-07: esik 10'dan 100 metreye cikti. 10 metre yalniz yerel
    // GPS donanimiyla tutturulur; tarayici konumu telefonda bile 20-60
    // metre sapar. Eski esikle adres cozumleme adimina HIC ulasilamiyordu.
    test('warning message beyond the accepted threshold', () {
      final message = LocationService.buildAccuracyMessage(320);
      expect(message, contains('320'));
      expect(message, contains('isaret bekletildi'));
      expect(message, contains('TELEFONDAN'));
    });

    test('edge case: just past the threshold shows warning', () {
      final message = LocationService.buildAccuracyMessage(
        LocationService.maxAcceptedAccuracyMeters + 0.1,
      );
      expect(message, contains('isaret bekletildi'));
    });

    test('browser-grade accuracy is accepted', () {
      // Telefon tarayicisindan gelen tipik deger. Eskiden reddediliyordu.
      final message = LocationService.buildAccuracyMessage(45);
      expect(message, contains('basariyla'));
    });

    test('builds free Google Maps search uri', () {
      final uri = LocationService.buildGoogleMapsSearchUri(41.01, 29.02);
      expect(uri.toString(), contains('www.google.com/maps/search'));
      expect(uri.queryParameters['api'], '1');
      expect(uri.queryParameters['query'], '41.01,29.02');
    });

    test('builds free Google Maps directions uri', () {
      final uri = LocationService.buildGoogleMapsDirectionsUri(41.01, 29.02);
      expect(uri.toString(), contains('www.google.com/maps/dir'));
      expect(uri.queryParameters['api'], '1');
      expect(uri.queryParameters['destination'], '41.01,29.02');
    });
  });

  group('LocationService.getAddressFromCoordinates', () {
    test('calls vixrex reverse-geocode proxy and parses konum JSON', () async {
      late http.BaseRequest captured;
      final service = LocationService(
        httpClient: MockClient((request) async {
          captured = request;
          return http.Response.bytes(
            utf8.encode(
              jsonEncode({
                'konum': {
                  'provinceName': 'İstanbul',
                  'districtName': 'Kadıköy',
                  'address':
                      'Osmanağa Mahallesi, Altıyol Meydanı, Kadıköy, İstanbul',
                },
                'attribution': '© OpenStreetMap contributors',
              }),
            ),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );

      final address = await service.getAddressFromCoordinates(40.9905, 29.0292);

      expect(captured.method, 'GET');
      expect(captured.url.host, 'vixrex.com');
      expect(captured.url.path, '/api/location/reverse-geocode');
      expect(captured.url.queryParameters['lat'], '40.990500');
      expect(captured.url.queryParameters['lng'], '29.029200');
      expect(address, 'Osmanağa Mahallesi, Altıyol Meydanı, Kadıköy, İstanbul');
    });

    test(
      'appends districtName and provinceName if missing in address',
      () async {
        final service = LocationService(
          originOverride: 'https://vixrex-test.local',
          httpClient: MockClient((request) async {
            return http.Response.bytes(
              utf8.encode(
                jsonEncode({
                  'konum': {
                    'provinceName': 'İstanbul',
                    'districtName': 'Ümraniye',
                    'address': 'Adem Yavuz Mahallesi, Alemdağ Caddesi',
                  },
                }),
              ),
              200,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }),
        );

        final address = await service.getAddressFromCoordinates(
          41.0165,
          29.1248,
        );

        expect(
          address,
          'Adem Yavuz Mahallesi, Alemdağ Caddesi, Ümraniye, İstanbul',
        );
      },
    );

    test('returns null on non-200 proxy response', () async {
      final service = LocationService(
        httpClient: MockClient((request) async {
          return http.Response.bytes(
            utf8.encode(jsonEncode({'hata': 'Adres çözümlenemedi.'})),
            422,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );

      final address = await service.getAddressFromCoordinates(0.0, 0.0);
      expect(address, isNull);
    });
  });
}

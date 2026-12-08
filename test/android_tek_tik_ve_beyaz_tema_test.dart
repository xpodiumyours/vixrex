import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:vixrex/repositories/business_ownership_repository.dart';
import 'package:vixrex/services/business_ownership_service.dart';
import 'package:vixrex/services/play_store_native_bridge_service.dart';
import 'package:vixrex/theme/app_colors.dart';
import 'package:vixrex/theme/app_theme.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('Android tek-tık Google eşitleme, beyaz tema ve Play köprüsü', () {
    test('uygulama beyaz zemin, #147DFF mavi ve Outfit temasını kullanır', () {
      expect(AppColors.bgEditor, const Color(0xFFFFFFFF));
      expect(AppColors.surface, const Color(0xFFFFFFFF));
      expect(AppColors.primary, const Color(0xFF147DFF));

      final theme = AppTheme.light(SystemUiOverlayStyle.dark);
      expect(theme.brightness, Brightness.light);
      expect(theme.scaffoldBackgroundColor, const Color(0xFFFFFFFF));
      expect(theme.colorScheme.primary, const Color(0xFF147DFF));
      expect(theme.textTheme.bodyMedium?.fontFamily, isNull);
    });

    test(
      'BusinessOwnershipService ortak /api/account/google-business-sync '
      'one_click ucunu çağırır ve çoklu şube seçimini tamamlar',
      () async {
        final gonderilenler = <Map<String, dynamic>>[];
        final mockClient = MockClient((request) async {
          expect(request.method, 'POST');
          expect(request.url.path, '/api/account/google-business-sync');
          expect(request.headers['authorization'], 'Bearer sb-jwt-token');
          final govde = Map<String, dynamic>.from(
            jsonDecode(request.body) as Map,
          );
          gonderilenler.add(govde);
          if (govde['locationName'] == null) {
            return http.Response(
              jsonEncode({
                'code': 'MULTIPLE_LOCATIONS',
                'candidates': [
                  {
                    'name': 'locations/101',
                    'title': 'Mercan Ticaret Merkez',
                    'address': 'Fatih / İstanbul',
                    'placeId': 'ChIJ123',
                  },
                  {
                    'name': 'locations/202',
                    'title': 'Mercan Ticaret Şube',
                    'address': 'Kadıköy / İstanbul',
                    'placeId': 'ChIJ456',
                  },
                ],
              }),
              409,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }
          return http.Response(
            jsonEncode({
              'ok': true,
              'matchedLocationTitle': 'Mercan Ticaret Merkez',
              'mapsUrl':
                  'https://www.google.com/maps/search/?api=1&'
                  'query=Mercan&query_place_id=ChIJ123',
              'push': {'placeActionCreated': true},
            }),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        });

        final repository = BusinessOwnershipRepository(
          httpClient: mockClient,
          originOverride: 'https://vixrex-test.local',
          sessionAccessTokenGetter: () => 'sb-jwt-token',
        );
        var tokenIstekSayisi = 0;
        final service = BusinessOwnershipService(
          repository: repository,
          providerTokenGetter: () async {
            tokenIstekSayisi += 1;
            return 'google-oauth-token';
          },
        );

        const status = BusinessOwnershipStatus(
          storeId: 'store-1',
          storeSlug: 'mercan-ticaret',
          storeName: 'Mercan Ticaret',
          isVerified: false,
        );

        final ilkAdim = await service.syncOneClick(status);
        expect(ilkAdim.isSuccess, isTrue);
        expect(ilkAdim.data!.requiresSelection, isTrue);
        expect(ilkAdim.data!.candidates, hasLength(2));

        final ikinciAdim = await service.syncOneClick(
          status,
          locationName: 'locations/101',
        );
        expect(ikinciAdim.isSuccess, isTrue);
        expect(ikinciAdim.data!.completed, isTrue);
        expect(ikinciAdim.data!.placeActionCreated, isTrue);
        expect(tokenIstekSayisi, 1);
        expect(gonderilenler, hasLength(2));
        expect(gonderilenler[0]['direction'], 'one_click');
        expect(gonderilenler[1]['locationName'], 'locations/101');
      },
    );

    test(
      'PlayStoreNativeBridgeService WhatsApp PDF paylaşımını, Install Referrer '
      've In-App Review çağrılarını taşır',
      () async {
        debugDefaultTargetPlatformOverride = TargetPlatform.android;
        const channel = MethodChannel('com.vixrex.app/native_bridge_test');
        final messenger =
            TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;

        messenger.setMockMethodCallHandler(channel, (call) async {
          switch (call.method) {
            case 'consumeSharedInvoiceFiles':
              return [
                {
                  'name': 'whatsapp-efatura.pdf',
                  'mimeType': 'application/pdf',
                  'bytes': Uint8List.fromList([0x25, 0x50, 0x44, 0x46, 0x2d]),
                },
              ];
            case 'getInstallReferrer':
              return {
                'installReferrer': 'utm_source=google-play&utm_medium=organic',
                'referrerClickTimestampSeconds': 1700000100,
                'installBeginTimestampSeconds': 1700000120,
              };
            case 'requestInAppReview':
              return true;
          }
          return null;
        });

        addTearDown(() {
          messenger.setMockMethodCallHandler(channel, null);
          debugDefaultTargetPlatformOverride = null;
        });

        final bridge = PlayStoreNativeBridgeService(channel: channel);
        final files = await bridge.consumeSharedInvoiceFiles();
        expect(files, hasLength(1));
        expect(files.single.fileName, 'whatsapp-efatura.pdf');
        expect(files.single.mimeType, 'application/pdf');
        expect(files.single.bytes.first, 0x25);

        final referrer = await bridge.getInstallReferrer();
        expect(referrer, isNotNull);
        expect(referrer!.installReferrer, contains('utm_source=google-play'));

        final reviewed = await bridge.requestInAppReview();
        expect(reviewed, isTrue);
      },
    );
  });
}

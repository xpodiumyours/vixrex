import 'dart:convert';

import 'package:flutter/foundation.dart';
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

  group('Android tek-tık Google eşitleme ve Play köprüsü', () {
    test('koyu lacivert zemin, #147DFF mavi ve Outfit temasını kullanır', () {
      expect(AppColors.bgEditor, const Color(0xFF050B1A));
      expect(AppColors.surface, const Color(0xFF0B1730));
      expect(AppColors.primary, const Color(0xFF147DFF));

      final theme = AppTheme.dark(SystemUiOverlayStyle.light);
      expect(theme.brightness, Brightness.dark);
      expect(theme.scaffoldBackgroundColor, const Color(0xFF050B1A));
      expect(theme.colorScheme.primary, const Color(0xFF147DFF));
      expect(theme.textTheme.bodyMedium?.fontFamily, 'Outfit');
    });

    test(
      'BusinessOwnershipRepository.getStatus stores.user_id yerine bootstrap_owner_state kullanır',
      () async {
        var rpcSayisi = 0;
        final anonRepo = BusinessOwnershipRepository(
          hasPermanentUserGetter: () => false,
          ownerBootstrapFetcher: () async {
            rpcSayisi += 1;
            return {'has_store': true};
          },
        );
        final anonStatus = await anonRepo.getStatus(
          preferredSlug: 'aymira-giyim',
        );
        expect(anonStatus.hasPublishedStore, isFalse);
        expect(anonStatus.isVerified, isFalse);
        expect(rpcSayisi, 0);

        await expectLater(
          () => anonRepo.syncOneClickWithGoogle(
            storeSlug: 'aymira-giyim',
            providerToken: 'google-token',
          ),
          throwsA(
            isA<BusinessOwnershipException>().having(
              (err) => err.message,
              'message',
              'Önce hesabınızı Google ile bağlayın.',
            ),
          ),
        );

        final taslakRepo = BusinessOwnershipRepository(
          hasPermanentUserGetter: () => true,
          ownerBootstrapFetcher:
              () async => {
                'has_store': true,
                'is_published': false,
                'slug': 'aymira-giyim',
                'name': 'Aymira Giyim',
              },
        );
        final taslakStatus = await taslakRepo.getStatus();
        expect(taslakStatus.hasPublishedStore, isFalse);

        final yayinliRepo = BusinessOwnershipRepository(
          hasPermanentUserGetter: () => true,
          ownerBootstrapFetcher:
              () async => {
                'has_store': true,
                'is_published': true,
                'slug': 'aymira-giyim',
                'name': 'Aymira Giyim',
                'store_data': {
                  'id': 'store-aymira-1',
                  'business_verified_at': '2026-12-09T09:00:00Z',
                },
              },
        );

        final yayinliStatus = await yayinliRepo.getStatus();
        expect(yayinliStatus.hasPublishedStore, isTrue);
        expect(yayinliStatus.storeId, 'store-aymira-1');
        expect(yayinliStatus.storeSlug, 'aymira-giyim');
        expect(yayinliStatus.storeName, 'Aymira Giyim');
        expect(yayinliStatus.isVerified, isTrue);

        final farkliSlugStatus = await yayinliRepo.getStatus(
          preferredSlug: 'baska-magaza',
        );
        expect(farkliSlugStatus.hasPublishedStore, isFalse);
      },
    );

    test('BusinessOwnershipService one_click eşitlemeyi tamamlar', () async {
      const mapsUrl = 'https://www.google.com/maps/search/?api=1&query=Mercan';
      final gonderilenler = <Map<String, dynamic>>[];
      final mockClient = MockClient((request) async {
        expect(request.method, 'POST');
        expect(request.url.path, '/api/account/google-business-sync');
        expect(request.headers['authorization'], 'Bearer sb-jwt-token');
        final decoded = jsonDecode(request.body) as Map;
        final govde = Map<String, dynamic>.from(decoded);
        gonderilenler.add(govde);
        if (govde['locationName'] == null) {
          return http.Response(
            jsonEncode({
              'tamam': false,
              'sebep': 'MULTIPLE_LOCATIONS',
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
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }
        return http.Response(
          jsonEncode({
            'tamam': true,
            'storeName': 'Mercan Ticaret Merkez',
            'googleBusinessLink': mapsUrl,
            'placeActionSynced': true,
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
      expect(ikinciAdim.data!.matchedLocationTitle, 'Mercan Ticaret Merkez');
      expect(ikinciAdim.data!.mapsUrl, mapsUrl);
      expect(ikinciAdim.data!.placeActionCreated, isTrue);
      expect(tokenIstekSayisi, 1);
      expect(gonderilenler, hasLength(2));
      expect(gonderilenler[0]['direction'], 'one_click');
      expect(gonderilenler[1]['locationName'], 'locations/101');
    });

    test(
      'PlayStoreNativeBridgeService soğuk açılış WhatsApp PDF tamponunu ve çoklu dinleyiciyi korur',
      () async {
        debugDefaultTargetPlatformOverride = TargetPlatform.android;
        const channel = MethodChannel('com.vixrex.app/native_bridge_test');
        final binding = TestDefaultBinaryMessengerBinding.instance;
        final messenger = binding.defaultBinaryMessenger;
        var nativeQueue = <Map<String, Object>>[
          {
            'name': 'DOC-20261209-WA0001',
            'mimeType': 'application/octet-stream',
            'bytes': Uint8List.fromList([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]),
          },
        ];

        messenger.setMockMethodCallHandler(channel, (call) async {
          if (call.method == 'hasPendingSharedInvoiceFiles') {
            return nativeQueue.isNotEmpty;
          }
          if (call.method == 'consumeSharedInvoiceFiles') {
            final copy = List<Map<String, Object>>.from(nativeQueue);
            nativeQueue = <Map<String, Object>>[];
            return copy;
          }
          if (call.method == 'getInstallReferrer') {
            return {
              'installReferrer': 'utm_source=google-play&utm_medium=organic',
              'referrerClickTimestampSeconds': 1700000100,
              'installBeginTimestampSeconds': 1700000120,
            };
          }
          if (call.method == 'requestInAppReview') {
            return true;
          }
          return null;
        });

        addTearDown(() {
          messenger.setMockMethodCallHandler(channel, null);
          debugDefaultTargetPlatformOverride = null;
        });

        final bridge = PlayStoreNativeBridgeService(channel: channel);
        expect(await bridge.hasPendingSharedInvoiceFiles(), isTrue);

        final files = await bridge.consumeSharedInvoiceFiles();
        expect(files, hasLength(1));
        expect(files.single.fileName, 'DOC-20261209-WA0001.pdf');
        expect(files.single.mimeType, 'application/pdf');
        expect(files.single.bytes.first, 0x25);
        expect(await bridge.hasPendingSharedInvoiceFiles(), isFalse);
        expect(await bridge.consumeSharedInvoiceFiles(), isEmpty);

        var landingSignals = 0;
        var shellSignals = 0;
        void landingListener() => landingSignals += 1;
        void shellListener() => shellSignals += 1;

        bridge.addSharedInvoiceListener(landingListener);
        bridge.addSharedInvoiceListener(shellListener);
        bridge.removeSharedInvoiceListener(landingListener);

        final codec = const StandardMethodCodec();
        await messenger.handlePlatformMessage(
          channel.name,
          codec.encodeMethodCall(
            const MethodCall('onSharedInvoiceAvailable', null),
          ),
          (_) {},
        );
        expect(landingSignals, 0);
        expect(shellSignals, 1);

        final referrer = await bridge.getInstallReferrer();
        expect(referrer, isNotNull);
        expect(referrer!.installReferrer, contains('utm_source=google-play'));

        final reviewed = await bridge.requestInAppReview();
        expect(reviewed, isTrue);
      },
    );
  });
}

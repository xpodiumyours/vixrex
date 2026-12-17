import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vixrex/controllers/store_editor_controller.dart';
import 'package:vixrex/models/landing_demo_profile.dart';
import 'package:vixrex/models/store_data.dart';
import 'package:vixrex/services/store_local_storage_service.dart';
import 'package:vixrex/widgets/landing/landing_hero_mockup.dart';
import 'package:vixrex/widgets/landing/landing_template_card.dart';
import 'package:vixrex/widgets/landing/landing_template_catalog.dart';
import 'package:vixrex/widgets/landing/phone_mockup.dart';
import 'package:vixrex/widgets/vitrin_store_card.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    StoreLocalStorageService.resetCache();
  });

  testWidgets('VitrinStoreCard kapak gorseli ResizeImage kullanir', (
    tester,
  ) async {
    final store = StoreData(
      name: 'Test Magazasi',
      description: 'Aciklama',
      kategori: 'Giyim',
      whatsapp: '05551234567',
      address: 'Adres',
      slug: 'test-magazasi',
      shelfImageUrl: 'https://example.com/kapak.jpg',
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SizedBox(
            width: 400,
            height: 700,
            child: VitrinStoreCard(
              store: store,
              isExample: false,
              isFavorited: false,
              isOwnStore: false,
              onTap: () {},
              onFavoritePressed: () {},
              onWhatsAppPressed: () {},
            ),
          ),
        ),
      ),
    );

    final images = tester.widgetList<Image>(find.byType(Image)).toList();
    expect(images, isNotEmpty);
    for (final image in images) {
      final provider = image.image;
      expect(provider, isA<ResizeImage>());
      final resized = provider as ResizeImage;
      expect((resized.width ?? 0) > 0, isTrue);
    }
  });

  testWidgets('VitrinStoreCard bos kapak ile cokmeden render olur', (
    tester,
  ) async {
    final store = StoreData(
      name: 'Bos Kapak',
      description: 'Aciklama',
      kategori: 'Kafe',
      whatsapp: '05551234567',
      address: 'Adres',
      slug: 'bos-kapak',
      shelfImageUrl: '',
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SizedBox(
            width: 400,
            height: 700,
            child: VitrinStoreCard(
              store: store,
              isExample: false,
              isFavorited: false,
              isOwnStore: false,
              onTap: () {},
              onFavoritePressed: () {},
              onWhatsAppPressed: () {},
            ),
          ),
        ),
      ),
    );

    expect(find.text('Bos Kapak'), findsOneWidget);
    expect(find.byType(Image), findsNothing);
  });

  testWidgets('PhoneMockup gorselleri ResizeImage kullanir', (tester) async {
    const profile = HeroDemoProfile(
      name: 'Test',
      category: 'Kafe',
      status: 'Acik',
      description: 'Aciklama',
      icon: Icons.store,
      accentColor: Colors.blue,
      badgeIcon: Icons.star,
      badgeText: 'Rozet',
      secondaryBadgeIcon: Icons.phone,
      secondaryBadgeText: 'Ara',
      actions: [],
      links: [],
      coverImageUrl: 'https://example.com/cover.jpg',
      galleryImages: [
        'https://example.com/g1.jpg',
        'https://example.com/g2.jpg',
      ],
    );

    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SizedBox(
            width: 400,
            height: 800,
            child: PhoneMockup(profile: profile),
          ),
        ),
      ),
    );

    final images = tester.widgetList<Image>(find.byType(Image)).toList();
    expect(images.length, greaterThanOrEqualTo(2));
    for (final image in images) {
      final provider = image.image;
      expect(provider, isA<ResizeImage>());
      final resized = provider as ResizeImage;
      expect((resized.width ?? 0) > 0, isTrue);
    }
  });

  testWidgets('LandingTemplateCatalog gorselleri ResizeImage kullanir', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: LandingTemplateCatalog(onNavigateToAuth: (_) {}),
          ),
        ),
      ),
    );

    for (var i = 0; i < 20; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }

    final card = find.byType(TemplateCard).first;
    await tester.ensureVisible(card);
    await tester.tap(card, warnIfMissed: false);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));

    final images = tester.widgetList<Image>(find.byType(Image)).toList();
    final katalogResimleri =
        images
            .map((image) => image.image)
            .whereType<ResizeImage>()
            .where((provider) => provider.width == 480)
            .toList();
    expect(katalogResimleri, isNotEmpty);
  });

  testWidgets(
    'LandingHeroMockup disableAnimations acikken cokmeden render olur',
    (tester) async {
      const profiles = [
        HeroDemoProfile(
          name: 'Test',
          category: 'Kafe',
          status: 'Acik',
          description: 'Aciklama',
          icon: Icons.store,
          accentColor: Colors.blue,
          badgeIcon: Icons.star,
          badgeText: 'Rozet',
          secondaryBadgeIcon: Icons.phone,
          secondaryBadgeText: 'Ara',
          actions: [],
          links: [],
          coverImageUrl: 'https://example.com/cover.jpg',
          galleryImages: [],
        ),
      ];
      final controller = StoreEditorController();
      final animController = AnimationController(
        vsync: tester,
        duration: const Duration(seconds: 2),
      );
      addTearDown(animController.dispose);
      addTearDown(controller.dispose);

      await tester.pumpWidget(
        MaterialApp(
          home: MediaQuery(
            data: const MediaQueryData(
              size: Size(800, 1200),
              disableAnimations: true,
            ),
            child: Scaffold(
              body: SingleChildScrollView(
                child: LandingHeroMockup(
                  animController: animController,
                  activeProfileIndex: 0,
                  heroDemoProfiles: profiles,
                  onNavigateToPreview: () {},
                  isMockupChatOpen: false,
                  onCloseMockupChat: () {},
                  editorController: controller,
                  editorInitialization: Future<void>.value(),
                ),
              ),
            ),
          ),
        ),
      );

      await tester.pump();
      expect(find.byType(LandingHeroMockup), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}

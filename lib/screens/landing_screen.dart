import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:vixrex/config/public_site_config.dart';
import 'package:vixrex/models/landing_demo_profile.dart';
import 'package:vixrex/services/category_image_service.dart';
import 'package:vixrex/theme/app_colors.dart';
import 'package:vixrex/widgets/landing/landing_hero_section.dart';
import 'package:vixrex/widgets/landing/landing_value_band.dart';
import 'package:vixrex/widgets/landing/landing_features_section.dart';
import 'package:vixrex/widgets/landing/landing_comparison_section.dart';
import 'package:vixrex/widgets/landing/landing_trust_band.dart';
import 'package:vixrex/widgets/landing/landing_steps_section.dart';
import 'package:vixrex/widgets/landing/landing_bottom_cta.dart';
import 'package:vixrex/widgets/landing/landing_template_catalog.dart';
import 'package:vixrex/widgets/chatbot_badge.dart';
import 'package:vixrex/config/app_router.dart';
import 'package:vixrex/services/store_local_storage_service.dart';
import 'package:vixrex/services/store_publish_service.dart';
import 'package:vixrex/services/vixrex_profile_snapshot.dart';
import 'package:vixrex/services/play_store_native_bridge_service.dart';
import 'package:vixrex/services/vixrex_session_controller.dart';

class LandingScreen extends StatefulWidget {
  const LandingScreen({super.key});

  @override
  State<LandingScreen> createState() => _LandingScreenState();
}

class _LandingScreenState extends State<LandingScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _animController;
  int _activeProfileIndex = 0;
  bool _isMockupChatOpen = false;
  final ScrollController _landingScrollController = ScrollController();
  bool _hasSavedVitrin = false;
  bool _isCheckingSavedVitrin = true;
  bool _routingSharedInvoice = false;
  VixRexProfileSnapshot? _vixrexSnapshot;
  final TextEditingController _storeNameController = TextEditingController();

  // Vixrex Asistan'ın TEK oturumu — landing'deki kompakt sohbet de
  // HomeShell'deki sohbetle AYNI controller'ı kullanır (bkz.
  // VixRexSessionController). Sohbet nereden açılırsa açılsın kaldığı
  // yerden devam eder, ekran değişince sıfırlanmaz.
  final Future<void> _editorInitialization =
      VixRexSessionController.ensureInitialized();

  /// Kategori sablonlarindan yuklenen galeri gorselleri cache'i
  final Map<String, List<String>> _categoryGalleryCache = {};
  // ignore: unused_field
  bool _isLoadingGalleryImages = false;

  static List<HeroDemoProfile> _heroDemoProfiles = [
    HeroDemoProfile(
      name: 'Aymira Giyim',
      category: 'KADIN GİYİM / BUTİK',
      status: 'AÇIK',
      description: 'Yeni sezon reyonları ve mağaza fotoğrafları tek vitrinde.',
      icon: Icons.checkroom_rounded,
      accentColor: const Color(0xFFFF5A1F),
      badgeIcon: Icons.photo_library_rounded,
      badgeText: 'Galeri',
      secondaryBadgeIcon: Icons.qr_code_2_rounded,
      secondaryBadgeText: 'QR kod',
      actions: [
        const HeroDemoAction(Icons.chat_bubble_rounded, Color(0xFF25D366)),
        const HeroDemoAction(Icons.camera_alt_rounded, Color(0xFFE1306C)),
      ],
      links: [
        const HeroDemoLink(
          'Vitrin galerisi',
          'Raf ve reyon fotoğrafları',
          Icons.photo_library_rounded,
          Color(0xFFFF5A1F),
        ),
        const HeroDemoLink(
          'Trendyol',
          'Mağazayı ziyaret edin',
          Icons.shopping_bag_rounded,
          Color(0xFFF27A1A),
        ),
      ],
      coverImageUrl:
          'https://cdn.vixrex.com/category-templates/giyim/cover-1-2b2b0a.jpg',
      galleryImages: [
        'https://cdn.vixrex.com/category-templates/giyim/product-1-68eaa9.jpg',
        'https://cdn.vixrex.com/category-templates/giyim/product-2-030a80.jpg',
        'https://cdn.vixrex.com/category-templates/giyim/product-3-40b9e3.jpg',
      ],
      templateCategoryKey: 'giyim',
    ),
    HeroDemoProfile(
      name: 'Atmosfer Butik',
      category: 'BUTİK / AKSESUAR',
      status: 'AÇIK',
      description: 'Seçkin tasarımlar ve aksesuar koleksiyonu tek vitrinde.',
      icon: Icons.shopping_bag_rounded,
      accentColor: const Color(0xFFCA8A04),
      badgeIcon: Icons.photo_library_rounded,
      badgeText: 'Koleksiyon',
      secondaryBadgeIcon: Icons.qr_code_2_rounded,
      secondaryBadgeText: 'QR kod',
      actions: [
        const HeroDemoAction(Icons.chat_bubble_rounded, Color(0xFF25D366)),
        const HeroDemoAction(Icons.camera_alt_rounded, Color(0xFFE1306C)),
      ],
      links: [
        const HeroDemoLink(
          'Yeni koleksiyon',
          'Butik ürünleri',
          Icons.shopping_bag_rounded,
          Color(0xFFCA8A04),
        ),
        const HeroDemoLink(
          'Rafta ayırt',
          'Mağazada yerinde incele',
          Icons.storefront_rounded,
          Color(0xFF147DFF),
        ),
      ],
      coverImageUrl:
          'https://cdn.vixrex.com/category-templates/butik/cover-1-69582d.jpg',
      galleryImages: [
        'https://cdn.vixrex.com/category-templates/butik/product-1-e2382f.jpg',
        'https://cdn.vixrex.com/category-templates/butik/product-2-0ec1ae.jpg',
        'https://cdn.vixrex.com/category-templates/butik/product-4-d1c245.jpg',
      ],
      templateCategoryKey: 'butik',
    ),
    HeroDemoProfile(
      name: 'Atölye Ev & Dekorasyon',
      category: 'EV & DEKORASYON',
      status: 'AÇIK',
      description:
          'El yapımı dekorasyon ürünleri ve mağaza rafları tek vitrinde.',
      icon: Icons.weekend_rounded,
      accentColor: const Color(0xFF0D9488),
      badgeIcon: Icons.photo_library_rounded,
      badgeText: 'Galeri',
      secondaryBadgeIcon: Icons.qr_code_2_rounded,
      secondaryBadgeText: 'QR kod',
      actions: [
        const HeroDemoAction(Icons.chat_bubble_rounded, Color(0xFF25D366)),
        const HeroDemoAction(Icons.location_on_rounded, Color(0xFF147DFF)),
      ],
      links: [
        const HeroDemoLink(
          'Ürün vitrini',
          'Sofra ve dekor reyonları',
          Icons.weekend_rounded,
          Color(0xFF0D9488),
        ),
        const HeroDemoLink(
          'Rafta ayırt',
          'Gelmeden ürünün ayrılsın',
          Icons.storefront_rounded,
          Color(0xFF147DFF),
        ),
      ],
      coverImageUrl:
          'https://cdn.vixrex.com/category-templates/dekorasyon/cover-1-6d5475.jpg',
      galleryImages: [
        'https://cdn.vixrex.com/category-templates/dekorasyon/product-2-c2edd0.jpg',
        'https://cdn.vixrex.com/category-templates/dekorasyon/product-4-a4c318.jpg',
        'https://cdn.vixrex.com/category-templates/dekorasyon/gallery-5-e6bd5b.jpg',
      ],
      templateCategoryKey: 'dekorasyon',
    ),
    HeroDemoProfile(
      name: 'Duru Kozmetik',
      category: 'KOZMETİK / CİLT BAKIMI',
      status: 'AÇIK',
      description: 'Cilt bakımı ve makyaj ürünleri barkodla vitrinde.',
      icon: Icons.face_retouching_natural_rounded,
      accentColor: const Color(0xFFDB2777),
      badgeIcon: Icons.photo_library_rounded,
      badgeText: 'Ürünler',
      secondaryBadgeIcon: Icons.qr_code_2_rounded,
      secondaryBadgeText: 'QR kod',
      actions: [
        const HeroDemoAction(Icons.chat_bubble_rounded, Color(0xFF25D366)),
        const HeroDemoAction(Icons.camera_alt_rounded, Color(0xFFE1306C)),
      ],
      links: [
        const HeroDemoLink(
          'Ürün kataloğu',
          'Cilt bakım ve kozmetik reyonu',
          Icons.face_retouching_natural_rounded,
          Color(0xFFDB2777),
        ),
        const HeroDemoLink(
          'Rafta ayırt',
          'Ürün mağazada hazır beklesin',
          Icons.storefront_rounded,
          Color(0xFF147DFF),
        ),
      ],
      coverImageUrl:
          'https://cdn.vixrex.com/category-templates/kozmetik/cover-2-fbb6b3.jpg',
      galleryImages: [
        'https://cdn.vixrex.com/category-templates/kozmetik/product-1-a0725d.jpg',
        'https://cdn.vixrex.com/category-templates/kozmetik/product-2-fca316.jpg',
        'https://cdn.vixrex.com/category-templates/kozmetik/gallery-5-4efac3.jpg',
      ],
      templateCategoryKey: 'kozmetik',
    ),
  ];

  @override
  void initState() {
    super.initState();
    _animController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 16),
    )..repeat();
    _animController.addListener(() {
      final newIndex = math.min(
        (_animController.value * _heroDemoProfiles.length).floor(),
        _heroDemoProfiles.length - 1,
      );
      if (newIndex != _activeProfileIndex) {
        setState(() => _activeProfileIndex = newIndex);
      }
    });
    _loadSavedVitrinState();
    _loadCategoryGalleryImages();
    PlayStoreNativeBridgeService.instance.addSharedInvoiceListener(
      _routePendingSharedInvoiceIfAny,
    );
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(_routePendingSharedInvoiceIfAny());
    });
  }

  Future<void> _routePendingSharedInvoiceIfAny() async {
    if (_routingSharedInvoice || !mounted) return;
    _routingSharedInvoice = true;
    try {
      final hasPending =
          await PlayStoreNativeBridgeService.instance
              .hasPendingSharedInvoiceFiles();
      if (!hasPending || !mounted) return;
      AppRouter.navigateToHomeShell(context, initialIndex: 0);
    } finally {
      _routingSharedInvoice = false;
    }
  }

  Future<void> _loadCategoryGalleryImages() async {
    setState(() => _isLoadingGalleryImages = true);
    final updatedProfiles = <HeroDemoProfile>[];
    for (final profile in _heroDemoProfiles) {
      final key = profile.templateCategoryKey;
      if (key == null || key.isEmpty) {
        updatedProfiles.add(profile);
        continue;
      }
      try {
        final imageSet = await CategoryImageService.getImagesForCategory(key);
        final urls = imageSet.galleryImages.map((i) => i.imageUrl).toList();
        if (urls.isNotEmpty) {
          _categoryGalleryCache[key] = urls;
          updatedProfiles.add(
            HeroDemoProfile(
              name: profile.name,
              category: profile.category,
              status: profile.status,
              description: profile.description,
              icon: profile.icon,
              accentColor: profile.accentColor,
              badgeIcon: profile.badgeIcon,
              badgeText: profile.badgeText,
              secondaryBadgeIcon: profile.secondaryBadgeIcon,
              secondaryBadgeText: profile.secondaryBadgeText,
              actions: profile.actions,
              links: profile.links,
              coverImageUrl:
                  imageSet.coverImages.isNotEmpty
                      ? imageSet.coverImages.first.imageUrl
                      : profile.coverImageUrl,
              galleryImages: urls.take(3).toList(),
              templateCategoryKey: key,
            ),
          );
          continue;
        }
      } catch (e) {
        if (kDebugMode) debugPrint('Demo profile load error: $e');
      }
      updatedProfiles.add(profile);
    }
    if (mounted) {
      setState(() {
        _heroDemoProfiles = updatedProfiles;
        _isLoadingGalleryImages = false;
      });
    }
  }

  @override
  void dispose() {
    PlayStoreNativeBridgeService.instance.removeSharedInvoiceListener(
      _routePendingSharedInvoiceIfAny,
    );
    _animController.dispose();
    _landingScrollController.dispose();
    _storeNameController.dispose();
    super.dispose();
  }

  Future<void> _loadSavedVitrinState() async {
    try {
      const storage = StoreLocalStorageService();
      var data = await storage.loadVitrinData();
      var publishedInfo = await storage.loadPublishedVitrinInfo();

      // HAYALET VİTRİN KONTROLÜ (2026-08-07, bulgu 17).
      //
      // Burası "vitrinin var mı" sorusunu yalnız tarayıcının hafızasına
      // soruyordu. Orada isim yazıyorsa vitrin var sayılıyordu. Bulutta
      // silinmiş ya da hiç oluşmamış bir vitrin uygulamada sonsuza kadar
      // görünüyordu; esnaf "Kayıtlı Vitrinimi Düzenle" ile karşılanıyor
      // ama ortada vitrin yoktu ve silinemiyordu da.
      //
      // Artık yerel kayıt bir yayın iddiasında bulunuyorsa buluta
      // sorulur. ŞÜPHEDE HİÇBİR ŞEY SİLİNMEZ: bulut kesin olarak "yok"
      // demedikçe (null = bağlantı yok / hata) yerel kayıt korunur.
      final iddiaEdilenSlug = (publishedInfo?.slug ?? data?.slug ?? '').trim();
      if (iddiaEdilenSlug.isNotEmpty) {
        final varMi = await const StorePublishService().yayindaMi(
          iddiaEdilenSlug,
        );
        if (varMi == false) {
          await storage.clearVitrinData();
          data = null;
          publishedInfo = null;
        }
      }

      final hasSaved = data != null && data.name.trim().isNotEmpty;
      final snapshot =
          data == null ? null : VixRexProfileSnapshot.from(data, publishedInfo);
      if (!mounted) return;
      setState(() {
        _hasSavedVitrin = hasSaved;
        _vixrexSnapshot = snapshot;
        _isCheckingSavedVitrin = false;
      });
    } catch (e) {
      if (kDebugMode) debugPrint('_loadSavedVitrinState: $e');
      if (!mounted) return;
      setState(() {
        _hasSavedVitrin = false;
        _vixrexSnapshot = null;
        _isCheckingSavedVitrin = false;
      });
    }
  }

  void _navigateToExploreApp([String? categoryKey]) async {
    if (categoryKey != null) {
      const storage = StoreLocalStorageService();
      await storage.savePendingCategoryKey(categoryKey);
    }
    if (!mounted) return;
    AppRouter.navigateToHomeShell(context, initialIndex: 1);
  }

  void _navigateToSavedVitrin() {
    AppRouter.navigateToHomeShell(context);
  }

  /// Landing demo profillerinin Supabase'deki karşılığı.
  /// Gerçek kullanıcı verisi değil, herkese açık pazarlama içeriği.
  ///
  /// Bu vitrinler artık YAYINDA ve `is_demo` işaretli
  /// (bkz. 20260805210000_publish_landing_demo_stores.sql). Eskiden
  /// yayınlanmamış taslaktılar ve düzenleme anahtarları burada, yani
  /// tarayıcıya inen kodda, açıkta duruyordu. Anahtarlar kaldırıldı;
  /// yayındaki bir vitrin için gizli bağlantı gerekmez.
  static const Map<String, String> _landingDemoDrafts = {
    'Aymira Giyim': 'kiralik-aymira-giyim',
    'Atmosfer Butik': 'kiralik-butik',
    'Atölye Ev & Dekorasyon': 'kiralik-dekorasyon',
    'Duru Kozmetik': 'kiralik-kozmetik',
  };

  void _navigateToPreview() {
    final profile = _heroDemoProfiles[_activeProfileIndex];
    final slug = _landingDemoDrafts[profile.name];
    if (slug == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Vitrin önizlemesi açılamadı.')),
      );
      return;
    }
    // Düz yayın adresi — gizli anahtar yok. Demo vitrinler yayında.
    AppRouter.openPublicUrl(
      context,
      PublicSiteConfig.buildVitrinLink(slug),
      failureMessage: 'Vitrin önizlemesi açılamadı.',
    );
  }

  void _navigateToEditor() {
    final rawName = _storeNameController.text.trim();
    final initialVitrinName = rawName.isNotEmpty ? rawName : null;
    AppRouter.navigateToHomeShell(
      context,
      initialIndex: 2,
      initialVitrinName: initialVitrinName,
    );
  }

  void _openMockupChat() {
    setState(() => _isMockupChatOpen = true);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_landingScrollController.hasClients) return;
      final isMobile = MediaQuery.sizeOf(context).width <= 768;
      final targetOffset = isMobile ? 560.0 : 0.0;
      final clampedOffset =
          targetOffset
              .clamp(
                _landingScrollController.position.minScrollExtent,
                _landingScrollController.position.maxScrollExtent,
              )
              .toDouble();
      _landingScrollController.animateTo(
        clampedOffset,
        duration: const Duration(milliseconds: 450),
        curve: Curves.easeOutCubic,
      );
    });
  }

  void _closeMockupChat() {
    setState(() => _isMockupChatOpen = false);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.bgLight,
      body: SafeArea(
        child: SingleChildScrollView(
          controller: _landingScrollController,
          child: Column(
            children: [
              LandingHeroSection(
                animController: _animController,
                activeProfileIndex: _activeProfileIndex,
                hasSavedVitrin: _hasSavedVitrin,
                isCheckingSavedVitrin: _isCheckingSavedVitrin,
                storeNameController: _storeNameController,
                heroDemoProfiles: _heroDemoProfiles,
                onNavigateToExploreApp: _navigateToExploreApp,
                onNavigateToSavedVitrin: _navigateToSavedVitrin,
                onNavigateToPreview: _navigateToPreview,
                onNavigateToEditor: _navigateToEditor,
                isMockupChatOpen: _isMockupChatOpen,
                onCloseMockupChat: _closeMockupChat,
                editorController: VixRexSessionController.controller,
                editorInitialization: _editorInitialization,
                onStateChanged: () {
                  if (mounted) {
                    setState(() {});
                    _loadSavedVitrinState();
                  }
                },
              ),
              const LandingValueBand(),
              const LandingFeaturesSection(),
              const LandingComparisonSection(),
              const LandingTrustBand(),
              const LandingStepsSection(),
              LandingTemplateCatalog(
                onNavigateToAuth: (key) => _navigateToExploreApp(key),
              ),
              LandingBottomCta(onNavigateToEditor: _navigateToEditor),
              // Maskot sağ altta YÜZÜYOR — içeriğin üstünde durur. Bu
              // boşluk olmadan sayfanın son satırları maskotun altında
              // kalıyor ve okunmuyor. Sayfa biraz daha kaydırılabilir olur,
              // görünüm değişmez.
              const SizedBox(height: 96),
            ],
          ),
        ),
      ),
      floatingActionButton: ChatbotBadge(
        snapshot: _vixrexSnapshot,
        isLoading: _isCheckingSavedVitrin,
        onOpen: _openMockupChat,
      ),
    );
  }
}

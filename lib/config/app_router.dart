import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:vixrex/config/legal_config.dart';
import 'package:vixrex/config/public_site_config.dart';
import 'package:vixrex/config/web_navigate_stub.dart'
    if (dart.library.js_interop) 'package:vixrex/config/web_navigate_web.dart';
import 'package:vixrex/models/chat_message.dart';
import 'package:vixrex/screens/auth_screen.dart';
import 'package:vixrex/screens/blog_editor_screen.dart';
import 'package:vixrex/screens/blog_post_list_screen.dart';
import 'package:vixrex/screens/booking_management_screen.dart';
import 'package:vixrex/screens/explore_screen.dart';
import 'package:vixrex/screens/home_shell_screen.dart';
import 'package:vixrex/screens/landing_screen.dart';
import 'package:vixrex/screens/legal_screen.dart';
import 'package:vixrex/screens/public_site_redirect_screen.dart';
import 'package:vixrex/screens/vixrex_onboarding_chat_screen.dart';
import 'package:vixrex/services/demo_rental_service.dart';

class AppRouter {
  static const String landing = '/';
  static const String app = '/app';
  static const String home = '/home';
  static const String kesfet = '/kesfet';
  static const String auth = '/auth';
  static const String onboardingChat = '/onboarding-chat';
  static const String consent = LegalConfig.consentPath;

  static final GlobalKey<NavigatorState> navigatorKey =
      GlobalKey<NavigatorState>();

  static final GoRouter router = GoRouter(
    navigatorKey: navigatorKey,
    initialLocation: landing,
    errorBuilder: (context, state) {
      final path = state.uri.path;
      if (path == kesfet) {
        return const HomeShellScreen(initialIndex: 1);
      }
      if (path.startsWith('/v/')) {
        return PublicSiteRedirectScreen.fromPath(path);
      }
      final slug = PublicSiteConfig.resolveVitrinSlugFromPath(path);
      if (slug != null) {
        return PublicSiteRedirectScreen.fromPath('/v/$slug');
      }
      return const LandingScreen();
    },
    routes: [
      GoRoute(
        path: landing,
        builder: (context, state) {
          final uri = state.uri;
          final legalType = LegalScreen.typeFromRoute(uri.path);
          if (legalType != null) {
            return LegalScreen(type: legalType);
          }

          final slugPath = uri.path;
          if (slugPath.startsWith('/v/')) {
            return PublicSiteRedirectScreen.fromPath(slugPath);
          }

          if (uri.path == app || uri.path == home || uri.path == kesfet) {
            final index = uri.path == app ? 0 : 1;
            return HomeShellScreen(initialIndex: index);
          }

          return const LandingScreen();
        },
      ),
      GoRoute(path: auth, builder: (context, state) => const AuthScreen()),
      GoRoute(
        path: onboardingChat,
        builder: (context, state) {
          final initialName =
              state.extra is String ? state.extra as String : null;
          return VixRexOnboardingChatScreen(initialName: initialName);
        },
      ),
      GoRoute(
        path: app,
        builder: (context, state) => const HomeShellScreen(initialIndex: 0),
      ),
      GoRoute(
        path: home,
        builder: (context, state) => const HomeShellScreen(initialIndex: 1),
      ),
      GoRoute(
        path: kesfet,
        builder: (context, state) => const HomeShellScreen(initialIndex: 1),
      ),
      GoRoute(
        path: '/bookings/:slug',
        builder: (context, state) {
          final slug = state.pathParameters['slug'] ?? '';
          return BookingManagementScreen(storeSlug: slug);
        },
      ),
      GoRoute(
        path: '/v/:slug/randevu/:token',
        builder: (context, state) {
          return PublicSiteRedirectScreen.fromPath(state.uri.path);
        },
      ),
      GoRoute(
        path: '/v/:slug/randevu',
        builder: (context, state) {
          return PublicSiteRedirectScreen.fromPath(state.uri.path);
        },
      ),
      GoRoute(
        path: '/v/:slug/urun/:productSlug',
        builder: (context, state) {
          return PublicSiteRedirectScreen.fromPath(state.uri.toString());
        },
      ),
      GoRoute(
        path: '/v/:slug',
        builder: (context, state) {
          return PublicSiteRedirectScreen.fromPath(state.uri.path);
        },
      ),
      GoRoute(
        path: LegalConfig.privacyPath,
        builder:
            (context, state) => const LegalScreen(type: LegalPageType.privacy),
      ),
      GoRoute(
        path: LegalConfig.termsPath,
        builder:
            (context, state) => const LegalScreen(type: LegalPageType.terms),
      ),
      GoRoute(
        path: LegalConfig.consentPath,
        builder:
            (context, state) => const LegalScreen(type: LegalPageType.consent),
      ),
      GoRoute(
        path: LegalConfig.dataDeletionPath,
        builder:
            (context, state) =>
                const LegalScreen(type: LegalPageType.dataDeletion),
      ),
      GoRoute(
        path: '/legal/:type',
        builder: (context, state) {
          final typeParam = state.pathParameters['type'] ?? '';
          final routePath = '/legal/$typeParam';
          final type =
              LegalScreen.typeFromRoute(routePath) ?? LegalPageType.privacy;
          return LegalScreen(type: type);
        },
      ),
    ],
  );

  static Future<bool> openPublicUrl(
    BuildContext? context,
    String url, {
    String failureMessage = 'Müşteri vitrini açılamadı.',
  }) async {
    final uri = Uri.tryParse(url.trim());
    if (uri == null) return false;

    if (kIsWeb) {
      webNavigateImpl(uri.toString());
      return true;
    }

    var launched = false;
    try {
      launched = await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {
      launched = false;
    }

    if (!launched && context != null && context.mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(failureMessage)));
    }
    return launched;
  }

  static void navigateToLanding(BuildContext context) {
    try {
      context.go(landing);
    } catch (_) {
      Navigator.pushAndRemoveUntil(
        context,
        MaterialPageRoute(builder: (_) => const LandingScreen()),
        (route) => false,
      );
    }
  }

  static void navigateToOnboardingChat(
    BuildContext context, {
    String? initialName,
  }) {
    final name = initialName?.trim();
    final extra = (name != null && name.isNotEmpty) ? name : null;
    try {
      context.go(onboardingChat, extra: extra);
    } catch (_) {
      Navigator.pushAndRemoveUntil(
        context,
        MaterialPageRoute(
          builder: (_) => VixRexOnboardingChatScreen(initialName: extra),
        ),
        (route) => false,
      );
    }
  }

  static void navigateToHomeShell(
    BuildContext context, {
    int initialIndex = 0,
    String? initialVitrinName,
    VixRexAction? initialVixRexAction,
  }) {
    final needsFreshShell =
        initialVitrinName != null ||
        initialIndex > 1 ||
        initialVixRexAction != null;
    if (needsFreshShell) {
      Navigator.pushAndRemoveUntil(
        context,
        MaterialPageRoute(
          builder:
              (_) => HomeShellScreen(
                initialIndex: initialIndex,
                initialVitrinName: initialVitrinName,
                initialVixRexAction: initialVixRexAction,
              ),
        ),
        (route) => false,
      );
      return;
    }

    try {
      if (initialIndex == 1) {
        context.go(home);
      } else {
        context.go(app);
      }
    } catch (_) {
      Navigator.pushAndRemoveUntil(
        context,
        MaterialPageRoute(
          builder:
              (_) => HomeShellScreen(
                initialIndex: initialIndex,
                initialVitrinName: initialVitrinName,
                initialVixRexAction: initialVixRexAction,
              ),
        ),
        (route) => false,
      );
    }
  }

  static void navigateToMyVitrin(
    BuildContext context, {
    String? initialVitrinName,
  }) {
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(
        builder:
            (_) => HomeShellScreen(
              initialIndex: 0,
              initialVitrinName: initialVitrinName,
            ),
      ),
      (_) => false,
    );
  }

  static Future<dynamic> navigateToAuth(BuildContext context) {
    try {
      return context.push(auth);
    } catch (_) {
      return Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => const AuthScreen()),
      );
    }
  }

  static Future<dynamic> navigateToLegal(
    BuildContext context,
    LegalPageType type,
  ) {
    try {
      return context.push(type.routePath);
    } catch (_) {
      return Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => LegalScreen(type: type)),
      );
    }
  }

  static Future<dynamic> navigateToBlogEditor(
    BuildContext context, {
    required String slug,
    Map<String, dynamic>? article,
  }) {
    return Navigator.push(
      context,
      MaterialPageRoute(
        builder:
            (_) => BlogEditorScreen(storeSlug: slug, initialArticle: article),
      ),
    );
  }

  static Future<dynamic> navigateToBlogPostList(
    BuildContext context, {
    required String slug,
  }) {
    return Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => BlogPostListScreen(storeSlug: slug)),
    );
  }

  static Future<dynamic> navigateToBookingManagement(
    BuildContext context, {
    required String slug,
  }) {
    try {
      return context.push('/bookings/$slug');
    } catch (_) {
      return Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => BookingManagementScreen(storeSlug: slug),
        ),
      );
    }
  }

  static void openBookingFromNotification(String slug) {
    final trimmed = slug.trim();
    if (trimmed.isEmpty) return;
    final ctx = navigatorKey.currentContext;
    if (ctx == null) return;
    navigateToBookingManagement(ctx, slug: trimmed);
  }

  static Future<void> navigateToAppointmentTracker(
    BuildContext context, {
    required String slug,
    required String token,
  }) {
    return openPublicUrl(
      context,
      PublicSiteConfig.buildBookingTrackerLink(slug, token),
      failureMessage: 'Randevu takip sayfası açılamadı.',
    );
  }

  static Future<void> navigateToPublicBooking(
    BuildContext context, {
    required String slug,
  }) {
    return openPublicUrl(
      context,
      PublicSiteConfig.buildBookingLink(slug),
      failureMessage: 'Randevu sayfası açılamadı.',
    );
  }

  static Future<void> navigateToPublicVitrin(
    BuildContext context,
    String slug,
  ) async {
    final normalizedSlug = slug.trim();
    if (normalizedSlug.isEmpty) return;

    await openPublicUrl(
      context,
      PublicSiteConfig.buildVitrinLink(normalizedSlug),
      failureMessage: 'Public vitrin yeni sekmede açılamadı.',
    );
  }

  /// "Bu vitrini kirala" — iki yol var, ayrımı hesap belirler (2026-08-26):
  ///
  /// HESAPLI YOL (kalıcı hesapla giriş yapılmışsa): klon `rent_demo_for_account`
  /// ile SAHİPLİ doğar — vitrin o anda hesaba bağlanır, token bir yıllık olur,
  /// cihaz sunucudaki durumla beslenir. Kullanıcı tarayıcıyı kapatsa da
  /// vitrini uygulamada durur.
  ///
  /// MİSAFİR YOLU (giriş yok / anonim oturum): eski davranış aynen korunur —
  /// `/rent-demo` köprü sayfası, reCAPTCHA, servis rolüyle sahipsiz klon.
  /// Kullanıcıya uyarı diyaloğu gösterilir: vitrin yalnız bu cihazda
  /// kalır, 14 gün ücretsiz deneme süresi vardır; Google ile hesap
  /// bağlanarak vitrini kalıcı hale getirebilir.
  static Future<void> navigateToRentDemo(
    BuildContext context,
    String demoSlug,
  ) async {
    final normalizedSlug = demoSlug.trim();
    if (normalizedSlug.isEmpty) return;

    const rentalService = DemoRentalService();
    if (rentalService.kaliciHesapVar) {
      final sonuc = await rentalService.hesabaKirala(normalizedSlug);

      if (sonuc.ok && sonuc.duzenleyiciUrl.isNotEmpty) {
        if (!context.mounted) return;
        await openPublicUrl(
          context,
          sonuc.duzenleyiciUrl,
          failureMessage: 'Vitrin düzenleyici açılamadı.',
        );
        return;
      }

      if (sonuc.ok) {
        if (!context.mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Vitrin hesabınıza eklendi. Düzenlemek için Vitrinim sekmesine '
              'geçebilirsiniz.',
            ),
          ),
        );
        return;
      }

      final mesaj = sonuc.kullaniciMesaji;
      if (mesaj != null) {
        if (!context.mounted) return;
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(mesaj)));
        return;
      }

      if (!sonuc.misafirYolunaDus) return;
    }

    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text(
          '💡 Vitrinini özelleştir, beğendiğinde Google ile hesabına bağla.',
        ),
        duration: Duration(seconds: 3),
      ),
    );

    await openPublicUrl(
      context,
      PublicSiteConfig.buildRentDemoLink(normalizedSlug),
      failureMessage: 'Vitrin kiralama sayfası açılamadı.',
    );
  }

  static Future<void> pushReadyTemplatePicker(
    BuildContext context, {
    required VoidCallback onNoneMatch,
    String? initialCategory,
  }) {
    return Navigator.of(context).push(
      MaterialPageRoute(
        builder:
            (_) => ExploreScreen(
              onlyRentalTemplates: true,
              onNoneMatch: onNoneMatch,
              initialCategory: initialCategory,
            ),
      ),
    );
  }

  static Future<void> navigateToPublicProduct(
    BuildContext context, {
    required String storeSlug,
    required String productSlug,
  }) {
    return openPublicUrl(
      context,
      PublicSiteConfig.buildProductLink(storeSlug, productSlug),
      failureMessage: 'Ürün sayfası açılamadı.',
    );
  }

  static void push(BuildContext context, String path) {
    try {
      context.push(path);
    } catch (_) {}
  }
}

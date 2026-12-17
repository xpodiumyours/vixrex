import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_web_plugins/url_strategy.dart';
import 'package:onesignal_flutter/onesignal_flutter.dart';
import 'package:sentry_flutter/sentry_flutter.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vixrex/config/app_router.dart';
import 'package:vixrex/l10n/app_localizations.dart';
import 'package:vixrex/services/push_notification_service.dart';
import 'package:vixrex/services/sohbet_gecmisi_gocu.dart';
import 'package:vixrex/theme/app_colors.dart';
import 'package:vixrex/theme/app_theme.dart';

Future<void> main() async {
  await SentryFlutter.init(
    (options) {
      options.dsn = const String.fromEnvironment('SENTRY_DSN');
      const release = String.fromEnvironment('SENTRY_RELEASE');
      const environment = String.fromEnvironment('SENTRY_ENVIRONMENT');
      if (release.isNotEmpty) options.release = release;
      if (environment.isNotEmpty) options.environment = environment;
      options.tracesSampleRate = 0.2;
    },
    appRunner: () async {
      WidgetsFlutterBinding.ensureInitialized();
      if (kIsWeb) {
        usePathUrlStrategy();
      }
      SystemChrome.setSystemUIOverlayStyle(_systemUiOverlayStyle);
      final supabaseHazir = await _initializeSupabase();
      _initializeOneSignal();
      runApp(const VixRexApp());
      if (supabaseHazir) {
        unawaited(_arkaPlanBaslangicIsleri());
      }
    },
  );
}

const SystemUiOverlayStyle _systemUiOverlayStyle = SystemUiOverlayStyle(
  statusBarColor: AppColors.bgEditor,
  statusBarIconBrightness: Brightness.light,
  statusBarBrightness: Brightness.dark,
  systemNavigationBarColor: AppColors.bgEditor,
  systemNavigationBarDividerColor: AppColors.bgEditor,
  systemNavigationBarIconBrightness: Brightness.light,
  systemStatusBarContrastEnforced: false,
  systemNavigationBarContrastEnforced: false,
);

Future<bool> _initializeSupabase() async {
  const supabaseUrl = String.fromEnvironment('SUPABASE_URL');
  const supabasePublishableKey = String.fromEnvironment(
    'SUPABASE_PUBLISHABLE_KEY',
  );

  if (supabaseUrl.isEmpty || supabasePublishableKey.isEmpty) {
    if (kDebugMode) {
      debugPrint(
        '[FATAL] Supabase config missing - SUPABASE_URL and '
        'SUPABASE_PUBLISHABLE_KEY must be provided via --dart-define',
      );
    }
    return false;
  }

  try {
    await Supabase.initialize(
      url: supabaseUrl,
      anonKey: supabasePublishableKey,
    );
    if (kDebugMode) debugPrint('[OK] Supabase initialized successfully');
    return true;
  } catch (error) {
    if (kDebugMode) debugPrint('[FATAL] Supabase initialize failed: $error');
    return false;
  }
}

Future<void> _oturumuGuvenceyeAl() async {
  try {
    final auth = Supabase.instance.client.auth;
    if (auth.currentSession != null) return;
    await auth.signInAnonymously().timeout(const Duration(seconds: 8));
    if (kDebugMode) debugPrint('[OK] Anonim oturum kuruldu');
  } catch (error) {
    if (kDebugMode) debugPrint('[WARN] Anonim oturum kurulamadı: $error');
  }
}

Future<void> _arkaPlanBaslangicIsleri() async {
  try {
    await _oturumuGuvenceyeAl();
  } catch (e) {
    if (kDebugMode) debugPrint('[WARN] Arka plan oturum: $e');
  }
  try {
    final userId = Supabase.instance.client.auth.currentUser?.id;
    if (userId != null && userId.isNotEmpty) {
      PushNotificationService.instance.loginUser(userId);
    }
  } catch (e) {
    if (kDebugMode) debugPrint('[WARN] Arka plan OneSignal login: $e');
  }
  try {
    await SohbetGecmisiGocu.calistir();
  } catch (e) {
    if (kDebugMode) debugPrint('[WARN] Arka plan sohbet gocu: $e');
  }
}

void _initializeOneSignal() {
  const oneSignalAppId = String.fromEnvironment('ONESIGNAL_APP_ID');
  if (oneSignalAppId.isEmpty) {
    if (kDebugMode) debugPrint('[WARN] OneSignal App ID not set');
    return;
  }

  OneSignal.initialize(oneSignalAppId);
  OneSignal.Notifications.requestPermission(true);
  PushNotificationService.instance.attachClickListener();
  PushNotificationService.instance.setDeepLinkHandler(({
    required String type,
    required String storeSlug,
  }) {
    if (type == 'booking' || type.isEmpty) {
      AppRouter.openBookingFromNotification(storeSlug);
    }
  });

  try {
    final userId = Supabase.instance.client.auth.currentUser?.id;
    if (userId != null && userId.isNotEmpty) {
      PushNotificationService.instance.loginUser(userId);
    }
  } catch (e) {
    if (kDebugMode) debugPrint('[WARN] OneSignal login skipped: $e');
  }
}

class VixRexApp extends StatelessWidget {
  const VixRexApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'Vixrex',
      debugShowCheckedModeBanner: false,
      localizationsDelegates: const [
        AppLocalizations.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      supportedLocales: const [Locale('tr', 'TR'), Locale('en', 'US')],
      theme: AppTheme.dark(_systemUiOverlayStyle),
      routerConfig: AppRouter.router,
    );
  }
}

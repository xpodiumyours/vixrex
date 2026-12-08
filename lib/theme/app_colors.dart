import 'package:flutter/material.dart';
import 'package:vixrex/theme/renkler.g.dart';

abstract final class AppColors {
  static const Color primary = OrtakRenkler.lpPrimary;
  static const Color primaryDark = Color(0xFF0B5FD7);
  static const Color secondary = OrtakRenkler.lpSecondary;
  static const Color brandGlow = Color(0xFF28E3FF);
  static const Color onPrimary = OrtakRenkler.lpOnPrimary;

  static const Color brandOrange = primary;

  static const Color landingBrandOrange = primary;
  static const Color landingDarkAccent = OrtakRenkler.lpBgLight;
  static const Color landingLightBg = OrtakRenkler.lpBgEditor;
  static const Color landingMint = OrtakRenkler.lpMint;
  static const Color landingBlueAccent = secondary;
  static const Color landingPinkAccent = OrtakRenkler.lpPink;

  static const double spacing4 = 4;
  static const double spacing8 = 8;
  static const double spacing12 = 12;
  static const double spacing16 = 16;
  static const double spacing20 = 20;
  static const double spacing24 = 24;
  static const double spacing30 = 30;
  static const double spacing32 = 32;
  static const double spacing40 = 40;
  static const double spacing60 = 60;
  static const double spacing80 = 80;
  static const double spacing100 = 100;
  static const double spacing120 = 120;

  static const double radius10 = 10;
  static const double radius12 = 12;
  static const double radius14 = 14;
  static const double radius16 = 16;
  static const double radius20 = 20;
  static const double radius24 = 24;
  static const double radius30 = 30;
  static const double radius40 = 40;

  static const double landingSectionY = 80;
  static const double landingColumn = 1600;
  static const double landingColumnNarrow = 720;
  static const double landingGutter = 24;
  static const double landingGutterWide = 48;
  static const double landingMockupHeight = 640;
  static const double landingMockupBox = 600;

  static const LinearGradient ctaGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [primary, secondary],
  );

  static const Color bgEditor = OrtakRenkler.lpBgEditor;
  static const Color bgLight = OrtakRenkler.lpBgLight;
  static const Color inputBg = Color(0xFF0D1C38);
  static const Color surface = OrtakRenkler.lpSurface;
  static const Color surfaceSoft = OrtakRenkler.lpSurfaceSoft;
  static const Color turquoiseSurface = OrtakRenkler.lpTurquoiseSurface;
  static const Color blueSurface = Color(0xFF182E5B);

  static const Color darkText = OrtakRenkler.lpText;
  static const Color darkTextAlt = OrtakRenkler.lpTextAlt;
  static const Color mutedText = OrtakRenkler.lpMuted;
  static const Color softText = Color(0xFF738AB3);

  static const Color border = OrtakRenkler.lpBorder;
  static const Color focusedBorder = secondary;
  static const Color cardBorderDark = border;
  static const Color cardBorderLight = Color(0xFF4169A7);

  static const Color success = Color(0xFF10B981);
  static const Color error = Color(0xFFEF4444);

  static const Color bottomBarActive = primary;
  static const Color bottomBarInactive = Color(0xFFA1A1AA);

  static const Color glassOverlay = Color(0x990D0E12);
  static const Color shadowColor = Color(0x66000000);
  static const Color disabled = Color(0xFF52525B);

  static const Color warning = Color(0xFFF59E0B);

  static final Color successSoft = success.withValues(alpha: 0.14);
  static final Color successBorder = success.withValues(alpha: 0.40);

  static final Color errorSoft = error.withValues(alpha: 0.12);
  static final Color errorBorder = error.withValues(alpha: 0.40);

  static final Color warningSoft = warning.withValues(alpha: 0.14);
  static final Color warningBorder = warning.withValues(alpha: 0.40);

  static final Color infoSoft = secondary.withValues(alpha: 0.14);
  static final Color infoBorder = secondary.withValues(alpha: 0.40);

  static final Color brandSoft = primary.withValues(alpha: 0.16);
  static const Color brandBorder = primary;

  static const Color neutralSoft = surfaceSoft;
  static const Color neutralBorder = border;
}

import 'package:flutter/material.dart';
import 'package:vixrex/theme/renkler.g.dart';

abstract final class AppColors {
  static const Color primary = OrtakRenkler.lpPrimary;
  static const Color primaryDark = Color(0xFF0B5FD7);
  static const Color secondary = Color(0xFF0B5FD7);
  static const Color brandGlow = Color(0xFF38BDF8);
  static const Color onPrimary = OrtakRenkler.lpOnPrimary;

  static const Color brandOrange = primary;

  static const Color landingBrandOrange = primary;
  static const Color landingDarkAccent = Color(0xFFF8FAFC);
  static const Color landingLightBg = Color(0xFFFFFFFF);
  static const Color landingMint = OrtakRenkler.lpMint;
  static const Color landingBlueAccent = primary;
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
    colors: [primary, primaryDark],
  );

  static const Color bgEditor = Color(0xFFFFFFFF);
  static const Color bgLight = Color(0xFFF8FAFC);
  static const Color inputBg = Color(0xFFF8FAFC);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color surfaceSoft = Color(0xFFF1F5F9);
  static const Color turquoiseSurface = Color(0xFFEFF6FF);
  static const Color blueSurface = Color(0xFFE2E8F0);

  static const Color darkText = Color(0xFF0F172A);
  static const Color darkTextAlt = Color(0xFF1E293B);
  static const Color mutedText = Color(0xFF475569);
  static const Color softText = Color(0xFF64748B);

  static const Color border = Color(0xFFE2E8F0);
  static const Color focusedBorder = primary;
  static const Color cardBorderDark = border;
  static const Color cardBorderLight = Color(0xFFCBD5E1);

  static const Color success = Color(0xFF10B981);
  static const Color error = Color(0xFFEF4444);

  static const Color bottomBarActive = primary;
  static const Color bottomBarInactive = Color(0xFF64748B);

  static const Color glassOverlay = Color(0xE6FFFFFF);
  static const Color shadowColor = Color(0x140F172A);
  static const Color disabled = Color(0xFF94A3B8);

  static const Color warning = Color(0xFFF59E0B);

  static final Color successSoft = success.withValues(alpha: 0.12);
  static final Color successBorder = success.withValues(alpha: 0.35);

  static final Color errorSoft = error.withValues(alpha: 0.10);
  static final Color errorBorder = error.withValues(alpha: 0.35);

  static final Color warningSoft = warning.withValues(alpha: 0.12);
  static final Color warningBorder = warning.withValues(alpha: 0.35);

  static final Color infoSoft = primary.withValues(alpha: 0.10);
  static final Color infoBorder = primary.withValues(alpha: 0.30);

  static final Color brandSoft = primary.withValues(alpha: 0.12);
  static const Color brandBorder = primary;

  static const Color neutralSoft = surfaceSoft;
  static const Color neutralBorder = border;
}

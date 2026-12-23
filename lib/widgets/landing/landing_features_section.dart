import 'package:flutter/material.dart';
import 'package:vixrex/theme/app_colors.dart';
import 'package:vixrex/widgets/landing/landing_value_card.dart';

class LandingFeaturesSection extends StatelessWidget {
  const LandingFeaturesSection({super.key});

  static const Color brandBlue = AppColors.primary;
  static const Color mint = AppColors.landingMint;
  static const Color blueAccent = AppColors.landingBlueAccent;
  static const Color pinkAccent = AppColors.landingPinkAccent;

  @override
  Widget build(BuildContext context) {
    final yanBosluk =
        MediaQuery.of(context).size.width > 1024
            ? AppColors.landingGutterWide
            : AppColors.landingGutter;
    return Container(
      width: double.infinity,
      color: AppColors.bgLight,
      padding: EdgeInsets.fromLTRB(
        yanBosluk,
        AppColors.landingSectionY,
        yanBosluk,
        AppColors.landingSectionY,
      ),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: AppColors.landingColumn),
          child: Column(
            children: [
              const Text(
                'Dijital vitrinini kolayca hazırla',
                style: TextStyle(
                  fontSize: 38,
                  fontWeight: FontWeight.w900,
                  color: AppColors.darkText,
                  letterSpacing: 0,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 20),
              const Text(
                'Faturadan ürün kartına, yerel rehberden raf ayırtmaya kadar mağazanın tüm akışı tek vitrinde toplansın.',
                style: TextStyle(
                  fontSize: 18,
                  color: AppColors.darkTextAlt,
                  height: 1.5,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 48),
              LayoutBuilder(
                builder: (context, constraints) {
                  final isDesktop = constraints.maxWidth > 1040;
                  final isTablet = constraints.maxWidth > 680;
                  final cardWidth =
                      isDesktop
                          ? (constraints.maxWidth - 54) / 4
                          : isTablet
                          ? (constraints.maxWidth - 18) / 2
                          : constraints.maxWidth;
                  return Wrap(
                    spacing: 18,
                    runSpacing: 18,
                    alignment: WrapAlignment.center,
                    children:
                        [
                          LandingValueCard(
                            icon: Icons.bolt_rounded,
                            color: brandBlue,
                            title: 'Fiş ve faturadan hazır ürün kartı',
                            desc:
                                'Toptancı faturanı yükle; 1–3 orijinal üretici fotoğrafıyla hazır ürünler üstte, fotoğraf bekleyen taslaklar altta ayrı bölümde kurulsun.',
                            isHorizontal: !isTablet,
                            enableHover: isDesktop,
                          ),
                          LandingValueCard(
                            icon: Icons.contact_phone_rounded,
                            color: mint,
                            title: 'Vitrinin üstünde dokunarak yönet',
                            desc:
                                'Vixrex Asistan ile mağaza alanlarını, kapağını, çalışma saatini ve tek tık açık adresini bölünmüş ekranda anında görerek güncelle.',
                            isHorizontal: !isTablet,
                            enableHover: isDesktop,
                          ),
                          LandingValueCard(
                            icon: Icons.share_rounded,
                            color: pinkAccent,
                            title: 'Google ürün rafı ve yerel rehber',
                            desc:
                                'Yayınladığın anda Hakkımızda yazın, yerel SSS yanıtların ve ilçe-marka satış noktası görünürlüğün tek satır yazmadan yerleşsin.',
                            isHorizontal: !isTablet,
                            enableHover: isDesktop,
                          ),
                          LandingValueCard(
                            icon: Icons.edit_note_rounded,
                            color: blueAccent,
                            title: '2 Saat Rafta Ayırt ile dükkâna müşteri',
                            desc:
                                '%0 satış komisyonu, kargo ve iade yükü yok. Müşteri stoktaki bedeni seçip 2 saatliğine adına ayırtsın veya WhatsApp’tan sorup doğrudan mağazana gelsin.',
                            isHorizontal: !isTablet,
                            enableHover: isDesktop,
                          ),
                        ].map((widget) => SizedBox(width: cardWidth, child: widget)).toList(),
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}

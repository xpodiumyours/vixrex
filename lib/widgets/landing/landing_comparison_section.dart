import 'package:flutter/material.dart';
import 'package:vixrex/theme/app_colors.dart';
import 'package:vixrex/widgets/landing/landing_setup_panel.dart';

class LandingComparisonSection extends StatelessWidget {
  const LandingComparisonSection({super.key});

  static const Color brandBlue = AppColors.primary;

  @override
  Widget build(BuildContext context) {
    final yanBosluk =
        MediaQuery.of(context).size.width > 1024
            ? AppColors.landingGutterWide
            : AppColors.landingGutter;
    const separateSetupItems = [
      (
        Icons.photo_camera_back_rounded,
        'Tek tek ürün fotoğrafı çekme ve beden girme yükü',
      ),
      (
        Icons.percent_rounded,
        'Yüksek pazaryeri komisyonları ve kargo/iade operasyonu',
      ),
      (
        Icons.visibility_off_rounded,
        'Mahalle müşterisinin dükkândaki güncel stoğu görememesi',
      ),
      (
        Icons.support_agent_rounded,
        'Tanıtım ve Google görünürlüğü için ayrı teknik uğraş',
      ),
    ];
    const vixrexSetupItems = [
      (
        Icons.receipt_long_rounded,
        'Faturadan resmî katalog fotoğraflı ürün kartı',
      ),
      (
        Icons.storefront_rounded,
        'Vitrinde Resmî Marka Rafı ve ilçe-marka satış noktası',
      ),
      (
        Icons.dashboard_customize_rounded,
        'Bölünmüş ekranda canlı vitrin yönetimi',
      ),
      (Icons.shopping_bag_rounded, '%0 satış komisyonu ve 2 Saat Rafta Ayırt'),
    ];

    return Container(
      width: double.infinity,
      color: AppColors.bgEditor,
      padding: EdgeInsets.symmetric(
        vertical: AppColors.landingSectionY,
        horizontal: yanBosluk,
      ),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: AppColors.landingColumn),
          child: Column(
            children: [
              const Text(
                'Dijital vitrinin için gerekenler tek yerde',
                style: TextStyle(
                  fontSize: 38,
                  fontWeight: FontWeight.w900,
                  color: AppColors.darkText,
                  letterSpacing: -0.5,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 16),
              const Text(
                'Araçları ve kurulumları ayrı ayrı yönetmek yerine işletme bilgilerini Vixrex’e ekle, paylaşmaya başla.',
                style: TextStyle(
                  fontSize: 16,
                  color: AppColors.mutedText,
                  height: 1.5,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 48),
              LayoutBuilder(
                builder: (context, constraints) {
                  final isDesktop = constraints.maxWidth > 820;
                  final separatePanel = LandingSetupPanel(
                    label: 'Ayrı ayrı kurulum',
                    items: separateSetupItems,
                    footer: 'Birden fazla araç ve işlem',
                    highlighted: false,
                  );
                  final vixrexPanel = LandingSetupPanel(
                    label: 'Vixrex ile',
                    items: vixrexSetupItems,
                    footer: 'Tek panel, tek link, doğrudan iletişim',
                    highlighted: true,
                  );
                  final direction = Container(
                    width: 46,
                    height: 46,
                    decoration: BoxDecoration(
                      color: AppColors.surfaceSoft,
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: AppColors.primary.withValues(alpha: 0.35),
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.22),
                          blurRadius: 16,
                          offset: const Offset(0, 8),
                        ),
                      ],
                    ),
                    child: Icon(
                      isDesktop
                          ? Icons.arrow_forward_rounded
                          : Icons.arrow_downward_rounded,
                      color: brandBlue,
                    ),
                  );

                  if (isDesktop) {
                    return Row(
                      crossAxisAlignment: CrossAxisAlignment.center,
                      children: [
                        Expanded(child: separatePanel),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 18),
                          child: direction,
                        ),
                        Expanded(child: vixrexPanel),
                      ],
                    );
                  }

                  return Column(
                    children: [
                      separatePanel,
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 18),
                        child: direction,
                      ),
                      vixrexPanel,
                    ],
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

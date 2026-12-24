import 'package:flutter/material.dart';
import 'package:vixrex/theme/app_colors.dart';

class LandingStepsSection extends StatelessWidget {
  const LandingStepsSection({super.key});

  static const Color brandBlue = AppColors.primary;

  @override
  Widget build(BuildContext context) {
    final yanBosluk =
        MediaQuery.of(context).size.width > 1024
            ? AppColors.landingGutterWide
            : AppColors.landingGutter;
    return Container(
      width: double.infinity,
      color: AppColors.bgLight,
      padding: EdgeInsets.symmetric(
        vertical: AppColors.landingSectionY,
        horizontal: yanBosluk,
      ),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: AppColors.landingColumn),
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 6,
                ),
                decoration: BoxDecoration(
                  color: brandBlue.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: brandBlue.withValues(alpha: 0.35)),
                ),
                child: const Text(
                  'VİXREX NASIL ÇALIŞIR?',
                  style: TextStyle(
                    color: AppColors.secondary,
                    fontSize: 11,
                    fontWeight: FontWeight.w900,
                    letterSpacing: 1.2,
                  ),
                ),
              ),
              const SizedBox(height: 16),
              const Text(
                'Üç adımda dijital vitrinin hazır',
                style: TextStyle(
                  fontSize: 36,
                  fontWeight: FontWeight.w900,
                  color: AppColors.darkText,
                  letterSpacing: 0,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 14),
              const Text(
                'Tek tek ürün fotoğrafı çekmeden, tek satır tanıtım yazısı yazmadan toptancı fişinden mahalle müşterisine uzanan gerçek mağaza akışı.',
                style: TextStyle(
                  fontSize: 15,
                  height: 1.55,
                  fontWeight: FontWeight.w500,
                  color: AppColors.mutedText,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 48),
              LayoutBuilder(
                builder: (context, constraints) {
                  final isDesktop = constraints.maxWidth > 800;
                  final steps = [
                    _buildStepTimeline(
                      1,
                      'Alış Fiyatın Gizli Kalır',
                      'Fişini yükle, ürün kartların hazırlansın',
                      'Toptancı fişini veya faturanı yükle. Fişte marka yazmasa bile ürün kodlarından üreticisi çözülür, resmî ürün fotoğrafları ve tam Türkçe ürün adları çekilir.',
                    ),
                    _buildStepTimeline(
                      2,
                      'Tek Satır Yazı Yazmadan',
                      '6 temel bilgiyi gir, tüm vitrinin kurulsun',
                      'İşletme adı, kapak, WhatsApp ve açık adresini tamamlayıp Yayınla\'ya bas. Kalıcı mağaza adresin açılır; tanıtım yazın, ürün rehberin ve Google ürün rafın arka planda yerleşir.',
                    ),
                    _buildStepTimeline(
                      3,
                      '%0 Komisyon · Yerinde Teslim',
                      'Mahalle müşterin WhatsApp ve yol tarifiyle dükkâna gelsin',
                      'Mahallendeki müşteri arama sonuçlarında, ürün rehberinde ve ilçe-marka sayfasında ürününü gerçek mağaza stoğunla görür; doğrudan fiziksel dükkânına ulaşır.',
                    ),
                  ];

                  if (isDesktop) {
                    return Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: steps.map((e) => Expanded(child: e)).toList(),
                    );
                  }
                  return Column(
                    children:
                        steps.map((e) {
                          return Padding(
                            padding: const EdgeInsets.only(bottom: 28),
                            child: e,
                          );
                        }).toList(),
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildStepTimeline(
    int step,
    String badge,
    String title,
    String description,
  ) {
    return Column(
      children: [
        Container(
          width: 60,
          height: 60,
          decoration: BoxDecoration(
            color: brandBlue.withValues(alpha: 0.1),
            shape: BoxShape.circle,
            border: Border.all(
              color: brandBlue.withValues(alpha: 0.3),
              width: 2,
            ),
          ),
          alignment: Alignment.center,
          child: Text(
            '$step',
            style: const TextStyle(
              color: brandBlue,
              fontSize: 24,
              fontWeight: FontWeight.w900,
            ),
          ),
        ),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.06),
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: Colors.white.withValues(alpha: 0.12)),
          ),
          child: Text(
            badge,
            style: const TextStyle(
              color: AppColors.secondary,
              fontSize: 11,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
        const SizedBox(height: 14),
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.bold,
            color: AppColors.darkText,
          ),
        ),
        const SizedBox(height: 10),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Text(
            description,
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: AppColors.mutedText,
              fontSize: 14,
              height: 1.45,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    );
  }
}

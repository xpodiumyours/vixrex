import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:vixrex/config/app_router.dart';
import 'package:vixrex/config/instagram_sync_config.dart';
import 'package:vixrex/controllers/ocr_controller.dart';
import 'package:vixrex/controllers/store_editor_controller.dart';
import 'package:vixrex/models/store_data.dart';
import 'package:vixrex/screens/my_vitrin/my_vitrin_state.dart';
import 'package:vixrex/screens/ocr_scanner_screen.dart';
import 'package:vixrex/services/store_publish_payload_builder.dart';
import 'package:vixrex/theme/app_colors.dart';
import 'package:vixrex/widgets/editor/about_editor_sheet.dart';
import 'package:vixrex/widgets/editor/about_entry_card.dart';
import 'package:vixrex/widgets/editor/blog_entry_card.dart';
import 'package:vixrex/widgets/editor/common_form_fields.dart';
import 'package:vixrex/widgets/editor/faq_editor_sheet.dart';
import 'package:vixrex/widgets/editor/faq_entry_card.dart';
import 'package:vixrex/widgets/editor/form_marketplace_links.dart';
import 'package:vixrex/widgets/editor/section_visibility_card.dart';
import 'package:vixrex/widgets/editor/sections/spaced_column.dart';
import 'package:vixrex/widgets/instagram_sync_section.dart';
import 'package:vixrex/widgets/product/product_management_entry_card.dart';
import 'package:vixrex/widgets/product/product_management_sheet.dart';

class IcerikSeoBolumu extends StatelessWidget {
  const IcerikSeoBolumu({
    super.key,
    required this.controller,
    required this.state,
    required this.hasPublished,
    required this.instagramController,
    required this.googleBusinessController,
  });

  final StoreEditorController controller;
  final MyVitrinState state;
  final bool hasPublished;
  final TextEditingController instagramController;
  final TextEditingController googleBusinessController;

  static const _platformOptions = [
    'Trendyol',
    'Hepsiburada',
    'N11',
    'Amazon',
    'Çiçeksepeti',
    'Shopier',
    'Google İşletme',
    'Diğer',
    'Özel...',
  ];

  @override
  Widget build(BuildContext context) {
    return SpacedColumn(
      children: [
        if (hasPublished && InstagramSyncConfig.enabled)
          InstagramSyncSection(
            storeSlug: controller.publishedInfo!.slug,
            editToken: controller.publishedInfo!.editToken,
            defaultCategory: controller.selectedKategori,
            onProductImported: controller.updateProductImported,
            onMessage: (msg) => state.showSnackBar(context, msg),
            onConnectedUsername: _applyConnectedInstagram,
          ),
        AboutEntryCard(
          hasContent: controller.hasAboutSection,
          onTap: () => _showAboutSheet(context),
        ),
        KeyedSubtree(
          key: state.productsKey,
          child: ProductManagementEntryCard(
            productCount: controller.data.products.length,
            onTap: () => _showProductSheet(context),
          ),
        ),
        FaqEntryCard(
          faqCount: controller.data.faqItems.length,
          onTap: () => _showFaqSheet(context),
        ),
        BlogEntryCard(
          canOpen:
              (controller.publishedInfo?.slug.trim().isNotEmpty ?? false) ||
              controller.data.slug.trim().isNotEmpty,
          onTap: () => _openBlogEditor(context),
        ),
        EditorDropdownField(
          label: 'Vitrin Durumu',
          value: controller.selectedStatus,
          items: const [
            'Açık',
            'Bugün kampanya var',
            'Yeni ürünler geldi',
            'Stok sınırlı',
            'Kapalı',
          ],
          icon: Icons.info_outline_rounded,
          onChanged: (val) => controller.selectStatus(val ?? 'Açık'),
        ),
        EditorTextField(
          label: 'Google Yorum Bağlantısı',
          controller: googleBusinessController,
          hint: 'https://search.google.com/local/writereview?placeid=...',
          icon: Icons.rate_review_rounded,
          keyboardType: TextInputType.url,
          errorText: controller.googleLinkError,
          onChanged: (value) {
            controller.updateGoogleBusinessLink(value);
            controller.clearValidationErrors();
          },
        ),
        FormMarketplaceLinks(
          controller: controller,
          platformOptions: _platformOptions,
        ),
        SectionVisibilityCard(
          visibility: controller.data.sectionVisibility,
          onChanged: controller.updateSectionVisibility,
        ),
      ],
    );
  }

  Future<void> _applyConnectedInstagram(String username) async {
    final cleaned = username.trim().replaceFirst('@', '');
    if (cleaned.isEmpty) return;
    final handle = '@$cleaned';
    instagramController.text = handle;
    final result = await controller.applyConnectedInstagramUsername(cleaned);
    if (result.isFailure) {
      if (kDebugMode) {
        debugPrint('_applyConnectedInstagram: ${result.failure?.message}');
      }
    }
  }

  void _showProductSheet(BuildContext ctx) {
    final slug =
        controller.data.slug.trim().isNotEmpty
            ? controller.data.slug.trim()
            : StorePublishPayloadBuilder().generateSlug(controller.data.name);
    showModalBottomSheet(
      context: ctx,
      backgroundColor: AppColors.surface,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder:
          (_) => ProductManagementSheet(
            storeKategori: controller.data.kategori,
            products: controller.data.products,
            categories: controller.data.productCategories,
            storeSlug: slug,
            storeId: controller.data.id?.trim() ?? '',
            editToken: controller.publishedInfo?.editToken.trim() ?? '',
            showMessage: (msg) => state.showSnackBar(ctx, msg),
            onCatalogChanged: (products, categories) async {
              final publishedToken =
                  controller.publishedInfo?.editToken.trim() ?? '';
              if (publishedToken.isEmpty) {
                controller.data.products = List<Product>.of(products);
                controller.data.productCategories = List<ProductCategory>.of(
                  categories,
                );
                await controller.saveLocally();
                controller.notifyStoreDataChanged();
                return true;
              }

              final sync = await controller.syncCatalogToRemote(
                products: products,
                categories: categories,
              );
              if (sync.isFailure && ctx.mounted) {
                state.showSnackBar(
                  ctx,
                  sync.failure?.message ??
                      'Ürünler kaydedilemedi, lütfen tekrar deneyin.',
                );
              }
              return sync.isSuccess;
            },
            onProductDelete: (product) async {
              final publishedToken =
                  controller.publishedInfo?.editToken.trim() ?? '';
              if (publishedToken.isEmpty) {
                controller.data.products.removeWhere(
                  (item) => item.id == product.id,
                );
                await controller.saveLocally();
                controller.notifyStoreDataChanged();
                return true;
              }

              final result = await controller.removeProductById(product.id);
              if (result.isFailure && ctx.mounted) {
                state.showSnackBar(
                  ctx,
                  result.failure?.message ?? 'Ürün silinemedi.',
                );
                return false;
              }
              return result.isSuccess;
            },
            onOcrTap: () {
              Navigator.of(ctx).pop();
              Navigator.of(ctx, rootNavigator: true).push(
                MaterialPageRoute(
                  builder:
                      (_) => OcrScannerScreen(
                        ocrController: OcrController(
                          editorController: controller,
                        )..scanMode = 'invoice',
                      ),
                ),
              );
            },
            onInvoiceProductTap: (product) async {
              final navigator = Navigator.of(ctx, rootNavigator: true);
              Navigator.of(ctx).pop();
              final invoiceController = OcrController(
                editorController: controller,
              )..scanMode = 'invoice';
              await invoiceController.resumeInvoiceProduct(product.id);
              if (!ctx.mounted) {
                invoiceController.dispose();
                return;
              }
              await navigator.push(
                MaterialPageRoute(
                  builder:
                      (_) => OcrScannerScreen(ocrController: invoiceController),
                ),
              );
              invoiceController.dispose();
              await controller.reloadRemoteProducts();
            },
            onInvoiceTap: () {
              Navigator.of(ctx).pop();
              final invoiceController = OcrController(
                editorController: controller,
              )..scanMode = 'invoice';
              Navigator.of(ctx, rootNavigator: true).push(
                MaterialPageRoute(
                  builder:
                      (_) => OcrScannerScreen(ocrController: invoiceController),
                ),
              );
            },
          ),
    );
  }

  Future<void> _showAboutSheet(BuildContext ctx) async {
    final result = await showModalBottomSheet<Map<String, dynamic>>(
      context: ctx,
      backgroundColor: AppColors.surface,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => AboutEditorSheet(storeData: controller.data),
    );
    if (result == null) return;
    final values = (result['values'] as List<StoreAboutValue>?) ?? const [];
    controller.updateAboutSection(
      kicker: (result['kicker'] as String?) ?? '',
      title: (result['title'] as String?) ?? '',
      body: (result['body'] as String?) ?? '',
      imageUrl: (result['imageUrl'] as String?) ?? '',
      values: values,
    );
    await controller.saveLocally();
    if (ctx.mounted) {
      state.showSnackBar(ctx, 'Hakkımızda kaydedildi.');
    }
  }

  Future<void> _showFaqSheet(BuildContext ctx) async {
    final result = await showModalBottomSheet<List<StoreFaqItem>>(
      context: ctx,
      backgroundColor: AppColors.surface,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder:
          (_) => FaqEditorSheet(
            items: controller.data.faqItems,
          ),
    );
    if (result == null) return;
    controller.updateFaqItems(result);
    await controller.saveLocally();
    if (ctx.mounted) {
      state.showSnackBar(ctx, 'SSS kaydedildi.');
    }
  }

  Future<void> _openBlogEditor(BuildContext ctx) async {
    final slug =
        (controller.publishedInfo?.slug.trim().isNotEmpty ?? false)
            ? controller.publishedInfo!.slug.trim()
            : controller.data.slug.trim();
    if (slug.isEmpty) {
      state.showSnackBar(ctx, 'Blog için önce vitrini yayınlayın.');
      return;
    }
    await AppRouter.navigateToBlogPostList(ctx, slug: slug);
  }
}

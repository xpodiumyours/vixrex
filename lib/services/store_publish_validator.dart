import 'package:vixrex/config/vitrin_alanlari.g.dart';
import 'package:vixrex/models/store_data.dart';
import 'package:vixrex/services/store_publish_legal_validator.dart';
import 'package:vixrex/services/store_publish_links_validator.dart';
import 'package:vixrex/services/store_publish_payload_builder.dart';
import 'package:vixrex/utils/whatsapp_link_helper.dart';

class StorePublishValidator {
  final StorePublishLegalValidator legalValidator;
  final StorePublishLinksValidator linksValidator;
  final StorePublishPayloadBuilder payloadBuilder;

  const StorePublishValidator({
    this.legalValidator = const StorePublishLegalValidator(),
    this.linksValidator = const StorePublishLinksValidator(),
    this.payloadBuilder = const StorePublishPayloadBuilder(),
  });

  String? validate(StoreData data) =>
      _validate(data, validateProducts: data.isStore);

  String? validateVitrin(StoreData data) =>
      _validate(data, validateProducts: false);

  String? validateStore(StoreData data) =>
      _validate(data, validateProducts: true);

  String? _validate(StoreData data, {required bool validateProducts}) {
    final readinessError = _validateCommonReadiness(data);
    if (readinessError != null) return readinessError;

    if (!WhatsAppLinkHelper.isValidTurkeyMobile(data.whatsapp)) {
      return WhatsAppLinkHelper.invalidNumberMessage;
    }

    if (validateProducts) {
      final productError = _validateProducts(data.products);
      if (productError != null) return productError;
    }

    final extraValidation = linksValidator.validateLinksAndOfferings(data);
    if (extraValidation != null) return extraValidation;

    return legalValidator.validateLegalAcceptance(data);
  }

  String? _validateCommonReadiness(StoreData data) {
    final missing = <String>[];
    String? invalidImageError;
    final payload = payloadBuilder.toStoreUpdateMap(data);
    for (final field in zorunluAlanlar) {
      final value = (payload[field.kolon] ?? '').toString().trim();
      final emptyValues =
          field.bosDegerler?.map((item) => item.trim().toLowerCase()).toSet();
      if (value.isEmpty || emptyValues?.contains(value.toLowerCase()) == true) {
        missing.add(_missingFieldLabel(field.etiket));
        continue;
      }
      if (field.tip == 'gorsel' && !_isValidHttpImageUrl(value)) {
        invalidImageError ??=
            '${field.etiket} için geçerli bir http veya https adresi girin.';
      }
    }
    if (missing.isEmpty) return invalidImageError;
    return 'Lütfen şu zorunlu alanları doldurun: ${missing.join(', ')}.';
  }

  bool _isValidHttpImageUrl(String value) {
    if (value.contains(' ')) return false;
    if (!RegExp(
      r'^https?://[^/\s?#]+\S*$',
      caseSensitive: false,
    ).hasMatch(value)) {
      return false;
    }
    final uri = Uri.tryParse(value);
    return uri != null &&
        (uri.scheme == 'http' || uri.scheme == 'https') &&
        uri.host.trim().isNotEmpty;
  }

  String _missingFieldLabel(String label) {
    return label.toLowerCase().replaceFirst('whatsapp', 'WhatsApp');
  }

  String? _validateProducts(List<Product> products) {
    for (final product in products) {
      if (product.name.trim().isEmpty) {
        return 'Eklenen tüm ürünlerin adı zorunludur.';
      }
      if (product.category.trim().isEmpty) {
        return 'Eklenen tüm ürünlerin kategorisi zorunludur.';
      }
      if (product.displayImageUrls.length > 4) {
        return 'Bir ürüne en fazla 4 görsel eklenebilir.';
      }
    }
    return null;
  }
}

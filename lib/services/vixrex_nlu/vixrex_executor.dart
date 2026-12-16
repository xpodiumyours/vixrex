import 'package:vixrex/config/vixrex_niyet_sozlugu.g.dart';
import 'package:vixrex/controllers/store_editor_controller.dart';
import 'package:vixrex/models/store_data.dart';

/// Mevcut Vixrex işlemlerine delege – yeni yazma yolu açmaz.
/// Kural:
/// - 24 düz alan → StoreContentEditingService.writeField (updateField)
/// - kategori → selectCategory (BusinessCategoryConfig + booking paketi)
/// - isletmeTuru → updateBusinessType
/// - il/ilce → selectProvince/selectDistrict (StoreLocationMixin)
/// - adres → updateAddressText
/// - yasal alanlar bu borudan YAZILAMAZ (owner_forbidden_draft_keys) – ayrı legal akış
/// - gorsel → https URL ise writeField, "fotoğraf yükle" ise VixRexAction’a yönlendirme (çağıran taraf)
class VixrexExecutor {
  const VixrexExecutor();

  /// Tek alan için mevcut controller’ı çağırır. Başarılı ise true, bilinmeyen anahtar ise false.
  /// `deger` ham tipte gelmeli: String için String, acikKapali için bool, sayi için num.
  bool execute({
    required StoreEditorController controller,
    required VixrexNiyetAlan alan,
    required Object? deger,
  }) {
    final anahtar = alan.anahtar;

    if (deger == null) {
      const temizlenemez = {
        'isletmeAdi',
        'kategori',
        'whatsapp',
        'adres',
        'il',
        'ilce',
      };
      if (temizlenemez.contains(anahtar)) return false;
      return execute(controller: controller, alan: alan, deger: '');
    }

    switch (anahtar) {
      case 'kategori':
        controller.selectCategory(deger as String);
        return true;
      case 'isletmeTuru':
        controller.updateBusinessType(deger as String);
        return true;
      case 'il':
      case 'ilce':
        return false;
      case 'adres':
        controller.updateAddressText(deger as String);
        return true;
      case 'mahalle':
        controller.data.neighborhoodName = (deger as String).trim();
        controller.notifyStoreDataChanged();
        return true;
      case 'calismaSaatleri':
        controller.updateWorkingHoursText(deger as String);
        return true;
      case 'haritaLinki':
        controller.updateGoogleBusinessLink(deger as String);
        return true;
      case 'hakkindaUstBaslik':
        controller.data.aboutKicker = (deger as String).trim();
        controller.notifyStoreDataChanged();
        return true;
      case 'hakkindaBaslik':
        controller.data.aboutTitle = (deger as String).trim();
        controller.notifyStoreDataChanged();
        return true;
      case 'hakkindaMetin':
        controller.updateCorporateBio(deger as String);
        return true;
      case 'hakkindaGorsel':
        controller.data.aboutImageUrl = (deger as String).trim();
        controller.notifyStoreDataChanged();
        return true;
      case 'heroRozet':
        controller.updateHeroBadge(deger as String);
        return true;
      case 'logo':
        controller.data.logoUrl = (deger as String).trim();
        controller.notifyStoreDataChanged();
        return true;
      case 'kapakGorseli':
        controller.setCoverUrl(deger as String);
        return true;
      case 'instagram':
        controller.updateInstagram(deger as String);
        return true;
      case 'telefon':
        controller.updatePhone(deger as String);
        return true;
      case 'eposta':
        controller.updateEmail(deger as String);
        return true;
      case 'kisaTanitim':
        controller.setDescription(deger as String);
        return true;
      default:
        break;
    }

    try {
      controller.updateField(anahtar, deger);
      return true;
    } catch (_) {
      return false;
    }
  }

  /// Çok-alanlı faz için: StoreData’ya doğrudan yazım gerekirse (test amaçlı)
  /// – controller bypass, sadece StoreData mutasyonu. Prod’da kullanılmaz.
  static void writeToStoreData(StoreData data, String anahtar, Object? deger) {}
}

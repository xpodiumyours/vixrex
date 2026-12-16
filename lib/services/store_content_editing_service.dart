import 'package:vixrex/models/store_data.dart';

class StoreContentEditingService {
  const StoreContentEditingService();

  void writeField(StoreData data, String anahtar, Object? deger) {
    switch (anahtar) {
      case 'isletmeAdi':
        data.name = deger as String;
      case 'kisaTanitim':
        data.description = deger as String;
      case 'whatsapp':
        data.whatsapp = deger as String;
      case 'telefon':
        data.phone = (deger as String).trim();
      case 'eposta':
        data.email = (deger as String).trim();
      case 'heroRozet':
        data.heroBadge = (deger as String).trim();
      case 'hakkindaMetin':
        data.corporateBio = deger as String;
      case 'calismaSaatleri':
        data.workingHours = (deger as String).trim();
      case 'instagram':
        data.instagram = (deger as String).trim();
      case 'haritaLinki':
        data.googleBusinessLink = deger as String;
      case 'adres':
        data.address = deger as String;
      default:
        throw ArgumentError(
          'writeField: bilinmeyen veya bu yoldan desteklenmeyen anahtar: $anahtar',
        );
    }
  }

  void writeAboutSection(
    StoreData data, {
    required String kicker,
    required String title,
    required String body,
    required String imageUrl,
    required List<StoreAboutValue> values,
  }) {
    data.aboutKicker = kicker.trim();
    data.aboutTitle = title.trim();
    data.corporateBio = body;
    data.aboutImageUrl = imageUrl.trim();
    data.aboutValues = List.of(values.take(3));
  }
}

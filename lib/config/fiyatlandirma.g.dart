// shared/fiyatlandirma.json dosyasından üretildi.
// ELLE DÜZENLENMEZ — dart run tool/fiyatlandirma_uret.dart

/// Aylık premium bedeli, kuruş.
const int aylikPremiumKurus = 199000;

/// Para birimi kodu (yapısal veri için).
const String paraBirimi = 'TRY';

/// Görüntülenen bedel, ör. 1295 TL.
const String aylikPremiumFiyat = '1990 TL';

/// Aylık bedel cümlesi, ör. Aylık 1295 TL.
const String aylikPremiumBedel = 'Aylık 1990 TL';

/// Premium olmayan vitrin kartı rozeti.
const String premiumDegilRozet = 'Premium değil · Aylık 1990 TL ile yayınla';

/// Yayın çağrısı düğmesi.
const String premiumIleYayinla =
    'Paket seçerek yayınla — aylık 1990 TL\'den başlayan';

/// Yayın kapısı uyarısı.
const String yayinKapisiUyarisi =
    'Bu vitrin aktif paketle yayınlanır. Aylık 1990 TL\'den başlayan paketlerle devam et.';

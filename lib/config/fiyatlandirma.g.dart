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

class Fiyatlandirma {
  const Fiyatlandirma._();

  static const FiyatlandirmaKatmani tanisma = FiyatlandirmaKatmani(
    kod: 'tanisma',
    ad: '14 Gün Tanışma Denemesi',
    denemeGun: 14,
    listeAylikKurus: 0,
    lansmanAylikKurus: 0,
    listeYillikKurus: 0,
    lansmanYillikKurus: 0,
    faturaAdet: 2,
    faturaSatir: 150,
    gorunurUrun: 150,
    blogYazisi: 2,
    asistanMesaj: 30,
    raftaAyirt: true,
  );

  static const FiyatlandirmaKatmani pasifKartvizit = FiyatlandirmaKatmani(
    kod: 'pasif_kartvizit',
    ad: 'Temel Dijital Kartvizit',
    denemeGun: 0,
    listeAylikKurus: 0,
    lansmanAylikKurus: 0,
    listeYillikKurus: 0,
    lansmanYillikKurus: 0,
    faturaAdet: 0,
    faturaSatir: 0,
    gorunurUrun: 10,
    blogYazisi: 0,
    asistanMesaj: 0,
    raftaAyirt: false,
  );

  static const FiyatlandirmaKatmani esnafVitrin = FiyatlandirmaKatmani(
    kod: 'esnaf_vitrin',
    ad: 'Esnaf Vitrin',
    denemeGun: 0,
    listeAylikKurus: 398000,
    lansmanAylikKurus: 199000,
    listeYillikKurus: 4776000,
    lansmanYillikKurus: 1990000,
    faturaAdet: 4,
    faturaSatir: 120,
    gorunurUrun: 150,
    blogYazisi: 2,
    asistanMesaj: 150,
    raftaAyirt: true,
  );

  static const FiyatlandirmaKatmani buyuyenMagaza = FiyatlandirmaKatmani(
    kod: 'buyuyen_magaza',
    ad: 'Büyüyen Mağaza',
    denemeGun: 0,
    listeAylikKurus: 658000,
    lansmanAylikKurus: 329000,
    listeYillikKurus: 7896000,
    lansmanYillikKurus: 3290000,
    faturaAdet: 10,
    faturaSatir: 350,
    gorunurUrun: 750,
    blogYazisi: 6,
    asistanMesaj: 400,
    raftaAyirt: true,
  );

  static const FiyatlandirmaKatmani proMagaza = FiyatlandirmaKatmani(
    kod: 'pro_magaza',
    ad: 'Pro Mağaza',
    denemeGun: 0,
    listeAylikKurus: 1098000,
    lansmanAylikKurus: 549000,
    listeYillikKurus: 13176000,
    lansmanYillikKurus: 5490000,
    faturaAdet: 25,
    faturaSatir: 900,
    gorunurUrun: 3000,
    blogYazisi: 12,
    asistanMesaj: 1000,
    raftaAyirt: true,
  );

  static const List<FiyatlandirmaKatmani> ucretliPaketler = [
    esnafVitrin,
    buyuyenMagaza,
    proMagaza,
  ];

  static const Map<String, FiyatlandirmaKatmani> tumKatmanlar = {
    'tanisma': tanisma,
    'pasif_kartvizit': pasifKartvizit,
    'esnaf_vitrin': esnafVitrin,
    'buyuyen_magaza': buyuyenMagaza,
    'pro_magaza': proMagaza,
  };
}

class FiyatlandirmaKatmani {
  const FiyatlandirmaKatmani({
    required this.kod,
    required this.ad,
    required this.denemeGun,
    required this.listeAylikKurus,
    required this.lansmanAylikKurus,
    required this.listeYillikKurus,
    required this.lansmanYillikKurus,
    required this.faturaAdet,
    required this.faturaSatir,
    required this.gorunurUrun,
    required this.blogYazisi,
    required this.asistanMesaj,
    required this.raftaAyirt,
  });

  final String kod;
  final String ad;
  final int denemeGun;
  final int listeAylikKurus;
  final int lansmanAylikKurus;
  final int listeYillikKurus;
  final int lansmanYillikKurus;
  final int faturaAdet;
  final int faturaSatir;
  final int gorunurUrun;
  final int blogYazisi;
  final int asistanMesaj;
  final bool raftaAyirt;
}

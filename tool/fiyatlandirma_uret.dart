// shared/fiyatlandirma.json → lib/config/fiyatlandirma.g.dart
// Çalıştırma: dart run tool/fiyatlandirma_uret.dart

import 'dart:convert';
import 'dart:io';

String quote(String value) => "'${value.replaceAll("'", r"\'")}'";

String fiyatMetni(int kurus, String simge) {
  final tamKisim = kurus ~/ 100;
  final kurusKisim = kurus % 100;
  if (kurusKisim == 0) {
    return '$tamKisim $simge';
  }
  final ondalik = kurusKisim.toString().padLeft(2, '0');
  return '$tamKisim,$ondalik $simge';
}

String kalipDoldur(String kalip, String fiyat, String aylikBedel) =>
    kalip.replaceAll('{aylikBedel}', aylikBedel).replaceAll('{fiyat}', fiyat);

const List<String> katmanKodlari = [
  'tanisma',
  'pasif_kartvizit',
  'esnaf_vitrin',
  'buyuyen_magaza',
  'pro_magaza',
];

const Map<String, String> katmanDegiskenAdlari = {
  'tanisma': 'tanisma',
  'pasif_kartvizit': 'pasifKartvizit',
  'esnaf_vitrin': 'esnafVitrin',
  'buyuyen_magaza': 'buyuyenMagaza',
  'pro_magaza': 'proMagaza',
};

int sayiDegeri(Map<String, dynamic> kaynak, String anahtar, String baglam) {
  final deger = kaynak[anahtar] ?? 0;
  if (deger is! int || deger < 0) {
    throw StateError('$baglam.$anahtar geçersiz: $deger');
  }
  return deger;
}

String katmanSabiti(String kod, Map<String, dynamic> katman) {
  final degisken = katmanDegiskenAdlari[kod];
  if (degisken == null) {
    throw StateError('Bilinmeyen katman: $kod');
  }
  final ad = (katman['ad'] ?? '').toString().trim();
  if (ad.isEmpty) {
    throw StateError('$kod katmanının adı boş olamaz.');
  }
  final kotalarHam = katman['kotalar'];
  if (kotalarHam is! Map) {
    throw StateError('$kod katmanının kotaları yok.');
  }
  final kotalar = Map<String, dynamic>.from(kotalarHam);

  return '''
  static const FiyatlandirmaKatmani $degisken = FiyatlandirmaKatmani(
    kod: ${quote(kod)},
    ad: ${quote(ad)},
    denemeGun: ${sayiDegeri(katman, 'denemeGun', kod)},
    listeAylikKurus: ${sayiDegeri(katman, 'listeAylikKurus', kod)},
    lansmanAylikKurus: ${sayiDegeri(katman, 'lansmanAylikKurus', kod)},
    listeYillikKurus: ${sayiDegeri(katman, 'listeYillikKurus', kod)},
    lansmanYillikKurus: ${sayiDegeri(katman, 'lansmanYillikKurus', kod)},
    faturaAdet: ${sayiDegeri(kotalar, 'faturaAdet', kod)},
    faturaSatir: ${sayiDegeri(kotalar, 'faturaSatir', kod)},
    gorunurUrun: ${sayiDegeri(kotalar, 'aktifUrun', kod)},
    blogYazisi: ${sayiDegeri(kotalar, 'blogYazisi', kod)},
    asistanMesaj: ${sayiDegeri(kotalar, 'asistanMesaj', kod)},
    raftaAyirt: ${kotalar['raftaAyirt'] == true},
  );
''';
}

void main() {
  final root = Directory.current.path;
  final source = File('$root/shared/fiyatlandirma.json');
  final decoded = jsonDecode(source.readAsStringSync()) as Map<String, dynamic>;

  final kurus = decoded['aylikPremiumKurus'] as int;
  final paraBirimi = decoded['paraBirimi'] as String;
  final simge = decoded['paraBirimiSimgesi'] as String;
  final kaliplar = (decoded['metinKaliplari'] as Map).cast<String, dynamic>();

  if (kurus <= 0) {
    throw StateError('Aylık premium bedeli pozitif kuruş olmalı.');
  }

  final fiyat = fiyatMetni(kurus, simge);
  final aylikBedel = kalipDoldur(kaliplar['aylikBedel'] as String, fiyat, '');

  String metin(String anahtar) =>
      kalipDoldur(kaliplar[anahtar] as String, fiyat, aylikBedel);

  final katmanlarHam = decoded['katmanlar'];
  if (katmanlarHam is! Map) {
    throw StateError('shared/fiyatlandirma.json içinde katmanlar yok.');
  }
  final katmanlar = Map<String, dynamic>.from(katmanlarHam);

  final buffer =
      StringBuffer()
        ..writeln('// shared/fiyatlandirma.json dosyasından üretildi.')
        ..writeln('// ELLE DÜZENLENMEZ — dart run tool/fiyatlandirma_uret.dart')
        ..writeln()
        ..writeln('/// Aylık premium bedeli, kuruş.')
        ..writeln('const int aylikPremiumKurus = $kurus;')
        ..writeln()
        ..writeln('/// Para birimi kodu (yapısal veri için).')
        ..writeln('const String paraBirimi = ${quote(paraBirimi)};')
        ..writeln()
        ..writeln('/// Görüntülenen bedel, ör. 1295 TL.')
        ..writeln('const String aylikPremiumFiyat = ${quote(fiyat)};')
        ..writeln()
        ..writeln('/// Aylık bedel cümlesi, ör. Aylık 1295 TL.')
        ..writeln('const String aylikPremiumBedel = ${quote(aylikBedel)};')
        ..writeln()
        ..writeln('/// Premium olmayan vitrin kartı rozeti.')
        ..writeln(
          'const String premiumDegilRozet = ${quote(metin('premiumDegilRozet'))};',
        )
        ..writeln()
        ..writeln('/// Yayın çağrısı düğmesi.')
        ..writeln(
          'const String premiumIleYayinla = ${quote(metin('premiumIleYayinla'))};',
        )
        ..writeln()
        ..writeln('/// Yayın kapısı uyarısı.')
        ..writeln(
          'const String yayinKapisiUyarisi = ${quote(metin('yayinKapisiUyarisi'))};',
        )
        ..writeln()
        ..writeln('class Fiyatlandirma {')
        ..writeln('  const Fiyatlandirma._();')
        ..writeln();

  for (final kod in katmanKodlari) {
    final ham = katmanlar[kod];
    if (ham is! Map) {
      throw StateError('shared/fiyatlandirma.json içinde $kod katmanı yok.');
    }
    buffer.write(katmanSabiti(kod, Map<String, dynamic>.from(ham)));
    buffer.writeln();
  }

  buffer
    ..writeln('  static const List<FiyatlandirmaKatmani> ucretliPaketler = [')
    ..writeln('    esnafVitrin,')
    ..writeln('    buyuyenMagaza,')
    ..writeln('    proMagaza,')
    ..writeln('  ];')
    ..writeln()
    ..writeln(
      '  static const Map<String, FiyatlandirmaKatmani> tumKatmanlar = {',
    );

  for (final kod in katmanKodlari) {
    final anahtar = quote(kod);
    buffer.writeln('    $anahtar: ${katmanDegiskenAdlari[kod]},');
  }

  buffer
    ..writeln('  };')
    ..writeln('}')
    ..writeln()
    ..writeln('class FiyatlandirmaKatmani {')
    ..writeln('  const FiyatlandirmaKatmani({')
    ..writeln('    required this.kod,')
    ..writeln('    required this.ad,')
    ..writeln('    required this.denemeGun,')
    ..writeln('    required this.listeAylikKurus,')
    ..writeln('    required this.lansmanAylikKurus,')
    ..writeln('    required this.listeYillikKurus,')
    ..writeln('    required this.lansmanYillikKurus,')
    ..writeln('    required this.faturaAdet,')
    ..writeln('    required this.faturaSatir,')
    ..writeln('    required this.gorunurUrun,')
    ..writeln('    required this.blogYazisi,')
    ..writeln('    required this.asistanMesaj,')
    ..writeln('    required this.raftaAyirt,')
    ..writeln('  });')
    ..writeln()
    ..writeln('  final String kod;')
    ..writeln('  final String ad;')
    ..writeln('  final int denemeGun;')
    ..writeln('  final int listeAylikKurus;')
    ..writeln('  final int lansmanAylikKurus;')
    ..writeln('  final int listeYillikKurus;')
    ..writeln('  final int lansmanYillikKurus;')
    ..writeln('  final int faturaAdet;')
    ..writeln('  final int faturaSatir;')
    ..writeln('  final int gorunurUrun;')
    ..writeln('  final int blogYazisi;')
    ..writeln('  final int asistanMesaj;')
    ..writeln('  final bool raftaAyirt;')
    ..writeln('}');

  File(
    '$root/lib/config/fiyatlandirma.g.dart',
  ).writeAsStringSync(buffer.toString());

  stdout.writeln('aylık premium: $fiyat ($kurus kuruş, $paraBirimi)');
  stdout.writeln('rozet: ${metin('premiumDegilRozet')}');
}

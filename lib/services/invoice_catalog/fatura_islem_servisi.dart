import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:vixrex/config/public_site_config.dart';
import 'package:vixrex/core/result.dart';
import 'package:vixrex/utils/failure.dart';

class FaturaBeklemeIptali {
  final Completer<void> _tamamlayici = Completer<void>();
  bool _iptalEdildi = false;

  bool get iptalEdildi => _iptalEdildi;
  Future<void> get onIptal => _tamamlayici.future;

  void iptalEt() {
    if (_iptalEdildi) return;
    _iptalEdildi = true;
    if (!_tamamlayici.isCompleted) {
      _tamamlayici.complete();
    }
  }
}

class FaturaBeklemeIptalHatasi extends Failure {
  FaturaBeklemeIptalHatasi([
    super.message = 'Fatura hazırlama beklemesi iptal edildi.',
  ]);
}

String? faturaIslemKimligiCikar(Map<String, dynamic> govde) {
  for (final anahtar in const ['islemKimligi', 'islem_id', 'job_id']) {
    final deger = (govde[anahtar] ?? '').toString().trim();
    if (deger.isNotEmpty) return deger;
  }
  return null;
}

bool faturaYanitiHazirlaniyorMu(int statusCode, Map<String, dynamic> govde) {
  if (statusCode == 202 || govde['hazirlaniyor'] == true) return true;
  if (govde['tamam'] == true || govde['satirlar'] is List) return false;
  final durum =
      (govde['durum'] ?? govde['status'] ?? '').toString().trim().toLowerCase();
  return durum == 'pending' ||
      durum == 'queued' ||
      durum == 'in_progress' ||
      durum == 'processing' ||
      durum == 'hazirlaniyor' ||
      durum == 'bekliyor' ||
      durum == 'okunuyor' ||
      durum == 'kartlaniyor';
}

Future<T?> sureliVeIptalliCalistir<T>(
  Future<T> Function() uretici, {
  required Duration zamanAsimi,
  FaturaBeklemeIptali? iptal,
}) async {
  if (iptal != null && iptal.iptalEdildi) return null;
  final tamamlayici = Completer<T?>();
  final zamanlayici = Timer(zamanAsimi, () {
    if (!tamamlayici.isCompleted) {
      tamamlayici.completeError(
        TimeoutException('Fatura isteği zaman aşımına uğradı.', zamanAsimi),
      );
    }
  });
  if (iptal != null) {
    unawaited(
      iptal.onIptal.then((_) {
        zamanlayici.cancel();
        if (!tamamlayici.isCompleted) {
          tamamlayici.complete(null);
        }
      }),
    );
  }
  unawaited(
    Future<T>.sync(uretici).then(
      (deger) {
        zamanlayici.cancel();
        if (!tamamlayici.isCompleted) {
          tamamlayici.complete(deger);
        }
      },
      onError: (Object hata, StackTrace iz) {
        zamanlayici.cancel();
        if (!tamamlayici.isCompleted) {
          tamamlayici.completeError(hata, iz);
        }
      },
    ),
  );
  return tamamlayici.future;
}

class _HamFaturaYaniti {
  final int statusCode;
  final Map<String, String> headers;
  final Map<String, dynamic>? veri;
  final bool agHatasi;
  final bool iptalEdildi;

  const _HamFaturaYaniti({
    required this.statusCode,
    this.headers = const {},
    this.veri,
    this.agHatasi = false,
    this.iptalEdildi = false,
  });
}

class FaturaIslemServisi {
  static const Duration varsayilanYoklamaAraligi = Duration(milliseconds: 2500);
  static const Duration varsayilanYoklamaZamanAsimi = Duration(minutes: 10);

  final http.Client? httpClient;
  final String? originOverride;
  final Duration pollInterval;
  final Duration pollTimeout;
  final Duration requestTimeout;
  final int maxConsecutiveNetworkErrors;
  final int maxConsecutiveTransientHttpErrors;
  final Future<void> Function(Duration)? bekle;

  const FaturaIslemServisi({
    this.httpClient,
    this.originOverride,
    this.pollInterval = varsayilanYoklamaAraligi,
    this.pollTimeout = varsayilanYoklamaZamanAsimi,
    this.requestTimeout = const Duration(seconds: 90),
    this.maxConsecutiveNetworkErrors = 6,
    this.maxConsecutiveTransientHttpErrors = 6,
    this.bekle,
  });

  Future<Result<Map<String, dynamic>>> listele({
    required String slug,
    required String editToken,
  }) => _istek('GET', '/api/fatura-islem', slug, editToken);

  Future<Result<Map<String, dynamic>>> yukle({
    required String slug,
    required String editToken,
    required String islemKimligi,
    bool beklemeyeIzinVer = false,
    FaturaBeklemeIptali? iptal,
  }) => _istek(
    'GET',
    '/api/fatura-islem',
    slug,
    editToken,
    alanlar: {'islemKimligi': islemKimligi},
    beklemeyeIzinVer: beklemeyeIzinVer,
    iptal: iptal,
  );

  Future<Result<Map<String, dynamic>>> urundenBul({
    required String slug,
    required String editToken,
    required String urunId,
  }) => _istek(
    'GET',
    '/api/fatura-islem',
    slug,
    editToken,
    alanlar: {'urunId': urunId},
  );

  Future<Result<Map<String, dynamic>>> kaydet({
    required String slug,
    required String editToken,
    required String islemKimligi,
    required List<Map<String, dynamic>> satirlar,
  }) async {
    const parcaSiniri = 100;
    Map<String, dynamic>? sonYanit;
    var toplamKaydedilen = 0;
    for (
      var baslangic = 0;
      baslangic < satirlar.length;
      baslangic += parcaSiniri
    ) {
      final bitis =
          baslangic + parcaSiniri > satirlar.length
              ? satirlar.length
              : baslangic + parcaSiniri;
      final parca = satirlar.sublist(baslangic, bitis);
      final sonuc = await _istek(
        'PUT',
        '/api/fatura-islem',
        slug,
        editToken,
        alanlar: {'islemKimligi': islemKimligi, 'satirlar': parca},
      );
      if (sonuc.isFailure) return sonuc;
      sonYanit = sonuc.data;
      final kaydedilen = sonYanit?['kaydedilen'];
      if (kaydedilen is! num || kaydedilen.toInt() != parca.length) {
        return Result.failure(
          Failure(
            'Fatura seçimleri eksik kaydedildi '
            '($toplamKaydedilen/${satirlar.length} satır). Tekrar dene.',
          ),
        );
      }
      toplamKaydedilen += parca.length;
    }
    if (satirlar.isEmpty) {
      return _istek(
        'PUT',
        '/api/fatura-islem',
        slug,
        editToken,
        alanlar: {'islemKimligi': islemKimligi, 'satirlar': satirlar},
      );
    }
    return Result.success(<String, dynamic>{
      ...?sonYanit,
      'tamam': true,
      'kaydedilen': toplamKaydedilen,
    });
  }

  Future<Result<Map<String, dynamic>>> duzelt({
    required String slug,
    required String editToken,
    required String islemKimligi,
    required int satirSirasi,
    required String ad,
    required String model,
    required String barkod,
    required String marka,
  }) => _istek(
    'POST',
    '/api/fatura-satir-duzelt',
    slug,
    editToken,
    alanlar: {
      'islemKimligi': islemKimligi,
      'satirSirasi': satirSirasi,
      'ad': ad,
      'model': model,
      'barkod': barkod,
      'marka': marka,
    },
  );

  Future<Result<Map<String, dynamic>>> sonucuBekle({
    required String slug,
    required String editToken,
    required String islemKimligi,
    FaturaBeklemeIptali? iptal,
    Duration? pollIntervalOverride,
    Duration? pollTimeoutOverride,
    Future<void> Function(Duration)? bekleOverride,
  }) async {
    if (slug.trim().isEmpty || editToken.trim().isEmpty) {
      return Result.failure(Failure('Vitrin oturumu bulunamadı.'));
    }
    final bekleyenKimlik = islemKimligi.trim();
    if (bekleyenKimlik.isEmpty) {
      return Result.failure(
        Failure('Fatura hazırlama yanıtında işlem kimliği eksik.'),
      );
    }
    if (iptal != null && iptal.iptalEdildi) {
      return Result.failure(FaturaBeklemeIptalHatasi());
    }

    final tabanAralik = pollIntervalOverride ?? pollInterval;
    final zamanAsimi = pollTimeoutOverride ?? pollTimeout;
    final etkinBekle = bekleOverride ?? bekle;
    final disClient = httpClient;
    final client = disClient ?? http.Client();
    final kronometre = Stopwatch()..start();
    var planlananBekleme = Duration.zero;
    var deneme = 0;
    var hemenSorgula = false;
    var ardisikAgHatasi = 0;
    var ardisikGeciciHttpHatasi = 0;

    try {
      while (true) {
        if (iptal != null && iptal.iptalEdildi) {
          return Result.failure(FaturaBeklemeIptalHatasi());
        }
        final gecen = _etkinGecenSure(kronometre.elapsed, planlananBekleme);
        final kalan = zamanAsimi - gecen;
        if (kalan <= Duration.zero) {
          return Result.failure(_zamanAsimiHatasi());
        }

        if (!hemenSorgula) {
          final hesaplanan = _sorgulamaAraligi(tabanAralik, deneme);
          final beklemeSuresi = hesaplanan < kalan ? hesaplanan : kalan;
          final devamMi = await _iptalDuyarliBekle(
            beklemeSuresi,
            iptal,
            etkinBekle,
          );
          if (!devamMi || (iptal != null && iptal.iptalEdildi)) {
            return Result.failure(FaturaBeklemeIptalHatasi());
          }
          planlananBekleme += beklemeSuresi;
        }
        hemenSorgula = false;

        if (_etkinGecenSure(kronometre.elapsed, planlananBekleme) >=
            zamanAsimi) {
          return Result.failure(_zamanAsimiHatasi());
        }

        final yanit = await _hamIstek(
          'GET',
          '/api/fatura-islem',
          slug,
          editToken,
          alanlar: {'islemKimligi': bekleyenKimlik},
          paylasilanClient: client,
          iptal: iptal,
        );

        if (yanit.iptalEdildi || (iptal != null && iptal.iptalEdildi)) {
          return Result.failure(FaturaBeklemeIptalHatasi());
        }

        if (yanit.agHatasi) {
          ardisikAgHatasi += 1;
          if (ardisikAgHatasi >= maxConsecutiveNetworkErrors) {
            return Result.failure(
              Failure(
                'Sunucuyla bağlantı kurulamadı. İnternet bağlantını kontrol '
                'edip aynı faturadan devam edebilirsin.',
              ),
            );
          }
          final geriCekilme = _agHatasiBeklemesi(tabanAralik, ardisikAgHatasi);
          final simdikiGecen = _etkinGecenSure(
            kronometre.elapsed,
            planlananBekleme,
          );
          if (simdikiGecen + geriCekilme >= zamanAsimi) {
            return Result.failure(_zamanAsimiHatasi());
          }
          final devamMi = await _iptalDuyarliBekle(
            geriCekilme,
            iptal,
            etkinBekle,
          );
          if (!devamMi || (iptal != null && iptal.iptalEdildi)) {
            return Result.failure(FaturaBeklemeIptalHatasi());
          }
          planlananBekleme += geriCekilme;
          hemenSorgula = true;
          continue;
        }

        ardisikAgHatasi = 0;

        if (yanit.statusCode < 200 || yanit.statusCode >= 300) {
          final hataMesaji = _hataMesajiCikar(
            yanit.veri,
            'Fatura hazırlama isteği başarısız oldu '
            '(HTTP ${yanit.statusCode}).',
          );
          if (!_yenidenDenenebilirMi(yanit.statusCode)) {
            return Result.failure(Failure(hataMesaji));
          }
          ardisikGeciciHttpHatasi += 1;
          if (ardisikGeciciHttpHatasi >= maxConsecutiveTransientHttpErrors) {
            return Result.failure(Failure(hataMesaji));
          }
          final beklenecek = _yenidenDenemeBeklemesi(
            yanit.headers,
            tabanAralik,
          );
          final simdikiGecen = _etkinGecenSure(
            kronometre.elapsed,
            planlananBekleme,
          );
          if (simdikiGecen + beklenecek >= zamanAsimi) {
            return Result.failure(Failure(hataMesaji));
          }
          final devamMi = await _iptalDuyarliBekle(
            beklenecek,
            iptal,
            etkinBekle,
          );
          if (!devamMi || (iptal != null && iptal.iptalEdildi)) {
            return Result.failure(FaturaBeklemeIptalHatasi());
          }
          planlananBekleme += beklenecek;
          hemenSorgula = true;
          continue;
        }

        ardisikGeciciHttpHatasi = 0;

        final govde = yanit.veri;
        if (govde == null) {
          return Result.failure(Failure('Sunucu yanıtı okunamadı.'));
        }

        if (faturaYanitiHazirlaniyorMu(yanit.statusCode, govde)) {
          final donenKimlik = faturaIslemKimligiCikar(govde);
          if (donenKimlik != null && donenKimlik != bekleyenKimlik) {
            return Result.failure(
              Failure(
                'Fatura hazırlama yanıtı beklenen işlem kimliğiyle '
                'eşleşmiyor.',
              ),
            );
          }
          deneme += 1;
          continue;
        }

        final acikHata = (govde['hata'] ?? '').toString().trim();
        if (govde['tamam'] == false ||
            (acikHata.isNotEmpty && govde['satirlar'] is! List)) {
          return Result.failure(
            Failure(
              acikHata.isNotEmpty ? acikHata : 'Fatura işlemi tamamlanamadı.',
            ),
          );
        }

        final donenKimlik = faturaIslemKimligiCikar(govde);
        if (donenKimlik != null && donenKimlik != bekleyenKimlik) {
          return Result.failure(
            Failure('Fatura sonucu beklenen işlem kimliğiyle eşleşmiyor.'),
          );
        }

        final tamamlanan = <String, dynamic>{...govde};
        if ((tamamlanan['islemKimligi'] ?? '').toString().trim().isEmpty) {
          tamamlanan['islemKimligi'] = bekleyenKimlik;
        }
        return Result.success(tamamlanan);
      }
    } finally {
      if (disClient == null) client.close();
    }
  }

  Future<Result<Map<String, dynamic>>> _istek(
    String method,
    String path,
    String slug,
    String editToken, {
    Map<String, dynamic> alanlar = const {},
    bool beklemeyeIzinVer = false,
    FaturaBeklemeIptali? iptal,
  }) async {
    if (slug.trim().isEmpty || editToken.trim().isEmpty) {
      return Result.failure(Failure('Vitrin oturumu bulunamadı.'));
    }
    final yanit = await _hamIstek(
      method,
      path,
      slug,
      editToken,
      alanlar: alanlar,
      iptal: iptal,
    );
    if (yanit.iptalEdildi) {
      return Result.failure(FaturaBeklemeIptalHatasi());
    }
    if (yanit.agHatasi) {
      return Result.failure(
        Failure(
          'Fatura işlemi tamamlanamadı. Bağlantını kontrol edip tekrar dene.',
        ),
      );
    }
    final data = yanit.veri;
    if (data == null) {
      return Result.failure(Failure('Sunucu yanıtı okunamadı.'));
    }
    if (beklemeyeIzinVer &&
        yanit.statusCode >= 200 &&
        yanit.statusCode < 300 &&
        faturaYanitiHazirlaniyorMu(yanit.statusCode, data)) {
      return Result.success(<String, dynamic>{'hazirlaniyor': true, ...data});
    }
    if (yanit.statusCode < 200 || yanit.statusCode >= 300) {
      return Result.failure(
        Failure(_hataMesajiCikar(data, 'Fatura işlemi tamamlanamadı.')),
      );
    }
    if (data['tamam'] != true) {
      return Result.failure(
        Failure(_hataMesajiCikar(data, 'Fatura işlemi tamamlanamadı.')),
      );
    }
    return Result.success(data);
  }

  Future<_HamFaturaYaniti> _hamIstek(
    String method,
    String path,
    String slug,
    String editToken, {
    Map<String, dynamic> alanlar = const {},
    http.Client? paylasilanClient,
    FaturaBeklemeIptali? iptal,
  }) async {
    final disClient = paylasilanClient ?? httpClient;
    final client = disClient ?? http.Client();
    try {
      var uri = Uri.parse(
        PublicSiteConfig.buildPublicLink(
          path,
          configuredOriginOverride: originOverride,
        ),
      );
      final body = {'slug': slug, ...alanlar};
      if (method == 'GET') {
        uri = uri.replace(
          queryParameters: body.map(
            (key, value) => MapEntry(key, value.toString()),
          ),
        );
      }
      final request = http.Request(method, uri)
        ..headers.addAll({
          'content-type': 'application/json; charset=utf-8',
          'x-vixrex-edit-token': editToken,
        });
      if (method != 'GET') request.body = jsonEncode(body);
      final yanitCifti = await sureliVeIptalliCalistir(
        () async {
          final response = await client.send(request);
          final metin = await response.stream.bytesToString();
          return (response, metin);
        },
        zamanAsimi: requestTimeout,
        iptal: iptal,
      );
      if (yanitCifti == null || (iptal != null && iptal.iptalEdildi)) {
        return const _HamFaturaYaniti(statusCode: 0, iptalEdildi: true);
      }
      final response = yanitCifti.$1;
      final govdeMetni = yanitCifti.$2;
      Map<String, dynamic>? data;
      try {
        final decoded = jsonDecode(govdeMetni);
        if (decoded is Map) {
          data = Map<String, dynamic>.from(decoded);
        }
      } catch (_) {
        data = null;
      }
      return _HamFaturaYaniti(
        statusCode: response.statusCode,
        headers: response.headers,
        veri: data,
      );
    } catch (_) {
      if (iptal != null && iptal.iptalEdildi) {
        return const _HamFaturaYaniti(statusCode: 0, iptalEdildi: true);
      }
      return const _HamFaturaYaniti(statusCode: 0, agHatasi: true);
    } finally {
      if (disClient == null) client.close();
    }
  }

  Duration _etkinGecenSure(Duration gercek, Duration planlanan) =>
      gercek >= planlanan ? gercek : planlanan;

  Duration _sorgulamaAraligi(Duration taban, int deneme) {
    final tabanMs = taban.inMilliseconds;
    if (tabanMs <= 0) return Duration.zero;
    if (deneme < 4) return taban;
    if (deneme < 12) return Duration(milliseconds: (tabanMs * 14) ~/ 10);
    return Duration(milliseconds: (tabanMs * 16) ~/ 10);
  }

  Duration _agHatasiBeklemesi(Duration taban, int hataSayisi) {
    final tabanMs = taban.inMilliseconds <= 0 ? 500 : taban.inMilliseconds;
    final carpan = hataSayisi >= 4 ? 4 : hataSayisi;
    final aday = tabanMs * carpan;
    return Duration(milliseconds: aday > 10000 ? 10000 : aday);
  }

  bool _yenidenDenenebilirMi(int statusCode) =>
      statusCode == 408 ||
      statusCode == 429 ||
      statusCode == 502 ||
      statusCode == 503 ||
      statusCode == 504;

  Duration _yenidenDenemeBeklemesi(
    Map<String, String> headers,
    Duration taban,
  ) {
    String? retryHam;
    for (final giris in headers.entries) {
      if (giris.key.toLowerCase() == 'retry-after') {
        retryHam = giris.value.trim();
        break;
      }
    }
    final saniye = retryHam == null ? null : int.tryParse(retryHam);
    if (saniye != null && saniye > 0) {
      final sinirli = saniye > 30 ? 30 : saniye;
      return Duration(seconds: sinirli);
    }
    final tabanMs = taban.inMilliseconds <= 0 ? 1000 : taban.inMilliseconds * 2;
    return Duration(milliseconds: tabanMs > 10000 ? 10000 : tabanMs);
  }

  Future<bool> _iptalDuyarliBekle(
    Duration sure,
    FaturaBeklemeIptali? iptal,
    Future<void> Function(Duration)? ozelBekle,
  ) async {
    if (iptal != null && iptal.iptalEdildi) return false;
    if (sure <= Duration.zero) return true;
    if (ozelBekle != null) {
      await ozelBekle(sure);
      return !(iptal != null && iptal.iptalEdildi);
    }
    final tamamlayici = Completer<bool>();
    final zamanlayici = Timer(sure, () {
      if (!tamamlayici.isCompleted) tamamlayici.complete(true);
    });
    if (iptal != null) {
      unawaited(
        iptal.onIptal.then((_) {
          zamanlayici.cancel();
          if (!tamamlayici.isCompleted) tamamlayici.complete(false);
        }),
      );
    }
    return tamamlayici.future;
  }

  Failure _zamanAsimiHatasi() => Failure(
    'Fatura hazırlığı beklenenden uzun sürdü. Ürünler arka planda '
    'hazırlanmaya devam ediyor; biraz sonra fatura geçmişinden tekrar '
    'açabilirsin.',
  );

  String _hataMesajiCikar(Map<String, dynamic>? govde, String yedek) {
    final mesaj = (govde?['hata'] ?? '').toString().trim();
    return mesaj.isNotEmpty ? mesaj : yedek;
  }
}

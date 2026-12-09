import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:vixrex/config/public_site_config.dart';

class LocationResult {
  const LocationResult._({
    this.position,
    this.approximatePosition,
    this.errorMessage,
  });

  factory LocationResult.success(Position position) =>
      LocationResult._(position: position);

  factory LocationResult.approximate(Position position, String message) =>
      LocationResult._(approximatePosition: position, errorMessage: message);

  factory LocationResult.failure(String message) =>
      LocationResult._(errorMessage: message);

  final Position? position;
  final Position? approximatePosition;
  final String? errorMessage;

  bool get isSuccess => position != null;
  bool get hasApproximatePosition => approximatePosition != null;
  Position? get bestPosition => position ?? approximatePosition;
}

class LocationService {
  const LocationService({http.Client? httpClient, String? originOverride})
    : _httpClient = httpClient,
      _originOverride = originOverride;

  final http.Client? _httpClient;
  final String? _originOverride;

  /// Kabul edilen en büyük sapma. Bunun üstündeki konum KULLANILMAZ.
  ///
  /// NEDEN 100 (2026-08-07'de 10'dan yükseltildi):
  /// 10 metre yalnız yerel GPS donanımıyla tutturulabilir. Esnafın büyük
  /// çoğunluğu vitrinini TARAYICIDAN kuruyor ve tarayıcı konumu 20-60
  /// metre sapmayla verir — telefonda bile. Sonuç: eşik hiç geçilemiyor,
  /// adres çözümleme adımına HİÇ ULAŞILAMIYORDU. Casper 2026-08-07'de
  /// bunu yaşadı: "koordinat kaydedildi diyor ama il/ilçe/adres boş".
  ///
  /// 100 metre hem gerçekçi hem güvenli: masaüstünde Wi-Fi/IP'den gelen
  /// kilometrelerce sapmayı hâlâ eler, telefondan gelen gerçek konumu
  /// kabul eder. Asıl teslim edilen zaten ADRES METNİ (mahalle + sokak);
  /// pin 50 metre kaysa da müşteri doğru sokağa gider.
  static const double maxAcceptedAccuracyMeters = 100.0;
  static const Duration _streamWaitDuration = Duration(seconds: 10);
  static const Duration _totalTimeout = Duration(seconds: 12);

  Future<LocationResult> getCurrentLocation() async {
    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) {
      return LocationResult.failure(
        'Konum servisleri devre disi. Lutfen cihazinizda konumu acin.',
      );
    }

    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
      if (permission == LocationPermission.denied) {
        return LocationResult.failure(
          'Konum izni reddedildi. Konum almak icin izin vermelisiniz.',
        );
      }
    }

    if (permission == LocationPermission.deniedForever) {
      return LocationResult.failure(
        'Konum izinleri kalici olarak reddedildi. '
        'Tarayici ayarlarindan izin verin.',
      );
    }

    try {
      final position = await _fetchBestPosition(_buildLocationSettings());
      if (position.accuracy <= maxAcceptedAccuracyMeters) {
        return LocationResult.success(position);
      }
      return LocationResult.approximate(
        position,
        buildAccuracyMessage(position.accuracy),
      );
    } on TimeoutException {
      return LocationResult.failure(
        'Konum alinamadi. Lutfen tekrar deneyin veya adresi elle yazin.',
      );
    } catch (error) {
      final errorText = error.toString().toLowerCase();
      if (errorText.contains('timeout') || errorText.contains('time out')) {
        return LocationResult.failure(
          'Konum alinamadi. Lutfen tekrar deneyin veya adresi elle yazin.',
        );
      }
      return LocationResult.failure('Konum alinirken hata olustu: $error');
    }
  }

  static String buildAccuracyMessage(double accuracyMeters) {
    final accuracyText = accuracyMeters.toStringAsFixed(0);
    if (accuracyMeters <= maxAcceptedAccuracyMeters) {
      return 'Konum basariyla alindi. Hata payi: yaklasik $accuracyText m.';
    }
    // ADRES DOLDURULDU, IGNE BEKLETILDI.
    //
    // Eskiden bu durumda hicbir sey yapilmiyordu — ne adres, ne il, ne
    // ilce. Esnaf bos ekrana bakiyordu (2026-08-07). Oysa 300 metre
    // sapmayla bile il, ilce ve mahalle DOGRU cikar; musteriyi yanlis
    // sokaga gonderen sey harita ignesidir, adres metni degil.
    return 'Adres bulundu, haritadaki isaret bekletildi: yaklasik '
        '$accuracyText m sapma var. Adresi kontrol et, gerekirse duzelt. '
        'Isaretin tam yerine oturmasi icin Vixrex\'i TELEFONDAN ac ve '
        'acik alanda tekrar dene — bilgisayar tarayicisi konumu Wi-Fi '
        'uzerinden tahmin ettigi icin bu kadar sapiyor.';
  }

  static Uri buildGoogleMapsSearchUri(double latitude, double longitude) {
    return Uri.https('www.google.com', '/maps/search/', {
      'api': '1',
      'query': '$latitude,$longitude',
    });
  }

  static Uri buildGoogleMapsDirectionsUri(double latitude, double longitude) {
    return Uri.https('www.google.com', '/maps/dir/', {
      'api': '1',
      'destination': '$latitude,$longitude',
    });
  }

  LocationSettings _buildLocationSettings() {
    if (kIsWeb) {
      return WebSettings(
        accuracy: LocationAccuracy.best,
        maximumAge: Duration.zero,
        timeLimit: _totalTimeout,
      );
    }
    return const LocationSettings(
      accuracy: LocationAccuracy.best,
      timeLimit: _totalTimeout,
    );
  }

  Future<Position> _fetchBestPosition(LocationSettings settings) async {
    Position? bestPosition;
    final completer = Completer<Position?>();

    final subscription = Geolocator.getPositionStream(
      locationSettings: settings,
    ).listen(
      (position) {
        if (bestPosition == null ||
            position.accuracy < bestPosition!.accuracy) {
          bestPosition = position;
        }

        if (position.accuracy <= maxAcceptedAccuracyMeters &&
            !completer.isCompleted) {
          completer.complete(position);
        }
      },
      onError: (Object error) {
        if (!completer.isCompleted) {
          completer.completeError(error);
        }
      },
    );

    Future<void>.delayed(_streamWaitDuration, () {
      if (!completer.isCompleted) {
        completer.complete(bestPosition);
      }
    });

    Position? position;
    try {
      position = await completer.future.timeout(_totalTimeout);
    } finally {
      await subscription.cancel();
    }

    final resolvedPosition =
        position ??
        await Geolocator.getCurrentPosition(locationSettings: settings);

    return resolvedPosition;
  }

  static String formatMahalleEtiketi(String suburb) {
    final ad = suburb.trim();
    if (ad.isEmpty) return '';
    // MAHALLE EKI TEKRARLANMAZ.
    //
    // OpenStreetMap mahalle adini cogu zaman zaten "... Mahallesi"
    // diye veriyor. Sonuna bir de "Mah." eklenince vitrinin yuzunde
    // "Adem Yavuz Mahallesi., Umraniye" gibi bozuk bir satir cikti
    // (2026-08-08, Casper'in vitrininde goruldu).
    final kucuk = ad.toLowerCase();
    final ekVar =
        kucuk.endsWith('mahallesi') ||
        kucuk.endsWith('mahalle') ||
        kucuk.endsWith('mah.') ||
        kucuk.endsWith('mah');
    return ekVar ? ad : '$ad Mah.';
  }

  Future<String?> getAddressFromCoordinates(
    double latitude,
    double longitude,
  ) async {
    final ownsClient = _httpClient == null;
    final client = _httpClient ?? http.Client();
    try {
      final baseLink = PublicSiteConfig.buildPublicLink(
        '/api/location/reverse-geocode',
        configuredOriginOverride: _originOverride,
      );
      final url = Uri.parse(baseLink).replace(
        queryParameters: {
          'lat': latitude.toStringAsFixed(6),
          'lng': longitude.toStringAsFixed(6),
        },
      );

      final response = await client
          .get(
            url,
            headers: const {
              'Accept': 'application/json',
              'Accept-Language': 'tr-TR,tr;q=0.9',
            },
          )
          .timeout(const Duration(seconds: 7));

      if (response.statusCode == 200) {
        final decoded = jsonDecode(response.body);
        if (decoded is! Map) return null;
        final konum = decoded['konum'];
        if (konum is! Map) return null;

        final rawAddress = (konum['address'] ?? '').toString().trim();
        final districtName = (konum['districtName'] ?? '').toString().trim();
        final provinceName = (konum['provinceName'] ?? '').toString().trim();

        final parts = <String>[];
        if (rawAddress.isNotEmpty) {
          final segments = rawAddress
              .split(',')
              .map((s) => s.trim())
              .where((s) => s.isNotEmpty)
              .toList(growable: false);
          for (var i = 0; i < segments.length; i++) {
            final seg = segments[i];
            if (i == 0 && seg.toLowerCase().contains('mah')) {
              parts.add(formatMahalleEtiketi(seg));
            } else {
              parts.add(seg);
            }
          }
        }

        final existingLower = parts.join(', ').toLowerCase();
        if (districtName.isNotEmpty &&
            !existingLower.contains(districtName.toLowerCase())) {
          parts.add(districtName);
        }
        if (provinceName.isNotEmpty &&
            provinceName.toLowerCase() != districtName.toLowerCase() &&
            !parts
                .join(', ')
                .toLowerCase()
                .contains(provinceName.toLowerCase())) {
          parts.add(provinceName);
        }

        if (parts.isNotEmpty) {
          return parts.join(', ');
        }
      }
    } catch (e) {
      if (kDebugMode) debugPrint('Reverse geocode error: $e');
    } finally {
      if (ownsClient) {
        client.close();
      }
    }
    return null;
  }
}

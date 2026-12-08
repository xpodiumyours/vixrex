import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vixrex/config/public_site_config.dart';

class BusinessOwnershipStatus {
  const BusinessOwnershipStatus({
    this.storeId,
    this.storeSlug,
    this.storeName,
    required this.isVerified,
  });

  final String? storeId;
  final String? storeSlug;
  final String? storeName;
  final bool isVerified;

  bool get hasPublishedStore =>
      (storeId != null && storeId!.isNotEmpty) ||
      (storeSlug != null && storeSlug!.isNotEmpty);
}

class GoogleBusinessLocationCandidate {
  const GoogleBusinessLocationCandidate({
    required this.name,
    required this.title,
    required this.address,
    this.storeCode,
    this.placeId,
  });

  final String name;
  final String title;
  final String address;
  final String? storeCode;
  final String? placeId;

  factory GoogleBusinessLocationCandidate.fromJson(Map<String, dynamic> json) {
    return GoogleBusinessLocationCandidate(
      name: (json['name'] ?? '').toString().trim(),
      title: (json['title'] ?? '').toString().trim(),
      address: (json['address'] ?? '').toString().trim(),
      storeCode: json['storeCode'] as String?,
      placeId: json['placeId'] as String?,
    );
  }
}

class GoogleBusinessOneClickOutcome {
  const GoogleBusinessOneClickOutcome({
    required this.completed,
    this.requiresSelection = false,
    this.candidates = const [],
    this.matchedLocationTitle,
    this.mapsUrl,
    this.placeActionCreated = false,
  });

  final bool completed;
  final bool requiresSelection;
  final List<GoogleBusinessLocationCandidate> candidates;
  final String? matchedLocationTitle;
  final String? mapsUrl;
  final bool placeActionCreated;
}

class BusinessOwnershipException implements Exception {
  const BusinessOwnershipException(this.message);
  final String message;

  @override
  String toString() => message;
}

class BusinessOwnershipRepository {
  BusinessOwnershipRepository({
    SupabaseClient? client,
    http.Client? httpClient,
    String? originOverride,
    String? Function()? sessionAccessTokenGetter,
  }) : _client = client,
       _httpClient = httpClient,
       _originOverride = originOverride,
       _sessionAccessTokenGetter = sessionAccessTokenGetter;

  final SupabaseClient? _client;
  final http.Client? _httpClient;
  final String? _originOverride;
  final String? Function()? _sessionAccessTokenGetter;

  SupabaseClient get _supabase => _client ?? Supabase.instance.client;

  String _resolveSyncErrorMessage(Map<String, dynamic> data, String reason) {
    final rawHata = data['hata'] ?? data['error'];
    final text = rawHata is String ? rawHata.trim() : '';
    if (text.isNotEmpty) return text;
    if (reason == 'NO_LOCATION') {
      return 'Bu Google hesabında doğrulanmış işletme kaydı bulunamadı.';
    }
    if (reason == 'GBP_UNAVAILABLE') {
      return 'Google İşletme servisine şu an ulaşılamıyor.';
    }
    if (reason == 'NO_PROVIDER_TOKEN') {
      return 'Google İşletme Profili izni alınamadı.';
    }
    return 'Google İşletme Profili eşitlenemedi. Lütfen tekrar deneyin.';
  }

  Future<BusinessOwnershipStatus> getStatus({String? preferredSlug}) async {
    final cleanSlug = preferredSlug?.trim() ?? '';
    final user = _supabase.auth.currentUser;
    if (user == null) {
      return BusinessOwnershipStatus(
        storeSlug: cleanSlug.isNotEmpty ? cleanSlug : null,
        isVerified: false,
      );
    }

    var query = _supabase
        .from('stores')
        .select('id,slug,name,business_verified_at')
        .eq('user_id', user.id)
        .eq('is_published', true);

    if (cleanSlug.isNotEmpty) {
      query = query.eq('slug', cleanSlug);
    }

    final rows = await query.order('created_at').limit(1);

    if (rows.isEmpty) {
      return const BusinessOwnershipStatus(isVerified: false);
    }

    final store = rows.first;
    return BusinessOwnershipStatus(
      storeId: store['id'] as String?,
      storeSlug: store['slug'] as String?,
      storeName: store['name'] as String?,
      isVerified: store['business_verified_at'] != null,
    );
  }

  Future<GoogleBusinessOneClickOutcome> syncOneClickWithGoogle({
    required String storeSlug,
    required String providerToken,
    String? locationName,
  }) async {
    final trimmedSlug = storeSlug.trim();
    if (trimmedSlug.isEmpty) {
      throw const BusinessOwnershipException('Önce vitrininizi yayınlayın.');
    }

    final sessionToken =
        _sessionAccessTokenGetter != null
            ? _sessionAccessTokenGetter()
            : _supabase.auth.currentSession?.accessToken;
    if (sessionToken == null || sessionToken.trim().isEmpty) {
      throw const BusinessOwnershipException(
        'Önce hesabınızı Google ile bağlayın.',
      );
    }

    final endpoint = Uri.parse(
      PublicSiteConfig.buildPublicLink(
        '/api/account/google-business-sync',
        configuredOriginOverride: _originOverride,
      ),
    );

    final ownsClient = _httpClient == null;
    final client = _httpClient ?? http.Client();
    try {
      final cleanLocation = locationName?.trim() ?? '';
      final body = <String, dynamic>{
        'slug': trimmedSlug,
        'providerToken': providerToken,
        'direction': 'one_click',
        if (cleanLocation.isNotEmpty) 'locationName': cleanLocation,
      };

      final response = await client
          .post(
            endpoint,
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'authorization': 'Bearer ${sessionToken.trim()}',
            },
            body: jsonEncode(body),
          )
          .timeout(const Duration(seconds: 15));

      Map<String, dynamic> decoded = const {};
      try {
        final raw = jsonDecode(response.body);
        if (raw is Map) {
          decoded = Map<String, dynamic>.from(raw);
        }
      } catch (_) {
        decoded = const {};
      }

      final reason = (decoded['sebep'] ?? decoded['code'] ?? '').toString();
      if (reason == 'MULTIPLE_LOCATIONS' && decoded['candidates'] is List) {
        final rawList = decoded['candidates'] as List;
        final candidates = <GoogleBusinessLocationCandidate>[];
        for (final item in rawList) {
          if (item is! Map) continue;
          final parsed = GoogleBusinessLocationCandidate.fromJson(
            Map<String, dynamic>.from(item),
          );
          if (parsed.name.isNotEmpty) {
            candidates.add(parsed);
          }
        }
        if (candidates.isNotEmpty) {
          return GoogleBusinessOneClickOutcome(
            completed: false,
            requiresSelection: true,
            candidates: candidates,
          );
        }
      }

      final status = response.statusCode;
      if (status >= 200 && status < 300 && decoded['tamam'] != false) {
        final rawPush = decoded['push'];
        final push =
            rawPush is Map
                ? Map<String, dynamic>.from(rawPush)
                : const <String, dynamic>{};
        final matchTitle = decoded['matchedLocationTitle'];
        final rawTitle = matchTitle ?? decoded['storeName'];
        final rawLink = decoded['mapsUrl'] ?? decoded['googleBusinessLink'];
        final actionCreated = push['placeActionCreated'] == true;
        final actionSynced = decoded['placeActionSynced'] == true;
        return GoogleBusinessOneClickOutcome(
          completed: true,
          matchedLocationTitle: rawTitle is String ? rawTitle : null,
          mapsUrl: rawLink is String ? rawLink : null,
          placeActionCreated: actionCreated || actionSynced,
        );
      }

      final errorMessage = _resolveSyncErrorMessage(decoded, reason);
      throw BusinessOwnershipException(errorMessage);
    } finally {
      if (ownsClient) client.close();
    }
  }
}

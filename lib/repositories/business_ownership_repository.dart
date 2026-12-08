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

  Future<BusinessOwnershipStatus> getStatus({String? preferredSlug}) async {
    final user = _supabase.auth.currentUser;
    if (user == null) {
      return BusinessOwnershipStatus(
        storeSlug:
            preferredSlug != null && preferredSlug.trim().isNotEmpty
                ? preferredSlug.trim()
                : null,
        isVerified: false,
      );
    }

    var query = _supabase
        .from('stores')
        .select('id,slug,name,business_verified_at')
        .eq('user_id', user.id)
        .eq('is_published', true);

    if (preferredSlug != null && preferredSlug.trim().isNotEmpty) {
      query = query.eq('slug', preferredSlug.trim());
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
      final body = <String, dynamic>{
        'slug': trimmedSlug,
        'providerToken': providerToken,
        'direction': 'one_click',
        if (locationName != null && locationName.trim().isNotEmpty)
          'locationName': locationName.trim(),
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

      if (response.statusCode == 409 &&
          decoded['code'] == 'MULTIPLE_LOCATIONS' &&
          decoded['candidates'] is List) {
        final candidates =
            (decoded['candidates'] as List)
                .whereType<Map>()
                .map(
                  (item) => GoogleBusinessLocationCandidate.fromJson(
                    Map<String, dynamic>.from(item),
                  ),
                )
                .where((item) => item.name.isNotEmpty)
                .toList(growable: false);
        if (candidates.isNotEmpty) {
          return GoogleBusinessOneClickOutcome(
            completed: false,
            requiresSelection: true,
            candidates: candidates,
          );
        }
      }

      if (response.statusCode >= 200 && response.statusCode < 300) {
        final push =
            decoded['push'] is Map
                ? Map<String, dynamic>.from(decoded['push'] as Map)
                : const <String, dynamic>{};
        return GoogleBusinessOneClickOutcome(
          completed: true,
          matchedLocationTitle: decoded['matchedLocationTitle'] as String?,
          mapsUrl: decoded['mapsUrl'] as String?,
          placeActionCreated: push['placeActionCreated'] == true,
        );
      }

      final message =
          decoded['error'] is String &&
                  (decoded['error'] as String).trim().isNotEmpty
              ? (decoded['error'] as String).trim()
              : 'Google İşletme Profili eşitlenemedi. Lütfen tekrar deneyin.';
      throw BusinessOwnershipException(message);
    } finally {
      if (ownsClient) client.close();
    }
  }
}

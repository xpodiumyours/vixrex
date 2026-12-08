import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vixrex/config/public_site_config.dart';

class SeoService {
  final http.Client? _httpClient;
  final SupabaseClient? _supabaseClient;

  const SeoService({http.Client? httpClient, SupabaseClient? supabaseClient})
    : _httpClient = httpClient,
      _supabaseClient = supabaseClient;

  String? get _mevcutAccessToken {
    final client = _supabaseClient;
    if (client != null) return client.auth.currentSession?.accessToken;
    try {
      return Supabase.instance.client.auth.currentSession?.accessToken;
    } catch (_) {
      return null;
    }
  }

  Future<void> revalidateStore(String slug, {String? accessToken}) async {
    await _revalidate(
      tags: ['store-$slug', 'products-$slug'],
      accessToken: accessToken,
    );
  }

  Future<void> revalidateArticle(
    String storeSlug,
    String articleSlug, {
    String? accessToken,
  }) async {
    await _revalidate(
      tags: ['article-$storeSlug-$articleSlug'],
      accessToken: accessToken,
    );
  }

  Future<void> revalidateAll({
    required String storeSlug,
    String? articleSlug,
    String? accessToken,
  }) async {
    final futures = <Future>[
      revalidateStore(storeSlug, accessToken: accessToken),
    ];
    if (articleSlug != null && articleSlug.isNotEmpty) {
      futures.add(
        revalidateArticle(storeSlug, articleSlug, accessToken: accessToken),
      );
    }
    await Future.wait(futures, eagerError: false);
  }

  Future<void> _revalidate({
    required List<String> tags,
    List<String> paths = const [],
    String? accessToken,
  }) async {
    final endpoint = _resolveEndpoint();
    if (endpoint == null) {
      return;
    }

    final token = accessToken ?? _mevcutAccessToken;
    if (token == null || token.isEmpty) {
      return;
    }

    final cleanTags =
        tags.map((tag) => tag.trim()).where((tag) => tag.isNotEmpty).toList();
    final cleanPaths =
        paths
            .map((path) => path.trim())
            .where((path) => path.isNotEmpty)
            .toList();

    if (cleanTags.isEmpty && cleanPaths.isEmpty) {
      return;
    }

    try {
      final client = _httpClient ?? http.Client();
      final response = await client
          .post(
            Uri.parse(endpoint),
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer $token',
            },
            body: jsonEncode({'tags': cleanTags, 'paths': cleanPaths}),
          )
          .timeout(const Duration(seconds: 10));

      if (response.statusCode != 200) {
        return;
      }
    } catch (_) {}
  }

  String? _resolveEndpoint() {
    final origin = PublicSiteConfig.buildPublicLink('/api/revalidate');
    if (!origin.startsWith('http')) return null;
    return origin;
  }
}

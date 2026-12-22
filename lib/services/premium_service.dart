import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vixrex/config/public_site_config.dart';
import 'package:vixrex/core/result.dart';
import 'package:vixrex/core/supabase_error_mapper.dart';
import 'package:vixrex/utils/failure.dart';

/// Vitrin özellik durumu servisi — VİTRİN bazlı (spec 2026-08-17).
///
/// Premium `stores.premium_expires_at` üzerinde tutulur (esnaf hesap
/// açmaz, vitrinin sahipliği edit_token üzerindendir — PR #1). İstemci
/// premium YAZAMAZ: durum yalnız sunucu tarafından yönetilir.
/// Bu servis yalnız okur.
///
/// Okuma yolu: `get_store_premium_status` RPC'si edit_token kanıtı ister
/// (create_owner_session ile aynı güven deseni) — başkasının vitrininin
/// premium durumu okunamaz.
///
/// NOT (kapsam): OCR yardımcıları bu dosyada kalmıştır ama ayrı bir
/// özelliktir (ürün katalog OCR) ve bu premium modelinin parçası
/// değildir — PR #6'da dokunulmadı.
class PremiumService {
  final SupabaseClient? _client;
  final http.Client? _httpClient;
  final String? _originOverride;

  const PremiumService({
    SupabaseClient? client,
    http.Client? httpClient,
    String? originOverride,
  }) : _client = client,
       _httpClient = httpClient,
       _originOverride = originOverride;

  SupabaseClient get _resolveClient => _client ?? Supabase.instance.client;

  /// Kendi vitrininin premium durumunu okur. edit_token gizli anahtardır —
  /// yalnız kendi vitrinine ait token eşleşirse bilgi döner.
  Future<Result<StorePremiumStatus>> getPremiumStatus({
    required String slug,
    required String editToken,
  }) async {
    try {
      final res = await _resolveClient.rpc(
        'get_store_premium_status',
        params: {'p_slug': slug, 'p_edit_token': editToken},
      );
      if (res is! Map) {
        return Result.failure(Failure('Premium durumu alınamadı.'));
      }
      return Result.success(
        StorePremiumStatus.fromJson(res.cast<String, dynamic>()),
      );
    } catch (e, s) {
      return Result.failure(SupabaseErrorMapper.map(e, s));
    }
  }

  /// Kendi vitrininin premium olup olmadığını söyler (kolaylık).
  Future<Result<bool>> isPremiumForStore({
    required String slug,
    required String editToken,
  }) async {
    final result = await getPremiumStatus(slug: slug, editToken: editToken);
    if (result.isFailure) return Result.failure(result.failure!);
    return Result.success(result.data!.isPremium);
  }

  Future<Result<StorePlanUsage>> getPlanUsage({
    required String slug,
    String? accessToken,
  }) async {
    final temizSlug = slug.trim();
    if (temizSlug.isEmpty) {
      return Result.failure(Failure('Vitrin bilgisi eksik.'));
    }
    final token = (accessToken ?? _oturumJetonu()).trim();
    if (token.isEmpty) {
      return Result.failure(Failure('Paket bilgileri için oturum gerekli.'));
    }

    final ownsClient = _httpClient == null;
    final client = _httpClient ?? http.Client();
    try {
      final endpoint = Uri.parse(
        PublicSiteConfig.buildPublicLink(
          '/api/owner-plan-usage',
          configuredOriginOverride: _originOverride,
        ),
      ).replace(queryParameters: {'slug': temizSlug});

      final yanit = await client
          .get(
            endpoint,
            headers: {
              'accept': 'application/json',
              'authorization': 'Bearer $token',
            },
          )
          .timeout(const Duration(seconds: 15));

      Map<String, dynamic> govde = const {};
      try {
        final cozulen = jsonDecode(yanit.body);
        if (cozulen is Map) {
          govde = Map<String, dynamic>.from(cozulen);
        }
      } catch (_) {
        govde = const {};
      }

      if (yanit.statusCode < 200 || yanit.statusCode >= 300) {
        final mesaj = (govde['hata'] ?? '').toString().trim();
        return Result.failure(
          Failure(
            mesaj.isNotEmpty ? mesaj : 'Paket bilgileri şu an okunamıyor.',
          ),
        );
      }
      if (govde['tamam'] != true) {
        return Result.failure(Failure('Paket bilgileri şu an okunamıyor.'));
      }
      return Result.success(StorePlanUsage.fromJson(govde));
    } catch (_) {
      return Result.failure(
        Failure(
          'Paket bilgileri şu an okunamıyor. İnternet bağlantını kontrol et.',
        ),
      );
    } finally {
      if (ownsClient) client.close();
    }
  }

  String _oturumJetonu() {
    final oturum = _resolveClient.auth.currentSession;
    return oturum?.accessToken ?? '';
  }

  /// OCR kullanım sayısını getir.
  Future<Result<int>> getOcrUsageCount(String userId) async {
    try {
      final today = DateTime.now().toIso8601String().substring(0, 10);

      final res =
          await _resolveClient
              .from('ocr_usage')
              .select('usage_count')
              .eq('user_id', userId)
              .eq('usage_date', today)
              .maybeSingle();

      if (res == null) return const Result.success(0);

      final count = res['usage_count'] as int? ?? 0;
      return Result.success(count);
    } catch (e, s) {
      return Result.failure(SupabaseErrorMapper.map(e, s));
    }
  }

  /// OCR kullanımını sunucu tarafında kontrol et ve artır (atomik RPC).
  Future<Result<OcrUsageCheck>> checkAndIncrementOcrUsage(String userId) async {
    try {
      final res = await _resolveClient.rpc(
        'check_and_increment_ocr_usage',
        params: {'p_user_id': userId},
      );

      final data = res as Map<String, dynamic>;
      return Result.success(
        OcrUsageCheck(
          allowed: data['allowed'] as bool? ?? false,
          remaining: data['remaining'] as int? ?? 0,
          isPremium: data['is_premium'] as bool? ?? false,
          message: data['message'] as String?,
        ),
      );
    } catch (e, s) {
      return Result.failure(SupabaseErrorMapper.map(e, s));
    }
  }

  /// OCR geçmişini kaydet.
  Future<Result<void>> saveOcrHistory({
    required String userId,
    required String imageUrl,
    required List<Map<String, dynamic>> products,
    required double confidence,
  }) async {
    try {
      await _resolveClient.from('ocr_history').insert({
        'user_id': userId,
        'image_url': imageUrl,
        'products': products,
        'confidence': confidence,
        'product_count': products.length,
      });

      return const Result.success(null);
    } catch (e, s) {
      return Result.failure(SupabaseErrorMapper.map(e, s));
    }
  }
}

/// Bir vitrinin premium durumu (get_store_premium_status yanıtı).
class StorePremiumStatus {
  const StorePremiumStatus({
    required this.storeId,
    required this.isPremium,
    this.premiumExpiresAt,
  });

  factory StorePremiumStatus.fromJson(Map<String, dynamic> json) {
    final raw = json['premium_expires_at'];
    return StorePremiumStatus(
      storeId: json['store_id']?.toString() ?? '',
      isPremium: json['is_premium'] == true,
      premiumExpiresAt: raw is String ? DateTime.tryParse(raw) : null,
    );
  }

  final String storeId;
  final bool isPremium;
  final DateTime? premiumExpiresAt;
}

/// OCR kullanım kontrolü sonucu.
class OcrUsageCheck {
  final bool allowed;
  final int remaining;
  final bool isPremium;
  final String? message;

  const OcrUsageCheck({
    required this.allowed,
    required this.remaining,
    required this.isPremium,
    this.message,
  });
}

class StorePlanUsage {
  const StorePlanUsage({
    required this.magazaVar,
    required this.slug,
    required this.planTier,
    required this.katmanAdi,
    required this.ucretliAktif,
    required this.denemeAktif,
    required this.pasifKartvizit,
    required this.kalanGun,
    required this.premiumExpiresAt,
    required this.ekFaturaAdet,
    required this.ekFaturaSatir,
    required this.kotalar,
    required this.kullanim,
  });

  factory StorePlanUsage.fromJson(Map<String, dynamic> json) {
    final kotalarHam = json['kotalar'];
    final kullanimHam = json['kullanim'];
    final bitisHam = json['premiumExpiresAt'];
    return StorePlanUsage(
      magazaVar: json['magazaVar'] == true,
      slug: (json['slug'] ?? '').toString(),
      planTier: (json['katman'] ?? '').toString(),
      katmanAdi: (json['katmanAdi'] ?? '').toString(),
      ucretliAktif: json['ucretliAktif'] == true,
      denemeAktif: json['denemeAktif'] == true,
      pasifKartvizit: json['pasifKartvizit'] == true,
      kalanGun: _sayiCoz(json['kalanGun']),
      premiumExpiresAt: bitisHam is String ? DateTime.tryParse(bitisHam) : null,
      ekFaturaAdet: _sayiCoz(json['ekFaturaAdet']),
      ekFaturaSatir: _sayiCoz(json['ekFaturaSatir']),
      kotalar: PlanKotalari.fromJson(
        kotalarHam is Map ? Map<String, dynamic>.from(kotalarHam) : const {},
      ),
      kullanim: PlanKullanim.fromJson(
        kullanimHam is Map ? Map<String, dynamic>.from(kullanimHam) : const {},
      ),
    );
  }

  final bool magazaVar;
  final String slug;
  final String planTier;
  final String katmanAdi;
  final bool ucretliAktif;
  final bool denemeAktif;
  final bool pasifKartvizit;
  final int kalanGun;
  final DateTime? premiumExpiresAt;
  final int ekFaturaAdet;
  final int ekFaturaSatir;
  final PlanKotalari kotalar;
  final PlanKullanim kullanim;

  bool get paketBilgisiVar => magazaVar && planTier.isNotEmpty;

  int get kalanFaturaAdet =>
      _kalan(kotalar.faturaAdet + ekFaturaAdet, kullanim.faturaAdet);

  int get kalanFaturaSatir =>
      _kalan(kotalar.faturaSatir + ekFaturaSatir, kullanim.faturaSatir);

  int get kalanGorunurUrun => _kalan(kotalar.gorunurUrun, kullanim.gorunurUrun);

  int get kalanBlogYazisi => _kalan(kotalar.blogYazisi, kullanim.blogYazisi);
}

class PlanKotalari {
  const PlanKotalari({
    required this.faturaAdet,
    required this.faturaSatir,
    required this.gorunurUrun,
    required this.blogYazisi,
    required this.asistanMesaj,
    required this.raftaAyirt,
  });

  factory PlanKotalari.fromJson(Map<String, dynamic> json) => PlanKotalari(
    faturaAdet: _sayiCoz(json['faturaAdet']),
    faturaSatir: _sayiCoz(json['faturaSatir']),
    gorunurUrun: _sayiCoz(json['aktifUrun']),
    blogYazisi: _sayiCoz(json['blogYazisi']),
    asistanMesaj: _sayiCoz(json['asistanMesaj']),
    raftaAyirt: json['raftaAyirt'] == true,
  );

  final int faturaAdet;
  final int faturaSatir;
  final int gorunurUrun;
  final int blogYazisi;
  final int asistanMesaj;
  final bool raftaAyirt;
}

class PlanKullanim {
  const PlanKullanim({
    required this.faturaAdet,
    required this.faturaSatir,
    required this.gorunurUrun,
    required this.blogYazisi,
  });

  factory PlanKullanim.fromJson(Map<String, dynamic> json) => PlanKullanim(
    faturaAdet: _sayiCoz(json['faturaAdet']),
    faturaSatir: _sayiCoz(json['faturaSatir']),
    gorunurUrun: _sayiCoz(json['gorunurUrun']),
    blogYazisi: _sayiCoz(json['blogYazisi']),
  );

  final int faturaAdet;
  final int faturaSatir;
  final int gorunurUrun;
  final int blogYazisi;
}

int _sayiCoz(Object? deger) {
  if (deger is num) {
    final sayi = deger.toInt();
    return sayi > 0 ? sayi : 0;
  }
  final sayi = int.tryParse((deger ?? '').toString());
  return sayi != null && sayi > 0 ? sayi : 0;
}

int _kalan(int tavan, int kullanilan) {
  final kalan = tavan - kullanilan;
  return kalan > 0 ? kalan : 0;
}

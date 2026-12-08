import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:vixrex/core/result.dart';
import 'package:vixrex/core/supabase_error_mapper.dart';
import 'package:vixrex/repositories/business_ownership_repository.dart';
import 'package:vixrex/utils/failure.dart';

class BusinessOwnershipService {
  BusinessOwnershipService({
    BusinessOwnershipRepository? repository,
    Future<String?> Function()? providerTokenGetter,
  }) : _repository = repository ?? BusinessOwnershipRepository(),
       _providerTokenGetter = providerTokenGetter;

  static const _scope = 'https://www.googleapis.com/auth/business.manage';

  final BusinessOwnershipRepository _repository;
  final Future<String?> Function()? _providerTokenGetter;
  String? _cachedProviderToken;

  Future<Result<BusinessOwnershipStatus>> getStatus({
    String? preferredSlug,
  }) async {
    try {
      return Result.success(
        await _repository.getStatus(preferredSlug: preferredSlug),
      );
    } catch (error, stackTrace) {
      return Result.failure(SupabaseErrorMapper.map(error, stackTrace));
    }
  }

  Future<Result<GoogleBusinessOneClickOutcome>> syncOneClick(
    BusinessOwnershipStatus status, {
    String? locationName,
  }) async {
    final slug = status.storeSlug?.trim() ?? '';
    if (!status.hasPublishedStore || slug.isEmpty) {
      return Result.failure(Failure('Önce vitrininizi yayınlayın.'));
    }

    try {
      String? accessToken = locationName != null ? _cachedProviderToken : null;
      accessToken ??= await _acquireProviderToken();
      if (accessToken == null) {
        return Result.failure(Failure('Google doğrulaması iptal edildi.'));
      }
      if (accessToken.isEmpty) {
        return Result.failure(
          Failure('Google İşletme Profili izni alınamadı.'),
        );
      }
      _cachedProviderToken = accessToken;

      final outcome = await _repository.syncOneClickWithGoogle(
        storeSlug: slug,
        providerToken: accessToken,
        locationName: locationName,
      );
      if (outcome.completed) {
        _cachedProviderToken = null;
      }
      return Result.success(outcome);
    } on BusinessOwnershipException catch (error) {
      _cachedProviderToken = null;
      return Result.failure(Failure(error.message));
    } catch (error, stackTrace) {
      _cachedProviderToken = null;
      return Result.failure(SupabaseErrorMapper.map(error, stackTrace));
    }
  }

  Future<Result<void>> verify(BusinessOwnershipStatus status) async {
    final result = await syncOneClick(status);
    return result.when(
      success: (_) => const Result.success(null),
      failure: Result.failure,
    );
  }

  Future<String?> _acquireProviderToken() async {
    if (_providerTokenGetter != null) {
      return _providerTokenGetter();
    }
    const webClientId = String.fromEnvironment('GOOGLE_WEB_CLIENT_ID');
    const iosClientId = String.fromEnvironment('GOOGLE_IOS_CLIENT_ID');
    final googleSignIn =
        kIsWeb
            ? GoogleSignIn(clientId: webClientId, scopes: const [_scope])
            : GoogleSignIn(
              clientId: iosClientId.isNotEmpty ? iosClientId : null,
              serverClientId: webClientId.isNotEmpty ? webClientId : null,
              scopes: const [_scope],
            );

    final googleUser = await googleSignIn.signIn();
    if (googleUser == null) return null;
    final auth = await googleUser.authentication;
    return auth.accessToken ?? '';
  }
}

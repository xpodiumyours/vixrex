import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

class SharedInvoicePayload {
  const SharedInvoicePayload({
    required this.fileName,
    required this.mimeType,
    required this.bytes,
  });

  final String fileName;
  final String mimeType;
  final Uint8List bytes;
}

class PlayInstallReferrerInfo {
  const PlayInstallReferrerInfo({
    required this.installReferrer,
    required this.referrerClickTimestampSeconds,
    required this.installBeginTimestampSeconds,
  });

  final String installReferrer;
  final int referrerClickTimestampSeconds;
  final int installBeginTimestampSeconds;
}

class PlayStoreNativeBridgeService {
  PlayStoreNativeBridgeService({MethodChannel? channel})
    : _channel = channel ?? const MethodChannel(channelName);

  static const String channelName = 'com.vixrex.app/native_bridge';
  static final PlayStoreNativeBridgeService instance =
      PlayStoreNativeBridgeService();

  final MethodChannel _channel;
  VoidCallback? _sharedInvoiceListener;
  bool _handlerAttached = false;

  bool get _isAndroidNative =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  void setSharedInvoiceListener(VoidCallback? listener) {
    _sharedInvoiceListener = listener;
    if (!_isAndroidNative || _handlerAttached) return;
    _handlerAttached = true;
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'onSharedInvoiceAvailable') {
        _sharedInvoiceListener?.call();
      }
      return null;
    });
  }

  Future<List<SharedInvoicePayload>> consumeSharedInvoiceFiles() async {
    if (!_isAndroidNative) return const [];
    try {
      final raw = await _channel.invokeMethod<List<dynamic>>(
        'consumeSharedInvoiceFiles',
      );
      if (raw == null || raw.isEmpty) return const [];
      final items = <SharedInvoicePayload>[];
      for (final entry in raw) {
        if (entry is! Map) continue;
        final bytesRaw = entry['bytes'];
        Uint8List? bytes;
        if (bytesRaw is Uint8List) {
          bytes = bytesRaw;
        } else if (bytesRaw is List<int>) {
          bytes = Uint8List.fromList(bytesRaw);
        }
        if (bytes == null || bytes.isEmpty) continue;
        final name = (entry['name'] ?? 'fatura.pdf').toString().trim();
        final mime =
            (entry['mimeType'] ?? 'application/octet-stream').toString().trim();
        items.add(
          SharedInvoicePayload(
            fileName: name.isEmpty ? 'fatura.pdf' : name,
            mimeType: mime,
            bytes: bytes,
          ),
        );
      }
      return items;
    } catch (_) {
      return const [];
    }
  }

  Future<PlayInstallReferrerInfo?> getInstallReferrer() async {
    if (!_isAndroidNative) return null;
    try {
      final raw = await _channel.invokeMethod<Map<dynamic, dynamic>>(
        'getInstallReferrer',
      );
      if (raw == null) return null;
      final referrer = (raw['installReferrer'] ?? '').toString().trim();
      if (referrer.isEmpty) return null;
      final clickTs =
          int.tryParse(
            (raw['referrerClickTimestampSeconds'] ?? '0').toString(),
          ) ??
          0;
      final beginTs =
          int.tryParse(
            (raw['installBeginTimestampSeconds'] ?? '0').toString(),
          ) ??
          0;
      return PlayInstallReferrerInfo(
        installReferrer: referrer,
        referrerClickTimestampSeconds: clickTs,
        installBeginTimestampSeconds: beginTs,
      );
    } catch (_) {
      return null;
    }
  }

  Future<bool> requestInAppReview() async {
    if (!_isAndroidNative) return false;
    try {
      final ok = await _channel.invokeMethod<bool>('requestInAppReview');
      return ok == true;
    } catch (_) {
      return false;
    }
  }
}

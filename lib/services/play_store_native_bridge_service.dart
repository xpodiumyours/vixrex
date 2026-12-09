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
  final Set<VoidCallback> _sharedInvoiceListeners = <VoidCallback>{};
  VoidCallback? _legacySharedInvoiceListener;
  final List<SharedInvoicePayload> _bufferedFiles = <SharedInvoicePayload>[];
  bool _handlerAttached = false;

  bool get _isAndroidNative =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  void _ensureMethodCallHandler() {
    if (!_isAndroidNative || _handlerAttached) return;
    _handlerAttached = true;
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'onSharedInvoiceAvailable') {
        final listeners = List<VoidCallback>.from(_sharedInvoiceListeners);
        final legacy = _legacySharedInvoiceListener;
        if (legacy != null && !listeners.contains(legacy)) {
          listeners.add(legacy);
        }
        for (final callback in listeners) {
          callback();
        }
      }
      return null;
    });
  }

  void addSharedInvoiceListener(VoidCallback listener) {
    _sharedInvoiceListeners.add(listener);
    _ensureMethodCallHandler();
  }

  void removeSharedInvoiceListener(VoidCallback listener) {
    _sharedInvoiceListeners.remove(listener);
  }

  void setSharedInvoiceListener(VoidCallback? listener) {
    _legacySharedInvoiceListener = listener;
    _ensureMethodCallHandler();
  }

  Future<bool> hasPendingSharedInvoiceFiles() async {
    if (!_isAndroidNative) return false;
    if (_bufferedFiles.isNotEmpty) return true;
    try {
      final hasPending = await _channel.invokeMethod<bool>(
        'hasPendingSharedInvoiceFiles',
      );
      if (hasPending != null) {
        return hasPending;
      }
    } catch (_) {
      // Eski veya mock kanallar yalnız consumeSharedInvoiceFiles sunabilir.
    }
    final fetched = await _fetchNativeSharedInvoiceFiles();
    if (fetched.isEmpty) return false;
    _bufferedFiles.addAll(fetched);
    return true;
  }

  Future<List<SharedInvoicePayload>> consumeSharedInvoiceFiles() async {
    if (!_isAndroidNative) return const [];
    if (_bufferedFiles.isNotEmpty) {
      final drained = List<SharedInvoicePayload>.unmodifiable(_bufferedFiles);
      _bufferedFiles.clear();
      return drained;
    }
    return _fetchNativeSharedInvoiceFiles();
  }

  Future<List<SharedInvoicePayload>> _fetchNativeSharedInvoiceFiles() async {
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
        final rawName = (entry['name'] ?? 'fatura.pdf').toString().trim();
        final mime =
            (entry['mimeType'] ?? 'application/octet-stream').toString().trim();
        var cleanName = rawName.isEmpty ? 'fatura.pdf' : rawName;
        final isPdf =
            mime.toLowerCase() == 'application/pdf' || _hasPdfSignature(bytes);
        if (isPdf && !cleanName.toLowerCase().endsWith('.pdf')) {
          cleanName = '$cleanName.pdf';
        }
        items.add(
          SharedInvoicePayload(
            fileName: cleanName,
            mimeType: isPdf ? 'application/pdf' : mime,
            bytes: bytes,
          ),
        );
      }
      return items;
    } catch (_) {
      return const [];
    }
  }

  static bool _hasPdfSignature(Uint8List bytes) {
    return bytes.length >= 5 &&
        bytes[0] == 0x25 &&
        bytes[1] == 0x50 &&
        bytes[2] == 0x44 &&
        bytes[3] == 0x46 &&
        bytes[4] == 0x2d;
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

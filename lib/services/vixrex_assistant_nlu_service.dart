import 'package:vixrex/services/vixrex_assistant_nlu_types.dart';

class VixRexAssistantNluService {
  static const bool isEnabled = false;

  Future<VixRexNluRemoteResult> propose(String input) async {
    return const VixRexNluRemoteResult.unavailable();
  }
}

class VixRexNluRemoteResult {
  final String reply;
  final VixRexNluField? field;
  final String? value;
  final bool isAvailable;

  const VixRexNluRemoteResult({
    required this.reply,
    required this.field,
    required this.value,
  }) : isAvailable = true;

  const VixRexNluRemoteResult.unavailable()
    : reply = 'Asistan şu an yanıt veremiyor. Lütfen biraz sonra tekrar dene.',
      field = null,
      value = null,
      isAvailable = false;
}

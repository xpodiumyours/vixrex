import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vixrex/models/chat_message.dart';
import 'package:vixrex/services/chatbot_service.dart';
import 'package:vixrex/services/vixrex_guidance_service.dart';
import 'package:vixrex/services/vixrex_profile_snapshot.dart';
import 'package:vixrex/widgets/vixrex/vixrex_companion_chat.dart';

class _SahteChatbotService extends ChatbotService {
  int loadHistoryCalls = 0;

  @override
  bool get canSync => true;

  @override
  Future<List<ChatMessage>> loadHistory({String? scope}) async {
    loadHistoryCalls += 1;
    return const [];
  }

  @override
  Future<void> saveHistory(List<ChatMessage> history, {String? scope}) async {}

  @override
  Future<void> markGreeted() async {}

  @override
  Future<void> migrateLocalToPublishedScope(String scope) async {}
}

Future<_SahteChatbotService> _sohbetiAc(WidgetTester tester) async {
  final service = _SahteChatbotService();
  final focusNode = FocusNode();
  addTearDown(focusNode.dispose);
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: VixRexCompanionChat(
          snapshot: const VixRexProfileSnapshot(
            nameCompleted: true,
            whatsappCompleted: true,
            addressCompleted: true,
            legalCompleted: true,
            coverCompleted: true,
            galleryCompleted: true,
            descriptionCompleted: true,
            catalogCompleted: true,
            isPublished: true,
            storeName: 'Test Mağazası',
            category: 'Kategori',
            district: 'İlçe',
            publicLink: 'https://vixrex.com/test',
          ),
          hasShared: false,
          recommendation: const VixRexRecommendation(
            id: 'test-onerisi',
            phase: VixRexJourneyPhase.setup,
            title: 'Başlık',
            description: 'Açıklama',
            buttonLabel: 'Buton',
            action: VixRexAction.none,
          ),
          isRecommendationDismissed: false,
          onAction: (_) {},
          onDismissRecommendation: (_) {},
          onSaveField: (_, __) {},
          inputFocusNode: focusNode,
          service: service,
        ),
      ),
    ),
  );
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 300));
  return service;
}

void main() {
  testWidgets('açık sohbette 65 saniye geçince periyodik poll çalışmaz', (
    tester,
  ) async {
    final service = await _sohbetiAc(tester);
    expect(service.loadHistoryCalls, 1);

    await tester.pump(const Duration(seconds: 65));

    expect(service.loadHistoryCalls, 1);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets(
    'paused/inactive poll yapmaz, resumed tazeler, dispose sonrası resumed güvenlidir',
    (tester) async {
      final service = await _sohbetiAc(tester);
      expect(service.loadHistoryCalls, 1);

      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      await tester.pump();
      expect(service.loadHistoryCalls, 1);

      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      await tester.pump();
      expect(service.loadHistoryCalls, 1);

      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      await tester.pump();
      expect(service.loadHistoryCalls, 1);

      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pump();
      expect(service.loadHistoryCalls, 2);

      await tester.pumpWidget(const SizedBox.shrink());
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pump();
      expect(service.loadHistoryCalls, 2);
      expect(tester.takeException(), isNull);
    },
  );
}

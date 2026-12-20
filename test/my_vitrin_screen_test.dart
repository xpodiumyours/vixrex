import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vixrex/screens/my_vitrin_screen.dart';
import 'package:vixrex/services/store_local_storage_service.dart';

void main() {
  setUp(() async {
    StoreLocalStorageService.resetCache();
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
    final mockClient = MockClient((request) async {
      final urlStr = request.url.toString();
      if (urlStr.contains('legal_documents')) {
        String docType = 'privacy';
        if (urlStr.contains('terms')) docType = 'terms';
        if (urlStr.contains('consent')) docType = 'consent';
        return http.Response(
          jsonEncode({
            'document_type': docType,
            'version': '$docType-2026-07-05',
            'title':
                docType == 'privacy'
                    ? 'Gizlilik'
                    : (docType == 'terms' ? 'Kullanım Koşulları' : 'Açık Rıza'),
            'subtitle': '',
            'content_hash': 'hash',
            'sections': [],
          }),
          200,
          request: request,
          headers: {'content-type': 'application/json'},
        );
      }
      return http.Response(
        '[]',
        200,
        request: request,
        headers: {'content-type': 'application/json'},
      );
    });

    try {
      await Supabase.instance.dispose();
    } catch (_) {}

    await Supabase.initialize(
      url: 'https://dummyproject.supabase.co',
      anonKey: 'dummyAnonKey',
      httpClient: mockClient,
    );
  });

  tearDown(() async {
    try {
      await Supabase.instance.dispose();
    } catch (_) {}
  });

  Future<void> pumpEditor(WidgetTester tester) async {
    await tester.pumpWidget(const MaterialApp(home: MyVitrinScreen()));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
  }


  testWidgets('Profil formunda Öne Çıkanlar bölümü gösterilmez', (
    WidgetTester tester,
  ) async {
    await pumpEditor(tester);

    expect(find.text('Öne Çıkanlar'), findsNothing);
    expect(find.text('Menüden Öne Çıkanlar'), findsNothing);
    expect(find.text('Randevu Hizmetleri'), findsNothing);
    await tester.pumpAndSettle();
  });

  testWidgets('Yasal yayınlama paneli gösterilir', (WidgetTester tester) async {
    await pumpEditor(tester);

    expect(find.text('Yasal Bilgilendirme ve Yayınlama Onayı'), findsOneWidget);
    expect(find.textContaining('Taslağınızı onay vermeden'), findsOneWidget);
    await tester.pumpAndSettle();
  });
}

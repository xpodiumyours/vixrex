import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vixrex/config/vixrex_mesajlar.g.dart';
import 'package:vixrex/models/store_data.dart';
import 'package:vixrex/widgets/vitrin_store_card.dart';

void main() {
  test('görünen asistan metinleri ödeme/promosyon içermiyor', () {
    final yasakli = RegExp(
      r'premium|ücretli|ücretsiz|ucretli|ucretsiz|ödeme|odeme|paytr|satın al|satinal|aylık\s*\d|\b\d+\s*TL\b',
      caseSensitive: false,
    );
    final ihlaller = <String>[];

    vixRexMesajlari.forEach((anahtar, metin) {
      if (yasakli.hasMatch(metin)) ihlaller.add('mesaj:$anahtar');
    });
    for (final secenek in vixRexHizliSecenekler) {
      if (yasakli.hasMatch(secenek.etiket)) {
        ihlaller.add('hizliSecenek:${secenek.etiket}');
      }
    }
    for (final yanit in vixRexYanitlar.values) {
      for (final hizli in yanit.hizli) {
        if (yasakli.hasMatch(hizli.etiket)) {
          ihlaller.add('yanit:${hizli.etiket}');
        }
      }
    }

    expect(
      ihlaller,
      isEmpty,
      reason: 'Play Billing olmadan ödeme/üyelik vaadi verilmez: $ihlaller',
    );
  });

  testWidgets('vitrin kartı çalışma zamanında nötr şablon etiketi çizer', (
    tester,
  ) async {
    final store = StoreData(
      name: 'Örnek Kuaför',
      slug: 'kiralik-kuafor',
      kategori: 'Kuaför',
      isDemo: true,
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: GridView.count(
            crossAxisCount: 2,
            children: [
              VitrinStoreCard(
                store: store,
                isExample: true,
                isFavorited: false,
                isOwnStore: false,
                onFavoritePressed: () {},
                onWhatsAppPressed: () {},
                onRentPressed: () {},
              ),
            ],
          ),
        ),
      ),
    );

    expect(find.text('HAZIR ŞABLON'), findsOneWidget);
    expect(find.text('Şablonu Kullan'), findsOneWidget);
    expect(find.text('KİRALIK'), findsNothing);
  });
}

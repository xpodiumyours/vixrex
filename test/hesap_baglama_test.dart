import 'package:flutter_test/flutter_test.dart';
import 'package:vixrex/config/vixrex_mesajlar.g.dart';

void main() {
  test('hesap bağlama mesaj kataloğu kanonik Türkçe metinleri taşır', () {
    expect(vixRexMesajlari['hesap_bagla_buton'], 'Google ile bağla');
    expect(
      vixRexMesajlari['hesap_bagla_baslik'],
      'Vitrinini hesabına bağla',
    );
  });
}

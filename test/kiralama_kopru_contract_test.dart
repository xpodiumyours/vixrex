import 'package:flutter_test/flutter_test.dart';
import 'package:vixrex/config/public_site_config.dart';

void main() {
  group('Kirala tek kapıdan köprüye gider', () {
    test(
      'buildRentDemoLink kanonik /rent-demo adresini ve slug kurar',
      () {
        expect(
          PublicSiteConfig.buildRentDemoLink('kiralik-kuafor'),
          'https://vixrex.com/rent-demo?slug=kiralik-kuafor',
        );
        expect(
          PublicSiteConfig.buildRentDemoLink(''),
          'https://vixrex.com/rent-demo',
        );
      },
    );

    test(
      'buildOwnerSessionEntryLink tek kullanımlık ocode ile giriş kurar',
      () {
        final link = PublicSiteConfig.buildOwnerSessionEntryLink(
          'yeni-vitrin',
          'tek-kod',
        );
        expect(
          link,
          'https://vixrex.com/api/owner-session?slug=yeni-vitrin&ocode=tek-kod',
        );
        expect(link, isNot(contains('edit_token')));
      },
    );
  });
}

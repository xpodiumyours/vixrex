import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vixrex/config/vixrex_niyet_sozlugu.g.dart';
import 'package:vixrex/controllers/store_editor_controller.dart';
import 'package:vixrex/models/store_data.dart';
import 'package:vixrex/services/vixrex_nlu/vixrex_executor.dart';
import 'package:vixrex/services/vixrex_nlu/vixrex_field_validator.dart';
import 'package:vixrex/services/vixrex_nlu/vixrex_intent_resolver.dart';
import 'package:vixrex/services/vixrex_nlu/vixrex_nlu_pipeline.dart';

void main() {
  group('Faz 3 – 21 alan sözlük ve niyet', () {
    final resolver = VixrexIntentResolver();
    const istegeBagli = [
      'kisaTanitim',
      'isletmeTuru',
      'telefon',
      'eposta',
      'instagram',
      'haritaLinki',
      'hakkindaUstBaslik',
      'hakkindaBaslik',
      'hakkindaMetin',
      'hakkindaGorsel',
      'heroRozet',
      'calismaSaatleri',
      'mahalle',
      'logo',
      'kapakGorseli',
    ];

    test('isteğe bağlı alanlar sözlükte var', () {
      for (final k in istegeBagli) {
        expect(vixrexNiyetAlanByAnahtar.containsKey(k), true, reason: k);
      }
      expect(vixrexNiyetSozlugu.length, 21);
    });

    test('kalan alanlar niyetle tanınır (örnekler)', () {
      expect(
        resolver.resolve('Kısa tanıtımı Merhaba yap')?.anahtar,
        'kisaTanitim',
      );
      expect(
        resolver.resolve('İşletme türünü Erkek Kuaförü yap')?.anahtar,
        'isletmeTuru',
      );
      expect(
        resolver.resolve('Telefonu 0212 123 45 67 yap')?.anahtar,
        'telefon',
      );
      expect(resolver.resolve('E-postamı test@a.com yap')?.anahtar, 'eposta');
      expect(resolver.resolve('Instagramı aymira yap')?.anahtar, 'instagram');
      expect(
        resolver
            .resolve('Harita linkimi https://maps.google.com/?q=test yap')
            ?.anahtar,
        'haritaLinki',
      );
      expect(
        resolver.resolve('Hakkımızda başlığını Biz Kimiz yap')?.anahtar,
        'hakkindaBaslik',
      );
    });

    test('çok-alanlı resolveAll', () {
      final all = resolver.resolveAll(
        'telefonu 02121234567 yap, instagramı aymira yap',
      );
      final keys = all.map((e) => e.anahtar).toSet();
      expect(keys.contains('telefon'), true);
      expect(keys.contains('instagram'), true);
    });
  });

  group('Faz 3 – validator kalan tipler', () {
    test('eposta, telefon, url, metin', () {
      expect(
        VixrexFieldValidator.validate(
          vixrexNiyetAlanByAnahtar['eposta']!,
          'test@a.com',
        ).ok,
        true,
      );
      expect(
        VixrexFieldValidator.validate(
          vixrexNiyetAlanByAnahtar['eposta']!,
          'not-email',
        ).ok,
        false,
      );
      expect(
        VixrexFieldValidator.validate(
          vixrexNiyetAlanByAnahtar['telefon']!,
          '0212 123 45 67',
        ).ok,
        true,
      );
      expect(
        VixrexFieldValidator.validate(
          vixrexNiyetAlanByAnahtar['haritaLinki']!,
          'https://a.com',
        ).ok,
        true,
      );
      expect(
        VixrexFieldValidator.validate(
          vixrexNiyetAlanByAnahtar['haritaLinki']!,
          'ftp://a.com',
        ).ok,
        false,
      );
    });

    test('uzun metin max', () {
      expect(
        VixrexFieldValidator.validate(
          vixrexNiyetAlanByAnahtar['kisaTanitim']!,
          'a' * 301,
        ).ok,
        false,
      );
      expect(
        VixrexFieldValidator.validate(
          vixrexNiyetAlanByAnahtar['hakkindaMetin']!,
          'a' * 1201,
        ).ok,
        false,
      );
      expect(
        VixrexFieldValidator.validate(
          vixrexNiyetAlanByAnahtar['hakkindaMetin']!,
          'a' * 200,
        ).ok,
        true,
      );
    });
  });

  group('Faz 3 – executor kalan alanlar', () {
    test('temel alanlar executor ile yazar', () {
      final c = StoreEditorController(initialData: StoreData());
      const exec = VixrexExecutor();
      expect(
        exec.execute(
          controller: c,
          alan: vixrexNiyetAlanByAnahtar['kisaTanitim']!,
          deger: 'Tanitim',
        ),
        true,
      );
      expect(c.data.description, 'Tanitim');
      expect(
        exec.execute(
          controller: c,
          alan: vixrexNiyetAlanByAnahtar['isletmeTuru']!,
          deger: 'Erkek Kuaförü',
        ),
        true,
      );
      expect(c.data.businessType, 'Erkek Kuaförü');
      expect(
        exec.execute(
          controller: c,
          alan: vixrexNiyetAlanByAnahtar['heroRozet']!,
          deger: 'Kadıköy',
        ),
        true,
      );
      expect(c.data.heroBadge, 'Kadıköy');
      expect(
        exec.execute(
          controller: c,
          alan: vixrexNiyetAlanByAnahtar['instagram']!,
          deger: '@aymira',
        ),
        true,
      );
      expect(c.data.instagram, '@aymira');
      expect(
        exec.execute(
          controller: c,
          alan: vixrexNiyetAlanByAnahtar['haritaLinki']!,
          deger: 'https://maps.google.com/?q=test',
        ),
        true,
      );
      expect(c.data.googleBusinessLink, 'https://maps.google.com/?q=test');
      expect(
        exec.execute(
          controller: c,
          alan: vixrexNiyetAlanByAnahtar['hakkindaUstBaslik']!,
          deger: 'Üst',
        ),
        true,
      );
      expect(c.data.aboutKicker, 'Üst');
      expect(
        exec.execute(
          controller: c,
          alan: vixrexNiyetAlanByAnahtar['hakkindaBaslik']!,
          deger: 'Başlık',
        ),
        true,
      );
      expect(c.data.aboutTitle, 'Başlık');
      expect(
        exec.execute(
          controller: c,
          alan: vixrexNiyetAlanByAnahtar['hakkindaMetin']!,
          deger: 'Metin',
        ),
        true,
      );
      expect(c.data.corporateBio, 'Metin');
      expect(
        exec.execute(
          controller: c,
          alan: vixrexNiyetAlanByAnahtar['hakkindaGorsel']!,
          deger: 'https://example.com/a.jpg',
        ),
        true,
      );
      expect(c.data.aboutImageUrl, 'https://example.com/a.jpg');
    });
  });

  group('Faz 3 – pipeline çok-alanlı', () {
    test('iki alan tek cümlede', () async {
      SharedPreferences.setMockInitialValues({});
      final pipeline = VixrexNluPipeline();
      final c = StoreEditorController(initialData: StoreData());
      final result = await pipeline.handle(
        input: 'telefonu 0212 123 45 67 yap, instagramı aymira yap',
        controller: c,
        onValidate: (alan, ham) async {
          final v = VixrexFieldValidator.validate(alan, ham);
          return (ok: v.ok, hata: v.hata, normalizedDeger: v.normalizedDeger);
        },
      );
      expect(result.outcome, VixrexNluPipelineOutcome.handled);
      expect(c.data.phone.isNotEmpty, true);
      expect(c.data.instagram.isNotEmpty, true);
    });
  });
}

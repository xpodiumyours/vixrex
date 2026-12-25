import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:vixrex/config/fiyatlandirma.g.dart';
import 'package:vixrex/config/premium_config.dart';
import 'package:vixrex/services/premium_service.dart';

Map<String, dynamic> ornekPlanYaniti() => {
  'tamam': true,
  'magazaVar': true,
  'slug': 'test-magazasi',
  'katman': 'buyuyen_magaza',
  'katmanAdi': 'Büyüyen Mağaza',
  'donem': 'aylik',
  'ucretliAktif': true,
  'denemeAktif': false,
  'pasifKartvizit': false,
  'kotalar': {
    'faturaAdet': 10,
    'faturaGunlukTavan': 5,
    'faturaSatir': 350,
    'aktifUrun': 750,
    'asistanMesaj': 400,
    'blogYazisi': 6,
    'blogOneriGunluk': 3,
    'seoYenileme': 6,
    'raftaAyirt': true,
    'googleMerchant': true,
    'tamGeoDizin': true,
    'markaRafi': true,
    'googleIsletmeSenkron': false,
  },
  'ekFaturaAdet': 0,
  'ekFaturaSatir': 0,
  'premiumExpiresAt': '2099-01-01T00:00:00.000Z',
  'kalanGun': 30,
  'kullanim': {
    'faturaAdet': 2,
    'faturaSatir': 50,
    'gorunurUrun': 100,
    'blogYazisi': 1,
  },
  'yasalOnayTam': true,
  'acikRizaOnayli': true,
};

void main() {
  group('PremiumConfig', () {
    test('Ücretsiz OCR limiti tanışma fatura hakkıdır', () {
      expect(PremiumConfig.freeOcrDailyLimit, 2);
      expect(PremiumConfig.freeOcrDailyLimit, Fiyatlandirma.tanisma.faturaAdet);
    });

    test('Kullanım limiti altında izin verir', () {
      expect(PremiumConfig.canUseOcr(0), true);
      expect(PremiumConfig.canUseOcr(1), true);
    });

    test('Kullanım limiti üstünde izin vermez', () {
      expect(PremiumConfig.canUseOcr(2), false);
      expect(PremiumConfig.canUseOcr(5), false);
    });

    test('Kalan hakkı doğru hesaplar', () {
      expect(PremiumConfig.remainingFreeOcr(0), 2);
      expect(PremiumConfig.remainingFreeOcr(1), 1);
      expect(PremiumConfig.remainingFreeOcr(2), 0);
      expect(PremiumConfig.remainingFreeOcr(5), 0);
    });
  });

  group('Fiyatlandirma katman sözleşmesi', () {
    test('Üretilen sabitler shared/fiyatlandirma.json ile aynıdır', () {
      final sozlesme =
          jsonDecode(File('shared/fiyatlandirma.json').readAsStringSync())
              as Map<String, dynamic>;
      final katmanlar = (sozlesme['katmanlar'] as Map).cast<String, dynamic>();

      expect(Fiyatlandirma.tumKatmanlar.length, katmanlar.length);
      for (final entry in Fiyatlandirma.tumKatmanlar.entries) {
        final json = (katmanlar[entry.key] as Map).cast<String, dynamic>();
        final kotalar = (json['kotalar'] as Map).cast<String, dynamic>();
        final katman = entry.value;

        expect(katman.kod, entry.key);
        expect(katman.ad, json['ad']);
        expect(katman.denemeGun, json['denemeGun'] ?? 0);
        expect(katman.listeAylikKurus, json['listeAylikKurus']);
        expect(katman.lansmanAylikKurus, json['lansmanAylikKurus']);
        expect(katman.listeYillikKurus, json['listeYillikKurus']);
        expect(katman.lansmanYillikKurus, json['lansmanYillikKurus']);
        expect(katman.faturaAdet, kotalar['faturaAdet']);
        expect(katman.faturaSatir, kotalar['faturaSatir']);
        expect(katman.gorunurUrun, kotalar['aktifUrun']);
        expect(katman.blogYazisi, kotalar['blogYazisi']);
        expect(katman.asistanMesaj, kotalar['asistanMesaj']);
        expect(katman.raftaAyirt, kotalar['raftaAyirt']);
      }
    });

    test('Tanışma katmanı 14 gün, 2 fatura, 150 satır, 150 ürün', () {
      expect(Fiyatlandirma.tanisma.denemeGun, 14);
      expect(Fiyatlandirma.tanisma.faturaAdet, 2);
      expect(Fiyatlandirma.tanisma.faturaSatir, 150);
      expect(Fiyatlandirma.tanisma.gorunurUrun, 150);
    });

    test('Ücretli 3 paketin adları ve kotaları doğrudur', () {
      expect(
        Fiyatlandirma.ucretliPaketler.map((katman) => katman.kod).toList(),
        ['esnaf_vitrin', 'buyuyen_magaza', 'pro_magaza'],
      );
      expect(Fiyatlandirma.esnafVitrin.ad, 'Esnaf Vitrin');
      expect(Fiyatlandirma.esnafVitrin.faturaAdet, 4);
      expect(Fiyatlandirma.esnafVitrin.gorunurUrun, 150);
      expect(Fiyatlandirma.buyuyenMagaza.ad, 'Büyüyen Mağaza');
      expect(Fiyatlandirma.buyuyenMagaza.faturaAdet, 10);
      expect(Fiyatlandirma.buyuyenMagaza.gorunurUrun, 750);
      expect(Fiyatlandirma.proMagaza.ad, 'Pro Mağaza');
      expect(Fiyatlandirma.proMagaza.faturaAdet, 25);
      expect(Fiyatlandirma.proMagaza.gorunurUrun, 3000);
    });

    test('Pasif kartvizit 0 fatura / 10 ürün', () {
      expect(Fiyatlandirma.pasifKartvizit.ad, 'Temel Dijital Kartvizit');
      expect(Fiyatlandirma.pasifKartvizit.faturaAdet, 0);
      expect(Fiyatlandirma.pasifKartvizit.gorunurUrun, 10);
    });
  });

  group('PremiumConfig katman çözümlemesi', () {
    test('planTierLabel Türkçe katman adını döndürür', () {
      expect(PremiumConfig.planTierLabel('tanisma'), '14 Gün Tanışma Denemesi');
      expect(
        PremiumConfig.planTierLabel('pasif_kartvizit'),
        'Temel Dijital Kartvizit',
      );
      expect(PremiumConfig.planTierLabel('esnaf_vitrin'), 'Esnaf Vitrin');
      expect(PremiumConfig.planTierLabel('buyuyen_magaza'), 'Büyüyen Mağaza');
      expect(PremiumConfig.planTierLabel(' pro_magaza '), 'Pro Mağaza');
      expect(PremiumConfig.planTierLabel(null), '');
      expect(PremiumConfig.planTierLabel('bilinmeyen'), '');
    });

    test('invoiceLimitForTier katman fatura hakkını çözer', () {
      expect(PremiumConfig.invoiceLimitForTier('tanisma'), 2);
      expect(PremiumConfig.invoiceLimitForTier('esnaf_vitrin'), 4);
      expect(PremiumConfig.invoiceLimitForTier('buyuyen_magaza'), 10);
      expect(PremiumConfig.invoiceLimitForTier('pro_magaza'), 25);
      expect(PremiumConfig.invoiceLimitForTier('pasif_kartvizit'), 0);
      expect(PremiumConfig.invoiceLimitForTier(null), 0);
    });

    test('productLimitForTier katman ürün hakkını çözer', () {
      expect(PremiumConfig.productLimitForTier('tanisma'), 150);
      expect(PremiumConfig.productLimitForTier('esnaf_vitrin'), 150);
      expect(PremiumConfig.productLimitForTier('buyuyen_magaza'), 750);
      expect(PremiumConfig.productLimitForTier('pro_magaza'), 3000);
      expect(PremiumConfig.productLimitForTier('pasif_kartvizit'), 10);
      expect(PremiumConfig.productLimitForTier('bilinmeyen'), 0);
    });

    test('satır, blog, asistan ve raf kotaları katmana bağlıdır', () {
      expect(PremiumConfig.invoiceLineLimitForTier('tanisma'), 150);
      expect(PremiumConfig.invoiceLineLimitForTier('pro_magaza'), 900);
      expect(PremiumConfig.blogArticleLimitForTier('esnaf_vitrin'), 2);
      expect(PremiumConfig.assistantMessageLimitForTier('buyuyen_magaza'), 400);
      expect(PremiumConfig.shelfEnabledForTier('pasif_kartvizit'), false);
      expect(PremiumConfig.shelfEnabledForTier('esnaf_vitrin'), true);
      expect(PremiumConfig.shelfEnabledForTier(null), false);
    });
  });

  group('StorePlanUsage', () {
    test('owner-plan-usage yanıtını çözer ve kalan hakları hesaplar', () {
      final usage = StorePlanUsage.fromJson({
        ...ornekPlanYaniti(),
        'ekFaturaAdet': 5,
        'ekFaturaSatir': 175,
        'kullanim': {
          'faturaAdet': 12,
          'faturaSatir': 400,
          'gorunurUrun': 700,
          'blogYazisi': 2,
        },
      });

      expect(usage.paketBilgisiVar, true);
      expect(usage.planTier, 'buyuyen_magaza');
      expect(usage.katmanAdi, 'Büyüyen Mağaza');
      expect(usage.premiumExpiresAt, DateTime.parse('2099-01-01T00:00:00Z'));
      expect(usage.kotalar.faturaAdet, 10);
      expect(usage.kotalar.gorunurUrun, 750);
      expect(usage.kotalar.raftaAyirt, true);
      expect(usage.kalanFaturaAdet, 3);
      expect(usage.kalanFaturaSatir, 125);
      expect(usage.kalanGorunurUrun, 50);
      expect(usage.kalanBlogYazisi, 4);
    });

    test('eksik veya bozuk alanlarda çökmez, sıfır hak döndürür', () {
      final usage = StorePlanUsage.fromJson(const {'magazaVar': false});

      expect(usage.paketBilgisiVar, false);
      expect(usage.planTier, '');
      expect(usage.kalanFaturaAdet, 0);
      expect(usage.kalanFaturaSatir, 0);
      expect(usage.kalanGorunurUrun, 0);
      expect(usage.kalanBlogYazisi, 0);
    });
  });

  group('PremiumService.getPlanUsage', () {
    test('Bearer jeton ve slug ile salt-okuma isteği atar', () async {
      http.Request? istek;
      final client = MockClient((request) async {
        istek = request;
        return http.Response(
          jsonEncode(ornekPlanYaniti()),
          200,
          headers: {'content-type': 'application/json; charset=utf-8'},
        );
      });
      final service = PremiumService(
        httpClient: client,
        originOverride: 'https://ornek.test',
      );

      final sonuc = await service.getPlanUsage(
        slug: ' test-magazasi ',
        accessToken: ' jeton ',
      );

      expect(sonuc.isSuccess, true);
      expect(sonuc.data!.planTier, 'buyuyen_magaza');
      expect(sonuc.data!.kalanFaturaAdet, 8);
      expect(sonuc.data!.kalanGorunurUrun, 650);
      expect(istek!.method, 'GET');
      expect(
        istek!.url.toString(),
        'https://ornek.test/api/owner-plan-usage?slug=test-magazasi',
      );
      expect(istek!.headers['authorization'], 'Bearer jeton');
    });

    test('sunucu hatasını mesajıyla birlikte başarısız döndürür', () async {
      final client = MockClient(
        (request) async => http.Response(
          jsonEncode({'hata': 'Oturum geçersiz.'}),
          401,
          headers: {'content-type': 'application/json; charset=utf-8'},
        ),
      );
      final service = PremiumService(
        httpClient: client,
        originOverride: 'https://ornek.test',
      );

      final sonuc = await service.getPlanUsage(
        slug: 'test-magazasi',
        accessToken: 'jeton',
      );

      expect(sonuc.isFailure, true);
      expect(sonuc.failure!.message, 'Oturum geçersiz.');
    });

    test('boş slug veya jetonla ağ isteği atmaz', () async {
      var cagrildi = false;
      final client = MockClient((request) async {
        cagrildi = true;
        return http.Response('{}', 200);
      });
      final service = PremiumService(
        httpClient: client,
        originOverride: 'https://ornek.test',
      );

      final bosSlug = await service.getPlanUsage(
        slug: ' ',
        accessToken: 'jeton',
      );
      final bosJeton = await service.getPlanUsage(
        slug: 'test-magazasi',
        accessToken: ' ',
      );

      expect(bosSlug.isFailure, true);
      expect(bosJeton.isFailure, true);
      expect(cagrildi, false);
    });
  });
}

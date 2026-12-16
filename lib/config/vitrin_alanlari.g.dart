// ÜRETİLMİŞ DOSYA — ELLE DÜZENLEME.
//
// Kaynak : public_web/src/lib/vitrinFieldSchema.ts
// Üreten : tool/alan_semasi_uret.dart
//
// Vitrinin düzenlenebilir alanlarının tek tanımı. Next.js ve
// Flutter aynı listeyi kullanır; "sırada ne var" sorusuna iki
// taraf da buradan cevap verir.

class VitrinAlani {
  final String anahtar;
  final String tip;
  final String etiket;
  final String kolon;
  final String bolum;
  final bool zorunlu;
  final bool kalite;
  final int? minUzunluk;
  final int? maxUzunluk;
  final num? min;
  final num? max;
  final List<String>? secenekler;
  final String? ipucu;
  final String? dogrulama;
  final List<String>? bosDegerler;

  const VitrinAlani({
    required this.anahtar,
    required this.tip,
    required this.etiket,
    required this.kolon,
    required this.bolum,
    this.zorunlu = false,
    this.kalite = false,
    this.minUzunluk,
    this.maxUzunluk,
    this.min,
    this.max,
    this.secenekler,
    this.ipucu,
    this.dogrulama,
    this.bosDegerler,
  });
}

const List<VitrinAlani> vitrinAlanlari = [
  VitrinAlani(
    anahtar: 'isletmeAdi',
    tip: 'metin',
    etiket: 'İşletme Adı',
    kolon: 'name',
    bolum: 'hero',
    zorunlu: true,
    minUzunluk: 2,
    maxUzunluk: 60,
  ),
  VitrinAlani(
    anahtar: 'heroRozet',
    tip: 'metin',
    etiket: 'Üst Tanıtım Rozeti',
    kolon: 'hero_badge',
    bolum: 'hero',
    kalite: true,
    maxUzunluk: 60,
    ipucu: 'Örn: Profesyonel Teknik Servis / Kadıköy',
  ),
  VitrinAlani(
    anahtar: 'kisaTanitim',
    tip: 'uzunMetin',
    etiket: 'Kısa Tanıtım',
    kolon: 'description',
    bolum: 'hero',
    maxUzunluk: 300,
  ),
  VitrinAlani(
    anahtar: 'kategori',
    tip: 'secim',
    etiket: 'İşletme Kategorisi',
    kolon: 'kategori',
    bolum: 'hero',
    maxUzunluk: 40,
    secenekler: [
      'Giyim',
      'Butik',
      'Gıda',
      'Dekorasyon',
      'Kafe / Lokanta',
      'Kuaför',
      'Teknik Servis',
    ],
    dogrulama: 'kategori',
    bosDegerler: ['diger', 'diğer'],
  ),
  VitrinAlani(
    anahtar: 'isletmeTuru',
    tip: 'metin',
    etiket: 'İşletme Türü',
    kolon: 'business_type',
    bolum: 'hero',
    maxUzunluk: 40,
  ),
  VitrinAlani(
    anahtar: 'logo',
    tip: 'gorsel',
    etiket: 'Logo',
    kolon: 'logo_url',
    bolum: 'hero',
    kalite: true,
  ),
  VitrinAlani(
    anahtar: 'kapakGorseli',
    tip: 'gorsel',
    etiket: 'Kapak / Hero Görseli',
    kolon: 'shelf_image_url',
    bolum: 'hero',
    zorunlu: true,
  ),
  VitrinAlani(
    anahtar: 'whatsapp',
    tip: 'telefon',
    etiket: 'WhatsApp Numarası',
    kolon: 'whatsapp',
    bolum: 'contact',
    zorunlu: true,
    dogrulama: 'tr_mobil',
  ),
  VitrinAlani(
    anahtar: 'telefon',
    tip: 'telefon',
    etiket: 'Telefon',
    kolon: 'phone',
    bolum: 'contact',
  ),
  VitrinAlani(
    anahtar: 'eposta',
    tip: 'eposta',
    etiket: 'E-posta',
    kolon: 'email',
    bolum: 'contact',
    maxUzunluk: 120,
  ),
  VitrinAlani(
    anahtar: 'adres',
    tip: 'uzunMetin',
    etiket: 'Açık Adres',
    kolon: 'address',
    bolum: 'contact',
    zorunlu: true,
    maxUzunluk: 200,
    dogrulama: 'adres',
  ),
  VitrinAlani(
    anahtar: 'il',
    tip: 'metin',
    etiket: 'İl',
    kolon: 'province_name',
    bolum: 'contact',
    zorunlu: true,
    maxUzunluk: 60,
  ),
  VitrinAlani(
    anahtar: 'ilce',
    tip: 'metin',
    etiket: 'İlçe',
    kolon: 'district_name',
    bolum: 'contact',
    zorunlu: true,
    maxUzunluk: 60,
  ),
  VitrinAlani(
    anahtar: 'mahalle',
    tip: 'metin',
    etiket: 'Mahalle',
    kolon: 'neighborhood_name',
    bolum: 'contact',
    kalite: true,
    maxUzunluk: 60,
    ipucu: 'Örn: Caddebostan',
  ),
  VitrinAlani(
    anahtar: 'calismaSaatleri',
    tip: 'metin',
    etiket: 'Çalışma Saatleri',
    kolon: 'working_hours',
    bolum: 'contact',
    kalite: true,
    maxUzunluk: 400,
    ipucu: 'Örn: Hafta içi 09:00 - 20:00',
  ),
  VitrinAlani(
    anahtar: 'instagram',
    tip: 'metin',
    etiket: 'Instagram Kullanıcı Adı',
    kolon: 'instagram',
    bolum: 'contact',
    maxUzunluk: 30,
    ipucu: '@ işareti olmadan yazın',
  ),
  VitrinAlani(
    anahtar: 'haritaLinki',
    tip: 'url',
    etiket: 'Google İşletme / Harita Bağlantısı',
    kolon: 'google_business_link',
    bolum: 'contact',
    kalite: true,
  ),
  VitrinAlani(
    anahtar: 'hakkindaUstBaslik',
    tip: 'metin',
    etiket: 'Hakkımızda Üst Başlık',
    kolon: 'about_kicker',
    bolum: 'about',
    maxUzunluk: 40,
  ),
  VitrinAlani(
    anahtar: 'hakkindaBaslik',
    tip: 'metin',
    etiket: 'Hakkımızda Başlığı',
    kolon: 'about_title',
    bolum: 'about',
    kalite: true,
    maxUzunluk: 90,
  ),
  VitrinAlani(
    anahtar: 'hakkindaMetin',
    tip: 'uzunMetin',
    etiket: 'Hakkımızda Yazısı',
    kolon: 'corporate_bio',
    bolum: 'about',
    kalite: true,
    maxUzunluk: 1200,
  ),
  VitrinAlani(
    anahtar: 'hakkindaGorsel',
    tip: 'gorsel',
    etiket: 'Hakkımızda Görseli',
    kolon: 'about_image_url',
    bolum: 'about',
  ),
];

/// Yayın için doldurulması ZORUNLU alanlar — şemadan gelir.
/// Elle liste tutulmaz; şemada zorunlu işaretlemek yeter.
final List<VitrinAlani> zorunluAlanlar =
    vitrinAlanlari.where((a) => a.zorunlu).toList();

/// Zorunlu değil ama vitrini kaliteye çıkaran alanlar — şemadan
/// gelir. Elle liste tutulmaz; şemada kalite işaretlemek yeter.
final List<VitrinAlani> kaliteAlanlari =
    vitrinAlanlari.where((a) => a.kalite).toList();

/// Anahtardan alana hızlı erişim.
final Map<String, VitrinAlani> alanAnahtarla = {
  for (final a in vitrinAlanlari) a.anahtar: a,
};

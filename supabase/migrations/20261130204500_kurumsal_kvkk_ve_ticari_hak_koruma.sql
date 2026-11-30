-- Kurumsal KVKK, Ticari Hak, Zam ve Maliyet Koruma Güncellemesi (30 Kasım 2026)

update public.legal_documents
set is_active = false
where is_active = true
  and document_type in ('privacy', 'terms', 'consent');

insert into public.legal_documents (
  document_type,
  version,
  title,
  subtitle,
  sections,
  content_hash,
  is_active,
  effective_at
) values
(
  'privacy',
  'privacy-2026-11-30',
  'KVKK Aydınlatma Metni',
  'Son güncelleme: 30 Kasım 2026 · Veri Sorumlusu: Aksakal Ticaret',
  $json$[
    {
      "title": "1. Veri Sorumlusu",
      "body": "6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) uyarınca veri sorumlusu Aksakal Ticaret (Yetkili: Furkan Aksakal, Adres: Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 Ümraniye/İstanbul, Ümraniye Vergi Dairesi, Vergi No: 0340472476, E-posta: destek@vixrex.com, Telefon: 0542 180 25 73) olup kişisel verileriniz aşağıda açıklanan kapsamda işlenmektedir."
    },
    {
      "title": "2. Veri Sorumlusu / Veri İşleyen Rol Ayrımı",
      "body": "Vixrex kullanan işletmelerin kendi vitrinleri, randevu formları veya WhatsApp yönlendirmeleri üzerinden topladığı son müşteri verileri (müşteri adı, telefonu, randevu notları vb.) bakımından veri sorumlusu ilgili işletmedir; Aksakal Ticaret yalnızca teknik altyapı sağlayan veri işleyen konumundadır. İşletmelerin kendi müşterilerine karşı 6698 sayılı KVKK kapsamındaki aydınlatma ve açık rıza yükümlülüklerini yerine getirmemesinden doğacak her türlü hukuki ve idari sorumluluk ilgili işletmeye aittir."
    },
    {
      "title": "3. İşlenen Kişisel Veriler",
      "body": "Hesap ve oturum bilgileri (Google girişi openid, email, profile kapsamları ile alınan ad-soyad, e-posta adresi, profil fotoğrafı ve hesap kimliği; e-posta ve şifre ile açılan hesaplarda e-posta adresi ve tek yönlü şifrelenmiş geri çevrilemez parola özeti; ücretsiz denemede anonim/misafir oturum kimliği), işletme ve vitrin bilgileri (işletme adı, adres, telefon, WhatsApp numarası, çalışma saatleri, ürün/hizmet katalogları), abonelik ve ödeme işlem kayıtları, fatura/belge görselleri ve teknik log kayıtları (IP adresi, cihaz ve oturum güvenliği kayıtları) işlenmektedir."
    },
    {
      "title": "4. Mobil Uygulama İzinleri",
      "body": "Vixrex mobil uygulaması yalnızca kullanıcının açıkça başlattığı işlemler için Kamera (ürün, vitrin ve fatura/belge fotoğrafı çekimi), Ön Plan Konum (işletme adresinin haritada işaretlenmesi; arka planda sürekli konum takibi yapılmaz) ve Bildirim (randevu, işlem ve sistem bildirimleri) izinlerini kullanır."
    },
    {
      "title": "5. İşleme Amaçları ve Hukuki Sebepler",
      "body": "Kişisel verileriniz; üyelik ve vitrin hizmetlerinin sunulması, abonelik ve ödeme süreçlerinin yürütülmesi, yapay zekâ destekli içerik ve belge işleme özelliklerinin çalıştırılması, bilgi güvenliği ve kötüye kullanımın önlenmesi ile yasal yükümlülüklerin yerine getirilmesi amaçlarıyla KVKK Madde 5/2-a (kanunlarda açıkça öngörülmesi), 5/2-c (sözleşmenin kurulması ve ifası), 5/2-ç (hukuki yükümlülük), 5/2-f (meşru menfaat) ve gerekli hâllerde Madde 5/1 (açık rıza) hukuki sebeplerine dayanılarak otomatik veya kısmen otomatik yöntemlerle toplanmakta ve işlenmektedir."
    },
    {
      "title": "6. Yurt Dışına Aktarım",
      "body": "Hizmetin sunulabilmesi için bulut barındırma, veritabanı, kimlik doğrulama, yapay zekâ işleme, bildirim ve ödeme altyapısı sağlayıcıları (Supabase, Vercel, Cloudflare, Google, OpenRouter, OneSignal, PayTR ve Google Play) ile çalışılmaktadır. Yurt dışında bulunan altyapı sağlayıcılarına aktarımlar, KVKK Madde 9 kapsamında öngörülen uygun güvenceler veya ilgili kişinin açık rızası çerçevesinde gerçekleştirilmektedir."
    },
    {
      "title": "7. Saklama Süreleri",
      "body": "Hesaba bağlanmamış ücretsiz deneme vitrin verileri 14 gün, işlem güvenliği ve erişim log kayıtları 12 ay, vergi ve faturalandırma mevzuatı kapsamındaki finansal kayıtlar 5 yıl ve Türk Ticaret Kanunu kapsamındaki ticari defter ve belgeler 10 yıl süreyle saklanır; süre sonunda silinir, yok edilir veya anonim hâle getirilir."
    },
    {
      "title": "8. KVKK Madde 11 Kapsamındaki Haklarınız ve Başvuru",
      "body": "KVKK Madde 11 uyarınca; kişisel verilerinizin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, işlenme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme, yurt içi veya yurt dışında aktarıldığı üçüncü kişileri bilme, eksik veya yanlış işlenmişse düzeltilmesini isteme, şartları oluştuğunda silinmesini veya yok edilmesini ve bu işlemin aktarılan üçüncü kişilere bildirilmesini isteme, münhasıran otomatik sistemler ile analiz sonucu aleyhinize çıkan sonuca itiraz etme, kanuna aykırı işleme nedeniyle zararın giderilmesini talep etme ve başvurunuzun reddi veya yanıtsız kalması hâlinde Kişisel Verileri Koruma Kurulu'na şikâyette bulunma haklarına sahipsiniz. Başvurularınızı destek@vixrex.com adresine iletebilirsiniz; talepleriniz en geç 30 gün içinde ücretsiz sonuçlandırılır."
    }
  ]$json$::jsonb,
  encode(sha256('privacy-2026-11-30'::bytea), 'hex'),
  true,
  now()),
(
  'terms',
  'terms-2026-11-30',
  'Kullanım Şartları ve Ticari Koşullar',
  'Son güncelleme: 30 Kasım 2026 · Aksakal Ticaret',
  $json$[
    {
      "title": "1. Taraflar ve Hizmet",
      "body": "Bu Kullanım Şartları, Aksakal Ticaret (Vixrex) ile platformu kullanan işletme veya bireysel kullanıcı arasında akdedilmiştir. Vixrex bir yazılım hizmeti (SaaS) platformudur; pazaryeri değildir ve kullanıcıların kendi müşterileriyle gerçekleştirdiği satış, tahsilat, kargo, iade veya garanti süreçlerine taraf değildir."
    },
    {
      "title": "2. Hesap ve Kullanım",
      "body": "Kullanıcı hesap oluştururken doğru ve güncel bilgi vermekle, hesap güvenliğini sağlamakla yükümlüdür. Her hesap tek bir vitrin için kullanılır; hesapların Aksakal Ticaret'in yazılı onayı olmaksızın üçüncü kişilere yetkisiz devri yasaktır."
    },
    {
      "title": "3. Ücretlendirme, Zam Oranları ve Fiyat Güncelleme Hakkı",
      "body": "Vixrex tarafından sunulan ücretli paketlerde sabit fiyat, ömür boyu fiyat kilidi veya tavan zam oranı taahhüdü yoktur. Aksakal Ticaret; TÜFE/ÜFE oranları, döviz kuru hareketleri, bulut/sunucu/depolama giderleri, yapay zekâ işlem maliyetleri, vergi/KDV/stopaj artışları ve paket kapsamı değişikliklerine göre abonelik ücretlerini ve zam oranlarını dilediği oranda güncelleme hakkına sahiptir. Fiyat güncellemeleri en az 30 gün önceden bildirilir; ödenmiş mevcut dönem korunur, yeni döneme geçen kullanıcı güncel fiyatı kabul etmiş sayılır."
    },
    {
      "title": "4. Platform Komisyonları, Ödeme Maliyetleri ve Kanal Bazlı Fiyatlandırma",
      "body": "Aksakal Ticaret, Web/PayTR ile Google Play ve App Store satış kanalları arasında farklı fiyatlandırma uygulama hakkına sahiptir. Uygulama mağazası hizmet komisyonları, ödeme kuruluşu/POS kesintileri, banka masrafları ve vergi/harç artışları ilgili satış kanalının fiyatına yansıtılabilir ve Aksakal Ticaret üzerine yıkılamaz. Kampanya, promosyon ve lansman indirimleri tek seferlik olup kalıcı kazanılmış hak doğurmaz."
    },
    {
      "title": "5. Adil Kullanım, Yapay Zekâ ve Altyapı Kota Koruması",
      "body": "Fatura okuma, yapay zekâ asistan, görsel depolama, veri trafiği ve bildirim gönderimi özellikleri paket bazlı adil kullanım kotalarına tabidir. Kota aşımı, bot/otomasyon kullanımı veya sisteme olağan dışı yüklenme tespitinde Aksakal Ticaret ek paket/ücret talep etme, geçici hız sınırlama veya aşımı durdurma hakkını saklı tutar; aşırı altyapı veya yapay zekâ maliyetleri Vixrex'e yüklenemez."
    },
    {
      "title": "6. Abonelik Süresi, Kanal Bazlı İptal ve İade Koşulları",
      "body": "Web/PayTR aboneliklerinde iptal talebi dönem sonunda hüküm ifade eder ve kullanılmış dönemler için ücret iadesi yapılmaz. Google Play üzerinden alınan aboneliklerin yönetim, yenileme, duraklatma, iptal ve iade süreçleri Google Play kurallarına tabidir. Herhangi bir hesaba bağlanmamış ücretsiz deneme vitrinleri 14 gün sonunda otomatik olarak silinir."
    },
    {
      "title": "7. Fikri Mülkiyet, Marka ve Hak Devri Yasağı",
      "body": "Vixrex adı, logosu, alan adları, yazılım kaynak kodları, arayüzü, veri yapısı, yapay zekâ iş akışları ve tüm geliştirmeler münhasıran Aksakal Ticaret'e aittir. Hiçbir abonelik, kurumsal anlaşma, bayilik/ajans kullanımı, sözlü görüşme, e-posta veya uygulama içi işlem; Aksakal Ticaret tarafından ıslak imzalı veya nitelikli elektronik imzalı ayrı ve açık bir yazılı sözleşme imzalanmadıkça fikri mülkiyet devri, ortaklık, münhasırlık, gelir paylaşımı veya kaynak kodu hakkı doğurmaz. Kullanıcı geri bildirimleri bedelsiz ve sınırsız geliştirme hakkına tabidir."
    },
    {
      "title": "8. İçerik Sorumluluğu",
      "body": "Vitrinlerde yayımlanan fiyat, ürün, görsel, marka, telif ve yasal uygunluktan münhasıran kullanıcı sorumludur. Yanıltıcı fiyatlandırma, taklit veya yasadışı ürün paylaşımı yasaktır; ihbar veya tespit hâlinde Aksakal Ticaret ön bildirim olmaksızın içeriği kaldırma hakkına sahiptir."
    },
    {
      "title": "9. KVKK ve Son Müşteri Verilerinde Rol Ayrımı",
      "body": "İşletmenin kendi vitrini, randevu formu veya yönlendirmeleri üzerinden topladığı son müşteri verilerinde veri sorumlusu ilgili işletmedir; 6698 sayılı KVKK kapsamındaki aydınlatma ve açık rıza yükümlülükleri münhasıran işletmeye aittir."
    },
    {
      "title": "10. Rücu (Zarar ve Cezayı Yansıtma) Hakkı",
      "body": "Kullanıcının yüklediği içerik, ticari faaliyeti, tüketici şikâyeti, telif/marka veya KVKK ihlali nedeniyle Aksakal Ticaret aleyhine kesilecek her türlü idari para cezası, tazminat, arabuluculuk, yargılama gideri ve avukatlık ücreti ilgili kullanıcıya aynen ve yasal faiziyle rücu edilir."
    },
    {
      "title": "11. Hizmetin Askıya Alınması ve Sona Erdirilmesi",
      "body": "Kullanım şartlarının ihlali, ödeme temerrüdü, güvenlik tehdidi veya sistemin kötüye kullanımı hâlinde Aksakal Ticaret hesabı veya vitrini askıya alabilir ya da sözleşmeyi feshedebilir."
    },
    {
      "title": "12. Hizmet Sürekliliği, Üçüncü Taraf Sağlayıcılar ve Mücbir Sebep",
      "body": "Hizmetlerin kesintisiz çalışacağına dair garanti verilmez; Google, Supabase, Vercel, Cloudflare, PayTR, OpenRouter, OneSignal ve Instagram kaynaklı kesinti veya gecikmeler ile mücbir sebep hâllerinde Aksakal Ticaret sorumlu tutulamaz. Aksakal Ticaret platform özelliklerini ve paket kapsamını güncelleme hakkını saklı tutar."
    },
    {
      "title": "13. Sorumluluğun Sınırı",
      "body": "Aksakal Ticaret dolaylı zararlar, kâr, iş, veri veya itibar kaybından sorumlu değildir. Toplam mali sorumluluk, zararın doğduğu tarihten önceki son 12 ayda kullanıcının ödediği net hizmet bedeliyle sınırlıdır; kanunen sınırlandırılamayan sorumluluk hâlleri saklıdır."
    },
    {
      "title": "14. Sözleşmenin Bütünlüğü, Feragat Etmeme ve Bölünebilirlik",
      "body": "Herhangi bir hakkın geç kullanılması feragat sayılmaz; bir maddenin geçersizliği diğer maddelerin geçerliliğini etkilemez. Kullanıcı bu sözleşmeden doğan haklarını Aksakal Ticaret'in yazılı onayı olmadan devredemez."
    },
    {
      "title": "15. Şartlardaki Değişiklikler",
      "body": "Kullanım Şartları'ndaki esaslı değişiklikler kullanıcılara önceden bildirilir; bildirim sonrasında hizmetin kullanılmaya devam edilmesi güncel şartların kabulü sayılır."
    },
    {
      "title": "16. Uyuşmazlık, Delil Sözleşmesi ve Uygulanacak Hukuk",
      "body": "Bu sözleşme Türkiye Cumhuriyeti hukukuna tabidir. HMK Madde 193 kapsamında Vixrex sistem ve ödeme kayıtları kesin delil niteliğindedir. Tacir ve işletme kullanıcılar bakımından İstanbul Anadolu Mahkemeleri ve İcra Daireleri münhasıran yetkilidir; tüketici sıfatına sahip kullanıcıların yasal hakları saklıdır. İletişim: destek@vixrex.com · 0542 180 25 73."
    }
  ]$json$::jsonb,
  encode(sha256('terms-2026-11-30'::bytea), 'hex'),
  true,
  now()
),
(
  'consent',
  'consent-2026-11-30',
  'Açık Rıza Metni',
  'Son güncelleme: 30 Kasım 2026 · Aksakal Ticaret',
  $json$[
    {
      "title": "1. Yurt Dışına Aktarım Rızası",
      "body": "Vixrex hizmetlerinin sunulabilmesi amacıyla kimlik doğrulama, bulut barındırma, veritabanı, yapay zekâ işleme, bildirim ve ödeme altyapısı sağlayan yurt dışı merkezli teknoloji tedarikçilerine (Google, Supabase, Vercel, Cloudflare, OpenRouter, OneSignal) kişisel verilerimin 6698 sayılı KVKK Madde 9 kapsamında aktarılmasına açık rıza veriyorum."
    },
    {
      "title": "2. Yayınlama Rızası",
      "body": "Vixrex üzerinde oluşturduğum vitrin sayfasının, işletme adı, adres, iletişim/WhatsApp bilgileri, ürün ve hizmet görselleri ile fiyat içeriklerinin herkese açık olarak yayımlanmasına ve arama/paylaşım bağlantıları üzerinden erişilebilir olmasına açık rıza veriyorum."
    },
    {
      "title": "3. Yapay Zekâ Belge/Fatura İşleme Rızası",
      "body": "Uygulama üzerinden yüklediğim fatura, fiş, belge ve ürün görsellerinin içerik çıkarımı, katalog oluşturma ve akıllı asistan hizmetlerinin sunulması amacıyla yapay zekâ altyapısı üzerinden işlenmesine açık rıza veriyorum."
    }
  ]$json$::jsonb,
  encode(sha256('consent-2026-11-30'::bytea), 'hex'),
  true,
  now()
);


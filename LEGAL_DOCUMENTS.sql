-- Vixrex Yasal Belgeler (Aktif Protokol Uyumlu Versiyon)
-- Tarih: 2026-12-10
-- Kapsam: Ham Fatura / Sevk İrsaliyesi Arşivsiz İmha + 14 Gün Misafir / 90 Gün Üretici Pilot Kuralı

UPDATE public.legal_documents
SET is_active = false
WHERE is_active = true
  AND document_type IN ('privacy', 'terms', 'consent', 'dataDeletion', 'data-deletion');

-- ============================================
-- 1. KVKK AYDINLATMA METNİ
-- ============================================

INSERT INTO public.legal_documents (
  document_type, version, title, subtitle, sections, content_hash, is_active, effective_at
)
VALUES
(
  'privacy',
  'privacy-2026-12-10',
  'KVKK Aydınlatma Metni',
  'Son güncelleme: 10 Aralık 2026 · Veri Sorumlusu: Aksakal Ticaret',
  $json$[
    {
      "title": "1. Veri Sorumlusu",
      "body": "6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) uyarınca veri sorumlusu Aksakal Ticaret (Yetkili: Furkan Aksakal, Adres: Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 Ümraniye/İstanbul, E-posta: destek@vixrex.com, Telefon: 0542 180 25 73) olup kişisel verileriniz aşağıda açıklanan kapsamda işlenmektedir."
    },
    {
      "title": "2. Veri Sorumlusu / Veri İşleyen Rol Ayrımı",
      "body": "Vixrex kullanan işletmelerin kendi vitrinleri, randevu formları veya WhatsApp yönlendirmeleri üzerinden topladığı son müşteri verileri (müşteri adı, telefonu, randevu notları vb.) bakımından veri sorumlusu ilgili işletmedir; Aksakal Ticaret yalnızca teknik altyapı sağlayan veri işleyen konumundadır. İşletmelerin kendi müşterilerine karşı 6698 sayılı KVKK kapsamındaki aydınlatma ve açık rıza yükümlülüklerini yerine getirmemesinden doğacak her türlü hukuki ve idari sorumluluk ilgili işletmeye aittir."
    },
    {
      "title": "3. İşlenen Kişisel Veriler ve Fatura / İrsaliye Gizliliği",
      "body": "Hesap ve oturum bilgileri (Google girişi openid, email, profile kapsamları ile alınan ad-soyad, e-posta adresi, profil fotoğrafı ve hesap kimliği; ücretsiz denemede anonim/misafir oturum kimliği), işletme ve vitrin bilgileri (işletme adı, adres, telefon, WhatsApp numarası, çalışma saatleri, ürün/hizmet katalogları), abonelik ve ödeme işlem kayıtları ile teknik güvenlik kayıtları işlenmektedir. Fatura ve fiyatsız sevk irsaliyesi görselleri/PDF belgeleri yalnızca ürün satırlarını ayrıştırmak için işlenir; toptan alış fiyatı, özel iskonto, VKN/TCKN ve ETTN bilgileri tüketici vitrinine yansıtılmaz. Ürün kartları onaylandığında veya işlem iptal edilerek sonlandırıldığında ham fatura/irsaliye görüntüsü arşivlenmeksizin kalıcı olarak silinir."
    },
    {
      "title": "4. Mobil Uygulama İzinleri",
      "body": "Vixrex mobil uygulaması yalnızca kullanıcının açıkça başlattığı işlemler için Kamera (ürün, vitrin ve fatura/sevk irsaliyesi fotoğrafı çekimi), Ön Plan Konum (işletme adresinin haritada işaretlenmesi; arka planda sürekli konum takibi yapılmaz) ve Bildirim (randevu, işlem ve sistem bildirimleri) izinlerini kullanır."
    },
    {
      "title": "5. İşleme Amaçları ve Hukuki Sebepler",
      "body": "Kişisel verileriniz; üyelik ve vitrin hizmetlerinin sunulması, fatura/irsaliye belgelerinden yalnızca ürün satırlarının ayrıştırılarak katalog taslaklarının hazırlanması, abonelik ve ödeme süreçlerinin yürütülmesi, bilgi güvenliği ve kötüye kullanımın önlenmesi ile yasal yükümlülüklerin yerine getirilmesi amaçlarıyla KVKK Madde 5/2-a, 5/2-c, 5/2-ç, 5/2-f ve gerekli hâllerde Madde 5/1 (açık rıza) hukuki sebeplerine dayanılarak işlenmektedir."
    },
    {
      "title": "6. Yurt Dışına Aktarım",
      "body": "Hizmetin sunulabilmesi için bulut barındırma, veritabanı, kimlik doğrulama, belge ayrıştırma, bildirim ve ödeme altyapısı sağlayıcıları (Supabase, Vercel, Cloudflare, Google, OneSignal, PayTR ve Google Play) ile çalışılmaktadır. Yurt dışında bulunan altyapı sağlayıcılarına aktarımlar, KVKK Madde 9 kapsamında öngörülen uygun güvenceler veya ilgili kişinin açık rızası çerçevesinde gerçekleştirilmektedir."
    },
    {
      "title": "7. Saklama Süreleri, Ham Belge İmhası ve 14 Gün / 90 Gün Pilot Kuralı",
      "body": "Fatura ve fiyatsız sevk irsaliyesi görselleri/PDF belgeleri yalnızca ürün satırlarını ayrıştırmak için işlenir; toptan alış fiyatı, özel iskonto, VKN/TCKN ve ETTN bilgileri tüketici vitrinine yansıtılmaz. Ürün kartları onaylandığında veya işlem iptal edilerek sonlandırıldığında ham fatura/irsaliye görüntüsü arşivlenmeksizin kalıcı olarak silinir. Hesaba bağlanmamış geçici misafir deneme vitrinleri 14 gün sonunda otomatik olarak temizlenir; buna karşılık Google hesabına bağlanmış işletmelerde ve 90 günlük Üretici Pilot Uygulaması kapsamındaki işletmelerde süre sonunda ücretli pakete geçilmese dahi vitrin cezai biçimde silinmez, işletmenin tercihiyle ücretsiz temel vitrin katmanı sınırına (10 ürün kartı) çekilerek açık kalmaya devam eder veya işletme talebiyle kapatılır. İşlem güvenliği ve erişim log kayıtları 12 ay, vergi ve faturalandırma mevzuatı kapsamındaki finansal kayıtlar 5 yıl ve Türk Ticaret Kanunu kapsamındaki ticari defter ve belgeler 10 yıl süreyle saklanır; süre sonunda silinir, yok edilir veya anonim hâle getirilir."
    },
    {
      "title": "8. KVKK Madde 11 Kapsamındaki Haklarınız ve Başvuru",
      "body": "KVKK Madde 11 uyarınca; kişisel verilerinizin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, işlenme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme, yurt içi veya yurt dışında aktarıldığı üçüncü kişileri bilme, eksik veya yanlış işlenmişse düzeltilmesini isteme, şartları oluştuğunda silinmesini veya yok edilmesini ve bu işlemin aktarılan üçüncü kişilere bildirilmesini isteme, münhasıran otomatik sistemler ile analiz sonucu aleyhinize çıkan sonuca itiraz etme, kanuna aykırı işleme nedeniyle zararın giderilmesini talep etme ve başvurunuzun reddi veya yanıtsız kalması hâlinde Kişisel Verileri Koruma Kurulu'na şikâyette bulunma haklarına sahipsiniz. Başvurularınızı destek@vixrex.com adresine iletebilirsiniz; talepleriniz en geç 30 gün içinde ücretsiz sonuçlandırılır."
    }
  ]$json$::jsonb,
  encode(sha256('privacy-2026-12-10'::bytea), 'hex'),
  true,
  NOW()
)
ON CONFLICT (document_type, version) DO NOTHING;

-- ============================================
-- 2. KULLANIM ŞARTLARI VE TİCARİ KOŞULLAR
-- ============================================

INSERT INTO public.legal_documents (
  document_type, version, title, subtitle, sections, content_hash, is_active, effective_at
)
VALUES
(
  'terms',
  'terms-2026-12-10',
  'Kullanım Şartları ve Ticari Koşullar',
  'Son güncelleme: 10 Aralık 2026 · Aksakal Ticaret',
  $json$[
    {
      "title": "1. Taraflar ve Hizmet",
      "body": "Bu Kullanım Şartları, Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 Ümraniye/İstanbul adresinde faaliyet gösteren Aksakal Ticaret (Furkan Aksakal — destek@vixrex.com) ile Vixrex platformunu kullanan işletme veya bireysel kullanıcı arasında akdedilmiştir. Vixrex bir yazılım hizmeti (SaaS) platformudur; pazaryeri değildir ve kullanıcıların kendi müşterileriyle gerçekleştirdiği satış, tahsilat, kargo, iade veya garanti süreçlerine taraf değildir."
    },
    {
      "title": "2. Hesap ve Kullanım",
      "body": "Kullanıcı hesap oluştururken doğru ve güncel bilgi vermekle, hesap güvenliğini sağlamakla yükümlüdür. Her hesap tek bir vitrin için kullanılır; hesapların Aksakal Ticaret'in yazılı onayı olmaksızın üçüncü kişilere yetkisiz devri yasaktır."
    },
    {
      "title": "3. Fatura / Sevk İrsaliyesi İşleme, Ticari Sır Koruması ve Ham Belge İmhası",
      "body": "Fatura ve fiyatsız sevk irsaliyesi görselleri/PDF belgeleri yalnızca ürün satırlarını ayrıştırmak için işlenir; toptan alış fiyatı, özel iskonto, VKN/TCKN ve ETTN bilgileri tüketici vitrinine yansıtılmaz. Ürün kartları onaylandığında veya işlem iptal edilerek sonlandırıldığında ham fatura/irsaliye görüntüsü arşivlenmeksizin kalıcı olarak silinir."
    },
    {
      "title": "4. Ücretlendirme, Zam Oranları ve Fiyat Güncelleme Hakkı",
      "body": "Vixrex tarafından sunulan ücretli paketlerde sabit fiyat, ömür boyu fiyat kilidi veya tavan zam oranı taahhüdü yoktur. Aksakal Ticaret; enflasyon oranları, döviz kuru hareketleri, bulut/sunucu/depolama giderleri, belge işleme maliyetleri, vergi/KDV/stopaj artışları ve paket kapsamı değişikliklerine göre abonelik ücretlerini güncelleme hakkına sahiptir. Fiyat güncellemeleri en az 30 gün önceden bildirilir; ödenmiş mevcut dönem korunur, yeni döneme geçen kullanıcı güncel fiyatı kabul etmiş sayılır."
    },
    {
      "title": "5. Platform Komisyonları ve Kanal Bazlı Fiyatlandırma",
      "body": "Aksakal Ticaret, Web/PayTR ile Google Play ve App Store satış kanalları arasında farklı fiyatlandırma uygulama hakkına sahiptir. Uygulama mağazası komisyonları, ödeme kuruluşu kesintileri ve vergi artışları ilgili satış kanalının fiyatına yansıtılabilir. Kampanya ve lansman indirimleri tek seferlik olup kalıcı kazanılmış hak doğurmaz."
    },
    {
      "title": "6. Adil Kullanım ve Altyapı Kota Koruması",
      "body": "Fatura/irsaliye okuma, vitrin yönetim araçları, görsel depolama, veri trafiği ve bildirim gönderimi özellikleri paket bazlı adil kullanım kotalarına tabidir. Kota aşımı veya otomasyon kullanımı tespitinde Aksakal Ticaret ek paket talep etme, geçici hız sınırlama veya aşımı durdurma hakkını saklı tutar."
    },
    {
      "title": "7. Abonelik Süresi, 14 Gün Misafir Denemesi ve 90 Gün Üretici Pilot Kuralı",
      "body": "Web/PayTR aboneliklerinde iptal talebi dönem sonunda hüküm ifade eder ve kullanılmış dönemler için ücret iadesi yapılmaz. Google Play üzerinden alınan aboneliklerin yönetim, yenileme, iptal ve iade süreçleri Google Play kurallarına tabidir. Hesaba bağlanmamış geçici misafir deneme vitrinleri 14 gün sonunda otomatik olarak temizlenir; buna karşılık Google hesabına bağlanmış işletmelerde ve 90 günlük Üretici Pilot Uygulaması kapsamındaki işletmelerde süre sonunda ücretli pakete geçilmese dahi vitrin cezai biçimde silinmez, işletmenin tercihiyle ücretsiz temel vitrin katmanı sınırına (10 ürün kartı) çekilerek açık kalmaya devam eder veya işletme talebiyle kapatılır."
    },
    {
      "title": "8. Fikri Mülkiyet, Marka ve Hak Devri Yasağı",
      "body": "Vixrex adı, logosu, alan adları, yazılım kaynak kodları, arayüzü, veri yapısı ve tüm geliştirmeler münhasıran Aksakal Ticaret'e aittir. Ayrı ve açık bir yazılı sözleşme imzalanmadıkça fikri mülkiyet devri, ortaklık, münhasırlık veya kaynak kodu hakkı doğmaz."
    },
    {
      "title": "9. İçerik Sorumluluğu, KVKK Rol Ayrımı ve Rücu Hakkı",
      "body": "Vitrinlerde yayımlanan satış fiyatı, ürün, görsel, marka, telif ve yasal uygunluktan; ayrıca vitrin üzerinden toplanan son müşteri verilerinde 6698 sayılı KVKK yükümlülüklerinden münhasıran kullanıcı sorumludur. Kullanıcının ihlali nedeniyle Aksakal Ticaret aleyhine kesilecek idari para cezası, tazminat ve yargılama giderleri ilgili kullanıcıya rücu edilir."
    },
    {
      "title": "10. Hizmetin Askıya Alınması, Süreklilik ve Sorumluluğun Sınırı",
      "body": "Kullanım şartlarının ihlali, ödeme temerrüdü veya güvenlik tehdidi hâlinde Aksakal Ticaret hesabı veya vitrini askıya alabilir ya da sözleşmeyi feshedebilir. Google, Supabase, Vercel, Cloudflare, PayTR, OneSignal ve Instagram kaynaklı kesintiler ile dolaylı zararlardan Aksakal Ticaret sorumlu değildir; toplam mali sorumluluk zarardan önceki son 12 ayda ödenen net hizmet bedeliyle sınırlıdır."
    },
    {
      "title": "11. Uyuşmazlık, Delil Sözleşmesi ve Uygulanacak Hukuk",
      "body": "Bu sözleşme Türkiye Cumhuriyeti hukukuna tabidir. HMK Madde 193 kapsamında Vixrex sistem ve ödeme kayıtları kesin delil niteliğindedir. Tacir ve işletme kullanıcılar bakımından İstanbul Anadolu Mahkemeleri ve İcra Daireleri münhasıran yetkilidir; tüketici sıfatına sahip kullanıcıların yasal hakları saklıdır. İletişim: destek@vixrex.com · 0542 180 25 73."
    }
  ]$json$::jsonb,
  encode(sha256('terms-2026-12-10'::bytea), 'hex'),
  true,
  NOW()
)
ON CONFLICT (document_type, version) DO NOTHING;

-- ============================================
-- 3. AÇIK RIZA BEYANI
-- ============================================

INSERT INTO public.legal_documents (
  document_type, version, title, subtitle, sections, content_hash, is_active, effective_at
)
VALUES
(
  'consent',
  'consent-2026-12-10',
  'Açık Rıza Metni',
  'Son güncelleme: 10 Aralık 2026 · Aksakal Ticaret',
  $json$[
    {
      "title": "1. Yurt Dışına Aktarım Rızası",
      "body": "Vixrex hizmetlerinin sunulabilmesi amacıyla kimlik doğrulama, bulut barındırma, veritabanı, belge ayrıştırma, bildirim ve ödeme altyapısı sağlayan yurt dışı merkezli teknoloji tedarikçilerine (Google, Supabase, Vercel, Cloudflare, OneSignal) kişisel verilerimin 6698 sayılı KVKK Madde 9 kapsamında aktarılmasına açık rıza veriyorum."
    },
    {
      "title": "2. Yayınlama Rızası",
      "body": "Vixrex üzerinde oluşturduğum vitrin sayfasının, işletme adı, adres, iletişim/WhatsApp bilgileri, ürün ve hizmet görselleri ile satış fiyatı içeriklerinin herkese açık olarak yayımlanmasına ve arama/paylaşım bağlantıları üzerinden erişilebilir olmasına açık rıza veriyorum."
    },
    {
      "title": "3. Fatura / Sevk İrsaliyesi Ayrıştırma ve Arşivsiz İmha Bilgilendirmesi",
      "body": "Uygulama üzerinden yüklediğim fatura, fiyatsız sevk irsaliyesi ve ürün görsellerinin yalnızca ürün satırlarını ayrıştırmak ve katalog taslakları oluşturmak amacıyla işlenmesine açık rıza veriyorum. Fatura ve fiyatsız sevk irsaliyesi görselleri/PDF belgeleri yalnızca ürün satırlarını ayrıştırmak için işlenir; toptan alış fiyatı, özel iskonto, VKN/TCKN ve ETTN bilgileri tüketici vitrinine yansıtılmaz. Ürün kartları onaylandığında veya işlem iptal edilerek sonlandırıldığında ham fatura/irsaliye görüntüsü arşivlenmeksizin kalıcı olarak silinir."
    }
  ]$json$::jsonb,
  encode(sha256('consent-2026-12-10'::bytea), 'hex'),
  true,
  NOW()
)
ON CONFLICT (document_type, version) DO NOTHING;

-- ============================================
-- 4. HESAP VE VERİ SİLME
-- ============================================

INSERT INTO public.legal_documents (
  document_type, version, title, subtitle, sections, content_hash, is_active, effective_at
)
VALUES
(
  'dataDeletion',
  'data-deletion-2026-12-10',
  'Hesap ve Veri Silme',
  'Hesap, vitrin ve kişisel verilerin silinmesine ilişkin bilgilendirme.',
  $json$[
    {
      "title": "Uygulama İçinden Silme ve Ham Belge İmhası",
      "body": "Hesap ve Veri Yönetimi ekranından vitrininizi yayından kaldırabilir, vitrininizi kalıcı olarak silebilir veya hesabınızı tüm verileriyle birlikte silebilirsiniz. Fatura ve fiyatsız sevk irsaliyesi görselleri/PDF belgeleri yalnızca ürün satırlarını ayrıştırmak için işlenir; toptan alış fiyatı, özel iskonto, VKN/TCKN ve ETTN bilgileri tüketici vitrinine yansıtılmaz. Ürün kartları onaylandığında veya işlem iptal edilerek sonlandırıldığında ham fatura/irsaliye görüntüsü arşivlenmeksizin kalıcı olarak silinir."
    },
    {
      "title": "Silinen Veriler ve 14 Gün / 90 Gün Pilot Kuralı",
      "body": "Hesap silindiğinde; giriş hesabınız, vitrininiz, ürünleriniz, blog yazılarınız, randevu kayıtlarınız, galeri görselleriniz ve bağlantılı kayıtlarınız silinir. Hesaba bağlanmamış geçici misafir deneme vitrinleri 14 gün sonunda otomatik olarak temizlenir; buna karşılık Google hesabına bağlanmış işletmelerde ve 90 günlük Üretici Pilot Uygulaması kapsamındaki işletmelerde süre sonunda ücretli pakete geçilmese dahi vitrin cezai biçimde silinmez, işletmenin tercihiyle ücretsiz temel vitrin katmanı sınırına (10 ürün kartı) çekilerek açık kalmaya devam eder veya işletme talebiyle kapatılır. Vergi ve ticaret mevzuatı gereği saklanması zorunlu olan faturalandırma ve muhasebe kayıtları, ilgili yasal süreler boyunca saklanmaya devam eder."
    },
    {
      "title": "E-posta ile Talep",
      "body": "Uygulamaya erişemiyorsanız destek@vixrex.com adresine talebinizi iletebilirsiniz. Kimliğinizin doğrulanmasının ardından talep en geç 30 gün içinde sonuçlandırılır."
    }
  ]$json$::jsonb,
  encode(sha256('data-deletion-2026-12-10'::bytea), 'hex'),
  true,
  NOW()
)
ON CONFLICT (document_type, version) DO NOTHING;

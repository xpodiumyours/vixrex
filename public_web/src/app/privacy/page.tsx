import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Gizlilik Politikası | Vixrex',
  description: 'Vixrex gizlilik politikası ve KVKK aydınlatma metni.',
};

export default function PrivacyPage() {
  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '24px 20px 48px', color: '#EDEDED' }}>
      <nav aria-label="Üst gezinme" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingBottom: 16, marginBottom: 24, borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
        <Link href="/" style={{ color: '#FFFFFF', fontWeight: 800, textDecoration: 'none', fontSize: 18 }}>Vixrex</Link>
        <div style={{ display: 'flex', gap: 16, fontSize: 14 }}>
          <Link href="/kesfet" style={{ color: '#93C5FD', textDecoration: 'none', fontWeight: 600 }}>Keşfet</Link>
          <Link href="/iletisim" style={{ color: '#93C5FD', textDecoration: 'none', fontWeight: 600 }}>İletişim</Link>
        </div>
      </nav>
      <h1>Gizlilik Politikası</h1>
      <p>Son güncelleme: 10 Aralık 2026</p>

      <h2>1. Veri Sorumlusu</h2>
      <p>
        <strong>Veri sorumlusu:</strong> Furkan Aksakal (Aksakal Ticaret)<br />
        Vixrex dijital vitrin ve yazılım hizmeti bu gerçek kişi işletmesi tarafından sunulmaktadır.<br />
        Adres: Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 Ümraniye/İstanbul<br />
        E-posta: <a href="mailto:destek@vixrex.com">destek@vixrex.com</a><br />
        Telefon: <a href="tel:+905421802573">0542 180 25 73</a>
      </p>
      <p>
        <strong>Veri Sorumlusu / Veri İşleyen Rol Ayrımı:</strong> Vixrex kullanan işletmelerin kendi vitrinleri, randevu formları veya WhatsApp yönlendirmeleri üzerinden topladığı son müşteri verileri (müşteri adı, telefonu, randevu notları vb.) bakımından veri sorumlusu ilgili işletmedir; Aksakal Ticaret yalnızca teknik altyapı sağlayan veri işleyen konumundadır. İşletmelerin kendi müşterilerine karşı 6698 sayılı KVKK kapsamındaki aydınlatma ve açık rıza yükümlülüklerini yerine getirmemesinden doğacak her türlü hukuki ve idari sorumluluk ilgili işletmeye aittir.
      </p>

      <h2>2. Toplanan Veriler</h2>
      <ul>
        <li><strong>Hesap ve oturum bilgileri (Google OAuth ve misafir oturumu):</strong> Kalıcı hesaplarda şifresiz Google girişiyle (<code>openid</code>, <code>email</code>, <code>profile</code> kapsamları) alınan ad-soyad, e-posta adresi, profil fotoğrafı ve hesap kimliği; ücretsiz vitrin denemesinde anonim/misafir oturum kimliği işlenir (Vixrex parola saklamaz).</li>
        <li><strong>İşletme bilgileri:</strong> Ad, adres, telefon, sosyal medya linkleri, ürünler, fotoğraflar</li>
        <li><strong>Fatura, sevk irsaliyesi ve vitrin düzenleme verileri:</strong> İşletmenin yüklediği fatura veya fiyatsız sevk irsaliyesi görselleri/PDF belgeleri yalnızca ürün satırlarını ayrıştırmak için geçici olarak işlenir. Belgedeki toptan alış fiyatı, özel iskonto, VKN/TCKN, IBAN ve ETTN bilgileri vitrine yansıtılmaz. Ürün kartları onaylandığında veya işlem sonlandırıldığında ham fatura/irsaliye görüntüsü arşivlenmeksizin kalıcı olarak silinir.</li>
        <li><strong>Randevu verileri:</strong> Müşteri adı, telefonu, notları, randevu saati</li>
        <li><strong>Kullanım verileri:</strong> cihaz/tarayıcı bilgisi ve görüntülenme kayıtları. Web vitrin ölçümünde IP adresi ham olarak saklanmaz; kötüye kullanım kontrolü için tek yönlü teknik özet (hash) üretilir.</li>
        <li><strong>Vitrin etkileşim verileri:</strong> ürün görüntüleme, beğeni, yorum, sepete ekleme ve WhatsApp sipariş geçişi. İşletme sahibine ham ziyaretçi kimliği gösterilmez.</li>
        <li><strong>Sepet verisi:</strong> ürün, varyant ve adet bilgisi sipariş WhatsApp&apos;a aktarılana kadar tarayıcınızda yerel olarak tutulabilir.</li>
      </ul>

      <h2>Mobil Uygulama İzinleri ve Veri Paylaşımı</h2>
      <ul>
        <li><strong>Kamera ve Fotoğraf İzni (Mobil Uygulama — CAMERA):</strong> Ürün, fatura veya sevk irsaliyesi fotoğrafı çekerek katalog/vitrin oluşturmak için yalnızca kullanıcının açık izniyle kullanılır; zorunlu değildir.</li>
        <li><strong>Konum İzni ve Ters Coğrafi Kodlama (Mobil Uygulama — ACCESS_FINE_LOCATION / ACCESS_COARSE_LOCATION):</strong> İşletme adresini hızlı doldurmak için yalnızca kullanıcı isteğiyle alınır; koordinatlar adres çözümlemesi amacıyla OpenStreetMap Nominatim servisine iletilir, arka planda konum takibi yapılmaz.</li>
        <li><strong>Görsel Depolama ve CDN (Cloudflare R2):</strong> Yüklenen vitrin ve ürün görselleri Cloudflare R2 (cdn.vixrex.com) ve Supabase altyapısında barındırılır; ham fatura ve sevk irsaliyesi belgeleri ise CDN veya kalıcı dosya arşivinde tutulmaz.</li>
      </ul>

      <h2>3. Verilerin Kullanım Amacı</h2>
      <ul>
        <li>Google girişiyle alınan kullanıcı verilerinin yalnızca kimlik doğrulama, oturum açma ve Vixrex hesabı oluşturma/yönetme amacıyla kullanılması</li>
        <li>Hizmetin sağlanması ve işletilmesi</li>
        <li>İşletmenin yüklediği fatura veya fiyatsız sevk irsaliyesi görsellerinden yalnızca ürün satırlarının ayrıştırılması, ürün kartı taslaklarının hazırlanması ve resmî katalog eşleştirmesi (toptan alış fiyatı, iskonto, VKN ve ETTN bilgileri vitrine yansıtılmaksızın)</li>
        <li>Randevu yönetimi ve müşteri iletişimi</li>
        <li>SEO ve arama motoru görünürlüğü</li>
        <li>Vitrin sahibine toplulaştırılmış performans ölçümleri sunulması</li>
        <li>Yasal yükümlülüklerin yerine getirilmesi</li>
      </ul>

      <h2>4. Verilerin Paylaşılması</h2>
      <p>
        Verileriniz, hizmeti çalıştırmak için kullandığımız aşağıdaki hizmet
        sağlayıcılarla ve yasal zorunluluk hâlinde yetkili mercilerle
        paylaşılır. Bunların dışında, verileriniz satılmaz veya pazarlama
        amacıyla üçüncü taraflara aktarılmaz.
      </p>
      <ul>
        <li><strong>Supabase:</strong> veritabanı, kimlik doğrulama ve dosya depolama altyapısı.</li>
        <li><strong>Vercel:</strong> web sitemizi barındıran sunucu sağlayıcısı.</li>
        <li><strong>Google Gemini API:</strong> İşletmenin başlattığı fatura/irsaliye satır ayrıştırma, ürün kartı oluşturma ve vitrin yönetim mesajlarından alan çıkarma işlemlerinde (Google OAuth kimlik bilgileri ve vitrine yansıtılmayan ticari sır alanları korunarak) kullanılır; ürün doğrulama amacıyla Google Arama temellendirme araçları çalıştırılabilir ve ürün kartları onaylandığında veya işlem sonlandırıldığında uzak işleme kaydı ile ham belge görüntüsü kalıcı olarak silinir.</li>
        <li><strong>Google Analytics:</strong> yalnızca çerez onayı verdiyseniz, kullanım istatistikleri için (IP adresi anonimleştirilir).</li>
        <li><strong>Google reCAPTCHA:</strong> otomatik/kötüye kullanım (bot) girişlerini engellemek için.</li>
        <li><strong>Cloudflare Turnstile:</strong> bazı formlarda (ör. içerik bildirimi) bot koruması için.</li>
        <li><strong>Cloudflare R2:</strong> yüklenen vitrin ve ürün görsellerinin CDN barındırma altyapısı.</li>
        <li><strong>OpenStreetMap Nominatim:</strong> kullanıcı isteğiyle alınan koordinatların adres çözümlemesi için.</li>
        <li><strong>Sentry:</strong> uygulama hatalarını tespit edip düzeltebilmemiz için hata/performans kaydı.</li>
        <li><strong>Meta / Instagram:</strong> yalnızca Instagram hesabınızı Vixrex&apos;e bağlarsanız, ürün fotoğraflarınızı içe aktarmak için.</li>
        <li><strong>PayTR:</strong> premium abonelik ödemesi alıyorsanız, ödeme işlemini gerçekleştiren ödeme kuruluşu.</li>
        <li><strong>Google Play:</strong> Android uygulaması içinden abonelik veya dijital paket satın alınması hâlinde ödeme ve abonelik yönetimi Google Play faturalandırma altyapısı üzerinden yürütülür.</li>
        <li><strong>OneSignal:</strong> abonelik/randevu hatırlatma bildirimleri gönderebilmemiz için.</li>
      </ul>
      <p>
        Bu sağlayıcıların bir kısmı (ör. Google, Sentry, Cloudflare)
        yurt dışında veri işleyebilir. Kişisel verilerin yurt dışına aktarımında
        6698 sayılı KVKK&apos;nın 9. maddesindeki şartlar esas alınır.
      </p>

      <h2>5. Veri Saklama ve İmha Koşulları</h2>
      <ul>
        <li><strong>Ham fatura ve sevk irsaliyesi görselleri (Arşivsiz İmha):</strong> Fatura ve sevk irsaliyesi görselleri yalnızca ürün satırlarını ayrıştırmak için işlenir; toptan alış fiyatı, iskonto, VKN ve ETTN bilgileri vitrine yansıtılmaz. Ürün kartları onaylandığında veya işlem iptal edilerek sonlandırıldığında ham fatura/irsaliye görüntüsü arşivlenmeksizin kalıcı olarak silinir.</li>
        <li><strong>14 günlük geçici misafir deneme vitrinleri:</strong> Hesaba bağlanmamış geçici misafir deneme vitrinleri 14 gün sonunda otomatik olarak temizlenir.</li>
        <li><strong>Google hesabına bağlı işletmeler ve 90 günlük Üretici Pilot Uygulaması:</strong> Google hesabına bağlanmış işletmelerde ve 90 günlük Üretici Pilot Uygulaması kapsamındaki işletmelerde, süre sonunda ücretli pakete geçilmese dahi vitrin cezai biçimde silinmez; işletmenin tercihiyle ücretsiz temel vitrin katmanı sınırına (10 ürün kartı) çekilerek açık kalmaya devam eder veya işletme talebiyle kapatılır.</li>
        <li><strong>Yasal saklama süreleri:</strong> İşlem güvenliği ve erişim logları 12 ay, vergi ve faturalandırma mevzuatı kapsamındaki finansal kayıtlar 5 yıl, Türk Ticaret Kanunu kapsamındaki ticari defter ve belgeler 10 yıl süreyle saklanır.</li>
      </ul>
      <p>
        Hesap, vitrin ve diğer kişisel veriler için yürürlükteki ayrıntılı açıklamalar adına <Link href="/legal/privacy">KVKK Aydınlatma Metni</Link> ve <Link href="/legal/terms">Kullanım Şartları</Link> sayfalarını inceleyebilirsiniz.
      </p>
      <p>
        Hesabınızı ve verilerinizi silmek için uygulama içindeki Hesap ve Veri Yönetimi ekranını kullanabilir,
        {" "}<Link href="/legal/data-deletion">Veri Silme Talebi</Link> sayfasındaki adımları izleyebilir veya{" "}
        <a href="mailto:destek@vixrex.com">destek@vixrex.com</a> adresine e-posta gönderebilirsiniz.
        Kimlik doğrulamasının ardından veri silme talepleri en geç 30 gün içinde sonuçlandırılır.
      </p>

      <h2>6. Haklarınız (KVKK)</h2>
      <ul>
        <li>Verilerinize erişim talep etme</li>
        <li>Verilerinizi düzeltme talep etme</li>
        <li>Verilerinizi silme talep etme</li>
        <li>Veri işlenmesine itiraz etme</li>
        <li>Kişisel verilerinizin işlenip işlenmediğini öğrenme ve işlenmişse buna ilişkin bilgi talep etme</li>
        <li>Kişisel verilerinizin işlenme amacını ve bunların amacına uygun kullanılıp kullanılmadığını öğrenme</li>
        <li>Yurt içinde veya yurt dışında kişisel verilerinizin aktarıldığı üçüncü kişileri bilme</li>
        <li>Kişisel verilerinizin eksik veya yanlış işlenmiş olması hâlinde bunların düzeltilmesini isteme ve bu kapsamda yapılan işlemin üçüncü kişilere bildirilmesini isteme</li>
        <li>6698 sayılı KVKK ve ilgili diğer kanun hükümlerine uygun olarak işlenmiş olmasına rağmen, işlenmesini gerektiren sebeplerin ortadan kalkması hâlinde kişisel verilerinizin silinmesini veya yok edilmesini isteme ve bu kapsamda yapılan işlemin verilerin aktarıldığı üçüncü kişilere bildirilmesini isteme</li>
        <li>İşlenen verilerin münhasıran otomatik sistemler vasıtasıyla analiz edilmesi suretiyle aleyhinize bir sonucun ortaya çıkmasına itiraz etme</li>
        <li>Kişisel verilerinizin kanuna aykırı olarak işlenmesi sebebiyle zarara uğramanız hâlinde zararın giderilmesini talep etme</li>
        <li>Başvurunuzun reddedilmesi, verilen cevabın yetersiz bulunması veya süresinde başvuruya cevap verilmemesi hâllerinde Kişisel Verileri Koruma Kurulu&apos;na şikâyette bulunma</li>
      </ul>

      <h2>7. İletişim</h2>
      <p>
        Gizlilikle ilgili sorularınız için: <a href="mailto:destek@vixrex.com">destek@vixrex.com</a>.
        KVKK başvuru yöntemleri için <a href="/iletisim">İletişim</a> sayfasını inceleyebilirsiniz.
      </p>

      <h2>English Summary (for Google OAuth &amp; Play Store)</h2>
      <p>
        <strong>Data Controller:</strong> Furkan Aksakal — Aksakal Ticaret, Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 Ümraniye/İstanbul, Türkiye. Contact: destek@vixrex.com.
      </p>
      <ul>
        <li><strong>OAuth scopes used:</strong> openid, email, profile (Limited Use — used only for authentication, account creation and management; not sold, not used for ads/AI training). Vixrex&apos;s use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.</li>
        <li><strong>Invoice &amp; waybill destruction:</strong> Raw invoice/waybill images are processed solely to parse product rows; wholesale prices, discounts, tax IDs (VKN), and ETTN are never exposed on the public storefront, and raw document images are permanently deleted without archiving once product cards are approved or the job is cancelled.</li>
        <li><strong>14-day guest trial &amp; 90-day pilot retention:</strong> Unlinked temporary guest trial storefronts are automatically cleaned up after 14 days. Google-linked business storefronts and 90-day Producer Pilot storefronts are not punitively deleted at expiry; they remain active on the free basic tier (up to 10 product cards) or close upon business request.</li>
        <li><strong>Mobile permissions:</strong> Camera (optional, for document/product photo), Location (optional, store address autofill via OpenStreetMap Nominatim), Notifications (optional, via OneSignal).</li>
        <li><strong>Account deletion:</strong> in-app Account &amp; Data Management screen or https://vixrex.com/legal/data-deletion; e-mail destek@vixrex.com. Requests fulfilled within 30 days.</li>
        <li><strong>Privacy policy:</strong> https://vixrex.com/privacy — Data deletion: https://vixrex.com/legal/data-deletion.</li>
      </ul>

      <h2>8. Google OAuth Kullanıcı Verileri ve Sınırlı Kullanım (Limited Use)</h2>
      <ul>
        <li><strong>Alınan veriler:</strong> Google ile oturum açma sırasında yalnızca <code>openid</code>, <code>email</code> ve <code>profile</code> kapsamları aracılığıyla ad-soyad, e-posta adresi, profil fotoğrafı ve hesap kimliği alınır.</li>
        <li><strong>Kullanım amacı:</strong> Alınan Google verileri yalnızca kimlik doğrulama, oturum açma ve Vixrex hesabı oluşturma/yönetme amaçlarıyla kullanılır.</li>
        <li><strong>Reklam ve satış yasağı (Limited Use):</strong> Google kullanıcı verileri reklam, kişiselleştirilmiş pazarlama, veri simsarlığı veya üçüncü taraflara satış amacıyla kullanılmaz ve aktarılmaz. Google verilerinin kullanımı Google API Hizmetleri Kullanıcı Verileri Politikası (<em>Limited Use</em>) ilkelerine tabidir.</li>
        <li><strong>Yapay Zekâ (AI/ML) Eğitim Yasağı:</strong> Google girişiyle alınan kullanıcı verileri (ad-soyad, e-posta adresi, profil fotoğrafı ve oturum bilgileri) hiçbir genel yapay zekâ veya makine öğrenmesi (AI/ML) modelini eğitmek ya da iyileştirmek için kullanılmaz ve yapay zekâ sağlayıcılarına aktarılmaz.</li>
      </ul>

      <h2>9. Veri Güvenliği</h2>
      <p>
        Tüm veri aktarımları aktarım sırasında <strong>HTTPS/TLS</strong> şifrelemesi ile korunur.
        Kullanıcı ve işletme verilerine erişim; sunucu tarafı erişim kontrolü ve veritabanında satır düzeyinde güvenlik (<strong>RLS — Row Level Security</strong>) politikaları ile sınırlandırılır.
      </p>
    </main>
  );
}

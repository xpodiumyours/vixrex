import type { Metadata } from 'next';
import Link from 'next/link';
import { RESMI_KUNYE, resmiKayitOzeti, ticariSicilSatiri } from '@/lib/resmiKunye';

export const metadata: Metadata = {
  title: 'Gizlilik Politikası ve KVKK Aydınlatma Metni | Vixrex',
  description: 'Vixrex gizlilik politikası ve 6698 sayılı KVKK aydınlatma metni.',
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '24px 20px 48px', color: '#EDEDED' }}>
      <nav aria-label="Üst gezinme" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingBottom: 16, marginBottom: 24, borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
        <Link href="/" style={{ color: '#FFFFFF', fontWeight: 800, textDecoration: 'none', fontSize: 18 }}>Vixrex</Link>
        <div style={{ display: 'flex', gap: 16, fontSize: 14 }}>
          <Link href="/kesfet" style={{ color: '#93C5FD', textDecoration: 'none', fontWeight: 600 }}>Keşfet</Link>
          <Link href="/islem-rehberi" style={{ color: '#93C5FD', textDecoration: 'none', fontWeight: 600 }}>İşlem Rehberi</Link>
          <Link href="/cerez-politikasi" style={{ color: '#93C5FD', textDecoration: 'none', fontWeight: 600 }}>Çerez Politikası</Link>
          <Link href="/iletisim" style={{ color: '#93C5FD', textDecoration: 'none', fontWeight: 600 }}>İletişim</Link>
        </div>
      </nav>
      <h1>Gizlilik Politikası ve KVKK Aydınlatma Metni</h1>
      <p>Son güncelleme: 24 Aralık 2026</p>

      <h2>1. Veri Sorumlusu</h2>
      <p>
        <strong>Veri sorumlusu:</strong> {RESMI_KUNYE.ticaretUnvani}<br />
        Vixrex dijital vitrin yazılım hizmeti (B2B SaaS platformu; pazaryeri, aracı hizmet sağlayıcı veya perakende satıcı değildir · {resmiKayitOzeti()}) bu işletme tarafından sunulmaktadır.<br />
        Esnaf Sicili ve Meslek Odası: {ticariSicilSatiri()}<br />
        Adres: {RESMI_KUNYE.adres}<br />
        Vergi Dairesi ve Vergi No: {RESMI_KUNYE.vergiDairesiVeNo}<br />
        E-posta: <a href="mailto:destek@vixrex.com">{RESMI_KUNYE.eposta}</a><br />
        Telefon: <a href="tel:+905421802573">{RESMI_KUNYE.telefon}</a>
      </p>
      <p>
        <strong>Veri Sorumlusu / Veri İşleyen Rol Ayrımı:</strong> Vixrex kullanan işletmelerin kendi vitrinleri, Rafta Ayırt ürün ayırma formları veya WhatsApp yönlendirmeleri üzerinden topladığı son müşteri verileri (müşteri adı, telefonu ve ayırtma notları) bakımından veri sorumlusu ilgili vitrin işletmesidir; Aksakal Ticaret yalnızca teknik barındırma ve iletim altyapısı sağlayan veri işleyen konumundadır. Müşteri adları herkese açık vitrin sayfalarında yayınlanmaz.
      </p>

      <h2>2. Toplanan Veriler</h2>
      <ul>
        <li><strong>Hesap ve oturum bilgileri (Google OAuth ve misafir oturumu):</strong> Kalıcı hesaplarda şifresiz Google girişiyle (<code>openid</code>, <code>email</code>, <code>profile</code> kapsamları) alınan ad-soyad, e-posta adresi, profil fotoğrafı ve hesap kimliği; ücretsiz vitrin denemesinde cihaz bazlı anonim/misafir oturum kimliği işlenir (Vixrex kullanıcı parolası saklamaz).</li>
        <li><strong>İşletme bilgileri:</strong> İşletme adı, açık adres, il/ilçe, telefon, WhatsApp numarası, çalışma saatleri, sosyal medya bağlantıları, ürün katalogları ve görseller.</li>
        <li><strong>Fatura, vitrin düzenleme ve yapay zekâ işleme verileri:</strong> İşletmenin kendi isteğiyle yüklediği fatura fotoğrafı/PDF, tedarikçi ve belge satırları (alış fiyatı, VKN, iskonto ve ETTN tüketici vitrininde yayınlanmaz), vitrin yönetim sohbetinde yazdığı alan düzenleme mesajları, üretilen ürün kartı taslakları ve işlem kullanım kayıtları.</li>
        <li><strong>Katalog görseli kaynak kaydı:</strong> Üreticilerin herkese açık resmî katalog sayfalarından aktarılan ürün görsellerinde, telif ve hak sahipliği doğrulaması amacıyla yalnızca görselin alındığı açık kaynak sayfa adresi, alan adı ve kayıt zamanı sistem kaydı olarak tutulur; işletmenin tedarikçi, alış faturası ve ticari sır niteliğindeki bilgileri hiçbir şekilde kamuya açıklanmaz.</li>
        <li><strong>Rafta ayırtma verileri:</strong> Müşteri adı, telefonu, isteğe bağlı notu ve ayırtma zamanı (yalnızca ilgili işletmeye ve takip bağlantısına sahip müşteriye gösterilir; herkese açık vitrinde isim yayınlanmaz).</li>
        <li><strong>Kullanım ve güvenlik verileri:</strong> Cihaz/tarayıcı bilgisi, oturum güvenliği ve görüntülenme kayıtları. Web vitrin ölçümünde IP adresi ham olarak saklanmaz; kötüye kullanım kontrolü için tek yönlü teknik özet (hash) üretilir.</li>
        <li><strong>Çerez ve yerel depolama verileri:</strong> Oturum, çerez tercihi, rafta ayırtma listesi, ayırtma takip bağlantısı ve yalnızca açık rıza verilmesi hâlinde analitik/bildirim kayıtları. Tek tek tüm çerezlerin adı, amacı ve süresi <Link href="/cerez-politikasi">Çerez Politikası</Link> sayfasında listelenmiştir.</li>
      </ul>

      <h2>Mobil Uygulama ve Tarayıcı İzinleri</h2>
      <ul>
        <li><strong>Kamera ve Fotoğraf İzni (Mobil Uygulama — CAMERA):</strong> Ürün veya fatura fotoğrafı çekerek katalog/vitrin oluşturmak için yalnızca kullanıcının açık isteğiyle kullanılır; zorunlu değildir.</li>
        <li><strong>Konum İzni ve Ters Coğrafi Kodlama (Web ve Mobil — ACCESS_FINE_LOCATION / ACCESS_COARSE_LOCATION):</strong> Yalnızca kullanıcı Konumumu Al veya Yakınımdakiler düğmesine bastığında anlık olarak alınır; adres doldurma işleminde koordinatlar OpenStreetMap Nominatim harita servisine, yakın vitrin sıralamasında ise Vixrex yakınlık sorgusuna tek seferlik iletilir, arka planda sürekli konum takibi yapılmaz.</li>
        <li><strong>Görsel Depolama ve CDN (Cloudflare R2):</strong> Yüklenen vitrin ve ürün görselleri Cloudflare R2 (cdn.vixrex.com) ve Supabase altyapısında barındırılır.</li>
      </ul>

      <h2>3. Verilerin Kullanım Amacı ve Hukuki Sebepleri</h2>
      <ul>
        <li>Google girişiyle alınan kullanıcı verilerinin yalnızca kimlik doğrulama, oturum açma ve Vixrex hesabı oluşturma/yönetme amacıyla kullanılması (KVKK m. 5/2-c)</li>
        <li>Dijital vitrin yazılım hizmetinin kurulması ve işletmenin kendi vitrin bilgilerinin yayınlanması (KVKK m. 5/2-c sözleşmenin ifası ve m. 5/2-d ilgili kişinin kendisi tarafından alenileştirilmesi)</li>
        <li>İşletmenin yüklediği faturalardan yapay zekâ destekli ürün kartı taslakları oluşturulması ve doğrulanması (KVKK m. 5/2-c)</li>
        <li>Mağazada yerinde incelemek üzere rafta ayırtma taleplerinin ilgili işletmeye iletilmesi (ayırma süresi ve teslim zamanı işletme ile tüketici arasında doğrudan iletişimle netleştirilir) (KVKK m. 5/2-c)</li>
        <li>Bilgi güvenliği, bot/spam önleme ve toplulaştırılmış vitrin performans ölçümü (KVKK m. 5/2-f meşru menfaat)</li>
        <li>Vergi, muhasebe ve resmi makam yükümlülüklerinin yerine getirilmesi (KVKK m. 5/2-a ve 5/2-ç)</li>
        <li>Yalnızca ayrıca tercih edilmesi hâlinde analitik çerez ölçümü, tarayıcı bildirimleri ve kampanya/yenilik duyurularının gönderilmesi (KVKK m. 5/1 açık rıza — hizmet şartına bağlanmaz)</li>
      </ul>

      <h2>4. Verilerin Paylaşılması ve Yurt Dışına Aktarım (KVKK Madde 9)</h2>
      <p>
        Verileriniz, hizmeti çalıştırmak için kullandığımız aşağıdaki altyapı
        sağlayıcılarıyla ve yasal zorunluluk hâlinde yetkili kamu mercileriyle
        paylaşılır. Verileriniz üçüncü taraflara satılmaz.
      </p>
      <ul>
        <li><strong>Supabase:</strong> veritabanı, kimlik doğrulama ve dosya depolama altyapısı.</li>
        <li><strong>Vercel:</strong> web uygulamasını barındıran sunucu sağlayıcısı.</li>
        <li><strong>Google Gemini API:</strong> yalnızca işletmenin başlattığı fatura okuma, belge analizi, ürün kartı oluşturma ve vitrin alan çıkarma işlemlerinde (Google OAuth kimlik bilgileri ve ticari sır alanları tüketici vitrininden hariç tutularak) belge ve ürün bilgileri işlenir; ürün doğrulama amacıyla Google Arama temellendirme araçları kullanılabilir. Arka plan fatura okuma kaydı işlem tamamlandığında veya zaman aşımında Google sunucularından silme komutuyla kaldırılır; olası bağlantı kesintilerinde, Google Gemini API ücretli katmanı (Paid Tier) üzerinden yürütülen işlemlerde Google&apos;ın yürürlükteki veri saklama politikası uyarınca model eğitimi amacıyla kullanılmaksızın en fazla 55 gün tutulur ve süre sonunda imha edilir.</li>
        <li><strong>Google Analytics:</strong> yalnızca Analitik çerez onayı verdiyseniz kullanım istatistikleri için (IP adresi anonimleştirilir).</li>
        <li><strong>Google reCAPTCHA ve Cloudflare Turnstile:</strong> formlarda otomatik bot ve kötüye kullanım girişlerini engellemek için.</li>
        <li><strong>Cloudflare R2:</strong> yüklenen vitrin ve ürün görsellerinin CDN barındırma altyapısı.</li>
        <li><strong>OpenStreetMap Nominatim:</strong> yalnızca kullanıcı isteğiyle alınan anlık koordinatların açık adrese çevrilmesi için.</li>
        <li><strong>Sentry:</strong> uygulama hatalarını tespit edip düzeltebilmemiz için hata/performans kaydı.</li>
        <li><strong>Meta / Instagram:</strong> yalnızca Instagram hesabınızı Vixrex&apos;e bağlarsanız ürün fotoğraflarınızı içe aktarmak için.</li>
        <li><strong>PayTR ve Google Play:</strong> ücretli abonelik satın alınması hâlinde ödeme ve faturalandırma işlemini yürüten kuruluşlar.</li>
        <li><strong>OneSignal:</strong> yalnızca Pazarlama ve Bildirim rızası ile tarayıcı/cihaz bildirim izni verdiğinizde bildirim iletmek için (yalnızca Analitik izni verildiğinde çalışmaz).</li>
      </ul>
      <p>
        Bu altyapı sağlayıcılarının bir kısmı (ör. Google, Supabase, Vercel, Cloudflare, Sentry, OneSignal) yurt dışında bulunan sunucularda veri işleyebilir. 1 Eylül 2024 sonrası yürürlükteki güncel 6698 sayılı KVKK Madde 9 uyarınca sürekli bulut altyapı sağlayıcılarına yapılan yurt dışı veri aktarımları KVKK m. 9/4-c kapsamında Kurul tarafından ilan edilen Standart Sözleşme güvencesiyle (imzalanmasından itibaren 5 iş günü içinde Kişisel Verileri Koruma Kurumu&apos;na bildirim yükümlülüğü çerçevesinde), düzenli olmayan arızi ve isteğe bağlı işlemlerde ise KVKK m. 9/6-a kapsamında ön bilgilendirmeye dayalı açık rızanızla yürütülür.
      </p>

      <h2>5. Veri Saklama Süreleri ve Silme</h2>
      <p>
        Yayına alınan vitrinler 14 günlük ücretsiz tanışma süresi sonunda silinmez ve 10 ürünlük Temel Dijital Kartvizit katmanında korunur; yalnızca hiç yayına alınmamış kiralık taslak denemeler <strong>14 gün</strong>, bilgi güvenliği ve erişim log kayıtları ile 5651 sayılı Kanun m. 5/3 (7590 sayılı Kanun değişikliğiyle Siber Güvenlik Başkanlığı denetiminde kaynak ve hedef port bilgisi dâhil) kapsamındaki yer sağlayıcı trafik bilgileri 1 yıldan az ve 2 yıldan fazla olmamak üzere <strong>24 ay</strong> (bütünlüğü korunarak), vergi ve faturalandırma mevzuatı kapsamındaki finansal kayıtlar <strong>5 yıl</strong>, Türk Ticaret Kanunu kapsamındaki ticari defter ve belgeler <strong>10 yıl</strong> süreyle saklanır; saklama süresi dolan veriler silinir, yok edilir veya anonim hâle getirilir. Yürürlükteki vitrin yayınlama metni için <Link href="/legal/privacy">KVKK Aydınlatma Metni</Link> sayfasını da görüntüleyebilirsiniz.
      </p>
      <p>
        Hesabınızı ve verilerinizi silmek için uygulama içindeki Hesap ve Veri Yönetimi ekranını kullanabilir,{" "}
        <Link href="/legal/data-deletion">Veri Silme Talebi</Link> sayfasındaki adımları izleyebilir veya{" "}
        <a href="mailto:destek@vixrex.com">destek@vixrex.com</a> adresine e-posta gönderebilirsiniz.
        Kimlik doğrulamasının ardından veri silme talepleri en geç 30 gün içinde sonuçlandırılır.
      </p>

      <h2>6. Haklarınız (KVKK Madde 11) ve Başvuru Kanalları</h2>
      <ul>
        <li>Kişisel verilerinizin işlenip işlenmediğini öğrenme ve işlenmişse buna ilişkin bilgi talep etme</li>
        <li>Kişisel verilerinizin işlenme amacını ve bunların amacına uygun kullanılıp kullanılmadığını öğrenme</li>
        <li>Yurt içinde veya yurt dışında kişisel verilerinizin aktarıldığı üçüncü kişileri bilme</li>
        <li>Kişisel verilerinizin eksik veya yanlış işlenmiş olması hâlinde bunların düzeltilmesini isteme ve bu kapsamda yapılan işlemin üçüncü kişilere bildirilmesini isteme</li>
        <li>6698 sayılı KVKK ve ilgili diğer kanun hükümlerine uygun olarak işlenmiş olmasına rağmen, işlenmesini gerektiren sebeplerin ortadan kalkması hâlinde kişisel verilerinizin silinmesini veya yok edilmesini isteme ve bu kapsamda yapılan işlemin verilerin aktarıldığı üçüncü kişilere bildirilmesini isteme</li>
        <li>İşlenen verilerin münhasıran otomatik sistemler vasıtasıyla analiz edilmesi suretiyle aleyhinize bir sonucun ortaya çıkmasına itiraz etme</li>
        <li>Kişisel verilerinizin kanuna aykırı olarak işlenmesi sebebiyle zarara uğramanız hâlinde zararın giderilmesini talep etme</li>
        <li>Başvurunuzun reddedilmesi, verilen cevabın yetersiz bulunması veya süresinde başvuruya cevap verilmemesi hâllerinde Kişisel Verileri Koruma Kurulu&apos;na şikâyette bulunma</li>
      </ul>
      <p>
        <strong>Başvuru Yöntemleri:</strong> Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ uyarınca taleplerinizi; (1) <Link href="/kvkk-basvuru-formu">KVKK İlgili Kişi Başvuru Formu</Link>&apos;nu doldurarak <strong>Esenevler Mah. Lokman Hekim Cad. Yusuf Bet Apt. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul</strong> adresine yazılı olarak, (2) sistemimizde kayıtlı e-posta adresinizden <a href="mailto:destek@vixrex.com">destek@vixrex.com</a> adresine e-posta göndererek veya mevzuatta öngörülen diğer güvenli elektronik imza/mobil imza/KEP kanallarıyla iletebilirsiniz. Başvurular en geç <strong>30 gün</strong> içinde ücretsiz olarak yanıtlanır.
      </p>

      <h2>7. İletişim</h2>
      <p>
        Gizlilik ve kişisel verilerle ilgili her türlü sorunuz için: <a href="mailto:destek@vixrex.com">destek@vixrex.com</a> ·{" "}
        <Link href="/kvkk-basvuru-formu">KVKK Başvuru Formu</Link> ·{" "}
        <Link href="/cerez-politikasi">Çerez Politikası</Link> ·{" "}
        <Link href="/iletisim">İletişim</Link>.
      </p>

      <h2>English Summary (for Google OAuth &amp; Play Store)</h2>
      <p>
        <strong>Data Controller:</strong> Furkan Aksakal — Aksakal Ticaret, Esenevler Mah. Lokman Hekim Cad. Yusuf Bet Apt. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul, Türkiye. Contact: destek@vixrex.com.
      </p>
      <ul>
        <li><strong>OAuth scopes used:</strong> openid, email, profile (Limited Use — used only for authentication, account creation and management; not sold, not used for ads/AI training). Vixrex&apos;s use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.</li>
        <li><strong>Mobile permissions:</strong> Camera (optional, for OCR/product photo), Location (optional, foreground store address autofill via OpenStreetMap Nominatim), Notifications (optional, via OneSignal upon separate explicit consent).</li>
        <li><strong>Account deletion:</strong> in-app Account &amp; Data Management screen or https://vixrex.com/legal/data-deletion; e-mail destek@vixrex.com. Requests fulfilled within 30 days.</li>
        <li><strong>Privacy policy:</strong> https://vixrex.com/privacy — Cookie policy: https://vixrex.com/cerez-politikasi — Data deletion: https://vixrex.com/legal/data-deletion.</li>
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

# Vixrex — Google Play Store canlı üretim ve yayın rehberi

Tarih: 9 Aralık 2026 · Paket: `com.vixrex.app` · Canlı Üretim Durumu: **`1.0.1` (`versionCode: 10025`)** — Play Console **`production`** kanalında `completed` olarak yayında.

Bu dosya Play Console üretim kaydındaki doğrulanmış yapılandırmayı, mağaza metinlerini ve otomatik sürüm dağıtım akışını içerir. İçinde sahte imza parmak izi, sahte hesap bilgisi veya yer tutucu görsel yoktur.

## 1) Android izinleri → Data Safety eşlemesi

Kaynak: `android/app/src/main/AndroidManifest.xml`

| İzin | Uygulamadaki gerçek iş | Data Safety etkisi |
|---|---|---|
| `CAMERA` | Fotoğraftan/faturadan ürün çıkarma. Fotoğraf mobil cihazdan `/api/fatura-oku` sunucu ucuna iletilir; işlem (doğrudan resmî Google Gemini `@google/genai` API) sunucu tarafında yapılır. Ürün eklendiğinde seçilen görsel Cloudflare R2 (`cdn.vixrex.com`) / Supabase depolamaya yüklenir. | **Photos** → "Collected" + "Shared"; amaç: App functionality (fotoğraf sunucu tarafında işlenir) |
| `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` | Vitrin adresini tek tıkla GPS ile doldurma; ters coğrafi kodlama için koordinatlar `https://vixrex.com/api/location/reverse-geocode` sunucu vekiline gönderilir ve sunucu tarafında hız sınırlı/önbellekli olarak OpenStreetMap Nominatim üzerinden çözümlenir. | **Precise location** → "Collected" + "Shared"; amaç: App functionality |
| `POST_NOTIFICATIONS` | OneSignal ile rafta ayırtma ve ürün bildirimleri; kullanıcı açıkça izin verir, ayarlardan kapatabilir. | **Identifiers** (OneSignal player ID) → "Collected" + "Shared"; amaç: App functionality / Notifications |
| `INTERNET` | Supabase, `vixrex.com` (`/api/*` ve konum vekili) ve OneSignal HTTPS çağrıları. | Veri aktarımı **TLS/HTTPS** ile şifrelenir → "Data is encrypted in transit" işaretli |
| `READ/WRITE_EXTERNAL_STORAGE` (`maxSdkVersion=32`) | Eski Android sürümlerinde galeriden görsel ve PDF fatura seçimi. | Ek veri kategorisi açmaz (Photos zaten işaretli) |

Uygulama ayrıca Google ile giriş yapar (Google Sign-In): **Personal info** (ad, e-posta, Google hesap kimliği)
→ "Collected", amaç: App functionality / Account management.

### Data Safety formunda işaretlenecek kutucuklar

- **Data collected:** Personal info (name, email), Photos (camera / uploaded store images),
  Precise location, Identifiers (Google account ID, OneSignal player ID), User content
  (vitrin metinleri, ürün bilgileri).
- **Purposes:** App functionality, Account management, Analytics yok, Advertising yok,
  Developer communications yok (vitrin sahibine yönelik bildirimler uygulama işlevidir).
- **Shared with third parties:** Evet — Supabase (veri ve görsel barındırma),
  Cloudflare R2 (görsel CDN), OpenStreetMap Nominatim (`vixrex.com/api/location/reverse-geocode` sunucu vekili aracılığıyla koordinat → adres),
  OneSignal (push kimliği), Google (giriş ve sunucu tarafı fatura okuma / yerel envanter).
- **Data is encrypted in transit:** Evet.
- **Data can be deleted:** Evet — `https://vixrex.com/legal/data-deletion` (ölçüm: HTTP 200).
- **Data collected in background:** Hayır.
- **Collected but not linked to identity / temporary:** Hayır; veri vitrin/hesap kimliğine bağlıdır.
- **Financial info / Payment info / Contacts / Call logs / SMS / Health / Browsing history:**
  Hayır. Ödeme akışı uygulama dışında, web üzerinde yürür; uygulamada kart veya ödeme verisi alınmaz.
- **Crash logs:** Dağıtım derlemesinde Sentry DSN verilmediği için toplanmaz.

Gizlilik politikası: `https://vixrex.com/privacy` (ölçüm: HTTP 200).

## 2) App Access — Review ekibine verilecek İngilizce test talimatı

Aşağıdaki metin **App access → Sign-in details** alanı için hazırlanmıştır. Köşeli parantez içindeki
yerleri kurucu Play Console üzerinde doldurur; depoya gerçek şifre yazılmaz.

```text
App name: Vixrex
Package: com.vixrex.app
Build under review: 1.0.1 (10025)

1. Open the app. No payment, purchase or subscription is required to test it.
2. On the welcome screen, tap "Start" (or "Hazır Vitrin Seç") and choose any
   ready-made showcase template.
3. You can explore the app without signing in: browse "Keşfet", open a store
   card, and use the assistant chat.
4. To test account features, tap "Sign in with Google" and use this test
   account:
      Email: [test account e-mail]
      Password: [test account password - provide to Google only, not in the repo]
   If Google asks for phone verification, use: [test phone number]
5. After signing in, go to "Vitrinim", edit the business name and WhatsApp
   number, then tap "Publish" to see the web link / QR code.
6. Optional: open the camera/invoice flow and scan a product invoice or PDF, or
   allow location access to fill the store address with one tap. Both permissions
   are optional; the app works if you deny them.
7. Notifications are optional. If prompted, allow them once to see a test
   notification; you can disable them in app settings.

Notes for the reviewer:
- No in-app billing, price promise or external payment link is shown in the app.
- Demo data is sufficient; no production database changes are needed.
- Contact for access problems: [support e-mail / Play Console contact].
```

## 3) Mağaza varlıkları ve doğrulama

Klasör: `android/store-assets/`

- `icon-512x512.png` — 512×512, 32-bit RGBA (alpha), ≤ 1024 KB
- `feature-graphic-1024x500.png` — 1024×500, 24-bit RGB (alfa yok), `#050B1A` zemin + `#147DFF` marka vurgusu
- `screenshot-01..06.png` — 1080×1920, 24-bit RGB (alfa yok), üçüncü taraf marka içermeyen gerçek mobil ekranlar (Karşılama, Vixrex Asistan Sohbetle Kurulum, Faturadan Otomatik Ürün Kartı, Açık Adres ve Rafta Ayırt Vitrini, Vixrex Asistan + Tek Tık Google Haritalar, Hazır Şablon Keşfet)

Doğrulama (depo kökünden):

```bash
python3 tool/play_store_asset_dogrula.py
```

Betik PNG IHDR başlığından genişlik/yükseklik/bit derinliği/renk kanalını okur, dosya
boyutunu kontrol eder ve en az 4 ekran görüntüsü arar. Çıktı "TAMAM" değilse Play Console
yüklemesine geçmeyin.

### 3.1) Play Console Mağaza Girişi Metinleri (Kopyala-Yapıştır)

- **Uygulama Adı (`<= 30` karakter):** `Vixrex: Dijital Esnaf Vitrini` (29 karakter)
- **Kısa Açıklama (`<= 80` karakter):** `Sohbetle dijital vitrin kur, faturadan ürün diz, Google Haritalar ile bağla.` (76 karakter)
- **Tam Açıklama (`<= 4000` karakter):**

```text
Yerel esnaf ve işletmeler için kod veya form karmaşası olmadan çalışan dijital vitrin platformu:

1) Vixrex Asistan ile Sohbetle Kurulum: İşletme adı, WhatsApp, tek tık GPS ile açık adres ve çalışma saatlerini konuşarak dakikalar içinde tamamlama, vixrex.com/v/isletmeniz ve QR kod.
2) Faturadan Otomatik Ürün Kartı: Toptancı faturasının fotoğrafından veya PDF dosyasından ürün adı, model, stok adedi ve alış/satış kâr marjı kartlarını otomatik çıkarma; alış fiyatları esnafın kendi ekranında açıkça görünürken müşteriye ve dış vitrine asla gösterilmez.
3) Açık Sokak Adresi ve Rafta Ayırt: Her ürün kartında dükkanın açık sokak adresi, Rafta Ayırt ve doğrudan WhatsApp sipariş bağlantısı.
4) Tek Tık Google Haritalar / İşletme Profili Eşitleme: Google İşletme Profilindeki adres ve saatleri Vixrex'e çekme veya Vixrex vitrinindeki açıklama, telefon, çalışma saatleri ve vitrin bağlantısını tek tıkla Google Haritalar kaydına gönderme.
5) Fiziksel Perakendeye Özel Hazır Şablonlar: Giyim, butik, gıda, kozmetik, dekorasyon, elektronik ve kırtasiye mağazaları için hazır şablonlarla hızlı başlangıç.
```

## 4) App Links ve `assetlinks.json` (Canlıda Aktif ve Doğrulandı)

Android App Links doğrulaması canlıda tam olarak kurulmuş ve çalışmaktadır:

- `public_web/public/.well-known/assetlinks.json` dosyası `com.vixrex.app` paket adı için hem **Play App Signing** sertifikası (`66:ED:09:FA:...`) hem de yükleme anahtarı (`29:5A:F3:E2:...`) gerçek SHA-256 parmak izlerini barındırır.
- Canlı uç nokta `https://vixrex.com/.well-known/assetlinks.json` adresinden `HTTP 200` ve `application/json` olarak sunulmaktadır.
- `android/app/src/main/AndroidManifest.xml` içinde ilgili intent-filter üzerinde `android:autoVerify="true"` aktiftir; ayrıca WhatsApp ve dosya yöneticilerinden paylaşılan PDF/görsel faturaların doğrudan Vixrex ile açılması (`1.0.1` / `#934`) doğrulanmıştır.

## 5) APK / AAB derleme ve Canlı Üretim Yayını (`1.0.1` / `10025`)

Yerel derleme (çıktılar `build/app/outputs/` altındadır):

```bash
flutter build apk --release
flutter build appbundle --release
```

CI'daki `Android APK` (`.github/workflows/android-apk.yml`) işi `android/key.properties` + upload keystore secret'larıyla imzalı APK + AAB + SHA-256 özetlerini üretir.

### 5.1) Resmî Google Play Developer API v3 ile Otomatik Üretim Yayını

- **Canlı Durum (9 Aralık 2026):** İmzalı **`1.0.1` (`10025`)** AAB paketi ve Türkçe sürüm notu `#48286738952` numaralı Actions koşusuyla Play Console **`production`** kanalında `completed` durumunda canlıya alınmıştır.
- Türkçe sürüm notu depoda `android/whatsnew/whatsnew-tr-TR.txt` (en fazla 500 karakter) altında tutulur.
- GitHub Secrets içinde kayıtlı `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` üzerinden `Android APK` iş akışı imzalı `app-release.aab` paketini ve `whatsnew-tr-TR.txt` sürüm notunu resmî Google Play Developer API v3 (`.github/scripts/publish_google_play.py`) ile doğrudan hedef kanala (`production` / `internal` / `alpha` / `beta`) yükler.
- Yeniden derleme yapmadan daha önce üretilmiş imzalı bir paketi göndermek için `Android APK` iş akışında `hazir_paket_run_id` parametresine başarılı çalışma kimliğini vermek yeterlidir.

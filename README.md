# VixRex

> **Küçük işletmeler için dijital vitrin ve müşteri yönetim platformu.**

> **Ajanlar için:** Çalışmaya başlamadan önce [çalışma kurallarını](AGENTS.md) okuyun.

Ajan başlangıcı, güncel durum ve platform haritası: **[Ajan Başlangıç Haritası](docs/AJAN-BASLANGIC.md)**.

VixRex, küçük işletmelerin kod bilmeden dijital bir vitrin sahibi olmasını sağlar. İki ayrı, birbirinden bağımsız yayınlanan uygulamadan (Next.js web vitrin + Flutter Web/Android yönetim uygulaması) oluşur ve ikisi de aynı Supabase (PostgreSQL) veritabanını paylaşır.

---

## 🏗️ Sistem Mimarisi

```
vixrex/
├── lib/               # Flutter — işletme sahibinin yönetim paneli (Web + Google Play Android)
├── public_web/        # Next.js — platformun herkese açık yüzü: ana sayfa, Keşfet,
│                      #   kategori sayfaları, vitrinler (/v/:slug) ve sahip modunda
│                      #   "Vixrex Asistan" düzenleme paneli
├── shared/             # Vitrin alan şeması + mesaj katalogu — Flutter ve Next.js'in ortak tek kaynağı
└── supabase/           # PostgreSQL migration'ları, RLS politikaları, Edge Function'lar
```

- **Flutter panel** (`lib/`) → Vercel projesi: `vixrex-app` + Google Play Store: `com.vixrex.app` (`1.0.1` / `10025` canlı `production`)
- **Next.js platform** (`public_web/`) → Vercel projesi: `vixrex-public` (`fra1` Frankfurt sunucu bölgesi)

İki Vercel projesi ve Google Play paketi **ayrı yayınlanır ve ayrı doğrulanır** — birinin deploy olması diğerinin çalıştığı anlamına gelmez.

### Next.js platformun ana kapısıdır (2026-08-26)

Kök adres artık uygulamaya yönlendirmiyor; gerçek bir sayfa. Arama motorunun
okuduğu her yüzey `public_web`'te üretilir:

| Adres | İçerik |
| :--- | :--- |
| `/` | Ana sayfa (tanıtım ve etkileşimli başlangıç asistanı) |
| `/kesfet` | Yayındaki vitrinlerin dizini |
| `/kesfet/:kategori` | **7 aktif fiziksel perakende kategorisi** sayfası (Giyim, Butik, Gıda, Kozmetik, Dekorasyon, Elektronik, Kırtasiye; `shared/business_categories.json` içinde toplam 19 kanonik kategori şeması) |
| `/kesfet/yerel/:ilce/:marka` | İlçe ve marka bazlı yerel esnaf stok sayfası |
| `/v/:slug` | Vitrin (ve sahip modunda doğrudan Vitrin Düzenle yüzeyi) |
| `/v/:slug/urun/:urunSlug` | Ürün detay sayfası ve `2 Saat Rafta Ayırt` / WhatsApp akışı |
| `/v/:slug/yazilar/:yaziSlug` | Mağaza yerel rehber / duyuru yazısı |
| `/kvkk-basvuru-formu` | 2026 KVKK Madde 11 başvuru ekranı |
| `/sitemap.xml`, `/sitemap-yerel.xml`, `/robots.txt`, `/llms.txt`, `/.well-known/assetlinks.json` | Arama motoru, yerel stok dizini, AI keşif ve Android App Links altyapısı |

Flutter yüzeyi (`vixrex-app`) `X-Robots-Tag: noindex` ile aramadan çıkarılmıştır —
aynı içeriğin iki adreste indekslenmesini önler.

`(site)` route grubu ana sayfayı ve Keşfet'i ortak başlık/altbilgiyle sarar.
Bu layout kök layout'a **konmaz**: kök layout `/v/:slug` vitrinlerini de sarıyor,
oraya başlık eklemek canlı vitrinleri bozar.

### Vitrin görünümü yalnız Next.js'te çizilir

Müşterinin gördüğü `/v/:slug` sayfası ve sahibin önizlemesi **tek bir yerden**, `public_web`'teki gerçek şablondan gelir. Flutter bu sayfayı kendi başına bir daha çizmez; yalnız veriyi düzenler, Supabase'e yazar ve Next.js linkini açar.

### Düzenlemenin iki kapısı

Bir vitrin alanı iki yoldan düzenlenebilir:

1. **Flutter mobil / web panel** — fatura/etiket okuma, hızlı yönetim, Google Play Android deneyimi (`com.vixrex.app`).
2. **"Vixrex Asistan"** (`public_web`, sahip modu) — vitrinin üzerinde bir alana tıklayınca açılan sohbet/düzenleme paneli (`OwnerWorkspaceShell`, `OwnerAssistantPanel`). Form doldurmak yerine "tıkla, değiştir" deneyimi.

İkisi de aynı alan şemasına (`shared/vitrin_alanlari.json`) ve aynı doğrulamaya bakar, aynı taslağa yazar.

### Etkileşimli Başlangıç ve Sahip Modu Asistanları

Ana sayfadaki başlangıç asistanı (`LandingAsistanSohbeti`) artık etkileşimlidir: işletme adı, fatura ile başlangıç, tek tık GPS konum çözümü ve yasal onay adımlarıyla gerçek vitrin kurar.

Sahip modundaki vitrin üstü düzenleme asistanı (`OwnerAssistantPanel` + `vixrexAsistanPriz.ts`) ise doğrudan `shared/vitrin_alanlari.json` içindeki **21 vitrin alan şemasına** (`#970`; ek olarak konum koordinatları arka planda sistem alanı olarak tutulur) bağlı resmî `@google/genai` Interactions katmanıyla çalışır ve kuralları `AGENTS.md` ile korunur.

### Vitrin kalıcı hesaba bağlıdır (2026-08-26)

- **Hesap başına tek vitrin.** Veritabanı seviyesinde kısmi unique index ile
  zorlanır; ikinci kiralama `ALREADY_OWNS_STORE` döner — bu bir hata değil,
  kuralın çalıştığının işaretidir.
- **Yeni cihazda açılış** `bootstrap_owner_state()` ile yapılır; kullanıcı
  aynı hesapla girdiğinde vitrini kod/link istenmeden gelir.
- Demo vitrin kiralandığında klon **sahipli doğar** (`rent_demo_for_account`),
  düzenleme anahtarı bir yıllıktır.

Bu iş öncesinde canlıda vitrinlerin **hiçbirinde** `user_id` dolu değildi;
sahiplenme hiç çalışmamıştı.

---

## 🚀 Öne Çıkan Özellikler

- 🏪 **Dijital vitrin editörü** — işletme bilgileri, logo/kapak görselleri, sosyal medya bağlantıları, tema.
- 💬 **Vixrex Asistan (tıkla-düzenle panel)** — herkese açık vitrin sayfasının üzerinde, sahip modunda açılan düzenleme paneli; ayrı bir form ekranı değildir.
- 📍 **Tek tık nokta atışı konum** — elle il/ilçe listesi seçtirmeden, GPS koordinatından Vixrex sunucu vekili (`/api/location/reverse-geocode`, hız sınırlı ve önbellekli OSM Nominatim) üzerinden hem web hem Flutter'da açık sokak adresi çözümleme.
- 🏷️ **Katmanlı Kurucu Esnaf Tarifesi (`shared/fiyatlandirma.json`)** — 14 gün kartsız tanışma sonrasında yayınlı vitrin silinmez, paket seçilmemişse 10 ürünlük ücretsiz **Temel Dijital Kartvizit** katmanında açık kalır; aktif paketler **Esnaf Vitrin (`1.990 TL/ay`)**, **Büyüyen Mağaza (`3.290 TL/ay`)** ve **Pro Mağaza (`5.490 TL/ay`)** olarak PayTR üzerinden **%0 satış komisyonuyla** çalışır. Kargo ve online kasa kapsam dışıdır; hedef mağazada sıcak satıştır.
- 📸 **Fiş/Faturadan resmî fotoğraflı ürün kartı (`faturaPriz.ts`)** — fatura/irsaliye görseli veya PDF'den (en fazla 3 sayfa, 4 MB) doğrudan resmî `@google/genai` Interactions SDK ile markasız toptancı fişindeki ürün kodlarından bile üreticiyi çözüp resmî siteden 1–3 orijinal ürün fotoğrafını (`gemini-decision-2` görsel logo kalkanıyla doğrulayıp piksel/zemin müdahalesi olmadan) Cloudflare R2 (`cdn.vixrex.com`) üzerine alma; `max_output_tokens: 262144` Long Decode + resmî `continuation_token` (en fazla 8 tur), kök model beden birleştirme (`#960`), `>=10` satırda 12'li paralel sıfır-kayıplı taslak kuyruğu (`#969`) ve 4 sütunlu Kural 32 ticari sır kalkanı (alış fiyatı esnaf ekranında açık, müşteri vitrininde ve Google Merchant akışında gizli).
- ✨ **Yayın Sonrası Sıfır-Şablon Otomatik Vitrin SEO, SSS & Uzman Rehber Prizi (`vitrinSeoPriz.ts` + `blogAsistan.ts`)** — 6 zorunlu sahiplik alanı (`isletmeAdi`, `kapakGorseli`, `whatsapp`, `adres`, `il`, `ilce`) tamamlanıp yayınlanan gerçek vitrinlerde arka planda (`after()`) `@google/genai` Interactions (`$0` web araması, ilçe tekrar-yasağı ve `previous_interaction_id` düzeltme turuyla) üzerinden mağaza rozeti, Google özeti, Hakkımızda, 4 yerel SSS (`FAQPage` JSON-LD), yerel rehber yazısı (`store_articles`) ve ürün Google başlıklarının otomatik üretilmesi; faturasız `"Vitrinimi Ürünlerime Göre Yenile"` (`/api/owner-seo-refresh`, paket bazlı 30 günlük kota, `store_working_drafts`) ile yenileme ve herkese açık `v/[slug]` saf ISR (`300 sn`) ile `/sahip-vitrin/[slug]` ayrımı (`#969`).
- 🏷️ **İlçe + Marka Yerel Keşfet Ağı & Tek-Tık Google Ürün Rafı** — vitrinde `Marka Rafı`, `/kesfet/yerel/:ilce/:marka` sayfaları, `/sitemap-yerel.xml`, `Google Merchant API v1` (`VIXREX-8HEX`) yerel mağaza envanter eşitlemesi ve `2 Saat Rafta Ayırt` (`create_product_hold`).
- 🛡️ **2026 KVKK/ETK Tam Uyumu (`/kvkk-basvuru-formu`)** — güncel 2026 KVKK Madde 9/11 uyumu ve veri sahibi başvuru ekranı.
- 📊 **Excel ile toplu veri aktarımı** — ürün/stok listelerini tek seferde sisteme aktarma.
- 🛍️ **2 Saat Rafta Ayırt ve Mağaza Ziyaret Takibi** — müşterinin beğendiği fiziksel ürünü mağazada yerinde görerek satın almak üzere 2 saatliğine ayırtması (`create_product_hold`) ve takip bağlantısı (`/v/:slug/randevu/:token`).
- 🔍 **Keşfet** — yayınlanmış vitrinlerin dizini. Flutter'da arama/filtre/favori ile; web'de taranabilir dizin, **7 aktif kategori** (19 kanonik kategori şeması içinde `/kesfet/:kategori`) ve `/kesfet/yerel/:ilce/:marka` sayfaları olarak. Kategori süzgeçleri düz bağlantıdır: JavaScript'e bağlı süzgeç kategorileri arama motorundan gizler.
- 🔐 **Kalıcı hesap sahipliği** — vitrin hesaba bağlanır, hesap başına tek vitrin kuralı vardır, yeni cihazda aynı hesapla girildiğinde vitrin kendiliğinden gelir.
- 🆕 **"Hazır Vitrin Seç" onboarding** — sıfırdan kurmak yerine Keşfet'teki kiralık şablonlardan birini seçip kiralayarak başlama yolu.
- 📝 **Blog / duyuru yönetimi** — işletmenin kendi vitrininde yazı paylaşması.
- 📷 **Instagram'dan ürün aktarma** — kod tamamlanmış durumda ama **varsayılan olarak kapalı** (`INSTAGRAM_SYNC_ENABLED=false`); Meta App Review süreci henüz tamamlanmadı.
- ✅ **Yasal onay akışı** — gizlilik/şartlar/yayın izni onayı hem Flutter panelinden hem Vixrex Asistan üzerinden verilebilir.

---

## 🛠️ Teknoloji Yığını

### Flutter panel (`lib/`)

| Alan | Paket / sürüm |
| :--- | :--- |
| SDK | Dart `^3.7.2`, Flutter 3.x |
| Android Üretim Sürümü | `com.vixrex.app` — Google Play `production` `1.0.1` (`10025`) |
| Veritabanı & Auth | `supabase_flutter ^2.12.4` |
| Yönlendirme | `go_router ^14.3.0` |
| Excel / dosya | `excel ^4.0.0`, `file_picker`, `image_picker`, `flutter_image_compress` |
| Google girişi | `google_sign_in ^6.2.2` |
| reCAPTCHA v3 | `recaptcha_v3` (site anahtarı `web/index.html` içinde, dart-define değil) |
| Push bildirim | `onesignal_flutter ^5.2.0` |
| Hata izleme | `sentry_flutter 9.3.0` |

### Next.js vitrin (`public_web/`)

- **Framework:** Next.js (TypeScript, App Router, Vercel `fra1` Frankfurt bölgesi)
- **Fatura Okuma, Asistan & Otomatik Vitrin SEO:** Resmî `@google/genai` Interactions SDK (`faturaPriz.ts`, `vixrexAsistanPriz.ts`, `vitrinSeoPriz.ts`, `blogAsistan.ts`) + Google Merchant API v1 + Google Business Profile API v1
- **Veri & Görsel Katmanı:** `@supabase/supabase-js` + Cloudflare R2 (`cdn.vixrex.com`)
- **Stil:** Tailwind CSS
- **Ödeme:** PayTR (kiralık vitrin/premium akışı)

### Ortak (`shared/`, `supabase/`)

- `shared/vitrin_alanlari.json` — düzenlenebilir vitrin alanlarının tek kaynağı; Flutter (`lib/config/vitrin_alanlari.g.dart`) ve Next.js (`vitrinFieldSchema.ts`) buradan üretilir/senkronize edilir. CI'da sapma kontrolü var.
- `supabase/migrations/` — sürümlü SQL migration'lar; canlı şema yalnız bu dosyalardan değişir.

---

## 💻 Yerel Geliştirme Ortamı

### Gereksinimler

- [Flutter SDK](https://docs.flutter.dev/get-started/install) `>= 3.7.2`
- [Node.js](https://nodejs.org/) `>= 18.x` (`public_web` için)

### Flutter paneli

Ortam değişkenleri `--dart-define` ile geçer. Yerelde git'e alınmayan `dart_defines.local.json` gerekir (`dart_defines.example.json` örnektir).

```powershell
.\dev.ps1          # Flutter :5000 + Next.js :3000 birlikte
.\run.ps1          # Yalnız Flutter Web
```

```bash
flutter pub get
dart format lib test     # CI'da ayrı bir kapı — atlanırsa PR kırmızı düşer
dart analyze
flutter test
flutter build web --release --dart-define-from-file=dart_defines.local.json
```

### Next.js vitrini

```bash
cd public_web
npm install
npm run dev      # http://localhost:3000
npm run lint
npm run build
npm run test
npm run e2e:local   # E2E'yi yerel derlemeye karşı koşar
```

---

## 🛡️ Mühendislik ve Doğrulama Disiplini

VixRex, Aksakal Ticaret kurucu ürün mimarisi ve yönlendirmesi altında yapay zekâ destekli yazılım mühendisliği disipliniyle geliştirilir; ürün kararları, mimari sınırlar ve son yayın onayı kurucu yönetiminindir.

Hiçbir değişiklik kontrolsüz biçimde canlıya çıkmaz: her iş izole dalda üretilir; otomatik birim/sözleşme/E2E testleri, veritabanı izin (GRANT) ve maliyet/gizlilik bekçileri, sır taraması (Gitleaks) ile üreteninden bağımsız salt-okuma kod denetiminden geçer.

Çalışma, güvenlik ve doğrulama kurallarının tek adresi `AGENTS.md` dosyasıdır.

---

## ✅ Test ve Kalite Kapıları

Bu depoda PR'ı **gerçekten durduran** kapılar var. Bunları bilmeden çalışmak
en sık zaman kaybı sebebidir.

| Kapı | Ne yapar | Nerede |
| :--- | :--- | :--- |
| Ajan başlangıç haritası ve PR etki bekçisi | Harita bütünlüğünü, `Graphify etki:` satırını ve Kural 30 metin-kelepçesi yasağını denetler | `tool/baslangic-kontrol.mjs` |
| Maliyet, zombi kod ve egress bekçisi | `select("*")`, R2/önbellek, ücretli API, zombi kod ve Kural 30 ihlallerini engeller | `public_web/scripts/kontrol/maliyet-egress-bekcisi.mjs` |
| `sharp` izleme kapsamı | `sharp` kullanan her API ucunun `next.config.ts` izleme listesinde olmasını zorunlu tutar | `public_web/scripts/kontrol/sharp-trace-kapsam.mjs` |
| Auth güvenlik sözleşmesi | Google-only kalıcı hesap ve anonim deneme politikasını doğrular | `.github/scripts/check_auth_policy.py` |
| Biçim kapısı | `dart format --output=none --set-exit-if-changed lib test` | `.github/workflows/ci.yml` |
| Şema üretim hattı | `shared/*.json` → üretici → `.g.dart` tazeliğini `git diff --exit-code` ile kanıtlar | `.github/workflows/ci.yml` |
| Sızıntı taraması, GRANT bekçisi | Gitleaks sır taraması ve yerel Supabase veritabanı izin kontrolü | `.github/workflows/ci.yml` |

**Canlı E2E `main`'e push'ta, önizleme E2E PR'da koşar.** Birleşme sonrası `main` koşumu Vercel `vixrex-public` canlı dağıtımını bekleyip gerçek tarayıcıda canlı vitrini doğrular.

**Görsel regresyon temelleri işletim sistemine bağlıdır:**
`*-chromium-linux.png` ve `*-chromium-win32.png` ayrı tutulur. CI Linux'ta
koştuğu için Windows'ta üretilen temel CI'yı yeşile çevirmez; Linux temeli
Docker'daki Playwright kabıyla üretilir. Testler canlı siteye baktığından
(`E2E_PUBLIC_BASE_URL` verilmezse), temel üretmeden önce Vercel dağıtımının
bitmesi gerekir.

**Testin yeşil olması ekranın çalıştığı anlamına gelmez.** 2026-08-26'da 671
birim testi yeşilken gerçek tarayıcıda üç kullanıcı engeli bulundu: çerez
bildirimi asistan düğmesini kapatıyordu, bir bağlantı 404 veriyordu, bir düğme
hiçbir şey yapmıyordu. Kullanıcı akışını değiştiren işlerde gerçek tarayıcı
kontrolü şarttır.

---

## 🧱 Bilinen Mimari Borç

Yeni gelen kişinin **yanlış deseni çoğaltmaması** için; issue listesi değildir.

- ~~**Fiyat tek kaynakta değil.**~~ Çözüldü (#535): `shared/fiyatlandirma.json`
  tek kaynak; Flutter ve web bu dosyadan üretiliyor.
- ~~**Renkler elle kopyalanmış.**~~ Ortak `shared/renkler.json` → `tool/renk_uret.dart` ile hem Flutter (`lib/theme/renkler.g.dart`) hem web (`public_web/src/app/globals.css`) CI sapma kontrolüne bağlıdır.
- **Keşfet sayfasının iki taraf arasındaki eşitliğine hiç bakılmadı.**

**Doğru desen ise aynı depoda mevcut:** kategoriler
`shared/business_categories.json` tek kaynağından gelir — Flutter kodu ondan
üretilir, web doğrudan okur, CI her koşumda tazeliği kanıtlar. Yeni ortak
veri eklerken bu deseni izleyin, elle kopyalamayın.

---

## ⚙️ Çevre Değişkenleri

### Flutter (`--dart-define`)

Kod içinde `String.fromEnvironment` / `bool.fromEnvironment` ile okunan tüm değişkenler:

| Değişken | Zorunlu mu | Açıklama |
| :--- | :--- | :--- |
| `SUPABASE_URL` | **Evet** | Supabase proje adresi (`vercel-build.sh` eksikse build'i durdurur) |
| `SUPABASE_PUBLISHABLE_KEY` | **Evet** | Supabase publishable/anon anahtarı |
| `PUBLIC_SITE_URL` | Hayır | `public_web` adresi (varsayılan: `https://vixrex.com`) |
| `ONESIGNAL_APP_ID` | Hayır | Push bildirim |
| `SENTRY_DSN` | Hayır | Hata izleme |
| `GOOGLE_WEB_CLIENT_ID` / `GOOGLE_IOS_CLIENT_ID` | Hayır | Google ile giriş |
| `INSTAGRAM_SYNC_ENABLED` | Hayır | `true`/`false` — Instagram içe aktarmayı açar (varsayılan `false`) |
| `LEGAL_DATA_CONTROLLER_TITLE`, `LEGAL_DATA_CONTROLLER_ADDRESS`, `LEGAL_MERSIS_NUMBER`, `LEGAL_TAX_NUMBER`, `LEGAL_PRIVACY_EMAIL` | Hayır | Gizlilik/KVKK metinlerindeki veri sorumlusu bilgileri (varsayılanları kodda var) |

> Revalidation yetkilendirmesi artık **kullanıcının kendi doğrulanmış Supabase oturumundan** (`Authorization: Bearer <access_token>`) gelir; APK/AAB derlemelerine (Flutter `dart-define`) hiçbir sunucu sırrı gömülmez (2026-11-26). Sunucu içi tetikleyiciler (Supabase webhook / operasyon) yalnız `x-revalidate-secret` + `REVALIDATION_SECRET` ortam değişkeniyle çalışır.

### Next.js (`public_web/.env.local`)

Üretim (`vixrex-public`) ve yerel `public_web/.env.local` ortamlarında kullanılan değişken adları:

```env
# Supabase
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=       # yalnız sunucu tarafı, NEXT_PUBLIC_ ÖNEKİ ASLA ALMAZ

# Sunucu-yalnız sırlar
REVALIDATION_SECRET=
GEMINI_API_KEY=
GEMINI_FATURA_MODEL=
GEMINI_FATURA_TIMEOUT_MS=
GEMINI_ASISTAN_MODEL=
GEMINI_ASISTAN_TIMEOUT_MS=
GEMINI_VITRIN_SEO_MODEL=
TURNSTILE_SECRET_KEY=
RECAPTCHA_SECRET_KEY=
OWNER_SESSION_SECRET=            # sahip önizleme çerezini imzalar, en az 32 karakter
RATE_LIMIT_SECRET=               # "vitrini kirala" oran sınırlaması, üretimde MUTLAKA ayarlanmalı
RENT_DEMO_BYPASS_SECRET=
CRON_SECRET=
ONESIGNAL_APP_ID=
ONESIGNAL_REST_API_KEY=

# Cloudflare R2 (cdn.vixrex.com)
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=
R2_PUBLIC_URL=

# Herkese açık
NEXT_PUBLIC_SITE_URL=https://vixrex.com
NEXT_PUBLIC_APP_URL=https://app.vixrex.app
NEXT_PUBLIC_R2_PUBLIC_URL=
NEXT_PUBLIC_GA_ID=
NEXT_PUBLIC_RECAPTCHA_SITE_KEY=

# Instagram API (senkron varsayılan kapalı)
INSTAGRAM_CLIENT_ID=
INSTAGRAM_CLIENT_SECRET=
INSTAGRAM_REDIRECT_URI=
INSTAGRAM_SCOPES=
INSTAGRAM_STATE_SECRET=
INSTAGRAM_TOKEN_ENCRYPTION_KEY=
INSTAGRAM_ALLOWED_ORIGINS=
```

Not: `supabase.ts` `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY`'i de yedek olarak okur, ama önce `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY`'e bakar — bu ikisi asıl kaynaktır.

---

## 🌐 Yayınlama (Deployment)

Proje **Vercel** üzerinde iki ayrı proje ve **Google Play Store** üzerinde canlı Android uygulaması olarak yayınlanır:

1. **`vixrex-public` (Vercel — `fra1` Frankfurt)** — `public_web` dizinindeki Next.js uygulaması (`https://vixrex.com`). `/api/health` üzerinden uygulama, veritabanı bağlantısı ve PayTR yapılandırması; `/api/fatura-okuyucu-durumu` üzerinden fatura okuyucu hazırlığı kontrol edilir.
2. **`vixrex-app` (Vercel)** — Flutter Web release derlemesi (`vercel-build.sh`).
3. **Google Play Store (`com.vixrex.app`)** — İmzalı Android App Bundle **sürüm `1.0.1` (`versionCode: 10025`)** Play Console **`production`** kanalında canlıdadır. Android App Links doğrulaması `https://vixrex.com/.well-known/assetlinks.json` (`HTTP 200`, Play App Signing + yükleme sertifikası SHA-256 parmak izleri tanımlı) üzerinden aktif çalışır; yeni sürümler `.github/workflows/android-apk.yml` ve `.github/scripts/publish_google_play.py` ile resmî Google Play Developer API v3 üzerinden Türkçe sürüm notuyla (`android/whatsnew/whatsnew-tr-TR.txt`) otomatik yayınlanır (bkz. [Play Store Rehberi](docs/play-store-hazirlik.md)).

Veritabanı şeması `supabase/migrations/` altındaki sürümlü SQL dosyalarıyla değişir; canlı Dashboard'dan elle değiştirilmez.

---

## 🧭 Vixrex'te Çalışmaya Başlarken

Yeni geliştirici veya ajan için sıra:

1. **`AGENTS.md`** — ajan çalışma akışı, PR disiplini ve çalışma kuralları.
   **Kural kaynağı burasıdır**; bu README kural üretmez, kurala yönlendirir.
2. Bu README — mimari rehber ve kurulum.

Sonra: değiştireceğin akışı **koddan takip et** (giriş noktası → controller →
service/repository → Supabase → ekran). README ile kod çelişirse **kodu esas
al** ve README'deki tutarsızlığı bildir.

Aynı anda birden fazla ajan çalıştırılıyorsa **her biri ayrı çalışma alanında**
olmalı: aynı klasörde dal değiştiren iki ajan birbirinin kaydedilmemiş işini
siler. Bu 2026-08-26'da yaşandı.

---

## 📄 Lisans

Kaynak kodu herkese açıktır (public repo), ancak lisans özel mülkiyet
şartlarındadır; `LICENSE` dosyasına bakın.

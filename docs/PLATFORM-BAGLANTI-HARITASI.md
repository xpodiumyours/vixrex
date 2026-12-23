# Vixrex platform ve bağlantı navigasyonu (Tek Adres Canlı Harita)

> **Güncel bağlantı envanteri (`2026-12-23`), salt okunur tespit.** Temel kod tabanı: `dde4c471` (`#1000`). Bu belge canlı fatura işleminin veya canlı Gemini kotalarının çalışma kanıtı değildir; yalnız kodda doğrulanan bağlantıları ve kuralları gösterir. Kurucunun aktif sohbet talimatı bu belgedeki tüm sınırlardan üstündür ([AGENTS.md](../AGENTS.md)). Makinece okunabilir eşlikçi: [platform-baglanti-haritasi.json](platform-baglanti-haritasi.json).

---

## Ajan için ilk yönlendirme

1. Önce [Ajan Başlangıç Haritası](AJAN-BASLANGIC.md) ve [AGENTS.md](../AGENTS.md) kurallarını oku.
2. **Kod** için GitHub'daki hedef dalın commit'ini; **canlı** için Vercel üretim `deploy-info.json` kaydını; **veritabanı (DB)** için Supabase canlı ölçümünü ayrı ölç. Bunları aynı kabul etme.
3. Bu dosyadaki değişken **adları** yol göstericidir; **hiçbir anahtar değeri, jeton, müşteri faturası, VKN/TCKN, adres veya telefon buraya yazılmaz** (Kural 6).
4. Fatura hattında el yapımı kümeleme, parçalama, el yapımı retry, bayt-ofset/adres süzgeci, el yapımı izin/barkod havuzu ve eski üçüncü taraf yedek servis katmanı **kaldırılmıştır**; yalnızca doğrudan resmî `@google/genai` SDK (`interactions.create` / `interactions.get` / `interactions.delete`), Kural 32 ticari sır temizliği ve atomik yayın kapısı kullanılır.
5. Yeni paralel harita/özet belgesi açma (Kural 36); değişiklikler yalnız bu tek adreste güncellenir.

---

## 9 Adımlı Uçtan Uca Platform Zinciri (Faturadan Vitrine ve Yerel SEO Ağına)

```text
[1] Web / Mobil Giriş (/api/fatura-oku)
     │  En fazla 3 sayfa, toplam 4 MB; JPG/PNG/WebP/PDF gerçek dosya bayt kontrolü
     ▼
[2] Yetki, Kota ve Parmak İzi Kilidi
     │  Sahip çerezi/editToken + saatlik 30 istek kotası (fail-closed) + SHA-256 parmak izi
     ▼
[3] TEK RESMÎ HAT: Google Gemini (@google/genai Interactions API)
     │  interactions.create (background: true) + yerleşik attempt-count-backoff retry
     │  system_instruction + google_search + url_context + max_output_tokens: 262144 Long Decode + continuation_token (en fazla 8 tur) + gemini-decision-1 logo kalkanı (Kural 38)
     │  2 adımlı üretici site haritası (#977): ocr_marka -> robots.txt/sitemap.xml -> harita_eslestir -> yalnız engelsiz satırlara yedek_arama
     ▼
[4] Kural 32 Ticari Sır Temizliği (4 Sütunlu Maskeleme)
     │  VKN/TCKN/IBAN/adres/fatura no/özel iskonto kazınır; alış fiyatı esnaf ekranında korunur
     ▼
[5] Supabase Veritabanı Kalıcı Kaydı
     │  invoice_jobs + invoice_job_lines + invoice_line_evidence + invoice_line_candidates + ürün/beden eşlemesi
     ▼
[6] Paralel Taslak Hazırlama + Görsel İşleme (sharp -> Cloudflare R2 / shelf-images)
     │  Resmî 1–3 orijinal görsel SSRF kalkanıyla indirilip sıkıştırılır; yeni kartlar gizli taslaktır
     ▼
[7] Esnaf Kontrol Masası (/api/fatura-islem — serbest gezinmeli canlı akış)
     │  Esnaf alış fiyatını görerek satış fiyatını, stoğu, kategoriyi ve görselleri onaylar
     ▼
[8] Yayın Kapısı, Doğrudan Vitrin Düzenle Akışı ve Resmi Google Eşitlemesi
     │  /api/fatura-yayinla -> publish_invoice_product -> /v/[slug]?editor=1&fatura=1 + Google Merchant API v1
     ▼
[9] Yayın Sonrası Sıfır-Şablon Otomatik Vitrin SEO, SSS, Rehber Yazısı ve İlçe-Marka Ağı
      after() -> vitrinSeoPriz.ts + blogAsistan.ts -> mağaza SEO/SSS/rehber + /kesfet/yerel/[ilceSlug]/[markaSlug] + /sitemap-yerel.xml
```

### Adımların Teknik ve Sade Karşılıkları

| Adım | Ne olur? (Sade Türkçe) | Kod / Veritabanı Kanıtı |
|---|---|---|
| **1. Web / Mobil Giriş** | Esnaf web panelinden veya Flutter mobil uygulamadan en fazla 3 sayfa (toplam 4 MB) fatura fotoğrafı veya PDF gönderir. Dosya uzantısına değil, dosya başındaki gerçek baytlara bakılır. | `public_web/src/app/api/fatura-oku/route.ts` |
| **2. Yetki, Kota ve Parmak İzi** | Mağaza sahibi çerezi veya mobil düzenleme anahtarı doğrulanır. Saatlik 30 istek sınırı (`consume_assistant_request`) çalışmıyorsa sistem güvenlik gereği 503 ile durur (**fail-closed**). Aynı fatura yeniden yüklenirse SHA-256 parmak izi mevcut sonucu döndürür. | `public_web/src/app/api/fatura-oku/route.ts` |
| **3. Resmi `@google/genai` Interactions API** | Sistem doğrudan resmi `@google/genai` SDK (`GoogleGenAI`) üzerinden `interactions.create` çağrısı açar; `max_output_tokens: 262144` Long Decode + resmî `continuation_token` (en fazla 8 tur) ile devam eder ve `decisions.create` (`gemini-decision-1`) görsel logo kalkanıyla gerçek ürün fotoğrafını doğrular (`Kural 38`). SDK'nın yerleşik `attempt-count-backoff` retry motoru geçici `429/502/503/504` hatalarını yönetir; `google_search` ve `url_context` araçlarıyla fatura satırlarını ve resmî üretici kartlarını üretir, `usage.grounding_tool_count` ile arama sayısını kaydeder (`file_search` fatura hattında kullanılmaz). | `public_web/src/lib/faturaPriz.ts` · `public_web/src/lib/faturaArkaPlanIslemi.ts` |
| **4. Kural 32 Ticari Sır Temizliği** | Dönen metin ve nesneler `kural32MetinTemizle` / `kural32NesneTemizle` filtresinden geçer; 4 sütunlu ticari sırlar (toptancı/alıcı kimliği, VKN/TCKN, IBAN, fatura kimliği, özel iskonto/vade) kazınır. Sayısal alış fiyatı (`unit_price`) esnafın kendi `/app/urunler` ekranında kâr marjı hesabı için açıkça gösterilir; yalnızca müşteri vitrininde ve dış beslemelerde gizlenir. | `public_web/src/lib/faturaUrunHazirlama.ts` |
| **5. Supabase DB Kaydı** | Fatura işlemi (`invoice_jobs`), satırlar (`invoice_job_lines`), kanıt (`invoice_line_evidence`) ve adaylar (`invoice_line_candidates`) kaydedilir. `save_invoice_product` kök model beden birleştirme, `publish_invoice_product` ve `create_product_hold` aynı göçte tanımlıdır. | `public_web/src/lib/faturaIslemKaydi.ts` · `public_web/src/lib/faturaKokModel.ts` · `supabase/migrations/20261214140000_tek_kart_beden_birlestirme.sql` |
| **6. Paralel Taslak + `sharp` + R2 / `shelf-images`** | `faturaOtomatikTaslakKaydi.ts` içinde `<10` satırda `4`, `>=10` satırda `12` paralel işçi ve CAS çift stok kilidi (`#969`) ile satırlar ürün taslağına dönüştürülür. Resmî sitedeki 1–3 orijinal ürün görseli (piksel/zemin müdahalesi olmadan) SSRF korumalı `faturaGorsel.ts` ve `sharp` ile doğrulanıp `gorselDepo.ts` üzerinden Cloudflare R2'ye (`cdn.vixrex.com` veya `shelf-images` yedeğine) yüklenir. Yeni kartlar `is_visible = false` olarak açılır. | `public_web/src/lib/faturaOtomatikTaslakKaydi.ts` · `public_web/src/lib/faturaGorsel.ts` · `public_web/src/lib/gorselDepo.ts` |
| **7. Esnaf Kontrol Masası** | Esnaf tek akışta serbest gezinerek taslakları görür, satış fiyatını/stoğunu düzenler, isterse kendi çektiği ürün fotoğrafını yükler ve bilgileri onaylar. | `public_web/src/app/api/fatura-islem/route.ts` · `public_web/src/app/api/fatura-okuyucu-durumu/route.ts` |
| **8. Yayın Kapısı, Doğrudan Vitrin Düzenle ve Google Merchant Eşitlemesi** | `/api/fatura-yayinla` ve SQL `publish_invoice_product` RPC'si sahiplik, satış fiyatı ve esnaf onayını doğrular; yayınlanan ürünler vitrinde görünür, esnafı doğrudan `/v/[slug]?editor=1&fatura=1` (proxy ile `/sahip-vitrin/[slug]`) Vitrin Düzenle ekranına geçirir ve resmi Google Merchant API v1 yerel envanterine iletilir. | `public_web/src/app/api/fatura-yayinla/route.ts` · `public_web/src/lib/googleMerchantLocalInventory.ts` |
| **9. Yayın Sonrası Sıfır-Şablon Otomatik Vitrin SEO, SSS, Rehber Yazısı ve İlçe-Marka Ağı** | 6 zorunlu sahiplik alanı (`isletmeAdi`, `kapakGorseli`, `whatsapp`, `adres`, `il`, `ilce`) tamamlanıp yayınlanan gerçek vitrinlerde `after()` arka plan görevinde `@google/genai` Interactions (`$0` web araması, ilçe tekrar-yasağı ve `previous_interaction_id` düzeltme turuyla) üzerinden mağaza rozeti, Google özeti, Hakkımızda, 4 yerel SSS (`FAQPage` JSON-LD), yerel rehber yazısı (`store_articles`) ve ürün SEO başlıkları üretilir; faturasız `"Vitrinimi Ürünlerime Göre Yenile"` (`/api/owner-seo-refresh`, `3/24s`, `store_working_drafts`) desteklenir, ilçe-marka yerel stok ağı yayınlanır ve `v/[slug]` saf ISR (`300 sn`) ile `/sahip-vitrin/[slug]` ayrılır (`#969`). | `public_web/src/lib/vitrinSeoPriz.ts` · `public_web/src/lib/blogAsistan.ts` · `public_web/src/app/api/owner-seo-refresh/route.ts` · `public_web/src/app/(site)/kesfet/yerel/[ilceSlug]/[markaSlug]/page.tsx` · `public_web/src/app/sitemap-yerel.xml/route.ts` |

## Tamamlanan Kilometre Taşları (`#977`–`#1000`, temel `dde4c471`)

| İş | Ne yaptı | Kod / kanıt |
|---|---|---|
| **`#977`** | 2 adımlı üretici site haritası hattı: marka OCR → `robots.txt`/`sitemap.xml` → harita eşleştirme; yalnız haritada çıkmayan engelsiz satırlara yedek arama. | `public_web/src/lib/faturaSiteHaritasi.ts` |
| **`#979` / `#983` / `#1000`** | Üretici telif uyar-kaldır kalkanı: `/telif-bildirimi` + `/api/copyright-takedown`; **48 saatlik yasal süre**; kurucu onayında yalnız paylaşımlı fatura R2 görseli silinip kaynak engellenir; esnafın ürünü, fiyatı, stoğu ve kendi fotoğrafları korunur. `#1000` kullanım şartları 1–11 madde sırasını ve 48 saat tutarlılığını sabitledi. | `public_web/src/lib/telifKalkani.ts` |
| **`#985`** | Çoklu sepet `2 Saat Rafta Ayırt` ile birleşti (`create_product_hold`, `v_expires_at := now() + interval '2 hours'`); işlem koşulları `/islem-rehberi` sayfasında. | `supabase/migrations/20261214140000_tek_kart_beden_birlestirme.sql` · `public_web/src/app/(site)/islem-rehberi/page.tsx` |
| **`#993` / `#995`** | Kurucu Esnaf Tarifesi: `shared/fiyatlandirma.json` tek kaynak, 4 katman (`tanisma` → `pasif_kartvizit` 10 ürün, `esnaf_vitrin`, `buyuyen_magaza`, `pro_magaza`), ek fatura paketleri ve **4 AI maliyet kalkanı** (fatura adet/satır, asistan mesajı, blog yazısı, SEO yenileme); atomik kota iadesi ve kilitlenmezlik zirhı. | `shared/fiyatlandirma.json` · `public_web/src/lib/fiyatlandirma.ts` |
| **`#997` / `#998`** | Mobil VixRex Asistan: kapak/görsel seçici modüler yerleşim; alan değişikliği canlı vitrine **`0ms` anlık senkron** (`vitrindeAnlikMetinYansit`) ile yansır. | `public_web/src/app/v/[slug]/hooks/useOwnerActions.ts` |
| **`#999`** | Fatura ürün listesinde fotoğraflı hazır kartlar üstte, fotoğraf bekleyen taslaklar altta; resmî `@google/genai` sebebi gösterilir ve esnaf raf fotoğrafıyla yayın kapısı açılır. | `public_web/src/app/v/[slug]/ProductCatalog.tsx` |
| **`#970`** | `46` vitrin alanı `21` kanonik alana indirildi. | `shared/vitrin_alanlari.json` |
| **`#969`** | Herkese açık `/v/[slug]` saf ISR (`300 sn`); sahip düzenleme yüzeyi `/sahip-vitrin/[slug]`. | `public_web/src/app/v/[slug]/page.tsx` |

---

## 2026 Dijital İz Mimarisi (SEO · AEO · GEO · AIO · SXO)

Hedef: her esnaf vitrinini işletmeye özel ürünleriyle tam teşekküllü kurumsal bir web sitesine dönüştürmek; üretici firmanın dijital izini de aynı altyapılarla güçlendirmek. Kargo ve online kasa/ödeme bilinçli ticari kararla kapsam dışıdır; hedef **sıcak fiziksel mağaza satışıdır** (`Açık Adres + Resmî Google Haritalar Yol Tarifi`, `2 Saat Rafta Ayırt`, `WhatsApp Stok/Beden Teyidi`).

### Resmî Google kuralları (Aralık 2026, doğrulanmış)

1. **AI Overviews / AI Mode** çekirdek arama sıralama ve kalite sistemleri üzerinedir; temel SEO geçerlidir. Google, AEO ve GEO etiketlerini ayrı mekanizma saymaz: "optimizing for generative AI search is optimizing for the search experience, and thus still SEO" (<https://developers.google.com/search/docs/appearance/ai-features>).
2. **"How to be heard within the AI search conversation"** (1 Aralık 2026): benzersiz uzmanlık içeriği, çok kipli (görsel/video) arama, sosyal/video platformlarda bulunma, sohbetlere gerçekten katılma ve doğrudan bağlantılar (Favorites, Search profili, bağlı uygulamalar) (<https://developers.google.com/search/blog/2026/12/the-ai-search-conversation>).
3. **`llms.txt`:** Google Arama resmî metni: "Google Search itself doesn't use them". Dosya zararsızdır ama sıralamaya etki etmez; Google için taranabilir HTML + `max-snippet:-1` + `max-image-preview:large` + Merchant Center + Google İşletme Profili esastır. `llms-full.txt` diğer AI botları için tamamlayıcı katmandır.
4. **Merchant listing:** `Product` + `Offer`; `availability` değerlerinde `InStoreOnly` resmen desteklenir; `mpn` üretici parça numarasıdır; `brand`, `gtin*`, `sku` ürün kimliğini kurar (<https://developers.google.com/search/docs/appearance/structured-data/merchant-listing>).
5. **Product variants:** `ProductGroup` + `hasVariant` + `variesBy` + `productGroupID`; her varyantın benzersiz kimliği (`sku`/`gtin`) zorunludur; marka grup düzeyinde verilebilir (<https://developers.google.com/search/docs/appearance/structured-data/product-variants>).
6. **Yinelenen içerik / URL yapısı:** açıklayıcı, az parametreli URL; kopya içerik taranma kaynağını israf eder (<https://developers.google.com/search/docs/crawling-indexing/url-structure>).
7. **FAQPage:** Haziran 2026'da FAQ zengin sonucu belgeleri kaldırıldı; yıldızlı FAQ zengin sonucu artık gösterilmiyor. Görünür `h2/h3` soru başlığı + ilk 2 satırda net yanıt kullanıcı ve AI özellikleri için değerlidir.
8. **Görsel site haritası:** `image:image` / `image:loc` (<https://developers.google.com/search/docs/crawling-indexing/sitemaps/image-sitemaps>).
9. **Merchant Center ücretsiz yerel ürün listelemeleri:** online checkout/ödeme seçeneği ve kargo bilgisi **zorunlu değildir**; fiziksel mağaza ve mağazada satın alma/teslim şarttır (<https://support.google.com/merchants/answer/3271956>).

### Beş katman ve VixRex karşılığı

Bu beş etiket VixRex'in planlama adlarıdır; Google'ın resmî taksonomisi değildir (Google Arama için AEO/GEO da SEO'dur).

| Katman | Anlamı | VixRex'teki karşılığı |
|---|---|---|
| **SEO** | Klasik arama görünürlüğü | Taranabilir HTML, `Product`/`Offer`/`ProductGroup`, görsel site haritası, ISR `300 sn`, ilçe-marka yerel ağı |
| **AEO** | Cevap motoru için netleşme | `h2/h3` soru başlığı + ilk 2 satırda yanıt; SSS; kartta "hangi ürün, hangi mağaza, hangi adres" tek bakışta |
| **GEO** | Üretken motorlarda anılma | Özgün esnaf bağlamı (mahalle, raf, gerçek stok); kopya körlüğünü önleyen sayfa başına gerçek veri |
| **AIO** | AI sistemlerine hazırlık | `llms.txt` gerçeği + `llms-full.txt` (diğer botlar), yapısal veri, `manufacturer`/`GTIN` varlık bağı, `max-snippet:-1`, `max-image-preview:large` |
| **SXO** | Arama deneyimi optimizasyonu | `390/768/1280 px`, WCAG 2.2 `4.5:1`, `#147DFF`/`#050B1A`, hızlı yol tarifi, raf durumu, tek ana eylem |

### Esnaf + üretici dijital izi

- **Esnaf:** kendi mağazası, rafı, fiyatı ve açık adresiyle özgünleşir; üretici metnini kopyalamaz.
- **Üretici:** doğrulanmış `manufacturer` + `GTIN`/`MPN` + `brand` varlık bağıyla güçlenir; Kural 32 ticari sırları esnaf vitrinine veya dış beslemeye sızmaz.
- **Kanıt cümlesi:** üretici firmalara dijital izlerini bu altyapılarla, kopya körlüğüne düşmeden ve ticari sırları sızdırmadan güçlendirdiğimiz gösterilir.

---

## Güvenlik ve Hukuk Sınırları

> **Not (`2026-12-23`):** Eski el yapımı kümeleme, yedek servis, el yapımı izin/barkod tabloları ve `/uretici-pilot` (`#971`) kurucu kararıyla tamamen sökülmüştür; fatura hattında `file_search` karışımı `Kural 38` ile yasaktır. Kurucunun aktif sohbet talimatı en üst kuraldır. Kod değişikliklerinde korunması gereken dar hukuki/güvenlik omurgaları şunlardır:

| Korunan Hukuki / Güvenlik Omurgası | Kapsam | Kural |
|---|---|---|
| **1. Kural 32 Ticari Sır Temizliği** | `kural32MetinTemizle`, `kural32UrunKoduTemizle`, `kural32NesneTemizle` (`faturaUrunHazirlama.ts`) | 4 sütunlu ticari sır (tedarikçi/esnaf VKN-TCKN-IBAN-adres, fatura ETTN/seri no, özel iskonto/vade) dışarı sızdırılmaz; sayısal `unit_price` esnaf panelinde kâr marjı hesabında açık tutulur, müşteri vitrininde gizlenir. |
| **2. Atomik Fatura Yayın Kapısı ve Resmi Google İzolasyonu** | `/api/fatura-yayinla`, SQL `publish_invoice_product`, `googleMerchantLocalInventory.ts` | Esnaf satış fiyatını ve kart onayını tamamlamadan hiçbir fatura taslağı müşteriye görünür olmaz; mağazalar resmi Google Merchant API v1 alt hesap/mağaza kodu (`VIXREX-8HEX`) yapısıyla izole edilir. |
| **3. SSRF, Tek Konum Vekili ve R2 Maliyet Kalkanı** | `faturaGorsel.ts`, `gorselDepo.ts`, `gorselSikistir.ts`, `/api/location/reverse-geocode` | İç ağ/özel IP adreslerine görsel indirme isteği açılmaz; görseller tek R2/depo adaptörü üzerinden uzun ömürlü önbellekle yazılır; web ve mobil GPS konum çözümlemesi hız sınırlı ve önbellekli `/api/location/reverse-geocode` OSM Nominatim vekilinden geçer. |
| **4. Resmî Ürün Görseline Sıfır Müdahale (`1–3` orijinal görsel, piksel/zemin boyama yasağı) & 2026 KVKK Başvurusu** | `faturaGorsel.ts`, `AGENTS.md` (Z.0.0), `public_web/src/app/(site)/kvkk-basvuru-formu/page.tsx` | Resmî üretici sayfasından alınan `1–3` orijinal görselin baytlarına, URL parametrelerine veya ön/arka zeminine piksel okuyucu/zemin boyama müdahalesi yapılamaz (`0` görselli satıra `"kanitli"` damgası vurulmaz). |

---

## Bağlı Platformlar ve API Uçları

### Proje / Bağlantı Kanıtları

| İlişki | Kaynak / Kimlik | Yetki / Kritik Sınır |
|---|---|---|
| GitHub → Vercel `vixrex-public` | Proje kimliği `prj_dCMDIaefrTHg6ysiUDT7veiWI52h` (`public_web/`, bölge `fra1`) | Canlı `vixrex.com` yayını buradandır; Frankfurt (`fra1`) tek sunucu bölgesi ve `deploy-info.json` ile ölçülür |
| GitHub → Vercel `vixrex-app` | Proje kimliği `prj_AfdnDnAcIwSCaJuBoCQh1TP1GvWR` (`lib/`) | Flutter kabuğu; test adresi olarak `vixrex-public` yerine verilmez (Kural 19) |
| GitHub Actions → Google Play Console | `com.vixrex.app` (`1.0.1` / `10025`, `production`) · `.github/scripts/publish_google_play.py` | İmzalı AAB ve Türkçe sürüm notu (`whatsnew-tr-TR.txt`) resmî Google Play Developer API v3 ile doğrudan yayınlanır; App Links `/.well-known/assetlinks.json` üzerinden doğrulanır |
| Vercel `vixrex-public` → Google Gemini | `public_web/src/lib/faturaPriz.ts`, `vixrexAsistanPriz.ts`, `vitrinSeoPriz.ts`, `blogAsistan.ts` (`@google/genai` SDK) | Tek resmî Interactions API: fatura okuma (`google_search` + `url_context` + `gemini-decision-1` logo kalkanı, `Kural 38`), sahip asistanı (`21` vitrin alan şeması, `#970`) ve yayın sonrası `$0` web aramalı sıfır-şablon vitrin SEO/SSS/rehber |
| Vercel `vixrex-public` → Google Merchant & GBP | `public_web/src/lib/googleMerchantLocalInventory.ts` | Resmî Google Merchant API v1 (`VIXREX-8HEX` `storeCode`) ve Google Business Profile API v1 eşitlemesi |
| Vercel `vixrex-public` → Supabase | `public_web/src/lib/supabaseAdmin.ts` | `SUPABASE_SERVICE_ROLE_KEY` yalnız sunucudadır; tarayıcıya verilmez |
| Vercel `vixrex-public` → Cloudflare R2 | `public_web/src/lib/gorselDepo.ts` (`cdn.vixrex.com`) | R2 ortam değişkenleri tam tanımlıysa SigV4 ile R2'ye yazar; hepsi boşsa Supabase `shelf-images` yedeği aktiftir |
| Web & Mobil → Konum Vekili | `public_web/src/app/api/location/reverse-geocode/route.ts` · `lib/services/location_service.dart` | Tek tık nokta atışı GPS koordinatından hız sınırlı ve önbellekli OSM Nominatim açık adres çözümlemesi |
| Ajan → Vercel / Supabase / Graphify | `.mcp.json` | MCP tanımı salt okunur bağlantı haritasıdır; aktif oturum kanıtı ayrı ölçülür |

### Fatura, Asistan, İçerik, Google Eşitleme ve Konum Hattı API Uçları

- `/api/fatura-oku` (`public_web/src/app/api/fatura-oku/route.ts`) — Fatura görseli/PDF yükleme, kota, parmak izi ve `@google/genai` arka plan işlemi başlatma
- `/api/fatura-islem` (`public_web/src/app/api/fatura-islem/route.ts`) — İşlem durumu sorgulama, taslak raporu döndürme ve esnaf satır seçimlerini kaydetme
- `/api/fatura-okuyucu-durumu` (`public_web/src/app/api/fatura-okuyucu-durumu/route.ts`) — Gemini API anahtarı hazır mı kontrolü (sır sızdırmaz)
- `/api/fatura-eslestirme` (`public_web/src/app/api/fatura-eslestirme/route.ts`) — Mevcut mağaza ürünüyle birleştirme/yeni kart ayırma kararı
- `/api/fatura-satir-duzelt` (`public_web/src/app/api/fatura-satir-duzelt/route.ts`) — Fatura satır düzeltme
- `/api/fatura-alisveris-teyit` (`public_web/src/app/api/fatura-alisveris-teyit/route.ts`) — Alışveriş/işlem teyit ucu
- `/api/fatura-yayinla` (`public_web/src/app/api/fatura-yayinla/route.ts`) — Fatura ürünlerini SQL yayın kapısından geçirip doğrudan Vitrin Düzenle (`/v/[slug]?editor=1&fatura=1`) akışına, resmi Google Merchant yerel envanterine ve arka plan vitrin SEO prizine çıkarma
- `/api/owner-assistant-nlu` (`public_web/src/app/api/owner-assistant-nlu/route.ts`) — Sahip modundaki vitrin üstü düzenleme asistanı NLU ucu (`vixrexAsistanPriz.ts`, `21` vitrin alan şeması, saatlik kota); herkese açık `v/[slug]` saf ISR (`300 sn`) iken sahip düzenleme yüzeyi `/sahip-vitrin/[slug]` (`force-dynamic`) üzerinden servis edilir (`#969`)
- `/api/owner-seo-refresh` (`public_web/src/app/api/owner-seo-refresh/route.ts`) — Faturasız `"Vitrinimi Ürünlerime Göre Yenile"` ucu (`vitrinSeoPriz.ts`, `3/24s` kota, `store_working_drafts`)
- `/api/articles/assistant` (`public_web/src/app/api/articles/assistant/route.ts`) — Mağaza yerel rehber/yazı konusu ve taslağı üretim ucu (`blogAsistan.ts`)
- `/api/account/google-business-sync` (`public_web/src/app/api/account/google-business-sync/route.ts`) — Tek tık Google Business Profile API v1 ve Google Merchant API v1 yerel envanter eşitleme ucu
- `/api/location/reverse-geocode` (`public_web/src/app/api/location/reverse-geocode/route.ts`) — Web ve Flutter için tek tık GPS ters coğrafi kodlama (OSM Nominatim sunucu vekili)
- `/api/copyright-takedown` (`public_web/src/app/api/copyright-takedown/route.ts`) — Üretici telif uyar-kaldır başvurusu; 48 saatlik yasal süre, takip numarası ve kurucu onayıyla yalnız paylaşımlı R2 görselinin kaldırılması (`#979`, `#983`, `#1000`)
- `/telif-bildirimi` (`public_web/src/app/(site)/telif-bildirimi/page.tsx`) — Hak sahibinin takip numaralı başvuru sayfası

---

## Ortam Değişkeni Envanteri (Yalnız ADLAR — Değer Asla Yazılmaz)

| Değişken Adı (değer YOK) | Nerede Kullanılır? | İşlev (Sade Türkçe) |
|---|---|---|
| `GEMINI_API_KEY` | `public_web/src/lib/faturaPrizAyarlari.ts` (`vixrex-public` sunucu / `.env.local`) | Resmî Google Gemini (`@google/genai`) fatura okuma ve kart oluşturma anahtarı |
| `GOOGLE_API_KEY` | `public_web/src/lib/faturaPrizAyarlari.ts` | `GEMINI_API_KEY` tanımlı değilse kullanılan alternatif Google API anahtarı |
| `GEMINI_FATURA_MODEL` | `public_web/src/lib/faturaPrizAyarlari.ts` | Fatura okumada kullanılacak Gemini model adı (boşsa varsayılan: `gemini-4-hydrogen`) |
| `GEMINI_KARAR_MODEL` | `public_web/src/lib/faturaPrizAyarlari.ts` | Fatura görsel logo kalkanında (`decisions.create`) kullanılacak karar modeli adı (boşsa varsayılan: `gemini-decision-1`) |
| `GEMINI_FATURA_TIMEOUT_MS` | `public_web/src/lib/faturaPrizAyarlari.ts` | Gemini Interactions fatura zaman aşımı (ms; `10000`–`300000`, varsayılan `30000`) |
| `GEMINI_ASISTAN_MODEL` | `public_web/src/lib/vixrexAsistanPriz.ts` | Sahip asistanında kullanılacak Gemini model adı (boşsa varsayılan: `gemini-4-hydrogen`) |
| `GEMINI_ASISTAN_TIMEOUT_MS` | `public_web/src/lib/vixrexAsistanPriz.ts` | Sahip asistanı Gemini Interactions zaman aşımı (ms; `4000`–`30000`, varsayılan `12000`) |
| `GEMINI_VITRIN_SEO_MODEL` | `public_web/src/lib/vitrinSeoPriz.ts`, `blogAsistan.ts` | Yayın sonrası vitrin SEO/SSS ve rehber yazısı prizinde kullanılacak Gemini model adı (boşsa `GEMINI_ASISTAN_MODEL` veya `gemini-4-hydrogen`) |
| `GEMINI_FILE_SEARCH_STORE_NAMES` | Yalnız ayrılmış ortam adı (fatura hattında `Kural 38` gereği kullanılmaz) | Fatura hattında `file_search` kaldırılmıştır; eski virgülle ayrılmış katalog deposu adıdır |
| `GEMINI_FATURA_TALIMAT` | `public_web/src/lib/faturaPriz.ts` | İstenirse temel sistem talimatını geçersiz kılma metni |
| `GEMINI_FATURA_EK_TALIMAT` | `public_web/src/lib/faturaPriz.ts` | Temel sistem talimatının sonuna eklenecek opsiyonel ek talimat metni |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | `.github/workflows/android-apk.yml` · `.github/scripts/publish_google_play.py` | Google Play Developer API v3 üzerinden imzalı AAB ve Türkçe sürüm notu dağıtım anahtarı |
| `SUPABASE_SERVICE_ROLE_KEY` | `public_web/src/lib/supabaseAdmin.ts` | Ayrıcalıklı sunucu veritabanı anahtarı; tarayıcıya **asla** verilmez |
| `SUPABASE_URL` | Her iki Vercel projesi (`vixrex-public`, `vixrex-app`) | Supabase proje adresi |
| `SUPABASE_PUBLISHABLE_KEY` | Her iki Vercel projesi | Normal istemci erişimi (RLS kurallarına tabi) |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `vixrex-public` | Tarayıcıya açık uyumluluk değişkenleri (RLS gerekli) |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET_NAME` / `R2_PUBLIC_URL` / `NEXT_PUBLIC_R2_PUBLIC_URL` | `public_web/src/lib/gorselDepo.ts`, `productImagePolicy.ts`, `next.config.ts` | Cloudflare R2 görsel deposu değişkenleri (`cdn.vixrex.com`) |

# Vixrex platform ve bağlantı navigasyonu (Tek Adres Canlı Harita)

> **Güncel bağlantı envanteri (`2026-12-08`), salt okunur tespit.** Temel kod tabanı: `5a43c85`. Bu belge canlı fatura işleminin veya canlı Gemini kotalarının çalışma kanıtı değildir; yalnız kodda doğrulanan bağlantıları ve kuralları gösterir. Kurucunun aktif sohbet talimatı bu belgedeki tüm sınırlardan üstündür ([AGENTS.md](../AGENTS.md)). Makinece okunabilir eşlikçi: [platform-baglanti-haritasi.json](platform-baglanti-haritasi.json).

---

## Ajan için ilk yönlendirme

1. Önce [Ajan Başlangıç Haritası](AJAN-BASLANGIC.md) ve [AGENTS.md](../AGENTS.md) kurallarını oku.
2. **Kod** için GitHub'daki hedef dalın commit'ini; **canlı** için Vercel üretim `deploy-info.json` kaydını; **veritabanı (DB)** için Supabase canlı ölçümünü ayrı ölç. Bunları aynı kabul etme.
3. Bu dosyadaki değişken **adları** yol göstericidir; **hiçbir anahtar değeri, jeton, müşteri faturası, VKN/TCKN, adres veya telefon buraya yazılmaz** (Kural 6).
4. Fatura hattında el yapımı kümeleme, parçalama, el yapımı retry, bayt-ofset/adres süzgeci ve OpenRouter yedek hattı **kaldırılmıştır**; yalnızca resmî `@google/genai` SDK (`interactions.create` / `interactions.get` / `interactions.delete`), Kural 32 ticari sır temizliği ve telif kalkanı kullanılır.
5. Yeni paralel harita/özet belgesi açma (Kural 36); değişiklikler yalnız bu tek adreste güncellenir.

---

## 9 Adımlı Uçtan Uca Platform Zinciri (Faturadan Vitrine)

```text
[1] Web / Mobil Giriş (/api/fatura-oku)
     │  En fazla 3 sayfa, toplam 4 MB; JPG/PNG/WebP/PDF gerçek dosya bayt kontrolü
     ▼
[2] Yetki, Kota ve Parmak İzi Kilidi
     │  Sahip çerezi/editToken + saatlik 30 istek kotası (fail-closed) + SHA-256 parmak izi
     ▼
[3] TEK RESMÎ HAT: Google Gemini (@google/genai Interactions API)
     │  interactions.create (background: true) + yerleşik attempt-count-backoff retry
     │  system_instruction + google_search + url_context + (opsiyonel file_search)
     ▼
[4] Kural 32 Ticari Sır Temizliği (4 Sütunlu Maskeleme)
     │  VKN/TCKN/IBAN/adres/fatura no/özel iskonto kazınır; sayısal alış fiyatı korunur
     ▼
[5] Supabase Veritabanı Kalıcı Kaydı
     │  invoice_jobs + invoice_job_lines + invoice_image_rights + ürün kimlik/beden eşlemesi
     ▼
[6] Paralel Taslak Hazırlama + Görsel İşleme (sharp -> Cloudflare R2 / shelf-images)
     │  Görseller SSRF kalkanıyla indirilip sıkıştırılır; tüm yeni kartlar gizli taslaktır
     ▼
[7] Esnaf Kontrol Masası (/api/fatura-islem ve yardımcıları)
     │  Esnaf satış fiyatı, stok, kategori ve kendi görsellerini onaylar
     ▼
[8] B2B Üretici İzin Köprüsü (/api/izin-talebi ve /izin-talebi/[token])
     │  Üretici/marka 64 haneli tek kullanımlık bağlantıyla görsel/veri izni verir (30 gün)
     ▼
[9] Yayın Kapısı ve Canlı Vitrin Fail-Closed Telif Kalkanı (/api/fatura-yayinla -> publish_invoice_product)
      İzin varsa vitrinde görünür (yayinda); izin yoksa kilitli bekler (hazir) ve tüketici vitrininde maskelenir
```

### Adımların Teknik ve Sade Karşılıkları

| Adım | Ne olur? (Sade Türkçe) | Kod / Veritabanı Kanıtı |
|---|---|---|
| **1. Web / Mobil Giriş** | Esnaf web panelinden veya Flutter mobil uygulamadan en fazla 3 sayfa (toplam 4 MB) fatura fotoğrafı veya PDF gönderir. Dosya uzantısına değil, dosya başındaki gerçek baytlara bakılır. | `public_web/src/app/api/fatura-oku/route.ts` |
| **2. Yetki, Kota ve Parmak İzi** | Mağaza sahibi çerezi veya mobil düzenleme anahtarı doğrulanır. Saatlik 30 istek sınırı (`consume_assistant_request`) çalışmıyorsa sistem güvenlik gereği 503 ile durur (**fail-closed**). Aynı fatura yeniden yüklenirse SHA-256 parmak izi mevcut sonucu döndürür. | `public_web/src/app/api/fatura-oku/route.ts` |
| **3. Resmi `@google/genai` Interactions API** | Sistem doğrudan resmi `@google/genai` SDK (`GoogleGenAI`) üzerinden tek bir `interactions.create` çağrısı açar. SDK'nın kendi yerleşik `attempt-count-backoff` retry motoru geçici `429/502/503/504` hatalarını yönetir; `google_search`, `url_context` ve tanımlıysa `file_search` araçlarıyla fatura satırlarını ve resmî üretici kartlarını tek geçişte üretir ve `usage.grounding_tool_count` ile arama sayısını ve aşım maliyetini kaydeder. | `public_web/src/lib/faturaPriz.ts` · `public_web/src/lib/faturaArkaPlanIslemi.ts` |
| **4. Kural 32 Ticari Sır Temizliği** | Dönen metin ve nesneler `kural32MetinTemizle` / `kural32NesneTemizle` filtresinden geçer; 4 sütunlu ticari sırlar (toptancı/alıcı kimliği, VKN/TCKN, IBAN, fatura kimliği, özel iskonto/vade) kazınır, kâr marjı için sayısal alış fiyatı (`unit_price`) korunur. | `public_web/src/lib/faturaUrunHazirlama.ts` |
| **5. Supabase DB Kaydı** | Fatura işlemi (`invoice_jobs`), satırlar (`invoice_job_lines`) ve görsel hak kayıtları (`invoice_image_rights`) kaydedilir. Farklı beden/varyantlar `save_invoice_product` RPC'si içinde ayrıştırılır. | `public_web/src/lib/faturaIslemKaydi.ts` · `supabase/migrations/20261113224000_fatura_kimlik_beden_ek.sql` |
| **6. Paralel Taslak + `sharp` + R2 / `shelf-images`** | Satırlar paralel olarak ürün taslağına dönüştürülür. Görseller SSRF korumalı `faturaGorsel.ts` ve `sharp` ile doğrulanıp `gorselDepo.ts` üzerinden Cloudflare R2'ye (veya `shelf-images` yedeğine) yüklenir. Yeni kartlar `is_visible = false` olarak açılır. | `public_web/src/lib/faturaOtomatikTaslakKaydi.ts` · `public_web/src/lib/faturaGorsel.ts` · `public_web/src/lib/gorselDepo.ts` |
| **7. Esnaf Kontrol Masası** | Esnaf kendi panelinde taslakları görür, satış fiyatını/stoğunu düzenler, isterse kendi çektiği ürün fotoğrafını yükler ve bilgileri onaylar. | `public_web/src/app/api/fatura-islem/route.ts` · `public_web/src/app/api/fatura-okuyucu-durumu/route.ts` |
| **8. B2B Üretici İzin Köprüsü** | Esnaf üretici/markadan resmî görsel ve veri izni istemek için `/api/izin-talebi` üzerinden 64 haneli gizli token içeren 30 gün geçerli bir bağlantı üretir; üretici `/izin-talebi/[token]` sayfasından onay veya ret verir. | `public_web/src/app/api/izin-talebi/route.ts` · `public_web/src/app/izin-talebi/[token]/page.tsx` |
| **9. Yayın Kapısı ve Telif Kalkanı** | `/api/fatura-yayinla` ve SQL `publish_invoice_product` RPC'si görsel hakkını denetler. İzin doğrulanmamışsa ürün **`hazir`** bekler (`is_visible = false`) ve tüketici vitrininde `CatalogProductImage` / `telif-kalkani` arkasında gizlenir. | `public_web/src/app/api/fatura-yayinla/route.ts` · `public_web/src/lib/faturaGorselHakDenetimi.ts` · `public_web/src/app/v/[slug]/ProductCatalog.tsx` |

---

## Güvenlik ve Hukuk Sınırları (Eski "Dokunulmaz Fatura Kodu" Kilidi Kaldırıldı)

> **Not (`2026-12-07`):** Eski 26 fatura dosyasını ve OpenRouter yedeğini "Kırmızı Bölge — Dokunulmayacaklar" olarak kilitleyen eski madde kurucu kararıyla kaldırılmıştır. Kurucunun aktif sohbet talimatı en üst kuraldır. Kod değişikliklerinde korunması gereken dar hukuki/güvenlik omurgaları şunlardır:

| Korunan Hukuki / Güvenlik Omurgası | Kapsam | Kural |
|---|---|---|
| **1. Kural 32 Ticari Sır Temizliği** | `kural32MetinTemizle`, `kural32UrunKoduTemizle`, `kural32NesneTemizle` (`faturaUrunHazirlama.ts`) | 4 sütunlu ticari sır (tedarikçi/esnaf VKN-TCKN-IBAN-adres, fatura ETTN/seri no, özel iskonto/vade) dışarı sızdırılmaz; sayısal `unit_price` iç kâr marjı hesabında korunur. |
| **2. Fail-Closed Telif Kalkanı ve B2B İzin Köprüsü** | `faturaGorselHakDenetimi.ts`, `ProductCatalog.tsx (`CatalogProductImage`)`, `/api/fatura-yayinla`, `/api/izin-talebi`, SQL `publish_invoice_product` | Üretici izni doğrulanmamış veya `unknown`/`denied` durumundaki görseller tüketici vitrininde asla açık gösterilmez; esnaf kendi kontrol masasında taslağını görür. |
| **3. SSRF ve R2 Maliyet Kalkanı** | `faturaGorsel.ts`, `gorselDepo.ts`, `gorselSikistir.ts` | İç ağ/özel IP adreslerine görsel indirme isteği açılmaz; görseller tek R2/depo adaptörü üzerinden uzun ömürlü önbellekle yazılır. |

---

## Bağlı Platformlar ve API Uçları

### Proje / Bağlantı Kanıtları

| İlişki | Kaynak / Kimlik | Yetki / Kritik Sınır |
|---|---|---|
| GitHub → Vercel `vixrex-public` | Proje kimliği `prj_dCMDIaefrTHg6ysiUDT7veiWI52h` (`public_web/`) | Canlı `vixrex.com` yayını buradandır; `deploy-info.json` ile ölçülür |
| GitHub → Vercel `vixrex-app` | Proje kimliği `prj_AfdnDnAcIwSCaJuBoCQh1TP1GvWR` (`lib/`) | Flutter kabuğu; test adresi olarak `vixrex-public` yerine verilmez (Kural 19) |
| Vercel `vixrex-public` → Google Gemini | `public_web/src/lib/faturaPriz.ts` (`@google/genai` SDK) | Tek resmî fatura okuma + `google_search` + `url_context` (+ `file_search`) |
| Vercel `vixrex-public` → Supabase | `public_web/src/lib/supabaseAdmin.ts` | `SUPABASE_SERVICE_ROLE_KEY` yalnız sunucudadır; tarayıcıya verilmez |
| Vercel `vixrex-public` → Cloudflare R2 | `public_web/src/lib/gorselDepo.ts` | R2 ortam değişkenleri tam tanımlıysa SigV4 ile R2'ye yazar; hepsi boşsa Supabase `shelf-images` yedeği aktiftir |
| Ajan → Vercel / Supabase / Graphify | `.mcp.json` | MCP tanımı salt okunur bağlantı haritasıdır; aktif oturum kanıtı ayrı ölçülür |

### Fatura ve İzin Hattı API Uçları

- `/api/fatura-oku` (`public_web/src/app/api/fatura-oku/route.ts`) — Fatura görseli/PDF yükleme, kota, parmak izi ve `@google/genai` arka plan işlemi başlatma
- `/api/fatura-islem` (`public_web/src/app/api/fatura-islem/route.ts`) — İşlem durumu sorgulama, taslak raporu döndürme ve esnaf satır seçimlerini kaydetme
- `/api/fatura-okuyucu-durumu` (`public_web/src/app/api/fatura-okuyucu-durumu/route.ts`) — Gemini API anahtarı hazır mı kontrolü (sır sızdırmaz)
- `/api/fatura-eslestirme` (`public_web/src/app/api/fatura-eslestirme/route.ts`) — Mevcut mağaza ürünüyle birleştirme/yeni kart ayırma kararı
- `/api/fatura-satir-duzelt` (`public_web/src/app/api/fatura-satir-duzelt/route.ts`) — Fatura satır düzeltme
- `/api/fatura-alisveris-teyit` (`public_web/src/app/api/fatura-alisveris-teyit/route.ts`) — Alışveriş/işlem teyit ucu
- `/api/fatura-yayinla` (`public_web/src/app/api/fatura-yayinla/route.ts`) — Fatura ürünlerini SQL yayın kapısından geçirip vitrine çıkarma veya `hazir` bekletme
- `/api/izin-talebi` (`public_web/src/app/api/izin-talebi/route.ts`) ve sayfa `/izin-talebi/[token]` (`public_web/src/app/izin-talebi/[token]/page.tsx`) — Üretici görsel/veri izin bağlantısı oluşturma ve onaylama

---

## Ortam Değişkeni Envanteri (Yalnız ADLAR — Değer Asla Yazılmaz)

| Değişken Adı (değer YOK) | Nerede Kullanılır? | İşlev (Sade Türkçe) |
|---|---|---|
| `GEMINI_API_KEY` | `public_web/src/lib/faturaPrizAyarlari.ts` (`vixrex-public` sunucu / `.env.local`) | Resmî Google Gemini (`@google/genai`) fatura okuma ve kart oluşturma anahtarı |
| `GOOGLE_API_KEY` | `public_web/src/lib/faturaPrizAyarlari.ts` | `GEMINI_API_KEY` tanımlı değilse kullanılan alternatif Google API anahtarı |
| `GEMINI_FATURA_MODEL` | `public_web/src/lib/faturaPrizAyarlari.ts` | Kullanılacak Gemini model adı (boşsa varsayılan: `gemini-4-hydrogen`) |
| `GEMINI_FATURA_TIMEOUT_MS` | `public_web/src/lib/faturaPrizAyarlari.ts` | Gemini Interactions zaman aşımı (ms; `10000`–`300000`, varsayılan `30000`) |
| `GEMINI_FILE_SEARCH_STORE_NAMES` | `public_web/src/lib/faturaPriz.ts` | Virgülle ayrılmış opsiyonel Google File Search katalog deposu adları |
| `GEMINI_FATURA_TALIMAT` | `public_web/src/lib/faturaPriz.ts` | İstenirse temel sistem talimatını geçersiz kılma metni |
| `GEMINI_FATURA_EK_TALIMAT` | `public_web/src/lib/faturaPriz.ts` | Temel sistem talimatının sonuna eklenecek opsiyonel ek talimat metni |
| `SUPABASE_SERVICE_ROLE_KEY` | `public_web/src/lib/supabaseAdmin.ts` | Ayrıcalıklı sunucu veritabanı anahtarı; tarayıcıya **asla** verilmez |
| `SUPABASE_URL` | Her iki Vercel projesi (`vixrex-public`, `vixrex-app`) | Supabase proje adresi |
| `SUPABASE_PUBLISHABLE_KEY` | Her iki Vercel projesi | Normal istemci erişimi (RLS kurallarına tabi) |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `vixrex-public` | Tarayıcıya açık uyumluluk değişkenleri (RLS gerekli) |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET_NAME` / `R2_PUBLIC_URL` / `NEXT_PUBLIC_R2_PUBLIC_URL` | `public_web/src/lib/gorselDepo.ts`, `productImagePolicy.ts`, `next.config.ts` | Cloudflare R2 görsel deposu değişkenleri |

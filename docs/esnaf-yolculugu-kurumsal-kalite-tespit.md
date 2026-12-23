# Esnaf yolculuğu — kurumsal kalite tespiti

## 2026-12-23 Güncel Durum Eşitlemesi (`dde4c471` / `#1000`)

Bu bölüm, aşağıdaki 2026-10-27 ölçümünün **güncel karşılığıdır**. Gövde tarihsel
kayıt olarak korunur; güncel durum için bu bölüm esastır.

| Konu | 2026-10-27 ölçümü | 2026-12-23 gerçeği |
|---|---|---|
| Vitrin alanları | 46 alan, 8/46 dolu (%17) | **21 kanonik alan** (`shared/vitrin_alanlari.json`, `#970`); esnaf dili ve tek şema |
| Yayın için zorunlu adımlar | Belirsiz | **6 zorunlu adım:** `isletmeAdi`, `kapakGorseli`, `whatsapp`, `adres`, `il`, `ilce` |
| Sahte puan | "4.9 (128 değerlendirme)" görünüyordu (K1) | **Söküldü**; gerçek veri yoksa puan yok (DESIGN.md §6.3) |
| Mobil asistan ↔ canlı vitrin | Elle "Canlı sürümü al" (T1) | **`#997`/`#998`: `0ms` anlık senkron** (`vitrindeAnlikMetinYansit`); alan değişikliği canlı vitrine anında yansır |
| Fatura hazır/taslak | Karışık | **`#999`:** fotoğraflı hazır kartlar üstte, fotoğraf bekleyen taslaklar altta + resmî `@google/genai` sebebi + esnaf raf fotoğrafıyla yayın kapısı |

**Uçtan uca hedef yolculuk (tam hedef, daraltılmaz):**

1. **Fatura:** esnaf fatura fotoğrafını yükler; resmî `@google/genai` hattı satırları
   ve resmî üretici görsellerini çıkarır (Kural 32 temizliğiyle).
2. **Ürün kartı:** hazır kartlar üstte, fotoğraf bekleyenler altta; her kart
   gerçek varyant, fiyat, stok ve üretici kimliği taşır.
3. **Yayınla + 6 zorunlu adım:** esnaf `Yayınla` der; eksikse yalnız eksik adım sorulur.
4. **Ürün bazında açık adresli vitrin:** her ürün kartında mağaza konumu, açık
   sokak adresi, `Rafta Hazır`, resmî Google Maps yol tarifi, `2 Saat Rafta Ayırt`
   ve WhatsApp teyidi.
5. **Kurumsal web sitesi:** Rehber/Blog (`store_articles`), Hakkımızda, SSS ve
   5 katmanlı dijital görünürlük (**SEO · AEO · GEO · AIO · SXO**) altyapısıyla
   her vitrin işletmeye özel tam bir site olur.
6. **Üretici dijital iz kanıtı:** doğrulanmış `manufacturer` + `GTIN`/`MPN` varlık
   bağı; üretici firmanın dijital izi güçlenir, ticari sır sızmaz.

> Not: aşağıdaki gövde 2026-10-27 canlı ölçümüdür (`8c162aa7`). K1'deki sahte puan
> sorusu yukarıdaki eşitlemeyle kapanmıştır; diğer maddeler tarihsel bulgu olarak okunur.

Tarih: 2026-10-27. Ölçüm: canlı vixrex.com (commit `8c162aa7`), DENEME 5 vitrini
(`v/deneme-5-mvps6i4j`, GİYİM / Ümraniye), esnaf hesabıyla gerçek ekranlar gezilerek.
Bu bir ölçüm raporudur, plan değildir. Bilinmeyenler "ölçülmedi" diye yazılıdır.

## Yolculuk haritası (adım → durum)

| Adım | Durum | Not |
|---|---|---|
| Vitrin oluşturma | Çalışıyor | DENEME 5 canlı, taslak durumunda |
| Vitrin özelleştirme (editör + Asistan) | Çalışıyor ama tıkanıklı | 8/46 alan dolu, %17 hazır, Aşama 1/3 (bkz. T2, K6) |
| Ürün yönetimi | Çalışıyor | Boş durum temiz; 5 ayrı ekleme yolu var (bkz. T4) |
| Fatura → ürün kartı | Yükleme sonrası ekranlar ölçülmedi | Zincir kodda canlı; DENEME 5'te canlı koşu henüz yapılmadı (bkz. F1) |
| Müşteri görünümü | Kısmen | Hero + iletişim + harita var; tüm bölümler boş (bkz. T2) |

## Tıkanıklıklar (akışta durduran / kafayı karıştıran)

- **T1 — Taslak ile canlı sürüm uyuşmazlığı.** Editörde turuncu bant:
  "Canlı vitrin değişmiş — burada gördüğün eski hâli" + elle "Canlı sürümü al" düğmesi.
  Esnaf hangi hâlin gerçek olduğunu bilmiyor; senkron elle yapılıyor.
- **T2 — Vitrin kurulurken dışarıya boş görünüyor.** 46 alanın 8'i dolu; tüm bölümler
  "müşteriye görünmüyor" etiketli. Esnaf emek verirken vitrininin hiçbir şey
  göstermediğini görüyor; hazır olma hissi yok. (Müşteri tarafında hero + adres +
  WhatsApp + harita dışında bölüm yok.)
- **T3 — Fatura akışında beklenti yönetimi yok.** Tek cümle var: "Fotoğrafı yükle.
  Kartlar hazırlanır. Satış fiyatını yazıp yayınlarsın." İşlem süresi (araştırma
  adımı uzun) ve maliyet önceden söylenmiyor; akış içi ekranlar ancak yüklemeden
  sonra görülüyor. Para sayacı / süre bütçesi göstergesi arayüzde ayrıca sunulmuyor.
- **T4 — Ürün ekranında 5 giriş yolu, yönlendirme yok.** "Fatura fotoğrafını yükle",
  "Vixrex önerileri", "+ Yeni Ürün Ekle", "Toplu Ürün Yükle", "XML ile Yükle".
  Hangisinin ne zaman kullanılacağını anlatan bir sıra/kılavuz yok ("Vixrex önerileri"
  ne yapıyor — ölçülmedi).

## Kurumsallık dışı MVP parçaları

- **K1 — Yeni vitrinde "4.9 (128 değerlendirme)" görünüyor.** Sıfır ürünlü, yeni
  açılmış vitrinde bu puan inandırıcı değil. Kaynağı doğrulanmalı (yerleşik demo
  verisi mi?): değerlendirme yokken puan gizlenmeli ya da kaynak açıkça etiketlenmeli.
  Uydurma değerlendirme, uydurma ürün sayfası kadar kanıt kuralına aykırıdır.
- **K2 — Adres tutarsızlığına uyarı yok.** İlçe "Ümraniye" ama adres metni
  "ÇEKMEKÖY ÇATAL MEŞE NO 2". Serbest metin girişinde tutarlılık denetimi yok.
- **K3 — Durum dili dağınık.** Aynı gerçek üç yerde üç dille: üstte "Taslak önizleme
  — bu vitrin henüz yayında değil, müşteriler göremez", hero'da kırmızı "ŞU AN KAPALI",
  editörde "Canlı vitrin değişmiş" bandı. Tek bir durum cümlesi olmalı.
- **K4 — Keşfet kartında "Kapak görseli eklenmedi"** placeholder'ı ile listeleniyor.
  Kapaksız vitrinin keşfet sıralamasında/görünürlüğünde kural yok.
- **K5 — Alan adları geliştirici dili.** "Harita Kartı Etiketi", "Konum — Enlem",
  "Konum — Boylam", "Görsel Alt Yazısı", "Referanslar Bağlantısı". Esnaf bu adlardan
  ne anlamalı? 46 alanın dili esnaf Türkçesine çevrilmeden "kurumsal" olmaz.
- **K6 — Fatura akışında maliyet/süre/iptal şeffaflığı yok** (T3 ile aynı kök).
  Yayınlama kapısı ise doğru kurulmuş: kanıt + satış fiyatı + stok onayı + en az
  1 fotoğraf + esnaf onayı beşli kapı; taslaklar müşteriye görünmez.

## Fatura fotoğrafı → ürün kartı (özel durum)

- Zincir canlıda sağlam: resmî `@google/genai` Interactions API tek geçiş okuma ve araştırma
  → varyant/beden ayrımı → Kural 32 ticari sır temizliği → R2 görsel köprüsü (doğrulanan resmî
  üretici sayfasının fotoğrafı) → görünmez taslak → fail-closed telif yayın kapısı (PR #920–#921).
- **Açık kanıt: F1 — DENEME 5'te canlı koşu yapılmadı** (0 ürün). Test faturaları hazır;
  yükleme sonrası ekranlar (bekleme ekranı → kart listesi → fiyat/onay → yayın) bu
  koşuyla ölçülecek. Beklenen dürüst durumlar: "Doğrulandı / Belirsiz / Bulunamadı"
  kartları, fiyat uydurmama, fotoğraflar yalnız açılan resmî sayfadan.
- Eski ölçümden bilinen risk: kimi fişlerde tedarikçi adı boş okunuyor (satış fişi);
  bu durum kart üretimini "Belirsiz/Bulunamadı" ile dürüst karşılıyor.

## Önerilen sıra (onayına açık)

1. **Canlı fatura koşusu** (test faturanla) — akışın kalan ekranlarını da ancak böyle
   görürüz; kurumsal kalite işinin verisi buradan çıkar.
2. **T1 + K3** aynı problem ailesi: "hangi hâl gerçek" — tek durum dilli, otomatik
   senkronlu editör.
3. **K1 + K2 + K4** küçük işler, kurumsal etkisi büyük (dürüstlük + tutarlılık).
4. **T2 + T3 + K5** asıl "donanımlı kurumsal kalite" dönüşümü: beklenti yönetimi,
   esnaf dili, adım kılavuzu.
5. **Maliyet ve süre şeffaflığı** — işlem ilerleme ve süre göstergesi (T3'ün kalıcı çözümü).

## Karar bekleyenler (Casper'a ait)

- K1: vitrindeki "4.9 (128 değerlendirme)" nereden geliyor — demo verisi ise kaldırılsın
  mı, gerçek Google puanı gibi mi bağlansın?
- K5: alan adlarının esnaf Türkçesine çevrilmesi kapsamlı bir iş; yapılsın mı?
- T4: "Vixrex önerileri" ve "XML ile Yükle" yolları sadeleştirilsin mi?

## Bağlantılı kayıtlar

- `AGENTS.md` ve `docs/AJAN-BASLANGIC.md` — güncel tek kural ve başlangıç haritası (eski `TAKIP.md` ve `docs/URUN-EKLE-FATURA-DURUM.md` depodan kaldırıldı)
- Yerelde bekleyen: #11 kırmızı test düzeltmesi commit edilmedi (bu tespitten bağımsız)

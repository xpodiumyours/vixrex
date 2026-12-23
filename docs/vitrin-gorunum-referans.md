# Vitrin görünümü ve dijital iz referansı (2026-12-23)

Soru: ürün kartı, açıklama ve düğmelerin görünümü için **nereden öğrenerek** bu işi
tamamlayabiliriz? Bu doküman VixRex'in **fiziksel mağaza sıcak satış** hedefinin
görünüm standardıdır. Kargo ve online kasa/ödeme bilinçli ticari kararla kapsam
dışıdır; vitrin, müşteriyi kapıya değil **rafa** yönlendirir.

Temel: `dde4c471` (`#1000`). Bu belge resmî platform kurallarının özetidir; tam
metin her maddede verilen kaynak adrestedir.

---

## 1. Öğrenme adresleri (öncelik sırasıyla)

1. **Google Search Central** — 2026 resmî arama ve üretici tüketici (AI)
   yönergeleri:
   - *Optimizing for generative AI features on Google Search*:
     <https://developers.google.com/search/docs/appearance/ai-features>
   - *How to be heard within the AI search conversation* (1 Aralık 2026):
     <https://developers.google.com/search/blog/2026/12/the-ai-search-conversation>
   - Merchant listing (`Product`, `Offer`):
     <https://developers.google.com/search/docs/appearance/structured-data/merchant-listing>
   - Product variants (`ProductGroup`, `hasVariant`, `variesBy`, `productGroupID`):
     <https://developers.google.com/search/docs/appearance/structured-data/product-variants>
   - URL yapısı: <https://developers.google.com/search/docs/crawling-indexing/url-structure>
   - Robots meta (`max-snippet`, `max-image-preview`):
     <https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag>
   - Görsel site haritaları:
     <https://developers.google.com/search/docs/crawling-indexing/sitemaps/image-sitemaps>
2. **Google Merchant Center Help** — ücretsiz yerel ürün listelemeleri ve yerel
   envanter politikaları:
   - *Local inventory ads and free local product listings policies*:
     <https://support.google.com/merchants/answer/3271956>
   - *Benefits of free local listings*:
     <https://support.google.com/merchants/answer/15310605>
3. **Baymard Institute** — kanıta dayalı ürün kartı ve liste yerleşimi
   araştırmaları:
   <https://baymard.com/research-articles/product-listing-information> ·
   <https://baymard.com/research-articles/list-item-design-ecommerce> ·
   <https://baymard.com/research-articles/price-per-unit> ·
   <https://baymard.com/research-articles/product-descriptions> ·
   <https://baymard.com/research-articles/ecommerce-quick-views> ·
   <https://baymard.com/research-articles/handling-out-of-stock-products>
4. **WhatsApp Business resmî rehberi + Meta Business Learn** — katalog ve mesaj
   düzenleri:
   <https://whatsappbusiness.com/resources/resource-library/whatsapp-business-app-resources-whatsapp-business-catalog/>
5. **WCAG 2.2 kontrast** (4.5:1) ve **NN/g koyu tema** yazıları:
   <https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html> ·
   <https://www.nngroup.com/articles/dark-mode-users-issues/>

---

## 2. Hedef model: fiziksel mağaza, yerinde satış

VixRex bir kargo pazaryeri değil, mahalle esnafının dijital vitrinidir. Müşteri
ürünü görür, **açık adresi** ve **yol tarifini** görür, **2 saat rafta ayırtır**
veya WhatsApp'tan stok/beden teyidi alır, gelir mağazada satın alır.

- **Kargo ve online kasa/ödeme yok:** kart bir satın alma düğmesi değil, **rafa
  ayırtma** ve **iletişim** aracıdır; bu iki konu kapsam dışıdır ve vitrinde yer
  işgal etmez.
- **Online kasa/ödeme yok:** kart bir satın alma düğmesi değil, **rafa ayırtma**
  ve **iletişim** aracıdır.
- **Yerel niyet en güçlü sinyal:** müşteri "yakınımda var mı" diye arar. Bu
  yüzden mağaza konumu, açık adres, çalışma saati ve raf durumu kartın
  ayrılmaz parçasıdır (Merchant Center yerel listelemeleri de saat, yol tarifi,
  telefon, fiyat, stok ve yaklaşık mesafeyi gösterir).

Google'ın yerel listeleme politikası bu modeli açıkça destekler: ücretsiz yerel
ürün listelemelerinde **online checkout/ödeme seçeneği zorunlu değildir** ve
mağazadan teslim/alış için **kargo bilgisi istenmez**; buna karşılık fiziksel bir
mağaza (brick-and-mortar) ve mağazada satın alma/teslim şartı vardır
(<https://support.google.com/merchants/answer/3271956>).

---

## 3. Google'ın resmî 2026 kuralları ne diyor

### 3.1 Ürün yapısal verisi (merchant listing)

- `Product` + `Offer` çekirdektir; `availability` değerleri arasında
  `https://schema.org/InStoreOnly` resmen desteklenir (mağazada satılır).
- `mpn` "üretici parça numarası"dır; `gtin`/`brand`/`sku` ürün kimliğini kurar.
- Varyantlar tek sayfada `ProductGroup` + `hasVariant` + `variesBy` +
  `productGroupID` ile gruplanır; her varyantın kendi benzersiz kimliği
  (`sku` veya `gtin`) olmak zorundadır.
- Zorunlu alanlar: `name`, `image`, `offers` (fiyat/para birimi/uygunluk).
  Kargo/iadepolitikası yalnız ilgili zenginleştirmeler içindir.

### 3.2 AI Overviews ve AI Mode

Google resmî metni: bu özellikler **çekirdek arama sıralama ve kalite
sistemleri** üzerine kuruludur; en iyi SEO uygulamaları hâlâ geçerlidir. Öne
çıkanlar: özgün/uzman içerik, temiz teknik yapı, doğru ve güncel bilgi,
kullanıcı için düzenlenmiş başlıklar, yüksek kaliteli görsel/video. "AEO" ve
"GEO" etiketleri için Google'ın resmî duruşu: bunlar Google Arama açısından
yine **SEO**'dur; ayrı bir mekanizma tanınmaz
(<https://developers.google.com/search/docs/appearance/ai-features>).

### 3.3 Yinelenen içerik ve özgün mağaza sayfası

Aynı üretici ürününü satan çok sayıda mağaza üreticinin metnini kopyalarsa
sayfalar birbirine benzer ve birbirini kör eder. Google'ın istediği: insan için
mantıklı, az parametreli, açıklayıcı URL ve az yinelenen içerik
(<https://developers.google.com/search/docs/crawling-indexing/url-structure>).
VixRex kuralı: her mağaza ürün sayfası kendi **gerçek varyant stoğu, fiyatı,
mahallesi/açık adresi, çalışma saati ve raf komşuluğu** ile özgünleşir; üretici
metni marka kimliği olarak korunur ama mağaza bağlamı ezber kopya olmaz.
Üretici tarafı ise doğrulanmış `manufacturer` + `GTIN`/`MPN` varlık bağıyla
güçlenir.

### 3.4 Görünür soru-cevap ve FAQPage

Google FAQ zengin sonucu belgelerini Haziran 2026'da kaldırdı; klasik yıldızlı
FAQ zengin sonucu artık gösterilmiyor. Buna rağmen görünür soru başlığı
(`h2`/`h3`) ve ilk 2 satırda net yanıt, kullanıcı ve AI Mode/AI Overviews için
çalışır. Yani içerik olarak SSS değerlidir; `FAQPage` işaretlemesinden zengin
sonuç beklentisi kurulmaz.

### 3.5 `llms.txt` gerçeği

Google resmî metni: "Google Search itself doesn't use them" (LLMS.txt ve benzeri
özel dosyalar Google Arama tarafından kullanılmaz; zararı da yararı da yoktur).
Google için esans: **taranabilir HTML** + `max-snippet:-1` +
`max-image-preview:large` + Merchant Center + Google İşletme Profili.
`llms.txt`/`llms-full.txt` yalnız **diğer AI botları** için tamamlayıcı katmandır;
Google sıralaması için sebep değildir.

### 3.6 Görsel keşfi

Ürün görselleri görsel site haritasında (`image:image` / `image:loc`) ve
`max-image-preview:large` ile desteklenir. Resmî görselin baytlarına dokunmaz,
yalnız orijinali yayınlar ve kaynağını kaydeder (Kural Z.0.0 Madde 6).

---

## 4. Beş katmanlı dijital iz (SEO · AEO · GEO · AIO · SXO)

Bu beş etiket VixRex'in planlama adlarıdır; Google'ın resmî taksonomisi değildir
(Google Arama için AEO ve GEO da SEO'dur). Anlamları ve VixRex'teki karşılıkları:

| Katman | Ne demek | VixRex'te karşılığı |
|---|---|---|
| **SEO** | Klasik arama görünürlüğü | Taranabilir HTML, doğru başlık yapısı, `Product`/`Offer`/`ProductGroup` yapısal verisi, görsel site haritası, hızlı ISR (`300 sn`), açıklayıcı URL |
| **AEO** | Cevap motoru için netleşme | `h2/h3` soru başlığı + ilk 2 satırda net yanıt; SSS içeriği; "hangi ürün, hangi mağaza, hangi adres" sorusuna kartta tek bakışta cevap |
| **GEO** | Üretken motorlarda anılma | Özgün esnaf bağlamı (mahalle, raf, gerçek stok); üretici kimliğiyle doğrulanmış marka bağı; kopya körlüğünü önleyen sayfa başına gerçek veri |
| **AIO** | AI sistemlerine hazırlık | `llms.txt` gerçeği (Google yok sayar), `llms-full.txt` diğer botlar için tamamlayıcı; yapısal veri; `manufacturer`/`GTIN` varlık kimliği; `max-snippet:-1`, `max-image-preview:large` |
| **SXO** | Arama deneyimi optimizasyonu | `390/768/1280` üç ölçü, WCAG 2.2 `4.5:1` koyu tema, `#147DFF`/`#050B1A`, hızlı yol tarifi, raf durumu, tek ana eylem |

### Esnaf ve üretici dijital izi

- **Esnaf:** kendi mağazası, kendi rafı, kendi fiyatı, kendi adresi. Görünürlüğü
  kendi gerçek bağlamından gelir; üretici metnini kopyalamaz.
- **Üretici:** doğrulanmış marka + `GTIN`/`MPN` ile ürün ağacında tek kimlik
  olarak güçlenir; ticari sırları (Kural 32) asla esnaf vitrinine veya dış
  beslemeye sızmaz. Amaç üreticiye de kanıtlı dijital iz kazandırmaktır.

---

## 5. Kanıtlarla kart anatomisi (Baymard)

Baymard'ın genel bulgusu: liste kullanıcılarının çoğu ürün detayına girmeden
karar verir; kart, karar için gereken bilgiyi taşımalıdır. VixRex uyarlaması
(kargo/sepet yerine fiziksel mağaza):

Kartın sırası (her kartta aynı):

1. **Ürün görseli** — resmî üretici görseli, orijinal hâliyle; müdahalesiz.
2. **Ürün adı** — marka + çeşit + miktar; en fazla 2 satır.
3. **Fiyat + birim fiyat** (₺/kg, ₺/L, ₺/adet) — birim fiyat gösteren siteler
   ciddi fark yaratır; bizde de her kartta.
4. **Raf durumu** — `Rafta Hazır` / `Tükendi`; sessizce gizleme, açık yaz.
5. **Mağaza Konumu + Açık Adres + Resmî Google Maps Yol Tarifi** — ürün bazında.
6. **Ana eylem: `2 Saat Rafta Ayırt`** (`#985`) — ayırtılınca aynı yerde
   `− adet +`; ikincil eylem `WhatsApp'tan Sor` (stok/beden teyidi).

Kurallar:

- Benzer kartlarda aynı bilgi aynı sırada; bilgiler görsel olarak ayrık.
- Açıklama: 1-2 cümle somut tanım + başlıklı detay (içerik, beden, saklama).
  Kaynak raporu dili ve reklam şişkinliği yasak.
- Fiyat ve ana eylem asla soluk gri değil; fiyat yalnız renkle değil boyut,
  kalınlık ve konumla ayrılır.
- Mağaza adresi serbest metin değildir: il/ilçe/mahalle kanonik alanlarla
  tutarlı olmalı; tutarsız serbest adres uyarı üretir.

---

## 6. Koyu tema kuralları (WCAG 2.2)

- **WCAG AA:** normal metin `4.5:1`; fiyat ve ana eylem asla soluk gri değil.
- **Tek marka mavisi `#147DFF`:** birincil buton, aktif durum, bağlantı ve odak
  halkası. Zemin `#050B1A` / `#08132D` / `#0B1730` lacivert ailesi.
- Beyaz zeminli ürün fotoğrafını **karartma/ters çevirme**; kontrollü çerçeveyle
  koyu zemine oturt.
- Ana eylem kartta TEK ve tutarlı vurgu rengiyle; ikincil kontroller onunla
  yarışmaz.
- Odak halkası görünür; klavye ve dokunma hedefleri en az `44×44 px`.
- Üç sabit genişlik: `390 px`, `768 px`, `1280 px`; yatay taşma sıfır.

---

## 7. Bugünkü vitrinle fark (neyi değiştiririz)

| # | Bugünkü hâl | Kurala göre olması gereken |
|---|---|---|
| 1 | Kartın ana eylemi genel "detay" akışı | Kartta doğrudan **2 Saat Rafta Ayırt**, ayırtılınca `− adet +` |
| 2 | Birim fiyat her kartta yok | Her kartta **₺/kg, ₺/L, ₺/adet** |
| 3 | Görseller tutarsız (beyaz kutu + pazarlama görseli yan yana) | Tek tip fotoğraf alanı; resmî görsel orijinal, çerçeveli |
| 4 | Kart bilgisi tek satırda | Ayrık hiyerarşi: ad / miktar / fiyat / raf durumu |
| 5 | Fiyat küçük, ikincil düğmeler fiyatla yarışıyor | Fiyat 2. en belirgin öğe; tek ana eylem |
| 6 | Konum yalnız vitrin başlığında | **Her ürün kartında** mağaza konumu + açık adres + yol tarifi |
| 7 | Açıklamalar uzun/kaynak raporu dili | 1-2 cümle somut tanım + başlıklı detay |
| 8 | Raf durumu belirsiz | `Rafta Hazır` açık ve dürüst; stok yoksa sessizce gizlenmez |
| 9 | Rezervasyon bilgisi dağınık | 2 saatlik ayırtma süresi ve bitişi açıkça gösterilir |

---

## 8. Önerilen kart spesi (özet)

```text
┌──────────────────────────┐
│ [ resmî fotoğraf ]       │  ← 4:5, tek tip alan, müdahalesiz
│                          │
├──────────────────────────┤
│ MARKA          rozet: Üretici Katalog Eşleşmesi · GS1 GTIN
│ Ürün adı (1-2 satır)
│ 1 kg · ₺41,60/kg
│ 54,60 ₺                  │  büyük, belirgin
│ ● Rafta Hazır            │
│ ⌖ Mağaza Konumu · Açık Adres
│ [ Resmî Google Maps Yol Tarifi ]
│ [   2 Saat Rafta Ayırt   ] → [ − 1 + ]
│ [ WhatsApp'tan Sor ]     │  ikincil
└──────────────────────────┘
```

Detay penceresi: fotoğraf galerisi + karar bilgileri (marka, beden, birim
fiyat, raf durumu) + 1-2 cümle açıklama + altta sabit ana eylemler.

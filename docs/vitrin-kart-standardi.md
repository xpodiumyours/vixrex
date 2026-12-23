# Vitrin ürün kartı standardı (2026-12-23 · `dde4c471` / `#1000`)

Bu dosya kartın "kurumsal kalite" eşiğini yazar. Ölçümü `node tool/kart-kalite.js`
yapar; çıktı `standart altı` ise birleştirme öncesi engel sayılır.

Hedef fiziksel mağaza sıcak satışıdır: kart müşteriyi bir sepete değil **rafa ve
kapıya** yönlendirir. Kargo ve online kasa/ödeme kapsam dışıdır.

## 1. Tek ürün = tek kart

Aynı ürün ikinci kez kart açmaz. Fatura satırı var olan ürüne bağlanırken
`ayniUrunMu` şu dördü birlikte arar:

- marka (Türkçe harf farkı katlanır: `SÜTAŞ` = `SUTAŞ`)
- ad gövdesi (parantezli ek ve miktar adı çıktıktan sonra; baştaki marka adı düşer)
- miktar (`1 kg` = `1000 g`, `1 L` = `1000 ml`)
- varyant imzası (seçenekler çakışmıyorsa ayrı kart kalır)

Miktar farklıysa (`250 ml` / `330 ml`) kart ayrı kalır: bunlar ayrı üründür.

Barkod okunmamış satırda ad yazımı vitrindeki karttan farklıysa aynı ürün olduğu
makinece kanıtlanamaz. Bu durumda kart **sessizce açılmaz**: satır "onay
bekliyor" olarak işaretlenir ve esnafa tek soru sorulur — `Aynı ürün, kartı
birleştir` ya da `Farklı ürün, ayrı kart aç`. Karar
`invoice_job_lines.merge_decision` alanında saklanır; cevap gelene kadar o satır
ne karta bağlanır ne de yeni kart açar. Tahminle birleştirme hiçbir koşulda
yapılmaz, iki dolu farklı barkod birleşmez.

### 1.1 Kök model beden birleştirme (`save_invoice_product`)

Aynı ürünün bedenleri ayrı kart olmaz; tek kartta varyant olur. Gruplama anahtarı
`faturaBedenGrupAnahtari` (`public_web/src/lib/faturaKokModel.ts:142-175`) beş
şartı birlikte arar:

1. **Geçerli beden** var (`standart`/`tek beden` gibi genel bedenler grup kurmaz).
2. **Marka** aynı (Türkçe harf farkı katlanır).
3. **Renk / varyant imzası** aynı.
4. **Kök model kodu** aynı (beden eki model kodundan çıkarıldıktan sonra; SQL
   karşılığı `public.fatura_kok_model_kodu`).
5. **Kanonik kaynak adresi** ya da (kaynak yoksa) **bedensiz temiz ürün adı** aynı.

Bu beşi tutarsa satırlar tek kök modele, bedenler `hasVariant` varyantlarına
bağlanır; `save_invoice_product` RPC'si yazar
(`supabase/migrations/20261214140000_tek_kart_beden_birlestirme.sql`). Farklı
GTIN taşıyan iki kart yine ayrı kalır.

## 2. Fotoğraf eşiği

Kart fotoğrafı, fatura akışında seçilirken şu sırayla aranır:

1. kısa kenarı en az 1200 px olan adaylar (kaynak: `shared/product_image_policy.json`)
2. hiçbiri geçmiyorsa en büyük aday; küçük adaylar listenin sonuna düşer

Kart kutusu telefondan 2 kat çözünürlükle çizildiği için 390 px genişlikte
326×408 px gerekir; altındaki görsel büyütülmüş ve bulanık görünür.

## 3. Hazır kartlar üstte, fotoğraf bekleyen taslaklar altta (`#999`)

Ürün listesi iki bölümdür:

- **Üstte: fotoğraflı hazır kartlar.** Resmî üretici görseli (veya esnafın kendi
  raf fotoğrafı) doğrulanmış, yayına uygun kartlar.
- **Altta: fotoğraf bekleyen taslaklar.** Görsel yoksa kart sessizce "boş kutu"
  olarak gösterilmez; ayrı bölümde, **resmî `@google/genai` sebebi** yazılıdır
  (resmî sayfada ürün görseli yok / sayfa kapalı / görsel doğrulanamadı gibi
  dürüst gerekçe) ve esnafa çıkış yolu gösterilir: **kendi raf fotoğrafını
  yükle**. Esnaf raf fotoğrafı olmadan taslak yayınlanamaz; yayın kapısı
  fotoğraf şartıyla kapalıdır (fail-closed).

## 4. Kart görünümü ve her kartın taşıdığı gerçekler

- görsel, marka, ad (en fazla 2 satır), tek özellik satırı, fiyat, birim fiyat,
  stok
- **Mağaza Konumu + Açık Adres:** ürün bazında; mahalle/ilçe/il kanonik alanlarla
  tutarlı. Açık adres esnafın beyanıdır, uydurulmaz.
- **Rafta Hazır:** gerçek stok durumuna bağlı; arkası boş rozet yasak (Kural 34).
- **Resmî Google Maps Yol Tarifi:** tek tıkla harita; `ProductCatalog.tsx` kart
  içi yönlendirme bağlantısı ve `productCardPresentation.ts` konum gerçeği.
- **2 Saat Rafta Ayırt (`#985`):** ürün 2 saatliğine ayrılır (`create_product_hold`,
  `v_expires_at := now() + interval '2 hours'`); süre ve bitiş müşteriye açıktır.
  İşlem koşulları `/islem-rehberi` sayfasındadır.
- **Üretici Katalog Eşleşmesi · GS1 GTIN rozeti:** yalnız doğrulanmış eşleşmede
  gösterilir; barkod yoksa rozet yoktur.
- kategori **tek yerde**: özellik satırında; rozet yalnız indirim/esnaf rozeti
- fiyat, rozet ve buton dili `src/lib/vitrinGorunum.ts` + `src/lib/productCardPresentation.ts`'den gelir

## 5. Resmî görsele sıfır müdahale (Z.0.0 Madde 6)

Resmî üretici sayfasından alınan görsele piksel okuma, zemin boyama, URL parametresi
budama veya ikinci görsel indirme yapılamaz. Resmî sayfada 1 görsel varsa 1,
2 varsa 2, 3+ varsa en fazla 3 görsel **orijinal haliyle** alınır ve kaynağı
kaydedilir. Görselsiz satıra `"kanitli"` damgası vurulmaz. Bu kural AGENTS.md
Z.0.0 Madde 6 ve `maliyet-egress-bekcisi.mjs` ile makinece denetlenir.

## 6. Çok esnaflı kopya körlüğünü önleme

Aynı üretici ürününü yüzlerce esnaf satar. Üretici metnini aynen kopyalayan
sayfalar birbirini kör eder (Google'ın URL/yinelenen içerik yönergesi). VixRex'te
her mağaza ürün sayfası şu iki bağla özgünleşir:

- **Üretici Varlık Bağı:** doğrulanmış `manufacturer` + `GTIN`/`MPN` + `brand`
  ile ürün tek kimliğe bağlanır; marka bilgisi uydurulmaz.
- **Özgün Esnaf Raf Bağlamı:** gerçek varyant stoğu, fiyatı, mahallesi/açık
  adresi, çalışma saati ve raf komşuluğu. Bu bağlam kopyalanamaz çünkü her
  mağazada farklıdır.

Yapısal veri karşılığı `productStructuredData.ts`: `Product` + `Offer`
(`availability: InStoreOnly`, `availableDeliveryMethod: OnSitePickup`,
`potentialAction: ReserveAction`), `gtin*`, `mpn`, `brand` ve bedenler için
`ProductGroup` + `variesBy` + `productGroupID` + `hasVariant`
(<https://developers.google.com/search/docs/appearance/structured-data/product-variants>).
`manufacturer` schema.org düzeyinde bağlanır; Google'ın zorunlu merchant-listing
alanı değildir.

## 7. Ölçüm

```
node tool/kart-kalite.js https://vixrex.com/v/<vitrin>
```

Saydığı bulgular: tekrar grubu, kutuya yetmeyen görsel, kategori tekrarı,
yatay taşma (bunlar hata), kesik metin (uyarı). Hata varsa çıkış kodu 1'dir.

Mevcut tekrarlar ve küçük fotoğraflar yalnız kural değişikliğiyle silinmez;
var olan kartları birleştirmek veri silme demektir, ayrı onay ister.

## 8. Var olan tekrar kartları birleştirme

Birleştirmeyi `public.tekrar_urunleri_birlestir(store_id, uygula)` yapar
(`supabase/migrations/20261029130000_tekrar_urun_kartlarini_birlestir.sql`).
İki aşamalıdır ve iki kez koşulabilir (ikinci koşu bulgu üretmez):

1. **Barkod aşaması:** barkodu aynı olan kartlar tek karta iner. GTIN aynıysa
   üründür aynı üründür; iki farklı GTIN asla birleşmez.
2. **Barkodsuz aşama:** barkodu boş kart, adı + markası + miktarı birebir aynı
   olan barkodlu karta bağlanır. Miktar boşsa bağlanmaz.

Kurallar:

- **Toplanan:** stok (boş + boş = boş), fotoğraf listesi (tutulan kartınki önde,
  en fazla 11), varyantlar, özellik satırı, barkod, kategori, satış sırası.
- **Tutulan kart:** barkodu olan; eşitse en eski kart. Satış fiyatı tutulan
  kartınkidir, ortalama alınmaz.
- **Kapanan kart silinmez:** `is_visible=false`, `is_active=false` olur ve
  `metadata.birlestirildi` alanında hedefini taşır; geri alınabilir.
- **Bağlar taşınır:** `invoice_job_lines.product_id` ve varsa alış fiyatı
  satırı tutulan karta geçer.
- **Farklı GTIN ayrı kalır:** iki kartın barkodu dolu ve farklıysa birleştirme
  reddedilir; bunlar ayrı üründür (farklı gramaj/ambalaj/çeşit).

Tarihsel ölçüm (2026-10-29): `elf-market-test-3` vitrininde 12 kartın 3'ü kapandı
(Coca-Cola 330 ml, Popkek 60 g, Sütaş Ayran 300 ml). Kalan isim ikizleri
(Popkek 40 g / 60 g, iki farklı barkodlu Pınar Süzme Peynir, 1 L Pınar sütler)
ayrı GTIN taşıdığı için birleştirilmedi.

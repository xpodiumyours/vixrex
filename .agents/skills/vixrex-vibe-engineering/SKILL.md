---
name: vixrex-vibe-engineering
description: VixRex'te fatura→ürün kartı→vitrin→sipariş hattını bozmadan, tek adımda ve kanıtlı değişiklik yapma döngüsü. Casper "geliştir", "düzelt", "yeni özellik", "vibe engineering", "canlıyı koru" dediğinde veya her üretim değişikliğinden önce yükle.
---

# VixRex — tek adım, kanıtlı geliştirme

Bu dosya kural kitabı değil. Kurallar `AGENTS.md`'de, sahibin değişmez kararları
`CALISMA-DEFTERI.md`'de, açık bulgular `docs/ANA-DENETIM-KAYDI.md`'de durur.
Burada yalnız bu ürüne özel **döngü, komut ve tuzak** var. Kural tekrarlanmaz,
adresi verilir.

## 1. Önce ölç — yerel git yalan söyler

```
gh api repos/xpodiumyours/vixrex/commits/main --jq .sha
curl -s https://vixrex-public.vercel.app/deploy-info.json
gh pr list --state open --limit 20
```

Üç şeyi karşılaştır: ana dal · canlı · senin dalının tabanı. Ayrıysa önce tabanı
`origin/main`'e al, sonra konuş. 2026-10-31'de yerel `origin/main` 5dd0a3be
gösteriyordu, canlı 1706522b idi; yanlış teşhis buradan çıktı.

## 2. Korunacak canlı hat

Fatura, konum ve vitrin zinciri doğrudan resmi entegrasyonlarla çalışır:

- `public_web/src/lib/fatura*.ts` — doğrudan resmi `@google/genai` SDK okuma, Kural 32 ticari sır temizliği (alış fiyatı esnafın `/app/urunler` ekranında açık, müşteri vitrininde gizli), eşleştirme ve taslak kaydı
- yayın kapısı (`publish_invoice_product` + `/api/fatura-yayinla`): sahiplik + satış fiyatı + stok onayı + bağlı fotoğraf + esnaf onayı doğrulandıktan sonra doğrudan Vitrin Düzenle (`/v/[slug]?editor=1&fatura=1`) akışına ve resmi Google Merchant API v1 yerel envanterine çıkar
- tek tık nokta atışı konum: web ve Flutter istemcileri hız sınırlı ve önbellekli `/api/location/reverse-geocode` OSM Nominatim vekili üzerinden açık sokak adresini çözer; elle il/ilçe kutusu veya el yapımı izin/barkod havuzu eklenmez
- yalnız `source_type='invoice'` ürünler fatura yayın kapısına tabidir; manual / demo / kiralık vitrinler etkilenmez

## 3. Tek adım döngüsü

**a) SPEC — 5 satır.** Kim, hangi ekranda, neyi görecek; kabul ölçütü makineyle
ölçülen cümle; kapsam dışı listesi; hangi kanıtı göstereceğim.

**b) KIRMIZI.** Önce test. Beklenen davranış için düştüğünü göster. Testi yazan
ile kodu yazan ayrı olsun (kural 12). Kırmızı görülmeden yeşil kabul edilmez.

**c) UYGULA.** Yalnız onaylanan dosyalar. Yolda başka hata görürsen dokunma, söyle.

**d) KAPI.** Hepsi `public_web` içinde:

```
npx vitest run
npx tsc --noEmit --skipLibCheck
npx eslint <değişen dosyalar>
npm run build
```

CI bu depoda çalışıyor (`.github/workflows/ci.yml`); PR'da zorunlu kontroller var. Kapılar
yerelde de koşulur. Merge kapısı ayrıca `bash tool/merge-hazir.sh`. Son düzenlemeden
**sonra** hepsini tekrar koş.

**e) KANIT.** Commit SHA · `deploy-info.json` commit · ekran (390×844, 2x) ·
kapı çıktısı. Görünen her değişiklikte öncesi/sonrası; gösteremiyorsan
"gösteremedim" de.

**f) GERİ AL.** Tek komut.

## 4. Rapor — altı satır, fazlası yok

```
DEĞİŞTİ:         dosya:satır — ne
KİM ÇAĞIRIYOR:   bu fonksiyonu/props'u kullanan yerler
BOZULABİLİR:     en fazla 3 madde
CANLI KORUNUYOR: dokunulmadı / canlı akış doğrulandı
GERİ AL:         komut
KAPI:            vitest n/n · tsc temiz · build OK
```

"Bitti", "düzeldi", "tamamlandı" bu altı satır olmadan yazılmaz.

## 5. Dur — onay iste

`main` merge · Vercel deploy · migration · para/PayTR · veri silme · hukuki metin ·
yeni tablo · yeni dış servis. Bunlarda dur, tek cümleyle sor, cevabı bekle.

## 6. Bu projede yasak desenler

1. Yerel `origin/main`'i kanıt saymak — bayat ref.
2. Kapı çıktısı yokken "bitti" demek.
3. Sökülen el yapımı izin/barkod tablolarını, el yapımı fatura kümelemesini veya elle il/ilçe seçim kutularını geri getirmek. Görseller SSRF korumalı `faturaGorsel.ts` ve `gorselDepo.ts` üzerinden Cloudflare R2 (`cdn.vixrex.com`, yedek `shelf-images`) adaptörüne yazılır.
4. Esnafa zorla ürün fotoğrafı çektirmek veya barkod havuzu dayatmak — sahibin değişmez kararı.
5. Üretici ürün havuzu / katalog dosyası açmak (kural 20).
6. İkinci defter veya ikinci iş listesi açmak.
7. Yorum satırı eklemek (kural 5).
8. Arka arkaya push; düzeltmeler tek push'ta toplanır (kural 23).
9. Aynı klasörde ikinci ajan veya ikinci dev sunucusu (kural 8).
10. Ölçüsüz eşik/ayar değiştirmek (kural 2).

## 7. Dil

Casper kodu okumuyor. Dükkân dili: tezgâh, vitrin, fatura, kayıt defteri.
Jargon zorunluysa parantezde düz karşılığı. Cevap 8–12 satır; derinlik dosyada.

## 8. Yayın kapısı — birleştirmeden önce

Vercel kotası dolduğunda birleştirme yapılmaz: ana dal canlıdan ayrı düşer ve
"düzelttim" cümlesi yalana döner (2026-11-01: #731 birleşti, canlı 24 saat geride kaldı).

1. Birleştirmeden önce yayın kapısına bak: son üretim yayını başarılı mı, birleşecek
   commit'in durumunda "rate limited" yazıyor mu.
2. Kapı kapalıysa PR bekler; birleştirme yok.
3. Bir iş = bir dal = bir PR = bir gönderim. Her gönderim bir deneme yayını harcar.
4. Birleştirdikten sonra `deploy-info.json` commit'i ana dalla aynı mı diye bak.
   Aynı değilse "canlıda" denmez; "ana dalda, canlıda değil" denir.
5. Açık taslak PR'lar kotayı yer; kullanılmayanlar kapatılır.

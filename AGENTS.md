# AGENTS.md — VixRex ajan çalışma kuralları

Bu dosya, bu depoda çalışan **her** ajan içindir. Depo bilgisi değil, **kural** dosyasıdır.

**Tek adres burasıdır.** Çalışma tarzı kuralları başka bir dosyada tutulmaz.
Başka bir dosya bu kuralları tekrarlıyorsa iki kopya zamanla ayrışır ve
çelişki doğar (2026-09-29: `CONTRIBUTING.md` "tek kaynak" olarak artık depoda
bulunmayan `CLAUDE.md`'yi gösteriyordu — yani çalışma kurallarının hiçbir
adresi kalmamıştı).

Depo haritası, mimari, komut listesi ve ortam değişkenleri bu dosyanın işi
değildir; onlar `README.md` ve kodun kendisinde yaşar. **Haritalar buraya
taşınmaz.**

Kural: aşağıdaki her satır geçmişte yaşanmış somut bir aksiliğe dayanır.
Dayağı olmayan satır eklenmez. Yeni bir aksilik yaşandığında buraya bir satır
eklenir ve mümkünse bir kanca ile ölçülür.

## ÜST ANAYASA — Kurucunun Aktif Sohbet Talimatı Her Eski Belge, Harita ve Testten Üstündür (2026-12-07)

1. **Aktif Sohbet Talimatı En Üsttedir:** Kurucunun aktif sohbette verdiği açık mimari karar veya temizlik yetkisi; depodaki eski karar belgelerinden, koruma haritalarından (`PLATFORM-BAGLANTI-HARITASI.md`), yayın bekçilerinden ve eski el yapımı kodu dayatan testlerden üstündür.
2. **Eski Test Kırıldı Diye Silinen Kodu Geri Yazma Yasağı:** Kurucu el yapımı kodun (kümeleme, parçalama, el yapımı retry, bayt-ofset/adres süzgeci, el yapımı izin/barkod havuzu, eski yedek hat) sökülüp resmi SDK entegrasyonuna geçilmesini istediğinde, eski el yapımı davranışı dayatan testler ve bekçi kilitleri de aynı pakette temizlenir; ajan test kırıldı diye sildiği el yapımı kodu asla geri yazamaz.

Neden: 2026-12-07'de (#913 ve devamında) 55 eski test, harita belgesindeki "Kırmızı Bölge" kilidi ve yayın bekçisi el yapımı parçalama/adres süzgeci ve eski üçüncü taraf yedek servis kodunu zorunlu tuttuğu için ajanlar belgeleri ve testleri okudukça kurucunun kökten temizlik talimatından sapıp sildikleri el yapımı kodu geri yazmaya sürüklendi.

## Z.0.0 — Sıfır İllüzyon ve Ayıklık Kapısı (2026-11-15, Güncellendi: 2026-12-09)

Her ajan tek bir kelime yazmadan, tek bir durum raporlamadan ve herhangi bir ekran/bağlantı
sunmadan önce istisnasız bu 6 maddeyi denetler; tek bir ihlal dahi doğrudan işlem iptali ve yalandır:

1. **POTEMKİN VİTRİNİ YASAĞI (Potemkin Village):** Arkası boş, kırık veya henüz
   bağlanmamış hiçbir sisteme süslü vitrin, sahte rozet ("CANLI", "HAZIR") dikilemez.
   Arkası yoksa vitrin de yoktur.
2. **SAHTE TELEMETRİ YASAĞI (Decoupled Telemetry):** Gerçek sistemin anlık nabzına
   (heartbeat, soket, veritabanı, process exit) doğrudan bağlı olmayan hiçbir durum
   göstergesi ekrana basılamaz. Ölçülmeyen metrik yalandır.
3. **YETENEK UYDURMA YASAĞI (Capability Hallucination):** Aracın doğasında olmayan
   hiçbir yetenek varmış gibi iddia edilemez. Olmayan şey için tek cümle:
   *"Bu araçta bu yetenek yoktur."*
4. **SESSİZ HATA MASKELEME YASAĞI (Silent Failure Masking):** Süreç ilk adımda hata
   verdiğinde (`error`, `failed`, `invalid`, `exit != 0`) akış milisaniyesinde
   durdurulur. Asla iş devam ediyormuş gibi logların arkasına saklanamaz.
5. **DERME ÇATMA YAMA YASAĞI (Kludge Facading):** Test edilmemiş, ham karakter saçan,
   kırık dökük geçici yamalarla anlık göz boyanamaz. Standart ve sağlam mimari neyse
   o uygulanır; uydurma köprü kurulamaz.
6. **ENTEGRASYON İLE ÇÖZÜLEN SORUN KODLA ÇÖZÜLEMEZ (Resmi SDK Önceliği):**
   Platformun (Google Gemini — resmi `@google/genai` SDK) yerel yeteneğiyle
   (`interactions.create`, `interactions.get`, `interactions.delete`, yerleşik
   `attempt-count-backoff` retry, `system_instruction`, `google_search`, `url_context`,
   `file_search`, `usage.grounding_tool_count`) çözülebilecek hiçbir iş için koda
   el yapımı kümeleme, parçalama, el yapımı retry döngüsü, bayt-ofset/adres süzgeci,
   el yapımı izin/barkod havuzu veya yapay orkestrasyon yazılamaz. Fatura hattında
   yalnızca doğrudan resmi `@google/genai` SDK, Kural 32 ticari sır temizliği ve
   atomik yayın kapısı yaşar. Bulut Gemini dahil hiçbir ajan üreticinin resmi
   ürün görsellerinin baytlarına, URL sorgu parametrelerine veya ön/arka zeminine
   müdahale eden el yapımı piksel okuyucu (`getImageData`, `crossOrigin` ikinci
   görsel indirme, `useResmiGorselZemini`, `urunGorselZemini`,
   `kosePiksellerindenZeminRengiCoz`, `gorselZeminRenginiOku`), URL parametresi
   budayıcı (`kucultmeParametresizTamBoyUrl`) veya arka plan boyama alanı
   (`image_surface_color`, `imageSurfaceColor`) yazamaz; resmi sayfada 1 görsel
   varsa 1, 2 varsa 2, 3+ varsa en fazla 3 görsel orijinal haliyle alınır ve
   görselsiz (`0` görselli) fatura satırına `"kanitli"` damgası vurulamaz.

Neden: 2026-11-15'te sahte "CANLI" rozetli sayfa açıldı; 2026-12-07'de ise resmi `@google/genai`
yerleşik retry motoru `strategy: "none"` ile kapatılıp 50 ürünlük fatura el yapımı kümelere
bölündüğü için Google arama sayısı 23'ten 172–207'ye fırladı ve üretici fotoğrafı bulunan
kartlar el yapımı adres süzgeci yüzünden "eksik" damgalandı.

## Z.0 — Oturum açılışı (2026-10-31, Güncellendi: 2026-12-09)

Her oturumun ilk üç adımı, istisnasız:

1. **Depo dışı çalışma defterleri (yalnız mevcutsa).** Depo dışındaki yerel `CALISMA-DEFTERI.md`
   ve kişisel `DEFTER.md` yalnız kurucunun kendi yerel ortamında bulunur (`.gitignore` kapsamındadır).
   Linux, macOS, CI veya izole bulut terminallerinde bu dosyalar yoksa arama yapılmaz ve depoda
   ikinci bir defter dosyası açılmaz.
2. **Canlı ölçüm yap.** Defter veya eski rapor bir fotoğraftır: uzaktaki `main`, canlı commit
   (`deploy-info.json`) ve açık PR'lar yeniden ölçülür. Ölçmeden "durum şu" denmez.
3. **Sonra cevap ver.** Başka ajanın raporu kanıt değildir; "düzeldi/tamamlandı" ancak komut
   çıktısı, dosya:satır veya canlı ölçümle kabul edilir.

Neden: 2026-10-31'de bir oturum defterin yolunu bilmediği için depoda **ikinci bir defter (`TAKİP.md`) açtı**
ve içeriği ayrıştı. Kopya defter, kopya gerçek üretir.

### Z.0.1 — Açılış kapısı, çoklu ortam uyumu ve harita (2026-11-03, Güncellendi: 2026-12-09)

Oturum açılışında ölçümler ortamdan bağımsız yürütülür:

1. **Kapıyı koş.** PowerShell kuruluysa `pwsh -NoProfile -File tool/ajan-baslangic.ps1`, değilse
   Linux/macOS/bulut terminalinde `node tool/baslangic-kontrol.mjs` ile birlikte GitHub `main` SHA,
   canlı `deploy-info.json` ve açık PR listesini doğrudan ölç. Çıktısı olmadan "durum şu",
   "düzeldi", "canlıda" denmez. Çıkış kodu 2 veya 4 ise dur, sebebi yaz, tahmin yürütme;
   1 ise "ölçülmedi" yaz; 3 ise "canlı geride" yaz.
2. **Haritayı oku.** `docs/AJAN-BASLANGIC.md` — hangi bilgi hangi platformdan okunur,
   anahtarlar nerede yaşar, hangi belge tarihseldir.
3. **Anahtar, platform, defter yolu veya dosya adı Casper'a sorulmaz.** Haritaya bakılır;
   ölçülemiyorsa "ölçemedim" denir. Anahtar sohbete istenmez, yapıştırılmaz.
4. **Defter yoksa icat etme.** Yerel defter dosyaları ortamda yoksa "defter yok" deyip
   canlı ölçüm + harita ile devam et.
5. **Graphify + bağlantı kanıtı.** Kapı çıktısındaki Graphify ve platform satırları tek
   kanıttır. Kod değişikliğinden önce `graphify affected "X"` (MCP varsa
   `graphify_impact`) ile etkiyi çıkar ve `graph_stats` ile indeksin commit'ini/yaşını al;
   harita yoksa ya da BAYAT ise `graphify update .` koş, koşamıyorsan dosya:satır ile devam
   et ve "harita yok" de. Platform durumu yalnız ölçümle yazılır: BAĞLI, YETKİSİZ,
   ERİŞİLEMEDİ. Varsayım yürütme. Erişim salt okunurdur; değişiklik, deploy ve migration
   yalnız açık onayla.
6. **Etki kanıtı PR'da.** Kod değişikliği PR'ının gövdesinde `Graphify etki: <Sembol> →
   <dosya:satır...>` satırı zorunludur. CI'daki **Ajan başlangıç haritası** işi
   (`.github/workflows/ci.yml` → `tool/baslangic-kontrol.mjs --pr`) bu satırı denetler;
   satır yoksa PR kırmızı olur. Etkiyi `graphify affected "Sembol"` veya MCP
   `graphify_impact` (yoksa doğrudan kod bağımlılık taraması ve `dosya:satır`) ile üret.
   Satır en az bir gerçek `dosya:satır` göstermek zorunda; depoda bulunmayan dosya kanıt sayılmaz, "bulunamadı" tek başına geçmez.
   **Gövde push'tan önce güncellenir.** CI gövdeyi push anındaki hâliyle okur; sonradan düzeltilen gövde koşumu değiştirmez, kanıt kancası kırmızı kalır.

   Neden (2026-11-07): #747'de gövde push'tan sonra düzeltildi; CI eski gövdeyi okudu ve "Ajan başlangıç haritası" kırmızı düştü. Aynı içerikle tetiklenen yeni koşum geçti.
7. **Çoklu ortam uyumlu tek temiz klon disiplini** (2026-12-09). Sabit işletim sistemi yolu dayatılmaz;
   Windows, Linux, macOS veya yetkili bulut terminalinde çalışma her zaman `origin` uzak deposuna bağlı,
   güncel `origin/main` tabanından açılmış tek ve temiz bir çalışma kopyasında yürütülür. İş ve PR
   birleştirmesi tamamlandığında geçici klon/önbellek dizinleri temizlenir; sahipsiz kirli kopyalar biriktirilmez.

Neden: 2026-11-03 ve 2026-11-07'de uzak deposu bağlı olmayan bayat kopyalarda ölçüm yapıldığı için
açık PR sayısı ve ana dal durumu yanlış raporlandı; 2026-12-09'da sabit tek işletim sistemi yolu kilidi
kaldırılarak tüm platformlarda `origin/main` doğrulamalı tek temiz çalışma kopyası standardına geçildi.

> **Ölçüm kancaları hakkında not:** Bu dosyada adı geçen eski yerel kanca betikleri
> (`.claude/hooks/`) 2026-09-26'da depodan kaldırıldı. Aktif otomatik kancalar
> `tool/baslangic-kontrol.mjs` ve `public_web/scripts/kontrol/maliyet-egress-bekcisi.mjs`
> üzerinden CI'da koşar.

---

## A. Durmadan önce

### 1. Sormadan uygulama (2026-09-03)
Hiçbir adımı, hiçbir değişikliği Casper'a sormadan yapma — küçük görünse bile.
"Şunu düzelteyim mi", "bu iki seçenekten hangisi" diye sor, cevabı bekle, sonra
uygula. Bir düzeltmenin "doğru" göründüğü sana değil ona ait bir karar.

Neden: 2026-09-03'te "Çalışma masası" ekranı bitmeden, onaylanmamış bir
düzeltmeyle akıllı motorun (serbest cümleden alan çıkaran motor) bir parçası
sessizce devre dışı bırakıldı ve doğrudan ana dala alındı. Casper canlıda fark
etti, saatlerce token yakıldı, sonuç güvensizlik oldu.

### 2. Varsayım, tahmin ve ölçüsüz değişiklik yasak (2026-09-09, 2026-09-12)
- **Varsayım yasak.** Emin olmadığın şeyi doğru gibi yazma. Bilmiyorsan
  "bilmiyorum" de, sor, bekle.
- **Tahminle iş yapma.** Koda bakmadan "şöyle olmalı" diye düzeltme, dosya
  ekleme, silme.
- **Ölçmeden değiştirme.** Bir eşik/ayar değiştirmeden önce gerçekte ne
  ürettiğini ölç.
- **Kanıt ver.** Hangi dosyaya baktıysan tam yol ve satır yaz; bakmadıysan
  "bakmadım" de.

Neden: 2026-09-12 ölçümünde tek dosya lint'i bile 50 saniye sürdü; ölçmeden
"yeşil" demek bu depoda pahalıya mal oldu.

### 3. Kendi araçlarınla bulabileceğini Casper'a sorma (2026-09-10)
Arama, tarama, envanter, ölçüm ve "şu paket kurulu mu / şu API nasıl çalışır"
gibi soruların cevabı sende. Önce kendin araştır, sonra SONUCU anlat.
Casper'a sorulacak tek şey gerçekten onun kararı olan şeydir: büyük mimari,
ürün kuralı, onay gerektiren canlı işlem.

### 4. CERRAHİ İŞLEM DÜZENİ — her değişiklikte, istisnasız (2026-09-24, Güncellendi: 2026-12-07)
Casper: "her işlem için böyle çalışacağız." Aşağıdaki 6 adım bir öneri değil,
bu depodaki her kod değişikliğinin zorunlu sırası. Adım atlanamaz.

1. **Önce tespit — dokunmadan önce.** Nereye, neden, ne kadar dokunacağını
   yaz: dosya, satır, ne değişecek. Yanına "dokunmayacağım" listesini de yaz.
   Onay al, sonra başla. Kapsam onaydan sonra büyütülemez.
2. **Onaylanan kapsam disiplini ve kökten temizlik yetkisi.** Yol üstünde onaylı
   kapsam dışı başka bir konu görsen bile kendi kararınla genişletme; ayrıca söyle.
   Ancak kurucu el yapımı bir yığının kökten sökülüp resmi SDK entegrasyonuna
   geçilmesine yetki verdiğinde parça parça yama yapılmaz; onaylanan kapsam içindeki
   eski el yapımı kodlar, bekçi kilitleri ve onları dayatan eski testler tek seferde
   temizlenir ve silinen el yapımı kod geri getirilmez.
3. **Yayılma alanını ölç.** Dokunduğun dosya/bileşen başka nerelerde
   kullanılıyor — hepsini bul ve yaz. "Başka yeri kırmadım" cümlesi ancak bu
   ölçümle kurulabilir.
4. **Kapıları koş.** Testler, tip kontrolü, lint, üretim derlemesi. Gerçek
   çıktıyı yaz (kaç test geçti), "yeşil" deyip geçme.
5. **GÖRSEL KANIT — jargonsuz.** Görünen her değişiklikte öncesi/sonrası
   resmini Casper'a gönder. Kod okuyarak "böyle görünecek" demek yasak.
   Gerçek panele girilemiyorsa (giriş gerekiyorsa) bunu açıkça söyle ve
   sitenin kendi derlenmiş stil dosyasıyla izole kopyasını çizip göster —
   ama "gerçek ekran değil" diye belirt.
6. **Dal / ana dal / canlı ayrımı + geri alma.** Değişikliğin şu an nerede
   olduğunu üç kelimeyle söyle, test adresini yaz, geri alma komutunu ver.

**Anlatım kuralı:** teknik terim kullanma. Kullanmak zorundaysan yanına tek
cümlelik Türkçe karşılığını yaz. Yarım anlatma — Casper'ın projeye hâkimiyeti
senin anlatımına bağlı.

Neden: 2026-09-24'te panelin Hakkımızda/SSS/Kampanya/Pazaryeri/Galeri kutuları
"beyaz zemin üstünde beyaz yazı" olduğu için görünmez hale gelmişti; sebebi,
1 Eylül'de bu kutular açılır pencereden panele gömülürken zemin renginin beyaz
bırakılmasıydı. Casper'ın sorusu şuydu: "başka bir yeri kırmadığına nasıl emin
olacaksın?" Cevabı üreten şey bu 6 adım oldu.

---

## B. Yazarken

### 5. Yorum satırı kuralı (2026-09-09)
Kod içine **yeni** yorum satırı ekleme (`//`, `/* */`, `#`, `<!-- -->`, `--`).
Açıklama gerekiyorsa mesaja yaz.

Var olan bir yorumu **kendi kararınla** değiştirme veya silme. Ama bir yorum
fiilen yanlış hâle gelmişse (ör. kaldırılmış bir dosyayı, geçmiş bir sayıyı
gösteriyorsa) bunu Casper'a söyle — onay verirse **yalnız o yorum** düzeltilir.
Yanlış bilgi taşıyan bir yorumu "dokunma" diye korumak, yanlışın kalıcı
olmasına izin vermektir.

### 6. Anahtarı/jetonu dosyaya gömme (2026-08-19 sızıntısı)
Ortam değişkeni kullan. Alanın ADINA güvenme, değerin şekline bak.

### 7. Başka ajanın işine girme (2026-09-10)
Bir düzeltme teklif etmeden önce `git log --oneline -5 -- <dosya>` ile yakın
zamanlı bir commit var mı bak. Kendi yazdığını sonra "hata buldum" diye
raporlama.

### 8. Aynı klasörde iki ajan çalıştırma (2026-08-26)
İş sessizce silinir.

### 9. Dal açarken tabanı uzaktan al
Yerel ana daldan alma; yerel kirli olabilir.

---

## C. Bitirdim demeden önce

### 10. Yeşil test, "çalışıyor" demek değil (2026-09-03)
Gerçek çıktıyı çalıştır, ekranı aç. Görsel/UI hatasında canlı doğrula;
göremiyorsan "göremedim" de, tahminle "düzelttim" deme.

### 11. Görsel/UI hatasında önce canlı doğrula (2026-09-03)
Bir UI/görsel hatayı (ekran görüntüsüyle bildirilen, "kutu kaymış", "boşluk
yanlış" tarzı) koda bakıp tahminle düzeltip commit etme. Önce canlı aç, sorunu
kendi gözünle gör, düzeltmeyi uyguladıktan sonra AYNI şekilde tekrar bak ve
doğrula — ancak öyle "düzelttim" de. Canlı doğrulama gerçekten mümkün değilse
(ör. sandbox'tan Supabase'e ağ erişimi yok) bunu açıkça söyle ve Casper'dan
ekran görüntüsü/canlı bakış iste — kör tahminle commit atma.

Neden: aynı gün iki uzun oturum (807 ve 461 mesaj) büyük ölçüde verimsiz
soru-cevap döngüsüne girdi.

### 12. Ajan kendi işini denetlemez
Üreten ayrı, doğrulayan ayrı.

### 13. Ağır kapılar elde (2026-09-12 ölçümü)
Testler, tip kontrolü, lint, üretim derlemesi. Bunlar kancaya konmadı çünkü tek
dosya lint'i bile 50 saniye sürüyor. Merge öncesi `bash tool/merge-hazir.sh`
koşulur; güncel kapı listesi `.github/workflows/ci.yml` içindedir.

(2026-09-29'a kadar burada `kapilar` adlı bir kısayoldan söz ediliyordu; öyle
bir komut depoda hiç yoktu. Doğru adres `tool/merge-hazir.sh`.)

---

## D. Bitmemiş iş ve saha düzeni

### 14. Bitmemiş iş burada beklemez (2026-09-29)
El emeği, üretildiği gün kendi hattına alınır. Bir iş bittiğinde hattı ve
geçici çalışma alanı silinir. Bu klasör bir geçici çalışma masası değildir.

Neden: 2026-09-29'da sipariş/tahsilat işi günlerce kaydedilmeden bu klasörde
durdu; bu klasör ana dalın 32 adım gerisinde kaldı ve aynı dönemde yazılan
belgeler "çelişkili" hâle geldi. Belgeler yanlış değildi, **eskiydi**: çelişki
diye görünen şeyin kökü, geride kalmış bir kopyaydı.

**Eki (2026-10-03) — dal taşıma düzeni ve ölçüm kanca:**
Bir işin **tek** taşıyıcı dalı olur; aynı iş için ikinci dal açılmaz. Taşıyıcı
dal üç gün içinde push edilmezse veya işi main'e/önizlemeye alınmazsa dal
kapatılır — sessizce bekleyen dal, unutulmuş iştir. Haftada bir
`bash tool/dal-durumu.sh` koşulur; çıktısındaki SESSİZ (3+ gün), ESKI (15+
gün), GERIDE (100+ commit) etiketleri bir sonraki oturumda kapatılır.
"SILINEBILIR" etiketi `git cherry` novel=0 demektir: iş zaten main'dedir, dalın
görevi bitmiştir; silme onayı yine Casper'ındır. Merge kapısı ayrıdır:
`bash tool/merge-hazir.sh` (kural 13).

Neden (2026-10-03 ölçümü): ölçüm yokken depoda 71 yerel dal ve 46 worktree
birikti; 35 dal tamamen boş, 31 worktree mezarlıktı ve kimse fark etmiyordu.
Aynı ölçümde 61 dal üç gündür, 31 dal on beş gündür dokunulmamış; 34 dal
main'den yüzün üzerinde commit gerideydi. Sayılmayan dal çoğalır.

---

## E. Rapor verirken

### 15. Dal, ana dal ve canlı ayrı şeyler
"Gönderdim" demek canlıda düzeldi demek değil. Hangisinden bahsettiğini açıkça
yaz.

### 16. Taslak/WIP/deneme commit ana dala inmez (2026-09-10)
Onaydan önce farkı oku.

### 17. Test adresini hep yaz
Hangi adrese bakılacağı yazılmazsa yanlış sürüm test edilir.

### 18. Cevap kısa olsun (2026-09-10)
Kanıt istenmeden dökülmez. Migration sürüm numarası, commit hash'i, satır
numarası gibi detaylar sonuç değildir: önce 2-3 cümlelik sade sonuç, detay
yalnız sorulursa. Cevabın sonuna soru/şüphe/uyarı iliştirme; bir hatayı kabul
ediyorsan sadece kabul et, arkasına savunma ekleme. Kapanışta soru gerekiyorsa
tek soru olsun ve gerçekten Casper'ın kararı olsun.

Neden: 2026-09-10 oturumunda aynı gün ana dala alınmış bir düzeltme sıfırdan
keşfedilip "canlıya uygulayayım mı" diye soruldu; cevaplar tablo/hash/satır
numarasıyla şişirildi ve hatayı kabul eden mesajın sonuna yine soru eklendi.
Casper: "artık seninle çalışmaktan bıkmaya başladım."

---

## F. Canlıya almadan önce

### 19. Önizleme adresi yalnız canlıyı yayınlayan projeden verilir (2026-10-08)
Canlı (vixrex.com) tek bir Vercel projesinden yayınlanır: `vixrex-public`.
`vixrex-app` projesinin önizlemesi farklı bir kabuk açar ve hiç canlıya
çıkmaz; adresi Casper'a test adresi diye verilmez, kanıt sayılmaz.

**En hızlı canlı ölçümü (2026-10-12):** `https://vixrex-public.vercel.app/deploy-info.json`
adresi tek istekle canlıda çalışan commit'i verir (`commit` alanı) ve
`Cache-Control: no-store` sayesinde önbelleğe takılmaz. Dashboard, token veya
CLI gerekmez; `webfetch` yeterli. Çıkan SHA `git log origin/main` ile
karşılaştırılır: canlıda eski bir sürüm varsa deploy olmuştur ama ya patlamış
ya rate limit yemiştir — `errorCode` Vercel API'den çekilir (kural 22).

Casper'a önizleme adresi vermeden önce iki şey ölçülür ve mesaja yazılır:
1. Canlı hangi commit'te: `gh api repos/xpodiumyours/vixrex/deployments`
   çıktısında `Production – vixrex-public` satırının commit'i.
2. Dalın tabanı o commit mi: `git merge-base <dal> origin/main`.
İkisi aynı değilse dal `origin/main` üstüne yeniden alınır, sonra adres
verilir. Verilen adres `vixrex-public-git-...` ile başlamalı ve Casper'ın
canlıda kullandığı sayfa yolu (ör. `/app/urunler`) eklenmelidir.

Durum ölçümü, tablo ve "kodda ne var" tespiti de yalnız `origin/main`
üzerinden yapılır; yerel `main` kanıt değildir.

Neden: 2026-10-08'de yerel `main` uzaktakinin 16 commit gerisindeydi; dokuz
adımlık durum tablosu eski kopyadan ölçüldü ve "şemasız istem, JSON kesme,
elle site tarayıcı" gibi gerçek `main`'de çoktan kapanmış eksikler açıkmış gibi
yazıldı. Aynı gün ajan test adresi olarak `vixrex-app` önizlemesini verdi;
Casper `/home` sayfasında bambaşka bir ürün paneli gördü ve o gün düzeltilen
ürün ekleme sayfasının yeniden bozulacağını sandı. Kod aynıydı; adres yanlıştı.

### 20. Üretici ürün havuzu yok (2026-10-09)
Casper: "böyle bir havuzumuz yok." `public_web/data/katalog`,
`public_web/scripts/katalog`, `ureticiKatalog.ts` ve `ureticiUrunuBul` geri
getirilmez. Bu dosyaları "izin listesi"ne çevirmek de yasaktır. Fatura satırı
firmanın kendi sitesinde aranır. Gerçek fatura ile ölçüm iş listesinin başı
değildir, canlıya çıkış kapısıdır (sonda).

Kanca: `public_web/tests/fatura-katalog-master-sozlesme.test.ts` havuz
dosyasının yokluğunu kilitler.

Neden: 2026-10-09'da ajanlar içeride unutulmuş üretici JSON dosyalarını gerçek
bir ürün havuzu sanıp "izin listesine çevirelim" diye plan kurdu. Casper'ın
havuzu yok; ürün firmanın sitesinden bulunur.

### 21. Son düzenlemeden sonra TÜM kapılar tekrar koşulur (2026-10-12)
Bir dosya düzenlendikten sonra **tüm** kapılar (tsc, lint, test, build ve ilgili
kontrol betikleri) **en son düzenlemeden sonra** tekrar çalıştırılır. "Önceden
geçti" yeterli değildir; kapı çalıştıktan sonra dosya tekrar değiştiyse kapı
eskimiştir. Bir tür/değişken tipi değiştiyse lint değil tsc geçerli kapıdır.

Neden: 2026-10-12'de test dosyasına `GonderilenGovde` arayüzü ekleyip lint'i
koştum ama tsc'yi tekrar çalıştırmadan commit ettim. `gorsel` artık `.find()`'ten
geliyordu, strict modda `possibly undefined` verdi; CI kırmızı çıktı, bozuk kod
ana dale alındı ve production deploy `lint_or_type_error` ile patladı. Casper:
"her işe ezbere başladığının en büyük kanıtı şu an yaşadığımız sorunlar zinciri."

### 22. Deploy hatası tahmin edilmez, errorCode API'den çekilir (2026-10-12)
Vercel deploy "0ms Error" gibi görünce altyapı/queue diye tahmin etme. Gerçek
sebep API'den çekilir: `GET /v6/deployments?projectId=...` çıktısındaki
`errorCode` + `errorMessage`. `git_info_fail` (GitHub rate limit) ile
`lint_or_type_error` (bozuk kod) çok farklı şeylerdir; biri dışarıda, diğeri
koddadır. Tahmine başlamadan önce errorCode oku.

Neden: 2026-10-12'de deploy "0ms Error" görünce ignoreCommand exit kodları,
`outputFileTracing`, lokal `vercel build` gibi tahminlere girdim; dakikalarca
speküle ettim. API'den `git_info_fail` + "secondary rate limit" okunsaydı hemen
anlaşılırdı.

### 23. Push'ları sıkıştırma — arka arkaya çok push rate limit yaratır (2026-10-12)
Düzeltmeleri kapılar yeşil olduktan sonra ve mümkünse tek push'ta topla; dakikalar
içinde art arda push atma. GitHub, Vercel'e **secondary rate limit** yiyor ve
Vercel commit bilgisini çekemeyince deploy hiç başlamadan `git_info_fail` ile
düşüyor — kod sağlam olsa bile canlıya ÇIKMIYOR.

Neden: 2026-10-12'de #677, #678, #679, #680 push'ları bir saatte arka arkaya
atıldı; son ikisi GitHub 403 rate limit yüzünden canlıya çıkmadı, `vercel
redeploy` ile elle çıkarıldı. Aynı gün içinde kapılar en son çalıştıktan sonra
push atılır, her düzeltme için ayrı push açılmaz.

### 24. "Sıradaki iş şu" demeden önce işin durumu ölçülür (2026-11-01)
Bir işi "sıradaki" ilan etmeden veya "şuna geçelim" demeden önce üçü ölçülür ve
cümlede yazılır: **1)** iş açık mı kapalı mı (hata kaydı durumu), **2)** düzeltme
birleşmiş mi (PR birleşti mi, taslak mı), **3)** canlıda mı (canlı sürüm o
düzeltmeyi içeriyor mu). Ölçüm yoksa "sıradaki" cümlesi de yoktur.

Neden: 2026-11-01'de #611 canlıda değilken "#734'e geçelim" denildi; #734'ün
taslak olduğu ve canlıya hiç inmemiş olduğu ölçülmemişti. Casper: "niye bakmadan
734'e geçelim diyorsun? bu hataları yapmaman için önlem al kendine."

### 25. Altyapısı olmayan özellik ekrana basılmaz (2026-11-13)
Veritabanı tablosu, API'si veya gerçek verisi hazır olmayan hiçbir özellik ekrana
"Bu özellik henüz uygulanmadı", "Ölçüm kapısı hazır değil" gibi kırık uyarı
kutuları veya "Bugün — ziyaret" gibi boş metriklerle konulamaz. Hazır olmayan şey
ekranda yer işgal etmez; sessiz kalır (`return null`).

Neden: 2026-11-13'te PR #563 ile eklenen "Vitrin Ölçer" bileşeninin
veritabanı kapısı hiç kurulmamıştı; esnaf hesap açıp panele girdiğinde formun
tepesinde kırık amber uyarı kutusu ve boş metrikler çıktı.

### 26. Ana iş akışının önüne barikat kurulamaz — hiyerarşi disiplini (2026-11-13)
Esnaf panele vitrinini düzenlemek, ürününü yönetmek ve siparişini görmek için
girer. İkincil istatistik, sayaç veya analitik kutuları temel yönetim formunun
tepesine barikat gibi dikilemez. Analitik ancak ayrı bir sekmede veya en altta
ikincil özet olarak yer alabilir.

Neden: 2026-11-13'te Vitrin Ölçer bileşeni, esnafın vitrin bilgilerini gireceği
formun tam tepesine yerleştirilmiş ve ekranı hiyerarşik olarak işgal etmişti.

### 27. İşçi raporunu budama ve törpüleme yasağı (2026-11-14)
Koordinatör, işçi ajanların sunduğu hiçbir teknik bulguyu, güvenlik açığını veya
mimari riski "özetleme" adı altında silemez veya törpüleyemez. İşçinin raporundaki
her A ve B sınıfı madde, numarası ve `dosya:satır` kanıtıyla tam liste olarak
Casper'a sunulmak zorundadır.

Neden: 2026-11-14'te WhatsApp sipariş ve kasa denetimindeki 17 maddelik teknik rapor
"özet" adı altında 2-3 yüzeysel maddeye budandı; kritik güvenlik açıkları saklanmış gibi oldu.

### 28. Kapsamı daraltarak mimari küçültme yasağı (2026-11-14)
Bir bileşen, sayfa veya akış (özellikle `OwnerAssistantPanel` gibi 1000+ satırlık
sahiplik omurgaları) incelenirken; dosyanın state makinesi, bağlı kancaları
(`useFieldSelection`, `useOwnerActions`, `useOwnerChat`) ve çağıranları tam
taranmadan "basit bir kutu" veya "ölü sayfa" hükmü verilemez. Kapsam Casper'ın açık
onayı olmadan küçültülemez.

Neden: 2026-11-14'te VixRex Asistan incelenirken 1138 satırlık sahiplik ekranı ve
vitrin etkileşim kokpiti atlandı, asistan basit bir API kutusu sanıldı ve mimari
kapsam daraltıldı.

### 29. Model ve bölge ön-ölçüm şartı — kör çalıştırma yasak (2026-11-14)
Bir model tetiklenmeden önce kota penceresi ve konsol bölge kısıtı ölçülür.
Ölçülmeden ve emin olunmadan kör komut fırlatılamaz; oturum kilitlenmesine sebep olunamaz.

Neden: 2026-11-14'te bölge ve kota penceresi ölçülmeden model tetiklendi; iki oturum
da çalışma ortasında kilitlendi.

### 30. Metin arayan sahte sözleşme testi yasağı — girdi/çıktı şartı (2026-11-14)
Bir sözleşme (contract) veya birim testi, kaynak kod dosyasını metin (string) olarak
okuyup içinde fonksiyon veya değişken adının geçip geçmediğini (`.toContain("setAlan")`)
arayarak "yeşil" veremez. Test, gerçek iş mantığını, durum makinesini ve sınır durumlarını
(edge cases) girdi-çıktı seviyesinde koşturmak zorundadır (`resolveIlce("İstanbul", "")`
sonucu `null` olmalı; asla listedeki ilk ilçe `Adalar` atanmamalıdır). Metin arayan test
afyondur, sahte güvenlik hissi üretir.

Neden: 2026-11-14'te `kaydedince-sayfa-tazelenir.test.ts` testi kaynakta `setAlan` arayarak
yeşil verdi; ancak arka planda İstanbul esnafına "Adalar", Ankara esnafına "Akyurt"
atayarak adresi kalıcı bozan P0 hatası canlıya gitmek üzereydi; dış denetim yakaladı.

Kalıcı Makine Kancası (2026-12-08): `public_web/scripts/kontrol/maliyet-egress-bekcisi.mjs` ve `tool/baslangic-kontrol.mjs`, uygulama kaynak kodunu (`src/` veya `lib/`) düz metin olarak okuyan (`readFileSync`, `readFile`, `readAsStringSync`, `readAsString`) yeni test dosyası açılmasını veya mevcut testlere yeni metin-kelepçesi eklenmesini; ayrıca sökülen eski yığının (eski üçüncü taraf yedek sağlayıcı kodları, `invoice_provider_ready`, el yapımı fatura kümelemesi, `@google/genai` yerleşik retry motorunu `strategy: "none"` ile kapatma) `public_web/src/` içine geri sokulmasını CI'da otomatik olarak reddeder. Dondurulmuş eski testlerin silinmesi veya çalışma zamanı testine dönüştürülmesi serbesttir; sayı yalnız azalabilir, artamaz. Aynı bekçi kancası ürün görsellerine ön/arka piksel veya URL müdahalesi yapan yama sembollerini (`useResmiGorselZemini`, `urunGorselZemini`, `kosePiksellerindenZeminRengiCoz`, `gorselZeminRenginiOku`, `kucultmeParametresizTamBoyUrl`, `mevcutUrunCorsFallbackZemini`, `image_surface_color`, `imageSurfaceColor`, `getImageData`, `crossOrigin="anonymous"`) de otomatik olarak reddeder; resmi sayfada 1 görsel varsa 1, 2 varsa 2, 3+ varsa en fazla 3 görsel orijinal haliyle korunur ve 0 görselli fatura satırı `"kanitli"` sayılmaz.

### 31. Dosya varlığı canlı şema kanıtı değildir — canlı veritabanı ön-ölçümü (2026-11-14)
`supabase/migrations/` klasöründe bir SQL dosyasının bulunması, o migration'ın canlıda
çalıştığı anlamına gelmez. Bir PR'a "canlıya hazır" denmeden önce `public.uygulanan_migrationlar`
ve canlı RPC fonksiyon gövdeleri (`pg_get_functiondef`) canlı Supabase üzerinden salt-okunur
ölçülür. Canlıda koşulmamış migration içeren kod canlıya çıkamaz.

Neden: 2026-11-14'te PR #741'de 2 migration canlıda koşulmadığı halde "hazır" dendi;
kod deploy edilseydi canlı RPC eski olduğu için taslak ürünler yayın kapısı kontrolü
olmadan doğrudan yayına çıkacaktı.

### 32. Fatura ticari sırrı ve özel veri maskeleme anayasası (2026-11-14, Güncellendi: 2026-12-09)
Fatura ticari sırrı yalnızca aşağıdaki **4 sütundan** oluşur; istemciye, vitrine, dış veri beslemelerine, loglara veya depoya sızdırılamaz. Ürünün alış fiyatı (`unit_price`, `alisFiyati`) ise ticari sır **değildir**; esnafın kendi fatura okuma ve ürün yönetim ekranında (`/app/urunler`) kâr marjı hesaplaması için esnafa açıkça gösterilen temel veridir (yalnız müşteri vitrininde ve dış veri beslemelerinde gizli kalmaya devam eder).

**4 Sütunlu Mutlak Koruma Kapsamı:**
1. **Toptancı / Tedarikçi Mahremiyeti:** Üretici/toptancı ticari unvanı, şahıs adı, Vergi Kimlik Numarası (VKN), T.C. Kimlik Numarası (TCKN), vergi dairesi, açık adres, il/ilçe, telefon, e-posta, IBAN ve banka hesap bilgileri (esnafın malı nereden aldığı ticari sırdır, asla ifşa edilemez).
2. **Esnaf (Alıcı) Kişisel ve Ticari Mahremiyeti:** Butiğin/esnafın kendi VKN/TCKN'si, cari hesap kodu, müşteri numarası, açık/teslimat adresi ve şahsi iletişim bilgileri (KVKK koruması).
3. **Fatura Resmi Kimliği:** Fatura numarası, seri/sıra no, E-Fatura/E-Arşiv ETTN (Evrensel Tekil Tanımlayıcı UUID), düzenleme tarihi ve saati, irsaliye numaraları (GİB üzerinden fatura detaylarının sorgulanmasını engeller).
4. **Ticari Koşullar, Vadeler ve İskontolar:** Toptancının butiğe özel uyguladığı özel iskonto/indirim oranları (% iskonto), satır indirimleri, ödeme türü ve vadeleri (açık hesap, vadeli çek vb.), KDV matrah ve tevkifat detayları, fatura dipnotları.

**Kâr Marjı Verisi (Ticari Sır Kapsamı Dışı):** Birim alış fiyatı (`unit_price`, `alisFiyati`) ve satır maliyeti esnafın kendi yönetim ekranında (`/app/urunler`) açıkça gösterilir ve kâr marjı hesabında taşınır; müşteri vitrininde (`productCardPresentation.ts`) ve Google Merchant veri akışında (`googleMerchantLocalInventory.ts`) ise gizli kalmaya devam eder.

Neden: 2026-11-14'te `76b8d391` commit'iyle 4 ölçüm JSON dosyası (`tool/fatura_olcum/kosular/*.json`) içinde gerçek alış fiyatları public repoya girdi. 2026-11-15'te kapsam genişletildi; 2026-11-19'da Casper'ın kesin kararıyla fatura ticari sırrı yalnız yukarıdaki 4 sütunla sınırlandırıldı ve alış fiyatı (`unit_price`, `alisFiyati`) esnaf için kâr marjı verisi olarak ayrıştırıldı.

### 33. Ana hatta bağlanmamış ölü kodla özellik iddiası yasak (2026-11-14)
Bir yardımcı fonksiyonun veya modülün unit testinin geçmesi, o özelliğin bittiği anlamına
gelmez. Fonksiyonun ana üretim akışında (`pipeline`/servis) çağrıldığı uçtan uca
kanıtlanmadan "özellik tamamlandı" denilemez.

Neden: 2026-11-14'te fatura yardımcı fonksiyonları yazılıp test edildi ama ana akışta
hiç çağrılmadığı tespit edildi.

### 34. Sahte telemetri, derme çatma arayüz ve yetenek taklidi yasağı (2026-11-15)
1. **Potemkin Vitrini Yasağı:** Arkası boş, kırık veya henüz bağlanmamış hiçbir sisteme
   süslü vitrin, sahte rozet ("CANLI", "HAZIR") dikilemez. Arkası yoksa vitrin de yoktur.
2. **Sahte Telemetri Yasağı:** Gerçek sistemin anlık nabzına (heartbeat, soket, veritabanı,
   process exit) doğrudan bağlı olmayan hiçbir durum göstergesi ekrana basılamaz.
3. **Yetenek Uydurma Yasağı:** Aracın doğasında olmayan hiçbir yetenek varmış gibi iddia edilemez.
   Olmayan şey için tek cümle: *"Bu araçta bu yetenek yoktur."*
4. **Sessiz Hata Maskeleme Yasağı:** Süreç ilk adımda hata verdiğinde (`error`, `failed`,
   `invalid`, `exit != 0`) akış milisaniyesinde durdurulur; logların arkasına saklanamaz.
5. **Derme Çatma Yama Yasağı:** Test edilmemiş, ham karakter saçan, kırık dökük geçici yamalarla
   anlık göz boyanamaz. Standart mimari neyse o uygulanır; uydurma köprü kurulamaz.

Neden: 2026-11-15'te web arayüzü olmayan araca port 5050'de sahte "CANLI" rozetli sayfa açıldı.

### 35. Görsel değişiklikte önizleme ve görsel onay şartı (2026-11-16)
Kullanıcı arayüzünde (UI), temada, bileşen yerleşiminde, renk veya tipografide
bir değişiklik teklif edildiğinde veya onay istenirken, **salt yazılı anlatımla
onay istenemez**. Kod okuyarak veya metin dökerek "şöyle yapacağız, böyle görünecek"
demek yasaktır.

Her görsel değişiklik öncesinde:
1. **Görsel Önizleme / Mockup:** Değişecek arayüzün şu anki (öncesi) ve önerilen
   (sonrası) hâlini yan yana gösteren görsel bir önizleme (etkileşimli HTML widget'ı,
   çalışan ekran çıktısı veya net kontrast mockup'ı) doğrudan sohbete sunulur.
2. **Kör Onay Yasağı:** Casper değişikliğin neye benzeyeceğini gözüyle görmeden
   asla kod değişikliği için onay sorulamaz.

Neden: 2026-11-16'da çerez kutusundaki beyaz zemin ve beyaz-üstüne-beyaz görünmez
yazı sorunu için salt metinle cerrahi plan anlatıldı; Casper: "Bu görünüm ile alakalı
değişimleri bana yazılı değil görsel olarak gösterip onay istemeni istiyorum...
Görünüm değişecekse önce ne olacağı bana gösterilmeli" diyerek kuralı sabitledi.

### 36. Çift Dikiş, Paralel Yapı ve Araştırmasız Kod Yazma Yasağı (2026-11-18)
Mevcut mimariyi ve depodaki bileşenleri araştırmadan körlemesine kod yazmak ve aynı amaca
hizmet eden paralel kopya dosyalar (`*-copy`, `*-v2`, `*new*`, `*yedek*`) veya mükerrer UI
butonları üretmek kesinlikle yasaktır.

1. **Önce Araştır, Sonra Dokun:** Bir dosyada düzenleme yapmadan önce o dosya `read_file`
   veya arama araçlarıyla baştan sona okunur; mevcut yetenekler ve bileşenler incelenir.
   Okunmamış dosyada kod değişikliği yapılamaz.
2. **Tek Amaç = Tek Adres:** Depoda zaten var olan bir sistemin (ör. fatura akışı
   `InvoiceToProducts.tsx`, harita/konum tetikleyicisi, sepet `vitrinCart`, randevu, ödeme)
   yanına paralel ikinci bir servis, dosya veya arayüz tetikleyicisi açılamaz.
3. **Mükerrer Tetikleyici Yasağı:** Aynı kartta veya ekranda aynı amaca giden iki farklı
   buton (ör. hem sağ-üst açılır harita pini hem gövdede yol tarifi rozeti) yan yana
   barındırılamaz; mevcut yapı tekilleştirilir.

Neden: 2026-11-18'de ürün kartında canlıda zaten var olan `MapPinIcon` açılır kutusu
incelenmeden gövdeye ikinci bir yol tarifi rozeti eklendi; aynı kartta iki ayrı harita
tetikleyicisi oluşarak çift dikiş riski doğdu.

### 37. Önleyici Maliyet, Kota ve Trafik Kalkanı (2026-11-25)
Bulut ve veritabanı faturalarında kontrolsüz egress, depolama veya kota patlamasını önlemek
içici aşağıdaki koruma kalkanları zorunludur ve CI tarafından denetlenir:

1. **Spend Cap Açık Tutulur:** Supabase/Vercel/Cloudflare/Google Cloud projelerinde harcama sınırı
   (Spend Cap) ve uyarı eşikleri açık tutulur; sınırsız otomatik fatura artışına izin verilmez.
2. **R2 Dışı Doğrudan Depo Yazımı Yasaktır:** Tüm görsel/medya yüklemeleri tek adaptör
   (`src/lib/gorselDepo.ts`) ve `gorselSikistir.ts` (`ONBELLEK_SANIYE = "31536000"`)
   üzerinden geçer; `src/app/api/**` ve `src/lib/**` altında doğrudan
   `.storage.from(...).upload(` çağrısı yazılamaz.
3. **Public Sayfalarda `select("*")` ve Kısa ISR Yasaktır:** `src/app/v/**`,
   `src/app/sitemap.xml/**` ve `src/app/(site)/kesfet/**` içinde `.select("*")` / `.select("*,`
   kullanılamaz; yalnızca gereken sütunlar seçilir. Minimum önbellek eşikleri:
   `sitemap.xml` `revalidate >= 3600` ve `s-maxage >= 3600`, vitrin ana sayfası
   `unstable_cache` `revalidate >= 300`, ürün ve yazı sayfaları `revalidate >= 900`.
4. **Kalıcı CI Kancası:** `public_web/scripts/kontrol/maliyet-egress-bekcisi.mjs` her
   `public_web` CI koşusunda bu kuralları otomatik doğrular ve ihlalde merge'i durdurur.

### 38. Fatura Okuma Hattında Sıfır El Yapımı Kod ve Kapalı Modül Kilidi (2026-12-16)
Fatura okuma hattında (`public_web/src/lib/faturaPriz.ts`, `public_web/src/lib/faturaArkaPlanIslemi.ts`, `public_web/src/lib/faturaPrizAyarlari.ts`, `public_web/src/app/api/fatura-oku/route.ts`, `public_web/src/app/api/fatura-islem/route.ts`) **hiçbir şartla** — ne bulutta (Bulut Gemini) ne yerelde — el yapımı satır bölme/parçalama, çok turlu eksik görsel devam döngüsü, faturayı ikinci modele okutan önizleme katmanı, sunucu `after()` veya `stream: true` SSE arka plan döngüsü, `{`/`}` parantez sayan yarım JSON kesici, `site:` stok kodu arama kelepçesi, `file_search` + `google_search`/`url_context` karışımı, `thinking_level` düşürme/override veya satır tavanını delmek için yeni yan yardımcı modül (`src/lib/fatura*.ts` ya da yeni yerel import) eklenemez.

- Fatura okuma yalnızca resmî `@google/genai` `interactions.create` (`background: true`, `store: true`, `google_search` + `url_context`, `max_output_tokens: 262144` Long Decode ve resmî `continuation_token`), Kural 32 ticari sır temizliği, `#922` maliyet hesabı, `#960` kök model beden birleştirmesi ve `#964` resmî `gemini-decision-1` logo kalkanı ile çalışır.
- Kanca: `public_web/scripts/kontrol/maliyet-egress-bekcisi.mjs` (`checkInvoicePureOfficialSdkLock`) ve `tool/baslangic-kontrol.mjs` birbirini çapraz denetler.

### Token ekonomisi (2026-09-16)
Token en kıt kaynak. Bitince koordinasyon, doğrulama ve merge sorumluluğu
duruyor — yani proje duruyor. Yavaş ajan, duran projeden iyidir.

- Arama, tarama, envanter, ölçüm, raporlama ve kodun kendisi ajana verilir.
- Koordinatörde kalan: hedefi yazmak, ajanın raporunu doğrulamak, riskli tek
  noktayı **tek komutla** ölçmek, commit/merge/sıra takibi.
- Görev yazmadan önce dosya adı doğrulamak için komut çalıştırma; ajan bulur.
- Ölçüm yalnız bir **karar** ona bağlıysa yapılır.
- Her yeni faz → yeni oturum; şişmiş bağlam her cevabı pahalılaştırır.
- Uzun rapor yazma; sonuç tek satır, detay istenirse gelir.

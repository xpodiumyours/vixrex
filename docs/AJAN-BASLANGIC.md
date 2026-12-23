# Ajan Başlangıç Haritası

> Bu belge plan değil, günlük değil. Tek işi: "hangi bilgiye nereden bakılır" sorusunu
> tek yerde cevaplamak ve ezbere konuşmayı ölçülebilir bir yasak yapmak. Kural kitabı
> [AGENTS.md](../AGENTS.md)'de; bu belge **harita**dır.
>
> Son doğrulama: 2026-12-23 · Temel SHA: `dde4c471` (`#1000`; `21` vitrin alanı, `#977` 2 adımlı üretici site haritası, `#979`/`#983`/`#1000` 48 saatlik üretici telif uyar-kaldır kalkanı, `#985` 2 Saat Rafta Ayırt + `/islem-rehberi`, `#993`/`#995` Kurucu Esnaf Tarifesi + 4 AI maliyet kalkanı, `#997`/`#998`/`#999` mobil asistan anlık vitrin senkronu ve fatura hazır/taslak ayrımı, `#968` Long Decode + Kural 38, `#969` ISR + 12'li kuyruk, tek tık konum vekili, Vercel `fra1` ve Google Play `1.0.1` / `10025` canlı yayın)

## 0. Oturum açılışı — 4 adım

1. **Depo dışı çalışma defterleri (yalnız mevcutsa).** `CALISMA-DEFTERI.md` ve `DEFTER.md`
   yalnız kurucunun kendi yerel ortamında depo dışında bulunur. Linux, macOS, CI veya bulut
   terminalinde bu dosyalar yoksa arama yapma; "defter yok" de ve canlı ölçümlerle devam et.
   Depoda ikinci bir defter açma.
2. **Kapıyı koş.** PowerShell kuruluysa `pwsh -NoProfile -File tool/ajan-baslangic.ps1`, değilse
   `node tool/baslangic-kontrol.mjs` ile birlikte aşağıdaki üç canlı ölçümü doğrudan al.
   Çıktısı olmadan "durum şu", "düzeldi", "çalışıyor", "canlıda" denmez.

   | Çıkış kodu | Anlamı | Ajan ne yapar |
   |---|---|---|
   | 0 | Ölçüm tam; canlı = ana dal | Normal çalışır |
   | 1 | Ölçüm kısmi (canlı veya PR okunamadı) | "ölçülmedi" yazar, iddia kurmaz |
   | 2 | Ana dal okunamadı | Durur, sebebi yazar; tahmin yürütmez |
   | 3 | Canlı ana daldan ayrı | "canlı geride" yazar; "canlıda" demez |
   | 4 | Sistem parçası eksik (bu belge/AGENTS/README bağı kopuk) | Kurcalamaz, bildirir |
   | 5 | Yalnız `-Kod` ile: harita yok/bayat | Kod değiştirmez; önce `graphify update .` |

   `pwsh` yoksa (Linux/macOS/bulut ortamı): aşağıdaki tablodaki üç komutu doğrudan koş, sonucu yaz.
   Kapı yok diye ölçümsüz konuşulmaz. `gh` de yoksa iki ölçüm `curl` ile alınır:
   `curl -s https://api.github.com/repos/xpodiumyours/vixrex/commits/main` (ana dal `sha`)
   ve `curl -s https://vixrex-public.vercel.app/deploy-info.json` (canlı `commit`).
3. **Haritayı oku.** Bu belge.
4. **Sonra cevap ver.** Başka ajanın raporu kanıt değildir.

Kapı ölçüm kaydı: `.olcum/ajan/acilis.log` — yerel makinede tutulur, depoya girmez.

## 1. Gerçek nerede — tek tablo

| Soru | Kaynak | Tek komut / yol | Kanıtlar | Kanıtlamaz |
|---|---|---|---|---|
| Ana dal hangi commit? | GitHub API | `gh api repos/xpodiumyours/vixrex/commits/main --jq .sha` | uzaktaki ana dalı | yerel kopyayı |
| Canlı hangi commit? | `deploy-info.json` (Vercel `vixrex-public`) | `curl -s https://vixrex-public.vercel.app/deploy-info.json` | gerçekten yayındaki sürümü | ana dalı (yayın geride olabilir) |
| Sunucu bölgesi ve sağlık | Vercel `vixrex-public` (`fra1`) | `curl -sI https://vixrex.com/api/health` (`x-vercel-id` → `fra1`) | canlı sunucu bölgesini ve API sağlığını | istemci önbelleğini |
| Yayın kaydı (yedek) | GitHub deployment | `gh api "repos/xpodiumyours/vixrex/deployments?environment=Production%20%E2%80%93%20vixrex-public"` | en son üretim yayınının commit'i ve durumu | derlemenin başarısını tek başına (status'a bak) |
| Google Play canlı sürüm | Play Developer API v3 (`com.vixrex.app`) | `.github/scripts/publish_google_play.py` · `production` kanalı (`1.0.1` / `10025`) | Google Play üretim yayınını | web dağıtımını |
| Açık PR | GitHub | `gh pr list --state open --limit 200` | açık ve taslak işleri | işin canlıda olduğunu |
| Yerel kopya | git (yerel) | `git log --oneline -1` · `git status` | yalnız bu çalışma alanını | uzaktaki gerçeği; yerel ref bayat olabilir |
| Veritabanı satırı | Supabase (proje `chfulefxczbgurtgavtp`) | Supabase MCP (okuma) veya SQL editör çıktısı | gerçek satırı | kodu |
| Fatura / ürün kartı akışı | kod + DB | `public_web/src/lib/fatura*` · `invoice_jobs` / `invoice_job_lines` | kuralın kodda ne yaptığını | canlı davranışı (ekran/DB ölçümü ayrı) |
| Tek tık konum vekili | kod + canlı API | `public_web/src/app/api/location/reverse-geocode/route.ts` · `lib/services/location_service.dart` | web ve mobilde ortak OSM Nominatim vekilini | cihaz GPS izin durumunu |
| Yapay zekâ keşif dizini | `public_web` rotaları | `public_web/src/app/llms.txt/route.ts` · `public_web/src/app/llms-full.txt/route.ts` (3600 sn önbellek) | yayınlı ve demo olmayan mağaza/ürün dizinini | taslak veya demo mağazaları; Google Arama `llms.txt`'yi kullanmaz (diğer AI botları için tamamlayıcıdır) |
| Kod ilişkisi / etki | Graphify (yerel CLI ya da MCP) | `graphify affected "X"` · `graphify query "..."` · MCP: `graphify_impact` | kod bağımlılıklarını | canlıyı ve DB'yi |

Not: her satır tek başına yeterli değildir. "Canlıda" cümlesi için canlı satırı,
"düzeldi" cümlesi için test çıktısı şarttır. Yerel `git` ref'i kanıt sayılmaz.

## 2. Anahtarlar nerede yaşar (değer asla yazılmaz)

| Anahtar türü | Yeri | Not |
|---|---|---|
| Google Gemini (`GEMINI_API_KEY`, `GOOGLE_API_KEY`, `GEMINI_FATURA_MODEL`, `GEMINI_KARAR_MODEL`, `GEMINI_FATURA_TIMEOUT_MS`, `GEMINI_ASISTAN_MODEL`, `GEMINI_ASISTAN_TIMEOUT_MS`, `GEMINI_VITRIN_SEO_MODEL`, `GEMINI_FILE_SEARCH_STORE_NAMES`, `GEMINI_FATURA_TALIMAT`, `GEMINI_FATURA_EK_TALIMAT`) | `public_web/.env.local` · Vercel `vixrex-public` | Tek resmî `@google/genai` fatura okuma (`google_search` + `url_context` + `gemini-decision-1`), sahip asistanı (`vixrexAsistanPriz.ts`), sıfır-şablon vitrin SEO/rehber (`vitrinSeoPriz.ts`, `blogAsistan.ts`) değişken **adları** (değer yazılmaz; fatura hattında `file_search` karışımı Kural 38 ile ayrılmıştır) |
| Google Play Yayın (`GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`) | GitHub Actions Secrets (`xpodiumyours/vixrex`) | Resmî Google Play Developer API v3 üzerinden imzalı AAB + Türkçe sürüm notu yüklemesi |
| Supabase, Cloudflare R2, Instagram, Turnstile, reCAPTCHA, OneSignal | `public_web/.env.local` | depo dışı; değer sohbete yapıştırılmaz |
| Canlı ortam | Vercel `vixrex-public` ortam değişkenleri | panelden yönetilir; depoya girmez |
| Flutter panel | `dart_defines.local.json` | depo dışı; örneği `dart_defines.example.json` |
| CLI oturumları | `gh` (xpodiumyours), `vercel` (xpodiumyours) | kuruluysa hazır; yoksa ajan "yok" der |
| Veritabanı okuma | Supabase MCP (`chfulefxczbgurtgavtp`) | DSH'de DB bağlantısı/yazma yok (`DATABASE_URL` boş) |

Kural: ajan **anahtar istemez**. Anahtar yoksa "yok" der, okuma/ölçümle devam eder;
canlıya/veritabanına yazmaz. Depo herkese açıktır; hiçbir anahtar veya kişisel not
commit edilmez.

## 2.5 Platform bağlantıları — canlı kanıt (2026-12-14)

Kapı her açılışta bunları **salt okunur** ölçer; değer uydurulmaz.

| Platform | Kanıt komutu | Bugünkü ölçüm | Yazma sınırı |
|---|---|---|---|
| GitHub | `gh auth status` | BAĞLI (xpodiumyours) | okuma serbest; push/merge onayla |
| Vercel | `deploy-info.json` + `/api/health` (`fra1`) | BAĞLI (HTTP 200) | deploy/rollback onayla |
| Supabase | REST okuma + MCP ucu | BAĞLI (REST 200) · salt okunur ilkesi gereği yalnız REST okunur | migration/veri yazma onayla |
| Google Play Console | `android-apk.yml` + Play Developer API v3 | BAĞLI (`com.vixrex.app` `1.0.1` / `10025` `production`) | yeni sürüm yayını onayla |
| Graphify | yerel `graphify` + MCP ucu | YEREL / BULUT MCP | harita okuma serbest; `remember`/`set_workspace` onayla |

MCP uçları `https://api.graphify.com/mcp`, `https://mcp.vercel.com`,
`https://mcp.supabase.com/mcp?project_ref=chfulefxczbgurtgavtp` ve `.mcp.json`'da tanımlıdır.
Her ölçüm yalnız o servisin kendi oturumunu kullanır; bir servisin jetonu başka servise gönderilmez.

## 2.6 Platformlar arası bağlantı navigasyonu (2026-12-23)

Google Gemini (`@google/genai` Interactions API), yayın sonrası sıfır-şablon otomatik vitrin SEO, SSS ve rehber prizi (`vitrinSeoPriz.ts`, `blogAsistan.ts`), ilçe-marka yerel ağı (`/kesfet/yerel/:ilce/:marka` + `/sitemap-yerel.xml`), Vercel (`fra1`), Supabase, Cloudflare R2 (`cdn.vixrex.com`), Google Merchant API v1, Google Business Profile API v1, Google Play Console (`1.0.1` / `10025`), tek tık konum vekili (`/api/location/reverse-geocode`), üretici telif uyar-kaldır kalkanı (`/telif-bildirimi` + `/api/copyright-takedown`, 48 saat yasal süre), `2 Saat Rafta Ayırt` (`create_product_hold`, `/islem-rehberi`) ve 5 katmanlı **SEO · AEO · GEO · AIO · SXO** esnaf + üretici dijital iz mimarisi için [Platform Bağlantı Haritası](PLATFORM-BAGLANTI-HARITASI.md) ile [makinece okunabilir ilişki grafiği](platform-baglanti-haritasi.json) birlikte okunur.

Kurucu Esnaf Tarifesi tek kaynak: `shared/fiyatlandirma.json` — `tanisma` (14 gün deneme), `pasif_kartvizit` (0 TL · 10 ürün), `esnaf_vitrin`, `buyuyen_magaza`, `pro_magaza` katmanları ve `ek_fatura_5` / `ek_fatura_15` paketleri (`#993`, `#995`). Dört AI maliyet kalkanı: fatura okuma adet/satır, asistan mesajı, blog yazısı, SEO yenileme kotaları.

Bu iki kayıt canlı anahtar içermez. `main`, PR ve canlı bağımsız doğrulanır; sunucu sırları asla GitHub'a çıkarılmaz.

## 3. Hangi belge tarihsel — hangisi güncel (2026-12-23)

| Belge | Sınıf | Not |
|---|---|---|
| [AGENTS.md](../AGENTS.md) | kural (tek adres) | çalışma tarzı; kurucunun aktif sohbet talimatı en üsttedir |
| [DESIGN.md](../DESIGN.md) | kural (görsel anayasa, kilitli 22 Kasım 2026) | 6 çekirdek tasarım kararı, renk tokenları, tek logo kaynağı, kesin yasaklar; `node tool/baslangic-kontrol.mjs` denetler |
| [README.md](../README.md) | tanıtım | depo mimarisi, URL/asistan/SEO hatları ve Google Play / Vercel yayın özeti |
| [PLATFORM-BAGLANTI-HARITASI.md](PLATFORM-BAGLANTI-HARITASI.md) ve [platform-baglanti-haritasi.json](platform-baglanti-haritasi.json) | 2026-12-23 bağlantı envanteri (`dde4c471`) | 9 adımlı saf `@google/genai` zinciri (`21` vitrin alanı, `#977` site haritası, `#979`/`#983`/`#1000` telif kalkanı, `#985` rafta ayırt, `#993`/`#995` tarife, `#997`/`#998`/`#999` asistan ve fatura ayrımı, `#968` Long Decode + Kural 38, `#969` ISR), Kural 32 sınırları, resmî görsel/KVKK ilkeleri, 5 katmanlı SEO/AEO/GEO/AIO/SXO dijital iz, Vercel `fra1`, Google Play `1.0.1` (`10025`), anahtar ADLARI |
| [play-store-hazirlik.md](play-store-hazirlik.md) | canlı yayın rehberi | `com.vixrex.app` `1.0.1` (`10025`) üretim yayını, Data Safety, çalışan `assetlinks.json` ve otomatik AAB dağıtımı |
| `docs/ANA-DENETIM-KAYDI.md` | yerel kayıt | yerel ortamda varsa okunur, depoda **değil**; yoksa yok say |
| `docs/FATURA-KART-HATTI-KARARLARI.md`, `docs/PRESET-TEMIZLIK-PLANI.md`, `docs/P0-01-GORSEL-HAKLARI-KESINTISIZ-GECIS.md` | **kaldırıldı** | eski el yapımı kümeleme, adres süzgeci, el yapımı izin/barkod havuzu ve eski yedek servis kalıntıları söküldü; geri getirilmez |
| `FATURADAN-VITRINE-MASTER-PLAN.md`, `FATURA-URUN-KARTI-PLAN.md`, `URUN-EKLE-FATURA-DURUM.md`, `vixrex_faturadan_vitrin_HEDEF-ve-tasarim-plani.md` | **kaldırıldı** | tarihi geçmiş/çelişkili eski ajan plan ve ölçüm kalıntıları temizlendi |
| `docs/vitrin-gorunum-referans.md` | aktüel referans | — |
| `docs/vitrin-kart-standardi.md` | aktüel standart | — |
| `docs/esnaf-yolculugu-kurumsal-kalite-tespit.md` | tarihsel ölçüm + 2026-12-23 eşitlemesi | En üstte güncel durum (`dde4c471` / `#1000`: 21 alan, 6 zorunlu adım, sahte puan sökümü, `0ms` asistan senkronu, `#999` hazır/taslak ayrımı); gövde 2026-10-27 ölçümüdür |
| `TAKIP.md`, `VIXREX_RULES.md` ve Eylül 2026'da donmuş eski kontrol haritası klasörü | **kaldırıldı** | Eski/bölünmüş kural ve takip kalıntıları tamamen silindi; tek kural adresi [AGENTS.md](../AGENTS.md), harita burasıdır; geri getirilmez |

Kural: tarihsel belge okunabilir; **güncel iş listesi yerine geçmez** ve kurucunun aktif sohbet talimatının önüne geçemez.

## 4. Ezbere konuşma yasağı — ölçülebilir tanım

| Cümle | Kanıt şartı |
|---|---|
| "Sistem şöyle / durum şu" | kapı çıktısı (ana dal + canlı + PR) |
| "Düzeldi / çalışıyor" | test çıktısı + ekran/ölçüm (dosya:satır) |
| "Canlıda" | `deploy-info.json` commit'i = ana dal |
| "Başka yeri kırmadım" | etkilenen dosya listesi (Graphify veya `grep` + dosya:satır) |

Kanıt yoksa cümle kurulmaz; yerine **"ölçülmedi"** yazılır. "Bilmiyorum" demek serbesttir,
uydurmak yasaktır. Başka ajanın raporu kanıt değildir.

## 5. Değişiklikten önce (cerrahi sıra)

[AGENTS.md](../AGENTS.md) kural 4 aynen geçerlidir.

Bu belgeden gelen ek:
- Etki listesi: Graphify bağlıysa `graphify_impact`; değilse `grep` + `dosya:satır`.
  Liste yoksa "başka yeri kırmadım" denmez.
- Kod değişikliği PR'ının gövdesinde **`Graphify etki: <Sembol> → <dosya:satır...>`** satırı
  zorunludur. CI'daki **Ajan başlangıç haritası** işi bunu denetler
  (`tool/baslangic-kontrol.mjs --pr`); satır yoksa PR kırmızı olur.
- Görünen değişiklikte öncesi/sonrası ekran; gösteremiyorsan "gösteremedim" de.

## 6. Graphify — iki yol: yerel harita ve hosted MCP

**Yerel (her ajan, komutla):**
- Kurulum: `uv tool install graphifyy` → `graphify` komutu.
- Harita: `graphify extract . --code-only` → `graphify-out/graph.json` (makineye özel,
  depoya girmez; `.gitignore`'da).
- Sorgu: `graphify query "<soru>" --budget 1200` · `graphify affected "Sembol"` ·
  `graphify path "A" "B"` · `graphify explain "Sembol"`. Her sonuç dosya:satır verir.
- Tazeleme: kod değişince `graphify update .` (LLM gerekmez).

**Hosted MCP (bulut haritası):**
- Adres `https://api.graphify.com/mcp`; OAuth ile bir kez oturum açılır (API anahtarı yok).
- İlk çağrı `list_repositories`, sonra `graph_stats` ile indeks commit'i ve yaşı alınır.
- Değişiklik öncesi `graphify_impact`, `impact_and_risk`, `graphify_tests_for`.

**İkisi de yoksa:** dosyayı oku, `grep` + dosya:satır kullan ve "harita yok" de; iş durmaz,
ölçümsüz cümle kurulmaz.

## 7. Bu belgeyi kim günceller

Bir ajan bu belgedeki bir satırı değiştirdiğinde üstteki **"Son doğrulama"** tarihini ve
ölçtüğü ana dal/canlı değerini günceller. 30 günden eski tarih "bayat" sayılır; kapı belge
yaşını yazar. Bayat belgeyle durum cümlesi kurulmaz.

# Ajan Başlangıç Haritası

> Bu belge plan değil, günlük değil. Tek işi: "hangi bilgiye nereden bakılır" sorusunu
> tek yerde cevaplamak ve ezbere konuşmayı ölçülebilir bir yasak yapmak. Kural kitabı
> [AGENTS.md](../AGENTS.md)'de; bu belge **harita**dır.
>
> Son doğrulama: 2026-12-08 · Temel SHA: `5a43c85` (resmî `@google/genai` SDK tek hat ve CI bekçi kilidi)

## 0. Oturum açılışı — 4 adım

1. **Defterler (varsa).** `C:\Projects\vixrex\CALISMA-DEFTERI.md` ve `C:\Projects\Casper\DEFTER.md`.
   Bu iki yol yalnız sahibin bilgisayarında vardır, depoda değildir. Yoksa arama yapma;
   "defter yok" de ve devam et. İkinci defter açma.
2. **Kapıyı koş.** `pwsh -NoProfile -File tool/ajan-baslangic.ps1`.
   Çıktısı olmadan "durum şu", "düzeldi", "çalışıyor", "canlıda" denmez.

   | Çıkış kodu | Anlamı | Ajan ne yapar |
   |---|---|---|
   | 0 | Ölçüm tam; canlı = ana dal | Normal çalışır |
   | 1 | Ölçüm kısmi (canlı veya PR okunamadı) | "ölçülmedi" yazar, iddia kurmaz |
   | 2 | Ana dal okunamadı | Durur, sebebi yazar; tahmin yürütmez |
   | 3 | Canlı ana daldan ayrı | "canlı geride" yazar; "canlıda" demez |
   | 4 | Sistem parçası eksik (bu belge/AGENTS/README bağı kopuk) | Kurcalamaz, bildirir |
   | 5 | Yalnız `-Kod` ile: harita yok/bayat | Kod değiştirmez; önce `graphify update .` |

   `pwsh` yoksa (başka ortam): aşağıdaki tablodaki üç komutu elle koş, sonucu yine yaz.
   Kapı yok diye ölçümsüz konuşulmaz. `gh` de yoksa iki ölçüm curl ile alınır:
   `curl -s https://api.github.com/repos/xpodiumyours/vixrex/commits/main` (ana dal `sha`)
   ve `curl -s https://vixrex-public.vercel.app/deploy-info.json` (canlı `commit`).
3. **Haritayı oku.** Bu belge.
4. **Sonra cevap ver.** Başka ajanın raporu kanıt değildir.

Kapı ölçüm kaydı: `.olcum/ajan/acilis.log` — bu makinede tutulur, depoya girmez.

## 1. Gerçek nerede — tek tablo

| Soru | Kaynak | Tek komut / yol | Kanıtlar | Kanıtlamaz |
|---|---|---|---|---|
| Ana dal hangi commit? | GitHub API | `gh api repos/xpodiumyours/vixrex/commits/main --jq .sha` | uzaktaki ana dalı | yerel kopyayı |
| Canlı hangi commit? | `deploy-info.json` (Vercel `vixrex-public`) | `curl -s https://vixrex-public.vercel.app/deploy-info.json` | gerçekten yayındaki sürümü | ana dalı (yayın geride olabilir) |
| Yayın kaydı (yedek) | GitHub deployment | `gh api "repos/xpodiumyours/vixrex/deployments?environment=Production%20%E2%80%93%20vixrex-public"` | en son üretim yayınının commit'i ve durumu | derlemenin başarısını tek başına (status'a bak) |
| Açık PR | GitHub | `gh pr list --state open --limit 200` | açık ve taslak işleri | işin canlıda olduğunu |
| Yerel kopya | git (yerel) | `git log --oneline -1` · `git status` | yalnız bu makineyi | uzaktaki gerçeği; yerel ref bayat olabilir |
| Veritabanı satırı | Supabase (proje `chfulefxczbgurtgavtp`) | Supabase MCP (okuma) veya SQL editör çıktısı | gerçek satırı | kodu |
| Görsel hakkı / ürün kartı | kod + DB | `public_web/src/lib/fatura*` · `usage_status` | kuralın kodda ne yaptığını | canlı davranışı (ekran/DB ölçümü ayrı) |
| Kod ilişkisi / etki | Graphify (yerel CLI ya da MCP) | `graphify affected "X"` · `graphify query "..."` · MCP: `graphify_impact` | kod bağımlılıklarını | canlıyı ve DB'yi |

Not: her satır tek başına yeterli değildir. "Canlıda" cümlesi için canlı satırı,
"düzeldi" cümlesi için test çıktısı şarttır. Yerel `git` ref'i kanıt sayılmaz.

## 2. Anahtarlar nerede yaşar (değer asla yazılmaz)

| Anahtar türü | Yeri | Not |
|---|---|---|
| Google Gemini (`GEMINI_API_KEY`, `GOOGLE_API_KEY`, `GEMINI_FATURA_MODEL`, `GEMINI_FATURA_TIMEOUT_MS`, `GEMINI_FILE_SEARCH_STORE_NAMES`, `GEMINI_FATURA_TALIMAT`, `GEMINI_FATURA_EK_TALIMAT`) | `public_web/.env.local` · Vercel `vixrex-public` | Tek resmî `@google/genai` fatura okuma + Google Search / URL Context / File Search değişken **adları** (değer yazılmaz) |
| Supabase, Cloudflare R2, Instagram, Turnstile, reCAPTCHA, OneSignal | `public_web/.env.local` | depo dışı; değer sohbete yapıştırılmaz |
| Canlı ortam | Vercel `vixrex-public` ortam değişkenleri | panelden yönetilir; depoya girmez |
| Flutter panel | `dart_defines.local.json` | depo dışı; örneği `dart_defines.example.json` |
| CLI oturumları | `gh` (xpodiumyours), `vercel` (xpodiumyours) | kuruluysa hazır; yoksa ajan "yok" der |
| Veritabanı okuma | Supabase MCP (`chfulefxczbgurtgavtp`) | DSH'de DB bağlantısı/yazma yok (`DATABASE_URL` boş) |

Kural: ajan **anahtar istemez**. Anahtar yoksa "yok" der, okuma/ölçümle devam eder;
canlıya/veritabanına yazmaz. Depo herkese açıktır; hiçbir anahtar veya kişisel not
commit edilmez.

## 2.5 Platform bağlantıları — canlı kanıt (2026-12-08)

Kapı her açılışta bunları **salt okunur** ölçer; değer uydurulmaz.

| Platform | Kanıt komutu | Bugünkü ölçüm | Yazma sınırı |
|---|---|---|---|
| GitHub | `gh auth status` | BAĞLI (xpodiumyours) | okuma serbest; push/merge onayla |
| Vercel | `vercel whoami` + MCP ucu | MCP BAĞLI | deploy/rollback onayla |
| Supabase | REST okuma + MCP ucu | BAĞLI (REST 200) · salt okunur ilkesi gereği yalnız REST okunur | migration/veri yazma onayla |
| Graphify | yerel `graphify` + MCP ucu | YEREL / BULUT MCP | harita okuma serbest; `remember`/`set_workspace` onayla |

MCP uçları `https://api.graphify.com/mcp`, `https://mcp.vercel.com`,
`https://mcp.supabase.com/mcp?project_ref=chfulefxczbgurtgavtp` ve `.mcp.json`'da tanımlıdır.
Her ölçüm yalnız o servisin kendi oturumunu kullanır; bir servisin jetonu başka servise gönderilmez.

## 2.6 Platformlar arası bağlantı navigasyonu (2026-12-08)

Google Gemini (`@google/genai` Interactions API), Vercel, Supabase, Cloudflare R2, API anahtarlarının **adları** ve yetkiler, MCP, B2B izin köprüsü ve telif yayın kapısı için [Platform Bağlantı Haritası](PLATFORM-BAGLANTI-HARITASI.md) ile [makinece okunabilir ilişki grafiği](platform-baglanti-haritasi.json) birlikte okunur.

Bu iki kayıt canlı anahtar içermez. `main`, PR ve canlı bağımsız doğrulanır; sunucu sırları asla GitHub'a çıkarılmaz.

## 3. Hangi belge tarihsel — hangisi güncel (2026-12-08)

| Belge | Sınıf | Not |
|---|---|---|
| [AGENTS.md](../AGENTS.md) | kural (tek adres) | çalışma tarzı; kurucunun aktif sohbet talimatı en üsttedir |
| [DESIGN.md](../DESIGN.md) | kural (görsel anayasa, kilitli 22 Kasım 2026) | 6 çekirdek tasarım kararı, renk tokenları, tek logo kaynağı, kesin yasaklar; `node tool/baslangic-kontrol.mjs` denetler |
| [README.md](../README.md) | tanıtım | depo mimarisi; durum kaynağı değil |
| [PLATFORM-BAGLANTI-HARITASI.md](PLATFORM-BAGLANTI-HARITASI.md) ve [platform-baglanti-haritasi.json](platform-baglanti-haritasi.json) | 2026-12-08 bağlantı envanteri (`5a43c85`) | 9 adımlı saf `@google/genai` zinciri, Kural 32 ve Telif Kalkanı sınırları, anahtar ADLARI |
| `docs/ANA-DENETIM-KAYDI.md` | yerel kayıt | bu makinede var, depoda **değil**; yoksa yok say |
| `docs/FATURA-KART-HATTI-KARARLARI.md`, `docs/PRESET-TEMIZLIK-PLANI.md`, `openrouter/*` | **kaldırıldı** | eski el yapımı kümeleme, adres süzgeci ve OpenRouter preset kalıntıları söküldü; geri getirilmez |
| `FATURADAN-VITRINE-MASTER-PLAN.md`, `FATURA-URUN-KARTI-PLAN.md`, `URUN-EKLE-FATURA-DURUM.md`, `vixrex_faturadan_vitrin_HEDEF-ve-tasarim-plani.md` | **kaldırıldı** | tarihi geçmiş/çelişkili eski ajan plan ve ölçüm kalıntıları temizlendi |
| `docs/vitrin-gorunum-referans.md` | aktüel referans | — |
| `docs/vitrin-kart-standardi.md` | aktüel standart | — |
| `docs/esnaf-yolculugu-kurumsal-kalite-tespit.md` | aktüel ölçüm | T1–T4, K1–K6, F1 |
| `TAKIP.md`, `VIXREX_RULES.md`, `control-map-system/` | **kaldırıldı** | Eski/bölünmüş kural ve takip kalıntıları; tek kural adresi [AGENTS.md](../AGENTS.md), canlı iş takibi `CALISMA-DEFTERI.md` (depo dışı), harita burasıdır; geri getirilmez |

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

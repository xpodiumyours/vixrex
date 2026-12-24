import type { Metadata } from "next";
import Link from "next/link";
import { CookiePreferencesButton } from "@/components/cookie-consent/CookiePreferencesButton";
import { RESMI_KUNYE } from "@/lib/resmiKunye";

export const metadata: Metadata = {
  title: "Çerez ve Yerel Depolama Politikası | Vixrex",
  description:
    "Vixrex web sitesinde kullanılan çerezlerin ve tarayıcı yerel depolama kayıtlarının adı, sağlayıcısı, kullanım amacı, hukuki sebebi ve saklama süreleri.",
  alternates: { canonical: "/cerez-politikasi" },
};

interface CerezKaydi {
  ad: string;
  saglayici: string;
  kategori: string;
  amac: string;
  hukukiSebep: string;
  sure: string;
}

const CEREZ_TABLOSU: readonly CerezKaydi[] = [
  {
    ad: "vixrex_owner_session",
    saglayici: "Vixrex (1. taraf HttpOnly çerez)",
    kategori: "Zorunlu",
    amac: "Vitrin sahibinin yönetim ve taslak düzenleme oturumunu güvenli biçimde doğrulamak.",
    hukukiSebep: "KVKK m. 5/2-c (Sözleşmenin kurulması ve ifası)",
    sure: "Oturum süresince / en fazla 24 saat",
  },
  {
    ad: "vixrex_guest_device",
    saglayici: "Vixrex (1. taraf HttpOnly çerez)",
    kategori: "Zorunlu",
    amac: "Kalıcı hesaba henüz bağlanmamış ücretsiz deneme vitrinini oluşturan cihazla eşleştirmek.",
    hukukiSebep: "KVKK m. 5/2-c (Sözleşmenin kurulması ve ifası)",
    sure: "14 gün",
  },
  {
    ad: "sb-*-auth-token",
    saglayici: "Supabase Auth (1. taraf oturum kaydı)",
    kategori: "Zorunlu",
    amac: "Google OAuth 2.0 veya anonim deneme oturumunun kimlik doğrulama belirtecini korumak.",
    hukukiSebep: "KVKK m. 5/2-c (Sözleşmenin kurulması ve ifası)",
    sure: "Oturum kapatılana veya çıkış yapılana kadar",
  },
  {
    ad: "vixrex_cookie_consent",
    saglayici: "Vixrex (Tarayıcı localStorage)",
    kategori: "Zorunlu",
    amac: "Ziyaretçinin analitik ve pazarlama/bildirim çerezlerine verdiği onay veya ret tercihini hatırlamak.",
    hukukiSebep: "KVKK m. 5/2-ç (Hukuki yükümlülük) ve m. 5/2-f",
    sure: "Kullanıcı değiştirene veya tarayıcı verisi silinene kadar (12 ay)",
  },
  {
    ad: "vixrex_cart_v1",
    saglayici: "Vixrex (Tarayıcı localStorage)",
    kategori: "Zorunlu / İşlevsel",
    amac: "Kullanıcının mağazada yerinde incelemek üzere seçtiği rafta ayırtma listesini ve oluşturduğu ayırtma takip bağlantısını kendi cihazında tutmak.",
    hukukiSebep: "KVKK m. 5/2-c (Kullanıcının açıkça talep ettiği hizmetin ifası)",
    sure: "Kullanıcı ayırtma listesini temizleyene veya süre dolana kadar",
  },
  {
    ad: "_GRECAPTCHA / cf_clearance",
    saglayici: "Google reCAPTCHA ve Cloudflare Turnstile",
    kategori: "Zorunlu Güvenlik",
    amac: "Rafta Ayırt, KVKK başvuru ve içerik bildirim formlarında otomatik bot ve spam saldırılarını engellemek.",
    hukukiSebep: "KVKK m. 5/2-f (Veri sorumlusunun meşru menfaati — sistem güvenliği)",
    sure: "Oturum / en fazla 6 ay",
  },
  {
    ad: "_ga, _ga_*, _gid, _gat",
    saglayici: "Google Analytics (Google LLC)",
    kategori: "Analitik (İsteğe Bağlı)",
    amac: "Sayfa görüntülenme ve trafik istatistiklerini IP anonimleştirme açık olarak ölçmek. Rıza geri çekildiğinde çerezler otomatik silinir.",
    hukukiSebep: "KVKK m. 5/1 Açık Rıza ve m. 9 uygun güvence / isteğe bağlı tercih (varsayılan kapalı)",
    sure: "_gat: 1 dakika · _gid: 24 saat · _ga: en fazla 2 yıl",
  },
  {
    ad: "OneSignalSDK* (IndexedDB / localStorage)",
    saglayici: "OneSignal Inc.",
    kategori: "Pazarlama ve Bildirim (İsteğe Bağlı)",
    amac: "Yalnızca Pazarlama ve Bildirim izni ile tarayıcı bildirim onayı verildiğinde ayırtma ve abonelik bildirimleri iletmek; yalnızca Analitik izni verildiğinde yüklenmez.",
    hukukiSebep: "KVKK m. 5/1 Açık Rıza ve m. 9 uygun güvence / isteğe bağlı tercih (varsayılan kapalı)",
    sure: "Bildirim aboneliği kapatılana veya tercih geri çekilene kadar",
  },
];

export default function CerezPolitikasiPage() {
  return (
    <main className="bg-lp-bg-light px-5 py-12 text-lp-text sm:py-16">
      <div className="mx-auto w-full max-w-4xl">
        <section className="overflow-hidden rounded-[28px] border border-lp-border bg-lp-bg-editor px-6 py-8 shadow-[0_24px_70px_rgba(14,32,58,0.12)] sm:px-10 sm:py-12">
          <nav
            aria-label="Üst gezinme"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-lp-border pb-4 text-sm"
          >
            <Link href="/" className="text-lg font-black text-lp-text">
              Vixrex
            </Link>
            <div className="flex flex-wrap items-center gap-4 font-bold text-lp-secondary">
              <Link href="/privacy" className="hover:underline">
                KVKK ve Gizlilik Politikası
              </Link>
              <Link href="/kvkk-basvuru-formu" className="hover:underline">
                KVKK Başvuru Formu
              </Link>
            </div>
          </nav>

          <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">
            KVKK Çerez Aydınlatma Metni
          </p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-lp-text sm:text-3xl">
            Çerez ve Yerel Depolama Politikası
          </h1>
          <p className="mt-2 text-xs font-semibold text-lp-muted">
            Son güncelleme: 24 Aralık 2026 · Veri Sorumlusu: {RESMI_KUNYE.ticaretUnvani} ({RESMI_KUNYE.adres})
          </p>

          <p className="mt-4 text-sm leading-relaxed text-lp-muted">
            6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) ve Kişisel Verileri Koruma Kurumu&apos;nun Çerez Uygulamaları Hakkında Rehberi uyarınca, vixrex.com üzerinde kullanılan birinci ve üçüncü taraf çerezler ile tarayıcı yerel depolama (localStorage / IndexedDB) kayıtları aşağıda tek tek açıklanmıştır. Zorunlu olmayan analitik ve bildirim araçları ilk girişte kapalıdır; açık rızanız olmadan etkinleştirilmez.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-lp-primary/35 bg-lp-primary/10 p-4">
            <div className="min-w-0 flex-1 text-xs leading-relaxed text-lp-text">
              <strong>Tercihinizi dilediğiniz an değiştirin:</strong> Analitik (Google Analytics) ve Pazarlama/Bildirim (OneSignal) izinleri birbirinden tamamen ayrıdır. Aşağıdaki düğmeden tercihinizi anında güncelleyebilir veya geri çekebilirsiniz.
            </div>
            <CookiePreferencesButton
              label="Çerez Tercihlerimi Düzenle"
              className="shrink-0 rounded-xl bg-lp-primary px-4 py-2.5 text-xs font-black text-lp-on-primary transition hover:brightness-110 cursor-pointer"
            />
          </div>

          <h2 className="mt-8 text-lg font-black text-lp-text">
            Kullanılan Çerezler ve Tarayıcı Kayıtları Tablosu
          </h2>
          <div className="mt-4 space-y-3 sm:hidden">
            {CEREZ_TABLOSU.map((cerez) => (
              <article key={cerez.ad} className="rounded-2xl border border-lp-border bg-lp-surface p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="break-all font-mono text-xs font-semibold text-lp-text">{cerez.ad}</h3>
                  <span className="rounded-full border border-lp-primary/35 bg-lp-primary/10 px-2.5 py-1 text-[10px] font-black text-lp-secondary">
                    {cerez.kategori}
                  </span>
                </div>
                <p className="text-[11px] font-bold text-lp-muted">{cerez.saglayici}</p>
                <p className="text-xs leading-relaxed text-lp-muted">{cerez.amac}</p>
                <dl className="space-y-1.5 text-[11px] leading-relaxed">
                  <div>
                    <dt className="font-black text-lp-text">Hukuki Sebep</dt>
                    <dd className="text-lp-muted">{cerez.hukukiSebep}</dd>
                  </div>
                  <div>
                    <dt className="font-black text-lp-text">Saklama Süresi</dt>
                    <dd className="text-lp-muted">{cerez.sure}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>

          <div className="mt-4 hidden overflow-x-auto rounded-2xl border border-lp-border bg-lp-surface sm:block">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-lp-border bg-lp-surface-soft text-lp-text">
                  <th className="px-3.5 py-3 font-black">Çerez / Kayıt Adı</th>
                  <th className="px-3.5 py-3 font-black">Sağlayıcı</th>
                  <th className="px-3.5 py-3 font-black">Kategori</th>
                  <th className="px-3.5 py-3 font-black">Kullanım Amacı</th>
                  <th className="px-3.5 py-3 font-black">Hukuki Sebep</th>
                  <th className="px-3.5 py-3 font-black">Saklama Süresi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-lp-border text-lp-muted">
                {CEREZ_TABLOSU.map((cerez) => (
                  <tr key={cerez.ad} className="align-top transition-colors hover:bg-lp-surface-soft/50">
                    <td className="px-3.5 py-3 font-mono font-bold text-lp-text">{cerez.ad}</td>
                    <td className="px-3.5 py-3">{cerez.saglayici}</td>
                    <td className="px-3.5 py-3 font-bold text-lp-text">{cerez.kategori}</td>
                    <td className="px-3.5 py-3 leading-relaxed">{cerez.amac}</td>
                    <td className="px-3.5 py-3 leading-relaxed">{cerez.hukukiSebep}</td>
                    <td className="px-3.5 py-3">{cerez.sure}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 className="mt-8 text-lg font-black text-lp-text">
            Tarayıcı Ayarları ve Rızanın Geri Çekilmesi
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-lp-muted">
            Sayfanın en altındaki <strong>Çerez Tercihleri</strong> düğmesinden veya yukarıdaki panelden Analitik ya da Pazarlama/Bildirim onayınızı kapattığınız anda Google Analytics ölçümü durdurulur ve mevcut <code>_ga</code>, <code>_gid</code>, <code>_gat</code> çerezleri tarayıcınızdan temizlenir. Ayrıca tarayıcınızın (Chrome, Safari, Firefox, Edge) gizlilik ayarlarından tüm çerez ve site verilerini dilediğiniz zaman silebilirsiniz.
          </p>

          <p className="mt-4 text-sm leading-relaxed text-lp-muted">
            Kişisel verilerinizin işlenmesine ilişkin detaylı bilgi için{" "}
            <Link href="/privacy" className="font-black text-lp-primary underline">
              KVKK ve Gizlilik Politikası
            </Link>{" "}
            sayfasını inceleyebilir, KVKK Madde 11 kapsamındaki taleplerinizi{" "}
            <Link href="/kvkk-basvuru-formu" className="font-black text-lp-primary underline">
              KVKK Başvuru Formu
            </Link>{" "}
            üzerinden veya <a href={`mailto:${RESMI_KUNYE.eposta}`} className="font-black text-lp-primary underline">{RESMI_KUNYE.eposta}</a> adresine iletebilirsiniz.
          </p>
        </section>
      </div>
    </main>
  );
}

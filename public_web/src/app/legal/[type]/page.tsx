import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { etbisKayitliMi, kunyeSatirlari } from "@/lib/resmiKunye";

// Onay kutusunun (PublishBar) linklediği yasal belge sayfası. `legal_documents`
// tablosundaki AKTİF sürümü okur — bu, accept_store_legal_consent RPC'sinin
// damgaladığı ve trg_validate_store_legal_acceptance'ın doğruladığı BİREBİR
// AYNI metindir (sürüm+hash). /privacy sayfası (statik, genel KVKK metni) ile
// KARIŞTIRILMASIN — bu sayfa yayınlama onayına özel, dinamik içeriktir; aynı
// mantık Flutter tarafında lib/screens/legal_screen.dart'ta da var, ikisi de
// aynı tabloyu okur.

export const dynamic = "force-dynamic";

const GECERLI_TURLER = ["privacy", "terms", "consent", "data-deletion"] as const;
type GecerliTur = (typeof GECERLI_TURLER)[number];

const BASLIK: Record<GecerliTur, string> = {
  privacy: "Aydınlatma Metni",
  terms: "Kullanım Şartları",
  consent: "Açık Rıza Beyanı",
  "data-deletion": "Hesap ve Veri Silme",
};

interface LegalSection {
  title?: string;
  body?: string;
}

interface Params {
  params: Promise<{ type: string }>;
}

const YEDEK_VERI_SILME_BELGESI = {
  title: BASLIK["data-deletion"],
  subtitle: "Hesabınızı ve verilerinizi nasıl silebileceğiniz.",
  version: "data-deletion-2026-08-28",
  sections: [
    {
      title: "Uygulama İçinden Silme",
      body: "Hesap ve Veri Yönetimi ekranından vitrininizi yayından kaldırabilir, vitrininizi kalıcı olarak silebilir veya hesabınızı tüm verileriyle birlikte silebilirsiniz. Kalıcı silme işlemleri geri alınamaz ve onay yazmanızı gerektirir.",
    },
    {
      title: "Silinen Veriler",
      body: "Hesap silindiğinde; giriş hesabınız, vitriniz, ürünleriniz, blog yazılarınız, rafta ayırtma kayıtlarınız, galeri görselleriniz ve bağlantılı kayıtlarınız silinir. Vergi ve ticaret mevzuatı gereği saklanması zorunlu olan faturalandırma ve muhasebe kayıtları, ilgili yasal süreler boyunca saklanmaya devam eder.",
    },
    {
      title: "E-posta ile Talep",
      body: "Uygulamaya erişemiyorsanız destek@vixrex.com adresine veya Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul adresine yazılı olarak (/kvkk-basvuru-formu üzerinden) talebinizi iletebilirsiniz. Kimliğinizin doğrulanmasının ardından talep en geç 30 gün içinde sonuçlandırılır.",
    },
  ] satisfies LegalSection[],
};

function yedekKullanimSartlariBelgesi() {
  const etbisNotu = etbisKayitliMi() ? ", ETBİS kayıtlı" : "";
  return {
  title: BASLIK.terms,
  subtitle: "Son güncelleme: 24 Aralık 2026 · Furkan Aksakal — Aksakal Ticaret",
  version: "terms-2026-12-24",
  sections: [
    {
      title: "1. Taraflar ve Hizmetin Niteliği",
      body: `Bu Kullanım Şartları, Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul adresinde faaliyet gösteren Furkan Aksakal — Aksakal Ticaret (Gerçek kişi esnaf işletmesi · Tescilli işyeri unvanı: XPODIUM YOURS · ESBİS Sicil No: 920510 · Oda Sicil No: 31590 · İSTESOB · Vergi Dairesi: Ümraniye · Vergi No: 0340472476 · D-U-N-S: 751147069${etbisNotu} · E-posta: destek@vixrex.com · Telefon: 0542 180 25 73) ile Vixrex platformunu kullanan işletme veya bireysel kullanıcı arasında akdedilmiştir. Vixrex bir dijital vitrin yazılım hizmeti (B2B SaaS) platformudur; elektronik ticaret pazaryeri, aracı hizmet sağlayıcı veya perakende satıcı değildir. Kullanıcıların kendi müşterileriyle gerçekleştirdiği satış, tahsilat, kargo, iade veya garanti süreçlerine Vixrex taraf olmaz.`,
    },
    {
      title: "2. Hesap, Vitrin Yayınlama ve Sözleşmesel İfa",
      body: "Kullanıcı hesap oluştururken doğru ve güncel bilgi vermekle yükümlüdür. Her hesap tek bir vitrin için kullanılır. Kullanıcının vitrinine eklediği işletme adı, adres, iletişim/WhatsApp numarası, çalışma saatleri ile ürün ve fiyat kataloglarının seçilen vitrin bağlantısında herkese açık yayınlanması ve arama motorlarında listelenmesi bu sözleşmenin asli konusudur (KVKK m. 5/2-c ve 5/2-d); ayrıca pazarlama veya isteğe bağlı açık rıza şartına bağlanmaz.",
    },
    {
      title: "3. Ücretlendirme, Zam Oranları ve Fiyat Güncelleme Hakkı",
      body: "Vixrex tarafından sunulan ücretli paketlerde sabit fiyat, ömür boyu fiyat kilidi veya tavan zam oranı taahhüdü yoktur. Aksakal Ticaret; TÜFE/ÜFE oranları, döviz kuru hareketleri, bulut/sunucu/depolama giderleri, yapay zekâ işlem maliyetleri, vergi/KDV/stopaj artışları ve paket kapsamı değişikliklerine göre abonelik ücretlerini güncelleme hakkına sahiptir. Fiyat güncellemeleri en az 30 gün önceden bildirilir; ödenmiş mevcut dönem korunur, yeni döneme geçen kullanıcı güncel fiyatı kabul etmiş sayılır.",
    },
    {
      title: "4. Platform Komisyonları ve Kanal Bazlı Fiyatlandırma",
      body: "Aksakal Ticaret, Web/PayTR ile Google Play satış kanalları arasında farklı fiyatlandırma uygulama hakkına sahiptir. Uygulama mağazası hizmet komisyonları, ödeme kuruluşu kesintileri ve vergi/harç artışları ilgili satış kanalının fiyatına yansıtılabilir. Kampanya ve lansman indirimleri tek seferliktir.",
    },
    {
      title: "5. Adil Kullanım, Yapay Zekâ ve Altyapı Kota Koruması",
      body: "Fatura okuma, yapay zekâ destekli vitrin düzenleme, görsel depolama, veri trafiği ve bildirim özellikleri paket bazlı adil kullanım kotalarına tabidir. Kota aşımı, bot/otomasyon kullanımı veya sisteme olağan dışı yüklenme tespitinde Aksakal Ticaret geçici hız sınırlama veya aşımı durdurma hakkını saklı tutar.",
    },
    {
      title: "6. Abonelik Süresi, İptal ve 14 Günlük Deneme Vitrinleri",
      body: "Web/PayTR aboneliklerinde iptal talebi dönem sonunda hüküm ifade eder ve kullanılmış dönemler için ücret iadesi yapılmaz. Google Play aboneliklerinin yönetim, yenileme, iptal ve iade süreçleri Google Play kurallarına tabidir. Herhangi bir kalıcı hesaba bağlanmamış ücretsiz deneme vitrinleri 14 gün sonunda otomatik olarak silinir.",
    },
    {
      title: "7. Fikri Mülkiyet ve İçerik Sorumluluğu",
      body: "Vixrex adı, logosu, alan adları, yazılım kaynak kodları ve arayüzü münhasıran Aksakal Ticaret'e aittir. Vitrinlerde yayımlanan fiyat, ürün, görsel, marka, telif ve yasal uygunluktan münhasıran kullanıcı sorumludur; yanıltıcı fiyatlandırma, taklit veya yasa dışı ürün paylaşımı yasaktır.",
    },
    {
      title: "8. KVKK Rol Ayrımı ve Rücu Hakkı",
      body: "İşletmenin kendi vitrini, ürün ayırtma formu veya WhatsApp yönlendirmeleri üzerinden topladığı son müşteri verilerinde veri sorumlusu ilgili işletmedir. Kullanıcının yüklediği içerik, ticari faaliyeti, telif/marka veya KVKK ihlali nedeniyle Aksakal Ticaret aleyhine doğabilecek idari para cezası, tazminat ve yargılama giderleri ilgili kullanıcıya rücu edilir.",
    },
    {
      title: "9. Hizmet Sürekliliği ve Sorumluluğun Sınırı",
      body: "Hizmetlerin kesintisiz çalışacağına dair garanti verilmez; Google, Supabase, Vercel, Cloudflare, PayTR, OneSignal ve Instagram kaynaklı kesintiler ile mücbir sebep hâllerinde Aksakal Ticaret sorumlu tutulamaz. Aksakal Ticaret'in toplam mali sorumluluğu, zararın doğduğu tarihten önceki son 12 ayda kullanıcının ödediği net hizmet bedeliyle sınırlıdır; kanunen sınırlandırılamayan sorumluluk hâlleri saklıdır.",
    },
    {
      title: "10. Uyuşmazlık ve Uygulanacak Hukuk",
      body: "Bu sözleşme Türkiye Cumhuriyeti hukukuna tabidir. HMK Madde 193 kapsamında Vixrex sistem ve ödeme kayıtları kesin delil niteliğindedir. Tacir ve işletme kullanıcılar bakımından İstanbul Anadolu Mahkemeleri ve İcra Daireleri yetkilidir; tüketici sıfatına sahip kullanıcıların yasal hakları saklıdır. İletişim: destek@vixrex.com · 0542 180 25 73.",
    },
    {
      title: "11. Telif ve Katalog Görseli Uyar-Kaldır Bildirimi",
      body: "Vixrex, 5846 sayılı Fikir ve Sanat Eserleri Kanunu Ek Madde 4 ve 6563 sayılı Elektronik Ticaretin Düzenlenmesi Hakkında Kanun m. 9 kapsamında telif ve katalog görseli uyar-kaldır başvurularını /telif-bildirimi sayfası üzerinden takip numarası vererek kabul eder; başvuruyu kayıt altına alır, yasal süresi içinde (en geç 48 saat) değerlendirir ve sonuçlandırır. 6769 sayılı Sınai Mülkiyet Kanunu m. 152 uyarınca faturalı orijinal ürün satış hakkı korunurken, hak sahibine ait katalog görselleri talep ve doğrulama üzerine yayından kaldırılır; aynı kaynaktan yeni görsel çekimi engellenir. Ürün adı, fiyat, stok ve barkod kayıtları silinmez; hak sahibinin görseli kaldırılan ürün esnafın kendi fotoğrafı yüklenene kadar taslağa alınır.",
    },
  ] satisfies LegalSection[],
  };
}

function gecerliTurMu(deger: string): deger is GecerliTur {
  return (GECERLI_TURLER as readonly string[]).includes(deger);
}

async function belgeyiGetir(tur: GecerliTur) {
  try {
    const sorgu = supabase
      .from("legal_documents")
      .select("title, subtitle, sections, version");
    const filtreliSorgu =
      tur === "data-deletion"
        ? sorgu.in("document_type", ["data-deletion", "dataDeletion"])
        : sorgu.eq("document_type", tur);
    const { data } = await filtreliSorgu
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();
    return data;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { type } = await params;
  if (!gecerliTurMu(type)) return { title: "Yasal Belge | Vixrex" };
  return { title: `${BASLIK[type]} | Vixrex` , alternates: { canonical: type === "privacy" ? "/privacy" : `/legal/${type}` } };
}

export default async function LegalTypePage({ params }: Params) {
  const { type } = await params;
  if (!gecerliTurMu(type)) notFound();

  const belge = await belgeyiGetir(type);
  const yedekBelge =
    type === "data-deletion"
      ? YEDEK_VERI_SILME_BELGESI
      : type === "terms"
        ? yedekKullanimSartlariBelgesi()
        : null;
  if (!belge && !yedekBelge) notFound();

  const gosterilecekBelge = (belge ?? yedekBelge) as {
    title?: string;
    subtitle?: string;
    version?: string;
    sections?: LegalSection[];
  };
  const sections = Array.isArray(gosterilecekBelge.sections)
    ? (gosterilecekBelge.sections as LegalSection[])
    : [];

  return (
    <main
      style={{
        maxWidth: 720,
        margin: "0 auto",
        padding: "24px 20px 48px",
        color: "#EDEDED",
      }}
    >
      <nav aria-label="Üst gezinme" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, paddingBottom: 16, marginBottom: 24, borderBottom: "1px solid rgba(255,255,255,0.12)" }}>
        <Link href="/" style={{ color: "#FFFFFF", fontWeight: 800, textDecoration: "none", fontSize: 18 }}>Vixrex</Link>
        <div style={{ display: "flex", gap: 16, fontSize: 14 }}>
          <Link href="/kesfet" style={{ color: "#93C5FD", textDecoration: "none", fontWeight: 600 }}>Keşfet</Link>
          <Link href="/privacy" style={{ color: "#93C5FD", textDecoration: "none", fontWeight: 600 }}>Gizlilik</Link>
        </div>
      </nav>
      <h1>{gosterilecekBelge.title || BASLIK[type]}</h1>
      {gosterilecekBelge.subtitle ? <p>{gosterilecekBelge.subtitle}</p> : null}

      {sections.map((section, index) => (
        <section key={index}>
          {section.title ? <h2>{section.title}</h2> : null}
          {section.body ? <p style={{ whiteSpace: "pre-wrap" }}>{section.body}</p> : null}
        </section>
      ))}

      <section
        style={{
          marginTop: 32,
          paddingTop: 24,
          borderTop: "1px solid rgba(255,255,255,0.12)",
        }}
      >
        <h2>Resmî Künye ve 6563/5651 Yasal Bilgilendirme</h2>
        <dl style={{ margin: 0 }}>
          {kunyeSatirlari().map(({ etiket, deger }) => (
            <div key={etiket} style={{ margin: "4px 0" }}>
              <dt style={{ display: "inline", fontWeight: 700 }}>{etiket}: </dt>
              <dd style={{ display: "inline", margin: 0 }}>{deger}</dd>
            </div>
          ))}
        </dl>
        {type === "terms" ? (
          <p>
            Vixrex yalnızca B2B dijital vitrin yazılım aboneliği sunar; pazaryeri,
            aracı hizmet sağlayıcı veya perakende satıcı değildir. Vitrinlerdeki
            Rafta Ayırtma yalnızca mağazada yerinde inceleme amaçlı ön
            ziyaret kaydıdır; mesafeli satış sözleşmesi veya online sipariş
            oluşturmaz. Ayrıntılı ön bilgilendirme için{" "}
            <Link href="/islem-rehberi">İşlem Rehberi</Link>.
          </p>
        ) : null}
      </section>

      <p style={{ opacity: 0.6, fontSize: 13, marginTop: 32 }}>
        Sürüm: {gosterilecekBelge.version}
      </p>
    </main>
  );
}

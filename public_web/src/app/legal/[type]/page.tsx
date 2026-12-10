import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";

// Onay kutusunun (PublishBar) linklediği yasal belge sayfası. `legal_documents`
// tablosundaki AKTİF sürümü okur; veritabanında eski tarihli bir satır aktifse
// canlı protokol maddelerini (ham fatura/irsaliye arşivsiz imha ve 14 gün misafir /
// 90 gün Üretici Pilot kuralı) çelişkisiz şekilde metne eşler.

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

interface LegalDocumentShape {
  title: string;
  subtitle: string;
  version: string;
  sections: LegalSection[];
}

interface Params {
  params: Promise<{ type: string }>;
}

const FATURA_IMHA_PROTOKOL_METNI =
  "Fatura ve fiyatsız sevk irsaliyesi görselleri/PDF belgeleri yalnızca ürün satırlarını ayrıştırmak için işlenir; toptan alış fiyatı, özel iskonto, VKN/TCKN ve ETTN bilgileri tüketici vitrinine yansıtılmaz. Ürün kartları onaylandığında veya işlem iptal edilerek sonlandırıldığında ham fatura/irsaliye görüntüsü arşivlenmeksizin kalıcı olarak silinir.";

const PILOT_14_90_GUN_PROTOKOL_METNI =
  "Hesaba bağlanmamış geçici misafir deneme vitrinleri 14 gün sonunda otomatik olarak temizlenir; buna karşılık Google hesabına bağlanmış işletmelerde ve 90 günlük Üretici Pilot Uygulaması kapsamındaki işletmelerde süre sonunda ücretli pakete geçilmese dahi vitrin cezai biçimde silinmez, işletmenin tercihiyle ücretsiz temel vitrin katmanı sınırına (10 ürün kartı) çekilerek açık kalmaya devam eder veya işletme talebiyle kapatılır.";

const YEDEK_AYDINLATMA_BELGESI: LegalDocumentShape = {
  title: "KVKK Aydınlatma Metni",
  subtitle: "Son güncelleme: 10 Aralık 2026 · Veri Sorumlusu: Aksakal Ticaret",
  version: "privacy-2026-12-10",
  sections: [
    {
      title: "1. Veri Sorumlusu",
      body: "6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) uyarınca veri sorumlusu Aksakal Ticaret (Yetkili: Furkan Aksakal, Adres: Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 Ümraniye/İstanbul — destek@vixrex.com, Telefon: 0542 180 25 73) olup kişisel verileriniz aşağıda açıklanan kapsamda işlenmektedir.",
    },
    {
      title: "2. Veri Sorumlusu / Veri İşleyen Rol Ayrımı",
      body: "Vixrex kullanan işletmelerin kendi vitrinleri, randevu formları veya WhatsApp yönlendirmeleri üzerinden topladığı son müşteri verileri (müşteri adı, telefonu, randevu notları vb.) bakımından veri sorumlusu ilgili işletmedir; Aksakal Ticaret yalnızca teknik altyapı sağlayan veri işleyen konumundadır. İşletmelerin kendi müşterilerine karşı 6698 sayılı KVKK kapsamındaki aydınlatma ve açık rıza yükümlülüklerini yerine getirmemesinden doğacak her türlü hukuki ve idari sorumluluk ilgili işletmeye aittir.",
    },
    {
      title: "3. İşlenen Kişisel Veriler ve Fatura / İrsaliye Gizliliği",
      body: `Hesap ve oturum bilgileri (Google girişi openid, email, profile kapsamları ile alınan ad-soyad, e-posta adresi, profil fotoğrafı ve hesap kimliği; ücretsiz denemede anonim/misafir oturum kimliği), işletme ve vitrin bilgileri (işletme adı, adres, telefon, WhatsApp numarası, çalışma saatleri, ürün/hizmet katalogları), abonelik ve ödeme işlem kayıtları ile teknik güvenlik kayıtları işlenmektedir. ${FATURA_IMHA_PROTOKOL_METNI}`,
    },
    {
      title: "4. Mobil Uygulama İzinleri",
      body: "Vixrex mobil uygulaması yalnızca kullanıcının açıkça başlattığı işlemler için Kamera (ürün, vitrin ve fatura/sevk irsaliyesi fotoğrafı çekimi), Ön Plan Konum (işletme adresinin haritada işaretlenmesi; arka planda sürekli konum takibi yapılmaz) ve Bildirim (randevu, işlem ve sistem bildirimleri) izinlerini kullanır.",
    },
    {
      title: "5. İşleme Amaçları ve Hukuki Sebepler",
      body: "Kişisel verileriniz; üyelik ve vitrin hizmetlerinin sunulması, fatura/irsaliye belgelerinden yalnızca ürün satırlarının ayrıştırılarak katalog taslaklarının hazırlanması, abonelik ve ödeme süreçlerinin yürütülmesi, bilgi güvenliği ve kötüye kullanımın önlenmesi ile yasal yükümlülüklerin yerine getirilmesi amaçlarıyla KVKK Madde 5/2-a, 5/2-c, 5/2-ç, 5/2-f ve gerekli hâllerde Madde 5/1 (açık rıza) hukuki sebeplerine dayanılarak işlenmektedir.",
    },
    {
      title: "6. Yurt Dışına Aktarım",
      body: "Hizmetin sunulabilmesi için bulut barındırma, veritabanı, kimlik doğrulama, belge ayrıştırma, bildirim ve ödeme altyapısı sağlayıcıları (Supabase, Vercel, Cloudflare, Google, OneSignal, PayTR ve Google Play) ile çalışılmaktadır. Yurt dışında bulunan altyapı sağlayıcılarına aktarımlar, KVKK Madde 9 kapsamında öngörülen uygun güvenceler veya ilgili kişinin açık rızası çerçevesinde gerçekleştirilmektedir.",
    },
    {
      title: "7. Saklama Süreleri, Ham Belge İmhası ve 14 Gün / 90 Gün Pilot Kuralı",
      body: `${FATURA_IMHA_PROTOKOL_METNI} ${PILOT_14_90_GUN_PROTOKOL_METNI} İşlem güvenliği ve erişim log kayıtları 12 ay, vergi ve faturalandırma mevzuatı kapsamındaki finansal kayıtlar 5 yıl ve Türk Ticaret Kanunu kapsamındaki ticari defter ve belgeler 10 yıl süreyle saklanır; süre sonunda silinir, yok edilir veya anonim hâle getirilir.`,
    },
    {
      title: "8. KVKK Madde 11 Kapsamındaki Haklarınız ve Başvuru",
      body: "KVKK Madde 11 uyarınca; kişisel verilerinizin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, işlenme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme, yurt içi veya yurt dışında aktarıldığı üçüncü kişileri bilme, eksik veya yanlış işlenmişse düzeltilmesini isteme, şartları oluştuğunda silinmesini veya yok edilmesini ve bu işlemin aktarılan üçüncü kişilere bildirilmesini isteme, münhasıran otomatik sistemler ile analiz sonucu aleyhinize çıkan sonuca itiraz etme, kanuna aykırı işleme nedeniyle zararın giderilmesini talep etme ve başvurunuzun reddi veya yanıtsız kalması hâlinde Kişisel Verileri Koruma Kurulu'na şikâyette bulunma haklarına sahipsiniz. Başvurularınızı destek@vixrex.com adresine iletebilirsiniz; talepleriniz en geç 30 gün içinde ücretsiz sonuçlandırılır.",
    },
  ],
};

const YEDEK_KULLANIM_SARTLARI_BELGESI: LegalDocumentShape = {
  title: "Kullanım Şartları ve Ticari Koşullar",
  subtitle: "Son güncelleme: 10 Aralık 2026 · Aksakal Ticaret",
  version: "terms-2026-12-10",
  sections: [
    {
      title: "1. Taraflar ve Hizmet",
      body: "Vixrex, Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 Ümraniye/İstanbul adresinde faaliyet gösteren Aksakal Ticaret — destek@vixrex.com (Furkan Aksakal) tarafından işletilen; kullanıcıların kendi işletme, ürün, hizmet ve iletişim bilgilerini dijital vitrin olarak yayınlayabildiği bir yazılım hizmetidir (SaaS). Vixrex bir pazaryeri değildir; satış, tahsilat, kargo ve iade süreçlerine taraf olmaz. Müşteriyle kurulan her ticari ilişki işletme sahibi ile müşteri arasındadır.",
    },
    {
      title: "2. Hesap ve Kullanım",
      body: "Hesap açan kullanıcı, verdiği bilgilerin doğru ve güncel olduğunu kabul eder. Hesap güvenliğinden ve hesabı üzerinden yapılan işlemlerden kullanıcı sorumludur. Her hesap tek bir vitrin için kullanılır; Aksakal Ticaret'in yazılı onayı olmaksızın üçüncü kişilere devredilemez.",
    },
    {
      title: "3. Fatura / Sevk İrsaliyesi İşleme, Ticari Sır Koruması ve Ham Belge İmhası",
      body: FATURA_IMHA_PROTOKOL_METNI,
    },
    {
      title: "4. Ücretlendirme, Zam Oranları ve Fiyat Güncelleme Hakkı",
      body: "Vixrex tarafından sunulan ücretli paketlerde sabit fiyat, ömür boyu fiyat kilidi veya tavan zam oranı taahhüdü yoktur. Aksakal Ticaret; enflasyon oranları, döviz kuru hareketleri, bulut/sunucu/depolama giderleri, belge işleme maliyetleri, vergi artışları ve paket kapsamı değişikliklerine göre abonelik ücretlerini güncelleme hakkına sahiptir. Fiyat değişiklikleri yürürlüğe girmeden en az 30 gün önce kullanıcıya duyurulur; devam eden ödenmiş dönem korunur, yeni fiyatı kabul etmeyen kullanıcı cezai şart ödemeksizin aboneliğini sonlandırabilir.",
    },
    {
      title: "5. Adil Kullanım ve Altyapı Kota Koruması",
      body: "Fatura/irsaliye okuma, vitrin yönetim araçları, görsel depolama, veri trafiği ve bildirim gönderimi özellikleri paket bazlı adil kullanım kotalarına tabidir. Kota aşımı veya otomasyon kaynaklı olağan dışı yüklenme tespitinde Aksakal Ticaret geçici hız sınırlama veya aşımı durdurma hakkını saklı tutar.",
    },
    {
      title: "6. Abonelik Süresi, 14 Gün Misafir Denemesi ve 90 Gün Üretici Pilot Kuralı",
      body: `Abonelikler belirsiz sürelidir. Kullanıcı, aboneliğini herhangi bir gerekçe göstermeden ve cezai şart ödemeksizin dilediği zaman feshedebilir; fesih, içinde bulunulan ödenmiş dönemin sonunda yürürlüğe girer ve kullanılmış döneme ait ücret iade edilmez. Google Play üzerinden alınan abonelikler Google Play iptal ve iade kurallarına tabidir. ${PILOT_14_90_GUN_PROTOKOL_METNI}`,
    },
    {
      title: "7. İçerik Sorumluluğu ve Rücu Hakkı",
      body: "Vitrine eklenen işletme bilgileri, satış fiyatları, ürün ve hizmet açıklamaları, görseller ve tüm içerikten yalnızca kullanıcı sorumludur. Yanıltıcı fiyat, taklit ürün veya yasa dışı mal ve hizmet tanıtımı yasaktır. Kullanıcının yüklediği içerik, ticari faaliyeti, telif/marka veya KVKK ihlali nedeniyle Aksakal Ticaret aleyhine doğacak idari para cezası ve tazminatlar ilgili kullanıcıya rücu edilir.",
    },
    {
      title: "8. Fikri Mülkiyet",
      body: "Vixrex adı, markası, arayüzü, yazılımı ve tasarımı üzerindeki tüm haklar Aksakal Ticaret'e aittir. Kullanıcının yüklediği vitrin içerikleri kendisine aittir; kullanıcı, hizmetin sunulabilmesi için bu içeriklerin barındırılması ve görüntülenmesi amacıyla Vixrex'e sınırlı ve ücretsiz kullanım izni verir.",
    },
    {
      title: "9. Hizmetin Askıya Alınması, Süreklilik ve Sorumluluk Sınırı",
      body: "Bu şartların ağır ihlali, yasa dışı içerik veya sistem güvenliğini tehdit eden kullanım hâllerinde Vixrex hesabı askıya alma veya sona erdirme hakkına sahiptir. Bakım, altyapı sağlayıcı kesintisi veya mücbir sebep kaynaklı geçici kesintilerden ve dolaylı zararlardan Aksakal Ticaret sorumlu tutulamaz; toplam mali sorumluluk son 12 ayda ödenen net hizmet bedeliyle sınırlıdır.",
    },
    {
      title: "10. Şartlardaki Değişiklikler, Uyuşmazlık ve İletişim",
      body: "Esaslı değişiklikler yürürlüğe girmeden önce kullanıcıya bildirilir. Bu şartlara Türkiye Cumhuriyeti hukuku uygulanır; tacir ve işletme kullanıcılar bakımından İstanbul Anadolu Mahkemeleri ve İcra Daireleri yetkilidir (tüketici sıfatını haiz kullanıcıların yasal hakları saklıdır). İletişim: destek@vixrex.com · 0542 180 25 73.",
    },
  ],
};

const YEDEK_ACIK_RIZA_BELGESI: LegalDocumentShape = {
  title: "Açık Rıza Metni",
  subtitle: "Son güncelleme: 10 Aralık 2026 · Aksakal Ticaret",
  version: "consent-2026-12-10",
  sections: [
    {
      title: "1. Yurt Dışına Aktarım Rızası",
      body: "Vixrex hizmetlerinin sunulabilmesi amacıyla kimlik doğrulama, bulut barındırma, veritabanı, belge ayrıştırma, bildirim ve ödeme altyapısı sağlayan yurt dışı merkezli teknoloji tedarikçilerine (Google, Supabase, Vercel, Cloudflare, OneSignal) kişisel verilerimin 6698 sayılı KVKK Madde 9 kapsamında aktarılmasına açık rıza veriyorum.",
    },
    {
      title: "2. Yayınlama Rızası",
      body: "Vixrex üzerinde oluşturduğum vitrin sayfasının, işletme adı, adres, iletişim/WhatsApp bilgileri, ürün ve hizmet görselleri ile satış fiyatı içeriklerinin herkese açık olarak yayımlanmasına ve arama/paylaşım bağlantıları üzerinden erişilebilir olmasına açık rıza veriyorum.",
    },
    {
      title: "3. Fatura / Sevk İrsaliyesi Ayrıştırma ve Arşivsiz İmha Bilgilendirmesi",
      body: `Uygulama üzerinden yüklediğim fatura, fiyatsız sevk irsaliyesi ve ürün görsellerinin yalnızca ürün satırlarını ayrıştırmak ve katalog taslakları oluşturmak amacıyla işlenmesine açık rıza veriyorum. ${FATURA_IMHA_PROTOKOL_METNI}`,
    },
  ],
};

const YEDEK_VERI_SILME_BELGESI: LegalDocumentShape = {
  title: BASLIK["data-deletion"],
  subtitle: "Hesabınızı ve verilerinizi nasıl silebileceğiniz.",
  version: "data-deletion-2026-12-10",
  sections: [
    {
      title: "Uygulama İçinden Silme ve Ham Belge İmhası",
      body: `Hesap ve Veri Yönetimi ekranından vitrininizi yayından kaldırabilir, vitrininizi kalıcı olarak silebilir veya hesabınızı tüm verileriyle birlikte silebilirsiniz. ${FATURA_IMHA_PROTOKOL_METNI}`,
    },
    {
      title: "Silinen Veriler ve 14 Gün / 90 Gün Pilot Kuralı",
      body: `Hesap silindiğinde; giriş hesabınız, vitrininiz, ürünleriniz, blog yazılarınız, randevu kayıtlarınız, galeri görselleriniz ve bağlantılı kayıtlarınız silinir. ${PILOT_14_90_GUN_PROTOKOL_METNI} Vergi ve ticaret mevzuatı gereği saklanması zorunlu olan faturalandırma ve muhasebe kayıtları, ilgili yasal süreler boyunca saklanmaya devam eder.`,
    },
    {
      title: "E-posta ile Talep",
      body: "Uygulamaya erişemiyorsanız destek@vixrex.com adresine talebinizi iletebilirsiniz. Kimliğinizin doğrulanmasının ardından talep en geç 30 gün içinde sonuçlandırılır.",
    },
  ],
};

const YEDEK_BELGELER: Record<GecerliTur, LegalDocumentShape> = {
  privacy: YEDEK_AYDINLATMA_BELGESI,
  terms: YEDEK_KULLANIM_SARTLARI_BELGESI,
  consent: YEDEK_ACIK_RIZA_BELGESI,
  "data-deletion": YEDEK_VERI_SILME_BELGESI,
};

function eskiSaglayiciAdiniTemizle(metin: string): string {
  const eskiAd = new RegExp(",?\\s*Open" + "Router", "gi");
  return metin
    .replace(/,\s*[^,()]*Vergi Dairesi,\s*Vergi No:\s*\d+/gi, " — destek@vixrex.com")
    .replace(eskiAd, "");
}

function protokolUyumluBolumler(
  tur: GecerliTur,
  hamBolumler: LegalSection[],
): LegalSection[] {
  const temizBolumler = hamBolumler.map((sec) => ({
    ...sec,
    body: sec.body ? eskiSaglayiciAdiniTemizle(sec.body) : sec.body,
  }));

  const birlesikMetin = temizBolumler
    .map((sec) => `${sec.title ?? ""} ${sec.body ?? ""}`)
    .join(" ");
  const imhaVar = /arşivlenmeksizin/i.test(birlesikMetin);
  const pilot90Var = /90 günlük Üretici Pilot/i.test(birlesikMetin) && /10 ürün kartı/i.test(birlesikMetin);

  if (tur === "privacy") {
    const sonuc = [...temizBolumler];
    if (!imhaVar) {
      const veriIdx = sonuc.findIndex((s) => /İşlenen|Veriler/i.test(s.title ?? ""));
      if (veriIdx >= 0) {
        sonuc[veriIdx] = {
          ...sonuc[veriIdx],
          body: `${(sonuc[veriIdx].body ?? "").trim()} ${FATURA_IMHA_PROTOKOL_METNI}`.trim(),
        };
      } else {
        sonuc.push({
          title: "Fatura / Sevk İrsaliyesi İşleme ve Arşivsiz İmha",
          body: FATURA_IMHA_PROTOKOL_METNI,
        });
      }
    }
    if (!pilot90Var) {
      const saklamaIdx = sonuc.findIndex((s) => /Saklama/i.test(s.title ?? ""));
      if (saklamaIdx >= 0) {
        const temizSaklama = (sonuc[saklamaIdx].body ?? "")
          .replace(/[^.]*14 gün[^.]*\./gi, "")
          .trim();
        sonuc[saklamaIdx] = {
          ...sonuc[saklamaIdx],
          body: `${PILOT_14_90_GUN_PROTOKOL_METNI}${temizSaklama ? ` ${temizSaklama}` : ""}`,
        };
      } else {
        sonuc.push({
          title: "Saklama Süreleri ve 14 Gün / 90 Gün Pilot Kuralı",
          body: PILOT_14_90_GUN_PROTOKOL_METNI,
        });
      }
    }
    return sonuc;
  }

  if (tur === "terms") {
    const sonuc = [...temizBolumler];
    if (!imhaVar) {
      sonuc.push({
        title: "Fatura / Sevk İrsaliyesi İşleme ve Ham Belge İmhası",
        body: FATURA_IMHA_PROTOKOL_METNI,
      });
    }
    if (!pilot90Var) {
      const abonelikIdx = sonuc.findIndex((s) => /Abonelik|Fesih|Deneme/i.test(s.title ?? ""));
      if (abonelikIdx >= 0) {
        const temizAbonelik = (sonuc[abonelikIdx].body ?? "")
          .replace(/[^.]*14 gün[^.]*\./gi, "")
          .trim();
        sonuc[abonelikIdx] = {
          ...sonuc[abonelikIdx],
          body: `${temizAbonelik ? `${temizAbonelik} ` : ""}${PILOT_14_90_GUN_PROTOKOL_METNI}`,
        };
      } else {
        sonuc.push({
          title: "14 Gün Misafir Denemesi ve 90 Gün Üretici Pilot Kuralı",
          body: PILOT_14_90_GUN_PROTOKOL_METNI,
        });
      }
    }
    return sonuc;
  }

  if (tur === "consent" && !imhaVar) {
    return [
      ...temizBolumler,
      {
        title: "Fatura / Sevk İrsaliyesi Arşivsiz İmha Güvencesi",
        body: FATURA_IMHA_PROTOKOL_METNI,
      },
    ];
  }

  if (tur === "data-deletion" && (!imhaVar || !pilot90Var)) {
    return [
      ...temizBolumler,
      ...(!imhaVar
        ? [{ title: "Ham Fatura ve İrsaliye İmhası", body: FATURA_IMHA_PROTOKOL_METNI }]
        : []),
      ...(!pilot90Var
        ? [{ title: "14 Gün Misafir ve 90 Gün Üretici Pilot Kuralı", body: PILOT_14_90_GUN_PROTOKOL_METNI }]
        : []),
    ];
  }

  return temizBolumler;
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
  return { title: `${BASLIK[type]} | Vixrex` };
}

export default async function LegalTypePage({ params }: Params) {
  const { type } = await params;
  if (!gecerliTurMu(type)) notFound();

  const belge = await belgeyiGetir(type);
  const yedekBelge = YEDEK_BELGELER[type];
  if (!belge && !yedekBelge) notFound();

  const gosterilecekBelge = (belge ?? yedekBelge) as {
    title?: string;
    subtitle?: string;
    version?: string;
    sections?: LegalSection[];
  };
  const hamSections = Array.isArray(gosterilecekBelge.sections)
    ? (gosterilecekBelge.sections as LegalSection[])
    : yedekBelge.sections;
  const sections = protokolUyumluBolumler(type, hamSections);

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

      <p style={{ opacity: 0.6, fontSize: 13, marginTop: 32 }}>
        Sürüm: {gosterilecekBelge.version}
      </p>
    </main>
  );
}

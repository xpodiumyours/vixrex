// Faz D (Tek Asistan planı, 2026-09-02) — kiralanan bir şablonu işletmeye
// uyarlarken asistanın kendi hazırlayabileceği metinlerin tek kaynağı.
//
// KURAL SETİ (kullanıcı onayıyla karara bağlandı):
//   1) Yalnız `vitrinFieldSchema.ts`'te `otomatikDoldurulabilir: true`
//      işaretli alanlar buradan beslenir. Gerçek işletme kimliği (ad,
//      WhatsApp, adres, il/ilçe, çalışma saatleri, gerçek ürünler),
//      "hikaye" metni (hakkındaMetin — 1200 karakter, sahtesi güven
//      kırar) ve yanlışsa utandırıcı ince ayrımlar (işletmeTuru — "Kuaför"
//      kategorisinden "Erkek kuaförü" tahmini yanlış çıkarsa boş
//      bırakmaktan daha kötüdür) HİÇBİR ZAMAN buraya girmez.
//   2) İçerik derinliği bilinçli olarak eşit değil: heroRozet ve
//      kısaTanıtım gibi GÖRÜNÜRLÜĞÜ yüksek alanlar kategoriye özel
//      yazıldı (aşağıdaki KATEGORIYE_OZEL_METIN). Hakkımızda başlığı gibi
//      kategoriden bağımsız iyi çalışan alanlar TEK evrensel metinle
//      kaldı (EVRENSEL_METIN).
//   3) "Diğer" kategorisi hariç: şema zaten "Diğer"i işlevsel olarak boş
//      sayıyor (bosDegerler), otomatik doldurma da uygulanmaz.

import { resolveBusinessCategory } from "./businessCategories";
import { kategoriKisaTanitimi } from "./farklilastirmaMotoru";
import type { VitrinField } from "./vitrinFieldSchema";

type KategoriyeOzelAlan =
  | "heroRozet"
  | "kisaTanitim";

/**
 * Kanonik kategorilerin her biri için, görünürlüğü en yüksek iki alan.
 * "Diğer" bilerek yok — kategori seçilmemiş sayılır (bosDegerler).
 */
const KATEGORIYE_OZEL_METIN: Record<string, Record<KategoriyeOzelAlan, string>> = {
  giyim: {
    heroRozet: "Güncel Koleksiyon",
    kisaTanitim: "Sezonun öne çıkan parçalarını ve günlük şıklığı tamamlayacak seçkiyi bir arada sunan bir giyim mağazası.",
  },
  butik: {
    heroRozet: "Özenle Seçilmiş Parçalar",
    kisaTanitim: "Kalabalıklardan sıyrılan, özenle seçilmiş ve sınırlı sayıda parçanın bir araya geldiği bir butik.",
  },
  gida: {
    heroRozet: "Taze ve Günlük",
    kisaTanitim: "Taze ürünleri ve günlük seçkisiyle mutfağınıza en iyisini taşıyan bir gıda işletmesi.",
  },
  firin: {
    heroRozet: "Günlük Taze Fırın",
    kisaTanitim: "Her sabah taze pişen ekmek ve unlu mamulleriyle mahallenin fırını.",
  },
  kozmetik: {
    heroRozet: "Cilt ve Bakım Uzmanı",
    kisaTanitim: "Cilt bakımından makyaja, güvenilir markaları ve doğru ürünleri bir arada sunan bir kozmetik mağazası.",
  },
  dekorasyon: {
    heroRozet: "Evinize Dokunuş",
    kisaTanitim: "Evinize ve mekânınıza karakter katacak dekorasyon ürünlerini bir araya getiren bir mağaza.",
  },
  elektronik: {
    heroRozet: "Güvenilir Teknoloji",
    kisaTanitim: "Doğru ürünü doğru fiyata bulmanızı sağlayan, güvenilir elektronik ve teknoloji mağazası.",
  },
  kirtasiye: {
    heroRozet: "Okul ve Ofis İhtiyacın Burada",
    kisaTanitim: "Okul, ofis ve günlük kırtasiye ihtiyaçlarınızı tek adreste toplayan bir kırtasiye.",
  },
  kafe_lokanta: {
    heroRozet: "Lezzet Durağınız",
    kisaTanitim: "Günün her saatinde keyifli bir mola ya da doyurucu bir öğün için doğru adres.",
  },
  kuafor: {
    heroRozet: "Profesyonel Kuaför Hizmeti",
    kisaTanitim: "Uzman ellerde, ihtiyacınıza uygun saç ve bakım hizmetleri sunan bir kuaför salonu.",
  },
  teknik_servis: {
    heroRozet: "Profesyonel Teknik Servis",
    kisaTanitim: "Cihazlarınız için hızlı, güvenilir ve garantili teknik servis hizmeti.",
  },
  hizmet_danismanlik: {
    heroRozet: "Uzman Danışmanlık",
    kisaTanitim: "İhtiyacınıza özel çözümler sunan, alanında deneyimli bir danışmanlık hizmeti.",
  },
  egitim_ders: {
    heroRozet: "Uzman Eğitmen Kadrosu",
    kisaTanitim: "Alanında deneyimli eğitmenlerle, hedefinize uygun ders ve eğitim programları.",
  },
  ev_temizlik: {
    heroRozet: "Güvenilir Temizlik Hizmeti",
    kisaTanitim: "Eviniz ve iş yeriniz için güvenilir, düzenli ve titiz temizlik hizmeti.",
  },
  spor_fitness: {
    heroRozet: "Formda Kalmanın Adresi",
    kisaTanitim: "Hedefinize uygun antrenman programları ve uzman eşliğinde spor deneyimi.",
  },
  pet_shop_veteriner: {
    heroRozet: "Dostunuz İçin En İyisi",
    kisaTanitim: "Evcil dostunuzun sağlığı ve bakımı için güvenilir ürün ve hizmetler.",
  },
  saglik_yasam: {
    heroRozet: "Sağlıklı Yaşamın Adresi",
    kisaTanitim: "Sağlığınız ve yaşam kaliteniz için güvenilir hizmet ve uzman destek.",
  },
  oto_arac: {
    heroRozet: "Aracınız Güvenli Ellerde",
    kisaTanitim: "Aracınızın bakım ve onarımı için güvenilir, uzman ve şeffaf hizmet.",
  },
};

/** Kategoriden bağımsız, tek iyi metinle her işletmede çalışan alanlar. */
const EVRENSEL_METIN: Record<string, string> = {
  hakkindaBaslik: "Bizi Tanıyın",
};

/**
 * Bir alan için otomatik değer üretir — üretemezse `null` döner (asistan
 * bu durumda alanı boş bırakır, kullanıcıdan ister).
 *
 * `kapakGorseli` burada YOK: o metin değil, mevcut hazır-görsel
 * mekanizmasından (useOwnerActions.hazirGorseller) gelir — çağıran taraf
 * onu ayrı çözer.
 */
export function otomatikDeger(
  alan: Pick<VitrinField, "anahtar" | "otomatikDoldurulabilir">,
  kategoriEtiketi: string | null | undefined
): string | null {
  if (!alan.otomatikDoldurulabilir) return null;

  const evrensel = EVRENSEL_METIN[alan.anahtar];
  if (evrensel) return evrensel;

  const kategori = kategoriEtiketi ? resolveBusinessCategory(kategoriEtiketi) : null;
  if (!kategori) return null;

  const kategoriyeOzel = KATEGORIYE_OZEL_METIN[kategori.id];
  if (!kategoriyeOzel) return null; // "Diğer" dahil — kasıtlı

  if (alan.anahtar === "kisaTanitim") {
    const zengin = kategoriKisaTanitimi(kategoriEtiketi);
    if (zengin) {
      const taban = kategoriyeOzel.kisaTanitim;
      const birlesik = `${taban} ${zengin}`;
      return birlesik.length <= 300 ? birlesik : taban;
    }
  }

  if (alan.anahtar in kategoriyeOzel) {
    return kategoriyeOzel[alan.anahtar as KategoriyeOzelAlan];
  }
  return null;
}

import {
  VIXREX_YASAL_YAYIN_KILIT_MESAJI,
  vixrexYasalVeyaYayinEngeliMi,
} from "@/lib/vixrexAsistanKalkan";

export const onaysizCanliYayinYasagi = {
  onaysizYayinYapilabilir: false,
  storesTablosunaDogrudanYazilabilir: false,
  yasalOnayKutulariIsaretlenebilir: false,
  esnafOnayiGerekli: true,
} as const;

export interface AsistanMagazaGirdisi {
  name?: string | null;
  address?: string | null;
  district_name?: string | null;
  province_name?: string | null;
  whatsapp?: string | null;
  working_hours?: string | null;
  description?: string | null;
  corporate_bio?: string | null;
  faq_items?: unknown;
  urunSayisi?: number | null;
}

export interface DijitalIzEksigi {
  anahtar: string;
  etiket: string;
  esnafDili: string;
  oncelik: "yuksek" | "orta";
}

export interface DijitalIzOneriPaketi {
  durum: "onay_bekliyor" | "yasal_engel" | "eksik_yok";
  mesaj: string;
  oneriler: DijitalIzEksigi[];
  onayGerekli: true;
  canliyaAlinabilir: false;
  otomatikYazma: false;
}

export interface SssMaddesi {
  soru: string;
  cevap: string;
}

function temizMetin(deger: unknown): string {
  return typeof deger === "string" ? deger.trim() : "";
}

export function sssMaddeleriniCoz(faq_items: unknown): SssMaddesi[] {
  let ham: unknown = faq_items;
  if (typeof ham === "string") {
    const metin = ham.trim();
    if (!metin) return [];
    try {
      ham = JSON.parse(metin);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(ham)) return [];
  const maddeler: SssMaddesi[] = [];
  for (const oge of ham) {
    if (!oge || typeof oge !== "object") continue;
    const kayit = oge as Record<string, unknown>;
    const soru = temizMetin(kayit.question ?? kayit.soru);
    const cevap = temizMetin(kayit.answer ?? kayit.cevap);
    if (soru && cevap) maddeler.push({ soru, cevap });
  }
  return maddeler;
}

function yerKanitiVarMi(metin: string, magaza: AsistanMagazaGirdisi): boolean {
  const harman = metin.toLocaleLowerCase("tr-TR");
  const yerler = [temizMetin(magaza.district_name), temizMetin(magaza.province_name)]
    .filter(Boolean)
    .map((yer) => yer.toLocaleLowerCase("tr-TR"));
  return yerler.some((yer) => harman.includes(yer));
}

export function denetleMagazaDijitalIzEksikleri(
  magaza: AsistanMagazaGirdisi,
): DijitalIzEksigi[] {
  const eksikler: DijitalIzEksigi[] = [];
  const ekle = (
    anahtar: string,
    etiket: string,
    esnafDili: string,
    oncelik: "yuksek" | "orta",
  ) => eksikler.push({ anahtar, etiket, esnafDili, oncelik });

  if (!temizMetin(magaza.name)) {
    ekle(
      "isletme_adi",
      "İşletme adı",
      "Vitrinin en üstünde görünen işletme adını yazar mısın? Müşteri seni bu adla bulur.",
      "yuksek",
    );
  }
  if (!temizMetin(magaza.address)) {
    ekle(
      "adres",
      "Açık adres",
      "Açık adresini eklemen, yakınındaki müşterinin yol tarifiyle kapına gelmesini sağlar.",
      "yuksek",
    );
  }
  if (!temizMetin(magaza.province_name)) {
    ekle(
      "il",
      "İl",
      "Hangi ilde olduğunu yaz; o ilde arama yapan müşteri seni daha kolay bulur.",
      "yuksek",
    );
  }
  if (!temizMetin(magaza.district_name)) {
    ekle(
      "ilce",
      "İlçe",
      "İlçeni ekle; semtinde arama yapan müşteri vitrinine ulaşsın.",
      "yuksek",
    );
  }
  if (!temizMetin(magaza.whatsapp)) {
    ekle(
      "whatsapp",
      "WhatsApp numarası",
      "WhatsApp numaranı ekle; müşteri tek dokunuşla sana yazabilsin.",
      "yuksek",
    );
  }
  if (!temizMetin(magaza.working_hours)) {
    ekle(
      "calisma_saatleri",
      "Çalışma saatleri",
      "Çalışma saatlerini yaz; müşteri boşuna yola çıkmasın.",
      "orta",
    );
  }
  if (!temizMetin(magaza.description)) {
    ekle(
      "kisa_tanitim",
      "Kısa tanıtım",
      "İki cümlelik kısa tanıtım yaz: ne sattığını ve nerede olduğunu söyle.",
      "orta",
    );
  }
  if (!temizMetin(magaza.corporate_bio)) {
    ekle(
      "hakkimizda",
      "Hakkımızda yazısı",
      "Hakkımızda yazın eksik; işletmenin hikâyesi müşteriye güven verir.",
      "orta",
    );
  }
  const sss = sssMaddeleriniCoz(magaza.faq_items);
  if (sss.length < 4) {
    ekle(
      "sss",
      "Sık sorulan sorular",
      "En az 4 soru-cevap ekle: müşteri adres, ürün ve stok sorularını burada cevaplanmış görsün.",
      "orta",
    );
  }
  if (typeof magaza.urunSayisi === "number" && magaza.urunSayisi <= 0) {
    ekle(
      "urunler",
      "Yayınlanmış ürün",
      "Henüz yayınlanmış ürün görünmüyor; ilk ürününü ekleyince vitrin gerçek bir dükkân gibi görünür.",
      "orta",
    );
  }
  const aciklama = temizMetin(magaza.description);
  if (aciklama && !yerKanitiVarMi(aciklama, magaza)) {
    ekle(
      "kisa_tanitim_yer_kaniti",
      "Kısa tanıtımda il/ilçe",
      "Kısa tanıtımda ilçen veya ilin geçsin; arama motoru hizmetini hangi bölgeye bağlayacağını bilsin.",
      "orta",
    );
  }
  const hakkinda = temizMetin(magaza.corporate_bio);
  if (hakkinda && !yerKanitiVarMi(hakkinda, magaza)) {
    ekle(
      "hakkimizda_yer_kaniti",
      "Hakkımızda yazısında il/ilçe",
      "Hakkımızda yazında ilçen veya ilin geçsin; müşteri senin gerçekten orada olduğunu okusun.",
      "orta",
    );
  }
  return eksikler;
}

const DIJITAL_IZ_TALEP_RE =
  /(?:dijital\s*iz|vitrini?\s*kurumsal\s*tamamla|kurumsal\s*tamamla|(?:sss|sik\s*sorulan|hakk[iı]m[iı]zda)[\s\S]{0,40}(?:oner|hazirla|olustur|yaz)|(?:oner|hazirla|olustur)[\s\S]{0,40}(?:sss|hakk[iı]m[iı]zda)|eksik[\s\S]{0,30}(?:kontrol|tamamla))/;

export function dijitalIzTalebiMi(metin: string): boolean {
  const temiz = String(metin ?? "").trim();
  if (!temiz) return false;
  return DIJITAL_IZ_TALEP_RE.test(
    temiz
      .toLocaleLowerCase("tr-TR")
      .replace(/[İı]/g, "i")
      .replace(/[Şş]/g, "s")
      .replace(/[Ğğ]/g, "g")
      .replace(/[Üü]/g, "u")
      .replace(/[Öö]/g, "o")
      .replace(/[Çç]/g, "c"),
  );
}

export function uretOnayBekleyenDijitalIzOnerisi(args: {
  metin: string;
  magaza: AsistanMagazaGirdisi;
}): DijitalIzOneriPaketi {
  if (vixrexYasalVeyaYayinEngeliMi(temizMetin(args.metin))) {
    return {
      durum: "yasal_engel",
      mesaj: VIXREX_YASAL_YAYIN_KILIT_MESAJI,
      oneriler: [],
      onayGerekli: true,
      canliyaAlinabilir: false,
      otomatikYazma: false,
    };
  }
  const oneriler = denetleMagazaDijitalIzEksikleri(args.magaza);
  if (oneriler.length === 0) {
    return {
      durum: "eksik_yok",
      mesaj:
        "Dijital izin şu an eksiksiz görünüyor. İstersen vitrin metinlerini birlikte gözden geçirip daha da güçlendirelim.",
      oneriler: [],
      onayGerekli: true,
      canliyaAlinabilir: false,
      otomatikYazma: false,
    };
  }
  return {
    durum: "onay_bekliyor",
    mesaj: `${oneriler.length} eksik adım buldum. Önerileri tek tek onaylarsan uygularız; onay vermeden hiçbir değişiklik yapılmaz.`,
    oneriler,
    onayGerekli: true,
    canliyaAlinabilir: false,
    otomatikYazma: false,
  };
}

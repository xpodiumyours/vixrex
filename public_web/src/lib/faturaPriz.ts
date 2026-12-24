import { GoogleGenAI, type Interactions } from "@google/genai";
import { FATURA_MAKS_RESMI_GORSEL } from "@/lib/productImagePolicy";
import {
  alanAdiCikar,
  gorselAdaylariniSuz,
  kanonikUrunSayfasiUrl,
  kural32MetinTemizle,
  kural32NesneTemizle,
  kural32UrunKoduTemizle,
} from "@/lib/faturaUrunHazirlama";
import { GEMINI_INTERACTIONS_REVIZYON, faturaPaidTierUygunMu, faturaPrizAnahtari, faturaPrizZamanSiniri, faturaSiteHaritasiAktifMi, faturaYedekAramaAktifMi, geminiFaturaModeli, geminiInteractionsAdresi, geminiKararModeli, geminiPrizAktifMi, geminiPrizAnahtari } from "@/lib/faturaPrizAyarlari";

export { GEMINI_INTERACTIONS_REVIZYON, faturaPaidTierUygunMu, faturaPrizAnahtari, faturaPrizZamanSiniri, faturaSiteHaritasiAktifMi, faturaYedekAramaAktifMi, geminiFaturaModeli, geminiInteractionsAdresi, geminiKararModeli, geminiPrizAktifMi, geminiPrizAnahtari };

export const GOOGLE_ARAMA_SORGU_BIRIM_USD = 0.014;
export const GOOGLE_ARAMA_AYLIK_UCRETSIZ_KOTA = 5_000;
const GEMINI_INTERACTION_SILME_ZAMAN_ASIMI_MS = 10_000;
const URUN_GORSELI_KARAR_ZAMAN_ASIMI_MS = 12_000;

function maskeliHataMesaji(hata: unknown): string {
  const ham = hata instanceof Error ? hata.message : String(hata ?? "");
  return ham
    .replace(/([?&]key=)[^&\s"']+/gi, "$1***")
    .replace(/(x-goog-api-key[:=]\s*)\S+/gi, "$1***")
    .replace(/(Bearer\s+)\S+/gi, "$1***")
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "***")
    .slice(0, 300);
}

export interface GoogleFaturaUrunKarti {
  row_id: string;
  title: string;
  brand: string | null;
  model: string | null;
  barcode: string | null;
  variant: string | null;
  size: string | null;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  category: string | null;
  short_description: string | null;
  official_domain: string | null;
  official_product_url: string | null;
  selected_image_url: string | null;
  image_urls: string[];
  grounding_sources: string[];
  reason?: string | null;
}

export interface GoogleFaturaKullanim {
  saglayici: "gemini";
  model: string;
  generationId: string | null;
  maliyet: number | null;
  tokenMaliyetiUsd: number | null;
  gercekMaliyet: null;
  girdiToken: number;
  onbellekGirdiToken: number;
  ciktiToken: number;
  akilToken: number;
  aracGirdiToken: number;
  toplamToken: number;
  aramaSorguSayisi: number;
  urlContextSayisi: number;
  aramaUcretsizKota: number;
  aramaAsimMaliyetiUsd: number;
}

export type GoogleFaturaKullanimOzeti = GoogleFaturaKullanim;

export interface GoogleFaturaCanliIzleme {
  dusunmeAdimiSayisi: number;
  aramaSorguSayisi: number;
  incelenenSayfaSayisi: number;
}

export const GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI = {
  type: "object",
  additionalProperties: false,
  required: ["subtotal_amount", "vat_amount", "total_amount", "items"],
  properties: {
    subtotal_amount: { type: ["number", "null"], description: "Belgede basılı KDV hariç mal/hizmet ara toplamı (mal bedeli); belgede açıkça yazmıyorsa null." },
    vat_amount: { type: ["number", "null"], description: "Belgede basılı toplam KDV tutarı; belgede açıkça yazmıyorsa null." },
    total_amount: { type: ["number", "null"], description: "Belgede basılı KDV dahil ödenecek genel toplam; belgede açıkça yazmıyorsa null." },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "row_id", "title", "brand", "model", "barcode", "variant", "size",
          "quantity", "unit", "unit_price", "category", "short_description",
          "official_domain", "official_product_url", "selected_image_url", "image_urls", "reason",
        ],
        properties: {
          row_id: { type: "string" },
          title: { type: "string" },
          brand: { type: ["string", "null"] },
          model: { type: ["string", "null"] },
          barcode: { type: ["string", "null"] },
          variant: { type: ["string", "null"] },
          size: { type: ["string", "null"] },
          quantity: { type: ["number", "null"] },
          unit: { type: ["string", "null"] },
          unit_price: { type: ["number", "null"] },
          category: { type: ["string", "null"] },
          short_description: { type: ["string", "null"] },
          official_domain: { type: ["string", "null"], description: "Ürünün doğrulandığı resmî üretici alan adı veya markanın kendi resmî tek-marka online mağaza alan adı (www. olmadan, ör. alize.gen.tr); doğrulanamadıysa null." },
          official_product_url: { type: ["string", "null"], description: "Doğrulanan resmî tekil ürün detay sayfasının veya ürünün/rengin yer aldığı resmî seri/katalog alt sayfasının tam https:// adresi. Kök ana sayfa (https://firma.com/), blog, çok markalı rakip dükkân veya pazaryeri adresi yazılmaz; doğrulanamazsa null döndür." },
          selected_image_url: { type: ["string", "null"], description: "Doğrulanan resmî üretici/marka sayfasındaki birincil orijinal ürün fotoğrafının tam https:// URL'si (resmî sayfadaki URL'ye hiç müdahale edilmez, // ile başlayanlar https:// olarak tamamlanır; logo, favicon, banner, ikon, SVG/ICO ve başka ürün fotoğrafları yasak); gerçek ürün fotoğrafı yoksa null." },
          image_urls: { type: "array", description: "Doğrulanan aynı resmî ürün sayfasındaki gerçek ürün fotoğraflarının tam https:// URL dizisi: sayfada 1 gerçek ürün fotoğrafı varsa o 1 fotoğrafı, 2 fotoğraf varsa 2 fotoğrafı, 3 veya daha fazla fotoğraf varsa en fazla 3 farklı ürün açısı fotoğrafını URL'sine hiç müdahale etmeden orijinal haliyle yaz. Logo, ikon ve başka ürün fotoğrafları hariç; gerçek ürün fotoğrafı hiç yoksa [].", items: { type: "string" } },
          reason: { type: ["string", "null"], description: "Resmî ürün sayfası veya fotoğraf bulunamadıysa esnafa gösterilecek tek cümlelik sade Türkçe neden (XML/URL/yapay zeka gibi teknik terim ve ticari sır yok); doğrulandıysa null." },
        },
      },
    },
  },
} as const;

export const GOOGLE_FATURA_URUN_KARTI_SEMASI = GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI;

const GOOGLE_FATURA_URUN_KARTI_ISTEMI = [
  "Fatura veya irsaliye görsellerindeki ve PDF belgesindeki tüm satılabilir ürün kalemlerini ilk satırdan son satıra eksiksiz çıkar (row_id: \"1\"..\"N\") ve google_search ile url_context araçlarıyla üretici ürün kartlarını tek seferde oluştur.",
  "Çok markalı faturalarda hiçbir markayı ve sonraki satırları atlama; satırda açık marka basılı değilse fatura başlığındaki üretici unvanı veya stok/model kodlarının işaret ettiği ortak markayı ilgili satırların brand alanına yaz.",
  "Resmî Üretici Sitesi Araştırması: Faturadaki her marka için resmî üretici web sitesini veya markanın kendi resmî tek-marka online mağazasını (official_domain) google_search ile tespit et ve ürün sayfasını url_context ile doğrula; çok markalı pazaryeri veya üçüncü taraf satıcılara dağılma. Aynı (brand, model, variant) kök ürünün farklı beden/numara (size) satırlarında tekrar arama yapmadan aynı doğrulanmış resmî sayfayı ve görselleri kullan. Markasız, jenerik veya resmî sitesi olmayan yerel satırlarda gereksiz aramaya devam etmeden official_product_url alanını null ve image_urls alanını [] bırak.",
  "Faturadaki sektörel kısaltmaları, renk/beden/ölçü kodlarını ve toptan stok kodlarını çözümleyerek tüketici dostu tam Türkçe ürün adını (title), varyantını (variant), ölçüsünü (size), kategorisini (category) ve açıklamasını (short_description) üretici reklam sloganlarını birebir kopyalamadan yalnızca ürünün nesnel özelliklerini (materyal, ölçü, kullanım tipi) sade Türkçeyle oluştur.",
  "Kural 32 (Ticari Sır Kalkanı): Yalnızca ürün adı, ürün kodu, barkod, miktar (quantity) ve birim alış fiyatı (unit_price) çıkarılır; tedarikçi/toptancı unvanı, VKN/TCKN, IBAN, adres, cari kodu, ETTN, fatura numarası, seri, tarih/saat, irsaliye, özel iskonto ve vade/dipnot gibi ticari sırlar asla çıkarılmaz ve hiçbir metin alanına yazılmaz. KDV hariç ara toplamı subtotal_amount, KDV tutarını vat_amount ve genel toplamı total_amount alanına yaz (yazmıyorsa null); alış fiyatını title veya short_description içine yazma.",
  "Kural 1 (Yalnızca Resmî Üretici veya Tek-Marka Resmî Mağaza): official_domain, official_product_url, selected_image_url ve image_urls alanlarını yalnızca google_search ve url_context ile doğruladığın resmî üretici sitesinden veya markanın kendi resmî tek-marka online mağazasından seç; resmî sayfanın kullandığı ürün fotoğrafı CDN URL'lerini (// ile başlayanları https:// yaparak) koru. Pazaryeri, çok markalı rakip dükkân, toptancı, blog veya fiyat karşılaştırma sitelerini kesinlikle reddet.",
  "Kural 2 (Resmî Ürün veya Resmî Seri/Katalog Alt Sayfası): Ürünün tekil detay sayfası varsa onu, üretici ürünleri renk/kod bazında tek bir resmî seri veya ürün grubu katalog alt sayfasında sunuyorsa o resmî seri/katalog alt sayfasını official_product_url alanına yaz. Kök ana sayfayı (https://firma.com/) veya doğrulanmamış tahmini URL'yi asla yazma; doğrulanamazsa null bırak.",
  "Kural 3 (Aynı Resmî Sayfadan 1–3 Orijinal Ürün Görseli): Doğrulanan aynı resmî ürün sayfasında 1 gerçek ürün fotoğrafı varsa o 1 fotoğrafı, 2 fotoğraf varsa 2 fotoğrafı, 3 veya daha fazla fotoğraf varsa en fazla 3 farklı ürün açısı fotoğrafını (1. ana fotoğraf + varsa 2. ve 3. farklı açı/galeri fotoğrafı) URL'sine hiç müdahale etmeden orijinal tam https:// adresiyle (// ile başlayanları https:// tamamlayarak) image_urls dizisine, 1. ana fotoğrafı selected_image_url alanına yaz. Ürünün resmî sayfasında yalnızca tek bir fotoğraf varsa o tek fotoğrafı mutlaka döndür; logo, header, ikon, banner veya düşük çözünürlüklü _180 küçük önizleme yerine tam boy orijinal ürün fotoğrafını seç. Resmî ürün/seri sayfasında renk kodları tek bir kartela/renk tablosunda gösteriliyor ve her rengin ayrı görsel URL'si bulunmuyorsa image_urls alanını boş bırakmak yerine o doğrulanmış resmî ürün sayfasındaki ana gerçek ürün fotoğrafını al; sayfada gerçek ürün fotoğrafı hiç yoksa selected_image_url alanını null ve image_urls alanını [] döndür.",
].join("\n");

const GOOGLE_FATURA_GIRIS_METNI =
  "Belgedeki tüm satılabilir ürün satırlarını eksiksiz oku ve sistem talimatındaki kurallara uyarak JSON şemasına uygun ürün kartlarını oluştur.";

export function googleFaturaUrunKartiIstemi(): string {
  const ozelTalimat = (process.env.GEMINI_FATURA_TALIMAT || "").trim();
  const temel = ozelTalimat || GOOGLE_FATURA_URUN_KARTI_ISTEMI;
  const ekTalimat = (process.env.GEMINI_FATURA_EK_TALIMAT || "").trim();
  return ekTalimat ? `${temel}\n${ekTalimat}` : temel;
}

export interface UrunGorseliKararIstegi {
  decisions: {
    create: (
      body: {
        model: string;
        input: Array<{ type: "image"; data: string; mime_type: string } | { type: "text"; text: string }>;
        questions: { gercek_urun_gorseli: { type: "noul"; instructions: string }; gorsel_turu: { type: "choice"; instructions: string; criteria: Record<string, string> } };
        api_version?: string;
      },
      options?: { timeout_ms?: number; fetch_options?: { signal?: AbortSignal } },
    ) => Promise<{ answers?: { gercek_urun_gorseli?: { type?: unknown; noul?: unknown }; gorsel_turu?: { type?: unknown; choice?: unknown; secim?: unknown; value?: unknown } } }>;
  };
}

export interface UrunGorseliDogrulamaGirdisi {
  buffer: Buffer | Uint8Array;
  mimeType: string;
  urunAdi?: string;
  renk?: string;
  apiKey?: string;
  client?: UrunGorseliKararIstegi;
}

export interface UrunGorseliKararSonucu {
  gecerli: boolean;
  olasilik?: number;
  neden?: string;
  aciklama?: string;
  atlandi?: boolean;
}

const DOGRULANAMADI_GORSEL_ACIKLAMASI = "Üretici görseli doğrulanamadığı için güvenlik gereği taslakta bırakıldı; kendi ürün fotoğrafınızı ekleyebilirsiniz.";

export async function gercekUrunGorseliMiDogrula(girdi: UrunGorseliDogrulamaGirdisi): Promise<UrunGorseliKararSonucu> {
  const bayt = girdi.buffer ? Buffer.from(girdi.buffer) : Buffer.alloc(0);
  if (bayt.byteLength === 0) {
    console.warn("[faturaPriz] Ürün görseli doğrulanamadı: görsel baytı boş");
    return { gecerli: false, neden: "dogrulama_hatasi", aciklama: DOGRULANAMADI_GORSEL_ACIKLAMASI };
  }
  let istemci = girdi.client;
  if (!istemci) {
    const anahtar = (girdi.apiKey ?? "").trim() || geminiPrizAnahtari();
    if (!anahtar) {
      console.warn("[faturaPriz] Ürün görseli doğrulanamadı: Gemini anahtarı yok");
      return { gecerli: false, neden: "dogrulama_hatasi", aciklama: DOGRULANAMADI_GORSEL_ACIKLAMASI };
    }
    istemci = new GoogleGenAI({ apiKey: anahtar, apiVersion: "v1beta" }) as UrunGorseliKararIstegi;
  }
  if (typeof istemci.decisions?.create !== "function") {
    console.warn("[faturaPriz] Ürün görseli doğrulanamadı: Decisions istemcisi yok");
    return { gecerli: false, neden: "dogrulama_hatasi", aciklama: DOGRULANAMADI_GORSEL_ACIKLAMASI };
  }
  const urunDetayi = [
    (girdi.urunAdi ?? "").trim() ? `Ürün adı: ${girdi.urunAdi!.trim()}` : "",
    (girdi.renk ?? "").trim() ? `Renk: ${girdi.renk!.trim()}` : "",
  ].filter(Boolean).join(". ");
  const metin = urunDetayi
    ? `Bu görsel şu ürün içindir: ${urunDetayi}. Bu görselin fiziksel ürünün kendisini gösteren gerçek bir ürün fotoğrafı olup olmadığını değerlendir.`
    : "Bu görselin fiziksel ürünün kendisini gösteren gerçek bir ürün fotoğrafı olup olmadığını değerlendir.";
  try {
    const yanit = await istemci.decisions.create(
      {
        model: geminiKararModeli(),
        input: [
          { type: "image", data: bayt.toString("base64"), mime_type: (girdi.mimeType ?? "").trim() || "image/jpeg" },
          { type: "text", text: metin },
        ],
        questions: {
          gercek_urun_gorseli: {
            type: "noul",
            instructions:
              "Bu görsel fiziksel ürünün kendisini (giysi, iplik yumağı, eşya, ambalajlı ürün vb. herhangi bir renk veya açıda) gösteren gerçek bir ürün fotoğrafı mıdır? Eğer görsel yalnızca bir marka/şirket/fabrika logosu, yazılı logo (wordmark), site başlık banner'ı, ikon, rozet veya yer tutucu grafik ise HAYIR; gerçek ürün fotoğrafıysa EVET.",
          },
          gorsel_turu: {
            type: "choice", instructions: "Bu görselin sınıfı nedir?",
            criteria: { urun_fotografi: "Gerçek ürün fotoğrafı.", marka_logosu: "Yalnızca marka veya şirket logosu.", site_ikonu: "Küçük site ikonu veya rozet.", tanitim_afisi: "Kampanya veya başlık afişi.", yer_tutucu: "Boş yer tutucu grafik.", diger: "Diğer görsel türü." },
          },
        },
        api_version: "v1beta",
      },
      { timeout_ms: URUN_GORSELI_KARAR_ZAMAN_ASIMI_MS, fetch_options: { signal: AbortSignal.timeout(URUN_GORSELI_KARAR_ZAMAN_ASIMI_MS) } },
    );
    const cevap = yanit?.answers?.gercek_urun_gorseli;
    if (cevap?.type === "noul" && typeof cevap.noul === "number" && Number.isFinite(cevap.noul)) {
      if (cevap.noul >= 0.5) return { gecerli: true, olasilik: cevap.noul };
      const tur = yanit?.answers?.gorsel_turu;
      const secim = [tur?.choice, tur?.secim, tur?.value].find((deger): deger is string => typeof deger === "string") ?? "";
      const aciklama = secim === "marka_logosu" ? "Üretici bağlantısındaki görsel gerçek ürün fotoğrafı yerine yalnızca marka logosu içerdiği için eklenmedi." : secim === "tanitim_afisi" ? "Üretici bağlantısındaki görsel ürün fotoğrafı yerine tanıtım afişi içerdiği için eklenmedi." : "Üretici sayfasında gerçek ürün fotoğrafı yerine logo veya yer tutucu grafik bulunduğu için eklenmedi.";
      return { gecerli: false, olasilik: cevap.noul, neden: "logo_veya_ikon", ...(secim ? { aciklama } : {}) };
    }
    console.warn("[faturaPriz] Ürün görseli doğrulanamadı: Decisions cevabı okunamadı");
    return { gecerli: false, neden: "dogrulama_hatasi", aciklama: DOGRULANAMADI_GORSEL_ACIKLAMASI };
  } catch (hata) {
    console.warn("[faturaPriz] Ürün görseli doğrulanamadı:", maskeliHataMesaji(hata));
    return { gecerli: false, neden: "dogrulama_hatasi", aciklama: DOGRULANAMADI_GORSEL_ACIKLAMASI };
  }
}

export const urunGorseliLogoMuKarariVer = gercekUrunGorseliMiDogrula;

function metinVeyaNull(deger: unknown): string | null {
  if (typeof deger !== "string") return null;
  const temiz = deger.trim();
  return temiz ? temiz : null;
}

function temizMetinVeyaNull(deger: unknown): string | null {
  const ham = metinVeyaNull(deger);
  const temiz = ham ? kural32MetinTemizle(ham) : "";
  return temiz || null;
}

function temizUrunKoduVeyaNull(deger: unknown): string | null {
  const ham = metinVeyaNull(deger);
  const temiz = ham ? kural32UrunKoduTemizle(ham) : "";
  return temiz || null;
}

function guvenliBarkodTemizle(deger: unknown): string | null {
  const ham = metinVeyaNull(deger);
  if (!ham) return null;
  const bosluksuz = ham.replace(/\s+/g, "");
  if (/^TR\d{2}[0-9A-Z]{22,24}$/i.test(bosluksuz)) return null;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ham)) return null;
  if (/^\d+$/.test(bosluksuz) && (bosluksuz.length === 10 || bosluksuz.length === 11)) return null;
  return kural32MetinTemizle(ham) || null;
}

function tutarVeyaNull(deger: unknown): number | null {
  return typeof deger === "number" && Number.isFinite(deger) && deger >= 0 ? Number(deger.toFixed(2)) : null;
}

function jsonNesnesiniCoz(ham: string): Record<string, unknown> | null {
  const temiz = ham.trim();
  if (!temiz) return null;
  const parcalar = temiz.split("```").map((parca) => parca.replace(/^json\s*/i, "").trim()).filter(Boolean);
  for (const aday of [temiz, ...parcalar]) {
    try {
      const cozulen = JSON.parse(aday);
      if (cozulen && typeof cozulen === "object" && !Array.isArray(cozulen)) return cozulen as Record<string, unknown>;
    } catch {
      continue;
    }
  }
  return null;
}

function temelSatirAyristir(temiz: Record<string, unknown>, sira: number) {
  const title = temizMetinVeyaNull(temiz.title);
  if (!title) return null;
  return {
    row_id: metinVeyaNull(temiz.row_id) ?? String(sira + 1),
    title,
    brand: temizMetinVeyaNull(temiz.brand),
    model: temizUrunKoduVeyaNull(temiz.model),
    barcode: guvenliBarkodTemizle(temiz.barcode),
    variant: temizMetinVeyaNull(temiz.variant),
    size: temizMetinVeyaNull(temiz.size),
    quantity: typeof temiz.quantity === "number" && Number.isFinite(temiz.quantity) ? temiz.quantity : null,
    unit: temizMetinVeyaNull(temiz.unit),
    unit_price: typeof temiz.unit_price === "number" && Number.isFinite(temiz.unit_price) && temiz.unit_price >= 0 ? temiz.unit_price : null,
    category: temizMetinVeyaNull(temiz.category),
    short_description: temizMetinVeyaNull(temiz.short_description),
    reason: temizMetinVeyaNull(temiz.reason)?.slice(0, 280) ?? null,
  };
}

export function googleFaturaYanitiniAyristir(hamMetin: string): {
  kartlar: GoogleFaturaUrunKarti[];
  malBedeli: number | null;
  kdvTutari: number | null;
  belgeToplami: number | null;
} {
  const cozulen = jsonNesnesiniCoz(hamMetin);
  const hamItems = Array.isArray(cozulen?.items) ? cozulen.items : [];
  if (!cozulen || !hamItems.length) {
    return { kartlar: [], malBedeli: null, kdvTutari: null, belgeToplami: null };
  }
  const kartlar: GoogleFaturaUrunKarti[] = [];
  hamItems.forEach((hamItem, sira) => {
    if (!hamItem || typeof hamItem !== "object" || Array.isArray(hamItem)) return;
    const temiz = kural32NesneTemizle(hamItem as Record<string, unknown>);
    const temel = temelSatirAyristir(temiz, sira);
    if (!temel) return;
    const officialProductUrl = kanonikUrunSayfasiUrl(temiz.official_product_url)?.tamUrl ?? null;
    const officialDomain =
      (officialProductUrl ? alanAdiCikar(officialProductUrl) : alanAdiCikar(temiz.official_domain)) || null;
    const imageUrls = gorselAdaylariniSuz({
      adaylar: Array.isArray(temiz.image_urls) ? temiz.image_urls : [],
      seciliGorsel: temiz.selected_image_url,
      ustSinir: FATURA_MAKS_RESMI_GORSEL,
    });
    kartlar.push({
      ...temel,
      official_domain: officialDomain,
      official_product_url: officialProductUrl,
      selected_image_url: imageUrls[0] ?? null,
      image_urls: imageUrls,
      grounding_sources: officialProductUrl ? [officialProductUrl] : [],
    });
  });
  return {
    kartlar,
    malBedeli: tutarVeyaNull(cozulen.subtotal_amount),
    kdvTutari: tutarVeyaNull(cozulen.vat_amount),
    belgeToplami: tutarVeyaNull(cozulen.total_amount),
  };
}

function guvenliTokenSayisi(deger: unknown): number {
  return typeof deger === "number" && Number.isFinite(deger) && deger >= 0 ? Math.trunc(deger) : 0;
}

function interactionBloklariniTopla(veri: Record<string, unknown> | null): Record<string, unknown>[] {
  if (!veri) return [];
  const gorulen = new Set<object>();
  const sonuc: Record<string, unknown>[] = [];
  const yurut = (liste: unknown) => {
    if (!Array.isArray(liste)) return;
    for (const oge of liste) {
      if (!oge || typeof oge !== "object" || Array.isArray(oge) || gorulen.has(oge)) continue;
      gorulen.add(oge);
      const kayit = oge as Record<string, unknown>;
      sonuc.push(kayit);
      if (Array.isArray(kayit.content)) yurut(kayit.content);
      if (Array.isArray(kayit.parts)) yurut(kayit.parts);
      if (Array.isArray(kayit.outputs)) yurut(kayit.outputs);
    }
  };
  yurut(veri.steps);
  yurut(veri.outputs);
  yurut(veri.turns);
  return sonuc;
}

function googleInteractionMetniniCikar(veri: Record<string, unknown>): string {
  const stepMetinleri: string[] = [];
  if (Array.isArray(veri.steps)) {
    for (const adim of veri.steps) {
      if (!adim || typeof adim !== "object") continue;
      const kayit = adim as Record<string, unknown>;
      if (kayit.type !== "model_output" || !Array.isArray(kayit.content)) continue;
      for (const blok of kayit.content) {
        if (blok && typeof blok === "object" && (blok as Record<string, unknown>).type === "text" && typeof (blok as Record<string, unknown>).text === "string") {
          stepMetinleri.push((blok as Record<string, unknown>).text as string);
        }
      }
    }
  }
  const stepBirlesik = stepMetinleri.join("");
  if (stepBirlesik.trim()) return stepBirlesik;

  const outputMetinleri: string[] = [];
  if (Array.isArray(veri.outputs)) {
    for (const cikti of veri.outputs) {
      if (cikti && typeof cikti === "object" && (cikti as Record<string, unknown>).type === "text" && typeof (cikti as Record<string, unknown>).text === "string") {
        outputMetinleri.push((cikti as Record<string, unknown>).text as string);
      }
    }
  }
  const outputBirlesik = outputMetinleri.join("");
  if (outputBirlesik.trim()) return outputBirlesik;

  return typeof veri.output_text === "string" ? veri.output_text : "";
}

function googleSearchCallSorgulariniSay(bloklar: unknown[]): { bulundu: boolean; sayi: number } {
  let bulundu = false;
  let sayi = 0;
  for (const blok of bloklar) {
    if (!blok || typeof blok !== "object" || (blok as Record<string, unknown>).type !== "google_search_call") continue;
    bulundu = true;
    const args = (blok as Record<string, unknown>).arguments;
    const arg = args && typeof args === "object" && !Array.isArray(args) ? (args as Record<string, unknown>) : null;
    sayi += Array.isArray(arg?.queries)
      ? arg.queries.filter((q) => typeof q === "string" && q.trim().length > 0).length
      : 1;
  }
  return { bulundu, sayi };
}

function googleInteractionAramaSorguSayisi(veri: Record<string, unknown> | null): number {
  if (!veri) return 0;
  const hamUsage = veri.usage;
  if (hamUsage && typeof hamUsage === "object" && !Array.isArray(hamUsage)) {
    const groundingList = (hamUsage as { grounding_tool_count?: unknown }).grounding_tool_count;
    if (Array.isArray(groundingList)) {
      let toplam = 0;
      let bulundu = false;
      for (const oge of groundingList) {
        if (!oge || typeof oge !== "object") continue;
        const kayit = oge as { type?: unknown; count?: unknown };
        if (kayit.type === "google_search" && typeof kayit.count === "number" && Number.isFinite(kayit.count)) {
          bulundu = true;
          toplam += Math.max(0, Math.trunc(kayit.count));
        }
      }
      if (bulundu) return toplam;
    }
  }
  const stepSonuc = googleSearchCallSorgulariniSay(Array.isArray(veri.steps) ? veri.steps : []);
  if (stepSonuc.bulundu) return stepSonuc.sayi;
  const outSonuc = googleSearchCallSorgulariniSay(Array.isArray(veri.outputs) ? veri.outputs : []);
  return outSonuc.bulundu ? outSonuc.sayi : googleSearchCallSorgulariniSay(interactionBloklariniTopla(veri)).sayi;
}

function urlContextAdresleriniEkle(kayit: Record<string, unknown>, hedef: Set<string>, sonuclariDahilEt: boolean): void {
  if (kayit.type === "url_context_call") {
    const args = kayit.arguments;
    const arg = args && typeof args === "object" && !Array.isArray(args) ? (args as Record<string, unknown>) : null;
    if (Array.isArray(arg?.urls)) {
      for (const u of arg.urls) if (typeof u === "string" && u.trim()) hedef.add(u.trim());
    }
    return;
  }
  if ((kayit.type === "url_context_result" || (sonuclariDahilEt && kayit.type === "google_search_result")) && Array.isArray(kayit.result)) {
    for (const r of kayit.result) {
      if (!r || typeof r !== "object") continue;
      const url = (r as { url?: unknown; uri?: unknown }).url ?? (r as { uri?: unknown }).uri;
      if (typeof url === "string" && url.trim()) hedef.add(url.trim());
    }
  }
}

export function googleInteractionCanliIzlemeCikar(veri: Record<string, unknown> | null): GoogleFaturaCanliIzleme {
  if (!veri) return { dusunmeAdimiSayisi: 0, aramaSorguSayisi: 0, incelenenSayfaSayisi: 0 };
  let dusunmeAdimiSayisi = 0;
  const incelenenAdresler = new Set<string>();
  for (const kayit of interactionBloklariniTopla(veri)) {
    if (kayit.type === "thought") {
      dusunmeAdimiSayisi += 1;
    } else {
      urlContextAdresleriniEkle(kayit, incelenenAdresler, true);
    }
  }
  if (dusunmeAdimiSayisi === 0) {
    const usage = veri.usage && typeof veri.usage === "object" && !Array.isArray(veri.usage) ? (veri.usage as Record<string, unknown>) : null;
    if (guvenliTokenSayisi(usage?.total_thought_tokens ?? usage?.thought_tokens) > 0) dusunmeAdimiSayisi = 1;
  }
  return { dusunmeAdimiSayisi, aramaSorguSayisi: googleInteractionAramaSorguSayisi(veri), incelenenSayfaSayisi: incelenenAdresler.size };
}

function googleInteractionUrlContextSayisi(veri: Record<string, unknown> | null): number {
  if (!veri) return 0;
  const urlSeti = new Set<string>();
  for (const kayit of interactionBloklariniTopla(veri)) urlContextAdresleriniEkle(kayit, urlSeti, false);
  const meta = veri.urlContextMetadata && typeof veri.urlContextMetadata === "object" && !Array.isArray(veri.urlContextMetadata)
    ? (veri.urlContextMetadata as { urlMetadata?: unknown })
    : null;
  if (Array.isArray(meta?.urlMetadata)) {
    for (const m of meta.urlMetadata) {
      const u = m && typeof m === "object" ? (m as { retrievedUrl?: unknown }).retrievedUrl : null;
      if (typeof u === "string" && u.trim()) urlSeti.add(u.trim());
    }
  }
  return urlSeti.size;
}

function googleInteractionUrlContextAdimSayisi(veri: Record<string, unknown> | null): number {
  if (!veri) return 0;
  const bloklar = interactionBloklariniTopla(veri);
  const cagriSayisi = bloklar.filter((kayit) => kayit.type === "url_context_call").length;
  return cagriSayisi > 0 ? cagriSayisi : bloklar.filter((kayit) => kayit.type === "url_context_result").length;
}

const GEMINI_TOKEN_TARIFELERI: ReadonlyArray<readonly [string, number, number, number]> = [
  ["gemini-4-carbon", 4.0, 0.2, 20.0],
  ["gemini-4-argon", 4.0, 0.2, 20.0],
  ["gemini-4-hydrogen", 1.5, 0.075, 7.5],
  ["gemini-4", 1.5, 0.075, 7.5],
  ["gemini-3.5-flash-lite", 0.3, 0.03, 2.5],
  ["gemini-3.1-flash-lite", 0.25, 0.025, 1.5],
  ["gemini-3-flash-lite", 0.25, 0.025, 1.5],
  ["gemini-3.8-flash", 0.75, 0.0375, 3.75],
  ["gemini-3.7-flash", 0.75, 0.0375, 3.75],
  ["gemini-3.6-flash", 0.75, 0.0375, 3.75],
  ["gemini-3.5-flash", 1.5, 0.15, 9.0],
  ["gemini-3.1-pro", 2.0, 0.2, 12.0],
  ["gemini-3-pro", 2.0, 0.2, 12.0],
  ["gemini-3", 0.5, 0.05, 3.0],
];

export function geminiTahminiTokenMaliyeti(
  model: string,
  tokenlar: { faturalananGirdiToken: number; onbellekGirdiToken: number; ciktiToken: number; akilToken: number; toplamToken: number },
): number | null {
  const temiz = model.trim().toLowerCase().replace(/^models\//, "");
  const tarife = temiz ? GEMINI_TOKEN_TARIFELERI.find(([onek]) => temiz.startsWith(onek)) : undefined;
  if (!tarife || tokenlar.toplamToken <= 0) return null;
  const toplamGirdi = Math.max(0, tokenlar.faturalananGirdiToken);
  const etkinOnbellek = Math.min(Math.max(0, tokenlar.onbellekGirdiToken), toplamGirdi);
  const standartGirdi = Math.max(0, toplamGirdi - etkinOnbellek);
  const ham =
    (standartGirdi * tarife[1] +
      etkinOnbellek * tarife[2] +
      (Math.max(0, tokenlar.ciktiToken) + Math.max(0, tokenlar.akilToken)) * tarife[3]) /
    1_000_000;
  return Number(ham.toFixed(6));
}

function googleInteractionKullaniminiCoz(veri: Record<string, unknown> | null): GoogleFaturaKullanim {
  const aramaSorguSayisi = googleInteractionAramaSorguSayisi(veri);
  const aramaAsimMaliyetiUsd = Number((aramaSorguSayisi * GOOGLE_ARAMA_SORGU_BIRIM_USD).toFixed(6));
  const usage = veri?.usage && typeof veri.usage === "object" && !Array.isArray(veri.usage) ? (veri.usage as Record<string, unknown>) : null;
  const meta = veri?.usageMetadata && typeof veri.usageMetadata === "object" && !Array.isArray(veri.usageMetadata) ? (veri.usageMetadata as Record<string, unknown>) : null;

  const girdiToken = usage ? guvenliTokenSayisi(usage.total_input_tokens ?? usage.input_tokens) : guvenliTokenSayisi(meta?.promptTokenCount);
  const onbellekGirdiToken = usage ? guvenliTokenSayisi(usage.total_cached_tokens ?? usage.cached_tokens) : guvenliTokenSayisi(meta?.cachedContentTokenCount);
  const ciktiToken = usage ? guvenliTokenSayisi(usage.total_output_tokens ?? usage.output_tokens) : guvenliTokenSayisi(meta?.candidatesTokenCount);
  const akilToken = usage ? guvenliTokenSayisi(usage.total_thought_tokens ?? usage.thought_tokens) : guvenliTokenSayisi(meta?.thoughtsTokenCount);
  const aracGirdiToken = usage ? guvenliTokenSayisi(usage.total_tool_use_tokens ?? usage.tool_use_tokens) : guvenliTokenSayisi(meta?.toolUsePromptTokenCount);
  const faturalananGirdiToken = usage ? girdiToken : girdiToken + aracGirdiToken;
  const hamToplam = usage ? guvenliTokenSayisi(usage.total_tokens) : guvenliTokenSayisi(meta?.totalTokenCount);
  const toplamToken = hamToplam > 0 ? hamToplam : faturalananGirdiToken + ciktiToken + akilToken;
  const model = metinVeyaNull(veri?.model) ?? metinVeyaNull(veri?.modelVersion) ?? geminiFaturaModeli();
  const tokenMaliyetiUsd = geminiTahminiTokenMaliyeti(model, { faturalananGirdiToken, onbellekGirdiToken, ciktiToken, akilToken, toplamToken });

  return {
    saglayici: "gemini", model,
    generationId: metinVeyaNull(veri?.id) ?? metinVeyaNull(veri?.responseId),
    maliyet: tokenMaliyetiUsd, tokenMaliyetiUsd, gercekMaliyet: null,
    girdiToken, onbellekGirdiToken, ciktiToken, akilToken, aracGirdiToken, toplamToken,
    aramaSorguSayisi,
    urlContextSayisi: googleInteractionUrlContextAdimSayisi(veri),
    aramaUcretsizKota: GOOGLE_ARAMA_AYLIK_UCRETSIZ_KOTA,
    aramaAsimMaliyetiUsd,
  };
}

export function googleFaturaKullanimBirlestir(onceki: GoogleFaturaKullanim, yeni: GoogleFaturaKullanim): GoogleFaturaKullanim {
  const aramaSorguSayisi = onceki.aramaSorguSayisi + yeni.aramaSorguSayisi;
  const tokenMaliyetiUsd =
    onceki.tokenMaliyetiUsd !== null || yeni.tokenMaliyetiUsd !== null
      ? Number(((onceki.tokenMaliyetiUsd ?? 0) + (yeni.tokenMaliyetiUsd ?? 0)).toFixed(6))
      : null;
  return {
    saglayici: "gemini",
    model: yeni.model || onceki.model,
    generationId: yeni.generationId ?? onceki.generationId,
    maliyet: tokenMaliyetiUsd, tokenMaliyetiUsd, gercekMaliyet: null,
    girdiToken: onceki.girdiToken + yeni.girdiToken,
    onbellekGirdiToken: onceki.onbellekGirdiToken + yeni.onbellekGirdiToken,
    ciktiToken: onceki.ciktiToken + yeni.ciktiToken,
    akilToken: onceki.akilToken + yeni.akilToken,
    aracGirdiToken: onceki.aracGirdiToken + yeni.aracGirdiToken,
    toplamToken: onceki.toplamToken + yeni.toplamToken,
    aramaSorguSayisi,
    urlContextSayisi: (onceki.urlContextSayisi ?? 0) + (yeni.urlContextSayisi ?? 0),
    aramaUcretsizKota: GOOGLE_ARAMA_AYLIK_UCRETSIZ_KOTA,
    aramaAsimMaliyetiUsd: Number((aramaSorguSayisi * GOOGLE_ARAMA_SORGU_BIRIM_USD).toFixed(6)),
  };
}

export type GoogleInteractionDurum =
  | { durum: "in_progress"; izleme: GoogleFaturaCanliIzleme }
  | { durum: "requires_continuation"; continuationToken: string; araMetin: string; kullanim: GoogleFaturaKullanim; izleme: GoogleFaturaCanliIzleme }
  | { durum: "failed"; hata: string; izleme?: GoogleFaturaCanliIzleme }
  | { durum: "completed"; metin: string; kartlar: GoogleFaturaUrunKarti[]; kullanim: GoogleFaturaKullanim; malBedeli: number | null; kdvTutari: number | null; belgeToplami: number | null; urlContextSayfaSayisi: number };

const ZAMAN_ASIMI_HATA_ADLARI = new Set([
  "TimeoutError", "AbortError", "RequestTimeoutError", "RequestAbortedError",
  "APIConnectionTimeoutError", "APIUserAbortError", "ContinuationTimeoutError",
]);

const BASARISIZ_INTERACTION_DURUMLARI = new Set(["failed", "cancelled", "incomplete", "budget_exceeded", "requires_action"]);

function googleInteractionsIstemcisiOlustur(anahtar: string, fetcher?: typeof fetch): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: anahtar,
    apiVersion: "v1",
    httpOptions: { headers: { "Api-Revision": GEMINI_INTERACTIONS_REVIZYON }, ...(fetcher ? { fetch: fetcher } : {}) },
  });
}

function googleInteractionHatasiniFirlat(hata: unknown, etiket: string): never {
  let mevcut: unknown = hata;
  for (let i = 0; i < 4 && mevcut && typeof mevcut === "object"; i += 1) {
    const ad = (mevcut as { name?: unknown }).name;
    if (typeof ad === "string" && ZAMAN_ASIMI_HATA_ADLARI.has(ad)) throw new Error("OKUYUCU_ZAMAN_ASIMI");
    mevcut = (mevcut as { cause?: unknown }).cause;
  }
  const kayit = hata && typeof hata === "object" ? (hata as { status?: unknown; statusCode?: unknown }) : null;
  const status = typeof kayit?.status === "number" ? kayit.status : typeof kayit?.statusCode === "number" ? kayit.statusCode : undefined;
  const temizHata = maskeliHataMesaji(hata);
  console.warn(`[faturaPriz] Gemini interaction ${etiket} hatasi:`, { status, body: temizHata });
  throw new Error("OKUYUCU_CEVAP_VERMEDI", { cause: temizHata });
}

function dataUrlToInteractionPart(url: string): Interactions.ImageContent | Interactions.DocumentContent {
  const eslesme = /^data:([^;,]+)(?:;[^,]*)?;base64,([\s\S]+)$/.exec(url);
  if (eslesme) {
    const mime = eslesme[1].trim().toLowerCase();
    return mime === "application/pdf" ? { type: "document", data: eslesme[2], mime_type: mime } : { type: "image", data: eslesme[2], mime_type: mime };
  }
  return /\.pdf(?:\?.*)?$/i.test(url) ? { type: "document", uri: url, mime_type: "application/pdf" } : { type: "image", uri: url };
}

async function interactionOlusturVeIdAl(
  govde: Interactions.CreateModelInteractionParamsNonStreaming,
  etiket: string,
  fetcher?: typeof fetch,
): Promise<{ id: string; status: string }> {
  const anahtar = faturaPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");
  const istemci = googleInteractionsIstemcisiOlustur(anahtar, fetcher);
  let veri: Record<string, unknown> | null = null;
  try {
    const yanit = await istemci.interactions.create(govde, { timeout_ms: faturaPrizZamanSiniri() });
    veri = yanit && typeof yanit === "object" ? (yanit as unknown as Record<string, unknown>) : null;
  } catch (hata) {
    googleInteractionHatasiniFirlat(hata, etiket);
  }
  const id = metinVeyaNull(veri?.id);
  if (!id) throw new Error("OKUYUCU_CEVAP_VERMEDI");
  return { id, status: metinVeyaNull(veri?.status) ?? "in_progress" };
}

export async function googleFaturaInteractionBaslat(
  fotograflar: string | string[],
  fetcher?: typeof fetch,
): Promise<{ interactionId: string; status: string }> {
  const liste = (Array.isArray(fotograflar) ? fotograflar : [fotograflar]).map((d) => (typeof d === "string" ? d.trim() : "")).filter(Boolean);
  if (!liste.length) throw new Error("FOTOGRAFTA_YAZI_YOK");
  const { id, status } = await interactionOlusturVeIdAl(
    {
      model: geminiFaturaModeli(),
      background: true,
      store: true,
      system_instruction: googleFaturaUrunKartiIstemi(),
      input: [{ type: "text", text: GOOGLE_FATURA_GIRIS_METNI }, ...liste.map(dataUrlToInteractionPart)],
      tools: [{ type: "google_search" }, { type: "url_context" }],
      generation_config: { max_output_tokens: 262144 },
      response_format: { type: "text", mime_type: "application/json", schema: GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI },
    },
    "baslatma",
    fetcher,
  );
  return { interactionId: id, status };
}

export async function googleFaturaContinuationDevamBaslat(
  previousInteractionId: string,
  continuationToken: string,
  fetcher?: typeof fetch,
): Promise<{ id: string; status: string }> {
  const temizOncekiId = typeof previousInteractionId === "string" ? previousInteractionId.trim() : "";
  const temizToken = typeof continuationToken === "string" ? continuationToken.trim() : "";
  if (!temizOncekiId || !temizToken) throw new Error("OKUYUCU_EKSIK_CEVAP");
  return interactionOlusturVeIdAl(
    {
      model: geminiFaturaModeli(),
      background: true,
      store: true,
      previous_interaction_id: temizOncekiId,
      continuation_token: temizToken,
      generation_config: { max_output_tokens: 262144 },
    },
    "devam",
    fetcher,
  );
}

export async function googleFaturaInteractionDurumOku(interactionId: string, fetcher?: typeof fetch): Promise<GoogleInteractionDurum> {
  const temizId = typeof interactionId === "string" ? interactionId.trim() : "";
  if (!temizId) return { durum: "failed", hata: "OKUYUCU_ISLEMI_TAMAMLANMADI" };
  const anahtar = faturaPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");
  const istemci = googleInteractionsIstemcisiOlustur(anahtar, fetcher);
  let veri: Record<string, unknown> | null = null;
  try {
    const yanit = await istemci.interactions.get(temizId, undefined, { timeout_ms: faturaPrizZamanSiniri() });
    veri = yanit && typeof yanit === "object" ? (yanit as unknown as Record<string, unknown>) : null;
  } catch (hata) {
    googleInteractionHatasiniFirlat(hata, "durum");
  }
  if (!veri) return { durum: "failed", hata: "OKUYUCU_EKSIK_CEVAP" };

  const status = metinVeyaNull(veri.status);
  if (status === "in_progress" || status === "queued" || status === "idle") {
    return { durum: "in_progress", izleme: googleInteractionCanliIzlemeCikar(veri) };
  }
  if (status === "requires_continuation") {
    const continuationToken = metinVeyaNull(veri.continuation_token);
    if (!continuationToken) {
      return { durum: "failed", hata: "OKUYUCU_EKSIK_CEVAP", izleme: googleInteractionCanliIzlemeCikar(veri) };
    }
    return {
      durum: "requires_continuation",
      continuationToken,
      araMetin: googleInteractionMetniniCikar(veri),
      kullanim: googleInteractionKullaniminiCoz(veri),
      izleme: googleInteractionCanliIzlemeCikar(veri),
    };
  }
  if (status && BASARISIZ_INTERACTION_DURUMLARI.has(status)) return { durum: "failed", hata: "OKUYUCU_ISLEMI_TAMAMLANMADI" };
  if (status !== "completed") return { durum: "failed", hata: "OKUYUCU_EKSIK_CEVAP" };

  const metin = googleInteractionMetniniCikar(veri);
  const cozulmus = googleFaturaYanitiniAyristir(metin);
  return {
    durum: "completed", metin, kartlar: cozulmus.kartlar, kullanim: googleInteractionKullaniminiCoz(veri),
    malBedeli: cozulmus.malBedeli, kdvTutari: cozulmus.kdvTutari, belgeToplami: cozulmus.belgeToplami,
    urlContextSayfaSayisi: googleInteractionUrlContextSayisi(veri),
  };
}

export async function googleFaturaInteractionSil(interactionId: string, fetcher?: typeof fetch): Promise<boolean> {
  const temizId = typeof interactionId === "string" ? interactionId.trim() : "";
  const anahtar = geminiPrizAnahtari();
  if (!temizId || !anahtar) return false;
  try {
    const istemci = googleInteractionsIstemcisiOlustur(anahtar, fetcher);
    await istemci.interactions.delete(temizId, undefined, { timeout_ms: GEMINI_INTERACTION_SILME_ZAMAN_ASIMI_MS, retries: { strategy: "none" } });
    return true;
  } catch (hata) {
    console.warn("[faturaPriz] Gemini interaction silinemedi:", maskeliHataMesaji(hata));
    return false;
  }
}
const ADIM1_ALANLARI = ["row_id", "title", "brand", "model", "barcode", "variant", "size", "quantity", "unit", "unit_price", "category", "short_description", "official_domain", "reason"] as const;
const TAM_URUN_SEMASI = GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI.properties.items.items.properties;

export const GOOGLE_FATURA_ADIM1_JSON_SEMASI = {
  type: "object",
  additionalProperties: false,
  required: ["subtotal_amount", "vat_amount", "total_amount", "manufacturers", "items"],
  properties: {
    subtotal_amount: GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI.properties.subtotal_amount,
    vat_amount: GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI.properties.vat_amount,
    total_amount: GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI.properties.total_amount,
    manufacturers: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["brand", "official_domain"],
        properties: {
          brand: { type: "string" },
          official_domain: { type: ["string", "null"], description: "Markanın resmî üretici veya tek-marka resmî mağaza alan adı (www. olmadan); bulunamadıysa null." },
        },
      },
    },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [...ADIM1_ALANLARI],
        properties: Object.fromEntries(ADIM1_ALANLARI.map((k) => [k, TAM_URUN_SEMASI[k]])),
      },
    },
  },
} as const;

export interface GoogleFaturaAdim1Satir {
  row_id: string; title: string; brand: string | null; model: string | null; barcode: string | null;
  variant: string | null; size: string | null; quantity: number | null; unit: string | null;
  unit_price: number | null; category: string | null; short_description: string | null; official_domain: string | null; reason?: string | null;
}

export interface GoogleFaturaAdim1Sonuc {
  adim1BicimiMi: boolean;
  satirlar: GoogleFaturaAdim1Satir[];
  markalar: Array<{ brand: string; official_domain: string | null }>;
  malBedeli: number | null; kdvTutari: number | null; belgeToplami: number | null;
}

const GOOGLE_FATURA_ADIM1_ISTEMI = [
  "Fatura veya irsaliye görsellerindeki ve PDF belgesindeki tüm satılabilir ürün kalemlerini ilk satırdan son satıra eksiksiz çıkar (row_id: \"1\"..\"N\").",
  "Çok markalı faturalarda hiçbir markayı ve sonraki satırları atlama; satırda açık marka basılı değilse fatura başlığındaki üretici unvanı veya stok/model kodlarının işaret ettiği ortak markayı ilgili satırların brand alanına yaz.",
  "Faturadaki her marka için yalnız 1 google_search ile resmî üretici web sitesini veya markanın kendi resmî tek-marka online mağaza alan adını (official_domain, www. olmadan) bul; çok markalı pazaryerlerini yazma, doğrulanamazsa null bırak.",
  "Faturadaki sektörel kısaltmaları, renk/beden/ölçü kodlarını ve stok kodlarını çözümleyerek tüketici dostu tam Türkçe ürün adını (title), varyantını (variant), ölçüsünü (size), kategorisini (category) ve açıklamasını (short_description) üretici reklam sloganlarını birebir kopyalamadan yalnızca ürünün nesnel özelliklerini (materyal, ölçü, kullanım tipi) sade Türkçeyle oluştur.",
  "Kural 32 (Ticari Sır Kalkanı): Yalnızca ürün adı, ürün kodu, barkod, miktar (quantity) ve birim alış fiyatı (unit_price) çıkarılır; tedarikçi/toptancı unvanı, VKN/TCKN, IBAN, adres, cari kodu, ETTN, fatura numarası, seri, tarih/saat, irsaliye, özel iskonto ve vade/dipnot gibi ticari sırlar asla çıkarılmaz ve hiçbir metin alanına yazılmaz. KDV hariç ara toplamı subtotal_amount, KDV tutarını vat_amount ve genel toplamı total_amount alanına yaz (yazmıyorsa null); alış fiyatını title veya short_description içine yazma.",
  "Site haritası bu adımda henüz indirilmediğinden ürün fotoğrafı hakkında tahmin yürütme: satır için doğrulanmış official_domain bulunduysa reason alanını boş metin bırak; yalnız official_domain doğrulanamadıysa veya faturada üretici marka/model bilgisi yoksa bu adımda gerçekten gözlemlenen doğrulanmış sebebi sade Türkçeyle yaz (ör. Üretici firmanın doğrulanmış resmî web sitesi bulunamadı veya Fatura satırında üretici marka bilgisi yer almıyor); fiyat, iskonto, toptancı unvanı, VKN veya teknik terim asla yazma.",
].join("\n");

type InteractionGirdi = Parameters<typeof interactionOlusturVeIdAl>[0];
async function yeniArkaPlanInteractionBaslat(
  etiket: string,
  system_instruction: string,
  input: InteractionGirdi["input"],
  schema: Record<string, unknown>,
  tools?: InteractionGirdi["tools"],
  fetcher?: typeof fetch,
): Promise<{ interactionId: string; status: string }> {
  const { id, status } = await interactionOlusturVeIdAl(
    {
      model: geminiFaturaModeli(), background: true, store: true, system_instruction, input,
      ...(tools ? { tools } : {}), generation_config: { max_output_tokens: 262144 },
      response_format: { type: "text", mime_type: "application/json", schema },
    },
    etiket, fetcher,
  );
  return { interactionId: id, status };
}

export async function googleFaturaAdim1InteractionBaslat(fotograflar: string | string[], fetcher?: typeof fetch) {
  const liste = (Array.isArray(fotograflar) ? fotograflar : [fotograflar]).map((d) => (typeof d === "string" ? d.trim() : "")).filter(Boolean);
  if (!liste.length) throw new Error("FOTOGRAFTA_YAZI_YOK");
  return yeniArkaPlanInteractionBaslat(
    "adim1-baslatma", GOOGLE_FATURA_ADIM1_ISTEMI,
    [{ type: "text", text: GOOGLE_FATURA_GIRIS_METNI }, ...liste.map(dataUrlToInteractionPart)],
    GOOGLE_FATURA_ADIM1_JSON_SEMASI, [{ type: "google_search" }], fetcher,
  );
}

export function googleFaturaAdim1YanitiniAyristir(hamMetin: string): GoogleFaturaAdim1Sonuc {
  const cozulen = jsonNesnesiniCoz(hamMetin);
  const adim1BicimiMi = Array.isArray(cozulen?.manufacturers);
  const hamItems = Array.isArray(cozulen?.items) ? cozulen.items : [];
  const markaAlanHaritasi = new Map<string, string>();
  const markalar = (adim1BicimiMi ? (cozulen?.manufacturers as unknown[]) : []).flatMap((m) => {
    if (!m || typeof m !== "object" || Array.isArray(m)) return [];
    const kayit = m as Record<string, unknown>;
    const brand = temizMetinVeyaNull(kayit.brand);
    if (!brand) return [];
    const domain = alanAdiCikar(kayit.official_domain) || null;
    if (domain) markaAlanHaritasi.set(brand.toLocaleLowerCase("tr-TR"), domain);
    return [{ brand, official_domain: domain }];
  });
  const satirlar: GoogleFaturaAdim1Satir[] = [];
  hamItems.forEach((hamItem, sira) => {
    if (!hamItem || typeof hamItem !== "object" || Array.isArray(hamItem)) return;
    const temiz = kural32NesneTemizle(hamItem as Record<string, unknown>);
    const temel = temelSatirAyristir(temiz, sira);
    if (!temel) return;
    const brandKey = temel.brand ? temel.brand.toLocaleLowerCase("tr-TR") : "";
    const satirAlani = alanAdiCikar(temiz.official_domain) || (brandKey ? markaAlanHaritasi.get(brandKey) ?? null : null);
    if (brandKey && satirAlani && !markaAlanHaritasi.has(brandKey)) markaAlanHaritasi.set(brandKey, satirAlani);
    satirlar.push({ ...temel, official_domain: satirAlani });
  });
  return {
    adim1BicimiMi, satirlar, markalar,
    malBedeli: tutarVeyaNull(cozulen?.subtotal_amount), kdvTutari: tutarVeyaNull(cozulen?.vat_amount), belgeToplami: tutarVeyaNull(cozulen?.total_amount),
  };
}

export const GOOGLE_FATURA_HARITA_ESLESTIRME_SEMASI = {
  type: "object", additionalProperties: false, required: ["matches", "unmatched"],
  properties: {
    matches: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["row_id", "sira_no"],
        properties: { row_id: { type: "string" }, sira_no: { type: "number" } },
      },
    },
    unmatched: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["row_id", "reason"],
        properties: { row_id: { type: "string" }, reason: { type: "string" } },
      },
    },
  },
} as const;

const GOOGLE_FATURA_HARITA_ISTEMI = [
  "Verilen fatura satırlarını üreticinin resmî site haritasından çekilen 'sira_no | urun_adresi | fotograf_adresi' listesiyle eşleştir.",
  "Her fatura satırı için yalnızca aynı markaya/alan adına ait doğru ürünün sira_no numarasını yaz; aynı ürünün farklı beden/ölçü satırları aynı sira_no değerini alabilir.",
  "Listede kesin karşılığı olmayan satırları matches dizisine ekleme; her birini unmatched dizisine row_id ve sade esnaf Türkçesiyle gerçek eşleşmeme nedenini (reason) yazarak ekle (ör. üretici site haritasındaki fotoğraflı ürünler arasında bu model kodu veya ürün adı yer almıyor). Teknik terim ve ticari sır yazma.",
].join("\n");

function satirKimlikOzeti(s: GoogleFaturaAdim1Satir) {
  return { row_id: s.row_id, brand: s.brand, official_domain: s.official_domain, title: s.title, model: s.model, barcode: s.barcode, variant: s.variant, size: s.size };
}

export async function googleFaturaHaritaEslestirmeBaslat(satirlar: ReadonlyArray<GoogleFaturaAdim1Satir>, haritaMetni: string, fetcher?: typeof fetch) {
  const giris = `FATURA_SATIRLARI:\n${JSON.stringify(satirlar.map(satirKimlikOzeti))}\n\nSITE_HARITASI (sira_no | urun_adresi | fotograf_adresi):\n${haritaMetni}`;
  return yeniArkaPlanInteractionBaslat("harita-eslestirme", GOOGLE_FATURA_HARITA_ISTEMI, [{ type: "text", text: giris }], GOOGLE_FATURA_HARITA_ESLESTIRME_SEMASI, undefined, fetcher);
}

export function googleFaturaHaritaEslestirmeAyristir(hamMetin: string): Array<{ row_id: string; sira_no: number }> {
  const hamMatches = Array.isArray(jsonNesnesiniCoz(hamMetin)?.matches) ? (jsonNesnesiniCoz(hamMetin)?.matches as unknown[]) : [];
  const sonuc: Array<{ row_id: string; sira_no: number }> = [];
  for (const kayit of hamMatches) {
    if (!kayit || typeof kayit !== "object" || Array.isArray(kayit)) continue;
    const nesne = kayit as Record<string, unknown>;
    const rowId = metinVeyaNull(nesne.row_id);
    const siraNo = typeof nesne.sira_no === "number" && Number.isFinite(nesne.sira_no) ? Math.trunc(nesne.sira_no) : NaN;
    if (rowId && Number.isFinite(siraNo) && siraNo > 0) sonuc.push({ row_id: rowId, sira_no: siraNo });
  }
  return sonuc;
}

export function googleFaturaHaritaEslestirmeDetayliAyristir(hamMetin: string): { matches: Array<{ row_id: string; sira_no: number }>; unmatched: Array<{ row_id: string; reason: string }> } {
  const hamUnmatched = jsonNesnesiniCoz(hamMetin)?.unmatched;
  const unmatched = (Array.isArray(hamUnmatched) ? hamUnmatched : []).flatMap((kayit) => {
    const nesne = kayit && typeof kayit === "object" && !Array.isArray(kayit) ? (kayit as Record<string, unknown>) : {};
    const rowId = metinVeyaNull(nesne.row_id);
    const reason = temizMetinVeyaNull(nesne.reason)?.slice(0, 280) ?? "";
    return rowId && reason ? [{ row_id: rowId, reason }] : [];
  });
  return { matches: googleFaturaHaritaEslestirmeAyristir(hamMetin), unmatched };
}

export async function googleFaturaYedekAramaBaslat(eksikSatirlar: ReadonlyArray<GoogleFaturaAdim1Satir>, fetcher?: typeof fetch) {
  const guvenliGirdi = eksikSatirlar.map((s) => ({ ...satirKimlikOzeti(s), category: s.category }));
  return yeniArkaPlanInteractionBaslat(
    "yedek-arama", googleFaturaUrunKartiIstemi(),
    [{ type: "text", text: `Aşağıdaki ürün satırları için resmî ürün sayfasını ve ürün fotoğraflarını doğrula, row_id değerlerini koruyarak JSON şemasına uygun döndür:\n${JSON.stringify({ items: guvenliGirdi })}` }],
    GOOGLE_FATURA_URUN_KARTI_JSON_SEMASI, [{ type: "google_search" }, { type: "url_context" }], fetcher,
  );
}

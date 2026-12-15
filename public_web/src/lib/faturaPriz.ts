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
import {
  GEMINI_INTERACTIONS_REVIZYON,
  faturaPrizAnahtari,
  faturaPrizZamanSiniri,
  geminiFaturaModeli,
  geminiFaturaOnizlemeModeli,
  geminiInteractionsAdresi,
  geminiPrizAktifMi,
  geminiPrizAnahtari,
} from "@/lib/faturaPrizAyarlari";

export {
  GEMINI_INTERACTIONS_REVIZYON,
  faturaPrizAnahtari,
  faturaPrizZamanSiniri,
  geminiFaturaModeli,
  geminiFaturaOnizlemeModeli,
  geminiInteractionsAdresi,
  geminiPrizAktifMi,
  geminiPrizAnahtari,
};

export const GOOGLE_ARAMA_SORGU_BIRIM_USD = 0.014;
export const GOOGLE_ARAMA_AYLIK_UCRETSIZ_KOTA = 5_000;
const GEMINI_INTERACTION_SILME_ZAMAN_ASIMI_MS = 10_000;
const URUN_GORSELI_KARAR_ZAMAN_ASIMI_MS = 12_000;
const FATURA_HIZLI_ONIZLEME_ZAMAN_ASIMI_MS = 10_000;
const FATURA_CANLI_AKIS_ZAMAN_SINIRI_MS = 240_000;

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
  fileSearchSayisi: number;
  urlContextSayisi: number;
  aramaUcretsizKota: number;
  aramaAsimMaliyetiUsd: number;
}

export const GOOGLE_FATURA_URUN_KARTI_SEMASI = {
  type: "object",
  additionalProperties: false,
  required: ["subtotal_amount", "vat_amount", "total_amount", "items"],
  properties: {
    subtotal_amount: {
      type: ["number", "null"],
      description:
        "Belgede basılı KDV hariç mal/hizmet ara toplamı (mal bedeli); belgede açıkça yazmıyorsa null.",
    },
    vat_amount: {
      type: ["number", "null"],
      description: "Belgede basılı toplam KDV tutarı; belgede açıkça yazmıyorsa null.",
    },
    total_amount: {
      type: ["number", "null"],
      description: "Belgede basılı KDV dahil ödenecek genel toplam; belgede açıkça yazmıyorsa null.",
    },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "row_id",
          "title",
          "brand",
          "model",
          "barcode",
          "variant",
          "size",
          "quantity",
          "unit",
          "unit_price",
          "category",
          "short_description",
          "official_domain",
          "official_product_url",
          "selected_image_url",
          "image_urls",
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
          official_domain: {
            type: ["string", "null"],
            description:
              "Ürünün doğrulandığı resmî üretici alan adı veya markanın kendi resmî tek-marka online mağaza alan adı (www. olmadan, ör. alize.gen.tr); doğrulanamadıysa null.",
          },
          official_product_url: {
            type: ["string", "null"],
            description:
              "Doğrulanan resmî tekil ürün detay sayfasının veya ürünün/rengin yer aldığı resmî seri/katalog alt sayfasının tam https:// adresi. Kök ana sayfa (https://firma.com/), blog, çok markalı rakip dükkân veya pazaryeri adresi yazılmaz; doğrulanamazsa null döndür.",
          },
          selected_image_url: {
            type: ["string", "null"],
            description:
              "Doğrulanan resmî üretici/marka sayfasındaki birincil orijinal ürün fotoğrafının tam https:// URL'si (resmî sayfadaki URL'ye hiç müdahale edilmez, // ile başlayanlar https:// olarak tamamlanır; logo, favicon, banner, ikon, SVG/ICO ve başka ürün fotoğrafları yasak); gerçek ürün fotoğrafı yoksa null.",
          },
          image_urls: {
            type: "array",
            description:
              "Doğrulanan aynı resmî ürün sayfasındaki gerçek ürün fotoğraflarının tam https:// URL dizisi: sayfada 1 gerçek ürün fotoğrafı varsa o 1 fotoğrafı, 2 fotoğraf varsa 2 fotoğrafı, 3 veya daha fazla fotoğraf varsa en fazla 3 farklı ürün açısı fotoğrafını (1. ana fotoğraf + varsa 2. ve 3. farklı açı/galeri fotoğrafı) URL'sine hiç müdahale etmeden orijinal haliyle yaz. Tek fotoğrafı olan üründe 3 fotoğraf yok diye fotoğrafı asla atlama veya boş bırakma; logo, ikon ve başka ürün fotoğrafları hariç; gerçek ürün fotoğrafı hiç yoksa [].",
            items: { type: "string" },
          },
        },
      },
    },
  },
} as const;

const GOOGLE_FATURA_URUN_KARTI_ISTEMI = [
  "Fatura veya irsaliye görsellerindeki ve PDF belgesindeki tüm satılabilir ürün kalemlerini ilk satırdan son satıra eksiksiz çıkar (row_id: \"1\"..\"N\") ve Google Search, url_context ve varsa file_search araçlarıyla üretici ürün kartlarını tek seferde oluştur.",
  "Çok markalı faturalarda hiçbir markayı ve sonraki satırları atlama; satırda açık marka basılı değilse fatura başlığındaki üretici unvanı veya stok/model kodlarının işaret ettiği ortak markayı ilgili satırların brand alanına yaz.",
  "Arama Disiplini: Önce her marka için resmî üretici sitesini veya markanın kendi resmî tek-marka online satış mağazasını (official_domain) tek seferde tespit et; genel ürün listesi bulunduğunda o liste sayfasında tekil ürünün gerçek görseli yer almıyorsa, ürünün kendi resmî tekil detay sayfasını (veya markanın kendi tek-marka resmî satış mağazasındaki ürün sayfasını) google_search ve url_context ile doğrula. Aynı (brand, model, variant) ürünün farklı beden/ölçü (size) satırları için tekrar arama yapma, tek seferde doğruladığın resmî sayfa ve ürün fotoğraflarını tüm beden satırlarına uygula. Bulduğun seri/katalog/ürün sayfalarını ek arama yerine url_context ile oku; resmî izi bulunamayan yerel veya sitesiz ürünlerde en fazla 1 ek aramayla durup ilgili alanları null / [] bırak. file_search aracı etkinse önce resmî üretici katalog belgelerini file_search ile sorgula; ürün file_search ile doğrulanırsa gereksiz google_search çalıştırma. Aynı markanın farklı model kodlarını tek tek arama; önce official_domain tespit edip site:<official_domain> (\"KOD1\" OR \"KOD2\" OR \"KOD3\" OR \"KOD4\") biçiminde 3-5 kodluk birleşik sorguyla resmî ürün sayfalarını bul, sayfa detaylarını sorgu ücreti olmayan url_context ile oku.",
  "Faturadaki sektörel kısaltmaları, renk/beden/ölçü kodlarını ve toptan stok kodlarını çözümleyerek tüketici dostu tam Türkçe ürün adını (title), varyantını (variant), ölçüsünü (size), kategorisini (category) ve açıklamasını (short_description) oluştur.",
  "Kural 32 (Ticari Sır Kalkanı): Üretici/toptancı ve esnaf VKN/TCKN, IBAN, adres, cari kodu, ETTN, fatura numarası, seri, tarih/saat, irsaliye, özel iskonto ve vade/çek/dipnot gibi ticari sırları kesinlikle yok say ve hiçbir metin alanında yer verme. Ürünün birim alış fiyatını sayısal değerle unit_price alanına, KDV hariç ara toplamı subtotal_amount, KDV tutarını vat_amount ve genel toplamı total_amount alanına yaz (yazmıyorsa null); alış fiyatını title veya short_description içine yazma.",
  "Kural 1 (Yalnızca Resmî Üretici veya Tek-Marka Resmî Mağaza): official_domain, official_product_url, selected_image_url ve image_urls alanlarını yalnızca Google Search ve url_context ile doğruladığın resmî üretici sitesinden veya markanın kendi resmî tek-marka online mağazasından seç; resmî sayfanın kullandığı ürün fotoğrafı CDN URL'lerini (// ile başlayanları https:// yaparak) koru. Pazaryeri, çok markalı rakip dükkân, toptancı, blog veya fiyat karşılaştırma sitelerini kesinlikle reddet.",
  "Kural 2 (Resmî Ürün veya Resmî Seri/Katalog Alt Sayfası): Ürünün tekil detay sayfası varsa onu, üretici ürünleri renk/kod bazında tek bir resmî seri veya ürün grubu katalog alt sayfasında sunuyorsa o resmî seri/katalog alt sayfasını official_product_url alanına yaz. Kök ana sayfayı (https://firma.com/) veya doğrulanmamış tahmini URL'yi asla yazma; doğrulanamazsa null bırak.",
  "Kural 3 (Aynı Resmî Sayfadan 1–3 Orijinal Ürün Görseli): Doğrulanan aynı resmî ürün sayfasında 1 gerçek ürün fotoğrafı varsa o 1 fotoğrafı, 2 fotoğraf varsa 2 fotoğrafı, 3 veya daha fazla fotoğraf varsa en fazla 3 farklı ürün açısı fotoğrafını (1. ana fotoğraf + varsa 2. ve 3. farklı açı/galeri fotoğrafı) URL'sine hiç müdahale etmeden orijinal tam https:// adresiyle (// ile başlayanları https:// tamamlayarak) image_urls dizisine, 1. ana fotoğrafı selected_image_url alanına yaz. Ürünün resmi sayfasında yalnızca tek bir fotoğraf varsa o tek fotoğrafı mutlaka döndür; 3 fotoğraf yok diye tek fotoğrafı asla atlama veya boş bırakma. Logo, favicon, banner, ikon, SVG/ICO ve başka ürün fotoğraflarını seçme; sayfa üstündeki şirket veya fabrika logosunu (header/brand/logo alanındaki görselleri, dosya adı UUID biçiminde olsa bile) ve site başlık banner'ını image_urls içine alma; aynı sayfada yüksek çözünürlüklü orijinal ürün görseli (ör. 1080) varken image_180 gibi düşük çözünürlüklü küçük önizleme varyantını seçme, sayfadaki tam boy orijinal ürün görseli URL'sini yaz; faturadaki renk kodunun veya adının (ör. 750 SİYAH, Renk 111) kendi varyant fotoğrafı doğrulanan aynı resmî ürün sayfasında doğrudan seçilebiliyorsa öncelikle o rengin fotoğrafını seç; üretici renkleri tek bir resmî ürün veya seri sayfasında alt kartela halinde sunuyor ve o rengin ayrı fotoğraf URL'si doğrudan ayrıştırılamıyorsa fotoğrafı boş [] bırakmak yerine aynı doğrulanmış resmî ürün/seri sayfasındaki ana gerçek ürün fotoğrafını seç (başka modelin fotoğrafını veya logoyu asla seçme); sayfada gerçek ürün fotoğrafı hiç yoksa selected_image_url alanını null ve image_urls alanını [] döndür.",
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
        input: Array<
          | { type: "image"; data: string; mime_type: string }
          | { type: "text"; text: string }
        >;
        questions: { gercek_urun_gorseli: { type: "noul"; instructions: string } };
        api_version?: string;
      },
      options?: { timeout_ms?: number; fetch_options?: { signal?: AbortSignal } },
    ) => Promise<{ answers?: { gercek_urun_gorseli?: { type?: unknown; noul?: unknown } } }>;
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
  atlandi?: boolean;
}

export async function gercekUrunGorseliMiDogrula(
  girdi: UrunGorseliDogrulamaGirdisi,
): Promise<UrunGorseliKararSonucu> {
  const bayt = girdi.buffer ? Buffer.from(girdi.buffer) : Buffer.alloc(0);
  if (bayt.byteLength === 0) {
    console.warn("[faturaPriz] Ürün görseli kararı atlandı: görsel baytı boş");
    return { gecerli: true, atlandi: true };
  }
  let istemci = girdi.client;
  if (!istemci) {
    const anahtar = (girdi.apiKey ?? "").trim() || geminiPrizAnahtari();
    if (!anahtar) {
      console.warn("[faturaPriz] Ürün görseli kararı atlandı: Gemini anahtarı yok");
      return { gecerli: true, atlandi: true };
    }
    istemci = new GoogleGenAI({
      apiKey: anahtar,
      apiVersion: "v1beta",
    }) as UrunGorseliKararIstegi;
  }
  if (typeof istemci.decisions?.create !== "function") {
    console.warn("[faturaPriz] Ürün görseli kararı atlandı: Decisions istemcisi yok");
    return { gecerli: true, atlandi: true };
  }
  const urunDetayi = [
    (girdi.urunAdi ?? "").trim() ? `Ürün adı: ${girdi.urunAdi!.trim()}` : "",
    (girdi.renk ?? "").trim() ? `Renk: ${girdi.renk!.trim()}` : "",
  ]
    .filter(Boolean)
    .join(". ");
  const metin = urunDetayi
    ? `Bu görsel şu ürün içindir: ${urunDetayi}. Bu görselin fiziksel ürünün kendisini gösteren gerçek bir ürün fotoğrafı olup olmadığını değerlendir.`
    : "Bu görselin fiziksel ürünün kendisini gösteren gerçek bir ürün fotoğrafı olup olmadığını değerlendir.";
  try {
    const yanit = await istemci.decisions.create(
      {
        model: "gemini-decision-1",
        input: [
          {
            type: "image",
            data: bayt.toString("base64"),
            mime_type: (girdi.mimeType ?? "").trim() || "image/jpeg",
          },
          { type: "text", text: metin },
        ],
        questions: {
          gercek_urun_gorseli: {
            type: "noul",
            instructions:
              "Bu görsel fiziksel ürünün kendisini (giysi, iplik yumağı, eşya, ambalajlı ürün vb. herhangi bir renk veya açıda) gösteren gerçek bir ürün fotoğrafı mıdır? Eğer görsel yalnızca bir marka/şirket/fabrika logosu, yazılı logo (wordmark), site başlık banner'ı, ikon, rozet veya yer tutucu grafik ise HAYIR; gerçek ürün fotoğrafıysa EVET.",
          },
        },
        api_version: "v1beta",
      },
      {
        timeout_ms: URUN_GORSELI_KARAR_ZAMAN_ASIMI_MS,
        fetch_options: { signal: AbortSignal.timeout(URUN_GORSELI_KARAR_ZAMAN_ASIMI_MS) },
      },
    );
    const cevap = yanit?.answers?.gercek_urun_gorseli;
    if (cevap?.type === "noul" && typeof cevap.noul === "number" && Number.isFinite(cevap.noul)) {
      return cevap.noul < 0.5
        ? { gecerli: false, olasilik: cevap.noul, neden: "logo_veya_ikon" }
        : { gecerli: true, olasilik: cevap.noul };
    }
    console.warn("[faturaPriz] Ürün görseli kararı atlandı: Decisions cevabı okunamadı");
    return { gecerli: true, atlandi: true };
  } catch (hata) {
    console.warn("[faturaPriz] Ürün görseli kararı atlandı:", maskeliHataMesaji(hata));
    return { gecerli: true, atlandi: true };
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
  if (!ham) return null;
  const temiz = kural32MetinTemizle(ham);
  return temiz ? temiz : null;
}

function temizUrunKoduVeyaNull(deger: unknown): string | null {
  const ham = metinVeyaNull(deger);
  if (!ham) return null;
  const temiz = kural32UrunKoduTemizle(ham);
  return temiz ? temiz : null;
}

function guvenliBarkodTemizle(deger: unknown): string | null {
  const ham = metinVeyaNull(deger);
  if (!ham) return null;
  const bosluksuz = ham.replace(/\s+/g, "");
  if (/^TR\d{2}[0-9A-Z]{22,24}$/i.test(bosluksuz)) return null;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ham)) return null;
  if (/^\d+$/.test(bosluksuz) && (bosluksuz.length === 10 || bosluksuz.length === 11)) return null;
  const temiz = kural32MetinTemizle(ham);
  return temiz ? temiz : null;
}

function tutarVeyaNull(deger: unknown): number | null {
  return typeof deger === "number" && Number.isFinite(deger) && deger >= 0
    ? Number(deger.toFixed(2))
    : null;
}

function jsonNesnesiniCoz(ham: string): Record<string, unknown> | null {
  const temiz = ham.trim();
  if (!temiz) return null;
  const parcalar = temiz
    .split("```")
    .map((parca) => parca.replace(/^json\s*/i, "").trim())
    .filter(Boolean);
  for (const aday of [temiz, ...parcalar]) {
    try {
      const cozulen = JSON.parse(aday);
      if (cozulen && typeof cozulen === "object" && !Array.isArray(cozulen)) {
        return cozulen as Record<string, unknown>;
      }
    } catch {
      continue;
    }
  }
  return null;
}

function googleFaturaHamKartlariCoz(hamMetin: string): {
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

  const malBedeli = tutarVeyaNull(cozulen.subtotal_amount);
  const kdvTutari = tutarVeyaNull(cozulen.vat_amount);
  const belgeToplami = tutarVeyaNull(cozulen.total_amount);
  const kartlar: GoogleFaturaUrunKarti[] = [];

  hamItems.forEach((hamItem, sira) => {
    if (!hamItem || typeof hamItem !== "object" || Array.isArray(hamItem)) return;
    const temiz = kural32NesneTemizle(hamItem as Record<string, unknown>);
    const title = temizMetinVeyaNull(temiz.title);
    if (!title) return;

    const kanonikSayfa = kanonikUrunSayfasiUrl(temiz.official_product_url);
    const officialProductUrl = kanonikSayfa ? kanonikSayfa.tamUrl : null;
    const officialDomain =
      (officialProductUrl ? alanAdiCikar(officialProductUrl) : alanAdiCikar(temiz.official_domain)) || null;
    const imageUrls = gorselAdaylariniSuz({
      adaylar: Array.isArray(temiz.image_urls) ? temiz.image_urls : [],
      seciliGorsel: temiz.selected_image_url,
      ustSinir: FATURA_MAKS_RESMI_GORSEL,
    });

    kartlar.push({
      row_id: metinVeyaNull(temiz.row_id) ?? String(sira + 1),
      title,
      brand: temizMetinVeyaNull(temiz.brand),
      model: temizUrunKoduVeyaNull(temiz.model),
      barcode: guvenliBarkodTemizle(temiz.barcode),
      variant: temizMetinVeyaNull(temiz.variant),
      size: temizMetinVeyaNull(temiz.size),
      quantity:
        typeof temiz.quantity === "number" && Number.isFinite(temiz.quantity)
          ? temiz.quantity
          : null,
      unit: temizMetinVeyaNull(temiz.unit),
      unit_price:
        typeof temiz.unit_price === "number" &&
        Number.isFinite(temiz.unit_price) &&
        temiz.unit_price >= 0
          ? temiz.unit_price
          : null,
      category: temizMetinVeyaNull(temiz.category),
      short_description: temizMetinVeyaNull(temiz.short_description),
      official_domain: officialDomain,
      official_product_url: officialProductUrl,
      selected_image_url: imageUrls[0] ?? null,
      image_urls: imageUrls,
      grounding_sources: officialProductUrl ? [officialProductUrl] : [],
    });
  });

  return { kartlar, malBedeli, kdvTutari, belgeToplami };
}

function guvenliTokenSayisi(deger: unknown): number {
  return typeof deger === "number" && Number.isFinite(deger) && deger >= 0 ? Math.trunc(deger) : 0;
}

export interface GoogleFaturaCanliIzleme {
  dusunmeAdimiSayisi: number;
  aramaSorguSayisi: number;
  incelenenSayfaSayisi: number;
}

function interactionBloklariniTopla(veri: Record<string, unknown> | null): Record<string, unknown>[] {
  if (!veri) return [];
  const gorulen = new Set<object>();
  const sonuc: Record<string, unknown>[] = [];
  const yurut = (liste: unknown) => {
    if (!Array.isArray(liste)) return;
    for (const oge of liste) {
      if (!oge || typeof oge !== "object" || Array.isArray(oge)) continue;
      if (gorulen.has(oge)) continue;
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

export function googleFaturaMetindenAraKartlariCikar(hamMetin: string): GoogleFaturaUrunKarti[] {
  if (!hamMetin.trim()) return [];
  const tam = googleFaturaHamKartlariCoz(hamMetin);
  if (tam.kartlar.length > 0) return tam.kartlar;

  const itemsKonumu = hamMetin.indexOf('"items"');
  if (itemsKonumu === -1) return [];
  const diziAcilis = hamMetin.indexOf("[", itemsKonumu);
  if (diziAcilis === -1) return [];

  const hamNesneler: unknown[] = [];
  let derinlik = 0;
  let baslangic = -1;
  let dizgeIcinde = false;
  let kacis = false;

  for (let i = diziAcilis + 1; i < hamMetin.length; i += 1) {
    const ch = hamMetin[i];
    if (dizgeIcinde) {
      if (kacis) {
        kacis = false;
      } else if (ch === "\\") {
        kacis = true;
      } else if (ch === '"') {
        dizgeIcinde = false;
      }
      continue;
    }
    if (ch === '"') {
      dizgeIcinde = true;
      continue;
    }
    if (ch === "{") {
      if (derinlik === 0) baslangic = i;
      derinlik += 1;
    } else if (ch === "}") {
      derinlik -= 1;
      if (derinlik === 0 && baslangic !== -1) {
        const aday = hamMetin.slice(baslangic, i + 1);
        try {
          hamNesneler.push(JSON.parse(aday));
        } catch {
          // Henüz tamamlanmamış son nesne
        }
        baslangic = -1;
      } else if (derinlik < 0) {
        break;
      }
    } else if (ch === "]" && derinlik === 0) {
      break;
    }
  }

  if (!hamNesneler.length) return [];
  return googleFaturaHamKartlariCoz(
    JSON.stringify({ subtotal_amount: null, vat_amount: null, total_amount: null, items: hamNesneler }),
  ).kartlar;
}

function googleInteractionAraKartlariCikar(veri: Record<string, unknown> | null): GoogleFaturaUrunKarti[] {
  if (!veri) return [];
  const hamMetin = googleInteractionMetniniCikar(veri);
  if (!hamMetin) return [];
  return googleFaturaMetindenAraKartlariCikar(hamMetin);
}

function googleInteractionCanliIzlemeCikar(
  veri: Record<string, unknown> | null,
): GoogleFaturaCanliIzleme {
  if (!veri) {
    return { dusunmeAdimiSayisi: 0, aramaSorguSayisi: 0, incelenenSayfaSayisi: 0 };
  }
  const aramaSorguSayisi = googleInteractionAramaSorguSayisi(veri);
  let dusunmeAdimiSayisi = 0;
  const incelenenAdresler = new Set<string>();
  const bloklar = interactionBloklariniTopla(veri);

  for (const kayit of bloklar) {
    if (kayit.type === "thought") {
      dusunmeAdimiSayisi += 1;
      continue;
    }
    if (kayit.type === "url_context_call") {
      const arg =
        kayit.arguments && typeof kayit.arguments === "object" && !Array.isArray(kayit.arguments)
          ? (kayit.arguments as Record<string, unknown>)
          : null;
      if (Array.isArray(arg?.urls)) {
        for (const u of arg.urls) {
          if (typeof u === "string" && u.trim()) incelenenAdresler.add(u.trim());
        }
      }
      continue;
    }
    if ((kayit.type === "url_context_result" || kayit.type === "google_search_result") && Array.isArray(kayit.result)) {
      for (const r of kayit.result) {
        if (!r || typeof r !== "object") continue;
        const url = (r as { url?: unknown; uri?: unknown }).url ?? (r as { uri?: unknown }).uri;
        if (typeof url === "string" && url.trim()) incelenenAdresler.add(url.trim());
      }
    }
  }

  if (dusunmeAdimiSayisi === 0) {
    const usage =
      veri.usage && typeof veri.usage === "object" && !Array.isArray(veri.usage)
        ? (veri.usage as Record<string, unknown>)
        : null;
    const thoughtTok = guvenliTokenSayisi(usage?.total_thought_tokens ?? usage?.thought_tokens);
    if (thoughtTok > 0) {
      dusunmeAdimiSayisi = 1;
    }
  }

  return {
    dusunmeAdimiSayisi,
    aramaSorguSayisi,
    incelenenSayfaSayisi: incelenenAdresler.size,
  };
}

function googleInteractionUrlContextSayisi(veri: Record<string, unknown> | null): number {
  if (!veri) return 0;
  const urlSeti = new Set<string>();
  for (const kayit of interactionBloklariniTopla(veri)) {
    if (kayit.type === "url_context_call") {
      const arg =
        kayit.arguments && typeof kayit.arguments === "object" && !Array.isArray(kayit.arguments)
          ? (kayit.arguments as Record<string, unknown>)
          : null;
      if (Array.isArray(arg?.urls)) {
        for (const u of arg.urls) {
          if (typeof u === "string" && u.trim()) urlSeti.add(u.trim());
        }
      }
    } else if (kayit.type === "url_context_result" && Array.isArray(kayit.result)) {
      for (const r of kayit.result) {
        if (!r || typeof r !== "object") continue;
        const url = (r as { url?: unknown; uri?: unknown }).url ?? (r as { uri?: unknown }).uri;
        if (typeof url === "string" && url.trim()) urlSeti.add(url.trim());
      }
    }
  }
  const meta =
    veri.urlContextMetadata &&
    typeof veri.urlContextMetadata === "object" &&
    !Array.isArray(veri.urlContextMetadata)
      ? (veri.urlContextMetadata as { urlMetadata?: unknown })
      : null;
  if (Array.isArray(meta?.urlMetadata)) {
    for (const m of meta.urlMetadata) {
      if (!m || typeof m !== "object") continue;
      const u = (m as { retrievedUrl?: unknown }).retrievedUrl;
      if (typeof u === "string" && u.trim()) urlSeti.add(u.trim());
    }
  }
  return urlSeti.size;
}

function googleInteractionFileSearchSayisi(veri: Record<string, unknown> | null): number {
  if (!veri) return 0;
  return interactionBloklariniTopla(veri).filter((kayit) => kayit.type === "file_search_call").length;
}

function googleInteractionUrlContextAdimSayisi(veri: Record<string, unknown> | null): number {
  if (!veri) return 0;
  const bloklar = interactionBloklariniTopla(veri);
  const cagriSayisi = bloklar.filter((kayit) => kayit.type === "url_context_call").length;
  if (cagriSayisi > 0) return cagriSayisi;
  return bloklar.filter((kayit) => kayit.type === "url_context_result").length;
}

export interface EksikGorselDevamSatiri {
  row_id: string;
  title: string;
  brand: string | null;
  model: string | null;
  barcode: string | null;
  variant: string | null;
  size: string | null;
  official_domain: string | null;
  official_product_url: string | null;
}

export type GoogleInteractionDurum =
  | { durum: "in_progress"; izleme: GoogleFaturaCanliIzleme; araKartlar?: GoogleFaturaUrunKarti[] }
  | { durum: "failed"; hata: string }
  | {
      durum: "completed";
      kartlar: GoogleFaturaUrunKarti[];
      kullanim: GoogleFaturaKullanim;
      malBedeli: number | null;
      kdvTutari: number | null;
      belgeToplami: number | null;
      urlContextSayfaSayisi: number;
    };

function fileSearchStoreAdlari(opsiyonlar?: { fileSearchStoreNames?: string[] }): string[] {
  if (opsiyonlar?.fileSearchStoreNames?.length) {
    return opsiyonlar.fileSearchStoreNames;
  }
  return (process.env.GEMINI_FILE_SEARCH_STORE_NAMES || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function fileSearchMetadataFiltresi(opsiyonlar?: { fileSearchMetadataFilter?: string }): string | null {
  const ozel = (opsiyonlar?.fileSearchMetadataFilter ?? "").trim();
  if (ozel) return ozel;
  const ortam = (process.env.GEMINI_FILE_SEARCH_METADATA_FILTER || "").trim();
  return ortam || null;
}

function faturaAraclariOlustur(opsiyonlar?: {
  fileSearchStoreNames?: string[];
  fileSearchMetadataFilter?: string;
}): Interactions.Tool[] {
  const fileSearchStores = fileSearchStoreAdlari(opsiyonlar);
  const metadataFilter = fileSearchMetadataFiltresi(opsiyonlar);
  const tools: Interactions.Tool[] = [];
  if (fileSearchStores.length) {
    tools.push({
      type: "file_search",
      file_search_store_names: fileSearchStores,
      ...(metadataFilter ? { metadata_filter: metadataFilter } : {}),
    });
  }
  tools.push({ type: "google_search" }, { type: "url_context" });
  return tools;
}

export interface UreticiKatalogFileSearchOperasyonu {
  name?: string;
  done?: boolean;
  error?: unknown;
  response?: { documentName?: string; parent?: string };
}

export interface UreticiKatalogFileSearchIstemcisi {
  fileSearchStores: {
    create: (params: { config?: { displayName?: string } }) => Promise<{ name?: string }>;
    uploadToFileSearchStore: (params: {
      fileSearchStoreName: string;
      file: string | Blob;
      config?: { displayName?: string };
    }) => Promise<UreticiKatalogFileSearchOperasyonu>;
  };
  operations: {
    get: (params: {
      operation: UreticiKatalogFileSearchOperasyonu;
    }) => Promise<UreticiKatalogFileSearchOperasyonu>;
  };
}

export interface UreticiKatalogBelgesiYukleParametreleri {
  file: string | Blob;
  displayName: string;
  fileSearchStoreName?: string;
  storeDisplayName?: string;
  pollIntervalMs?: number;
  timeoutMs?: number;
  client?: UreticiKatalogFileSearchIstemcisi;
}

export async function ureticiKatalogBelgesiniFileSearchYukle(
  parametreler: UreticiKatalogBelgesiYukleParametreleri,
): Promise<{ fileSearchStoreName: string; documentName: string | null }> {
  const displayName = (parametreler.displayName ?? "").trim();
  if (!displayName) throw new Error("URETICI_KATALOG_BELGE_ADI_GEREKLI");
  const file = parametreler.file;
  if (!file || (typeof file === "string" && !file.trim())) {
    throw new Error("URETICI_KATALOG_BELGESI_GEREKLI");
  }
  let istemci = parametreler.client;
  if (!istemci) {
    const anahtar = geminiPrizAnahtari();
    if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");
    istemci = new GoogleGenAI({ apiKey: anahtar, apiVersion: "v1beta" }) as unknown as UreticiKatalogFileSearchIstemcisi;
  }
  if (
    typeof istemci.fileSearchStores?.create !== "function" ||
    typeof istemci.fileSearchStores?.uploadToFileSearchStore !== "function" ||
    typeof istemci.operations?.get !== "function"
  ) {
    throw new Error("FILE_SEARCH_STORE_HAZIR_DEGIL");
  }
  let fileSearchStoreName = (parametreler.fileSearchStoreName ?? "").trim();
  if (!fileSearchStoreName) {
    const storeDisplayName = (parametreler.storeDisplayName ?? "").trim();
    const olusan = await istemci.fileSearchStores.create({
      config: storeDisplayName ? { displayName: storeDisplayName } : {},
    });
    fileSearchStoreName = (olusan?.name ?? "").trim();
    if (!fileSearchStoreName) throw new Error("FILE_SEARCH_STORE_OLUSTURULAMADI");
  }
  let operasyon = await istemci.fileSearchStores.uploadToFileSearchStore({
    fileSearchStoreName,
    file,
    config: { displayName },
  });
  const pollIntervalMs =
    typeof parametreler.pollIntervalMs === "number" &&
    Number.isFinite(parametreler.pollIntervalMs) &&
    parametreler.pollIntervalMs > 0
      ? Math.trunc(parametreler.pollIntervalMs)
      : 2_000;
  const timeoutMs =
    typeof parametreler.timeoutMs === "number" &&
    Number.isFinite(parametreler.timeoutMs) &&
    parametreler.timeoutMs > 0
      ? Math.trunc(parametreler.timeoutMs)
      : 120_000;
  const baslangic = Date.now();
  while (!operasyon?.done) {
    if (Date.now() - baslangic >= timeoutMs) throw new Error("FILE_SEARCH_YUKLEME_ZAMAN_ASIMI");
    if (!(operasyon?.name ?? "").trim()) throw new Error("FILE_SEARCH_OPERASYONU_EKSIK");
    await new Promise<void>((resolve) => {
      setTimeout(resolve, pollIntervalMs);
    });
    if (Date.now() - baslangic >= timeoutMs) throw new Error("FILE_SEARCH_YUKLEME_ZAMAN_ASIMI");
    operasyon = await istemci.operations.get({ operation: operasyon });
  }
  if (operasyon.error) throw new Error("FILE_SEARCH_YUKLEME_HATASI");
  const documentName = metinVeyaNull(operasyon.response?.documentName);
  return { fileSearchStoreName, documentName };
}

const ZAMAN_ASIMI_HATA_ADLARI = new Set([
  "TimeoutError",
  "AbortError",
  "RequestTimeoutError",
  "RequestAbortedError",
  "APIConnectionTimeoutError",
  "APIUserAbortError",
  "ContinuationTimeoutError",
]);

const BASARISIZ_INTERACTION_DURUMLARI = new Set([
  "failed",
  "cancelled",
  "requires_action",
  "incomplete",
  "budget_exceeded",
  "requires_continuation",
]);

function googleInteractionsIstemcisiOlustur(anahtar: string, fetcher?: typeof fetch): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: anahtar,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "Api-Revision": GEMINI_INTERACTIONS_REVIZYON,
      },
      ...(fetcher ? { fetch: fetcher } : {}),
    },
  });
}

function zamanAsimiHatasiMi(hata: unknown): boolean {
  let mevcut: unknown = hata;
  for (let i = 0; i < 4 && mevcut && typeof mevcut === "object"; i += 1) {
    const ad = (mevcut as { name?: unknown }).name;
    if (typeof ad === "string" && ZAMAN_ASIMI_HATA_ADLARI.has(ad)) {
      return true;
    }
    mevcut = (mevcut as { cause?: unknown }).cause;
  }
  return false;
}

function hataDurumKodu(hata: unknown): number | undefined {
  if (!hata || typeof hata !== "object") return undefined;
  const kayit = hata as { status?: unknown; statusCode?: unknown };
  if (typeof kayit.status === "number") return kayit.status;
  if (typeof kayit.statusCode === "number") return kayit.statusCode;
  return undefined;
}

function googleInteractionHatasiniFirlat(hata: unknown, etiket: string): never {
  if (zamanAsimiHatasiMi(hata)) {
    throw new Error("OKUYUCU_ZAMAN_ASIMI");
  }
  const temizHata = maskeliHataMesaji(hata);
  console.warn(`[faturaPriz] Gemini interaction ${etiket} hatasi:`, {
    status: hataDurumKodu(hata),
    body: temizHata,
  });
  throw new Error("OKUYUCU_CEVAP_VERMEDI", { cause: temizHata });
}

function dataUrlToInteractionPart(
  url: string,
): Interactions.ImageContent | Interactions.DocumentContent {
  const eslesme = /^data:([^;,]+)(?:;[^,]*)?;base64,([\s\S]+)$/.exec(url);
  if (eslesme) {
    const mime = eslesme[1].trim().toLowerCase();
    const data = eslesme[2];
    if (mime === "application/pdf") {
      return { type: "document", data, mime_type: mime };
    }
    return { type: "image", data, mime_type: mime };
  }
  if (/\.pdf(?:\?.*)?$/i.test(url)) {
    return { type: "document", uri: url, mime_type: "application/pdf" };
  }
  return { type: "image", uri: url };
}

function googleInteractionMetniniCikar(veri: Record<string, unknown>): string {
  if (typeof veri.output_text === "string" && veri.output_text.trim()) return veri.output_text;
  const metinler: string[] = [];
  if (Array.isArray(veri.steps)) {
    for (const adim of veri.steps) {
      if (!adim || typeof adim !== "object") continue;
      const kayit = adim as Record<string, unknown>;
      if (kayit.type !== "model_output" || !Array.isArray(kayit.content)) continue;
      for (const blok of kayit.content) {
        if (!blok || typeof blok !== "object") continue;
        const b = blok as Record<string, unknown>;
        if (b.type === "text" && typeof b.text === "string") {
          metinler.push(b.text);
        }
      }
    }
  }
  if (metinler.length) return metinler.join("");
  if (Array.isArray(veri.outputs)) {
    for (const cikti of veri.outputs) {
      if (!cikti || typeof cikti !== "object") continue;
      const c = cikti as Record<string, unknown>;
      if (c.type === "text" && typeof c.text === "string") {
        metinler.push(c.text);
      }
    }
  }
  return metinler.join("");
}

function googleSearchCallSorgulariniSay(bloklar: unknown[]): { bulundu: boolean; sayi: number } {
  let bulundu = false;
  let sayi = 0;
  for (const blok of bloklar) {
    if (!blok || typeof blok !== "object") continue;
    const kayit = blok as Record<string, unknown>;
    if (kayit.type !== "google_search_call") continue;
    bulundu = true;
    const arg =
      kayit.arguments && typeof kayit.arguments === "object" && !Array.isArray(kayit.arguments)
        ? (kayit.arguments as Record<string, unknown>)
        : null;
    if (Array.isArray(arg?.queries)) {
      sayi += arg.queries.filter((q) => typeof q === "string" && q.trim().length > 0).length;
    } else {
      sayi += 1;
    }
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
      let searchKaydiBulundu = false;
      for (const oge of groundingList) {
        if (!oge || typeof oge !== "object") continue;
        const kayit = oge as { type?: unknown; count?: unknown };
        if (kayit.type === "google_search" && typeof kayit.count === "number" && Number.isFinite(kayit.count)) {
          searchKaydiBulundu = true;
          toplam += Math.max(0, Math.trunc(kayit.count));
        }
      }
      if (searchKaydiBulundu) return toplam;
    }
  }
  const steps = Array.isArray(veri.steps) ? veri.steps : [];
  const stepSonuc = googleSearchCallSorgulariniSay(steps);
  if (stepSonuc.bulundu) return stepSonuc.sayi;
  const outputs = Array.isArray(veri.outputs) ? veri.outputs : [];
  const outSonuc = googleSearchCallSorgulariniSay(outputs);
  if (outSonuc.bulundu) return outSonuc.sayi;
  return googleSearchCallSorgulariniSay(interactionBloklariniTopla(veri)).sayi;
}

interface GeminiTokenTarifesi {
  girdiUsd: number;
  onbellekUsd: number;
  ciktiUsd: number;
}

function geminiModelTarifesi(model: string): GeminiTokenTarifesi | null {
  const temiz = model.trim().toLowerCase().replace(/^models\//, "");
  if (!temiz) return null;
  if (temiz.startsWith("gemini-4-carbon") || temiz.startsWith("gemini-4-argon")) {
    return { girdiUsd: 4.0, onbellekUsd: 0.2, ciktiUsd: 20.0 };
  }
  if (temiz.startsWith("gemini-4-hydrogen") || temiz.startsWith("gemini-4")) {
    return { girdiUsd: 1.5, onbellekUsd: 0.075, ciktiUsd: 7.5 };
  }
  if (temiz.startsWith("gemini-3.5-flash-lite")) {
    return { girdiUsd: 0.3, onbellekUsd: 0.03, ciktiUsd: 2.5 };
  }
  if (temiz.startsWith("gemini-3.1-flash-lite") || temiz.startsWith("gemini-3-flash-lite")) {
    return { girdiUsd: 0.25, onbellekUsd: 0.025, ciktiUsd: 1.5 };
  }
  if (
    temiz.startsWith("gemini-3.8-flash") ||
    temiz.startsWith("gemini-3.7-flash") ||
    temiz.startsWith("gemini-3.6-flash")
  ) {
    return { girdiUsd: 0.75, onbellekUsd: 0.0375, ciktiUsd: 3.75 };
  }
  if (temiz.startsWith("gemini-3.5-flash")) {
    return { girdiUsd: 1.5, onbellekUsd: 0.15, ciktiUsd: 9.0 };
  }
  if (temiz.startsWith("gemini-3.1-pro") || temiz.startsWith("gemini-3-pro")) {
    return { girdiUsd: 2.0, onbellekUsd: 0.2, ciktiUsd: 12.0 };
  }
  if (temiz.startsWith("gemini-3")) {
    return { girdiUsd: 0.5, onbellekUsd: 0.05, ciktiUsd: 3.0 };
  }
  return null;
}

export function geminiTahminiTokenMaliyeti(
  model: string,
  tokenlar: {
    faturalananGirdiToken: number;
    onbellekGirdiToken: number;
    ciktiToken: number;
    akilToken: number;
    toplamToken: number;
  },
): number | null {
  const tarife = geminiModelTarifesi(model);
  if (!tarife || tokenlar.toplamToken <= 0) {
    return null;
  }
  const toplamGirdi = Math.max(0, tokenlar.faturalananGirdiToken);
  const etkinOnbellek = Math.min(Math.max(0, tokenlar.onbellekGirdiToken), toplamGirdi);
  const standartGirdi = Math.max(0, toplamGirdi - etkinOnbellek);
  const ham =
    (standartGirdi * tarife.girdiUsd +
      etkinOnbellek * tarife.onbellekUsd +
      (Math.max(0, tokenlar.ciktiToken) + Math.max(0, tokenlar.akilToken)) * tarife.ciktiUsd) /
    1_000_000;
  return Number(ham.toFixed(6));
}

function googleInteractionKullaniminiCoz(veri: Record<string, unknown> | null): GoogleFaturaKullanim {
  const aramaSorguSayisi = googleInteractionAramaSorguSayisi(veri);
  const aramaAsimMaliyetiUsd = Number((aramaSorguSayisi * GOOGLE_ARAMA_SORGU_BIRIM_USD).toFixed(6));
  const hamUsage = veri?.usage;
  const hamMeta = veri?.usageMetadata;
  const usage =
    hamUsage && typeof hamUsage === "object" && !Array.isArray(hamUsage)
      ? (hamUsage as Record<string, unknown>)
      : null;
  const meta =
    hamMeta && typeof hamMeta === "object" && !Array.isArray(hamMeta)
      ? (hamMeta as Record<string, unknown>)
      : null;

  const girdiToken = usage
    ? guvenliTokenSayisi(usage.total_input_tokens ?? usage.input_tokens)
    : guvenliTokenSayisi(meta?.promptTokenCount);
  const onbellekGirdiToken = usage
    ? guvenliTokenSayisi(usage.total_cached_tokens ?? usage.cached_tokens)
    : guvenliTokenSayisi(meta?.cachedContentTokenCount);
  const ciktiToken = usage
    ? guvenliTokenSayisi(usage.total_output_tokens ?? usage.output_tokens)
    : guvenliTokenSayisi(meta?.candidatesTokenCount);
  const akilToken = usage
    ? guvenliTokenSayisi(usage.total_thought_tokens ?? usage.thought_tokens)
    : guvenliTokenSayisi(meta?.thoughtsTokenCount);
  const aracGirdiToken = usage
    ? guvenliTokenSayisi(usage.total_tool_use_tokens ?? usage.tool_use_tokens)
    : guvenliTokenSayisi(meta?.toolUsePromptTokenCount);
  const faturalananGirdiToken = usage ? girdiToken : girdiToken + aracGirdiToken;
  const hamToplam = usage
    ? guvenliTokenSayisi(usage.total_tokens)
    : guvenliTokenSayisi(meta?.totalTokenCount);
  const toplamToken = hamToplam > 0 ? hamToplam : faturalananGirdiToken + ciktiToken + akilToken;
  const model = metinVeyaNull(veri?.model) ?? metinVeyaNull(veri?.modelVersion) ?? geminiFaturaModeli();
  const tokenMaliyetiUsd = geminiTahminiTokenMaliyeti(model, {
    faturalananGirdiToken,
    onbellekGirdiToken,
    ciktiToken,
    akilToken,
    toplamToken,
  });

  return {
    saglayici: "gemini",
    model,
    generationId: metinVeyaNull(veri?.id) ?? metinVeyaNull(veri?.responseId),
    maliyet: tokenMaliyetiUsd,
    tokenMaliyetiUsd,
    gercekMaliyet: null,
    girdiToken,
    onbellekGirdiToken,
    ciktiToken,
    akilToken,
    aracGirdiToken,
    toplamToken,
    aramaSorguSayisi,
    fileSearchSayisi: googleInteractionFileSearchSayisi(veri),
    urlContextSayisi: googleInteractionUrlContextAdimSayisi(veri),
    aramaUcretsizKota: GOOGLE_ARAMA_AYLIK_UCRETSIZ_KOTA,
    aramaAsimMaliyetiUsd,
  };
}

export async function googleFaturaInteractionBaslat(
  fotograflar: string | string[],
  opsiyonlar?: { fileSearchStoreNames?: string[]; fileSearchMetadataFilter?: string },
): Promise<{ interactionId: string; status: string }>;
export async function googleFaturaInteractionBaslat(
  fotograflar: string | string[],
  fetcher?: typeof fetch,
  opsiyonlar?: { fileSearchStoreNames?: string[]; fileSearchMetadataFilter?: string },
): Promise<{ interactionId: string; status: string }>;
export async function googleFaturaInteractionBaslat(
  fotograflar: string | string[],
  fetcherVeyaOpsiyonlar?:
    | typeof fetch
    | { fileSearchStoreNames?: string[]; fileSearchMetadataFilter?: string },
  opsiyonlar?: { fileSearchStoreNames?: string[]; fileSearchMetadataFilter?: string },
): Promise<{ interactionId: string; status: string }> {
  const fetcher = typeof fetcherVeyaOpsiyonlar === "function" ? fetcherVeyaOpsiyonlar : undefined;
  const secenekler =
    typeof fetcherVeyaOpsiyonlar === "object" && fetcherVeyaOpsiyonlar !== null
      ? fetcherVeyaOpsiyonlar
      : opsiyonlar;

  const liste = (Array.isArray(fotograflar) ? fotograflar : [fotograflar])
    .map((deger) => (typeof deger === "string" ? deger.trim() : ""))
    .filter(Boolean);
  if (!liste.length) throw new Error("FOTOGRAFTA_YAZI_YOK");

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");

  const input: Interactions.Content[] = [
    { type: "text", text: GOOGLE_FATURA_GIRIS_METNI },
    ...liste.map(dataUrlToInteractionPart),
  ];

  const tools = faturaAraclariOlustur(secenekler);

  const istemci = googleInteractionsIstemcisiOlustur(anahtar, fetcher);
  let veri: Record<string, unknown> | null = null;
  try {
    const yanit = await istemci.interactions.create(
      {
        model: geminiFaturaModeli(),
        background: true,
        store: true,
        system_instruction: googleFaturaUrunKartiIstemi(),
        input,
        tools,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: GOOGLE_FATURA_URUN_KARTI_SEMASI,
        },
      },
      { timeout_ms: faturaPrizZamanSiniri() },
    );
    veri = yanit && typeof yanit === "object" ? (yanit as unknown as Record<string, unknown>) : null;
  } catch (hata) {
    googleInteractionHatasiniFirlat(hata, "baslatma");
  }

  const interactionId = metinVeyaNull(veri?.id);
  if (!interactionId) throw new Error("OKUYUCU_CEVAP_VERMEDI");
  const status = metinVeyaNull(veri?.status) ?? "in_progress";
  return { interactionId, status };
}

export async function googleFaturaInteractionDurumOku(
  interactionId: string,
  fetcher?: typeof fetch,
): Promise<GoogleInteractionDurum> {
  const temizId = typeof interactionId === "string" ? interactionId.trim() : "";
  if (!temizId) return { durum: "failed", hata: "OKUYUCU_ISLEMI_TAMAMLANMADI" };

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");

  const istemci = googleInteractionsIstemcisiOlustur(anahtar, fetcher);
  let veri: Record<string, unknown> | null = null;
  try {
    const yanit = await istemci.interactions.get(temizId, undefined, {
      timeout_ms: faturaPrizZamanSiniri(),
    });
    veri = yanit && typeof yanit === "object" ? (yanit as unknown as Record<string, unknown>) : null;
  } catch (hata) {
    googleInteractionHatasiniFirlat(hata, "durum");
  }

  if (!veri) return { durum: "failed", hata: "OKUYUCU_EKSIK_CEVAP" };

  const status = metinVeyaNull(veri.status);
  if (status === "in_progress" || status === "queued") {
    const araKartlar = googleInteractionAraKartlariCikar(veri);
    return {
      durum: "in_progress",
      izleme: googleInteractionCanliIzlemeCikar(veri),
      ...(araKartlar.length > 0 ? { araKartlar } : {}),
    };
  }
  if (status && BASARISIZ_INTERACTION_DURUMLARI.has(status)) {
    return { durum: "failed", hata: "OKUYUCU_ISLEMI_TAMAMLANMADI" };
  }
  if (status !== "completed") {
    return { durum: "failed", hata: "OKUYUCU_EKSIK_CEVAP" };
  }

  const hamMetin = googleInteractionMetniniCikar(veri);
  const cozulmus = googleFaturaHamKartlariCoz(hamMetin);
  const kullanim = googleInteractionKullaniminiCoz(veri);
  return {
    durum: "completed",
    kartlar: cozulmus.kartlar,
    kullanim,
    malBedeli: cozulmus.malBedeli,
    kdvTutari: cozulmus.kdvTutari,
    belgeToplami: cozulmus.belgeToplami,
    urlContextSayfaSayisi: googleInteractionUrlContextSayisi(veri),
  };
}

export async function googleFaturaInteractionSil(
  interactionId: string,
  fetcher?: typeof fetch,
): Promise<void> {
  const temizId = typeof interactionId === "string" ? interactionId.trim() : "";
  const anahtar = geminiPrizAnahtari();
  if (!temizId || !anahtar) return;
  try {
    const istemci = googleInteractionsIstemcisiOlustur(anahtar, fetcher);
    await istemci.interactions.delete(temizId, undefined, {
      timeout_ms: GEMINI_INTERACTION_SILME_ZAMAN_ASIMI_MS,
      retries: { strategy: "none" },
    });
  } catch {
    return;
  }
}

function eksikGorselDevamInputOlustur(
  eksikSatirlar: readonly EksikGorselDevamSatiri[],
): Interactions.Content[] {
  const satirListesiJson = JSON.stringify(
    eksikSatirlar.map((satir) => ({
      row_id: satir.row_id,
      title: satir.title,
      brand: satir.brand,
      model: satir.model,
      barcode: satir.barcode,
      variant: satir.variant,
      size: satir.size,
      official_domain: satir.official_domain,
      official_product_url: satir.official_product_url,
    })),
  );
  return [
    {
      type: "text",
      text: `Önceki adımda url_context 20 URL sınırı nedeniyle görseli tamamlanamayan aşağıdaki fatura satırlarının yalnızca resmi üretici veya tek-marka resmi mağaza ürün sayfalarını google_search ve url_context ile doğrula; aynı resmi sayfadaki 1–3 orijinal ürün görselini (1 varsa 1, 2 varsa 2, 3+ varsa en fazla 3; rengin ayrı fotoğraf URL'si doğrudan ayrıştırılamıyorsa aynı resmi ürün/seri sayfasındaki ana gerçek ürün fotoğrafını) URL'sine müdahale etmeden image_urls ve selected_image_url alanlarına yaz ve yalnızca bu satırları JSON şemasına uygun döndür: ${satirListesiJson}`,
    },
  ];
}

export async function googleFaturaEksikGorselDevamBaslat(
  previousInteractionId: string,
  eksikSatirlar: readonly EksikGorselDevamSatiri[],
  opsiyonlar?: {
    fetcher?: typeof fetch;
    fileSearchStoreNames?: string[];
    fileSearchMetadataFilter?: string;
  },
): Promise<{ interactionId: string; status: string }> {
  const temizOncekiId = typeof previousInteractionId === "string" ? previousInteractionId.trim() : "";
  if (!temizOncekiId || !eksikSatirlar.length) {
    throw new Error("OKUYUCU_EKSIK_CEVAP");
  }
  const anahtar = geminiPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");

  const input = eksikGorselDevamInputOlustur(eksikSatirlar);
  const tools = faturaAraclariOlustur(opsiyonlar);

  const istemci = googleInteractionsIstemcisiOlustur(anahtar, opsiyonlar?.fetcher);
  let veri: Record<string, unknown> | null = null;
  try {
    const yanit = await istemci.interactions.create(
      {
        model: geminiFaturaModeli(),
        background: true,
        store: true,
        previous_interaction_id: temizOncekiId,
        system_instruction: googleFaturaUrunKartiIstemi(),
        input,
        tools,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: GOOGLE_FATURA_URUN_KARTI_SEMASI,
        },
      },
      { timeout_ms: faturaPrizZamanSiniri() },
    );
    veri = yanit && typeof yanit === "object" ? (yanit as unknown as Record<string, unknown>) : null;
  } catch (hata) {
    googleInteractionHatasiniFirlat(hata, "devam");
  }

  const interactionId = metinVeyaNull(veri?.id);
  if (!interactionId) throw new Error("OKUYUCU_CEVAP_VERMEDI");
  const status = metinVeyaNull(veri?.status) ?? "in_progress";
  return { interactionId, status };
}

function urunGrupAnahtari(kart: {
  brand: string | null;
  model: string | null;
  variant: string | null;
  title: string;
}): string {
  const marka = (kart.brand ?? "").trim().toLocaleLowerCase("tr-TR");
  const kod = (kart.model ?? "").trim().toLocaleLowerCase("tr-TR");
  const varyant = (kart.variant ?? "").trim().toLocaleLowerCase("tr-TR");
  if (marka && kod) {
    return `${marka}|${kod}|${varyant}`;
  }
  const baslik = kart.title.trim().toLocaleLowerCase("tr-TR");
  return `${marka}|${baslik}|${varyant}`;
}

export function googleFaturaDevamSatirAnahtari(satir: {
  brand: string | null;
  model: string | null;
  variant: string | null;
  title: string;
}): string {
  return urunGrupAnahtari(satir);
}

export function googleFaturaEksikDevamHedefleriSec(
  kartlar: readonly GoogleFaturaUrunKarti[],
  maksHedef = 18,
  denenenAnahtarlar?: ReadonlySet<string>,
): EksikGorselDevamSatiri[] {
  const gorulenGruplar = new Set<string>();
  const hedefler: EksikGorselDevamSatiri[] = [];
  for (const kart of kartlar) {
    if (kart.image_urls.length > 0) continue;
    const anahtar = urunGrupAnahtari(kart);
    if (denenenAnahtarlar?.has(anahtar)) continue;
    if (gorulenGruplar.has(anahtar)) continue;
    gorulenGruplar.add(anahtar);
    hedefler.push({
      row_id: kart.row_id,
      title: kart.title,
      brand: kart.brand,
      model: kart.model,
      barcode: kart.barcode,
      variant: kart.variant,
      size: kart.size,
      official_domain: kart.official_domain,
      official_product_url: kart.official_product_url,
    });
    if (hedefler.length >= maksHedef) break;
  }
  return hedefler;
}

export function googleFaturaKartlariBirlestir(
  mevcutKartlar: readonly GoogleFaturaUrunKarti[],
  yeniKartlar: readonly GoogleFaturaUrunKarti[],
): GoogleFaturaUrunKarti[] {
  if (!mevcutKartlar.length) return [...yeniKartlar];
  if (!yeniKartlar.length) return [...mevcutKartlar];

  const rowHaritasi = new Map<string, GoogleFaturaUrunKarti>();
  const grupHaritasi = new Map<string, GoogleFaturaUrunKarti>();
  for (const yeni of yeniKartlar) {
    if (yeni.image_urls.length > 0 || yeni.official_product_url) {
      rowHaritasi.set(yeni.row_id, yeni);
    }
    if (yeni.image_urls.length > 0) {
      const grup = urunGrupAnahtari(yeni);
      if (!grupHaritasi.has(grup)) {
        grupHaritasi.set(grup, yeni);
      }
    }
  }

  return mevcutKartlar.map((mevcut) => {
    if (mevcut.image_urls.length > 0) return mevcut;
    const eslesen = rowHaritasi.get(mevcut.row_id) ?? grupHaritasi.get(urunGrupAnahtari(mevcut));
    if (!eslesen) return mevcut;
    const gorseller = eslesen.image_urls.length > 0 ? eslesen.image_urls : mevcut.image_urls;
    const sayfa = eslesen.official_product_url ?? mevcut.official_product_url;
    const alanAdi = eslesen.official_domain ?? mevcut.official_domain;
    return {
      ...mevcut,
      official_domain: alanAdi,
      official_product_url: sayfa,
      selected_image_url: gorseller[0] ?? mevcut.selected_image_url,
      image_urls: gorseller,
      grounding_sources:
        eslesen.grounding_sources.length > 0 ? eslesen.grounding_sources : mevcut.grounding_sources,
      short_description: mevcut.short_description ?? eslesen.short_description,
      category: mevcut.category ?? eslesen.category,
    };
  });
}

export function googleFaturaKullanimBirlestir(
  onceki: GoogleFaturaKullanim,
  yeni: GoogleFaturaKullanim,
): GoogleFaturaKullanim {
  const aramaSorguSayisi = onceki.aramaSorguSayisi + yeni.aramaSorguSayisi;
  const aramaAsimMaliyetiUsd = Number((aramaSorguSayisi * GOOGLE_ARAMA_SORGU_BIRIM_USD).toFixed(6));
  const tokenMaliyetiUsd =
    onceki.tokenMaliyetiUsd !== null || yeni.tokenMaliyetiUsd !== null
      ? Number(((onceki.tokenMaliyetiUsd ?? 0) + (yeni.tokenMaliyetiUsd ?? 0)).toFixed(6))
      : null;
  return {
    saglayici: "gemini",
    model: yeni.model || onceki.model,
    generationId: yeni.generationId ?? onceki.generationId,
    maliyet: tokenMaliyetiUsd,
    tokenMaliyetiUsd,
    gercekMaliyet: null,
    girdiToken: onceki.girdiToken + yeni.girdiToken,
    onbellekGirdiToken: onceki.onbellekGirdiToken + yeni.onbellekGirdiToken,
    ciktiToken: onceki.ciktiToken + yeni.ciktiToken,
    akilToken: onceki.akilToken + yeni.akilToken,
    aracGirdiToken: onceki.aracGirdiToken + yeni.aracGirdiToken,
    toplamToken: onceki.toplamToken + yeni.toplamToken,
    aramaSorguSayisi,
    fileSearchSayisi: (onceki.fileSearchSayisi ?? 0) + (yeni.fileSearchSayisi ?? 0),
    urlContextSayisi: (onceki.urlContextSayisi ?? 0) + (yeni.urlContextSayisi ?? 0),
    aramaUcretsizKota: GOOGLE_ARAMA_AYLIK_UCRETSIZ_KOTA,
    aramaAsimMaliyetiUsd,
  };
}

export interface FaturaHizliOnizlemeSatiri {
  row_id: string;
  title: string;
  brand: string | null;
  model: string | null;
  variant: string | null;
  size: string | null;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
}

const GOOGLE_FATURA_HIZLI_ONIZLEME_SEMASI = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "row_id",
          "title",
          "brand",
          "model",
          "variant",
          "size",
          "quantity",
          "unit",
          "unit_price",
        ],
        properties: {
          row_id: { type: "string" },
          title: { type: "string" },
          brand: { type: ["string", "null"] },
          model: { type: ["string", "null"] },
          variant: { type: ["string", "null"] },
          size: { type: ["string", "null"] },
          quantity: { type: ["number", "null"] },
          unit: { type: ["string", "null"] },
          unit_price: { type: ["number", "null"] },
        },
      },
    },
  },
} as const;

const GOOGLE_FATURA_HIZLI_ONIZLEME_ISTEMI = [
  "Fatura veya irsaliye görselindeki ya da PDF belgesindeki satılabilir tüm ürün kalemlerini ilk satırdan son satıra sırasıyla hızlıca oku (row_id: \"1\"..\"N\").",
  "Kısaltılmış ürün adlarını sade ve anlaşılır Türkçe ürün adına (title) çevir; satırda varsa markayı (brand), stok/model kodunu (model), renk/deseni (variant), beden/ölçüyü (size), miktarı (quantity), birimi (unit) ve sayısal birim alış fiyatını (unit_price) çıkar.",
  "Kural 32 (Ticari Sır Kalkanı): Tedarikçi veya alıcı firma unvanı, şahıs adı, VKN, TCKN, vergi dairesi, IBAN, açık adres, cari kodu, ETTN, fatura numarası, seri, tarih, saat, irsaliye numarası, iskonto oranı ve ödeme vadesini kesinlikle yok say ve hiçbir metin alanına yazma; alış fiyatını title içine yazma.",
].join("\n");

const GOOGLE_FATURA_HIZLI_ONIZLEME_GIRIS_METNI =
  "Belgedeki tüm satılabilir ürün satırlarını hızlıca oku ve şemaya uygun JSON olarak döndür.";

export async function googleFaturaHizliSatirOnizle(
  fotograflar: string | string[],
  fetcher?: typeof fetch,
): Promise<FaturaHizliOnizlemeSatiri[]> {
  const liste = (Array.isArray(fotograflar) ? fotograflar : [fotograflar])
    .map((deger) => (typeof deger === "string" ? deger.trim() : ""))
    .filter(Boolean);
  if (!liste.length) return [];

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) return [];

  const input: Interactions.Content[] = [
    { type: "text", text: GOOGLE_FATURA_HIZLI_ONIZLEME_GIRIS_METNI },
    ...liste.map(dataUrlToInteractionPart),
  ];

  const istemci = googleInteractionsIstemcisiOlustur(anahtar, fetcher);
  try {
    const yanit = await istemci.interactions.create(
      {
        model: geminiFaturaOnizlemeModeli(),
        store: false,
        system_instruction: GOOGLE_FATURA_HIZLI_ONIZLEME_ISTEMI,
        input,
        generation_config: { thinking_level: "minimal" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: GOOGLE_FATURA_HIZLI_ONIZLEME_SEMASI,
        },
      },
      { timeout_ms: FATURA_HIZLI_ONIZLEME_ZAMAN_ASIMI_MS },
    );
    const veri =
      yanit && typeof yanit === "object" ? (yanit as unknown as Record<string, unknown>) : null;
    if (!veri) return [];
    const hamMetin = googleInteractionMetniniCikar(veri);
    const cozulen = jsonNesnesiniCoz(hamMetin);
    const hamItems = Array.isArray(cozulen?.items) ? cozulen.items : [];
    if (!hamItems.length) return [];

    const satirlar: FaturaHizliOnizlemeSatiri[] = [];
    hamItems.forEach((hamItem, sira) => {
      if (!hamItem || typeof hamItem !== "object" || Array.isArray(hamItem)) return;
      const temiz = kural32NesneTemizle(hamItem as Record<string, unknown>);
      const title = temizMetinVeyaNull(temiz.title);
      const model = temizUrunKoduVeyaNull(temiz.model);
      if (!title && !model) return;
      satirlar.push({
        row_id: metinVeyaNull(temiz.row_id) ?? String(sira + 1),
        title: title ?? model ?? "Ürün",
        brand: temizMetinVeyaNull(temiz.brand),
        model,
        variant: temizMetinVeyaNull(temiz.variant),
        size: temizMetinVeyaNull(temiz.size),
        quantity:
          typeof temiz.quantity === "number" && Number.isFinite(temiz.quantity) && temiz.quantity > 0
            ? temiz.quantity
            : null,
        unit: temizMetinVeyaNull(temiz.unit),
        unit_price:
          typeof temiz.unit_price === "number" &&
          Number.isFinite(temiz.unit_price) &&
          temiz.unit_price >= 0
            ? Number(temiz.unit_price.toFixed(2))
            : null,
      });
    });
    return satirlar;
  } catch (hata) {
    console.warn("[faturaPriz] Hızlı satır önizlemesi atlandı:", maskeliHataMesaji(hata));
    return [];
  }
}

export interface GoogleCanliAkisAnlikDurum {
  izleme: GoogleFaturaCanliIzleme;
  araKartlar: GoogleFaturaUrunKarti[];
  sonEventId: string | null;
  durum: string;
  tamamlandi: boolean;
}

export interface GoogleCanliInteractionBaslangici {
  interactionId: string;
  status: string;
  anlikDurum: GoogleCanliAkisAnlikDurum;
  izle: (onIlerleme: (anlik: GoogleCanliAkisAnlikDurum) => Promise<void> | void) => Promise<void>;
  kapat: () => Promise<void>;
}

function canliAkisUyumluFetcher(temelFetcher?: typeof fetch): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const aktifFetch = temelFetcher ?? globalThis.fetch;
    const yanit = await aktifFetch(input, init);
    if (!yanit.ok) return yanit;
    const istekAccept =
      (input instanceof Request ? input.headers.get("accept") : new Headers(init?.headers).get("accept")) ??
      "";
    const yanitTipi = (yanit.headers.get("content-type") ?? "").toLowerCase();
    if (!istekAccept.includes("text/event-stream") || yanitTipi.includes("text/event-stream")) {
      return yanit;
    }
    if (!yanitTipi.includes("application/json")) {
      return yanit;
    }
    const govde = (await yanit.clone().json().catch(() => null)) as Record<string, unknown> | null;
    const id = metinVeyaNull(govde?.id);
    if (!govde || !id) return yanit;
    const durum = metinVeyaNull(govde.status) ?? "in_progress";
    const sseMetin = [
      `data: ${JSON.stringify({
        event_id: "evt_json_uyum_1",
        event_type: "interaction.created",
        interaction: { ...govde, id, status: durum },
      })}`,
      "",
      ...(durum === "completed" || BASARISIZ_INTERACTION_DURUMLARI.has(durum)
        ? [
            `data: ${JSON.stringify({
              event_id: "evt_json_uyum_2",
              event_type: "interaction.completed",
              interaction: { ...govde, id, status: durum },
            })}`,
            "",
          ]
        : []),
      "data: [DONE]",
      "",
    ].join("\n");
    const basliklar = new Headers(yanit.headers);
    basliklar.set("Content-Type", "text/event-stream; charset=utf-8");
    return new Response(sseMetin, { status: yanit.status, headers: basliklar });
  };
}

class GoogleCanliOlayBiriktirici {
  interactionId = "";
  durum = "in_progress";
  sonEventId: string | null = null;
  tamamlandi = false;
  private dusunmeAdimlari = new Set<string>();
  private aramaSorgulari = new Set<string>();
  private incelenenSayfalar = new Set<string>();
  private metinParcalari = new Map<number, string>();
  private birikenAraKartlar: GoogleFaturaUrunKarti[] = [];

  private usageEkle(usageHam: unknown): void {
    if (!usageHam || typeof usageHam !== "object" || Array.isArray(usageHam)) return;
    const usage = usageHam as Record<string, unknown>;
    const thoughtTok = guvenliTokenSayisi(usage.total_thought_tokens ?? usage.thought_tokens);
    if (thoughtTok > 0 && this.dusunmeAdimlari.size === 0) {
      this.dusunmeAdimlari.add("thought:usage");
    }
    const groundingList = usage.grounding_tool_count;
    if (Array.isArray(groundingList)) {
      for (const oge of groundingList) {
        if (!oge || typeof oge !== "object") continue;
        const kayit = oge as { type?: unknown; count?: unknown };
        if (
          kayit.type === "google_search" &&
          typeof kayit.count === "number" &&
          Number.isFinite(kayit.count)
        ) {
          const hedef = Math.max(0, Math.trunc(kayit.count));
          for (let i = this.aramaSorgulari.size; i < hedef; i += 1) {
            this.aramaSorgulari.add(`grounding:${i + 1}`);
          }
        }
      }
    }
  }

  private blokIsle(indeksAnahtari: string, blokHam: unknown, metinIndeksi?: number): void {
    if (!blokHam || typeof blokHam !== "object" || Array.isArray(blokHam)) return;
    const blok = blokHam as Record<string, unknown>;
    const tip = metinVeyaNull(blok.type);
    if (!tip) return;

    if (tip === "thought" || tip === "thought_summary" || tip === "thought_signature") {
      this.dusunmeAdimlari.add(`thought:${indeksAnahtari}`);
      return;
    }
    if (tip === "file_search_call") {
      this.aramaSorgulari.add(`fs:${indeksAnahtari}`);
      return;
    }
    if (tip === "google_search_call") {
      const arg =
        blok.arguments && typeof blok.arguments === "object" && !Array.isArray(blok.arguments)
          ? (blok.arguments as Record<string, unknown>)
          : null;
      const sorgular = Array.isArray(arg?.queries)
        ? arg.queries.filter((q): q is string => typeof q === "string" && q.trim().length > 0)
        : typeof arg?.query === "string" && arg.query.trim()
          ? [arg.query.trim()]
          : [];
      if (sorgular.length > 0) {
        this.aramaSorgulari.delete(`gs:${indeksAnahtari}`);
        for (const sorgu of sorgular) {
          this.aramaSorgulari.add(`q:${sorgu.trim()}`);
        }
      } else {
        this.aramaSorgulari.add(`gs:${indeksAnahtari}`);
      }
      return;
    }
    if (tip === "url_context_call") {
      const arg =
        blok.arguments && typeof blok.arguments === "object" && !Array.isArray(blok.arguments)
          ? (blok.arguments as Record<string, unknown>)
          : null;
      if (Array.isArray(arg?.urls)) {
        for (const u of arg.urls) {
          if (typeof u === "string" && u.trim()) this.incelenenSayfalar.add(u.trim());
        }
      }
      return;
    }
    if ((tip === "url_context_result" || tip === "google_search_result") && Array.isArray(blok.result)) {
      for (const r of blok.result) {
        if (!r || typeof r !== "object") continue;
        const url = (r as { url?: unknown; uri?: unknown }).url ?? (r as { uri?: unknown }).uri;
        if (typeof url === "string" && url.trim()) this.incelenenSayfalar.add(url.trim());
      }
      return;
    }
    if (tip === "text" && typeof blok.text === "string" && blok.text.length > 0) {
      const sira = typeof metinIndeksi === "number" ? metinIndeksi : 0;
      this.metinParcalari.set(sira, (this.metinParcalari.get(sira) ?? "") + blok.text);
      this.metindenAraKartlariGuncelle();
      return;
    }
    if (Array.isArray(blok.content)) {
      for (const alt of blok.content) {
        this.blokIsle(indeksAnahtari, alt, metinIndeksi);
      }
    }
  }

  private metindenAraKartlariGuncelle(): void {
    const siraliAnahtarlar = [...this.metinParcalari.keys()].sort((a, b) => a - b);
    const birlesikMetin = siraliAnahtarlar.map((k) => this.metinParcalari.get(k) ?? "").join("");
    if (!birlesikMetin) return;
    const bulunan = googleFaturaMetindenAraKartlariCikar(birlesikMetin);
    if (bulunan.length >= this.birikenAraKartlar.length && bulunan.length > 0) {
      this.birikenAraKartlar = bulunan;
    }
  }

  private interactionKaydiniIsle(kayitHam: unknown): void {
    if (!kayitHam || typeof kayitHam !== "object" || Array.isArray(kayitHam)) return;
    const kayit = kayitHam as Record<string, unknown>;
    const id = metinVeyaNull(kayit.id);
    if (id) this.interactionId = id;
    const yeniDurum = metinVeyaNull(kayit.status);
    if (yeniDurum) {
      this.durum = yeniDurum;
      if (yeniDurum === "completed" || BASARISIZ_INTERACTION_DURUMLARI.has(yeniDurum)) {
        this.tamamlandi = true;
      }
    }
    this.usageEkle(kayit.usage);
    if (Array.isArray(kayit.steps)) {
      kayit.steps.forEach((adim, sira) => {
        this.blokIsle(String(sira), adim, sira);
      });
    }
  }

  olayIsle(olayHam: unknown): void {
    if (!olayHam || typeof olayHam !== "object" || Array.isArray(olayHam)) return;
    const olay = olayHam as Record<string, unknown>;
    const eventId = metinVeyaNull(olay.event_id);
    if (eventId) this.sonEventId = eventId;
    const tip = metinVeyaNull(olay.event_type);

    if (tip === "interaction.created") {
      this.interactionKaydiniIsle(olay.interaction);
      return;
    }
    if (tip === "interaction.completed") {
      this.tamamlandi = true;
      this.interactionKaydiniIsle(olay.interaction);
      return;
    }
    if (tip === "interaction.status_update") {
      const id = metinVeyaNull(olay.interaction_id);
      if (id) this.interactionId = id;
      const yeniDurum = metinVeyaNull(olay.status);
      if (yeniDurum) {
        this.durum = yeniDurum;
        if (yeniDurum === "completed" || BASARISIZ_INTERACTION_DURUMLARI.has(yeniDurum)) {
          this.tamamlandi = true;
        }
      }
      this.usageEkle(olay.usage);
      return;
    }
    if (tip === "step.start") {
      const sira = typeof olay.index === "number" && Number.isFinite(olay.index) ? olay.index : 0;
      this.blokIsle(String(sira), olay.step, sira);
      return;
    }
    if (tip === "step.delta") {
      const sira = typeof olay.index === "number" && Number.isFinite(olay.index) ? olay.index : 0;
      this.blokIsle(String(sira), olay.delta, sira);
      const meta =
        olay.metadata && typeof olay.metadata === "object" && !Array.isArray(olay.metadata)
          ? (olay.metadata as Record<string, unknown>)
          : null;
      this.usageEkle(meta?.total_usage);
      return;
    }
    if (tip === "step.stop") {
      this.usageEkle(olay.usage);
      this.usageEkle(olay.step_usage);
      return;
    }
    if (tip === "error") {
      this.tamamlandi = true;
    }
  }

  anlikDurum(): GoogleCanliAkisAnlikDurum {
    return {
      izleme: {
        dusunmeAdimiSayisi: this.dusunmeAdimlari.size,
        aramaSorguSayisi: this.aramaSorgulari.size,
        incelenenSayfaSayisi: this.incelenenSayfalar.size,
      },
      araKartlar: [...this.birikenAraKartlar],
      sonEventId: this.sonEventId,
      durum: this.durum,
      tamamlandi: this.tamamlandi,
    };
  }
}

async function canliInteractionAkisiAc(args: {
  anahtar: string;
  input: Interactions.Content[];
  previousInteractionId?: string;
  hataEtiketi: string;
  opsiyonlar?: {
    fetcher?: typeof fetch;
    fileSearchStoreNames?: string[];
    fileSearchMetadataFilter?: string;
  };
}): Promise<GoogleCanliInteractionBaslangici> {
  const tools = faturaAraclariOlustur(args.opsiyonlar);
  const uyumluFetch = canliAkisUyumluFetcher(args.opsiyonlar?.fetcher);
  const istemci = googleInteractionsIstemcisiOlustur(args.anahtar, uyumluFetch);
  const biriktirici = new GoogleCanliOlayBiriktirici();

  let iterator: AsyncIterator<Interactions.InteractionSSEEvent> | null = null;
  const iteratoruKapat = async () => {
    const mevcut = iterator;
    iterator = null;
    if (mevcut && typeof mevcut.return === "function") {
      try {
        await mevcut.return();
      } catch {
        return;
      }
    }
  };

  try {
    const akis = await istemci.interactions.create(
      {
        model: geminiFaturaModeli(),
        background: true,
        store: true,
        stream: true,
        ...(args.previousInteractionId
          ? { previous_interaction_id: args.previousInteractionId }
          : {}),
        system_instruction: googleFaturaUrunKartiIstemi(),
        input: args.input,
        tools,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: GOOGLE_FATURA_URUN_KARTI_SEMASI,
        },
      },
      { timeout_ms: FATURA_CANLI_AKIS_ZAMAN_SINIRI_MS },
    );

    iterator = akis[Symbol.asyncIterator]();
    const baslangicBitis = Date.now() + faturaPrizZamanSiniri();

    while (!biriktirici.interactionId) {
      const kalanMs = Math.max(250, baslangicBitis - Date.now());
      let zamanlayici: ReturnType<typeof setTimeout> | null = null;
      const sonraki = await Promise.race([
        iterator.next(),
        new Promise<never>((_, reject) => {
          zamanlayici = setTimeout(() => {
            const zamanHatasi = new Error("OKUYUCU_ZAMAN_ASIMI");
            zamanHatasi.name = "TimeoutError";
            reject(zamanHatasi);
          }, kalanMs);
        }),
      ]).finally(() => {
        if (zamanlayici) clearTimeout(zamanlayici);
      });

      if (sonraki.done) break;
      const hamOlay = sonraki.value as unknown as Record<string, unknown>;
      if (hamOlay?.event_type === "error" && !biriktirici.interactionId) {
        throw new Error("OKUYUCU_CEVAP_VERMEDI");
      }
      biriktirici.olayIsle(sonraki.value);
    }
  } catch (hata) {
    await iteratoruKapat();
    googleInteractionHatasiniFirlat(hata, args.hataEtiketi);
  }

  if (!biriktirici.interactionId) {
    await iteratoruKapat();
    throw new Error("OKUYUCU_CEVAP_VERMEDI");
  }

  const izle = async (
    onIlerleme: (anlik: GoogleCanliAkisAnlikDurum) => Promise<void> | void,
  ): Promise<void> => {
    let sonImza = "";
    const bildir = async () => {
      const anlik = biriktirici.anlikDurum();
      const imza = `${anlik.izleme.dusunmeAdimiSayisi}|${anlik.izleme.aramaSorguSayisi}|${anlik.izleme.incelenenSayfaSayisi}|${anlik.araKartlar.length}|${anlik.tamamlandi ? 1 : 0}`;
      if (imza === sonImza) return;
      sonImza = imza;
      await onIlerleme(anlik);
    };

    try {
      const ilkAnlik = biriktirici.anlikDurum();
      if (
        ilkAnlik.izleme.dusunmeAdimiSayisi > 0 ||
        ilkAnlik.izleme.aramaSorguSayisi > 0 ||
        ilkAnlik.izleme.incelenenSayfaSayisi > 0 ||
        ilkAnlik.araKartlar.length > 0
      ) {
        await bildir();
      }

      let yenidenBaglanmaSayisi = 0;
      while (!biriktirici.tamamlandi) {
        try {
          if (!iterator) {
            if (!biriktirici.sonEventId || yenidenBaglanmaSayisi >= 2) break;
            yenidenBaglanmaSayisi += 1;
            const devamAkisi = await istemci.interactions.get(
              biriktirici.interactionId,
              {
                stream: true,
                last_event_id: biriktirici.sonEventId,
              },
              { timeout_ms: FATURA_CANLI_AKIS_ZAMAN_SINIRI_MS },
            );
            iterator = devamAkisi[Symbol.asyncIterator]();
          }
          const parca = await iterator.next();
          if (parca.done) {
            await iteratoruKapat();
            if (biriktirici.tamamlandi || !biriktirici.sonEventId || yenidenBaglanmaSayisi >= 2) {
              break;
            }
            continue;
          }
          biriktirici.olayIsle(parca.value);
          await bildir();
        } catch (akisHatasi) {
          await iteratoruKapat();
          if (biriktirici.tamamlandi || !biriktirici.sonEventId || yenidenBaglanmaSayisi >= 2) {
            console.warn("[faturaPriz] Canlı akış izleme kapandı:", maskeliHataMesaji(akisHatasi));
            break;
          }
        }
      }
    } finally {
      await iteratoruKapat();
    }
  };

  return {
    interactionId: biriktirici.interactionId,
    status: biriktirici.durum,
    anlikDurum: biriktirici.anlikDurum(),
    izle,
    kapat: iteratoruKapat,
  };
}

export async function googleFaturaCanliAkisBaslat(
  fotograflar: string | string[],
  opsiyonlar?: {
    fetcher?: typeof fetch;
    fileSearchStoreNames?: string[];
    fileSearchMetadataFilter?: string;
  },
): Promise<GoogleCanliInteractionBaslangici> {
  const liste = (Array.isArray(fotograflar) ? fotograflar : [fotograflar])
    .map((deger) => (typeof deger === "string" ? deger.trim() : ""))
    .filter(Boolean);
  if (!liste.length) throw new Error("FOTOGRAFTA_YAZI_YOK");

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");

  const input: Interactions.Content[] = [
    { type: "text", text: GOOGLE_FATURA_GIRIS_METNI },
    ...liste.map(dataUrlToInteractionPart),
  ];

  return canliInteractionAkisiAc({
    anahtar,
    input,
    hataEtiketi: "canli-baslatma",
    opsiyonlar,
  });
}

export async function googleFaturaCanliDevamAkisBaslat(
  previousInteractionId: string,
  eksikSatirlar: readonly EksikGorselDevamSatiri[],
  opsiyonlar?: {
    fetcher?: typeof fetch;
    fileSearchStoreNames?: string[];
    fileSearchMetadataFilter?: string;
  },
): Promise<GoogleCanliInteractionBaslangici> {
  const temizOncekiId = typeof previousInteractionId === "string" ? previousInteractionId.trim() : "";
  if (!temizOncekiId || !eksikSatirlar.length) {
    throw new Error("OKUYUCU_EKSIK_CEVAP");
  }

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");

  return canliInteractionAkisiAc({
    anahtar,
    input: eksikGorselDevamInputOlustur(eksikSatirlar),
    previousInteractionId: temizOncekiId,
    hataEtiketi: "canli-devam",
    opsiyonlar,
  });
}

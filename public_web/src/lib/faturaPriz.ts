import { GoogleGenAI, type Interactions } from "@google/genai";
import { FATURA_MAKS_RESMI_GORSEL, gecerliHexRenk } from "@/lib/urunGorselZemini";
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
  geminiInteractionsAdresi,
  geminiPrizAktifMi,
  geminiPrizAnahtari,
} from "@/lib/faturaPrizAyarlari";

export {
  GEMINI_INTERACTIONS_REVIZYON,
  faturaPrizAnahtari,
  faturaPrizZamanSiniri,
  geminiFaturaModeli,
  geminiInteractionsAdresi,
  geminiPrizAktifMi,
  geminiPrizAnahtari,
};

export const GOOGLE_ARAMA_SORGU_BIRIM_USD = 0.014;
export const GOOGLE_ARAMA_AYLIK_UCRETSIZ_KOTA = 5_000;
const GEMINI_INTERACTION_SILME_ZAMAN_ASIMI_MS = 10_000;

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
  image_surface_color?: string | null;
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
          "image_surface_color",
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
              "Doğrulanan resmî üretici/marka sayfasındaki birincil orijinal tam boy ürün fotoğrafının tam https:// URL'si (küçük kırpılmış önizleme yerine orijinal tam boy fotoğraf adresi tercih edilir; resmî CDN adresleri korunur, // ile başlayanlar https:// olarak tamamlanır; logo, favicon, banner, ikon, SVG/ICO yasak); yoksa null.",
          },
          image_urls: {
            type: "array",
            description:
              "Doğrulanan aynı resmî ürün sayfasındaki en fazla 3 farklı orijinal tam boy ürün fotoğrafının tam https:// URL dizisi (1. ana ürün fotoğrafı + varsa 2. ve 3. farklı açı/galeri fotoğrafı; küçük kırpma parametreli ikon yerine tam boy fotoğraf URL'si tercih edilir; logo, ikon ve benzer/ilgili başka ürün fotoğrafları hariç); yoksa [].",
            items: { type: "string" },
          },
          image_surface_color: {
            type: ["string", "null"],
            description:
              "Doğrulanan resmî ürün sayfasında ürün görselinin sergilendiği sahnenin/kutunun gerçek arka plan rengi (#RRGGBB hex biçiminde; standart açık/beyaz resmî web sayfasıysa #FFFFFF veya ilgili açık hex, koyu sahneli resmî siteyse ilgili koyu #RRGGBB hex); resmî sayfa doğrulanamadıysa null.",
          },
        },
      },
    },
  },
} as const;

const GOOGLE_FATURA_URUN_KARTI_ISTEMI = [
  "Fatura veya irsaliye görsellerindeki ve PDF belgesindeki tüm satılabilir ürün kalemlerini ilk satırdan son satıra eksiksiz çıkar (row_id: \"1\"..\"N\") ve Google Search, url_context ve varsa file_search araçlarıyla üretici ürün kartlarını tek seferde oluştur.",
  "Çok markalı faturalarda hiçbir markayı ve sonraki satırları atlama; satırda açık marka basılı değilse fatura başlığındaki üretici unvanı veya stok/model kodlarının işaret ettiği ortak markayı ilgili satırların brand alanına yaz.",
  "Arama Disiplini: Önce her marka için resmî üretici sitesini veya markanın kendi resmî tek-marka online satış mağazasını (official_domain) tek seferde tespit et; aynı (brand, model, variant) ürünün farklı beden/ölçü (size) satırları için tekrar arama yapma, tek seferde doğruladığın resmî sayfa ve ürün fotoğraflarını tüm beden satırlarına uygula. Bulduğun seri/katalog/ürün sayfalarını ek arama yerine url_context ile oku; resmî izi bulunamayan yerel veya sitesiz ürünlerde en fazla 1 ek aramayla durup ilgili alanları null / [] bırak.",
  "Faturadaki sektörel kısaltmaları, renk/beden/ölçü kodlarını ve toptan stok kodlarını çözümleyerek tüketici dostu tam Türkçe ürün adını (title), varyantını (variant), ölçüsünü (size), kategorisini (category) ve açıklamasını (short_description) oluştur.",
  "Kural 32 (Ticari Sır Kalkanı): Üretici/toptancı ve esnaf VKN/TCKN, IBAN, adres, cari kodu, ETTN, fatura numarası, seri, tarih/saat, irsaliye, özel iskonto ve vade/çek/dipnot gibi ticari sırları kesinlikle yok say ve hiçbir metin alanında yer verme. Ürünün birim alış fiyatını sayısal değerle unit_price alanına, KDV hariç ara toplamı subtotal_amount, KDV tutarını vat_amount ve genel toplamı total_amount alanına yaz (yazmıyorsa null); alış fiyatını title veya short_description içine yazma.",
  "Kural 1 (Yalnızca Resmî Üretici veya Tek-Marka Resmî Mağaza): official_domain, official_product_url, selected_image_url ve image_urls alanlarını yalnızca Google Search ve url_context ile doğruladığın resmî üretici sitesinden veya markanın kendi resmî tek-marka online mağazasından seç; resmî sayfanın kullandığı ürün fotoğrafı CDN URL'lerini (// ile başlayanları https:// yaparak) koru. Pazaryeri, çok markalı rakip dükkân, toptancı, blog veya fiyat karşılaştırma sitelerini kesinlikle reddet.",
  "Kural 2 (Resmî Ürün veya Resmî Seri/Katalog Alt Sayfası): Ürünün tekil detay sayfası varsa onu, üretici ürünleri renk/kod bazında tek bir resmî seri veya ürün grubu katalog alt sayfasında sunuyorsa o resmî seri/katalog alt sayfasını official_product_url alanına yaz. Kök ana sayfayı (https://firma.com/) veya doğrulanmamış tahmini URL'yi asla yazma; doğrulanamazsa null bırak.",
  "Kural 3 (Aynı Resmî Sayfadan En Fazla 3 Orijinal Tam Boy Görsel ve Resmî Sahne Zemini): Ek arama yapmadan doğrulanan aynı resmî ürün sayfasındaki en fazla 3 farklı orijinal tam boy ürün fotoğrafını (1. ana fotoğraf + varsa 2. ve 3. farklı açı/galeri fotoğrafı; ?kirp=ok veya küçük thumbnail yerine sayfadaki tam boy orijinal görsel bağlantısını tercih ederek; logo, favicon, banner, ikon, SVG/ICO ve benzer/başka ürün fotoğrafları hariç) image_urls dizisine, 1. ana fotoğrafı selected_image_url alanına yaz. Resmî sayfada ürün fotoğrafının sergilendiği görsel kutusunun/sahnesinin arka plan rengini #RRGGBB hex biçiminde image_surface_color alanına yaz (standart açık/beyaz sayfaysa #FFFFFF veya açık kutu rengi, koyu sahneli resmî siteyse o koyu #RRGGBB rengi; resmî sayfa yoksa null). Gerçek ürün fotoğrafı yoksa selected_image_url alanını null ve image_urls alanını [] döndür.",
].join("\n");

const GOOGLE_FATURA_GIRIS_METNI =
  "Belgedeki tüm satılabilir ürün satırlarını eksiksiz oku ve sistem talimatındaki kurallara uyarak JSON şemasına uygun ürün kartlarını oluştur.";

export function googleFaturaUrunKartiIstemi(): string {
  const ozelTalimat = (process.env.GEMINI_FATURA_TALIMAT || "").trim();
  const temel = ozelTalimat || GOOGLE_FATURA_URUN_KARTI_ISTEMI;
  const ekTalimat = (process.env.GEMINI_FATURA_EK_TALIMAT || "").trim();
  return ekTalimat ? `${temel}\n${ekTalimat}` : temel;
}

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
    const imageSurfaceColor = officialDomain ? gecerliHexRenk(temiz.image_surface_color) : null;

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
      image_surface_color: imageSurfaceColor,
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

function googleInteractionAraKartlariCikar(veri: Record<string, unknown> | null): GoogleFaturaUrunKarti[] {
  if (!veri) return [];
  const hamMetin = googleInteractionMetniniCikar(veri);
  if (!hamMetin) return [];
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
    aramaUcretsizKota: GOOGLE_ARAMA_AYLIK_UCRETSIZ_KOTA,
    aramaAsimMaliyetiUsd,
  };
}

export async function googleFaturaInteractionBaslat(
  fotograflar: string | string[],
  opsiyonlar?: { fileSearchStoreNames?: string[] },
): Promise<{ interactionId: string; status: string }>;
export async function googleFaturaInteractionBaslat(
  fotograflar: string | string[],
  fetcher?: typeof fetch,
  opsiyonlar?: { fileSearchStoreNames?: string[] },
): Promise<{ interactionId: string; status: string }>;
export async function googleFaturaInteractionBaslat(
  fotograflar: string | string[],
  fetcherVeyaOpsiyonlar?: typeof fetch | { fileSearchStoreNames?: string[] },
  opsiyonlar?: { fileSearchStoreNames?: string[] },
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

  const tools: Interactions.Tool[] = [{ type: "google_search" }, { type: "url_context" }];
  const fileSearchStores = fileSearchStoreAdlari(secenekler);
  if (fileSearchStores.length) {
    tools.push({ type: "file_search", file_search_store_names: fileSearchStores });
  }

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
        generation_config: { thinking_level: "medium" },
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

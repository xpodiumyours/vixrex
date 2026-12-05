import { GoogleGenAI, type GoogleGenAIRequestOptions, type Interactions } from "@google/genai";
import { VARSAYILAN_FATURA_PRESET } from "@/lib/faturaPresetSozlesmesi";
import {
  alanAdiCikar,
  alanAdiEslesirMi,
  gecerliHttpsKaynakUrlMi,
  geminiGroundingBilgileriniCikar,
  googleKanitindanUrunSayfasiSec,
  gorselAdaylariniSuz,
  kanonikUrunSayfasiUrl,
  kural32MetinTemizle,
  kural32NesneTemizle,
  kural32UrunKoduTemizle,
} from "@/lib/faturaUrunHazirlama";
import {
  VARSAYILAN_PRIZ_ADRESI,
  GEMINI_INTERACTIONS_REVIZYON,
  geminiFaturaModeli,
  geminiInteractionsAdresi,
  geminiPrizAdresi,
  geminiPrizAnahtari,
  openRouterPrizAnahtari,
  geminiPrizAktifMi,
  faturaPrizAdresi,
  faturaPrizAnahtari,
  faturaPrizZamanSiniri,
  faturaPrizBasliklari,
} from "@/lib/faturaPrizAyarlari";

export {
  VARSAYILAN_PRIZ_ADRESI,
  GEMINI_INTERACTIONS_REVIZYON,
  geminiInteractionsAdresi,
  geminiPrizAnahtari,
  openRouterPrizAnahtari,
  geminiPrizAktifMi,
  faturaPrizAdresi,
  faturaPrizAnahtari,
  faturaPrizZamanSiniri,
  faturaPrizBasliklari,
};

function maskeliHataMesaji(hata: unknown): string {
  const ham = hata instanceof Error ? hata.message : String(hata ?? "");
  return ham
    .replace(/([?&]key=)[^&\s"']+/gi, "$1***")
    .replace(/(x-goog-api-key[:=]\s*)\S+/gi, "$1***")
    .replace(/(Bearer\s+)\S+/gi, "$1***")
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "***")
    .replace(/sk-or-[0-9A-Za-z_-]{6,}/g, "***")
    .slice(0, 300);
}

export function faturaOkumaPresetReferansi(): string {
  const ham = (process.env.OPENROUTER_PRESET || process.env.OPENROUTER_FATURA_PRESET || VARSAYILAN_FATURA_PRESET).trim();
  return ham.startsWith("@preset/") ? ham : `@preset/${ham}`;
}

function dataUrlToGeminiPart(url: string): Record<string, unknown> {
  const eslesme = /^data:([^;,]+)(?:;[^,]*)?;base64,([\s\S]+)$/.exec(url);
  if (eslesme) {
    return { inlineData: { mimeType: eslesme[1], data: eslesme[2] } };
  }
  return { fileData: { fileUri: url } };
}

function icerikParcasiniCevir(parca: unknown): Record<string, unknown> | null {
  if (typeof parca === "string") return { text: parca };
  if (!parca || typeof parca !== "object") return null;
  const o = parca as Record<string, unknown>;
  if (o.type === "text" && typeof o.text === "string") {
    return { text: o.text };
  }
  if (o.type === "image_url" && o.image_url && typeof o.image_url === "object") {
    const url = (o.image_url as Record<string, unknown>).url;
    if (typeof url === "string" && url) return dataUrlToGeminiPart(url);
  }
  if (o.type === "file" && o.file && typeof o.file === "object") {
    const fileData = (o.file as Record<string, unknown>).file_data;
    if (typeof fileData === "string" && fileData) return dataUrlToGeminiPart(fileData);
  }
  return null;
}

function mesajParcalarListesi(icerik: unknown): Array<Record<string, unknown>> {
  if (typeof icerik === "string") return icerik ? [{ text: icerik }] : [];
  if (!Array.isArray(icerik)) return [];
  return icerik.map(icerikParcasiniCevir).filter((p): p is Record<string, unknown> => p !== null);
}

export function geminiGovdesineCevir(govde: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(govde.contents) || !Array.isArray(govde.messages)) return govde;
  const contents: Array<{ role: string; parts: Array<Record<string, unknown>> }> = [];
  const systemParts: Array<Record<string, unknown>> = [];
  for (const mesaj of govde.messages) {
    if (!mesaj || typeof mesaj !== "object") continue;
    const m = mesaj as Record<string, unknown>;
    const parts = mesajParcalarListesi(m.content);
    if (!parts.length) continue;
    if (m.role === "system") {
      systemParts.push(...parts);
      continue;
    }
    contents.push({ role: m.role === "assistant" ? "model" : "user", parts });
  }
  const sonuc: Record<string, unknown> = { contents };
  if (systemParts.length) sonuc.systemInstruction = { parts: systemParts };
  const rf = govde.response_format as Record<string, unknown> | undefined;
  if (rf && typeof rf === "object") {
    const rfType = String(rf.type ?? "");
    if (rfType === "json_schema") {
      const jsonSchemaObj = rf.json_schema as Record<string, unknown> | undefined;
      const sema = jsonSchemaObj && typeof jsonSchemaObj === "object" ? jsonSchemaObj.schema : undefined;
      sonuc.generationConfig = {
        responseMimeType: "application/json",
        ...(sema && typeof sema === "object" ? { responseJsonSchema: sema } : {}),
      };
    } else if (rfType === "json_object") {
      sonuc.generationConfig = { responseMimeType: "application/json" };
    }
  }
  return sonuc;
}

async function geminiYanitiniOpenRouterBicimineCevir(yanit: Response): Promise<Response> {
  if (!yanit.ok || typeof yanit.clone !== "function") return yanit;
  const veri = (await yanit.clone().json().catch(() => null)) as Record<string, unknown> | null;
  if (!veri || !Array.isArray(veri.candidates) || Array.isArray(veri.choices)) return yanit;
  const aday = (veri.candidates[0] ?? {}) as Record<string, unknown>;
  const icerikNesnesi = (aday.content ?? {}) as Record<string, unknown>;
  const hamParcalar = Array.isArray(icerikNesnesi.parts) ? icerikNesnesi.parts : [];
  const metinParcalari = hamParcalar
    .filter((p): p is Record<string, unknown> =>
      Boolean(
        p &&
          typeof p === "object" &&
          typeof (p as Record<string, unknown>).text === "string" &&
          (p as Record<string, unknown>).thought !== true,
      ),
    )
    .map((p) => String(p.text));
  const icerik = metinParcalari.join("");
  const hamNeden = typeof aday.finishReason === "string" ? aday.finishReason : "STOP";
  const finishReason = hamNeden === "MAX_TOKENS" ? "length" : hamNeden === "STOP" ? "stop" : "content_filter";
  const usageMeta = (veri.usageMetadata ?? {}) as Record<string, unknown>;
  const openrouterYanit = {
    id: typeof veri.responseId === "string" ? veri.responseId : null,
    model: typeof veri.modelVersion === "string" ? veri.modelVersion : geminiFaturaModeli(),
    choices: [
      {
        finish_reason: finishReason,
        message: {
          content: icerik,
          ...(finishReason === "content_filter" && !icerik ? { refusal: hamNeden } : {}),
        },
      },
    ],
    usage: {
      prompt_tokens: Number(usageMeta.promptTokenCount ?? 0),
      completion_tokens: Number(usageMeta.candidatesTokenCount ?? 0),
      ...(usageMeta.thoughtsTokenCount !== undefined
        ? { completion_tokens_details: { reasoning_tokens: Number(usageMeta.thoughtsTokenCount ?? 0) } }
        : {}),
    },
  };
  return new Response(JSON.stringify(openrouterYanit), {
    status: yanit.status,
    statusText: yanit.statusText,
    headers: { "Content-Type": "application/json" },
  });
}

export async function faturaPrizIstegiGonder(govde: Record<string, unknown>): Promise<Response> {
  const anahtar = faturaPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");
  const geminiAktif = geminiPrizAktifMi();
  const istekGovdesi = geminiAktif ? geminiGovdesineCevir(govde) : govde;
  try {
    const yanit = await fetch(faturaPrizAdresi(), {
      method: "POST",
      headers: faturaPrizBasliklari(anahtar),
      body: JSON.stringify(istekGovdesi),
      signal: AbortSignal.timeout(faturaPrizZamanSiniri()),
    });
    return geminiAktif ? await geminiYanitiniOpenRouterBicimineCevir(yanit) : yanit;
  } catch (hata) {
    if (hata instanceof Error && ["TimeoutError", "AbortError"].includes(hata.name)) {
      throw new Error("OKUYUCU_ZAMAN_ASIMI");
    }
    throw new Error("OKUYUCU_CEVAP_VERMEDI", { cause: maskeliHataMesaji(hata) });
  }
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
  gercekMaliyet: null;
  girdiToken: number;
  ciktiToken: number;
  akilToken: number;
  aracGirdiToken: number;
  toplamToken: number;
  aramaSorguSayisi?: number;
}

export interface GoogleFaturaUrunKartlariSonucu {
  kartlar: GoogleFaturaUrunKarti[];
  kullanim: GoogleFaturaKullanim;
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
              "Ürünün Google araması ve sayfa okumasıyla doğrulandığı resmî üretici alan adı veya markanın kendi resmî tek-marka online mağaza alan adı (www. olmadan, ör. alize.gen.tr); doğrulanamadıysa null.",
          },
          official_product_url: {
            type: ["string", "null"],
            description:
              "Google arama ve url_context kanıtından alınan gerçek üretici/marka ürün detay sayfasının tam https:// adresi. Ana sayfa, blog, çok markalı rakip dükkân, pazaryeri veya vertexaisearch.cloud.google.com adresi yazılmaz; ürün sayfası bulunamazsa null döndür.",
          },
          selected_image_url: {
            type: ["string", "null"],
            description:
              "Doğrulanan üretici/marka ürün sayfasındaki birincil gerçek ürün fotoğrafının tam https:// URL'si (e-ticaret CDN adresleri korunur, // ile başlayan adresler https:// olarak tamamlanır; logo, favicon, banner, ikon, SVG/ICO yasak); yoksa null.",
          },
          image_urls: {
            type: "array",
            description:
              "Doğrulanan üretici/marka ürün sayfasındaki gerçek ürün fotoğraflarının tam https:// URL dizisi (e-ticaret CDN adresleri korunur); yoksa [].",
            items: { type: "string" },
          },
        },
      },
    },
  },
} as const;

const GOOGLE_FATURA_URUN_KARTI_ISTEMI = [
  "Fatura/irsaliye görsellerindeki veya PDF belgesindeki tüm satılabilir ürün kalemlerini eksiksiz çıkar ve her ürün için Google Search, urlContext ve varsa fileSearch araçlarını kullanarak üretici ürün kartını tek seferde oluştur.",
  "Çok markalı faturalarda ilk markadan sonraki markaları ve satırları asla atlama; faturada açık marka adı basılı değilse fatura başlığındaki üretici unvanı veya model kodlarının işaret ettiği ortak üreticiyi tespit edip ilgili satırların brand alanına yaz.",
  "Faturadaki sektörel kısaltmaları, renk/beden/ölçü kodlarını ve önekli/sonekli toptan stok kodlarının kök model numaralarını (ör. TEC0135 -> hem TEC0135 hem 0135, 167-1-3XL -> 167) bağlamından çözümleyerek Google Search ve urlContext ile ara; tüketici dostu tam Türkçe ürün adını (title), varyantını (variant), ölçüsünü (size) ve açıklamasını (short_description) oluştur.",
  "Üretici/toptancı ve esnaf VKN/TCKN, IBAN, adres, cari kodu, ETTN, fatura numarası, seri, saat, özel iskonto ve vade/çek/dipnot gibi ticari sırları kesinlikle yok say ve çıktıda yer verme.",
  "Ürünün birim alış fiyatını faturadan kâr marjı verisi olarak okuyup sayısal değerle unit_price alanına yaz (okunamazsa null); belgede basılı KDV hariç mal/hizmet ara toplamını subtotal_amount, KDV tutarını vat_amount ve genel toplamı total_amount alanına sayısal değerle yaz (belgede yazmıyorsa null); alış fiyatını title veya short_description alanlarına yazma.",
  "Kural 1 (Yalnızca Google Kanıtı ve Gerçek Üretici/Marka Mağazası): official_domain, official_product_url, selected_image_url ve image_urls alanlarını yalnızca Google Search ve urlContext ile gerçekten doğruladığın resmî üretici sitesinden veya markanın kendi resmî tek-marka online satış mağazasından (üreticinin kurumsal tanıtım sitesinde ürün kataloğu yoksa markanın kendi resmî tek-marka online mağazası kabul edilir) seç; bu resmî ürün sayfasının kullandığı e-ticaret CDN/medya ürün fotoğrafı URL'lerini (og:image, Product JSON-LD image ve ürün galerisi; // ile başlayanları https:// yaparak) aynen koru. Blog, rakip dükkân, toptancı, fiyat karşılaştırma sitesi veya pazaryeri sitelerini kesinlikle reddet. Faturada aynı model ve rengin farklı beden/ölçü (size) satırları varsa doğrulanan aynı resmî ürün sayfasını ve ürün fotoğraflarını tüm beden satırlarına eksiksiz yaz.",
  "Kural 2 (Kanıt Yoksa Uydurma Yok, Ana Sayfa Yazılmaz): Ürünün kendi detay sayfası üretici/marka sitesinde doğrulanamazsa tahmin yürütme ve karta kesinlikle firmanın ana sayfasını (https://firma.com/) veya kategori sayfasını yazma; official_product_url alanını null bırak.",
  "Kural 3 (Fotoğraf Yoksa Uydurma Yok): selected_image_url ve image_urls alanlarına yalnızca doğrulanan ürünün gerçek ürün fotoğraflarını yaz; logo, favicon, tema görseli, banner, ikon, SVG/ICO veya başka modelin fotoğrafını seçme. Gerçek ürün fotoğrafı bulunamazsa selected_image_url alanını null ve image_urls alanını [] döndür.",
].join("\n");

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

function tutarVeyaNull(deger: unknown): number | null {
  return typeof deger === "number" && Number.isFinite(deger) && deger >= 0
    ? Number(deger.toFixed(2))
    : null;
}

interface GoogleAlinti {
  url: string;
  startIndex: number | null;
  endIndex: number | null;
}

interface BaytAraligi {
  bas: number;
  bitis: number;
}

function googleJsonMetniniCozVeOfset(ham: string): {
  cozulen: Record<string, unknown>;
  jsonMetin: string;
  jsonBasBayt: number;
} | null {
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
        const basKarakter = ham.indexOf(aday);
        const jsonBasBayt = basKarakter > 0 ? Buffer.byteLength(ham.slice(0, basKarakter), "utf8") : 0;
        return { cozulen: cozulen as Record<string, unknown>, jsonMetin: aday, jsonBasBayt };
      }
    } catch {
      continue;
    }
  }
  return null;
}

function jsonBoslukAtla(metin: string, indeks: number): number {
  let i = indeks;
  while (i < metin.length) {
    const ch = metin[i];
    if (ch !== " " && ch !== "\t" && ch !== "\n" && ch !== "\r") break;
    i += 1;
  }
  return i;
}

function jsonStringAtla(metin: string, indeks: number): number {
  let i = indeks + 1;
  while (i < metin.length) {
    const ch = metin[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === '"') return i + 1;
    i += 1;
  }
  return metin.length;
}

function jsonDegerAtla(metin: string, indeks: number): number {
  const bas = jsonBoslukAtla(metin, indeks);
  if (bas >= metin.length) return bas;
  const ilk = metin[bas];
  if (ilk === '"') return jsonStringAtla(metin, bas);
  if (ilk !== "{" && ilk !== "[") {
    let i = bas;
    while (i < metin.length) {
      const ch = metin[i];
      if (ch === "," || ch === "}" || ch === "]" || ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
        break;
      }
      i += 1;
    }
    return i;
  }
  let derinlik = 0;
  let i = bas;
  while (i < metin.length) {
    const ch = metin[i];
    if (ch === '"') {
      i = jsonStringAtla(metin, i);
      continue;
    }
    if (ch === "{" || ch === "[") {
      derinlik += 1;
    } else if (ch === "}" || ch === "]") {
      derinlik -= 1;
      if (derinlik === 0) return i + 1;
    }
    i += 1;
  }
  return metin.length;
}

function jsonItemsBaytAraliklari(jsonMetin: string, jsonBasBayt: number): Array<BaytAraligi | null> {
  let i = jsonBoslukAtla(jsonMetin, 0);
  if (jsonMetin[i] !== "{") return [];
  i += 1;
  while (i < jsonMetin.length) {
    i = jsonBoslukAtla(jsonMetin, i);
    if (i >= jsonMetin.length || jsonMetin[i] === "}") return [];
    if (jsonMetin[i] !== '"') return [];
    const anahtarSon = jsonStringAtla(jsonMetin, i);
    let anahtar: string | null = null;
    try {
      const parsed = JSON.parse(jsonMetin.slice(i, anahtarSon));
      anahtar = typeof parsed === "string" ? parsed : null;
    } catch {
      return [];
    }
    i = jsonBoslukAtla(jsonMetin, anahtarSon);
    if (jsonMetin[i] !== ":") return [];
    i = jsonBoslukAtla(jsonMetin, i + 1);
    if (anahtar === "items" && jsonMetin[i] === "[") {
      i += 1;
      const araliklar: Array<BaytAraligi | null> = [];
      let sonKarakter = 0;
      let birikimliBayt = jsonBasBayt;
      const baytaCevir = (karakterIndeksi: number): number => {
        if (karakterIndeksi > sonKarakter) {
          birikimliBayt += Buffer.byteLength(jsonMetin.slice(sonKarakter, karakterIndeksi), "utf8");
          sonKarakter = karakterIndeksi;
        }
        return birikimliBayt;
      };
      while (i < jsonMetin.length) {
        i = jsonBoslukAtla(jsonMetin, i);
        if (i >= jsonMetin.length || jsonMetin[i] === "]") break;
        const ogeBas = i;
        const ogeBitis = jsonDegerAtla(jsonMetin, ogeBas);
        if (jsonMetin[ogeBas] === "{") {
          const bas = baytaCevir(ogeBas);
          const bitis = baytaCevir(ogeBitis);
          araliklar.push({ bas, bitis });
        } else {
          araliklar.push(null);
        }
        i = jsonBoslukAtla(jsonMetin, ogeBitis);
        if (jsonMetin[i] === ",") {
          i += 1;
          continue;
        }
        break;
      }
      return araliklar;
    }
    i = jsonBoslukAtla(jsonMetin, jsonDegerAtla(jsonMetin, i));
    if (jsonMetin[i] === ",") {
      i += 1;
      continue;
    }
    break;
  }
  return [];
}

function alintiAraliklaOrtusurMu(alinti: GoogleAlinti, aralik: BaytAraligi | null): boolean {
  if (!aralik) return false;
  if (alinti.startIndex !== null && alinti.endIndex !== null) {
    return alinti.endIndex > alinti.startIndex && alinti.startIndex < aralik.bitis && alinti.endIndex > aralik.bas;
  }
  if (alinti.startIndex !== null) {
    return alinti.startIndex >= aralik.bas && alinti.startIndex < aralik.bitis;
  }
  if (alinti.endIndex !== null) {
    return alinti.endIndex > aralik.bas && alinti.endIndex <= aralik.bitis;
  }
  return false;
}

function googleFaturaHamKartlariCoz(
  hamMetin: string,
  webUrller: string[],
  gorselUrller: string[],
  alintilar: readonly GoogleAlinti[] = [],
  okunanUrller: readonly string[] = [],
  aracKanitiVar = false,
): {
  kartlar: GoogleFaturaUrunKarti[];
  malBedeli: number | null;
  kdvTutari: number | null;
  belgeToplami: number | null;
} {
  const cozum = googleJsonMetniniCozVeOfset(hamMetin);
  const hamItems = Array.isArray(cozum?.cozulen.items) ? cozum.cozulen.items : [];
  if (!cozum || !hamItems.length) {
    return { kartlar: [], malBedeli: null, kdvTutari: null, belgeToplami: null };
  }

  const malBedeli = tutarVeyaNull(cozum.cozulen.subtotal_amount);
  const kdvTutari = tutarVeyaNull(cozum.cozulen.vat_amount);
  const belgeToplami = tutarVeyaNull(cozum.cozulen.total_amount);

  const cokSatirliMi = hamItems.length > 1;
  const itemAraliklari = alintilar.length
    ? jsonItemsBaytAraliklari(cozum.jsonMetin, cozum.jsonBasBayt)
    : [];
  void gorselUrller;
  void okunanUrller;
  const kanitliAlanlar = new Set(webUrller.map((u) => alanAdiCikar(u)).filter(Boolean));
  const kartlar: GoogleFaturaUrunKarti[] = [];

  hamItems.forEach((hamItem, sira) => {
    if (!hamItem || typeof hamItem !== "object" || Array.isArray(hamItem)) return;
    const temiz = kural32NesneTemizle(hamItem as Record<string, unknown>);
    const title = temizMetinVeyaNull(temiz.title);
    if (!title) return;

    const satirAraligi = itemAraliklari[sira] ?? null;
    const satirAlintiUrlleri = alintilar.length
      ? [
          ...new Set(
            alintilar
              .filter((alinti) => alintiAraliklaOrtusurMu(alinti, satirAraligi))
              .map((alinti) => alinti.url),
          ),
        ]
      : [];

    const hamGorseller = Array.isArray(temiz.image_urls) ? temiz.image_urls : [];
    const seciliGorselMetin = metinVeyaNull(temiz.selected_image_url);
    const adayAlan = alanAdiCikar(temiz.official_domain);
    const satirKanitAktif =
      aracKanitiVar || webUrller.length > 0 || okunanUrller.length > 0 || satirAlintiUrlleri.length > 0;
    const officialProductUrl = googleKanitindanUrunSayfasiSec({
      adaySayfa: temiz.official_product_url,
      tumKanitUrlleri: webUrller,
      satirKanitUrlleri: satirAlintiUrlleri,
      beklenenAlanAdi: adayAlan,
      aracKanitiVar: satirKanitAktif,
    });
    const officialDomain = officialProductUrl
      ? alanAdiCikar(officialProductUrl)
      : adayAlan && Array.from(kanitliAlanlar).some((k) => alanAdiEslesirMi(k, adayAlan))
        ? adayAlan
        : null;

    const imageUrls = officialProductUrl
      ? gorselAdaylariniSuz({
          adaylar: hamGorseller,
          seciliGorsel: seciliGorselMetin,
        })
      : [];

    const groundingSources = officialProductUrl
      ? [
          ...new Set([
            officialProductUrl,
            ...(cokSatirliMi ? satirAlintiUrlleri : webUrller)
              .map((u) => kanonikUrunSayfasiUrl(u)?.tamUrl ?? "")
              .filter((u) => Boolean(u) && alanAdiCikar(u) === officialDomain),
          ]),
        ]
      : [];

    kartlar.push({
      row_id: metinVeyaNull(temiz.row_id) ?? String(sira + 1),
      title,
      brand: temizMetinVeyaNull(temiz.brand),
      model: temizUrunKoduVeyaNull(temiz.model),
      barcode: metinVeyaNull(temiz.barcode),
      variant: temizMetinVeyaNull(temiz.variant),
      size: temizMetinVeyaNull(temiz.size),
      quantity:
        typeof temiz.quantity === "number" && Number.isFinite(temiz.quantity)
          ? temiz.quantity
          : null,
      unit: temizMetinVeyaNull(temiz.unit),
      unit_price:
        typeof temiz.unit_price === "number" && Number.isFinite(temiz.unit_price) && temiz.unit_price >= 0
          ? temiz.unit_price
          : null,
      category: temizMetinVeyaNull(temiz.category),
      short_description: temizMetinVeyaNull(temiz.short_description),
      official_domain: officialDomain,
      official_product_url: officialProductUrl,
      selected_image_url: imageUrls[0] ?? null,
      image_urls: imageUrls,
      grounding_sources: groundingSources,
    });
  });

  return { kartlar, malBedeli, kdvTutari, belgeToplami };
}

function googleFaturaYanitiniCoz(veri: unknown): GoogleFaturaUrunKarti[] {
  if (!veri || typeof veri !== "object") return [];
  const adaylar = (veri as { candidates?: unknown }).candidates;
  if (!Array.isArray(adaylar) || !adaylar.length) return [];
  const aday = adaylar[0];
  if (!aday || typeof aday !== "object") return [];
  const adayKaydi = aday as Record<string, unknown>;
  const icerik = adayKaydi.content as { parts?: unknown } | undefined;
  const parcalar = Array.isArray(icerik?.parts) ? icerik.parts : [];
  const hamMetin = parcalar
    .filter(
      (p): p is Record<string, unknown> =>
        Boolean(
          p &&
            typeof p === "object" &&
            typeof (p as Record<string, unknown>).text === "string" &&
            (p as Record<string, unknown>).thought !== true,
        ),
    )
    .map((p) => String(p.text))
    .join("");
  const { webUrller, okunanUrller, gorselUrller, aracKanitiVar } =
    geminiGroundingBilgileriniCikar(adayKaydi);
  return googleFaturaHamKartlariCoz(
    hamMetin,
    webUrller,
    gorselUrller,
    [],
    okunanUrller,
    aracKanitiVar,
  ).kartlar;
}

function guvenliTokenSayisi(deger: unknown): number {
  return typeof deger === "number" && Number.isFinite(deger) && deger >= 0 ? Math.trunc(deger) : 0;
}

function googleFaturaKullaniminiCoz(veri: Record<string, unknown> | null): GoogleFaturaKullanim {
  const hamMeta = veri?.usageMetadata;
  const meta =
    hamMeta && typeof hamMeta === "object" && !Array.isArray(hamMeta)
      ? (hamMeta as Record<string, unknown>)
      : null;
  const girdiToken = guvenliTokenSayisi(meta?.promptTokenCount);
  const ciktiToken = guvenliTokenSayisi(meta?.candidatesTokenCount);
  const akilToken = guvenliTokenSayisi(meta?.thoughtsTokenCount);
  const aracGirdiToken = guvenliTokenSayisi(meta?.toolUsePromptTokenCount);
  const hamToplam = guvenliTokenSayisi(meta?.totalTokenCount);
  const toplamToken = hamToplam > 0 ? hamToplam : girdiToken + ciktiToken + akilToken + aracGirdiToken;
  return {
    saglayici: "gemini",
    model: metinVeyaNull(veri?.modelVersion) ?? geminiFaturaModeli(),
    generationId: metinVeyaNull(veri?.responseId),
    maliyet: null,
    gercekMaliyet: null,
    girdiToken,
    ciktiToken,
    akilToken,
    aracGirdiToken,
    toplamToken,
  };
}

const GEMINI_INTERACTION_ZAMAN_ASIMI_MS = 30_000;
const GEMINI_INTERACTION_SILME_ZAMAN_ASIMI_MS = 10_000;

export type GoogleInteractionDurum =
  | { durum: "in_progress" }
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

function googleInteractionIstekSecenekleri(timeoutMs: number): GoogleGenAIRequestOptions {
  return {
    timeout_ms: timeoutMs,
    retries: { strategy: "none" },
  };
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

function googleInteractionUrlTopla(
  deger: unknown,
  ekleWeb: (ham: unknown) => void,
  ekleGorsel: (ham: unknown, kaynakSayfa?: unknown) => void,
  urlContextMi = false,
): void {
  if (typeof deger === "string") {
    if (/\.(?:png|jpe?g|webp|avif|gif|svg|ico)(?:\?.*)?$/i.test(deger)) {
      if (/\.(?:png|jpe?g|webp|avif|gif)(?:\?.*)?$/i.test(deger)) ekleGorsel(deger, deger);
    } else {
      ekleWeb(deger);
    }
    return;
  }
  if (Array.isArray(deger)) {
    for (const oge of deger) googleInteractionUrlTopla(oge, ekleWeb, ekleGorsel, urlContextMi);
    return;
  }
  if (!deger || typeof deger !== "object") return;
  const o = deger as Record<string, unknown>;
  if (urlContextMi) {
    if (o.is_error === true) return;
    if (o.status !== undefined && o.status !== null) {
      if (typeof o.status !== "string") return;
      const durum = o.status.trim().toLowerCase();
      if (durum !== "success" && durum !== "url_retrieval_status_success") return;
    }
  }
  const satirKaynakSayfa =
    o.sourceUri ?? o.source_url ?? o.retrievedUrl ?? o.retrieved_url ?? o.url ?? o.uri;
  for (const alan of ["url", "uri", "retrieved_url", "retrievedUrl", "source_url", "sourceUri"]) {
    if (typeof o[alan] === "string") {
      googleInteractionUrlTopla(o[alan], ekleWeb, ekleGorsel, urlContextMi);
    }
  }
  for (const alan of ["image_url", "imageUrl", "imageUri"]) {
    if (typeof o[alan] === "string") ekleGorsel(o[alan], satirKaynakSayfa);
  }
  for (const alan of ["result", "results", "urls", "items"]) {
    if (o[alan] !== undefined) googleInteractionUrlTopla(o[alan], ekleWeb, ekleGorsel, urlContextMi);
  }
}

function metinBloguAlintilariniTopla(
  blok: Record<string, unknown>,
  baytOfseti: number,
  ekleWeb: (ham: unknown) => void,
  alintilar: GoogleAlinti[],
): void {
  if (!Array.isArray(blok.annotations)) return;
  for (const hamAlinti of blok.annotations) {
    if (!hamAlinti || typeof hamAlinti !== "object") continue;
    const alinti = hamAlinti as Record<string, unknown>;
    const tip = typeof alinti.type === "string" ? alinti.type : "";
    const url = metinVeyaNull(alinti.url);
    if (!url || (tip && tip !== "url_citation")) continue;
    if (!gecerliHttpsKaynakUrlMi(url)) continue;
    ekleWeb(url);
    const startIndex =
      typeof alinti.start_index === "number" &&
      Number.isFinite(alinti.start_index) &&
      alinti.start_index >= 0
        ? Math.trunc(alinti.start_index) + baytOfseti
        : null;
    const endIndex =
      typeof alinti.end_index === "number" &&
      Number.isFinite(alinti.end_index) &&
      alinti.end_index >= 0
        ? Math.trunc(alinti.end_index) + baytOfseti
        : null;
    alintilar.push({ url, startIndex, endIndex });
  }
}

function googleInteractionGroundingCikar(veri: Record<string, unknown>): {
  webUrller: string[];
  okunanUrller: string[];
  gorselUrller: string[];
  alintilar: GoogleAlinti[];
  aracKanitiVar: boolean;
} {
  const webUrller: string[] = [];
  const okunanUrller: string[] = [];
  const gorselUrller: string[] = [];
  const alintilar: GoogleAlinti[] = [];
  let aracAdimiGoruldu = false;
  const ekleWeb = (ham: unknown) => {
    const uri = metinVeyaNull(ham);
    if (uri && gecerliHttpsKaynakUrlMi(uri) && !webUrller.includes(uri)) {
      webUrller.push(uri);
    }
  };
  const ekleOkunan = (ham: unknown) => {
    const uri = metinVeyaNull(ham);
    ekleWeb(uri);
    if (uri && gecerliHttpsKaynakUrlMi(uri) && !okunanUrller.includes(uri)) {
      okunanUrller.push(uri);
    }
  };
  const ekleGorsel = (ham: unknown) => {
    const uri = metinVeyaNull(ham);
    if (uri && gecerliHttpsKaynakUrlMi(uri) && !gorselUrller.includes(uri)) {
      gorselUrller.push(uri);
    }
  };
  const kokGrounding = geminiGroundingBilgileriniCikar(veri);
  kokGrounding.webUrller.forEach(ekleWeb);
  kokGrounding.okunanUrller.forEach(ekleOkunan);
  kokGrounding.gorselUrller.forEach(ekleGorsel);
  if (kokGrounding.aracKanitiVar) aracAdimiGoruldu = true;

  const steps = Array.isArray(veri.steps) ? veri.steps : [];
  const outputs = Array.isArray(veri.outputs) ? veri.outputs : [];
  let stepsMetinBulundu = false;
  let stepsBaytOfseti = 0;

  const aracTipiKanitMi = (tip: string, kayit: Record<string, unknown>): boolean =>
    tip === "google_search_call" ||
    (tip === "google_search_result" && kayit.is_error !== true) ||
    tip === "file_search_call" ||
    (tip === "file_search_result" && kayit.is_error !== true);

  for (const blok of steps) {
    if (!blok || typeof blok !== "object") continue;
    const kayit = blok as Record<string, unknown>;
    const altGrounding = geminiGroundingBilgileriniCikar(kayit);
    altGrounding.webUrller.forEach(ekleWeb);
    altGrounding.okunanUrller.forEach(ekleOkunan);
    altGrounding.gorselUrller.forEach(ekleGorsel);
    if (altGrounding.aracKanitiVar) aracAdimiGoruldu = true;
    const tip = typeof kayit.type === "string" ? kayit.type : "";
    if (aracTipiKanitMi(tip, kayit)) aracAdimiGoruldu = true;
    if (tip === "model_output" && Array.isArray(kayit.content)) {
      for (const icerikBlogu of kayit.content) {
        if (!icerikBlogu || typeof icerikBlogu !== "object") continue;
        const b = icerikBlogu as Record<string, unknown>;
        if (b.type === "text" && typeof b.text === "string") {
          stepsMetinBulundu = true;
          metinBloguAlintilariniTopla(b, stepsBaytOfseti, ekleWeb, alintilar);
          stepsBaytOfseti += Buffer.byteLength(b.text, "utf8");
        }
      }
      continue;
    }
    if (
      tip === "google_search_result" ||
      tip === "url_context_result" ||
      tip === "url_context"
    ) {
      if (tip === "url_context_result" && kayit.is_error === true) continue;
      const urlCtxMi = tip === "url_context_result" || tip === "url_context";
      googleInteractionUrlTopla(
        kayit,
        urlCtxMi ? ekleOkunan : ekleWeb,
        ekleGorsel,
        urlCtxMi,
      );
    }
  }

  let outputsBaytOfseti = 0;
  for (const blok of outputs) {
    if (!blok || typeof blok !== "object") continue;
    const kayit = blok as Record<string, unknown>;
    const altGrounding = geminiGroundingBilgileriniCikar(kayit);
    altGrounding.webUrller.forEach(ekleWeb);
    altGrounding.okunanUrller.forEach(ekleOkunan);
    altGrounding.gorselUrller.forEach(ekleGorsel);
    if (altGrounding.aracKanitiVar) aracAdimiGoruldu = true;
    const tip = typeof kayit.type === "string" ? kayit.type : "";
    if (aracTipiKanitMi(tip, kayit)) aracAdimiGoruldu = true;
    if (!stepsMetinBulundu && tip === "text" && typeof kayit.text === "string") {
      metinBloguAlintilariniTopla(kayit, outputsBaytOfseti, ekleWeb, alintilar);
      outputsBaytOfseti += Buffer.byteLength(kayit.text, "utf8");
      continue;
    }
    if (
      tip === "google_search_result" ||
      tip === "url_context_result" ||
      tip === "url_context"
    ) {
      if (tip === "url_context_result" && kayit.is_error === true) continue;
      const urlCtxMi = tip === "url_context_result" || tip === "url_context";
      googleInteractionUrlTopla(
        kayit,
        urlCtxMi ? ekleOkunan : ekleWeb,
        ekleGorsel,
        urlCtxMi,
      );
    }
  }
  const aracKanitiVar =
    aracAdimiGoruldu ||
    webUrller.length > 0 ||
    okunanUrller.length > 0 ||
    gorselUrller.length > 0 ||
    alintilar.length > 0;
  return { webUrller, okunanUrller, gorselUrller, alintilar, aracKanitiVar };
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
  const steps = Array.isArray(veri.steps) ? veri.steps : [];
  const stepSonuc = googleSearchCallSorgulariniSay(steps);
  if (stepSonuc.bulundu) return stepSonuc.sayi;
  const outputs = Array.isArray(veri.outputs) ? veri.outputs : [];
  return googleSearchCallSorgulariniSay(outputs).sayi;
}

function geminiTahminiTokenMaliyeti(
  model: string,
  tokenlar: {
    girdiToken: number;
    ciktiToken: number;
    akilToken: number;
    aracGirdiToken: number;
    toplamToken: number;
  },
): number | null {
  if (!model.trim().toLowerCase().startsWith("gemini-4-hydrogen") || tokenlar.toplamToken <= 0) {
    return null;
  }
  const ham =
    ((tokenlar.girdiToken + tokenlar.aracGirdiToken) * 1.5 +
      (tokenlar.ciktiToken + tokenlar.akilToken) * 7.5) /
    1_000_000;
  return Number(ham.toFixed(6));
}

function googleInteractionKullaniminiCoz(veri: Record<string, unknown> | null): GoogleFaturaKullanim {
  const aramaSorguSayisi = googleInteractionAramaSorguSayisi(veri);
  const hamUsage = veri?.usage;
  if (!hamUsage || typeof hamUsage !== "object" || Array.isArray(hamUsage)) {
    const fallback = googleFaturaKullaniminiCoz(veri);
    const model = metinVeyaNull(veri?.model) ?? fallback.model;
    return {
      ...fallback,
      model,
      generationId: metinVeyaNull(veri?.id) ?? fallback.generationId,
      maliyet: geminiTahminiTokenMaliyeti(model, fallback),
      aramaSorguSayisi,
    };
  }
  const usage = hamUsage as Record<string, unknown>;
  const girdiToken = guvenliTokenSayisi(usage.total_input_tokens ?? usage.input_tokens);
  const ciktiToken = guvenliTokenSayisi(usage.total_output_tokens ?? usage.output_tokens);
  const akilToken = guvenliTokenSayisi(usage.total_thought_tokens ?? usage.thought_tokens);
  const aracGirdiToken = guvenliTokenSayisi(usage.total_tool_use_tokens ?? usage.tool_use_tokens);
  const hamToplam = guvenliTokenSayisi(usage.total_tokens);
  const toplamToken = hamToplam > 0 ? hamToplam : girdiToken + ciktiToken + akilToken + aracGirdiToken;
  const model = metinVeyaNull(veri?.model) ?? metinVeyaNull(veri?.modelVersion) ?? geminiFaturaModeli();
  return {
    saglayici: "gemini",
    model,
    generationId: metinVeyaNull(veri?.id) ?? metinVeyaNull(veri?.responseId),
    maliyet: geminiTahminiTokenMaliyeti(model, {
      girdiToken,
      ciktiToken,
      akilToken,
      aracGirdiToken,
      toplamToken,
    }),
    gercekMaliyet: null,
    girdiToken,
    ciktiToken,
    akilToken,
    aracGirdiToken,
    toplamToken,
    aramaSorguSayisi,
  };
}

async function googleInteractionOlustur(
  anahtar: string,
  params: {
    input: Interactions.Content[];
    tools: Interactions.Tool[];
    thinkingLevel: "low" | "medium";
    schema: unknown;
  },
  fetcher?: typeof fetch,
): Promise<{ interactionId: string; status: string }> {
  const istemci = googleInteractionsIstemcisiOlustur(anahtar, fetcher);
  let veri: Record<string, unknown> | null = null;
  for (let deneme = 0; deneme <= 2; deneme += 1) {
    try {
      const yanit = await istemci.interactions.create(
        {
          model: geminiFaturaModeli(),
          background: true,
          store: true,
          input: params.input,
          tools: params.tools,
          generation_config: { thinking_level: params.thinkingLevel },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: params.schema,
          },
        },
        googleInteractionIstekSecenekleri(GEMINI_INTERACTION_ZAMAN_ASIMI_MS),
      );
      veri = yanit && typeof yanit === "object" ? (yanit as unknown as Record<string, unknown>) : null;
      break;
    } catch (hata) {
      if (hataDurumKodu(hata) === 500 && deneme < 2) {
        const temelBeklemeMs = 1000 * 2 ** deneme;
        const rastgelePayMs = Math.floor(Math.random() * 250);
        await new Promise((coz) => setTimeout(coz, temelBeklemeMs + rastgelePayMs));
        continue;
      }
      googleInteractionHatasiniFirlat(hata, "baslatma");
    }
  }

  const interactionId = metinVeyaNull(veri?.id);
  if (!interactionId) throw new Error("OKUYUCU_CEVAP_VERMEDI");
  const status = metinVeyaNull(veri?.status) ?? "in_progress";
  return { interactionId, status };
}

type GoogleInteractionGetSonuc =
  | { durum: "in_progress" }
  | { durum: "failed"; hata: string }
  | { durum: "completed"; veri: Record<string, unknown> };

async function googleInteractionGetir(
  interactionId: string,
  fetcher?: typeof fetch,
): Promise<GoogleInteractionGetSonuc> {
  const temizId = typeof interactionId === "string" ? interactionId.trim() : "";
  if (!temizId) return { durum: "failed", hata: "OKUYUCU_ISLEMI_TAMAMLANMADI" };

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");

  const istemci = googleInteractionsIstemcisiOlustur(anahtar, fetcher);
  let veri: Record<string, unknown> | null = null;
  try {
    const yanit = await istemci.interactions.get(
      temizId,
      undefined,
      googleInteractionIstekSecenekleri(GEMINI_INTERACTION_ZAMAN_ASIMI_MS),
    );
    veri = yanit && typeof yanit === "object" ? (yanit as unknown as Record<string, unknown>) : null;
  } catch (hata) {
    googleInteractionHatasiniFirlat(hata, "durum");
  }

  if (!veri) return { durum: "failed", hata: "OKUYUCU_EKSIK_CEVAP" };

  const status = metinVeyaNull(veri.status);
  if (status === "in_progress" || status === "queued") {
    return { durum: "in_progress" };
  }
  if (status && BASARISIZ_INTERACTION_DURUMLARI.has(status)) {
    return { durum: "failed", hata: "OKUYUCU_ISLEMI_TAMAMLANMADI" };
  }
  if (status !== "completed") {
    return { durum: "failed", hata: "OKUYUCU_EKSIK_CEVAP" };
  }
  return { durum: "completed", veri };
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
    { type: "text", text: googleFaturaUrunKartiIstemi() },
    ...liste.map(dataUrlToInteractionPart),
  ];

  const tools: Interactions.Tool[] = [{ type: "google_search" }, { type: "url_context" }];
  const fileSearchStores = fileSearchStoreAdlari(secenekler);
  if (fileSearchStores.length) {
    tools.push({ type: "file_search", file_search_store_names: fileSearchStores });
  }

  return googleInteractionOlustur(
    anahtar,
    {
      input,
      tools,
      thinkingLevel: "medium",
      schema: GOOGLE_FATURA_URUN_KARTI_SEMASI,
    },
    fetcher,
  );
}

export async function googleFaturaInteractionDurumOku(
  interactionId: string,
  fetcher?: typeof fetch,
): Promise<GoogleInteractionDurum> {
  const sonuc = await googleInteractionGetir(interactionId, fetcher);
  if (sonuc.durum !== "completed") return sonuc;

  const hamMetin = googleInteractionMetniniCikar(sonuc.veri);
  const { webUrller, okunanUrller, gorselUrller, alintilar, aracKanitiVar } =
    googleInteractionGroundingCikar(sonuc.veri);
  const cozulmus = googleFaturaHamKartlariCoz(
    hamMetin,
    webUrller,
    gorselUrller,
    alintilar,
    okunanUrller,
    aracKanitiVar,
  );
  const kullanim = googleInteractionKullaniminiCoz(sonuc.veri);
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
    await istemci.interactions.delete(
      temizId,
      undefined,
      googleInteractionIstekSecenekleri(GEMINI_INTERACTION_SILME_ZAMAN_ASIMI_MS),
    );
  } catch {
    return;
  }
}

export async function googleFaturaUrunKartlariVeKullanimUret(
  fotograflar: string | string[],
  opsiyonlar?: { fileSearchStoreNames?: string[] },
): Promise<GoogleFaturaUrunKartlariSonucu>;
export async function googleFaturaUrunKartlariVeKullanimUret(
  fotograflar: string | string[],
  fetcher?: typeof fetch,
  opsiyonlar?: { fileSearchStoreNames?: string[] },
): Promise<GoogleFaturaUrunKartlariSonucu>;
export async function googleFaturaUrunKartlariVeKullanimUret(
  fotograflar: string | string[],
  fetcherVeyaOpsiyonlar?: typeof fetch | { fileSearchStoreNames?: string[] },
  opsiyonlar?: { fileSearchStoreNames?: string[] },
): Promise<GoogleFaturaUrunKartlariSonucu> {
  const fetcher =
    typeof fetcherVeyaOpsiyonlar === "function" ? fetcherVeyaOpsiyonlar : globalThis.fetch;
  const secenekler =
    typeof fetcherVeyaOpsiyonlar === "object" && fetcherVeyaOpsiyonlar !== null
      ? fetcherVeyaOpsiyonlar
      : opsiyonlar;

  const liste = (Array.isArray(fotograflar) ? fotograflar : [fotograflar])
    .map((deger) => (typeof deger === "string" ? deger.trim() : ""))
    .filter(Boolean);
  if (!liste.length) return { kartlar: [], kullanim: googleFaturaKullaniminiCoz(null) };

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");

  const parcalar = [{ text: googleFaturaUrunKartiIstemi() }, ...liste.map(dataUrlToGeminiPart)];

  const tools: Array<Record<string, unknown>> = [{ googleSearch: {} }, { urlContext: {} }];
  const fileSearchStores = fileSearchStoreAdlari(secenekler);
  if (fileSearchStores.length) {
    tools.push({ fileSearch: { fileSearchStoreNames: fileSearchStores } });
  }

  let yanit: Response;
  const hedefAdres = geminiPrizAktifMi() ? faturaPrizAdresi() : geminiPrizAdresi();
  try {
    yanit = await fetcher(hedefAdres, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": anahtar,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: parcalar }],
        tools,
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
          responseJsonSchema: GOOGLE_FATURA_URUN_KARTI_SEMASI,
        },
      }),
      signal: AbortSignal.timeout(faturaPrizZamanSiniri()),
    });
  } catch (hata) {
    if (hata instanceof Error && ["TimeoutError", "AbortError"].includes(hata.name)) {
      throw new Error("OKUYUCU_ZAMAN_ASIMI");
    }
    throw new Error("OKUYUCU_CEVAP_VERMEDI", { cause: maskeliHataMesaji(hata) });
  }

  if (!yanit.ok) {
    const hamHata = typeof yanit.text === "function" ? await yanit.text().catch(() => "") : "";
    const temizHata = maskeliHataMesaji(hamHata);
    console.warn("[faturaPriz] Gemini yanıt hatası:", { status: yanit.status, body: temizHata });
    throw new Error("OKUYUCU_CEVAP_VERMEDI");
  }

  const veri = (await yanit.json().catch(() => null)) as Record<string, unknown> | null;
  return {
    kartlar: googleFaturaYanitiniCoz(veri),
    kullanim: googleFaturaKullaniminiCoz(veri),
  };
}

export async function googleFaturaUrunKartlariUret(
  fotograflar: string | string[],
  opsiyonlar?: { fileSearchStoreNames?: string[] },
): Promise<GoogleFaturaUrunKarti[]>;
export async function googleFaturaUrunKartlariUret(
  fotograflar: string | string[],
  fetcher?: typeof fetch,
  opsiyonlar?: { fileSearchStoreNames?: string[] },
): Promise<GoogleFaturaUrunKarti[]>;
export async function googleFaturaUrunKartlariUret(
  fotograflar: string | string[],
  fetcherVeyaOpsiyonlar?: typeof fetch | { fileSearchStoreNames?: string[] },
  opsiyonlar?: { fileSearchStoreNames?: string[] },
): Promise<GoogleFaturaUrunKarti[]> {
  const sonuc =
    typeof fetcherVeyaOpsiyonlar === "function"
      ? await googleFaturaUrunKartlariVeKullanimUret(fotograflar, fetcherVeyaOpsiyonlar, opsiyonlar)
      : await googleFaturaUrunKartlariVeKullanimUret(fotograflar, fetcherVeyaOpsiyonlar);
  return sonuc.kartlar;
}

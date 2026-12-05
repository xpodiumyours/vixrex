import { GoogleGenAI, type GoogleGenAIRequestOptions, type Interactions } from "@google/genai";
import { VARSAYILAN_FATURA_PRESET } from "@/lib/faturaPresetSozlesmesi";
import {
  aciklamayaFaturaRengiEkle,
  alanAdiCikar,
  faturaRenginiCoz,
  geminiGroundingBilgileriniCikar,
  gorselAdaylariniSuz,
  kilitliResmiAlanAdiSec,
  kural32MetinTemizle,
  kural32NesneTemizle,
  kural32UrunKoduTemizle,
  resmiAlanAdiUygunMu,
  TURKIYE_FATURA_KISALTMA_TALIMATI,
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
  const veri = await yanit.clone().json().catch(() => null) as Record<string, unknown> | null;
  if (!veri || !Array.isArray(veri.candidates) || Array.isArray(veri.choices)) return yanit;
  const aday = (veri.candidates[0] ?? {}) as Record<string, unknown>;
  const icerikNesnesi = (aday.content ?? {}) as Record<string, unknown>;
  const hamParcalar = Array.isArray(icerikNesnesi.parts) ? icerikNesnesi.parts : [];
  const metinParcalari = hamParcalar
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object" && typeof (p as Record<string, unknown>).text === "string" && (p as Record<string, unknown>).thought !== true))
    .map((p) => String(p.text));
  const icerik = metinParcalari.join("");
  const hamNeden = typeof aday.finishReason === "string" ? aday.finishReason : "STOP";
  const finishReason = hamNeden === "MAX_TOKENS" ? "length" : hamNeden === "STOP" ? "stop" : "content_filter";
  const usageMeta = (veri.usageMetadata ?? {}) as Record<string, unknown>;
  const openrouterYanit = {
    id: typeof veri.responseId === "string" ? veri.responseId : null,
    model: typeof veri.modelVersion === "string" ? veri.modelVersion : geminiFaturaModeli(),
    choices: [{
      finish_reason: finishReason,
      message: {
        content: icerik,
        ...(finishReason === "content_filter" && !icerik ? { refusal: hamNeden } : {}),
      },
    }],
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
              "Ürünün doğrulandığı resmî üretici/marka alan adı (www. olmadan, ör. alize.gen.tr). Pazaryeri veya aracı alan adı yasaktır; doğrulanamadıysa null.",
          },
          official_product_url: {
            type: ["string", "null"],
            description:
              "Ürünün doğrulandığı resmî üretici/marka ürün veya katalog sayfasının tam https:// URL'si. Asla vertexaisearch.cloud.google.com veya pazaryeri URL'si yazma; gerçek resmî sayfa URL'si doğrulanamadıysa null döndür.",
          },
          selected_image_url: {
            type: ["string", "null"],
            description:
              "Resmî üretici/marka sayfasındaki birincil gerçek ürün fotoğrafının tam https:// URL'si (logo, favicon, banner, ikon, SVG/ICO yasak); yoksa null.",
          },
          image_urls: {
            type: "array",
            description:
              "Resmî üretici/marka sayfasındaki doğrulanmış gerçek ürün fotoğraflarının tam https:// URL dizisi; yoksa [].",
            items: { type: "string" },
          },
        },
      },
    },
  },
} as const;

const GOOGLE_FATURA_URUN_KARTI_ISTEMI = [ 
  "1. Aşama (Faturayı Oku ve Üreticiye Göre Grupla): Faturadaki tüm satılabilir ürün kalemlerini eksiksiz çıkar ve her ürünün üretici/markasını tespit ederek ürünleri üretici gruplarına ayır (tek üretici varsa tek grup, çok markalı toptancı faturasında her üretici ayrı grup; ilk markadan sonraki markaları asla atlama).",
  "2. Aşama (Üretici Başına Tek Resmî Site Kilidi): Her üretici grubu için dijital izi doğrulanabilen tek resmî üretici web sitesini belirle ve url_context aracıyla doğrudan o üreticinin resmî sitesini aç; 50 ürün için onlarca alakasız site gezme, resmî sitesi veya dijital izi olmayan merdiven altı/belirsiz üreticilerde oyalanma.",
  "3. Aşama (Kendi Resmî Sitesinden Esnek Toplu Eşleştirme): Her üretici grubundaki tüm ürünleri tespit ettiğin o üreticinin kendi resmî sitesinden toplu olarak eşleştir. Eşleştirmede önce barkod, yoksa model/stok kodu, o da yoksa net ürün adı, seri ve ölçü bilgisini birlikte kullan (barkod eşleşmedi diye ürün adı açık olan satırı boş bırakma; benzer seri veya ölçüleri model koduna göre ayır). Doğrulanan her ürünün gerçek resmî sayfa adresini ve ürün fotoğrafını birlikte getir.",
  "Fatura görsellerindeki satılabilir ürün kalemlerini çıkar ve her ürün için Google Search, urlContext ve üretici katalog araması (fileSearch) kullanarak resmî üretici/marka ürün kartını tek seferde oluştur.",
  TURKIYE_FATURA_KISALTMA_TALIMATI,
  "Faturada marka adı basılı değilse satırları tek tek izole etme; faturadaki farklı model kodlarının birlikte işaret ettiği ortak üretici/markayı tespit edip ilgili tüm satırların brand alanına uygula.",
  "Üretici/toptancı ve esnaf VKN/TCKN, IBAN, adres, cari kodu, ETTN, fatura numarası, seri, saat, özel iskonto ve vade/çek/dipnot gibi ticari sırları kesinlikle yok say ve çıktıda yer verme.",
  "Ürünün birim alış fiyatını faturadan kâr marjı verisi olarak okuyup sayısal değerle unit_price alanına yaz (okunamazsa null döndür); alış fiyatını short_description veya title alanlarına yazma.",
  "Esnafın kartında official_domain, official_product_url, selected_image_url ve image_urls alanları için Trendyol, Hepsiburada, N11, Amazon, Çiçeksepeti, PttAVM, Akakçe, Cimri, Epey, Sahibinden gibi pazaryeri veya aracı siteleri kesinlikle kullanma ve döndürme (yalnızca resmî üretici/marka sitesi ve resmî ürün/CDN görselleri kabul edilir); ancak ürünün hangi markaya ait olduğunu (brand) tespit ederken üreticinin kendi sitesinde listelenmeyen kodlar için pazaryeri veya toptancı sayfalarındaki ürün başlıklarından yararlanabilirsin.",
  "Doğrulanmış bir resmî ürün sayfası bulunamazsa tahmin yürütme; official_domain, official_product_url ve selected_image_url alanlarını null, image_urls alanını [] döndür.",
  "Resmî siteden gerçek ürün fotoğrafı (selected_image_url) seçtiğin her satırda, o ürünün doğrulandığı gerçek resmî sayfa https:// adresini (asla vertexaisearch.cloud.google.com veya tahmini URL değil) official_product_url alanına yaz; gerçek resmî sayfa doğrulanamadıysa null bırak.",
  "selected_image_url ve image_urls alanlarına firma/marka logosu, favicon, tema/başlık görseli, banner, ikon, yer tutucu veya SVG/ICO dosyası kesinlikle seçme; gerçek ürün fotoğrafı yoksa selected_image_url alanını null, image_urls alanını [] döndür.",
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
        const jsonBasBayt =
          basKarakter > 0 ? Buffer.byteLength(ham.slice(0, basKarakter), "utf8") : 0;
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

function jsonItemsBaytAraliklari(
  jsonMetin: string,
  jsonBasBayt: number,
): Array<BaytAraligi | null> {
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
): GoogleFaturaUrunKarti[] {
  const cozum = googleJsonMetniniCozVeOfset(hamMetin);
  const hamItems = Array.isArray(cozum?.cozulen.items) ? cozum.cozulen.items : [];
  if (!cozum || !hamItems.length) return [];

  const cokSatirliMi = hamItems.length > 1;
  const itemAraliklari = alintilar.length
    ? jsonItemsBaytAraliklari(cozum.jsonMetin, cozum.jsonBasBayt)
    : [];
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

    const fallbackAlan = cokSatirliMi
      ? kilitliResmiAlanAdiSec(satirAlintiUrlleri)
      : kilitliResmiAlanAdiSec(webUrller);

    const adaySayfa = metinVeyaNull(temiz.official_product_url);
    let dogrulanmisSayfa: string | null = null;
    if (adaySayfa && resmiAlanAdiUygunMu(adaySayfa, null, { gorsel: false })) {
      dogrulanmisSayfa = adaySayfa;
    } else {
      dogrulanmisSayfa =
        satirAlintiUrlleri.find((url) =>
          resmiAlanAdiUygunMu(url, null, { gorsel: false }),
        ) ??
        (!cokSatirliMi
          ? webUrller.find((url) =>
              resmiAlanAdiUygunMu(url, null, { gorsel: false }),
            ) ?? null
          : null);
    }

    const tespitEdilenAlan =
      kilitliResmiAlanAdiSec([dogrulanmisSayfa, temiz.official_domain, temiz.official_product_url]) ?? fallbackAlan;

    const hamGorseller = Array.isArray(temiz.image_urls) ? temiz.image_urls : [];
    const tumAdaylar = cokSatirliMi ? hamGorseller : [...hamGorseller, ...gorselUrller];
    const imageUrls = gorselAdaylariniSuz({
      adaylar: tumAdaylar,
      seciliGorsel: temiz.selected_image_url,
      tespitEdilenAlan,
    });

    let officialProductUrl: string | null = dogrulanmisSayfa;
    if (!officialProductUrl && tespitEdilenAlan && imageUrls.length > 0) {
      officialProductUrl =
        webUrller.find((url) =>
          resmiAlanAdiUygunMu(url, tespitEdilenAlan, { gorsel: false }),
        ) ??
        (!cokSatirliMi
          ? webUrller.find((url) =>
              resmiAlanAdiUygunMu(url, null, { gorsel: false }),
            ) ?? null
          : null) ??
        `https://${tespitEdilenAlan}`;
    }

    const officialDomain = tespitEdilenAlan
      ? alanAdiCikar(officialProductUrl) || tespitEdilenAlan
      : null;

    const groundingSources = tespitEdilenAlan
      ? cokSatirliMi
        ? [
            ...new Set([
              ...(officialProductUrl ? [officialProductUrl] : []),
              ...satirAlintiUrlleri,
            ]),
          ].filter((url) => resmiAlanAdiUygunMu(url, tespitEdilenAlan, { gorsel: false }))
        : webUrller.filter((url) => resmiAlanAdiUygunMu(url, tespitEdilenAlan, { gorsel: false }))
      : [];

    const variant = temizMetinVeyaNull(temiz.variant);
    const faturaRengi = faturaRenginiCoz(variant, title);
    const hamAciklama = temizMetinVeyaNull(temiz.short_description) ?? "";
    const aciklama = aciklamayaFaturaRengiEkle(hamAciklama, faturaRengi);

    kartlar.push({
      row_id: metinVeyaNull(temiz.row_id) ?? String(sira + 1),
      title,
      brand: temizMetinVeyaNull(temiz.brand),
      model: temizUrunKoduVeyaNull(temiz.model),
      barcode: metinVeyaNull(temiz.barcode),
      variant,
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
      short_description: aciklama ? aciklama : null,
      official_domain: officialDomain,
      official_product_url: officialProductUrl,
      selected_image_url: imageUrls[0] ?? null,
      image_urls: imageUrls,
      grounding_sources: groundingSources,
    });
  });

  return kartlar;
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
  const { webUrller, gorselUrller } = geminiGroundingBilgileriniCikar(adayKaydi);
  return googleFaturaHamKartlariCoz(hamMetin, webUrller, gorselUrller);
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
  | { durum: "completed"; kartlar: GoogleFaturaUrunKarti[]; kullanim: GoogleFaturaKullanim };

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

function googleInteractionsIstemcisiOlustur(
  anahtar: string,
  fetcher?: typeof fetch,
): GoogleGenAI {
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
  ekleGorsel: (ham: unknown) => void,
  urlContextMi = false,
): void {
  if (typeof deger === "string") {
    if (/\.(?:png|jpe?g|webp|avif|gif|svg|ico)(?:\?.*)?$/i.test(deger)) {
      if (/\.(?:png|jpe?g|webp|avif|gif)(?:\?.*)?$/i.test(deger)) ekleGorsel(deger);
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
  for (const alan of ["url", "uri", "retrieved_url", "retrievedUrl", "source_url", "sourceUri"]) {
    if (typeof o[alan] === "string") {
      googleInteractionUrlTopla(o[alan], ekleWeb, ekleGorsel, urlContextMi);
    }
  }
  for (const alan of ["image_url", "imageUrl", "imageUri"]) {
    if (typeof o[alan] === "string") ekleGorsel(o[alan]);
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
    if (!resmiAlanAdiUygunMu(url, null, { gorsel: false })) continue;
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
  gorselUrller: string[];
  alintilar: GoogleAlinti[];
} {
  const webUrller: string[] = [];
  const gorselUrller: string[] = [];
  const alintilar: GoogleAlinti[] = [];
  const ekleWeb = (ham: unknown) => {
    const uri = metinVeyaNull(ham);
    if (uri && resmiAlanAdiUygunMu(uri, null, { gorsel: false }) && !webUrller.includes(uri)) {
      webUrller.push(uri);
    }
  };
  const ekleGorsel = (ham: unknown) => {
    const uri = metinVeyaNull(ham);
    if (uri && resmiAlanAdiUygunMu(uri, null, { gorsel: true }) && !gorselUrller.includes(uri)) {
      gorselUrller.push(uri);
    }
  };
  const kokGrounding = geminiGroundingBilgileriniCikar(veri);
  kokGrounding.webUrller.forEach(ekleWeb);
  kokGrounding.gorselUrller.forEach(ekleGorsel);

  const steps = Array.isArray(veri.steps) ? veri.steps : [];
  const outputs = Array.isArray(veri.outputs) ? veri.outputs : [];
  let stepsMetinBulundu = false;
  let stepsBaytOfseti = 0;

  for (const blok of steps) {
    if (!blok || typeof blok !== "object") continue;
    const kayit = blok as Record<string, unknown>;
    const altGrounding = geminiGroundingBilgileriniCikar(kayit);
    altGrounding.webUrller.forEach(ekleWeb);
    altGrounding.gorselUrller.forEach(ekleGorsel);
    const tip = typeof kayit.type === "string" ? kayit.type : "";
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
      googleInteractionUrlTopla(
        kayit,
        ekleWeb,
        ekleGorsel,
        tip === "url_context_result" || tip === "url_context",
      );
    }
  }

  let outputsBaytOfseti = 0;
  for (const blok of outputs) {
    if (!blok || typeof blok !== "object") continue;
    const kayit = blok as Record<string, unknown>;
    const altGrounding = geminiGroundingBilgileriniCikar(kayit);
    altGrounding.webUrller.forEach(ekleWeb);
    altGrounding.gorselUrller.forEach(ekleGorsel);
    const tip = typeof kayit.type === "string" ? kayit.type : "";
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
      googleInteractionUrlTopla(
        kayit,
        ekleWeb,
        ekleGorsel,
        tip === "url_context_result" || tip === "url_context",
      );
    }
  }
  return { webUrller, gorselUrller, alintilar };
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
  const fetcher =
    typeof fetcherVeyaOpsiyonlar === "function"
      ? fetcherVeyaOpsiyonlar
      : undefined;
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

  const tools: Interactions.Tool[] = [
    { type: "google_search" },
    { type: "url_context" },
  ];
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
  const { webUrller, gorselUrller, alintilar } = googleInteractionGroundingCikar(sonuc.veri);
  const kartlar = googleFaturaHamKartlariCoz(hamMetin, webUrller, gorselUrller, alintilar);
  const kullanim = googleInteractionKullaniminiCoz(sonuc.veri);
  return { durum: "completed", kartlar, kullanim };
}

export interface GoogleBelgeOkumaSatiri {
  row_id: string;
  raw_product_name: string;
  brand: string | null;
  model: string | null;
  barcode: string | null;
  variant: string | null;
  size: string | null;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
}

export const GOOGLE_FATURA_BELGE_OKUMA_SEMASI = {
  type: "object",
  additionalProperties: false,
  required: ["supplier_website_hint", "supplier_name_hint", "subtotal_amount", "vat_amount", "total_amount", "items"],
  properties: {
    supplier_website_hint: {
      type: ["string", "null"],
    },
    supplier_name_hint: {
      type: ["string", "null"],
    },
    subtotal_amount: {
      type: ["number", "null"],
    },
    vat_amount: {
      type: ["number", "null"],
    },
    total_amount: {
      type: ["number", "null"],
    },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "row_id",
          "raw_product_name",
          "brand",
          "model",
          "barcode",
          "variant",
          "size",
          "quantity",
          "unit",
          "unit_price",
        ],
        properties: {
          row_id: { type: "string" },
          raw_product_name: { type: "string" },
          brand: { type: ["string", "null"] },
          model: { type: ["string", "null"] },
          barcode: { type: ["string", "null"] },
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

const GOOGLE_FATURA_BELGE_OKUMA_ISTEMI = [
  "Belgedeki (fatura/irsaliye görseli veya PDF) tüm satılabilir ürün kalemlerini ilk satırdan son satıra eksiksiz çıkar ve her satıra sırayla row_id: \"1\"..\"N\" ver.",
  "Çok markalı toptancı faturalarında hiçbir markayı veya sonraki ürün satırlarını atlama; her kalemi kendi marka, model/stok kodu, barkod, renk/varyant, beden/ölçü, adet, birim ve birim alış fiyatı bilgileriyle çıkar.",
  TURKIYE_FATURA_KISALTMA_TALIMATI,
  "Satırlarda açık marka yazmıyorsa model kodlarının veya ürün başlığının işaret ettiği ortak üretici/markayı tespit edip ilgili satırların brand alanına uygula.",
  "Fatura üzerinde üreticinin veya markanın resmî web sitesi basılıysa yalnızca alan adını/URL'sini supplier_website_hint alanına yaz (yoksa null döndür).",
  "Fatura başlığında veya satıcı/tedarikçi bölümünde geçen üretici veya firma adını (VKN, TCKN, IBAN, adres ve telefon olmadan yalnızca unvan/marka adı olarak) supplier_name_hint alanına yaz (yoksa null döndür).",
  "Üretici/toptancı ve esnaf VKN, TCKN, IBAN, ETTN, fatura numarası, seri, cari kodu, adres, özel iskonto ve vade/çek gibi ticari sırları kesinlikle yok say ve hiçbir alanda yer verme.",
  "Ürünün birim alış fiyatını sayısal değer olarak unit_price alanına yaz (okunamıyorsa null); raw_product_name alanına kesinlikle alış fiyatı veya tutar yazma.",
  "Belgede KDV hariç mal/hizmet ara toplamı açıkça yazıyorsa subtotal_amount alanına, toplam KDV tutarı yazıyorsa vat_amount alanına, vergiler dahil ödenecek genel toplam yazıyorsa total_amount alanına sayısal değer olarak yaz (ilgili alan belgede açıkça yazmıyorsa null döndür).",
].join("\n");

export type GoogleBelgeOkumaDurum =
  | { durum: "in_progress" }
  | { durum: "failed"; hata: string }
  | {
      durum: "completed";
      satirlar: GoogleBelgeOkumaSatiri[];
      tedarikciSiteIpucu: string | null;
      tedarikciAdiIpucu: string | null;
      malBedeli: number | null;
      kdvTutari: number | null;
      belgeToplami: number | null;
      kullanim: GoogleFaturaKullanim;
    };

function guvenliBarkodTemizle(deger: unknown): string | null {
  const ham = metinVeyaNull(deger);
  if (!ham) return null;
  const bosluksuz = ham.replace(/\s+/g, "");
  if (/^TR\d{2}[0-9A-Z]{22,24}$/i.test(bosluksuz)) return null;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ham)) return null;
  if (/^\d+$/.test(bosluksuz)) {
    if (bosluksuz.length === 10 || bosluksuz.length === 11) return null;
    if (
      bosluksuz.length === 8 ||
      bosluksuz.length === 12 ||
      bosluksuz.length === 13 ||
      bosluksuz.length === 14
    ) {
      return bosluksuz;
    }
    return null;
  }
  const temiz = kural32MetinTemizle(ham);
  return temiz ? temiz : null;
}

export async function googleFaturaBelgeOkumaBaslat(
  fotograflar: string | string[],
  fetcher?: typeof fetch,
): Promise<{ interactionId: string; status: string }> {
  const liste = (Array.isArray(fotograflar) ? fotograflar : [fotograflar])
    .map((deger) => (typeof deger === "string" ? deger.trim() : ""))
    .filter(Boolean);
  if (!liste.length) throw new Error("FOTOGRAFTA_YAZI_YOK");

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");

  const input: Interactions.Content[] = [
    { type: "text", text: GOOGLE_FATURA_BELGE_OKUMA_ISTEMI },
    ...liste.map(dataUrlToInteractionPart),
  ];

  return googleInteractionOlustur(
    anahtar,
    {
      input,
      tools: [],
      thinkingLevel: "low",
      schema: GOOGLE_FATURA_BELGE_OKUMA_SEMASI,
    },
    fetcher,
  );
}

export async function googleFaturaBelgeOkumaDurumOku(
  interactionId: string,
  fetcher?: typeof fetch,
): Promise<GoogleBelgeOkumaDurum> {
  const sonuc = await googleInteractionGetir(interactionId, fetcher);
  if (sonuc.durum !== "completed") return sonuc;

  const hamMetin = googleInteractionMetniniCikar(sonuc.veri);
  const cozum = googleJsonMetniniCozVeOfset(hamMetin);
  const hamItems = Array.isArray(cozum?.cozulen.items) ? cozum.cozulen.items : [];
  const tedarikciSiteIpucu = cozum
    ? kilitliResmiAlanAdiSec([cozum.cozulen.supplier_website_hint])
    : null;
  const tedarikciAdiIpucu = cozum
    ? temizMetinVeyaNull(cozum.cozulen.supplier_name_hint)
    : null;
  const malBedeli =
    cozum &&
    typeof cozum.cozulen.subtotal_amount === "number" &&
    Number.isFinite(cozum.cozulen.subtotal_amount) &&
    cozum.cozulen.subtotal_amount >= 0
      ? cozum.cozulen.subtotal_amount
      : null;
  const kdvTutari =
    cozum &&
    typeof cozum.cozulen.vat_amount === "number" &&
    Number.isFinite(cozum.cozulen.vat_amount) &&
    cozum.cozulen.vat_amount >= 0
      ? cozum.cozulen.vat_amount
      : null;
  const belgeToplami =
    cozum &&
    typeof cozum.cozulen.total_amount === "number" &&
    Number.isFinite(cozum.cozulen.total_amount) &&
    cozum.cozulen.total_amount >= 0
      ? cozum.cozulen.total_amount
      : null;

  const satirlar: GoogleBelgeOkumaSatiri[] = [];
  const gorulenRowIdler = new Set<string>();
  let siradakiRowId = 1;
  hamItems.forEach((hamItem) => {
    if (!hamItem || typeof hamItem !== "object" || Array.isArray(hamItem)) return;
    const temiz = kural32NesneTemizle(hamItem as Record<string, unknown>);
    const rawProductName = temizMetinVeyaNull(temiz.raw_product_name);
    if (!rawProductName) return;

    let rowId = metinVeyaNull(temiz.row_id);
    if (!rowId || gorulenRowIdler.has(rowId)) {
      while (gorulenRowIdler.has(String(siradakiRowId))) {
        siradakiRowId += 1;
      }
      rowId = String(siradakiRowId);
    }
    gorulenRowIdler.add(rowId);

    satirlar.push({
      row_id: rowId,
      raw_product_name: rawProductName,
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
    });
  });

  const kullanim = googleInteractionKullaniminiCoz(sonuc.veri);
  return { durum: "completed", satirlar, tedarikciSiteIpucu, tedarikciAdiIpucu, malBedeli, kdvTutari, belgeToplami, kullanim };
}

export const MAKS_GOOGLE_KUME_SATIRI = 15;

export interface GoogleUreticiKumesi {
  kumeId: string;
  markaIpucu: string | null;
  resmiAlanIpucu: string | null;
  tedarikciIpucu?: string | null;
  satirlar: GoogleBelgeOkumaSatiri[];
}

export function googleUreticiKumelerineAyir(
  satirlar: readonly GoogleBelgeOkumaSatiri[],
  tedarikciSiteIpucu?: string | null,
  tedarikciAdiIpucu?: string | null,
): GoogleUreticiKumesi[] {
  if (!satirlar.length) return [];

  const temizSiteIpucu = kilitliResmiAlanAdiSec([tedarikciSiteIpucu]);
  const benzersizMarkalar = new Set<string>();
  for (const satir of satirlar) {
    const marka = metinVeyaNull(satir.brand);
    if (marka) benzersizMarkalar.add(marka.toLocaleLowerCase("tr-TR"));
  }
  const tekMarkaSiteIpucu = benzersizMarkalar.size <= 1 ? temizSiteIpucu : null;

  const gruplar = new Map<
    string,
    { markaIpucu: string | null; satirlar: GoogleBelgeOkumaSatiri[] }
  >();

  for (const satir of satirlar) {
    const marka = metinVeyaNull(satir.brand);
    const barkod = guvenliBarkodTemizle(satir.barcode);
    let anahtar = "genel";
    if (marka) {
      anahtar = `brand:${marka.toLocaleLowerCase("tr-TR")}`;
    } else if (barkod && /^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(barkod)) {
      anahtar = `gs1:${barkod.slice(0, 7)}`;
    } else if (tekMarkaSiteIpucu) {
      anahtar = `site:${tekMarkaSiteIpucu}`;
    }

    const mevcut = gruplar.get(anahtar);
    if (mevcut) {
      if (!mevcut.markaIpucu && marka) mevcut.markaIpucu = marka;
      mevcut.satirlar.push(satir);
    } else {
      gruplar.set(anahtar, { markaIpucu: marka, satirlar: [satir] });
    }
  }

  const kumeler: GoogleUreticiKumesi[] = [];
  for (const grup of gruplar.values()) {
    for (let bas = 0; bas < grup.satirlar.length; bas += MAKS_GOOGLE_KUME_SATIRI) {
      kumeler.push({
        kumeId: `kume-${kumeler.length + 1}`,
        markaIpucu: grup.markaIpucu,
        resmiAlanIpucu: tekMarkaSiteIpucu,
        tedarikciIpucu: temizMetinVeyaNull(tedarikciAdiIpucu),
        satirlar: grup.satirlar.slice(bas, bas + MAKS_GOOGLE_KUME_SATIRI),
      });
    }
  }
  return kumeler;
}

const GOOGLE_URETICI_KUMESI_ISTEMI = [
  "Aşağıdaki ürün kümesi için önce üreticinin/markanın tek resmî web sitesini (official_domain) belirle ve doğrula; official_domain_hint veya brand_hint yoksa ya da yetersizse supplier_hint (faturadaki üretici/satıcı unvanı) ipucunu üreticinin resmî web sitesini bulmak için kullan, ancak supplier_hint değerini asla doğrudan ürün başlığına veya vitrin alanına yazma.",
  "brand alanı boşsa model kodlarından ortak üretici/markayı tespit etmek için arama başlıklarından yararlanabilirsin; ancak official_domain, official_product_url, selected_image_url ve image_urls alanlarında Trendyol, Hepsiburada, N11, Amazon, Çiçeksepeti, PttAVM, Akakçe, Cimri, Epey, Sahibinden gibi pazaryeri veya aracı siteler kesinlikle yasaktır.",
  "url_context aracıyla üreticinin resmî sitesini/kataloğunu aç; listedeki her row_id ürününü barkod, kök model/stok kodu (ör. 167-1-3XL -> 167) ve ürün adıyla resmî siteden eşleştirerek tüketici dostu tam adını (title), kategorisini (category), açıklamasını (short_description), doğrulanmış tam https:// official_product_url adresini ve gerçek ürün fotoğraflarını (selected_image_url, image_urls) getir.",
  "Aynı model veya stok kodunu paylaşan farklı ürün cinslerini (ör. ocak üstü ile elektrikli ürün) birbirine karıştırma; faturadaki ürün cinsi ve özel seri adıyla birebir örtüşen ürünü seç, faturadaki gerçek seri adını başka bir seri adıyla değiştirme ve kategori/koleksiyon sayfası yerine tekil ürün detay sayfasını (alt sayfa çözümlenemiyorsa doğrulanan https://<official_domain> kök adresini) official_product_url alanına yaz.",
  TURKIYE_FATURA_KISALTMA_TALIMATI,
  "selected_image_url ve image_urls alanlarında logo, favicon, tema görseli, banner, ikon veya SVG/ICO yasaktır; resmî üretici/marka ve kurumsal e-ticaret CDN ürün fotoğrafları korunur.",
  "Sayfada farklı model/stok koduna ait başka ürünler, aksesuarlar veya farklı seriler yer alıyorsa bunların fotoğraflarını image_urls dizisine karıştırma; satırda variant doluysa selected_image_url alanında o varyantı gösteren fotoğrafı seç.",
  "Üreticinin gerçekten resmî web sitesi yoksa veya ürün resmî sitede bulunmuyorsa sahte URL üretmeden official_domain, official_product_url ve selected_image_url alanlarını null, image_urls alanını [] döndür.",
  "Girdideki her row_id satırını aynı row_id ile eksiksiz döndür; unit_price ve quantity alanlarını null bırakabilirsin, sunucu belge verisinden birleştirir.",
].join("\n");

export async function googleUreticiKumesiInteractionBaslat(
  kume: GoogleUreticiKumesi,
  opsiyonlar?: { fetcher?: typeof fetch; fileSearchStoreNames?: string[] },
): Promise<{ interactionId: string; status: string }> {
  if (!kume.satirlar.length) throw new Error("FOTOGRAFTA_YAZI_YOK");

  const anahtar = geminiPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");

  const kumeGirdisi = {
    official_domain_hint: kume.resmiAlanIpucu ? kural32MetinTemizle(kume.resmiAlanIpucu) : null,
    brand_hint: kume.markaIpucu ? kural32MetinTemizle(kume.markaIpucu) : null,
    supplier_hint: kume.tedarikciIpucu ? kural32MetinTemizle(kume.tedarikciIpucu) : null,
    items: kume.satirlar.map((satir) => ({
      row_id: satir.row_id,
      product_name: kural32MetinTemizle(satir.raw_product_name),
      brand: satir.brand ? kural32MetinTemizle(satir.brand) : null,
      model: satir.model ? kural32UrunKoduTemizle(satir.model) : null,
      barcode: guvenliBarkodTemizle(satir.barcode),
      variant: satir.variant ? kural32MetinTemizle(satir.variant) : null,
      size: satir.size ? kural32MetinTemizle(satir.size) : null,
    })),
  };

  const tools: Interactions.Tool[] = [
    { type: "google_search" },
    { type: "url_context" },
  ];
  const fileSearchStores = fileSearchStoreAdlari(opsiyonlar);
  if (fileSearchStores.length) {
    tools.push({ type: "file_search", file_search_store_names: fileSearchStores });
  }

  return googleInteractionOlustur(
    anahtar,
    {
      input: [
        {
          type: "text",
          text: `${
            (process.env.GEMINI_FATURA_EK_TALIMAT ?? "").trim()
              ? `${GOOGLE_URETICI_KUMESI_ISTEMI}\n${(process.env.GEMINI_FATURA_EK_TALIMAT ?? "").trim()}`
              : GOOGLE_URETICI_KUMESI_ISTEMI
          }\n${JSON.stringify(kumeGirdisi)}`,
        },
      ],
      tools,
      thinkingLevel: "medium",
      schema: GOOGLE_FATURA_URUN_KARTI_SEMASI,
    },
    opsiyonlar?.fetcher,
  );
}

export function googleBelgeVeKumeKartlariniBirlestir(
  belgeSatirlari: readonly GoogleBelgeOkumaSatiri[],
  kumeKartlari: readonly GoogleFaturaUrunKarti[],
): GoogleFaturaUrunKarti[] {
  const kartHaritasi = new Map<string, GoogleFaturaUrunKarti>();
  for (const kart of kumeKartlari) {
    if (kart.row_id && !kartHaritasi.has(kart.row_id)) {
      kartHaritasi.set(kart.row_id, kart);
    }
  }

  return belgeSatirlari.map((belge) => {
    const eslesen = kartHaritasi.get(belge.row_id);
    const title = metinVeyaNull(eslesen?.title) ?? belge.raw_product_name;
    const model = belge.model ?? eslesen?.model ?? null;
    const barcode = belge.barcode ?? eslesen?.barcode ?? null;
    const variant = belge.variant ?? eslesen?.variant ?? null;
    const size = belge.size ?? eslesen?.size ?? null;
    const brand = eslesen?.brand ?? belge.brand ?? null;
    const faturaRengi = faturaRenginiCoz(variant, title, belge.raw_product_name);
    const aciklama = aciklamayaFaturaRengiEkle(eslesen?.short_description ?? "", faturaRengi);
    const imageUrls = eslesen?.image_urls ? [...eslesen.image_urls] : [];

    return {
      row_id: belge.row_id,
      title,
      brand,
      model,
      barcode,
      variant,
      size,
      quantity: belge.quantity,
      unit: belge.unit,
      unit_price: belge.unit_price,
      category: eslesen?.category ?? null,
      short_description: aciklama ? aciklama : null,
      official_domain: eslesen?.official_domain ?? null,
      official_product_url: eslesen?.official_product_url ?? null,
      selected_image_url: eslesen?.selected_image_url ?? imageUrls[0] ?? null,
      image_urls: imageUrls,
      grounding_sources: eslesen?.grounding_sources ? [...eslesen.grounding_sources] : [],
    };
  });
}

export function googleKullanimlariniBirlestir(
  kullanimlar: ReadonlyArray<GoogleFaturaKullanim | null | undefined>,
): GoogleFaturaKullanim {
  const gecerliler = kullanimlar.filter((k): k is GoogleFaturaKullanim => Boolean(k));
  let girdiToken = 0;
  let ciktiToken = 0;
  let akilToken = 0;
  let aracGirdiToken = 0;
  let toplamToken = 0;
  let aramaSorguSayisi = 0;
  let toplamMaliyet = 0;
  let maliyetVar = false;

  for (const k of gecerliler) {
    girdiToken += k.girdiToken;
    ciktiToken += k.ciktiToken;
    akilToken += k.akilToken;
    aracGirdiToken += k.aracGirdiToken;
    toplamToken += k.toplamToken;
    aramaSorguSayisi += k.aramaSorguSayisi ?? 0;
    if (typeof k.maliyet === "number" && Number.isFinite(k.maliyet)) {
      toplamMaliyet += k.maliyet;
      maliyetVar = true;
    }
  }

  return {
    saglayici: "gemini",
    model: gecerliler[0]?.model || geminiFaturaModeli(),
    generationId: gecerliler[0]?.generationId ?? null,
    maliyet: maliyetVar ? Number(toplamMaliyet.toFixed(6)) : null,
    gercekMaliyet: null,
    girdiToken,
    ciktiToken,
    akilToken,
    aracGirdiToken,
    toplamToken,
    aramaSorguSayisi,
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
    typeof fetcherVeyaOpsiyonlar === "function"
      ? fetcherVeyaOpsiyonlar
      : globalThis.fetch;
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

  const parcalar = [
    { text: googleFaturaUrunKartiIstemi() },
    ...liste.map(dataUrlToGeminiPart),
  ];

  const tools: Array<Record<string, unknown>> = [
    { googleSearch: {} },
    { urlContext: {} },
  ];
  const fileSearchStores = fileSearchStoreAdlari(secenekler);
  if (fileSearchStores.length) {
    tools.push({ fileSearch: { fileSearchStoreNames: fileSearchStores } });
  }

  let yanit: Response;
  const hedefAdres = geminiPrizAktifMi() ? faturaPrizAdresi() : geminiPrizAdresi();
  try {
    yanit = await fetcher(
      hedefAdres,
      {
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
      },
    );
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

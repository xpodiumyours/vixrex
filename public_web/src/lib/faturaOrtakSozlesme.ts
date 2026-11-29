import type { EslesmisFaturaSatiri, SatirSonucu } from "@/lib/faturaEslestir";
import {
  faturaPrizAnahtari,
  faturaPrizZamanSiniri,
  geminiPrizAktifMi,
  geminiPrizAnahtari,
  openRouterPrizAnahtari,
  VARSAYILAN_PRIZ_ADRESI,
} from "@/lib/faturaPriz";

export const VARSAYILAN_KURUMSAL_GEMINI_MODELI = "gemini-4-hydrogen";
export const VARSAYILAN_KURUMSAL_OPENROUTER_MODEL = "google/gemini-4-hydrogen";

/** Tek env anahtarıyla 1 saniyede açılıp kapatılabilen geri dönüş garantili geçiş bayrağı. */
export function faturaOrtakSozlesmeAktifMi(): boolean {
  const bayrak = process.env.FATURA_ORTAK_SOZLESME_V1?.trim();
  if (bayrak === "1") return true;
  if (bayrak === "0") return false;
  return process.env.VERCEL_ENV === "preview";
}

export function kurumsalGeminiModeli(): string {
  return (
    process.env.GEMINI_FATURA_KURUMSAL_MODEL?.trim() ||
    process.env.GEMINI_FATURA_MODEL?.trim() ||
    VARSAYILAN_KURUMSAL_GEMINI_MODELI
  );
}

export function kurumsalOpenRouterHedefi(): string {
  return (
    process.env.OPENROUTER_FATURA_KURUMSAL_PRESET?.trim() ||
    VARSAYILAN_KURUMSAL_OPENROUTER_MODEL
  );
}

export const VIXREX_FATURA_KURUMSAL_ISTEMI = [
  "Sen Vixrex için kurumsal fatura okuma ve resmî üretici ürün kartı doğrulama motorusun. Çıktın yalnızca verilen JSON şemasına uyan geçerli tek bir JSON nesnesi olmalıdır.",
  "",
  "1. SIFIR UYDURMA VE KISALTMA DİSİPLİNİ",
  "- Faturada veya açıp okuduğun resmî üretici/marka sayfasında açıkça yer almayan hiçbir bilgiyi (marka, renk, beden, kategori, malzeme, teknik özellik, açıklama) tahmin etme veya uydurma; doğrulanamayan tüm alanları null döndür.",
  "- Fatura kısaltmalarını ezberden genişletme; yalnızca açıp doğruladığın resmî üretici ürün sayfasında veya üretici kataloğunda aynı model/barkod ile birebir eşleşiyorsa resmî karşılığını yaz.",
  "- Faturada marka basılı değilse aynı belgedeki birden fazla model kodunun birlikte kanıtladığı ortak üretici/markayı arama ile doğrula. Kanıt yoksa brand alanını null bırak.",
  "",
  "2. TİCARİ SIR VE KİŞİSEL VERİ YASAĞI",
  "- Tedarikçi/alıcı VKN, TCKN, IBAN, adres, telefon, e-posta, cari kodu, ETTN, fatura seri/numarası, saat, vade/çek notu ve özel ticari iskonto/anlaşma metinlerini kesinlikle yok say ve JSON çıktısının hiçbir alanına yazma.",
  "- Faturadaki birim alış fiyatını yalnızca invoice_data.unit_price alanına sayısal olarak yaz; vixrex_product_json.title veya short_description alanlarına asla alış fiyatı yazma.",
  "- vixrex_product_json.consumer_sale_price ve vixrex_product_json.stock_quantity alanları her zaman null olmalıdır. card_status her zaman \"draft\" olmalıdır.",
  "",
  "3. GS1 GTIN BARKOD KURALI",
  "- barcode alanına yalnızca 8, 12, 13 veya 14 haneli ve GS1 kontrol hanesi matematiksel olarak geçerli rakam dizisi yaz.",
  "- Üretici dahili stok/model kodlarını barcode alanına değil code alanına yaz.",
  "- Faturada barkod gibi basılı bir numaranın kontrol hanesi tutmuyorsa barcode alanını null döndür ve discrepancies dizisine code=\"BARCODE_CHECK_DIGIT\", severity=\"error\" kaydı ekle.",
  "",
  "4. RESMÎ KAYNAK URL VE ARAÇ KULLANIMI ZORUNLULUĞU",
  "- Her satır için web araması ve sayfa okuma araçlarını (Google Search / URL Context veya openrouter:web_search / openrouter:web_fetch) kullanarak ürünün resmî üretici, resmî marka veya yetkili ana distribütör sayfasını bul ve sayfa içeriğini doğrudan açıp doğrula.",
  "- Pazaryerleri, fiyat karşılaştırma siteleri, ilan/forum siteleri veya üçüncü taraf perakendecilerin URL'lerini validation.official_domain, validation.official_product_url, media.selected_image_url, media.image_urls ve sources alanlarına kesinlikle yazma.",
  "- validation.status=\"verified\" yalnızca resmî ürün sayfası fiilen açılıp model/barkod eşleşmesi doğrulandığında kullanılabilir. Bu durumda validation.official_product_url dolu HTTPS URL olmalı, validation.official_domain bunun www. öneksiz küçük harf alan adı olmalı ve sources dizisinde birebir aynı URL yer almalıdır.",
  "- Resmî sayfa doğrulanamazsa tahmin yürütme: validation.status değerini \"not_found\" veya çelişkili aday varsa \"ambiguous\" yap; official_domain=null, official_product_url=null, selected_image_url=null, image_url=null, image_urls=[], sources=[] döndür ve discrepancies içine \"OFFICIAL_PAGE_NOT_FOUND\" ekle.",
  "",
  "5. GÖRSEL VE TELİF/İZİN ŞEFFAFLIĞI",
  "- media.selected_image_url ve media.image_urls yalnızca açılan resmî ürün sayfasındaki gerçek ürün fotoğraflarının doğrudan HTTPS adreslerini içerebilir. Logo, favicon, banner, ikon, yer tutucu veya SVG/ICO dosyalarını asla seçme.",
  "- media.source_url alanı validation.official_product_url ile birebir aynı olmalıdır.",
  "- Üretici görselinin yeniden kullanım iznini asla varsayma: açık yeniden kullanım izni/feed şartı doğrulanmadıkça media.rights_status her zaman \"unknown\" olmalıdır (discrepancies içine code=\"IMAGE_RIGHTS_UNVERIFIED\", severity=\"info\" ekle). Yasak ibaresi varsa \"denied\" yap.",
  "",
  "6. BELGE-SATIR ARİTMETİK VE TUTARSIZLIK RAPORU",
  "- Her satırda quantity × unit_price ile total_amount arasında ±0.01'den büyük fark varsa discrepancies içine code=\"LINE_ARITHMETIC\", severity=\"warning\" ekle.",
  "- Satır toplamları ile belgede basılı goods_total/payable_total veya declared_total_quantity arasında tutarsızlık varsa document.document_discrepancies içine \"DOCUMENT_ARITHMETIC\" veya \"QUANTITY_SUM_MISMATCH\" ekle.",
  "- summary sayaçlarını (total_rows, verified_count, draft_count, not_found_count) items dizisiyle birebir tutarlı hesapla.",
].join("\n");

export const VIXREX_FATURA_ORTAK_SEMASI = {
  type: "object",
  additionalProperties: false,
  required: ["document", "summary", "items"],
  properties: {
    document: {
      type: "object",
      additionalProperties: false,
      required: [
        "document_type",
        "declared_total_quantity",
        "goods_total",
        "vat_total",
        "discount_total",
        "payable_total",
        "currency",
        "document_discrepancies",
      ],
      properties: {
        document_type: {
          type: "string",
          enum: ["fatura", "irsaliye", "fis", "proforma", "diger"],
        },
        declared_total_quantity: { type: ["number", "null"] },
        goods_total: { type: ["number", "null"] },
        vat_total: { type: ["number", "null"] },
        discount_total: { type: ["number", "null"] },
        payable_total: { type: ["number", "null"] },
        currency: { type: ["string", "null"] },
        document_discrepancies: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["code", "severity", "message"],
            properties: {
              code: {
                type: "string",
                enum: [
                  "DOCUMENT_ARITHMETIC",
                  "QUANTITY_SUM_MISMATCH",
                  "ILLEGIBLE_SECTION",
                  "PARTIAL_DOCUMENT",
                ],
              },
              severity: { type: "string", enum: ["error", "warning", "info"] },
              message: { type: "string" },
            },
          },
        },
      },
    },
    summary: {
      type: "object",
      additionalProperties: false,
      required: ["total_rows", "verified_count", "draft_count", "not_found_count"],
      properties: {
        total_rows: { type: "integer", minimum: 0 },
        verified_count: { type: "integer", minimum: 0 },
        draft_count: { type: "integer", minimum: 0 },
        not_found_count: { type: "integer", minimum: 0 },
      },
    },
    items: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "row_id",
          "raw_invoice_line",
          "brand",
          "barcode",
          "code",
          "size",
          "confidence",
          "invoice_data",
          "vixrex_product_json",
          "validation",
          "media",
          "sources",
          "discrepancies",
          "card_status",
        ],
        properties: {
          row_id: { type: "string" },
          raw_invoice_line: { type: ["string", "null"] },
          brand: { type: ["string", "null"] },
          barcode: { type: ["string", "null"] },
          code: { type: ["string", "null"] },
          size: { type: ["string", "null"] },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          invoice_data: {
            type: "object",
            additionalProperties: false,
            required: ["quantity", "unit", "unit_price", "total_amount"],
            properties: {
              quantity: { type: ["number", "null"] },
              unit: { type: ["string", "null"] },
              unit_price: { type: ["number", "null"] },
              total_amount: { type: ["number", "null"] },
            },
          },
          vixrex_product_json: {
            type: "object",
            additionalProperties: false,
            required: [
              "title",
              "brand",
              "category_suggestion",
              "variant",
              "size",
              "short_description",
              "consumer_sale_price",
              "stock_quantity",
            ],
            properties: {
              title: { type: ["string", "null"] },
              brand: { type: ["string", "null"] },
              category_suggestion: { type: ["string", "null"] },
              variant: { type: ["string", "null"] },
              size: { type: ["string", "null"] },
              short_description: { type: ["string", "null"] },
              consumer_sale_price: { type: "null" },
              stock_quantity: { type: "null" },
            },
          },
          validation: {
            type: "object",
            additionalProperties: false,
            required: [
              "status",
              "match_basis",
              "official_manufacturer",
              "official_domain",
              "official_product_url",
              "matched_attributes",
              "unmatched_attributes",
            ],
            properties: {
              status: {
                type: "string",
                enum: ["verified", "ambiguous", "not_found", "not_researched"],
              },
              match_basis: {
                type: "string",
                enum: ["barcode", "model", "title", "none"],
              },
              official_manufacturer: { type: ["string", "null"] },
              official_domain: { type: ["string", "null"] },
              official_product_url: { type: ["string", "null"] },
              matched_attributes: { type: "array", items: { type: "string" } },
              unmatched_attributes: { type: "array", items: { type: "string" } },
            },
          },
          media: {
            type: "object",
            additionalProperties: false,
            required: [
              "selected_image_url",
              "image_url",
              "image_urls",
              "source_url",
              "verification_status",
              "rights_status",
            ],
            properties: {
              selected_image_url: { type: ["string", "null"] },
              image_url: { type: ["string", "null"] },
              image_urls: { type: "array", items: { type: "string" } },
              source_url: { type: ["string", "null"] },
              verification_status: {
                type: "string",
                enum: ["verified", "unverified", "not_found"],
              },
              rights_status: {
                type: "string",
                enum: [
                  "unknown",
                  "verified_supplier_permission",
                  "verified_feed_terms",
                  "denied",
                ],
              },
            },
          },
          sources: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["url", "title", "source_type"],
              properties: {
                url: { type: "string" },
                title: { type: "string" },
                source_type: {
                  type: "string",
                  enum: [
                    "official_manufacturer",
                    "official_brand",
                    "authorized_distributor",
                    "official_catalog_pdf",
                  ],
                },
              },
            },
          },
          discrepancies: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["code", "severity", "message"],
              properties: {
                code: {
                  type: "string",
                  enum: [
                    "BARCODE_CHECK_DIGIT",
                    "LINE_ARITHMETIC",
                    "MODEL_CONFLICT",
                    "VARIANT_CONFLICT",
                    "PRICE_OR_QTY_UNCLEAR",
                    "OFFICIAL_PAGE_NOT_FOUND",
                    "IMAGE_RIGHTS_UNVERIFIED",
                  ],
                },
                severity: { type: "string", enum: ["error", "warning", "info"] },
                message: { type: "string" },
              },
            },
          },
          card_status: { type: "string", enum: ["draft"] },
        },
      },
    },
  },
} as const;

export interface OrtakBelgeUyari {
  code: string;
  severity: string;
  message: string;
}

export interface OrtakFaturaCozumSonucu {
  belgeTuru: string;
  belgeAdedi: number | null;
  malBedeli: number | null;
  kdvTutari: number | null;
  indirimTutari: number | null;
  odenecekToplam: number | null;
  belgeUyarisi: string | null;
  satirlar: EslesmisFaturaSatiri[];
  kullanim: unknown;
  saglayici: "google_gemini_4" | "openrouter_preset";
}

function metin(deger: unknown): string {
  return typeof deger === "string" ? deger.trim() : "";
}

function sayi(deger: unknown): number | null {
  return typeof deger === "number" && Number.isFinite(deger) ? deger : null;
}

function sonucCevir(status: unknown): SatirSonucu {
  if (status === "verified") return "kanitli";
  if (status === "not_found") return "iz-yok";
  return "eksik";
}

function dayanakCevir(basis: unknown): "kod" | "barkod" | "ad" {
  if (basis === "barcode") return "barkod";
  if (basis === "model") return "kod";
  return "ad";
}

function jsonAyikla(ham: unknown): Record<string, unknown> | null {
  if (ham && typeof ham === "object" && !Array.isArray(ham)) {
    return ham as Record<string, unknown>;
  }
  if (typeof ham !== "string") return null;
  const temiz = ham
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (!temiz) return null;
  try {
    const cozulmus = JSON.parse(temiz);
    return cozulmus && typeof cozulmus === "object" && !Array.isArray(cozulmus)
      ? (cozulmus as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Ortak JSON sözleşmesini sıfır tahmin ve sıfır kod içi müdahaleyle
 * mevcut SQL / UI `EslesmisFaturaSatiri` yapısına dönüştürür.
 */
export function ortakSozlesmeYanitiniCoz(
  ham: unknown,
  saglayici: "google_gemini_4" | "openrouter_preset",
  kullanim: unknown = null,
): OrtakFaturaCozumSonucu | null {
  const kok = jsonAyikla(ham);
  if (!kok || !Array.isArray(kok.items) || kok.items.length === 0) return null;

  const doc = (kok.document && typeof kok.document === "object"
    ? kok.document
    : {}) as Record<string, unknown>;
  const docUyarilar = Array.isArray(doc.document_discrepancies)
    ? (doc.document_discrepancies as OrtakBelgeUyari[])
        .map((u) => metin(u?.message))
        .filter(Boolean)
    : [];

  const satirlar: EslesmisFaturaSatiri[] = [];
  for (let i = 0; i < kok.items.length; i += 1) {
    const item = kok.items[i] as Record<string, unknown>;
    if (!item || typeof item !== "object") continue;

    const inv = (item.invoice_data && typeof item.invoice_data === "object"
      ? item.invoice_data
      : {}) as Record<string, unknown>;
    const prod = (item.vixrex_product_json && typeof item.vixrex_product_json === "object"
      ? item.vixrex_product_json
      : {}) as Record<string, unknown>;
    const val = (item.validation && typeof item.validation === "object"
      ? item.validation
      : {}) as Record<string, unknown>;
    const media = (item.media && typeof item.media === "object"
      ? item.media
      : {}) as Record<string, unknown>;

    const satirNo = Number.parseInt(metin(item.row_id), 10) || i + 1;
    const rawLine = metin(item.raw_invoice_line);
    const code = metin(item.code);
    const barcode = metin(item.barcode);
    const title = metin(prod.title) || rawLine || code || barcode;
    if (!title) continue;

    const brand = metin(prod.brand) || metin(item.brand);
    const variant = metin(prod.variant);
    const size = metin(prod.size) || metin(item.size);
    const category = metin(prod.category_suggestion);
    const shortDesc = metin(prod.short_description);
    const officialUrl = metin(val.official_product_url);
    const officialDomain = metin(val.official_domain);
    const officialManufacturer = metin(val.official_manufacturer);
    const rightsStatus = metin(media.rights_status) || "unknown";

    const gorseller = [
      ...new Set(
        [
          metin(media.selected_image_url),
          metin(media.image_url),
          ...(Array.isArray(media.image_urls) ? media.image_urls.map((u) => metin(u)) : []),
        ].filter((u) => u.startsWith("https://")),
      ),
    ];

    const kaynaklar = Array.isArray(item.sources)
      ? (item.sources as Array<Record<string, unknown>>)
          .filter((s) => s && typeof s === "object" && metin(s.url).startsWith("https://"))
          .map((s) => ({
            url: metin(s.url),
            title: metin(s.title),
            source_type: metin(s.source_type),
          }))
      : [];

    const discrepancies = Array.isArray(item.discrepancies)
      ? (item.discrepancies as OrtakBelgeUyari[])
          .map((d) => metin(d?.message))
          .filter(Boolean)
      : [];

    const status = metin(val.status);
    const sonuc = sonucCevir(status);
    const dogrulamaDurumu =
      status === "verified"
        ? "Doğrulandı"
        : status === "not_found"
          ? "Bulunamadı"
          : "Kontrol Gerekli";

    const izinDurumu: "yok" | "bekliyor" | "var" =
      rightsStatus === "verified_supplier_permission" || rightsStatus === "verified_feed_terms"
        ? "var"
        : officialUrl
          ? "bekliyor"
          : "yok";

    const quantity = sayi(inv.quantity);
    const unitPrice = sayi(inv.unit_price);
    const totalAmount =
      sayi(inv.total_amount) ??
      (quantity !== null && unitPrice !== null ? Number((quantity * unitPrice).toFixed(2)) : null);

    satirlar.push({
      satirNo,
      hamSatir: rawLine || title,
      model: code,
      ad: title,
      barkod: barcode,
      varyant: variant,
      beden: size,
      marka: brand,
      adet: quantity,
      birim: metin(inv.unit),
      alisBirimFiyat: unitPrice,
      satirToplam: totalAmount,
      guven: sayi(item.confidence) ?? 0,
      uretici: officialManufacturer || undefined,
      dogrulamaDurumu,
      eksikler: discrepancies,
      gorselDogrulamaDurumu: metin(media.verification_status) || undefined,
      kaynaklar,
      siteAd: title,
      siteAciklama: shortDesc,
      siteGorsel: gorseller[0] ?? "",
      siteGorseller: gorseller,
      siteSayfa: officialUrl,
      siteKategori: category || undefined,
      siteMarka: brand || undefined,
      sonuc,
      uyari: discrepancies.length ? discrepancies.join(" · ") : undefined,
      katalog: {
        satirNo,
        uretici: officialManufacturer || undefined,
        dogrulamaDurumu,
        eksikler: discrepancies,
        gorselDogrulamaDurumu: metin(media.verification_status) || undefined,
        kaynaklar,
        firma: officialManufacturer || brand,
        kaynakFirma: officialManufacturer || brand,
        dayanak: dayanakCevir(val.match_basis),
        izinDurumu,
        resmiAd: title,
        marka: brand,
        aciklama: shortDesc,
        gorseller,
        gorselAdaylari: gorseller,
        kaynak: officialUrl,
        ...(officialDomain ? { official_domain: officialDomain, resmiAlanAdi: officialDomain } : {}),
        ...(category ? { kategori: category } : {}),
        ...(size ? { beden: size } : {}),
        ...(variant ? { varyant: variant } : {}),
      } as EslesmisFaturaSatiri["katalog"],
    });
  }

  if (!satirlar.length) return null;

  const belgeAdedi =
    sayi(doc.declared_total_quantity) ??
    satirlar.reduce((toplam, s) => toplam + (s.adet ?? 0), 0);

  return {
    belgeTuru: metin(doc.document_type) || "fatura",
    belgeAdedi: belgeAdedi > 0 ? belgeAdedi : null,
    malBedeli: sayi(doc.goods_total),
    kdvTutari: sayi(doc.vat_total),
    indirimTutari: sayi(doc.discount_total),
    odenecekToplam: sayi(doc.payable_total),
    belgeUyarisi: docUyarilar.length ? docUyarilar.join(" · ") : null,
    satirlar,
    kullanim,
    saglayici,
  };
}

function veriUrlParcala(dataUrl: string): { mimeType: string; data: string } | null {
  const eslesme = /^data:([^;]+);base64,([\s\S]+)$/.exec(dataUrl.trim());
  if (!eslesme) return null;
  return { mimeType: eslesme[1].trim(), data: eslesme[2].trim() };
}

/** 1. Hat: Google Gemini 4 Hydrogen — ortak şema + Google Search + URL Context (sıfır temperature uyarısı). */
export async function googleOrtakFaturaUret(
  goruntu: string | string[],
  fetcher: typeof fetch = fetch,
): Promise<OrtakFaturaCozumSonucu> {
  const anahtar = geminiPrizAnahtari();
  if (!anahtar) throw new Error("GEMINI_ANAHTAR_YOK");

  const sayfalar = (Array.isArray(goruntu) ? goruntu : [goruntu])
    .map(veriUrlParcala)
    .filter((p): p is { mimeType: string; data: string } => Boolean(p));
  if (!sayfalar.length) throw new Error("FOTOGRAFTA_YAZI_YOK");

  const model = kurumsalGeminiModeli();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const govde = {
    systemInstruction: {
      parts: [{ text: VIXREX_FATURA_KURUMSAL_ISTEMI }],
    },
    contents: [
      {
        role: "user",
        parts: [
          ...sayfalar.map((p) => ({
            inlineData: { mimeType: p.mimeType, data: p.data },
          })),
          {
            text: "Bu fatura belgesindeki tüm ürün satırlarını oku, resmî üretici/marka sayfalarından doğrula ve yalnızca verilen JSON şemasına uyan çıktıyı üret.",
          },
        ],
      },
    ],
    tools: [{ googleSearch: {} }, { urlContext: {} }],
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: VIXREX_FATURA_ORTAK_SEMASI,
    },
  };

  const denetleyici = new AbortController();
  const zamanlayici = setTimeout(() => denetleyici.abort(), faturaPrizZamanSiniri());
  try {
    const yanit = await fetcher(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": anahtar,
      },
      body: JSON.stringify(govde),
      signal: denetleyici.signal,
    });
    if (!yanit.ok) {
      throw new Error(`GEMINI_ORTAK_HTTP_${yanit.status}`);
    }
    const json = (await yanit.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: unknown;
    };
    const metinCikti = json.candidates?.[0]?.content?.parts
      ?.map((p) => (typeof p.text === "string" ? p.text : ""))
      .join("")
      .trim();
    const sonuc = ortakSozlesmeYanitiniCoz(
      metinCikti,
      "google_gemini_4",
      json.usageMetadata ?? null,
    );
    if (!sonuc) throw new Error("FOTOGRAFTA_YAZI_YOK");
    return sonuc;
  } finally {
    clearTimeout(zamanlayici);
  }
}

/** 2. Hat (Yedek): OpenRouter @preset/vixrex-fatura-kurumsal — birebir aynı ortak şema + response-healing. */
export async function openRouterOrtakFaturaUret(
  goruntu: string | string[],
  fetcher: typeof fetch = fetch,
): Promise<OrtakFaturaCozumSonucu> {
  const anahtar = openRouterPrizAnahtari() || faturaPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");

  const sayfalar = (Array.isArray(goruntu) ? goruntu : [goruntu])
    .map((u) => u.trim())
    .filter(Boolean);
  if (!sayfalar.length) throw new Error("FOTOGRAFTA_YAZI_YOK");

  const endpoint =
    process.env.OPENROUTER_BASE_URL?.trim() ||
    process.env.FATURA_PRIZ_URL?.trim() ||
    VARSAYILAN_PRIZ_ADRESI;

  const icerik = [
    ...sayfalar.map((url) =>
      url.startsWith("data:application/pdf")
        ? { type: "file", file: { filename: "fatura.pdf", file_data: url } }
        : { type: "image_url", image_url: { url } },
    ),
    {
      type: "text",
      text: "Bu fatura belgesindeki tüm ürün satırlarını oku, resmî üretici/marka sayfalarından doğrula ve yalnızca verilen JSON şemasına uyan çıktıyı üret.",
    },
  ];

  const govde = {
    model: kurumsalOpenRouterHedefi(),
    stream: false,
    provider: {
      order: ["google-ai-studio", "google-vertex"],
      only: ["google-ai-studio", "google-vertex"],
      allow_fallbacks: true,
      require_parameters: true,
      data_collection: "deny",
    },
    plugins: [{ id: "response-healing" }],
    tools: [
      {
        type: "openrouter:web_search",
        parameters: { engine: "auto", max_uses: 8, max_results: 5, max_total_results: 20 },
      },
      {
        type: "openrouter:web_fetch",
        parameters: { engine: "auto", max_uses: 8, max_content_tokens: 32000 },
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "vixrex_fatura_urun_kartlari",
        strict: true,
        schema: VIXREX_FATURA_ORTAK_SEMASI,
      },
    },
    messages: [
      { role: "system", content: VIXREX_FATURA_KURUMSAL_ISTEMI },
      { role: "user", content: icerik },
    ],
  };

  const denetleyici = new AbortController();
  const zamanlayici = setTimeout(() => denetleyici.abort(), faturaPrizZamanSiniri());
  try {
    const yanit = await fetcher(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${anahtar}`,
        "HTTP-Referer": "https://vixrex.com",
        "X-Title": "Vixrex Kurumsal Fatura Akisi",
      },
      body: JSON.stringify(govde),
      signal: denetleyici.signal,
    });
    if (!yanit.ok) {
      throw new Error(`OPENROUTER_ORTAK_HTTP_${yanit.status}`);
    }
    const json = (await yanit.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
      usage?: unknown;
    };
    const hamIcerik = json.choices?.[0]?.message?.content;
    const sonuc = ortakSozlesmeYanitiniCoz(
      hamIcerik,
      "openrouter_preset",
      json.usage ?? null,
    );
    if (!sonuc) throw new Error("FOTOGRAFTA_YAZI_YOK");
    return sonuc;
  } finally {
    clearTimeout(zamanlayici);
  }
}

/** Tek giriş noktası: Gemini birincil, hata halinde otomatik OpenRouter kurumsal preset yedeği. */
export async function ortakKurumsalFaturaOku(
  goruntu: string | string[],
  fetcher: typeof fetch = fetch,
): Promise<OrtakFaturaCozumSonucu> {
  if (geminiPrizAktifMi()) {
    try {
      return await googleOrtakFaturaUret(goruntu, fetcher);
    } catch (hata) {
      if (hata instanceof Error && hata.message === "FOTOGRAFTA_YAZI_YOK") throw hata;
      const mesaj = (hata instanceof Error ? hata.message : String(hata ?? "BILINMEYEN_HATA"))
        .replace(/([?&]key=)[^&\s"']+/gi, "$1***")
        .replace(/AIza[0-9A-Za-z_-]{10,}/g, "***")
        .slice(0, 180);
      console.warn(
        "[faturaOrtakSozlesme] Google Gemini 4 basarisiz, OpenRouter kurumsal presetine devrediliyor:",
        mesaj,
      );
    }
  }
  return openRouterOrtakFaturaUret(goruntu, fetcher);
}

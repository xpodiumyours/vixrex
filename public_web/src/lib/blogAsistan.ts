import type { Interactions } from "@google/genai";
import sanitizeHtmlLib from "sanitize-html";
import {
  BLOG_YAYIN_ESIGI,
  blogSeoAnalizi,
  blogYayinEngelleri,
} from "@/lib/blogSeo";
import { geminiPrizAnahtari } from "@/lib/faturaPrizAyarlari";
import { yasakAsistanTerimiVarMi } from "@/lib/vixrexAsistanKalkan";
import {
  asistanGirdisiniKural32Temizle,
  googleAsistanInteractionMetniniCikar,
  googleAsistanIstemcisiOlustur,
  jsonCiktisiniCoz,
  maskeliAsistanHatasi,
} from "@/lib/vixrexAsistanPriz";

export interface VitrinUrunBaglantisi {
  ad: string;
  slug: string;
  marka?: string | null;
}

export interface VitrinOzeti {
  slug: string;
  ad: string;
  kategori: string;
  il?: string;
  ilce?: string;
  adres?: string;
  calismaSaatleri?: string;
  whatsapp?: string;
  urunler: string[];
  urunBaglantilari?: VitrinUrunBaglantisi[];
}

export interface BlogKonusu {
  konu: string;
  baslik: string;
  gerekce: string;
}

export interface BlogTaslagi {
  baslik: string;
  ozet: string;
  icerik: string;
  hedefKonu: string;
  hedefSehir: string;
  tur: string;
  notlar: string[];
}

export const BLOG_TAZELEME_GUN = 120;

const IZINLI_ETIKETLER = ["p", "h2", "h3", "ul", "li", "strong", "a"];
const KONU_ZAMAN_SINIRI_MS = 30_000;
const TASLAK_ZAMAN_SINIRI_MS = 45_000;

export const BLOG_KONULARI_SEMASI = {
  type: "object",
  additionalProperties: false,
  required: ["konular"],
  properties: {
    konular: {
      type: "array",
      description:
        "3 veya 4 öğeli yerel fiziksel mağaza blog konusu önerisi dizisi; yalnızca vitrindeki gerçek ürün, marka, kategori ve ilçe/il verisine dayanır.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["konu", "baslik", "gerekce"],
        properties: {
          konu: {
            type: "string",
            description:
              "2-4 kelimelik hedef arama konusu (gerçek ürün, marka veya uzmanlık alanı).",
          },
          baslik: {
            type: "string",
            description:
              "Kesinlikle 32 ile 58 karakter arası doğal Türkçe rehber başlığı; yapay zeka, AI, bot, Gemini, otomatik kelimeleri ve uydurma istatistik/fiyat içermez.",
          },
          gerekce: {
            type: "string",
            description:
              "Bu konunun o ilçedeki mağaza müşterisinin arama niyetine neden hitap ettiğini açıklayan 1 cümlelik Türkçe gerekçe.",
          },
        },
      },
    },
  },
} as const;

export const BLOG_TASLAGI_SEMASI = {
  type: "object",
  additionalProperties: false,
  required: ["baslik", "ozet", "icerik_html", "hedef_konu", "hedef_sehir", "notlar"],
  properties: {
    baslik: {
      type: "string",
      description:
        "Kesinlikle 32 ile 58 karakter arası Türkçe makale başlığı; hedef_konu ve varsa hedef_sehir başlıkta doğal biçimde yer almalıdır.",
    },
    ozet: {
      type: "string",
      description:
        "Kesinlikle 85 ile 155 karakter arası Türkçe Google arama özeti (meta description).",
    },
    icerik_html: {
      type: "string",
      description:
        "Kesinlikle en az 340 kelime (350-550 kelime arası), yalnızca <p>, <h2>, <h3>, <ul>, <li>, <strong> ve <a href=\"/v/<magazaSlug>/urun/<gercekUrunSlug>\"> veya <a href=\"/v/<magazaSlug>\"> temiz HTML etiketleriyle yazılmış özgün Türkçe mağaza rehberi. <h1> ve Markdown ## kesinlikle yasaktır.",
    },
    hedef_konu: {
      type: "string",
      description:
        "2-4 kelimelik hedef konu; baslik ve icerik_html içinde birebir geçmelidir.",
    },
    hedef_sehir: {
      type: "string",
      description:
        "Mağazanın ilçesi (yoksa ili, ikisi de yoksa boş metin); doluysa baslik ve icerik_html içinde birebir geçmelidir.",
    },
    notlar: {
      type: "array",
      description:
        "Esnafa yazıyı yayınlamadan önce vitrinine özel kontrol edebileceği 1-3 kısa Türkçe editör notu.",
      items: {
        type: "string",
      },
    },
  },
} as const;

function blogAsistanModeli(): string {
  return (
    (process.env.GEMINI_VITRIN_SEO_MODEL || "").trim() ||
    (process.env.GEMINI_ASISTAN_MODEL || "").trim() ||
    "gemini-4-hydrogen"
  );
}

function tekSatir(deger: unknown): string {
  if (typeof deger !== "string") return "";
  return deger.trim().replace(/\s+/g, " ");
}

function turkceKatla(deger: string): string {
  return deger
    .replace(/\u0130/g, "i")
    .replace(/I/g, "i")
    .replace(/\u0131/g, "i")
    .replace(/\u011e/g, "g")
    .replace(/\u011f/g, "g")
    .replace(/\u00dc/g, "u")
    .replace(/\u00fc/g, "u")
    .replace(/\u015e/g, "s")
    .replace(/\u015f/g, "s")
    .replace(/\u00d6/g, "o")
    .replace(/\u00f6/g, "o")
    .replace(/\u00c7/g, "c")
    .replace(/\u00e7/g, "c")
    .toLowerCase();
}

function gorunmezYapayZekaIhlaliVarMi(
  metin: string,
  izinliIfadeler: readonly string[],
): boolean {
  if (yasakAsistanTerimiVarMi(metin, izinliIfadeler)) return true;
  let kontrol = turkceKatla(metin);
  for (const ifade of izinliIfadeler) {
    const katli = turkceKatla(ifade.trim());
    if (katli.length >= 2) {
      kontrol = kontrol.replaceAll(katli, " ");
    }
  }
  return /\b(?:otomatik|bot|yapay\s*zeka|ai|gemini)\b/.test(kontrol);
}

function vitrinBaglaminiHazirla(vitrin: VitrinOzeti) {
  const slug = tekSatir(vitrin.slug);
  const ad = asistanGirdisiniKural32Temizle(tekSatir(vitrin.ad));
  const kategori = asistanGirdisiniKural32Temizle(tekSatir(vitrin.kategori));
  const il = asistanGirdisiniKural32Temizle(tekSatir(vitrin.il));
  const ilce = asistanGirdisiniKural32Temizle(tekSatir(vitrin.ilce));
  const adres = asistanGirdisiniKural32Temizle(tekSatir(vitrin.adres));
  const calismaSaatleri = asistanGirdisiniKural32Temizle(
    tekSatir(vitrin.calismaSaatleri),
  );
  const urunler = (vitrin.urunler ?? [])
    .map((u) => asistanGirdisiniKural32Temizle(tekSatir(u)))
    .filter(Boolean)
    .slice(0, 25);
  const urunBaglantilari = (vitrin.urunBaglantilari ?? [])
    .map((bag) => ({
      ad: asistanGirdisiniKural32Temizle(tekSatir(bag.ad)),
      slug: tekSatir(bag.slug),
      marka: bag.marka
        ? asistanGirdisiniKural32Temizle(tekSatir(bag.marka))
        : null,
    }))
    .filter((bag) => Boolean(bag.ad) && Boolean(bag.slug))
    .slice(0, 25);

  const izinliIfadeler = [
    ad,
    kategori,
    ...urunler,
    ...urunBaglantilari.map((b) => b.ad),
    ...urunBaglantilari.map((b) => b.marka ?? "").filter(Boolean),
  ].filter(Boolean);

  return {
    slug,
    ad,
    kategori,
    il,
    ilce,
    konum: ilce || il,
    adres,
    calismaSaatleri,
    whatsappVar: Boolean(tekSatir(vitrin.whatsapp)),
    urunler,
    urunBaglantilari,
    izinliIfadeler,
  };
}

function taslakHtmlTemizle(
  hamHtml: string,
  storeSlug: string,
  gecerliUrunSluglari: ReadonlySet<string>,
): string | null {
  const ham = hamHtml.trim();
  if (!ham) return null;
  if (/<h1[\s>]/i.test(ham)) return null;
  if (/(?:^|\n)\s*#{1,6}\s+\S/.test(ham)) return null;

  const vitrinKok = `/v/${storeSlug}`;
  const yazilarYolu = `/v/${storeSlug}/yazilar`;
  const urunOneki = `/v/${storeSlug}/urun/`;

  const temiz = sanitizeHtmlLib(ham, {
    allowedTags: IZINLI_ETIKETLER,
    allowedAttributes: {
      a: ["href"],
    },
    allowedSchemes: ["https", "http"],
    allowedSchemesAppliedToAttributes: ["href"],
    allowProtocolRelative: false,
    transformTags: {
      a: (_etiket, oznitelikler) => {
        const href = (oznitelikler.href ?? "").trim();
        if (href === vitrinKok || href === yazilarYolu) {
          const baglantiAttribs: Record<string, string> = { href };
          return { tagName: "a", attribs: baglantiAttribs };
        }
        if (href.startsWith(urunOneki)) {
          const adaySlug = href.slice(urunOneki.length).replace(/\/+$/, "");
          if (adaySlug && gecerliUrunSluglari.has(adaySlug)) {
            const urunAttribs: Record<string, string> = {
              href: `${urunOneki}${adaySlug}`,
            };
            return {
              tagName: "a",
              attribs: urunAttribs,
            };
          }
        }
        const bosAttribs: Record<string, string> = {};
        return { tagName: "span", attribs: bosAttribs };
      },
    },
    disallowedTagsMode: "discard",
  }).trim();

  return temiz || null;
}

export async function blogKonulariUret(
  vitrin: VitrinOzeti,
  opsiyonlar?: { fetcher?: typeof fetch },
): Promise<BlogKonusu[]> {
  const anahtar = geminiPrizAnahtari();
  if (!anahtar) return [];

  const baglam = vitrinBaglaminiHazirla(vitrin);
  if (!baglam.slug) return [];

  const sistemTalimati = [
    "Sen yerel fiziksel mağaza vitrinleri için Google Search destekli Türkçe içerik ve yerel SEO uzmanısın.",
    "MUTLAK GÖRÜNMEZ YAPAY ZEKA KURALI: Ürettiğin hiçbir metinde kesinlikle 'yapay zeka', 'AI', 'bot', 'Gemini', 'otomatik', 'LLM' veya 'dil modeli' ifadeleri geçemez.",
    "MUTLAK GERÇEKLİK KURALI: Yalnızca verilen gerçek mağaza kategorisi, ilçe/il ve vitrindeki gerçek ürün/marka verisini kullan; olmayan ürün, kuruluş yılı, sahte aile hikayesi, uydurma fiyat/istatistik, kargo veya online ödeme iddiası kesinlikle uydurma.",
    "3 veya 4 adet yerel arama niyeti yüksek, mağazada yerinde inceleme ve ürün seçimi odaklı blog konusu öner; her baslik kesinlikle 32 ile 58 karakter arasında olmalıdır.",
  ].join("\n");

  const tools: Interactions.Tool[] = [{ type: "google_search" }];

  try {
    const istemci = googleAsistanIstemcisiOlustur(anahtar, opsiyonlar?.fetcher);
    const yanit = await istemci.interactions.create(
      {
        model: blogAsistanModeli(),
        system_instruction: sistemTalimati,
        input: JSON.stringify({
          magaza: {
            slug: baglam.slug,
            ad: baglam.ad || null,
            kategori: baglam.kategori || null,
            il: baglam.il || null,
            ilce: baglam.ilce || null,
          },
          urunler: baglam.urunler,
          urun_baglantilari: baglam.urunBaglantilari,
        }),
        tools,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: BLOG_KONULARI_SEMASI,
        },
        store: false,
        background: false,
      },
      { timeout_ms: KONU_ZAMAN_SINIRI_MS },
    );

    const hamMetin = googleAsistanInteractionMetniniCikar(
      yanit as unknown as Record<string, unknown>,
    );
    const cozulen = jsonCiktisiniCoz(hamMetin);
    if (!cozulen || !Array.isArray(cozulen.konular)) return [];

    const sonuc: BlogKonusu[] = [];
    for (const oge of cozulen.konular.slice(0, 6)) {
      if (!oge || typeof oge !== "object") continue;
      const kayit = oge as Record<string, unknown>;
      const konu = tekSatir(kayit.konu);
      const baslik = tekSatir(kayit.baslik);
      const gerekce = tekSatir(kayit.gerekce);
      if (!konu || !baslik || !gerekce) continue;
      if (
        gorunmezYapayZekaIhlaliVarMi(konu, baglam.izinliIfadeler) ||
        gorunmezYapayZekaIhlaliVarMi(baslik, baglam.izinliIfadeler) ||
        gorunmezYapayZekaIhlaliVarMi(gerekce, baglam.izinliIfadeler)
      ) {
        continue;
      }
      sonuc.push({ konu, baslik, gerekce });
    }
    return sonuc;
  } catch (hata) {
    console.error("[blogAsistan] konu uretim hatasi:", maskeliAsistanHatasi(hata));
    return [];
  }
}

export async function blogTaslagiUret(
  vitrin: VitrinOzeti,
  konu: string,
  opsiyonlar?: { fetcher?: typeof fetch },
): Promise<BlogTaslagi | null> {
  const anahtar = geminiPrizAnahtari();
  if (!anahtar) return null;

  const baglam = vitrinBaglaminiHazirla(vitrin);
  if (!baglam.slug) return null;

  const temizKonu = asistanGirdisiniKural32Temizle(tekSatir(konu));
  const sistemTalimati = [
    "Sen yerel fiziksel mağaza vitrinleri için Google Search doğrulamalı Türkçe uzman rehber yazarı ve yerel SEO uzmanısın.",
    "MUTLAK GÖRÜNMEZ YAPAY ZEKA KURALI: Ürettiğin hiçbir metinde (baslik, ozet, icerik_html, notlar) kesinlikle 'yapay zeka', 'AI', 'bot', 'Gemini', 'otomatik', 'LLM' veya 'dil modeli' ifadeleri geçemez.",
    "MUTLAK GERÇEKLİK KURALI: Asla kuruluş yılı, sahte aile hikayesi, uydurma istatistik/yüzde/fiyat, kargo ile gönderim veya online ödeme uydurma. Fiziksel mağaza vitrinini, raftaki gerçek ürün ve markaları, mağazada yerinde inceleyip teslim alma avantajını ve WhatsApp stok teyidini anlat.",
    "KURAL 32 TİCARİ SIR KALKANI: Toptancı/tedarikçi unvanı, VKN/TCKN, IBAN, fatura numarası, ETTN veya alış fiyatı kesinlikle yazılmaz.",
    "ZORUNLU UZUNLUK VE HTML KURALLARI (Google şema motoru minLength/maxLength anahtarlarını yok saydığı için bu sınırlara harfiyen uy):",
    "1) baslik: Kesinlikle 32 ile 58 karakter arası Türkçe başlık; hedef_konu ve varsa hedef_sehir başlıkta doğal geçmelidir.",
    "2) ozet: Kesinlikle 85 ile 155 karakter arası Türkçe Google arama özeti.",
    "3) hedef_konu: 2-4 kelimelik ana konu; baslik ve icerik_html içinde birebir geçmelidir.",
    `4) hedef_sehir: '${baglam.konum}' (doluysa baslik ve icerik_html içinde birebir geçmelidir).`,
    `5) icerik_html: Kesinlikle en az 340 kelime (350-550 kelime arası), yalnızca <p>, <h2>, <h3>, <ul>, <li>, <strong> ve <a href="/v/${baglam.slug}/urun/<gercekUrunSlug>"> veya <a href="/v/${baglam.slug}"> temiz HTML etiketleriyle yazılmış özgün rehber (<h1> etiketi ve Markdown ## işaretleri kesinlikle YASAK).`,
  ].join("\n");

  const tools: Interactions.Tool[] = [{ type: "google_search" }];
  const gecerliUrunSluglari = new Set(
    baglam.urunBaglantilari.map((b) => b.slug),
  );

  try {
    const istemci = googleAsistanIstemcisiOlustur(anahtar, opsiyonlar?.fetcher);
    const yanit = await istemci.interactions.create(
      {
        model: blogAsistanModeli(),
        system_instruction: sistemTalimati,
        input: JSON.stringify({
          istenen_konu: temizKonu || null,
          magaza: {
            slug: baglam.slug,
            ad: baglam.ad || null,
            kategori: baglam.kategori || null,
            il: baglam.il || null,
            ilce: baglam.ilce || null,
            adres: baglam.adres || null,
            calisma_saatleri: baglam.calismaSaatleri || null,
            whatsapp_aktif: baglam.whatsappVar,
          },
          urunler: baglam.urunler,
          urun_baglantilari: baglam.urunBaglantilari,
        }),
        tools,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: BLOG_TASLAGI_SEMASI,
        },
        store: false,
        background: false,
      },
      { timeout_ms: TASLAK_ZAMAN_SINIRI_MS },
    );

    const hamMetin = googleAsistanInteractionMetniniCikar(
      yanit as unknown as Record<string, unknown>,
    );
    const cozulen = jsonCiktisiniCoz(hamMetin);
    if (!cozulen) return null;

    const baslik = tekSatir(cozulen.baslik);
    const ozet = tekSatir(cozulen.ozet);
    const hedefKonu = tekSatir(cozulen.hedef_konu) || temizKonu;
    const hedefSehir = tekSatir(cozulen.hedef_sehir) || baglam.konum;
    const hamHtml =
      typeof cozulen.icerik_html === "string" ? cozulen.icerik_html : "";

    if (!baslik || !ozet || !hamHtml) return null;
    if (
      gorunmezYapayZekaIhlaliVarMi(baslik, baglam.izinliIfadeler) ||
      gorunmezYapayZekaIhlaliVarMi(ozet, baglam.izinliIfadeler) ||
      gorunmezYapayZekaIhlaliVarMi(hamHtml, baglam.izinliIfadeler)
    ) {
      return null;
    }

    const temizHtml = taslakHtmlTemizle(
      hamHtml,
      baglam.slug,
      gecerliUrunSluglari,
    );
    if (!temizHtml) return null;

    const seoGirdi = {
      title: baslik,
      summary: ozet,
      content: temizHtml,
      topic: hedefKonu,
      city: hedefSehir,
      hasCover: false,
    };
    const engeller = blogYayinEngelleri(seoGirdi);
    const analiz = blogSeoAnalizi(seoGirdi);
    if (engeller.length > 0 || analiz.score < BLOG_YAYIN_ESIGI) {
      return null;
    }

    const notlar = Array.isArray(cozulen.notlar)
      ? cozulen.notlar
          .map((n) => tekSatir(n))
          .filter(
            (n) =>
              n.length > 0 &&
              !gorunmezYapayZekaIhlaliVarMi(n, baglam.izinliIfadeler),
          )
          .slice(0, 5)
      : [];

    return {
      baslik,
      ozet,
      icerik: temizHtml,
      hedefKonu,
      hedefSehir,
      tur: "standard",
      notlar,
    };
  } catch (hata) {
    console.error("[blogAsistan] taslak uretim hatasi:", maskeliAsistanHatasi(hata));
    return null;
  }
}

export interface TazelenecekYazi {
  slug: string;
  title: string;
  gun: number;
}

export function tazelemeGerektirenler(
  yazilar: readonly {
    slug: string;
    title: string;
    status: string;
    updated_at: string;
  }[],
  gunEsigi: number = BLOG_TAZELEME_GUN,
  simdi: number = Date.now(),
): TazelenecekYazi[] {
  return yazilar
    .filter((yazi) => yazi.status === "published")
    .map((yazi) => {
      const guncelleme = Date.parse(yazi.updated_at);
      const gun = Number.isNaN(guncelleme)
        ? 0
        : Math.floor((simdi - guncelleme) / 86_400_000);
      return { slug: yazi.slug, title: yazi.title, gun };
    })
    .filter((yazi) => yazi.gun >= gunEsigi)
    .sort((a, b) => b.gun - a.gun);
}

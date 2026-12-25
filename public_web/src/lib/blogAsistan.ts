import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import sanitizeHtmlLib from "sanitize-html";
import { literalKacislariMetneDonustur } from "@/lib/sanitize";
import {
  BLOG_YAYIN_ESIGI,
  blogSeoAnalizi,
  blogYayinEngelleri,
} from "@/lib/blogSeo";
import { blogSlugUret } from "@/lib/blogSlug";
import { geminiPrizAnahtari } from "@/lib/faturaPrizAyarlari";
import { notifyIndexNowUrls } from "@/lib/indexNow";
import { cozMagazaPaketDurumu } from "@/lib/magazaPaketDurumu";
import { turkceSeoSlug, vitrinMarkaRafiniCikar } from "@/lib/otomatikYerelSeo";
import { kural32GizliMetinMi } from "@/lib/productCardPresentation";
import {
  abartiVeyaSismeIhlaliVarMi,
  yasakAsistanTerimiVarMi,
} from "@/lib/vixrexAsistanKalkan";
import {
  asistanGirdisiniKural32Temizle,
  googleAsistanInteractionMetniniCikar,
  googleAsistanIstemcisiOlustur,
  jsonCiktisiniCoz,
  maskeliAsistanHatasi,
} from "@/lib/vixrexAsistanPriz";
import {
  aiKullanimOzetleriniBirlestir,
  aiKullanimTelemetrisiniKaydet,
  interactionKullanimParcasiniCoz,
  type AiKullanimOzeti,
  type AiKullanimParcasi,
} from "@/lib/aiKullanimTelemetri";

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
  yasakliIlceBasliklari?: string[];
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
  kullanimOzeti?: AiKullanimOzeti;
}

export const BLOG_TAZELEME_GUN = 120;

const IZINLI_ETIKETLER = ["p", "h2", "h3", "ul", "li", "strong", "a"];
const KONU_ZAMAN_SINIRI_MS = 30_000;
const TASLAK_ZAMAN_SINIRI_MS = 45_000;
const INTERACTION_SILME_ZAMAN_SINIRI_MS = 10_000;
const YEREL_MARKA_SAYFASI_RE =
  /^\/kesfet\/yerel\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;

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
        "Kesinlikle en az 340 kelime (350-550 kelime arası), yalnızca <p>, <h2>, <h3>, <ul>, <li>, <strong> ve <a href=\"/v/<magazaSlug>/urun/<gercekUrunSlug>\">, <a href=\"/v/<magazaSlug>\"> veya <a href=\"/kesfet/yerel/<ilceSlug>/<markaSlug>\"> temiz HTML etiketleriyle yazılmış özgün Türkçe mağaza rehberi. <h1> ve Markdown ## kesinlikle yasaktır.",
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
  return literalKacislariMetneDonustur(deger).trim().replace(/\s+/g, " ");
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

const SABIT_FIYAT_YASAGI =
  "FİYAT KURALI: Blog gövdesine bayatlayacak sabit TL rakamı yazma; bunun yerine ürün bağlantısı ve mevcut beden/kumaş bilgisini kullan.";

function ilceTekrarYasagiCumlesi(basliklar: readonly string[]): string | null {
  if (basliklar.length === 0) return null;
  return `İLÇEDEKİ MEVCUT BAŞLIKLAR — TEKRAR YASAĞI: Aynı ilçede diğer mağazalarda şu rehber başlıkları zaten yayınlandı: ${basliklar.join(", ")}. Kopya içerik oluşmaması için bu başlıkları, aynı açıyı ve kalıp soruları kesinlikle tekrarlama; bu mağazanın kendi mahallesi ve rafındaki ürün-beden kombinasyonuna özel farklı bir açı üret.`;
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
  const yasakliIlceBasliklari = (vitrin.yasakliIlceBasliklari ?? [])
    .map((baslik) => asistanGirdisiniKural32Temizle(tekSatir(baslik)))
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

  const ilceSlug = turkceSeoSlug(ilce);
  const markaRafi = vitrinMarkaRafiniCikar(
    urunBaglantilari.map((bag, idx) => ({
      id: `${bag.slug}-${idx}`,
      slug: bag.slug,
      name: bag.ad,
      brand: bag.marka,
    })),
  );
  const yerelMarkaSayfalari: Array<{ marka: string; url: string }> = ilceSlug
    ? markaRafi.map((marka) => ({
        marka: marka.marka,
        url: `/kesfet/yerel/${ilceSlug}/${marka.markaSlug}`,
      }))
    : [];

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
    yasakliIlceBasliklari,
    yerelMarkaSayfalari,
    izinliIfadeler,
  };
}

function taslakHtmlTemizle(
  hamHtml: string,
  storeSlug: string,
  gecerliUrunSluglari: ReadonlySet<string>,
): string | null {
  const ham = literalKacislariMetneDonustur(hamHtml).trim();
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
        const normHref = href.replace(/\/+$/, "");
        if (normHref === vitrinKok || normHref === yazilarYolu) {
          const baglantiAttribs: Record<string, string> = { href: normHref };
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
        const yerelEslesme = YEREL_MARKA_SAYFASI_RE.exec(href);
        if (yerelEslesme) {
          const yerelAttribs: Record<string, string> = {
            href: `/kesfet/yerel/${yerelEslesme[1]}/${yerelEslesme[2]}`,
          };
          return {
            tagName: "a",
            attribs: yerelAttribs,
          };
        }
        const bosAttribs: Record<string, string> = {};
        return { tagName: "span", attribs: bosAttribs };
      },
    },
    disallowedTagsMode: "discard",
  }).trim();

  return temiz || null;
}

function taslakYanitiniDegerlendir(params: {
  cozulen: Record<string, unknown>;
  temizKonu: string;
  baglam: ReturnType<typeof vitrinBaglaminiHazirla>;
  gecerliUrunSluglari: ReadonlySet<string>;
}) {
  const { cozulen, temizKonu, baglam, gecerliUrunSluglari } = params;
  const baslik = tekSatir(cozulen.baslik);
  const ozet = tekSatir(cozulen.ozet);
  const hedefKonu = tekSatir(cozulen.hedef_konu) || temizKonu;
  const hedefSehir = tekSatir(cozulen.hedef_sehir) || baglam.konum;
  const hamHtml =
    typeof cozulen.icerik_html === "string" ? cozulen.icerik_html : "";

  const tekSatirHtml = tekSatir(hamHtml);
  const aiIhlali =
    (Boolean(baslik) &&
      (gorunmezYapayZekaIhlaliVarMi(baslik, baglam.izinliIfadeler) ||
        abartiVeyaSismeIhlaliVarMi(baslik, baglam.izinliIfadeler) ||
        kural32GizliMetinMi(baslik) ||
        asistanGirdisiniKural32Temizle(baslik) !== baslik)) ||
    (Boolean(ozet) &&
      (gorunmezYapayZekaIhlaliVarMi(ozet, baglam.izinliIfadeler) ||
        abartiVeyaSismeIhlaliVarMi(ozet, baglam.izinliIfadeler) ||
        kural32GizliMetinMi(ozet) ||
        asistanGirdisiniKural32Temizle(ozet) !== ozet)) ||
    (Boolean(tekSatirHtml) &&
      (gorunmezYapayZekaIhlaliVarMi(tekSatirHtml, baglam.izinliIfadeler) ||
        abartiVeyaSismeIhlaliVarMi(tekSatirHtml, baglam.izinliIfadeler) ||
        kural32GizliMetinMi(tekSatirHtml) ||
        asistanGirdisiniKural32Temizle(tekSatirHtml) !== tekSatirHtml));

  const temizHtml = hamHtml
    ? taslakHtmlTemizle(hamHtml, baglam.slug, gecerliUrunSluglari)
    : null;

  const seoGirdi = {
    title: baslik,
    summary: ozet,
    content: temizHtml ?? "",
    topic: hedefKonu,
    city: hedefSehir,
    hasCover: false,
  };
  const engeller = blogYayinEngelleri(seoGirdi);
  const analiz = blogSeoAnalizi(seoGirdi);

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
    hedefKonu,
    hedefSehir,
    temizHtml,
    notlar,
    aiIhlali,
    engeller,
    analiz,
  };
}

export async function blogKonulariUret(
  vitrin: VitrinOzeti,
  opsiyonlar?: { fetcher?: typeof fetch; admin?: SupabaseClient; storeId?: string },
): Promise<BlogKonusu[]> {
  const anahtar = geminiPrizAnahtari();
  if (!anahtar) return [];

  const baglam = vitrinBaglaminiHazirla(vitrin);
  if (!baglam.slug) return [];

  const ilceTekrarYasagi = ilceTekrarYasagiCumlesi(
    baglam.yasakliIlceBasliklari,
  );
  const sistemTalimati = [
    "Sen yerel fiziksel mağaza vitrinleri için Türkçe içerik ve yerel SEO uzmanısın.",
    "MUTLAK GÖRÜNMEZ YAPAY ZEKA KURALI: Ürettiğin hiçbir metinde kesinlikle 'yapay zeka', 'AI', 'bot', 'Gemini', 'otomatik', 'LLM' veya 'dil modeli' ifadeleri geçemez.",
    "MUTLAK GERÇEKLİK KURALI: Yalnızca verilen gerçek mağaza kategorisi, ilçe/il ve vitrindeki gerçek ürün/marka verisini kullan; olmayan ürün, kuruluş yılı, sahte aile hikayesi, uydurma fiyat/istatistik, kargo veya online ödeme iddiası kesinlikle uydurma.",
    SABIT_FIYAT_YASAGI,
    ...(ilceTekrarYasagi ? [ilceTekrarYasagi] : []),
    "3 veya 4 adet yerel arama niyeti yüksek, mağazada yerinde inceleme ve ürün seçimi odaklı blog konusu öner; her baslik kesinlikle 32 ile 58 karakter arasında olmalıdır.",
  ].join("\n");

  const baslangicMs = Date.now();
  const model = blogAsistanModeli();
  let parca: AiKullanimParcasi | null = null;
  let basarili = false;
  try {
    const istemci = googleAsistanIstemcisiOlustur(anahtar, opsiyonlar?.fetcher);
    const yanit = await istemci.interactions.create(
      {
        model,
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
          yasakli_ilce_basliklari: baglam.yasakliIlceBasliklari,
        }),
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

    const veri = yanit as unknown as Record<string, unknown>;
    parca = interactionKullanimParcasiniCoz(veri, model);

    const hamMetin = googleAsistanInteractionMetniniCikar(veri);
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
    basarili = sonuc.length > 0;
    return sonuc;
  } catch (hata) {
    console.error("[blogAsistan] konu uretim hatasi:", maskeliAsistanHatasi(hata));
    return [];
  } finally {
    if (parca && opsiyonlar?.admin && opsiyonlar.storeId) {
      const ozet = aiKullanimOzetleriniBirlestir([parca], baslangicMs, model);
      await aiKullanimTelemetrisiniKaydet(opsiyonlar.admin, {
        storeId: opsiyonlar.storeId,
        action: "ai_blog_konu_kullanim",
        ozet,
        detay: { slug: baglam.slug, basarili },
      });
    }
  }
}

export async function blogTaslagiUret(
  vitrin: VitrinOzeti,
  konu: string,
  opsiyonlar?: {
    fetcher?: typeof fetch;
    admin?: SupabaseClient;
    storeId?: string;
    telemetriAksiyonu?: string;
  },
): Promise<BlogTaslagi | null> {
  const anahtar = geminiPrizAnahtari();
  if (!anahtar) return null;

  const baglam = vitrinBaglaminiHazirla(vitrin);
  if (!baglam.slug) return null;

  const temizKonu = asistanGirdisiniKural32Temizle(tekSatir(konu));
  const ilceTekrarYasagi = ilceTekrarYasagiCumlesi(
    baglam.yasakliIlceBasliklari,
  );
  const sistemTalimati = [
    "Sen yerel fiziksel mağaza vitrinleri için Türkçe uzman rehber yazarı ve yerel SEO uzmanısın.",
    "MUTLAK GÖRÜNMEZ YAPAY ZEKA KURALI: Ürettiğin hiçbir metinde (baslik, ozet, icerik_html, notlar) kesinlikle 'yapay zeka', 'AI', 'bot', 'Gemini', 'otomatik', 'LLM' veya 'dil modeli' ifadeleri geçemez.",
    "SIFIR ŞİŞİRME KURALI: 'Türkiye\\'nin lideri', 'eşsiz', 'mükemmel', 'üstün kaliteli', 'sektörün öncüsü' gibi övgü sıfatları ve abartılı pazarlama ifadeleri kesinlikle yasaktır; yalnızca gerçek mağaza ve ürün kanıtlarını yaz.",
    "MUTLAK GERÇEKLİK KURALI: Asla kuruluş yılı, sahte aile hikayesi, uydurma istatistik/yüzde/fiyat, kargo ile gönderim veya online ödeme uydurma. Fiziksel mağaza vitrinini, raftaki gerçek ürün ve markaları, mağazada yerinde inceleyip teslim alma avantajını ve WhatsApp stok teyidini anlat.",
    "KURAL 32 TİCARİ SIR KALKANI: Toptancı/tedarikçi unvanı, VKN/TCKN, IBAN, fatura numarası, ETTN veya alış fiyatı kesinlikle yazılmaz.",
    "ZORUNLU UZUNLUK VE HTML KURALLARI (Google şema motoru minLength/maxLength anahtarlarını yok saydığı için bu sınırlara harfiyen uy):",
    "1) baslik: Kesinlikle 32 ile 58 karakter arası Türkçe başlık; hedef_konu ve varsa hedef_sehir başlıkta doğal geçmelidir.",
    "2) ozet: Kesinlikle 85 ile 155 karakter arası Türkçe Google arama özeti.",
    "3) hedef_konu: 2-4 kelimelik ana konu; baslik ve icerik_html içinde birebir geçmelidir.",
    `4) hedef_sehir: '${baglam.konum}' (doluysa baslik ve icerik_html içinde birebir geçmelidir).`,
    `5) icerik_html: Kesinlikle en az 340 kelime (350-550 kelime arası), yalnızca <p>, <h2>, <h3>, <ul>, <li>, <strong> ve <a href="/v/${baglam.slug}/urun/<gercekUrunSlug>">, <a href="/v/${baglam.slug}"> veya bağlamda verilmişse <a href="/kesfet/yerel/<ilceSlug>/<markaSlug>"> temiz HTML etiketleriyle yazılmış özgün rehber (<h1> etiketi ve Markdown ## işaretleri kesinlikle YASAK).`,
    `6) ${SABIT_FIYAT_YASAGI}`,
    ...(ilceTekrarYasagi ? [ilceTekrarYasagi] : []),
  ].join("\n");

  const model = blogAsistanModeli();
  const gecerliUrunSluglari = new Set(
    baglam.urunBaglantilari.map((b) => b.slug),
  );
  const istemci = googleAsistanIstemcisiOlustur(anahtar, opsiyonlar?.fetcher);
  const silinecekIdler: string[] = [];
  const kullanimParcalari: AiKullanimParcasi[] = [];
  const baslangicMs = Date.now();
  const telemetriAksiyonu =
    opsiyonlar?.telemetriAksiyonu?.trim() || "ai_blog_taslak_kullanim";
  let telemetriKaydedildi = false;

  try {
    const yanit = await istemci.interactions.create(
      {
        model,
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
          yasakli_ilce_basliklari: baglam.yasakliIlceBasliklari,
          yerel_marka_sayfalari: baglam.yerelMarkaSayfalari,
        }),
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: BLOG_TASLAGI_SEMASI,
        },
        store: true,
        background: false,
      },
      { timeout_ms: TASLAK_ZAMAN_SINIRI_MS },
    );

    const ilkVeri = yanit as unknown as Record<string, unknown>;
    kullanimParcalari.push(interactionKullanimParcasiniCoz(ilkVeri, model));
    const ilkId =
      typeof (yanit as { id?: unknown })?.id === "string"
        ? (yanit as { id: string }).id.trim()
        : "";
    if (ilkId && !silinecekIdler.includes(ilkId)) {
      silinecekIdler.push(ilkId);
    }

    const hamMetin = googleAsistanInteractionMetniniCikar(ilkVeri);
    const ilkCozulen = jsonCiktisiniCoz(hamMetin);
    if (!ilkCozulen) return null;

    let degerlendirme = taslakYanitiniDegerlendir({
      cozulen: ilkCozulen,
      temizKonu,
      baglam,
      gecerliUrunSluglari,
    });
    if (degerlendirme.aiIhlali) {
      return null;
    }

    const duzeltmeGerekceleri = [
      ...(!degerlendirme.temizHtml
        ? [
            "icerik_html geçersiz HTML veya yasak etiket içeriyor; <h1> ve Markdown ## kullanmadan en az 300 kelime temiz HTML ile yeniden yaz.",
          ]
        : []),
      ...degerlendirme.engeller,
      ...(degerlendirme.analiz.score < BLOG_YAYIN_ESIGI
        ? degerlendirme.analiz.recommendations
        : []),
    ];

    if (duzeltmeGerekceleri.length > 0 && ilkId) {
      const duzeltmeYaniti = await istemci.interactions.create(
        {
          model,
          previous_interaction_id: ilkId,
          system_instruction: sistemTalimati,
          input: JSON.stringify({
            duzeltilecek_alanlar: duzeltmeGerekceleri,
          }),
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

      const ikinciVeri = duzeltmeYaniti as unknown as Record<string, unknown>;
      kullanimParcalari.push(interactionKullanimParcasiniCoz(ikinciVeri, model));
      const ikinciMetin = googleAsistanInteractionMetniniCikar(ikinciVeri);
      const ikinciCozulen = jsonCiktisiniCoz(ikinciMetin);
      if (!ikinciCozulen) return null;

      degerlendirme = taslakYanitiniDegerlendir({
        cozulen: ikinciCozulen,
        temizKonu,
        baglam,
        gecerliUrunSluglari,
      });
    }

    if (
      degerlendirme.aiIhlali ||
      !degerlendirme.baslik ||
      !degerlendirme.ozet ||
      !degerlendirme.temizHtml ||
      degerlendirme.engeller.length > 0 ||
      degerlendirme.analiz.score < BLOG_YAYIN_ESIGI
    ) {
      return null;
    }

    const kullanimOzeti = aiKullanimOzetleriniBirlestir(
      kullanimParcalari,
      baslangicMs,
      model,
    );
    if (opsiyonlar?.admin && opsiyonlar.storeId && !telemetriKaydedildi) {
      telemetriKaydedildi = true;
      await aiKullanimTelemetrisiniKaydet(opsiyonlar.admin, {
        storeId: opsiyonlar.storeId,
        action: telemetriAksiyonu,
        ozet: kullanimOzeti,
        detay: { slug: baglam.slug, basarili: true },
      });
    }

    return {
      baslik: degerlendirme.baslik,
      ozet: degerlendirme.ozet,
      icerik: degerlendirme.temizHtml,
      hedefKonu: degerlendirme.hedefKonu,
      hedefSehir: degerlendirme.hedefSehir,
      tur: "standard",
      notlar: degerlendirme.notlar,
      kullanimOzeti,
    };
  } catch (hata) {
    console.error("[blogAsistan] taslak uretim hatasi:", maskeliAsistanHatasi(hata));
    return null;
  } finally {
    for (const silinecekId of silinecekIdler) {
      try {
        await istemci.interactions.delete(silinecekId, undefined, {
          timeout_ms: INTERACTION_SILME_ZAMAN_SINIRI_MS,
          retries: { strategy: "none" },
        });
      } catch {}
    }
    if (
      !telemetriKaydedildi &&
      opsiyonlar?.admin &&
      opsiyonlar.storeId &&
      kullanimParcalari.length > 0
    ) {
      telemetriKaydedildi = true;
      const basarisizOzet = aiKullanimOzetleriniBirlestir(
        kullanimParcalari,
        baslangicMs,
        model,
      );
      await aiKullanimTelemetrisiniKaydet(opsiyonlar.admin, {
        storeId: opsiyonlar.storeId,
        action: telemetriAksiyonu,
        ozet: basarisizOzet,
        detay: { slug: baglam.slug, basarili: false },
      });
    }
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

interface OtomatikRehberMagazaSatiri {
  id: string;
  slug: string | null;
  name: string | null;
  shelf_image_url: string | null;
  whatsapp: string | null;
  province_name: string | null;
  district_name: string | null;
  address: string | null;
  working_hours: string | null;
  kategori: string | null;
  business_type: string | null;
  is_published: boolean | null;
  is_demo: boolean | null;
  created_at?: string | null;
  trial_started_at?: string | null;
  premium_expires_at?: string | null;
  plan_tier?: string | null;
}

interface OtomatikRehberUrunSatiri {
  id: string;
  slug: string | null;
  name: string | null;
  brand: string | null;
  image_urls: unknown;
}

interface OtomatikRehberYaziSatiri {
  id: string;
  slug: string;
  title: string;
  status: string;
  published_at: string | null;
  updated_at: string;
}

export interface OtomatikMagazaRehberiSonucu {
  slug: string;
  islem: "eklendi" | "tazelendi";
  seoScore: number;
  kullanimOzeti?: AiKullanimOzeti;
}

function zorunluMagazaBilgileriTamMi(magaza: OtomatikRehberMagazaSatiri): boolean {
  return Boolean(
    tekSatir(magaza.slug) &&
      tekSatir(magaza.name) &&
      tekSatir(magaza.shelf_image_url) &&
      tekSatir(magaza.whatsapp) &&
      tekSatir(magaza.province_name) &&
      tekSatir(magaza.district_name) &&
      tekSatir(magaza.address),
  );
}

function ilkGecerliKapakUrl(urunler: readonly OtomatikRehberUrunSatiri[]): string | null {
  for (const urun of urunler) {
    if (!Array.isArray(urun.image_urls)) continue;
    for (const aday of urun.image_urls) {
      if (typeof aday !== "string") continue;
      const temiz = aday.trim();
      if (!temiz) continue;
      try {
        const parsed = new URL(temiz);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          return temiz;
        }
      } catch {
        continue;
      }
    }
  }
  return null;
}

async function ilcedekiDigerBasliklariGetir(
  admin: SupabaseClient,
  storeId: string,
  ilceAdi: string,
): Promise<string[]> {
  if (!ilceAdi) return [];
  try {
    const { data: digerMagazalar, error: magazaHatasi } = await admin
      .from("stores")
      .select("slug")
      .eq("district_name", ilceAdi)
      .eq("is_published", true)
      .eq("is_demo", false)
      .neq("id", storeId);
    if (magazaHatasi || !Array.isArray(digerMagazalar)) return [];
    const sluglar = digerMagazalar
      .map((s) => tekSatir((s as { slug?: unknown }).slug))
      .filter(Boolean);
    if (sluglar.length === 0) return [];
    const { data: yazilar, error: yaziHatasi } = await admin
      .from("store_articles")
      .select("title")
      .in("store_slug", sluglar)
      .eq("status", "published")
      .limit(25);
    if (yaziHatasi || !Array.isArray(yazilar)) return [];
    return yazilar
      .map((y) => asistanGirdisiniKural32Temizle(tekSatir((y as { title?: unknown }).title)))
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function rehberKotaIade(
  admin: SupabaseClient,
  storeId: string,
): Promise<void> {
  try {
    if (typeof (admin as { rpc?: unknown }).rpc !== "function") return;
    await admin.rpc("refund_assistant_request", {
      p_scope: `otomatik_magaza_rehberi:30d:${storeId}`,
      p_key: "",
      p_window_seconds: 2_592_000,
    });
  } catch {}
}

export async function otomatikMagazaRehberiSenkronizeEt(args: {
  admin: SupabaseClient;
  storeId: string;
  slug?: string;
  fetcher?: typeof fetch;
  simdiMs?: number;
}): Promise<OtomatikMagazaRehberiSonucu | null> {
  const anahtar = geminiPrizAnahtari();
  if (!anahtar) return null;

  const storeId = tekSatir(args.storeId);
  if (!storeId) return null;
  const admin = args.admin;
  if (typeof (admin as { rpc?: unknown }).rpc !== "function") return null;

  const { data: magazaHam, error: magazaHatasi } = await admin
    .from("stores")
    .select(
      "id, slug, name, shelf_image_url, whatsapp, province_name, district_name, address, working_hours, kategori, business_type, is_published, is_demo, created_at, trial_started_at, premium_expires_at, plan_tier",
    )
    .eq("id", storeId)
    .maybeSingle();

  if (magazaHatasi || !magazaHam || typeof magazaHam !== "object") return null;
  const magaza = magazaHam as OtomatikRehberMagazaSatiri;
  if (magaza.is_published !== true || magaza.is_demo === true) return null;
  if (!zorunluMagazaBilgileriTamMi(magaza)) return null;

  const paket = cozMagazaPaketDurumu({
    created_at: magaza.created_at,
    trial_started_at: magaza.trial_started_at,
    premium_expires_at: magaza.premium_expires_at,
    plan_tier: magaza.plan_tier,
  });
  if (
    paket.pasifKartvizit ||
    (!paket.ucretliAktif && !paket.denemeAktif) ||
    paket.kotalar.blogYazisi <= 0
  ) {
    return null;
  }

  const storeSlug = tekSatir(magaza.slug) || tekSatir(args.slug);
  if (!storeSlug) return null;

  const { data: mevcutYazilarHam, error: yaziOkumaHatasi } = await admin
    .from("store_articles")
    .select("id, slug, title, status, published_at, updated_at")
    .eq("store_slug", storeSlug);

  if (yaziOkumaHatasi) return null;
  const mevcutYazilar = Array.isArray(mevcutYazilarHam)
    ? (mevcutYazilarHam as OtomatikRehberYaziSatiri[])
    : [];
  const yayindakiYazilar = mevcutYazilar.filter((y) => y.status === "published");
  const simdiMs = typeof args.simdiMs === "number" ? args.simdiMs : Date.now();
  const tazelenecekler = tazelemeGerektirenler(mevcutYazilar, BLOG_TAZELEME_GUN, simdiMs);
  if (yayindakiYazilar.length > 0 && tazelenecekler.length === 0) {
    return null;
  }

  const { data: urunlerHam, error: urunHatasi } = await admin
    .from("products")
    .select("id, slug, name, brand, image_urls")
    .eq("store_id", storeId)
    .eq("is_active", true)
    .eq("is_visible", true)
    .limit(25);

  if (urunHatasi || !Array.isArray(urunlerHam)) return null;
  const urunler = (urunlerHam as OtomatikRehberUrunSatiri[]).filter(
    (u) => tekSatir(u.slug).length > 0 && tekSatir(u.name).length > 0,
  );
  if (urunler.length === 0) return null;

  const { data: kotaVerisi, error: kotaHatasi } = await admin.rpc(
    "consume_assistant_request",
    {
      p_client_key: `otomatik_magaza_rehberi:30d:${storeId}`,
      p_max_requests: paket.kotalar.blogYazisi,
      p_window_seconds: 2_592_000,
    },
  );
  const kotaSatir = (Array.isArray(kotaVerisi) ? kotaVerisi[0] : kotaVerisi) as
    | { allowed?: unknown }
    | null
    | undefined;
  if (kotaHatasi || !kotaSatir || kotaSatir.allowed !== true) return null;

  const ilceAdi = asistanGirdisiniKural32Temizle(tekSatir(magaza.district_name));
  const yasakliIlceBasliklari = await ilcedekiDigerBasliklariGetir(
    admin,
    storeId,
    ilceAdi,
  );

  const urunBaglantilari: VitrinUrunBaglantisi[] = urunler.map((u) => ({
    ad: tekSatir(u.name),
    slug: tekSatir(u.slug),
    marka: tekSatir(u.brand) || null,
  }));
  const ilkUrun = urunBaglantilari[0];
  const konu =
    ilkUrun.marka && !turkceKatla(ilkUrun.ad).includes(turkceKatla(ilkUrun.marka))
      ? `${ilkUrun.marka} ${ilkUrun.ad}`
      : ilkUrun.ad;

  const vitrinOzeti: VitrinOzeti = {
    slug: storeSlug,
    ad: tekSatir(magaza.name),
    kategori: tekSatir(magaza.business_type) || tekSatir(magaza.kategori),
    il: tekSatir(magaza.province_name),
    ilce: ilceAdi,
    adres: tekSatir(magaza.address),
    calismaSaatleri: tekSatir(magaza.working_hours),
    whatsapp: tekSatir(magaza.whatsapp),
    urunler: urunBaglantilari.map((u) => u.ad),
    urunBaglantilari,
    yasakliIlceBasliklari,
  };

  let taslak: BlogTaslagi | null = null;
  try {
    taslak = await blogTaslagiUret(vitrinOzeti, konu, {
      fetcher: args.fetcher,
      admin,
      storeId,
      telemetriAksiyonu: "ai_blog_rehber_kullanim",
    });
  } catch {
    taslak = null;
  }

  if (!taslak) {
    await rehberKotaIade(admin, storeId);
    return null;
  }

  const kapakGorseli = ilkGecerliKapakUrl(urunler);
  const seoGirdi = {
    title: taslak.baslik,
    summary: taslak.ozet,
    content: taslak.icerik,
    topic: taslak.hedefKonu,
    city: taslak.hedefSehir,
    hasCover: Boolean(kapakGorseli),
  };
  const engeller = blogYayinEngelleri(seoGirdi);
  const analiz = blogSeoAnalizi(seoGirdi);
  if (engeller.length > 0 || analiz.score < BLOG_YAYIN_ESIGI) {
    await rehberKotaIade(admin, storeId);
    return null;
  }

  const nowIso = new Date(simdiMs).toISOString();
  const tazelenecekKayit =
    tazelenecekler.length > 0
      ? mevcutYazilar.find(
          (y) =>
            y.slug === tazelenecekler[0]?.slug &&
            y.published_at &&
            y.updated_at &&
            Date.parse(y.published_at) === Date.parse(y.updated_at),
        )
      : undefined;

  let hedefSlug: string;
  let islem: "eklendi" | "tazelendi";

  if (tazelenecekKayit) {
    const { error: guncelleHatasi } = await admin
      .from("store_articles")
      .update({
        title: taslak.baslik,
        summary: taslak.ozet,
        content: taslak.icerik,
        cover_image_url: kapakGorseli,
        article_type: taslak.tur,
        target_topic: taslak.hedefKonu,
        target_city: taslak.hedefSehir,
        seo_score: analiz.score,
        seo_errors: engeller,
        status: "published",
        published_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", tazelenecekKayit.id)
      .eq("store_slug", storeSlug);

    if (guncelleHatasi) {
      await rehberKotaIade(admin, storeId);
      return null;
    }
    hedefSlug = tazelenecekKayit.slug;
    islem = "tazelendi";
  } else {
    let adaySlug = `rehber-${blogSlugUret(taslak.baslik)}`
      .slice(0, 80)
      .replace(/-+$/g, "");
    if (mevcutYazilar.some((y) => y.slug === adaySlug)) {
      adaySlug = `${adaySlug.slice(0, 68)}-${simdiMs.toString(36)}`;
    }
    const { error: ekleHatasi } = await admin.from("store_articles").insert({
      store_slug: storeSlug,
      slug: adaySlug,
      title: taslak.baslik,
      summary: taslak.ozet,
      content: taslak.icerik,
      cover_image_url: kapakGorseli,
      article_type: taslak.tur,
      target_topic: taslak.hedefKonu,
      target_city: taslak.hedefSehir,
      seo_score: analiz.score,
      seo_errors: engeller,
      status: "published",
      published_at: nowIso,
      updated_at: nowIso,
    });

    if (ekleHatasi) {
      await rehberKotaIade(admin, storeId);
      return null;
    }
    hedefSlug = adaySlug;
    islem = "eklendi";
  }

  try {
    revalidatePath(`/v/${storeSlug}`);
    revalidatePath(`/v/${storeSlug}/yazilar`);
    revalidatePath(`/v/${storeSlug}/yazilar/${hedefSlug}`);
    revalidatePath("/sitemap.xml");
  } catch {}
  try {
    await notifyIndexNowUrls([
      `/v/${storeSlug}`,
      `/v/${storeSlug}/yazilar`,
      `/v/${storeSlug}/yazilar/${hedefSlug}`,
    ]);
  } catch {}

  return {
    slug: hedefSlug,
    islem,
    seoScore: analiz.score,
    ...(taslak.kullanimOzeti ? { kullanimOzeti: taslak.kullanimOzeti } : {}),
  };
}

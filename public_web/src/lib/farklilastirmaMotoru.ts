import { resolveBusinessCategory } from "@/lib/businessCategories";
import { kural32MetinTemizle } from "@/lib/kural32Metin";
import { normalizeProductVariants } from "@/lib/productRichData";
import { formatWeekLines, resolveWeekMap } from "@/lib/workingHours";

export const YEREL_ANLATIM_ACILARI = [
  "konum_ulasim",
  "beden_varyant_stok",
  "rafta_ayirt_teslim",
  "marka_orijinallik_yerel_esnaf",
] as const;

export type YerelAnlatimAcisi = (typeof YEREL_ANLATIM_ACILARI)[number];

export interface FarklilastirmaMagazaGirdisi {
  name?: string | null;
  slug?: string | null;
  kategori?: string | null;
  businessType?: string | null;
  address?: string | null;
  neighborhoodName?: string | null;
  districtName?: string | null;
  provinceName?: string | null;
  workingHours?: unknown;
  customDescription?: string | null;
}

export interface FarklilastirmaUrunGirdisi {
  name?: string | null;
  slug?: string | null;
  brand?: string | null;
  price?: string | null;
  priceAmount?: number | null;
  currency?: string | null;
  stockStatus?: string | null;
  stockQuantity?: number | null;
  variants?: unknown;
}

export interface AeoUrunSorusu {
  id: string;
  soru: string;
  cevap: string;
}

export interface MagazaBaslangicProfili {
  hero_badge: string;
  description: string;
  about_kicker: string;
  about_title: string;
  corporate_bio: string;
  about_values: Array<{ id: string; title: string; description: string }>;
  faq_items: Array<{ id: string; question: string; answer: string }>;
}

export function metin(deger: unknown): string {
  if (typeof deger !== "string") return "";
  return kural32MetinTemizle(deger).trim().replace(/\s+/g, " ");
}

function coklu(...parcalar: Array<string | null | undefined>): string {
  return parcalar
    .map((parca) => (parca ?? "").trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function kararliOzet(deger: string): number {
  let hash = 2166136261;
  const normal = deger.toLocaleLowerCase("tr-TR");
  for (let index = 0; index < normal.length; index += 1) {
    hash ^= normal.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function secim<T>(liste: readonly T[], tohum: string, tuz = ""): T {
  return liste[kararliOzet(`${tohum}|${tuz}`) % liste.length];
}

export function yerelAciSec(kimlik: string): YerelAnlatimAcisi {
  return secim(YEREL_ANLATIM_ACILARI, kimlik, "aci");
}

function kelimelereIndirge(deger: string): string[] {
  return deger
    .toLocaleLowerCase("tr-TR")
    .replace(/[^a-z0-9çğıöşü\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

function ucKelimeParcalari(deger: string): Set<string> {
  const kelimeler = kelimelereIndirge(deger);
  const parcalar = new Set<string>();
  for (let index = 0; index + 2 < kelimeler.length; index += 1) {
    parcalar.add(`${kelimeler[index]} ${kelimeler[index + 1]} ${kelimeler[index + 2]}`);
  }
  return parcalar;
}

export function hesaplaMetinKopyaSkoru(birinci: string, ikinci: string): number {
  const a = ucKelimeParcalari(birinci);
  const b = ucKelimeParcalari(ikinci);
  if (a.size === 0 && b.size === 0) {
    return birinci.trim() === ikinci.trim() ? 1 : 0;
  }
  let kesisim = 0;
  for (const parca of a) {
    if (b.has(parca)) kesisim += 1;
  }
  const birlesim = a.size + b.size - kesisim;
  if (birlesim === 0) return 0;
  return kesisim / birlesim;
}

export function kelimeSayisi(deger: string): number {
  return deger.split(/\s+/).filter(Boolean).length;
}

export function ilkIkiCumleKelimeSayisi(deger: string): number {
  const cumleler = deger.match(/[^.!?]+[.!?]+(?:\s|$)/g) ?? [];
  const ilkIki = cumleler.slice(0, 2).join(" ").trim();
  return ilkIki ? kelimeSayisi(ilkIki) : kelimeSayisi(deger);
}

function magazaAdi(magaza: FarklilastirmaMagazaGirdisi): string {
  return metin(magaza.name) || "Mağaza";
}

function konumParcalari(magaza: FarklilastirmaMagazaGirdisi): string[] {
  const ham = [
    metin(magaza.address),
    metin(magaza.neighborhoodName),
    metin(magaza.districtName),
    metin(magaza.provinceName),
  ].filter(Boolean);
  return ham.filter((parca, index) => ham.indexOf(parca) === index);
}

export function konumMetni(magaza: FarklilastirmaMagazaGirdisi): string {
  return konumParcalari(magaza).join(", ");
}

export function calismaSaatleriMetni(magaza: FarklilastirmaMagazaGirdisi): string {
  const hafta = resolveWeekMap(null, magaza.workingHours);
  if (!hafta) return "";
  return formatWeekLines(hafta)
    .map((gun) => `${gun.day} ${gun.hours}`)
    .join(" · ");
}

export function calismaSaatiAraligi(magaza: FarklilastirmaMagazaGirdisi): string {
  const hafta = resolveWeekMap(null, magaza.workingHours);
  if (!hafta) return "";
  const acik = formatWeekLines(hafta).find((gun) => gun.hours !== "Kapalı");
  return acik ? acik.hours : "";
}

function urunAdi(urun: FarklilastirmaUrunGirdisi): string {
  return metin(urun.name) || "Ürün";
}

function markaUrunAdi(urun: FarklilastirmaUrunGirdisi): string {
  const marka = metin(urun.brand);
  const ad = urunAdi(urun);
  if (!marka) return ad;
  return ad.toLocaleLowerCase("tr-TR").includes(marka.toLocaleLowerCase("tr-TR"))
    ? ad
    : `${marka} ${ad}`;
}

function rafFiyati(urun: FarklilastirmaUrunGirdisi): string {
  const paraBirimi = metin(urun.currency) || "TL";
  const sayisal =
    typeof urun.priceAmount === "number" && Number.isFinite(urun.priceAmount)
      ? `${urun.priceAmount} ${paraBirimi}`
      : "";
  const aday = sayisal || metin(urun.price);
  if (!aday) return "";
  if (/al[iı]s\s*fiyat|toptan|maliyet/i.test(aday)) return "";
  return aday;
}

export type StokYorumu = "rafta" | "sinirli" | "yok" | "bilinmiyor";

export function urunStokDurumu(
  stokDurumu?: string | null,
  stokAdedi?: number | null,
): StokYorumu {
  const adet =
    typeof stokAdedi === "number" && Number.isFinite(stokAdedi) ? stokAdedi : null;
  if (adet !== null) {
    if (adet <= 0) return "yok";
    if (adet <= 2) return "sinirli";
    return "rafta";
  }
  const durum = metin(stokDurumu).toLocaleLowerCase("tr-TR");
  if (!durum) return "bilinmiyor";
  if (/(t[uü]kendi|stokta\s*yok|mevcut\s*de[gğ]il|out\s*of\s*stock|unavailable)/.test(durum)) {
    return "yok";
  }
  if (/(az|son\s*\d|s[iı]n[iı]rl[iı])/.test(durum)) return "sinirli";
  return "rafta";
}

function stokEtiketi(durum: StokYorumu): string {
  if (durum === "rafta") return "rafta mevcut";
  if (durum === "sinirli") return "sınırlı sayıda rafta";
  if (durum === "yok") return "şu an rafta yok";
  return "mağazada teyit edilir";
}

export function varyantEtiketleri(deger: unknown, maks = 6): string[] {
  const gorulen = new Set<string>();
  const sonuc: string[] = [];
  for (const varyant of normalizeProductVariants(deger)) {
    for (const [anahtarHam, degerHam] of Object.entries(varyant.options)) {
      const anahtar = metin(anahtarHam);
      const secenek = metin(degerHam);
      if (!anahtar || !secenek) continue;
      const etiket = `${anahtar}: ${secenek}`;
      const kilit = etiket.toLocaleLowerCase("tr-TR");
      if (gorulen.has(kilit)) continue;
      gorulen.add(kilit);
      sonuc.push(etiket);
      if (sonuc.length >= maks) return sonuc;
    }
  }
  return sonuc;
}

function cumleBirlestir(parcalar: readonly string[]): string {
  const temiz = parcalar.map((parca) => parca.trim()).filter(Boolean);
  if (temiz.length === 0) return "";
  const birlesik = temiz.join("; ").replace(/\s*;\s*$/, "");
  return `${birlesik.charAt(0).toLocaleUpperCase("tr-TR")}${birlesik.slice(1)}.`;
}

function aeoCevabiKur(
  birinciCumle: string,
  zorunluParcalar: readonly string[],
  yedekParcalar: readonly string[],
): string {
  const parcalar = zorunluParcalar.map((parca) => parca.trim()).filter(Boolean);
  let cevap = coklu(birinciCumle, cumleBirlestir(parcalar));
  for (const yedek of yedekParcalar) {
    if (ilkIkiCumleKelimeSayisi(cevap) >= 35) break;
    if (!yedek.trim()) continue;
    parcalar.push(yedek.trim());
    cevap = coklu(birinciCumle, cumleBirlestir(parcalar));
  }
  while (parcalar.length > 2 && ilkIkiCumleKelimeSayisi(cevap) > 55) {
    parcalar.pop();
    cevap = coklu(birinciCumle, cumleBirlestir(parcalar));
  }
  return cevap;
}

const YEREL_ACI_KISA_CUMPLELERI: Record<YerelAnlatimAcisi, readonly string[]> = {
  konum_ulasim: [
    "Mağazaya yürüyerek ulaşıp ürünü yerinde inceleyebilirsiniz.",
    "Ürünü mağaza içinde görüp rafla karşılaştırabilirsiniz.",
    "Vitrin adresine uğrayarak rafı doğrudan görebilirsiniz.",
  ],
  beden_varyant_stok: [
    "Beden ve renk seçeneklerini mağazada deneyerek belirleyebilirsiniz.",
    "Raftaki beden seçeneklerini görevliyle birlikte kontrol edebilirsiniz.",
    "Stoktaki varyantları mağazada karşılaştırabilirsiniz.",
  ],
  rafta_ayirt_teslim: [
    "Stoktaki ürünü 2 saat rafta ayırtıp mağazadan teslim alabilirsiniz.",
    "Rafta ayırtma için mağazaya uğramanız yeterlidir.",
    "Ürünü ayırtıp aynı gün mağazadan alabilirsiniz.",
  ],
  marka_orijinallik_yerel_esnaf: [
    "Orijinal ürünü yerel esnaf rafında karşılaştırabilirsiniz.",
    "Marka ve model bilgisini mağazada doğrulayabilirsiniz.",
    "Ürünün orijinalliğini yerinde esnafa sorarak teyit edebilirsiniz.",
  ],
};

export function yerelAciKisaCumlesi(girdi: {
  kimlik: string;
  ilce?: string | null;
  mahalle?: string | null;
}): string {
  const ilce = metin(girdi.ilce);
  const mahalle = metin(girdi.mahalle);
  const yer = [mahalle, ilce].filter(Boolean).join(" ");
  const aci = yerelAciSec(girdi.kimlik);
  const havuz =
    aci === "konum_ulasim" && yer
      ? [
          `${yer} içindeki mağazada ürünü yerinde inceleyebilirsiniz.`,
          ...YEREL_ACI_KISA_CUMPLELERI[aci],
        ]
      : YEREL_ACI_KISA_CUMPLELERI[aci];
  return secim(havuz, girdi.kimlik, "kisa-aci");
}

export function uretAeoUrunSoruCevaplari(girdi: {
  magaza: FarklilastirmaMagazaGirdisi;
  urun: FarklilastirmaUrunGirdisi;
}): AeoUrunSorusu[] {
  const magaza = girdi.magaza ?? {};
  const urun = girdi.urun ?? {};
  const ad = magazaAdi(magaza);
  const urunTam = markaUrunAdi(urun);
  const kisaUrun = urunAdi(urun);
  const ilce = metin(magaza.districtName);
  const il = metin(magaza.provinceName);
  const konum = konumMetni(magaza);
  const bolge = ilce || il || "mağaza bölgesi";
  const fiyat = rafFiyati(urun);
  const stokDurum = urunStokDurumu(urun.stockStatus, urun.stockQuantity);
  const stok = stokEtiketi(stokDurum);
  const stokta = stokDurum === "rafta" || stokDurum === "sinirli";
  const saat = calismaSaatiAraligi(magaza);
  const varyantlar = varyantEtiketleri(urun.variants, 3);
  const tohum = `${metin(magaza.slug) || ad}|${kisaUrun}`;
  const adresCumlesi = konum ? `mağaza adresi ${konum}` : `${bolge} içinde hizmet veren mağaza`;
  const teslimCumlesi = stokta
    ? "kargo ve online ödeme yoktur, 2 saat rafta ayırtıp mağazadan yerinde teslim alabilirsiniz"
    : "kargo ve online ödeme yoktur, ürünü mağazadan yerinde teslim alabilirsiniz";

  const soru1 = secim(
    [
      `${bolge} bölgesinde ${urunTam} hangi mağazada yerinde incelenebilir?`,
      `${bolge} içinde ${urunTam} için yerinde inceleme yapabileceğim mağaza nerede?`,
      `${urunTam} ${bolge} esnafında rafta var mı, hangi mağazaya gidebilirim?`,
    ],
    tohum,
    "s1",
  );
  const birinci1 = secim(
    [
      `${ad}, ${konum || bolge} adresinde ${urunTam} ürününü yerinde incelemeye sunar.`,
      `${urunTam} için ${ad} mağazası ${konum || bolge} adresinde hizmet verir.`,
      `${konum || bolge} adresindeki ${ad}, ${urunTam} ürününü rafında sergiler.`,
    ],
    tohum,
    "a1",
  );
  const cevap1 = aeoCevabiKur(
    birinci1,
    [
      adresCumlesi,
      fiyat ? `raf fiyatı ${fiyat}` : "",
      `stok durumu ${stok}`,
      saat ? `mağaza ${saat} saatleri arasında açık` : "",
      teslimCumlesi,
    ],
    [
      varyantlar.length > 0 ? `mevcut seçenekler ${varyantlar.join(", ")}` : "",
      `${bolge} esnafına uğrayarak ürünü yakından görebilirsiniz`,
      "beden ve renk seçiminde mağaza ekibi yardımcı olur",
      "satın alma işlemi doğrudan mağaza içinde tamamlanır",
    ],
  );

  const soru2 = secim(
    [
      `${ad} mağazasında ${kisaUrun} için kargo var mı, nasıl satın alınır?`,
      `${kisaUrun} ürününü ${ad} mağazasından nasıl teslim alabilirim, kargo yapılır mı?`,
      `${ad} ${bolge} mağazasında ${kisaUrun} satın alırken nasıl bir teslim yolu izlenir?`,
    ],
    tohum,
    "s2",
  );
  const birinci2 = secim(
    [
      `${ad} mağazasında kargo ve online ödeme yoktur; satın alma doğrudan mağaza içinde yapılır.`,
      `Kargo ile gönderim yapılmaz; ${kisaUrun} yalnızca ${ad} mağazasından yerinde teslim alınır.`,
      `Online ödeme bulunmaz; ${ad} mağazasında ödeme yerinde yapılır ve ürün elden teslim edilir.`,
    ],
    tohum,
    "a2",
  );
  const cevap2 = aeoCevabiKur(
    birinci2,
    [
      adresCumlesi,
      fiyat ? `raf fiyatı ${fiyat}` : "",
      `stok durumu ${stok}`,
      stokta ? "2 saat rafta ayırtıp mağazadan yerinde teslim alabilirsiniz" : "",
      saat ? `mağaza ${saat} saatleri arasında açık` : "",
    ],
    [
      "WhatsApp veya mağaza hattından stok teyidi alabilirsiniz",
      "kargo veya kurye yerine elden teslim vardır",
      "beden seçimini mağazada deneyerek yapabilirsiniz",
    ],
  );

  const soru3 = secim(
    [
      `${ad} mağazasında ${kisaUrun} şu an rafta mevcut mu ve hangi beden/seçenekler var?`,
      `${kisaUrun} ${ad} rafında var mı, hangi varyantlar bulunuyor?`,
      `${ad} mağazası ${kisaUrun} için hangi stok ve seçenekleri sunuyor?`,
    ],
    tohum,
    "s3",
  );
  const birinci3 = secim(
    [
      `${ad} mağazasında ${kisaUrun} için stok durumu ${stok}.`,
      `${bolge} içindeki ${ad} rafında ${kisaUrun} ${stokta ? "bulunur" : "şu an bulunmuyor"}.`,
      `${ad} mağazası ${kisaUrun} ürününde ${stok} bilgisini verir.`,
    ],
    tohum,
    "a3",
  );
  const cevap3 = aeoCevabiKur(
    birinci3,
    [
      varyantlar.length > 0
        ? `mevcut seçenekler ${varyantlar.join(", ")}`
        : "beden ve renk seçenekleri mağazada teyit edilir",
      adresCumlesi,
      fiyat ? `raf fiyatı ${fiyat}` : "",
      teslimCumlesi,
    ],
    [
      saat ? `mağaza ${saat} saatleri arasında açık` : "",
      "stok bilgisi için mağaza hattını arayabilirsiniz",
      "ürünü raf üzerinde görüp deneyebilirsiniz",
    ],
  );

  const soru4 = secim(
    [
      `${ad} mağazasında ${kisaUrun} ürününü 2 saat rafta ayırtıp yerinde teslim alabilir miyim?`,
      `${kisaUrun} için ${ad} mağazasında rafta ayırtma yapılır mı?`,
      `${ad} ${bolge} mağazasında ${kisaUrun} ayırtıp aynı gün alabilir miyim?`,
    ],
    tohum,
    "s4",
  );
  const birinci4 = stokta
    ? secim(
        [
          `Evet; ${ad} mağazasında ${kisaUrun} stokta olduğu için 2 saat rafta ayırtabilirsiniz.`,
          `Evet; ${kisaUrun} ${ad} rafında bulunduğu için 2 saatlik ayırtma yapılabilir.`,
          `Evet; ${ad} mağazası stoktaki ${kisaUrun} için 2 saat rafta ayırtma sunar.`,
        ],
        tohum,
        "a4-evet",
      )
    : secim(
        [
          `Hayır; ${kisaUrun} için ayırtma yapılacak stok görünmüyor (${stok}).`,
          `Hayır; ${ad} rafında ${kisaUrun} için ayırtma yapılacak stok görünmüyor.`,
        ],
        tohum,
        "a4-hayir",
      );
  const cevap4 = aeoCevabiKur(
    birinci4,
    [
      adresCumlesi,
      stokta
        ? "ayırtma sonrası ürünü mağazadan yerinde teslim alabilirsiniz"
        : "stok yenilendiğinde mağazadan teslim alabilirsiniz",
      "kargo ve online ödeme yoktur",
      `stok durumu ${stok}`,
    ],
    [
      saat ? `mağaza ${saat} saatleri arasında açık` : "",
      varyantlar.length > 0 ? `seçenekler ${varyantlar.join(", ")}` : "",
      `${bolge} esnafına uğramadan önce stok teyidi alabilirsiniz`,
    ],
  );

  return [
    { id: "aeo-urun-1", soru: soru1, cevap: cevap1 },
    { id: "aeo-urun-2", soru: soru2, cevap: cevap2 },
    { id: "aeo-urun-3", soru: soru3, cevap: cevap3 },
    { id: "aeo-urun-4", soru: soru4, cevap: cevap4 },
  ];
}

export function uretMagazaBaslangicProfili(
  girdi: FarklilastirmaMagazaGirdisi,
): MagazaBaslangicProfili {
  const ad = magazaAdi(girdi);
  const ilce = metin(girdi.districtName);
  const il = metin(girdi.provinceName);
  const adres = metin(girdi.address);
  const kategoriCozum = resolveBusinessCategory(
    metin(girdi.kategori) || metin(girdi.businessType),
  );
  const sektor =
    metin(girdi.businessType) || kategoriCozum?.label || "Perakende mağaza";
  const sektorKucuk = sektor.toLocaleLowerCase("tr-TR");
  const konum = konumMetni(girdi) || ilce || il || "mağaza adresi";
  const bolge = ilce || il || "mağaza bölgesi";
  const tohum = `${ad}|${bolge}|${adres}`;
  const ozelAciklama = metin(girdi.customDescription);

  const heroBadge =
    ilce && ilce.length <= 40
      ? secim(
          [
            `${ilce} Yerel Esnaf`,
            `${ilce} Fiziksel Mağaza`,
            `${ilce} ${sektor}`,
            `Mahallenin ${sektor} Mağazası`,
          ],
          tohum,
          "rozet",
        )
      : "Yerel Esnaf Mağazası";

  const uretilenDescription = coklu(
    secim(
      [
        `${ad}, ${konum} adresinde ${sektorKucuk} hizmeti sunan fiziksel bir esnaf mağazasıdır.`,
        `${bolge} esnafından ${ad}, ${konum} adresinde ${sektorKucuk} ürünlerini yerinde incelemeye açar.`,
        `${ad} ${konum} adresinde hizmet verir; ${sektorKucuk} ürünleri mağazada görülüp teslim alınır.`,
        `${konum} adresindeki ${ad}, ${sektorKucuk} reyonunu mahallenin hizmetine sunar.`,
        `${ad} için ${konum} adresinde yüz yüze ${sektorKucuk} hizmeti verilir.`,
        `${bolge} içinde ${sektorKucuk} arayanlar ${ad} mağazasını ${konum} adresinde bulur.`,
      ],
      tohum,
      "aciklama-1",
    ),
    secim(
      [
        "Ürünleri raf üzerinde görüp deneyebilirsiniz.",
        "Mağazada yerinde inceleme ve elden teslim vardır.",
        "Raf düzeni ürünleri karşılaştırmaya uygundur.",
        "Beden ve renk seçiminde görevliler yardımcı olur.",
        "Stok bilgisi mağaza içinde teyit edilir.",
        "Kargo ve online ödeme yerine yüz yüze satış yapılır.",
      ],
      tohum,
      "aciklama-2",
    ),
  );
  const description = (ozelAciklama || uretilenDescription).slice(0, 280);

  const aboutKicker = secim(
    [
      ilce ? `${ilce} Esnafı` : "Mahalle Esnafı",
      "Fiziksel Mağaza",
      "Yerinde İnceleme",
      "Raftan Teslim",
    ],
    tohum,
    "kicker",
  );
  const aboutTitle = secim(
    [
      `${bolge} Mağazası`,
      `${sektor} İçin Yerinde İnceleme`,
      `${ad} | Mahallenin Esnafı`,
      `Rafından Teslimata ${sektor}`,
      `${ad} ${bolge} Reyonu`,
      `Yüz Yüze ${sektor} Hizmeti`,
    ],
    tohum,
    "about-title",
  ).slice(0, 80);

  const birinciParagraf = coklu(
    secim(
      [
        `${ad}, ${konum} adresinde ${sektorKucuk} alanında hizmet veren fiziksel bir mağazadır.`,
        `${konum} adresine gelen müşteriler ${ad} rafında ${sektorKucuk} ürünlerini yüz yüze inceler.`,
        `${ad} ${bolge} esnafı olarak ${konum} adresinde ${sektorKucuk} satışı yapar.`,
        `${bolge} çevresinde ${sektorKucuk} arayanlar için ${ad} ${konum} adresinde açıktır.`,
      ],
      tohum,
      "bio-a",
    ),
    secim(
      [
        "Ürünlerimizi raf üzerinde sergiler, müşterilerimizin yerinde inceleyip karar vermesini önemseriz.",
        "Vitrinimizdeki her ürünü mağazada yakından görebilir, beden ve renk seçeneklerini görevlilerimize danışabilirsiniz.",
        "Satın alma öncesinde ürünü elden inceleyip deneyebileceğiniz açık bir raf düzeni sunarız.",
        "Raf etiketleri ile ürün bilgisi karşılaştırılır; aradığınız bedeni mağaza ekibiyle birlikte kontrol edebilirsiniz.",
        "Deneme ve karşılaştırma için mağaza içinde yeterli alan bulunur; seçiminizi yüz yüze yaparsınız.",
      ],
      tohum,
      "bio-b",
    ),
  );
  const ikinciParagraf = coklu(
    secim(
      [
        ilce
          ? `${ilce} çevresinde yaşayan müşterilerimize yüz yüze hizmet veriyoruz.`
          : "Müşterilerimize yüz yüze hizmet veriyoruz.",
        ilce
          ? `${ilce} esnafı olarak mahallenin günlük ihtiyacına doğrudan cevap veriyoruz.`
          : "Mahallenin günlük ihtiyacına doğrudan cevap veriyoruz.",
        `${bolge} sakinleri ${ad} mağazasına yürüyerek veya kısa bir yolculukla ulaşır.`,
      ],
      tohum,
      "bio-c",
    ),
    secim(
      [
        "Mağazadan teslim esasıyla çalışırız; online ödeme ve kargo yerine elden satış tercih edilir.",
        "Yerinde görme, deneme ve teslim alma imkânı sunarız; stok teyidi için mağazaya uğrayabilirsiniz.",
        "Ürünü mağazada seçip aynı gün elden teslim alabilirsiniz; stok bilgisini raf üzerinde teyit edersiniz.",
        "Ödeme ve teslim mağaza içinde tamamlanır; satın aldığınız ürünü yanınızda götürürsünüz.",
      ],
      tohum,
      "bio-d",
    ),
  );
  const corporateBio = `${birinciParagraf}\n\n${ikinciParagraf}`.slice(0, 700);

  const aboutValues = [
    {
      id: "val-1",
      title: "Yerinde İnceleme",
      description: `${konum} adresindeki mağazada ürünleri raf üzerinde görüp deneyebilirsiniz.`,
    },
    {
      id: "val-2",
      title: "Mağazadan Teslim",
      description:
        "Kargo ve online ödeme yoktur; satın aldığınız ürünü mağazadan elden teslim alırsınız.",
    },
    {
      id: "val-3",
      title: "Esnaf Danışmanlığı",
      description: `${sektor} konusunda beden, renk ve stok seçiminde yüz yüze yardım alabilirsiniz.`,
    },
  ];

  const faqItems = [
    {
      id: "faq-1",
      question: secim(
        [
          `${ad} ${bolge} mağazası nerede, açık adresi nedir?`,
          `${ad} mağazasına ${bolge} içinde nasıl ulaşabilirim?`,
          `${ad} mağazası hangi sokakta, adresini tarif eder misiniz?`,
          `${ad} için ${bolge} içinde hangi adrese gitmeliyim?`,
        ],
        tohum,
        "faq-1",
      ),
      answer: aeoCevabiKur(
        secim(
          [
            `${ad}, ${konum} adresinde yer alır.`,
            `${ad} mağazasının açık adresi ${konum}.`,
            `${konum} adresindeki ${ad} kapıdan girilince raf alanına açılır.`,
            `${ad} için ${konum} adresine gelmeniz yeterlidir.`,
          ],
          tohum,
          "faq-1-a",
        ),
        [
          `${bolge} içindeki ${ad} fiziksel mağaza olarak satış yapar`,
          `${ad} rafındaki ürünleri yerinde inceleyip mağazadan teslim alabilirsiniz`,
          `stok için ${ad} iletişim hattından teyit alabilirsiniz`,
        ],
        [
          `${konum} çevresinde yürüyerek ulaşım mümkündür`,
          `beden ve renk seçiminde ${ad} ekibi yardımcı olur`,
          `otopark ve giriş bilgisi için ${ad} mağazasına danışabilirsiniz`,
        ],
      ),
    },
    {
      id: "faq-2",
      question: secim(
        [
          `${ad} mağazasında ${sektorKucuk} ürünlerini yerinde inceleyebilir miyim?`,
          `${ad} mağazasında ürünleri deneyerek seçebilir miyim?`,
          `${ad} rafındaki ürünlere dokunup denemek mümkün mü?`,
          `${ad} mağazasında beden denemesi yapılır mı?`,
        ],
        tohum,
        "faq-2",
      ),
      answer: aeoCevabiKur(
        secim(
          [
            `Evet; ${ad} mağazasında ${sektorKucuk} ürünlerini raf üzerinde inceleyip deneyebilirsiniz.`,
            `Evet; ${ad} mağazası ürünleri elden inceleme ve deneme imkânıyla sunar.`,
            `${konum} adresindeki ${ad} rafında ürünleri yakından görebilirsiniz.`,
            `${ad} mağazasında ürün denemek için görevliden yardım isteyebilirsiniz.`,
          ],
          tohum,
          "faq-2-a",
        ),
        [
          `${ad} ${konum} adresinde yüz yüze hizmet verir`,
          `beden, renk ve stok seçiminde ${ad} görevlileri destek olur`,
          `kargo ve online ödeme ${ad} mağazasında yoktur`,
        ],
        [
          `satın aldığınız ürünü ${ad} mağazasından aynı ziyarette teslim alırsınız`,
          `ürünü mağaza içinde ${sektorKucuk} reyonunda karşılaştırabilirsiniz`,
          `deneme kabini için ${ad} ekibine danışabilirsiniz`,
        ],
      ),
    },
    {
      id: "faq-3",
      question: secim(
        [
          `${ad} mağazasından alışverişte kargo veya online ödeme var mı?`,
          `${ad} mağazasında ödeme ve teslim nasıl yapılır?`,
          `${ad} ürününü internetten alıp kargo ile gönderebilir miyim?`,
          `${ad} mağazasında kredi kartı ve teslim seçenekleri nelerdir?`,
        ],
        tohum,
        "faq-3",
      ),
      answer: aeoCevabiKur(
        secim(
          [
            `Kargo ve online ödeme yoktur; ${ad} mağazasında ödeme yerinde yapılır ve ürün elden teslim edilir.`,
            `${ad} mağazası yalnızca mağazadan satış yapar; kargo veya online ödeme sunulmaz.`,
            `${konum} adresindeki ${ad} mağazasında ödeme kasada yüz yüze tamamlanır.`,
            `${ad} mağazasında online ödeme alınmaz; ürünü alıp hemen yanınızda götürürsünüz.`,
          ],
          tohum,
          "faq-3-a",
        ),
        [
          `${ad} ${konum} adresinde yer alır`,
          `satın aldığınız ürünü ${ad} mağazasından hemen teslim alırsınız`,
          `${ad} rafındaki stok durumu mağazada teyit edilir`,
        ],
        [
          `beden seçimini ${ad} mağazasında deneyerek yapabilirsiniz`,
          `${ad} ekibi ürün seçiminde yardımcı olur`,
          `fatura ve teslim işlemi ${ad} içinde tamamlanır`,
        ],
      ),
    },
    {
      id: "faq-4",
      question: secim(
        [
          `${ad} ${bolge} çevresinde stok ve beden bilgisi nasıl alınır?`,
          `${ad} mağazasında aradığım bedenin stokta olup olmadığını nasıl öğrenirim?`,
          `${ad} rafında beden listesi güncel mi, kime sorabilirim?`,
          `${ad} mağazasına gelmeden stok öğrenebilir miyim?`,
        ],
        tohum,
        "faq-4",
      ),
      answer: aeoCevabiKur(
        secim(
          [
            `Stok ve beden bilgisini ${ad} mağazasına uğrayarak veya iletişim hattından sorarak öğrenebilirsiniz.`,
            `${ad} mağazası rafındaki bedenleri görevlilerle birlikte kontrol edebilirsiniz.`,
            `${konum} adresindeki ${ad} rafında güncel beden listesi bulunur.`,
            `${ad} mağazasında aradığınız bedeni raf etiketinden teyit edebilirsiniz.`,
          ],
          tohum,
          "faq-4-a",
        ),
        [
          `${ad} ${konum} adresinde yüz yüze hizmet verir`,
          `stok bilgisi ${ad} mağazası içinde anlık kontrol edilir`,
          `ürünü ${ad} rafında deneyerek beden seçebilirsiniz`,
        ],
        [
          `alternatif beden varsa ${ad} ekibi raf üzerinde gösterir`,
          `${ad} mağazasında kargo ve online ödeme yoktur`,
          `sezon dışı beden için ${ad} iletişim hattını arayabilirsiniz`,
        ],
      ),
    },
  ];

  return {
    hero_badge: heroBadge.slice(0, 60),
    description,
    about_kicker: aboutKicker.slice(0, 35),
    about_title: aboutTitle,
    corporate_bio: corporateBio,
    about_values: aboutValues,
    faq_items: faqItems,
  };
}

export function kategoriKisaTanitimi(
  kategoriEtiketi: string | null | undefined,
): string | null {
  const etiket = metin(kategoriEtiketi);
  if (!etiket) return null;
  const kategori = resolveBusinessCategory(etiket);
  if (!kategori || kategori.id === "diger") return null;
  const havuz = [
    `${kategori.label} reyonumuzda seçkin ürünleri bir arada bulabilir, mağazada yerinde inceleyebilirsiniz.`,
    `${kategori.label} ihtiyaçlarınız için özenle seçilmiş ürünleri rafımızda tutar, beden ve stok için yüz yüze yardım sunarız.`,
    `${kategori.label} ürünlerini tek adreste toplar; satın aldığınızı mağazadan elden teslim alırsınız.`,
  ];
  return secim(havuz, kategori.id, "kategori-kisa");
}

export function magazaYerelSeoAciklamasi(girdi: FarklilastirmaMagazaGirdisi & {
  markalar?: ReadonlyArray<{ marka: string; urunSayisi?: number }>;
}): string {
  if (!metin(girdi.name)) return "";
  const ad = magazaAdi(girdi);
  const ilce = metin(girdi.districtName);
  const il = metin(girdi.provinceName);
  const mahalle = metin(girdi.neighborhoodName);
  const yer = [mahalle, ilce].filter(Boolean).join(" ") || il;
  const sektor = metin(girdi.businessType) || metin(girdi.kategori);
  const markalar = (girdi.markalar ?? [])
    .map((raf) => metin(raf.marka))
    .filter(Boolean)
    .slice(0, 3);
  const markaCumlesi =
    markalar.length > 0 ? `${markalar.join(", ")} markalarını` : "seçili ürünleri";
  const sektorCumlesi = sektor ? `${sektor} reyonunda ` : "";
  const tohum = `${ad}|${yer}`;
  const kuyruk = secim(
    [
      "Stok için WhatsApp'tan teyit alın.",
      "Stok ve beden için WhatsApp'tan teyit alabilirsiniz.",
    ],
    tohum,
    "kuyruk",
  );
  const adaylar = [
    `${ad}${yer ? ` ${yer} bölgesinde` : ""} ${sektorCumlesi}${markaCumlesi} mağazada yerinde inceleme ve teslim imkanıyla sunar.`,
    `${yer ? `${yer} içinde ` : ""}${ad} ${sektorCumlesi}${markaCumlesi} rafında tutar; ürünleri yerinde görüp teslim alabilirsiniz.`,
    `${ad}${yer ? `, ${yer}` : ""} adresinde ${sektorCumlesi}${markaCumlesi} fiziksel mağazada sergiler; deneyerek seçebilirsiniz.`,
    `${ad} ${yer ? `${yer} adresinde ` : ""}${markaCumlesi} yerinde incelemeye açar; stok için WhatsApp kullanılır.`,
  ];
  for (const aday of adaylar) {
    const birlesik = coklu(aday, kuyruk);
    if (birlesik.length <= 160) return birlesik;
  }
  const sinir = 160 - kuyruk.length - 1;
  const kisaAday = adaylar[adaylar.length - 1] ?? "";
  const kesik = kisaAday.slice(0, Math.max(40, sinir));
  const sonBosluk = kesik.lastIndexOf(" ");
  const taban = (sonBosluk > 40 ? kesik.slice(0, sonBosluk) : kesik)
    .replace(/[\s,;:.\-]+$/g, "")
    .trim();
  return coklu(taban, kuyruk).slice(0, 160);
}

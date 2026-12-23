import { normalizeProductVariants } from "@/lib/productRichData";
import { asistanGirdisiniKural32Temizle } from "@/lib/vixrexAsistanPriz";
import {
  magazaYerelSeoAciklamasi,
  yerelAciKisaCumlesi,
} from "@/lib/farklilastirmaMotoru";

export interface DeterministikUrunSeoGirdi {
  urunAdi: string;
  marka?: string | null;
  kategori?: string | null;
  magazaAdi: string;
  ilce: string;
  il?: string | null;
  mahalle?: string | null;
  bedenEtiketleri?: string[];
  stokDurumu?: string | null;
}

function temizle(deger: unknown): string {
  if (typeof deger !== "string") return "";
  return asistanGirdisiniKural32Temizle(deger).trim().replace(/\s+/g, " ");
}

function kirp(metin: string, maks: number): string {
  const temiz = temizle(metin);
  if (temiz.length <= maks) return temiz;
  const kesik = temiz.slice(0, maks + 1);
  const sonBosluk = kesik.lastIndexOf(" ");
  const taban = sonBosluk > 20 ? kesik.slice(0, sonBosluk) : temiz.slice(0, maks);
  return taban.replace(/[,\-;: ]+$/g, "").trim();
}

function yerelEtiket(ilceAdi?: string | null, mahalleAdi?: string | null): string {
  const ilce = temizle(ilceAdi);
  const mahalle = temizle(mahalleAdi);
  if (mahalle && ilce) return `${mahalle} ${ilce}`;
  return ilce || mahalle;
}

function turkceKatla(deger: string): string {
  return deger
    .replace(/\u0130/g, "i")
    .replace(/I/g, "\u0131")
    .toLocaleLowerCase("tr-TR")
    .replace(/\u011f/g, "g")
    .replace(/\u00fc/g, "u")
    .replace(/\u015f/g, "s")
    .replace(/\u00f6/g, "o")
    .replace(/\u00e7/g, "c")
    .replace(/\u0131/g, "i");
}

const JENERIK_SEO_KALIPLARI = [
  "urun seo basligi",
  "seo basligi",
  "seo title",
  "urun aciklamasi",
  "seo aciklamasi",
  "meta aciklama",
  "lorem ipsum",
  "ornek urun",
  "ornek baslik",
  "test urun",
  "deneme urun",
  "baslik buraya",
  "aciklama buraya",
  "varsayilan aciklama",
  "varsayilan baslik",
];

export function jenerikUrunSeoDegeriMi(deger: unknown, urunAdi?: string): boolean {
  const metin = temizle(deger);
  if (!metin) return true;
  const katli = turkceKatla(metin);
  if (katli.length < 12) return true;
  if (/[{}\[\]<>]/.test(metin)) return true;
  if (JENERIK_SEO_KALIPLARI.some((kalip) => katli.includes(kalip))) return true;
  const urunKatli = turkceKatla(temizle(urunAdi));
  if (urunKatli && katli === urunKatli) return true;
  if (urunKatli && katli === `${urunKatli} - vixrex`) return true;
  return false;
}

export function urunSeoJenerikMi(params: {
  seoTitle: string | null | undefined;
  seoDescription: string | null | undefined;
  urunAdi: string;
  magazaAdi: string;
  ilceAdi: string;
}): boolean {
  const baslik = temizle(params.seoTitle);
  const aciklama = temizle(params.seoDescription);
  if (!baslik) return true;
  if (!aciklama) return true;
  const urunAdi = temizle(params.urunAdi);
  const magazaAdi = temizle(params.magazaAdi);
  const fallbackBaslik = temizle(`${urunAdi} - ${magazaAdi} | Vixrex`).toLocaleLowerCase("tr-TR");
  if (baslik.toLocaleLowerCase("tr-TR") === fallbackBaslik) return true;
  const aciklamaNorm = aciklama.toLocaleLowerCase("tr-TR");
  const sablonBaslangic = temizle(`${magazaAdi} vitrindeki ${urunAdi}`).toLocaleLowerCase("tr-TR");
  if (sablonBaslangic && aciklamaNorm.startsWith(sablonBaslangic)) return true;
  const jenerikIpuclari = [
    "detay ve iletisim bilgileri",
    "urunu icin detay",
    "hizmeti icin detay",
  ];
  if (jenerikIpuclari.some((ipucu) => aciklamaNorm.includes(turkceKatla(ipucu)))) return true;
  return jenerikUrunSeoDegeriMi(baslik, urunAdi) || jenerikUrunSeoDegeriMi(aciklama, urunAdi);
}

export function urunVaryantOzeti(variants: unknown): string | null {
  const liste = normalizeProductVariants(variants);
  if (liste.length === 0) return null;
  const parcalar: string[] = [];
  const gorulen = new Set<string>();
  for (const varyant of liste.slice(0, 3)) {
    for (const [anahtarHam, degerHam] of Object.entries(varyant.options)) {
      const anahtar = temizle(anahtarHam);
      const deger = temizle(degerHam);
      if (!anahtar || !deger) continue;
      const kilit = `${anahtar.toLocaleLowerCase("tr-TR")}=${deger.toLocaleLowerCase("tr-TR")}`;
      if (gorulen.has(kilit)) continue;
      gorulen.add(kilit);
      parcalar.push(`${anahtar}: ${deger}`);
      if (parcalar.length >= 3) break;
    }
    if (parcalar.length >= 3) break;
  }
  if (parcalar.length === 0) return null;
  return temizle(parcalar.join(", "));
}

function stokCumlesi(stokDurumu?: string | null, stokAdedi?: number | null): string {
  const stokAdediGecerli = typeof stokAdedi === "number" && Number.isFinite(stokAdedi) ? stokAdedi : null;
  if (stokAdediGecerli !== null && stokAdediGecerli > 0) {
    return "WhatsApp üzerinden güncel stok teyidi alabilirsiniz.";
  }
  const durum = turkceKatla(temizle(stokDurumu));
  if (!durum) return "WhatsApp üzerinden stok teyidi alabilirsiniz.";
  if (durum.includes("tuk") || durum.includes("yok") || durum.includes("out")) {
    return "Güncel stok için WhatsApp üzerinden teyit alabilirsiniz.";
  }
  if (durum.includes("az") || durum.includes("son")) {
    return "Sınırlı stok için WhatsApp üzerinden teyit alabilirsiniz.";
  }
  return "WhatsApp üzerinden güncel stok teyidi alabilirsiniz.";
}

export function deterministikUrunSeoBasligi(input: {
  urunAdi: string;
  marka?: string | null;
  magazaAdi: string;
  ilceAdi?: string | null;
  varyantOzeti?: string | null;
}): string {
  const urunAdi = temizle(input.urunAdi);
  const marka = temizle(input.marka);
  const ilce = temizle(input.ilceAdi);
  const varyant = temizle(input.varyantOzeti);
  const magaza = temizle(input.magazaAdi);
  const parcalar: string[] = [];
  if (marka && !urunAdi.toLocaleLowerCase("tr-TR").includes(marka.toLocaleLowerCase("tr-TR"))) {
    parcalar.push(marka);
  }
  parcalar.push(urunAdi);
  if (varyant && parcalar.join(" ").length + varyant.length + 1 <= 42) {
    parcalar.push(varyant);
  }
  let taban = temizle(parcalar.join(" "));
  if (ilce) {
    const ilceEkli = temizle(`${taban} ${ilce}`);
    if (ilceEkli.length <= 60) {
      taban = ilceEkli;
    } else {
      const kisa = kirp(taban, Math.max(20, 60 - ilce.length - 1));
      taban = temizle(`${kisa} ${ilce}`);
    }
  }
  if (taban.length < 30 && magaza) {
    const magazaEkli = temizle(`${taban} | ${magaza}`);
    if (magazaEkli.length <= 60) taban = magazaEkli;
  }
  if (taban.length < 30 && ilce) {
    taban = temizle(`${taban} mağazada`);
  }
  if (taban.length > 60) taban = kirp(taban, 60);
  if (taban.length < 10) taban = kirp(temizle(`${urunAdi} ${ilce || magaza}`), 60);
  return taban;
}

export function deterministikUrunSeoAciklamasi(input: {
  urunAdi: string;
  marka?: string | null;
  magazaAdi: string;
  ilceAdi?: string | null;
  mahalleAdi?: string | null;
  varyantOzeti?: string | null;
  stokDurumu?: string | null;
  stokAdedi?: number | null;
}): string {
  const urunAdi = temizle(input.urunAdi);
  const marka = temizle(input.marka);
  const magaza = temizle(input.magazaAdi);
  const yer = yerelEtiket(input.ilceAdi, input.mahalleAdi);
  const varyant = temizle(input.varyantOzeti);
  const urunTam = marka && !urunAdi.toLocaleLowerCase("tr-TR").includes(marka.toLocaleLowerCase("tr-TR"))
    ? temizle(`${marka} ${urunAdi}`)
    : urunAdi;
  const yerCumlesi = yer ? `${yer} ${magaza}` : magaza;
  const stokMetni = stokCumlesi(input.stokDurumu, input.stokAdedi);
  let cumle1 = temizle(`${urunTam}${varyant ? ` (${varyant})` : ""} ${yerCumlesi} mağazasında yerinde incelenebilir.`);
  const cumle2 = temizle(`Mağazadan teslim alabilir, ${stokMetni}`);
  let sonuc = temizle(`${cumle1} ${cumle2}`);
  if (sonuc.length < 85) {
    sonuc = temizle(`${cumle1} Fiziksel mağazada görüp teslim alabilir, ${stokMetni}`);
  }
  if (sonuc.length > 160) {
    cumle1 = temizle(`${urunTam} ${yerCumlesi} mağazasında yerinde incelenebilir.`);
    sonuc = temizle(`${cumle1} ${cumle2}`);
  }
  if (sonuc.length > 160) {
    sonuc = kirp(sonuc, 160);
  }
  if (sonuc.length < 85) {
    const ek = temizle(`${sonuc} Ürünü mağazada yakından görebilirsiniz.`);
    sonuc = ek.length <= 160 ? ek : sonuc;
  }
  const aciCumlesi = yerelAciKisaCumlesi({
    kimlik: `${magaza}|${urunAdi}`,
    ilce: input.ilceAdi,
    mahalle: input.mahalleAdi,
  });
  if (aciCumlesi && sonuc.length + aciCumlesi.length + 1 <= 160) {
    sonuc = temizle(`${sonuc} ${aciCumlesi}`);
  }
  return sonuc;
}

export function deterministikUrunSeoUret(girdi: DeterministikUrunSeoGirdi): {
  seoTitle: string;
  seoDescription: string;
} {
  const varyantOzeti = (girdi.bedenEtiketleri ?? []).map((d) => temizle(d)).filter(Boolean).slice(0, 3).join(", ") || null;
  const seoTitle = deterministikUrunSeoBasligi({
    urunAdi: girdi.urunAdi,
    marka: girdi.marka,
    magazaAdi: girdi.magazaAdi,
    ilceAdi: girdi.ilce,
    varyantOzeti,
  });
  const seoDescription = deterministikUrunSeoAciklamasi({
    urunAdi: girdi.urunAdi,
    marka: girdi.marka,
    magazaAdi: girdi.magazaAdi,
    ilceAdi: girdi.ilce,
    mahalleAdi: girdi.mahalle,
    varyantOzeti,
    stokDurumu: girdi.stokDurumu,
  });
  return { seoTitle, seoDescription };
}

export function magazaJsonLdMarkaRafiniZenginlestir(
  markaRafi: Array<{ marka: string; urunSayisi?: number }>,
  _publicUrl: string,
): { knowsAbout: string[]; makesOffer: { "@type": "OfferCatalog"; name: string; itemListElement: Array<{ "@type": "OfferCatalog"; name: string }> } } | null {
  const temizRaflar = (Array.isArray(markaRafi) ? markaRafi : [])
    .map((raf) => ({
      marka: temizle(raf?.marka),
      urunSayisi: Number.isFinite(raf?.urunSayisi) ? (raf.urunSayisi as number) : 0,
    }))
    .filter((raf) => raf.marka.length > 0)
    .slice(0, 20);
  if (temizRaflar.length === 0) return null;
  const gorulen = new Set<string>();
  const knowsAbout: string[] = [];
  for (const raf of temizRaflar) {
    const anahtar = turkceKatla(raf.marka);
    if (gorulen.has(anahtar)) continue;
    gorulen.add(anahtar);
    knowsAbout.push(raf.marka);
    if (knowsAbout.length >= 20) break;
  }
  const makesOffer = {
    "@type": "OfferCatalog" as const,
    name: "Mağaza Marka Rafı",
    itemListElement: knowsAbout.slice(0, 12).map((name) => ({
      "@type": "OfferCatalog" as const,
      name,
    })),
  };
  return { knowsAbout, makesOffer };
}

export function storeDescriptionFallback(
  store: {
    name?: string | null;
    business_type?: string | null;
    kategori?: string | null;
    neighborhood_name?: string | null;
    district_name?: string | null;
    province_name?: string | null;
    address?: string | null;
    working_hours?: unknown;
    description?: string | null;
    corporate_bio?: string | null;
  },
  markaRaflari: Array<{ marka: string; urunSayisi?: number }>,
): string {
  const yerelAciklama = magazaYerelSeoAciklamasi({
    name: store.name,
    businessType: store.business_type,
    kategori: store.kategori,
    address: store.address,
    neighborhoodName: store.neighborhood_name,
    districtName: store.district_name,
    provinceName: store.province_name,
    workingHours: store.working_hours,
    markalar: markaRaflari,
  });
  if (yerelAciklama) return yerelAciklama;
  const magaza = temizle(store.name);
  const yer = yerelEtiket(store.district_name, store.neighborhood_name) || temizle(store.province_name);
  const turHam = temizle(store.business_type) || temizle(store.kategori);
  const tur = turkceKatla(turHam) === "diger" ? "" : turHam;
  const markalar = (Array.isArray(markaRaflari) ? markaRaflari : [])
    .map((raf) => temizle(raf?.marka))
    .filter(Boolean)
    .slice(0, 3);
  const markaCumlesi = markalar.length > 0 ? `${markalar.join(", ")} markalarını` : "seçili ürünleri";
  const yerCumlesi = yer ? `${yer} bölgesinde` : "mağazasında";
  const turCumlesi = tur ? `${tur} odaklı ` : "";
  const kuyruk = "Stok için WhatsApp'tan teyit alabilirsiniz.";
  let onCumle = temizle(`${magaza} ${yerCumlesi} ${turCumlesi}${markaCumlesi} mağazada yerinde inceleme ve teslim imkanıyla sunar.`);
  let sonuc = temizle(`${onCumle} ${kuyruk}`);
  if (sonuc.length > 160) {
    onCumle = temizle(`${magaza} ${yerCumlesi} ${markaCumlesi} mağazada yerinde inceleme ve teslim imkanıyla sunar.`);
    sonuc = temizle(`${onCumle} ${kuyruk}`);
  }
  if (sonuc.length > 160) {
    onCumle = temizle(`${magaza} ${yerCumlesi} ${markaCumlesi} yerinde inceleyip teslim alabilirsiniz.`);
    sonuc = temizle(`${onCumle} ${kuyruk}`);
  }
  if (sonuc.length > 160) {
    const kalan = 160 - kuyruk.length - 1;
    onCumle = kirp(onCumle, Math.max(20, kalan));
    sonuc = temizle(`${onCumle} ${kuyruk}`);
  }
  if (sonuc.length < 90) {
    sonuc = temizle(`${magaza} ${yerCumlesi} mağazasında ürünleri yerinde inceleyip teslim alabilirsiniz. WhatsApp'tan stok teyidi alın.`);
  }
  return sonuc;
}

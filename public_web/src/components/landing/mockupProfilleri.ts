import { kategoriSablonHaritasi } from "@/lib/categoryTemplates";
import { kategoriUrlParcasi } from "@/lib/businessCategories";

export type MockupAksiyonHapi = {
  etiket: string;
  vurgu: "birincil" | "whatsapp" | "notr";
};

export type MockupVitrinKarti = {
  baslik: string;
  altBilgi: string;
  gorselUrl: string | null;
};

export type MockupProfili = {
  ad: string;
  basHarfler: string;
  kategoriSeridi: string;
  kategoriKimligi: string;
  konumSatiri: string;
  calismaSaati: string;
  bolumBasligi: string;
  kapakUrl: string | null;
  galeriUrlleri: string[];
  hedefUrl: string;
  aciklama: string;
  durum: string;
  uStRozet: { simge: string; renk: string; metin: string };
  altRozet: { simge: string; renk: string; metin: string };
  eylemler: readonly { simge: string; renk: string }[];
  eylemSatirlari: readonly { baslik: string; altBaslik: string; renk: string }[];
  aksiyonHaplari: readonly MockupAksiyonHapi[];
  vitrinKartlari: readonly MockupVitrinKarti[];
};

const TANIMLAR = [
  {
    ad: "Aymira Giyim",
    basHarfler: "AG",
    serit: "KADIN GİYİM / BUTİK",
    kimlik: "giyim",
    konumSatiri: "Kadıköy, İstanbul",
    calismaSaati: "Örnek çalışma saatleri",
    bolumBasligi: "Ürün Reyonları",
    aciklama: "Yeni sezon reyonları ve mağaza fotoğrafları tek vitrinde.",
    durum: "AÇIK",
    uStRozet: { simge: "🛍️", renk: "#FF5A1F", metin: "Galeri" },
    altRozet: { simge: "📍", renk: "#FF5A1F", metin: "Yol tarifi" },
    eylemler: [
      { simge: "💬", renk: "#25D366" },
      { simge: "📸", renk: "#E1306C" },
    ],
    eylemSatirlari: [
      { baslik: "Vitrin galerisi", altBaslik: "Raf ve reyon fotoğrafları", renk: "#FF5A1F" },
      { baslik: "Rafta ayırt", altBaslik: "Mağazada yerinde incele", renk: "#147DFF" },
    ],
    aksiyonHaplari: [
      { etiket: "Hemen Ara", vurgu: "birincil" as const },
      { etiket: "Rafta Ayırt", vurgu: "notr" as const },
      { etiket: "WhatsApp", vurgu: "whatsapp" as const },
      { etiket: "Yol Tarifi", vurgu: "notr" as const },
    ],
    vitrinBolumleri: [
      { baslik: "Yeni Sezon", altBilgi: "Koleksiyon" },
      { baslik: "Butik Seçki", altBilgi: "Öne çıkanlar" },
      { baslik: "Kombinler", altBilgi: "Vitrin seçimi" },
      { baslik: "Aksesuar", altBilgi: "Mağaza reyonu" },
    ],
  },
  {
    ad: "Evim Züccaciye & Dekor",
    basHarfler: "EZ",
    serit: "EV & YAŞAM / DEKORASYON",
    kimlik: "dekorasyon",
    konumSatiri: "Çankaya, Ankara",
    calismaSaati: "Örnek çalışma saatleri",
    bolumBasligi: "Ürün Reyonları",
    aciklama: "Sofra, mutfak ve dekor ürünleri vitrinde görünsün.",
    durum: "AÇIK",
    uStRozet: { simge: "🏠", renk: "#D97706", metin: "Reyonlar" },
    altRozet: { simge: "📍", renk: "#D97706", metin: "Yol tarifi" },
    eylemler: [
      { simge: "💬", renk: "#25D366" },
      { simge: "📍", renk: "#147DFF" },
    ],
    eylemSatirlari: [
      { baslik: "Ürün vitrini", altBaslik: "Sofra ve dekor reyonları", renk: "#D97706" },
      { baslik: "Rafta ayırt", altBaslik: "Gelmeden ürünün ayrılsın", renk: "#147DFF" },
    ],
    aksiyonHaplari: [
      { etiket: "Hemen Ara", vurgu: "birincil" as const },
      { etiket: "Rafta Ayırt", vurgu: "notr" as const },
      { etiket: "WhatsApp", vurgu: "whatsapp" as const },
      { etiket: "Yol Tarifi", vurgu: "notr" as const },
    ],
    vitrinBolumleri: [
      { baslik: "Sofra & Mutfak", altBilgi: "Günlük kullanım" },
      { baslik: "Dekoratif Ürünler", altBilgi: "Ev dekoru" },
      { baslik: "Cam & Porselen", altBilgi: "Seçili ürünler" },
      { baslik: "Hediye Seçenekleri", altBilgi: "Mağaza reyonu" },
    ],
  },
  {
    ad: "Duru Kozmetik",
    basHarfler: "DK",
    serit: "KOZMETİK & BAKIM ÜRÜNLERİ",
    kimlik: "kozmetik",
    konumSatiri: "Nilüfer, Bursa",
    calismaSaati: "Örnek çalışma saatleri",
    bolumBasligi: "Ürün Reyonları",
    aciklama: "Kozmetik ve bakım ürünleri barkodla vitrinde, rafta ayırtmayla hazır.",
    durum: "AÇIK",
    uStRozet: { simge: "✨", renk: "#DB2777", metin: "Ürünler" },
    altRozet: { simge: "📍", renk: "#DB2777", metin: "Yol tarifi" },
    eylemler: [
      { simge: "💬", renk: "#25D366" },
      { simge: "📸", renk: "#E1306C" },
    ],
    eylemSatirlari: [
      { baslik: "Ürün kataloğu", altBaslik: "Cilt bakım ve kozmetik reyonu", renk: "#DB2777" },
      { baslik: "Rafta ayırt", altBaslik: "Ürün mağazada hazır beklesin", renk: "#147DFF" },
    ],
    aksiyonHaplari: [
      { etiket: "Hemen Ara", vurgu: "birincil" as const },
      { etiket: "Rafta Ayırt", vurgu: "notr" as const },
      { etiket: "WhatsApp", vurgu: "whatsapp" as const },
      { etiket: "Yol Tarifi", vurgu: "notr" as const },
    ],
    vitrinBolumleri: [
      { baslik: "Cilt Bakımı", altBilgi: "Günlük bakım" },
      { baslik: "Makyaj", altBilgi: "Renkli kozmetik" },
      { baslik: "Kişisel Bakım", altBilgi: "Seçili ürünler" },
      { baslik: "Parfüm & Hediye", altBilgi: "Mağaza reyonu" },
    ],
  },
  {
    ad: "Merkez Kırtasiye & Hobi",
    basHarfler: "MK",
    serit: "KIRTASİYE & OKUL / OFİS",
    kimlik: "kirtasiye",
    konumSatiri: "Konak, İzmir",
    calismaSaati: "Örnek çalışma saatleri",
    bolumBasligi: "Ürün Reyonları",
    aciklama: "Okul, ofis ve hobi ürünleri tek vitrinde; stok ve fiyat güncel.",
    durum: "AÇIK",
    uStRozet: { simge: "📚", renk: "#2563EB", metin: "Ürünler" },
    altRozet: { simge: "📍", renk: "#2563EB", metin: "Yol tarifi" },
    eylemler: [
      { simge: "💬", renk: "#25D366" },
      { simge: "📍", renk: "#147DFF" },
    ],
    eylemSatirlari: [
      { baslik: "Ürün reyonları", altBaslik: "Okul, ofis ve hobi ürünleri", renk: "#2563EB" },
      { baslik: "Rafta ayırt", altBaslik: "Liste hazırla, mağazadan al", renk: "#147DFF" },
    ],
    aksiyonHaplari: [
      { etiket: "Hemen Ara", vurgu: "birincil" as const },
      { etiket: "Rafta Ayırt", vurgu: "notr" as const },
      { etiket: "WhatsApp", vurgu: "whatsapp" as const },
      { etiket: "Yol Tarifi", vurgu: "notr" as const },
    ],
    vitrinBolumleri: [
      { baslik: "Okul Setleri", altBilgi: "Sezon ürünleri" },
      { baslik: "Ofis Malzemeleri", altBilgi: "Günlük ihtiyaç" },
      { baslik: "Hobi & Sanat", altBilgi: "Seçili ürünler" },
      { baslik: "Defter & Kalem", altBilgi: "Mağaza reyonu" },
    ],
  },
] as const;

export const ORNEK_BASLIK_DESENI =
  /(?:^|[^\p{L}\p{N}])(?:örnek|ornek|sample|placeholder)(?![\p{L}\p{N}])/iu;

function tekilKartBasligi(
  aday: string | null | undefined,
  yedek: string,
  sira: number,
  kullanilan: Set<string>,
): string {
  const temizAday = aday?.trim() ?? "";
  const secenekler = [
    temizAday && !ORNEK_BASLIK_DESENI.test(temizAday) ? temizAday : "",
    yedek,
    `${yedek} ${sira + 1}`,
  ];
  for (const secenek of secenekler) {
    if (secenek && !kullanilan.has(secenek)) {
      kullanilan.add(secenek);
      return secenek;
    }
  }
  let sayac = sira + 1;
  let uretilen = `${yedek} ${sayac}`;
  while (kullanilan.has(uretilen)) {
    sayac += 1;
    uretilen = `${yedek} ${sayac}`;
  }
  kullanilan.add(uretilen);
  return uretilen;
}

export async function mockupProfilleriniGetir(): Promise<MockupProfili[]> {
  const sablonlar = await kategoriSablonHaritasi();

  return TANIMLAR.map((tanim) => {
    const sablon = sablonlar.get(tanim.kimlik);
    const kapakUrl = sablon?.kapaklar[0]?.url ?? null;
    const galeriUrlleri = (sablon?.galeri ?? []).slice(0, 3).map((g) => g.url);
    const kartHavuzu: { baslik: string | null; url: string }[] = [];
    const havuzaEkle = (oge: { baslik: string | null; url: string }) => {
      if (!kartHavuzu.some((mevcut) => mevcut.url === oge.url)) kartHavuzu.push(oge);
    };
    for (const urun of sablon?.urunler ?? []) havuzaEkle(urun);
    for (const gorsel of sablon?.galeri ?? []) havuzaEkle(gorsel);
    for (const kapak of (sablon?.kapaklar ?? []).slice(1)) havuzaEkle(kapak);
    if (kapakUrl) havuzaEkle({ baslik: sablon?.kapaklar[0]?.baslik ?? null, url: kapakUrl });
    const kullanilanBasliklar = new Set<string>();

    return {
      ad: tanim.ad,
      basHarfler: tanim.basHarfler,
      kategoriSeridi: tanim.serit,
      kategoriKimligi: tanim.kimlik,
      konumSatiri: tanim.konumSatiri,
      calismaSaati: tanim.calismaSaati,
      bolumBasligi: tanim.bolumBasligi,
      kapakUrl,
      galeriUrlleri,
      hedefUrl: `/kesfet/${kategoriUrlParcasi(tanim.kimlik)}`,
      aciklama: tanim.aciklama,
      durum: tanim.durum,
      uStRozet: tanim.uStRozet,
      altRozet: tanim.altRozet,
      eylemler: tanim.eylemler,
      eylemSatirlari: tanim.eylemSatirlari,
      aksiyonHaplari: tanim.aksiyonHaplari,
      vitrinKartlari: tanim.vitrinBolumleri.map((bolum, index) => {
        const oge = kartHavuzu[index];
        return {
          baslik: tekilKartBasligi(
            oge?.baslik,
            bolum.baslik,
            index,
            kullanilanBasliklar,
          ),
          altBilgi: bolum.altBilgi,
          gorselUrl: oge?.url ?? null,
        };
      }),
    };
  });
}

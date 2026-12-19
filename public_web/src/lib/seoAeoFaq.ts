export type AeoFaqItem = {
  question: string;
  answer: string;
};

type FaqPageInput = {
  pageUrl: string;
  pageName: string;
  items: AeoFaqItem[];
};

type WebPageSpeakableInput = {
  pageUrl: string;
  name: string;
  description: string;
  speakableCssSelectors: string[];
};

export function buildFaqPageJsonLd(input: FaqPageInput) {
  return {
    "@type": "FAQPage",
    "@id": `${input.pageUrl}#faq`,
    url: input.pageUrl,
    name: input.pageName,
    inLanguage: "tr-TR",
    mainEntity: input.items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function buildWebPageSpeakableJsonLd(input: WebPageSpeakableInput) {
  const selectors = input.speakableCssSelectors
    .map((selector) => selector.trim())
    .filter(Boolean);
  return {
    "@type": "WebPage",
    "@id": `${input.pageUrl}#webpage`,
    url: input.pageUrl,
    name: input.name,
    description: input.description,
    inLanguage: "tr-TR",
    ...(selectors.length > 0
      ? {
          speakable: {
            "@type": "SpeakableSpecification",
            cssSelector: selectors,
          },
        }
      : {}),
  };
}

type ProductAeoFaqInput = {
  productName: string;
  storeName: string;
  priceText?: string | null;
  isService: boolean;
  isOutOfStock: boolean;
  cartEnabled: boolean;
  variantLabels: string[];
  addressText?: string | null;
  mapsUrl?: string | null;
};

function temizMetin(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildProductAeoFaqItems(input: ProductAeoFaqInput): AeoFaqItem[] {
  const items: AeoFaqItem[] = [];
  const productName = temizMetin(input.productName);
  const storeName = temizMetin(input.storeName);
  const priceText = temizMetin(input.priceText);
  const addressText = temizMetin(input.addressText);

  if (productName && storeName && priceText) {
    items.push({
      question: `${productName} hangi mağazada satılıyor ve fiyatı nedir?`,
      answer: `${productName}, ${storeName} mağazasında ${priceText} fiyatla listelenmektedir.`,
    });
  } else if (productName && storeName) {
    items.push({
      question: `${productName} hangi mağazada satılıyor?`,
      answer: `${productName}, ${storeName} mağazasında listelenmektedir.`,
    });
  }

  if (productName && storeName) {
    const durum = input.isOutOfStock
      ? "şu an tükendi görünüyor"
      : "şu an stokta görünüyor";
    const ayirtma =
      !input.isService && input.cartEnabled && !input.isOutOfStock
        ? " Mağaza sayfasından 2 saatliğine rafta ayırtma talebi oluşturulabilir."
        : "";
    const secenekler =
      !input.isService && input.variantLabels.length > 0
        ? ` Seçilebilir seçenekler: ${input.variantLabels.join(", ")}.`
        : "";
    items.push({
      question: `${productName} için mağaza stok ve rafta ayırtma durumu nedir?`,
      answer: `${storeName} mağazasında ${productName} ${durum}.${ayirtma}${secenekler}`,
    });
  }

  if (productName && storeName && addressText) {
    const harita = temizMetin(input.mapsUrl)
      ? " Yol tarifi bağlantısı ürün sayfasında yer alır."
      : "";
    items.push({
      question: `${storeName} mağazasının adresi ve konumu nedir?`,
      answer: `${storeName} mağazası ${addressText} konumundadır.${harita}`,
    });
  }

  return items;
}

type YerelMarkaAeoFaqInput = {
  ilceAdi: string;
  markaAdi: string;
  magazaAdlari: string[];
  toplamUrun: number;
  minFiyatText?: string | null;
  maxFiyatText?: string | null;
};

export function buildYerelMarkaAeoFaqItems(input: YerelMarkaAeoFaqInput): AeoFaqItem[] {
  const items: AeoFaqItem[] = [];
  const ilceAdi = temizMetin(input.ilceAdi);
  const markaAdi = temizMetin(input.markaAdi);
  const magazaAdlari = input.magazaAdlari.map(temizMetin).filter(Boolean);
  const toplamUrun = Number.isFinite(input.toplamUrun) ? Math.max(0, Math.floor(input.toplamUrun)) : 0;
  const minFiyatText = temizMetin(input.minFiyatText);
  const maxFiyatText = temizMetin(input.maxFiyatText);

  if (ilceAdi && markaAdi && magazaAdlari.length > 0 && toplamUrun > 0) {
    items.push({
      question: `${ilceAdi} bölgesinde ${markaAdi} ürünleri hangi mağazalarda bulunuyor?`,
      answer: `${ilceAdi} bölgesinde ${markaAdi} ürünleri ${magazaAdlari.length} mağazada toplam ${toplamUrun} aktif ürünle listelenmektedir. Mağazalar: ${magazaAdlari.join(", ")}.`,
    });
  }

  if (ilceAdi && markaAdi && toplamUrun > 0) {
    const fiyatBilgisi =
      minFiyatText && maxFiyatText
        ? minFiyatText === maxFiyatText
          ? ` Görünen fiyat ${minFiyatText} seviyesindedir.`
          : ` Görünen fiyat aralığı ${minFiyatText} - ${maxFiyatText} arasındadır.`
        : "";
    items.push({
      question: `${ilceAdi} ${markaAdi} fiyat aralığı ve stok durumu nedir?`,
      answer: `${ilceAdi} bölgesinde ${markaAdi} için ${toplamUrun} aktif ürün listelenmektedir.${fiyatBilgisi} Stok ve ürün bilgileri mağaza sayfalarında güncel olarak gösterilir.`,
    });
  }

  return items;
}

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
